import { useEffect, useRef } from 'react'

import { cn } from 'cn'
import { House, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import type { Navigate, Tab } from '@/model'

interface TabbarProps {
  readonly tabs: readonly Tab[]
  readonly active?: Tab
  readonly home: Tab
  readonly go: Navigate
  readonly close: (tab: Tab) => void
}

/** Multi-tab bar under the header, matching continew-ui-next's plain tabbar style. */
export function Tabbar({ tabs, active, home, go, close }: TabbarProps) {
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = scrollRef.current?.querySelector<HTMLElement>(`[data-tab-path="${CSS.escape(active?.url ?? '')}"]`)
    node?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
  }, [active?.url, tabs.length])

  return (
    <div
      data-slot="app-tabbar"
      data-style="plain"
      className="flex h-(--app-tabbar-height) shrink-0 items-stretch border-b bg-muted/30"
    >
      <div ref={scrollRef} className="scrollbar-none flex min-w-0 flex-1 items-stretch gap-0.5 overflow-x-auto px-1.5">
        {tabs.map(tab => {
          const isActive = tab === active
          return (
            <div
              key={tab.url}
              data-tab-path={tab.url}
              data-active={isActive || undefined}
              className={cn(
                'group relative flex h-full max-w-40 min-w-0 shrink-0 items-center border-r px-2 text-xs transition-colors duration-150 select-none',
                isActive ? 'bg-background text-primary' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Button
                variant="ghost"
                size="sm"
                title={tab.label}
                onClick={() => go(tab.url)}
                className={cn(
                  'h-full min-w-0 flex-1 gap-1.5 rounded-none px-0 font-normal hover:bg-transparent',
                  isActive ? 'text-primary hover:text-primary' : 'text-muted-foreground hover:text-foreground',
                  tab !== home && 'pr-4'
                )}
              >
                {tab === home ? <House className="size-3.5 shrink-0" /> : null}
                <span className="truncate">{tab.label}</span>
              </Button>
              {tab !== home ? (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`关闭${tab.label}`}
                  onClick={() => close(tab)}
                  className={cn(
                    'absolute inset-y-0 right-1 my-auto size-4 rounded-sm hover:bg-foreground/10',
                    isActive ? 'opacity-60 hover:opacity-100' : 'opacity-0 group-hover:opacity-60 hover:opacity-100'
                  )}
                >
                  <X className="size-3" />
                </Button>
              ) : null}
            </div>
          )
        })}
      </div>
    </div>
  )
}
