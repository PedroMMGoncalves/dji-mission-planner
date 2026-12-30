import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { dragMarker } from '../apoio/mapa.mjs'
import { DOWNLOAD_GLOBAL, modo, openDrawer, undo } from '../apoio/painel.mjs'
import { abrirProjecto, comProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

const caixa = (l, a) => [toLL(0, 0), toLL(l, 0), toLL(l, a), toLL(0, a)]
const missao = (mais) => ({
  drone: { aircraftId: 'M400', payloadId: 'P1' },
  ring: caixa(1400, 900),
  areaOrigin: 'draw',
  bases: [{ id: 'a', label: 'A', point: toLL(700, 450), radiusM: null }],
  params: { altitude: 90, angle: 90 },
  ...mais,
})
const texto = async (el) => (await el.innerText()).replace(/\s+/g, ' ')

/** O que os cenários fazem com a página. */
function acoes(page) {
  const janela = page.getByTestId('flown-marks-dialog')
  const aviso = page.getByTestId('flown-lost')
  const espera = (el, ms = 6000) =>
    el.waitFor({ timeout: ms }).then(
      () => texto(el),
      () => '',
    )
  return {
    janela,
    aviso,
    pergunta: (ms) => espera(janela, ms),
    dito: (ms) => espera(aviso, ms),
    responder: async (nome) => {
      await janela.getByRole('button', { name: nome }).click()
      await janela.waitFor({ state: 'detached', timeout: 5000 })
      await page.waitForTimeout(1200)
    },
    /** A hora em todos os voos da área, na checklist. */
    marcar: async () => {
      await modo(page, /^Área$/)
      await page
        .getByRole('button', { name: /Checklist de campo/ })
        .first()
        .click()
      await page.getByRole('button', { name: /Importar blocos do plano/ }).click()
      const horas = page.getByLabel(/^Hora fim do voo/)
      await horas.last().waitFor({ timeout: 5000 })
      for (let i = 0; i < (await horas.count()); i += 1) {
        await horas.nth(i).fill('10:42')
        await horas.nth(i).blur()
      }
      await page.getByRole('button', { name: /Voltar ao planeador/ }).click()
      await page.waitForTimeout(1200)
    },
    /** Os voos feitos e os do plano, na operação do dia. */
    feitos: async () => {
      await page.getByTestId('day-open').click()
      const dia = page.getByTestId('day-panel')
      await dia.waitFor()
      const n = await dia.locator('[data-testid="day-row"][data-done="true"]').count()
      const total = await dia.getByTestId('day-row').count()
      await dia
        .getByRole('button', { name: /^Fechar/ })
        .first()
        .click()
      return `${n}/${total}`
    },
    importarRelevo: async () => {
      await page.locator('input[accept=".tif,.tiff"]').first().setInputFiles(fx.dem)
    },
  }
}

// Um voo feito não perde a marca sem se saber: o Ctrl+Z pergunta, e «Cancelar» repõe o passo.
scenario('voos-perdidos-ao-anular', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    missao({ split: { mode: 'tiles', tileSize: 400 } }),
  )
  const { marcar, feitos, pergunta, responder } = acoes(page)
  await page.waitForTimeout(1500)
  const antes = (await savedProject(page)).ring
  await dragMarker(page, page.locator('.leaflet-marker-draggable').first(), 80, 30)
  await page.waitForTimeout(800)
  // arrasta-se um vértice da área
  const movida = (await savedProject(page)).ring
  await marcar()
  const todos = await feitos()
  await undo(page)
  const q = await pergunta()
  check(
    'anular: pergunta, com o que se está a fazer',
    /^.*Anular a última alteração põe/.test(q),
    q,
  )
  await page.screenshot({ path: join(OUT, 'voos-perdidos-ao-anular.png') })
  await responder(/^Cancelar$/)
  const cancelado = (await savedProject(page)).ring
  check(
    'anular: «Cancelar» deixa a área e as marcas como estavam',
    String(movida) !== String(antes) &&
      String(cancelado) === String(movida) &&
      (await feitos()) === todos,
  )
  await undo(page)
  await pergunta()
  await responder(/^Continuar$/)
  check(
    'anular: «Continuar» anula mesmo',
    String((await savedProject(page)).ring) === String(antes),
  )
  check('anular: sem erros', errors.length === 0, errors.join(' | '))
  await page.close()
})

// Um relevo pedido pergunta antes; recarregada a página, o ficheiro não vem, e diz-se.
scenario('voos-perdidos-com-o-relevo', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    missao({
      split: { mode: 'battery' },
      battery: { usefulMin: 8 },
      terrainFollow: { enabled: true, tolerance: 5 },
    }),
  )
  const { aviso, marcar, feitos, pergunta, dito, responder, importarRelevo } = acoes(page)
  await page.waitForTimeout(2000)
  await importarRelevo()
  await page.waitForTimeout(3000)
  await marcar()
  const todos = await feitos()

  await openDrawer(page, 'area')
  await page.getByRole('button', { name: DOWNLOAD_GLOBAL }).first().click()
  const q = await pergunta()
  check('relevo: o botão do relevo global pergunta', /Usar este relevo põe/.test(q), q)
  await responder(/^Cancelar$/)
  check('relevo: «Cancelar» fica com o ficheiro', (await feitos()) === todos, await feitos())

  await page.reload({ waitUntil: 'domcontentloaded' })
  const d = await dito(15000)
  check('relevo: recarregada, diz-se o ficheiro que falta', /«dem\.tif»/.test(d), d)
  await page.screenshot({ path: join(OUT, 'voos-perdidos-relevo.png') })
  await page.setViewportSize({ width: 400, height: 850 })
  await page.waitForTimeout(500)
  await page.screenshot({ path: join(OUT, 'voos-perdidos-relevo-400.png') })
  await page.setViewportSize({ width: 1280, height: 850 })
  await importarRelevo()
  await aviso.waitFor({ state: 'detached', timeout: 15000 }).catch(() => {})
  check(
    'relevo: importado outra vez, contam todos e o aviso sai',
    (await aviso.count()) === 0 && (await feitos()) === todos,
    await feitos(),
  )
  check('relevo: sem erros', errors.length === 0, errors.join(' | '))
  await page.close()
})

// A Configuração mudou com outra missão aberta: ao abrir esta, diz-se o valor e repõe-se.
scenario('voos-perdidos-com-a-configuracao', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    missao({ split: { mode: 'battery' } }),
  )
  const { aviso, marcar, feitos, dito } = acoes(page)
  await page.waitForTimeout(2000)
  await marcar()
  const todos = await feitos()
  const p = await savedProject(page)
  const desta = join(OUT, 'missao-com-voos-feitos.json')
  const outra = join(OUT, 'outra-missao.json')
  writeFileSync(desta, JSON.stringify(p))
  writeFileSync(
    outra,
    JSON.stringify({ ...p, missionName: 'Outra missão', flownMarks: undefined, bases: [] }),
  )
  await abrirProjecto(page, outra)
  await page.waitForTimeout(1500)
  await page.evaluate(() => {
    const k = 'dji-mission-planner:equipment'
    const e = JSON.parse(localStorage.getItem(k))
    e.aircraft.M400.vlosM = 300
    localStorage.setItem(k, JSON.stringify(e))
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('preflight-pill').waitFor({ state: 'attached', timeout: 20000 })
  await page.waitForTimeout(1500)
  await abrirProjecto(page, desta)
  const d = await dito(10000)
  check(
    'configuração: diz os voos e o valor que mudou',
    /distância VLOS era 1000 m e agora é 300 m/.test(d),
    d,
  )
  await page.screenshot({ path: join(OUT, 'voos-perdidos-configuracao.png') })
  await page.getByTestId('flown-lost-restore').click()
  await page.waitForTimeout(2000)
  check(
    'configuração: «Repor» devolve as marcas',
    (await aviso.count()) === 0 && (await feitos()) === todos,
    `${await feitos()} de ${todos}`,
  )
  check('configuração: sem erros', errors.length === 0, errors.join(' | '))
  await page.close()
})
