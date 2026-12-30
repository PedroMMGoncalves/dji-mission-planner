/**
 * Relevo e seguimento de terreno (#223, src/mission/limits/terrain.js): cada
 * limiar com um caso logo aquém e outro logo além.
 */
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import proj4 from 'proj4'
import {
  forEachRouteSample,
  returnClearance,
  terrainHolesAlong,
} from '../../src/mission/clearance.js'
import { terrainTargetBbox } from '../../src/mission/corridorTerrain.js'
import { buildProfile } from '../../src/mission/elevationProfile.js'
import { mergePhotoWaypoints, terrainFollowOptions } from '../../src/mission/terrainFollow.js'
import { worstReturn } from '../../src/mission/transitLegs.js'
import { routeChecks } from '../../src/mission/uncertainty.js'
import { loadDemFromFile, projectBox } from '../../src/utils/demFile.js'
import { CRS_OPTIONS } from '../../src/utils/importArea.js'
import {
  despikeElevations,
  fitSlopePlane,
  loadTerrain,
  terrainFollowLines,
} from '../../src/utils/terrain.js'
import { makeFloatTiff } from '../lib/geotiff.mjs'
import { em, rect } from '../lib/limiares.mjs'

const plano = { elevationAt: () => 0 }

describe('descarga do relevo global', () => {
  beforeAll(() => {
    vi.stubGlobal('createImageBitmap', async () => ({ width: 2, height: 2, close() {} }))
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        getContext() {
          const data = new Uint8ClampedArray(16).fill(128)
          return { drawImage() {}, getImageData: () => ({ data }) }
        }
      },
    )
  })
  afterAll(() => vi.unstubAllGlobals())
  afterEach(() => vi.useRealTimers())

  const TILE = 360 / 4096 // um tile de zoom 12, em graus
  const ok = async () => ({ ok: true, status: 200, blob: async () => ({}) })
  /** `n` colunas de tiles por três linhas (com o tile de margem de cada lado). */
  const caixa = (n) =>
    /** @type {[number, number, number, number]} */ ([
      -10 * TILE + TILE / 2,
      1.5 * TILE,
      -10 * TILE + TILE / 2 + (n - 3) * TILE,
      1.5 * TILE,
    ])
  const descarrega = (n, opts) =>
    loadTerrain(caixa(n), { fetchImpl: ok, cacheStorage: null, ...opts })

  test('TERRAIN_ZOOM e TERRAIN_ZOOM_MAX: nível 12 por omissão, 15 no máximo', async () => {
    expect((await descarrega(3)).zoom).toBe(12)
    expect((await descarrega(3, { zoom: 15 })).zoom).toBe(15)
    expect((await descarrega(3, { zoom: 16 })).zoom).toBe(15)
  })
  test('MAX_TERRAIN_TILES: 600 tiles descarregam-se, 603 não', async () => {
    expect((await descarrega(200)).tileCount).toBe(600)
    await expect(descarrega(201)).rejects.toMatchObject({ code: 'terrain.too-large' })
  })
  test('MAX_FAIL_RATIO: com um quinto dos tiles em falta ainda há relevo', async () => {
    const com = (falham) => {
      const maus = new Set()
      const fetchImpl = (url) => {
        if (maus.size < falham) maus.add(url)
        return maus.has(url) ? Promise.reject(new Error('rede')) : ok()
      }
      return descarrega(5, { fetchImpl })
    }
    expect((await com(3)).failedCount).toBe(3)
    await expect(com(4)).rejects.toMatchObject({ code: 'terrain.download-failed' })
  })
  test('MAX_CONCURRENT_FETCHES: oito pedidos de cada vez', async () => {
    let agora = 0
    let maior = 0
    await descarrega(5, {
      fetchImpl: async () => {
        maior = Math.max(maior, ++agora)
        await new Promise((r) => setTimeout(r, 1))
        agora--
        return ok()
      },
    })
    expect(maior).toBe(8)
  })
  test('TILE_TIMEOUT_MS: um tile preso pede-se outra vez aos 20 s', async () => {
    vi.useFakeTimers()
    const pedidos = new Map()
    let primeiro = null
    const fetchImpl = (url) => {
      primeiro ??= url
      pedidos.set(url, (pedidos.get(url) ?? 0) + 1)
      return url === primeiro ? new Promise(() => {}) : ok()
    }
    const fim = descarrega(3, { fetchImpl })
    await vi.advanceTimersByTimeAsync(19_999)
    expect(pedidos.get(primeiro)).toBe(1)
    await vi.advanceTimersByTimeAsync(2)
    expect(pedidos.get(primeiro)).toBe(2)
    await vi.advanceTimersByTimeAsync(20_001)
    expect((await fim).failedCount).toBe(1)
  })
})

describe('filtro de picos', () => {
  /** O valor do meio de uma grelha 3 × 3, depois do filtro. */
  const meio = (centro, vizinhos) => {
    const g = Float32Array.from([...vizinhos.slice(0, 4), centro, ...vizinhos.slice(4)])
    return despikeElevations(g, 3, 3)[4]
  }
  const oito = (...v) => [...v, ...Array(8 - v.length).fill(0)]
  test('SPIKE_M: 150 m acima dos vizinhos é real, mais do que isso é um erro', () => {
    expect(meio(150, oito())).toBe(150)
    expect(meio(151, oito())).toBe(0)
  })
  test('SPIKE_MIN_NEIGHBOURS: decide-se com três vizinhos com dados', () => {
    const so = (n) => Array.from({ length: 8 }, (_, i) => (i < n ? 0 : NaN))
    expect(meio(500, so(2))).toBe(500)
    expect(meio(500, so(3))).toBe(0)
  })
  test('SPIKE_SUPPORT_DIVISOR: dois vizinhos em oito ao mesmo nível tornam-no real', () => {
    expect(meio(500, oito(500))).toBe(0)
    expect(meio(500, oito(500, 500))).toBe(500)
    // um em quatro chega; em cinco já não
    expect(meio(500, [500, 0, 0, 0, NaN, NaN, NaN, NaN])).toBe(500)
    expect(meio(500, [500, 0, 0, 0, 0, NaN, NaN, NaN])).toBe(0)
  })
})

describe('seguimento de terreno', () => {
  const segue = (m, terreno, opts) =>
    terrainFollowLines(terreno, [[em(0, 0), em(m, 0)]], { agl: 100, refElev: 0, ...opts })
  const amostras = (m, resolutionM) => segue(m, { ...plano, resolutionM }).sampleCount
  test('GLOBAL_TERRAIN_RESOLUTION_M: sem resolução conhecida, 30 m (amostras a 15)', () => {
    expect(amostras(149)).toBe(11)
    expect(amostras(151)).toBe(12)
  })
  test('TERRAIN_STEP_M: amostras a 40 m, no máximo', () => {
    expect(amostras(79, 200)).toBe(3)
    expect(amostras(81, 200)).toBe(4)
  })
  test('TERRAIN_MIN_STEP_M: e a 1 m, no mínimo', () => {
    expect(amostras(99.5, 1)).toBe(101)
    expect(amostras(100.5, 1)).toBe(102)
  })
  test('MAX_PROFILE_POINTS: 20 000 pontos por troço', () => {
    expect(amostras(19_997.5, 1)).toBe(19_999)
    expect(amostras(20_010, 1)).toBe(20_000)
  })
  test('CORRIDOR_HALF_WIDTH_M: conta o relevo até 30 m para cada lado', () => {
    const norte = (d) => ({ elevationAt: (_, lat) => (lat > em(0, d)[1] ? 50 : 0) })
    expect(segue(100, norte(29.9)).corridorRiseMaxM).toBe(50)
    expect(segue(100, norte(30.1)).corridorRiseMaxM).toBe(0)
  })
  test('TERRAIN_TOLERANCE_M: por omissão, segue o que passa de 5 m', () => {
    const [x0, x1] = [em(0, 0)[0], em(300, 0)[0]]
    const cume = (h) => ({
      elevationAt: (lon) => h * (1 - Math.abs((2 * (lon - x0)) / (x1 - x0) - 1)),
    })
    expect(segue(300, cume(4.9)).waypoints).toHaveLength(2)
    expect(segue(300, cume(5.1)).waypoints.length).toBeGreaterThan(2)
  })
  test('MIN_SAFE_REL_M: aviso abaixo de 20 m de altura relativa', () => {
    const avisos = (agl) => segue(100, plano, { agl }).warnings.map((w) => w.code)
    expect(avisos(19.9)).toContain('tf.min-relative')
    expect(avisos(20)).not.toContain('tf.min-relative')
  })
  test('MERGE_VERTEX_M: uma foto a menos de 0,5 m da ponta da linha é nela; um vértice do relevo a menos de 2,1 m de uma foto passa para ela', () => {
    const n = (x) =>
      mergePhotoWaypoints(
        { waypoints: [em(0, 0, 100), em(50, 0, 110), em(100, 0, 100)], perLine: [3], perLink: [0] },
        {
          lines: [[em(0, 0), em(100, 0)]],
          waypoints: [em(0, 0), em(x, 0), em(100, 0)],
          perLine: [3],
          perWaypoint: [{}, {}, {}],
        },
      ).waypoints.length
    expect(n(0.48)).toBe(3)
    expect(n(0.52)).toBe(4)
    expect(n(52.05)).toBe(3)
    expect(n(52.15)).toBe(4)
  })
  test('CAL_DESCENT_FRAC: da calibração às linhas, 90 % do que a aeronave desce', () => {
    const o = { sensorType: 'rgb', altitudeM: 60, toleranceM: 5, spacingM: 20 }
    expect(terrainFollowOptions({ ...o, speed: 10, maxDescentMS: 4 }).descentPerM).toBeCloseTo(
      0.36,
      9,
    )
  })
})

describe('plano de encosta', () => {
  const ajusta = (nValidos) => {
    let k = 0
    let validos = 0
    const elevationAt = () => (k++ % 11 === 0 && validos < nValidos ? validos++ : null)
    return { fit: fitSlopePlane({ elevationAt }, rect(0, 0, 100, 100)), k }
  }
  test('SLOPE_GRID: 12 × 12 pontos', () => expect(ajusta(9).k).toBe(144))
  test('SLOPE_MIN_POINTS: com oito pontos com relevo há plano', () => {
    expect(ajusta(8).fit).not.toBeNull()
    expect(ajusta(7).fit).toBeNull()
  })
})

describe('verificação da rota', () => {
  const recta = (m, h = 50) => [em(0, 0, h), em(m, 0, h)]
  test('ROUTE_MAX_SAMPLES: 20 000 amostras, e o passo cresce', () => {
    const n = (m) => {
      let k = 0
      forEachRouteSample(recta(m), { stepM: 1 }, () => k++)
      return k
    }
    expect(n(19_990)).toBeGreaterThan(19_989)
    expect(n(40_000)).toBeLessThanOrEqual(20_000)
    expect(n(40_000)).toBeGreaterThan(19_990)
  })
  test('CHECK_STEP_M: relevo em falta procurado a cada 10 m', () => {
    const n = (m) => terrainHolesAlong(recta(m), plano).samples
    expect(n(99)).toBe(11)
    expect(n(101)).toBe(12)
  })
  test('CHECK_MAX_SAMPLES: com 60 000 amostras no máximo', () => {
    const { samples } = terrainHolesAlong(recta(90_000), { ...plano, stepM: 1 })
    expect(samples).toBeLessThanOrEqual(60_000)
    expect(samples).toBeGreaterThan(59_990)
  })
  /** Quantos regressos se amostram (duas leituras por recta com o passo enorme). */
  const regressos = (correr) => {
    let k = 0
    correr({ elevationAt: () => (k++, 0), stepM: 1e9 })
    return k / 2
  }
  test('RETURN_STEP_M: um regresso a cada 50 m de rota', () => {
    const n = (m) =>
      regressos((o) => returnClearance(em(0, 500), recta(m), { ...o, refElev: 0, rthHeightM: 100 }))
    expect(n(99)).toBe(3)
    expect(n(101)).toBe(4)
  })
  test('RETURN_RAYS e RETURN_RAYS_PER_FLIGHT: 3000 repartidos, de 20 a 150 por voo', () => {
    const porVoo = (n) => {
      const legs = Array.from({ length: n }, () => ({
        basePoint: em(0, 500),
        waypoints: recta(50_000),
        refElev: 0,
      }))
      return regressos((o) => worstReturn(legs, o)) / n
    }
    const perto = (v, max) => {
      expect(v).toBeLessThanOrEqual(max)
      expect(v).toBeGreaterThan(max - 2.5)
    }
    perto(porVoo(1), 150)
    perto(porVoo(20), 150)
    perto(porVoo(30), 100)
    perto(porVoo(150), 20)
    perto(porVoo(300), 20)
  })
  test('MAX_SEGMENT_M: troço com mais de 5 km', () => {
    const n = (m) => routeChecks(recta(m)).longSegments.length
    expect(n(4999)).toBe(0)
    expect(n(5001)).toBe(1)
  })
  test('MIN_WAYPOINT_DIST_M: waypoints a menos de 2,1 m são repetidos', () => {
    const n = (m) => routeChecks(recta(m)).duplicates.length
    expect(n(2.09)).toBe(1)
    expect(n(2.11)).toBe(0)
  })
  test('CLIMB_MIN_RUN_M: um troço de menos de 5 cm não tem taxa de subida', () => {
    const n = (m) => routeChecks([em(0, 0, 50), em(m, 0, 80)], { speed: 5 }).climb.length
    expect(n(0.049)).toBe(0)
    expect(n(0.051)).toBe(1)
  })
  test('TERRAIN_UNION_MAX_KM: um só relevo para geometrias até 20 km', () => {
    const areaBbox = [...em(0, 0), ...em(1000, 10)]
    const caixa = (km) =>
      terrainTargetBbox({
        areaBbox,
        corridorBbox: [...em(km * 1000 - 500, 0), ...em(km * 1000, 10)],
        missionMode: 'area',
      })
    expect(caixa(19.9)).not.toEqual(areaBbox)
    expect(caixa(20.1)).toEqual(areaBbox)
  })
  test('o perfil amostra-se ao passo da folga do preflight, até CHECK_MAX_SAMPLES', () => {
    const n = (m, relevo = plano) => buildProfile(recta(m), relevo, 0).samples.length
    expect(n(99)).toBe(11)
    expect(n(101)).toBe(12)
    expect(n(99, { ...plano, resolutionM: 2 })).toBe(100)
    expect(n(1_000_000)).toBeLessThanOrEqual(60_001)
    expect(n(1_000_000)).toBeGreaterThan(59_900)
  })
})

describe('MDT importado', () => {
  beforeAll(() => {
    vi.stubGlobal(
      'FileReader',
      class {
        readAsArrayBuffer(blob) {
          blob.arrayBuffer().then((r) => {
            this.result = r
            this.onload?.({ target: this })
          })
        }
        abort() {}
      },
    )
  })
  afterAll(() => vi.unstubAllGlobals())
  const TM06 = CRS_OPTIONS.find((o) => o.code === 'EPSG:3763').def
  const toWgs = (x, y) => proj4(TM06, proj4.WGS84, [x, y])
  /** Um MDT de `width` × `height` píxeis a partir de (0, 0), para leste e sul. */
  const mdt = (width, height, scale, valueAt = () => 100) =>
    makeFloatTiff({
      width,
      height,
      originX: 0,
      originY: 0,
      scale,
      valueAt,
      geoKeys: { GTModelTypeGeoKey: 1, ProjectedCSTypeGeoKey: 3763 },
    })
  const area = (x0, y0, x1, y1) => [...toWgs(x0, y0), ...toWgs(x1, y1)]

  test('DEM_MARGIN_M: recorta-se a 500 m da área', async () => {
    const d = await loadDemFromFile(mdt(400, 400, 5), area(950, -1050, 1050, -950))
    expect(d.elevationAt(...toWgs(1545, -1000))).toBe(100)
    expect(d.elevationAt(...toWgs(1565, -1000))).toBeNull()
  })
  test('DEFAULT_MAX_DIM e MAX_MAX_DIM: 2048 píxeis de lado, até 8192 a pedido', async () => {
    // a resolução dada cresce com a reamostragem
    const res = async (n, opts) =>
      (await loadDemFromFile(mdt(n, 4, 1), area(0, -4, n, 0), opts)).resolutionM
    expect(await res(2048)).toBeCloseTo(1, 1)
    expect(await res(4096)).toBeCloseTo(2, 1)
    expect(await res(8192, { maxDim: 99_999 })).toBeCloseTo(1, 1)
    expect(await res(16_384, { maxDim: 99_999 })).toBeCloseTo(2, 1)
  })
  test('HUGE_SENTINEL: a partir de 1e30 não há dados', async () => {
    const cota = async (v) => {
      const d = await loadDemFromFile(
        mdt(20, 20, 5, (x, y) => (x === 10 && y === 10 ? v : 100)),
        area(0, -100, 100, 0),
      )
      return d.elevationAt(...toWgs(52.5, -52.5))
    }
    expect(await cota(9.9e29)).toBeGreaterThan(9e29)
    expect((await cota(1.01e30)) ?? 100).toBe(100)
  })
  test('EDGE_SAMPLES: oito pontos por aresta da caixa projectada', () => {
    const xs = new Set()
    projectBox([0, 0, 8, 8], (x, y) => (xs.add(x), [x, y]))
    expect([...xs].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])
  })
})
