package main

import "testing"

func TestInjectLabels(t *testing.T) {
	body := "# HELP up whether target is up\n\nup 1\nnode_cpu_seconds_total{cpu=\"0\",mode=\"idle\",server_id=\"9\"} 12.5 1700000000000"
	want := "# HELP up whether target is up\n\nup{server_id=\"7\",revision=\"2\"} 1\nnode_cpu_seconds_total{cpu=\"0\",mode=\"idle\",server_id=\"7\",revision=\"2\"} 12.5 1700000000000\n"

	got, err := injectLabels([]byte(body), []label{
		{name: "server_id", value: "7"},
		{name: "revision", value: "2"},
	})
	if err != nil {
		t.Fatalf("injectLabels: %v", err)
	}
	if string(got) != want {
		t.Fatalf("injectLabels output:\n%s\nwant:\n%s", got, want)
	}
}

func TestInjectLabelsRejectsInvalidLines(t *testing.T) {
	for _, line := range []string{"foo", `foo{a="1" 1`, "foo{a} 1"} {
		if _, err := injectLabels([]byte(line+"\n"), []label{{name: "server_id", value: "7"}}); err == nil {
			t.Fatalf("expected %q to be rejected", line)
		}
	}
}
