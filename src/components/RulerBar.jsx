/**
 * O que a régua espera e o que mediu, em baixo ao centro do mapa (#274). O leitor de
 * ecrã ouve cada passo.
 */
import { azimuthText, sideOf } from '../mission/drawMeasure.js'
import { useT } from '../i18n.jsx'
import MapBar from './MapBar.jsx'
import SnapToggle from './SnapToggle.jsx'

/** @param {{ruler: ReturnType<typeof import('../hooks/useRuler.js').useRuler>, store: any,
 *   map: any, columnRef: {current: HTMLElement|null}}} props */
export default function RulerBar({ ruler, store, map, columnRef }) {
  const t = useT()
  const { active, a, b } = ruler
  if (!active) return null
  const side = a && b ? sideOf(a, b) : null
  return (
    <MapBar
      map={map}
      columnRef={columnRef}
      label={t('ruler.name')}
      testId="ruler-bar"
      className="flex flex-wrap items-center gap-x-4 gap-y-1.5"
    >
      <p role="status" data-testid="ruler-status">
        {side ? (
          <>
            <b className="text-sm font-semibold tabular-nums text-slate-100">
              {t('ruler.result', { m: side.m.toFixed(1), deg: azimuthText(side.deg) })}
            </b>{' '}
            {t('ruler.again')}
          </>
        ) : (
          t(a ? 'ruler.second' : 'ruler.first')
        )}
      </p>
      <SnapToggle store={store} />
    </MapBar>
  )
}
