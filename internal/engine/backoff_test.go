package engine

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/nilum-br/teia/internal/model"
	"github.com/nilum-br/teia/internal/source"
	"github.com/nilum-br/teia/internal/source/query"
)

// While teia waits as a backend asked, the map keeps the calls it knew
// without their numbers, says they are retained and why, and drops them after
// the retention like for any other failure. Nothing becomes a measured zero.
func TestWaitingForABackendNeverLooksFresh(t *testing.T) {
	for _, dialect := range []query.Dialect{query.Prometheus, query.Loki} {
		t.Run(string(dialect), func(t *testing.T) {
			var refuse atomic.Bool
			var asked atomic.Int64
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				asked.Add(1)
				if refuse.Load() {
					w.Header().Set("Retry-After", "120")
					http.Error(w, "too many requests", http.StatusTooManyRequests)
					return
				}
				fmt.Fprint(w, `{"status":"success","data":{"resultType":"vector","result":[{"metric":{"src":"web","dst":"orders"},"value":[0,"7"]}]}}`)
			}))
			defer srv.Close()
			clock := time.Date(2026, 10, 15, 12, 0, 0, 0, time.UTC)
			src := query.New("calls", query.Config{Dialect: dialect, URL: srv.URL, Query: "calls", From: "src", To: "dst"})
			e := New([]source.Source{src}, Options{Retention: time.Minute}, quiet())
			e.now = func() time.Time { return clock }

			first := e.Refresh(context.Background())
			if len(first.Edges) != 1 || first.Edges[0].RequestRate != 7 {
				t.Fatalf("first round: %+v", first.Edges)
			}
			refuse.Store(true)
			for round, why := range []string{"HTTP 429, waiting until", "not asked: the backend answered HTTP 429"} {
				clock = clock.Add(20 * time.Second)
				s := e.Refresh(context.Background())
				status := s.Sources[0]
				if status.State != model.SourceError || !status.Retained || !status.LastSuccessAt.Equal(first.GeneratedAt) || !strings.Contains(status.Message, why) {
					t.Errorf("waiting, round %d: status %+v; want an error with %q and the time of the last answer", round+1, status, why)
				}
				if len(s.Edges) != 1 || s.Edges[0].RequestRate != 0 || len(s.Edges[0].Evidence) != 1 {
					t.Fatalf("waiting, round %d: want the call without its old rate: %+v", round+1, s.Edges)
				}
				if ev := s.Edges[0].Evidence[0]; !ev.Retained || !ev.CollectedAt.Equal(first.GeneratedAt) {
					t.Errorf("waiting, round %d: the evidence looks fresh: %+v", round+1, ev)
				}
			}
			if n := asked.Load(); n != 2 {
				t.Errorf("the backend got %d queries, want the first round's and the refused one", n)
			}
			clock = clock.Add(2 * time.Minute)
			if s := e.Refresh(context.Background()); len(s.Edges) != 0 || s.Sources[0].Retained {
				t.Errorf("past the retention the source must contribute nothing: %+v %+v", s.Edges, s.Sources[0])
			}
		})
	}
}
