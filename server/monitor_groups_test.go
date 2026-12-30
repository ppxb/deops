package main

import (
	"strings"
	"testing"
)

func TestNormalizeGroupName(t *testing.T) {
	if name, message := normalizeGroupName("  核心业务  "); message != "" || name != "核心业务" {
		t.Fatalf("normalizeGroupName = %q, %q", name, message)
	}
	if _, message := normalizeGroupName("   "); message == "" {
		t.Fatal("expected a blank group name to be rejected")
	}
	if _, message := normalizeGroupName(strings.Repeat("a", 51)); message == "" {
		t.Fatal("expected an overly long group name to be rejected")
	}
}
