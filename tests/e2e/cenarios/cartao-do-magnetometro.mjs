import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import {
  abrirGrupo,
  abrirNoPainel,
  closeDrawer,
  label,
  modo,
  openDrawer,
  TF,
} from '../apoio/painel.mjs'

/* ---- o cartão 3 com o magnetómetro: só o essencial à vista --------------- */
// À vista ficam o objectivo, os números, a avaliação, a direcção das linhas (com a barra e os
// quatro botões), o seguimento de terreno e a calibração. O resto está em dois grupos fechados e na gaveta, que dizem no título o que se
// mudou, e que os botões do preflight abrem.
scenario('cartao-do-magnetometro', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await modo(page, /^(Geofísica|Geophysics)$/)
  await abrirNoPainel(page, 'voo')
  const voo = page.getByTestId('card-voo')
  const mais = page.getByTestId('card-more-voo')
  const escreve = async (loc, v) => {
    await loc.fill(String(v))
    await loc.press('Tab')
    await page.waitForTimeout(500)
  }
  const grupo = (id) => page.getByTestId(`box-${id}`).locator('h4 > button')
  const texto = async (l) => (await l.innerText()).replace(/\s+/g, ' ').trim()

  const campos = await voo.locator('input:visible, select:visible').count()
  check(
    'cartão do magnetómetro: à vista, o objectivo, quatro números, a barra e dois interruptores',
    campos === 8,
    `${campos} controlos`,
  )
  check(
    'cartão do magnetómetro: grupos fechados e sem resumo, porque nada se mudou',
    (await grupo('voo-calcular').getAttribute('aria-expanded')) === 'false' &&
      (await grupo('voo-orientacao').getAttribute('aria-expanded')) === 'false' &&
      (await texto(grupo('voo-calcular'))) === 'Calcular altura e espaçamento' &&
      (await texto(grupo('voo-orientacao'))) === 'Alinhar com estruturas ou um lado' &&
      (await texto(mais)) === 'Linhas de controlo, margem e tempos',
    `${await texto(grupo('voo-calcular'))} | ${await texto(mais)}`,
  )

  /* ---- a avaliação ---- */
  const frase = voo.getByTestId('mag-fit')
  const boa = await texto(frase)
  await escreve(voo.getByTestId('mag-spacing'), 250)
  const larga = await texto(frase)
  const cor = await frase.getAttribute('class')
  await escreve(voo.getByTestId('mag-spacing'), 50)
  check(
    'cartão do magnetómetro: a frase diz os usos e, com linhas largas de mais, a causa a amarelo',
    boa === 'Espaçamento adequado para mapa, derivadas e modelação.' &&
      larga === 'Espaçamento excessivo: a 100 m de altura, o máximo recomendado é 200 m.' &&
      /amber/.test(cor),
    `${boa} | ${larga}`,
  )

  /* ---- a direcção: o número à vista e a barra são o mesmo valor ---- */
  const numero = voo.getByTestId('line-angle')
  const barra = voo.locator('input[type=range]')
  await escreve(numero, 40)
  const daBarra = await barra.inputValue()
  await barra.focus()
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(900)
  check(
    'cartão do magnetómetro: o número da direcção e a barra são o mesmo valor',
    daBarra === '40' && (await numero.inputValue()) === '41',
    `barra ${daBarra}, número ${await numero.inputValue()}`,
  )
  await voo.getByRole('button', { name: 'Menos linhas', exact: true }).click()
  await page.waitForTimeout(800)
  check(
    'cartão do magnetómetro: «Menos linhas» escolhe a direcção, e «Óptima» não aparece',
    (await numero.inputValue()) !== '41' &&
      (await voo.getByRole('button', { name: 'Óptima', includeHidden: true }).count()) === 0,
    await numero.inputValue(),
  )
  // linhas oblíquas às estruturas, para o aviso do preflight
  await abrirGrupo(page, 'voo-orientacao')
  await label(page, /Direcção das estruturas conhecida/).check()
  await escreve(voo.getByTestId('mag-strike'), 30)
  await escreve(numero, 30)
  await grupo('voo-orientacao').click()

  /* ---- os resumos dizem só o que se mudou ---- */
  await openDrawer(page, 'voo')
  await label(page, /Margem à volta da área/).check()
  const gaveta = page.getByTestId('drawer-voo')
  const semLimite = await gaveta.getByTestId('mag-tolerance-used').count()
  await closeDrawer(page)
  await abrirGrupo(page, 'voo-calcular')
  await escreve(voo.getByTestId('mag-min-source'), 60)
  await grupo('voo-calcular').click()
  check(
    'cartão do magnetómetro: os grupos fechados dizem os valores alterados',
    (await texto(mais)) === 'Linhas de controlo, margem e tempos margem 100 m' &&
      (await texto(grupo('voo-calcular'))) === 'Calcular altura e espaçamento fonte 60 m' &&
      (await texto(grupo('voo-orientacao'))) ===
        'Alinhar com estruturas ou um lado estruturas a 30°',
    `${await texto(mais)} | ${await texto(grupo('voo-orientacao'))}`,
  )

  /* ---- os botões do preflight abrem o grupo certo ---- */
  await exportReady(page)
  const lista = page.getByTestId('preflight-list')
  const abrePeloPreflight = async (code) => {
    if ((await lista.count()) === 0) await page.getByTestId('preflight-pill').click()
    await lista.locator(`[data-code="${code}"]`).getByTestId('preflight-action').first().click()
    await page.waitForTimeout(500)
  }
  for (const [code, id, campo] of [
    ['mag-source-lost', 'voo-calcular', 'mag-min-source'],
    ['mag-lines-oblique', 'voo-orientacao', 'mag-perpendicular'],
  ]) {
    await abrePeloPreflight(code)
    const foco = await page.evaluate(
      () => document.activeElement?.closest('[data-testid^="box-"]')?.dataset.testid,
    )
    check(
      `cartão do magnetómetro: o botão de ${code} abre o grupo, com o foco nele`,
      (await voo.getByTestId(campo).isVisible()) &&
        foco === `box-${id}` &&
        (await page.evaluate(
          () => document.querySelector('header').getBoundingClientRect().top,
        )) === 0,
      foco,
    )
  }
  // um grupo da gaveta que se fechou volta a abrir-se
  const desenho = gaveta.getByRole('button', { name: 'Desenho do levantamento' })
  await openDrawer(page, 'voo')
  await label(page, /Margem à volta da área/).uncheck()
  await desenho.click()
  const fechado = await desenho.getAttribute('aria-expanded')
  await closeDrawer(page)
  await page.getByTestId('preflight-pill').click()
  await page.getByTestId('preflight-notes').click()
  await abrePeloPreflight('mag-edge')
  check(
    'cartão do magnetómetro: o botão da margem abre a gaveta e o grupo que estava fechado',
    fechado === 'false' && (await desenho.getAttribute('aria-expanded')) === 'true',
  )

  /* ---- a tolerância que a aplicação limita ---- */
  await closeDrawer(page)
  const altura = voo.locator('label', { hasText: /^Altura AGL/ }).locator('input')
  await escreve(altura, 40)
  await openDrawer(page, 'voo')
  check(
    'cartão do magnetómetro: limitada, a tolerância em uso lê-se na gaveta',
    semLimite === 0 &&
      /^Em uso: 2 m/.test(await texto(gaveta.getByTestId('mag-tolerance-used'))) &&
      (await gaveta.getByTestId('mag-tolerance').inputValue()) === '5',
    await texto(gaveta.getByTestId('mag-tolerance-used')),
  )
  await closeDrawer(page)

  /* ---- o que bloqueia fica à vista ---- */
  await label(page, TF).uncheck()
  await page.waitForTimeout(500)
  check(
    'cartão do magnetómetro: sem seguir o terreno, o cartão di-lo sem se abrir nada',
    await voo.getByTestId('mag-needs-tf').isVisible(),
  )
  check('cartão do magnetómetro: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
