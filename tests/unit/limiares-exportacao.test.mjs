/**
 * Limites da exportação WPML e do disparo na fronteira (#223,
 * src/mission/limits/exporting.js).
 */
import { describe, expect, test } from 'vitest'
import { normalizeSafety } from '../../src/mission/safety.js'
import { triggerMaxLinkM } from '../../src/utils/geo/waypoints.js'
import {
  defaultRthHeightM,
  buildTemplateKML,
  buildWaylinesWPML,
  coordinatedTurnAt,
  triggerParamValue,
  validateExportParams,
} from '../../src/utils/exporters.js'
import { codigo, em, intervalo } from '../lib/limiares.mjs'

const wpml = {
  droneEnumValue: 77,
  droneSubEnumValue: 0,
  payloadEnumValue: 66,
  payloadSubEnumValue: 0,
  payloadPositionIndex: 0,
}
const base = {
  name: 'limiares',
  waypoints: [em(0, 0), em(100, 0), em(200, 0)],
  altitude: 100,
  speed: 8,
  wpml,
  photoIntervalM: 20,
  triggerMode: 'distance',
  sensorType: 'camera',
  createTimeMs: 1760000000000,
}
const passa = (extra) => codigo(() => validateExportParams({ ...base, ...extra }))
const FORA = 'param-out-of-range'
const linhas = (extra) => buildWaylinesWPML({ ...base, ...extra })
const valor = (xml, campo) => xml.match(new RegExp(`<wpml:${campo}>([^<]*)<`))?.[1]

describe('o que o ficheiro recusa', () => {
  test('MAX_WAYPOINTS_PER_ROUTE: 65536 waypoints', () => {
    const n = (k) => passa({ waypoints: new Array(k).fill(em(0, 0)) })
    expect(n(65536)).toBeNull()
    expect(n(65537)).toBe('too-many-waypoints')
  })
  test('MAX_SPEED_MS: 30 m/s', () => {
    expect(passa({ speed: 30 })).toBeNull()
    expect(passa({ speed: 30.1 })).toBe('speed-out-of-range')
  })
  test('MIN_GLOBAL_RTH_HEIGHT_M e MAX_RTH_HEIGHT_M: regresso entre 2 e 1500 m', () => {
    for (const [v, r] of [
      [1.9, FORA],
      [2, null],
      [1500, null],
      [1500.1, FORA],
    ])
      expect(passa({ rthHeightM: v }), `${v}`).toBe(r)
  })
  test('MIN_TAKEOFF_SECURITY_HEIGHT_M e MAX_TAKEOFF_SECURITY_HEIGHT_M: descolagem entre 1,2 e 1500 m', () => {
    for (const [v, r] of [
      [1.1, FORA],
      [1.2, null],
      [1500, null],
      [1500.1, FORA],
    ])
      expect(passa({ takeOffSecurityHeightM: v }), `${v}`).toBe(r)
  })
  test('WPML_PITCH_DEG: gimbal entre -120° e 60°, na missão e em cada ponto', () => {
    for (const [v, r] of [
      [-120.1, FORA],
      [-120, null],
      [60, null],
      [60.1, FORA],
    ]) {
      expect(passa({ gimbalPitch: v }), `missão ${v}`).toBe(r)
      const ponto = (pw) => passa({ perWaypoint: [pw, null, null] })
      expect(ponto({ gimbalPitch: v }), `ponto ${v}`).toBe(r)
      expect(ponto({ shots: [v] }), `inclinações ${v}`).toBe(r)
    }
  })
  test('WPML_HOVER_S: espera entre 0 e 900 s', () => {
    const espera = (hoverS) => passa({ perWaypoint: [{ hoverS }, null, null] })
    expect(espera(0)).toBeNull()
    expect(espera(-0.1)).toBe(FORA)
    expect(espera(900)).toBeNull()
    expect(espera(900.1)).toBe(FORA)
  })
  test('WPML_MAX_SHOTS: dez inclinações por ponto', () => {
    const n = (k) => passa({ perWaypoint: [{ shots: Array(k).fill(-45) }, null, null] })
    expect(n(10)).toBeNull()
    expect(n(11)).toBe(FORA)
  })
})

describe('o que o ficheiro leva', () => {
  test('MAX_TRANSITIONAL_SPEED_MS: a velocidade de trânsito não passa de 15 m/s', () => {
    const v = (speed) => valor(linhas({ speed }), 'globalTransitionalSpeed')
    expect(v(14.9)).toBe('14.9')
    expect(v(15)).toBe('15')
    expect(v(15.1)).toBe('15')
  })
  test('DEFAULT_TAKEOFF_SECURITY_HEIGHT_M: 30 m quando não se escreve outra', () => {
    expect(valor(linhas({}), 'takeOffSecurityHeight')).toBe('30')
    expect(valor(linhas({ takeOffSecurityHeightM: 31 }), 'takeOffSecurityHeight')).toBe('31')
  })
  test('FOCUS_MAX_PITCH: foco no primeiro ponto até -45°', () => {
    const p1 = { ...wpml, payloadParam: { focusMode: 'firstPoint' } }
    const foca = (gimbalPitch) =>
      /<wpml:focusMode>firstPoint</.test(
        buildTemplateKML({ ...base, wpml: p1, autoFocus: true, gimbalPitch }),
      ) ||
      /<wpml:actionActuatorFunc>focus</.test(linhas({ wpml: p1, autoFocus: true, gimbalPitch }))
    expect(foca(-45)).toBe(true)
    expect(foca(-44)).toBe(false)
  })
})

describe('pontos de passagem', () => {
  /** O amortecimento do ponto do meio, com troços de `d` metros e um desvio de `deg`. */
  const meio = (d, deg = 0, droneEnumValue = 77) => {
    const a = (deg * Math.PI) / 180
    const xml = linhas({
      waypoints: [em(0, 0), em(d, 0), em(d + d * Math.cos(a), d * Math.sin(a))],
      passThrough: [false, true, false],
      wpml: { ...wpml, droneEnumValue },
    })
    const p = xml.split('<Placemark>')[2]
    return /toPointAndPass/.test(p) ? Number(valor(p, 'waypointTurnDampingDist')) : null
  }
  test('PASS_DAMPING_M e PASS_LEG_FRAC: 0,45 do troço mais curto, até 1 m', () => {
    expect(meio(2)).toBe(0.9)
    expect(meio(2.2)).toBe(0.99)
    expect(meio(2.3)).toBe(1)
    expect(meio(100)).toBe(1)
  })
  test('PASS_MIN_DAMPING_M: com menos de 0,2 m, pára', () => {
    expect(meio(0.46)).toBe(0.21)
    expect(meio(0.43)).toBeNull()
  })
  test('PASS_COLLINEAR_DEG: numa aeronave sem linha recta, só até 5° de desvio', () => {
    expect(meio(100, 4.9, 60)).toBe(1)
    expect(meio(100, 5.1, 60)).toBeNull()
    expect(meio(100, 5.1)).toBe(1)
    // e nas curvas coordenadas, o que já é canto
    const curva = (deg) => {
      const a = (deg * Math.PI) / 180
      const w = [em(0, 0), em(300, 0), em(300 + 300 * Math.cos(a), 300 * Math.sin(a))]
      return coordinatedTurnAt(w, 1, 20, 3).damping
    }
    expect(curva(4.9)).toBe(20)
    expect(curva(5.1)).toBe(3)
  })
})

describe('disparo', () => {
  test('TRIGGER_PARAM_SCALE e MIN_TRIGGER_PARAM: à décima, por defeito, e nunca abaixo de 0,1', () => {
    expect(triggerParamValue(2)).toBe(2)
    expect(triggerParamValue(1.99)).toBe(1.9)
    expect(triggerParamValue(2.09)).toBe(2)
    expect(triggerParamValue(2.1)).toBe(2.1)
    expect(triggerParamValue(0.2)).toBe(0.2)
    expect(triggerParamValue(0.05)).toBe(0.1)
  })
  test('TRIGGER_LINK_MIN_M e TRIGGER_LINK_SPACINGS: 60 m, ou 2,5 espaçamentos se for mais', () => {
    expect(triggerMaxLinkM(23.9)).toBe(60)
    expect(triggerMaxLinkM(24)).toBe(60)
    expect(triggerMaxLinkM(24.4)).toBe(61)
    expect(triggerMaxLinkM(40)).toBe(100)
  })
})

describe('campos das acções de segurança', () => {
  test('MIN_RTH_HEIGHT_M: regresso entre 20 e 1500 m', () =>
    intervalo((v) => normalizeSafety({ rthHeightM: v }).rthHeightM, [20, 1500], 1))
  test('descolagem entre 1,2 e 1500 m', () =>
    intervalo(
      (v) => normalizeSafety({ takeOffSecurityHeightM: v }).takeOffSecurityHeightM,
      [1.2, 1500],
      0.1,
    ))
})

test('DEFAULT_RTH_MIN_M e DEFAULT_RTH_ABOVE_M: 20 m acima da rota, no mínimo 100 m', () => {
  expect(defaultRthHeightM(0)).toBe(100)
  expect(defaultRthHeightM(80)).toBe(100)
  expect(defaultRthHeightM(81)).toBe(101)
})
