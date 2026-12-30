package main

import (
	"strings"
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

func TestNormalizeServerInputRoomAndCloud(t *testing.T) {
	name, room, cloud, message := normalizeServerInput(" 数据库 01 ", " gov_cloud ", " h3c ")
	if message != "" || name != "数据库 01" || room != roomGovCloud || cloud != cloudH3C {
		t.Fatalf("valid input = %q, %q, %q, %q", name, room, cloud, message)
	}
	if _, _, _, message := normalizeServerInput("   ", roomOther, ""); message == "" {
		t.Fatal("expected blank name to be rejected")
	}
	if _, _, _, message := normalizeServerInput("x", "", ""); message == "" {
		t.Fatal("expected missing room to be rejected")
	}
	if _, _, _, message := normalizeServerInput("x", roomGovCloud, ""); message == "" {
		t.Fatal("expected missing cloud under gov_cloud to be rejected")
	}
	if _, _, cloud, message := normalizeServerInput("x", roomOther, cloudH3C); message != "" || cloud != "" {
		t.Fatalf("other room should clear cloud, got %q, %q", cloud, message)
	}
}

func TestNewServerCode(t *testing.T) {
	code, err := newServerCode()
	if err != nil {
		t.Fatalf("newServerCode: %v", err)
	}
	if len(code) != len("SRV-")+12 || !strings.HasPrefix(code, "SRV-") {
		t.Fatalf("unexpected code format: %q", code)
	}
	for _, c := range code[len("SRV-"):] {
		if !(c >= '0' && c <= '9') && !(c >= 'A' && c <= 'F') {
			t.Fatalf("unexpected character %q in code %q", c, code)
		}
	}
}

func TestNormalizeInternalIP(t *testing.T) {
	if ip, message := normalizeInternalIP(" 172.54.165.130 "); message != "" || ip != "172.54.165.130" {
		t.Fatalf("normalizeInternalIP = %q, %q", ip, message)
	}
	if ip, message := normalizeInternalIP(""); message != "" || ip != "" {
		t.Fatalf("empty internal IP = %q, %q", ip, message)
	}
	if _, message := normalizeInternalIP("not-an-ip"); message == "" {
		t.Fatal("expected invalid internal IP to be rejected")
	}
}
