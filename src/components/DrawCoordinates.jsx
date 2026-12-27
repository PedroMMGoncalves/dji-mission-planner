/**
 * «Por coordenadas…», na barra das medidas (#274): o vértice seguinte do desenho, ou o
 * primeiro, escrito em PT-TM06 ou em graus. Fica aberto de um vértice para o outro,
 * para se passar uma lista de coordenadas.
 */
import { useEffect, useState } from 'react'
import { focusMap } from '../hooks/useDraftEntry.js'
import { useCoordSystem } from '../hooks/useCoordSystem.js'
import { typedPoint } from '../mission/coordinates.js'
import { DRAFT_SIDE_MAX_M } from '../mission/limits/interface.js'
import { RECT_MIN_SIDE_M } from '../mission/limits/precision.js'
import { useT } from '../i18n.jsx'
import { CoordSystemSelect, PointFields } from './CoordControls.jsx'
import { Button } from './ui/Button.jsx'

const FIRST = 'draw-coord-first'
const focusFirst = () => document.getElementById(FIRST)?.focus()

/**
 * @param {{near: number[]|null, onClose: () => void, onFinish: () => void,
 *   onPlace: (point: number[]) => 'same'|'far'|'short'|null}} props `near`: onde se desenha, para
 *   o sistema; `onPlace` devolve o que impede o vértice, ou null; `onFinish` conclui
 */
export default function DrawCoordinates({ near, onPlace, onFinish, onClose }) {
  const t = useT()
  // o sítio de quando se abriu: o sistema não muda a meio do que se escreve
  const [origin] = useState(near)
  const { system, choose } = useCoordSystem(origin)
  const [texts, setTexts] = useState(['', ''])
  const [error, setError] = useState(/** @type {string|null} */ (null))
  useEffect(focusFirst, [])
  const write = (now) => {
    setTexts(now)
    setError(null)
  }
  const place = () => {
    const typed = typedPoint(texts, system)
    const problem = typed.point ? onPlace(typed.point) : typed.error
    setError(problem)
    if (problem) return
    setTexts(['', ''])
    focusFirst()
  }
  return (
    <div
      role="group"
      aria-label={t('draw.coords')}
      data-testid="draw-coordinates"
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        // fecha só os campos: no mapa, outro Esc cancela o desenho
        e.preventDefault()
        e.stopPropagation()
        onClose()
        focusMap()
      }}
      className="flex flex-col gap-1.5"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
        <CoordSystemSelect
          system={system}
          onChange={(s) => {
            choose(s)
            write(['', ''])
          }}
        />
        <PointFields
          system={system}
          texts={texts}
          idFirst={FIRST}
          edited
          onChange={write}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.repeat) return
            e.preventDefault()
            // sem nada escrito, o Enter conclui, como no resto do desenho
            if (texts.join('').trim() === '') onFinish()
            else place()
          }}
        />
        <Button onClick={place}>{t('draw.coordsPlace')}</Button>
      </div>
      <p
        role="status"
        data-testid="draw-coord-error"
        className={error ? 'font-medium text-red-300' : 'sr-only'}
      >
        {error &&
          (error === 'short'
            ? t('draw.smallRect', { min: RECT_MIN_SIDE_M })
            : t(`coord.err.${error}`, { max: DRAFT_SIDE_MAX_M / 1000 }))}
      </p>
    </div>
  )
}
