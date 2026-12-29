import * as React from 'react'

import { Separator } from '@/components/ui/separator'
import { SidebarTrigger } from '@/components/ui/sidebar'
import type { Project } from '@/model'

import { FullscreenToggle } from './fullscreen-toggle'
import { ProjectSwitcher, UserMenu } from './user-menu'

export interface AdminHeaderProps {
  readonly project?: Project
  readonly onSelectProject: (project: Project) => void
}

/** The app header, composed from the same shell widgets as continew-ui-next. */
export const AdminHeader = React.memo(function AdminHeader({ project, onSelectProject }: AdminHeaderProps) {
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b px-4 transition-[width,height] ease-linear lg:px-6 [html[data-navbar-style=sticky]_&]:sticky [html[data-navbar-style=sticky]_&]:top-0 [html[data-navbar-style=sticky]_&]:z-50 [html[data-navbar-style=sticky]_&]:overflow-hidden [html[data-navbar-style=sticky]_&]:rounded-t-[inherit] [html[data-navbar-style=sticky]_&]:bg-background/50 [html[data-navbar-style=sticky]_&]:backdrop-blur-md">
      <div className="flex shrink-0 items-center gap-1 lg:gap-2">
        <SidebarTrigger className="-ml-1" />
        <Separator
          orientation="vertical"
          className="mx-1 h-4 self-center data-[orientation=vertical]:h-4 data-[orientation=vertical]:self-center lg:mx-2"
        />
        <ProjectSwitcher project={project} onSelect={onSelectProject} />
      </div>
      <div className="flex min-w-0 flex-1 items-center" />
      <div className="flex shrink-0 items-center gap-3">
        <FullscreenToggle />
        <UserMenu project={project} />
      </div>
    </header>
  )
})
