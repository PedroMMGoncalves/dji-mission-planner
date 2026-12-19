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
import { CONTROL_END_MARGIN_M, stripRouteStats } from '../utils/geo.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../utils/units.js'

/** Amortecimento das curvas coordenadas (m), o do ficheiro de referência. */
export const MAG_TURN_DAMPING_M = 20

/**
 * Amortecimento das curvas nos extremos das linhas (m): um terço do
 * prolongamento, como no ficheiro de referência (6,67 m com 20 m). A curva
 * começa assim dentro do troço que o processamento corta. Sem
 * prolongamento, null: vale a regra geral.
 * @param {number} overshootM
 * @returns {number|null}
 */
export function magCornerDampingM(overshootM) {
  return overshootM > 0 ? Math.min(MAG_TURN_DAMPING_M, overshootM / 3) : null
}

/** O sensor é um magnetómetro? */
export const isMagnetometer = (sensorType) => sensorType === 'magnetometer'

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
 */
export function sensorParams(params, sensorType, speed) {
  if (!isMagnetometer(sensorType)) return params
  const every = Math.max(0, Math.floor(Number(params.magControlEvery) || 0))
  const spacingM = Math.max(1, Number(params.manualSpacing) || 0)
  return {
    ...params,
    spacingMode: 'manual',
    overshoot: magOvershootM(params.magCutS, speed),
    // linhas de controlo: perpendiculares, a cada `magControlEvery`
    // espaçamentos (0 = sem elas)
    tieLine: every > 0,
    tieEveryM: every > 0 ? every * spacingM : null,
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
 * @returns {{lineChangeS: number|null, overheadS: number}}
 */
export function timeModelFor(params, sensorType) {
  if (!isMagnetometer(sensorType)) return { lineChangeS: null, overheadS: 0 }
  return {
    lineChangeS: Math.max(0, Number(params.magLineChangeS) || 0),
    overheadS: Math.max(0, Number(params.magOverheadMin) || 0) * 60,
  }
}

/**
 * O que se repete entre voos na divisão por linhas (splitIntoBlocks): as
 * linhas de sobreposição entre voos vizinhos e a linha de referência voada
 * em todos — a linha de controlo central, ou, sem linhas de controlo, a
 * linha do meio do levantamento.
 * @param {Record<string, any>} params
 * @param {string} sensorType
 * @param {{lines?: any[], tieStartLine?: number, calLines?: number}|null} plan
 * @returns {{overlapLines: number, referenceLine: number|null, tiePerBlock: boolean}}
 */
export function repeatsFor(params, sensorType, plan) {
  if (!isMagnetometer(sensorType))
    return { overlapLines: 0, referenceLine: null, tiePerBlock: false }
  const n = plan?.lines?.length ?? 0
  const cal = plan?.calLines > 0 ? plan.calLines : 0
  let referenceLine = null
  if (params.magReferenceLine && n > cal) {
    const from = Number.isInteger(plan.tieStartLine) ? plan.tieStartLine : null
    referenceLine =
      from != null ? from + Math.floor((n - from) / 2) : cal + Math.floor((n - cal) / 2)
  }
  return {
    overlapLines: Math.max(0, Math.floor(Number(params.magOverlapLines) || 0)),
    referenceLine,
    // as linhas de controlo voam-se voo a voo, cada troço no seu bloco
    tiePerBlock: true,
  }
}

/**
 * DESENHO DO LEVANTAMENTO (Reid, 1980, «Aeromagnetic survey design»,
 * Geophysics 45(5), 973–976). Com h a altura sobre as fontes, o espaçamento
 * entre linhas não deve passar de 2h para o mapa do campo total, de h para
 * as derivadas e o ângulo de tilt, e de h/2 para a modelação. Aqui h é a
 * altura sobre o terreno: fontes à superfície, o caso mais exigente.
 */
export const MAG_OBJECTIVES = { map: 2, derivatives: 1, modelling: 0.5 }

/**
 * Altura e espaçamento propostos para um objectivo e para a fonte mais
 * pequena que interessa: voa-se à altura dessa fonte (abaixo dela não se
 * ganha detalhe que o espaçamento aproveite; acima perde-se a fonte), nunca
 * abaixo de `minAltitudeM`, e espaça-se pelo critério do objectivo.
 * @param {{objective: string, minSourceM: number, minAltitudeM?: number}} o
 * @returns {{altitudeM: number, spacingM: number, raised: boolean}|null}
 *   `raised`: a altura mínima de voo ficou acima da fonte pedida
 */
export function magDesign({ objective, minSourceM, minAltitudeM = 15 }) {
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
 * VOO DE CALIBRAÇÃO. Um oito de lados rectos, alinhado com os pontos
 * cardeais, centrado no ponto escolhido: sobe pelo lado comum (N), dá a
 * volta ao quadrado de leste no sentido dos ponteiros (E, S, O), sobe outra
 * vez pelo lado comum (N) e dá a volta ao quadrado de oeste ao contrário
 * (O, S, E). São oito lados, dois em cada rumo cardeal, com quatro curvas
 * à direita e três à esquerda, todas de 90° e sem inversão nem paragem:
 * cada canto é cortado `cutM` metros de cada lado, e a aeronave faz duas
 * curvas coordenadas de 45°. As inclinações que a manobra dá são as das
 * curvas e das mudanças de velocidade; o WPML não comanda roll nem pitch.
 * @param {{lon: number, lat: number, sideM: number, cutM?: number}} o
 * @returns {number[][][]} oito segmentos [[lon, lat], [lon, lat]]
 */
export function calibrationLegs({ lon, lat, sideM, cutM = 20 }) {
  const S = Math.max(40, sideM)
  const r = Math.min(cutM, S / 4)
  const h = S / 2
  const kx = metersPerDegLon(lat)
  const p = (x, y) => [lon + x / kx, lat + y / M_PER_DEG_LAT]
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
 * @returns {{legs: number[][][], heightM: number, raiseM: number}|null}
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
    }),
    heightM,
    raiseM: Math.max(0, heightM - (Number(params.altitude) || 0)),
  }
}

/**
 * O plano com o voo de calibração à cabeça: os lados entram como as
 * primeiras linhas (`calLines`), pelo que ficam no primeiro voo quando a
 * missão se divide. Só num plano de uma peça, sem waypoints densificados;
 * num mosaico de células devolve o plano como veio.
 * @param {any} plan plano de área válido, ou null / com erro
 * @param {{legs: number[][][], raiseM: number}|null} cal
 * @param {{speed: number, lineChangeS: number|null}} time
 */
export function withCalibration(plan, cal, { speed, lineChangeS }) {
  if (!cal || !plan || plan.error || plan.cellPlans || plan.perLine) return plan
  const lines = [...cal.legs, ...plan.lines]
  const waypoints = [...cal.legs.flat(), ...plan.waypoints]
  const { pathLengthM, flightTimeS } = stripRouteStats(waypoints, {
    speed,
    lineCount: lines.length,
    lineChangeS,
    lines,
  })
  const legsM = cal.legs.reduce((s, l) => s + turf.distance(l[0], l[1], { units: 'meters' }), 0)
  return {
    ...plan,
    lines,
    waypoints,
    calLines: cal.legs.length,
    calRaiseM: cal.raiseM,
    ...(Number.isInteger(plan.tieStartLine)
      ? { tieStartLine: plan.tieStartLine + cal.legs.length }
      : {}),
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
 * @param {{lines: number[][][], tieStartLine?: number, calLines?: number}|null} plan
 * Cada entrada traz ainda a linha do plano a que corresponde (`planLine`,
 * a mesma nas repetições) e o tipo: `line`, `control` (linha de
 * controlo) ou `repeat` (uma linha já voada num voo anterior — a
 * sobreposição entre voos ou a linha de referência).
 * @param {{blocks?: Array<{id: number, lines: number[][][], controlFrom?: number|null,
 *   controlPlanLines?: number[]|null}>|null,
 *   flightLabels?: Record<string, string>|null, overshootM?: number, mission?: string,
 *   kmz?: string, kmzByBlock?: Record<string, string>|null, heightM?: number|null,
 *   calHeightM?: number|null, speed?: number|null}} [opts]
 * @returns {Array<{line: number, planLine: number, type: string, flight: string, startLon: number, startLat: number,
 *   endLon: number, endLat: number, bearingDeg: number, flownM: number, usefulM: number,
 *   mission: string, kmz: string, heightAglM: number|null, speedMs: number|null}>}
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
  } = {},
) {
  const groups =
    Array.isArray(blocks) && blocks.length > 0
      ? blocks.map((b) => ({
          flight: flightLabels?.[b.id] ?? String(b.id),
          kmz: kmzByBlock?.[b.id] ?? '',
          lines: b.lines ?? [],
          controlFrom: b.controlFrom ?? null,
          controlPlanLines: b.controlPlanLines ?? null,
        }))
      : [{ flight: '1', kmz, lines: plan?.lines ?? [], controlFrom: null, controlPlanLines: null }]
  const o = Number.isFinite(overshootM) && overshootM > 0 ? overshootM : 0
  const rows = []
  const planLines = plan?.lines ?? []
  const tieFrom = Number.isInteger(plan?.tieStartLine) ? plan.tieStartLine : Infinity
  const calLines = plan?.calLines > 0 ? plan.calLines : 0
  const seen = new Set()
  for (const g of groups) {
    g.lines.forEach((seg, i) => {
      // troço de uma linha de controlo voado neste voo (splitIntoBlocks)
      const own = g.controlFrom != null ? g.controlPlanLines?.[i - g.controlFrom] : undefined
      const at = own ?? planLines.indexOf(seg)
      const planLine = at >= 0 ? at + 1 : rows.length + 1
      const type =
        own == null && at >= 0 && at < calLines
          ? 'calibration'
          : own != null
            ? 'control'
            : seen.has(planLine)
              ? 'repeat'
              : at >= tieFrom
                ? 'control'
                : 'line'
      seen.add(planLine)
      const a = seg[0]
      const b = seg[seg.length - 1]
      const flownM = turf.distance(a, b, { units: 'meters' })
      // o núcleo: a linha encurtada do prolongamento nos dois extremos (os
      // lados do voo de calibração não têm prolongamento)
      const cut = type !== 'calibration' && flownM > 2 * o ? o : 0
      const f = flownM > 0 ? cut / flownM : 0
      const start = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
      const end = [b[0] + (a[0] - b[0]) * f, b[1] + (a[1] - b[1]) * f]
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
        heightAglM: type === 'calibration' && Number.isFinite(calHeightM) ? calHeightM : heightM,
        speedMs: speed,
      })
    })
  }
  return rows
}

/**
 * A tabela das linhas em CSV (separador vírgula, ponto decimal, UTF-8 com
 * cabeçalho): coordenadas em graus WGS84 com 7 casas (cerca de 1 cm), rumo
 * e comprimentos com uma casa.
 * @param {ReturnType<typeof lineTable>} rows
 */
export function lineTableCsv(rows) {
  const head =
    'line,plan_line,type,flight,start_lon,start_lat,end_lon,end_lat,bearing_deg,flown_m,useful_m,mission,kmz,height_agl_m,speed_ms'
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
      r.bearingDeg.toFixed(1),
      r.flownM.toFixed(1),
      r.usefulM.toFixed(1),
      esc(String(r.mission ?? '')),
      esc(String(r.kmz ?? '')),
      num(r.heightAglM),
      num(r.speedMs),
    ].join(','),
  )
  return [head, ...body].join('\n') + '\n'
}

/**
 * Cruzamentos de cada linha do levantamento com as linhas de controlo, a
 * partir da tabela das linhas (lineTable): quantas linhas de controlo
 * distintas cruzam o troço útil de cada linha. O nivelamento precisa de
 * duas por linha (uma fixa o nível, a segunda dá a deriva); as linhas
 * curtas dos cantos de uma área que não é rectangular ficam com menos.
 * Uma linha voada em mais de um voo conta uma vez, pelo melhor dos voos.
 * @param {Array<{planLine: number, type: string, startLon: number, startLat: number,
 *   endLon: number, endLat: number}>} rows
 * @returns {{lines: number, under: number, byLine: Record<number, number>}}
 */
export function controlCrossings(rows, endMarginM = CONTROL_END_MARGIN_M) {
  const control = rows.filter((r) => r.type === 'control')
  /** @type {Record<number, number>} */
  const byLine = {}
  const cross = (ax, ay, bx, by) => ax * by - ay * bx
  for (const r of rows) {
    if (r.type !== 'line' && r.type !== 'repeat') continue
    const kx = metersPerDegLon(r.startLat)
    const xy = (lon, lat) => [(lon - r.startLon) * kx, (lat - r.startLat) * M_PER_DEG_LAT]
    const d = xy(r.endLon, r.endLat)
    // um cruzamento a menos de endMarginM do extremo útil não conta
    const len = Math.hypot(d[0], d[1])
    const m = len > 0 ? Math.min(0.5, endMarginM / len) : 0.5
    const hit = new Set()
    for (const c of control) {
      const p = xy(c.startLon, c.startLat)
      const q = xy(c.endLon, c.endLat)
      const e = [q[0] - p[0], q[1] - p[1]]
      const den = cross(d[0], d[1], e[0], e[1])
      if (Math.abs(den) < 1e-9) continue
      const s = cross(p[0], p[1], e[0], e[1]) / den
      const t = cross(p[0], p[1], d[0], d[1]) / den
      if (s >= m - 1e-9 && s <= 1 - m + 1e-9 && t >= 0 && t <= 1) hit.add(c.planLine)
    }
    byLine[r.planLine] = Math.max(byLine[r.planLine] ?? 0, hit.size)
  }
  const counts = Object.values(byLine)
  return { lines: counts.length, under: counts.filter((n) => n < 2).length, byLine }
}
