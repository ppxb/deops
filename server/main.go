package main

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"crypto/tls"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	ent "deops/server/ent"
	entreg "deops/server/ent/registrationtoken"
	entserver "deops/server/ent/server"
	entuser "deops/server/ent/user"
	"entgo.io/ent/dialect"
	entsql "entgo.io/ent/dialect/sql"
	"github.com/gin-gonic/gin"
	_ "github.com/lib/pq"
)

const (
	registrationTokenTTL = 30 * time.Minute
	adminTokenTTL        = 24 * time.Hour
	onlineWindow         = 45 * time.Second
	waitingWindow        = 90 * time.Second
	pbkdf2Iterations     = 120000
	contextUserKey       = "deops_user"
)

type label struct {
	name  string
	value string
}

type jwtClaims struct {
	Sub      int64  `json:"sub"`
	Username string `json:"username"`
	Iat      int64  `json:"iat"`
	Exp      int64  `json:"exp"`
}

type authUser struct {
	ID       int64
	Username string
}

type serverRow struct {
	ID           int        `json:"id"`
	Name         string     `json:"name"`
	Location     string     `json:"location"`
	Status       string     `json:"status"`
	Revision     int        `json:"revision"`
	RegisteredAt *time.Time `json:"registered_at"`
	LastSeenAt   *time.Time `json:"last_seen_at"`
	CreatedAt    time.Time  `json:"created_at"`
}

type app struct {
	client    *ent.Client
	jwtSecret []byte
	publicURL string
	vmURL     string
	webDir    string
	http      *http.Client
}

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

func randomToken() (string, error) {
	buffer := make([]byte, 32)
	if _, err := rand.Read(buffer); err != nil {
		return "", err
	}
	return hex.EncodeToString(buffer), nil
}

func hashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func hashPassword(password string) (string, error) {
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	derived, err := pbkdf2.Key(sha256.New, password, salt, pbkdf2Iterations, 32)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("pbkdf2-sha256$%d$%s$%s", pbkdf2Iterations, hex.EncodeToString(salt), hex.EncodeToString(derived)), nil
}

func verifyPassword(encoded, password string) bool {
	parts := strings.Split(encoded, "$")
	if len(parts) != 4 || parts[0] != "pbkdf2-sha256" {
		return false
	}
	iterations, err := strconv.Atoi(parts[1])
	if err != nil || iterations <= 0 {
		return false
	}
	salt, err := hex.DecodeString(parts[2])
	if err != nil {
		return false
	}
	expected, err := hex.DecodeString(parts[3])
	if err != nil {
		return false
	}
	derived, err := pbkdf2.Key(sha256.New, password, salt, iterations, len(expected))
	if err != nil {
		return false
	}
	return subtle.ConstantTimeCompare(derived, expected) == 1
}

var jwtHeader = base64.RawURLEncoding.EncodeToString([]byte(`{"alg":"HS256","typ":"JWT"}`))

func signJWT(secret []byte, user authUser) (string, time.Time, error) {
	now := time.Now()
	expiresAt := now.Add(adminTokenTTL)
	payload, err := json.Marshal(jwtClaims{
		Sub:      user.ID,
		Username: user.Username,
		Iat:      now.Unix(),
		Exp:      expiresAt.Unix(),
	})
	if err != nil {
		return "", time.Time{}, err
	}
	signingInput := jwtHeader + "." + base64.RawURLEncoding.EncodeToString(payload)
	mac := hmac.New(sha256.New, secret)
	_, _ = mac.Write([]byte(signingInput))
	signature := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return signingInput + "." + signature, expiresAt, nil
}

func verifyJWT(secret []byte, token string) (authUser, error) {
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return authUser{}, errors.New("invalid token")
	}
	signingInput := parts[0] + "." + parts[1]
	mac := hmac.New(sha256.New, secret)
	_, _ = mac.Write([]byte(signingInput))
	expected := mac.Sum(nil)
	signature, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil || !hmac.Equal(signature, expected) {
		return authUser{}, errors.New("invalid signature")
	}
	payload, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return authUser{}, errors.New("invalid payload")
	}
	var claims jwtClaims
	if err := json.Unmarshal(payload, &claims); err != nil {
		return authUser{}, errors.New("invalid claims")
	}
	if time.Now().Unix() >= claims.Exp {
		return authUser{}, errors.New("token expired")
	}
	return authUser{ID: claims.Sub, Username: claims.Username}, nil
}

func abortError(c *gin.Context, status int, message string) {
	c.AbortWithStatusJSON(status, gin.H{"error": message})
}

func (a *app) jwtMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		authorization := c.GetHeader("Authorization")
		const prefix = "Bearer "
		if !strings.HasPrefix(authorization, prefix) {
			abortError(c, http.StatusUnauthorized, "unauthorized")
			return
		}
		user, err := verifyJWT(a.jwtSecret, strings.TrimSpace(authorization[len(prefix):]))
		if err != nil {
			abortError(c, http.StatusUnauthorized, "unauthorized")
			return
		}
		c.Set(contextUserKey, user)
		c.Next()
	}
}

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

func serverStatus(registeredAt, lastSeenAt *time.Time, now time.Time) string {
	if lastSeenAt != nil && now.Sub(*lastSeenAt) <= onlineWindow {
		return "online"
	}
	if lastSeenAt != nil {
		return "failed"
	}
	if registeredAt == nil {
		return "waiting"
	}
	if now.Sub(*registeredAt) <= waitingWindow {
		return "waiting"
	}
	return "failed"
}

func ensureAdmin(ctx context.Context, client *ent.Client, username, password string) error {
	count, err := client.User.Query().Count(ctx)
	if err != nil {
		return err
	}
	if count > 0 {
		return nil
	}
	if username == "" || password == "" {
		return errors.New("no admin user exists; set ADMIN_USERNAME and ADMIN_PASSWORD")
	}
	passwordHash, err := hashPassword(password)
	if err != nil {
		return err
	}
	_, err = client.User.Create().SetUsername(username).SetPasswordHash(passwordHash).Save(ctx)
	return err
}

func (a *app) handleLogin(c *gin.Context) {
	var request struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 1<<20)
	if err := c.ShouldBindJSON(&request); err != nil {
		abortError(c, http.StatusBadRequest, "invalid request body")
		return
	}
	request.Username = strings.TrimSpace(request.Username)
	if request.Username == "" || request.Password == "" {
		abortError(c, http.StatusBadRequest, "username and password are required")
		return
	}
	userEntity, err := a.client.User.Query().Where(entuser.UsernameEQ(request.Username)).Only(c.Request.Context())
	if err != nil || !verifyPassword(userEntity.PasswordHash, request.Password) {
		abortError(c, http.StatusUnauthorized, "invalid username or password")
		return
	}
	user := authUser{ID: int64(userEntity.ID), Username: userEntity.Username}
	token, expiresAt, err := signJWT(a.jwtSecret, user)
	if err != nil {
		abortError(c, http.StatusInternalServerError, "failed to issue token")
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"token":      token,
		"expires_at": expiresAt,
		"user":       gin.H{"id": user.ID, "username": user.Username},
	})
}

func (a *app) handleListServers(c *gin.Context) {
	items, err := a.client.Server.Query().Order(ent.Desc(entserver.FieldID)).All(c.Request.Context())
	if err != nil {
		abortError(c, http.StatusInternalServerError, "failed to query servers")
		return
	}
	now := time.Now()
	servers := make([]serverRow, 0, len(items))
	for _, item := range items {
		row := serverRow{
			ID:           item.ID,
			Name:         item.Name,
			Location:     item.Location,
			Revision:     item.Revision,
			RegisteredAt: item.RegisteredAt,
			LastSeenAt:   item.LastSeenAt,
			CreatedAt:    item.CreatedAt,
		}
		row.Status = serverStatus(row.RegisteredAt, row.LastSeenAt, now)
		servers = append(servers, row)
	}
	c.JSON(http.StatusOK, gin.H{"servers": servers})
}

func (a *app) handleCreateServer(c *gin.Context) {
	var request struct {
		Name     string `json:"name"`
		Location string `json:"location"`
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 1<<20)
	if err := c.ShouldBindJSON(&request); err != nil {
		abortError(c, http.StatusBadRequest, "invalid request body")
		return
	}
	request.Name = strings.TrimSpace(request.Name)
	request.Location = strings.TrimSpace(request.Location)
	if request.Name == "" || len([]rune(request.Name)) > 100 {
		abortError(c, http.StatusBadRequest, "name is required and must be at most 100 characters")
		return
	}
	if len([]rune(request.Location)) > 100 {
		abortError(c, http.StatusBadRequest, "location must be at most 100 characters")
		return
	}
	token, err := randomToken()
	if err != nil {
		abortError(c, http.StatusInternalServerError, "failed to create token")
		return
	}
	expiresAt := time.Now().Add(registrationTokenTTL)
	ctx := c.Request.Context()
	tx, err := a.client.Tx(ctx)
	if err != nil {
		abortError(c, http.StatusInternalServerError, "failed to start transaction")
		return
	}
	defer func() { _ = tx.Rollback() }()
	created, err := tx.Server.Create().SetName(request.Name).SetLocation(request.Location).Save(ctx)
	if err != nil {
		abortError(c, http.StatusInternalServerError, "failed to create server")
		return
	}
	if _, err := tx.RegistrationToken.Create().
		SetServerID(created.ID).
		SetTokenHash(hashToken(token)).
		SetExpiresAt(expiresAt).
		Save(ctx); err != nil {
		abortError(c, http.StatusInternalServerError, "failed to create registration token")
		return
	}
	if err := tx.Commit(); err != nil {
		abortError(c, http.StatusInternalServerError, "failed to save server")
		return
	}
	registerURL := strings.TrimRight(a.publicURL, "/") + "/api/agent/register"
	command := fmt.Sprintf("curl -sk -X POST %s -H 'Content-Type: application/json' -d '{\"token\":\"%s\"}'", registerURL, token)
	c.JSON(http.StatusCreated, gin.H{
		"server": serverRow{
			ID:        created.ID,
			Name:      created.Name,
			Location:  created.Location,
			Status:    "waiting",
			Revision:  created.Revision,
			CreatedAt: created.CreatedAt,
		},
		"token":            token,
		"expires_at":       expiresAt,
		"register_command": command,
	})
}

func (a *app) handleRegister(c *gin.Context) {
	var request struct {
		Token string `json:"token"`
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
		abortError(c, http.StatusInternalServerError, "failed to load server")
		return
	}
	ingestToken, err := randomToken()
	if err != nil {
		abortError(c, http.StatusInternalServerError, "failed to create ingest token")
		return
	}
	if _, err := tx.Server.UpdateOneID(serverEntity.ID).
		SetIngestTokenHash(hashToken(ingestToken)).
		SetRegisteredAt(time.Now()).
		ClearLastSeenAt().
		Save(ctx); err != nil {
		abortError(c, http.StatusInternalServerError, "failed to register server")
		return
	}
	if _, err := tx.RegistrationToken.UpdateOneID(tokenEntity.ID).SetUsedAt(time.Now()).Save(ctx); err != nil {
		abortError(c, http.StatusInternalServerError, "failed to consume token")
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

func (a *app) handleStatic(c *gin.Context) {
	if strings.HasPrefix(c.Request.URL.Path, "/api/") {
		abortError(c, http.StatusNotFound, "not found")
		return
	}
	if a.webDir == "" {
		abortError(c, http.StatusNotFound, "not found")
		return
	}
	cleanPath := path.Clean("/" + c.Request.URL.Path)
	candidate := filepath.Join(a.webDir, filepath.FromSlash(strings.TrimPrefix(cleanPath, "/")))
	if info, err := os.Stat(candidate); err == nil && !info.IsDir() {
		c.File(candidate)
		return
	}
	indexFile := filepath.Join(a.webDir, "index.html")
	if _, err := os.Stat(indexFile); err == nil {
		c.File(indexFile)
		return
	}
	abortError(c, http.StatusNotFound, "not found")
}

func main() {
	configPath := flag.String("config", "config.json", "config file")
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
	gin.SetMode(gin.ReleaseMode)
	router := gin.New()
	router.Use(gin.Recovery())
	router.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})
	router.POST("/api/auth/login", application.handleLogin)
	router.POST("/api/agent/register", application.handleRegister)
	router.POST("/api/agent/ingest", application.handleIngest)
	authorized := router.Group("/api")
	authorized.Use(application.jwtMiddleware())
	authorized.GET("/servers", application.handleListServers)
	authorized.POST("/servers", application.handleCreateServer)
	router.NoRoute(application.handleStatic)

	if cfg.TLSCert != "" && cfg.TLSKey != "" {
		log.Printf("deops-center listening on https://%s", cfg.Listen)
		if err := router.RunTLS(cfg.Listen, cfg.TLSCert, cfg.TLSKey); err != nil {
			log.Fatal(err)
		}
		return
	}
	log.Printf("deops-center listening on http://%s", cfg.Listen)
	if err := router.Run(cfg.Listen); err != nil {
		log.Fatal(err)
	}
}
