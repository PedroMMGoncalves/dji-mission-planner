/**
 * As calibracoes do IMU da L3 nos mapas: as marcas sao as accoes `aircraftCalibration` que os KMZ
 * levam, voo a voo, no mesmo ponto. O sentido em que a aeronave parte nao esta no ficheiro de
 * referencia de forma que se saiba ler, e nenhuma marca o diz.
 */
import { describe, expect, test } from 'vitest'
import { AIRCRAFT, PAYLOADS, lidarAcquisition } from '../../src/data/drones.js'
import { buildAreaExport } from '../../src/mission/areaExport.js'
import { areaExportInput } from '../../src/mission/areaPipeline/exportInput.js'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { imuDesc, imuName, marksWithHeights, pointCloudMarks } from '../../src/mission/imuMarks.js'
import { missionWpml } from '../../src/mission/missionWpml.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { blockExportParams, buildWaylinesWPML } from '../../src/utils/exporters.js'
import { rect } from '../lib/limiares.mjs'

const RELEVO = { elevationAt: (lon) => 100 + 8 * Math.sin(lon * 900), resolutionM: 10 }

/** As marcas de uma missao, e as calibracoes lidas dos WPML dela. */
function missao({ w = 700, split = {}, imu = true, terreno = false, params = {}, bases = [] }) {
  const m = planMissionFromProject(
    {
      drone: { aircraftId: 'M400', payloadId: 'L3' },
      payloadTuning: { L3: { imuCalibration: imu } },
      battery: { usefulMin: 14 },
      ring: rect(0, 0, w, 400),
      bases,
      params: { ...DEFAULT_PARAMS, altitude: 60, speed: 5, sideOverlap: 30, angle: 90, ...params },
      split: { ...DEFAULT_SPLIT, mode: 'none', ...split },
      terrainFollow: { enabled: terreno, tolerance: 5 },
    },
    terreno ? { terrain: RELEVO } : {},
  )
  const out = buildAreaExport(
    areaExportInput({
      ...{ missionName: 'm', plan: m.planOk, terrainResult: m.terrainResult, blocks: m.blocks },
      ...{ layout: null, options: m.options.export, intervalS: null, safety: null },
      wpml: missionWpml(AIRCRAFT.M400, PAYLOADS.L3, null, {
        wpmlVersion: '1.0.6',
        acquisition: lidarAcquisition(PAYLOADS.L3, { imuCalibration: imu }),
      }),
    }),
  )
  const byBlock = m.blocks ? m.layoutOf(m.blocks)?.byBlock : null
  const marks = pointCloudMarks({
    ...{ plan: m.planOk, blocks: m.blocks, terrainResult: m.terrainResult, byBlock },
    pointCloud: m.sensor.pointCloud,
  })
  const ficheiro = (out.blocks ?? [null]).flatMap((b) => {
    const p = b ? blockExportParams(out.params, b) : out.params
    return [
      ...buildWaylinesWPML(p).matchAll(/<wpml:actionGroup>([\s\S]*?)<\/wpml:actionGroup>/g),
    ].flatMap(([, g]) => {
      const de = (t) => new RegExp(`<wpml:${t}>([^<]*)<`).exec(g)?.[1]
      if (!g.includes('>aircraftCalibration<')) return []
      return [
        {
          center: p.waypoints[Number(de('actionGroupStartIndex'))].slice(0, 2),
          times: Number(de('calibrationTimes')),
          radiusM: Number(de('calibrationDistance')),
        },
      ]
    })
  })
  return { m, marks, ficheiro }
}
const soFicheiro = (marks) =>
  marks.map(({ center, times, radiusM }) => ({ center, times, radiusM }))

describe('as calibracoes do IMU da L3 no mapa', () => {
  const base = [{ id: 'a', label: 'A', point: rect(0, 0, 10, 10)[0], radiusM: null }]
  for (const [nome, o] of [
    ['uma rota so', {}],
    ['por linhas', { split: { mode: 'lines' } }],
    ['por linhas, com base', { split: { mode: 'lines' }, bases: base }],
    ['blocos', { split: { mode: 'blocks' } }],
    ['por bateria', { split: { mode: 'battery' }, w: 1200, bases: base }],
    ['quadricula', { split: { mode: 'tiles', tileSize: 300 } }],
    ['dupla grelha', { params: { crosshatch: true } }],
    ['a seguir o terreno', { split: { mode: 'lines' }, terreno: true, bases: base }],
    ['linhas longas', { w: 3000 }],
  ])
    test(`${nome}: uma marca por calibracao do ficheiro, no mesmo ponto`, () => {
      const { m, marks, ficheiro } = missao(o)
      const voos = m.blocks?.length ?? 1
      expect(soFicheiro(marks)).toEqual(ficheiro)
      expect(marks.filter((x) => x.when === 'start')).toHaveLength(voos)
      expect(marks.filter((x) => x.when === 'end')).toHaveLength(voos)
      expect(new Set(marks.map((x) => x.key)).size).toBe(marks.length)
      if (nome === 'linhas longas')
        expect(marks.filter((x) => x.when === 'mid').length).toBeGreaterThan(0)
      if (o.bases) expect(marks.every((x) => /^A-\d+$/.test(x.flight))).toBe(true)
    })

  test('desligada, ou com outro sensor, nao ha marcas', () => {
    expect(missao({ imu: false }).marks).toEqual([])
    const { m } = missao({})
    expect(pointCloudMarks({ plan: m.planOk, pointCloud: null })).toEqual([])
    expect(pointCloudMarks({ plan: { error: 'x' }, pointCloud: m.sensor.pointCloud })).toEqual([])
  })

  test('o nome, a legenda e a altura na vista 3D', () => {
    const t = (k, v) => (v ? `${k}(${Object.values(v).join('/')})` : k)
    const { marks } = missao({ w: 3000 })
    expect(imuName(t, marks[0])).toBe('IMU · map.imuStart')
    expect(imuName(t, { when: 'end', flight: 'A-1' })).toBe('IMU · A-1 · map.imuEnd')
    expect(imuName(t, { when: 'mid', flight: 'A-1' })).toBe('IMU · A-1 · map.imuMid')
    expect(imuDesc(t, marks)).toBe('legend.imuPoint(3/30) · legend.imuMid')
    expect(imuDesc(t, missao({}).marks)).toBe('legend.imuPoint(3/30)')
    expect(imuDesc(t, null)).toBe('')
    const [lon, lat] = marks[0].center
    expect(marksWithHeights([marks[0]], [[lon, lat, 61.5]])[0].heightM).toBe(61.5)
    expect(marksWithHeights([marks[0]], null)[0].heightM).toBe(null)
  })
})

test('o nome fica do lado de fora da linha', () => {
  const { marks } = missao({})
  const meio = marks.reduce((s, m) => s + m.center[0], 0) / marks.length
  for (const m of marks) expect(['w', 'e']).toContain(m.side)
  const [ini, fim] = marks
  if (ini.side !== fim.side) expect(ini.center[0] < meio).toBe(ini.side === 'w')
  expect(missao({ params: { angle: 0 } }).marks.every((m) => 'ns'.includes(m.side))).toBe(true)
})
