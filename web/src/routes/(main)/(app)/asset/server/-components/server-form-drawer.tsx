import * as React from 'react'

import { revalidateLogic, useForm } from '@tanstack/react-form'
import { useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'

import { Server } from 'lucide-react'

import { CopyButton } from '@/components/copy-button'
import { EntityDrawer } from '@/components/entity-drawer'
import { RequiredMark } from '@/components/required-mark'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { DrawerFooter } from '@/components/ui/drawer'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { toast } from '@/components/ui/toast'
import {
  assetServerKeys,
  createServer,
  updateServer,
  type CreateServerResp,
  type ServerReq,
  type ServerResp
} from '@/lib/api/asset-server'

import { formatServerTime } from './server-display'

const formSchema = z.object({
  name: z.string().trim().min(1, '请输入服务器名称').max(100, '服务器名称不能超过 100 个字符'),
  location: z.string().trim().max(100, '位置不能超过 100 个字符')
})

type FormValues = z.infer<typeof formSchema>

const EMPTY_FORM: FormValues = {
  name: '',
  location: ''
}

interface ServerFormDrawerProps {
  /** The server being edited, or `null` to create one. */
  readonly server: ServerResp | null
  readonly open: boolean
  readonly onClose: () => void
}

/** Create a server (showing the one-time registration command) or edit an existing one. */
export function ServerFormDrawer({ server, open, onClose }: ServerFormDrawerProps) {
  const queryClient = useQueryClient()
  const formRef = React.useRef<HTMLFormElement>(null)
  const [created, setCreated] = React.useState<CreateServerResp | null>(null)
  const isEdit = server !== null

  const form = useForm({
    defaultValues: EMPTY_FORM,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: formSchema },
    onSubmit: async ({ value }) => {
      const body: ServerReq = { name: value.name.trim(), location: value.location.trim() }

      try {
        if (server) {
          await updateServer(server.id, body)
          onClose()
          void queryClient.invalidateQueries({ queryKey: assetServerKeys.lists() })
          toast.add({ title: '修改成功', type: 'success' })
          return
        }

        const result = await createServer(body)
        setCreated(result)
        void queryClient.invalidateQueries({ queryKey: assetServerKeys.lists() })
        toast.add({ title: '服务器已登记', type: 'success' })
      } catch {
        // The HTTP layer already reported the failure.
      }
    }
  })

  // Refill the form whenever the drawer opens for a different record (or for a new create).
  React.useEffect(() => {
    if (!open) {
      return
    }

    setCreated(null)
    form.reset(server ? { name: server.name, location: server.location } : EMPTY_FORM, { keepDefaultValues: true })
  }, [open, server, form])

  const close = () => {
    if (form.state.isSubmitting) {
      return
    }

    onClose()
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
      title={created ? '服务器已登记' : isEdit ? '编辑服务器' : '新增服务器'}
      icon={<Server className="size-4" />}
      width={36}
      canClose={() => !form.state.isSubmitting}
    >
      {created ? (
        <>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-4 text-sm">
            <p>服务器「{created.server.name}」已创建，请在目标机执行以下注册命令：</p>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">注册命令</span>
              <div className="flex items-start gap-2 rounded-md border bg-muted/30 px-3 py-2">
                <pre className="flex-1 overflow-x-auto text-xs break-all whitespace-pre-wrap select-all">
                  {created.registerCommand}
                </pre>
                <CopyButton
                  value={created.registerCommand}
                  label="复制注册命令"
                  successMessage="注册命令已复制到剪贴板"
                  size="icon-sm"
                  className="size-7 shrink-0"
                />
              </div>
            </div>

            <Alert className="border-amber-500/30 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-200">
              <AlertTitle>注册令牌仅可使用一次</AlertTitle>
              <AlertDescription className="text-amber-700/90 dark:text-amber-300/90">
                有效至 {formatServerTime(created.expiresAt)}。探针二进制发布后将替换为完整安装命令。
              </AlertDescription>
            </Alert>
          </div>

          <DrawerFooter>
            <Button type="button" onClick={close}>
              完成
            </Button>
          </DrawerFooter>
        </>
      ) : (
        <form
          ref={formRef}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={event => {
            event.preventDefault()
            void submit()
          }}
        >
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
            <div className="flex flex-col gap-4">
              <form.Field name="name" validators={{ onDynamic: formSchema.shape.name }}>
                {field => {
                  const invalid = field.state.meta.errors.length > 0

                  return (
                    <Field className="gap-1.5" data-invalid={invalid}>
                      <FieldLabel>
                        服务器名称
                        <RequiredMark />
                      </FieldLabel>
                      <Input
                        name="name"
                        value={field.state.value}
                        onChange={event => field.handleChange(event.target.value)}
                        onBlur={field.handleBlur}
                        maxLength={100}
                        placeholder="请输入服务器名称"
                        aria-invalid={invalid}
                      />
                      <FieldError errors={field.state.meta.errors} />
                    </Field>
                  )
                }}
              </form.Field>

              <form.Field name="location" validators={{ onDynamic: formSchema.shape.location }}>
                {field => {
                  const invalid = field.state.meta.errors.length > 0

                  return (
                    <Field className="gap-1.5" data-invalid={invalid}>
                      <FieldLabel>位置</FieldLabel>
                      <Input
                        name="location"
                        value={field.state.value}
                        onChange={event => field.handleChange(event.target.value)}
                        onBlur={field.handleBlur}
                        maxLength={100}
                        placeholder="例如：东区机房"
                        aria-invalid={invalid}
                      />
                      <FieldDescription>用于区分机房或区域</FieldDescription>
                      <FieldError errors={field.state.meta.errors} />
                    </Field>
                  )
                }}
              </form.Field>
            </div>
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
                        {isEdit ? '保存中' : '提交中'}
                      </>
                    ) : isEdit ? (
                      '保存'
                    ) : (
                      '生成注册命令'
                    )}
                  </Button>
                </>
              )}
            </form.Subscribe>
          </DrawerFooter>
        </form>
      )}
    </EntityDrawer>
  )
}
