import { Server } from 'lucide-react'

import { DetailField, DetailGrid } from '@/components/detail-field'
import { EntityDrawer } from '@/components/entity-drawer'
import type { ServerResp } from '@/lib/api/asset-server'
import { EMPTY_PLACEHOLDER } from '@/lib/constants'

import { formatServerTime, ServerStatusBadge } from './server-display'

interface ServerDetailDrawerProps {
  /** The server to show, or `null` while the drawer is closed. */
  readonly server: ServerResp | null
  readonly open: boolean
  readonly onClose: () => void
}

/** Read-only server detail panel. */
export function ServerDetailDrawer({ server, open, onClose }: ServerDetailDrawerProps) {
  return (
    <EntityDrawer open={open} onClose={onClose} title="服务器详情" icon={<Server className="size-4" />} width={32}>
      {server ? (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
          <DetailGrid>
            <DetailField label="服务器名称" className="sm:col-span-2">
              <span className="font-medium text-foreground">{server.name}</span>
            </DetailField>

            <DetailField label="位置">{server.location || EMPTY_PLACEHOLDER}</DetailField>
            <DetailField label="状态">
              <ServerStatusBadge status={server.status} />
            </DetailField>

            <DetailField label="采集版本">{server.revision}</DetailField>
            <DetailField label="最近上报">{formatServerTime(server.lastSeenAt)}</DetailField>
            <DetailField label="注册时间">{formatServerTime(server.registeredAt)}</DetailField>
            <DetailField label="创建时间">{formatServerTime(server.createdAt)}</DetailField>
          </DetailGrid>
        </div>
      ) : null}
    </EntityDrawer>
  )
}
