package tempo

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/nilum-br/teia/internal/source/promapi"
)

// clock is the time src waits by: it stands still until something sleeps.
type clock struct {
	mu sync.Mutex
	at time.Time
}

func (c *clock) advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.at = c.at.Add(d)
}

func fakeClock(src *Source) *clock {
	c := &clock{at: time.Date(2026, 10, 15, 12, 0, 0, 0, time.UTC)}
	src.backoff.Now = func() time.Time {
		c.mu.Lock()
		defer c.mu.Unlock()
		return c.at
	}
	src.backoff.Sleep = func(_ context.Context, d time.Duration) error {
		c.advance(d)
		return nil
	}
	return c
}

// A Tempo over its limits answers one of the first four searches with 429 and
// a minute's Retry-After. Nothing else is sent, not even to fetch the traces
// the other three found, so the round fails and the engine keeps the last
// topology. Once the wait is over, the services not searched come first.
func TestNothingIsSentAfterTempoAsksToWait(t *testing.T) {
	p := &platform{services: 8, delay: 50 * time.Millisecond, refusing: map[string]bool{"s1": true}}
	srv := p.serve()
	defer srv.Close()
	src := New("tempo", Config{URL: srv.URL, MaxTraces: 4})
	clock := fakeClock(src)

	_, err := src.Discover(context.Background())
	var wait *promapi.BackoffError
	if !errors.As(err, &wait) {
		t.Fatalf("err = %v; want a failure that says Tempo asked to wait", err)
	}
	if got := strings.Join(sortedServices(p.searched), " "); got != "s0 s1 s2 s3" || len(p.fetched) != 0 {
		t.Errorf("searched %s and fetched %d traces; want nothing after the refusal", got, len(p.fetched))
	}
	clock.advance(time.Minute)
	if got := strings.Join(p.round(t, src), " "); got != "s4 s5 s6 s7" {
		t.Errorf("after the wait searched %s, want s4 s5 s6 s7", got)
	}
}

// A wait of a second only slows the round down: the refused search is lost
// like any failed one, and the rest of the sample is kept.
func TestAShortWaitKeepsTheSample(t *testing.T) {
	p := &platform{services: 6, refusing: map[string]bool{"s1": true}, retryAfter: "1"}
	srv := p.serve()
	defer srv.Close()
	src := New("tempo", Config{URL: srv.URL, MaxTraces: 6})
	fakeClock(src)
	searched, obs := p.roundWithin(t, src, 0)
	if strings.Join(searched, " ") != "s0 s1 s2 s3 s4 s5" || len(obs.Nodes) != 5 {
		t.Errorf("searched %v and found %d services; want all six searched and five found", searched, len(obs.Nodes))
	}
	if !obs.Degraded || !strings.Contains(obs.Message, "1 of 6 searches failed, first searching traces of s1: HTTP 429") {
		t.Errorf("want a degraded round naming the refused search: %v %q", obs.Degraded, obs.Message)
	}
}

func TestRoundsDoNotReachATempoThatAskedToWait(t *testing.T) {
	asked := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		asked++
		w.Header().Set("Retry-After", "60")
		http.Error(w, "too many requests", http.StatusTooManyRequests)
	}))
	defer srv.Close()
	src := New("tempo", Config{URL: srv.URL})
	for round := range 3 {
		_, err := src.Discover(context.Background())
		var wait *promapi.BackoffError
		if !errors.As(err, &wait) || wait.Sent != (round == 0) {
			t.Fatalf("round %d: %v; want one request refused and the others not sent", round+1, err)
		}
	}
	if asked != 1 {
		t.Errorf("Tempo got %d requests, want 1", asked)
	}
}

// Another cluster's round can be refused between this round's list of
// services and its searches. Nothing was searched, so the round fails (the
// engine keeps the last topology) instead of reporting a map without calls,
// and the services it could not ask about come first next time.
func TestSearchesNotSentAreNotAnEmptySample(t *testing.T) {
	p := &platform{services: 8}
	inner := p.serve()
	defer inner.Close()
	var src *Source
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/api/v2/search/tag/") {
			_ = src.backoff.Refused(&http.Response{StatusCode: http.StatusServiceUnavailable,
				Header: http.Header{"Retry-After": {"60"}}, Body: http.NoBody})
		}
		inner.Config.Handler.ServeHTTP(w, r)
	}))
	defer srv.Close()
	src = New("tempo", Config{URL: srv.URL, MaxTraces: 4})
	src.next = 2

	_, err := src.Discover(context.Background())
	var wait *promapi.BackoffError
	if !errors.As(err, &wait) || wait.Sent {
		t.Fatalf("err = %v; want a failure saying Tempo was not asked", err)
	}
	if len(p.searched) != 0 || src.next != 2 {
		t.Errorf("searched %v and moved on to service %d; want no search and the same place", p.searched, src.next)
	}
}

// A trace refused while fetching leaves the others: the round is partial and
// says so, and a round that got none fails.
func TestRefusedTraceFetches(t *testing.T) {
	for _, c := range []struct {
		name    string
		refuse  string
		wantErr bool
	}{
		{"one", "t2", false},
		{"every", "t", true},
	} {
		t.Run(c.name, func(t *testing.T) {
			got := make(chan struct{})
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				id := strings.TrimPrefix(r.URL.Path, "/api/v2/traces/")
				switch {
				case strings.HasPrefix(r.URL.Path, "/api/v2/search/tag/"):
					fmt.Fprint(w, `{"tagValues":[{"value":"web"}]}`)
				case r.URL.Path == "/api/search":
					fmt.Fprint(w, `{"traces":[{"traceID":"t1"},{"traceID":"t2"}]}`)
				case strings.HasPrefix(id, c.refuse):
					if !c.wantErr {
						<-got // refuse only once the other fetch is on its way
					}
					w.Header().Set("Retry-After", "60")
					http.Error(w, "too many requests", http.StatusTooManyRequests)
				default:
					close(got)
					fmt.Fprint(w, trace)
				}
			}))
			defer srv.Close()
			obs, err := New("tempo", Config{URL: srv.URL}).Discover(context.Background())
			if (err != nil) != c.wantErr {
				t.Fatalf("err = %v, want an error: %v", err, c.wantErr)
			}
			if !c.wantErr && (!obs.Degraded || len(obs.Edges) == 0 || !strings.Contains(obs.Message, "1 of 2 traces could not be fetched")) {
				t.Errorf("want the edges of the other trace, degraded: %d edges, %v %q", len(obs.Edges), obs.Degraded, obs.Message)
			}
		})
	}
}
