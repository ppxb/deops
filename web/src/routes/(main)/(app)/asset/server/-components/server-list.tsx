import * as React from 'react'

import { type PaginationState } from '@tanstack/react-table'
import { Plus } from 'lucide-react'

import { DataTable } from '@/components/data-table'
import { ListPageCard } from '@/components/list-page-card'
import { TableFillArea } from '@/components/table-fill-area'
import { TableSearch } from '@/components/table-search'
import { TableToolbar } from '@/components/table-toolbar'
import { Button } from '@/components/ui/button'
import { useFullscreenTransition } from '@/hooks/use-fullscreen-transition'
import { useListTable } from '@/hooks/use-list-table'
import { usePermission } from '@/hooks/use-permission'
import { assetServerKeys, listServers, type ServerQuery, type ServerResp } from '@/lib/api/asset-server'
import type { PageResp } from '@/lib/api/types'

import { createServerColumns, type ServerAction } from './server-columns'
import { ServerDeleteDialog } from './server-delete-dialog'
import { ServerDetailDrawer } from './server-detail-drawer'
import { ServerFormDrawer } from './server-form-drawer'

const SKELETON_WIDTHS: Record<string, string> = {
  index: 'mx-auto w-6',
  code: 'w-32',
  name: 'w-32',
  internalIp: 'w-28',
  room: 'w-16',
  cloud: 'w-16',
  status: 'mx-auto w-20 rounded-full',
  lastSeenAt: 'w-32',
  registeredAt: 'w-32',
  createdAt: 'w-32',
  actions: 'mx-auto w-8'
}

export function ServerList() {
  const { hasPermission } = usePermission()
  const canCreate = hasPermission('asset:server:create')
  const canUpdate = hasPermission('asset:server:update')
  const canDelete = hasPermission('asset:server:delete')
  const fullscreen = useFullscreenTransition()

  const [keyword, setKeyword] = React.useState('')
  // One state per overlay: a null value means closed. The form drawer holds an object,
  // because a null server there means 新增.
  const [detailServer, setDetailServer] = React.useState<ServerResp | null>(null)
  const [formTarget, setFormTarget] = React.useState<{ server: ServerResp | null } | null>(null)
  const [deletingServer, setDeletingServer] = React.useState<ServerResp | null>(null)

  const handleAction = React.useCallback((action: ServerAction, server: ServerResp) => {
    if (action === 'detail') {
      setDetailServer(server)
      return
    }

    if (action === 'edit') {
      setFormTarget({ server })
      return
    }

    setDeletingServer(server)
  }, [])

  const buildQuery = React.useCallback(
    (pagination: PaginationState) => {
      const params: ServerQuery = {
        page: pagination.pageIndex + 1,
        size: pagination.pageSize,
        name: keyword || undefined
      }
      return { queryKey: assetServerKeys.list(params), queryFn: (signal: AbortSignal) => listServers(params, signal) }
    },
    [keyword]
  )

  const buildColumns = React.useCallback(
    (rowOffset: number) => createServerColumns({ rowOffset, canUpdate, canDelete, onAction: handleAction }),
    [canUpdate, canDelete, handleAction]
  )

  const { query, table, resetPage, resetColumns } = useListTable<ServerResp, PageResp<ServerResp>>({
    buildQuery,
    buildColumns,
    getRowId: row => String(row.id)
  })

  // Keep the detail drawer on the freshest copy of the row the list currently holds.
  const liveDetailServer = React.useMemo(() => {
    if (!detailServer) {
      return null
    }

    return query.data?.list.find(server => server.id === detailServer.id) ?? detailServer
  }, [detailServer, query.data])

  const handleSearch = (next: string) => {
    setKeyword(next)
    resetPage()
  }

  const filters = (
    <TableSearch
      className="col-span-2 h-8 w-full sm:w-64"
      placeholder="搜索服务器名称、ID 或内网 IP"
      clearable
      onSearch={handleSearch}
    />
  )

  const actions = (
    <TableToolbar
      table={table}
      className="w-full xl:w-auto xl:justify-end"
      isRefreshing={query.isFetching && !query.isPending}
      isFullscreen={fullscreen.isFullscreen}
      onRefresh={() => void query.refetch()}
      onToggleFullscreen={fullscreen.toggleFullscreen}
      onResetColumns={resetColumns}
      columnLabels={{ status: '状态', lastSeenAt: '最近上报', registeredAt: '注册时间', createdAt: '创建时间' }}
      actions={
        canCreate ? (
          <Button className="w-full sm:w-auto" onClick={() => setFormTarget({ server: null })}>
            <Plus />
            新增服务器
          </Button>
        ) : null
      }
    />
  )

  return (
    <>
      <ListPageCard
        title="服务器"
        description="登记并注册服务器"
        filters={filters}
        actions={actions}
        fullscreen={fullscreen}
      >
        <TableFillArea fullscreen={fullscreen}>
          <DataTable
            table={table}
            isLoading={query.isPending}
            isError={query.isError}
            isShowingPreviousRows={query.isPlaceholderData}
            onRetry={() => void query.refetch()}
            fillHeight
            emptyTitle="暂无服务器"
            skeletonWidths={table.getVisibleLeafColumns().map(column => SKELETON_WIDTHS[column.id] ?? 'w-24')}
          />
        </TableFillArea>
      </ListPageCard>

      <ServerDetailDrawer
        server={liveDetailServer}
        open={detailServer !== null}
        onClose={() => setDetailServer(null)}
      />
      <ServerFormDrawer
        server={formTarget?.server ?? null}
        open={formTarget !== null}
        onClose={() => setFormTarget(null)}
      />
      <ServerDeleteDialog
        server={deletingServer}
        open={deletingServer !== null}
        onClose={() => setDeletingServer(null)}
      />
    </>
  )
}
