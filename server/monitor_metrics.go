package main

import (
	"fmt"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"

	ent "deops/server/ent"
	entserver "deops/server/ent/server"
	"github.com/gin-gonic/gin"
)

type monitorServerItem struct {
	ID         int      `json:"id"`
	Code       string   `json:"code"`
	Name       string   `json:"name"`
	InternalIP string   `json:"internalIp"`
	Room       string   `json:"room"`
	Cloud      string   `json:"cloud"`
	Status     string   `json:"status"`
	CPU        *float64 `json:"cpu"`
	Memory     *float64 `json:"memory"`
	Storage    *float64 `json:"storage"`
	NetworkRx  *float64 `json:"networkRx"`
	NetworkTx  *float64 `json:"networkTx"`
}

type monitorOverviewResp struct {
	Servers []monitorServerItem `json:"servers"`
}

type monitorDetailServer struct {
	ID         int    `json:"id"`
	Code       string `json:"code"`
	Name       string `json:"name"`
	InternalIP string `json:"internalIp"`
	Room       string `json:"room"`
	Cloud      string `json:"cloud"`
	Status     string `json:"status"`
}

type monitorInfo struct {
	UptimeSeconds  int64      `json:"uptimeSeconds"`
	Arch           string     `json:"arch"`
	MemTotalBytes  float64    `json:"memTotalBytes"`
	DiskTotalBytes float64    `json:"diskTotalBytes"`
	OSName         string     `json:"osName"`
	CPUModel       string     `json:"cpuModel"`
	Load1          *float64   `json:"load1"`
	Load5          *float64   `json:"load5"`
	Load15         *float64   `json:"load15"`
	BootTime       int64      `json:"bootTime"`
	LastActiveTime *time.Time `json:"lastActiveTime"`
}

type monitorDetailResp struct {
	Server       monitorDetailServer `json:"server"`
	Info         monitorInfo         `json:"info"`
	Timestamps   []int64             `json:"timestamps"`
	CPU          []*float64          `json:"cpu"`
	Memory       []*float64          `json:"memory"`
	Swap         []*float64          `json:"swap"`
	Storage      []*float64          `json:"storage"`
	ProcsRunning []*float64          `json:"procsRunning"`
	ProcsTotal   []*float64          `json:"procsTotal"`
	DiskRead     []*float64          `json:"diskRead"`
	DiskWrite    []*float64          `json:"diskWrite"`
	TCP          []*float64          `json:"tcp"`
	UDP          []*float64          `json:"udp"`
}

type monitorRangeSpec struct {
	duration time.Duration
	step     time.Duration
}

var monitorRanges = map[string]monitorRangeSpec{
	"15m": {duration: 15 * time.Minute, step: 15 * time.Second},
	"1h":  {duration: time.Hour, step: 30 * time.Second},
	"6h":  {duration: 6 * time.Hour, step: 2 * time.Minute},
	"24h": {duration: 24 * time.Hour, step: 5 * time.Minute},
}

func respondMonitorUnavailable(c *gin.Context) {
	respondError(c, http.StatusBadGateway, codeServerError, "监控服务不可用")
}

func valuePtr(values map[string]float64, key string) *float64 {
	if value, ok := values[key]; ok {
		v := value
		return &v
	}
	return nil
}

func samplesByServerID(samples []vmInstantSample) map[string]float64 {
	values := make(map[string]float64, len(samples))
	for _, sample := range samples {
		if id := sample.Labels["server_id"]; id != "" {
			values[id] = sample.Value
		}
	}
	return values
}

func (a *app) handleMonitorOverview(c *gin.Context) {
	ctx := c.Request.Context()
	items, err := a.client.Server.Query().Order(ent.Asc(entserver.FieldID)).All(ctx)
	if err != nil {
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to query servers")
		return
	}
	overview := monitorOverviewResp{Servers: make([]monitorServerItem, 0, len(items))}

	if len(items) > 0 {
		ids := make([]string, 0, len(items))
		for _, item := range items {
			ids = append(ids, strconv.Itoa(item.ID))
		}
		selector := fmt.Sprintf(`server_id=~"%s"`, strings.Join(ids, "|"))
		queries := []string{
			fmt.Sprintf(`(1 - avg by (server_id) (rate(node_cpu_seconds_total{%s,mode="idle"}[1m]))) * 100`, selector),
			fmt.Sprintf(`(1 - node_memory_MemAvailable_bytes{%s} / node_memory_MemTotal_bytes{%s}) * 100`, selector, selector),
			fmt.Sprintf(`max by (server_id) ((1 - node_filesystem_avail_bytes{%s} / node_filesystem_size_bytes{%s}) * 100)`, selector, selector),
			fmt.Sprintf(`sum by (server_id) (rate(node_network_receive_bytes_total{%s}[1m]))`, selector),
			fmt.Sprintf(`sum by (server_id) (rate(node_network_transmit_bytes_total{%s}[1m]))`, selector),
		}
		allSamples, err := a.queryVMInstantAll(ctx, queries)
		if err != nil {
			respondMonitorUnavailable(c)
			return
		}
		metricMaps := make([]map[string]float64, len(queries))
		for index, samples := range allSamples {
			metricMaps[index] = samplesByServerID(samples)
		}
		now := time.Now()
		for _, item := range items {
			row := serverRowFromEntity(item, now)
			key := strconv.Itoa(item.ID)
			overview.Servers = append(overview.Servers, monitorServerItem{
				ID:         row.ID,
				Code:       row.Code,
				Name:       row.Name,
				InternalIP: row.InternalIP,
				Room:       row.Room,
				Cloud:      row.Cloud,
				Status:     row.Status,
				CPU:        valuePtr(metricMaps[0], key),
				Memory:     valuePtr(metricMaps[1], key),
				Storage:    valuePtr(metricMaps[2], key),
				NetworkRx:  valuePtr(metricMaps[3], key),
				NetworkTx:  valuePtr(metricMaps[4], key),
			})
		}
	}
	respondOK(c, overview)
}

func (a *app) handleMonitorServerDetail(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		respondError(c, http.StatusNotFound, codeNotFound, "服务器不存在")
		return
	}
	ctx := c.Request.Context()
	serverEntity, err := a.client.Server.Get(ctx, id)
	if err != nil {
		if ent.IsNotFound(err) {
			respondError(c, http.StatusNotFound, codeNotFound, "服务器不存在")
			return
		}
		respondError(c, http.StatusInternalServerError, codeServerError, "failed to load server")
		return
	}
	spec, ok := monitorRanges[c.Query("range")]
	if !ok {
		spec = monitorRanges["15m"]
	}
	end := time.Now().Truncate(spec.step)
	start := end.Add(-spec.duration)
	timestamps := buildTimestamps(start, end, spec.step)
	selector := fmt.Sprintf(`server_id="%d"`, id)
	queries := []struct {
		key   string
		query string
	}{
		{"cpu", fmt.Sprintf(`(1 - avg(rate(node_cpu_seconds_total{%s,mode="idle"}[1m]))) * 100`, selector)},
		{"memory", fmt.Sprintf(`(1 - node_memory_MemAvailable_bytes{%s} / node_memory_MemTotal_bytes{%s}) * 100`, selector, selector)},
		{"swap", fmt.Sprintf(`(1 - node_memory_SwapFree_bytes{%s} / node_memory_SwapTotal_bytes{%s}) * 100`, selector, selector)},
		{"storage", fmt.Sprintf(`max((1 - node_filesystem_avail_bytes{%s} / node_filesystem_size_bytes{%s}) * 100)`, selector, selector)},
		{"procsRunning", fmt.Sprintf(`node_procs_running{%s}`, selector)},
		{"procsTotal", fmt.Sprintf(`node_procs_total{%s}`, selector)},
		{"diskRead", fmt.Sprintf(`sum(rate(node_disk_read_bytes_total{%s}[1m]))`, selector)},
		{"diskWrite", fmt.Sprintf(`sum(rate(node_disk_written_bytes_total{%s}[1m]))`, selector)},
		{"tcp", fmt.Sprintf(`node_sockstat_TCP_inuse{%s}`, selector)},
		{"udp", fmt.Sprintf(`node_sockstat_UDP_inuse{%s}`, selector)},
	}
	queryStrings := make([]string, len(queries))
	for index, item := range queries {
		queryStrings[index] = item.query
	}
	rawSeries, err := a.queryVMRangeAll(ctx, queryStrings, start, end, spec.step)
	if err != nil {
		respondMonitorUnavailable(c)
		return
	}
	result := make(map[string][]*float64, len(queries))
	for index, item := range queries {
		result[item.key] = summedSeries(timestamps, rawSeries[index])
	}

	scalarQuery := fmt.Sprintf(`{__name__=~"node_load1|node_load5|node_load15|node_boot_time_seconds|node_memory_MemTotal_bytes",server_id="%d"}`, id)
	labelQuery := fmt.Sprintf(`{__name__=~"node_uname_info|node_os_info|node_cpu_model_info",server_id="%d"}`, id)
	diskQuery := fmt.Sprintf(`sum(max by (device) (node_filesystem_size_bytes{server_id="%d"}))`, id)
	instants, err := a.queryVMInstantAll(ctx, []string{scalarQuery, labelQuery, diskQuery})
	if err != nil {
		respondMonitorUnavailable(c)
		return
	}
	scalars := make(map[string]float64)
	for _, sample := range instants[0] {
		if name := sample.Labels["__name__"]; name != "" {
			scalars[name] = sample.Value
		}
	}
	labelSets := make(map[string]map[string]string)
	for _, sample := range instants[1] {
		if name := sample.Labels["__name__"]; name != "" {
			labelSets[name] = sample.Labels
		}
	}
	diskTotal := 0.0
	if len(instants[2]) > 0 {
		diskTotal = instants[2][0].Value
	}
	bootTimeSeconds := scalars["node_boot_time_seconds"]
	var bootTimeMillis int64
	var uptimeSeconds int64
	if bootTimeSeconds > 0 {
		bootTimeMillis = int64(math.Round(bootTimeSeconds * 1000))
		uptimeSeconds = time.Now().Unix() - int64(bootTimeSeconds)
		if uptimeSeconds < 0 {
			uptimeSeconds = 0
		}
	}

	row := serverRowFromEntity(serverEntity, time.Now())
	respondOK(c, monitorDetailResp{
		Server: monitorDetailServer{
			ID:         row.ID,
			Code:       row.Code,
			Name:       row.Name,
			InternalIP: row.InternalIP,
			Room:       row.Room,
			Cloud:      row.Cloud,
			Status:     row.Status,
		},
		Info: monitorInfo{
			UptimeSeconds:  uptimeSeconds,
			Arch:           labelSets["node_uname_info"]["machine"],
			MemTotalBytes:  scalars["node_memory_MemTotal_bytes"],
			DiskTotalBytes: diskTotal,
			OSName:         labelSets["node_os_info"]["pretty_name"],
			CPUModel:       labelSets["node_cpu_model_info"]["model_name"],
			Load1:          valuePtr(scalars, "node_load1"),
			Load5:          valuePtr(scalars, "node_load5"),
			Load15:         valuePtr(scalars, "node_load15"),
			BootTime:       bootTimeMillis,
			LastActiveTime: row.LastSeenAt,
		},
		Timestamps:   timestamps,
		CPU:          result["cpu"],
		Memory:       result["memory"],
		Swap:         result["swap"],
		Storage:      result["storage"],
		ProcsRunning: result["procsRunning"],
		ProcsTotal:   result["procsTotal"],
		DiskRead:     result["diskRead"],
		DiskWrite:    result["diskWrite"],
		TCP:          result["tcp"],
		UDP:          result["udp"],
	})
}
