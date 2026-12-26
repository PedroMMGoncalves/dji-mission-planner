import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { headerKml, panelExport } from '../apoio/exportar.mjs'
import { centro, kmlRing } from '../apoio/ficheiros.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { configure } from '../apoio/painel.mjs'
import { rectRing, toLL, toM } from '../fixtures.mjs'

/* ---- mover a area inteira ------------------------------------------------ */
// A pega central so existia quando a area vinha da ancora: numa area
// importada, ou com a divisao em mosaico/bateria ligada (onde a edicao de
// vertices esta desligada de proposito), nao havia forma de reposicionar o
// conjunto todo. E justamente ai que faz falta.
scenario('area-mover-inteira', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  // mosaico: `editable` fica falso, que era a condicao que escondia a pega
  await configure(page, { split: 'Quadrícula' })
  const pega = page.locator('.anchor-handle')
  check('mover: ha pega central numa area importada com mosaico', (await pega.count()) === 1)

  const antes = kmlRing(
    await panelExport(page, await headerKml(page), join(OUT, 'mover-antes.kml')),
  )
  const box = await pega.boundingBox()
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 140, y + 70, { steps: 12 })
  await page.mouse.up()
  await page.waitForTimeout(600)

  const depois = kmlRing(
    await panelExport(page, await headerKml(page), join(OUT, 'mover-depois.kml')),
  )
  const a = centro(antes)
  const b = centro(depois)
  check('mover: a area foi para leste', b[0] > a[0], `${a[0].toFixed(5)} -> ${b[0].toFixed(5)}`)
  check('mover: a area foi para sul', b[1] < a[1], `${a[1].toFixed(5)} -> ${b[1].toFixed(5)}`)
  const lado = (r) => {
    const p0 = toM(r[0][0], r[0][1])
    const p1 = toM(r[1][0], r[1][1])
    return Math.hypot(p1[0] - p0[0], p1[1] - p0[1])
  }
  check(
    'mover: a forma nao muda',
    Math.abs(lado(antes) - lado(depois)) < 1,
    `${lado(antes).toFixed(1)} vs ${lado(depois).toFixed(1)} m`,
  )
  check('mover: o anel mantem os vertices', antes.length === depois.length)

  // Ctrl+Z desfaz o movimento inteiro: a area volta ao sitio de partida
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(600)
  const desfeito = kmlRing(
    await panelExport(page, await headerKml(page), join(OUT, 'mover-desfeito.kml')),
  )
  const c = centro(desfeito)
  check(
    'mover: Ctrl+Z repoe a area onde estava',
    Math.abs(c[0] - a[0]) < 1e-9 && Math.abs(c[1] - a[1]) < 1e-9,
    `${c[0].toFixed(6)},${c[1].toFixed(6)}`,
  )
  check('mover: sem erros de pagina', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// O KML da área que os botões dão para o Pilot 2 (#49): numa área importada
// com um buraco, o ficheiro tem um só Placemark com um só Polygon, só com o
// anel exterior — nem buracos, nem base, nem GCPs, nem faixas —, e o título
// do botão avisa que o buraco fica de fora (K-B1 da revisão da exportação)
scenario('area-kml-pilot2-um-poligono', async () => {
  const comBuraco = join(OUT, 'area-com-buraco.geojson')
  const buraco = [toLL(1200, 800), toLL(1600, 800), toLL(1600, 1200), toLL(1200, 1200)]
  writeFileSync(
    comBuraco,
    JSON.stringify({
      type: 'Feature',
      properties: {},
      geometry: { type: 'Polygon', coordinates: [rectRing, [...buraco, buraco[0]]] },
    }),
  )
  const { page, errors } = await openMission({ area: comBuraco, dem: false })
  const item = await headerKml(page)
  const dica = (await item.getAttribute('title')) ?? ''
  const txt = readFileSync(await panelExport(page, item, join(OUT, 'area-pilot2.kml')), 'utf8')
  const n = (re) => (txt.match(re) || []).length
  check(
    'KML do Pilot 2: um Document, um Placemark, um Polygon, sem buracos nem outros elementos',
    n(/<Document>/g) === 1 &&
      n(/<Placemark>/g) === 1 &&
      n(/<Polygon>/g) === 1 &&
      n(/<outerBoundaryIs>/g) === 1 &&
      !/innerBoundaryIs|<Point>|<LineString>|<Folder>|<Style/.test(txt),
    `${n(/<Placemark>/g)} Placemark, ${n(/<Polygon>/g)} Polygon, ${n(/innerBoundaryIs/g)} buracos`,
  )
  const anel = kmlRing(join(OUT, 'area-pilot2.kml'))
  check(
    'KML do Pilot 2: o anel exterior da área, fechado',
    anel.length === rectRing.length &&
      anel[0][0] === anel.at(-1)[0] &&
      anel[0][1] === anel.at(-1)[1],
    `${anel.length} vértices`,
  )
  check(
    'KML do Pilot 2: o título do botão diz que o buraco fica de fora',
    /buraco fica de fora|hole is left out/.test(dica),
    dica,
  )
  check('KML do Pilot 2: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
