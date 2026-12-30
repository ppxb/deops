package main

import (
	"encoding/json"
	"errors"
	"net"
	"net/url"
	"os"
	"strconv"
)

type config struct {
	Listen        string         `json:"listen"`
	TLSCert       string         `json:"tls_cert"`
	TLSKey        string         `json:"tls_key"`
	PublicURL     string         `json:"public_url"`
	VMURL         string         `json:"vm_url"`
	VMInsecureTLS bool           `json:"vm_insecure_skip_verify"`
	WebDir        string         `json:"web_dir"`
	Database      databaseConfig `json:"database"`
	JWTSecret     string         `json:"jwt_secret"`
	AdminUsername string         `json:"admin_username"`
	AdminPassword string         `json:"admin_password"`
}

type databaseConfig struct {
	Host     string `json:"host"`
	Port     int    `json:"port"`
	User     string `json:"user"`
	Password string `json:"password"`
	Database string `json:"database"`
	SSLMode  string `json:"sslmode"`
}

func (c databaseConfig) url() string {
	port := c.Port
	if port == 0 {
		port = 5432
	}
	sslMode := c.SSLMode
	if sslMode == "" {
		sslMode = "disable"
	}
	u := url.URL{
		Scheme:   "postgres",
		User:     url.UserPassword(c.User, c.Password),
		Host:     net.JoinHostPort(c.Host, strconv.Itoa(port)),
		Path:     "/" + c.Database,
		RawQuery: "sslmode=" + url.QueryEscape(sslMode),
	}
	return u.String()
}

func loadConfig(path string) (*config, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var cfg config
	if err := json.Unmarshal(data, &cfg); err != nil {
		return nil, err
	}
	if cfg.Listen == "" {
		cfg.Listen = "127.0.0.1:3000"
	}
	if cfg.PublicURL == "" {
		cfg.PublicURL = "http://127.0.0.1:3000"
	}
	if cfg.VMURL == "" {
		return nil, errors.New("vm_url is required")
	}
	if len(cfg.JWTSecret) < 32 {
		return nil, errors.New("jwt_secret must be at least 32 characters")
	}
	if cfg.Database.Host == "" {
		return nil, errors.New("database.host is required")
	}
	if cfg.Database.User == "" {
		return nil, errors.New("database.user is required")
	}
	if cfg.Database.Database == "" {
		cfg.Database.Database = "deops"
	}
	return &cfg, nil
}
