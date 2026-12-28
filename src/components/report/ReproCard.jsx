// Relatório da missão: a reprodutibilidade e a incerteza.
import { rangeText } from '../../i18n/format.js'
import { verticalDatumLabel } from '../../utils/verticalDatum.js'
import { DASH, fmt } from './format.js'
import { Card } from './shared.jsx'
import { UI } from './texts.js'

/**
 * A versão, a incerteza e o código do projecto.
 * @param {{
 *   L: (v: any, vars?: any) => string,
 *   reproducibility: any,
 *   unc: any,
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   counts: any,
 *   counted: (...args: any[]) => any,
 *   projectHash: string,
 * }} props
 */
export default function ReproCard({ L, reproducibility, unc, t, counts, counted, projectHash }) {
  return (
    <Card
      id="rep-reprodutibilidade"
      title={L(UI.reproTitle)}
      note={reproducibility.version ? `v${reproducibility.version}` : null}
    >
      <dl className="rep-two m-0 grid grid-cols-1 gap-x-8 md:grid-cols-2">
        {[
          [L(UI.rVersion), reproducibility.version ?? DASH],
          ...(unc
            ? [
                // um só valor quando as duas pontas, arredondadas, coincidem
                ...(unc.agl
                  ? [
                      [
                        L(UI.rAgl),
                        `${rangeText(unc.agl[0], unc.agl[1], (v) => fmt(v, 1), ' – ')} m`,
                      ],
                    ]
                  : []),
                [
                  L(UI.rPositioning),
                  `${unc.inputs.mode === 'rtk' ? 'RTK' : 'GNSS'} · ±${unc.inputs.verticalM} m V · ±${unc.inputs.horizontalM} m H`,
                ],
                ...(unc.gsd
                  ? [
                      [
                        L(UI.rGsd),
                        `${rangeText(unc.gsd[0], unc.gsd[1], (v) => fmt(v, 2), ' – ')} cm/px`,
                      ],
                    ]
                  : []),
              ]
            : []),
          ...(reproducibility.terrainDatum
            ? [[L(UI.rDatum), verticalDatumLabel(reproducibility.terrainDatum, t)]]
            : []),
          ...(unc?.front && unc?.side
            ? [
                [
                  L(UI.rOverlap),
                  `${rangeText(unc.front[0], unc.front[1], (v) => fmt(v, 0))} % / ${rangeText(unc.side[0], unc.side[1], (v) => fmt(v, 0))} %`,
                ],
              ]
            : []),
          ...(Array.isArray(reproducibility.blur) && reproducibility.blur.length === 2
            ? [
                [
                  L(UI.rBlur),
                  `${fmt(reproducibility.blur[0].blurCm, 1)} cm · ${fmt(reproducibility.blur[1].blurCm, 1)} cm${
                    reproducibility.blur[1].blurPx != null
                      ? ` (${fmt(reproducibility.blur[1].blurPx, 1)} px)`
                      : ''
                  }`,
                ],
              ]
            : []),
          [
            L(UI.rPreflight),
            counts && counts.block + counts.warn > 0
              ? [
                  counted(counts.block, 'preflight.word.blocker', 'preflight.word.blockers'),
                  counted(counts.warn, 'preflight.word.warning', 'preflight.word.warnings'),
                  counted(counts.info, 'preflight.word.note', 'preflight.word.notes'),
                ].join(' · ')
              : L(UI.rPreflightOk),
          ],
        ].map(([k, v]) => (
          <div
            key={k}
            className="rep-kv flex min-h-[38px] items-center justify-between gap-4 border-t border-raised text-[13px]"
          >
            <dt className="text-slate-300">{k}</dt>
            <dd className="m-0 text-right tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="flex min-h-[38px] flex-wrap items-center justify-between gap-x-4 border-y border-raised py-1.5 text-[13px]">
        <span className="text-slate-300">{L(UI.rHash)}</span>
        <span className="break-all text-right font-mono text-[12.5px]">{projectHash ?? DASH}</span>
      </div>
      <p className="rep-muted m-0 mt-2.5 text-xs leading-normal text-slate-400">{L(UI.rNote)}</p>
    </Card>
  )
}
