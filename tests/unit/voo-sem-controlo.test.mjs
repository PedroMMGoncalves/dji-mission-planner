/**
 * Cada voo do magnetómetro leva as suas linhas de controlo. Com voos fixos, um pedaço que a
 * malha não cruza leva uma só sua; onde não há por onde a voar, o preflight diz qual é o voo,
 * também numa divisão feita de raiz. Os cruzamentos medem-se nos KMZ.
 */
import { describe, expect, test } from 'vitest'
import { translate } from '../../src/i18n.jsx'
import { flightLabelsOf, magnetometerInput } from '../../src/mission/areaPipeline/preflightInput.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { aMeioDaCampanha } from '../lib/medir-voos-fixos.mjs'

const linhas = { modo: 'lines' }
const semControlo = (voos) =>
  voos.filter((v) => !v.figura && !v.controlo.length).map((v) => v.rotulo)
/** Os voos que o preflight diz não terem linhas de controlo. */
function avisados({ m, layout }, feitos = []) {
  const labels = flightLabelsOf(layout)
  const magnetometer = magnetometerInput({
    ...{ sensorType: m.sensor.type, params: m.params, speed: m.speed, spacingM: m.spacingM },
    ...{ plan: m.planOk, blocks: m.blocks, terrainResult: m.terrainResult, toleranceM: 5 },
    ...{ ring: m.ring, splitMode: m.split.mode, labels, done: new Set(feitos) },
  })
  const item = preflightArea({ plan: m.planOk, blocks: m.blocks, magnetometer }).find(
    (i) => i.code === 'mag-flight-no-control',
  )
  if (!item) return []
  expect(item.level).toBe('warn')
  for (const lang of ['pt', 'en']) {
    const texto = translate(lang, 'preflight.mag-flight-no-control', item.params)
    expect(texto).toContain(item.params.flights)
    expect(texto).not.toMatch(/\{/)
  }
  return item.params.flights.split(', ')
}

describe('os voos novos com voos fixos', () => {
  test.each([39, 110, 201, 206, 219, 233, 254])(
    'semente %i: todos com controlo, no tempo útil',
    async (semente) => {
      const { novos, depois, feitos } = await aMeioDaCampanha(semente, linhas)
      expect(semControlo(novos)).toEqual([])
      expect(avisados(depois, feitos)).toEqual([])
      for (const b of depois.m.blocks.filter((q) => !q.fixed))
        expect(b.timeS + (b.selfTransitS ?? 0) + b.overheadS).toBeLessThanOrEqual(depois.m.usableS)
    },
  )
  test('linhas de 45 m, sem lugar para um cruzamento: o preflight diz qual é o voo', async () => {
    const { novos, depois, feitos } = await aMeioDaCampanha(372, linhas)
    expect(semControlo(novos)).toHaveLength(1)
    expect(avisados(depois, feitos)).toEqual(semControlo(novos))
  })
})

describe('uma divisão feita de raiz', () => {
  test.each([33, 34, 61])('semente %i: o aviso diz os que ficam sem controlo', async (n) => {
    const { raiz, voosRaiz } = await aMeioDaCampanha(n, linhas)
    expect(semControlo(voosRaiz)).toHaveLength(1)
    expect(avisados(raiz)).toEqual(semControlo(voosRaiz))
  })
  test('com todos cruzados, nada a dizer', async () => {
    const { antes } = await aMeioDaCampanha(1, linhas)
    expect(avisados(antes)).toEqual([])
  })
})
