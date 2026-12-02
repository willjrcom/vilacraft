package main

import (
	"encoding/json"
	"github.com/gorilla/websocket"
	"net/http"
	"sync"
	"time"
)

type pose struct {
	X, Y, Z, Yaw float64
	Moving       bool
	Running      bool
}
type peer struct {
	p   player
	c   *websocket.Conn
	out chan []byte
}
type hub struct {
	mu    sync.Mutex
	rooms map[string]map[string]*peer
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
}

// Publish a complete roster under the hub mutex, including idle players.
func (h *hub) presence(room string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	players := []map[string]string{}
	for _, p := range h.rooms[room] {
		players = append(players, map[string]string{"id": p.p.ID, "name": p.p.Username})
	}
	raw, _ := json.Marshal(map[string]any{"type": "presence", "players": players})
	for _, p := range h.rooms[room] {
		select {
		case p.out <- raw:
		default:
			p.c.Close()
		}
	}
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
	c.SetReadLimit(2048)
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
	var latest pose
	var latestAt, lastSave time.Time
	defer func() {
		if latestAt.After(lastSave) {
			a.savePosition(p, latest, latestAt)
		}
	}()
	for {
		var s pose
		if c.ReadJSON(&s) != nil {
			return
		}
		if time.Since(last) < 70*time.Millisecond {
			continue
		}
		last = time.Now()
		if !validPose(s) {
			continue
		}
		latest = s
		latestAt = last
		if latestAt.Sub(lastSave) >= 10*time.Second {
			a.savePosition(p, s, latestAt)
			lastSave = latestAt
		}
		a.hub.broadcast(p.Condo, map[string]any{"type": "pose", "id": p.ID, "name": p.Name, "color": p.Color, "avatarVersion": p.AvatarVersion, "hasAvatar": p.HasAvatar, "x": s.X, "y": s.Y, "z": s.Z, "yaw": s.Yaw, "moving": s.Moving, "running": s.Running}, p.ID)
	}
}
