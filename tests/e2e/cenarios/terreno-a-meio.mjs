import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { clickMap } from '../apoio/mapa.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, DESENHAR_EIXO, modo } from '../apoio/painel.mjs'
import { readRoutes } from '../kmz.mjs'

// Ligar «Seguir o terreno» com o plano já feito e exportar logo a seguir: o ficheiro tem de
// levar as alturas do relevo, e não as do plano anterior. Um voo baixo com alturas constantes
// ia contra o terreno, e o ficheiro não se distingue pelo nome.

/** As rotas exportadas, num só texto. */
const rotas = async (file) => (await readRoutes(file)).map((r) => r.wpml).join('\n')
/** Quanto variam as alturas dos waypoints da rota que mais varia [m]. */
const desnivel = (texto) =>
  Math.max(
    ...texto.split('<Folder>').map((rota) => {
      const h = [...rota.matchAll(/<wpml:executeHeight>([-\d.]+)</g)].map((m) => Number(m[1]))
      return h.length ? Math.max(...h) - Math.min(...h) : 0
    }),
  )

/** Põe «Seguir o terreno» em `ligar` e carrega em exportar na mesma volta, sem dar tempo a nada. */
async function trocarEExportar(page, ligar, nome) {
  const saiu = page.waitForEvent('download', { timeout: 30000 })
  saiu.catch(() => {})
  const activo = await page.evaluate((ligar) => {
    const caixa = [...document.querySelectorAll('label')]
      .filter((l) => /Seguir o terreno/.test(l.textContent) && l.offsetParent)
      .map((l) => l.querySelector('input[type=checkbox]'))
      .find(Boolean)
    if (!caixa) return 'sem caixa'
    if (caixa.checked === ligar) return 'já estava'
    caixa.click()
    const botao = [...document.querySelectorAll('header button')].find((b) =>
      /Exportar para o Pilot 2/.test(b.textContent),
    )
    if (!botao || botao.disabled) return 'bloqueado'
    botao.click()
    return 'exportou'
  }, ligar)
  if (activo !== 'exportou') return { activo, texto: '' }
  const file = join(OUT, `${nome}.zip`)
  await (await saiu).saveAs(file)
  return { activo, texto: await rotas(file) }
}

/** Exporta com calma, com o plano assente. */
async function exportar(page, nome) {
  await exportReady(page)
  await page.waitForTimeout(1500)
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    page
      .locator('header')
      .getByRole('button', { name: /Exportar para o Pilot 2/ })
      .click(),
  ])
  const file = join(OUT, `${nome}.zip`)
  await dl.saveAs(file)
  return rotas(file)
}

/** Dentro de um segundo, um segundo toque em exportar não conta (EXPORT_PAUSE_MS). */
const pausa = (page) => page.waitForTimeout(2000)

const eixo = (pontos) => async (page) => {
  await modo(page, /^Corredor$/)
  await page.getByRole('button', { name: DESENHAR_EIXO }).click()
  for (const [x, y] of pontos) await clickMap(page, x, y)
  await page.getByRole('button', { name: /^Concluir$/ }).click()
}

const CABECO = { area: fx.knoll, demFile: fx.demKnoll }
// `plana`: o que sai com o seguimento desligado, um ficheiro plano ou nada (o preflight bloqueia)
const CASOS = {
  // um cabeço de 30 m: o voo plano a 100 m passa-lhe por cima, e exporta-se
  fotografia: { missao: CABECO, seccao: 'voo', plana: 'exportou', minM: 15 },
  corredor: {
    missao: CABECO,
    preparar: eixo([
      [1200, 1000],
      [1500, 1000],
      [1800, 1000],
    ]),
    seccao: 'corredor-3',
    plana: 'exportou',
    minM: 15,
  },
  circular: {
    missao: CABECO,
    preparar: async (page) => {
      await modo(page, /^Circular$/)
      await abrirNoPainel(page, 'circular-2')
      const raio = page.locator('label', { hasText: /^Raio/ }).locator('input')
      await raio.fill('150')
      await raio.press('Tab')
    },
    seccao: 'circular-voo',
    plana: 'exportou',
    minM: 15,
  },
  // colinas de 120 m, e a Geofísica, que só se exporta a seguir o terreno
  colinas: { missao: { area: fx.rect }, seccao: 'voo', plana: 'bloqueado', minM: 30 },
  geofisica: {
    missao: { area: fx.rect },
    preparar: (page) => modo(page, /^Geofísica$/),
    seccao: 'voo',
    plana: 'bloqueado',
    minM: 30,
  },
}

for (const [nome, caso] of Object.entries(CASOS))
  scenario(`terreno-a-meio-${nome}`, async () => {
    const { page, errors } = await openMission(caso.missao)
    await caso.preparar?.(page)
    await abrirNoPainel(page, caso.seccao)
    // a referência: o plano com o relevo desde o início
    const certo = await exportar(page, `terreno-${nome}-certo`)
    const varia = desnivel(certo)
    check(`${nome}: com o relevo, as alturas variam`, varia > caso.minM, `${varia.toFixed(1)} m`)

    await pausa(page)
    const plana = await trocarEExportar(page, false, `terreno-${nome}-plana`)
    check(
      `${nome}: desligado, ${caso.plana === 'exportou' ? 'sai um ficheiro plano' : 'não se exporta'}`,
      plana.activo === caso.plana && (!plana.texto || desnivel(plana.texto) < 1),
      `${plana.activo} ${plana.texto && desnivel(plana.texto).toFixed(1)}`,
    )
    await pausa(page)
    const logo = await trocarEExportar(page, true, `terreno-${nome}-logo`)
    check(
      `${nome}: ligado a meio e exportado logo, o ficheiro é o do relevo`,
      logo.activo === 'exportou' && logo.texto === certo,
      `${logo.activo} ${logo.texto && desnivel(logo.texto).toFixed(1)}`,
    )
    check(`${nome}: sem erros de página`, errors.length === 0, errors.join(' | '))
    await page.close()
    return { page }
  })

// O mesmo com o relevo a mudar: o global é um chão plano, e chega um MDT com o cabeço
scenario('terreno-a-meio-mdt', async () => {
  const { page, errors } = await openMission({ area: fx.knoll, dem: false })
  const antes = await exportar(page, 'terreno-mdt-antes')
  check('mdt: com o relevo global, plano, as alturas não variam', desnivel(antes) < 1)
  await pausa(page)
  const saiu = page.waitForEvent('download', { timeout: 30000 })
  // carrega em exportar assim que o painel diz o nome do MDT
  await page.evaluate(() => {
    const ver = () => {
      const botao = [...document.querySelectorAll('header button')].find((b) =>
        /Exportar para o Pilot 2/.test(b.textContent),
      )
      if (/cabeco-lidar/.test(document.body.textContent) && botao && !botao.disabled) botao.click()
      else requestAnimationFrame(ver)
    }
    ver()
  })
  await page.locator('input[accept=".tif,.tiff"]').setInputFiles(fx.demKnoll)
  const file = join(OUT, 'terreno-mdt-logo.zip')
  await (await saiu).saveAs(file)
  const logo = await rotas(file)
  await pausa(page)
  const certo = await exportar(page, 'terreno-mdt-certo')
  check(
    'mdt: com o MDT, as alturas variam',
    desnivel(certo) > 15,
    `${desnivel(certo).toFixed(1)} m`,
  )
  check(
    'mdt: exportado mal o MDT aparece no painel, o ficheiro é o dele',
    logo === certo,
    `${desnivel(logo).toFixed(1)} m`,
  )
  check('mdt: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
