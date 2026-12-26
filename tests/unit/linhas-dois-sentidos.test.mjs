/**
 * Linhas nos dois sentidos e capacidades por sensor (#147).
 */
import { describe, expect, it } from 'vitest'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import {
  controlCrossings,
  flightGroups,
  isLineSurvey,
  isMagnetometer,
  lineTable,
  reciprocalState,
  sensorParams,
  timeModelFor,
  withReciprocal,
} from '../../src/mission/magnetometer.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { planTerrainFollow } from '../../src/mission/terrainFollow.js'
import { SENSOR_CAPS, sensorCaps } from '../../src/data/sensorTypes.js'
import { PAYLOADS } from '../../src/data/drones.js'
import { computeFootprint, shortDistM } from '../../src/utils/geo.js'
import { DEFAULT_PARAMS } from '../../src/mission/defaults.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

const kx = metersPerDegLon(38)
const P = (x, y) => [-8 + x / kx, 38 + y / M_PER_DEG_LAT]
const survey = (mode, params = {}, [w, h] = [2500, 2000], usefulMin = 30) =>
  planMissionFromProject(
    {
      drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
      ring: [P(0, 0), P(w, 0), P(w, h), P(0, h)],
      params: { altitude: 50, manualSpacing: 50, angle: 90, magReciprocal: true, ...params },
      battery: { usefulMin },
      split: { mode },
    },
    { vlosM: 1000 },
  )
const cal = {
  magCalibration: true,
  magCalPlaced: true,
  magCalLon: P(-300, -300)[0],
  magCalLat: P(-300, -300)[1],
}
const table = (m) => lineTable(m.planOk, { blocks: m.blocks, overshootM: m.params.overshoot })

describe('linhas nos dois sentidos', () => {
  for (const mode of ['none', 'lines', 'blocks'])
    for (const withCal of [false, true])
      it(`${mode}${withCal ? ', com calibração' : ''}: duas, no primeiro voo do levantamento, e a linha inversa também se voa`, () => {
        const m = survey(mode, withCal ? cal : {})
        const rows = table(m)
        const back = rows.filter((r) => r.type === 'reciprocal')
        expect(back).toHaveLength(2)
        // a figura fica a 300 m do canto: por linhas leva o voo para fora do alcance
        // visual e faz um voo só seu (#229); em blocos a faixa mais perto leva-a
        const survey1 = rows.find((r) => r.type !== 'calibration').flight
        expect(rows[0].flight === survey1).toBe(!(withCal && mode === 'lines'))
        for (const r of back) {
          expect(r.flight).toBe(survey1)
          const same = rows.filter((x) => x.type === 'line' && x.planLine === r.planLine)
          expect(same).toHaveLength(1)
          // os mesmos extremos, trocados
          expect(same[0].startLon).toBeCloseTo(r.endLon, 9)
          expect(same[0].endLat).toBeCloseTo(r.startLat, 9)
          expect(Math.abs(same[0].bearingDeg - r.bearingDeg)).toBeCloseTo(180, 0)
        }
        expect(rows.filter((r) => r.type === 'calibration')).toHaveLength(withCal ? 8 : 0)
        // nada mais muda no levantamento
        const base = survey(mode, { ...(withCal ? cal : {}), magReciprocal: false })
        const count = (x) =>
          new Set(
            table(x)
              .filter((r) => r.type === 'line')
              .map((r) => r.planLine),
          )
        expect(count(m).size).toBe(count(base).size)
        expect(controlCrossings(rows).under).toBe(0)
        expect(flightGroups(rows)).toHaveLength(flightGroups(table(base)).length)
        // as passagens seguidas não coincidem: nenhuma inversão sobre a mesma linha
        const first = m.blocks ? m.blocks[0].lines : m.planOk.lines
        for (let i = 1; i < first.length; i++)
          expect(shortDistM(first[i - 1][1], first[i][0])).toBeGreaterThan(5)
      })
  it('só a figura sobe à altura de calibração', () => {
    const m = survey('blocks', cal)
    const tf = planTerrainFollow({ elevationAt: () => 100 }, m.planOk, {
      blocks: m.blocks,
      refElev: 100,
      agl: 50,
      disc: true,
    })
    const b = tf.blocks3[0]
    const upTo = (n) => b.perLine.slice(0, n).reduce((s, k) => s + k, 0)
    expect(b.waypoints.slice(0, upTo(8)).every((w) => w[2] === 120)).toBe(true)
    // as duas linhas ao contrário, à altura do levantamento
    const back = b.waypoints.slice(upTo(8) + b.perLink[8], upTo(10))
    expect(back.every((w) => w[2] === 50)).toBe(true)
  })
  it('com menos de três linhas, em células ou desligadas, o plano fica como estava', () => {
    expect(survey('none', { manualSpacing: 200 }, [600, 250]).planOk.reciprocalOf).toBeUndefined()
    expect(survey('battery').planOk.reciprocalOf).toBeUndefined()
    expect(withReciprocal(null, true, { speed: 10, lineChangeS: 41 })).toBeNull()
    const seg = (y) => [P(0, y), P(500, y)]
    const same = { lines: [seg(0), seg(50), seg(100)], stats: {} }
    expect(withReciprocal(same, true, { speed: 10, lineChangeS: 41 })).toBe(same)
  })
})

describe('os dois sentidos no mesmo voo (#152)', () => {
  it('equilibrar os voos não tira a passagem normal do primeiro; se não couber, diz-se', () => {
    let split = 0
    let ok = 0
    for (const [w, h] of [
      [1500, 1000],
      [1000, 2000],
      [2500, 1800],
      [4000, 1600],
    ])
      for (const mode of ['lines', 'blocks'])
        for (const battery of [15, 20, 30]) {
          const m = survey(mode, {}, [w, h], battery)
          const rows = table(m)
          const first = rows[0].flight
          const pairs = rows.filter(
            (r) =>
              r.type === 'reciprocal' &&
              rows.some(
                (x) => x.type === 'line' && x.planLine === r.planLine && x.flight === first,
              ),
          )
          const state = reciprocalState(m.planOk, rows)
          expect(state).toBe(pairs.length ? null : 'split')
          if (state) split += 1
          else ok += 1
        }
    expect(ok).toBeGreaterThan(split)
    expect(reciprocalState({}, [])).toBe('missing')
    const item = preflightArea({
      plan: survey('none').planOk,
      terrainFollow: { enabled: true },
      magnetometer: { altitudeM: 50, spacingM: 50, overshootM: 20, reciprocal: 'split' },
    }).map((i) => i.code)
    expect(item).toContain('mag-reciprocal-split')
  })
})

describe('capacidades por sensor', () => {
  it('o magnetómetro tem todas; câmaras, LiDAR e próprio nenhuma', () => {
    expect(Object.values(sensorCaps(PAYLOADS.R3.type)).every(Boolean)).toBe(true)
    for (const id of ['P1', 'L3', 'CUSTOM'])
      expect(Object.values(sensorCaps(PAYLOADS[id].type)).some(Boolean)).toBe(false)
    expect(sensorCaps(undefined).geophysical).toBe(false)
  })
  it('um sensor geofísico novo levanta-se por linhas sem herdar o que é do campo magnético', () => {
    SENSOR_CAPS.ensaio = { geophysical: true, noOptics: true, lineSurvey: true, magnetic: false }
    try {
      expect(isLineSurvey('ensaio')).toBe(true)
      expect(isMagnetometer('ensaio')).toBe(false)
      expect(sensorParams(DEFAULT_PARAMS, 'ensaio', 10).tieLine).toBe(true)
      expect(timeModelFor(DEFAULT_PARAMS, 'ensaio').lineChangeS).toBe(41)
      expect(computeFootprint({ type: 'ensaio' }, 50)).toEqual({ across: null, along: null })
    } finally {
      delete SENSOR_CAPS.ensaio
    }
  })
})
