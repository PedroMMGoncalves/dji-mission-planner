/**
 * As fotos que se mostram são as que a câmara consegue tirar: o intervalo
 * mínimo dela manda na sobreposição e na contagem (photoPace.js), quando a velocidade não
 * baixa sozinha (camara-baixa-a-velocidade.test.mjs), e a contagem
 * faz-se na rota e com o passo que o ficheiro leva — lidos aqui do WPML.
 */
import { describe, expect, test } from 'vitest'
import { AIRCRAFT, PAYLOADS } from '../../src/data/drones.js'
import { translate } from '../../src/i18n.jsx'
import { buildAreaExport } from '../../src/mission/areaExport.js'
import { areaExportInput } from '../../src/mission/areaPipeline/exportInput.js'
import { corridorExportParams } from '../../src/mission/exportParams.js'
import { corridorRouteWithTerrain, planCorridorTerrain } from '../../src/mission/corridorTerrain.js'
import { MIN_WAYPOINT_DIST_M } from '../../src/mission/limits/terrain.js'
import { missionWpml } from '../../src/mission/missionWpml.js'
import { photoPace, withPhotoPace } from '../../src/mission/photoPace.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { normalizeProject } from '../../src/mission/project.js'
import { aglAlongLines, motionBlur, uncertaintyIntervals } from '../../src/mission/uncertainty.js'
import { generateCorridorPlan } from '../../src/utils/corridor.js'
import { blockExportParams, buildWaylinesWPML } from '../../src/utils/exporters.js'
import { computeFootprint, computeGSD, legM, resolveSensor } from '../../src/utils/geo.js'
import { em, rect } from '../lib/limiares.mjs'

const P1 = resolveSensor(PAYLOADS.P1, {})
// uma encosta ondulada: a rota 3D é mais comprida do que a planta
const ENCOSTA = {
  elevationAt: (lon, lat) =>
    200 + 45 * Math.sin((lon + 9.14) * 1200) + 20 * Math.cos((lat - 38.7) * 900),
  resolutionM: 10,
  bbox: [-9.3, 38.6, -9, 38.8],
}
const wpml = missionWpml(AIRCRAFT.M400, PAYLOADS.P1, null, { wpmlVersion: '1.0.6' })

// o sensor da P1 numa câmara «Personalizada»: o intervalo dela não se sabe, e a velocidade
// fica a escrita
const PROPRIA = {
  drone: { aircraftId: 'M400', payloadId: 'CUSTOM' },
  custom: {
    mode: 'camera',
    sensorWidth: P1.sensorWidth,
    sensorHeight: P1.sensorHeight,
    focalLength: P1.focalLength,
    imageWidth: P1.imageWidth,
  },
}

/** A missão de área e o WPML de cada ficheiro dela. */
function missao(params, { split = { mode: 'none' }, terrain = null, ...mais } = {}) {
  const m = planMissionFromProject(
    normalizeProject({
      version: 2,
      missionName: 'm',
      drone: { aircraftId: 'M400', payloadId: 'P1' },
      ring: rect(0, 0, 500, 400),
      params: { angle: 90, overshoot: 0, ...params },
      split,
      battery: { batteryId: 'x', usefulMin: 40 },
      terrainFollow: { enabled: Boolean(terrain), tolerance: 5 },
      ...mais,
    }),
    { vlosM: 3000, terrain },
  )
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
  const files = out.blocks ? out.blocks.map((b) => blockExportParams(out.params, b)) : [out.params]
  return { m, xml: files.map((p) => buildWaylinesWPML(p)) }
}

const tag = (xml, t) =>
  [...xml.matchAll(new RegExp(`<wpml:${t}>([^<]*)</wpml:${t}>`, 'g'))].map((x) => x[1])
/** As fotos que um ficheiro manda tirar, contadas só com o que lá está escrito. */
function fotosDoFicheiro(xml, speed) {
  const pts = [...xml.matchAll(/<Placemark>([\s\S]*?)<\/Placemark>/g)].map((p) => {
    const [lon, lat] = p[1]
      .match(/<coordinates>\s*([-\d.]+),([-\d.]+)/)
      .slice(1)
      .map(Number)
    return [lon, lat, Number(tag(p[1], 'executeHeight')[0])]
  })
  let n = 0
  for (const [, g] of xml.matchAll(/<wpml:actionGroup>([\s\S]*?)<\/wpml:actionGroup>/g)) {
    const tipo = tag(g, 'actionTriggerType')[0]
    if (!/^multiple/.test(tipo)) continue
    const p = Number(tag(g, 'actionTriggerParam')[0])
    const passo = tipo === 'multipleTiming' ? p * speed : p
    let d = 0
    for (let i = +tag(g, 'actionGroupStartIndex')[0]; i < +tag(g, 'actionGroupEndIndex')[0]; i++)
      d += legM(pts[i], pts[i + 1])
    n += Math.floor((d + 1e-3) / passo) + 1
  }
  return n
}
const noFicheiro = ({ m, xml }) => xml.reduce((n, x) => n + fotosDoFicheiro(x, m.speed), 0)
/** Uma foto por grupo de disparo é a folga da contagem: as coordenadas do ficheiro arredondam-se. */
const perto = (a, b, folga) =>
  expect(Math.abs(a - b), `${a} contra ${b}`).toBeLessThanOrEqual(folga)

describe('câmara própria mais depressa do que 0,7 s por foto (50 m, 85/70, 15 m/s)', () => {
  const pedido = { altitude: 50, frontOverlap: 85, sideOverlap: 70, speed: 15 }
  const rapido = missao(pedido, PROPRIA)
  const { pace } = rapido.m

  test('a sobreposição e o intervalo são os que a câmara dá', () => {
    expect(pace.limited).toBe(true)
    expect(pace.stepM).toBeCloseTo(10.5, 6)
    expect(pace.overlapPct).toBeCloseTo(69, 0)
    const u = uncertaintyIntervals({
      sensor: P1,
      altitude: 50,
      gimbalPitch: -90,
      spacing: rapido.m.spacingM,
      interval: pace.stepM,
      posError: { verticalM: 0.05, horizontalM: 0.03 },
    })
    expect(u.front[1]).toBeLessThan(75)
  })

  test('as fotos são as que cabem, metade das pedidas, e o ficheiro continua com o que se pediu', () => {
    const { photoCount } = rapido.m.planOk.stats
    const pedidas = noFicheiro(rapido)
    expect(photoCount / pedidas).toBeCloseTo(pace.askedM / 10.5, 1)
    expect(tag(rapido.xml[0], 'actionTriggerParam')).toContain(String(pace.askedM))
  })

  test('as duas saídas do aviso são verdade: a essa velocidade já não avisa', () => {
    const { warn } = pace
    expect(warn.actualS).toBeCloseTo(0.34, 2)
    expect(warn.maxSpeed).toBeLessThanOrEqual(7.3)
    const lento = missao({ ...pedido, speed: warn.maxSpeed }, PROPRIA)
    expect(lento.m.pace.warn).toBeNull()
    expect(lento.m.pace.overlapPct).toBeGreaterThanOrEqual(84.5)
    const [i] = preflightArea({
      plan: { waypoints: [em(0, 0), em(9, 0)], stats: {} },
      triggerWarn: warn,
    }).filter((x) => x.code === 'shutter')
    for (const lang of ['pt', 'en']) {
      const texto = translate(lang, 'preflight.shutter', i.params)
      expect(texto).toContain('7.2 m/s')
      expect(texto).toContain(`${Math.round(pace.overlapPct)} %`)
      expect(texto).not.toMatch(/\{/)
    }
  })

  test('o disparo por tempo tem o mesmo limite, com o intervalo que se escreve', () => {
    const t = missao({ ...pedido, triggerMode: 'time' }, PROPRIA).m
    expect(t.pace.limited).toBe(true)
    expect(t.pace.stepM).toBeCloseTo(10.5, 6)
  })

  test('uma câmara sem intervalo declarado usa o de fábrica; a parada em cada foto, nenhum', () => {
    expect(photoPace({ askedM: 5, speed: 10, minS: 0.7, stops: true })).toMatchObject({
      limited: false,
      stepM: 5,
      share: 1,
      warn: null,
    })
    expect(photoPace({ askedM: 0, speed: 10, minS: 0.7 })).toBeNull()
    expect(photoPace({ askedM: 5, speed: 0, minS: 0.7 }).limited).toBe(false)
  })
})

describe('foto por waypoint', () => {
  const p = { altitude: 40, frontOverlap: 80, sideOverlap: 70, speed: 10, triggerMode: 'waypoint' }
  test('a parar em todos: sem aviso de intervalo, e todas as fotos', () => {
    const { m, xml } = missao({ ...p, waypointStops: 'all' })
    expect(m.pace.warn).toBeNull()
    expect(m.planOk.stats.photoCount).toBe(
      xml.reduce(
        (n, x) => n + tag(x, 'actionActuatorFunc').filter((f) => f === 'takePhoto').length,
        0,
      ),
    )
  })
  test('sem parar: avisa, e conta as que saem', () => {
    const todas = missao({ ...p, waypointStops: 'all' }, PROPRIA).m.planOk.stats.photoCount
    const { m } = missao({ ...p, waypointStops: 'none' }, PROPRIA)
    expect(m.pace.warn).not.toBeNull()
    expect(m.planOk.stats.photoCount).toBe(Math.ceil(todas * m.pace.share))
  })
})

describe('a contagem é a do ficheiro', () => {
  const p = { altitude: 80, frontOverlap: 80, sideOverlap: 70, speed: 8 }
  test.each([
    ['plano, por distância', p, {}],
    ['por tempo, com o intervalo à décima de segundo', { ...p, triggerMode: 'time' }, {}],
    ['a seguir o terreno, com o comprimento 3D', p, { terrain: ENCOSTA }],
    [
      'dividida e a seguir o terreno',
      p,
      { terrain: ENCOSTA, split: { mode: 'tiles', tileSize: 250 } },
    ],
  ])('%s', (_, params, o) => {
    const r = missao(params, o)
    expect(r.m.pace.limited).toBe(false)
    const grupos = r.xml.reduce(
      (n, x) => n + tag(x, 'actionTriggerType').filter((t) => /^multiple/.test(t)).length,
      0,
    )
    const { photoCount } = r.m.planOk.stats
    expect(photoCount).toBeGreaterThan(100)
    perto(photoCount, noFicheiro(r), Math.ceil(grupos / 4))
  })

  test('corredor a seguir o terreno', () => {
    const plano = generateCorridorPlan([em(0, 0), em(600, 40), em(1200, -30)], {
      sensor: P1,
      altitude: 60,
      bufferM: 60,
      sideOverlapPct: 70,
      photoIntervalM: 8,
      speed: 8,
    })
    const tf = planCorridorTerrain(ENCOSTA, plano, { refElev: 200, agl: 60, speed: 8 })
    const rota = corridorRouteWithTerrain(plano, plano, tf)
    const xml = buildWaylinesWPML(
      corridorExportParams({
        missionName: 'c',
        plan: plano,
        photoMode: 'distance',
        altitude: 60,
        speed: 8,
        wpml,
        photoIntervalM: 8,
        sensorType: 'camera',
        terrainResult: tf,
      }),
    )
    perto(rota.stats.photoCount, fotosDoFicheiro(xml, 8), 1)
    expect(rota.stats.photoCount).toBeGreaterThan(plano.stats.photoCount)
  })

  test('órbita e circular: as fotos que a câmara não acompanha não se contam', () => {
    const plan = { stats: { photoCount: 100 } }
    const pace = photoPace({ askedM: 5, speed: 10, minS: 0.7 })
    expect(withPhotoPace(plan, pace).stats.photoCount).toBe(72)
    expect(withPhotoPace(plan, photoPace({ askedM: 9, speed: 10, minS: 0.7 }))).toBe(plan)
    expect(withPhotoPace({ error: 'x' }, pace)).toEqual({ error: 'x' })
  })
})

describe('arrastamento por movimento', () => {
  const ctx = { batteryMin: 35, reservePct: 0, vlosM: 500, corridorSpeed: 12, circularSpeed: 12 }
  const plano = { waypoints: [em(0, 0), em(90, 0)], stats: { flightTimeS: 60 } }
  const modeBlur = motionBlur({ speed: 12, gsdCm: computeGSD(P1, 30) })
  test.each([
    ['corridor', 'corridorPlan'],
    ['circular', 'circularPlan'],
    ['orbit', 'orbitPlan'],
  ])('%s: avisa como a área (30 m, 12 m/s)', (modo, chave) => {
    const com = preflightFor(modo, { ...ctx, [chave]: plano, modeBlur })
    expect(com.find((i) => i.code === 'blur').params.px).toBe('6.4')
    expect(preflightFor(modo, { ...ctx, [chave]: plano }).filter((i) => i.code === 'blur')).toEqual(
      [],
    )
  })
})

describe('alturas ao longo das linhas e limites escritos', () => {
  test('o pior GSD e a maior altura são os do perfil, com o erro vertical por cima', () => {
    const chao = (lon) => (lon < em(100, 0)[0] ? 0 : -40)
    const agl = aglAlongLines([[em(0, 0, 60), em(200, 0, 60)]], chao, 5)
    expect(agl).toEqual({ minM: 60, maxM: 100 })
    const u = uncertaintyIntervals({
      sensor: P1,
      altitude: 60,
      gimbalPitch: -90,
      spacing: 20,
      interval: 8,
      posError: { verticalM: 0.5, horizontalM: 0.03 },
      agl,
      terrainFollow: true,
      toleranceM: 5,
    })
    expect(u.agl[0]).toBeCloseTo(59.5, 6)
    expect(u.agl[1]).toBeCloseTo(100.5, 6)
    expect(u.gsd[1]).toBeCloseTo(computeGSD(P1, 100.5), 6)
    expect(u.front[0]).toBeCloseTo(100 * (1 - 8 / computeFootprint(P1, 59.5).along), 0)
  })

  test('sem relevo debaixo das linhas não há altura medida', () => {
    expect(aglAlongLines([[em(0, 0, 60), em(200, 0, 60)]], () => null, 5)).toBeNull()
  })

  test('os textos dizem o limite que se aplica (2,1 m), e não 2 m', () => {
    for (const modo of ['', '-corridor', '-circular', '-face', '-orbit'])
      expect(translate('pt', `preflight.route-duplicate-waypoint${modo}`)).toContain(
        `a menos de ${MIN_WAYPOINT_DIST_M} m`,
      )
  })
})
