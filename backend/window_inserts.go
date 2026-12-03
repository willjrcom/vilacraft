package main

import (
	"math"
	"sort"
)

// Windows are saved independently of host walls. Keep their support and
// opening bounds authoritative, including during concurrent edits and imports.
const windowEpsilon = .004
const windowEdge = .075
const windowVertical = .12

func insertedWindow(kind string) bool {
	return kind == "windowinsert" || kind == "widewindowinsert"
}

func windowHost(kind string) bool {
	return kind == "wall" || kind == "shortwall" || kind == "brickwall"
}

func windowDimensions(o object) bool {
	width := .8
	if o.Type == "widewindowinsert" { width = 1.8 }
	return math.Abs(o.W-width) < windowEpsilon && math.Abs(o.H-1.10) < windowEpsilon
}

func windowParallel(a, b object) bool {
	normalX, normalZ := math.Round(math.Sin(a.Angle)), math.Round(math.Cos(a.Angle))
	return math.Abs(math.Sin(a.Angle-b.Angle)) < windowEpsilon &&
		math.Abs((a.X-b.X)*normalX+(a.Z-b.Z)*normalZ) < windowEpsilon &&
		math.Abs(a.D-b.D) < windowEpsilon
}

type windowInterval struct { lo, hi float64 }

func windowRange(o object, angle float64) windowInterval {
	center := o.X*math.Round(math.Cos(angle))-o.Z*math.Round(math.Sin(angle))
	return windowInterval{center-o.W/2, center+o.W/2}
}

func windowIntersects(a, b windowInterval) bool {
	return a.lo < b.hi-windowEpsilon && b.lo < a.hi-windowEpsilon
}

func windowHasSupport(placed object, walls []object) bool {
	wanted := windowRange(placed, placed.Angle)
	wanted.lo -= windowEdge
	wanted.hi += windowEdge
	spans := make([]windowInterval,0)
	for _, wall := range walls {
		if !windowParallel(placed, wall) || placed.Y < wall.Y+windowVertical-windowEpsilon ||
			placed.Y+placed.H > wall.Y+wall.H-windowVertical+windowEpsilon { continue }
		span := windowRange(wall, placed.Angle)
		if windowIntersects(span,wanted) { spans = append(spans,span) }
	}
	sort.Slice(spans,func(i,j int) bool { return spans[i].lo < spans[j].lo })
	end := wanted.lo
	for _, span := range spans {
		if span.lo > end+windowEpsilon { return false }
		end = math.Max(end,span.hi)
		if end >= wanted.hi-windowEpsilon { return true }
	}
	return false
}

func validWindowInserts(objects []object) bool {
	var walls, windows []object
	for _, o := range objects {
		if windowHost(o.Type) { walls = append(walls,o) }
		if insertedWindow(o.Type) { windows = append(windows,o) }
	}
	for i, w := range windows {
		if !windowDimensions(w) || !windowHasSupport(w,walls) { return false }
		for _, other := range windows[:i] {
			if windowParallel(w,other) && windowIntersects(windowRange(w,w.Angle),windowRange(other,w.Angle)) &&
				windowIntersects(windowInterval{w.Y,w.Y+w.H},windowInterval{other.Y,other.Y+other.H}) { return false }
		}
	}
	return true
}
