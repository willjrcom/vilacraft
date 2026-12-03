package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

func TestAdminConfigurationDiagnostics(t *testing.T) {
	t.Setenv("ADMIN_DEV_MODE", "")
	for _, tc := range []struct{ password, want string }{
		{"", "não foi definida"},
		{"admin", "pelo menos 12 bytes"},
		{strings.Repeat(" ", 15), "não foi definida"},
		{strings.Repeat("x", 73), "72 bytes"},
	} {
		t.Setenv("ADMIN_PASSWORD", tc.password)
		a := &app{admin:loadAdminAuth()}
		if a.admin != nil {t.Fatal("invalid credentials enabled the panel")}
		h := a.handler(t.TempDir())
		for _, path := range []string{"/api/admin/session", "/api/admin/login"} {
			method := http.MethodGet
			if path == "/api/admin/login" {method = http.MethodPost}
			req := httptest.NewRequest(method, "https://example.test"+path, nil)
			rec := httptest.NewRecorder()
			h.ServeHTTP(rec, req)
			var body map[string]string
			if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {t.Fatal(err)}
			if rec.Code != 503 || !strings.Contains(body["error"], tc.want) || !strings.Contains(body["error"], "novo Deploy") {
				t.Fatalf("unexpected diagnostic: %d %s", rec.Code, rec.Body.String())
			}
			if tc.password != "" && len(tc.password) > 12 && strings.Contains(body["error"], tc.password) {t.Fatal("credential leaked")}
		}
	}
	t.Setenv("ADMIN_PASSWORD", "test-only-long-password")
	if loadAdminAuth() == nil {t.Fatal("valid explicit password did not enable admin")}
}

func TestAdminSessionIsolation(t *testing.T) {
	t.Setenv("ADMIN_PASSWORD", "")
	t.Setenv("ADMIN_DEV_MODE", "")
	if loadAdminAuth()!=nil {t.Fatal("admin must be disabled without explicit credentials")}
	t.Setenv("ADMIN_PASSWORD", "admin")
	if loadAdminAuth()!=nil {t.Fatal("weak production admin password enabled")}
	t.Setenv("ADMIN_PASSWORD", "")
	t.Setenv("ADMIN_DEV_MODE", "1")
	dev:=loadAdminAuth()
	local:=httptest.NewRequest("POST","http://localhost/api/admin/login",nil)
	local.RemoteAddr="127.0.0.1:12345"
	if !dev.enabled(local){t.Fatal("local development mode not available")}
	local.Host="vilacraft.example.com"
	if dev.enabled(local){t.Fatal("public hostname enabled development login")}
	local.Host="localhost"
	local.Header.Set("X-Forwarded-For","198.51.100.1")
	if dev.enabled(local){t.Fatal("proxied development login enabled")}
	local.Header.Del("X-Forwarded-For")
	local.RemoteAddr="198.51.100.1:12345"
	if dev.enabled(local){t.Fatal("remote development login enabled")}

	a:=&app{admin:newAdminAuth("test-only-long-password",false)}
	h:=a.handler(t.TempDir())
	request:=func(method,path,body,origin string,cookies ...*http.Cookie)*httptest.ResponseRecorder{
		req:=httptest.NewRequest(method,"https://example.test"+path,strings.NewReader(body))
		req.RemoteAddr="192.0.2.19:12345"
		if origin!=""{req.Header.Set("Origin",origin)}
		for _,c:=range cookies{req.AddCookie(c)}
		rec:=httptest.NewRecorder();h.ServeHTTP(rec,req);return rec
	}
	if rec:=request("GET","/api/admin/world","","",&http.Cookie{Name:"vilacraft_session",Value:"player"});rec.Code!=401{t.Fatalf("player session bypass: %d",rec.Code)}
	if rec:=request("POST","/api/admin/login",`{"username":"admin","password":"admin"}`,"");rec.Code!=401{t.Fatalf("weak password allowed: %d",rec.Code)}
	if rec:=request("POST","/api/admin/login",`{"username":"admin","password":"test-only-long-password"}`,"https://evil.test");rec.Code!=403{t.Fatalf("cross-origin login: %d",rec.Code)}
	rec:=request("POST","/api/admin/login",`{"username":"admin","password":"test-only-long-password"}`,"")
	if rec.Code!=200{t.Fatalf("login: %d %s",rec.Code,rec.Body.String())}
	cookies:=rec.Result().Cookies()
	if len(cookies)!=1{t.Fatal("missing admin cookie")}
	c:=cookies[0]
	if c.Name!=adminCookie||c.Path!="/api/admin"||!c.HttpOnly||!c.Secure||c.SameSite!=http.SameSiteStrictMode{t.Fatal("unsafe admin cookie")}
	if rec=request("GET","/api/admin/session","","",c);rec.Code!=200{t.Fatalf("session: %d",rec.Code)}
	if rec=request("POST","/api/admin/logout","","https://evil.test",c);rec.Code!=403{t.Fatalf("cross-origin logout: %d",rec.Code)}
	if rec=request("POST","/api/admin/logout","","",c);rec.Code!=200{t.Fatalf("logout: %d",rec.Code)}
	if rec=request("GET","/api/admin/session","","",c);rec.Code!=401{t.Fatalf("session survived logout: %d",rec.Code)}
}

func TestAdminWorldIntegration(t *testing.T) {
	dsn:=os.Getenv("TEST_DATABASE_URL")
	if dsn==""{t.Skip("requires dedicated TEST_DATABASE_URL")}
	ctx:=context.Background()
	conn,err:=pgxpool.New(ctx,dsn);if err!=nil{t.Fatal(err)};defer conn.Close()
	schema:=fmt.Sprintf("vila_admin_%d",time.Now().UnixNano())
	if _,err=conn.Exec(ctx,"CREATE SCHEMA "+schema);err!=nil{t.Fatal(err)}
	defer conn.Exec(ctx,"DROP SCHEMA "+schema+" CASCADE")
	cfg,err:=pgxpool.ParseConfig(dsn);if err!=nil{t.Fatal(err)}
	cfg.ConnConfig.RuntimeParams["search_path"]=schema
	db,err:=pgxpool.NewWithConfig(ctx,cfg);if err!=nil{t.Fatal(err)};defer db.Close()
	sql,_:=migrations.ReadFile("schema.sql")
	if _,err=db.Exec(ctx,string(sql));err!=nil{t.Fatal(err)}
	a:=&app{db:db,hub:&hub{rooms:map[string]map[string]*peer{}},admin:newAdminAuth("test-only-admin-password",false)}
	srv:=httptest.NewServer(a.handler(t.TempDir()));defer srv.Close()
	client:=func()*http.Client{jar,_:=cookiejar.New(nil);return &http.Client{Jar:jar,Timeout:5*time.Second}}
	admin,founder,guest,other:=client(),client(),client(),client()
	call:=func(c *http.Client,method,path string,data any,want int)map[string]any{
		t.Helper()
		var body bytes.Buffer
		if data!=nil{_ = json.NewEncoder(&body).Encode(data)}
		req,_:=http.NewRequest(method,srv.URL+"/api/"+path,&body)
		req.Header.Set("Content-Type","application/json")
		res,e:=c.Do(req);if e!=nil{t.Fatal(e)};defer res.Body.Close()
		out:=map[string]any{};_ = json.NewDecoder(res.Body).Decode(&out)
		if res.StatusCode!=want{t.Fatalf("%s %s: expected %d got %d: %v",method,path,want,res.StatusCode,out)}
		return out
	}
	f:=call(founder,"POST","auth/register",map[string]string{"username":"adminfounder","password":"testpassword"},201)
	g:=call(guest,"POST","auth/register",map[string]any{"username":"adminguest","password":"testpassword","condo":f["condo"]},201)
	o:=call(other,"POST","auth/register",map[string]string{"username":"adminother","password":"testpassword"},201)
	findLot:=func(c *http.Client,id string)map[string]any{
		t.Helper()
		for _,raw:=range call(c,"GET","world",nil,200)["lots"].([]any){l:=raw.(map[string]any);if l["id"]==id{return l}}
		t.Fatal("missing lot "+id);return nil
	}
	if findLot(guest,"N3")["visitable"]!=false{t.Fatal("unapproved guest has access")}
	call(guest,"POST","lots/claim",map[string]string{"lot":"N3"},409)
	call(founder,"POST","lots/claim",map[string]string{"lot":"N3"},200)
	call(founder,"POST","visitors",map[string]string{"action":"open"},403)
	call(founder,"POST","editors",map[string]any{"username":"adminguest","allow":true},403)
	call(guest,"GET","admin/world",nil,401)
	call(admin,"POST","admin/login",map[string]string{"username":"admin","password":"test-only-admin-password"},200)
	list:=call(admin,"GET","admin/world",nil,200)
	if len(list["players"].([]any))!=3||len(list["lots"].([]any))!=80{t.Fatal("admin roster incomplete")}
	groute:="admin/players/"+g["id"].(string)+"/"
	froute:="admin/players/"+f["id"].(string)+"/"
	oroute:="admin/players/"+o["id"].(string)+"/"
	call(admin,"PUT",oroute+"house-access",map[string]bool{"allow":true},409)
	call(admin,"PUT",froute+"house-access",map[string]bool{"allow":false},409)
 call(guest,"PUT",groute+"house-edit",map[string]bool{"allow":true},401)
 call(admin,"PUT",oroute+"house-edit",map[string]bool{"allow":true},409)
 call(admin,"PUT",froute+"house-edit",map[string]bool{"allow":false},409)
 call(admin,"PUT",groute+"house-edit",map[string]bool{"allow":true},409)
	call(admin,"POST",froute+"move",map[string]any{"from":"N3","lot":"N1","revision":0},409)
	call(admin,"POST",froute+"construction/delete",map[string]any{"from":"N3","revision":0,"confirm":true},409)
	// Simulate a legacy open house before the one-time permission migration.
	if _,err=db.Exec(ctx,`DELETE FROM layout_migrations WHERE name='principal_house_access_v1'`);err!=nil{t.Fatal(err)}
	if _,err=db.Exec(ctx,string(sql));err!=nil{t.Fatal(err)}
	if findLot(guest,"N3")["visitable"]!=true{t.Fatal("legacy access was not preserved")}
	call(admin,"PUT",groute+"house-access",map[string]bool{"allow":false},200)
	call(admin,"PUT",groute+"house-access",map[string]bool{"allow":true},200)
	lot:=findLot(guest,"N3")
	if lot["visitable"]!=true||lot["editable"]!=false{t.Fatal("visiting grant also changed editing")}
 // Administrator can authorize edits directly without a separate invitation.
 call(admin,"PUT",groute+"house-edit",map[string]bool{"allow":true},200)
 lot=findLot(guest,"N3")
 if lot["visitable"]!=true||lot["editable"]!=true{t.Fatal("administrative editing grant missing")}
 for _,raw:=range call(admin,"GET","admin/world",nil,200)["players"].([]any){
  row:=raw.(map[string]any)
  if row["id"]==g["id"]&&row["houseEdit"]!=true{t.Fatal("roster missing editing permission")}
 }
 saved:=call(guest,"PUT","lots/N3",map[string]any{"revision":lot["revision"],"objects":lot["objects"],"original":lot["original"]},200)
 call(admin,"PUT",groute+"house-edit",map[string]bool{"allow":false},200)
 lot=findLot(guest,"N3")
 if lot["visitable"]!=true||lot["editable"]!=false{t.Fatal("revoking editing also revoked visit or left editing enabled")}
 call(guest,"PUT","lots/N3",map[string]any{"revision":saved["revision"],"objects":lot["objects"],"original":lot["original"]},409)
 call(guest,"PUT","lots/N3",map[string]any{"revision":lot["revision"],"objects":lot["objects"],"original":lot["original"]},409)

	call(founder,"POST","editors",map[string]any{"username":"adminguest","allow":true},200)
	inv:=call(guest,"GET","world",nil,200)["permissions"].([]any)[0].(map[string]any)["id"]
	call(guest,"POST","editor-invites/respond",map[string]any{"id":inv,"accept":true},200)
	if findLot(guest,"N3")["editable"]!=true{t.Fatal("editor access missing")}
	call(admin,"PUT",groute+"house-access",map[string]bool{"allow":false},200)
	lot=findLot(guest,"N3")
	if lot["visitable"]!=false||lot["editable"]!=false{t.Fatal("revoked access still active")}
	if _,err=db.Exec(ctx,string(sql));err!=nil{t.Fatal(err)}
	if findLot(guest,"N3")["visitable"]!=false{t.Fatal("restart restored revoked access")}
	call(guest,"PUT","lots/N3",map[string]any{"revision":lot["revision"],"objects":[]any{},"original":[]any{}},403)

	call(admin,"POST",groute+"move",map[string]any{"from":"","lot":"N4"},200)
	item:=map[string]any{"id":"admin-chair","type":"chair","x":22.06,"y":0,"z":0,"w":.5,"h":.9,"d":.5,"angle":0,"color":1}
	call(guest,"PUT","lots/N4",map[string]any{"revision":0,"objects":[]any{item},"original":[]any{}},200)
	call(admin,"POST",groute+"move",map[string]any{"from":"N4","lot":"N2","revision":1},200)
	moved:=findLot(guest,"N2")
	if moved["owner"]!=g["id"]||len(moved["objects"].([]any))!=1||findLot(guest,"N4")["owner"]!=""{t.Fatal("move lost construction or left old ownership")}
	call(admin,"POST",groute+"construction/delete",map[string]any{"from":"N2","revision":moved["revision"],"confirm":false},400)
	call(admin,"POST",groute+"construction/delete",map[string]any{"from":"N2","revision":moved["revision"],"confirm":true},200)
	cleared:=findLot(guest,"N2")
	if cleared["owner"]!=g["id"]||len(cleared["objects"].([]any))!=0{t.Fatal("delete removed ownership or retained objects")}
	call(admin,"POST",groute+"construction/delete",map[string]any{"from":"N2","revision":moved["revision"],"confirm":true},409)
	var backups int
	if err=db.QueryRow(ctx,`SELECT count(*) FROM admin_construction_backups WHERE player_id=$1 AND jsonb_array_length(record->'objects')=1`,g["id"]).Scan(&backups);err!=nil||backups!=1{t.Fatalf("backup count %d: %v",backups,err)}
	call(admin,"POST","admin/logout",nil,200)
	call(admin,"GET","admin/world",nil,401)
}
