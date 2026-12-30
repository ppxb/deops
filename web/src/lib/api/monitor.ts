import { http } from '@/lib/http'
import type { ServerCloud, ServerRoom, ServerStatus } from '@/lib/api/asset-server'

export type MonitorRange = '15m' | '1h' | '6h' | '24h'

export interface MonitorGroupResp {
  id: number
  name: string
  serverIds: number[]
  createdAt: string
}

export interface MonitorGroupReq {
  name: string
}

/** One server with its latest metric snapshot. */
export interface MonitorServerItem {
  id: number
  code: string
  name: string
  internalIp: string
  room: ServerRoom | ''
  cloud: ServerCloud | ''
  status: ServerStatus
  cpu: number | null
  memory: number | null
  storage: number | null
  networkRx: number | null
  networkTx: number | null
}

export interface MonitorOverviewResp {
  servers: MonitorServerItem[]
}

export interface MonitorDetailServer {
  id: number
  code: string
  name: string
  internalIp: string
  room: ServerRoom | ''
  cloud: ServerCloud | ''
  status: ServerStatus
}

export interface MonitorInfo {
  uptimeSeconds: number
  arch: string
  memTotalBytes: number
  diskTotalBytes: number
  osName: string
  cpuModel: string
  load1: number | null
  load5: number | null
  load15: number | null
  /** Unix milliseconds, 0 when unknown. */
  bootTime: number
  lastActiveTime: string | null
}

export interface MonitorServerDetailResp {
  server: MonitorDetailServer
  info: MonitorInfo
  timestamps: number[]
  cpu: (number | null)[]
  memory: (number | null)[]
  swap: (number | null)[]
  storage: (number | null)[]
  procsRunning: (number | null)[]
  procsTotal: (number | null)[]
  diskRead: (number | null)[]
  diskWrite: (number | null)[]
  tcp: (number | null)[]
  udp: (number | null)[]
}

export function listMonitorGroups(signal?: AbortSignal) {
  return http.get<MonitorGroupResp[]>('/monitor/group', { signal })
}

export function createMonitorGroup(body: MonitorGroupReq) {
  return http.post<MonitorGroupResp>('/monitor/group', body)
}

export function updateMonitorGroup(id: number, body: MonitorGroupReq) {
  return http.put<void>(`/monitor/group/${id}`, body)
}

export function deleteMonitorGroup(id: number) {
  return http.del<void>(`/monitor/group/${id}`)
}

export function addMonitorGroupServers(id: number, serverIds: number[]) {
  return http.post<void>(`/monitor/group/${id}/server`, { serverIds })
}

export function removeMonitorGroupServer(id: number, serverId: number) {
  return http.del<void>(`/monitor/group/${id}/server/${serverId}`)
}

export function getMonitorOverview(signal?: AbortSignal) {
  return http.get<MonitorOverviewResp>('/monitor/server/overview', { signal, silent: true })
}

export function getMonitorServerDetail(id: number, range: MonitorRange, signal?: AbortSignal) {
  return http.get<MonitorServerDetailResp>(`/monitor/server/${id}/metrics`, {
    query: { range },
    signal,
    silent: true
  })
}

export { monitorKeys } from '@/lib/query-keys'
