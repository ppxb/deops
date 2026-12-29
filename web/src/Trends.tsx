import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Empty, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { timestamp, type Host } from './model'

export default function Trends({ host, hours, mount }: { host: Host; hours: number; mount: string }) {
  const disk = host.disks.find(item => item.mount === mount)!
  const metrics = [
    { name: 'CPU', value: host.cpu, color: 'var(--chart-1)', unit: '%' },
    { name: '内存', value: host.memory, color: 'var(--chart-2)', unit: '%' },
    { name: `磁盘 ${mount}`, value: disk.percent, color: 'var(--chart-3)', unit: '%' },
    { name: '网络接收', value: 38, color: 'var(--chart-4)', unit: ' MB/s' }
  ]
  const points = 120
  const times = Array.from(
    { length: points + 1 },
    (_, index) => host.last! - ((points - index) * hours * 3600000) / points
  )

  return (
    <div className="grid grid-cols-1 gap-5 p-6 md:grid-cols-2">
      {metrics.map((metric, index) => {
        const config: ChartConfig = {
          value: { label: metric.name, color: metric.color }
        }
        const data =
          metric.value === null
            ? []
            : times.map((time, position) => {
                const missing = position > 46 && position < 55
                const offset = points - position
                const change =
                  index === 2 ? -offset / 18 : 8 * Math.sin((offset * (index + 1)) / 8) + 4 * Math.sin(offset * 2)
                const value = Math.max(0, Math.min(100, Math.round(metric.value! + change)))
                return { time: timestamp(time), value: missing ? null : value }
              })

        return (
          <div key={metric.name} className="min-w-0">
            <div className="mb-2 text-sm font-medium">
              {metric.name} ·{' '}
              <span className="tabular-nums">{metric.value === null ? '—' : `${metric.value}${metric.unit}`}</span>
            </div>
            {metric.value === null ? (
              <Empty className="h-44 rounded-lg border-0 bg-muted/40 py-6">
                <EmptyHeader>
                  <EmptyTitle>暂无样本</EmptyTitle>
                </EmptyHeader>
              </Empty>
            ) : (
              <ChartContainer config={config} className="aspect-auto h-44 w-full">
                <LineChart accessibilityLayer data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeOpacity={0.5} />
                  <XAxis
                    dataKey="time"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    minTickGap={24}
                    tickFormatter={(time: string) => (hours > 24 ? time.slice(0, 5) : time.slice(6, 11))}
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    width={38}
                    tickLine={false}
                    axisLine={false}
                    tickMargin={4}
                    tickFormatter={(value: number) => (metric.unit === '%' ? `${value}%` : String(value))}
                  />
                  <ChartTooltip content={<ChartTooltipContent indicator="line" nameKey="value" />} />
                  <Line
                    dataKey="value"
                    name="value"
                    type="monotone"
                    stroke="var(--color-value)"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                  />
                </LineChart>
              </ChartContainer>
            )}
          </div>
        )
      })}
    </div>
  )
}
