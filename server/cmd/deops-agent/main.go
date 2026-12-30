package main

import (
	"bytes"
	"context"
	"crypto/tls"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"
)

const defaultStatePath = "/var/lib/deops-agent/state.json"

type agentState struct {
	ServerID              int    `json:"server_id"`
	Revision              int    `json:"revision"`
	IngestToken           string `json:"ingest_token"`
	IngestURL             string `json:"ingest_url"`
	ScrapeIntervalSeconds int    `json:"scrape_interval_seconds"`
}

type registerResponse struct {
	ServerID              int    `json:"server_id"`
	Revision              int    `json:"revision"`
	IngestToken           string `json:"ingest_token"`
	IngestURL             string `json:"ingest_url"`
	ScrapeIntervalSeconds int    `json:"scrape_interval_seconds"`
}

func loadState(path string) (*agentState, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, err
	}
	var state agentState
	if err := json.Unmarshal(data, &state); err != nil {
		return nil, err
	}
	if state.IngestToken == "" || state.IngestURL == "" {
		return nil, fmt.Errorf("state file %s is missing ingest credentials", path)
	}
	return &state, nil
}

func saveState(path string, state *agentState) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return err
	}
	data, err := json.MarshalIndent(state, "", "  ")
	if err != nil {
		return err
	}
	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, data, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, path)
}

func newHTTPClient(insecure bool) *http.Client {
	transport := http.DefaultTransport.(*http.Transport).Clone()
	if insecure {
		transport.TLSClientConfig = &tls.Config{InsecureSkipVerify: true}
	}
	return &http.Client{Timeout: 15 * time.Second, Transport: transport}
}

func register(ctx context.Context, client *http.Client, centerURL, token string) (*agentState, error) {
	if centerURL == "" || token == "" {
		return nil, fmt.Errorf("center URL and registration token are required for the first registration")
	}
	body, err := json.Marshal(map[string]string{"token": token, "ip": detectInternalIP()})
	if err != nil {
		return nil, err
	}
	request, err := http.NewRequestWithContext(
		ctx,
		http.MethodPost,
		strings.TrimRight(centerURL, "/")+"/api/agent/register",
		bytes.NewReader(body),
	)
	if err != nil {
		return nil, err
	}
	request.Header.Set("Content-Type", "application/json")
	response, err := client.Do(request)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		payload, _ := io.ReadAll(io.LimitReader(response.Body, 512))
		return nil, fmt.Errorf("register failed: status %d: %s", response.StatusCode, strings.TrimSpace(string(payload)))
	}
	var result registerResponse
	if err := json.NewDecoder(response.Body).Decode(&result); err != nil {
		return nil, err
	}
	if result.IngestToken == "" || result.IngestURL == "" {
		return nil, fmt.Errorf("register response is missing ingest credentials")
	}
	return &agentState{
		ServerID:              result.ServerID,
		Revision:              result.Revision,
		IngestToken:           result.IngestToken,
		IngestURL:             result.IngestURL,
		ScrapeIntervalSeconds: result.ScrapeIntervalSeconds,
	}, nil
}

func sendMetrics(ctx context.Context, client *http.Client, state *agentState, payload []byte) error {
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, state.IngestURL, bytes.NewReader(payload))
	if err != nil {
		return err
	}
	request.Header.Set("Authorization", "Bearer "+state.IngestToken)
	request.Header.Set("Content-Type", "text/plain")
	response, err := client.Do(request)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(response.Body, 4096))
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return fmt.Errorf("ingest failed: status %d", response.StatusCode)
	}
	return nil
}

func main() {
	centerURL := flag.String("center", os.Getenv("DEOPS_CENTER"), "deops center URL, for example http://127.0.0.1:3000")
	token := flag.String("token", os.Getenv("DEOPS_TOKEN"), "one-time registration token (only needed before the first registration)")
	statePath := flag.String("state", defaultStatePath, "state file path")
	intervalOverride := flag.Duration("interval", 0, "collection interval (defaults to the value returned by the server)")
	insecure := flag.Bool("insecure", false, "skip TLS certificate verification")
	flag.Parse()

	client := newHTTPClient(*insecure)
	state, err := loadState(*statePath)
	if err != nil {
		slog.Error("load state failed", "error", err)
		os.Exit(1)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	if state == nil {
		state, err = register(ctx, client, *centerURL, *token)
		if err != nil {
			slog.Error("register failed", "error", err)
			os.Exit(1)
		}
		if err := saveState(*statePath, state); err != nil {
			slog.Error("save state failed", "error", err)
			os.Exit(1)
		}
		slog.Info("agent registered", "server_id", state.ServerID, "revision", state.Revision)
	} else {
		slog.Info("agent state loaded", "server_id", state.ServerID, "revision", state.Revision)
	}

	interval := time.Duration(state.ScrapeIntervalSeconds) * time.Second
	if interval <= 0 {
		interval = 15 * time.Second
	}
	if *intervalOverride > 0 {
		interval = *intervalOverride
	}
	slog.Info("agent started", "interval", interval.String())

	collectAndSend := func() {
		payload, err := collectMetrics()
		if err != nil {
			slog.Error("collect metrics failed", "error", err)
			return
		}
		requestCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
		defer cancel()
		if err := sendMetrics(requestCtx, client, state, payload); err != nil {
			slog.Error("send metrics failed", "error", err)
			return
		}
		slog.Info("metrics sent", "bytes", len(payload))
	}

	collectAndSend()
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			collectAndSend()
		}
	}
}
