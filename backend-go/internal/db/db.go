package db

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sync"

	_ "modernc.org/sqlite"
)

const magic = "ACCGODB21!"
const maxImage = 150 << 20

// Store keeps the SQLite image only in memory; disk receives only AES-GCM ciphertext.
// This is NOT SQLCipher and cannot read an old SQLCipher database: import a v0.20
// portable backup instead. Never open an old sqlite3 file with modernc.org/sqlite.
type Store struct {
	mu     sync.Mutex
	DB     *sql.DB
	path   string
	key    [32]byte
	failed bool // refuse all subsequent calls if the encrypted checkpoint could not be written
}

func New(dir string, rawKey []byte) (*Store, error) {
	if len(rawKey) != 32 {
		return nil, errors.New("expected 32-byte database key")
	}
	if err := os.MkdirAll(dir, 0700); err != nil {
		return nil, err
	}
	if err := os.Chmod(dir, 0700); err != nil {
		return nil, err
	}
	// Do not create a new blank database alongside the old one, masking user data.
	for _, old := range []string{"accupro.sqlite3", "accounting.sqlite3"} {
		if _, err := os.Stat(filepath.Join(dir, old)); err == nil {
			return nil, fmt.Errorf("existing %s needs encrypted portable export from v0.20 first; no data was modified", old)
		} else if !os.IsNotExist(err) {
			return nil, err
		}
	}
	s := &Store{path: filepath.Join(dir, "accupro-go-v21.enc")}
	copy(s.key[:], rawKey)
	s.DB, _ = sql.Open("sqlite", "file:accupro-go-memory?mode=memory&cache=private")
	s.DB.SetMaxOpenConns(1)
	s.DB.SetMaxIdleConns(1)
	if err := s.DB.Ping(); err != nil {
		return nil, err
	}
	image, err := os.ReadFile(s.path)
	if err == nil {
		var plain []byte
		plain, err = Open(s.key[:], magic, image)
		if err != nil {
			return nil, fmt.Errorf("cannot decrypt database; do not clear app data: %w", err)
		}
		if len(plain) > maxImage {
			return nil, errors.New("database too large")
		}
		if err = s.deserialize(plain); err != nil {
			return nil, err
		}
	} else if !os.IsNotExist(err) {
		return nil, err
	}
	if err = s.backupBeforeV16(image); err != nil {
		return nil, fmt.Errorf("pre-migration backup failed; original database untouched: %w", err)
	}
	if err = s.Migrate(); err != nil {
		return nil, err
	}
	if err = s.Persist(); err != nil {
		return nil, err
	}
	return s, nil
}
func (s *Store) Close() error { return s.DB.Close() }

// backupBeforeV16 copies the encrypted file exactly as it was before the first v16 migration.
// It runs only for an existing database below schema 16 and never overwrites an existing backup,
// so a failed upgrade can be undone by restoring this file.
func (s *Store) backupBeforeV16(image []byte) error {
	if image == nil {
		return nil
	}
	var version int
	if err := s.DB.QueryRow("PRAGMA user_version").Scan(&version); err != nil {
		return err
	}
	if version >= 16 {
		return nil
	}
	bak := s.path + ".pre-v16.bak"
	if _, err := os.Stat(bak); err == nil {
		return nil
	} else if !os.IsNotExist(err) {
		return err
	}
	return Atomic(bak, image)
}

// Deserialize uses sqlite3_malloc64 in modernc/sqlite v1.57+; older releases
// allocated in TLS and could double-free when an upgraded schema resized it.
func (s *Store) deserialize(data []byte) error {
	conn, err := s.DB.Conn(context.Background())
	if err != nil {
		return err
	}
	defer conn.Close()
	return conn.Raw(func(raw any) error { return raw.(interface{ Deserialize([]byte) error }).Deserialize(data) })
}
func (s *Store) Serialize() ([]byte, error) {
	conn, err := s.DB.Conn(context.Background())
	if err != nil {
		return nil, err
	}
	defer conn.Close()
	var out []byte
	err = conn.Raw(func(raw any) (e error) { out, e = raw.(interface{ Serialize() ([]byte, error) }).Serialize(); return e })
	return out, err
}
func (s *Store) Persist() error {
	b, err := s.Serialize()
	if err != nil {
		return err
	}
	if len(b) > maxImage {
		return errors.New("database too large")
	}
	sealed, err := Seal(s.key[:], magic, b)
	if err != nil {
		return err
	}
	return Atomic(s.path, sealed)
}
func (s *Store) WithLock(fn func() (any, error), mutate bool) (any, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.failed {
		return nil, errors.New("database persistence previously failed; restart and recover before continuing")
	}
	result, callErr := fn()
	if mutate {
		if err := s.Persist(); err != nil {
			s.failed = true
			return nil, fmt.Errorf("database checkpoint failed; app halted: %w", err)
		}
	}
	if callErr != nil {
		return nil, callErr
	}
	return result, nil
}
func (s *Store) Key() []byte { return append([]byte(nil), s.key[:]...) }
func (s *Store) Dir() string { return filepath.Dir(s.path) }
func RandomKeyFile(dir string) ([]byte, error) {
	if err := os.MkdirAll(dir, 0700); err != nil {
		return nil, err
	}
	p := filepath.Join(dir, ".dev_go_key_hex")
	if b, err := os.ReadFile(p); err == nil {
		if len(b) != 64 {
			return nil, errors.New("invalid development key")
		}
		k, e := hex.DecodeString(string(b))
		return k, e
	} else if !os.IsNotExist(err) {
		return nil, err
	}
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return nil, err
	}
	f, err := os.OpenFile(p, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if err != nil {
		return nil, err
	}
	_, e := f.WriteString(hex.EncodeToString(b))
	if e == nil {
		e = f.Sync()
	}
	closeErr := f.Close()
	if e != nil {
		return nil, e
	}
	if closeErr != nil {
		return nil, closeErr
	}
	return b, nil
}
func Seal(key []byte, ad string, plain []byte) ([]byte, error) {
	c, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	a, err := cipher.NewGCM(c)
	if err != nil {
		return nil, err
	}
	n := make([]byte, a.NonceSize())
	if _, err = rand.Read(n); err != nil {
		return nil, err
	}
	out := append([]byte(ad), n...)
	return a.Seal(out, n, plain, []byte(ad)), nil
}
func Open(key []byte, ad string, blob []byte) ([]byte, error) {
	c, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	a, err := cipher.NewGCM(c)
	if err != nil {
		return nil, err
	}
	if len(blob) < len(ad)+a.NonceSize()+a.Overhead() || string(blob[:len(ad)]) != ad {
		return nil, errors.New("unsupported or damaged encrypted format")
	}
	return a.Open(nil, blob[len(ad):len(ad)+a.NonceSize()], blob[len(ad)+a.NonceSize():], []byte(ad))
}
func Atomic(path string, data []byte) error {
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	f, err := os.CreateTemp(dir, ".accu-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	if err = f.Chmod(0600); err != nil {
		f.Close()
		return err
	}
	_, err = f.Write(data)
	if err == nil {
		err = f.Sync()
	}
	if e := f.Close(); err == nil {
		err = e
	}
	if err != nil {
		return err
	}
	if err = os.Rename(f.Name(), path); err != nil {
		return err
	}
	d, err := os.Open(dir)
	if err != nil {
		return err
	}
	defer d.Close()
	return d.Sync()
}
