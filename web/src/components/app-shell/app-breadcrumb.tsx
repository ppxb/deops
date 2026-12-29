import * as React from 'react'

import { cn } from 'cn'
import { Home } from 'lucide-react'

import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

export interface BreadcrumbItemData {
  readonly id: string
  readonly title: string
  readonly url?: string
}

interface HomeCrumbProps {
  readonly title: string
  readonly url?: string
  readonly onNavigate: (url: string) => void
}

function HomeCrumb({ title, url, onNavigate }: HomeCrumbProps) {
  const content = (
    <>
      <Home className="size-3.5" />
      <span>{title}</span>
    </>
  )

  if (!url) {
    return <span className="flex items-center gap-1.5 text-muted-foreground">{content}</span>
  }

  return (
    <BreadcrumbLink
      render={
        <Button
          variant="ghost"
          size="sm"
          className="h-auto gap-1.5 px-0 py-0 text-muted-foreground hover:bg-transparent hover:text-foreground"
          onClick={() => onNavigate(url)}
        />
      }
    >
      {content}
    </BreadcrumbLink>
  )
}

interface BreadcrumbViewProps {
  readonly items: readonly BreadcrumbItemData[]
  readonly onNavigate: (url: string) => void
  readonly className?: string
}

export function BreadcrumbView({ items, onNavigate, className }: BreadcrumbViewProps) {
  if (items.length === 0) {
    return null
  }

  if (items.length === 1) {
    const only = items[0]
    return (
      <div className={cn('px-4 pt-3.5 pb-2 md:px-6 md:pt-4', className)}>
        <Breadcrumb className="select-none">
          <BreadcrumbList>
            <BreadcrumbItem>
              <HomeCrumb title={only.title} url={only.url} onNavigate={onNavigate} />
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>
    )
  }

  const firstItem = items[0]
  const middleItems = items.slice(1, -1)
  const lastItem = items[items.length - 1]

  return (
    <div className={cn('px-4 pt-3.5 pb-2 md:px-6 md:pt-4', className)}>
      <Breadcrumb className="select-none">
        <BreadcrumbList className="flex-nowrap overflow-hidden">
          <BreadcrumbItem>
            <HomeCrumb title={firstItem.title} url={firstItem.url} onNavigate={onNavigate} />
          </BreadcrumbItem>

          {middleItems.length > 0 && (
            <>
              {middleItems.map(item => (
                <React.Fragment key={item.id}>
                  <BreadcrumbSeparator className="hidden md:inline-flex" />
                  <BreadcrumbItem className="hidden min-w-0 md:inline-flex">
                    {item.url ? (
                      <BreadcrumbLink
                        render={
                          <Button
                            variant="ghost"
                            size="sm"
                            className="block truncate px-0 py-0 text-muted-foreground hover:bg-transparent hover:text-foreground"
                            onClick={() => onNavigate(item.url!)}
                          />
                        }
                      >
                        {item.title}
                      </BreadcrumbLink>
                    ) : (
                      <span className="truncate text-muted-foreground">{item.title}</span>
                    )}
                  </BreadcrumbItem>
                </React.Fragment>
              ))}

              {/* Intermediate items fold into a menu on mobile. */}
              <BreadcrumbSeparator className="md:hidden" />
              <BreadcrumbItem className="md:hidden">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label="展开路径"
                        className="size-5 rounded-xs"
                      />
                    }
                  >
                    <BreadcrumbEllipsis />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="min-w-32">
                    {middleItems.map(item => (
                      <DropdownMenuItem
                        key={item.id}
                        disabled={!item.url}
                        onClick={() => item.url && onNavigate(item.url)}
                      >
                        <span>{item.title}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </BreadcrumbItem>
            </>
          )}

          <BreadcrumbSeparator />
          <BreadcrumbItem className="min-w-0">
            <BreadcrumbPage className="block truncate font-medium text-foreground">{lastItem.title}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    </div>
  )
}
