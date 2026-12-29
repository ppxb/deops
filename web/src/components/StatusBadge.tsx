import { cn } from 'cn'

const styles: Record<string, string> = {
  采集正常: 'bg-emerald-50 text-emerald-700',
  采集失败: 'bg-red-50 text-red-600',
  数据未知: 'bg-muted text-muted-foreground',
  等待采集: 'bg-muted text-muted-foreground',
  已停用: 'bg-muted text-muted-foreground',
  待处理: 'bg-amber-50 text-amber-700',
  处理中: 'bg-accent text-accent-foreground',
  已关闭: 'bg-muted text-muted-foreground',
}

export function StatusBadge({ value, className }: { value: string; className?: string }) {
  return <span className={cn(
    'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium',
    styles[value] ?? styles['数据未知'], className,
  )}>
    <span className="size-1.5 rounded-full bg-current"/>{value}
  </span>
}
