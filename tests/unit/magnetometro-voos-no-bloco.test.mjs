/**
 * Cada voo de um levantamento magnético fica no seu bloco: nenhum repete
 * linhas de outra faixa para ligar as faixas, nenhum voa uma linha de
 * referência, e o preflight avisa quando os voos ficam em grupos sem nada em
 * comum.
 */
import { readFileSync } from 'node:fs'
import Ajv2020 from 'ajv/dist/2020.js'
import { describe, expect, test } from 'vitest'
import { DEFAULT_PARAMS } from '../../src/mission/defaults.js'
import { flightGroups, lineTable } from '../../src/mission/magnetometer.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { normalizeProject } from '../../src/mission/project.js'

const kx = 111320 * Math.cos((38 * Math.PI) / 180)
const ky = 110574
const P = ([x, y]) => [-8 + x / kx, 38 + y / ky]
const xy = (p) => [(p[0] + 8) * kx, (p[1] - 38) * ky]
const rect = (w, h, x = 0, y = 0) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
]
const project = (pts, { params = {}, mode = 'blocks', holes = [], battery = 25 } = {}) => ({
  version: 2,
  drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
  ring: pts.map(P),
  holes: holes.map((h) => h.map(P)),
  params: { altitude: 50, manualSpacing: 50, speed: 10, angle: 90, ...params },
  battery: { batteryId: 'TB65', usefulMin: battery },
  split: { mode },
})
const plan = (pts, { vlosM = 500, ...o } = {}) =>
  planMissionFromProject(normalizeProject(project(pts, o)), { vlosM })
const groups = (m) =>
  flightGroups(lineTable(m.planOk, { blocks: m.blocks, overshootM: m.params.overshoot }))

/** Os casos mínimos: faixas que nenhuma linha do levantamento atravessa. */
const narrow = (o = {}) => plan(rect(1200, 25), { ...o, params: { angle: 85, ...o.params } })
const withHole = (o = {}) =>
  plan(rect(700, 600), {
    ...o,
    params: { angle: 45, ...o.params },
    holes: [rect(150, 150, 280, 230)],
  })

/** Quanto o voo sai, ao longo das linhas, das linhas da sua faixa (m). */
function outOfStrip(m, b, angle) {
  const th = (angle * Math.PI) / 180
  const u = (p) => xy(p)[0] * Math.sin(th) + xy(p)[1] * Math.cos(th)
  const own = m.planOk.strips[b.strip - 1].lines.flatMap((i) => m.planOk.lines[i].map(u))
  const [lo, hi] = [Math.min(...own), Math.max(...own)]
  return Math.max(0, ...b.waypoints.map(u).map((x) => Math.max(lo - x, x - hi)))
}

describe('nenhum voo sai da sua faixa', () => {
  for (const [name, mission, angle] of [
    ['área estreita de 1200 × 25 m, linhas a 85°', narrow, 85],
    ['700 × 600 m com um buraco, linhas a 45°', withHole, 45],
  ])
    test(name, () => {
      const m = mission()
      const { strips, lines } = m.planOk
      expect(strips.length).toBeGreaterThan(1)
      const own = strips.map((s) => new Set(s.lines.map((i) => lines[i])))
      for (const b of m.blocks) {
        const survey = b.lines.slice(0, b.controlFrom ?? b.lines.length)
        expect(survey.every((s) => own[b.strip - 1].has(s))).toBe(true)
        expect(outOfStrip(m, b, angle)).toBeLessThan(1)
      }
      // e nenhuma linha fica por voar
      const flown = new Set(m.blocks.flatMap((b) => b.lines))
      for (const s of own) for (const l of s) expect(flown.has(l)).toBe(true)
    })
})

describe('preflight: voos sem nada em comum', () => {
  const codes = (m) =>
    preflightArea({
      plan: m.planOk,
      blocks: m.blocks,
      speed: 10,
      batteryMin: 25,
      terrainFollow: { enabled: true },
      magnetometer: {
        altitudeM: 50,
        spacingM: 50,
        overshootM: m.params.overshoot,
        flights: m.blocks.length,
        flightGroups: groups(m).length,
      },
    })
      .filter((i) => i.code === 'mag-flights-unlinked')
      .map((i) => [i.level, i.params])

  test('as faixas por ligar dão um aviso, com o número de grupos', () => {
    const m = narrow()
    expect(groups(m).length).toBeGreaterThan(1)
    expect(codes(m)).toEqual([['warn', { n: m.blocks.length, groups: groups(m).length }]])
  })
  test('faixas ligadas pelo controlo do limite não avisam', () => {
    const m = plan(rect(2500, 2000), { vlosM: 1000 })
    expect(m.planOk.strips.length).toBeGreaterThan(1)
    expect(groups(m)).toHaveLength(1)
    expect(codes(m)).toEqual([])
  })
})

describe('a linha de referência deixou de existir', () => {
  const old = { magReferenceLine: true }
  test('um projecto antigo com ela ligada abre, e o valor é ignorado', () => {
    const p = project(rect(1000, 600), { params: old, mode: 'lines' })
    const n = normalizeProject(p)
    expect(n.params).toMatchObject({ altitude: 50, manualSpacing: 50, angle: 90 })
    expect(n.params).not.toHaveProperty('magReferenceLine')
    expect(DEFAULT_PARAMS).not.toHaveProperty('magReferenceLine')
    // o ficheiro antigo continua conforme com o esquema publicado
    const schema = JSON.parse(
      readFileSync(new URL('../../public/schema/project-v2.schema.json', import.meta.url), 'utf8'),
    )
    const params = { $schema: schema.$schema, $defs: schema.$defs, ...schema.properties.params }
    expect(new Ajv2020({ strict: false }).compile(params)(p.params)).toBe(true)
  })
  test('em «Linhas» os voos são os mesmos com e sem ela', () => {
    for (const magControlEvery of [5, 0]) {
      const run = (extra) =>
        planMissionFromProject(
          project(rect(1000, 600), {
            params: { magControlEvery, magOverlapLines: 0, ...extra },
            mode: 'lines',
          }),
          { vlosM: 1000 },
        )
      const m = run(old)
      expect(m.blocks.length).toBeGreaterThan(1)
      expect(m.blocks).toEqual(run({}).blocks)
      // sem sobreposição, nenhuma linha do plano se voa em dois voos
      const flown = m.blocks.flatMap((b) => b.lines)
      expect(new Set(flown).size).toBe(flown.length)
    }
  })
})
