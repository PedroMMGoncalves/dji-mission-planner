import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { zoneHeights, zoneMessage, zoneWhen } from '../../src/i18n/airspace.js'
import { translate } from '../../src/i18n.jsx'
import { contactOf } from '../../src/data/autoridades.js'
import { onlyAan, readAanCopy, readAanPage } from '../../src/mission/airspace/aan.js'
import { aanIsMissing, pointFootprint, zonesAt } from '../../src/mission/airspace/check.js'
import { airspaceItems } from '../../src/mission/airspace/preflightItems.js'

// A tabela tal como a AAN a publicava a 31 de Dezembro de 2026.
const PAGINA = readFileSync(new URL('../fixtures/aan-restricoes.html', import.meta.url), 'utf8')
const AT = '2026-12-31T14:00:00.000Z'
const NOW = Date.parse(AT)
const lida = readAanPage(PAGINA, AT)
const de = (nome) => lida.zones.find((z) => z.name.pt.startsWith(nome))

const linha = (o = {}) => {
  const c = {
    evento: 'EVENTO SOCIAL',
    local: 'ÉVORA',
    texto:
      'COORDENADAS: 383500N 0075500W - 383500N 0075400W - 383400N 0075400W. DO SOLO A 1000 PÉS AGL',
    kmz: '',
    de: '01JUL27 10:00',
    a: '01JUL27 12:00',
    notam: 'A1/27',
    ...o,
  }
  return `<tr>${Object.values(c)
    .map((x) => `<td>${x}</td>`)
    .join('')}</tr>`
}
const tabela = (...linhas) =>
  readAanPage(
    `<table><tr><td>Vigência</td></tr><tr><td>Início</td><td>Fim</td><td>NOTAM</td></tr>${linhas.join('')}</table>`,
    AT,
  )

describe('a página da AAN', () => {
  test('lêem-se as doze interdições, sem nenhuma por ler', () => {
    expect(lida.unread).toEqual([])
    expect(lida.zones).toHaveLength(12)
    expect(readAanCopy(JSON.parse(JSON.stringify(lida)))).toEqual(lida)
  })
  test('um círculo, com o raio em milhas e a altura acima do mar', () => {
    expect(de('Mirandela')).toMatchObject({
      circle: { center: [-7.09389, 41.4975], radiusM: 15742 },
      name: { pt: 'Mirandela, reserva temporária' },
      type: 'conditional',
      upperM: 2286,
      ref: 'AMSL',
      // só a data: vale até ao fim do dia
      periods: [{ from: '2025-03-15T00:00:00.000Z', to: '2027-01-01T00:00:00.000Z' }],
    })
  })
  test('um contorno, no sítio certo e fechado', () => {
    const z = de('Lisboa')
    expect(z).toMatchObject({ type: 'prohibited', upperM: 305, ref: 'AGL' })
    const anel = z.areas[0][0]
    expect(anel.at(-1)).toEqual(anel[0])
    expect(anel[0]).toEqual([-9.15722, 38.71806])
    expect(zonesAt(pointFootprint([-9.14, 38.71]), [z], { now: NOW })).toHaveLength(1)
    expect(zonesAt(pointFootprint([-9.3, 38.71]), [z], { now: NOW })).toHaveLength(0)
  })
  test('dois períodos na mesma linha, e uma altura que não vem dita', () => {
    const z = de('Coimbra')
    expect(z.periods).toEqual([
      { from: '2026-12-30T18:00:00.000Z', to: '2026-12-31T05:00:00.000Z' },
      { from: '2026-12-31T18:00:00.000Z', to: '2027-01-01T09:00:00.000Z' },
    ])
    expect(z.upperM).toBe(null)
    const t = (k, v) => translate('pt', k, v)
    // a que já começou diz até quando; a que está por começar, as duas datas
    expect(zoneWhen(t, de('Lousã'), 'pt', NOW)).toMatch(/^Em vigor até /)
    expect(zoneWhen(t, de('Lisboa'), 'pt', NOW)).toMatch(/^De .* a /)
    // uma reserva não proíbe, e não se diz que proíbe
    expect(zoneMessage(t, de('Lousã'), 'pt')).toBe(
      'Espaço aéreo reservado (combate a incêndios): confirme com a AAN se pode voar.',
    )
    expect(lida.zones.filter((x) => x.type === 'prohibited')).toHaveLength(9)
    expect(zoneHeights(t, z)).toBe('A altura não vem indicada: conte desde o solo.')
    expect(zoneMessage(t, z, 'pt')).toContain('Interdição temporária (')
    expect(contactOf(z)).toMatchObject({ email: 'ala.imagens.aereas@aan.gov.pt' })
  })
  test('no Verão conta a hora a mais: a página não diz se é UTC ou de Lisboa', () => {
    expect(tabela(linha()).zones[0].periods).toEqual([
      { from: '2027-07-01T09:00:00.000Z', to: '2027-07-01T12:00:00.000Z' },
    ])
  })
  test.each([
    ['sem coordenadas', { texto: 'NA CIDADE' }],
    ['só dois pontos', { texto: '383500N 0075500W - 383500N 0075400W' }],
    [
      'um ponto pela metade',
      { texto: '383500N 0075500W - 383500N 0075400W - 383400N 0075400W - 383300N' },
    ],
    ['longe de Portugal', { texto: '583500N 0075500W - 583500N 0075400W - 583400N 0075400W' }],
    ['sem datas', { de: '', a: '' }],
    ['mês desconhecido', { de: '01XXX27 10:00' }],
    ['data com mais texto', { a: '01JUL27 12:00 OU ATÉ AVISO' }],
    ['fim antes do princípio', { a: '01JUN27 12:00' }],
  ])('uma linha que não se percebe diz-se pelo nome: %s', (_, o) => {
    expect(tabela(linha(o))).toMatchObject({ zones: [], unread: ['Évora'] })
  })
  test('outra página, ou outra tabela, é um erro e não uma lista vazia', () => {
    expect(() => readAanPage('<html>manutenção</html>', AT)).toThrow(/falta a tabela/)
    expect(() => readAanPage('<table><tr><td>Vigência NOTAM x</td></tr></table>', AT)).toThrow(
      /outro formato/,
    )
    // um comentário por fechar esconde a tabela: erro, e não meia lista
    expect(() => readAanPage(`<!-- ${PAGINA.replaceAll('-->', '')}`, AT)).toThrow(/falta a tabela/)
    expect(readAanCopy({ v: 9 })).toBe(null)
    expect(readAanCopy({ ...lida, zones: [{ id: 'x' }] })).toBe(null)
  })
})

describe('juntar às zonas da ANAC', () => {
  test('não repete as que a ANAC já traz, pelo número do NOTAM', () => {
    const anac = [
      { group: 'notam', notam: 'LPPC A7002/26' },
      { group: 'nature', notam: undefined },
    ]
    const so = onlyAan(/** @type {any} */ (anac), lida)
    expect(so).toHaveLength(11)
    expect(so.some((z) => z.name.pt.startsWith('Aveiro'))).toBe(false)
    expect(onlyAan([], null)).toEqual([])
  })
  test('o preflight diz quando a lista falta, é antiga ou tem linhas por ler', () => {
    const copy = { v: 1, at: AT, zones: [] }
    const found = { zones: [], capitanias: [] }
    const diz = { zone: () => ({}), coast: () => ({}), when: () => '' }
    const codigos = (aan, c = copy) =>
      airspaceItems(
        /** @type {any} */ (found),
        { status: 'ok', copy: c, aan, now: NOW },
        /** @type {any} */ (diz),
      ).map((i) => i.code)
    expect(codigos(lida)).toEqual([])
    expect(codigos(undefined)).toEqual([])
    expect(codigos(null)).toEqual(['airspace-aan'])
    expect(codigos({ ...lida, at: '2026-12-31T07:00:00Z' })).toEqual(['airspace-aan'])
    expect(codigos({ ...lida, unread: ['Évora'] })).toEqual(['airspace-aan-unread'])
    expect(aanIsMissing(lida, NOW)).toBe(false)
  })
})
