import { http } from '@/lib/http'
import type { PageResp } from '@/lib/api/types'

export type ServerStatus = 'waiting' | 'online' | 'failed'

/** One row of `GET /asset/server`. */
export interface ServerResp {
  id: number
  name: string
  location: string
  status: ServerStatus
  revision: number
  registeredAt: string | null
  lastSeenAt: string | null
  createdAt: string
}

export type ServerQuery = {
  page: number
  size: number
  /** Matches the server name or location. */
  name?: string
}

export type CreateServerReq = {
  name: string
  location: string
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

/** One page of registered servers. */
export function listServers(query: ServerQuery, signal?: AbortSignal) {
  return http.get<PageResp<ServerResp>>('/asset/server', { query, signal })
}

/** Registers a server and issues the one-time command that enrolls it. */
export function createServer(body: CreateServerReq) {
  return http.post<CreateServerResp>('/asset/server', body)
}

export { assetServerKeys } from '@/lib/query-keys'
