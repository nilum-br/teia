package promapi

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

// maxBackoff bounds how long one answer keeps teia from asking again: a
// mistaken Retry-After of a day must not blind the map for a day.
const maxBackoff = 5 * time.Minute

// maxPause is the longest wait a request sits out itself, when the round has
// time for it. Failing a round over a rate limiter's "try again in a second"
// would lose more of the map than slowing down does.
const maxPause = 5 * time.Second

// BackoffError means the backend answered 429 or 503 with Retry-After, now or
// to an earlier request, and teia does not ask again before Until.
type BackoffError struct {
	Status int
	Until  time.Time
	// Sent is false when the request never left: the backend had already
	// asked for a wait, so nothing is known about what it would answer.
	Sent   bool
	detail string
}

func (e *BackoffError) Error() string {
	until := e.Until.UTC().Format(time.RFC3339)
	if !e.Sent {
		return fmt.Sprintf("not asked: the backend answered HTTP %d and asked teia to wait until %s", e.Status, until)
	}
	msg := fmt.Sprintf("HTTP %d, waiting until %s as the backend asked", e.Status, until)
	if e.detail != "" {
		msg += ": " + e.detail
	}
	return msg
}

// Backoff holds requests back while a backend's Retry-After lasts: a request
// sits out a short wait, and within a longer one it fails at once, so the
// engine treats the source like any other failing one until the wait is over.
type Backoff struct {
	// Now and Sleep are the clock; tests replace them.
	Now   func() time.Time
	Sleep func(context.Context, time.Duration) error

	mu     sync.Mutex
	until  time.Time
	status int
}

// backoffs has one entry per backend and credentials, shared by the clients of
// every source and cluster: a central backend that refuses one of them would
// refuse the others. It only grows with the configuration.
var backoffs sync.Map

// BackoffFor returns the Backoff every client of baseURL with these headers
// shares. The headers count because limits are usually per tenant.
func BackoffFor(baseURL string, headers map[string]string) *Backoff {
	lines := make([]string, 0, len(headers))
	for k, v := range headers {
		lines = append(lines, http.CanonicalHeaderKey(k)+"\x00"+v)
	}
	sort.Strings(lines)
	key := strings.TrimRight(baseURL, "/") + "\n" + strings.Join(lines, "\n")
	b, _ := backoffs.LoadOrStore(key, newBackoff())
	return b.(*Backoff)
}

func newBackoff() *Backoff { return &Backoff{Now: time.Now, Sleep: sleep} }

func sleep(ctx context.Context, d time.Duration) error {
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-t.C:
		return nil
	}
}

// Wait returns nil once the request may be sent. While the backend's wait
// lasts it blocks for up to maxPause, or returns a *BackoffError at once when
// the wait is longer than that or ends after ctx's deadline.
func (b *Backoff) Wait(ctx context.Context) error {
	for {
		b.mu.Lock()
		until, status := b.until, b.status
		b.mu.Unlock()
		left := until.Sub(b.Now())
		if left <= 0 {
			return nil
		}
		if deadline, ok := ctx.Deadline(); left > maxPause || ok && !until.Before(deadline) {
			return &BackoffError{Status: status, Until: until}
		}
		if err := b.Sleep(ctx, left); err != nil {
			return err
		}
	}
}

// Refused starts a wait and returns a *BackoffError when resp is a 429 or 503
// that asks for one; otherwise it returns nil and leaves the body unread.
func (b *Backoff) Refused(resp *http.Response) error {
	if resp.StatusCode != http.StatusTooManyRequests && resp.StatusCode != http.StatusServiceUnavailable {
		return nil
	}
	now := b.Now()
	wait := retryAfter(resp.Header, now)
	if wait == 0 {
		return nil
	}
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<10)) // only for the message
	until := now.Add(wait)
	b.mu.Lock()
	// Requests sent together are refused together: the longest wait counts.
	if until.After(b.until) {
		b.until, b.status = until, resp.StatusCode
	}
	b.mu.Unlock()
	return &BackoffError{Status: resp.StatusCode, Until: until, Sent: true, detail: truncate(strings.TrimSpace(string(body)), 300)}
}

// retryAfter reads Retry-After, in seconds or as an HTTP date, bounded by
// maxBackoff; zero without a wait. A date is compared with the answer's own
// Date, since the backend's clock may differ from teia's.
func retryAfter(h http.Header, now time.Time) time.Duration {
	v := strings.TrimSpace(h.Get("Retry-After"))
	if v == "" {
		return 0
	}
	if strings.Trim(v, "0123456789") == "" {
		seconds, err := strconv.ParseInt(v, 10, 64)
		if err != nil || seconds > int64(maxBackoff/time.Second) {
			return maxBackoff
		}
		return time.Duration(seconds) * time.Second
	}
	at, err := http.ParseTime(v)
	if err != nil {
		return 0
	}
	if sent, err := http.ParseTime(h.Get("Date")); err == nil {
		now = sent
	}
	return min(max(at.Sub(now), 0), maxBackoff)
}
