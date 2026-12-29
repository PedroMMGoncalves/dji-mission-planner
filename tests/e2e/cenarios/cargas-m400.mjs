import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { headerExport } from '../apoio/exportar.mjs'
import { bodyText, exportReady } from '../apoio/pagina.mjs'
import { abrirNoPainel, abrirNotas, revelar, TF } from '../apoio/painel.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'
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

/* ---- a P1 mais depressa do que a câmara dispara ------------------------ */
// 50 m, 85/70 e 15 m/s: uma foto a cada 0,34 s pedida, uma a cada 0,7 s possível.
const p1 = (params, mais = {}) => ({
  drone: { aircraftId: 'M400', payloadId: 'P1' },
  // 500 × 250 m
  ring: [
    [1000, 1000],
    [1500, 1000],
    [1500, 1250],
    [1000, 1250],
  ].map(([x, y]) => toLL(x, y)),
  split: { mode: 'none' },
  battery: { batteryId: 'TB100', usefulMin: 35 },
  params: { angle: 90, overshoot: 0, ...params },
  ...mais,
})
const fechar = (page) => page.keyboard.press('Escape')
const avisos = async (page) => {
  await page.getByTestId('preflight-pill').click()
  await abrirNotas(page)
  const txt = await bodyText(page)
  await fechar(page)
  return txt
}
/** As fotos dos grupos de disparo de um ficheiro, a cada `passo` metros. */
const fotosEm = (xml, passo) => {
  const pts = pontos(xml)
  return [...xml.matchAll(/<wpml:actionGroup>([\s\S]*?)<\/wpml:actionGroup>/g)]
    .filter((g) => /^multiple/.test(tag(g[1], 'actionTriggerType')[0]))
    .reduce((n, g) => {
      const [de, ate] = ['actionGroupStartIndex', 'actionGroupEndIndex'].map(
        (k) => +tag(g[1], k)[0],
      )
      return n + Math.floor(metros(pts.slice(de, ate + 1)) / passo + 1e-6) + 1
    }, 0)
}
scenario('p1-limite-da-camara', async () => {
  const pedido = { altitude: 50, frontOverlap: 85, sideOverlap: 70, speed: 15 }
  const { page, errors } = await comProjecto({ area: fx.rect }, p1(pedido))
  const metricas = await page.getByTestId('stats-panel').innerText()
  const aviso = await avisos(page)
  check(
    'P1 a 15 m/s: as Métricas dizem a sobreposição pedida, sem «limite da câmara»',
    !/limite da câmara/.test(metricas) && /8\d[^/\n]* \/ /.test(metricas),
    metricas.replace(/\s+/g, ' ').slice(0, 400),
  )
  check(
    'P1 a 15 m/s: o preflight diz a velocidade que se voa, e não pede outra',
    /Velocidade reduzida de 15 para 7\.2 m\/s/.test(aviso) && !/a missão pede/.test(aviso),
    aviso.match(/(Velocidade reduzida|a missão pede)[^\n]*/)?.[0],
  )
  await abrirNoPainel(page, 'voo')
  const nota = page.getByTestId('speed-lowered')
  await revelar(page, nota)
  check(
    'P1 a 15 m/s: o painel diz a velocidade que se voa, e o campo guarda a pedida',
    /Voa a 7\.2 m\/s \(pedidos 15\): a câmara precisa de 0\.7 s/.test(await nota.innerText()) &&
      (await savedProject(page)).params.speed === 15,
    await nota.innerText(),
  )
  const [rota] = await baixar(page, 'p1-limite.kmz')
  const passo = Number(tag(rota.wpml, 'actionTriggerParam').find((v) => Number(v) > 0))
  const velocidades = ['autoFlightSpeed', 'waypointSpeed'].flatMap((k) =>
    tag(rota.wpml, k).map(Number),
  )
  const pedidas = fotosEm(rota.wpml, passo)
  const mostradas = Number(
    (await page.getByTestId('stats-panel').innerText())
      .replace(/(\d)[\s\u00a0\u202f](?=\d{3}\b)/g, '$1')
      .match(/fotos[^\d]*(\d+)/i)?.[1],
  )
  check(
    'P1 a 15 m/s: o ficheiro voa a 7.2 m/s, e a câmara tem tempo para todas as fotos',
    velocidades.length > 0 &&
      Math.max(...velocidades) === 7.2 &&
      passo / 7.2 >= 0.7 &&
      Math.abs(mostradas - pedidas) <= 3,
    `${passo} m a ${Math.max(...velocidades)} m/s; ${mostradas} mostradas, ${pedidas} no ficheiro`,
  )
  await page.getByTestId('preflight-pill').click()
  await page.screenshot({ path: join(OUT, 'p1-limite-da-camara.png') })
  await page.close()

  const parada = await comProjecto(
    { area: fx.rect },
    p1({
      altitude: 40,
      frontOverlap: 80,
      sideOverlap: 70,
      speed: 10,
      triggerMode: 'waypoint',
      waypointStops: 'all',
    }),
  )
  const semAvisos = await avisos(parada.page)
  check(
    'P1 com foto por waypoint a parar em todos: nem intervalo nem arrastamento',
    !/precisa de .* entre fotografias|são necessários .* entre fotografias|podem ficar arrastadas/.test(
      semAvisos,
    ),
  )
  await parada.page.close()

  const corredor = await comProjecto(
    { area: fx.rect },
    p1(
      { altitude: 100 },
      {
        missionMode: 'corridor',
        corridorConfig: {
          centreline: [toLL(1000, 1000), toLL(1500, 1200)],
          bufferM: 30,
          ownParams: true,
          altitude: 30,
          frontOverlap: 85,
          sideOverlap: 70,
          speedMS: 12,
        },
      },
    ),
  )
  const doCorredor = await avisos(corredor.page)
  check(
    'P1 no corredor a 30 m e 12 m/s: voa mais devagar, e o arrastamento conta com isso',
    /Velocidade reduzida de 12 para 4\.\d m\/s/.test(doCorredor) &&
      /podem ficar arrastadas: 2\.2 px/.test(doCorredor),
    doCorredor.match(/(Velocidade reduzida|arrastadas)[^\n]*/g)?.join(' | '),
  )
  check('P1 no limite: sem erros de página', !errors.length && !corredor.errors.length)
  await corredor.page.close()
  return { page }
})

/* ---- a P1 com cada lente, e uma câmara própria declarada como ela ------- */
const bloco = (xml, nome) =>
  xml.match(new RegExp(`<wpml:${nome}>[\\s\\S]*?</wpml:${nome}>`))?.[0] ?? null
scenario('p1-lentes', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect },
    p1({ altitude: 80, frontOverlap: 80, sideOverlap: 70, speed: 8 }),
  )
  await abrirNoPainel(page, 'missao')
  const lente = page.getByTestId('payload-lens')
  await revelar(page, lente)
  check('P1: um projecto sem lente abre com a de 35 mm', (await lente.inputValue()) === '35')
  const rotas = {}
  for (const mm of ['24', '35', '50']) {
    await lente.selectOption(mm)
    const [r] = await baixar(page, `p1-${mm}mm.kmz`)
    rotas[mm] = {
      ...r,
      linhas: pontos(r.wpml).length / 2,
      passo: Number(tag(r.wpml, 'actionTriggerParam').find((v) => Number(v) > 0)),
      foco: tag(bloco(r.wpml, 'startActionGroup') ?? '', 'actionActuatorFunc').join(','),
    }
  }
  const [a, b, c] = ['24', '35', '50'].map((mm) => rotas[mm])
  check(
    'P1: as linhas e o intervalo seguem a lente',
    a.linhas < b.linhas && b.linhas < c.linhas && a.passo > b.passo && b.passo > c.passo,
    ['24', '35', '50']
      .map((mm) => `${mm} mm: ${rotas[mm].linhas} linhas, ${rotas[mm].passo} m`)
      .join('; '),
  )
  const iguais = (x, y) =>
    ['payloadInfo', 'payloadParam'].every(
      (n) => bloco(x.template, n) && bloco(x.template, n) === bloco(y.template, n),
    ) &&
    bloco(x.wpml, 'startActionGroup') &&
    bloco(x.wpml, 'startActionGroup') === bloco(y.wpml, 'startActionGroup')
  check(
    'P1: enums, payloadParam e foco no arranque iguais nas três lentes',
    Boolean(iguais(a, b) && iguais(c, b)) && /setFocusType,.*focus/.test(b.foco),
    `${bloco(b.template, 'payloadParam')?.replace(/\s+/g, '')} · ${b.foco}`,
  )
  check(
    'P1: «Multiespectral» não se oferece',
    !(await page.getByTestId('card-missao').innerText()).includes('Multiespectral'),
  )
  await page.screenshot({ path: join(OUT, 'p1-lentes.png') })
  check('P1 com lentes: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()

  const propria = await comProjecto(
    { area: fx.rect },
    p1(
      { altitude: 80, frontOverlap: 80, sideOverlap: 70, speed: 8 },
      {
        drone: { aircraftId: 'M400', payloadId: 'CUSTOM' },
        custom: {
          mode: 'camera',
          sensorWidth: 35.9,
          sensorHeight: 24,
          focalLength: 24,
          imageWidth: 8192,
          payloadEnumValue: 50,
          payloadSubEnumValue: 1,
          enumsConfirmed: true,
        },
      },
    ),
  )
  const [r] = await baixar(propria.page, 'propria-como-p1.kmz')
  check(
    'câmara própria declarada como P1: o payloadParam e o foco da P1',
    Boolean(iguais(r, a)) && pontos(r.wpml).length / 2 === a.linhas,
    `${tag(r.template, 'payloadEnumValue')[0]}/${tag(r.template, 'payloadSubEnumValue')[0]}, ${pontos(r.wpml).length / 2} linhas`,
  )
  await propria.page.close()
  return { page }
})

/* ---- o magnetómetro no M400: o que o KMZ declara, dito no papel --------- */
scenario('m400-magnetometro-declarado', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect },
    p1(
      { altitude: 50, speed: 10 },
      {
        drone: { aircraftId: 'M400', payloadId: 'R3' },
        bases: [{ id: 'a', label: 'A', point: toLL(1250, 960), radiusM: null }],
      },
    ),
  )
  const DITO =
    /declara a câmara Zenmuse H30 \(82\/0\) no lugar do magnetómetro\. A rota só abre se o Pilot 2 a aceitar sem essa câmara montada/
  await page.getByRole('button', { name: /^Relatório$/ }).click()
  const noRelatorio = page.getByTestId('rep-declared')
  await noRelatorio.waitFor({ timeout: 10000 })
  check(
    'M400 + R3: o relatório diz a câmara que o KMZ declara e o que está por verificar',
    DITO.test(await noRelatorio.innerText()),
    await noRelatorio.innerText(),
  )
  await page.screenshot({ path: join(OUT, 'm400-r3-relatorio.png') })
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /Checklist de campo/ }).click()
  await page.getByTestId('base-sheet-card').first().click()
  const folha = page.getByTestId('sheet-view').getByTestId('base-sheet')
  await folha.waitFor({ timeout: 10000 })
  await folha.screenshot({ path: join(OUT, 'm400-r3-ficha.png') })
  check(
    'M400 + R3: a ficha de campo também',
    DITO.test((await folha.innerText()).replace(/\s+/g, ' ')),
  )
  check('M400 + R3: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
