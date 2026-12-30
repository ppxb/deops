package main

import (
	"testing"
	"time"
)

func TestServerStatus(t *testing.T) {
	now := time.Now()
	recent := now.Add(-10 * time.Second)
	stale := now.Add(-time.Minute)
	old := now.Add(-2 * time.Minute)

	cases := []struct {
		name         string
		registeredAt *time.Time
		lastSeenAt   *time.Time
		want         string
	}{
		{"recent sample is online", &old, &recent, "online"},
		{"stale sample is failed", &old, &stale, "failed"},
		{"fresh registration waits for samples", &recent, nil, "waiting"},
		{"never registered waits", nil, nil, "waiting"},
		{"registration without samples times out", &old, nil, "failed"},
	}

	for _, tc := range cases {
		if got := serverStatus(tc.registeredAt, tc.lastSeenAt, now); got != tc.want {
			t.Errorf("%s: serverStatus = %q, want %q", tc.name, got, tc.want)
		}
	}
}

func TestNormalizeServerInput(t *testing.T) {
	name, location, message := normalizeServerInput("  数据库 01 ", " 东区机房 ")
	if message != "" || name != "数据库 01" || location != "东区机房" {
		t.Fatalf("normalizeServerInput = %q, %q, %q", name, location, message)
	}
	if _, _, message := normalizeServerInput("   ", ""); message == "" {
		t.Fatal("expected blank name to be rejected")
	}
}
