// O comprimento e o tempo de uma rota: viragens, paragens, calibrações e trânsito.
import * as turf from '@turf/turf'
import { shortBearingDeg, shortDistM } from './distance.js'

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
