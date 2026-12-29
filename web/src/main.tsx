import { StrictMode, useEffect, useState, type CSSProperties } from 'react'
import { createRoot } from 'react-dom/client'

import { Database, Folders, LayoutDashboard, Server, TicketCheck } from 'lucide-react'

import { AdminHeader } from '@/components/app-shell/header/admin-header'
import { ShellContent } from '@/components/app-shell/shell-content'
import { Tabbar } from '@/components/app-shell/tabbar/tabbar'
import type { BreadcrumbItemData } from '@/components/app-shell/app-breadcrumb'
import { Button } from '@/components/ui/button'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  useSidebar
} from '@/components/ui/sidebar'
import { TooltipProvider } from '@/components/ui/tooltip'

import { path, projects, seed, type Navigate, type Project, type Tab, type Ticket } from './model'
import { Home, Overview } from './Projects'
import { HostDetail, Servers } from './Servers'
import { NewTicket, TicketDetail, Tickets } from './Tickets'
import './style.css'

const menu = [
  { section: '', label: '项目概览', icon: LayoutDashboard },
  { section: 'servers', label: '服务器', icon: Server },
  { section: 'tickets', label: '工单', icon: TicketCheck }
]

const home: Tab = { url: '/', label: '我的项目' }

function resolve(url: string, tickets: Ticket[]): Tab | undefined {
  if (url === '/') return home
  const match = /^\/projects\/([a-z]+)(?:\/(servers|tickets)(?:\/([1-9]\d*))?)?$/.exec(url)
  const project = projects.find(item => item.id === match?.[1])
  if (!project || !match) return undefined
  const section = match[2] || ''
  if (!match[3]) return { url, project, section, label: menu.find(item => item.section === section)!.label }
  const id = Number(match[3])
  const label =
    section === 'servers'
      ? project.hosts.find(host => host.id === id)?.name
      : tickets.some(ticket => ticket.id === id && ticket.project === project.id)
        ? `工单 #${id}`
        : undefined
  if (label) return { url, project, section, id, label }
  return undefined
}

const first = resolve(location.pathname, seed)
const initial = first?.project ? [home, first] : [home]
const discard = () => confirm('有未保存的内容，确定放弃吗？')
const shellStyle = {
  '--sidebar-width': 'var(--app-sidebar-width)',
  '--sidebar-width-icon': '3rem',
  '--app-sidebar-width': '272px',
  '--app-header-offset': '0px'
} as CSSProperties

function AppSidebar({ active, project, go }: { active?: Tab; project?: Project; go: Navigate }) {
  const { isMobile, setOpenMobile } = useSidebar()
  const navigateFromSidebar: Navigate = (target, filter) => {
    if (isMobile) setOpenMobile(false)
    go(target, filter)
  }

  return (
    <Sidebar variant="inset" collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip="Deops" onClick={() => navigateFromSidebar('/')}>
              <img src="/deops.svg" alt="" className="size-5 shrink-0 object-contain" />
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
                <Folders />
                <span>我的项目</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
            {project &&
              menu.map(({ section, label, icon: Icon }) => (
                <SidebarMenuItem key={section}>
                  <SidebarMenuButton
                    tooltip={label}
                    isActive={active?.project === project && active?.section === section}
                    onClick={() => navigateFromSidebar(path(project, section))}
                  >
                    <Icon />
                    <span>{label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip="本地模拟数据，刷新页面后重置"
              className="cursor-default text-muted-foreground hover:bg-transparent active:bg-transparent"
            >
              <Database />
              <span className="text-xs">本地模拟数据</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}

function breadcrumbItems(
  active: Tab | undefined,
  section: { section: string; label: string } | undefined
): BreadcrumbItemData[] {
  const items: BreadcrumbItemData[] = [
    { id: 'app-home', title: '我的项目', url: active && active !== home ? '/' : undefined }
  ]
  const project = active?.project
  if (project) {
    items.push({ id: `project-${project.id}`, title: project.name, url: section ? path(project) : undefined })
  }
  if (project && section) {
    items.push({
      id: `section-${section.section}`,
      title: section.label,
      url: active?.id ? path(project, section.section) : undefined
    })
  }
  if (project && active?.id) {
    items.push({ id: `detail-${active.url}`, title: active.label })
  }
  return items
}

function App() {
  const [tickets, setTickets] = useState(seed)
  const [tabs, setTabs] = useState(initial)
  const [url, setUrl] = useState(location.pathname)
  const [draft, setDraft] = useState<{ host?: number; mount?: string }>()
  const project = tabs[1]?.project
  const active = tabs.find(tab => tab.url === url)
  const section = menu.find(item => item.section === active?.section)

  function navigate(target: string, filter?: string, historyMove = false, data = tickets) {
    const next = resolve(target, data)
    const switching = !next || (next.project && next.project !== project)
    const dirty = document.querySelector(
      switching || historyMove ? '[data-dirty=true]' : '[role=dialog] [data-dirty=true]'
    )
    if ((switching || historyMove) && dirty && !discard()) {
      if (historyMove) history.pushState(null, '', url)
      return
    }
    const kept = switching ? [home] : tabs
    const existing = kept.find(tab => tab.url === target)
    if (next && !existing) setTabs([...kept, { ...next, filter }])
    else if (existing && filter !== undefined) {
      setTabs(kept.map(tab => (tab === existing ? { ...tab, filter, version: (tab.version ?? 0) + 1 } : tab)))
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
  }, [active])

  const go: Navigate = (target, filter) => navigate(target, filter)

  function page(tab: Tab) {
    if (!tab.project) return <Home tickets={tickets} go={go} />
    const current = tab.project
    const scoped = tickets.filter(item => item.project === current.id)
    const workspace = { project: current, tickets: scoped, go }
    if (tab.section === 'servers') {
      if (!tab.id) return <Servers {...workspace} filter={tab.filter} />
      return (
        <HostDetail
          {...workspace}
          visible={tab === active}
          host={current.hosts.find(item => item.id === tab.id)!}
          create={mount => setDraft({ host: tab.id, mount })}
        />
      )
    }
    if (tab.section === 'tickets') {
      if (!tab.id) return <Tickets {...workspace} filter={tab.filter} create={() => setDraft({})} />
      return <TicketDetail {...workspace} ticket={scoped.find(item => item.id === tab.id)!} save={save} />
    }
    return <Overview {...workspace} />
  }

  const crumbs = breadcrumbItems(active, section)

  return (
    <TooltipProvider delay={300}>
      <SidebarProvider className="h-svh overflow-hidden" style={shellStyle}>
        <AppSidebar active={active} project={project} go={go} />
        <SidebarInset className="min-h-0 min-w-0 overflow-hidden [--dashboard-header-height:--spacing(12)] peer-data-[variant=inset]:border">
          <AdminHeader project={project} onSelectProject={item => go(path(item))} />
          <Tabbar tabs={tabs} active={active} home={home} go={go} close={close} />
          <ShellContent breadcrumbItems={crumbs} onNavigate={destination => go(destination)}>
            {tabs.map(tab => (
              <div
                className="page h-full overflow-y-auto"
                key={`${tab.url}-${tab.version}`}
                id={tab.url}
                hidden={tab !== active}
              >
                {page(tab)}
              </div>
            ))}
            {!active && (
              <div className="page h-full overflow-y-auto">
                <h1 className="text-2xl font-semibold">页面不存在或无权访问</h1>
                <Button variant="link" className="mt-3 px-0" onClick={() => go('/')}>
                  返回我的项目
                </Button>
              </div>
            )}
          </ShellContent>
        </SidebarInset>
        {draft && project?.writable && (
          <NewTicket
            project={project}
            host={project.hosts.find(host => host.id === draft.host)}
            mount={draft.mount}
            id={Math.max(...tickets.map(ticket => ticket.id)) + 1}
            save={save}
            cancel={() => setDraft(undefined)}
          />
        )}
      </SidebarProvider>
    </TooltipProvider>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
