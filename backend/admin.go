package main

import (
	"bytes"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/bcrypt"
)

const adminCookie = "vilacraft_admin_session"
const adminLifetime = 8 * time.Hour

type adminAuth struct {
	hash []byte
	dev bool
	mu sync.Mutex
	tokens map[[32]byte]time.Time
}

func newAdminAuth(password string, dev bool) *adminAuth {
	if (!dev && adminPasswordProblem(password) != "") || len(password) > 72 { return nil }
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil { return nil }
	return &adminAuth{hash: hash, dev: dev, tokens: make(map[[32]byte]time.Time)}
}

// Report configuration failures without ever printing the configured password.
func adminPasswordProblem(password string) string {
	if strings.TrimSpace(password) == "" { return "ADMIN_PASSWORD não foi definida no ambiente da aplicação." }
	if len(password) < 12 { return "ADMIN_PASSWORD precisa ter pelo menos 12 bytes (12 caracteres ASCII)." }
	if len(password) > 72 { return "ADMIN_PASSWORD não pode ultrapassar 72 bytes." }
	return ""
}

func loadAdminAuth() *adminAuth {
	if password := os.Getenv("ADMIN_PASSWORD"); password != "" {
		if problem := adminPasswordProblem(password); problem != "" {
			log.Print("Painel administrativo desativado: ", problem)
			return nil
		}
		ad := newAdminAuth(password, false)
		if ad == nil { log.Print("Painel administrativo desativado: falha ao inicializar a autenticação.") } else { log.Print("Painel administrativo habilitado em /admin.") }
		return ad
	}
	if os.Getenv("ADMIN_DEV_MODE") == "1" { return newAdminAuth("admin", true) }
	log.Print("Painel administrativo desativado: ADMIN_PASSWORD não foi definida no ambiente da aplicação.")
	return nil
}

func (a *app) adminUnavailableMessage() string {
	if a.admin != nil && a.admin.dev {
		return "Painel desativado. O modo de teste ADMIN_DEV_MODE só funciona diretamente em localhost."
	}
	problem := adminPasswordProblem(os.Getenv("ADMIN_PASSWORD"))
	if problem == "" { problem = "Não foi possível inicializar a autenticação administrativa." }
	return "Painel desativado. " + problem + " No Dokploy, salve Environment e faça um novo Deploy da aplicação."
}

func (ad *adminAuth) enabled(r *http.Request) bool {
	if ad == nil { return false }
	if !ad.dev { return true }
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	requestHost, _, splitErr := net.SplitHostPort(r.Host)
	if splitErr != nil { requestHost = strings.Trim(r.Host, "[]") }
	localHost := strings.EqualFold(requestHost, "localhost") || net.ParseIP(requestHost).IsLoopback()
	return localHost && err == nil && net.ParseIP(host).IsLoopback() && r.Header.Get("Forwarded") == "" && r.Header.Get("X-Forwarded-For") == "" && r.Header.Get("X-Forwarded-Proto") == "" && r.Header.Get("X-Forwarded-Host") == "" && r.Header.Get("X-Real-IP") == ""
}

func (ad *adminAuth) valid(r *http.Request) bool {
	if !ad.enabled(r) { return false }
	c, err := r.Cookie(adminCookie)
	if err != nil { return false }
	key := sha256.Sum256([]byte(c.Value))
	ad.mu.Lock()
	defer ad.mu.Unlock()
	exp, ok := ad.tokens[key]
	if ok && !time.Now().Before(exp) { delete(ad.tokens, key); return false }
	return ok
}

func setAdminCookie(w http.ResponseWriter, r *http.Request, value string, age int) {
	http.SetCookie(w, &http.Cookie{Name: adminCookie, Value: value, Path: "/api/admin", HttpOnly: true, Secure: r.TLS != nil || r.Header.Get("X-Forwarded-Proto") == "https", SameSite: http.SameSiteStrictMode, MaxAge: age})
}

func (a *app) adminLogin(w http.ResponseWriter, r *http.Request) {
	if !sameOrigin(r) { fail(w, 403, "Origem inválida."); return }
	if !a.admin.enabled(r) { fail(w, 503, a.adminUnavailableMessage()); return }
	var c credentials
	if !read(w, r, &c) { return }
	if !permitAuth(r, ":admin-panel:") { fail(w, 429, "Muitas tentativas. Aguarde um minuto."); return }
	if c.Username != "admin" || len(c.Password)>72 || bcrypt.CompareHashAndPassword(a.admin.hash, []byte(c.Password)) != nil { fail(w, 401, "Usuário ou senha incorretos."); return }
	var random [32]byte
	if _, err := rand.Read(random[:]); err != nil { fail(w, 503, "Tente novamente."); return }
	token := base64.RawURLEncoding.EncodeToString(random[:])
	key := sha256.Sum256([]byte(token))
	a.admin.mu.Lock()
	now := time.Now()
	for k, exp := range a.admin.tokens { if !now.Before(exp) { delete(a.admin.tokens,k) } }
	if old, err := r.Cookie(adminCookie); err == nil { delete(a.admin.tokens,sha256.Sum256([]byte(old.Value))) }
	if len(a.admin.tokens)>=64 { a.admin.mu.Unlock();fail(w,429,"Muitas sessões administrativas abertas.");return }
	a.admin.tokens[key] = now.Add(adminLifetime)
	a.admin.mu.Unlock()
	setAdminCookie(w,r,token,int(adminLifetime.Seconds()))
	reply(w,200,map[string]bool{"ok":true})
}

func (a *app) adminOnly(fn http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter,r *http.Request){
		if !sameOrigin(r) { fail(w,403,"Origem inválida.");return }
		if !a.admin.enabled(r) { fail(w,503,a.adminUnavailableMessage());return }
		if !a.admin.valid(r) { fail(w,401,"Entre no painel administrativo.");return }
		fn(w,r)
	}
}

func (a *app) adminRoutes(mux *http.ServeMux, dir string) {
	page := func(w http.ResponseWriter,r *http.Request){
		w.Header().Set("Cache-Control",liveCacheControl)
		w.Header().Set("X-Robots-Tag","noindex, nofollow")
		w.Header().Set("X-Frame-Options","DENY")
		http.ServeFile(w,r,filepath.Join(dir,"admin.html"))
	}
	mux.HandleFunc("GET /admin",page)
	mux.HandleFunc("GET /admin/{$}",page)
	mux.HandleFunc("POST /api/admin/login",a.adminLogin)
	mux.HandleFunc("GET /api/admin/session",a.adminOnly(func(w http.ResponseWriter,r *http.Request){reply(w,200,map[string]bool{"ok":true})}))
	mux.HandleFunc("POST /api/admin/logout",a.adminOnly(func(w http.ResponseWriter,r *http.Request){
		c,_:=r.Cookie(adminCookie)
		a.admin.mu.Lock()
		delete(a.admin.tokens,sha256.Sum256([]byte(c.Value)))
		a.admin.mu.Unlock()
		setAdminCookie(w,r,"",-1)
		reply(w,200,map[string]bool{"ok":true})
	}))
	mux.HandleFunc("GET /api/admin/world",a.adminOnly(a.adminWorld))
	mux.HandleFunc("PUT /api/admin/players/{id}/house-access",a.adminOnly(a.adminHouseAccess))
	mux.HandleFunc("PUT /api/admin/players/{id}/house-edit",a.adminOnly(a.adminHouseEdit))
	mux.HandleFunc("POST /api/admin/players/{id}/move",a.adminOnly(a.adminMove))
	mux.HandleFunc("POST /api/admin/players/{id}/construction/delete",a.adminOnly(a.adminDeleteConstruction))
}

type adminPlayer struct {
	ID string `json:"id"`
	Username string `json:"username"`
	Name string `json:"name"`
	Condo string `json:"condo"`
	OriginalVilla bool `json:"originalVilla"`
	HouseAccess bool `json:"houseAccess"`
	HouseEdit bool `json:"houseEdit"`
	Lot string `json:"lot"`
	Revision int64 `json:"revision"`
	ObjectCount int `json:"objectCount"`
	HasConstruction bool `json:"hasConstruction"`
	Archived bool `json:"archived"`
	Protected bool `json:"protected"`
}
type adminLot struct {
	Condo string `json:"condo"`
	ID string `json:"id"`
	Owner string `json:"owner"`
	OwnerName string `json:"ownerName"`
	Available bool `json:"available"`
}

func (a *app) adminWorld(w http.ResponseWriter,r *http.Request) {
	ctx:=r.Context()
	rows,err:=a.db.Query(ctx,`SELECT p.id,p.username,p.display_name,c.id,c.is_original,c.is_original AND (coalesce(l.lot_id='N3',false) OR EXISTS(SELECT 1 FROM principal_house_access h WHERE h.player_id=p.id)),c.is_original AND (coalesce(l.lot_id='N3',false) OR (EXISTS(SELECT 1 FROM principal_house_access h WHERE h.player_id=p.id) AND EXISTS(SELECT 1 FROM editors e WHERE e.condo_id=c.id AND e.lot_id='N3' AND e.player_id=p.id))),
 coalesce(l.lot_id,''),coalesce(l.revision,0),coalesce(jsonb_array_length(l.objects),0),coalesce(l.objects<>'[]'::jsonb OR l.facade<>'{}'::jsonb OR l.original<>'[]'::jsonb,false),EXISTS(SELECT 1 FROM lot_archives a WHERE a.condo_id=c.id AND a.player_id=p.id),(c.is_original AND coalesce(l.lot_id='N3',false)) FROM players p JOIN memberships m ON m.player_id=p.id JOIN condominiums c ON c.id=m.condo_id LEFT JOIN lots l ON l.condo_id=c.id AND l.owner_id=p.id ORDER BY c.is_original DESC,p.display_name,p.username`)
	if err!=nil {fail(w,503,"Não foi possível listar os jogadores.");return}
	players:=[]adminPlayer{}
	for rows.Next(){
		var p adminPlayer
		if err=rows.Scan(&p.ID,&p.Username,&p.Name,&p.Condo,&p.OriginalVilla,&p.HouseAccess,&p.HouseEdit,&p.Lot,&p.Revision,&p.ObjectCount,&p.HasConstruction,&p.Archived,&p.Protected);err!=nil {rows.Close();fail(w,503,"Não foi possível listar os jogadores.");return}
		players=append(players,p)
	}
	err=rows.Err();rows.Close()
	if err!=nil {fail(w,503,"Não foi possível listar os jogadores.");return}
	rows,err=a.db.Query(ctx,`SELECT l.condo_id,l.lot_id,coalesce(l.owner_id::text,''),coalesce(p.display_name,''),(l.owner_id IS NULL AND l.objects='[]'::jsonb AND l.original='[]'::jsonb AND NOT(c.is_original AND l.lot_id='N3')) FROM lots l JOIN condominiums c ON c.id=l.condo_id LEFT JOIN players p ON p.id=l.owner_id ORDER BY l.condo_id,l.lot_id`)
	if err!=nil {fail(w,503,"Não foi possível listar os terrenos.");return}
	defer rows.Close()
	lots:=[]adminLot{}
	for rows.Next(){
		var l adminLot
		if err=rows.Scan(&l.Condo,&l.ID,&l.Owner,&l.OwnerName,&l.Available);err!=nil {fail(w,503,"Não foi possível listar os terrenos.");return}
		lots=append(lots,l)
	}
	if rows.Err()!=nil {fail(w,503,"Não foi possível listar os terrenos.");return}
	reply(w,200,map[string]any{"players":players,"lots":lots})
}

func (a *app) adminTarget(w http.ResponseWriter,r *http.Request)(player,bool){
	var p player
	id:=r.PathValue("id")
	if !uuidPattern.MatchString(id) {fail(w,400,"Jogador inválido.");return p,false}
	err:=a.db.QueryRow(r.Context(),`SELECT p.id,c.id,c.is_original FROM players p JOIN memberships m ON m.player_id=p.id JOIN condominiums c ON c.id=m.condo_id WHERE p.id=$1`,id).Scan(&p.ID,&p.Condo,&p.OriginalVilla)
	if errors.Is(err,pgx.ErrNoRows) {fail(w,404,"Jogador não encontrado.");return p,false}
	if err!=nil {fail(w,503,"Não foi possível consultar o jogador.");return p,false}
	return p,true
}

func (a *app) adminHouseAccess(w http.ResponseWriter,r *http.Request){
	var in struct { Allow *bool }
	if !read(w,r,&in){return}
	if in.Allow==nil{fail(w,400,"Informe a permissão.");return}
	p,ok:=a.adminTarget(w,r);if !ok{return}
	if !p.OriginalVilla{fail(w,409,"Este jogador pertence a outra vila.");return}
	ctx:=r.Context()
	tx,err:=a.db.Begin(ctx);if err!=nil{fail(w,503,"Tente novamente.");return};defer tx.Rollback(ctx)
	if _,err=tx.Exec(ctx,`SELECT pg_advisory_xact_lock(672220)`);err!=nil{fail(w,503,"Tente novamente.");return}
	var owner bool
	if err=tx.QueryRow(ctx,`SELECT coalesce(owner_id=$2,false) FROM lots WHERE condo_id=$1 AND lot_id='N3' FOR UPDATE`,p.Condo,p.ID).Scan(&owner);err!=nil{fail(w,503,"Casa principal indisponível.");return}
	if owner && !*in.Allow {fail(w,409,"O proprietário da casa principal possui acesso permanente.");return}
	if *in.Allow{
		_,err=tx.Exec(ctx,`INSERT INTO principal_house_access(player_id) VALUES($1) ON CONFLICT DO NOTHING`,p.ID)
	}else{
		_,err=tx.Exec(ctx,`DELETE FROM principal_house_access WHERE player_id=$1`,p.ID)
		for _,q:=range []string{
			`DELETE FROM editors WHERE condo_id=$1 AND lot_id='N3' AND player_id=$2`,
			`DELETE FROM editor_invites WHERE condo_id=$1 AND lot_id='N3' AND recipient_id=$2`,
			`DELETE FROM visitors WHERE condo_id=$1 AND lot_id='N3' AND player_id=$2`,
		}{if err==nil{_,err=tx.Exec(ctx,q,p.Condo,p.ID)}}
		if err==nil{_,err=tx.Exec(ctx,`UPDATE lots SET revision=revision+1 WHERE condo_id=$1 AND lot_id='N3'`,p.Condo)}
	}
	if err!=nil||tx.Commit(ctx)!=nil{fail(w,503,"Não foi possível salvar a permissão.");return}
	a.hub.broadcast(p.Condo,map[string]any{"type":"world","admin":true},"")
	reply(w,200,map[string]bool{"ok":true})
}

// Editing is a separate permission from visiting. Reuse the lot's normal
// editor ACL so the same authorization applies to every construction save.
func (a *app) adminHouseEdit(w http.ResponseWriter,r *http.Request){
 var in struct { Allow *bool }
 if !read(w,r,&in){return}
 if in.Allow==nil{fail(w,400,"Informe a permissão.");return}
 p,ok:=a.adminTarget(w,r);if !ok{return}
 if !p.OriginalVilla{fail(w,409,"Este jogador pertence a outra vila.");return}
 ctx:=r.Context()
 tx,err:=a.db.Begin(ctx);if err!=nil{fail(w,503,"Tente novamente.");return};defer tx.Rollback(ctx)
 if _,err=tx.Exec(ctx,`SELECT pg_advisory_xact_lock(672220)`);err!=nil{fail(w,503,"Tente novamente.");return}
 var owner,claimed,visit bool
 if err=tx.QueryRow(ctx,`SELECT coalesce(owner_id=$2,false),owner_id IS NOT NULL,EXISTS(SELECT 1 FROM principal_house_access WHERE player_id=$2) FROM lots WHERE condo_id=$1 AND lot_id='N3' FOR UPDATE`,p.Condo,p.ID).Scan(&owner,&claimed,&visit);err!=nil{fail(w,503,"Casa principal indisponível.");return}
 if owner {
  if !*in.Allow{fail(w,409,"O proprietário da casa principal possui edição permanente.");return}
  reply(w,200,map[string]bool{"ok":true});return
 }
 if *in.Allow{
  if !visit{fail(w,409,"Libere o acesso à casa principal antes de autorizar a edição.");return}
  if !claimed{fail(w,409,"A casa principal ainda não possui um proprietário.");return}
  _,err=tx.Exec(ctx,`INSERT INTO editors(condo_id,lot_id,player_id) VALUES($1,'N3',$2) ON CONFLICT DO NOTHING`,p.Condo,p.ID)
 }else{
  _,err=tx.Exec(ctx,`DELETE FROM editors WHERE condo_id=$1 AND lot_id='N3' AND player_id=$2`,p.Condo,p.ID)
  // Invalidate in-flight saves that started before the permission was revoked.
  if err==nil{_,err=tx.Exec(ctx,`UPDATE lots SET revision=revision+1 WHERE condo_id=$1 AND lot_id='N3'`,p.Condo)}
 }
 // An outstanding invitation must not regrant a revoked permission later.
 if err==nil{_,err=tx.Exec(ctx,`DELETE FROM editor_invites WHERE condo_id=$1 AND lot_id='N3' AND recipient_id=$2`,p.Condo,p.ID)}
 if err!=nil||tx.Commit(ctx)!=nil{fail(w,503,"Não foi possível salvar a permissão de edição.");return}
 a.hub.broadcast(p.Condo,map[string]any{"type":"world","admin":true},"")
 reply(w,200,map[string]bool{"ok":true})
}

func (a *app) adminMove(w http.ResponseWriter,r *http.Request){
	var in struct {From string;Lot string;Revision int64}
	if !read(w,r,&in){return}
	if _,ok:=lotBounds(in.Lot);!ok{fail(w,400,"Escolha um terreno.");return}
	p,ok:=a.adminTarget(w,r);if !ok{return}
	if p.OriginalVilla&&(in.From=="N3"||in.Lot=="N3"){fail(w,409,"A casa principal está protegida.");return}
	// Reuse the same transactional relocation/claim and coordinate translation as the game.
	raw,_:=json.Marshal(in)
	r.Body=io.NopCloser(bytes.NewReader(raw))
	if in.From==""{a.claim(w,r,p);return}
	a.relocate(w,r,p)
}

func (a *app) adminDeleteConstruction(w http.ResponseWriter,r *http.Request){
	var in struct{From string;Revision int64;Confirm bool}
	if !read(w,r,&in){return}
	if !in.Confirm{fail(w,400,"Confirme a exclusão.");return}
	p,ok:=a.adminTarget(w,r);if !ok{return}
	if p.OriginalVilla&&in.From=="N3"{fail(w,409,"A casa principal está protegida.");return}
	ctx:=r.Context()
	tx,err:=a.db.Begin(ctx);if err!=nil{fail(w,503,"Tente novamente.");return};defer tx.Rollback(ctx)
	if _,err=tx.Exec(ctx,`SELECT pg_advisory_xact_lock(672219),pg_advisory_xact_lock(672220)`);err!=nil{fail(w,503,"Tente novamente.");return}
	if in.From==""{
		// Never delete an archive that has already been restored to a current lot.
		result,e:=tx.Exec(ctx,`INSERT INTO admin_construction_backups(condo_id,player_id,source_lot,record) SELECT condo_id,player_id,source_lot,to_jsonb(a) FROM lot_archives a WHERE condo_id=$1 AND player_id=$2 AND NOT EXISTS(SELECT 1 FROM lots l WHERE l.condo_id=$1 AND l.owner_id=$2)`,p.Condo,p.ID)
		if e!=nil{fail(w,503,"Não foi possível guardar a cópia.");return}
		if result.RowsAffected()!=1{fail(w,409,"Construção alterada. Atualize o painel.");return}
		_,err=tx.Exec(ctx,`DELETE FROM lot_archives WHERE condo_id=$1 AND player_id=$2`,p.Condo,p.ID)
	}else{
		if _,ok=lotBounds(in.From);!ok{fail(w,400,"Terreno inválido.");return}
		var record json.RawMessage
		err=tx.QueryRow(ctx,`SELECT to_jsonb(l) FROM lots l WHERE condo_id=$1 AND lot_id=$2 AND owner_id=$3 AND revision=$4 AND original='[]'::jsonb AND (objects<>'[]'::jsonb OR facade<>'{}'::jsonb) FOR UPDATE`,p.Condo,in.From,p.ID,in.Revision).Scan(&record)
		if errors.Is(err,pgx.ErrNoRows){fail(w,409,"Construção alterada ou vazia. Atualize o painel.");return}
		if err!=nil{fail(w,503,"Não foi possível consultar a construção.");return}
		if _,err=tx.Exec(ctx,`INSERT INTO admin_construction_backups(condo_id,player_id,source_lot,record) VALUES($1,$2,$3,$4::jsonb)`,p.Condo,p.ID,in.From,string(record));err!=nil{fail(w,503,"Não foi possível guardar a cópia.");return}
		_,err=tx.Exec(ctx,`UPDATE lots SET objects='[]',facade='{}',revision=revision+1 WHERE condo_id=$1 AND lot_id=$2`,p.Condo,in.From)
	}
	if err!=nil||tx.Commit(ctx)!=nil{fail(w,503,"Não foi possível excluir a construção.");return}
	a.hub.broadcast(p.Condo,map[string]any{"type":"world","admin":true},"")
	reply(w,200,map[string]bool{"ok":true})
}
