// As passagens de uma área e a ordem em que se voam.
import * as turf from '@turf/turf'
import { missingRows } from '../rowGaps.js'
import { countLeaving, findRegions, routeRegions } from '../sweepRoute.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../units.js'
import { anchoredRows, rowsLeft } from './flownRows.js'
import { MIN_WAYPOINT_DIST_M } from '../../mission/limits/terrain.js'
import {
  bufferDistanceMeters,
  extremeVertices,
  insideIntervals,
  insideTester,
  keepHoles,
  largestPart,
  nudgeAway,
  ringToPolygon,
  subtractIntervals,
} from './polygon.js'
import {
  MAX_LINES,
  MIN_SEGMENT_M,
  MIN_STRIP_OVERLAP_M,
  EDGE_BAND_DEG,
  EDGE_NUDGE_DEG,
  MIN_SPACING_M,
  EDGE_INSET_M,
  ON_EDGE_M,
  BESIDE_M,
} from '../../mission/limits/geometry.js'

export { MAX_LINES, MIN_SEGMENT_M, MIN_STRIP_OVERLAP_M } from '../../mission/limits/geometry.js'

/**
 * Junta numa só linha os pedaços seguidos da mesma linha que se tocam: os que
 * têm entre si menos de MIN_WAYPOINT_DIST_M (a linha roça o canto de uma zona, de um
 * buraco ou de uma reentrância), e aqueles cujos prolongamentos acabam no mesmo
 * ponto (#198). Os dois extremos eram waypoints repetidos, que bloqueiam a
 * exportação. O vão já se voava, na ligação ou nos prolongamentos: a linha
 * junta não passa mais perto de uma zona a não sobrevoar do que os dois pedaços.
 * @param {number[][]} segments pedaços [a, b] por ordem; muda-se no lugar
 * @param {number} overshootM
 * @param {(a: number, b: number) => number} lengthM
 */
function joinTouching(segments, overshootM, lengthM) {
  for (let i = segments.length - 1; i > 0; i--) {
    const gapM = lengthM(segments[i - 1][1], segments[i][0])
    if (gapM < MIN_WAYPOINT_DIST_M || Math.abs(gapM - 2 * overshootM) < MIN_WAYPOINT_DIST_M)
      segments.splice(i - 1, 2, [segments[i - 1][0], segments[i][1]])
  }
}

/**
 * Alinhamento global das linhas entre células (grelha/mosaico): calcula um
 * referencial partilhado — pivô, passo em latitude e latitude de referência —
 * a partir do contorno exterior. Todas as células planeadas com este
 * alinhamento posicionam as scanlines em múltiplos exatos do espaçamento
 * relativamente à mesma origem, pelo que as faixas de células adjacentes são
 * colineares e têm continuidade visual e fotogramétrica.
 */
export function computeAlignment(outlineRing, spacingM, angleDeg, holes = null) {
  if (!outlineRing || outlineRing.length < 3 || !(spacingM > MIN_SPACING_M)) return null
  const poly = ringToPolygon(outlineRing)
  const pivot = turf.centroid(poly).geometry.coordinates
  const delta = 90 - angleDeg
  const rotated = turf.transformRotate(poly, delta, { pivot })
  const [minX, minY, , maxY] = turf.bbox(rotated)
  const heightM = turf.distance([minX, minY], [minX, maxY], { units: 'meters' })
  if (!(heightM > 0)) return null
  const latStep = ((maxY - minY) * spacingM) / heightM
  // A régua global é a das faixas do plano único: centradas na caixa do
  // contorno, n = floor(h/s) + 1, com a margem até ao contorno entre 0 e
  // s/2. Com a referência no centróide (o pivô) a faixa exterior de uma
  // célula ficava a (bordo − yRef) mod s do contorno, até um espaçamento
  // inteiro — numa câmara a 70 % o bordo passava de 2 faixas para 1, e num
  // LiDAR abaixo de 50 % ficava um vazio (M2-G2 da revisão da matemática).
  const n = Math.max(1, Math.floor(heightM / spacingM) + 1)
  const yRef = (minY + maxY) / 2 - ((n - 1) / 2) * latStep
  // yMid: o meio da área, para onde se desvia uma faixa que caia sobre a
  // aresta de uma célula (generateFlightLines)
  // area: a área com os buracos, no referencial das faixas, para saber se o
  // lado para onde a faixa se desvia ainda é área
  const area = holes?.length
    ? turf.transformRotate(ringToPolygon(outlineRing, holes), delta, { pivot })
    : rotated
  // extra: as linhas que faltam entre as da régua, vistas na área toda; cada
  // célula voa a parte que lhe cabe
  const extra =
    n > MAX_LINES
      ? []
      : rowsBetween(
          area,
          Array.from({ length: n }, (_, k) => yRef + k * latStep),
          latStep,
        )
  return { pivot, latStep, yRef, yMid: (minY + maxY) / 2, area, extra }
}

/**
 * As linhas que faltam entre as da grelha (missingRows), no referencial das
 * faixas, em graus.
 * @param {any} area Polygon ou MultiPolygon já rodado
 * @param {number[]} ys as linhas da grelha
 * @param {number} latStep o espaçamento
 * @returns {Array<{y: number, x0: number, x1: number}>}
 */
function rowsBetween(area, ys, latStep) {
  const [x0, y0, , y1] = turf.bbox(area)
  const kx = metersPerDegLon((y0 + y1) / 2)
  const rings = area.geometry.coordinates
    .flat(area.geometry.type === 'MultiPolygon' ? 1 : 0)
    .map((r) => r.map(([x, y]) => [(x - x0) * kx, (y - y0) * M_PER_DEG_LAT]))
  const rows = ys.map((y) => (y - y0) * M_PER_DEG_LAT)
  return missingRows(rings, rows, latStep * M_PER_DEG_LAT).map((g) => ({
    y: y0 + g.y / M_PER_DEG_LAT,
    x0: x0 + g.x0 / kx,
    x1: x0 + g.x1 / kx,
  }))
}

/**
 * Os passos 1 a 5: as passagens de uma área e a ordem em que se voam. Devolve
 * o que routePlan precisa para fazer delas um plano, ou null ou { error }.
 * @returns {any}
 */
export function sweepArea(ring, options) {
  const {
    spacingM,
    angleDeg,
    bufferPct,
    // margem em metros, calculada uma vez do contorno (planArea): a mesma
    // com e sem células; tem prioridade sobre bufferPct
    bufferM = null,
    align,
    holes = null,
    // as zonas a não sobrevoar já alargadas (planningArea.strips), que a
    // margem da área não pode voltar a cobrir
    avoid = null,
    // os pedaços de uma linha que se tocam (joinTouching)
    overshootM = 0,
    // os voos fixos (fixedFlights.js): só se planeia o que falta, na grelha deles
    flown = null,
  } = options
  if (!ring || ring.length < 3 || !(spacingM > MIN_SPACING_M)) return null

  // Buracos (anéis interiores importados): entram no polígono, pelo que a
  // intersecção das linhas de varrimento e o teste do ponto médio os
  // excluem por construção — as faixas partem-se à volta deles e a ligação
  // atravessa-os como trânsito.
  const basePoly = ringToPolygon(ring, holes)

  // 1) Buffer exterior (Polygon ou MultiPolygon, consoante o turf)
  let area = /** @type {any} */ (basePoly)
  const bufferDistM =
    Number.isFinite(bufferM) && bufferM > 0
      ? bufferM
      : bufferPct > 0
        ? bufferDistanceMeters(basePoly, bufferPct)
        : 0
  if (bufferDistM > 0) {
    const buffered = turf.buffer(basePoly, bufferDistM, { units: 'meters' })
    if (buffered) area = keepHoles(buffered, holes)
    // a margem não volta a cobrir uma zona a não sobrevoar que, junto ao
    // contorno, passou a recorte em vez de buraco (#143)
    if (avoid?.length) area = largestPart(keepHoles(area, avoid))
  }

  // 2) Rodar a área para o referencial das linhas. Com `align`, o pivô é
  //    partilhado por todas as células para garantir faixas colineares.
  const pivot = align?.pivot ?? flown?.frame.pivot ?? turf.centroid(area).geometry.coordinates
  const delta = 90 - angleDeg
  const rotated = turf.transformRotate(area, delta, { pivot })

  const [minX, minY, maxX, maxY] = turf.bbox(rotated)
  const heightM = turf.distance([minX, minY], [minX, maxY], { units: 'meters' })
  if (!(heightM > 0)) return null

  // 3) Posições das scanlines: centradas na bbox (área única) ou em múltiplos
  //    exatos do espaçamento a partir da referência global (células alinhadas)
  let ys
  // por fila, o filtro dos troços (só nas filas desviadas para o lado de fora)
  let rowKeep = null
  // e a outra fila da mesma linha, do lado do meio
  let rowTwin = null
  /** As linhas que faltam entre as da grelha: a altura e o filtro dos troços.
   * @type {Array<{y: number, clip: (xa: number, xb: number) => number[][]}>} */
  let between = []
  let onlyFallback = false
  const latStep = align?.latStep ?? flown?.frame.latStep ?? ((maxY - minY) * spacingM) / heightM
  if (align) {
    // Recuo mínimo para uma passagem nunca coincidir com a aresta da célula
    // (intersecção degenerada, ponto médio na fronteira): 0.1 m ou 10% da
    // altura da célula, o que for menor.
    const insetDeg = Math.min(EDGE_INSET_M / M_PER_DEG_LAT, (maxY - minY) * 0.1)
    // Um múltiplo global que caia sobre uma aresta da célula (o topo, a
    // base, a aresta interior de uma célula em L ou de um buraco) é desviado
    // 0,6 m para o lado do meio da ÁREA. O sentido depende só da régua
    // global, por isso as duas células que partilham a aresta desviam-no
    // para o mesmo lado e o troço fica numa só: nem voado duas vezes, nem
    // perdido, e a faixa do bordo da área fica na célula do bordo (#118). A
    // tolerância de 0,4 m cobre o que a rotação esférica do turf tira à
    // igualdade quando o rumo não é o das células. O intervalo semi-aberto
    // que aqui estava só servia a aresta de cima de células rectangulares.
    // Quando a aresta é o limite da área (um contorno côncavo, um buraco) e
    // o lado do meio fica fora dela, a célula voa o outro lado: só os troços
    // cujo lado do meio não é área, que os restantes são da célula vizinha.
    const tolDeg = Math.min(ON_EDGE_M / M_PER_DEG_LAT, (maxY - minY) * 0.2)
    const shiftDeg = Math.min(BESIDE_M / M_PER_DEG_LAT, (maxY - minY) * 0.3)
    const edgeYs = []
    turf.coordEach(rotated, (c) => edgeYs.push(c[1]))
    const yMid = Number.isFinite(align.yMid) ? align.yMid : (minY + maxY) / 2
    const kMin = Math.ceil((minY - tolDeg - align.yRef) / align.latStep)
    const kMax = Math.floor((maxY + tolDeg - align.yRef) / align.latStep)
    const within = (y) => y > minY && y < maxY
    /** As filas de uma linha da régua nesta célula: [y, filtro dos troços, a do lado do meio]. */
    const rowsAt = (yk) => {
      if (!edgeYs.some((v) => Math.abs(v - yk) <= tolDeg)) return within(yk) ? [[yk, null]] : []
      const inside = []
      const d = yk >= yMid ? -shiftDeg : shiftDeg
      if (within(yk + d)) inside.push([yk + d, null])
      if (align.area && within(yk - d)) {
        const yA = yk + d
        // os intervalos de x em que o lado do meio é área, uma vez por fila
        let taken = null
        inside.push([
          yk - d,
          (xa, xb) => {
            taken ??= insideIntervals(align.area, yA)
            return subtractIntervals([xa, xb], taken)
          },
          inside[0] ?? null,
        ])
      }
      return inside
    }
    const inside = Array.from(
      { length: Math.max(0, kMax - kMin + 1) },
      (_, i) => align.yRef + (kMin + i) * align.latStep,
    ).flatMap(rowsAt)
    inside.sort((a, b) => a[0] - b[0])
    rowKeep = inside.map((r) => r[1])
    rowTwin = inside.map((r) => (r[2] ? inside.indexOf(r[2]) : -1))
    between = (align.extra ?? []).flatMap((g) =>
      rowsAt(g.y).map(([y, keep]) => ({
        y,
        clip: (xa, xb) => {
          const [a, b] = [Math.max(xa, g.x0), Math.min(xb, g.x1)]
          if (b <= a) return []
          return keep ? keep(a, b) : [[a, b]]
        },
      })),
    )
    onlyFallback = inside.length === 0
    if (onlyFallback) {
      rowKeep = [null]
      // Célula mais estreita que o espaçamento: nenhum múltiplo global cai no
      // seu intervalo, logo a linha global mais próxima do centro fica, por
      // definição, FORA da célula — usá-la tal e qual deixava todas as filas
      // vazias e a célula sem cobertura (A1). Fixa-se essa linha ao bordo da
      // célula mais próximo da régua global, com um recuo mínimo para não
      // coincidir com a aresta (intersecção degenerada). Compromisso: o
      // desvio lateral face às células vizinhas é o menor possível
      // (≤ latStep/2, 10 m na geometria do caso de teste) e a sobreposição
      // lateral das passagens globais adjacentes cobre-o folgadamente; a
      // colinearidade mantém-se sempre que um múltiplo cai dentro da célula.
      const k = Math.round(((minY + maxY) / 2 - align.yRef) / align.latStep)
      const yGlobal = align.yRef + k * align.latStep
      ys = [Math.min(maxY - insetDeg, Math.max(minY + insetDeg, yGlobal))]
    } else {
      ys = inside.map((r) => r[0])
    }
  } else {
    const nLines = Math.max(1, Math.floor(heightM / spacingM) + 1)
    if (nLines > MAX_LINES) return { error: 'too-many-lines', nLines }
    const y0 = (minY + maxY) / 2 - ((nLines - 1) / 2) * latStep
    ys = flown
      ? anchoredRows(minY, maxY, flown.frame)
      : Array.from({ length: nLines }, (_, i) => y0 + i * latStep)
    between = rowsBetween(rotated, ys, latStep).map(({ y, x0, x1 }) => ({
      y,
      clip: (xa, xb) =>
        Math.min(xb, x1) > Math.max(xa, x0) ? [[Math.max(xa, x0), Math.min(xb, x1)]] : [],
    }))
  }
  // a altura da primeira linha, antes de se desviar de um vértice
  const yRef = ys[0]
  const nRows = ys.length + between.length
  if (nRows > MAX_LINES) return { error: 'too-many-lines', nLines: nRows }

  // 3b) Uma fila a menos de ~1 m da aresta de cima ou de baixo da área
  //     rodada é fixada imediatamente para dentro de TODOS os vértices dessa
  //     banda. A rotação esférica do turf deixa uma aresta «horizontal» com
  //     as pontas a alturas diferentes (1 mm num quadrado de 200 m, 28 cm
  //     num de 3 km), e uma fila que caísse nessa banda cortava a aresta a
  //     meio: num quadrado de 200 m a 20 m, com as faixas paralelas às
  //     arestas, as duas faixas da borda saíam com 100 m em vez de 200 e
  //     deixavam meia faixa por cobrir em cada canto.
  const vertexAllYs = []
  turf.coordEach(rotated, (c) => vertexAllYs.push(c[1]))
  const topYs = vertexAllYs.filter((v) => v >= maxY - EDGE_BAND_DEG)
  const bottomYs = vertexAllYs.filter((v) => v <= minY + EDGE_BAND_DEG)
  ys = ys.map((y) => {
    if (y >= maxY - EDGE_BAND_DEG && topYs.length)
      return Math.min(y, Math.min(...topYs) - EDGE_NUDGE_DEG)
    if (y <= minY + EDGE_BAND_DEG && bottomYs.length)
      return Math.max(y, Math.max(...bottomYs) + EDGE_NUDGE_DEG)
    return y
  })

  const padX = (maxX - minX) * 0.1 + 1e-6

  // 4) Interseção e emparelhamento dos cruzamentos. Cada linha vira
  //    [y, [[xLo, xHi], ...]] — as linhas vazias também entram, porque um
  //    vão a toda a largura quebra a conectividade entre strips.
  //    Uma linha que passe exactamente num vértice funde os dois
  //    cruzamentos num só, quebra a paridade e o resto da fila desaparecia
  //    sem erro (M2-G4): desloca-se 1e-8° (~1 mm).
  const vertexYs = extremeVertices(rotated, 1).map((p) => p[1])
  /** Os troços de uma linha, com o filtro da sua fila. */
  const rowAt = (y, clip) => {
    const scanline = turf.lineString([
      [minX - padX, y],
      [maxX + padX, y],
    ])

    const crossings = turf
      .lineIntersect(scanline, rotated)
      .features.map((f) => f.geometry.coordinates[0])
      .sort((a, b) => a - b)
      .filter((x, idx, arr) => idx === 0 || x - arr[idx - 1] > 1e-10)

    const segments = []
    let k = 0
    while (k < crossings.length - 1) {
      const xa = crossings[k]
      const xb = crossings[k + 1]
      const mid = turf.point([(xa + xb) / 2, y])
      if (turf.booleanPointInPolygon(mid, rotated)) {
        const lenM = turf.distance([xa, y], [xb, y], { units: 'meters' })
        for (const [pa, pb] of clip ? clip(xa, xb) : [[xa, xb]]) {
          const pieceM = clip ? turf.distance([pa, y], [pb, y], { units: 'meters' }) : lenM
          if (pieceM >= MIN_SEGMENT_M) segments.push([pa, pb])
        }
        k += 2
      } else {
        k += 1
      }
    }
    joinTouching(segments, overshootM, (a, b) => turf.distance([a, y], [b, y], { units: 'meters' }))
    return /** @type {[number, any[]]} */ ([y, segments])
  }
  let extras = nudgeAway(
    between.map((g) => g.y),
    vertexYs,
  )
    .map((y, i) => rowAt(y, between[i].clip))
    .filter(([, segs]) => segs.length > 0)
  let grid = nudgeAway(ys, vertexYs).map((y, i) => rowAt(y, rowKeep?.[i] ?? null))
  // As duas filas da mesma linha, uma de cada lado de uma aresta, ficam a 1,2 m;
  // a banda de cima (3b) chegava a encostar a do meio à outra, e o mesmo troço
  // voava-se duas vezes, com extremos a menos de meio metro. A de fora fica só
  // com o que a do meio não voa, a 1 m dela
  const aside = 1 / metersPerDegLon((minY + maxY) / 2)
  grid.forEach((row, i) => {
    const twin = grid[rowTwin?.[i] ?? -1]
    if (!twin || Math.abs(twin[0] - row[0]) * M_PER_DEG_LAT >= 1) return
    const flown = twin[1].map(([a, b]) => [a - aside, b + aside])
    row[1] = row[1]
      .flatMap((seg) => subtractIntervals(seg, flown))
      .filter(([a, b]) => b - a >= MIN_SEGMENT_M * aside)
  })
  // a linha ao bordo de uma célula sem nenhuma da régua só faz falta se ela não
  // tiver outra
  if (extras.length && onlyFallback) grid = []

  let seams = null
  if (flown)
    ({ grid, extras, seams } = rowsLeft({ grid, extras }, flown, {
      ...{ pivot, delta, latStep },
      midLat: flown.frame.midLat,
    }))

  if (!extras.length && grid.every(([, segs]) => segs.length === 0)) return null

  // 5) Ordenação côncava-segura (T3.1): decomposição celular boustrophedon
  //    (ver sweepRoute.js). As strips contíguas viram células; a rota visita
  //    as células em ordem de grafo, pelo que as ligações entre passagens
  //    ficam dentro da área sempre que há por onde, e são as mais curtas.
  const midLatRot = (minY + maxY) / 2
  // as ligações entre células têm de ficar dentro da área (M2-G3); com 1 m
  // de folga, porque os extremos das faixas estão exactamente na fronteira
  // e uma ligação ao longo dela é legítima
  const linkArea = insideTester(turf.buffer(rotated, 1, { units: 'meters' }) ?? rotated)
  const routing = {
    xScale: metersPerDegLon(midLatRot) / M_PER_DEG_LAT,
    minOverlap: MIN_STRIP_OVERLAP_M / metersPerDegLon(midLatRot),
    inside: ([x, y]) => linkArea(x, y),
  }
  const bounds = [minX, minY, maxX, maxY]
  const { route, regionCount } = routeRows(grid, extras, routing, latStep)
  return {
    area,
    basePoly,
    rotated,
    pivot,
    delta,
    grid,
    extras,
    // as linhas de controlo cruzam-nas a todas
    rows: allRows(grid, extras),
    latStep,
    midLatRot,
    bounds,
    route,
    routing,
    regionCount,
    // o que se partilha com os voos fixos, para o controlo (columnsLeft)
    seams,
    yRef,
  }
}

/** Todas as linhas por ordem: as da grelha e as acrescentadas entre elas. */
const allRows = (grid, extras) =>
  extras.length ? [...grid, ...extras].sort((a, b) => a[0] - b[0]) : grid

/**
 * A rota pelas linhas da grelha e pelas acrescentadas entre duas delas. Cada uma
 * destas é uma região sua, que se voa onde der menos ligação: na decomposição,
 * um troço a meio de duas linhas compridas parte a serpentina. Quando lhes fica
 * ao lado (numa ponta aguda), parti-la é melhor do que lá voltar no fim: fica a
 * rota com menos ligações fora da área e, em empate, a mais curta.
 * @param {Array<[number, any[]]>} grid
 * @param {Array<[number, any[]]>} extras
 * @param {any} routing
 * @param {number} step o espaçamento, na unidade de y
 */
export function routeRows(grid, extras, routing, step) {
  const regions = findRegions(grid, routing)
  if (!extras.length) return { route: routeRegions(regions, routing), regionCount: regions.length }
  const y0 = (grid[0] ?? extras[0])[0]
  for (const [y, segs] of extras)
    for (const [x0, x1] of segs)
      regions.push({
        id: regions.length,
        passes: [{ row: (y - y0) / step, y, x0, x1 }],
        touches: new Set(),
      })
  const woven = findRegions(allRows(grid, extras), routing)
  const linksM = (legs) =>
    legs.reduce((sum, { y, from }, i) => {
      if (i === 0) return 0
      const last = legs[i - 1]
      return sum + Math.hypot((from - last.to) * routing.xScale, y - last.y)
    }, 0)
  return [regions, woven]
    .map((list) => {
      const route = routeRegions(list, routing)
      return {
        route,
        regionCount: list.length,
        bad: countLeaving(route, routing),
        linksM: linksM(route),
      }
    })
    .reduce((a, b) => (b.bad < a.bad || (b.bad === a.bad && b.linksM < a.linksM) ? b : a))
}

/**
 * As outras rotas pelas mesmas passagens, a começar noutros extremos (#200):
 * a do plano com cada passagem no sentido contrário e, com a área em várias
 * regiões, a que a procura dá ao espelho. Uma rota com mais ligações fora da
 * área do que a do plano não conta.
 */
export function otherRoutes({ grid, extras, latStep, route, routing, regionCount }) {
  const leaving = countLeaving(route, routing)
  const swap = (leg) => ({ ...leg, from: leg.to, to: leg.from })
  const routes = [route.map(swap)]
  if (regionCount > 1) {
    const mirror = (rows) =>
      rows.map(([y, segs]) => [y, segs.map(([xa, xb]) => [-xb, -xa]).reverse()])
    const inside = ([x, y]) => routing.inside([-x, y])
    const { route: legs } = routeRows(mirror(grid), mirror(extras), { ...routing, inside }, latStep)
    routes.push(legs.map((leg) => ({ ...leg, from: -leg.from, to: -leg.to })))
  }
  return routes.filter((r) => countLeaving(r, routing) <= leaving)
}
