import type { ColumnDef } from '@tanstack/react-table'
import { Eye } from 'lucide-react'

import { RowActionsMenu } from '@/components/row-actions-menu'
import { TextCell } from '@/components/text-cell'
import { Button } from '@/components/ui/button'
import type { ServerResp } from '@/lib/api/asset-server'
import type { DataTableFeatures } from '@/lib/data-table-features'

import { formatServerTime, ServerStatusBadge } from './server-display'

interface ServerColumnOptions {
  /** The index of the first row on the current page, so 序号 stays continuous. */
  readonly rowOffset: number
  readonly onDetail: (server: ServerResp) => void
}

/** Builds the column set of the server table. */
export function createServerColumns({ rowOffset, onDetail }: ServerColumnOptions) {
  const columns: ColumnDef<DataTableFeatures, ServerResp>[] = [
    {
      id: 'index',
      header: '序号',
      enableHiding: false,
      cell: ({ row }) => (
        <div className="text-center text-sm text-muted-foreground tabular-nums">{rowOffset + row.index + 1}</div>
      )
    },
    {
      accessorKey: 'name',
      header: '名称',
      cell: ({ row }) => <TextCell value={row.original.name} className="font-medium text-foreground" />
    },
    {
      accessorKey: 'location',
      header: '位置',
      cell: ({ row }) => <TextCell value={row.original.location} />
    },
    {
      accessorKey: 'status',
      header: () => <div className="text-center">状态</div>,
      cell: ({ row }) => (
        <div className="flex justify-center">
          <ServerStatusBadge status={row.original.status} />
        </div>
      )
    },
    {
      accessorKey: 'lastSeenAt',
      header: '最近上报',
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-muted-foreground">{formatServerTime(row.original.lastSeenAt)}</span>
      )
    },
    {
      accessorKey: 'registeredAt',
      header: '注册时间',
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-muted-foreground">{formatServerTime(row.original.registeredAt)}</span>
      )
    },
    {
      accessorKey: 'createdAt',
      header: '创建时间',
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-muted-foreground">{formatServerTime(row.original.createdAt)}</span>
      )
    },
    {
      id: 'actions',
      header: () => <div className="text-center">操作</div>,
      enableHiding: false,
      cell: ({ row }) => (
        <div className="flex items-center justify-center">
          <RowActionsMenu
            showMenu={false}
            primary={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="服务器详情"
                title="服务器详情"
                onClick={() => onDetail(row.original)}
              >
                <Eye />
              </Button>
            }
          >
            {null}
          </RowActionsMenu>
        </div>
      )
    }
  ]

  return columns
}
