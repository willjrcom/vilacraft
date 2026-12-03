package main

import (
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestPWAUpdateFilesRevalidate(t *testing.T) {
	dir := t.TempDir()
	for _, name := range []string{"sw.js", "manifest.webmanifest"} {
		if err := os.WriteFile(filepath.Join(dir, name), []byte("{}"), 0600); err != nil {
			t.Fatal(err)
		}
	}
	a := &app{}
	for _, name := range []string{"sw.js", "manifest.webmanifest"} {
		rec := httptest.NewRecorder()
		a.handler(dir).ServeHTTP(rec, httptest.NewRequest("GET", "/"+name, nil))
		if rec.Code != 200 || rec.Header().Get("Cache-Control") != "no-cache, must-revalidate" {
			t.Fatalf("%s: unexpected response %d %q", name, rec.Code, rec.Header().Get("Cache-Control"))
		}
	}
}
