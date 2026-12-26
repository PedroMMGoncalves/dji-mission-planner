/**
 * Os minutos de um quadrado que o cartão da área mostra (useAreaTools): contam
 * as mesmas passagens que o plano voa.
 */
import { afterEach, beforeEach, expect, test } from 'vitest'
import { useAreaTools } from '../../src/hooks/useAreaTools.js'
import { abrirSessao } from '../lib/sessao.mjs'

let s
beforeEach(async () => {
  s = await abrirSessao({ useExtra: useAreaTools })
})
afterEach(() => s.fechar())

const minutos = async (crosshatch, includeNadir) => {
  await s.act(() => s.setParams((p) => ({ ...p, crosshatch, includeNadir })))
  return s.extra.squareMinutes(300)
}

test('a passagem nadir só conta com a dupla grelha', async () => {
  const uma = await minutos(false, false)
  expect(uma).toBeGreaterThan(0)
  expect(await minutos(false, true)).toBe(uma)
  const duas = await minutos(true, false)
  expect(duas).toBeGreaterThan(uma)
  expect(await minutos(true, true)).toBeGreaterThan(duas)
})
