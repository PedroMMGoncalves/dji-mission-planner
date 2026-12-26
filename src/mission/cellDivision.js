/**
 * As células de uma divisão em mosaico ou por bateria: o lado dos quadrados,
 * a fusão das tiras e, na «Bateria», os blocos rectangulares. Cada célula é um
 * voo e tem de caber no alcance visual (cellSight.js). A mesma conta no painel
 * (useAreaGeometry) e a partir de um projecto (planFromProject).
 */
import { batteryMosaic, cellFlights } from './batteryBlocks.js'
import { cellFitsBattery, squareSideWithBaseTransit } from './baseLayout.js'
import { cellSight, cellWithMargin, onContour } from './cellSight.js'
import { buildSquareMosaic } from './squareMosaic.js'

/** O lado mais pequeno a que se chega à procura de células que caibam (m). */
const MIN_SIDE_M = 50

/**
 * @param {number[][]} ring contorno a planear
 * @param {{split: any, holes?: number[][][]|null, orientationDeg: number, batteryMin: number,
 *   reservePct?: number, maxSideM: number, passes?: number, stopEveryM?: number,
 *   zoneRadiusM: number, flightRadiusM: number|null, fixedS?: number, lineSurvey?: boolean, uncut?: boolean,
 *   planOpts: Record<string, any>}} o `flightRadiusM`: o raio que um voo pode
 *   ter (flightRadiusFor); `uncut`: a divisão de antes de cada célula ter
 *   de caber no alcance visual e, com a margem toda, na bateria (withChoiceLayouts);
 *   `planOpts`: os parâmetros de planArea, sem as células
 * @returns {{mosaic: any, side: number, cut: boolean}} `cut`: o lado baixou para
 *   cada voo caber no alcance visual
 */
export function cellDivision(
  ring,
  {
    split,
    holes = null,
    orientationDeg,
    batteryMin,
    reservePct = 0,
    maxSideM,
    passes = 1,
    stopEveryM = 0,
    zoneRadiusM,
    flightRadiusM,
    fixedS = 0,
    lineSurvey = false,
    uncut = false,
    planOpts,
  },
) {
  const battery = split.mode === 'battery'
  const { speed, spacingM, overshootM = 0, tieLine = false, tieEveryM = null } = planOpts
  const bufferPct = planOpts.bufferPct > 0 ? planOpts.bufferPct : 0
  const bufferM = planOpts.bufferM > 0 ? planOpts.bufferM : 0
  const usableS = batteryMin > 0 ? batteryMin * 60 * (1 - reservePct / 100) : 0
  // o tempo de uma célula, igual no lado e na fusão das tiras
  const timing = {
    speed,
    spacingM,
    // a dupla grelha e a passagem nadir multiplicam o voo de cada célula
    passes,
    // com paragem em cada foto, cada faixa custa mais e o lado encolhe
    stopEveryM,
    overshootM,
    tieLine,
    tieEveryM,
    lineChangeS: planOpts.lineChangeS ?? null,
    fixedS,
  }
  const wanted = battery
    ? squareSideWithBaseTransit(
        {
          ...timing,
          batteryMin,
          reservePct,
          maxSideM,
          // a margem em % do lado: cada lado alarga pct/100·L/2 (cellBuffersM)
          bufferPct,
          // a margem em metros (magnetómetro) alarga só as células do bordo,
          // e de um lado: a do canto cresce bufferM em cada direcção, que é
          // metade de cada lado no modelo do quadrado (cellsWithMargin)
          ...(bufferM > 0 ? { bufferM: bufferM / 2 } : {}),
        },
        { zoneRadiusM },
      ).side
    : split.tileSize
  // a margem de um quadrado de lado `side`, em metros (cellBuffersM)
  const pctM = (side) => (bufferPct / 100) * (side / 2)
  const contour = bufferM > 0 ? onContour(ring) : null
  const sightAt = (side) =>
    flightRadiusM > 0 && !uncut
      ? cellSight({
          flightRadiusM,
          lineAngleDeg: planOpts.angleDeg,
          spacingM,
          overshootM,
          crosshatch: Boolean(planOpts.crosshatch),
          tieLine,
          tieEveryM,
          // a margem em metros é só do lado do contorno
          ...(contour ? { marginM: bufferM, contour } : { marginM: pctM(side) }),
        })
      : null
  // A margem em metros cresce dos lados que dão para fora, e o modelo do
  // quadrado conta um em cada direcção: uma tira, ou uma área do tamanho de um
  // bloco, tem-na dos dois, e voava-se acima do tempo útil. A conta com a margem
  // toda é por excesso; o que ela recusa mede-se com o plano
  const roomy =
    battery && contour && usableS > 0 && !uncut
      ? cellFitsBattery({
          ...timing,
          usableS,
          lineAngleDeg: planOpts.angleDeg,
          zoneRadiusM,
          grown: cellWithMargin(contour, bufferM),
        })
      : null
  const inBattery = (cell, areaM2) => {
    if (!roomy || roomy(cell.ring, areaM2)) return true
    const flown = cellFlights(ring, [cell], { holes, planOpts, zoneRadiusM, fixedS })
    return !(flown && flown[0].timeS > usableS)
  }
  const fitsAt = (side) => {
    const square = cellFitsBattery({
      ...timing,
      usableS,
      lineAngleDeg: planOpts.angleDeg,
      zoneRadiusM,
      bufferM: bufferM > 0 ? bufferM / 2 : pctM(side),
    })
    return (cellRing, areaM2) => square(cellRing, areaM2) && inBattery({ ring: cellRing }, areaM2)
  }
  const squaresAt = (side, sight) =>
    buildSquareMosaic(ring, {
      holes,
      sideM: side,
      orientationDeg,
      // uma tira só se funde no vizinho se o conjunto ainda couber na bateria
      fits: battery ? fitsAt(side) : null,
      // e no alcance visual
      inSight: sight?.fits ?? null,
    })

  let side = wanted
  let sight = sightAt(side)
  let squares = squaresAt(side, sight)
  let cut = false
  // quanto o lado tem de baixar (m): 0 quando cada célula se vê inteira e cabe
  // numa bateria
  const excessM = () => {
    // a conta da célula é por excesso: as que não passam medem-se com o plano
    const doubtful = sight ? squares.cells.filter((c) => !sight.fits(c.ring)) : []
    const flights = doubtful.length
      ? cellFlights(ring, doubtful, { holes, marginSideM: side, planOpts })
      : null
    const over = flights ? Math.max(...flights.map((f) => f.radiusM)) - flightRadiusM : 0
    if (over > 0) return { bySight: true, m: Math.max(10, over * Math.SQRT2) }
    return { bySight: false, m: squares.cells.every((c) => inBattery(c, c.areaM2)) ? 0 : 10 }
  }
  // Se com um lado menor houver células a mais, ficam as que se podiam fazer, e
  // o preflight avisa
  while (squares.cells && side > MIN_SIDE_M) {
    const excess = excessM()
    if (excess.m === 0) break
    const next = Math.max(MIN_SIDE_M, Math.floor((side - excess.m) / 10) * 10)
    const nextSight = sightAt(next)
    const smaller = squaresAt(next, nextSight)
    if (!smaller.cells) break
    side = next
    cut ||= excess.bySight
    sight = nextSight
    squares = smaller
  }
  // blocos rectangulares, quando dão menos voos do que os quadrados (#174)
  const mosaic = battery
    ? batteryMosaic(ring, squares, {
        split,
        lineSurvey,
        holes,
        usableS,
        maxSideM,
        zoneRadiusM,
        fixedS,
        marginSideM: side,
        inSight: sight?.fits ?? null,
        planOpts,
      })
    : squares
  return { mosaic, side, cut }
}
