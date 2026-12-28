/**
 * Um ficheiro de área com vários polígonos usa o maior: quantos ficaram de fora diz-se no
 * preflight (e no relatório, que o leva), e continua a dizer-se depois de recarregar.
 */
import { afterEach, beforeEach, expect, test } from 'vitest'
import { translate } from '../../src/i18n.jsx'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { em, rect } from '../lib/limiares.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

let s
beforeEach(async () => {
  s = await abrirSessao()
})
afterEach(() => s.fechar())

const anel = (r) => [...r, r[0]]
const ficheiro = (...aneis) => {
  const texto = JSON.stringify({
    type: 'Feature',
    properties: {},
    geometry: { type: 'MultiPolygon', coordinates: aneis.map((r) => [anel(r)]) },
  })
  return new File([texto], 'area.geojson')
}
const importar = async (f) => {
  await s.act(() => s.geom.handleImportFile(f))
  for (let k = 0; k < 40 && !s.geom.ring; k++)
    await s.act(() => new Promise((r) => setTimeout(r, 25)))
}
const dito = () =>
  preflightFor('area', {
    plan: s.area.plan,
    blocks: s.area.blocks,
    partsLeftOut: s.geom.partsLeftOut,
  }).filter((i) => i.code === 'area-parts-left')

test('dois a mais: diz-se, sobrevive a recarregar e ao Ctrl+Z, e sai com outra área', async () => {
  await importar(ficheiro(rect(0, 0, 600, 500), rect(900, 0, 200, 200), rect(900, 400, 150, 200)))
  expect(s.geom.partsLeftOut).toBe(2)
  expect(dito()).toEqual([{ level: 'info', code: 'area-parts-left', params: { n: 2 } }])
  expect(translate('pt', 'preflight.area-parts-left', { n: 2 })).toMatch(/2 polígono/)
  const gravado = s.gravado()
  expect(gravado.partsLeftOut).toBe(2)

  await s.abrir(gravado)
  expect([s.project.projectError, s.geom.partsLeftOut, s.geom.importParts]).toEqual([null, 2, null])
  expect(dito()).toHaveLength(1)
  expect(s.gravado().partsLeftOut).toBe(2)
  // mover a área não o muda; outra desenhada já não veio do ficheiro
  await s.act(() => s.geom.handleAreaMove(em(0, 0), em(50, 0)))
  expect(s.geom.partsLeftOut).toBe(2)
  await s.act(() => s.geom.clearAll())
  expect(s.geom.partsLeftOut).toBe(0)
  await s.act(() => s.geom.undoEdit())
  expect(s.geom.partsLeftOut).toBe(2)
})

test('um só polígono, ou um projecto antigo: nada a dizer, e o projecto não ganha o campo', async () => {
  await importar(ficheiro(rect(0, 0, 600, 500)))
  expect([s.geom.partsLeftOut, dito()]).toEqual([0, []])
  expect(s.gravado()).not.toHaveProperty('partsLeftOut')
  await s.abrir({ ...s.gravado(), partsLeftOut: 'dois' })
  expect(s.geom.partsLeftOut).toBe(0)
})
