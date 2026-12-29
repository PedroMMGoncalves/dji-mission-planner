// Gaveta do cartão 4 do painel da área: as células da divisão (lado máximo, folga, orientação).
import { useT } from '../../i18n.jsx'
import { MAX_SLACK_PCT } from '../../mission/batteryBlocks.js'
import { Drawer, DrawerGroup } from '../Cards.jsx'
import { wrapAngle } from '../../mission/angles.js'
import NumberInput from '../NumberInput.jsx'
import { Button } from '../ui/Button.jsx'
import { Field, fieldInput } from '../ui/Field.jsx'
import { Help } from '../ui/Help.jsx'
import { Switch } from '../ui/Switch.jsx'

/**
 * Orientação das células: por omissão paralelas às faixas (o ângulo que o
 * plano usa, também o "óptimo"); desligado, a orientação manual, com quadrados.
 */
function MosaicOrientation({ split, setSplitParam, tileOrientation }) {
  const t = useT()
  const auto = split.tileOrientationAuto !== false
  const battery = split.mode === 'battery'
  return (
    <div className="flex flex-col gap-2.5">
      <Switch
        label={t(battery ? 'cp.split.blocksAlongLines' : 'cp.split.orientationAuto')}
        description={
          auto
            ? t(battery ? 'cp.split.blocksAlongLinesHint' : 'cp.split.orientationAutoHint', {
                deg: Number.isFinite(tileOrientation) ? Math.round(tileOrientation) : '-',
              })
            : null
        }
        checked={auto}
        testId="tile-orientation-auto"
        onChange={(on) => {
          // ao passar a manual parte-se da orientação que estava a ser usada
          setSplitParam({
            tileOrientationAuto: on,
            ...(!on && Number.isFinite(tileOrientation)
              ? { tileOrientation: Math.round(tileOrientation) }
              : {}),
          })
        }}
      />
      {!auto && (
        <Field label={t('cp.split.meshOrientation')} unit="°" className="w-40">
          <NumberInput
            className={fieldInput}
            value={split.tileOrientation}
            min={0}
            max={180}
            wrap={(v) => wrapAngle(v, 180)}
            onChange={(v) => setSplitParam('tileOrientation', v)}
          />
        </Field>
      )}
    </div>
  )
}

/**
 * Gaveta do cartão 4: as células da divisão, nos modos em que as há.
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   d: any,
 *   gridActive: any,
 *   split: any,
 *   tilesTotal: any,
 *   blocks: any,
 *   maxSideM: any,
 *   setSplitParam: (...args: any[]) => any,
 *   batteryRects: any,
 *   tileOrientation: any,
 *   onTilesUndo: (...args: any[]) => any,
 *   onTilesRedo: (() => void)|null,
 *   onTilesRestoreAll: (...args: any[]) => any,
 *   hasBase: any,
 * }} props
 */
export default function SplitDrawer({
  t,
  d,
  gridActive,
  split,
  tilesTotal,
  blocks,
  maxSideM,
  setSplitParam,
  batteryRects,
  tileOrientation,
  onTilesUndo,
  onTilesRedo,
  onTilesRestoreAll,
  hasBase,
}) {
  // (o voo só com a figura de calibração não é de nenhuma célula)
  const cellsOn = (blocks ?? []).filter((b) => !b.calibrationOnly).length
  return (
    <Drawer id="divisao" n={4} title={t('cards.split')} {...d.drawer('divisao')}>
      {!gridActive && (split.mode === 'tiles' || split.mode === 'battery') && (
        <DrawerGroup
          title={t('cards.cells')}
          summary={
            tilesTotal != null
              ? `${t(split.mode === 'tiles' ? 'cp.split.cellsGenerated' : 'cp.split.cells', {
                  n: tilesTotal,
                })}${t('cp.split.cellsActive', { n: cellsOn })}`
              : null
          }
        >
          {split.mode === 'battery' && (
            <Field label={t('cp.split.maxSide')} unit="m" className="w-40">
              <NumberInput
                className={fieldInput}
                value={maxSideM ?? split.maxSide}
                min={100}
                max={5000}
                step={50}
                onChange={(v) => {
                  // escrito à mão, deixa de seguir o VLOS da aeronave
                  setSplitParam({ maxSideAuto: false, maxSide: v })
                }}
              />
            </Field>
          )}
          {split.mode === 'battery' && batteryRects && (
            <div className="flex items-end gap-2">
              <Field label={t('cp.split.slackPct')} unit="%" className="w-40">
                <NumberInput
                  className={fieldInput}
                  testId="slack-pct"
                  value={split.slackPct ?? 0}
                  min={0}
                  max={MAX_SLACK_PCT}
                  step={1}
                  onChange={(v) => setSplitParam('slackPct', v)}
                />
              </Field>
              <Help about={t('cp.split.slackPct')} text={t('cp.split.slackPctHelp')} />
            </div>
          )}
          <MosaicOrientation
            split={split}
            setSplitParam={setSplitParam}
            tileOrientation={tileOrientation}
          />
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={onTilesUndo} title={t('cp.split.undoTitle')}>
              {t('cp.split.undo')}
            </Button>
            <Button
              onClick={() => onTilesRedo?.()}
              disabled={!onTilesRedo}
              title={t('cp.split.redoTitle')}
            >
              {t('cp.split.redo')}
            </Button>
            <Button className="col-span-2" onClick={onTilesRestoreAll}>
              {t('cp.split.restoreAll')}
            </Button>
          </div>
          <Help
            about={t('cards.cells')}
            text={
              <p>
                {split.mode === 'tiles' ? t('cp.split.tilesHintA') : t('cp.split.batteryHintA')}{' '}
                <strong>{t('cp.split.clickCell')}</strong>{' '}
                {split.mode === 'tiles' ? t('cp.split.tilesHintB') : t('cp.split.batteryHintB')}
              </p>
            }
          >
            <p className="text-xs leading-relaxed text-slate-300">
              {tilesTotal != null && (
                <>
                  <span className="text-sky-300">
                    {t(split.mode === 'tiles' ? 'cp.split.cellsGenerated' : 'cp.split.cells', {
                      n: tilesTotal,
                    })}
                  </span>
                  {t('cp.split.cellsActive', { n: cellsOn })}.
                </>
              )}
              {split.mode === 'battery' && !hasBase && ` ${t('cp.split.markBaseHint')}`}
            </p>
          </Help>
        </DrawerGroup>
      )}
    </Drawer>
  )
}
