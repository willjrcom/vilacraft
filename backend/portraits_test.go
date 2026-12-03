package main

import (
	"bytes"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestBundledHousePortraits(t *testing.T) {
	t.Setenv("PORTRAIT_DIR", t.TempDir())
	a := &app{}
	for _, name := range []string{"rapaz", "homem", "mulher", "senhora", "menina", "pai"} {
		want, err := bundledPortraits.ReadFile("house-portraits/rosto-" + name + ".webp")
		if err != nil || !validHousePortrait(want) {
			t.Fatalf("missing bundled portrait %s: %v", name, err)
		}
		req := httptest.NewRequest("GET", "/api/house/portrait/"+name, nil)
		req.SetPathValue("name", name)
		rec := httptest.NewRecorder()
		a.housePortrait(rec, req, player{OriginalVilla: true, HouseAccess: true})
		if rec.Code != 200 || !bytes.Equal(rec.Body.Bytes(), want) ||
			rec.Header().Get("Content-Type") != "image/webp" ||
			rec.Header().Get("Cache-Control") != "private, no-store" {
			t.Fatalf("incorrect response for %s: %d", name, rec.Code)
		}
		other := httptest.NewRecorder()
		a.housePortrait(other, req, player{OriginalVilla: false})
		if other.Code != 404 {
			t.Fatalf("portrait exposed outside original villa: %s", name)
		}
	}
	req := httptest.NewRequest("GET", "/api/house/portrait/unknown", nil)
	req.SetPathValue("name", "unknown")
	rec := httptest.NewRecorder()
	a.housePortrait(rec, req, player{OriginalVilla: true, HouseAccess: true})
	if rec.Code != 404 {
		t.Fatal("unknown portrait not rejected")
	}
}

func TestPortraitVolumeOverrideAndFallback(t *testing.T) {
	dir := t.TempDir()
	t.Setenv("PORTRAIT_DIR", dir)
	path := filepath.Join(dir, "rosto-rapaz.webp")
	override, err := bundledPortraits.ReadFile("house-portraits/rosto-homem.webp")
	if err != nil { t.Fatal(err) }
	expected, err := bundledPortraits.ReadFile("house-portraits/rosto-rapaz.webp")
	if err != nil { t.Fatal(err) }
	req := httptest.NewRequest("GET", "/api/house/portrait/rapaz", nil)
	req.SetPathValue("name", "rapaz")
	a := &app{}
	for _, tc := range []struct{ file, want []byte }{
		{override, override},
		{[]byte("invalid"), expected},
	} {
		if err := os.WriteFile(path, tc.file, 0600); err != nil { t.Fatal(err) }
		rec := httptest.NewRecorder()
		a.housePortrait(rec, req, player{OriginalVilla: true, HouseAccess: true})
		if rec.Code != 200 || !bytes.Equal(rec.Body.Bytes(), tc.want) {
			t.Fatal("portrait override/fallback failed")
		}
	}
}
