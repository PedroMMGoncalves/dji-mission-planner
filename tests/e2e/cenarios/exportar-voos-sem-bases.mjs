import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import JSZip from 'jszip'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { download, headerExport, headerMenu, itemName } from '../apoio/exportar.mjs'
import { zipOrder, zipTexts } from '../apoio/ficheiros.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, configure, semSeguirTerreno } from '../apoio/painel.mjs'

// Sem bases: os dois «todos», KMZ e KML, com os mesmos voos pela mesma
// ordem; os «por base» e o mapa «Bases e blocos» só aparecem com bases.
scenario('exportar-voos-sem-bases', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await semSeguirTerreno(page)
  await configure(page, { split: 'Quadrícula' })
  await exportReady(page)
  // as exportações por voo, no «Resumo e exportar»
  await abrirNoPainel(page, 'resumo')
  const panel = page.getByTestId('flight-exports')
  const conta = (id) => panel.getByTestId(id).count()
  check(
    'sem bases: KMZ e KML de todos, sem os por base nem o mapa das bases',
    (await conta('export-all-flights')) === 1 &&
      (await conta('export-kml-all')) === 1 &&
      (await conta('export-by-base')) === 0 &&
      (await conta('export-kml-by-base')) === 0 &&
      (await conta('export-bases-kml')) === 0,
  )
  const [kmzName, kmzFile] = await download(
    page,
    panel.getByTestId('export-all-flights'),
    join(OUT, 'sem-bases-voos.zip'),
  )
  const [kmlName, kmlFile] = await download(
    page,
    panel.getByTestId('export-kml-all'),
    join(OUT, 'sem-bases-kml.zip'),
  )
  const kmz = await zipOrder(kmzFile)
  // sem bases o botão da missão (o do cabeçalho e o do fim do cartão 7, o
  // mesmo) escreve o ZIP de todos, e a dica di-lo
  const cab = headerExport(page)
  const [cabName] = await download(page, cab, join(OUT, 'sem-bases-cabecalho.zip'))
  const [fimName] = await download(
    page,
    page.getByTestId('summary-export-mission'),
    join(OUT, 'sem-bases-cartao7.zip'),
  )
  check(
    'sem bases: o cabeçalho e o fim do cartão 7 escrevem o ZIP de todos, e a dica di-lo',
    cabName === kmzName &&
      fimName === kmzName &&
      /Todos os voos \(KMZ, ZIP\)/.test(await cab.getAttribute('title')) &&
      (await page.getByTestId('summary-export-mission').getAttribute('title')) ===
        (await cab.getAttribute('title')),
    `${cabName} / ${fimName}`,
  )
  // e o par KML dele, «Exportar KML da área» (no fim do cartão 7 e na seta): os KML
  // dos blocos todos soltos, o mesmo que «Todos os blocos (KML, ZIP)»
  const fimKml = page.getByTestId('summary-export-area')
  const [fimKmlName, fimKmlFile] = await download(
    page,
    fimKml,
    join(OUT, 'sem-bases-cartao7-kml.zip'),
  )
  const cabKml = (await headerMenu(page)).getByTestId('header-export-area')
  const cabKmlNome = await itemName(cabKml)
  const cabKmlDica = await cabKml.getAttribute('title')
  const [cabKmlName, cabKmlFile] = await download(page, cabKml, join(OUT, 'sem-bases-cab-kml.zip'))
  const todosKml = await zipTexts(kmlFile)
  check(
    'sem bases: «Exportar KML da área (ZIP)» escreve o ZIP de todos os blocos, no cartão 7 e na seta, e a dica di-lo',
    (await fimKml.innerText()).trim() === 'Exportar KML da área (ZIP)' &&
      cabKmlNome === 'Exportar KML da área (ZIP)' &&
      (await fimKml.getAttribute('title')) === cabKmlDica &&
      /Todos os blocos \(KML, ZIP\)/.test(cabKmlDica) &&
      fimKmlName === kmlName &&
      cabKmlName === kmlName &&
      (await zipTexts(fimKmlFile)) === todosKml &&
      (await zipTexts(cabKmlFile)) === todosKml,
    `${(await fimKml.innerText()).trim()} → ${fimKmlName} | ${cabKmlNome} → ${cabKmlName}`,
  )
  const kmlZip = await JSZip.loadAsync(readFileSync(kmlFile))
  const kml = Object.keys(kmlZip.files)
  // o voo no nome: o que vem depois do tipo (…_area_3.kmz, …_poligono_3.kml)
  const voo = (n, tipo) => n.replace(new RegExp(`^.*_${tipo}_`), '').replace(/\.km[lz]$/, '')
  check(
    'sem bases: «…_kml.zip» ao lado de «…_voos.zip», com o mesmo prefixo',
    kmzName.endsWith('_voos.zip') && kmlName === kmzName.replace(/_voos\.zip$/, '_kml.zip'),
    `${kmzName} / ${kmlName}`,
  )
  check(
    'sem bases: um KML por voo, solto na raiz, pela ordem e com o número dos KMZ',
    kml.length >= 2 &&
      kml.length === kmz.length &&
      kml.every((n) => /^[\w-]+_poligono_\d+\.kml$/.test(n)) &&
      kml.map((n) => voo(n, 'poligono')).join() === kmz.map((n) => voo(n, 'area')).join(),
    `${kml.join(' ')} / ${kmz.join(' ')}`,
  )
  const texts = await Promise.all(kml.map((n) => kmlZip.file(n).async('string')))
  check(
    'sem bases: cada KML tem um só Polygon, sem buracos, com o nome do ficheiro',
    texts.every(
      (txt, i) =>
        (txt.match(/<Polygon>/g) || []).length === 1 &&
        !txt.includes('innerBoundaryIs') &&
        txt.includes(`<name>${kml[i].replace(/\.kml$/, '')}</name>`),
    ),
  )
  check('sem bases: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
