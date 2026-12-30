import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { closeDrawer, modo, openDrawer } from '../apoio/painel.mjs'
import { BASE_A, comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Só se voa em linha de vista: qualquer modo avisa quando a rota passa da distância VLOS,
// com base e sem ela, com um botão para onde se resolve; e os pontos de inspecção, que não
// passam pelo preflight, avisam ao lado de «Exportar KMZ».

// rotas de uns 2 km, que nem do centro se vêem inteiras
const LONGE = {
  corridorConfig: { centreline: [toLL(300, 300), toLL(300, 2300)], bufferM: 60 },
  orbitConfig: { poi: toLL(1050, 1050), radiusM: 1000 },
  faceConfig: { baseline: [toLL(300, 100), toLL(300, 2300)] },
  inspectPoints: [
    { id: 1, point: toLL(300, 100), heightM: 30, photo: true },
    { id: 2, point: toLL(300, 2300), heightM: 30, photo: true },
  ],
}
const aVista = (page, code) => page.getByTestId('preflight-list').locator(`[data-code="${code}"]`)

scenario('alcance-visual-nos-modos', async () => {
  for (const [caso, bases, codigos] of [
    [
      'sem base',
      [],
      {
        Corredor: ['vlos-no-base-corridor', 'corredor-1'],
        Face: ['vlos-no-base-face', 'fachada-1'],
        Órbita: ['vlos-no-base-orbit', 'orbita-3'],
      },
    ],
    [
      'com base',
      [BASE_A],
      {
        Corredor: ['route-vlos-corridor', 'corredor-voos'],
        Face: ['route-vlos-face', 'fachada-seguranca'],
        Órbita: ['route-vlos-orbit', 'orbita-seguranca'],
      },
    ],
    [
      'com base por escolher',
      [BASE_A],
      {
        Face: ['route-vlos-face-near', 'fachada-seguranca'],
        Órbita: ['route-vlos-orbit-near', 'orbita-seguranca'],
      },
    ],
  ]) {
    // na face e na órbita a base de descolagem é uma escolha
    const takeoffBaseId = caso === 'com base' ? bases[0].id : null
    const { page, errors } = await comProjecto(
      { area: fx.rect },
      {
        ...LONGE,
        orbitConfig: { ...LONGE.orbitConfig, takeoffBaseId },
        faceConfig: { ...LONGE.faceConfig, takeoffBaseId },
        bases,
      },
    )
    await openDrawer(page, 'extras')
    const inspeccao = page.getByTestId('inspect-vlos')
    await inspeccao.waitFor({ timeout: 20000 }).catch(() => {})
    const dito = (await inspeccao.count()) ? await inspeccao.innerText() : ''
    check(
      `linha de vista, ${caso}: os pontos de inspecção avisam na gaveta`,
      /excede a distância VLOS/.test(dito),
      dito.slice(0, 200),
    )
    if (dito) await inspeccao.scrollIntoViewIfNeeded()
    await page.screenshot({ path: join(OUT, `alcance-inspeccao-${bases.length}.png`) })
    if (bases.length) {
      // num telemóvel o rótulo parte-se dentro do botão, com 44 px de altura ou mais
      const largo = page.viewportSize()
      await page.setViewportSize({ width: 360, height: 740 })
      const botao = inspeccao.getByRole('button')
      await botao.scrollIntoViewIfNeeded()
      const m = await botao.evaluate((el) => {
        const [b, pai] = [el.getBoundingClientRect(), el.parentElement.getBoundingClientRect()]
        return { alto: b.height, sai: el.scrollWidth - el.clientWidth, fora: b.right - pai.right }
      })
      check(
        `linha de vista, ${caso}: a 360 px o botão cabe no aviso`,
        m.alto >= 44 && m.sai <= 0 && m.fora <= 0.5,
        JSON.stringify(m),
      )
      await page.screenshot({ path: join(OUT, 'alcance-inspeccao-360.png') })
      await page.setViewportSize(largo)
      await inspeccao.getByRole('button').click()
      check(
        'linha de vista: o botão da inspecção abre o cartão das bases',
        (await page
          .getByTestId('card-bases')
          .locator(':scope > h3 > button')
          .getAttribute('aria-expanded')) === 'true',
      )
    }
    await closeDrawer(page)
    for (const [nome, [code, cartao]] of Object.entries(codigos)) {
      await modo(page, new RegExp(`^${nome}$`))
      await page.waitForTimeout(1500)
      const lista = page.getByTestId('preflight-list')
      if ((await lista.count()) === 0) await page.getByTestId('preflight-pill').click()
      const aviso = aVista(page, code)
      const texto = (await aviso.count()) ? (await aviso.innerText()).replace(/\s+/g, ' ') : ''
      check(
        `linha de vista, ${caso}, ${nome}: avisa uma vez, com um botão`,
        (await aviso.count()) === 1 &&
          /VLOS/.test(texto) &&
          (await aviso.getByTestId('preflight-action').count()) >= 1,
        texto.slice(0, 160) || (await lista.innerText()).replace(/\s+/g, ' ').slice(0, 600),
      )
      if (texto) {
        const abertos = () =>
          page
            .locator('[data-testid^="card-"] > h3 > button[aria-expanded="true"]')
            .evaluateAll((els) => els.map((e) => e.parentElement.parentElement.dataset.testid))
        const rotulo = await aviso.getByTestId('preflight-action').first().innerText()
        await aviso.getByTestId('preflight-action').first().click()
        await page.waitForTimeout(400)
        check(
          `linha de vista, ${caso}, ${nome}: o botão leva ao cartão certo`,
          (await lista.count()) === 0 && (await abertos()).includes(`card-${cartao}`),
          `${rotulo} → ${(await abertos()).join()}`,
        )
      }
      if ((await lista.count()) > 0) await page.keyboard.press('Escape')
    }
    check(`linha de vista, ${caso}: sem erros`, errors.length === 0, errors.join(' | '))
    await page.close()
  }
})
