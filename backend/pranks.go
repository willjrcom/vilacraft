package main

import (
	"encoding/json"
	"fmt"
	"math"
	"time"
)

// Pranks are room-scoped, temporary game effects, never saved lot objects.
// Unlimited tool uses; the bounded live-effect buffer and message pacing
// protect the realtime channel and mobile clients from unbounded memory use.
const maxRoomPranks = 512

type prankRequest struct {
	Kind    string  `json:"kind"`
	X       float64 `json:"x"`
	Y       float64 `json:"y"`
	Z       float64 `json:"z"`
	NX      float64 `json:"nx"`
	NY      float64 `json:"ny"`
	NZ      float64 `json:"nz"`
	Color   int     `json:"color"`
	Surface bool    `json:"surface"`
	EventID string  `json:"eventId,omitempty"`
}

type prankEvent struct {
	prankRequest
	ID      string  `json:"id"`
	Actor   string  `json:"actor"`
	FromX   float64 `json:"fromX"`
	FromY   float64 `json:"fromY"`
	FromZ   float64 `json:"fromZ"`
	Created int64   `json:"created"`
	Expires int64   `json:"expires"`
}

func prankDuration(kind string, surface bool) time.Duration {
	switch kind {
	case "spray":
		return 10 * time.Minute
	case "paper", "cushion", "surprise":
		return 5 * time.Minute
	case "banana":
		return 2 * time.Minute
	case "egg":
		if surface {
			return 90 * time.Second
		}
		return 2 * time.Second
	case "balloon", "water":
		return 2 * time.Second
	case "fireworks":
		return 4 * time.Second
	}
	return 0
}

func validPrank(in prankRequest, pos pose, restricted []box) bool {
	if in.Kind == "trigger" {
		return len(in.EventID) > 0 && len(in.EventID) <= 80
	}
	if in.Kind != "clean" && in.Kind != "sprayerase" && in.Kind != "cleanlot" && prankDuration(in.Kind, in.Surface) == 0 {
		return false
	}
	if !validPose(pose{X: in.X, Y: in.Y, Z: in.Z}) || forbiddenPosition(restricted, in.X, in.Z) {
		return false
	}
	if in.Color < 0 || in.Color > 0xffffff {
		return false
	}
	if in.Kind == "cleanlot" { // ownership is checked separately, server side
		return true
	}
	radius := 4.5
	switch in.Kind {
	case "egg", "balloon", "water":
		radius = 12
	case "fireworks":
		radius = 7
	case "banana", "cushion", "surprise":
		radius = 4
	}
	if math.Hypot(math.Hypot(in.X-pos.X, in.Z-pos.Z), in.Y-(pos.Y+1.3)) > radius+0.75 {
		return false
	}
	length := math.Sqrt(in.NX*in.NX + in.NY*in.NY + in.NZ*in.NZ)
	if math.IsNaN(length) || math.IsInf(length, 0) || length < .9 || length > 1.1 {
		return false
	}
	if (prankTrap(in.Kind) || in.Kind == "fireworks") && (!in.Surface || in.NY/length < .6) {
		return false
	}
	return (in.Kind != "spray" && in.Kind != "paper" && in.Kind != "clean" && in.Kind != "sprayerase") || in.Surface
}

func prankTrap(kind string) bool {
	return kind == "banana" || kind == "cushion" || kind == "surprise"
}

func prankCleanable(kind string) bool {
	return kind == "spray" || kind == "egg" || kind == "paper" || prankTrap(kind)
}

func prankInside(b box, x, z float64) bool {
	return x >= b.L && x <= b.R && z >= b.T && z <= b.B
}

func (h *hub) prunePranksLocked(room string, now int64) []prankEvent {
	items := h.pranks[room]
	out := items[:0]
	for _, v := range items {
		if v.Expires > now {
			out = append(out, v)
		}
	}
	// Release expired entries and their strings rather than retaining them.
	for i := len(out); i < len(items); i++ {
		items[i] = prankEvent{}
	}
	if len(out) == 0 {
		delete(h.pranks, room)
	} else {
		h.pranks[room] = out
	}
	return out
}

func (h *hub) prankBroadcastLocked(room string, msg map[string]any) {
	raw, err := json.Marshal(msg)
	if err != nil {
		return
	}
	for _, p := range h.rooms[room] {
		select {
		case p.out <- raw:
		default:
			// A missed durable effect is recovered by the next room snapshot.
			if p.c != nil {
				p.c.Close()
			}
		}
	}
}

func (h *hub) prankSnapshotLocked(p *peer, now int64) {
	if h.pranks == nil {
		h.pranks = make(map[string][]prankEvent)
	}
	events := h.prunePranksLocked(p.p.Condo, now)
	if events == nil {
		events = []prankEvent{}
	}
	raw, _ := json.Marshal(map[string]any{"type": "prank-state", "events": events, "now": now})
	select {
	case p.out <- raw:
	default:
		if p.c != nil {
			p.c.Close()
		}
	}
}

// Only an authenticated peer in this room may create/remove effects. The
// normal edit/lot revision path is deliberately not used for playful marks.
func (h *hub) applyPrank(p *peer, in prankRequest, pos pose, ownerLot *box, restricted []box, at time.Time) {
	h.mu.Lock()
	defer h.mu.Unlock()
	room := p.p.Condo
	if h.rooms[room][p.p.ID] != p {
		return
	}
	if !validPrank(in, pos, restricted) || (in.Kind == "cleanlot" && ownerLot == nil) {
		return
	}
	if h.pranks == nil {
		h.pranks = make(map[string][]prankEvent)
	}
	now := at.UnixMilli()
	list := h.prunePranksLocked(room, now)
	if in.Kind == "clean" || in.Kind == "sprayerase" || in.Kind == "cleanlot" || in.Kind == "trigger" {
		kept := make([]prankEvent, 0, len(list))
		removed := []string{}
		var triggered *prankEvent
		for _, e := range list {
			remove := false
			if in.Kind == "trigger" {
				remove = e.ID == in.EventID && prankTrap(e.Kind) &&
					!forbiddenPosition(restricted, e.X, e.Z) &&
					math.Hypot(e.X-pos.X, e.Z-pos.Z) <= 1.25 && math.Abs(e.Y-pos.Y) <= 1.4
				if remove {
					v := e
					triggered = &v
				}
			} else if in.Kind == "sprayerase" {
				dx, dy, dz := e.X-in.X, e.Y-in.Y, e.Z-in.Z
				remove = e.Kind == "spray" && !forbiddenPosition(restricted, e.X, e.Z) &&
					math.Hypot(math.Hypot(dx, dz), dy) <= .35 &&
					e.NX*in.NX+e.NY*in.NY+e.NZ*in.NZ > .995 &&
					math.Abs(dx*in.NX+dy*in.NY+dz*in.NZ) < .026
			} else if prankCleanable(e.Kind) {
				if in.Kind == "cleanlot" {
					remove = prankInside(*ownerLot, e.X, e.Z)
				} else {
					remove = !forbiddenPosition(restricted, e.X, e.Z) && math.Hypot(math.Hypot(e.X-in.X, e.Z-in.Z), e.Y-in.Y) <= .75
				}
			}
			if remove {
				removed = append(removed, e.ID)
			} else {
				kept = append(kept, e)
			}
		}
		h.pranks[room] = kept
		if len(removed) > 0 {
			h.prankBroadcastLocked(room, map[string]any{"type": "prank-remove", "ids": removed})
		}
		if triggered != nil {
			h.prankBroadcastLocked(room, map[string]any{"type": "prank-trigger", "kind": triggered.Kind, "target": p.p.ID, "x": triggered.X, "y": triggered.Y, "z": triggered.Z})
		}
		return
	}
	h.prankSequence++
	length := math.Sqrt(in.NX*in.NX + in.NY*in.NY + in.NZ*in.NZ)
	in.NX, in.NY, in.NZ = in.NX/length, in.NY/length, in.NZ/length
	in.EventID = ""
	e := prankEvent{prankRequest: in, ID: fmt.Sprintf("%d-%d", now, h.prankSequence), Actor: p.p.ID, FromX: pos.X, FromY: pos.Y + 1.25, FromZ: pos.Z, Created: now, Expires: now + prankDuration(in.Kind, in.Surface).Milliseconds()}
	list = append(list, e)
	if len(list) > maxRoomPranks {
		h.prankBroadcastLocked(room, map[string]any{"type": "prank-remove", "ids": []string{list[0].ID}})
		list = list[1:]
	}
	h.pranks[room] = list
	h.prankBroadcastLocked(room, map[string]any{"type": "prank", "event": e, "now": now})
}
