import { lazy, Suspense, useState } from 'react'

import { cn } from 'cn'
import { ArrowDown, ArrowUp, ChevronRight, Plus, Search } from 'lucide-react'

import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Empty, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

import { open, path, states, timestamp, type Host, type Workspace } from './model'
import { TicketTable } from './Tickets'

const Trends = lazy(() => import('./Trends'))

type HostTableProps = Pick<Workspace, 'project' | 'go'> & {
  hosts: Host[]
  descending?: boolean
  sort?: () => void
}
const percent = (value: number | null) => (value === null ? '—' : `${value}%`)
const head =
  'sticky top-0 z-[1] h-auto border-b bg-muted px-3 py-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground first:pl-4'
const cell = 'px-3 py-3.5 align-middle first:pl-4'

export function HostTable({ hosts, project, go, descending, sort }: HostTableProps) {
  return (
    <div className="[&_[data-slot=table-container]]:overflow-visible">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className={cn(head, 'w-[35%] text-left max-md:w-auto')}>名称 / 位置</TableHead>
            <TableHead className={head}>采集状态</TableHead>
            <TableHead className={cn(head, 'hidden md:table-cell')}>CPU</TableHead>
            <TableHead className={cn(head, 'hidden md:table-cell')}>内存</TableHead>
            <TableHead className={head}>
              {sort ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={sort}
                  className="h-auto gap-1.5 px-0 text-xs font-medium text-muted-foreground hover:bg-transparent hover:text-foreground"
                >
                  最高磁盘 {descending ? <ArrowDown /> : <ArrowUp />}
                </Button>
              ) : (
                '最高磁盘'
              )}
            </TableHead>
            <TableHead className={cn(head, 'hidden md:table-cell')}>最近成功</TableHead>
            <TableHead className={cn(head, 'w-10 pr-4')} aria-label="详情" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {hosts.map(host => {
            const disk = host.disks[0]
            return (
              <TableRow key={host.id} onClick={() => go(path(project, 'servers', host.id))} className="cursor-pointer">
                <TableCell className={cn(cell, 'whitespace-normal')}>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-auto justify-start px-0 py-0 font-medium text-foreground hover:bg-transparent hover:text-primary"
                  >
                    {host.name}
                  </Button>
                  <span className="block text-xs text-muted-foreground">{host.location}</span>
                </TableCell>
                <TableCell className={cell}>
                  <StatusBadge value={host.state} />
                </TableCell>
                <TableCell className={cn(cell, 'hidden md:table-cell')}>{percent(host.cpu)}</TableCell>
                <TableCell className={cn(cell, 'hidden md:table-cell')}>{percent(host.memory)}</TableCell>
                <TableCell className={cell}>
                  {disk ? (
                    <span className={cn('whitespace-nowrap', disk.percent >= 90 && 'text-amber-600')}>
                      {disk.mount} <b className="font-semibold">{disk.percent}%</b>
                    </span>
                  ) : (
                    '—'
                  )}
                </TableCell>
                <TableCell className={cn(cell, 'hidden whitespace-nowrap text-muted-foreground md:table-cell')}>
                  {timestamp(host.last)}
                </TableCell>
                <TableCell className={cn(cell, 'w-10 pr-4 text-right text-muted-foreground')}>
                  <ChevronRight className="ml-auto size-4" />
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      {!hosts.length && (
        <Empty className="rounded-none border-0 py-12">
          <EmptyHeader>
            <EmptyTitle>暂无符合条件的服务器</EmptyTitle>
          </EmptyHeader>
        </Empty>
      )}
    </div>
  )
}

const stateItems = [{ value: 'all', label: '全部采集状态' }, ...states.map(item => ({ value: item, label: item }))]

export function Servers({ project, go, filter = '' }: Workspace & { filter?: string }) {
  const [state, setState] = useState(filter)
  const [query, setQuery] = useState('')
  const [descending, setDescending] = useState(true)
  const [page, setPage] = useState(1)
  const found = project.hosts.filter(
    host => (!state || host.state === state) && (host.name + host.location).includes(query.trim())
  )
  found.sort((first, second) => {
    if (!first.disks.length || !second.disks.length) return second.disks.length - first.disks.length
    return (first.disks[0].percent - second.disks[0].percent) * (descending ? -1 : 1)
  })
  const size = 50
  const pages = Math.ceil(found.length / size)

  return (
    <>
      <div className="mb-5">
        <h1 className="text-2xl font-semibold tracking-tight">服务器</h1>
      </div>
      <Card className="gap-0 py-0">
        <div className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-3">
          <div className="relative max-md:w-full">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="名称或位置"
              value={query}
              onChange={event => {
                setPage(1)
                setQuery(event.target.value)
              }}
              className="w-56 pl-8 max-md:w-full"
            />
          </div>
          <Select
            items={stateItems}
            value={state || 'all'}
            onValueChange={value => {
              setPage(1)
              setState(!value || value === 'all' ? '' : String(value))
            }}
          >
            <SelectTrigger className="w-40 max-md:flex-1" aria-label="采集状态">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {stateItems.map(item => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            onClick={() => {
              setState('')
              setQuery('')
              setPage(1)
              setDescending(true)
            }}
          >
            重置
          </Button>
        </div>
        <HostTable
          hosts={found.slice((page - 1) * size, page * size)}
          project={project}
          go={go}
          descending={descending}
          sort={() => {
            setDescending(!descending)
            setPage(1)
          }}
        />
        <div className="flex flex-wrap items-center justify-end gap-2 border-t px-4 py-3 text-sm">
          <span className="mr-1 text-muted-foreground">共 {found.length} 台</span>
          {Array.from({ length: pages }, (_, index) => (
            <Button
              key={index}
              variant={page === index + 1 ? 'default' : 'outline'}
              size="sm"
              className="min-w-8 px-2"
              onClick={event => {
                setPage(index + 1)
                event.currentTarget.closest('.page')?.scrollTo(0, 0)
              }}
            >
              {index + 1}
            </Button>
          ))}
        </div>
      </Card>
    </>
  )
}

export function HostDetail({
  project,
  tickets,
  go,
  host,
  visible,
  create
}: Workspace & { host: Host; visible: boolean; create: (mount?: string) => void }) {
  const [hours, setHours] = useState(1)
  const [mount, setMount] = useState(host.disks[0]?.mount)
  const pending = tickets.filter(item => item.host === host.id && open(item))

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{host.name}</h1>
        {project.writable ? (
          <Button onClick={() => create(mount)}>
            <Plus /> 创建工单
          </Button>
        ) : null}
      </div>
      <Card>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <StatusBadge value={host.state} />
          {host.location}
          <span className="text-muted-foreground">最近成功：{timestamp(host.last)}</span>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          {host.disks.map(disk => (
            <Button
              key={disk.mount}
              variant={mount === disk.mount ? 'secondary' : 'outline'}
              aria-pressed={mount === disk.mount}
              onClick={() => setMount(disk.mount)}
              className={cn('h-auto items-center gap-3 px-3.5 py-2.5')}
            >
              <span>{disk.mount}</span>
              <strong className={cn('font-semibold', disk.percent >= 90 && 'text-amber-600')}>{disk.percent}%</strong>
              <span className="text-xs font-normal text-muted-foreground">
                剩余 {Math.round((disk.size * (100 - disk.percent)) / 100)} GB
              </span>
            </Button>
          ))}
          {!host.disks.length && <span className="text-sm text-muted-foreground">暂无最新分区数据</span>}
        </div>
      </Card>
      <Card className="mt-5 gap-0 py-0">
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 px-4 py-3">
          <h2 className="text-base font-semibold">资源趋势</h2>
          <div className="inline-flex shrink-0 rounded-lg border bg-background p-0.5">
            {[1, 24, 168].map(value => (
              <Button
                key={value}
                variant="ghost"
                size="sm"
                aria-pressed={hours === value}
                onClick={() => setHours(value)}
                className={cn(
                  'h-7 px-2.5 text-xs font-normal',
                  hours === value
                    ? 'bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground'
                    : 'text-muted-foreground hover:text-primary'
                )}
              >
                {value === 168 ? '7 天' : `${value} 小时`}
              </Button>
            ))}
          </div>
        </div>
        {visible ? (
          host.disks.length ? (
            <Suspense fallback={<Skeleton className="mx-6 h-44" />}>
              <Trends host={host} hours={hours} mount={mount} />
            </Suspense>
          ) : (
            <Empty className="rounded-none border-0 py-12">
              <EmptyHeader>
                <EmptyTitle>暂无可用样本</EmptyTitle>
              </EmptyHeader>
            </Empty>
          )
        ) : null}
      </Card>
      <Card className="mt-5 gap-0 py-0">
        <div className="flex min-h-14 items-center gap-2 px-4 py-3">
          <h2 className="text-base font-semibold">未关闭工单</h2>
          <span className="rounded-md bg-accent px-1.5 py-0.5 text-xs font-medium text-accent-foreground">
            {pending.length}
          </span>
        </div>
        <TicketTable project={project} tickets={pending} go={go} />
      </Card>
    </>
  )
}
