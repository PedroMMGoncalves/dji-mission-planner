import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { headerExport, panelExport } from '../apoio/exportar.mjs'
import { plano } from '../apoio/ficheiros.mjs'
import { clickMap } from '../apoio/mapa.mjs'
import { bodyText, exportReady, FLAT_TILE, openMission } from '../apoio/pagina.mjs'
import {
  abrirNoPainel,
  abrirNotas,
  closeDrawer,
  DOWNLOAD_GLOBAL,
  marcarPontos,
  openDrawer,
  semBloqueio,
} from '../apoio/painel.mjs'
import { analyseRoute, readRoutes } from '../kmz.mjs'

/** Espera que o elemento fique à vista; false se não ficar a tempo. */
const aparece = (locator) =>
  locator.waitFor({ timeout: 10000 }).then(
    () => true,
    () => false,
  )

// Preflight: a pastilha do cabeçalho resume bloqueios e avisos da missão
// activa e os bloqueios desactivam o botão do KMZ. Um projecto gravado com
// seguir terreno ligado mas sem relevo (rede cortada) exportava antes um
// KMZ com alturas planas, sem aviso.
// A descarga que falha volta a tentar-se passados 3 s, e entretanto o texto é
// «A descarregar o relevo da rota»: espera-se pelo da falha (aparece).
scenario('preflight-bloqueia-terreno-em-falta', async () => {
  // relevo global indisponível (rede cortada): a primeira descarga falha
  const { page, errors } = await openMission({ area: fx.rect, dem: false, globalTerrain: false })
  const pill = page.getByTestId('preflight-pill')
  await page.waitForTimeout(1500)
  const exportBtn = headerExport(page)
  check(
    'preflight: sem relevo sobre a rota é um bloqueio e o KMZ fica desactivado',
    (await pill.count()) === 1 &&
      /1 bloqueio|1 blocker/.test(await pill.innerText()) &&
      !(await exportBtn.isEnabled()),
    await pill.innerText(),
  )
  // o cartão 7 diz o bloqueio ao pé dos botões cinzentos, sem abrir a pastilha (M3-U6)
  await abrirNoPainel(page, 'resumo')
  const caixa7 = page.getByTestId('summary-blockers')
  check(
    'preflight: o cartão 7 diz o bloqueio do relevo e oferece a lista',
    (await caixa7.count()) === 1 &&
      (await aparece(
        caixa7
          .filter({
            hasText: /Não há dados de relevo na rota|There is no terrain data/,
          })
          .filter({ has: page.getByRole('button', { name: /Ver todos|See all/ }) }),
      )),
    (await caixa7.innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160),
  )
  await pill.click()
  const list = page.getByTestId('preflight-list')
  check(
    'preflight: a lista explica a falha e oferece a descarga do relevo global',
    await aparece(
      list
        .filter({
          hasText: /Não há dados de relevo na rota|There is no terrain data/,
        })
        .filter({ has: page.getByRole('button', { name: DOWNLOAD_GLOBAL }) }),
    ),
    (await list.innerText()).slice(0, 200),
  )

  // a rede volta: a descarga (do botão ou da nova tentativa automática)
  // traz o relevo e a exportação fica disponível
  await page.route(/elevation-tiles-prod\/terrarium\//, (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: FLAT_TILE }),
  )
  // pelo botão, ou pela nova tentativa automática, se chegar antes
  const dl = list.getByRole('button', { name: DOWNLOAD_GLOBAL })
  if ((await dl.count()) > 0) await dl.click({ timeout: 5000 }).catch(() => {})
  await exportReady(page)
  check(
    'preflight: com o relevo global o bloqueio desaparece',
    semBloqueio(await pill.innerText()),
    await pill.innerText(),
  )
  await abrirNotas(page)
  check(
    'preflight: a lista fica com o lembrete das alturas relativas',
    /descolagem|take-off/.test(await page.getByTestId('preflight-list').innerText()),
  )

  // projecto gravado com seguir terreno ligado e sem relevo ao recarregar:
  // um só bloqueio (o do relevo), não dois
  await page.waitForTimeout(1200) // autosave com debounce de 500 ms
  await page.evaluate(() => {
    const raw = localStorage.getItem('dji-mission-planner:project:v1')
    const p = JSON.parse(raw)
    p.terrainFollow = { enabled: true, tolerance: 5 }
    localStorage.setItem('dji-mission-planner:project:v1', JSON.stringify(p))
  })
  // rede outra vez cortada e cache de tiles vazia (senão o relevo vinha da
  // cache persistente, como no campo sem rede)
  await page.unroute(/elevation-tiles-prod\/terrarium\//)
  await page.evaluate(async () => {
    for (const k of await caches.keys()) await caches.delete(k)
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('preflight-pill').waitFor({ state: 'attached', timeout: 20000 })
  await page.waitForTimeout(1500)
  const pill2 = page.getByTestId('preflight-pill')
  check(
    'preflight: seguir terreno sem relevo continua a ser um só bloqueio',
    /1 bloqueio|1 blocker/.test(await pill2.innerText()) && !(await exportBtn.isEnabled()),
    await pill2.innerText(),
  )
  await abrirNoPainel(page, 'voo')
  const voo = page.getByTestId('card-voo')
  check(
    'cartão 3: «Seguir o terreno» sem relevo avisa, com o botão para o descarregar',
    (await aparece(voo.getByTestId('follow-no-terrain'))) &&
      (await voo.getByRole('button', { name: DOWNLOAD_GLOBAL }).count()) === 1,
  )

  // com o MDT importado o bloqueio desaparece e a exportação volta
  await page.locator('input[accept=".tif,.tiff"]').setInputFiles(fx.dem)
  await exportReady(page)
  check(
    'preflight: com o MDT carregado o bloqueio desaparece',
    !/bloqueio|blocker/.test(await page.getByTestId('preflight-pill').innerText()) ||
      /0 bloqueios|0 blockers/.test(await page.getByTestId('preflight-pill').innerText()),
  )
  check(
    'cartão 3: com relevo, o aviso sai',
    (await voo.getByTestId('follow-no-terrain').count()) === 0,
  )
  check('preflight: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

scenario('inspeccao-sem-relevo-bloqueia', async () => {
  // pontos de inspecção: missão própria, fora do preflight da área, mas com
  // a mesma regra; sem relevo o KMZ fica desactivado e o painel diz porquê
  const { page, errors } = await openMission({ area: fx.rect, dem: false, globalTerrain: false })
  // os pontos de inspecção estão na gaveta do cartão «Extras»; aberta, a
  // gaveta fica por cima da parte oeste da área: fecha-se para marcar e
  // volta a abrir-se para terminar
  await openDrawer(page, 'extras')
  await marcarPontos(page).click()
  await closeDrawer(page)
  await clickMap(page, 1150, 980)
  await clickMap(page, 1670, 1165)
  await openDrawer(page, 'extras')
  await marcarPontos(page).click()
  const btn = page.getByRole('button', { name: /^Exportar KMZ$|^Export KMZ$/ })
  await page.waitForTimeout(800)
  check(
    'inspecção: sem relevo o KMZ fica desactivado e o painel explica',
    (await btn.count()) === 1 &&
      !(await btn.isEnabled()) &&
      /Sem relevo sob os pontos|No terrain under the points/.test(await bodyText(page)),
  )
  // a rede volta: o relevo chega e a exportação fica disponível
  await page.route(/elevation-tiles-prod\/terrarium\//, (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: FLAT_TILE }),
  )
  // pelo botão do preflight, ou pela nova tentativa automática, se chegar antes
  await page.getByTestId('preflight-pill').click()
  const dl = page.getByTestId('preflight-list').getByRole('button', { name: DOWNLOAD_GLOBAL })
  if ((await dl.count()) > 0) await dl.click({ timeout: 5000 }).catch(() => {})
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('button')].some(
        (b) => /^(Exportar KMZ|Export KMZ)$/.test(b.textContent.trim()) && !b.disabled,
      ),
    null,
    { timeout: 40000 },
  )
  const routes = await readRoutes(
    await panelExport(page, /^Exportar KMZ$|^Export KMZ$/, join(OUT, 'inspeccao.kmz')),
  )
  const r = analyseRoute(routes[0].wpml, plano)
  check('inspecção: com relevo exporta um ponto por marca', r.n === 2, `${r.n} waypoints`)
  check('inspecção: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
