package main

import (
 "testing"
 "time"
)

func TestResumeRemaining(t *testing.T) {
 now := time.Now()
 for _, tc := range []struct {
  name string
  at time.Time
  want int64
 }{
  {"missing", time.Time{}, 0},
  {"just disconnected", now, 300000},
  {"short interruption", now.Add(-30*time.Second), 270000},
  {"last millisecond", now.Add(-5*time.Minute+time.Millisecond), 1},
  {"expired", now.Add(-5*time.Minute), 0},
  {"long interruption", now.Add(-time.Hour), 0},
  {"future timestamp", now.Add(time.Hour), 300000},
 } {
  t.Run(tc.name, func(t *testing.T) {
   if got := resumeRemaining(tc.at, now); got != tc.want {
    t.Fatalf("remaining = %d, want %d", got, tc.want)
   }
  })
 }
}
