/**
 * Um vértice nunca fica a menos de 0,5 m do do lado (SAME_POINT_M): escrito, a caixa já
 * recusava; arrastado, com as setas ou posto num lado, ficava a 0,46 m. E o .zip que o
 * shpjs não lê diz-se por palavras, nos três sítios que o aceitam.
 */
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { parseAreaFile } from '../../src/utils/importArea.js'
import { parseLineFile } from '../../src/utils/importLine.js'
import { parseReferenceFile } from '../../src/utils/importReference.js'
import { em, rect } from '../lib/limiares.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

const AREA = rect(0, 0, 400, 300)
const ZONA = rect(100, 100, 50, 50)

describe('um vertice largado em cima de outro', () => {
  let s
  beforeEach(async () => {
    s = await abrirSessao()
    await s.abrir({ version: 2, ring: AREA, holes: [ZONA], areaOrigin: 'draw' })
  })
  afterEach(() => s.fechar())
  const nota = () => s.geom.zones.zoneNote?.items[0]
  const mexe = (zone, i, p) => s.act(() => s.geom.zones.moveVertex(zone, i, p))

  test('na area e numa zona: a 0,46 m recusa-se e fica como estava; a 0,6 m entra', async () => {
    await mexe(null, 1, em(400, 299.54))
    expect(nota()).toMatchObject({ code: 'same-point', vars: { m: 0.5 } })
    expect(s.geom.ring).toEqual(AREA)
    await mexe(0, 1, em(150, 149.54))
    expect(nota()?.code).toBe('same-point')
    expect(s.geom.holes).toEqual([ZONA])
    await mexe(null, 1, em(400, 299.4))
    expect(nota()).toBeUndefined()
    expect(s.geom.ring[1]).toEqual(em(400, 299.4))
  })

  test('o primeiro e o ultimo tambem sao vizinhos, e um vertice novo conta', async () => {
    await mexe(null, 0, em(0, 299.7))
    expect(nota()?.code).toBe('same-point')
    await s.act(() => s.geom.zones.insertVertex(null, 1, em(0.3, 0)))
    expect([nota()?.code, s.geom.ring.length]).toEqual(['same-point', 4])
  })

  test('um projecto que ja os traga juntos corrige-se', async () => {
    const juntos = [...AREA.slice(0, 1), em(0.2, 0), ...AREA.slice(1)]
    await s.abrir({ version: 2, ring: juntos, areaOrigin: 'draw' })
    await mexe(null, 1, em(0.4, 0))
    expect(s.geom.ring[1]).toEqual(em(0.4, 0))
  })
})

describe('um .zip que nao se le', () => {
  const estragado = new File([new Uint8Array([80, 75, 3, 4, 1, 2, 3])], 'x.zip')
  const semShp = new File([readFileSync('tests/unit/vertice-em-cima-de-outro.test.mjs')], 'y.zip')

  test.each([
    ['area', parseAreaFile],
    ['linha', parseLineFile],
    ['camada de referencia', parseReferenceFile],
  ])('%s: diz o que fazer, e nao o erro do shpjs', async (_, ler) => {
    for (const f of [estragado, semShp])
      await expect(ler(f)).rejects.toMatchObject({
        code: 'import.zip-unreadable',
        message: expect.stringContaining('Volte a exportá-lo do SIG'),
      })
  })
})
