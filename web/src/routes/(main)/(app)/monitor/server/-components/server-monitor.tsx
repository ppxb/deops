import * as React from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { FolderKanban, Maximize, Minimize, MoreHorizontal, Pen, Plus, RefreshCw, Server, Trash2 } from 'lucide-react'

import { DeleteConfirmDialog } from '@/components/delete-confirm-dialog'
import { FilterSelect } from '@/components/filter-select'
import { ListPageCard } from '@/components/list-page-card'
import { QueryState } from '@/components/query-state'
import { TableSearch } from '@/components/table-search'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Spinner } from '@/components/ui/spinner'
import { toast } from '@/components/ui/toast'
import { useFullscreenTransition } from '@/hooks/use-fullscreen-transition'
import {
  deleteMonitorGroup,
  getMonitorOverview,
  listMonitorGroups,
  monitorKeys,
  removeMonitorGroupServer,
  type MonitorGroupResp,
  type MonitorServerItem
} from '@/lib/api/monitor'

import { MonitorGroupFormDrawer } from './monitor-group-form-drawer'
import { MonitorGroupServerDrawer } from './monitor-group-server-drawer'
import { MonitorServerDetailDrawer } from './monitor-server-detail-drawer'
import { MonitorServerTable } from './monitor-server-table'
import { ServerGroupPanel } from './server-group-panel'

const EMPTY_GROUPS: MonitorGroupResp[] = []
const EMPTY_SERVERS: MonitorServerItem[] = []

const REFRESH_OPTIONS = [
  { value: '5', label: '5 秒' },
  { value: '10', label: '10 秒' },
  { value: '30', label: '30 秒' },
  { value: '60', label: '60 秒' }
]

export function ServerMonitor() {
  const queryClient = useQueryClient()
  const fullscreen = useFullscreenTransition()

  const [searchInput, setSearchInput] = React.useState('')
  const [keyword, setKeyword] = React.useState('')
  const [refreshSeconds, setRefreshSeconds] = React.useState(10)
  const [detailServerId, setDetailServerId] = React.useState<number | null>(null)
  const [groupFormTarget, setGroupFormTarget] = React.useState<{ group: MonitorGroupResp | null } | null>(null)
  const [deleteGroupTarget, setDeleteGroupTarget] = React.useState<MonitorGroupResp | null>(null)
  const [addServersGroup, setAddServersGroup] = React.useState<MonitorGroupResp | null>(null)

  const groupsQuery = useQuery({
    queryKey: monitorKeys.groups(),
    queryFn: ({ signal }) => listMonitorGroups(signal)
  })

  const overviewQuery = useQuery({
    queryKey: monitorKeys.overview(),
    queryFn: ({ signal }) => getMonitorOverview(signal),
    refetchInterval: refreshSeconds * 1000
  })

  const removeMutation = useMutation({
    mutationFn: ({ groupId, serverId }: { groupId: number; serverId: number }) =>
      removeMonitorGroupServer(groupId, serverId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: monitorKeys.groups() })
      toast.add({ title: '已移出分组', type: 'success' })
    }
  })

  const groups = groupsQuery.data ?? EMPTY_GROUPS
  const servers = overviewQuery.data?.servers ?? EMPTY_SERVERS
  const isLoading = groupsQuery.isPending || overviewQuery.isPending
  const isError = (groupsQuery.isError && !groupsQuery.data) || (overviewQuery.isError && !overviewQuery.data)
  const isRefreshing = groupsQuery.isFetching || overviewQuery.isFetching

  const filteredServers = React.useMemo(() => {
    const normalized = keyword.trim().toLowerCase()
    if (!normalized) {
      return servers
    }
    return servers.filter(
      server =>
        server.name.toLowerCase().includes(normalized) ||
        server.code.toLowerCase().includes(normalized) ||
        server.internalIp.toLowerCase().includes(normalized)
    )
  }, [servers, keyword])

  const serverMap = React.useMemo(() => new Map(filteredServers.map(server => [server.id, server])), [filteredServers])

  const memberIds = React.useMemo(() => new Set(groups.flatMap(group => group.serverIds)), [groups])

  const ungroupedServers = React.useMemo(
    () => filteredServers.filter(server => !memberIds.has(server.id)),
    [filteredServers, memberIds]
  )

  const filters = (
    <>
      <TableSearch
        className="col-span-2 h-8 w-full sm:w-64"
        value={searchInput}
        onValueChange={setSearchInput}
        onSearch={setKeyword}
        placeholder="搜索服务器名称、ID 或内网 IP"
        clearable
      />
      <FilterSelect
        label="刷新"
        options={REFRESH_OPTIONS}
        value={String(refreshSeconds)}
        onValueChange={value => setRefreshSeconds(Number(value) || 10)}
        className="w-full sm:w-32"
      />
    </>
  )

  const actions = (
    <>
      <Button onClick={() => setGroupFormTarget({ group: null })}>
        <Plus />
        新增分组
      </Button>
      <Button
        variant="outline"
        disabled={isRefreshing && !isLoading}
        onClick={() => {
          void groupsQuery.refetch()
          void overviewQuery.refetch()
        }}
      >
        {isRefreshing && !isLoading ? <Spinner /> : <RefreshCw />}
        刷新
      </Button>
      <Button variant="outline" onClick={fullscreen.toggleFullscreen}>
        {fullscreen.isFullscreen ? <Minimize /> : <Maximize />}
        全屏
      </Button>
    </>
  )

  return (
    <>
      <ListPageCard
        title="服务器监控"
        description="按分组查看已注册服务器的实时资源使用情况"
        filters={filters}
        actions={actions}
        fullscreen={fullscreen}
      >
        {isError ? (
          <QueryState
            state="error"
            title="监控数据加载失败"
            className="min-h-48"
            onRetry={() => {
              void groupsQuery.refetch()
              void overviewQuery.refetch()
            }}
          />
        ) : (
          <div className="flex flex-col">
            {groups.map(group => {
              const items = group.serverIds
                .map(serverId => serverMap.get(serverId))
                .filter((server): server is MonitorServerItem => Boolean(server))

              return (
                <ServerGroupPanel
                  key={group.id}
                  title={group.name}
                  icon={<FolderKanban className="size-4 text-muted-foreground" />}
                  count={items.length}
                  actions={
                    <>
                      <Button variant="outline" size="sm" onClick={() => setAddServersGroup(group)}>
                        <Plus />
                        添加服务器
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger render={<Button variant="outline" size="icon-sm" aria-label="分组操作" />}>
                          <MoreHorizontal />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-32">
                          <DropdownMenuGroup>
                            <DropdownMenuItem onClick={() => setGroupFormTarget({ group })}>
                              <Pen />
                              编辑分组
                            </DropdownMenuItem>
                          </DropdownMenuGroup>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onClick={() => setDeleteGroupTarget(group)}>
                            <Trash2 />
                            删除分组
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </>
                  }
                >
                  <MonitorServerTable
                    servers={items}
                    isLoading={isLoading}
                    emptyTitle={`分组「${group.name}」暂无服务器`}
                    onOpen={server => setDetailServerId(server.id)}
                    onRemove={server => removeMutation.mutate({ groupId: group.id, serverId: server.id })}
                  />
                </ServerGroupPanel>
              )
            })}

            {(groups.length === 0 || ungroupedServers.length > 0) && (
              <ServerGroupPanel
                title={groups.length === 0 ? '全部服务器' : '未分组'}
                icon={<Server className="size-4 text-muted-foreground" />}
                count={ungroupedServers.length}
              >
                <MonitorServerTable
                  servers={ungroupedServers}
                  isLoading={isLoading}
                  emptyTitle={groups.length === 0 ? '暂无已注册服务器' : '暂无未分组服务器'}
                  onOpen={server => setDetailServerId(server.id)}
                />
              </ServerGroupPanel>
            )}
          </div>
        )}
      </ListPageCard>

      <MonitorGroupFormDrawer
        group={groupFormTarget?.group ?? null}
        open={groupFormTarget !== null}
        onClose={() => setGroupFormTarget(null)}
      />

      <MonitorGroupServerDrawer
        group={addServersGroup}
        open={addServersGroup !== null}
        servers={servers}
        onClose={() => setAddServersGroup(null)}
      />

      <DeleteConfirmDialog
        open={deleteGroupTarget !== null}
        onClose={() => setDeleteGroupTarget(null)}
        title="删除分组"
        description={
          deleteGroupTarget
            ? `是否确定删除分组「${deleteGroupTarget.name}」？分组内的服务器不会被删除`
            : '是否确定删除该分组？'
        }
        action={async () => {
          if (deleteGroupTarget) {
            await deleteMonitorGroup(deleteGroupTarget.id)
          }
        }}
        invalidateKeys={[monitorKeys.groups()]}
      />

      <MonitorServerDetailDrawer
        serverId={detailServerId}
        open={detailServerId !== null}
        refreshIntervalMs={refreshSeconds * 1000}
        onClose={() => setDetailServerId(null)}
      />
    </>
  )
}
