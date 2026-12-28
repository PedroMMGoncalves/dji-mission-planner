/** O que se vê do mapa entre o que flutua por cima dele (src/utils/mapFit.js). */
import { describe, expect, test } from 'vitest'
import { pointClear, wayOut } from '../../src/utils/mapFit.js'

const MAPA = { x: 600, y: 700 }
const BARRA = { min: { x: 20, y: 540 }, max: { x: 580, y: 640 } }
const COLUNA = { min: { x: 300, y: 70 }, max: { x: 590, y: 210 } }

describe('um ponto a vista', () => {
  test.each([
    ['ao meio', { x: 300, y: 400 }, true],
    ['por baixo da barra', { x: 300, y: 600 }, false],
    ['colado a barra', { x: 300, y: 530 }, false],
    ['fora do mapa', { x: 300, y: 720 }, false],
    ['na borda', { x: 5, y: 400 }, false],
  ])('%s', (_, p, sim) => expect(pointClear(p, [BARRA, COLUNA], MAPA)).toBe(sim))

  test('o que ja se ve nao se mexe; o tapado sai pelo caminho mais curto', () => {
    expect(wayOut({ x: 300, y: 400 }, [BARRA], MAPA)).toBeNull()
    const [dx, dy] = wayOut({ x: 300, y: 560 }, [BARRA, COLUNA], MAPA)
    const at = { x: 300 - dx, y: 560 - dy }
    expect(pointClear(at, [BARRA, COLUNA], MAPA, 40)).toBe(true)
    expect(at.y).toBeLessThan(BARRA.min.y)
    expect(Math.hypot(dx, dy)).toBeLessThan(100)
  })

  test('sem sitio nenhum livre, fica onde esta', () => {
    const tudo = { min: { x: 0, y: 0 }, max: MAPA }
    expect(wayOut({ x: 300, y: 300 }, [tudo], MAPA)).toBeNull()
  })
})
