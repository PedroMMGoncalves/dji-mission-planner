import { useEffect, useRef, useState } from 'react'
import { drawSamples, sampleAt, zoomRange } from '../../mission/profileView.js'
import { BAND, axisTicks, fmtDist, fmtM, useWidth } from './shared.js'

const PAD = { top: 16, right: 14, bottom: 40, left: 46 }
const MAX_NODE_DOTS = 160 // acima disto, os pontos dos waypoints não se desenham
/** Quanto uma volta da roda ou um toque em «+» aproxima. */
const WHEEL = 1.0015

/** Segmentos contíguos de `list` em que `ok` vale, com o ponto de cada lado. */
function runs(list, ok) {
  const out = []
  let cur = null
  list.forEach((s) => {
    if (!ok(s)) {
      cur = null
      return
    }
    if (!cur) out.push((cur = []))
    cur.push(s)
  })
  return out
}

/** O domínio vertical do que está à vista. */
function verticalDomain(shown, height, target) {
  const v = []
  for (const s of shown) {
    if (s.alt == null) continue
    if (height) {
      if (s.ground != null) v.push(s.alt - s.ground)
    } else {
      v.push(s.alt)
      if (s.ground != null) v.push(s.ground)
    }
  }
  if (height && target)
    v.push(target.heightM - target.toleranceM * 1.6, target.heightM + target.toleranceM * 1.6)
  if (!v.length) return [0, 1]
  const lo = v.reduce((a, b) => Math.min(a, b))
  const hi = v.reduce((a, b) => Math.max(a, b))
  const pad = Math.max(height ? 1 : 3, (hi - lo) * 0.1)
  return [lo - pad, hi + pad]
}

/**
 * O gráfico da janela que se vê: a altura ao terreno, com a faixa pedida, ou a altitude do voo
 * e do terreno. A leitura segue o rato ou o dedo; a roda e dois dedos aproximam; com o rato,
 * arrastar move a janela.
 * @param {{profile: any, range: {from: number, to: number}, mode: 'height'|'altitude',
 *   target: {heightM: number, toleranceM: number}|null, lowM: number, dangerM: number,
 *   low: any, lowStroke: string, origin: number,
 *   onRange: (r: {from: number, to: number}) => void, text: Record<string, string>}} props
 *   `origin`: onde o eixo das distâncias começa a contar (o início da linha)
 */
export default function ProfileChart({
  profile,
  range,
  mode,
  target,
  lowM,
  dangerM,
  low,
  lowStroke,
  origin,
  onRange,
  text,
}) {
  const [boxRef, width] = useWidth(900)
  const svgRef = useRef(/** @type {SVGSVGElement|null} */ (null))
  const [reading, setReading] = useState(/** @type {number|null} */ (null))
  const pointers = useRef(/** @type {Map<number, number>} */ (new Map()))

  const height = mode === 'height'
  const W = Math.max(280, width)
  const H = W < 560 ? 260 : 340
  const PW = W - PAD.left - PAD.right
  const baseY = H - PAD.bottom
  const len = Math.max(1e-6, range.to - range.from)
  const X = (d) => PAD.left + ((d - range.from) / len) * PW
  const D = (x) => range.from + ((x - PAD.left) / PW) * len

  const shown = drawSamples(profile.samples, range, Math.round(PW))
  const [y0, y1] = verticalDomain(shown, height, target)
  const Y = (v) => PAD.top + (1 - (v - y0) / (y1 - y0)) * (baseY - PAD.top)
  const value = (s) => (height ? s.alt - s.ground : s.alt)
  const path = (list, f) => list.map((s) => `${X(s.d).toFixed(1)},${Y(f(s)).toFixed(1)}`).join(' ')

  const flown = runs(shown, (s) => s.alt != null && (!height || s.ground != null))
  const ground = height ? [] : runs(shown, (s) => s.ground != null)
  const agl = (s) => s.alt - s.ground
  const isLow = (s) => s.ground != null && s.alt != null && agl(s) < lowM
  const lows = runs(shown, isLow).filter((r) => r[r.length - 1].d >= range.from)
  const nodes = profile.nodes.filter((n) => n.d >= range.from && n.d <= range.to)
  const nodeY = (n) => {
    if (!height) return Y(n.alt)
    const s = sampleAt(profile.samples, n.d)
    return s?.ground == null ? null : Y(n.alt - s.ground)
  }

  const inKm = len >= 2000
  const xTicks = axisTicks(range.from - origin, range.to - origin, W < 560 ? 4 : 8)
  const read = reading == null ? null : sampleAt(profile.samples, reading)
  const readAt =
    read && read.d >= range.from && read.d <= range.to && (!height || read.ground != null)
      ? read
      : null

  // ---- rato e dedos ----
  const local = (clientX) => {
    const r = svgRef.current?.getBoundingClientRect()
    return r && r.width > 0 ? ((clientX - r.left) / r.width) * W : 0
  }
  const live = useRef(/** @type {any} */ (null))
  useEffect(() => {
    live.current = { range, D, local, onRange, totalM: profile.totalM }
  })
  // a roda: registada à mão, porque o React a põe passiva e a janela rolava ao mesmo tempo
  useEffect(() => {
    const el = svgRef.current
    if (!el) return undefined
    const onWheel = (/** @type {WheelEvent} */ e) => {
      e.preventDefault()
      const c = live.current
      const step = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY
      c.onRange(zoomRange(c.range, WHEEL ** step, c.D(c.local(e.clientX)), c.totalM))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const onPointerDown = (e) => {
    pointers.current.set(e.pointerId, local(e.clientX))
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setReading(D(local(e.clientX)))
  }
  const onPointerMove = (e) => {
    const x = local(e.clientX)
    const held = pointers.current
    const before = held.get(e.pointerId)
    if (before != null && held.size === 2) {
      const other = [...held].find(([id]) => id !== e.pointerId)?.[1] ?? x
      const [was, is] = [Math.abs(before - other), Math.abs(x - other)]
      if (was > 8 && is > 8) onRange(zoomRange(range, was / is, D(other), profile.totalM))
      held.set(e.pointerId, x)
      setReading(null)
      return
    }
    if (before != null && e.pointerType === 'mouse') {
      const moved = Math.max(
        -range.from,
        Math.min(profile.totalM - range.to, ((before - x) / PW) * len),
      )
      if (moved) onRange({ from: range.from + moved, to: range.to + moved })
      held.set(e.pointerId, x)
      return
    }
    if (before != null) held.set(e.pointerId, x)
    setReading(D(x))
  }
  const release = (e) => {
    pointers.current.delete(e.pointerId)
  }

  const lowX = low ? X(low.d) : 0
  const lowY = low ? Y(height ? low.agl : low.alt) : 0
  const lowLeft = lowX > W - PAD.right - 80
  const boxW = 178
  const readX = readAt ? X(readAt.d) : 0
  const readBoxX = readX + 12 + boxW > W - PAD.right ? readX - 12 - boxW : readX + 12

  return (
    <div
      ref={boxRef}
      className="overflow-hidden rounded-[10px] border border-slate-800 bg-[#070C1E]"
    >
      <svg
        ref={svgRef}
        data-testid="profile-chart"
        data-from={Math.round(range.from)}
        data-to={Math.round(range.to)}
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: H, display: 'block', touchAction: 'pan-y' }}
        role="img"
        aria-label={height ? text.titleHeight : text.titleAltitude}
        className="cursor-crosshair select-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') setReading(null)
        }}
      >
        <defs>
          <clipPath id="profile-clip">
            <rect x={PAD.left} y={0} width={PW} height={baseY} />
          </clipPath>
        </defs>
        {axisTicks(y0, y1, 5).map((v) => (
          <g key={`y${v}`}>
            <line
              x1={PAD.left}
              x2={PAD.left + PW}
              y1={Y(v)}
              y2={Y(v)}
              stroke="#334155"
              strokeOpacity="0.55"
            />
            <text x={PAD.left - 8} y={Y(v) + 4} textAnchor="end" fontSize="12" fill="#94a3b8">
              {+v.toFixed(1)}
            </text>
          </g>
        ))}
        <g clipPath="url(#profile-clip)">
          {height && target && (
            <g data-testid="profile-band">
              <rect
                x={PAD.left}
                width={PW}
                y={Y(target.heightM + target.toleranceM)}
                height={
                  Y(target.heightM - target.toleranceM) - Y(target.heightM + target.toleranceM)
                }
                fill={BAND}
                fillOpacity="0.13"
              />
              <line
                x1={PAD.left}
                x2={PAD.left + PW}
                y1={Y(target.heightM)}
                y2={Y(target.heightM)}
                stroke="#34d399"
                strokeDasharray="6 5"
              />
            </g>
          )}
          {ground.map((band, i) => (
            <g key={`g${i}`}>
              <path
                d={`M ${path(band, (s) => s.ground)} L ${X(band[band.length - 1].d).toFixed(1)},${baseY} L ${X(band[0].d).toFixed(1)},${baseY} Z`}
                fill="#b45309"
                fillOpacity="0.35"
              />
              <polyline
                points={path(band, (s) => s.ground)}
                fill="none"
                stroke="#f59e0b"
                strokeWidth="1.5"
              />
            </g>
          ))}
          {flown.map((r, i) => (
            <polyline
              key={`f${i}`}
              points={path(r, value)}
              fill="none"
              stroke="#22d3ee"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {lows.map((r, i) => (
            <polyline
              key={`l${i}`}
              data-testid="profile-low"
              points={path(r.length > 1 ? r : [r[0], r[0]], value)}
              fill="none"
              stroke={r.some((s) => agl(s) < dangerM) ? '#f87171' : '#fbbf24'}
              strokeWidth="3.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {nodes.length <= MAX_NODE_DOTS &&
            nodes.map((n, i) => {
              const y = nodeY(n)
              return y == null ? null : (
                <circle key={`n${i}`} cx={X(n.d)} cy={y} r="2.4" fill="#67e8f9" />
              )
            })}
          {low && !height && (
            <line
              x1={lowX}
              x2={lowX}
              y1={lowY}
              y2={Y(low.ground)}
              stroke={lowStroke}
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />
          )}
        </g>
        {height && target && (
          <text
            x={PAD.left + PW - 6}
            y={Y(target.heightM + target.toleranceM) - 6}
            textAnchor="end"
            fontSize="12"
            fill="#86efac"
            stroke="#070C1E"
            strokeWidth="4"
            paintOrder="stroke"
          >
            {text.band}
          </text>
        )}
        {low && (
          <g data-testid="profile-worst">
            <circle cx={lowX} cy={lowY} r="4" fill={lowStroke} />
            <text
              x={lowLeft ? lowX - 9 : lowX + 9}
              y={Math.min(baseY - 6, lowY + (height ? 16 : -8))}
              textAnchor={lowLeft ? 'end' : 'start'}
              fontSize="14"
              fontWeight="600"
              fill={lowStroke}
              stroke="#070C1E"
              strokeWidth="3"
              paintOrder="stroke"
            >
              {fmtM(low.agl, 1)}
            </text>
          </g>
        )}
        <line x1={PAD.left} x2={PAD.left} y1={PAD.top} y2={baseY} stroke="#475569" />
        <line x1={PAD.left} x2={PAD.left + PW} y1={baseY} y2={baseY} stroke="#475569" />
        {xTicks.map((v) => (
          <g key={`x${v}`}>
            <line
              x1={X(v + origin)}
              x2={X(v + origin)}
              y1={baseY}
              y2={baseY + 5}
              stroke="#475569"
            />
            <text x={X(v + origin)} y={baseY + 18} textAnchor="middle" fontSize="12" fill="#94a3b8">
              {inKm ? +(v / 1000).toFixed(2) : Math.round(v)}
            </text>
          </g>
        ))}
        <text x={PAD.left + PW / 2} y={H - 6} textAnchor="middle" fontSize="12" fill="#94a3b8">
          {`${text.axis} (${inKm ? 'km' : 'm'})`}
        </text>
        {readAt && (
          <g data-testid="profile-reading" pointerEvents="none">
            <line
              x1={readX}
              x2={readX}
              y1={PAD.top}
              y2={baseY}
              stroke="#e2e8f0"
              strokeOpacity="0.7"
            />
            <circle cx={readX} cy={Y(value(readAt))} r="4.5" fill="#fff" />
            <rect
              x={readBoxX}
              y={PAD.top + 2}
              width={boxW}
              height="46"
              rx="8"
              fill="#0f1b33"
              stroke="#334155"
            />
            <text x={readBoxX + 11} y={PAD.top + 21} fontSize="14" fontWeight="600" fill="#fff">
              {readAt.ground == null
                ? text.noGround
                : `${fmtM(agl(readAt), 1)} ${text.aboveGround}`}
            </text>
            <text x={readBoxX + 11} y={PAD.top + 39} fontSize="12" fill="#94a3b8">
              {`${fmtDist(readAt.d - origin, len)} · ${text.altitude} ${fmtM(readAt.alt)}`}
            </text>
          </g>
        )}
      </svg>
    </div>
  )
}
