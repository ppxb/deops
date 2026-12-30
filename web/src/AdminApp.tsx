import { useEffect, useState, type CSSProperties } from 'react'

import { cn } from 'cn'
import { ChevronDown, Copy, LogOut, Plus, RefreshCw, Server, X } from 'lucide-react'

import { FullscreenToggle } from '@/components/app-shell/header/fullscreen-toggle'
import { ShellContent } from '@/components/app-shell/shell-content'
import { Tabbar } from '@/components/app-shell/tabbar/tabbar'
import { StatusBadge } from '@/components/StatusBadge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger
} from '@/components/ui/sidebar'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { Tab } from '@/model'

import {
  ApiError,
  clearAuth,
  createServer,
  fetchServers,
  getStoredToken,
  getStoredUsername,
  login,
  storeAuth,
  type CreateServerResponse,
  type ServerRow,
  type ServerStatus
} from './admin-api'

const shellStyle = {
  '--sidebar-width': 'var(--app-sidebar-width)',
  '--sidebar-width-icon': '3rem',
  '--app-sidebar-width': '272px',
  '--app-header-offset': '0px'
} as CSSProperties

const menuTab: Tab = { url: '/', label: '服务器管理' }
const statusText: Record<ServerStatus, string> = {
  waiting: '等待采集',
  online: '采集正常',
  failed: '采集失败'
}

function formatTime(value: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('zh-CN', {
    hour12: false,
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}

function LoginView({ onLoggedIn }: { onLoggedIn: (token: string, username: string) => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!username.trim() || !password) {
      setError('请输入用户名和密码')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const result = await login(username.trim(), password)
      storeAuth(result.token, result.user.username)
      onLoggedIn(result.token, result.user.username)
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Deops 管理后台</CardTitle>
          <CardDescription>登录后管理服务器与探针接入</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
            <label className="grid gap-2 text-sm">
              用户名
              <Input
                autoComplete="username"
                value={username}
                onChange={event => setUsername(event.target.value)}
                placeholder="管理员账号"
              />
            </label>
            <label className="grid gap-2 text-sm">
              密码
              <Input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={event => setPassword(event.target.value)}
                placeholder="密码"
              />
            </label>
            {error ? <div className="text-sm text-destructive">{error}</div> : null}
            <Button type="submit" disabled={submitting}>
              {submitting ? '登录中…' : '登录'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

function AdminShell({
  username,
  servers,
  loading,
  error,
  onRefresh,
  onOpenCreate,
  onLogout
}: {
  username: string
  servers: ServerRow[]
  loading: boolean
  error: string
  onRefresh: () => void
  onOpenCreate: () => void
  onLogout: () => void
}) {
  return (
    <SidebarProvider className="h-svh overflow-hidden" style={shellStyle}>
      <Sidebar variant="inset" collapsible="icon">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton tooltip="Deops">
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
                <SidebarMenuButton tooltip="服务器管理" isActive>
                  <Server />
                  <span>服务器管理</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>
      <SidebarInset className="min-h-0 min-w-0 overflow-hidden [--dashboard-header-height:--spacing(12)] peer-data-[variant=inset]:border">
        <header className="flex h-12 shrink-0 items-center gap-2 border-b px-4 transition-[width,height] ease-linear lg:px-6 [html[data-navbar-style=sticky]_&]:sticky [html[data-navbar-style=sticky]_&]:top-0 [html[data-navbar-style=sticky]_&]:z-50 [html[data-navbar-style=sticky]_&]:overflow-hidden [html[data-navbar-style=sticky]_&]:rounded-t-[inherit] [html[data-navbar-style=sticky]_&]:bg-background/50 [html[data-navbar-style=sticky]_&]:backdrop-blur-md">
          <div className="flex shrink-0 items-center gap-1 lg:gap-2">
            <SidebarTrigger className="-ml-1" />
            <Separator
              orientation="vertical"
              className="mx-1 h-4 self-center data-[orientation=vertical]:h-4 data-[orientation=vertical]:self-center lg:mx-2"
            />
            <span className="text-sm font-medium">服务器管理</span>
          </div>
          <div className="flex min-w-0 flex-1 items-center" />
          <div className="flex shrink-0 items-center gap-3">
            <FullscreenToggle />
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" size="default" className="gap-2 px-1.5" aria-label="账号菜单" />}
              >
                <Avatar size="sm" className="after:border-primary/20">
                  <AvatarFallback className="bg-primary font-medium text-primary-foreground">
                    {username.slice(0, 1)}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden sm:inline">{username}</span>
                <ChevronDown className="size-3.5 text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-44">
                <div className="px-1.5 py-1.5 text-xs text-muted-foreground">当前账号</div>
                <DropdownMenuItem disabled className="font-medium">
                  {username}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onLogout}>
                  <LogOut /> 退出登录
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <Tabbar tabs={[menuTab]} active={menuTab} home={menuTab} go={() => {}} close={() => {}} />
        <ShellContent
          breadcrumbItems={[
            { id: 'admin', title: '管理后台' },
            { id: 'servers', title: '服务器管理' }
          ]}
          onNavigate={() => {}}
        >
          <div className="page h-full overflow-y-auto p-4 pt-1.5 md:p-6 md:pt-2">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">服务器管理</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  登记服务器并生成一次性注册命令，接入探针后状态会自动更新。
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" onClick={onRefresh} disabled={loading}>
                  <RefreshCw className={cn(loading && 'animate-spin')} /> 刷新
                </Button>
                <Button onClick={onOpenCreate}>
                  <Plus /> 新增服务器
                </Button>
              </div>
            </div>
            {error ? (
              <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
                {error}
              </div>
            ) : null}
            <Card className="gap-0 py-0">
              {servers.length === 0 && !loading ? (
                <Empty className="rounded-none border-0 py-12">
                  <EmptyHeader>
                    <EmptyTitle>暂无服务器</EmptyTitle>
                    <EmptyDescription>点击右上角「新增服务器」，在目标机执行生成的命令完成接入。</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div className="[&_[data-slot=table-container]]:overflow-visible">
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="sticky top-0 z-[1] h-auto border-b bg-muted px-3 py-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground first:pl-4">
                          名称
                        </TableHead>
                        <TableHead className="sticky top-0 z-[1] h-auto border-b bg-muted px-3 py-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground">
                          位置
                        </TableHead>
                        <TableHead className="sticky top-0 z-[1] h-auto border-b bg-muted px-3 py-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground">
                          状态
                        </TableHead>
                        <TableHead className="sticky top-0 z-[1] h-auto border-b bg-muted px-3 py-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground">
                          最近上报
                        </TableHead>
                        <TableHead className="sticky top-0 z-[1] h-auto border-b bg-muted px-3 py-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground">
                          注册时间
                        </TableHead>
                        <TableHead className="sticky top-0 z-[1] h-auto border-b bg-muted px-3 py-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground">
                          创建时间
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {servers.map(item => (
                        <TableRow key={item.id}>
                          <TableCell className="px-3 py-3.5 font-medium whitespace-normal first:pl-4">
                            {item.name}
                          </TableCell>
                          <TableCell className="px-3 py-3.5 whitespace-normal text-muted-foreground">
                            {item.location || '—'}
                          </TableCell>
                          <TableCell className="px-3 py-3.5">
                            <StatusBadge value={statusText[item.status] ?? '数据未知'} />
                          </TableCell>
                          <TableCell className="px-3 py-3.5 whitespace-nowrap text-muted-foreground">
                            {formatTime(item.last_seen_at)}
                          </TableCell>
                          <TableCell className="px-3 py-3.5 whitespace-nowrap text-muted-foreground">
                            {formatTime(item.registered_at)}
                          </TableCell>
                          <TableCell className="px-3 py-3.5 whitespace-nowrap text-muted-foreground">
                            {formatTime(item.created_at)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </Card>
          </div>
        </ShellContent>
      </SidebarInset>
    </SidebarProvider>
  )
}

export function AdminApp() {
  const [token, setToken] = useState(() => getStoredToken())
  const [username, setUsername] = useState(() => getStoredUsername())
  const [servers, setServers] = useState<ServerRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [name, setName] = useState('')
  const [location, setLocation] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [created, setCreated] = useState<CreateServerResponse | null>(null)
  const [copied, setCopied] = useState(false)

  function logout() {
    clearAuth()
    setToken('')
    setUsername('')
    setServers([])
    setError('')
    setDrawerOpen(false)
  }

  function resetDrawer() {
    setName('')
    setLocation('')
    setSubmitError('')
    setCreated(null)
    setCopied(false)
  }

  function closeDrawer() {
    setDrawerOpen(false)
    resetDrawer()
  }

  async function loadServers(showLoading: boolean) {
    if (!getStoredToken()) return
    if (showLoading) setLoading(true)
    try {
      const list = await fetchServers()
      setServers(list)
      setError('')
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout()
        return
      }
      if (showLoading) setError(err instanceof Error ? err.message : '加载服务器失败')
    } finally {
      if (showLoading) setLoading(false)
    }
  }

  useEffect(() => {
    if (!token) return
    let active = true
    async function load(showLoading: boolean) {
      if (!active) return
      if (showLoading) setLoading(true)
      try {
        const list = await fetchServers()
        if (!active) return
        setServers(list)
        setError('')
      } catch (err) {
        if (!active) return
        if (err instanceof ApiError && err.status === 401) {
          clearAuth()
          setToken('')
          setUsername('')
          setServers([])
          return
        }
        if (showLoading) setError(err instanceof Error ? err.message : '加载服务器失败')
      } finally {
        if (active && showLoading) setLoading(false)
      }
    }
    void load(true)
    const timer = window.setInterval(() => void load(false), 10000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [token])

  if (!token) {
    return (
      <TooltipProvider delay={300}>
        <LoginView
          onLoggedIn={(newToken, newUsername) => {
            setToken(newToken)
            setUsername(newUsername)
          }}
        />
      </TooltipProvider>
    )
  }

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault()
    if (!name.trim()) {
      setSubmitError('请填写服务器名称')
      return
    }
    setSubmitting(true)
    setSubmitError('')
    try {
      const result = await createServer(name.trim(), location.trim())
      setCreated(result)
      setServers(current => [result.server, ...current])
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : '创建服务器失败')
    } finally {
      setSubmitting(false)
    }
  }

  async function copyCommand() {
    if (!created) return
    try {
      await navigator.clipboard.writeText(created.register_command)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <TooltipProvider delay={300}>
      <AdminShell
        username={username || 'admin'}
        servers={servers}
        loading={loading}
        error={error}
        onRefresh={() => void loadServers(true)}
        onOpenCreate={() => {
          resetDrawer()
          setDrawerOpen(true)
        }}
        onLogout={logout}
      />
      <Sheet
        open={drawerOpen}
        onOpenChange={open => {
          if (!open) closeDrawer()
        }}
      >
        <SheetContent
          side="right"
          showCloseButton={false}
          className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[560px]"
        >
          <SheetDescription className="sr-only">新增服务器并生成注册命令</SheetDescription>
          <div className="flex items-center justify-between border-b px-6 py-4">
            <SheetTitle>{created ? '服务器已登记' : '新增服务器'}</SheetTitle>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="关闭" onClick={closeDrawer}>
              <X />
            </Button>
          </div>
          {created ? (
            <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-6 text-sm">
              <div>服务器「{created.server.name}」已创建，请在目标机执行以下注册命令：</div>
              <pre className="overflow-x-auto rounded-lg border bg-muted p-3 text-xs break-all whitespace-pre-wrap">
                {created.register_command}
              </pre>
              <div className="text-xs text-muted-foreground">
                注册令牌有效至 {formatTime(created.expires_at)}，只能使用一次。探针二进制发布后将替换为完整安装命令。
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={copyCommand}>
                  <Copy /> {copied ? '已复制' : '复制命令'}
                </Button>
                <Button type="button" onClick={closeDrawer}>
                  完成
                </Button>
              </div>
            </div>
          ) : (
            <form className="flex h-full flex-col" onSubmit={handleCreate}>
              <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-6 text-sm">
                <label className="grid gap-2">
                  服务器名称
                  <Input
                    required
                    maxLength={100}
                    value={name}
                    onChange={event => setName(event.target.value)}
                    placeholder="例如：数据库 01"
                  />
                </label>
                <label className="grid gap-2">
                  位置（可选）
                  <Input
                    maxLength={100}
                    value={location}
                    onChange={event => setLocation(event.target.value)}
                    placeholder="例如：东区机房"
                  />
                </label>
                {submitError ? <div className="text-sm text-destructive">{submitError}</div> : null}
              </div>
              <div className="flex justify-end gap-3 border-t px-6 py-4">
                <Button type="button" variant="outline" onClick={closeDrawer}>
                  取消
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? '提交中…' : '生成注册命令'}
                </Button>
              </div>
            </form>
          )}
        </SheetContent>
      </Sheet>
    </TooltipProvider>
  )
}
