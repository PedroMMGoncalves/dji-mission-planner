/**
 * A órbita com um KMZ por nível: cada ficheiro diz a duração do seu voo, com as paragens das
 * várias inclinações. Dizia distância / velocidade, e o Pilot 2 contava tempo a menos.
 */
import { afterEach, expect, test, vi } from 'vitest'
import { blockExportParams, buildWaylinesWPML } from '../../src/utils/exporters.js'
import { DEFAULT_ORBIT_CONFIG, orbitLevelTimes } from '../../src/utils/orbit.js'
import { em, rect } from '../lib/limiares.mjs'
import { rotasDoModo } from '../lib/rotas.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

const saidas = vi.hoisted(() => ({ zips: [] }))
vi.mock('../../src/utils/exporters.js', async (original) => ({
  .../** @type {any} */ (await original()),
  exportBlocksZip: async (params, blocks) => {
    saidas.zips.push({ params, blocks })
  },
}))
vi.setConfig({ testTimeout: 60000 })

const runExport = async (run) => {
  await run()
  return true
}

let s = null
afterEach(async () => {
  await s?.fechar()
  s = null
  saidas.zips.length = 0
})

test.each([
  ['uma inclinação', {}],
  ['várias inclinações, com espera', { capture: 'multi', shots: [-45, 0, 20], hoverS: 2 }],
])('%s: a duração de cada ficheiro é a do seu nível', async (_, config) => {
  s = await abrirSessao({ useExtra: rotasDoModo('orbit', { runExport }) })
  await s.abrir({ app: 'dji-mission-planner', version: 2, ring: rect(0, 0, 300, 300) })
  await s.act(() =>
    s.extra.orbit.setOrbitConfig({
      ...{ ...DEFAULT_ORBIT_CONFIG, poi: em(100, 0), levelCount: 3 },
      ...config,
    }),
  )
  const { orbitPlan: plan, orbitSpeed, handleExportOrbitPerLevel } = s.extra.orbit
  expect(plan.stats.capture).toBe(config.capture ?? 'photo')
  await s.act(() => handleExportOrbitPerLevel())
  const [{ params, blocks }] = saidas.zips
  const escrita = blocks.map((b) => {
    const wpml = buildWaylinesWPML(blockExportParams(params, b))
    return Number(/<wpml:duration>([^<]+)</.exec(wpml)[1])
  })
  const tempos = orbitLevelTimes(plan, orbitSpeed).map((l) => l.timeS)
  expect(escrita).toHaveLength(3)
  escrita.forEach((d, i) => expect(Math.abs(d - tempos[i])).toBeLessThan(0.1))
})
