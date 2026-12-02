package main

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"embed"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"
)

//go:embed schema.sql
var migrations embed.FS

type app struct {
	db  *pgxpool.Pool
	hub *hub
}
type player struct {
	ID       string `json:"id"`
	Username string `json:"username"`
	Name     string `json:"name"`
	Color    int    `json:"color"`
	Condo    string `json:"condo"`
}
type lot struct {
	ID        string          `json:"id"`
	Owner     string          `json:"owner"`
	OwnerName string          `json:"ownerName"`
	Editable  bool            `json:"editable"`
	Revision  int64           `json:"revision"`
	Objects   json.RawMessage `json:"objects"`
	Original  json.RawMessage `json:"original"`
}
type credentials struct {
	Username string
	Password string
	Condo    string
}

var userPattern = regexp.MustCompile(`^[a-z0-9_]{3,24}$`)
var uuidPattern = regexp.MustCompile(`^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$`)

func reply(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}
func fail(w http.ResponseWriter, status int, msg string) {
	reply(w, status, map[string]string{"error": msg})
}
func read(w http.ResponseWriter, r *http.Request, dst any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 512<<10)
	dec := json.NewDecoder(r.Body)
	if err := dec.Decode(dst); err != nil {
		fail(w, 400, "Dados inválidos.")
		return false
	}
	return true
}
func sameOrigin(r *http.Request) bool {
	origin := r.Header.Get("Origin")
	if origin == "" {
		return r.Header.Get("Sec-Fetch-Site") != "cross-site"
	}
	u, err := url.Parse(origin)
	return err == nil && strings.EqualFold(u.Host, r.Host) && (u.Scheme == "https" || u.Scheme == "http")
}
func (a *app) auth(r *http.Request) (player, error) {
	var p player
	c, err := r.Cookie("vilacraft_session")
	if err != nil {
		return p, err
	}
	hash := sha256.Sum256([]byte(c.Value))
	err = a.db.QueryRow(r.Context(), `SELECT p.id,p.username,p.display_name,p.color,m.condo_id FROM sessions s JOIN players p ON p.id=s.player_id JOIN memberships m ON m.player_id=p.id WHERE s.token_hash=$1 AND s.expires_at>now()`, hash[:]).Scan(&p.ID, &p.Username, &p.Name, &p.Color, &p.Condo)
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
	if !userPattern.MatchString(c.Username) || len(c.Password) < 8 || len(c.Password) > 72 {
		fail(w, 400, "Use um usuário de 3 a 24 caracteres e uma senha de 8 a 72 caracteres.")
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
		err = tx.QueryRow(ctx, `SELECT id FROM condominiums WHERE id=$1 AND (SELECT count(*) FROM memberships WHERE condo_id=$1)<20`, c.Condo).Scan(&condo)
		if err != nil {
			fail(w, 409, "Condomínio cheio ou convite inválido.")
			return
		}
	} else {
		err = tx.QueryRow(ctx, `SELECT c.id FROM condominiums c WHERE (SELECT count(*) FROM memberships WHERE condo_id=c.id)<20 ORDER BY c.created_at LIMIT 1`).Scan(&condo)
		if errors.Is(err, pgx.ErrNoRows) {
			err = tx.QueryRow(ctx, `INSERT INTO condominiums(name) VALUES('VilaCraft') RETURNING id`).Scan(&condo)
			if err == nil {
				for _, row := range []string{"N", "S"} {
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
	if _, err = tx.Exec(ctx, `INSERT INTO memberships VALUES($1,$2)`, id, condo); err != nil {
		fail(w, 500, "Não foi possível entrar na vila.")
		return
	}
	if err = tx.Commit(ctx); err != nil {
		fail(w, 500, "Não foi possível criar a conta.")
		return
	}
	if err = a.session(w, r, id); err != nil {
		fail(w, 500, "Conta criada. Faça login.")
		return
	}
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
	var p player
	var hash []byte
	err := a.db.QueryRow(r.Context(), `SELECT p.id,p.username,p.display_name,p.color,p.password_hash,m.condo_id FROM players p JOIN memberships m ON m.player_id=p.id WHERE username=$1`, strings.ToLower(strings.TrimSpace(c.Username))).Scan(&p.ID, &p.Username, &p.Name, &p.Color, &hash, &p.Condo)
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
func (a *app) world(w http.ResponseWriter, r *http.Request, p player) {
	rows, err := a.db.Query(r.Context(), `SELECT l.lot_id,coalesce(l.owner_id::text,''),coalesce(u.display_name,''),coalesce(l.owner_id=$2,false) OR EXISTS(SELECT 1 FROM editors e WHERE e.condo_id=l.condo_id AND e.lot_id=l.lot_id AND e.player_id=$2),l.revision,l.objects,l.original FROM lots l LEFT JOIN players u ON u.id=l.owner_id WHERE l.condo_id=$1 ORDER BY l.lot_id`, p.Condo, p.ID)
	if err != nil {
		fail(w, 503, "Vila indisponível.")
		return
	}
	defer rows.Close()
	list := []lot{}
	for rows.Next() {
		var l lot
		if err = rows.Scan(&l.ID, &l.Owner, &l.OwnerName, &l.Editable, &l.Revision, &l.Objects, &l.Original); err != nil {
			fail(w, 500, "Erro ao carregar terreno.")
			return
		}
		list = append(list, l)
	}
	if rows.Err() != nil {
		fail(w, 503, "Vila indisponível.")
		return
	}
	reply(w, 200, map[string]any{"player": p, "lots": list})
}
func (a *app) claim(w http.ResponseWriter, r *http.Request, p player) {
	var in struct{ Lot string }
	if !read(w, r, &in) {
		return
	}
	ctx := r.Context()
	tx, err := a.db.Begin(ctx)
	if err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, `SELECT pg_advisory_xact_lock(672219)`); err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	result, err := tx.Exec(ctx, `UPDATE lots SET owner_id=$1 WHERE condo_id=$2 AND lot_id=$3 AND owner_id IS NULL AND NOT EXISTS(SELECT 1 FROM lots WHERE condo_id=$2 AND owner_id=$1)`, p.ID, p.Condo, in.Lot)
	if err != nil || result.RowsAffected() != 1 {
		fail(w, 409, "Terreno indisponível ou você já possui um terreno.")
		return
	}
	if err = tx.Commit(ctx); err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	a.hub.broadcast(p.Condo, map[string]any{"type": "world"}, "")
	reply(w, 200, map[string]bool{"ok": true})
}
func (a *app) profile(w http.ResponseWriter, r *http.Request, p player) {
	var in struct{ Color int }
	if !read(w, r, &in) {
		return
	}
	if in.Color < 0 || in.Color > 0xffffff {
		fail(w, 400, "Cor inválida.")
		return
	}
	if _, err := a.db.Exec(r.Context(), `UPDATE players SET color=$1 WHERE id=$2`, in.Color, p.ID); err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	reply(w, 200, map[string]bool{"ok": true})
}
func (a *app) grant(w http.ResponseWriter, r *http.Request, p player) {
	var in struct {
		Username string
		Allow    bool
	}
	if !read(w, r, &in) {
		return
	}
	ctx := r.Context()
	tx, err := a.db.Begin(ctx)
	if err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	defer tx.Rollback(ctx)
	var lotID, target string
	err = tx.QueryRow(ctx, `SELECT l.lot_id,u.id FROM lots l JOIN memberships m ON m.condo_id=l.condo_id JOIN players u ON u.id=m.player_id WHERE l.condo_id=$1 AND l.owner_id=$2 AND u.username=$3 AND u.id<>$2`, p.Condo, p.ID, strings.ToLower(strings.TrimSpace(in.Username))).Scan(&lotID, &target)
	if err != nil {
		fail(w, 404, "Jogador ou terreno não encontrado.")
		return
	}
	if in.Allow {
		_, err = tx.Exec(ctx, `INSERT INTO editors VALUES($1,$2,$3) ON CONFLICT DO NOTHING`, p.Condo, lotID, target)
	} else {
		_, err = tx.Exec(ctx, `DELETE FROM editors WHERE condo_id=$1 AND lot_id=$2 AND player_id=$3`, p.Condo, lotID, target)
	}
	if err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	if err = tx.Commit(ctx); err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	a.hub.broadcast(p.Condo, map[string]any{"type": "world"}, "")
	reply(w, 200, map[string]bool{"ok": true})
}

type box struct{ L, R, T, B float64 }

func lotBounds(id string) (box, bool) {
	if len(id) < 2 {
		return box{}, false
	}
	var n int
	if _, err := fmt.Sscanf(id[1:], "%d", &n); err != nil || n < 1 || n > 10 || id != fmt.Sprintf("%c%d", id[0], n) {
		return box{}, false
	}
	edges := []float64{-52.06, -32.06, -12.06, 12.06, 32.06, 52.06, 72.06, 92.06, 112.06, 132.06, 152.06}
	b := box{L: edges[n-1], R: edges[n], T: -16.7165, B: 16.683}
	switch id[0] {
	case 'N':
	case 'S':
		b.T = 28.683
		b.B = 54.683
	default:
		return box{}, false
	}
	return b, true
}

type object struct {
	ID                      string `json:"id"`
	Type                    string `json:"type"`
	X, Y, Z, W, H, D, Angle float64
	Color                   int
	Text                    string
}

func validObject(o object, b box) bool {
	if len(o.ID) == 0 || len(o.ID) > 99 || !catalogTypes[o.Type] || o.W < .15 || o.W > 12 || o.D < .15 || o.D > 12 || o.H < .05 || o.H > 5 || o.Y < -5 || o.Y > 10 || o.Color < 0 || o.Color > 0xffffff || len([]rune(o.Text)) > 96 {
		return false
	}
	for _, v := range []float64{o.X, o.Y, o.Z, o.W, o.H, o.D, o.Angle} {
		if math.IsNaN(v) || math.IsInf(v, 0) {
			return false
		}
	}
	hw := (math.Abs(math.Cos(o.Angle))*o.W + math.Abs(math.Sin(o.Angle))*o.D) / 2
	hd := (math.Abs(math.Sin(o.Angle))*o.W + math.Abs(math.Cos(o.Angle))*o.D) / 2
	return o.X-hw >= b.L+.079 && o.X+hw <= b.R-.079 && o.Z-hd >= b.T+.079 && o.Z+hd <= b.B-.079
}
func (a *app) saveLot(w http.ResponseWriter, r *http.Request, p player) {
	id := r.PathValue("lot")
	bounds, ok := lotBounds(id)
	if !ok {
		fail(w, 404, "Terreno inválido.")
		return
	}
	var in struct {
		Revision int64
		Objects  json.RawMessage
		Original json.RawMessage
	}
	if !read(w, r, &in) {
		return
	}
	var objects []object
	if json.Unmarshal(in.Objects, &objects) != nil || objects == nil || len(objects) > 160 {
		fail(w, 400, "Lista de objetos inválida.")
		return
	}
	seen := map[string]bool{}
	for _, o := range objects {
		if seen[o.ID] || !validObject(o, bounds) {
			fail(w, 400, "Objeto fora do terreno ou inválido.")
			return
		}
		seen[o.ID] = true
	}
	if len(in.Original) == 0 {
		in.Original = json.RawMessage("[]")
	}
	var originals []struct {
		ID           string
		X, Y, Z, Yaw float64
		Level        int
	}
	if json.Unmarshal(in.Original, &originals) != nil || originals == nil || len(originals) > 160 || (id != "N3" && len(originals) > 0) {
		fail(w, 400, "Mobília original inválida.")
		return
	}
	for _, o := range originals {
		if len(o.ID) == 0 || len(o.ID) > 99 || o.X < bounds.L || o.X > bounds.R || o.Z < bounds.T || o.Z > bounds.B || o.Y < -2 || o.Y > 15 || o.Level < 0 || o.Level > 2 {
			fail(w, 400, "Mobília fora do terreno.")
			return
		}
	}
	var revision int64
	err := a.db.QueryRow(r.Context(), `UPDATE lots l SET objects=$1::jsonb,original=$2::jsonb,revision=revision+1 WHERE l.condo_id=$3 AND l.lot_id=$4 AND l.revision=$5 AND (l.owner_id=$6 OR EXISTS(SELECT 1 FROM editors e WHERE e.condo_id=l.condo_id AND e.lot_id=l.lot_id AND e.player_id=$6)) RETURNING revision`, string(in.Objects), string(in.Original), p.Condo, id, in.Revision, p.ID).Scan(&revision)
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, 409, "Terreno sem permissão ou alterado por outro jogador. Recarregue a vila.")
		return
	}
	if err != nil {
		fail(w, 503, "Não foi possível salvar.")
		return
	}
	a.hub.broadcast(p.Condo, map[string]any{"type": "world"}, p.ID)
	reply(w, 200, map[string]int64{"revision": revision})
}

type pose struct {
	X, Y, Z, Yaw float64
	Moving       bool
	Running      bool
}
type peer struct {
	p   player
	c   *websocket.Conn
	out chan []byte
}
type hub struct {
	mu    sync.Mutex
	rooms map[string]map[string]*peer
}

func (h *hub) broadcast(room string, data any, except string) {
	b, err := json.Marshal(data)
	if err != nil {
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	for id, p := range h.rooms[room] {
		if id != except {
			select {
			case p.out <- b:
			default:
			}
		}
	}
}
func (h *hub) add(p *peer) {
	h.mu.Lock()
	defer h.mu.Unlock()
	room := h.rooms[p.p.Condo]
	if room == nil {
		room = map[string]*peer{}
		h.rooms[p.p.Condo] = room
	}
	if old := room[p.p.ID]; old != nil {
		old.c.Close()
	}
	room[p.p.ID] = p
}
func (h *hub) remove(p *peer) {
	h.mu.Lock()
	if h.rooms[p.p.Condo][p.p.ID] != p {
		h.mu.Unlock()
		return
	}
	delete(h.rooms[p.p.Condo], p.p.ID)
	if len(h.rooms[p.p.Condo]) == 0 {
		delete(h.rooms, p.p.Condo)
	}
	h.mu.Unlock()
	h.broadcast(p.p.Condo, map[string]string{"type": "leave", "id": p.p.ID}, "")
}
func (h *hub) disconnect(p player) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if peer := h.rooms[p.Condo][p.ID]; peer != nil {
		peer.c.Close()
	}
}

var upgrader = websocket.Upgrader{CheckOrigin: sameOrigin}

func (a *app) socket(w http.ResponseWriter, r *http.Request, p player) {
	c, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	peer := &peer{p: p, c: c, out: make(chan []byte, 32)}
	a.hub.add(peer)
	done := make(chan struct{})
	defer close(done)
	defer c.Close()
	defer a.hub.remove(peer)
	c.SetReadLimit(2048)
	c.SetReadDeadline(time.Now().Add(60 * time.Second))
	c.SetPongHandler(func(string) error { return c.SetReadDeadline(time.Now().Add(60 * time.Second)) })
	go func() {
		tick := time.NewTicker(25 * time.Second)
		defer tick.Stop()
		defer c.Close()
		for {
			select {
			case <-done:
				return
			case raw := <-peer.out:
				c.SetWriteDeadline(time.Now().Add(5 * time.Second))
				if c.WriteMessage(websocket.TextMessage, raw) != nil {
					return
				}
			case <-tick.C:
				c.SetWriteDeadline(time.Now().Add(5 * time.Second))
				if c.WriteMessage(websocket.PingMessage, nil) != nil {
					return
				}
			}
		}
	}()
	last := time.Time{}
	for {
		var s pose
		if c.ReadJSON(&s) != nil {
			return
		}
		if time.Since(last) < 70*time.Millisecond {
			continue
		}
		last = time.Now()
		if math.IsNaN(s.X) || math.IsNaN(s.Y) || math.IsNaN(s.Z) || math.IsNaN(s.Yaw) || s.X < -54 || s.X > 154 || s.Z < -19 || s.Z > 57 || s.Y < -5 || s.Y > 20 || math.Abs(s.Yaw) > 10000 {
			continue
		}
		a.hub.broadcast(p.Condo, map[string]any{"type": "pose", "id": p.ID, "name": p.Name, "color": p.Color, "x": s.X, "y": s.Y, "z": s.Z, "yaw": s.Yaw, "moving": s.Moving, "running": s.Running}, p.ID)
	}
}
func main() {
	database := os.Getenv("DATABASE_URL")
	if database == "" {
		log.Fatal("DATABASE_URL is required")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	cfg, err := pgxpool.ParseConfig(database)
	if err != nil {
		log.Fatal("Invalid DATABASE_URL")
	}
	cfg.MaxConns = 10
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		log.Fatal("Database unavailable")
	}
	defer pool.Close()
	schema, _ := migrations.ReadFile("schema.sql")
	if _, err = pool.Exec(ctx, string(schema)); err != nil {
		log.Fatal("Database migration failed: ", err)
	}
	a := &app{db: pool, hub: &hub{rooms: map[string]map[string]*peer{}}}
	mux := http.NewServeMux()
	mux.HandleFunc("POST /api/auth/register", a.register)
	mux.HandleFunc("POST /api/auth/login", a.login)
	mux.HandleFunc("POST /api/auth/logout", a.protected(a.logout))
	mux.HandleFunc("GET /api/me", a.protected(func(w http.ResponseWriter, r *http.Request, p player) { reply(w, 200, p) }))
	mux.HandleFunc("GET /api/world", a.protected(a.world))
	mux.HandleFunc("POST /api/lots/claim", a.protected(a.claim))
	mux.HandleFunc("PUT /api/lots/{lot}", a.protected(a.saveLot))
	mux.HandleFunc("POST /api/profile", a.protected(a.profile))
	mux.HandleFunc("POST /api/editors", a.protected(a.grant))
	mux.HandleFunc("GET /api/ws", a.protected(a.socket))
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		if pool.Ping(r.Context()) != nil {
			fail(w, 503, "Banco indisponível.")
			return
		}
		reply(w, 200, map[string]string{"status": "ok"})
	})
	mux.Handle("/api/", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { fail(w, 404, "Rota não encontrada.") }))
	dir := os.Getenv("FRONTEND_DIR")
	if dir == "" {
		dir = "./frontend"
	}
	mux.Handle("/", http.FileServer(http.Dir(dir)))
	port := os.Getenv("PORT")
	if port == "" {
		port = "80"
	}
	server := &http.Server{Addr: ":" + port, Handler: mux, ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 60 * time.Second}
	log.Print("VilaCraft listening on port ", port)
	log.Fatal(server.ListenAndServe())
}
