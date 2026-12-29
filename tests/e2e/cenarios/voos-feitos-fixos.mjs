import { join } from 'node:path'
import JSZip from 'jszip'
import { readFileSync } from 'node:fs'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { download, headerExport, voosDoRotulo } from '../apoio/exportar.mjs'
import { clickMap } from '../apoio/mapa.mjs'
import { exportReady } from '../apoio/pagina.mjs'
import { abrirNoPainel, naBarra, undo } from '../apoio/painel.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL, toM } from '../fixtures.mjs'

// Uma zona nova a meio da campanha: os voos feitos ficam como estavam, sem pergunta, e só o
// resto da área se divide de novo. As rotas comparam-se nos KMZ, antes e depois.

const [X0, Y0, X1, Y1] = [300, 250, 1900, 1450]
const CAIXA = { x0: X0, y0: Y0, x1: X1, y1: Y1 }
const FEITOS = 2

/** As rotas de um ZIP de voos: { rótulo: pontos em metros }. */
async function rotas(file) {
  const zip = await JSZip.loadAsync(readFileSync(file))
  const out = {}
  for (const nome of Object.keys(zip.files).filter((f) => f.endsWith('.kmz'))) {
    const kmz = await JSZip.loadAsync(await zip.file(nome).async('nodebuffer'))
    const wpml = await kmz.file('wpmz/waylines.wpml').async('string')
    const rotulo = /([A-Z]-\d+)\.kmz$/.exec(nome)?.[1] ?? nome
    out[rotulo] = [...wpml.matchAll(/<coordinates>\s*([-\d.]+),([-\d.]+)/g)].map((m) =>
      toM(Number(m[1]), Number(m[2])),
    )
  }
  return out
}
const iguais = (a, b) =>
  a?.length === b?.length && a.every((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]) < 0.02)

scenario('voos-feitos-fixos', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect },
    {
      drone: { aircraftId: 'M400', payloadId: 'R3' },
      ring: [toLL(X0, Y0), toLL(X1, Y0), toLL(X1, Y1), toLL(X0, Y1)],
      areaOrigin: 'draw',
      params: { altitude: 40, angle: 90, speed: 10, spacingMode: 'manual', manualSpacing: 50 },
      split: { mode: 'blocks' },
      terrainFollow: { enabled: true, tolerance: 5 },
      bases: [{ id: 'a', label: 'A', point: toLL(1100, 850), radiusM: null }],
    },
  )
  const janela = page.getByTestId('flown-marks-dialog')
  const dia = page.getByTestId('day-panel')
  const feitos = async () => {
    await page.getByTestId('day-open').click()
    await dia.waitFor({ timeout: 5000 })
    const out = await dia
      .locator('[data-testid="day-row"][data-done="true"]')
      .evaluateAll((els) => els.map((e) => e.dataset.flight))
    await dia
      .getByRole('button', { name: /^Fechar/ })
      .first()
      .click()
    await dia.waitFor({ state: 'detached', timeout: 5000 })
    return out
  }
  const exportar = async (nome) => {
    await exportReady(page)
    const btn = headerExport(page)
    const n = voosDoRotulo(await btn.innerText())
    const [, file] = await download(page, btn, join(OUT, nome))
    const r = await rotas(file)
    return { n, r }
  }
  /** Desenha uma zona, e marca-a «não sobrevoar»; devolve a nota que o desenho deu. */
  const zona = async (n, x, y, lado) => {
    await naBarra(page)
      .getByRole('button', { name: /^Desenhar zona$/ })
      .click()
    for (const [a, b] of [
      [x, y],
      [x + lado, y],
      [x + lado, y + lado],
      [x, y + lado],
    ])
      await clickMap(page, a, b, CAIXA)
    await page.getByTestId('zone-drawing').getByRole('button', { name: 'Concluir' }).click()
    await page.waitForTimeout(600)
    const dita = (await page.getByTestId('zone-note').innerText()).replace(/\s+/g, ' ')
    await abrirNoPainel(page, 'area')
    await page
      .getByTestId(`zone-kind-${n}`)
      .getByRole('button', { name: /Não sobrevoar/ })
      .click()
    await page.waitForTimeout(1500)
    return dita
  }

  const antes = await exportar('vff-antes.zip')
  await page.getByTestId('day-open').click()
  for (let i = 0; i < FEITOS; i += 1) {
    await dia.getByTestId('day-mark-next').click()
    await page.waitForTimeout(250)
  }
  await dia
    .getByRole('button', { name: /^Fechar/ })
    .first()
    .click()
  const marcados = await feitos()
  check('fixos: dois voos feitos', marcados.length === FEITOS, marcados.join())
  const ys = marcados.flatMap((l) => antes.r[l].map((p) => p[1]))
  const xs = marcados.flatMap((l) => antes.r[l].map((p) => p[0]))
  // na mesma coluna de blocos, na ponta por voar: divide-a de outra maneira
  const [mx, my] = [xs, ys].map((v) => (Math.min(...v) + Math.max(...v)) / 2)
  const livre = [mx - 175, my > (Y0 + Y1) / 2 ? Y0 + 30 : Y1 - 330]

  const nota = await zona(1, ...livre, 300)
  await abrirNoPainel(page, 'divisao')
  const cartao = await page.getByTestId('fixed-flights').innerText()
  await page.screenshot({ path: join(OUT, 'voos-feitos-fixos.png') })
  check(
    'fixos: uma zona nova não pergunta, e a nota e o cartão dizem quantos ficaram fixos',
    (await janela.count()) === 0 &&
      [nota, cartao].every((s) => /2 voos feitos fixos; o resto foi dividido de novo/.test(s)),
    nota,
  )
  check('fixos: as marcas são as mesmas', (await feitos()).join() === marcados.join())
  const depois = await exportar('vff-depois.zip')
  check(
    'fixos: as rotas dos voos feitos são as mesmas no KMZ, e as outras mudaram',
    marcados.every((l) => iguais(antes.r[l], depois.r[l])) &&
      Object.keys(depois.r).some((l) => !iguais(antes.r[l], depois.r[l])),
    Object.keys(depois.r).join(' '),
  )

  // recarregar: o projecto gravado traz os voos fixos
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('preflight-pill').waitFor({ state: 'attached', timeout: 20000 })
  await page.waitForTimeout(1000)
  const outra = await exportar('vff-recarregado.zip')
  check(
    'fixos: recarregada a página, os KMZ são os mesmos',
    Object.keys(outra.r).join() === Object.keys(depois.r).join() &&
      Object.keys(outra.r).every((l) => iguais(outra.r[l], depois.r[l])) &&
      (await feitos()).join() === marcados.join(),
  )

  // uma zona por cima de um voo feito: continua feito, diz-se, e não se exporta
  const [ax, ay] = antes.r[marcados[0]].reduce(([a, b], p) => [a + p[0], b + p[1]], [0, 0])
  const k = antes.r[marcados[0]].length
  await zona(2, ax / k - 40, ay / k - 40, 80)
  await page.getByTestId('preflight-pill').click()
  const lista = page.getByTestId('preflight-list')
  const notas = lista.getByTestId('preflight-notes')
  if (await notas.count()) await notas.click()
  const texto = (await lista.innerText()).replace(/\s+/g, ' ')
  await page.keyboard.press('Escape')
  check(
    'zona sobre um voo feito: continua feito, e o preflight di-lo',
    (await janela.count()) === 0 &&
      (await feitos()).join() === marcados.join() &&
      new RegExp(`já realizados tocam numa zona.*${marcados[0]}`).test(texto),
    /Estes voos já realizados[^.]*\.[^.]*\./.exec(texto)?.[0] ?? texto.slice(0, 300),
  )
  const sem = await exportar('vff-zona-no-voado.zip')
  check(
    'zona sobre um voo feito: a exportação deixa-o de fora, e o botão conta os que saem',
    !(marcados[0] in sem.r) && sem.n === Object.keys(sem.r).length,
    `${sem.n}: ${Object.keys(sem.r).join(' ')}`,
  )

  // dividir tudo de novo é que pergunta
  await abrirNoPainel(page, 'divisao')
  await page.getByTestId('divide-again').click()
  await janela.waitFor({ timeout: 5000 })
  await janela.getByRole('button', { name: 'Cancelar' }).click()
  await janela.waitFor({ state: 'detached', timeout: 5000 })
  const fixos = async () => {
    await page.waitForTimeout(900)
    return (await savedProject(page)).split.fixedFlights?.flights.length ?? 0
  }
  const cancelado = await fixos()
  await page.getByTestId('divide-again').click()
  await janela.getByTestId('flown-marks-confirm').click()
  await janela.waitFor({ state: 'detached', timeout: 5000 })
  const refeito = await fixos()
  await undo(page)
  check(
    '«Dividir tudo de novo»: pergunta, larga os fixos, e o Ctrl+Z repõe-nos com as marcas',
    cancelado === FEITOS &&
      refeito === 0 &&
      (await fixos()) === FEITOS &&
      (await feitos()).join() === marcados.join(),
    `${cancelado}, ${refeito}`,
  )
  check('voos fixos: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
