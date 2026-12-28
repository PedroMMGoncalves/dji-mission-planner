/**
 * Nomes de missão compridos ou noutro alfabeto (src/mission/missionName.js, safeFileStem) e
 * contornos com dezenas de milhares de vértices (src/utils/importArea.js).
 */
import * as turf from '@turf/turf'
import { describe, expect, it, vi } from 'vitest'
import { checklistStorageKey } from '../../src/data/checklistStore.js'
import { importAreaFile } from '../../src/hooks/areaGeometry/importFile.js'
import { isFlat } from '../../src/mission/importCheck.js'
import { limitName, MISSION_NAME_MAX } from '../../src/mission/missionName.js'
import { normalizeProject } from '../../src/mission/project.js'
import { coveringRing } from '../../src/mission/zoneImport.js'
import { safeFileStem } from '../../src/utils/exporters.js'
import { furthestFrom, parseAreaFile, simplifyRing } from '../../src/utils/importArea.js'
import { distToRing } from '../../src/mission/cellSight.js'
import { M_PER_DEG_LAT, metersPerDegLonSafe } from '../../src/utils/units.js'
import { expectFast } from '../lib/perf.mjs'

/** Um contorno redondo com um recorte fino, de `n` vértices. */
const redondo = (n, r = 0.01, [lon, lat] = [-8.42, 38.05]) =>
  Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n
    const k = r * (1 + 0.05 * Math.sin(9 * a) + 0.0005 * Math.sin(5000 * a))
    return [lon + k * Math.cos(a), lat + k * Math.sin(a)]
  })
const fechado = (r) => [...r, r[0]]
const ficheiro = (...aneis) =>
  new File([JSON.stringify({ type: 'Polygon', coordinates: aneis.map(fechado) })], 'grande.geojson')

describe('contornos com muitos vértices', () => {
  it('100 000 importam-se sem parar a página', async () => {
    const f = ficheiro(redondo(100000), redondo(5000, 0.002))
    const aplica = vi.fn()
    const t0 = performance.now()
    await importAreaFile({
      file: f,
      setImportError: (e) => expect(e).toBeNull(),
      setImportWarning: () => {},
      applyImportedRing: aplica,
      onImportedMission: null,
      importedChange: null,
      editHistoryRef: { current: [] },
      setImportState: () => {},
    })
    const lido = aplica.mock.calls[0][0]
    expect(simplifyRing(lido.ring).simplified.to).toBeLessThanOrEqual(400)
    expect(lido.holes).toHaveLength(1)
    coveringRing(lido.ring)
    expectFast(performance.now() - t0, 3000)
  })

  it('o desvio dito é o de medir cada vértice a todos os troços', () => {
    const ring = redondo(3000)
    const { ring: kept, simplified } = simplifyRing(ring)
    const kx = metersPerDegLonSafe(ring[0][1])
    const flat = (p) => [(p[0] - ring[0][0]) * kx, (p[1] - ring[0][1]) * M_PER_DEG_LAT]
    const edges = kept.map(flat)
    const m = Math.max(...ring.map((p) => distToRing(flat(p), edges)))
    expect(simplified.m).toBe(m)
    expect(furthestFrom(ring, kept)).toBe(m)
  })

  it('uma zona simplificada continua a cobrir todos os vértices do ficheiro', () => {
    const ring = redondo(3000, 0.001)
    const poly = turf.polygon([fechado(coveringRing(ring))])
    expect(ring.filter((p) => !turf.booleanPointInPolygon(p, poly))).toEqual([])
  })

  it('os buracos escolhem-se como num contorno pequeno: fora, encostado à borda, a atravessá-la', async () => {
    const ring = redondo(40000)
    // com um vértice na borda; e com os três, mas a passar por fora numa reentrância
    const encostado = [ring[0], [-8.419, 38.051], [-8.419, 38.049]]
    const atravessa = [ring[0], ring[8000], ring[18000]]
    const r = await parseAreaFile(
      ficheiro(ring, redondo(50, 0.001), redondo(50, 0.001, [-8.3, 38.05]), encostado, atravessa),
    )
    expect(r.holes.map((h) => h.length)).toEqual([50, 3])
  })

  it('muitos vértices em linha não têm área', () => {
    const linha = Array.from({ length: 5000 }, (_, i) => [-8.4 + i * 1e-6, 38])
    expect(isFlat(linha)).toBe(true)
    expect(isFlat(redondo(5000))).toBe(false)
  })
})

describe('o nome da missão', () => {
  it('cortado no campo é o que o projecto grava, com a mesma checklist', () => {
    const longo = `${'vale '.repeat(48)}x`
    const nome = limitName(longo)
    expect(nome).toHaveLength(MISSION_NAME_MAX)
    const gravado = normalizeProject({ version: 3, missionName: nome }).missionName
    expect(checklistStorageKey(gravado)).toBe(checklistStorageKey(nome))
    expect(limitName(gravado)).toBe(gravado)
    // sem partir um carácter de duas unidades
    expect(limitName('a'.repeat(199) + '𝒳b')).toBe('a'.repeat(199))
    expect(limitName('curto ')).toBe('curto ')
  })

  it('os ficheiros de nomes noutro alfabeto não se confundem', () => {
    const nomes = ['日本', '中国', 'Χίος', 'Σάμος', 'Москва', 'Mina 1 北', 'Mina 1 南', '٣', '٤']
    const stems = nomes.map(safeFileStem)
    expect(new Set(stems).size).toBe(nomes.length)
    for (const s of stems) expect(s).toMatch(/^[\w-]+$/)
    expect(safeFileStem('日本')).toMatch(/^missao-\w{6}$/)
    expect(safeFileStem('Mina 1 北')).toMatch(/^Mina-1-\w{6}$/)
  })

  it('os nomes em português ficam como estavam', () => {
    const casos = [
      ['Évora', 'Evora'],
      ['São João — 2.ª fase', 'Sao-Joao-2-fase'],
      ['n.º 3 (conclusão)', 'n-3-conclusao'],
      ['', 'missao'],
      ['???', 'missao'],
      ['Straße Øst', 'Strasse-Ost'],
    ]
    for (const [nome, stem] of casos) expect(safeFileStem(nome)).toBe(stem)
  })

  it('dois nomes compridos com o mesmo começo também não', () => {
    const [a, b] = ['norte', 'sul'].map((s) => safeFileStem(`${'x'.repeat(150)} ${s}`))
    expect(a).not.toBe(b)
    expect(a.length).toBeLessThanOrEqual(100)
  })
})
