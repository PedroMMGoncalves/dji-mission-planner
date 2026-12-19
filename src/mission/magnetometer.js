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
  return {
    ...params,
    spacingMode: 'manual',
    overshoot: magOvershootM(params.magCutS, speed),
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
 * @param {{lines: number[][][]}|null} plan
 * @param {{blocks?: Array<{id: number, lines: number[][][]}>|null,
 *   flightLabels?: Record<string, string>|null, overshootM?: number}} [opts]
 * @returns {Array<{line: number, flight: string, startLon: number, startLat: number,
 *   endLon: number, endLat: number, bearingDeg: number, flownM: number, usefulM: number}>}
 */
export function lineTable(plan, { blocks = null, flightLabels = null, overshootM = 0 } = {}) {
  const groups =
    Array.isArray(blocks) && blocks.length > 0
      ? blocks.map((b) => ({ flight: flightLabels?.[b.id] ?? String(b.id), lines: b.lines ?? [] }))
      : [{ flight: '1', lines: plan?.lines ?? [] }]
  const o = Number.isFinite(overshootM) && overshootM > 0 ? overshootM : 0
  const rows = []
  for (const g of groups) {
    for (const seg of g.lines) {
      const a = seg[0]
      const b = seg[seg.length - 1]
      const flownM = turf.distance(a, b, { units: 'meters' })
      // o núcleo: a linha encurtada do prolongamento nos dois extremos
      const cut = flownM > 2 * o ? o : 0
      const f = flownM > 0 ? cut / flownM : 0
      const start = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
      const end = [b[0] + (a[0] - b[0]) * f, b[1] + (a[1] - b[1]) * f]
      rows.push({
        line: rows.length + 1,
        flight: g.flight,
        startLon: start[0],
        startLat: start[1],
        endLon: end[0],
        endLat: end[1],
        bearingDeg: bearingDeg(a, b),
        flownM,
        usefulM: flownM - 2 * cut,
      })
    }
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
  const head = 'line,flight,start_lon,start_lat,end_lon,end_lat,bearing_deg,flown_m,useful_m'
  const esc = (s) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
  const body = rows.map((r) =>
    [
      r.line,
      esc(String(r.flight)),
      r.startLon.toFixed(7),
      r.startLat.toFixed(7),
      r.endLon.toFixed(7),
      r.endLat.toFixed(7),
      r.bearingDeg.toFixed(1),
      r.flownM.toFixed(1),
      r.usefulM.toFixed(1),
    ].join(','),
  )
  return [head, ...body].join('\n') + '\n'
}
