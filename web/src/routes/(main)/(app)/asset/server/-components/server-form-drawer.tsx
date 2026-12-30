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
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { toast } from '@/components/ui/toast'
import {
  assetServerKeys,
  createServer,
  SERVER_CLOUD_OPTIONS,
  SERVER_ROOM_OPTIONS,
  updateServer,
  type CreateServerResp,
  type ServerCloud,
  type ServerReq,
  type ServerResp,
  type ServerRoom
} from '@/lib/api/asset-server'

import { formatServerTime } from './server-display'

const isServerRoom = (value: string): boolean => value === 'gov_cloud' || value === 'other'

const formSchema = z.object({
  name: z.string().trim().min(1, '请输入服务器名称').max(100, '服务器名称不能超过 100 个字符'),
  internalIp: z.string().trim().max(45, '内网 IP 不能超过 45 个字符'),
  room: z.string().refine(isServerRoom, '请选择机房'),
  cloud: z.string()
})

type FormValues = z.infer<typeof formSchema>

const EMPTY_FORM: FormValues = {
  name: '',
  internalIp: '',
  room: '',
  cloud: ''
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
  const [cloudError, setCloudError] = React.useState<string | null>(null)
  const isEdit = server !== null

  const form = useForm({
    defaultValues: EMPTY_FORM,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: formSchema },
    onSubmit: async ({ value }) => {
      const body: ServerReq = {
        name: value.name.trim(),
        internalIp: value.internalIp.trim(),
        room: value.room as ServerRoom,
        cloud: value.room === 'gov_cloud' ? (value.cloud as ServerCloud) : ''
      }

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
    setCloudError(null)
    form.reset(
      server
        ? {
            name: server.name,
            internalIp: server.internalIp,
            room: server.room,
            cloud: server.cloud
          }
        : EMPTY_FORM,
      { keepDefaultValues: true }
    )
  }, [open, server, form])

  const close = () => {
    if (form.state.isSubmitting) {
      return
    }

    onClose()
  }

  const submit = async () => {
    const values = form.state.values
    const nextCloudError = values.room === 'gov_cloud' && !values.cloud ? '请选择云平台' : null
    setCloudError(nextCloudError)

    await form.validate('submit')
    if (nextCloudError) {
      return
    }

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
      description={isEdit && server ? `服务器 ID：${server.code}` : undefined}
      icon={<Server className="size-4" />}
      width={36}
      canClose={() => !form.state.isSubmitting}
    >
      {created ? (
        <>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-4 text-sm">
            <p>
              服务器「{created.server.name}」已创建（ID：{created.server.code}），请在目标机执行以下注册命令：
            </p>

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
                有效至 {formatServerTime(created.expiresAt)}。目标机需已安装 deops-agent，令牌只能使用一次。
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

              <form.Field name="internalIp" validators={{ onDynamic: formSchema.shape.internalIp }}>
                {field => {
                  const invalid = field.state.meta.errors.length > 0

                  return (
                    <Field className="gap-1.5" data-invalid={invalid}>
                      <FieldLabel>内网 IP</FieldLabel>
                      <Input
                        name="internalIp"
                        value={field.state.value}
                        onChange={event => field.handleChange(event.target.value)}
                        onBlur={field.handleBlur}
                        maxLength={45}
                        placeholder="例如：172.54.165.130"
                        aria-invalid={invalid}
                      />
                      <FieldDescription>可选，agent 注册时会自动上报本机内网 IP</FieldDescription>
                      <FieldError errors={field.state.meta.errors} />
                    </Field>
                  )
                }}
              </form.Field>

              <form.Field name="room" validators={{ onDynamic: formSchema.shape.room }}>
                {field => {
                  const invalid = field.state.meta.errors.length > 0

                  return (
                    <Field className="gap-1.5" data-invalid={invalid}>
                      <FieldLabel>
                        机房
                        <RequiredMark />
                      </FieldLabel>
                      <Select
                        items={SERVER_ROOM_OPTIONS}
                        value={field.state.value}
                        onValueChange={value => {
                          const next = value ?? ''
                          field.handleChange(next)
                          if (next !== 'gov_cloud') {
                            form.setFieldValue('cloud', '')
                          }
                          setCloudError(null)
                        }}
                      >
                        <SelectTrigger className="w-full" aria-invalid={invalid}>
                          <SelectValue placeholder="请选择机房" />
                        </SelectTrigger>
                        <SelectContent alignItemWithTrigger={false}>
                          <SelectGroup>
                            {SERVER_ROOM_OPTIONS.map(option => (
                              <SelectItem key={option.value} value={option.value}>
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                      <FieldError errors={field.state.meta.errors} />
                    </Field>
                  )
                }}
              </form.Field>

              <form.Subscribe selector={state => state.values.room}>
                {room =>
                  room === 'gov_cloud' ? (
                    <form.Field name="cloud">
                      {field => {
                        const invalid = Boolean(cloudError) || field.state.meta.errors.length > 0

                        return (
                          <Field className="gap-1.5" data-invalid={invalid}>
                            <FieldLabel>
                              云平台
                              <RequiredMark />
                            </FieldLabel>
                            <Select
                              items={SERVER_CLOUD_OPTIONS}
                              value={field.state.value}
                              onValueChange={value => {
                                field.handleChange(value ?? '')
                                setCloudError(null)
                              }}
                            >
                              <SelectTrigger className="w-full" aria-invalid={invalid}>
                                <SelectValue placeholder="请选择云平台" />
                              </SelectTrigger>
                              <SelectContent alignItemWithTrigger={false}>
                                <SelectGroup>
                                  {SERVER_CLOUD_OPTIONS.map(option => (
                                    <SelectItem key={option.value} value={option.value}>
                                      {option.label}
                                    </SelectItem>
                                  ))}
                                </SelectGroup>
                              </SelectContent>
                            </Select>
                            {cloudError ? (
                              <FieldError>{cloudError}</FieldError>
                            ) : (
                              <FieldError errors={field.state.meta.errors} />
                            )}
                          </Field>
                        )
                      }}
                    </form.Field>
                  ) : null
                }
              </form.Subscribe>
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
