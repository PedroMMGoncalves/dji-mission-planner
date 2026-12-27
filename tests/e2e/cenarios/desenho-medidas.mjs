import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { clickMap, clickMapCentro, noEcra } from '../apoio/mapa.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, marcarBase, naBarra } from '../apoio/painel.mjs'
import { savedProject } from '../apoio/projecto.mjs'
import { toM } from '../fixtures.mjs'

const POLIGONO = /^Polígono$|^Polygon$/
const desenhar = (page) => page.getByRole('button', { name: POLIGONO }).click()
const mover = async (page, dx, dy) => {
  const box = await page.locator('.leaflet-container').boundingBox()
  await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy)
  await page.waitForTimeout(80)
}
const vertices = (page) => page.locator('path.draft-vertex').count()
const rotulo = async (page) =>
  (await page.locator('.draft-tag').count())
    ? (await page.locator('.draft-tag').innerText()).replace(/\s+/g, ' ')
    : ''
const campo = (page, qual) => page.getByTestId(`draw-${qual}`)
const escrito = async (page) => [
  await campo(page, 'distance').inputValue(),
  await campo(page, 'azimuth').inputValue(),
]
const activo = (page) =>
  page.evaluate(() =>
    document
      .querySelector('[data-testid^="draw-"][data-active="true"]')
      ?.dataset.testid.replace('draw-', ''),
  )
/** Comprimento e azimute do rótulo do cursor. */
const medidas = (txt) => {
  const m = /([\d.]+) m · ([\d.]+)°/.exec(txt)
  return m ? { m: Number(m[1]), deg: Number(m[2]) } : null
}
const teclas = async (page, txt) => {
  for (const c of txt) await page.keyboard.press(c)
}

// Medidas do desenho (#274): o rótulo junto do cursor e os lados já desenhados;
// a distância e o azimute escritos no próprio desenho, até ao rectângulo de
// 400 × 300 m (12 ha), que o cartão da área confirma.
scenario('desenho-medidas-rectangulo-escrito', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await desenhar(page)
  await clickMapCentro(page, -150, -120)
  await mover(page, 0, -120)
  const txt = await rotulo(page)
  const vivo = medidas(txt)
  await mover(page, 60, 40)
  const depois = medidas(await rotulo(page))
  check(
    'medidas: o rótulo junto do cursor dá o comprimento e o azimute, e segue o rato',
    vivo?.m > 0 && Math.abs(vivo.deg - 90) < 0.2 && depois.m > vivo.m && depois.deg > 100,
    `${txt} → ${JSON.stringify(depois)}`,
  )
  // o cursor não fica por baixo do rótulo, e no canto ele vira-se para dentro
  const map = await page.locator('.leaflet-container').boundingBox()
  await page.mouse.move(map.x + map.width - 12, map.y + map.height - 40)
  await page.waitForTimeout(80)
  const caixa = await page.locator('.draft-tag').boundingBox()
  check(
    'medidas: junto à margem o rótulo cabe no mapa',
    caixa.x + caixa.width <= map.x + map.width && caixa.y + caixa.height <= map.y + map.height,
    JSON.stringify(caixa),
  )

  await mover(page, 60, 40)
  const zoom0 = await page.evaluate(
    () => document.querySelector('.leaflet-tile-pane .leaflet-tile-container')?.style.transform,
  )
  // 400, Tab, 90: a distância e o azimute ficam presos; o rato já não manda
  await teclas(page, '400')
  const so = medidas(await rotulo(page))
  const campo1 = await activo(page)
  await page.keyboard.press('Tab')
  const campo2 = await activo(page)
  await teclas(page, '90')
  const presos = medidas(await rotulo(page))
  const seguros = await page.locator('.draft-tag .held').count()
  check(
    'escrito: a distância prende-se e o rato dá a direcção; o Tab passa ao azimute',
    so.m === 400 &&
      Math.abs(so.deg - depois.deg) < 0.2 &&
      campo1 === 'distance' &&
      campo2 === 'azimuth' &&
      presos.m === 400 &&
      presos.deg === 90 &&
      seguros === 2,
    `${JSON.stringify(so)} ${campo1}→${campo2} ${JSON.stringify(presos)}`,
  )
  await page.keyboard.press('Enter')
  await teclas(page, '300')
  await page.keyboard.press('Tab')
  await teclas(page, '180')
  await page.keyboard.press('Enter')
  // o «6» é «afastar» no teclado do mapa: aqui só escreve
  await teclas(page, '6')
  const seis = await escrito(page)
  await page.waitForTimeout(400)
  const zoom1 = await page.evaluate(
    () => document.querySelector('.leaflet-tile-pane .leaflet-tile-container')?.style.transform,
  )
  await page.keyboard.press('Backspace')
  check(
    'escrito: o «6» escreve e não afasta o mapa',
    seis[0] === '6' && zoom0 === zoom1,
    `${seis} · ${zoom0} → ${zoom1}`,
  )
  await teclas(page, '400,0')
  await page.keyboard.press('Tab')
  await teclas(page, '270')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(150)
  const lados = await page.locator('.draft-side-label').allInnerTexts()
  check(
    'medidas: quatro vértices e o comprimento em cada lado desenhado',
    (await vertices(page)) === 4 && lados.join() === '400.0 m,300.0 m,400.0 m',
    lados.join(', '),
  )
  // com o rato fora do mapa, o perímetro e a área são os dos quatro vértices
  await page.mouse.move(5, 5)
  await page.waitForTimeout(100)
  const perimetro = await page.getByTestId('draw-length').innerText()
  const area = await page.getByTestId('draw-area').innerText()
  check(
    'medidas: o perímetro e a área na barra',
    perimetro === '1400.0 m' && area === '12.00 ha',
    `${perimetro}, ${area}`,
  )
  await page.keyboard.press('Enter')
  await page.waitForTimeout(500)
  const cartao = (await page.getByTestId('card-area').innerText()).replace(/\s+/g, ' ')
  check(
    'escrito: o Enter sem nada escrito conclui, e o cartão da área diz 12.00 ha',
    (await page.locator('.vertex-handle').count()) === 4 && /12\.00 ha/.test(cartao),
    cartao.slice(0, 90),
  )
  check(
    'medidas: concluído o desenho, a barra e os rótulos saem',
    (await page.getByTestId('draw-measures').count()) === 0 &&
      (await page.locator('.draft-tag, .draft-side-label').count()) === 0,
  )
  check('medidas: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})

// As teclas: o Backspace apaga o que se escreveu e só depois o vértice; o Shift
// prende a 45°; num campo do painel nada disto mexe no desenho; e o Enter com
// falta de vértices diz quantos são precisos.
scenario('desenho-medidas-teclas', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await desenhar(page)
  await clickMapCentro(page, -150, -120)
  await clickMapCentro(page, 0, -100)
  await mover(page, 60, 40)
  await teclas(page, '12')
  await page.keyboard.press('Tab')
  await teclas(page, '7')
  const passos = []
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press('Backspace')
    passos.push(`${(await escrito(page)).join('|')}:${await vertices(page)}`)
  }
  check(
    'Backspace: apaga o azimute, depois a distância, e só no fim tira o vértice',
    passos.join(' ') === '12|:2 1|:2 |:2 |:1',
    passos.join(' '),
  )
  // Ctrl+Z tira o vértice, mesmo com um valor por acabar
  await clickMapCentro(page, 0, -100)
  await mover(page, 60, 40)
  await teclas(page, '5')
  await page.keyboard.press('Control+z')
  check(
    'Ctrl+Z: tira o vértice e o que estava escrito para o lado dele',
    (await vertices(page)) === 1 && (await escrito(page)).join('') === '',
  )
  await page.keyboard.press('Enter')
  const aviso = await page.getByTestId('draw-status').innerText()
  check(
    'Enter com um vértice: não conclui e diz quantos são precisos',
    /pelo menos 3 vértices/.test(aviso) && (await vertices(page)) === 1,
    aviso,
  )

  // Shift: múltiplos de 45°, do norte no primeiro lado e do anterior nos outros
  await mover(page, 0, -100)
  const livre = medidas(await rotulo(page))
  await page.keyboard.down('Shift')
  const txt = await rotulo(page)
  const preso = medidas(txt)
  await clickMapCentro(page, 0, -100)
  await mover(page, 20, 90)
  const segundo = medidas(await rotulo(page))
  await page.keyboard.up('Shift')
  const solto = medidas(await rotulo(page))
  check(
    'Shift: o lado prende-se a 45°, o rótulo di-lo, e ao largar solta-se',
    livre.deg !== 90 &&
      preso.deg === 90 &&
      /preso a 45°/.test(txt) &&
      segundo.deg === 180 &&
      solto.deg !== 180,
    `${livre.deg} → ${txt}; ${segundo.deg} → ${solto.deg}`,
  )
  const botao = page.getByRole('button', { name: /^Ângulos de 45°$/ })
  await botao.click()
  await mover(page, 20, 90)
  check(
    'Ângulos de 45°: o botão da barra faz o mesmo sem o Shift',
    (await botao.getAttribute('aria-pressed')) === 'true' &&
      medidas(await rotulo(page)).deg === 180,
  )
  await botao.click()

  // duplo clique com a distância presa: um vértice só, e conclui
  await mover(page, 20, 90)
  await teclas(page, '250')
  const box = await page.locator('.leaflet-container').boundingBox()
  await page.mouse.dblclick(box.x + box.width / 2 + 20, box.y + box.height / 2 + 90)
  await page.waitForTimeout(400)
  check(
    'duplo clique com a distância escrita: põe esse vértice, sem outro no rato, e conclui',
    (await page.locator('.vertex-handle').count()) === 3 && (await vertices(page)) === 0,
    `${await page.locator('.vertex-handle').count()} vértices`,
  )

  // um campo de texto fora do mapa
  await desenhar(page)
  await clickMapCentro(page, -150, -120)
  await clickMapCentro(page, 0, -100)
  await page
    .locator('header')
    .getByRole('button', { name: /^Projecto / })
    .click()
  await page
    .locator('#project-menu')
    .getByRole('menuitem', { name: /Mudar o nome/ })
    .click()
  const nome = page.locator('header').getByRole('textbox', { name: /Nome da missão/ })
  await nome.fill('')
  await nome.pressSequentially('Voo 123')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Enter')
  check(
    'num campo de texto, os algarismos, o Backspace e o Enter não mexem no desenho',
    (await vertices(page)) === 2 && (await escrito(page)).join('') === '',
    `${await vertices(page)} vértices`,
  )
  check('teclas: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})

// Só com os campos da barra (sem rato por cima do mapa), num ecrã de tablet, e o
// alcance visual da base enquanto se desenha: o da aeronave menos a zona.
scenario('desenho-medidas-campos-e-alcance', async () => {
  const { page, errors } = await openMission({
    area: fx.rect,
    dem: false,
    viewport: { width: 1024, height: 768 },
  })
  await marcarBase(page, 'mapa').click()
  await clickMapCentro(page, -100, 0)
  check('alcance: uma base marcada', (await page.locator('.base-pin').count()) === 1)
  await desenhar(page)
  await mover(page, -100, 40)
  const semLado = await rotulo(page)
  await clickMapCentro(page, -100, 40)
  const alcance = await page.locator('path.draft-reach').count()
  const texto = (await page.locator('.draft-side-label').allInnerTexts()).join(' ')
  const limite = Number(/até (\d+) m/.exec(texto)?.[1])
  const barra = page.getByTestId('draw-base')
  const perto = await barra.getAttribute('data-beyond')
  check(
    'alcance: o círculo da base e a distância a ela, já antes do primeiro vértice',
    alcance === 1 && limite > 0 && /Base A: \d+ m/.test(semLado) && perto === 'false',
    `${texto} · ${semLado} · ${await barra.innerText()}`,
  )
  await page.mouse.move(5, 5)
  await campo(page, 'distance').click()
  await campo(page, 'distance').fill('400')
  await page.getByRole('button', { name: /^Pôr vértice$/ }).click()
  const falta = await page.getByTestId('draw-status').innerText()
  await campo(page, 'azimuth').fill('360,5')
  const mau = await campo(page, 'azimuth').getAttribute('aria-invalid')
  await campo(page, 'azimuth').fill('90')
  await page.getByRole('button', { name: /^Pôr vértice$/ }).click()
  check(
    'campos: sem direcção diz o que falta; com o azimute, «Pôr vértice» põe-no',
    /Falta a direcção/.test(falta) && mau === 'true' && (await vertices(page)) === 2,
    `${falta} · ${await vertices(page)} vértices`,
  )
  // só com o teclado: distância, Tab, azimute, Enter, e o foco volta à distância
  await campo(page, 'distance').focus()
  await page.keyboard.type('3000')
  await page.keyboard.press('Tab')
  await page.keyboard.type('180')
  const beyond = await barra.getAttribute('data-beyond')
  await page.keyboard.press('Enter')
  const foco = await page.evaluate(() => document.activeElement?.dataset.testid)
  check(
    'campos: o Enter põe o vértice e volta à distância; fora do alcance, di-lo',
    (await vertices(page)) === 3 && foco === 'draw-distance' && beyond === 'true',
    `${await vertices(page)} vértices, foco ${foco}, ${await barra.innerText()}`,
  )
  const caixa = await page.getByTestId('draw-measures').boundingBox()
  const map = await page.locator('.leaflet-container').boundingBox()
  check(
    'barra: cabe no mapa de um tablet',
    caixa.x >= map.x && caixa.x + caixa.width <= map.x + map.width,
    `${Math.round(caixa.width)} × ${Math.round(caixa.height)} px em ${Math.round(map.width)}`,
  )
  await page.keyboard.press('Escape')
  const aindaDesenha = await vertices(page)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  check(
    'Esc: num campo volta ao mapa; no mapa cancela o desenho e o círculo sai',
    aindaDesenha === 3 &&
      (await vertices(page)) === 0 &&
      (await page.locator('path.draft-reach').count()) === 0,
  )
  check(
    'alcance: a base fica onde estava',
    (await page.locator('.base-pin').count()) === 1 && errors.length === 0,
    errors.join(' | '),
  )
  await page.close()
})

const zona = (page) =>
  naBarra(page)
    .getByRole('button', { name: /^(Desenhar zona|Draw zone)$/ })
    .click()
const forma = (page, nome) =>
  page.getByTestId('zone-shape').getByRole('button', { name: nome, exact: true }).click()
/** As zonas do projecto gravado, em metros. */
const zonas = async (page) => {
  await page.waitForTimeout(300)
  return ((await savedProject(page)).holes ?? []).map((h) => h.map((p) => toM(...p)))
}
/** Largura e altura de uma zona, em metros. */
const lados = (z) =>
  [0, 1].map((e) => Math.max(...z.map((p) => p[e])) - Math.min(...z.map((p) => p[e])))
const mede = (z, w, h, tol = 3) =>
  Boolean(z) && Math.abs(lados(z)[0] - w) < tol && Math.abs(lados(z)[1] - h) < tol
const lado = async (page, d, a) => {
  await teclas(page, d)
  await page.keyboard.press('Tab')
  await teclas(page, a)
  await page.keyboard.press('Enter')
}
const lido = (page, qual) => page.getByTestId(`draw-${qual}`).innerText()
const raioDoMapa = (page) => page.locator('.zone-measure').innerText()

// As zonas de exclusão com as mesmas medidas (#274): o polígono e a faixa escritos,
// e o círculo, em que o número é o raio, um só com o do campo do cartão.
scenario('desenho-medidas-zonas', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await zona(page)
  await clickMap(page, 600, 1600)
  await page.mouse.move(...(await noEcra(page, 900, 1500)))
  await page.waitForTimeout(80)
  const vivo = medidas(await rotulo(page))
  await lado(page, '400', '90')
  await lado(page, '300', '180')
  await page.keyboard.down('Shift')
  await page.mouse.move(...(await noEcra(page, 700, 1320)))
  await page.waitForTimeout(80)
  const preso = medidas(await rotulo(page))
  await page.keyboard.up('Shift')
  await lado(page, '400', '270')
  await page.mouse.move(5, 5)
  await page.waitForTimeout(100)
  const totais = [await lido(page, 'length'), await lido(page, 'area')]
  check(
    'zona em polígono: o rótulo segue o rato, o Shift prende, e a barra mede a zona',
    vivo?.m > 250 &&
      vivo.deg > 90 &&
      vivo.deg < 125 &&
      preso?.deg === 270 &&
      totais.join() === '1400.0 m,12.00 ha',
    `${JSON.stringify([vivo, preso])} ${totais}`,
  )
  await page.keyboard.press('Enter')
  const z1 = await zonas(page)
  check(
    'zona em polígono: 400 × 300 m escritos dão uma zona de 400 × 300 m',
    z1.length === 1 && z1[0].length === 4 && mede(z1[0], 400, 300),
    JSON.stringify(z1.map(lados)),
  )

  await zona(page)
  await forma(page, 'Faixa')
  await page.getByTestId('zone-drawing').locator('input[type=number]').fill('40')
  await clickMap(page, 1300, 1000)
  await page.keyboard.press('Enter')
  const falta = await lido(page, 'status')
  await lado(page, '500', '90')
  await page.mouse.move(5, 5)
  await page.waitForTimeout(100)
  const faixa = [await lido(page, 'length'), await lido(page, 'area')]
  await page.keyboard.press('Enter')
  const z2 = await zonas(page)
  check(
    'faixa: com um ponto diz que precisa de 2; o lado escrito e a área dela na barra',
    /pelo menos 2 vértices/.test(falta) && /^500\.0 m,2\.1[34] ha$/.test(faixa.join()),
    `${falta} ${faixa}`,
  )
  check(
    'faixa: 500 m escritos, com 40 m de largura e as pontas redondas',
    z2.length === 2 && mede(z2[1], 540, 40),
    JSON.stringify(z2.map(lados)),
  )

  // círculo: um só raio, o do cartão
  await zona(page)
  await forma(page, 'Círculo')
  await abrirNoPainel(page, 'area')
  const campoRaio = page.getByTestId('zone-drawing').locator('input[type=number]')
  await clickMap(page, 800, 600)
  await page.mouse.move(...(await noEcra(page, 1000, 600)))
  await page.waitForTimeout(80)
  await page.keyboard.press('Enter')
  const semRaio = await lido(page, 'status')
  await teclas(page, '60')
  const escritoNoMapa = [
    await campoRaio.inputValue(),
    await raioDoMapa(page),
    await lido(page, 'radius'),
    await lido(page, 'area'),
  ]
  check(
    'círculo: o raio escrito é o do campo do cartão, sem outro campo, e o rato não o muda',
    /Falta o raio/.test(semRaio) &&
      escritoNoMapa.slice(0, 3).join() === '60,raio 60 m,60 m' &&
      /^1\.1[34] ha$/.test(escritoNoMapa[3]) &&
      (await page.getByTestId('draw-measures').locator('input').count()) === 0 &&
      (await page.locator('.draft-tag').count()) === 0,
    `${semRaio} ${escritoNoMapa}`,
  )
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  const reposto = await campoRaio.inputValue()
  await teclas(page, '1')
  await page.keyboard.press('Enter')
  const limites = await lido(page, 'status')
  check(
    'círculo: apagado o raio volta o do campo, e um fora dos limites não o cria',
    reposto === '25' && /de 2 a 2000 m/.test(limites) && (await vertices(page)) === 1,
    `${reposto} ${limites}`,
  )
  // mudado no cartão, o que estava escrito no mapa deixa de valer
  await teclas(page, '50')
  await campoRaio.hover()
  await campoRaio.fill('80')
  await campoRaio.blur()
  await page.waitForTimeout(150)
  const doCartao = await lido(page, 'radius')
  await page.mouse.move(...(await noEcra(page, 1000, 600)))
  await teclas(page, '70')
  await clickMap(page, 1000, 600)
  const z3 = await zonas(page)
  check(
    'círculo: o último raio é o que vale, e com ele escrito o clique cria-o assim',
    doCartao === '80.0 m' && z3.length === 3 && mede(z3[2], 140, 140, 4),
    `${doCartao} ${JSON.stringify(z3.map(lados))}`,
  )

  // sem desenho nenhum, com um vértice seleccionado: os algarismos nada, as setas movem-no
  await page.locator('.zone-vertex-handle.zone-of-1').first().click()
  await page.waitForTimeout(250)
  const zoom = () =>
    page.evaluate(
      () => document.querySelector('.leaflet-tile-pane .leaflet-tile-container')?.style.transform,
    )
  const zoom0 = await zoom()
  await page.locator('.leaflet-container').evaluate((e) => e.focus({ preventScroll: true }))
  await teclas(page, '60,5')
  await page.waitForTimeout(400)
  const igual = await zonas(page)
  const escolhido = await page.locator('.vertex-selected').count()
  const zoom1 = await zoom()
  check(
    'vértice seleccionado: os algarismos não fazem nada, nem afastam o mapa',
    escolhido === 1 &&
      zoom0 === zoom1 &&
      JSON.stringify(igual) === JSON.stringify(z3) &&
      (await page.getByTestId('draw-measures').count()) === 0,
    `${escolhido}, ${zoom0} → ${zoom1}`,
  )
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Shift+ArrowUp')
  const movida = await zonas(page)
  const mexidos = movida[0].filter((p, i) => {
    const [dx, dy] = [p[0] - z3[0][i][0], p[1] - z3[0][i][1]]
    return Math.abs(dx - 1) < 0.1 && Math.abs(dy - 10) < 0.2
  })
  check(
    'vértice seleccionado: as setas continuam a movê-lo, 1 m e 10 m com Shift',
    mexidos.length === 1,
    `${mexidos.length} vértices`,
  )
  check('zonas com medidas: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})
