// As linhas de voo de uma grelha: o plano das passagens de uma área.
import * as turf from '@turf/turf'
import { M_PER_DEG_LAT, metersPerDegLon } from '../units.js'
import {
  CONTROL_END_MARGIN_M,
  CONTROL_JOIN_M,
  CONTROL_MIN_M,
  CONTROL_PAD_M,
  CONTROL_SAME_COLUMN_M,
  CONTROL_SEP_M,
  extraControlColumns,
  joinControls,
  startAwayFrom,
} from './controlLines.js'
import { stripRouteStats } from './flightTime.js'
import { anchoredPositions, columnsLeft } from './flownRows.js'
import { insidePart, linksOutsideM, MIN_INSIDE_GAIN_M, nearArea } from './insideLinks.js'
import { insideAny, photoPass } from './photoSteps.js'
import { longEnough, separatePlan } from './separate.js'
import { extremeVertices, nudgeAway, ringToPolygon } from './polygon.js'
import { MAX_LINES, MIN_SEGMENT_M, routeRows, sweepArea } from './sweep.js'
import { passPoints, triggerMaxLinkM } from './waypoints.js'
import {
  CONTROL_JOIN_EPS_M,
  TIE_EXTRA_FRAC,
  TIE_MARGIN_MAX_K,
} from '../../mission/limits/controlLines.js'
import { MIN_WAYPOINT_DIST_M } from '../../mission/limits/terrain.js'

/**
 * ALGORITMO DE GERAÇÃO DA GRELHA DE VOO
 * -------------------------------------
 * 1. Aplica o buffer exterior (turf.buffer) se pct > 0.
 * 2. Roda a área por (90° − ângulo) em torno do centróide (turf.transformRotate),
 *    de modo a que as futuras linhas de voo fiquem horizontais no referencial rodado.
 * 3. Gera "scanlines" horizontais espaçadas de `spacingM`, centradas verticalmente
 *    na bounding box da área rodada.
 *    Onde a área é estreita e fica sem linha entre duas delas, acrescenta um
 *    troço a meio (rowGaps.js).
 * 4. Interseta cada scanline com o polígono (turf.lineIntersect), ordena os pontos
 *    de cruzamento por longitude e empareha-os; o ponto médio de cada par é testado
 *    com turf.booleanPointInPolygon para reter apenas os troços interiores
 *    (funciona também com polígonos côncavos → várias faixas por linha).
 * 5. Ordena as passagens com decomposição celular boustrophedon (Choset &
 *    Pignon 1998; ver sweepRoute.js): strips contíguas viram células visitadas
 *    em ordem de grafo, cada célula em ziguezague — num polígono convexo é a
 *    serpentina clássica; num côncavo as ligações nunca atravessam os vãos.
 * 6. Roda tudo de volta pelo ângulo simétrico, em torno do mesmo pivô.
 *
 * Devolve { area, lines, waypoints, stats } ou { error }.
 */
export function generateFlightLines(ring, options) {
  const sweep = sweepArea(ring, options)
  return !sweep || sweep.error ? sweep : linkedPlan(sweep, options)
}

/**
 * O plano com a rota que deixa as ligações dentro da área, também a que vem da
 * grelha anterior (`startFrom`) e a que leva às linhas de controlo ou à fiada de
 * amarração. A rota escolhe-se sem elas; quando alguma sai da área, procura-se
 * outra que comece ou acabe do lado certo. Só com `insideLinks`, isto é, numa
 * célula: um voo que é uma fatia da rota mudava de linhas com ela.
 * @param {any} sweep
 * @param {any} options `startFrom`: o fim útil da grelha anterior, [lon, lat]
 */
function linkedPlan(sweep, options) {
  const { startFrom = null, insideLinks = false } = options
  const { grid, extras, routing, latStep, pivot, delta, area } = sweep
  const turned = (p) => turf.transformRotate(turf.point(p), delta, { pivot }).geometry.coordinates
  const from = startFrom ? turned(startFrom) : null
  const route = from ? routeRows(grid, extras, { ...routing, from }, latStep).route : sweep.route
  const plan = /** @type {any} */ (routePlan(sweep, route, options))
  if (!insideLinks || plan.error || !(plan.tieStartLine > 0)) return plan
  const inside = nearArea(area)
  const outM = linksOutsideM(plan.lines, inside)
  if (outM < MIN_INSIDE_GAIN_M) return plan
  // as perpendiculares voam-se a partir da primeira coluna ou da última
  const ties = plan.lines.slice(plan.tieStartLine).flatMap((l) => insidePart(l, inside).map(turned))
  const xs = ties.map((p) => p[0])
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)]
  const tol = MIN_SEGMENT_M / metersPerDegLon(pivot[1])
  const to = ties.filter(([x]) => x - x0 < tol || x1 - x < tol)
  const other = routeRows(grid, extras, { ...routing, from, to }, latStep).route
  const alt = /** @type {any} */ (routePlan(sweep, other, options))
  return linksOutsideM(alt.lines, inside) < outM - MIN_INSIDE_GAIN_M ? alt : plan
}

/** O plano das passagens de uma área pela ordem e nos sentidos de `route`. */
export function routePlan(sweep, route, options) {
  const { area, basePoly, rotated, pivot, delta, rows, latStep, midLatRot } = sweep
  const [minX, minY, maxX, maxY] = sweep.bounds
  const {
    spacingM,
    photoIntervalM,
    speed,
    overshootM = 0,
    tieLine = false,
    // linhas de controlo: com `tieLine`, uma fiada perpendicular a cada
    // `tieEveryM` metros ao longo das faixas, centradas na área; null = uma
    // só, a meio
    tieEveryM = null,
    // com linhas de controlo a intervalos: os troços a mais, fora da malha, para
    // as linhas que ficam com menos de dois cruzamentos (extraControlColumns)
    tieCorners = true,
    photoMode = 'distance',
    // 'corners' | 'all': paragem só nos cantos das faixas, ou em todos os
    // waypoints (só muda o tempo; os pontos de passagem são da exportação)
    waypointStops = 'corners',
    // tempo medido por mudança de linha (measuredLinesTimeS); null = o
    // modelo das inversões com paragem
    lineChangeS = null,
    // anéis em que nenhuma linha pode entrar (as zonas a não sobrevoar com a
    // sua margem, src/mission/noFly.js): limitam o prolongamento que dá às
    // linhas de controlo o comprimento mínimo
    keepOut = null,
    // LiDAR que grava a nuvem de pontos (a L3, #77): o início e o fim útil
    // de cada linha passam a waypoints, marcados para as acções de gravação
    // (perWaypoint { pointCloud: 'start' | 'end' }), como na rota do Pilot 2
    coreMarks = false,
    // e o maior troço (m) sem uma calibração do IMU: acima dele a linha leva
    // paragens a passos iguais ({ pointCloud: 'calibrate' }, #156)
    coreBreakM = null,
    // foto por waypoint: o menor passo que a câmara acompanha sem parar (photoPass)
    minPhotoStepM = 0,
    // os voos fixos: o controlo fica na malha deles e só cruza o que falta voar
    flown = null,
  } = options
  // B: foto por waypoint só com intervalo válido; caso contrário o modo é o
  // de distância (sem densificação, sem acções por waypoint)
  const perWaypointPhotos = photoMode === 'waypoint' && photoIntervalM > 0

  const routePts = route.flatMap(({ y, from, to }) => [
    [from, y],
    [to, y],
  ])

  // Overshoot (T2.2): cada passagem é prolongada nos dois extremos ao longo
  // da direção de voo, já com o sentido escolhido pela rota — as viragens
  // ficam fora da área e os dados dentro dela são captados estáveis.
  const serpentine = []
  // B: núcleo (sem overshoot) de cada passagem, no referencial rodado — é o
  // troço densificado com fotos no modo foto-por-waypoint
  const cores = []
  for (let k = 0; k + 1 < routePts.length; k += 2) {
    let a = routePts[k]
    let b = routePts[k + 1]
    cores.push([a, b])
    if (overshootM > 0) {
      const dxOver = overshootM / metersPerDegLon(a[1])
      if (a[0] <= b[0]) {
        a = [a[0] - dxOver, a[1]]
        b = [b[0] + dxOver, b[1]]
      } else {
        a = [a[0] + dxOver, a[1]]
        b = [b[0] - dxOver, b[1]]
      }
    }
    serpentine.push([a, b])
  }

  // 5b) Fiada de amarração perpendicular (T2.3): uma passagem extra a meio
  // do bloco, perpendicular às faixas (vertical no referencial rodado) e
  // voada em último lugar — cruza todas as fiadas para o ajuste de strips
  // LiDAR no pós-processamento. Recebe o mesmo overshoot das faixas.
  // Com `tieEveryM` são várias (linhas de controlo de um levantamento
  // geofísico): uma a cada `tieEveryM` metros, centradas na largura da
  // área e até às pontas (nenhuma a mais de 0,55 do intervalo da primeira ou
  // da última, #180), voadas em serpentina a partir da mais próxima do fim
  // das faixas.
  let tieStartLine = null
  if (tieLine) {
    const xC = (minX + maxX) / 2
    let xsTie = [xC]
    // a malha das linhas de controlo, para os troços acrescentados (#180)
    let tieGrid = null
    if (Number.isFinite(tieEveryM) && tieEveryM > 0) {
      const widthM = turf.distance([minX, midLatRot], [maxX, midLatRot], { units: 'meters' })
      // um décimo de intervalo de folga: uma linha de controlo em cima da
      // ponta da área não cruzava nada
      const nTie = Math.max(1, Math.ceil(widthM / tieEveryM - TIE_EXTRA_FRAC))
      if (nTie > MAX_LINES) return { error: 'too-many-lines', nLines: nTie }
      const stepX = tieEveryM / metersPerDegLon(flown?.frame.midLat ?? midLatRot)
      xsTie = flown
        ? anchoredPositions(minX, maxX, flown.frame.xRef, stepX, TIE_MARGIN_MAX_K)
        : Array.from({ length: nTie }, (_, i) => xC + (i - (nTie - 1) / 2) * stepX)
      tieGrid = { x0: flown?.frame.xRef ?? xsTie[0], step: stepX }
    }
    xsTie = nudgeAway(
      xsTie,
      extremeVertices(rotated, 0).map((p) => p[0]),
    )
    const padY = (maxY - minY) * 0.1 + 1e-6
    const dyOver = overshootM > 0 ? overshootM / M_PER_DEG_LAT : 0
    const columns = xsTie.map((xTie) => {
      const vline = turf.lineString([
        [xTie, minY - padY],
        [xTie, maxY + padY],
      ])
      const yCross = turf
        .lineIntersect(vline, rotated)
        .features.map((f) => f.geometry.coordinates[1])
        .sort((a, b) => a - b)
        .filter((v, idx, arr) => idx === 0 || v - arr[idx - 1] > 1e-10)
      const tieSegs = []
      let q = 0
      while (q < yCross.length - 1) {
        const ya = yCross[q]
        const yb = yCross[q + 1]
        const midTie = turf.point([xTie, (ya + yb) / 2])
        if (turf.booleanPointInPolygon(midTie, rotated)) {
          const lenM = turf.distance([xTie, ya], [xTie, yb], { units: 'meters' })
          if (lenM >= MIN_SEGMENT_M) {
            tieSegs.push({
              ext: [
                [xTie, ya - dyOver],
                [xTie, yb + dyOver],
              ],
              core: [
                [xTie, ya],
                [xTie, yb],
              ],
            })
          }
          q += 2
        } else {
          q += 1
        }
      }
      return tieSegs
    })
    // Com linhas de controlo a intervalos (#91, #102), cada troço é o que o
    // processamento aceita: cruza duas linhas ou mais, o seu troço útil
    // passa CONTROL_PAD_M para lá da primeira e da última linha que
    // cruza (a janela do ajuste no cruzamento), e tem CONTROL_MIN_M ou mais.
    // Os que não cruzam duas linhas não se voam. Sobre as linhas que ficam
    // com menos de dois cruzamentos acrescentam-se troços (extraControlColumns),
    // com `tieCorners`; sem ele a malha é só a regular.
    let cols = xsTie.map((x, i) => ({ x, segs: columns[i] }))
    if (Number.isFinite(tieEveryM) && tieEveryM > 0 && rows.length > 1) {
      const perM = 1 / metersPerDegLon(midLatRot)
      const mX = CONTROL_END_MARGIN_M * perM
      const dyM = CONTROL_PAD_M / M_PER_DEG_LAT
      const minLenY = CONTROL_MIN_M / M_PER_DEG_LAT
      // os intervalos de y que cada anel a evitar ocupa na coluna x
      const keepRings = (keepOut ?? [])
        .filter((r) => Array.isArray(r) && r.length >= 3)
        .map(
          (r) => turf.transformRotate(ringToPolygon(r), delta, { pivot }).geometry.coordinates[0],
        )
      const blocked = (x) => {
        const out = []
        for (const r of keepRings) {
          const cuts = []
          for (let i = 0; i + 1 < r.length; i++) {
            const [x1, y1] = r[i]
            const [x2, y2] = r[i + 1]
            if (x1 > x !== x2 > x) cuts.push(y1 + ((x - x1) * (y2 - y1)) / (x2 - x1))
          }
          cuts.sort((p, q) => p - q)
          for (let i = 0; i + 1 < cuts.length; i += 2) out.push([cuts[i], cuts[i + 1]])
        }
        return out
      }
      // rowA e rowB: a primeira e a última linha que o troço cruza
      const seg = (x, ya, yb, rowA = ya, rowB = yb) => {
        const pad = Math.max(0, (minLenY - (yb - ya)) / 2)
        let a = ya - pad
        let b = yb + pad
        let lo = a - dyOver
        let hi = b + dyOver
        // o prolongamento pára no anel a evitar, e o troço útil recua com ele
        for (const [u, v] of blocked(x)) {
          if (u >= rowB && u < hi) hi = u
          if (v <= rowA && v > lo) lo = v
        }
        a = Math.max(a, Math.min(rowA, lo + dyOver))
        b = Math.min(b, Math.max(rowB, hi - dyOver))
        return {
          ext: [
            [x, Math.min(a, lo)],
            [x, Math.max(b, hi)],
          ],
          core: [
            [x, a],
            [x, b],
          ],
        }
      }
      const kept = []
      const regular = []
      if (flown) {
        const left = { ...{ flown, seams: sweep.seams, pivot, delta, latStep } }
        for (const { x, runs } of columnsLeft(rows, xsTie, {
          ...left,
          midLat: flown.frame.midLat,
        })) {
          kept.push({ x, segs: runs.map(([y0, y1]) => seg(x, y0 - dyM, y1 + dyM, y0, y1)) })
          for (const [ya, yb] of runs) regular.push({ x, ya, yb })
        }
      }
      for (const c of flown ? [] : cols) {
        const segs = []
        for (const t of c.segs) {
          const ya = t.core[0][1]
          const yb = t.core[1][1]
          const ys = rows
            .filter(
              ([y, list]) =>
                y >= ya - 1e-12 &&
                y <= yb + 1e-12 &&
                list.some(([xa, xb]) => c.x >= xa + mX && c.x <= xb - mX),
            )
            .map(([y]) => y)
          if (ys.length < 2) continue
          const y0 = Math.min(...ys)
          const y1 = Math.max(...ys)
          // (com a primeira e a última linha: sem elas o prolongamento não
          // via a zona a evitar encostada ao troço, #154)
          segs.push(seg(c.x, Math.min(ya, y0 - dyM), Math.max(yb, y1 + dyM), y0, y1))
          regular.push({ x: c.x, ya: y0, yb: y1 })
        }
        kept.push({ x: c.x, segs })
      }
      cols = kept
      const barrier = keepRings.length
        ? (x, y0, y1) => blocked(x).some(([u, v]) => v > y0 && u < y1)
        : null
      const extra = tieCorners
        ? extraControlColumns(rows, regular, {
            minLen: CONTROL_MIN_M * perM,
            endMargin: mX,
            minSep: CONTROL_SEP_M * perM,
            grid: tieGrid,
            barrier,
            tail: dyM + dyOver,
          })
        : []
      for (const c of extra) {
        const pad = Math.max(latStep / 2, dyM)
        cols.push({ x: c.x, segs: [seg(c.x, c.ya - pad, c.yb + pad, c.ya, c.yb)] })
      }
      // os troços da mesma coluna que se tocam voam-se num só (#198)
      const joined = joinControls(
        cols.flatMap((c) =>
          c.segs.map((s) => ({ x: c.x, lo: s.ext[0][1], hi: s.ext[1][1], seg: s })),
        ),
        {
          xTol: CONTROL_SAME_COLUMN_M * perM,
          gap: CONTROL_JOIN_M / M_PER_DEG_LAT,
          eps: CONTROL_JOIN_EPS_M / M_PER_DEG_LAT,
          barrier,
        },
      )
      /** @type {Map<number, any[]>} */
      const byX = new Map()
      for (const { x, lo, hi, parts } of joined) {
        const core = [
          [x, Math.min(...parts.map((p) => p.seg.core[0][1]))],
          [x, Math.max(...parts.map((p) => p.seg.core[1][1]))],
        ]
        const ext = [
          [x, lo],
          [x, hi],
        ]
        byX.set(x, [...(byX.get(x) ?? []), parts.length === 1 ? parts[0].seg : { ext, core }])
      }
      cols = [...byX].map(([x, segs]) => ({ x, segs })).sort((a, b) => a.x - b.x)
    }
    columns.length = 0
    columns.push(...cols.map((c) => c.segs))
    if (columns.some((c) => c.length > 0)) {
      tieStartLine = serpentine.length
      // começa na coluna e no extremo mais próximos do fim da última faixa
      const last = serpentine.length > 0 ? serpentine[serpentine.length - 1][1] : [minX, minY]
      if (Math.abs(last[0] - cols[cols.length - 1].x) < Math.abs(last[0] - cols[0].x))
        columns.reverse()
      let down = Math.abs(last[1] - maxY) < Math.abs(last[1] - minY)
      // O extremo pode calhar onde acaba a última linha (a fiada passa a meio da
      // célula, e uma linha cortada por uma zona também pode acabar aí). O troço
      // útil começa com ele: sem prolongamento, são o mesmo waypoint
      const add = (ext, core) => {
        const end = serpentine[serpentine.length - 1]?.[1]
        const seg = startAwayFrom(end, ext, overshootM, tieEveryM > 0 ? CONTROL_MIN_M : 0)
        const dy = seg[0][1] - ext[0][1]
        serpentine.push(seg)
        cores.push(dy === 0 ? core : [[core[0][0], core[0][1] + dy], core[1]])
      }
      for (const tieSegs of columns) {
        if (tieSegs.length === 0) continue
        if (down) {
          ;[...tieSegs].reverse().forEach((s) => {
            add([s.ext[1], s.ext[0]], [s.core[1], s.core[0]])
          })
        } else {
          tieSegs.forEach((s) => {
            add(s.ext, s.core)
          })
        }
        down = !down
      }
    }
  }

  // uma linha curta não dá um passo que a câmara acompanhe: as fotografias passam das pontas
  /** @type {Array<number|null>} */
  const photoSteps = []
  if (perWaypointPhotos && minPhotoStepM > 0) {
    const blocked = insideAny(
      (keepOut ?? [])
        .filter((r) => Array.isArray(r) && r.length >= 3)
        .map((r) => turf.transformRotate(ringToPolygon(r), delta, { pivot })),
    )
    const apart = overshootM >= 1.5 * MIN_WAYPOINT_DIST_M
    serpentine.forEach((line, i) => {
      const pass = photoPass(apart ? longEnough(cores[i]) : line, line, {
        stepM: photoIntervalM,
        minStepM: minPhotoStepM,
        blocked,
      })
      photoSteps[i] = pass.steps
      if (pass.steps == null) return
      cores[i] = pass.core
      serpentine[i] = pass.line
    })
  }

  // 6) Rodar de volta para o referencial geográfico
  const rotatedBack = turf.transformRotate(turf.multiLineString(serpentine), -delta, {
    pivot,
  })
  let lines = rotatedBack.geometry.coordinates

  // Waypoints: extremos de cada faixa, pela ordem de voo. No modo
  // foto-por-waypoint (B) o núcleo de cada passagem é densificado a passos
  // iguais ≤ intervalo (passPoints) e cada ponto leva uma acção takePhoto;
  // os extremos do overshoot continuam a ser waypoints, mas sem foto. Os
  // pontos do núcleo são rodados de volta com o mesmo pivô/ângulo das linhas,
  // pelo que os extremos coincidem bit a bit com os de `lines`.
  let waypoints = []
  let perLine = null
  let perWaypoint = null
  const marks = coreMarks && !perWaypointPhotos
  // um núcleo mais curto do que a distância que a DJI pede entre waypoints cresce até ela,
  // metade para cada lado; um prolongamento que não chegue para os dois não tem um ponto
  // seu, e as fotos e a gravação começam logo na ponta da linha
  const outside = overshootM >= 1.5 * MIN_WAYPOINT_DIST_M
  if ((perWaypointPhotos || marks) && lines.length > 0) {
    perLine = []
    perWaypoint = []
    const coreRot = (outside ? cores.map(longEnough) : serpentine).map(([a, b], i) =>
      marks ? passPoints(a, b, coreBreakM ?? 0) : passPoints(a, b, photoIntervalM, photoSteps[i]),
    )
    const back = turf.transformRotate(turf.multiPoint(coreRot.flat()), -delta, { pivot })
    const corePts = back.geometry.coordinates
    let ci = 0
    lines.forEach((seg, i) => {
      const pts = corePts.slice(ci, ci + coreRot[i].length)
      ci += coreRot[i].length
      const start = waypoints.length
      // (uma ponta a que as fotografias chegaram é a primeira ou a última delas)
      const own = (k) => outside && !(photoSteps[i] && serpentine[i][k] === cores[i][k])
      if (own(0)) waypoints.push(seg[0])
      pts.forEach((p, k) => {
        perWaypoint[waypoints.length] = marks
          ? { pointCloud: k === 0 ? 'start' : k === pts.length - 1 ? 'end' : 'calibrate' }
          : { actions: ['takePhoto'] }
        waypoints.push(p)
      })
      if (own(1)) waypoints.push(seg[1])
      perLine.push(waypoints.length - start)
    })
  } else {
    lines.forEach((seg) => {
      waypoints.push(seg[0], seg[1])
    })
  }
  ;({ lines, waypoints } = separatePlan({ lines, waypoints, perLine }))

  // Estatísticas. O disparo por distância cobre a rota inteira, overshoot
  // incluído — photoCount é o total real; photoCountArea desconta o
  // overshoot (fotos úteis sobre a área) quando ele está ativo.
  let totalLineLengthM = 0
  let photoCount = 0
  let photoCountArea = 0
  // O disparo por distância corre CONTÍNUO dentro de cada grupo de disparo
  // (faixas ligadas por ligações curtas, §6; o grupo só se quebra numa
  // ligação acima de triggerMaxLinkM): fotos = ⌊comprimento do grupo /
  // intervalo⌋ + 1, ligações incluídas (M2-G12: +3–5 % que não apareciam).
  // photoCountArea continua a contar só o núcleo de cada faixa.
  const countPhotos = photoIntervalM > 0 && !perWaypointPhotos
  const maxLinkM = triggerMaxLinkM(spacingM)
  let groupLenM = 0
  lines.forEach((seg, i) => {
    const len = turf.distance(seg[0], seg[1], { units: 'meters' })
    totalLineLengthM += len
    if (!countPhotos) return
    if (i > 0) {
      const prev = lines[i - 1]
      const d = turf.distance(prev[prev.length - 1], seg[0], { units: 'meters' })
      if (d <= maxLinkM) groupLenM += d
      else {
        photoCount += Math.floor(groupLenM / photoIntervalM) + 1
        groupLenM = 0
      }
    }
    groupLenM += len
    const core = Math.max(0, len - 2 * overshootM)
    photoCountArea += Math.floor(core / photoIntervalM) + 1
  })
  if (countPhotos && lines.length > 0) photoCount += Math.floor(groupLenM / photoIntervalM) + 1

  // B: no modo foto-por-waypoint, fotos = marcadores takePhoto
  if (perWaypoint && perWaypointPhotos) photoCount = perWaypoint.reduce((n) => n + 1, 0)

  const { pathLengthM, flightTimeS } = stripRouteStats(waypoints, {
    speed,
    lineCount: lines.length,
    perLine,
    waypointStops,
    lineChangeS,
    lines,
    perWaypoint,
  })

  return {
    area,
    lines,
    waypoints,
    stats: {
      lineCount: lines.length,
      waypointCount: waypoints.length,
      totalLineLengthM,
      pathLengthM,
      photoCount: photoIntervalM > 0 ? photoCount : null,
      // no modo foto-por-waypoint todas as fotos caem no núcleo da passagem
      photoCountArea:
        photoIntervalM > 0 && overshootM > 0 && !perWaypointPhotos ? photoCountArea : null,
      flightTimeS,
      areaHa: turf.area(basePoly) / 10000,
      bufferedAreaHa: turf.area(area) / 10000,
    },
    // B: só presentes no modo foto-por-waypoint — o modo distância devolve
    // exactamente o objecto de sempre
    ...(perLine ? { perLine, perWaypoint } : {}),
    // índice da primeira fiada de amarração / linha de controlo em `lines`
    ...(tieStartLine != null ? { tieStartLine } : {}),
  }
}
