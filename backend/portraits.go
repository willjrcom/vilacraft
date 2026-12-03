package main

import (
	"embed"
	"net/http"
	"os"
	"path/filepath"
)

// The owner authorized these six cropped portraits in the repository.
// Embed them in the binary, never in the public frontend or app-shell cache.
// An optional private volume can override individual embedded portraits.
//go:embed house-portraits/rosto-*.webp
var bundledPortraits embed.FS

func validHousePortrait(data []byte) bool {
	return len(data) >= 12 && len(data) <= 512*1024 && string(data[0:4]) == "RIFF" && string(data[8:12]) == "WEBP"
}

// In-game access still requires membership in the original villa, and the
// filename is strictly allowlisted.
func (a *app) housePortrait(w http.ResponseWriter, r *http.Request, p player) {
	w.Header().Set("Cache-Control", "private, no-store")
	if !p.OriginalVilla || !p.HouseAccess {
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
	filename := "rosto-" + name + ".webp"
	data, err := os.ReadFile(filepath.Join(dir, filename))
	if err != nil || !validHousePortrait(data) {
		data, err = bundledPortraits.ReadFile("house-portraits/" + filename)
	}
	if err != nil || !validHousePortrait(data) {
		fail(w, 404, "Retrato indisponível.")
		return
	}
	w.Header().Set("Content-Type", "image/webp")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Write(data)
}
