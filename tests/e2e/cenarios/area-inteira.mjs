import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { exportKmz } from '../apoio/exportar.mjs'
import { kmzTextos } from '../apoio/ficheiros.mjs'
import { caixaM, clickMap, dragMarker } from '../apoio/mapa.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import {
  abrirNoPainel,
  closeDrawer,
  configure,
  marcarBase,
  openDrawer,
  undo,
} from '../apoio/painel.mjs'
import { savedProject } from '../apoio/projecto.mjs'
import { rectRing, toLL, toM } from '../fixtures.mjs'

// A área inteira (#274): mover e rodar o conjunto, com as zonas e as marcas, e
// alinhar as linhas de voo com um lado.

const quadrado = (x, y, l) => [toLL(x, y), toLL(x + l, y), toLL(x + l, y + l), toLL(x, y + l)]
const geojson = (nome, aneis) => {
  const file = join(OUT, nome)
  const coordinates = aneis.map((r) => [...r, r[0]])
  writeFileSync(
    file,
    JSON.stringify({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates } }),
  )
  return file
}
const comZonas = () =>
  geojson('ai-duas-zonas.geojson', [
    rectRing.slice(0, -1),
    quadrado(500, 600, 200),
    quadrado(1900, 1200, 200),
  ])
/** O que ficou gravado, em metros. */
const gravado = async (page) => {
  await page.waitForTimeout(700)
  const p = await savedProject(page)
  const m = (r) => r.map((q) => toM(...q))
  return {
    ring: m(p.ring),
    holes: (p.holes ?? []).map(m),
    marcas: p.split.noFlyZones,
    angle: p.params.angle,
    bases: (p.bases ?? []).map((b) => b.point),
  }
}
/** O maior desvio entre os vértices de `b` e os de `a` mudados por `f`. */
const desvio = (a, b, f) =>
  Math.max(...a.map(f).map(([x, y], i) => Math.hypot(x - b[i][0], y - b[i][1])))
const lados = (r) =>
  r.map(([x, y], i) => {
    const [u, v] = r[(i + 1) % r.length]
    return Math.hypot(u - x, v - y)
  })
const marcarNaoSobrevoar = (page, n) =>
  page
    .getByTestId(`zone-kind-${n}`)
    .getByRole('button', { name: /Não sobrevoar|No overflight/ })
    .click()
/** O azimute (0–180) dos troços compridos da rota, ponderado pelo comprimento. */
async function rumoDasLinhas(file) {
  const { waylines } = await kmzTextos(file)
  const pts = [...waylines.matchAll(/<coordinates>\s*([-\d.]+),([-\d.]+)/g)].map((m) =>
    toM(Number(m[1]), Number(m[2])),
  )
  let [s, c] = [0, 0]
  for (let i = 0; i + 1 < pts.length; i++) {
    const [dx, dy] = [pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]]
    const d = Math.hypot(dx, dy)
    if (d < 300) continue
    const az = Math.atan2(dx, dy)
    s += d * Math.sin(2 * az)
    c += d * Math.cos(2 * az)
  }
  return ((Math.atan2(s, c) * 90) / Math.PI + 180) % 180
}
/** A diferença entre dois azimutes de linhas (o sentido não conta). */
const entre = (a, b) => Math.abs(((((a - b) % 180) + 270) % 180) - 90)

scenario('area-inteira-mover', async () => {
  const { page, errors } = await openMission({ area: comZonas(), dem: false })
  await abrirNoPainel(page, 'area')
  await marcarNaoSobrevoar(page, 2)
  await abrirNoPainel(page, 'bases')
  await marcarBase(page).click()
  await clickMap(page, 1000, 1600)
  await page.keyboard.press('Escape')
  const a = await gravado(page)
  const pega = page.locator('.anchor-handle')
  await dragMarker(page, pega, 60, -30)
  const b = await gravado(page)
  const [dx, dy] = [b.ring[0][0] - a.ring[0][0], b.ring[0][1] - a.ring[0][1]]
  // o referencial dos fixtures é plano: 1 % da distância chega para a diferença
  const tol = Math.hypot(dx, dy) * 0.01 + 0.5
  const mais = ([x, y]) => [x + dx, y + dy]
  check(
    'mover: o contorno e as duas zonas vão juntos',
    dx > 50 &&
      dy > 20 &&
      desvio(a.ring, b.ring, mais) < tol &&
      b.holes.length === 2 &&
      a.holes.every((h, i) => desvio(h, b.holes[i], mais) < tol),
    `${Math.round(dx)} m E, ${Math.round(dy)} m N`,
  )
  check(
    'mover: a marca «não sobrevoar» fica na zona 2, e a base fica no sítio',
    JSON.stringify([a.marcas, b.marcas]) === '[[1],[1]]' &&
      a.bases.length === 1 &&
      JSON.stringify(a.bases) === JSON.stringify(b.bases) &&
      (await page.locator('.area-ghost').count()) === 0,
    JSON.stringify([a.marcas, b.marcas, a.bases, b.bases]),
  )
  // as setas, com o foco na pega: 1 m, e 10 m com Shift; o foco volta à pega nova
  await pega.focus()
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(300)
  await page.keyboard.press('Shift+ArrowUp')
  const c = await gravado(page)
  check(
    'mover: → 1 m para leste e Shift+↑ 10 m para norte, com as zonas',
    Math.abs(c.ring[0][0] - b.ring[0][0] - 1) < 0.1 &&
      Math.abs(c.ring[0][1] - b.ring[0][1] - 10) < 0.1 &&
      Math.abs(c.holes[1][0][1] - b.holes[1][0][1] - 10) < 0.1,
    `${c.ring[0][0] - b.ring[0][0]}, ${c.ring[0][1] - b.ring[0][1]}`,
  )
  check(
    'mover: as pegas têm nome',
    /^Mover a área/.test(await pega.getAttribute('aria-label')) &&
      /^Rodar a área/.test(await page.locator('.rotate-handle').getAttribute('aria-label')),
  )
  await undo(page) // as setas seguidas são um passo só
  const d = await gravado(page)
  check('mover: um Ctrl+Z desfaz as setas', desvio(b.ring, d.ring, (p) => p) < 0.01)
  await undo(page)
  const e = await gravado(page)
  check(
    'mover: outro repõe a área, as zonas e a marca como estavam',
    JSON.stringify([e.ring, e.holes, e.marcas]) === JSON.stringify([a.ring, a.holes, a.marcas]),
  )
  check('mover: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

scenario('area-inteira-rodar', async () => {
  const { page, errors } = await openMission({ area: comZonas(), dem: false })
  await abrirNoPainel(page, 'area')
  await marcarNaoSobrevoar(page, 1)
  const a = await gravado(page)
  const campo = page.getByTestId('area-turn').locator('input')
  await campo.fill('30')
  await campo.press('Enter')
  const b = await gravado(page)
  // 30° no sentido dos ponteiros, à volta do centro da área
  const [cx, cy] = [0, 1].map((k) => a.ring.reduce((s, p) => s + p[k], 0) / a.ring.length)
  const [co, si] = [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)]
  const roda = ([x, y]) => [cx + (x - cx) * co + (y - cy) * si, cy - (x - cx) * si + (y - cy) * co]
  const maior = Math.max(
    desvio(a.ring, b.ring, roda),
    ...a.holes.map((h, i) => desvio(h, b.holes[i], roda)),
  )
  const [la, lb] = [lados(a.ring), lados(b.ring)]
  check(
    'rodar: 30° escritos e Enter rodam o contorno e as zonas à volta do centro',
    maior < 12,
    `desvio ${maior.toFixed(1)} m no referencial plano`,
  )
  check(
    'rodar: os lados mantêm o comprimento, a marca a zona, e as linhas o azimute',
    la.every((l, i) => Math.abs(lb[i] / l - 1) < 0.005) &&
      JSON.stringify(b.marcas) === '[0]' &&
      a.angle === b.angle,
    `${la.map(Math.round)} e ${lb.map(Math.round)} m; ${b.angle}°`,
  )
  await undo(page)
  const c = await gravado(page)
  check(
    'rodar: um Ctrl+Z repõe tudo',
    JSON.stringify([c.ring, c.holes, c.marcas]) === JSON.stringify([a.ring, a.holes, a.marcas]),
  )
  // a pega, arrastada para a direita, roda no sentido dos ponteiros; as setas, 1°
  const pega = page.locator('.rotate-handle')
  await dragMarker(page, pega, 80, 0)
  const d = await gravado(page)
  await undo(page)
  await pega.focus()
  await page.keyboard.press('Shift+ArrowRight')
  const e = await gravado(page)
  const rumo = (r) => (Math.atan2(r[1][0] - r[0][0], r[1][1] - r[0][1]) * 180) / Math.PI
  check(
    'rodar: a pega no mapa roda para o lado para que se arrasta, e Shift+→ roda 10°',
    rumo(d.ring) - rumo(a.ring) > 3 && Math.abs(rumo(e.ring) - rumo(a.ring) - 10) < 0.2,
    `${(rumo(d.ring) - rumo(a.ring)).toFixed(2)}° e ${(rumo(e.ring) - rumo(a.ring)).toFixed(2)}°`,
  )
  check('rodar: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

scenario('area-inteira-alinhar-com-um-lado', async () => {
  const ring = [toLL(300, 300), toLL(1500, 600), toLL(1300, 1300), toLL(400, 1200)]
  const caixa = caixaM(ring)
  const { page, errors } = await openMission({ area: geojson('ai-obliqua.geojson', [ring]) })
  await configure(page, { tf: true })
  const lado = (Math.atan2(1200, 300) * 180) / Math.PI // o lado 1, 75,96°
  // um quarto do lado: no meio está a pega do ponto intermédio
  await clickMap(page, 600, 375, caixa)
  const barra = page.getByTestId('side-bar')
  check(
    'alinhar: um clique num lado escolhe-o, com o comprimento e o azimute na barra',
    /^Lado 1: 12\d\d m, 7[56][.,]?\d*°/.test((await barra.innerText()).trim()) &&
      (await page.locator('path.area-side').count()) === 1,
    await barra.innerText(),
  )
  await barra.getByRole('button', { name: 'Linhas paralelas a este lado' }).click()
  const p = await gravado(page)
  await exportReady(page)
  const rp = await rumoDasLinhas(await exportKmz(page, join(OUT, 'ai-paralelas.kmz')))
  check(
    'alinhar: paralelas, o azimute do lado passa ao parâmetro e às linhas do KMZ',
    entre(p.angle, lado) < 0.3 && entre(rp, p.angle) < 0.5,
    `lado ${lado.toFixed(2)}°, parâmetro ${p.angle}°, KMZ ${rp.toFixed(2)}°`,
  )
  // no cartão dos parâmetros de voo, o mesmo lado
  await abrirNoPainel(page, 'voo')
  check(
    'alinhar: escolhido o rumo, a barra sai do mapa e o lado larga-se',
    (await barra.count()) === 0 && (await page.locator('path.area-side').count()) === 0,
  )
  await openDrawer(page, 'voo')
  await page.getByTestId('side-select').selectOption('0')
  await page
    .getByTestId('side-align-panel')
    .getByRole('button', { name: 'Linhas perpendiculares a este lado' })
    .click()
  await closeDrawer(page)
  check('alinhar: pela lista da gaveta, a barra não aparece no mapa', (await barra.count()) === 0)
  const q = await gravado(page)
  await page.waitForTimeout(1500)
  await exportReady(page)
  const rq = await rumoDasLinhas(await exportKmz(page, join(OUT, 'ai-perpendiculares.kmz')))
  check(
    'alinhar: perpendiculares, na gaveta, a 90° do lado, também no KMZ',
    entre(q.angle, lado + 90) < 0.3 && entre(rq, q.angle) < 0.5 && q.angle >= 0 && q.angle < 360,
    `parâmetro ${q.angle}°, KMZ ${rq.toFixed(2)}°`,
  )
  await undo(page)
  const r = await gravado(page)
  check('alinhar: o Ctrl+Z repõe o azimute anterior', r.angle === p.angle, `${r.angle}°`)
  // com um vértice seleccionado, o lado é o que lá chega: o que a caixa do vértice mede
  await page.locator('.vertex-handle').nth(1).click()
  await page.waitForTimeout(250)
  check(
    'alinhar: com um vértice seleccionado, é o lado que lá chega',
    (await page.getByTestId('side-select').inputValue()) === '0',
    await page.getByTestId('side-select').inputValue(),
  )
  check('alinhar: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// Um vértice, um lado, as pegas e a régua no mesmo mapa: uma escolha de cada vez, no
// mesmo sítio, e cada tecla com um só dono.
scenario('area-inteira-uma-escolha-de-cada-vez', async () => {
  const { page, errors } = await openMission({ area: comZonas(), dem: false })
  const caixa = page.getByTestId('vertex-box')
  const barra = page.getByTestId('side-bar')
  const quantas = async () => [await caixa.count(), await barra.count()]
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  // o lado oeste, que a caixa em baixo ao centro não tapa; fora do meio, onde está a
  // pega do ponto intermédio
  const lado = () => clickMap(page, 200, 1500)
  await lado()
  const comLado = await quantas()
  await page.locator('.zone-vertex-handle.zone-of-1').first().click()
  const comVertice = await quantas()
  await lado()
  const outra = await quantas()
  await page.locator('.vertex-handle').nth(1).click()
  const daArea = await quantas()
  check(
    'uma escolha: o lado e o vértice trocam de lugar, e nunca estão os dois',
    igual(
      [comLado, comVertice, outra, daArea],
      [
        [0, 1],
        [1, 0],
        [0, 1],
        [1, 0],
      ],
    ),
    JSON.stringify([comLado, comVertice, outra, daArea]),
  )

  // um clique longe de tudo larga o que está escolhido, vértice ou lado
  await clickMap(page, 1200, 500)
  const semVertice = await quantas()
  await lado()
  await clickMap(page, 1200, 500)
  const semLado = await quantas()
  check(
    'uma escolha: um clique no mapa, longe dos lados, larga o vértice e larga o lado',
    igual(
      [semVertice, semLado],
      [
        [0, 0],
        [0, 0],
      ],
    ),
    JSON.stringify([semVertice, semLado]),
  )

  await page.locator('.vertex-handle').nth(1).click()
  const comprimento = page.getByTestId('vertex-length')
  await comprimento.fill('2000')
  const a = await gravado(page)
  await comprimento.focus()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Delete')
  await page.keyboard.press('Enter')
  const b = await gravado(page)
  check(
    'teclas: no campo da caixa são dele, e o Enter move só esse vértice',
    b.ring.length === 4 &&
      igual(
        b.ring.map((p, i) => igual(p, a.ring[i])),
        [true, false, true, true],
      ) &&
      igual(a.holes, b.holes),
    `${b.ring.length} vértices`,
  )
  await undo(page)

  // com um vértice escolhido e o foco na pega: o Delete não apaga, o Esc larga o
  // vértice, e as setas movem a área toda
  await page.locator('.vertex-handle').nth(1).click()
  const pega = page.locator('.anchor-handle')
  await pega.focus()
  await page.keyboard.press('Delete')
  await page.keyboard.press('Enter')
  const c = await gravado(page)
  const aberta = await caixa.count()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(250)
  const largada = await caixa.count()
  await page.locator('.vertex-handle').nth(1).click()
  await pega.focus()
  await page.keyboard.press('Shift+ArrowUp')
  const d = await gravado(page)
  check(
    'teclas: na pega, o Delete não apaga o vértice, o Esc larga-o e as setas movem tudo',
    igual(c.ring, a.ring) &&
      aberta === 1 &&
      largada === 0 &&
      [...d.ring, ...d.holes.flat()].every(
        (p, i) => Math.abs(p[1] - [...a.ring, ...a.holes.flat()][i][1] - 10) < 0.1,
      ),
    `${c.ring.length} vértices, caixa ${aberta} e ${largada}`,
  )
  await undo(page)

  // o Esc com o foco num botão da barra do lado
  await lado()
  await barra.getByRole('button').first().focus()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(250)
  check('teclas: o Esc na barra do lado larga-o', igual(await quantas(), [0, 0]))

  // a régua mede por cima da pega, sem a arrastar, e a barra do lado dá-lhe o lugar
  await lado()
  await page
    .getByTestId('map-draw-tools')
    .getByRole('button', { name: /^Régua/ })
    .click()
  const naRegua = await quantas()
  const centro = await pega.boundingBox()
  await page.mouse.click(centro.x + 13, centro.y + 13)
  await page.waitForTimeout(400)
  await clickMap(page, 2000, 500)
  const medida = await page.getByTestId('ruler-status').innerText()
  const e = await gravado(page)
  check(
    'régua: um clique na pega é um ponto da medida, e a área não se mexe',
    igual(naRegua, [0, 0]) &&
      /^\d+[.,]\d m/.test(medida) &&
      (await page.locator('.rotate-handle').count()) === 0 &&
      igual(e.ring, a.ring),
    medida,
  )
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')

  // «Por coordenadas…» numa zona, com a área e as pegas dela no mapa
  await page
    .getByTestId('map-draw-tools')
    .getByRole('button', { name: 'Desenhar zona', exact: true })
    .click()
  await page.getByTestId('zone-shape').getByRole('button', { name: 'Polígono' }).click()
  const inicio = page.getByTestId('draw-start')
  await inicio.getByRole('button', { name: 'Por coordenadas…' }).click()
  check(
    'por coordenadas: os campos abrem, sem as pegas nem a barra do lado por cima',
    (await inicio.locator('input').count()) >= 2 &&
      igual(await quantas(), [0, 0]) &&
      (await page.locator('.area-handle').count()) === 0,
  )
  check('uma escolha: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
