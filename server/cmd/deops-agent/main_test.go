package main

import (
	"bytes"
	"testing"
)

func TestEscapeLabelValue(t *testing.T) {
	got := escapeLabelValue("a\\b\"c\nd")
	want := `a\\b\"c\nd`
	if got != want {
		t.Fatalf("escapeLabelValue = %q, want %q", got, want)
	}
}

func TestWriteMetric(t *testing.T) {
	var buf bytes.Buffer
	writeMetric(&buf, "node_test", []metricLabel{{name: "path", value: `/data "x"`}, {name: "mount", value: `a\b`}}, "12")
	want := "node_test{path=\"/data \\\"x\\\"\",mount=\"a\\\\b\"} 12\n"
	if buf.String() != want {
		t.Fatalf("writeMetric = %q, want %q", buf.String(), want)
	}
}
