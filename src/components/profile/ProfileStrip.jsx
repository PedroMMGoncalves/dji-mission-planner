import { useMemo, useRef } from 'react'
import { clampRange, drawSamples, lineRange } from '../../mission/profileView.js'
import { useWidth } from './shared.js'

const H = 60
const COLUMNS = 300

/**
 * O percurso inteiro numa tira, por baixo do gráfico: o terreno, onde cada linha começa, as
 * linhas a rever e a janela que se vê. Um toque numa linha leva lá; arrastar move a janela.
 * @param {{profile: any, range: {from: number, to: number}, lines: any[],
 *   marks: Array<{index: number, danger: boolean}>,
 *   onRange: (r: {from: number, to: number}) => void, label: string}} props
 */
export default function ProfileStrip({ profile, range, lines, marks, onRange, label }) {
  const [boxRef, width] = useWidth(900)
  const drag = useRef(/** @type {{x: number, moved: boolean}|null} */ (null))
  const { totalM } = profile
  const X = (d) => (d / totalM) * width
  const terrain = useMemo(() => {
    const all = drawSamples(profile.samples, { from: 0, to: totalM }, COLUMNS)
    const [lo, hi] = profile.hasTerrain
      ? [profile.gMin, Math.max(profile.gMax, profile.gMin + 5)]
      : [0, 1]
    const out = []
    let cur = null
    for (const s of all) {
      if (s.ground == null) {
        cur = null
        continue
      }
      if (!cur) out.push((cur = []))
      cur.push([(s.d / totalM) * 1000, H - 6 - ((s.ground - lo) / (hi - lo)) * (H - 26)])
    }
    return out.filter((r) => r.length > 1)
  }, [profile, totalM])

  const local = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    return (e.clientX - r.left) * (width / Math.max(1, r.width))
  }
  const whole = range.to - range.from >= totalM * 0.999
  const goTo = (d) => {
    const line = lines.find((l) => d >= l.from && d <= l.to)
    const half = (whole ? totalM / 10 : range.to - range.from) / 2
    onRange(line ? lineRange(line, totalM) : clampRange({ from: d - half, to: d + half }, totalM))
  }

  return (
    <div
      ref={boxRef}
      className="overflow-hidden rounded-[10px] border border-slate-800 bg-[#070C1E]"
    >
      <svg
        data-testid="profile-strip"
        viewBox={`0 0 ${width} ${H}`}
        style={{ width: '100%', height: H, display: 'block', touchAction: 'pan-y' }}
        role="img"
        aria-label={label}
        className="cursor-pointer select-none"
        onPointerDown={(e) => {
          drag.current = { x: local(e), moved: false }
          e.currentTarget.setPointerCapture?.(e.pointerId)
        }}
        onPointerMove={(e) => {
          const from = drag.current
          if (!from) return
          const x = local(e)
          if (!from.moved && Math.abs(x - from.x) < 5) return
          const half = (range.to - range.from) / 2
          const d = (x / width) * totalM
          if (!whole) onRange(clampRange({ from: d - half, to: d + half }, totalM))
          drag.current = { x, moved: true }
        }}
        onPointerUp={(e) => {
          if (drag.current && !drag.current.moved) goTo((local(e) / width) * totalM)
          drag.current = null
        }}
        onPointerCancel={() => {
          drag.current = null
        }}
      >
        <g transform={`scale(${width / 1000} 1)`}>
          {terrain.map((r, i) => (
            <path
              key={i}
              d={`M ${r.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')} L ${r[r.length - 1][0].toFixed(1)},${H} L ${r[0][0].toFixed(1)},${H} Z`}
              fill="#b45309"
              fillOpacity="0.45"
            />
          ))}
        </g>
        {lines.length > 1 &&
          lines.length * 5 < width &&
          lines.map((l) => (
            <line key={l.from} x1={X(l.from)} x2={X(l.from)} y1="0" y2={H} stroke="#334155" />
          ))}
        {!whole && (
          <rect
            data-testid="profile-window"
            x={X(range.from)}
            y="1"
            width={Math.max(4, X(range.to) - X(range.from))}
            height={H - 2}
            rx="4"
            fill="#38bdf8"
            fillOpacity="0.22"
            stroke="#38bdf8"
            strokeWidth="1.5"
          />
        )}
        {marks.map((m) => (
          <circle
            key={m.index}
            data-testid="profile-mark"
            cx={X((lines[m.index].from + lines[m.index].to) / 2)}
            cy="9"
            r="4.5"
            fill={m.danger ? '#f87171' : '#fbbf24'}
          />
        ))}
      </svg>
    </div>
  )
}
