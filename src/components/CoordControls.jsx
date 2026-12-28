/**
 * As peças das coordenadas (#274): o sistema em que se escrevem, os dois campos de um
 * ponto e o botão que copia os vértices. Servem a caixa do vértice, a barra do desenho
 * e o cartão da área; o sistema escolhido é um só (useCoordSystem).
 */
import { useState } from 'react'
import { COORD_SYSTEMS, coordsTable, typedNumber } from '../mission/coordinates.js'
import { useT } from '../i18n.jsx'
import { Button } from './ui/Button.jsx'

const FIELD =
  'h-9 rounded-lg border bg-field px-1.5 font-semibold tabular-nums outline-hidden focus:border-sky-400 focus:ring-1 focus:ring-sky-400'

/** O que um sistema chama às suas duas coordenadas. */
const axes = (system) => (system === 'pttm06' ? ['coord.x', 'coord.y'] : ['coord.lon', 'coord.lat'])

/**
 * Um campo pequeno por cima do mapa, com o rótulo ao lado; numa caixa estreita (a do
 * vértice), por cima. `edited`: mexido e por aplicar, a âmbar.
 * @param {{label: string, value: string, bad?: boolean, edited?: boolean,
 *   onChange: (text: string) => void} & Record<string, any>} props
 */
export function MapField({ label, value, bad = false, edited = false, onChange, ...rest }) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-slate-300 @max-[380px]:flex-col @max-[380px]:items-stretch @max-[380px]:gap-0.5">
      <span className="whitespace-nowrap">{label}</span>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-invalid={bad}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${FIELD} w-[96px] min-w-0 flex-1 text-right text-sm @max-[380px]:w-full @max-[380px]:flex-none ${
          bad
            ? 'border-red-400 text-red-300'
            : `border-slate-700 ${edited ? 'text-[#fbbf24]' : 'text-slate-100'}`
        }`}
        {...rest}
      />
    </label>
  )
}

/** @param {{system: string, onChange: (system: any) => void}} props */
export function CoordSystemSelect({ system, onChange }) {
  const t = useT()
  return (
    <select
      aria-label={t('coord.system')}
      data-testid="coord-system"
      value={system}
      onChange={(e) => onChange(e.target.value)}
      className={`${FIELD} max-w-full border-slate-700 text-xs text-slate-100`}
    >
      {Object.entries(COORD_SYSTEMS).map(([key, { label, epsg }]) => (
        <option key={key} value={key} title={epsg}>
          {t(label)}
        </option>
      ))}
    </select>
  )
}

/**
 * Os dois campos de um ponto.
 * @param {{system: string, texts: string[], edited?: boolean, idFirst?: string,
 *   onChange: (texts: string[]) => void, onKeyDown?: (e: any) => void}} props
 */
export function PointFields({ system, texts, edited = false, idFirst, onChange, onKeyDown }) {
  const t = useT()
  return axes(system).map((key, i) => (
    <MapField
      key={key}
      id={i === 0 ? idFirst : undefined}
      label={t(key)}
      value={texts[i]}
      edited={edited}
      bad={texts[i] !== '' && Number.isNaN(typedNumber(texts[i]))}
      data-testid={`coord-${i === 0 ? 'x' : 'y'}`}
      onChange={(text) => onChange(texts.map((s, j) => (j === i ? text : s)))}
      onKeyDown={onKeyDown}
    />
  ))
}

/**
 * Copia os vértices de um anel, separados por tabulações; a confirmação (ou a falha)
 * fica ao lado enquanto o anel e o sistema forem os mesmos.
 * @param {{ring: number[][], zoneNumber: number|null, system: any, short?: boolean}} props
 *   `short`: com o anel já dito ao lado, o botão só diz a acção
 */
export function CopyCoordinates({ ring, zoneNumber, system, short = false }) {
  const t = useT()
  const [done, setDone] = useState(
    /** @type {{ring: number[][], system: string, ok: boolean}|null} */ (null),
  )
  const copy = async () => {
    const [x, y] = axes(system).map((key) => t(key))
    let ok = true
    try {
      await navigator.clipboard.writeText(coordsTable(ring, system, [t('coord.number'), x, y]))
    } catch {
      // sem permissão, ou numa página sem https
      ok = false
    }
    setDone({ ring, system, ok })
  }
  const name = zoneNumber == null ? t('coord.copyArea') : t('coord.copyZone', { n: zoneNumber })
  const said = done && done.ring === ring && done.system === system ? done : null
  return (
    <>
      <Button
        onClick={copy}
        aria-label={name}
        data-testid="copy-coordinates"
        title={
          zoneNumber == null
            ? t('coord.copyAreaTitle')
            : t('coord.copyZoneTitle', { n: zoneNumber })
        }
      >
        {short ? t('coord.copy') : name}
      </Button>
      <span
        role="status"
        data-testid="copy-status"
        className={`text-xs leading-snug ${said?.ok === false ? 'text-red-300' : 'text-emerald-300'}`}
      >
        {said &&
          (said.ok
            ? t('coord.copied', { n: ring.length, system: t(COORD_SYSTEMS[system].label) })
            : t('coord.copyFailed'))}
      </span>
    </>
  )
}
