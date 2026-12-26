/**
 * Importação de áreas, linhas e missões, e pontos de controlo, na fronteira
 * (#223, src/mission/limits/imports.js).
 */
import JSZip from 'jszip'
import * as turf from '@turf/turf'
import { DOMParser as XmlDomParser } from '@xmldom/xmldom'
import { describe, expect, test } from 'vitest'
import { planGcps, suggestedGcpCount } from '../../src/utils/gcp.js'
import { looksProjected, simplifyRingIfNeeded } from '../../src/utils/importArea.js'
import { pickLine } from '../../src/utils/importLine.js'
import { parseWpmlKmz } from '../../src/utils/importWpml.js'
import { codigo, em, paraM, rect } from '../lib/limiares.mjs'

globalThis.DOMParser = class extends XmlDomParser {
  constructor() {
    super({ onError: () => {} })
  }
}

/** Um zig-zag de `n` pontos a cada 10 m, com dentes de `h` metros. */
const dentes = (n, h) => Array.from({ length: n }, (_, i) => em(i * 10, i % 2 ? h : 0))

describe('contorno da área', () => {
  /** Um círculo de `n` vértices com 5 m de dente, para a simplificação ter trabalho. */
  const contorno = (n, dente = 0.5) =>
    Array.from({ length: n }, (_, i) => {
      const a = (2 * Math.PI * i) / n
      const r = 1000 + (i % 2 ? dente : 0)
      return em(r * Math.cos(a), r * Math.sin(a))
    })
  test('MAX_VERTICES: até 400 vértices fica como veio', () => {
    const cheio = contorno(400)
    expect(simplifyRingIfNeeded(cheio)).toBe(cheio)
    const denso = contorno(401)
    const s = simplifyRingIfNeeded(denso)
    expect(s).not.toBe(denso)
    expect(s.length).toBeLessThanOrEqual(400)
  })
  test('SIMPLIFY_FIRST_DEG: a primeira tolerância é 1e-5° (~1 m)', () => {
    const recto = [em(0, 0), ...dentes(401, 0).slice(1), em(4000, 500)]
    // um vértice a 0,95e-5° da recta sai; a 1,05e-5° fica (com os vizinhos)
    const com = (deg) => {
      const r = recto.map((p) => [...p])
      r[200] = [r[200][0], r[200][1] - deg]
      return simplifyRingIfNeeded(r).length
    }
    expect(com(1.05e-5)).toBeGreaterThan(com(0.95e-5))
  })
  test('SIMPLIFY_ROUNDS: oito voltas, até 128e-5°, e depois fica com o que tiver', () => {
    // dentes entre a tolerância da oitava volta (128e-5°, ~142 m) e a da nona
    const alto = (m) => {
      const cima = Array.from({ length: 450 }, (_, i) => em(i * 300, i % 2 ? m : 0))
      return simplifyRingIfNeeded([...cima, em(449 * 300, -9000), em(0, -9000)]).length
    }
    expect(alto(120)).toBeLessThanOrEqual(400)
    expect(alto(200)).toBeGreaterThan(400)
  })
  test('MAX_SPAN_DEG: mais de 2° de lado não são graus', () => {
    const lado = (d) => [
      [-9, 38],
      [-9 + d, 38],
      [-9, 38.1],
    ]
    expect(looksProjected(lado(1.99))).toBe(false)
    expect(looksProjected(lado(2.01))).toBe(true)
  })
})

describe('linha do corredor e da fachada', () => {
  const ler = (n, h) => pickLine([dentes(n, h)])
  test('MAX_LINE_VERTICES: até 400 vértices não se simplifica', () => {
    expect(ler(400, 0.1).simplified).toBeNull()
    expect(ler(401, 0.1).simplified).not.toBeNull()
  })
  test('LINE_TOLERANCES_M: 0,25, 0,5 e 1 m, a primeira que chegue', () => {
    const tolerancia = (h) => ler(500, h).simplified?.m
    expect(tolerancia(0.24)).toBe(0.25)
    expect(tolerancia(0.4)).toBe(0.5)
    expect(tolerancia(0.9)).toBe(1)
  })
  test('LINE_VERTICES_LIMIT: o que sobra não pode passar de 1000', () => {
    expect(codigo(() => ler(1000, 5))).toBeNull()
    expect(codigo(() => ler(1001, 5))).toBe('import.line-too-dense')
  })
})

describe('área de uma missão importada', () => {
  const kmz = async (pontos) => {
    const zip = new JSZip()
    zip.file(
      'wpmz/waylines.wpml',
      `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2" xmlns:wpml="http://www.dji.com/wpmz/1.0.2"><Document><Folder>${pontos
        .map(
          (p, i) =>
            `<Placemark><Point><coordinates>${p.join(',')}</coordinates></Point><wpml:index>${i}</wpml:index><wpml:executeHeight>50</wpml:executeHeight></Placemark>`,
        )
        .join('')}</Folder></Document></kml>`,
    )
    return parseWpmlKmz(await zip.generateAsync({ type: 'uint8array' }))
  }
  test('MIN_HULL_BBOX_RATIO: uma lâmina com menos de 5 % da caixa passa a rectângulo', async () => {
    // triângulo de vértices (0,0), (1000,1000) e um ponto a d da diagonal:
    // a área é metade da base vezes a altura
    const fino = (frac) => [em(0, 0), em(1000, 1000), em(500 + 1000 * frac, 500 - 1000 * frac)]
    expect((await kmz(fino(0.051))).ring).toHaveLength(3)
    expect((await kmz(fino(0.049))).ring).toHaveLength(4)
  })
  test('RECT_MARGIN_M: o rectângulo de recurso tem 20 m de folga', async () => {
    const { ring } = await kmz([em(0, 0), em(50, 0), em(100, 0)])
    const m = ring.map(paraM)
    expect(Math.min(...m.map((p) => p[0]))).toBeCloseTo(-20, 1)
    expect(Math.max(...m.map((p) => p[0]))).toBeCloseTo(120, 1)
    expect(Math.min(...m.map((p) => p[1]))).toBeCloseTo(-20, 1)
    expect(Math.max(...m.map((p) => p[1]))).toBeCloseTo(20, 1)
  })
})

describe('pontos de controlo', () => {
  test('GCP_COUNT e GCP_HA_PER_EXTRA: 5, mais um por cada 5 ha, até 25', () => {
    expect(suggestedGcpCount(0)).toBe(5)
    expect(suggestedGcpCount(4.99)).toBe(5)
    expect(suggestedGcpCount(5)).toBe(6)
    expect(suggestedGcpCount(99.9)).toBe(24)
    expect(suggestedGcpCount(100)).toBe(25)
    expect(suggestedGcpCount(105)).toBe(25)
  })

  const aoBordo = (ring, p) =>
    turf.pointToLineDistance(turf.point(p), turf.lineString([...ring, ring[0]]), {
      units: 'meters',
    })
  const recuo = (lado) => {
    const ring = rect(0, 0, lado, lado)
    return Math.min(...planGcps(ring, 9).map((g) => aoBordo(ring, g.point)))
  }
  test('MIN_INSET_M e INSET_FRACTION: recuo de 15 m, ou 3 % da raiz da área', () => {
    // os alvos dos cantos recuam na diagonal: ficam a recuo/√2 de cada lado.
    // Os 3 % igualam os 15 m num lado de 500 m
    expect(recuo(400) * Math.SQRT2).toBeCloseTo(15, 0)
    expect(recuo(490) * Math.SQRT2).toBeCloseTo(15, 0)
    expect(recuo(1000) * Math.SQRT2).toBeGreaterThan(28)
  })
  test('MIN_SEPARATION_M: nenhum alvo a menos de 10 m de outro', () => {
    const distancias = (lado) => {
      const g = planGcps(rect(0, 0, lado, lado), 200).map((x) => x.point)
      let m = Infinity
      for (let i = 0; i < g.length; i++)
        for (let j = 0; j < i; j++) m = Math.min(m, turf.distance(g[i], g[j], { units: 'meters' }))
      return { n: g.length, m }
    }
    // com mais pedidos do que lugares, pára-se mesmo acima dos 10 m
    const d = distancias(200)
    expect(d.n).toBeLessThan(200)
    expect(d.m).toBeGreaterThan(10)
    expect(d.m).toBeLessThan(11)
  })
})
