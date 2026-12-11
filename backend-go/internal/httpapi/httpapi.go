// Package httpapi melayani /api/invoke untuk aplikasi desktop.
// Hanya proses induk (Electron) yang mengetahui token, sehingga program lain di komputer yang sama tidak bisa memanggil backend.
package httpapi

import (
	"crypto/subtle"
	"encoding/json"
	"net/http"
	"strings"
)

// TokenHeader adalah header yang wajib dikirim proses induk pada setiap permintaan.
const TokenHeader = "X-AccuPro-Token"

const maxBody = 22 << 20

// Invoker adalah mesin pembukuan (dipenuhi oleh handlers.Engine).
type Invoker interface {
	Invoke(cmd string, raw []byte) ([]byte, error)
}

// Handler mengembalikan penangan HTTP. Permintaan tanpa token yang cocok ditolak dengan 401.
func Handler(inv Invoker, token string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		if r.URL.Path != "/api/invoke" {
			http.Error(w, "not found", http.StatusNotFound)
			return
		}
		if r.Method != http.MethodPost {
			w.Header().Set("Allow", http.MethodPost)
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		if !validToken(r.Header.Get(TokenHeader), token) {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, maxBody)
		defer r.Body.Close()
		var req struct {
			Cmd  string          `json:"cmd"`
			Args json.RawMessage `json:"args"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Cmd == "" || len(req.Cmd) > 80 {
			http.Error(w, "invalid request", http.StatusBadRequest)
			return
		}
		value, err := inv.Invoke(req.Cmd, req.Args)
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		if err != nil {
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": err.Error(), "code": strings.Split(err.Error(), ":")[0]})
			return
		}
		_, _ = w.Write(value)
	})
}

func validToken(got, want string) bool {
	if want == "" || len(got) != len(want) {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(got), []byte(want)) == 1
}
