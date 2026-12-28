/**
 * Seguimento de terreno ao nível da MISSÃO: liga o plano de área, o relevo
 * e a divisão em blocos. Lógica pura, sem React — vivia dentro de um
 * useMemo em App.jsx, onde nenhum teste em Node lhe chegava, e foi aí que
 * um bloco podia arrancar num ponto de ligação em vez de numa linha.
 */
import { ptMessage } from '../utils/appError.js'
import { minSafeRelM, spacedProfile, terrainFollowLines } from '../utils/terrain.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../utils/units.js'
import { flightVia } from './flightDetour.js'
import { magToleranceM } from './magHeights.js'
import { isMagnetometer } from './magnetometer.js'
import {
  TERRAIN_TOLERANCE_M,
  MERGE_VERTEX_M,
  CAL_DESCENT_FRAC,
  CHECK_STEP_M,
} from './limits/terrain.js'

/**
 * Reagrupa por bloco os waypoints densificados (ordem preservada).
 *
 * `res` é o resultado de terrainFollowLines sobre TODAS as linhas do plano;
 * `blocks` a divisão em blocos, cada um com as suas `lines` (contíguas, pela
 * ordem do plano) e, se houver grelha nadir, `nadirLineLocal`.
 *
 * A ligação que antecede a primeira linha de um bloco não se voa — o bloco
 * arranca da base, não do fim do bloco anterior — pelo que os pontos que o
 * seguimento de terreno inseriu nessa ligação (`perLink`) são retirados. O
 * marcador do gimbal da grelha nadir cai no primeiro waypoint DA GRELHA,
 * depois da ligação que lá conduz.
 */
export function regroupTerrainBlocks(res, blocks) {
  // cada linha: os seus pontos e o índice global do primeiro, para as
  // acções por waypoint (foto por waypoint com terreno) seguirem o ponto
  const porLinha = []
  let idx = 0
  res.perLine.forEach((n) => {
    porLinha.push({ pts: res.waypoints.slice(idx, idx + n), from: idx })
    idx += n
  })
  let li = 0
  return blocks.map((b) => {
    const startLine = li
    const pontosDaLinha = (i) => {
      const { pts = [], from = 0 } = porLinha[i] ?? {}
      const skip = i === startLine ? (res.perLink?.[i] ?? 0) : 0
      return { pts: pts.slice(skip), from: from + skip }
    }
    const waypoints = []
    const perLine = []
    const perLink = []
    const perWaypoint = res.perWaypoint ? [] : null
    for (let k = 0; k < b.lines.length; k++) {
      const { pts, from } = pontosDaLinha(li)
      if (perWaypoint) {
        pts.forEach((_, j) => {
          const pw = res.perWaypoint[from + j]
          if (pw) perWaypoint[waypoints.length + j] = pw
        })
      }
      waypoints.push(...pts)
      perLine.push(pts.length)
      perLink.push(k === 0 ? 0 : (res.perLink?.[li] ?? 0))
      li++
    }
    let nadirMarkerAt = null
    if (b.nadirLineLocal != null) {
      nadirMarkerAt = 0
      for (let k = 0; k < b.nadirLineLocal; k++)
        nadirMarkerAt += pontosDaLinha(startLine + k).pts.length
      if (b.nadirLineLocal > 0) nadirMarkerAt += res.perLink?.[startLine + b.nadirLineLocal] ?? 0
    }
    // com terreno, as acções por waypoint são as do terreno (índices novos),
    // nunca as do plano em planta, que apontariam para outros pontos
    return { ...b, waypoints, nadirMarkerAt, perLine, perLink, perWaypoint }
  })
}

/**
 * Foto por waypoint com seguimento de terreno: junta os pontos de foto do
 * plano (a passos iguais ao longo de cada faixa, cada um com a sua acção)
 * aos vértices que o relevo pede, ordenados pela distância ao longo da
 * faixa. Cada ponto de foto leva a altura interpolada no perfil voado — é
 * onde a aeronave está quando dispara — e a acção vai com o ponto, não com
 * o índice. Um ponto de foto a menos de meio metro de uma ponta da faixa funde-se
 * nela; um vértice do relevo perto de mais de um ponto de foto sai, e a altura
 * passa para ele (spacedProfile). As ligações entre faixas ficam como o seguimento as deu
 * (sem fotos). Devolve um resultado com a forma de terrainFollowLines e
 * `perWaypoint` alinhado com os waypoints novos; sem `perWaypoint` no plano
 * (disparo por distância ou por tempo) devolve `res` tal qual. Só faixas de
 * dois vértices (as da área); uma faixa com mais vértices fica com os
 * pontos do relevo, sem fotos.
 * @param {any} res resultado de terrainFollowLines sobre `plan.lines`
 * @param {{lines: number[][][], waypoints: number[][], perLine?: number[]|null,
 *   perWaypoint?: any[]|null}} plan
 */
export function mergePhotoWaypoints(res, plan) {
  if (!res || res.error || !plan?.perLine || !plan.perWaypoint) return res
  const waypoints = []
  const perLine = []
  const vertexIndex = []
  const perWaypoint = []
  let tfIdx = 0
  let planIdx = 0
  plan.lines.forEach((seg, i) => {
    const nTf = res.perLine[i] ?? 0
    const link = res.perLink?.[i] ?? 0
    const tfPts = res.waypoints.slice(tfIdx, tfIdx + nTf)
    tfIdx += nTf
    const nPlan = plan.perLine[i] ?? 0
    const planPts = plan.waypoints.slice(planIdx, planIdx + nPlan)
    const planPw = planPts.map((_, k) => plan.perWaypoint[planIdx + k] ?? null)
    planIdx += nPlan
    const start = waypoints.length
    // a ligação que conduz à faixa, tal qual (sem fotos)
    waypoints.push(...tfPts.slice(0, link))
    const linePts = tfPts.slice(link)
    if (linePts.length < 2 || !Array.isArray(seg) || seg.length !== 2) {
      waypoints.push(...linePts)
      perLine.push(waypoints.length - start)
      vertexIndex.push(linePts.length ? [start + link, waypoints.length - 1] : [])
      return
    }
    // distância ao longo da faixa (recta a→b), em metros
    const [a, b] = seg
    const mLon = metersPerDegLon((a[1] + b[1]) / 2)
    const dx = (b[0] - a[0]) * mLon
    const dy = (b[1] - a[1]) * M_PER_DEG_LAT
    const len = Math.hypot(dx, dy) || 1
    const along = (p) => ((p[0] - a[0]) * mLon * dx + (p[1] - a[1]) * M_PER_DEG_LAT * dy) / len
    const tf = linePts.map((p, k) => ({
      p,
      h: p[2],
      s: along(p),
      pw: null,
      fixed: k === 0 || k === linePts.length - 1,
    }))
    // altura do perfil voado em s: linear entre os vértices do relevo que o cercam
    const heightAt = (s) => {
      if (s <= tf[0].s) return tf[0].h
      for (let k = 1; k < tf.length; k++) {
        if (s <= tf[k].s) {
          const t = (s - tf[k - 1].s) / (tf[k].s - tf[k - 1].s || 1)
          return Math.round((tf[k - 1].h + (tf[k].h - tf[k - 1].h) * t) * 10) / 10
        }
      }
      return tf[tf.length - 1].h
    }
    const merged = [...tf]
    planPts.forEach((p, k) => {
      // com o relevo a partir a linha, o Pilot 2 não a interrompe para
      // calibrar o IMU da L3 (#156): só nas linhas de um troço só
      if (planPw[k]?.pointCloud === 'calibrate' && tf.length > 2) return
      const s = along(p)
      const near = merged.find((m) => m.fixed && Math.abs(m.s - s) < MERGE_VERTEX_M)
      if (near) {
        if (planPw[k]) near.pw = planPw[k]
      } else merged.push({ p, h: heightAt(s), s, pw: planPw[k], fixed: true })
    })
    merged.sort((u, v) => u.s - v.s)
    const lineStart = waypoints.length
    for (const m of spacedProfile(merged)) {
      if (m.pw) perWaypoint[waypoints.length] = m.pw
      waypoints.push([m.p[0], m.p[1], m.h])
    }
    perLine.push(waypoints.length - start)
    vertexIndex.push([lineStart, waypoints.length - 1])
  })
  return { ...res, waypoints, perLine, vertexIndex, perWaypoint }
}

/**
 * A maior altura sobre o terreno (m) dos pontos `pts`, amostrada a passos de
 * 10 m; -Infinity sem relevo.
 */
function highestAglM(pts, terrain, refElev) {
  let max = -Infinity
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]]
    const d = Math.hypot((b[0] - a[0]) * metersPerDegLon(a[1]), (b[1] - a[1]) * M_PER_DEG_LAT)
    const k = Math.max(1, Math.ceil(d / CHECK_STEP_M))
    for (let j = 0; j <= k; j++) {
      const t = j / k
      const g = terrain.elevationAt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
      if (Number.isFinite(g)) max = Math.max(max, refElev + a[2] + (b[2] - a[2]) * t - g)
    }
  }
  return max
}

/**
 * Sobe `raise` os pontos das primeiras `n` linhas de um resultado (no
 * lugar) e reparte a descida pela ligação até à linha seguinte: toda no
 * primeiro troço dava 7 m/s de descida onde a ligação inteira pedia 2 (#144).
 * A figura não passa da altura pedida sobre o relevo (a subida conta-se por
 * cima do seguimento de terreno, que já anda acima da altura nominal), e a
 * descida começa a tempo: com a ligação curta demais para `descentPerM`
 * (metros por metro voado), começa ainda na figura (#155).
 */
function raiseFirstLines(res, n, { raiseM: asked, agl, terrain, refElev, descentPerM }) {
  if (!Array.isArray(res?.waypoints) || !Array.isArray(res.perLine)) return
  let count = 0
  for (let i = 0; i < n && i < res.perLine.length; i++) count += res.perLine[i]
  const up = (w, m) => [w[0], w[1], Math.round((w[2] + m) * 10) / 10]
  const over = highestAglM(res.waypoints.slice(0, count), terrain, refElev) - agl
  const raiseM = Math.max(0, asked - Math.max(0, over))
  const base = res.waypoints
  // os pontos da ligação, do fim da calibração ao início da primeira linha
  const link = res.perLink?.[n] ?? 0
  const path = res.waypoints.slice(count - 1, count + link + 1)
  const kx = metersPerDegLon(path[0]?.[1] ?? 0)
  const along = [0]
  for (let i = 1; i < path.length; i++)
    along.push(
      along[i - 1] +
        Math.hypot(
          (path[i][0] - path[i - 1][0]) * kx,
          (path[i][1] - path[i - 1][1]) * M_PER_DEG_LAT,
        ),
    )
  const total = along[along.length - 1] || 1
  res.waypoints = res.waypoints.map((w, i) => {
    if (i < count) return up(w, raiseM)
    return i < count + link ? up(w, raiseM * (1 - along[i - count + 1] / total)) : w
  })
  // de trás para a frente, a partir da primeira linha do levantamento: cada
  // ponto só tão alto quanto a descida até ao seguinte permite
  if (!(descentPerM > 0) || descentPerM === Infinity) return
  for (let i = Math.min(count + link, base.length - 1) - 1; i >= 0; i--) {
    const [a, b] = [res.waypoints[i], res.waypoints[i + 1]]
    const d = Math.hypot((b[0] - a[0]) * kx, (b[1] - a[1]) * M_PER_DEG_LAT)
    const top = Math.max(base[i][2], b[2] + descentPerM * d)
    if (a[2] > top) res.waypoints[i] = [a[0], a[1], Math.floor(top * 10) / 10]
  }
}

/**
 * Resultado do seguimento de terreno: `{error}` (com `detail` opcional) ou as
 * alturas e as estatísticas de terrainFollowLines, mais a cota de referência
 * e, com blocos, os blocos com alturas (`blocks3`). Um só objecto com campos
 * opcionais para o chamador testar `error` e usar o resto sem conversões.
 * @typedef {{error?: string, detail?: string, waypoints?: Array<[number, number, number]>,
 *   perLine?: number[], perLink?: number[], vertexIndex?: number[][], elevMin?: number|null,
 *   elevMax?: number|null, corridorM?: number, corridorRiseMaxM?: number,
 *   clearanceMinM?: number|null, cappedCount?: number, noDataCount?: number,
 *   sampleCount?: number, warnings?: Array<{code: string, params: any, message: string}>,
 *   perWaypoint?: any[]|null, refElev?: number, blocks3?: any[]|null}} TerrainFollowResult
 */

/**
 * As opções do seguimento de terreno de uma missão de área, iguais no App e
 * em planFromProject.
 * @param {{sensorType: string, altitudeM: number, toleranceM: number, spacingM: number,
 *   speed: number, maxDescentMS?: number|null,
 *   linkVia?: import('./flightDetour.js').LinkVia|null}} o
 */
export function terrainFollowOptions({
  sensorType,
  altitudeM,
  toleranceM,
  spacingM,
  speed,
  maxDescentMS = null,
  linkVia = null,
}) {
  return {
    agl: altitudeM,
    // magnetómetro: linhas e controlo à mesma altura onde se cruzam (#140)
    ...(isMagnetometer(sensorType)
      ? { disc: true, toleranceM: magToleranceM(toleranceM, { altitudeM, spacingM }) }
      : { toleranceM }),
    linkVia,
    // a descida da figura de calibração até às linhas, com 10 % de folga
    descentPerM: speed > 0 ? (CAL_DESCENT_FRAC * (maxDescentMS ?? 5)) / speed : Infinity,
  }
}

/**
 * Os avisos do plano com a divisão em voos: a altura relativa mínima é a dos voos, cada
 * um da sua cota de referência, num só aviso com os números deles (`flights`: os ids). A
 * da rota inteira refere-se a uma cota comum de que nenhum descola, e saía um aviso igual
 * por voo, sem dizer de qual. Os outros já são os do plano inteiro.
 * @param {any[]|undefined} warnings
 * @param {any[]} blocks
 * @param {any[]} blocks3
 * @param {number} recM
 */
function flightWarnings(warnings, blocks, blocks3, recM) {
  const rest = (warnings ?? []).filter((w) => w.code !== 'tf.min-relative')
  const low = blocks3
    .map((b3, i) => ({
      id: blocks[i].id,
      min: b3.waypoints.reduce((m, p) => Math.min(m, p[2]), Infinity),
    }))
    .filter((f) => Number(f.min.toFixed(1)) < recM)
  if (!low.length) return rest
  const min = Math.min(...low.map((f) => f.min)).toFixed(1)
  const params = { min, rec: recM, flights: low.map((f) => f.id) }
  const code = 'tf.min-relative-flights'
  return [{ code, params, message: ptMessage(code, params) }, ...rest]
}

/**
 * Alturas por waypoint para um plano de área.
 *
 * A cota de referência é o zero das alturas relativas que o WPML escreve:
 * `refElev` quando o chamador já a decidiu (referenceElevation — base, ou a
 * mínima da área), senão a cota do terreno em `refPt`. Devolve
 * `{ error: 'ref-outside-terrain' }` quando não há cota nenhuma.
 *
 * `blockRefs` (opcional, alinhado com `blocks`): com bases múltiplas cada
 * bloco descola da sua base e as alturas do bloco referem-se à cota da zona
 * dela, `agl + terreno − refBloco`. Os blocos com cota própria são
 * recalculados com ela (os mesmos pontos: cada troço é amostrado por si, e a
 * ligação que antecede o bloco já não entrava); a rota inteira
 * (`waypoints`) fica na cota comum `refElev`, para o 3D e a folga ao solo.
 * @returns {TerrainFollowResult}
 */
export function planTerrainFollow(
  terrain,
  plan,
  {
    blocks = null,
    refPt = null,
    refElev: refGiven = null,
    agl,
    toleranceM = TERRAIN_TOLERANCE_M,
    blockRefs = null,
    // contorno das zonas a não sobrevoar nas ligações (noFly.js, detourFor)
    linkVia = null,
    // uma só superfície de altura para linhas e controlo (terrainFollowLines)
    disc = false,
    // o que a aeronave pode descer por metro voado, para a saída da figura de
    // calibração (raiseFirstLines)
    descentPerM = Infinity,
    // o resultado sem blocos para este mesmo plano e estas opções, se já
    // houver (reliefRouteFor): serve quando a cota de referência é a mesma
    full = null,
  },
) {
  const refElev = Number.isFinite(refGiven)
    ? refGiven
    : refPt
      ? terrain.elevationAt(refPt[0], refPt[1])
      : null
  if (!Number.isFinite(refElev)) return { error: 'ref-outside-terrain' }
  // com foto por waypoint, os pontos de foto entram na rota do relevo
  const done = full && !full.error && full.refElev === refElev ? full : null
  const res =
    done ??
    mergePhotoWaypoints(
      terrainFollowLines(terrain, plan.lines, {
        agl,
        refElev,
        toleranceM: Math.max(1, toleranceM),
        linkVia,
        disc,
      }),
      plan,
    )
  // voo de calibração: os pontos das primeiras `plan.calLines` linhas sobem
  // `plan.calRaiseM` acima da altura do levantamento; a ligação para a
  // primeira linha do levantamento fica à altura do levantamento
  const cal = plan.calLines > 0 && plan.calRaiseM > 0 ? plan : null
  const figure = cal ? (cal.calFigure ?? cal.calLines) : 0
  const raise = (r, ref) =>
    raiseFirstLines(r, figure, {
      raiseM: cal.calRaiseM,
      agl,
      terrain,
      refElev: ref,
      descentPerM,
    })
  if (cal && !done) raise(res, refElev)
  let blocks3 = blocks ? regroupTerrainBlocks(res, blocks) : null
  // Voos com linhas repetidas (a sobreposição entre voos e a linha de
  // referência de um levantamento magnético) não são fatias contíguas do
  // plano: cada um é amostrado pelas suas próprias linhas, ligações incluídas.
  const ownLines =
    Array.isArray(blocks) &&
    (blocks.some((b) => b.ownLines) ||
      blocks.reduce((n, b) => n + (b.lines?.length ?? 0), 0) !== plan.lines.length)
  // a figura num voo só seu (#268) não desce para a primeira linha: não sai da rota
  // do plano, onde essa descida pode começar nos seus últimos lados
  const apart = Boolean(plan.calApart)
  if (blocks3 && (Array.isArray(blockRefs) || ownLines || apart)) {
    blocks3 = blocks3.map((b3, i) => {
      const own0 = blockRefs?.[i]
      const r = Number.isFinite(own0) ? own0 : refElev
      const figureOwn = apart && blocks[i].calibrationOnly
      if (!ownLines && !figureOwn && r === refElev) return { ...b3, refElev }
      const own = mergePhotoWaypoints(
        terrainFollowLines(terrain, blocks[i].lines, {
          agl,
          refElev: r,
          toleranceM: Math.max(1, toleranceM),
          // o contorno de uma zona pelo lado que fica neste voo
          linkVia: flightVia(linkVia, blocks[i].lines),
          disc,
        }),
        blocks[i],
      )
      if (cal && blocks[i].lines[0] === plan.lines[0]) raise(own, r)
      return { ...regroupTerrainBlocks(own, [blocks[i]])[0], refElev: r }
    })
  }
  if (!blocks3) return { ...res, refElev, blocks3 }
  return {
    ...res,
    warnings: flightWarnings(res.warnings, blocks, blocks3, minSafeRelM({ agl, toleranceM, disc })),
    refElev,
    blocks3,
  }
}
