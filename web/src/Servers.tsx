import { lazy, Suspense, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronRight, Plus, Search } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { StatusBadge } from '@/components/StatusBadge'
import { open, path, states, timestamp, type Host, type Workspace } from './model'
import { TicketTable } from './Tickets'

const Trends = lazy(() => import('./Trends'))

type HostTableProps = Pick<Workspace, 'project' | 'go'> & { hosts: Host[]; descending?: boolean; sort?: () => void }
const percent = (value: number | null) => value === null ? '—' : `${value}%`
const head = 'sticky top-0 z-[1] border-b bg-muted px-3 py-2.5 text-left text-xs font-medium whitespace-nowrap text-muted-foreground first:pl-6'
const cell = 'border-b px-3 py-3.5 align-middle first:pl-6'

export function HostTable({ hosts, project, go, descending, sort }: HostTableProps) {
  return <div className="overflow-x-auto">
    <table className="w-full border-separate border-spacing-0 text-sm">
      <thead><tr>
        <th className={cn(head, 'w-[35%] max-md:w-auto')}>名称 / 位置</th>
        <th className={head}>采集状态</th>
        <th className={cn(head, 'hidden md:table-cell')}>CPU</th>
        <th className={cn(head, 'hidden md:table-cell')}>内存</th>
        <th className={head}>{sort
          ? <button type="button" onClick={sort} className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">最高磁盘 {descending ? <ArrowDown className="size-3.5"/> : <ArrowUp className="size-3.5"/>}</button>
          : '最高磁盘'}</th>
        <th className={cn(head, 'hidden md:table-cell')}>最近成功</th>
        <th className={cn(head, 'w-10 pr-6')} aria-label="详情"/>
      </tr></thead>
      <tbody className="[&>tr:last-child>td]:border-0">
        {hosts.map(host => {
          const disk = host.disks[0]
          return <tr key={host.id} onClick={() => go(path(project, 'servers', host.id))} className="cursor-pointer transition-colors hover:bg-muted/40">
            <td className={cell}>
              <button type="button" className="text-left font-medium text-foreground transition-colors hover:text-primary">{host.name}</button>
              <span className="block text-xs text-muted-foreground">{host.location}</span>
            </td>
            <td className={cell}><StatusBadge value={host.state}/></td>
            <td className={cn(cell, 'hidden md:table-cell')}>{percent(host.cpu)}</td>
            <td className={cn(cell, 'hidden md:table-cell')}>{percent(host.memory)}</td>
            <td className={cell}>{disk
              ? <span className={cn('whitespace-nowrap', disk.percent >= 90 && 'text-amber-600')}>{disk.mount} <b className="font-semibold">{disk.percent}%</b></span>
              : '—'}</td>
            <td className={cn(cell, 'hidden whitespace-nowrap text-muted-foreground md:table-cell')}>{timestamp(host.last)}</td>
            <td className={cn(cell, 'w-10 pr-6 text-right text-muted-foreground')}><ChevronRight className="ml-auto size-4"/></td>
          </tr>
        })}
      </tbody>
    </table>
    {!hosts.length && <div className="py-12 text-center text-sm text-muted-foreground">暂无符合条件的服务器</div>}
  </div>
}

const stateItems = [
  { value: 'all', label: '全部采集状态' },
  ...states.map(item => ({ value: item, label: item })),
]

export function Servers({ project, go, filter = '' }: Workspace & { filter?: string }) {
  const [state, setState] = useState(filter)
  const [query, setQuery] = useState('')
  const [descending, setDescending] = useState(true)
  const [page, setPage] = useState(1)
  const found = project.hosts.filter(host => (!state || host.state === state) && (host.name + host.location).includes(query.trim()))
  found.sort((first, second) => {
    if (!first.disks.length || !second.disks.length) return second.disks.length - first.disks.length
    return (first.disks[0].percent - second.disks[0].percent) * (descending ? -1 : 1)
  })
  const size = 50
  const pages = Math.ceil(found.length / size)
  return <>
    <div className="mb-5"><h1 className="text-2xl font-semibold tracking-tight">服务器</h1></div>
    <section className="rounded-xl border bg-card shadow-sm">
      <div className="flex min-h-14 flex-wrap items-center gap-3 px-6 py-3 max-md:px-4">
        <div className="relative max-md:w-full">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/>
          <Input type="search" placeholder="名称或位置" value={query} onChange={event => { setPage(1); setQuery(event.target.value) }} className="w-56 pl-8 max-md:w-full"/>
        </div>
        <Select items={stateItems} value={state || 'all'} onValueChange={value => { setPage(1); setState(!value || value === 'all' ? '' : String(value)) }}>
          <SelectTrigger className="w-40 max-md:flex-1" aria-label="采集状态"><SelectValue/></SelectTrigger>
          <SelectContent>{stateItems.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
        </Select>
        <Button variant="outline" onClick={() => { setState(''); setQuery(''); setPage(1); setDescending(true) }}>重置</Button>
      </div>
      <HostTable hosts={found.slice((page - 1) * size, page * size)} project={project} go={go} descending={descending}
        sort={() => { setDescending(!descending); setPage(1) }}/>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t px-6 py-3 text-sm">
        <span className="mr-1 text-muted-foreground">共 {found.length} 台</span>
        {Array.from({ length: pages }, (_, index) => <Button key={index} variant={page === index + 1 ? 'default' : 'outline'} size="sm" className="min-w-8 px-2" onClick={event => {
          setPage(index + 1)
          event.currentTarget.closest('.page')?.scrollTo(0, 0)
        }}>{index + 1}</Button>)}
      </div>
    </section>
  </>
}

export function HostDetail({ project, tickets, go, host, visible, create }: Workspace & { host: Host; visible: boolean; create: (mount?: string) => void }) {
  const [hours, setHours] = useState(1)
  const [mount, setMount] = useState(host.disks[0]?.mount)
  const pending = tickets.filter(item => item.host === host.id && open(item))
  return <>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">{host.name}</h1>
      {project.writable && <Button onClick={() => create(mount)}><Plus className="size-4"/>创建工单</Button>}
    </div>
    <section className="rounded-xl border bg-card p-6 shadow-sm">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <StatusBadge value={host.state}/>{host.location}
        <span className="text-muted-foreground">最近成功：{timestamp(host.last)}</span>
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        {host.disks.map(disk => <button key={disk.mount} type="button" aria-pressed={mount === disk.mount} onClick={() => setMount(disk.mount)}
          className={cn('inline-flex items-center gap-3 rounded-lg border bg-background px-3.5 py-2.5 text-sm transition-colors hover:border-primary', mount === disk.mount && 'border-primary bg-accent text-accent-foreground ring-1 ring-primary/30')}>
          <span>{disk.mount}</span>
          <strong className={cn('font-semibold', disk.percent >= 90 && 'text-amber-600')}>{disk.percent}%</strong>
          <span className="text-xs text-muted-foreground">剩余 {Math.round(disk.size * (100 - disk.percent) / 100)} GB</span>
        </button>)}
        {!host.disks.length && <span className="text-sm text-muted-foreground">暂无最新分区数据</span>}
      </div>
    </section>
    <section className="mt-5 rounded-xl border bg-card shadow-sm">
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 px-6 py-3">
        <h2 className="text-base font-semibold">资源趋势</h2>
        <div className="inline-flex shrink-0 rounded-lg border bg-background p-0.5">
          {[1, 24, 168].map(value => <button key={value} type="button" aria-pressed={hours === value} onClick={() => setHours(value)}
            className={cn('rounded-md px-2.5 py-1 text-xs transition-colors', hours === value ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground hover:text-primary')}>
            {value === 168 ? '7 天' : `${value} 小时`}
          </button>)}
        </div>
      </div>
      {visible && (host.disks.length ? <Suspense fallback={<div className="py-12 text-center text-sm text-muted-foreground">正在加载趋势图…</div>}><Trends host={host} hours={hours} mount={mount}/></Suspense>
        : <div className="py-12 text-center text-sm text-muted-foreground">暂无可用样本</div>)}
    </section>
    <section className="mt-5 rounded-xl border bg-card shadow-sm">
      <div className="flex min-h-14 items-center gap-2 px-6 py-3">
        <h2 className="text-base font-semibold">未关闭工单</h2>
        <span className="rounded-md bg-accent px-1.5 py-0.5 text-xs font-medium text-accent-foreground">{pending.length}</span>
      </div>
      <TicketTable project={project} tickets={pending} go={go}/>
    </section>
  </>
}
