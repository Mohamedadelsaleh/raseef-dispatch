import Link from 'next/link'
import { updateDriverAction } from '@/app/actions'
import { Reveal } from '@/components/reveal'
import { SetupNotice } from '@/components/setup-notice'
import { StatusChip } from '@/components/status-chip'
import { getDriversPage } from '@/lib/data'
import { dayLabel, km } from '@/lib/format'

export const dynamic = 'force-dynamic'

export default async function DriversPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>
}) {
  const { date } = await searchParams
  let data
  try {
    data = await getDriversPage(date)
  } catch (err) {
    return (
      <SetupNotice
        title="The roster needs its database"
        message={err instanceof Error ? err.message : String(err)}
      />
    )
  }

  return (
    <div className="flex flex-col gap-7">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <p className="label">fleet</p>
          <h1 className="mt-1.5 text-[32px] font-semibold leading-none tracking-tightish md:text-[42px]">
            {data.rows.filter((r) => r.driver.active).length} drivers on shift
          </h1>
          <p className="mt-2 font-mono text-[11px] text-muted">
            {dayLabel(data.date)} · capacity and shift times drive the solver&apos;s constraints
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {data.dates.map((d) => (
            <Link
              key={d}
              href={`/drivers?date=${d}`}
              className={`chip ${d === data.date ? 'border-ink bg-ink text-paper' : 'border-line text-muted hover:border-ink hover:text-ink'}`}
            >
              {dayLabel(d)}
            </Link>
          ))}
        </div>
      </header>

      <Reveal className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse">
            <thead>
              <tr>
                <th className="th px-4 pt-2">driver</th>
                <th className="th px-2 pt-2">vehicle</th>
                <th className="th px-2 pt-2">shift</th>
                <th className="th px-2 pt-2 text-right">capacity</th>
                <th className="th px-2 pt-2">load</th>
                <th className="th px-2 pt-2 text-right">routes</th>
                <th className="th px-2 pt-2 text-right">stops</th>
                <th className="th px-2 pt-2 text-right">km</th>
                <th className="th px-2 pt-2 text-right">late</th>
                <th className="th px-4 pt-2" />
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.driver._id} className="align-top transition-colors hover:bg-ink/[0.03]">
                  <td className="td px-4">
                    <span className="font-sans text-[13px] font-medium">{row.driver.name}</span>
                    <p className="font-mono text-[10px] text-muted">
                      {row.driver.zone} · {row.driver.phone}
                    </p>
                  </td>
                  <td className="td px-2">
                    <StatusChip status={row.driver.active ? 'active' : 'pending'}>
                      {row.driver.active ? row.driver.vehicle : 'off shift'}
                    </StatusChip>
                  </td>
                  <td className="td px-2 text-[11px]">
                    {row.driver.shiftStart}–{row.driver.shiftEnd}
                  </td>
                  <td className="td px-2 text-right">{row.driver.capacityKg} kg</td>
                  <td className="td px-2">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-24 bg-line/60">
                        <div
                          className={`h-full ${row.utilisationPct > 95 ? 'bg-bad' : row.utilisationPct > 75 ? 'bg-accent' : 'bg-ink'}`}
                          style={{ width: `${Math.min(100, row.utilisationPct)}%` }}
                        />
                      </div>
                      <span className="text-[10px] text-muted">{row.utilisationPct.toFixed(0)}%</span>
                    </div>
                  </td>
                  <td className="td px-2 text-right">{row.routes}</td>
                  <td className="td px-2 text-right">
                    {row.stops}
                    <span className="text-[10px] text-muted"> / {row.delivered} closed</span>
                  </td>
                  <td className="td px-2 text-right">{row.km.toFixed(1)}</td>
                  <td className="td px-2 text-right">
                    {row.lateStops > 0 ? <span className="text-bad">{row.lateStops}</span> : <span className="text-muted">0</span>}
                  </td>
                  <td className="td px-4 text-right">
                    <details className="group">
                      <summary className="btn-quiet cursor-pointer list-none">edit</summary>
                      <form
                        action={updateDriverAction}
                        className="mt-2 flex w-[240px] flex-col gap-2 border border-line p-2 text-left"
                      >
                        <input type="hidden" name="driverId" value={row.driver._id} />
                        <div className="flex flex-col gap-1">
                          <label className="label">capacity kg</label>
                          <input name="capacityKg" type="number" min="1" defaultValue={row.driver.capacityKg} className="field" />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex flex-col gap-1">
                            <label className="label">from</label>
                            <input name="shiftStart" type="time" defaultValue={row.driver.shiftStart} className="field" />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="label">to</label>
                            <input name="shiftEnd" type="time" defaultValue={row.driver.shiftEnd} className="field" />
                          </div>
                        </div>
                        <label className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-label text-muted">
                          <input type="checkbox" name="active" defaultChecked={row.driver.active} className="h-3.5 w-3.5 accent-[#C7401B]" />
                          on shift
                        </label>
                        <button type="submit" className="btn">
                          save
                        </button>
                      </form>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-line px-4 py-2.5">
          <span className="label">
            fleet distance today {km(data.rows.reduce((sum, r) => sum + r.km, 0))}
          </span>
        </div>
      </Reveal>
    </div>
  )
}
