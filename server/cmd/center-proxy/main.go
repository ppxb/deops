package main

import (
	"flag"
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"strings"
)

func allowedVMPath(path string) bool {
	switch path {
	case "/api/v1/query", "/api/v1/query_range", "/api/v1/series", "/api/v1/labels", "/api/v1/import/prometheus":
		return true
	}
	return strings.HasPrefix(path, "/api/v1/label/")
}

func main() {
	listenAddr := flag.String("listen", "0.0.0.0:3000", "listen address")
	certFile := flag.String("cert", "/etc/deops/tls/server.crt", "TLS certificate file")
	keyFile := flag.String("key", "/etc/deops/tls/server.key", "TLS private key file")
	vmURL := flag.String("vm", "http://127.0.0.1:8428", "VictoriaMetrics base URL")
	flag.Parse()

	target, err := url.Parse(strings.TrimRight(*vmURL, "/"))
	if err != nil {
		log.Fatalf("parse vm url: %v", err)
	}
	proxy := httputil.NewSingleHostReverseProxy(target)

	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"status":"ok"}` + "\n"))
	})
	mux.HandleFunc("/vm/", func(w http.ResponseWriter, r *http.Request) {
		path := strings.TrimPrefix(r.URL.Path, "/vm")
		if !allowedVMPath(path) {
			http.Error(w, "not found", http.StatusNotFound)
			return
		}
		if r.Method != http.MethodGet && r.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		next := r.Clone(r.Context())
		next.URL.Path = path
		next.URL.RawPath = ""
		proxy.ServeHTTP(w, next)
	})

	server := &http.Server{Addr: *listenAddr, Handler: mux}
	log.Printf("center-proxy listening on https://%s", *listenAddr)
	log.Fatal(server.ListenAndServeTLS(*certFile, *keyFile))
}
