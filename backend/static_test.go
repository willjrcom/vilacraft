package main

import (
	"bytes"
	"compress/gzip"
	"io"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestPWAUpdateFilesRevalidate(t *testing.T) {
	dir := t.TempDir()
	for _, name := range []string{"sw.js", "manifest.webmanifest", "index.html", "atualizar.html", "outfits.js", "style.css"} {
		if err := os.WriteFile(filepath.Join(dir, name), []byte("{}"), 0600); err != nil { t.Fatal(err) }
	}
	a := &app{}
	for _, name := range []string{"sw.js", "manifest.webmanifest", "index.html", "atualizar.html", "atualizar", "outfits.js", "style.css"} {
		rec := httptest.NewRecorder()
		a.handler(dir).ServeHTTP(rec, httptest.NewRequest("GET", "/"+name, nil))
		expected := liveCacheControl
		if name == "outfits.js" || name == "style.css" { expected = assetCacheControl }
		if rec.Code != 200 || rec.Header().Get("Cache-Control") != expected {
			t.Fatalf("%s: unexpected response %d %q", name, rec.Code, rec.Header().Get("Cache-Control"))
		}
	}
}

func TestCompressedAssetRevalidation(t *testing.T) {
	dir := t.TempDir()
	body := []byte(strings.Repeat("const item = {};\n", 1000))
	var packed bytes.Buffer
	gz := gzip.NewWriter(&packed)
	if _, err := gz.Write(body); err != nil { t.Fatal(err) }
	if err := gz.Close(); err != nil { t.Fatal(err) }
	for name, data := range map[string][]byte{"engine.js": body, "engine.js.gz": packed.Bytes()} {
		if err := os.WriteFile(filepath.Join(dir, name), data, 0600); err != nil { t.Fatal(err) }
	}
	handler := staticFiles(dir)
	request := func(encoding, etag string) *httptest.ResponseRecorder {
		req := httptest.NewRequest("GET", "/engine.js", nil)
		req.Header.Set("Accept-Encoding", encoding)
		if etag != "" { req.Header.Set("If-None-Match", etag) }
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		return rec
	}
	first := request("gzip", "")
	if first.Code != 200 || first.Header().Get("Content-Encoding") != "gzip" || !strings.Contains(first.Header().Get("Content-Type"), "javascript") { t.Fatalf("bad gzip response: %v", first.Header()) }
	reader, err := gzip.NewReader(first.Body)
	if err != nil { t.Fatal(err) }
	decoded, err := io.ReadAll(reader)
	reader.Close()
	if err != nil || !bytes.Equal(decoded, body) { t.Fatal("gzip changed asset contents") }
	etag := first.Header().Get("ETag")
	if etag == "" { t.Fatal("missing validator") }
	cached := request("gzip", etag)
	if cached.Code != 304 || cached.Body.Len() != 0 { t.Fatal("unchanged asset was downloaded again") }
	plain := request("gzip;q=0", etag)
	if plain.Code != 200 || plain.Header().Get("Content-Encoding") != "" || !bytes.Equal(plain.Body.Bytes(), body) { t.Fatal("identity encoding was not respected") }
}

func TestConfiguredLotLimit(t *testing.T) {
	for _, tc := range []struct{env string; want int}{{"",3000},{"3000",3000},{"4500",4500},{"25",25},{"-1",3000},{"bad",3000},{"10001",3000}} {
		t.Setenv("MAX_OBJECTS_PER_LOT",tc.env)
		if got:=configuredLotLimit(); got!=tc.want { t.Errorf("%q: got %d, want %d",tc.env,got,tc.want) }
	}
}

func TestImmutableVersionedResources(t *testing.T) {
	dir := t.TempDir()
	for name, data := range map[string]string{
		"model.js": "export default 1",
		"asset-versions.json": `{"files":{"/model.js":{"version":"9e5da09cb87fbb8d8fb52739"}}}`,
	} {
		if err:=os.WriteFile(filepath.Join(dir,name),[]byte(data),0600);err!=nil { t.Fatal(err) }
	}
	handler := staticFiles(dir)
	for _, tc := range []struct{url string; status int; cache string}{
		{"/model.js?v=9e5da09cb87fbb8d8fb52739",200,immutableAssetCacheControl},
		{"/model.js",200,assetCacheControl},
		{"/model.js?v=old-version",404,"no-store"},
		{"/asset-versions.json",200,liveCacheControl},
	} {
		rec:=httptest.NewRecorder()
		handler.ServeHTTP(rec,httptest.NewRequest("GET",tc.url,nil))
		if rec.Code!=tc.status || rec.Header().Get("Cache-Control")!=tc.cache {
			t.Errorf("%s: status %d cache %q",tc.url,rec.Code,rec.Header().Get("Cache-Control"))
		}
	}
}
