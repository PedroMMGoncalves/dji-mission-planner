import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, closeDrawer, label, modo, openDrawer, revelar } from '../apoio/painel.mjs'

/* ---- as explicações atrás do «?» (#164), os GCP e os resumos (#165) ------ */
// Em cada modo, cada «?» diz o que explica, começa fechado, tem um alvo para
// o dedo e abre o texto por baixo, no painel; o teclado abre e fecha; o texto
// é também a descrição do controlo. O que é estado, valor da missão ou de
// segurança está à vista sem se abrir nada.
const AJUDA = /^(Explicação|Explanation): /
/** Os «?» da página: o nome, o alvo e o texto que cada um controla. */
const ajudas = (page) =>
  page.locator('button[aria-controls]').evaluateAll((els) =>
    els
      .filter((b) => /^(Explicação|Explanation): /.test(b.getAttribute('aria-label') ?? ''))
      .map((b) => {
        const alvo = document.getElementById(b.getAttribute('aria-controls'))
        return {
          nome: b.getAttribute('aria-label'),
          fechado: b.getAttribute('aria-expanded') === 'false' && Boolean(alvo?.hidden),
          texto: (alvo?.textContent ?? '').trim(),
          dica: b.title,
        }
      }),
  )
/** Os resumos dos cartões que ficam cortados (o texto não cabe na caixa). */
const resumosCortados = (page) =>
  page.locator('section > h3 [id$="-summary"]').evaluateAll((els) =>
    els
      .filter((e) => e.offsetParent !== null)
      .filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)
      .map((e) => e.textContent),
  )
scenario('explicacoes-num-botao', async () => {
  const { page, errors } = await openMission({
    area: fx.rect,
    viewport: { width: 1024, height: 768 },
  })
  const modos = [
    [/^(Área|Area)$/, 8],
    [/^(Geofísica|Geophysics)$/, 8],
    [/^(Face)$/, 3],
    [/^(Órbita|Orbit)$/, 3],
    [/^(Corredor|Corridor)$/, 6],
    [/^Circular$/, 6],
  ]
  for (const [re, minimo] of modos) {
    await modo(page, re)
    await page.waitForTimeout(600)
    const lista = await ajudas(page)
    const mas = lista.filter((a) => !a.fechado || a.texto.length < 15 || a.dica)
    check(
      `explicações, ${re.source}: cada «?» tem nome e texto, e começa fechado`,
      lista.length >= minimo && mas.length === 0,
      `${lista.length} botões${mas.length ? `; ${JSON.stringify(mas)}` : ''}`,
    )
    const cortados = await resumosCortados(page)
    check(
      `resumos, ${re.source}: nenhum cartão corta o resumo a 1024 px`,
      cortados.length === 0,
      cortados.join(' | '),
    )
  }
  // o rato, o dedo e o teclado, no azimute das faixas
  await modo(page, /^(Área|Area)$/)
  await abrirNoPainel(page, 'voo')
  const voo = page.getByTestId('card-voo')
  const botao = voo.getByRole('button', { name: AJUDA }).first()
  const texto = page.locator(`[id="${await botao.getAttribute('aria-controls')}"]`)
  const caixa = await botao.boundingBox()
  const antes = await texto.isVisible()
  await botao.click()
  const aberto = await texto.isVisible()
  const onde = await texto.boundingBox()
  const cartao = await voo.boundingBox()
  await botao.press('Enter')
  const fechado = !(await texto.isVisible())
  await botao.press('Space')
  check(
    'explicações: abre e fecha com o rato e com o teclado, por baixo do campo e dentro do cartão',
    !antes &&
      aberto &&
      fechado &&
      (await texto.isVisible()) &&
      onde.y > caixa.y &&
      onde.x >= cartao.x &&
      onde.x + onde.width <= cartao.x + cartao.width,
    await texto.innerText(),
  )
  check(
    'explicações: o alvo do «?» tem pelo menos 40 px',
    caixa.width >= 40 && caixa.height >= 40,
    `${caixa.width} × ${caixa.height}`,
  )
  // o leitor de ecrã ouve-a na descrição do controlo, também fechada
  await openDrawer(page, 'voo')
  const amarracao = label(page, /Faixa transversal de amarração|Perpendicular tie line/)
  const desc = await amarracao.evaluate((e) =>
    (e.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' '),
  )
  check(
    'explicações: é também a descrição do controlo',
    /strip adjustment/.test(desc),
    desc.slice(0, 80),
  )
  await closeDrawer(page)
  // o que é de segurança fica à vista: as alturas relativas à descolagem
  await abrirNoPainel(page, 'area')
  check(
    'explicações: as alturas relativas à descolagem continuam à vista',
    await page
      .getByTestId('card-area')
      .getByText(/relativas ao ponto de descolagem|relative to the take-off/)
      .isVisible(),
  )
  // perder o sinal e continuar é um aviso: à vista sem abrir o «?»
  await revelar(page, page.getByTestId('safety-rc-lost'))
  await page.getByTestId('safety-rc-lost').selectOption('goContinue')
  check(
    'explicações: o aviso de continuar sem sinal continua à vista',
    await page
      .getByTestId('safety-actions')
      .getByText(/Sem sinal, a aeronave|Without signal|With no signal/)
      .first()
      .isVisible(),
  )

  // #165: sem GCP na Geofísica; os de um projecto que já os tem ficam
  const botaoGcp = page.getByTestId('card-more-extras')
  await modo(page, /^(Geofísica|Geophysics)$/)
  await abrirNoPainel(page, 'extras')
  const semGcp =
    (await botaoGcp.count()) === 0 &&
    !/GCP/.test(await page.getByTestId('card-extras').innerText()) &&
    (await page.getByTestId('card-more-extras-inspect').isVisible())
  await modo(page, /^(Área|Area)$/)
  await openDrawer(page, 'extras')
  await label(page, /Planear posições de GCPs|Plan GCP positions/).check()
  await closeDrawer(page)
  await modo(page, /^(Geofísica|Geophysics)$/)
  await abrirNoPainel(page, 'extras')
  const comGcp =
    (await botaoGcp.isVisible()) &&
    /GCPs: \d+/.test(await page.getByTestId('card-extras').innerText())
  await openDrawer(page, 'extras')
  const exportar = await page
    .getByTestId('drawer-extras')
    .getByRole('button', { name: /Exportar GCPs|Export GCPs/ })
    .isVisible()
  await label(page, /Planear posições de GCPs|Plan GCP positions/).uncheck()
  const aindaLa = await label(page, /Planear posições de GCPs|Plan GCP positions/).isVisible()
  await closeDrawer(page)
  check(
    'Geofísica: os Extras não oferecem GCP, e os de um projecto que já os tem não se perdem',
    semGcp && comGcp && exportar && aindaLa && (await botaoGcp.count()) === 0,
    JSON.stringify({ semGcp, comGcp, exportar, aindaLa }),
  )
  check('explicações: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
