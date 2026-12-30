package main

import "github.com/gin-gonic/gin"

// The continew-ui-next shell calls these endpoints unconditionally; the stubs keep the existing
// dashboard/menu screens rendering instead of firing error toasts against the deops backend.

func (a *app) handleCaptcha(c *gin.Context) {
	respondOK(c, gin.H{"isEnabled": false, "uuid": "", "img": ""})
}

func (a *app) handleSiteOptions(c *gin.Context) {
	respondOK(c, []gin.H{
		{"label": "SITE_TITLE", "value": "Deops"},
		{"label": "SITE_LOGO", "value": "/logo.svg"},
	})
}

func (a *app) handleDashboardNotices(c *gin.Context) {
	respondOK(c, []any{})
}

func (a *app) handleDashboardOverview(c *gin.Context) {
	respondOK(c, gin.H{"total": 0, "today": 0, "growth": 0, "dataList": []any{}})
}

func (a *app) handleDashboardList(c *gin.Context) {
	respondOK(c, []any{})
}
