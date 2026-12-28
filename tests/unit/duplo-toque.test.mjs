/** Dois toques em exportar: o mesmo ficheiro sai uma vez, e um diferente sai sempre. */
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { downloadBlob } from '../../src/utils/exporters.js'

let saidos
beforeEach(() => {
  saidos = []
  vi.stubGlobal('document', {
    createElement: () => ({
      click() {
        saidos.push(this.download)
      },
    }),
    body: { appendChild() {}, removeChild() {} },
  })
})
afterEach(() => vi.unstubAllGlobals())
const acabar = () => new Promise((r) => setTimeout(r, 20))
const texto = (t) => new Blob([t], { type: 'application/json' })

test('o mesmo texto logo a seguir não sai outra vez', async () => {
  downloadBlob(texto('{"x":1}'), 'a.json')
  downloadBlob(texto('{"x":1}'), 'a.json')
  await acabar()
  expect(saidos).toEqual(['a.json'])
})

test('mudado sem mudar de tamanho, sai: uma área movida', async () => {
  downloadBlob(texto('{"x":1}'), 'b.json')
  downloadBlob(texto('{"x":2}'), 'b.json')
  await acabar()
  expect(saidos).toEqual(['b.json', 'b.json'])
})

test('um KMZ com o mesmo tamanho é o mesmo: leva a hora em que se fez', async () => {
  downloadBlob(new Blob(['PK1']), 'c.kmz')
  downloadBlob(new Blob(['PK2']), 'c.kmz')
  await acabar()
  expect(saidos).toEqual(['c.kmz'])
})
