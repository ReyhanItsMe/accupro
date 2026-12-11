// desktop_server adalah backend untuk aplikasi desktop (Windows dan Linux). Dijalankan oleh proses Electron.
//
// Masukan:
//   - ACCUPRO_DATA_DIR: folder data pengguna.
//   - ACCUPRO_TOKEN: token acak, minimal 32 karakter, dibuat Electron setiap kali aplikasi dibuka.
//   - Baris pertama stdin: kunci database 32 byte dalam hex. Electron menyimpannya terenkripsi dengan safeStorage.
//
// Keluaran:
//   - Baris "ACCUPRO_PORT=<port>" di stdout setelah server siap. Server hanya mendengar di 127.0.0.1.
//
// Server berhenti saat stdin ditutup, yaitu saat Electron keluar.
package main

import (
	"bufio"
	"encoding/hex"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"strings"
	"time"

	"accupro/backend/internal/handlers"
	"accupro/backend/internal/httpapi"
	"accupro/backend/internal/services"
)

func main() {
	dir := os.Getenv("ACCUPRO_DATA_DIR")
	token := os.Getenv("ACCUPRO_TOKEN")
	if dir == "" || len(token) < 32 {
		log.Fatal("ACCUPRO_DATA_DIR dan ACCUPRO_TOKEN (minimal 32 karakter) wajib diisi")
	}
	reader := bufio.NewReader(os.Stdin)
	line, err := reader.ReadString('\n')
	if err != nil && err != io.EOF {
		log.Fatal(err)
	}
	key, err := hex.DecodeString(strings.TrimSpace(line))
	if err != nil || len(key) != 32 {
		log.Fatal("kunci database tidak valid")
	}
	id, err := services.DevDeviceID(dir)
	if err != nil {
		log.Fatal(err)
	}
	engine, err := handlers.New(dir, id, key)
	if err != nil {
		log.Fatal(err)
	}
	defer engine.Store.Close()

	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		log.Fatal(err)
	}
	fmt.Printf("ACCUPRO_PORT=%d\n", ln.Addr().(*net.TCPAddr).Port)
	_ = os.Stdout.Sync()

	go func() {
		_, _ = io.Copy(io.Discard, reader)
		log.Print("proses induk berhenti; backend ditutup")
		_ = engine.Store.Close()
		os.Exit(0)
	}()

	srv := &http.Server{
		Handler:           httpapi.Handler(engine, token),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
	}
	log.Fatal(srv.Serve(ln))
}
