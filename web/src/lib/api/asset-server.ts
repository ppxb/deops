import { http } from '@/lib/http'
import type { PageResp } from '@/lib/api/types'

export type ServerStatus = 'waiting' | 'online' | 'failed'

/** 机房：政务云，或没有下级云平台的其他机房。 */
export type ServerRoom = 'gov_cloud' | 'other'

/** 政务云下的云平台。 */
export type ServerCloud = 'h3c' | 'sugon' | 'inspur'

/** One row of `GET /asset/server`. */
export interface ServerResp {
  /** Internal numeric key. */
  id: number
  /** System-generated readable ID, for example `SRV-3F9A2C7D1B4E`. */
  code: string
  name: string
  room: ServerRoom | ''
  cloud: ServerCloud | ''
  /** Internal IP, auto-reported by the agent on registration and editable afterwards. */
  internalIp: string
  status: ServerStatus
  revision: number
  registeredAt: string | null
  lastSeenAt: string | null
  createdAt: string
}

export type ServerQuery = {
  page: number
  size: number
  /** Matches the server name, readable ID or internal IP. */
  name?: string
}

export type ServerReq = {
  name: string
  room: ServerRoom
  cloud: ServerCloud | ''
  internalIp: string
}

/** `POST /asset/server` returns the created server plus its one-time registration command. */
export interface CreateServerResp {
  server: ServerResp
  token: string
  expiresAt: string
  registerCommand: string
}

export const SERVER_STATUS_LABELS: Record<ServerStatus, string> = {
  waiting: '等待采集',
  online: '采集正常',
  failed: '采集失败'
}

export const SERVER_ROOM_LABELS: Record<ServerRoom, string> = {
  gov_cloud: '政务云',
  other: '其他'
}

export const SERVER_CLOUD_LABELS: Record<ServerCloud, string> = {
  h3c: '华三云',
  sugon: '曙光云',
  inspur: '浪潮云'
}

export const SERVER_ROOM_OPTIONS = [
  { value: 'gov_cloud', label: '政务云' },
  { value: 'other', label: '其他' }
]

export const SERVER_CLOUD_OPTIONS = [
  { value: 'h3c', label: '华三云' },
  { value: 'sugon', label: '曙光云' },
  { value: 'inspur', label: '浪潮云' }
]

/** One page of registered servers. */
export function listServers(query: ServerQuery, signal?: AbortSignal) {
  return http.get<PageResp<ServerResp>>('/asset/server', { query, signal })
}

/** Registers a server and issues the one-time command that enrolls it. */
export function createServer(body: ServerReq) {
  return http.post<CreateServerResp>('/asset/server', body)
}

/** Edits a server's name, room and cloud platform. */
export function updateServer(id: number, body: ServerReq) {
  return http.put<ServerResp>(`/asset/server/${id}`, body)
}

/** Deletes a server and its pending registration tokens. */
export function deleteServer(id: number) {
  return http.del<void>(`/asset/server/${id}`)
}

export { assetServerKeys } from '@/lib/query-keys'
