import * as React from 'react'

import { skipToken, useQuery } from '@tanstack/react-query'

import { cn } from 'cn'
import { Activity } from 'lucide-react'
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'

import { EntityDrawer } from '@/components/entity-drawer'
import { QueryState } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent
} from '@/components/ui/chart'
import { Skeleton } from '@/components/ui/skeleton'
import { getMonitorServerDetail, monitorKeys, type MonitorRange } from '@/lib/api/monitor'
import {
  formatServerCloud,
  formatServerRoom,
  ServerStatusBadge
} from '@/routes/(main)/(app)/asset/server/-components/server-display'

import {
  formatBytes,
  formatBytesRate,
  formatChartTime,
  formatDateTime,
  formatPercent,
  formatUptime
} from './monitor-format'

const RANGE_OPTIONS: readonly { value: MonitorRange; label: string }[] = [
  { value: '15m', label: '15 分钟' },
  { value: '1h', label: '1 小时' },
  { value: '6h', label: '6 小时' },
  { value: '24h', label: '24 小时' }
]

const cpuConfig = {
  cpu: { label: 'CPU 使用率', color: 'var(--chart-1)' }
} satisfies ChartConfig

const memoryConfig = {
  memory: { label: '内存', color: 'var(--chart-2)' },
  swap: { label: 'Swap', color: 'var(--chart-5)' }
} satisfies ChartConfig

const diskConfig = {
  storage: { label: '磁盘使用率', color: 'var(--chart-3)' }
} satisfies ChartConfig

const processConfig = {
  procsTotal: { label: '进程总数', color: 'var(--chart-1)' },
  procsRunning: { label: '运行中', color: 'var(--chart-2)' }
} satisfies ChartConfig

const ioConfig = {
  diskRead: { label: '读取', color: 'var(--chart-3)' },
  diskWrite: { label: '写入', color: 'var(--chart-4)' }
} satisfies ChartConfig

const sockConfig = {
  tcp: { label: 'TCP', color: 'var(--chart-2)' },
  udp: { label: 'UDP', color: 'var(--chart-4)' }
} satisfies ChartConfig

interface ChartPoint {
  timestamp: number
  label: string
  cpu: number | null
  memory: number | null
  swap: number | null
  storage: number | null
  procsTotal: number | null
  procsRunning: number | null
  diskRead: number | null
  diskWrite: number | null
  tcp: number | null
  udp: number | null
}

function hasData(values: readonly (number | null)[] | undefined) {
  return Boolean(values?.some(value => value !== null))
}

function InfoItem({
  label,
  className,
  children
}: {
  readonly label: string
  readonly className?: string
  readonly children: React.ReactNode
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', className)}>
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm break-all">{children}</span>
    </div>
  )
}

function ChartBlock({
  title,
  config,
  children
}: {
  readonly title: string
  readonly config: ChartConfig
  readonly children: React.ReactElement
}) {
  return (
    <div className="rounded-lg border p-3">
      <div className="mb-2 text-sm font-medium">{title}</div>
      <ChartContainer config={config} className="aspect-auto h-48 w-full">
        {children}
      </ChartContainer>
    </div>
  )
}

function EmptyChart({ title }: { readonly title: string }) {
  return (
    <div className="rounded-lg border p-3">
      <div className="mb-2 text-sm font-medium">{title}</div>
      <QueryState state="empty" title="暂无数据" className="h-32" />
    </div>
  )
}

function createTooltipProps(labels: Record<string, string>, format: (value: number) => string) {
  return {
    indicator: 'dot' as const,
    labelFormatter: (label: unknown) => String(label),
    formatter: (value: unknown, name: unknown) => (
      <div className="flex w-full items-center justify-between gap-3">
        <span className="text-muted-foreground">{labels[String(name)] ?? String(name)}</span>
        <span className="font-medium text-foreground tabular-nums">{format(Number(value))}</span>
      </div>
    )
  }
}

const percentTooltip = createTooltipProps(
  { cpu: 'CPU 使用率', memory: '内存', swap: 'Swap', storage: '磁盘使用率' },
  formatPercent
)
const countTooltip = createTooltipProps(
  { procsTotal: '进程总数', procsRunning: '运行中', tcp: 'TCP', udp: 'UDP' },
  value => `${value} 个`
)
const ioTooltip = createTooltipProps({ diskRead: '读取', diskWrite: '写入' }, formatBytesRate)

interface MonitorServerDetailDrawerProps {
  readonly serverId: number | null
  readonly open: boolean
  readonly refreshIntervalMs: number
  readonly onClose: () => void
}

export function MonitorServerDetailDrawer({
  serverId,
  open,
  refreshIntervalMs,
  onClose
}: MonitorServerDetailDrawerProps) {
  const [range, setRange] = React.useState<MonitorRange>('15m')

  const query = useQuery({
    queryKey: monitorKeys.detail(serverId ?? 0, range),
    queryFn: serverId === null ? skipToken : ({ signal }) => getMonitorServerDetail(serverId, range, signal),
    enabled: open && serverId !== null,
    refetchInterval: open ? refreshIntervalMs : false
  })

  const detail = query.data
  const server = detail?.server
  const info = detail?.info

  const chartData = React.useMemo<ChartPoint[]>(() => {
    if (!detail) {
      return []
    }
    return detail.timestamps.map((timestamp, index) => ({
      timestamp,
      label: formatChartTime(timestamp, range),
      cpu: detail.cpu[index] ?? null,
      memory: detail.memory[index] ?? null,
      swap: detail.swap[index] ?? null,
      storage: detail.storage[index] ?? null,
      procsTotal: detail.procsTotal[index] ?? null,
      procsRunning: detail.procsRunning[index] ?? null,
      diskRead: detail.diskRead[index] ?? null,
      diskWrite: detail.diskWrite[index] ?? null,
      tcp: detail.tcp[index] ?? null,
      udp: detail.udp[index] ?? null
    }))
  }, [detail, range])

  return (
    <EntityDrawer
      open={open}
      onClose={onClose}
      title={server ? `${server.name} 监控` : '服务器监控详情'}
      description={server ? `${server.code} · ${server.internalIp || '—'}` : undefined}
      icon={<Activity className="size-4" />}
      width={48}
    >
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
        {query.isPending ? (
          <div className="flex flex-col gap-4">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-56 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
        ) : !detail || !server || !info ? (
          <QueryState
            state={query.isError ? 'error' : 'empty'}
            title={query.isError ? '监控数据加载失败' : '暂无监控数据'}
            onRetry={() => void query.refetch()}
          />
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted-foreground">机房：{formatServerRoom(server.room)}</span>
                <span className="text-muted-foreground">云平台：{formatServerCloud(server.cloud)}</span>
              </div>
              <div className="inline-flex shrink-0 rounded-lg border bg-background p-0.5">
                {RANGE_OPTIONS.map(option => (
                  <Button
                    key={option.value}
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-pressed={range === option.value}
                    onClick={() => setRange(option.value)}
                    className={
                      range === option.value
                        ? 'h-7 bg-accent px-2.5 text-xs text-accent-foreground hover:bg-accent hover:text-accent-foreground'
                        : 'h-7 px-2.5 text-xs font-normal text-muted-foreground hover:text-primary'
                    }
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-lg border p-3">
              <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-3">
                <InfoItem label="服务器状态">
                  <ServerStatusBadge status={server.status} />
                </InfoItem>
                <InfoItem label="在线时间">{formatUptime(info.uptimeSeconds)}</InfoItem>
                <InfoItem label="负载（1/5/15 分钟）">
                  {info.load1 === null && info.load5 === null && info.load15 === null
                    ? '—'
                    : `${(info.load1 ?? 0).toFixed(2)} / ${(info.load5 ?? 0).toFixed(2)} / ${(info.load15 ?? 0).toFixed(2)}`}
                </InfoItem>
              </div>
              <div className="grid grid-cols-1 gap-x-4 gap-y-3 border-t pt-3 sm:grid-cols-3">
                <InfoItem label="架构">{info.arch || '—'}</InfoItem>
                <InfoItem label="系统名">{info.osName || '—'}</InfoItem>
                <InfoItem label="CPU 架构">{info.cpuModel || '—'}</InfoItem>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-3 sm:grid-cols-4">
                <InfoItem label="内存大小">{formatBytes(info.memTotalBytes)}</InfoItem>
                <InfoItem label="磁盘大小">{formatBytes(info.diskTotalBytes)}</InfoItem>
                <InfoItem label="启动时间">{formatDateTime(info.bootTime)}</InfoItem>
                <InfoItem label="最近活跃时间">{formatDateTime(info.lastActiveTime)}</InfoItem>
              </div>
            </div>

            {hasData(detail.cpu) ? (
              <ChartBlock title="CPU" config={cpuConfig}>
                <LineChart data={chartData} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeOpacity={0.5} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={32} />
                  <YAxis
                    width={44}
                    tickLine={false}
                    axisLine={false}
                    domain={[0, 100]}
                    tickFormatter={value => `${Math.round(Number(value))}%`}
                  />
                  <ChartTooltip cursor={false} content={<ChartTooltipContent {...percentTooltip} />} />
                  <Line
                    dataKey="cpu"
                    type="monotone"
                    stroke="var(--color-cpu)"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ChartBlock>
            ) : (
              <EmptyChart title="CPU" />
            )}

            {hasData(detail.memory) || hasData(detail.swap) ? (
              <ChartBlock title="MEM / Swap" config={memoryConfig}>
                <LineChart data={chartData} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeOpacity={0.5} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={32} />
                  <YAxis
                    width={44}
                    tickLine={false}
                    axisLine={false}
                    domain={[0, 100]}
                    tickFormatter={value => `${Math.round(Number(value))}%`}
                  />
                  <ChartTooltip cursor={false} content={<ChartTooltipContent {...percentTooltip} />} />
                  <ChartLegend verticalAlign="top" content={<ChartLegendContent className="mb-3 justify-end" />} />
                  <Line
                    dataKey="memory"
                    type="monotone"
                    stroke="var(--color-memory)"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                  <Line
                    dataKey="swap"
                    type="monotone"
                    stroke="var(--color-swap)"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ChartBlock>
            ) : (
              <EmptyChart title="MEM / Swap" />
            )}

            {hasData(detail.storage) ? (
              <ChartBlock title="DISK" config={diskConfig}>
                <LineChart data={chartData} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeOpacity={0.5} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={32} />
                  <YAxis
                    width={44}
                    tickLine={false}
                    axisLine={false}
                    domain={[0, 100]}
                    tickFormatter={value => `${Math.round(Number(value))}%`}
                  />
                  <ChartTooltip cursor={false} content={<ChartTooltipContent {...percentTooltip} />} />
                  <Line
                    dataKey="storage"
                    type="monotone"
                    stroke="var(--color-storage)"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ChartBlock>
            ) : (
              <EmptyChart title="DISK" />
            )}

            {hasData(detail.procsTotal) || hasData(detail.procsRunning) ? (
              <ChartBlock title="进程" config={processConfig}>
                <LineChart data={chartData} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeOpacity={0.5} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={32} />
                  <YAxis width={44} tickLine={false} axisLine={false} allowDecimals={false} />
                  <ChartTooltip cursor={false} content={<ChartTooltipContent {...countTooltip} />} />
                  <ChartLegend verticalAlign="top" content={<ChartLegendContent className="mb-3 justify-end" />} />
                  <Line
                    dataKey="procsTotal"
                    type="monotone"
                    stroke="var(--color-procsTotal)"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                  <Line
                    dataKey="procsRunning"
                    type="monotone"
                    stroke="var(--color-procsRunning)"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ChartBlock>
            ) : (
              <EmptyChart title="进程" />
            )}

            {hasData(detail.diskRead) || hasData(detail.diskWrite) ? (
              <ChartBlock title="IO" config={ioConfig}>
                <LineChart data={chartData} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeOpacity={0.5} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={32} />
                  <YAxis
                    width={76}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={value => formatBytesRate(Number(value))}
                  />
                  <ChartTooltip cursor={false} content={<ChartTooltipContent {...ioTooltip} />} />
                  <ChartLegend verticalAlign="top" content={<ChartLegendContent className="mb-3 justify-end" />} />
                  <Line
                    dataKey="diskRead"
                    type="monotone"
                    stroke="var(--color-diskRead)"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                  <Line
                    dataKey="diskWrite"
                    type="monotone"
                    stroke="var(--color-diskWrite)"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ChartBlock>
            ) : (
              <EmptyChart title="IO" />
            )}

            {hasData(detail.tcp) || hasData(detail.udp) ? (
              <ChartBlock title="TCP / UDP" config={sockConfig}>
                <LineChart data={chartData} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeOpacity={0.5} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={32} />
                  <YAxis width={44} tickLine={false} axisLine={false} allowDecimals={false} />
                  <ChartTooltip cursor={false} content={<ChartTooltipContent {...countTooltip} />} />
                  <ChartLegend verticalAlign="top" content={<ChartLegendContent className="mb-3 justify-end" />} />
                  <Line
                    dataKey="tcp"
                    type="monotone"
                    stroke="var(--color-tcp)"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                  <Line
                    dataKey="udp"
                    type="monotone"
                    stroke="var(--color-udp)"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ChartBlock>
            ) : (
              <EmptyChart title="TCP / UDP" />
            )}
          </div>
        )}
      </div>
    </EntityDrawer>
  )
}
