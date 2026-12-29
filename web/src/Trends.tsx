import { useEffect, useRef } from 'react'
import { init, use, connect, disconnect } from 'echarts/core'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { LineChart } from 'echarts/charts'
import { CanvasRenderer } from 'echarts/renderers'
import { timestamp, type Host } from './model'

use([GridComponent, TooltipComponent, LineChart, CanvasRenderer])

export default function Trends({ host, hours, mount }: { host: Host; hours: number; mount: string }) {
  const root = useRef<HTMLDivElement>(null)
  const disk = host.disks.find(item => item.mount === mount)!
  const metrics = [
    { name: 'CPU', value: host.cpu, color: '#2966ef', unit: '%' },
    { name: '内存', value: host.memory, color: '#7967e7', unit: '%' },
    { name: `磁盘 ${mount}`, value: disk.percent, color: '#df900f', unit: '%' },
    { name: '网络接收', value: 38, color: '#0caa9a', unit: ' MB/s' },
  ]
  useEffect(() => {
    const group = `host-${host.id}`
    const points = 120
    const times = Array.from({ length: points + 1 }, (_, index) => timestamp(host.last! - (points - index) * hours * 3600000 / points))
    const charts = Array.from(root.current!.querySelectorAll<HTMLElement>('.plot'), element => {
      const index = Number(element.dataset.index)
      const { name, value, color, unit } = metrics[index]
      const series = times.map((_, position) => {
        if (position > 46 && position < 55) return null
        const offset = points - position
        const change = index === 2 ? -offset / 18 : 8 * Math.sin(offset * (index + 1) / 8) + 4 * Math.sin(offset * 2)
        return Math.max(0, Math.min(100, Math.round(value! + change)))
      })
      const chart = init(element)
      chart.group = group
      chart.setOption({
        animation: false, color: [color], grid: { left: 45, right: 24, bottom: 30, top: 15 },
        tooltip: { trigger: 'axis', confine: true, valueFormatter: (value: number | null) => value == null ? '缺失' : `${value}${unit}` },
        xAxis: { type: 'category', data: times, boundaryGap: false, axisLabel: { formatter: (time: string) => hours > 24 ? time.slice(0, 5) : time.slice(6, 11), interval: 29, hideOverlap: true } },
        yAxis: { type: 'value', min: 0, max: 100, interval: 25, axisLabel: { formatter: unit === '%' ? '{value}%' : '{value}' } },
        series: [{ name, data: series, type: 'line', showSymbol: false, areaStyle: { opacity: 0.08 } }],
      })
      return chart
    })
    connect(group)
    const observer = new ResizeObserver(() => charts.forEach(chart => chart.resize()))
    observer.observe(root.current!)
    return () => { observer.disconnect(); disconnect(group); charts.forEach(chart => chart.dispose()) }
  }, [host, hours, mount])

  return <div ref={root} className="grid grid-cols-1 gap-5 p-6 md:grid-cols-2">
    {metrics.map((metric, index) => <div key={metric.name} className="min-w-0">
      <div className="mb-2 text-sm font-medium">{metric.name} · <span className="tabular-nums">{metric.value === null ? '—' : `${metric.value}${metric.unit}`}</span></div>
      {metric.value === null
        ? <div className="flex h-44 items-center justify-center rounded-lg bg-muted/40 text-sm text-muted-foreground">暂无样本</div>
        : <div className="plot h-44 w-full" data-index={index}/>}
    </div>)}
  </div>
}
