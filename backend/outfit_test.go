package main

import "testing"

func TestOutfitValidation(t *testing.T) {
	o := outfit{Shirt: "hoodie", Pants: "shorts", Hair: "curly", Hat: "cap", Glasses: "square", PantsColor: 0x123456, HairColor: 0, HatColor: 0xffffff}
	if !validOutfit(o) {
		t.Fatal("valid appearance rejected")
	}
	o.Shirt = "formal"
	o.Pants = "punk"
	o.Shoes = "boots"
	o.Hair = "ponytail"
	o.Glasses = "aviator"
	if !validOutfit(o) {
		t.Fatal("new wardrobe choices rejected")
	}
	o.Shoes = "unsupported"
	if validOutfit(o) {
		t.Fatal("unknown shoes accepted")
	}
	o.Shoes = ""
	if !validOutfit(o) {
		t.Fatal("legacy appearance without shoes rejected")
	}
	o.Earrings = "hoop"
	o.Shoes = "sandals"
	black := 0
	o.GlassesColor = &black
	if !validOutfit(o) {
		t.Fatal("new accessories or black color rejected")
	}
	invalid := 0x1000000
	o.EarringsColor = &invalid
	if validOutfit(o) {
		t.Fatal("invalid accessory color accepted")
	}
	o.EarringsColor = nil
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
