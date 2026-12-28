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
    const min = Number(/demora ([\d.,]+) min/.exec(dito)?.[1].replace(',', '.'))
    check(`bateria, ${nome}: o preflight avisa, com a ida e a volta`, min > 5, dito)
    if (nome === 'orbita') {
      check(
        'bateria, órbita: nem um KMZ por nível cabe, e o aviso diz qual',
        /também não chega: o nível \d leva/.test(dito),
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
