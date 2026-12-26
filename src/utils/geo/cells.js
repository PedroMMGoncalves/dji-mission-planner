// As células: o rectângulo e a grelha da âncora, o quadrado de uma bateria e o mosaico.
import * as turf from '@turf/turf'
import { M_PER_DEG_LAT, metersPerDegLon } from '../units.js'
import { CONTROL_PAD_M } from './controlLines.js'
import { stopCostS, turnCostS } from './flightTime.js'
import { ringToPolygon } from './polygon.js'
import { MIN_USABLE_S } from '../../mission/limits/battery.js'
import {
  MIN_SIDE_M,
  SIDE_STEP_M,
  MIN_SIDE_CAP_M,
  MIN_TILE_M,
  MAX_CELLS,
} from '../../mission/limits/division.js'

/**
 * Modo Ponto Central (Âncora): gera um retângulo perfeito centrado em
 * `center`, com `lengthM` ao longo do azimute `orientationDeg` e `widthM`
 * perpendicular. Construído em coordenadas locais (metros) e rodado com
 * turf.transformRotate em torno do centro.
 */
export function rectangleFromAnchor(center, lengthM, widthM, orientationDeg) {
  return rotatedRect(center, -lengthM / 2, -widthM / 2, lengthM / 2, widthM / 2, orientationDeg)
}

/**
 * Rectângulo [x0, y0]–[x1, y1] em metros à volta de `center` (x ao longo do
 * azimute 90°, y para norte), rodado para o azimute `orientationDeg`, em
 * lon/lat. A rotação é feita em METROS no referencial local: rodar em graus
 * com o `transformRotate` esférico do turf, misturado com o referencial
 * plano, dava 498,7 × 504,1 m a um pedido de 500 × 500 (M2-G8).
 */
function rotatedRect(center, x0, y0, x1, y1, orientationDeg) {
  const [lon, lat] = center
  const mLon = metersPerDegLon(lat)
  const phi = ((90 - orientationDeg) * Math.PI) / 180
  const c = Math.cos(phi)
  const s = Math.sin(phi)
  return [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ].map(([x, y]) => [lon + (x * c - y * s) / mLon, lat + (x * s + y * c) / M_PER_DEG_LAT])
}

/**
 * Grelha de blocos: replica o retângulo/quadrado da âncora em `cols` colunas
 * (ao longo do azimute de orientação) × `rows` linhas (perpendicular),
 * centrada no ponto âncora. As células vêm em ordem serpenteante (linha a
 * linha, invertendo o sentido das colunas) para minimizar o reposicionamento
 * entre blocos consecutivos — cada célula é um bloco de voo independente.
 *
 * Devolve { outline, cells }: anel exterior + anéis das células, por ordem de voo.
 */
export function gridFromAnchor(center, lengthM, widthM, orientationDeg, cols, rows) {
  const totalL = lengthM * cols
  const totalW = widthM * rows

  const cells = []
  for (let r = 0; r < rows; r++) {
    const colIdx = Array.from({ length: cols }, (_, c) => c)
    if (r % 2 === 1) colIdx.reverse()
    for (const c of colIdx) {
      const x0 = -totalL / 2 + c * lengthM
      const y0 = -totalW / 2 + r * widthM
      cells.push(rotatedRect(center, x0, y0, x0 + lengthM, y0 + widthM, orientationDeg))
    }
  }

  return {
    outline: rotatedRect(center, -totalL / 2, -totalW / 2, totalL / 2, totalW / 2, orientationDeg),
    cells,
  }
}

/**
 * A área de uma âncora: o rectângulo, ou a grelha com as suas células (null com
 * uma só). null sem centro ou sem lados.
 * @param {any} anchor
 * @returns {{ring: number[][], cells: number[][][]|null}|null}
 */
export function anchorArea(anchor) {
  const { center, length, width, orientation } = anchor ?? {}
  if (!center || !(length > 0) || !(width > 0)) return null
  const cols = Math.max(1, Math.round(anchor.cols))
  const rows = Math.max(1, Math.round(anchor.rows))
  if (!(cols * rows > 1))
    return { ring: rectangleFromAnchor(center, length, width, orientation), cells: null }
  const grid = gridFromAnchor(center, length, width, orientation, cols, rows)
  return { ring: grid.outline, cells: grid.cells }
}

/**
 * Coeficientes do tempo de voo de uma célula de área A e extensão W, com k
 * passagens:  t = k·(a·A + b·W + c) + ta·A + tb·W + tc.
 * Por passagem: A/s de faixas à velocidade v (com as paragens, se as há), as
 * ligações, o prolongamento e uma mudança de linha por faixa. Os termos t*
 * são as linhas perpendiculares, voadas uma só vez: a fiada de amarração
 * (uma, a meio, com a ligação de ~W/2) ou, com `tieEveryM`, as linhas de
 * controlo de um levantamento geofísico (W/T + 1 linhas de W mais o
 * prolongamento e a margem para lá do último cruzamento).
 * `lineChangeS`: o tempo medido por mudança de linha (magnetómetro); sem
 * ele, o custo de uma inversão com paragem. Com o modelo das inversões numa
 * célula de magnetómetro, os voos saíam a 108–182 % do tempo útil (#117).
 */
export function cellTimeCoeffs({
  speed,
  spacingM,
  stopEveryM = 0,
  overshootM = 0,
  tieLine = false,
  tieEveryM = null,
  lineChangeS = null,
}) {
  const v = speed > 0 ? speed : 10
  const s = Math.max(1, spacingM)
  const o = Number.isFinite(overshootM) && overshootM > 0 ? overshootM : 0
  const turnS = Number.isFinite(lineChangeS) && lineChangeS > 0 ? lineChangeS : turnCostS(v)
  const a = 1 / (s * v) + (stopEveryM > 0 ? stopCostS(1, v) / (s * stopEveryM) : 0)
  const b = 2 / v + turnS / s + (2 * o) / (s * v)
  const c = turnS
  if (Number.isFinite(tieEveryM) && tieEveryM > 0) {
    const e = 2 * o + 2 * CONTROL_PAD_M
    return {
      a,
      b,
      c,
      ta: 1 / (tieEveryM * v),
      tb: e / (tieEveryM * v) + turnS / tieEveryM + 1 / v,
      tc: e / v + turnS,
    }
  }
  return { a, b, c, ta: 0, tb: tieLine ? 1.5 / v : 0, tc: tieLine ? (2 * o) / v + turnS : 0 }
}

/**
 * Lado do quadrado que uma bateria consegue voar.
 *
 * Modelo de tempo para um quadrado de lado L com espaçamento s e velocidade v:
 *   nº de faixas   n ≈ L/s + 1
 *   distância      ≈ n·L (faixas) + (n−1)·s (ligações) ≈ L²/s + L + …
 *   tempo          ≈ (L²/s + 2L)/v + n·turnCostS(v)
 * Igualando ao tempo útil T = bateria × (1 − reserva) − trânsito e resolvendo
 * o polinómio quadrático em L:  (1/(s·v))·L² + (1/v + 2/v + T_turn/s)·L … → L.
 * O resultado é limitado por `maxSideM` (ex.: 500 m para conforto VLOS) e
 * arredondado para baixo à dezena de metros.
 */
export function squareSideForBattery({
  batteryMin,
  reservePct = 0, // a aplicação passa o tempo útil, já sem a reserva
  speed,
  spacingM,
  transitS = 0,
  maxSideM = 500,
  passes = 1, // 2 = dupla grelha (crosshatch): o bloco é voado nas duas direções
  // Paragem a cada `stopEveryM` metros ao longo da faixa (foto por waypoint
  // com paragem em todos); 0 = só nos cantos
  stopEveryM = 0,
  // O que a célula voa além do quadrado (M2-G1 da revisão da matemática):
  // cada faixa prolongada `overshootM` para cada lado, a fiada de amarração
  // (uma faixa a meio, perpendicular, só na primeira grelha, com a ligação
  // de ~L/2) e a margem, que alarga a célula bufferPct/100·L/2 de cada lado
  // (bufferDistanceMeters). Sem os contar, um bloco «cheio» com
  // prolongamento de 30 m e fiada voava 112 % do tempo útil.
  overshootM = 0,
  tieLine = false,
  bufferPct = 0,
  // margem em metros do contorno (planArea/useAreaGeometry): cada célula é
  // alargada bufferM de cada lado; tem prioridade sobre bufferPct
  bufferM = null,
  // magnetómetro (#117): linhas de controlo a cada tieEveryM, o tempo medido
  // por mudança de linha e o tempo fixo de cada voo (descolagem e aterragem)
  tieEveryM = null,
  lineChangeS = null,
  fixedS = 0,
}) {
  const k = Math.max(1, passes)
  // o lado voado L' é o do quadrado alargado pela margem; o lado do mosaico
  // é L = L' − 2·bufferM (ou L'/f com a margem em % do lado)
  const bM = Number.isFinite(bufferM) && bufferM > 0 ? bufferM : null
  const f = 1 + (Number.isFinite(bufferPct) && bufferPct > 0 ? bufferPct : 0) / 100
  const fixed = Number.isFinite(fixedS) && fixedS > 0 ? fixedS : 0
  const useful = Math.max(
    MIN_USABLE_S * k,
    batteryMin * 60 * (1 - reservePct / 100) - transitS - fixed,
  )
  // por passagem: L'/s faixas de L' + 2o com L'/e paragens cada (o termo em
  // L'²), as ligações e as viragens (L'), mais uma viragem; a fiada ou as
  // linhas de controlo, uma só vez (cellTimeCoeffs)
  const q = cellTimeCoeffs({
    speed,
    spacingM,
    stopEveryM,
    overshootM,
    tieLine,
    tieEveryM,
    lineChangeS,
  })
  const A = k * q.a + q.ta
  const B = k * q.b + q.tb
  const C = k * q.c + q.tc - useful
  const Lp = (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A)
  const capped = Math.min(bM != null ? Lp - 2 * bM : Lp / f, Math.max(MIN_SIDE_CAP_M, maxSideM))
  return Math.max(MIN_SIDE_M, Math.floor(capped / SIDE_STEP_M) * SIDE_STEP_M)
}

/**
 * Tempo de voo (s) de um quadrado de lado `sideM` com o modelo de
 * squareSideForBattery, invertido: para a dica da grelha dizer «≈ N min com
 * os parâmetros actuais» em vez de «≈ 1 bateria» (M3-U20: um quadrado de
 * 250 m dura 3 min no M3E e 6 no P1, contra 25-32 min úteis).
 * @param {number} sideM lado do quadrado do mosaico
 * @param {Omit<Parameters<typeof squareSideForBattery>[0], 'batteryMin'>} opts os mesmos de
 *   squareSideForBattery, menos a bateria
 */
export function squareFlightTimeS(
  sideM,
  {
    speed,
    spacingM,
    passes = 1,
    stopEveryM = 0,
    overshootM = 0,
    tieLine = false,
    bufferPct = 0,
    bufferM = null,
    tieEveryM = null,
    lineChangeS = null,
  },
) {
  if (!(sideM > 0)) return 0
  const k = Math.max(1, passes)
  const bM = Number.isFinite(bufferM) && bufferM > 0 ? bufferM : null
  const f = 1 + (Number.isFinite(bufferPct) && bufferPct > 0 ? bufferPct : 0) / 100
  const Lp = bM != null ? sideM + 2 * bM : sideM * f
  const q = cellTimeCoeffs({
    speed,
    spacingM,
    stopEveryM,
    overshootM,
    tieLine,
    tieEveryM,
    lineChangeS,
  })
  return k * (q.a * Lp * Lp + q.b * Lp + q.c) + q.ta * Lp * Lp + q.tb * Lp + q.tc
}

/**
 * MOSAICO AUTOMÁTICO: cobre um polígono desenhado com quadrados de lado
 * `sizeM`, alinhados com o azimute `orientationDeg`. As células podem exceder
 * os limites do polígono (mantém-se qualquer célula que o interseta) — o
 * utilizador desativa depois as que não interessam, clicando no mapa.
 *
 * Algoritmo: roda o polígono por −orientação em torno do centróide (células
 * ficam alinhadas aos eixos no referencial rodado), gera a malha centrada na
 * bounding box, filtra por interseção com o polígono e roda as células de
 * volta. A numeração segue ordem serpenteante linha a linha.
 *
 * Devolve [anéis] das células candidatas, ou { error: 'too-many-cells' }.
 */
export function tilePolygonWithSquares(ring, sizeM, orientationDeg, holes = null) {
  if (!ring || ring.length < 3 || !(sizeM >= MIN_TILE_M)) return null
  const poly = ringToPolygon(ring, holes)
  const pivot = turf.centroid(poly).geometry.coordinates
  const rotated = turf.transformRotate(poly, -orientationDeg, { pivot })

  const [minX, minY, maxX, maxY] = turf.bbox(rotated)
  const midLat = (minY + maxY) / 2
  const dLon = sizeM / metersPerDegLon(midLat)
  const dLat = sizeM / M_PER_DEG_LAT

  const cols = Math.max(1, Math.ceil((maxX - minX) / dLon))
  const rows = Math.max(1, Math.ceil((maxY - minY) / dLat))
  if (cols * rows > MAX_CELLS) return { error: 'too-many-cells', count: cols * rows }

  // malha centrada na bbox, para margens simétricas
  const x0 = (minX + maxX) / 2 - (cols * dLon) / 2
  const y0 = (minY + maxY) / 2 - (rows * dLat) / 2

  const cells = []
  for (let r = 0; r < rows; r++) {
    const colIdx = Array.from({ length: cols }, (_, c) => c)
    if (r % 2 === 1) colIdx.reverse()
    for (const c of colIdx) {
      const cx0 = x0 + c * dLon
      const cy0 = y0 + r * dLat
      const cellRing = [
        [cx0, cy0],
        [cx0 + dLon, cy0],
        [cx0 + dLon, cy0 + dLat],
        [cx0, cy0 + dLat],
      ]
      const cellPoly = turf.polygon([[...cellRing, cellRing[0]]])
      if (!turf.booleanIntersects(cellPoly, rotated)) continue
      const back = turf.transformRotate(cellPoly, orientationDeg, { pivot })
      cells.push(back.geometry.coordinates[0].slice(0, 4))
    }
  }
  return cells
}
