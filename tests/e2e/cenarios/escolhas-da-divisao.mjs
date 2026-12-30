import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { abrirNoPainel, escolherDivisao } from '../apoio/painel.mjs'
import { BASE_A, comProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// As escolhas com a sua divisão (#192): as bases atribuídas à mão e as células
// desligadas gravam-se com os blocos em que foram feitas. Com a divisão em
// «Voo único» não se perdem, e um projecto reaberto noutra divisão repõe-nas.
scenario('escolhas-com-a-divisao', async () => {
  const outra = { id: 'imp-b', label: 'B', point: toLL(2300, 1500), radiusM: null }
  const { page, errors } = await comProjecto(
    { area: fx.rect },
    {
      split: { mode: 'tiles', tileSize: 500, tileOrientationAuto: true, mosaic: 3 },
      bases: [BASE_A, outra],
      blockBase: { 1: 'imp-b', 2: 'imp-b' },
      disabledTiles: [6, 7],
    },
  )
  const linhas = () =>
    page
      .getByTestId('block-row')
      .evaluateAll((els) => els.map((e) => `${e.dataset.blockId}:${e.dataset.flight}`).join(' '))
  const divisao = async (nome) => {
    await abrirNoPainel(page, 'divisao')
    await escolherDivisao(page, nome)
    await page.waitForTimeout(1500)
  }
  await abrirNoPainel(page, 'divisao')
  await page.getByTestId('block-row').first().waitFor({ state: 'attached', timeout: 20000 })
  await page.waitForTimeout(1200)
  const antes = await linhas()
  const escolhas = async () => {
    const p = await savedProject(page)
    return JSON.stringify([p.blockBase, p.blockBaseLayout, p.disabledTiles, p.disabledTilesLayout])
  }
  const gravado = await escolhas()
  const ids = JSON.parse(gravado).map((v) => v?.cells?.map((c) => c.id).join() ?? null)
  check(
    'escolhas: gravam-se com os blocos a que pertencem',
    /\b1:B-/.test(antes) && !/\b[78]:/.test(antes) && ids[1] === '1,2' && ids[3] === '6,7',
    `${ids[1]} | ${ids[3]} | ${antes}`,
  )
  const desligadas = page.getByTestId('split-cells-off')
  check(
    'escolhas: as células desligadas dizem-se no cartão, fora das caixas fechadas',
    (await desligadas.isVisible()) &&
      /2 células desligadas não são voadas/.test(await desligadas.innerText()) &&
      (await desligadas.getByRole('button', { name: 'Reactivar todas' }).isVisible()),
  )
  await divisao('Voo único')
  check('escolhas: em «Voo único» ficam no ficheiro', (await escolhas()) === gravado)
  // com a câmara, como com o magnetómetro: o que estava desligado volta a voar-se, e diz-se
  const voltam = page.getByTestId('split-cells-flown')
  check(
    'escolhas: em «Voo único» o cartão diz que as células desligadas voltam a ser voadas',
    (await voltam.isVisible()) && /voltam a ser voados/.test(await voltam.innerText()),
  )
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('preflight-pill').waitFor({ state: 'attached', timeout: 20000 })
  await divisao('Linhas')
  check('escolhas: noutra divisão, o ficheiro é o mesmo', (await escolhas()) === gravado)
  await divisao('Quadrícula')
  check(
    'escolhas: reaberto e de volta à quadrícula, os mesmos voos nas mesmas bases',
    (await linhas()) === antes,
    await linhas(),
  )
  // blocos de 1000 m, com duas células de 500 m desligadas: o cartão diz a
  // área que mudou, e o aviso dispensa-se (#193)
  await page.getByRole('button', { name: '1000 m', exact: true }).click()
  await page.waitForTimeout(1500)
  const aviso = page.getByTestId('cells-carry-gap')
  const texto = await aviso.innerText()
  check(
    'escolhas: o cartão da divisão diz o que das células desligadas não passou',
    /não passaram inteiras para a nova divisão: .*\d+\.\d ha/.test(texto),
    texto,
  )
  await page.screenshot({ path: join(OUT, 'celulas-desligadas-aviso.png') })
  await aviso.getByRole('button', { name: 'Dispensar o aviso' }).click()
  check('escolhas: o aviso dispensa-se', (await aviso.count()) === 0)
  check('escolhas: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// Um projecto gravado antes de as escolhas guardarem a sua divisão (#201): não
// há como saber a que blocos se referem, e saem, com uma nota (#222).
scenario('escolhas-sem-divisao-gravada', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect },
    { split: { mode: 'battery', mosaic: 3 }, bases: [BASE_A], disabledTiles: [0] },
    { semDivisao: true },
  )
  const aviso = page.getByTestId('project-division-note')
  await aviso.waitFor({ timeout: 20000 })
  check(
    'escolhas sem divisão: o cartão da missão diz que saíram e pede para as refazer',
    /Escolha outra vez os blocos e as bases, e guarde o projecto/.test(await aviso.innerText()),
  )
  await page.screenshot({ path: join(OUT, 'escolhas-sem-divisao.png') })
  await aviso.getByRole('button', { name: 'Entendido' }).click()
  check('escolhas sem divisão: o aviso dispensa-se', (await aviso.count()) === 0)
  await page.waitForTimeout(1500)
  check(
    'escolhas sem divisão: nenhum bloco fica desligado',
    (await savedProject(page)).disabledTiles.length === 0,
  )
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('preflight-pill').waitFor({ state: 'attached', timeout: 20000 })
  await page.waitForTimeout(800)
  check('escolhas sem divisão: gravado de novo, já não avisa', (await aviso.count()) === 0)
  check('escolhas sem divisão: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
