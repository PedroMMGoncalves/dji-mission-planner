/**
 * «Exportar só o voo de calibração» (#229): sem bases, ou com a escolha de descolar
 * do ponto, o ficheiro avulso conta as alturas do chão do ponto de calibração, também
 * quando a figura partilha o voo com as linhas, e são as do voo só de calibração.
 * Com bases, conta-as da base (calibracao-da-base.test.mjs). O hook verdadeiro, sem browser; só se
 * troca a escrita do KMZ, para lhe ler os parâmetros.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import DICT from '../../src/i18n.jsx'
import { exportSafely } from '../../src/app/runExport.js'
import { useAreaMission } from '../../src/hooks/useAreaMission.js'
import { buildCalibrationExport } from '../../src/mission/areaExport.js'
import { calibrationFor } from '../../src/mission/magnetometer.js'
import { distanceM } from '../../src/mission/takeoffZones.js'
import { exportWPMLKmz } from '../../src/utils/exporters.js'
import { abrirSessao } from '../lib/sessao.mjs'

vi.mock('../../src/utils/exporters.js', async (original) => ({
  ...(await original()),
  exportWPMLKmz: vi.fn(async () => {}),
}))

const kx = 111320 * Math.cos((38.04 * Math.PI) / 180)
const ky = 110950
const P = ([x, y]) => [-8.42 + x / kx, 38.04 + y / ky]
const rect = (x0, w, h) =>
  [
    [x0, 0],
    [x0 + w, 0],
    [x0 + w, h],
    [x0, h],
  ].map(P)
const BASE_GROUND = 150
const AT = [300, 200]
/** Plano a 150 m a oeste de x = 0, onde está a base; daí para leste, `slope` por metro. */
const ramp = (slope, hole = false) => ({
  bbox: [-9, 37.5, -8, 38.5],
  resolutionM: 10,
  verticalDatum: {},
  elevationAt: (lon, lat) => {
    const [x, y] = [(lon + 8.42) * kx, (lat - 38.04) * ky]
    if (hole && Math.hypot(x - AT[0], y - AT[1]) < 5) return null
    return BASE_GROUND + slope * Math.max(0, x)
  },
})

/** A missão com a exportação a sério até à escrita, e o erro que o cabeçalho mostrava. */
let error = null
const useExport = ({ hw, areaParams, geom, basesState, terrainState }) =>
  useAreaMission({
    geom,
    basesState,
    hw,
    areaParams,
    terrainState,
    missionName: 'serra',
    runExport: (fn) => exportSafely({ fn, setExportError: (e) => (error = e) }),
  })

let s
beforeEach(async () => {
  error = null
  exportWPMLKmz.mockClear()
  s = await abrirSessao({ useExtra: useExport })
})
afterEach(() => s.fechar())

/** Abre a missão. O ponto é sempre o mesmo; a área está à volta dele ou longe. */
async function open({ terrain, far = false, follow = true, bases = [], fromPoint = false }) {
  const [magCalLon, magCalLat] = P(AT)
  await s.abrir({
    app: 'dji-mission-planner',
    version: 2,
    drone: { aircraftId: 'M400', payloadId: 'R3' },
    ring: far ? rect(2000, 600, 600) : rect(0, 600, 600),
    params: {
      altitude: 15,
      manualSpacing: 50,
      angle: 0,
      magCalibration: true,
      magCalPlaced: true,
      magCalLon,
      magCalLat,
      magCalHeightM: 60,
      magCalFromPoint: fromPoint,
    },
    split: { mode: 'lines' },
    bases: bases.map((p, i) => ({ id: `b${i}`, label: 'AB'[i], point: P(p) })),
    terrainFollow: { enabled: follow, tolerance: 2 },
  })
  await s.setTerrain(terrain)
  return s.extra
}
async function exported() {
  exportWPMLKmz.mockClear()
  await s.act(() => s.extra.exportCalibration())
  return exportWPMLKmz.mock.calls[0]?.[0] ?? null
}

describe('o ficheiro avulso da figura de calibração', () => {
  test.each([
    ['30 m acima da descolagem', 0.1, 180],
    ['30 m abaixo da descolagem', -0.1, 120],
  ])('com o ponto %s, as alturas contam do chão do ponto', async (_, slope, ground) => {
    const terrain = ramp(slope)
    const area = await open({ terrain })
    // a figura vai com as linhas, e esse voo continua na cota mínima da área
    expect(area.blocks[0].calibration).toBe(true)
    expect(area.blocks[0].calibrationOnly).toBeUndefined()
    expect(area.terrainResult.blocks3[0].refElev).not.toBeCloseTo(ground, 0)

    const kmz = await exported()
    expect(kmz.name).toBe('serra_calibracao')
    const agl = kmz.waypoints.map(([lon, lat, h]) => h + ground - terrain.elevationAt(lon, lat))
    // entre a altura do levantamento e a pedida: 30 m a mais ou a menos saíam daqui
    expect(Math.max(...agl)).toBeLessThanOrEqual(60.2)
    expect(Math.min(...agl)).toBeGreaterThan(50)

    // o voo só de calibração, com a mesma figura e o mesmo relevo
    const alone = await open({ terrain, far: true })
    expect(alone.blocks[0].calibrationOnly).toBe(true)
    expect(kmz.waypoints).toEqual(alone.terrainResult.blocks3[0].waypoints)
    expect((await exported()).waypoints).toEqual(kmz.waypoints)
  })

  test('a descolar do ponto, não depende das bases: nenhuma, uma ou duas dão o mesmo ficheiro', async () => {
    const terrain = ramp(0.1)
    const files = []
    for (const bases of [
      [],
      [[-200, 200]],
      [
        [-200, 200],
        [500, 500],
      ],
    ]) {
      await open({ terrain, bases, fromPoint: true })
      files.push(await exported())
    }
    expect(files[0].waypoints.length).toBeGreaterThan(15)
    expect(files[1].waypoints).toEqual(files[0].waypoints)
    expect(files[2].waypoints).toEqual(files[0].waypoints)
  })

  test('sem relevo no ponto não se exporta, e diz-se porquê', async () => {
    const area = await open({ terrain: ramp(0.1, true) })
    expect(area.blocks[0].calibrationOnly).toBeUndefined()
    expect(await exported()).toBeNull()
    expect(error).toEqual({ code: 'calibration-no-terrain', detail: '' })
    expect(DICT['export.err.calibration-no-terrain'].pt).toContain('fora do relevo carregado')
  })

  test('sem seguimento de terreno não há ficheiro avulso', async () => {
    const area = await open({ terrain: ramp(0.1), follow: false })
    expect(area.blocks[0].calibration).toBe(true)
    // nada a referir a um chão: as alturas são as pedidas, da descolagem
    expect(area.terrainResult).toBeNull()
    expect(area.exportCalibration).toBeNull()
  })

  test('uma cota dada por fora não conta, e o contorno das zonas é o do voo da figura', () => {
    const [magCalLon, magCalLat] = P(AT)
    const params = { magCalibration: true, magCalPlaced: true, magCalLon, magCalLat }
    const calibration = calibrationFor(
      { ...params, altitude: 15, magCalHeightM: 60, magCalSideM: 150, angle: 0 },
      'magnetometer',
    )
    const hulls = []
    const linkVia = (_p, _q, within) => {
      hulls.push(within)
      return []
    }
    const make = (tf) =>
      buildCalibrationExport(
        { missionName: 'x', sensorType: 'magnetometer', altitude: 15, speed: 10, spacingM: 50 },
        { calibration, terrain: ramp(0.1), name: 'x', tf: { agl: 15, disc: true, ...tf } },
      )
    expect(make({ refElev: 999 }).waypoints).toEqual(make({}).waypoints)
    make({ linkVia })
    expect(hulls.length).toBeGreaterThan(0)
    for (const hull of hulls) for (const p of hull) expect(distanceM(p, P(AT))).toBeLessThan(161)
  })

  test('o painel diz de onde descolar, em português e em inglês', () => {
    expect(DICT['cp.mag.calExportHint']).toEqual({
      pt: 'O ficheiro conta as alturas do ponto de calibração: descole lá.',
      en: 'The file counts heights from the calibration point: take off there.',
    })
  })
})
