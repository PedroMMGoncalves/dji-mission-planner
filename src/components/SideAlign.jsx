/**
 * Alinhar as linhas de voo com um lado da área (#274): na secção «Orientação das
 * faixas» escolhe-se o lado numa lista (também sem rato), e no mapa um clique num
 * lado abre os mesmos botões numa barra, em baixo ao centro.
 */
import { useEffect } from 'react'
import { useT } from '../i18n.jsx'
import { mapHasKeys } from '../hooks/useVertexKeys.js'
import { azimuthText } from '../mission/drawMeasure.js'
import { IconClose } from './Icons.jsx'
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

/** @param {{sideAlign: Side, disabled?: boolean, full?: boolean, testId: string}} props */
function AlignButtons({ sideAlign, disabled = false, full = false, testId }) {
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
        onClick: () => sideAlign.alignLines(kind),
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
        onChange={(e) => pickSide(e.target.value === '' ? null : Number(e.target.value))}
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

/** No mapa, com um lado escolhido. @param {{sideAlign: Side, overlayOpen: boolean}} props */
export default function SideBar({ sideAlign, overlayOpen }) {
  const t = useT()
  const { picked, pickSide } = sideAlign
  const open = Boolean(picked) && !overlayOpen
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || !mapHasKeys()) return
      e.preventDefault()
      e.stopPropagation()
      pickSide(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })
  if (!picked) return null
  return (
    <div
      role="group"
      aria-label={t('side.title')}
      data-testid="side-bar"
      className="absolute bottom-[68px] left-1/2 z-1000 flex w-max max-w-[calc(100%-32px)] -translate-x-1/2 flex-wrap items-center gap-x-3 gap-y-2 rounded-[10px] border border-slate-700 bg-slate-900/95 px-3 py-2 text-xs text-slate-300 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
    >
      <span role="status" className="font-semibold tabular-nums text-[#fbbf24]">
        {sideText(t, picked)}
      </span>
      <div className="min-w-96 max-w-full">
        <AlignButtons sideAlign={sideAlign} full testId="side-align-map" />
      </div>
      <button
        type="button"
        aria-label={t('side.close')}
        title={t('side.close')}
        onClick={() => pickSide(null)}
        className={`h-8 w-8 flex-none ${ICON_BUTTON}`}
      >
        <IconClose className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
