/**
 * Levantamento magnético e zonas a não sobrevoar (#223,
 * src/mission/limits/controlLines.js): cada limiar com um caso logo aquém e
 * outro logo além.
 */
import { describe, expect, test } from 'vitest'
import { magnetometerInput } from '../../src/mission/areaPipeline/preflightInput.js'
import { blockLengthFor, cutIntoStrips, longestStripFor } from '../../src/mission/magBlocks.js'
import { crossingLimitM, magToleranceM } from '../../src/mission/magHeights.js'
import {
  calibrationLegs,
  controlCrossings,
  flightGroups,
  magAssessment,
  magCornerDampingM,
  magDesign,
  sensorParams,
} from '../../src/mission/magnetometer.js'
import {
  detourFor,
  noFlyMarginM,
  noFlyStripM,
  noFlyZones,
  routeTooClose,
} from '../../src/mission/noFly.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { cellTimeCoeffs } from '../../src/utils/geo/cells.js'
import { controlHits } from '../../src/utils/geo/controlLines.js'
import { generateFlightLines } from '../../src/utils/geo/flightLines.js'
import { shortDistM } from '../../src/utils/geo.js'
import { codes, em, paraM, rect } from '../lib/limiares.mjs'

const seg = (x0, y0, x1, y1) => [em(x0, y0), em(x1, y1)]
/** Uma linha da tabela das linhas (lineTable). */
const passagem = (type, planLine, flight, x0, y0, x1, y1) => {
  const [[startLon, startLat], [endLon, endLat]] = seg(x0, y0, x1, y1)
  return { type, planLine, flight, startLon, startLat, endLon, endLat }
}

describe('cruzamentos com as linhas de controlo', () => {
  /** Linhas sem os dois cruzamentos: duas linhas a 60 m e controlo onde se diz. */
  const semDois = (controlos, x0 = 0) =>
    controlCrossings([
      passagem('line', 1, 'A', x0, 0, 300, 0),
      passagem('line', 2, 'A', x0, 60, 300, 60),
      ...controlos.map(([x, de, ate], i) => passagem('control', 9 + i, 'A', x, de, x, ate)),
    ]).under
  test('CONTROL_MIN_M: uma linha de controlo conta a partir de 100 m úteis', () => {
    const com = (m) => semDois([100, 200].map((x) => [x, -20, m - 20]))
    expect(com(100)).toBe(0)
    expect(com(99.9)).toBe(2)
  })
  test('CLIP_TOL_M: e com 5 cm a menos', () => {
    const com = (m) => semDois([100, 200].map((x) => [x, -20, m - 20]))
    expect(com(99.952)).toBe(0)
    expect(com(99.948)).toBe(2)
  })
  test('CONTROL_END_MARGIN_M: um cruzamento conta a 10 m do extremo da linha', () => {
    const com = (m) =>
      semDois([
        [m, -50, 110],
        [200, -50, 110],
      ])
    expect(com(10)).toBe(0)
    expect(com(9.9)).toBe(2)
  })
  test('CONTROL_SEP_M: dois cruzamentos da mesma linha a 30 m um do outro', () => {
    const com = (m) =>
      semDois([
        [100, -50, 110],
        [100 + m, -50, 110],
      ])
    expect(com(30)).toBe(0)
    expect(com(29.9)).toBe(2)
  })
  test('SHARED_CONTROL_M: 50 m do mesmo troço de controlo ligam dois voos', () => {
    const grupos = (m) =>
      flightGroups([
        passagem('line', 1, 'A', 0, 0, 100, 0),
        passagem('control', 9, 'A', 500, -100, 500, m),
        passagem('line', 2, 'B', 0, 500, 100, 500),
        passagem('control', 9, 'B', 500, 0, 500, 200),
      ]).length
    expect(grupos(50.1)).toBe(1)
    expect(grupos(49.9)).toBe(2)
  })
  test('CROSSING_SLACK_M: a coluna 2 mm para lá da ponta ainda cruza a linha', () => {
    const cruza = (mm) =>
      controlHits(seg(100 + mm / 1000, -50, 100 + mm / 1000, 50), [seg(0, 0, 100, 0)])
    expect(cruza(1.9)).toBe(1)
    expect(cruza(2.1)).toBe(0)
  })
  test('TIE_EXTRA_FRAC: um décimo de intervalo a mais não pede outra linha de controlo', () => {
    const n = (largura) => {
      const p = generateFlightLines(rect(0, 0, largura, 200), {
        spacingM: 20,
        angleDeg: 90,
        tieLine: true,
        tieEveryM: 300,
      })
      return p.lines.length - p.tieStartLine
    }
    expect(n(629)).toBe(2)
    expect(n(631)).toBe(3)
  })
  test('CONTROL_PAD_M: cada linha de controlo passa 11 m para lá da última', () => {
    const base = { speed: 10, spacingM: 50 }
    const { c } = cellTimeCoeffs(base)
    // 11 m de cada lado, a 10 m/s
    expect(cellTimeCoeffs({ ...base, tieEveryM: 400 }).tc - c).toBeCloseTo(2.2, 9)
  })
})

describe('divisão em faixas', () => {
  /** Linhas a leste, da ponta 0 a `span`, às alturas `ws`, com as colunas de controlo. */
  const corta = (span, ws, ties, opts) => {
    const linhas = ws.map((w, i) => (i % 2 ? seg(span, w, 0, w) : seg(0, w, span, w)))
    const controlo = ties.map(([x, a, b]) => seg(x, a, x, b))
    return cutIntoStrips(
      {
        lines: [...linhas, ...controlo],
        ...(ties.length ? { tieStartLine: linhas.length } : {}),
        stats: {},
      },
      { speed: 10, tieEveryM: ties.length ? 400 : null, tieCorners: false, ...opts },
    )
  }
  const dez = Array.from({ length: 10 }, (_, i) => i * 50)
  const colunas = (...xs) => xs.map((x) => [x, -30, 480])
  const nFaixas = (p) => p.strips?.length ?? 1
  const maior = (p) => Math.max(...p.strips.map((s) => s.lengthM))
  const controlos = (p) => p.lines.slice(p.tieStartLine)

  test('STRIP_EXTRA_FRAC: até 10 % de área a mais, uma só faixa', () => {
    expect(nFaixas(corta(1095, dez, [], { stripM: 1000 }))).toBe(1)
    expect(nFaixas(corta(1105, dez, [], { stripM: 1000 }))).toBe(2)
  })
  test('CONTROL_MIN_M: não se cortam linhas em pedaços de menos de 100 m', () => {
    expect(nFaixas(corta(199, dez, [], { stripM: 110 }))).toBe(1)
    expect(nFaixas(corta(201, dez, [], { stripM: 110 }))).toBe(2)
  })
  test('STRIP_OVERLAP_M: cada pedaço passa 20 m para lá do limite', () => {
    const p = corta(2000, dez, [], { stripM: 1000 })
    expect(maior(p)).toBeCloseTo(1020, 1)
  })
  test('STRIP_LONGEST_FACTOR: até 15 % acima do pedido não se junta outra faixa', () => {
    const n = (x) => nFaixas(corta(2000, dez, colunas(20, 600, x, 1980), { stripM: 1000 }))
    expect(n(1145)).toBe(2)
    expect(n(1155)).toBe(3)
  })
  test('SNAP_MAX: limites em linhas de controlo até 1,7 vezes o pedido', () => {
    const faixa = (x) => maior(corta(2000, dez, colunas(20, x, 1980), { stripM: 1000 }))
    expect(faixa(1690)).toBeCloseTo(1710, 0)
    expect(faixa(1710)).toBeCloseTo(1020, 0)
  })
  test('MIN_STRIP_FLIGHT_S: uma faixa da ponta com menos de 300 s junta-se à vizinha', () => {
    // 10 linhas a 10 m/s, cada uma com os 20 m de sobreposição
    const n = (ponta) =>
      nFaixas(corta(2000, dez, colunas(20, 2000 - ponta, 1980), { stripM: 1700 }))
    expect(n(285)).toBe(2)
    expect(n(275)).toBe(1)
  })
  test('PART_GAP_M: partes de uma faixa a mais de 800 m não partilham voos', () => {
    const n = (vao) =>
      nFaixas(corta(2000, [0, 50, 100, 100 + vao, 150 + vao], [], { stripM: 1000 }))
    expect(n(799)).toBe(2)
    expect(n(801)).toBe(4)
  })
  test('STRIP_COVER_FRAC: a coluna é limite se cruza 90 % das linhas', () => {
    const faixa = (ate) =>
      maior(
        corta(
          2000,
          dez,
          [
            [20, -30, 480],
            [1145, -30, ate],
            [1980, -30, 480],
          ],
          { stripM: 1000 },
        ),
      )
    expect(faixa(410)).toBeCloseTo(1165, 0) // 9 em 10
    expect(faixa(360)).toBeCloseTo(1020, 0) // 8 em 10
  })
  test('CONTROL_TOL_M: a coluna que acaba 10 cm antes da linha ainda a cruza', () => {
    const faixa = (ate) =>
      maior(
        corta(
          2000,
          dez,
          [
            [20, -30, 480],
            [1145, -30, ate],
            [1980, -30, 480],
          ],
          { stripM: 1000 },
        ),
      )
    expect(faixa(399.905)).toBeCloseTo(1165, 0)
    expect(faixa(399.895)).toBeCloseTo(1020, 0)
  })
  test('LANE_GAP_K: a coluna de um limite parte-se onde falta uma linha', () => {
    const n = (vao) => {
      const ws = [0, 50, 100, 150, 200, 250].map((w) => (w > 100 ? w - 50 + vao : w))
      const p = corta(
        2000,
        ws,
        [
          [20, -30, 400],
          [1980, -30, 400],
        ],
        { stripM: 1000 },
      )
      return controlos(p).length
    }
    expect(n(79)).toBe(3)
    expect(n(81)).toBe(4)
  })
  // dois troços na coluna de x = 500, com o vão que se diz
  const juntos = (vao, dx = 0, keepOut = null) =>
    controlos(
      corta(
        2000,
        dez,
        [
          [20, -30, 480],
          [500, -30, 220],
          [500 + dx, 220 + vao, 480],
          [1980, -30, 480],
        ],
        { stripM: 1000, keepOut },
      ),
    ).filter(([p]) => Math.abs(paraM(p)[0] - 500) < 5).length
  test('CONTROL_JOIN_M: dois troços a 10 m um do outro voam-se num só', () => {
    expect(juntos(9.9)).toBe(1)
    expect(juntos(10.1)).toBe(2)
  })
  test('CONTROL_SAME_COLUMN_M: e só na mesma coluna, a menos de 1 m', () => {
    expect(juntos(5, 0.95)).toBe(1)
    expect(juntos(5, 1.05)).toBe(2)
  })
  test('CONTROL_JOIN_EPS_M: a ponta pode entrar 0,5 m numa zona a não sobrevoar', () => {
    const zona = (entra) => [rect(480, 480 - entra, 40, 50)]
    expect(juntos(5, 0, zona(0.48))).toBe(1)
    expect(juntos(5, 0, zona(0.52))).toBe(2)
  })

  const quadrado = { blockShape: 'square' }
  test('TIE_LENGTH_MIN_FRAC: o múltiplo do controlo serve a partir de 75 % do calculado', () => {
    expect(blockLengthFor(quadrado, 530, 400)).toBe(400)
    expect(blockLengthFor(quadrado, 540, 400)).toBe(540)
  })
  test('MIN_BLOCK_LENGTH_M: o comprimento automático não desce de 50 m', () => {
    expect(blockLengthFor(quadrado, 40)).toBe(50)
    expect(blockLengthFor(quadrado, 60)).toBe(60)
  })
  test('STRIP_VLOS_FACTOR e STRIP_CAP_FACTOR: 1,5 alcances, e mais 10 % na faixa', () => {
    const semZona = { zoneRadiusM: 0 }
    expect(blockLengthFor(quadrado, 1490, null, 1000, semZona)).toBe(1490)
    expect(blockLengthFor(quadrado, 1510, null, 1000, semZona)).toBe(1500)
    expect(longestStripFor(1000, semZona)).toBeCloseTo(1650, 6)
    const mao = (blockLengthM) =>
      blockLengthFor({ blockLengthAuto: false, blockLengthM }, 600, null, 1000, semZona)
    expect(mao(1649)).toBe(1649)
    expect(mao(1651)).toBeCloseTo(1650, 6)
  })
})

describe('desenho do levantamento', () => {
  const r3 = (p) => sensorParams({ magControlEvery: 4, ...p }, 'magnetometer', 10)
  test('MAG_MIN_SPACING_M: linhas a 5 m, no mínimo', () => {
    expect(r3({ manualSpacing: 4.9 }).tieEveryM).toBe(20)
    expect(r3({ manualSpacing: 5.1 }).tieEveryM).toBeCloseTo(20.4, 9)
  })
  test('CONTROL_MAX_M: linhas de controlo a 1000 m, no máximo', () => {
    expect(r3({ manualSpacing: 249 }).tieEveryM).toBe(996)
    expect(r3({ manualSpacing: 251 }).tieEveryM).toBe(1000)
  })
  test('MAG_MIN_DAMPING_M e MAG_TURN_DAMPING_M: um terço do prolongamento, entre 1 e 20 m', () => {
    expect(magCornerDampingM(2.9)).toBe(1)
    expect(magCornerDampingM(3.3)).toBeCloseTo(1.1, 9)
    expect(magCornerDampingM(59.7)).toBeCloseTo(19.9, 9)
    expect(magCornerDampingM(61)).toBe(20)
  })
  test('MAG_OBJECTIVES: espaçamento até 2, 1 e 0,5 alturas', () => {
    const serve = (spacingM) => {
      const { map, derivatives, modelling } = magAssessment({ altitudeM: 100, spacingM })
      return [map, derivatives, modelling]
    }
    expect(serve(201)).toEqual([false, false, false])
    expect(serve(200)).toEqual([true, false, false])
    expect(serve(101)).toEqual([true, false, false])
    expect(serve(100)).toEqual([true, true, false])
    expect(serve(51)).toEqual([true, true, false])
    expect(serve(50)).toEqual([true, true, true])
  })
  test('MAG_MIN_ALTITUDE_M: não propõe voar abaixo de 15 m', () => {
    const h = (minSourceM) => magDesign({ objective: 'map', minSourceM }).altitudeM
    expect(h(14)).toBe(15)
    expect(h(16)).toBe(16)
  })
  test('CAL_MIN_SIDE_M: cada quadrado de calibração tem 40 m de lado, ou mais', () => {
    const lado = (sideM) => {
      const [lon, lat] = em(0, 0)
      const [a, b] = calibrationLegs({ lon, lat, sideM, cutM: 0 })[0]
      return shortDistM(a, b)
    }
    expect(lado(39)).toBeCloseTo(40, 3)
    expect(lado(41)).toBeCloseTo(41, 3)
  })
  test('CROSSING_LIMIT_MIN_M e CROSSING_LIMIT_FRAC: 10 % da altura, e 2 m no mínimo', () => {
    expect(crossingLimitM(19)).toBe(2)
    expect(crossingLimitM(21)).toBeCloseTo(2.1, 9)
  })
  test('MAG_TOLERANCE_DIVISOR e MAG_MIN_TOLERANCE_M: altura / 20, e 1 m no mínimo', () => {
    const tol = (altitudeM) => magToleranceM(5, { altitudeM, spacingM: 0 })
    expect(tol(18)).toBe(1)
    expect(tol(24)).toBe(1.2)
    expect(tol(98)).toBe(4.9)
    expect(tol(102)).toBe(5)
  })
  test('MAX_CHECKED_LINES: os cruzamentos verificam-se até 8000 linhas', () => {
    const verificadas = (n) =>
      magnetometerInput({
        sensorType: 'magnetometer',
        params: { magControlEvery: 4, altitude: 50, overshoot: 0 },
        speed: 10,
        spacingM: 50,
        plan: { lines: Array.from({ length: n }, () => seg(0, 0, 100, 0)), stats: {} },
        blocks: null,
        terrainResult: null,
        toleranceM: 5,
        ring: rect(0, 0, 100, 100),
      }).surveyLines
    expect(verificadas(8000)).toBe(8000)
    expect(verificadas(8001)).toBe(0)
  })
})

describe('avisos do preflight', () => {
  const plan = { waypoints: [em(0, 0), em(100, 0)], stats: { flightTimeS: 60 } }
  const mag = (magnetometer, extra) =>
    codes(
      preflightArea({
        plan,
        ...extra,
        magnetometer: { altitudeM: 60, spacingM: 50, speed: 10, ...magnetometer },
      }),
    )
  test('MAG_VALIDATED_SPEED: acima de 10 m/s, por confirmar', () => {
    expect(mag({ speed: 10 })).not.toContain('mag-speed-unvalidated')
    expect(mag({ speed: 10.1 })).toContain('mag-speed-unvalidated')
  })
  test('CAL_FAR_M: calibração a mais de 500 m da área', () => {
    const com = (distanceM) => mag({ calibration: { on: true, placed: true, distanceM } })
    expect(com(500)).not.toContain('mag-cal-far')
    expect(com(501)).toContain('mag-cal-far')
  })
  test('COARSE_TERRAIN_MIN_AGL_M: abaixo de 50 m o relevo global não chega', () => {
    const com = (altitudeM) => mag({ altitudeM }, { terrainRoute: { covered: true } })
    expect(com(49.9)).toContain('mag-coarse-terrain')
    expect(com(50)).not.toContain('mag-coarse-terrain')
  })
  test('MAG_MIN_ROWS: menos de 8 linhas não dão uma malha', () => {
    expect(mag({ surveyRows: 7 })).toContain('mag-few-lines')
    expect(mag({ surveyRows: 8 })).not.toContain('mag-few-lines')
  })
  test('NO_FLY_LOST_HA: área perdida que se avisa', () => {
    const com = (lostHa) =>
      codes(preflightArea({ plan, noFly: { zones: 1, marginM: 10, stripM: 13, lostHa } }))
    expect(com(0.005)).not.toContain('nofly-area-lost')
    expect(com(0.0051)).toContain('nofly-area-lost')
  })
})

describe('zonas a não sobrevoar', () => {
  const zonas = noFlyZones([rect(0, 0, 100, 100)], [0], 10)
  test('NO_FLY_MARGIN_LIMITS_M e NO_FLY_DEFAULT_MARGIN_M: de 1 a 500 m, e 10 por omissão', () => {
    const m = (noFlyMarginM_) => noFlyMarginM({ noFlyMarginM: noFlyMarginM_ })
    expect(m(0.9)).toBe(10)
    expect(m(1)).toBe(1)
    expect(m(500)).toBe(500)
    expect(m(501)).toBe(500)
    expect(m(undefined)).toBe(10)
  })
  test('OUTER_K: a faixa por levantar é 1,3 vezes a margem', () => {
    expect(noFlyStripM(10)).toBeCloseTo(13, 9)
    // uma margem curta deixa meia distância entre waypoints para lá dela
    expect(noFlyStripM(2)).toBeCloseTo(3.05, 9)
  })
  test('INNER_K: contorna-se a menos de 1,05 margens', () => {
    const via = (d) => detourFor(zonas)(em(-200, -d), em(300, -d)).length
    expect(via(10.4)).toBeGreaterThan(0)
    expect(via(10.6)).toBe(0)
  })
  test('NO_FLY_NEAR_FRAC: perto de mais abaixo de 98 % da margem', () => {
    const perto = (d) => routeTooClose([em(-200, -d), em(300, -d)], zonas, 10)
    expect(perto(9.75)).not.toBeNull()
    expect(perto(9.85)).toBeNull()
  })
  test('NO_FLY_WITHIN_M: o contorno pode passar 1 m do voo e ainda ficar dentro', () => {
    // o caminho mais curto é por baixo, a 13 m da zona
    const porBaixo = (fora) => {
      const voo = rect(-300, fora - 13, 700, 500)
      return detourFor(zonas)(em(-200, 40), em(300, 40), voo).every((p) => paraM(p)[1] < 0)
    }
    expect(porBaixo(0.9)).toBe(true)
    expect(porBaixo(1.1)).toBe(false)
  })
})
