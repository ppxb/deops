package main

import (
	"strings"
	"testing"
	"time"
)

func TestPasswordHashAndVerify(t *testing.T) {
	encoded, err := hashPassword("secret-pass")
	if err != nil {
		t.Fatalf("hashPassword: %v", err)
	}
	if !verifyPassword(encoded, "secret-pass") {
		t.Fatal("expected the original password to verify")
	}
	if verifyPassword(encoded, "wrong-pass") {
		t.Fatal("expected a wrong password to be rejected")
	}
	if verifyPassword("not-a-pbkdf2-hash", "secret-pass") {
		t.Fatal("expected a malformed hash to be rejected")
	}
}

func TestJWTRoundTrip(t *testing.T) {
	secret := []byte("0123456789abcdef0123456789abcdef")
	user := authUser{ID: 7, Username: "admin"}
	token, expiresAt, err := signJWT(secret, user)
	if err != nil {
		t.Fatalf("signJWT: %v", err)
	}
	if !expiresAt.After(time.Now()) {
		t.Fatalf("expected a future expiry, got %v", expiresAt)
	}
	verified, err := verifyJWT(secret, token)
	if err != nil {
		t.Fatalf("verifyJWT: %v", err)
	}
	if verified != user {
		t.Fatalf("verified user = %+v, want %+v", verified, user)
	}
	if _, err := verifyJWT([]byte("another-secret-another-secret-12"), token); err == nil {
		t.Fatal("expected a different secret to reject the token")
	}
	parts := strings.Split(token, ".")
	tampered := parts[0] + "." + parts[1] + "x." + parts[2]
	if _, err := verifyJWT(secret, tampered); err == nil {
		t.Fatal("expected a tampered token to be rejected")
	}
}

func TestJWTExpiredTokenRejected(t *testing.T) {
	secret := []byte("0123456789abcdef0123456789abcdef")
	token, _, err := signJWTWithTTL(secret, authUser{ID: 1, Username: "admin"}, -time.Minute)
	if err != nil {
		t.Fatalf("signJWTWithTTL: %v", err)
	}
	if _, err := verifyJWT(secret, token); err == nil {
		t.Fatal("expected an expired token to be rejected")
	}
}
