// Cartão 4 do painel da área: divisão em voos (o modo, a bateria, os blocos e a tabela dos voos).
import { useMemo } from 'react'
import { rangeText, tCount } from '../../i18n/format.js'
import { splitOutOfSight } from '../../mission/cellSight.js'
import { flownRoutes } from '../../mission/reliefTimes.js'
import { MAX_CELLS } from '../../mission/limits/division.js'
import { MIN_FLIGHT_RADIUS_M } from '../../mission/takeoffZones.js'
import { batteryLabel } from '../../mission/equipment.js'
import { SelectChevron, selectInput } from '../Cards.jsx'
import { IconGear } from '../Icons.jsx'
import NumberInput from '../NumberInput.jsx'
import SplitBatteries from '../SplitBatteries.jsx'
import { buttonClass } from '../ui/Button.jsx'
import { Field, fieldInput } from '../ui/Field.jsx'
import { Help } from '../ui/Help.jsx'
import { Notice } from '../ui/Notice.jsx'
import { Section } from '../ui/Section.jsx'
import { Segmented } from '../ui/Segmented.jsx'
import { Switch } from '../ui/Switch.jsx'
import { BOX } from '../ui/boxes.js'
import { GroupLabel } from './shared.jsx'

/** Linhas da tabela dos voos à vista antes de «Ver os N voos». */
const FLIGHT_ROWS = 6

/** As medidas de uns blocos, à dezena: «640–700», ou só uma quando são iguais. */
const sizeText = ([a, b]) => rangeText(a, b, (m) => String(Math.round(m / 10) * 10))

/**
 * Cartão 4 do painel: o modo de divisão, a bateria, os conjuntos e a tabela dos voos.
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   splitSummary: any,
 *   sec: Function,
 *   gridActive: any,
 *   split: any,
 *   more: (...args: any[]) => any,
 *   isMag: boolean,
 *   setSplitParam: (...args: any[]) => any,
 *   splitName: any,
 *   tilesError: any,
 *   onOpenSettings: (...args: any[]) => any,
 *   battery: any,
 *   onBatteryId: (...args: any[]) => any,
 *   batteries: any,
 *   usefulMin: any,
 *   onUsefulMin: (...args: any[]) => any,
 *   usefulOverridden: any,
 *   blockLengthM: any,
 *   plan: any,
 *   tileSide: any,
 *   blockSizes: any,
 *   maxSideM: any,
 *   zoneRadiusM: any,
 *   cellGap: any,
 *   onDismissCellGap: (...args: any[]) => any,
 *   hw: any,
 *   areaParams: any,
 *   geom: any,
 *   terrainState: any,
 *   area: any,
 *   bases: any,
 *   ops: any,
 *   S: any,
 *   blocks: any,
 *   allFlights: boolean,
 *   sortedBlocks: any,
 *   baseLayout: any,
 *   blockMinutes: any,
 *   setAllFlights: (...args: any[]) => any,
 *   done?: Set<string>|null,
 * }} props
 */
export default function SplitCard({
  t,
  splitSummary,
  sec,
  gridActive,
  split,
  more,
  isMag,
  setSplitParam,
  splitName,
  tilesError,
  onOpenSettings,
  battery,
  onBatteryId,
  batteries,
  usefulMin,
  onUsefulMin,
  usefulOverridden,
  blockLengthM,
  plan,
  tileSide,
  blockSizes,
  maxSideM,
  zoneRadiusM,
  cellGap,
  onDismissCellGap,
  hw,
  areaParams,
  geom,
  terrainState,
  area,
  bases,
  ops,
  S,
  blocks,
  allFlights,
  sortedBlocks,
  baseLayout,
  blockMinutes,
  setAllFlights,
  done = null,
}) {
  // a divisão com que se planeia: com o magnetómetro, «Bateria» divide como «Blocos»
  const { mode } = geom.splitUsed ?? split
  const linked = split.mode === 'battery' && mode === 'blocks'
  // ou fica com os quadrados de antes, dos voos já feitos (settleDivision)
  const kept = isMag && !gridActive && split.mode === 'battery' && !linked
  // os voos que, com esta divisão, não se vêem inteiros
  const vlosM = hw.vlosM
  const { terrainResult } = area
  const out = useMemo(
    () =>
      splitOutOfSight(flownRoutes(blocks, terrainResult), {
        vlosM,
        zoneRadiusM,
        mode,
        grid: Boolean(gridActive),
        short: geom.sideShort,
      }),
    [blocks, terrainResult, vlosM, zoneRadiusM, mode, gridActive, geom.sideShort],
  )
  const stripsText = !(plan?.lines?.length > 0)
    ? // sem área, ou sem plano dela, não há nada que caiba numa faixa
      t('cp.split.blocksIdle', { min: usefulMin })
    : plan?.strips?.length > 1
      ? t('cp.split.blocksHint', {
          // as faixas como saíram, e não o comprimento pedido (#141)
          len: rangeText(
            Math.round(Math.min(...plan.strips.map((s) => s.lengthM))),
            Math.round(Math.max(...plan.strips.map((s) => s.lengthM))),
          ),
          strips: plan.strips.length,
          min: usefulMin,
        })
      : t('cp.split.blocksOne', {
          len: Math.round(blockLengthM ?? 0),
          min: usefulMin,
        })
  // os quadrados que estavam desligados e que nesta divisão se voam
  const flownAgain = linked ? geom.tileSel.disabled.size : 0
  // os voos fixos a que se tirou a marca
  const unmarked = (area.fixed?.flights ?? [])
    .map((/** @type {{label: string}} */ f) => f.label)
    .filter((/** @type {string} */ l) => done && !done.has(l))
  const divideRest = () => {
    const fixed = area.freeze(done)
    if (fixed) geom.divideRest(fixed)
    else geom.divideAgain()
  }
  return (
    <Section
      n={4}
      title={t('cards.split')}
      summary={splitSummary}
      summaryOpen
      testId="card-divisao"
      {...sec('divisao')}
      more={
        !gridActive && (mode === 'tiles' || mode === 'battery')
          ? more('divisao', t('cards.moreCells'))
          : null
      }
    >
      {gridActive && <Notice>{t('cp.split.gridActive')}</Notice>}
      {/* 2 × 2 no painel estreito (w-80, abaixo de lg): em quatro
          colunas, «Quadrícula» e «Nenhuma» não cabiam no botão */}
      {!gridActive && (
        <Segmented
          label={t('cards.split')}
          columns={isMag ? 'grid-cols-2 lg:grid-cols-3' : 'grid-cols-2 lg:grid-cols-4'}
          value={split.mode}
          onChange={(v) => setSplitParam('mode', v)}
          options={(isMag
            ? ['none', 'area', 'lines', 'blocks', 'battery', 'tiles']
            : ['none', 'area', 'lines', 'battery', 'tiles']
          ).map((v) => ({
            value: v,
            label: splitName[v],
          }))}
        />
      )}
      {!gridActive && split.mode === 'tiles' && (
        <>
          <div className="flex flex-col gap-1.5">
            <GroupLabel>{t('cp.split.tileSideLabel')}</GroupLabel>
            <Segmented
              label={t('cp.split.tileSideLabel')}
              value={split.tileSize}
              onChange={(v) => setSplitParam('tileSize', v)}
              options={[250, 500, 750, 1000].map((s) => ({ value: s, label: `${s} m` }))}
            />
          </div>
          <Field label={t('cp.split.customSide')} unit="m" className="w-40">
            <NumberInput
              className={fieldInput}
              value={split.tileSize}
              min={50}
              max={5000}
              step={50}
              onChange={(v) => setSplitParam('tileSize', v)}
            />
          </Field>
          {geom.sideCut && tileSide != null && (
            <Notice testId="tile-side-cut">
              {t('cp.split.tileSideCut', { asked: split.tileSize, side: tileSide })}
            </Notice>
          )}
          {tilesError === 'too-many-cells' && (
            <Notice>{t('cp.split.tooManyCellsTile', { max: MAX_CELLS })}</Notice>
          )}
        </>
      )}
      {!gridActive && (
        <>
          <Help
            about={t('cp.split.usefulMin')}
            align="end"
            text={
              <p>
                {t('cp.split.usefulHint')}{' '}
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center gap-1 text-sky-300 underline underline-offset-2 hover:text-sky-200"
                >
                  <IconGear className="h-3 w-3" />
                  {t('app.settings')}
                </button>
                .
              </p>
            }
          >
            <div className="flex flex-col gap-3">
              <Field label={t('cp.split.batteryType')} unit={<SelectChevron />}>
                <select
                  className={selectInput}
                  data-testid="mission-battery"
                  value={battery?.id ?? ''}
                  onChange={(e) => onBatteryId(e.target.value)}
                >
                  {batteries.map((b) => (
                    <option key={b.id} value={b.id}>
                      {batteryLabel(b, t)} · {b.usefulMin} min
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('cp.split.usefulMin')} unit="min" className="w-40">
                <NumberInput
                  className={fieldInput}
                  value={usefulMin}
                  min={1}
                  max={120}
                  step={0.5}
                  onChange={onUsefulMin}
                  testId="mission-useful"
                />
              </Field>
            </div>
          </Help>
          {usefulOverridden && battery && (
            <button
              type="button"
              data-testid="mission-useful-reset"
              onClick={() => onUsefulMin(battery.usefulMin)}
              title={t('cp.split.usefulResetTitle', { min: battery.usefulMin })}
              className={`${buttonClass('secondary', 'sm')} -mt-1 self-end`}
            >
              {t('cp.split.usefulReset', { min: battery.usefulMin })}
            </button>
          )}
          {battery?.estimated && !usefulOverridden && (
            <p className="text-xs leading-relaxed text-amber-300">{t('cp.split.estimated')}</p>
          )}
        </>
      )}
      {!gridActive && split.mode === 'area' && (
        <Field label={t('cp.split.maxAreaPerBlock')} unit="ha" className="w-40">
          <NumberInput
            className={fieldInput}
            value={split.maxAreaHa}
            min={0.5}
            step={0.5}
            onChange={(v) => setSplitParam('maxAreaHa', v)}
          />
        </Field>
      )}
      {!gridActive && split.mode === 'lines' && (
        <Help
          about={splitName.lines}
          text={t(isMag ? 'cp.split.linesHelp' : 'cp.split.linesEvenHelp')}
        >
          <p className={`text-[12.5px] leading-relaxed ${BOX.info}`} data-testid="split-lines">
            {t(isMag ? 'cp.split.linesHint' : 'cp.split.linesEvenHint', { min: usefulMin })}
          </p>
        </Help>
      )}
      {!gridActive && split.mode === 'blocks' && (
        <>
          {/* a forma só conta com o comprimento pela bateria */}
          {split.blockLengthAuto !== false && (
            <Segmented
              label={t('cp.split.blockShape')}
              value={split.blockShape === 'square' ? 'square' : 'rect'}
              onChange={(v) => setSplitParam('blockShape', v)}
              options={[
                { value: 'rect', label: t('cp.split.blockRect') },
                { value: 'square', label: t('cp.split.blockSquare') },
              ]}
            />
          )}
          <Switch
            label={t('cp.split.blockLengthAuto')}
            checked={split.blockLengthAuto !== false}
            onChange={(on) => {
              // ao passar a mão, o campo começa no comprimento de agora
              setSplitParam({
                blockLengthAuto: on,
                ...(!on && blockLengthM > 0 ? { blockLengthM } : {}),
              })
            }}
          />
          {split.blockLengthAuto === false && (
            <Field label={t('cp.split.blockLength')} unit="m" className="w-40">
              <NumberInput
                className={fieldInput}
                testId="split-block-length"
                value={split.blockLengthM}
                min={200}
                max={10000}
                step={50}
                onChange={(v) => setSplitParam('blockLengthM', v)}
              />
            </Field>
          )}
          <Help about={splitName.blocks} text={t('cp.split.blocksHelp')}>
            <p className={`text-[12.5px] leading-relaxed ${BOX.info}`} data-testid="split-blocks">
              {stripsText}
            </p>
          </Help>
        </>
      )}
      {linked && (
        <Help about={splitName.battery} text={t('cp.split.batteryLinkedHelp')}>
          <p className={`text-[12.5px] leading-relaxed ${BOX.info}`} data-testid="split-battery">
            {stripsText}
          </p>
        </Help>
      )}
      {flownAgain > 0 && (
        <Notice testId="split-cells-flown">
          <p>{tCount(t, 'cp.split.cellsFlown', flownAgain, { n: flownAgain })}</p>
          <button
            type="button"
            onClick={geom.restoreAllTiles}
            className={`${buttonClass('secondary', 'sm')} mt-2`}
          >
            {t('cp.split.forgetOff')}
          </button>
        </Notice>
      )}
      {kept && (
        <Notice testId="split-kept-cells">
          <p>
            {t('cp.split.keptCells')}
            {geom.disabledTiles.size > 0 && ` ${t('cp.split.keptCellsOff')}`}
          </p>
          <button
            type="button"
            data-testid="link-flights"
            onClick={geom.linkFlights}
            className={`${buttonClass('secondary', 'sm')} mt-2`}
          >
            {t('cp.split.linkFlights')}
          </button>
        </Notice>
      )}
      {!gridActive && mode === 'battery' && (
        <>
          {tileSide != null && (
            <Help about={splitName.battery} text={t('cp.split.batteryHelp')}>
              <p
                className={`text-[12.5px] leading-relaxed ${BOX.info}`}
                data-testid="split-battery"
              >
                {t(blockSizes ? 'cp.split.rectBlocks' : 'cp.split.squareBlocks')}{' '}
                <strong className="font-semibold text-[#E0F2FE]">
                  {blockSizes
                    ? `${sizeText(blockSizes.along)} × ${sizeText(blockSizes.across)} m`
                    : `${tileSide} × ${tileSide} m`}
                </strong>
                {blockSizes && ` ${t('cp.split.rectSides')}`}
                {t(
                  !blockSizes && geom.sideCut
                    ? out
                      ? 'cp.split.sideShort'
                      : 'cp.split.sideInSight'
                    : !blockSizes && maxSideM != null && tileSide >= maxSideM
                      ? 'cp.split.sideCapped'
                      : 'cp.split.batteryUse',
                  { min: usefulMin, m: maxSideM, max: MAX_CELLS },
                )}{' '}
                {t('cp.split.transitCorner', { r: zoneRadiusM })}.
              </p>
            </Help>
          )}
          {geom.autoSlack && (
            <p
              className={`text-[12.5px] leading-relaxed ${BOX.info}`}
              data-testid="split-auto-slack"
              data-pct={geom.autoSlack.pct}
              data-side={geom.autoSlack.sideM ?? undefined}
            >
              {t(geom.autoSlack.sideM == null ? 'cp.split.autoSlack' : 'cp.split.autoSide', {
                m: geom.autoSlack.sideM,
                pct: geom.autoSlack.pct,
                asked: geom.autoSlack.askedPct,
                n: geom.autoSlack.flights,
                before: geom.autoSlack.flightsBefore,
              })}
            </p>
          )}
          {tilesError === 'too-many-cells' && (
            <Notice>{t('cp.split.tooManyCellsBattery', { max: MAX_CELLS })}</Notice>
          )}
        </>
      )}
      {out && (
        <Notice testId="split-out-of-sight">
          <p data-out={out.n} data-cause={out.cause}>
            {t('cp.split.outOfSight', {
              n: out.n,
              total: out.total,
              m: Math.round(out.worstM),
              r: Math.round(out.allowedM),
            })}{' '}
            {t(`cp.split.outOfSight.${out.cause}`, {
              min: MIN_FLIGHT_RADIUS_M,
              zone: out.zoneM,
              max: MAX_CELLS,
            })}
          </p>
        </Notice>
      )}
      {!gridActive && cellGap && (
        <Notice testId="cells-carry-gap">
          <p data-back={cellGap.back} data-taken={cellGap.taken}>
            {t(`cp.split.cellGap.${cellGap.kind}`, {
              back: cellGap.back,
              taken: cellGap.taken,
            })}
          </p>
          <button
            type="button"
            onClick={onDismissCellGap}
            className={`${buttonClass('secondary', 'sm')} mt-2`}
          >
            {t('bases.carryDismiss')}
          </button>
        </Notice>
      )}
      <SplitBatteries
        hw={hw}
        areaParams={areaParams}
        geom={geom}
        terrainState={terrainState}
        area={area}
        bases={bases}
        ops={ops}
        splitName={splitName}
        active={S.isOpen('divisao')}
      />
      {area.fixed && (
        <div className={`text-[12.5px] leading-relaxed ${BOX.info}`} data-testid="fixed-flights">
          <p>
            {tCount(t, 'cp.split.fixedNote', area.fixed.flights.length, {
              n: area.fixed.flights.length,
            })}
          </p>
          {unmarked.length > 0 && <p>{t('cp.split.fixedUndone', { list: unmarked.join(', ') })}</p>}
          {unmarked.length > 0 && unmarked.length < area.fixed.flights.length && (
            <button
              type="button"
              data-testid="divide-rest"
              onClick={divideRest}
              className={`${buttonClass('secondary', 'sm')} mt-2 mr-2`}
            >
              {t('cp.split.redivideRest')}
            </button>
          )}
          <button
            type="button"
            data-testid="divide-again"
            onClick={geom.divideAgain}
            className={`${buttonClass('secondary', 'sm')} mt-2`}
          >
            {t('cp.split.redivide')}
          </button>
        </div>
      )}
      {/* (sem divisão, com bases e a figura de calibração, são dois voos) */}
      {blocks && (
        <>
          <Help about={t('cards.flightsTable')} text={t('cp.split.exportHint')}>
            <GroupLabel>{t('cards.flightsTable')}</GroupLabel>
          </Help>
          <div className="overflow-hidden rounded-[9px] border border-slate-800">
            <div
              className={
                allFlights || sortedBlocks.length <= FLIGHT_ROWS
                  ? ''
                  : 'max-h-[212px] overflow-y-auto'
              }
            >
              <table className="w-full table-fixed border-collapse text-[12.5px] tabular-nums">
                <thead className="sticky top-0 bg-sunken text-[11.5px] text-slate-400">
                  <tr>
                    <th
                      scope="col"
                      className={`px-3 ${isMag ? 'w-[24%]' : 'w-[28%]'} py-1.5 text-left font-normal`}
                    >
                      {t('cards.col.flight')}
                    </th>
                    <th scope="col" className="px-1 py-1.5 text-right font-normal">
                      {t('cards.col.area')}
                    </th>
                    <th scope="col" className="px-1 py-1.5 text-right font-normal">
                      <span title={t('cards.col.distanceTitle')}>{t('cards.col.distance')}</span>
                    </th>
                    {isMag && (
                      <th scope="col" className="px-1 py-1.5 text-right font-normal">
                        <span title={t('cards.col.linesTitle')}>{t('cards.col.lines')}</span>
                      </th>
                    )}
                    <th scope="col" className="w-[22%] px-3 py-1.5 text-right font-normal">
                      {t('cards.col.time')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sortedBlocks.map((b, i) => {
                    const f = baseLayout?.byBlock[b.id]
                    return (
                      <tr
                        key={b.id}
                        data-testid="block-row"
                        data-block-id={b.id}
                        data-flight={f?.flightLabel ?? ''}
                        className="h-[30px] border-t border-raised"
                      >
                        <td
                          className="px-3 text-slate-100"
                          title={
                            f?.flightLabel
                              ? t('bases.flightLabel', { flight: f.flightLabel, id: b.id })
                              : undefined
                          }
                        >
                          <span className="inline-flex items-center gap-2">
                            {f?.color && (
                              <span
                                aria-hidden="true"
                                className="inline-block h-[9px] w-[9px] rounded-full"
                                style={{ backgroundColor: f.color }}
                              />
                            )}
                            {/* a marca por baixo do rótulo: ao lado não cabe na coluna */}
                            <span className="flex flex-col whitespace-nowrap leading-tight">
                              {f?.flightLabel || String(b.id)}
                              {b.calibrationOnly && (
                                <span
                                  data-testid="block-row-calibration"
                                  className="text-[11.5px] text-slate-400"
                                  title={t('cards.flightCalTitle')}
                                >
                                  {t('cards.flightCal')}
                                </span>
                              )}
                            </span>
                          </span>
                        </td>
                        <td className="px-1 text-right text-slate-200">{b.areaHa.toFixed(1)} ha</td>
                        <td data-testid="block-route-km" className="px-1 text-right text-slate-200">
                          {((b.routeM ?? b.lengthM) / 1000).toFixed(1)} km
                        </td>
                        {isMag && (
                          <td
                            data-testid="block-lines-km"
                            className="px-1 text-right text-slate-400"
                          >
                            {(b.lengthM / 1000).toFixed(1)} km
                          </td>
                        )}
                        <td className="px-3 text-right text-slate-200">{blockMinutes[i]} min</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {sortedBlocks.length > FLIGHT_ROWS && (
              <button
                type="button"
                aria-expanded={allFlights}
                onClick={() => setAllFlights((v) => !v)}
                className="h-9 w-full border-t border-raised text-[12.5px] font-medium text-sky-300 transition-colors hover:bg-raised hover:text-sky-200"
              >
                {allFlights
                  ? t('cards.flightsFew')
                  : t('cards.flightsAll', { n: sortedBlocks.length })}
              </button>
            )}
          </div>
        </>
      )}
    </Section>
  )
}
