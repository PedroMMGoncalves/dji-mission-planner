// Relatório da missão: as peças que mais de um cartão usa.
import { OPS_NEAR_FRAC } from '../../mission/opsSummary.js'
import { inkOn } from '../PreflightBar.jsx'

/** Nível de um voo contra o tempo útil: as cores do cartão de métricas (opsSummary). */
export const levelOf = (frac) =>
  frac == null ? 'ok' : frac > 1 ? 'over' : frac > OPS_NEAR_FRAC ? 'near' : 'ok'
// a barra: o voo na cor do nível e a deslocação no mesmo tom, mais claro
const BAR_FLY = { ok: '#38BDF8', near: '#F59E0B', over: '#F87171' }
const BAR_TRANSIT = { ok: '#BAE6FD', near: '#FDE68A', over: '#FECACA' }
export const TONE_TEXT = { ok: '', near: 'text-amber-300', over: 'text-red-300' }

/* --------------------------- Subcomponentes --------------------------- */

/**
 * Um cartão do relatório: o título (o nome da secção), `after` ao lado dele
 * (as contagens do preflight), a nota à direita e o conteúdo.
 */
export function Card({
  id,
  title,
  note = null,
  icon = null,
  after = null,
  className = '',
  children,
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-t`}
      className={`rep-card scroll-mt-20 rounded-xl border border-slate-800 bg-slate-900 px-5 pb-5 pt-[18px] ${className}`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h2
            id={`${id}-t`}
            tabIndex={-1}
            className="m-0 flex items-center gap-2 text-sm font-semibold outline-hidden"
          >
            {icon}
            {title}
          </h2>
          {after}
        </div>
        {note != null && <span className="rep-muted text-xs text-slate-400">{note}</span>}
      </div>
      {children}
    </section>
  )
}

/** A letra da base no seu círculo, na cor da base (como o pino do mapa). */
export function BaseDot({ label, color, size = 'h-6 w-6 text-[11.5px]' }) {
  return (
    <span
      aria-hidden="true"
      className={`rep-swatch inline-flex flex-none items-center justify-center rounded-full font-bold ${size}`}
      style={{ background: color, color: inkOn(color) }}
    >
      {label}
    </span>
  )
}

/**
 * A barra de um voo contra o tempo útil: o voo na cor do nível, a deslocação
 * no mesmo tom mais claro, e o traço dos 90 % (a partir daí o voo fica a
 * âmbar, como no cartão de métricas).
 */
export function UsefulBar({ flightS, transitS, usefulS, label }) {
  const frac = (flightS + transitS) / usefulS
  const level = levelOf(frac)
  const fly = Math.min(1, flightS / usefulS)
  const transit = Math.max(0, Math.min(1 - fly, transitS / usefulS))
  return (
    <span role="img" aria-label={label} className="rep-bar relative flex h-2 min-w-[64px] flex-1">
      <span className="rep-track flex h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
        <span
          className="rep-fill h-full"
          style={{ width: `${(fly * 100).toFixed(2)}%`, background: BAR_FLY[level] }}
        />
        <span
          className="rep-fill h-full"
          style={{ width: `${(transit * 100).toFixed(2)}%`, background: BAR_TRANSIT[level] }}
        />
      </span>
      <span
        aria-hidden="true"
        className="rep-fill absolute top-[-3px] h-3.5 w-0.5 rounded-xs"
        style={{ left: `${OPS_NEAR_FRAC * 100}%`, background: '#B7791F' }}
      />
    </span>
  )
}
