import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, executavel, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { panelExport, panelExportButton } from '../apoio/exportar.mjs'
import { plano } from '../apoio/ficheiros.mjs'
import { clickMap } from '../apoio/mapa.mjs'
import { bodyText, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, modo } from '../apoio/painel.mjs'
import { analyseRoute, readRoutes } from '../kmz.mjs'

scenario('orbita-marcada', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await modo(page, /^Órbita$|^Orbit$/)
  await page.getByRole('button', { name: /^(Marcar POI|Mark POI)/ }).click()
  await clickMap(page, 1450, 1050)
  await page.waitForTimeout(800)
  await abrirNoPainel(page, 'orbita-5')
  const single = await readRoutes(
    await panelExport(page, panelExportButton(page, 'orbita-5'), join(OUT, 'orbita.kmz')),
  )
  const r = analyseRoute(single[0].wpml, plano)
  executavel(r)
  check(
    'órbita: anel de waypoints em voo curvo contínuo',
    r.n >= 8 && /ContinuityCurvature|coordinateTurn/.test(single[0].wpml),
    `${r.n} waypoints`,
  )
  // a missão única leva todos os níveis; entre anéis nunca há um segmento
  // de comprimento horizontal nulo (era onde a aeronave parava)
  check(
    'órbita: um só KMZ com todos os níveis e sem segmentos verticais',
    r.n > 8 && r.minStepM > 1,
    `passo mínimo ${r.minStepM.toFixed(2)} m`,
  )
  const perLevel = await readRoutes(
    await panelExport(page, /um KMZ por nível|one KMZ per level/, join(OUT, 'orbita-niveis.zip')),
  )
  check(
    'órbita: um KMZ por nível',
    perLevel.length >= 1 && perLevel.every((x) => analyseRoute(x.wpml, plano).n >= 8),
    `${perLevel.length} níveis`,
  )
  // captura em vídeo: espiral contínua a gravar do primeiro ao último ponto
  await abrirNoPainel(page, 'orbita-2')
  await page.getByRole('radio', { name: /Vídeo|Video/ }).click()
  await page.waitForTimeout(500)
  await abrirNoPainel(page, 'orbita-5')
  const [dlVideo] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    panelExportButton(page, 'orbita-5').click(),
  ])
  await dlVideo.saveAs(join(OUT, 'orbita-video.kmz'))
  const video = await readRoutes(join(OUT, 'orbita-video.kmz'))
  const rv = analyseRoute(video[0].wpml, plano)
  executavel(rv)
  const cnt = (re) => (video[0].wpml.match(re) || []).length
  const hs = [...video[0].wpml.matchAll(/<wpml:executeHeight>([-\d.]+)</g)].map((m) => Number(m[1]))
  check(
    'órbita vídeo: um startRecord, um stopRecord, nenhum takePhoto, alturas sempre a subir',
    cnt(/<wpml:actionActuatorFunc>startRecord</g) === 1 &&
      cnt(/<wpml:actionActuatorFunc>stopRecord</g) === 1 &&
      cnt(/<wpml:actionActuatorFunc>takePhoto</g) === 0 &&
      hs.length === rv.n &&
      hs.every((h, i) => i === 0 || h > hs[i - 1]),
    `${rv.n} pontos, ${hs[0]} → ${hs[hs.length - 1]} m`,
  )
  check(
    'órbita vídeo: nome do ficheiro com a variante',
    /_orbit-video_n\d+\.kmz$/.test(dlVideo.suggestedFilename()),
    dlVideo.suggestedFilename(),
  )
  check(
    'órbita vídeo: a exportação por nível fica desactivada',
    await page.getByRole('button', { name: /um KMZ por nível|one KMZ per level/ }).isDisabled(),
  )
  await abrirNoPainel(page, 'orbita-2')
  await page.getByRole('radio', { name: /Fotografia|Photo/ }).click()
  await modo(page, /^Área$|^Area$/)
  await page.waitForTimeout(500)
  const txt = await bodyText(page)
  check(
    'resumo do projecto conta a área e a órbita em qualquer separador',
    /2 planos|2 plans/.test(txt),
  )
  check('órbita: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// Órbita: a aeronave e o sensor escolhem-se no próprio painel (antes só no
// cartão 1 da área, e sem câmara não havia fotos nem maneira de a escolher),
// e as várias inclinações com paragem: em cada ponto gimbal e foto por
// inclinação, a de cima 5° abaixo do limite do gimbal (P1: 30° → 25°).
scenario('orbita-aeronave-e-inclinacoes', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await modo(page, /^Órbita$|^Orbit$/)
  // a primeira secção do painel, que se abre para escolher
  await abrirNoPainel(page, 'orbita-aeronave')
  const picker = page.getByTestId('aircraft-picker')
  check('órbita: aeronave e sensor no topo do painel', await picker.isVisible())
  await picker.getByTestId('aircraft-picker-aircraft').selectOption('M300RTK')
  await picker.getByTestId('aircraft-picker-payload').selectOption('P1')
  await abrirNoPainel(page, 'orbita-1')
  await page.getByRole('button', { name: /^(Marcar POI|Mark POI)/ }).click()
  await clickMap(page, 1450, 1050)
  await abrirNoPainel(page, 'orbita-2')
  await page.getByTestId('orbit-capture-multi').click()
  await page.waitForTimeout(800)
  const angulos = await page
    .getByTestId('orbit-shots')
    .locator('input[type=number]')
    .evaluateAll((els) => els.map((e) => Number(e.value)))
  check(
    'órbita: por omissão −45°, 0° e o limite do P1 menos 5° (25°)',
    JSON.stringify(angulos) === JSON.stringify([-45, 0, 25]),
    angulos.join(', '),
  )
  await abrirNoPainel(page, 'orbita-5')
  const [rota] = await readRoutes(
    await panelExport(
      page,
      panelExportButton(page, 'orbita-5'),
      join(OUT, 'orbita-inclinacoes.kmz'),
    ),
  )
  const r = analyseRoute(rota.wpml, plano)
  executavel(r)
  const fotos = (rota.wpml.match(/<wpml:actionActuatorFunc>takePhoto</g) ?? []).length
  check(
    'órbita: três fotos por ponto, com paragem em cada um',
    fotos === 3 * r.n && /toPointAndStopWithDiscontinuityCurvature/.test(rota.wpml),
    `${fotos} fotos em ${r.n} pontos`,
  )
  const pitches = [...rota.wpml.matchAll(/<wpml:gimbalPitchRotateAngle>([-\d.]+)</g)].map((m) =>
    Number(m[1]),
  )
  check(
    'órbita: o gimbal sobe aos 25° e não passa deles',
    pitches.includes(25) && Math.max(...pitches) === 25,
    `de ${Math.min(...pitches)} a ${Math.max(...pitches)}°`,
  )
  // a escolha é a do projecto: o cartão 1 da área mostra-a
  await modo(page, /^Área$|^Area$/)
  const sel = page
    .locator('select')
    .filter({ has: page.locator('option[value="M300RTK"]') })
    .first()
  check(
    'órbita: a aeronave escolhida na órbita é a do projecto (cartão 1 da área)',
    (await sel.inputValue()) === 'M300RTK',
  )
  check('órbita com inclinações: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
