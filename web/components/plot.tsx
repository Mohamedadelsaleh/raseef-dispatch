'use client'

export interface PlotStop {
  seq: number
  lat: number
  lng: number
  label?: string
  status?: string
  late?: boolean
}

export interface PlotSeries {
  color: string
  stops: PlotStop[]
  dashed?: boolean
}

const W = 1000

function project(
  depot: { lat: number; lng: number },
  points: { lat: number; lng: number }[],
  height: number,
) {
  const lats = [depot.lat, ...points.map((p) => p.lat)]
  const lngs = [depot.lng, ...points.map((p) => p.lng)]
  const minLat = Math.min(...lats)
  const maxLat = Math.max(...lats)
  const minLng = Math.min(...lngs)
  const maxLng = Math.max(...lngs)
  const padX = 70
  const padY = 46
  const latSpan = Math.max(maxLat - minLat, 0.012)
  const lngSpan = Math.max(maxLng - minLng, 0.012) * Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180)
  const scale = Math.min((W - padX * 2) / lngSpan, (height - padY * 2) / latSpan)
  const midLat = (minLat + maxLat) / 2
  const midLng = (minLng + maxLng) / 2
  const cx = W / 2
  const cy = height / 2
  const toXY = (lat: number, lng: number) => {
    const x = cx + ((lng - midLng) * Math.cos((midLat * Math.PI) / 180)) * scale
    const y = cy - (lat - midLat) * scale
    return { x, y }
  }
  const kmPerDegLat = 111.32
  const pxPerKm = scale / kmPerDegLat
  return { toXY, pxPerKm }
}

export function Plot({
  depot,
  series,
  height = 340,
  rings = true,
  scaleBar = true,
  showSeq = true,
  depotLabel = 'hub',
}: {
  depot: { lat: number; lng: number }
  series: PlotSeries[]
  height?: number
  rings?: boolean
  scaleBar?: boolean
  showSeq?: boolean
  depotLabel?: string
}) {
  const allStops = series.flatMap((s) => s.stops)
  const { toXY, pxPerKm } = project(depot, allStops, height)
  const hub = toXY(depot.lat, depot.lng)

  return (
    <svg
      viewBox={`0 0 ${W} ${height}`}
      className="h-auto w-full"
      role="img"
      aria-label="Schematic route plot"
    >
      <defs>
        <pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse">
          <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#CFC9B8" strokeWidth="1" opacity="0.55" />
        </pattern>
      </defs>
      <rect x="0" y="0" width={W} height={height} fill="url(#grid)" />
      {rings
        ? [1, 2, 3, 4].map((r) => {
            const rad = r * pxPerKm
            if (rad > height * 1.4) return null
            return (
              <g key={r}>
                <circle cx={hub.x} cy={hub.y} r={rad} fill="none" stroke="#CFC9B8" strokeDasharray="2 6" />
                <text
                  x={hub.x + rad - 6}
                  y={hub.y - 6}
                  textAnchor="end"
                  className="font-mono"
                  fontSize="11"
                  fill="#6E6A5E"
                >
                  {r}km
                </text>
              </g>
            )
          })
        : null}

      {series.map((s, si) => {
        const pts = s.stops.map((st) => toXY(st.lat, st.lng))
        const d =
          pts.length > 0
            ? `M ${hub.x} ${hub.y} ` + pts.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') + ` L ${hub.x} ${hub.y}`
            : ''
        return (
          <g key={si}>
            <path
              d={d}
              fill="none"
              stroke={s.color}
              strokeWidth={s.dashed ? 1.4 : 1.8}
              strokeDasharray={s.dashed ? '5 5' : undefined}
              pathLength={s.dashed ? undefined : 1}
              className={s.dashed ? undefined : 'draw-line'}
              style={{ animationDelay: `${0.08 * si}s` }}
            />
            {s.stops.map((st, i) => {
              const p = pts[i]
              return (
                <g key={`${si}-${st.seq}-${i}`}>
                  <rect
                    x={p.x - 7}
                    y={p.y - 7}
                    width={14}
                    height={14}
                    fill={st.status === 'delivered' ? s.color : '#F2EFE8'}
                    stroke={s.color}
                    strokeWidth={1.6}
                  />
                  {showSeq ? (
                    <text x={p.x} y={p.y + 3.2} textAnchor="middle" fontSize="8" fill={st.status === 'delivered' ? '#F2EFE8' : '#16150F'} className="font-mono">
                      {st.seq}
                    </text>
                  ) : null}
                  {st.late ? <circle cx={p.x + 9} cy={p.y - 9} r={3} fill="#A2261B" /> : null}
                </g>
              )
            })}
          </g>
        )
      })}

      <g>
        <rect x={hub.x - 9} y={hub.y - 9} width={18} height={18} fill="#16150F" />
        <text x={hub.x + 14} y={hub.y + 4} fontSize="11" fill="#16150F" className="font-mono uppercase">
          {depotLabel}
        </text>
      </g>

      {scaleBar ? (
        <g transform={`translate(${W - 150},${height - 26})`}>
          <line x1="0" y1="0" x2={pxPerKm} y2="0" stroke="#16150F" strokeWidth="2" />
          <line x1="0" y1="-5" x2="0" y2="5" stroke="#16150F" strokeWidth="2" />
          <line x1={pxPerKm} y1="-5" x2={pxPerKm} y2="5" stroke="#16150F" strokeWidth="2" />
          <text x={pxPerKm / 2} y="-9" textAnchor="middle" fontSize="10" fill="#6E6A5E" className="font-mono">
            1 km
          </text>
        </g>
      ) : null}
      <g transform={`translate(${W - 30},22)`}>
        <line x1="0" y1="14" x2="0" y2="-8" stroke="#16150F" strokeWidth="1.5" />
        <path d="M -4 -4 L 0 -10 L 4 -4" fill="none" stroke="#16150F" strokeWidth="1.5" />
        <text x="0" y="26" textAnchor="middle" fontSize="10" fill="#6E6A5E" className="font-mono">
          N
        </text>
      </g>
    </svg>
  )
}
