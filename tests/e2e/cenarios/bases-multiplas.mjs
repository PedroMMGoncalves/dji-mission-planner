import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import Ajv2020 from 'ajv/dist/2020.js'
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
import { exportKmz } from '../apoio/exportar.mjs'
import { dragMarker } from '../apoio/mapa.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, abrirTabelas, configure, undo } from '../apoio/painel.mjs'
import { savedProject } from '../apoio/projecto.mjs'
import { ground, toM } from '../fixtures.mjs'
import { analyseRoute, readRoutes } from '../kmz.mjs'

/* ---- bases multiplas ------------------------------------------------------ */
// Operacao do LNEG: a area grande e dividida em quadrados por bateria e voada
// de varias bases. "Propor bases" cobre os blocos dentro do alcance visual;
// cada bloco sai com as alturas referidas a cota MINIMA da zona da sua base
// (relevo do fixture: rampa e colinas, logo bases a cotas diferentes);
// arrastar uma base refaz a zona; levada para longe, o preflight diz que os
// seus voos ficaram fora do alcance visual; tudo volta com o projecto.
scenario('bases-multiplas', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await abrirNoPainel(page, 'missao')
  await page
    .locator('select')
    .filter({ has: page.locator('option[value="M300RTK"]') })
    .first()
    .selectOption('M300RTK')
  await configure(page, { tf: true, split: 'Bateria' })
  const nBlocks = await page.getByTestId('block-row').count()
  check(
    'bases: a divisão por bateria dá vários blocos quadrados',
    nBlocks >= 6,
    `${nBlocks} blocos`,
  )
  check(
    'bases: sem bases os voos são numerados 1..n',
    (await page.getByTestId('block-row').first().getAttribute('data-flight')) === '1',
  )

  await proposeAndWait(page)
  await zonesReady(page)
  let rows = await baseRows(page)
  check(
    'bases: "Propor bases" dá pelo menos duas bases',
    rows.length >= 2,
    rows.map((r) => r.label).join(','),
  )
  const assigned = rows.flatMap((r) => r.blocks)
  check(
    'bases: cada bloco fica com uma base, e só uma',
    assigned.length === nBlocks && new Set(assigned).size === nBlocks,
    `${assigned.length} atribuídos de ${nBlocks}`,
  )
  check(
    'bases: zonas calculadas sobre o MDT (cota de referência por base)',
    rows.every((r) => Number.isFinite(r.ref)),
    rows.map((r) => `${r.label}:${r.ref}`).join(' '),
  )
  // numeração por base, pela ordem dos rótulos: A-1, A-2, B-3, ...
  const flights = await page
    .getByTestId('block-row')
    .evaluateAll((els) => els.map((e) => e.dataset.flight))
  const parsed = flights.map((f) => /^([A-Z]+)-(\d+)$/.exec(f))
  check(
    'bases: voos numerados base a base (A-1, A-2, B-3...)',
    parsed.every(Boolean) &&
      parsed.every((m, i) => Number(m[2]) === i + 1) &&
      parsed.every((m, i) => i === 0 || m[1] >= parsed[i - 1][1]),
    flights.join(' '),
  )

  // cada KMZ com as alturas referidas à zona da sua base; o ficheiro tem o
  // rótulo do voo (…_A-1.kmz), e o bloco vem da lista de blocos
  const routes = await readRoutes(await exportKmz(page, join(OUT, 'bases-blocos.zip')))
  const refOfBlock = new Map()
  for (const r of rows) for (const id of r.blocks) refOfBlock.set(id, r.ref)
  const blockOfFlight = await blockOfFlightMap(page)
  const est = routes.map((x) => {
    const id = blockOfFlight.get(flightOfFile(x.name))
    const a = analyseRoute(x.wpml, { toM, ground, aglNominalM: AGL_M })
    // h = AGL + terreno − ref (mais a subida do corredor lateral): o máximo
    // de AGL + terreno − h é a cota de referência do bloco
    const ref = Math.max(...a.points.map(([px, py, h]) => AGL_M + ground(px, py) - h))
    return { id, ref, want: refOfBlock.get(id) }
  })
  check('bases: um KMZ por bloco', routes.length === nBlocks, `${routes.length} rotas`)
  check(
    'bases: as alturas de cada KMZ referem-se à cota da zona da sua base (±2 m)',
    est.every((e) => Number.isFinite(e.want) && Math.abs(e.ref - e.want) <= 2),
    est.map((e) => `b${e.id}:${e.ref.toFixed(1)}/${e.want?.toFixed(1)}`).join(' '),
  )
  const refs = rows.map((r) => r.ref)
  const spread = Math.max(...refs) - Math.min(...refs)
  const lo = est.reduce((m, e) => (e.want < m.want ? e : m))
  const hi = est.reduce((m, e) => (e.want > m.want ? e : m))
  check(
    'bases: bases a cotas diferentes dão desvios de altura diferentes nos seus blocos',
    spread > 5 && Math.abs(hi.ref - lo.ref - (hi.want - lo.want)) <= 2,
    `zonas ${Math.min(...refs).toFixed(1)}..${Math.max(...refs).toFixed(1)} m; blocos ${lo.ref.toFixed(1)} e ${hi.ref.toFixed(1)} m`,
  )

  // arrastar uma base: a zona é refeita (outra cota) e o ponto gravado muda
  const pin = (label) =>
    page.locator('.base-marker-multi').filter({ has: page.locator(`[data-base-label="${label}"]`) })
  const before = rows.find((r) => r.label === 'A')
  const pt0 = (await savedProject(page))?.bases?.find((b) => b.label === 'A')?.point
  await dragMarker(page, pin('A'), 90, -60)
  await zonesReady(page)
  rows = await baseRows(page)
  const after = rows.find((r) => r.label === 'A')
  const pt1 = (await savedProject(page))?.bases?.find((b) => b.label === 'A')?.point
  check(
    'bases: arrastar a base move o ponto e refaz a zona',
    pt0 && pt1 && (pt0[0] !== pt1[0] || pt0[1] !== pt1[1]) && after.ref !== before.ref,
    `cota ${before.ref} -> ${after.ref}`,
  )
  // os voos da proposta não são uma escolha do operador: seguem a base que os vê de mais
  // perto, e nenhum fica sem ela
  const voos = rows.flatMap((r) => r.blocks)
  check(
    'bases: arrastada uma base, cada voo continua em uma e uma só base',
    voos.length === nBlocks && new Set(voos).size === nBlocks,
    rows.map((r) => `${r.label}:${r.blocks.join('.')}`).join(' '),
  )

  // levada para longe dos seus blocos: preflight bloco a bloco
  const map = await page.locator('.leaflet-container').boundingBox()
  const box = await pin('A').boundingBox()
  const far = [
    box.x < map.x + map.width / 2 ? map.x + map.width - 40 : map.x + 40,
    box.y < map.y + map.height / 2 ? map.y + map.height - 40 : map.y + 60,
  ]
  await dragMarker(page, pin('A'), far[0] - box.x - box.width / 2, far[1] - box.y - box.height / 2)
  await page.getByTestId('preflight-pill').click()
  await abrirTabelas(page)
  const lista = await page.getByTestId('preflight-list').innerText()
  // com um voo, a frase; com vários, a tabela «N voos excedem a
  // distância VLOS», uma linha por voo: voo, bloco, base e distância no pior caso
  check(
    'bases: levada a base para longe, o preflight diz que voos ficaram fora do alcance visual',
    /O voo [A-Z]-\d+ \(bloco \d+\) excede a distância VLOS: chega a \d+ m da base [A-Z]/.test(
      lista,
    ) ||
      (/\d+ voos excedem a distância VLOS/.test(lista) &&
        /([A-Z])-\d+\s+\d+\s+(\1\s+)?Base \1\s+\d+ m/.test(lista)),
    lista
      .split('\n')
      .filter((l) => /VLOS|Base A/.test(l))
      .slice(0, 3)
      .join(' | ')
      .slice(0, 300),
  )
  // o botão vale também para a tabela: um só, «Propor bases», que abre o cartão
  // das bases e arranca lá a proposta
  const doGrupo = page
    .getByTestId('preflight-list')
    .locator('[data-code="block-vlos"]')
    .getByTestId('preflight-action')
  const nBotoes = await doGrupo.count()
  const rotulo = (await doGrupo.first().innerText()).trim()
  await doGrupo.first().click()
  check(
    'bases: «Propor bases», no aviso do alcance visual, abre «Bases e segurança»',
    nBotoes === 1 &&
      rotulo === 'Propor bases' &&
      (await page.getByTestId('preflight-list').count()) === 0 &&
      (await page
        .getByTestId('card-bases')
        .locator(':scope > h3 > button')
        .getAttribute('aria-expanded')) === 'true',
    `${nBotoes} botões, ${rotulo}`,
  )
  // a proposta é a do cartão: o resultado lá, os voos fora do alcance a menos, e
  // desfaz-se com o Ctrl+Z
  await page.waitForFunction(
    () =>
      document.querySelector('[data-testid="propose-bases"]')?.dataset.state === 'idle' &&
      document.querySelector('[data-testid="bases-proposal"]'),
    null,
    { timeout: 30000 },
  )
  await zonesReady(page)
  await page.getByTestId('preflight-pill').click()
  const foraDepois = await page
    .getByTestId('preflight-list')
    .locator('[data-code="block-vlos"]')
    .evaluateAll((l) => l.reduce((n, e) => n + Number(e.dataset.group ?? 1), 0))
  await page.keyboard.press('Escape')
  const foraAntes = Number(/(\d+) voos excedem a distância VLOS/.exec(lista)?.[1] ?? 1)
  check(
    'bases: a proposta arranca com o botão do aviso e tira voos de fora do alcance',
    foraDepois < foraAntes,
    `${foraAntes} → ${foraDepois}`,
  )
  await undo(page)
  await zonesReady(page)

  // o projecto guarda as bases e as atribuições, e volta igual
  await page.waitForTimeout(800)
  const saved = await savedProject(page)
  const ajv = new Ajv2020({ allErrors: true })
  const valid = ajv.compile(
    JSON.parse(readFileSync('public/schema/project-v3.schema.json', 'utf8')),
  )
  check(
    'bases: o projecto gravado leva as bases e valida contra o esquema',
    Array.isArray(saved?.bases) &&
      saved.bases.length === rows.length &&
      // só as atribuições do operador se gravam, e aqui não as houve
      Object.keys(saved.blockBase ?? {}).length === 0 &&
      valid(saved) === true,
    (valid.errors ?? []).map((e) => `${e.instancePath} ${e.message}`).join('; '),
  )
  // (levada a base para longe, a divisão pode ter deixado mais folga: #228)
  rows = await baseRows(page)
  const labels = rows.map((r) => r.label).join(',')
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page
    .locator('input[accept=".kml,.geojson,.json,.zip,.kmz"]')
    .waitFor({ state: 'attached', timeout: 20000 })
  await page.waitForTimeout(1500)
  const again = await baseRows(page)
  check(
    'bases: recarregar repõe as bases, os rótulos e os voos de cada uma',
    again.map((r) => r.label).join(',') === labels &&
      again.every((r, i) => r.blocks.join(',') === rows[i].blocks.join(',')),
    again.map((r) => `${r.label}:${r.blocks.join('.')}`).join(' '),
  )
  const back = (await savedProject(page))?.bases?.find((b) => b.label === 'A')?.point
  check(
    'bases: a base movida volta onde o operador a deixou',
    back && saved.bases.find((b) => b.label === 'A').point.join() === back.join(),
  )
  check('bases: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
