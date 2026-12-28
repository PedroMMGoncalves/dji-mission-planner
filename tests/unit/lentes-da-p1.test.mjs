/**
 * A P1 com cada uma das lentes que aceita: os números seguem a lente, o KMZ é
 * o mesmo salvo o que sai deles, e uma câmara própria declarada como P1 leva o
 * mesmo foco no arranque. E o que o painel oferece e diz desta câmara.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import SummaryCard from '../../src/components/panel/SummaryCard.jsx'
import {
  AIRCRAFT,
  DEFAULT_CUSTOM_SENSOR,
  MISSION_PRESETS,
  PAYLOADS,
  lensOf,
  payloadLensLabel,
  presetFits,
  withAcquisition,
} from '../../src/data/drones.js'
import { translate } from '../../src/i18n.jsx'
import { buildAreaExport } from '../../src/mission/areaExport.js'
import { areaExportInput } from '../../src/mission/areaPipeline/exportInput.js'
import { matchFlightLog, planFlights, withFlownMission } from '../../src/mission/flownBlock.js'
import { captureTemplate, readTemplate } from '../../src/mission/missionTemplates.js'
import { missionWpml } from '../../src/mission/missionWpml.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { normalizeProject } from '../../src/mission/project.js'
import { qualityStatsFor } from '../../src/mission/qualityStats.js'
import { buildTemplateKML, buildWaylinesWPML } from '../../src/utils/exporters.js'
import { em, rect } from '../lib/limiares.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

const pt = (k, v) => translate('pt', k, v)
const M400 = { aircraftId: 'M400', payloadId: 'P1' }
const projecto = (extra = {}) => ({
  version: 2,
  missionName: 'm',
  drone: M400,
  ring: rect(0, 0, 400, 300),
  params: { altitude: 80, frontOverlap: 80, sideOverlap: 70, speed: 8, angle: 90 },
  split: { mode: 'none' },
  battery: { batteryId: 'x', usefulMin: 40 },
  ...extra,
})
/** O plano e os dois ficheiros de um projecto sem divisão. */
function ficheiros(extra, payloadId = 'P1', custom = null) {
  const n = normalizeProject(projecto(extra))
  const m = planMissionFromProject(n, { vlosM: 3000 })
  const { params } = buildAreaExport(
    areaExportInput({
      missionName: 'm',
      plan: m.planOk,
      terrainResult: null,
      blocks: m.blocks,
      layout: null,
      options: m.options.export,
      wpml: missionWpml(AIRCRAFT.M400, PAYLOADS[payloadId], custom, { wpmlVersion: '1.0.6' }),
      intervalS: null,
      safety: null,
    }),
  )
  const p = { ...params, createTimeMs: 0 }
  return { m, template: buildTemplateKML(p), wpml: buildWaylinesWPML(p) }
}
const lente = (mm) => ({ payloadTuning: { P1: { lensMm: mm } } })
const bloco = (xml, nome) =>
  xml.match(new RegExp(`<wpml:${nome}>[\\s\\S]*?</wpml:${nome}>`))?.[0] ?? null

describe('a lente é uma propriedade da P1', () => {
  test('GSD, pegada, espaçamento e intervalo seguem a lente', () => {
    const [a, b, c] = [24, 35, 50].map((mm) => ficheiros(lente(mm)).m)
    for (const [m, mm] of [
      [a, 24],
      [c, 50],
    ]) {
      expect(m.sensor.focalLength).toBe(mm)
      expect(m.gsdCm).toBeCloseTo((b.gsdCm * 35) / mm, 6)
      expect(m.spacingM).toBeCloseTo((b.spacingM * 35) / mm, 6)
      expect(m.intervalM).toBeCloseTo((b.intervalM * 35) / mm, 6)
    }
    // os números da ficha da DJI: GSD = H/55, H/80 e H/114
    expect(80 / a.gsdCm).toBeCloseTo(55, 0)
    expect(80 / b.gsdCm).toBeCloseTo(80, 0)
    expect(80 / c.gsdCm).toBeCloseTo(114, 0)
  })

  test('um projecto de antes, ou com uma lente que não há, abre com a de 35 mm', () => {
    const antes = ficheiros({})
    expect(antes.m.sensor.focalLength).toBe(35)
    expect(lensOf(PAYLOADS.P1, null)).toBe(35)
    for (const mm of [28, 'x', null])
      expect(normalizeProject(projecto(lente(mm))).payloadTuning?.P1?.lensMm).toBeUndefined()
    expect(normalizeProject(projecto(lente('24'))).payloadTuning.P1.lensMm).toBe(24)
    expect(withAcquisition(PAYLOADS.P1, { lensMm: 35 })).toBe(PAYLOADS.P1)
    // as outras câmaras não têm lente a escolher
    expect(lensOf(PAYLOADS.M3E_WIDE, { lensMm: 24 })).toBeNull()
    expect(withAcquisition(PAYLOADS.M3E_WIDE, { lensMm: 24 })).toBe(PAYLOADS.M3E_WIDE)
  })

  test('o KMZ é o mesmo nas três: enums, payloadParam e foco no arranque; mudam as linhas e o intervalo', () => {
    const [a, b, c] = [24, 35, 50].map((mm) => ficheiros(lente(mm)))
    for (const f of [a, c])
      for (const nome of ['droneInfo', 'payloadInfo', 'startActionGroup', 'payloadParam']) {
        expect(bloco(b.template, nome) ?? bloco(b.wpml, nome), nome).not.toBeNull()
        expect(bloco(f.template, nome), nome).toBe(bloco(b.template, nome))
        expect(bloco(f.wpml, nome), nome).toBe(bloco(b.wpml, nome))
      }
    expect(a.wpml).not.toBe(b.wpml)
    // com as mesmas linhas e o mesmo intervalo, os ficheiros são iguais ao carácter
    const manual = {
      params: {
        ...projecto().params,
        spacingMode: 'manual',
        manualSpacing: 20,
        intervalMode: 'manual',
        manualIntervalM: 10,
      },
    }
    const [d, e] = [24, 50].map((mm) => ficheiros({ ...lente(mm), ...manual }))
    expect(d.wpml).toBe(e.wpml)
    expect(d.template).toBe(e.template)
  })

  test('o nome leva a lente, para o campo', () => {
    expect(payloadLensLabel(PAYLOADS.P1, 24, pt)).toBe('Zenmuse P1 24 mm')
    expect(payloadLensLabel(PAYLOADS.M3E_WIDE, null, pt)).toBe(PAYLOADS.M3E_WIDE.label)
  })

  test('um modelo de missão guarda a lente; o de antes aplica-se com a de 35 mm', () => {
    const agora = (tuning) => ({
      drone: M400,
      custom: DEFAULT_CUSTOM_SENSOR,
      payloadTuning: tuning,
      battery: { id: 'TB100', label: 'TB100' },
      usefulMin: 35,
      safety: null,
      mode: null,
      params: {},
      split: {},
      terrainFollow: {},
    })
    const guardado = captureTemplate('m', agora({ P1: { lensMm: 50 } }))
    expect(readTemplate(JSON.parse(JSON.stringify(guardado))).tuning).toEqual({ lensMm: 50 })
    expect(captureTemplate('m', agora({})).tuning).toBeNull()
  })

  test('voos feitos com uma lente não contam como feitos com outra', () => {
    const linhas = [[em(0, 0), em(100, 0)]]
    const b = { id: 1, ring: rect(0, 0, 100, 100), lines: linhas, waypoints: linhas[0] }
    const voos = (tuning) =>
      planFlights(
        withFlownMission([b], {
          altitudeM: 80,
          spacingM: 20,
          payloadId: 'P1',
          payload: PAYLOADS.P1,
          tuning,
        }),
      )
    const [v] = voos(null)
    expect(v.bloco.missao.sensor).toBe('P1')
    const rows = [{ n: v.label, fim: '10:00', bloco: v.bloco }]
    expect(matchFlightLog(rows, voos({ lensMm: 35 })).done.size).toBe(1)
    expect(matchFlightLog(rows, voos({ lensMm: 24 })).done.size).toBe(0)
  })

  test('na aplicação, a escolha muda o plano e grava-se no projecto', async () => {
    const s = await abrirSessao()
    await s.abrir(projecto())
    const antes = s.areaParams.gsd
    expect(s.hw.hardwareLabel).toContain('Zenmuse P1 35 mm')
    await s.act(() => s.painel.hw.setLens(24))
    expect(s.areaParams.gsd).toBeCloseTo((antes * 35) / 24, 6)
    expect(s.hw.payloadTuning.P1).toEqual({ lensMm: 24 })
    expect(s.hw.hardwareLabel).toContain('Zenmuse P1 24 mm')
    await s.fechar()
  })
})

describe('câmara própria declarada como um payload da DJI', () => {
  const propria = (extra = {}) => ({
    ...DEFAULT_CUSTOM_SENSOR,
    sensorWidth: 35.9,
    sensorHeight: 24,
    focalLength: 24,
    imageWidth: 8192,
    payloadEnumValue: 50,
    payloadSubEnumValue: 1,
    enumsConfirmed: true,
    ...extra,
  })
  test('como P1 no M400 leva o payloadParam e o foco no arranque da P1', () => {
    const custom = propria()
    const extra = { drone: { aircraftId: 'M400', payloadId: 'CUSTOM' }, custom }
    const f = ficheiros(extra, 'CUSTOM', custom)
    const p1 = ficheiros({})
    for (const nome of ['payloadParam', 'startActionGroup'])
      expect(bloco(f.template, nome) ?? bloco(f.wpml, nome), nome).toBe(
        bloco(p1.template, nome) ?? bloco(p1.wpml, nome),
      )
  })

  test('noutra declaração, por confirmar ou como LiDAR, não', () => {
    const w = (aircraft, c) => missionWpml(AIRCRAFT[aircraft], PAYLOADS.CUSTOM, c).payloadParam
    expect(w('M400', propria())).toEqual({ focusMode: 'firstPoint', dewarpingEnable: 0 })
    expect(w('CUSTOM', propria({ droneEnumValue: 103, droneSubEnumValue: 0 }))).toEqual({
      focusMode: 'firstPoint',
      dewarpingEnable: 0,
    })
    for (const [a, c] of [
      ['M300RTK', propria()],
      ['M400', propria({ payloadSubEnumValue: 0 })],
      ['M400', propria({ payloadEnumValue: 82, payloadSubEnumValue: 0 })],
      ['M400', propria({ enumsConfirmed: false })],
      ['M400', propria({ mode: 'lidar' })],
    ])
      expect(w(a, c)).toBeUndefined()
  })
})

describe('o que o painel oferece e diz', () => {
  test('«Multiespectral» não se oferece a uma câmara RGB', () => {
    const ids = (p) => MISSION_PRESETS.filter((x) => presetFits(x, 'camera', p)).map((x) => x.id)
    expect(ids(PAYLOADS.P1)).toEqual(['ortho-quality', 'ortho-fast', 'model-3d'])
    expect(ids(PAYLOADS.CUSTOM)).toContain('multispectral')
    expect(ids({ type: 'camera', bands: ['multispectral'] })).toContain('multispectral')
  })

  test('dupla grelha com nadir extra: o GSD das passagens oblíquas também', async () => {
    const s = await abrirSessao()
    const params = { ...projecto().params, crosshatch: true, includeNadir: true, gimbalPitch: -60 }
    await s.abrir(projecto({ params }))
    const { gsd, gsdOblique } = s.areaParams
    expect(gsdOblique).toBeCloseTo(gsd / Math.sin(Math.PI / 3), 6)
    expect(qualityStatsFor('area', { area: s.areaParams, sensor: s.hw.sensor }).gsdOblique).toBe(
      gsdOblique,
    )
    await s.act(() => s.areaParams.setParam('includeNadir', false))
    expect(s.areaParams.gsdOblique).toBeNull()
    await s.fechar()
  })

  test('sem divisão, o resumo diz os mesmos conjuntos que as Métricas', () => {
    const cartao = (props) =>
      renderToStaticMarkup(
        createElement(SummaryCard, {
          t: pt,
          sec: () => ({ open: true, onToggle: () => {} }),
          summary: { flights: 1, timeS: 600, areaHa: 12, photos: 800 },
          setsCheck: null,
          preflightBlockers: [],
          battery: { label: 'TB100' },
          exportFlights: [],
          totalS: 700,
          ...props,
        }),
      )
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
    expect(cartao({ ops: { needed: 1, sets: null } })).toMatch(/Conjuntos de baterias 1 necessário/)
    expect(cartao({ ops: { needed: 3, sets: 4 } })).toMatch(
      /Conjuntos de baterias 3 necessários · 4 na equipa/,
    )
    expect(cartao({ ops: null })).toMatch(/Conjuntos de baterias —/)
  })

  test('o total do dia diz que é o tempo que não conta as trocas', () => {
    expect(pt('day.totalNote', { v: 500 })).toMatch(/^O tempo não conta as trocas de bateria/)
  })
})
