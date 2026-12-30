import * as React from 'react'

import { useMutation, useQueryClient } from '@tanstack/react-query'

import { Server } from 'lucide-react'

import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  useComboboxAnchor
} from '@/components/ui/combobox'
import { EntityDrawer } from '@/components/entity-drawer'
import { QueryState } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { DrawerFooter } from '@/components/ui/drawer'
import { Spinner } from '@/components/ui/spinner'
import { toast } from '@/components/ui/toast'
import { addMonitorGroupServers, monitorKeys, type MonitorGroupResp, type MonitorServerItem } from '@/lib/api/monitor'

interface ServerOption {
  value: number
  label: string
  code: string
  internalIp: string
}

interface MonitorGroupServerDrawerProps {
  /** The group receiving servers; `null` keeps the drawer closed. */
  readonly group: MonitorGroupResp | null
  readonly open: boolean
  readonly servers: readonly MonitorServerItem[]
  readonly onClose: () => void
}

export function MonitorGroupServerDrawer({ group, open, servers, onClose }: MonitorGroupServerDrawerProps) {
  const queryClient = useQueryClient()
  const anchor = useComboboxAnchor()
  const [selectedIds, setSelectedIds] = React.useState<number[]>([])

  React.useEffect(() => {
    if (open) {
      setSelectedIds([])
    }
  }, [open, group])

  const available = React.useMemo(() => {
    const existing = new Set(group?.serverIds ?? [])
    return servers.filter(server => !existing.has(server.id))
  }, [group, servers])

  const options = React.useMemo<ServerOption[]>(
    () =>
      available.map(server => ({
        value: server.id,
        label: server.name,
        code: server.code,
        internalIp: server.internalIp
      })),
    [available]
  )

  const selectedOptions = React.useMemo(
    () => options.filter(option => selectedIds.includes(option.value)),
    [options, selectedIds]
  )

  const mutation = useMutation({
    mutationFn: async () => {
      if (!group || selectedIds.length === 0) {
        return
      }
      await addMonitorGroupServers(group.id, selectedIds)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: monitorKeys.groups() })
      toast.add({ title: '添加成功', type: 'success' })
      onClose()
    }
  })

  return (
    <EntityDrawer
      open={open}
      onClose={onClose}
      title="添加服务器"
      description={group ? `将服务器加入分组「${group.name}」` : undefined}
      icon={<Server className="size-4" />}
      width={32}
      closeDisabled={mutation.isPending}
      canClose={() => !mutation.isPending}
    >
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
        {available.length === 0 ? (
          <QueryState state="empty" title="暂无可添加的服务器" className="py-10" />
        ) : (
          <div className="flex flex-col gap-2">
            <Combobox
              multiple
              items={options}
              value={selectedOptions}
              onValueChange={next => setSelectedIds(next.map(option => option.value))}
              itemToStringLabel={option => option.label}
              disabled={mutation.isPending}
            >
              <ComboboxChips ref={anchor}>
                {selectedOptions.map(option => (
                  <ComboboxChip key={option.value}>{option.label}</ComboboxChip>
                ))}
                <ComboboxChipsInput
                  placeholder={selectedOptions.length === 0 ? '请选择服务器' : ''}
                  disabled={mutation.isPending}
                />
              </ComboboxChips>

              <ComboboxContent anchor={anchor}>
                <ComboboxEmpty>暂无可选服务器</ComboboxEmpty>
                <ComboboxList>
                  {(option: ServerOption) => (
                    <ComboboxItem key={option.value} value={option}>
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="truncate font-medium text-foreground">{option.label}</span>
                        <span className="truncate text-xs text-muted-foreground">
                          {option.code} · {option.internalIp || '—'}
                        </span>
                      </span>
                    </ComboboxItem>
                  )}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
            <span className="text-xs text-muted-foreground">已选 {selectedOptions.length} 台</span>
          </div>
        )}
      </div>

      <DrawerFooter>
        <Button type="button" variant="outline" disabled={mutation.isPending} onClick={onClose}>
          取消
        </Button>
        <Button
          type="button"
          disabled={mutation.isPending || selectedIds.length === 0}
          onClick={() => mutation.mutate()}
        >
          {mutation.isPending ? (
            <>
              <Spinner />
              添加中
            </>
          ) : (
            '添加'
          )}
        </Button>
      </DrawerFooter>
    </EntityDrawer>
  )
}
