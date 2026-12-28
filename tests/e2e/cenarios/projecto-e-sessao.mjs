import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import * as turf from '@turf/turf'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportKmz, headerKml, panelExport } from '../apoio/exportar.mjs'
import { centro, kmlRing } from '../apoio/ficheiros.mjs'
import { esperaPasso } from '../apoio/guia.mjs'
import { dragMarker } from '../apoio/mapa.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, configure } from '../apoio/painel.mjs'
import { abrirProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL, toM } from '../fixtures.mjs'
import { readRoutes } from '../kmz.mjs'

/* ---- pacote R-A: projecto e dados (docs/REVISAO-CODIGO-2026-10.md) ------- */
// Coordenadas dos waypoints de um waylines.wpml, [lon, lat].
const wpCoords = (wpml) =>
  [...wpml.matchAll(/<coordinates>\s*(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [
    Number(m[1]),
    Number(m[2]),
  ])
const esperaArea = async (page) => {
  await page
    .locator('input[accept=".kml,.geojson,.json,.zip,.kmz"]')
    .waitFor({ state: 'attached', timeout: 20000 })
  await page.waitForTimeout(800)
}
const mesmoAnel = (a, b, tolM = 0.5) =>
  a.length === b.length &&
  a.every((p, i) => {
    const q = toM(p[0], p[1])
    const r = toM(b[i][0], b[i][1])
    return Math.hypot(q[0] - r[0], q[1] - r[1]) < tolM
  })
const lados = (fechado) => {
  const ring =
    fechado.length > 1 &&
    fechado[0][0] === fechado[fechado.length - 1][0] &&
    fechado[0][1] === fechado[fechado.length - 1][1]
      ? fechado.slice(0, -1)
      : fechado
  return ring.map((p, i) => {
    const q = toM(p[0], p[1])
    const r = toM(ring[(i + 1) % ring.length][0], ring[(i + 1) % ring.length][1])
    return Math.hypot(q[0] - r[0], q[1] - r[1])
  })
}

// M3-C1: abrir um projecto por cima de uma sessão substituía só o anel «if
// (n.ring)»: com o rectângulo da âncora aberto, o KMZ saía com a geometria
// da sessão anterior e o nome do projecto novo.
scenario('projecto-por-cima-da-sessao', async () => {
  const { page, errors } = await openMission({ dem: false })
  // a sessão: a grelha 2×2 da âncora (quatro células, quatro voos)
  const grelha = join(OUT, 'sessao-grelha.json')
  writeFileSync(
    grelha,
    JSON.stringify({
      version: 2,
      missionName: 'sessao-grelha',
      anchor: {
        center: toLL(1000, 1000),
        length: 500,
        width: 300,
        orientation: 90,
        shape: 'rect',
        cols: 2,
        rows: 2,
      },
      ring: [toLL(500, 700), toLL(1500, 700), toLL(1500, 1300), toLL(500, 1300)],
      areaOrigin: 'anchor',
    }),
  )
  await abrirProjecto(page, grelha)
  await page.waitForTimeout(1000)
  await exportReady(page)
  const sessao = await readRoutes(await exportKmz(page, join(OUT, 'por-cima-sessao.zip')))
  check(
    'projecto por cima: a sessão voa a grelha da âncora em 4 voos',
    sessao.length === 4,
    `${sessao.length} voos`,
  )
  // um projecto desenhado 3,6 km a nordeste da origem dos fixtures, como
  // «Guardar projecto» o escreveria
  const anel = [toLL(3600, 3600), toLL(3900, 3600), toLL(3900, 3900), toLL(3600, 3900)]
  const file = join(OUT, 'p2-desenhada.json')
  writeFileSync(
    file,
    JSON.stringify({
      version: 2,
      missionName: 'p2-desenhada',
      ring: anel,
      areaOrigin: 'draw',
      params: { altitude: 80 },
    }),
  )
  await abrirProjecto(page, file)
  await page.waitForTimeout(1000)
  await exportReady(page)
  const nameInput = page.getByPlaceholder(/nome-da-missao|mission-name/)
  check(
    'projecto por cima: o nome é o do ficheiro',
    (await nameInput.inputValue()) === 'p2-desenhada',
  )
  const depois = await readRoutes(await exportKmz(page, join(OUT, 'por-cima-p2.kmz')))
  const poly = turf.buffer(turf.polygon([[...anel, anel[0]]]), 60, { units: 'meters' })
  const wps = depois.flatMap((r) => wpCoords(r.wpml))
  const dentro = wps.filter((q) => turf.booleanPointInPolygon(turf.point(q), poly)).length
  check(
    'projecto por cima: um só voo, com todos os waypoints na área do projecto aberto',
    depois.length === 1 && wps.length > 0 && dentro === wps.length,
    `${depois.length} voos, ${dentro}/${wps.length} dentro`,
  )
  check(
    'projecto por cima: a altitude é a do ficheiro (80 m), não a da sessão',
    /<wpml:executeHeight>80</.test(depois[0].wpml),
  )
  // fechado o aviso com «Desfazer», o Ctrl+Z não sai do projecto aberto: a área é a de p2
  await page.getByTestId('reset-notice').getByRole('button', { name: 'Fechar' }).click()
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(600)
  const kml = kmlRing(
    await panelExport(page, await headerKml(page), join(OUT, 'por-cima-undo.kml')),
  )
  check(
    'projecto por cima: Ctrl+Z não repõe a área da sessão anterior',
    turf.booleanPointInPolygon(turf.point(centro(kml)), poly),
  )
  check('projecto por cima: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// #264: o que é da sessão e do projecto que estava aberto (um passo do guia
// saltado, o aviso do modelo aplicado, o ficheiro de relevo) não passa para o que
// se abre; e o que se corrigiu nele diz-se no cartão 1.
scenario('projecto-por-cima-guia-e-modelo', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  const id = (x) => page.getByTestId(x)
  await esperaPasso(page, 'base')
  await id('first-steps-expand').click()
  await id('first-steps-base-skip').click()
  await id('first-steps-expand').click()
  await esperaPasso(page, 'export')
  await abrirNoPainel(page, 'missao')
  await id('template-save').click()
  await page.keyboard.press('Enter')
  await id('template-menu').click()
  await id('template-apply').first().click()
  await id('template-applied').waitFor({ timeout: 5000 })
  const anel = [toLL(3600, 3600), toLL(3900, 3600), toLL(3900, 3900), toLL(3600, 3900)]
  const file = join(OUT, 'por-cima-guia.json')
  writeFileSync(
    file,
    JSON.stringify({
      version: 2,
      missionName: 'outro',
      ring: anel,
      areaOrigin: 'draw',
      bases: [{ id: 'b1', label: 'A', point: ['x', 'y'] }],
      demFile: { label: 'outro.tif', surface: 'dsm' },
    }),
  )
  await abrirProjecto(page, file)
  await esperaPasso(page, 'base')
  check('projecto por cima: o guia volta a pedir a base que se saltou no outro projecto', true)
  check(
    'projecto por cima: o aviso do modelo aplicado no outro projecto sai',
    (await id('template-applied').count()) === 0,
  )
  const nota = await id('project-corrected-note').innerText()
  check(
    'projecto por cima: a base sem coordenadas diz-se',
    /Base n\.º 1 do ficheiro:.*retirado/.test(nota),
    nota,
  )
  await page.waitForTimeout(1200)
  const { demFile } = await savedProject(page)
  check(
    'projecto por cima: o ficheiro de relevo gravado é o do projecto que se abriu',
    demFile?.label === 'outro.tif' && demFile.surface === 'dsm',
    JSON.stringify(demFile),
  )
  check('projecto por cima: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// #264: refeita da âncora, a área perdia os buracos do ficheiro, e com eles as
// zonas a não sobrevoar.
scenario('ancora-com-zonas', async () => {
  const { page, errors } = await openMission({ dem: false })
  const file = join(OUT, 'ancora-com-zonas.json')
  const hole = [toLL(950, 950), toLL(1050, 950), toLL(1050, 1050), toLL(950, 1050)]
  writeFileSync(
    file,
    JSON.stringify({
      version: 2,
      missionName: 'ancora-com-zonas',
      anchor: { center: toLL(1000, 1000), length: 500, width: 300, orientation: 90 },
      ring: [toLL(750, 850), toLL(1250, 850), toLL(1250, 1150), toLL(750, 1150)],
      holes: [hole],
      split: { noFlyZones: [0], noFlyMarginM: 20 },
      areaOrigin: 'anchor',
      safety: { rthHeightM: 5 },
    }),
  )
  await abrirProjecto(page, file)
  await abrirNoPainel(page, 'missao')
  const nota = await page.getByTestId('project-corrected-note').innerText()
  check(
    'âncora com zonas: a nota diz que a área fica como desenhada, com as zonas',
    /fica como desenhada, com o seu contorno e as suas zonas de exclusão/.test(nota),
    nota,
  )
  check(
    'âncora com zonas: a altura de regresso corrigida tem o nome da interface',
    /Altura de regresso \(RTH\): 5 → 20/.test(nota),
    nota,
  )
  await page.waitForTimeout(1200)
  const { areaOrigin, holes, split } = await savedProject(page)
  check(
    'âncora com zonas: o projecto grava-se com o buraco e a marca de não sobrevoar',
    areaOrigin === 'draw' && holes.length === 1 && split.noFlyZones.join() === '0',
    JSON.stringify([areaOrigin, holes.length, split.noFlyZones]),
  )
  check('âncora com zonas: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// M3-C2: um vértice arrastado num rectângulo da âncora perdia-se ao
// recarregar (a âncora regenerava o anel) e ao mover a área.
scenario('ancora-editada-sobrevive', async () => {
  const { page, errors } = await openMission({ dem: false })
  // o rectângulo da âncora vem de um projecto, para o mapa o enquadrar (com
  // o mapa afastado os quatro vértices e a pega central caem no mesmo píxel)
  const ficheiroRect = join(OUT, 'ancora-rect.json')
  writeFileSync(
    ficheiroRect,
    JSON.stringify({
      version: 2,
      missionName: 'ancora-rect',
      anchor: {
        center: toLL(1000, 1000),
        length: 500,
        width: 300,
        orientation: 90,
        shape: 'rect',
        cols: 1,
        rows: 1,
      },
      ring: [toLL(750, 850), toLL(1250, 850), toLL(1250, 1150), toLL(750, 1150)],
      areaOrigin: 'anchor',
    }),
  )
  await abrirProjecto(page, ficheiroRect)
  await page.waitForTimeout(1000)
  const handles = page.locator('.vertex-handle')
  check('âncora editada: o rectângulo tem 4 vértices editáveis', (await handles.count()) === 4)
  await dragMarker(page, handles.first(), 60, 40)
  const editado = kmlRing(
    await panelExport(page, await headerKml(page), join(OUT, 'ancora-editado.kml')),
  )
  const rect = [...lados(editado)]
  check(
    'âncora editada: o anel deixou de ser um rectângulo (um vértice mexeu)',
    rect.length === 4 && Math.abs(rect[0] - rect[2]) > 20,
    rect.map((v) => v.toFixed(0)).join(' '),
  )
  await page.waitForTimeout(1200) // autosave
  await page.reload({ waitUntil: 'domcontentloaded' })
  await esperaArea(page)
  const recarregado = kmlRing(
    await panelExport(page, await headerKml(page), join(OUT, 'ancora-recarregado.kml')),
  )
  check(
    'âncora editada: o vértice arrastado sobrevive ao recarregar',
    mesmoAnel(editado, recarregado),
    `${editado.length} vs ${recarregado.length} vértices`,
  )
  // mover a área inteira mantém a forma editada
  await configure(page, { split: 'Quadrícula' })
  const pega = page.locator('.anchor-handle')
  check('âncora editada: há pega central', (await pega.count()) === 1)
  await dragMarker(page, pega, 100, 50)
  const movido = kmlRing(
    await panelExport(page, await headerKml(page), join(OUT, 'ancora-movido.kml')),
  )
  const l1 = lados(recarregado)
  const l2 = lados(movido)
  check(
    'âncora editada: mover a área mantém a forma editada',
    movido.length === recarregado.length && l1.every((v, i) => Math.abs(v - l2[i]) < 1),
    `${l1.map((v) => v.toFixed(0)).join(' ')} vs ${l2.map((v) => v.toFixed(0)).join(' ')}`,
  )
  check('âncora editada: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// M3-C3: «Usar todas as partes como células» não era gravado: ao recarregar
// ficava só a maior parte, e a parte pequena saía do plano sem aviso.
scenario('partes-como-celulas-sobrevivem', async () => {
  const { page, errors } = await openMission({ area: fx.multi, dem: false })
  await page.getByRole('button', { name: /Usar todas as partes|Use all parts/ }).click()
  await page.waitForTimeout(1500) // autosave
  await exportReady(page)
  const antes = await readRoutes(await exportKmz(page, join(OUT, 'partes-antes.zip')))
  await page.reload({ waitUntil: 'domcontentloaded' })
  await esperaArea(page)
  await exportReady(page)
  const depois = await readRoutes(await exportKmz(page, join(OUT, 'partes-depois.zip')))
  check(
    'partes como células: depois de recarregar continuam 3 voos',
    antes.length === 3 && depois.length === 3,
    `${antes.length} → ${depois.length}`,
  )
  // na secção «Área e relevo», onde estava
  await abrirNoPainel(page, 'area')
  check(
    'partes como células: o botão das partes não volta a aparecer',
    (await page.getByRole('button', { name: /Usar todas as partes|Use all parts/ }).count()) === 0,
  )
  check('partes como células: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
