package main

import "math"

// Same public-road rectangles and footprint sizes as frontend/village-layout.js.
func validVehiclePose(s pose) bool {
	if s.Vehicle == "" {
		return true
	}
	if math.Abs(s.Y) > .15 || !validPose(s) {
		return false
	}
	var w, d float64
	switch s.Vehicle {
	case "car":
		w, d = 1.65, 3.5
	case "bike":
		w, d = .65, 1.85
	default:
		return false
	}
	road := func(x, z float64) bool {
		if x >= -62.06 && x <= 186.06 && ((z >= -26.7165 && z <= -18.7165) || (z >= 18.683 && z <= 26.683) || (z >= 56.683 && z <= 64.683)) {
			return true
		}
		if ((x >= -62.06 && x <= -54.06) || (x >= 178.06 && x <= 186.06)) && ((z >= -18.7165 && z <= 18.683) || (z >= 26.683 && z <= 56.683)) {
			return true
		}
		if ((x >= 34.06 && x <= 42.06) || (x >= 126.06 && x <= 134.06)) && z >= -54.7165 && z <= 92.683 { return true }
		return x >= 186.06 && x <= 188.06 && z >= 18.683 && z <= 26.683
	}
	c, sn := math.Cos(s.Yaw), math.Sin(s.Yaw)
	for _, a := range []float64{-.5, 0, .5} {
		for _, b := range []float64{-.5, 0, .5} {
			u, v := a*w, b*d
			if !road(s.X+u*c+v*sn, s.Z-u*sn+v*c) {
				return false
			}
		}
	}
	return true
}
