import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { clickMapCentro } from '../apoio/mapa.mjs'
import { abrirNoPainel, naBarra, openDrawer, revelar } from '../apoio/painel.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Um ângulo escrito para lá do fim do campo dá a volta ao círculo: 270 é −90, e não 180.
// O campo fica com o valor que se aplicou.
scenario('angulos-dao-a-volta', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    { ring: [toLL(0, 0), toLL(700, 0), toLL(350, 500)], areaOrigin: 'draw' },
  )
  const gravado = async () => {
    await page.waitForTimeout(900)
    return savedProject(page)
  }
  const escrever = async (campo, texto) => {
    await campo.fill(texto)
    await campo.press('Enter')
    const p = await gravado()
    return { fica: await campo.inputValue(), p }
  }
  /** Quanto o primeiro vértice rodou à volta do centro, no sentido dos ponteiros. */
  const rodou = (a, b) => {
    const centro = [0, 1].map((k) => a.reduce((s, q) => s + q[k], 0) / a.length)
    const kx = Math.cos((centro[1] * Math.PI) / 180)
    const rumo = (q) => (Math.atan2((q[0] - centro[0]) * kx, q[1] - centro[1]) * 180) / Math.PI
    return (((rumo(b[0]) - rumo(a[0])) % 360) + 360) % 360
  }

  await abrirNoPainel(page, 'area')
  const rodar = page.getByTestId('area-turn').locator('input')
  const maus = []
  for (const [texto, fica, graus] of [
    ['270', '-90', 270],
    ['360', '0', 0],
    ['-450', '-90', 270],
    ['181', '-179', 181],
  ]) {
    const antes = (await gravado()).ring
    const r = await escrever(rodar, texto)
    const deu = rodou(antes, r.p.ring)
    if (r.fica !== fica || Math.abs(deu - graus) > 0.3)
      maus.push(`${texto}: campo ${r.fica}, rodou ${deu.toFixed(1)}°`)
  }
  check(
    'ângulos: «Rodar» dá a volta, e o campo fica com o que rodou',
    !maus.length,
    maus.join(' | '),
  )

  // o rectângulo pelo centro, e as faixas
  await naBarra(page)
    .getByRole('button', { name: /^Quadrado/ })
    .click()
  await clickMapCentro(page, -100, 100)
  await page.keyboard.press('Escape')
  const orientacao = page.getByTestId('card-area').getByLabel(/^Orientação/)
  const azimute = page.locator('input[type="number"][aria-label^="Direcção das linhas"]')
  await openDrawer(page, 'voo')
  const fixo = page.getByTestId('drawer-voo').getByRole('radio', { name: 'Fixo' })
  await (
    (await fixo.count())
      ? fixo
      : page.getByTestId('drawer-voo').getByRole('button', { name: 'Fixo', exact: true })
  ).click()
  const rumo = page.getByTestId('heading-deg')
  const campos = []
  for (const [nome, campo, le, casos] of [
    [
      'rumo',
      rumo,
      (p) => p.params.headingDeg,
      [
        ['370', 10],
        ['-20', 340],
      ],
    ],
    [
      'faixas',
      azimute,
      (p) => p.params.angle,
      [
        ['400', 40],
        ['-20', 340],
        ['360', 0],
      ],
    ],
    [
      'orientação',
      orientacao,
      (p) => p.anchor.orientation,
      [
        ['400', 40],
        ['-20', 340],
      ],
    ],
  ]) {
    if (nome !== 'rumo') {
      if (await page.getByTestId('drawer-voo').isVisible()) await page.keyboard.press('Escape')
      await revelar(page, campo)
    }
    for (const [texto, certo] of casos) {
      const r = await escrever(campo, texto)
      if (Number(r.fica) !== certo || le(r.p) !== certo)
        campos.push(`${nome} ${texto}: campo ${r.fica}, gravado ${le(r.p)}`)
    }
  }
  check(
    'ângulos: a orientação do rectângulo, as faixas e o rumo fixo também',
    campos.length === 0,
    campos.join(' | '),
  )
  check('ângulos: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
