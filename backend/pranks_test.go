package main

import (
	"encoding/json"
	"math"
	"testing"
	"time"
)

func TestPranksAreTemporaryAndRoomScoped(t *testing.T) {
	alice := &peer{p: player{ID: "alice", Condo: "vila"}, out: make(chan []byte, 2048)}
	bob := &peer{p: player{ID: "bob", Condo: "vila"}, out: make(chan []byte, 2048)}
	other := &peer{p: player{ID: "other", Condo: "other"}, out: make(chan []byte, 2048)}
	h := &hub{rooms: map[string]map[string]*peer{"vila": {"alice": alice, "bob": bob}, "other": {"other": other}}}
	now := time.Unix(1000, 0)
	pos := pose{X: 0, Y: 0, Z: 0}
	spray := prankRequest{Kind: "spray", X: 1, Y: 1, NX: 1, Surface: true, Color: 0xff00ff}
	h.applyPrank(bob, spray, pos, nil, nil, now)
	if len(h.pranks["vila"]) != 1 || h.pranks["vila"][0].Actor != "bob" || len(other.out) != 0 {
		t.Fatal("visitor effect was not isolated to its room")
	}
	var msg struct {
		Type string `json:"type"`
		Event prankEvent `json:"event"`
	}
	if err := json.Unmarshal(<-alice.out, &msg); err != nil || msg.Type != "prank" || msg.Event.ID == "" {
		t.Fatalf("bad effect broadcast: %+v, %v", msg, err)
	}
	newPeer := &peer{p: player{ID: "guest", Condo: "vila"}, out: make(chan []byte, 2048)}
	h.add(newPeer)
	var snapshot struct {
		Type string `json:"type"`
		Events []prankEvent `json:"events"`
	}
	// h.add uses the real clock, so use a deterministic snapshot below.
	<-newPeer.out
	h.applyPrank(bob, spray, pos, nil, nil, now)
	<-newPeer.out
	h.prankSnapshotLocked(newPeer, now.UnixMilli())
	if err := json.Unmarshal(<-newPeer.out, &snapshot); err != nil || snapshot.Type != "prank-state" || len(snapshot.Events) != 1 {
		t.Fatalf("missing late join snapshot: %+v, %v", snapshot, err)
	}
	h.applyPrank(bob, spray, pos, nil, []box{{L: .5, R: 2, T: -1, B: 1}}, now)
	if len(h.pranks["vila"]) != 1 {
		t.Fatal("closed lot accepted visitor prank")
	}
	h.applyPrank(bob, prankRequest{Kind: "cleanlot"}, pos, nil, nil, now)
	if len(h.pranks["vila"]) != 1 {
		t.Fatal("visitor could bulk clean an unowned lot")
	}
	h.applyPrank(alice, prankRequest{Kind: "cleanlot"}, pos, &box{L: -2, R: 2, T: -2, B: 2}, nil, now)
	if len(h.pranks["vila"]) != 0 {
		t.Fatal("owner cleanup failed")
	}
	trap := prankRequest{Kind: "banana", X: 1, NY: 1, Surface: true}
	h.applyPrank(bob, trap, pos, nil, nil, now)
	id := h.pranks["vila"][0].ID
	h.applyPrank(alice, prankRequest{Kind: "trigger", EventID: id}, pose{X: 5}, nil, nil, now)
	if len(h.pranks["vila"]) != 1 {
		t.Fatal("distant player triggered trap")
	}
	h.applyPrank(alice, prankRequest{Kind: "trigger", EventID: id}, pos, nil, nil, now)
	if len(h.pranks["vila"]) != 0 {
		t.Fatal("nearby player did not trigger trap")
	}
	h.applyPrank(bob, spray, pos, nil, nil, now)
	if got := h.prunePranksLocked("vila", now.Add(11*time.Minute).UnixMilli()); len(got) != 0 {
		t.Fatal("effect did not expire")
	}
}
func TestPrankValidationAndBoundedLiveBuffer(t *testing.T) {
	pos := pose{}
	spray := prankRequest{Kind:"spray", X: 1, Y: 1, NX: 1, Surface:true}
	for _, kind := range []string{"spray", "balloon", "paper", "banana", "egg", "cushion", "surprise", "water", "fireworks", "clean"} {
		in := spray
		in.Kind, in.NX, in.NY = kind, 0, 1
		if !validPrank(in, pos, nil) { t.Fatalf("rejected %s",kind) }
	}
	for _, in := range []prankRequest{
		{Kind:"unknown"}, {Kind:"spray", NX:1, X:30, Surface:true}, {Kind:"spray", NX:math.NaN(), Surface:true},
		{Kind:"spray", NX:1}, {Kind:"banana", NX:1, Surface:true}, {Kind:"spray", NX:1, Color:-1, Surface:true},
	} {
		if validPrank(in,pos,nil) {t.Fatalf("accepted invalid action %+v",in)}
	}
	p := &peer{p:player{ID:"p",Condo:"room"},out:make(chan []byte, maxRoomPranks*3)}
	h := &hub{rooms:map[string]map[string]*peer{"room":{"p":p}}}
	now := time.Unix(1000,0)
	for i:=0;i<maxRoomPranks+25;i++ {h.applyPrank(p,spray,pos,nil,nil,now)}
	if len(h.pranks["room"]) != maxRoomPranks || h.prankSequence != uint64(maxRoomPranks+25) {
		t.Fatal("uses should remain unlimited while only live effects are bounded")
	}
	h.applyPrank(p,prankRequest{Kind:"clean",X:1,Y:1,NX:1,Surface:true},pos,nil,nil,now)
	if len(h.pranks["room"]) != 0 {t.Fatal("sponge did not remove nearby marks")}
}

func TestPrankSnapshotAfterLastPlayerReconnects(t *testing.T) {
	first := &peer{p: player{ID: "solo", Condo: "vila"}, out: make(chan []byte, 32)}
	h := &hub{rooms: map[string]map[string]*peer{"vila": {"solo": first}}}
	spray := prankRequest{Kind: "spray", X: 1, Y: 1, NX: 1, Surface: true, Color: 0xff00ff}
	h.applyPrank(first, spray, pose{}, nil, nil, time.Now())
	h.remove(first)
	reconnected := &peer{p: first.p, out: make(chan []byte, 32)}
	h.add(reconnected)
	var snapshot struct {
		Type   string       `json:"type"`
		Events []prankEvent `json:"events"`
	}
	if err := json.Unmarshal(<-reconnected.out, &snapshot); err != nil || snapshot.Type != "prank-state" || len(snapshot.Events) != 1 {
		t.Fatalf("spray mark missing after reconnect: %+v, %v", snapshot, err)
	}
	h.remove(reconnected)
	h.prunePranksLocked("vila", snapshot.Events[0].Expires)
	if _, ok := h.pranks["vila"]; ok {
		t.Fatal("expired room effects still retained")
	}
}
