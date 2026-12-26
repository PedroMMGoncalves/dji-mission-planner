// Checklist de campo: os cartões das fichas de cada base.
import { useId } from 'react'
import { placeBadge, placeName } from '../../i18n/places.js'
import { sheetsDayText } from '../../i18n/sets.js'
import { baseInk } from '../BaseFieldSheets.jsx'
import { IconPrinter } from './icones.jsx'
import { CARTAO, H2 } from './shared.jsx'
import { fmt, UI } from './textos.js'

/**
 * As fichas por base: a linha do dia, um cartão por base (zona, RTH,
 * tempo) que abre a folha A4 dela, e «Imprimir as N fichas».
 */
export default function FichasPorBase({ sheets, day, onOpen, onPrintAll, ultima, cardRefs, t, L }) {
  const tituloId = useId()
  const reduzidas = sheets.filter((s) => s.reduced && Number.isFinite(s.radiusM))
  const menor = reduzidas.reduce((a, s) => (!a || s.radiusM < a.radiusM ? s : a), null)
  return (
    <section
      data-testid="checklist-bases"
      aria-labelledby={tituloId}
      className={`chk-bases ${CARTAO} px-4 pb-4 pt-3`}
    >
      <div className="flex items-center gap-2.5">
        <h2 id={tituloId} className={`${H2} flex-1`}>
          {L(UI.sheetsTitle)}
        </h2>
        <button
          type="button"
          data-testid="sheets-print-all"
          onClick={onPrintAll}
          className="no-print inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded-lg px-1.5 text-[13px] font-medium text-sky-300 transition-colors hover:text-sky-200"
        >
          <IconPrinter className="h-4 w-4" />
          {sheets.length === 1 ? L(UI.printSheet) : fmt(L(UI.printSheets), { n: sheets.length })}
        </button>
      </div>
      {day && (
        <p
          data-testid="sheets-day"
          className={`m-0 text-[12.5px] leading-normal ${
            day.short ? 'text-amber-300' : 'text-slate-400'
          }`}
        >
          {sheetsDayText(t, day)}. {L(UI.sheetsA4)}
        </p>
      )}
      <ul className="m-0 mt-3 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2">
        {sheets.map((s, i) => {
          const voos = (s.flights ?? []).map((f) => f.flightLabel)
          const labels = voos.join(', ')
          // no cartão, vários voos (seguidos: a numeração é base a base)
          // cabem como «A-1–A-3»; o nome do cartão diz-os todos
          const curto = voos.length > 1 ? `${voos[0]}–${voos[voos.length - 1]}` : labels
          const z = Number.isFinite(s.radiusM) ? Math.round(s.radiusM) : '—'
          const rth = s.rthM != null ? Math.round(s.rthM) : '—'
          const m = Number.isFinite(s.totalS) ? Math.round(s.totalS / 60) : '—'
          const nome = fmt(L(s.calibration ? UI.sheetCardCal : UI.sheetCard), {
            l: s.label,
            v: fmt(L((s.flights ?? []).length === 1 ? UI.cardFlight : UI.cardFlights), {
              v: labels,
            }),
            z,
            r: rth,
            m,
          })
          return (
            <li key={s.id}>
              <button
                type="button"
                ref={(el) => {
                  cardRefs.current[s.id] = el
                }}
                data-testid="base-sheet-card"
                data-base-label={s.label}
                aria-label={nome}
                title={nome}
                onClick={() => onOpen(i)}
                className={`chk-cartao-base flex min-h-[64px] w-full flex-col gap-1.5 rounded-[10px] border px-3 py-2.5 text-left text-slate-100 transition-colors hover:border-[#2C4A68] ${
                  ultima === s.id ? 'border-[#2C4A68] bg-[#16223A]' : 'border-slate-800 bg-surface'
                }`}
              >
                <span className="flex w-full min-w-0 items-center gap-1.5 whitespace-nowrap">
                  <span
                    aria-hidden="true"
                    className="chk-cor inline-flex h-[22px] w-[22px] flex-none items-center justify-center rounded-full text-[11.5px] font-bold"
                    style={{ backgroundColor: s.color ?? '#334155', color: baseInk(s.color) }}
                  >
                    {placeBadge(s)}
                  </span>
                  <span className="text-[13.5px] font-semibold">{placeName(t, s)}</span>
                  <span className="min-w-0 truncate text-[12.5px] tabular-nums text-slate-400">
                    {curto}
                  </span>
                  <span className="flex-1" />
                  <span className="text-[12.5px] tabular-nums text-slate-200">{m} min</span>
                </span>
                <span className="flex w-full items-center gap-1.5 whitespace-nowrap">
                  <span
                    className={`chk-zona inline-flex h-[22px] items-center rounded-full px-2 text-xs font-semibold tabular-nums ${
                      s.reduced || s.noTerrain
                        ? 'bg-[#2A1F0B] text-amber-300'
                        : 'bg-[#1A2742] text-slate-200'
                    }`}
                  >
                    {s.calibration ? t('bases.calZone') : fmt(L(UI.zonePill), { r: z })}
                  </span>
                  <span className="text-xs tabular-nums text-slate-300">RTH {rth} m</span>
                  <IconPrinter className="no-print ml-auto h-[15px] w-[15px] text-sky-300" />
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {menor && (
        <p className="chk-zona-nota m-0 mt-3 flex items-start gap-2 text-xs leading-[1.45] text-slate-400">
          <span className="chk-zona inline-flex h-[22px] flex-none items-center rounded-full bg-[#2A1F0B] px-2 text-xs font-semibold text-amber-300">
            {L(UI.zoneWord)}
          </span>
          <span className="pt-[3px]">
            {reduzidas.length === 1
              ? fmt(L(UI.zonesReducedOne), { l: menor.label, r: Math.round(menor.radiusM) })
              : fmt(L(UI.zonesReduced), {
                  n: reduzidas.length,
                  l: menor.label,
                  r: Math.round(menor.radiusM),
                })}
          </span>
        </p>
      )}
    </section>
  )
}
