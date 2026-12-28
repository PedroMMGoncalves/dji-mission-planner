// Modo área, a geometria: as células (hooks sem estado). A área sem as zonas a
// não sobrevoar, o mosaico, as medidas dos blocos e as células activas.
import { useMemo } from 'react'
import { validateRing } from '../../utils/geo.js'
import {
  activeCellsOf,
  areaCells,
  areaStripM,
  cellLayoutOf,
  cellSplit,
  mosaicCellsOf,
  tileOrientationFor,
} from '../../mission/areaPipeline/division.js'
import { usesBatteryBlocks } from '../../mission/batteryBlocks.js'
import { noFlyMarginM, noFlyPlan, outsideZonesOf } from '../../mission/noFly.js'
import { flightRadiusFor } from '../../mission/takeoffZones.js'
import { cellSplitError, disabledFor } from '../../mission/splitChoices.js'
import { maxSideFor } from '../../mission/defaults.js'
import { denseHold } from '../../mission/planSize.js'
import { usefulFlightS } from '../../mission/areaPipeline/plan.js'
import { useSame } from '../useSame.js'
import { routeTurns } from '../../mission/routeTurns.js'
import { useAutoSlack } from './useAutoSlack.js'

/**
 * @param {object} args
 * @param {number[][]|null} args.ring anel aberto da área
 * @param {number[][][]} args.holes
 * @param {number[][][]|null} args.gridCells células da âncora ou das partes importadas
 * @param {Record<string, any>} args.split a divisão da área
 * @param {any} args.tileSel a escolha das células, com a disposição a que se refere
 * @param {import('../../mission/areaPipeline/options.js').AreaOptions} args.options
 * @param {number} args.batteryMin tempo útil por voo (min)
 * @param {number|null} args.vlosM distância VLOS da aeronave
 * @param {number} args.zoneRadiusM raio da zona de descolagem
 * @param {import('./useAutoSlack.js').FlightInputs|null} [args.flightInputs]
 * @param {import('../../mission/planSize.js').PlanSize|null} [args.denseUpTo] o maior plano que o
 *   operador já mandou calcular
 */
export function useAreaCells({
  ring,
  holes,
  gridCells,
  split,
  tileSel,
  options,
  batteryMin,
  vlosM,
  zoneRadiusM,
  flightInputs = null,
  denseUpTo = null,
}) {
  const { division: divisionOptions, square, lineSurvey, overheadS } = options
  const { overshootM } = square

  const validation = useMemo(
    () => (ring ? validateRing(ring, holes) : { valid: false, kinks: [], small: false }),
    [ring, holes],
  )

  // Zonas a não sobrevoar (#86): o plano e o mosaico fazem-se sobre a área
  // a que se tirou cada uma, alargada da margem e do prolongamento das
  // linhas (noFlyStripM); o mapa, os GCP e a validação continuam na área desenhada
  const noFlyZoneList = split.noFlyZones
  const outsideZones = outsideZonesOf(split)
  const noFlyMargin = noFlyMarginM(split)
  const { zoneNumbers, cutZones } = split
  // as curvas com que a rota se exporta: o contorno de uma zona conta com elas
  const { coordinatedTurnM, coordinatedCornerM } = options.export
  const turns = useMemo(
    () => routeTurns({ coordinatedTurnM, coordinatedCornerM }),
    [coordinatedTurnM, coordinatedCornerM],
  )
  const noFly = useMemo(
    () =>
      noFlyPlan(
        ring,
        holes,
        {
          noFlyZones: noFlyZoneList,
          noFlyMarginM: noFlyMargin,
          outsideZones,
          zoneNumbers,
          cutZones,
        },
        overshootM,
        gridCells,
        turns,
      ),
    [
      ring,
      holes,
      noFlyZoneList,
      outsideZones,
      noFlyMargin,
      zoneNumbers,
      cutZones,
      overshootM,
      gridCells,
      turns,
    ],
  )
  const planRing = noFly ? noFly.ring : ring
  const planHoles = noFly ? noFly.holes : holes

  const ringBbox = useMemo(() => {
    if (!ring) return null
    let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity]
    ring.forEach(([x, y]) => {
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
    })
    return [minX, minY, maxX, maxY]
  }, [ring])

  // Orientação dos quadrados: a das faixas (o ângulo das linhas que o plano
  // usa, também o "óptimo"), ou a manual do mosaico
  const tileOrientation = tileOrientationFor(split, options.plan.angleDeg)

  // Mosaico de quadrados (cellDivision): manual ('tiles') ou com o lado
  // dimensionado pela bateria ('battery'). Células recortadas pela área, com
  // procura do deslocamento da grelha e fusão das tiras; o lado por bateria
  // conta o trânsito de uma base num canto do bloco (squareSideWithBaseTransit).
  // Onde estão as bases só conta na folga automática (useAutoSlack).
  const maxSideM = maxSideFor(split, vlosM)
  // o raio que um voo pode ter: cada célula é um voo e tem de se ver inteira
  const flightRadiusM = flightRadiusFor(vlosM, zoneRadiusM)
  const batteryRects = usesBatteryBlocks(split, lineSurvey)
  // só os campos que decidem: o resto da divisão não refaz as células
  const splitOfCells = useSame(cellSplit(split))
  // Divisão em blocos (magnetómetro, #134): o comprimento dos blocos ao
  // longo das linhas
  const blockLengthM = useMemo(
    () =>
      areaStripM({ split, square, batteryMin, reservePct: split.reservePct, vlosM, zoneRadiusM }),
    [split, square, batteryMin, vlosM, zoneRadiusM],
  )

  // um plano de milhares de voos deixava a página parada dezenas de segundos: não se faz nada
  // dele antes de o operador o confirmar
  const bases = flightInputs?.basesState.bases ?? null
  const dense = useMemo(
    () =>
      validation.valid && !gridCells
        ? denseHold({
            ring: planRing,
            holes: planHoles,
            options,
            split,
            usefulS: usefulFlightS(batteryMin, split.reservePct, overheadS),
            stripM: blockLengthM,
            maxSideM,
            bases,
            upTo: denseUpTo,
          })
        : null,
    [
      validation.valid,
      gridCells,
      planRing,
      planHoles,
      options,
      split,
      batteryMin,
      overheadS,
      blockLengthM,
      maxSideM,
      bases,
      denseUpTo,
    ],
  )
  const divisible = validation.valid && !dense
  const cellsInput = useMemo(
    () => ({
      valid: divisible,
      planRing,
      planHoles,
      gridCells,
      noFly,
      split: splitOfCells,
      orientationDeg: tileOrientation,
      options: divisionOptions,
      batteryMin,
      reservePct: split.reservePct,
      maxSideM,
      zoneRadiusM,
      flightRadiusM,
    }),
    [
      divisible,
      planRing,
      planHoles,
      gridCells,
      noFly,
      splitOfCells,
      tileOrientation,
      divisionOptions,
      batteryMin,
      split.reservePct,
      maxSideM,
      zoneRadiusM,
      flightRadiusM,
    ],
  )
  const asked = useMemo(() => areaCells(cellsInput), [cellsInput])
  // e na «Bateria», com mais folga por voo se algum não couber (#228)
  const { division: tilesResult, autoSlack } = useAutoSlack(asked, cellsInput, {
    on: batteryRects,
    ring,
    ringBbox,
    options,
    vlosM,
    flightInputs,
  })

  const mosaicCells = mosaicCellsOf(tilesResult)
  // anéis das células (mapa, células activas) e os buracos de cada uma
  const tiles = useMemo(() => (mosaicCells ? mosaicCells.map((c) => c.ring) : null), [mosaicCells])
  const tilesError = tilesResult?.mosaic?.error ?? null
  const tileSide = tilesResult?.side ?? null
  // o lado baixou do pedido para cada voo caber no alcance visual
  const sideCut = Boolean(tilesResult?.cut)
  // e o limite de células não o deixou baixar o preciso
  const sideShort = Boolean(tilesResult?.short)
  // no modo «Bateria»: 'rect' (blocos rectangulares) ou 'square'; as medidas
  // dos blocos rectangulares, ao longo das linhas e através delas
  const blockShape = tilesResult?.mosaic?.shape ?? 'square'
  const blockSizes = useMemo(() => {
    if (blockShape !== 'rect' || !mosaicCells) return null
    const range = (k) => {
      const v = mosaicCells.map((c) => c[k])
      return [Math.min(...v), Math.max(...v)]
    }
    return { along: range('alongM'), across: range('acrossM') }
  }, [blockShape, mosaicCells])

  // Disposição do mosaico (a mesma chave das atribuições manuais) e as
  // células com o índice de cada uma, para a passagem por sobreposição
  const { key: mosaicKey, cells: mosaicCellRefs } = useMemo(
    () => cellLayoutOf({ tiles, gridCells: null }, { firstId: 0 }),
    [tiles],
  )
  // Células desactivadas no mosaico de agora: as guardadas, se são deste
  // mosaico; senão as que passam do mosaico em que foram escolhidas.
  // Calculadas aqui e não num efeito, para o plano não correr uma vez sem
  // elas; o mesmo conjunto enquanto o conteúdo for o mesmo.
  const { disabled: disabledNow, gap: disabledGap } = useMemo(
    () => disabledFor(tileSel, { key: mosaicKey, cells: mosaicCellRefs, ring }),
    [tileSel, mosaicKey, mosaicCellRefs, ring],
  )
  const disabledList = [...disabledNow].join()
  const disabledTiles = useMemo(
    () => new Set(disabledList ? disabledList.split(',').map(Number) : []),
    [disabledList],
  )

  return {
    validation,
    dense,
    noFly,
    planRing,
    planHoles,
    ringBbox,
    tileOrientation,
    maxSideM,
    flightRadiusM,
    batteryRects,
    tilesResult,
    autoSlack,
    mosaicCells,
    tiles,
    tilesError,
    tileSide,
    sideCut,
    sideShort,
    blockSizes,
    blockLengthM,
    mosaicKey,
    mosaicCellRefs,
    disabledGap,
    disabledTiles,
  }
}

/**
 * @param {object} args
 * @param {number[][][]|null} args.gridCells
 * @param {any[]|null} args.mosaicCells
 * @param {any} args.tilesResult
 * @param {Set<number>} args.disabledTiles
 */
export function useActiveCells({ gridCells, mosaicCells, tilesResult, disabledTiles }) {
  // Células ativas: grelha da âncora, ou mosaico sem as células removidas,
  // com o id estável de cada uma (o do mosaico: desactivar uma célula não
  // muda o número das outras nem o nome dos ficheiros) e os seus buracos
  const active = useMemo(
    () => activeCellsOf({ gridCells, mosaicCells, disabled: disabledTiles }),
    [gridCells, mosaicCells, disabledTiles],
  )
  const activeCells = active?.cells ?? null
  // a divisão em células sem nenhuma para voar: o plano não sai (#194)
  const cellsError = useMemo(
    () => cellSplitError({ gridCells, mosaic: tilesResult?.mosaic, cells: activeCells }),
    [gridCells, tilesResult, activeCells],
  )

  return { active, activeCells, cellsError }
}
