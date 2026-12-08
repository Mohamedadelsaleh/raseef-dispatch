import { CountUp } from '@/components/count-up'

export function Kpi({
  label,
  value,
  decimals = 0,
  suffix = '',
  hint,
  tone = 'ink',
}: {
  label: string
  value: number | null
  decimals?: number
  suffix?: string
  hint?: string
  tone?: 'ink' | 'accent' | 'ok' | 'bad'
}) {
  const toneClass =
    tone === 'accent' ? 'text-accent' : tone === 'ok' ? 'text-ok' : tone === 'bad' ? 'text-bad' : 'text-ink'
  return (
    <div className="flex min-w-0 flex-col gap-1 border-l border-line pl-3 first:border-l-0 first:pl-0">
      <span className="label truncate">{label}</span>
      <span className={`font-mono text-[26px] leading-none tracking-tightish ${toneClass}`}>
        {value === null ? '—' : <CountUp value={value} decimals={decimals} suffix={suffix} />}
      </span>
      {hint ? <span className="font-mono text-[10px] text-muted">{hint}</span> : null}
    </div>
  )
}
