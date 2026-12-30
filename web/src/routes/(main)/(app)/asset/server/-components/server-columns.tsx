import type { ColumnDef } from '@tanstack/react-table'
import { Eye, Pen, Trash2 } from 'lucide-react'

import { RowActionsMenu } from '@/components/row-actions-menu'
import { TextCell } from '@/components/text-cell'
import { Button } from '@/components/ui/button'
import { DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import type { ServerResp } from '@/lib/api/asset-server'
import type { DataTableFeatures } from '@/lib/data-table-features'

import { formatServerCloud, formatServerRoom, formatServerTime, ServerStatusBadge } from './server-display'

/** The row actions the table raises. */
export type ServerAction = 'detail' | 'edit' | 'delete'

interface ServerColumnOptions {
  /** The index of the first row on the current page, so 序号 stays continuous. */
  readonly rowOffset: number
  readonly canUpdate: boolean
  readonly canDelete: boolean
  readonly onAction: (action: ServerAction, server: ServerResp) => void
}

function RowActions({
  server,
  canUpdate,
  canDelete,
  onAction
}: {
  server: ServerResp
  canUpdate: boolean
  canDelete: boolean
  onAction: (action: ServerAction, server: ServerResp) => void
}) {
  const hasMenu = canUpdate || canDelete

  return (
    <div className="flex items-center justify-center">
      <RowActionsMenu
        showMenu={hasMenu}
        primary={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="服务器详情"
            title="服务器详情"
            onClick={() => onAction('detail', server)}
          >
            <Eye />
          </Button>
        }
      >
        {hasMenu ? (
          <>
            {canUpdate ? (
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => onAction('edit', server)}>
                  <Pen />
                  编辑
                </DropdownMenuItem>
              </DropdownMenuGroup>
            ) : null}
            {canUpdate && canDelete ? <DropdownMenuSeparator /> : null}
            {canDelete ? (
              <DropdownMenuItem variant="destructive" onClick={() => onAction('delete', server)}>
                <Trash2 />
                删除
              </DropdownMenuItem>
            ) : null}
          </>
        ) : null}
      </RowActionsMenu>
    </div>
  )
}

/** Builds the column set of the server table. */
export function createServerColumns({ rowOffset, canUpdate, canDelete, onAction }: ServerColumnOptions) {
  const columns: ColumnDef<DataTableFeatures, ServerResp>[] = [
    {
      id: 'index',
      header: '序号',
      enableHiding: false,
      cell: ({ row }) => <div className="text-muted-foreground tabular-nums">{rowOffset + row.index + 1}</div>
    },
    {
      accessorKey: 'code',
      header: '服务器 ID',
      cell: ({ row }) => <TextCell value={row.original.code} />
    },
    {
      accessorKey: 'name',
      header: '名称',
      cell: ({ row }) => <TextCell value={row.original.name} className="font-medium text-foreground" />
    },
    {
      accessorKey: 'internalIp',
      header: '内网 IP',
      cell: ({ row }) => <TextCell value={row.original.internalIp} />
    },
    {
      accessorKey: 'room',
      header: '机房',
      cell: ({ row }) => <TextCell value={formatServerRoom(row.original.room)} />
    },
    {
      accessorKey: 'cloud',
      header: '云平台',
      cell: ({ row }) => <TextCell value={formatServerCloud(row.original.cloud)} />
    },
    {
      accessorKey: 'status',
      header: () => <div>状态</div>,
      cell: ({ row }) => <ServerStatusBadge status={row.original.status} />
    },
    {
      accessorKey: 'lastSeenAt',
      header: '最近上报',
      cell: ({ row }) => <span className="whitespace-nowrap">{formatServerTime(row.original.lastSeenAt)}</span>
    },
    {
      accessorKey: 'registeredAt',
      header: '注册时间',
      cell: ({ row }) => <span className="whitespace-nowrap">{formatServerTime(row.original.registeredAt)}</span>
    },
    {
      accessorKey: 'createdAt',
      header: '创建时间',
      cell: ({ row }) => <span className="whitespace-nowrap">{formatServerTime(row.original.createdAt)}</span>
    },
    {
      id: 'actions',
      header: () => <div className="text-center">操作</div>,
      enableHiding: false,
      cell: ({ row }) => (
        <RowActions server={row.original} canUpdate={canUpdate} canDelete={canDelete} onAction={onAction} />
      )
    }
  ]

  return columns
}
