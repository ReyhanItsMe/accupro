package main

import (
	"accupro/backend/internal/models"
	"accupro/backend/internal/services"
	"crypto/ed25519"
	"encoding/hex"
	"flag"
	"fmt"
	"github.com/google/uuid"
	"log"
	"os"
	"strconv"
	"strings"
	"time"
)

func main() {
	device := flag.String("device", "", "AP-XXXXXXXX")
	days := flag.Int64("days", 30, "days")
	extend := flag.Int64("extend-from", 0, "UNIX timestamp")
	flag.Parse()
	if len(*device) != 11 || !strings.HasPrefix(*device, "AP-") || *days < 1 || *days > 366 {
		log.Fatal("device or days invalid")
	}
	b, e := os.ReadFile(".license_private.key")
	if e != nil {
		log.Fatal(e)
	}
	seed, e := hex.DecodeString(strings.TrimSpace(string(b)))
	if e != nil || len(seed) != 32 {
		log.Fatal("invalid private key")
	}
	data, _ := os.ReadFile("issued_licenses.csv")
	var previousExpiry, issued int64
	for i, line := range strings.Split(strings.TrimSpace(string(data)), "\n") {
		if i == 0 || line == "" {
			continue
		}
		fields := strings.Split(line, ",")
		if len(fields) != 5 {
			log.Fatal("CSV rusak")
		}
		if fields[1] == *device {
			n, e := strconv.ParseInt(fields[2], 10, 64)
			if e != nil {
				log.Fatal(e)
			}
			issued = max(issued, n)
			n, e = strconv.ParseInt(fields[3], 10, 64)
			if e != nil {
				log.Fatal(e)
			}
			previousExpiry = max(previousExpiry, n)
		}
	}
	now := time.Now().UTC().Unix()
	issued = max(now, issued+1)
	if issued > now+300 {
		log.Fatal("terlalu banyak lisensi dalam 5 menit")
	}
	expires := max(now, previousExpiry, *extend) + *days*86400
	p := models.LicensePayload{LicenseID: uuid.NewString(), DeviceID: *device, Plan: "MONTHLY", IssuedAt: issued, ExpiresAt: expires}
	token, e := services.LicenseSign(p, ed25519.NewKeyFromSeed(seed))
	if e != nil {
		log.Fatal(e)
	}
	f, e := os.OpenFile("issued_licenses.csv", os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0600)
	if e != nil {
		log.Fatal(e)
	}
	if len(data) == 0 {
		fmt.Fprintln(f, "license_id,device_id,issued_at,expires_at,plan")
	}
	fmt.Fprintf(f, "%s,%s,%d,%d,%s\n", p.LicenseID, p.DeviceID, p.IssuedAt, p.ExpiresAt, p.Plan)
	if e = f.Sync(); e != nil {
		log.Fatal(e)
	}
	f.Close()
	fmt.Printf("Token: %s\nKedaluwarsa WIB: %s\n", token, time.Unix(expires, 0).In(time.FixedZone("WIB", 7*3600)).Format(time.RFC3339))
}
