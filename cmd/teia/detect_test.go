package main

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/nilum-br/teia/internal/config"
	"github.com/nilum-br/teia/internal/source/query"
)

// tenantBackend answers like a multi-tenant Loki and Tempo: 401 without the
// tenant, as both do with authentication on.
func tenantBackend(t *testing.T) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Scope-OrgID") != "shop" {
			http.Error(w, "no org id", http.StatusUnauthorized)
			return
		}
		switch r.URL.Path {
		case "/loki/api/v1/labels":
			_, _ = io.WriteString(w, `{"status":"success","data":["app","namespace","service_name"]}`)
		default:
			_, _ = io.WriteString(w, `{"tagValues":[]}`)
		}
	}))
	t.Cleanup(srv.Close)
	return srv
}

func TestDetectSendsHeadersAndSuggestsThem(t *testing.T) {
	srv := tenantBackend(t)
	var tempo, loki headerFlag
	for _, err := range []error{tempo.Set("X-Scope-OrgID: shop"), loki.Set("X-Scope-OrgID: shop"), loki.Set("Authorization: Bearer s3cret")} {
		if err != nil {
			t.Fatal(err)
		}
	}
	t.Setenv("TEIA_LOKI_AUTHORIZATION", "Bearer from-env")
	var report strings.Builder
	out := detectSources(context.Background(), detectOptions{tempo: []string{srv.URL}, loki: []string{srv.URL}, tempoHeaders: tempo, lokiHeaders: loki}, &report)

	if strings.Contains(out+report.String(), "s3cret") {
		t.Fatalf("a credential was printed:\n%s\n%s", report.String(), out)
	}
	cfg, err := config.Parse([]byte(out))
	if err != nil {
		t.Fatalf("the suggestion is not a valid config: %v\n%s", err, out)
	}
	if len(cfg.Sources.Tempo) != 1 || cfg.Sources.Tempo[0].Headers["X-Scope-OrgID"] != "shop" {
		t.Errorf("tempo without its tenant:\n%s", out)
	}
	if len(cfg.Sources.Queries) != 1 {
		t.Fatalf("want one Loki query:\n%s", out)
	}
	q := cfg.Sources.Queries[0]
	if q.Headers["X-Scope-OrgID"] != "shop" || q.Headers["Authorization"] != "Bearer from-env" {
		t.Errorf("loki headers = %v", q.Headers)
	}
	if q.To != "app" || !strings.Contains(q.Query, query.DropPort) {
		t.Errorf("want callee app and the caller's port dropped, got to=%s query=%s", q.To, q.Query)
	}
}

func TestDetectLeavesOutWhatRefused(t *testing.T) {
	srv := tenantBackend(t)
	var report strings.Builder
	out := detectSources(context.Background(), detectOptions{tempo: []string{srv.URL}, loki: []string{srv.URL}}, &report)
	if strings.Contains(out, srv.URL) || strings.Contains(out, "queries:") {
		t.Errorf("suggested a source that refused teia:\n%s", out)
	}
	if _, err := config.Parse([]byte(out)); err != nil {
		t.Errorf("not a valid config: %v", err)
	}
	for _, want := range []string{"--tempo-header", "--loki-header"} {
		if !strings.Contains(report.String(), want) {
			t.Errorf("the report does not say how to pass the tenant (%s):\n%s", want, report.String())
		}
	}
}

func TestHeaderFlagNeverEchoesItsValue(t *testing.T) {
	for _, bad := range []string{"Bearer-s3cret", "Authorization s3cret", ": s3cret", "Authorization:"} {
		var h headerFlag
		if err := h.Set(bad); err == nil || strings.Contains(err.Error(), "s3cret") {
			t.Errorf("Set(%q) = %v", bad, err)
		}
	}
}
