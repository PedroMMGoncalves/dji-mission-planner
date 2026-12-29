import { CALIBRATION_COLOR } from '../mission/calibrationFlight.js'
import { FLIGHT_DASHES } from '../mission/flightStyle.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../utils/units.js'
import { scaleLengthM } from './report/mapCanvas.js'

const W = 718
export const SHEET_MAP_H = 170
const PAD = 16
const NO_FLY = '#B91C1C'

/** Os riscos de uma zona, a cada 8 px, dentro da caixa dela (o recorte é do SVG). */
function hatch(pts) {
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const h = y1 - y0
  const out = []
  for (let x = x0 - h; x < x1; x += 8) out.push(`M${x} ${y1}L${x + h} ${y0}`)
  return out.join('')
}

/**
 * O mapa de uma ficha de campo: as rotas dos voos, onde começa cada um, a base com a zona de
 * descolagem e as zonas a não sobrevoar, com a escala e o norte em cima. Sem imagem de
 * satélite: lê-se a preto e branco e desenha-se sem rede.
 * @param {{sheet: any, label: string, legend: string, id: string, calibration: string}} props
 *   `calibration`: o nome da figura de calibração
 */
export default function SheetMap({ sheet: s, label, legend, id, calibration }) {
  const flights = s.flights.filter((f) => f.route?.length > 1)
  if (!flights.length || !s.point) return null
  const [lon0, lat0] = s.point
  const kx = metersPerDegLon(lat0)
  const rings = s.zones?.rings ?? []
  const local = (p) => [(p[0] - lon0) * kx, (p[1] - lat0) * M_PER_DEG_LAT]
  const r = s.radiusM > 0 ? s.radiusM : 0
  const own = [...flights.flatMap((f) => f.route.map(local)), [-r, -r], [r, r]]
  const box = (list) => [
    Math.min(...list.map((p) => p[0])),
    Math.max(...list.map((p) => p[0])),
    Math.min(...list.map((p) => p[1])),
    Math.max(...list.map((p) => p[1])),
  ]
  const [x0, x1, y0, y1] = box(own)
  // uma zona longe de tudo não encolhe o mapa: corta-se na margem
  const k = Math.min(
    (W - 2 * PAD) / Math.max(1, x1 - x0),
    (SHEET_MAP_H - 2 * PAD) / Math.max(1, y1 - y0),
  )
  const px = (p) => {
    const [x, y] = local(p)
    return [W / 2 + (x - (x0 + x1) / 2) * k, SHEET_MAP_H / 2 - (y - (y0 + y1) / 2) * k]
  }
  const path = (pts) =>
    pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')
  const [bx, by] = px(s.point)
  const m = scaleLengthM(130 / k)
  const many = flights.length > 1
  return (
    <svg
      role="img"
      aria-label={label}
      data-testid="base-sheet-map"
      viewBox={`0 0 ${W} ${SHEET_MAP_H}`}
      width={W}
      height={SHEET_MAP_H}
      className="block w-full rounded-lg border border-[#CBD5E1]"
      style={{ fontFamily: 'inherit' }}
    >
      {rings.map((ring, i) => {
        const pts = ring.map(px)
        return (
          <g key={i} fill="none" stroke={NO_FLY}>
            <clipPath id={`${id}-z${i}`}>
              <path d={`${path(pts)}Z`} />
            </clipPath>
            <path d={hatch(pts)} strokeWidth="1" clipPath={`url(#${id}-z${i})`} />
            <path d={`${path(pts)}Z`} strokeWidth="1.5" />
          </g>
        )
      })}
      {flights.map((f, i) => (
        <path
          key={f.blockId}
          d={path(f.route.map(px))}
          fill="none"
          stroke="#334155"
          strokeWidth="1"
          strokeLinejoin="round"
          strokeDasharray={FLIGHT_DASHES[i % FLIGHT_DASHES.length].map((d) => d / 2).join(' ')}
        />
      ))}
      {flights
        .filter((f) => f.calibrationOnly)
        .map((f) => {
          // a figura, com um traço duplo: distingue-se dos outros voos também a preto e branco
          const pts = f.route.map(px)
          const d = path(pts)
          const top = Math.min(...pts.map((p) => p[1]))
          const mid = (Math.min(...pts.map((p) => p[0])) + Math.max(...pts.map((p) => p[0]))) / 2
          return (
            <g key={f.blockId} data-testid="base-sheet-map-cal" fill="none" strokeLinejoin="round">
              <path d={d} stroke="#0F172A" strokeWidth="5.5" />
              <path d={d} stroke="#fff" strokeWidth="3.5" />
              <path d={d} stroke={CALIBRATION_COLOR} strokeWidth="1.8" />
              <text
                x={Math.min(W - 80, Math.max(80, mid))}
                y={top < 20 ? Math.max(...pts.map((p) => p[1])) + 15 : top - 6}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="#0F172A"
                stroke="#fff"
                strokeWidth="3"
                paintOrder="stroke"
              >
                {[calibration, f.flightLabel].filter(Boolean).join(' · ')}
              </text>
            </g>
          )
        })}
      {r > 0 && <circle cx={bx} cy={by} r={r * k} fill="none" stroke="#0F172A" strokeWidth="1" />}
      {flights.map((f) => {
        const [x, y] = px(f.route[0])
        return (
          <g key={f.blockId}>
            <circle cx={x} cy={y} r="3.5" fill="#0F172A" stroke="#fff" />
            {many && !f.calibrationOnly && (
              <text
                x={x > W - 60 ? x - 6 : x + 6}
                y={y < 16 ? y + 13 : y - 5}
                textAnchor={x > W - 60 ? 'end' : 'start'}
                fontSize="11"
                fontWeight="700"
                fill="#0F172A"
                stroke="#fff"
                strokeWidth="3"
                paintOrder="stroke"
              >
                {f.flightLabel}
              </text>
            )}
          </g>
        )
      })}
      {(s.zones?.names ?? []).map((name, i) => {
        if (!rings[i]) return null
        const pts = rings[i].map(px)
        const at = pts.reduce(
          (a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length],
          [0, 0],
        )
        return (
          <text
            key={name}
            x={at[0]}
            y={at[1] + 4}
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill={NO_FLY}
            stroke="#fff"
            strokeWidth="3"
            paintOrder="stroke"
          >
            {name}
          </text>
        )
      })}
      <circle cx={bx} cy={by} r="8" fill="#fff" stroke="#0F172A" strokeWidth="1.5" />
      <text x={bx} y={by + 3.8} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0F172A">
        {s.target || s.calibration ? '◎' : s.label}
      </text>
      <rect x="6" y={SHEET_MAP_H - 30} width={m * k + 44} height="24" rx="3" fill="#fff" />
      <path
        d={`M12 ${SHEET_MAP_H - 15}v4h${(m * k).toFixed(1)}v-4`}
        fill="none"
        stroke="#0F172A"
        strokeWidth="1.5"
      />
      <text x="12" y={SHEET_MAP_H - 19} fontSize="10" fill="#0F172A">
        {m >= 1000 ? `${m / 1000} km` : `${m} m`}
      </text>
      <path
        d={`M${m * k + 32} ${SHEET_MAP_H - 28}l5 18l-5 -4l-5 4z`}
        fill="#0F172A"
        data-north=""
      />
      <text
        x={W - 8}
        y={SHEET_MAP_H - 8}
        textAnchor="end"
        fontSize="10"
        fill="#334155"
        stroke="#fff"
        strokeWidth="3"
        paintOrder="stroke"
      >
        {legend}
      </text>
    </svg>
  )
}
