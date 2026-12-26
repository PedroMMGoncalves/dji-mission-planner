import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { caixaAnel } from '../apoio/mapa.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, modo } from '../apoio/painel.mjs'

/* ---- tablet: cartões e gaveta por cima do mapa -------------------------- */
scenario('painel-estatisticas', async () => {
  // três grupos (qualidade, voo, operação); a operação diz voos, baterias e
  // o voo mais longo contra o tempo útil, com cor nos limites; e o painel é
  // o do separador aberto (antes a órbita mostrava os números da área)
  const { page, errors } = await openMission({ area: fx.rect })
  const panel = page.getByTestId('stats-panel')
  await page.getByTestId('stats-flights').waitFor({ timeout: 30000 })
  const txt = await panel.innerText()
  check(
    'estatísticas: três grupos, qualidade, voo e operação',
    /Qualidade/i.test(txt) && /\bVoo\b/i.test(txt) && /Operação/i.test(txt),
    txt.replace(/\s+/g, ' ').slice(0, 160),
  )
  const flights = async () =>
    (await page.getByTestId('stats-flights').locator('[data-tone]').innerText()).trim()
  const longest = page.getByTestId('stats-longest').locator('[data-tone]')
  check(
    'estatísticas: sem divisão, um voo comparado com o tempo útil',
    /\b1$/.test(await flights()) &&
      /^\d+:\d\d(:\d\d)? de \d+:\d\d$/.test((await longest.innerText()).trim()),
    `${await flights()} · ${await longest.innerText()}`,
  )
  // missão de um voo, muito acima do tempo útil: vermelho
  check(
    'estatísticas: o voo único passa o tempo útil e fica a vermelho',
    (await longest.getAttribute('data-tone')) === 'over',
    await longest.innerText(),
  )
  // divisão por bateria: os voos do painel são os blocos, e cabem
  await abrirNoPainel(page, 'divisao')
  await page.getByRole('button', { name: 'Bateria', exact: true }).click()
  await page.waitForTimeout(800)
  const nBlocks = await page.getByTestId('block-row').count()
  check(
    'estatísticas: com divisão, os voos são os blocos e o total aparece',
    nBlocks > 1 &&
      new RegExp(`^${nBlocks}\\b`).test(await flights()) &&
      (await page.getByTestId('stats-total').count()) === 1,
    `${nBlocks} blocos · ${await flights()}`,
  )
  check(
    'estatísticas: blocos dimensionados pela bateria não ficam a vermelho',
    (await longest.getAttribute('data-tone')) !== 'over',
    await longest.innerText(),
  )
  // órbita sem POI: nada da área no painel — sem plano, nem há cartão
  await modo(page, /^Órbita$|^Orbit$/)
  await page.waitForTimeout(500)
  const orbitTxt = (await panel.count()) > 0 ? await panel.innerText() : ''
  check(
    'estatísticas: no separador da órbita sem POI não há métricas (nem os números da área)',
    (await panel.count()) === 0 &&
      !/\bha\b/.test(orbitTxt) &&
      (await page.getByTestId('stats-flights').count()) === 0,
    orbitTxt.replace(/\s+/g, ' ').slice(0, 160),
  )
  check('estatísticas: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// O cartão das métricas e o enquadramento da área. Na janela do E2E o
// cartão abre e a área importada fica à esquerda dele e por baixo da barra
// de desenho, como no ecrã desenhado (antes ficava ao centro, com o cartão
// por cima da parte direita). Num mapa estreito (janela de 1024), sem
// escolha gravada, o cartão começa recolhido (aberto tapava meio mapa);
// aberto, pára acima da atribuição do mapa, e a escolha fica ao recarregar.
scenario('metricas-enquadramento', async () => {
  const largo = await openMission({ area: fx.rect, dem: false })
  const anel = await caixaAnel(largo.page)
  const cartao = await largo.page.getByTestId('stats-panel').boundingBox()
  const barra = await largo.page.getByTestId('map-draw-tools').boundingBox()
  check(
    'enquadramento: a área fica à esquerda do cartão das métricas aberto e por baixo da barra',
    (await largo.page.getByTestId('stats-toggle').getAttribute('aria-expanded')) === 'true' &&
      anel.x + anel.w <= cartao.x - 8 &&
      anel.y >= barra.y + barra.height + 8,
    `área ${Math.round(anel.x)}–${Math.round(anel.x + anel.w)} px e desde ${Math.round(anel.y)}; ` +
      `cartão desde ${Math.round(cartao.x)}, barra até ${Math.round(barra.y + barra.height)}`,
  )
  check('enquadramento: sem erros de página', largo.errors.length === 0, largo.errors.join(' | '))
  await largo.page.close()

  const { page, errors } = await openMission({
    area: fx.rect,
    dem: false,
    viewport: { width: 1024, height: 768 },
  })
  const toggle = page.getByTestId('stats-toggle')
  await toggle.waitFor({ timeout: 20000 })
  check(
    'mapa estreito: sem escolha gravada, as métricas começam recolhidas',
    (await toggle.getAttribute('aria-expanded')) === 'false',
  )
  await toggle.click()
  const coluna = await page.getByTestId('stats-panel').boundingBox()
  const atribuicao = await page.locator('.leaflet-control-attribution').boundingBox()
  const corpo = await toggle.getAttribute('aria-controls')
  check(
    'mapa estreito: aberto, o cartão pára acima da atribuição e o botão diz o que abre',
    (await toggle.getAttribute('aria-expanded')) === 'true' &&
      coluna.y + coluna.height <= atribuicao.y &&
      (await page.evaluate(
        (id) =>
          Boolean(
            id &&
            document.querySelector('[data-testid="stats-panel"]')?.querySelector(`[id="${id}"]`),
          ),
        corpo,
      )),
    `cartão até ${Math.round(coluna.y + coluna.height)} px, atribuição desde ${Math.round(atribuicao.y)}`,
  )
  // a gravação automática (500 ms depois da última mudança) tem de ter
  // chegado ao localStorage antes de recarregar: sem ela a página volta sem
  // área, e sem plano não há cartão das métricas (no CI recarregava antes)
  await page.waitForFunction(
    () =>
      Boolean(JSON.parse(localStorage.getItem('dji-mission-planner:project:v1') ?? 'null')?.ring),
    null,
    { timeout: 20000 },
  )
  await page.reload({ waitUntil: 'domcontentloaded' })
  await toggle.waitFor({ timeout: 20000 })
  check(
    'mapa estreito: aberto pelo operador, continua aberto ao recarregar',
    (await toggle.getAttribute('aria-expanded')) === 'true',
  )
  check('mapa estreito: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
