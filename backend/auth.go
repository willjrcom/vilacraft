package main

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/bcrypt"
	"net"
	"net/http"
	"regexp"
	"strings"
	"sync"
	"time"
)

type credentials struct {
	Username string
	Password string
	Condo    string
	Sex      string
}

var userPattern = regexp.MustCompile(`^[a-z0-9_]{3,24}$`)
var uuidPattern = regexp.MustCompile(`^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$`)

// Bound the number of costly password operations from a single address or username.
type authWindow struct {
	count int
	until time.Time
}

var authAttempts = struct {
	sync.Mutex
	entries map[string]authWindow
}{entries: map[string]authWindow{}}

func permitAuth(r *http.Request, username string) bool {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	now := time.Now()
	authAttempts.Lock()
	defer authAttempts.Unlock()
	if len(authAttempts.entries) > 10000 {
		for key, entry := range authAttempts.entries {
			if now.After(entry.until) {
				delete(authAttempts.entries, key)
			}
		}
		if len(authAttempts.entries) > 10000 {
			return false
		}
	}
	for _, key := range []string{"ip:" + host, "user:" + strings.ToLower(username)} {
		e := authAttempts.entries[key]
		if now.After(e.until) {
			e = authWindow{until: now.Add(time.Minute)}
		}
		cap := 10
		if strings.HasPrefix(key, "ip:") {
			cap = 120
		}
		if e.count >= cap {
			return false
		}
		e.count++
		authAttempts.entries[key] = e
	}
	return true
}

func (a *app) auth(r *http.Request) (player, error) {
	var p player
	c, err := r.Cookie("vilacraft_session")
	if err != nil {
		return p, err
	}
	hash := sha256.Sum256([]byte(c.Value))
	err = a.db.QueryRow(r.Context(), `SELECT p.id,p.username,p.display_name,p.color,m.condo_id,p.avatar_version,p.avatar IS NOT NULL,c.is_original,c.is_original AND (EXISTS(SELECT 1 FROM principal_house_access h WHERE h.player_id=p.id) OR EXISTS(SELECT 1 FROM lots l WHERE l.condo_id=c.id AND l.lot_id='N3' AND l.owner_id=p.id)),c.is_original AND EXISTS(SELECT 1 FROM principal_house_access h WHERE h.player_id=p.id) AND p.id=(SELECT m2.player_id FROM memberships m2 JOIN players creator ON creator.id=m2.player_id WHERE m2.condo_id=c.id ORDER BY creator.created_at,creator.id LIMIT 1),p.outfit,p.character_ready FROM sessions s JOIN players p ON p.id=s.player_id JOIN memberships m ON m.player_id=p.id JOIN condominiums c ON c.id=m.condo_id WHERE s.token_hash=$1 AND s.expires_at>now()`, hash[:]).Scan(&p.ID, &p.Username, &p.Name, &p.Color, &p.Condo, &p.AvatarVersion, &p.HasAvatar, &p.OriginalVilla, &p.HouseAccess, &p.HouseClaimable, &p.Outfit, &p.CharacterReady)
	return p, err
}
func (a *app) protected(fn func(http.ResponseWriter, *http.Request, player)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !sameOrigin(r) {
			fail(w, 403, "Origem não permitida.")
			return
		}
		p, err := a.auth(r)
		if err != nil {
			fail(w, 401, "Entre na sua conta.")
			return
		}
		fn(w, r, p)
	}
}
func (a *app) session(w http.ResponseWriter, r *http.Request, id string) error {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return err
	}
	token := base64.RawURLEncoding.EncodeToString(b)
	hash := sha256.Sum256([]byte(token))
	if _, err := a.db.Exec(r.Context(), `INSERT INTO sessions(token_hash,player_id,expires_at) VALUES($1,$2,now()+interval '30 days')`, hash[:], id); err != nil {
		return err
	}
	secure := r.TLS != nil || r.Header.Get("X-Forwarded-Proto") == "https"
	http.SetCookie(w, &http.Cookie{Name: "vilacraft_session", Value: token, Path: "/", HttpOnly: true, Secure: secure, SameSite: http.SameSiteStrictMode, MaxAge: 30 * 24 * 60 * 60})
	return nil
}
func (a *app) register(w http.ResponseWriter, r *http.Request) {
	if !sameOrigin(r) {
		fail(w, 403, "Origem inválida.")
		return
	}
	var c credentials
	if !read(w, r, &c) {
		return
	}
	c.Username = strings.ToLower(strings.TrimSpace(c.Username))
	if !permitAuth(r, c.Username) {
		fail(w, 429, "Muitas tentativas. Aguarde um minuto.")
		return
	}
	if !userPattern.MatchString(c.Username) || len(c.Password) < 8 || len(c.Password) > 72 {
		fail(w, 400, "Use um usuário de 3 a 24 caracteres e uma senha de 8 a 72 caracteres.")
		return
	}
	if c.Sex != "" && c.Sex != "male" && c.Sex != "female" {
		fail(w, 400, "Escolha um sexo válido para o personagem.")
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(c.Password), bcrypt.DefaultCost)
	if err != nil {
		fail(w, 500, "Não foi possível criar a conta.")
		return
	}
	ctx := r.Context()
	tx, err := a.db.Begin(ctx)
	if err != nil {
		fail(w, 503, "Banco indisponível.")
		return
	}
	defer tx.Rollback(ctx)
	// Serialize allocation so that concurrent registrations cannot overbook a condominium.
	if _, err = tx.Exec(ctx, `SELECT pg_advisory_xact_lock(672219)`); err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	var condo string
	if c.Condo != "" {
		if !uuidPattern.MatchString(c.Condo) {
			fail(w, 400, "Convite inválido.")
			return
		}
		err = tx.QueryRow(ctx, `SELECT id FROM condominiums WHERE id=$1 AND (SELECT count(*) FROM memberships WHERE condo_id=$1)<40`, c.Condo).Scan(&condo)
		if err != nil {
			fail(w, 409, "Condomínio cheio ou convite inválido.")
			return
		}
	} else {
		// Without an invite, always create a private villa. Never mix strangers.
		err = tx.QueryRow(ctx, `INSERT INTO condominiums(name,is_original) VALUES('VilaCraft',NOT EXISTS(SELECT 1 FROM condominiums WHERE is_original)) RETURNING id`).Scan(&condo)
		if err == nil {
			for _, row := range []string{"N", "S", "A", "B"} {
				for i := 1; i <= 10; i++ {
					_, err = tx.Exec(ctx, `INSERT INTO lots(condo_id,lot_id) VALUES($1,$2)`, condo, fmt.Sprintf("%s%d", row, i))
					if err != nil {
						break
					}
				}
				if err != nil {
					break
				}
			}
		}
		if err != nil {
			fail(w, 503, "Não foi possível abrir a vila.")
			return
		}
	}
	var id string
	err = tx.QueryRow(ctx, `INSERT INTO players(username,password_hash,display_name) VALUES($1,$2,$1) ON CONFLICT(username) DO NOTHING RETURNING id`, c.Username, hash).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, 409, "Nome de usuário indisponível.")
		return
	}
	if err != nil {
		fail(w, 500, "Não foi possível cadastrar.")
		return
	}
	if c.Sex != "" {
		if _, err = tx.Exec(ctx, `UPDATE players SET outfit=outfit || jsonb_build_object('sex',$2::text) || CASE WHEN $2::text='female' THEN '{"hair":"long"}'::jsonb ELSE '{}'::jsonb END WHERE id=$1`, id, c.Sex); err != nil {
			fail(w, 500, "Não foi possível salvar o personagem.")
			return
		}
	}
	if _, err = tx.Exec(ctx, `INSERT INTO memberships VALUES($1,$2)`, id, condo); err != nil {
		fail(w, 500, "Não foi possível entrar na vila.")
		return
	}
	// The founder of the original villa may claim its protected main house.
	if c.Condo == "" {
		if _, err = tx.Exec(ctx, `INSERT INTO principal_house_access(player_id) SELECT $1 WHERE EXISTS(SELECT 1 FROM condominiums WHERE id=$2 AND is_original) ON CONFLICT DO NOTHING`, id, condo); err != nil {
			fail(w, 503, "Não foi possível configurar o acesso.")
			return
		}
	}
	if err = tx.Commit(ctx); err != nil {
		fail(w, 500, "Não foi possível criar a conta.")
		return
	}
	if err = a.session(w, r, id); err != nil {
		fail(w, 500, "Conta criada. Faça login.")
		return
	}
	a.hub.broadcast(condo, map[string]any{"type": "world"}, id)
	reply(w, 201, map[string]any{"id": id, "condo": condo, "username": c.Username, "name": c.Username, "color": 4811814})
}
func (a *app) login(w http.ResponseWriter, r *http.Request) {
	if !sameOrigin(r) {
		fail(w, 403, "Origem inválida.")
		return
	}
	var c credentials
	if !read(w, r, &c) {
		return
	}
	if len(c.Username) > 24 || len(c.Password) > 72 {
		fail(w, 401, "Usuário ou senha incorretos.")
		return
	}
	if !permitAuth(r, c.Username) {
		fail(w, 429, "Muitas tentativas. Aguarde um minuto.")
		return
	}
	var p player
	var hash []byte
	err := a.db.QueryRow(r.Context(), `SELECT p.id,p.username,p.display_name,p.color,p.password_hash,m.condo_id,p.avatar_version,p.avatar IS NOT NULL,c.is_original,c.is_original AND (EXISTS(SELECT 1 FROM principal_house_access h WHERE h.player_id=p.id) OR EXISTS(SELECT 1 FROM lots l WHERE l.condo_id=c.id AND l.lot_id='N3' AND l.owner_id=p.id)),c.is_original AND EXISTS(SELECT 1 FROM principal_house_access h WHERE h.player_id=p.id) AND p.id=(SELECT m2.player_id FROM memberships m2 JOIN players creator ON creator.id=m2.player_id WHERE m2.condo_id=c.id ORDER BY creator.created_at,creator.id LIMIT 1),p.outfit,p.character_ready FROM players p JOIN memberships m ON m.player_id=p.id JOIN condominiums c ON c.id=m.condo_id WHERE username=$1`, strings.ToLower(strings.TrimSpace(c.Username))).Scan(&p.ID, &p.Username, &p.Name, &p.Color, &hash, &p.Condo, &p.AvatarVersion, &p.HasAvatar, &p.OriginalVilla, &p.HouseAccess, &p.HouseClaimable, &p.Outfit, &p.CharacterReady)
	if err != nil || bcrypt.CompareHashAndPassword(hash, []byte(c.Password)) != nil {
		fail(w, 401, "Usuário ou senha incorretos.")
		return
	}
	if err = a.session(w, r, p.ID); err != nil {
		fail(w, 500, "Falha ao entrar.")
		return
	}
	reply(w, 200, p)
}
func (a *app) logout(w http.ResponseWriter, r *http.Request, p player) {
	c, _ := r.Cookie("vilacraft_session")
	hash := sha256.Sum256([]byte(c.Value))
	if _, err := a.db.Exec(r.Context(), `DELETE FROM sessions WHERE token_hash=$1`, hash[:]); err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	http.SetCookie(w, &http.Cookie{Name: "vilacraft_session", Path: "/", HttpOnly: true, MaxAge: -1, SameSite: http.SameSiteStrictMode})
	a.hub.disconnect(p)
	reply(w, 200, map[string]bool{"ok": true})
}
