const MAP: Record<string, string> = {
  planned: 'border-ink text-ink',
  active: 'border-accent text-accent',
  done: 'border-ok text-ok',
  pending: 'border-muted text-muted',
  assigned: 'border-ink text-ink',
  out: 'border-accent text-accent',
  delivered: 'border-ok text-ok',
  failed: 'border-bad text-bad',
  express: 'border-accent text-accent',
  standard: 'border-line text-muted',
}

export function StatusChip({ status, children }: { status: string; children?: React.ReactNode }) {
  const cls = MAP[status] ?? 'border-line text-muted'
  return <span className={`chip ${cls}`}>{children ?? status}</span>
}
