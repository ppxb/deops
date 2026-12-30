package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"
)

type vmSeries struct {
	Labels map[string]string
	Points map[int64]float64
}

type vmInstantSample struct {
	Labels map[string]string
	Value  float64
}

type vmInstantResponse struct {
	Status string `json:"status"`
	Error  string `json:"error"`
	Data   struct {
		Result []struct {
			Metric map[string]string  `json:"metric"`
			Value  [2]json.RawMessage `json:"value"`
		} `json:"result"`
	} `json:"data"`
}

func parseVMPoint(pair [2]json.RawMessage) (float64, float64, bool) {
	var seconds float64
	if err := json.Unmarshal(pair[0], &seconds); err != nil {
		return 0, 0, false
	}
	var raw string
	if err := json.Unmarshal(pair[1], &raw); err != nil {
		var number float64
		if err := json.Unmarshal(pair[1], &number); err != nil {
			return 0, 0, false
		}
		raw = strconv.FormatFloat(number, 'f', -1, 64)
	}
	value, err := strconv.ParseFloat(raw, 64)
	if err != nil || math.IsNaN(value) || math.IsInf(value, 0) {
		return 0, 0, false
	}
	return seconds, value, true
}

type vmRangeResponse struct {
	Status string `json:"status"`
	Error  string `json:"error"`
	Data   struct {
		Result []struct {
			Metric map[string]string    `json:"metric"`
			Values [][2]json.RawMessage `json:"values"`
		} `json:"result"`
	} `json:"data"`
}

// queryVMRange runs a range query and returns each series keyed by its millisecond timestamps.
func (a *app) queryVMRange(ctx context.Context, query string, start, end time.Time, step time.Duration) ([]vmSeries, error) {
	params := url.Values{}
	params.Set("query", query)
	params.Set("start", strconv.FormatInt(start.Unix(), 10))
	params.Set("end", strconv.FormatInt(end.Unix(), 10))
	params.Set("step", strconv.FormatInt(int64(step.Seconds()), 10))
	requestURL := strings.TrimRight(a.vmURL, "/") + "/api/v1/query_range?" + params.Encode()

	request, err := http.NewRequestWithContext(ctx, http.MethodGet, requestURL, nil)
	if err != nil {
		return nil, err
	}
	response, err := a.http.Do(request)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		payload, _ := io.ReadAll(io.LimitReader(response.Body, 512))
		return nil, fmt.Errorf("victoria metrics status %d: %s", response.StatusCode, strings.TrimSpace(string(payload)))
	}

	var payload vmRangeResponse
	if err := json.NewDecoder(io.LimitReader(response.Body, 16<<20)).Decode(&payload); err != nil {
		return nil, err
	}
	if payload.Status != "success" {
		return nil, fmt.Errorf("victoria metrics query failed: %s", payload.Error)
	}

	series := make([]vmSeries, 0, len(payload.Data.Result))
	for _, item := range payload.Data.Result {
		points := make(map[int64]float64, len(item.Values))
		for _, pair := range item.Values {
			seconds, value, ok := parseVMPoint(pair)
			if !ok {
				continue
			}
			points[int64(math.Round(seconds*1000))] = value
		}
		series = append(series, vmSeries{Labels: item.Metric, Points: points})
	}
	return series, nil
}

// queryVMInstant runs an instant query against VictoriaMetrics.
func (a *app) queryVMInstant(ctx context.Context, query string) ([]vmInstantSample, error) {
	params := url.Values{}
	params.Set("query", query)
	requestURL := strings.TrimRight(a.vmURL, "/") + "/api/v1/query?" + params.Encode()

	request, err := http.NewRequestWithContext(ctx, http.MethodGet, requestURL, nil)
	if err != nil {
		return nil, err
	}
	response, err := a.http.Do(request)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		payload, _ := io.ReadAll(io.LimitReader(response.Body, 512))
		return nil, fmt.Errorf("victoria metrics status %d: %s", response.StatusCode, strings.TrimSpace(string(payload)))
	}

	var payload vmInstantResponse
	if err := json.NewDecoder(io.LimitReader(response.Body, 16<<20)).Decode(&payload); err != nil {
		return nil, err
	}
	if payload.Status != "success" {
		return nil, fmt.Errorf("victoria metrics query failed: %s", payload.Error)
	}
	samples := make([]vmInstantSample, 0, len(payload.Data.Result))
	for _, item := range payload.Data.Result {
		_, value, ok := parseVMPoint(item.Value)
		if !ok {
			continue
		}
		samples = append(samples, vmInstantSample{Labels: item.Metric, Value: value})
	}
	return samples, nil
}

func (a *app) queryVMInstantAll(ctx context.Context, queries []string) ([][]vmInstantSample, error) {
	results := make([][]vmInstantSample, len(queries))
	var waitGroup sync.WaitGroup
	var mutex sync.Mutex
	var firstErr error
	for index, query := range queries {
		waitGroup.Add(1)
		go func(index int, query string) {
			defer waitGroup.Done()
			samples, err := a.queryVMInstant(ctx, query)
			if err != nil {
				mutex.Lock()
				if firstErr == nil {
					firstErr = err
				}
				mutex.Unlock()
				return
			}
			results[index] = samples
		}(index, query)
	}
	waitGroup.Wait()
	if firstErr != nil {
		return nil, firstErr
	}
	return results, nil
}

// queryVMRangeAll runs the range queries in parallel so one slow query does not add up across
// the whole metric set.
func (a *app) queryVMRangeAll(ctx context.Context, queries []string, start, end time.Time, step time.Duration) ([][]vmSeries, error) {
	results := make([][]vmSeries, len(queries))
	var waitGroup sync.WaitGroup
	var mutex sync.Mutex
	var firstErr error
	for index, query := range queries {
		waitGroup.Add(1)
		go func(index int, query string) {
			defer waitGroup.Done()
			series, err := a.queryVMRange(ctx, query, start, end, step)
			if err != nil {
				mutex.Lock()
				if firstErr == nil {
					firstErr = err
				}
				mutex.Unlock()
				return
			}
			results[index] = series
		}(index, query)
	}
	waitGroup.Wait()
	if firstErr != nil {
		return nil, firstErr
	}
	return results, nil
}

func buildTimestamps(start, end time.Time, step time.Duration) []int64 {
	var timestamps []int64
	for current := start; !current.After(end); current = current.Add(step) {
		timestamps = append(timestamps, current.UnixMilli())
	}
	return timestamps
}

// alignedSeriesByLabel groups range results by one metric label into timestamp-aligned arrays.
func alignedSeriesByLabel(timestamps []int64, series []vmSeries, label string) map[string][]*float64 {
	result := make(map[string][]*float64)
	for _, item := range series {
		key := item.Labels[label]
		if key == "" {
			continue
		}
		values := result[key]
		if values == nil {
			values = make([]*float64, len(timestamps))
			result[key] = values
		}
		for index, timestamp := range timestamps {
			if value, ok := item.Points[timestamp]; ok {
				v := value
				values[index] = &v
			}
		}
	}
	return result
}

// summedSeries merges all returned series into one timestamp-aligned array.
func summedSeries(timestamps []int64, series []vmSeries) []*float64 {
	values := make([]*float64, len(timestamps))
	for _, item := range series {
		for index, timestamp := range timestamps {
			value, ok := item.Points[timestamp]
			if !ok {
				continue
			}
			if values[index] == nil {
				v := value
				values[index] = &v
				continue
			}
			*values[index] += value
		}
	}
	return values
}

func seriesOrNulls(values []*float64, length int) []*float64 {
	if values == nil {
		return make([]*float64, length)
	}
	return values
}
