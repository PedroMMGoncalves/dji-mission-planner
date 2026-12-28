import { savedBase } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { clickMapCentro } from '../apoio/mapa.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, naBarra, undo } from '../apoio/painel.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// O Esc e um segundo clique no botão largam qualquer ferramenta do mapa, sem apagar nada; um
// desenho novo por acabar devolve a área que lá estava.

const caixa = (x0, y0, x1, y1) => [toLL(x0, y0), toLL(x1, y0), toLL(x1, y1), toLL(x0, y1)]
const botao = (page, nome) => naBarra(page).getByRole('button', { name: nome })
const premido = async (page, nome) =>
  (await botao(page, nome).getAttribute('aria-pressed')) === 'true'
const mira = (page) =>
  page.locator('.leaflet-container').evaluate((e) => e.classList.contains('cursor-crosshair'))
/** A área gravada, com a âncora: o que não pode mudar. */
const area = async (page) => {
  await page.waitForTimeout(700)
  const p = await savedProject(page)
  return JSON.stringify([p.ring, p.holes, p.anchor.center, p.areaOrigin])
}

scenario('esc-larga-as-ferramentas', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    { ring: caixa(0, 0, 700, 500), areaOrigin: 'draw' },
  )
  const antes = await area(page)
  const FERRAMENTAS = [
    /^Polígono/,
    /^Rectângulo/,
    /^Quadrado/,
    /^Desenhar zona/,
    /^Marcar base/,
    /^Marcar pontos/,
    /^Régua/,
  ]
  const ficaram = []
  for (const nome of FERRAMENTAS) {
    for (const largar of ['Esc', 'botão']) {
      await botao(page, nome).click()
      await page.waitForTimeout(200)
      const armada = (await premido(page, nome)) && (await mira(page))
      if (largar === 'Esc') await page.keyboard.press('Escape')
      else await botao(page, nome).click()
      await page.waitForTimeout(300)
      const larga = !(await premido(page, nome)) && !(await mira(page))
      const igual = (await area(page)) === antes
      if (!armada || !larga || !igual)
        ficaram.push(`${nome} com ${largar}: armada ${armada}, larga ${larga}, área ${igual}`)
    }
  }
  check(
    'ferramentas: o Esc e um segundo clique largam cada uma, e a área fica',
    ficaram.length === 0,
    ficaram.join(' | '),
  )

  /* ---- o rectângulo pelo centro: armado depois de posto, e à vista ---- */
  await botao(page, /^Rectângulo/).click()
  await page.getByTestId('rect-way').getByRole('button', { name: 'Pelo centro' }).click()
  await clickMapCentro(page, 0, 40)
  await page.waitForTimeout(600)
  const posta = await area(page)
  const dica = page.getByTestId('anchor-bar')
  const aVista =
    (await premido(page, /^Rectângulo/)) && (await mira(page)) && (await dica.count()) === 1
      ? await dica.innerText()
      : ''
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  const largada = !(await premido(page, /^Rectângulo/)) && (await dica.count()) === 0
  await clickMapCentro(page, 150, 160)
  check(
    'pelo centro: posto, diz-se que outro clique o muda; com Esc, um clique já não o leva',
    /muda o centro/.test(aVista) && largada && (await area(page)) === posta && posta !== antes,
    `«${aVista}» · largada ${largada}`,
  )
  // outra vez armado e posto, o botão larga-o sem apagar a área
  await botao(page, /^Rectângulo/).click()
  await clickMapCentro(page, 20, 60)
  await page.waitForTimeout(400)
  const outra = await area(page)
  await botao(page, /^Rectângulo/).click()
  await page.waitForTimeout(400)
  check(
    'pelo centro: posto, o botão larga a ferramenta e a área fica',
    !(await premido(page, /^Rectângulo/)) && (await area(page)) === outra && outra !== posta,
  )
  check('ferramentas: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

scenario('desenho-novo-cancelado', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    {
      ring: caixa(0, 0, 700, 500),
      holes: [caixa(100, 100, 200, 200)],
      areaOrigin: 'draw',
      split: { noFlyZones: [0] },
    },
  )
  await exportReady(page)
  const cartao = page.getByTestId('card-area')
  const antes = await area(page)
  const anular = page.getByRole('button', { name: /^Anular/ })
  await botao(page, /^Polígono/).click()
  await abrirNoPainel(page, 'area')
  await page.waitForTimeout(300)
  const semArea = await cartao.innerText()
  check(
    'desenho novo: sem área, não há relevo em falta',
    !/sai fora do relevo/.test(semArea),
    semArea.replace(/\s+/g, ' ').slice(0, 200),
  )
  await clickMapCentro(page, -200, 100)
  await clickMapCentro(page, -60, 140)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  const volta = await area(page)
  check(
    'desenho novo a meio: o Esc devolve a área e as zonas, com as marcas',
    volta === antes &&
      String((await savedProject(page)).split.noFlyZones) === '0' &&
      (await anular.count()) === 0,
    `${volta === antes}`,
  )
  // o histórico fica como estava: o Ctrl+Z não tem passo nenhum do desenho
  await undo(page)
  check('desenho novo cancelado: não fica no Ctrl+Z', (await area(page)) === antes)
  // outra ferramenta também o abandona
  await botao(page, /^Rectângulo/).click()
  await clickMapCentro(page, -200, 100)
  await botao(page, /^Marcar base/).click()
  await page.waitForTimeout(400)
  const comOutra = (await area(page)) === antes && (await premido(page, /^Marcar base/))
  await clickMapCentro(page, -250, 150)
  check(
    'desenho novo a meio: outra ferramenta devolve a área e fica armada',
    comOutra && (await savedBase(page, 'A')) != null,
    String(comOutra),
  )
  check('desenho novo: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// O rectângulo no meio do desenho, sem nenhuma área antes: o Esc só o larga.
scenario('desenho-novo-sem-area', async () => {
  const { page, errors } = await openMission({ area: null, dem: false })
  await botao(page, /^Polígono/).click()
  await clickMapCentro(page, -100, 0)
  await clickMapCentro(page, 60, 0)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  check(
    'sem área antes: o Esc larga o desenho',
    !(await premido(page, /^Polígono/)) &&
      (await page.locator('path.area-ring').count()) === 0 &&
      (await page.locator('.draft-live').count()) === 0,
  )
  check('sem área antes: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
