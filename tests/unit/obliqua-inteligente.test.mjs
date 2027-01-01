// Obliqua inteligente (Smart Oblique): o plano que conta tempo e alcance, a area que o
// template.kml leva ao Pilot 2, e o que a impede de sair.
import { describe, expect, it } from 'vitest'
import * as turf from '@turf/turf'
import { AIRCRAFT, PAYLOADS } from '../../src/data/drones.js'
import { buildAreaExport } from '../../src/mission/areaExport.js'
import { areaExportInput } from '../../src/mission/areaPipeline/exportInput.js'
import { DEFAULT_PARAMS } from '../../src/mission/defaults.js'
import { missionWpml } from '../../src/mission/missionWpml.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { preflightArea } from '../../src/mission/preflight.js'
import {
  cellAreas,
  obliqueReachM,
  smartObliqueInput,
  withSmartOblique,
} from '../../src/mission/smartOblique.js'
import {
  blockExportParams,
  buildMappingTemplateKML,
  buildWaylinesWPML,
} from '../../src/utils/exporters.js'
import { validateWpml } from '../lib/wpml-conformidade.mjs'

const M = 111320
const at = (x, y) => [-8 + x / (M * Math.cos((39 * Math.PI) / 180)), 39 + y / M]
const rect = (w, h) => [at(0, 0), at(w, 0), at(w, h), at(0, h)]
const RING = rect(500, 300)

const plan = (o = {}) =>
  planMissionFromProject(
    {
      drone: { aircraftId: o.aircraft ?? 'M400', payloadId: o.payload ?? 'P1' },
      ring: o.ring ?? RING,
      holes: o.holes ?? [],
      params: {
        ...DEFAULT_PARAMS,
        altitude: 120,
        speed: 15,
        frontOverlap: 70,
        smartOblique: true,
        ...o.params,
      },
      split: o.split ?? { mode: 'none' },
      battery: { usefulMin: o.usefulMin ?? 40 },
    },
    { vlosM: o.vlosM ?? 1000 },
  )

const files = (r, o = {}) => {
  const aircraft = AIRCRAFT[r.drone.aircraftId]
  const payload = PAYLOADS[r.drone.payloadId]
  const active = r.activeCells
    ? { cells: r.activeCells, ids: r.blocks?.map((b) => b.id) ?? null }
    : null
  const wpml = missionWpml(aircraft, payload, {}, { wpmlVersion: o.version ?? '1.0.6' })
  const out = buildAreaExport(
    areaExportInput({
      missionName: 'obl',
      plan: r.planOk,
      terrainResult: null,
      blocks: r.blocks,
      layout: null,
      options: r.options.export,
      wpml,
      intervalS: null,
      safety: null,
      areas: { ring: r.ring, byBlock: cellAreas(active) },
    }),
  )
  return (out.blocks?.map((b) => blockExportParams(out.params, b)) ?? [out.params]).map((p) => ({
    params: p,
    template: buildMappingTemplateKML(p),
    waylines: buildWaylinesWPML(p),
  }))
}
const tag = (xml, t) => xml.match(new RegExp(`<wpml:${t}>([^<]*)<`))?.[1]
const coords = (xml) =>
  xml
    .match(/<coordinates>([\s\S]*?)<\/coordinates>/)[1]
    .trim()
    .split(/\s+/)
    .map((c) => c.split(',').slice(0, 2).map(Number))

describe('oblíqua inteligente: o plano', () => {
  it('a 45° as linhas saem da área a altura do voo; mais perto do prumo, menos', () => {
    expect(obliqueReachM(120, -45)).toBeCloseTo(120, 6)
    expect(obliqueReachM(120, -60)).toBeCloseTo(69.28, 2)
    expect(obliqueReachM(0, -45)).toBe(0)
  })

  it('a rota sai da área para todos os lados, e não mais do que o prolongamento', () => {
    const r = plan()
    expect(r.planError).toBeNull()
    const [x0, y0, x1, y1] = turf.bbox(turf.multiPoint(r.planOk.waypoints))
    const m = (a, b) => turf.distance(a, b, { units: 'meters' })
    const [west, east] = [m([x0, 39], [-8, 39]), m([x1, 39], [at(500, 0)[0], 39])]
    for (const d of [west, east]) expect(Math.abs(d - 120)).toBeLessThan(2)
    const s = r.spacingM
    for (const d of [(39 - y0) * M, (y1 - at(0, 300)[1]) * M]) {
      expect(d).toBeGreaterThan(120 - s)
      expect(d).toBeLessThan(122)
    }
  })

  it('a velocidade deixa disparar as cinco direcções em cada passo', () => {
    const r = plan()
    const stepM = r.footprint.along * 0.3
    expect(r.speed).toBeLessThanOrEqual(stepM / (5 * 0.7) + 0.05)
    expect(r.speed).toBeGreaterThan(5)
    // sem ela, a mesma câmara acompanha os 15 m/s
    expect(plan({ params: { smartOblique: false } }).speed).toBeCloseTo(15, 1)
  })

  it('conta uma fotografia de cada direcção em cada passo', () => {
    const on = plan()
    const meters = on.planOk.stats.pathLengthM
    const perStep = on.planOk.stats.photoCount / (meters / on.pace.stepM)
    expect(perStep).toBeGreaterThan(4)
    expect(perStep).toBeLessThan(5.5)
  })

  it('é mais curta do que a dupla grelha com a passagem a prumo sobre a mesma extensão', () => {
    const on = plan().planOk.stats.pathLengthM
    const grown = turf
      .buffer(turf.polygon([[...RING, RING[0]]]), 120, { units: 'meters' })
      .geometry.coordinates[0].slice(0, -1)
    const cross = plan({
      ring: grown,
      params: { smartOblique: false, crosshatch: true, includeNadir: true, gimbalPitch: -45 },
    }).planOk.stats.pathLengthM
    expect(on).toBeLessThan(cross / 2)
  })

  it('num sensor que não a tem fica desligada, e desligada não mexe nos parâmetros', () => {
    for (const [aircraft, payload] of [
      ['M3E', 'M3E_WIDE'],
      ['M4T', 'M4T_THERMAL'],
      ['M400', 'L3'],
    ]) {
      const r = plan({ aircraft, payload })
      expect(r.params.smartOblique, payload).toBe(false)
      expect(r.options.export.smartOblique, payload).toBeUndefined()
    }
    const same = { smartOblique: false, gimbalPitch: -60 }
    expect(withSmartOblique(same, { smartOblique: { views: 5 } })).toBe(same)
  })

  it('o que o Pilot 2 decide sozinho volta à omissão', () => {
    const { params } = plan({
      params: {
        crosshatch: true,
        gimbalPitch: -60,
        bufferPct: 20,
        overshoot: 50,
        triggerMode: 'waypoint',
        waypointStops: 'all',
        spacingMode: 'manual',
        headingMode: 'fixed',
      },
    })
    expect(params).toMatchObject({
      crosshatch: false,
      gimbalPitch: -90,
      bufferPct: 0,
      overshoot: 0,
      triggerMode: 'distance',
      waypointStops: 'corners',
      spacingMode: 'auto',
      headingMode: 'route',
    })
  })
})

describe('oblíqua inteligente: os ficheiros', () => {
  it.each([
    ['M300RTK', 'P1', '1.0.2'],
    ['M400', 'P1', '1.0.6'],
    ['M4T', 'M4T_WIDE', '1.0.2'],
  ])('%s com %s: os dois ficheiros cumprem a especificação', (aircraft, payload, version) => {
    const [f] = files(plan({ aircraft, payload }), { version })
    expect(validateWpml(f).errors).toEqual([])
    expect(tag(f.template, 'templateType')).toBe('mapping2d')
    expect(tag(f.template, 'smartObliqueEnable')).toBe('1')
    expect(tag(f.template, 'smartObliqueGimbalPitch')).toBe('-45')
    expect(tag(f.template, 'globalShootHeight')).toBe('120')
    expect(tag(f.template, 'orthoCameraOverlapH')).toBe('70')
    expect(tag(f.template, 'orthoCameraOverlapW')).toBe('70')
    expect(tag(f.template, 'direction')).toBe('90')
  })

  it('leva a área desenhada, fechada, e não a prolongada', () => {
    const [f] = files(plan())
    const got = coords(f.template)
    expect(got).toHaveLength(5)
    expect(got[4]).toEqual(got[0])
    got.slice(0, 4).forEach((p, i) => {
      expect(p[0]).toBeCloseTo(RING[i][0], 6)
      expect(p[1]).toBeCloseTo(RING[i][1], 6)
    })
    expect(f.params.name).toBe('obl_area-oblique')
  })

  it('em «Bateria» e em «Quadrícula», cada ficheiro leva a sua célula e juntas dão a área', () => {
    for (const split of [{ mode: 'battery' }, { mode: 'tiles', tileSize: 400 }]) {
      const r = plan({ ring: rect(1100, 900), split, usefulMin: 20 })
      expect(r.blocks.length, split.mode).toBeGreaterThan(1)
      const out = files(r)
      expect(out).toHaveLength(r.blocks.length)
      let sum = 0
      for (const f of out) {
        expect(validateWpml(f).errors).toEqual([])
        sum += turf.area(turf.polygon([coords(f.template)]))
      }
      expect(Math.abs(sum / turf.area(turf.polygon([[...r.ring, r.ring[0]]])) - 1)).toBeLessThan(
        0.005,
      )
    }
  })

  it('a divisão por bateria conta com o prolongamento de cada bloco', () => {
    const r = plan({ ring: rect(1100, 900), split: { mode: 'battery' }, usefulMin: 20 })
    expect(r.worstRatio).toBeLessThanOrEqual(1)
  })

  it('sem área fechada recusa o ficheiro, em vez de sair uma grelha a prumo', () => {
    const r = plan({ ring: rect(1100, 900), split: { mode: 'lines' }, usefulMin: 20 })
    expect(r.blocks.length).toBeGreaterThan(1)
    expect(() => files(r)).toThrow('oblique-no-area')
  })
})

describe('oblíqua inteligente: o preflight', () => {
  const r = plan()
  const codes = (input, tf = false) =>
    preflightArea({
      plan: r.planOk,
      smartOblique: input,
      terrainFollow: { enabled: tf, tolerance: 3 },
      terrainCovers: true,
    })
      .filter((i) => i.code.startsWith('oblique-'))
      .map((i) => `${i.level}:${i.code}`)
  const input = (o = {}) =>
    smartObliqueInput(r.params, { blocks: null, active: null, holes: [], outside: [], ...o })

  it('sem nada a impedi-la fica só a nota das linhas', () => {
    expect(codes(input())).toEqual(['info:oblique-lines'])
    expect(codes(null)).toEqual([])
  })
  it('bloqueia a seguir o terreno, com zonas e sem área por voo', () => {
    expect(codes(input(), true)).toContain('block:oblique-terrain')
    expect(codes(input({ holes: [RING] }))).toContain('block:oblique-zones')
    expect(codes(input({ outside: [RING] }))).toContain('block:oblique-zones')
    expect(codes(input({ blocks: [{ id: 1 }] }))).toContain('block:oblique-split')
    expect(codes(input({ fixed: {} }))).toContain('block:oblique-split')
    const active = { cells: [RING], ids: [7] }
    expect(codes(input({ blocks: [{ id: 7 }], active }))).toEqual(['info:oblique-lines'])
  })
})
