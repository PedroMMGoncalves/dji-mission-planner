/** Missões em áreas convexas, sem buracos nem zonas, e a rota de cada uma em metros. */
const KX = 111320 * Math.cos((38.04 * Math.PI) / 180)
const KY = 110950
const P = ([x, y]) => [-8.42 + x / KX, 38.04 + y / KY]

const RINGS = {
  rectangulo: [
    [0, 0],
    [700, 0],
    [700, 420],
    [0, 420],
  ],
  quadrado: [
    [0, 0],
    [500, 0],
    [500, 500],
    [0, 500],
  ],
  octogono: [
    [200, 0],
    [500, 0],
    [700, 200],
    [700, 450],
    [500, 650],
    [200, 650],
    [0, 450],
    [0, 200],
  ],
}
const M400 = (payloadId) => ({ aircraftId: 'M400', payloadId })
const M3E = { aircraftId: 'M3E', payloadId: 'M3E_WIDE' }
const CAMERA = { altitude: 100, speed: 8, frontOverlap: 80, sideOverlap: 60, overshoot: 20 }
const LIDAR = { altitude: 100, speed: 8, sideOverlap: 20 }
const MAG = { altitude: 50, manualSpacing: 60, speed: 10 }
const SENSORS = {
  camera: [M3E, CAMERA],
  dupla: [M3E, { ...CAMERA, crosshatch: true, includeNadir: true }],
  lidar: [M400('L3'), { ...LIDAR, tieLine: true }],
  'lidar-dupla': [M400('L3'), { ...LIDAR, crosshatch: true }],
  mag: [M400('R3'), MAG],
  'mag-margem': [M400('R3'), { ...MAG, magMargin: true, magMarginM: 60 }],
}

/** @returns {Array<[string, any]>} o nome e o projecto de cada caso */
export const cases = () =>
  Object.entries(RINGS).flatMap(([shape, ring]) =>
    Object.entries(SENSORS).flatMap(([sensor, [drone, params]]) =>
      [0, 30].flatMap((angle) =>
        ['none', 'tiles', 'battery', 'lines'].map((mode) => [
          `${shape} ${sensor} ${angle} ${mode}`,
          {
            drone,
            ring: ring.map(P),
            params: { ...params, angle },
            battery: { usefulMin: 25 },
            // (no magnetómetro, os quadrados com que um projecto com voos feitos fica)
            split: { mode, tileSize: 300, mosaic: 3, keptCells: true },
          },
        ]),
      ),
    ),
  )

/** Os extremos das linhas pela ordem de voo, ao metro: [x, y, x, y, ...]. */
export const routeM = (planOk) =>
  planOk.lines.flatMap((l) =>
    [l[0], l[l.length - 1]].flatMap(([lon, lat]) => [
      Math.round((lon + 8.42) * KX),
      Math.round((lat - 38.04) * KY),
    ]),
  )
