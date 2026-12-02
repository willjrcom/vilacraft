package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestSharedWorldIntegration(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("requires dedicated TEST_DATABASE_URL")
	}
	ctx := context.Background()
	admin, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer admin.Close()
	schema := fmt.Sprintf("vilacraft_test_%d", time.Now().UnixNano())
	if _, err = admin.Exec(ctx, "CREATE SCHEMA "+schema); err != nil {
		t.Fatal(err)
	}
	defer admin.Exec(ctx, "DROP SCHEMA "+schema+" CASCADE")
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatal(err)
	}
	cfg.ConnConfig.RuntimeParams["search_path"] = schema
	db, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	sql, _ := migrations.ReadFile("schema.sql")
	if _, err = db.Exec(ctx, string(sql)); err != nil {
		t.Fatal(err)
	}
	a := &app{db: db, hub: &hub{rooms: map[string]map[string]*peer{}}}
	srv := httptest.NewServer(a.handler(t.TempDir()))
	defer srv.Close()
	client := func() *http.Client {
		jar, _ := cookiejar.New(nil)
		return &http.Client{Jar: jar, Timeout: 5 * time.Second}
	}
	alice, bob := client(), client()
	call := func(c *http.Client, method, path string, data any, want int) map[string]any {
		var body bytes.Buffer
		if data != nil {
			_ = json.NewEncoder(&body).Encode(data)
		}
		req, _ := http.NewRequest(method, srv.URL+"/api/"+path, &body)
		req.Header.Set("Content-Type", "application/json")
		res, err := c.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		out := map[string]any{}
		_ = json.NewDecoder(res.Body).Decode(&out)
		if res.StatusCode != want {
			t.Fatalf("%s %s: expected %d got %d: %v", method, path, want, res.StatusCode, out)
		}
		return out
	}
	call(alice, "GET", "world", nil, 401)
	a1 := call(alice, "POST", "auth/register", map[string]string{"username": "alice", "password": "testpassword"}, 201)
	call(bob, "POST", "auth/register", map[string]any{"username": "bob", "password": "testpassword", "condo": a1["condo"]}, 201)
	world := call(alice, "GET", "world", nil, 200)
	if len(world["lots"].([]any)) != 20 {
		t.Fatal("expected 20 lots")
	}
	call(alice, "POST", "lots/claim", map[string]string{"lot": "N3"}, 200)
	call(bob, "POST", "lots/claim", map[string]string{"lot": "N3"}, 409)
	call(bob, "POST", "lots/claim", map[string]string{"lot": "N4"}, 200)
	object := map[string]any{"id": "chair-1", "type": "chair", "x": 0, "y": 0, "z": 0, "w": .5, "h": .9, "d": .5, "angle": 0, "color": 1}
	state := map[string]any{"revision": 0, "objects": []any{object}, "original": []any{}}
	call(bob, "PUT", "lots/N3", state, 409)
	call(alice, "PUT", "lots/N3", state, 200)
	call(alice, "PUT", "lots/N3", state, 409)
	call(alice, "POST", "editors", map[string]any{"username": "bob", "allow": true}, 200)
	state["revision"] = 1
	call(bob, "PUT", "lots/N3", state, 200)
	call(alice, "POST", "editors", map[string]any{"username": "bob", "allow": false}, 200)
	state["revision"] = 2
	call(bob, "PUT", "lots/N3", state, 409)
	// Browser-equivalent cookie authentication for two independent connections.
	dial := func(c *http.Client) *websocket.Conn {
		u, _ := url.Parse(srv.URL)
		h := http.Header{}
		for _, cookie := range c.Jar.Cookies(u) {
			h.Add("Cookie", cookie.Name+"="+cookie.Value)
		}
		ws, _, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(srv.URL, "http")+"/api/ws", h)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { ws.Close() })
		return ws
	}
	wa, wb := dial(alice), dial(bob)
	time.Sleep(100 * time.Millisecond)
	if err := wa.WriteJSON(pose{X: 0, Y: 0, Z: 0, Yaw: .5, Moving: true}); err != nil {
		t.Fatal(err)
	}
	wb.SetReadDeadline(time.Now().Add(5 * time.Second))
	var msg map[string]any
	if err := wb.ReadJSON(&msg); err != nil {
		t.Fatal(err)
	}
	if msg["type"] != "pose" || msg["id"] != a1["id"] || msg["moving"] != true {
		t.Fatalf("unexpected pose: %v", msg)
	}
}
