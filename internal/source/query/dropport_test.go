package query

import (
	"regexp"
	"strings"
	"testing"

	"github.com/nilum-br/teia/internal/source/promapi"
)

func TestDropPort(t *testing.T) {
	parts := strings.Split(DropPort, `"`)
	re := regexp.MustCompile(parts[1]) // Loki uses the same regexp engine
	for in, want := range map[string]string{
		"10.244.0.14:51234": "10.244.0.14",
		"10.244.0.14":       "10.244.0.14",
		"[fd00::7]:443":     "[fd00::7]",
		"fd00::7":           "fd00::7", // the 7 is not a port
		"-":                 "-",
	} {
		if got := re.ReplaceAllString(in, parts[3]); got != want {
			t.Errorf("%q becomes %q, want %q", in, got, want)
		}
	}
	// The braces in the template are not a stream selector.
	q, err := promapi.Scope{"cluster": "east"}.Apply(`rate({app="a"} | json | `+DropPort+` [5m])`, promapi.LogQL)
	if want := `rate({cluster="east",app="a"} | json | ` + DropPort + ` [5m])`; err != nil || q != want {
		t.Errorf("got %q, %v", q, err)
	}
}
