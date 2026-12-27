/**
 * Geometria das faixas na fronteira (#223, src/mission/limits/geometry.js):
 * cada tolerância com um caso logo aquém e outro logo além.
 */
import { describe, expect, test } from 'vitest'
import { switchKind } from '../../src/mission/modeMemory.js'
import { cellsWithMargin } from '../../src/mission/areaPlan.js'
import { blockOutlines } from '../../src/mission/basesKml.js'
import { sharedStretches } from '../../src/mission/blockOverlap.js'
import { buildBatteryBlocks } from '../../src/mission/batteryBlocks.js'
import { DEFAULT_PARAMS } from '../../src/mission/defaults.js'
import { startAwayFrom } from '../../src/utils/geo/controlLines.js'
import { generateFlightLines } from '../../src/utils/geo/flightLines.js'
import { measuredLinesTimeS, routeLengthM } from '../../src/utils/geo/flightTime.js'
import { linksOutsideM } from '../../src/utils/geo/insideLinks.js'
import { computeAlignment } from '../../src/utils/geo/sweep.js'
import { missingRows } from '../../src/utils/rowGaps.js'
import { M_PER_DEG_LAT } from '../../src/utils/units.js'
import { em, paraM, rect } from '../lib/limiares.mjs'

const faixas = (ring, extra) => generateFlightLines(ring, { spacingM: 20, angleDeg: 90, ...extra })

describe('faixas', () => {
  test('MIN_SPACING_M: há plano com mais de 0,05 m entre faixas', () => {
    const ring = rect(0, 0, 50, 5)
    expect(computeAlignment(ring, 0.05, 90)).toBeNull()
    expect(computeAlignment(ring, 0.051, 90)).not.toBeNull()
    expect(faixas(ring, { spacingM: 0.05 })).toBeNull()
    expect(faixas(ring, { spacingM: 0.051 })).not.toBeNull()
    const blocos = (spacingM) =>
      buildBatteryBlocks(ring, {
        usableS: 600,
        maxSideM: 500,
        planOpts: { spacingM, angleDeg: 90, speed: 5 },
      }).error
    expect(blocos(0.05)).toBe('invalid')
  })

  test('MAX_LINES: 2500 faixas passam, 2501 recusam-se', () => {
    const n = (altura) => faixas(rect(0, 0, 5, altura), { spacingM: 1 })
    expect(n(2499.5).lines).toHaveLength(2500)
    expect(n(2500.5)).toMatchObject({ error: 'too-many-lines', nLines: 2501 })
  })

  test('MIN_SEGMENT_M: um troço de menos de 1 m não se voa', () => {
    const n = (largura) => faixas(rect(0, 0, largura, 60))?.lines?.length ?? 0
    expect(n(1.02)).toBeGreaterThan(0)
    expect(n(0.98)).toBe(0)
  })

  /** Uma célula com a régua global a `d` metros da aresta de baixo. */
  const comRegua = (ring, d, spacingM = 20) => {
    const plano = faixas(ring, {
      spacingM,
      align: {
        ...computeAlignment(ring, spacingM, 90),
        yRef: ring[0][1] + d / M_PER_DEG_LAT,
        extra: [],
        area: null,
      },
    })
    return plano.lines.map((l) => paraM(l[0])[1]).sort((a, b) => a - b)
  }
  test('ON_EDGE_M e BESIDE_M: uma fila a menos de 0,4 m da aresta desvia-se 0,6 m', () => {
    const ring = rect(0, 0, 100, 100)
    expect(comRegua(ring, 0.39)[0]).toBeCloseTo(0.99, 2)
    expect(comRegua(ring, 0.41)[0]).toBeCloseTo(0.41, 2)
  })
  test('EDGE_INSET_M: célula sem fila da régua voa-se a 0,1 m da aresta mais perto dela', () => {
    // 10 m de altura com a régua a 30 m e o espaçamento de 60: nenhuma cai dentro
    expect(comRegua(rect(0, 0, 100, 10), 30, 60)).toHaveLength(1)
    expect(comRegua(rect(0, 0, 100, 10), 30, 60)[0]).toBeCloseTo(9.9, 2)
  })
  test('EDGE_BAND_DEG: até ~1,1 m da aresta, a fila vai para dentro dos dois vértices', () => {
    // a aresta de cima inclinada: o canto esquerdo `queda` metros abaixo do
    // direito, e uma fila a 0,7 m do mais alto
    const comprimento = (queda) => {
      const ring = [em(0, 0), em(200, 0), em(200, 100), em(0, 100 - queda)]
      const plano = faixas(ring, {
        align: {
          ...computeAlignment(ring, 20, 90),
          yRef: ring[0][1] + 99.3 / M_PER_DEG_LAT,
          extra: [],
          area: null,
        },
      })
      const alto = plano.lines.reduce((a, b) => (b[0][1] > a[0][1] ? b : a))
      return routeLengthM(alto)
    }
    expect(comprimento(1.11)).toBeGreaterThan(195)
    expect(comprimento(1.12)).toBeLessThan(130)
  })
})

describe('linhas em falta entre as da grelha (missingRows, em metros)', () => {
  // duas linhas a 20 m, num rectângulo de 100 m com uma saliência de `l` metros a meia altura
  const saliencia = (l, y0 = 9, y1 = 11) => [
    [
      [0, -5],
      [100, -5],
      [100, y0],
      [100 + l, y0],
      [100 + l, y1],
      [100, y1],
      [100, 25],
      [0, 25],
    ],
  ]
  const falta = (l, ...y) => missingRows(saliencia(l, ...y), [0, 20], 20)
  test('FAR_K e MIN_GAP_K: 0,75 espaçamentos de alcance, mais 0,25 por cobrir', () => {
    // as duas linhas chegam √(15² − 10²) = 11,18 m para lá das suas pontas
    expect(falta(16)).toEqual([])
    expect(falta(16.4)).toHaveLength(1)
  })
  test('JOIN_K: a linha nova entra meio espaçamento ao lado das vizinhas', () => {
    expect(falta(16.4)[0]).toMatchObject({ y: 10, x0: 90 })
    expect(falta(16.4)[0].x1).toBeCloseTo(116.4, 9)
  })
  test('OBLIQUE_K: na orla, a distância à linha mais 5 %', () => {
    // uma só linha, a saliência a 14,5 m dela e um mastro fino que põe o topo a 29:
    // o alcance é √(15,225² − 14,5²) = 4,64 m, e não os 3,84 m dos 0,75
    const orla = (l) =>
      missingRows(
        [
          [
            [0, -5],
            [100, -5],
            [100, 13.5],
            [100 + l, 13.5],
            [100 + l, 15.5],
            [51, 15.5],
            [51, 29],
            [49, 29],
            [49, 15.5],
            [0, 15.5],
          ],
        ],
        [0],
        20,
      ).some((r) => Math.abs(r.y - 14.5) < 1e-9)
    expect(orla(9.5)).toBe(false)
    expect(orla(9.8)).toBe(true)
  })
  test('LOOK_DEPTH: procura-se a meio e a um quarto do intervalo, e não mais fundo', () => {
    expect(falta(60, 4, 6).map((r) => r.y)).toContain(5)
    expect(falta(60, 7, 8)).toEqual([])
  })
})

describe('ligações e tempos', () => {
  test('MIN_WAYPOINT_DIST_M: um troço que começa a menos de 2,1 m do fim do anterior anda para dentro', () => {
    const troco = [em(0, 0), em(0, 200)]
    expect(startAwayFrom(em(2.11, 0), troco, 0)).toBe(troco)
    const mudou = startAwayFrom(em(1, 0), troco, 0)
    expect(paraM(mudou[0])[1]).toBeCloseTo(Math.sqrt(2.1 ** 2 - 1), 3)
  })
  test('LINK_STEP_M: a ligação amostra-se de 5 em 5 metros', () => {
    // uma ligação de 20 m para norte, com uma falha entre `a` e `b`
    const fora = (a, b, vao = 20) =>
      linksOutsideM(
        [
          [em(0, 0), em(100, 0)],
          [em(100, vao), em(0, vao)],
        ],
        (x, y) => {
          const m = paraM([x, y])[1]
          return !(m > a && m < b)
        },
      )
    expect(fora(8, 12)).toBe(0) // entre as amostras de 7,5 e 12,5 m
    expect(fora(7, 12)).toBeCloseTo(5, 1)
    // 21 m são cinco troços de 4,2 m: a segunda amostra está a 6,3 m
    expect(fora(6, 7, 21)).toBeCloseTo(4.2, 1)
  })
  test('FULL_TURN_DEG: uma mudança de rumo até 135° conta metade', () => {
    const tempo = (deg) => {
      const a = (deg * Math.PI) / 180
      return measuredLinesTimeS(
        [
          [em(0, 0), em(100, 0)],
          [em(100, 0), em(100 + 100 * Math.cos(a), 100 * Math.sin(a))],
        ],
        { speed: 10, lineChangeS: 40 },
      )
    }
    expect(tempo(134.5)).toBeCloseTo(20 + 20, 1)
    expect(tempo(135.5)).toBeCloseTo(20 + 40, 1)
  })
})

describe('células e blocos', () => {
  test('MARGIN_SCRAP_M2: menos de 25 m² de margem são aparas', () => {
    const celula = rect(0, 0, 10, 10)
    // 40·m + π·m²: 23 m² com 0,55 m, 27 m² com 0,65 m
    expect(cellsWithMargin(celula, [celula], 0.55)[0]).toBe(celula)
    expect(cellsWithMargin(celula, [celula], 0.65)[0]).not.toBe(celula)
  })

  const partilha = (linha) =>
    sharedStretches([
      { id: 1, lines: [[em(0, 0), em(50, 0)]] },
      { id: 2, lines: [linha] },
    ])
  test('SAME_LINE_M: duas faixas a menos de 0,25 m são a mesma', () => {
    expect(partilha([em(0, 0.24), em(50, 0.24)]).shared).toHaveLength(1)
    expect(partilha([em(0, 0.26), em(50, 0.26)]).shared).toHaveLength(0)
  })
  test('SAME_ANGLE: e com menos de 0,002 rad entre as direcções', () => {
    expect(partilha([em(0, 0), em(50, 50 * 0.0019)]).shared).toHaveLength(1)
    expect(partilha([em(0, 0), em(50, 50 * 0.0021)]).shared).toHaveLength(0)
  })
  test('MIN_LEN_M: um troço de menos de 1 cm não conta', () => {
    const n = (m) => sharedStretches([{ id: 1, lines: [[em(0, 0), em(m, 0)]] }]).solid.get(1).length
    expect(n(0.009)).toBe(0)
    expect(n(0.011)).toBe(1)
  })

  const contorno = (comprimento, spacingM) =>
    blockOutlines({ lines: [[em(0, 0), em(comprimento, 0)]] }, { spacingM })
  const largura = (spacingM) => {
    const ys = contorno(100, spacingM)[0].ring.map((p) => paraM(p)[1])
    return Math.max(...ys) - Math.min(...ys)
  }
  test('KML_STRIP_EXTRA_M e KML_STRIP_EXTRA_FRAC: 5 cm de cada lado, ou 1 % do espaçamento', () => {
    expect(largura(4)).toBeCloseTo(4.1, 3)
    expect(largura(5)).toBeCloseTo(5.1, 3)
    expect(largura(6)).toBeCloseTo(6.12, 3)
  })
  test('KML_MIN_PIECE_M2: peças até 1 m² são fendas numéricas', () => {
    // 1,1 m de largura com 1 m de espaçamento
    expect(contorno(0.9, 1)).toHaveLength(0)
    expect(contorno(0.92, 1)).toHaveLength(1)
  })
})

describe('o ângulo lembrado ao trocar de modo', () => {
  /** Um rectângulo de proporção `r`, com os lados maiores a `deg` do leste. */
  const area = (r, deg = 0) => {
    const [a, b] = [250 * Math.sqrt(r), 250 / Math.sqrt(r)]
    const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)]
    return [
      [-a, -b],
      [a, -b],
      [a, b],
      [-a, b],
    ].map(([x, y]) => em(x * c - y * s, x * s + y * c))
  }
  const lembra = (agora) => {
    const now = {
      drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
      params: { ...DEFAULT_PARAMS, angle: 10 },
      splitMode: 'lines',
      terrainFollow: { enabled: false, tolerance: 5 },
      areaRing: agora,
    }
    const memory = {
      ...now,
      drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
      params: { ...DEFAULT_PARAMS, angle: 77 },
      areaRing: area(1),
    }
    return switchKind(now, true, memory).next.params.angle === 77
  }
  test('SAME_AXIS_MIN: com os lados na mesma direcção, 60 % em comum', () => {
    // parte comum sobre a união, com 1/√r de lado comum: 60 % em r = 1,78
    expect(lembra(area(1.75))).toBe(true)
    expect(lembra(area(1.81))).toBe(false)
  })
  test('SAME_AREA_MIN: rodada, 85 % em comum', () => {
    // um quadrado rodado de θ: 2/(1 + sen θ + cos θ) em comum; 85 % em 11,3°
    expect(lembra(area(1, 11))).toBe(true)
    expect(lembra(area(1, 11.6))).toBe(false)
  })
  test('SAME_AXIS_DEG: até 3° conta como a mesma direcção', () => {
    expect(lembra(area(1.4, 2.9))).toBe(true)
    expect(lembra(area(1.4, 3.1))).toBe(false)
  })
})
