// Cartão 2 do painel da área: as zonas de exclusão (desenhar, marcar e apagar).
import { useEffect, useRef } from 'react'
import { IconCheck, IconTrash } from '../Icons.jsx'
import NumberInput from '../NumberInput.jsx'
import { Button } from '../ui/Button.jsx'
import { Field, fieldInput } from '../ui/Field.jsx'
import { Help } from '../ui/Help.jsx'
import { Notice } from '../ui/Notice.jsx'
import { Segmented } from '../ui/Segmented.jsx'
import { BOX, SMALL } from '../ui/boxes.js'
import { NO_FLY_LOST_HA } from '../../mission/limits/controlLines.js'
import { ZONE_RADIUS_LIMITS_M, ZONE_WIDTH_LIMITS_M } from '../../mission/limits/zones.js'
import { zoneNames } from '../../mission/outsideZones.js'
import { ZONE_SHAPES } from '../../mission/zones.js'
import { GroupLabel } from './shared.jsx'
import ZoneImport from './ZoneImport.jsx'

/** O desenho de uma zona: a forma, a medida dela e os gestos. */
function ZoneDrawing({ t, zones, draftCount, onUndoVertex }) {
  const { zoneTool, setZoneShape, setZoneSize, startZone, finishZone, finishCircle } = zones
  const { shape, radiusM, widthM } = zoneTool
  return (
    <div className={`flex flex-col gap-2 ${SMALL} ${BOX.plain}`} data-testid="zone-drawing">
      <Segmented
        label={t('cp.zones.shape')}
        testId="zone-shape"
        value={shape}
        onChange={setZoneShape}
        options={ZONE_SHAPES.map((s) => ({ value: s, label: t(`cp.zones.shape.${s}`) }))}
      />
      <p>{t(`cp.zones.how.${shape}`)}</p>
      {shape !== 'circle' && <p>{t('draw.hint')}</p>}
      {shape === 'circle' && (
        <div
          onKeyDown={(e) => {
            // Enter no campo, com o centro marcado, cria o círculo com esse raio
            const el = /** @type {HTMLInputElement} */ (e.target)
            if (e.key !== 'Enter' || draftCount === 0) return
            // não chega à pergunta que isto pode abrir (AskDialog)
            e.preventDefault()
            finishCircle(Number(el.value))
          }}
        >
          <Field label={t('cp.zones.radius')} unit="m">
            <NumberInput
              className={fieldInput}
              value={radiusM}
              min={ZONE_RADIUS_LIMITS_M[0]}
              max={ZONE_RADIUS_LIMITS_M[1]}
              onChange={(v) => setZoneSize({ radiusM: v })}
            />
          </Field>
        </div>
      )}
      {shape === 'strip' && (
        <Field label={t('cp.zones.width')} unit="m">
          <NumberInput
            className={fieldInput}
            value={widthM}
            min={ZONE_WIDTH_LIMITS_M[0]}
            max={ZONE_WIDTH_LIMITS_M[1]}
            onChange={(v) => setZoneSize({ widthM: v })}
          />
        </Field>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={onUndoVertex} disabled={draftCount === 0}>
          {t('cp.area.undoVertex')}
        </Button>
        <Button
          variant="primary"
          onClick={() => finishZone()}
          disabled={!zones.canFinishZone}
          icon={<IconCheck />}
        >
          {t('cp.area.finish')}
        </Button>
      </div>
      <Button variant="ghost" size="sm" onClick={startZone}>
        {t('cp.zones.cancel')}
      </Button>
    </div>
  )
}

/**
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   zones: any,
 *   noFly: any,
 *   setSplitParam: (...args: any[]) => any,
 *   draftCount: number,
 *   onUndoVertex: (...args: any[]) => any,
 * }} props `zones`: o que useZones dá
 */
export default function ZonesBlock({ t, zones, noFly, setSplitParam, draftCount, onUndoVertex }) {
  const rings = zones.zoneRings
  // pela ordem dos números, que as de fora também têm
  const listed = zones.zoneNumbers.map((n, i) => ({ n, i })).sort((a, b) => a.n - b.n)
  const some = rings.length > 0
  // «Zona» na barra do mapa, com o painel rolado para outro sítio: as opções do desenho
  // vêm à vista; o foco fica onde estava, que é no mapa que se desenha
  const block = useRef(/** @type {HTMLDivElement|null} */ (null))
  const { drawingZone } = zones
  useEffect(() => {
    if (!drawingZone) return
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    block.current?.scrollIntoView?.({ block: 'nearest', behavior: still ? 'auto' : 'smooth' })
  }, [drawingZone])
  return (
    <div ref={block} className="flex flex-col gap-2" data-testid="exclusion-zones">
      <Help about={t('cp.zones.title')} text={t('cp.zones.help')}>
        <GroupLabel>{t('cp.zones.title')}</GroupLabel>
      </Help>
      {zones.drawingZone ? (
        <ZoneDrawing t={t} zones={zones} draftCount={draftCount} onUndoVertex={onUndoVertex} />
      ) : (
        <>
          <Button onClick={zones.startZone} title={t('cp.zones.drawTitle')}>
            {t('cp.zones.draw')}
          </Button>
          <ZoneImport t={t} zoneImport={zones.zoneImport} />
        </>
      )}
      {some && <p className={SMALL}>{t('cp.zones.hint')}</p>}
      {listed.map(({ n, i }) => {
        const on = noFly?.indices?.includes(i) ?? false
        const { place = 'inside', awayM = 0 } = zones.zonePlaces?.[i] ?? {}
        const where = {
          inside: '',
          across: ` · ${t('cp.zones.across')}`,
          outside: ` · ${t('cp.zones.outside', { m: Math.round(awayM) })}`,
        }[place]
        return (
          <Segmented
            key={n}
            caption
            label={`${t('cp.zones.zone', { n })}${where}`}
            testId={`zone-kind-${n}`}
            value={on ? 'nofly' : 'survey'}
            onChange={(v) => zones.setZoneNoFly(i, v === 'nofly')}
            options={[
              {
                value: 'survey',
                label: t('cp.zones.survey'),
                // fora da área não há linhas a partir
                disabled: place === 'outside',
                title: place === 'outside' ? t('cp.zones.outsideTitle') : undefined,
              },
              { value: 'nofly', label: t('cp.zones.nofly') },
            ]}
            after={
              <Button
                variant="danger"
                size="icon"
                className="flex-none"
                icon={<IconTrash />}
                aria-label={t('cp.zones.delete', { n })}
                title={t('cp.zones.delete', { n })}
                data-testid={`zone-delete-${n}`}
                onClick={() => zones.deleteZone(i)}
              />
            }
          />
        )
      })}
      {noFly && (
        <>
          {noFly.cutUnknown.length > 0 && (
            <Notice testId="zones-cut">
              {t('cp.zones.cutUnknown', { zones: zoneNames(noFly.cutUnknown) })}
            </Notice>
          )}
          {noFly.lostHa > NO_FLY_LOST_HA && (
            <Notice testId="zones-lost">
              {noFly.goneBy.length > 0
                ? t('cp.zones.gone')
                : t('cp.zones.lost', { ha: noFly.lostHa.toFixed(2) })}
            </Notice>
          )}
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
  )
}
