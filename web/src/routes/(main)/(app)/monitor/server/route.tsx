import { createFileRoute } from '@tanstack/react-router'

import { ServerMonitor } from './-components/server-monitor'

export const Route = createFileRoute('/(main)/(app)/monitor/server')({
  component: ServerMonitor
})
