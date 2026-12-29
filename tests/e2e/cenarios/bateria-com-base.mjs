import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { abrirNoPainel } from '../apoio/painel.mjs'
import { BASE_A, comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Com uma base de descolagem escolhida, a bateria conta a ida e a volta em todo o lado: o
// preflight, as métricas, o relatório e a ficha dizem o mesmo número de minutos.
const MODOS = {
  face: {
    missionMode: 'face',
    faceConfig: { baseline: [toLL(1400, 900), toLL(1600, 900)], takeoffBaseId: 'imp-a' },
  },
  orbita: {
    missionMode: 'orbit',
    orbitConfig: { poi: toLL(1500, 900), levelCount: 3, takeoffBaseId: 'imp-a' },
  },
}

for (const [nome, projecto] of Object.entries(MODOS))
  scenario(`bateria-com-base-${nome}`, async () => {
    const { page, errors } = await comProjecto(
      { area: fx.rect },
      {
        bases: [{ ...BASE_A, point: toLL(100, 900) }],
        battery: { usefulMin: 5 },
        ...projecto,
      },
    )
    await page.waitForTimeout(1500)
    await page.getByTestId('preflight-pill').click()
    const aviso = page.getByTestId('preflight-list').locator('[data-code^="battery-"]')
    const dito = (await aviso.first().innerText()).replace(/\s+/g, ' ')
    const min = Number(/dura ([\d.,]+) min/.exec(dito)?.[1].replace(',', '.'))
    check(`bateria, ${nome}: o preflight avisa, com a ida e a volta`, min > 5, dito)
    if (nome === 'orbita') {
      check(
        'bateria, órbita: nem um KMZ por nível cabe, e o aviso diz qual',
        /KMZ por nível não resolve: o nível \d dura/.test(dito),
        dito,
      )
      await abrirNoPainel(page, 'orbita-5')
      const cartao = (await page.getByTestId('card-orbita-5').innerText()).replace(/\s+/g, ' ')
      check(
        'bateria, órbita: o painel diz o tempo do nível mais longo',
        /o mais longo leva [\d:]+ de 5:00, com a ida e a volta/.test(cartao),
        cartao,
      )
    }
    await page.keyboard.press('Escape')
    await page
      .getByRole('button', { name: /^Relatório/ })
      .first()
      .click()
    const linha = page.locator('.rep-root').getByTestId('report-block-row').first()
    await linha.waitFor()
    const texto = (await linha.innerText()).replace(/\s+/g, ' ')
    const doPapel = [...texto.matchAll(/([\d.,]+) min/g)].map((m) => Number(m[1].replace(',', '.')))
    check(
      `bateria, ${nome}: o relatório tem os minutos do preflight`,
      doPapel.some((m) => Math.abs(m - min) <= 0.6),
      `${min} | ${texto}`,
    )
    check(`bateria, ${nome}: sem erros`, errors.length === 0, errors.join(' | '))
  })

// O corredor corta-se em mais voos quando uma base marcada os põe fora da bateria: na tabela do
// painel e no mapa, e o preflight já não avisa.
scenario('bateria-com-base-corredor', async () => {
  const abrir = async (bases) => {
    const { page, errors } = await comProjecto(
      { area: fx.rect },
      {
        bases,
        battery: { usefulMin: 25 },
        missionMode: 'corridor',
        corridorConfig: {
          centreline: [toLL(0, 900), toLL(8000, 900)],
          bufferM: 120,
          split: 'battery',
        },
      },
    )
    await page.waitForTimeout(1500)
    const linhas = page.getByTestId('corridor-flights').locator('tbody tr')
    return { page, errors, linhas }
  }
  const sem = await abrir([])
  const n0 = await sem.linhas.count()
  const com = await abrir([{ ...BASE_A, point: toLL(4000, 800) }])
  const n = await com.linhas.count()
  check(
    'bateria, corredor: com a base há mais voos',
    n0 > 1 && n > n0 && n <= 4 * n0,
    `${n0} -> ${n}`,
  )
  const rotulos = await com.page.locator('.corridor-flight-label').count()
  check('bateria, corredor: o mapa tem os voos da tabela', rotulos === n, `${rotulos} e ${n}`)
  await com.page.getByTestId('preflight-pill').click()
  const avisos = com.page.getByTestId('preflight-list').locator('[data-code="battery"]')
  check('bateria, corredor: todos cabem, sem aviso', (await avisos.count()) === 0)
  const erros = [...sem.errors, ...com.errors]
  check('bateria, corredor: sem erros', erros.length === 0, erros.join(' | '))
})
