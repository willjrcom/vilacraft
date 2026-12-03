package main

import (
	"html"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
)

const liveCacheControl = "no-cache, no-store, must-revalidate"

func indexPage(dir string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		data, err := os.ReadFile(filepath.Join(dir, "index.html"))
		if err != nil {
			http.NotFound(w, r)
			return
		}
		base := strings.TrimRight(os.Getenv("PUBLIC_BASE_URL"), "/")
		if b, e := url.Parse(base); e != nil || b.Host == "" || (b.Scheme != "http" && b.Scheme != "https") || b.User != nil || b.Path != "" || b.RawQuery != "" {
			base = ""
		}
		if base == "" {
			scheme := "https"
			if r.TLS == nil && r.Header.Get("X-Forwarded-Proto") != "https" {
				scheme = "http"
			}
			base = scheme + "://" + r.Host
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", liveCacheControl)
		_, _ = w.Write([]byte(strings.ReplaceAll(string(data), "__VILACRAFT_BASE__", html.EscapeString(base))))
	}
}
