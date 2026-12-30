import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { download, exportKmz, headerExport, voosDoRotulo } from '../apoio/exportar.mjs'
import { turnModes } from '../apoio/ficheiros.mjs'
import { clickMap, RECT_M } from '../apoio/mapa.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import {
  abrirGrupo,
  abrirNoPainel,
  closeDrawer,
  configure,
  label,
  modo,
  openDrawer,
  pillText,
  semBloqueio,
  semSeguirTerreno,
} from '../apoio/painel.mjs'
import { readRoutes } from '../kmz.mjs'

/* ---- magnetómetro: desenho do levantamento ------------------------------ */
// Critérios de Reid no preflight, linhas de controlo e sobreposição entre
// voos na divisão por linhas, margem, e as camadas de
// geologia do LNEG no controlo de camadas. Os KMZ passam o validador.
scenario('magnetometro-desenho', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await semSeguirTerreno(page)
  await abrirNoPainel(page, 'missao')
  const cartao = page.getByTestId('card-missao')
  await cartao
    .locator('select')
    .filter({ has: page.locator('option[value="M300RTK"]') })
    .first()
    .selectOption('M300RTK')
  await modo(page, /^(Geofísica|Geophysics)$/)
  await configure(page, { tf: true })
  // a divisão por linhas, que o cenário compara com e sem linhas de
  // controlo; estas vêm ligadas (#134): desligadas, para o aviso
  await configure(page, { split: 'Linhas' })
  await openDrawer(page, 'voo')
  await page.getByTestId('mag-control-every').fill('0')
  await page.getByTestId('mag-control-every').press('Tab')
  await closeDrawer(page)
  await exportReady(page)
  const codigos = async () => {
    await page.getByTestId('preflight-pill').click()
    const lista = page.getByTestId('preflight-list')
    await lista.waitFor({ state: 'visible', timeout: 5000 })
    const cs = await lista.locator('[data-code]').evaluateAll((es) => es.map((e) => e.dataset.code))
    await page.keyboard.press('Escape')
    await page.waitForTimeout(200)
    return cs
  }
  const antes = await codigos()
  check(
    'desenho: sem linhas de controlo há aviso, e a nota do que o par altura / espaçamento serve',
    antes.includes('mag-no-control') && antes.some((c) => /^mag-reid-/.test(c)),
    antes.filter((c) => /^mag-/.test(c)).join(','),
  )
  const linhasCsv = async (nomeFicheiro) => {
    await openDrawer(page, 'voo')
    const [, f] = await download(page, page.getByTestId('mag-line-table'), join(OUT, nomeFicheiro))
    await closeDrawer(page)
    return readFileSync(f, 'utf8')
      .trim()
      .split('\n')
      .slice(1)
      .map((l) => l.split(','))
  }
  const semControlo = await linhasCsv('desenho-linhas-0.csv')
  // a proposta de Reid, no cartão 3; os ajustes, na gaveta do voo
  await abrirNoPainel(page, 'voo')
  await abrirGrupo(page, 'voo-calcular')
  const proposta = page.getByTestId('card-voo').getByTestId('mag-proposal')
  check(
    'desenho: a proposta diz a altura e o espaçamento (Reid, 1980), no cartão 3',
    (await proposta.isVisible()) &&
      /\d+ m.*\d+ m.*Reid|Reid.*\d+ m.*\d+ m/s.test(await proposta.innerText()),
    await proposta.innerText(),
  )
  await openDrawer(page, 'voo')
  const escreve = async (id, v) => {
    const campo = page.getByTestId(id)
    await campo.fill(String(v))
    await campo.press('Tab')
  }
  await escreve('mag-control-every', 3)
  check(
    'desenho: o intervalo das linhas de controlo diz-se também em metros',
    /uma a cada \d+ m|one every \d+ m/.test(await page.getByTestId('drawer-voo').innerText()),
  )
  await page.screenshot({ path: join(OUT, 'controlo-intervalo.png') })
  await escreve('mag-overlap-lines', 1)
  check(
    'desenho: não há linha de referência a escolher, também na divisão por linhas',
    !/Linha de referência|Reference line/.test(await page.getByTestId('drawer-voo').innerText()),
  )
  await closeDrawer(page)
  await configure(page, { split: 'Linhas' })
  await exportReady(page)
  const depois = await codigos()
  check(
    'desenho: com linhas de controlo o aviso sai; nenhum bloqueio',
    !depois.includes('mag-no-control') &&
      !depois.includes('mag-flights-unlinked') &&
      semBloqueio(await pillText(page)),
    `${await pillText(page)}: ${depois.filter((c) => /^mag-/.test(c)).join(',')}`,
  )
  const linhas = await linhasCsv('desenho-linhas-1.csv')
  const tipos = (t) => linhas.filter((l) => l[2] === t).length
  const voos = new Set(linhas.map((l) => l[3]))
  check(
    'desenho: a tabela traz as linhas de controlo, perpendiculares às linhas',
    tipos('control') >= 1 &&
      tipos('line') === semControlo.filter((l) => l[2] === 'line').length &&
      linhas
        .filter((l) => l[2] === 'control')
        .every((l) => {
          const d = Math.abs(Number(l[8]) - Number(linhas[0][8])) % 180
          return Math.abs(d - 90) < 2
        }),
    `${tipos('line')} linhas, ${tipos('control')} de controlo`,
  )
  // uma linha do levantamento voada outra vez: a sobreposição
  const repetidas = tipos('repeat')
  check(
    'desenho: vários voos, com linhas repetidas entre eles (sobreposição)',
    voos.size >= 2 && repetidas >= voos.size - 1,
    `${voos.size} voos, ${repetidas} repetições`,
  )
  // nada mais se repete: cada linha voa-se num voo, ou em dois com a sobreposição
  const doLevantamento = linhas.filter((l) => l[2] === 'line' || l[2] === 'repeat')
  const vezes = doLevantamento.map((l) => doLevantamento.filter((m) => m[1] === l[1]).length)
  check(
    'desenho: nenhuma linha do levantamento se voa em mais de dois voos',
    Math.max(...vezes) === 2,
    `até ${Math.max(...vezes)} vezes`,
  )
  const zip = voosDoRotulo(await headerExport(page).innerText()) > 1
  const rotas = await readRoutes(
    await exportKmz(page, join(OUT, zip ? 'desenho-voos.zip' : 'desenho.kmz')),
  )
  check(
    'desenho: um KMZ por voo, todos conformes e sem acções',
    rotas.length === voos.size && rotas.every((r) => !/<wpml:actionGroup>/.test(r.wpml)),
    `${rotas.length} KMZ para ${voos.size} voos`,
  )
  // margem: o levantamento cresce para fora do contorno
  await openDrawer(page, 'voo')
  await label(page, /Margem à volta da área|Margin around the area/).check()
  await closeDrawer(page)
  await page.waitForTimeout(800)
  const comMargem = await linhasCsv('desenho-linhas-2.csv')
  check(
    'desenho: com a margem de 100 m há mais linhas e mais compridas',
    comMargem.filter((l) => l[2] === 'line').length > tipos('line') &&
      Math.max(...comMargem.map((l) => Number(l[9]))) >
        Math.max(...linhas.map((l) => Number(l[9]))) + 150,
    `${comMargem.filter((l) => l[2] === 'line').length} linhas`,
  )
  // voo de calibração: interruptor, ponto escolhido com um clique no mapa,
  // e o oito à cabeça do primeiro voo, mais alto do que o levantamento
  await openDrawer(page, 'voo')
  await label(page, /Margem à volta da área|Margin around the area/).uncheck()
  await closeDrawer(page)
  await label(page, /Voo de calibração|Calibration flight/).check()
  check(
    'calibração: ligada sem ponto, o cartão 3 pede para o marcar',
    (await page.getByTestId('mag-cal-point').isVisible()) &&
      /Marque o ponto|Mark the calibration point/.test(
        await page.getByTestId('mag-cal-point').innerText(),
      ),
  )
  // bem acima do levantamento, para a diferença se ler sobre o relevo
  await openDrawer(page, 'voo')
  await escreve('mag-cal-height', 500)
  await closeDrawer(page)
  await page.getByTestId('mag-cal-pick').click()
  await clickMap(page, (RECT_M.x0 + RECT_M.x1) / 2, (RECT_M.y0 + RECT_M.y1) / 2)
  await page.waitForTimeout(1200)
  await exportReady(page)
  const comCal = await linhasCsv('desenho-linhas-3.csv')
  const cal = comCal.filter((l) => l[2] === 'calibration')
  const rumos = cal.map((l) => Math.round(Number(l[8]) / 90) % 4)
  check(
    'calibração: oito lados à cabeça do primeiro voo, dois em cada rumo das linhas e do controlo',
    cal.length === 8 &&
      comCal.slice(0, 8).every((l) => l[2] === 'calibration' && l[3] === comCal[0][3]) &&
      [0, 1, 2, 3].every((r) => rumos.filter((x) => x === r).length === 2),
    `${cal.length} lados, rumos ${cal.map((l) => l[8]).join(' ')}`,
  )
  const calCodes = await codigos()
  check(
    'calibração: nota no preflight, sem bloqueios',
    calCodes.includes('mag-cal') && semBloqueio(await pillText(page)),
    calCodes.filter((c) => /^mag-cal/.test(c)).join(','),
  )
  const zipCal = voosDoRotulo(await headerExport(page).innerText()) > 1
  const rotasCal = await readRoutes(
    await exportKmz(page, join(OUT, zipCal ? 'desenho-cal-voos.zip' : 'desenho-cal.kmz')),
  )
  const alturas = (wpml) =>
    [...wpml.matchAll(/<wpml:executeHeight>([-\d.]+)</g)].map((m) => Number(m[1]))
  const h0 = alturas(rotasCal[0].wpml)
  const modos0 = turnModes(rotasCal[0].wpml)
  check(
    'calibração: o primeiro KMZ começa mais alto (o oito) e desce para o levantamento, sem paragens a meio',
    h0.length > 16 &&
      Math.min(...h0.slice(0, 16)) > Math.max(...h0.slice(-4)) + 200 &&
      modos0.slice(1, -1).every((m) => m === 'coordinateTurn') &&
      !/<wpml:actionGroup>/.test(rotasCal[0].wpml),
    `início ${h0
      .slice(0, 3)
      .map((h) => h.toFixed(0))
      .join(',')} m, fim ${h0
      .slice(-2)
      .map((h) => h.toFixed(0))
      .join(',')} m`,
  )
  // #229: o ficheiro avulso da figura, e o painel a dizer de onde se descola com ele
  await openDrawer(page, 'voo')
  const avulso = page.getByTestId('mag-cal-export')
  await avulso.scrollIntoViewIfNeeded()
  const dica = await page.locator('#mag-cal-export-hint').innerText()
  await page.screenshot({ path: join(OUT, 'desenho-cal-avulso.png') })
  const ficheiroCal = join(OUT, 'desenho-cal-avulso.kmz')
  await download(page, avulso, ficheiroCal)
  const [rotaCal] = await readRoutes(ficheiroCal)
  check(
    'calibração: o ficheiro avulso leva só a figura, e o painel diz para descolar no ponto',
    alturas(rotaCal.wpml).length >= 16 &&
      alturas(rotaCal.wpml).length < h0.length &&
      /descole lá|take off there/.test(dica),
    `${alturas(rotaCal.wpml).length} waypoints; ${dica}`,
  )
  await closeDrawer(page)
  // #147: duas linhas também ao contrário, no primeiro voo
  const doisSentidos = /Linhas nos dois sentidos|Lines in both directions/
  await openDrawer(page, 'voo')
  await label(page, doisSentidos).check()
  await closeDrawer(page)
  await page.waitForTimeout(800)
  const comInversas = await linhasCsv('desenho-linhas-4.csv')
  const inversas = comInversas.filter((l) => l[2] === 'reciprocal')
  check(
    'linhas nos dois sentidos: duas no primeiro voo, com a linha que repetem no sentido contrário',
    inversas.length === 2 &&
      inversas.every((r) => {
        const igual = comInversas.find((l) => l[2] === 'line' && l[1] === r[1])
        return (
          r[3] === comInversas[0][3] &&
          igual &&
          Math.abs(Math.abs(Number(igual[8]) - Number(r[8])) - 180) < 1
        )
      }) &&
      semBloqueio(await pillText(page)),
    inversas.map((l) => `linha ${l[1]} a ${l[8]}°`).join(', '),
  )
  await openDrawer(page, 'voo')
  await label(page, doisSentidos).uncheck()
  await closeDrawer(page)
  // #145: Esc cancela a escolha do ponto; Ctrl+Z tira o ponto e não a área
  const guardado = async () => {
    await page.waitForTimeout(1500)
    return JSON.parse(
      await page.evaluate(() => localStorage.getItem('dji-mission-planner:project:v1')),
    )
  }
  await abrirNoPainel(page, 'voo')
  await page.getByTestId('mag-cal-pick').click()
  const aEscolher = /Clique no mapa|Click on the map/
  const antesEsc = aEscolher.test(await page.getByTestId('mag-cal-pick').innerText())
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  check(
    'calibração: Esc cancela a escolha do ponto',
    antesEsc && !aEscolher.test(await page.getByTestId('mag-cal-pick').innerText()),
  )
  await closeDrawer(page)
  await page.locator('.leaflet-container').first().focus()
  await page.keyboard.press('Control+z')
  const p1 = await guardado()
  check(
    'calibração: Ctrl+Z tira o ponto e deixa a área',
    p1.params.magCalPlaced === false && p1.ring?.length >= 4,
    `ponto ${p1.params.magCalPlaced}, área de ${p1.ring?.length} vértices`,
  )
  // #145: cada modo fica como estava
  await modo(page, /^(Área|Area)$/)
  const naArea = await guardado()
  await modo(page, /^(Geofísica|Geophysics)$/)
  const deVolta = await guardado()
  check(
    'modos: a Área tem a sua divisão e o seu seguimento de terreno, e a Geofísica volta como estava',
    naArea.split.mode === 'none' &&
      naArea.terrainFollow.enabled === false &&
      deVolta.split.mode === 'lines' &&
      deVolta.terrainFollow.enabled === true &&
      deVolta.drone.payloadId === 'R3',
    `Área: ${naArea.split.mode}; Geofísica: ${deVolta.split.mode}`,
  )
  // camadas de geologia do LNEG, no controlo de camadas do mapa
  const camadas = await page
    .locator('.leaflet-control-layers-overlays label')
    .evaluateAll((ls) => ls.map((l) => l.textContent.trim()))
  check(
    'mapa: cartas geológicas e anomalia magnética do LNEG no controlo de camadas',
    ['1:50 000', '1:200 000', '1:500 000', '1:1 000 000'].every((e) =>
      camadas.some((c) => c.includes(e) && c.includes('LNEG')),
    ) && camadas.some((c) => /magnética|Magnetic/.test(c)),
    camadas.join(' | '),
  )
  check('desenho do magnetómetro: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
