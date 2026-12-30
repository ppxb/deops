package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"net"
	"net/http"
	"strconv"
	"strings"
	"time"

	ent "deops/server/ent"
	entreg "deops/server/ent/registrationtoken"
	entserver "deops/server/ent/server"
	"github.com/gin-gonic/gin"
)

const (
	registrationTokenTTL = 30 * time.Minute
	onlineWindow         = 45 * time.Second
	waitingWindow        = 90 * time.Second

	roomGovCloud = "gov_cloud"
	roomOther    = "other"

	cloudH3C    = "h3c"
	cloudSugon  = "sugon"
	cloudInspur = "inspur"
)

type serverRow struct {
	ID           int        `json:"id"`
	Code         string     `json:"code"`
	Name         string     `json:"name"`
	Room         string     `json:"room"`
	Cloud        string     `json:"cloud"`
	InternalIP   string     `json:"internalIp"`
	Status       string     `json:"status"`
	Revision     int        `json:"revision"`
	RegisteredAt *time.Time `json:"registeredAt"`
	LastSeenAt   *time.Time `json:"lastSeenAt"`
	CreatedAt    time.Time  `json:"createdAt"`
}

type createServerResponse struct {
	Server          serverRow `json:"server"`
	Token           string    `json:"token"`
	ExpiresAt       time.Time `json:"expiresAt"`
	RegisterCommand string    `json:"registerCommand"`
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

// newServerCode returns the readable, unique server ID shown to users, for example
// `SRV-3F9A2C7D1B4E`.
func newServerCode() (string, error) {
	buffer := make([]byte, 6)
	if _, err := rand.Read(buffer); err != nil {
		return "", err
	}
	return "SRV-" + strings.ToUpper(hex.EncodeToString(buffer)), nil
}

// ensureServerCodes backfills the readable ID for servers created before the code field existed.
func ensureServerCodes(ctx context.Context, client *ent.Client) error {
	items, err := client.Server.Query().
		Where(entserver.Or(entserver.CodeIsNil(), entserver.CodeEQ(""))).
		All(ctx)
	if err != nil {
		return err
	}
	for _, item := range items {
		code, err := newServerCode()
		if err != nil {
			return err
		}
		if _, err := client.Server.UpdateOneID(item.ID).SetCode(code).Save(ctx); err != nil {
			return err
		}
	}
	return nil
}

func serverRowFromEntity(item *ent.Server, now time.Time) serverRow {
	row := serverRow{
		ID:           item.ID,
		Name:         item.Name,
		Room:         item.Room,
		Cloud:        item.Cloud,
		InternalIP:   item.InternalIP,
		Revision:     item.Revision,
		RegisteredAt: item.RegisteredAt,
		LastSeenAt:   item.LastSeenAt,
		CreatedAt:    item.CreatedAt,
	}
	if item.Code != nil {
		row.Code = *item.Code
	}
	row.Status = serverStatus(row.RegisteredAt, row.LastSeenAt, now)
	return row
}

// normalizeServerInput trims and validates the shared create/update payload; a non-empty
// message means the input is invalid.
func normalizeServerInput(name, room, cloud string) (string, string, string, string) {
	name = strings.TrimSpace(name)
	room = strings.TrimSpace(room)
	cloud = strings.TrimSpace(cloud)
	if name == "" || len([]rune(name)) > 100 {
		return "", "", "", "服务器名称不能为空且不超过 100 个字符"
	}
	switch room {
	case roomGovCloud:
		switch cloud {
		case cloudH3C, cloudSugon, cloudInspur:
		default:
			return "", "", "", "请选择政务云下的云平台"
		}
	case roomOther:
		cloud = ""
	default:
		return "", "", "", "请选择机房"
	}
	return name, room, cloud, ""
}

// normalizeInternalIP trims and validates an optional internal IP; an empty value is allowed.
func normalizeInternalIP(value string) (string, string) {
	value = strings.TrimSpace(value)
	if value == "" {
		return "", ""
	}
	if net.ParseIP(value) == nil {
		return "", "内网 IP 格式不正确"
	}
	return value, ""
}

func queryPositiveInt(c *gin.Context, key string, fallback int) int {
	value, err := strconv.Atoi(c.Query(key))
	if err != nil || value < 1 {
		return fallback
	}
	return value
}

// handleListServers serves `GET /asset/server` with page/size pagination and a name/ID search.
func (a *app) handleListServers(c *gin.Context) {
	page := queryPositiveInt(c, "page", 1)
	size := queryPositiveInt(c, "size", 10)
	if size > 100 {
		size = 100
	}
	keyword := strings.TrimSpace(c.Query("name"))

	ctx := c.Request.Context()
	query := a.client.Server.Query()
	if keyword != "" {
		query = query.Where(entserver.Or(
			entserver.NameContainsFold(keyword),
			entserver.CodeContainsFold(keyword),
			entserver.InternalIPContainsFold(keyword),
		))
	}
	total, err := query.Clone().Count(ctx)
	if err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to query servers")
		return
	}
	items, err := query.Order(ent.Desc(entserver.FieldID)).Offset((page - 1) * size).Limit(size).All(ctx)
	if err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to query servers")
		return
	}

	now := time.Now()
	rows := make([]serverRow, 0, len(items))
	for _, item := range items {
		rows = append(rows, serverRowFromEntity(item, now))
	}
	respondOK(c, gin.H{"list": rows, "total": total})
}

// handleCreateServer serves `POST /asset/server`: registers a server and issues a one-time
// registration token whose command lets the target host enroll itself.
func (a *app) handleCreateServer(c *gin.Context) {
	var request struct {
		Name       string `json:"name"`
		Room       string `json:"room"`
		Cloud      string `json:"cloud"`
		InternalIP string `json:"internalIp"`
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 1<<20)
	if err := c.ShouldBindJSON(&request); err != nil {
		respondError(c, http.StatusBadRequest, codeBadRequest, "invalid request body")
		return
	}
	name, room, cloud, message := normalizeServerInput(request.Name, request.Room, request.Cloud)
	if message != "" {
		respondError(c, http.StatusBadRequest, codeBadRequest, message)
		return
	}
	internalIP, message := normalizeInternalIP(request.InternalIP)
	if message != "" {
		respondError(c, http.StatusBadRequest, codeBadRequest, message)
		return
	}
	code, err := newServerCode()
	if err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to create server ID")
		return
	}
	token, err := randomToken()
	if err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to create token")
		return
	}
	expiresAt := time.Now().Add(registrationTokenTTL)
	ctx := c.Request.Context()
	tx, err := a.client.Tx(ctx)
	if err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to start transaction")
		return
	}
	defer func() { _ = tx.Rollback() }()
	created, err := tx.Server.Create().
		SetCode(code).
		SetName(name).
		SetRoom(room).
		SetCloud(cloud).
		SetInternalIP(internalIP).
		Save(ctx)
	if err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to create server")
		return
	}
	if _, err := tx.RegistrationToken.Create().
		SetServerID(created.ID).
		SetTokenHash(hashToken(token)).
		SetExpiresAt(expiresAt).
		Save(ctx); err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to create registration token")
		return
	}
	if err := tx.Commit(); err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to save server")
		return
	}
	registerURL := strings.TrimRight(a.publicURL, "/")
	command := fmt.Sprintf("deops-agent -center %s -token %s", registerURL, token)
	respondOK(c, createServerResponse{
		Server:          serverRowFromEntity(created, time.Now()),
		Token:           token,
		ExpiresAt:       expiresAt,
		RegisterCommand: command,
	})
}

// handleUpdateServer serves `PUT /asset/server/:id` to edit a server's name, room and cloud.
func (a *app) handleUpdateServer(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		respondError(c, http.StatusNotFound, codeNotFound, "服务器不存在")
		return
	}
	var request struct {
		Name       string `json:"name"`
		Room       string `json:"room"`
		Cloud      string `json:"cloud"`
		InternalIP string `json:"internalIp"`
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 1<<20)
	if err := c.ShouldBindJSON(&request); err != nil {
		respondError(c, http.StatusBadRequest, codeBadRequest, "invalid request body")
		return
	}
	name, room, cloud, message := normalizeServerInput(request.Name, request.Room, request.Cloud)
	if message != "" {
		respondError(c, http.StatusBadRequest, codeBadRequest, message)
		return
	}
	internalIP, message := normalizeInternalIP(request.InternalIP)
	if message != "" {
		respondError(c, http.StatusBadRequest, codeBadRequest, message)
		return
	}
	updated, err := a.client.Server.UpdateOneID(id).
		SetName(name).
		SetRoom(room).
		SetCloud(cloud).
		SetInternalIP(internalIP).
		Save(c.Request.Context())
	if err != nil {
		if ent.IsNotFound(err) {
			respondError(c, http.StatusNotFound, codeNotFound, "服务器不存在")
			return
		}
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to update server")
		return
	}
	respondOK(c, serverRowFromEntity(updated, time.Now()))
}

// handleDeleteServer serves `DELETE /asset/server/:id`; pending registration tokens go with it.
func (a *app) handleDeleteServer(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		respondError(c, http.StatusNotFound, codeNotFound, "服务器不存在")
		return
	}
	ctx := c.Request.Context()
	tx, err := a.client.Tx(ctx)
	if err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to start transaction")
		return
	}
	defer func() { _ = tx.Rollback() }()
	if _, err := tx.RegistrationToken.Delete().Where(entreg.ServerIDEQ(id)).Exec(ctx); err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to delete registration tokens")
		return
	}
	affected, err := tx.Server.Delete().Where(entserver.ID(id)).Exec(ctx)
	if err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to delete server")
		return
	}
	if affected == 0 {
		respondError(c, http.StatusNotFound, codeNotFound, "服务器不存在")
		return
	}
	if err := tx.Commit(); err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to delete server")
		return
	}
	respondOK(c, nil)
}
