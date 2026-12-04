package main

import (
	"context"
	"encoding/json"
	"github.com/gorilla/websocket"
	"math"
	"net/http"
	"regexp"
	"sort"
	"sync"
	"time"
)

type pose struct {
	X, Y, Z, Yaw float64
	Moving       bool
	Running      bool
	Carry        *carryPose `json:"carry,omitempty"`
	Vehicle      string     `json:"vehicle,omitempty"`
	Photo        int        `json:"photo,omitempty"`
}
type peer struct {
	p       player
	c       *websocket.Conn
	out     chan []byte
	playing bool // guarded by hub.mu
}
type hub struct {
	mu      sync.Mutex
	rooms   map[string]map[string]*peer
	leaders map[string]string
	pranks map[string][]prankEvent
	prankSequence uint64
}

func (h *hub) broadcast(room string, data any, except string) {
	b, err := json.Marshal(data)
	if err != nil {
		return
	}
	m, _ := data.(map[string]any)
	reliable := m["type"] == "world" || m["type"] == "presence"
	h.mu.Lock()
	defer h.mu.Unlock()
	for id, p := range h.rooms[room] {
		if id != except {
			select {
			case p.out <- b:
			default:
				// A missed world update must trigger a reconnect and a full refresh.
				if reliable {
					p.c.Close()
				}
			}
		}
	}
}
func (h *hub) add(p *peer) {
	h.mu.Lock()
	defer h.mu.Unlock()
	room := h.rooms[p.p.Condo]
	if room == nil {
		room = map[string]*peer{}
		h.rooms[p.p.Condo] = room
	}
	if old := room[p.p.ID]; old != nil {
		old.c.WriteControl(websocket.CloseMessage, websocket.FormatCloseMessage(4001, "Sessão aberta em outro aparelho"), time.Now().Add(100*time.Millisecond))
		old.c.Close()
	}
	room[p.p.ID] = p
	now := time.Now().UnixMilli()
	for id := range h.pranks {
		if len(h.rooms[id]) == 0 {
			h.prunePranksLocked(id, now)
		}
	}
	h.prankSnapshotLocked(p, now)
	if h.leaders == nil {
		h.leaders = map[string]string{}
	}
	if h.leaders[p.p.Condo] == "" {
		h.leaders[p.p.Condo] = p.p.ID
	}
}

// Publish a complete roster under the hub mutex, including idle players.
func (h *hub) presence(room string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.presenceLocked(room)
}
func (h *hub) presenceLocked(room string) {
	players := []map[string]any{}
	for _, p := range h.rooms[room] {
		players = append(players, map[string]any{"id": p.p.ID, "name": p.p.Username, "playing": p.playing})
	}
	raw, _ := json.Marshal(map[string]any{"type": "presence", "players": players, "leader": h.leaders[room]})
	for _, p := range h.rooms[room] {
		select {
		case p.out <- raw:
		default:
			p.c.Close()
		}
	}
}
// A connected account is resting until it actually enters the game.
func (h *hub) setPlaying(p *peer, playing bool) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.rooms[p.p.Condo][p.p.ID] != p {
		return false
	}
	if p.playing != playing {
		p.playing = playing
		h.presenceLocked(p.p.Condo)
	}
	return true
}
func (h *hub) remove(p *peer) {
	h.mu.Lock()
	if h.rooms[p.p.Condo][p.p.ID] != p {
		h.mu.Unlock()
		return
	}
	delete(h.rooms[p.p.Condo], p.p.ID)
	if len(h.rooms[p.p.Condo]) == 0 {
		delete(h.rooms, p.p.Condo)
		delete(h.leaders, p.p.Condo)
		h.prunePranksLocked(p.p.Condo, time.Now().UnixMilli())
	} else if h.leaders[p.p.Condo] == p.p.ID {
		ids := []string{}
		for id := range h.rooms[p.p.Condo] {
			ids = append(ids, id)
		}
		sort.Strings(ids)
		h.leaders[p.p.Condo] = ids[0]
	}
	h.mu.Unlock()
	h.broadcast(p.p.Condo, map[string]string{"type": "leave", "id": p.p.ID}, "")
	h.presence(p.p.Condo)
}
func (h *hub) disconnect(p player) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if peer := h.rooms[p.Condo][p.ID]; peer != nil {
		peer.c.Close()
	}
}

var upgrader = websocket.Upgrader{CheckOrigin: sameOrigin}

func (a *app) socket(w http.ResponseWriter, r *http.Request, p player) {
	c, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	peer := &peer{p: p, c: c, out: make(chan []byte, 128)}
	a.hub.add(peer)
	a.hub.presence(p.Condo)
	done := make(chan struct{})
	defer close(done)
	defer c.Close()
	defer a.hub.remove(peer)
	c.SetReadLimit(24 << 10)
	c.SetReadDeadline(time.Now().Add(60 * time.Second))
	c.SetPongHandler(func(string) error { return c.SetReadDeadline(time.Now().Add(60 * time.Second)) })
	go func() {
		tick := time.NewTicker(25 * time.Second)
		defer tick.Stop()
		defer c.Close()
		for {
			select {
			case <-done:
				return
			case raw := <-peer.out:
				c.SetWriteDeadline(time.Now().Add(5 * time.Second))
				if c.WriteMessage(websocket.TextMessage, raw) != nil {
					return
				}
			case <-tick.C:
				c.SetWriteDeadline(time.Now().Add(5 * time.Second))
				if c.WriteMessage(websocket.PingMessage, nil) != nil {
					return
				}
			}
		}
	}()
	last := time.Time{}
	var lastActors, lastPrank time.Time
	var carryKey string
	var carryAllowed bool
	var carryChecked time.Time
	var restricted []box
 var policyChecked time.Time
 var latest pose
	var latestAt, lastSave time.Time
	defer func() {
		if latestAt.After(lastSave) {
			a.savePosition(p, latest, latestAt)
		}
	}()
	for {
		var raw json.RawMessage
		if c.ReadJSON(&raw) != nil {
			return
		}
		var envelope struct {
			Type string `json:"type"`
		}
		if json.Unmarshal(raw, &envelope) != nil {
			continue
		}
		if envelope.Type == "sleep" {
			// Save immediately on returning to the menu, not only on socket close.
			// Repeated sleep messages do not extend the last valid activity time.
			if latestAt.After(lastSave) {
				a.savePosition(p, latest, latestAt)
				lastSave = latestAt
			}
			a.hub.setPlaying(peer, false)
			continue
		}
		if envelope.Type == "prank" {
			now := time.Now()
			if latestAt.IsZero() || now.Sub(latestAt) > 3*time.Second || now.Sub(lastPrank) < 115*time.Millisecond || latest.Vehicle != "" {
				continue
			}
			lastPrank = now
			var message struct {
				Action prankRequest `json:"action"`
			}
			if json.Unmarshal(raw, &message) != nil {
				continue
			}
			if now.Sub(policyChecked) > time.Second {
				var policyErr error
				restricted, policyErr = a.restrictedLots(r.Context(), p)
				if policyErr != nil {
					continue
				}
				policyChecked = now
			}
			if forbiddenPosition(restricted, latest.X, latest.Z) {
				continue
			}
			var own *box
			if message.Action.Kind == "cleanlot" {
				var id string
				if a.db.QueryRow(r.Context(), `SELECT lot_id FROM lots WHERE condo_id=$1 AND owner_id=$2`, p.Condo, p.ID).Scan(&id) != nil {
					continue
				}
				if b, ok := lotBounds(id); ok {
					own = &b
				}
			}
			a.hub.applyPrank(peer, message.Action, latest, own, restricted, now)
			continue
		}
		if envelope.Type == "actors" {
			if time.Since(lastActors) < 120*time.Millisecond {
				continue
			}
			lastActors = time.Now()
			var message struct {
				Actors []actorPose `json:"actors"`
			}
			if json.Unmarshal(raw, &message) == nil && validActors(message.Actors) && a.hub.isLeader(p.Condo, p.ID) {
				a.hub.broadcast(p.Condo, map[string]any{"type": "actors", "leader": p.ID, "actors": message.Actors}, p.ID)
			}
			continue
		}
		if envelope.Type != "" && envelope.Type != "pose" {
			continue
		}
		var s pose
		if json.Unmarshal(raw, &s) != nil {
			continue
		}
		if time.Since(last) < 70*time.Millisecond {
			continue
		}
		last = time.Now()
		if !validPose(s) {
			continue
		}
		if time.Since(policyChecked)>time.Second {
  var err error;restricted,err=a.restrictedLots(r.Context(),p);if err!=nil{continue};policyChecked=time.Now()
 }
 if forbiddenPosition(restricted,s.X,s.Z)||vehicleTouchesRestricted(s,restricted){continue}
 if s.Photo < 0 || s.Photo > 6 {
			s.Photo = 0
		}
		if !validVehiclePose(s) {
			s.Vehicle = ""
		}
		if s.Vehicle != "" {
			s.Carry = nil
		}
		if s.Carry != nil {
			key := s.Carry.Lot + ":" + s.Carry.ID
			if !validCarry(*s.Carry, s) {
				s.Carry = nil
			} else {
				if key != carryKey || time.Since(carryChecked) > 3*time.Second {
					carryKey = key
					carryChecked = time.Now()
					carryAllowed = a.canCarryRealtime(p, *s.Carry)
				}
				if !carryAllowed {
					s.Carry = nil
				}
			}
		}
		if !a.hub.setPlaying(peer, true) {
			continue
		}
		latest = s
		latestAt = last
		if latestAt.Sub(lastSave) >= 10*time.Second {
			a.savePosition(p, s, latestAt)
			lastSave = latestAt
		}
		a.hub.broadcast(p.Condo, map[string]any{"type": "pose", "id": p.ID, "name": p.Name, "color": p.Color, "avatarVersion": p.AvatarVersion, "hasAvatar": p.HasAvatar, "x": s.X, "y": s.Y, "z": s.Z, "yaw": s.Yaw, "moving": s.Moving, "running": s.Running, "carry": s.Carry, "vehicle": s.Vehicle, "photo": s.Photo}, p.ID)
	}
}

// Realtime actor transforms are ephemeral. Only the room's elected leader can
// publish them, and they cannot modify any persistent lot or permissions.
type actorPose struct {
	ID string  `json:"id"`
	X  float64 `json:"x"`
	Y  float64 `json:"y"`
	Z  float64 `json:"z"`
	RX float64 `json:"rx"`
	RY float64 `json:"ry"`
	RZ float64 `json:"rz"`
}

var actorIDPattern = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,110}$`)

func validActors(actors []actorPose) bool {
	if len(actors) == 0 || len(actors) > 64 {
		return false
	}
	seen := map[string]bool{}
	for _, v := range actors {
		if !actorIDPattern.MatchString(v.ID) || seen[v.ID] || !validPose(pose{X: v.X, Y: v.Y, Z: v.Z, Yaw: v.RY}) || math.IsNaN(v.RX) || math.IsInf(v.RX, 0) || math.IsNaN(v.RZ) || math.IsInf(v.RZ, 0) || math.Abs(v.RX) > 10000 || math.Abs(v.RZ) > 10000 {
			return false
		}
		seen[v.ID] = true
	}
	return true
}
func (h *hub) isLeader(room, id string) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	return h.leaders[room] == id
}

type carryPose struct {
	ID  string  `json:"id"`
	Lot string  `json:"lot"`
	X   float64 `json:"x"`
	Y   float64 `json:"y"`
	Z   float64 `json:"z"`
	Yaw float64 `json:"yaw"`
}

func validCarry(c carryPose, p pose) bool {
	_, ok := lotBounds(c.Lot)
	return ok && actorIDPattern.MatchString(c.ID) && validPose(pose{X: c.X, Y: c.Y, Z: c.Z, Yaw: c.Yaw}) && math.Hypot(c.X-p.X, c.Z-p.Z) < 5 && math.Abs(c.Y-p.Y) < 5
}
func (a *app) canCarryRealtime(p player, c carryPose) bool {
	var allowed bool
	// Original items exist only in the private original villa; custom items must be persisted in the permitted lot.
	original := p.OriginalVilla && c.Lot == "N3" && originalIDPattern.MatchString(c.ID)
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	bounds, ok := lotBounds(c.Lot)
	if !ok {
		return false
	}
	entryX, entryZ := entryLocation(c.Lot, bounds, p.OriginalVilla)
	err := a.db.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM lots l WHERE l.condo_id=$1 AND l.lot_id=$2 AND (NOT ($8 AND l.lot_id='N3') OR l.owner_id=$3 OR EXISTS(SELECT 1 FROM principal_house_access h WHERE h.player_id=$3)) AND (l.owner_id=$3 OR EXISTS(SELECT 1 FROM editors e WHERE e.condo_id=l.condo_id AND e.lot_id=l.lot_id AND e.player_id=$3)) AND ($4 OR EXISTS(SELECT 1 FROM jsonb_array_elements(l.objects) o WHERE o->>'id'=$5 AND NOT (o->>'type' IN ('gatehousemetal','gatehousewood') AND abs((o->>'x')::float8-$6::float8)<.42 AND abs((o->>'z')::float8-$7::float8)<.42))))`, p.Condo, c.Lot, p.ID, original, c.ID, entryX, entryZ,p.OriginalVilla).Scan(&allowed)
	return err == nil && allowed
}
