package main

import (
	"math"
	"testing"
)

func TestWindowInserts(t *testing.T) {
	wall := object{ID:"wall",Type:"wall",X:-.5,W:1,H:2.65,D:.18}
	right := wall
	right.ID, right.X, right.Type = "right", .5, "brickwall"
	win := object{ID:"win",Type:"widewindowinsert",W:1.8,H:1.10,D:.18,Y:1}
	if !validWindowInserts([]object{wall,right,win}) { t.Fatal("panoramic insert rejected on adjacent cells") }
	if validWindowInserts([]object{wall,win}) { t.Fatal("unsupported panoramic insert accepted") }
	gap := right
	gap.X += .05
	if validWindowInserts([]object{wall,gap,win}) { t.Fatal("gap accepted") }
	rotated := right
	rotated.Angle = math.Pi/2
	if validWindowInserts([]object{wall,rotated,win}) { t.Fatal("perpendicular wall accepted") }
	raised := win
	raised.Y = 2
	if validWindowInserts([]object{wall,right,raised}) { t.Fatal("opening above wall accepted") }
	dupe := win
	dupe.ID = "overlap"
	if validWindowInserts([]object{wall,right,win,dupe}) { t.Fatal("overlapping inserts accepted") }
	single := win
	single.Type,single.X,single.W = "windowinsert",-.5,.8
	if !validWindowInserts([]object{wall,single}) { t.Fatal("single cell insert rejected") }
	single.W = .7
	if validWindowInserts([]object{wall,single}) { t.Fatal("unsupported custom window dimensions accepted") }
	// A translated, rotated upper-floor wall must still support its window.
	wall.X,wall.Z,wall.Y,wall.Angle = 20,12,3.02,math.Pi/2
	single.X,single.Z,single.Y,single.Angle,single.W = wall.X,wall.Z,wall.Y+1,wall.Angle,.8
	if !validWindowInserts([]object{wall,single}) { t.Fatal("upper floor or rotated wall rejected") }
	if !validWindowInserts([]object{wall}) { t.Fatal("wall rejected after window removed") }
}
