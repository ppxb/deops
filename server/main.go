package main

import (
	"context"
	"crypto/tls"
	"errors"
	"flag"
	"log"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	ent "deops/server/ent"
	"entgo.io/ent/dialect"
	entsql "entgo.io/ent/dialect/sql"
	_ "github.com/lib/pq"
)

type label struct {
	name  string
	value string
}

type app struct {
	client    *ent.Client
	jwtSecret []byte
	publicURL string
	vmURL     string
	webDir    string
	http      *http.Client
}

func main() {
	configPath := flag.String("config", "config.toml", "config file")
	flag.Parse()
	cfg, err := loadConfig(*configPath)
	if err != nil {
		log.Fatalf("load config: %v", err)
	}

	driver, err := entsql.Open(dialect.Postgres, cfg.Database.url())
	if err != nil {
		log.Fatalf("connect database: %v", err)
	}
	client := ent.NewClient(ent.Driver(driver))
	defer client.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := client.Schema.Create(ctx); err != nil {
		log.Fatalf("migrate schema: %v", err)
	}
	if err := ensureAdmin(ctx, client, strings.TrimSpace(cfg.AdminUsername), cfg.AdminPassword); err != nil {
		log.Fatalf("admin user: %v", err)
	}
	if err := ensureServerCodes(ctx, client); err != nil {
		log.Fatalf("server codes: %v", err)
	}

	vmClient := &http.Client{Timeout: 10 * time.Second}
	if cfg.VMInsecureTLS {
		transport := http.DefaultTransport.(*http.Transport).Clone()
		transport.TLSClientConfig = &tls.Config{InsecureSkipVerify: true}
		vmClient.Transport = transport
	}
	application := &app{
		client:    client,
		jwtSecret: []byte(cfg.JWTSecret),
		publicURL: strings.TrimRight(cfg.PublicURL, "/"),
		vmURL:     strings.TrimRight(cfg.VMURL, "/"),
		webDir:    cfg.WebDir,
		http:      vmClient,
	}

	server := &http.Server{
		Addr:              cfg.Listen,
		Handler:           application.routes(),
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	shutdownCtx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go func() {
		<-shutdownCtx.Done()
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := server.Shutdown(ctx); err != nil {
			slog.Error("server shutdown failed", "error", err)
		}
	}()

	if cfg.TLSCert != "" && cfg.TLSKey != "" {
		log.Printf("deops-center listening on https://%s", cfg.Listen)
		err = server.ListenAndServeTLS(cfg.TLSCert, cfg.TLSKey)
	} else {
		log.Printf("deops-center listening on http://%s", cfg.Listen)
		err = server.ListenAndServe()
	}
	if err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
}
