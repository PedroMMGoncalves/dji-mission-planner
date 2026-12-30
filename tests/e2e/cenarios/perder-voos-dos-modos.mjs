import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { dragMarker } from '../apoio/mapa.mjs'
import { abrirNoPainel, modo, undo } from '../apoio/painel.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Um voo do corredor e um da órbita marcados feitos na checklist: trocar de sensor, ou mudar o
// que só é de um deles, pergunta antes, com os voos desse modo; «Cancelar» deixa tudo como
// estava, e o que a eles não mexe não pergunta.
scenario('perder-voos-dos-modos', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    {
      missionMode: 'corridor',
      drone: { aircraftId: 'M400', payloadId: 'P1' },
      corridorConfig: { centreline: [toLL(700, 700), toLL(1500, 900), toLL(2300, 700)] },
      orbitConfig: { poi: toLL(900, 900) },
    },
  )
  const janela = page.getByTestId('flown-marks-dialog')
  const cancelar = async () => {
    await janela.getByRole('button', { name: /^Cancelar$/ }).click()
    await janela.waitFor({ state: 'detached', timeout: 5000 })
    await page.waitForTimeout(900)
  }
  const perguntou = () =>
    janela.waitFor({ timeout: 5000 }).then(
      () => true,
      () => false,
    )
  /** Na checklist, com o separador do modo aberto: a hora em todos os voos do plano. */
  const marcar = async (nome) => {
    await modo(page, nome)
    await page.waitForTimeout(800)
    await page
      .getByRole('button', { name: /Checklist de campo/ })
      .first()
      .click()
    await page.getByRole('button', { name: /Importar blocos do plano/ }).click()
    const horas = page.getByLabel(/^Hora fim do voo/)
    await horas.last().waitFor({ timeout: 5000 })
    await horas.last().fill('10:42')
    await horas.last().blur()
    await page.waitForTimeout(600)
    await page.getByRole('button', { name: /Voltar ao planeador/ }).click()
    await page.waitForTimeout(800)
  }
  await marcar(/^Corredor$/)
  await marcar(/^Órbita$/)

  /* ---- o sensor é dos dois ---- */
  await modo(page, /^Corredor$/)
  await abrirNoPainel(page, 'corredor-aeronave')
  const sensor = page
    .locator('select')
    .filter({ has: page.locator('option[value="L3"]') })
    .first()
  await sensor.selectOption('L3')
  check('sensor no corredor: pergunta antes', await perguntou())
  const texto = (await janela.innerText()).replace(/\s+/g, ' ')
  await page.screenshot({ path: join(OUT, 'perder-voos-dos-modos.png') })
  check(
    'sensor: diz os voos de cada modo',
    /põe 2 dos 2 voos feitos por voar/.test(texto) &&
      /Ficam por voar: voo \S+ \(Corredor\); voo \S+ \(Órbita\)\./.test(texto),
    texto,
  )
  await cancelar()
  check(
    'sensor: «Cancelar» fica com a P1, também no campo',
    (await savedProject(page)).drone.payloadId === 'P1' && (await sensor.inputValue()) === 'P1',
  )

  /* ---- o que é só da órbita ---- */
  await modo(page, /^Órbita$/)
  await page.waitForTimeout(800)
  const poi = page.locator('.anchor-handle').first()
  const antes = await poi.boundingBox()
  await dragMarker(page, poi, 90, 0)
  check('POI arrastado: pergunta antes', await perguntou())
  check(
    'POI: conta só o voo da órbita',
    /Mudar o POI põe o voo feito por voar\..*\(Órbita\)\./.test(
      (await janela.innerText()).replace(/\s+/g, ' '),
    ),
  )
  await cancelar()
  const depois = await poi.boundingBox()
  check(
    'POI: «Cancelar» devolve o marcador ao sítio',
    Math.abs(depois.x - antes.x) < 2 && Math.abs(depois.y - antes.y) < 2,
    `${antes.x} → ${depois.x}`,
  )

  /* ---- continuar, e o Ctrl+Z ---- */
  await modo(page, /^Corredor$/)
  await abrirNoPainel(page, 'corredor-aeronave')
  await sensor.selectOption('L3')
  await perguntou()
  await page.getByTestId('flown-marks-confirm').click()
  await page.waitForTimeout(900)
  check('sensor: «Continuar» põe a L3', (await savedProject(page)).drone.payloadId === 'L3')
  await undo(page)
  check('sensor: o Ctrl+Z devolve a P1', (await savedProject(page)).drone.payloadId === 'P1')
  await sensor.selectOption('L3')
  check('sensor: com as marcas de volta, volta a perguntar', await perguntou())
  await cancelar()

  /* ---- a altura da área não mexe na órbita, e o corredor usa-a ---- */
  await modo(page, /^Área$/)
  await abrirNoPainel(page, 'voo')
  const altura = page
    .getByTestId('card-voo')
    .locator('label', { hasText: /Altura acima da descolagem|Altura AGL/ })
    .locator('input')
    .first()
  await altura.fill('70')
  await altura.press('Enter')
  check('altura da área: pergunta pelo corredor', await perguntou())
  const area = (await janela.innerText()).replace(/\s+/g, ' ')
  check('altura da área: não conta a órbita', /Corredor/.test(area) && !/Órbita/.test(area), area)
  await cancelar()
  check('sem erros na consola', errors.length === 0, errors.join(' | '))
  await page.close()
})
