package promapi

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

var testNow = time.Date(2026, 10, 15, 12, 0, 0, 0, time.UTC)

func TestRetryAfter(t *testing.T) {
	date := func(at time.Time) string { return at.Format(http.TimeFormat) }
	cases := []struct {
		name, header, serverDate string
		want                     time.Duration
	}{
		{name: "missing"},
		{name: "seconds", header: "30", want: 30 * time.Second},
		{name: "spaces", header: " 30 ", want: 30 * time.Second},
		{name: "zero asks for no wait", header: "0"},
		{name: "negative is not a delay", header: "-5"},
		{name: "fraction is not a delay", header: "1.5"},
		{name: "text", header: "soon"},
		{name: "a day is bounded", header: "86400", want: maxBackoff},
		{name: "a number too large for an integer is bounded", header: "99999999999999999999999", want: maxBackoff},
		{name: "date", header: date(testNow.Add(45 * time.Second)), want: 45 * time.Second},
		{name: "date in the past", header: date(testNow.Add(-time.Minute))},
		{name: "a far date is bounded", header: date(testNow.AddDate(1, 0, 0)), want: maxBackoff},
		{
			// The backend's clock is an hour ahead: its own Date says the
			// wait is 45 seconds, not an hour and 45 seconds.
			name:   "date from a backend with another clock",
			header: date(testNow.Add(time.Hour + 45*time.Second)), serverDate: date(testNow.Add(time.Hour)),
			want: 45 * time.Second,
		},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			h := http.Header{}
			if c.header != "" {
				h.Set("Retry-After", c.header)
			}
			if c.serverDate != "" {
				h.Set("Date", c.serverDate)
			}
			if got := retryAfter(h, testNow); got != c.want {
				t.Errorf("retryAfter = %s, want %s", got, c.want)
			}
		})
	}
}

// refusing answers with status and, when set, Retry-After; status 200 answers
// an empty vector. It counts the queries that reached it.
type refusing struct {
	status     atomic.Int64
	retryAfter atomic.Value
	asked      atomic.Int64
}

func (s *refusing) set(status int, retryAfter string) {
	s.status.Store(int64(status))
	s.retryAfter.Store(retryAfter)
}

func (s *refusing) serve(t *testing.T) string {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		s.asked.Add(1)
		if v, _ := s.retryAfter.Load().(string); v != "" {
			w.Header().Set("Retry-After", v)
		}
		if status := int(s.status.Load()); status != http.StatusOK {
			http.Error(w, "too many requests", status)
			return
		}
		_, _ = w.Write([]byte(`{"status":"success","data":{"resultType":"vector","result":[]}}`))
	}))
	t.Cleanup(srv.Close)
	return srv.URL
}

func TestClientWaitsAsLongAsTheBackendAsks(t *testing.T) {
	for _, status := range []int{http.StatusTooManyRequests, http.StatusServiceUnavailable} {
		t.Run(http.StatusText(status), func(t *testing.T) {
			backend := &refusing{}
			backend.set(status, "60")
			clock := testNow
			c := New(backend.serve(t), "/api/v1/query", nil)
			c.backoff.Now = func() time.Time { return clock }
			query := func() error {
				_, err := c.Query(context.Background(), "up")
				return err
			}

			var wait *BackoffError
			if err := query(); !errors.As(err, &wait) || !wait.Sent || wait.Status != status || !wait.Until.Equal(testNow.Add(time.Minute)) {
				t.Fatalf("first answer: %v; want a wait until a minute later", err)
			}
			if !strings.Contains(wait.Error(), "too many requests") || !strings.Contains(wait.Error(), "2026-10-15T12:01:00Z") {
				t.Errorf("the message must say what the backend answered and until when teia waits: %v", wait)
			}
			// The backend is well again, but asked for a minute.
			backend.set(http.StatusOK, "")
			clock = testNow.Add(50 * time.Second)
			if err := query(); !errors.As(err, &wait) || wait.Sent || wait.Status != status {
				t.Fatalf("within the wait: %v; want a query that was not sent", err)
			}
			if n := backend.asked.Load(); n != 1 {
				t.Fatalf("the backend got %d queries within the wait it asked for, want only the first", n)
			}
			clock = testNow.Add(time.Minute)
			if err := query(); err != nil {
				t.Fatalf("after the wait: %v", err)
			}
			if n := backend.asked.Load(); n != 2 {
				t.Fatalf("the backend got %d queries, want 2", n)
			}
		})
	}
}

// Without a usable Retry-After, or with another status, the next query is sent
// as before.
func TestClientOnlyWaitsWhenAsked(t *testing.T) {
	for _, c := range []struct {
		name, retryAfter string
		status           int
	}{
		{"429 without Retry-After", "", http.StatusTooManyRequests},
		{"503 without Retry-After", "", http.StatusServiceUnavailable},
		{"503 that asks for no wait", "0", http.StatusServiceUnavailable},
		{"500 with Retry-After", "60", http.StatusInternalServerError},
	} {
		t.Run(c.name, func(t *testing.T) {
			backend := &refusing{}
			backend.set(c.status, c.retryAfter)
			client := New(backend.serve(t), "/api/v1/query", nil)
			var wait *BackoffError
			for range 2 {
				if _, err := client.Query(context.Background(), "up"); err == nil || errors.As(err, &wait) {
					t.Fatalf("err = %v; want the plain failure", err)
				}
			}
			if n := backend.asked.Load(); n != 2 {
				t.Errorf("the backend got %d queries, want 2", n)
			}
		})
	}
}

// Every cluster on a central backend has its own client. One refusal holds
// them all back, but not another tenant, whose limits are its own.
func TestClientsOfOneBackendWaitTogether(t *testing.T) {
	backend := &refusing{}
	backend.set(http.StatusTooManyRequests, "60")
	url := backend.serve(t)
	tenant := func(name string) *Client {
		return New(url, "/api/v1/query", map[string]string{"X-Scope-OrgID": name})
	}
	if _, err := tenant("a").Query(context.Background(), "up"); err == nil {
		t.Fatal("want a refusal")
	}
	backend.set(http.StatusOK, "")
	var wait *BackoffError
	same := New(url+"/", "/api/v1/query", map[string]string{"x-scope-orgid": "a"})
	if _, err := same.Query(context.Background(), "up"); !errors.As(err, &wait) || wait.Sent {
		t.Errorf("another client of the same backend and tenant: %v; want it to wait too", err)
	}
	if _, err := tenant("b").Query(context.Background(), "up"); err != nil {
		t.Errorf("another tenant: %v; want its query sent", err)
	}
}

// Queries already on their way when the backend refused may come back later
// with a shorter wait. They do not shorten the longer one.
func TestALaterAnswerDoesNotShortenTheWait(t *testing.T) {
	b := &Backoff{Now: func() time.Time { return testNow }}
	refuse(b, "60")
	refuse(b, "5")
	var wait *BackoffError
	if err := b.Wait(context.Background()); !errors.As(err, &wait) || !wait.Until.Equal(testNow.Add(time.Minute)) {
		t.Errorf("err = %v; want the wait of a minute", err)
	}
}

func refuse(b *Backoff, retryAfter string) {
	h := http.Header{}
	h.Set("Retry-After", retryAfter)
	_ = b.Refused(&http.Response{StatusCode: http.StatusTooManyRequests, Header: h, Body: http.NoBody})
}

// A rate limiter that says "in 3 seconds" slows the round down instead of
// failing it, unless the round would end first.
func TestAShortWaitIsSatOutWithinTheRound(t *testing.T) {
	clock := testNow
	var slept []time.Duration
	b := &Backoff{Now: func() time.Time { return clock }, Sleep: func(_ context.Context, d time.Duration) error {
		slept = append(slept, d)
		clock = clock.Add(d)
		return nil
	}}
	refuse(b, "3")
	var wait *BackoffError
	tight, cancel := context.WithDeadline(context.Background(), testNow.Add(2*time.Second))
	defer cancel()
	if err := b.Wait(tight); !errors.As(err, &wait) || len(slept) != 0 {
		t.Fatalf("a round that ends before the wait: err = %v, slept %v; want an error at once", err, slept)
	}
	if err := b.Wait(context.Background()); err != nil || len(slept) != 1 || slept[0] != 3*time.Second {
		t.Fatalf("err = %v, slept %v; want one pause of 3 seconds", err, slept)
	}
	if err := b.Wait(context.Background()); err != nil || len(slept) != 1 {
		t.Fatalf("after the wait: err = %v, slept %v; want the request sent", err, slept)
	}
}

func TestAPauseEndsWithTheRound(t *testing.T) {
	b := newBackoff()
	refuse(b, "4")
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if err := b.Wait(ctx); !errors.Is(err, context.Canceled) {
		t.Errorf("err = %v, want the cancellation", err)
	}
}
