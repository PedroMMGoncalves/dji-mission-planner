import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import jsQR from 'jsqr'
import JSZip from 'jszip'
import { AGL_M, OUT } from '../apoio/ambiente.mjs'
import {
  baseRows,
  blockOfFlightMap,
  flightOfFile,
  proposeAndWait,
  zonesReady,
} from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { download, headerExport, headerMenu, itemName, voosDoRotulo } from '../apoio/exportar.mjs'
import { paginasPdf, zipOrder, zipTexts } from '../apoio/ficheiros.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, configure } from '../apoio/painel.mjs'
import { ground, toM } from '../fixtures.mjs'
import { analyseRoute, readRoutes } from '../kmz.mjs'

/**
 * O texto de um código QR desenhado em <svg> (a folha A4 da base): o SVG
 * passa a um canvas no browser, como o papel o mostraria, e os píxeis são
 * lidos aqui por um descodificador independente (jsQR).
 */
async function lerQr(locator) {
  const { w, data } = await locator.evaluate(async (svg) => {
    const img = new Image()
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`
    await img.decode()
    const w = 360
    const c = document.createElement('canvas')
    c.width = w
    c.height = w
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, w, w)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(img, 0, 0, w, w)
    const px = ctx.getImageData(0, 0, w, w).data
    let s = ''
    for (let i = 0; i < px.length; i += 8192) s += String.fromCharCode(...px.subarray(i, i + 8192))
    return { w, data: btoa(s) }
  })
  return jsQR(new Uint8ClampedArray(Buffer.from(data, 'base64')), w, w)?.data ?? null
}

/** Título da missão dentro de um KMZ (o <name> da pasta do template.kml). */
async function kmzTitle(buf) {
  const kmz = await JSZip.loadAsync(buf)
  const tpl = await kmz.file('wpmz/template.kml').async('string')
  return /<Folder>\s*<name>([^<]*)<\/name>/.exec(tpl)?.[1] ?? null
}

// Exportação base a base: no campo o operador chega à base B e só quer os
// voos dela. ZIP da base B só com os voos de B, pela ordem de voo e com o
// rótulo no nome; um voo só; todos; KML de campo; ficha na checklist.
scenario('bases-exportar-por-base', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await abrirNoPainel(page, 'missao')
  await page
    .locator('select')
    .filter({ has: page.locator('option[value="M300RTK"]') })
    .first()
    .selectOption('M300RTK')
  await configure(page, { tf: true, split: 'Bateria' })
  await proposeAndWait(page)
  await zonesReady(page)
  await exportReady(page)
  const rows = await baseRows(page)
  const order = await page
    .getByTestId('block-row')
    .evaluateAll((els) => els.map((e) => e.dataset.flight))
  const withFlights = rows.filter((r) => r.blocks.length > 0)
  check(
    'por base: pelo menos duas bases com voos',
    withFlights.length >= 2,
    rows.map((r) => `${r.label}:${r.blocks.length}`).join(' '),
  )
  // as exportações por voo e por base, no «Resumo e exportar»
  await abrirNoPainel(page, 'resumo')
  const panel = page.getByTestId('flight-exports')
  check(
    'por base: um só botão «Voos por base (KMZ, ZIP)» (e não um por base)',
    (await panel.getByTestId('export-by-base').count()) === 1 &&
      (await panel.getByTestId('export-base-flights').count()) === 0,
  )
  // dois pares iguais: KMZ (a rota) e KML (o polígono), cada um com todos
  // soltos num ZIP e numa pasta por base
  const kmzGroup = panel.getByRole('group', { name: /^KMZ/ })
  const kmlGroup = panel.getByRole('group', { name: /^KML/ })
  check(
    'exportar: dois pares, KMZ e KML, cada um com todos (ZIP) e por base (ZIP)',
    (await kmzGroup.getByTestId('export-all-flights').count()) === 1 &&
      (await kmzGroup.getByTestId('export-by-base').count()) === 1 &&
      (await kmlGroup.getByTestId('export-kml-all').count()) === 1 &&
      (await kmlGroup.getByTestId('export-kml-by-base').count()) === 1,
  )
  const header = headerExport(page)
  check(
    'por base: os botões seguem o preflight do botão do cabeçalho',
    (await panel.getByTestId('export-all-flights').isDisabled()) === (await header.isDisabled()) &&
      (await panel.getByTestId('export-by-base').isDisabled()) === (await header.isDisabled()),
  )

  // todos os voos por base: uma pasta por base, cada uma com os seus voos
  // pela ordem de voo (com vários pilotos, cada um leva as suas pastas)
  const B = withFlights[1]
  const wantB = order.filter((f) => f.startsWith(`${B.label}-`))
  const [zipByBase, fileByBase] = await download(
    page,
    panel.getByTestId('export-by-base'),
    join(OUT, 'voos-por-base.zip'),
  )
  const prefix = zipByBase.replace(/_voos-por-base\.zip$/, '')
  const entries = await zipOrder(fileByBase)
  check(
    'por base: ZIP «…_voos-por-base.zip»',
    zipByBase.endsWith('_voos-por-base.zip') && /_area-tf$/.test(prefix),
    zipByBase,
  )
  check(
    'por base: uma pasta por base com voos, e cada voo na pasta da sua base',
    withFlights.every((r) => entries.some((n) => n.startsWith(`base-${r.label}/`))) &&
      entries.every((n) => {
        const m = /^base-([A-Z]+)\/[^/]+_([A-Z]+)-\d+\.kmz$/.exec(n)
        return m && m[1] === m[2]
      }) &&
      entries.length === order.length,
    entries.join(' '),
  )
  const inB = entries.filter((n) => n.startsWith(`base-${B.label}/`))
  check(
    `por base: a pasta da base ${B.label} só tem os voos dela, pela ordem de voo`,
    inB.map(flightOfFile).join(',') === wantB.join(','),
    `${inB.join(' ')} / ${wantB.join(' ')}`,
  )
  check(
    'por base: cada KMZ chama-se <missão>_area-tf_<voo>.kmz',
    inB.every((n) => {
      const f = n.split('/').pop()
      return f.startsWith(`${prefix}_${B.label}-`) && /^[\w-]+\.kmz$/.test(f)
    }),
    inB.join(' '),
  )
  const zip = await JSZip.loadAsync(readFileSync(fileByBase))
  const titles = await Promise.all(
    inB.map(async (n) => kmzTitle(await zip.file(n).async('nodebuffer'))),
  )
  check(
    'por base: o título da missão no KMZ é o nome do ficheiro',
    titles.every(
      (t, i) =>
        t ===
        inB[i]
          .split('/')
          .pop()
          .replace(/\.kmz$/, ''),
    ),
    titles.join(' '),
  )
  // KML por base: uma pasta por base com um KML por voo (só o polígono, para
  // a missão de mapeamento do Pilot 2) e mapa/ com a base
  const [zipKml, fileKml] = await download(
    page,
    panel.getByTestId('export-kml-by-base'),
    join(OUT, 'kml-por-base.zip'),
  )
  const kmlZip = await JSZip.loadAsync(readFileSync(fileKml))
  const kmlEntries = Object.keys(kmlZip.files).filter((n) => n.endsWith('.kml'))
  const polys = kmlEntries.filter((n) => !n.includes('/mapa/'))
  const stem = prefix.replace(/_area.*$/, '')
  check(
    'kml por base: ZIP «…_kml-por-base.zip», com o prefixo do ZIP dos voos',
    zipKml === `${prefix}_kml-por-base.zip`,
    zipKml,
  )
  check(
    'kml por base: um KML por voo na pasta da sua base, pela ordem de voo, e mapa/ por base',
    polys.map((n) => flightOfFile(n.replace(/\.kml$/, '.kmz'))).join(',') === order.join(',') &&
      polys.every((n) => {
        const m = /^base-([A-Z]+)\/[^/]+_poligono_([A-Z]+)-\d+\.kml$/.exec(n)
        return m && m[1] === m[2]
      }) &&
      withFlights.every((r) =>
        kmlEntries.includes(`base-${r.label}/mapa/${stem}_mapa_base-${r.label}.kml`),
      ),
    kmlEntries.join(' '),
  )
  const polyTexts = await Promise.all(polys.map((n) => kmlZip.file(n).async('string')))
  check(
    'kml por base: cada KML de bloco tem um só Placemark com um só Polygon fechado, sem buracos, e o nome do ficheiro',
    polyTexts.every((txt, i) => {
      const name = polys[i]
        .split('/')
        .pop()
        .replace(/\.kml$/, '')
      const coords = (/<coordinates>([^<]*)<\/coordinates>/.exec(txt)?.[1] ?? '')
        .trim()
        .split(/\s+/)
      return (
        (txt.match(/<Placemark>/g) || []).length === 1 &&
        (txt.match(/<Polygon>/g) || []).length === 1 &&
        !txt.includes('innerBoundaryIs') &&
        txt.includes(`<name>${name}</name>`) &&
        coords.length >= 4 &&
        coords[0] === coords[coords.length - 1]
      )
    }),
    polys.join(' '),
  )
  // KML de todos os blocos, o par do ZIP de todos os voos: os mesmos KML de
  // bloco do ZIP por base, com o mesmo texto, soltos na raiz e sem mapa/
  const [zipKmlAll, fileKmlAll] = await download(
    page,
    panel.getByTestId('export-kml-all'),
    join(OUT, 'kml-todos.zip'),
  )
  const kmlAllZip = await JSZip.loadAsync(readFileSync(fileKmlAll))
  const kmlAll = Object.keys(kmlAllZip.files)
  const kmlAllTexts = await Promise.all(kmlAll.map((n) => kmlAllZip.file(n).async('string')))
  check(
    'kml todos: ZIP «…_kml.zip», com o prefixo do ZIP dos voos',
    zipKmlAll === `${prefix}_kml.zip`,
    zipKmlAll,
  )
  check(
    'kml todos: os KML de bloco do ZIP por base, soltos na raiz, pela ordem de voo e com o mesmo texto',
    kmlAll.join(' ') === polys.map((n) => n.split('/').pop()).join(' ') &&
      kmlAllTexts.length === polyTexts.length &&
      kmlAllTexts.every((txt, i) => txt === polyTexts[i]),
    kmlAll.join(' '),
  )
  const routesB = (await readRoutes(fileByBase)).filter((x) =>
    x.name.startsWith(`base-${B.label}/`),
  )
  const refB = routesB.map((x) => {
    const a = analyseRoute(x.wpml, { toM, ground, aglNominalM: AGL_M })
    return Math.max(...a.points.map(([px, py, h]) => AGL_M + ground(px, py) - h))
  })
  check(
    `por base: as alturas dos voos de ${B.label} referem-se à cota da sua zona (±2 m)`,
    refB.length === wantB.length && refB.every((r) => Math.abs(r - B.ref) <= 2),
    `${refB.map((r) => r.toFixed(1)).join(',')} / ${B.ref}`,
  )

  // um voo só: o segundo da lista (ou o único de B)
  const pick = wantB[wantB.length - 1]
  const blockOfFlight = await blockOfFlightMap(page)
  await panel.getByTestId('export-flight-select').selectOption(String(blockOfFlight.get(pick)))
  const [oneName, oneFile] = await download(
    page,
    panel.getByTestId('export-one-flight'),
    join(OUT, 'um-voo.kmz'),
  )
  check(
    `um voo: KMZ «${prefix}_${pick}.kmz»`,
    flightOfFile(oneName) === pick && oneName.startsWith(`${prefix}_`),
    oneName,
  )
  check(
    'um voo: título no KMZ igual ao nome do ficheiro',
    (await kmzTitle(readFileSync(oneFile))) === oneName.replace(/\.kmz$/, ''),
  )

  // todos os voos: o ZIP de todos, pela ordem de voo; igual ao do cabeçalho
  const [allName, allFile] = await download(
    page,
    panel.getByTestId('export-all-flights'),
    join(OUT, 'todos.zip'),
  )
  const all = await zipOrder(allFile)
  check(
    'todos: «…_voos.zip» com todos os voos pela ordem de voo',
    allName === `${prefix}_voos.zip` && all.map(flightOfFile).join(',') === order.join(','),
    `${allName}: ${all.join(' ')}`,
  )
  // o cabeçalho com bases: um clique, um ficheiro — o ZIP por base (M3-U16);
  // o dos voos soltos continua em «Exportar voos»
  const [headName, headFile] = await download(page, header, join(OUT, 'cabecalho.zip'))
  check(
    'todos: o botão do cabeçalho, que diz quantos voos saem, descarrega um só ZIP, o por base',
    headName === zipByBase &&
      (await zipOrder(headFile)).join() === entries.join() &&
      voosDoRotulo(await header.innerText()) === order.length,
    `${(await header.innerText()).trim()} → ${headName}`,
  )
  // o fim do cartão 7 é o par do cabeçalho, igual em tudo: nome, dica,
  // preflight e ficheiro; a dica diz qual dos ZIP de «Exportar voos» sai
  const fimMissao = page.getByTestId('summary-export-mission')
  const [fimName, fimFile] = await download(page, fimMissao, join(OUT, 'cartao7.zip'))
  check(
    'cartão 7: o botão da missão é o do cabeçalho (nome, dica e o mesmo ZIP por base)',
    (await fimMissao.innerText()).trim() === (await header.innerText()).trim() &&
      (await fimMissao.getAttribute('title')) === (await header.getAttribute('title')) &&
      /Voos por base \(KMZ, ZIP\)/.test(await header.getAttribute('title')) &&
      (await fimMissao.isDisabled()) === (await header.isDisabled()) &&
      fimName === headName &&
      (await zipOrder(fimFile)).join() === entries.join(),
    `${(await fimMissao.innerText()).trim()} → ${fimName} | ${await header.getAttribute('title')}`,
  )
  // «Exportar KML da área», o par KML do botão da missão: com bases, os KML dos
  // blocos numa pasta por base, o mesmo que «Blocos por base (KML, ZIP)»
  const fimKml = page.getByTestId('summary-export-area')
  const [fimKmlName, fimKmlFile] = await download(page, fimKml, join(OUT, 'cartao7-kml.zip'))
  check(
    'cartão 7: com bases, «Exportar KML da área (ZIP)» escreve o ZIP dos KML por base, e a dica di-lo',
    (await fimKml.innerText()).trim() === 'Exportar KML da área (ZIP)' &&
      /Blocos por base \(KML, ZIP\)/.test(await fimKml.getAttribute('title')) &&
      fimKmlName === zipKml &&
      (await zipTexts(fimKmlFile)) === (await zipTexts(fileKml)) &&
      (await page.getByTestId('summary-export-area-notes').count()) === 0,
    `${(await fimKml.innerText()).trim()} → ${fimKmlName}`,
  )
  // no cabeçalho, um item do menu da seta do botão de exportar
  const cabKml = (await headerMenu(page)).getByTestId('header-export-area')
  const cabKmlNome = await itemName(cabKml)
  const cabKmlDica = await cabKml.getAttribute('title')
  const [cabKmlName, cabKmlFile] = await download(page, cabKml, join(OUT, 'cab-kml.zip'))
  check(
    'cartão 7: «Exportar KML da área» é o do cabeçalho (nome, dica e o mesmo ficheiro)',
    (await fimKml.innerText()).trim() === cabKmlNome &&
      (await fimKml.getAttribute('title')) === cabKmlDica &&
      fimKmlName === cabKmlName &&
      (await zipTexts(fimKmlFile)) === (await zipTexts(cabKmlFile)),
    `${(await fimKml.innerText()).trim()} → ${fimKmlName} | cabeçalho: ${cabKmlNome}`,
  )
  // e o polígono da área inteira, à parte, na seta: «Polígono da área (KML)»
  const poligono = (await headerMenu(page)).getByTestId('header-export-area-polygon')
  const poligonoNome = await itemName(poligono)
  const poligonoDica = await poligono.getAttribute('title')
  const [poligonoName, poligonoFile] = await download(page, poligono, join(OUT, 'cab-area.kml'))
  const poligonoKml = readFileSync(poligonoFile, 'utf8')
  check(
    'cabeçalho: com a área em vários voos, «Polígono da área (KML)» dá só o polígono da área',
    poligonoNome === 'Polígono da área (KML)' &&
      /^Só o polígono da área/.test(poligonoDica) &&
      /\.kml$/.test(poligonoName) &&
      (poligonoKml.match(/<Polygon>/g) ?? []).length === 1,
    `${poligonoNome} → ${poligonoName}`,
  )
  // a seta do botão de exportar tem as outras do cartão 7 («Exportar voos»
  // menos «Um voo», que pede a escolha do voo): os mesmos nomes e a mesma
  // linha a dizer o que sai, as mesmas dicas, o mesmo estado e os mesmos
  // ficheiros
  const pares = [
    ['export-all-flights', 'header-export-all-flights'],
    ['export-by-base', 'header-export-by-base'],
    ['export-kml-all', 'header-export-kml-all'],
    ['export-kml-by-base', 'header-export-kml-by-base'],
    ['export-bases-kml', 'header-export-bases-kml'],
  ]
  const menu = await headerMenu(page)
  const nomesMenu = await menu
    .getByRole('menuitem')
    .evaluateAll((els) => els.map((e) => e.innerText.split('\n')[0].trim()))
  const diferentes = []
  for (const [fim, cab] of pares) {
    const a = panel.getByTestId(fim)
    const b = menu.getByTestId(cab)
    if (
      (await b.count()) !== 1 ||
      (await a.innerText()).trim() !== (await b.innerText()).trim() ||
      (await a.getAttribute('title')) !== (await b.getAttribute('title')) ||
      (await a.isDisabled()) !== (await b.isDisabled())
    )
      diferentes.push(fim)
  }
  await page.keyboard.press('Escape')
  check(
    'cabeçalho: o menu da seta tem as exportações do cartão 7, com o mesmo nome, dica e estado',
    diferentes.length === 0 &&
      nomesMenu.join(' | ') ===
        [
          'Exportar KML da área (ZIP)',
          'Polígono da área (KML)',
          'Todos os voos (KMZ, ZIP)',
          'Voos por base (KMZ, ZIP)',
          'Todos os blocos (KML, ZIP)',
          'Blocos por base (KML, ZIP)',
          'Bases e blocos (KML)',
        ].join(' | '),
    `${nomesMenu.join(' | ')}${diferentes.length ? ` — diferentes: ${diferentes.join(', ')}` : ''}`,
  )
  const [menuTodosName, menuTodosFile] = await download(
    page,
    (await headerMenu(page)).getByTestId('header-export-all-flights'),
    join(OUT, 'cab-todos.zip'),
  )
  const [menuMapaName, menuMapaFile] = await download(
    page,
    (await headerMenu(page)).getByTestId('header-export-bases-kml'),
    join(OUT, 'cab-bases.kml'),
  )
  const [fimMapaName, fimMapaFile] = await download(
    page,
    panel.getByTestId('export-bases-kml'),
    join(OUT, 'cartao7-bases.kml'),
  )
  check(
    'cabeçalho: os itens do menu descarregam os ficheiros do cartão 7 (todos os voos, bases e blocos)',
    menuTodosName === allName &&
      (await zipOrder(menuTodosFile)).join() === all.join() &&
      menuMapaName === fimMapaName &&
      readFileSync(menuMapaFile, 'utf8') === readFileSync(fimMapaFile, 'utf8'),
    `${menuTodosName}, ${menuMapaName}`,
  )

  // KML de campo: bases, zonas, blocos com o rótulo do voo
  const [kmlName, kmlFile] = await download(
    page,
    panel.getByTestId('export-bases-kml'),
    join(OUT, 'bases.kml'),
  )
  const kml = readFileSync(kmlFile, 'utf8')
  const names = [...kml.matchAll(/<name>([^<]*)<\/name>/g)].map((m) => m[1])
  check('kml: ficheiro «…_bases.kml»', kmlName.endsWith('_bases.kml'), kmlName)
  check(
    'kml: um ponto por base com o rótulo e uma zona com o raio efectivo',
    withFlights.every(
      (r) => names.includes(`Base ${r.label}`) && names.includes(`Zona ${r.label} (${r.radius} m)`),
    ),
    names.filter((n) => /Base|Zona/.test(n)).join(' | '),
  )
  check(
    'kml: um contorno por bloco com o rótulo do voo, pela ordem de voo',
    order.every((f) => names.includes(f)) &&
      names.filter((n) => order.includes(n)).join(',') === order.join(','),
    names.filter((n) => /^[A-Z]+-\d+$/.test(n)).join(' '),
  )
  check(
    'kml: a ficha da base leva os ficheiros dos voos',
    inB.every((n) => kml.includes(n.split('/').pop())),
  )

  // checklist de campo: um cartão por base com voos, que abre a folha A4 dela
  await page.getByRole('button', { name: /Checklist de campo|Field checklist/ }).click()
  const sec = page.getByTestId('checklist-bases')
  await sec.waitFor({ timeout: 10000 })
  const cartoes = await sec
    .getByTestId('base-sheet-card')
    .evaluateAll((els) => els.map((e) => e.dataset.baseLabel))
  check(
    'checklist: uma ficha por base com voos',
    cartoes.join() === withFlights.map((r) => r.label).join(),
    cartoes.join(),
  )
  // a folha A4 da base B, aberta no cartão dela
  const cartaoB = sec.locator(`[data-testid="base-sheet-card"][data-base-label="${B.label}"]`)
  await cartaoB.click()
  const folha = page.getByTestId('sheet-view').getByTestId('base-sheet')
  await folha.waitFor({ timeout: 10000 })
  const sB = await folha.evaluate((e) => ({
    label: e.dataset.baseLabel,
    text: e.innerText,
    href: e.querySelector('[data-testid="base-sheet-link"]')?.getAttribute('href') ?? '',
    flights: [...e.querySelectorAll('[data-testid="base-sheet-flight"]')].map(
      (r) => r.dataset.flight,
    ),
  }))
  check(
    `checklist: ficha da base ${B.label} com coordenadas, ligação, zona, cota, voos e ficheiros`,
    sB.label === B.label &&
      /-?\d+\.\d{6}, -?\d+\.\d{6}/.test(sB.text) &&
      /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/.test(sB.href) &&
      // a zona de descolagem, no primeiro número da folha
      /Zona de descolagem\s+\d+ m/.test(sB.text) &&
      /Descolar a menos de \d+ m do ponto|Descolar no ponto marcado/.test(sB.text) &&
      /Voo acima do planeado\s+entre 0 e \+\d+ m/.test(sB.text) &&
      /Distância VLOS/i.test(sB.text) &&
      // «1 necessário» com um voo, «N necessários» com mais
      /necessários?/.test(sB.text) &&
      // M3-U10: alturas no comando, % do útil e os parâmetros do plano
      /Altura no comando/i.test(sB.text) &&
      // com as casas que o KMZ leva; a mínima e a máxima: «150–180 m», «−5 a 109 m», ou um só valor se forem iguais
      /Altura no comando\s+(−?\d+(\.\d+)?|\d+(\.\d+)?–\d+(\.\d+)?|−\d+(\.\d+)? a −?\d+(\.\d+)?) m\s+mín\.–máx\., da descolagem/.test(
        sB.text,
      ) &&
      /\d+ %/.test(sB.text) &&
      /altura [\d.]+ m( sobre o terreno \(±[\d.]+ m\))? · [\d.]+ m\/s · linhas a [\d.]+ m · sobreposição \d+\/\d+ %/.test(
        sB.text,
      ) &&
      sB.flights.join(',') === wantB.join(',') &&
      inB.every((n) => sB.text.includes(n.split('/').pop())),
    sB.text.replace(/\s+/g, ' ').slice(0, 300),
  )
  // o código QR da folha lê-se e abre o ponto da base: a mesma ligação dos mapas
  const qrB = await lerQr(folha.getByTestId('base-sheet-qr'))
  check(
    `checklist: o código QR da ficha da base ${B.label} dá a ligação do ponto da base`,
    qrB !== null && qrB === sB.href,
    `${qrB} / ${sB.href}`,
  )
  // impressa, a folha é uma página A4 (com voos a mais, a letra encolhe e cabe)
  // ao imprimir, a página volta a desenhar-se: medida já no papel, a folha perdia a
  // redução e saía cortada, sem os críticos nem o registo
  await folha.evaluate((e) => {
    window.__reducao = [e.style.getPropertyValue('--print-zoom')]
    window.addEventListener('afterprint', () =>
      window.__reducao.push(e.style.getPropertyValue('--print-zoom')),
    )
  })
  const pdfFolha = await page.pdf({ format: 'A4' })
  const reducao = await page.evaluate(() => window.__reducao)
  check(
    'checklist: a folha mantém no papel a redução medida no ecrã',
    reducao.length === 2 && Number(reducao[0]) < 1 && reducao[1] === reducao[0],
    reducao.join(' → '),
  )
  check(
    'checklist: a folha da base imprime-se numa página A4',
    paginasPdf(pdfFolha) === 1,
    `${paginasPdf(pdfFolha)} páginas`,
  )
  // Esc volta à checklist, com o foco no cartão da base
  await page.keyboard.press('Escape')
  check(
    'checklist: Esc fecha a folha e devolve o foco ao cartão da base',
    (await page.getByTestId('sheet-view').count()) === 0 &&
      (await cartaoB.evaluate((e) => e === document.activeElement)),
  )
  check(
    'checklist: a linha do dia soma os voos de todas as bases contra os conjuntos da equipa',
    (await sec.getByTestId('sheets-day').count()) === 1 &&
      /Dia: \d+ voos? · conjuntos de baterias: \d+ necessários?/.test(
        await sec.getByTestId('sheets-day').innerText(),
      ),
    await sec
      .getByTestId('sheets-day')
      .innerText()
      .catch(() => ''),
  )
  // «Imprimir as N fichas»: uma folha por base, que só existem enquanto se imprime
  await page.evaluate(() => {
    window.__folhas = null
    window.print = () => {
      window.__folhas = [
        ...document.querySelectorAll('[data-testid="sheets-print"] [data-testid="base-sheet"]'),
      ].map((e) => e.dataset.baseLabel)
    }
  })
  await sec.getByTestId('sheets-print-all').click()
  const impressas = await page.evaluate(() => window.__folhas)
  check(
    'checklist: «Imprimir as N fichas» imprime uma folha por base com voos',
    (impressas ?? []).join() === withFlights.map((r) => r.label).join() &&
      (await page.getByTestId('sheets-print').count()) === 0,
    (impressas ?? []).join(),
  )
  // na fase Durante, o selector de voo: os voos do plano pela ordem de voo,
  // com os dados do escolhido; é só uma vista (as caixas não mudam)
  await page.getByRole('tab', { name: /Durante/ }).click()
  const selector = page.getByTestId('chk-flight-select')
  const opcoes = await selector.locator('option').evaluateAll((els) => els.map((e) => e.value))
  const marcadas = () => page.locator('[role="checkbox"][aria-checked="true"]').count()
  const antesDoVoo = await marcadas()
  await selector.selectOption(wantB[0])
  check(
    'checklist: o selector de voo do Durante tem os voos do plano, e o escolhido diz a sua base',
    opcoes.join(',') === order.join(',') &&
      new RegExp(`Base ${B.label} · zona \\d+ m`).test(
        await page.getByTestId('chk-flight-info').innerText(),
      ) &&
      (await marcadas()) === antesDoVoo,
    `${opcoes.join(' ')} | ${await page.getByTestId('chk-flight-info').innerText()}`,
  )
  await page.getByRole('button', { name: /Voltar ao planeador|Back to planner/ }).click()

  // relatório: a mesma ficha, inteira no botão por baixo da tabela dos voos
  // (a tabela tem a ficha de cada base numa linha)
  await page.getByRole('button', { name: /^(Relatório|Report)$/ }).click()
  const rep = page.getByTestId('report-bases')
  await rep.waitFor({ timeout: 10000 })
  const verFichas = rep.getByRole('button', { name: /fichas? de campo|field sheets?/ })
  check(
    'relatório: as fichas inteiras começam fechadas, no botão por baixo da tabela',
    (await verFichas.getAttribute('aria-expanded')) === 'false' &&
      (await rep.getByTestId('base-sheet').count()) === 0,
  )
  await verFichas.click()
  await rep.getByTestId('base-sheet').first().waitFor({ timeout: 10000 })
  check(
    'relatório: ficha por base',
    (await verFichas.getAttribute('aria-expanded')) === 'true' &&
      (await rep.getByTestId('base-sheet').count()) === withFlights.length,
  )
  // a tabela dos blocos com os rótulos dos voos do planeador (A-1…), pela
  // ordem de voo — dizia B01… enquanto o mapa dizia 1… e as fichas A-1…
  const repFlights = await page
    .getByTestId('report-block-row')
    .evaluateAll((els) => els.map((e) => e.dataset.flight))
  check(
    'relatório: a tabela dos blocos usa os rótulos dos voos, pela ordem de voo',
    repFlights.join(',') === order.join(','),
    `${repFlights.join(' ')} / ${order.join(' ')}`,
  )
  // a ficha de cada base numa linha da tabela: uma vez cada base com voos,
  // pela ordem dos rótulos (os voos dela por baixo)
  const repBases = await page
    .getByTestId('report-base')
    .evaluateAll((els) => els.map((e) => e.dataset.baseLabel))
  check(
    'relatório: cada base com voos uma vez na tabela dos voos',
    repBases.join() === withFlights.map((r) => r.label).join(),
    repBases.join(' '),
  )
  // impressão: a barra do relatório não sai no papel; o mapa e a tabela sim,
  // em fundo branco
  await page.emulateMedia({ media: 'print' })
  const impresso = await page.evaluate(() => {
    const root = document.querySelector('[role="dialog"][aria-labelledby="rep-title"]')
    const vis = (el) => Boolean(el) && el.getClientRects().length > 0
    return {
      barra: vis(root?.querySelector('header')),
      mapa: vis(root?.querySelector('canvas')),
      tabela: vis(root?.querySelector('[data-testid="report-block-row"]')),
      fundo: getComputedStyle(document.body).backgroundColor,
    }
  })
  await page.emulateMedia({ media: 'screen' })
  check(
    'relatório impresso: sem a barra de cima, com o mapa e a tabela dos voos, em branco',
    !impresso.barra && impresso.mapa && impresso.tabela && impresso.fundo === 'rgb(255, 255, 255)',
    JSON.stringify(impresso),
  )
  check('por base: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
