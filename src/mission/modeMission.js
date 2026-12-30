/**
 * A missão de um separador que não é o da Área (face, órbita, corredor e circular), lida dos
 * ficheiros que ele exporta: um voo por KMZ, com o nome, a distância, o tempo, as alturas e o
 * RTH que o exportador escreve (blockExportParams e routeFacts). O relatório, as fichas de
 * campo e a checklist recebem-na na forma da missão de área (blocos, disposição por bases,
 * números), e nenhum refaz a conta: o papel é a exportação. Lógica pura.
 */
import { convexHull } from './baseLayout.js'
import { CALIBRATION_LABEL } from './calibrationFlight.js'
import { opsSummary } from './opsSummary.js'
import { photosAtWaypoints } from './photoPoints.js'
import { blockWorstTransitM, blockWorstVlosM } from './takeoffZones.js'
import { blockExportParams, routeFacts } from '../utils/exporters.js'
import { routeLengthM } from '../utils/geo/flightTime.js'

/** A cor do alvo de onde se descola sem base marcada: um cinzento, que não é de nenhuma base. */
const TARGET_COLOR = '#cbd5e1'

const fin = (v) => typeof v === 'number' && Number.isFinite(v)

/**
 * @typedef {object} ModeFlightInfo o que o ficheiro não diz do voo
 * @property {string|null} [label] o rótulo do painel (C-1); por omissão, o número
 * @property {any} [base] a base de onde descola
 * @property {number|null} [photoCount] com o disparo por distância, as do plano
 * @property {number[][][]|null} [lines] as linhas ou passagens dele (o azimute)
 */

/**
 * @param {object} o
 * @param {'face'|'orbit'|'corridor'|'circular'} o.mode
 * @param {{params: any, blocks: any[]|null}|null} o.out o que se exporta: os argumentos de
 *   exportWPMLKmz, ou com `blocks` os de exportBlocksZip
 * @param {ModeFlightInfo[]} o.flights pela ordem dos ficheiros
 * @param {any[]} [o.rows] as bases do projecto (summarizeBases)
 * @param {{point: number[], refElev: number|null}|null} [o.target] sem base escolhida, na face e
 *   na órbita: o chão do alvo, de onde se contam as alturas
 * @param {number|null} [o.vlosM]
 * @param {number|null} [o.usefulMin]
 * @param {any} [o.stats] os números do plano (a área do circular)
 * @param {any} [o.mission] a missão que o registo guarda com cada voo (FlownMission)
 * @param {(flights: Array<{timeS: number, transitS: number}>) => any} [o.setsOf]
 * @returns {null | {mode: string, blocks: any[], layout: any, rows: any[], files: any[],
 *   stats: any, ops: any, lines: number[][][], rthInfo: any, target: any}}
 */
export function modeMission({
  mode,
  out,
  flights,
  rows = [],
  target = null,
  vlosM = null,
  usefulMin = null,
  stats = null,
  mission = null,
  setsOf = () => null,
}) {
  if (!(out?.params?.waypoints?.length >= 2)) return null
  const files = out.blocks
    ? out.blocks.map((b) => blockExportParams(out.params, b))
    : [{ ...out.params }]
  const rowOf = new Map(rows.map((r) => [r.id, r]))
  /** @type {Record<string, any>} */
  const byBlock = {}
  const blocks = files.map((params, i) => {
    const id = i + 1
    const info = flights[i] ?? {}
    const facts = routeFacts(params)
    const label = info.label ?? String(id)
    const base = info.base ? (rowOf.get(info.base.id) ?? null) : null
    const waypoints = params.waypoints.map((w) => [w[0], w[1], w[2] ?? params.altitude])
    const transitM = base
      ? blockWorstTransitM(base, waypoints[0], waypoints[waypoints.length - 1])
      : 0
    const worstVlosM = base ? blockWorstVlosM(base, convexHull(waypoints)) : null
    byBlock[id] = {
      flight: id,
      flightLabel: label,
      transitM,
      transitS: params.speed > 0 ? transitM / params.speed : 0,
      worstVlosM,
      withinVlos: !(fin(worstVlosM) && fin(vlosM) && worstVlosM > vlosM),
      ...(base ? { baseId: base.id, baseLabel: base.label, color: base.color } : {}),
    }
    const shots = photosAtWaypoints(waypoints, params.perWaypoint).length
    return {
      id,
      name: params.name,
      waypoints,
      lines: [waypoints],
      ...(info.lines ? { passes: info.lines } : {}),
      timeS: facts.routeS,
      routeM: facts.distanceM,
      lengthM: facts.distanceM,
      photoCount: info.photoCount ?? shots,
      facts,
      flownMission: {
        ...mission,
        modo: mode,
        rota: Math.round(facts.distanceM),
        // a face e a órbita sobem na vertical, e o relevo não lhes muda a rota
        ...(mode === 'corridor' || mode === 'circular'
          ? {
              planta: Math.round(routeLengthM(waypoints.map(([lon, lat]) => [lon, lat]))),
            }
          : {}),
      },
    }
  })
  const sum = (f) => blocks.reduce((n, b) => n + (f(b) ?? 0), 0)
  const used = rows
    .map((r) => ({
      ...r,
      blockIds: blocks.filter((b) => byBlock[b.id].baseId === r.id).map((b) => b.id),
    }))
    .filter((r) => r.blockIds.length > 0)
  // sem base, as alturas contam do chão do alvo: a ficha é a desse sítio
  const place =
    used.length === 0 && target?.point
      ? [
          {
            id: 'target',
            target: mode,
            label: CALIBRATION_LABEL,
            color: TARGET_COLOR,
            point: target.point,
            radiusM: null,
            requestedRadiusM: null,
            noTerrain: false,
            refElev: target.refElev,
            gainM: null,
            blockIds: blocks.map((b) => b.id),
          },
        ]
      : []
  const rths = blocks.map((b) => b.facts.rthM)
  return {
    mode,
    blocks,
    layout: { byBlock, hasBases: used.length > 0 || place.length > 0 },
    rows: [...used, ...place],
    files: blocks.map((b) => ({ blockId: b.id, file: `${b.name}.kmz` })),
    stats: {
      flightTimeS: sum((b) => b.timeS),
      pathLengthM: sum((b) => b.routeM),
      waypointCount: sum((b) => b.waypoints.length),
      photoCount: sum((b) => b.photoCount),
      areaHa: mode === 'circular' && fin(stats?.areaHa) ? stats.areaHa : null,
    },
    ops: opsSummary({
      blocks,
      byBlock,
      usefulMin,
      bases: used.length,
      sets: setsOf(blocks.map((b) => ({ timeS: b.timeS, transitS: byBlock[b.id].transitS }))),
    }),
    // a rota de cada voo, para o mapa
    lines: blocks.map((b) => b.waypoints),
    rthInfo: {
      minM: Math.min(...rths),
      maxM: Math.max(...rths),
      takeoffM: blocks[0].facts.takeoffM,
      rthManual: fin(out.params.rthHeightM),
      takeoffManual: fin(out.params.takeOffSecurityHeightM),
      byFlight: blocks.map((b) => ({
        flight: byBlock[b.id].flightLabel,
        ceilingM: b.facts.hmaxM,
        rthM: b.facts.rthM,
      })),
    },
    target: place[0] ?? null,
  }
}
