export const me = '林川'
export const maintainers = [me, '周明', '陈思远']
export const states = ['采集正常', '采集失败', '数据未知', '等待采集', '已停用'] as const
export type Collection = (typeof states)[number]
export type Status = '待处理' | '处理中' | '已关闭'

export type Host = {
  id: number
  name: string
  location: string
  state: Collection
  last: number | null
  cpu: number | null
  memory: number | null
  disks: { mount: string; percent: number; size: number }[]
}

export type Project = {
  id: string
  name: string
  writable: boolean
  hosts: Host[]
}

export type Ticket = {
  id: number
  project: string
  title: string
  description: string
  host?: number
  snapshot?: { mount: string; percent: number; time: number }
  owner: string
  status: Status
  events: { actor: string; action: string; body: string; time: number }[]
}

const now = Date.now()
const minutesAgo = (minutes: number) => now - minutes * 60_000
const pad = (value: number) => String(value).padStart(2, '0')

export function timestamp(time: number | null) {
  if (!time) return '—'
  const date = new Date(time)
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function hosts(count: number, campus: boolean): Host[] {
  const names = campus ? ['数据库', '应用', '缓存', '文件', '网关'] : ['构建节点', '测试环境', '代码仓库', '构建缓存']
  return Array.from({ length: count }, (_, index) => {
    const id = index + 1
    const state =
      ({ 2: '采集失败', 7: '数据未知', 10: '等待采集', 16: '已停用', 31: '采集失败' } as Record<number, Collection>)[
        id
      ] ?? '采集正常'
    const active = state === '采集正常'
    const data = campus && id === 1 ? 96 : 20 + ((id * 29) % 74)
    const disks = [
      { mount: '/', percent: 20 + ((id * 17) % 61), size: 100 },
      { mount: '/data', percent: data, size: 500 }
    ].sort((first, second) => second.percent - first.percent)
    return {
      id,
      state,
      name:
        id === 31
          ? '园区综合业务数据交换与归档备份节点 01'
          : `${names[index % names.length]} ${pad(1 + Math.floor(index / names.length))}`,
      location: campus ? `${id % 2 ? '东' : '西'}区机房` : '研发楼',
      last: active ? now - ((id * 7) % 15) * 1000 : state === '等待采集' ? null : minutesAgo(id * 4),
      cpu: active ? 7 + ((id * 25) % 71) : null,
      memory: active && id !== 4 ? 36 + ((id * 31) % 59) : null,
      disks: active ? disks : []
    }
  })
}

export const projects: Project[] = [
  { id: 'campus', name: '园区项目', writable: true, hosts: hosts(100, true) },
  { id: 'lab', name: '研发中心', writable: false, hosts: hosts(12, false) }
]

export function createTicket(
  project: Project,
  id: number,
  title: string,
  description: string,
  owner: string,
  host?: Host,
  mount?: string
): Ticket {
  const disk = host?.disks.find(item => item.mount === mount)
  const time = Date.now()
  const events = [{ actor: me, action: '创建工单', body: '', time }]
  if (owner) events.push({ actor: me, action: '指派', body: owner, time })
  return {
    id,
    title,
    description,
    owner,
    events,
    project: project.id,
    host: host?.id,
    status: '待处理',
    snapshot: disk && host?.last ? { mount: disk.mount, percent: disk.percent, time: host.last } : undefined
  }
}

function sample(
  id: number,
  project: string,
  host: number,
  title: string,
  description: string,
  owner: string,
  minutes: number,
  started: boolean
): Ticket {
  const events = [{ actor: '周明', action: '创建工单', body: '', time: minutesAgo(minutes + 30) }]
  if (owner) events.push({ actor: '周明', action: '指派', body: owner, time: minutesAgo(minutes + 20) })
  if (started) events.push({ actor: owner, action: '接手', body: '', time: minutesAgo(minutes) })
  return { id, project, host, title, description, owner, status: started ? '处理中' : '待处理', events }
}

export const seed = [
  sample(1048, 'campus', 2, '应用服务器采集异常', '应用 01 采集失败，请检查采集器和网络连接。', me, 3, true),
  sample(1047, 'lab', 1, '构建节点磁盘空间清理', '检查构建缓存和历史产物占用。', '周明', 9, false),
  sample(1046, 'campus', 3, '缓存服务内存占用持续升高', '核查缓存增长原因并评估容量。', '陈思远', 45, true),
  sample(1045, 'campus', 7, '核查西区采集链路', '部分服务器长时间未收到样本。', '', 78, false),
  sample(1044, 'lab', 2, '测试环境采集器连接失败', '核对配置及采集器运行状态。', '陈思远', 124, true),
  sample(1043, 'campus', 4, '文件服务器缺少内存指标', '检查内存采样是否完整。', me, 191, false)
]

export const updated = (ticket: Ticket) => ticket.events[ticket.events.length - 1].time
export const open = (ticket: Ticket) => ticket.status !== '已关闭'
export const path = (project: Project, section = '', id?: number) =>
  `/projects/${project.id}${section ? `/${section}` : ''}${id ? `/${id}` : ''}`

export type Navigate = (url: string, filter?: string) => void
export type Workspace = { project: Project; tickets: Ticket[]; go: Navigate }
export type Tab = {
  url: string
  label: string
  project?: Project
  section?: string
  id?: number
  filter?: string
  version?: number
}
