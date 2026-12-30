// Gaveta do cartão 6 do painel da área: os GCP e os pontos de inspecção.
import { tCount } from '../../i18n/format.js'
import { clampGimbalPitch, pitchFieldRange } from '../../mission/gimbal.js'
import { Drawer, DrawerGroup } from '../Cards.jsx'
import { IconChevronDown, IconClose, IconDownload, IconTarget } from '../Icons.jsx'
import NumberInput from '../NumberInput.jsx'
import { Button, buttonClass, buttonWrap } from '../ui/Button.jsx'
import { Field, fieldBox, fieldInput } from '../ui/Field.jsx'
import { Help } from '../ui/Help.jsx'
import { Notice } from '../ui/Notice.jsx'
import { Switch } from '../ui/Switch.jsx'
import { signedText } from '../ModePanel.jsx'

/**
 * Gaveta do cartão 6: o planeamento dos GCP e a lista dos pontos de inspecção.
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   d: any,
 *   gcpShown: any,
 *   gcpConfig: any,
 *   gcpCount: any,
 *   hasRing: boolean,
 *   setGcpConfig: (...args: any[]) => any,
 *   gcpAutoCount: any,
 *   gcpInfo: any,
 *   onExportGcps: (...args: any[]) => any,
 *   inspectPoints: any,
 *   gimbalRange?: {min: number, max: number}|null,
 *   onStartInspect: (...args: any[]) => any,
 *   mode: string,
 *   dragIndexRef: any,
 *   onInspectReorder: (...args: any[]) => any,
 *   onInspectUpdate: (...args: any[]) => any,
 *   onInspectMove: (...args: any[]) => any,
 *   onInspectRemove: (...args: any[]) => any,
 *   onInspectSuggestOrder: (...args: any[]) => any,
 *   onExportInspection: (...args: any[]) => any,
 *   inspectTerrainOk: any,
 *   inspectCrossesZone: any,
 *   inspectVlos: ReturnType<typeof import('../../mission/inspectSight.js').inspectSight>,
 *   inspectIssues: import('../../mission/inspectRelief.js').InspectIssue[],
 *   onOpenPlace: (name: 'bases'|'safety') => void,
 *   pointCloud: boolean,
 * }} props
 */
export default function ExtrasDrawer({
  t,
  d,
  gcpShown,
  gcpConfig,
  gcpCount,
  hasRing,
  setGcpConfig,
  gcpAutoCount,
  gcpInfo,
  onExportGcps,
  inspectPoints,
  onStartInspect,
  mode,
  dragIndexRef,
  onInspectReorder,
  onInspectUpdate,
  onInspectMove,
  onInspectRemove,
  onInspectSuggestOrder,
  onExportInspection,
  inspectTerrainOk,
  inspectCrossesZone,
  inspectVlos,
  inspectIssues,
  onOpenPlace,
  pointCloud,
  gimbalRange = null,
}) {
  const pitchRange = pitchFieldRange(gimbalRange)
  const inspectBlocked = inspectIssues.some((i) => i.level === 'block')
  /** O botão de um aviso dos pontos, para o cartão onde se resolve. */
  const openButton = (place) => (
    <button
      type="button"
      onClick={() => onOpenPlace(place)}
      className={`${buttonClass('secondary', 'lg')} ${buttonWrap} mt-2 min-h-11! text-left`}
    >
      {t('preflight.act.open', { place: t(place === 'safety' ? 'safety.title' : 'cards.bases') })}
    </button>
  )
  return (
    <Drawer id="extras" n={6} title={t('cards.extras')} {...d.drawer('extras')}>
      {gcpShown && (
        <DrawerGroup
          title={t('cards.extras.gcp')}
          part="gcp"
          summary={gcpConfig.enabled ? `${gcpCount} GCP` : t('cards.extras.gcpOff')}
        >
          <Switch
            label={t('cp.gcp.plan')}
            help={t('cp.gcp.hint')}
            checked={gcpConfig.enabled}
            disabled={!hasRing}
            onChange={(on) => setGcpConfig({ ...gcpConfig, enabled: on })}
          />
          {gcpConfig.enabled && (
            <>
              <div className="flex items-end gap-2">
                <Field label={t('cp.gcp.count')} className="w-40">
                  <NumberInput
                    className={fieldInput}
                    value={gcpConfig.count ?? gcpAutoCount}
                    min={1}
                    max={25}
                    onChange={(v) => setGcpConfig({ ...gcpConfig, count: Math.round(v) })}
                  />
                </Field>
                <button
                  type="button"
                  aria-pressed={gcpConfig.count == null}
                  onClick={() => setGcpConfig({ ...gcpConfig, count: null })}
                  title={t('cp.gcp.autoTitle', { n: gcpAutoCount })}
                  className={`${buttonClass('secondary', 'field')} ${
                    gcpConfig.count == null ? 'border-sky-400/40! bg-sky-400/15 text-sky-300' : ''
                  }`}
                >
                  {t('cp.gcp.auto')}
                </button>
              </div>
              {Object.keys(gcpConfig.manual ?? {}).length > 0 && (
                <p
                  className="flex items-center gap-2 text-xs text-slate-400"
                  data-testid="gcp-manual"
                >
                  <span className="flex-1">
                    {tCount(t, 'cp.gcp.manual', Object.keys(gcpConfig.manual).length, {
                      n: Object.keys(gcpConfig.manual).length,
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={() => setGcpConfig({ ...gcpConfig, manual: {} })}
                    className={buttonClass('secondary', 'sm')}
                  >
                    {t('cp.gcp.reset')}
                  </button>
                </p>
              )}
              {gcpInfo && (
                <p className="text-xs leading-relaxed text-slate-300">
                  {t('cp.gcp.info', {
                    count: gcpInfo.count,
                    ha: gcpInfo.haPerGcp?.toFixed(1),
                    spacing: Number.isFinite(gcpInfo.minSpacingM)
                      ? `${Math.round(gcpInfo.minSpacingM)} m`
                      : '—',
                  })}
                </p>
              )}
              <Button
                onClick={onExportGcps}
                icon={<IconDownload />}
                size="field"
                className="w-full"
              >
                {t('cp.gcp.export')}
              </Button>
            </>
          )}
        </DrawerGroup>
      )}
      <DrawerGroup
        title={t('cards.extras.inspect')}
        part="inspect"
        summary={tCount(t, 'cards.sum.points', inspectPoints?.length ?? 0, {
          n: inspectPoints?.length ?? 0,
        })}
      >
        <button
          type="button"
          onClick={onStartInspect}
          title={t('cp.inspect.markTitle')}
          aria-pressed={mode === 'inspect'}
          className={`${buttonClass('secondary', 'field')} w-full ${
            mode === 'inspect' ? 'border-orange-400/40! bg-orange-400/15 text-orange-200' : ''
          }`}
        >
          <IconTarget className="h-4 w-4" /> {t('cp.inspect.mark')}
        </button>
        {mode === 'inspect' && (
          <p className="text-xs leading-relaxed text-slate-400">{t('cp.inspect.markHint')}</p>
        )}

        {inspectPoints?.length > 0 && (
          <div className="flex flex-col gap-2">
            {inspectPoints.map((p, i) => (
              <div
                key={p.id}
                className="cursor-grab rounded-lg border border-slate-800 bg-sunken p-2.5 active:cursor-grabbing"
                draggable
                onDragStart={(e) => {
                  // não iniciar o arrasto a partir dos campos de edição
                  const tag = /** @type {HTMLElement} */ (e.target)?.tagName
                  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
                    e.preventDefault()
                    return
                  }
                  dragIndexRef.current = i
                  e.dataTransfer.effectAllowed = 'move'
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  if (dragIndexRef.current != null) onInspectReorder(dragIndexRef.current, i)
                  dragIndexRef.current = null
                }}
              >
                <div className="flex items-center gap-1.5">
                  <span className="flex w-6 shrink-0 items-center gap-0.5 text-xs font-bold tabular-nums text-orange-300">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 8 14"
                      className="h-3.5 w-2 fill-current text-slate-500"
                    >
                      <circle cx="2" cy="2" r="1.2" />
                      <circle cx="6" cy="2" r="1.2" />
                      <circle cx="2" cy="7" r="1.2" />
                      <circle cx="6" cy="7" r="1.2" />
                      <circle cx="2" cy="12" r="1.2" />
                      <circle cx="6" cy="12" r="1.2" />
                    </svg>
                    {i + 1}
                  </span>
                  <span className={`${fieldBox} h-8! min-w-0 flex-1 rounded-md px-2!`}>
                    <input
                      type="text"
                      className={fieldInput}
                      value={p.label}
                      aria-label={t('cards.inspectName', { n: i + 1 })}
                      onChange={(e) => onInspectUpdate(p.id, { label: e.target.value })}
                    />
                  </span>
                  <button
                    type="button"
                    aria-label={t('cp.inspect.moveUp', { n: i + 1 })}
                    onClick={() => onInspectMove(p.id, -1)}
                    disabled={i === 0}
                    className={`${buttonClass('ghost', 'sm')} h-8! w-8! px-0!`}
                  >
                    <IconChevronDown className="h-4 w-4 rotate-180" />
                  </button>
                  <button
                    type="button"
                    aria-label={t('cp.inspect.moveDown', { n: i + 1 })}
                    onClick={() => onInspectMove(p.id, 1)}
                    disabled={i === inspectPoints.length - 1}
                    className={`${buttonClass('ghost', 'sm')} h-8! w-8! px-0!`}
                  >
                    <IconChevronDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={t('cp.inspect.remove', { n: i + 1 })}
                    onClick={() => onInspectRemove(p.id)}
                    className={`${buttonClass('danger', 'sm')} h-8! w-8! px-0!`}
                  >
                    <IconClose className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1.5 text-xs text-slate-400">
                  {[
                    {
                      k: 'height',
                      label: t('cp.inspect.height'),
                      title: t('cp.inspect.heightTitle'),
                      value: p.heightM,
                      min: 2,
                      set: (v) => ({ heightM: Number(v) }),
                    },
                    {
                      k: 'heading',
                      label: t('cp.inspect.heading'),
                      title: t('cp.inspect.headingTitle'),
                      value: p.heading ?? '',
                      min: 0,
                      max: 359,
                      set: (v) => ({
                        heading: v === '' ? null : Math.max(0, Math.min(359, Number(v))),
                      }),
                    },
                    {
                      k: 'pitch',
                      label: t('cp.inspect.pitch'),
                      title: t('cp.inspect.pitchTitle'),
                      value: p.gimbalPitch ?? '',
                      min: pitchRange.min,
                      max: pitchRange.max,
                      set: (v) => ({
                        gimbalPitch: v === '' ? null : clampGimbalPitch(Number(v), pitchRange),
                      }),
                    },
                  ].map((f) => (
                    <label key={f.k} className="flex min-w-0 items-center gap-1" title={f.title}>
                      {f.label}
                      <input
                        type="number"
                        className="w-full min-w-0 rounded-md border border-slate-700 bg-field px-1 py-0.5 text-right text-xs tabular-nums text-slate-100 focus:border-sky-400 focus:outline-hidden"
                        value={f.value}
                        placeholder={f.k === 'height' ? undefined : '—'}
                        min={f.min}
                        max={f.max}
                        onChange={(e) => onInspectUpdate(p.id, f.set(e.target.value))}
                      />
                    </label>
                  ))}
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-slate-400">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={p.photo !== false}
                      onChange={(e) => onInspectUpdate(p.id, { photo: e.target.checked })}
                      className="h-4 w-4 accent-sky-400"
                    />
                    {t('cp.inspect.photo')}
                  </label>
                  <label className="flex items-center gap-1" title={t('cp.inspect.hoverTitle')}>
                    {t('cp.inspect.hover')}
                    <input
                      type="number"
                      className="w-14 rounded-md border border-slate-700 bg-field px-1 py-0.5 text-right text-xs tabular-nums text-slate-100 focus:border-sky-400 focus:outline-hidden"
                      value={p.hoverS ?? ''}
                      placeholder="0"
                      min={0}
                      max={60}
                      step={0.5}
                      onChange={(e) =>
                        onInspectUpdate(p.id, {
                          hoverS:
                            e.target.value === ''
                              ? null
                              : Math.max(0, Math.min(60, Number(e.target.value))),
                        })
                      }
                    />
                    s
                  </label>
                </div>
              </div>
            ))}

            <p className="text-xs leading-normal text-slate-400">
              {t('mp.gimbalRange', {
                min: signedText(pitchRange.min),
                max: signedText(pitchRange.max),
              })}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button
                onClick={onInspectSuggestOrder}
                disabled={inspectPoints.length < 3}
                title={t('cp.inspect.suggestTitle')}
              >
                {t('cp.inspect.suggest')}
              </Button>
              <Button
                variant="primary"
                onClick={onExportInspection}
                disabled={
                  pointCloud ||
                  !inspectTerrainOk ||
                  inspectCrossesZone ||
                  inspectBlocked ||
                  inspectPoints.length < 2
                }
                icon={<IconDownload />}
              >
                {t('cp.inspect.export')}
              </Button>
            </div>
            {pointCloud && (
              <p data-testid="inspect-no-cloud" className="text-xs leading-relaxed text-amber-300">
                {t('cp.inspect.noCloud')}
              </p>
            )}
            {!inspectTerrainOk && (
              <p className="text-xs leading-relaxed text-amber-300">{t('cp.inspect.noTerrain')}</p>
            )}
            {inspectCrossesZone && (
              <p className="text-xs leading-relaxed text-amber-300">
                {t('cp.inspect.crossesZone')}
              </p>
            )}
            {inspectIssues.map((i) => (
              <Notice
                key={i.key}
                tone={i.level === 'block' ? 'error' : 'warn'}
                testId={`inspect-${i.level}`}
              >
                <p>{t(i.key, i.params)}</p>
                {i.place && openButton(i.place)}
              </Notice>
            ))}
            {inspectVlos && (
              <Notice testId="inspect-vlos">
                <p>{t(inspectVlos.key, inspectVlos.params)}</p>
                {inspectVlos.base && openButton('bases')}
              </Notice>
            )}
            <Help about={t('cards.extras.inspect')} text={t('cp.inspect.help')}>
              <p className="text-xs leading-relaxed text-slate-300">{t('cp.inspect.hint')}</p>
            </Help>
          </div>
        )}
      </DrawerGroup>
    </Drawer>
  )
}
