import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, executavel, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { headerKml, headerMenu, panelExport, panelExportButton } from '../apoio/exportar.mjs'
import { plano } from '../apoio/ficheiros.mjs'
import { clickMap } from '../apoio/mapa.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, modo, pillText } from '../apoio/painel.mjs'
import { analyseRoute, readRoutes } from '../kmz.mjs'

scenario('fachada-desenhada', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await modo(page, /^Face$/)
  // a seta do botão de exportar tem o KML da área em todos os separadores,
  // como o botão que o cabeçalho tinha; na Face é o único item
  const menuFace = await headerMenu(page)
  const itensFace = await menuFace
    .getByRole('menuitem')
    .evaluateAll((els) => els.map((e) => e.innerText.split('\n')[0].trim()))
  const kmlFace = await (await headerKml(page)).isEnabled()
  await page.keyboard.press('Escape')
  check(
    'fachada: a seta do cabeçalho tem o KML da área, activo com a área',
    itensFace.join(' | ') === 'Exportar KML da área' && kmlFace,
    itensFace.join(' | '),
  )
  await page.getByRole('button', { name: /^Desenhar$|^Draw$/ }).click()
  await clickMap(page, 705, 1050)
  await clickMap(page, 2195, 1050)
  await page.getByRole('button', { name: /^Concluir$|^Finish$/ }).click()
  await page.waitForTimeout(800)
  await abrirNoPainel(page, 'fachada-4')
  const routes = await readRoutes(
    await panelExport(page, panelExportButton(page, 'fachada-4'), join(OUT, 'fachada.kmz')),
  )
  const wpml = routes[0].wpml
  const rumos = [...wpml.matchAll(/<wpml:waypointHeadingAngle>([-\d.]+)</g)].map((m) =>
    Number(m[1]),
  )
  const r = analyseRoute(wpml, plano)
  executavel(r)
  check(
    'fachada: passagens empilhadas com rumo fixo em [-180, 180] e uma foto por waypoint',
    r.n >= 4 &&
      rumos.length === r.n &&
      rumos.every((h) => h >= -180 && h <= 180) &&
      (wpml.match(/takePhoto/g) ?? []).length >= r.n,
    `${r.n} waypoints, ${rumos.length} rumos`,
  )
  // sem DSM local, o aviso do afastamento não verificado está no preflight,
  // não só na caixa do painel (M3-U1)
  await page.getByTestId('preflight-pill').click()
  const lista = await page.getByTestId('preflight-list').innerText()
  check(
    'fachada: o preflight avisa que o afastamento não foi verificado contra o terreno',
    /aviso|warning/.test(await pillText(page)) &&
      /Não é possível verificar a distância à face|distance to the face cannot be checked/.test(
        lista,
      ),
    `${await pillText(page)} | ${lista.replace(/\s+/g, ' ').slice(0, 160)}`,
  )
  // o botão do aviso muda para o separador da área e abre o cartão do relevo
  await page
    .getByTestId('preflight-list')
    .locator('[data-code="face-unverified"]')
    .getByRole('button', { name: 'Abrir «Área e relevo» no separador «Área»' })
    .click()
  const cartaoArea = page.getByTestId('card-area').locator(':scope > h3 > button')
  await cartaoArea.waitFor({ state: 'visible', timeout: 5000 })
  check(
    'fachada: o botão do aviso fecha a lista e abre «Área e relevo» no separador «Área»',
    (await cartaoArea.getAttribute('aria-expanded')) === 'true' &&
      (await page.getByTestId('preflight-list').count()) === 0,
  )
  check('fachada: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// Face em L: as fotografias do canto ficam em posições diferentes ao longo
// da linha afastada, com o rumo a rodar entre os das duas faces; nunca no
// mesmo ponto, que a DJI recusa (o preflight bloqueava a exportação de
// qualquer face com cantos). A espera em cada foto sai como acção hover
// antes do disparo, e o prolongamento das pontas desloca a primeira foto
// meia imagem para lá da ponta.
scenario('fachada-em-l', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await modo(page, /^Face$/)
  await page.getByRole('button', { name: /^Desenhar$|^Draw$/ }).click()
  await clickMap(page, 705, 1050)
  await clickMap(page, 1820, 1050)
  await clickMap(page, 1820, 1605)
  await page.getByRole('button', { name: /^Concluir$|^Finish$/ }).click()
  // a espera em cada foto está na secção «Captura»
  await abrirNoPainel(page, 'fachada-captura')
  const espera = page
    .locator('label', { hasText: /Espera em cada foto|Wait at each photo/ })
    .locator('input')
  await espera.fill('2')
  await espera.press('Tab')
  await page.waitForTimeout(800)
  await abrirNoPainel(page, 'fachada-4')
  const exportar = panelExportButton(page, 'fachada-4')
  check('fachada em L: a exportação fica disponível', await exportar.isEnabled())
  const [rota] = await readRoutes(await panelExport(page, exportar, join(OUT, 'fachada-l.kmz')))
  const r = analyseRoute(rota.wpml, plano)
  executavel(r)
  check(
    'fachada em L: waypoints seguidos a mais de 2 m, sem fotos sobrepostas no canto',
    r.minStep3DM > 2,
    `passo mínimo ${r.minStep3DM.toFixed(2)} m`,
  )
  // os dois rumos mais frequentes são os das faces; os do canto ficam entre eles
  const norm = (h) => ((Math.round(h) % 360) + 360) % 360
  const ang = (x, y) => Math.abs(((x - y + 540) % 360) - 180)
  const rumos = [...rota.wpml.matchAll(/<wpml:waypointHeadingAngle>([-\d.]+)</g)].map((m) =>
    norm(Number(m[1])),
  )
  const freq = new Map()
  for (const h of rumos) freq.set(h, (freq.get(h) ?? 0) + 1)
  const [a, b] = [...freq.entries()].sort((x, y) => y[1] - x[1]).map(([h]) => h)
  const canto = rumos.filter(
    (h) => ang(h, a) > 2 && ang(h, b) > 2 && ang(h, a) + ang(h, b) <= ang(a, b) + 1,
  )
  check(
    'fachada em L: as duas faces a ~90° e rumos intermédios no canto',
    Math.abs(ang(a, b) - 90) <= 3 && canto.length >= 1,
    `faces a ${a}° e ${b}°, ${canto.length} no canto`,
  )
  const fotos = (rota.wpml.match(/<wpml:actionActuatorFunc>takePhoto</g) ?? []).length
  const esperas = [
    ...rota.wpml.matchAll(
      /<wpml:actionActuatorFunc>hover<\/wpml:actionActuatorFunc>\s*<wpml:actionActuatorFuncParam>\s*<wpml:hoverTime>([\d.]+)</g,
    ),
  ].map((m) => Number(m[1]))
  check(
    'fachada em L: uma espera de 2 s (hover) antes de cada foto',
    fotos === r.n && esperas.length === fotos && esperas.every((x) => x === 2),
    `${fotos} fotos, ${esperas.length} esperas`,
  )
  // prolongamento: sem ele, a primeira foto recua o que o painel diz (o
  // interruptor e a dica estão nos parâmetros da face)
  await abrirNoPainel(page, 'fachada-2')
  const dica = await page
    .locator('p', { hasText: /para lá das pontas|beyond the ends/ })
    .innerText()
  const extM = Number(/(\d+(?:\.\d+)?) m (?:para lá|beyond)/.exec(dica)?.[1])
  await page.getByTestId('face-extend-ends').uncheck()
  await page.waitForTimeout(800)
  await abrirNoPainel(page, 'fachada-4')
  const [semPontas] = await readRoutes(
    await panelExport(page, exportar, join(OUT, 'fachada-l-sem-pontas.kmz')),
  )
  const [x0, y0] = r.points[0]
  const [x1, y1] = analyseRoute(semPontas.wpml, plano).points[0]
  check(
    'fachada em L: o prolongamento põe a primeira foto meia imagem para lá da ponta',
    extM > 0 && Math.abs(Math.hypot(x1 - x0, y1 - y0) - extM) < 0.5,
    `${Math.hypot(x1 - x0, y1 - y0).toFixed(2)} m no KMZ, ${extM} m no painel`,
  )
  check('fachada em L: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// V muito fechado (deflexão de 150°, braços de 40 m), voado do lado de
// dentro a 5 m com 90 % de sobreposição: ao longo da linha afastada as fotos
// ficavam a um passo, mas através do vértice da esquadria duas seguidas
// ficavam perto de mais e o preflight bloqueava a exportação. Com 90 % de
// sobreposição a 5 m são os parâmetros que pedem fotos a menos dos 2 m que a DJI
// aceita: aí fica bloqueada, e com 65 % sai (#283). A linha de
// base entra pelo projecto gravado, em coordenadas exactas: a distância
// através do vértice depende de onde as amostras caem, e um desenho à mão
// podia cair num sítio bom.
scenario('fachada-v-fechado-por-dentro', async () => {
  const lat0 = 38.7
  const mLon = 111320 * Math.cos((lat0 * Math.PI) / 180)
  const LL = (x, y) => [-9.14 + x / mLon, lat0 + y / 110574]
  const a = (150 * Math.PI) / 180
  const baseline = [LL(0, 0), LL(40, 0), LL(40 + 40 * Math.cos(a), 40 * Math.sin(a))]
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  const comSobreposicao = async (verticalOverlapPct, horizontalOverlapPct) => {
    await page.waitForTimeout(1200) // autosave com debounce de 500 ms
    await page.evaluate(
      ([b, sobreposicoes]) => {
        const p = JSON.parse(localStorage.getItem('dji-mission-planner:project:v1'))
        p.missionMode = 'face'
        const face = { baseline: b, heightM: 6, standoffM: 5, side: 'left' }
        p.faceConfig = { ...p.faceConfig, ...face, ...sobreposicoes }
        localStorage.setItem('dji-mission-planner:project:v1', JSON.stringify(p))
      },
      [baseline, { verticalOverlapPct, horizontalOverlapPct }],
    )
    await page.reload({ waitUntil: 'domcontentloaded' })
    // a secção do resumo, com o botão de exportar, abre-se depois de o painel aparecer
    await page.getByTestId('card-fachada-4').waitFor({ timeout: 20000 })
    await abrirNoPainel(page, 'fachada-4')
    const exportar = panelExportButton(page, 'fachada-4')
    await exportar.waitFor({ timeout: 20000 })
    await page.waitForTimeout(1500)
    return exportar
  }
  const bloqueado = await comSobreposicao(70, 90)
  check(
    'V fechado por dentro: fotos pedidas a menos de 2 m bloqueiam a exportação',
    await bloqueado.isDisabled(),
    (await pillText(page)).replace(/\s+/g, ' '),
  )
  const exportar = await comSobreposicao(40, 65)
  check(
    'V fechado por dentro: a exportação fica disponível',
    await exportar.isEnabled(),
    (await pillText(page)).replace(/\s+/g, ' '),
  )
  const [rota] = await readRoutes(await panelExport(page, exportar, join(OUT, 'fachada-v.kmz')))
  const r = analyseRoute(rota.wpml, plano)
  executavel(r)
  check(
    'V fechado por dentro: fotos seguidas a mais de 2 m',
    r.minStep3DM > 2,
    `passo mínimo ${r.minStep3DM.toFixed(2)} m, ${r.n} waypoints`,
  )
  check('V fechado por dentro: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
