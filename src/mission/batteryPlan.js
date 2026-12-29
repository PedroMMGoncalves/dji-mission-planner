/**
 * Planear por baterias (#177): quantas baterias a área pede no mínimo, o que
 * a divisão de agora deixa por usar, os hectares de cada bateria, a repartição
 * dos voos pelos dias e a comparação das divisões. Uma bateria é aqui um
 * conjunto, e um conjunto é um voo.
 *
 * O MÍNIMO é um limite inferior a sério: nenhuma divisão com todos os voos
 * dentro do tempo útil fica abaixo dele. Conta só o que qualquer divisão tem
 * de voar (as linhas do levantamento, as inversões entre elas, o tempo fixo de
 * cada voo e o trânsito da base mais próxima), e as contas saem do plano sem
 * divisão feito pelo motor da aplicação (planMissionFromProject), não de uma
 * fórmula da área. A demonstração está em docs/METODOS.md §4.4. Pode não ser
 * atingível: fiadas de amarração, ligações compridas e voos que não enchem a
 * bateria só o aumentam.
 *
 * Com o magnetómetro não há mínimo: os troços de controlo, as linhas repetidas
 * e a calibração dependem da divisão, e um limite sem eles ficava muito abaixo
 * do possível. Lógica pura.
 */
import { bufferDistanceMeters, distanceToArea, ringToPolygon, turnCostS } from '../utils/geo.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../utils/units.js'
import { layoutBlocks } from './baseLayout.js'
import { carryOverCells } from './cellCarryOver.js'
import { maxSideFor } from './defaults.js'
import { vlosFor } from './equipment.js'
import { isLineSurvey } from './magnetometer.js'
import { slackPctOf, usesBatteryBlocks } from './batteryBlocks.js'
import { batteryUse } from './batteryUse.js'
import { planMissionFromProject } from './planFromProject.js'
import { splitPatch } from './plannedSplit.js'
import { divisionNeeds, fitSearch } from './slackSearch.js'
import { NO_LAYOUT, manualFor } from './splitChoices.js'
import {
  MIN_COUNTED_M,
  LENGTH_TOLERANCE,
  ROW_SHIFT_M,
  SLACK_COST_MS,
  SLACK_TRIES_MAX,
  SLACK_TRIES,
  SLACK_FLIGHTS_MAX,
} from './limits/battery.js'

export { batteryUse, flightBatteryS } from './batteryUse.js'

const fin = (v) => typeof v === 'number' && Number.isFinite(v)

/* ------------------------------------------------------------------ */
/* O mínimo teórico                                                     */
/* ------------------------------------------------------------------ */

/**
 * @typedef {object} Minimum
 * @property {number} batteries o mínimo de baterias (inteiro)
 * @property {number} exact as mesmas baterias, sem arredondar
 * @property {number} perFlightS o que cada voo dá para o trabalho da área (s)
 */

/**
 * O que um plano sem divisão tem de linhas: o comprimento, os troços, as
 * passagens (dupla grelha, nadir) e as filas de cada uma. As filas contam-se
 * pela distância perpendicular às linhas: dois troços da mesma fila (de um
 * lado e do outro de um recorte) são uma só. Com `loose` (células soltas, cada
 * uma com as suas passagens), as linhas da mesma direcção juntam-se todas.
 * @param {number[][][]} lines
 * @param {number} spacingM
 * @param {boolean} [loose]
 * @returns {{lengthM: number, segments: number, passes: number, rows: number}}
 */
export function surveyWork(lines, spacingM, loose = false) {
  const list = (lines ?? []).filter((s) => Array.isArray(s) && s.length >= 2)
  if (list.length === 0) return { lengthM: 0, segments: 0, passes: 0, rows: 0 }
  const lat0 = list[0][0][1]
  const kx = metersPerDegLon(lat0)
  const xy = (p) => [p[0] * kx, p[1] * M_PER_DEG_LAT]
  let lengthM = 0
  let segments = 0
  /** @type {Array<{dir: number[], offsets: number[]}>} */
  const passes = []
  for (const seg of list) {
    const a = xy(seg[0])
    const b = xy(seg[seg.length - 1])
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (len < MIN_COUNTED_M) continue
    lengthM += len
    segments += 1
    const dir = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
    // uma passagem acaba quando as linhas mudam de direcção
    const same = (p) => Math.abs(p.dir[0] * dir[0] + p.dir[1] * dir[1]) >= Math.SQRT1_2
    let pass = (loose ? passes : passes.slice(-1)).find(same)
    if (!pass) {
      pass = { dir, offsets: [] }
      passes.push(pass)
    }
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    pass.offsets.push(m[0] * pass.dir[1] - m[1] * pass.dir[0])
  }
  let rows = 0
  for (const { offsets } of passes) {
    offsets.sort((p, q) => p - q)
    rows += 1
    for (let i = 1; i < offsets.length; i++)
      if (offsets[i] - offsets[i - 1] > spacingM / 2) rows += 1
  }
  return { lengthM, segments, passes: passes.length, rows }
}

/**
 * Quantas baterias, no mínimo. Com N voos, qualquer divisão gasta pelo menos
 *   Σ linhas / v + (troços − N) · inversão + (filas − passagens · N) · e / v
 * (entre dois troços do mesmo voo há uma inversão, e de uma fila à outra
 * voa-se pelo menos o espaçamento), mais o tempo fixo e o trânsito de cada voo;
 * tudo isso cabe em N vezes o tempo útil. Resolvido em ordem a N.
 * @param {object} o
 * @param {number[][][]} o.lines linhas do levantamento, sem divisão nem fiadas de amarração
 * @param {number} o.speed
 * @param {number} o.spacingM
 * @param {number} o.usableS tempo útil de uma bateria (s)
 * @param {number} [o.fixedS] tempo fixo por voo (s)
 * @param {number} [o.transitS] o menor trânsito de um voo (s)
 * @param {number} [o.stopsPerLine] paragens a meio de cada linha (a L3: 2)
 * @param {number} [o.stopEveryM] com paragem em todas as fotos, o intervalo (0 = sem)
 * @param {number} [o.overshootM]
 * @param {boolean} [o.byRows] conta as filas e não os troços (células soltas, que outra
 *   divisão podia juntar)
 * @returns {Minimum|null}
 */
export function minimumBatteries({
  lines,
  speed,
  spacingM,
  usableS,
  fixedS = 0,
  transitS = 0,
  stopsPerLine = 0,
  stopEveryM = 0,
  overshootM = 0,
  byRows = false,
}) {
  if (!(speed > 0) || !(usableS > 0) || !(spacingM > 0)) return null
  const w = surveyWork(lines, spacingM, byRows)
  if (w.segments === 0) return null
  const n = byRows ? w.rows : w.segments
  const lengthM = w.lengthM * (1 - LENGTH_TOLERANCE)
  const turnS = turnCostS(speed)
  const rowS = Math.max(0, spacingM - ROW_SHIFT_M) / speed
  let work = lengthM / speed + w.rows * rowS + turnS * n
  if (stopEveryM > 0) {
    // cada troço de comprimento L para em L/i − 1 fotos entre os cantos, e
    // partir uma linha em duas troca uma dessas paragens por uma inversão (duas)
    const core = Math.max(0, lengthM - 2 * Math.max(0, overshootM) * w.segments)
    work += (turnS / 2) * (core / stopEveryM - n)
  } else work += (turnS / 2) * stopsPerLine * n
  // o que uma bateria dá para as linhas: o voo tem menos uma inversão do que
  // linhas e, em cada passagem, menos uma mudança de fila do que filas
  const perFlight = usableS - fixedS - transitS + turnS + w.passes * rowS
  if (!(usableS - fixedS - transitS > 0)) return null
  const exact = Math.max(0, work / perFlight)
  return { batteries: Math.max(1, Math.ceil(exact - 1e-9)), exact, perFlightS: perFlight }
}

/**
 * O menor trânsito que um voo pode ter (s): da base mais próxima da área, ida
 * e volta, do pior ponto da zona de descolagem, como no plano. Sem bases é 0.
 * @param {{ring: number[][]|null, bases?: Array<{id: string, point: number[], radiusM?: number|null}>,
 *   zones?: Record<string, any>|null, zoneRadiusM?: number, speed: number, reachM?: number,
 *   cells?: number[][][]|null}} o `reachM`: o que as linhas podem passar para fora da área
 */
export function minimumTransitS({
  ring,
  bases = [],
  zones = null,
  zoneRadiusM = 0,
  speed,
  reachM = 0,
  cells = null,
}) {
  if (!ring || !bases?.length || !(speed > 0)) return 0
  const outlines = cells?.length ? cells : [ring]
  // com muitas bases e células, só se medem os contornos que podem ser o mais
  // próximo: um círculo à volta de cada um diz quais não podem (#230)
  const kx = metersPerDegLon(ring[0][1])
  const flat = ([lon, lat]) => [(lon - ring[0][0]) * kx, (lat - ring[0][1]) * M_PER_DEG_LAT]
  const circles = outlines.map((o) => {
    const pts = o.map(flat)
    const [x, y] = [0, 1].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length)
    return { x, y, r: Math.max(...pts.map((p) => Math.hypot(p[0] - x, p[1] - y))) }
  })
  const nearest = (point) => {
    const [x, y] = flat(point)
    // (por defeito: 1 % para a conta em planta)
    const least = circles.map((c) => 0.99 * Math.hypot(x - c.x, y - c.y) - 1.01 * c.r)
    let d = Infinity
    for (const i of [least.indexOf(Math.min(...least)), ...outlines.keys()])
      if (!(least[i] >= d)) d = Math.min(d, distanceToArea(point, outlines[i]) ?? 0)
    return d
  }
  let best = Infinity
  for (const b of bases) {
    const z = zones?.[b.id]
    const r = z && !z.error ? z.radiusM : fin(b.radiusM) ? b.radiusM : zoneRadiusM
    const d = nearest(b.point)
    best = Math.min(best, Math.max(0, d - reachM) + Math.max(0, r ?? 0))
  }
  return (2 * best) / speed
}

/**
 * O mínimo de baterias de um projecto normalizado (o objecto de
 * planMissionFromProject), qualquer que seja a divisão escolhida nele; null
 * com o magnetómetro, sem plano ou sem tempo útil que chegue.
 * @param {any} n
 * @param {{zoneRadiusM?: number, vlosM?: number|null, zones?: Record<string, any>|null,
 *   activeCells?: number[][][]|null}} [ctx] `activeCells`: as células em uso quando há
 *   células desligadas (o mínimo é então o do que se voa)
 * @returns {Minimum|null}
 */
export function projectMinimum(
  n,
  { zoneRadiusM = 100, vlosM = null, zones = null, activeCells = null } = {},
) {
  const opts = { zoneRadiusM, vlosM }
  const gridCells = Array.isArray(n?.cells) && n.cells.length ? n.cells : null
  const cells = gridCells ?? activeCells
  // sem fiadas de amarração (cada divisão tem as suas)
  const whole = (bufferPct) =>
    planMissionFromProject(
      {
        ...n,
        cells,
        bases: [],
        disabledTiles: null,
        split: { ...(n.split ?? {}), mode: 'none' },
        params: { ...(n.params ?? {}), tieLine: false, bufferPct },
      },
      opts,
    )
  const pct = Math.max(0, n?.params?.bufferPct || 0)
  // a margem é a da área inteira num corte por linhas e a de cada bloco num
  // mosaico, que é menor: conta-se o que der menos, com ela ou sem ela
  const plans = [whole(0), ...(pct > 0 && !cells ? [whole(pct)] : [])]
  if (plans.some((p) => !p.planOk || isLineSurvey(p.sensor.type))) return null
  const p = plans[0]
  const { overshoot = 0, waypointStops } = p.params
  // o que uma linha pode passar para fora do contorno: o prolongamento e a
  // margem (por excesso: o lado de um bloco não passa do maior destes)
  const side = Math.max(
    100 * bufferDistanceMeters(ringToPolygon(p.ring), 1) * 2,
    p.split.tileSize ?? 0,
    2 * maxSideFor(p.split, vlosM),
  )
  const reachM = Math.max(0, overshoot) + (pct / 100) * side + ROW_SHIFT_M
  const fixedS = p.params.pcCalibrationS > 0 ? p.params.pcCalibrationS : 0
  const transitS = minimumTransitS({
    ring: p.ring,
    cells,
    bases: n.bases ?? [],
    zones,
    zoneRadiusM,
    speed: p.speed,
    reachM,
  })
  const stopEveryM = waypointStops === 'all' && p.photoMode === 'waypoint' ? p.intervalM : 0
  const results = plans.map((q) =>
    minimumBatteries({
      lines: q.planOk.lines,
      speed: q.speed,
      spacingM: q.spacingM,
      usableS: q.usableS,
      fixedS,
      transitS,
      stopsPerLine:
        waypointStops === 'marks'
          ? Math.min(...(q.planOk.perLine ?? [2]).map((k) => Math.min(2, Math.max(0, k - 2))))
          : 0,
      stopEveryM,
      overshootM: Math.max(0, overshoot),
      byRows: Boolean(cells),
    }),
  )
  if (results.some((r) => r == null)) return null
  return results.reduce((a, b) => (b.exact < a.exact ? b : a))
}

/* ------------------------------------------------------------------ */
/* A divisão contra a bateria                                           */
/* ------------------------------------------------------------------ */

/**
 * A folga por voo com que todos os blocos da «Bateria» cabem no tempo útil
 * (split.slackPct). Os blocos medem-se em planta, com uma base num canto do
 * próprio bloco; as subidas do relevo (#178) e uma base mais longe podem passar
 * do que lá sobra (#174). Onde a folga não muda os blocos, porque é o alcance visual
 * que os limita, o lado máximo com que cabem (#262). Experimenta-se com o motor, com o
 * relevo do contexto quando a missão o segue; null quando não há nada a resolver, ou
 * quando nada o resolve (uma base longe de mais).
 * @param {any} n projecto normalizado, com `terrainFollow` e as células desligadas
 *   no `tileSel` do contexto
 * @param {Parameters<typeof planSplit>[2]} ctx
 * @returns {{pct: number, sideM: number|null, flights: number, flightsNow: number}|null}
 *   `sideM`: o lado máximo, ou null se basta a folga
 */
export function blockSlack(n, ctx) {
  if (!usesBatteryBlocks(n?.split)) return null
  const at = (patch) => {
    const { use, needs } = planSplit({ ...n, split: { ...n.split, ...patch } }, 'battery', {
      ...ctx,
      autoSlack: false,
    })
    return use && { ...use, ...needs }
  }
  const from = slackPctOf(n.split)
  const now = at({ slackPct: from })
  if (!now?.over) return null
  const fits = (use) => use.over === 0 && use.worstFrac <= 1
  const best = fitSearch({
    from,
    now,
    at: ({ pct, sideM }) =>
      at({ slackPct: pct, ...(sideM == null ? {} : { maxSide: sideM, maxSideAuto: false }) }),
    fits,
    limits: {
      triesMax: SLACK_TRIES_MAX,
      tries: SLACK_TRIES,
      flightsMax: SLACK_FLIGHTS_MAX,
      costMax: SLACK_COST_MS,
    },
  })
  return (
    best && {
      pct: best.pct,
      sideM: best.sideM,
      flights: best.tried.flights,
      flightsNow: now.flights,
    }
  )
}

/* ------------------------------------------------------------------ */
/* Os dias                                                              */
/* ------------------------------------------------------------------ */

/**
 * @typedef {object} MissionDay
 * @property {number} day 1, 2, …
 * @property {number[]} blockIds
 * @property {string[]} labels rótulos dos voos, pela ordem de voo
 */

/**
 * Os voos repartidos pelos dias, pela ordem de voo, com no máximo `capacity`
 * por dia (dayCapacity, equipment.js). O número de dias é o menor possível;
 * dentro dele, os voos de uma base ficam no mesmo dia sempre que se consegue,
 * e os primeiros dias vão mais cheios. null sem capacidade conhecida.
 * @param {Array<{blockId: number, label: string, baseId?: string|null}>} flights pela ordem de voo
 * @param {number|null|undefined} capacity
 * @returns {MissionDay[]|null}
 */
export function splitIntoDays(flights, capacity) {
  const list = Array.isArray(flights) ? flights : []
  const cap = Math.floor(Number(capacity ?? NaN))
  if (list.length === 0 || !(cap >= 1)) return null
  const n = list.length
  const days = Math.ceil(n / cap)
  // cuts[d][i]: o menor número de bases partidas ao voar os voos i… em d dias
  const splits = (j) =>
    j < n && list[j].baseId != null && list[j].baseId === list[j - 1].baseId ? 1 : 0
  const cuts = Array.from({ length: days + 1 }, () => new Array(n + 1).fill(Infinity))
  cuts[0][n] = 0
  for (let d = 1; d <= days; d++)
    for (let i = n - 1; i >= 0; i--)
      for (let j = i + 1; j <= Math.min(n, i + cap); j++)
        cuts[d][i] = Math.min(cuts[d][i], splits(j) + cuts[d - 1][j])
  /** @type {MissionDay[]} */
  const out = []
  let i = 0
  for (let d = days; d >= 1; d--) {
    let end = i + 1
    for (let j = i + 1; j <= Math.min(n, i + cap); j++)
      if (splits(j) + cuts[d - 1][j] === cuts[d][i]) end = j
    const part = list.slice(i, end)
    out.push({
      day: out.length + 1,
      blockIds: part.map((f) => f.blockId),
      labels: part.map((f) => f.label),
    })
    i = end
  }
  return out
}

/**
 * Os voos de uma divisão pela ordem de voo (a da disposição por bases; sem
 * bases, a dos blocos), para splitIntoDays.
 * @param {any[]|null|undefined} blocks
 * @param {Record<string, any>|null|undefined} byBlock
 */
export function flightsInOrder(blocks, byBlock) {
  return (blocks ?? [])
    .map((b) => {
      const f = byBlock?.[b.id]
      return {
        blockId: b.id,
        label: f?.flightLabel || String(b.id),
        baseId: f?.baseId ?? null,
        order: f?.flight > 0 ? f.flight : b.id,
      }
    })
    .sort((a, b) => a.order - b.order)
}

/* ------------------------------------------------------------------ */
/* Comparar as divisões                                                 */
/* ------------------------------------------------------------------ */

/**
 * As divisões a comparar: as que se dimensionam pela bateria com este sensor
 * e, se for outra, a que está escolhida («Faixas» e «Quadrícula» vêm de uma
 * medida escrita à mão).
 * @param {string} sensorType
 * @param {string} current
 * @param {{sameBlocks?: boolean}} [o] `sameBlocks`: «Blocos» dá os voos de «Bateria»
 *   (blocksAsBattery), e só entra se for a escolhida
 */
export function comparableModes(sensorType, current, { sameBlocks = false } = {}) {
  const blocks = isLineSurvey(sensorType) && (!sameBlocks || current === 'blocks')
  const sized = blocks ? ['lines', 'blocks', 'battery'] : ['lines', 'battery']
  return current === 'none' || sized.includes(current) ? sized : [...sized, current]
}

/**
 * O resultado de uma divisão, pelo motor da aplicação: o projecto planeado com
 * `mode`, as células desligadas passadas para o mosaico novo por sobreposição
 * (como ao mudar a divisão no painel) e o trânsito das bases marcadas.
 * @param {any} n projecto normalizado (o de planMissionFromProject)
 * @param {string} mode
 * @param {{zoneRadiusM?: number, vlosM?: number|null, zones?: Record<string, any>|null,
 *   tileSel?: {cells: any[]|null, ring: number[][]|null, disabled: Set<number>}|null,
 *   terrain?: any, autoSlack?: boolean}} [ctx] `terrain`: o relevo, que com o
 *   seguimento de terreno ligado no projecto conta no corte e no tempo dos voos
 *   (#178); `autoSlack` false: só a folga do projecto
 * @returns {{mode: string, error: string|null, use: ReturnType<typeof batteryUse>,
 *   needs?: import('./slackSearch.js').DivisionNeeds|null}} `needs`: numa divisão em
 *   mosaico, o que os voos dizem do que falta
 */
export function planSplit(
  n,
  mode,
  {
    zoneRadiusM = 100,
    vlosM = null,
    zones = null,
    tileSel = null,
    terrain = null,
    autoSlack = true,
  } = {},
) {
  const opts = { zoneRadiusM, vlosM, terrain, zones: zones ?? {}, autoSlack }
  const project = {
    ...n,
    split: { ...(n.split ?? {}), ...splitPatch(n.split ?? {}, { mode }) },
    disabledTiles: null,
    disabledTilesLayout: null,
  }
  let r = planMissionFromProject(project, opts)
  const cells = r.mosaic?.cells
  if (Array.isArray(cells) && tileSel?.disabled?.size) {
    // (sem a disposição, valem as posições)
    const { disabled } = tileSel.cells
      ? carryOverCells({
          oldRing: tileSel.ring,
          newRing: r.ring,
          oldCells: tileSel.cells,
          newCells: cells.map((c, i) => ({ id: i, ring: c.ring })),
          disabled: tileSel.disabled,
        })
      : tileSel
    if (disabled.size) r = planMissionFromProject({ ...project, disabledTiles: disabled }, opts)
  }
  const error = r.mosaic?.error ?? r.planError ?? null
  if (error || !r.blocks?.length) return { mode, error: error ?? 'no-plan', use: null }
  const layout = layoutBlocks({
    blocks: r.blocks,
    bases: n.bases ?? [],
    zones: zones ?? {},
    // as bases à mão, quando o projecto as traz: contam na deslocação
    manual: manualFor(
      { ...(n.blockBaseLayout ?? NO_LAYOUT), map: n.blockBase ?? {} },
      r.choiceLayout,
    ).map,
    vlosM: vlosM ?? vlosFor(null, r.drone.aircraftId),
    defaultRadiusM: zoneRadiusM,
    speed: r.speed,
  })
  return {
    mode,
    error: null,
    use: batteryUse(r.blocks, layout?.byBlock, r.usableS, r.planOk?.stats?.areaHa),
    needs:
      layout && r.mosaic?.cells
        ? divisionNeeds({
            blocks: r.blocks,
            byBlock: layout.byBlock,
            usableS: r.usableS,
            speed: r.speed,
            zoneRadiusM,
            mosaic: r.mosaic,
            sideM: r.tileSide,
            ring: r.noFly?.ring ?? r.ring,
            holes: r.noFly?.holes ?? r.holes,
            bufferPct: r.params.bufferPct,
          })
        : null,
  }
}
