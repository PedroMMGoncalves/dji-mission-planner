import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { clickMap, RECT_M } from '../apoio/mapa.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import {
  abrirGrupo,
  abrirNoPainel,
  modo,
  openDrawer,
  pillText,
  semBloqueio,
} from '../apoio/painel.mjs'

/* ---- Geofísica sem abrir a gaveta (#161) -------------------------------- */
// O objectivo, a calibração e o ponto dela estão à vista no cartão 3, e a fonte mais
// pequena com a proposta e o seu botão num grupo dele: planeia-se uma missão magnética normal
// sem abrir a gaveta. A proposta nunca se aplica sozinha, e cada opção está
// num só sítio.
scenario('geofisica-sem-gaveta', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await modo(page, /^(Geofísica|Geophysics)$/)
  await abrirNoPainel(page, 'voo')
  const voo = page.getByTestId('card-voo')
  const altura = voo
    .locator('label', { hasText: /Altura AGL|Height AGL|AGL/ })
    .locator('input[type=number]')
    .first()
  const espacamento = voo.getByTestId('mag-spacing')
  const par = async () => [await altura.inputValue(), await espacamento.inputValue()].join('/')
  const antes = await par()
  await voo.getByTestId('mag-objective').selectOption('modelling')
  check(
    'Geofísica: a fonte e a proposta estão num grupo que vem fechado',
    !(await voo.getByTestId('mag-min-source').isVisible()) &&
      !(await voo.getByTestId('mag-proposal').isVisible()),
  )
  await abrirGrupo(page, 'voo-calcular')
  await voo.getByTestId('mag-min-source').fill('80')
  await voo.getByTestId('mag-min-source').press('Tab')
  await page.waitForTimeout(400)
  const proposta = await voo.getByTestId('mag-proposal').innerText()
  check(
    'Geofísica: mudar o objectivo e a fonte muda a proposta, e não a altura nem o espaçamento',
    /80 m.*40 m/s.test(proposta) && (await par()) === antes,
    `${proposta.slice(0, 60)} | em uso ${antes}`,
  )
  // o objectivo vem antes da altura, no princípio do cartão
  const y = async (l) => (await l.boundingBox()).y
  check(
    'Geofísica: o cartão 3 começa pelo objectivo',
    (await y(voo.getByTestId('mag-objective'))) < (await y(altura)),
  )
  await voo.getByTestId('mag-apply-design').click()
  await page.waitForTimeout(400)
  check(
    'Geofísica: o botão aplica a altura e o espaçamento propostos',
    (await par()) === '80/40' && (await voo.getByTestId('mag-apply-design').isDisabled()),
    await par(),
  )
  const ponto = voo.getByTestId('mag-cal-point')
  const semPonto = await ponto.innerText()
  await voo.getByTestId('mag-cal-pick').click()
  await clickMap(page, (RECT_M.x0 + RECT_M.x1) / 2, (RECT_M.y0 + RECT_M.y1) / 2)
  await page.waitForTimeout(800)
  check(
    'Geofísica: o ponto da calibração escolhe-se no cartão, com o estado antes e depois',
    /Marque o ponto|Mark the calibration point/.test(semPonto) &&
      /-?\d+\.\d{5}/.test(await ponto.innerText()),
    `${semPonto} -> ${await ponto.innerText()}`,
  )
  await exportReady(page)
  check(
    'Geofísica: a missão fica pronta a exportar sem se abrir a gaveta',
    semBloqueio(await pillText(page)) &&
      (await page.locator('[data-testid^="drawer-"]:visible').count()) === 0,
    await pillText(page),
  )
  await openDrawer(page, 'voo')
  const duplicados = []
  for (const id of ['mag-objective', 'mag-min-source', 'mag-apply-design', 'mag-cal-pick'])
    if ((await page.getByTestId(id).count()) !== 1) duplicados.push(id)
  const gaveta = page.getByTestId('drawer-voo')
  check(
    'Geofísica: cada opção num só sítio, com os ajustes e as medidas da calibração na gaveta',
    duplicados.length === 0 &&
      (await gaveta.getByTestId('mag-control-every').isVisible()) &&
      (await gaveta.getByTestId('mag-cut').isVisible()) &&
      (await gaveta.getByTestId('mag-cal-height').isVisible()) &&
      (await gaveta.getByTestId('mag-line-change').isVisible()),
    duplicados.join(','),
  )
  check('Geofísica sem gaveta: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
