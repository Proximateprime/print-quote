import type { OrderStatus } from '../../lib/types'

const LABELS: Record<OrderStatus, string> = {
  new: 'New',
  quoted: 'Quoted',
  accepted: 'Accepted',
  done: 'Done',
}

export function StatusPill({ status }: { status: OrderStatus }) {
  return <span class={`pill pill-${status}`}>{LABELS[status]}</span>
}
