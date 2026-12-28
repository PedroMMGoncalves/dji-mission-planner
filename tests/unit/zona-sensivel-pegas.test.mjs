/**
 * O espaço da zona sensível de cada pega no mapa (#280): dois vértices próximos
 * dividem-no ao meio, e nenhum tapa um ponto intermédio.
 *
 * O que NÃO se verifica aqui: o tamanho e o centro no ecrã (index.css), que se vêem em
 * tests/e2e/cenarios/pegas-ao-toque.mjs.
 */
import { describe, expect, test, vi } from 'vitest'

vi.mock('leaflet', () => ({ default: {} }))
const { freeSpot, hitRooms, shareAreaHit, shareHits } =
  await import('../../src/components/map/handleHits.js')

const v = (x, y = 0) => ({ x, y, mid: false })
const m = (x, y = 0) => ({ x, y, mid: true })

describe('hitRooms', () => {
  test('sozinho, todo o espaço; dois vértices, metade do caminho', () => {
    expect(hitRooms([v(0)])).toEqual([Infinity])
    expect(hitRooms([v(0), v(18), v(100)])).toEqual([9, 9, 41])
  })
  test('nunca menos do que o ponto que se vê', () => {
    expect(hitRooms([v(0), v(4)])).toEqual([6, 6])
  })
  test('um vértice não tapa o ponto intermédio de um lado curto, que não o encolhe', () => {
    expect(hitRooms([v(0), m(12), v(24)])).toEqual([7, Infinity, 7])
    expect(hitRooms([m(0), m(20)])).toEqual([10, 10])
  })
})

/** Uma pega de mentira, e o `--room` que lhe puseram. */
const pega = (x) => {
  const room = []
  const fora = []
  return {
    room,
    fora,
    getElement: () => ({ style: { setProperty: (k, val) => room.push(`${k} ${val}`) } }),
    getLatLng: () => x,
    once: (_, f) => fora.push(f),
  }
}

test('shareHits: reparte agora e a cada zoom, até as pegas saírem do mapa', () => {
  const ouvintes = new Set()
  let zoom = 1
  const map = {
    latLngToLayerPoint: (x) => ({ x: x * zoom, y: 0 }),
    on: (_, f) => ouvintes.add(f),
    off: (_, f) => ouvintes.delete(f),
  }
  shareHits(map, [])
  expect(ouvintes.size).toBe(0)
  const [a, b] = [pega(0), pega(30)]
  shareHits(map, [
    { marker: a, mid: false },
    { marker: b, mid: true },
  ])
  zoom = 2
  for (const f of ouvintes) f()
  expect(a.room).toEqual(['--room 25.0px', '--room 55.0px'])
  expect(b.room).toEqual(['--room 99px', '--room 99px'])
  a.fora.forEach((f) => f())
  expect(ouvintes.size).toBe(0)
})

test('shareAreaHit: pára antes do vértice mais próximo, e nunca é menor do que a pega', () => {
  const p = pega(0)
  shareAreaHit(p, [v(25), v(80)], v(0), 13)
  shareAreaHit(p, [v(10)], v(0), 13)
  shareAreaHit(p, [], v(0), 13)
  expect(p.room).toEqual(['--room 19.0px', '--room 13.0px', '--room 99px'])
})

describe('freeSpot: o sítio de uma pega', () => {
  const sitios = [v(0), v(40), v(-40)]
  const perto = (x, apart = 19) => ({ x, y: 0, apart })
  test('o primeiro em que não tapa um vértice', () => {
    expect(freeSpot(sitios, [])).toBe(sitios[0])
    expect(freeSpot(sitios, [perto(19)])).toBe(sitios[0])
    expect(freeSpot(sitios, [perto(10)])).toBe(sitios[1])
    expect(freeSpot(sitios, [perto(10), perto(50)])).toBe(sitios[2])
  })
  test('com todos tapados, o que fica mais longe', () => {
    expect(freeSpot(sitios, [perto(3), perto(45), perto(-52)])).toBe(sitios[2])
  })
})
