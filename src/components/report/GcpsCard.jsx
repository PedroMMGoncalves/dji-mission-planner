// Relatório da missão: os GCPs.
import { Card } from './shared.jsx'
import { UI } from './texts.js'

/**
 * Os GCPs planeados, com as coordenadas.
 * @param {{
 *   L: (v: any, vars?: any) => string,
 *   validGcps: any,
 * }} props
 */
export default function GcpsCard({ L, validGcps }) {
  return (
    <Card id="rep-gcps" title={L(UI.gcpsTitle)} note={L(UI.gcpsNote)}>
      <ul className="rep-gcps m-0 grid list-none grid-cols-1 gap-x-6 gap-y-1 p-0 sm:grid-cols-2 lg:grid-cols-4">
        {validGcps.map((g, i) => (
          <li key={g.id ?? i} className="flex items-baseline gap-2 text-[13px] tabular-nums">
            <span className="shrink-0 font-semibold text-amber-300">
              {g.id ?? `GCP-${String(i + 1).padStart(2, '0')}`}
            </span>
            <span className="text-slate-200">
              {g.point[1].toFixed(6)}, {g.point[0].toFixed(6)}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}
