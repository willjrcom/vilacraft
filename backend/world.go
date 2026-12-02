package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"github.com/jackc/pgx/v5"
	"math"
	"net/http"
	"regexp"
	"strings"
)

type player struct {
	ID       string `json:"id"`
	Username string `json:"username"`
	Name     string `json:"name"`
	Color    int    `json:"color"`
	Condo    string `json:"condo"`
}
type lot struct {
	ID        string          `json:"id"`
	Owner     string          `json:"owner"`
	OwnerName string          `json:"ownerName"`
	Editable  bool            `json:"editable"`
	Revision  int64           `json:"revision"`
	Objects   json.RawMessage `json:"objects"`
	Original  json.RawMessage `json:"original"`
}

func (a *app) world(w http.ResponseWriter, r *http.Request, p player) {
	rows, err := a.db.Query(r.Context(), `SELECT l.lot_id,coalesce(l.owner_id::text,''),coalesce(u.display_name,''),coalesce(l.owner_id=$2,false) OR EXISTS(SELECT 1 FROM editors e WHERE e.condo_id=l.condo_id AND e.lot_id=l.lot_id AND e.player_id=$2),l.revision,l.objects,l.original FROM lots l LEFT JOIN players u ON u.id=l.owner_id WHERE l.condo_id=$1 ORDER BY l.lot_id`, p.Condo, p.ID)
	if err != nil {
		fail(w, 503, "Vila indisponível.")
		return
	}
	defer rows.Close()
	list := []lot{}
	for rows.Next() {
		var l lot
		if err = rows.Scan(&l.ID, &l.Owner, &l.OwnerName, &l.Editable, &l.Revision, &l.Objects, &l.Original); err != nil {
			fail(w, 500, "Erro ao carregar terreno.")
			return
		}
		list = append(list, l)
	}
	if rows.Err() != nil {
		fail(w, 503, "Vila indisponível.")
		return
	}
	reply(w, 200, map[string]any{"player": p, "lots": list})
}
func (a *app) claim(w http.ResponseWriter, r *http.Request, p player) {
	var in struct{ Lot string }
	if !read(w, r, &in) {
		return
	}
	ctx := r.Context()
	tx, err := a.db.Begin(ctx)
	if err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, `SELECT pg_advisory_xact_lock(672219)`); err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	result, err := tx.Exec(ctx, `UPDATE lots SET owner_id=$1 WHERE condo_id=$2 AND lot_id=$3 AND owner_id IS NULL AND NOT EXISTS(SELECT 1 FROM lots WHERE condo_id=$2 AND owner_id=$1)`, p.ID, p.Condo, in.Lot)
	if err != nil || result.RowsAffected() != 1 {
		fail(w, 409, "Terreno indisponível ou você já possui um terreno.")
		return
	}
	if err = tx.Commit(ctx); err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	a.hub.broadcast(p.Condo, map[string]any{"type": "world"}, "")
	reply(w, 200, map[string]bool{"ok": true})
}
func (a *app) profile(w http.ResponseWriter, r *http.Request, p player) {
	var in struct{ Color int }
	if !read(w, r, &in) {
		return
	}
	if in.Color < 0 || in.Color > 0xffffff {
		fail(w, 400, "Cor inválida.")
		return
	}
	if _, err := a.db.Exec(r.Context(), `UPDATE players SET color=$1 WHERE id=$2`, in.Color, p.ID); err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	reply(w, 200, map[string]bool{"ok": true})
}
func (a *app) grant(w http.ResponseWriter, r *http.Request, p player) {
	var in struct {
		Username string
		Allow    bool
	}
	if !read(w, r, &in) {
		return
	}
	ctx := r.Context()
	tx, err := a.db.Begin(ctx)
	if err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	defer tx.Rollback(ctx)
	var lotID, target string
	err = tx.QueryRow(ctx, `SELECT l.lot_id,u.id FROM lots l JOIN memberships m ON m.condo_id=l.condo_id JOIN players u ON u.id=m.player_id WHERE l.condo_id=$1 AND l.owner_id=$2 AND u.username=$3 AND u.id<>$2`, p.Condo, p.ID, strings.ToLower(strings.TrimSpace(in.Username))).Scan(&lotID, &target)
	if err != nil {
		fail(w, 404, "Jogador ou terreno não encontrado.")
		return
	}
	if in.Allow {
		_, err = tx.Exec(ctx, `INSERT INTO editors VALUES($1,$2,$3) ON CONFLICT DO NOTHING`, p.Condo, lotID, target)
	} else {
		_, err = tx.Exec(ctx, `DELETE FROM editors WHERE condo_id=$1 AND lot_id=$2 AND player_id=$3`, p.Condo, lotID, target)
	}
	if err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	if err = tx.Commit(ctx); err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	a.hub.broadcast(p.Condo, map[string]any{"type": "world"}, "")
	reply(w, 200, map[string]bool{"ok": true})
}

type box struct{ L, R, T, B float64 }

func lotBounds(id string) (box, bool) {
	if len(id) < 2 {
		return box{}, false
	}
	var n int
	if _, err := fmt.Sscanf(id[1:], "%d", &n); err != nil || n < 1 || n > 10 || id != fmt.Sprintf("%c%d", id[0], n) {
		return box{}, false
	}
	edges := []float64{-52.06, -32.06, -12.06, 12.06, 32.06, 52.06, 72.06, 92.06, 112.06, 132.06, 152.06}
	b := box{L: edges[n-1], R: edges[n], T: -16.7165, B: 16.683}
	switch id[0] {
	case 'N':
	case 'S':
		b.T = 28.683
		b.B = 54.683
	default:
		return box{}, false
	}
	return b, true
}

type object struct {
	ID    string  `json:"id"`
	Type  string  `json:"type"`
	X     float64 `json:"x"`
	Y     float64 `json:"y"`
	Z     float64 `json:"z"`
	W     float64 `json:"w"`
	H     float64 `json:"h"`
	D     float64 `json:"d"`
	Angle float64 `json:"angle"`
	Color int     `json:"color"`
	Text  string  `json:"text"`
}
type originalObject struct {
	ID      string  `json:"id"`
	X       float64 `json:"x"`
	Y       float64 `json:"y"`
	Z       float64 `json:"z"`
	Yaw     float64 `json:"yaw"`
	Level   int     `json:"level"`
	Sol     bool    `json:"sol"`
	Stacked bool    `json:"stacked"`
	Mounted bool    `json:"mounted"`
	Removed bool    `json:"removed"`
}

var originalIDPattern = regexp.MustCompile(`^item-[0-9]{1,3}$`)
var animalTypes = map[string]bool{"dog": true, "blackdog": true, "cat": true, "blackcat": true, "rabbit": true, "chicken": true, "duck": true, "turtle": true, "pig": true, "sheep": true, "horse": true, "cow": true, "lion": true, "giraffe": true, "elephant": true, "mammoth": true, "whale": true, "fish": true, "shark": true}

func minimumHeight(o object) float64 {
	switch o.Type {
	case "pool", "poolsmall", "spa":
		return -5
	case "whale", "fish", "shark":
		return -1.5
	case "floor", "woodfloor", "tilefloor", "stonefloor", "grassfloor", "deck", "path":
		return -o.H - .02
	default:
		return -.02
	}
}
func validObject(o object, b box) bool {
	if len(o.ID) == 0 || len(o.ID) > 99 || !catalogTypes[o.Type] || o.W < .15 || o.W > 12 || o.D < .15 || o.D > 12 || o.H < .05 || o.H > 5 || o.Y < minimumHeight(o) || o.Y > 10 || o.Color < 0 || o.Color > 0xffffff || len([]rune(o.Text)) > 96 {
		return false
	}
	for _, v := range []float64{o.X, o.Y, o.Z, o.W, o.H, o.D, o.Angle} {
		if math.IsNaN(v) || math.IsInf(v, 0) {
			return false
		}
	}
	if math.Abs(o.Angle) > 10000 || math.Abs(o.Angle/(math.Pi/2)-math.Round(o.Angle/(math.Pi/2))) > 1e-7 {
		return false
	}
	hw := (math.Abs(math.Cos(o.Angle))*o.W + math.Abs(math.Sin(o.Angle))*o.D) / 2
	hd := (math.Abs(math.Sin(o.Angle))*o.W + math.Abs(math.Cos(o.Angle))*o.D) / 2
	return o.X-hw >= b.L+.079 && o.X+hw <= b.R-.079 && o.Z-hd >= b.T+.079 && o.Z+hd <= b.B-.079
}
func (a *app) saveLot(w http.ResponseWriter, r *http.Request, p player) {
	id := r.PathValue("lot")
	bounds, ok := lotBounds(id)
	if !ok {
		fail(w, 404, "Terreno inválido.")
		return
	}
	var in struct {
		Revision int64
		Objects  json.RawMessage
		Original json.RawMessage
	}
	if !read(w, r, &in) {
		return
	}
	var objects []object
	if json.Unmarshal(in.Objects, &objects) != nil || objects == nil || len(objects) > 160 {
		fail(w, 400, "Lista de objetos inválida.")
		return
	}
	seen := map[string]bool{}
	animals := 0
	for _, o := range objects {
		if animalTypes[o.Type] {
			animals++
		}
		if animals > 24 {
			fail(w, 400, "Limite de animais por terreno.")
			return
		}
		if seen[o.ID] || !validObject(o, bounds) {
			fail(w, 400, "Objeto fora do terreno ou inválido.")
			return
		}
		seen[o.ID] = true
	}
	if len(in.Original) == 0 {
		in.Original = json.RawMessage("[]")
	}
	var originals []originalObject
	if json.Unmarshal(in.Original, &originals) != nil || originals == nil || len(originals) > 160 || (id != "N3" && len(originals) > 0) {
		fail(w, 400, "Mobília original inválida.")
		return
	}
	seen = map[string]bool{}
	for _, o := range originals {
		if seen[o.ID] || !originalIDPattern.MatchString(o.ID) || math.Abs(o.Yaw) > 10000 || o.X < bounds.L || o.X > bounds.R || o.Z < bounds.T || o.Z > bounds.B || o.Y < -2 || o.Y > 15 || o.Level < 0 || o.Level > 2 {
			fail(w, 400, "Mobília fora do terreno.")
			return
		}
		seen[o.ID] = true
	}
	// Persist only validated fields, never arbitrary client-provided JSON.
	sanitizedObjects, _ := json.Marshal(objects)
	sanitizedOriginal, _ := json.Marshal(originals)
	var revision int64
	err := a.db.QueryRow(r.Context(), `UPDATE lots l SET objects=$1::jsonb,original=$2::jsonb,revision=revision+1 WHERE l.condo_id=$3 AND l.lot_id=$4 AND l.revision=$5 AND (l.owner_id=$6 OR EXISTS(SELECT 1 FROM editors e WHERE e.condo_id=l.condo_id AND e.lot_id=l.lot_id AND e.player_id=$6)) RETURNING revision`, string(sanitizedObjects), string(sanitizedOriginal), p.Condo, id, in.Revision, p.ID).Scan(&revision)
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, 409, "Terreno sem permissão ou alterado por outro jogador. Recarregue a vila.")
		return
	}
	if err != nil {
		fail(w, 503, "Não foi possível salvar.")
		return
	}
	a.hub.broadcast(p.Condo, map[string]any{"type": "world"}, p.ID)
	reply(w, 200, map[string]int64{"revision": revision})
}
