import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { clickMap, noEcra, RECT_M } from '../apoio/mapa.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import {
  abrirNoPainel,
  abrirNotas,
  configure,
  DESENHAR_EIXO,
  label,
  MARCAR_BASE,
  modo,
  semSeguirTerreno,
} from '../apoio/painel.mjs'

// Face, Órbita, Corredor e Circular (#171): o plano da área fica em segundo
// plano e não se mexe, os cliques chegam ao desenho, e cada modo diz o que é
// seu (a folga, a altura herdada, a segurança resumida, os bloqueios).
scenario('modos-sobre-a-area', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await semSeguirTerreno(page)
  await configure(page, { split: 'Bateria' })
  await page.locator('.block-cell-1').first().waitFor({ state: 'attached', timeout: 20000 })
  const guardado = async () => {
    await page.waitForTimeout(1200)
    return JSON.parse(
      await page.evaluate(() => localStorage.getItem('dji-mission-planner:project:v1')),
    )
  }
  const daArea = (p) => JSON.stringify([p.ring, p.disabledTiles, p.split])
  const antes = daArea(await guardado())
  // arrastar a partir do canto da área, como quem apanha um vértice
  const arrastaCanto = async () => {
    const [x, y] = await noEcra(page, RECT_M.x0, RECT_M.y0)
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 60, y - 60, { steps: 6 })
    await page.mouse.up()
    await page.waitForTimeout(300)
  }
  const fundo = () =>
    page.evaluate(() => {
      const pane = document.querySelector('.leaflet-area-back-pane')
      return {
        anel: Boolean(pane?.querySelector('path.area-ring')),
        celulas: pane?.querySelectorAll('path.block-cell').length ?? 0,
        faixas: Boolean(pane?.querySelector('canvas')),
        pegas: document.querySelectorAll('.vertex-handle, .midpoint-handle').length,
        opacidade: Number(getComputedStyle(pane).opacity),
      }
    })
  const emFundo = (f) =>
    f.anel && f.celulas > 1 && f.faixas && f.pegas === 0 && f.opacidade > 0.2 && f.opacidade < 0.7

  // Face: o pé desenha-se por cima das células
  await modo(page, /^Face$/)
  await arrastaCanto()
  const naFace = await fundo()
  await page.getByRole('button', { name: /^(Desenhar|Draw)$/ }).click()
  await clickMap(page, 900, 900)
  await clickMap(page, 1300, 1000)
  await page.getByRole('button', { name: /^Concluir$|^Finish$/ }).click()
  await page.waitForTimeout(500)
  const legenda = page.getByTestId('map-legend')
  await legenda.getByTestId('map-legend-toggle').click()
  const naLegenda = (await legenda.innerText()).replace(/\s+/g, ' ')
  await page.screenshot({ path: join(OUT, 'modos-area-face.png') })
  await legenda.getByTestId('map-legend-polygon').click()
  await legenda.getByTestId('map-legend-lines').click()
  const semArea = await page.evaluate(
    () => document.querySelectorAll('.leaflet-area-back-pane path').length,
  )
  await legenda.getByTestId('map-legend-polygon').click()
  await legenda.getByTestId('map-legend-lines').click()
  await legenda.getByTestId('map-legend-toggle').click()
  const comFace = await guardado()
  check(
    'fundo: na Face, a área em segundo plano, sem pegas; arrastar e clicar não lhe mexem',
    emFundo(naFace) && daArea(comFace) === antes,
    JSON.stringify(naFace),
  )
  check(
    'fundo: os cliques por cima da área desenham o pé da face',
    comFace.faceConfig.baseline?.length === 2,
  )
  check(
    'fundo: a legenda diz que a área está em segundo plano, e os interruptores escondem-na',
    (naLegenda.match(/Da missão de área, em segundo plano/g) ?? []).length === 2 && semArea === 0,
    `${naLegenda.slice(0, 200)} · ${semArea}`,
  )

  // Órbita: o POI por cima das células, e a folga com o conselho da órbita
  await modo(page, /^Órbita$|^Orbit$/)
  await arrastaCanto()
  await page.getByRole('button', { name: /^(Marcar POI|Mark POI)/ }).click()
  await clickMap(page, 1450, 1050)
  await abrirNoPainel(page, 'orbita-3')
  const nivel = page.locator('label', { hasText: /Primeiro nível|First level/ }).locator('input')
  await nivel.fill('5')
  await nivel.press('Tab')
  const naOrbita = await fundo()
  const comOrbita = await guardado()
  check(
    'fundo: na Órbita, igual; o clique marca o POI',
    emFundo(naOrbita) && daArea(comOrbita) === antes && comOrbita.orbitConfig.poi?.length === 2,
    JSON.stringify(naOrbita),
  )
  await page.getByTestId('preflight-pill').click()
  await abrirNotas(page)
  const lista = page.getByTestId('preflight-list')
  const folga = await lista
    .locator('[data-code="clearance-low-orbit"], [data-code="terrain-collision-orbit"]')
    .innerText()
  const alturas = await lista.locator('[data-code="heights-relative-orbit"]').innerText()
  check(
    'órbita: a folga manda subir o «Primeiro nível», e as alturas são do chão do POI',
    /Primeiro nível/.test(folga) &&
      !/Seguir o terreno/.test(folga) &&
      /solo no ponto de interesse/.test(alturas) &&
      !/mínima da área/.test(alturas),
    folga.replace(/\s+/g, ' '),
  )
  await page.screenshot({ path: join(OUT, 'modos-area-orbita.png') })
  await page.keyboard.press('Escape')

  // Corredor: desenho por cima da área, altura herdada, segurança e resumo
  await modo(page, /^Corredor$|^Corridor$/)
  await arrastaCanto()
  await page.getByRole('button', { name: DESENHAR_EIXO }).click()
  await clickMap(page, 330, 905)
  await clickMap(page, 1450, 1275)
  await clickMap(page, 2565, 905)
  await page.getByRole('button', { name: /^Concluir$|^Finish$/ }).click()
  await page.waitForTimeout(500)
  const noCorredor = await fundo()
  const comCorredor = await guardado()
  check(
    'fundo: no Corredor, igual; os cliques desenham o eixo',
    emFundo(noCorredor) &&
      daArea(comCorredor) === antes &&
      comCorredor.corridorConfig.centreline?.length === 3,
    JSON.stringify(noCorredor),
  )
  const voo = page.getByTestId('card-corredor-2')
  const herdada = await voo.innerText()
  await abrirNoPainel(page, 'corredor-2')
  await page.screenshot({ path: join(OUT, 'modos-area-corredor.png') })
  await page.getByTestId('corridor-own-params-change').click()
  const foco = await page.evaluate(
    () => document.activeElement?.closest('label')?.innerText ?? document.activeElement?.tagName,
  )
  check(
    'corredor: a altura diz que é da Área, e o botão muda-a só ali, com o foco no campo',
    /Da Área: 100 m/.test(herdada) &&
      /Altura acima da descolagem/.test(foco) &&
      (await page.getByTestId('corridor-own-params').isChecked()) &&
      /Próprias: 100 m/.test(await voo.innerText()),
    foco,
  )
  // sobre as colinas, o corredor plano bloqueia: o último cartão di-lo
  const resumo = page.getByTestId('card-corredor-5')
  const comBloqueio = await resumo.innerText()
  await abrirNoPainel(page, 'corredor-3')
  await label(page, /cada passagem sobre o seu solo/).check()
  await exportReady(page)
  check(
    'corredor: o resumo do último cartão diz os bloqueios, ou «sem bloqueios»',
    /\d+ bloqueios?/.test(comBloqueio) && /sem bloqueios/.test(await resumo.innerText()),
    (await resumo.innerText()).replace(/\s+/g, ' '),
  )

  // segurança resumida; a altura de regresso baixa demais traz-se à vista
  await abrirNoPainel(page, 'corredor-voos')
  await page.getByTestId('card-corredor-voos').getByRole('button', { name: MARCAR_BASE }).click()
  await clickMap(page, 400, 600)
  await abrirNoPainel(page, 'corredor-seguranca')
  const seguranca = page.getByTestId('card-corredor-seguranca')
  const rth = seguranca.getByTestId('safety-rth-height')
  const caixa = seguranca.getByRole('button', { name: /^Acções de segurança$/ })
  check(
    'segurança: no Corredor vem resumida, como na Face, com o RTH à vista',
    (await caixa.getAttribute('aria-expanded')) === 'false' &&
      !(await rth.isVisible()) &&
      /RTH no fim/.test(await caixa.innerText().then(() => seguranca.innerText())) &&
      (await seguranca.getByTestId('safety-rth').isVisible()),
  )
  await page.screenshot({ path: join(OUT, 'modos-area-seguranca.png') })
  await caixa.click()
  await rth.fill('20')
  await rth.press('Tab')
  await caixa.click()
  // baixo, sobre as colinas: o regresso a direito passa-lhes rente
  await abrirNoPainel(page, 'corredor-2')
  const altura = voo
    .locator('label', { hasText: /Altura acima da descolagem|Height above take-off/ })
    .locator('input')
  await altura.fill('30')
  await altura.press('Tab')
  await page.getByTestId('preflight-pill').click()
  const regresso = lista.locator('[data-code="return-collision"], [data-code="return-low"]')
  await regresso.waitFor({ state: 'visible', timeout: 10000 })
  await regresso.getByTestId('preflight-action').click()
  await page.waitForTimeout(400)
  check(
    'segurança: o botão do preflight abre a caixa: a altura de regresso fica à vista',
    (await rth.isVisible()) && (await caixa.getAttribute('aria-expanded')) === 'true',
  )

  // Circular: o polígono é o do modo; só as células da divisão são da área
  await modo(page, /^(Área|Area)$/)
  await configure(page, { split: 'Voo único' })
  await modo(page, /^Circular$/)
  await page.waitForTimeout(500)
  const noCircular = await fundo()
  check(
    'circular: o polígono fica em primeiro plano, com os vértices',
    !noCircular.anel && noCircular.pegas === 8,
    JSON.stringify(noCircular),
  )
  await abrirNoPainel(page, 'circular-voo')
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: join(OUT, 'modos-area-circular-1024.png') })
  await modo(page, /^Corredor$/)
  await abrirNoPainel(page, 'corredor-seguranca')
  await page.waitForTimeout(400)
  await page.screenshot({ path: join(OUT, 'modos-area-corredor-1024.png') })
  check('modos sobre a área: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
