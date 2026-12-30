import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, executavel, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { panelExportButton, rotuloCondiz } from '../apoio/exportar.mjs'
import { plano } from '../apoio/ficheiros.mjs'
import { bodyText, exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, modo, semSeguirTerreno } from '../apoio/painel.mjs'
import { analyseRoute, readRoutes } from '../kmz.mjs'

scenario('circular-sobre-a-area', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await semSeguirTerreno(page)
  await modo(page, /^Circular$|^Circular$/)
  await page.waitForTimeout(500)
  // o rectângulo de 2,5 x 1,8 km com o raio de 30 m dava milhares de
  // círculos: o painel explica e o KMZ fica desactivado
  let txt = await bodyText(page)
  // o erro está na secção dos círculos; o botão de exportar, na do resumo
  await abrirNoPainel(page, 'circular-4')
  check(
    'circular: demasiados círculos com o raio por omissão é um erro explicado',
    /Demasiados círculos|Too many circles/.test(txt) &&
      (await panelExportButton(page, 'circular-4').isDisabled()),
  )
  await abrirNoPainel(page, 'circular-2')
  const setField = async (re, value) => {
    const input = page.locator('label', { hasText: re }).locator('input')
    await input.fill(String(value))
    await input.press('Tab')
  }
  await setField(/^Raio|^Radius/, 150)
  await setField(/Sobreposição entre círculos|Circle overlap/, 25)
  await page.waitForTimeout(800)
  // os círculos e os pontos de cada um estão no mosaico do resumo («153 /
  // × 20 pontos»), que tem também o botão de exportar
  await abrirNoPainel(page, 'circular-4')
  const mosaico = await page.getByTestId('circular-circles').innerText()
  const m = /(\d+)\s+×\s+(\d+) (?:pontos|points)/.exec(mosaico)
  check(
    'circular: painel mostra círculos e pontos por círculo',
    Boolean(m),
    (m?.[0] ?? mosaico).replace(/\s+/g, ' '),
  )
  check(
    'circular: o conselho de sobreposição aparece com o número de círculos',
    (await page.getByTestId('circular-advice').count()) === 1,
  )
  // o botão principal escreve os voos que o painel conta, um KMZ cada
  const voos = Number(
    /(\d+) (?:blocos|blocks)/.exec(await page.getByTestId('card-circular-4').innerText())?.[1],
  )
  const [zip] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    panelExportButton(page, 'circular-4').click(),
  ])
  await zip.saveAs(join(OUT, 'circular-voos.zip'))
  const porVoo = await readRoutes(join(OUT, 'circular-voos.zip'))
  const minutos = porVoo.map((x) => Number(/<wpml:duration>([^<]+)</.exec(x.wpml)?.[1]) / 60)
  check(
    'circular: o botão principal descarrega um KMZ por voo, tantos quantos o painel diz',
    voos >= 2 &&
      porVoo.length === voos &&
      /_blocos\.zip$/.test(zip.suggestedFilename()) &&
      (await rotuloCondiz(panelExportButton(page, 'circular-4'), zip.suggestedFilename())),
    `${voos} no painel, ${porVoo.length} ficheiros de ${minutos.map((x) => x.toFixed(0)).join(' / ')} min`,
  )
  // a rota inteira num ficheiro é outra opção, e diz que não cabe na bateria
  const inteira = page
    .getByTestId('card-circular-4')
    .getByRole('button', { name: /Exportar a rota num só KMZ/ })
  check(
    'circular: a opção de um só KMZ avisa dos minutos que leva e dos que cabem',
    /Atenção: \d+ min num ficheiro, com \d+ min úteis/.test(
      await page.getByTestId('card-circular-4').innerText(),
    ),
  )
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    inteira.click(),
  ])
  await dl.saveAs(join(OUT, 'circular.kmz'))
  const routes = await readRoutes(join(OUT, 'circular.kmz'))
  const wpml = routes[0].wpml
  const r = analyseRoute(wpml, plano)
  executavel(r)
  const circles = Number(m?.[1])
  const pts = Number(m?.[2])
  const fotos = (wpml.match(/<wpml:actionActuatorFunc>takePhoto</g) || []).length
  const rumos = (wpml.match(/<wpml:waypointHeadingAngle>/g) || []).length
  check(
    'circular: KMZ com (n + 1) pontos por círculo, uma foto por ponto, rumo em todos, voo curvo contínuo',
    r.n === circles * (pts + 1) &&
      fotos === circles * pts &&
      rumos === r.n &&
      /toPointAndPassWithContinuityCurvature/.test(wpml) &&
      /gimbalPitchRotateAngle>-45</.test(wpml),
    `${r.n} waypoints, ${fotos} fotos, ${circles} círculos`,
  )
  check(
    'circular: nome do ficheiro com o tipo e o número de círculos',
    new RegExp(`_circular_n${circles}\\.kmz$`).test(dl.suggestedFilename()),
    dl.suggestedFilename(),
  )
  // a área continua a ser a do separador Área
  await modo(page, /^Área$|^Area$/)
  await page.waitForTimeout(400)
  txt = await bodyText(page)
  check('resumo do projecto conta a área e a missão circular', /2 planos|2 plans/.test(txt))
  // retirada, a missão circular deixa de contar
  await modo(page, /^Circular$|^Circular$/)
  await abrirNoPainel(page, 'circular-4')
  await page
    .getByRole('button', { name: /^(Retirar a missão circular|Remove the circular mission)/ })
    .click()
  await page.waitForTimeout(500)
  check(
    'circular retirada: o resumo volta a um só plano',
    !/\d+ planos|\d+ plans/.test(await bodyText(page)),
  )
  check('circular: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// Circular (#169): com círculos a mais, do preflight ao cartão «Círculos» e
// daí a um plano com um clique; antes dele nada muda.
scenario('circular-raio-proposto', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await modo(page, /^Circular$/)
  const cartao = page.getByTestId('card-circular-2')
  const aplicar = page.getByTestId('circular-radius-apply')
  await aplicar.waitFor({ state: 'visible', timeout: 20000 })
  const raio = cartao.locator('label', { hasText: /^Raio|^Radius/ }).locator('input')
  const conta = page.getByTestId('circular-count')
  const antes = (await conta.innerText()).replace(/\s+/g, ' ')
  check(
    'raio: sem plano, o cartão diz na mesma quantos círculos saem e o passo entre centros',
    Number(/(\d+) · máximo 400/.exec(antes)?.[1]) > 400 &&
      /Passo entre centros\s+30 m/.test(await cartao.innerText()),
    antes,
  )
  // do preflight, a partir de outra secção
  await abrirNoPainel(page, 'circular-voo')
  await page.getByTestId('preflight-pill').click()
  const item = page.getByTestId('preflight-list').locator('[data-code="plan-error"]')
  const frase = await item.innerText()
  check(
    'raio: o preflight diz os números, sem chaves por preencher',
    /Demasiados círculos \(\d+, máximo 400\)/.test(frase) && !/[{}]/.test(frase),
    frase.replace(/\s+/g, ' '),
  )
  await page.screenshot({ path: join(OUT, 'circular-raio-preflight.png') })
  await item.getByTestId('preflight-action').click()
  await aplicar.waitFor({ state: 'visible', timeout: 5000 })
  const proposta = (await page.getByTestId('circular-radius-advice').innerText()).replace(
    /\s+/g,
    ' ',
  )
  const r = Number(/Usar o raio de (\d+) m/.exec(proposta)?.[1])
  check(
    'raio: o item leva ao cartão «Círculos», que propõe o menor raio sem o aplicar',
    r > 30 && (await raio.inputValue()) === '30',
    proposta,
  )
  await page.screenshot({ path: join(OUT, 'circular-raio-proposto.png') })
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(OUT, 'circular-raio-proposto-1024.png') })
  await page.setViewportSize({ width: 1500, height: 950 })
  await aplicar.click()
  await exportReady(page)
  const n = Number(/(\d+) · máximo 400/.exec(await conta.innerText())?.[1])
  check(
    'raio: um clique aplica-o e há plano, com os círculos que a proposta dizia',
    (await raio.inputValue()) === String(r) &&
      new RegExp(`: ${n} círculos`).test(proposta) &&
      n <= 400 &&
      (await aplicar.count()) === 0,
    `raio ${await raio.inputValue()} m, ${n} círculos`,
  )
  // um passo abaixo já não cabe: era mesmo o menor
  await raio.fill(String(r - 5))
  await raio.press('Tab')
  await aplicar.waitFor({ state: 'visible', timeout: 10000 })
  check('raio: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
