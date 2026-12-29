import type { ReactNode } from 'react'

import { BreadcrumbView, type BreadcrumbItemData } from './app-breadcrumb'

interface ShellContentProps {
  readonly breadcrumbItems: readonly BreadcrumbItemData[]
  readonly onNavigate: (url: string) => void
  readonly children: ReactNode
}

/** Breadcrumb plus the padded content area, following continew-ui-next's ShellContent. */
export function ShellContent({ breadcrumbItems, onNavigate, children }: ShellContentProps) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden bg-muted/40">
      <BreadcrumbView items={breadcrumbItems} onNavigate={onNavigate} />
      <div className="min-h-0 min-w-0 flex-1 overflow-hidden p-4 pt-1.5 md:p-6 md:pt-2">
        <div className="relative h-full min-h-0 overflow-hidden">{children}</div>
      </div>
    </div>
  )
}
