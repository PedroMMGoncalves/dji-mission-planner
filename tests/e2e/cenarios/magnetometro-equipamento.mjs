import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { download, exportKmz, headerExport } from '../apoio/exportar.mjs'
import { kmzTextos, STOP_MODE, turnModes } from '../apoio/ficheiros.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import {
  abrirNoPainel,
  closeDrawer,
  configure,
  label,
  modo,
  openDrawer,
  pillText,
  semBloqueio,
  TF,
} from '../apoio/painel.mjs'
import { readRoutes } from '../kmz.mjs'

/* ---- magnetómetro R3, Matrice 400 e Zenmuse L3 (#73 a #77) -------------- */
// O R3 no M300: campos da câmara fora do painel, seguimento de terreno
// obrigatório, e um KMZ com a forma do que voou (câmara de substituição,
// nenhuma acção, curvas coordenadas). No M400: o R3 exporta com aviso, a P1
// planeia mas não exporta enquanto não houver um ficheiro do Pilot 2, e a L3
// exporta a gravação da nuvem de pontos como a rota de referência (#77),
// só com os valores de aquisição que um ficheiro confirmou.
scenario('magnetometro-r3-m400-l3', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await abrirNoPainel(page, 'missao')
  const cartao = page.getByTestId('card-missao')
  const aeronave = cartao
    .locator('select')
    .filter({ has: page.locator('option[value="M300RTK"]') })
    .first()
  const payload = () => cartao.getByTestId('area-payload')
  const opcoes = () =>
    payload()
      .locator('option')
      .evaluateAll((os) => os.map((o) => o.value))
  await aeronave.selectOption('M300RTK')
  check(
    'Área: a lista de payloads não tem o magnetómetro (#135)',
    !(await opcoes()).includes('R3'),
    (await opcoes()).join(','),
  )
  // #135: o magnetómetro escolhe-se pela entrada «Geofísica» do menu lateral
  const GEO = /^(Geofísica|Geophysics)$/
  await modo(page, GEO)
  await page.waitForTimeout(600)
  await abrirNoPainel(page, 'missao')
  check(
    'Geofísica: o menu marca-a, e o sensor é o R3, o único da lista',
    (await page.getByRole('button', { name: GEO, exact: true }).getAttribute('aria-current')) ===
      'true' &&
      JSON.stringify(await opcoes()) === '["R3"]' &&
      (await payload().inputValue()) === 'R3',
    (await opcoes()).join(','),
  )
  check(
    'R3: o cartão diz a câmara que o KMZ declara (H20, como voou)',
    /Zenmuse H20/.test(await cartao.getByTestId('mag-specs').innerText()),
  )
  // a Geofísica começa em «Bateria», que com o magnetómetro liga os voos entre si como
  // «Blocos» (#134), com a forma e o comprimento automáticos
  await abrirNoPainel(page, 'divisao')
  const divisao = page.getByTestId('card-divisao')
  check(
    'Geofísica: a divisão passa a «Bateria», sem forma nem comprimento para escolher',
    (await divisao
      .getByRole('button', { name: /^(Bateria|Battery)$/ })
      .getAttribute('aria-pressed')) === 'true' &&
      /faixas/.test(await divisao.getByTestId('split-battery').textContent()) &&
      (await divisao.getByRole('button', { name: /^(Rectangulares|Rectangular)$/ }).count()) === 0,
    await divisao.getByTestId('split-battery').innerText(),
  )
  // o resto do cenário exporta um só KMZ: sem divisão
  await configure(page, { split: 'Voo único' })
  await abrirNoPainel(page, 'voo')
  const voo = page.getByTestId('card-voo')
  check(
    'R3: espaçamento à vista e corte na gaveta; sem sobreposições no cartão',
    (await voo.getByTestId('mag-spacing').isVisible()) &&
      (await page.getByTestId('drawer-voo').getByTestId('mag-cut').count()) === 1 &&
      !/Sobreposição frontal|Front overlap/.test(await voo.innerText()),
  )
  // a Geofísica entra com o seguimento de terreno ligado (#145)
  check('Geofísica: o seguimento de terreno vem ligado', await label(page, TF).isChecked())
  await label(page, TF).uncheck()
  await page.waitForTimeout(800)
  check(
    'R3: sem seguimento de terreno a exportação fica bloqueada',
    (await headerExport(page).isDisabled()) &&
      /[1-9]\d* bloqueios?|[1-9]\d* blockers?/.test(await pillText(page)),
    await pillText(page),
  )
  await configure(page, { tf: true })
  await exportReady(page)
  check('R3 com seguimento de terreno: sem bloqueios', semBloqueio(await pillText(page)))
  const file = await exportKmz(page, join(OUT, 'magnetometro-r3-m300.kmz'))
  await readRoutes(file) // o validador de conformidade
  const { template, waylines } = await kmzTextos(file)
  const tag = (xml, t) =>
    [...xml.matchAll(new RegExp(`<wpml:${t}>([^<]*)</wpml:${t}>`, 'g'))].map((m) => m[1])
  check(
    'R3 no M300: declara 60/0 e a H20 (42/0), nos dois ficheiros',
    [template, waylines].every(
      (x) => tag(x, 'droneEnumValue')[0] === '60' && tag(x, 'payloadEnumValue')[0] === '42',
    ),
  )
  check(
    'R3: nenhuma acção de câmara nem de gimbal',
    [template, waylines].every(
      (x) => !/<wpml:actionGroup>|takePhoto|gimbalRotate|startRecord/.test(x),
    ),
  )
  const modes = turnModes(waylines)
  const damp = tag(waylines, 'waypointTurnDampingDist').map(Number)
  check(
    'R3: só o primeiro e o último waypoint param; os do meio levam coordinateTurn',
    modes.length > 4 &&
      modes[0] === STOP_MODE &&
      modes[modes.length - 1] === STOP_MODE &&
      modes.slice(1, -1).every((m) => m === 'coordinateTurn'),
    `${modes.length} waypoints`,
  )
  const speed = Number(tag(waylines, 'autoFlightSpeed')[0])
  const corner = (2 * speed) / 3
  check(
    'R3: amortecimento até 20 m, e um terço do prolongamento nos extremos das linhas',
    damp.slice(1, -1).every((d) => d > 0 && d <= 20) &&
      damp.some((d) => Math.abs(d - corner) < 0.02),
    `v ${speed} m/s, canto ${corner.toFixed(2)} m, de ${Math.min(...damp.slice(1, -1))} a ${Math.max(...damp.slice(1, -1))} m`,
  )
  // a tabela das linhas, na gaveta do voo
  await openDrawer(page, 'voo')
  const [nome, csvFile] = await download(
    page,
    page.getByTestId('mag-line-table'),
    join(OUT, 'magnetometro-linhas.csv'),
  )
  const csv = readFileSync(csvFile, 'utf8').trim().split('\n')
  check(
    'R3: tabela das linhas em CSV, uma linha por linha de voo',
    /-linhas\.csv$/.test(nome) &&
      csv[0] ===
        'line,plan_line,type,flight,start_lon,start_lat,end_lon,end_lat,bearing_deg,flown_m,useful_m,mission,kmz,height_agl_m,speed_ms,height_min_m,height_max_m,height_req_m' &&
      csv.length > 2 &&
      csv.slice(1).every((l) => l.split(',').length === 18 && /\.kmz$/.test(l.split(',')[12])),
    `${nome}: ${csv.length - 1} linhas`,
  )
  await closeDrawer(page)
  // Matrice 400
  await abrirNoPainel(page, 'missao')
  await aeronave.selectOption('M400')
  await page.waitForTimeout(800)
  check('Geofísica: mudar de aeronave mantém o R3', (await payload().inputValue()) === 'R3')
  // em blocos (#134): um KMZ por voo, num ZIP, todos conformes e sem acções
  await configure(page, { split: 'Blocos' })
  await exportReady(page)
  const blocos = await readRoutes(await exportKmz(page, join(OUT, 'magnetometro-blocos.zip')))
  check(
    'R3 em blocos: um KMZ por voo, todos conformes e sem acções',
    blocos.length >= 2 && blocos.every((r) => !/<wpml:actionGroup>/.test(r.wpml)),
    `${blocos.length} KMZ`,
  )
  // para ver no mapa os blocos e as linhas de controlo
  await abrirNoPainel(page, 'divisao')
  await page.screenshot({ path: join(OUT, 'magnetometro-blocos.png') })
  // o resto do cenário exporta um só KMZ
  await configure(page, { split: 'Voo único' })
  await abrirNoPainel(page, 'missao')
  check(
    'R3 no M400: declara a H30 e diz que a rota só abre se o Pilot 2 a aceitar assim',
    /Zenmuse H30/.test(await cartao.getByTestId('mag-specs').innerText()) &&
      /sem essa câmara montada: por verificar|not yet verified/.test(
        await cartao.getByTestId('mag-specs').innerText(),
      ),
  )
  await exportReady(page)
  const f400 = await exportKmz(page, join(OUT, 'magnetometro-r3-m400.kmz'))
  await readRoutes(f400)
  const k400 = await kmzTextos(f400)
  check(
    'R3 no M400: declara 103/0 e a H30 (82/0)',
    [k400.template, k400.waylines].every(
      (x) => tag(x, 'droneEnumValue')[0] === '103' && tag(x, 'payloadEnumValue')[0] === '82',
    ),
  )
  // de volta à «Área»: o payload passa a um que não é geofísico, e os
  // blocos voltam a «Linhas»
  await modo(page, /^(Área|Area)$/)
  await page.waitForTimeout(600)
  await abrirNoPainel(page, 'missao')
  check(
    'Área: ao voltar, o payload deixa de ser o R3 e o menu marca a Área',
    (await payload().inputValue()) !== 'R3' &&
      (await page
        .getByRole('button', { name: /^(Área|Area)$/, exact: true })
        .getAttribute('aria-current')) === 'true',
    await payload().inputValue(),
  )
  // volta a aeronave que a Área tinha, e não a que se escolheu na Geofísica (#145)
  check('Área: volta a sua aeronave', (await aeronave.inputValue()) === 'M300RTK')
  await aeronave.selectOption('M400')
  await payload().selectOption('P1')
  await page.waitForTimeout(800)
  // o seguimento de terreno da Geofísica não passa para a Área (#145)
  await configure(page, { tf: true })
  await abrirNoPainel(page, 'missao')
  // P1: exporta com os valores das rotas do Pilot 2 (#74)
  await exportReady(page)
  const fp1 = await exportKmz(page, join(OUT, 'p1-m400.kmz'))
  await readRoutes(fp1)
  const kp1 = await kmzTextos(fp1)
  check(
    'P1 no M400: 103/0 e 50/1, sem correcção da distorção na câmara',
    !(await cartao.getByTestId('pair-blocked').isVisible()) &&
      [kp1.template, kp1.waylines].every(
        (x) =>
          tag(x, 'droneEnumValue')[0] === '103' &&
          tag(x, 'payloadEnumValue')[0] === '50' &&
          tag(x, 'payloadSubEnumValue')[0] === '1',
      ) &&
      tag(kp1.template, 'dewarpingEnable')[0] === '0',
  )
  // L3: exporta com os valores da rota de referência do Pilot 2
  await payload().selectOption('L3')
  await page.waitForTimeout(800)
  check('L3 no M400: sem bloqueio do par', !(await cartao.getByTestId('pair-blocked').isVisible()))
  await exportReady(page)
  const fl3 = await exportKmz(page, join(OUT, 'l3-m400.kmz'))
  await readRoutes(fl3) // o validador de conformidade, com as excepções da L3
  const kl3 = await kmzTextos(fl3)
  const ops = tag(kl3.waylines, 'recordPointCloudOperate')
  check(
    'L3 no M400: 103/0 e 117/1, payloadParam da referência e a gravação da nuvem',
    [kl3.template, kl3.waylines].every(
      (x) =>
        tag(x, 'droneEnumValue')[0] === '103' &&
        tag(x, 'payloadEnumValue')[0] === '117' &&
        tag(x, 'payloadSubEnumValue')[0] === '1',
    ) &&
      tag(kl3.template, 'samplingRate')[0] === '350000' &&
      tag(kl3.template, 'returnMode')[0] === 'sedecupleReturn' &&
      /<wpml:startActionGroup>/.test(kl3.waylines) &&
      ops[0] === 'startRecord' &&
      ops.at(-1) === 'stopRecord' &&
      tag(kl3.waylines, 'calibrationHeading').join(',') === '0,1',
    `${ops.length} operações: ${ops[0]} … ${ops.at(-1)}`,
  )
  // L3: os modos de aquisição; a taxa muda os retornos possíveis
  const acq = cartao.getByTestId('lidar-acquisition')
  await acq.getByTestId('acq-rate').selectOption('2000')
  await page.waitForTimeout(400)
  const retornos = await acq
    .getByTestId('acq-returns')
    .locator('option')
    .evaluateAll((os) => os.map((o) => o.value))
  check('L3: a 2000 kHz só há 4 retornos', JSON.stringify(retornos) === '["4"]', retornos.join(','))
  // sem calibração do IMU a rota não pára nos extremos (#150)
  await label(page, /Calibração do IMU|IMU calibration/).uncheck()
  await exportReady(page)
  const f2m = await exportKmz(page, join(OUT, 'l3-m400-2000khz-sem-imu.kmz'))
  await readRoutes(f2m)
  const k2m = await kmzTextos(f2m)
  check(
    'L3 a 2000 kHz sem calibração do IMU: os valores do Pilot 2, curvas sem paragem e uma só gravação',
    tag(k2m.template, 'samplingRate')[0] === '2000000' &&
      tag(k2m.template, 'returnMode')[0] === 'quadrupleReturn' &&
      tag(k2m.waylines, 'recordPointCloudOperate').join(',') === 'startRecord,stopRecord' &&
      turnModes(k2m.waylines)
        .slice(1, -1)
        .every((m) => m === 'coordinateTurn') &&
      !/aircraftCalibration/.test(k2m.waylines),
    tag(k2m.waylines, 'recordPointCloudOperate').join(','),
  )
  await page.waitForTimeout(800)
  const saved = JSON.parse(
    (await page.evaluate(() => localStorage.getItem('dji-mission-planner:project:v1'))) ?? 'null',
  )
  check(
    'L3: a escolha fica no projecto',
    saved?.drone?.payloadId === 'L3' && saved?.payloadTuning?.L3?.rateKhz === 2000,
    JSON.stringify(saved?.payloadTuning),
  )
  check('magnetómetro, M400 e L3: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
