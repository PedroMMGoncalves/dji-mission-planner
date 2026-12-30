import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, closeDrawer, label, modo, openDrawer, TF } from '../apoio/painel.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'

/* ---- o cartão 3 com câmara e com LiDAR ---------------------------------- */
// À vista: os campos do sensor, uma frase com o que deles sai, a direcção com a barra e os
// quatro botões, e o terreno. O resto na gaveta, e o botão dela diz o que lá está mudado.
const texto = async (l) => (await l.innerText()).replace(/\s+/g, ' ').trim()
const realces = (l) =>
  l.locator('[id$="-summary"] .text-sky-300').evaluateAll((els) => els.map((e) => e.textContent))
/** Os rótulos dos campos à vista no cartão, pela ordem em que aparecem. */
const campos = (voo) =>
  voo
    .locator('label:visible > span:first-child')
    .evaluateAll((els) => els.map((e) => e.textContent.trim()))
/** O cartão a 1280 e a 400 px, e os controlos que saem dele a 360 px. */
async function capturas(page, nome) {
  const voo = page.getByTestId('card-voo')
  for (const [width, height] of [
    [1280, 1200],
    [400, 1200],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(500)
    await voo.scrollIntoViewIfNeeded()
    await voo.screenshot({ path: join(OUT, `cartao-voo-${nome}-${width}.png`) })
  }
  await page.setViewportSize({ width: 360, height: 1200 })
  await page.waitForTimeout(400)
  const fora = await voo.evaluate((c) => {
    const r = c.getBoundingClientRect()
    return [...c.querySelectorAll('button, input, label')]
      .filter((e) => e.offsetParent !== null)
      .filter((e) => {
        const b = e.getBoundingClientRect()
        return b.left < r.left - 0.5 || b.right > r.right + 0.5
      })
      .map((e) => e.textContent || e.getAttribute('aria-label'))
  })
  check(`cartão 3, ${nome}: a 360 px nenhum controlo sai do cartão`, !fora.length, fora.join(' | '))
  await page.setViewportSize({ width: 1500, height: 950 })
  await page.waitForTimeout(300)
}

scenario('cartao-camara-lidar', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect },
    {
      drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
      params: { altitude: 80, frontOverlap: 80, sideOverlap: 70, angle: 90, speed: 10 },
      terrainFollow: { enabled: true, tolerance: 5 },
    },
  )
  await abrirNoPainel(page, 'voo')
  const voo = page.getByTestId('card-voo')
  const mais = page.getByTestId('card-more-voo')
  const frase = voo.getByTestId('flight-result')
  const resumo = async () => texto(voo.locator(':scope > h3 [id$="-summary"]'))
  const direccao = async () =>
    (await voo.getByTestId('line-angle').isVisible()) &&
    (await voo.locator('input[type=range]').isVisible()) &&
    (await voo.getByTestId('line-direction').getByRole('group').getByRole('button').count()) === 4

  /* ---- câmara ---- */
  const daCamara = await campos(voo)
  check(
    'cartão 3, câmara: altura, GSD, sobreposições, velocidade, terreno, e a direcção à vista',
    daCamara.join('|') ===
      'Altura AGL|GSD|Sobreposição frontal|Sobreposição lateral|Velocidade|Prolongamento por linha|Seguir o terreno' &&
      (await direccao()),
    daCamara.join('|'),
  )
  check(
    'cartão 3, câmara: a frase, o cabeçalho e o botão da gaveta, sem nada realçado',
    /^[\d.]+ m entre linhas e uma foto a cada [\d.]+ m\.$/.test(await texto(frase)) &&
      /· 80\/70 % · segue o terreno$/.test(await resumo()) &&
      (await texto(mais)) === 'Passagens, câmara e disparo uma passagem · câmara a −90°' &&
      (await realces(mais)).length === 0,
    `${await texto(frase)} | ${await resumo()} | ${await texto(mais)}`,
  )
  await capturas(page, 'camara')

  // o espaçamento e o intervalo escritos à mão tomam o lugar das sobreposições
  await openDrawer(page, 'voo')
  const gaveta = page.getByTestId('drawer-voo')
  await page.screenshot({ path: join(OUT, 'cartao-voo-gaveta-camara.png') })
  await label(gaveta, /Espaçamento manual/).check()
  await gaveta.getByTestId('interval-manual').check()
  await label(gaveta, /crosshatch/i).check()
  await closeDrawer(page)
  const manual = await campos(voo)
  await voo.getByTestId('manual-spacing').fill('30')
  await voo.getByTestId('manual-spacing').press('Tab')
  await page.waitForTimeout(600)
  check(
    'cartão 3, manual: os campos mudam, e a frase diz as sobreposições que dão',
    manual.slice(2, 4).join('|') === 'Intervalo de disparo|Espaçamento' &&
      /^30 m entre linhas \(\d+ % de sobreposição lateral\) e uma foto a cada [\d.]+ m \(\d+ % de sobreposição frontal\)\.$/.test(
        await texto(frase),
      ) &&
      /· 30 m entre linhas · segue/.test(await resumo()) &&
      !/80\/70/.test(await resumo()),
    `${manual.join('|')} | ${await texto(frase)} | ${await resumo()}`,
  )
  check(
    'cartão 3: o botão da gaveta realça o que se mudou, e só isso',
    (await realces(mais)).join('|') === 'dupla grelha|30 m entre linhas|intervalo manual',
    (await realces(mais)).join('|'),
  )
  const dito = (await mais.locator('[id$="-summary"]').textContent()).replace(/\s+/g, ' ')
  check(
    'cartão 3: o que se mudou diz-se também em texto, para o leitor de ecrã',
    dito.split('(alterado)').length === 4 && /dupla grelha \(alterado\)/.test(dito),
    dito,
  )
  // com o teclado, o foco passa ao campo que volta
  const focado = () =>
    page.evaluate(() => {
      const el = /** @type {any} */ (document.activeElement)
      return el.labels?.[0]?.textContent ?? el.tagName
    })
  await voo.getByTestId('back-to-side').press('Enter')
  await page.waitForTimeout(300)
  const lateral = await focado()
  await voo.getByTestId('back-to-front').press('Enter')
  await page.waitForTimeout(300)
  const frontal = await focado()
  check(
    'cartão 3: «Voltar à sobreposição» com o teclado deixa o foco no campo que volta',
    /^Sobreposição lateral/.test(lateral) && /^Sobreposição frontal/.test(frontal),
    `${lateral} | ${frontal}`,
  )
  await page.waitForTimeout(500)
  const { params } = await savedProject(page)
  check(
    'cartão 3: «Voltar à sobreposição» repõe os campos de antes',
    params.spacingMode === 'auto' &&
      params.intervalMode === 'auto' &&
      (await campos(voo)).join('|') === daCamara.join('|'),
  )
  await openDrawer(page, 'voo')
  await label(gaveta, /crosshatch/i).uncheck()
  await closeDrawer(page)
  // sem seguir o terreno, a altura real sobre a área
  await label(page, TF).uncheck()
  await page.waitForTimeout(900)
  const agl = await texto(voo.getByTestId('agl-over-area'))
  check(
    'cartão 3, sem seguir o terreno: a altura é acima da descolagem, e diz-se a que se voa',
    (await campos(voo))[0] === 'Altura acima da descolagem' &&
      /^À altura pedida, /.test(await texto(frase)) &&
      /^Sobre a área, voa a \d+(–\d+)? m acima do solo\.$/.test(agl),
    `${await texto(frase)} | ${agl}`,
  )
  await label(page, TF).check()

  /* ---- LiDAR ---- */
  const cartao1 = page.getByTestId('card-missao')
  const sensor = async (aeronave, payload) => {
    await abrirNoPainel(page, 'missao')
    await cartao1
      .locator('select')
      .filter({ has: page.locator('option[value="M400"]') })
      .first()
      .selectOption(aeronave)
    await cartao1.getByTestId('area-payload').selectOption(payload)
    await abrirNoPainel(page, 'voo')
    await page.waitForTimeout(1200)
  }
  for (const [nome, aeronave, payload, botao] of [
    ['l3', 'M400', 'L3', 'Passagens e linhas'],
    ['mapper', 'M300RTK', 'MAPPER_PLUS', 'Passagens, linhas e rumo'],
  ]) {
    await sensor(aeronave, payload)
    const lista = await campos(voo)
    check(
      `cartão 3, ${payload}: altura, sobreposição lateral, velocidade e densidade, sem fotografias`,
      lista.join('|') ===
        'Altura AGL|Sobreposição lateral|Velocidade|Densidade pretendida|Prolongamento por linha|Seguir o terreno' &&
        (await direccao()),
      lista.join('|'),
    )
    const pretendida = voo.getByTestId('lidar-density-wanted')
    check(
      `cartão 3, ${payload}: a densidade lê-se na frase, e o campo da pretendida vem vazio`,
      /^[\d.]+ m entre linhas\. Densidade média de \d+ pts\/m²(, mínima de \d+(–\d+)?)?\.( Fotografias da L3 com \d+ % de sobreposição frontal\.)?$/.test(
        await texto(frase),
      ) &&
        // só a L3 fotografa
        /Fotografias da L3/.test(await texto(frase)) === (payload === 'L3') &&
        (await pretendida.inputValue()) === '' &&
        (await pretendida.getAttribute('placeholder')) === null &&
        / % lateral · /.test(await resumo()),
      `${await texto(frase)} | ${await resumo()}`,
    )
    check(
      `cartão 3, ${payload}: o botão da gaveta diz o que ela tem`,
      (await texto(mais)).startsWith(`${botao} `),
      await texto(mais),
    )
    await capturas(page, nome)
    await openDrawer(page, 'voo')
    check(
      `gaveta, ${payload}: o rumo só no Mapper+, e nada de disparo nem de sobreposição frontal`,
      (await gaveta.getByTestId('heading-mode').count()) === (payload === 'L3' ? 0 : 1) &&
        (await gaveta.getByTestId('interval-manual').count()) === 0 &&
        (await gaveta.getByTestId('capture-fixed').isVisible()) &&
        !/Sobreposição frontal/.test(await gaveta.innerText()),
    )
    await closeDrawer(page)
  }

  /* ---- magnetómetro ---- */
  await modo(page, /^(Geofísica|Geophysics)$/)
  await abrirNoPainel(page, 'voo')
  check('cartão 3, magnetómetro: a direcção é o mesmo controlo, à vista', await direccao())
  await capturas(page, 'magnetometro')
  check('cartão 3: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()

  /* ---- LiDAR sem área ---- */
  const b = await openMission({})
  const p2 = b.page
  const c1 = p2.getByTestId('card-missao')
  await abrirNoPainel(p2, 'missao')
  await c1
    .locator('select')
    .filter({ has: p2.locator('option[value="M400"]') })
    .first()
    .selectOption('M400')
  await c1.getByTestId('area-payload').selectOption('L3')
  await abrirNoPainel(p2, 'voo')
  const v2 = p2.getByTestId('card-voo')
  check(
    'cartão 3, LiDAR sem área: a densidade pretendida espera por ela, e di-lo',
    (await v2.getByTestId('lidar-density-wanted').isDisabled()) &&
      (await texto(v2.getByTestId('lidar-density-no-area'))) === 'Desenhe a área para calcular.',
  )
  check('cartão 3, sem área: sem erros de página', b.errors.length === 0, b.errors.join(' | '))
  await p2.close()
  return { page }
})
