import proj4 from 'proj4'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { clickMap, noEcra } from '../apoio/mapa.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, naBarra, undo } from '../apoio/painel.mjs'
import { savedProject } from '../apoio/projecto.mjs'
import { rectRing, toM } from '../fixtures.mjs'

// Desenho e edição com precisão (#274): as coordenadas de um vértice, o lado que lá
// chega, copiar, prender a vértices e lados, e a régua. A definição do PT-TM06 escreve-se
// aqui outra vez, para não comparar a aplicação consigo própria.
const TM06 =
  '+proj=tmerc +lat_0=39.6682583333333 +lon_0=-8.13310833333333 +k=1 +x_0=0 +y_0=0 +ellps=GRS80 +units=m +no_defs'
const emTM06 = (p) => proj4(proj4.WGS84, TM06, [p[0], p[1]])

const caixa = (page) => page.getByTestId('vertex-box')
const campo = (page, id) => caixa(page).getByTestId(id)
const aplicar = (page) => caixa(page).getByRole('button', { name: 'Aplicar', exact: true })
const estado = (page) => page.getByTestId('vertex-error').innerText()
const doProjecto = async (page) => {
  await page.waitForTimeout(300)
  const { ring, holes } = await savedProject(page)
  return { ring, holes: holes ?? [] }
}
const perto = (a, b, tol) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol
const escolher = async (page, i) => {
  await page.locator('.vertex-handle').nth(i).click()
  await caixa(page).waitFor()
}
const sobrepoe = (a, b) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
const zona = (page) =>
  naBarra(page)
    .getByRole('button', { name: /^Desenhar zona$/ })
    .click()
const rato = async (page, x, y, dx = 0, dy = 0) => {
  const [px, py] = await noEcra(page, x, y)
  await page.mouse.move(px + dx, py + dy)
  await page.waitForTimeout(80)
}
const clicarJunto = async (page, x, y, dx, dy) => {
  const [px, py] = await noEcra(page, x, y)
  await page.mouse.move(px + dx, py + dy)
  await page.mouse.click(px + dx, py + dy)
  await page.waitForTimeout(350)
}

scenario('vertice-por-coordenadas', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await escolher(page, 1)
  const r0 = (await doProjecto(page)).ring
  const [x0, y0] = emTM06(r0[1])
  const lido = [
    await campo(page, 'coord-x').inputValue(),
    await campo(page, 'coord-y').inputValue(),
  ]
  check(
    'vértice: a caixa abre em PT-TM06, com as coordenadas dele',
    (await campo(page, 'coord-system').inputValue()) === 'pttm06' &&
      Math.abs(Number(lido[0]) - x0) < 0.01 &&
      Math.abs(Number(lido[1]) - y0) < 0.01,
    `${lido} · ${x0.toFixed(2)}, ${y0.toFixed(2)}`,
  )
  check(
    'vértice: a caixa não tapa nenhum canto à vista do vértice escolhido',
    !sobrepoe(
      await caixa(page).boundingBox(),
      await page.locator('.vertex-selected').boundingBox(),
    ),
  )

  // 25,5 m para oeste e 40 m para norte, com vírgula, e Enter
  await campo(page, 'coord-x').fill((x0 - 25.5).toFixed(2).replace('.', ','))
  await campo(page, 'coord-y').fill((y0 + 40).toFixed(2))
  await campo(page, 'coord-y').press('Enter')
  const r1 = (await doProjecto(page)).ring
  check(
    'vértice: X e Y em PT-TM06 com Enter põem-no lá, ao centímetro, e só a ele',
    perto(emTM06(r1[1]), [x0 - 25.5, y0 + 40], 0.011) &&
      [0, 2, 3].every((i) => r1[i][0] === r0[i][0] && r1[i][1] === r0[i][1]) &&
      (await caixa(page).count()) === 1,
    emTM06(r1[1])
      .map((v) => v.toFixed(3))
      .join(', '),
  )

  // recusas: a mensagem di-lo, e nada muda
  await campo(page, 'coord-x').fill('abc')
  await aplicar(page).click()
  const letras = await estado(page)
  await campo(page, 'coord-x').fill('900000')
  await aplicar(page).click()
  const longe = await estado(page)
  await campo(page, 'coord-system').selectOption('wgs84')
  const graus = [
    Number(await campo(page, 'coord-x').inputValue()),
    Number(await campo(page, 'coord-y').inputValue()),
  ]
  await campo(page, 'coord-x').fill('38,7')
  await campo(page, 'coord-y').fill('-9,14')
  await aplicar(page).click()
  const trocadas = await estado(page)
  const r2 = (await doProjecto(page)).ring
  check(
    'vértice: letras, fora do continente e longitude com latitude trocadas são recusadas, e di-lo',
    /em algarismos/.test(letras) &&
      /fora de Portugal continental/.test(longe) &&
      /mais de 100 km/.test(trocadas) &&
      JSON.stringify(r2) === JSON.stringify(r1),
    `${letras} | ${longe} | ${trocadas}`,
  )
  check(
    'vértice: em WGS84 os campos têm os graus dele',
    Math.abs(graus[0] - r1[1][0]) < 1e-7 && Math.abs(graus[1] - r1[1][1]) < 1e-7,
    graus.join(', '),
  )

  // Esc num campo: fecha, larga o vértice e o teclado volta ao mapa
  await campo(page, 'coord-x').press('Escape')
  await page.waitForTimeout(200)
  const foco = await page.evaluate(() =>
    document.activeElement?.classList.contains('leaflet-container'),
  )
  check(
    'vértice: Esc num campo fecha a caixa e devolve o foco ao mapa',
    (await caixa(page).count()) === 0 && foco,
  )
  await undo(page)
  const r3 = (await doProjecto(page)).ring
  check('vértice: o Ctrl+Z desfaz as coordenadas', JSON.stringify(r3) === JSON.stringify(r0))
  // o sistema escolhido fica para o vértice seguinte
  await escolher(page, 2)
  check(
    'vértice: o sistema escolhido fica lembrado',
    (await campo(page, 'coord-system').inputValue()) === 'wgs84',
  )
  // só com o teclado: Enter no vértice já escolhido passa aos campos
  await page.locator('.vertex-selected').press('Enter')
  check(
    'vértice: Enter no vértice escolhido leva aos campos',
    await campo(page, 'coord-x').evaluate((e) => e === document.activeElement),
  )
  await caixa(page)
    .getByRole('button', { name: /^Remover vértice$/ })
    .click()
  check(
    'vértice: «Remover vértice» tira-o e fecha a caixa',
    (await doProjecto(page)).ring.length === 3 && (await caixa(page).count()) === 0,
  )
  check('vértice: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})

scenario('vertice-por-lado-e-azimute', async () => {
  // num tablet, com o vértice de baixo: a caixa cabe no mapa e sai de cima dele
  const { page, errors } = await openMission({
    area: fx.rect,
    dem: false,
    viewport: { width: 1024, height: 768 },
  })
  await escolher(page, 1)
  const b = await caixa(page).boundingBox()
  const map = await page.locator('.leaflet-container').boundingBox()
  check(
    'lado: num tablet a caixa cabe no mapa e não tapa o vértice',
    b.x >= map.x &&
      b.x + b.width <= map.x + map.width &&
      b.y >= map.y &&
      !sobrepoe(b, await page.locator('.vertex-selected').boundingBox()),
    JSON.stringify(b),
  )
  const r0 = (await doProjecto(page)).ring
  const [a0] = r0
  await campo(page, 'vertex-length').fill('1500')
  await campo(page, 'vertex-azimuth').fill('80')
  const previsto = Number(await campo(page, 'coord-x').inputValue())
  await aplicar(page).click()
  const r1 = (await doProjecto(page)).ring
  const [pa, pb] = [toM(...a0), toM(...r1[1])]
  // o referencial dos fixtures arredonda o grau: 0,6 % na distância
  const [dx, dy] = [pb[0] - pa[0], pb[1] - pa[1]]
  const [m, deg] = [Math.hypot(dx, dy), (Math.atan2(dx, dy) * 180) / Math.PI]
  check(
    'lado: 1500 m a 80° a partir do vértice anterior, e só este se move',
    Math.abs(m - 1500) < 9 &&
      Math.abs(deg - 80) < 0.3 &&
      Math.abs(previsto - emTM06(r1[1])[0]) < 0.011 &&
      [0, 2, 3].every((i) => JSON.stringify(r1[i]) === JSON.stringify(r0[i])),
    `${m.toFixed(1)} m, ${deg.toFixed(2)}°`,
  )
  check(
    'lado: os campos ficam com o lado aplicado, por mexer',
    (await campo(page, 'vertex-length').inputValue()) === '1500.00' &&
      (await campo(page, 'vertex-azimuth').inputValue()) === '80.00' &&
      (await aplicar(page).isDisabled()),
  )
  await campo(page, 'vertex-azimuth').fill('400')
  await aplicar(page).click()
  check(
    'lado: um azimute acima de 360° é recusado, e di-lo',
    /0 a 360/.test(await estado(page)) &&
      JSON.stringify((await doProjecto(page)).ring) === JSON.stringify(r1),
  )
  // uma zona não pode sair da área: a mesma recusa de um arrasto
  await page.keyboard.press('Escape')
  await zona(page)
  for (const [x, y] of [
    [700, 900],
    [1000, 900],
    [1000, 1200],
  ])
    await clickMap(page, x, y)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(300)
  await page.locator('.zone-vertex-handle.zone-of-1').first().click()
  await caixa(page).waitFor()
  await campo(page, 'vertex-length').fill('9000')
  await campo(page, 'vertex-length').press('Enter')
  await page.waitForTimeout(200)
  const recusa = await page.getByTestId('zone-note').innerText()
  check(
    'lado: um vértice de uma zona para fora da área é recusado como num arrasto',
    /dentro da área/.test(recusa) && (await caixa(page).count()) === 1,
    recusa,
  )
  check('lado: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})

scenario('copiar-coordenadas', async () => {
  // a área de transferência do teste: guarda o texto, ou recusa. Com o relevo já lido:
  // enquanto não chega, o painel muda de cartão sozinho
  const { page, errors } = await openMission({
    area: fx.rect,
    initScript: () => {
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (texto) => {
            if (window.__recusa) throw new DOMException('recusado', 'NotAllowedError')
            window.__copiado = texto
          },
        },
      })
    },
  })
  await abrirNoPainel(page, 'area')
  const cartao = page.getByTestId('area-coordinates')
  await cartao.getByRole('button', { name: 'Copiar coordenadas da área', exact: true }).click()
  await page.waitForTimeout(100)
  const linhas = (await page.evaluate(() => window.__copiado)).split('\n').map((l) => l.split('\t'))
  const { ring } = await doProjecto(page)
  check(
    'copiar: a área em PT-TM06, um vértice por linha, separado por tabulações, e a confirmação',
    linhas.length === 5 &&
      linhas[0].join('|') === 'N.º|X/M (m) EPSG:3763|Y/P (m) EPSG:3763' &&
      linhas
        .slice(1)
        .every(
          ([n, x, y], i) =>
            n === String(i + 1) && perto(emTM06(ring[i]), [Number(x), Number(y)], 0.01),
        ) &&
      /4 vértices copiados em PT-TM06/.test(await cartao.getByTestId('copy-status').innerText()),
    linhas.map((l) => l.join(' ')).join(' / '),
  )
  // uma zona com um vértice escolhido, em graus
  await zona(page)
  for (const [x, y] of [
    [1200, 900],
    [1500, 900],
    [1500, 1200],
  ])
    await clickMap(page, x, y)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(300)
  await page.locator('.zone-vertex-handle.zone-of-1').first().click()
  await caixa(page).waitFor()
  await campo(page, 'coord-system').selectOption('wgs84')
  await caixa(page).getByRole('button', { name: 'Copiar coordenadas da zona 1' }).click()
  await page.waitForTimeout(100)
  const daZona = (await page.evaluate(() => window.__copiado)).split('\n').slice(1)
  const { holes } = await doProjecto(page)
  check(
    'copiar: com um vértice da zona escolhido, os da zona, em graus',
    daZona.length === 3 &&
      daZona.every((l, i) =>
        l
          .split('\t')
          .slice(1)
          .every((v, e) => Math.abs(Number(v) - holes[0][i][e]) < 1e-7),
      ),
    daZona.join(' / '),
  )
  await page.evaluate(() => (window.__recusa = true))
  await caixa(page).getByTestId('copy-coordinates').click()
  await page.waitForTimeout(100)
  const falha = await caixa(page).getByTestId('copy-status').innerText()
  check('copiar: uma recusa do browser diz-se', /Não se copiou nada/.test(falha), falha)
  check('copiar: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})

scenario('desenho-por-coordenadas', async () => {
  const { page, errors } = await openMission({})
  await naBarra(page)
    .getByRole('button', { name: /^Polígono$/ })
    .click()
  const abrir = page.getByRole('button', { name: 'Por coordenadas…', exact: true })
  await abrir.click()
  const x = page.getByTestId('draw-coordinates').getByTestId('coord-x')
  const y = page.getByTestId('draw-coordinates').getByTestId('coord-y')
  const focado = await x.evaluate((e) => e === document.activeElement)
  // a lista de quatro cantos, só com o teclado
  const cantos = [
    [-90000, -100000],
    [-89600, -100000],
    [-89600, -99700],
    [-90000, -99700],
  ]
  await page.keyboard.type('12')
  await page.keyboard.press('Enter')
  const falta = await page.getByTestId('draw-coord-error').innerText()
  await x.fill('')
  for (const [i, c] of cantos.entries()) {
    await page.keyboard.type(String(c[0]))
    await page.keyboard.press('Tab')
    await page.keyboard.type(String(c[1]))
    await page.keyboard.press('Enter')
    await page.waitForTimeout(i === 0 ? 600 : 200)
  }
  const postos = await page.locator('path.draft-vertex').count()
  const noMapa = await page.locator('path.draft-vertex').first().boundingBox()
  const map = await page.locator('.leaflet-container').boundingBox()
  check(
    'por coordenadas: o primeiro vértice e os outros, sem rato, e o mapa vai até eles',
    focado &&
      /as duas coordenadas/.test(falta) &&
      postos === 4 &&
      sobrepoe(noMapa, map) &&
      (await y.inputValue()) === '',
    `${falta} · ${postos} vértices`,
  )
  // repetir o último: recusado; vazio, o Enter conclui
  await page.keyboard.type('-90000')
  await page.keyboard.press('Tab')
  await page.keyboard.type('-99700')
  await page.keyboard.press('Enter')
  const repetido = await page.getByTestId('draw-coord-error').innerText()
  await y.fill('')
  await x.fill('')
  await x.press('Enter')
  await page.waitForTimeout(500)
  const { ring } = await doProjecto(page)
  check(
    'por coordenadas: um vértice repetido é recusado, e o Enter sem nada escrito conclui',
    /em cima de um vértice vizinho/.test(repetido) &&
      ring?.length === 4 &&
      ring.every((p, i) => perto(emTM06(p), cantos[i], 0.001)),
    `${repetido} ${ring?.map((p) => emTM06(p).map((v) => v.toFixed(3)))}`,
  )
  // o centro de um círculo; e o Esc nos campos não cancela o desenho
  await zona(page)
  await page.getByTestId('zone-shape').getByRole('button', { name: 'Círculo', exact: true }).click()
  await abrir.click()
  await x.press('Escape')
  const fechado = (await page.getByTestId('draw-coordinates').count()) === 0
  const continua = (await abrir.count()) === 1
  await abrir.click()
  await x.fill('-89800')
  await y.fill('-99850')
  await y.press('Enter')
  await page.waitForTimeout(200)
  for (const c of '50') await page.keyboard.press(c)
  await page.keyboard.press('Enter')
  const { holes } = await doProjecto(page)
  const centro = holes[0]
    ?.map(emTM06)
    .reduce((s, p) => [s[0] + p[0] / holes[0].length, s[1] + p[1] / holes[0].length], [0, 0])
  check(
    'por coordenadas: Esc fecha só os campos; o centro de um círculo e o raio, sem rato',
    fechado && continua && holes.length === 1 && perto(centro, [-89800, -99850], 0.05),
    `${centro}`,
  )
  check('por coordenadas: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})

scenario('prender-a-vertices', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  const canto = rectRing[0]
  const [cx, cy] = toM(...canto)
  await zona(page)
  await rato(page, cx, cy, 7, -6)
  const marca = await page.locator('path.snap-vertex').count()
  await page.keyboard.down('Alt')
  const comAlt = await page.locator('path.snap-mark').count()
  await page.keyboard.up('Alt')
  const semAlt = await page.locator('path.snap-mark').count()
  check(
    'prender: junto ao canto aparece a marca, e o Alt solta-o enquanto está em baixo',
    marca === 1 && comAlt === 0 && semAlt === 1,
    `${marca}, ${comAlt}, ${semAlt}`,
  )
  await clicarJunto(page, cx, cy, 7, -6)
  // o segundo vértice no lado de baixo da área; o rótulo di-lo
  await rato(page, cx + 600, cy, 0, -8)
  const rotulo = await page.locator('.draft-tag').innerText()
  const lado = await page.locator('path.snap-side').count()
  await clicarJunto(page, cx + 600, cy, 0, -8)
  // com a distância escrita, manda ela: nada se prende
  await rato(page, cx + 600, cy, 4, -4)
  await page.keyboard.press('3')
  const escrito = await page.locator('path.snap-mark').count()
  await page.keyboard.press('Backspace')
  await clickMap(page, cx + 600, cy + 500)
  await page.keyboard.press('Enter')
  const { holes } = await doProjecto(page)
  const z = holes[0]?.map((p) => toM(...p)) ?? []
  check(
    'prender: no lado também, com «num lado» no rótulo, e o que se escreve manda mais',
    lado === 1 && /num lado/.test(rotulo) && escrito === 0,
    `${rotulo.replace(/\s+/g, ' ')} · ${escrito}`,
  )
  check(
    'prender: a zona fica encostada ao canto e ao lado da área, a meio metro deles, e di-lo',
    holes.length === 1 &&
      Math.abs(z[1][1] - cy - 0.5) < 0.05 &&
      z[0][0] > cx &&
      z[0][0] - cx < 2 &&
      Math.abs(z[0][1] - cy - 0.5) < 0.05 &&
      /recuou/.test(await page.getByTestId('zone-note').innerText()),
    JSON.stringify(z.map((p) => p.map((v) => Number(v.toFixed(2))))),
  )

  // arrastar o terceiro vértice para junto do canto oposto da área
  const oposto = toM(...rectRing[2])
  const arrastar = async (alt) => {
    const b = await page.locator('.zone-vertex-handle.zone-of-1').nth(2).boundingBox()
    const [fx0, fy0] = await noEcra(page, ...oposto)
    // o vértice fica no canto de baixo à direita da caixa do marcador
    await page.mouse.move(b.x + b.width - 1, b.y + b.height - 1)
    if (alt) await page.keyboard.down('Alt')
    await page.mouse.down()
    await page.mouse.move(fx0 - 60, fy0 + 60, { steps: 6 })
    await page.mouse.move(fx0 - 7, fy0 + 7, { steps: 6 })
    const preso = await page.locator('path.snap-vertex').count()
    await page.mouse.up()
    if (alt) await page.keyboard.up('Alt')
    await page.waitForTimeout(300)
    const p = toM(...(await doProjecto(page)).holes[0][2])
    return { preso, falta: Math.hypot(p[0] - oposto[0], p[1] - oposto[1]) }
  }
  const preso = await arrastar(false)
  await undo(page)
  const solto = await arrastar(true)
  check(
    'prender: um vértice arrastado prende-se ao canto da área; com Alt fica onde se larga',
    preso.preso === 1 && preso.falta < 3 && solto.preso === 0 && solto.falta > 8,
    JSON.stringify([preso, solto]),
  )
  check(
    'prender: a marca sai quando se larga o vértice',
    (await page.locator('path.snap-mark').count()) === 0,
  )
  // o botão da barra desliga-a
  await zona(page)
  const botao = page.getByTestId('draw-start').getByRole('button', { name: 'Prender a vértices' })
  await botao.click()
  await rato(page, cx, cy, 7, -6)
  check(
    'prender: o botão da barra desliga-a',
    (await botao.getAttribute('aria-pressed')) === 'false' &&
      (await page.locator('path.snap-mark').count()) === 0,
  )
  check('prender: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})

scenario('regua', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await naBarra(page)
    .getByRole('button', { name: /^Marcar base$/ })
    .click()
  await clickMap(page, 900, 900)
  const semMais = async () => JSON.stringify({ ...(await savedProject(page)), savedAt: null })
  await page.waitForTimeout(800)
  const antes = await semMais()
  const regua = naBarra(page).getByRole('button', { name: /^Régua/ })
  await regua.click()
  const [a, b] = [rectRing[0], rectRing[1]].map((p) => toM(...p))
  const passo = () => page.getByTestId('ruler-status').innerText()
  const p1 = await passo()
  await clicarJunto(page, ...a, 6, -6)
  const p2 = await passo()
  await clicarJunto(page, ...b, -6, -6)
  const p3 = await passo()
  const rotulo = await page.locator('.ruler-label').innerText()
  const [, m, deg] = /([\d.]+) m · ([\d.]+)°/.exec(rotulo) ?? []
  check(
    'régua: dois cliques, presos aos cantos da área, dão o lado e o azimute dela',
    /primeiro ponto/.test(p1) &&
      /segundo ponto/.test(p2) &&
      p3.includes(`${m} m`) &&
      Math.abs(Number(m) - (b[0] - a[0])) < 0.007 * (b[0] - a[0]) &&
      Math.abs(Number(deg) - 90) < 0.1,
    `${rotulo} · ${p3}`,
  )
  // por cima do pino da base o clique também mede, e a escolha da base não muda
  const escolhidas = await page.locator('.base-pin.selected').count()
  await clickMap(page, 900, 900)
  await clickMap(page, 1400, 900)
  const segunda = await page.locator('.ruler-label').innerText()
  check(
    'régua: o clique em cima de uma base mede, e a medida seguinte substitui a anterior',
    (await page.locator('.ruler-label').count()) === 1 &&
      Math.abs(parseFloat(segunda) - 500) < 10 &&
      (await page.locator('.base-pin.selected').count()) === escolhidas,
    `${segunda}, ${escolhidas}`,
  )
  // com outra ferramenta a medida fica; o Esc, já sem ela, limpa-a
  await naBarra(page)
    .getByRole('button', { name: /^Marcar base$/ })
    .click()
  const fica = await page.locator('path.ruler-line').count()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(150)
  const ainda = await page.locator('path.ruler-line').count()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(150)
  check(
    'régua: a medida fica com outra ferramenta, e o Esc limpa-a',
    fica === 1 && ainda === 1 && (await page.locator('path.ruler-line').count()) === 0,
    `${fica}, ${ainda}`,
  )
  await regua.click()
  await page.keyboard.press('Escape')
  check(
    'régua: sem medida nenhuma, o Esc sai dela',
    (await regua.getAttribute('aria-pressed')) === 'false' &&
      (await page.getByTestId('ruler-bar').count()) === 0,
  )
  await page.waitForTimeout(700)
  check('régua: o projecto fica como estava', (await semMais()) === antes)
  check('régua: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})

scenario('desenho-num-portatil', async () => {
  // 1366×768: a barra das ferramentas e as métricas não cabem lado a lado
  const { page, errors } = await openMission({
    area: fx.rect,
    dem: false,
    viewport: { width: 1366, height: 768 },
  })
  const metricas = page.getByRole('region', { name: 'Métricas' }).first()
  const regua = naBarra(page).getByRole('button', { name: /^Régua/ })
  const aVista = await regua.evaluate((e) => {
    const r = e.getBoundingClientRect()
    return e.contains(document.elementFromPoint(r.right - 3, r.top + r.height / 2))
  })
  check('portátil: a coluna das métricas não tapa a barra das ferramentas', aVista)
  await escolher(page, 1)
  const [b, m] = [await caixa(page).boundingBox(), await metricas.boundingBox()]
  check(
    'portátil: a caixa do vértice fica ao lado das métricas, sem tapar o vértice',
    !sobrepoe(b, m) && !sobrepoe(b, await page.locator('.vertex-selected').boundingBox()),
    JSON.stringify([b, m]),
  )
  await page.keyboard.press('Escape')
  await zona(page)
  await page.getByRole('button', { name: 'Por coordenadas…', exact: true }).click()
  await clickMap(page, 900, 900)
  await rato(page, 1200, 1200)
  const d = await page.getByTestId('draw-measures').boundingBox()
  check(
    'portátil: a barra das medidas, com as coordenadas abertas, também',
    !sobrepoe(d, await metricas.boundingBox()) && d.height < 190,
    JSON.stringify(d),
  )
  check('portátil: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})
