import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportKmz, headerExport } from '../apoio/exportar.mjs'
import { clickMap, RECT_M } from '../apoio/mapa.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import {
  abrirNoPainel,
  abrirNotas,
  closeDrawer,
  configure,
  modo,
  openDrawer,
} from '../apoio/painel.mjs'
import { readRoutes } from '../kmz.mjs'

/* ---- botões do preflight (#160) ------------------------------------------ */
// Cada item resolve-se ou leva ao sítio: o ponto de calibração e a base no
// mapa, a divisão por blocos, a gaveta do desenho. Nada muda antes do
// clique; as notas vêm fechadas. E os waypoints das Métricas, do cartão 3 e
// dos KMZ são os mesmos (#165).
scenario('preflight-botoes', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await modo(page, /^(Geofísica|Geophysics)$/)
  await configure(page, { tf: true })
  await exportReady(page)
  const lista = page.getByTestId('preflight-list')
  const abrir = async () => {
    if ((await lista.count()) === 0) await page.getByTestId('preflight-pill').click()
  }
  const botao = (code) => lista.locator(`[data-code="${code}"]`).getByTestId('preflight-action')
  const guardado = async () => {
    await page.waitForTimeout(1200)
    return JSON.parse(
      await page.evaluate(() => localStorage.getItem('dji-mission-planner:project:v1')),
    )
  }

  // as notas fechadas, com a contagem; os avisos à vista
  await abrir()
  const notas = page.getByTestId('preflight-notes')
  const aviso = lista.locator('[data-code="mag-cal-unplaced"]')
  const nota = lista.locator('[data-code="heights-relative"]')
  check(
    'botões: as notas vêm fechadas com a contagem, e os avisos à vista',
    (await notas.getAttribute('aria-expanded')) === 'false' &&
      /\d+/.test(await notas.innerText()) &&
      (await aviso.isVisible()) &&
      !(await nota.isVisible()),
    (await notas.innerText()).replace(/\s+/g, ' '),
  )
  await page.screenshot({ path: join(OUT, 'preflight-botoes-lista.png') })
  await abrirNotas(page)
  check(
    'botões: abertas, as notas lêem-se, e nenhuma é a do primeiro voo',
    (await nota.isVisible()) &&
      (await lista.locator('[data-code^="unverified-combo"]').count()) === 0 &&
      !/primeiro voo desta/i.test(await lista.innerText()),
    (await nota.innerText()).slice(0, 160),
  )

  // o ponto de calibração: a lista fecha, nada muda, e o clique no mapa marca-o
  check(
    'botões: o rótulo diz o que faz',
    (await botao('mag-cal-unplaced').innerText()) === 'Escolher o ponto no mapa',
  )
  await botao('mag-cal-unplaced').click()
  const semPonto = await guardado()
  check(
    'botões: escolher o ponto fecha a lista e não marca nada sem o clique',
    (await lista.count()) === 0 && semPonto.params.magCalPlaced === false,
  )
  await clickMap(page, (RECT_M.x0 + RECT_M.x1) / 2, (RECT_M.y0 + RECT_M.y1) / 2)
  const comPonto = await guardado()
  check(
    'botões: o clique no mapa marca o ponto e o aviso sai',
    comPonto.params.magCalPlaced === true && (await aviso.count()) === 0,
  )

  // marcar a base, a partir da nota
  await abrir()
  await abrirNotas(page)
  const semBase = lista.locator('[data-code^="no-base"]').getByTestId('preflight-action')
  await semBase.click()
  const antesDaBase = (await guardado()).bases?.length ?? 0
  await clickMap(page, RECT_M.x0 + 60, RECT_M.y0 + 60)
  const depoisDaBase = (await guardado()).bases?.length ?? 0
  check(
    'botões: «Marcar a base no mapa» espera pelo clique e marca a base',
    antesDaBase === 0 && depoisDaBase === 1,
    `${antesDaBase} → ${depoisDaBase}`,
  )

  // a gaveta do cartão 3, e o foco de volta ao «Mais opções» dela
  await abrir()
  await abrirNotas(page)
  await botao('mag-edge').click()
  const gaveta = page.getByTestId('drawer-voo')
  await gaveta.waitFor({ state: 'visible', timeout: 5000 })
  const fechada = (await lista.count()) === 0
  await page.screenshot({ path: join(OUT, 'preflight-botoes-gaveta.png') })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  check(
    'botões: «Abrir «Desenho do levantamento»» abre a gaveta e fecha a lista; Esc devolve o foco',
    fechada &&
      !(await gaveta.isVisible()) &&
      (await page.evaluate(() => document.activeElement?.dataset?.testid)) === 'card-more-voo',
    await page.evaluate(() => document.activeElement?.dataset?.testid ?? ''),
  )

  // os waypoints: Métricas, gaveta do cartão 3 e KMZ, com a missão em vários voos
  await openDrawer(page, 'voo')
  await page.getByTestId('mag-overhead').fill('27')
  await page.getByTestId('mag-overhead').press('Tab')
  await closeDrawer(page)
  await configure(page, { split: 'Linhas' })
  await exportReady(page)
  await abrirNoPainel(page, 'voo')
  const toggle = page.getByTestId('stats-toggle')
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click()
  const nMetricas = Number(
    await page.getByTestId('stats-waypoints').locator('[data-tone]').innerText(),
  )
  const nCartao = Number(
    /(\d+) waypoints com altura própria/.exec(
      await page.getByTestId('mag-follow-result').textContent(),
    )?.[1],
  )
  const rotulo = await headerExport(page).innerText()
  await page.screenshot({ path: join(OUT, 'preflight-botoes-voos.png') })
  const rotas = await readRoutes(await exportKmz(page, join(OUT, 'botoes-voos.zip')))
  const nKmz = rotas.reduce((n, r) => n + (r.wpml.match(/<wpml:index>/g) ?? []).length, 0)
  check(
    'waypoints: as Métricas, a gaveta do cartão 3 e os KMZ dizem o mesmo número',
    rotas.length >= 2 && nMetricas > 0 && nMetricas === nCartao && nMetricas === nKmz,
    `métricas ${nMetricas}, cartão 3 ${nCartao}, KMZ ${nKmz} em ${rotas.length} voos`,
  )
  check(
    'exportar: o rótulo diz o destino e quantos voos saem',
    rotulo.trim() === `Exportar para o Pilot 2 (${rotas.length} voos)`,
    rotulo.trim(),
  )

  // vários voos do mesmo aviso: um assunto, com o pior caso, e a tabela fechada
  await page.evaluate(() => document.activeElement?.blur())
  await abrir()
  const vlos = lista.locator('[data-level="warn"][data-code="block-vlos"]')
  const verVoos = vlos.getByTestId('preflight-rows')
  const tabela = vlos.locator('table')
  const fechadaAntes = !(await tabela.isVisible())
  const frase = (await vlos.innerText()).replace(/\s+/g, ' ')
  await verVoos.click()
  check(
    'botões: «Ver voos» abre a tabela, que vem fechada, e a frase já diz o pior caso',
    fechadaAntes &&
      (await tabela.isVisible()) &&
      (await tabela.locator('tbody tr').count()) ===
        Number(await vlos.getAttribute('data-group')) &&
      /chega a \d+ m da base/.test(frase),
    frase.slice(0, 200),
  )
  const assuntos = await lista.locator('li[data-level="warn"]').count()
  const avisosDe = (texto) => Number(/(\d+) avisos?/.exec(texto)?.[1])
  const cabecalho = await page.getByTestId('preflight-verdict').innerText()
  const pastilha = await page.getByTestId('preflight-pill').innerText()
  check(
    'botões: o cabeçalho e a pastilha contam assuntos, não voos',
    /^Pode exportar ·/.test(cabecalho.trim()) &&
      avisosDe(cabecalho) === assuntos &&
      avisosDe(pastilha) === assuntos,
    `${cabecalho} | ${pastilha} | ${assuntos}`,
  )

  // um aviso que leva a um cartão: o foco no título dele, e a página no sítio
  await lista
    .getByTestId('preflight-action')
    .filter({ hasText: /^Abrir «(Parâmetros de voo|Divisão em voos|Bases e segurança)»/ })
    .first()
    .click()
  await page.waitForTimeout(300)
  const foco = await page.evaluate(() => ({
    cartao: document.activeElement?.closest('[data-testid^="card-"]')?.dataset.testid ?? '',
    aberto: document.activeElement?.getAttribute('aria-expanded'),
    topo: document.querySelector('header').getBoundingClientRect().top,
  }))
  check(
    'botões: «Abrir …» abre o cartão com o foco no título, sem rolar a página',
    foco.cartao !== '' && foco.aberto === 'true' && foco.topo === 0,
    JSON.stringify(foco),
  )

  // na quadrícula, com a base marcada, a calibração entra; os voos é que ficam por
  // ligar, e o botão muda a divisão (em «Bateria» já se ligam: bateria-ligada.mjs)
  await openDrawer(page, 'voo')
  await page.getByTestId('mag-overhead').fill('2')
  await page.getByTestId('mag-overhead').press('Tab')
  await closeDrawer(page)
  await configure(page, { split: 'Quadrícula' })
  await abrir()
  const blocos = botao('mag-flights-unlinked-cells')
  await blocos.waitFor({ state: 'visible', timeout: 10000 })
  const rotuloBlocos = await blocos.innerText()
  const antesDividir = (await guardado()).split.mode
  check(
    'botões: com a base marcada, a calibração entra na quadrícula',
    (await lista.locator('[data-code="mag-cal-cells"]').count()) === 0,
  )
  await blocos.click()
  check(
    'botões: «Mudar a divisão para «Blocos»» muda-a, e o aviso sai',
    rotuloBlocos === 'Mudar a divisão para «Blocos»' &&
      antesDividir === 'tiles' &&
      (await guardado()).split.mode === 'blocks' &&
      (await lista.locator('[data-code="mag-flights-unlinked-cells"]').count()) === 0,
    `${antesDividir} → ${(await guardado()).split.mode}`,
  )
  check('botões: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
