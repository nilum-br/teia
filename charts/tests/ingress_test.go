package charts_test

import (
	"bytes"
	"os/exec"
	"testing"
)

// An Ingress takes teia out of the cluster network, so the chart refuses to
// publish an API, a UI and /metrics that nothing protects.
func TestIngressWithoutATokenIsRejected(t *testing.T) {
	bin, err := exec.LookPath("helm")
	if err != nil {
		t.Skip("Helm is required for chart integration tests")
	}
	out, err := exec.Command(bin, "template", "teia", "../teia", "--set", "ingress.enabled=true").CombinedOutput()
	if err == nil {
		t.Fatal("rendered an Ingress to an API without a token")
	}
	for _, want := range []string{"auth.existingSecret", "auth.token", "ingress.allowUnauthenticated"} {
		if !bytes.Contains(out, []byte(want)) {
			t.Errorf("the error does not name %s: %s", want, out)
		}
	}
}

func TestIngressRendersWithATokenOrAnExplicitOptOut(t *testing.T) {
	for name, values := range map[string]string{
		"external Secret":     "auth:\n  existingSecret: teia-auth\ningress:\n  enabled: true\n",
		"chart-managed token": "auth:\n  token: a-token\ningress:\n  enabled: true\n",
		"proxy in front":      "ingress:\n  enabled: true\n  allowUnauthenticated: true\n",
	} {
		t.Run(name, func(t *testing.T) {
			if _, ok := render(t, values)["Ingress"]; !ok {
				t.Fatal("the Ingress was not rendered")
			}
		})
	}
}

// The token stays optional while only the cluster network reaches teia, and
// the opt-out alone publishes nothing.
func TestNoIngressNeedsNoToken(t *testing.T) {
	for _, values := range []string{"{}", "ingress:\n  allowUnauthenticated: true\n"} {
		docs := render(t, values)
		if _, ok := docs["Deployment"]; !ok {
			t.Fatalf("%q: the Deployment was not rendered", values)
		}
		if _, ok := docs["Ingress"]; ok {
			t.Fatalf("%q: rendered an Ingress nobody asked for", values)
		}
	}
}
