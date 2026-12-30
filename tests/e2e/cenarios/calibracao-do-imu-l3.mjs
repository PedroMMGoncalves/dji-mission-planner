import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportReady } from '../apoio/pagina.mjs'
import { comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

const caixa = (w, h) => [toLL(0, 0), toLL(w, 0), toLL(w, h), toLL(0, h)]
const projecto = (imuCalibration, { h = 450, usefulMin = 14 } = {}) => ({
  ring: caixa(700, h),
  areaOrigin: 'draw',
  drone: { aircraftId: 'M400', payloadId: 'L3' },
  params: { altitude: 50, speed: 4, sideOverlap: 50, angle: 90 },
  payloadTuning: { L3: { imuCalibration } },
  battery: { usefulMin },
  split: { mode: 'lines' },
  bases: [{ id: 'a', label: 'A', point: toLL(350, -60), radiusM: null }],
  terrainFollow: { enabled: true, tolerance: 5 },
})
const POSTOS = '.imu-label span'

/** Os nomes à vista que tapam outro nome, um rótulo de voo ou um ponto do IMU. */
const tapados = (page) =>
  page.evaluate((q) => {
    const caixas = (s) => [...document.querySelectorAll(s)].map((e) => e.getBoundingClientRect())
    const junto = (a, b) =>
      a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
    const nomes = caixas(q)
    const fixos = [...caixas('.block-label span'), ...caixas('path.imu-point')]
    return nomes.filter(
      (n, i) => nomes.some((m, j) => i !== j && junto(n, m)) || fixos.some((f) => junto(n, f)),
    ).length
  }, POSTOS)

/** O centro de um ponto do IMU no ecrã. */
const centro = async (page, i) => {
  const b = await page.locator('path.imu-point').nth(i).boundingBox()
  return [b.x + b.width / 2, b.y + b.height / 2]
}

// Com a L3, cada voo diz onde calibra o IMU, no mapa e em 3D; desligada a calibração, nada se vê.
scenario('calibracao-do-imu-l3', async () => {
  const { page, errors } = await comProjecto({ area: fx.rect, dem: false }, projecto(true))
  await exportReady(page)
  const pontos = page.locator('path.imu-point')
  await pontos.first().waitFor({ state: 'attached', timeout: 10000 })
  await page.waitForTimeout(800)
  const voos = await page.locator('.block-label span').count()
  check(
    'IMU da L3: um ponto no início e outro no fim de cada voo, com o seu raio',
    voos > 5 &&
      (await page.locator('path.imu-point.start').count()) === voos &&
      (await page.locator('path.imu-point.end').count()) === voos &&
      (await page.locator('path.imu-reach').count()) === 2 * voos,
    `${voos} voos`,
  )
  const nomes = await page.locator(POSTOS).allInnerTexts()
  check(
    'IMU da L3: os nomes à vista não se tapam, nem tapam os voos e os pontos',
    nomes.length > 0 &&
      nomes.every((x) => /^IMU · A-\d+ · (início|fim)$/.test(x)) &&
      (await tapados(page)) === 0,
    `${nomes.length} à vista`,
  )
  await page.screenshot({ path: join(OUT, 'imu-l3-mapa.png') })
  await page.mouse.move(...(await centro(page, 1)))
  const dica = page.locator('.leaflet-tooltip')
  await dica.waitFor({ timeout: 5000 })
  check(
    'IMU da L3: ao passar num ponto, o nome aparece',
    /^IMU · A-\d+ · (início|fim)$/.test(await dica.innerText()),
    await dica.innerText(),
  )
  await page.screenshot({ path: join(OUT, 'imu-l3-ao-passar.png') })
  await page.mouse.move(760, 850)

  const legenda = page.getByTestId('map-legend')
  await legenda.getByTestId('map-legend-toggle').click()
  const linha = legenda.getByTestId('map-legend-imu')
  await page.screenshot({ path: join(OUT, 'imu-l3-legenda.png') })
  await linha.uncheck()
  const escondida = (await pontos.count()) === 0
  await linha.check()
  check(
    'IMU da L3: a legenda esconde-os e volta a mostrá-los',
    escondida && (await pontos.count()) === 2 * voos,
  )
  await legenda.getByTestId('map-legend-toggle').click()

  await page.getByRole('button', { name: /Vista 3D|3D View/ }).click()
  const l3d = page.getByTestId('map3d-legend')
  await l3d.waitFor({ timeout: 20000 })
  const linha3d = l3d.getByTestId('map3d-legend-imu')
  await linha3d.waitFor({ timeout: 10000 })
  await page.waitForTimeout(2500)
  const cena = () => page.locator('canvas').last().screenshot()
  const com = await cena()
  await page.screenshot({ path: join(OUT, 'imu-l3-3d.png') })
  await linha3d.click()
  await page.waitForTimeout(500)
  check('IMU da L3: a vista 3D tem-nos, e esconde-os', !com.equals(await cena()))
  check('IMU da L3: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()

  const sem = await comProjecto({ area: fx.rect, dem: false }, projecto(false))
  await exportReady(sem.page)
  await sem.page.waitForTimeout(500)
  check(
    'IMU da L3: com a calibração desligada, o mapa não mostra nada',
    (await sem.page.locator('.imu-label, path.imu-point').count()) === 0,
  )
  await sem.page.close()
})

// Trinta voos, e um telemóvel: todos os pontos, e só os nomes que cabem.
scenario('calibracao-do-imu-l3-cheia', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    projecto(true, { h: 1250, usefulMin: 8 }),
  )
  const pontos = page.locator('path.imu-point')
  await pontos.first().waitFor({ state: 'attached', timeout: 10000 })
  await page.waitForTimeout(800)
  const voos = await page.locator('.block-label span').count()
  const nomes = page.locator(POSTOS)
  await page.screenshot({ path: join(OUT, 'imu-l3-30-voos.png') })
  check(
    'IMU da L3 com 30 voos: os pontos todos, e nenhum nome por cima de outro',
    voos >= 28 && (await pontos.count()) === 2 * voos && (await tapados(page)) === 0,
    `${voos} voos, ${await nomes.count()} nomes à vista`,
  )
  const longe = await nomes.count()
  await page.locator('.leaflet-control-zoom-in').click()
  await page.waitForTimeout(1200)
  check(
    'IMU da L3 com 30 voos: mais perto, os nomes voltam a arrumar-se sem se taparem',
    (await nomes.count()) > 0 && (await tapados(page)) === 0,
    `${longe} → ${await nomes.count()}`,
  )
  await page.locator('.leaflet-control-zoom-out').click()
  await page.setViewportSize({ width: 360, height: 780 })
  await page.waitForTimeout(600)
  await page.getByRole('button', { name: 'Recolher o painel' }).click()
  await page.waitForTimeout(1000)
  await page.screenshot({ path: join(OUT, 'imu-l3-360px.png') })
  check(
    'IMU da L3 a 360 px: a página não transborda e nada se tapa',
    (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0 &&
      (await tapados(page)) === 0,
  )
  // tocar num ponto que esteja à vista diz o nome dele
  const n = await pontos.count()
  let dito = null
  for (let i = 0; i < n && !dito; i++) {
    const [x, y] = await centro(page, i)
    const livre = await page.evaluate(
      ([u, v]) => Boolean(document.elementFromPoint(u, v)?.classList?.contains('imu-hit')),
      [x, y],
    )
    if (!livre) continue
    await page.mouse.click(x, y)
    dito = await page.locator('.leaflet-tooltip').innerText({ timeout: 3000 })
  }
  await page.screenshot({ path: join(OUT, 'imu-l3-360px-toque.png') })
  check(
    'IMU da L3 a 360 px: tocar num ponto diz o voo, e não escolhe o lado da área',
    /^IMU · A-\d+ · /.test(dito ?? '') && (await page.locator('path.area-side').count()) === 0,
    dito,
  )
  check('IMU da L3 com 30 voos: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})
