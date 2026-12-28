import * as turf from '@turf/turf'
import {
  computeFootprint,
  lineSpacing,
  normalizeWaypointStops,
  routeLengthM,
  stripRouteStats,
  photosInRanges,
  triggerMaxLinkM,
  triggerRangesForLines,
} from './geo.js'
import { M_PER_DEG_LAT, metersPerDegLon } from './units.js'
import {
  CORRIDOR_LIMITS,
  MAX_PASSES,
  MAX_OFFSET_ALLOC,
  CORRIDOR_MAX_SAMPLES,
  MIN_RUN_M,
  ARC_STEP_RAD,
  CORRIDOR_MIN_SPACING_M,
  CORRIDOR_BAND_M,
  CORRIDOR_BAND_FRAC,
  CORRIDOR_STEP_M,
} from '../mission/limits/modes.js'
import { MIN_WAYPOINT_DIST_M } from '../mission/limits/terrain.js'
import { FILE_EPS_M, chordSteps } from './geo/photoSteps.js'
import { stepsFor } from './geo/separate.js'

export { MAX_PASSES } from '../mission/limits/modes.js'

/**
 * MAPEAMENTO DE CORREDOR — cobertura de infraestruturas lineares (estradas,
 * condutas, linhas de água, linhas eléctricas) a partir de um eixo desenhado,
 * em vez de um polígono.
 *
 * O problema é simples de enunciar e tem uma armadilha. Dado um eixo e uma
 * meia-largura B, há que voar passagens paralelas ao eixo, afastadas do
 * espaçamento que a sobreposição lateral exige, até cobrir B de cada lado.
 * A armadilha está no desvio paralelo de uma polilinha: onde a curvatura é
 * apertada, isto é, onde |desvio| excede o raio de curvatura local, a linha
 * desviada dobra-se sobre si própria e o drone voaria um laço.
 *
 * Este módulo resolve-a por um critério geométrico em vez de por remoção de
 * auto-intersecções: um ponto do desvio só é válido se distar do eixo
 * exactamente |desvio|. Dentro de uma dobra, a distância ao eixo é menor,
 * logo os pontos da dobra são descartados por construção. A passagem parte-se
 * então em troços contíguos — o mesmo que acontece a uma faixa numa área
 * côncava — em vez de ganhar um laço.
 *
 * A segunda decisão importante é a amostragem. As posições de fotografia são
 * calculadas por comprimento de arco DE CADA PASSAGEM, não do eixo: numa
 * curva, a passagem interior é mais curta do que a exterior, e projectar as
 * posições do eixo para fora daria sobreposição frontal a mais no interior e
 * a menos no exterior — precisamente na berma onde é necessária.
 *
 * Convenções iguais às de geo.js: [lon, lat] em WGS84, distâncias em metros.
 * O cálculo corre num referencial planar local em metros, centrado no eixo.
 */

/** @typedef {[number, number]} Pt2 */
/** Polilinha amostrada; `truncated` marca o corte pela trava de amostragem. @typedef {Pt2[] & { truncated?: boolean }} MarkedPolyline */
/** Troços de uma passagem; `truncated` sobe de resamplePolyline. @typedef {Pt2[][] & { truncated?: boolean }} MarkedRuns */

export const DEFAULT_CORRIDOR_CONFIG = {
  centreline: null, // polilinha [[lon, lat], ...] = eixo do corredor
  bufferM: 60, // meia-largura coberta de cada lado do eixo
  speedMS: 8,
  photoMode: 'distance', // 'distance' | 'waypoint'
  simplifyM: 1, // tolerância de simplificação das passagens (modo distância)
  waypointStops: 'corners', // 'corners' | 'all': paragem só nas pontas dos troços, ou em todos
  // altura e sobreposições próprias (true), ou as do separador Área (false)
  ownParams: false,
  altitude: 100,
  frontOverlap: 80,
  sideOverlap: 70,
  // divisão em voos: 'none' (um só voo) | 'battery' (troços que cabem na bateria)
  split: 'none',
}

/** Normaliza uma configuração guardada num projecto (campos em falta, lixo). */
export function normalizeCorridorConfig(stored) {
  const d = DEFAULT_CORRIDOR_CONFIG
  const s = stored ?? {}
  const num = (v, fallback, [lo, hi]) => {
    const n = Number(v)
    if (!Number.isFinite(n)) return fallback
    return Math.min(hi, Math.max(lo, n))
  }
  // Vértices repetidos saem aqui, na fronteira de leitura, com a mesma
  // tolerância do desenho (App.jsx, handleFinishCorridor): ~0,1 m em graus.
  const line = Array.isArray(s.centreline)
    ? dedupePolyline(
        s.centreline.filter(
          (p) =>
            Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]),
        ),
        1e-6,
      )
    : null
  return {
    centreline: line && line.length >= 2 ? line : null,
    bufferM: num(s.bufferM, d.bufferM, CORRIDOR_LIMITS.bufferM),
    speedMS: num(s.speedMS, d.speedMS, CORRIDOR_LIMITS.speedMS),
    photoMode: s.photoMode === 'waypoint' ? 'waypoint' : 'distance',
    simplifyM: num(s.simplifyM, d.simplifyM, CORRIDOR_LIMITS.simplifyM),
    waypointStops: normalizeWaypointStops(s.waypointStops),
    ownParams: s.ownParams === true,
    altitude: num(s.altitude, d.altitude, CORRIDOR_LIMITS.altitude),
    frontOverlap: num(s.frontOverlap, d.frontOverlap, CORRIDOR_LIMITS.frontOverlap),
    sideOverlap: num(s.sideOverlap, d.sideOverlap, CORRIDOR_LIMITS.sideOverlap),
    split: s.split === 'battery' ? 'battery' : 'none',
  }
}

/* ------------------------------------------------------------------ *
 * Geometria pura, no referencial em metros                            *
 * ------------------------------------------------------------------ */

/**
 * Desvios transversais com sinal (metros) das passagens que cobrem um
 * corredor com `halfWidthM` de cada lado do eixo.
 *
 * Simétricos e centrados em 0. Uma passagem central só basta quando a pegada
 * transversal já cobre a largura toda; caso contrário acrescentam-se
 * passagens ao ritmo de uma de cada vez, à medida que o corredor alarga, para
 * o número não saltar. As passagens exteriores transbordam um pouco a berma,
 * o que mantém a sobreposição pedida até ao limite do corredor.
 */
export function passOffsets(halfWidthM, spacingM, footprintAcrossM) {
  const half = Math.max(Number(halfWidthM) || 0, 0)
  const spacing = Math.max(Number(spacingM) || 0, CORRIDOR_MIN_SPACING_M)
  const across = Math.max(Number(footprintAcrossM) || 0, 0)
  const total = 2 * half
  if (total <= across + 1e-9 || total <= 1e-9) return [0]
  const nPasses = Math.ceil((total - across) / spacing) + 1
  // A contagem e devolvida ANTES de se construir o array. Quem chama recusa o
  // plano acima de MAX_PASSES, mas essa recusa vinha depois de `Array.from`
  // ja ter tentado alocar: uma meia-largura absurda escrita no campo do painel
  // (e o onChange dispara a cada tecla, portanto passa-se por todos os
  // prefixos do numero) alocava centenas de milhoes de elementos ou lancava
  // RangeError a partir do render, sem apanha-erros — ecra em branco e perda
  // do trabalho posterior a ultima gravacao automatica.
  if (!Number.isFinite(nPasses) || nPasses > MAX_OFFSET_ALLOC) return { count: nPasses }
  const centre = (nPasses - 1) / 2
  return Array.from({ length: nPasses }, (_, i) => (i - centre) * spacing)
}

/** Comprimento de uma polilinha no plano. */
export function polylineLength(pts) {
  let total = 0
  for (let i = 1; i < pts.length; i++)
    total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
  return total
}

/**
 * Remove vértices consecutivos repetidos (a menos de `eps`).
 *
 * Um vértice repetido rende um segmento de comprimento nulo, cuja normal é
 * indeterminada: segmentNormals devolve [-0, 0] e Math.atan2(0, -0) é π, não
 * 0. A junta redonda via aí uma deflexão de 90° num eixo perfeitamente recto
 * e emitia um arco em cima do próprio eixo, que o critério de validade
 * cortava — cinco passagens rendiam nove troços e o painel acusava quatro
 * passagens partidas sem uma curva à vista. O desenho já filtrava cliques
 * repetidos, mas um projecto guardado entra por normalizeCorridorConfig, que
 * só filtrava coordenadas não finitas.
 */
export function dedupePolyline(pts, eps = 1e-9) {
  if (!Array.isArray(pts) || pts.length === 0) return []
  const out = [pts[0]]
  for (let i = 1; i < pts.length; i++) {
    const q = out[out.length - 1]
    if (Math.hypot(pts[i][0] - q[0], pts[i][1] - q[1]) > eps) out.push(pts[i])
  }
  return out
}

/**
 * Reamostra uma polilinha a passos ≤ `spacing` MANTENDO todos os vértices
 * originais, para o percurso passar exactamente por cada dobra do eixo e não
 * cortar curvas.
 * @returns {MarkedPolyline}
 */
export function resamplePolyline(pts, spacing) {
  if (!Array.isArray(pts) || pts.length === 0) return []
  const step = Math.max(Number(spacing) || 0, 0.25)
  const clean = dedupePolyline(pts)
  if (clean.length === 1) return clean
  /** @type {MarkedPolyline} */
  const out = [clean[0]]
  for (let i = 1; i < clean.length; i++) {
    const a = clean[i - 1]
    const b = clean[i]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const n = Math.max(1, Math.ceil(len / step))
    for (let k = 1; k <= n; k++) {
      const t = k / n
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
      // Verificado por ponto, não por vértice: uma polilinha de dois pontos
      // percorre um único segmento, pelo que uma verificação por vértice só
      // corria depois de o segmento inteiro estar em memória e nunca travava
      // nada. Ao parar aqui garante-se o último ponto e o fim do troço.
      if (out.length >= CORRIDOR_MAX_SAMPLES) {
        // NÃO se cose o ponto de corte ao último vértice. Fazê-lo produzia um
        // segmento recto de quilómetros que o critério de validade nunca
        // apanhava — ele avalia PONTOS, e os dois extremos do salto estão à
        // distância certa do eixo, pelo que o troço inteiro era aceite e
        // chegava ao KMZ como perna de voo. Numa conduta em L de 26 km saíam
        // vinte passagens de três pontos, com um salto de 21 km que se
        // afastava 624 m de um corredor de 60 m — sem erro e sem aviso.
        // Marca-se como truncada e quem chama recusa o plano.
        out.truncated = true
        return out
      }
    }
  }
  return out
}

/** Distância de um ponto ao segmento [a, b], no plano. */
function pointSegmentDistance(p, a, b) {
  const vx = b[0] - a[0]
  const vy = b[1] - a[1]
  const wx = p[0] - a[0]
  const wy = p[1] - a[1]
  const len2 = vx * vx + vy * vy
  const t = len2 > 0 ? Math.max(0, Math.min(1, (wx * vx + wy * vy) / len2)) : 0
  return Math.hypot(wx - t * vx, wy - t * vy)
}

/** Distância de um ponto a uma polilinha (mínimo sobre os segmentos). */
export function pointPolylineDistance(p, line) {
  let best = Infinity
  for (let i = 1; i < line.length; i++) {
    const d = pointSegmentDistance(p, line[i - 1], line[i])
    if (d < best) best = d
  }
  return best
}

/** Normais unitárias à esquerda, uma por segmento da polilinha. */
function segmentNormals(pts) {
  const out = []
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0]
    const dy = pts[i][1] - pts[i - 1][1]
    const len = Math.hypot(dx, dy) || 1
    out.push([-dy / len, dx / len])
  }
  return out
}

/**
 * Desvio paralelo de uma polilinha, com juntas redondas do lado convexo.
 *
 * Nos vértices interiores o lado convexo recebe um arco de raio |offset|
 * centrado no vértice, que fica a |offset| exactos da polilinha em qualquer
 * deflexão; o lado côncavo mantém o ponto de intersecção das duas rectas
 * desviadas (esquadria), que é o único ponto a distar |offset| dos DOIS
 * segmentos — uma normal média simples ficaria a |offset|·cos(φ) e encolheria
 * a cobertura justamente na curva. Numa inversão quase completa a esquadria
 * dispara para o infinito e cai-se em bisel. O nome ficou da construção
 * original, só em esquadria; está nos testes e no histórico.
 */
export function offsetPolylineMiter(rawAxis, offset) {
  // Sem vértices repetidos: ver dedupePolyline — um segmento nulo tem normal
  // indeterminada e fazia a junta redonda disparar num eixo recto.
  const axis = dedupePolyline(rawAxis)
  const n = axis.length
  if (n < 2) return []
  const sn = segmentNormals(axis)
  const at = (v, nrm) => [v[0] + nrm[0] * offset, v[1] + nrm[1] * offset]
  const out = [at(axis[0], sn[0])]
  for (let i = 1; i < n - 1; i++) {
    const a = sn[i - 1]
    const b = sn[i]
    // Junta REDONDA, e não em esquadria. O vértice em esquadria dista |offset|
    // das duas RECTAS de suporte mas |offset|/cos(θ/2) da POLILINHA: numa
    // deflexão de 120° com desvio de 85 m ficava a 170 m — fora de um corredor
    // de 150 m de meia-largura. Baixar o miterLimit só trocava a explosão por
    // uma falésia: 120° dava 170 m e 121° dava 85 m, um grau no traçado a
    // mudar a passagem em 85 metros. O arco fica a |offset| EXACTOS do vértice
    // em qualquer deflexão, e do lado côncavo mergulha para dentro — que é
    // precisamente o que o critério de validade deve cortar. Um bisel
    // resolveria o transbordo mas abriria um vazio de cobertura na parte de
    // fora da curva, que é o que a junta lá está para tapar.
    const angA = Math.atan2(a[1], a[0])
    const angB = Math.atan2(b[1], b[0])
    let delta = angB - angA
    while (delta > Math.PI) delta -= 2 * Math.PI
    while (delta < -Math.PI) delta += 2 * Math.PI

    // O arco só serve o lado CONVEXO da curva, que é onde a junta tem de tapar
    // um vazio. Do lado côncavo os dois desvios sobrepõem-se e o arco
    // mergulharia para dentro do corredor: cada ponto do arco caía abaixo do
    // piso do critério de validade e partia a passagem, o que transformava uma
    // curva suave em nove troços onde deviam ser cinco. Aí mantém-se o ponto
    // de intersecção (esquadria), que é a construção correcta para o interior
    // — e as dobras a sério continuam a ser cortadas pelo critério.
    const denom = 1 + (a[0] * b[0] + a[1] * b[1])
    const convexo = delta * offset < 0
    if (convexo) {
      const passos = Math.max(1, Math.ceil(Math.abs(delta) / ARC_STEP_RAD))
      for (let k = 0; k <= passos; k++) {
        const ang = angA + (delta * k) / passos
        out.push([axis[i][0] + Math.cos(ang) * offset, axis[i][1] + Math.sin(ang) * offset])
      }
    } else if (denom > 1e-9) {
      out.push([
        axis[i][0] + ((a[0] + b[0]) / denom) * offset,
        axis[i][1] + ((a[1] + b[1]) / denom) * offset,
      ])
    } else {
      out.push(at(axis[i], a), at(axis[i], b))
    }
  }
  out.push(at(axis[n - 1], sn[n - 2]))
  return out
}

/**
 * Troços válidos da passagem desviada em `offset` metros.
 *
 * Constrói-se o desvio em esquadria, amostra-se densamente e mantém-se apenas
 * o que dista do eixo o próprio |offset|. Onde a curvatura é mais apertada do
 * que o desvio, a linha desviada dobra-se e os pontos da dobra ficam mais
 * perto do eixo do que |offset| — são descartados, e a passagem parte-se em
 * troços contíguos em vez de ganhar um laço que o drone voaria.
 * @returns {MarkedRuns}
 */
export function offsetRuns(axis, offset, sampleStep) {
  if (Math.abs(offset) < 1e-9) return [axis.slice()]
  const raw = offsetPolylineMiter(axis, offset)
  if (raw.length < 2) return []
  const dense = resamplePolyline(raw, sampleStep)
  // A marca de corte tem de subir daqui. A guarda de generateCorridorPlan
  // testava-a só no EIXO, e a trava dispara no DESVIO: a passagem exterior de
  // uma curva é mais comprida do que o eixo, e a junta redonda acrescenta
  // arco em cada vértice convexo. Num rio com meandros de 14,5 km o eixo
  // cabia na amostragem e 17 dos 20 desvios batiam em CORRIDOR_MAX_SAMPLES aqui
  // dentro — as passagens acabavam quilómetros antes do fim, com splitPasses
  // 0, droppedPasses 0 e a largura pedida anunciada por inteiro. Devolve-se
  // vazio e marcado: quem lê a marca recusa o plano; quem não a lê vê pelo
  // menos uma passagem PERDIDA, que é um aviso vermelho e não silêncio.
  if (dense.truncated) {
    /** @type {MarkedRuns} */
    const none = []
    none.truncated = true
    return none
  }
  // Intervalo, e não meio-intervalo. Com a junta redonda um ponto legítimo
  // está a |offset| EXACTOS do eixo, pelo que o tecto deixa de partir curvas
  // boas — o que acontecia com a junta em esquadria, onde a distância excedia
  // |offset| junto a qualquer canto por geometria correcta. Aqui é rede de
  // segurança barata: apanha qualquer transbordo futuro, venha de onde vier.
  const tol = Math.max(CORRIDOR_BAND_M, Math.abs(offset) * CORRIDOR_BAND_FRAC)
  const limit = Math.abs(offset) - tol
  const limitFar = Math.abs(offset) + tol
  const runs = []
  let current = []
  for (const q of dense) {
    // Defesa em profundidade: dois pontos densos consecutivos nunca podem
    // distar muito mais do que o passo de amostragem. Se distarem, aconteceu
    // um salto — e o critério de distância ao eixo não o apanha, porque avalia
    // pontos e não o interior do segmento que os une. Parte-se o troço aí,
    // seja qual for a origem do salto.
    const saltou =
      current.length > 0 &&
      Math.hypot(q[0] - current[current.length - 1][0], q[1] - current[current.length - 1][1]) >
        sampleStep * 2 + 1e-6
    if (saltou) {
      runs.push(current)
      current = []
    }
    const dEixo = pointPolylineDistance(q, axis)
    if (dEixo >= limit && dEixo <= limitFar) {
      current.push(q)
    } else if (current.length > 0) {
      runs.push(current)
      current = []
    }
  }
  if (current.length > 0) runs.push(current)
  return runs.filter((r) => r.length >= 2 && polylineLength(r) >= MIN_RUN_M)
}

/** Prolonga os dois extremos de uma polilinha (metros) `dM` ao longo do troço de cada ponta. */
export function extendRunEnds(run, dM) {
  if (!Array.isArray(run) || run.length < 2 || !(dM > 0)) return run
  const out = run.map((p) => [p[0], p[1]])
  const ext = (a, b) => {
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const len = Math.hypot(dx, dy)
    return len > 0 ? [b[0] + (dx / len) * dM, b[1] + (dy / len) * dM] : null
  }
  const first = ext(out[1], out[0])
  const last = ext(out[out.length - 2], out[out.length - 1])
  if (first) out[0] = first
  if (last) out[out.length - 1] = last
  return out
}

/** Simplificação Douglas-Peucker no plano, preservando os extremos. */
export function simplifyPolyline(pts, toleranceM) {
  const tol = Number(toleranceM) || 0
  if (tol <= 0 || pts.length <= 2) return pts.slice()
  const keep = new Array(pts.length).fill(false)
  keep[0] = true
  keep[pts.length - 1] = true
  const stack = [[0, pts.length - 1]]
  while (stack.length > 0) {
    const [lo, hi] = stack.pop()
    let worst = 0
    let idx = -1
    for (let i = lo + 1; i < hi; i++) {
      const d = pointSegmentDistance(pts[i], pts[lo], pts[hi])
      if (d > worst) {
        worst = d
        idx = i
      }
    }
    if (idx > 0 && worst > tol) {
      keep[idx] = true
      stack.push([lo, idx], [idx, hi])
    }
  }
  return pts.filter((_, i) => keep[i])
}

/**
 * Uma passagem sem vértices a menos de MIN_WAYPOINT_DIST_M do anterior ou do fim, que a
 * aeronave saltava: os de um arco apertado, ou duas fotografias de um lado e do outro
 * de um canto. As pontas ficam.
 * @param {number[][]} pts em metros
 */
export function apartVertices(pts) {
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < MIN_WAYPOINT_DIST_M
  const end = pts[pts.length - 1]
  const out = [pts[0]]
  for (const p of pts.slice(1, -1)) if (!near(out[out.length - 1], p) && !near(p, end)) out.push(p)
  out.push(end)
  return out
}

/** Reamostra por comprimento de arco a passos iguais ≤ `interval`. */
export function sampleByArcLength(pts, interval) {
  const step = Number(interval)
  if (!(step > 0) || pts.length < 2) return pts.slice()
  const total = polylineLength(pts)
  const n = stepsFor(total, step)
  const target = total / n
  const out = [pts[0]]
  let carried = 0
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    let segLen = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (segLen <= 0) continue
    let t0 = 0
    while (carried + (1 - t0) * segLen >= target - 1e-9 && out.length <= n) {
      const need = (target - carried) / segLen
      const t = t0 + need
      if (t > 1 + 1e-9) break
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
      t0 = t
      carried = 0
    }
    carried += (1 - t0) * segLen
  }
  // O último ponto tem de ser o fim exacto da passagem.
  const last = pts[pts.length - 1]
  const tail = out[out.length - 1]
  if (Math.hypot(last[0] - tail[0], last[1] - tail[1]) > 1e-6) out.push(last)
  else out[out.length - 1] = last
  return out
}

/** As fotografias de uma passagem: a passos iguais ao longo dela ou, se a câmara não
 * acompanhar o mais curto, à mesma distância umas das outras (chordSteps). */
function photoPoints(run, interval, minStepM) {
  const even = sampleByArcLength(run, interval)
  if (!(minStepM > 0)) return even
  const least = Math.min(interval, Math.max(minStepM + FILE_EPS_M, MIN_WAYPOINT_DIST_M))
  const short = even.some(
    (p, i) => i > 0 && Math.hypot(p[0] - even[i - 1][0], p[1] - even[i - 1][1]) < least - 1e-6,
  )
  return short ? chordSteps(dedupePolyline(run), { stepM: interval, minStepM: least }) : even
}

/**
 * Anel do corredor (eixo dilatado de `bufferM`) para desenho no mapa. É
 * ilustrativo — mostra a faixa pedida, não a efectivamente coberta, que numa
 * curva apertada pode ser menor. Devolve null quando a dilatação falha.
 */
export function corridorBufferRing(centreline, bufferM) {
  if (!Array.isArray(centreline) || centreline.length < 2) return null
  if (!(bufferM > 0)) return null
  try {
    const poly = turf.buffer(turf.lineString(centreline), bufferM, { units: 'meters' })
    const ring = poly?.geometry?.coordinates?.[0]
    return Array.isArray(ring) && ring.length >= 4 ? ring : null
  } catch {
    return null
  }
}

/* ------------------------------------------------------------------ *
 * Gerador do plano                                                     *
 * ------------------------------------------------------------------ */

/**
 * Gera o plano de voo de um corredor.
 *
 * `centreline` é a polilinha do eixo em [lon, lat]. Devolve
 * { lines, waypoints, perWaypoint?, perLine?, stats } com a mesma forma que
 * generateFlightLines, para o resto da aplicação (pré-visualização, blocos,
 * exportação) o consumir sem casos especiais; ou { error } quando os
 * parâmetros não permitem um plano.
 * @returns {{error?: string, lines?: any[], waypoints?: any[], perWaypoint?: any[],
 *   perLine?: number[], stats?: any}}
 */
export function generateCorridorPlan(centreline, options) {
  const {
    sensor,
    altitude,
    bufferM,
    sideOverlapPct = 70,
    photoIntervalM = 0,
    // o passo entre fotos que a câmara dá (photoPace), quando não é o pedido
    photoStepM = photoIntervalM,
    // foto por waypoint: o menor passo que a câmara acompanha sem parar
    minPhotoStepM = 0,
    speed = 8,
    photoMode = 'distance',
    simplifyM = 1,
    // 'corners' | 'all': paragem só nas pontas dos troços, ou em todos
    waypointStops = 'corners',
  } = options ?? {}

  if (!Array.isArray(centreline) || centreline.length < 2) return null
  if (!(altitude > 0)) return { error: 'invalid-altitude' }
  if (!(bufferM > 0)) return { error: 'invalid-buffer' }
  if (!sensor) return { error: 'sensor-required' }

  const footprint = computeFootprint(sensor, altitude)
  const across = footprint.across
  if (!(across > 0)) return { error: 'invalid-footprint' }
  const spacing = lineSpacing(across, sideOverlapPct)
  if (!(spacing > CORRIDOR_MIN_SPACING_M)) return { error: 'overlap-too-high' }

  // Referencial planar local em metros, centrado no eixo.
  const lat0 = centreline.reduce((s, p) => s + p[1], 0) / centreline.length
  const lon0 = centreline[0][0]
  const mLon = metersPerDegLon(lat0)
  if (!(mLon > 0)) return { error: 'invalid-latitude' }
  const toM = ([lon, lat]) => [(lon - lon0) * mLon, (lat - lat0) * M_PER_DEG_LAT]
  const toLL = ([x, y]) => [lon0 + x / mLon, lat0 + y / M_PER_DEG_LAT]

  const axis = dedupePolyline(centreline.map(toM))
  const corridorLengthM = polylineLength(axis)
  if (axis.length < 2 || !(corridorLengthM > 0)) return { error: 'degenerate-centreline' }

  const offsets = passOffsets(bufferM, spacing, across)
  // passOffsets devolve { count } em vez do array quando a contagem passa o
  // limite, para nao se alocar o que vai ser recusado a seguir
  if (!Array.isArray(offsets)) return { error: 'too-many-passes' }
  if (offsets.length > MAX_PASSES) return { error: 'too-many-passes' }

  // Passo de amostragem do eixo: fino o bastante para as normais seguirem a
  // curvatura e para o critério de validade apanhar as dobras, sem explodir
  // em pontos num corredor longo.
  const sampleStep = Math.max(
    CORRIDOR_STEP_M[0],
    Math.min(spacing / 4, corridorLengthM / 4, CORRIDOR_STEP_M[1]),
  )

  const perWaypointPhotos = photoMode === 'waypoint' && photoIntervalM > 0

  // Passagens: cada desvio pode partir-se em vários troços onde a curvatura
  // impede a cobertura. Alterna-se o sentido (boustrophedon) para o percurso
  // entre passagens ser curto.
  //
  // Contam-se DUAS coisas diferentes, que antes se anulavam uma a outra:
  //  - partidas: um desvio que rende mais do que um troço (a curvatura obriga
  //    a interromper a passagem, mas o corredor continua a ser voado);
  //  - PERDIDAS: um desvio que não rende troço nenhum. Aí a faixa inteira fica
  //    por voar, e é o caso que o operador tem mesmo de saber.
  // O painel derivava o aviso de `runCount - passCount`: uma passagem partida
  // somava +1, uma perdida subtraía −1, e as duas juntas davam zero — aviso
  // nenhum com cobertura em falta. Numa semicircunferência de raio 60 m com
  // meia-largura de 120 m, duas passagens do lado côncavo desapareciam e o
  // painel anunciava a largura pedida, sem uma palavra.
  // Um eixo tão longo que a amostragem não o cobre: recusa-se o plano em vez
  // de o entregar com um salto lá dentro. O limiar prático é
  // CORRIDOR_MAX_SAMPLES x sampleStep — ~21 km a 30 m de altitude com 90% de
  // sobreposição lateral, que é o regime de uma linha eléctrica ou conduta.
  // Isto é só o ATALHO barato: se nem o eixo cabe, nenhuma passagem cabe. A
  // guarda a sério é desvio a desvio, no ciclo abaixo, porque as passagens
  // desviadas são mais compridas do que o eixo — lado exterior das curvas,
  // arco das juntas redondas — e batem na trava quando o eixo ainda passa.
  if (resamplePolyline(axis, sampleStep).truncated) {
    return { error: 'corridor-too-long' }
  }

  const runsMetric = []
  let splitPasses = 0
  const droppedOffsets = []
  for (let k = 0; k < offsets.length; k++) {
    const offset = offsets[k]
    const runs = offsetRuns(axis, offset, sampleStep)
    if (runs.truncated) return { error: 'corridor-too-long' }
    if (runs.length === 0) droppedOffsets.push(offset)
    else if (runs.length > 1) splitPasses += 1
    const ordered = k % 2 === 0 ? runs : runs.slice().reverse()
    for (const run of ordered) runsMetric.push(k % 2 === 0 ? run : run.slice().reverse())
  }
  if (runsMetric.length === 0) return { error: 'no-coverage' }

  // Pontas prolongadas meia pegada longitudinal, tangencialmente e com
  // disparo (M2-E12): como o prolongamento da área, para a redundância nas
  // pontas não cair a metade (M3E a 80 m, 80 %: de 5 imagens por ponto para
  // 3) — a passagem acabava na perpendicular à ponta do eixo.
  const endExtendM =
    Number.isFinite(footprint.along) && footprint.along > 0 ? footprint.along / 2 : 0
  const extendedRuns =
    endExtendM > 0 ? runsMetric.map((r) => extendRunEnds(r, endExtendM)) : runsMetric

  const lines = []
  const waypoints = []
  const perWaypoint = perWaypointPhotos ? [] : null
  const perLine = perWaypointPhotos ? [] : null

  for (const run of extendedRuns) {
    const shaped = perWaypointPhotos
      ? photoPoints(run, photoIntervalM, minPhotoStepM)
      : simplifyPolyline(run, simplifyM)
    // um intervalo de fotografias mais curto fica como se pediu: di-lo o preflight
    const tooFine = perWaypointPhotos && photoIntervalM < MIN_WAYPOINT_DIST_M
    const ll = (tooFine ? shaped : apartVertices(shaped)).map(toLL)
    lines.push(ll)
    const start = waypoints.length
    for (const p of ll) {
      if (perWaypoint) perWaypoint[waypoints.length] = { actions: ['takePhoto'] }
      waypoints.push(p)
    }
    if (perLine) perLine.push(waypoints.length - start)
  }

  const pathLengthM = routeLengthM(waypoints)
  let coveredM = 0
  for (const seg of lines) coveredM += polylineLength(seg.map(toM))

  let photoCount = null
  if (perWaypointPhotos)
    photoCount = Math.ceil((waypoints.length * photoIntervalM) / photoStepM - 1e-9)
  else if (photoIntervalM > 0) {
    // com os grupos de disparo do ficheiro, que seguem pelas ligações curtas
    const ranges = triggerRangesForLines(
      lines,
      lines.map((l) => l.length),
      null,
      { maxLinkM: triggerMaxLinkM(spacing) },
    )
    photoCount = photosInRanges(waypoints, ranges, photoStepM)
  }

  const { flightTimeS } = stripRouteStats(waypoints, {
    speed,
    lineCount: lines.length,
    perLine: perLine ?? lines.map((l) => l.length),
    waypointStops,
  })

  return {
    lines,
    waypoints,
    ...(perWaypoint ? { perWaypoint, perLine } : {}),
    stats: {
      corridorLengthM,
      endExtendM,
      passCount: offsets.length,
      runCount: lines.length,
      splitPasses,
      droppedPasses: droppedOffsets.length,
      droppedOffsets,
      offsets,
      spacingM: spacing,
      footprintAcrossM: across,
      // Largura PEDIDA. Continua a ser este o número mostrado e desenhado no
      // mapa, mas quando `droppedPasses > 0` não é a largura voada — nenhum
      // número único o consegue dizer, porque uma passagem perdida a meio
      // deixa um vazio interior sem encolher a extensão exterior. Quem lê isto
      // tem de olhar também para droppedPasses.
      coveredWidthM: 2 * bufferM,
      lineCount: lines.length,
      waypointCount: waypoints.length,
      totalLineLengthM: coveredM,
      pathLengthM,
      photoCount,
      photoStepM: photoCount != null && !perWaypointPhotos ? photoStepM : null,
      flightTimeS,
    },
  }
}
