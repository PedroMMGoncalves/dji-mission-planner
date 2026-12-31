/** Espaço aéreo (#323): a cópia da ANAC, as capitanias, o que toca a missão e o que se diz. */
import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import DICT, { translate } from '../../src/i18n.jsx'
import { labelPoint, placeLabels } from '../../src/components/airspace/labels.js'
import { contactOf } from '../../src/data/autoridades.js'
import { CAPITANIAS, capitaniaById, capitaniaUrl } from '../../src/data/capitanias.js'
import {
  capitaniaAction,
  capitaniaDetail,
  capitaniaSaid,
  zoneAction,
  zoneFit,
  zoneHeights,
  zoneMessage,
  zoneName,
  zoneSaid,
  zoneWhen,
} from '../../src/i18n/airspace.js'
import {
  compactCopy,
  fileTime,
  newest,
  readCopy,
  reviewed,
} from '../../src/mission/airspace/anac.js'
import {
  capitaniasAt,
  copyIsOld,
  footprintBox,
  heightLimitM,
  isTemporary,
  missionFootprint,
  pointFootprint,
  worstOf,
  zoneState,
  zonesAt,
} from '../../src/mission/airspace/check.js'
import { airspaceItems, missionAirspace } from '../../src/mission/airspace/preflightItems.js'
import { inAreas, touchesAreas } from '../../src/mission/airspace/shape.js'

const t = (k, v) => translate('pt', k, v)
const NOW = Date.parse('2026-12-31T12:00:00Z')
const lang2 = (pt, en = pt) => [
  { text: pt, lang: 'PT' },
  { text: en, lang: 'EN' },
]
const quadrado = (x, y, r) => [
  [x - r, y - r],
  [x + r, y - r],
  [x + r, y + r],
  [x - r, y + r],
  [x - r, y - r],
]
/** Uma zona como a ANAC a escreve. */
const feature = (props = {}, geometry = {}) => ({
  properties: {
    identifier: 'Z1',
    name: lang2('Zona um', 'Zone one'),
    type: 'PROHIBITED',
    reason: ['SENSITIVE'],
    message: lang2('Proibido', 'Forbidden'),
    zoneAuthority: [
      {
        name: lang2('ANAC - Autoridade Nacional da Aviação Civil'),
        email: 'x@anac.pt',
        phone: '+351 212 842 226',
        siteURL: 'https://www.anac.pt',
      },
    ],
    limitedApplicability: [],
    ...props,
  },
  geometry: {
    type: 'Polygon',
    coordinates: [quadrado(-8, 39, 0.01)],
    layer: { lower: 0, upper: 120, uom: 'm', lowerReference: 'AGL', upperReference: 'AGL' },
    ...geometry,
  },
})
const copia = (...f) => compactCopy({ features: f }, '2026-12-31T10:00:00Z', 1)
const zona = (...a) => copia(feature(...a)).zones[0]

describe('a cópia da ANAC', () => {
  test('lê a forma, a altura, o tipo e quem contactar', () => {
    const z = zona()
    expect(z).toMatchObject({
      id: 'Z1',
      name: { pt: 'Zona um', en: 'Zone one' },
      type: 'prohibited',
      group: 'air',
      lowerM: 0,
      upperM: 120,
      ref: 'AGL',
      by: [{ email: 'x@anac.pt', phone: '+351212842226', url: 'https://www.anac.pt' }],
    })
    expect(
      zona({}, { type: 'Point', coordinates: [-8, 39], extent: { radius: 500 } }).circle,
    ).toEqual({ center: [-8, 39], radiusM: 500 })
  })
  test('o grupo: NOTAM, natureza, militares e aviação', () => {
    expect(zona({ extendedProperties: { notam_inf: 'A1/26' } }).group).toBe('notam')
    expect(zona({ reason: ['NATURE'] }).group).toBe('nature')
    const aan = [{ name: lang2('Autoridade Aeronáutica Nacional') }]
    expect(zona({ zoneAuthority: aan }).group).toBe('military')
  })
  test('pés passam a metros, e um contacto que não é um endereço não passa', () => {
    const layer = {
      lower: 0,
      upper: 1000,
      uom: 'ft',
      lowerReference: 'AGL',
      upperReference: 'AMSL',
    }
    expect(zona({}, { layer })).toMatchObject({ upperM: 305, ref: 'AMSL' })
    const by = [{ name: lang2('X'), email: 'a b@c', siteURL: 'javascript:alert(1)' }]
    expect(zona({ zoneAuthority: by }).by).toEqual([{ name: { pt: 'X', en: 'X' } }])
  })
  test('falha inteira com uma zona que não percebe ou com poucas zonas', () => {
    expect(() => copia(feature(), feature({ type: 'NOVO' }))).toThrow(/tipo por tratar/)
    expect(() => copia(feature({}, { type: 'LineString' }))).toThrow(/geometria/)
    expect(() => compactCopy({ features: [feature()] }, '2026-12-31T10:00:00Z')).toThrow(
      /incompleto/,
    )
  })
  test('a aplicação só aceita uma cópia com a forma esperada', () => {
    const c = copia(feature())
    expect(readCopy(JSON.parse(JSON.stringify(c)))).toEqual(c)
    for (const mau of [null, {}, { ...c, v: 9 }, { ...c, at: 'ontem' }, { ...c, zones: [{}] }])
      expect(readCopy(mau)).toBeNull()
  })
  test('uma zona que cobre o país é uma nota, sem desenho', () => {
    const z = zona({}, { coordinates: [quadrado(-15, 38, 9)] })
    expect(z.national).toBe(true)
    expect(z.areas).toBeUndefined()
    expect(zonesAt(pointFootprint([-15, 38]), [z], { now: NOW })).toEqual([])
  })
})

describe('o que toca um ponto ou uma missão', () => {
  const z = zona()
  const comDatas = (from, to) =>
    zona({ limitedApplicability: [{ startDateTime: from, endDateTime: to }] })
  test('dentro, fora e no buraco', () => {
    const areas = [[quadrado(-8, 39, 0.02), quadrado(-8, 39, 0.005)]]
    expect(inAreas([-8.01, 39], areas)).toBe(true)
    expect(inAreas([-8, 39], areas)).toBe(false)
    expect(inAreas([-7.9, 39], areas)).toBe(false)
  })
  test('uma rota que atravessa a zona sem nenhum ponto lá dentro', () => {
    const passa = missionFootprint({
      routes: [
        [
          [-8.05, 39],
          [-7.95, 39],
        ],
      ],
    })
    expect(zonesAt(passa, [z], { now: NOW })).toEqual([z])
  })
  test('o salto entre dois voos não conta', () => {
    const voos = missionFootprint({
      routes: [
        [
          [-8.05, 39],
          [-8.04, 39],
        ],
        [
          [-7.95, 39],
          [-7.94, 39],
        ],
      ],
    })
    expect(zonesAt(voos, [z], { now: NOW })).toEqual([])
  })
  test('uma zona pequena dentro da área da missão, em polígono ou em círculo', () => {
    const area = missionFootprint({ ring: quadrado(-8, 39, 0.05) })
    const circulo = zona({}, { type: 'Point', coordinates: [-8, 39], extent: { radius: 50 } })
    expect(zonesAt(area, [z, circulo], { now: NOW })).toHaveLength(2)
  })
  test('a distância à orla conta em metros', () => {
    // 0,001° de latitude são 111 m
    const perto = pointFootprint([-8, 39.011])
    expect(touchesAreas(perto, z.areas, 100)).toBe(false)
    expect(touchesAreas(perto, z.areas, 120)).toBe(true)
  })
  test('as que já passaram não contam; as que vêm, sim', () => {
    const passada = comDatas('2026-12-01T00:00:00Z', '2026-12-02T00:00:00Z')
    const vem = comDatas('2027-01-10T00:00:00Z', '2027-01-11T00:00:00Z')
    expect([zoneState(passada, NOW), zoneState(vem, NOW), zoneState(z, NOW)]).toEqual([
      'past',
      'later',
      'now',
    ])
    expect(zonesAt(pointFootprint([-8, 39]), [passada, vem], { now: NOW })).toEqual([vem])
    expect(isTemporary(vem)).toBe(true)
    expect(isTemporary(comDatas('2016-01-01T00:00:00Z', '2027-12-31T00:00:00Z'))).toBe(false)
  })
  test('a hora de um ficheiro da ANAC, e a mais recente de duas cópias', () => {
    const at = (name, lastModified) => new Date(fileTime({ name, lastModified }, NOW)).toISOString()
    const nome = 'UASZoneVersion ED-318 30122026064521.json'
    // um telemóvel dá a hora de abertura: conta a do nome
    expect(at(nome, NOW)).toBe('2026-12-30T06:45:21.000Z')
    expect(at(nome, Date.parse('2026-12-29T00:00:00Z'))).toBe('2026-12-29T00:00:00.000Z')
    expect(at('zonas.json', Date.parse('2026-12-29T00:00:00Z'))).toBe('2026-12-29T00:00:00.000Z')
    expect(at('zonas.json', NOW + 9e9)).toBe(new Date(NOW).toISOString())
    const [a, b] = ['2026-12-30T00:00:00Z', '2026-12-31T00:00:00Z'].map((d) =>
      compactCopy({ features: [feature()] }, d, 1),
    )
    expect([newest(a, b), newest(b, a), newest(null, a), newest(a, null)]).toEqual([b, b, a, a])
    expect(newest(null, null)).toBeNull()
  })
  test('com um dia escolhido, só as desse dia', () => {
    const r = comDatas('2027-01-10T10:00:00Z', '2027-01-12T10:00:00Z')
    const em = (day) => zonesAt(pointFootprint([-8, 39]), [r, z], { now: NOW, day }).length
    expect([em('2027-01-09'), em('2027-01-10'), em('2027-01-12'), em('2027-01-13')]).toEqual([
      1, 2, 2, 1,
    ])
  })
  test('acima do voo não conta, a não ser medida do nível do mar', () => {
    const alta = (ref) =>
      zona(
        {},
        { layer: { lower: 300, upper: 600, uom: 'm', lowerReference: ref, upperReference: ref } },
      )
    const p = pointFootprint([-8, 39])
    expect(zonesAt(p, [alta('AGL')], { now: NOW, maxAglM: 100 })).toEqual([])
    expect(zonesAt(p, [alta('AGL')], { now: NOW })).toHaveLength(1)
    expect(zonesAt(p, [alta('AMSL')], { now: NOW, maxAglM: 100 })).toHaveLength(1)
  })
  test('sem área, rota nem base não há nada a verificar', () => {
    expect(missionFootprint({ ring: null, routes: [[]] })).toBeNull()
    expect(missionAirspace(null, { zones: [], coast: null, now: NOW })).toBeNull()
    const f = missionFootprint({
      points: [
        [-8, 39],
        [-7, 40],
      ],
    })
    expect(footprintBox(f)).toEqual([-8, 39, -7, 40])
  })
  test('o pior primeiro', () => {
    const info = zona({ type: 'NO_RESTRICTION' })
    const aut = zona({ type: 'REQ_AUTHORIZATION' })
    const ordem = zonesAt(pointFootprint([-8, 39]), [info, aut, z], { now: NOW })
    expect(ordem.map((q) => q.type)).toEqual(['prohibited', 'authorization', 'info'])
    expect(worstOf(ordem, [])).toBe('prohibited')
    expect(worstOf([info], [])).toBe('none')
    expect(worstOf([info], [CAPITANIAS[0]])).toBe('coast')
  })
})

describe('as capitanias', () => {
  const costa = JSON.parse(
    readFileSync(new URL('../../public/capitanias.json', import.meta.url), 'utf8'),
  )
  const em = (lon, lat) => capitaniasAt(pointFootprint([lon, lat]), costa).map((c) => c.id)
  test('cada uma tem a sua área, a página e textos para a regra e as notas', () => {
    expect(Object.keys(costa).sort()).toEqual(CAPITANIAS.map((c) => c.id).sort())
    for (const c of CAPITANIAS) {
      expect(capitaniaUrl(c)).toMatch(
        /^https:\/\/(www\.amn\.pt\/DGAM\/Capitanias\/\w+|diariodarepublica\.pt\/dr\/detalhe\/edital\/[\d-]+)$/,
      )
      expect(c.email, c.id).toMatch(/^[a-z.]+@amn\.pt$/)
      expect(c.phone, c.id).toMatch(/^\+3512\d{8}$/)
      for (const n of c.notes ?? []) expect(DICT[`air.note.${n}`], n).toBeTruthy()
      for (const l of ['pt', 'en']) {
        const s = capitaniaSaid((k, v) => translate(l, k, v), c)
        expect(`${s.name} ${s.what}`, c.id).not.toMatch(/undefined|[{}]|air\./)
      }
      expect(inAreas(costa[c.id].at, costa[c.id].areas), c.id).toBe(true)
    }
  })
  test('sítios conhecidos caem na capitania certa, e o interior em nenhuma', () => {
    expect(em(-9.48, 38.73)).toEqual(['cascais'])
    expect(em(-9.51, 39.41)).toEqual(['peniche'])
    expect(em(-8.93, 38.47)).toEqual(['setubal'])
    expect(em(-7.9, 38.57)).toEqual([])
    expect(em(-7.866, 37.965)).toEqual([])
  })
  test('o que se diz segue o edital', () => {
    expect(capitaniaAction(t, capitaniaById('viana'))).toMatch(/72 h/)
    expect(capitaniaAction(t, capitaniaById('faro'))).toBe('Pedir autorização ao Capitão do Porto')
    expect(capitaniaAction(t, capitaniaById('figueira'))).toMatch(/^Comunicar o voo/)
    expect(capitaniaAction(t, capitaniaById('lisboa'))).toMatch(/AAN/)
    expect(capitaniaDetail(t, capitaniaById('leixoes'))).toMatch(/594\/2018 não fala de drones/)
    expect(capitaniaDetail(t, capitaniaById('tavira'))).toMatch(/Sem edital/)
    // só o porto: fora dele o edital não pede nada
    for (const id of ['aveiro', 'sines']) {
      expect(capitaniaAction(t, capitaniaById(id))).toMatch(/^Sobre o porto, pedir autorização/)
      expect(capitaniaDetail(t, capitaniaById(id))).toMatch(/autoridade portuária.*Fora do porto/)
    }
    // as 48 h são da autorização das «restantes aeronaves», não da comunicação
    for (const id of ['figueira', 'setubal']) {
      expect(capitaniaAction(t, capitaniaById(id))).not.toMatch(/48/)
      expect(capitaniaDetail(t, capitaniaById(id))).toMatch(/pede autorização, 48 h antes/)
    }
    expect(capitaniaDetail(t, capitaniaById('horta'))).toMatch(/voos comerciais.*340\/2018/)
    expect(new Set(CAPITANIAS.map((c) => c.email)).size).toBe(CAPITANIAS.length)
    expect(new Set(CAPITANIAS.map((c) => c.phone)).size).toBe(CAPITANIAS.length)
    expect(capitaniaById('atlantida')).toBeNull()
  })
})

describe('os textos', () => {
  test('o nome sem códigos', () => {
    const nome = (pt) => zoneName(zona({ name: lang2(pt) }), 'pt')
    expect(nome('PTZPE0010 - Estuário do Tejo (ZPE)')).toBe('Estuário do Tejo')
    expect(nome('LPPC A6583/26')).toBe('A6583/26')
    expect(nome('LPD53')).toBe('Zona perigosa D53')
    expect(nome('LPR26A')).toBe('Zona restrita R26A')
    expect(nome('LPP2')).toBe('Zona proibida P2')
    expect(nome('LPTRA54')).toBe('Reserva temporária TRA54')
    expect(nome('Faias UL')).toBe('Faias (pista de ultraleves)')
    expect(zoneName(zona({ name: lang2('LPD53') }), 'en')).toBe('Danger area D53')
    expect(nome('LPBG - Aeródromo de Bragança')).toBe('Aeródromo de Bragança')
  })
  test('as abreviaturas da ANAC por extenso; as que não se conhecem ficam', () => {
    const diz = (pt) => zoneMessage(t, zona({ message: lang2(pt) }), 'pt')
    expect(diz('Categoria aberta: todos os voos proibidos')).toBe(
      'Na categoria específica, fale com a ANAC.',
    )
    expect(
      diz('RESERVA (NO FLY ZONE) Os voos UAS sao proibidos. Contatar a ANAC para mais.'),
    ).toMatch(/NOTAM\. Informações: ANAC\./)
    expect(diz('Outra coisa')).toBe('Outra coisa.')
    expect(diz('')).toBe('')
  })
  test('o que é proibido salvo autorização, pelo diploma que a ANAC cita', () => {
    const area = (msg, o = {}) => reviewed(zona({ reason: ['NATURE'], message: lang2(msg), ...o }))
    const montesinho = area(
      'Interdito fora dos perímetros urbanos nos termos da RCM nº 179/2008, de 24 de novembro.',
    )
    expect(montesinho).toMatchObject({ type: 'restricted', plan: 'science' })
    expect(zoneMessage(t, montesinho, 'pt')).toMatch(
      /179\/2008.*O ICNF pode autorizar voos para trabalhos científicos\.$/,
    )
    expect(zoneAction(t, montesinho, 'pt')).toMatch(/^Voo proibido, salvo autorização: /)
    const tipo = (...a) => [area(...a).type, area(...a).plan]
    expect(tipo('Interdito nos termos da RCM nº 176/2008, de 24 de novembro.')).toEqual([
      'prohibited',
      'none',
    ])
    expect(tipo('Interdito nos termos da RCM nº 11-B/2011, de 04/02, exceto')[0]).toBe('restricted')
    expect(tipo('nos termos da Port.nº 670-A/99, de 30 de junho.')).toEqual(['prohibited', 'none'])
    // só monitorização: a excepção da cartografia foi revogada (DL 229/2026)
    expect(tipo('Interdito nos termos da RCM nº 181/2008.')).toEqual(['restricted', 'monitoring'])
    const ilhas = { name: lang2('Reserva Natural das Ilhas Desertas') }
    expect(tipo('Consultar a página web do IFCN, IP-RAM.', ilhas)).toEqual(['restricted', 'drones'])
    expect(zoneMessage(t, area('Consultar a página web.', ilhas), 'pt')).toMatch(/do IFCN\.$/)
    // um diploma por ler fica como a ANAC o dá
    expect(tipo('Interdito nos termos da RCM nº 1/2030.')).toEqual(['prohibited', undefined])
  })
  test('as militares que carecem de autorização não são proibidas', () => {
    const aan = lang2('Todas as categorias: todos os voos UAS carecem de autorização da AAN')
    expect(reviewed(zona({ message: aan })).type).toBe('authorization')
    expect(reviewed(zona()).type).toBe('prohibited')
    const copy = copia(feature({ message: aan }))
    expect(copy.zones[0].type).toBe('prohibited')
    expect(readCopy(copy)?.zones[0].type).toBe('authorization')
    const aberta = zona({ message: lang2('Categoria aberta: todos os voos proibidos') })
    expect(zoneAction(t, aberta, 'pt')).toBe('Voo proibido na categoria aberta')
    // Mafra vem como «com autorização», com a mesma mensagem
    const mafra = reviewed({ ...aberta, type: 'authorization' })
    expect(mafra.type).toBe('prohibited')
    expect(zoneAction(t, mafra, 'pt')).toBe('Voo proibido na categoria aberta')
  })
  test('as áreas marinhas dos Açores são da entidade que as gere', () => {
    const acores = (pt, email = 'drones.sraac@azores.gov.pt') =>
      reviewed({
        ...zona(),
        type: 'authorization',
        group: 'nature',
        name: { pt, en: pt },
        by: [{ name: { pt: 'DRAAC', en: 'DRAAC' }, email }],
      })
    for (const n of [
      'Reserva Natural dos Ilhéus das Formigas',
      'Área Protegida para a Gestão de Recursos da Costa Sudeste',
      'Área Protegida de Gestão de Recursos da Caloura - Ilhéu de Vila Franca',
      'Área Protegida de Gestão de Recursos do Canal Faial-Pico/Sector Faial',
      'Área Protegida para a Gestão de Recursos do Canal Faial - Pico/Setor Pico',
    ])
      expect(acores(n).by[0].email, n).toBe('info.drpm@azores.gov.pt')
    const terra = acores('Reserva Natural do Ilhéu da Praia')
    expect(terra.by[0].email).toBe('drones.sraac@azores.gov.pt')
    expect(contactOf(terra)).toMatchObject({ email2: 'info.sraac@azores.gov.pt', how: 'azores' })
  })
  test('o limite de altura contra a do voo', () => {
    const l = zona({
      message: lang2('Cat Aberta ate 60mSFC ou obstaculo raio 75m. Obrigatorio Funcao no UA'),
    })
    expect(heightLimitM(l)).toBe(60)
    expect(heightLimitM(zona())).toBeNull()
    expect(zoneMessage(t, l, 'pt')).toMatch(/até 60 m do solo/)
    expect(zoneFit(t, l, 50)).toBe('A 50 m, o voo fica dentro do limite de 60 m.')
    expect(zoneFit(t, l, 80)).toBe('A 80 m, o voo passa do limite de 60 m.')
    expect([zoneFit(t, l), zoneFit(t, zona(), 50)]).toEqual(['', ''])
    expect(zoneSaid(t, l, 'pt', NOW, 80).what).toMatch(/passa do limite/)
  })
  test('a altura e quando', () => {
    expect(zoneHeights(t, zona())).toBe('Do solo a 120 m.')
    const layer = { lower: 30, upper: 90, uom: 'm', lowerReference: 'AGL', upperReference: 'AGL' }
    expect(zoneHeights(t, zona({}, { layer }))).toBe('Dos 30 aos 90 m.')
    expect(zoneHeights(t, { ...zona(), ref: 'AMSL' })).toMatch(/nível do mar/)
    const quando = (a) => zoneWhen(t, zona({ limitedApplicability: a }), 'pt', NOW)
    expect(quando([])).toBe('Sempre em vigor.')
    expect(quando([{ schedule: [{ startEvent: 'BMCT', endEvent: 'EECT' }] }])).toBe(
      'Durante o dia.',
    )
    expect(quando([{ schedule: [{ startTime: '08:00:00Z', endTime: '12:00:00Z' }] }])).toBe(
      'Das 08:00 às 12:00 (UTC).',
    )
    expect(
      quando([{ startDateTime: '2027-01-10T00:00:00Z', endDateTime: '2027-01-11T00:00:00Z' }]),
    ).toMatch(/^De .*2027.* a .*2027/)
  })
})

describe('a margem que conta para a capitania', () => {
  test('a faixa desenhada é a do aviso', () => {
    const coast = JSON.parse(readFileSync('public/capitanias.json', 'utf8'))
    const seas = Object.values(coast)
    let on = 0
    let off = 0
    let seen = 0
    for (const [id, own] of Object.entries(coast)) {
      const shore = own.orla.flat(2)
      for (let i = 0; i < 60; i++) {
        const [x, y] = shore[(i * 7919) % shore.length]
        const p = [x + Math.sin(i * 1.3) * 0.004, y + Math.cos(i * 2.1) * 0.003]
        if (seas.some((s) => inAreas(p, s.areas))) continue
        seen++
        const drawn = inAreas(p, own.orla)
        const warned = capitaniasAt(pointFootprint(p), { [id]: own }).length > 0
        if (drawn && !warned) on++
        if (warned && !drawn) off++
      }
    }
    // a faixa desenha-se com 20 m de tolerância
    expect(seen).toBeGreaterThan(500)
    expect((on + off) / seen).toBeLessThan(0.03)
  })
})

describe('no preflight', () => {
  const costa = { cascais: { at: [-8, 39], areas: [[quadrado(-8, 39, 0.01)]], rios: [] } }
  const diz = {
    zone: (z) => zoneSaid(t, z, 'pt', NOW),
    capitania: (c) => capitaniaSaid(t, c),
    when: () => 'ontem',
  }
  const itens = (copy, status = 'ready') => {
    const found = missionAirspace(pointFootprint([-8, 39]), {
      zones: copy?.zones ?? [],
      coast: costa,
      now: NOW,
    })
    return airspaceItems(found, { status, copy, now: NOW }, diz)
  }
  test('avisa por zona e por capitania, e nunca bloqueia', () => {
    const i = itens(
      copia(
        feature(),
        feature({ type: 'NO_RESTRICTION' }),
        feature({ extendedProperties: { notam_inf: 'A' } }),
      ),
    )
    expect(i.map((x) => [x.level, x.code])).toEqual([
      ['warn', 'airspace-prohibited'],
      ['warn', 'airspace-notam'],
      ['warn', 'airspace-coast'],
      ['info', 'airspace-know'],
    ])
    expect(i[0].params).toMatchObject({ name: 'Zona um' })
    expect(i[0].params.what).toBe('voo proibido. Proibido. Do solo a 120 m.')
  })
  test('sem cópia, ou com uma antiga, diz-se', () => {
    expect(itens(null, 'failed').map((x) => x.code)).toEqual(['airspace-coast', 'airspace-unread'])
    expect(itens(null, 'loading').map((x) => x.code)).toEqual(['airspace-coast'])
    const velha = { v: 1, at: '2026-12-29T10:00:00Z', zones: [] }
    expect(copyIsOld(velha, NOW)).toBe(true)
    expect(itens(velha).at(-1)).toMatchObject({ code: 'airspace-old', params: { when: 'ontem' } })
    expect(airspaceItems(null, { status: 'failed', copy: null, now: NOW }, diz)).toEqual([])
  })
})

describe('os nomes no mapa', () => {
  test('ficam dentro da área e não se tapam', () => {
    const ferradura = [
      [
        [
          [0, 0],
          [10, 0],
          [10, 10],
          [9, 10],
          [9, 1],
          [1, 1],
          [1, 10],
          [0, 10],
          [0, 0],
        ],
      ],
    ]
    expect(inAreas(labelPoint(ferradura), ferradura)).toBe(true)
    const nomes = [
      { text: 'Lisboa', x: 100, y: 100 },
      { text: 'Cascais', x: 110, y: 104 },
      { text: 'Setúbal', x: 100, y: 140 },
    ]
    expect(placeLabels(nomes).map((n) => n.text)).toEqual(['Lisboa', 'Setúbal'])
  })
})

describe('contactos em vigor (#336)', () => {
  const zone = (by, group = 'nature') => /** @type {any} */ ({ group, by: by ? [by] : [] })

  test('o email antigo da AAN dá o novo, e o pedido vai à plataforma', () => {
    const by = contactOf(
      zone({ email: 'imagens.aereas@aan.pt', phone: '+351214726140' }, 'military'),
    )
    expect(by.email).toBe('ala.imagens.aereas@aan.gov.pt')
    expect(by.platform).toMatch(/imagensaereas\.aan\.pt/)
    expect(by.how).toBe('aan')
  })

  test('o ICNF fica com o email da área e ganha o formulário dos drones', () => {
    const by = contactOf(zone({ email: 'DRCNF.Norte@icnf.pt', phone: '+351259330400' }))
    expect(by).toMatchObject({ email: 'DRCNF.Norte@icnf.pt', phone: '+351259330400', how: 'icnf' })
    expect(by.form).toMatch(/^https:\/\/www\.icnf\.pt\/api\/file\/doc\//)
  })

  test('Madeira e ANAC: a plataforma de cada uma; nas condições de altura, também', () => {
    expect(contactOf(zone({ email: 'ifcn@madeira.gov.pt' })).platform).toMatch(/simplifica/)
    expect(contactOf(zone({ email: 'uas.spec@anac.pt' }, 'air')).platform).toMatch(/uas\.anac\.pt/)
    const open = contactOf(zone({ email: 'drones@anac.pt' }, 'air'))
    expect(open.email).toBe('drones@anac.pt')
    expect(open).toMatchObject({ how: 'anacAbove', platform: expect.stringMatching(/uas\.anac/) })
  })

  test('uma reserva por NOTAM tem o email em vigor, sem plataforma', () => {
    const by = contactOf(zone({ email: 'imagens.aereas@aan.pt' }, 'notam'))
    expect(by.email).toBe('ala.imagens.aereas@aan.gov.pt')
    expect(by.platform ?? by.form ?? by.how).toBeUndefined()
  })

  test('emails a fingir e o tutorial não se mostram; os outros ficam como vêm', () => {
    const url = 'https://dnt.anac.pt/tutorial/tutorial.pdf'
    const fake = contactOf(
      zone({ email: 'Notavailable@Notavailable.pt', phone: '+351937600020', url }),
    )
    expect(fake.email ?? fake.url).toBeUndefined()
    expect(fake.phone).toBe('+351937600020')
    const real = { email: 'geral@exemplo.pt', url: 'https://exemplo.pt' }
    expect(contactOf(zone(real, 'air'))).toMatchObject(real)
    expect(contactOf(zone(null))).toEqual({})
  })

  test('os aeródromos com contactos mortos ou de outra pessoa', () => {
    const de = (email, url) => contactOf(zone({ email, phone: '+351937354535', url }, 'air'))
    expect(de('josemvideira.aero@gmail.com').email).toBe('diretor.aerodromo@chaves.pt')
    expect(de('geral@cm-pontedesor.pt').email).toBe('aerodromo.lpso@cm-pontedesor.pt')
    expect(de('afis@cm-vilareal.pt').email).toBe('aerodromo@cm-vilareal.pt')
    expect(de('ebatista@aerolezeria.pt')).toEqual({ phone: '+351937354535' })
    expect(de('lppiydya@sata.pt', 'http://www.sata.pt').url).toBeUndefined()
  })
})
