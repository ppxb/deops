package main

import (
	"errors"
	"net"
	"net/url"
	"strconv"

	"github.com/spf13/viper"
)

type config struct {
	Listen        string         `mapstructure:"listen"`
	TLSCert       string         `mapstructure:"tls_cert"`
	TLSKey        string         `mapstructure:"tls_key"`
	PublicURL     string         `mapstructure:"public_url"`
	VMURL         string         `mapstructure:"vm_url"`
	VMInsecureTLS bool           `mapstructure:"vm_insecure_skip_verify"`
	WebDir        string         `mapstructure:"web_dir"`
	Database      databaseConfig `mapstructure:"database"`
	JWTSecret     string         `mapstructure:"jwt_secret"`
	AdminUsername string         `mapstructure:"admin_username"`
	AdminPassword string         `mapstructure:"admin_password"`
}

type databaseConfig struct {
	Host     string `mapstructure:"host"`
	Port     int    `mapstructure:"port"`
	User     string `mapstructure:"user"`
	Password string `mapstructure:"password"`
	Database string `mapstructure:"database"`
	SSLMode  string `mapstructure:"sslmode"`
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
	v := viper.New()
	v.SetConfigFile(path)
	v.SetConfigType("toml")
	if err := v.ReadInConfig(); err != nil {
		return nil, err
	}
	var cfg config
	if err := v.Unmarshal(&cfg); err != nil {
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
