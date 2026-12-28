/**
 * A caixa do vértice seleccionado, da área ou de uma zona (#274): as coordenadas dele e
 * o lado que lá chega, que se escrevem, e os botões de o aplicar, remover e copiar o
 * anel. Fica em baixo no mapa, sem o tapar (MapBar). O que se escreve só vale com
 * «Aplicar» ou Enter, e passa pelo mesmo que um arrasto (useZones).
 */
import { useEffect, useState } from 'react'
import { focusMap } from '../hooks/useDraftEntry.js'
import { useCoordSystem } from '../hooks/useCoordSystem.js'
import {
  coordTexts,
  linkProblem,
  previousOf,
  sideTexts,
  typedPoint,
  typedSide,
} from '../mission/coordinates.js'
import { sideInto } from '../mission/areaTransform.js'
import { typedValue } from '../mission/drawMeasure.js'
import { DRAFT_SIDE_MAX_M } from '../mission/limits/interface.js'
import { useT } from '../i18n.jsx'
import { CoordSystemSelect, CopyCoordinates, MapField, PointFields } from './CoordControls.jsx'
import { IconClose, IconTrash } from './Icons.jsx'
import MapBar from './MapBar.jsx'
import { ICON_BUTTON } from './MapOverlay.jsx'
import { Button } from './ui/Button.jsx'
import { Help } from './ui/Help.jsx'

/** O primeiro campo, para onde passa o Enter num vértice já escolhido. */
const FIRST = 'vertex-box-first'
export const focusVertexBox = () => document.getElementById(FIRST)?.focus()

/**
 * O que está escrito e por aplicar: nas coordenadas ou no lado, nunca nos dois. Vale
 * para o ponto e o sistema em que se escreveu.
 * @typedef {{group: 'point'|'side', texts: string[], at: number[],
 *   system: import('../mission/coordinates.js').CoordSystem,
 *   error: string|null}} Edit
 */

/**
 * @param {{map: any, columnRef: {current: HTMLElement|null},
 *   topRef?: {current: HTMLElement|null}, ring: number[][], zoneNumber?: number|null,
 *   selected: {zone: number|null, index: number, point: number[]},
 *   onMove: (zone: number|null, index: number, point: number[]) => void,
 *   onDelete: () => void, onClose: () => void}} props `ring`: o anel do vértice;
 *   `zoneNumber`: o número da zona, null na área
 */
export default function VertexBox({
  map,
  columnRef,
  topRef,
  ring,
  zoneNumber = null,
  selected,
  onMove,
  onDelete,
  onClose,
}) {
  const t = useT()
  const { zone, index, point } = selected
  // o lado que se edita é o que está a âmbar no mapa: diz-se de que vértice a que vértice
  const from = sideInto(index, ring.length) + 1
  const { system, choose } = useCoordSystem(point)
  const [typed, setTyped] = useState(/** @type {Edit|null} */ (null))

  // mexido o vértice (um arrasto, as setas, o Aplicar), o que estava escrito cai
  const edit =
    typed?.at === point && (typed.group === 'side' || typed.system === system) ? typed : null
  const previous = previousOf(ring, index)
  const next = ring[(index + 1) % ring.length]
  const wanted = !edit
    ? null
    : edit.group === 'point'
      ? typedPoint(edit.texts, edit.system, point)
      : typedSide(edit.texts, previous, point)
  // o outro par de campos mostra onde o vértice ia ficar
  const target = wanted?.point ?? point
  const coords = edit?.group === 'point' ? edit.texts : coordTexts(target, system)
  const side = edit?.group === 'side' ? edit.texts : sideTexts(previous, target)

  const write = (group, texts) => setTyped({ group, texts, at: point, system, error: null })
  const apply = () => {
    if (!edit) return
    const error = wanted.error ?? linkProblem(wanted.point, [previous, next])
    if (error) setTyped({ ...edit, error })
    else onMove(zone, index, wanted.point)
  }
  const close = () => {
    onClose()
    focusMap()
  }
  const onFieldKey = (e) => {
    if (e.key !== 'Enter' || e.repeat) return
    e.preventDefault()
    apply()
  }

  // um vértice escrito para fora da vista: o mapa vai até lá
  useEffect(() => {
    if (!map) return
    const at = [point[1], point[0]]
    if (!map.getBounds().contains(at)) map.panTo(at)
  }, [map, point])

  const error = edit?.error
  return (
    <MapBar
      map={map}
      columnRef={columnRef}
      topRef={topRef}
      point={point}
      label={t('vertex.box')}
      testId="vertex-box"
      // num ecrã pequeno, a nota aberta fica por cima dos botões do zoom, e não por baixo
      className="@container flex flex-col gap-2 w-[430px]! has-[[data-testid=vertex-model][aria-expanded=true]]:z-1021"
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.preventDefault()
        e.stopPropagation()
        close()
      }}
    >
      <div className="relative">
        <Help
          about={t('draw.modelAbout')}
          text={t('draw.modelNote')}
          testId="vertex-model"
          className="pr-9"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <b
              className="whitespace-nowrap text-[13px] font-semibold text-[#fbbf24]"
              data-testid="vertex-name"
            >
              {zone == null
                ? t('map.vertexArea', { i: index + 1 })
                : t('map.vertexZone', { i: index + 1, n: zoneNumber })}
            </b>
            <CoordSystemSelect system={system} onChange={choose} />
          </div>
        </Help>
        <button
          type="button"
          onClick={close}
          aria-label={t('vertex.close')}
          title={t('vertex.close')}
          className={`absolute -right-1 -top-0.5 h-8 w-8 ${ICON_BUTTON}`}
        >
          <IconClose className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-2">
        <PointFields
          system={system}
          texts={coords}
          idFirst={FIRST}
          edited={edit?.group === 'point'}
          onChange={(texts) => write('point', texts)}
          onKeyDown={onFieldKey}
        />
        <span
          role="group"
          aria-label={t('vertex.side')}
          title={t('vertex.sideTitle')}
          className="col-span-2 grid grid-cols-2 gap-x-3"
        >
          {side.map((text, i) => (
            <MapField
              key={i}
              label={i === 0 ? t('vertex.length', { a: from, b: index + 1 }) : t('draw.azimuth')}
              value={text}
              edited={edit?.group === 'side'}
              bad={text !== '' && Number.isNaN(typedValue(i === 0 ? 'd' : 'a', text.trim()))}
              data-testid={i === 0 ? 'vertex-length' : 'vertex-azimuth'}
              onChange={(v) =>
                write(
                  'side',
                  side.map((s, j) => (j === i ? v : s)),
                )
              }
              onKeyDown={onFieldKey}
            />
          ))}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" onClick={apply} disabled={!edit}>
          {t('vertex.apply')}
        </Button>
        <Button
          variant="danger"
          icon={<IconTrash />}
          onClick={() => {
            onDelete()
            focusMap()
          }}
        >
          {t('vertex.remove')}
        </Button>
        <CopyCoordinates ring={ring} zoneNumber={zoneNumber} system={system} short />
      </div>
      <p
        role="status"
        data-testid="vertex-error"
        className={error ? 'font-medium text-red-300' : 'sr-only'}
      >
        {error && t(`coord.err.${error}`, { max: DRAFT_SIDE_MAX_M / 1000 })}
      </p>
    </MapBar>
  )
}
