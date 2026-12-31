// A ajuda da aplicação: os tópicos são os mesmos nas duas línguas, o «Ver
// também» só aponta para tópicos que existem, e a pesquisa encontra as
// ferramentas pelos nomes que a interface lhes dá.
import { describe, expect, it } from 'vitest'
import { searchTerms } from '../../src/utils/textSearch.js'
import { bodyText, hitsOf, leavesOf } from '../../src/components/help/search.jsx'
import { SEE_ALSO } from '../../src/components/help/seeAlso.js'
import { topicsEn } from '../../src/components/help/topicsEn.jsx'
import { topicsPt } from '../../src/components/help/topicsPt.jsx'

const props = { onShowDisclaimer: () => {}, t: (/** @type {string} */ k) => k }
const pt = topicsPt(props)
const en = topicsEn(props)
const shape = (topics) => topics.map((x) => (x.children ? [x.id, shape(x.children)] : x.id))
const hits = (topics, query) => {
  const leaves = leavesOf(topics)
  return [
    ...hitsOf(
      searchTerms(query),
      leaves,
      new Map(leaves.map((x) => [x.id, bodyText(x.body)])),
    ).keys(),
  ]
}

describe('tópicos da ajuda', () => {
  it('são os mesmos, pela mesma ordem, em português e em inglês', () => {
    expect(shape(en)).toEqual(shape(pt))
    const ids = leavesOf(pt).map((x) => x.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('«Ver também» só liga tópicos que existem', () => {
    const ids = new Set(leavesOf(pt).map((x) => x.id))
    for (const [from, to] of Object.entries(SEE_ALSO)) {
      expect(ids.has(from), from).toBe(true)
      for (const id of to) {
        expect(ids.has(id), `${from} -> ${id}`).toBe(true)
        expect(id).not.toBe(from)
      }
    }
  })

  it.each([
    ['régua', 'ruler', 'prender'],
    ['camadas de referência', 'reference layers', 'prender'],
    ['azimute', 'azimuth', 'medidas'],
    ['PT-TM06', 'PT-TM06', 'medidas'],
    ['45°', '45°', 'medidas'],
    ['pelo centro', 'by the centre', 'desenhar'],
    ['rodar', 'rotate', 'editar'],
    ['alinhar com um lado', 'align with a side', 'editar'],
    ['importar zonas', 'import zones', 'zonas'],
    ['não sobrevoar', 'no overflight', 'zonas'],
    ['fora da área', 'outside the area', 'zonas'],
    ['não sobrevoar', 'no overflight', 'transito'],
    ['Ctrl+Y', 'Ctrl+Y', 'teclas'],
    ['refazer', 'redo', 'editar'],
    ['calibração', 'calibration', 'tipo-geofisica'],
    ['capitania', 'harbour office', 'espaco-aereo'],
    ['NOTAM', 'NOTAM', 'espaco-aereo'],
  ])('a pesquisa de «%s» / “%s” chega ao tópico %s', (termPt, termEn, id) => {
    expect(hits(pt, termPt)).toContain(id)
    expect(hits(en, termEn)).toContain(id)
  })

  it('«rth» dá só as acções de segurança e o que mudou', () => {
    for (const topics of [pt, en]) expect(hits(topics, 'rth')).toEqual(['seguranca', 'mudou'])
  })
})
