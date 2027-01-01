/**
 * As células de uma divisão em mosaico ou por bateria: o lado dos quadrados,
 * a fusão das tiras e, na «Bateria», os blocos rectangulares. Cada célula é um
 * voo e tem de caber no alcance visual (cellSight.js). A mesma conta no painel
 * (useAreaGeometry) e a partir de um projecto (planFromProject).
 */
import { batteryMosaic, cellFlights } from './batteryBlocks.js'
import { cellFitsBattery, squareSideWithBaseTransit } from './baseLayout.js'
import { cellSight, cellWithMargin, distToRing, onContour } from './cellSight.js'
import { buildSquareMosaic, planarArea, pointInRings } from './squareMosaic.js'
import { M_PER_DEG_LAT, metersPerDegLonSafe } from '../utils/units.js'
import {
  MIN_SIDE_M,
  SIDE_STEP_M,
  MAX_CELLS,
  MIN_FILL_FRAC,
  LADDER_TOP_M,
  LADDER_RATIO,
  CLIMB_FACTOR,
  FIRST_CELLS,
  FEW_CELLS,
  DISC_STEPS,
} from './limits/division.js'

/** À dezena. */
const down = (m) => Math.floor(m / SIDE_STEP_M) * SIDE_STEP_M
/** Os lados que se experimentam (m), do maior para o mais pequeno: cada um 10 %
 * abaixo do anterior, e uma dezena pelo menos. */
const LADDER = [LADDER_TOP_M]
while (LADDER[LADDER.length - 1] > MIN_SIDE_M)
  LADDER.push(Math.max(MIN_SIDE_M, down(LADDER_RATIO * LADDER[LADDER.length - 1])))

/** A largura (m) de um contorno através das linhas de voo. */
function acrossOf(origin, angleDeg) {
  const [lon0, lat0] = origin
  const th = ((angleDeg || 0) * Math.PI) / 180
  const [cx, cy] = [Math.cos(th) * metersPerDegLonSafe(lat0), -Math.sin(th) * M_PER_DEG_LAT]
  return (points) => {
    const w = points.map((p) => (p[0] - lon0) * cx + (p[1] - lat0) * cy)
    return Math.max(...w) - Math.min(...w)
  }
}

/**
 * O tamanho da área, em metros: a área, o perímetro, a diagonal da caixa e o raio
 * de um disco que cabe nela sem tocar em buracos nem em zonas a não sobrevoar
 * (por defeito: o melhor de uma grelha de pontos).
 */
function areaSize(ring, holes, avoid) {
  const [lon0, lat0] = ring[0]
  const kx = metersPerDegLonSafe(lat0)
  const flat = (r) => {
    const out = r.map((p) => [(p[0] - lon0) * kx, (p[1] - lat0) * M_PER_DEG_LAT])
    return [...out, out[0]]
  }
  const rings = [ring, ...(holes ?? [])].map(flat)
  const zones = (avoid ?? []).map(flat)
  const perimM = rings.reduce(
    (sum, r) =>
      sum + r.slice(1).reduce((d, p, i) => d + Math.hypot(p[0] - r[i][0], p[1] - r[i][1]), 0),
    0,
  )
  const xs = rings[0].map((p) => p[0])
  const ys = rings[0].map((p) => p[1])
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)]
  const [w, h] = [Math.max(...xs) - x0, Math.max(...ys) - y0]
  let discM = 0
  for (let i = 1; i < DISC_STEPS; i++)
    for (let j = 1; j < DISC_STEPS; j++) {
      const p = [x0 + (w * i) / DISC_STEPS, y0 + (h * j) / DISC_STEPS]
      if (!pointInRings(p[0], p[1], rings) || zones.some((z) => pointInRings(p[0], p[1], [z])))
        continue
      discM = Math.max(discM, Math.min(...[...rings, ...zones].map((r) => distToRing(p, r))))
    }
  return { areaM2: planarArea(rings), perimM, spanM: Math.hypot(w, h), discM }
}

/**
 * @param {number[][]} ring contorno a planear
 * @param {{split: any, holes?: number[][][]|null, orientationDeg: number, batteryMin: number,
 *   reservePct?: number, maxSideM: number, passes?: number, stopEveryM?: number,
 *   zoneRadiusM: number, flightRadiusM: number|null, fixedS?: number, lineSurvey?: boolean,
 *   planOpts: Record<string, any>, squared?: any}} o `flightRadiusM`: o raio que um voo pode
 *   ter (flightRadiusFor);
 *   `planOpts`: os parâmetros de planArea, sem as células; `squared`: o de outra
 *   divisão igual a esta salvo na folga, que não muda os quadrados: não se procuram
 *   outra vez
 * @returns {{mosaic: any, side: number, cut: boolean, short: boolean, squared: any}} `cut`: o lado
 *   baixou para cada voo caber no alcance visual; `short`: e não baixou o preciso,
 *   porque com um lado menor havia células a mais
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
    planOpts,
    squared = null,
  },
) {
  const battery = split.mode === 'battery'
  const { speed, spacingM, overshootM = 0, tieLine = false, tieEveryM = null } = planOpts
  const bufferPct = planOpts.bufferPct > 0 ? planOpts.bufferPct : 0
  const bufferM = planOpts.bufferM > 0 ? planOpts.bufferM : 0
  // a oblíqua inteligente alarga cada célula do mesmo, seja qual for o lado
  const reachM = planOpts.reachM > 0 ? planOpts.reachM : 0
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
          ...(reachM > 0 ? { bufferM: reachM } : {}),
        },
        { zoneRadiusM },
      ).side
    : split.tileSize
  // a margem de um quadrado de lado `side`, em metros (cellBuffersM)
  const pctM = (side) => reachM || (bufferPct / 100) * (side / 2)
  const contour = bufferM > 0 ? onContour(ring) : null
  const sightAt = (side) =>
    flightRadiusM > 0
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
    battery && contour && usableS > 0
      ? cellFitsBattery({
          ...timing,
          usableS,
          lineAngleDeg: planOpts.angleDeg,
          zoneRadiusM,
          grown: cellWithMargin(contour, bufferM),
        })
      : null
  // Nem o modelo conta o que um buraco ou uma zona a não sobrevoar custam ao
  // magnetómetro: cada linha partida é mais uma mudança de linha, e a ligação de
  // um lado ao outro dá a volta. Aí mede-se sempre (#228). Na câmara são os blocos
  // rectangulares que o confirmam (chooseBatteryMosaic)
  const broken =
    battery && lineSurvey && usableS > 0 && Boolean(holes?.length || planOpts.avoid?.length)
  const inBattery = (cell, areaM2) => {
    if (!broken && (!roomy || roomy(cell.ring, areaM2))) return true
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
  /** Os quadrados de lado `side`, e a medida com que se fizeram. */
  const divideAt = (side) => {
    const sight = sightAt(side)
    const squares = buildSquareMosaic(ring, {
      holes,
      sideM: side,
      orientationDeg,
      // uma tira só se funde no vizinho se o conjunto ainda couber na bateria
      fits: battery ? fitsAt(side) : null,
      // e no alcance visual
      inSight: sight?.fits ?? null,
    })
    return { side, sight, squares }
  }

  // Porque é que uma divisão não serve, ou null: 'sight', há um voo que não se
  // vê inteiro; 'battery', ou que não cabe numa bateria; 'refused', uma célula
  // fica sem plano (só se vê com `planned`); 'many', são células a mais
  const verdict = ({ side, sight, squares }, planned) => {
    if (!squares.cells) return squares.error === 'too-many-cells' ? 'many' : 'refused'
    const fly = (cells) => cellFlights(ring, cells, { holes, marginSideM: side, planOpts })
    // a conta da célula é por excesso: as que não passam medem-se com o plano,
    // primeiro as maiores, que chegam quase sempre para a recusar, e as outras em
    // grupos cada vez maiores: uma que não passe poupa os seguintes
    const doubtful = sight
      ? squares.cells
          .filter((c) => !sight.fits(c.ring))
          .map((c) => ({ c, m: sight.radiusM(c.ring) }))
          .sort((p, q) => q.m - p.m)
          .map(({ c }) => c)
      : []
    let refused = false
    for (let from = 0, n = FIRST_CELLS; from < doubtful.length; from += n, n *= FIRST_CELLS) {
      const flights = fly(doubtful.slice(from, from + n))
      if (flights?.some((f) => f.radiusM > flightRadiusM)) return 'sight'
      refused ||= !flights
    }
    if (refused) return 'refused'
    // com zonas voam-se juntas, como no plano: a margem de cada célula depende
    // das vizinhas, e a de uma sozinha pode sair mais pequena
    const timed = broken
      ? cellFlights(ring, squares.cells, { holes, planOpts, zoneRadiusM, fixedS })
      : null
    if (timed?.some((f) => f.timeS > usableS)) return 'battery'
    if (!timed && !squares.cells.every((c) => inBattery(c, c.areaM2))) return 'battery'
    return planned && !plans({ side, squares }) ? 'refused' : null
  }
  // As células que podem ficar sem plano são as estreitas, por onde não passa
  // linha nenhuma. A margem em metros depende das vizinhas: aí voam-se todas
  const plans = ({ side, squares }) => {
    const frame = acrossOf(ring[0], planOpts.angleDeg)
    const narrow = contour
      ? squares.cells
      : squares.cells.filter((c) => c.fillFrac < MIN_FILL_FRAC || frame(c.ring) < 2 * spacingM)
    return (
      !narrow.length || cellFlights(ring, narrow, { holes, marginSideM: side, planOpts }) != null
    )
  }

  // O maior lado até ao pedido, à dezena, com que tudo cabe. Experimentam-se por
  // ordem uns poucos, sempre os mesmos seja qual for o pedido (LADDER), sem os que
  // de certeza não cabem (hopeless); entre o primeiro que serve e o anterior (ou
  // até mais um quarto, com poucas células) procura-se o maior. Assim, pedir mais
  // não dá um lado menor
  const search = () => {
    // (medir a área custa com muitos vértices: só quando o pedido não cabe)
    let measured = null
    const size = () => (measured ??= areaSize(ring, holes, planOpts.avoid))
    const nearM = Math.SQRT2 * spacingM
    const turn = Math.abs(orientationDeg - (planOpts.angleDeg || 0)) % 90
    const along = Math.min(turn, 90 - turn) < 1e-6
    const hopeless = (side) => {
      if (!sightAt(side) || side / Math.SQRT2 + pctM(side) <= flightRadiusM) return false
      // Um disco livre na área: a célula que lhe tem o centro contém um quadrado
      // deste lado (até 2/√5 do raio) com dois cantos opostos dentro do disco, e
      // a rota chega a √2 espaçamentos de cada um; com os lados ao longo das
      // linhas, a um só, e através delas
      const most = (2 / Math.sqrt(5)) * (size().discM - nearM)
      // (a margem em % arredonda os cantos; dentro do disco não se corta)
      const square = Math.min(side, most)
      const grown = Math.min(pctM(side), (most - square) / Math.SQRT2)
      return square / Math.SQRT2 + grown - (along ? nearM / 2 : nearM) - 2 > flightRadiusM
    }
    // (o pedido que de certeza não cabe, com poucas células, não se chega a fazer)
    const skip =
      hopeless(wanted) &&
      size().areaM2 / wanted ** 2 + size().perimM / wanted < MAX_CELLS / 2 &&
      wanted > MIN_SIDE_M
    const first = skip ? null : divideAt(wanted)
    const why = first ? verdict(first, false) : 'sight'
    // (células a mais com o lado pedido é um erro que o operador resolve)
    if (first && (!why || !first.squares.cells || wanted <= MIN_SIDE_M)) return { now: first, why }
    const { areaM2, perimM, spanM } = size()
    let bySight = why === 'sight'
    let many = false
    /** @type {Array<ReturnType<typeof divideAt>>} */
    const possible = []
    // acima do tamanho da área é sempre a mesma célula, salvo a margem em %
    const largest = bufferPct > 0 || reachM > 0 ? wanted : Math.min(wanted, spanM)
    let failed = wanted
    const climb = (from) => {
      // (numa área de poucas células um lado maior pode caber sem o do meio caber)
      const few = from.squares.cells.length <= FEW_CELLS
      const upTo = Math.min(few ? Math.max(failed, CLIMB_FACTOR * from.side) : failed, largest)
      for (let side = down(upTo - 0.01); side > from.side; side -= SIDE_STEP_M) {
        if (tried.has(side) || hopeless(side)) continue
        const now = divideAt(side)
        if (!verdict(now, true)) return { now, why: null, bySight }
      }
      return { now: from, why: null, bySight }
    }
    const tried = new Set()
    let least = MIN_SIDE_M
    for (const side of LADDER.filter((m) => m < largest)) {
      if (hopeless(side)) {
        bySight = true
        failed = side
        continue
      }
      tried.add(side)
      many = areaM2 / side ** 2 > MAX_CELLS
      const now = many ? null : divideAt(side)
      const no = now && verdict(now, true)
      if (now && !no) return climb(now)
      many ||= no === 'many'
      if (many) {
        least = side + SIDE_STEP_M
        break
      }
      bySight ||= no === 'sight'
      if (no !== 'refused') possible.push(now)
      failed = side
    }
    // entre o que não cabe e o que tem células a mais ainda pode haver um que sirva
    for (let side = least; many && side < failed && !hopeless(side); side += SIDE_STEP_M) {
      if (areaM2 / side ** 2 > MAX_CELLS) continue
      const now = divideAt(side)
      const no = verdict(now, true)
      if (!no) return climb(now)
      if (no === 'many' || no === 'refused') continue
      possible.push(now)
      break
    }
    // Nenhum serve. Fica o mais pequeno que se faz, e o cartão e o preflight
    // avisam: dos experimentados, ou o que de certeza não dá células a mais (as
    // da área e as do contorno). O pedido, se nenhum tiver plano
    const sure = (perimM + Math.hypot(perimM, 2 * Math.sqrt(MAX_CELLS * areaM2))) / (2 * MAX_CELLS)
    const sides = [0, 10, 20, 30, 50, 80, 120].map((m) => down(sure) + SIDE_STEP_M + m)
    const last = [
      ...possible.reverse().map((d) => () => d),
      ...sides.filter((side) => side < wanted).map((side) => () => divideAt(side)),
    ]
    for (const make of last) {
      const now = make()
      if (now.squares.cells && plans(now)) return { now, why: verdict(now, false), bySight, many }
    }
    return { now: first ?? divideAt(wanted), why, bySight, many }
  }
  const found = squared ?? search()
  const { now, why, bySight = false, many = false } = found
  const cut = bySight && now.side < wanted
  const short = why === 'sight' && many
  const { side, sight, squares } = now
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
  return { mosaic, side, cut, short, squared: found }
}
