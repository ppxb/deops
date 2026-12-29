import { StrictMode, useEffect, useRef, useState, type RefObject } from 'react'
import { createRoot } from 'react-dom/client'
import { Check, ChevronDown, Database, FolderClosed, Folders, House, LayoutDashboard, Maximize, Minimize, Server, TicketCheck, X } from 'lucide-react'
import { cn } from 'cn'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Separator } from '@/components/ui/separator'
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, useSidebar } from '@/components/ui/sidebar'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { me, path, projects, seed, type Navigate, type Project, type Ticket } from './model'
import { Home, Overview } from './Projects'
import { HostDetail, Servers } from './Servers'
import { NewTicket, TicketDetail, Tickets } from './Tickets'
import './style.css'

const menu = [
  { section: '', label: '项目概览', icon: LayoutDashboard },
  { section: 'servers', label: '服务器', icon: Server },
  { section: 'tickets', label: '工单', icon: TicketCheck },
]

type Tab = { url: string; label: string; project?: Project; section?: string; id?: number; filter?: string; version?: number }
const home: Tab = { url: '/', label: '我的项目' }

function resolve(url: string, tickets: Ticket[]): Tab | undefined {
  if (url === '/') return home
  const match = /^\/projects\/([a-z]+)(?:\/(servers|tickets)(?:\/([1-9]\d*))?)?$/.exec(url)
  const project = projects.find(item => item.id === match?.[1])
  if (!project || !match) return
  const section = match[2] || ''
  if (!match[3]) return { url, project, section, label: menu.find(item => item.section === section)!.label }
  const id = Number(match[3])
  const label = section === 'servers' ? project.hosts.find(host => host.id === id)?.name
    : tickets.some(ticket => ticket.id === id && ticket.project === project.id) ? `工单 #${id}` : undefined
  if (label) return { url, project, section, id, label }
}

const first = resolve(location.pathname, seed)
const initial = first?.project ? [home, first] : [home]
const discard = () => confirm('有未保存的内容，确定放弃吗？')

function AppSidebar({ active, project, go }: { active?: Tab; project?: Project; go: Navigate }) {
  const { isMobile, setOpenMobile } = useSidebar()
  const navigateFromSidebar: Navigate = (target, filter) => {
    if (isMobile) setOpenMobile(false)
    go(target, filter)
  }
  return <Sidebar variant="inset" collapsible="icon">
    <SidebarHeader>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton tooltip="Deops" onClick={() => navigateFromSidebar('/')}>
            <img src="/deops.svg" alt="" className="size-5 shrink-0 object-contain"/>
            <span className="text-base font-semibold">Deops</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarHeader>
    <SidebarContent>
      <SidebarGroup>
        <SidebarMenu className="gap-1">
          <SidebarMenuItem>
            <SidebarMenuButton tooltip="我的项目" isActive={active === home} onClick={() => navigateFromSidebar('/')}>
              <Folders/><span>我的项目</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          {project && menu.map(({ section, label, icon: Icon }) =>
            <SidebarMenuItem key={section}>
              <SidebarMenuButton tooltip={label} isActive={active?.project === project && active?.section === section} onClick={() => navigateFromSidebar(path(project, section))}>
                <Icon/><span>{label}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>)}
        </SidebarMenu>
      </SidebarGroup>
    </SidebarContent>
    <SidebarFooter className="border-t">
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton tooltip="本地模拟数据，刷新页面后重置" className="cursor-default text-muted-foreground hover:bg-transparent active:bg-transparent">
            <Database/><span className="text-xs">本地模拟数据</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarFooter>
  </Sidebar>
}

function FullscreenToggle() {
  const [fullscreen, setFullscreen] = useState(() => Boolean(document.fullscreenElement))
  useEffect(() => {
    const sync = () => setFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  if (!document.fullscreenEnabled) return null
  const label = fullscreen ? '退出全屏' : '进入全屏'
  const toggle = () => {
    const request = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
    void request.catch(() => {})
  }
  return <Tooltip>
    <TooltipTrigger render={<Button variant="outline" size="icon-sm" aria-label={label} aria-pressed={fullscreen} onClick={toggle}/>}>
      {fullscreen ? <Minimize/> : <Maximize/>}
    </TooltipTrigger>
    <TooltipContent side="bottom" sideOffset={8}>{label}</TooltipContent>
  </Tooltip>
}

function Header({ project, go }: { project?: Project; go: Navigate }) {
  return <header className="sticky top-0 z-50 flex h-12 shrink-0 items-center gap-2 overflow-hidden rounded-t-[inherit] border-b bg-background/50 px-4 backdrop-blur-md lg:px-6">
    <SidebarTrigger className="-ml-1"/>
    <Separator orientation="vertical" className="mx-1 h-4 self-center lg:mx-2"/>
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="default" className="gap-2 px-2 font-medium"/>}>
        <FolderClosed className="size-4 text-primary"/>
        <span className="max-w-40 truncate">{project?.name ?? '选择项目'}</span>
        <ChevronDown className="size-3.5 text-muted-foreground"/>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-44">
        {projects.map(item => <DropdownMenuItem key={item.id} onClick={() => go(path(item))} className="gap-2">
          <FolderClosed className="size-4"/><span>{item.name}</span>
          {item === project && <Check className="ml-auto size-3.5"/>}
        </DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
    <div className="flex-1"/>
    <div className="flex shrink-0 items-center gap-3">
      <FullscreenToggle/>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="default" className="gap-2 px-1.5" aria-label="账号菜单"/>}>
          <Avatar size="sm" className="after:border-primary/20">
            <AvatarFallback className="bg-primary font-medium text-primary-foreground">{me.slice(0, 1)}</AvatarFallback>
          </Avatar>
          <span className="hidden sm:inline">{me}</span>
          <ChevronDown className="size-3.5 text-muted-foreground"/>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56 p-2">
          <div className="px-1.5 py-2">
            <div className="text-sm font-semibold">{me} · 模拟账号</div>
            <p className="mt-1 text-xs text-muted-foreground">{project ? `${project.name} · ${project.writable ? '维护者' : '查看者'}` : '未选择项目'}</p>
          </div>
          <DropdownMenuSeparator/>
          <div className="px-1.5 py-1.5 text-xs text-muted-foreground">仅本地演示，刷新页面后重置。</div>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  </header>
}

function Tabbar({ tabs, active, go, close, bar }: {
  tabs: Tab[]
  active?: Tab
  go: Navigate
  close: (tab: Tab) => void
  bar: RefObject<HTMLDivElement | null>
}) {
  return <div data-slot="app-tabbar" className="flex h-[38px] shrink-0 items-stretch border-b bg-muted/30">
    <div ref={bar} className="scrollbar-none flex min-w-0 flex-1 items-stretch gap-0.5 overflow-x-auto px-1.5">
      {tabs.map(tab => <div key={tab.url} data-active={tab === active || undefined} className={cn(
        'group relative flex h-full min-w-0 max-w-40 shrink-0 items-center border-r px-2 text-xs transition-colors',
        tab === active ? 'bg-background text-primary' : 'text-muted-foreground hover:text-foreground',
      )}>
        <button type="button" onClick={() => go(tab.url)} title={tab.label} className={cn('flex h-full min-w-0 flex-1 items-center gap-1.5 outline-none', tab !== home && 'pr-4')}>
          {tab === home && <House className="size-3.5 shrink-0"/>}
          <span className="truncate">{tab.label}</span>
        </button>
        {tab !== home && <button type="button" aria-label={`关闭${tab.label}`} onClick={() => close(tab)} className={cn(
          'absolute inset-y-0 right-1 my-auto flex size-4 items-center justify-center rounded-sm transition-opacity hover:bg-foreground/10 hover:!opacity-100',
          tab === active ? 'opacity-60' : 'opacity-0 group-hover:opacity-60',
        )}><X className="size-3"/></button>}
      </div>)}
    </div>
  </div>
}

function Crumbs({ active, section, go }: { active?: Tab; section?: { section: string; label: string }; go: Navigate }) {
  const project = active?.project
  return <div className="min-w-0 select-none px-4 pb-2 pt-3.5 md:px-6 md:pt-4">
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap overflow-hidden">
        <BreadcrumbItem className="shrink-0">
          {active === home
            ? <BreadcrumbPage className="flex items-center gap-1.5"><House className="size-3.5"/><span>我的项目</span></BreadcrumbPage>
            : <BreadcrumbLink render={<button type="button" onClick={() => go('/')} className="flex items-center gap-1.5"/>}><House className="size-3.5"/><span>我的项目</span></BreadcrumbLink>}
        </BreadcrumbItem>
        {project && <>
          <BreadcrumbSeparator/>
          <BreadcrumbItem className="min-w-0">
            {section
              ? <BreadcrumbLink render={<button type="button" onClick={() => go(path(project))}/>} className="block truncate">{project.name}</BreadcrumbLink>
              : <BreadcrumbPage className="block truncate font-medium text-foreground">{project.name}</BreadcrumbPage>}
          </BreadcrumbItem>
        </>}
        {project && section && <>
          <BreadcrumbSeparator/>
          <BreadcrumbItem className="min-w-0">
            {active?.id
              ? <BreadcrumbLink render={<button type="button" onClick={() => go(path(project, section.section))}/>} className="block truncate">{section.label}</BreadcrumbLink>
              : <BreadcrumbPage className="block truncate font-medium text-foreground">{section.label}</BreadcrumbPage>}
          </BreadcrumbItem>
        </>}
        {active?.id && <>
          <BreadcrumbSeparator/>
          <BreadcrumbItem className="min-w-0">
            <BreadcrumbPage className="block max-w-60 truncate font-medium text-foreground">{active.label}</BreadcrumbPage>
          </BreadcrumbItem>
        </>}
      </BreadcrumbList>
    </Breadcrumb>
  </div>
}

function App() {
  const [tickets, setTickets] = useState(seed)
  const [tabs, setTabs] = useState(initial)
  const [url, setUrl] = useState(location.pathname)
  const [draft, setDraft] = useState<{ host?: number; mount?: string }>()
  const tabBar = useRef<HTMLDivElement>(null)
  const project = tabs[1]?.project
  const active = tabs.find(tab => tab.url === url)
  const section = menu.find(item => item.section === active?.section)

  function navigate(target: string, filter?: string, historyMove = false, data = tickets) {
    const next = resolve(target, data)
    const switching = !next || (next.project && next.project !== project)
    const dirty = document.querySelector(switching || historyMove ? '[data-dirty=true]' : '[role=dialog] [data-dirty=true]')
    if ((switching || historyMove) && dirty && !discard()) {
      if (historyMove) history.pushState(null, '', url)
      return
    }
    const kept = switching ? [home] : tabs
    const existing = kept.find(tab => tab.url === target)
    if (next && !existing) setTabs([...kept, { ...next, filter }])
    else if (existing && filter !== undefined) {
      setTabs(kept.map(tab => tab === existing ? { ...tab, filter, version: (tab.version ?? 0) + 1 } : tab))
    } else if (switching) setTabs(kept)
    setDraft(undefined)
    setUrl(target)
    if (!historyMove && target !== url) history.pushState(null, '', target)
  }

  function close(tab: Tab) {
    if (document.getElementById(tab.url)?.querySelector('[data-dirty=true]') && !discard()) return
    const remaining = tabs.filter(item => item !== tab)
    setTabs(remaining)
    if (active === tab) navigate(remaining[Math.max(0, tabs.indexOf(tab) - 1)].url)
  }

  function save(ticket: Ticket) {
    if (!project?.writable || ticket.project !== project.id) return
    const data = [ticket, ...tickets.filter(item => item.id !== ticket.id)]
    setTickets(data)
    setDraft(undefined)
    navigate(path(project, 'tickets', ticket.id), undefined, false, data)
  }

  useEffect(() => {
    const pop = () => navigate(location.pathname, undefined, true)
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  })

  useEffect(() => {
    document.title = `Deops · ${active?.label ?? '页面不可用'}`
    tabBar.current?.querySelector('[data-active]')?.scrollIntoView({ inline: 'nearest' })
  }, [active])

  const go: Navigate = (target, filter) => navigate(target, filter)
  function page(tab: Tab) {
    if (!tab.project) return <Home tickets={tickets} go={go}/>
    const current = tab.project
    const scoped = tickets.filter(item => item.project === current.id)
    const workspace = { project: current, tickets: scoped, go }
    if (tab.section === 'servers') {
      if (!tab.id) return <Servers {...workspace} filter={tab.filter}/>
      return <HostDetail {...workspace} visible={tab === active} host={current.hosts.find(item => item.id === tab.id)!}
        create={mount => setDraft({ host: tab.id, mount })}/>
    }
    if (tab.section === 'tickets') {
      if (!tab.id) return <Tickets {...workspace} filter={tab.filter} create={() => setDraft({})}/>
      return <TicketDetail {...workspace} ticket={scoped.find(item => item.id === tab.id)!} save={save}/>
    }
    return <Overview {...workspace}/>
  }

  return <TooltipProvider delay={300}>
    <SidebarProvider className="h-svh overflow-hidden">
      <AppSidebar active={active} project={project} go={go}/>
      <SidebarInset className="min-h-0 min-w-0 overflow-hidden peer-data-[variant=inset]:border">
        <Header project={project} go={go}/>
        <Tabbar tabs={tabs} active={active} go={go} close={close} bar={tabBar}/>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-muted/40">
          <Crumbs active={active} section={section} go={go}/>
          <div className="relative min-h-0 flex-1 overflow-hidden">
            {tabs.map(tab => <div className="page h-full overflow-y-auto p-4 pt-1.5 md:p-6 md:pt-2" key={`${tab.url}-${tab.version}`} id={tab.url} hidden={tab !== active}>
              {page(tab)}
            </div>)}
            {!active && <div className="page h-full overflow-y-auto p-4 md:p-6">
              <h1 className="text-2xl font-semibold">页面不存在或无权访问</h1>
              <Button variant="link" className="mt-3 px-0" onClick={() => go('/')}>返回我的项目</Button>
            </div>}
          </div>
        </div>
      </SidebarInset>
      {draft && project?.writable && <NewTicket project={project} host={project.hosts.find(host => host.id === draft.host)} mount={draft.mount}
        id={Math.max(...tickets.map(ticket => ticket.id)) + 1} save={save} cancel={() => setDraft(undefined)}/>}
    </SidebarProvider>
  </TooltipProvider>
}

createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>)
