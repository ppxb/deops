import { StatusBadge, type StatusTone } from '@/components/status-cell'
import {
  SERVER_CLOUD_LABELS,
  SERVER_ROOM_LABELS,
  SERVER_STATUS_LABELS,
  type ServerCloud,
  type ServerRoom,
  type ServerStatus
} from '@/lib/api/asset-server'
import { EMPTY_PLACEHOLDER } from '@/lib/constants'

const STATUS_TONE: Record<ServerStatus, StatusTone> = {
  online: 'success',
  waiting: 'info',
  failed: 'danger'
}

export function ServerStatusBadge({ status }: { readonly status: ServerStatus }) {
  const tone = STATUS_TONE[status] ?? 'neutral'
  const label = SERVER_STATUS_LABELS[status] ?? status

  return <StatusBadge tone={tone} label={label} />
}

export function formatServerRoom(room: ServerRoom | '' | null | undefined) {
  if (!room) {
    return EMPTY_PLACEHOLDER
  }
  return SERVER_ROOM_LABELS[room] ?? room
}

export function formatServerCloud(cloud: ServerCloud | '' | null | undefined) {
  if (!cloud) {
    return EMPTY_PLACEHOLDER
  }
  return SERVER_CLOUD_LABELS[cloud] ?? cloud
}

export function formatServerTime(value: string | null | undefined) {
  if (!value) {
    return EMPTY_PLACEHOLDER
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return EMPTY_PLACEHOLDER
  }

  return date.toLocaleString('zh-CN', {
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}
