import Link from 'next/link'
import { createOrderAction } from '@/app/actions'
import { Reveal } from '@/components/reveal'
import { SetupNotice } from '@/components/setup-notice'
import { StatusChip } from '@/components/status-chip'
import { getOrders } from '@/lib/data'
import { stamp } from '@/lib/format'

export const dynamic = 'force-dynamic'

const STATUSES = ['all', 'pending', 'assigned', 'out', 'delivered', 'failed']

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; area?: string; q?: string }>
}) {
  const params = await searchParams
  let data
  try {
    data = await getOrders({ status: params.status, area: params.area, q: params.q })
  } catch (err) {
    return (
      <SetupNotice
        title="The order book needs its database"
        message={err instanceof Error ? err.message : String(err)}
      />
    )
  }
  const active = params.status ?? 'all'
  const area = params.area ?? 'all'

  return (
    <div className="flex flex-col gap-7">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <p className="label">order book</p>
          <h1 className="mt-1.5 text-[32px] font-semibold leading-none tracking-tightish md:text-[40px]">
            {data.counts.all} orders
          </h1>
          <p className="mt-2 font-mono text-[11px] text-muted">
            {data.counts.pending ?? 0} in the tray · {data.counts.assigned ?? 0} planned · {data.counts.out ?? 0} on the
            road · {data.counts.delivered ?? 0} closed
          </p>
        </div>
        <form action="/orders" className="flex items-end gap-2">
          <div className="flex flex-col gap-1">
            <label className="label" htmlFor="q">
              search
            </label>
            <input id="q" name="q" defaultValue={params.q ?? ''} placeholder="code, customer, street" className="field w-56" />
          </div>
          <input type="hidden" name="status" value={active} />
          <button className="btn" type="submit">
            filter
          </button>
        </form>
      </header>

      <div className="flex flex-wrap items-center gap-1.5">
        {STATUSES.map((status) => (
          <Link
            key={status}
            href={`/orders?status=${status}${area !== 'all' ? `&area=${encodeURIComponent(area)}` : ''}`}
            className={`chip ${active === status ? 'border-ink bg-ink text-paper' : 'border-line text-muted hover:border-ink hover:text-ink'}`}
          >
            {status} {data.counts[status] !== undefined ? `· ${data.counts[status]}` : ''}
          </Link>
        ))}
        <span className="mx-2 h-4 w-px bg-line" />
        {['all', ...data.areas].map((option) => (
          <Link
            key={option}
            href={`/orders?status=${active}${option !== 'all' ? `&area=${encodeURIComponent(option)}` : ''}`}
            className={`chip ${area === option ? 'border-accent text-accent' : 'border-line text-muted hover:border-ink hover:text-ink'}`}
          >
            {option}
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Reveal className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse">
              <thead>
                <tr>
                  <th className="th px-4 pt-2">code</th>
                  <th className="th px-2 pt-2">customer</th>
                  <th className="th px-2 pt-2">area</th>
                  <th className="th px-2 pt-2">window</th>
                  <th className="th px-2 pt-2 text-right">kg</th>
                  <th className="th px-2 pt-2">priority</th>
                  <th className="th px-2 pt-2">status</th>
                  <th className="th px-4 pt-2 text-right">logged</th>
                </tr>
              </thead>
              <tbody>
                {data.orders.map((order) => (
                  <tr key={order._id} className="transition-colors hover:bg-ink/[0.03]">
                    <td className="td px-4">
                      <Link href={`/orders/${order._id}`} className="link font-semibold">
                        {order.code}
                      </Link>
                    </td>
                    <td className="td px-2 max-w-[190px] truncate font-sans text-[12px]">{order.customer}</td>
                    <td className="td px-2 text-[11px] text-muted">{order.area}</td>
                    <td className="td px-2 text-[11px]">
                      {order.windowStart}–{order.windowEnd}
                    </td>
                    <td className="td px-2 text-right">{order.weightKg}</td>
                    <td className="td px-2">
                      <StatusChip status={order.priority} />
                    </td>
                    <td className="td px-2">
                      <StatusChip status={order.status} />
                    </td>
                    <td className="td px-4 text-right text-[10px] text-muted">{stamp(order.createdAt)}</td>
                  </tr>
                ))}
                {data.orders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center font-mono text-[11px] text-muted">
                      no orders match this filter
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Reveal>

        <Reveal delay={0.08} className="panel h-fit">
          <div className="border-b border-line px-4 py-2.5">
            <span className="label">intake</span>
          </div>
          <form action={createOrderAction} className="flex flex-col gap-3 px-4 py-4">
            <div className="flex flex-col gap-1">
              <label className="label" htmlFor="customer">
                customer
              </label>
              <input id="customer" name="customer" required className="field" placeholder="Zamalek Books" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label className="label" htmlFor="area">
                  area
                </label>
                <select id="area" name="area" className="field" defaultValue={data.areas[0]}>
                  {data.areas.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="label" htmlFor="contact">
                  phone
                </label>
                <input id="contact" name="contact" className="field" placeholder="+20 100 000 0000" />
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <label className="label" htmlFor="address">
                street address
              </label>
              <input id="address" name="address" required className="field" placeholder="14 Brazil St, flat 3" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label className="label" htmlFor="windowStart">
                  window from
                </label>
                <input id="windowStart" name="windowStart" type="time" defaultValue="09:00" className="field" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="label" htmlFor="windowEnd">
                  to
                </label>
                <input id="windowEnd" name="windowEnd" type="time" defaultValue="13:00" className="field" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label className="label" htmlFor="weightKg">
                  weight kg
                </label>
                <input id="weightKg" name="weightKg" type="number" min="1" max="60" defaultValue={4} className="field" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="label" htmlFor="priority">
                  priority
                </label>
                <select id="priority" name="priority" className="field" defaultValue="standard">
                  <option value="standard">standard</option>
                  <option value="express">express</option>
                </select>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <label className="label" htmlFor="note">
                note for the driver
              </label>
              <textarea id="note" name="note" rows={2} className="field" placeholder="Call on arrival, gate 2" />
            </div>
            <button type="submit" className="btn-accent mt-1">
              log order
            </button>
            <p className="font-mono text-[10px] leading-relaxed text-muted">
              Writes to MongoDB and mints a customer tracking code.
            </p>
          </form>
        </Reveal>
      </div>
    </div>
  )
}
