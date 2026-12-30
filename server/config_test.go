package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestDatabaseConfigURLDefaults(t *testing.T) {
	got := databaseConfig{Host: "db", User: "deops", Password: "p", Database: "deops"}.url()
	want := "postgres://deops:p@db:5432/deops?sslmode=disable"
	if got != want {
		t.Fatalf("url() = %q, want %q", got, want)
	}
}

func TestLoadConfigTOML(t *testing.T) {
	path := filepath.Join(t.TempDir(), "config.toml")
	content := `listen = "127.0.0.1:3100"
vm_url = "http://127.0.0.1:8428"
jwt_secret = "0123456789abcdef0123456789abcdef"
admin_username = "admin"

[database]
host = "127.0.0.1"
port = 5433
user = "deops"
password = "p"
`
	if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
		t.Fatalf("write config: %v", err)
	}
	cfg, err := loadConfig(path)
	if err != nil {
		t.Fatalf("loadConfig: %v", err)
	}
	if cfg.Listen != "127.0.0.1:3100" || cfg.VMURL != "http://127.0.0.1:8428" {
		t.Fatalf("unexpected top-level config: %+v", cfg)
	}
	if cfg.Database.Port != 5433 || cfg.Database.Database != "deops" {
		t.Fatalf("unexpected database config: %+v", cfg.Database)
	}
	if cfg.PublicURL != "http://127.0.0.1:3000" {
		t.Fatalf("public_url default = %q", cfg.PublicURL)
	}
}
