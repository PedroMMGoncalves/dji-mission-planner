import * as turf from '@turf/turf'
import { sensorCaps } from '../data/sensorTypes.js'
import { missingRows } from './rowGaps.js'
import { countLeaving, findRegions, routeRegions } from './sweepRoute.js'
import { M_PER_DEG_LAT, metersPerDegLon } from './units.js'

/**
 * Utilitários geoespaciais do planeador de missões.
 *
 * Convenções:
 *  - "ring" = anel aberto de um polígono: [[lon, lat], ...] sem repetir o 1.º vértice.
 *  - Ângulos de linhas de voo e orientações são azimutes: graus a partir do
 *    Norte, no sentido horário (0° = linhas Norte-Sul, 90° = linhas Este-Oeste).
 *  - Todas as distâncias em metros; coordenadas em WGS84 (EPSG:4326).
 */

const MAX_LINES = 2500 // trava de segurança contra espaçamentos minúsculos
const MIN_SEGMENT_M = 1 // segmentos mais curtos que isto são descartados

/*
 * CALIBRAÇÃO COM LOGS DE VOO (E3.3 — prevista para setembro de 2026).
 * Os logs reais devem produzir três valores medidos; cada um tem UM sítio
 * onde encaixa, para a calibração ser entrada de dados e não arqueologia:
 *
 * 1. TEMPO DE VIRAGEM medido (s/inversão): mediana de
 *    (tempo entre o fim de uma faixa e o início da seguinte) − (distância
 *    da ligação ÷ velocidade), sobre missões de grelha reais.
 *    → substitui TURN_ACCEL_MS2 abaixo (afecta tempo estimado, blocos por
 *      bateria e squareSideForBattery). PRÉ-CALIBRADO contra o DJI Pilot 2,
 *      não contra voo medido: ver a nota de turnCostS.
 *
 * 2. TEMPO ÚTIL por conjunto de baterias (min): tempo de motor ligado até
 *    aterrar com a reserva habitual (15-20 %), por aeronave e tipo de
 *    bateria (M300 TB60/TB65, M3E, M4T), com vento típico.
 *    → entra pela interface: Configuração > equipamento (por tipo de
 *      bateria, guardado no browser) e, para o dia, o «Tempo útil por voo»
 *      da missão. Os valores por omissão estão em src/mission/equipment.js
 *      (PRESETS).
 *
 * 3. VELOCIDADE EFECTIVA em faixa (m/s): distância de faixa voada ÷ tempo
 *    em faixa, comparada com a velocidade programada. Se a razão medida
 *    for estável e < 1 (aceleração/desaceleração nos extremos), aplica-se
 *    como factor multiplicativo à velocidade nos DOIS modelos de tempo:
 *    flightTimeS em generateFlightLines e o `v` de splitIntoBlocks /
 *    squareSideForBattery. Overshoot (T2.2) reduz este efeito — medir com
 *    e sem overshoot se possível.
 *
 * Registar no commit de calibração: datas dos voos, combinação, nº de
 * faixas analisadas e os três valores com dispersão.
 */
/*
 * CUSTO DE VIRAGEM. Uma inversão de sentido no topo de uma faixa custa o
 * tempo de travar até zero e voltar à velocidade de cruzeiro, e portanto
 * cresce com a velocidade — não é a constante de 3 s que aqui esteve até
 * agora, certa apenas perto dos 5 m/s e optimista acima disso.
 *
 * O valor da aceleração vem de 72 missões nadir reais exportadas pelo DJI
 * Pilot 2 (M300 RTK, ~1344 faixas, 2023-2026): ajustando
 * `duração = L₃D/v + n·(v/a)` ao `wpml:duration` que o Pilot 2 escreve,
 * a = 1,71 m/s², com erro RMS de 1,9 % contra 5,2 % do modelo constante.
 * O ajuste é estável (a entre 1,61 e 1,75 m/s²) em 20 variantes do critério
 * que conta as faixas.
 *
 * ATENÇÃO: isto alinha-nos com a PREVISÃO do Pilot 2, não com voo medido —
 * o `wpml:duration` é o modelo da DJI, não um cronómetro. Continua a valer
 * a calibração 1 acima, com logs reais.
 */
export const TURN_ACCEL_MS2 = 1.7

/** Custo de uma inversão de sentido (s) à velocidade `speed` (m/s). */
export function turnCostS(speed) {
  return speed > 0 ? speed / TURN_ACCEL_MS2 : 0
}

/**
 * Comprimento de uma rota (m). Os waypoints são `[lon, lat]` ou
 * `[lon, lat, alturaRelativa]`; quando as alturas existem (seguimento de
 * terreno) o comprimento é o 3D, que é o que o Pilot 2 escreve em
 * `wpml:distance`. Só com a horizontal a rota sai curta até ~2 % em terreno
 * acidentado, e o erro é sempre optimista: subestima tempo e baterias.
 */
export function routeLengthM(waypoints) {
  let total = 0
  for (let i = 1; i < waypoints.length; i++) {
    const a = waypoints[i - 1]
    const b = waypoints[i]
    const d = turf.distance([a[0], a[1]], [b[0], b[1]], { units: 'meters' })
    const dz = Number.isFinite(a[2]) && Number.isFinite(b[2]) ? b[2] - a[2] : 0
    total += dz === 0 ? d : Math.hypot(d, dz)
  }
  return total
}

/**
 * Comprimento e tempo de uma rota, com `turns` inversões de sentido. Uma
 * serpentina de n faixas tem n−1 inversões (a primeira faixa não tem
 * viragem antes).
 */
export function routeStats(waypoints, { speed, turns = 0 }) {
  const pathLengthM = routeLengthM(waypoints)
  return {
    pathLengthM,
    flightTimeS: speed > 0 ? pathLengthM / speed + Math.max(0, turns) * turnCostS(speed) : null,
  }
}

/**
 * Custo de `count` paragens intermédias (s). Uma inversão são duas paragens
 * (fim da faixa, fim da ligação), pelo que cada uma custa metade de
 * turnCostS. DEDUZIDO da calibração das inversões, não medido: trocar pelo
 * valor do registo de voo quando o houver (METODOS §16).
 */
export function stopCostS(count, speed) {
  return count > 0 ? (count * turnCostS(speed)) / 2 : 0
}

/** Paragens que não são cantos: tudo menos o primeiro e o último de cada grupo. */
export function intermediateStops(perLine) {
  return perLine.reduce((s, n) => s + Math.max(0, n - 2), 0)
}

/**
 * Paragens intermédias de uma faixa de `n` waypoints: todas com 'all'; com
 * 'marks' (a L3, #77), as duas do início e do fim útil, como no Pilot 2 —
 * os vértices do relevo passam-se sem parar; nenhuma com 'corners'.
 */
export function lineStops(n, policy) {
  const inner = Math.max(0, n - 2)
  if (policy === 'all') return inner
  if (policy === 'marks') return Math.min(2, inner)
  return 0
}

/**
 * Comprimento e tempo de uma rota de faixas: deslocamento, n−1 inversões e,
 * com `waypointStops` 'all', as paragens nos pontos intermédios (com
 * 'marks', as duas do troço útil de cada faixa, lineStops). Sem
 * `perLine`, duas por faixa. Em 'corners' é exactamente routeStats.
 */
export function stripRouteStats(
  waypoints,
  {
    speed,
    lineCount,
    perLine = null,
    waypointStops = 'corners',
    lineChangeS = null,
    lines = null,
    // as acções por waypoint da rota: as calibrações da L3 a meio das linhas
    perWaypoint = null,
  },
) {
  // modelo medido (magnetómetro): o tempo nas linhas mais um tempo fixo por
  // mudança de linha, que já inclui a ligação (measuredLinesTimeS)
  if (Number.isFinite(lineChangeS) && Array.isArray(lines)) {
    return {
      pathLengthM: routeLengthM(waypoints),
      flightTimeS: measuredLinesTimeS(lines, { speed, lineChangeS }),
    }
  }
  const base = routeStats(waypoints, { speed, turns: lineCount - 1 })
  if ((waypointStops !== 'all' && waypointStops !== 'marks') || base.flightTimeS == null)
    return base
  const n = (perLine ?? Array(lineCount).fill(2)).reduce(
    (s, k) => s + lineStops(k, waypointStops),
    0,
  )
  return {
    ...base,
    flightTimeS: base.flightTimeS + stopCostS(n, speed) + lineCalibrationsS(perWaypoint, speed),
  }
}

/** Distância (m) da ida e volta de uma calibração do IMU a meio de uma linha. */
export const LINE_CALIBRATION_M = 30

/**
 * Tempo das calibrações do IMU a meio das linhas (a L3, #156): em cada uma, a
 * paragem e uma ida e volta de LINE_CALIBRATION_M (calibrationS,
 * src/mission/pointCloud.js, com uma passagem).
 * @param {any[]|null|undefined} perWaypoint
 * @param {number} speed
 * @param {number} [from]
 * @param {number} [to]
 */
export function lineCalibrationsS(perWaypoint, speed, from = 0, to = Infinity) {
  if (!Array.isArray(perWaypoint) || !(speed > 0)) return 0
  let n = 0
  perWaypoint.forEach((m, i) => {
    if (i >= from && i < to && m?.pointCloud === 'calibrate') n += 1
  })
  return n * (stopCostS(1, speed) + (2 * LINE_CALIBRATION_M) / speed + 2 * turnCostS(speed))
}

/**
 * MODELO DE TEMPO MEDIDO. Para sensores voados com curvas coordenadas no
 * fim das linhas (o magnetómetro), o tempo de uma rota de `n` linhas é
 *   t = Σ comprimento das linhas / v + (n − 1) · lineChangeS
 * em que `lineChangeS` é o tempo MEDIDO entre o fim de uma linha e o início
 * da seguinte, ligação incluída — e por isso as ligações não entram pela
 * distância, ao contrário do modelo das inversões com paragem (turnCostS).
 * O comprimento de cada linha é o voado, com o prolongamento.
 *
 * Uma ligação comprida (a travessia de uma zona de exclusão, a ida para
 * uma linha de controlo ou de referência) não cabe nesse tempo medido
 * entre linhas vizinhas: o que passa de lineChangeS · v / 2 metros conta à
 * velocidade de cruzeiro, por cima. É uma estimativa por excesso, sem
 * medição própria.
 *
 * O tempo medido é o de uma inversão de sentido (a linha seguinte voa-se
 * ao contrário). Uma mudança de direcção sem inversão (até 135°: a entrada
 * numa linha de controlo, os cantos do voo de calibração) conta metade,
 * também sem medição própria.
 *
 * Origem do valor de omissão (41 s): um levantamento com o SENSYS MagDrone
 * R3 num M300 RTK a 10 m/s, linhas a 50 m, prolongamento de 20 m e curvas
 * coordenadas (Dezembro de 2026): 18 mudanças de linha entre 40 e 43 s.
 * Uma só área, uma só velocidade e um só espaçamento: ordem de grandeza.
 * @param {number[][][]} lines faixas [[lon, lat], [lon, lat]]
 * @param {{speed: number, lineChangeS: number}} opts
 * @returns {number|null} segundos, ou null sem velocidade
 */
/**
 * Trânsito de um voo fora da rota (m): da base ao início da primeira linha
 * e do fim da última de volta à base. A base é, entre as marcadas, a que
 * depois fica com o voo (flightBase); sem bases, o próprio centro (a base a
 * meio do voo, que é onde costuma ficar; #94).
 * @param {number[][][]} lines linhas do voo, pela ordem de voo
 * @param {Array<number[]|{point: number[], radiusM: number}|null>|null} [bases] as
 *   bases marcadas: [lon, lat], ou com o raio da zona (measuredBases)
 * @returns {number}
 */
export function selfTransitM(lines, bases = null) {
  if (!Array.isArray(lines) || lines.length === 0) return 0
  const last = lines[lines.length - 1]
  const there = (p) => shortDistM(p, lines[0][0]) + shortDistM(last[last.length - 1], p)
  const base = flightBase(lines, bases)
  if (base) return there(base.point)
  let lon = 0
  let lat = 0
  for (const s of lines) {
    lon += s[0][0] + s[s.length - 1][0]
    lat += s[0][1] + s[s.length - 1][1]
  }
  return there([lon / (2 * lines.length), lat / (2 * lines.length)])
}

/**
 * A base de um voo entre as marcadas: a que tem o ponto mais afastado do voo
 * mais perto, com o raio da zona, como a disposição das bases escolhe
 * (assignBlocksToBases). Pelo centro do voo, o corte contava por vezes uma base
 * e o preflight outra, e o voo passava do tempo útil (#199). Null sem bases.
 * @param {number[][][]} lines
 * @param {Array<number[]|{point: number[], radiusM: number}|null>|null} bases
 * @returns {{point: number[], radiusM: number}|null}
 */
export function flightBase(lines, bases) {
  const list = (bases ?? []).flatMap((b) =>
    Array.isArray(b) ? [{ point: b, radiusM: 0 }] : Array.isArray(b?.point) ? [b] : [],
  )
  if (list.length < 2) return list[0] ?? null
  let base = null
  let best = Infinity
  for (const b of list) {
    let far = 0
    for (const s of lines)
      far = Math.max(far, shortDistM(b.point, s[0]), shortDistM(b.point, s[s.length - 1]))
    if (far + b.radiusM < best) {
      best = far + b.radiusM
      base = b
    }
  }
  return base
}

/**
 * Distância (m) entre dois pontos a poucos quilómetros, no plano local à
 * latitude média: a menos de 1 ppm da esfera, e dez vezes mais rápida do que
 * o turf — a divisão em voos mede centenas de milhares de ligações (#146).
 */
export function shortDistM(p, q) {
  const kx = metersPerDegLon((p[1] + q[1]) / 2)
  return Math.hypot((q[0] - p[0]) * kx, (q[1] - p[1]) * M_PER_DEG_LAT)
}

/** Rumo (graus) de uma linha curta, no mesmo plano local. */
function shortBearingDeg(p, q) {
  const kx = metersPerDegLon((p[1] + q[1]) / 2)
  return (Math.atan2((q[0] - p[0]) * kx, (q[1] - p[1]) * M_PER_DEG_LAT) * 180) / Math.PI
}

export function measuredLinesTimeS(lines, { speed, lineChangeS }) {
  if (!(speed > 0)) return null
  const changeS = Math.max(0, lineChangeS)
  const freeM = (changeS * speed) / 2
  let lenM = 0
  let longM = 0
  let changes = 0
  lines.forEach((seg, i) => {
    lenM += shortDistM(seg[0], seg[seg.length - 1])
    if (i === 0) return
    const prev = lines[i - 1]
    const linkM = shortDistM(prev[prev.length - 1], seg[0])
    if (linkM > freeM) longM += linkM - freeM
    const turn = Math.abs(
      ((shortBearingDeg(seg[0], seg[seg.length - 1]) -
        shortBearingDeg(prev[0], prev[prev.length - 1]) +
        540) %
        360) -
        180,
    )
    changes += turn > 135 ? 1 : 0.5
  })
  return (lenM + longM) / speed + changes * changeS
}

/**
 * Translada um anel (ou lista de anéis) por um deslocamento em graus.
 * Usado para mover a área inteira — anel, buracos e células da grelha —
 * sem tocar na forma.
 */
export function translateRing(ring, dLon, dLat) {
  if (!Array.isArray(ring)) return ring
  return ring.map(([lon, lat]) => [lon + dLon, lat + dLat])
}

/** Fecha um anel aberto e devolve um Feature<Polygon> do Turf. */
export function ringToPolygon(ring, holes = null) {
  const rings = [[...ring, ring[0]]]
  for (const h of holes ?? []) if (Array.isArray(h) && h.length >= 3) rings.push([...h, h[0]])
  return turf.polygon(rings)
}

/**
 * Normalises the selected payload into a single "sensor" object:
 * { type: 'camera'|'lidar', sensorWidth, sensorHeight, focalLength, imageWidth, fov }
 * Catalog payloads carry their own optics/beam geometry; the CUSTOM payload
 * (type 'custom') reads them from the user-edited customSensor instead. A
 * lidar payload flies with its working FOV (effectiveFov) when one is set.
 */
export function resolveSensor(payload, customSensor) {
  if (payload.type === 'camera') {
    return {
      type: 'camera',
      sensorWidth: payload.sensorWidth,
      sensorHeight: payload.sensorHeight,
      focalLength: payload.focalLength,
      imageWidth: payload.imageWidth,
    }
  }
  if (payload.type === 'lidar') {
    // um LiDAR que grava a nuvem de pontos (a L3) leva a calibração do IMU,
    // que muda a forma da rota e o tempo de cada voo (sensorParams)
    return payload.pointCloud
      ? {
          type: 'lidar',
          fov: payload.effectiveFov ?? payload.fov,
          pointCloud: {
            imuCalibration: payload.imuCalibration !== false,
            calibration: payload.acquisition?.wpml?.calibration ?? null,
            lineExtensionM: payload.acquisition?.wpml?.lineExtensionM ?? 0,
          },
        }
      : { type: 'lidar', fov: payload.effectiveFov ?? payload.fov }
  }
  // sem óptica nem feixe: as linhas espaçam-se à mão
  if (sensorCaps(payload.type).noOptics) return { type: payload.type }
  if (customSensor.mode === 'lidar') {
    return { type: 'lidar', fov: customSensor.fov }
  }
  return {
    type: 'camera',
    sensorWidth: customSensor.sensorWidth,
    sensorHeight: customSensor.sensorHeight,
    focalLength: customSensor.focalLength,
    imageWidth: customSensor.imageWidth,
  }
}

/**
 * Pegada no chão (footprint) a uma dada altitude AGL.
 *
 * Câmara (modelo pin-hole):
 *   largura no chão = altitude × (dimensão do sensor / distância focal)
 *   - across = transversal à direção de voo (usa a largura do sensor)
 *   - along  = na direção de voo (usa a altura do sensor)
 *
 * LiDAR (por FOV): faixa = 2 × altitude × tan(FOV/2); não existe "along".
 */
export function computeFootprint(sensor, altitude) {
  // um sensor geofísico não tem pegada: o espaçamento é o escrito pelo operador
  if (sensorCaps(sensor.type).noOptics) return { across: null, along: null }
  if (sensor.type === 'lidar') {
    const fovRad = (sensor.fov * Math.PI) / 180
    return { across: 2 * altitude * Math.tan(fovRad / 2), along: null }
  }
  return {
    across: (altitude * sensor.sensorWidth) / sensor.focalLength,
    along: (altitude * sensor.sensorHeight) / sensor.focalLength,
  }
}

/**
 * GSD em cm/píxel (apenas câmaras). Com gimbal oblíquo o alcance ao centro
 * do quadro é o inclinado — altitude / sin(|pitch|) — pelo que a −60° o GSD
 * real é ~15% pior do que o nadir (R2.4). Abaixo de 20° de |pitch| o
 * conceito de GSD deixa de ser útil (quase-horizonte): devolve null e a
 * interface mostra n/a. O espaçamento e o intervalo de disparo continuam
 * nadir-based — decisão deliberada, documentada no cálculo do espaçamento.
 */
export function computeGSD(sensor, altitude, gimbalPitchDeg = -90) {
  if (sensor.type !== 'camera' || !sensor.imageWidth) return null
  const absPitch = Math.abs(gimbalPitchDeg)
  if (absPitch < 20) return null
  const slantRange = altitude / Math.sin((Math.min(90, absPitch) * Math.PI) / 180)
  return (sensor.sensorWidth * slantRange * 100) / (sensor.focalLength * sensor.imageWidth)
}

/** Distância entre faixas a partir da pegada transversal e da sobreposição lateral. */
export function lineSpacing(footprintAcross, sideOverlapPct) {
  return footprintAcross * (1 - sideOverlapPct / 100)
}

/**
 * LiDAR ground point density (T2.1), pts/m2:
 *   density = PRR / (speed x swath)
 * Use the single-return PRR as a conservative figure — multi-echo returns
 * raise it. In the side-overlap band two adjacent passes cover the same
 * ground, doubling the density. Returns { single, overlap } or null when
 * any input is missing/non-positive.
 *
 * `passes`: as grelhas voadas (lidarPasses): a média soma-as todas (#176), e
 * `minimum` é uma passagem de cada uma, o menos que um ponto do chão leva.
 */
export function lidarPointDensity({ prr, speed, swathM, spacingM = null, passes = 1 }) {
  if (!(prr > 0) || !(speed > 0) || !(swathM > 0)) return null
  const single = prr / (speed * swathM)
  // a média da área é PRR / (v · espaçamento): cada ponto do chão é varrido
  // por faixa/espaçamento passagens (M2-G11: a «dupla» entre parênteses só
  // coincide com a média a 50 % de sobreposição)
  const mean =
    Number.isFinite(spacingM) && spacingM > 0 ? (passes * prr) / (speed * spacingM) : null
  return { single, overlap: 2 * single, mean, minimum: passes * single }
}

/**
 * O intervalo de `minimum` sobre o relevo, [menor, maior] em pts/m², com a
 * faixa mais estreita e a mais larga medidas nele (`swathM`, lidarCoverage):
 * num vale a faixa abre e cada passagem rende menos. A média não entra: é a
 * mesma a qualquer altura. null sem faixas medidas.
 */
export function lidarMinimumRange({ prr, speed, swathM, params }) {
  if (!(swathM?.[0] > 0)) return null
  const at = (m) => lidarPointDensity({ prr, speed, swathM: m, passes: lidarPasses(params) })
  const [low, high] = [at(swathM[1]), at(swathM[0])]
  return low && high ? [low.minimum, high.minimum] : null
}

/**
 * Quantas vezes o LiDAR passa sobre a área: a dupla grelha são duas, e a
 * passagem nadir é uma terceira igual à primeira — o feixe aponta sempre a
 * pique, e o que ela dá são mais pontos.
 */
export const lidarPasses = (params) => (params?.crosshatch ? (params.includeNadir ? 3 : 2) : 1)

/** Distância entre disparos a partir da pegada longitudinal e da sobreposição frontal. */
export function photoInterval(footprintAlong, frontOverlapPct) {
  if (footprintAlong == null) return null
  return footprintAlong * (1 - frontOverlapPct / 100)
}

/**
 * Validação topológica com turf.kinks: detecta auto-intersecções.
 * Devolve { valid, kinks: [[lon,lat], ...] }.
 */
export function validateRing(ring, holes = null) {
  if (!ring || ring.length < 3) return { valid: false, kinks: [] }
  try {
    const kinks = turf.kinks(ringToPolygon(ring, holes))
    return {
      valid: kinks.features.length === 0,
      kinks: kinks.features.map((f) => f.geometry.coordinates),
    }
  } catch {
    return { valid: false, kinks: [] }
  }
}

/**
 * Modo Ponto Central (Âncora): gera um retângulo perfeito centrado em
 * `center`, com `lengthM` ao longo do azimute `orientationDeg` e `widthM`
 * perpendicular. Construído em coordenadas locais (metros) e rodado com
 * turf.transformRotate em torno do centro.
 */
export function rectangleFromAnchor(center, lengthM, widthM, orientationDeg) {
  return rotatedRect(center, -lengthM / 2, -widthM / 2, lengthM / 2, widthM / 2, orientationDeg)
}

/**
 * Rectângulo [x0, y0]–[x1, y1] em metros à volta de `center` (x ao longo do
 * azimute 90°, y para norte), rodado para o azimute `orientationDeg`, em
 * lon/lat. A rotação é feita em METROS no referencial local: rodar em graus
 * com o `transformRotate` esférico do turf, misturado com o referencial
 * plano, dava 498,7 × 504,1 m a um pedido de 500 × 500 (M2-G8).
 */
function rotatedRect(center, x0, y0, x1, y1, orientationDeg) {
  const [lon, lat] = center
  const mLon = metersPerDegLon(lat)
  const phi = ((90 - orientationDeg) * Math.PI) / 180
  const c = Math.cos(phi)
  const s = Math.sin(phi)
  return [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ].map(([x, y]) => [lon + (x * c - y * s) / mLon, lat + (x * s + y * c) / M_PER_DEG_LAT])
}

/**
 * Grelha de blocos: replica o retângulo/quadrado da âncora em `cols` colunas
 * (ao longo do azimute de orientação) × `rows` linhas (perpendicular),
 * centrada no ponto âncora. As células vêm em ordem serpenteante (linha a
 * linha, invertendo o sentido das colunas) para minimizar o reposicionamento
 * entre blocos consecutivos — cada célula é um bloco de voo independente.
 *
 * Devolve { outline, cells }: anel exterior + anéis das células, por ordem de voo.
 */
export function gridFromAnchor(center, lengthM, widthM, orientationDeg, cols, rows) {
  const totalL = lengthM * cols
  const totalW = widthM * rows

  const cells = []
  for (let r = 0; r < rows; r++) {
    const colIdx = Array.from({ length: cols }, (_, c) => c)
    if (r % 2 === 1) colIdx.reverse()
    for (const c of colIdx) {
      const x0 = -totalL / 2 + c * lengthM
      const y0 = -totalW / 2 + r * widthM
      cells.push(rotatedRect(center, x0, y0, x0 + lengthM, y0 + widthM, orientationDeg))
    }
  }

  return {
    outline: rotatedRect(center, -totalL / 2, -totalW / 2, totalL / 2, totalW / 2, orientationDeg),
    cells,
  }
}

/**
 * A área de uma âncora: o rectângulo, ou a grelha com as suas células (null com
 * uma só). null sem centro ou sem lados.
 * @param {any} anchor
 * @returns {{ring: number[][], cells: number[][][]|null}|null}
 */
export function anchorArea(anchor) {
  const { center, length, width, orientation } = anchor ?? {}
  if (!center || !(length > 0) || !(width > 0)) return null
  const cols = Math.max(1, Math.round(anchor.cols))
  const rows = Math.max(1, Math.round(anchor.rows))
  if (!(cols * rows > 1))
    return { ring: rectangleFromAnchor(center, length, width, orientation), cells: null }
  const grid = gridFromAnchor(center, length, width, orientation, cols, rows)
  return { ring: grid.outline, cells: grid.cells }
}

const MAX_TILES = 400 // trava contra mosaicos com células minúsculas

/**
 * Coeficientes do tempo de voo de uma célula de área A e extensão W, com k
 * passagens:  t = k·(a·A + b·W + c) + ta·A + tb·W + tc.
 * Por passagem: A/s de faixas à velocidade v (com as paragens, se as há), as
 * ligações, o prolongamento e uma mudança de linha por faixa. Os termos t*
 * são as linhas perpendiculares, voadas uma só vez: a fiada de amarração
 * (uma, a meio, com a ligação de ~W/2) ou, com `tieEveryM`, as linhas de
 * controlo de um levantamento geofísico (W/T + 1 linhas de W mais o
 * prolongamento e a margem para lá do último cruzamento).
 * `lineChangeS`: o tempo medido por mudança de linha (magnetómetro); sem
 * ele, o custo de uma inversão com paragem. Com o modelo das inversões numa
 * célula de magnetómetro, os voos saíam a 108–182 % do tempo útil (#117).
 */
export function cellTimeCoeffs({
  speed,
  spacingM,
  stopEveryM = 0,
  overshootM = 0,
  tieLine = false,
  tieEveryM = null,
  lineChangeS = null,
}) {
  const v = speed > 0 ? speed : 10
  const s = Math.max(1, spacingM)
  const o = Number.isFinite(overshootM) && overshootM > 0 ? overshootM : 0
  const turnS = Number.isFinite(lineChangeS) && lineChangeS > 0 ? lineChangeS : turnCostS(v)
  const a = 1 / (s * v) + (stopEveryM > 0 ? stopCostS(1, v) / (s * stopEveryM) : 0)
  const b = 2 / v + turnS / s + (2 * o) / (s * v)
  const c = turnS
  if (Number.isFinite(tieEveryM) && tieEveryM > 0) {
    const e = 2 * o + 2 * CONTROL_PAD_M
    return {
      a,
      b,
      c,
      ta: 1 / (tieEveryM * v),
      tb: e / (tieEveryM * v) + turnS / tieEveryM + 1 / v,
      tc: e / v + turnS,
    }
  }
  return { a, b, c, ta: 0, tb: tieLine ? 1.5 / v : 0, tc: tieLine ? (2 * o) / v + turnS : 0 }
}

/**
 * Lado do quadrado que uma bateria consegue voar.
 *
 * Modelo de tempo para um quadrado de lado L com espaçamento s e velocidade v:
 *   nº de faixas   n ≈ L/s + 1
 *   distância      ≈ n·L (faixas) + (n−1)·s (ligações) ≈ L²/s + L + …
 *   tempo          ≈ (L²/s + 2L)/v + n·turnCostS(v)
 * Igualando ao tempo útil T = bateria × (1 − reserva) − trânsito e resolvendo
 * o polinómio quadrático em L:  (1/(s·v))·L² + (1/v + 2/v + T_turn/s)·L … → L.
 * O resultado é limitado por `maxSideM` (ex.: 500 m para conforto VLOS) e
 * arredondado para baixo à dezena de metros.
 */
export function squareSideForBattery({
  batteryMin,
  reservePct = 0, // a aplicação passa o tempo útil, já sem a reserva
  speed,
  spacingM,
  transitS = 0,
  maxSideM = 500,
  passes = 1, // 2 = dupla grelha (crosshatch): o bloco é voado nas duas direções
  // Paragem a cada `stopEveryM` metros ao longo da faixa (foto por waypoint
  // com paragem em todos); 0 = só nos cantos
  stopEveryM = 0,
  // O que a célula voa além do quadrado (M2-G1 da revisão da matemática):
  // cada faixa prolongada `overshootM` para cada lado, a fiada de amarração
  // (uma faixa a meio, perpendicular, só na primeira grelha, com a ligação
  // de ~L/2) e a margem, que alarga a célula bufferPct/100·L/2 de cada lado
  // (bufferDistanceMeters). Sem os contar, um bloco «cheio» com
  // prolongamento de 30 m e fiada voava 112 % do tempo útil.
  overshootM = 0,
  tieLine = false,
  bufferPct = 0,
  // margem em metros do contorno (planArea/useAreaGeometry): cada célula é
  // alargada bufferM de cada lado; tem prioridade sobre bufferPct
  bufferM = null,
  // magnetómetro (#117): linhas de controlo a cada tieEveryM, o tempo medido
  // por mudança de linha e o tempo fixo de cada voo (descolagem e aterragem)
  tieEveryM = null,
  lineChangeS = null,
  fixedS = 0,
}) {
  const k = Math.max(1, passes)
  // o lado voado L' é o do quadrado alargado pela margem; o lado do mosaico
  // é L = L' − 2·bufferM (ou L'/f com a margem em % do lado)
  const bM = Number.isFinite(bufferM) && bufferM > 0 ? bufferM : null
  const f = 1 + (Number.isFinite(bufferPct) && bufferPct > 0 ? bufferPct : 0) / 100
  const fixed = Number.isFinite(fixedS) && fixedS > 0 ? fixedS : 0
  const useful = Math.max(60 * k, batteryMin * 60 * (1 - reservePct / 100) - transitS - fixed)
  // por passagem: L'/s faixas de L' + 2o com L'/e paragens cada (o termo em
  // L'²), as ligações e as viragens (L'), mais uma viragem; a fiada ou as
  // linhas de controlo, uma só vez (cellTimeCoeffs)
  const q = cellTimeCoeffs({
    speed,
    spacingM,
    stopEveryM,
    overshootM,
    tieLine,
    tieEveryM,
    lineChangeS,
  })
  const A = k * q.a + q.ta
  const B = k * q.b + q.tb
  const C = k * q.c + q.tc - useful
  const Lp = (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A)
  const capped = Math.min(bM != null ? Lp - 2 * bM : Lp / f, Math.max(100, maxSideM))
  return Math.max(50, Math.floor(capped / 10) * 10)
}

/**
 * Tempo de voo (s) de um quadrado de lado `sideM` com o modelo de
 * squareSideForBattery, invertido: para a dica da grelha dizer «≈ N min com
 * os parâmetros actuais» em vez de «≈ 1 bateria» (M3-U20: um quadrado de
 * 250 m dura 3 min no M3E e 6 no P1, contra 25-32 min úteis).
 * @param {number} sideM lado do quadrado do mosaico
 * @param {Omit<Parameters<typeof squareSideForBattery>[0], 'batteryMin'>} opts os mesmos de
 *   squareSideForBattery, menos a bateria
 */
export function squareFlightTimeS(
  sideM,
  {
    speed,
    spacingM,
    passes = 1,
    stopEveryM = 0,
    overshootM = 0,
    tieLine = false,
    bufferPct = 0,
    bufferM = null,
    tieEveryM = null,
    lineChangeS = null,
  },
) {
  if (!(sideM > 0)) return 0
  const k = Math.max(1, passes)
  const bM = Number.isFinite(bufferM) && bufferM > 0 ? bufferM : null
  const f = 1 + (Number.isFinite(bufferPct) && bufferPct > 0 ? bufferPct : 0) / 100
  const Lp = bM != null ? sideM + 2 * bM : sideM * f
  const q = cellTimeCoeffs({
    speed,
    spacingM,
    stopEveryM,
    overshootM,
    tieLine,
    tieEveryM,
    lineChangeS,
  })
  return k * (q.a * Lp * Lp + q.b * Lp + q.c) + q.ta * Lp * Lp + q.tb * Lp + q.tc
}

/**
 * MOSAICO AUTOMÁTICO: cobre um polígono desenhado com quadrados de lado
 * `sizeM`, alinhados com o azimute `orientationDeg`. As células podem exceder
 * os limites do polígono (mantém-se qualquer célula que o interseta) — o
 * utilizador desativa depois as que não interessam, clicando no mapa.
 *
 * Algoritmo: roda o polígono por −orientação em torno do centróide (células
 * ficam alinhadas aos eixos no referencial rodado), gera a malha centrada na
 * bounding box, filtra por interseção com o polígono e roda as células de
 * volta. A numeração segue ordem serpenteante linha a linha.
 *
 * Devolve [anéis] das células candidatas, ou { error: 'too-many-cells' }.
 */
export function tilePolygonWithSquares(ring, sizeM, orientationDeg, holes = null) {
  if (!ring || ring.length < 3 || !(sizeM >= 10)) return null
  const poly = ringToPolygon(ring, holes)
  const pivot = turf.centroid(poly).geometry.coordinates
  const rotated = turf.transformRotate(poly, -orientationDeg, { pivot })

  const [minX, minY, maxX, maxY] = turf.bbox(rotated)
  const midLat = (minY + maxY) / 2
  const dLon = sizeM / metersPerDegLon(midLat)
  const dLat = sizeM / M_PER_DEG_LAT

  const cols = Math.max(1, Math.ceil((maxX - minX) / dLon))
  const rows = Math.max(1, Math.ceil((maxY - minY) / dLat))
  if (cols * rows > MAX_TILES) return { error: 'too-many-cells', count: cols * rows }

  // malha centrada na bbox, para margens simétricas
  const x0 = (minX + maxX) / 2 - (cols * dLon) / 2
  const y0 = (minY + maxY) / 2 - (rows * dLat) / 2

  const cells = []
  for (let r = 0; r < rows; r++) {
    const colIdx = Array.from({ length: cols }, (_, c) => c)
    if (r % 2 === 1) colIdx.reverse()
    for (const c of colIdx) {
      const cx0 = x0 + c * dLon
      const cy0 = y0 + r * dLat
      const cellRing = [
        [cx0, cy0],
        [cx0 + dLon, cy0],
        [cx0 + dLon, cy0 + dLat],
        [cx0, cy0 + dLat],
      ]
      const cellPoly = turf.polygon([[...cellRing, cellRing[0]]])
      if (!turf.booleanIntersects(cellPoly, rotated)) continue
      const back = turf.transformRotate(cellPoly, orientationDeg, { pivot })
      cells.push(back.geometry.coordinates[0].slice(0, 4))
    }
  }
  return cells
}

/**
 * Azimute (0–180°) da aresta mais longa do polígono — usado como direção de
 * referência para os atalhos "paralelas / perpendiculares / oblíquas" quando
 * a área foi desenhada à mão.
 */
export function longestEdgeBearing(ring) {
  if (!ring || ring.length < 3) return null
  let best = null
  let bestLen = -1
  const closed = [...ring, ring[0]]
  for (let i = 0; i < closed.length - 1; i++) {
    const len = turf.distance(closed[i], closed[i + 1], { units: 'meters' })
    if (len > bestLen) {
      bestLen = len
      best = turf.bearing(closed[i], closed[i + 1])
    }
  }
  return ((best % 180) + 180) % 180
}

// Search strategy (cost = in-polygon segment count, tie-broken by
// perpendicular span; coarse 5° sweep then ±4° at 1°) follows the approach
// taken by find_optimal_direction in dronnix-io/FlyPath. The implementation
// here is independent: a local planar frame in metres with the same scanline
// pairing primitive used by generateFlightLines (turf.lineIntersect +
// midpoint-in-polygon), rather than QGIS geometry.
/**
 * Direção de voo (0–179°) que minimiza o tempo estimado de missão para a
 * forma real do polígono. O comprimento total das faixas é ~área/espaçamento
 * seja qual for a direção, por isso o tempo é dominado pelo número de
 * passagens e viragens: escolhe-se a direção com MENOS troços de faixa
 * dentro do polígono (uma concavidade que parte uma passagem em pedaços
 * conta), com desempate pelo menor vão perpendicular. Pesquisa grosso-fino
 * (5° em 0–179, depois ±4° a 1°) com um passo de varrimento único, limitado
 * a ~200 scanlines, para os totais serem comparáveis entre ângulos.
 */
export function findOptimalDirection(ring, spacingM) {
  if (!ring || ring.length < 3) return null
  const spacing = spacingM > 0 ? spacingM : 1

  // referencial planar local em metros, centrado no anel
  const lat0 = ring.reduce((s, p) => s + p[1], 0) / ring.length
  const lon0 = ring[0][0]
  const mLon = metersPerDegLon(lat0)
  const pts = ring.map(([lon, lat]) => [(lon - lon0) * mLon, (lat - lat0) * M_PER_DEG_LAT])
  const poly = turf.polygon([[...pts, pts[0]]])

  const xs = pts.map((p) => p[0])
  const ys2 = pts.map((p) => p[1])
  const diag = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys2) - Math.min(...ys2))
  if (!(diag > 0)) return null
  const step = diag / spacing <= 200 ? spacing : diag / 200

  const flightCost = (deg) => {
    // azimute CW a partir do Norte, num referencial x=Este / y=Norte:
    // as passagens correm ao longo de v=(sin, cos) e o varrimento das
    // scanlines avança ao longo de u=(cos, -sin), como no gerador
    const rad = (deg * Math.PI) / 180
    const ux = Math.cos(rad)
    const uy = -Math.sin(rad) // eixo do espaçamento (perpendicular às faixas)
    const vx = Math.sin(rad)
    const vy = Math.cos(rad) // eixo das passagens
    const tv = pts.map(([x, y]) => x * ux + y * uy)
    const sv = pts.map(([x, y]) => x * vx + y * vy)
    const tMin = Math.min(...tv)
    const tMax = Math.max(...tv)
    const span = tMax - tMin
    const a0 = Math.min(...sv) - step
    const a1 = Math.max(...sv) + step

    let segCount = 0
    for (let t0 = tMin + step / 2; t0 <= tMax; t0 += step) {
      // uma scanline exactamente num vértice (M2-G4): 1 mm ao lado
      const t = nudgeAway([t0], tv, 1e-6, 1e-3)[0]
      const line = turf.lineString([
        [a0 * vx + t * ux, a0 * vy + t * uy],
        [a1 * vx + t * ux, a1 * vy + t * uy],
      ])
      const crossings = turf
        .lineIntersect(line, poly)
        .features.map((f) => f.geometry.coordinates[0] * vx + f.geometry.coordinates[1] * vy)
        .sort((a, b) => a - b)
        .filter((v, i, arr) => i === 0 || v - arr[i - 1] > 1e-9)
      let k = 0
      while (k < crossings.length - 1) {
        const sMid = (crossings[k] + crossings[k + 1]) / 2
        const mid = turf.point([sMid * vx + t * ux, sMid * vy + t * uy])
        if (turf.booleanPointInPolygon(mid, poly)) {
          segCount += 1
          k += 2
        } else {
          k += 1
        }
      }
    }
    return [segCount, span]
  }

  const bestAngle = (angles) => {
    let best = 0
    let bestCost = null
    for (const deg of angles) {
      const c = flightCost(deg)
      if (bestCost == null || c[0] < bestCost[0] || (c[0] === bestCost[0] && c[1] < bestCost[1])) {
        bestCost = c
        best = deg
      }
    }
    return best
  }

  const coarse = bestAngle(Array.from({ length: 36 }, (_, i) => i * 5))
  const fine = bestAngle(
    Array.from({ length: 9 }, (_, i) => (((coarse - 4 + i) % 180) + 180) % 180),
  )
  return fine % 180
}

/**
 * Distância (m) de um ponto (ex.: base do operador) ao polígono:
 * 0 se estiver dentro; caso contrário, distância mínima ao contorno.
 */
export function distanceToArea(point, ring) {
  if (!point || !ring || ring.length < 3) return null
  const poly = ringToPolygon(ring)
  if (turf.booleanPointInPolygon(turf.point(point), poly)) return 0
  return turf.pointToLineDistance(turf.point(point), turf.lineString([...ring, ring[0]]), {
    units: 'meters',
  })
}

/**
 * Vértices EXTREMOS de um Polygon ou MultiPolygon no eixo `axis` (0 = x,
 * 1 = y): os dois vizinhos do mesmo lado. Uma linha de varrimento por um
 * destes funde dois cruzamentos num só e quebra a paridade (a ponta de um
 * entalhe em V); uma linha ao longo de uma aresta horizontal, ou por um
 * canto com um vizinho nessa aresta, cruza nos dois extremos e não precisa
 * de ser deslocada — e deslocá-la mudaria todas as grelhas cujas faixas
 * caem nas arestas.
 */
function extremeVertices(feature, axis) {
  const g = feature?.geometry
  if (!g) return []
  const polys = g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates]
  const out = []
  for (const rings of polys)
    for (const ring of rings) {
      const closed =
        ring.length > 1 &&
        ring[0][0] === ring[ring.length - 1][0] &&
        ring[0][1] === ring[ring.length - 1][1]
      const n = closed ? ring.length - 1 : ring.length
      for (let i = 0; i < n; i++) {
        const v = ring[i][axis]
        const a = ring[(i + n - 1) % n][axis] - v
        const b = ring[(i + 1) % n][axis] - v
        if (a * b > 0) out.push(ring[i])
      }
    }
  return out
}

/**
 * Teste de ponto dentro de um Polygon ou MultiPolygon (par-ímpar sobre todos os
 * anéis), com as arestas numa lista plana: a rota das faixas pergunta dezenas de
 * milhares de vezes, e o do Turf levava um segundo com muitos buracos.
 */
function insideTester(feature) {
  const g = feature.geometry
  const edges = []
  for (const rings of g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates])
    for (const r of rings)
      for (let i = 0; i + 1 < r.length; i++)
        if (r[i][1] !== r[i + 1][1]) edges.push(r[i][0], r[i][1], r[i + 1][0], r[i + 1][1])
  const e = Float64Array.from(edges)
  return (x, y) => {
    let inside = false
    for (let i = 0; i < e.length; i += 4) {
      if (e[i + 1] > y === e[i + 3] > y) continue
      if (x < e[i] + ((y - e[i + 1]) * (e[i + 2] - e[i])) / (e[i + 3] - e[i + 1])) inside = !inside
    }
    return inside
  }
}

/** Troços de linhas seguidas que se sobrepõem menos do que isto (m) não estão ligados (sweepRoute.js). */
export const MIN_STRIP_OVERLAP_M = 1e-6

/** Afasta cada valor de qualquer `avoid` a menos de `eps`, somando `delta`. */
/** Limites do processamento dos dados magnéticos para os cruzamentos (#91):
 * linhas com menos de 100 m úteis são recusadas, um troço de controlo tem de
 * ter 100 m, e o valor num cruzamento vem das leituras 10 m para cada lado. */
export const CONTROL_MIN_M = 100
export const CONTROL_END_MARGIN_M = 10
/** Dois cruzamentos da mesma linha só dão a deriva se estiverem a esta
 * distância um do outro, ou mais (#99, #106). */
export const CONTROL_SEP_M = 30
/** Dois troços de controlo na mesma coluna (a menos de 1 m) que se sobrepõem,
 * ou cujas pontas ficam a esta distância ou menos, voam-se num só (#198). */
export const CONTROL_JOIN_M = 10
export const CONTROL_SAME_COLUMN_M = 1

/**
 * Junta os troços de controlo da mesma coluna que se tocam ou sobrepõem
 * (#198): as pontas coincidentes eram waypoints repetidos, que bloqueiam a
 * exportação, e a parte comum voava-se duas vezes. Dois troços afastados
 * ficam como estão, e nenhuma junção atravessa uma zona a não sobrevoar.
 * O troço junto fica na coluna da sua parte mais comprida.
 * @param {any[]} items `{x, lo, hi}`: cada troço voado, de `lo` a `hi` na coluna `x`
 * @param {{xTol: number, gap: number, eps: number,
 *   barrier?: ((x: number, lo: number, hi: number) => boolean)|null}} o
 *   `barrier`: a coluna x não se pode voar entre lo e hi; `eps`: a folga nas
 *   pontas, que podem acabar mesmo no limite da zona
 * @returns {Array<{x: number, lo: number, hi: number, parts: any[]}>}
 */
export function joinControls(items, { xTol, gap, eps, barrier = null }) {
  /** @type {Array<{x: number, lo: number, hi: number, len: number, parts: any[]}>} */
  const out = []
  for (const it of [...items].sort((a, b) => a.lo - b.lo)) {
    const len = it.hi - it.lo
    const to = out.find((g) => {
      if (Math.abs(g.x - it.x) >= xTol || it.lo > g.hi + gap) return false
      const x = len > g.len ? it.x : g.x
      return !barrier?.(x, g.lo + eps, Math.max(g.hi, it.hi) - eps)
    })
    if (!to) {
      out.push({ x: it.x, lo: it.lo, hi: it.hi, len, parts: [it] })
      continue
    }
    if (len > to.len) {
      to.x = it.x
      to.len = len
    }
    to.hi = Math.max(to.hi, it.hi)
    to.parts.push(it)
  }
  return out
}

/** Dois waypoints seguidos mais próximos do que isto são um repetido, e o
 * preflight bloqueia a exportação (MIN_WAYPOINT_DIST_M). */
const SAME_POINT_M = 0.5

/**
 * Junta numa só linha os pedaços seguidos da mesma linha que se tocam: os que
 * têm entre si menos de SAME_POINT_M (a linha roça o canto de uma zona, de um
 * buraco ou de uma reentrância), e aqueles cujos prolongamentos acabam no mesmo
 * ponto (#198). Os dois extremos eram waypoints repetidos, que bloqueiam a
 * exportação. O vão já se voava, na ligação ou nos prolongamentos: a linha
 * junta não passa mais perto de uma zona a não sobrevoar do que os dois pedaços.
 * @param {number[][]} segments pedaços [a, b] por ordem; muda-se no lugar
 * @param {number} overshootM
 * @param {(a: number, b: number) => number} lengthM
 */
function joinTouching(segments, overshootM, lengthM) {
  for (let i = segments.length - 1; i > 0; i--) {
    const gapM = lengthM(segments[i - 1][1], segments[i][0])
    if (gapM < SAME_POINT_M || Math.abs(gapM - 2 * overshootM) < SAME_POINT_M)
      segments.splice(i - 1, 2, [segments[i - 1][0], segments[i][1]])
  }
}

/**
 * Um troço de controlo que começa onde a linha anterior acaba (#198), com esse
 * extremo 1 m mais dentro; se já tem o mínimo à justa, 1 m mais fora.
 * @param {number[]|undefined} p o fim da linha anterior
 * @param {number[][]} seg pela ordem de voo
 * @param {number} overshootM
 * @param {number} [minM] o comprimento útil mínimo; 0 numa fiada de amarração,
 *   que assim nunca passa do contorno
 */
function startAwayFrom(p, seg, overshootM, minM = CONTROL_MIN_M) {
  if (!p || shortDistM(p, seg[0]) >= SAME_POINT_M) return seg
  const len = shortDistM(seg[0], seg[1])
  const inwards = !(minM > 0) || len - 2 * overshootM >= minM + 1
  const by = inwards ? Math.min(1, len / 2) / len : -1 / len
  const [[x0, y0], [x1, y1]] = seg
  return [[x0 + (x1 - x0) * by, y0 + (y1 - y0) * by], seg[1]]
}

/** Quanto o troço útil de um troço de controlo passa para lá da primeira e da
 * última linha que cruza (m): os 10 m do processamento e mais 1. À justa, a
 * passagem de graus a metros tirava-lhes centímetros, e a linha do bordo ficava
 * com menos de dois cruzamentos (#199). */
export const CONTROL_PAD_M = CONTROL_END_MARGIN_M + 1

/**
 * Troços de controlo adicionais (#91). As fiadas de controlo, centradas na
 * área, não chegam às linhas curtas dos cantos de uma área que não é
 * rectangular; o nivelamento quer dois cruzamentos por linha. Para cada
 * troço de linha com menos de dois (ou com dois a menos de `minSep` um do
 * outro, #106), do mais curto para o mais comprido, acrescenta-se uma coluna
 * a um quarto e outra a três quartos do troço (só a mais afastada da fiada
 * que já o cruza, se houver uma; noutra posição, se aí a coluna só cruzar
 * esse troço). Cada coluna
 * cobre as linhas vizinhas contíguas na mesma condição e continua uma linha
 * para cada lado, para cruzar uma linha que já tem dois cruzamentos: é o
 * que liga o canto ao resto da rede. Os limites são os do processamento:
 * um cruzamento a menos de `endMargin` do extremo útil não conta (o valor
 * no cruzamento vem das leituras de um lado e do outro), troços de linha
 * mais curtos do que `minLen` ficam de fora, e uma coluna que cruze uma só
 * linha não é acrescentada (não seria reconhecida como linha de controlo).
 * Tudo no referencial rodado (linhas horizontais), em graus.
 * @param {Array<[number, number[][]]>} rows [y, [[xa, xb], ...]] por linha
 * @param {Array<number|{x: number, ya: number, yb: number}>} xsTie fiadas de
 *   controlo que já existem: o x (a coluna inteira) ou o troço entre ya e yb
 * @param {{minLen: number, endMargin?: number, minSep?: number,
 *   barrier?: ((x: number, y0: number, y1: number) => boolean)|null, tail?: number,
 *   grid?: {x0: number, step: number}|null}} o em graus de x;
 *   `grid`: a malha das fiadas regulares; as colunas novas ficam nela, a meio
 *   ou a um quarto de dois intervalos, sempre que isso dê os cruzamentos (#180);
 *   `barrier`: a coluna x não se pode voar entre y0 e y1 (uma zona a não
 *   sobrevoar mais estreita do que o espaçamento, #143); `tail`, em graus de y,
 *   o que a coluna voa para lá das linhas dos extremos
 * @returns {Array<{x: number, ya: number, yb: number}>}
 */
export function extraControlColumns(
  rows,
  xsTie,
  { minLen, endMargin = 0, minSep = 0, barrier = null, tail = 0, grid = null },
) {
  const segs = []
  rows.forEach(([y, list], row) => {
    for (const [xa, xb] of list) segs.push({ row, y, xa, xb, hits: [] })
  })
  const inside = (s, x) => x >= s.xa + endMargin && x <= s.xb - endMargin
  // uma fiada que já existe: um x (a coluna inteira) ou { x, ya, yb } (só
  // as linhas entre ya e yb, #102: um troço que não chega a ser linha de
  // controlo não conta)
  const cols = xsTie.map((c) => (typeof c === 'number' ? { x: c, ya: -Infinity, yb: Infinity } : c))
  for (const s of segs)
    for (const c of cols)
      if (inside(s, c.x) && s.y >= c.ya - 1e-12 && s.y <= c.yb + 1e-12) s.hits.push(c.x)
  // #106: dois cruzamentos, afastados minSep ou mais
  const ok = (s) => s.hits.length >= 2 && Math.max(...s.hits) - Math.min(...s.hits) >= minSep
  const spread = (s, x) =>
    s.hits.length === 0 || Math.max(...s.hits.map((h) => Math.abs(x - h))) >= minSep
  const out = []
  const todo = segs.filter((s) => s.xb - s.xa >= minLen).sort((p, q) => p.xb - p.xa - (q.xb - q.xa))
  const at = (row, x) => segs.find((t) => t.row === row && inside(t, x))
  // as linhas que uma coluna em x cobre: a própria, as vizinhas contíguas
  // que também precisam, e mais uma de cada lado
  const runFor = (s, x) => {
    const run = [s]
    for (const step of [1, -1]) {
      let r = s.row + step
      let from = s
      const next = () => {
        const t = at(r, x)
        return t && !barrier?.(x, Math.min(from.y, t.y), Math.max(from.y, t.y)) ? t : null
      }
      let t = next()
      while (t && !ok(t)) {
        run.push(t)
        from = t
        r += step
        t = next()
      }
      if (t) run.push(t)
    }
    return run
  }
  for (const s of todo) {
    for (let pass = 0; pass < 2 && !ok(s); pass++) {
      const L = s.xb - s.xa
      const dist = (x) => (s.hits.length ? Math.min(...s.hits.map((h) => Math.abs(x - h))) : 0)
      // a um quarto e a três quartos (a mais afastada da fiada que já cruza
      // a linha primeiro); se a coluna aí só cruzar esta linha, as vizinhas
      // estão desalinhadas e tentam-se outras posições (#106)
      const quarters = [1 / 4, 3 / 4].map((k) => s.xa + L * k).sort((p, q) => dist(q) - dist(p))
      const others = [1 / 2, 1 / 8, 7 / 8, 3 / 8, 5 / 8].map((k) => s.xa + L * k)
      // na malha: a posição mais próxima de cada quarto, se não se afastar
      // dele mais de um quarto da linha nem ficar a menos disso da fiada que
      // já a cruza
      // (a meio de dois intervalos; numa linha curta, a um quarto deles)
      const onGrid = (grid?.step > 0 ? [grid.step / 2, grid.step / 4] : []).flatMap((g) =>
        quarters
          .map((q) => ({ q, x: grid.x0 + Math.round((q - grid.x0) / g) * g }))
          .filter(({ q, x }) => Math.abs(x - q) <= L / 4)
          .map(({ x }) => x)
          .filter((x) => s.hits.length === 0 || dist(x) >= L / 4),
      )
      let done = false
      for (const x of [...onGrid, ...quarters, ...others]) {
        if (!inside(s, x) || !spread(s, x)) continue
        const run = runFor(s, x)
        // uma coluna que cruze uma só linha não é linha de controlo
        if (run.length < 2) continue
        const ys = run.map((t) => t.y)
        // nem onde a coluna passa para lá da primeira e da última linha
        if (barrier?.(x, Math.min(...ys) - tail, Math.max(...ys) + tail)) continue
        for (const t of run) t.hits.push(x)
        out.push({ x, ya: Math.min(...ys), yb: Math.max(...ys) })
        done = true
        break
      }
      if (!done) break
    }
  }
  return out
}

function nudgeAway(values, avoid, eps = 1e-9, delta = 1e-8) {
  if (!avoid.length) return values
  return values.map((v) => {
    let out = v
    for (let guard = 0; guard < 4 && avoid.some((a) => Math.abs(a - out) < eps); guard++)
      out += delta
    return out
  })
}

/**
 * Intervalos de x em que a horizontal de ordenada `y` está dentro do
 * polígono (com buracos), no referencial rodado das faixas.
 * @returns {number[][]}
 */
function insideIntervals(poly, y) {
  const [minX, , maxX] = turf.bbox(poly)
  const pad = (maxX - minX) * 0.1 + 1e-6
  const xs = turf
    .lineIntersect(
      turf.lineString([
        [minX - pad, y],
        [maxX + pad, y],
      ]),
      poly,
    )
    .features.map((f) => f.geometry.coordinates[0])
    .sort((a, b) => a - b)
  const out = []
  for (let i = 0; i < xs.length - 1; i++) {
    if (xs[i + 1] - xs[i] <= 1e-10) continue
    if (turf.booleanPointInPolygon([(xs[i] + xs[i + 1]) / 2, y], poly)) out.push([xs[i], xs[i + 1]])
  }
  return out
}

/** O que sobra de [a, b] depois de tirar os intervalos `cuts` (ordenados). */
function subtractIntervals([a, b], cuts) {
  const out = []
  let from = a
  for (const [ca, cb] of cuts) {
    if (cb <= from) continue
    if (ca >= b) break
    if (ca > from) out.push([from, ca])
    from = Math.max(from, cb)
  }
  if (from < b) out.push([from, b])
  return out
}

/**
 * Expansão (buffer) exterior: a distância do buffer é uma percentagem da
 * dimensão característica da área, L = √área. Com pct = 10, cada lado avança
 * 5% de L para fora, ou seja, a largura total da zona cresce ~10%.
 */
export function bufferDistanceMeters(polygon, pct) {
  return (pct / 100) * (Math.sqrt(turf.area(polygon)) / 2)
}

/**
 * Alinhamento global das linhas entre células (grelha/mosaico): calcula um
 * referencial partilhado — pivô, passo em latitude e latitude de referência —
 * a partir do contorno exterior. Todas as células planeadas com este
 * alinhamento posicionam as scanlines em múltiplos exatos do espaçamento
 * relativamente à mesma origem, pelo que as faixas de células adjacentes são
 * colineares e têm continuidade visual e fotogramétrica.
 */
export function computeAlignment(outlineRing, spacingM, angleDeg, holes = null) {
  if (!outlineRing || outlineRing.length < 3 || !(spacingM > 0.05)) return null
  const poly = ringToPolygon(outlineRing)
  const pivot = turf.centroid(poly).geometry.coordinates
  const delta = 90 - angleDeg
  const rotated = turf.transformRotate(poly, delta, { pivot })
  const [minX, minY, , maxY] = turf.bbox(rotated)
  const heightM = turf.distance([minX, minY], [minX, maxY], { units: 'meters' })
  if (!(heightM > 0)) return null
  const latStep = ((maxY - minY) * spacingM) / heightM
  // A régua global é a das faixas do plano único: centradas na caixa do
  // contorno, n = floor(h/s) + 1, com a margem até ao contorno entre 0 e
  // s/2. Com a referência no centróide (o pivô) a faixa exterior de uma
  // célula ficava a (bordo − yRef) mod s do contorno, até um espaçamento
  // inteiro — numa câmara a 70 % o bordo passava de 2 faixas para 1, e num
  // LiDAR abaixo de 50 % ficava um vazio (M2-G2 da revisão da matemática).
  const n = Math.max(1, Math.floor(heightM / spacingM) + 1)
  const yRef = (minY + maxY) / 2 - ((n - 1) / 2) * latStep
  // yMid: o meio da área, para onde se desvia uma faixa que caia sobre a
  // aresta de uma célula (generateFlightLines)
  // area: a área com os buracos, no referencial das faixas, para saber se o
  // lado para onde a faixa se desvia ainda é área
  const area = holes?.length
    ? turf.transformRotate(ringToPolygon(outlineRing, holes), delta, { pivot })
    : rotated
  // extra: as linhas que faltam entre as da régua, vistas na área toda; cada
  // célula voa a parte que lhe cabe
  const extra =
    n > MAX_LINES
      ? []
      : rowsBetween(
          area,
          Array.from({ length: n }, (_, k) => yRef + k * latStep),
          latStep,
        )
  return { pivot, latStep, yRef, yMid: (minY + maxY) / 2, area, extra }
}

/**
 * As linhas que faltam entre as da grelha (missingRows), no referencial das
 * faixas, em graus.
 * @param {any} area Polygon ou MultiPolygon já rodado
 * @param {number[]} ys as linhas da grelha
 * @param {number} latStep o espaçamento
 * @returns {Array<{y: number, x0: number, x1: number}>}
 */
function rowsBetween(area, ys, latStep) {
  const [x0, y0, , y1] = turf.bbox(area)
  const kx = metersPerDegLon((y0 + y1) / 2)
  const rings = area.geometry.coordinates
    .flat(area.geometry.type === 'MultiPolygon' ? 1 : 0)
    .map((r) => r.map(([x, y]) => [(x - x0) * kx, (y - y0) * M_PER_DEG_LAT]))
  const rows = ys.map((y) => (y - y0) * M_PER_DEG_LAT)
  return missingRows(rings, rows, latStep * M_PER_DEG_LAT).map((g) => ({
    y: y0 + g.y / M_PER_DEG_LAT,
    x0: x0 + g.x0 / kx,
    x1: x0 + g.x1 / kx,
  }))
}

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
 * O troço de uma linha entre o primeiro e o último ponto dentro da área: sem o
 * prolongamento das pontas, nem o que uma linha de controlo passa do contorno.
 */
function insidePart(seg, inside) {
  const [a, b] = [seg[0], seg[seg.length - 1]]
  const n = Math.max(1, Math.ceil(shortDistM(a, b)))
  const at = (k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]
  let [i, j] = [0, n]
  while (i < n && !inside(...at(i))) i++
  while (j > i && !inside(...at(j))) j--
  return i < j ? [at(i), at(j)] : [a, b]
}

/**
 * Os metros que as ligações entre linhas seguidas fazem fora da área. Contam-se
 * entre os troços de dentro (insidePart): numa área convexa são sempre zero.
 * @param {number[][][]} lines
 * @param {(x: number, y: number) => boolean} inside
 */
function linksOutsideM(lines, inside) {
  const STEP_M = 5
  let out = 0
  for (let i = 1; i < lines.length; i++) {
    const a = insidePart(lines[i - 1], inside)[1]
    const b = insidePart(lines[i], inside)[0]
    const len = shortDistM(a, b)
    const n = Math.max(2, Math.ceil(len / STEP_M))
    let far = 0
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n
      if (!inside(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) far++
    }
    out += (far / n) * len
  }
  return out
}

/** Dentro da área, com a folga de 1 m das ligações ao longo do contorno. */
const nearArea = (area) => insideTester(turf.buffer(area, 1, { units: 'meters' }) ?? area)

/** Uma ligação que poupa menos do que isto fora da área não vale outra rota (m). */
export const MIN_INSIDE_GAIN_M = 1

/** Os metros que as ligações de uma célula fazem fora dela. */
export const cellLinksOutsideM = (plan) => linksOutsideM(plan.lines, nearArea(plan.area))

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

/**
 * Os passos 1 a 5: as passagens de uma área e a ordem em que se voam. Devolve
 * o que routePlan precisa para fazer delas um plano, ou null ou { error }.
 * @returns {any}
 */
function sweepArea(ring, options) {
  const {
    spacingM,
    angleDeg,
    bufferPct,
    // margem em metros, calculada uma vez do contorno (planArea): a mesma
    // com e sem células; tem prioridade sobre bufferPct
    bufferM = null,
    align,
    holes = null,
    // as zonas a não sobrevoar já alargadas (planningArea.strips), que a
    // margem da área não pode voltar a cobrir
    avoid = null,
    // os pedaços de uma linha que se tocam (joinTouching)
    overshootM = 0,
  } = options
  if (!ring || ring.length < 3 || !(spacingM > 0.05)) return null

  // Buracos (anéis interiores importados): entram no polígono, pelo que a
  // intersecção das linhas de varrimento e o teste do ponto médio os
  // excluem por construção — as faixas partem-se à volta deles e a ligação
  // atravessa-os como trânsito.
  const basePoly = ringToPolygon(ring, holes)

  // 1) Buffer exterior (Polygon ou MultiPolygon, consoante o turf)
  let area = /** @type {any} */ (basePoly)
  const bufferDistM =
    Number.isFinite(bufferM) && bufferM > 0
      ? bufferM
      : bufferPct > 0
        ? bufferDistanceMeters(basePoly, bufferPct)
        : 0
  if (bufferDistM > 0) {
    const buffered = turf.buffer(basePoly, bufferDistM, { units: 'meters' })
    if (buffered) area = keepHoles(buffered, holes)
    // a margem não volta a cobrir uma zona a não sobrevoar que, junto ao
    // contorno, passou a recorte em vez de buraco (#143)
    if (avoid?.length) area = largestPart(keepHoles(area, avoid))
  }

  // 2) Rodar a área para o referencial das linhas. Com `align`, o pivô é
  //    partilhado por todas as células para garantir faixas colineares.
  const pivot = align?.pivot ?? turf.centroid(area).geometry.coordinates
  const delta = 90 - angleDeg
  const rotated = turf.transformRotate(area, delta, { pivot })

  const [minX, minY, maxX, maxY] = turf.bbox(rotated)
  const heightM = turf.distance([minX, minY], [minX, maxY], { units: 'meters' })
  if (!(heightM > 0)) return null

  // 3) Posições das scanlines: centradas na bbox (área única) ou em múltiplos
  //    exatos do espaçamento a partir da referência global (células alinhadas)
  let ys
  // por fila, o filtro dos troços (só nas filas desviadas para o lado de fora)
  let rowKeep = null
  // e a outra fila da mesma linha, do lado do meio
  let rowTwin = null
  /** As linhas que faltam entre as da grelha: a altura e o filtro dos troços.
   * @type {Array<{y: number, clip: (xa: number, xb: number) => number[][]}>} */
  let between = []
  let onlyFallback = false
  const latStep = align?.latStep ?? ((maxY - minY) * spacingM) / heightM
  if (align) {
    // Recuo mínimo para uma passagem nunca coincidir com a aresta da célula
    // (intersecção degenerada, ponto médio na fronteira): 0.1 m ou 10% da
    // altura da célula, o que for menor.
    const insetDeg = Math.min(0.1 / M_PER_DEG_LAT, (maxY - minY) * 0.1)
    // Um múltiplo global que caia sobre uma aresta da célula (o topo, a
    // base, a aresta interior de uma célula em L ou de um buraco) é desviado
    // 0,6 m para o lado do meio da ÁREA. O sentido depende só da régua
    // global, por isso as duas células que partilham a aresta desviam-no
    // para o mesmo lado e o troço fica numa só: nem voado duas vezes, nem
    // perdido, e a faixa do bordo da área fica na célula do bordo (#118). A
    // tolerância de 0,4 m cobre o que a rotação esférica do turf tira à
    // igualdade quando o rumo não é o das células. O intervalo semi-aberto
    // que aqui estava só servia a aresta de cima de células rectangulares.
    // Quando a aresta é o limite da área (um contorno côncavo, um buraco) e
    // o lado do meio fica fora dela, a célula voa o outro lado: só os troços
    // cujo lado do meio não é área, que os restantes são da célula vizinha.
    const tolDeg = Math.min(0.4 / M_PER_DEG_LAT, (maxY - minY) * 0.2)
    const shiftDeg = Math.min(0.6 / M_PER_DEG_LAT, (maxY - minY) * 0.3)
    const edgeYs = []
    turf.coordEach(rotated, (c) => edgeYs.push(c[1]))
    const yMid = Number.isFinite(align.yMid) ? align.yMid : (minY + maxY) / 2
    const kMin = Math.ceil((minY - tolDeg - align.yRef) / align.latStep)
    const kMax = Math.floor((maxY + tolDeg - align.yRef) / align.latStep)
    const within = (y) => y > minY && y < maxY
    /** As filas de uma linha da régua nesta célula: [y, filtro dos troços, a do lado do meio]. */
    const rowsAt = (yk) => {
      if (!edgeYs.some((v) => Math.abs(v - yk) <= tolDeg)) return within(yk) ? [[yk, null]] : []
      const inside = []
      const d = yk >= yMid ? -shiftDeg : shiftDeg
      if (within(yk + d)) inside.push([yk + d, null])
      if (align.area && within(yk - d)) {
        const yA = yk + d
        // os intervalos de x em que o lado do meio é área, uma vez por fila
        let taken = null
        inside.push([
          yk - d,
          (xa, xb) => {
            taken ??= insideIntervals(align.area, yA)
            return subtractIntervals([xa, xb], taken)
          },
          inside[0] ?? null,
        ])
      }
      return inside
    }
    const inside = Array.from(
      { length: Math.max(0, kMax - kMin + 1) },
      (_, i) => align.yRef + (kMin + i) * align.latStep,
    ).flatMap(rowsAt)
    inside.sort((a, b) => a[0] - b[0])
    rowKeep = inside.map((r) => r[1])
    rowTwin = inside.map((r) => (r[2] ? inside.indexOf(r[2]) : -1))
    between = (align.extra ?? []).flatMap((g) =>
      rowsAt(g.y).map(([y, keep]) => ({
        y,
        clip: (xa, xb) => {
          const [a, b] = [Math.max(xa, g.x0), Math.min(xb, g.x1)]
          if (b <= a) return []
          return keep ? keep(a, b) : [[a, b]]
        },
      })),
    )
    onlyFallback = inside.length === 0
    if (onlyFallback) {
      rowKeep = [null]
      // Célula mais estreita que o espaçamento: nenhum múltiplo global cai no
      // seu intervalo, logo a linha global mais próxima do centro fica, por
      // definição, FORA da célula — usá-la tal e qual deixava todas as filas
      // vazias e a célula sem cobertura (A1). Fixa-se essa linha ao bordo da
      // célula mais próximo da régua global, com um recuo mínimo para não
      // coincidir com a aresta (intersecção degenerada). Compromisso: o
      // desvio lateral face às células vizinhas é o menor possível
      // (≤ latStep/2, 10 m na geometria do caso de teste) e a sobreposição
      // lateral das passagens globais adjacentes cobre-o folgadamente; a
      // colinearidade mantém-se sempre que um múltiplo cai dentro da célula.
      const k = Math.round(((minY + maxY) / 2 - align.yRef) / align.latStep)
      const yGlobal = align.yRef + k * align.latStep
      ys = [Math.min(maxY - insetDeg, Math.max(minY + insetDeg, yGlobal))]
    } else {
      ys = inside.map((r) => r[0])
    }
  } else {
    const nLines = Math.max(1, Math.floor(heightM / spacingM) + 1)
    if (nLines > MAX_LINES) return { error: 'too-many-lines', nLines }
    const y0 = (minY + maxY) / 2 - ((nLines - 1) / 2) * latStep
    ys = Array.from({ length: nLines }, (_, i) => y0 + i * latStep)
    between = rowsBetween(rotated, ys, latStep).map(({ y, x0, x1 }) => ({
      y,
      clip: (xa, xb) =>
        Math.min(xb, x1) > Math.max(xa, x0) ? [[Math.max(xa, x0), Math.min(xb, x1)]] : [],
    }))
  }
  const nRows = ys.length + between.length
  if (nRows > MAX_LINES) return { error: 'too-many-lines', nLines: nRows }

  // 3b) Uma fila a menos de ~1 m da aresta de cima ou de baixo da área
  //     rodada é fixada imediatamente para dentro de TODOS os vértices dessa
  //     banda. A rotação esférica do turf deixa uma aresta «horizontal» com
  //     as pontas a alturas diferentes (1 mm num quadrado de 200 m, 28 cm
  //     num de 3 km), e uma fila que caísse nessa banda cortava a aresta a
  //     meio: num quadrado de 200 m a 20 m, com as faixas paralelas às
  //     arestas, as duas faixas da borda saíam com 100 m em vez de 200 e
  //     deixavam meia faixa por cobrir em cada canto.
  const EDGE_BAND_DEG = 1e-5
  const vertexAllYs = []
  turf.coordEach(rotated, (c) => vertexAllYs.push(c[1]))
  const topYs = vertexAllYs.filter((v) => v >= maxY - EDGE_BAND_DEG)
  const bottomYs = vertexAllYs.filter((v) => v <= minY + EDGE_BAND_DEG)
  ys = ys.map((y) => {
    if (y >= maxY - EDGE_BAND_DEG && topYs.length) return Math.min(y, Math.min(...topYs) - 1e-8)
    if (y <= minY + EDGE_BAND_DEG && bottomYs.length)
      return Math.max(y, Math.max(...bottomYs) + 1e-8)
    return y
  })

  const padX = (maxX - minX) * 0.1 + 1e-6

  // 4) Interseção e emparelhamento dos cruzamentos. Cada linha vira
  //    [y, [[xLo, xHi], ...]] — as linhas vazias também entram, porque um
  //    vão a toda a largura quebra a conectividade entre strips.
  //    Uma linha que passe exactamente num vértice funde os dois
  //    cruzamentos num só, quebra a paridade e o resto da fila desaparecia
  //    sem erro (M2-G4): desloca-se 1e-8° (~1 mm).
  const vertexYs = extremeVertices(rotated, 1).map((p) => p[1])
  /** Os troços de uma linha, com o filtro da sua fila. */
  const rowAt = (y, clip) => {
    const scanline = turf.lineString([
      [minX - padX, y],
      [maxX + padX, y],
    ])

    const crossings = turf
      .lineIntersect(scanline, rotated)
      .features.map((f) => f.geometry.coordinates[0])
      .sort((a, b) => a - b)
      .filter((x, idx, arr) => idx === 0 || x - arr[idx - 1] > 1e-10)

    const segments = []
    let k = 0
    while (k < crossings.length - 1) {
      const xa = crossings[k]
      const xb = crossings[k + 1]
      const mid = turf.point([(xa + xb) / 2, y])
      if (turf.booleanPointInPolygon(mid, rotated)) {
        const lenM = turf.distance([xa, y], [xb, y], { units: 'meters' })
        for (const [pa, pb] of clip ? clip(xa, xb) : [[xa, xb]]) {
          const pieceM = clip ? turf.distance([pa, y], [pb, y], { units: 'meters' }) : lenM
          if (pieceM >= MIN_SEGMENT_M) segments.push([pa, pb])
        }
        k += 2
      } else {
        k += 1
      }
    }
    joinTouching(segments, overshootM, (a, b) => turf.distance([a, y], [b, y], { units: 'meters' }))
    return /** @type {[number, any[]]} */ ([y, segments])
  }
  const extras = nudgeAway(
    between.map((g) => g.y),
    vertexYs,
  )
    .map((y, i) => rowAt(y, between[i].clip))
    .filter(([, segs]) => segs.length > 0)
  let grid = nudgeAway(ys, vertexYs).map((y, i) => rowAt(y, rowKeep?.[i] ?? null))
  // As duas filas da mesma linha, uma de cada lado de uma aresta, ficam a 1,2 m;
  // a banda de cima (3b) chegava a encostar a do meio à outra, e o mesmo troço
  // voava-se duas vezes, com extremos a menos de meio metro. A de fora fica só
  // com o que a do meio não voa, a 1 m dela
  const aside = 1 / metersPerDegLon((minY + maxY) / 2)
  grid.forEach((row, i) => {
    const twin = grid[rowTwin?.[i] ?? -1]
    if (!twin || Math.abs(twin[0] - row[0]) * M_PER_DEG_LAT >= 1) return
    const flown = twin[1].map(([a, b]) => [a - aside, b + aside])
    row[1] = row[1]
      .flatMap((seg) => subtractIntervals(seg, flown))
      .filter(([a, b]) => b - a >= MIN_SEGMENT_M * aside)
  })
  // a linha ao bordo de uma célula sem nenhuma da régua só faz falta se ela não
  // tiver outra
  if (extras.length && onlyFallback) grid = []

  if (!extras.length && grid.every(([, segs]) => segs.length === 0)) return null

  // 5) Ordenação côncava-segura (T3.1): decomposição celular boustrophedon
  //    (ver sweepRoute.js). As strips contíguas viram células; a rota visita
  //    as células em ordem de grafo, pelo que as ligações entre passagens
  //    ficam dentro da área sempre que há por onde, e são as mais curtas.
  const midLatRot = (minY + maxY) / 2
  // as ligações entre células têm de ficar dentro da área (M2-G3); com 1 m
  // de folga, porque os extremos das faixas estão exactamente na fronteira
  // e uma ligação ao longo dela é legítima
  const linkArea = insideTester(turf.buffer(rotated, 1, { units: 'meters' }) ?? rotated)
  const routing = {
    xScale: metersPerDegLon(midLatRot) / M_PER_DEG_LAT,
    minOverlap: MIN_STRIP_OVERLAP_M / metersPerDegLon(midLatRot),
    inside: ([x, y]) => linkArea(x, y),
  }
  const bounds = [minX, minY, maxX, maxY]
  const { route, regionCount } = routeRows(grid, extras, routing, latStep)
  return {
    area,
    basePoly,
    rotated,
    pivot,
    delta,
    grid,
    extras,
    // as linhas de controlo cruzam-nas a todas
    rows: allRows(grid, extras),
    latStep,
    midLatRot,
    bounds,
    route,
    routing,
    regionCount,
  }
}

/** Todas as linhas por ordem: as da grelha e as acrescentadas entre elas. */
const allRows = (grid, extras) =>
  extras.length ? [...grid, ...extras].sort((a, b) => a[0] - b[0]) : grid

/**
 * A rota pelas linhas da grelha e pelas acrescentadas entre duas delas. Cada uma
 * destas é uma região sua, que se voa onde der menos ligação: na decomposição,
 * um troço a meio de duas linhas compridas parte a serpentina. Quando lhes fica
 * ao lado (numa ponta aguda), parti-la é melhor do que lá voltar no fim: fica a
 * rota com menos ligações fora da área e, em empate, a mais curta.
 * @param {Array<[number, any[]]>} grid
 * @param {Array<[number, any[]]>} extras
 * @param {any} routing
 * @param {number} step o espaçamento, na unidade de y
 */
function routeRows(grid, extras, routing, step) {
  const regions = findRegions(grid, routing)
  if (!extras.length) return { route: routeRegions(regions, routing), regionCount: regions.length }
  const y0 = (grid[0] ?? extras[0])[0]
  for (const [y, segs] of extras)
    for (const [x0, x1] of segs)
      regions.push({
        id: regions.length,
        passes: [{ row: (y - y0) / step, y, x0, x1 }],
        touches: new Set(),
      })
  const woven = findRegions(allRows(grid, extras), routing)
  const linksM = (legs) =>
    legs.reduce((sum, { y, from }, i) => {
      if (i === 0) return 0
      const last = legs[i - 1]
      return sum + Math.hypot((from - last.to) * routing.xScale, y - last.y)
    }, 0)
  return [regions, woven]
    .map((list) => {
      const route = routeRegions(list, routing)
      return {
        route,
        regionCount: list.length,
        bad: countLeaving(route, routing),
        linksM: linksM(route),
      }
    })
    .reduce((a, b) => (b.bad < a.bad || (b.bad === a.bad && b.linksM < a.linksM) ? b : a))
}

/**
 * As outras rotas pelas mesmas passagens, a começar noutros extremos (#200):
 * a do plano com cada passagem no sentido contrário e, com a área em várias
 * regiões, a que a procura dá ao espelho. Uma rota com mais ligações fora da
 * área do que a do plano não conta.
 */
function otherRoutes({ grid, extras, latStep, route, routing, regionCount }) {
  const leaving = countLeaving(route, routing)
  const swap = (leg) => ({ ...leg, from: leg.to, to: leg.from })
  const routes = [route.map(swap)]
  if (regionCount > 1) {
    const mirror = (rows) =>
      rows.map(([y, segs]) => [y, segs.map(([xa, xb]) => [-xb, -xa]).reverse()])
    const inside = ([x, y]) => routing.inside([-x, y])
    const { route: legs } = routeRows(mirror(grid), mirror(extras), { ...routing, inside }, latStep)
    routes.push(legs.map((leg) => ({ ...leg, from: -leg.from, to: -leg.to })))
  }
  return routes.filter((r) => countLeaving(r, routing) <= leaving)
}

/** O plano das passagens de uma área pela ordem e nos sentidos de `route`. */
function routePlan(sweep, route, options) {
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
      const nTie = Math.max(1, Math.ceil(widthM / tieEveryM - 0.1))
      if (nTie > MAX_LINES) return { error: 'too-many-lines', nLines: nTie }
      const stepX = tieEveryM / metersPerDegLon(midLatRot)
      xsTie = Array.from({ length: nTie }, (_, i) => xC + (i - (nTie - 1) / 2) * stepX)
      tieGrid = { x0: xsTie[0], step: stepX }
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
      for (const c of cols) {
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
          eps: 0.5 / M_PER_DEG_LAT,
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

  // 6) Rodar de volta para o referencial geográfico
  const rotatedBack = turf.transformRotate(turf.multiLineString(serpentine), -delta, {
    pivot,
  })
  const lines = rotatedBack.geometry.coordinates

  // Waypoints: extremos de cada faixa, pela ordem de voo. No modo
  // foto-por-waypoint (B) o núcleo de cada passagem é densificado a passos
  // iguais ≤ intervalo (passPoints) e cada ponto leva uma acção takePhoto;
  // os extremos do overshoot continuam a ser waypoints, mas sem foto. Os
  // pontos do núcleo são rodados de volta com o mesmo pivô/ângulo das linhas,
  // pelo que os extremos coincidem bit a bit com os de `lines`.
  const waypoints = []
  let perLine = null
  let perWaypoint = null
  const marks = coreMarks && !perWaypointPhotos
  if ((perWaypointPhotos || marks) && lines.length > 0) {
    perLine = []
    perWaypoint = []
    const coreRot = cores.map(([a, b]) =>
      marks ? passPoints(a, b, coreBreakM ?? 0) : passPoints(a, b, photoIntervalM),
    )
    const back = turf.transformRotate(turf.multiPoint(coreRot.flat()), -delta, { pivot })
    const corePts = back.geometry.coordinates
    let ci = 0
    lines.forEach((seg, i) => {
      const pts = corePts.slice(ci, ci + coreRot[i].length)
      ci += coreRot[i].length
      const start = waypoints.length
      if (overshootM > 0) waypoints.push(seg[0])
      pts.forEach((p, k) => {
        perWaypoint[waypoints.length] = marks
          ? { pointCloud: k === 0 ? 'start' : k === pts.length - 1 ? 'end' : 'calibrate' }
          : { actions: ['takePhoto'] }
        waypoints.push(p)
      })
      if (overshootM > 0) waypoints.push(seg[1])
      perLine.push(waypoints.length - start)
    })
  } else {
    lines.forEach((seg) => {
      waypoints.push(seg[0], seg[1])
    })
  }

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

/** O maior polígono de uma feature Polygon ou MultiPolygon. */
function largestPart(feature) {
  const g = feature?.geometry
  if (g?.type !== 'MultiPolygon') return feature
  const parts = g.coordinates.map((c) => turf.polygon(c))
  return parts.reduce((a, b) => (turf.area(b) > turf.area(a) ? b : a))
}

/**
 * A área alargada pela margem, com os buracos de origem repostos: a margem
 * cresce para fora do contorno, nunca para dentro de uma zona de exclusão
 * (o turf.buffer encolhia cada buraco da distância da margem, e um buraco
 * mais estreito do que duas margens desaparecia).
 */
function keepHoles(buffered, holes) {
  let out = buffered
  for (const h of holes ?? []) {
    if (!Array.isArray(h) || h.length < 3) continue
    try {
      const cut = turf.difference(turf.featureCollection([out, ringToPolygon(h)]))
      if (cut) out = cut
    } catch {
      // buraco inválido: fica a área como estava
    }
  }
  return out
}

/**
 * B: pontos de uma passagem a passos iguais ≤ `intervalM`: n = max(1,
 * ceil(len/intervalM)) passos de len/n, extremos incluídos (n+1 pontos).
 * Interpolação linear no referencial rodado (passagens horizontais ou
 * verticais, logo equidistantes em metros). É a regra que garante que duas
 * fotos consecutivas nunca ficam mais afastadas do que o intervalo calculado
 * da sobreposição frontal.
 */
export function passPoints(a, b, intervalM) {
  const lenM = turf.distance(a, b, { units: 'meters' })
  const n = intervalM > 0 ? Math.max(1, Math.ceil(lenM / intervalM - 1e-9)) : 1
  const pts = []
  for (let i = 0; i <= n; i++) {
    const f = i / n
    pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f])
  }
  return pts
}

/**
 * B: concatenação de `perLine`/`perWaypoint` de vários sub-planos voados em
 * sequência (dupla grelha, células): os índices de perWaypoint deslocam-se
 * pela contagem de waypoints dos sub-planos anteriores. Devolve {} quando
 * nenhum sub-plano traz acções por waypoint (modo distância intacto).
 */
export function concatPerWaypoint(parts) {
  if (!parts.some((p) => p?.perLine)) return {}
  const perLine = []
  const perWaypoint = []
  let offset = 0
  for (const p of parts) {
    perLine.push(...(p.perLine ?? p.lines.map(() => 2)))
    const pw = p.perWaypoint ?? []
    pw.forEach((e, i) => {
      perWaypoint[offset + i] = e
    })
    offset += p.waypoints.length
  }
  return { perLine, perWaypoint }
}

export const TRIGGER_MODES = ['distance', 'time', 'waypoint']

/** B: projectos antigos ou valores inválidos carregam em disparo por distância */
export function normalizeTriggerMode(value) {
  return TRIGGER_MODES.includes(value) ? value : 'distance'
}

/** Paragem nos waypoints: só nos cantos das faixas, ou em todos. */

/** Projectos antigos e valores inválidos carregam com paragem só nos cantos. */
export function normalizeWaypointStops(value) {
  return value === 'all' ? 'all' : 'corners'
}

/**
 * Pontos de passagem (sem paragem) de uma rota de faixas: todos menos os
 * cantos — primeiro e último waypoint de cada faixa. `perLine[i]` é o
 * número de waypoints do grupo da faixa i; com seguimento de terreno os
 * primeiros `perLink[i]` são pontos da ligação que conduz a ela, e o início
 * da faixa vem a seguir. Devolve null com 'all' ou sem pontos intermédios —
 * e a exportação fica então igual à de sempre. Com 'marks' (a L3, #77), os
 * waypoints com um marcador da nuvem de pontos em `perWaypoint` também
 * param; sem `perWaypoint`, todos param.
 */
export function passThroughFor(perLine, perLink = null, policy = 'corners', perWaypoint = null) {
  const marks = policy === 'marks' && Array.isArray(perWaypoint)
  if ((policy !== 'corners' && !marks) || !Array.isArray(perLine)) return null
  const out = []
  let offset = 0
  let any = false
  perLine.forEach((n, i) => {
    const start = offset + (perLink?.[i] ?? 0)
    const end = offset + n - 1
    for (let k = offset; k <= end; k++) {
      out[k] = k !== start && k !== end && !(marks && perWaypoint[k]?.pointCloud)
      if (out[k]) any = true
    }
    offset += n
  })
  return any ? out : null
}

/**
 * A1: composição dos planos por célula (grelha N×M / mosaico) num plano
 * único. Fail loud: o erro de qualquer célula propaga-se tal e qual; uma
 * célula SEM plano (null) devolve { error: 'cell-uncovered', cells: [...] }
 * com os índices 1-based — nunca uma missão silenciosamente mais curta do
 * que a área desenhada (era o comportamento do filter(Boolean) antigo).
 */
export function composeCellPlans(
  ring,
  perCell,
  { photoIntervalM = 0, overshootM = 0, photoMode = 'distance', holes = null } = {},
) {
  const failed = perCell.find((p) => p?.error)
  if (failed) return failed
  const missing = perCell.map((p, i) => (p ? null : i + 1)).filter((i) => i != null)
  if (missing.length > 0) return { error: 'cell-uncovered', cells: missing }
  if (perCell.length === 0) return null
  const sum = (f) => perCell.reduce((acc, p) => acc + (f(p.stats) ?? 0), 0)
  return {
    area: ringToPolygon(ring, holes),
    lines: perCell.flatMap((p) => p.lines),
    waypoints: perCell.flatMap((p) => p.waypoints),
    ...concatPerWaypoint(perCell),
    cellPlans: perCell,
    stats: {
      lineCount: sum((s) => s.lineCount),
      waypointCount: sum((s) => s.waypointCount),
      totalLineLengthM: sum((s) => s.totalLineLengthM),
      pathLengthM: sum((s) => s.pathLengthM),
      photoCount: photoIntervalM > 0 ? sum((s) => s.photoCount) : null,
      photoCountArea:
        photoIntervalM > 0 && overshootM > 0 && photoMode !== 'waypoint'
          ? sum((s) => s.photoCountArea)
          : null,
      flightTimeS: sum((s) => s.flightTimeS),
      areaHa: sum((s) => s.areaHa),
      bufferedAreaHa: sum((s) => s.bufferedAreaHa),
    },
  }
}

/** O mesmo sub-plano voado ao contrário (faixas, waypoints e, se os houver, perLine/perWaypoint). */
function reversePart(p) {
  const out = {
    ...p,
    lines: [...p.lines].reverse().map((l) => [...l].reverse()),
    waypoints: [...p.waypoints].reverse(),
  }
  if (Array.isArray(p.perLine)) out.perLine = [...p.perLine].reverse()
  // o início útil de uma linha voada ao contrário é o fim da outra (a L3
  // gravava as viragens em vez das linhas, #152)
  const swap = { start: 'end', end: 'start', calibrate: 'calibrate' }
  if (Array.isArray(p.perWaypoint)) {
    // pelo número de waypoints e não pelo da lista, que é esparsa e acaba no
    // último com acção: invertida tal e qual, tudo andava um ponto para o lado
    const last = p.waypoints.length - 1
    out.perWaypoint = []
    p.perWaypoint.forEach((m, i) => {
      if (m == null) return
      out.perWaypoint[last - i] = m.pointCloud ? { ...m, pointCloud: swap[m.pointCloud] } : m
    })
  }
  return out
}

/** `part` ou a sua inversa, a que começa mais perto do fim de `prev`. */
function closerEnd(prev, part) {
  const end = prev.waypoints[prev.waypoints.length - 1]
  const first = part.waypoints[0]
  const last = part.waypoints[part.waypoints.length - 1]
  if (!end || !first || !last) return part
  const dFirst = turf.distance(end, first, { units: 'meters' })
  const dLast = turf.distance(end, last, { units: 'meters' })
  // (nunca a que começa no próprio ponto: dois waypoints a menos de 0,5 m são
  // recusados)
  const near = (d) => (d < 0.5 ? Infinity : d)
  return near(dLast) < near(dFirst) - 1e-6 ? reversePart(part) : part
}

/**
 * Dupla grelha (crosshatch) para reconstrução 3D: gera a grelha normal e uma
 * segunda perpendicular (+90°), voadas em sequência. `align2` é o alinhamento
 * global da direção perpendicular (para células). Com `includeNadir` (R2.10)
 * acrescenta uma TERCEIRA passagem na direção da primeira grelha, voada no
 * fim — a passagem nadir para o produto orto; o pitch −90 é aplicado na
 * exportação a partir de `nadirStartLine`/`nadirStartWaypoint`. As
 * estatísticas somam todas as passagens, incluindo as ligações entre elas.
 */
export function generateFlightPlan(ring, options, generate = generateFlightLines) {
  // `generate` é injectável apenas para o smoke test forçar sub-planos
  // nulos; em produção é sempre generateFlightLines
  const parts = gridParts(ring, options, generate)
  if (!Array.isArray(parts)) return parts
  return parts.length > 1 ? joinGrids(parts, options) : parts[0]
}

/** As grelhas de um plano, pela ordem de voo; ou null, ou { error }. */
function gridParts(ring, options, generate) {
  let p1 = /** @type {any} */ (generate(ring, options))
  if (!p1 || p1.error) return p1
  if (!options.crosshatch) return [p1]

  const opts2 = {
    ...options,
    angleDeg: (options.angleDeg + 90) % 360,
    align: options.align2 ?? null,
    tieLine: false, // a fiada de amarração só acompanha a primeira grelha
  }
  const p2 = /** @type {any} */ (generate(ring, opts2))
  if (p2 && !p2.error && tieRepeated(p1, p2)) p1 = generate(ring, { ...options, tieLine: false })
  // A2: sem segunda grelha não há dupla grelha — erro explícito, nunca a
  // degradação silenciosa para uma grelha única que aqui existia
  if (!p2) return { error: 'crosshatch-failed' }
  if (p2.error) return p2

  // a partir daqui todos os sub-planos sao validos (sem `error`); cada
  // grelha seguinte começa junto ao fim da anterior (M2-G9: a ligação entre
  // grelhas num bloco de 500 m passava de 685 m para 508 m)
  const grids = [{ part: p2, opts: opts2 }]
  if (options.includeNadir) {
    const opts3 = { ...options, tieLine: false }
    const p3 = /** @type {any} */ (generate(ring, opts3))
    if (!p3) return { error: 'nadir-failed' }
    if (p3.error) return p3
    grids.push({ part: p3, opts: opts3 })
  }
  const usual = grids.reduce((l, g) => [...l, closerEnd(l[l.length - 1], g.part)], [p1])
  return options.insideLinks ? insideGrids(ring, usual, grids, generate) : usual
}

/** Uma rota refeita não tem ligações mais curtas do que isto (m), a não ser que a
 * de sempre já as tenha: com o relevo, dois waypoints juntos a alturas diferentes
 * pedem uma descida que a aeronave não faz. */
const MIN_LINK_M = 3

/** A ligação mais curta entre linhas seguidas (m). */
const shortestLinkM = (parts) => {
  const lines = parts.flatMap((p) => p.lines)
  return Math.min(...lines.slice(1).map((l, i) => shortDistM(lines[i][lines[i].length - 1], l[0])))
}

/**
 * As grelhas de uma célula com as ligações entre elas por dentro: cada uma como
 * em `usual` (closerEnd) ou por uma rota que comece onde se chega do fim da
 * anterior. Escolhem-se em conjunto, que o fim de uma muda a ligação à outra; só
 * se deixa a rota de sempre para voar menos fora da célula.
 */
function insideGrids(ring, usual, grids, generate) {
  const inside = nearArea(usual[0].area)
  const outM = (parts) =>
    linksOutsideM(
      parts.flatMap((p) => p.lines),
      inside,
    )
  const usualM = outM(usual)
  if (usualM < MIN_INSIDE_GAIN_M) return usual
  let ways = [[usual[0]]]
  for (const { part, opts } of grids) {
    ways = ways.flatMap((parts) => {
      const prev = parts[parts.length - 1]
      const last = prev.lines[prev.lines.length - 1]
      const alt = generate(ring, { ...opts, startFrom: insidePart(last, inside)[1] })
      const near = [...parts, closerEnd(prev, part)]
      return alt.error ? [near] : [near, [...parts, alt]]
    })
  }
  const minM = Math.min(MIN_LINK_M, shortestLinkM(usual))
  const best = ways
    .filter((parts) => shortestLinkM(parts) >= minM)
    .map((parts) => ({ parts, m: outM(parts) }))
    .reduce((a, b) => (b.m < a.m ? b : a), { parts: usual, m: usualM })
  return best.m < usualM - MIN_INSIDE_GAIN_M ? best.parts : usual
}

/**
 * A segunda grelha pode já ter uma linha onde a fiada de amarração passa:
 * voava-se duas vezes, e numa área estreita com waypoints repetidos (#155).
 */
function tieRepeated(p1, p2) {
  if (!Number.isInteger(p1.tieStartLine)) return false
  const mid = (s) => [(s[0][0] + s[s.length - 1][0]) / 2, (s[0][1] + s[s.length - 1][1]) / 2]
  const ties = p1.lines.slice(p1.tieStartLine).map(mid)
  return ties.some((q) => p2.lines.some((l) => shortDistM(mid(l), q) < 1))
}

/** O primeiro e o último waypoint de um plano. */
const endsOf = (p) => [p.waypoints[0], p.waypoints[p.waypoints.length - 1]]

/** As grelhas voadas em sequência, num só plano; as estatísticas contam as ligações entre elas. */
function joinGrids(parts, options) {
  const v = options.speed > 0 ? options.speed : 10
  let linkM = 0
  for (let i = 1; i < parts.length; i++) {
    linkM += turf.distance(endsOf(parts[i - 1])[1], endsOf(parts[i])[0], { units: 'meters' })
  }
  const sum = (f) => parts.reduce((acc, p) => acc + (f(p.stats) ?? 0), 0)
  const nadir = parts.length === 3
  return {
    area: parts[0].area,
    lines: parts.flatMap((p) => p.lines),
    waypoints: parts.flatMap((p) => p.waypoints),
    ...concatPerWaypoint(parts),
    nadirStartLine: nadir ? parts[0].stats.lineCount + parts[1].stats.lineCount : null,
    nadirStartWaypoint: nadir ? parts[0].stats.waypointCount + parts[1].stats.waypointCount : null,
    stats: {
      lineCount: sum((s) => s.lineCount),
      waypointCount: sum((s) => s.waypointCount),
      totalLineLengthM: sum((s) => s.totalLineLengthM),
      pathLengthM: sum((s) => s.pathLengthM) + linkM,
      photoCount: parts.some((p) => p.stats.photoCount != null) ? sum((s) => s.photoCount) : null,
      photoCountArea: parts.some((p) => p.stats.photoCountArea != null)
        ? sum((s) => s.photoCountArea)
        : null,
      // cada grelha conta as suas n − 1 inversões; a passagem de uma grelha
      // à seguinte é mais uma, que o KMZ já contava sobre a rota inteira e a
      // lista de voos não (#120)
      flightTimeS: parts.every((p) => p.stats.flightTimeS != null)
        ? sum((s) => s.flightTimeS) + linkM / v + (parts.length - 1) * turnCostS(v)
        : null,
      areaHa: parts[0].stats.areaHa,
      bufferedAreaHa: parts[0].stats.bufferedAreaHa,
    },
  }
}

/**
 * As maneiras de voar as linhas de generateFlightPlan a começar e a acabar
 * noutros extremos (#200): cada grelha com as passagens num sentido ou no
 * outro e do princípio para o fim ou ao contrário. As linhas calculam-se uma
 * vez, e o tempo de cada maneira sabe-se sem montar o plano (`plan`).
 * `valid`: não voa mais fora da área do que o plano, nas ligações entre
 * grelhas (as de dentro de uma grelha já vêm escolhidas, otherRoutes).
 * @param {number[][]} ring
 * @param {any} options as de generateFlightPlan
 * Com `insideLinks`, também não voa mais fora da célula no conjunto das ligações.
 * @param {any} [area] a área toda, quando `ring` é uma célula dela
 * @returns {Array<{flightTimeS: number, ends: number[][], valid: () => boolean, plan: () => any}>}
 */
export function flightPlanWays(ring, options, area = null) {
  const cross = Boolean(options.crosshatch)
  const first = sweepArea(ring, options)
  if (!first || first.error) return []
  const waysOf = (sweep, opts) => {
    const routes = [sweep.route, ...otherRoutes(sweep)]
    const plans = routes.map((r) => /** @type {any} */ (routePlan(sweep, r, opts)))
    if (plans.some((p) => p.error)) return []
    // de trás para a frente, a fiada de amarração continua a ser a última
    if (Number.isInteger(plans[0].tieStartLine)) {
      const swap = (leg) => ({ ...leg, from: leg.to, to: leg.from })
      return [...plans, ...routes.map((r) => routePlan(sweep, [...r].reverse().map(swap), opts))]
    }
    // numa grelha só, a deslocação é a mesma num sentido e no outro
    return cross ? [...plans, ...plans.map(reversePart)] : plans
  }
  let grids = [waysOf(first, options)]
  if (cross) {
    const opts2 = {
      ...options,
      angleDeg: (options.angleDeg + 90) % 360,
      align: options.align2 ?? null,
      tieLine: false,
    }
    const second = sweepArea(ring, opts2)
    if (!second || second.error) return []
    const plain = () => waysOf(first, { ...options, tieLine: false })
    grids.push(waysOf(second, opts2))
    if (grids.some((g) => g.length === 0)) return []
    if (tieRepeated(grids[0][0], grids[1][0])) grids[0] = plain()
    if (options.includeNadir) grids.push(plain())
  }
  const v = options.speed > 0 ? options.speed : 10
  const link = (a, b) => turf.distance(endsOf(a)[1], endsOf(b)[0], { units: 'meters' })
  let ways = grids[0].map((p) => ({ parts: [p], linkM: 0 }))
  for (const grid of grids.slice(1)) {
    ways = ways.flatMap(({ parts, linkM }) =>
      grid
        .map((p) => ({ p, m: link(parts[parts.length - 1], p) }))
        // (dois waypoints a menos de 0,5 m são recusados)
        .filter(({ m }) => m >= 0.5)
        .map(({ p, m }) => ({ parts: [...parts, p], linkM: linkM + m })),
    )
  }
  // as grelhas tal como o plano as voa
  const { insideLinks = false } = options
  const parts0 = cross || insideLinks ? gridParts(ring, options, generateFlightLines) : null
  const now = Array.isArray(parts0) ? parts0 : []
  const outsideM = (parts) => gridLinksOutsideM(parts, area ?? parts[0].area)
  const limitM = (cross ? outsideM(now) : 0) + 1 + 2 * Math.max(0, options.overshootM || 0)
  const inside = nearArea(first.area)
  const cellOutM = (parts) =>
    linksOutsideM(
      parts.flatMap((p) => p.lines),
      inside,
    )
  const cellLimitM = insideLinks ? cellOutM(now) + MIN_INSIDE_GAIN_M : Infinity
  return ways.map(({ parts, linkM }) => ({
    flightTimeS:
      parts.reduce((s, p) => s + p.stats.flightTimeS, 0) +
      linkM / v +
      (parts.length - 1) * turnCostS(v),
    ends: [endsOf(parts[0])[0], endsOf(parts[parts.length - 1])[1]],
    valid: () =>
      (!cross || outsideM(parts) <= limitM) && (!insideLinks || cellOutM(parts) <= cellLimitM),
    plan: () => (cross ? joinGrids(parts, options) : parts[0]),
  }))
}

/** Os metros que as ligações entre grelhas fazem fora da área. */
function gridLinksOutsideM(parts, area) {
  const inside = insideTester(area)
  const ends = parts.map(endsOf)
  const samples = 60
  let out = 0
  for (let i = 1; i < ends.length; i++) {
    const [a, b] = [ends[i - 1][1], ends[i][0]]
    const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    let n = 0
    for (let k = 0; k < samples; k++) {
      const [x, y] = at((k + 0.5) / samples)
      if (!inside(x, y)) n++
    }
    out += (n / samples) * turf.distance(a, b, { units: 'meters' })
  }
  return out
}

/** Ligação entre faixas acima disto quebra o grupo de disparo (areaExport, contagem de fotos). */
export function triggerMaxLinkM(spacingM) {
  return Math.max(2.5 * (Number.isFinite(spacingM) ? spacingM : 0), 60)
}

/**
 * Intervalos de waypoints [início, fim] em que o disparo automático
 * (distância ou tempo) deve estar activo.
 *
 * A serpentina liga o fim de cada linha ao início da seguinte, e o grupo de
 * disparo cobria a rota inteira: em cada ligação continuava a fotografar.
 * Numa viragem normal isso é um par de fotos a mais na berma; numa ligação
 * LONGA — através de uma concavidade, entre as duas grelhas da dupla grelha,
 * entre células — são dezenas de fotos fora da área, e com terrain follow a
 * alturas de trânsito, que só pesam no processamento. Quebra-se o intervalo
 * onde a ligação excede `maxLinkM`; os pontos que o terrain follow inseriu
 * nessa ligação (`perLink`, contados no início da linha seguinte) ficam de
 * fora. Sem quebra, o intervalo continua pelas viragens curtas, como sempre.
 *
 * `lines` em ordem de voo (cada uma um segmento ou uma polilinha);
 * `perLine` waypoints por linha (2 por omissão); `perLink` pontos de
 * ligação no início de cada linha (0 por omissão).
 */
export function triggerRangesForLines(
  lines,
  perLine,
  perLink,
  { maxLinkM } = /** @type {{maxLinkM?: number}} */ ({}),
) {
  const ranges = []
  if (!Array.isArray(lines)) return ranges
  const limit = Number.isFinite(maxLinkM) && maxLinkM > 0 ? maxLinkM : Infinity
  let idx = 0
  let start = 0
  let prevEnd = null
  lines.forEach((seg, i) => {
    const n = perLine?.[i] ?? 2
    if (!(n > 0) || !Array.isArray(seg) || seg.length < 2) return
    const link = perLink?.[i] ?? 0
    const a = seg[0]
    const b = seg[seg.length - 1]
    if (prevEnd && turf.distance(prevEnd, a, { units: 'meters' }) > limit) {
      if (idx - 1 >= start) ranges.push([start, idx - 1])
      start = idx + link
    }
    idx += n
    prevEnd = b
  })
  if (idx - 1 >= start) ranges.push([start, idx - 1])
  return ranges
}

/**
 * R2.10: para planos com grelha nadir no fim, devolve por bloco o índice
 * LOCAL da linha onde o nadir começa: null (bloco sem linhas nadir), 0
 * (bloco inteiramente nadir) ou 0<k<n (misto — rodar o gimbal a −90 no
 * primeiro waypoint dessa linha). `blockLineCounts` pela ordem de voo.
 */
export function nadirLineLocalPerBlock(blockLineCounts, nadirStartLine) {
  if (nadirStartLine == null) return blockLineCounts.map(() => null)
  let global = 0
  return blockLineCounts.map((count) => {
    const local = nadirStartLine - global
    global += count
    if (local >= count) return null
    return Math.max(0, local)
  })
}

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
    flightTimeS += s.flightTimeS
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
      ? Math.max(0.5, maxAreaHa) * 10000 // m²
      : Math.max(60, batteryMin * 60 * (1 - reservePct / 100) - fixedS) // s úteis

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
  // um voo precisa de duas linhas para ter troços de controlo: até lá,
  // levam-se menos troços antes de fechar o voo com uma só linha (#100)
  const MIN_FLIGHT_LINES = 2
  // a figura de calibração longe das linhas faz um voo só seu. As linhas nos
  // dois sentidos vão com as normais, que são as três primeiras: ou cabem
  // todas com a figura, ou ficam todas no voo a seguir
  const figure = plan.calFigure ?? calSet.size
  const alone =
    exact && figure > 0 && figure < calSet.size && tooWide(plan.lines.slice(0, calSet.size + 3))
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
    } else
      fits = cur.cost + lineCost + tiesS(surveyOf(cur.lines).length + 1) + cur.transitS <= budget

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
      ...(exact ? { selfTransitS: selfTransitM(b.lines, zones) / v } : {}),
      // (também a calibração do IMU da L3, sem o modelo medido, #152)
      ...(exact || fixedS > 0 ? { overheadS: fixedS } : {}),
      ...extra,
      ...(ownTies
        ? { ownLines: true, controlFrom: b.controlFrom, controlPlanLines: b.controlPlanLines }
        : {}),
      ...(clipped ? { clipped: true } : {}),
      // o voo que leva a manobra de calibração voa-se primeiro (#105)
      ...(i === 0 && b.lines.some((s) => calSet.has(s)) ? { calibration: true } : {}),
      // só com a figura, sem linhas: o cartão e o nome do ficheiro dizem-no (#231)
      ...(calSet.size > 0 && b.lines.every((s) => calSet.has(s)) ? { calibrationOnly: true } : {}),
    }
  })
}

/**
 * O troço de uma linha de controlo que cruza as linhas de um voo: do
 * primeiro ao último cruzamento, mais o prolongamento em cada extremo, sem
 * sair da linha de controlo do plano. Contas em metros, num plano local.
 * Só contam os cruzamentos no troço útil das linhas (sem o prolongamento,
 * #102). Com menos de dois não há troço (null).
 * `marginM`: quanto o troço útil passa para lá do primeiro e do último
 * cruzamento (a janela de leituras que o processamento ajusta em cada
 * cruzamento); `minUsefulM`: comprimento útil mínimo, a que o troço é
 * alongado, sobre as linhas vizinhas, e abaixo do qual não há troço.
 * @param {number[][]} tie linha de controlo [[lon, lat], [lon, lat]]
 * @param {number[][][]} lines linhas do voo
 * @param {number} overshootM
 * @param {number} [marginM]
 * @param {number} [minUsefulM]
 * @returns {number[][]|null}
 */
export function clipControlLine(tie, lines, overshootM = 0, marginM = 0, minUsefulM = 0) {
  return controlClip(tie, lines, overshootM, marginM, minUsefulM)?.seg ?? null
}

/**
 * Quantas linhas uma linha de controlo cruza no troço útil delas.
 * @param {number[][]} tie
 * @param {number[][][]} lines
 * @param {number} overshootM
 */
export function controlHits(tie, lines, overshootM = 0) {
  return controlCuts(tie, lines, overshootM)?.ts.length ?? 0
}

/** Posições (m, ao longo da linha de controlo) dos cruzamentos úteis. */
function controlCuts(tie, lines, overshootM) {
  const c = controlCutter(tie, overshootM)
  if (!c) return null
  const ts = []
  for (const seg of lines) {
    const t = c.at(seg)
    if (t != null) ts.push(t)
  }
  return { ...c, ts }
}

/** O referencial de uma linha de controlo, e `at(linha)`: onde a cruza (m), ou null. */
function controlCutter(tie, overshootM) {
  const [P, Q] = tie
  const kx = metersPerDegLon(P[1])
  const xy = (p) => [(p[0] - P[0]) * kx, (p[1] - P[1]) * M_PER_DEG_LAT]
  const q = xy(Q)
  const L = Math.hypot(q[0], q[1])
  if (!(L > 0)) return null
  const u = [q[0] / L, q[1] / L]
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0]
  const o = Math.max(0, overshootM)
  const at = (seg) => {
    const a = xy(seg[0])
    const b = xy(seg[seg.length - 1])
    const d = [b[0] - a[0], b[1] - a[1]]
    const den = cross(u, d)
    if (Math.abs(den) < 1e-9) return null
    const t = cross(a, d) / den
    const s = cross(a, u) / den
    // o troço útil da linha: sem o prolongamento (2 mm de folga)
    const len = Math.hypot(d[0], d[1])
    const m = len > 2 * o ? o / len : 0
    const eps = len > 0 ? 0.002 / len : 0
    return s >= m - eps && s <= 1 - m + eps && t >= -1 && t <= L + 1 ? t : null
  }
  return { P, kx, u, L, o, at }
}

function controlClip(tie, lines, overshootM, marginM, minUsefulM) {
  return clipFrom(controlCuts(tie, lines, overshootM), marginM, minUsefulM)
}

/** Folga do comprimento mínimo de um troço de controlo (m), a do processamento. */
const CLIP_TOL_M = 0.05

/** O troço a voar, das posições dos cruzamentos (controlCuts). */
function clipFrom(c, marginM, minUsefulM) {
  if (!c || c.ts.length < 2) return null
  const { P, kx, u, L, o, ts } = c
  const pad = o + Math.max(0, marginM)
  let t0 = Math.max(0, Math.min(...ts) - pad)
  let t1 = Math.min(L, Math.max(...ts) + pad)
  // comprimento útil mínimo: alonga-se para os dois lados, dentro da linha
  const want = Math.max(0, minUsefulM) + 2 * o
  if (t1 - t0 < want) {
    const more = (want - (t1 - t0)) / 2
    t0 -= more
    t1 += more
    if (t0 < 0) {
      t1 = Math.min(L, t1 - t0)
      t0 = 0
    }
    if (t1 > L) {
      t0 = Math.max(0, t0 - (t1 - L))
      t1 = L
    }
    // os troços do plano têm o mínimo à justa, e a conversão entre graus e
    // metros tira-lhes milímetros: com 1e-6 m caíam (#155)
    if (t1 - t0 < want - CLIP_TOL_M) return null
  }
  if (!(t1 - t0 > 1)) return null
  const at = (t) => [P[0] + (u[0] * t) / kx, P[1] + (u[1] * t) / M_PER_DEG_LAT]
  return { seg: [at(t0), at(t1)], n: ts.length }
}
