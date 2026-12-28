/**
 * Medidas dos KMZ de uma campanha a meio, com contas próprias: nada do que a aplicação diz
 * dos voos entra aqui, só os waypoints dos ficheiros. As linhas são este-oeste (rumo 90°).
 */
import JSZip from 'jszip'
import { buildAreaExport } from '../../src/mission/areaExport.js'
import { areaExportInput } from '../../src/mission/areaPipeline/exportInput.js'
import {
  matchFlightLog,
  flownMissionOf,
  planFlights,
  withFlownMission,
} from '../../src/mission/flownBlock.js'
import { freezeFlights } from '../../src/mission/fixedFlights.js'
import { missionWpml } from '../../src/mission/missionWpml.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { buildBlocksZip } from '../../src/utils/exporters.js'

const R = 6371008.8
const RAD = Math.PI / 180
const O = [-7.6, 39.95]
const KX = RAD * R * Math.cos(O[1] * RAD)
const KY = RAD * R
export const P = ([x, y]) => [O[0] + x / KX, O[1] + y / KY]
export const metros = ([lon, lat]) => [(lon - O[0]) * KX, (lat - O[1]) * KY]
export const quadrado = (x, y, a, b = a) => [
  [x, y],
  [x + a, y],
  [x + a, y + b],
  [x, y + b],
]

export const CAMPO = [
  [0, 0],
  [1300, 120],
  [1250, 1050],
  [-80, 950],
]
export const BASES = [
  { id: 'a', label: 'A', point: P([360, 30]) },
  { id: 'b', label: 'B', point: P([1100, 820]) },
]
/** O magnetómetro em blocos, com a figura de calibração: a campanha da folha de campo. */
export const campanha = ({ campo = CAMPO, params = {}, split = {}, ...mais } = {}) => ({
  missionName: 'campo',
  drone: { aircraftId: 'M400', payloadId: 'R3' },
  ring: campo.map(P),
  holes: [],
  battery: { usefulMin: 28 },
  params: {
    ...{ altitude: 15, manualSpacing: 30, speed: 10, angle: 90 },
    ...{ magCalibration: true, magCalPlaced: true },
    magCalLon: P([250, 300])[0],
    magCalLat: P([250, 300])[1],
    ...params,
  },
  split: { mode: 'blocks', ...split },
  bases: BASES,
  ...mais,
})

const missao = (m) => ({
  altitudeM: m.params.altitude,
  spacingM: m.spacingM,
  payloadId: m.drone.payloadId,
  sensor: m.sensor,
  payload: m.payload,
  tuning: m.tuning,
  figureM: m.terrainResult ? m.params.magCalHeightM : 0,
})

/** O plano, os rótulos, o que o registo guardaria de cada voo e os KMZ. */
export async function planear(projecto, opts = { vlosM: 600 }) {
  const m = planMissionFromProject(projecto, opts)
  const layout = m.blocks ? m.layoutOf(m.blocks) : null
  const rotulo = (b) => layout?.byBlock[b.id]?.flightLabel ?? String(b.id)
  const voos = planFlights(withFlownMission(m.blocks, missao(m)), layout?.byBlock)
  return { m, layout, voos, rotulos: (m.blocks ?? []).map(rotulo) }
}
export const registo = (plano, feitos) =>
  plano.voos
    .filter((v) => feitos.includes(v.label))
    .map((v) => ({ n: v.label, fim: '10:00', bloco: v.bloco }))
export const feitosEm = (rows, plano) => [...matchFlightLog(rows, plano.voos).done].sort()

/** Os voos feitos de um plano, fixos: o que fica no projecto. */
export const fixar = ({ m, layout }, feitos) =>
  freezeFlights({
    plan: m.planOk,
    blocks: m.blocks,
    byBlock: layout.byBlock,
    done: new Set(feitos),
    split: m.split,
    gridCells: null,
    planRing: m.noFly ? m.noFly.ring : m.ring,
    planHoles: m.noFly ? m.noFly.holes : m.holes,
    noFly: m.noFly,
    options: m.options,
    mission: flownMissionOf(missao(m)),
  })

/** Os KMZ do plano: o rótulo e os waypoints em metros, lidos do waylines.wpml. */
export async function ficheiros({ m, layout }) {
  const out = buildAreaExport(
    areaExportInput({
      missionName: 'campo',
      plan: m.planOk,
      terrainResult: m.terrainResult,
      blocks: m.blocks,
      layout,
      options: m.options.export,
      wpml: missionWpml(m.aircraft, m.payload),
      intervalS: null,
      safety: null,
    }),
  )
  const zip = await JSZip.loadAsync(
    await (await buildBlocksZip(out.params, out.blocks)).arrayBuffer(),
  )
  const voos = []
  for (const nome of Object.keys(zip.files)) {
    const kmz = await JSZip.loadAsync(await zip.file(nome).async('arraybuffer'))
    const xml = await kmz.file('wpmz/waylines.wpml').async('string')
    const pts = [...xml.matchAll(/<coordinates>\s*([-\d.]+),([-\d.]+)/g)].map((c) =>
      metros([Number(c[1]), Number(c[2])]),
    )
    voos.push({
      rotulo: /_([A-Z?]+-\d+)[^_]*\.kmz$/.exec(nome)[1].replace(/-0+/, '-'),
      nome,
      xml,
      pts,
    })
  }
  return voos
}

/** As linhas do levantamento e as de controlo de uma rota. */
export function trocos(pts, minimoM = 60) {
  const segs = pts.slice(1).map((b, i) => [pts[i], b])
  const alto = (s) =>
    Boolean(s) && Math.abs(s[1][1] - s[0][1]) >= 45 && Math.abs(s[1][0] - s[0][0]) < 1.5
  const linhas = segs
    // (de uma linha de controlo para a seguinte vai-se a direito, sem levantar)
    .filter((_, i) => !(alto(segs[i - 1]) && alto(segs[i + 1])))
    .filter(([a, b]) => Math.abs(b[0] - a[0]) >= minimoM && Math.abs(b[1] - a[1]) < 1.5)
    .map(([a, b]) => ({
      y: (a[1] + b[1]) / 2,
      x0: Math.min(a[0], b[0]),
      x1: Math.max(a[0], b[0]),
    }))
  const controlo = segs
    .filter(([a, b]) => Math.abs(b[1] - a[1]) >= 25 && Math.abs(b[0] - a[0]) < 1.5)
    .map(([a, b]) => {
      const [x, y0, y1] = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]), Math.max(a[1], b[1])]
      const cruza = linhas.filter(
        (l) => l.y >= y0 - 1 && l.y <= y1 + 1 && x > l.x0 + 5 && x < l.x1 - 5,
      )
      return { x, y0, y1, cruza }
    })
    .filter((c) => c.cruza.length >= 2)
  return { linhas, controlo }
}

const dentro = ([x, y], ring) =>
  ring.reduce((d, a, i) => {
    const b = ring[(i + 1) % ring.length]
    return a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]) ? !d : d
  }, false)
const aoSegmento = ([x, y], a, b) => {
  const d = [b[0] - a[0], b[1] - a[1]]
  const t = ((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2)
  const k = Math.min(1, Math.max(0, t))
  return Math.hypot(x - a[0] - k * d[0], y - a[1] - k * d[1])
}
const longe = (p, ring) =>
  dentro(p, ring)
    ? 0
    : Math.min(...ring.map((a, i) => aoSegmento(p, a, ring[(i + 1) % ring.length])))

/**
 * O chão da área, ponto a ponto: a que distância fica da linha mais próxima (a da mesma
 * abcissa, com a folga da ponta de uma linha) e quantas vezes se voa cada linha.
 * @param {Array<{linhas: any[]}>} voos
 * @param {{campo: number[][], zonas?: number[][][], faixaM?: number, ponta?: number}} o
 *   `faixaM`: à volta de uma zona não se levanta
 */
export function chao(
  voos,
  { campo, zonas = [], faixaM = 26, ponta = 12, passo = 10, espacoM = 30 },
) {
  const linhas = voos.flatMap((v) => v.linhas)
  const [xs, ys] = [campo.map((p) => p[0]), campo.map((p) => p[1])]
  let pontos = 0
  let fora = 0
  let pior = 0
  const falhas = []
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += passo)
    for (let y = Math.min(...ys); y <= Math.max(...ys); y += passo) {
      if (!dentro([x, y], campo) || zonas.some((z) => longe([x, y], z) < faixaM)) continue
      pontos++
      const d = linhas.reduce(
        (m, l) => (x >= l.x0 - ponta && x <= l.x1 + ponta ? Math.min(m, Math.abs(l.y - y)) : m),
        Infinity,
      )
      pior = Math.max(pior, Math.min(d, 999))
      // a meio de duas linhas; junto de uma zona, a linha seguinte pode já estar cortada
      const perto = zonas.some((z) => longe([x, y], z) < faixaM + espacoM)
      const beira = campo.some(
        (a, i) => aoSegmento([x, y], a, campo[(i + 1) % campo.length]) < espacoM,
      )
      if (d > (perto || beira ? 1.1 : 0.6) * espacoM) {
        fora++
        if (falhas.length < 8) falhas.push([Math.round(x), Math.round(y), Math.round(d)])
      }
    }
  return { pontos, fora, pior, falhas }
}

/** Os intervalos entre linhas vizinhas, em cortes de `passo` m, com as repetidas juntas. */
export function espacamentos(voos, { campo, passo = 25 }) {
  const linhas = voos.flatMap((v) => v.linhas)
  const xs = campo.map((p) => p[0])
  const out = []
  for (let x = Math.min(...xs) + 5; x < Math.max(...xs); x += passo) {
    const ys = linhas
      .filter((l) => x >= l.x0 && x <= l.x1)
      .map((l) => l.y)
      .sort((a, b) => a - b)
      .filter((y, i, t) => i === 0 || y - t[i - 1] > 1.5)
    for (let i = 1; i < ys.length; i++) out.push({ x, y: ys[i], m: ys[i] - ys[i - 1] })
  }
  return out
}

export const compridos = (linhas) => linhas.reduce((s, l) => s + l.x1 - l.x0, 0)

/** Os metros das linhas `novas` por cima das `voadas`. */
export function repetidos(novas, voadas) {
  let m = 0
  for (const n of novas) {
    const cortes = voadas
      .filter((v) => Math.abs(v.y - n.y) < 3)
      .map((v) => [Math.max(v.x0, n.x0), Math.min(v.x1, n.x1)])
      .filter(([a, b]) => b > a)
      .sort((a, b) => a[0] - b[0])
    let ate = -Infinity
    for (const [a, b] of cortes) {
      m += Math.max(0, b - Math.max(a, ate))
      ate = Math.max(ate, b)
    }
  }
  return m
}

/** Os metros do troço ab por cima da caixa {x0, x1, y0, y1}. */
function porCima([a, b], c) {
  let [t0, t1] = [0, 1]
  for (const [k, lo, hi] of [
    [0, c.x0, c.x1],
    [1, c.y0, c.y1],
  ]) {
    const d = b[k] - a[k]
    if (Math.abs(d) < 1e-9) {
      if (a[k] <= lo || a[k] >= hi) return 0
      continue
    }
    const [p, q] = [(lo - a[k]) / d, (hi - a[k]) / d]
    t0 = Math.max(t0, Math.min(p, q))
    t1 = Math.min(t1, Math.max(p, q))
  }
  return t1 > t0 ? (t1 - t0) * Math.hypot(b[0] - a[0], b[1] - a[1]) : 0
}

/**
 * Quantos metros de chão já voado atravessa a pior ligação entre linhas de um voo novo.
 * Não conta a junta (o que as linhas novas partilham com as voadas na ponta, 40 m, e o
 * prolongamento delas) nem a viragem
 * de uma linha para a do lado.
 * @param {{pts: number[][], linhas: any[]}} voo
 * @param {any[]} voadas as linhas dos voos feitos
 */
export function atravessa({ pts, linhas }, voadas, { juntaM = 60, espacoM = 30 } = {}) {
  const caixas = voadas
    .map((l) => ({ x0: l.x0 + juntaM, x1: l.x1 - juntaM, y: l.y }))
    .filter((c) => c.x1 > c.x0)
    .map((c) => ({ ...c, y0: c.y - espacoM / 2, y1: c.y + espacoM / 2 }))
  const linhaDe = (a, b) =>
    linhas.find(
      (l) =>
        Math.abs(b[1] - a[1]) < 1.5 &&
        Math.abs((a[1] + b[1]) / 2 - l.y) < 0.01 &&
        Math.abs(Math.min(a[0], b[0]) - l.x0) < 0.01,
    )
  let pior = 0
  let antes = null
  let desde = 0
  for (let i = 0; i + 1 < pts.length; i++) {
    const l = linhaDe(pts[i], pts[i + 1])
    if (!l) continue
    const aoLado =
      antes &&
      Math.abs(l.y - antes.y) <= 1.6 * espacoM &&
      Math.min(l.x1, antes.x1) > Math.max(l.x0, antes.x0)
    if (antes && !aoLado) {
      let m = 0
      for (let k = desde; k < i; k++) for (const c of caixas) m += porCima([pts[k], pts[k + 1]], c)
      pior = Math.max(pior, m)
    }
    antes = l
    desde = i + 1
  }
  return pior
}

/** Números ao acaso, os mesmos para a mesma semente. */
export const acaso = (s) => () => {
  s |= 0
  s = (s + 0x6d2b79f5) | 0
  let t = Math.imul(s ^ (s >>> 15), 1 | s)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const CAMARA = {
  drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
  params: {
    ...{ altitude: 60, manualSpacing: 30, spacingMode: 'manual' },
    ...{ magCalibration: false, magCalPlaced: false },
  },
}

/**
 * Uma campanha a meio: alguns voos feitos, ao acaso, e depois uma ou duas zonas em chão por
 * voar. `antes` é o plano inteiro, `depois` o do resto e `raiz` o da mesma área sem voos
 * fixos; os voos vêm medidos (trocos), com `figura` no que só leva a de calibração.
 */
export async function aMeioDaCampanha(semente, { modo, camara = false }) {
  const r = acaso(semente)
  const projecto = campanha({
    split: { mode: modo, ...(modo === 'area' ? { maxAreaHa: 15 } : {}) },
    ...(camara ? CAMARA : {}),
  })
  const medir = async (p) => {
    const figuras = new Set(p.m.blocks.flatMap((b, i) => (b.calibrationOnly ? [p.rotulos[i]] : [])))
    return (await ficheiros(p)).map((v) => ({
      ...v,
      ...trocos(v.pts),
      figura: figuras.has(v.rotulo),
    }))
  }
  const antes = await planear(projecto)
  const voosAntes = await medir(antes)
  const feitos = antes.rotulos.filter(() => r() < 0.4)
  if (!feitos.length) feitos.push(antes.rotulos[1] ?? antes.rotulos[0])
  const voadas = voosAntes.filter((v) => feitos.includes(v.rotulo)).flatMap((v) => v.linhas)
  const quantas = 1 + Math.floor(r() * 2)
  const zonas = []
  for (let k = 0; k < 60 && zonas.length < quantas; k++) {
    const [a, b, x, y] = [30 + r() * 120, 30 + r() * 120, r() * 1200, r() * 950]
    const toca = (l) => l.y > y - 45 && l.y < y + b + 45 && l.x1 > x - 45 && l.x0 < x + a + 45
    if (!voadas.some(toca)) zonas.push(quadrado(x, y, a, b))
  }
  const split = { ...projecto.split, outsideZones: zonas.map((z) => z.map(P)) }
  const depois = await planear({
    ...projecto,
    split: { ...split, fixedFlights: fixar(antes, feitos) },
  })
  const raiz = await planear({ ...projecto, split })
  const voos = await medir(depois)
  return {
    ...{ antes, depois, raiz, feitos, voadas, zonas, voosAntes, voos },
    voosRaiz: await medir(raiz),
    novos: voos.filter((v) => !feitos.includes(v.rotulo) && !v.figura),
  }
}
