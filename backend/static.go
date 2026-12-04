package main

import (
	"compress/gzip"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"html"
	"io"
	"mime"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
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
		writeResponseBody(w, r, []byte(strings.ReplaceAll(string(data), "__VILACRAFT_BASE__", html.EscapeString(base))))
	}
}

// Public resources may be kept by the browser, but must be validated online
// before reuse. The installation shell and private API remain no-store.
const assetCacheControl = "public, no-cache, must-revalidate"
const immutableAssetCacheControl = "public, max-age=31536000, immutable"

type assetVersionRecord struct {
	Version string `json:"version"`
}
type assetVersionManifest struct {
	Files map[string]assetVersionRecord `json:"files"`
}

func readAssetVersions(dir string) map[string]assetVersionRecord {
	data, err := os.ReadFile(filepath.Join(dir, "asset-versions.json"))
	if err != nil {
		return nil
	}
	var manifest assetVersionManifest
	if json.Unmarshal(data, &manifest) != nil {
		return nil
	}
	return manifest.Files
}

func acceptsGzip(r *http.Request) bool {
	for _, value := range strings.Split(r.Header.Get("Accept-Encoding"), ",") {
		parts := strings.Split(value, ";")
		if !strings.EqualFold(strings.TrimSpace(parts[0]), "gzip") {
			continue
		}
		for _, part := range parts[1:] {
			key, val, ok := strings.Cut(strings.TrimSpace(part), "=")
			if ok && strings.EqualFold(key, "q") {
				quality, err := strconv.ParseFloat(strings.TrimSpace(val), 64)
				if err != nil || quality <= 0 { return false }
			}
		}
		return true
	}
	return false
}

func writeResponseBody(w http.ResponseWriter, r *http.Request, data []byte) {
	w.Header().Add("Vary", "Accept-Encoding")
	if len(data) >= 1024 && acceptsGzip(r) {
		w.Header().Set("Content-Encoding", "gzip")
		gz, _ := gzip.NewWriterLevel(w, gzip.BestSpeed)
		_, _ = gz.Write(data)
		_ = gz.Close()
		return
	}
	_, _ = w.Write(data)
}

func replyWorld(w http.ResponseWriter, r *http.Request, data any) {
	body, err := json.Marshal(data)
	if err != nil { fail(w, 500, "Erro ao preparar a vila."); return }
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	writeResponseBody(w, r, body)
}

func staticFiles(dir string) http.Handler {
	files := http.FileServer(http.Dir(dir))
	versions := readAssetVersions(dir)
	// The image is read-only in production. Cache its file digests, keyed by
	// modification time and size, so repeat requests do not hash large GLBs.
	var digests sync.Map
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		name := path.Clean("/"+r.URL.Path)
		ext := filepath.Ext(name)
		public := name != "/sw.js" && (ext == ".js" || ext == ".css" || strings.HasPrefix(name, "/assets/"))
		if !public || (r.Method != "GET" && r.Method != "HEAD") {
			if ext == ".html" || ext == ".js" || ext == ".css" || name == "/manifest.webmanifest" || name == "/asset-versions.json" {
				w.Header().Set("Cache-Control", liveCacheControl)
			}
			files.ServeHTTP(w, r)
			return
		}
		cacheControl := assetCacheControl
		if resource, ok := versions[name]; ok {
			if version := r.URL.Query().Get("v"); version != "" {
				// Do not ever send newer bytes under an old immutable resource URL.
				if version != resource.Version {
					w.Header().Set("Cache-Control", "no-store")
					http.Error(w, "Versão de recurso indisponível. Atualize o jogo.", http.StatusNotFound)
					return
				}
				cacheControl = immutableAssetCacheControl
			}
		}
		original := filepath.Join(dir, filepath.FromSlash(strings.TrimPrefix(name, "/")))
		f, err := os.Open(original)
		if err != nil { files.ServeHTTP(w, r); return }
		defer f.Close()
		info, err := f.Stat()
		if err != nil || !info.Mode().IsRegular() { files.ServeHTTP(w, r); return }
		w.Header().Add("Vary", "Accept-Encoding")
		selected := original
		if r.Header.Get("Range") == "" && acceptsGzip(r) {
			if packed, err := os.Open(original+".gz"); err == nil {
				if packedInfo, err := packed.Stat(); err == nil && packedInfo.Mode().IsRegular() {
					defer packed.Close()
					f, info, selected = packed, packedInfo, original+".gz"
					w.Header().Set("Content-Encoding", "gzip")
					w.Header().Set("Content-Length", strconv.FormatInt(info.Size(), 10))
				} else { packed.Close() }
			}
		}
		key := fmt.Sprintf("%s:%d:%d", selected, info.Size(), info.ModTime().UnixNano())
		digest, ok := digests.Load(key)
		if !ok {
			hash := sha256.New()
			if _, err := io.Copy(hash, f); err != nil { http.Error(w, "Arquivo indisponível", 500); return }
			if _, err := f.Seek(0, io.SeekStart); err != nil { http.Error(w, "Arquivo indisponível", 500); return }
			digest = fmt.Sprintf("\"%x\"", hash.Sum(nil))
			digests.Store(key, digest)
		}
		w.Header().Set("ETag", digest.(string))
		w.Header().Set("Cache-Control", cacheControl)
		contentType := mime.TypeByExtension(ext)
		if ext == ".glb" { contentType = "model/gltf-binary" }
		if ext == ".js" { contentType = "text/javascript; charset=utf-8" }
		if ext == ".css" { contentType = "text/css; charset=utf-8" }
		if contentType != "" { w.Header().Set("Content-Type", contentType) }
		http.ServeContent(w, r, filepath.Base(original), info.ModTime(), f)
	})
}
