import { createFileRoute } from '@tanstack/react-router'

import { ServerList } from './-components/server-list'

export const Route = createFileRoute('/(main)/(app)/asset/server')({
  component: ServerList
})
