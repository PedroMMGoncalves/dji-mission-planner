/**
 * O que o painel mostra e o que o ficheiro leva têm de ser a mesma coisa: um
 * controlo que o sensor escolhido não usa não se mostra (sensorControls), e o
 * que se imprime são os parâmetros que se voam (effectiveParams), não os que
 * ficaram escritos com outro sensor.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import FlightDrawer from '../../src/components/panel/FlightDrawer.jsx'
import { LineMargins } from '../../src/components/panel/flightParts.jsx'
import { sensorOvershootM } from '../../src/components/panel/flightState.js'
import {
  DEFAULT_CUSTOM_SENSOR,
  PAYLOADS,
  aglCapWarning,
  withAcquisition,
  worstAglShown,
} from '../../src/data/drones.js'
import { sensorControls } from '../../src/data/sensorTypes.js'
import { translate } from '../../src/i18n.jsx'
import { DEFAULT_PARAMS } from '../../src/mission/defaults.js'
import { effectiveParams } from '../../src/mission/effectiveParams.js'
import { matchFlightLog, planFlights, withFlownMission } from '../../src/mission/flownBlock.js'
import { densityProposal } from '../../src/mission/lidarProposal.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { resolveSensor } from '../../src/utils/geo.js'
import { em, rect } from '../lib/limiares.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

const pt = (k, v) => translate('pt', k, v)
const sensorDe = (id, tuning = null, custom = DEFAULT_CUSTOM_SENSOR) =>
  resolveSensor(withAcquisition(PAYLOADS[id], tuning), custom)
const ESCRITOS = {
  ...DEFAULT_PARAMS,
  gimbalPitch: -45,
  triggerMode: 'time',
  headingMode: 'fixed',
  headingDeg: 30,
  overshoot: 10,
}

describe('sensorControls e effectiveParams: uma só descrição do que cada sensor usa', () => {
  test('câmara: tudo se usa e os parâmetros são os escritos', () => {
    for (const s of [sensorDe('P1'), sensorDe('CUSTOM')]) {
      expect(sensorControls(s)).toMatchObject({
        trigger: true,
        gimbal: true,
        heading: true,
        stops: true,
      })
      expect(effectiveParams(ESCRITOS, s, 8)).toBe(ESCRITOS)
    }
  })

  test('L3: gimbal a −90°, fotos por tempo do Pilot 2 e rumo da rota, diga o painel o que disser', () => {
    const s = sensorDe('L3')
    expect(sensorControls(s)).toMatchObject({
      trigger: false,
      gimbal: false,
      heading: false,
      stops: false,
    })
    expect(effectiveParams(ESCRITOS, s, 8)).toMatchObject({
      gimbalPitch: -90,
      triggerMode: 'distance',
      headingMode: 'route',
      overshoot: 30,
    })
    // sem a calibração do IMU não há prolongamento imposto: vale o escrito
    const sem = sensorDe('L3', { imuCalibration: false })
    expect(effectiveParams(ESCRITOS, sem, 8)).toMatchObject({ gimbalPitch: -90, overshoot: 10 })
  })

  test('LiDAR que se comanda a si próprio: sem disparo nem gimbal, com o rumo e as paragens', () => {
    for (const s of [
      sensorDe('MAPPER_PLUS'),
      sensorDe('CUSTOM', null, { ...DEFAULT_CUSTOM_SENSOR, mode: 'lidar' }),
    ]) {
      expect(sensorControls(s)).toMatchObject({
        trigger: false,
        gimbal: false,
        heading: true,
        stops: true,
      })
      expect(effectiveParams(ESCRITOS, s, 8)).toMatchObject({
        gimbalPitch: -90,
        triggerMode: 'distance',
        headingMode: 'fixed',
        headingDeg: 30,
        overshoot: 10,
      })
    }
  })

  test('magnetómetro: nenhum controlo da câmara', () => {
    const s = sensorDe('R3')
    expect(sensorControls(s)).toMatchObject({ trigger: false, gimbal: false, heading: false })
    expect(effectiveParams(ESCRITOS, s, 8)).toMatchObject({
      gimbalPitch: -90,
      triggerMode: 'distance',
      headingMode: 'route',
    })
  })
})

describe('gaveta do voo: só os controlos que o sensor usa', () => {
  const gaveta = (id, tuning = null) => {
    const sensor = sensorDe(id, tuning)
    const params = effectiveParams(ESCRITOS, sensor, 8)
    return renderToStaticMarkup(
      createElement(FlightDrawer, {
        t: pt,
        d: { drawer: () => ({ open: true, onOpen: () => {}, onClose: () => {} }) },
        isMag: false,
        params,
        sensor,
        spacing: 40,
        setParam: () => {},
        payload: PAYLOADS[id],
        triggerMode: params.triggerMode,
        headingFixed: params.headingMode === 'fixed',
        trigger: null,
        stopsShown: false,
        stops: 'corners',
      }),
    )
  }
  const CONTROLOS = [
    'cp.flight.triggerBy',
    'cp.flight.gimbalPitch',
    'cp.flight.headingMode',
    'cp.flight.manualInterval',
  ]
  const visiveis = (html) => CONTROLOS.filter((k) => html.includes(`>${pt(k)}<`))

  test('P1 todos; L3 nenhum, com a razão; Mapper+ só o rumo', () => {
    expect(visiveis(gaveta('P1'))).toEqual(CONTROLOS)
    expect(visiveis(gaveta('L3'))).toEqual([])
    expect(gaveta('L3')).toContain(pt('cp.flight.fixed.pointCloud'))
    expect(visiveis(gaveta('MAPPER_PLUS'))).toEqual(['cp.flight.headingMode'])
    expect(gaveta('MAPPER_PLUS')).toContain(pt('cp.flight.fixed.lidar'))
  })

  test('L3: o prolongamento não desce dos 30 m do Pilot 2, e o painel diz porquê', () => {
    const margens = (id, tuning) =>
      renderToStaticMarkup(
        createElement(LineMargins, {
          ...{ t: pt, params: DEFAULT_PARAMS, setParam: () => {}, bufferM: 0, buffer: null },
          ...{ blockSizes: null, overshootMinM: sensorOvershootM(sensorDe(id, tuning)) },
        }),
      )
    const razao = pt('cp.flight.overshootMin', { m: 30 })
    expect(margens('L3')).toContain(razao)
    expect(margens('L3', { imuCalibration: false })).not.toContain(razao)
    expect(margens('P1')).not.toContain(razao)
  })
})

describe('registo de voos: a aquisição do LiDAR também é a missão', () => {
  const bloco = {
    id: 1,
    ring: rect(0, 0, 100, 100),
    lines: [
      [em(0, 0), em(100, 0)],
      [em(100, 100), em(0, 100)],
    ],
    waypoints: [em(0, 0), em(100, 0), em(100, 100), em(0, 100)],
  }
  const voos = (tuning, semAquisicao = false) =>
    planFlights(
      withFlownMission([bloco], {
        altitudeM: 80,
        spacingM: 40,
        payloadId: 'L3',
        ...(semAquisicao ? {} : { payload: PAYLOADS.L3, tuning }),
      }),
    )
  const feito = (f) => [{ n: f.label, fim: '10:00', bloco: f.bloco }]

  test('outra taxa, outros retornos ou outro varrimento: outro voo; o mesmo continua feito', () => {
    const base = { rateKhz: 350, returns: 4, scanMode: 'linear' }
    const rows = feito(voos(base)[0])
    const quantos = (t) => matchFlightLog(rows, voos(t)).done.size
    expect(quantos(base)).toBe(1)
    expect(quantos({ ...base, rateKhz: 1000 })).toBe(0)
    expect(quantos({ ...base, returns: 8 })).toBe(0)
    expect(quantos({ ...base, scanMode: 'star' })).toBe(0)
  })

  test('um registo de antes, sem a aquisição, continua a valer com qualquer uma', () => {
    const rows = feito(voos(null, true)[0])
    expect(rows[0].bloco.missao).not.toHaveProperty('aquisicao')
    expect(matchFlightLog(rows, voos({ rateKhz: 1000 })).done.size).toBe(1)
    // e um valor estragado não deita o registo abaixo
    const mau = feito(voos({})[0])
    mau[0].bloco = { ...mau[0].bloco, missao: { ...mau[0].bloco.missao, aquisicao: {} } }
    expect(matchFlightLog(mau, voos({})).done.size).toBe(0)
  })

  describe('na aplicação', () => {
    let s
    beforeEach(async () => {
      s = await abrirSessao()
    })
    afterEach(() => s.fechar())
    test('mudar a taxa, os retornos ou o varrimento com voos feitos pergunta antes', async () => {
      await s.abrir({
        version: 2,
        missionName: 'sessao',
        drone: { aircraftId: 'M400', payloadId: 'L3' },
        battery: { usefulMin: 28 },
        ring: rect(0, 0, 1200, 800),
        areaOrigin: 'draw',
        params: { altitude: 100, angle: 90, speed: 10 },
        split: { mode: 'tiles', tileSize: 400 },
        bases: [{ id: 'a', label: 'A', point: em(600, 400) }],
      })
      await s.act(() => s.dia.mark(s.dia.log.plan[0].label))
      expect(s.dia.done.size).toBe(1)
      const antes = s.hw.acquisition
      for (const patch of [
        { rateKhz: 1000 },
        { returns: antes.returnsAllowed.find((r) => r !== antes.returns) },
        { scanMode: antes.scanMode === 'star' ? 'linear' : 'star' },
      ]) {
        await s.act(() => s.painel.hw.setAcquisition(patch))
        expect(s.flown.question, JSON.stringify(patch)).toMatchObject({ total: 1, lost: 1 })
        await s.act(() => s.flown.answer(false))
        expect(s.hw.acquisition).toEqual(antes)
      }
    })
  })
})

describe('o que os avisos dizem', () => {
  const LL = [-8, 39]
  const cobertura = (aglM) => ({
    gap: true,
    inner: false,
    low: false,
    innerM2: 0,
    edgeM2: 9000,
    areaM2: 20_000,
    worst: null,
    gapAt: { widthM: 40, aglM, at: LL },
  })
  test('chão por varrer onde nenhuma linha passa: sem um número que não existe', () => {
    const textos = (c) =>
      preflightArea({ plan: { waypoints: [LL, LL], stats: {} }, lidarCoverage: c })
        .filter((i) => i.code.startsWith('lidar-gap'))
        .map((i) => pt(`preflight.${i.code}`, i.params))
    const [sem] = textos(cobertura(null))
    expect(sem).toMatch(/limite da área: 0\.9 ha \(45\.0 %\)/)
    expect(sem).not.toMatch(/— m|null|NaN|\{/)
    expect(textos(cobertura(82.4))[0]).toContain('82 m do solo')
  })

  test('acima do tecto: a altura que se diz é sempre maior do que o tecto', () => {
    const p = { maxAglM: 300 }
    // meio decímetro é o arredondamento das cotas, não uma altura a mais
    expect(aglCapWarning(p, 300, { routeMaxAglM: 300.04 })).toBeNull()
    const w = aglCapWarning(p, 300, { routeMaxAglM: 300.3 })
    expect(worstAglShown(w)).toBe(300.3)
    expect(worstAglShown({ cap: 300, worstAgl: 300.06 })).toBe(300.1)
    expect(worstAglShown({ cap: 100, worstAgl: 104.6 })).toBe(105)
  })
})

describe('densidade pedida abaixo do que se consegue: diz-se o que limita', () => {
  const ctx = (drone, params) => ({
    project: {
      version: 2,
      drone,
      ring: rect(0, 0, 800, 500),
      params: { ...DEFAULT_PARAMS, angle: 90, sideOverlap: 50, ...params },
      split: { mode: 'none' },
      battery: { usefulMin: 30 },
    },
    terrain: null,
    terrainFollow: { enabled: false, tolerance: 5 },
  })
  test('L3: a velocidade das fotos; com outra câmara nenhuma, a da aeronave', () => {
    const L3 = { aircraftId: 'M400', payloadId: 'L3' }
    const c = ctx(L3, { altitude: 60, speed: 8, frontOverlap: 80 })
    const [a, b] = [densityProposal(c, 100), densityProposal(c, 50)]
    expect(a.density).toBeGreaterThan(100)
    expect(Math.round(a.density)).toBe(Math.round(b.density))
    expect([a.limit, b.limit]).toEqual(['photos', 'photos'])
    const m = ctx({ aircraftId: 'M300RTK', payloadId: 'MAPPER_PLUS' }, { altitude: 60, speed: 8 })
    expect(densityProposal(m, 5).limit).toBe('aircraft')
    // a densidade pedida que se dá não traz limite nenhum
    expect(densityProposal(m, 600).limit).toBeNull()
  })
})
