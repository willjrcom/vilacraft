package main

import (
	"math"
	"testing"
)

func TestVehiclePose(t *testing.T) {
	for _, p := range []pose{
		{X: 0, Z: 22, Yaw: math.Pi / 2, Vehicle: "car"},
		{X: -58, Z: 0, Vehicle: "bike"},
		{X: 0, Z: 0, Vehicle: ""},
	} {
		if !validVehiclePose(p) {
			t.Fatalf("rejected %+v", p)
		}
	}
	for _, p := range []pose{
		{X: 0, Z: 0, Vehicle: "car"},
		{X: 0, Z: 22, Y: 3, Vehicle: "bike"},
		{X: 0, Z: 22, Vehicle: "plane"},
		{X: 0, Z: 19, Vehicle: "car"},
	} {
		if validVehiclePose(p) {
			t.Fatalf("accepted %+v", p)
		}
	}
}
func TestFinishes(t *testing.T) {
	b := box{L: -10, R: 10, T: -10, B: 10}
	o := object{ID: "chair1", Type: "chair", X: 0, Z: 0, W: .5, H: .9, D: .5, Color: 0xabcdef}
	for _, f := range []string{"", "oak", "matte", "satin", "linen", "marble", "concrete", "steel", "walnut"} {
		o.Finish = f
		if !validObject(o, b) {
			t.Fatalf("rejected finish %q", f)
		}
	}
	o.Finish = "invalid"
	if validObject(o, b) {
		t.Fatal("invalid finish")
	}
}
