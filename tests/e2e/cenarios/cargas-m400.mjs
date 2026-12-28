import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { headerExport } from '../apoio/exportar.mjs'
import { exportReady } from '../apoio/pagina.mjs'
import { abrirNoPainel, revelar, TF } from '../apoio/painel.mjs'
import { comProjecto } from '../apoio/projecto.mjs'
import { toLL, toM } from '../fixtures.mjs'
import { readRoutes } from '../kmz.mjs'

const tag = (xml, t) =>
  [...xml.matchAll(new RegExp(`<wpml:${t}>([^<]*)</wpml:${t}>`, 'g'))].map((m) => m[1])
const pontos = (xml) =>
  [...xml.matchAll(/<coordinates>\s*([-\d.]+),([-\d.]+)/g)].map((m) => toM(+m[1], +m[2]))
/** As ordens de gravação da nuvem, por ordem: [ordem, waypoint]. */
const gravacao = (xml) =>
  [...xml.matchAll(/<wpml:actionGroup>([\s\S]*?)<\/wpml:actionGroup>/g)]
    .map((g) => [
      tag(g[1], 'recordPointCloudOperate')[0],
      Number(tag(g[1], 'actionGroupStartIndex')[0]),
    ])
    .filter(([op]) => op)
const metros = (pts) =>
  pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0)

async function baixar(page, file) {
  await exportReady(page)
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    headerExport(page).click(),
  ])
  await dl.saveAs(join(OUT, file))
  return readRoutes(join(OUT, file))
}

/* ---- a L3 grava as linhas, e não a ida e a volta à base ---------------- */
// A área de 500 × 250 m (x 1000..1500, y 1000..1250), a base a oeste e uma zona a não
// sobrevoar entre as duas: o contorno dela vai no KMZ, antes e depois das linhas.
scenario('l3-grava-so-as-linhas', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.hill },
    {
      drone: { aircraftId: 'M400', payloadId: 'L3' },
      bases: [{ id: 'a', label: 'A', point: toLL(650, 1125), radiusM: null }],
      holes: [
        [
          [800, 1000],
          [900, 1000],
          [900, 1250],
          [800, 1250],
        ].map(([x, y]) => toLL(x, y)),
      ],
      split: { mode: 'none', noFlyZones: [0], noFlyMarginM: 10 },
      params: { altitude: 80, angle: 90 },
      terrainFollow: { enabled: true, tolerance: 5 },
      // o alcance visual não é o que se mede aqui
      battery: { batteryId: 'TB100', usefulMin: 35 },
    },
  )
  await page.locator('input[accept=".tif,.tiff"]').setInputFiles(fx.dem)
  const seguir = page.locator('label', { hasText: TF }).locator('input').first()
  await page.waitForFunction((el) => !el.disabled, await seguir.elementHandle(), {
    timeout: 20000,
  })
  const medir = (xml) => {
    const pts = pontos(xml)
    const ordens = gravacao(xml)
    const [de, ate] = [ordens[0][1], ordens.at(-1)[1]]
    return {
      ordens,
      total: metros(pts),
      gravado: metros(pts.slice(de, ate + 1)),
      // fora da área: o que se voa sem linhas por baixo
      fora: pts.slice(de, ate + 1).filter(([x]) => x < 960).length,
      transito: pts.filter(([x]) => x < 960).length,
    }
  }
  await abrirNoPainel(page, 'missao')
  const imu = page.getByTestId('card-missao').getByRole('switch', { name: /Calibração do IMU/ })
  await revelar(page, imu)
  await imu.click()
  const [sem] = await baixar(page, 'l3-sem-calibracao.kmz')
  const m = medir(sem.wpml)
  check(
    'L3 sem calibração do IMU: uma gravação só, da primeira linha à última, sem a ida nem a volta',
    m.ordens.length === 2 &&
      m.ordens[0][0] === 'startRecord' &&
      m.ordens[1][0] === 'stopRecord' &&
      m.transito > 0 &&
      m.fora === 0,
    `${m.ordens.map((o) => o.join('@')).join(', ')}; ${m.gravado.toFixed(0)} m gravados de ${m.total.toFixed(0)} m no ficheiro`,
  )
  await page.getByTestId('preflight-pill').click()
  await page.screenshot({ path: join(OUT, 'l3-sem-calibracao.png') })
  await page.keyboard.press('Escape')
  await abrirNoPainel(page, 'missao')
  await imu.click()
  const [com] = await baixar(page, 'l3-com-calibracao.kmz')
  const c = medir(com.wpml)
  check(
    'L3 com calibração do IMU: também nenhuma ordem de gravação fora das linhas',
    c.ordens.length > 2 && c.ordens.every(([, i]) => pontos(com.wpml)[i][0] >= 960),
    `${c.ordens.length} ordens`,
  )
  check('L3: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

/* ---- a gaveta do voo só mostra o que a L3 usa -------------------------- */
// O projecto traz o que se escreveu para uma câmara: gimbal a −45°, disparo por
// tempo, rumo fixo e 10 m de prolongamento. O ficheiro da L3 não leva nada disso.
scenario('l3-so-o-que-usa', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.hill },
    {
      drone: { aircraftId: 'M400', payloadId: 'L3' },
      split: { mode: 'none' },
      params: {
        altitude: 80,
        angle: 90,
        gimbalPitch: -45,
        triggerMode: 'time',
        headingMode: 'fixed',
        headingDeg: 30,
        overshoot: 10,
      },
      battery: { batteryId: 'TB100', usefulMin: 35 },
      // a colina deixava chão por varrer entre linhas
      terrainFollow: { enabled: true, tolerance: 5 },
    },
  )
  await page.locator('input[accept=".tif,.tiff"]').setInputFiles(fx.dem)
  const seguir = page.locator('label', { hasText: TF }).locator('input').first()
  await page.waitForFunction((el) => !el.disabled, await seguir.elementHandle(), {
    timeout: 20000,
  })
  await abrirNoPainel(page, 'voo')
  const nota = page.getByTestId('capture-fixed')
  await revelar(page, nota)
  const texto = await nota.innerText()
  const campo = (nome) => page.getByText(nome, { exact: true }).count()
  check(
    'L3: sem inclinação do gimbal, disparo nem rumo por escolher, e o que se voa escrito',
    texto.includes('−90°') &&
      (await campo('Inclinação do gimbal')) === 0 &&
      (await campo('Disparo por')) === 0 &&
      (await page.getByTestId('heading-mode').count()) === 0,
    texto,
  )
  const prol = page.getByTestId('overshoot')
  await revelar(page, prol)
  check(
    'L3: o prolongamento mostra os 30 m que se voam, com a razão',
    (await prol.inputValue()) === '30' && (await page.getByTestId('overshoot-min').count()) === 1,
    await prol.inputValue(),
  )
  await page.screenshot({ path: join(OUT, 'l3-so-o-que-usa.png') })
  await page.keyboard.press('Escape')
  const [rota] = await baixar(page, 'l3-so-o-que-usa.kmz')
  const angulos = [...new Set(tag(rota.wpml, 'gimbalPitchRotateAngle'))]
  const rumos = [...new Set(tag(rota.wpml, 'waypointHeadingMode'))]
  check(
    'L3: o ficheiro leva o que a gaveta diz',
    angulos.join() === '-90' && rumos.join() === 'followWayline',
    `gimbal ${angulos.join('/')}; rumo ${rumos.join('/')}`,
  )
  check('L3 só o que usa: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
