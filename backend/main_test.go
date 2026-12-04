package main

import (
	"net/http/httptest"
	"testing"
)

func TestLots(t *testing.T) {
	for _, id := range []string{"N1", "N3", "N10", "S1", "S10", "A1", "A10", "B1", "B10"} {
		b, ok := lotBounds(id)
		if !ok || b.R <= b.L || b.B <= b.T {
			t.Fatalf("invalid lot %s: %+v", id, b)
		}
		o := object{ID: "chair-1", Type: "chair", X: (b.L + b.R) / 2, Z: (b.T + b.B) / 2, W: .5, D: .5, H: .9, Color: 123}
		if !validObject(o, b) {
			t.Fatalf("center placement rejected: %s", id)
		}
		o.X = b.R - .1
		if validObject(o, b) {
			t.Fatalf("boundary crossing accepted: %s", id)
		}
		o.X = (b.L + b.R) / 2
		o.Type = "unknown"
		if validObject(o, b) {
			t.Fatalf("unknown item accepted")
		}
	}
	for _, id := range []string{"N0", "S11", "N01", "X3", "N-1", "N3blah", ""} {
		if _, ok := lotBounds(id); ok {
			t.Fatalf("unexpected valid lot %s", id)
		}
	}
}
func TestOrigin(t *testing.T) {
	r := httptest.NewRequest("POST", "https://villa.example/api/lots/N3", nil)
	r.Header.Set("Origin", "https://malicious.example")
	if sameOrigin(r) {
		t.Fatal("cross-site accepted")
	}
	r.Header.Set("Origin", "https://villa.example")
	if !sameOrigin(r) {
		t.Fatal("same origin rejected")
	}
}
func TestUsername(t *testing.T) {
	for _, s := range []string{"will", "player_12", "abc"} {
		if !userPattern.MatchString(s) {
			t.Fatal(s)
		}
	}
	for _, s := range []string{"ab", "a b", "<script>", "a@example.com"} {
		if userPattern.MatchString(s) {
			t.Fatal(s)
		}
	}
}

func TestDisplayName(t *testing.T) {
	for _, s := range []string{"Will", "João da Vila", "Ana_2", "Maria-Luiza"} {
		if !displayNamePattern.MatchString(s) {
			t.Fatalf("valid display name rejected: %q", s)
		}
	}
	for _, s := range []string{"x", "<script>", "a@example.com", "a\nb", "1234567890123456789012345"} {
		if displayNamePattern.MatchString(s) {
			t.Fatalf("invalid display name accepted: %q", s)
		}
	}
}

func TestStairsCatalog(t *testing.T) {
	b, ok := lotBounds("N4")
	if !ok {
		t.Fatal("missing test lot")
	}
	for _, kind := range []string{"buildstairs", "stairsconcrete", "stairsmetal", "stairsglass", "stairsl"} {
		o := object{ID: "stairs", Type: kind, X: (b.L + b.R) / 2, Z: (b.T + b.B) / 2, W: 1, D: 4, H: 2.865, Color: 123}
		if !validObject(o, b) {
			t.Fatalf("stairs rejected: %s", kind)
		}
	}
}

func TestGuardrailDepth(t *testing.T) {
	b, ok := lotBounds("N4")
	if !ok {
		t.Fatal("missing test lot")
	}
	for _, tc := range []struct {
		kind  string
		depth float64
	}{{"glassrail", .09}, {"metalrail", .10}} {
		o := object{ID: "rail", Type: tc.kind, X: (b.L + b.R) / 2, Z: (b.T + b.B) / 2, W: 1, D: tc.depth, H: 1.05, Y: 2.65}
		if !validObject(o, b) {
			t.Fatalf("catalog guardrail rejected: %s", tc.kind)
		}
		o.D -= .01
		if validObject(o, b) {
			t.Fatalf("undersized guardrail accepted: %s", tc.kind)
		}
		o.Type, o.D = "wall", tc.depth
		if validObject(o, b) {
			t.Fatal("ordinary wall accepted guardrail depth")
		}
	}
}
