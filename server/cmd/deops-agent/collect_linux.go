//go:build linux

package main

import (
	"bufio"
	"bytes"
	"encoding/binary"
	"net"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"syscall"
	"time"
)

// detectInternalIP returns the first non-loopback, non-virtual IPv4 address, preferring RFC1918.
func detectInternalIP() string {
	interfaces, err := net.Interfaces()
	if err != nil {
		return ""
	}
	for _, requireDevice := range []bool{true, false} {
		for _, privateOnly := range []bool{true, false} {
			for _, iface := range interfaces {
				if iface.Flags&net.FlagUp == 0 || iface.Flags&net.FlagLoopback != 0 || skipNetworkInterface(iface.Name) {
					continue
				}
				if requireDevice {
					if _, err := os.Stat(filepath.Join("/sys/class/net", iface.Name, "device")); err != nil {
						continue
					}
				}
				addrs, err := iface.Addrs()
				if err != nil {
					continue
				}
				for _, addr := range addrs {
					var ip net.IP
					switch value := addr.(type) {
					case *net.IPNet:
						ip = value.IP
					case *net.IPAddr:
						ip = value.IP
					}
					if ip == nil || ip.To4() == nil || ip.IsLoopback() || ip.IsLinkLocalUnicast() {
						continue
					}
					if privateOnly && !ip.IsPrivate() {
						continue
					}
					return ip.String()
				}
			}
		}
	}
	return ""
}

func collectMetrics() ([]byte, error) {
	var b bytes.Buffer
	writeMetric(&b, "up", nil, "1")
	if err := collectCPU(&b); err != nil {
		return nil, err
	}
	if err := collectMemory(&b); err != nil {
		return nil, err
	}
	if err := collectFilesystems(&b); err != nil {
		return nil, err
	}
	if err := collectNetwork(&b); err != nil {
		return nil, err
	}
	if err := collectDisks(&b); err != nil {
		return nil, err
	}
	collectLoad(&b)
	collectSockstat(&b)
	collectSystemInfo(&b)
	return b.Bytes(), nil
}

func collectLoad(b *bytes.Buffer) {
	if data, err := os.ReadFile("/proc/loadavg"); err == nil {
		fields := strings.Fields(string(data))
		if len(fields) >= 4 {
			for index, name := range []string{"node_load1", "node_load5", "node_load15"} {
				if value, err := strconv.ParseFloat(fields[index], 64); err == nil {
					writeMetricFloat(b, name, nil, value)
				}
			}
			if parts := strings.Split(fields[3], "/"); len(parts) == 2 {
				if running, err := strconv.ParseUint(parts[0], 10, 64); err == nil {
					writeMetricUint(b, "node_procs_running", nil, running)
				}
				if total, err := strconv.ParseUint(parts[1], 10, 64); err == nil {
					writeMetricUint(b, "node_procs_total", nil, total)
				}
			}
		}
	}
	if data, err := os.ReadFile("/proc/uptime"); err == nil {
		fields := strings.Fields(string(data))
		if len(fields) > 0 {
			if uptime, err := strconv.ParseFloat(fields[0], 64); err == nil {
				writeMetricUint(b, "node_boot_time_seconds", nil, uint64(time.Now().Unix()-int64(uptime)))
			}
		}
	}
	if data, err := os.ReadFile("/proc/stat"); err == nil {
		scanner := bufio.NewScanner(bytes.NewReader(data))
		for scanner.Scan() {
			fields := strings.Fields(scanner.Text())
			if len(fields) == 2 && fields[0] == "procs_blocked" {
				if value, err := strconv.ParseUint(fields[1], 10, 64); err == nil {
					writeMetricUint(b, "node_procs_blocked", nil, value)
				}
			}
		}
	}
}

func collectSockstat(b *bytes.Buffer) {
	data, err := os.ReadFile("/proc/net/sockstat")
	if err != nil {
		return
	}
	scanner := bufio.NewScanner(bytes.NewReader(data))
	for scanner.Scan() {
		fields := strings.Fields(scanner.Text())
		if len(fields) < 3 || fields[1] != "inuse" {
			continue
		}
		value, err := strconv.ParseUint(fields[2], 10, 64)
		if err != nil {
			continue
		}
		switch fields[0] {
		case "TCP:":
			writeMetricUint(b, "node_sockstat_TCP_inuse", nil, value)
		case "UDP:":
			writeMetricUint(b, "node_sockstat_UDP_inuse", nil, value)
		}
	}
}

func charsToString(chars []int8) string {
	buffer := make([]byte, 0, len(chars))
	for _, char := range chars {
		if char == 0 {
			break
		}
		buffer = append(buffer, byte(char))
	}
	return string(buffer)
}

func collectSystemInfo(b *bytes.Buffer) {
	if data, err := os.ReadFile("/etc/os-release"); err == nil {
		for _, line := range strings.Split(string(data), "\n") {
			if !strings.HasPrefix(line, "PRETTY_NAME=") {
				continue
			}
			value := strings.Trim(strings.TrimPrefix(line, "PRETTY_NAME="), `"`)
			if value != "" {
				writeMetric(b, "node_os_info", []metricLabel{{name: "pretty_name", value: value}}, "1")
			}
			break
		}
	}
	if data, err := os.ReadFile("/proc/cpuinfo"); err == nil {
		scanner := bufio.NewScanner(bytes.NewReader(data))
		for scanner.Scan() {
			line := scanner.Text()
			if !strings.HasPrefix(line, "model name") {
				continue
			}
			if parts := strings.SplitN(line, ":", 2); len(parts) == 2 {
				if model := strings.TrimSpace(parts[1]); model != "" {
					writeMetric(b, "node_cpu_model_info", []metricLabel{{name: "model_name", value: model}}, "1")
				}
			}
			break
		}
	}
	var uts syscall.Utsname
	if err := syscall.Uname(&uts); err == nil {
		writeMetric(b, "node_uname_info", []metricLabel{
			{name: "sysname", value: charsToString(uts.Sysname[:])},
			{name: "release", value: charsToString(uts.Release[:])},
			{name: "version", value: charsToString(uts.Version[:])},
			{name: "machine", value: charsToString(uts.Machine[:])},
			{name: "nodename", value: charsToString(uts.Nodename[:])},
			{name: "domainname", value: charsToString(uts.Domainname[:])},
		}, "1")
	}
}

func isPhysicalDisk(name string) bool {
	if _, err := os.Stat(filepath.Join("/sys/block", name)); err != nil {
		return false
	}
	for _, prefix := range []string{"loop", "ram", "sr", "dm-", "md", "zram"} {
		if strings.HasPrefix(name, prefix) {
			return false
		}
	}
	return true
}

func collectDisks(b *bytes.Buffer) error {
	file, err := os.Open("/proc/diskstats")
	if err != nil {
		return err
	}
	defer file.Close()
	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		fields := strings.Fields(scanner.Text())
		if len(fields) < 14 {
			continue
		}
		name := fields[2]
		if !isPhysicalDisk(name) {
			continue
		}
		sectorsRead, errRead := strconv.ParseUint(fields[5], 10, 64)
		sectorsWritten, errWritten := strconv.ParseUint(fields[9], 10, 64)
		ioMillis, errTime := strconv.ParseUint(fields[12], 10, 64)
		if errRead != nil || errWritten != nil || errTime != nil {
			continue
		}
		labels := []metricLabel{{name: "device", value: name}}
		writeMetricUint(b, "node_disk_read_bytes_total", labels, sectorsRead*512)
		writeMetricUint(b, "node_disk_written_bytes_total", labels, sectorsWritten*512)
		writeMetricFloat(b, "node_disk_io_time_seconds_total", labels, float64(ioMillis)/1000)
	}
	return scanner.Err()
}

// clockTicks reads AT_CLKTCK from the auxiliary vector, which is the kernel's USER_HZ.
func clockTicks() float64 {
	data, err := os.ReadFile("/proc/self/auxv")
	if err == nil {
		for index := 0; index+16 <= len(data); index += 16 {
			key := binary.LittleEndian.Uint64(data[index : index+8])
			if key == 0 {
				break
			}
			if key == 17 {
				if value := binary.LittleEndian.Uint64(data[index+8 : index+16]); value > 0 {
					return float64(value)
				}
			}
		}
	}
	return 100
}

func collectCPU(b *bytes.Buffer) error {
	file, err := os.Open("/proc/stat")
	if err != nil {
		return err
	}
	defer file.Close()

	hz := clockTicks()
	modes := []string{"user", "nice", "system", "idle", "iowait", "irq", "softirq", "steal"}
	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		fields := strings.Fields(scanner.Text())
		if len(fields) < 2 || fields[0] == "cpu" || !strings.HasPrefix(fields[0], "cpu") {
			continue
		}
		cpu := strings.TrimPrefix(fields[0], "cpu")
		for index, mode := range modes {
			if index+1 >= len(fields) {
				break
			}
			ticks, err := strconv.ParseFloat(fields[index+1], 64)
			if err != nil {
				continue
			}
			writeMetricFloat(b, "node_cpu_seconds_total", []metricLabel{{name: "cpu", value: cpu}, {name: "mode", value: mode}}, ticks/hz)
		}
	}
	return scanner.Err()
}

func collectMemory(b *bytes.Buffer) error {
	file, err := os.Open("/proc/meminfo")
	if err != nil {
		return err
	}
	defer file.Close()

	metricNames := map[string]string{
		"MemTotal":     "node_memory_MemTotal_bytes",
		"MemFree":      "node_memory_MemFree_bytes",
		"MemAvailable": "node_memory_MemAvailable_bytes",
		"Buffers":      "node_memory_Buffers_bytes",
		"Cached":       "node_memory_Cached_bytes",
		"SwapTotal":    "node_memory_SwapTotal_bytes",
		"SwapFree":     "node_memory_SwapFree_bytes",
	}
	values := map[string]uint64{}
	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		fields := strings.Fields(scanner.Text())
		if len(fields) < 2 {
			continue
		}
		key := strings.TrimSuffix(fields[0], ":")
		if _, ok := metricNames[key]; !ok {
			continue
		}
		value, err := strconv.ParseUint(fields[1], 10, 64)
		if err != nil {
			continue
		}
		values[key] = value * 1024
	}
	if err := scanner.Err(); err != nil {
		return err
	}
	for _, key := range []string{"MemTotal", "MemFree", "MemAvailable", "Buffers", "Cached", "SwapTotal", "SwapFree"} {
		if value, ok := values[key]; ok {
			writeMetricUint(b, metricNames[key], nil, value)
		}
	}
	return nil
}

var virtualFilesystems = map[string]bool{
	"autofs": true, "binfmt_misc": true, "bpf": true, "cgroup": true, "cgroup2": true,
	"configfs": true, "debugfs": true, "devpts": true, "devtmpfs": true, "efivarfs": true,
	"fusectl": true, "hugetlbfs": true, "mqueue": true, "nsfs": true, "overlay": true,
	"proc": true, "pstore": true, "ramfs": true, "rpc_pipefs": true, "securityfs": true,
	"selinuxfs": true, "sysfs": true, "tmpfs": true, "tracefs": true,
	"squashfs": true, "iso9660": true,
}

func unescapeMountPath(value string) string {
	replacer := strings.NewReplacer(`\040`, " ", `\011`, "\t", `\012`, "\n", `\134`, `\`)
	return replacer.Replace(value)
}

func collectFilesystems(b *bytes.Buffer) error {
	file, err := os.Open("/proc/mounts")
	if err != nil {
		return err
	}
	defer file.Close()

	type mountInfo struct {
		device     string
		mountpoint string
		fstype     string
	}
	var mounts []mountInfo
	seen := map[string]bool{}
	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		fields := strings.Fields(scanner.Text())
		if len(fields) < 3 {
			continue
		}
		device := unescapeMountPath(fields[0])
		mountpoint := unescapeMountPath(fields[1])
		fstype := fields[2]
		if virtualFilesystems[fstype] || strings.HasPrefix(fstype, "fuse.") || seen[mountpoint] {
			continue
		}
		seen[mountpoint] = true
		mounts = append(mounts, mountInfo{device: device, mountpoint: mountpoint, fstype: fstype})
	}
	if err := scanner.Err(); err != nil {
		return err
	}
	sort.Slice(mounts, func(i, j int) bool { return mounts[i].mountpoint < mounts[j].mountpoint })

	for _, mount := range mounts {
		var stat syscall.Statfs_t
		if err := syscall.Statfs(mount.mountpoint, &stat); err != nil || stat.Bsize <= 0 {
			continue
		}
		blockSize := uint64(stat.Bsize)
		labels := []metricLabel{
			{name: "device", value: mount.device},
			{name: "fstype", value: mount.fstype},
			{name: "mountpoint", value: mount.mountpoint},
		}
		writeMetricUint(b, "node_filesystem_size_bytes", labels, stat.Blocks*blockSize)
		writeMetricUint(b, "node_filesystem_free_bytes", labels, stat.Bfree*blockSize)
		writeMetricUint(b, "node_filesystem_avail_bytes", labels, stat.Bavail*blockSize)
	}
	return nil
}

func skipNetworkInterface(name string) bool {
	if name == "lo" {
		return true
	}
	// Slaves of a bond or bridge would double count the master interface's traffic.
	if _, err := os.Stat(filepath.Join("/sys/class/net", name, "master")); err == nil {
		return true
	}
	for _, prefix := range []string{
		"docker", "veth", "virbr", "br-", "tun", "tap", "cni", "flannel", "cali", "kube",
		"dummy", "vnet", "sit", "ip6tnl", "gre", "wg", "tailscale", "cilium", "lxc", "vxlan",
	} {
		if strings.HasPrefix(name, prefix) {
			return true
		}
	}
	return false
}

func readUintFile(path string) (uint64, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return 0, err
	}
	return strconv.ParseUint(strings.TrimSpace(string(data)), 10, 64)
}

func collectNetwork(b *bytes.Buffer) error {
	entries, err := os.ReadDir("/sys/class/net")
	if err != nil {
		return err
	}
	var names []string
	for _, entry := range entries {
		if !skipNetworkInterface(entry.Name()) {
			names = append(names, entry.Name())
		}
	}
	sort.Strings(names)
	for _, name := range names {
		base := filepath.Join("/sys/class/net", name, "statistics")
		rxBytes, rxErr := readUintFile(filepath.Join(base, "rx_bytes"))
		txBytes, txErr := readUintFile(filepath.Join(base, "tx_bytes"))
		if rxErr != nil || txErr != nil {
			continue
		}
		labels := []metricLabel{{name: "device", value: name}}
		writeMetricUint(b, "node_network_receive_bytes_total", labels, rxBytes)
		writeMetricUint(b, "node_network_transmit_bytes_total", labels, txBytes)
		if value, err := readUintFile(filepath.Join(base, "rx_errors")); err == nil {
			writeMetricUint(b, "node_network_receive_errs_total", labels, value)
		}
		if value, err := readUintFile(filepath.Join(base, "tx_errors")); err == nil {
			writeMetricUint(b, "node_network_transmit_errs_total", labels, value)
		}
	}
	return nil
}
