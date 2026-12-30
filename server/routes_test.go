package main

import "testing"

func TestRoutesRegisterAndMenuIncludesAssetServer(t *testing.T) {
	application := &app{}
	if application.routes() == nil {
		t.Fatal("routes() returned nil")
	}

	found := false
	for _, group := range userRoutes() {
		for _, child := range group.Children {
			if child.Path == "/asset/server" {
				found = true
			}
		}
	}
	if !found {
		t.Fatal("userRoutes() is missing /asset/server")
	}
}
