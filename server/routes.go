package main

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
)

func (a *app) routes() *gin.Engine {
	gin.SetMode(gin.ReleaseMode)
	router := gin.New()
	router.Use(gin.Recovery(), requestLogger())

	router.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})

	// Every JSON endpoint lives under /api so the SPA can own the other paths.
	api := router.Group("/api")
	api.POST("/auth/login", a.handleLogin)
	api.POST("/auth/logout", a.handleLogout)
	api.GET("/captcha/image", a.handleCaptcha)
	api.GET("/system/common/dict/option/site", a.handleSiteOptions)
	api.POST("/agent/register", a.handleRegister)
	api.POST("/agent/ingest", a.handleIngest)

	authorized := api.Group("")
	authorized.Use(a.jwtMiddleware())
	authorized.GET("/auth/user/info", a.handleUserInfo)
	authorized.GET("/auth/user/route", a.handleUserRoutes)
	authorized.GET("/asset/server", a.handleListServers)
	authorized.POST("/asset/server", a.handleCreateServer)
	authorized.PUT("/asset/server/:id", a.handleUpdateServer)
	authorized.DELETE("/asset/server/:id", a.handleDeleteServer)

	authorized.GET("/monitor/group", a.handleListMonitorGroups)
	authorized.POST("/monitor/group", a.handleCreateMonitorGroup)
	authorized.PUT("/monitor/group/:id", a.handleUpdateMonitorGroup)
	authorized.DELETE("/monitor/group/:id", a.handleDeleteMonitorGroup)
	authorized.POST("/monitor/group/:id/server", a.handleAddMonitorGroupServers)
	authorized.DELETE("/monitor/group/:id/server/:serverId", a.handleRemoveMonitorGroupServer)
	authorized.GET("/monitor/server/overview", a.handleMonitorOverview)
	authorized.GET("/monitor/server/:id/metrics", a.handleMonitorServerDetail)

	// Stubs for the existing dashboard shell.
	authorized.GET("/dashboard/notice", a.handleDashboardNotices)
	authorized.GET("/dashboard/analysis/overview/pv", a.handleDashboardOverview)
	authorized.GET("/dashboard/analysis/overview/ip", a.handleDashboardOverview)
	authorized.GET("/dashboard/access/trend/:days", a.handleDashboardList)
	authorized.GET("/dashboard/analysis/geo", a.handleDashboardList)
	authorized.GET("/dashboard/analysis/timeslot", a.handleDashboardList)
	authorized.GET("/dashboard/analysis/module", a.handleDashboardList)
	authorized.GET("/dashboard/analysis/os", a.handleDashboardList)
	authorized.GET("/dashboard/analysis/browser", a.handleDashboardList)

	router.NoRoute(a.handleStatic)
	return router
}

func requestLogger() gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		c.Next()
		slog.Info("http request",
			"method", c.Request.Method,
			"path", c.Request.URL.Path,
			"status", c.Writer.Status(),
			"duration_ms", time.Since(start).Milliseconds(),
		)
	}
}
