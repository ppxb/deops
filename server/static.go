package main

import (
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"

	"github.com/gin-gonic/gin"
)

func (a *app) handleStatic(c *gin.Context) {
	requestPath := c.Request.URL.Path
	if requestPath == "/api" || strings.HasPrefix(requestPath, "/api/") {
		respondError(c, http.StatusNotFound, codeNotFound, "not found")
		return
	}
	if a.webDir == "" {
		abortError(c, http.StatusNotFound, "not found")
		return
	}
	if strings.ContainsAny(requestPath, "\\\x00") {
		abortError(c, http.StatusNotFound, "not found")
		return
	}
	cleanPath := path.Clean("/" + requestPath)
	candidate := filepath.Join(a.webDir, filepath.FromSlash(strings.TrimPrefix(cleanPath, "/")))
	rel, err := filepath.Rel(a.webDir, candidate)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) || filepath.IsAbs(rel) {
		abortError(c, http.StatusNotFound, "not found")
		return
	}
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
