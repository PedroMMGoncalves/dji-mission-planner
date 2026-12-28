/**
 * Alinhar as linhas de voo com um lado da área (#274): na secção «Orientação das
 * linhas» escolhe-se o lado numa lista (também sem rato), e no mapa um clique num
 * lado abre os mesmos botões numa barra, em baixo ao centro.
 */
import { useEffect } from 'react'
import { useT } from '../i18n.jsx'
import { focusMap } from '../hooks/useDraftEntry.js'
import { mapOwnsKey } from '../hooks/keyLayers.js'
import { mapHasKeys } from '../hooks/useVertexKeys.js'
import { azimuthText } from '../mission/drawMeasure.js'
import { IconClose } from './Icons.jsx'
import MapBar from './MapBar.jsx'
import { ICON_BUTTON } from './MapOverlay.jsx'
import { SelectBox } from './Cards.jsx'
import { Segmented } from './ui/Segmented.jsx'
import { Help } from './ui/Help.jsx'
import { GroupLabel } from './panel/shared.jsx'

/** @typedef {ReturnType<typeof import('../hooks/areaGeometry/useAreaTransform.js').useSideAlign>} Side */

/** @type {Array<{kind: 'parallel'|'perpendicular', short: string, name: string}>} */
const KINDS = [
  { kind: 'parallel', short: 'side.parallel', name: 'side.parallelTitle' },
  { kind: 'perpendicular', short: 'side.perpendicular', name: 'side.perpendicularTitle' },
]

const sideText = (t, s) =>
  t('side.name', { n: s.index + 1, m: Math.round(s.m), deg: azimuthText(s.deg) })

/**
 * @param {{sideAlign: Side, disabled?: boolean, full?: boolean, testId: string,
 *   onDone?: () => void}} props `onDone`: depois de escolher
 */
function AlignButtons({ sideAlign, disabled = false, full = false, testId, onDone }) {
  const t = useT()
  return (
    <Segmented
      label={t('side.actions')}
      testId={testId}
      options={KINDS.map(({ kind, short, name }) => ({
        value: kind,
        // na secção, estreita, o nome curto; o nome inteiro fica no botão e na dica
        label: t(full ? name : short),
        title: t(name),
        ariaLabel: t(name),
        disabled,
        pressed: sideAlign.isAligned(kind),
        onClick: () => {
          sideAlign.alignLines(kind)
          onDone?.()
        },
      }))}
    />
  )
}

/** No cartão dos parâmetros de voo. @param {{sideAlign: Side}} props */
export function SideAlignField({ sideAlign }) {
  const t = useT()
  const { sides, side, pickSide } = sideAlign
  if (sides.length < 3) return null
  return (
    <div className="flex flex-col gap-2" data-testid="side-align">
      <Help about={t('side.title')} text={t('side.help')}>
        <GroupLabel>{t('side.title')}</GroupLabel>
      </Help>
      <SelectBox
        aria-label={t('side.choose')}
        data-testid="side-select"
        value={side ? String(side.index) : ''}
        onChange={(e) =>
          pickSide(e.target.value === '' ? null : Number(e.target.value), { listed: true })
        }
      >
        <option value="">{t('side.none')}</option>
        {sides.map((s) => (
          <option key={s.index} value={s.index}>
            {sideText(t, s)}
          </option>
        ))}
      </SelectBox>
      <AlignButtons sideAlign={sideAlign} disabled={!side} testId="side-align-panel" />
    </div>
  )
}

/**
 * No mapa, com um lado escolhido: no sítio da caixa do vértice, que nunca está aberta ao
 * mesmo tempo (escolher um larga o outro).
 * @param {{sideAlign: Side, overlayOpen: boolean, map: any,
 *   columnRef: {current: HTMLElement|null}}} props
 */
export default function SideBar({ sideAlign, overlayOpen, map, columnRef }) {
  const t = useT()
  const { picked, pickSide } = sideAlign
  const open = Boolean(picked) && !overlayOpen
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key !== 'Escape' || !mapOwnsKey(e) || !mapHasKeys(true)) return
      e.preventDefault()
      e.stopPropagation()
      pickSide(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })
  if (!picked) return null
  const { a, b } = picked
  const close = () => {
    pickSide(null)
    focusMap()
  }
  return (
    <MapBar
      map={map}
      columnRef={columnRef}
      point={[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]}
      label={t('side.title')}
      testId="side-bar"
      className="flex flex-wrap items-center gap-x-3 gap-y-2"
      onKeyDown={(e) => {
        // com o foco nos botões dela; com ele no mapa, é o de cima
        if (e.key !== 'Escape') return
        e.preventDefault()
        e.stopPropagation()
        close()
      }}
    >
      <span role="status" className="font-semibold tabular-nums text-[#fbbf24]">
        {sideText(t, picked)}
      </span>
      <div className="min-w-96 max-w-full">
        {/* escolhido o rumo, a barra já não tem o que dizer: ficava sobre o mapa até ao Esc */}
        <AlignButtons sideAlign={sideAlign} full testId="side-align-map" onDone={close} />
      </div>
      <button
        type="button"
        aria-label={t('side.close')}
        title={t('side.close')}
        onClick={close}
        className={`h-8 w-8 flex-none ${ICON_BUTTON}`}
      >
        <IconClose className="h-3.5 w-3.5" />
      </button>
    </MapBar>
  )
}
