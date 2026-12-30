import type { ReactNode } from 'react'

import { ChevronDown } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'

interface ServerGroupPanelProps {
  readonly title: string
  readonly icon?: ReactNode
  readonly count: number
  readonly actions?: ReactNode
  readonly children: ReactNode
}

/** One collapsible monitor group panel, matching the storage-config section shell. */
export function ServerGroupPanel({ title, icon, count, actions, children }: ServerGroupPanelProps) {
  return (
    <Collapsible defaultOpen className="flex flex-col border-t">
      <div className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
        <CollapsibleTrigger
          render={
            <Button
              variant="ghost"
              className="group -ml-2 h-auto w-full justify-start gap-2 px-2 py-1 hover:bg-transparent aria-expanded:bg-transparent sm:flex-1"
            />
          }
        >
          <ChevronDown className="group-data-panel-open:rotate-180" />
          <span className="flex min-w-0 items-center gap-1.5 text-left">
            {icon}
            <span className="shrink-0 leading-none font-medium">{title}</span>
            <span className="text-sm text-muted-foreground">({count})</span>
          </span>
        </CollapsibleTrigger>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-1.5">{actions}</div> : null}
      </div>

      <CollapsibleContent>{children}</CollapsibleContent>
    </Collapsible>
  )
}
