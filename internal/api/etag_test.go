package api

import (
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/nilum-br/teia/internal/model"
)

// A page or dashboard that already holds a round is told so instead of being
// sent the same megabytes again, and never keeps a round past the next one.
func TestAnswersOfARoundRevalidate(t *testing.T) {
	for _, path := range []string{"snapshot", "graph", "grafana/nodes", "grafana/edges", "findings"} {
		t.Run(path, func(t *testing.T) {
			eng := newFakeEngine()
			eng.snap.Nodes = []model.Node{{ID: strings.Repeat("orders", 1000)}} // large enough to gzip
			h := Handler(eng, Options{})
			path := "/api/v1/" + path
			first := get(h, path, nil)
			tag := first.Header().Get("ETag")
			if first.Code != http.StatusOK || !strings.HasPrefix(tag, `W/"`) {
				t.Fatalf("status %d, ETag %q", first.Code, tag)
			}
			if cc := first.Header().Get("Cache-Control"); cc != "private, no-cache" {
				t.Errorf("Cache-Control = %q: the map must be asked for again, and kept out of shared caches", cc)
			}
			if zipped := get(h, path, map[string]string{"Accept-Encoding": "gzip"}); zipped.Header().Get("ETag") != tag || zipped.Header().Get("Content-Encoding") != "gzip" {
				t.Errorf("gzipped answer of the same round: %v, want ETag %s", zipped.Header(), tag)
			}
			for _, have := range []string{tag, strings.TrimPrefix(tag, "W/"), `"other", ` + tag, "*"} {
				again := get(h, path, map[string]string{"If-None-Match": have, "Accept-Encoding": "gzip"})
				if again.Code != http.StatusNotModified || again.Body.Len() != 0 {
					t.Errorf("If-None-Match %s: status %d with %d bytes, want an empty 304", have, again.Code, again.Body.Len())
				}
				if again.Header().Get("ETag") != tag || again.Header().Get("Content-Encoding") != "" {
					t.Errorf("304 headers: %v", again.Header())
				}
			}
			eng.snap.Round++
			eng.snap.GeneratedAt = eng.snap.GeneratedAt.Add(30 * time.Second)
			next := get(h, path, map[string]string{"If-None-Match": tag})
			if next.Code != http.StatusOK || next.Header().Get("ETag") == tag || next.Body.Len() == 0 {
				t.Errorf("next round: status %d, ETag %q, %d bytes; want the new answer", next.Code, next.Header().Get("ETag"), next.Body.Len())
			}
		})
	}
}

// Holding a round is no way around the token, and clusters do not share tags.
func TestRevalidationKeepsAuthAndClustersApart(t *testing.T) {
	east, west := newFakeEngine(), newFakeEngine()
	west.snap.Nodes = []model.Node{{ID: "billing"}}
	h := Clusters([]Cluster{{Name: "east", Engine: east}, {Name: "west", Engine: west}}, Options{Token: "secret"})
	auth := map[string]string{"Authorization": "Bearer secret"}
	tag := get(h, "/api/v1/snapshot?cluster=east", auth).Header().Get("ETag")
	if rec := get(h, "/api/v1/snapshot?cluster=east", map[string]string{"If-None-Match": tag}); rec.Code != http.StatusUnauthorized {
		t.Errorf("without the token: status %d, want 401", rec.Code)
	}
	auth["If-None-Match"] = tag
	if rec := get(h, "/api/v1/snapshot?cluster=west", auth); rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "billing") {
		t.Errorf("another cluster's snapshot: status %d, want its own 200", rec.Code)
	}
}
