package main

import (
	"math"
	"strings"
	"testing"
)

func TestFacadeSettingsAndEntrance(t *testing.T) {
	f := facadeConfig{Wall: "stone", Gate: "rolling", WallColor: 0x123456, GateColor: 0x444444, SignText: "Casa da família", SignStyle: "wood", SignSide: "left"}
	if !validFacade(f) {
		t.Fatal("valid facade rejected")
	}
	f.SignText = strings.Repeat("á", 49)
	if validFacade(f) {
		t.Fatal("long sign accepted")
	}
	f.SignText = ""
	f.Gate = "invalid"
	if validFacade(f) {
		t.Fatal("invalid gate accepted")
	}
	n, _ := lotBounds("N4")
	s, _ := lotBounds("S4")
	x, z := entryLocation("N4", n, false)
	gate := object{Type: "gatehousewood", X: x, Z: z}
	if !moveLegacyEntry(&gate, "N4", "S4", n, s) {
		t.Fatal("entry gate did not move")
	}
	if math.Abs(gate.X-x) > .001 || math.Abs(gate.Z-(s.T+.27)) > .001 {
		t.Fatalf("gate did not follow street orientation: %+v", gate)
	}
}
