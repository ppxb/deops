import { useState } from 'react'

import { TypeBadge } from '@/components/data-badge'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Empty, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'

import { cn } from 'cn'
import { Check, ChevronRight, Plus, Search, X } from 'lucide-react'

import {
  createTicket,
  maintainers,
  me,
  open,
  path,
  projects,
  timestamp,
  updated,
  type Host,
  type Navigate,
  type Project,
  type Ticket,
  type Workspace
} from './model'

type TableProps = { project?: Project; tickets: Ticket[]; go: Navigate }

const head =
  'sticky top-0 z-[1] h-auto border-b bg-muted px-3 py-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground first:pl-4'
const cell = 'px-3 py-3.5 align-middle first:pl-4'
const ownerItems = [{ value: 'none', label: '未指派' }, ...maintainers.map(name => ({ value: name, label: name }))]
const ticketStatuses = ['未关闭', '待处理', '处理中', '已关闭', '分配给我']
const statusItems = [{ value: 'all', label: '全部状态' }, ...ticketStatuses.map(item => ({ value: item, label: item }))]

export function TicketTable({ tickets, project, go }: TableProps) {
  return (
    <div className="[&_[data-slot=table-container]]:overflow-visible">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className={cn(head, 'w-[40%] text-left max-md:w-auto')}>工单标题</TableHead>
            <TableHead className={cn(head, 'hidden md:table-cell')}>{project ? '关联服务器' : '所属项目'}</TableHead>
            <TableHead className={head}>状态</TableHead>
            <TableHead className={cn(head, 'hidden md:table-cell')}>负责人</TableHead>
            <TableHead className={cn(head, 'hidden md:table-cell')}>更新时间</TableHead>
            <TableHead className={cn(head, 'w-10 pr-4')} aria-label="详情" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {tickets.map(ticket => {
            const current = project ?? projects.find(item => item.id === ticket.project)!
            const host = current.hosts.find(item => item.id === ticket.host)
            return (
              <TableRow
                key={ticket.id}
                onClick={() => go(path(current, 'tickets', ticket.id))}
                className="cursor-pointer"
              >
                <TableCell className={cn(cell, 'whitespace-normal')}>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-auto justify-start gap-2 px-0 py-0 text-left font-medium whitespace-normal text-foreground hover:bg-transparent hover:text-primary"
                  >
                    <span className="text-xs text-muted-foreground">#{ticket.id}</span>
                    {ticket.title}
                  </Button>
                  <span className="mt-1 block text-xs text-muted-foreground md:hidden">
                    {project ? (host?.name ?? '—') : current.name} · {ticket.owner || '未指派'}
                  </span>
                </TableCell>
                <TableCell className={cn(cell, 'hidden md:table-cell')}>
                  {project ? (
                    (host?.name ?? '—')
                  ) : (
                    <TypeBadge tone={current.id === 'campus' ? 'blue' : 'violet'} label={current.name} />
                  )}
                </TableCell>
                <TableCell className={cell}>
                  <StatusBadge value={ticket.status} />
                </TableCell>
                <TableCell className={cn(cell, 'hidden md:table-cell')}>{ticket.owner || '未指派'}</TableCell>
                <TableCell className={cn(cell, 'hidden whitespace-nowrap text-muted-foreground md:table-cell')}>
                  {timestamp(updated(ticket))}
                </TableCell>
                <TableCell className={cn(cell, 'w-10 pr-4 text-right text-muted-foreground')}>
                  <ChevronRight className="ml-auto size-4" />
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      {!tickets.length && (
        <Empty className="rounded-none border-0 py-12">
          <EmptyHeader>
            <EmptyTitle>暂无符合条件的工单</EmptyTitle>
          </EmptyHeader>
        </Empty>
      )}
    </div>
  )
}

export function Tickets({
  project,
  tickets,
  go,
  filter = '',
  create
}: Workspace & { filter?: string; create: () => void }) {
  const [status, setStatus] = useState(filter)
  const [query, setQuery] = useState('')
  const shown = tickets.filter(
    ticket =>
      `#${ticket.id} ${ticket.title}`.includes(query.trim()) &&
      (!status ||
        status === ticket.status ||
        (status === '未关闭' && open(ticket)) ||
        (status === '分配给我' && ticket.owner === me && open(ticket)))
  )

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">工单</h1>
        {project.writable ? (
          <Button onClick={create}>
            <Plus /> 创建工单
          </Button>
        ) : null}
      </div>
      <Card className="gap-0 py-0">
        <div className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-3">
          <div className="relative max-md:w-full">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="工单标题或编号"
              value={query}
              onChange={event => setQuery(event.target.value)}
              className="w-60 pl-8 max-md:w-full"
            />
          </div>
          <Select
            items={statusItems}
            value={status || 'all'}
            onValueChange={value => setStatus(!value || value === 'all' ? '' : String(value))}
          >
            <SelectTrigger className="w-36 max-md:flex-1" aria-label="工单状态">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {statusItems.map(item => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            onClick={() => {
              setStatus('')
              setQuery('')
            }}
          >
            重置
          </Button>
        </div>
        <TicketTable tickets={shown} project={project} go={go} />
      </Card>
    </>
  )
}

type Save = (ticket: Ticket) => void
type DraftProps = { project: Project; host?: Host; mount?: string; id: number; save: Save; cancel: () => void }

export function NewTicket({ project, host, mount, id, save, cancel }: DraftProps) {
  const [dirty, setDirty] = useState(false)
  const [owner, setOwner] = useState('')
  const disk = host?.disks.find(item => item.mount === mount)
  const title = disk ? `${host?.name} ${mount} 磁盘使用率 ${disk.percent}%` : ''

  function dismiss() {
    if (!dirty || confirm('放弃未保存的工单？')) cancel()
  }

  return (
    <Sheet
      open
      onOpenChange={open => {
        if (!open) dismiss()
      }}
    >
      <SheetContent
        side="right"
        showCloseButton={false}
        className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[520px]"
      >
        <SheetDescription className="sr-only">填写工单信息</SheetDescription>
        <form
          data-dirty={dirty}
          onChange={() => setDirty(true)}
          onSubmit={event => {
            event.preventDefault()
            const data = new FormData(event.currentTarget)
            const field = (name: string) => String(data.get(name)).trim()
            if (!field('title') || !field('body')) return alert('请填写工单标题和问题描述')
            save(createTicket(project, id, field('title'), field('body'), owner, host, mount))
          }}
          className="flex h-full flex-col"
        >
          <div className="flex items-center justify-between border-b px-6 py-4">
            <SheetTitle>创建工单</SheetTitle>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="取消" onClick={dismiss}>
              <X />
            </Button>
          </div>
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-6 text-sm">
            <div className="text-muted-foreground">
              {project.name}
              {host ? ` / ${host.name}` : ''}
            </div>
            {disk && host ? (
              <div className="rounded-md bg-accent px-3.5 py-3 text-sm text-accent-foreground">
                观测快照 · {disk.mount} 使用率 {disk.percent}% · {timestamp(host.last)}
              </div>
            ) : null}
            <label className="grid gap-2">
              工单标题
              <Input name="title" required maxLength={100} defaultValue={title} />
            </label>
            <label className="grid gap-2">
              问题描述
              <Textarea name="body" placeholder="描述问题及影响" required rows={5} />
            </label>
            <div className="grid gap-2">
              <span>负责人</span>
              <Select
                items={ownerItems}
                value={owner || 'none'}
                onValueChange={value => {
                  setDirty(true)
                  setOwner(!value || value === 'none' ? '' : String(value))
                }}
              >
                <SelectTrigger className="w-full" aria-label="负责人">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ownerItems.map(item => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex justify-end gap-3 border-t px-6 py-4">
            <Button type="button" variant="outline" onClick={dismiss}>
              取消
            </Button>
            <Button type="submit">创建工单</Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  )
}

export function TicketDetail({ project, ticket, go, save }: Workspace & { ticket: Ticket; save: Save }) {
  const [note, setNote] = useState('')
  const [mode, setMode] = useState('备注')
  const host = project.hosts.find(item => item.id === ticket.host)
  const disk = ticket.snapshot
  const pending = ticket.status === '待处理'
  const closed = !open(ticket)
  const action = closed ? '重开' : mode
  const prompt = action === '重开' ? '重开原因' : action === '关闭' ? '处理结论' : '处理备注'

  function record(kind: string, body = '') {
    const next = { ...ticket, events: [...ticket.events, { actor: me, action: kind, body, time: Date.now() }] }
    if (kind === '指派') next.owner = body
    if (kind === '接手') {
      next.status = '处理中'
      next.owner = me
    }
    if (kind === '关闭') next.status = '已关闭'
    if (kind === '重开') {
      next.status = '待处理'
      next.owner = ''
    }
    if (['关闭', '重开', '备注'].includes(kind)) {
      setNote('')
      setMode('备注')
    }
    save(next)
  }

  return (
    <>
      <div className="mb-5">
        <h1 className="text-2xl font-semibold tracking-tight">
          #{ticket.id} {ticket.title}
        </h1>
      </div>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_290px]">
        <Card>
          <div className="flex flex-col gap-5">
            <div className="space-y-3">
              <h2 className="text-base font-semibold">问题描述</h2>
              <div className="leading-relaxed break-words whitespace-pre-wrap">{ticket.description}</div>
              {disk ? (
                <div className="rounded-md bg-accent px-3.5 py-3 text-sm text-accent-foreground">
                  观测快照 · {disk.mount} 使用率 {disk.percent}% · {timestamp(disk.time)}
                </div>
              ) : null}
            </div>
            <div className="space-y-4">
              <h2 className="text-base font-semibold">处理记录</h2>
              <ol className="ml-1.5 space-y-5 border-l">
                {ticket.events.map((item, index) => (
                  <li key={index} className="relative pl-4">
                    <span className="absolute top-1.5 -left-[5px] size-2.5 rounded-full bg-primary ring-2 ring-background" />
                    <div>
                      <b className="font-medium">{item.actor}</b> · {item.action}{' '}
                      <span className="ml-2 text-xs text-muted-foreground">{timestamp(item.time)}</span>
                    </div>
                    {item.body ? (
                      <div className="mt-1.5 leading-relaxed break-words whitespace-pre-wrap text-muted-foreground">
                        {item.body}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ol>
            </div>
            {project.writable ? (
              <form
                className="flex flex-col gap-4"
                data-dirty={!!note}
                onSubmit={event => {
                  event.preventDefault()
                  if (note.trim()) record(action, note.trim())
                }}
              >
                <label className="grid gap-2 text-sm">
                  {prompt}
                  <Textarea
                    rows={3}
                    required
                    placeholder={`请填写${prompt}`}
                    value={note}
                    onChange={event => setNote(event.target.value)}
                  />
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  {mode === '关闭' ? (
                    <Button type="button" variant="outline" onClick={() => setMode('备注')}>
                      取消关闭
                    </Button>
                  ) : null}
                  <Button type="submit" disabled={!note.trim()}>
                    {action === '备注' ? '添加备注' : `确认${action}`}
                  </Button>
                </div>
              </form>
            ) : null}
          </div>
        </Card>
        <Card className="max-md:order-first">
          <div className="flex flex-col gap-4 text-sm">
            <h2 className="text-base font-semibold">工单信息</h2>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">状态</span>
              <StatusBadge value={ticket.status} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">负责人</span>
              {project.writable && !closed ? (
                <Select
                  items={ownerItems}
                  value={ticket.owner || 'none'}
                  onValueChange={value => record('指派', !value || value === 'none' ? '' : String(value))}
                >
                  <SelectTrigger className="w-32" aria-label="指派负责人">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ownerItems.map(item => (
                      <SelectItem
                        key={item.value}
                        value={item.value}
                        disabled={item.value === 'none' && !!ticket.owner}
                      >
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <span>{ticket.owner || '未指派'}</span>
              )}
            </div>
            {host ? (
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">关联服务器</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => go(path(project, 'servers', host.id))}
                  className="h-auto max-w-[65%] truncate px-0 py-0 font-normal text-primary hover:bg-transparent hover:underline"
                >
                  {host.name}
                </Button>
              </div>
            ) : null}
            {project.writable && !closed ? (
              <Button
                onClick={() => {
                  if (pending) record('接手')
                  else {
                    setMode('关闭')
                    document
                      .getElementById(path(project, 'tickets', ticket.id))
                      ?.querySelector('textarea')
                      ?.focus()
                  }
                }}
              >
                <Check /> {pending ? '接手工单' : '关闭工单'}
              </Button>
            ) : null}
          </div>
        </Card>
      </div>
    </>
  )
}
