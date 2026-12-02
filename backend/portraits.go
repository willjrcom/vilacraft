package main

import (
	"net/http"
	"os"
	"path/filepath"
)

// The recovered family portraits are private deployment assets rather than
// public static files. Only authenticated members of the original villa may
// retrieve one, and the filename is strictly allowlisted.
func (a *app) housePortrait(w http.ResponseWriter, r *http.Request, p player) {
	w.Header().Set("Cache-Control", "private, no-store")
	if !p.OriginalVilla {
		fail(w, 404, "Retrato indisponível.")
		return
	}
	name := r.PathValue("name")
	switch name {
	case "rapaz", "homem", "mulher", "senhora", "menina", "pai":
	default:
		fail(w, 404, "Retrato indisponível.")
		return
	}
	dir := os.Getenv("PORTRAIT_DIR")
	if dir == "" {
		dir = "./private-portraits"
	}
	data, err := os.ReadFile(filepath.Join(dir, "rosto-"+name+".webp"))
	if err != nil || len(data) > 512*1024 || len(data) < 12 || string(data[0:4]) != "RIFF" || string(data[8:12]) != "WEBP" {
		fail(w, 404, "Retrato indisponível.")
		return
	}
	w.Header().Set("Content-Type", "image/webp")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Write(data)
}
