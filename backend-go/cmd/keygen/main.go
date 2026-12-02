package main

import (
	"crypto/ed25519"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"log"
	"os"
)

func main() {
	f, e := os.OpenFile(".license_private.key", os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if e != nil {
		log.Fatal(e)
	}
	pub, priv, e := ed25519.GenerateKey(rand.Reader)
	if e != nil {
		f.Close()
		log.Fatal(e)
	}
	_, e = f.WriteString(hex.EncodeToString(priv.Seed()))
	if e == nil {
		e = f.Sync()
	}
	if x := f.Close(); e == nil {
		e = x
	}
	if e != nil {
		log.Fatal(e)
	}
	fmt.Printf("Private seed tersimpan. JANGAN bagikan.\nACCU_PUBLIC_KEY_HEX=%s\n", hex.EncodeToString(pub))
}
