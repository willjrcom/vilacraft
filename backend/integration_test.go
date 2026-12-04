package main

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"image"
	"image/jpeg"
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
	t.Setenv("MAX_OBJECTS_PER_LOT", "3000")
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
	call(client(), "POST", "auth/register", map[string]string{"username": "invalid_sex", "password": "testpassword", "sex": "invalid"}, 400)
	a1 := call(alice, "POST", "auth/register", map[string]string{"username": "alice", "password": "testpassword", "sex": "female"}, 201)
	b1 := call(bob, "POST", "auth/register", map[string]any{"username": "bob", "password": "testpassword", "condo": a1["condo"]}, 201)
	if _, err := db.Exec(ctx, `INSERT INTO principal_house_access(player_id) VALUES($1)`, b1["id"]); err != nil {
		t.Fatal(err)
	}
	world := call(alice, "GET", "world", nil, 200)
	initialOutfit := world["player"].(map[string]any)["outfit"].(map[string]any)
	if initialOutfit["sex"] != "female" || initialOutfit["hair"] != "long" {
		t.Fatal("registration did not save the chosen character")
	}
	if world["player"].(map[string]any)["originalVilla"] != true {
		t.Fatal("first village must be original")
	}
	if len(world["lots"].([]any)) != 40 {
		t.Fatal("expected 40 lots")
	}
	call(client(), "POST", "auth/login", map[string]string{"username": "alice", "password": "wrongpassword"}, 401)
	// The nickname is editable while the login and the original color remain unchanged.
	call(alice, "POST", "profile", map[string]any{"name": "<script>"}, 400)
	call(alice, "POST", "profile", map[string]any{}, 400)
	call(alice, "POST", "profile", map[string]any{"color": -1}, 400)
	call(alice, "POST", "profile", map[string]any{"sex": "invalid"}, 400)
	call(alice, "POST", "profile", map[string]any{"sex": "male"}, 200)
	if call(alice, "GET", "me", nil, 200)["outfit"].(map[string]any)["sex"] != "male" {
		t.Fatal("profile did not save character choice")
	}
	before := call(alice, "GET", "me", nil, 200)
	call(alice, "POST", "profile", map[string]any{"name": "Alice da Vila"}, 200)
	after := call(alice, "GET", "me", nil, 200)
	if after["name"] != "Alice da Vila" || after["username"] != "alice" || after["color"] != before["color"] {
		t.Fatal("profile rename changed login or color")
	}
	call(alice, "POST", "profile", map[string]any{"color": 123456}, 200)
	if call(alice, "GET", "me", nil, 200)["name"] != "Alice da Vila" {
		t.Fatal("color update changed display name")
	}
	members := call(bob, "GET", "world", nil, 200)["members"].([]any)
	if len(members) != 2 || members[0].(map[string]any)["name"] != "Alice da Vila" {
		t.Fatal("same-villa roster did not reflect profile")
	}
	// Restore original test fixture values for the rest of the integration flow.
	call(alice, "POST", "profile", map[string]any{"name": "alice", "color": before["color"]}, 200)
	// Profile photos are optional, bounded, stripped of metadata and private to the villa.
	var photo bytes.Buffer
	if err := jpeg.Encode(&photo, image.NewRGBA(image.Rect(0, 0, 128, 128)), nil); err != nil {
		t.Fatal(err)
	}
	call(alice, "POST", "avatar", map[string]string{"photo": "invalid"}, 400)
	call(alice, "POST", "avatar", map[string]string{"photo": base64.StdEncoding.EncodeToString(photo.Bytes())}, 200)
	if call(alice, "GET", "me", nil, 200)["hasAvatar"] != true {
		t.Fatal("avatar not saved")
	}
	path := srv.URL + "/api/avatar/" + a1["id"].(string)
	photoResponse, err := bob.Get(path)
	if err != nil {
		t.Fatal(err)
	}
	if photoResponse.StatusCode != 200 || photoResponse.Header.Get("Content-Type") != "image/jpeg" {
		t.Fatal("same-villa photo access failed")
	}
	photoResponse.Body.Close()
	anonymous, err := client().Get(path)
	if err != nil {
		t.Fatal(err)
	}
	if anonymous.StatusCode != 401 {
		t.Fatal("anonymous photo access allowed")
	}
	anonymous.Body.Close()
	var privateCondo string
	if err = db.QueryRow(ctx, `INSERT INTO condominiums(name) VALUES('Outra vila') RETURNING id`).Scan(&privateCondo); err != nil {
		t.Fatal(err)
	}
	stranger := client()
	call(stranger, "POST", "auth/register", map[string]any{"username": "stranger", "password": "testpassword", "condo": privateCondo}, 201)
	cross, err := stranger.Get(path)
	if err != nil {
		t.Fatal(err)
	}
	if cross.StatusCode != 404 {
		t.Fatal("cross-villa photo access allowed")
	}
	cross.Body.Close()
	strangerWorld := call(stranger, "GET", "world", nil, 200)
	if strangerWorld["player"].(map[string]any)["originalVilla"] != false {
		t.Fatal("other village cannot be original")
	}
	otherMembers := strangerWorld["members"].([]any)
	if len(otherMembers) != 1 || otherMembers[0].(map[string]any)["username"] != "stranger" {
		t.Fatal("cross-villa roster leaked")
	}
	t.Setenv("PORTRAIT_DIR", t.TempDir())
	dir := os.Getenv("PORTRAIT_DIR")
	// Minimal fixture tests the authenticated route without committing family photos.
	if err := os.WriteFile(dir+"/rosto-rapaz.webp", []byte("RIFF0000WEBPfixture"), 0600); err != nil {
		t.Fatal(err)
	}
	for _, test := range []struct {
		c      *http.Client
		status int
	}{{alice, 200}, {bob, 200}, {stranger, 404}, {client(), 401}} {
		response, err := test.c.Get(srv.URL + "/api/house/portrait/rapaz")
		if err != nil {
			t.Fatal(err)
		}
		response.Body.Close()
		if response.StatusCode != test.status {
			t.Fatalf("portrait status %d != %d", response.StatusCode, test.status)
		}
		if test.status == 200 && (response.Header.Get("Content-Type") != "image/webp" || response.Header.Get("Cache-Control") != "private, no-store") {
			t.Fatal("portrait privacy headers missing")
		}
	}
	call(alice, "POST", "avatar", map[string]string{"photo": ""}, 200)
	if call(alice, "GET", "me", nil, 200)["hasAvatar"] != false {
		t.Fatal("avatar not removed")
	}
	call(bob, "GET", "avatar/"+a1["id"].(string), nil, 404)
	call(alice, "POST", "lots/claim", map[string]string{"lot": "N3"}, 200)
	call(bob, "POST", "lots/claim", map[string]string{"lot": "N3"}, 409)
	call(bob, "POST", "lots/claim", map[string]string{"lot": "N4"}, 200)
	chairObject := map[string]any{"id": "chair-1", "type": "chair", "x": 0, "y": 0, "z": 0, "w": .5, "h": .9, "d": .5, "angle": 0, "color": 1, "finish": "oak"}
	state := map[string]any{"revision": 0, "objects": []any{chairObject}, "original": []any{}}
	call(bob, "PUT", "lots/N3", state, 409)
	call(alice, "PUT", "lots/N3", state, 200)
	call(alice, "PUT", "lots/N3", state, 409)
	call(alice, "POST", "editors", map[string]any{"username": "bob", "allow": true}, 200)
	call(bob, "PUT", "lots/N3", state, 409)
	invites := call(bob, "GET", "world", nil, 200)["permissions"].([]any)
	if len(invites) != 1 {
		t.Fatalf("expected a pending invitation: %v", invites)
	}
	inv := invites[0].(map[string]any)
	call(alice, "POST", "editor-invites/respond", map[string]any{"id": inv["id"], "accept": true}, 404)
	call(bob, "POST", "editor-invites/respond", map[string]any{"id": inv["id"], "accept": false}, 200)
	call(alice, "POST", "editors", map[string]any{"username": "bob", "allow": true}, 200)
	inv = call(bob, "GET", "world", nil, 200)["permissions"].([]any)[0].(map[string]any)
	call(bob, "POST", "editor-invites/respond", map[string]any{"id": inv["id"], "accept": true}, 200)
	call(bob, "POST", "editor-invites/respond", map[string]any{"id": inv["id"], "accept": true}, 404)

	state["revision"] = 1
	call(bob, "PUT", "lots/N3", state, 200)
	call(alice, "POST", "editors", map[string]any{"username": "bob", "allow": false}, 200)
	state["revision"] = 2
	bad := map[string]any{"revision": 2, "objects": []any{chairObject, chairObject}, "original": []any{}}
	call(alice, "PUT", "lots/N3", bad, 400)
	bad["objects"] = []any{}
	bad["original"] = []any{map[string]any{"id": "unknown", "x": 0, "y": 0, "z": 0}}
	call(alice, "PUT", "lots/N3", bad, 400)
	call(bob, "PUT", "lots/N3", state, 409)
	// Outfits are limited to the catalog and stored only for the authenticated player.
	if call(alice, "GET", "me", nil, 200)["characterReady"] != false {
		t.Fatal("new player onboarding missing")
	}
	look := map[string]any{"shirt": "hoodie", "pants": "shorts", "hair": "curly", "hat": "cap", "glasses": "square", "pantsColor": 123, "hairColor": 456, "hatColor": 789}
	call(alice, "POST", "outfit", map[string]any{"outfit": look, "color": -1}, 400)
	call(alice, "POST", "outfit", map[string]any{"outfit": look, "color": 123456}, 200)
	me := call(alice, "GET", "me", nil, 200)
	if me["characterReady"] != true || me["outfit"].(map[string]any)["shirt"] != "hoodie" || me["outfit"].(map[string]any)["sex"] != "male" {
		t.Fatal("appearance not saved")
	}
	sharedAppearance := false
	for _, raw := range call(bob, "GET", "world", nil, 200)["members"].([]any) {
		member := raw.(map[string]any)
		if member["username"] == "alice" && member["outfit"].(map[string]any)["hat"] == "cap" && member["outfit"].(map[string]any)["sex"] == "male" {
			sharedAppearance = true
		}
	}
	if !sharedAppearance {
		t.Fatal("appearance not shared")
	}
	if call(bob, "GET", "me", nil, 200)["characterReady"] != false {
		t.Fatal("other account was modified")
	}
	// An independent session can log in and read the persisted state.
	other := client()
	call(other, "POST", "auth/login", map[string]string{"username": "alice", "password": "testpassword"}, 200)
	reloaded := call(other, "GET", "world", nil, 200)
	found := false
	for _, raw := range reloaded["lots"].([]any) {
		l := raw.(map[string]any)
		if l["id"] == "N3" {
			found = l["revision"] == float64(2) && len(l["objects"].([]any)) == 1 && l["objects"].([]any)[0].(map[string]any)["finish"] == "oak"
		}
	}
	if !found {
		t.Fatal("persisted state missing after new login")
	}
	call(other, "POST", "auth/logout", map[string]any{}, 200)
	call(other, "GET", "world", nil, 401)
	// Social invitations and visit access are private to the same village.
	call(alice, "POST", "friends", map[string]string{"username": "stranger", "action": "invite"}, 404)
	call(alice, "POST", "friends", map[string]string{"username": "bob", "action": "invite"}, 200)
	friends := call(bob, "GET", "world", nil, 200)["friends"].([]any)
	if len(friends) != 1 || friends[0].(map[string]any)["kind"] != "received" {
		t.Fatal("friend invitation missing")
	}
	call(bob, "POST", "friends", map[string]string{"username": "alice", "action": "accept"}, 200)
	friends = call(alice, "GET", "world", nil, 200)["friends"].([]any)
	if len(friends) != 1 || friends[0].(map[string]any)["kind"] != "accepted" {
		t.Fatal("friend acceptance missing")
	}
	findLot := func(c *http.Client, id string) map[string]any {
		for _, raw := range call(c, "GET", "world", nil, 200)["lots"].([]any) {
			l := raw.(map[string]any)
			if l["id"] == id {
				return l
			}
		}
		t.Fatal("lot not found")
		return nil
	}
	call(bob, "POST", "visitors", map[string]string{"action": "invited"}, 200)
	if findLot(alice, "N4")["visitable"] != false {
		t.Fatal("restricted visit allowed")
	}
	call(bob, "POST", "visitors", map[string]string{"action": "allow", "username": "alice"}, 200)
	if findLot(alice, "N4")["visitable"] != true {
		t.Fatal("visit grant missing")
	}
	// Move then archive and restore a real object without losing its configuration.
	bobObject := map[string]any{"id": "chair-b", "type": "chair", "x": 22.06, "y": 0, "z": 0, "w": .5, "h": .9, "d": .5, "angle": 0, "color": 1}
	call(bob, "PUT", "lots/N4", map[string]any{"revision": 0, "objects": []any{bobObject}, "original": []any{}}, 200)
	facade := facadeConfig{Wall:"modern",Gate:"lift",WallColor:0xabcdef,GateColor:0x334455,SignText:"Casa do Bob",SignStyle:"wood",SignSide:"right"}
	call(alice,"PUT","lots/N4/facade",map[string]any{"revision":1,"facade":facade},409)
	invalidFacade:=facade
	invalidFacade.Gate="invalid"
	call(bob,"PUT","lots/N4/facade",map[string]any{"revision":1,"facade":invalidFacade},400)
	savedFacade:=call(bob,"PUT","lots/N4/facade",map[string]any{"revision":1,"facade":facade},200)
	if findLot(alice,"N4")["facade"].(map[string]any)["gate"]!="lift"{t.Fatal("facade not shared with neighbors")}
	call(bob,"PUT","lots/N4/facade",map[string]any{"revision":1,"facade":facade},409)
	call(bob, "POST", "lots/relocate", map[string]any{"from": "N4", "lot": "N5", "revision": savedFacade["revision"]}, 200)
	moved := findLot(bob, "N5")
	obj := moved["objects"].([]any)[0].(map[string]any)
	if obj["id"] != "chair-b" || obj["x"].(float64) < 54.059 || obj["x"].(float64) > 54.061 || moved["visitMode"] != "invited" {
		t.Fatalf("move failed: %v", moved)
	}
	if moved["facade"].(map[string]any)["signText"]!="Casa do Bob" || len(findLot(bob,"N4")["facade"].(map[string]any))!=0{t.Fatal("facade did not move with lot")}
	if len(findLot(bob, "N4")["objects"].([]any)) != 0 {
		t.Fatal("old lot not cleared")
	}
	call(bob, "POST", "lots/relocate", map[string]any{"from": "N5", "lot": "", "revision": moved["revision"]}, 200)
	if call(bob, "GET", "world", nil, 200)["archivedConstruction"] != true {
		t.Fatal("construction not archived")
	}
	call(bob, "POST", "lots/claim", map[string]string{"lot": "N4"}, 200)
	restoredLot:=findLot(bob,"N4")
	if restoredLot["facade"].(map[string]any)["gate"]!="lift"{t.Fatal("archived facade not restored")}
	restored := restoredLot["objects"].([]any)
	if len(restored) != 1 || restored[0].(map[string]any)["id"] != "chair-b" {
		t.Fatal("construction not restored")
	}
	// An already installed legacy entrance gate may be replaced visually
	// only through the facade settings, not moved or deleted via object writes.
	legacyGate:=map[string]any{"id":"fixed-entry","type":"gatehousemetal","x":22.06,"y":0,"z":16.413,"w":4,"h":2.1,"d":.2,"angle":0,"color":1}
	gateSaved:=call(bob,"PUT","lots/N4",map[string]any{"revision":restoredLot["revision"],"objects":[]any{restored[0],legacyGate},"original":[]any{}},200)
	call(bob,"PUT","lots/N4",map[string]any{"revision":gateSaved["revision"],"objects":[]any{restored[0]},"original":[]any{}},409)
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
	if err := wa.WriteJSON(pose{X: 2, Y: 0, Z: 1, Yaw: .5, Moving: true}); err != nil {
		t.Fatal(err)
	}
	wb.SetReadDeadline(time.Now().Add(5 * time.Second))
	var msg map[string]any
	for {
		if err := wb.ReadJSON(&msg); err != nil {
			t.Fatal(err)
		}
		if msg["type"] == "presence" && len(msg["players"].([]any)) != 2 {
			t.Fatal("incorrect presence roster")
		}
		if msg["type"] == "pose" {
			break
		}
	}
	if msg["type"] != "pose" || msg["id"] != a1["id"] || msg["moving"] != true {
		t.Fatalf("unexpected pose: %v", msg)
	}
	position := call(alice, "GET", "world", nil, 200)["position"].(map[string]any)
	if position["x"] != float64(2) || position["z"] != float64(1) || position["remainingMs"].(float64) <= 0 || position["remainingMs"].(float64) > 300000 {
		t.Fatalf("position not saved: %v", position)
	}
	// Vehicles are ephemeral and accepted on roads and accessible lots.
	for _, v := range []struct {
		z                 float64
		vehicle, expected string
	}{
		{22, "car", "car"}, {22, "bike", "bike"}, {0, "car", "car"},
	} {
		time.Sleep(90 * time.Millisecond)
		if err := wa.WriteJSON(pose{X: 2, Z: v.z, Yaw: 1.5707963267948966, Vehicle: v.vehicle}); err != nil {
			t.Fatal(err)
		}
		for {
			msg = nil
			if err := wb.ReadJSON(&msg); err != nil {
				t.Fatal(err)
			}
			if msg["type"] == "pose" {
				if msg["vehicle"] != v.expected {
					t.Fatalf("unexpected vehicle pose: %v", msg)
				}
				break
			}
		}
	}
	// Back to the menu: the same authenticated connection should now be
	// resting, and the first valid pose must wake it again.
	if err := wa.WriteJSON(map[string]string{"type": "sleep"}); err != nil {
		t.Fatal(err)
	}
	waitPlaying := func(expected bool) {
		t.Helper()
		wb.SetReadDeadline(time.Now().Add(5 * time.Second))
		for {
				var event map[string]any
				if err := wb.ReadJSON(&event); err != nil {
					t.Fatal(err)
				}
				if event["type"] != "presence" { continue }
				for _, entry := range event["players"].([]any) {
					member := entry.(map[string]any)
					if member["id"] == a1["id"] && member["playing"] == expected { return }
				}
			}
	}
	waitPlaying(false)
 position = call(alice, "GET", "world", nil, 200)["position"].(map[string]any)
 if position["z"] != float64(0) || position["remainingMs"].(float64) <= 0 {
  t.Fatalf("menu did not save latest position: %v", position)
 }
 memberPosition := func() map[string]any {
  t.Helper()
  for _, entry := range call(bob, "GET", "world", nil, 200)["members"].([]any) {
   member := entry.(map[string]any)
   if member["id"] == a1["id"] {
    if saved, ok := member["position"].(map[string]any); ok { return saved }
    return nil
   }
  }
  t.Fatal("resident missing")
  return nil
 }
 if saved := memberPosition(); saved == nil || saved["z"] != float64(0) {
  t.Fatalf("recent resident position missing: %v", saved)
 }
 if _, err := db.Exec(ctx, `UPDATE player_positions SET updated_at=now()-interval '5 minutes' WHERE player_id=$1`, a1["id"]); err != nil {
  t.Fatal(err)
 }
 position = call(alice, "GET", "world", nil, 200)["position"].(map[string]any)
 if position["remainingMs"] != float64(0) || memberPosition() != nil {
  t.Fatalf("expired position remained resumable: %v", position)
 }
 time.Sleep(90 * time.Millisecond)
	if err := wa.WriteJSON(pose{X: 2, Z: 1}); err != nil { t.Fatal(err) }
	waitPlaying(true)
	// Only the elected leader may send actor transforms; authorized carries
	// are broadcast without changing the persistent objects.
	if err := wa.WriteJSON(map[string]any{"type": "actors", "actors": []actorPose{{ID: "pet-0", X: 2, Y: 0, Z: 1}}}); err != nil {
		t.Fatal(err)
	}
	for {
		if err := wb.ReadJSON(&msg); err != nil {
			t.Fatal(err)
		}
		if msg["type"] == "actors" {
			break
		}
	}
	if msg["leader"] != a1["id"] {
		t.Fatalf("unexpected simulation leader: %v", msg)
	}
	time.Sleep(100 * time.Millisecond)
	if err := wa.WriteJSON(pose{X: 0, Y: 0, Z: 0, Carry: &carryPose{ID: "chair-1", Lot: "N3", X: 1, Y: 1, Z: 0}}); err != nil {
		t.Fatal(err)
	}
	for {
		if err := wb.ReadJSON(&msg); err != nil {
			t.Fatal(err)
		}
		if msg["type"] == "pose" && msg["x"] == float64(0) {
			break
		}
	}
	if msg["carry"] == nil {
		t.Fatal("authorized carry was not relayed")
	}
	if err := wb.WriteJSON(pose{X: 0, Y: 0, Z: 0, Carry: &carryPose{ID: "chair-1", Lot: "N3", X: 1, Y: 1, Z: 0}}); err != nil {
		t.Fatal(err)
	}
	wa.SetReadDeadline(time.Now().Add(5 * time.Second))
	for {
		if err := wa.ReadJSON(&msg); err != nil {
			t.Fatal(err)
		}
		if msg["type"] == "pose" && msg["x"] == float64(0) {
			break
		}
	}
	if msg["carry"] != nil {
		t.Fatal("unauthorized carry was relayed")
	}
	// Bob may prank Alice's visitable lot even though Bob cannot edit/carry
	// Alice's furniture. The owner sees the mark without a lot revision.
	if err := wb.WriteJSON(map[string]any{"type": "prank", "action": prankRequest{Kind: "spray", X: 1, Y: 1, NX: 1, Surface: true, Color: 0xff00ff}}); err != nil {
		t.Fatal(err)
	}
	wa.SetReadDeadline(time.Now().Add(5 * time.Second))
	for {
		msg = nil
		if err := wa.ReadJSON(&msg); err != nil { t.Fatal(err) }
		if msg["type"] == "prank" {
			e := msg["event"].(map[string]any)
			if e["kind"] != "spray" || e["actor"] == a1["id"] || e["color"] != float64(0xff00ff) {
				t.Fatalf("unexpected visitor prank: %v", msg)
			}
			break
		}
	}
	if revision := findLot(alice, "N3")["revision"]; revision != float64(2) {
		t.Fatalf("prank changed persistent lot revision: %v", revision)
	}
	time.Sleep(150 * time.Millisecond)
	if err := wb.WriteJSON(map[string]any{"type": "prank", "action": prankRequest{Kind: "clean", X: 1, Y: 1, NX: 1, Surface: true}}); err != nil { t.Fatal(err) }
	for {
		msg = nil
		if err := wa.ReadJSON(&msg); err != nil { t.Fatal(err) }
		if msg["type"] == "prank-remove" { break }
	}
	// Simulate an upgrade from the old twenty-lot schema without touching occupied lots.
	if _, err := db.Exec(ctx, `DELETE FROM lots WHERE condo_id=$1 AND left(lot_id,1) IN ('A','B')`, a1["condo"]); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 2; i++ {
		if _, err := db.Exec(ctx, string(sql)); err != nil {
			t.Fatal(err)
		}
	}
	upgraded := call(alice, "GET", "world", nil, 200)["lots"].([]any)
	if len(upgraded) != 40 {
		t.Fatal("migration must add exactly twenty plots")
	}
	for _, raw := range upgraded {
		l := raw.(map[string]any)
		if l["id"] == "N3" && (l["owner"] != a1["id"] || l["revision"] != float64(2) || len(l["objects"].([]any)) != 1) {
			t.Fatalf("migration changed original plot: %v", l)
		}
	}
	// Register 38 more members and connect all 40 simultaneously.
	peers := []*websocket.Conn{wa, wb}
	for i := 0; i < 38; i++ {
		guest := client()
		call(guest, "POST", "auth/register", map[string]any{"username": fmt.Sprintf("guest_%02d", i), "password": "testpassword", "condo": a1["condo"]}, 201)
		peers = append(peers, dial(guest))
	}
	call(client(), "POST", "auth/register", map[string]any{"username": "overflow", "password": "testpassword", "condo": a1["condo"]}, 409)
	created := call(client(), "POST", "auth/register", map[string]any{"username": "newvilla", "password": "testpassword"}, 201)
	if created["condo"] == a1["condo"] || created["condo"] == privateCondo {
		t.Fatal("uninvited player joined an existing villa")
	}
	time.Sleep(100 * time.Millisecond)
	if err = wa.WriteJSON(pose{X: 3, Y: 0, Z: 1, Yaw: .2}); err != nil {
		t.Fatal(err)
	}
	for _, ws := range peers[1:] {
		ws.SetReadDeadline(time.Now().Add(5 * time.Second))
		for {
			var received map[string]any
			if err = ws.ReadJSON(&received); err != nil {
				t.Fatal(err)
			}
			if received["type"] == "pose" && received["x"] == float64(3) {
				break
			}
		}
	}
	for _, ws := range peers {
		ws.Close()
	}

	// Dense 1 m construction must round-trip through the actual save route,
	// including a snapshot larger than the old 512 KiB request body cap.
	bounds, ok := lotBounds("N3")
	if !ok {
		t.Fatal("missing construction lot")
	}
	many := make([]object, maxLotObjects)
	for i := range many {
		many[i] = object{
			ID: fmt.Sprintf("module-%04d-%s", i, strings.Repeat("x", 80)),
			Type: "floor", X: bounds.L + .6 + float64(i%23),
			Z: bounds.T + .6 + float64((i/23)%32), Y: float64(i/(23*32))*2.5,
			W: 1, H: .05, D: 1, Color: 0xd3c9ba,
		}
	}
	rev := findLot(alice, "N3")["revision"]
	dense := map[string]any{"revision": rev, "objects": many, "original": []any{}}
	encoded, err := json.Marshal(dense)
	if err != nil || len(encoded) <= 512<<10 || len(encoded) > maxLotSaveBytes {
		t.Fatalf("expected a large but permitted snapshot: %d bytes, %v", len(encoded), err)
	}
	saved := call(alice, "PUT", "lots/N3", dense, 200)
	denseReloaded := findLot(alice, "N3")
	if denseReloaded["revision"] != saved["revision"] || len(denseReloaded["objects"].([]any)) != maxLotObjects {
		t.Fatal("large construction was truncated on reload")
	}
	extra := many[0]
	extra.ID = "one-over-limit"
	dense["objects"] = append(many, extra)
	dense["revision"] = saved["revision"]
	call(alice, "PUT", "lots/N3", dense, 400)
	if len(findLot(alice, "N3")["objects"].([]any)) != maxLotObjects {
		t.Fatal("rejected oversized construction altered saved objects")
	}
	// A smaller runtime limit must be reported, never discard existing
	// pieces, allow a non-growing save and reject any subsequent increase.
	t.Setenv("MAX_OBJECTS_PER_LOT", "1000")
	worldWithLimit := call(alice, "GET", "world", nil, 200)
	if worldWithLimit["limits"].(map[string]any)["maxObjectsPerLot"] != float64(1000) {
		t.Fatal("world did not report the configured per-lot limit")
	}
	dense["objects"] = many[:len(many)-1]
	dense["revision"] = saved["revision"]
	reduced := call(alice, "PUT", "lots/N3", dense, 200)
	dense["objects"] = many
	dense["revision"] = reduced["revision"]
	call(alice, "PUT", "lots/N3", dense, 400)
	if len(findLot(alice, "N3")["objects"].([]any)) != maxLotObjects-1 {
		t.Fatal("over-limit terrain could not remove a piece safely")
	}
}
