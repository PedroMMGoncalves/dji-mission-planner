/**
 * O ponto de calibração do magnetómetro escrito em coordenadas, na gaveta «Voo»: sem rato, ou com
 * o sítio medido no campo. Os campos são os do desenho por coordenadas (CoordControls.jsx).
 */
import { useState } from 'react'
import { useCoordSystem } from '../../hooks/useCoordSystem.js'
import { coordTexts, typedPoint } from '../../mission/coordinates.js'
import { DRAFT_SIDE_MAX_M } from '../../mission/limits/interface.js'
import { CoordSystemSelect, PointFields } from '../CoordControls.jsx'
import { Button } from '../ui/Button.jsx'

/**
 * @param {{t: (key: string, vars?: Record<string, any>) => string, point: number[]|null,
 *   near: number[]|null, onPlace: (lonlat: number[]) => void}} props `point`: o marcado;
 *   `near`: onde fica a área, para o sistema de coordenadas
 */
export default function CalibrationPoint({ t, point, near, onPlace }) {
  const { system, choose } = useCoordSystem(point ?? near)
  // null: os campos mostram o ponto marcado
  const [draft, setDraft] = useState(/** @type {string[]|null} */ (null))
  const [error, setError] = useState(/** @type {string|null} */ (null))
  const texts = draft ?? (point ? coordTexts(point, system) : ['', ''])
  const write = (/** @type {string[]|null} */ now) => {
    setDraft(now)
    setError(null)
  }
  const place = () => {
    const typed = typedPoint(texts, system)
    setError(typed.point ? null : typed.error)
    if (!typed.point) return
    setDraft(null)
    onPlace(typed.point)
  }
  return (
    <div
      role="group"
      aria-label={t('bases.calPoint')}
      data-testid="mag-cal-coords"
      className="relative flex flex-col gap-2"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-slate-300">{t('bases.calPoint')}</span>
        <CoordSystemSelect
          system={system}
          onChange={(s) => {
            choose(s)
            write(null)
          }}
        />
      </div>
      <div className="@container grid grid-cols-2 items-end gap-2">
        <PointFields
          system={system}
          texts={texts}
          edited={draft != null}
          onChange={write}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.repeat) return
            e.preventDefault()
            place()
          }}
        />
        <Button onClick={place} disabled={!draft} data-testid="mag-cal-place">
          {t('draw.coordsPlace')}
        </Button>
      </div>
      <p role="status" className={error ? 'text-xs font-medium text-red-300' : 'sr-only'}>
        {error && t(`coord.err.${error}`, { max: DRAFT_SIDE_MAX_M / 1000 })}
      </p>
    </div>
  )
}
