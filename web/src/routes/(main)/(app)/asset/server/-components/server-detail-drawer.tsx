import { Server } from 'lucide-react'

import { CopyableText } from '@/components/copyable-text'
import { DetailField, DetailGrid } from '@/components/detail-field'
import { EntityDrawer } from '@/components/entity-drawer'
import type { ServerResp } from '@/lib/api/asset-server'

import { formatServerCloud, formatServerRoom, formatServerTime, ServerStatusBadge } from './server-display'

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
            <DetailField label="服务器 ID" className="sm:col-span-2">
              <CopyableText
                value={server.code}
                label="复制服务器 ID"
                successMessage="服务器 ID 已复制到剪贴板"
                className="break-all"
              />
            </DetailField>

            <DetailField label="服务器名称" className="sm:col-span-2">
              <span className="font-medium text-foreground">{server.name}</span>
            </DetailField>

            <DetailField label="内网 IP">
              {server.internalIp ? (
                <CopyableText
                  value={server.internalIp}
                  label="复制内网 IP"
                  successMessage="内网 IP 已复制到剪贴板"
                  className="font-mono"
                />
              ) : (
                <span>—</span>
              )}
            </DetailField>

            <DetailField label="机房">{formatServerRoom(server.room)}</DetailField>
            <DetailField label="云平台">{formatServerCloud(server.cloud)}</DetailField>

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
