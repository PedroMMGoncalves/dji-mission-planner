// O corte do plano em voos e as baterias que levam.
import * as turf from '@turf/turf'
import {
  clipFrom,
  CONTROL_MIN_M,
  CONTROL_PAD_M,
  controlCutter,
  startAwayFrom,
} from './controlLines.js'
import { shortDistM } from './distance.js'
import {
  flightBase,
  lineCalibrationsS,
  lineStops,
  measuredLinesTimeS,
  selfTransitM,
  stopCostS,
  stripRouteStats,
  turnCostS,
} from './flightTime.js'
import { MIN_USABLE_S, MIN_FLIGHT_LINES, MIN_BLOCK_HA } from '../../mission/limits/battery.js'

/**
 * E3.2: agregado do projecto quando coexistem vários planos (área, fachada,
 * órbita): soma tempo e fotos e estima as baterias somando POR PLANO
 * (missões separadas não partilham a bateria a meio), com o tempo útil
 * = bateria × (1 − reserva). A aplicação passa o tempo útil por voo do
 * equipamento (já com a reserva de aterragem) e reserva 0, que é também a
 * omissão. Devolve null sem planos válidos.
 */
export function aggregatePlans(
  statsList,
  { batteryMin, reservePct = 0 } = /** @type {{batteryMin?: number, reservePct?: number}} */ ({}),
) {
  const valid = (statsList ?? []).filter((s) => s && Number.isFinite(s.flightTimeS))
  if (valid.length === 0) return null
  const usefulS = batteryMin > 0 ? batteryMin * 60 * (1 - reservePct / 100) : null
  let flightTimeS = 0
  let photoCount = 0
  let batteries = 0
  for (const s of valid) {
    flightTimeS += s.missionTimeS ?? s.flightTimeS
    photoCount += s.photoCount ?? 0
    if (!usefulS) continue
    // Baterias por voo, com o trânsito: missões separadas não partilham uma
    // bateria a meio (§4), por isso cada bloco conta a sua, e uma rota única
    // conta o trânsito de ida e volta (M2-G6: um mosaico de 6 blocos de
    // 20,4 min mais 3 de trânsito dava 5 conjuntos para 6 voos).
    const transitS = Number.isFinite(s.transitS) ? s.transitS : 0
    if (Array.isArray(s.blocks) && s.blocks.length > 0) {
      for (const b of s.blocks) {
        const own = Number.isFinite(b.timeS) ? b.timeS : 0
        const bt = Number.isFinite(b.transitS) ? b.transitS : 0
        batteries += Math.max(1, Math.ceil((own + bt) / usefulS))
      }
    } else batteries += Math.max(1, Math.ceil((s.flightTimeS + transitS) / usefulS))
  }
  return {
    plans: valid.length,
    flightTimeS,
    photoCount,
    batteries: usefulS ? batteries : null,
  }
}

/**
 * DIVISÃO EM BLOCOS DE VOO
 * ------------------------
 * Segue o modelo dos planeadores profissionais (UgCS "Large Projects",
 * DroneDeploy multi-flight): a grelha global mantém-se alinhada e é cortada
 * em grupos de faixas contíguas, pela ordem de voo em serpentina. Cada bloco
 * fecha quando o "orçamento" é atingido:
 *
 *  - modo 'area':    orçamento = área máxima por bloco (ha); a área coberta
 *                    por cada faixa ≈ comprimento × espaçamento.
 *  - modo 'battery': orçamento = tempo útil de voo
 *                    = duração da bateria × (1 − reserva/100)
 *                    − trânsito ida+volta à base (se a base estiver marcada).
 *                    A aplicação passa o tempo útil por voo do equipamento
 *                    (já sem a reserva de aterragem) com reserva 0.
 *
 * Como os blocos partilham faixas adjacentes da MESMA grelha, a sobreposição
 * lateral fotográfica entre blocos mantém-se — não são precisas margens
 * extra para o processamento fotogramétrico.
 *
 * Devolve [{ id, lines, waypoints, timeS, transitS, areaHa, lengthM }, ...]
 */
export function splitIntoBlocks(plan, options) {
  const {
    mode,
    maxAreaHa,
    batteryMin,
    reservePct = 0,
    speed,
    spacingM,
    basePoint,
    waypointStops = 'corners',
    // prolongamento das faixas: a área de um bloco conta só o núcleo
    overshootM = 0,
    // modelo de tempo medido (measuredLinesTimeS): segundos por mudança de
    // linha, ligação incluída; null = o modelo das inversões com paragem
    lineChangeS = null,
    // tempo fixo por voo fora das linhas (descolagem, aproximação, regresso
    // e aterragem), descontado ao tempo útil de cada bloco
    overheadS = 0,
    // linhas repetidas entre voos vizinhos: cada voo (menos o primeiro)
    // recomeça pelas últimas `overlapLines` linhas do anterior, para o
    // nivelamento entre voos. Só em planos sem waypoints densificados.
    overlapLines = 0,
    // linhas de controlo voo a voo: cada voo leva, no fim, o troço de cada
    // linha de controlo que cruza as suas linhas, em vez de as linhas de
    // controlo inteiras ficarem para os últimos voos (que obrigavam a
    // voltar a todos os blocos). Só no corte por tempo.
    tiePerBlock = false,
    // bases marcadas: com o modelo de tempo medido, o trânsito de cada voo
    // (da base mais próxima, ou do centro do voo sem bases) é descontado
    // ao tempo útil (#94)
    basePoints = null,
    // raio da zona de descolagem: o preflight conta o trânsito do pior ponto
    // dela, e o corte tem de o deixar caber (#144)
    baseRadiusM = 0,
    // as mesmas bases com o raio efectivo da zona de cada uma (measuredBases),
    // as que o preflight usa; sem elas, basePoints com baseRadiusM (#199)
    baseZones = null,
    // um só voo leva o controlo cortado, e não o do plano inteiro: é uma
    // faixa de uma missão maior (stripBlocks, #141)
    clipSingle = false,
    // o voo com estas linhas cabe no alcance visual? (stripBlocks). O corte por
    // tempo passa a ser também um corte por tamanho; só com o modelo medido
    inSight = null,
    // a figura de calibração faz um voo só seu, caiba ou não com as linhas
    // (planBlocks: com o relevo, o voo dela passava do tempo útil, #264)
    figureAlone = false,
    // a ligação à linha anterior conta para caber (stripBlocks com voos fixos: à volta do
    // chão voado são compridas, e a reserva não as cobre)
    countLinks = false,
  } = options
  if (!plan || !plan.lines || plan.lines.length === 0 || mode === 'none') return null
  const repeats = !plan.perLine
  const nOverlap = repeats && overlapLines > 0 ? Math.floor(overlapLines) : 0
  // as linhas de controlo (plan.tieStartLine em diante) não se repetem
  const tieFrom = Number.isInteger(plan.tieStartLine) ? plan.tieStartLine : Infinity
  const ownTies = Boolean(tiePerBlock) && repeats && mode === 'battery' && tieFrom < Infinity
  const tieLines = ownTies ? plan.lines.slice(tieFrom) : []
  // voo de calibração: as primeiras `plan.calLines` linhas (primeiro voo);
  // não cobrem área, não se repetem e não contam para os troços de controlo
  const calSet = new Set(plan.lines.slice(0, plan.calLines > 0 ? plan.calLines : 0))
  const surveyOf = (lines) => lines.filter((s) => !calSet.has(s))

  const v = speed > 0 ? speed : 10
  const measured = Number.isFinite(lineChangeS)
  const fixedS = Number.isFinite(overheadS) && overheadS > 0 ? overheadS : 0
  const lineS = (seg) =>
    turf.distance(seg[0], seg[1], { units: 'meters' }) / v + (measured ? lineChangeS : turnCostS(v))
  const budget =
    mode === 'area'
      ? Math.max(MIN_BLOCK_HA, maxAreaHa) * 10000 // m²
      : Math.max(MIN_USABLE_S, batteryMin * 60 * (1 - reservePct / 100) - fixedS) // s úteis

  const transitFor = (firstPoint) => {
    if (mode !== 'battery' || !basePoint) return 0
    return (2 * turf.distance(basePoint, firstPoint, { units: 'meters' })) / v
  }

  // paragens nos pontos intermédios da faixa li (com 'all', ou as do troço
  // útil com 'marks')
  const lineAt = [0]
  for (const n of plan.perLine ?? []) lineAt.push(lineAt[lineAt.length - 1] + n)
  const stopsS = (li) =>
    stopCostS(lineStops(plan.perLine?.[li] ?? 2, waypointStops), v) +
    lineCalibrationsS(plan.perWaypoint, v, lineAt[li], lineAt[li + 1])

  const blocks = []
  let cur = null

  const openBlock = (firstPoint, startLine) => {
    cur = {
      lines: [],
      startLine,
      cost: 0,
      transitS: transitFor(firstPoint),
      areaM2: 0,
      lengthM: 0,
      timeS: 0,
    }
    blocks.push(cur)
  }

  let prevEnd = null
  // tempo dos troços de controlo de um voo com n linhas: cada linha de
  // controlo atravessa (n − 1) espaçamentos, mais o prolongamento
  const tiesS = (n) =>
    ownTies
      ? tieLines.length *
        ((Math.max(0, n - 1) * spacingM + 2 * Math.max(0, overshootM)) / v +
          (measured ? lineChangeS : turnCostS(v)))
      : 0
  // os troços de controlo de um voo com estas linhas, pela ordem de voo: a
  // começar pelo extremo mais próximo do fim da última linha. `max` limita
  // quantos (#100): ficam os que cruzam mais linhas, repartidos pelo voo.
  // Onde cada linha de controlo cruza cada linha calcula-se uma vez: o corte
  // experimenta o mesmo voo linha a linha (#146)
  const cutters = tieLines.map((t) => {
    const cut = controlCutter(t, overshootM)
    /** @type {Map<any, number|null>} */
    const memo = new Map()
    return {
      cut,
      at: (seg) => {
        let v = memo.get(seg)
        if (v === undefined) memo.set(seg, (v = cut?.at(seg) ?? null))
        return v
      },
    }
  })
  const controlsFor = (lines, max = Infinity) => {
    const survey = surveyOf(lines)
    let left = cutters
      .map(({ cut, at }, k) => {
        const ts = []
        for (const s of survey) {
          const t = at(s)
          if (t != null) ts.push(t)
        }
        return {
          ...(cut ? clipFrom({ ...cut, ts }, CONTROL_PAD_M, CONTROL_MIN_M) : null),
          planLine: tieFrom + k,
        }
      })
      .filter((c) => c.seg)
    if (left.length > max) {
      const top = Math.max(...left.map((c) => c.n))
      const best = left.filter((c) => c.n === top)
      const pool = best.length >= max ? best : left
      const pick = new Set(
        Array.from({ length: max }, (_, i) =>
          max === 1
            ? Math.floor((pool.length - 1) / 2)
            : Math.round((i * (pool.length - 1)) / (max - 1)),
        ),
      )
      left = pool.filter((_, i) => pick.has(i))
    }
    const out = []
    let pos = lines[lines.length - 1][1]
    const far = (p) => shortDistM(pos, p)
    while (left.length > 0) {
      let best = 0
      let bestD = Infinity
      left.forEach((c, k) => {
        const d = Math.min(far(c.seg[0]), far(c.seg[1]))
        if (d < bestD) {
          bestD = d
          best = k
        }
      })
      const [c] = left.splice(best, 1)
      const seg = startAwayFrom(
        pos,
        far(c.seg[1]) < far(c.seg[0]) ? [c.seg[1], c.seg[0]] : c.seg,
        overshootM,
      )
      out.push({ seg, planLine: c.planLine })
      pos = seg[1]
    }
    return out
  }
  // #94, #100: com o modelo de tempo medido, a decisão de fecho usa o tempo
  // do voo tal como fica (linhas e troços de controlo que as cruzam, com as
  // ligações), pelo modelo que depois o apresenta.
  const exact = measured && mode === 'battery' && repeats
  // Com o trânsito: o voo acaba no controlo, e não na última linha do
  // levantamento (#144).
  const zones = baseZones?.length
    ? baseZones
    : (basePoints ?? [])
        .filter((p) => Array.isArray(p))
        .map((point) => ({ point, radiusM: Math.max(0, baseRadiusM) }))
  const transitOf = (all) =>
    (selfTransitM(all, zones) + 2 * (flightBase(all, zones)?.radiusM ?? 0)) / v
  const flownS = (lines, max = Infinity) => {
    const all = [...lines, ...controlsFor(lines, max).map((c) => c.seg)]
    return measuredLinesTimeS(all, { speed: v, lineChangeS }) + transitOf(all)
  }
  // Quantos troços de controlo o voo com estas linhas pode levar dentro do
  // tempo útil: Infinity (todos), um número (com `reduce`: os que couberem,
  // nunca menos do que os dois cruzamentos por linha), ou null se o voo não
  // cabe.
  const minControls = 2
  // o tamanho conta com os troços de controlo todos, que passam das linhas
  const tooWide = (lines) =>
    inSight != null && !inSight([...lines, ...controlsFor(lines).map((c) => c.seg)])
  const room = (lines, transitS, reduce) => {
    if (tooWide(lines)) return null
    const cap = budget - transitS
    if (flownS(lines) <= cap) return Infinity
    if (!reduce || !ownTies) return null
    // o maior número de troços que cabe, por bissecção
    let lo = minControls
    let hi = controlsFor(lines).length - 1
    if (hi < lo || flownS(lines, lo) > cap) return null
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2)
      if (flownS(lines, mid) <= cap) lo = mid
      else hi = mid - 1
    }
    return lo
  }
  // a figura de calibração longe das linhas faz um voo só seu. As linhas nos
  // dois sentidos vão com as normais, que são as três primeiras: ou cabem
  // todas com a figura, ou ficam todas no voo a seguir. Pela bateria basta que
  // caibam com as duas primeiras, que já dão um par no mesmo voo (#264); se nem
  // sem a figura cabem, só se separa quando ela e as contrárias já passam sozinhas
  const figure = plan.calFigure ?? calSet.size
  const figureSet = new Set(plan.lines.slice(0, figure))
  const nCal = calSet.size
  const fitsTime = (from, to) => {
    const lines = plan.lines.slice(from, to)
    return room(lines, transitFor(lines[0][0]), true) != null
  }
  const pairsLost = () =>
    !fitsTime(0, nCal + 2) && (fitsTime(figure, nCal + 2) || !fitsTime(0, nCal))
  const alone =
    exact &&
    figure > 0 &&
    (figureAlone || (figure < nCal && (tooWide(plan.lines.slice(0, nCal + 3)) || pairsLost())))
  plan.lines.forEach((seg, li) => {
    if (ownTies && li >= tieFrom) return
    const lenM = turf.distance(seg[0], seg[1], { units: 'meters' })
    // a área coberta pela faixa é a do núcleo, sem o prolongamento (M2-G15:
    // com 30 m de prolongamento os blocos saíam 12 % abaixo do pedido)
    const coreM = calSet.has(seg) ? 0 : Math.max(0, lenM - 2 * Math.max(0, overshootM))
    const connM = prevEnd ? turf.distance(prevEnd, seg[0], { units: 'meters' }) : 0
    // Cost used by the fits-check below. The connection from the previous
    // line is deliberately excluded: if the line is evicted it opens a new
    // block where that connection is never flown, and if it stays the single
    // extra hop (~spacing/v) is covered by the battery reserve. cur.cost does
    // accumulate flown connections, so the budget overshoot is bounded by one
    // connection per block.
    const lineCost =
      mode === 'area'
        ? coreM * spacingM
        : measured
          ? lenM / v + lineChangeS
          : lenM / v + turnCostS(v) + stopsS(li)

    if (!cur) openBlock(seg[0], li)
    let controls = Infinity
    let fits
    if (mode === 'area') fits = cur.cost + lineCost <= budget
    else if (exact) {
      const cand = [...cur.lines, seg]
      const k = room(cand, cur.transitS, surveyOf(cand).length <= MIN_FLIGHT_LINES)
      fits = k != null
      if (fits) controls = k
    } else {
      const linkS = countLinks && cur.lines.length > 0 ? connM / v : 0
      const tieS = tiesS(surveyOf(cur.lines).length + 1)
      fits = cur.cost + linkS + lineCost + tieS + cur.transitS <= budget
    }

    // (o voo de calibração nunca se parte: os seus lados ficam todos no
    // primeiro voo, mesmo que o encham)
    if ((!fits && cur.lines.length > 0 && !calSet.has(seg)) || (alone && li === figure)) {
      const prev = cur
      cur = null
      openBlock(seg[0], li)
      // sobreposição: o voo novo recomeça pelas últimas linhas do anterior
      // (nunca o voo inteiro, e nunca entre faixas e linhas de controlo)
      if (nOverlap > 0 && li < tieFrom) {
        const prevSurvey = surveyOf(prev.lines)
        // (salvo o primeiro voo que a calibração ou as linhas nos dois
        // sentidos deixaram com uma só linha: sem controlo, repete-se, #147)
        const lone = prevSurvey.length === 1 && prev.lines.length > 1
        const k = lone ? 1 : Math.min(nOverlap, prevSurvey.length - 1)
        let take = k > 0 ? prevSurvey.slice(-k) : []
        // #100: as linhas repetidas só entram se couberem com a linha nova
        // (se nem a linha nova cabe sozinha, o voo já passa do tempo útil e
        // vai só com ela, para passar o menos possível, #199)
        if (exact)
          while (take.length > 0 && room([...take, seg], transitFor(take[0][0]), true) == null)
            take = take.slice(1)
        for (const s of take) {
          cur.lines.push(s)
          if (mode !== 'area') cur.cost += lineS(s)
          cur.lengthM += turf.distance(s[0], s[1], { units: 'meters' })
        }
        if (take.length > 0) cur.transitS = transitFor(take[0][0])
      }
      if (exact) controls = room([...cur.lines, seg], cur.transitS, true) ?? minControls
    }
    // (uma faixa isolada que exceda o orçamento entra sozinha no bloco)
    cur.lines.push(seg)
    cur.maxControls = controls
    cur.cost +=
      mode === 'area'
        ? coreM * spacingM
        : measured
          ? lenM / v + lineChangeS
          : lenM / v + turnCostS(v) + stopsS(li) + (cur.lines.length > 1 ? connM / v : 0)
    cur.areaM2 += coreM * spacingM
    cur.lengthM += lenM
    prevEnd = seg[1]
  })

  // #100: o último voo não fica com uma só linha, que não teria troços de
  // controlo. Recebe a última linha do voo anterior, se este tiver três ou
  // mais; senão repete-a.
  if (exact && ownTies && blocks.length > 1) {
    const last = blocks[blocks.length - 1]
    const prev = blocks[blocks.length - 2]
    const prevSurvey = surveyOf(prev.lines)
    if (last.lines.length === 1 && surveyOf(last.lines).length === 1 && prevSurvey.length >= 2) {
      const s = prevSurvey[prevSurvey.length - 1]
      const k = room([s, ...last.lines], transitFor(s[0]), true)
      if (k != null) {
        const lenM = turf.distance(s[0], s[1], { units: 'meters' })
        if (prevSurvey.length >= 3 && prev.lines[prev.lines.length - 1] === s) {
          const coreM = Math.max(0, lenM - 2 * Math.max(0, overshootM))
          prev.lines.pop()
          prev.lengthM -= lenM
          prev.areaM2 -= coreM * spacingM
          prev.maxControls = room(prev.lines, prev.transitS, true) ?? minControls
          last.areaM2 += coreM * spacingM
        }
        last.lines.unshift(s)
        last.lengthM += lenM
        last.transitS = transitFor(s[0])
        last.maxControls = k
      }
    }
  }

  // B: offsets dos waypoints por linha (2 por linha sem densificação)
  const perLineAll = plan.perLine ?? plan.lines.map(() => 2)
  const offsets = [0]
  perLineAll.forEach((n) => offsets.push(offsets[offsets.length - 1] + n))
  // linhas de controlo voo a voo: os troços que cruzam as linhas do voo,
  // a começar pelo extremo mais próximo do fim da última linha
  // O controlo inteiro pode não caber na bateria onde o cortado, com que o
  // voo se dimensionou, cabia: nesse caso fica o cortado (#152), e a
  // exportação escreve o voo em vez do plano (`clipped`)
  const wholeS =
    exact && ownTies && blocks.length === 1
      ? measuredLinesTimeS(plan.lines, { speed: v, lineChangeS }) + transitOf(plan.lines)
      : 0
  const clipped =
    blocks.length === 1 &&
    !clipSingle &&
    (wholeS > budget || (ownTies && !!inSight && !inSight(plan.lines)))
  if (ownTies && blocks.length === 1 && !clipSingle && !clipped) {
    // #103: um só voo é o plano tal como está, e é o plano que a exportação
    // escreve: as linhas de controlo inteiras, pela ordem do plano
    const b = blocks[0]
    b.lines = [...plan.lines]
    b.controlFrom = tieFrom
    b.controlPlanLines = tieLines.map((_, k) => tieFrom + k)
    b.lengthM = b.lines.reduce((m, s) => m + turf.distance(s[0], s[1], { units: 'meters' }), 0)
  } else if (ownTies) {
    for (const b of blocks) {
      const controls = controlsFor(b.lines, b.maxControls ?? Infinity)
      b.controlFrom = b.lines.length
      b.controlPlanLines = controls.map((c) => c.planLine)
      for (const c of controls) {
        b.lines.push(c.seg)
        b.lengthM += turf.distance(c.seg[0], c.seg[1], { units: 'meters' })
      }
    }
  }
  return blocks.map((b, i) => {
    let waypoints = []
    let extra = {}
    if (plan.perLine) {
      // fatiar os waypoints densificados e os marcadores de foto do plano
      const from = offsets[b.startLine]
      const to = offsets[b.startLine + b.lines.length]
      waypoints = plan.waypoints.slice(from, to)
      const perWaypoint = []
      for (let k = from; k < to; k++) {
        if (plan.perWaypoint?.[k]) perWaypoint[k - from] = plan.perWaypoint[k]
      }
      extra = {
        perLine: plan.perLine.slice(b.startLine, b.startLine + b.lines.length),
        perWaypoint,
      }
    } else {
      b.lines.forEach((seg) => waypoints.push(seg[0], seg[1]))
    }
    // só com a figura, sem linhas (nem as de sentido contrário): o cartão e o nome do
    // ficheiro dizem-no (#231). Descola do centro dela (#229), ou da base mais
    // próxima se `fromBase` (#268)
    const calibrationOnly = figure > 0 && b.lines.every((s) => figureSet.has(s))
    const { flightTimeS } = stripRouteStats(waypoints, {
      speed: v,
      lineCount: b.lines.length,
      perLine: extra.perLine ?? null,
      waypointStops,
      lineChangeS,
      lines: b.lines,
      perWaypoint: extra.perWaypoint ?? null,
    })
    return {
      id: i + 1,
      lines: b.lines,
      waypoints,
      areaHa: b.areaM2 / 10000,
      lengthM: b.lengthM,
      transitS: b.transitS,
      timeS: flightTimeS + b.transitS,
      // #94: o trânsito estimado na divisão e o tempo fixo de descolagem e
      // aterragem, para quem soma o que o voo gasta fora da rota
      ...(exact
        ? {
            selfTransitS: selfTransitM(b.lines, calibrationOnly && !plan.fromBase ? [] : zones) / v,
          }
        : {}),
      // (também a calibração do IMU da L3, sem o modelo medido, #152)
      ...(exact || fixedS > 0 ? { overheadS: fixedS } : {}),
      ...extra,
      ...(ownTies
        ? { ownLines: true, controlFrom: b.controlFrom, controlPlanLines: b.controlPlanLines }
        : {}),
      ...(clipped ? { clipped: true } : {}),
      // o voo que leva a manobra de calibração voa-se primeiro (#105)
      ...(i === 0 && b.lines.some((s) => calSet.has(s)) ? { calibration: true } : {}),
      ...(calibrationOnly ? { calibrationOnly: true } : {}),
    }
  })
}
