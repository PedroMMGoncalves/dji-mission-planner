/**
 * A figura de calibração nos mapas: há marca assim que há ponto, com o voo dela ou a dizer
 * que está fora da missão, numa cor que nenhuma base nem nenhum voo usa.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import SheetMap from '../../src/components/SheetMap.jsx'
import { BLOCK_COLORS } from '../../src/components/map/leaflet.js'
import { drawCalibration } from '../../src/components/report/mapCanvas.js'
import { BASE_COLORS } from '../../src/mission/bases.js'
import { CALIBRATION_COLOR } from '../../src/mission/calibrationFlight.js'
import {
  calibrationLegs3d,
  calibrationMark,
  joinedPath,
  calibrationName,
} from '../../src/mission/calibrationMark.js'

const perna = (a, b) => [a, b]
const legs = [perna([-8, 40], [-7.999, 40]), perna([-7.999, 40.001], [-8, 40.001])]
const calibration = { legs, heightM: 40 }
const t = (k) => ({ 'map.calibration': 'Calibração', 'map.calibrationOut': 'fora da missão' })[k]
const apart = { lines: legs, calLines: 2, calApart: true }

/** Cor sRGB em CIE L*a*b*, para medir a diferença entre duas. */
const lab = (hex) => {
  const c = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92))
  const f = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116)
  const x = f((0.4124 * c[0] + 0.3576 * c[1] + 0.1805 * c[2]) / 0.95047)
  const y = f(0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2])
  const z = f((0.0193 * c[0] + 0.1192 * c[1] + 0.9505 * c[2]) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}
const distancia = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]))

describe('a marca da calibração nos mapas', () => {
  it('a cor não é a de nenhuma base nem de nenhum voo, nem parecida', () => {
    for (const c of [...BASE_COLORS, ...BLOCK_COLORS])
      expect(distancia(CALIBRATION_COLOR, c), c).toBeGreaterThan(40)
  })

  it('num voo só dela, leva o rótulo desse voo', () => {
    const blocks = [{ id: 0, calibrationOnly: true, lines: legs }, { id: 1 }]
    const m = calibrationMark({
      calibration,
      plan: apart,
      blocks,
      byBlock: { 0: { flightLabel: 'U-1' } },
    })
    expect(m).toMatchObject({ id: 0, flight: 'U-1', out: false })
    expect(calibrationName(t, m)).toBe('Calibração · U-1')
    expect(m.top[1]).toBe(40.001)
  })

  it('com as linhas do primeiro voo, só o nome', () => {
    const plan = { lines: [...legs, legs[0]], calLines: 2 }
    const m = calibrationMark({ calibration, plan, blocks: null })
    expect(m).toMatchObject({ id: null, flight: null, out: false })
    expect(calibrationName(t, m)).toBe('Calibração')
  })

  it('fora da missão, ou ainda sem plano, vê-se na mesma e di-lo', () => {
    for (const plan of [null, { error: 'x' }, { lines: legs, calLines: 0, cellPlans: [] }]) {
      const m = calibrationMark({ calibration, plan })
      expect(m).toMatchObject({ out: true, legs })
      expect(calibrationName(t, m)).toBe('Calibração · fora da missão')
    }
    expect(calibrationMark({ calibration: null, plan: apart })).toBe(null)
  })

  it('a de um voo já feito fica onde se voou', () => {
    const voada = [perna([-8.01, 40], [-8.009, 40])]
    const blocks = [{ id: 0, calibrationOnly: true, lines: voada }]
    expect(calibrationMark({ calibration, plan: apart, blocks }).legs).toBe(voada)
  })

  it('na vista 3D: à altura a que a rota passa; fora da missão, sem altura', () => {
    const m = calibrationMark({ calibration, plan: apart })
    const rota = legs.flat().map(([x, y], i) => [x, y, 60 + i])
    expect(
      calibrationLegs3d(m, rota)
        .flat()
        .map((p) => p[2]),
    ).toEqual([60, 61, 62, 63])
    const fora = calibrationLegs3d({ ...m, out: true }, rota).flat()
    expect(fora.every((p) => p[2] === null)).toBe(true)
  })

  it('na ficha de campo: a figura com traço duplo e nome, e só ela', () => {
    const voo = (blockId, extra) => ({
      ...{ blockId, flightLabel: `A-${blockId}`, route: legs.flat() },
      ...extra,
    })
    const sheet = {
      ...{ label: 'A', point: [-8, 40], radiusM: 50 },
      flights: [voo(1, { calibrationOnly: true }), voo(2)],
    }
    const props = { sheet, label: 'mapa', legend: '', id: 'x', calibration: 'Calibração' }
    const html = renderToStaticMarkup(createElement(SheetMap, props))
    expect(html.match(/base-sheet-map-cal/g)).toHaveLength(1)
    expect(html).toContain('Calibração · A-1')
    expect(html.match(/>A-1</g)).toBe(null)
    expect(html.match(/>A-2</g)).toHaveLength(1)
  })

  it('no relatório: traço duplo mais grosso do que as linhas, e o nome', () => {
    const tracos = []
    const textos = []
    const ctx = new Proxy(
      { lineWidth: 1, strokeStyle: '', dash: [], measureText: (s) => ({ width: 9 * s.length }) },
      {
        get: (o, k) => {
          if (k in o) return o[k]
          if (k === 'stroke')
            return () => tracos.push({ c: o.strokeStyle, w: o.lineWidth, d: o.dash })
          if (k === 'fillText') return (s) => textos.push(s)
          if (k === 'setLineDash') return (d) => (o.dash = d)
          return () => {}
        },
      },
    )
    const view = { project: ([x, y]) => [(x + 8) * 1e5, (40 - y) * 1e5] }
    const m = calibrationMark({ calibration, plan: null })
    drawCalibration(ctx, view, m, 'Calibração · fora da missão')
    const cor = tracos.filter((s) => s.c === CALIBRATION_COLOR)
    expect(cor.some((s) => s.w > 2 && s.d.length > 0)).toBe(true)
    expect(tracos.some((s) => s.c === '#ffffff' && s.w > 4)).toBe(true)
    expect(textos).toEqual(['Calibração · fora da missão'])
    tracos.length = 0
    drawCalibration(ctx, view, { ...m, out: false }, 'Calibração')
    expect(tracos.filter((s) => s.c === CALIBRATION_COLOR).every((s) => !s.d.length)).toBe(true)
  })
})

describe('o traço que liga as linhas', () => {
  const [figura, a, b] = [
    [
      [0, 0],
      [0, 1],
    ],
    [
      [5, 0],
      [5, 1],
    ],
    [
      [6, 1],
      [6, 0],
    ],
  ]
  const lines = [figura, a, b]
  const plano = { lines, waypoints: lines.flat(), calLines: 1, calFigure: 1 }

  it('um voo de calibração à parte não se liga à área', () => {
    const blocks = [{ id: 1, calibrationOnly: true }, { id: 2 }]
    expect(joinedPath(plano, blocks, null)).toEqual([...a, ...b])
    expect(joinedPath(plano, blocks, () => [[9, 9]])).toEqual([...a, [9, 9], ...b])
  })
  it('com a figura no voo das linhas, ou sem divisão, o traço é o do plano', () => {
    expect(joinedPath(plano, [{ id: 1 }, { id: 2 }], null)).toEqual(plano.waypoints)
    expect(joinedPath(plano, null, null)).toEqual(plano.waypoints)
  })
})
