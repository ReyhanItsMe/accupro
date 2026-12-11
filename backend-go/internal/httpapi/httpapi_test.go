package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type fakeInvoker struct {
	cmd  string
	args string
	err  error
}

func (f *fakeInvoker) Invoke(cmd string, raw []byte) ([]byte, error) {
	f.cmd, f.args = cmd, string(raw)
	if f.err != nil {
		return nil, f.err
	}
	return []byte(`{"ok":true}`), nil
}

const token = "0123456789abcdef0123456789abcdef"

func post(h http.Handler, body, tok string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/api/invoke", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if tok != "" {
		req.Header.Set(TokenHeader, tok)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestRejectsMissingOrWrongToken(t *testing.T) {
	inv := &fakeInvoker{}
	h := Handler(inv, token)
	if rec := post(h, `{"cmd":"shop.settings","args":{}}`, ""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("tanpa token: status %d", rec.Code)
	}
	if rec := post(h, `{"cmd":"shop.settings","args":{}}`, token[:31]+"X"); rec.Code != http.StatusUnauthorized {
		t.Fatalf("token salah: status %d", rec.Code)
	}
	if inv.cmd != "" {
		t.Fatal("perintah tidak boleh dijalankan tanpa token")
	}
}

func TestValidTokenInvokesEngine(t *testing.T) {
	inv := &fakeInvoker{}
	rec := post(Handler(inv, token), `{"cmd":"shop.settings","args":{"a":1}}`, token)
	if rec.Code != http.StatusOK || rec.Body.String() != `{"ok":true}` {
		t.Fatalf("status %d body %s", rec.Code, rec.Body.String())
	}
	if inv.cmd != "shop.settings" || inv.args != `{"a":1}` {
		t.Fatalf("perintah salah: %q %q", inv.cmd, inv.args)
	}
	if rec.Header().Get("Cache-Control") != "no-store" {
		t.Fatal("respons harus no-store")
	}
}

func TestEngineErrorMapsToCode(t *testing.T) {
	inv := &fakeInvoker{err: errors.New("VALIDATION: nominal kosong")}
	rec := post(Handler(inv, token), `{"cmd":"x"}`, token)
	var body map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusBadRequest || body["code"] != "VALIDATION" {
		t.Fatalf("status %d body %v", rec.Code, body)
	}
}

func TestRejectsBadMethodPathAndBody(t *testing.T) {
	h := Handler(&fakeInvoker{}, token)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/invoke", nil))
	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("GET: status %d", rec.Code)
	}
	rec = httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/other", strings.NewReader("{}"))
	req.Header.Set(TokenHeader, token)
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("path: status %d", rec.Code)
	}
	if rec := post(h, `{"cmd":""}`, token); rec.Code != http.StatusBadRequest {
		t.Fatalf("cmd kosong: status %d", rec.Code)
	}
	if rec := post(h, `not json`, token); rec.Code != http.StatusBadRequest {
		t.Fatalf("json rusak: status %d", rec.Code)
	}
}
