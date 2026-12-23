/**
 * Cenário sintético do E2E: um relevo analítico (rampa + três colinas) e
 * polígonos sobre ele. O MDT é escrito como GeoTIFF float32 em EPSG:4326 e
 * importado pela interface, tal como um operador faria; a mesma função
 * `ground` serve depois de oráculo para medir a folga ao solo da rota
 * exportada — sem relevo analítico não haveria verdade contra a qual medir.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { makeFloatTiff } from '../lib/geotiff.mjs'

export const lon0 = -9.14
export const lat0 = 38.7
export const mLon = 111320 * Math.cos((lat0 * Math.PI) / 180)
export const toM = (lon, lat) => [(lon - lon0) * mLon, (lat - lat0) * 110574]
export const toLL = (x, y) => [lon0 + x / mLon, lat0 + y / 110574]

const G = (x, y, cx, cy, s) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * s * s))
/** Cota do solo (m) em coordenadas locais métricas. */
export const ground = (x, y) =>
  150 +
  0.05 * x +
  90 * G(x, y, 700, 600, 220) +
  120 * G(x, y, 1800, 1200, 300) +
  60 * G(x, y, 1200, 300, 150)

/**
 * Planície a 150 m com uma cumeada norte-sul de 41,5 m (σ 40 m) em x = 900 m,
 * entre uma base na planície a oeste (x = 650 m) e o rectângulo do cabeço
 * (x 1000..1500 m). Do olho (151,7 m) ao drone a 250 m (100 m sobre a cota
 * da zona), a cumeada tapa a parte do rectângulo a mais de ~600 m da base:
 * quase todo o bloco de leste; o de oeste vê-se, mas na sua orla de leste a
 * cumeada entra em 60 % da zona de Fresnel (2,4 GHz) — à vista, com o rádio
 * em risco. Do alto da cumeada vê-se tudo.
 */
export const RIDGE = { base: 150, height: 41.5, x: 900, sigma: 40, baseX: 650 }
export const ridgeGround = (x) =>
  RIDGE.base + RIDGE.height * Math.exp(-((x - RIDGE.x) ** 2) / (2 * RIDGE.sigma ** 2))

/**
 * Planície a 150 m com dois altos de topo plano (raio 100 m, encostas σ
 * 60 m) e uma cumeada estreita entre o alto de oeste e o rectângulo do
 * cabeço (x 1000..1500 m):
 *  - oeste: topo a 200 m em (650, 1125), o sítio mais alto; vê os dois
 *    blocos dentro do VLOS de 1000 m, mas a cumeada (x = 850 m, 95 m de
 *    altura, σ 35 m: encostas íngremes, sem zona de descolagem) passa pela
 *    linha de rádio para quase todo o rectângulo — o caso de Mata de Vilar;
 *  - leste: topo a 185 m em (1700, 1125), plano, com o rádio livre para os
 *    dois blocos. É aí que a proposta tem de pôr a base.
 */
export const MESAS = {
  base: 150,
  west: { x: 650, y: 1125, top: 200 },
  east: { x: 1700, y: 1125, top: 185 },
  topR: 100,
  sigma: 60,
  ridge: { x: 850, height: 95, sigma: 35 },
}
const mesa = (x, y, m) => {
  const r = Math.hypot(x - m.x, y - m.y)
  const k = r <= MESAS.topR ? 1 : Math.exp(-((r - MESAS.topR) ** 2) / (2 * MESAS.sigma ** 2))
  return MESAS.base + (m.top - MESAS.base) * k
}
export const mesasGround = (x, y) =>
  Math.max(
    MESAS.base +
      MESAS.ridge.height * Math.exp(-((x - MESAS.ridge.x) ** 2) / (2 * MESAS.ridge.sigma ** 2)),
    mesa(x, y, MESAS.west),
    mesa(x, y, MESAS.east),
  )

/** Disco sem dados do MDT `demHole`, em metros locais, debaixo do rectângulo. */
export const HOLE = { x: 1450, y: 1050, r: 150 }

/** Planície a 150 m com um cabeço de 30 m (σ 120 m), no meio do rectângulo do LiDAR. */
export const knollGround = (x, y) => 150 + 30 * G(x, y, 1500, 1000, 120)
/** Rectângulo do LiDAR: 1600 × 900 m, à volta do cabeço. */
export const knollRing = [
  toLL(700, 550),
  toLL(2300, 550),
  toLL(2300, 1450),
  toLL(700, 1450),
  toLL(700, 550),
]

const feature = (rings, type = 'Polygon') =>
  JSON.stringify({ type: 'Feature', properties: {}, geometry: { type, coordinates: rings } })

const closed = (pts) => [...pts, pts[0]]

/** Rectângulo 2,5 × 1,8 km. */
export const rectRing = closed([toLL(200, 150), toLL(2700, 150), toLL(2700, 1950), toLL(200, 1950)])
/** U: o rectângulo com um entalhe x 1000..1900, y 800..1950 — a colina de
 *  120 m em (1800, 1200) fica DENTRO do entalhe, por onde passam as ligações. */
export const uRing = closed([
  toLL(200, 150),
  toLL(2700, 150),
  toLL(2700, 1950),
  toLL(1900, 1950),
  toLL(1900, 800),
  toLL(1000, 800),
  toLL(1000, 1950),
  toLL(200, 1950),
])
const small = (lon, lat) =>
  closed([
    [lon, lat],
    [lon + 0.001, lat],
    [lon + 0.001, lat + 0.001],
    [lon, lat + 0.001],
  ])

/** O rectângulo do cabeço: 500 × 250 m (dois quadrados de 250 m do mosaico). */
export const hillRing = closed([
  toLL(1000, 1000),
  toLL(1500, 1000),
  toLL(1500, 1250),
  toLL(1000, 1250),
])

/** Escreve os ficheiros do cenário em `dir` e devolve os caminhos. */
export async function makeFixtures(dir) {
  const originX = -9.145
  const originY = 38.725
  const scale = 0.0001 // ~8,7 m × 11 m por píxel
  const width = 420
  const height = 270
  const tif = makeFloatTiff({
    width,
    height,
    originX,
    originY,
    scale,
    nodata: -9999,
    geoKeys: { GTModelTypeGeoKey: 2, GeographicTypeGeoKey: 4326 },
    valueAt: (px, py) => {
      const [x, y] = toM(originX + (px + 0.5) * scale, originY - (py + 0.5) * scale)
      return ground(x, y)
    },
  })
  // MDT largo (~13 km x 10 km, ~45 m): cobre muito mais do que o recorte
  // da área, para o recorte voltar a sair do mesmo ficheiro quando a
  // geometria cresce
  const bigX = -9.21
  const bigY = 38.77
  const bigScale = 0.0005
  const big = makeFloatTiff({
    width: 300,
    height: 180,
    originX: bigX,
    originY: bigY,
    scale: bigScale,
    nodata: -9999,
    geoKeys: { GTModelTypeGeoKey: 2, GeographicTypeGeoKey: 4326 },
    valueAt: (px, py) => {
      const [x, y] = toM(bigX + (px + 0.5) * bigScale, bigY - (py + 0.5) * bigScale)
      return ground(x, y)
    },
  })
  const ridgeTif = makeFloatTiff({
    width,
    height,
    originX,
    originY,
    scale,
    nodata: -9999,
    geoKeys: { GTModelTypeGeoKey: 2, GeographicTypeGeoKey: 4326 },
    valueAt: (px, py) => {
      const [x] = toM(originX + (px + 0.5) * scale, originY - (py + 0.5) * scale)
      return ridgeGround(x)
    },
  })
  const mesasTif = makeFloatTiff({
    width,
    height,
    originX,
    originY,
    scale,
    nodata: -9999,
    geoKeys: { GTModelTypeGeoKey: 2, GeographicTypeGeoKey: 4326 },
    valueAt: (px, py) => {
      const [x, y] = toM(originX + (px + 0.5) * scale, originY - (py + 0.5) * scale)
      return mesasGround(x, y)
    },
  })
  const knollTif = makeFloatTiff({
    width,
    height,
    originX,
    originY,
    scale,
    nodata: -9999,
    geoKeys: { GTModelTypeGeoKey: 2, GeographicTypeGeoKey: 4326 },
    valueAt: (px, py) =>
      knollGround(...toM(originX + (px + 0.5) * scale, originY - (py + 0.5) * scale)),
  })
  // encosta uniforme (~14°, a subir para este): a sugestão de declive do
  // painel só aparece a partir de 8°
  const steepTif = makeFloatTiff({
    width,
    height,
    originX,
    originY,
    scale,
    nodata: -9999,
    geoKeys: { GTModelTypeGeoKey: 2, GeographicTypeGeoKey: 4326 },
    valueAt: (px, py) => {
      const [x] = toM(originX + (px + 0.5) * scale, originY - (py + 0.5) * scale)
      return 150 + 0.25 * x
    },
  })
  // o MDT do rectângulo com um disco de 150 m sem dados (nodata) debaixo da
  // rota, a meio da área: um tile em falta ou uma zona sem dados (M2-T1)
  const holeTif = makeFloatTiff({
    width,
    height,
    originX,
    originY,
    scale,
    nodata: -9999,
    geoKeys: { GTModelTypeGeoKey: 2, GeographicTypeGeoKey: 4326 },
    valueAt: (px, py) => {
      const [x, y] = toM(originX + (px + 0.5) * scale, originY - (py + 0.5) * scale)
      return Math.hypot(x - HOLE.x, y - HOLE.y) <= HOLE.r ? -9999 : ground(x, y)
    },
  })
  const paths = {
    demKnoll: join(dir, 'cabeco-lidar.tif'),
    knoll: join(dir, 'lidar.geojson'),
    demHole: join(dir, 'buraco.tif'),
    demSteep: join(dir, 'encosta.tif'),
    projected: join(dir, 'projectada.geojson'),
    demMesas: join(dir, 'mesas.tif'),
    demRidge: join(dir, 'cumeada.tif'),
    hill: join(dir, 'cabeco.geojson'),
    demBig: join(dir, 'grande.tif'),
    dem: join(dir, 'dem.tif'),
    rect: join(dir, 'rect.geojson'),
    u: join(dir, 'u.geojson'),
    multi: join(dir, 'multi.geojson'),
  }
  writeFileSync(paths.dem, Buffer.from(await tif.arrayBuffer()))
  writeFileSync(paths.demKnoll, Buffer.from(await knollTif.arrayBuffer()))
  writeFileSync(paths.knoll, feature([knollRing]))
  writeFileSync(paths.demSteep, Buffer.from(await steepTif.arrayBuffer()))
  writeFileSync(paths.demHole, Buffer.from(await holeTif.arrayBuffer()))
  // coordenadas em metros (PT-TM06) sem CRS declarado: a importação pergunta o sistema
  writeFileSync(
    paths.projected,
    feature([
      closed([
        [-87000, -105000],
        [-86500, -105000],
        [-86500, -104600],
        [-87000, -104600],
      ]),
    ]),
  )
  writeFileSync(paths.demRidge, Buffer.from(await ridgeTif.arrayBuffer()))
  writeFileSync(paths.demMesas, Buffer.from(await mesasTif.arrayBuffer()))
  writeFileSync(paths.hill, feature([hillRing]))
  writeFileSync(paths.demBig, Buffer.from(await big.arrayBuffer()))
  writeFileSync(paths.rect, feature([rectRing]))
  writeFileSync(paths.u, feature([uRing]))
  writeFileSync(
    paths.multi,
    feature([[rectRing], [small(-9.16, 38.69)], [small(-9.1, 38.73)]], 'MultiPolygon'),
  )
  return paths
}
