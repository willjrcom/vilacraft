package main

import (
	"bytes"
	"encoding/base64"
	"errors"
	"image/jpeg"
	"net/http"
	"strconv"

	"github.com/jackc/pgx/v5"
)

// The browser crops the selected image; the server accepts only a tiny JPEG
// and re-encodes it to strip metadata. No public asset URL is created.
func (a *app) updateAvatar(w http.ResponseWriter, r *http.Request, p player) {
	var in struct{ Photo string }
	if !read(w, r, &in) {
		return
	}
	var data []byte
	if in.Photo != "" {
		raw, err := base64.StdEncoding.DecodeString(in.Photo)
		if err != nil || len(raw) > 64<<10 {
			fail(w, 400, "Foto inválida ou muito grande.")
			return
		}
		cfg, err := jpeg.DecodeConfig(bytes.NewReader(raw))
		if err != nil || cfg.Width != 128 || cfg.Height != 128 {
			fail(w, 400, "Selecione uma foto quadrada de 128 pixels.")
			return
		}
		img, err := jpeg.Decode(bytes.NewReader(raw))
		if err != nil {
			fail(w, 400, "Foto inválida.")
			return
		}
		var cleaned bytes.Buffer
		if jpeg.Encode(&cleaned, img, &jpeg.Options{Quality: 82}) != nil {
			fail(w, 400, "Foto inválida.")
			return
		}
		data = cleaned.Bytes()
	}
	var version int64
	err := a.db.QueryRow(r.Context(), `UPDATE players SET avatar=$1,avatar_version=avatar_version+1 WHERE id=$2 RETURNING avatar_version`, data, p.ID).Scan(&version)
	if err != nil {
		fail(w, 503, "Não foi possível salvar a aparência.")
		return
	}
	// Refresh the roster as well as the in-game avatar on reconnect.
	a.hub.broadcast(p.Condo, map[string]any{"type": "world"}, p.ID)
	reply(w, 200, map[string]any{"version": version, "hasAvatar": len(data) > 0})
}
func (a *app) avatar(w http.ResponseWriter, r *http.Request, p player) {
	var data []byte
	var version int64
	err := a.db.QueryRow(r.Context(), `SELECT u.avatar,u.avatar_version FROM players u JOIN memberships m ON m.player_id=u.id WHERE u.id::text=$1 AND m.condo_id=$2`, r.PathValue("id"), p.Condo).Scan(&data, &version)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && len(data) == 0) {
		fail(w, 404, "Foto não encontrada.")
		return
	}
	if err != nil {
		fail(w, 503, "Foto indisponível.")
		return
	}
	w.Header().Set("Content-Type", "image/jpeg")
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("X-Avatar-Version", strconv.FormatInt(version, 10))
	w.Write(data)
}
