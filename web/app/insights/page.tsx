import { Reveal } from '@/components/reveal'
import { SetupNotice } from '@/components/setup-notice'
import { getInsights } from '@/lib/data'
import { dayLabel, km } from '@/lib/format'

export const dynamic = 'force-dynamic'

export default async function InsightsPage() {
  let data
  try {
    data = await getInsights()
  } catch (err) {
    return (
      <SetupNotice
        title="Insights need their database"
        message={err instanceof Error ? err.message : String(err)}
      />
    )
  }
  const maxOrders = Math.max(1, ...data.areas.map((a) => a.orders))
  const maxDayStops = Math.max(1, ...data.byDay.map((d) => d.stops))

  return (
    <div className="flex flex-col gap-7">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <p className="label">operations</p>
          <h1 className="mt-1.5 text-[32px] font-semibold leading-none tracking-tightish md:text-[42px]">
            What the day cost
          </h1>
          <p className="mt-2 max-w-xl font-mono text-[11px] leading-relaxed text-muted">
            Every figure below is aggregated from the routes and orders collections at request time — no cached
            dashboard, no fixtures.
          </p>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ['orders', String(data.totals.orders), 'all time in this workspace'],
          ['routes', String(data.totals.routes), `${data.byDay.length} service days`],
          ['km per stop', data.totals.kmPerStop.toFixed(2), `${km(data.totals.km)} driven`],
          ['2-opt gain', `${data.totals.avgGain.toFixed(1)}%`, 'average under construction order'],
          ['express share', `${data.totals.expressShare.toFixed(0)}%`, 'of the book'],
          ['unassigned', String(data.totals.unassigned), 'sitting in the tray'],
        ].map(([label, value, hint]) => (
          <div key={label} className="flex flex-col gap-1 border-l border-line pl-3 first:border-l-0 first:pl-0">
            <span className="label">{label}</span>
            <span className="font-mono text-[24px] leading-none tracking-tightish">{value}</span>
            <span className="font-mono text-[10px] text-muted">{hint}</span>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Reveal className="panel">
          <div className="border-b border-line px-4 py-2.5">
            <span className="label">service day performance</span>
          </div>
          <div className="flex flex-col gap-4 px-4 py-4">
            {data.byDay.map((day) => (
              <div key={day.date} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between">
                  <span className="font-mono text-[11px]">{dayLabel(day.date)}</span>
                  <span className="font-mono text-[11px] text-muted">
                    {day.stops} stops · {km(day.km)} · {day.routes} routes
                  </span>
                </div>
                <div className="flex h-6 items-stretch gap-px border border-line">
                  <div
                    className="bg-ok/80"
                    style={{ width: `${(day.delivered / maxDayStops) * 100}%` }}
                    title={`${day.delivered} delivered`}
                  />
                  <div
                    className="bg-bad/70"
                    style={{ width: `${(day.failed / maxDayStops) * 100}%` }}
                    title={`${day.failed} exceptions`}
                  />
                </div>
                <div className="flex justify-between font-mono text-[10px] text-muted">
                  <span>on time {day.onTimePct === null ? '—' : `${day.onTimePct.toFixed(0)}%`}</span>
                  <span>
                    {day.delivered} delivered · {day.failed} exceptions · {day.lateStops} late stops
                  </span>
                </div>
              </div>
            ))}
            {data.byDay.length === 0 ? (
              <p className="font-mono text-[11px] text-muted">no service days yet</p>
            ) : null}
          </div>
        </Reveal>

        <Reveal delay={0.06} className="panel">
          <div className="border-b border-line px-4 py-2.5">
            <span className="label">volume by area</span>
          </div>
          <ul className="divide-y divide-line/70">
            {data.areas.map((area) => (
              <li key={area.area} className="px-4 py-2.5">
                <div className="flex items-baseline justify-between">
                  <span className="font-sans text-[12px]">{area.area}</span>
                  <span className="font-mono text-[10px] text-muted">
                    {area.orders} stops · {area.delivered} closed · {area.late} late
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full bg-line/50">
                  <div className="h-full bg-ink" style={{ width: `${(area.orders / maxOrders) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </div>
  )
}
