import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import JSZip from 'jszip'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { lerGuia } from '../apoio/guia.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, modo } from '../apoio/painel.mjs'
import { toLL } from '../fixtures.mjs'

/* ---- importar a geometria em cada modo (#170) ---------------------------- */
// O eixo do Corredor, o pé da Face e a área do Circular entram de um ficheiro
// sem sair do separador: a linha importada fica enquadrada, descarrega o
// relevo, grava-se e desfaz-se como a desenhada; na Face, o lado do voo fica
// pedido até se confirmar.
scenario('importar-geometria-nos-modos', async () => {
  const { page, errors } = await openMission({})
  const campo = page.locator('input[accept=".kml,.geojson,.json,.zip,.kmz"]')
  const eixo = [toLL(300, 300), toLL(1400, 900), toLL(2600, 700)]
  const curta = [toLL(300, 1500), toLL(500, 1500)]
  const kmlLinha = (l) =>
    `<Placemark><LineString><coordinates>${l.map((p) => `${p.join(',')},120`).join(' ')}</coordinates></LineString></Placemark>`
  const kml = join(OUT, 'linhas.kml')
  writeFileSync(
    kml,
    `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>${kmlLinha(curta)}${kmlLinha(eixo)}</Document></kml>`,
  )
  const metros = join(OUT, 'linha-metros.geojson')
  writeFileSync(
    metros,
    JSON.stringify({
      type: 'LineString',
      coordinates: [
        [-87000, -105000],
        [-86000, -104600],
      ],
    }),
  )
  const desfazer = async () => {
    await page.evaluate(() => document.activeElement?.blur())
    await page.keyboard.press('Control+z')
    await page.waitForTimeout(900)
  }
  // o que o projecto gravou sozinho (a gravação espera 500 ms)
  const gravado = async () => {
    await page.waitForTimeout(900)
    return page.evaluate(() =>
      JSON.parse(localStorage.getItem('dji-mission-planner:project:v1') ?? '{}'),
    )
  }
  const igual = (a, b) =>
    a?.length === b.length && a.every((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]) < 1e-9)
  /** A linha está toda dentro do mapa, e ocupa boa parte dele? */
  const enquadrada = () =>
    page.evaluate(() => {
      const m = document.querySelector('.leaflet-container').getBoundingClientRect()
      const l = [...document.querySelectorAll('path[stroke="#f97316"][stroke-width="3"]')][0]
      if (!l) return false
      const b = l.getBoundingClientRect()
      return (
        b.left >= m.left &&
        b.right <= m.right &&
        b.top >= m.top &&
        b.bottom <= m.bottom &&
        b.width > m.width / 5
      )
    })
  const importar = async (f) => {
    await campo.setInputFiles(f)
    await page.waitForTimeout(1200)
  }
  const texto = (id) =>
    page
      .getByTestId(id)
      .innerText()
      .catch(() => '')

  // Corredor: a mais comprida de duas linhas
  await modo(page, /^Corredor$|^Corridor$/)
  await importar(kml)
  check(
    'importar: o corredor fica com a linha mais comprida, enquadrada, e diz quantas ficaram de fora',
    igual((await gravado()).corridorConfig?.centreline, eixo) &&
      (await enquadrada()) &&
      /ficaram de fora: 1\./.test(await texto('import-notes')),
    await texto('import-notes'),
  )
  await exportReady(page)
  check('importar: o relevo do corredor descarrega e a missão exporta-se', true)
  await page.screenshot({ path: join(OUT, 'importar-corredor.png') })
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.waitForTimeout(500)
  await page.screenshot({ path: join(OUT, 'importar-corredor-1024.png') })
  await page.setViewportSize({ width: 1500, height: 950 })
  await importar(fx.rect)
  check(
    'importar: um ficheiro só com polígonos recusa-se com a razão, e o eixo fica',
    /só tem polígonos/.test(await texto('import-error')) &&
      igual((await gravado()).corridorConfig?.centreline, eixo),
    await texto('import-error'),
  )
  await importar(metros)
  const pergunta = await page.locator('#crs-select').isVisible()
  await page.getByRole('button', { name: /^(Converter|Convert)$/ }).click()
  await page.waitForTimeout(900)
  const convertida = (await gravado()).corridorConfig?.centreline
  check(
    'importar: em metros pergunta o sistema, e converte',
    pergunta && convertida?.length === 2 && Math.abs(convertida[0][0] + 9.13) < 0.1,
    JSON.stringify(convertida),
  )
  await desfazer()
  const voltou = igual((await gravado()).corridorConfig?.centreline, eixo)
  await page
    .getByTestId('card-corredor-1')
    .getByRole('button', { name: /^(Limpar|Clear)$/ })
    .click()
  const limpo = (await gravado()).corridorConfig?.centreline
  await desfazer()
  const reposto = igual((await gravado()).corridorConfig?.centreline, eixo)
  await desfazer()
  check(
    'importar: Ctrl+Z desfaz a importação e a limpeza, uma de cada vez',
    voltou && !limpo && reposto && !(await gravado()).corridorConfig?.centreline,
    JSON.stringify({ voltou, limpo, reposto }),
  )

  // Face: o lado por confirmar, que não bloqueia e sobrevive ao recarregar
  await modo(page, /^Face$/)
  await importar(kml)
  const pedido = page.getByTestId('face-side-confirm')
  check(
    'importar: a face fica com o pé do ficheiro e pede para confirmar o lado do voo',
    igual((await gravado()).faceConfig?.baseline, eixo) &&
      (await enquadrada()) &&
      (await pedido.isVisible()),
  )
  await exportReady(page)
  check('importar: o lado por confirmar não bloqueia a exportação', true)
  await page.screenshot({ path: join(OUT, 'importar-face.png') })
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.waitForTimeout(500)
  await page.screenshot({ path: join(OUT, 'importar-face-1024.png') })
  await page.setViewportSize({ width: 1500, height: 950 })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('card-fachada-1').waitFor({ state: 'visible', timeout: 20000 })
  await abrirNoPainel(page, 'fachada-1')
  const depois = await pedido.isVisible()
  const notaDoLado = async () => (await lerGuia(page)).nota('faceParams')
  const guiaPede = await notaDoLado()
  await pedido.getByRole('button').click()
  const confirmado = (await pedido.count()) === 0
  // o guia pergunta o mesmo: responder num dos dois sítios chega
  check(
    'importar: confirmar o lado no painel dá o visto ao passo do guia',
    guiaPede === 'confirm' && (await notaDoLado()) === 'done',
    `${guiaPede} → ${await notaDoLado()}`,
  )
  await importar(kml)
  const pedeDeNovo = await pedido.isVisible()
  if (await page.getByTestId('first-steps-faceParams-read').count())
    await page.getByTestId('first-steps-faceParams-read').click()
  await page.getByTestId('first-steps-faceParams').click()
  check(
    'importar: confirmar o lado no guia tira o pedido do painel',
    pedeDeNovo && (await pedido.count()) === 0,
  )
  await importar(kml)
  const outraVez = await pedido.isVisible()
  await page
    .getByTestId('face-side')
    .getByRole('button', { name: /^(Direita|Right)$/ })
    .click()
  check(
    'importar: o pedido volta com o projecto e só sai ao confirmar ou mudar o lado',
    depois && confirmado && outraVez && (await pedido.count()) === 0,
    JSON.stringify({ depois, confirmado, outraVez }),
  )

  // desenhar também se desfaz, e uma linha desenhada não pede o lado
  await page.getByRole('button', { name: /^Desenhar$|^Draw$/ }).click()
  const mapa = await page.locator('.leaflet-container').boundingBox()
  for (const dx of [-120, 60])
    await page.mouse.click(mapa.x + mapa.width / 2 + dx, mapa.y + mapa.height / 2)
  await page.waitForTimeout(300)
  await page.getByRole('button', { name: /^Concluir$|^Finish$/ }).click()
  const desenhada = (await gravado()).faceConfig
  // o lado da linha nova não fica na de antes, que era à direita
  await page
    .getByTestId('face-side')
    .getByRole('button', { name: /^(Esquerda|Left)$/ })
    .click()
  await desfazer()
  check(
    'importar: Ctrl+Z desfaz também o desenho, e volta a linha importada com o seu lado',
    desenhada?.baseline?.length === 2 &&
      !desenhada.sideToConfirm &&
      (await gravado()).faceConfig?.side === 'right' &&
      igual((await gravado()).faceConfig?.baseline, eixo),
    JSON.stringify(desenhada?.baseline),
  )

  // Circular: a importação da Área, com os seus erros e o seu passo do Ctrl+Z
  await modo(page, /^Circular$/)
  await abrirNoPainel(page, 'circular-1')
  await importar(kml)
  const erroArea = await texto('import-error')
  await importar(fx.multi)
  const aviso = await texto('import-warning')
  await page.screenshot({ path: join(OUT, 'importar-circular.png') })
  const anel = (await gravado()).ring
  await desfazer()
  // o KMZ do Google Earth, com o polígono no doc.kml
  const doEarth = new JSZip()
  doEarth.file(
    'doc.kml',
    `<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><Polygon><outerBoundaryIs><LinearRing><coordinates>${[...anel, anel[0]].map((p) => p.join(',')).join(' ')}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>`,
  )
  const kmzEarth = join(OUT, 'importar-area.kmz')
  writeFileSync(kmzEarth, await doEarth.generateAsync({ type: 'nodebuffer' }))
  await importar(kmzEarth)
  check(
    'importar: um KMZ do Google Earth dá a área do polígono dele',
    (await gravado()).ring?.length === anel.length,
  )
  await desfazer()
  check(
    'importar: o Circular importa a área com as mensagens da Área, e o Ctrl+Z desfaz',
    /nenhum polígono/.test(erroArea) &&
      /Usou-se o maior/.test(aviso) &&
      anel?.length === 4 &&
      !(await gravado()).ring,
    [erroArea, aviso].join(' | '),
  )
  check('importar: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
