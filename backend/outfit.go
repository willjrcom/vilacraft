package main

import (
	"encoding/json"
	"net/http"
)

type outfit struct {
	Sex        string `json:"sex,omitempty"`
	Shirt      string `json:"shirt"`
	Pants      string `json:"pants"`
	Shoes      string `json:"shoes,omitempty"`
	Hair       string `json:"hair"`
	Hat        string `json:"hat"`
	Glasses    string `json:"glasses"`
	Earrings   string `json:"earrings,omitempty"`
	ShoesColor *int `json:"shoesColor,omitempty"`
	GlassesColor *int `json:"glassesColor,omitempty"`
	EarringsColor *int `json:"earringsColor,omitempty"`
	PantsColor int    `json:"pantsColor"`
	HairColor  int    `json:"hairColor"`
	HatColor   int    `json:"hatColor"`
}

func validOutfit(o outfit) bool {
	within := func(s string, options ...string) bool {
		for _, v := range options {
			if s == v {
				return true
			}
		}
		return false
	}
	color := func(n int) bool { return n >= 0 && n <= 0xffffff }
	optionalColor := func(n *int) bool { return n == nil || color(*n) }
	return within(o.Sex, "", "male", "female") && within(o.Shirt, "tee", "hoodie", "jacket", "tank", "blouse", "formal", "punk", "work") && within(o.Pants, "jeans", "shorts", "jogger", "formal", "punk", "work") && within(o.Shoes, "", "casual", "formal", "boots", "summer", "flipflops", "sandals") && within(o.Hair, "short", "long", "curly", "ponytail", "styled", "punk", "bald") && within(o.Hat, "none", "cap", "beanie") && within(o.Glasses, "none", "round", "square", "sunglasses", "aviator", "clear") && within(o.Earrings, "", "none", "stud", "hoop", "drop") && optionalColor(o.ShoesColor) && optionalColor(o.GlassesColor) && optionalColor(o.EarringsColor) && color(o.PantsColor) && color(o.HairColor) && color(o.HatColor)
}
func (a *app) saveOutfit(w http.ResponseWriter, r *http.Request, p player) {
	var in struct {
		Outfit outfit
		Color  int
	}
	if !read(w, r, &in) {
		return
	}
	if !validOutfit(in.Outfit) || in.Color < 0 || in.Color > 0xffffff {
		fail(w, 400, "Escolha roupas e cores válidas.")
		return
	}
	raw, err := json.Marshal(in.Outfit)
	if err != nil {
		fail(w, 400, "Roupa inválida.")
		return
	}
	if _, err = a.db.Exec(r.Context(), `UPDATE players SET outfit=($1::jsonb - 'sex') || CASE WHEN outfit ? 'sex' THEN jsonb_build_object('sex',outfit->'sex') ELSE '{}'::jsonb END,color=$2,character_ready=true WHERE id=$3`, string(raw), in.Color, p.ID); err != nil {
		fail(w, 503, "Não foi possível salvar a roupa.")
		return
	}
	a.hub.broadcast(p.Condo, map[string]any{"type": "world"}, "")
	reply(w, 200, map[string]bool{"ok": true})
}
