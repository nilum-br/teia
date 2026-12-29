package lab_test

import (
	"os"
	"slices"
	"testing"

	"go.yaml.in/yaml/v3"
)

// Without dns_search, Docker copies the host's search domains into the
// containers: on a company network a lab name such as "prometheus" can then
// resolve to a real server there.
func TestLabServicesIgnoreTheHostSearchDomains(t *testing.T) {
	for _, file := range []string{"compose.yaml", "compose.visual.yaml"} {
		data, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		var compose struct {
			Services map[string]struct {
				DNSSearch []string `yaml:"dns_search"`
			} `yaml:"services"`
		}
		if err := yaml.Unmarshal(data, &compose); err != nil {
			t.Fatalf("%s: %v", file, err)
		}
		if len(compose.Services) == 0 {
			t.Fatalf("%s: no services", file)
		}
		for name, service := range compose.Services {
			if !slices.Equal(service.DNSSearch, []string{"."}) {
				t.Errorf("%s: %s has dns_search %q, want [\".\"]", file, name, service.DNSSearch)
			}
		}
	}
}
