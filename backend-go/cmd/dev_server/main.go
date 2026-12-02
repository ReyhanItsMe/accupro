package main

import (
	"accupro/backend/internal/db"
	"accupro/backend/internal/handlers"
	"accupro/backend/internal/services"
	"encoding/hex"
	"encoding/json"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

func main() {
	dir := os.Getenv("ACCUPRO_DEV_DATA_DIR")
	if dir == "" {
		home, e := os.UserHomeDir()
		if e != nil {
			log.Fatal(e)
		}
		dir = filepath.Join(home, ".accupro-go-dev")
	}
	key, e := db.RandomKeyFile(dir)
	if e != nil {
		log.Fatal(e)
	}
	id, e := services.DevDeviceID(dir)
	if e != nil {
		log.Fatal(e)
	}
	public := os.Getenv("ACCU_PUBLIC_KEY_HEX")
	engine, e := handlers.New(dir, id, key, public)
	if e != nil {
		log.Fatal(e)
	}
	defer engine.Store.Close()
	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" && origin != "http://127.0.0.1:5173" && origin != "http://localhost:5173" {
			http.Error(w, "origin denied", 403)
			return
		}
		w.Header().Set("Access-Control-Allow-Origin", origin)
		w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		w.Header().Set("Cache-Control", "no-store")
		if r.Method == "OPTIONS" {
			w.WriteHeader(204)
			return
		}
		if r.Method != "POST" || r.URL.Path != "/api/invoke" {
			http.Error(w, "not found", 404)
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, 22<<20)
		defer r.Body.Close()
		var req struct {
			Cmd  string          `json:"cmd"`
			Args json.RawMessage `json:"args"`
		}
		if e := json.NewDecoder(r.Body).Decode(&req); e != nil || len(req.Cmd) > 80 {
			http.Error(w, "invalid request", 400)
			return
		}
		value, e := engine.Invoke(req.Cmd, req.Args)
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		if e != nil {
			w.WriteHeader(400)
			json.NewEncoder(w).Encode(map[string]string{"error": e.Error(), "code": strings.Split(e.Error(), ":")[0]})
			return
		}
		w.Write(value)
	})
	srv := &http.Server{Handler: handler, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 30 * time.Second, WriteTimeout: 60 * time.Second}
	listener, e := net.Listen("tcp", "127.0.0.1:8080")
	if e != nil {
		log.Fatal(e)
	}
	log.Printf("AccuPro Go dev server on 127.0.0.1:8080 device %s (not an APK)", id)
	log.Fatal(srv.Serve(listener))
}

var _ = hex.EncodeToString
