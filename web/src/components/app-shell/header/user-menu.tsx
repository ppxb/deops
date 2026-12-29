import { Check, ChevronDown, FolderClosed } from 'lucide-react'

import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { me, projects, type Project } from '@/model'

export function ProjectSwitcher({ project, onSelect }: { project?: Project; onSelect: (project: Project) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="lg" className="gap-2 px-2.5 font-medium" />}>
        <FolderClosed className="text-primary" />
        <span className="max-w-40 truncate">{project?.name ?? '选择项目'}</span>
        <ChevronDown className="opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-44">
        {projects.map(item => (
          <DropdownMenuItem key={item.id} onClick={() => onSelect(item)} className="gap-2">
            <FolderClosed />
            <span>{item.name}</span>
            {item === project ? <Check className="ml-auto" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Current user menu: identity and current project role. */
export function UserMenu({ project }: { project?: Project }) {
  const initials = me.slice(0, 1)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="账号菜单" />}>
        <Avatar className="bg-primary">
          <AvatarFallback className="bg-primary font-medium text-primary-foreground">{initials}</AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-56 space-y-1 rounded-lg" side="bottom" align="end" sideOffset={4}>
        <div className="flex items-center gap-2 px-1 py-1.5">
          <Avatar className="size-9 rounded-lg">
            <AvatarFallback className="rounded-lg bg-primary font-medium text-primary-foreground">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="grid min-w-0 flex-1 text-left text-sm leading-tight">
            <span className="truncate font-semibold">{me}</span>
            <span className="truncate text-xs text-muted-foreground">模拟账号</span>
          </div>
        </div>
        <div className="flex flex-col gap-1 px-2 pb-1 text-xs text-muted-foreground">
          <span className="max-w-full truncate">
            {project ? `${project.name} · ${project.writable ? '维护者' : '查看者'}` : '未选择项目'}
          </span>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled>仅本地演示，刷新页面后重置。</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
