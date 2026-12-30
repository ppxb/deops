const API_BASE = ((import.meta.env.VITE_API_BASE as string | undefined) ?? '').replace(/\/$/, '')
const TOKEN_KEY = 'deops_admin_token'
const USER_KEY = 'deops_admin_user'

export type ServerStatus = 'waiting' | 'online' | 'failed'

export type ServerRow = {
  id: number
  name: string
  location: string
  status: ServerStatus
  revision: number
  registered_at: string | null
  last_seen_at: string | null
  created_at: string
}

export type LoginResponse = {
  token: string
  expires_at: string
  user: { id: number; username: string }
}

export type CreateServerResponse = {
  server: ServerRow
  token: string
  expires_at: string
  register_command: string
}

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? ''
  } catch {
    return ''
  }
}

export function getStoredUsername() {
  try {
    return localStorage.getItem(USER_KEY) ?? ''
  } catch {
    return ''
  }
}

export function storeAuth(token: string, username: string) {
  try {
    localStorage.setItem(TOKEN_KEY, token)
    localStorage.setItem(USER_KEY, username)
  } catch {
    // Storage can be unavailable in private mode; the in-memory state still works.
  }
}

export function clearAuth() {
  try {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  } catch {
    // Ignore storage errors.
  }
}

async function request<T>(path: string, options: RequestInit = {}, auth = true): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (auth) {
    const token = getStoredToken()
    if (token) headers.set('Authorization', `Bearer ${token}`)
  }
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers })
  const text = await response.text()
  let data: unknown = undefined
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = undefined
    }
  }
  if (!response.ok) {
    const message =
      typeof data === 'object' && data !== null && 'error' in data
        ? String(data.error)
        : `请求失败（${response.status}）`
    throw new ApiError(response.status, message)
  }
  return data as T
}

export async function login(username: string, password: string): Promise<LoginResponse> {
  return request<LoginResponse>(
    '/api/auth/login',
    { method: 'POST', body: JSON.stringify({ username, password }) },
    false
  )
}

export async function fetchServers(): Promise<ServerRow[]> {
  const data = await request<{ servers: ServerRow[] }>('/api/servers')
  return data.servers ?? []
}

export async function createServer(name: string, location: string): Promise<CreateServerResponse> {
  return request<CreateServerResponse>('/api/servers', {
    method: 'POST',
    body: JSON.stringify({ name, location })
  })
}
