package main

import (
	"encoding/json"
	"math"
	"net/http"
	"strings"
	"unicode"
	"unicode/utf8"
)

type facadeConfig struct {
	Wall      string `json:"wall"`
	Gate      string `json:"gate"`
	WallColor int    `json:"wallColor"`
	GateColor int    `json:"gateColor"`
	SignText  string `json:"signText"`
	SignStyle string `json:"signStyle"`
	SignSide  string `json:"signSide"`
}

func validFacade(f facadeConfig) bool {
	walls := map[string]bool{"classic": true, "modern": true, "stone": true, "brick": true, "metal": true, "wood": true, "picket": true, "glass": true, "hedge": true}
	gates := map[string]bool{"legacy": true, "open": true, "metal": true, "wood": true, "privacy": true, "sliding": true, "lift": true, "rolling": true}
	return walls[f.Wall] && gates[f.Gate] && f.WallColor >= 0 && f.WallColor <= 0xffffff && f.GateColor >= 0 && f.GateColor <= 0xffffff &&
		(f.SignStyle == "dark" || f.SignStyle == "wood" || f.SignStyle == "white") && (f.SignSide == "auto" || f.SignSide == "left" || f.SignSide == "right") &&
		utf8.ValidString(f.SignText) && utf8.RuneCountInString(f.SignText) <= 48 && strings.IndexFunc(f.SignText, unicode.IsControl) < 0
}

// The owner alone controls the common perimeter. Use the same revision
// as object writes, so an editor cannot overwrite a newer configuration.
func (a *app) saveFacade(w http.ResponseWriter, r *http.Request, p player) {
	id := r.PathValue("lot")
	if _, ok := lotBounds(id); !ok {
		fail(w, 400, "Terreno inválido.")
		return
	}
	var in struct {
		Revision int64        `json:"revision"`
		Facade   facadeConfig `json:"facade"`
	}
	if !read(w, r, &in) {
		return
	}
	in.Facade.SignText = strings.TrimSpace(in.Facade.SignText)
	if !validFacade(in.Facade) {
		fail(w, 400, "Configuração de fachada inválida.")
		return
	}
	raw, err := json.Marshal(in.Facade)
	if err != nil {
		fail(w, 400, "Configuração inválida.")
		return
	}
	var revision int64
	err = a.db.QueryRow(r.Context(), `UPDATE lots SET facade=$1::jsonb,revision=revision+1 WHERE condo_id=$2 AND lot_id=$3 AND owner_id=$4 AND revision=$5 RETURNING revision`, string(raw), p.Condo, id, p.ID, in.Revision).Scan(&revision)
	if err != nil {
		fail(w, 409, "A fachada só pode ser alterada pelo proprietário. Atualize o terreno e tente novamente.")
		return
	}
	a.hub.broadcast(p.Condo, map[string]any{"type": "world"}, p.ID)
	reply(w, 200, map[string]any{"revision": revision, "facade": in.Facade})
}

func entryLocation(id string, b box, original bool) (float64, float64) {
	z, out := frontOfLot(id, b)
	x := (b.L + b.R) / 2
	if original && id == "N3" {
		x = (98.5 - 375) * .0335
	}
	return x, z - out*.27
}

func frontOfLot(id string, b box) (float64, float64) {
	if id[0] == 'N' || id[0] == 'A' {
		return b.B, 1
	}
	return b.T, -1
}

// Old custom entrance gates still travel with their gate opening when lots
// change orientation. Other garden gates retain their old translation.
func moveLegacyEntry(o *object, from, to string, src, dst box) bool {
	if o.Type != "gatehousemetal" && o.Type != "gatehousewood" {
		return false
	}
	x, z := entryLocation(from, src, false)
	if math.Abs(o.X-x) >= .42 || math.Abs(o.Z-z) >= .42 {
		return false
	}
	o.X, o.Z = entryLocation(to, dst, false)
	return true
}
