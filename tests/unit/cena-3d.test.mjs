// Enquadramento do visualizador 3D (utils/scene3d.js): a cena de pormenor é
// a missão com uma margem, não o relevo inteiro. Com o relevo global (blocos
// de ~7,7 km, três de lado) a imagem de satélite ficava a ~11 m por píxel e
// a malha com quadrículas de mais de 100 m.
import { describe, expect, it } from 'vitest'
import {
  MAX_SEGMENTS,
  MIN_SEGMENTS,
  OUTER_SEGMENTS,
  focusBox,
  imageryResolutionM,
  imageryZoom,
  meshSegments,
  pointsBox,
  snapToGrid,
} from '../../src/utils/scene3d.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

// três blocos de zoom 12 de lado, à volta de Beja
const RELEVO = [-8.0859375, 37.92686760148135, -7.822265625, 38.13455657705411]
const LAT = 38.03
const mLon = metersPerDegLon(LAT)
// uma área de ~1 km de lado
const AREA = [
  [-7.96, 38.025],
  [-7.9486, 38.025],
  [-7.9486, 38.034],
  [-7.96, 38.034],
]
const ladoM = (b) => Math.max((b[2] - b[0]) * mLon, (b[3] - b[1]) * M_PER_DEG_LAT)

describe('caixa de pormenor', () => {
  it('pointsBox ignora pontos inválidos e devolve null sem nenhum', () => {
    expect(pointsBox([])).toBeNull()
    expect(pointsBox([null, [NaN, 1], undefined])).toBeNull()
    expect(pointsBox([[1, 2, 50], null, [3, -1]])).toEqual([1, -1, 3, 2])
  })

  it('sem missão, a caixa é a do relevo', () => {
    expect(focusBox(RELEVO, [])).toEqual(RELEVO)
    expect(focusBox(RELEVO, null)).toEqual(RELEVO)
  })

  it('com missão, é a missão com margem: muito menor do que o relevo', () => {
    const f = focusBox(RELEVO, AREA)
    expect(ladoM(RELEVO)).toBeGreaterThan(20000)
    expect(ladoM(f)).toBeGreaterThan(1000 + 2 * 300 - 1)
    expect(ladoM(f)).toBeLessThan(2000)
    for (const p of AREA) {
      expect(p[0]).toBeGreaterThan(f[0])
      expect(p[0]).toBeLessThan(f[2])
      expect(p[1]).toBeGreaterThan(f[1])
      expect(p[1]).toBeLessThan(f[3])
    }
  })

  it('a margem cresce com a missão e nunca sai do relevo', () => {
    const grande = focusBox(RELEVO, [
      [-8.08, 37.93],
      [-7.83, 38.13],
    ])
    expect(grande[0]).toBeGreaterThanOrEqual(RELEVO[0])
    expect(grande[1]).toBeGreaterThanOrEqual(RELEVO[1])
    expect(grande[2]).toBeLessThanOrEqual(RELEVO[2])
    expect(grande[3]).toBeLessThanOrEqual(RELEVO[3])
  })

  it('pontos todos fora do relevo: fica o relevo', () => {
    expect(focusBox(RELEVO, [[0, 0]])).toEqual(RELEVO)
  })
})

describe('encaixe na grelha do relevo em volta', () => {
  it('alarga para fora, até linhas da grelha, e contém o pormenor', () => {
    const f = focusBox(RELEVO, AREA)
    const s = snapToGrid(f, RELEVO)
    expect(s).not.toBeNull()
    expect(s.box[0]).toBeLessThanOrEqual(f[0])
    expect(s.box[1]).toBeLessThanOrEqual(f[1])
    expect(s.box[2]).toBeGreaterThanOrEqual(f[2])
    expect(s.box[3]).toBeGreaterThanOrEqual(f[3])
    const dLon = (RELEVO[2] - RELEVO[0]) / OUTER_SEGMENTS
    const dLat = (RELEVO[3] - RELEVO[1]) / OUTER_SEGMENTS
    expect(s.box[0]).toBeCloseTo(RELEVO[0] + s.ix0 * dLon, 12)
    expect(s.box[2]).toBeCloseTo(RELEVO[0] + s.ix1 * dLon, 12)
    // iy conta de norte
    expect(s.box[3]).toBeCloseTo(RELEVO[3] - s.iy0 * dLat, 12)
    expect(s.box[1]).toBeCloseTo(RELEVO[3] - s.iy1 * dLat, 12)
    // ainda à escala da missão: nem uma quadrícula a mais de cada lado
    expect(ladoM(s.box)).toBeLessThan(ladoM(f) + 2 * 200)
  })

  it('pelo menos três quadrículas de lado, também num canto do relevo', () => {
    const canto = [RELEVO[0], RELEVO[1], RELEVO[0] + 1e-5, RELEVO[1] + 1e-5]
    const s = snapToGrid(canto, RELEVO)
    expect(s.ix0).toBe(0)
    expect(s.ix1 - s.ix0).toBeGreaterThanOrEqual(3)
    expect(s.iy1).toBe(OUTER_SEGMENTS)
    expect(s.iy1 - s.iy0).toBeGreaterThanOrEqual(3)
  })

  it('pormenor que já ocupa quase todo o relevo (MDT recortado): sem relevo em volta', () => {
    expect(snapToGrid(RELEVO, RELEVO)).toBeNull()
    const mdt = [-7.97, 38.02, -7.94, 38.04]
    expect(snapToGrid(focusBox(mdt, AREA), mdt)).toBeNull()
  })

  it('entradas inválidas: null', () => {
    expect(snapToGrid(null, RELEVO)).toBeNull()
    expect(snapToGrid(RELEVO, [0, 0, 0, 0])).toBeNull()
  })
})

describe('malha e imagem à escala do pormenor', () => {
  it('a malha vai de 200 a 400 quadrículas, com 2 m por alvo', () => {
    expect(meshSegments(0)).toBe(MIN_SEGMENTS)
    expect(meshSegments(300)).toBe(MIN_SEGMENTS)
    expect(meshSegments(600)).toBe(300)
    expect(meshSegments(5000)).toBe(MAX_SEGMENTS)
  })

  it('a imagem do relevo inteiro era de ~11 m por píxel; a do pormenor fica abaixo de 1 m', () => {
    const antes = imageryResolutionM(imageryZoom(RELEVO, 2048), LAT)
    expect(antes).toBeGreaterThan(7)
    const s = snapToGrid(focusBox(RELEVO, AREA), RELEVO)
    const z2048 = imageryZoom(s.box, 2048)
    const z4096 = imageryZoom(s.box, 4096)
    expect(imageryResolutionM(z2048, LAT)).toBeLessThan(2)
    expect(imageryResolutionM(z4096, LAT)).toBeLessThan(1)
    expect(z4096).toBeGreaterThanOrEqual(z2048)
  })

  it('o zoom nunca passa do máximo do serviço nem desce de 6', () => {
    expect(imageryZoom([-7.95, 38.03, -7.9499, 38.0301], 4096)).toBe(19)
    expect(imageryZoom([-179, -80, 179, 80], 256)).toBe(6)
  })
})
