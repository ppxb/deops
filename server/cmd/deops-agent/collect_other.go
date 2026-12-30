//go:build !linux

package main

import "errors"

func collectMetrics() ([]byte, error) {
	return nil, errors.New("metrics collection is only supported on Linux")
}

func detectInternalIP() string {
	return ""
}
