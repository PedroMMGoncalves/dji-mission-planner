// Relatório da missão: as zonas de exclusão, a distância e o que o trânsito faz.
import { fmt } from './format.js'
import { Card } from './shared.jsx'
import { UI } from './texts.js'

/**
 * @param {{
 *   L: (v: any, vars?: any) => string,
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   data: NonNullable<ReturnType<typeof import('../../mission/reportZones.js').reportZones>>,
 *   nFlights: number,
 *   mode?: string,
 * }} props
 */
export default function ZonesCard({ L, t, data, nFlights, mode = 'area' }) {
  const { zones, marginM, lostHa, detours, problems, noBase } = data
  const noFly = zones.some((z) => z.noFly)
  const survey = zones.some((z) => !z.noFly)
  const named = (list) => list.filter(Boolean).join(', ') || '1'
  const where = (z) =>
    ({
      inside: L(UI.zInside),
      across: L(UI.zAcross),
      outside: L(UI.zOutside, { m: Math.round(z.awayM) }),
    })[z.place]
  const isArea = mode === 'area'
  const modeNotes = [
    L(UI.zNoFlyMode),
    noBase && L(UI.zTransitNoBase),
    problems.length > 0
      ? L(UI.zModeProblem, { flights: named(problems) })
      : !noBase && L(UI.zModeClear),
  ]
  const areaNotes = [
    noFly && L(UI.zNoFlyWhat),
    survey && L(UI.zSurveyWhat),
    lostHa >= 0.01 && L(UI.zLost, { ha: fmt(lostHa, 2) }),
    ...(noFly
      ? [
          noBase && L(UI.zTransitNoBase),
          problems.length > 0 && L(UI.zTransitProblem, { flights: named(problems) }),
          detours.length > 0
            ? L(detours.length < nFlights ? UI.zTransitBend : UI.zTransitBendAll, {
                flights: named(detours),
              })
            : !noBase && problems.length === 0 && L(UI.zTransitStraight),
        ]
      : []),
  ]
  const notes = (isArea ? areaNotes : modeNotes).filter(Boolean)
  // «dentro da área» só diz alguma coisa quando a área é a da missão
  const withPlace = isArea || mode === 'circular'
  const cell = 'px-2.5 py-1.5 align-middle'
  return (
    <Card
      id="rep-zonas"
      title={L(UI.zonesTitle)}
      note={noFly && marginM != null ? L(UI.zonesNote, { m: marginM }) : null}
      className="rep-flow"
    >
      <div className="rep-scroll overflow-x-auto rounded-[9px] border border-slate-800">
        <table className="rep-table w-full border-collapse text-left text-[13px] tabular-nums">
          <thead className="bg-sunken text-xs text-slate-300">
            <tr>
              {[L(UI.zNumber), L(UI.zKind), withPlace && L(UI.zWhere), L(UI.cArea)]
                .filter(Boolean)
                .map((h) => (
                  <th key={h} scope="col" className="px-2.5 py-1.5 font-semibold">
                    {h}
                  </th>
                ))}
            </tr>
          </thead>
          <tbody>
            {zones.map((z) => (
              <tr
                key={z.n}
                data-testid={`report-zone-${z.n}`}
                className="rep-row border-t border-raised"
              >
                <th scope="row" className={`${cell} font-semibold`}>{`Z${z.n}`}</th>
                <td className={cell}>{t(z.noFly ? 'cp.zones.nofly' : 'cp.zones.survey')}</td>
                {withPlace && <td className={cell}>{where(z)}</td>}
                <td className={cell}>{fmt(z.ha, 2, 'ha')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="m-0 mt-2.5 flex list-none flex-col gap-1 p-0 text-[12.5px] leading-normal text-slate-300">
        {notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </Card>
  )
}
