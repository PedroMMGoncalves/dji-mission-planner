/**
 * Um voo do magnetómetro cabe na bateria com tudo o que voa: as linhas que um
 * buraco ou uma zona a não sobrevoar parte, a deslocação da sua base e, com o
 * seguimento de terreno, as subidas (#228). E o voo que só leva a figura de
 * calibração diz-se no plano, no cartão e no nome do ficheiro (#231).
 *
 * O que NÃO se verifica: na «Bateria» as células não dependem das bases; com
 * uma base fora do bloco um voo cheio pode passar, e o preflight avisa.
 */
import { describe, expect, test } from 'vitest'
import { buildAreaExport } from '../../src/mission/areaExport.js'
import { computeZones, layoutBlocks } from '../../src/mission/baseLayout.js'
import { planBlocks } from '../../src/mission/blocks.js'
import { timeModelFor } from '../../src/mission/magnetometer.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'

const kx = 111320 * Math.cos((38.04 * Math.PI) / 180)
const ky = 110950
const P = ([x, y]) => [-8.42 + x / kx, 38.04 + y / ky]
const rect = (w, h, x = 0, y = 0) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
]
const elevationAt = (lon, lat) => {
  const [x, y] = [(lon + 8.42) * kx, (lat - 38.04) * ky]
  return 200 + 0.04 * x + 25 * Math.sin(x / 180) * Math.cos(y / 220)
}
const TERRAIN = { elevationAt, resolutionM: 10, bbox: [-9, 37.5, -8, 38.5] }
const HOLE = rect(150, 150, 280, 230)
const OCTAGON = [
  [600, 0],
  [1400, 0],
  [2000, 550],
  [2000, 1350],
  [1400, 1900],
  [600, 1900],
  [0, 1350],
  [0, 550],
]
const HARDER = { magCornerControl: true, magReciprocal: true }

/** A missão e, por voo, o que passa do tempo útil (s), com a base e o tempo fixo. */
function fly({
  ring = rect(700, 600),
  hole = HOLE,
  noFly = true,
  mode,
  angle,
  params = {},
  bases = [],
  aircraftId = 'M400',
  usefulMin = 35,
  vlosM = 1000,
  relief = false,
}) {
  const marked = bases.map((p, i) => ({
    id: `b${i}`,
    label: 'ABC'[i],
    point: P(p),
    radiusM: null,
  }))
  const zones = computeZones(marked, { elevationAt: relief ? elevationAt : null, maxReliefM: 10 })
  const m = planMissionFromProject(
    {
      drone: { aircraftId, payloadId: 'R3' },
      ring: ring.map(P),
      holes: hole ? [hole.map(P)] : [],
      params: { altitude: 50, manualSpacing: 50, speed: 10, angle, magOverlapLines: 1, ...params },
      battery: { usefulMin },
      // (em «Bateria», os quadrados com que fica um projecto com voos feitos)
      split: { mode, keptCells: true, ...(noFly ? { noFlyZones: [0] } : {}) },
      bases: marked,
      terrainFollow: { enabled: relief, tolerance: 5 },
    },
    { vlosM, terrain: relief ? TERRAIN : null, zones },
  )
  const layout = layoutBlocks({ blocks: m.blocks, bases: marked, zones, vlosM, speed: m.speed })
  const { overheadS } = timeModelFor(m.params, 'magnetometer')
  const over = m.blocks.map(
    (b) => b.timeS + overheadS + layout.byBlock[b.id].transitS - usefulMin * 60,
  )
  return { m, layout, over }
}

describe('«Bateria» com um buraco ou uma zona a não sobrevoar', () => {
  test('o lado conta as linhas que a zona parte', () => {
    // 36,2 min para 35, com o mesmo número de voos
    const { m, over } = fly({
      mode: 'battery',
      angle: 45,
      params: { magMargin: true, magMarginM: 100 },
      bases: [[0, 0]],
    })
    expect(m.blocks).toHaveLength(3)
    expect(Math.max(...over)).toBeLessThanOrEqual(0)
    // e aqui dois voos não chegavam: o mais longo passava 1,8 min
    const narrow = fly({
      mode: 'battery',
      ring: rect(1000, 600),
      hole: rect(100, 300, 150, 200),
      angle: 90,
      vlosM: 1500,
      bases: [[-200, -200]],
    })
    expect(narrow.m.blocks).toHaveLength(3)
    expect(Math.max(...narrow.over)).toBeLessThanOrEqual(0)
  })
  test('as ligações por dentro não gastam o tempo da deslocação à base', () => {
    // as mesmas células davam um voo 54 s acima, sem a deslocação na conta
    const { m, over } = fly({
      mode: 'battery',
      ring: rect(1000, 1000),
      hole: rect(100, 200, 250, 250),
      noFly: false,
      angle: 90,
      params: { magMargin: true, magMarginM: 80 },
      vlosM: 1500,
      bases: [[-300, -300]],
    })
    expect(m.tileSide).toBe(510)
    expect(m.blocks).toHaveLength(4)
    expect(Math.max(...over)).toBeLessThanOrEqual(0)
  })
})

describe('o relevo no corte do magnetómetro', () => {
  const LINES = {
    mode: 'lines',
    aircraftId: 'M300RTK',
    usefulMin: 25,
    vlosM: 500,
    angle: 137,
    params: HARDER,
    bases: [
      [-50, -50],
      [750, 300],
      [350, 650],
    ],
  }
  const BLOCKS = {
    mode: 'blocks',
    aircraftId: 'M300RTK',
    usefulMin: 25,
    angle: 0,
    params: {
      magCalibration: true,
      magCalPlaced: true,
      magCalLon: P([100, 75])[0],
      magCalLat: P([100, 75])[1],
    },
    bases: [[-50, -50]],
  }
  test('por linhas e por blocos, cada voo cabe com as subidas e o contorno das zonas', () => {
    // sem bases e sem zonas, só as subidas: passava 1 a 3 s
    const climbs = {
      ...LINES,
      ring: OCTAGON,
      hole: null,
      noFly: false,
      params: { magOverlapLines: 0 },
      bases: [],
    }
    for (const c of [climbs, LINES, BLOCKS]) {
      const { m, over } = fly({ ...c, relief: true })
      expect(m.terrainResult.error).toBeUndefined()
      expect(Math.max(...over), c.mode).toBeLessThanOrEqual(0)
    }
  })

  // a parte de planBlocks, com um relevo dado à mão
  const cutWith = (reliefTimes, usefulMin = 25) => {
    const { m } = fly({ ...LINES, bases: [], params: {}, noFly: false, hole: null })
    return planBlocks(m.planOk, {
      split: { mode: 'lines' },
      batteryMin: usefulMin,
      speed: 10,
      spacingM: 50,
      overshootM: 20,
      lineChangeS: 41,
      overheadS: 210,
      tiePerBlock: true,
      reliefTimes,
    })
  }
  const heavier = (k) => (blocks) => blocks.map((b) => ({ ...b, timeS: b.timeS * k }))
  test('sem nada a mais, ou sem medida, o corte é o de sempre', () => {
    const plain = cutWith(null)
    expect(cutWith(heavier(0.5))).toEqual(plain)
    expect(cutWith(() => null)).toEqual(plain)
  })
  test('com um voo mais pesado corta-se antes, sem perder linhas', () => {
    const plain = cutWith(null)
    const cut = cutWith(heavier(1.2))
    expect(cut.length).toBeGreaterThanOrEqual(plain.length)
    const survey = (bs) =>
      new Set(bs.flatMap((b) => b.lines.slice(0, b.controlFrom ?? b.lines.length))).size
    expect(survey(cut)).toBe(survey(plain))
    for (const b of cut)
      expect(1.2 * b.timeS + b.selfTransitS + b.overheadS).toBeLessThanOrEqual(25 * 60)
  })
  test('voos de uma linha só, que não encurtam, ficam como estavam', () => {
    const plain = cutWith(null, 4)
    expect(cutWith(heavier(3), 4)).toEqual(plain)
  })
})

describe('o voo que só leva a figura de calibração', () => {
  const at = ([x, y]) => ({
    mode: 'blocks',
    angle: 90,
    ring: rect(1200, 700),
    hole: null,
    noFly: false,
    vlosM: 500,
    params: {
      magCalibration: true,
      magCalPlaced: true,
      magCalLon: P([x, y])[0],
      magCalLat: P([x, y])[1],
    },
  })
  const files = ({ m, layout }) =>
    buildAreaExport({
      missionName: 'm',
      plan: m.planOk,
      terrainResult: null,
      blocks: m.blocks,
      spacingM: 50,
      photoMode: 'distance',
      sensorType: 'magnetometer',
      altitude: 50,
      speed: 10,
      layout,
    }).blocks.map((b) => b.name)

  test('longe das linhas: é o primeiro, está marcado, e o ficheiro acaba em -cal', () => {
    for (const bases of [[], [[-100, -100]]]) {
      const r = fly({ ...at([-900, -900]), bases })
      expect(r.m.blocks.map((b) => Boolean(b.calibrationOnly))).toEqual(
        r.m.blocks.map((_, i) => i === 0),
      )
      expect(r.layout.byBlock[1]).toMatchObject({ flight: 1, calibrationOnly: true })
      expect(files(r).map((f) => f.endsWith('-cal'))).toEqual(r.m.blocks.map((_, i) => i === 0))
    }
  })
  test('ao pé delas vai com as linhas, e nenhum voo leva a marca', () => {
    const r = fly(at([100, 100]))
    expect(r.m.blocks[0].calibration).toBe(true)
    expect(r.m.blocks.some((b) => 'calibrationOnly' in b)).toBe(false)
    expect(files(r).some((f) => f.includes('-cal'))).toBe(false)
  })
})
