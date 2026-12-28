/**
 * A face com cantos para dentro: a parede junto ao vértice tem de aparecer em fotografias,
 * com qualquer lente e qualquer sobreposição, e mais sobreposição nunca deixa mais parede
 * por ver. Mede-se nos pontos e nos rumos do ficheiro, e não no plano. Onde a geometria
 * não deixa, o plano diz quantos metros faltam.
 */
import { describe, expect, test } from 'vitest'
import { AIRCRAFT, DEFAULT_CUSTOM_SENSOR, PAYLOADS } from '../../src/data/drones.js'
import { translate } from '../../src/i18n.jsx'
import { faceExportParams } from '../../src/mission/exportParams.js'
import { missionWpml } from '../../src/mission/missionWpml.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { buildWaylinesWPML } from '../../src/utils/exporters.js'
import { generateFacePlan } from '../../src/utils/faceMode.js'
import { resolveSensor } from '../../src/utils/geo.js'

const lat0 = 38.7
const kx = 111320 * Math.cos((lat0 * Math.PI) / 180)
const ky = 110574
const em = ([x, y]) => [-9.14 + x / kx, lat0 + y / ky]
const wpml = missionWpml(AIRCRAFT.M400, PAYLOADS.P1, null, { wpmlVersion: '1.0.6' })
const P1 = (focalLength) => ({ ...resolveSensor(PAYLOADS.P1, {}), focalLength })

/** Os pontos da passagem mais baixa, com o rumo, lidos do ficheiro. */
function fila(plan) {
  const xml = buildWaylinesWPML(
    faceExportParams({
      missionName: 'f',
      plan,
      speed: 5,
      wpml,
      gimbalPitch: 0,
      sensorType: 'camera',
      safety: null,
    }),
  )
  const n = (s, t) => Number(new RegExp(`<wpml:${t}>([^<]*)<`).exec(s)?.[1])
  const pts = [...xml.matchAll(/<Placemark>([\s\S]*?)<\/Placemark>/g)].map(([, p]) => {
    const [lon, lat] = /<coordinates>\s*([-\d.]+),([-\d.]+)/.exec(p).slice(1).map(Number)
    return {
      x: (lon + 9.14) * kx,
      y: (lat - lat0) * ky,
      h: n(p, 'executeHeight'),
      rumo: n(p, 'waypointHeadingAngle'),
    }
  })
  return pts.filter((p) => p.h === pts[0].h)
}

const cruzam = (p, q, a, b) => {
  const lado = (u, v, w) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0])
  return lado(p, q, a) * lado(p, q, b) < 0 && lado(a, b, p) * lado(a, b, q) < 0
}

/** Quantas fotografias vêem cada metro da parede (linha de base em metros). */
function vistas(linha, fotos, sensor) {
  const hf = (Math.atan(sensor.sensorWidth / 2 / sensor.focalLength) * 180) / Math.PI
  const out = []
  for (let i = 1; i < linha.length; i++) {
    const [a, b] = [linha[i - 1], linha[i]]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    for (let s = 0.5; s < len; s += 1) {
      const X = [a[0] + ((b[0] - a[0]) * s) / len, a[1] + ((b[1] - a[1]) * s) / len]
      let k = 0
      for (const p of fotos) {
        const az = (Math.atan2(X[0] - p.x, X[1] - p.y) * 180) / Math.PI
        const d = Math.abs(((az - p.rumo + 540) % 360) - 180)
        if ((d > 180 ? 360 - d : d) > hf) continue
        const tapado = linha.some(
          (q, j) => j > 0 && j !== i && cruzam([p.x, p.y], X, linha[j - 1], q),
        )
        if (!tapado) k++
      }
      out.push(k)
    }
  }
  return out
}
const passos = (f) => f.slice(1).map((p, i) => Math.hypot(p.x - f[i].x, p.y - f[i].y))
const rodam = (f) => f.slice(1).map((p, i) => Math.abs(((p.rumo - f[i].rumo + 540) % 360) - 180))

const plano = (linha, sensor, over = {}) =>
  generateFacePlan(linha.map(em), {
    sensor,
    faceHeightM: 12,
    standoffM: 25,
    side: 'left',
    verticalOverlapPct: 70,
    horizontalOverlapPct: 70,
    extendEnds: true,
    speed: 5,
    ...over,
  })

// voada pela esquerda, a virar para a esquerda: canto para dentro
const canto = (graus, lado = 150) => {
  const r = (graus * Math.PI) / 180
  return [
    [0, 0],
    [lado, 0],
    [lado + lado * Math.cos(r), lado * Math.sin(r)],
  ]
}

describe('canto para dentro', () => {
  test.each([24, 35, 50])('P1 de %i mm: a parede toda, a qualquer sobreposição', (lente) => {
    for (const graus of [45, 90, 120])
      for (const standoffM of [10, 25, 40])
        for (const horizontalOverlapPct of [60, 70, 80, 90]) {
          const linha = canto(graus)
          const p = plano(linha, P1(lente), { standoffM, horizontalOverlapPct })
          const f = fila(p)
          const caso = `${graus}° a ${standoffM} m, ${horizontalOverlapPct} %`
          // (a 60 %, duas e meia em média numa parede direita)
          expect(Math.min(...vistas(linha, f, P1(lente))), caso).toBeGreaterThanOrEqual(
            horizontalOverlapPct < 70 ? 1 : 2,
          )
          expect(p.stats.uncoveredCornerM, caso).toBe(0)
          expect(Math.min(...passos(f)), caso).toBeGreaterThanOrEqual(
            Math.min(2.1, 0.9 * p.stats.hStepM) - 0.02,
          )
        }
  })

  test('o rumo nunca roda mais do que a sobreposição deixa', () => {
    for (const horizontalOverlapPct of [70, 80]) {
      const f = fila(plano(canto(90), P1(50), { horizontalOverlapPct }))
      const abertura = (2 * Math.atan(35.9 / 100) * 180) / Math.PI
      expect(Math.max(...rodam(f))).toBeLessThanOrEqual(
        abertura * (1 - horizontalOverlapPct / 100) + 1,
      )
    }
  })

  test('as outras câmaras, e a face voada pelo outro lado', () => {
    for (const [id, payload] of Object.entries(PAYLOADS)) {
      const sensor = resolveSensor(payload, DEFAULT_CUSTOM_SENSOR)
      if (sensor.type !== 'camera') continue
      for (const side of ['left', 'right']) {
        const linha = canto(90).map(([x, y]) => [x, side === 'left' ? y : -y])
        const p = plano(linha, sensor, { side, horizontalOverlapPct: 80 })
        if (p.error) continue
        expect(Math.min(...vistas(linha, fila(p), sensor)), `${id} ${side}`).toBeGreaterThan(0)
        expect(p.stats.uncoveredCornerM, id).toBe(0)
      }
    }
  })

  test('dois cantos seguidos (um U largo) também', () => {
    const U = [
      [0, 100],
      [0, 0],
      [90, 0],
      [90, 100],
    ]
    for (const lente of [24, 35, 50])
      for (const horizontalOverlapPct of [70, 80]) {
        const p = plano(U, P1(lente), { horizontalOverlapPct })
        expect(Math.min(...vistas(U, fila(p), P1(lente))), `${lente} mm`).toBeGreaterThan(0)
      }
  })
})

describe('o que já estava certo fica igual', () => {
  test('uma face direita e um canto para fora não ganham fotografias', () => {
    const recta = plano(
      [
        [0, 0],
        [150, 0],
      ].map((p) => p),
      P1(50),
    )
    expect(recta.stats.pointsPerPass).toBe(recta.stats.samplesPerPass)
    const fora = canto(90).map(([x, y]) => [x, -y])
    const p = plano(fora, P1(50))
    expect(Math.min(...vistas(fora, fila(p), P1(50)))).toBeGreaterThan(0)
    expect(p.stats.uncoveredCornerM).toBe(0)
  })
})

describe('quando não há por onde rodar', () => {
  // um canto de 90° com uma teleobjectiva, entre duas paredes de 32 m a 30 m
  const linha = canto(90, 32)
  const p = plano(linha, P1(150), { standoffM: 30, extendEnds: false, horizontalOverlapPct: 70 })

  test('o plano diz os metros de parede por fotografar', () => {
    const semFoto = vistas(linha, fila(p), P1(150)).filter((k) => k === 0).length
    expect(semFoto).toBeGreaterThan(2)
    expect(Math.abs(p.stats.uncoveredCornerM - semFoto)).toBeLessThanOrEqual(2)
  })

  test('e o preflight avisa, nas duas línguas', () => {
    const itens = preflightFor('face', { facePlan: p, batteryMin: 35, reservePct: 0, vlosM: 500 })
    const i = itens.find((x) => x.code === 'face-uncovered')
    expect(i.level).toBe('warn')
    for (const lang of ['pt', 'en']) {
      const texto = translate(lang, 'preflight.face-uncovered', i.params)
      expect(texto).toContain(`${Math.ceil(p.stats.uncoveredCornerM)} m`)
      expect(texto).not.toMatch(/\{/)
    }
    const sem = preflightFor('face', {
      facePlan: plano(canto(90), P1(50)),
      batteryMin: 35,
      reservePct: 0,
      vlosM: 500,
    })
    expect(sem.map((x) => x.code)).not.toContain('face-uncovered')
  })
})
