package main

import (
	"bytes"
	"strconv"
	"strings"
)

type metricLabel struct {
	name  string
	value string
}

func escapeLabelValue(value string) string {
	value = strings.ReplaceAll(value, `\`, `\\`)
	value = strings.ReplaceAll(value, `"`, `\"`)
	return strings.ReplaceAll(value, "\n", `\n`)
}

func writeMetric(b *bytes.Buffer, name string, labels []metricLabel, value string) {
	b.WriteString(name)
	if len(labels) > 0 {
		b.WriteByte('{')
		for index, item := range labels {
			if index > 0 {
				b.WriteByte(',')
			}
			b.WriteString(item.name)
			b.WriteString(`="`)
			b.WriteString(escapeLabelValue(item.value))
			b.WriteByte('"')
		}
		b.WriteByte('}')
	}
	b.WriteByte(' ')
	b.WriteString(value)
	b.WriteByte('\n')
}

func writeMetricUint(b *bytes.Buffer, name string, labels []metricLabel, value uint64) {
	writeMetric(b, name, labels, strconv.FormatUint(value, 10))
}

func writeMetricFloat(b *bytes.Buffer, name string, labels []metricLabel, value float64) {
	writeMetric(b, name, labels, strconv.FormatFloat(value, 'f', 2, 64))
}
