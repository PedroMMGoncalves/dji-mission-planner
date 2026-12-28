/**
 * Quando a câmara não dispara tão depressa como o plano pede, é a aplicação que baixa a
 * velocidade: a escrita fica como está, a que se voa (KMZ, tempos, baterias, fotos) é a
 * que ela acompanha, e volta a subir quando a altura ou a sobreposição o deixam.
 */
import { describe, expect, test } from 'vitest'
import { AIRCRAFT, PAYLOADS } from '../../src/data/drones.js'
import { translate } from '../../src/i18n.jsx'
import { buildAreaExport } from '../../src/mission/areaExport.js'
import { areaExportInput } from '../../src/mission/areaPipeline/exportInput.js'
import { areaFlight } from '../../src/mission/areaPipeline/options.js'
import { matchFlightLog, planFlights, withFlownMission } from '../../src/mission/flownBlock.js'
import { flownLoss } from '../../src/mission/flownLoss.js'
import { missionWpml } from '../../src/mission/missionWpml.js'
import { pacedCircular, pacedCorridor, pacedOrbit } from '../../src/mission/modePace.js'
import { cameraSpeed, loweredText } from '../../src/mission/photoPace.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { normalizeProject } from '../../src/mission/project.js'
import { blockExportParams, buildWaylinesWPML } from '../../src/utils/exporters.js'
import { computeFootprint, photoInterval, resolveSensor } from '../../src/utils/geo.js'
import { em, rect } from '../lib/limiares.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

const P1 = resolveSensor(PAYLOADS.P1, {})
const wpml = missionWpml(AIRCRAFT.M400, PAYLOADS.P1, null, { wpmlVersion: '1.0.6' })
const RAPIDO = { altitude: 50, frontOverlap: 85, sideOverlap: 70, speed: 15 }
const projecto = (params, mais = {}) => ({
  version: 2,
  missionName: 'm',
  drone: { aircraftId: 'M400', payloadId: 'P1' },
  ring: rect(0, 0, 900, 700),
  params: { angle: 90, overshoot: 0, ...params },
  split: { mode: 'none' },
  battery: { aircraftId: 'M400', usefulMin: 12 },
  bases: [{ id: 'a', label: 'A', point: em(450, 350) }],
  ...mais,
})
const planear = (p) => planMissionFromProject(normalizeProject(p), { vlosM: 3000 })
const tag = (xml, t) =>
  [...xml.matchAll(new RegExp(`<wpml:${t}>([^<]*)</wpml:${t}>`, 'g'))].map((x) => x[1])
function ficheiros(m) {
  const out = buildAreaExport(
    areaExportInput({
      missionName: 'm',
      plan: m.planOk,
      terrainResult: m.terrainResult,
      blocks: m.blocks,
      layout: null,
      options: m.options.export,
      wpml,
      intervalS: null,
      safety: null,
    }),
  )
  const params = out.blocks ? out.blocks.map((b) => blockExportParams(out.params, b)) : [out.params]
  return params.map((p) => buildWaylinesWPML(p))
}
/** O mesmo como se planeava antes: sem o intervalo da câmara, a velocidade fica a escrita. */
function comoAntes(fn) {
  const minS = PAYLOADS.P1.minTriggerS
  delete PAYLOADS.P1.minTriggerS
  try {
    return fn()
  } finally {
    PAYLOADS.P1.minTriggerS = minS
  }
}

describe('a velocidade que a câmara acompanha', () => {
  test('nunca fica abaixo do intervalo mínimo, e é a maior à décima que o respeita', () => {
    for (const minS of [0.7, 1.25, 2])
      for (let askedM = 2.1; askedM < 30; askedM += 0.0937)
        for (const timed of [false, true]) {
          const v = cameraSpeed({ askedM, speed: 20, payload: { minTriggerS: minS }, timed })
          if (v === 20 || v === 1) continue
          const noFicheiro = timed ? Math.floor((askedM / v) * 10 + 1e-9) / 10 : askedM / v
          expect(noFicheiro).toBeGreaterThanOrEqual(minS - 1e-9)
          const acima = askedM / (v + 0.1)
          expect(timed ? Math.floor(acima * 10 + 1e-9) / 10 : acima).toBeLessThan(minS)
        }
  })

  test('fica a escrita quando chega, quando se pára em cada foto e sem intervalo conhecido', () => {
    const p = { askedM: 5, speed: 15, payload: PAYLOADS.P1 }
    expect(cameraSpeed(p)).toBe(7.1)
    expect(cameraSpeed({ ...p, speed: 6.35 })).toBe(6.35)
    expect(cameraSpeed({ ...p, stops: true })).toBe(15)
    expect(cameraSpeed({ ...p, payload: PAYLOADS.CUSTOM })).toBe(15)
    expect(cameraSpeed({ ...p, askedM: null })).toBe(15)
  })
})

describe('P1 a 50 m, 85/70 e 15 m/s pedidos', () => {
  const m = planear(projecto(RAPIDO))

  test('voa mais devagar, com a sobreposição e as fotos pedidas', () => {
    expect(m.speed).toBe(7.2)
    expect(m.params.speed).toBe(15)
    expect(m.pace.limited).toBe(false)
    expect(m.pace.warn).toBeNull()
    expect(m.pace.lowered).toEqual({ speed: 7.2, asked: 15, minS: 0.7 })
    expect(m.pace.overlapPct).toBeGreaterThan(84.5)
  })

  test('todas as velocidades do KMZ são a que se voa', () => {
    const [xml] = ficheiros(m)
    expect(new Set(tag(xml, 'autoFlightSpeed'))).toEqual(new Set(['7.2']))
    expect(new Set(tag(xml, 'waypointSpeed'))).toEqual(new Set(['7.2']))
    expect(new Set(tag(xml, 'globalTransitionalSpeed'))).toEqual(new Set(['7.2']))
    const passo = Number(tag(xml, 'actionTriggerParam').find((v) => Number(v) > 0))
    expect(passo / 7.2).toBeGreaterThanOrEqual(0.7)
  })

  test('o tempo e os voos por bateria contam com ela', () => {
    const p = projecto(RAPIDO, { split: { mode: 'lines' } })
    const agora = planear(p)
    const antes = comoAntes(() => planear(p))
    expect(antes.speed).toBe(15)
    expect(agora.planOk.stats.flightTimeS).toBeGreaterThan(1.5 * antes.planOk.stats.flightTimeS)
    expect(agora.blocks.length).toBeGreaterThan(antes.blocks.length)
    expect(agora.worstRatio).toBeLessThanOrEqual(1)
  })

  test('mais alto, volta a subir até à escrita', () => {
    const a = (altitude) => planear(projecto({ ...RAPIDO, altitude })).speed
    expect(a(70)).toBeGreaterThan(7.2)
    expect(a(70)).toBeLessThan(15)
    expect(a(120)).toBe(15)
    expect(planear(projecto({ ...RAPIDO, altitude: 120 })).pace.lowered).toBeNull()
  })

  test('foto por ponto sem parar também; a parar em todos, a escrita', () => {
    const wp = { ...RAPIDO, triggerMode: 'waypoint' }
    expect(planear(projecto({ ...wp, waypointStops: 'none' })).speed).toBe(7.3)
    expect(planear(projecto({ ...wp, waypointStops: 'all' })).speed).toBe(15)
  })

  test('por tempo, o ficheiro leva 0,7 s e a sobreposição fica perto da pedida', () => {
    const t = planear(projecto({ ...RAPIDO, triggerMode: 'time' }))
    expect(t.speed).toBe(7.3)
    expect(t.pace.warn).toBeNull()
    expect(t.pace.overlapPct).toBeGreaterThan(84.5)
    expect(tag(ficheiros(t)[0], 'actionTriggerParam')).toContain('0.7')
  })

  test('segundos escritos abaixo do mínimo: mantém os metros entre fotos que davam', () => {
    // 0,4 s a 15 m/s são 6 m; a 0,7 s, voa-se a 8,5
    const o = { alongM: 34, sensorType: 'camera', speed: 15, payload: PAYLOADS.P1, minSpeed: 1 }
    const f = areaFlight(
      { frontOverlap: 80, triggerMode: 'time', intervalMode: 'manual', manualIntervalS: 0.4 },
      o,
    )
    expect(f.speed).toBe(8.5)
    expect(f.trigger).toMatchObject({ manual: true, seconds: 0.7 })
    expect(f.trigger.intervalM).toBeCloseTo(6, 9)
    expect(f.pace.limited).toBe(false)
  })
})

describe('quando nem a velocidade mínima chega', () => {
  const baixo = { ...RAPIDO, altitude: 10, frontOverlap: 95 }
  const m = planear(projecto(baixo, { ring: rect(0, 0, 100, 80) }))

  test('voa à mínima e mostra o que a câmara dá, com o aviso', () => {
    expect(m.speed).toBe(1)
    expect(m.pace).toMatchObject({ limited: true, lowered: null })
    expect(m.pace.stepM).toBeCloseTo(0.7, 9)
    expect(m.pace.warn).toMatchObject({ atMin: true, speed: 1 })
    const items = preflightArea({ plan: m.planOk, triggerWarn: m.pace.warn })
    const w = items.find((i) => i.code === 'shutter-min')
    expect(w.level).toBe('warn')
    for (const lang of ['pt', 'en']) {
      const texto = translate(lang, 'preflight.shutter-min', w.params)
      expect(texto).toContain('1.0 m/s')
      expect(texto).toContain(`${Math.round(m.pace.overlapPct)} %`)
      expect(texto).not.toMatch(/\{/)
    }
  })
})

describe('os outros modos', () => {
  const alt = 30
  const alongM = computeFootprint(P1, alt).along
  const o = { payload: PAYLOADS.P1, minSpeed: 1 }

  test('corredor: por distância e por ponto; a parar em todos, a escrita', () => {
    const intervalM = photoInterval(alongM, 80)
    const c = { ...o, intervalM, alongM, speed: 12, sensorType: 'camera' }
    const d = pacedCorridor(c)
    expect(d.speed).toBeLessThan(12)
    expect(d.pace.lowered.asked).toBe(12)
    expect(Math.floor(intervalM * 10) / 10 / d.speed).toBeGreaterThanOrEqual(0.7)
    expect(pacedCorridor({ ...c, byPoint: true }).speed).toBeGreaterThanOrEqual(d.speed)
    expect(pacedCorridor({ ...c, byPoint: true, stops: true }).speed).toBe(12)
    expect(pacedCorridor({ ...c, sensorType: 'lidar' })).toEqual({ speed: 12, pace: null })
  })

  test('circular: o tempo é o da velocidade a que se voa, com as fotos todas', () => {
    const opts = { sensor: P1, radiusM: 30, overlapPct: 40, altitude: 30, frontOverlapPct: 90 }
    const pedido = { ...opts, speed: 15 }
    const r = pacedCircular(rect(0, 0, 200, 150), pedido, o)
    expect(r.speed).toBeLessThan(15)
    const { chordM, photoCount, circleCount, pointsPerCircle } = r.plan.stats
    expect(chordM / r.speed).toBeGreaterThanOrEqual(0.7)
    expect(photoCount).toBe(circleCount * pointsPerCircle)
    const outro = pacedCircular(rect(0, 0, 200, 150), { ...opts, speed: r.speed }, o)
    expect(outro.pace.lowered).toBeNull()
    expect(outro.plan.stats).toEqual(r.plan.stats)
  })

  test('órbita: baixa em foto; em vídeo e a parar em cada ponto, não', () => {
    const opts = {
      sensor: P1,
      radiusM: 15,
      levels: { count: 1, startM: 20, stepM: 10 },
      horizontalOverlapPct: 90,
      speed: 10,
      capture: 'photo',
    }
    const r = pacedOrbit(em(0, 0), opts, o)
    expect(r.speed).toBeLessThan(10)
    expect(r.plan.stats.chordM / r.speed).toBeGreaterThanOrEqual(0.7)
    const video = pacedOrbit(em(0, 0), { ...opts, capture: 'video' }, o)
    expect(video).toMatchObject({ speed: 10, pace: null })
    const multi = pacedOrbit(em(0, 0), { ...opts, capture: 'multi', shots: [-30, -60] }, o)
    expect(multi).toMatchObject({ speed: 10, pace: null })
  })
})

describe('o que se diz', () => {
  const { lowered } = planear(projecto(RAPIDO)).pace

  test('o painel diz a velocidade que se voa, a pedida e porquê', () => {
    expect(translate('pt', 'cp.flight.speedLowered', loweredText(lowered))).toBe(
      'Voa a 7.2 m/s (pedidos 15): a câmara precisa de 0.7 s entre fotos.',
    )
  })

  test('no preflight é uma nota, e em cada modo a sua', () => {
    const plan = { waypoints: [em(0, 0), em(90, 0)], stats: { flightTimeS: 60 } }
    const ctx = { batteryMin: 35, reservePct: 0, vlosM: 500 }
    for (const [modo, chaves] of Object.entries({
      area: ['plan', 'speedLowered'],
      corridor: ['corridorPlan', 'corridorSpeedLowered'],
      circular: ['circularPlan', 'circularSpeedLowered'],
      orbit: ['orbitPlan', 'orbitSpeedLowered'],
    })) {
      const s = { ...ctx, zones: {}, [chaves[0]]: plan }
      const item = preflightFor(modo, { ...s, [chaves[1]]: lowered }).find(
        (i) => i.code === 'speed-lowered',
      )
      expect(item?.level, modo).toBe('info')
      for (const lang of ['pt', 'en']) {
        const texto = translate(lang, 'preflight.speed-lowered', item.params)
        expect(texto).toContain('7.2 m/s')
        expect(texto).not.toMatch(/\{/)
      }
      expect(preflightFor(modo, s).map((i) => i.code)).not.toContain('speed-lowered')
    }
  })
})

describe('projectos com voos feitos', () => {
  const p = projecto(RAPIDO, { split: { mode: 'lines' } })
  const voosDe = (m) =>
    planFlights(
      withFlownMission(m.blocks, {
        altitudeM: m.params.altitude,
        spacingM: m.spacingM,
        payloadId: 'P1',
        sensor: m.sensor,
        payload: m.payload,
        tuning: m.tuning,
      }),
    )
  const feito = (f) => ({ n: f.label, fim: '10:00', bloco: f.bloco })

  test('a divisão pela bateria muda: os registos ficam, por casar, e nunca passam a outro voo', () => {
    const antes = voosDe(comoAntes(() => planear(p)))
    const rows = antes.map(feito)
    const r = matchFlightLog(rows, voosDe(planear(p)))
    expect(r.done.size + r.unmatched.length).toBe(rows.length)
    expect(r.unmatched.length).toBeGreaterThan(0)
    expect(r.labelOnly).toEqual([])
  })

  test('com quadrados de lado fixo as marcas mantêm-se: a velocidade não muda o bloco', () => {
    const q = { ...p, split: { mode: 'tiles', tileSize: 300 } }
    const rows = voosDe(comoAntes(() => planear(q))).map(feito)
    const r = matchFlightLog(rows, voosDe(planear(q)))
    expect(r.unmatched).toEqual([])
    expect(r.done.size).toBe(rows.length)
  })

  test('mudar a sobreposição frontal muda a velocidade, e a pergunta conta os voos que se perdem', () => {
    const project = normalizeProject(p)
    const plan = voosDe(planear(p))
    const { total, lost } = flownLoss(
      { rows: plan.map(feito), plan, project, optsFor: () => ({ vlosM: 3000 }) },
      { params: { frontOverlap: 70 } },
    )
    expect(total).toBe(plan.length)
    expect(lost).toBeGreaterThan(0)
  })
})

test('no painel a escrita não muda, e tudo o resto lê a que se voa', async () => {
  const s = await abrirSessao()
  try {
    await s.abrir({ app: 'dji-mission-planner', ...projecto(RAPIDO) })
    const { rawParams, askedSpeed, speed, triggerWarn, pace } = s.areaParams
    expect({ escrita: rawParams.speed, askedSpeed, speed }).toEqual({
      escrita: 15,
      askedSpeed: 15,
      speed: 7.2,
    })
    expect(triggerWarn).toBeNull()
    expect(pace.lowered.speed).toBe(7.2)
    expect(s.area.planOk.stats.flightTimeS).toBeCloseTo(
      planear(projecto(RAPIDO)).planOk.stats.flightTimeS,
      3,
    )
    await s.act(() => s.areaParams.setParam('altitude', 120))
    expect(s.areaParams.speed).toBe(15)
  } finally {
    await s.fechar()
  }
})
