import * as turf from '@turf/turf'
import { computeFootprint, computeGSD, routeStats } from './geo.js'
import { SHOT_TIME_S } from '../mission/gimbal.js'
import {
  ORBIT_LIMITS,
  ORBIT_POINTS,
  ORBIT_PITCH_DEG,
  NO_CAMERA_POINTS,
  STOP_TIME_S,
  MAX_SHOTS,
} from '../mission/limits/modes.js'
import { WPML_PITCH_DEG } from '../mission/limits/exporting.js'
import { MIN_WAYPOINT_DIST_M } from '../mission/limits/terrain.js'
import { maxPointsPerTurn } from './geo/separate.js'

/** Valores iniciais da configuração de órbita (E1.2). */
export const DEFAULT_ORBIT_CONFIG = {
  poi: null, // [lon, lat]
  radiusM: 60,
  levelCount: 3,
  levelStartM: 30,
  levelStepM: 15,
  horizontalOverlapPct: 80,
  poiHeightM: 0,
  clockwise: true,
  speedMS: 5, // velocidade de voo da órbita — parâmetro explícito (sem clamp)
  // 'photo': anéis a altura constante, uma foto por waypoint (fotogrametria)
  // 'video': espiral contínua, a gravar do primeiro ao último ponto
  // 'multi': anéis com paragem em cada ponto e uma foto por inclinação
  capture: 'photo',
  // inclinações do 'multi' (null = por omissão: −45°, 0° e o limite de cima
  // do gimbal menos 5°; src/mission/gimbal.js) e a espera ao chegar (s)
  multiPitches: null,
  hoverS: 0,
  // descolagem: null = no chão do POI (como sempre); o id de uma base do
  // projecto = alturas convertidas pela diferença de cotas (takeoffRef.js)
  takeoffBaseId: null,
}

export const ORBIT_CAPTURES = ['photo', 'video', 'multi']

/**
 * E1.2: normaliza uma configuração de órbita guardada num projecto —
 * campos em falta caem nos defaults, números validados e limitados,
 * lixo nunca rebenta.
 */
export function normalizeOrbitConfig(stored) {
  const d = { ...DEFAULT_ORBIT_CONFIG }
  if (!stored || typeof stored !== 'object') return d
  const num = (v, [lo, hi], dflt) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : dflt)
  const poi =
    Array.isArray(stored.poi) && Number.isFinite(stored.poi[0]) && Number.isFinite(stored.poi[1])
      ? [stored.poi[0], stored.poi[1]]
      : null
  return {
    poi,
    radiusM: num(stored.radiusM, ORBIT_LIMITS.radiusM, d.radiusM),
    levelCount: Math.round(num(stored.levelCount, ORBIT_LIMITS.levelCount, d.levelCount)),
    levelStartM: num(stored.levelStartM, ORBIT_LIMITS.levelStartM, d.levelStartM),
    levelStepM: num(stored.levelStepM, ORBIT_LIMITS.levelStepM, d.levelStepM),
    horizontalOverlapPct: num(
      stored.horizontalOverlapPct,
      ORBIT_LIMITS.horizontalOverlapPct,
      d.horizontalOverlapPct,
    ),
    poiHeightM: num(stored.poiHeightM, ORBIT_LIMITS.poiHeightM, d.poiHeightM),
    clockwise: stored.clockwise !== false,
    speedMS: num(stored.speedMS, ORBIT_LIMITS.speedMS, d.speedMS),
    capture: ORBIT_CAPTURES.includes(stored.capture) ? stored.capture : d.capture,
    multiPitches:
      Array.isArray(stored.multiPitches) && stored.multiPitches.some(Number.isFinite)
        ? stored.multiPitches
            .filter(Number.isFinite)
            .slice(0, MAX_SHOTS)
            .map((v) => Math.max(WPML_PITCH_DEG[0], Math.min(WPML_PITCH_DEG[1], v)))
        : null,
    hoverS: num(stored.hoverS, ORBIT_LIMITS.hoverS, d.hoverS),
    takeoffBaseId:
      typeof stored.takeoffBaseId === 'string' && stored.takeoffBaseId
        ? stored.takeoffBaseId
        : null,
  }
}

/**
 * E1.2: divide um plano de órbita em blocos por nível — cada nível vira uma
 * missão independente (um KMZ por bateria/nível), com o perWaypoint fatiado
 * em sincronia. Serve exportBlocksZip directamente.
 * @param {any} plan
 * @param {number|null} [speed] com ela, cada bloco leva o seu tempo (orbitLevelTimes): sem ele
 *   o ficheiro diz distância / velocidade, que não conta as paragens das várias inclinações
 */
export function orbitLevelsToBlocks(plan, speed = null) {
  if (!plan?.waypoints?.length || !plan.stats) return []
  const times = speed ? orbitLevelTimes(plan, speed) : null
  return plan.perLevel.map((lvl, i) => ({
    id: lvl.level,
    waypoints: plan.waypoints.slice(lvl.start, lvl.start + lvl.count),
    perWaypoint: plan.perWaypoint.slice(lvl.start, lvl.start + lvl.count),
    // a do nível, e não a do primeiro: cada ficheiro começa por rodar o gimbal
    gimbalPitch: lvl.gimbalPitch,
    ...(times ? { durationS: times[i].timeS } : {}),
  }))
}

/**
 * O tempo de cada nível (s) voado do seu próprio ficheiro, com a conta de
 * `flightTimeS`: a deslocação e, com várias inclinações, a paragem, a espera e as fotos.
 * @param {any} plan generateOrbitPlan
 * @param {number} speed
 * @returns {Array<{level: number, timeS: number}>}
 */
export function orbitLevelTimes(plan, speed) {
  return plan.perLevel.map(({ level, start, count }) => {
    const stopsS = plan.perWaypoint
      .slice(start, start + count)
      .reduce(
        (sum, w) =>
          sum + (w.shots ? STOP_TIME_S + (w.hoverS ?? 0) + SHOT_TIME_S * w.shots.length : 0),
        0,
      )
    const route = routeStats(plan.waypoints.slice(start, start + count), { speed })
    return { level, timeS: (route.flightTimeS ?? 0) + stopsS }
  })
}

/**
 * ÓRBITAS MULTI-NÍVEL (T5.1) — círculos empilhados em torno de um POI para
 * inspeção/reconstrução 3D de estruturas isoladas (chaminés, antenas,
 * afloramentos pontuais).
 *
 * Cada nível é uma volta completa ao raio dado; os pontos por revolução
 * saem da sobreposição horizontal à distância R (corda ≈ pegada transversal
 * × (1 − sobreposição)), com mínimo de 8. Em cada waypoint o rumo aponta ao
 * POI e dispara-se uma foto; o gimbal de cada nível aponta à cota do centro
 * do alvo: pitch = −atan((h − poiHeightM)/R). A volta fecha no rumo inicial
 * e a subida para o nível seguinte é helicoidal, ao longo de uma corda
 * (`transitionM`).
 * Pensado para exportar com waypointTurnMode
 * toPointAndPassWithContinuityCurvature (voo curvo contínuo).
 *
 * Com `capture: 'video'` a geometria muda: em vez de anéis a altura
 * constante, uma ESPIRAL CONTÍNUA que sobe um passo por volta, do primeiro
 * ao último nível (L níveis = L−1 voltas; um nível = uma volta a altura
 * constante). A câmara não fotografa enquanto grava, por isso não há
 * takePhoto: startRecord no primeiro ponto, stopRecord no último, e o
 * gimbal reaponta ao centro do alvo em cada ponto à medida que sobe. Os
 * anéis servem a fotogrametria (altura, pitch e sobreposição iguais em cada
 * nível); a espiral serve o vídeo de inspecção.
 *
 * Alturas relativas ao ponto de descolagem (relativeToStartPoint), como o
 * resto da app; `poiHeightM` é a cota do centro do alvo no mesmo referencial.
 */
export function generateOrbitPlan(poi, options) {
  const {
    sensor,
    radiusM,
    levels,
    horizontalOverlapPct = 80,
    poiHeightM = 0,
    speed = 3,
    startBearingDeg = 0,
    clockwise = true,
    capture = 'photo',
    // 'multi': as inclinações de cada ponto (shotPitches) e a espera ao chegar
    shots = null,
    hoverS = 0,
  } = options ?? {}

  if (!poi || !(radiusM > 0)) return { error: 'invalid-radius' }
  const heights = Array.isArray(levels)
    ? levels.slice()
    : levels && levels.count > 0
      ? Array.from({ length: levels.count }, (_, k) => levels.startM + k * levels.stepM)
      : null
  if (!heights || heights.length === 0 || heights.some((h) => !Number.isFinite(h))) {
    return { error: 'invalid-levels' }
  }

  // pontos por revolução a partir da sobreposição horizontal à distância R
  const fp = sensor?.type === 'camera' ? computeFootprint(sensor, radiusM) : null
  const chordM = fp
    ? Math.max(1, fp.across * (1 - horizontalOverlapPct / 100))
    : (2 * Math.PI * radiusM) / NO_CAMERA_POINTS
  const wanted = Math.ceil((2 * Math.PI * radiusM) / chordM)
  // no vídeo os pontos só desenham a curva: nunca mais perto do que a DJI aceita. Com
  // fotografias, só se a corda pedida já o respeita (senão, di-lo o preflight)
  const capped =
    capture === 'video' || chordM >= MIN_WAYPOINT_DIST_M
      ? Math.min(wanted, maxPointsPerTurn(radiusM))
      : wanted
  const nPts = Math.min(ORBIT_POINTS[1], Math.max(ORBIT_POINTS[0], capped))
  // a corda VOADA entre pontos (com o mínimo de 8 pontos pode ser muito
  // menor do que a pedida: 46 m em vez de 85 m), que é o que o obturador e
  // a transição entre níveis vêem (M2-E14)
  const chordRealM = 2 * radiusM * Math.sin(Math.PI / nPts)
  const stepDeg = (clockwise ? 360 : -360) / nPts

  const poiPt = turf.point(poi)
  const waypoints = []
  const perWaypoint = []
  const perLevel = []
  // gimbal apontado ao centro do alvo (trigonometria simples), ao grau; no
  // vídeo à décima, para a rotação contínua não andar aos degraus de 1°
  const aimDeg = (h) => -(Math.atan2(h - poiHeightM, radiusM) * 180) / Math.PI
  const pitchAt = (h) =>
    Math.max(ORBIT_PITCH_DEG[0], Math.min(ORBIT_PITCH_DEG[1], Math.round(aimDeg(h))))
  const pitchFine = (h) =>
    Math.max(ORBIT_PITCH_DEG[0], Math.min(ORBIT_PITCH_DEG[1], Math.round(aimDeg(h) * 10) / 10))
  const posAt = (i) => {
    const brg = startBearingDeg + (i % nPts) * stepDeg
    return turf.destination(poiPt, radiusM, (((brg % 360) + 540) % 360) - 180, {
      units: 'meters',
    }).geometry.coordinates
  }
  const headingAt = (pos) => ((Math.round(turf.bearing(pos, poi)) % 360) + 360) % 360
  const video = capture === 'video'
  // sem câmara não há fotos: o painel contava 0 e o KMZ levava na mesma um
  // takePhoto em cada ponto
  const camera = sensor?.type === 'camera'
  const photoActs = camera ? ['takePhoto'] : []
  // várias inclinações (com paragem): uma foto por inclinação em cada ponto
  const shotList =
    capture === 'multi' && camera && Array.isArray(shots) && shots.length ? shots : null
  if (video) {
    // ESPIRAL: L−1 voltas entre o primeiro e o último nível (uma volta a
    // altura constante com um só nível). A volta t sobe do nível t ao nível
    // t+1, interpolando ponto a ponto, e o último ponto fecha no rumo
    // inicial à altura do último nível. Com níveis a passo constante (o que
    // a interface gera) é uma subida uniforme; com níveis desiguais cada
    // volta tem a sua subida, e a espiral acaba sempre no último nível.
    // Cada volta é um "nível" para a pré-visualização e os blocos, com a
    // altura e o pitch do seu início.
    const turns = Math.max(1, heights.length - 1)
    const total = turns * nPts + 1
    const heightAt = (j) => {
      if (heights.length === 1) return heights[0]
      const t = Math.min(turns - 1, Math.floor(j / nPts))
      const frac = (j - t * nPts) / nPts
      return heights[t] + frac * (heights[t + 1] - heights[t])
    }
    for (let j = 0; j < total; j++) {
      const h = heightAt(j)
      const pos = posAt(j)
      if (j % nPts === 0 && j < total - 1) {
        perLevel.push({
          level: j / nPts + 1,
          heightM: Math.round(h * 10) / 10,
          gimbalPitch: pitchFine(h),
          start: j,
          count: j / nPts === turns - 1 ? nPts + 1 : nPts,
        })
      }
      const actions = j === 0 ? ['startRecord'] : j === total - 1 ? ['stopRecord'] : []
      waypoints.push([pos[0], pos[1], Math.round(h * 10) / 10])
      // gimbalEven: o gimbal roda de forma uniforme ao longo de cada troço
      // até ao ângulo do ponto seguinte (gimbalEvenlyRotate), em vez de
      // saltar ao chegar a cada ponto
      perWaypoint.push({
        heading: headingAt(pos),
        gimbalPitch: pitchFine(h),
        gimbalEven: true,
        actions,
      })
    }
  }
  if (!video)
    heights.forEach((h, li) => {
      const pitch = pitchAt(h)
      // TRANSIÇÃO ENTRE ANÉIS: helicoidal, nunca vertical. Cada anel termina
      // uma corda ANTES do rumo inicial e o anel seguinte começa nesse rumo,
      // um passo acima — o troço de ligação tem uma corda na horizontal e o
      // passo na vertical, e a volta fica completa (a última corda voa-se a
      // subir). Antes cada anel fechava no rumo inicial e o seguinte começava
      // no MESMO ponto horizontal: um segmento de comprimento horizontal nulo.
      // A órbita voa em curva contínua ajustada pelos pontos (useStraightLine
      // 0, sem amortecimento), e num troço vertical a tangente horizontal fica
      // indefinida: em voo a aeronave parava no fim do primeiro anel. Só o
      // último anel fecha a volta, para a missão acabar onde o anel começou.
      const last = li === heights.length - 1
      const count = last ? nPts + 1 : nPts
      perLevel.push({
        level: li + 1,
        heightM: h,
        // com várias inclinações o nível começa na primeira (o grupo global
        // do waypoint 0 fica igual ao primeiro ponto)
        gimbalPitch: shotList ? shotList[0] : pitch,
        start: waypoints.length,
        count,
      })
      for (let i = 0; i < count; i++) {
        // i === nPts (só no último anel) fecha a volta no rumo inicial
        const pos = posAt(i)
        waypoints.push([pos[0], pos[1], Math.round(h * 10) / 10])
        perWaypoint.push(
          shotList
            ? {
                heading: headingAt(pos),
                gimbalPitch: shotList[0],
                shots: shotList,
                ...(hoverS > 0 ? { hoverS } : {}),
                actions: photoActs,
              }
            : { heading: headingAt(pos), gimbalPitch: pitch, actions: photoActs },
        )
      }
    })

  let pathLengthM = 0
  for (let i = 1; i < waypoints.length; i++) {
    const dxy = turf.distance(waypoints[i - 1], waypoints[i], { units: 'meters' })
    const dh = Math.abs((waypoints[i][2] ?? 0) - (waypoints[i - 1][2] ?? 0))
    pathLengthM += Math.hypot(dxy, dh)
  }

  return {
    waypoints,
    perWaypoint,
    perLevel,
    // com várias inclinações a aeronave pára em cada ponto; senão, curva contínua
    turnMode: shotList
      ? 'toPointAndStopWithDiscontinuityCurvature'
      : 'toPointAndPassWithContinuityCurvature',
    stats: {
      capture: video ? 'video' : capture === 'multi' ? 'multi' : 'photo',
      shotsPerPoint: shotList ? shotList.length : null,
      levelCount: heights.length,
      // voltas voadas: uma por anel, ou as da espiral
      turnCount: perLevel.length,
      pointsPerOrbit: nPts,
      waypointCount: waypoints.length,
      photoCount: video || !camera ? 0 : waypoints.length * (shotList ? shotList.length : 1),
      chordM: chordRealM,
      radiusM,
      gsdCm: sensor?.type === 'camera' ? computeGSD(sensor, radiusM) : null,
      heights,
      pathLengthM,
      // com paragem: travar e arrancar, a espera e cada inclinação (rodar e disparar)
      flightTimeS:
        speed > 0
          ? pathLengthM / speed +
            (shotList
              ? waypoints.length * (STOP_TIME_S + hoverS + SHOT_TIME_S * shotList.length)
              : 0)
          : null,
      // ligação entre anéis: corda na horizontal, passo na vertical
      transitionM: !video && heights.length > 1 ? chordRealM : null,
    },
  }
}
