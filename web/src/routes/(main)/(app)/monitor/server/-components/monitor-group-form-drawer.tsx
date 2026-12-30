import * as React from 'react'

import { revalidateLogic, useForm } from '@tanstack/react-form'
import { useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'

import { Layers } from 'lucide-react'

import { EntityDrawer } from '@/components/entity-drawer'
import { RequiredMark } from '@/components/required-mark'
import { Button } from '@/components/ui/button'
import { DrawerFooter } from '@/components/ui/drawer'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { toast } from '@/components/ui/toast'
import { createMonitorGroup, monitorKeys, updateMonitorGroup, type MonitorGroupResp } from '@/lib/api/monitor'

const formSchema = z.object({
  name: z.string().trim().min(1, '请输入分组名称').max(50, '分组名称不能超过 50 个字符')
})

type FormValues = z.infer<typeof formSchema>

const EMPTY_FORM: FormValues = {
  name: ''
}

interface MonitorGroupFormDrawerProps {
  /** The group being renamed, or `null` to create one. */
  readonly group: MonitorGroupResp | null
  readonly open: boolean
  readonly onClose: () => void
}

export function MonitorGroupFormDrawer({ group, open, onClose }: MonitorGroupFormDrawerProps) {
  const queryClient = useQueryClient()
  const formRef = React.useRef<HTMLFormElement>(null)
  const isEdit = group !== null

  const form = useForm({
    defaultValues: EMPTY_FORM,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: formSchema },
    onSubmit: async ({ value }) => {
      try {
        if (group) {
          await updateMonitorGroup(group.id, { name: value.name.trim() })
        } else {
          await createMonitorGroup({ name: value.name.trim() })
        }
        onClose()
        void queryClient.invalidateQueries({ queryKey: monitorKeys.groups() })
        toast.add({ title: group ? '修改成功' : '新增成功', type: 'success' })
      } catch {
        // The HTTP layer already reported the failure.
      }
    }
  })

  React.useEffect(() => {
    if (!open) {
      return
    }
    form.reset(group ? { name: group.name } : EMPTY_FORM, { keepDefaultValues: true })
  }, [open, group, form])

  const close = () => {
    if (!form.state.isSubmitting) {
      onClose()
    }
  }

  const submit = async () => {
    await form.validate('submit')
    await form.handleSubmit()
    requestAnimationFrame(() => {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    })
  }

  return (
    <EntityDrawer
      open={open}
      onClose={close}
      title={isEdit ? '编辑分组' : '新增分组'}
      icon={<Layers className="size-4" />}
      width={30}
      canClose={() => !form.state.isSubmitting}
    >
      <form
        ref={formRef}
        noValidate
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={event => {
          event.preventDefault()
          void submit()
        }}
      >
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <form.Field name="name" validators={{ onDynamic: formSchema.shape.name }}>
            {field => {
              const invalid = field.state.meta.errors.length > 0

              return (
                <Field className="gap-1.5" data-invalid={invalid}>
                  <FieldLabel>
                    分组名称
                    <RequiredMark />
                  </FieldLabel>
                  <Input
                    name="name"
                    value={field.state.value}
                    onChange={event => field.handleChange(event.target.value)}
                    onBlur={field.handleBlur}
                    maxLength={50}
                    placeholder="请输入分组名称"
                    aria-invalid={invalid}
                  />
                  <FieldError errors={field.state.meta.errors} />
                </Field>
              )
            }}
          </form.Field>
        </div>

        <DrawerFooter>
          <form.Subscribe selector={state => state.isSubmitting}>
            {isSubmitting => (
              <>
                <Button type="button" variant="outline" disabled={isSubmitting} onClick={close}>
                  取消
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <>
                      <Spinner />
                      保存中
                    </>
                  ) : (
                    '保存'
                  )}
                </Button>
              </>
            )}
          </form.Subscribe>
        </DrawerFooter>
      </form>
    </EntityDrawer>
  )
}
