import { Eye, UserMinus } from 'lucide-react'

import { QueryState } from '@/components/query-state'
import { RowActionsMenu } from '@/components/row-actions-menu'
import { Button } from '@/components/ui/button'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { MonitorServerItem } from '@/lib/api/monitor'
import { ServerStatusBadge } from '@/routes/(main)/(app)/asset/server/-components/server-display'

import { formatBytesRate, formatPercent } from './monitor-format'

interface MonitorServerTableProps {
  readonly servers: readonly MonitorServerItem[]
  readonly isLoading: boolean
  readonly emptyTitle?: string
  readonly onOpen: (server: MonitorServerItem) => void
  /** Provided for group panels; omits the 移出分组 action when absent. */
  readonly onRemove?: (server: MonitorServerItem) => void
}

function PercentCell({ value }: { readonly value: number | null }) {
  if (value === null || !Number.isFinite(value)) {
    return <span className="text-sm text-muted-foreground">—</span>
  }
  const clamped = Math.max(0, Math.min(100, value))
  return (
    <div className="flex w-28 flex-col gap-1.5">
      <span className="text-sm tabular-nums">{formatPercent(value)}</span>
      <Progress value={clamped} className="w-full" />
    </div>
  )
}

function NetworkSpeedCell({ upload, download }: { readonly upload: number | null; readonly download: number | null }) {
  return (
    <div className="flex flex-col gap-0.5 text-xs tabular-nums">
      <span>上传 {formatBytesRate(upload)}</span>
      <span>下载 {formatBytesRate(download)}</span>
    </div>
  )
}

export function MonitorServerTable({ servers, isLoading, emptyTitle, onOpen, onRemove }: MonitorServerTableProps) {
  if (servers.length === 0) {
    if (isLoading) {
      return <MonitorServerTableSkeleton />
    }
    return (
      <QueryState
        state="empty"
        title={emptyTitle ?? '暂无服务器'}
        className="min-h-24 rounded-none border-t bg-muted/50 p-4"
      />
    )
  }

  return (
    <div className="scrollbar-thin overflow-x-auto **:data-[slot=table-container]:overflow-visible">
      <Table className="min-w-[1260px] **:data-[slot=table-cell]:px-4 **:data-[slot=table-head]:px-4">
        <TableHeader className="bg-muted/50 [&_tr]:border-y">
          <TableRow>
            <TableHead className="font-medium">名称</TableHead>
            <TableHead className="font-medium">ID</TableHead>
            <TableHead className="font-medium">IP</TableHead>
            <TableHead className="font-medium">状态</TableHead>
            <TableHead className="font-medium">CPU</TableHead>
            <TableHead className="font-medium">MEM</TableHead>
            <TableHead className="font-medium">STG</TableHead>
            <TableHead className="font-medium">上传 / 下载</TableHead>
            <TableHead className="w-20 text-center font-medium">操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {servers.map(server => (
            <TableRow key={server.id} className="cursor-pointer" onClick={() => onOpen(server)}>
              <TableCell className="whitespace-normal">
                <button
                  type="button"
                  className="max-w-56 truncate text-left font-medium text-foreground hover:text-primary"
                  title={server.name}
                  onClick={event => {
                    event.stopPropagation()
                    onOpen(server)
                  }}
                >
                  {server.name}
                </button>
              </TableCell>
              <TableCell className="whitespace-nowrap">{server.code}</TableCell>
              <TableCell className="whitespace-nowrap">{server.internalIp || '—'}</TableCell>
              <TableCell>
                <ServerStatusBadge status={server.status} />
              </TableCell>
              <TableCell>
                <PercentCell value={server.cpu} />
              </TableCell>
              <TableCell>
                <PercentCell value={server.memory} />
              </TableCell>
              <TableCell>
                <PercentCell value={server.storage} />
              </TableCell>
              <TableCell>
                <NetworkSpeedCell upload={server.networkTx} download={server.networkRx} />
              </TableCell>
              <TableCell onClick={event => event.stopPropagation()}>
                <div className="flex justify-center">
                  {onRemove ? (
                    <RowActionsMenu
                      align="end"
                      contentClassName="w-32"
                      primary={
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="查看详情"
                          title="查看详情"
                          onClick={() => onOpen(server)}
                        >
                          <Eye />
                        </Button>
                      }
                    >
                      <DropdownMenuItem variant="destructive" onClick={() => onRemove(server)}>
                        <UserMinus />
                        移出分组
                      </DropdownMenuItem>
                    </RowActionsMenu>
                  ) : (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="查看详情"
                      title="查看详情"
                      onClick={() => onOpen(server)}
                    >
                      <Eye />
                    </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function MonitorServerTableSkeleton() {
  return (
    <div className="overflow-x-auto">
      <Table className="min-w-[1260px] **:data-[slot=table-cell]:px-4 **:data-[slot=table-head]:px-4">
        <TableHeader className="bg-muted/50 [&_tr]:border-y">
          <TableRow>
            {['名称', 'ID', 'IP', '状态', 'CPU', 'MEM', 'STG', '上传 / 下载', '操作'].map(label => (
              <TableHead key={label} className="font-medium">
                {label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: 2 }).map((_, rowIndex) => (
            <TableRow key={rowIndex}>
              {Array.from({ length: 9 }).map((__, cellIndex) => (
                <TableCell key={cellIndex}>
                  <Skeleton className="h-4 w-20" />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
