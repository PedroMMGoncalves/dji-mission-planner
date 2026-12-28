/**
 * Com voos fixos, um voo novo fica num só pedaço do que falta: não tem linhas de um lado e
 * do outro do chão já voado, nem o atravessa para ir de umas às outras. Medido nos KMZ.
 */
import { describe, expect, test } from 'vitest'
import { aMeioDaCampanha, atravessa } from '../lib/medir-voos-fixos.mjs'

describe('um voo novo não atravessa o chão voado', () => {
  test.each([
    ['Área máx., câmara', { modo: 'area', camara: true }, [34, 35, 38, 43, 51]],
    ['Linhas, câmara', { modo: 'lines', camara: true }, [1, 10, 11, 20]],
    ['Blocos, câmara', { modo: 'blocks', camara: true }, [31, 8, 12]],
    ['Linhas, magnetómetro', { modo: 'lines' }, [47, 49, 53, 55, 59]],
    ['Blocos, magnetómetro', { modo: 'blocks' }, [6, 13, 35]],
  ])('%s', async (_, o, sementes) => {
    for (const semente of sementes) {
      const { novos, voadas } = await aMeioDaCampanha(semente, o)
      for (const v of novos)
        expect(atravessa(v, voadas), `semente ${semente}, ${v.rotulo}`).toBeLessThan(20)
    }
  })
})

test.each([57, 229])('semente %i: com ligações compridas cabe no tempo útil', async (semente) => {
  const { m } = (await aMeioDaCampanha(semente, { modo: 'blocks', camara: true })).depois
  for (const b of m.blocks.filter((q) => !q.fixed))
    expect(b.timeS, `voo ${b.id}`).toBeLessThanOrEqual(m.usableS)
})
