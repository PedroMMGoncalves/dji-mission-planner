import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { copiaAan, copiaAnac, openMission } from '../apoio/pagina.mjs'
import { toLL } from '../fixtures.mjs'

// Espaço aéreo (#323): o mapa nacional, o que há num ponto, a missão aberta e o preflight.
const duas = (pt, en) => ({ pt, en })
const [x0, y0] = toLL(-3000, -3000)
const [x1, y1] = toLL(4000, 4000)
const zona = (o) => ({
  id: 'Z',
  lowerM: 0,
  upperM: 120,
  ref: 'AGL',
  message: duas(
    'Categoria aberta: todos os voos proibidos',
    'Open category: all flights prohibited',
  ),
  by: [
    {
      name: duas('ICNF - Instituto', 'ICNF - Institute'),
      email: 'zona@exemplo.pt',
      phone: '+351210000000',
    },
  ],
  periods: [],
  areas: [
    [
      [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
        [x0, y0],
      ],
    ],
  ],
  ...o,
})
const emDias = (n) => new Date(Date.now() + n * 86400000)
/** O dia daqui a `n` dias, como o campo o escreve. */
const dia = (n) => emDias(n).toLocaleDateString('sv-SE')
const ZONAS = [
  zona({
    id: 'R',
    name: duas('Reserva de amanhã', 'Later reservation'),
    type: 'authorization',
    group: 'notam',
    message: duas('Cat Aberta ate 30mSFC ou obstaculo raio 75m.', 'Open Cat up to 30mSFC.'),
    periods: [{ from: emDias(4.5).toISOString(), to: emDias(5.5).toISOString() }],
  }),
  zona({
    id: 'P',
    name: duas('Reserva de Teste', 'Test Reserve'),
    type: 'prohibited',
    group: 'nature',
  }),
  zona({ id: 'I', name: duas('Aves de Teste', 'Test Birds'), type: 'info', group: 'nature' }),
  zona({
    id: 'V',
    name: duas('Já passou', 'Gone'),
    type: 'prohibited',
    group: 'notam',
    periods: [{ from: '2020-01-01T00:00:00Z', to: '2020-01-02T00:00:00Z' }],
  }),
]
/** Uma interdição da AAN, sem altura indicada, por cima da área de teste. */
const INTERDICAO = zona({
  id: 'aan:festa',
  name: duas('Festa de Teste, interdição temporária', 'Test Party, temporary restriction'),
  type: 'prohibited',
  group: 'notam',
  aan: true,
  upperM: null,
  message: duas('evento social', 'social event'),
  by: [
    {
      name: duas('Autoridade Aeronáutica Nacional', 'AAN'),
      email: 'ala.imagens.aereas@aan.gov.pt',
    },
  ],
  periods: [{ from: emDias(-1).toISOString(), to: emDias(5).toISOString() }],
})
/** O ficheiro ED-318 da ANAC, com as zonas que o tornam completo. */
const ficheiroAnac = () => ({
  features: Array.from({ length: 200 }, (_, i) => ({
    properties: {
      identifier: `F${i}`,
      name: [{ lang: 'pt-PT', text: `Zona do ficheiro ${i}` }],
      type: 'PROHIBITED',
    },
    geometry: {
      type: 'Polygon',
      coordinates: ZONAS[1].areas[0].map((anel) => anel.map(([x, y]) => [x + i, y])),
      layer: { lower: 0, upper: 120, uom: 'M', lowerReference: 'AGL', upperReference: 'AGL' },
    },
  })),
})
const pagina = (p) => p.getByTestId('airspace-page')
const texto = (p) => pagina(p).innerText()

await scenario('espaco-aereo', async () => {
  const { page, errors } = await openMission({
    area: fx.rect,
    anac: copiaAnac(ZONAS),
    aan: copiaAan([INTERDICAO], ['Leiria']),
    capitanias: true,
  })
  await page.getByTestId('preflight-pill').click()
  const lista = page.locator('#preflight-dialog')
  await lista.getByText('Reserva de Teste').first().waitFor()
  await page.getByTestId('preflight-notes').click()
  const dito = await lista.innerText()
  check('o preflight avisa da zona proibida', /Reserva de Teste: voo proibido/.test(dito))
  check('e da capitania', /Capitania do Porto de Lisboa: levantamento permitido/.test(dito))
  check(
    'e da interdição da AAN, com o que quer dizer',
    /Festa de Teste.*Interdição temporária \(evento social\).*A altura não vem indicada/.test(dito),
    dito,
  )
  check('diz a que não se conseguiu desenhar', /não se conseguiram desenhar: Leiria/.test(dito))
  check('não fala da que já passou', !dito.includes('Já passou'))
  check('a zona sem restrição é só uma nota', /toca Aves de Teste/.test(dito), dito.slice(0, 400))

  await lista.getByRole('button', { name: 'Ver no mapa do espaço aéreo' }).first().click()
  await pagina(page).waitFor()
  await page.waitForFunction(() => location.hash === '#espaco-aereo')
  check('a lista do preflight fecha-se', !(await lista.isVisible()))
  const missao = await texto(page)
  check('abre na missão, com o pior em cima', /A missão aberta\s+.*Zona proibida/s.test(missao))
  check(
    'com o contacto',
    await pagina(page).locator('a[href="mailto:zona@exemplo.pt"]').first().isVisible(),
  )

  await page.keyboard.press('Escape')
  const cartao = await page.getByTestId('airspace-mission').innerText()
  check('o cartão da missão diz as zonas', /Reserva de Teste/.test(cartao), cartao)

  // a pesquisa: um concelho do interior, sem zona nem capitania
  await pagina(page).getByRole('searchbox').fill('evora')
  await page.getByTestId('airspace-hits').getByText('Évora').first().click()
  check(
    'um ponto sem zonas diz isso, e não que se pode voar',
    (await page.getByTestId('airspace-worst').innerText()) === 'Nenhuma zona nesta cópia',
  )
  check('diz o concelho', /^Évora/.test(await page.getByTestId('airspace-where').innerText()))
  await page.getByTestId('airspace-close').click()
  await pagina(page).getByRole('searchbox').fill('nazare')
  await page.getByTestId('airspace-hits').getByText('Capitania').first().click()
  const naz = await texto(page)
  check('no mar, a capitania com o prazo do edital', /Nazaré/.test(naz) && /48 h/.test(naz), naz)

  // um toque no mapa
  await page.getByTestId('airspace-map').click({ position: { x: 300, y: 300 } })
  check('um toque no mapa mostra o ponto', /Neste ponto/.test(await texto(page)))
  // o dia do voo: a reserva de Janeiro só conta nesse dia
  await page.keyboard.press('Escape')
  const voo = page.getByTestId('airspace-flight')
  const daMissao = () => page.getByTestId('airspace-mission').innerText()
  check('sem dia, a reserva por começar conta', /Reserva de amanhã/.test(await daMissao()))
  await voo.locator('input[type="date"]').fill(dia(20))
  check('noutro dia, não', !/Reserva de amanhã/.test(await daMissao()), await daMissao())
  await voo.locator('input[type="date"]').fill(dia(5))
  await voo.locator('input[type="number"]').fill('50')
  await page.getByTestId('airspace-mission').getByRole('button').click()
  const comVoo = await texto(page)
  check('no dia dela, sim', /Reserva de amanhã/.test(comVoo) && /a 50 m/.test(comVoo))
  check('e a altura contra o limite', /A 50 m, o voo passa do limite de 30 m/.test(comVoo))
  // o nome realça a zona no mapa
  const nome = pagina(page).getByRole('button', { name: 'Reserva de Teste' })
  await nome.click()
  const realce = page.locator('.leaflet-air-pick-pane path')
  check('o nome da zona realça-a', (await realce.count()) === 1)
  await nome.click()
  check('e outro toque tira o realce', (await realce.count()) === 0)
  // os filtros
  await page.keyboard.press('Escape')
  const militares = pagina(page).getByRole('button', { name: 'Militares' })
  await militares.click()
  check('um grupo desliga-se', (await militares.getAttribute('aria-pressed')) === 'false')

  await page.keyboard.press('Escape')
  await pagina(page).waitFor({ state: 'detached' })
  check('o Esc volta à missão', !(await page.evaluate(() => location.hash)))
  check('sem erros na página', errors.length === 0, errors.join(' | '))
  await page.close()
})

await scenario('espaco-aereo-sem-rede', async () => {
  const { page, errors } = await openMission({
    area: fx.rect,
    dem: false,
    anac: null,
    aan: copiaAan([INTERDICAO]),
    capitanias: true,
  })
  await page.getByTestId('view-airspace').click()
  await pagina(page).getByRole('alert').waitFor()
  check('diz que as zonas não se leram', /Não foi possível ler/.test(await texto(page)))
  const cartao = await page.getByTestId('airspace-mission').innerText()
  check('e não que a missão está livre', /por ler/.test(cartao), cartao)
  check('mas as interdições da AAN contam na mesma', /Festa de Teste/.test(cartao), cartao)
  // a rede volta, e depois falha outra vez: fica a última, com a sua hora
  let rede = true
  await page.route(/\/dados\/anac\.json$/, (r) =>
    rede
      ? r.fulfill({
          json: copiaAnac(ZONAS, '2026-01-02T10:00:00Z'),
          headers: { 'access-control-allow-origin': '*' },
        })
      : r.abort(),
  )
  await pagina(page).getByRole('button', { name: 'Tentar de novo' }).click()
  await page.getByTestId('airspace-copy').waitFor()
  check('uma cópia antiga avisa', /mais de um dia/.test(await texto(page)))
  rede = false
  await page.reload()
  await page.getByTestId('airspace-copy').waitFor()
  const offline = await texto(page)
  check(
    'sem rede, a última cópia',
    /Sem ligação/.test(offline) && /Reserva de Teste/.test(offline),
    offline,
  )
  // o ficheiro descarregado da ANAC, aberto à mão
  const abrir = (name, dados) =>
    page.getByTestId('airspace-file').setInputFiles({
      name,
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(dados)),
    })
  await abrir('outro.json', { features: [] })
  await pagina(page).getByText('Este não é o ficheiro das zonas').waitFor()
  check('um ficheiro incompleto não troca as zonas', /Reserva de Teste/.test(await texto(page)))
  await abrir('UASZoneVersion ED-318 01012025100000.json', ficheiroAnac())
  await pagina(page).getByText('mais antigo do que as zonas').waitFor()
  await abrir('zonas.json', ficheiroAnac())
  await pagina(page).getByText('Zonas actualizadas.').waitFor()
  const aberto = await texto(page)
  check(
    'o ficheiro aberto passa a contar, com a sua hora',
    /aberto por si/.test(aberto) && !/mais de um dia|Sem ligação/.test(aberto),
    aberto,
  )
  await page.reload()
  await pagina(page).getByText('aberto por si').waitFor()
  check('e fica guardado, sem rede', /Zona do ficheiro/.test(await texto(page)))
  check('sem erros na página', errors.length === 0, errors.join(' | '))
  await page.close()
})

await scenario('espaco-aereo-telemovel', async () => {
  const { page } = await openMission({
    area: fx.rect,
    dem: false,
    anac: copiaAnac(ZONAS),
    capitanias: true,
    viewport: { width: 390, height: 844 },
  })
  const pintados = () =>
    page.evaluate(() => {
      const c = document.querySelector('.leaflet-airspace-pane canvas')
      if (!(c instanceof HTMLCanvasElement)) return 0
      const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height)
      let n = 0
      for (let i = 3; i < data.length; i += 4) if (data[i] > 0) n += 1
      return n
    })
  await page.waitForTimeout(800)
  check('as zonas vêem-se no mapa da missão', (await pintados()) > 0)
  await page.getByTestId('header-more').click()
  await page.getByRole('menuitem', { name: 'Espaço aéreo' }).click()
  await pagina(page).waitFor()
  const mapa = await page.getByTestId('airspace-map').boundingBox()
  check('o mapa fica por cima do painel, à largura toda', mapa.width >= 388 && mapa.height > 200)
  await page.close()
})
