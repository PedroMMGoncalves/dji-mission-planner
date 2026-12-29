/**
 * Missões ao acaso do magnetómetro em células («Bateria» e «Quadrícula»), com e sem a figura
 * de calibração, medidas nos KMZ: o waylines.wpml de cada voo, tal como sai no ZIP.
 */
import { acaso, campanha, ficheiros, P, planear, quadrado } from './medir-voos-fixos.mjs'

/** O relevo: ondas de 6 m sobre uma encosta. */
const relevo = (k, g) => ({
  bbox: [-8, 39.5, -7, 40.5],
  resolutionM: 10,
  verticalDatum: {},
  elevationAt: (lon, lat) => 180 + 6 * Math.sin((lon + 7.6) * 900 + k) + g * ((lat - 39.95) * 1000),
})

/** Quatro células importadas de 300 m, pegadas. */
const GRELHA = [
  [0, 0],
  [300, 0],
  [0, 300],
  [300, 300],
].map(([x, y]) => quadrado(x, y, 300).map(P))

/**
 * @param {number} semente
 * @param {string} modo a divisão
 * @param {{grelha?: boolean, semBases?: boolean}} [o] `grelha`: as células vêm num ficheiro
 * @returns {{com: any, sem: any, opts: any}} os projectos com e sem calibração
 */
export function missao(semente, modo, { grelha = false, semBases = false } = {}) {
  const r = acaso(semente)
  const entre = (a, b) => a + r() * (b - a)
  const [w, h] = [entre(700, 2200), entre(600, 1800)]
  const campo = [
    [0, 0],
    [w, entre(0, 150)],
    [w - entre(0, 150), h],
    [-entre(0, 100), h - entre(0, 150)],
  ]
  const bases = Array.from({ length: 1 + Math.floor(r() * 6) }, (_, i) => ({
    ...{ id: `b${i}`, label: 'ABCDEFGH'[i] },
    point: P([entre(-100, w), entre(-100, h)]),
  }))
  const lado = 30 + r() * 100
  const zona = r() < 0.5 ? [quadrado(entre(100, w - 200), entre(100, h - 200), lado).map(P)] : []
  const terreno = r() < 0.6
  const params = {
    ...{ altitude: 30, manualSpacing: 50, angle: Math.round(entre(0, 179)) },
    ...{ magCalHeightM: 30 + Math.round(entre(0, 60)), magCalSideM: 100 },
    magCalFromPoint: r() < 0.3,
  }
  const [lon, lat] = P([entre(-150, w + 100), entre(-150, h + 100)])
  const lados = { tileSize: 250 + 50 * Math.floor(r() * 6), outsideZones: zona }
  const escolhas = r()
  const projecto = (on) =>
    campanha({
      campo,
      bases: semBases ? [] : bases,
      ...(grelha ? { ring: quadrado(0, 0, 600).map(P), cells: GRELHA } : {}),
      params: { ...params, magCalibration: on, magCalLon: lon, magCalLat: lat },
      // em «Bateria», os quadrados com que ficam os projectos com voos feitos: os outros
      // dividem-se em «Blocos» (bateria-ligada.test.mjs)
      split: { mode: modo, ...lados, ...(modo === 'battery' ? { keptCells: true } : {}) },
      ...(terreno ? { terrainFollow: { enabled: true, tolerance: 3 } } : {}),
      // uma célula desligada, ou um bloco com a base escolhida à mão
      disabledTiles: escolhas < 0.4 ? [1] : [],
      ...(escolhas > 0.6 ? { blockBase: { 3: bases[bases.length - 1].id } } : {}),
    })
  const terrain = relevo(entre(0, 6), entre(-3, 3))
  return {
    ...{ com: projecto(true), sem: projecto(false) },
    opts: { vlosM: 600, ...(terreno ? { terrain } : {}) },
  }
}

/** As duas missões planeadas, com os ficheiros de cada uma. */
export async function comESem(semente, modo, o = {}) {
  const { com, sem, opts } = missao(semente, modo, o)
  const [a, b] = [await planear(com, opts), await planear(sem, opts)]
  if (!a.m.blocks?.length || !b.m.blocks?.length) return null
  return { com: a, sem: b, voosCom: await ficheiros(a), voosSem: await ficheiros(b) }
}
