package main

import "testing"

func TestOutfitValidation(t *testing.T) {
	o := outfit{Shirt: "hoodie", Pants: "shorts", Hair: "curly", Hat: "cap", Glasses: "square", PantsColor: 0x123456, HairColor: 0, HatColor: 0xffffff}
	if !validOutfit(o) {
		t.Fatal("valid appearance rejected")
	}
	o.Hat = "unsupported"
	if validOutfit(o) {
		t.Fatal("unknown hat accepted")
	}
	o.Hat = "cap"
	o.HatColor = 0x1000000
	if validOutfit(o) {
		t.Fatal("invalid color accepted")
	}
}
