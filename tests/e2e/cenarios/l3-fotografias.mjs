import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { abrirNoPainel, inv, openDrawer, revelar } from '../apoio/painel.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

const RING = [
  [1000, 1000],
  [1500, 1000],
  [1500, 1250],
  [1000, 1250],
].map(([x, y]) => toLL(x, y))
const base = {
  ring: RING,
  split: { mode: 'none' },
  battery: { batteryId: 'TB100', usefulMin: 35 },
}
const sobreposicoes = async (page) => {
  const { params } = await savedProject(page)
  return `${params.frontOverlap}/${params.sideOverlap}`
}
const foto = async (page, nome) => {
  mkdirSync(OUT, { recursive: true })
  await page.screenshot({ path: join(OUT, `${nome}.png`) })
}

/* ---- as fotografias da L3 nos parâmetros dela, e as sobreposições de cada sensor ---- */
scenario('l3-fotografias', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect },
    {
      ...base,
      drone: { aircraftId: 'M400', payloadId: 'P1' },
      params: { altitude: 80, angle: 90, speed: 10, frontOverlap: 85, sideOverlap: 75 },
    },
  )
  await page.setViewportSize({ width: 1280, height: 900 })
  await abrirNoPainel(page, 'missao')
  const cartao = page.getByTestId('card-missao')
  const sensor = cartao.getByTestId('area-payload')
  await sensor.selectOption('L3')
  const campo = cartao.getByTestId('l3-photo-overlap')
  const frase = cartao.getByTestId('l3-photo-result')
  check(
    'da P1 para a L3: 70 % nas fotografias e 50 % entre linhas',
    (await campo.inputValue()) === '70' && (await sobreposicoes(page)) === '70/50',
    await sobreposicoes(page),
  )
  check(
    'L3 a 80 m e 10 m/s: o intervalo e a sobreposição que saem, sem aviso',
    /uma fotografia a cada 2\.0 s \(20\.0 m\)/.test(await frase.innerText()) &&
      (await cartao.getByTestId('l3-photo-short').count()) === 0,
    await frase.innerText(),
  )
  await campo.scrollIntoViewIfNeeded()
  await foto(page, 'l3-fotografias-70')

  await campo.fill('80')
  await campo.press('Enter')
  const aviso = cartao.getByTestId('l3-photo-short')
  const velocidade = async () => (await savedProject(page)).params.speed
  check(
    'L3: escolher 80 % põe a velocidade a 6.7 m/s, sem aviso',
    (await velocidade()) === 6.7 &&
      /A 6\.7 m\/s, uma fotografia/.test(await frase.innerText()) &&
      (await aviso.count()) === 0,
    `${await velocidade()} | ${await frase.innerText()}`,
  )
  await foto(page, 'l3-fotografias-velocidade')
  /** A velocidade escrita à mão, no cartão 3. */
  const escreveVelocidade = async (v) => {
    await abrirNoPainel(page, 'voo')
    const f = inv
      .field(/^Velocidade/)(page.getByTestId('card-voo'), page)
      .first()
    await f.fill(String(v))
    await f.press('Enter')
    await abrirNoPainel(page, 'missao')
  }
  await escreveVelocidade(10)
  check(
    'L3: escrever 10 m/s põe a sobreposição a 70 %',
    (await sobreposicoes(page)) === '70/50' &&
      (await campo.inputValue()) === '70' &&
      (await aviso.count()) === 0,
    await sobreposicoes(page),
  )
  await abrirNoPainel(page, 'voo')
  const resultado = page.getByTestId('flight-result')
  check(
    'L3: o cartão dos parâmetros de voo diz a sobreposição das fotografias',
    /Fotografias da L3 com 70 % de sobreposição frontal/.test(await resultado.innerText()),
    await resultado.innerText(),
  )
  await resultado.scrollIntoViewIfNeeded()
  await foto(page, 'l3-velocidade-cartao3')
  await abrirNoPainel(page, 'missao')

  /** As duas em desacordo: os 80 % da L3 com os 10 m/s escritos para a P1. */
  const desacordo = async () => {
    await campo.fill('80')
    await campo.press('Enter')
    await sensor.selectOption('P1')
    await escreveVelocidade(10)
    await sensor.selectOption('L3')
    await aviso.waitFor()
  }
  await desacordo()
  check(
    'L3 a 80 % e 10 m/s, em desacordo: diz o que sai e a velocidade que os dá',
    /com 70 % de sobreposição\. Para 80 %, voe no máximo a 6\.7 m\/s/.test(
      await frase.innerText(),
    ) && /para 6\.7 m\/s/.test(await aviso.innerText()),
    `${await frase.innerText()} | ${await aviso.innerText()}`,
  )
  await cartao.getByTestId('l3-photo-speed-60').click()
  check(
    'L3: carregar numa sobreposição escolhe-a, com a velocidade dela',
    (await campo.inputValue()) === '60' &&
      (await velocidade()) === 13.3 &&
      (await aviso.count()) === 0,
    String(await velocidade()),
  )
  await desacordo()
  await cartao.getByTestId('acq-scan-star').click()
  check(
    'L3: o varrimento em estrela escolhe-se na lista, com o uso de cada um, e fica no projecto',
    /Floresta/.test(await cartao.getByTestId('acq-scan-star').innerText()) &&
      JSON.stringify((await savedProject(page)).payloadTuning).includes('"scanMode":"star"'),
  )
  await cartao.getByTestId('acq-scan').scrollIntoViewIfNeeded()
  await foto(page, 'l3-varrimento')
  await cartao.getByTestId('l3-photo-slower').scrollIntoViewIfNeeded()
  await foto(page, 'l3-fotografias-80')

  // o preflight leva ao campo, com a secção fechada
  await abrirNoPainel(page, 'voo')
  await page.getByTestId('preflight-pill').click()
  const item = page.getByTestId('preflight-list').locator('[data-code="pointcloud-photo-overlap"]')
  await item.waitFor()
  const botao = item.getByTestId('preflight-action').first()
  check('preflight: o botão diz para onde vai', /Fotografias da L3/.test(await botao.innerText()))
  await foto(page, 'l3-fotografias-preflight')
  await botao.click()
  await campo.waitFor({ state: 'visible' })
  await page.waitForTimeout(400)
  check(
    'preflight: abre o cartão da missão, com o foco nas fotografias',
    await page
      .getByTestId('box-l3-fotos')
      .evaluate((b) => b.contains(document.activeElement) && document.activeElement !== b),
  )

  await cartao.getByTestId('l3-photo-slower').press('Enter')
  await aviso.waitFor({ state: 'detached' })
  check(
    'L3: com o teclado, o foco passa do botão que sai ao campo da sobreposição',
    await cartao.getByTestId('l3-photo-overlap').evaluate((el) => el === document.activeElement),
  )
  const lento = await savedProject(page)
  check(
    'L3: o botão baixa a velocidade para 6.7 m/s, e o aviso sai',
    lento.params.speed === 6.7 && lento.params.frontOverlap === 80,
    String(lento.params.speed),
  )

  await sensor.selectOption('P1')
  const naP1 = await sobreposicoes(page)
  await sensor.selectOption('L3')
  const naL3 = await sobreposicoes(page)
  check(
    'P1 e L3 outra vez: voltam as de cada uma',
    naP1 === '85/75' && naL3 === '80/50',
    `${naP1} e ${naL3}`,
  )
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('preflight-pill').waitFor({ state: 'attached' })
  await abrirNoPainel(page, 'missao')
  await sensor.selectOption('P1')
  check('depois de recarregar também', (await sobreposicoes(page)) === '85/75')
  await sensor.selectOption('L3')
  await campo.fill('90')
  await campo.press('Enter')
  for (const w of [400, 360]) {
    await page.setViewportSize({ width: w, height: 820 })
    if (!(await campo.isVisible())) await page.locator('#panel-toggle').click()
    await campo.scrollIntoViewIfNeeded()
    // o «?» sai 10 px do bloco, como em todo o painel; a coluna é que não pode rolar para o lado
    const caixa = await cartao.evaluate((c) => {
      const coluna = c.closest('[role="region"]')
      return [coluna.scrollWidth, coluna.clientWidth, c.getBoundingClientRect().right]
    })
    check(`a ${w} px as fotografias cabem`, caixa[0] <= caixa[1] && caixa[2] <= w, caixa.join())
    await foto(page, `l3-fotografias-${w}`)
  }
  check('L3 fotografias: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

/* ---- um projecto antigo com o sensor próprio como LiDAR ---------------- */
scenario('sensor-proprio-lidar-antigo', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect },
    {
      ...base,
      drone: { aircraftId: 'M400', payloadId: 'CUSTOM' },
      custom: { mode: 'lidar', fov: 60 },
      params: { altitude: 80, angle: 90, speed: 8, frontOverlap: 80, sideOverlap: 45 },
    },
  )
  check('projecto antigo: abre com as suas', (await sobreposicoes(page)) === '80/45')
  await page.setViewportSize({ width: 1280, height: 900 })
  await openDrawer(page, 'missao')
  const gaveta = page.getByTestId('drawer-missao')
  const fov = inv
    .field(/FOV do feixe/)(gaveta, page)
    .first()
  await revelar(page, fov)
  check('projecto antigo: o FOV do feixe continua editável', (await fov.inputValue()) === '60')
  await foto(page, 'sensor-proprio-lidar-antigo')
  await gaveta.getByRole('button', { name: 'Câmara', exact: true }).click()
  check('passado a câmara, tem as da câmara', (await sobreposicoes(page)) === '80/70')
  await gaveta.getByRole('button', { name: /LiDAR \(FOV\)/ }).click()
  check('e volta a LiDAR com as que tinha', (await sobreposicoes(page)) === '80/45')
  check('sensor próprio antigo: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
