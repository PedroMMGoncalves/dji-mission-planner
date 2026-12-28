// Gaveta do cartão 2 do painel da área: a quadrícula do rectângulo, o declive e a fonte do relevo.
import { verticalDatumLabel } from '../../utils/verticalDatum.js'
import { Drawer, DrawerGroup } from '../Cards.jsx'
import NumberInput from '../NumberInput.jsx'
import { Button } from '../ui/Button.jsx'
import { Field, fieldInput } from '../ui/Field.jsx'
import { Help } from '../ui/Help.jsx'
import { BOX, SMALL } from '../ui/boxes.js'

/**
 * Gaveta do cartão 2: a quadrícula de blocos do rectângulo, o declive e a fonte do relevo.
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   d: any,
 *   mode: string,
 *   anchor: any,
 *   setAnchorParam: (...args: any[]) => any,
 *   slopeHint: any,
 *   onApplySlopeAngle: (...args: any[]) => any,
 *   terrain: any,
 *   terrainSummary: any,
 *   terrainReady: any,
 *   terrainButtons: any,
 * }} props
 */
export default function AreaDrawer({
  t,
  d,
  mode,
  anchor,
  setAnchorParam,
  slopeHint,
  onApplySlopeAngle,
  terrain,
  terrainSummary,
  terrainReady,
  terrainButtons,
}) {
  return (
    <Drawer id="area" n={2} title={t('cards.area')} {...d.drawer('area')}>
      {(mode === 'anchor' || (anchor.center && mode !== 'draw' && mode !== 'rect')) && (
        <DrawerGroup
          title={t('cards.anchorShape')}
          summary={`${t('cp.area.blockGrid')} · ${anchor.cols} × ${anchor.rows}`}
        >
          <Help about={t('cp.area.blockGrid')} text={t('cp.area.gridHint')} align="end">
            <div className="grid grid-cols-2 items-end gap-3">
              <Field label={t('cp.area.cols')}>
                <NumberInput
                  className={fieldInput}
                  value={anchor.cols}
                  min={1}
                  max={12}
                  onChange={(v) => setAnchorParam('cols', v)}
                />
              </Field>
              <Field label={t('cp.area.rows')}>
                <NumberInput
                  className={fieldInput}
                  value={anchor.rows}
                  min={1}
                  max={12}
                  onChange={(v) => setAnchorParam('rows', v)}
                />
              </Field>
            </div>
          </Help>
        </DrawerGroup>
      )}
      {slopeHint && (
        <DrawerGroup
          title={t('cards.slope')}
          summary={`${Math.round(slopeHint.slopeDeg)}° · ${t('cp.terrain.slopeApplyLines', {
            lines: Math.round(slopeHint.contourAzimuthDeg),
          })}`}
        >
          <p className={`${SMALL} ${BOX.info}`}>
            {t('cp.terrain.slopeHint', {
              slope: Math.round(slopeHint.slopeDeg),
              az: Math.round(slopeHint.downhillAzimuthDeg),
              lines: Math.round(slopeHint.contourAzimuthDeg),
            })}
          </p>
          <Button onClick={onApplySlopeAngle}>
            {t('cp.terrain.slopeApplyLines', {
              lines: Math.round(slopeHint.contourAzimuthDeg),
            })}
          </Button>
        </DrawerGroup>
      )}
      <DrawerGroup
        title={t('cards.terrainSource')}
        summary={
          terrain.status === 'ready' && terrain.data?.verticalDatum
            ? t('cards.sum.datum', {
                datum: verticalDatumLabel(terrain.data.verticalDatum, t),
              })
            : terrainSummary
        }
      >
        <Help about={t('cards.terrainSource')} text={t('cp.terrain.auto')}>
          <p className="text-xs text-slate-400">
            {terrainReady ? t('cards.terrainReload') : terrainSummary}
          </p>
        </Help>
        {terrainReady && terrainButtons}
        {terrain.status === 'ready' &&
          terrain.data?.cacheEnabled &&
          terrain.data.cachedCount > 0 && (
            <p className="text-xs text-slate-400">
              {t('cp.terrain.cacheHint', {
                hits: terrain.data.cachedCount,
                total: terrain.data.tileCount,
              })}
            </p>
          )}
        {terrain.status === 'ready' && terrain.data?.verticalDatum && (
          <Help about={t('cp.terrain.datumTitle')} text={t('cp.terrain.datumHelp')}>
            <p className="text-xs leading-relaxed text-slate-300" data-testid="terrain-datum">
              {t('cp.terrain.datum', {
                datum: verticalDatumLabel(terrain.data.verticalDatum, t),
              })}
            </p>
          </Help>
        )}
      </DrawerGroup>
    </Drawer>
  )
}
