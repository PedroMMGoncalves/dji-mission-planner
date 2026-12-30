/**
 * Sítios das bases propostas: planos ou altos, com o rádio livre.
 *
 * A prática da equipa (LNEG, áreas mineiras, M300 RTK) é descolar de um
 * sítio PLANO ou de um dos pontos mais ALTOS da área, nunca de um baixo, por
 * causa da LIGAÇÃO RÁDIO: em Mata de Vilar (Lousada), um monte pequeno com
 * árvores altas, o sinal caiu quando o drone passou para trás dele. Uma
 * altura relativa pequena ou negativa a partir de uma base alta é aceitável
 * — o aviso do preflight (altura relativa < 20 m) e as verificações de folga
 * ao solo já falam —, e a proposta não troca o rádio nem a vista por ela.
 *
 *  - Sítio utilizável (siteInfo): com relevo, e a zona de descolagem
 *    (computeTakeoffZone, com o raio e o desnível do equipamento) não fica
 *    reduzida abaixo de SITE_MIN_ZONE_FRAC do raio pedido — há chão plano
 *    para descolar à volta do ponto.
 *  - Candidatos: os dos blocos (vértices, pontos médios das arestas,
 *    centróides) e os altos do relevo (highPointsStepper): uma grelha de
 *    SITE_HIGHPOINT_GRID_M sobre os blocos e uma margem do tamanho do VLOS,
 *    os máximos locais e os pontos de patamar plano, no máximo
 *    SITE_HIGHPOINTS_PER_BLOCK por bloco (os mais altos que o vêem inteiro).
 *  - Cada candidato utilizável vê cada bloco que cobre dentro do VLOS numa
 *    bacia de visão GROSSEIRA (viewshed.js: grelha de SITE_VIEW_GRID_M, raio
 *    lido a SITE_VIEW_STEP_M), com o rádio (60 % da 1.ª zona de Fresnel a
 *    2,4 GHz), as alturas dos olhos e do comando, a vegetação da missão e a
 *    cota do drone como nas bacias de visão (viewshedPlan.js): com seguir
 *    terreno relevo + AGL, sem ele a cota da zona do candidato + altura. As
 *    bacias finas (25 m) ficam para o painel, o mapa e o preflight, já com
 *    as bases escolhidas.
 *  - Um bloco aceita o candidato quando o rádio fica livre em pelo menos
 *    SITE_RADIO_OK_FRAC dos seus pontos. A escolha (proposeBases com a
 *    regra): mais blocos; melhor rádio; melhor vista; blocos mais difíceis;
 *    o sítio mais alto; o mais plano; o mais perto. Um bloco sem candidato
 *    aceite recebe o melhor que há (assinalado), e o preflight avisa.
 *  - Voos com aviso (#269): os que a sua base alcança mas vê mal (a bacia fina e o
 *    limiar do preflight, baseSight.js) também pedem base, se não foi escolhida à mão.
 *    Só mudam para um sítio que, com a mesma bacia fina, seja melhor.
 *  - createProposalPass faz tudo em passos pequenos (um ponto da grelha
 *    de cada vez nas bacias), para o hook useBaseProposal o correr em
 *    fatias sem prender o browser; o resultado não depende das fatias.
 *
 * Coordenadas [lon, lat] (WGS84), cotas absolutas em metros.
 */
import { M_PER_DEG_LAT, metersPerDegLonSafe } from '../utils/units.js'
import {
  applyProposal,
  proposalNotes,
  blockRing,
  computeZones,
  layoutBlocks,
  proposalTargets,
} from './baseLayout.js'
import { createSightCheck, sightBetter, sightWarned } from './baseSight.js'
import {
  DEFAULT_MAX_RELIEF_M,
  DEFAULT_ZONE_RADIUS_M,
  blockWorstVlosM,
  candidateCover,
  computeTakeoffZone,
  greedyBases,
  proposalSetup,
} from './takeoffZones.js'
import {
  DEFAULT_ANTENNA_HEIGHT_M,
  DEFAULT_EYE_HEIGHT_M,
  blockVisibility,
  blockVisibilityStepper,
} from './viewshed.js'
import { RADIO_CHECK, droneElevation, zoneEyePoints } from './viewshedPlan.js'
import { ZONE_EPS_M } from './limits/sight.js'
import {
  SITE_MIN_ZONE_FRAC,
  SITE_RADIO_OK_FRAC,
  SITE_HIGHPOINT_GRID_M,
  SITE_HIGHPOINTS_PER_BLOCK,
  SITE_HIGHPOINT_MAX_NODES,
  SITE_VIEW_GRID_M,
  SITE_VIEW_STEP_M,
  SITE_EYE_DIRS,
  SITE_FINE_TRIES,
} from './limits/bases.js'

export {
  SITE_MIN_ZONE_FRAC,
  SITE_RADIO_OK_FRAC,
  SITE_HIGHPOINT_GRID_M,
  SITE_HIGHPOINTS_PER_BLOCK,
  SITE_HIGHPOINT_MAX_NODES,
  SITE_VIEW_GRID_M,
  SITE_VIEW_STEP_M,
  SITE_EYE_DIRS,
  SITE_FINE_TRIES,
} from './limits/bases.js'

const fin = (v) => typeof v === 'number' && Number.isFinite(v)
const isPoint = (p) => Array.isArray(p) && fin(p[0]) && fin(p[1])

/** Anel aberto (sem repetir o 1.º vértice no fim), só com pontos válidos. */
function openRing(ring) {
  const r = (ring ?? []).filter(isPoint)
  if (r.length < 2) return r
  const a = r[0]
  const b = r[r.length - 1]
  return a[0] === b[0] && a[1] === b[1] ? r.slice(0, -1) : r
}

/**
 * @typedef {import('./takeoffZones.js').SiteInfo & {refElev: number, radiusM: number}} SiteInfoFull
 */

/**
 * O sítio de um candidato: cota no ponto, e a zona de descolagem (raio e
 * desnível do equipamento). Null sem relevo no ponto ou com a zona reduzida
 * abaixo de SITE_MIN_ZONE_FRAC do raio pedido, ou de `minZoneM` (encosta, beira de corta).
 * @param {number[]} point
 * @param {{elevationAt: (lon: number, lat: number) => number|null, radiusM?: number,
 *   maxReliefM?: number, minZoneM?: number|null}} opts
 * @returns {SiteInfoFull|null}
 */
export function siteInfo(
  point,
  {
    elevationAt,
    radiusM = DEFAULT_ZONE_RADIUS_M,
    maxReliefM = DEFAULT_MAX_RELIEF_M,
    minZoneM = null,
  },
) {
  if (typeof elevationAt !== 'function' || !isPoint(point)) return null
  const z = computeTakeoffZone(point, { elevationAt, radiusM, maxReliefM })
  if ('error' in z) return null
  const flat = SITE_MIN_ZONE_FRAC * z.requestedRadiusM
  if (z.radiusM < (minZoneM == null ? flat : Math.min(flat, minZoneM)) - 1e-6) return null
  const elev = elevationAt(point[0], point[1])
  if (!fin(elev)) return null
  return { elev, refElev: z.refElev, reliefM: z.reliefM, radiusM: z.radiusM }
}

/**
 * Rádio e vista de um blockVisibility (com `fresnel`), para a proposta.
 * @param {any} res
 * @returns {import('./takeoffZones.js').SiteView|null}
 */
export function siteViewOf(res) {
  if (!res || res.error || !(res.total > 0)) return null
  const fail = fin(res.radioFail) ? res.radioFail : 0
  return {
    radio: (res.total - fail) / res.total,
    visible: fin(res.visibleFrac) ? res.visibleFrac : 0,
    n: res.total,
  }
}

/** Vista que não se pode melhorar: tudo à vista e o rádio livre em todo o bloco. */
const perfectView = (v) => Boolean(v) && v.visible >= 1 - 1e-9 && v.radio >= 1 - 1e-9

/** A melhor de duas vistas: mais à vista, depois melhor rádio (a primeira no empate). */
export const betterView = (a, b) =>
  !b ||
  (a != null &&
    (a.visible > b.visible + 1e-9 ||
      (Math.abs(a.visible - b.visible) <= 1e-9 && a.radio > b.radio + 1e-9)))

/**
 * Pontos de onde o operador pode ver os blocos a partir de um candidato: o
 * ponto e a beira da sua zona (o raio efectivo de siteInfo). O operador anda
 * até à beira do patamar; num alto convexo é dali que se vê a encosta.
 * @param {number[]} point
 * @param {any} info siteInfo do candidato (o raio efectivo da zona)
 * @param {{obstacleM?: number}} [ctx]
 */
export function siteEyes(point, info, ctx) {
  // com vegetação somada ao relevo o olho fica no ponto (ver viewshedPlan.js)
  if (fin(ctx?.obstacleM) && ctx.obstacleM > 0) return [point]
  return zoneEyePoints(point, fin(info?.radiusM) ? info.radiusM : 0, {
    rings: 1,
    dirs: SITE_EYE_DIRS,
  })
}

/** O bloco aceita o sítio: rádio livre em pelo menos SITE_RADIO_OK_FRAC dos pontos. */
export const siteAccepts = (view) => Boolean(view) && view.radio >= SITE_RADIO_OK_FRAC - 1e-9

/**
 * @typedef {object} HighPointsStepper
 * @property {number} total  passos (linhas da grelha mais blocos)
 * @property {() => boolean} next um passo; true quando acabou
 * @property {() => number[][]} result os altos escolhidos [lon, lat], pela ordem da grelha
 * @property {number} gridM  passo da grelha usado (m)
 */

/**
 * Altos do relevo à volta dos blocos, em passos: primeiro a grelha, linha a
 * linha (nós alinhados a múltiplos de `gridM`, independentes da caixa), sobre
 * os blocos e `marginM` à volta (por omissão o VLOS); depois, bloco a bloco,
 * a escolha.
 *
 * Um nó com relevo entra se for um máximo local (nenhum dos 8 vizinhos com
 * relevo mais alto) ou um patamar plano (desnível dele e dos vizinhos ≤
 * `flatReliefM`). Por bloco, os `perBlock` mais altos (depois os mais planos)
 * que o vêem inteiro dentro do VLOS com a zona (plano local, pior vértice +
 * raio), a pelo menos 2 nós uns dos outros e, com `usable`, só sítios
 * utilizáveis (avaliado à medida, uma vez por nó: a crista íngreme de uma
 * cumeada é um máximo local, mas não tem onde descolar, e não pode tirar o
 * lugar a um alto plano mais baixo). A união vai, pela ordem da grelha, para
 * os candidatos da proposta.
 * @param {object} args
 * @param {number[][][]} args.rings anéis dos blocos [[lon, lat], ...]
 * @param {(lon: number, lat: number) => number|null} args.elevationAt
 * @param {number} args.vlosM
 * @param {number} [args.radiusM] raio da zona
 * @param {number} [args.marginM] margem à volta dos blocos (m), por omissão o VLOS
 * @param {number} [args.gridM]
 * @param {number} [args.perBlock]
 * @param {number} [args.flatReliefM] desnível de um patamar plano (m)
 * @param {number} [args.maxNodes]
 * @param {((point: number[]) => boolean)|null} [args.usable] o sítio serve (ex.: siteInfo)
 * @returns {HighPointsStepper}
 */
export function highPointsStepper({
  rings,
  elevationAt,
  vlosM,
  radiusM = DEFAULT_ZONE_RADIUS_M,
  marginM,
  gridM = SITE_HIGHPOINT_GRID_M,
  perBlock = SITE_HIGHPOINTS_PER_BLOCK,
  flatReliefM = DEFAULT_MAX_RELIEF_M,
  maxNodes = SITE_HIGHPOINT_MAX_NODES,
  usable = null,
}) {
  const ok = (rings ?? []).map(openRing).filter((r) => r.length >= 3)
  if (typeof elevationAt !== 'function' || ok.length === 0 || !(vlosM > 0))
    return { total: 0, gridM, next: () => true, result: () => [] }
  const all = ok.flat()
  const lat0 = all.reduce((s, p) => s + p[1], 0) / all.length
  const mLon = metersPerDegLonSafe(lat0)
  const r = fin(radiusM) && radiusM > 0 ? radiusM : 0
  const margin = fin(marginM) && marginM >= 0 ? marginM : vlosM
  // blocos no plano local (absoluto: x = lon·mLon, y = lat·m/grau)
  const blocks = ok.map((ring) => {
    const v = ring.map((p) => [p[0] * mLon, p[1] * M_PER_DEG_LAT])
    const cx = v.reduce((s, p) => s + p[0], 0) / v.length
    const cy = v.reduce((s, p) => s + p[1], 0) / v.length
    return { v, cx, cy }
  })
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const b of blocks)
    for (const [x, y] of b.v) {
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x)
      y1 = Math.max(y1, y)
    }
  x0 -= margin
  y0 -= margin
  x1 += margin
  y1 += margin
  let g = fin(gridM) && gridM > 0 ? gridM : SITE_HIGHPOINT_GRID_M
  const cells = ((x1 - x0) * (y1 - y0)) / (g * g)
  if (cells > maxNodes) g = Math.ceil(Math.sqrt(((x1 - x0) * (y1 - y0)) / maxNodes) / 10) * 10
  const i0 = Math.floor(x0 / g)
  const j0 = Math.floor(y0 / g)
  const nx = Math.ceil(x1 / g) - i0 + 1
  const ny = Math.ceil(y1 / g) - j0 + 1
  const z = new Float64Array(nx * ny).fill(NaN)
  const keep = new Set()
  /** @type {Array<{k: number, x: number, y: number, z: number, relief: number}>|null} */
  let nodes = null
  let row = 0
  let bi = 0
  const total = ny + blocks.length

  // nós candidatos (máximos locais e patamares), do mais alto ao mais plano
  const classify = () => {
    const out = []
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const zc = z[j * nx + i]
        if (!Number.isFinite(zc)) continue
        let lo = zc
        let hi = zc
        let n = 0
        let isMax = true
        for (let dj = -1; dj <= 1; dj++)
          for (let di = -1; di <= 1; di++) {
            if (!di && !dj) continue
            const ii = i + di
            const jj = j + dj
            if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue
            const zn = z[jj * nx + ii]
            if (!Number.isFinite(zn)) continue
            n++
            if (zn > zc + 1e-9) isMax = false
            if (zn < lo) lo = zn
            if (zn > hi) hi = zn
          }
        if (n === 0) continue
        const relief = hi - lo
        if (isMax || relief <= flatReliefM + 1e-9)
          out.push({ k: j * nx + i, x: (i0 + i) * g, y: (j0 + j) * g, z: zc, relief })
      }
    out.sort((a, b) => b.z - a.z || a.relief - b.relief || a.k - b.k)
    return out
  }
  const toLonLat = (n) => [n.x / mLon, n.y / M_PER_DEG_LAT]
  // sítio utilizável, por nó (uma vez)
  const usableAt = new Map()
  const serves = (n) => {
    if (typeof usable !== 'function') return true
    if (!usableAt.has(n.k)) usableAt.set(n.k, Boolean(usable(toLonLat(n))))
    return usableAt.get(n.k)
  }
  const choose = (b) => {
    const chosen = []
    for (const n of nodes ?? []) {
      if (Math.hypot(n.x - b.cx, n.y - b.cy) + r > vlosM + 1) continue
      let far = 0
      for (const [x, y] of b.v) far = Math.max(far, Math.hypot(n.x - x, n.y - y))
      if (far + r > vlosM) continue
      if (chosen.some((c) => Math.hypot(c.x - n.x, c.y - n.y) < 2 * g - 1e-6)) continue
      if (!serves(n)) continue
      chosen.push(n)
      if (chosen.length >= perBlock) break
    }
    for (const c of chosen) keep.add(c.k)
  }
  return {
    total,
    gridM: g,
    next() {
      if (row < ny) {
        const lat = ((j0 + row) * g) / M_PER_DEG_LAT
        for (let i = 0; i < nx; i++) {
          const v = elevationAt(((i0 + i) * g) / mLon, lat)
          if (fin(v)) z[row * nx + i] = v
        }
        row++
        return false
      }
      if (!nodes) nodes = classify()
      if (bi < blocks.length) choose(blocks[bi++])
      return bi >= blocks.length
    },
    result() {
      return [...keep]
        .sort((a, b) => a - b)
        .map((k) => {
          const i = k % nx
          const j = (k - i) / nx
          return [((i0 + i) * g) / mLon, ((j0 + j) * g) / M_PER_DEG_LAT]
        })
    },
  }
}

/**
 * Os altos do relevo de uma vez (highPointsStepper até ao fim).
 * @param {Parameters<typeof highPointsStepper>[0]} args
 * @returns {number[][]}
 */
export function terrainHighPoints(args) {
  const s = highPointsStepper(args)
  while (!s.next());
  return s.result()
}

/**
 * @typedef {object} SiteContext
 *   O que decide o rádio e a vista de um candidato: relevo, alturas, voo.
 * @property {(lon: number, lat: number) => number|null} elevationAt
 * @property {number} altitudeM   altura do voo (relativa à base, ou AGL com seguir terreno)
 * @property {boolean} [terrainFollow]
 * @property {number} [radiusM]   raio da zona do equipamento
 * @property {number} [maxReliefM] desnível máximo da zona
 * @property {number} [eyeHeightM]
 * @property {number} [antennaHeightM]
 * @property {number} [obstacleM] vegetação e obstáculos somados ao relevo (já 0 com um MDS)
 * @property {number} [gridStepM] grelha das bacias grosseiras
 * @property {number} [stepM]     passo dos raios
 */

/**
 * Argumentos de blockVisibility(Stepper) para o bloco `ring` visto de
 * `point` (o candidato ou um ponto da sua zona).
 */
function viewArgs(point, info, ring, ctx) {
  return {
    eye: {
      point,
      heightM: fin(ctx.eyeHeightM) ? ctx.eyeHeightM : DEFAULT_EYE_HEIGHT_M,
      antennaHeightM: fin(ctx.antennaHeightM) ? ctx.antennaHeightM : DEFAULT_ANTENNA_HEIGHT_M,
    },
    blockRing: ring,
    droneElevAt: droneElevation(
      ctx.terrainFollow
        ? { mode: 'agl', agl: ctx.altitudeM }
        : { mode: 'flat', elev: info.refElev + ctx.altitudeM },
      ctx.elevationAt,
    ),
    elevationAt: ctx.elevationAt,
    gridStepM: fin(ctx.gridStepM) && ctx.gridStepM > 0 ? ctx.gridStepM : SITE_VIEW_GRID_M,
    stepM: fin(ctx.stepM) && ctx.stepM > 0 ? ctx.stepM : SITE_VIEW_STEP_M,
    fresnel: RADIO_CHECK,
    obstacleM: fin(ctx.obstacleM) && ctx.obstacleM > 0 ? ctx.obstacleM : 0,
  }
}

/**
 * A regra dos bons sítios para proposeBases, de uma vez (sem fatias): o
 * mesmo cálculo de createBaseProposalRun, para os testes e para quem não
 * precisa de largar o browser. `rings` dá o anel de cada bloco pelo id.
 * @param {SiteContext & {rings: Map<any, number[][]>}} ctx
 * @returns {import('./takeoffZones.js').SiteRule}
 */
export function goodSiteRule(ctx) {
  return {
    info: (point) =>
      siteInfo(point, {
        elevationAt: ctx.elevationAt,
        radiusM: ctx.radiusM,
        maxReliefM: ctx.maxReliefM,
      }),
    view: (point, blockId, info) => {
      const ring = ctx.rings.get(blockId)
      if (!ring) return null
      let best = null
      for (const eye of siteEyes(point, info, ctx)) {
        const v = siteViewOf(blockVisibility(viewArgs(eye, info, ring, ctx)))
        if (betterView(v, best)) best = v
        if (perfectView(best)) break
      }
      return best
    },
    accepts: siteAccepts,
  }
}

/** Uma vista grosseira como os avisos a contam (os pontos tapados também falham o rádio). */
const coarseSight = (v) =>
  v && {
    hidden: 1 - v.visible,
    radioOnly: Math.max(0, v.visible - v.radio),
    fail: 1 - v.radio,
  }

/**
 * @typedef {object} BaseProposalRun
 * @property {(shouldYield: () => boolean) => boolean} step avança até `shouldYield()` dar true
 *   (testado a cada passo pequeno); devolve true quando acabou
 * @property {() => boolean} done
 * @property {() => number} progress 0..1, para o painel
 * @property {() => import('./baseLayout.js').ProposalOutcome|null} result null até acabar
 */

/**
 * Uma volta de «Propor bases» em passos pequenos (createBaseProposalRun, em
 * baseProposal.js, dá as que forem precisas). Fases: os blocos sem base que os veja
 * (proposalTargets) e, com relevo e bases, os que a sua base vê com aviso (#269: um
 * ponto da bacia fina por passo) e as outras bases marcadas que os vejam sem ele; com
 * relevo, os altos à volta deles (uma linha da grelha
 * ou um bloco por passo); os candidatos (proposalSetup) e o que cada um vê
 * dentro do VLOS (um candidato por passo); com relevo, o sítio de cada um
 * (uma zona por passo) e as bacias grosseiras de cada par candidato/bloco
 * (um ponto da grelha por passo); a gulosa (greedyBases), que se repete sem os
 * sítios que a bacia fina diz não serem melhores para um voo com aviso; e as bases
 * juntas às do operador (applyProposal), sem passar para elas um voo que ficava a ver
 * pior. Sem relevo é a proposta de sempre.
 *
 * @param {object} args
 * @param {any[]|null} args.blocks blocos do plano (id, waypoints, cellRing?)
 * @param {any[]} [args.bases] as do operador (não se mexem)
 * @param {Record<string, any>} [args.zones] computeZones das bases do operador
 * @param {Record<string, string>} [args.manual] atribuições manuais
 * @param {number} args.vlosM
 * @param {number} [args.defaultRadiusM] raio da zona do equipamento
 * @param {number} [args.maxBlocksPerBase] 0 = sem limite
 * @param {number} [args.maxReliefM] desnível máximo da zona
 * @param {{elevationAt: (lon: number, lat: number) => number|null, obstacleM?: number,
 *   resolutionM?: number}|null} [args.terrain] relevo (null: sem regra de sítio); a
 *   resolução é a das bacias do painel
 * @param {number} [args.altitudeM]
 * @param {boolean} [args.terrainFollow]
 * @param {number} [args.eyeHeightM]
 * @param {number} [args.antennaHeightM]
 * @param {number} [args.gridStepM]
 * @param {number} [args.stepM]
 * @param {number|null} [args.minZoneM] raio mínimo da zona de um sítio; null: a parte
 *   SITE_MIN_ZONE_FRAC do raio do equipamento
 * @param {number} [args.highPerBlock] altos do relevo por bloco
 * @param {typeof createSightCheck} [args.sightCheck] as bacias finas (os testes trocam-nas)
 * @returns {BaseProposalRun}
 */
export function createProposalPass({
  blocks,
  bases = [],
  zones = {},
  manual = {},
  vlosM,
  defaultRadiusM = DEFAULT_ZONE_RADIUS_M,
  maxBlocksPerBase = 0,
  maxReliefM = DEFAULT_MAX_RELIEF_M,
  terrain = null,
  altitudeM = 0,
  terrainFollow = false,
  eyeHeightM = DEFAULT_EYE_HEIGHT_M,
  antennaHeightM = DEFAULT_ANTENNA_HEIGHT_M,
  gridStepM = SITE_VIEW_GRID_M,
  stepM = SITE_VIEW_STEP_M,
  minZoneM = null,
  highPerBlock = SITE_HIGHPOINTS_PER_BLOCK,
  sightCheck = createSightCheck,
}) {
  const elevationAt = typeof terrain?.elevationAt === 'function' ? terrain.elevationAt : null
  const useSite = Boolean(elevationAt) && fin(altitudeM)
  /** @type {SiteContext} */
  const ctx = {
    elevationAt,
    altitudeM,
    terrainFollow,
    radiusM: defaultRadiusM,
    maxReliefM,
    eyeHeightM,
    antennaHeightM,
    obstacleM: fin(terrain?.obstacleM) ? terrain.obstacleM : 0,
    gridStepM,
    stepM,
  }
  // os voos que uma base serve (o de calibração não entra na proposta)
  const flights = (blocks ?? []).filter((b) => !b.calibrationOnly)
  const sight =
    useSite && bases?.length && flights.length
      ? sightCheck({
          elevationAt,
          altitudeM,
          terrainFollow,
          eyeHeightM,
          antennaHeightM,
          obstacleM: ctx.obstacleM,
          resolutionM: fin(terrain?.resolutionM) ? terrain.resolutionM : 0,
        })
      : null
  const layoutOf = (list, zonesOf, own) =>
    layoutBlocks({
      blocks: flights,
      bases: list,
      zones: zonesOf,
      manual: own,
      vlosM,
      defaultRadiusM,
      elevationAt,
    })
  // atribuições: as que já havia e os voos passados para outra base marcada
  /** @type {Record<string, string>} */
  const moved = {}
  const apply = (proposal) =>
    applyProposal({
      bases,
      manual: { ...manual, ...moved },
      proposal,
      blocks,
      zones,
      vlosM,
      defaultRadiusM,
      maxBlocksPerBase,
      elevationAt,
      maxReliefM,
    })
  /** @type {'start'|'sight'|'marked'|'targets'|'high'|'setup'|'cover'|'zones'|'views'|'greedy'|'verify'|'settle'|'done'} */
  let phase = sight ? 'start' : 'targets'
  /** @type {import('./baseLayout.js').ProposalOutcome|null} */
  let outcome = null
  let rings = []
  /** @type {HighPointsStepper|null} */
  let high = null
  /** @type {import('./takeoffZones.js').ProposalSetup|null} */
  let setup = null
  /** @type {Array<import('./takeoffZones.js').ProposalCandidate & {info: SiteInfoFull|null}>} */
  const cands = []
  let pi = 0
  let ci = 0
  let ei = 0
  /** @type {any} */
  let viewer = null
  // olho de agora (índice em c.eyes) e a melhor vista do par até aqui
  let eyeIdx = 0
  /** @type {any} */
  let eyeBest = null
  let pairs = 0
  let pairsDone = 0
  // disposição de agora, e os voos com aviso que podem mudar de base
  /** @type {any} */
  let current = null
  /** @type {any[]} */
  let currentJobs = []
  /** @type {Map<any, import('./baseSight.js').Sight|null>} */
  const seen = new Map()
  /** @type {Array<{block: any, others: any[], k: number, job: any}>} */
  const weak = []
  let wi = 0
  /** @type {Map<string, number>} */
  const load = new Map()
  // os mesmos, pelo índice em setup.prepared, e os sítios já recusados a cada um
  /** @type {Map<number, any>} */
  const optional = new Map()
  /** @type {Map<number, number>} */
  const refused = new Map()
  /** @type {Array<{c: any, bi: number, id: any, job: any}>} */
  let picks = []
  /** @type {import('./takeoffZones.js').ProposedBase[]} */
  let proposal = []
  /** @type {import('./baseLayout.js').ProposalOutcome|null} */
  let applied = null
  /** @type {any} */
  let after = null
  /** @type {Record<string, any>} */
  let afterZones = {}
  /** @type {any[]} */
  let afterJobs = []

  const finish = (res) => {
    outcome = res
    phase = 'done'
  }
  // as outras bases que alcançam o voo, da mais perto à mais longe
  const othersFor = (block) => {
    const ring = blockRing(block)
    const mine = current.byBlock[block.id].baseId
    return current.bases
      .filter((b) => b.id !== mine && !b.noTerrain)
      .map((b) => ({ base: b, d: blockWorstVlosM(b, ring) }))
      .filter((o) => o.d <= vlosM + ZONE_EPS_M)
      .sort((a, b) => a.d - b.d)
      .map((o) => o.base)
  }
  // um voo com aviso só fica com os candidatos que o vêem melhor do que a sua base
  const keepBetter = () => {
    if (!setup) return
    setup.prepared.forEach((p, bi) => {
      if (weak.some((w) => w.block.id === p.id)) optional.set(bi, p.id)
    })
    for (const c of cands)
      c.all = c.all.filter(
        (e) =>
          !optional.has(e.bi) || sightBetter(coarseSight(e.view), seen.get(optional.get(e.bi))),
      )
  }
  // as bases novas (ou nenhuma) juntam-se às outras; com bacias, falta ver os voos
  // que a disposição nova mudou
  const settle = (list) => {
    const res = apply(list)
    if (!sight) return finish(res)
    applied = res
    const had = new Set(bases.map((b) => b.id))
    const added = res.bases.filter((b) => !had.has(b.id))
    afterZones = {
      ...zones,
      ...computeZones(added, { elevationAt, radiusM: defaultRadiusM, maxReliefM }),
    }
    after = layoutOf(res.bases, afterZones, res.blockBase)
    afterJobs = sight.jobs(flights, res.bases, afterZones, after)
    sight.ask(afterJobs)
    phase = 'settle'
  }
  // um passo pequeno da fase em curso
  const work = () => {
    switch (phase) {
      case 'start':
        current = layoutOf(bases, zones, manual)
        currentJobs = sight.jobs(flights, bases, zones, current)
        sight.ask(currentJobs)
        phase = 'sight'
        return
      case 'sight':
        if (!sight.step()) return
        for (const j of currentJobs) seen.set(j.blockId, sight.of(j))
        for (const b of current.bases) load.set(b.id, b.blockIds.length)
        for (const block of flights) {
          const e = current.byBlock[block.id]
          if (!e.manual && e.withinVlos && sightWarned(seen.get(block.id)))
            weak.push({ block, others: othersFor(block), k: 0, job: null })
        }
        phase = 'marked'
        return
      case 'marked': {
        const w = weak[wi]
        if (!w) {
          phase = 'targets'
          return
        }
        if (w.job) {
          if (!sight.step()) return
          const s = sight.of(w.job)
          w.job = null
          const to = w.others[w.k++]
          if (s && !sightWarned(s)) {
            const from = current.byBlock[w.block.id].baseId
            moved[String(w.block.id)] = to.id
            load.set(from, load.get(from) - 1)
            load.set(to.id, load.get(to.id) + 1)
            weak.splice(wi, 1)
          }
          return
        }
        const full = (b) => maxBlocksPerBase > 0 && load.get(b.id) >= maxBlocksPerBase
        while (w.k < w.others.length && full(w.others[w.k])) w.k++
        if (w.k >= w.others.length) {
          wi++
          return
        }
        const to = w.others[w.k]
        w.job = sight.jobAt(w.block, to.point, zones?.[to.id])
        if (w.job) sight.ask([w.job])
        else w.k++
        return
      }
      case 'targets': {
        const far = new Set(
          proposalTargets({ blocks, bases, zones, manual, vlosM, defaultRadiusM }).map((b) => b.id),
        )
        for (const w of weak) far.add(w.block.id)
        const targets = (blocks ?? []).filter((b) => far.has(b.id))
        if (targets.length === 0) return settle([])
        rings = targets.map((b) => ({ id: b.id, ring: blockRing(b) }))
        if (useSite) {
          high = highPointsStepper({
            rings: rings.map((r) => r.ring),
            elevationAt,
            vlosM,
            radiusM: defaultRadiusM,
            flatReliefM: maxReliefM,
            perBlock: highPerBlock,
            usable: (p) =>
              siteInfo(p, { elevationAt, radiusM: defaultRadiusM, maxReliefM, minZoneM }) !== null,
          })
          phase = 'high'
        } else phase = 'setup'
        return
      }
      case 'high':
        if (high?.next()) phase = 'setup'
        return
      case 'setup':
        setup = proposalSetup(rings, {
          vlosM,
          radiusM: defaultRadiusM,
          maxBlocksPerBase: maxBlocksPerBase > 0 ? maxBlocksPerBase : Infinity,
          extraPoints: high ? high.result() : [],
        })
        if (!setup) return settle([])
        phase = 'cover'
        return
      case 'cover': {
        if (!setup) return settle([])
        if (pi < setup.points.length) {
          const point = setup.points[pi++]
          const all = candidateCover(setup, point)
          // candidatos que não cobrem nada não entram na gulosa
          if (all.length > 0) cands.push({ point, all, info: null })
        }
        if (pi < setup.points.length) return
        if (useSite && cands.length > 0) phase = 'zones'
        else {
          if (weak.length) keepBetter()
          phase = 'greedy'
        }
        return
      }
      case 'zones': {
        const c = cands[ci++]
        c.info = siteInfo(c.point, {
          elevationAt,
          radiusM: defaultRadiusM,
          maxReliefM,
          minZoneM,
        })
        for (const e of c.all) {
          e.view = null
          e.ok = false
        }
        if (c.info) pairs += c.all.length
        if (ci >= cands.length) {
          ci = 0
          ei = 0
          phase = 'views'
        }
        return
      }
      case 'views': {
        while (ci < cands.length && (!cands[ci].info || ei >= cands[ci].all.length)) {
          ci++
          ei = 0
        }
        if (ci >= cands.length || !setup) {
          if (weak.length) keepBetter()
          phase = 'greedy'
          return
        }
        const c = cands[ci]
        const e = c.all[ei]
        // o olho percorre o ponto e a beira da zona; fica a melhor vista
        if (!c.eyes) c.eyes = siteEyes(c.point, c.info, ctx)
        if (!viewer) {
          viewer = blockVisibilityStepper(
            viewArgs(c.eyes[eyeIdx], c.info, setup.prepared[e.bi].ring, ctx),
          )
          if ('error' in viewer) viewer = null
        }
        if (!viewer || viewer.next()) {
          const v = viewer ? siteViewOf(viewer.result()) : null
          if (betterView(v, eyeBest)) eyeBest = v
          viewer = null
          eyeIdx++
          // do ponto (ou de outro olho) já se vê tudo com o rádio livre: os
          // outros não podem fazer melhor
          if (eyeIdx >= c.eyes.length || perfectView(eyeBest)) {
            e.view = eyeBest
            e.ok = siteAccepts(e.view)
            eyeBest = null
            eyeIdx = 0
            ei++
            pairsDone++
          }
        }
        return
      }
      case 'greedy': {
        if (!setup) return settle([])
        proposal = greedyBases(setup, cands, {
          withSite: useSite,
          optional: new Set(optional.keys()),
        })
        if (!optional.size) return settle(proposal)
        // os voos com aviso, vistos do sítio escolhido com a bacia fina
        picks = []
        for (const p of proposal) {
          const c = cands.find((x) => x.point[0] === p.point[0] && x.point[1] === p.point[1])
          for (const [bi, id] of optional)
            if (p.blockIds.includes(id)) {
              const block = flights.find((b) => b.id === id)
              picks.push({ c, bi, id, job: c && sight.jobAt(block, c.point, c.info) })
            }
        }
        sight.ask(picks.flatMap((p) => (p.job ? [p.job] : [])))
        phase = 'verify'
        return
      }
      case 'verify': {
        if (!sight.step()) return
        const worse = picks.filter((p) => !sightBetter(sight.of(p.job), seen.get(p.id)))
        if (!worse.length) {
          // só este sítio foi visto com a bacia fina: o voo com aviso não passa para outro
          const warned = new Set(optional.values())
          return settle(
            proposal.map((p) => ({
              ...p,
              sees: p.sees?.filter((id) => !warned.has(id) || p.blockIds.includes(id)),
            })),
          )
        }
        for (const { c, bi } of worse) {
          refused.set(bi, (refused.get(bi) ?? 0) + 1)
          const out = refused.get(bi) >= SITE_FINE_TRIES
          for (const x of out ? cands : [c]) if (x) x.all = x.all.filter((e) => e.bi !== bi)
        }
        phase = 'greedy'
        return
      }
      case 'settle': {
        if (!sight.step() || !applied) return
        const blockBase = { ...applied.blockBase }
        const now = new Map(afterJobs.map((j) => [j.blockId, sight.of(j)]))
        let stillWarned = 0
        for (const { id } of flights) {
          const was = current.byBlock[id]
          const is = after.byBlock[id]
          let s = now.get(id)
          // sem atribuição, a base nova mais perto levava-o mesmo a ver pior
          if (!is.manual && was.withinVlos && is.baseId !== was.baseId && sightWarned(s)) {
            if (!sightBetter(s, seen.get(id))) {
              blockBase[String(id)] = was.baseId
              s = seen.get(id)
            }
          }
          // (um que nem se vê inteiro já se diz à parte: outOfVlos)
          if (is.withinVlos && sightWarned(s)) stillWarned++
        }
        return finish({
          ...applied,
          blockBase,
          // um voo que ficou na base que já tinha dá-lhe que fazer
          ...proposalNotes({
            layout: layoutOf(applied.bases, afterZones, blockBase),
            blocks: flights,
            had: new Set(bases.map((b) => b.id)),
            vlosM,
          }),
          reassigned: Object.keys(moved).length,
          stillWarned,
        })
      }
      default:
        return
    }
  }
  const isDone = () => phase === 'done'
  return {
    done: isDone,
    step(shouldYield) {
      while (!isDone()) {
        work()
        if (!isDone() && shouldYield()) return false
      }
      return true
    },
    progress() {
      // com bacias finas, o princípio da barra é delas
      const lead = sight ? 0.4 : 0
      const rest = (x) => lead + (1 - lead) * x
      switch (phase) {
        case 'start':
          return 0
        case 'sight':
          return lead * sight.progress()
        case 'done':
          return 1
        case 'greedy':
        case 'verify':
        case 'settle':
          return rest(0.98)
        case 'views':
          return rest(0.1 + 0.88 * (pairs > 0 ? pairsDone / pairs : 1))
        case 'zones':
          return rest(0.05 + (0.05 * ci) / Math.max(1, cands.length))
        default:
          return rest(0.02)
      }
    },
    result: () => outcome,
  }
}
