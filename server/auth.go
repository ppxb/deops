package main

import (
	"context"
	"crypto/hmac"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	ent "deops/server/ent"
	entuser "deops/server/ent/user"
	"github.com/gin-gonic/gin"
)

const (
	adminTokenTTL    = 24 * time.Hour
	pbkdf2Iterations = 120000
	contextUserKey   = "deops_user"
)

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

func signJWTWithTTL(secret []byte, user authUser, ttl time.Duration) (string, time.Time, error) {
	now := time.Now()
	expiresAt := now.Add(ttl)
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

func signJWT(secret []byte, user authUser) (string, time.Time, error) {
	return signJWTWithTTL(secret, user, adminTokenTTL)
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

func (a *app) jwtMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		authorization := c.GetHeader("Authorization")
		const prefix = "Bearer "
		if !strings.HasPrefix(authorization, prefix) {
			respondError(c, http.StatusUnauthorized, codeUnauthorized, "登录状态已失效，请重新登录")
			return
		}
		user, err := verifyJWT(a.jwtSecret, strings.TrimSpace(authorization[len(prefix):]))
		if err != nil {
			respondError(c, http.StatusUnauthorized, codeUnauthorized, "登录状态已失效，请重新登录")
			return
		}
		c.Set(contextUserKey, user)
		c.Next()
	}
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
		return errors.New("no admin user exists; set admin_username and admin_password in the config file")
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
		AuthType string `json:"authType"`
		Username string `json:"username"`
		Password string `json:"password"`
		Captcha  string `json:"captcha"`
		UUID     string `json:"uuid"`
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 1<<20)
	if err := c.ShouldBindJSON(&request); err != nil {
		respondError(c, http.StatusBadRequest, codeBadRequest, "invalid request body")
		return
	}
	request.Username = strings.TrimSpace(request.Username)
	if request.Username == "" || request.Password == "" {
		respondError(c, http.StatusBadRequest, codeBadRequest, "请输入用户名和密码")
		return
	}
	userEntity, err := a.client.User.Query().Where(entuser.UsernameEQ(request.Username)).Only(c.Request.Context())
	if err != nil || !verifyPassword(userEntity.PasswordHash, request.Password) {
		// Business failures travel as HTTP 200 + success:false, matching the client's contract.
		respondError(c, http.StatusOK, codeBadRequest, "用户名或密码错误")
		return
	}
	user := authUser{ID: int64(userEntity.ID), Username: userEntity.Username}
	token, _, err := signJWT(a.jwtSecret, user)
	if err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to issue token")
		return
	}
	respondOK(c, gin.H{
		"accessToken": token,
		"tokenType":   "Bearer",
		"expiresIn":   int64(adminTokenTTL.Seconds()),
	})
}

func (a *app) handleLogout(c *gin.Context) {
	respondOK(c, nil)
}

func (a *app) handleUserInfo(c *gin.Context) {
	value, ok := c.Get(contextUserKey)
	if !ok {
		respondError(c, http.StatusUnauthorized, codeUnauthorized, "登录状态已失效，请重新登录")
		return
	}
	current, ok := value.(authUser)
	if !ok {
		respondError(c, http.StatusUnauthorized, codeUnauthorized, "登录状态已失效，请重新登录")
		return
	}
	userEntity, err := a.client.User.Get(c.Request.Context(), int(current.ID))
	if err != nil {
		respondError(c, http.StatusUnauthorized, codeUnauthorized, "登录状态已失效，请重新登录")
		return
	}
	createTime := userEntity.CreatedAt.Format("2006-01-02 15:04:05")
	respondOK(c, gin.H{
		"id":               userEntity.ID,
		"username":         userEntity.Username,
		"nickname":         userEntity.Username,
		"gender":           0,
		"email":            "",
		"phone":            "",
		"avatar":           nil,
		"description":      "",
		"pwdResetTime":     createTime,
		"pwdExpired":       false,
		"createTime":       createTime,
		"registrationDate": createTime,
		"deptId":           0,
		"deptName":         "",
		"permissions":      []string{"*:*:*"},
		"roles":            []string{"admin"},
		"roleNames":        []string{"管理员"},
	})
}

// menuNode is one `sys_menu`-shaped entry of `GET /auth/user/route`.
type menuNode struct {
	ID         int        `json:"id"`
	ParentID   int        `json:"parentId"`
	Title      string     `json:"title"`
	Type       int        `json:"type"`
	Path       string     `json:"path"`
	Name       string     `json:"name"`
	Component  string     `json:"component"`
	Icon       string     `json:"icon"`
	IsExternal bool       `json:"isExternal"`
	IsCache    bool       `json:"isCache"`
	IsHidden   bool       `json:"isHidden"`
	Sort       int        `json:"sort"`
	Children   []menuNode `json:"children,omitempty"`
}

func menuItem(id, parentID int, title, path, name, component, icon string) menuNode {
	return menuNode{
		ID:        id,
		ParentID:  parentID,
		Title:     title,
		Type:      2,
		Path:      path,
		Name:      name,
		Component: component,
		Icon:      icon,
	}
}

func menuGroup(id int, title, path, icon string, children ...menuNode) menuNode {
	return menuNode{
		ID:       id,
		Title:    title,
		Type:     1,
		Path:     path,
		Name:     "Group",
		Icon:     icon,
		Children: children,
	}
}

// userRoutes keeps every route the UI ships with reachable and adds the new asset group.
func userRoutes() []menuNode {
	return []menuNode{
		menuGroup(1, "资产管理", "/asset", "server",
			menuItem(101, 1, "服务器", "/asset/server", "AssetServer", "asset/server/index", "server"),
		),
		menuGroup(7, "监控管理", "/monitor-management", "gauge",
			menuItem(701, 7, "服务器监控", "/monitor/server", "MonitorServer", "monitor/server/index", "activity"),
		),
		menuGroup(2, "系统监控", "/monitor", "monitor",
			menuItem(201, 2, "在线用户", "/monitor/online", "MonitorOnline", "monitor/online/index", "user-group"),
			menuItem(202, 2, "系统日志", "/monitor/log", "MonitorLog", "monitor/log/index", "file-text"),
		),
		menuGroup(3, "开放平台", "/open", "apps",
			menuItem(301, 3, "应用管理", "/open/app", "OpenApp", "open/app/index", "apps"),
		),
		menuGroup(4, "任务调度", "/schedule", "schedule",
			menuItem(401, 4, "任务管理", "/schedule/job", "ScheduleJob", "schedule/job/index", "list-checks"),
			menuItem(402, 4, "任务日志", "/schedule/log", "ScheduleLog", "schedule/log/index", "list"),
		),
		menuGroup(5, "系统管理", "/system", "settings",
			menuItem(501, 5, "用户管理", "/system/user", "SystemUser", "system/user/index", "user"),
			menuItem(502, 5, "角色管理", "/system/role", "SystemRole", "system/role/index", "shield"),
			menuItem(503, 5, "菜单管理", "/system/menu", "SystemMenu", "system/menu/index", "menu"),
			menuItem(504, 5, "部门管理", "/system/dept", "SystemDept", "system/dept/index", "folder-tree"),
			menuItem(505, 5, "字典管理", "/system/dict", "SystemDict", "system/dict/index", "book"),
			menuItem(506, 5, "通知公告", "/system/notice", "SystemNotice", "system/notice/index", "bell"),
			menuItem(507, 5, "文件管理", "/system/file", "SystemFile", "system/file/index", "files"),
			menuItem(508, 5, "系统配置", "/system/config", "SystemConfig", "system/config/index", "config"),
			menuItem(509, 5, "短信日志", "/system/sms/log", "SystemSmsLog", "system/sms/log/index", "message"),
		),
		menuGroup(6, "租户管理", "/tenant", "user-group",
			menuItem(601, 6, "租户管理", "/tenant/management", "TenantManagement", "tenant/management/index", "user-group"),
			menuItem(602, 6, "套餐管理", "/tenant/package", "TenantPackage", "tenant/package/index", "package"),
		),
	}
}

func (a *app) handleUserRoutes(c *gin.Context) {
	respondOK(c, userRoutes())
}
