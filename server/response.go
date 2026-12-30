package main

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

const (
	codeSuccess      = "0"
	codeBadRequest   = "A0400"
	codeNotFound     = "A0404"
	codeUnauthorized = "A0300"
	codeServerError  = "B0500"
)

// apiResponse is the envelope the continew-ui-next client expects on every API response.
type apiResponse struct {
	Success bool   `json:"success"`
	Code    string `json:"code"`
	Msg     string `json:"msg"`
	Data    any    `json:"data"`
}

func respondOK(c *gin.Context, data any) {
	c.JSON(http.StatusOK, apiResponse{Success: true, Code: codeSuccess, Data: data})
}

func respondError(c *gin.Context, status int, code, message string) {
	c.AbortWithStatusJSON(status, apiResponse{Success: false, Code: code, Msg: message})
}

// abortError keeps the agent/static endpoints on their original `{ "error": ... }` shape.
func abortError(c *gin.Context, status int, message string) {
	c.AbortWithStatusJSON(status, gin.H{"error": message})
}
