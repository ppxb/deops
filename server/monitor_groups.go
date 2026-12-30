package main

import (
	"net/http"
	"strconv"
	"strings"
	"time"

	ent "deops/server/ent"
	entgroup "deops/server/ent/monitorgroup"
	entgroupserver "deops/server/ent/monitorgroupserver"
	entserver "deops/server/ent/server"
	"github.com/gin-gonic/gin"
)

type monitorGroupResp struct {
	ID        int       `json:"id"`
	Name      string    `json:"name"`
	ServerIDs []int     `json:"serverIds"`
	CreatedAt time.Time `json:"createdAt"`
}

func normalizeGroupName(value string) (string, string) {
	name := strings.TrimSpace(value)
	if name == "" || len([]rune(name)) > 50 {
		return "", "分组名称不能为空且不超过 50 个字符"
	}
	return name, ""
}

func (a *app) handleListMonitorGroups(c *gin.Context) {
	ctx := c.Request.Context()
	groups, err := a.client.MonitorGroup.Query().Order(ent.Asc(entgroup.FieldID)).All(ctx)
	if err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to query monitor groups")
		return
	}
	links, err := a.client.MonitorGroupServer.Query().Order(ent.Asc(entgroupserver.FieldID)).All(ctx)
	if err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to query monitor group servers")
		return
	}
	byGroup := make(map[int][]int, len(groups))
	validServers, err := a.client.Server.Query().IDs(ctx)
	if err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to query servers")
		return
	}
	validSet := make(map[int]bool, len(validServers))
	for _, id := range validServers {
		validSet[id] = true
	}
	for _, link := range links {
		if !validSet[link.ServerID] {
			continue
		}
		byGroup[link.GroupID] = append(byGroup[link.GroupID], link.ServerID)
	}
	result := make([]monitorGroupResp, 0, len(groups))
	for _, group := range groups {
		serverIDs := byGroup[group.ID]
		if serverIDs == nil {
			serverIDs = []int{}
		}
		result = append(result, monitorGroupResp{
			ID:        group.ID,
			Name:      group.Name,
			ServerIDs: serverIDs,
			CreatedAt: group.CreatedAt,
		})
	}
	respondOK(c, result)
}

func (a *app) handleCreateMonitorGroup(c *gin.Context) {
	var request struct {
		Name string `json:"name"`
	}
	if err := c.ShouldBindJSON(&request); err != nil {
		respondError(c, http.StatusBadRequest, codeBadRequest, "invalid request body")
		return
	}
	name, message := normalizeGroupName(request.Name)
	if message != "" {
		respondError(c, http.StatusBadRequest, codeBadRequest, message)
		return
	}
	created, err := a.client.MonitorGroup.Create().SetName(name).Save(c.Request.Context())
	if err != nil {
		if ent.IsConstraintError(err) {
			respondError(c, http.StatusBadRequest, codeBadRequest, "分组名称已存在")
			return
		}
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to create monitor group")
		return
	}
	respondOK(c, monitorGroupResp{
		ID:        created.ID,
		Name:      created.Name,
		ServerIDs: []int{},
		CreatedAt: created.CreatedAt,
	})
}

func (a *app) handleUpdateMonitorGroup(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		respondError(c, http.StatusNotFound, codeNotFound, "分组不存在")
		return
	}
	var request struct {
		Name string `json:"name"`
	}
	if err := c.ShouldBindJSON(&request); err != nil {
		respondError(c, http.StatusBadRequest, codeBadRequest, "invalid request body")
		return
	}
	name, message := normalizeGroupName(request.Name)
	if message != "" {
		respondError(c, http.StatusBadRequest, codeBadRequest, message)
		return
	}
	_, err = a.client.MonitorGroup.UpdateOneID(id).SetName(name).Save(c.Request.Context())
	if err != nil {
		if ent.IsNotFound(err) {
			respondError(c, http.StatusNotFound, codeNotFound, "分组不存在")
			return
		}
		if ent.IsConstraintError(err) {
			respondError(c, http.StatusBadRequest, codeBadRequest, "分组名称已存在")
			return
		}
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to update monitor group")
		return
	}
	respondOK(c, nil)
}

func (a *app) handleDeleteMonitorGroup(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		respondError(c, http.StatusNotFound, codeNotFound, "分组不存在")
		return
	}
	ctx := c.Request.Context()
	tx, err := a.client.Tx(ctx)
	if err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to start transaction")
		return
	}
	defer func() { _ = tx.Rollback() }()
	if _, err := tx.MonitorGroupServer.Delete().Where(entgroupserver.GroupIDEQ(id)).Exec(ctx); err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to delete monitor group servers")
		return
	}
	affected, err := tx.MonitorGroup.Delete().Where(entgroup.ID(id)).Exec(ctx)
	if err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to delete monitor group")
		return
	}
	if affected == 0 {
		respondError(c, http.StatusNotFound, codeNotFound, "分组不存在")
		return
	}
	if err := tx.Commit(); err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to delete monitor group")
		return
	}
	respondOK(c, nil)
}

func (a *app) handleAddMonitorGroupServers(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		respondError(c, http.StatusNotFound, codeNotFound, "分组不存在")
		return
	}
	var request struct {
		ServerIDs []int `json:"serverIds"`
	}
	if err := c.ShouldBindJSON(&request); err != nil {
		respondError(c, http.StatusBadRequest, codeBadRequest, "invalid request body")
		return
	}
	uniqueIDs := make([]int, 0, len(request.ServerIDs))
	seen := map[int]bool{}
	for _, serverID := range request.ServerIDs {
		if serverID > 0 && !seen[serverID] {
			seen[serverID] = true
			uniqueIDs = append(uniqueIDs, serverID)
		}
	}
	if len(uniqueIDs) == 0 {
		respondError(c, http.StatusBadRequest, codeBadRequest, "请选择服务器")
		return
	}
	ctx := c.Request.Context()
	tx, err := a.client.Tx(ctx)
	if err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to start transaction")
		return
	}
	defer func() { _ = tx.Rollback() }()
	if _, err := tx.MonitorGroup.Get(ctx, id); err != nil {
		if ent.IsNotFound(err) {
			respondError(c, http.StatusNotFound, codeNotFound, "分组不存在")
			return
		}
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to load monitor group")
		return
	}
	existing, err := tx.Server.Query().Where(entserver.IDIn(uniqueIDs...)).IDs(ctx)
	if err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to query servers")
		return
	}
	if len(existing) != len(uniqueIDs) {
		respondError(c, http.StatusNotFound, codeNotFound, "服务器不存在")
		return
	}
	links, err := tx.MonitorGroupServer.Query().
		Where(entgroupserver.GroupIDEQ(id), entgroupserver.ServerIDIn(uniqueIDs...)).
		All(ctx)
	if err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to query monitor group servers")
		return
	}
	memberSet := make(map[int]bool, len(links))
	for _, link := range links {
		memberSet[link.ServerID] = true
	}
	for _, serverID := range uniqueIDs {
		if memberSet[serverID] {
			continue
		}
		if _, err := tx.MonitorGroupServer.Create().SetGroupID(id).SetServerID(serverID).Save(ctx); err != nil {
			respondError(c, http.StatusInternalServerError, codeServerError, "failed to add server to monitor group")
			return
		}
	}
	if err := tx.Commit(); err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to save monitor group servers")
		return
	}
	respondOK(c, nil)
}

func (a *app) handleRemoveMonitorGroupServer(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		respondError(c, http.StatusNotFound, codeNotFound, "分组不存在")
		return
	}
	serverID, err := strconv.Atoi(c.Param("serverId"))
	if err != nil || serverID <= 0 {
		respondError(c, http.StatusNotFound, codeNotFound, "服务器不存在")
		return
	}
	if _, err := a.client.MonitorGroupServer.Delete().
		Where(entgroupserver.GroupIDEQ(id), entgroupserver.ServerIDEQ(serverID)).
		Exec(c.Request.Context()); err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to remove server from monitor group")
		return
	}
	respondOK(c, nil)
}
