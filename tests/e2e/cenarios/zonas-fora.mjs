import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { zonesReady } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportKmz } from '../apoio/exportar.mjs'
import { clickMap, dragMarker, noEcra } from '../apoio/mapa.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, configure, marcarBase, naBarra, undo } from '../apoio/painel.mjs'
import { BASE_A, comProjecto, projectFile, savedProject } from '../apoio/projecto.mjs'
import { distanciaAZona, voosDoKmz } from '../apoio/zonas.mjs'
import { toLL, toM } from '../fixtures.mjs'

// Zonas «não sobrevoar» fora da área, ou a atravessar o contorno (#279): o que cada
// KMZ voa da base ao fim e de volta, a importação, os vértices e o projecto gravado.

const DESENHAR = /^(Desenhar zona|Draw zone)$/
const rect = (x, y, l, h) => [toLL(x, y), toLL(x + l, y), toLL(x + l, y + h), toLL(x, y + h)]
const nota = async (page) => (await page.getByTestId('zone-note').innerText()).trim()
const gravado = async (page) => {
  await page.waitForTimeout(1300)
  const { ring, holes, split } = await savedProject(page)
  return { ring, holes: holes ?? [], marcas: split.noFlyZones, fora: split.outsideZones, split }
}
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b)

scenario('zona-fora-entre-a-base-e-o-bloco', async () => {
  // a base a sul da área, com lugar para uma casa entre as duas
  const base = { ...BASE_A, point: toLL(1000, -150) }
  const { page, errors } = await comProjecto(
    { area: fx.rect },
    {
      drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
      terrainFollow: { enabled: true },
      split: { mode: 'battery' },
      bases: [base],
    },
  )
  const BASE = toM(...base.point)
  await zonesReady(page)
  await exportReady(page)
  const antes = await voosDoKmz(await exportKmz(page, join(OUT, 'zf-sem-zona.zip')))
  const [ax, ay] = antes[0][0]
  // o ponto da ida do primeiro voo que fica 80 m abaixo do contorno da área
  const t = (70 - BASE[1]) / (ay - BASE[1])
  const x = BASE[0] + (ax - BASE[0]) * t
  await naBarra(page).getByRole('button', { name: DESENHAR }).click()
  await page.getByTestId('zone-shape').getByRole('button', { name: 'Círculo', exact: true }).click()
  await page.getByTestId('zone-drawing').locator('input[type=number]').fill('30')
  await clickMap(page, x, 70)
  await page.getByTestId('zone-drawing').locator('input[type=number]').press('Enter')
  const texto = await nota(page)
  const g = await gravado(page)
  const zona = (g.fora[0] ?? []).map((p) => toM(...p))
  const margem = g.split.noFlyMarginM
  check(
    'zona fora: o círculo entre a base e a área fica inteiro, à parte dos buracos, e a nota di-lo',
    g.fora.length === 1 &&
      zona.length === 32 &&
      g.holes.length === 0 &&
      Math.max(...zona.map((p) => p[1])) < 150 &&
      /^Z1: fora da área/.test(texto),
    `${JSON.stringify(zona[0])} ${texto}`,
  )
  check(
    'zona fora: sem ela, um voo passava-lhe por cima',
    Math.min(...antes.map((r) => distanciaAZona([BASE, ...r, BASE], zona))) < 0,
  )
  await zonesReady(page)
  await exportReady(page)
  const depois = await voosDoKmz(await exportKmz(page, join(OUT, 'zf-com-zona.zip')))
  const perto = Math.min(...depois.map((r) => distanciaAZona([BASE, ...r, BASE], zona)))
  check(
    'zona fora: nos KMZ, da base à base, nenhum voo passa a menos da distância pedida',
    depois.length > 0 && margem > 0 && perto >= margem - 0.05,
    `${perto.toFixed(2)} m, pedidos ${margem} m, ${depois.length} voos`,
  )
  await abrirNoPainel(page, 'area')
  const cartao = await page.getByTestId('exclusion-zones').innerText()
  check(
    'zona fora: o cartão diz «fora da área», a distância a que está e a distância pedida',
    /Zona 1 · fora da área, a \d+ m/.test(cartao) &&
      (await page.locator('path.zone-outside').count()) === 1,
    cartao,
  )
  check('zona fora: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

scenario('zonas-fora-importar-e-editar', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await abrirNoPainel(page, 'area')
  const antes = await gravado(page)
  const file = join(OUT, 'zf-tres.geojson')
  const zs = [rect(600, 600, 300, 200), rect(2600, 1000, 250, 200), rect(1200, 2000, 150, 100)]
  writeFileSync(
    file,
    JSON.stringify({
      type: 'FeatureCollection',
      features: zs.map((r) => ({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: [[...r, r[0]]] },
      })),
    }),
  )
  await page.getByTestId('zone-import-file').setInputFiles(file)
  await page.getByTestId('zone-import-nofly').check()
  await page.getByTestId('zone-import').getByRole('button', { name: 'Acrescentar zonas' }).click()
  const a = await gravado(page)
  const texto = await nota(page)
  check(
    'importar «não sobrevoar»: a de dentro é um buraco; a que sai e a de fora entram inteiras',
    a.holes.length === 1 &&
      igual(a.marcas, [0]) &&
      a.fora.length === 2 &&
      igual(a.fora, [zs[1], zs[2]]) &&
      igual(a.ring, antes.ring) &&
      /Z1–Z3/.test(texto) &&
      /Fora da área, ou a atravessar o contorno: Z2–Z3/.test(texto),
    `${a.fora.length} fora; ${texto}`,
  )
  const cartao = await page.getByTestId('exclusion-zones').innerText()
  check(
    'importar «não sobrevoar»: o cartão distingue a que atravessa o contorno da que está fora',
    /Zona 2 · atravessa o contorno/.test(cartao) && /Zona 3 · fora da área, a 50 m/.test(cartao),
    cartao,
  )
  // um vértice da de fora, com o rato e com as setas
  const pegas = page.locator('.zone-vertex-handle.zone-of-3')
  const quatro = await pegas.count()
  await dragMarker(page, pegas.first(), -20, 0)
  const b = await gravado(page)
  const [movido, era] = [toM(...b.fora[1][0]), toM(...zs[2][0])]
  await page.keyboard.press('Shift+ArrowUp')
  const c = await gravado(page)
  const subiu = toM(...c.fora[1][0])[1] - movido[1]
  check(
    'zona fora: arrastar um vértice e as setas movem só esse vértice dessa zona',
    quatro === 4 &&
      movido[0] < era[0] - 5 &&
      Math.abs(subiu - 10) < 0.2 &&
      igual(c.fora[1].slice(1), zs[2].slice(1)) &&
      igual([c.holes, c.fora[0]], [a.holes, zs[1]]),
    `${movido[0] - era[0]}, ${subiu}`,
  )
  await undo(page)
  await undo(page)
  check('zona fora: o Ctrl+Z desfaz os dois', igual((await gravado(page)).fora, a.fora))

  // o projecto gravado: ao recarregar e por um ficheiro
  const p = await savedProject(page)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('path.zone-outside').first().waitFor()
  const d = await gravado(page)
  const json = join(OUT, 'zf-projecto.json')
  writeFileSync(json, JSON.stringify(p))
  await abrirNoPainel(page, 'area')
  await page.getByRole('button', { name: 'Apagar a zona 3', exact: true }).click()
  const semA3 = (await gravado(page)).fora.length
  await abrirNoPainel(page, 'missao')
  await projectFile(page).setInputFiles(json)
  const e = await gravado(page)
  check(
    'zona fora: o projecto guarda-as, ao recarregar e pelo ficheiro',
    semA3 === 1 &&
      [d, e].every((x) =>
        igual([x.ring, x.holes, x.marcas, x.fora], [a.ring, a.holes, [0], a.fora]),
      ),
    `${d.fora.length}, ${semA3}, ${e.fora.length}`,
  )
  check('zonas fora: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// Com a camada de referência, as pegas, os voos feitos e o Ctrl+Y (#279, #280)
scenario('zonas-fora-referencia-voos-feitos', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await configure(page, { split: 'Quadrícula' })
  await abrirNoPainel(page, 'bases')
  await marcarBase(page).click()
  await clickMap(page, 1000, 1500)
  await page.keyboard.press('Escape')
  await zonesReady(page)
  await abrirNoPainel(page, 'area')

  // uma casa do cadastro, fora da área: o desenho prende-se aos cantos dela
  const CASA = [
    [1200.25, 2020.5],
    [1500.75, 2020.5],
    [1350.5, 2140.25],
  ]
  const file = join(OUT, 'zf-cadastro.geojson')
  const coordinates = [[...CASA, CASA[0]].map((p) => toLL(...p))]
  writeFileSync(
    file,
    JSON.stringify({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates } }),
  )
  await page.getByTestId('reference-file').setInputFiles(file)
  await page.getByTestId('reference-row').waitFor()
  await naBarra(page).getByRole('button', { name: DESENHAR }).click()
  await page.getByTestId('zone-shape').getByRole('button', { name: 'Polígono' }).click()
  const presos = []
  for (const p of CASA) {
    const [x, y] = await noEcra(page, ...p)
    await page.mouse.move(x + 6, y - 5)
    await page.waitForTimeout(80)
    presos.push(await page.locator('path.snap-vertex').count())
    await page.mouse.click(x + 6, y - 5)
    await page.waitForTimeout(350)
  }
  await page.keyboard.press('Enter')
  const a = await gravado(page)
  const desvio = Math.max(
    ...CASA.map((p, i) =>
      Math.hypot(...toM(...(a.fora[0]?.[i] ?? [0, 0])).map((v, k) => v - p[k])),
    ),
  )
  check(
    'zona fora: os vértices prendem-se à camada de referência',
    igual(presos, [1, 1, 1]) && a.fora.length === 1 && a.fora[0].length === 3 && desvio < 0.01,
    `${presos}, ${desvio.toFixed(3)} m`,
  )

  // Ctrl+Z e Ctrl+Y
  await undo(page)
  const sem = (await gravado(page)).fora
  await page.keyboard.press('Control+y')
  check(
    'zona fora: o Ctrl+Z tira-a e o Ctrl+Y devolve-a',
    sem.length === 0 && igual((await gravado(page)).fora, a.fora),
  )

  // a zona sensível da pega, a 10 px do centro
  const pega = page.locator('.zone-vertex-handle.zone-of-1').nth(2)
  const nome = await pega.getAttribute('aria-label')
  const longe = []
  for (const [dx, dy] of [
    [10, 0],
    [-10, 0],
    [0, 10],
    [0, -10],
  ]) {
    const c = await pega.boundingBox()
    await page.mouse.click(c.x + c.width / 2 + dx, c.y + c.height / 2 + dy)
    await page.waitForTimeout(250)
    const sel = page.locator('.vertex-selected')
    longe.push((await sel.count()) === 1 && (await sel.getAttribute('aria-label')) === nome)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(250)
  }
  check('zona fora: um clique a 10 px do centro escolhe o vértice', longe.every(Boolean), nome)

  // todos os voos feitos: puxar o vértice para dentro da área pergunta
  await page.getByTestId('day-open').click()
  const painel = page.getByTestId('day-panel')
  await painel.waitFor({ timeout: 5000 })
  const todos = await painel.getByTestId('day-row').count()
  const feitos = () => painel.locator('[data-testid="day-row"][data-done="true"]').count()
  for (let i = 0; i < todos; i += 1) {
    await painel.getByTestId('day-mark-next').click()
    await page.waitForTimeout(150)
  }
  const marcados = await feitos()
  const puxar = async (mx, my) => {
    const c = await pega.boundingBox()
    const [x, py] = await noEcra(page, mx, my)
    await dragMarker(page, pega, x - c.x - c.width / 2, py - c.y - c.height / 2)
  }
  await puxar(1600, 2140)
  const semPergunta = (await page.getByTestId('flown-marks-dialog').count()) === 0
  const b = await gravado(page)
  await puxar(1350, 1700)
  const janela = page.getByTestId('flown-marks-dialog')
  await janela.waitFor({ timeout: 10000 })
  await janela.getByRole('button', { name: /^(Cancelar|Cancel)$/ }).click()
  const c = await gravado(page)
  check(
    'zona fora: longe das linhas não pergunta; a entrar na área pergunta, e «Cancelar» deixa tudo',
    todos > 0 &&
      marcados === todos &&
      semPergunta &&
      !igual(b.fora, a.fora) &&
      igual(c.fora, b.fora) &&
      (await feitos()) === todos,
    `${marcados} de ${todos}`,
  )
  await puxar(1350, 1700)
  await janela.waitFor({ timeout: 10000 })
  await janela.getByRole('button', { name: /^(Continuar|Continue)$/ }).click()
  await page.waitForTimeout(800)
  const depois = await feitos()
  await undo(page)
  await page.waitForTimeout(800)
  check(
    'zona fora: «Continuar» perde só os voos que ela muda, e o Ctrl+Z devolve-os',
    depois < todos && (await feitos()) === todos && igual((await gravado(page)).fora, b.fora),
    `${depois} e ${await feitos()} de ${todos}`,
  )
  check('zona fora e voos feitos: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
