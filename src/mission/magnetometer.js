/**
 * Levantamento com magnetómetro (SENSYS MagDrone R3): o que muda no plano de
 * área quando o sensor não tem óptica, gimbal nem disparo.
 *
 *  - As linhas espaçam-se à mão (`manualSpacing`); não há sobreposições.
 *  - O prolongamento de cada linha é o que o processamento corta: o tempo
 *    cortado em cada extremo (`magCutS`) vezes a velocidade. Com 2 s a
 *    10 m/s são 20 m, os do levantamento de referência, e a linha fica útil
 *    de ponta a ponta sobre a área.
 *  - Não há dupla grelha, passagem nadir, nem foto por waypoint.
 *  - O tempo é o do modelo medido (measuredLinesTimeS, src/utils/geo.js):
 *    as linhas à velocidade de cruzeiro, um tempo por mudança de linha e um
 *    tempo fixo por voo.
 *  - As curvas são coordenadas (sem paragem), como no ficheiro que voou.
 *
 * Valores de omissão: os do levantamento de referência (M300 RTK, Dezembro
 * de 2026, planeado no UgCS 5.11): linhas a 50 m, 10 m/s, prolongamento de
 * 20 m, 18 mudanças de linha entre 40 e 43 s, 6 a 7 min por voo fora das
 * linhas (dos quais cerca de 2 no solo). Uma só área: ordem de grandeza.
 */
import * as turf from '@turf/turf'
import { clampParam } from './defaults.js'
import {
  CONTROL_END_MARGIN_M,
  CONTROL_MIN_M,
  CONTROL_SEP_M,
  stripRouteStats,
} from '../utils/geo.js'
import { sensorCaps } from '../data/sensorTypes.js'
import { fileNumber, M_PER_DEG_LAT, metersPerDegLon } from '../utils/units.js'
import { pointCloudParams } from './pointCloud.js'
import { reciprocalInCells } from './reciprocalCells.js'
import {
  CLIP_TOL_M,
  CONTROL_MAX_M,
  SHARED_CONTROL_M,
  MAG_MIN_SPACING_M,
  MAX_CHECKED_LINES,
  MAG_TURN_DAMPING_M,
  MAG_MIN_DAMPING_M,
  MAG_OBJECTIVES,
  MAG_MIN_ALTITUDE_M,
  CAL_MIN_SIDE_M,
} from './limits/controlLines.js'

export {
  CONTROL_MAX_M,
  MAG_MIN_SPACING_M,
  MAG_TURN_DAMPING_M,
  MAG_VALIDATED_SPEED,
  MAG_OBJECTIVES,
} from './limits/controlLines.js'

/**
 * Amortecimento das curvas nos extremos das linhas (m): um terço do
 * prolongamento, como no ficheiro de referência (6,67 m com 20 m). A curva
 * começa assim dentro do troço que o processamento corta. Nunca menos de
 * 1 m: sem amortecimento a aeronave parava em cada extremo, e com a regra
 * geral a curva comia o troço útil.
 * @param {number} overshootM
 * @returns {number}
 */
export function magCornerDampingM(overshootM) {
  return Math.max(
    MAG_MIN_DAMPING_M,
    Math.min(MAG_TURN_DAMPING_M, (overshootM > 0 ? overshootM : 0) / 3),
  )
}

/** O sensor é um magnetómetro? */
export const isMagnetometer = (sensorType) => sensorCaps(sensorType).magnetic

/** O sensor levanta-se por linhas, com controlo, blocos e modelo de tempo? */
export const isLineSurvey = (sensorType) => sensorCaps(sensorType).lineSurvey

/**
 * Prolongamento de cada linha (m): o tempo cortado no processamento vezes a
 * velocidade, dentro dos limites do parâmetro.
 * @param {number} cutS segundos cortados em cada extremo
 * @param {number} speed m/s
 */
export function magOvershootM(cutS, speed) {
  if (!(cutS > 0) || !(speed > 0)) return 0
  return clampParam('overshoot', Math.round(cutS * speed * 10) / 10)
}

/**
 * Os parâmetros de voo tal como o plano os lê com este sensor. Com um
 * magnetómetro o espaçamento é o manual, o prolongamento sai do corte do
 * processamento, e o que é da câmara fica desligado; com os outros
 * sensores devolve o objecto recebido.
 * @param {Record<string, any>} params parâmetros de voo (DEFAULT_PARAMS)
 * @param {string} sensorType
 * @param {number} speed velocidade efectiva (já limitada à aeronave)
 * @param {{pointCloud?: any}|null} [sensor] o sensor resolvido: um LiDAR
 *   que grava a nuvem de pontos (a L3) impõe a forma da rota do Pilot 2
 *   (pointCloudParams, src/mission/pointCloud.js)
 */
export function sensorParams(params, sensorType, speed, sensor = null) {
  if (sensorType === 'lidar' && sensor?.pointCloud)
    return pointCloudParams(params, sensor.pointCloud, speed)
  if (!isLineSurvey(sensorType)) return params
  const every = Math.max(0, Math.floor(Number(params.magControlEvery) || 0))
  const spacingM = Math.max(MAG_MIN_SPACING_M, Number(params.manualSpacing) || 0)
  return {
    ...params,
    spacingMode: 'manual',
    manualSpacing: spacingM,
    // a margem do magnetómetro é em metros (magMargin); a percentagem ficava
    // à vista sem efeito com ela ligada (#145)
    bufferPct: 0,
    overshoot: magOvershootM(params.magCutS, speed),
    // linhas de controlo: perpendiculares, a cada `magControlEvery`
    // espaçamentos (0 = sem elas)
    tieLine: every > 0,
    // nunca a mais de CONTROL_MAX_M: a 200 m de espaçamento, oito eram
    // 1600 m, mais do que muitas áreas têm de largura (#147)
    tieEveryM: every > 0 ? Math.min(CONTROL_MAX_M, every * spacingM) : null,
    // e os troços a mais para as linhas curtas dos cantos, fora da malha
    tieCorners: every > 0 && Boolean(params.magCornerControl),
    // margem à volta da área de interesse, em metros (o campo a menos de
    // ~100 m do limite não serve para a redução ao polo nem para o tilt)
    bufferM: params.magMargin ? Math.max(0, Number(params.magMarginM) || 0) : null,
    crosshatch: false,
    includeNadir: false,
    triggerMode: 'distance',
    intervalMode: 'auto',
    headingMode: 'route',
    waypointStops: 'corners',
  }
}

/**
 * O modelo de tempo do sensor: com um magnetómetro, os segundos por mudança
 * de linha e o tempo fixo por voo; com os outros, o modelo das inversões
 * com paragem (`lineChangeS` null) e nenhum tempo fixo.
 * @param {Record<string, any>} params
 * @param {string} sensorType
 * @returns {{lineChangeS: number|null, overheadS: number, groundS: number}}
 */
export function timeModelFor(params, sensorType) {
  // a L3: as duas calibrações do IMU de cada voo são tempo fixo, que gasta
  // bateria (pointCloudParams)
  if (!isLineSurvey(sensorType)) {
    const cal = Number(params?.pcCalibrationS)
    return { lineChangeS: null, overheadS: cal > 0 ? cal : 0, groundS: 0 }
  }
  return {
    lineChangeS: Math.max(0, Number(params.magLineChangeS) || 0),
    // descolagem, subida, descida e aterragem: gasta bateria. O trânsito à
    // base conta à parte, pela distância (#94)
    overheadS: Math.max(0, Number(params.magOverheadMin) || 0) * 60,
    // no chão, a gravar antes de descolar: conta só para o dia de campo
    groundS: Math.max(0, Number(params.magGroundMin) || 0) * 60,
  }
}

/**
 * O que se repete entre voos na divisão por linhas (splitIntoBlocks): as
 * linhas de sobreposição entre voos vizinhos.
 * @param {Record<string, any>} params
 * @param {string} sensorType
 * @returns {{overlapLines: number, tiePerBlock: boolean}}
 */
export function repeatsFor(params, sensorType) {
  if (!isLineSurvey(sensorType)) return { overlapLines: 0, tiePerBlock: false }
  return {
    overlapLines: Math.max(0, Math.floor(Number(params.magOverlapLines) || 0)),
    // as linhas de controlo voam-se voo a voo, cada troço no seu bloco
    tiePerBlock: true,
  }
}

/**
 * Altura e espaçamento propostos para um objectivo e para a fonte mais
 * pequena que interessa: voa-se à altura dessa fonte (abaixo dela não se
 * ganha detalhe que o espaçamento aproveite; acima perde-se a fonte), nunca
 * abaixo de `minAltitudeM`, e espaça-se pelo critério do objectivo.
 * @param {{objective: string, minSourceM: number, minAltitudeM?: number}} o
 * @returns {{altitudeM: number, spacingM: number, raised: boolean}|null}
 *   `raised`: a altura mínima de voo ficou acima da fonte pedida
 */
export function magDesign({ objective, minSourceM, minAltitudeM = MAG_MIN_ALTITUDE_M }) {
  const k = MAG_OBJECTIVES[objective]
  if (!k || !(minSourceM > 0)) return null
  const altitudeM = Math.max(minAltitudeM, Math.round(minSourceM))
  return {
    altitudeM,
    spacingM: Math.max(1, Math.round(k * altitudeM)),
    raised: altitudeM > minSourceM,
  }
}

/**
 * O que um par altura / espaçamento suporta, pelos mesmos critérios.
 * @param {{altitudeM: number, spacingM: number}} o
 * @returns {{ratio: number, map: boolean, derivatives: boolean, modelling: boolean}|null}
 */
export function magAssessment({ altitudeM, spacingM }) {
  if (!(altitudeM > 0) || !(spacingM > 0)) return null
  const ratio = spacingM / altitudeM
  const ok = (k) => ratio <= k + 1e-9
  return {
    ratio,
    map: ok(MAG_OBJECTIVES.map),
    derivatives: ok(MAG_OBJECTIVES.derivatives),
    modelling: ok(MAG_OBJECTIVES.modelling),
  }
}

const round1 = (v) => Math.round(v * 10) / 10

/**
 * A avaliação do par altura / espaçamento numa só frase, com os critérios dos avisos do
 * preflight (magDesignItems): os usos que suporta ou, com `ok` a false, porque não serve o
 * objectivo ou porque a fonte mais pequena se perde. A direcção das linhas não entra: tem
 * o seu aviso.
 * @param {{altitudeM: number, spacingM: number, objective?: string, minSourceM?: number}} o
 * @returns {{ok: boolean, ratio: number, key: string, vars: Record<string, number>}|null}
 */
export function magVerdict({ altitudeM, spacingM, objective, minSourceM = 0 }) {
  const a = magAssessment({ altitudeM, spacingM })
  if (!a) return null
  const says = (ok, key, vars = {}) => ({ ok, ratio: Math.round(a.ratio * 100) / 100, key, vars })
  // o do botão do preflight: escrito no campo, serve
  const over = (key, k) =>
    says(false, key, {
      h: fileNumber(altitudeM),
      max: magMaxSpacingM({ objective, altitudeM }) ?? round1(k * altitudeM),
    })
  // o máximo é o do objectivo, também acima de 2 × a altura
  if (objective === 'derivatives' && !a.derivatives)
    return over('cp.mag.fitOverDerivatives', MAG_OBJECTIVES.derivatives)
  if (objective === 'modelling' && !a.modelling)
    return over('cp.mag.fitOverModelling', MAG_OBJECTIVES.modelling)
  if (!a.map) return over('cp.mag.fitOver', MAG_OBJECTIVES.map)
  if (minSourceM > 0 && altitudeM > minSourceM)
    return says(false, 'cp.mag.fitSourceLost', { src: round1(minSourceM) })
  if (a.modelling) return says(true, 'cp.mag.fitModelling')
  return says(true, a.derivatives ? 'cp.mag.fitDerivatives' : 'cp.mag.fitMap')
}

/**
 * O maior espaçamento que serve o objectivo à altura dada, à décima de metro para
 * baixo: posto no campo, não deixa outro aviso. null se nem o menor que se voa serve.
 * @param {{objective?: string, altitudeM: number}} o
 * @returns {number|null}
 */
export function magMaxSpacingM({ objective, altitudeM }) {
  if (!(altitudeM > 0)) return null
  const k = MAG_OBJECTIVES[objective ?? 'map'] ?? MAG_OBJECTIVES.map
  const m = Math.floor(k * altitudeM * 10 + 1e-6) / 10
  return m >= MAG_MIN_SPACING_M ? m : null
}

/** Direcção das linhas (0–179°) perpendicular à direcção das estruturas. */
export function perpendicularToStrike(strikeDeg) {
  return (((Math.round(strikeDeg) + 90) % 180) + 180) % 180
}

/** Ângulo (0–90°) entre as linhas de voo e a direcção das estruturas. */
export function angleToStrike(lineAngleDeg, strikeDeg) {
  const d = (((lineAngleDeg - strikeDeg) % 180) + 180) % 180
  return d > 90 ? 180 - d : d
}

/**
 * VOO DE CALIBRAÇÃO. Um oito de lados rectos, alinhado com as linhas do
 * levantamento (descrito aqui com elas a norte), centrado no ponto escolhido: sobe pelo lado comum (N), dá a
 * volta ao quadrado de leste no sentido dos ponteiros (E, S, O), sobe outra
 * vez pelo lado comum (N) e dá a volta ao quadrado de oeste ao contrário
 * (O, S, E). São oito lados, dois em cada rumo cardeal, com quatro curvas
 * à direita e três à esquerda, todas de 90° e sem inversão nem paragem:
 * cada canto é cortado `cutM` metros de cada lado, e a aeronave faz duas
 * curvas coordenadas de 45°. As inclinações que a manobra dá são as das
 * curvas e das mudanças de velocidade; o WPML não comanda roll nem pitch.
 * `angleDeg` roda a figura para o rumo das linhas: os quatro rumos passam a
 * ser os das linhas e os das linhas de controlo, nos dois sentidos, que são
 * os que o levantamento voa (#147).
 * @param {{lon: number, lat: number, sideM: number, cutM?: number, angleDeg?: number}} o
 * @returns {number[][][]} oito segmentos [[lon, lat], [lon, lat]]
 */
export function calibrationLegs({ lon, lat, sideM, cutM = 20, angleDeg = 0 }) {
  const S = Math.max(CAL_MIN_SIDE_M, sideM)
  const r = Math.min(cutM, S / 4)
  const h = S / 2
  const kx = metersPerDegLon(lat)
  // (quarto de volta: 90° dá a mesma figura; o rumo mede-se de norte para leste)
  const turn = ((((angleDeg || 0) % 90) + 90) % 90) * (Math.PI / 180)
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  const p = (x, y) => [lon + (x * c + y * s) / kx, lat + (y * c - x * s) / M_PER_DEG_LAT]
  // cada lado, do canto de partida ao de chegada, em metros
  const sides = [
    [0, -h, 0, h], // N, lado comum
    [0, h, S, h], // E
    [S, h, S, -h], // S
    [S, -h, 0, -h], // O
    [0, -h, 0, h], // N, lado comum outra vez
    [0, h, -S, h], // O
    [-S, h, -S, -h], // S
    [-S, -h, 0, -h], // E
  ]
  return sides.map(([x0, y0, x1, y1]) => {
    const len = Math.hypot(x1 - x0, y1 - y0)
    const ux = (x1 - x0) / len
    const uy = (y1 - y0) / len
    return [p(x0 + ux * r, y0 + uy * r), p(x1 - ux * r, y1 - uy * r)]
  })
}

/**
 * O voo de calibração pedido nos parâmetros, ou null: os oito lados e
 * quanto sobem acima da altura do levantamento.
 * @param {Record<string, any>} params
 * @param {string} sensorType
 * @returns {{legs: number[][][], heightM: number, raiseM: number, fromPoint: boolean}|null}
 *   `fromPoint`: com bases marcadas, descola na mesma do ponto de calibração (#268)
 */
export function calibrationFor(params, sensorType) {
  if (!isMagnetometer(sensorType) || !params.magCalibration || !params.magCalPlaced) return null
  if (!Number.isFinite(params.magCalLon) || !Number.isFinite(params.magCalLat)) return null
  const heightM = Math.max(Number(params.altitude) || 0, Number(params.magCalHeightM) || 0)
  return {
    legs: calibrationLegs({
      lon: params.magCalLon,
      lat: params.magCalLat,
      sideM: Number(params.magCalSideM) || 150,
      angleDeg: Number(params.angle) || 0,
    }),
    heightM,
    raiseM: Math.max(0, heightM - (Number(params.altitude) || 0)),
    fromPoint: Boolean(params.magCalFromPoint),
  }
}

/**
 * O plano com o voo de calibração à cabeça: os lados entram como as
 * primeiras linhas (`calLines`), pelo que ficam no primeiro voo quando a
 * missão se divide. Só num plano sem waypoints densificados. Num de células só
 * entra num voo seu (`apart`): o corte delas não tem lugar para mais linhas, e
 * sem isso devolve o plano como veio.
 *
 * Com `apart` a figura é um voo só seu (#268): o plano já vem acabado, com as
 * faixas e as linhas nos dois sentidos que teria sem ela, e só os índices sobem.
 * @param {any} plan plano de área válido, ou null / com erro
 * @param {{legs: number[][][], raiseM: number, fromPoint?: boolean}|null} cal
 * @param {{speed: number, lineChangeS: number|null}} time
 * @param {{apart?: boolean}} [o]
 */
export function withCalibration(plan, cal, { speed, lineChangeS }, { apart = false } = {}) {
  if (!cal || !plan || plan.error || plan.perLine || (plan.cellPlans && !apart)) return plan
  const lines = [...cal.legs, ...plan.lines]
  const waypoints = [...cal.legs.flat(), ...plan.waypoints]
  const { pathLengthM, flightTimeS } = stripRouteStats(waypoints, {
    speed,
    lineCount: lines.length,
    lineChangeS,
    lines,
  })
  const legsM = cal.legs.reduce((s, l) => s + turf.distance(l[0], l[1], { units: 'meters' }), 0)
  const n = cal.legs.length
  // as linhas de sentido contrário que o plano já tinha à cabeça
  const back = plan.calLines > 0 ? plan.calLines : 0
  return {
    ...shiftLines(plan, n),
    lines,
    waypoints,
    calLines: n + back,
    ...(back ? { calFigure: n } : {}),
    calRaiseM: cal.raiseM,
    ...(apart ? { calApart: true, calFromPoint: Boolean(cal.fromPoint) } : {}),
    stats: {
      ...plan.stats,
      lineCount: lines.length,
      waypointCount: waypoints.length,
      totalLineLengthM: plan.stats.totalLineLengthM + legsM,
      pathLengthM,
      flightTimeS,
    },
  }
}

/**
 * O plano com os índices das suas linhas `n` lugares à frente (ou atrás): entraram,
 * ou saíram, `n` linhas à cabeça.
 * @param {any} plan
 * @param {number} n
 */
export function shiftLines(plan, n) {
  const by = (list) => list.map((i) => i + n)
  const moved = (parts) => parts.map((s) => ({ ...s, lines: by(s.lines), ties: by(s.ties) }))
  return {
    ...plan,
    ...(Number.isInteger(plan.tieStartLine) ? { tieStartLine: plan.tieStartLine + n } : {}),
    ...(plan.reciprocalOf ? { reciprocalOf: by(plan.reciprocalOf) } : {}),
    ...(plan.reciprocalFrom != null ? { reciprocalFrom: plan.reciprocalFrom + n } : {}),
    ...(plan.strips ? { strips: moved(plan.strips) } : {}),
    ...(plan.pieces ? { pieces: moved(plan.pieces) } : {}),
  }
}

/**
 * A figura de calibração sozinha, como um plano: um voo à parte, para os dias
 * de campo a seguir ao primeiro (#155). O corte dos voos do levantamento não
 * muda, o que não acontecia ligando e desligando a calibração da missão.
 * @param {{legs: number[][][], raiseM: number}} cal
 * @param {{speed: number, lineChangeS: number|null}} time
 */
export function calibrationPlan(cal, time) {
  const empty = { lines: [], waypoints: [], stats: { totalLineLengthM: 0 } }
  return withCalibration(empty, cal, time)
}

/**
 * LINHAS NOS DOIS SENTIDOS (#147): a segunda e a terceira linhas do plano
 * voam-se primeiro ao contrário, à cabeça (depois da figura de calibração,
 * se a houver), e a seguir no seu sítio e sentido. A diferença entre as duas
 * passagens da mesma linha é o erro de rumo que a calibração deixou. São
 * duas para a aeronave chegar à primeira linha pelo lado certo, sem inverter
 * sobre a própria linha. Com a missão em blocos são as do primeiro.
 * Precisa de três linhas em serpentina; senão devolve o plano como veio. Numa missão em
 * células vão num dos voos delas (reciprocalInCells).
 * @param {any} plan plano (withCalibration, cutIntoStrips), ou null / com erro
 * @param {boolean} on
 * @param {{speed: number, lineChangeS: number|null}} time
 * @param {Parameters<typeof reciprocalInCells>[2]} [cells] só para as células
 */
export function withReciprocal(plan, on, { speed, lineChangeS }, cells = {}) {
  if (!on || !plan || plan.error || plan.perLine) return plan
  if (plan.cellPlans) return reciprocalInCells(plan, { speed, lineChangeS }, cells)
  const cal = plan.calLines > 0 ? plan.calLines : 0
  const tieFrom = Number.isInteger(plan.tieStartLine) ? plan.tieStartLine : plan.lines.length
  const parts = plan.pieces ?? plan.strips
  const last = parts?.length ? cal + parts[0].lines.length : tieFrom
  if (last - cal < 3) return plan
  const of = [cal + 1, cal + 2]
  const pair = of.map((i) => plan.lines[i])
  const turn = Math.abs(((bearingDeg(...pair[0]) - bearingDeg(...pair[1]) + 540) % 360) - 180)
  if (turn < 90) return plan
  const added = pair.map(([a, b]) => [b, a])
  const lines = [...plan.lines.slice(0, cal), ...added, ...plan.lines.slice(cal)]
  const waypoints = lines.flatMap((s) => [s[0], s[1]])
  const n = added.length
  const { pathLengthM, flightTimeS } = stripRouteStats(waypoints, {
    speed,
    lineCount: lines.length,
    lineChangeS,
    lines,
  })
  return {
    ...shiftLines(plan, n),
    lines,
    waypoints,
    // vão com a cabeça do primeiro voo, que não se parte nem se repete; só a
    // figura (`calFigure`) sobe à altura de calibração
    calLines: cal + n,
    calFigure: cal,
    reciprocalOf: of.map((i) => i + n),
    stats: {
      ...plan.stats,
      lineCount: lines.length,
      waypointCount: waypoints.length,
      totalLineLengthM:
        plan.stats.totalLineLengthM +
        added.reduce((s, l) => s + turf.distance(l[0], l[1], { units: 'meters' }), 0),
      pathLengthM,
      flightTimeS,
    },
  }
}

/**
 * As linhas nos dois sentidos, no plano: null quando servem; 'missing' se o
 * plano não as tem; 'split' se nenhuma voa os dois sentidos no mesmo voo — a
 * diferença levava também o desnível entre os voos (#152).
 * @param {any} plan
 * @param {ReturnType<typeof lineTable>} rows
 */
export function reciprocalState(plan, rows) {
  if (!plan?.reciprocalOf) return 'missing'
  const back = rows.filter((r) => r.type === 'reciprocal')
  const both = back.some((b) =>
    rows.some((r) => r.type === 'line' && r.planLine === b.planLine && r.flight === b.flight),
  )
  return both || rows.length === 0 ? null : 'split'
}

/** Rumo (0–360°, de norte no sentido dos ponteiros) de a para b. */
function bearingDeg(a, b) {
  return (turf.bearing(a, b) + 360) % 360
}

/**
 * A tabela das linhas de um levantamento, para o processamento: uma entrada
 * por linha, pela ordem de voo, com o voo a que pertence, os extremos do
 * núcleo (a linha sem o prolongamento), o rumo com que é voada e os
 * comprimentos voado e útil. As linhas são as do plano (ou as dos blocos,
 * quando a missão está dividida em voos), que já trazem o prolongamento.
 * @param {{lines: number[][][], tieStartLine?: number, calLines?: number,
 *   calFigure?: number, reciprocalOf?: number[], reciprocalFrom?: number,
 *   repeatOf?: Record<number, number>}|null} plan
 * Cada entrada traz ainda a linha do plano a que corresponde (`planLine`,
 * a mesma nas repetições) e o tipo: `line`, `control` (linha de
 * controlo), `repeat` (uma linha já voada num voo anterior — a
 * sobreposição entre voos), `calibration` (os lados do oito) ou `reciprocal`
 * (uma linha voada antes ao contrário, #147).
 * @param {{blocks?: Array<{id: number, lines: number[][][], controlFrom?: number|null,
 *   controlPlanLines?: number[]|null, fixed?: any}>|null,
 *   flightLabels?: Record<string, string>|null, overshootM?: number, mission?: string,
 *   kmz?: string, kmzByBlock?: Record<string, string>|null, heightM?: number|null,
 *   calHeightM?: number|null, speed?: number|null,
 *   heights?: Record<string, Array<{min: number, mean: number, max: number}|null>>|null}} [opts]
 *   `heights`: a altura planeada sobre o relevo de cada linha (lineHeights), por
 *   id do bloco ('' sem divisão); sem ela, a altura pedida
 * @returns {Array<{line: number, planLine: number, type: string, flight: string, startLon: number, startLat: number,
 *   endLon: number, endLat: number, bearingDeg: number, flownM: number, usefulM: number,
 *   mission: string, kmz: string, heightAglM: number|null, speedMs: number|null,
 *   heightMinM: number|null, heightMaxM: number|null, heightReqM: number|null}>}
 */
export function lineTable(
  plan,
  {
    blocks = null,
    flightLabels = null,
    overshootM = 0,
    // identificação e condições planeadas, iguais em toda a missão: o nome
    // da missão, o KMZ de cada voo (por id do bloco; `kmz` para um só
    // voo), a altura sobre o terreno e a velocidade. O voo de calibração
    // tem a sua altura (`calHeightM`).
    mission = '',
    kmz = '',
    kmzByBlock = null,
    heightM = null,
    calHeightM = null,
    speed = null,
    heights = null,
  } = {},
) {
  const groups =
    Array.isArray(blocks) && blocks.length > 0
      ? blocks.map((b) => ({
          id: String(b.id),
          flight: flightLabels?.[b.id] ?? String(b.id),
          // um só voo: o KMZ da missão (#103)
          kmz: kmzByBlock?.[b.id] ?? (blocks.length === 1 ? kmz : ''),
          lines: b.lines ?? [],
          controlFrom: b.controlFrom ?? null,
          controlPlanLines: b.controlPlanLines ?? null,
          overshootM: b.fixed?.overshootM ?? null,
        }))
      : [
          {
            id: '',
            flight: '1',
            kmz,
            lines: plan?.lines ?? [],
            controlFrom: null,
            controlPlanLines: null,
            overshootM: null,
          },
        ]
  const o = Number.isFinite(overshootM) && overshootM > 0 ? overshootM : 0
  const rows = []
  const planLines = plan?.lines ?? []
  const tieFrom = Number.isInteger(plan?.tieStartLine) ? plan.tieStartLine : Infinity
  const calLines = plan?.calLines > 0 ? plan.calLines : 0
  // as linhas ao contrário vêm depois da figura (withReciprocal)
  const figure = plan?.calFigure ?? calLines
  // e numa missão em células à cabeça de uma delas (reciprocalInCells)
  const backFrom = plan?.reciprocalFrom ?? figure
  const backTo = plan?.reciprocalFrom != null ? backFrom + plan.reciprocalOf.length : calLines
  const seen = new Set()
  for (const g of groups) {
    g.lines.forEach((seg, i) => {
      // troço de uma linha de controlo voado neste voo (splitIntoBlocks)
      const own = g.controlFrom != null ? g.controlPlanLines?.[i - g.controlFrom] : undefined
      // célula de uma divisão em células: as suas linhas de controlo vêm
      // depois das do levantamento, sem índice no plano composto (#104)
      const cell = g.controlFrom != null && g.controlPlanLines == null && i >= g.controlFrom
      const at = own ?? planLines.indexOf(seg)
      const header = own == null && at >= 0 && at < calLines
      const back = own == null && at >= backFrom && at < backTo
      // a de sentido contrário traz o número da linha que repete
      const planLine = back
        ? plan.reciprocalOf[at - backFrom] + 1
        : at >= 0
          ? // (a que o plano do que falta repete de um voo fixo é a linha dele)
            (plan?.repeatOf?.[at] ?? at) + 1
          : rows.length + 1
      const type = back
        ? 'reciprocal'
        : header
          ? 'calibration'
          : own != null || cell || at >= tieFrom
            ? 'control'
            : seen.has(planLine)
              ? 'repeat'
              : 'line'
      if (!back) seen.add(planLine)
      const a = seg[0]
      const b = seg[seg.length - 1]
      const flownM = turf.distance(a, b, { units: 'meters' })
      // o núcleo: a linha encurtada do prolongamento nos dois extremos (os
      // lados do voo de calibração não têm prolongamento)
      const own0 = g.overshootM ?? o
      const cut = type !== 'calibration' && flownM > 2 * own0 ? own0 : 0
      const f = flownM > 0 ? cut / flownM : 0
      const start = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
      const end = [b[0] + (a[0] - b[0]) * f, b[1] + (a[1] - b[1]) * f]
      const asked = type === 'calibration' && Number.isFinite(calHeightM) ? calHeightM : heightM
      const flown = heights?.[g.id]?.[i] ?? null
      rows.push({
        line: rows.length + 1,
        planLine,
        type,
        flight: g.flight,
        startLon: start[0],
        startLat: start[1],
        endLon: end[0],
        endLat: end[1],
        bearingDeg: bearingDeg(a, b),
        flownM,
        usefulM: flownM - 2 * cut,
        mission,
        kmz: g.kmz,
        heightAglM: flown ? flown.mean : asked,
        speedMs: speed,
        heightMinM: flown?.min ?? null,
        heightMaxM: flown?.max ?? null,
        heightReqM: asked,
      })
    })
  }
  return rows
}

/**
 * A tabela das linhas em CSV (separador vírgula, ponto decimal, UTF-8 com
 * cabeçalho): coordenadas em graus WGS84 com 7 casas (cerca de 1 cm), rumo
 * e comprimentos com uma casa, a velocidade com as do KMZ. `height_agl_m` é a altura média planeada sobre
 * o relevo no troço útil, com a mínima, a máxima e a pedida nas últimas colunas.
 * @param {ReturnType<typeof lineTable>} rows
 */
export function lineTableCsv(rows) {
  const head =
    'line,plan_line,type,flight,start_lon,start_lat,end_lon,end_lat,bearing_deg,flown_m,useful_m,mission,kmz,height_agl_m,speed_ms,height_min_m,height_max_m,height_req_m'
  const num = (v) => (Number.isFinite(v) ? String(Math.round(v * 10) / 10) : '')
  const esc = (s) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
  const body = rows.map((r) =>
    [
      r.line,
      r.planLine,
      r.type,
      esc(String(r.flight)),
      r.startLon.toFixed(7),
      r.startLat.toFixed(7),
      r.endLon.toFixed(7),
      r.endLat.toFixed(7),
      // 359.98° arredonda a 360.0, que é o mesmo rumo que 0.0
      (Number(r.bearingDeg.toFixed(1)) % 360).toFixed(1),
      r.flownM.toFixed(1),
      r.usefulM.toFixed(1),
      esc(String(r.mission ?? '')),
      esc(String(r.kmz ?? '')),
      num(r.heightAglM),
      Number.isFinite(r.speedMs) ? String(fileNumber(r.speedMs)) : '',
      num(r.heightMinM),
      num(r.heightMaxM),
      Number.isFinite(r.heightReqM) ? String(fileNumber(r.heightReqM)) : '',
    ].join(','),
  )
  return [head, ...body].join('\n') + '\n'
}

/**
 * Porque é que a sobreposição entre voos (`magOverlapLines`) não entra nesta divisão, ou null
 * se entra: `cells`, cada voo só leva as linhas do seu quadrado; `kept`, o mesmo nos quadrados
 * que a «Bateria» guardou de voos feitos (settleDivision); `area`, o corte por área
 * máxima não repete linhas; `grid`, as células vêm num ficheiro e a divisão não conta. Sem
 * divisão não há outro voo a que ligar, e o valor fica à espera de uma.
 * @param {string|null} splitMode
 * @param {boolean} grid há uma grelha importada
 * @returns {'cells'|'kept'|'area'|'grid'|null}
 */
export function overlapUnused(splitMode, grid) {
  if (grid) return 'grid'
  if (splitMode === 'battery') return 'kept'
  if (splitMode === 'tiles') return 'cells'
  return splitMode === 'area' ? 'area' : null
}

/**
 * Os voos de um levantamento por linhas ficam todos ligados entre si (flightGroups)? Em
 * células, ou com linhas a mais para as verificar (as do preflight), não se diz que sim.
 * @param {any} plan o plano válido, ou null
 * @param {any[]|null} blocks
 * @param {{sensorType: string, mode: string, grid?: boolean, overshootM?: number}} o `mode`:
 *   a divisão com que se planeia
 */
export function flightsLinked(plan, blocks, { sensorType, mode, grid = false, overshootM = 0 }) {
  if (!isLineSurvey(sensorType) || grid || mode === 'tiles' || mode === 'battery') return false
  if (!plan || !(blocks?.length > 1) || plan.lines.length > MAX_CHECKED_LINES) return false
  const flown = blocks.filter((b) => !b.calibrationOnly)
  return flown.length > 1 && flightGroups(lineTable(plan, { blocks, overshootM })).length === 1
}

/**
 * Os grupos de voos ligados entre si (#142): dois voos ligam-se quando voam
 * uma linha em comum (a sobreposição, a linha de controlo de um limite de
 * blocos) ou quando o controlo de um cruza uma linha do outro.
 * Entre grupos não há como medir a diferença de nível.
 * @param {ReturnType<typeof lineTable>} rows
 * @returns {string[][]} os rótulos dos voos de cada grupo
 */
export function flightGroups(rows) {
  const flown = rows.filter((r) => r.type !== 'calibration' && r.type !== 'reciprocal')
  if (flown.length === 0) return []
  const o = flown[0]
  const kx = metersPerDegLon(o.startLat)
  const xy = (lon, lat) => [(lon - o.startLon) * kx, (lat - o.startLat) * M_PER_DEG_LAT]
  /** @type {Map<string, {survey: any[], control: any[], lines: Set<number>}>} */
  const flights = new Map()
  for (const r of flown) {
    const f = flights.get(r.flight) ?? { survey: [], control: [], lines: new Set() }
    const a = xy(r.startLon, r.startLat)
    const b = xy(r.endLon, r.endLat)
    const g = { a, b, planLine: r.planLine }
    if (r.type === 'control') f.control.push(g)
    else {
      f.survey.push(g)
      f.lines.add(r.planLine)
    }
    flights.set(r.flight, f)
  }
  const names = [...flights.keys()]
  const up = new Map(names.map((n) => [n, n]))
  const find = (n) => {
    while (up.get(n) !== n) n = up.get(n)
    return n
  }
  const box = new Map(
    names.map((n) => {
      const f = flights.get(n)
      const p = [...f.survey, ...f.control].flatMap((g) => [g.a, g.b])
      const x = p.map((q) => q[0])
      const y = p.map((q) => q[1])
      return [n, [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]]
    }),
  )
  const cross = (u, v) => u[0] * v[1] - u[1] * v[0]
  const meets = (c, l) => {
    const d = [c.b[0] - c.a[0], c.b[1] - c.a[1]]
    const e = [l.b[0] - l.a[0], l.b[1] - l.a[1]]
    const den = cross(e, d)
    if (Math.abs(den) < 1e-9) return false
    const w = [c.a[0] - l.a[0], c.a[1] - l.a[1]]
    const s = cross(w, d) / den
    const t = cross(w, e) / den
    const ms = (CONTROL_END_MARGIN_M - CLIP_TOL_M) / Math.hypot(...e)
    const mt = (CONTROL_END_MARGIN_M - CLIP_TOL_M) / Math.hypot(...d)
    return s >= ms && s <= 1 - ms && t >= mt && t <= 1 - mt
  }
  // o mesmo troço de controlo voado pelos dois, em 50 m ou mais
  const shared = (p, q) => {
    if (p.planLine !== q.planLine) return false
    const L = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1])
    if (!(L > 0)) return false
    const e = [(p.b[0] - p.a[0]) / L, (p.b[1] - p.a[1]) / L]
    const at = (v) => (v[0] - p.a[0]) * e[0] + (v[1] - p.a[1]) * e[1]
    const t = [at(q.a), at(q.b)]
    return Math.min(L, Math.max(...t)) - Math.max(0, Math.min(...t)) >= SHARED_CONTROL_M
  }
  const linked = (f, g) =>
    [...f.lines].some((n) => g.lines.has(n)) ||
    f.control.some(
      (c) => g.control.some((d) => shared(c, d)) || g.survey.some((l) => meets(c, l)),
    ) ||
    g.control.some((c) => f.survey.some((l) => meets(c, l)))
  names.forEach((n, i) => {
    const A = box.get(n)
    for (let j = 0; j < i; j++) {
      const B = box.get(names[j])
      if (A[0] > B[2] || B[0] > A[2] || A[1] > B[3] || B[1] > A[3]) continue
      const [ra, rb] = [find(n), find(names[j])]
      if (ra !== rb && linked(flights.get(n), flights.get(names[j]))) up.set(ra, rb)
    }
  })
  /** @type {Map<string, string[]>} */
  const groups = new Map()
  for (const n of names) groups.set(find(n), [...(groups.get(find(n)) ?? []), n])
  return [...groups.values()]
}

/**
 * Cruzamentos de cada linha do levantamento com as linhas de controlo, a
 * partir da tabela das linhas (lineTable), pelos critérios do processamento
 * (#99, #102): uma linha de controlo só conta com CONTROL_MIN_M úteis e duas
 * linhas cruzadas; um cruzamento só conta a `endMarginM` ou mais do extremo
 * útil das duas passagens (a janela de leituras do ajuste); e os dois
 * cruzamentos de uma linha têm de estar a `sepM` ou mais um do outro (uma
 * fixa o nível, a segunda dá a deriva). As linhas curtas dos cantos de uma
 * área que não é rectangular ficam com menos. Uma linha voada em mais de um
 * voo conta uma vez, pelo melhor dos voos.
 * @param {Array<{planLine: number, type: string, startLon: number, startLat: number,
 *   endLon: number, endLat: number}>} rows
 * @param {number} [endMarginM]
 * @param {number} [sepM]
 * @returns {{lines: number, under: number, byLine: Record<number, number>}}
 */
export function controlCrossings(rows, endMarginM = CONTROL_END_MARGIN_M, sepM = CONTROL_SEP_M) {
  const cross = (ax, ay, bx, by) => ax * by - ay * bx
  const survey = rows.filter((r) => r.type === 'line' || r.type === 'repeat')
  const origin = rows[0]
  const kx = origin ? metersPerDegLon(origin.startLat) : 1
  const xy = (lon, lat) => [(lon - origin.startLon) * kx, (lat - origin.startLat) * M_PER_DEG_LAT]
  const geom = (r) => {
    const a = xy(r.startLon, r.startLat)
    const b = xy(r.endLon, r.endLat)
    const d = [b[0] - a[0], b[1] - a[1]]
    return { r, a, d, len: Math.hypot(d[0], d[1]) }
  }
  const lines = survey.map(geom)
  const controls = rows.filter((r) => r.type === 'control').map(geom)
  // posição (m, ao longo da linha) do cruzamento, se contar nas duas passagens
  const meet = (l, c) => {
    const den = cross(l.d[0], l.d[1], c.d[0], c.d[1])
    if (Math.abs(den) < 1e-9) return null
    const w = [c.a[0] - l.a[0], c.a[1] - l.a[1]]
    const s = (cross(w[0], w[1], c.d[0], c.d[1]) / den) * l.len
    const t = (cross(w[0], w[1], l.d[0], l.d[1]) / den) * c.len
    const m = endMarginM - CLIP_TOL_M
    return s >= m && s <= l.len - m && t >= m && t <= c.len - m ? s : null
  }
  // as linhas de controlo que o processamento aceita
  const valid = controls.filter((c) => {
    if (c.len < CONTROL_MIN_M - CLIP_TOL_M) return false
    const crossed = new Set()
    for (const l of lines) if (meet(l, c) != null) crossed.add(l.r.planLine)
    return crossed.size >= 2
  })
  /** @type {Record<number, number>} */
  const byLine = {}
  /** @type {Record<number, boolean>} */
  const good = {}
  for (const l of lines) {
    const hit = new Map()
    for (const c of valid) {
      const s = meet(l, c)
      if (s != null) hit.set(c.r.planLine, s)
    }
    const at = [...hit.values()]
    const ok = at.length >= 2 && Math.max(...at) - Math.min(...at) >= sepM - CLIP_TOL_M
    const k = l.r.planLine
    if ((byLine[k] ?? -1) < hit.size) byLine[k] = hit.size
    good[k] = good[k] || ok
  }
  const keys = Object.keys(byLine)
  return { lines: keys.length, under: keys.filter((k) => !good[k]).length, byLine }
}
