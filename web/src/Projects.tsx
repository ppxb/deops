import { useState, type CSSProperties } from 'react'

import { cn } from 'cn'
import { ArrowRight, ChevronRight, LayoutGrid, List, Search, Server } from 'lucide-react'

import { TypeBadge } from '@/components/data-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'

import { me, open, path, projects, type Navigate, type Ticket, type Workspace } from './model'
import { ProjectArt } from './ProjectArt'
import { HostTable } from './Servers'
import { TicketTable } from './Tickets'

function Count({ children }: { children: number }) {
  return (
    <span className="rounded-md bg-accent px-1.5 py-0.5 text-xs font-medium text-accent-foreground">{children}</span>
  )
}

const palettes: Record<string, CSSProperties> = {
  campus: { '--accent': '#2765e8', '--tint': '#e1eeff', '--art': '#85b7ff' } as CSSProperties,
  lab: { '--accent': '#7451d3', '--tint': '#eee9ff', '--art': '#aca0f9' } as CSSProperties
}

function ProjectCard({ project, tickets, go, list }: Workspace & { list?: boolean }) {
  const campus = project.id === 'campus'
  const stats = [
    ['采集失败', project.hosts.filter(host => host.state === '采集失败').length, 'servers', '采集失败'],
    ['数据未知', project.hosts.filter(host => host.state === '数据未知').length, 'servers', '数据未知'],
    ['未关闭工单', tickets.length, 'tickets', '未关闭'],
    ['分配给我', tickets.filter(ticket => ticket.owner === me).length, 'tickets', '分配给我']
  ] as const

  return (
    <Card
      style={palettes[project.id]}
      className={cn('gap-0 overflow-hidden py-0', list && 'grid grid-cols-[35%_1fr] max-md:grid-cols-1')}
    >
      <Button
        variant="ghost"
        size="lg"
        onClick={() => go(path(project))}
        className={cn(
          'group/cover relative flex w-full flex-col items-start overflow-hidden rounded-none bg-[linear-gradient(110deg,#fff,rgba(255,255,255,0.28)),var(--tint)] px-6 text-left whitespace-normal transition-colors hover:bg-transparent hover:text-[var(--accent)]',
          list
            ? 'h-full min-h-24 justify-center gap-1.5 max-md:h-auto max-md:flex-row max-md:items-center max-md:justify-between max-md:px-4 max-md:py-3'
            : 'h-36 justify-center gap-3.5'
        )}
      >
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute top-0 right-[2%] h-full w-1/2 text-[var(--art)] transition-transform duration-200 group-hover/cover:-translate-y-0.5 max-[1100px]:w-[44%]',
            list && 'hidden'
          )}
        >
          <ProjectArt campus={campus} className="size-full" />
        </span>
        <span className="relative inline-flex items-center gap-1.5 text-xl font-semibold">
          {project.name}
          <ChevronRight className="size-4 text-muted-foreground" />
        </span>
        <span className="relative inline-flex items-center gap-1.5 text-muted-foreground">
          <TypeBadge
            tone={project.writable ? 'blue' : 'neutral'}
            label={project.writable ? '维护者' : '查看者'}
            className={cn(list && 'max-md:hidden')}
          />
          <Server className="ml-1.5 size-4" />
          {project.hosts.length} 台服务器
        </span>
      </Button>
      <CardContent className={cn('grid grid-cols-4 px-0', list && 'content-center')}>
        {stats.map(([name, count, section, filter], index) => (
          <Button
            key={name}
            variant="ghost"
            size="sm"
            onClick={() => go(path(project, section), filter)}
            className="group/stat relative h-auto flex-col items-center gap-1 rounded-none px-1 text-xs font-normal text-muted-foreground hover:bg-transparent hover:text-primary"
          >
            {index > 0 ? <span aria-hidden className="absolute top-1/2 left-0 h-9 -translate-y-1/2 border-l" /> : null}
            <span>{name}</span>
            <strong
              className={cn(
                'text-2xl leading-tight font-semibold text-foreground group-hover/stat:text-primary',
                name === '采集失败' && count > 0 && 'text-red-600 group-hover/stat:text-red-600'
              )}
            >
              {count}
            </strong>
          </Button>
        ))}
      </CardContent>
    </Card>
  )
}

export function Home({ tickets, go }: { tickets: Ticket[]; go: Navigate }) {
  const [query, setQuery] = useState('')
  const [list, setList] = useState(false)
  const [mine, setMine] = useState(false)
  const shown = projects.filter(item => item.name.includes(query.trim()))
  const pending = tickets.filter(open)
  const filtered = pending.filter(
    ticket => (!mine || ticket.owner === me) && shown.some(item => item.id === ticket.project)
  )

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">我的项目</h1>
        <div className="flex items-center gap-3 max-md:w-full">
          <div className="relative max-md:flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="搜索项目名称"
              value={query}
              onChange={event => setQuery(event.target.value)}
              className="w-56 pl-8 max-md:w-full"
            />
          </div>
          <div className="inline-flex shrink-0 rounded-lg border bg-background p-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="卡片视图"
              aria-pressed={!list}
              onClick={() => setList(false)}
              className={cn(
                'text-muted-foreground',
                !list && 'bg-accent text-primary hover:bg-accent hover:text-primary'
              )}
            >
              <LayoutGrid />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="列表视图"
              aria-pressed={list}
              onClick={() => setList(true)}
              className={cn(
                'text-muted-foreground',
                list && 'bg-accent text-primary hover:bg-accent hover:text-primary'
              )}
            >
              <List />
            </Button>
          </div>
        </div>
      </div>
      <div className={cn('mb-5 grid gap-5 md:grid-cols-2', list && 'grid-cols-1 gap-2.5 md:grid-cols-1')}>
        {shown.map(item => (
          <ProjectCard
            key={item.id}
            project={item}
            tickets={pending.filter(ticket => ticket.project === item.id)}
            go={go}
            list={list}
          />
        ))}
        {!shown.length && (
          <div className="col-span-full rounded-xl border bg-card p-12 text-center text-sm text-muted-foreground">
            未找到匹配的项目
          </div>
        )}
      </div>
      <Card className="gap-0 py-0">
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 px-4 py-3">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            未关闭工单 <Count>{filtered.length}</Count>
          </h2>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-muted-foreground">
            只看分配给我
            <Switch checked={mine} onCheckedChange={setMine} />
          </label>
        </div>
        <TicketTable tickets={filtered} go={go} />
      </Card>
    </>
  )
}

export function Overview({ project, tickets, go }: Workspace) {
  const attention = project.hosts.filter(
    host => ['采集失败', '数据未知'].includes(host.state) || host.disks[0]?.percent >= 90
  )
  const mine = tickets.filter(ticket => open(ticket) && ticket.owner === me)

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{project.name}</h1>
        <TypeBadge tone={project.writable ? 'blue' : 'neutral'} label={project.writable ? '维护者' : '查看者'} />
      </div>
      <Card className="gap-0 py-0">
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 px-4 py-3">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            需关注的服务器 <Count>{attention.length}</Count>
          </h2>
          <Button variant="ghost" size="sm" className="text-primary" onClick={() => go(path(project, 'servers'), '')}>
            全部服务器 <ArrowRight />
          </Button>
        </div>
        <HostTable hosts={attention} project={project} go={go} />
      </Card>
      <Card className="mt-5 gap-0 py-0">
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 px-4 py-3">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            我的未结工单 <Count>{mine.length}</Count>
          </h2>
          <Button variant="ghost" size="sm" className="text-primary" onClick={() => go(path(project, 'tickets'), '')}>
            全部工单 <ArrowRight />
          </Button>
        </div>
        <TicketTable project={project} tickets={mine} go={go} />
      </Card>
    </>
  )
}
