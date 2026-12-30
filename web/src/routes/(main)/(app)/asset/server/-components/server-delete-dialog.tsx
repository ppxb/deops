import { DeleteConfirmDialog } from '@/components/delete-confirm-dialog'
import { useLastRecord } from '@/hooks/use-last-record'
import { assetServerKeys, deleteServer, type ServerResp } from '@/lib/api/asset-server'

interface ServerDeleteDialogProps {
  /** The server being deleted, or `null` before one is picked. */
  readonly server: ServerResp | null
  readonly open: boolean
  readonly onClose: () => void
}

/** Confirms deleting one server. */
export function ServerDeleteDialog({ server, open, onClose }: ServerDeleteDialogProps) {
  const shownServer = useLastRecord(server)

  return (
    <DeleteConfirmDialog
      open={open}
      onClose={onClose}
      title="删除服务器"
      description={
        shownServer
          ? `是否确定删除服务器「${shownServer.name}」？关联的注册令牌会一并删除，删除后不可恢复`
          : '是否确定删除该服务器？关联的注册令牌会一并删除，删除后不可恢复'
      }
      disabled={!server}
      action={async () => {
        if (server) await deleteServer(server.id)
      }}
      invalidateKeys={[assetServerKeys.lists()]}
    />
  )
}
