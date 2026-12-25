// Cartão 2 do painel da área: área e relevo (importar, zonas de exclusão, desenho e terreno).
import { planErrorText } from '../../mission/planError.js'
import { terrainErrorText as terrainErrText } from '../../utils/appError.js'
import { ImportButton, ImportFeedback } from '../GeometryImport.jsx'
import { IconChart, IconCheck, IconMountain, IconTrash } from '../Icons.jsx'
import NumberInput from '../NumberInput.jsx'
import { Button, buttonClass } from '../ui/Button.jsx'
import { Field, fieldInput } from '../ui/Field.jsx'
import { Help } from '../ui/Help.jsx'
import { Notice } from '../ui/Notice.jsx'
import { Section } from '../ui/Section.jsx'
import { Segmented } from '../ui/Segmented.jsx'
import { BOX, SMALL } from '../ui/boxes.js'
import { GroupLabel } from './shared.jsx'

/**
 * Cartão 2 do painel: a área (importar, limpar, zonas, desenho, rectângulo) e o relevo.
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   areaSummary: any,
 *   areaStatus: any,
 *   sec: Function,
 *   more: (...args: any[]) => any,
 *   hasRing: boolean,
 *   mode: string,
 *   gridActive: any,
 *   split: any,
 *   onImportFile: (...args: any[]) => any,
 *   onClear: (...args: any[]) => any,
 *   importState: any,
 *   importError: any,
 *   onImportCrs: (...args: any[]) => any,
 *   onImportCancel: (...args: any[]) => any,
 *   importWarning: any,
 *   importParts: any,
 *   onImportUseAll: (...args: any[]) => any,
 *   holes: any,
 *   noFly: any,
 *   setSplitParam: (...args: any[]) => any,
 *   draftCount: number,
 *   onUndoVertex: (...args: any[]) => any,
 *   onFinishDraw: (...args: any[]) => any,
 *   squareMinutes: any,
 *   anchor: any,
 *   setAnchorParam: (...args: any[]) => any,
 *   validation: any,
 *   planError: any,
 *   planErrorCells: any,
 *   terrainReady: any,
 *   terrainButtons: any,
 *   demFileRef: any,
 *   onImportDem: (...args: any[]) => any,
 *   terrain: any,
 *   demSurface: any,
 *   onDemSurface: any,
 *   onShowProfile: (...args: any[]) => any,
 *   terrainCovers: any,
 *   rememberedDem: any,
 *   slopeHint: any,
 * }} props
 */
export default function AreaCard({
  t,
  areaSummary,
  areaStatus,
  sec,
  more,
  hasRing,
  mode,
  gridActive,
  split,
  onImportFile,
  onClear,
  importState,
  importError,
  onImportCrs,
  onImportCancel,
  importWarning,
  importParts,
  onImportUseAll,
  holes,
  noFly,
  setSplitParam,
  draftCount,
  onUndoVertex,
  onFinishDraw,
  squareMinutes,
  anchor,
  setAnchorParam,
  validation,
  planError,
  planErrorCells,
  terrainReady,
  terrainButtons,
  demFileRef,
  onImportDem,
  terrain,
  demSurface,
  onDemSurface,
  onShowProfile,
  terrainCovers,
  rememberedDem,
  slopeHint,
}) {
  return (
    <Section
      n={2}
      title={t('cards.area')}
      summary={areaSummary}
      summaryOpen
      status={areaStatus}
      testId="card-area"
      {...sec('area')}
      more={more('area', t('cards.moreArea'))}
    >
      {/* as formas (polígono, rectângulo, quadrado) estão na barra
          sobre o mapa, com a base e os pontos de inspecção */}
      <Help
        about={t('cards.areaHow')}
        text={
          <>
            <p>{t('cp.area.drawOnMap')}</p>
            {hasRing && mode !== 'draw' && !gridActive && split.mode !== 'tiles' && (
              <p>
                {t('cp.area.editHintA')} <strong>{t('cp.area.editHintInsert')}</strong>{' '}
                {t('cp.area.editHintB')} <strong>{t('cp.area.editHintRemove')}</strong>.
              </p>
            )}
          </>
        }
      >
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <ImportButton
            label={t('cp.area.import')}
            title={t('cp.area.importTitle')}
            onFile={onImportFile}
          />
          {hasRing && (
            <Button variant="danger" onClick={onClear} icon={<IconTrash />} size="field">
              {t('cp.area.clear')}
            </Button>
          )}
        </div>
      </Help>

      <ImportFeedback
        pending={importState}
        error={importError}
        onCrs={onImportCrs}
        onCancel={onImportCancel}
      />
      {importWarning && (
        <Notice>
          <p>{importWarning}</p>
          {importParts && onImportUseAll && (
            <button
              type="button"
              onClick={onImportUseAll}
              className={`${buttonClass('secondary', 'sm')} mt-2`}
            >
              {t('cp.area.importUseAll')}
            </button>
          )}
        </Notice>
      )}
      {holes?.length > 0 && (
        <div className="flex flex-col gap-2" data-testid="exclusion-zones">
          <Help about={t('cp.zones.title')} text={t('cp.zones.help')}>
            <GroupLabel>{t('cp.zones.title')}</GroupLabel>
          </Help>
          <p className={SMALL}>{t('cp.zones.hint')}</p>
          {holes.map((_, i) => {
            const on = noFly?.indices?.includes(i) ?? false
            return (
              <Segmented
                key={i}
                caption
                label={t('cp.zones.zone', { n: i + 1 })}
                testId={`zone-kind-${i + 1}`}
                value={on ? 'nofly' : 'survey'}
                onChange={(v) => {
                  const cur = (split.noFlyZones ?? []).filter((k) => k !== i)
                  setSplitParam('noFlyZones', v === 'nofly' ? [...cur, i].sort() : cur)
                }}
                options={[
                  { value: 'survey', label: t('cp.zones.survey') },
                  { value: 'nofly', label: t('cp.zones.nofly') },
                ]}
              />
            )
          })}
          {noFly && (
            <>
              <Field
                label={t('cp.zones.margin')}
                unit="m"
                help={t('cp.zones.noflyHelp')}
                className="w-full [&_label]:w-40"
              >
                <NumberInput
                  className={fieldInput}
                  value={noFly.marginM}
                  min={1}
                  max={500}
                  step={5}
                  onChange={(v) => setSplitParam('noFlyMarginM', v)}
                />
              </Field>
              <p className={SMALL}>{t('cp.zones.noflyHint')}</p>
            </>
          )}
        </div>
      )}
      {mode === 'draw' && (
        <div className={`flex flex-col gap-2 ${SMALL} ${BOX.plain}`}>
          <p>
            {t('cp.area.drawHintA', { n: draftCount })}{' '}
            <strong className="text-slate-100">Backspace</strong> /{' '}
            <strong className="text-slate-100">Ctrl+Z</strong> {t('cp.area.drawHintB')}{' '}
            <strong className="text-slate-100">{t('cp.area.drawHintFirst')}</strong>,{' '}
            <strong className="text-slate-100">{t('cp.area.drawHintDblClick')}</strong>{' '}
            {t('cp.area.drawHintC')}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={onUndoVertex} disabled={draftCount === 0}>
              {t('cp.area.undoVertex')}
            </Button>
            <Button
              variant="primary"
              onClick={onFinishDraw}
              disabled={draftCount < 3}
              icon={<IconCheck />}
            >
              {t('cp.area.finish')}
            </Button>
          </div>
        </div>
      )}

      {mode === 'anchor' && (
        <div className={`flex flex-col gap-3 ${SMALL} ${BOX.plain}`}>
          <p>{t('cp.area.anchorHint')}</p>
          <div className="flex flex-col gap-1.5">
            <GroupLabel>{t('cp.area.quickSizes')}</GroupLabel>
            <Segmented
              label={t('cp.area.quickSizes')}
              options={[250, 500, 750, 1000].map((s) => ({
                value: s,
                label: `${s}²`,
                title:
                  s === 250
                    ? t('cp.area.sizeTitleBattery', {
                        s,
                        min: squareMinutes ? Math.round(squareMinutes(s)) : '—',
                      })
                    : t('cp.area.sizeTitle', { s }),
                pressed: anchor.length === s && anchor.width === s,
                onClick: () => {
                  setAnchorParam('length', s)
                  if (anchor.shape !== 'square') setAnchorParam('width', s)
                },
              }))}
            />
          </div>
          <div className="grid grid-cols-2 items-end gap-3">
            {anchor.shape === 'square' ? (
              <Field label={t('cp.area.side')} unit="m">
                <NumberInput
                  className={fieldInput}
                  value={anchor.length}
                  min={10}
                  onChange={(v) => setAnchorParam('length', v)}
                />
              </Field>
            ) : (
              <>
                <Field label={t('cp.area.length')} unit="m">
                  <NumberInput
                    className={fieldInput}
                    value={anchor.length}
                    min={10}
                    onChange={(v) => setAnchorParam('length', v)}
                  />
                </Field>
                <Field label={t('cp.area.width')} unit="m">
                  <NumberInput
                    className={fieldInput}
                    value={anchor.width}
                    min={10}
                    onChange={(v) => setAnchorParam('width', v)}
                  />
                </Field>
              </>
            )}
            <Field label={t('cp.area.orientation')} unit="°">
              <NumberInput
                className={fieldInput}
                value={anchor.orientation}
                min={0}
                max={360}
                onChange={(v) => setAnchorParam('orientation', v)}
              />
            </Field>
          </div>
        </div>
      )}

      {hasRing && !validation.valid && (
        <Notice tone="error">
          <strong className="font-semibold">{t('cp.area.invalidTitle')}</strong>{' '}
          {t('cp.area.invalidBody')}
        </Notice>
      )}

      {planError && (
        <Notice tone="error">
          {planErrorText('area', { error: planError, cells: planErrorCells }, t)}
        </Notice>
      )}

      {!terrainReady && terrainButtons}
      <input
        ref={demFileRef}
        type="file"
        accept=".tif,.tiff"
        className="hidden"
        onChange={(e) => {
          onImportDem(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {terrain.status === 'ready' && terrain.data?.source === 'file' && (
        <div className="flex flex-col gap-2.5 rounded-[9px] border border-[#1F5C47] bg-[#0D2A21] p-3">
          <div className="flex items-start gap-2.5">
            <IconMountain className="mt-px h-[18px] w-[18px] flex-none text-emerald-400" />
            <div className="min-w-0">
              <p className="wrap-break-word text-[13.5px] font-semibold text-[#D1FAE5]">
                {t(demSurface === 'dsm' ? 'cp.terrain.localDsm' : 'cp.terrain.localDem')}{' '}
                {terrain.data.label}
              </p>
              <p className="mt-0.5 text-xs text-[#9DD9C0]">
                {t('cp.terrain.demGrid', {
                  crs: terrain.data.crsCode,
                  res: terrain.data.resolutionM?.toFixed(1),
                })}
              </p>
            </div>
          </div>
          {onDemSurface && (
            <Segmented
              tone="emerald"
              label={t('cp.terrain.surface')}
              title={t('cp.terrain.surfaceHint')}
              value={demSurface}
              onChange={onDemSurface}
              options={[
                { value: 'dtm', label: t('cp.terrain.surfaceDtm'), testId: 'dem-surface-dtm' },
                { value: 'dsm', label: t('cp.terrain.surfaceDsm'), testId: 'dem-surface-dsm' },
              ]}
            />
          )}
        </div>
      )}
      <Button
        onClick={onShowProfile}
        disabled={!(terrain.status === 'ready' && terrainCovers)}
        icon={<IconChart />}
        size="field"
      >
        {t('cp.terrain.profile')}
      </Button>

      {rememberedDem && (
        <p data-testid="dem-remembered" className={`${SMALL} ${BOX.plain}`}>
          {t(
            rememberedDem.surface === 'dsm'
              ? 'cp.terrain.rememberedDsm'
              : 'cp.terrain.rememberedDtm',
            { file: rememberedDem.label },
          )}
        </p>
      )}
      {terrain.status === 'error' && (
        <Notice tone="error">{terrainErrText(terrain.error, t)}</Notice>
      )}
      {terrain.status === 'ready' && !terrainCovers && (
        <Notice tone="error">{t('cp.terrain.outOfCoverage')}</Notice>
      )}
      <p className="text-xs leading-relaxed text-slate-400">
        {terrain.data?.source === 'file'
          ? t('cp.terrain.sourceHintFile', {
              label: terrain.data.label,
              res: terrain.data.resolutionM?.toFixed(1),
            })
          : t('cp.terrain.sourceHint')}
      </p>
      {terrain.status === 'ready' && terrain.data?.verticalDatum?.kind === 'ellipsoidal' && (
        <Notice>{t('cp.terrain.datumEllipWarn')}</Notice>
      )}
      {slopeHint && (
        <p className="text-xs leading-relaxed text-sky-300">
          {t('cards.slopeAvailable', { slope: Math.round(slopeHint.slopeDeg) })}
        </p>
      )}
    </Section>
  )
}
