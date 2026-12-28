import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportKmz } from '../apoio/exportar.mjs'
import { kmzTextos } from '../apoio/ficheiros.mjs'
import { clickMap, dragMarker, noEcra } from '../apoio/mapa.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, configure, naBarra, undo } from '../apoio/painel.mjs'
import { projectFile, savedProject } from '../apoio/projecto.mjs'
import { rectRing, toLL, toM } from '../fixtures.mjs'

// Zonas de exclusão desenhadas no mapa (#274): as três formas, a rota fora de
// uma «não sobrevoar», os vértices que se seleccionam e mexem, apagar e desfazer.

const DESENHAR = /^(Desenhar zona|Draw zone)$/
const CONCLUIR = /^(Concluir|Finish)$/
const daBarra = (page) => naBarra(page).getByRole('button', { name: DESENHAR })
const doCartao = (page) =>
  page.getByTestId('exclusion-zones').getByRole('button', { name: DESENHAR })
const forma = (page, nome) =>
  page.getByTestId('zone-shape').getByRole('button', { name: nome, exact: true }).click()
const nota = async (page) => (await page.getByTestId('zone-note').innerText()).trim()
/** As zonas do projecto gravado, em metros, depois da gravação automática. */
const gravadas = async (page) => {
  await page.waitForTimeout(1300)
  const { holes, split, ring } = await savedProject(page)
  return {
    zonas: (holes ?? []).map((h) => h.map((p) => toM(...p))),
    fora: split.outsideZones.map((h) => h.map((p) => toM(...p))),
    marcas: split.noFlyZones,
    ring,
  }
}
const caixa = (z) => {
  const xs = z.map((p) => p[0])
  const ys = z.map((p) => p[1])
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}
const perto = (a, b, tol = 12) => a.every((v, i) => Math.abs(v - b[i]) <= tol)
const fmt = (v) => JSON.stringify(v, (_, x) => (typeof x === 'number' ? Math.round(x) : x))

/** Quantos pontos amostrados da rota do KMZ caem dentro da zona (em metros). */
async function dentroDaZona(file, zona) {
  const { waylines } = await kmzTextos(file)
  const pts = [...waylines.matchAll(/<coordinates>\s*([-\d.]+),([-\d.]+)/g)].map((m) =>
    toM(Number(m[1]), Number(m[2])),
  )
  const dentro = ([x, y]) => {
    let c = false
    for (let i = 0, j = zona.length - 1; i < zona.length; j = i++) {
      const [[xi, yi], [xj, yj]] = [zona[i], zona[j]]
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
    }
    return c
  }
  let n = 0
  for (let k = 0; k + 1 < pts.length; k++)
    for (let j = 0; j <= 200; j++)
      if (dentro([0, 1].map((e) => pts[k][e] + ((pts[k + 1][e] - pts[k][e]) * j) / 200))) n += 1
  return { n, pontos: pts.length }
}

scenario('zona-desenhada-poligono', async () => {
  const { page, errors } = await openMission({})
  const inactiva = daBarra(page)
  check(
    'zona desenhada: sem área, «Zona» está inactiva mas recebe o foco, e o cartão não a tem',
    (await inactiva.getAttribute('aria-disabled')) === 'true' &&
      (await inactiva.getAttribute('disabled')) === null &&
      (await page.getByTestId('exclusion-zones').count()) === 0,
  )
  await page.locator('input[accept=".kml,.geojson,.json,.zip,.kmz"]').setInputFiles(fx.rect)
  await page.locator('path.area-ring').waitFor()
  await configure(page, { tf: true })
  await abrirNoPainel(page, 'area')
  await doCartao(page).click()
  check(
    'zona desenhada: a barra mostra-a premida, e o polígono da área não',
    (await daBarra(page).getAttribute('aria-pressed')) === 'true' &&
      (await naBarra(page)
        .getByRole('button', { name: /^(Polígono|Polygon)$/ })
        .getAttribute('aria-pressed')) === 'false',
  )
  const cantos = [
    [1200, 800],
    [1600, 800],
    [1600, 1200],
    [1200, 1200],
  ]
  for (const [x, y] of cantos) await clickMap(page, x, y)
  await clickMap(page, 1000, 1000)
  const rascunho = page.locator('path.draft-vertex')
  const n5 = await rascunho.count()
  await page.keyboard.press('Backspace')
  const n4 = await rascunho.count()
  await page.locator('path.draft-close').click()
  const { zonas, marcas, ring } = await gravadas(page)
  check(
    'zona desenhada: Backspace tira o último vértice e o clique no primeiro fecha',
    n5 === 5 && n4 === 4 && zonas.length === 1 && zonas[0].length === 4,
    `${n5}, ${n4}, ${fmt(zonas)}`,
  )
  check(
    'zona desenhada: a zona está onde se clicou, «não levantar», e a área é a mesma',
    perto(caixa(zonas[0]), [1200, 800, 1600, 1200]) &&
      marcas.length === 0 &&
      perto(caixa(ring.map((p) => toM(...p))), [200, 150, 2700, 1950], 1),
    fmt([caixa(zonas[0]), marcas, ring.length]),
  )
  await exportReady(page)
  const antes = await dentroDaZona(await exportKmz(page, join(OUT, 'zd-levantar.kmz')), zonas[0])
  await page
    .getByTestId('zone-kind-1')
    .getByRole('button', { name: /Não sobrevoar|No overflight/ })
    .click()
  await page.waitForTimeout(1500)
  await exportReady(page)
  const depois = await dentroDaZona(await exportKmz(page, join(OUT, 'zd-sobrevoar.kmz')), zonas[0])
  check(
    'zona desenhada: marcada «não sobrevoar», a rota do KMZ deixa de passar por ela',
    antes.n > 0 && depois.n === 0 && depois.pontos > 4,
    `${antes.n} e ${depois.n} amostras dentro`,
  )

  // um polígono por cima da primeira zona: recusado, com o desenho à espera
  await daBarra(page).click()
  for (const [x, y] of [
    [1000, 900],
    [1400, 900],
    [1000, 1100],
  ])
    await clickMap(page, x, y)
  await page.getByTestId('zone-drawing').getByRole('button', { name: CONCLUIR }).click()
  const recusa = await nota(page)
  check(
    'zona desenhada: uma que se sobreponha a outra é recusada, e diz com qual',
    /\b(Z|zona )1\b/.test(recusa) && (await rascunho.count()) === 3,
    recusa,
  )
  await page.keyboard.press('Escape')
  await page.waitForTimeout(250)
  check(
    'zona desenhada: Esc cancela, sem perder a área nem a primeira zona',
    (await rascunho.count()) === 0 &&
      (await nota(page)) === '' &&
      (await page.getByTestId('zone-kind-1').count()) === 1,
  )
  check('zona desenhada: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

scenario('zona-desenhada-pequena', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await configure(page, { tf: true })
  // o segundo clique a 6 px do centro, por cima da marca do primeiro
  await daBarra(page).click()
  await forma(page, 'Círculo')
  await clickMap(page, 800, 1000)
  await page.waitForTimeout(400)
  const [cx, cy] = await noEcra(page, 800, 1000)
  await page.mouse.click(cx + 6, cy)
  const c = await gravadas(page)
  check('círculo: um clique em cima da marca do centro cria-o', c.zonas.length === 1, fmt(c.zonas))
  // uma faixa que acaba a 5 px do começo
  await daBarra(page).click()
  await forma(page, 'Faixa')
  await clickMap(page, 1500, 500)
  await clickMap(page, 1900, 500)
  await clickMap(page, 1900, 900)
  await page.waitForTimeout(400)
  const [fx0, fy0] = await noEcra(page, 1500, 500)
  await page.mouse.dblclick(fx0, fy0 - 5)
  await page.waitForTimeout(500)
  const dito = await nota(page)
  check(
    'faixa: o clique em cima do primeiro vértice conta, e o mapa diz que ela se fecha',
    /A faixa fecha-se sobre si própria/.test(dito) && (await gravadas(page)).zonas.length === 1,
    dito,
  )
  // mais estreita do que o intervalo entre as pontas, cabe
  await page.getByTestId('zone-drawing').locator('input[type=number]').fill('5')
  await page.getByTestId('zone-drawing').getByRole('button', { name: CONCLUIR }).click()
  const f = await gravadas(page)
  // sem o último clique acabava em (1900, 900), e não tinha a diagonal
  check(
    'faixa: estreita, conclui-se com a ponta ao pé do começo',
    f.zonas.length === 2 && f.zonas[1].some(([x, y]) => x < 1560 && y > 510),
    fmt(f.zonas[1] ?? null),
  )
  check('zonas pequenas: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

scenario('zona-desenhada-circulo-e-faixa', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await configure(page, { tf: true })
  await daBarra(page).click()
  await forma(page, 'Círculo')
  await clickMap(page, 800, 1000)
  const [px, py] = await noEcra(page, 950, 1000)
  await page.mouse.move(px, py)
  const raio = await page.locator('.zone-measure').innerText()
  const previa = await page.locator('path.zone-preview').count()
  await clickMap(page, 950, 1000)
  const c = await gravadas(page)
  check(
    'círculo: o centro, o raio à vista a seguir o rato, e o segundo clique cria-o',
    previa === 1 &&
      /^raio 1[45]\d m$/.test(raio) &&
      c.zonas.length === 1 &&
      perto(caixa(c.zonas[0]), [650, 850, 950, 1150], 15),
    `${raio}, ${fmt(c.zonas.map(caixa))}`,
  )
  // outro, com o raio escrito
  await abrirNoPainel(page, 'area')
  await doCartao(page).click()
  await clickMap(page, 800, 500)
  const campo = page.getByTestId('zone-drawing').locator('input[type=number]')
  await page.mouse.move(...(await noEcra(page, 1100, 500)))
  await campo.hover()
  const fora = await page.locator('.zone-measure').innerText()
  await campo.fill('60')
  await campo.press('Enter')
  const c2 = await gravadas(page)
  check(
    'círculo: fora do mapa a prévia volta ao raio do campo, e Enter cria-o com ele',
    fora === 'raio 25 m' &&
      c2.zonas.length === 2 &&
      perto(caixa(c2.zonas[1]), [740, 440, 860, 560], 15),
    `${fora}, ${fmt(c2.zonas.map(caixa))}`,
  )
  // uma faixa de lado a lado da área: corta-se pelo contorno
  await daBarra(page).click()
  await forma(page, 'Faixa')
  await page.getByTestId('zone-drawing').locator('input[type=number]').fill('80')
  await clickMap(page, 1500, 300)
  await clickMap(page, 1500, 1200)
  await page.waitForTimeout(500)
  const [dx, dy] = await noEcra(page, 1500, 1250)
  await page.mouse.dblclick(dx, dy)
  const f = await gravadas(page)
  check(
    'faixa: o duplo clique conclui, com a largura escrita, e a rota não a sobrevoa',
    f.zonas.length === 3 && perto(caixa(f.zonas[2]), [1460, 260, 1540, 1290], 15),
    fmt(f.zonas.map(caixa)),
  )
  check(
    'círculo e faixa: nascem «não sobrevoar»',
    fmt(f.marcas) === '[0,1,2]' && /Z3: «Não sobrevoar»/.test(await nota(page)),
    `${fmt(f.marcas)} ${await nota(page)}`,
  )
  await exportReady(page)
  const kmz = await exportKmz(page, join(OUT, 'zd-tres-zonas.kmz'))
  const ns = []
  for (const z of f.zonas) ns.push((await dentroDaZona(kmz, z)).n)
  check('círculo e faixa: a rota do KMZ fica fora das três', ns.join() === '0,0,0', ns.join())
  check('círculo e faixa: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

scenario('zona-e-vertices-editar', async () => {
  // três zonas importadas, a do meio marcada «não sobrevoar» à mão
  const quadrado = (x, y, l) => [toLL(x, y), toLL(x + l, y), toLL(x + l, y + l), toLL(x, y + l)]
  const ficheiro = join(OUT, 'zd-tres-zonas.geojson')
  const zs = [quadrado(500, 600, 200), quadrado(1000, 600, 200), quadrado(1500, 600, 200)]
  writeFileSync(
    ficheiro,
    JSON.stringify({
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'Polygon',
        coordinates: [rectRing, ...zs.map((z) => [...z, z[0]])],
      },
    }),
  )
  const { page, errors } = await openMission({ area: ficheiro })
  await abrirNoPainel(page, 'area')
  const cartao = await page.getByTestId('card-area').innerText()
  check(
    'zonas importadas: o aviso diz que se editam no mapa',
    /editam-se no mapa/.test(cartao) && !/não são editáveis/.test(cartao),
  )
  await page
    .getByTestId('zone-kind-2')
    .getByRole('button', { name: /Não sobrevoar|No overflight/ })
    .click()
  const da2 = page.locator('.zone-vertex-handle.zone-of-2')
  await da2.first().waitFor()
  const n = await da2.count()
  await dragMarker(page, da2.first(), -20, 20)
  const arrastada = await gravadas(page)
  check(
    'zona importada: arrastar um vértice muda só essa zona, e a marca fica nela',
    n === 4 &&
      arrastada.zonas[1][0][0] < 995 &&
      arrastada.zonas[1][0][1] < 595 &&
      perto(caixa(arrastada.zonas[0]), [500, 600, 700, 800], 1) &&
      fmt(arrastada.marcas) === '[1]',
    fmt([arrastada.zonas[1], arrastada.marcas]),
  )
  // o vértice arrastado fica seleccionado: maior e a âmbar, e as setas movem-no
  const sel = page.locator('.vertex-selected')
  const antes = arrastada.zonas[1][0]
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Shift+ArrowUp')
  const movida = (await gravadas(page)).zonas[1][0]
  check(
    'vértice seleccionado: → move 1 m para leste e Shift+↑ 10 m para norte',
    (await sel.count()) === 1 &&
      Math.abs(movida[0] - antes[0] - 1) < 0.1 &&
      Math.abs(movida[1] - antes[1] - 10) < 0.2,
    `${movida[0] - antes[0]}, ${movida[1] - antes[1]}`,
  )
  // num campo de texto as setas são do campo
  const campo = page.locator('input[type=number]:visible')
  await campo.first().focus()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Shift+ArrowUp')
  const igual = (await gravadas(page)).zonas[1]
  check(
    'vértice seleccionado: num campo as setas não lhe mexem',
    igual.length === 4 && fmt(igual[0]) === fmt(movida) && (await sel.count()) === 1,
    `${fmt(igual[0])}, ${fmt(movida)}`,
  )
  await page.evaluate(() => document.activeElement?.blur?.())
  await page.keyboard.press('Escape')
  await page.waitForTimeout(250)
  const largado = await sel.count()
  // o ponto intermédio insere, Delete remove o que ficou seleccionado
  await dragMarker(page, page.locator('.zone-midpoint-handle.zone-of-2').first(), 0, 20)
  const cinco = (await gravadas(page)).zonas[1].length
  await page.keyboard.press('Delete')
  const quatro = (await gravadas(page)).zonas[1].length
  check(
    'vértice: Esc larga-o; o ponto intermédio insere outro, e Delete tira-o',
    largado === 0 && cinco === 5 && quatro === 4,
    `${largado}, ${cinco}, ${quatro}`,
  )
  await da2.nth(1).click({ button: 'right' })
  const tres = (await gravadas(page)).zonas[1].length
  await da2.nth(1).click({ button: 'right' })
  check(
    'vértice: o clique direito remove-o, e nunca abaixo de três',
    tres === 3 &&
      (await gravadas(page)).zonas[1].length === 3 &&
      /menos de três vértices/.test(await nota(page)),
    `${tres} ${await nota(page)}`,
  )
  // os da área: um clique selecciona, sem criar nem mover nada
  const daArea = page.locator('.vertex-handle')
  await daArea.first().click()
  await page.waitForTimeout(250)
  const amarelo = await sel.evaluate((e) => getComputedStyle(e, '::after').backgroundColor)
  const r0 = (await gravadas(page)).ring
  await page.keyboard.press('Shift+ArrowRight')
  const r1 = (await gravadas(page)).ring
  const [[ax], [bx]] = [toM(...r0[0]), toM(...r1[0])]
  check(
    'área: o clique num vértice selecciona-o a âmbar, e Shift+→ move-o 10 m',
    amarelo === 'rgb(251, 191, 36)' && Math.abs(bx - ax - 10) < 0.1,
    `${amarelo}, ${bx - ax}`,
  )
  await undo(page)
  check(
    'área: o Ctrl+Z desfaz a seta',
    fmt((await gravadas(page)).ring.map((p) => toM(...p))) === fmt(r0.map((p) => toM(...p))),
  )
  // apagar a zona 1: a marca desce com a zona dela
  const antesDeApagar = (await gravadas(page)).zonas
  await page.getByRole('button', { name: 'Apagar a zona 1', exact: true }).click()
  const apagada = await gravadas(page)
  check(
    'apagar a zona 1: ficam as outras com o seu número, e «não sobrevoar» na mesma zona',
    apagada.zonas.length === 2 &&
      fmt(apagada.zonas[0]) === fmt(antesDeApagar[1]) &&
      fmt(apagada.marcas) === '[0]' &&
      (await page.locator('.zone-vertex-handle.no-fly.zone-of-2').count()) === 3,
    fmt(apagada.marcas),
  )
  await undo(page)
  const reposta = await gravadas(page)
  check(
    'apagar a zona 1: o Ctrl+Z repõe-na, com a marca na zona 2',
    fmt(reposta.zonas) === fmt(antesDeApagar) && fmt(reposta.marcas) === '[1]',
    fmt(reposta.marcas),
  )
  check('editar zonas: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// Uma área da âncora não tem buracos: a primeira zona passa-a a desenhada, com
// a grelha, e sobrevive ao recarregar.
scenario('zona-numa-grelha-da-ancora', async () => {
  const { page, errors } = await openMission({ dem: false })
  const ficheiro = join(OUT, 'zd-ancora.json')
  const ring = [toLL(750, 850), toLL(1250, 850), toLL(1250, 1150), toLL(750, 1150)]
  writeFileSync(
    ficheiro,
    JSON.stringify({
      version: 2,
      missionName: 'zona-na-ancora',
      anchor: { center: toLL(1000, 1000), length: 250, width: 300, orientation: 90, cols: 2 },
      ring,
      areaOrigin: 'anchor',
    }),
  )
  await projectFile(page).setInputFiles(ficheiro)
  await page.locator('path.area-ring').waitFor()
  await page.waitForTimeout(1000)
  const celulas = await page.locator('path.block-cell').count()
  const c = { x0: 750, x1: 1250, y0: 850, y1: 1150 }
  await daBarra(page).click()
  await forma(page, 'Círculo')
  await clickMap(page, 1100, 1000, c)
  await clickMap(page, 1140, 1000, c)
  const aviso = await nota(page)
  const g = await gravadas(page)
  const { areaOrigin } = await savedProject(page)
  check(
    'zona na âncora: a área fica como desenhada, com a grelha, e a nota di-lo',
    areaOrigin === 'draw' &&
      celulas === 2 &&
      (await page.locator('path.block-cell').count()) === 2 &&
      g.zonas.length === 1 &&
      /fica como desenhada/.test(aviso),
    `${areaOrigin}, ${celulas} células, ${aviso}`,
  )
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('path.area-ring').waitFor()
  const depois = await gravadas(page)
  check(
    'zona na âncora: a zona e a marca sobrevivem ao recarregar',
    fmt(depois.zonas) === fmt(g.zonas) &&
      fmt(depois.marcas) === '[0]' &&
      (await page.locator('path.block-cell').count()) === 2,
    fmt(depois.marcas),
  )
  check('zona na âncora: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// Uma linha eléctrica que atravessa a área toda: não há por onde passar para o
// outro lado sem a cruzar, e a rota fica no lado maior.
scenario('zona-faixa-de-lado-a-lado', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await configure(page, { tf: true })
  await daBarra(page).click()
  await forma(page, 'Faixa')
  for (const y of [50, 2050]) {
    await page.mouse.click(...(await noEcra(page, 1500, y)))
    await page.waitForTimeout(600)
  }
  await page.getByTestId('zone-drawing').getByRole('button', { name: CONCLUIR }).click()
  const aviso = await nota(page)
  const { zonas, marcas, fora } = await gravadas(page)
  check(
    'faixa de lado a lado: fica inteira, com as pontas fora da área, e o aviso di-lo',
    zonas.length === 0 &&
      marcas.length === 0 &&
      fora.length === 1 &&
      perto(caixa(fora[0]), [1485, 35, 1515, 2065], 5) &&
      /a atravessar o contorno/.test(aviso),
    `${fmt(fora.map(caixa))} ${aviso}`,
  )
  await exportReady(page)
  const { waylines } = await kmzTextos(await exportKmz(page, join(OUT, 'zd-lado-a-lado.kmz')))
  const xs = [...waylines.matchAll(/<coordinates>\s*([-\d.]+),([-\d.]+)/g)].map(
    (m) => toM(Number(m[1]), Number(m[2]))[0],
  )
  check(
    'faixa de lado a lado: a rota fica toda do mesmo lado, sem dar a volta por fora',
    xs.length > 4 && Math.max(...xs) < 1485,
    `x de ${Math.round(Math.min(...xs))} a ${Math.round(Math.max(...xs))}`,
  )
  check('faixa de lado a lado: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
