/** Um ZIP que se descompacta em muito mais do que parece não chega a encher a memória. */
import JSZip from 'jszip'
import { describe, expect, test } from 'vitest'
import { UNZIPPED_MB } from '../../src/mission/limits/imports.js'
import { readArchive } from '../../src/utils/archive.js'
import { parseWpmlKmz } from '../../src/utils/importWpml.js'
import { readEntry, unzipBudget } from '../../src/utils/unzip.js'

const MB = 1024 * 1024
const zipar = (/** @type {Record<string, any>} */ files) => {
  const z = new JSZip()
  for (const [n, c] of Object.entries(files)) z.file(n, c)
  return z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}
const ficheiro = (/** @type {Uint8Array} */ b) => ({
  arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
})
// 2 MB de limite em vez dos 200 de sempre: com esses, passavam dos 30 s no GitHub
const maxBytes = 2 * MB
const grande = new Uint8Array(3 * MB).fill(32)

describe('limite ao descompactar', () => {
  test('sem outro pedido, são os 200 MB', () => {
    expect(UNZIPPED_MB).toBe(200)
    expect(unzipBudget().left).toBe(200 * MB)
    expect(unzipBudget(undefined).left).toBe(200 * MB)
  })
  test('dentro do limite, o conteúdo chega inteiro e gasta o que ocupa', async () => {
    const dados = Uint8Array.from({ length: 300_000 }, (_, i) => (i * 7919) % 251)
    const z = await JSZip.loadAsync(await zipar({ a: dados }))
    const b = unzipBudget(dados.length)
    expect(await readEntry(z.file('a'), b)).toEqual(dados)
    expect(b.left).toBe(0)
  })
  test('um byte a mais recusa-se, e vários ficheiros contam juntos', async () => {
    const z = await JSZip.loadAsync(
      await zipar({ a: new Uint8Array(60_000), b: new Uint8Array(60_000) }),
    )
    const b = unzipBudget(119_999)
    await readEntry(z.file('a'), b)
    await expect(readEntry(z.file('b'), b)).rejects.toMatchObject({ code: 'import.zip-too-large' })
  })
  test('área: um KML enorme num arquivo pequeno recusa-se, também num ZIP dentro de outro', async () => {
    const bomba = await zipar({ 'doc.kml': grande })
    expect(bomba.length).toBeLessThan(MB)
    await expect(readArchive(ficheiro(bomba), { maxBytes })).rejects.toMatchObject({
      code: 'import.zip-too-large',
      params: { max: UNZIPPED_MB },
    })
    const dentro = await zipar({ 'area.zip': bomba })
    await expect(readArchive(ficheiro(dentro), { maxBytes })).rejects.toMatchObject({
      code: 'import.zip-too-large',
    })
  })
  test('missão WPML: o mesmo limite', async () => {
    const kmz = await zipar({ 'wpmz/waylines.wpml': grande })
    await expect(parseWpmlKmz(kmz, maxBytes)).rejects.toMatchObject({
      code: 'import.zip-too-large',
    })
  })
})
