import { StatusBadge as ContinewStatusBadge, type StatusTone } from '@/components/status-cell'

const tones: Record<string, StatusTone> = {
  采集正常: 'success',
  采集失败: 'danger',
  数据未知: 'neutral',
  等待采集: 'neutral',
  已停用: 'neutral',
  待处理: 'warning',
  处理中: 'primary',
  已关闭: 'neutral'
}

export function StatusBadge({ value, className }: { value: string; className?: string }) {
  return <ContinewStatusBadge tone={tones[value] ?? 'neutral'} label={value} className={className} />
}
