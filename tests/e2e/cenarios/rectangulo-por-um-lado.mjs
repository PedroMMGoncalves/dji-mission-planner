import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { clickMap, clickMapCentro, noEcra } from '../apoio/mapa.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, DESENHAR_EIXO, modo, naBarra, openDrawer } from '../apoio/painel.mjs'
import { savedProject } from '../apoio/projecto.mjs'
import { toM } from '../fixtures.mjs'

const RECT = /^Rectângulo$|^Rectangle$/
const rectangulo = (page) => naBarra(page).getByRole('button', { name: RECT })
const teclas = async (page, txt) => {
  for (const c of txt) await page.keyboard.press(c)
}
const mover = async (page, dx, dy) => {
  const box = await page.locator('.leaflet-container').boundingBox()
  await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy)
  await page.waitForTimeout(80)
}
const vertices = (page) => page.locator('path.draft-vertex').count()
const rotulo = async (page) =>
  (await page.locator('.draft-tag').innerText()).replace(/\s+/g, ' ').trim()
const cartao = async (page) =>
  (await page.getByTestId('card-area').innerText()).replace(/\s+/g, ' ')
const medida = (page, nome) =>
  page.getByTestId('anchor-sizes').locator('label', { hasText: nome }).locator('input')
const medidas = async (page) => [
  Number(await medida(page, /^Comprimento/).inputValue()),
  Number(await medida(page, /^Largura/).inputValue()),
  Number(await medida(page, /^Orientação/).inputValue()),
]
const estado = (page) => page.getByTestId('draw-status').innerText()

// O rectângulo por um lado (#280), que é o de omissão: a linha de base e a profundidade
// escritas dão 400 × 300 m, 12,00 ha, com as medidas no cartão e a grelha de blocos.
scenario('rectangulo-por-um-lado-escrito', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await rectangulo(page).click()
  check(
    'rectângulo: a ferramenta fica premida e o cartão pede o primeiro lado',
    (await rectangulo(page).getAttribute('aria-pressed')) === 'true' &&
      /Clique em dois pontos/.test(await page.getByTestId('rect-drawing').innerText()) &&
      (await page
        .getByTestId('rect-way')
        .getByRole('button', { name: 'Por um lado' })
        .getAttribute('aria-pressed')) === 'true',
  )
  await clickMapCentro(page, -100, -60)
  await mover(page, 60, 20)
  const vivo = await rotulo(page)
  await teclas(page, '400')
  await page.keyboard.press('Tab')
  await teclas(page, '90')
  await page.keyboard.press('Enter')
  await mover(page, 60, 90)
  const puxado = await rotulo(page)
  check(
    'rectângulo: o primeiro lado com o rótulo do polígono; depois, a profundidade até ao rato',
    /[\d.]+ m · [\d.]+°/.test(vivo) &&
      /^prof\. [\d.]+ m · [\d.]+ (ha|m²)$/.test(puxado) &&
      (await vertices(page)) === 2 &&
      (await page.locator('path.rect-preview').count()) === 1,
    `${vivo} → ${puxado}`,
  )
  await teclas(page, '300')
  const preso = await rotulo(page)
  const totais = [
    await page.getByTestId('draw-length').innerText(),
    await page.getByTestId('draw-area').innerText(),
  ]
  check(
    'rectângulo: a profundidade escrita prende-se, e a barra mede o rectângulo',
    preso === 'prof. 300.0 m · 12.00 ha' && totais.join() === '1400.0 m,12.00 ha',
    `${preso} ${totais}`,
  )
  await page.keyboard.press('Enter')
  await page.waitForTimeout(500)
  await abrirNoPainel(page, 'area')
  const p = await savedProject(page)
  check(
    'rectângulo: o Enter conclui; o cartão diz 12.00 ha, 400 × 300 m e 90°',
    /12\.00 ha/.test(await cartao(page)) &&
      (await medidas(page)).join() === '400,300,90' &&
      (await page.getByTestId('draw-measures').count()) === 0,
    (await medidas(page)).join(),
  )
  check(
    'rectângulo: grava-se como a âncora de sempre',
    p.areaOrigin === 'anchor' &&
      p.anchor.shape === 'rect' &&
      [p.anchor.length, p.anchor.width, p.anchor.orientation].join() === '400,300,90' &&
      p.anchor.center.length === 2,
    JSON.stringify(p.anchor),
  )

  // as medidas do cartão mexem na área, e o Ctrl+Z desfaz só a medida
  await medida(page, /^Largura/).fill('500')
  await medida(page, /^Largura/).press('Enter')
  await page.waitForTimeout(400)
  const larga = await cartao(page)
  await page.evaluate(() => /** @type {any} */ (document.activeElement)?.blur())
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(400)
  check(
    'rectângulo: a largura muda-se no cartão, e o Ctrl+Z desfaz só isso',
    /20\.00 ha/.test(larga) && (await medidas(page)).join() === '400,300,90',
    (await medidas(page)).join(),
  )

  // a grelha de blocos: 2 × 1 réplicas
  await openDrawer(page, 'area')
  const colunas = page
    .getByTestId('drawer-area')
    .locator('label', { hasText: /^Colunas/ })
    .locator('input')
  await colunas.fill('2')
  await colunas.press('Enter')
  await page.waitForTimeout(500)
  check(
    'rectângulo: a grelha de blocos repete-o ao longo do lado desenhado',
    (await page.locator('path.block-cell').count()) === 2 && /24\.00 ha/.test(await cartao(page)),
    `${await page.locator('path.block-cell').count()} células`,
  )
  await page.keyboard.press('Escape')

  // outro rectângulo por um lado começa sem a grelha, e com o rato
  await rectangulo(page).click()
  await clickMapCentro(page, -100, 60)
  await clickMapCentro(page, 80, 60)
  await page.waitForTimeout(150)
  const box = await page.locator('.leaflet-container').boundingBox()
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2 - 60)
  await page.waitForTimeout(600)
  const outro = await savedProject(page)
  check(
    'rectângulo: três cliques bastam; o duplo clique no fim não mexe em mais nada',
    (await vertices(page)) === 0 &&
      outro.areaOrigin === 'anchor' &&
      outro.anchor.cols === 1 &&
      Math.abs(outro.anchor.orientation - 90) < 0.5 &&
      outro.anchor.width > 50 &&
      (await page.locator('.vertex-handle').count()) === 4 &&
      (await page.getByTestId('side-bar').count()) === 0,
    JSON.stringify(outro.anchor),
  )
  // o rectângulo ficou para o lado do rato: a norte da linha de base
  const [, y] = toM(...outro.anchor.center)
  const lados = await page.locator('path.area-ring').first().boundingBox()
  check(
    'rectângulo: fica do lado da linha de base em que se clicou',
    Math.abs(lados.y + lados.height - (box.y + box.height / 2 + 60)) < 4 &&
      Math.abs(lados.y - (box.y + box.height / 2 - 60)) < 4,
    `${Math.round(lados.y)} + ${Math.round(lados.height)} px, centro y ${Math.round(y)} m`,
  )
  check('rectângulo: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})

// As teclas e o que falta: Backspace anda para trás um passo de cada vez, sem rato a
// profundidade fica à direita da linha de base e «Outro lado» troca-a, e o Esc cancela.
scenario('rectangulo-por-um-lado-teclas', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await rectangulo(page).click()
  await clickMapCentro(page, -100, 0)
  await teclas(page, '5')
  await page.keyboard.press('Tab')
  await teclas(page, '90')
  await page.keyboard.press('Enter')
  const curto = await estado(page)
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  check(
    'rectângulo: um lado com menos de 10 m é recusado, e di-lo',
    /pelo menos 10 m/.test(curto) && (await vertices(page)) === 1,
    curto,
  )
  await clickMapCentro(page, 100, 0)
  // sem o rato no mapa
  await page.mouse.move(5, 5)
  await page.waitForTimeout(80)
  await page.keyboard.press('Enter')
  const falta = await estado(page)
  await teclas(page, '12')
  const passos = []
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press('Backspace')
    await page.waitForTimeout(60)
    passos.push(await vertices(page))
  }
  check(
    'Backspace: apaga a profundidade, depois o segundo ponto, depois o primeiro',
    /Falta a profundidade/.test(falta) && passos.join() === '2,2,1,0',
    `${falta} ${passos}`,
  )

  await clickMapCentro(page, -100, 0)
  await clickMapCentro(page, 100, 0)
  await page.mouse.move(5, 5)
  await page.waitForTimeout(80)
  const campo = page.getByTestId('draw-distance')
  await campo.fill('200')
  const previa = () => page.locator('path.rect-preview').boundingBox()
  const box = await page.locator('.leaflet-container').boundingBox()
  const linha = box.y + box.height / 2
  const direita = await previa()
  await page.getByRole('button', { name: /^Outro lado$/ }).click()
  await page.waitForTimeout(80)
  const esquerda = await previa()
  check(
    'sem rato: a profundidade fica à direita da linha de base, e «Outro lado» troca-a',
    Math.abs(direita.y - linha) < 4 && Math.abs(esquerda.y + esquerda.height - linha) < 4,
    `${Math.round(direita.y)} e ${Math.round(esquerda.y + esquerda.height)}, linha ${Math.round(linha)}`,
  )
  await page.keyboard.press('Escape')
  await page.waitForTimeout(150)
  check(
    'Esc: cancela o rectângulo',
    (await vertices(page)) === 0 && (await page.locator('path.area-ring').count()) === 0,
  )
  await page.evaluate(() => /** @type {any} */ (document.activeElement)?.blur())
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(400)
  check('Esc: o Ctrl+Z traz a área de antes', (await page.locator('path.area-ring').count()) >= 1)
  check('teclas: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})

// A outra maneira, pelo centro: um clique põe a forma com as medidas do cartão, e a
// escolha fica para a vez seguinte.
scenario('rectangulo-pelo-centro', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await rectangulo(page).click()
  await page.getByTestId('rect-way').getByRole('button', { name: 'Pelo centro' }).click()
  await clickMapCentro(page, 0, 40)
  await page.waitForTimeout(400)
  // com a área posta, o painel passa sozinho para os parâmetros de voo
  await abrirNoPainel(page, 'area')
  await medida(page, /^Comprimento/).fill('400')
  await medida(page, /^Comprimento/).press('Enter')
  await medida(page, /^Largura/).fill('300')
  await medida(page, /^Largura/).press('Enter')
  await medida(page, /^Orientação/).fill('45')
  await medida(page, /^Orientação/).press('Enter')
  await page.waitForTimeout(400)
  const p = await savedProject(page)
  check(
    'pelo centro: um clique e as medidas do cartão dão 12.00 ha',
    /12\.00 ha/.test(await cartao(page)) &&
      [p.anchor.length, p.anchor.width, p.anchor.orientation].join() === '400,300,45',
    JSON.stringify(p.anchor),
  )
  const antes = p.anchor.center
  await clickMapCentro(page, 60, 90)
  await page.waitForTimeout(400)
  const depois = (await savedProject(page)).anchor.center
  check(
    'pelo centro: outro clique muda o centro',
    depois[0] > antes[0] && depois[1] < antes[1],
    `${antes} → ${depois}`,
  )
  // o primeiro clique larga a ferramenta, que ficou na mão; o segundo desenha outro
  await rectangulo(page).click()
  await rectangulo(page).click()
  const lembrado = await page
    .getByTestId('rect-way')
    .getByRole('button', { name: 'Pelo centro' })
    .getAttribute('aria-pressed')
  check(
    'pelo centro: a escolha fica para o rectângulo seguinte',
    lembrado === 'true' && (await page.getByTestId('rect-drawing').count()) === 0,
  )
  await page.getByTestId('rect-way').getByRole('button', { name: 'Por um lado' }).click()
  check(
    'pelo centro: e volta-se ao desenho por um lado',
    (await page.getByTestId('rect-drawing').count()) === 1,
  )
  check('pelo centro: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})

const lado = async (page, d, a) => {
  await teclas(page, d)
  await page.keyboard.press('Tab')
  await teclas(page, a)
  await page.keyboard.press('Enter')
}
const comprimento = (linha) => {
  const ms = linha.map((v) => toM(...v))
  return ms.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - ms[i][0], q[1] - ms[i][1]), 0)
}

// O eixo do corredor e o pé da face com as medidas do polígono (#280).
scenario('medidas-corredor-e-face', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await modo(page, /^Corredor$|^Corridor$/)
  await page.getByRole('button', { name: DESENHAR_EIXO }).click()
  await clickMap(page, 700, 900)
  await page.keyboard.down('Shift')
  await page.mouse.move(...(await noEcra(page, 1100, 960)))
  await page.waitForTimeout(80)
  const preso = await rotulo(page)
  await page.keyboard.up('Shift')
  await lado(page, '500', '90')
  await lado(page, '250', '45')
  await page.mouse.move(5, 5)
  await page.waitForTimeout(100)
  const total = await page.getByTestId('draw-length').innerText()
  check(
    'corredor: o rótulo, os 45° e o comprimento escrito; a barra não dá área',
    /· 90\.0° · preso a 45°/.test(preso) &&
      total === '750.0 m' &&
      (await page.getByTestId('draw-area').count()) === 0,
    `${preso} ${total}`,
  )
  await page.keyboard.press('Enter')
  await page.waitForTimeout(500)
  const eixo = (await savedProject(page)).corridorConfig.centreline
  check(
    'corredor: o Enter conclui, com o eixo de 500 + 250 m escrito',
    eixo?.length === 3 && Math.abs(comprimento(eixo) - 750) < 4,
    `${eixo?.length} pontos, ${eixo && comprimento(eixo).toFixed(1)} m`,
  )

  await modo(page, /^Face$/)
  await page.getByRole('button', { name: /^Desenhar$/ }).click()
  // preso ao canto da área, e o duplo clique põe um só vértice com a distância escrita
  const canto = (await savedProject(page)).ring.map((v) => toM(...v))
  const [cx, cy] = canto[0]
  const [px, py] = await noEcra(page, cx, cy)
  await page.mouse.move(px + 5, py - 5)
  await page.waitForTimeout(80)
  const aneis = await page.locator('path.snap-vertex').count()
  await page.mouse.click(px + 5, py - 5)
  await page.waitForTimeout(400)
  await page.mouse.move(...(await noEcra(page, 1200, 1000)))
  await teclas(page, '300')
  await page.mouse.dblclick(...(await noEcra(page, 1200, 1000)))
  await page.waitForTimeout(500)
  const pe = (await savedProject(page)).faceConfig.baseline
  const inicio = pe && toM(...pe[0])
  check(
    'face: o primeiro ponto prende-se ao canto da área, e o duplo clique conclui com 300 m',
    aneis === 1 &&
      pe?.length === 2 &&
      Math.hypot(inicio[0] - cx, inicio[1] - cy) < 0.1 &&
      Math.abs(comprimento(pe) - 300) < 2,
    `${aneis} anel, ${pe?.length} pontos, ${pe && comprimento(pe).toFixed(1)} m`,
  )
  check('corredor e face: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})

// A barra recolhida a meio do desenho: fica a pastilha, e o que se escreve vale na mesma.
scenario('barra-das-medidas-recolhida', async () => {
  const { page, errors } = await openMission({
    area: fx.rect,
    dem: false,
    viewport: { width: 1024, height: 768 },
  })
  await naBarra(page)
    .getByRole('button', { name: /^Polígono$/ })
    .click()
  await clickMapCentro(page, -100, -60)
  await mover(page, 40, 0)
  const recolher = page.getByTestId('draw-collapse')
  const barra = page.getByTestId('draw-measures')
  const grande = await barra.boundingBox()
  const aberta = await recolher.getAttribute('aria-expanded')
  await recolher.focus()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(100)
  const pequena = await barra.boundingBox()
  check(
    'recolher: com o teclado, fica uma pastilha com a distância e o azimute, e o foco no botão',
    aberta === 'true' &&
      (await recolher.getAttribute('aria-expanded')) === 'false' &&
      Boolean(await recolher.getAttribute('aria-label')) &&
      pequena.height < 45 &&
      pequena.height * pequena.width < (grande.height * grande.width) / 3 &&
      (await page.evaluate(() => document.activeElement?.dataset.testid)) === 'draw-collapse' &&
      /[\d.]+ m · [\d.]+°/.test(await page.getByTestId('draw-pill').innerText()),
    `${Math.round(grande.width)} × ${Math.round(grande.height)} → ${Math.round(pequena.width)} × ${Math.round(pequena.height)} px`,
  )
  await teclas(page, '400')
  await page.keyboard.press('Tab')
  await teclas(page, '90')
  const escrito = await page.getByTestId('draw-pill').innerText()
  const ambar = await page
    .locator('[data-testid="draw-pill"] b')
    .evaluateAll((els) => els.map((e) => getComputedStyle(e).color))
  await page.keyboard.press('Enter')
  await teclas(page, '99999999')
  await page.keyboard.press('Enter')
  const aviso = await page.getByTestId('draw-status').boundingBox()
  check(
    'recolhida: o que se escreve aparece a âmbar, o Enter põe o vértice, e um erro vê-se',
    escrito.replace(/\s+/g, ' ') === '400 m · 90°' &&
      ambar.every((c) => c === 'rgb(251, 191, 36)') &&
      (await vertices(page)) === 2 &&
      aviso.height > 10,
    `${escrito} ${ambar}`,
  )
  // a escolha vale para o desenho seguinte; com o rato, o teclado volta ao mapa
  await page.keyboard.press('Escape')
  await rectangulo(page).click()
  await clickMapCentro(page, -100, -60)
  const lembrada = await recolher.getAttribute('aria-expanded')
  await recolher.click()
  const foco = await page.evaluate(() =>
    document.activeElement?.classList.contains('leaflet-container'),
  )
  check(
    'recolhida: fica assim no desenho seguinte, e um clique volta a mostrar tudo',
    lembrada === 'false' && foco && (await page.getByTestId('draw-distance').count()) === 1,
  )
  check('barra recolhida: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})
