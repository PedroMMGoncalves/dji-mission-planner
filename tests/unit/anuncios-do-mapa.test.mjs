/** O que o leitor de ecrã ouve das edições no mapa (src/hooks/useMapStatus.js). */
import { describe, expect, test } from 'vitest'
import { translate } from '../../src/i18n.jsx'
import { mapStatus } from '../../src/hooks/useMapStatus.js'
import { coordTexts } from '../../src/mission/coordinates.js'
import { rect } from '../lib/limiares.mjs'

const ring = rect(0, 0, 400, 300)
const diz = (lang, kind, o = {}) =>
  mapStatus(kind, {
    ring,
    selected: null,
    zoneNumber: null,
    system: 'pttm06',
    t: (k, v) => translate(lang, k, v),
    ...o,
  })

describe('o que se anuncia', () => {
  test('a area acabada, com os vertices e os hectares', () => {
    expect(diz('pt', 'done')).toMatch(/^Área concluída: 4 vértices, 1[12]\.\d\d ha\.$/)
    expect(diz('en', 'done')).toMatch(/^Area finished: 4 vertices, 1[12]\.\d\d ha\.$/)
  })

  test('um vertice, da area ou de uma zona, com as coordenadas do sistema escolhido', () => {
    const selected = { zone: null, index: 1, point: ring[1] }
    const [x, y] = coordTexts(ring[1], 'pttm06')
    expect(diz('pt', 'vertex', { selected })).toBe(`Vértice 2 da área: M ${x} m, P ${y} m.`)
    const [lon, lat] = coordTexts(ring[1], 'wgs84')
    expect(
      diz('en', 'vertex', {
        selected: { ...selected, zone: 0 },
        zoneNumber: 3,
        system: 'wgs84',
      }),
    ).toBe(`Zone Z3 vertex 2: longitude ${lon}°, latitude ${lat}°.`)
  })

  test('a area movida e rodada', () => {
    expect(diz('pt', 'move')).toMatch(/^Área movida\. Centro: M -?\d+\.\d\d m, P -?\d+\.\d\d m\.$/)
    expect(diz('pt', 'turn')).toMatch(/^Área rodada\. O primeiro lado fica a (90|270)\.0°\.$/)
  })

  test('sem vertice nem area nao se diz nada', () => {
    expect(diz('pt', 'vertex')).toBe('')
    expect(diz('pt', 'done', { ring: null })).toBe('')
  })
})
