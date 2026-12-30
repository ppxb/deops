package main

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	ent "deops/server/ent"
	entreg "deops/server/ent/registrationtoken"
	entserver "deops/server/ent/server"
	"github.com/gin-gonic/gin"
)

func isReservedLabel(name string) bool {
	return name == "server_id" || name == "revision"
}

func escapeLabelValue(value string) string {
	value = strings.ReplaceAll(value, `\`, `\\`)
	value = strings.ReplaceAll(value, `"`, `\"`)
	return strings.ReplaceAll(value, "\n", `\n`)
}

func isMetricChar(c byte) bool {
	if c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c == '_' || c == ':' {
		return true
	}
	return false
}

func splitLabels(raw string) []string {
	var parts []string
	start := 0
	inQuote := false
	escaped := false
	for index := 0; index < len(raw); index++ {
		c := raw[index]
		if escaped {
			escaped = false
			continue
		}
		if inQuote && c == '\\' {
			escaped = true
			continue
		}
		if c == '"' {
			inQuote = !inQuote
			continue
		}
		if c == ',' && !inQuote {
			parts = append(parts, strings.TrimSpace(raw[start:index]))
			start = index + 1
		}
	}
	if last := strings.TrimSpace(raw[start:]); last != "" {
		parts = append(parts, last)
	}
	return parts
}

func injectLine(line string, labels []label) (string, error) {
	if line == "" {
		return line, nil
	}
	index := 0
	for index < len(line) && (isMetricChar(line[index]) || line[index] >= '0' && line[index] <= '9') {
		index++
	}
	if index == 0 {
		return "", errors.New("invalid metric line")
	}
	name := line[:index]
	existing := ""
	rest := line[index:]
	if strings.HasPrefix(rest, "{") {
		end := -1
		inQuote := false
		escaped := false
		for pos := 1; pos < len(rest); pos++ {
			c := rest[pos]
			if escaped {
				escaped = false
				continue
			}
			if inQuote && c == '\\' {
				escaped = true
				continue
			}
			if c == '"' {
				inQuote = !inQuote
				continue
			}
			if c == '}' && !inQuote {
				end = pos
				break
			}
		}
		if end < 0 {
			return "", errors.New("unterminated labels")
		}
		existing = rest[1:end]
		rest = rest[end+1:]
	}
	if rest == "" || !strings.HasPrefix(rest, " ") && !strings.HasPrefix(rest, "\t") {
		return "", errors.New("missing metric value")
	}
	kept := make([]string, 0, len(labels)+4)
	for _, part := range splitLabels(existing) {
		equals := strings.Index(part, "=")
		if equals <= 0 {
			return "", errors.New("invalid label")
		}
		if !isReservedLabel(strings.TrimSpace(part[:equals])) {
			kept = append(kept, strings.TrimSpace(part))
		}
	}
	for _, item := range labels {
		kept = append(kept, fmt.Sprintf(`%s="%s"`, item.name, escapeLabelValue(item.value)))
	}
	return fmt.Sprintf("%s{%s}%s", name, strings.Join(kept, ","), rest), nil
}

func injectLabels(body []byte, labels []label) ([]byte, error) {
	var out bytes.Buffer
	for _, raw := range strings.Split(string(body), "\n") {
		line := strings.TrimRight(raw, "\r")
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || strings.HasPrefix(trimmed, "#") {
			out.WriteString(trimmed)
			out.WriteByte('\n')
			continue
		}
		converted, err := injectLine(trimmed, labels)
		if err != nil {
			return nil, err
		}
		out.WriteString(converted)
		out.WriteByte('\n')
	}
	return out.Bytes(), nil
}

func (a *app) handleRegister(c *gin.Context) {
	var request struct {
		Token string `json:"token"`
		IP    string `json:"ip"`
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 1<<20)
	if err := c.ShouldBindJSON(&request); err != nil {
		abortError(c, http.StatusBadRequest, "invalid request body")
		return
	}
	request.Token = strings.TrimSpace(request.Token)
	if request.Token == "" {
		abortError(c, http.StatusBadRequest, "token is required")
		return
	}
	ip, message := normalizeInternalIP(request.IP)
	if message != "" {
		abortError(c, http.StatusBadRequest, "invalid internal ip")
		return
	}
	ctx := c.Request.Context()
	tx, err := a.client.Tx(ctx)
	if err != nil {
		abortError(c, http.StatusInternalServerError, "failed to start transaction")
		return
	}
	defer func() { _ = tx.Rollback() }()
	tokenEntity, err := tx.RegistrationToken.Query().
		Where(
			entreg.TokenHashEQ(hashToken(request.Token)),
			entreg.UsedAtIsNil(),
			entreg.ExpiresAtGT(time.Now()),
		).
		Only(ctx)
	if err != nil {
		if ent.IsNotFound(err) {
			abortError(c, http.StatusUnauthorized, "invalid or expired registration token")
			return
		}
		abortError(c, http.StatusInternalServerError, "failed to validate token")
		return
	}
	serverEntity, err := tx.Server.Get(ctx, tokenEntity.ServerID)
	if err != nil {
		if ent.IsNotFound(err) {
			abortError(c, http.StatusUnauthorized, "invalid or expired registration token")
			return
		}
		abortError(c, http.StatusInternalServerError, "failed to load server")
		return
	}
	ingestToken, err := randomToken()
	if err != nil {
		abortError(c, http.StatusInternalServerError, "failed to create ingest token")
		return
	}
	// Consume the token conditionally first so two concurrent registrations cannot both pass.
	affected, err := tx.RegistrationToken.Update().
		Where(entreg.ID(tokenEntity.ID), entreg.UsedAtIsNil()).
		SetUsedAt(time.Now()).
		Save(ctx)
	if err != nil {
		abortError(c, http.StatusInternalServerError, "failed to consume token")
		return
	}
	if affected == 0 {
		abortError(c, http.StatusUnauthorized, "invalid or expired registration token")
		return
	}
	serverUpdate := tx.Server.UpdateOneID(serverEntity.ID).
		SetIngestTokenHash(hashToken(ingestToken)).
		SetRegisteredAt(time.Now()).
		ClearLastSeenAt()
	if ip != "" {
		serverUpdate = serverUpdate.SetInternalIP(ip)
	}
	if _, err := serverUpdate.Save(ctx); err != nil {
		abortError(c, http.StatusInternalServerError, "failed to register server")
		return
	}
	if err := tx.Commit(); err != nil {
		abortError(c, http.StatusInternalServerError, "failed to commit registration")
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"server_id":               serverEntity.ID,
		"revision":                serverEntity.Revision,
		"ingest_token":            ingestToken,
		"ingest_url":              strings.TrimRight(a.publicURL, "/") + "/api/agent/ingest",
		"scrape_interval_seconds": 15,
	})
}

func (a *app) handleIngest(c *gin.Context) {
	authorization := c.GetHeader("Authorization")
	const prefix = "Bearer "
	if !strings.HasPrefix(authorization, prefix) {
		abortError(c, http.StatusUnauthorized, "unauthorized")
		return
	}
	ingestToken := strings.TrimSpace(authorization[len(prefix):])
	if ingestToken == "" {
		abortError(c, http.StatusUnauthorized, "unauthorized")
		return
	}
	ctx := c.Request.Context()
	serverEntity, err := a.client.Server.Query().
		Where(entserver.IngestTokenHashEQ(hashToken(ingestToken))).
		Only(ctx)
	if err != nil {
		abortError(c, http.StatusUnauthorized, "unauthorized")
		return
	}
	body, err := io.ReadAll(io.LimitReader(c.Request.Body, 8<<20))
	if err != nil {
		abortError(c, http.StatusBadRequest, "failed to read body")
		return
	}
	rewritten, err := injectLabels(body, []label{
		{name: "server_id", value: strconv.Itoa(serverEntity.ID)},
		{name: "revision", value: strconv.Itoa(serverEntity.Revision)},
	})
	if err != nil {
		abortError(c, http.StatusBadRequest, "invalid metrics payload")
		return
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, strings.TrimRight(a.vmURL, "/")+"/api/v1/import/prometheus", bytes.NewReader(rewritten))
	if err != nil {
		abortError(c, http.StatusBadGateway, "metrics backend unavailable")
		return
	}
	request.Header.Set("Content-Type", "text/plain")
	response, err := a.http.Do(request)
	if err != nil {
		abortError(c, http.StatusBadGateway, "metrics backend unavailable")
		return
	}
	defer response.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(response.Body, 64<<10))
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		abortError(c, http.StatusBadGateway, fmt.Sprintf("metrics backend status %d", response.StatusCode))
		return
	}
	_, _ = a.client.Server.UpdateOneID(serverEntity.ID).SetLastSeenAt(time.Now()).Save(ctx)
	c.Status(http.StatusNoContent)
}
