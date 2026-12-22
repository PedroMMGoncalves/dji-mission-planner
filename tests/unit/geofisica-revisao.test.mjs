/**
 * O que a revisão com agentes encontrou na Geofísica (#141 a #147): blocos em
 * áreas que não são rectângulos alinhados, a ligação entre voos, um só tempo
 * por voo, o que cada modo lembra, a figura de calibração e os limites.
 */
import { describe, expect, it } from 'vitest'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import {
  calibrationLegs,
  controlCrossings,
  flightGroups,
  lineTable,
  sensorParams,
} from '../../src/mission/magnetometer.js'
import { areaKeyOf, switchKind } from '../../src/mission/modeMemory.js'
import { flightOwnS } from '../../src/mission/opsSummary.js'
import { normalizeProject } from '../../src/mission/project.js'
import { clampParam, DEFAULT_PARAMS } from '../../src/mission/defaults.js'
import { droneForAircraft } from '../../src/data/drones.js'
import { shortDistM } from '../../src/utils/geo.js'
import { safeFileStem } from '../../src/utils/exporters.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'
import * as turf from '@turf/turf'

const kx = metersPerDegLon(38)
const P = ([x, y]) => [-8 + x / kx, 38 + y / M_PER_DEG_LAT]
const turn = (pts, deg) => {
  const a = (deg * Math.PI) / 180
  return pts.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)])
}
const rect = (w, h) => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h],
]
const survey = (pts, { params = {}, split = {}, battery = 30 } = {}) =>
  planMissionFromProject(
    {
      drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
      ring: pts.map(P),
      params: { altitude: 50, manualSpacing: 50, speed: 10, angle: 90, ...params },
      battery: { usefulMin: battery },
      split: { mode: 'blocks', ...split },
    },
    { vlosM: 1000 },
  )
const table = (m) => lineTable(m.planOk, { blocks: m.blocks, overshootM: m.params.overshoot })
const under = (m) => {
  const c = controlCrossings(table(m))
  return c.under / c.lines
}

describe('#141: dois cruzamentos por linha em qualquer forma', () => {
  const T = [
    [840, 0],
    [1560, 0],
    [1560, 1620],
    [2400, 1620],
    [2400, 2700],
    [0, 2700],
    [0, 1620],
    [840, 1620],
  ]
  const U = [
    [0, 0],
    [2400, 0],
    [2400, 2000],
    [1680, 2000],
    [1680, 600],
    [720, 600],
    [720, 2000],
    [0, 2000],
  ]
  const L = [
    [0, 0],
    [2500, 0],
    [2500, 700],
    [1000, 700],
    [1000, 2000],
    [0, 2000],
  ]
  const shapes = {
    'rectângulo rodado 10°': turn(rect(2500, 2000), 10),
    'rectângulo rodado 20°': turn(rect(2500, 2000), 20),
    'rectângulo rodado 45°': turn(rect(2500, 2000), 45),
    trapézio: [
      [0, 0],
      [2000, 0],
      [1500, 1500],
      [400, 1500],
    ],
    triângulo: [
      [0, 0],
      [2500, 0],
      [750, 2000],
    ],
    L,
    T,
    U,
  }
  for (const [name, pts] of Object.entries(shapes))
    it(name, () => {
      const m = survey(pts)
      expect(m.planOk.strips.length).toBeGreaterThan(1)
      // só as linhas curtas dos cantos, com menos de 100 m úteis, podem falhar
      expect(under(m)).toBeLessThan(0.04)
      // nada se perde: cada linha do plano está em algum voo
      const flown = new Set(m.blocks.flatMap((b) => b.lines))
      const survey0 = m.planOk.lines.slice(0, m.planOk.tieStartLine)
      expect(survey0.every((s) => flown.has(s))).toBe(true)
    })
  it('os braços de uma área côncava não partilham voos', () => {
    for (const [pts, angle] of [
      [T, 154],
      [U, 0],
    ]) {
      const m = survey(pts, { params: { angle } })
      for (const b of m.blocks)
        for (let i = 1; i < b.lines.length; i++)
          expect(shortDistM(b.lines[i - 1].at(-1), b.lines[i][0])).toBeLessThan(1000)
    }
  })
  it('uma coluna de controlo nova não salta um vão (#152)', () => {
    // linhas de controlo só sobre terreno com linhas: nenhuma passa mais de
    // dois espaçamentos fora da área
    const shapes3 = [
      [
        turn(
          L.map(([x, y]) => [x * 1.7, y * 1.7]),
          0,
        ),
        35,
      ],
      [U, 20],
      [T, 154],
    ]
    for (const [pts, angle] of shapes3) {
      const m = survey(pts, { params: { angle, manualSpacing: 100, magReferenceLine: true } })
      const poly = turf.polygon([[...pts, pts[0]].map(P)])
      for (const b of m.blocks)
        for (const s of b.lines.slice(b.controlFrom)) {
          let run = 0
          const n = Math.ceil(shortDistM(...s) / 10)
          for (let i = 0; i <= n; i++) {
            const p = [0, 1].map((k) => s[0][k] + ((s[1][k] - s[0][k]) * i) / n)
            run = turf.booleanPointInPolygon(p, poly) ? 0 : run + 10
            expect(run).toBeLessThan(250)
          }
        }
    }
  })
  it('equilibrar os voos não tira controlo que cabia na bateria', () => {
    const m = survey(rect(2600, 2000), {
      params: { altitude: 100, manualSpacing: 150, magOverlapLines: 1, magReferenceLine: true },
    })
    expect(under(m)).toBe(0)
    for (const b of m.blocks) expect(b.controlFrom).toBeGreaterThan(1)
  })
})

describe('#142: a ligação entre voos', () => {
  const one = (o) => survey(rect(1000, 1000), { battery: 25, params: { altitude: 100, ...o } })
  it('com a sobreposição por omissão, um só grupo; sem ela, voos soltos', () => {
    expect(DEFAULT_PARAMS.magOverlapLines).toBe(1)
    expect(flightGroups(table(one({}))).length).toBe(1)
    const loose = one({ magOverlapLines: 0 })
    expect(loose.blocks.length).toBeGreaterThan(1)
    expect(flightGroups(table(loose)).length).toBeGreaterThan(1)
  })
  it('a linha de referência também liga, e o controlo dos limites liga as faixas', () => {
    expect(flightGroups(table(one({ magOverlapLines: 0, magReferenceLine: true }))).length).toBe(1)
    expect(flightGroups(table(survey(rect(2500, 2000)))).length).toBe(1)
    expect(flightGroups([])).toEqual([])
  })
})

describe('#144: um só tempo por voo', () => {
  it('o tempo do voo leva a descolagem e a aterragem', () => {
    expect(flightOwnS({ timeS: 600, overheadS: 210 })).toBe(810)
    expect(flightOwnS({ timeS: 600 })).toBe(600)
    expect(flightOwnS(null)).toBe(0)
  })
  it('uma missão que o controlo inteiro punha acima da bateria parte-se em dois voos (#152)', () => {
    const small = (w, h) => [
      [0, 0],
      [w, 0],
      [w, h * 0.35],
      [w * 0.4, h * 0.35],
      [w * 0.4, h],
      [0, h],
    ]
    for (const [w, h, angle] of [
      [523, 1184, 69],
      [1148, 558, 18],
    ])
      for (const mode of ['lines', 'blocks']) {
        const m = survey(small(w, h), { params: { angle, manualSpacing: 100 }, split: { mode } })
        for (const b of m.blocks)
          expect(flightOwnS(b) + b.selfTransitS).toBeLessThanOrEqual(30 * 60 + 1)
      }
  })
  it('nenhum voo com duas linhas ou mais passa do tempo útil', () => {
    for (const deg of [0, 20, 48]) {
      const m = survey(turn(rect(2130, 2535), deg), { params: { magReferenceLine: true } })
      for (const b of m.blocks) {
        const n = b.lines.slice(0, b.controlFrom).length
        const t = flightOwnS(b) + b.selfTransitS
        if (n > 2) expect(t).toBeLessThanOrEqual(30 * 60 + 1)
      }
    }
  })
  it('a distância curta é a do turf a menos de 1 ppm', () => {
    const [a, b] = [P([0, 0]), P([2500, 1800])]
    const d = turf.distance(a, b, { units: 'meters' })
    expect(Math.abs(shortDistM(a, b) / d - 1)).toBeLessThan(1e-6)
  })
})

describe('#145: o que cada modo lembra', () => {
  const photo = {
    drone: { aircraftId: 'M3E', payloadId: 'M3E_WIDE', rtk: true },
    params: { ...DEFAULT_PARAMS, altitude: 80, angle: 30 },
    splitMode: 'battery',
    terrainFollow: { enabled: false, tolerance: 7 },
  }
  it('ir à Geofísica e voltar repõe a aeronave, o RTK, a altura e a divisão', () => {
    const there = switchKind(photo, true, null)
    expect(there.next.drone.payloadId).toBe('R3')
    expect(there.next.splitMode).toBe('blocks')
    expect(there.next.terrainFollow.enabled).toBe(true)
    expect(there.next.params.altitude).toBe(DEFAULT_PARAMS.altitude)
    expect(there.next.params.angle).toBe(30)
    const mag = { ...there.next, params: { ...photo.params, altitude: 40 }, splitMode: 'lines' }
    const back = switchKind(mag, false, there.memory)
    expect(back.next.drone).toEqual(photo.drone)
    expect(back.next.params.altitude).toBe(80)
    expect(back.next.splitMode).toBe('battery')
    expect(back.next.terrainFollow).toEqual(photo.terrainFollow)
    // e a Geofísica volta como estava
    const again = switchKind(photo, true, back.memory)
    expect(again.next.params.altitude).toBe(40)
    expect(again.next.splitMode).toBe('lines')
  })
  it('sem troca de tipo não há nada a repor; sem memória, os blocos passam a linhas', () => {
    expect(switchKind(photo, false, null)).toBeNull()
    const mag = { ...photo, drone: { aircraftId: 'M400', payloadId: 'R3' }, splitMode: 'blocks' }
    expect(switchKind(mag, false, null).next.splitMode).toBe('lines')
  })
  it('o ângulo lembrado só vale na mesma área (#152)', () => {
    const at = (areaKey, angle, drone = photo.drone) => ({
      ...photo,
      drone,
      areaKey,
      params: { ...photo.params, angle },
    })
    const mag = { aircraftId: 'M300RTK', payloadId: 'R3' }
    const there = switchKind(at('a', 30), true, null)
    expect(switchKind(at('a', 75, mag), false, there.memory).next.params.angle).toBe(30)
    expect(switchKind(at('b', 75, mag), false, there.memory).next.params.angle).toBe(75)
    expect(areaKeyOf(null)).toBeNull()
    expect(areaKeyOf([[-8, 38]])).toBe('1:-8.00000,38.00000')
  })
  it('trocar de aeronave não desliga o RTK', () => {
    expect(
      droneForAircraft({ aircraftId: 'M300RTK', payloadId: 'P1', rtk: true }, 'M400').rtk,
    ).toBe(true)
  })
  it('um projecto com o R3 noutro modo abre na área; uma memória estragada ignora-se', () => {
    const p = { version: 2, drone: { aircraftId: 'M300RTK', payloadId: 'R3' }, split: {} }
    expect(normalizeProject({ ...p, missionMode: 'corridor' }).missionMode).toBe('area')
    expect(normalizeProject({ ...p, modeMemory: { drone: 1 } }).modeMemory).toBeNull()
    const bad = { drone: { aircraftId: 'X', payloadId: 'Y' }, params: {} }
    expect(normalizeProject({ ...p, modeMemory: bad }).modeMemory).toBeNull()
    const odd = { drone: { aircraftId: 'M3E', payloadId: 'M3E_WIDE' }, params: {}, splitMode: 'z' }
    expect(normalizeProject({ ...p, modeMemory: odd }).modeMemory.splitMode).toBe('none')
  })
})

describe('#146, #147: limites e desenho', () => {
  it('espaçamento mínimo, controlo até 1000 m e contagens inteiras', () => {
    const p = (o) => sensorParams({ ...DEFAULT_PARAMS, ...o }, 'magnetometer', 10)
    expect(p({ manualSpacing: 1 }).manualSpacing).toBe(5)
    expect(p({ manualSpacing: 200 }).tieEveryM).toBe(1000)
    expect(p({ manualSpacing: 50 }).tieEveryM).toBe(400)
    expect(p({ bufferPct: 20 }).bufferPct).toBe(0)
    expect(clampParam('magControlEvery', 2.7)).toBe(3)
  })
  // cerca de 1 s numa máquina livre (24 s antes); o limite largo é para a
  // cobertura em paralelo, e só apanha um bloqueio a sério
  it('uma área grande com linhas apertadas planeia-se', () => {
    const m = survey(rect(2600, 2600), { params: { manualSpacing: 20, magControlEvery: 1 } })
    expect(m.blocks.length).toBeGreaterThan(50)
  }, 60000)
  it('a figura de calibração voa os rumos das linhas e do controlo', () => {
    for (const angle of [0, 30, 45, 90, 120]) {
      const legs = calibrationLegs({ lon: -8, lat: 38, sideM: 150, angleDeg: angle })
      const head = legs.map(([a, b]) => (turf.bearing(a, b) + 360) % 360)
      for (const want of [angle, angle + 90, angle + 180, angle + 270]) {
        const off = head.map((h) => Math.abs(((h - want + 540) % 360) - 180))
        expect(Math.min(...off)).toBeLessThan(0.1)
      }
    }
  })
  it('o nome do ficheiro tem limite', () => {
    expect(safeFileStem('a'.repeat(300)).length).toBe(100)
  })
})
