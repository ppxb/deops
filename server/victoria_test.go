package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestQueryVMRangeAlignsSeries(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/v1/query_range" {
			t.Errorf("unexpected path %q", r.URL.Path)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"status":"success","data":{"resultType":"matrix","result":[{"metric":{"server_id":"6"},"values":[[1798602000,"1.5"],[1798602015,"2.5"]]}]}}`))
	}))
	defer server.Close()

	application := &app{vmURL: server.URL, http: server.Client()}
	start := time.Unix(1798602000, 0)
	end := start.Add(15 * time.Second)
	series, err := application.queryVMRange(context.Background(), "up", start, end, 15*time.Second)
	if err != nil {
		t.Fatalf("queryVMRange: %v", err)
	}
	timestamps := buildTimestamps(start, end, 15*time.Second)
	aligned := alignedSeriesByLabel(timestamps, series, "server_id")
	values := aligned["6"]
	if len(values) != 2 || values[0] == nil || values[1] == nil {
		t.Fatalf("aligned values = %v", values)
	}
	if *values[0] != 1.5 || *values[1] != 2.5 {
		t.Fatalf("aligned values = %v, %v", *values[0], *values[1])
	}
}

func TestQueryVMRangeReportsHTTPError(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "unavailable", http.StatusServiceUnavailable)
	}))
	defer server.Close()

	application := &app{vmURL: server.URL, http: server.Client()}
	_, err := application.queryVMRange(context.Background(), "up", time.Now().Add(-time.Minute), time.Now(), 15*time.Second)
	if err == nil {
		t.Fatal("expected an error for a non-200 response")
	}
}
