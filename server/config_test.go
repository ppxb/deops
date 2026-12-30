package main

import "testing"

func TestDatabaseConfigURLDefaults(t *testing.T) {
	got := databaseConfig{Host: "db", User: "deops", Password: "p", Database: "deops"}.url()
	want := "postgres://deops:p@db:5432/deops?sslmode=disable"
	if got != want {
		t.Fatalf("url() = %q, want %q", got, want)
	}
}
