import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirListaDeVoos, abrirNoPainel, abrirNotas, modo, undo } from '../apoio/painel.mjs'
import { abrirProjecto, comProjecto, gravarProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Com o magnetómetro, «Bateria» dá voos ligados entre si; um projecto da versão anterior
// com voos feitos fica com os quadrados em que se voou, também ao recarregar a página.

const GEO = /^(Geofísica|Geophysics)$/
const BASES = [
  [500, 500],
  [1500, 500],
  [2300, 1400],
].map((p, i) => ({ id: `b${i}`, label: 'ABC'[i], point: toLL(...p), radiusM: null }))

/** Os voos da tabela do cartão da divisão: rótulo, área, distância e tempo. */
async function voos(page) {
  await exportReady(page)
  await abrirListaDeVoos(page)
  const todos = page.getByTestId('card-divisao').getByRole('button', { name: /^Ver os \d+ voos/ })
  if (await todos.count()) await todos.click()
  return page
    .getByTestId('block-row')
    .evaluateAll((rs) => rs.map((r) => `${r.dataset.flight} ${r.innerText.replace(/\s+/g, ' ')}`))
}
/** Quantos avisos do preflight dizem que os voos não ficam ligados. */
async function porLigar(page) {
  await page.getByTestId('preflight-pill').click()
  const l = page.getByTestId('preflight-list')
  await l.waitFor({ state: 'visible', timeout: 5000 })
  await abrirNotas(page)
  const n = await l.locator('[data-code^="mag-flights-unlinked"]').count()
  await page.keyboard.press('Escape')
  return n
}
const recarregar = async (page) => {
  await savedProject(page)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('preflight-pill').waitFor({ state: 'attached', timeout: 20000 })
}
const cartao = (page, nome) =>
  page.getByTestId('card-divisao').screenshot({ path: join(OUT, `${nome}.png`) })
const nota = (page) => page.getByTestId('project-division-note')
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b)

scenario('bateria-ligada-projecto-novo', async () => {
  // com o relevo global: um MDT importado não fica com a página, e outro relevo dá outro corte
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await modo(page, GEO)
  const linhas = await voos(page)
  const p = await savedProject(page)
  check(
    'projecto novo: a Geofísica começa em «Bateria», com vários voos ligados entre si',
    p.split.mode === 'battery' && linhas.length > 1 && (await porLigar(page)) === 0,
    `${p.split.mode}, ${linhas.length} voos`,
  )
  await abrirNoPainel(page, 'divisao')
  await cartao(page, 'bateria-ligada-novo')
  check(
    'projecto novo: o cartão diz as faixas, e não quadrados',
    /faixa/.test(await page.getByTestId('split-battery').innerText()) &&
      /ligados entre si$/.test(await page.getByTestId('split-minutes').innerText()) &&
      (await page.getByTestId('split-kept-cells').count()) === 0,
    await page.getByTestId('split-battery').innerText(),
  )
  await recarregar(page)
  const depois = await voos(page)
  const outro = linhas.findIndex((x, n) => x !== depois[n])
  check(
    'projecto novo: recarregada a página, os voos são os mesmos',
    igual(depois, linhas),
    `${depois.length} voos; ${outro < 0 ? 'iguais' : `${linhas[outro]} / ${depois[outro]}`}`,
  )
  check('projecto novo: sem erros', errors.length === 0, errors.join(' | '))
  await page.close()
})

scenario('bateria-ligada-projecto-antigo', async () => {
  // os quadrados da versão anterior, para os comparar com o que se abre
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    {
      drone: { aircraftId: 'M400', payloadId: 'R3' },
      params: { altitude: 50, manualSpacing: 50, angle: 0, magCalibration: false },
      split: { mode: 'battery', keptCells: true },
      bases: BASES,
      terrainFollow: { enabled: true, tolerance: 5 },
    },
  )
  const quadrados = await voos(page)
  const { keptCells: _, ...split } = (await savedProject(page)).split
  const gravado = await savedProject(page)
  // as linhas nos dois sentidos, que a versão anterior não punha nos quadrados
  const params = { ...gravado.params, magReciprocal: true }
  const antigo = { ...gravado, params, split: { ...split, mosaic: 3 } }
  const ficheiro = join(OUT, 'bateria-antiga.json')
  writeFileSync(ficheiro, JSON.stringify(antigo))

  /* ---- sem voos feitos ---- */
  await gravarProjecto(page, antigo)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('preflight-pill').waitFor({ state: 'attached', timeout: 20000 })
  const ligados = await voos(page)
  await abrirNoPainel(page, 'missao')
  check(
    'antigo sem voos feitos: abre com os voos ligados, e di-lo',
    ligados.length < quadrados.length &&
      /ligar os voos entre si/.test(await nota(page).innerText()) &&
      (await porLigar(page)) === 0,
    `${quadrados.length} → ${ligados.length} voos`,
  )
  await page.screenshot({ path: join(OUT, 'bateria-antiga-sem-feitos.png') })
  await recarregar(page)
  check('antigo sem voos feitos: recarregar dá o mesmo', igual(await voos(page), ligados))

  /* ---- com voos feitos: os quadrados outra vez, e dois voos marcados ---- */
  await gravarProjecto(page, { ...antigo, split: { ...split, keptCells: true } })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await voos(page)
  await page.getByTestId('day-open').click()
  const dia = page.getByTestId('day-panel')
  await dia.waitFor({ timeout: 5000 })
  for (let i = 0; i < 2; i += 1) {
    await dia.getByTestId('day-mark-next').click()
    await page.waitForTimeout(250)
  }
  await dia
    .getByRole('button', { name: /^Fechar/ })
    .first()
    .click()
  await savedProject(page)
  await gravarProjecto(page, antigo) // o que a versão anterior tinha gravado
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('preflight-pill').waitFor({ state: 'attached', timeout: 20000 })
  const abertos = await voos(page)
  const aviso = page.getByTestId('split-kept-cells')
  check(
    'antigo com voos feitos: a página abre com os mesmos voos, e o cartão diz que não se ligam',
    igual(abertos, quadrados) &&
      /não ficam ligados entre si/.test(await aviso.innerText()) &&
      !/ligados/.test(await page.getByTestId('split-minutes').innerText()) &&
      (await nota(page).count()) === 0 &&
      (await porLigar(page)) === 1,
    `${abertos.length} voos`,
  )
  await cartao(page, 'bateria-antiga-com-feitos')
  await page.getByTestId('preflight-pill').click()
  const fora = page.locator('[data-testid="preflight-list"] [data-code="mag-reciprocal-kept"]')
  await fora.waitFor({ timeout: 5000 })
  check(
    'antigo com voos feitos: o preflight diz que as linhas nos dois sentidos ficam de fora',
    /Dividir de novo/.test(await fora.getByTestId('preflight-action').innerText()),
    await fora.innerText(),
  )
  await page.screenshot({ path: join(OUT, 'bateria-antiga-dois-sentidos.png') })
  await page.keyboard.press('Escape')
  await recarregar(page)
  check('antigo com voos feitos: recarregar dá o mesmo', igual(await voos(page), quadrados))
  await abrirProjecto(page, ficheiro)
  await page.waitForTimeout(800)
  check(
    'antigo com voos feitos: abrir o ficheiro dá o mesmo',
    igual(await voos(page), quadrados) && (await aviso.count()) === 1,
  )

  /* ---- dividir de novo ---- */
  const janela = page.getByTestId('flown-marks-dialog')
  await page.getByTestId('link-flights').click()
  await janela.waitFor({ timeout: 5000 })
  await janela.getByRole('button', { name: 'Cancelar' }).click()
  await janela.waitFor({ state: 'detached', timeout: 5000 })
  const cancelado = igual(await voos(page), quadrados)
  await page.getByTestId('link-flights').click()
  const pergunta = (await janela.innerText()).replace(/\s+/g, ' ')
  await janela.getByTestId('flown-marks-confirm').click()
  await janela.waitFor({ state: 'detached', timeout: 5000 })
  const divididos = await voos(page)
  check(
    '«Dividir de novo»: pergunta com os voos feitos, «Cancelar» não mexe, e «Continuar» liga-os',
    /2 dos 2 voos feitos por voar/.test(pergunta) &&
      cancelado &&
      igual(divididos, ligados) &&
      (await aviso.count()) === 0 &&
      (await porLigar(page)) === 0,
    `${pergunta} · ${divididos.length} voos`,
  )
  await undo(page)
  check('«Dividir de novo»: o Ctrl+Z repõe os quadrados', igual(await voos(page), quadrados))
  check('projecto antigo: sem erros', errors.length === 0, errors.join(' | '))
  await page.close()
})

// Uma faixa estreita, com as linhas em diagonal: as linhas de controlo estão activas e não chegam
scenario('bateria-ligada-area-estreita', async () => {
  const faixa = [
    [600, 600],
    [2100, 900],
    [2080, 990],
    [580, 690],
  ].map((p) => toLL(...p))
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    {
      drone: { aircraftId: 'M400', payloadId: 'R3' },
      ring: faixa,
      params: {
        ...{ altitude: 40, manualSpacing: 30, speed: 8, angle: 45, magCalibration: false },
        ...{ magControlEvery: 5, magOverlapLines: 1 },
      },
      battery: { usefulMin: 18 },
      split: { mode: 'battery' },
      terrainFollow: { enabled: true, tolerance: 5 },
    },
  )
  await exportReady(page)
  await page.getByTestId('preflight-pill').click()
  const lista = page.getByTestId('preflight-list')
  await lista.waitFor({ state: 'visible', timeout: 5000 })
  const aviso = lista.locator('[data-code="mag-flights-unlinked-active"]')
  await aviso.waitFor({ timeout: 10000 })
  const texto = (await aviso.innerText()).replace(/\s+/g, ' ')
  const botao = aviso.getByRole('button', {
    name: /^Usar linhas de controlo a cada \d espaçamentos/,
  })
  const rotulo = await botao.innerText()
  await page.screenshot({ path: join(OUT, 'bateria-ligada-estreita.png') })
  await botao.click()
  await aviso.waitFor({ state: 'detached', timeout: 10000 })
  await exportReady(page)
  const { params } = await savedProject(page)
  check(
    'área estreita: o aviso não manda activar o que está activo, e o botão liga os voos',
    !/Active /.test(texto) &&
      rotulo.includes(`a cada ${params.magControlEvery} espaçamentos`) &&
      params.magControlEvery < 5 &&
      (await lista.locator('[data-code^="mag-flights-unlinked"]').count()) === 0,
    `${rotulo}: ${params.magControlEvery}`,
  )
  await undo(page)
  check(
    'área estreita: o Ctrl+Z repõe as linhas de controlo de antes',
    (await savedProject(page)).params.magControlEvery === 5,
  )
  check('área estreita: sem erros', errors.length === 0, errors.join(' | '))
  await page.close()
})
