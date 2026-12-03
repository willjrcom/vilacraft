package main

import (
	"context"
	"embed"
	"encoding/json"
	"github.com/jackc/pgx/v5/pgxpool"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
)

//go:embed schema.sql
var migrations embed.FS

type app struct {
	db    *pgxpool.Pool
	hub   *hub
	admin *adminAuth
}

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
	if dec.Decode(new(any)) != io.EOF {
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
	a := &app{db: pool, admin: loadAdminAuth(), hub: &hub{rooms: map[string]map[string]*peer{}}}
	dir := os.Getenv("FRONTEND_DIR")
	if dir == "" {
		dir = "./frontend"
	}
	port := os.Getenv("PORT")
	if port == "" {
		port = "80"
	}
	server := &http.Server{Addr: ":" + port, Handler: a.handler(dir), ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 60 * time.Second}
	log.Print("VilaCraft listening on port ", port)
	log.Fatal(server.ListenAndServe())
}

func (a *app) handler(dir string) http.Handler {
	mux := http.NewServeMux()
	a.adminRoutes(mux, dir)
	mux.HandleFunc("POST /api/auth/register", a.register)
	mux.HandleFunc("POST /api/auth/login", a.login)
	mux.HandleFunc("POST /api/auth/logout", a.protected(a.logout))
	mux.HandleFunc("GET /api/me", a.protected(func(w http.ResponseWriter, r *http.Request, p player) { reply(w, 200, p) }))
	mux.HandleFunc("GET /api/world", a.protected(a.world))
	mux.HandleFunc("POST /api/lots/claim", a.protected(a.claim))
	mux.HandleFunc("POST /api/lots/relocate", a.protected(a.relocate))
	mux.HandleFunc("PUT /api/lots/{lot}", a.protected(a.saveLot))
	mux.HandleFunc("PUT /api/lots/{lot}/facade", a.protected(a.saveFacade))
	mux.HandleFunc("POST /api/outfit", a.protected(a.saveOutfit))
	mux.HandleFunc("POST /api/profile", a.protected(a.profile))
	mux.HandleFunc("POST /api/avatar", a.protected(a.updateAvatar))
	mux.HandleFunc("GET /api/avatar/{id}", a.protected(a.avatar))
	mux.HandleFunc("GET /api/house/portrait/{name}", a.protected(a.housePortrait))
	mux.HandleFunc("POST /api/friends", a.protected(a.friendAction))
	mux.HandleFunc("POST /api/visitors", a.protected(a.visitorAction))
	mux.HandleFunc("POST /api/editors", a.protected(a.grant))
	mux.HandleFunc("POST /api/editor-invites/respond", a.protected(a.respondInvite))
	mux.HandleFunc("GET /api/ws", a.protected(a.socket))
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		if a.db.Ping(r.Context()) != nil {
			fail(w, 503, "Banco indisponível.")
			return
		}
		reply(w, 200, map[string]string{"status": "ok"})
	})
	mux.Handle("/api/", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { fail(w, 404, "Rota não encontrada.") }))
	mux.HandleFunc("GET /{$}", indexPage(dir))
	mux.HandleFunc("GET /index.html", indexPage(dir))
	mux.HandleFunc("GET /atualizar", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", liveCacheControl)
		http.ServeFile(w, r, filepath.Join(dir, "atualizar.html"))
	})
	files := http.FileServer(http.Dir(dir))
	mux.Handle("/", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Installed clients must always check the current worker and manifest.
		if strings.HasSuffix(r.URL.Path, ".js") || strings.HasSuffix(r.URL.Path, ".html") || strings.HasSuffix(r.URL.Path, ".css") || r.URL.Path == "/manifest.webmanifest" {
			w.Header().Set("Cache-Control", liveCacheControl)
		}
		files.ServeHTTP(w, r)
	}))
	return mux
}
