package main

import (
	"context"
	"errors"
	"math"
	"time"

	"github.com/jackc/pgx/v5"
)

const reconnectGrace = 5 * time.Minute

// Return a server-relative TTL; never trust a browser clock for the expiry.
func resumeRemaining(at, now time.Time) int64 {
	if at.IsZero() {
		return 0
	}
	age := now.Sub(at)
	if age < 0 {
		age = 0
	}
	if age >= reconnectGrace {
		return 0
	}
	return (reconnectGrace - age).Milliseconds()
}

type savedPosition struct {
	X           float64 `json:"x"`
	Y           float64 `json:"y"`
	Z           float64 `json:"z"`
	Yaw         float64 `json:"yaw"`
	RemainingMS int64 `json:"remainingMs"`
}

func validPose(s pose) bool {
	for _, v := range []float64{s.X, s.Y, s.Z, s.Yaw} {
		if math.IsNaN(v) || math.IsInf(v, 0) {
			return false
		}
	}
	return s.X >= -66.06 && s.X <= 190.06 && s.Z >= -56.7165 && s.Z <= 94.683 && s.Y >= -5 && s.Y <= 20 && math.Abs(s.Yaw) <= 10000
}
func (a *app) loadPosition(ctx context.Context, p player) (*savedPosition, error) {
	var s savedPosition
	var at time.Time
	err := a.db.QueryRow(ctx, `SELECT x,y,z,yaw,updated_at FROM player_positions WHERE player_id=$1 AND condo_id=$2`, p.ID, p.Condo).Scan(&s.X, &s.Y, &s.Z, &s.Yaw, &at)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	s.RemainingMS = resumeRemaining(at, time.Now())
	return &s, nil
}
func (a *app) savePosition(p player, s pose, at time.Time) {
	if !validPose(s) || at.IsZero() {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	// A delayed disconnect from an earlier tab must not overwrite a newer pose.
	_, _ = a.db.Exec(ctx, `INSERT INTO player_positions(player_id,condo_id,x,y,z,yaw,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7)
 ON CONFLICT(player_id) DO UPDATE SET condo_id=EXCLUDED.condo_id,x=EXCLUDED.x,y=EXCLUDED.y,z=EXCLUDED.z,yaw=EXCLUDED.yaw,updated_at=EXCLUDED.updated_at WHERE player_positions.updated_at<EXCLUDED.updated_at`, p.ID, p.Condo, s.X, s.Y, s.Z, s.Yaw, at)
}
