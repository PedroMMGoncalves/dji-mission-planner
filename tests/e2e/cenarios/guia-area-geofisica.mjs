import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportKmz, headerExport } from '../apoio/exportar.mjs'
import { esperaPasso, lerGuia, sobrepoe } from '../apoio/guia.mjs'
import { caixaAnel, clickMap } from '../apoio/mapa.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import {
  abrirNoPainel,
  configure,
  label,
  modo,
  naBarra,
  pillText,
  semBloqueio,
  TF,
  semSeguirTerreno,
} from '../apoio/painel.mjs'

/* ---- os «Primeiros passos», da página vazia ao ficheiro (#162) --------- */
/** Escreve num campo numérico da secção dos parâmetros de voo, pelo rótulo. */
async function escreveNoVoo(page, re, v) {
  await abrirNoPainel(page, 'voo')
  const campo = page.getByTestId('card-voo').locator('label', { hasText: re }).locator('input')
  await campo.first().fill(String(v))
  await campo.first().press('Tab')
}

for (const [modoGuia, viewport] of [
  ['area', { width: 1500, height: 950 }],
  ['geofisica', { width: 1500, height: 950 }],
  ['area', { width: 1024, height: 768 }],
  ['geofisica', { width: 1024, height: 768 }],
  ['area', { width: 834, height: 1112 }],
  ['geofisica', { width: 834, height: 1112 }],
]) {
  const geo = modoGuia === 'geofisica'
  const nome = `guia-${modoGuia}-${viewport.width}`
  scenario(nome, async () => {
    const { page, errors } = await openMission({ viewport })
    if (geo) await modo(page, /^(Geofísica|Geophysics)$/)
    const vazio = await lerGuia(page)
    check(
      `${nome}: sem área, os passos do modo, com a área por fazer`,
      vazio.passos.map((p) => p.passo).join() ===
        (geo
          ? 'area,terrain,objective,calibration,base,export'
          : 'area,terrain,parameters,base,export') &&
        vazio.actual === 'area' &&
        vazio.feitos.length === 0,
      vazio.txt,
    )
    // 1. a área: a desenhar, o guia sai da frente; entra pelo ficheiro
    await naBarra(page)
      .getByRole('button', { name: /^(Polígono|Polygon)$/ })
      .click()
    const aDesenhar = await page.getByTestId('first-steps').count()
    await page.keyboard.press('Escape')
    check(`${nome}: a desenhar, o guia não está no mapa`, aDesenhar === 0)
    await page.locator('input[accept=".kml,.geojson,.json,.zip,.kmz"]').setInputFiles(fx.rect)
    // 2. o relevo descarrega sozinho
    await esperaPasso(page, geo ? 'calibration' : 'base')
    await page.waitForTimeout(600)
    const caixa = (id) => page.getByTestId(id).boundingBox()
    const cartao = await caixa('first-steps')
    const anel = await caixaAnel(page)
    const plano = { x: anel.x, y: anel.y, width: anel.w, height: anel.h }
    const tapa = {
      plano: sobrepoe(cartao, plano),
      barra: sobrepoe(cartao, await caixa('map-draw-tools')),
      métricas: sobrepoe(cartao, await caixa('stats-panel')),
      legenda: sobrepoe(cartao, await caixa('map-legend')),
    }
    check(
      `${nome}: com área, uma linha que não tapa o plano, a barra, as métricas nem a legenda`,
      cartao.height <= 44 && Object.values(tapa).every((v) => v === 0),
      `${Math.round(cartao.height)} px de altura; ${JSON.stringify(tapa)}`,
    )
    await page.screenshot({ path: join(OUT, `${nome}-area.png`) })
    // 3. parâmetros, ou objectivo: o visto segue os valores em uso
    if (geo) {
      await escreveNoVoo(page, /^Espaçamento|^Spacing/, 250)
      await esperaPasso(page, 'objective')
      const largo = await lerGuia(page)
      await escreveNoVoo(page, /^Espaçamento|^Spacing/, 100)
      await esperaPasso(page, 'calibration')
      const serve = await lerGuia(page)
      check(
        `${nome}: o objectivo perde o visto com as linhas largas de mais e volta a tê-lo`,
        largo.nota('objective') === 'unfit' && serve.feitos.join() === 'area,terrain,objective',
        `${largo.txt} | ${serve.txt}`,
      )
      // 4. a calibração, pelo botão do guia; por baixo da instrução clica-se no mapa
      await page.getByTestId('first-steps-calibration').click()
      const dica = page.getByTestId('first-steps-picking')
      await dica.waitFor({ state: 'visible', timeout: 5000 })
      const d = await dica.boundingBox()
      const passa = await page.evaluate(
        ([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest('.leaflet-container')),
        [d.x + d.width / 2, d.y + d.height / 2],
      )
      check(`${nome}: a escolher um ponto, a instrução deixa passar os cliques`, passa)
      await clickMap(page, 1200, 900)
      await esperaPasso(page, 'base')
    } else {
      const g = await lerGuia(page)
      check(
        `${nome}: a área, o relevo e os parâmetros feitos; exportar pronto sem base`,
        g.feitos.join() === 'area,terrain,parameters' && g.nota('export') === 'ready',
        g.txt,
      )
    }
    // 5. a base, pelo botão do guia
    await page.getByTestId('first-steps-base').click()
    await clickMap(page, 1100, 1000)
    await esperaPasso(page, 'export')
    // com um bloqueio no preflight não está pronto
    if (geo) {
      await abrirNoPainel(page, 'voo')
      await label(page, TF).uncheck()
      await esperaPasso(page, 'terrain')
      const semSeguir = await lerGuia(page)
      check(
        `${nome}: sem seguir o terreno, falta o relevo e o exportar diz os bloqueios`,
        semSeguir.nota('terrain') === 'follow' && semSeguir.nota('export') === 'blocked',
        semSeguir.txt,
      )
      await label(page, TF).check()
      await esperaPasso(page, 'export')
    }
    await page.waitForTimeout(500)
    const antes = await lerGuia(page)
    check(
      `${nome}: tudo feito menos exportar, que está pronto`,
      antes.actual === 'export' &&
        antes.nota('export') === 'ready' &&
        antes.feitos.length === antes.passos.length - 1 &&
        semBloqueio(await pillText(page)),
      antes.txt,
    )
    await page.getByTestId('first-steps-expand').click()
    await page.waitForTimeout(200)
    await page.screenshot({ path: join(OUT, `${nome}-aberto.png`) })
    await page.getByTestId('first-steps-expand').click()
    // 6. exportar: o visto é da missão como está, e não de uma versão anterior
    await exportReady(page)
    const [dl] = await Promise.all([
      page.waitForEvent('download', { timeout: 60000 }),
      headerExport(page).click(),
    ])
    const ficheiro = join(OUT, `${nome}-${dl.suggestedFilename()}`)
    await dl.saveAs(ficheiro)
    await esperaPasso(page, 'finished')
    const fim = await lerGuia(page)
    check(
      `${nome}: exportada, todos os passos com o visto`,
      fim.actual === null && fim.passos.every((p) => p.feito) && readFileSync(ficheiro).length > 0,
      `${dl.suggestedFilename()}: ${fim.txt}`,
    )
    await page.screenshot({ path: join(OUT, `${nome}-fim.png`) })
    const altura = /^Altura|^Height/
    await escreveNoVoo(page, altura, 90)
    await esperaPasso(page, 'export')
    await escreveNoVoo(page, altura, 100)
    await esperaPasso(page, 'finished')
    check(`${nome}: mudar a altura tira o visto do exportar, repô-la devolve-o`, true)
    check(`${nome}: sem erros de página`, errors.length === 0, errors.join(' | '))
    await page.close()
    return { page }
  })
}

// O que o guia não pode dizer feito: bloqueios no preflight, uma exportação
// de outra sessão; e a escolha de o esconder, que fica no aparelho.
scenario('guia-bloqueios-e-projecto', async () => {
  // terreno acidentado sem o seguir: a rota entra no relevo
  const { page, errors } = await openMission({ area: fx.rect })
  await semSeguirTerreno(page)
  await esperaPasso(page, 'base')
  // seguir sem base: o passo fica por fazer e o guia passa ao seguinte
  await page.getByTestId('first-steps-expand').click()
  await page.getByTestId('first-steps-base-skip').click()
  await page.getByTestId('first-steps-expand').click()
  await esperaPasso(page, 'export')
  await page.waitForFunction(
    () => /bloqueio/.test(document.querySelector('[data-testid="preflight-pill"]')?.innerText),
    null,
    { timeout: 20000 },
  )
  const g = await lerGuia(page)
  const botao = page.getByTestId('first-steps-preflight')
  const rotulo = (await botao.innerText()).trim()
  await botao.click()
  const lista = await page
    .getByTestId('preflight-list')
    .waitFor({ state: 'visible', timeout: 5000 })
    .then(
      () => true,
      () => false,
    )
  check(
    'guia: com bloqueios o exportar não está pronto, diz quantos e abre a lista do preflight',
    g.nota('export') === 'blocked' &&
      !g.feitos.includes('export') &&
      !g.feitos.includes('base') &&
      /^\d+ bloqueios?$/.test(rotulo) &&
      (await pillText(page)).includes(rotulo) &&
      lista,
    `${rotulo}; ${g.txt}`,
  )
  await page.keyboard.press('Escape')
  // a seguir o terreno exporta-se; o visto não passa para a sessão seguinte
  await configure(page, { tf: true })
  await exportKmz(page, join(OUT, 'guia-projecto.kmz'))
  await esperaPasso(page, 'finished')
  await page.waitForTimeout(1200) // gravação automática
  await page.reload({ waitUntil: 'domcontentloaded' })
  await esperaPasso(page, 'base')
  const aberto = await lerGuia(page)
  check(
    'guia: um projecto aberto traz a área, o relevo e os parâmetros com o visto, e o exportar sem ele',
    aberto.feitos.join() === 'area,terrain,parameters',
    aberto.txt,
  )
  await page.getByRole('button', { name: 'Esconder os primeiros passos' }).click()
  const pastilha = page.getByTestId('first-steps-show')
  const txt = (await pastilha.innerText()).replace(/\s+/g, ' ')
  await page.reload({ waitUntil: 'domcontentloaded' })
  await pastilha.waitFor({ state: 'visible', timeout: 20000 })
  check(
    'guia: escondido fica uma pastilha com o passo em que se vai, também ao recarregar',
    /Primeiros passos · 4 de 5/.test(txt) && (await page.getByTestId('first-steps').count()) === 0,
    txt,
  )
  await pastilha.click()
  check('guia: a pastilha reabre-o', await page.getByTestId('first-steps').isVisible())
  // o Circular usa a mesma área e o mesmo relevo, com os seus passos; com a
  // área deste tamanho os círculos são a mais (#167)
  await modo(page, /^(Circular)$/)
  await esperaPasso(page, 'circles')
  const circular = await lerGuia(page)
  check(
    'guia: no Circular, a área e o relevo da Área já com o visto, e os círculos por fazer',
    circular.feitos.join() === 'area,terrain' && circular.nota('circles') === 'tooMany',
    circular.txt,
  )
  check('guia: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
