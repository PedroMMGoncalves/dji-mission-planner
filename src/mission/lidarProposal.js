/**
 * O que o planeador propõe a uma missão de área com LiDAR: apertar as linhas
 * até o pior ponto do relevo ficar coberto (#175), e a velocidade e o
 * espaçamento que dão a densidade pretendida com menos voos (#176).
 *
 * Nada aqui é estimado: cada hipótese é planeada com o motor da aplicação
 * (planMissionFromProject), segue o terreno se a missão o segue, e a
 * cobertura mede-se de novo. O que se propõe é, por isso, o que se obtém ao
 * aplicar. Lógica pura, sem React.
 */
import { lidarAcquisition } from '../data/drones.js'
import { carryOverCells } from './cellCarryOver.js'
import { PARAM_LIMITS } from './defaults.js'
import { MAX_TRANSITIONAL_SPEED_MS } from './limits/exporting.js'
import { areaDensity } from './lidarDensity.js'
import {
  MIN_LIDAR_SIDE_OVERLAP_PCT,
  areaLidarCoverage,
  plannedAreas,
  recordedTrimM,
} from './lidarCoverage.js'
import { timeModelFor } from './magnetometer.js'
import { flightOwnS } from './opsSummary.js'
import { planMissionFromProject } from './planFromProject.js'
import { pointCloudPhotos } from './pointCloud.js'
import { referenceElevation } from './reference.js'
import { planTerrainFollow } from './terrainFollow.js'
import { findOptimalDirection, longestEdgeBearing } from '../utils/geo.js'
import {
  MAX_PROPOSED_OVERLAP_PCT,
  LIDAR_SPACING_STEP,
  LIDAR_MAX_TRIES,
  TRIES_LINES,
  TRIES_CELLS,
  FASTER_RATE_FRAC,
  DENSITY_OVER_FRAC,
} from './limits/lidar.js'

export { MAX_PROPOSED_OVERLAP_PCT } from './limits/lidar.js'

/** A área que `p` planeou, sem as zonas a não sobrevoar. */
const areaOf = (p) => ({ ...(p.noFly ?? { ring: p.ring, holes: p.holes }), cells: p.activeCells })

/** As velocidades propostas ficam à décima, como o ficheiro as leva. */
const tenth = (v) => Math.floor(v * 10 + 1e-6) / 10

/**
 * @typedef {object} LidarContext o estado da missão que as propostas mudam
 * @property {Record<string, any>} project o projecto, como planMissionFromProject o lê
 * @property {{zoneRadiusM?: number, vlosM?: number|null, zones?: Record<string, any>}} [equipment]
 * @property {any} terrain relevo carregado, ou null
 * @property {any} [ground] o mesmo em malha (groundGrid), para a cobertura e a procura
 * @property {{enabled: boolean, tolerance: number}} terrainFollow
 * @property {number|null} [refElev] cota da descolagem; null = a mínima debaixo da rota
 * @property {{verticalM: number, horizontalM: number}|null} [posError]
 * @property {boolean} [edgeLeft] aceita a orla por varrer de que o preflight só avisa
 * @property {number[][][]|null} [tiles] o mosaico a que `project.disabledTiles` se refere
 */

/**
 * A missão com os parâmetros `patch`, e a sua cobertura (null sem relevo).
 * @param {LidarContext} ctx
 * @param {Record<string, any>} [patch]
 * @param {{follow?: boolean}} [opts]
 */
export function planLidar(ctx, patch = {}, { follow = Boolean(ctx.terrainFollow?.enabled) } = {}) {
  const { project, equipment, terrain, ground = terrain, tiles = null } = ctx
  const off = [...(project.disabledTiles ?? [])]
  const run = (disabledTiles) =>
    planMissionFromProject(
      {
        ...project,
        params: { ...project.params, ...patch },
        // (já as deste mosaico)
        disabledTiles: new Set(disabledTiles),
        disabledTilesLayout: null,
        terrainFollow: { ...ctx.terrainFollow, enabled: follow },
      },
      // a seguir o terreno, os voos cortam-se com o tempo do relevo (#178)
      { ...equipment, terrain: follow ? terrain : null },
    )
  let p = run(tiles ? [] : off)
  // o mosaico por bateria muda de lado com o espaçamento e a velocidade: as
  // células desligadas passam para o novo como na aplicação
  if (tiles && off.length && p.mosaic?.cells?.length)
    p = run(
      carryOverCells({
        oldRing: project.ring,
        newRing: project.ring,
        oldCells: tiles.map((ring, id) => ({ id, ring })),
        newCells: p.mosaic.cells.map((c, id) => ({ id, ring: c.ring })),
        disabled: new Set(off),
      }).disabled,
    )
  if (!p.planOk) return null
  let coverage = null
  if (terrain) {
    const { elevationAt } = terrain
    const refElev =
      ctx.refElev ?? referenceElevation({ elevationAt, waypoints: p.planOk.waypoints }).elev
    const terrainResult = !follow
      ? null
      : (p.terrainResult ??
        planTerrainFollow(terrain, p.planOk, {
          refElev,
          agl: p.params.altitude,
          toleranceM: ctx.terrainFollow.tolerance,
        }))
    coverage = areaLidarCoverage({
      plan: p.planOk,
      refElev,
      terrain: ground,
      terrainResult,
      sensor: p.sensor,
      params: p.params,
      spacingM: p.spacingM,
      posError: ctx.posError,
      ...areaOf(p),
    })
  }
  return {
    plan: p,
    coverage,
    ok: !coverage || !(coverage.gap || coverage.low || (coverage.edgeLow && !ctx.edgeLeft)),
    flights: p.blocks?.length ?? 1,
    timeS: p.blocks?.length
      ? p.blocks.reduce((s, b) => s + flightOwnS(b), 0)
      : p.planOk.stats.flightTimeS + timeModelFor(p.params, p.sensor.type).overheadS,
  }
}

/** Sem o relevo: só os voos e o tempo. */
const flatOf = (ctx) => ({ ...ctx, terrain: null, ground: null })
/**
 * Também as alturas do seguimento de terreno saem da malha: com um relevo fino
 * segui-lo leva mais do que tudo o resto. O que se propõe confirma-se no
 * original.
 */
const quickOf = (ctx) => ({ ...ctx, terrain: ctx.ground ?? ctx.terrain })

/**
 * O parâmetro que dá um espaçamento de `spacingM` ou menos, e o que dá: a
 * sobreposição lateral, inteira, ou o espaçamento manual quando é ele que
 * manda, a meio metro.
 */
function spacingPatch(manual, swathM, spacingM) {
  if (manual) {
    const v = Math.max(PARAM_LIMITS.manualSpacing[0], Math.floor(spacingM * 2 + 1e-6) / 2)
    return { patch: { manualSpacing: v }, spacingM: v, pct: 100 * (1 - v / swathM) }
  }
  const pct = Math.max(PARAM_LIMITS.sideOverlap[0], Math.ceil(100 * (1 - spacingM / swathM) - 1e-6))
  return { patch: { sideOverlap: pct }, spacingM: swathM * (1 - pct / 100), pct }
}

/**
 * O maior espaçamento com que a missão fica coberta: procura-se sem a divisão
 * em voos, que custa muito mais do que as linhas e pouco lhes muda o sítio, e
 * o que sair confirma-se com ela.
 */
function widestCovering(ctx, fromM, extra = {}) {
  const manual = ctx.project.params?.spacingMode === 'manual'
  const whole = { ...ctx.project, split: { ...ctx.project.split, mode: 'none' }, cells: null }
  let best = searchWidest(
    { ...quickOf(ctx), project: { ...whole, disabledTiles: null }, tiles: null },
    fromM,
    extra,
  )
  for (let i = 0; i < LIDAR_MAX_TRIES && best; i++) {
    const res = planLidar(ctx, { ...extra, ...best.patch })
    if (res?.ok) return { ...best, ...res }
    const next = spacingPatch(
      manual,
      ctx.swathM,
      best.spacingM * (i < 2 ? 0.98 : LIDAR_SPACING_STEP),
    )
    best = next.pct > MAX_PROPOSED_OVERLAP_PCT ? null : next
  }
  return null
}

/**
 * A procura: o maior espaçamento, a partir de `fromM` para baixo, com que a missão fica
 * coberta e acima da sobreposição mínima, verificado com o plano; null se
 * nenhum razoável chega. A cada falha desce-se para o que as faixas medidas
 * pedem, ou 8 %, e no fim procura-se entre o que falhou e o que serviu.
 */
function searchWidest(ctx, fromM, extra) {
  const manual = ctx.project.params?.spacingMode === 'manual'
  let failedM = null
  let best = null
  let s = fromM
  for (let i = 0; i < LIDAR_MAX_TRIES && s > 0; i++) {
    const swathM = ctx.swathM
    const c = spacingPatch(manual, swathM, s)
    if (c.pct > MAX_PROPOSED_OVERLAP_PCT) {
      if (!best) return null
      break
    }
    // o mesmo valor inteiro de uma tentativa anterior: não há mais nada entre as duas
    if ((failedM != null && c.spacingM >= failedM) || (best && c.spacingM <= best.spacingM)) {
      if (best) break
      s *= LIDAR_SPACING_STEP
      continue
    }
    const res = planLidar(ctx, { ...extra, ...c.patch })
    if (res?.ok) best = { ...c, ...res }
    else {
      failedM = c.spacingM
      if (!best) {
        const need = res?.coverage?.needM
        s = Math.min(c.spacingM * LIDAR_SPACING_STEP, need > 0 ? need : Infinity)
        // as faixas não chegam ao chão no pior ponto: nenhum espaçamento resolve
        if (res?.coverage && need != null && need <= 0) return null
        continue
      }
    }
    if (failedM == null) break
    s = (failedM + best.spacingM) / 2
  }
  return best
}

/**
 * O mesmo, mas numa área onde nenhum espaçamento evita o aviso da orla (os bicos de uma área
 * pequena) fica o que não bloqueia. `edgeLeft` diz se foi preciso.
 */
function widestPossible(ctx, fromM, extra = {}) {
  const best = widestCovering(ctx, fromM, extra)
  if (best || ctx.edgeLeft) return best
  const loose = widestCovering({ ...ctx, edgeLeft: true }, fromM, extra)
  return loose && { ...loose, edgeLeft: true }
}

/** A missão de agora, e o contexto com a largura da faixa, que as conversões usam. */
function withSwath(ctx) {
  const now = planLidar(ctx.terrainFollow?.enabled ? ctx : flatOf(ctx))
  return now ? { now, ctx: { ...ctx, swathM: now.plan.footprint.across } } : null
}

/**
 * Apertar as linhas até cobrir o pior ponto (#175): o parâmetro que muda, o
 * espaçamento que fica, e os voos e o tempo, de agora e depois. null quando
 * nenhum espaçamento razoável resolve, ou quando já está resolvido.
 * @param {LidarContext} context
 * @param {{gap: boolean, low: boolean, edgeLow?: boolean, needM: number|null}|null} [known] a cobertura de agora,
 *   se já está medida
 */
export function tightenLines(context, known = null) {
  const coverage = known ?? planLidar(context)?.coverage
  if (!coverage?.gap && !coverage?.low && !coverage?.edgeLow) return null
  const { now, ctx } = withSwath(context)
  const { spacingM } = now.plan
  // com as linhas mais afastadas do que a faixa, começa-se já por uma que as junte
  const touchM =
    spacingM > ctx.swathM ? ctx.swathM * (1 - MIN_LIDAR_SIDE_OVERLAP_PCT / 100) : Infinity
  const fromM = Math.min(spacingM * 0.99, coverage.needM ?? Infinity, touchM)
  const onlyEdge = !coverage.gap && !coverage.low
  const best = onlyEdge ? widestCovering(ctx, fromM) : widestPossible(ctx, fromM)
  return best && offer(best, best.patch, now)
}

/** Uma proposta: o que muda, e os voos e o tempo, de agora e depois. */
const offer = (res, patch, now) => ({
  patch,
  spacingM: res.spacingM ?? res.plan.spacingM,
  flights: res.flights,
  timeS: res.timeS,
  flightsNow: now.flights,
  timeNowS: now.timeS,
})

/** A menor margem, em pontos inteiros, com que a orla fica coberta; null se nenhuma chega. */
function marginCovering(ctx) {
  const quick = quickOf(ctx)
  const covers = (bufferPct) => Boolean(planLidar(quick, { bufferPct })?.ok)
  let failed = Math.floor(ctx.project.params?.bufferPct || 0)
  let pct = PARAM_LIMITS.bufferPct[1]
  if (failed >= pct || !covers(pct)) return null
  while (pct - failed > 1) {
    const mid = Math.floor((pct + failed) / 2)
    if (covers(mid)) pct = mid
    else failed = mid
  }
  return { bufferPct: pct }
}

/**
 * O que tira a falha da orla com menos voos e, em empate, menos tempo: uma margem, as linhas ao
 * longo do lado maior ou na direcção óptima, ou menos espaçamento. Cada hipótese é verificada
 * com o plano; null quando nenhuma chega.
 * @param {LidarContext} context
 * @param {{gap: boolean, low: boolean, needM: number|null}} coverage a de agora
 */
export function coverEdge(context, coverage) {
  const { now, ctx } = withSwath(context)
  const { ring, spacingM, params } = now.plan
  const angles = [longestEdgeBearing(ring), findOptimalDirection(ring, spacingM)]
    .filter((deg) => deg != null)
    .map((deg) => Math.round(deg) % 360)
    .filter((deg, i, all) => all.indexOf(deg) === i && (deg - params.angle) % 180 !== 0)
  const found = [marginCovering(ctx), ...angles.map((angle) => ({ angle }))].flatMap((patch) => {
    const res = patch && planLidar(ctx, patch)
    return res?.ok ? [offer(res, patch, now)] : []
  })
  const tight = tightenLines(context, coverage)
  if (tight) found.push(tight)
  found.sort((a, b) => a.flights - b.flights || a.timeS - b.timeS)
  return found[0] ?? null
}

/**
 * Seguir o terreno resolve? Só se oferece quando tira o item: as falhas entre
 * linhas, as da orla (que em terreno plano não dependem dele) ou a
 * sobreposição baixa.
 * @param {LidarContext} ctx
 * @param {{gap: boolean, inner: boolean, edgeLow?: boolean}} coverage a de agora
 */
export function followResolves(ctx, coverage) {
  const c = planLidar(quickOf(ctx), {}, { follow: true })?.coverage
  if (!c) return false
  if (coverage.inner) return !c.inner
  if (coverage.edgeLow && c.edgeLow) return false
  return !c.gap && (coverage.gap || !c.low)
}

/**
 * O que resolve um item da cobertura, calculado só quando se pergunta e uma
 * só vez: são vários planos, e enquanto se escreve não há quem os leia.
 * @param {LidarContext} ctx
 * @param {{gap: boolean, inner: boolean, low: boolean, edgeLow?: boolean,
 *   needM: number|null}} coverage
 */
export function coverageAdvice(ctx, coverage) {
  const once = (f) => {
    let v = null
    return () => (v ??= { r: f() }).r
  }
  return {
    follows: once(() => !ctx.terrainFollow?.enabled && followResolves(ctx, coverage)),
    tighten: once(() => tightenLines(ctx, coverage)),
    edge: once(() => coverEdge(ctx, coverage)),
  }
}

/**
 * O que uma proposta custa, como chave do dicionário e valores: os voos ou,
 * numa missão num só voo, os minutos.
 * @param {{flights: number, flightsNow: number, timeS: number, timeNowS: number}} p
 */
export function proposalCost({ flights, flightsNow, timeS, timeNowS }) {
  const min = (s) => Math.max(1, Math.round(s / 60))
  return flights > 1 || flightsNow > 1
    ? { key: 'lidar.costFlights', params: { n: flights, now: flightsNow } }
    : { key: 'lidar.costTime', params: { n: min(timeS), now: min(timeNowS) } }
}

/** A mais alta que se propõe: a da aeronave, até à documentada no WPML (15 m/s). */
const proposedMax = (p) => Math.min(p.aircraft.speedRange.max, MAX_TRANSITIONAL_SPEED_MS)

/**
 * A velocidade mais alta de uma proposta: a de proposedMax e, na L3, a que
 * dá a sobreposição frontal das fotos com o intervalo mínimo entre elas.
 */
function topSpeed(p) {
  const { min } = p.aircraft.speedRange
  const max = proposedMax(p)
  if (!p.sensor.pointCloud) return max
  const photos = pointCloudPhotos({
    altitudeM: p.params.altitude,
    speed: max,
    frontOverlapPct: p.params.frontOverlap,
  })
  return photos ? Math.max(min, Math.min(max, tenth(photos.maxSpeed))) : max
}

/**
 * A velocidade e o espaçamento que dão a densidade média `wanted` (pontos por
 * m², todas as passagens somadas), entre as que cobrem o relevo com a
 * sobreposição mínima (#176). Experimentam-se vários espaçamentos, do maior
 * que cobre ao que se voaria à velocidade máxima, e fica o de menos voos;
 * em empate, o de menos tempo. Com um mosaico são segundos: `steps` devolve a
 * mão a quem chama entre dois planos.
 *
 * `error`: 'above-cap' (a altura passa o máximo do sensor a esta taxa de
 * impulsos), 'uncovered' (nenhum espaçamento cobre o relevo), 'unreachable'
 * (nem à velocidade mínima; `maxDensity` diz até onde vai).
 * `limit`: sai mais densidade do que a pedida porque a velocidade já é a máxima, e o
 * que a limita — o intervalo das fotos da L3 ('photos') ou a aeronave ('aircraft').
 * `faster`: outra taxa de impulsos, dentro do seu máximo de altura, com que a
 * mesma densidade se dá com linhas mais largas ou mais depressa.
 * @param {LidarContext} context
 * @param {number} wanted
 */
function* steps(context, wanted) {
  if (!(wanted > 0)) return null
  const base = withSwath(context)
  const prr = base?.now.plan.workingPrr
  if (!(prr > 0)) return null
  const { now } = base
  const p = now.plan
  const { altitude } = p.params
  const capM = p.maxAglM
  if (capM > 0 && altitude > capM) return { error: 'above-cap', capM }
  const manual = p.params.spacingMode === 'manual'
  const vMin = p.aircraft.speedRange.min
  const vMax = topSpeed(p)
  yield
  const widest = widestPossible(
    quickOf(base.ctx),
    base.ctx.swathM * (1 - MIN_LIDAR_SIDE_OVERLAP_PCT / 100),
    {
      speed: Math.min(vMax, p.speed),
    },
  )
  if (!widest) return { error: 'uncovered' }
  const ctx = { ...base.ctx, edgeLeft: Boolean(widest.edgeLeft) }
  /** velocidade × espaçamento que dá a densidade pedida, com linhas de sobra */
  const product = (rate) => (p.passes * rate) / wanted
  // numa área de poucas linhas passam menos faixas do que o espaçamento diz: a parte que fica
  const share =
    (widest.plan.densityMeanPerM2 * widest.plan.speed * widest.spacingM) / (p.passes * prr)
  const tight = ctx.swathM * (1 - MAX_PROPOSED_OVERLAP_PCT / 100)
  const reach = product(prr)
  if (reach < vMin * tight)
    return {
      error: 'unreachable',
      maxDensity: Math.floor(
        planLidar(flatOf(ctx), { ...spacingPatch(manual, ctx.swathM, tight).patch, speed: vMin })
          ?.plan.densityMeanPerM2 ?? 0,
      ),
      faster: fasterRate(p, wanted / share, vMax, widest.spacingM, tight),
    }
  // do mais largo ao que se voa à velocidade máxima, ou ao mais apertado
  const top = Math.min(widest.spacingM, reach / vMin)
  const low = Math.min(top, Math.max(tight, reach / vMax))
  const flat = flatOf(ctx)
  /** Os voos e o tempo com linhas a `spacingM` e a velocidade que dá a densidade. */
  const tried = new Map()
  const seen = new Set()
  let maxDensity = 0
  const attempt = (spacingM) => {
    const c = spacingPatch(manual, ctx.swathM, spacingM)
    let speed = Math.min(vMax, tenth(reach / c.spacingM))
    if (seen.has(c.spacingM) || speed < vMin || c.pct > MAX_PROPOSED_OVERLAP_PCT) return
    seen.add(c.spacingM)
    // com poucas linhas a densidade fica aquém: voa-se mais devagar (um mosaico pode mudar com
    // a velocidade, e confirma-se outra vez)
    for (let i = 0; i < 3 && speed >= vMin; i++) {
      const patch = { ...c.patch, speed }
      const res = planLidar(flat, patch)
      if (!res) return
      const got = res.plan.densityMeanPerM2
      maxDensity = Math.max(maxDensity, (got * speed) / vMin)
      if (got >= wanted * (1 - 1e-9)) {
        tried.set(c.spacingM, { ...c, patch, speed, flights: res.flights, timeS: res.timeS })
        return
      }
      speed = Math.min(tenth(speed - 0.1), tenth((speed * got) / wanted))
    }
  }
  // o número de voos anda aos saltos com o espaçamento (cada voo leva linhas
  // inteiras, ou o mosaico muda de quadrados): só experimentando se sabe. Um
  // mosaico custa dez vezes mais a planear, e varia mais devagar
  const cells = ['battery', 'tiles'].includes(p.split.mode)
  const n = cells ? TRIES_CELLS : TRIES_LINES
  for (let k = 0; k <= n; k++) {
    yield
    attempt(top + ((low - top) * k) / n)
  }
  // com poucas linhas, só as mais juntas do que isso podem chegar
  if (!tried.size)
    for (let k = 1; k <= n; k++) {
      yield
      attempt(low + ((tight - low) * k) / n)
    }
  if (!tried.size)
    return {
      error: 'unreachable',
      maxDensity: Math.floor(maxDensity),
      faster: fasterRate(p, wanted / share, vMax, widest.spacingM, tight),
    }
  const ranked = () =>
    [...tried.values()].sort((x, y) => x.flights - y.flights || x.timeS - y.timeS)
  // e à volta do melhor, a metade do passo e a um quarto
  for (const half of [2, 4]) {
    const c = ranked()[0]
    const step = (top - low) / n / half
    if (c && step > 0)
      for (const s of [c.spacingM + step, c.spacingM - step]) {
        yield
        if (s <= top && s >= low) attempt(s)
      }
  }
  let best = null
  for (const c of ranked()) {
    yield
    const res = planLidar(ctx, c.patch)
    if (!res?.ok) continue
    // os voos que ficam: a seguir o terreno, com o relevo
    best = { ...c, flights: res.flights, timeS: res.timeS, res }
    break
  }
  if (!best) return { error: 'uncovered' }
  const { plan } = best.res
  const points = areaDensity({
    payload: plan.activePayload,
    speed: plan.speed,
    acrossM: ctx.swathM,
    spacingM: plan.spacingM,
    params: plan.params,
    plan: plan.planOk,
    areas: plannedAreas(areaOf(plan)),
    trimM: recordedTrimM(plan.sensor, plan.params),
    swathM: best.res.coverage?.swathM,
  })
  const density = points.mean
  return {
    patch: best.patch,
    speed: best.speed,
    spacingM: best.spacingM,
    density,
    // do pior sítio ao melhor, como no cartão; null quando não se sabe
    minimum: points.minimum == null ? null : (points.range ?? [points.minimum, points.minimum]),
    limit:
      best.speed >= vMax - 1e-6 && density > wanted * DENSITY_OVER_FRAC
        ? vMax < proposedMax(p)
          ? 'photos'
          : 'aircraft'
        : null,
    flights: best.flights,
    timeS: best.timeS,
    flightsNow: now.flights,
    timeNowS: now.timeS,
    same: Object.entries(best.patch).every(([k, v]) => Math.abs(p.params[k] - v) < 1e-6),
    // a taxa só limita quando nem as linhas mais largas se voam à velocidade máxima
    faster:
      reach * share < FASTER_RATE_FRAC * vMax * widest.spacingM
        ? fasterRate(p, wanted / share, vMax, widest.spacingM, tight)
        : null,
  }
}

/**
 * A proposta de `steps`, de uma vez.
 * @param {LidarContext} context
 * @param {number} wanted
 */
export function densityProposal(context, wanted) {
  const run = steps(context, wanted)
  let s = run.next()
  while (!s.done) s = run.next()
  return s.value
}

/**
 * O mesmo sem prender o ecrã: um plano de cada vez. null quando `stopped` diz
 * que já não interessa (mudou a missão, ou pediu-se outra densidade).
 * @param {LidarContext} context
 * @param {number} wanted
 * @param {() => boolean} [stopped]
 */
export async function densityProposalAsync(context, wanted, stopped = () => false) {
  const run = steps(context, wanted)
  for (;;) {
    await new Promise((r) => setTimeout(r, 0))
    if (stopped()) return null
    const s = run.next()
    if (s.done) return s.value
  }
}

/**
 * A taxa de impulsos mais baixa que, à altura da missão, dá a densidade pedida
 * à velocidade máxima com as linhas mais largas que cobrem (`widestM`), ou a
 * maior que houver. null sem modos de aquisição, ou sem nenhuma que chegue.
 */
function fasterRate(p, wanted, vMax, widestM, tightM) {
  const rates = p.payload.acquisition?.rates
  if (!rates) return null
  const nowKhz = lidarAcquisition(p.payload, p.tuning).rateKhz
  const vMin = p.aircraft.speedRange.min
  // a parte dos impulsos que cai na faixa de trabalho é a mesma a qualquer taxa
  const share = p.workingPrr / p.maxPrr
  const options = rates
    .filter((r) => r.khz > nowKhz && r.maxAglM >= p.params.altitude)
    .map((r) => {
      const reach = (p.passes * r.khz * 1000 * share) / wanted
      const spacingM = Math.min(widestM, reach / vMin)
      return {
        khz: r.khz,
        capM: r.maxAglM,
        spacingM,
        speed: Math.min(vMax, tenth(reach / spacingM)),
      }
    })
    .filter((r) => r.spacingM >= tightM)
  return options.find((r) => r.speed >= vMax) ?? options[options.length - 1] ?? null
}
