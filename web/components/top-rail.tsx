'use client'

import Link, { useLinkStatus } from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'

const NAV = [
  { href: '/', label: 'Dispatch' },
  { href: '/orders', label: 'Orders' },
  { href: '/drivers', label: 'Drivers' },
  { href: '/plan', label: 'Planner' },
  { href: '/insights', label: 'Insights' },
]

function Pending() {
  const { pending } = useLinkStatus()
  return (
    <span
      aria-hidden="true"
      className={`ml-1.5 inline-block h-2.5 w-2.5 animate-spin rounded-full border border-line border-t-accent align-middle transition-opacity ${
        pending ? 'opacity-100' : 'opacity-0'
      }`}
    />
  )
}

export function TopRail() {
  const pathname = usePathname()
  const [clock, setClock] = useState('--:--')

  useEffect(() => {
    const tick = () =>
      setClock(
        new Intl.DateTimeFormat('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'Africa/Cairo',
        }).format(new Date()),
      )
    tick()
    const id = setInterval(tick, 20000)
    return () => clearInterval(id)
  }, [])

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/92 backdrop-blur-sm">
      <div className="mx-auto flex w-full max-w-[1320px] flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3 md:px-8">
        <Link href="/" className="group flex items-baseline gap-2">
          <span className="text-[17px] font-bold uppercase tracking-tightish">Raseef</span>
          <span className="label hidden sm:inline">last-mile ops · cairo</span>
        </Link>
        <nav className="order-3 flex w-full items-center justify-between gap-2 border-t border-line pt-2 sm:justify-start sm:gap-4 md:order-2 md:w-auto md:border-t-0 md:pt-0">
          {NAV.map((item) => {
            const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`whitespace-nowrap border-b-2 pb-1 font-mono text-[9px] uppercase tracking-[0.06em] transition-colors sm:text-[11px] sm:tracking-label ${
                  active
                    ? 'border-accent text-ink'
                    : 'border-transparent text-muted hover:border-line hover:text-ink'
                }`}
              >
                {item.label}
                <Pending />
              </Link>
            )
          })}
        </nav>
        <div className="order-2 ml-auto flex items-center gap-3 md:order-3">
          <span className="chip border-line text-muted">shift 08:00–20:00</span>
          <span className="font-mono text-[12px] tabular-nums text-ink">{clock}</span>
        </div>
      </div>
    </header>
  )
}
