package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/http"
	"os"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

type player struct {
	ID             string `json:"id"`
	Username       string `json:"username"`
	Name           string `json:"name"`
	Color          int    `json:"color"`
	Condo          string `json:"condo"`
	AvatarVersion  int64  `json:"avatarVersion"`
	HasAvatar      bool   `json:"hasAvatar"`
	OriginalVilla  bool   `json:"originalVilla"`
	HouseAccess    bool   `json:"houseAccess"`
	HouseClaimable bool  `json:"houseClaimable"`
	Outfit         outfit `json:"outfit"`
	CharacterReady bool   `json:"characterReady"`
}
type lot struct {
	ID        string          `json:"id"`
	Owner     string          `json:"owner"`
	OwnerName string          `json:"ownerName"`
	Editable  bool            `json:"editable"`
	Visitable bool            `json:"visitable"`
	VisitMode string          `json:"visitMode"`
	Revision  int64           `json:"revision"`
	Objects   json.RawMessage `json:"objects"`
	Original  json.RawMessage `json:"original"`
	Facade    json.RawMessage `json:"facade"`
}

func (a *app) world(w http.ResponseWriter, r *http.Request, p player) {
	rows, err := a.db.Query(r.Context(), `SELECT l.lot_id,coalesce(l.owner_id::text,''),coalesce(u.display_name,''),(NOT ($3 AND l.lot_id='N3') OR $4) AND (coalesce(l.owner_id=$2,false) OR EXISTS(SELECT 1 FROM editors e WHERE e.condo_id=l.condo_id AND e.lot_id=l.lot_id AND e.player_id=$2)),CASE WHEN $3 AND l.lot_id='N3' THEN $4 ELSE (l.visit_mode='open' OR l.owner_id IS NULL OR l.owner_id=$2 OR EXISTS(SELECT 1 FROM editors e WHERE e.condo_id=l.condo_id AND e.lot_id=l.lot_id AND e.player_id=$2) OR EXISTS(SELECT 1 FROM visitors v WHERE v.condo_id=l.condo_id AND v.lot_id=l.lot_id AND v.player_id=$2)) END,CASE WHEN $3 AND l.lot_id='N3' THEN 'invited' ELSE l.visit_mode END,l.revision,l.objects,l.original,l.facade FROM lots l LEFT JOIN players u ON u.id=l.owner_id WHERE l.condo_id=$1 ORDER BY l.lot_id`, p.Condo, p.ID,p.OriginalVilla,p.HouseAccess)
	if err != nil {
		fail(w, 503, "Vila indisponível.")
		return
	}
	defer rows.Close()
	list := []lot{}
	for rows.Next() {
		var l lot
		if err = rows.Scan(&l.ID, &l.Owner, &l.OwnerName, &l.Editable, &l.Visitable, &l.VisitMode, &l.Revision, &l.Objects, &l.Original, &l.Facade); err != nil {
			fail(w, 500, "Erro ao carregar terreno.")
			return
		}
		list = append(list, l)
	}
	if rows.Err() != nil {
		fail(w, 503, "Vila indisponível.")
		return
	}
	rows.Close()
	permissions, err := a.permissions(r.Context(), p)
	if err != nil {
		fail(w, 503, "Permissões indisponíveis.")
		return
	}
	position, err := a.loadPosition(r.Context(), p)
	if err != nil {
		fail(w, 503, "Posição indisponível.")
		return
	}
	members, err := a.members(r, p)
	if err != nil {
		fail(w, 503, "Moradores indisponíveis.")
		return
	}
	friends, visitors, archived, err := a.social(r.Context(), p)
	if err != nil {
		fail(w, 503, "Dados sociais indisponíveis.")
		return
	}
	replyWorld(w, r, map[string]any{"limits": map[string]int{"maxObjectsPerLot": configuredLotLimit()}, "friends": friends, "visitors": visitors, "archivedConstruction": archived, "player": p, "lots": list, "permissions": permissions, "position": position, "members": members})
}

// Shift the construction without changing its relative layout or dimensions.
func translateConstruction(raw json.RawMessage, from, to string) (json.RawMessage, bool) {
	src, ok := lotBounds(from)
	if !ok {
		return nil, false
	}
	dst, ok := lotBounds(to)
	if !ok {
		return nil, false
	}
	var objects []object
	if json.Unmarshal(raw, &objects) != nil || objects == nil {
		return nil, false
	}
	dx, dz := (dst.L+dst.R-src.L-src.R)/2, (dst.T+dst.B-src.T-src.B)/2
	for i := range objects {
		if !moveLegacyEntry(&objects[i], from, to, src, dst) {
			objects[i].X += dx
			objects[i].Z += dz
		}
		if !validObject(objects[i], dst) {
			return nil, false
		}
	}
	result, err := json.Marshal(objects)
	return result, err == nil
}
func (a *app) claim(w http.ResponseWriter, r *http.Request, p player) {
	var in struct{ Lot string }
	if !read(w, r, &in) {
		return
	}
	if _, ok := lotBounds(in.Lot); !ok {
		fail(w, 400, "Terreno inválido.")
		return
	}
	if p.OriginalVilla && in.Lot == "N3" && !p.HouseClaimable {
		fail(w, 409, "A casa principal está reservada ao proprietário original.")
		return
	}
	ctx := r.Context()
	tx, err := a.db.Begin(ctx)
	if err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, `SELECT pg_advisory_xact_lock(672219),pg_advisory_xact_lock(672220)`); err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	var from string
	var raw, facade json.RawMessage
	err = tx.QueryRow(ctx, `SELECT source_lot,objects,facade FROM lot_archives WHERE condo_id=$1 AND player_id=$2`, p.Condo, p.ID).Scan(&from, &raw, &facade)
	restored := json.RawMessage("[]")
	if len(facade) == 0 {
		facade = json.RawMessage("{}")
	}
	if err == nil {
		if p.OriginalVilla && in.Lot == "N3" {
			fail(w, 409, "Escolha outro terreno para restaurar sua construção.")
			return
		}
		var ok bool
		restored, ok = translateConstruction(raw, from, in.Lot)
		if !ok {
			fail(w, 409, "Sua construção não cabe neste terreno. Escolha outro.")
			return
		}
	} else if !errors.Is(err, pgx.ErrNoRows) {
		fail(w, 503, "Tente novamente.")
		return
	}
	result, err := tx.Exec(ctx, `UPDATE lots SET owner_id=$1,objects=$4::jsonb,facade=$5::jsonb,revision=revision+CASE WHEN $4::jsonb='[]'::jsonb AND $5::jsonb='{}'::jsonb THEN 0 ELSE 1 END,visit_mode='open' WHERE condo_id=$2 AND lot_id=$3 AND owner_id IS NULL AND objects='[]'::jsonb AND original='[]'::jsonb AND NOT EXISTS(SELECT 1 FROM lots WHERE condo_id=$2 AND owner_id=$1) AND (NOT ($6 AND lot_id='N3') OR (EXISTS(SELECT 1 FROM principal_house_access WHERE player_id=$1) AND $1=(SELECT m.player_id FROM memberships m JOIN players creator ON creator.id=m.player_id WHERE m.condo_id=$2 ORDER BY creator.created_at,creator.id LIMIT 1)))`, p.ID, p.Condo, in.Lot, string(restored), string(facade),p.OriginalVilla)
	if err != nil || result.RowsAffected() != 1 {
		fail(w, 409, "Terreno indisponível ou você já possui um terreno.")
		return
	}
	if _, err = tx.Exec(ctx, `DELETE FROM lot_archives WHERE condo_id=$1 AND player_id=$2`, p.Condo, p.ID); err != nil || tx.Commit(ctx) != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	a.hub.broadcast(p.Condo, map[string]any{"type": "world"}, "")
	reply(w, 200, map[string]bool{"ok": true})
}
func (a *app) relocate(w http.ResponseWriter, r *http.Request, p player) {
	var in struct {
		From     string
		Lot      string
		Revision int64
	}
	if !read(w, r, &in) {
		return
	}
	if _, ok := lotBounds(in.From); !ok || in.From == in.Lot {
		fail(w, 400, "Terreno inválido.")
		return
	}
	if in.Lot != "" {
		if _, ok := lotBounds(in.Lot); !ok {
			fail(w, 400, "Terreno inválido.")
			return
		}
	}
	if p.OriginalVilla && (in.From == "N3" || in.Lot == "N3") {
		fail(w, 409, "A casa original está protegida.")
		return
	}
	ctx := r.Context()
	tx, err := a.db.Begin(ctx)
	if err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, `SELECT pg_advisory_xact_lock(672219),pg_advisory_xact_lock(672220)`); err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	var raw, facade json.RawMessage
	var mode string
	err = tx.QueryRow(ctx, `SELECT objects,visit_mode,facade FROM lots WHERE condo_id=$1 AND lot_id=$2 AND owner_id=$3 AND revision=$4 AND original='[]'::jsonb FOR UPDATE`, p.Condo, in.From, p.ID, in.Revision).Scan(&raw, &mode, &facade)
	if err != nil {
		fail(w, 409, "Terreno alterado. Atualize e tente novamente.")
		return
	}
	var moved json.RawMessage
	if in.Lot != "" {
		var ok bool
		moved, ok = translateConstruction(raw, in.From, in.Lot)
		if !ok {
			fail(w, 409, "Sua construção não cabe neste terreno. Nada foi alterado.")
			return
		}
	}
	if _, err = tx.Exec(ctx, `UPDATE lots SET owner_id=NULL,objects='[]',facade='{}',revision=revision+1,visit_mode='open' WHERE condo_id=$1 AND lot_id=$2`, p.Condo, in.From); err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	if in.Lot != "" {
		result, e := tx.Exec(ctx, `UPDATE lots SET owner_id=$1,objects=$4::jsonb,facade=$6::jsonb,revision=revision+1,visit_mode=$5 WHERE condo_id=$2 AND lot_id=$3 AND owner_id IS NULL AND objects='[]'::jsonb AND original='[]'::jsonb`, p.ID, p.Condo, in.Lot, string(moved), mode, string(facade))
		if e != nil || result.RowsAffected() != 1 {
			fail(w, 409, "Novo terreno indisponível.")
			return
		}
		for _, table := range []string{"editors", "editor_invites", "visitors"} {
			if _, err = tx.Exec(ctx, "UPDATE "+table+" SET lot_id=$3 WHERE condo_id=$1 AND lot_id=$2", p.Condo, in.From, in.Lot); err != nil {
				fail(w, 503, "Tente novamente.")
				return
			}
		}
	} else {
		if string(raw) != "[]" || string(facade) != "{}" {
			if _, err = tx.Exec(ctx, `INSERT INTO lot_archives(condo_id,player_id,source_lot,objects,facade) VALUES($1,$2,$3,$4::jsonb,$5::jsonb)`, p.Condo, p.ID, in.From, string(raw), string(facade)); err != nil {
				fail(w, 503, "Não foi possível guardar a construção.")
				return
			}
		}
		for _, table := range []string{"editors", "editor_invites", "visitors"} {
			if _, err = tx.Exec(ctx, "DELETE FROM "+table+" WHERE condo_id=$1 AND lot_id=$2", p.Condo, in.From); err != nil {
				fail(w, 503, "Tente novamente.")
				return
			}
		}
	}
	if _, err = tx.Exec(ctx, `DELETE FROM player_positions WHERE player_id=$1`, p.ID); err != nil || tx.Commit(ctx) != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	a.hub.broadcast(p.Condo, map[string]any{"type": "world"}, "")
	reply(w, 200, map[string]bool{"ok": true})
}

// List only members of the authenticated player's villa, with public-in-villa profile fields.
type villageMember struct {
	ID            string `json:"id"`
	Username      string `json:"username"`
	Name          string `json:"name"`
	Color         int    `json:"color"`
	HasAvatar     bool   `json:"hasAvatar"`
	AvatarVersion int64  `json:"avatarVersion"`
	Outfit        outfit `json:"outfit"`
	Position      *savedPosition `json:"position,omitempty"`
}

func (a *app) members(r *http.Request, p player) ([]villageMember, error) {
	rows, err := a.db.Query(r.Context(), `SELECT u.id,u.username,u.display_name,u.color,u.avatar IS NOT NULL,u.avatar_version,u.outfit,COALESCE(pos.x,0),COALESCE(pos.y,0),COALESCE(pos.z,0),COALESCE(pos.yaw,0),COALESCE(pos.updated_at,'epoch'::timestamptz) FROM players u JOIN memberships m ON m.player_id=u.id LEFT JOIN player_positions pos ON pos.player_id=u.id AND pos.condo_id=m.condo_id WHERE m.condo_id=$1 ORDER BY u.display_name,u.username`, p.Condo)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	list := []villageMember{}
	for rows.Next() {
		var member villageMember
		var position savedPosition
		var at time.Time
		if err := rows.Scan(&member.ID, &member.Username, &member.Name, &member.Color, &member.HasAvatar, &member.AvatarVersion, &member.Outfit, &position.X, &position.Y, &position.Z, &position.Yaw, &at); err != nil {
			return nil, err
		}
		position.RemainingMS = resumeRemaining(at, time.Now())
		if position.RemainingMS > 0 {
			member.Position = &position
		}
		list = append(list, member)
	}
	return list, rows.Err()
}

var displayNamePattern = regexp.MustCompile(`^[\p{L}\p{N}_-][\p{L}\p{N} _-]{1,23}$`)

func (a *app) profile(w http.ResponseWriter, r *http.Request, p player) {
	var in struct {
		Color *int
		Name  *string
		Sex   *string
	}
	if !read(w, r, &in) {
		return
	}
	if in.Color == nil && in.Name == nil && in.Sex == nil {
		fail(w, 400, "Escolha um nome, uma cor ou um personagem.")
		return
	}
	if in.Color != nil && (*in.Color < 0 || *in.Color > 0xffffff) {
		fail(w, 400, "Cor inválida.")
		return
	}
	if in.Name != nil {
		name := strings.TrimSpace(*in.Name)
		if !displayNamePattern.MatchString(name) {
			fail(w, 400, "Use um apelido de 2 a 24 caracteres: letras, números, espaços, hífen ou _.")
			return
		}
		in.Name = &name
	}
	if in.Sex != nil && *in.Sex != "male" && *in.Sex != "female" {
		fail(w, 400, "Escolha um sexo válido para o personagem.")
		return
	}
	if _, err := a.db.Exec(r.Context(), `UPDATE players SET color=coalesce($1::integer,color),display_name=coalesce($2::text,display_name),outfit=CASE WHEN $4::text IS NULL THEN outfit ELSE outfit || jsonb_build_object('sex',$4::text) END WHERE id=$3`, in.Color, in.Name, p.ID, in.Sex); err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	a.hub.broadcast(p.Condo, map[string]any{"type": "world"}, p.ID)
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
	offset := 0.0
	if n > 4 { offset += 12 }
	if n > 8 { offset += 12 }
	b := box{L: edges[n-1]+offset, R: edges[n]+offset, T: -16.7165, B: 16.683}
	switch id[0] {
	case 'N':
	case 'A':
		b.T, b.B = -54.7165, -28.7165
	case 'B':
		b.T, b.B = 66.683, 92.683
	case 'S':
		b.T = 28.683
		b.B = 54.683
	default:
		return box{}, false
	}
	return b, true
}

type object struct {
	ID     string  `json:"id"`
	Type   string  `json:"type"`
	X      float64 `json:"x"`
	Y      float64 `json:"y"`
	Z      float64 `json:"z"`
	W      float64 `json:"w"`
	H      float64 `json:"h"`
	D      float64 `json:"d"`
	Angle  float64 `json:"angle"`
	Color  int     `json:"color"`
	Text   string  `json:"text"`
	Finish string  `json:"finish,omitempty"`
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
var animalTypes = map[string]bool{"dog": true, "blackdog": true, "cat": true, "blackcat": true, "rabbit": true, "chicken": true, "rooster": true, "chick": true, "duck": true, "turtle": true, "pig": true, "sheep": true, "goat": true, "capybara": true, "horse": true, "cow": true, "lion": true, "giraffe": true, "elephant": true, "mammoth": true, "whale": true, "fish": true, "shark": true}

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

var finishes = map[string]bool{"": true, "matte": true, "satin": true, "oak": true, "walnut": true, "linen": true, "marble": true, "ceramic": true, "concrete": true, "steel": true}

func finishable(kind string) bool {
	if animalTypes[kind] {
		return false
	}
	switch kind {
	case "grassfloor", "pool", "poolsmall", "spa", "shower", "glasswall", "glassroof", "glassrail", "doorglass", "doorfrench", "sliding", "gatemetal", "gatedouble", "window", "widewindow":
		return false
	}
	return true
}

func validObject(o object, b box) bool {
	minDepth := .15
	switch o.Type {
	case "glassrail":
		minDepth = .09
	case "metalrail":
		minDepth = .10
	}
	if !finishes[o.Finish] || (o.Finish != "" && !finishable(o.Type)) {
		return false
	}
	if len(o.ID) == 0 || len(o.ID) > 99 || !catalogTypes[o.Type] || o.W < .15 || o.W > 12 || o.D < minDepth || o.D > 12 || o.H < .05 || o.H > 5 || o.Y < minimumHeight(o) || o.Y > 10 || o.Color < 0 || o.Color > 0xffffff || len([]rune(o.Text)) > 96 {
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
// Full lot snapshots can exceed the ordinary 512 KiB request limit.
const maxLotObjects = 3000
const maxLotSaveBytes = 16 << 20

// This runtime setting applies independently to each lot, not the whole village.
func configuredLotLimit() int {
	n, err := strconv.Atoi(strings.TrimSpace(os.Getenv("MAX_OBJECTS_PER_LOT")))
	if err != nil || n < 1 || n > 10000 {
		return maxLotObjects
	}
	return n
}

func (a *app) saveLot(w http.ResponseWriter, r *http.Request, p player) {
	id := r.PathValue("lot")
	if p.OriginalVilla && id == "N3" && !p.HouseAccess {
		fail(w, 403, "Acesso à casa principal não autorizado.")
		return
	}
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
	if !readLimited(w, r, &in, maxLotSaveBytes) {
		return
	}
	var objects []object
	if json.Unmarshal(in.Objects, &objects) != nil || objects == nil {
		fail(w, 400, "Lista de objetos inválida.")
		return
	}
	if limit := configuredLotLimit(); len(objects) > limit {
		// Lowering the configured limit must not erase or lock existing builds.
		// Only non-growing edits to an already oversized lot are accepted.
		var previousCount int
		err := a.db.QueryRow(r.Context(), `SELECT jsonb_array_length(l.objects) FROM lots l WHERE l.condo_id=$1 AND l.lot_id=$2 AND l.revision=$3 AND (l.owner_id=$4 OR EXISTS(SELECT 1 FROM editors e WHERE e.condo_id=l.condo_id AND e.lot_id=l.lot_id AND e.player_id=$4))`, p.Condo, id, in.Revision, p.ID).Scan(&previousCount)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			fail(w, 503, "Não foi possível verificar o limite do terreno.")
			return
		}
		if errors.Is(err, pgx.ErrNoRows) || len(objects) > previousCount {
			fail(w, 400, fmt.Sprintf("Limite de %d objetos por terreno atingido. Remova peças para continuar.", limit))
			return
		}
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
	if !validWindowInserts(objects) {
		fail(w, 400, "As janelas avulsas precisam estar encaixadas em paredes livres. Retire a janela antes de mover sua parede.")
		return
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
	entryX, entryZ := entryLocation(id, bounds, p.OriginalVilla)
	err := a.db.QueryRow(r.Context(), `UPDATE lots l SET objects=$1::jsonb,original=$2::jsonb,revision=revision+1 WHERE l.condo_id=$3 AND l.lot_id=$4 AND l.revision=$5 AND ($7 OR l.original=$2::jsonb) AND (NOT ($7 AND l.lot_id='N3') OR l.owner_id=$6 OR EXISTS(SELECT 1 FROM principal_house_access WHERE player_id=$6)) AND (l.owner_id=$6 OR EXISTS(SELECT 1 FROM editors e WHERE e.condo_id=l.condo_id AND e.lot_id=l.lot_id AND e.player_id=$6)) AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(l.objects) old WHERE old->>'type' IN ('gatehousemetal','gatehousewood') AND abs((old->>'x')::float8-$8::float8)<.42 AND abs((old->>'z')::float8-$9::float8)<.42 AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements($1::jsonb) fresh WHERE (fresh-'finish'-'text')=(old-'finish'-'text'))) RETURNING revision`, string(sanitizedObjects), string(sanitizedOriginal), p.Condo, id, in.Revision, p.ID, p.OriginalVilla, entryX, entryZ).Scan(&revision)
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
