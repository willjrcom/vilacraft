package main

import "math"

// Vehicle geometry and world boundaries match frontend/vehicles.js.
func vehicleDimensions(kind string) (float64, float64) {
	switch kind {
	case "car":
		return 1.65, 3.5
	case "bike":
		return .65, 1.85
	}
	return 0, 0
}

func validVehiclePose(s pose) bool {
	if s.Vehicle == "" {
		return true
	}
	w, d := vehicleDimensions(s.Vehicle)
	if w == 0 || s.Y < -.025 || s.Y > .32 || !validPose(s) {
		return false
	}
	c, sn := math.Cos(s.Yaw), math.Sin(s.Yaw)
	for _, a := range []float64{-.5, .5} {
		for _, b := range []float64{-.5, .5} {
			u, v := a*w, b*d
			x, z := s.X+u*c+v*sn, s.Z-u*sn+v*c
			if x < -64.06 || x > 188.06 || z < -54.7165 || z > 92.683 {
				return false
			}
		}
	}
	return true
}

// A vehicle cannot cross into a plot whose visitors are disabled, even if
// its center is still outside the lot.
func vehicleTouchesRestricted(s pose, boxes []box) bool {
	w, d := vehicleDimensions(s.Vehicle)
	if w == 0 {
		return false
	}
	c, sn := math.Cos(s.Yaw), math.Sin(s.Yaw)
	for _, b := range boxes {
		dx, dz := (b.L+b.R)/2-s.X, (b.T+b.B)/2-s.Z
		bw, bd := (b.R-b.L)/2, (b.B-b.T)/2
		if math.Abs(dx) >= bw+math.Abs(c)*w/2+math.Abs(sn)*d/2-.012 || math.Abs(dz) >= bd+math.Abs(sn)*w/2+math.Abs(c)*d/2-.012 {
			continue
		}
		if math.Abs(dx*c-dz*sn) >= w/2+bw*math.Abs(c)+bd*math.Abs(sn)-.012 || math.Abs(dx*sn+dz*c) >= d/2+bw*math.Abs(sn)+bd*math.Abs(c)-.012 {
			continue
		}
		return true
	}
	return false
}
