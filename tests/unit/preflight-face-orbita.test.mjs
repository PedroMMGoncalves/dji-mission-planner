/**
 * A folga ao solo e as alturas na face e na órbita (#171): a mensagem diz o
 * que sobe a rota nesse modo, nunca «Seguir o terreno», e a nota das alturas diz
 * de que cota se descola. O que as mensagens mandam mudar resolve mesmo: as
 * alturas dos planos sobem.
 */
import { describe, expect, test } from 'vitest'
import { translate } from '../../src/i18n.jsx'
import { DEFAULT_CUSTOM_SENSOR, PAYLOADS } from '../../src/data/drones.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { resolveSensor } from '../../src/utils/geo.js'
import { generateFacePlan } from '../../src/utils/faceMode.js'
import { generateOrbitPlan } from '../../src/utils/orbit.js'

const plan = { waypoints: [[-8, 39.5, 30]], stats: { flightTimeS: 60 } }
const PLANS = { corridorPlan: plan, circularPlan: plan, facePlan: plan, orbitPlan: plan }
const items = (mode, extra = {}) =>
  preflightFor(mode, { ...PLANS, plan, batteryMin: 30, reservePct: 0, ...extra })
const code = (list, re) => list.map((i) => i.code).find((c) => re.test(c))
const text = (lang, list, re) => {
  const i = list.find((x) => re.test(x.code))
  return translate(lang, `preflight.${i.code}`, i.params)
}

describe('folga ao solo por modo', () => {
  test('face e órbita: outra mensagem, com o mesmo nível e o mesmo número', () => {
    for (const mode of ['face', 'orbit']) {
      const curta = items(mode, { clearance: { minM: 8, maxM: 50 } })
      expect(code(curta, /^clearance-low/)).toBe(`clearance-low-${mode}`)
      expect(curta.find((i) => i.code === `clearance-low-${mode}`)).toMatchObject({
        level: 'warn',
        params: { m: 8 },
      })
      const colide = items(mode, { clearance: { minM: -3, maxM: 50 } })
      expect(colide.find((i) => i.code === `terrain-collision-${mode}`)).toMatchObject({
        level: 'block',
        params: { m: 3 },
      })
      for (const lang of ['pt', 'en'])
        for (const t of [text(lang, curta, /^clearance/), text(lang, colide, /^terrain-coll/)]) {
          expect(t).not.toMatch(
            /Seguir (o )?terreno|Follow (the )?terrain|altura de voo|flight height/,
          )
          expect(t).not.toMatch(/[{}]/)
        }
    }
  })

  test('área, corredor e circular têm «Seguir o terreno»: a mensagem de sempre', () => {
    for (const mode of ['area', 'corridor', 'circular']) {
      const curta = items(mode, { clearance: { minM: 8, maxM: 50 } })
      expect(code(curta, /^clearance-low/)).toBe('clearance-low')
      expect(text('pt', curta, /^clearance-low/)).toMatch(/Seguir o terreno/)
    }
  })

  test('órbita: subir o primeiro nível sobe todos', () => {
    const sensor = resolveSensor(PAYLOADS.P1, DEFAULT_CUSTOM_SENSOR)
    const de = (startM) =>
      generateOrbitPlan([-8, 39.5], {
        sensor,
        radiusM: 40,
        levels: { count: 3, startM, stepM: 10 },
      }).stats.heights
    expect(de(25)).toEqual(de(10).map((h) => h + 15))
  })

  test('face: com várias passagens sobe com o afastamento; com uma só, com a altura da face', () => {
    const sensor = resolveSensor(PAYLOADS.P1, DEFAULT_CUSTOM_SENSOR)
    const pe = [
      [-8, 39.5],
      [-7.999, 39.5],
    ]
    const de = (faceHeightM, standoffM) =>
      generateFacePlan(pe, { sensor, faceHeightM, standoffM }).stats.heights
    const perto = de(80, 30)
    const longe = de(80, 60)
    expect(perto.length).toBeGreaterThan(1)
    expect(longe[0]).toBeGreaterThan(perto[0])
    const baixa = de(20, 60)
    const alta = de(35, 60)
    expect([baixa.length, alta.length]).toEqual([1, 1])
    expect(alta[0]).toBeGreaterThan(baixa[0])
  })
})

describe('a nota das alturas', () => {
  test('sem base: o pé da face, o chão do ponto de interesse; os outros, a cota mínima', () => {
    const nota = (mode, extra) => code(items(mode, extra), /^heights-relative/)
    expect(nota('face')).toBe('heights-relative-face')
    expect(nota('orbit')).toBe('heights-relative-orbit')
    for (const mode of ['area', 'corridor', 'circular']) expect(nota(mode)).toBe('heights-relative')
    expect(text('pt', items('face'), /^heights/)).toMatch(/pé da face/)
    expect(text('pt', items('orbit'), /^heights/)).toMatch(/solo no ponto de interesse/)
    for (const mode of ['face', 'orbit'])
      expect(text('pt', items(mode), /^heights/)).not.toMatch(/cota mínima da área/)
  })

  test('com uma base escolhida, descola-se nela', () => {
    const takeoff = { mode: 'base', base: { id: 'a', label: 'A' }, dh: 4 }
    for (const [mode, key] of [
      ['face', 'faceTakeoff'],
      ['orbit', 'orbitTakeoff'],
    ]) {
      const list = items(mode, { [key]: takeoff })
      expect(code(list, /^heights/)).toBe('heights-relative-base')
      expect(text('pt', list, /^heights/)).toMatch(/relativas à base A\. Descole/)
    }
    // a descolar no alvo, ou com uma base que já não existe, a nota do alvo
    const alvo = { mode: 'target', base: null, dh: 0 }
    expect(code(items('face', { faceTakeoff: alvo }), /^heights/)).toBe('heights-relative-face')
  })
})
