import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { panelExport } from '../apoio/exportar.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, configure, modo, undo } from '../apoio/painel.mjs'
import { abrirProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Modelos de missão na Face, na Órbita, no Corredor e no Circular (#168): um
// de cada, gravado num projecto e aplicado noutro, dá os mesmos parâmetros
// sem mexer na geometria do local nem nos parâmetros da Área; o Ctrl+Z
// desfá-lo num só passo, também a partir de outro modo.
scenario('modelos-dos-outros-modos', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  const id = (x) => page.getByTestId(x)
  const guardado = async () => {
    await page.waitForTimeout(1300)
    return savedProject(page)
  }
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  const difere = (a, b) => Object.keys({ ...a, ...b }).filter((k) => !igual(a?.[k], b?.[k]))
  const escreve = (nome, dados) => {
    const f = join(OUT, nome)
    writeFileSync(f, JSON.stringify(dados))
    return f
  }
  const abrir = async (missionName, p) => {
    await modo(page, /^Área$/)
    await abrirNoPainel(page, 'missao')
    await abrirProjecto(page, escreve(`${missionName}.json`, { ...p, missionName }))
    // já gravado no browser com o nome dele
    await page.waitForFunction(
      (n) =>
        JSON.parse(localStorage.getItem('dji-mission-planner:project:v1') ?? '{}').missionName ===
        n,
      missionName,
      { timeout: 20000 },
    )
    return guardado()
  }
  const captura = async (n) => {
    await page.screenshot({ path: join(OUT, `modelos-modos-${n}.png`) })
    await page.setViewportSize({ width: 1024, height: 768 })
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(OUT, `modelos-modos-${n}-1024.png`) })
    await page.setViewportSize({ width: 1500, height: 950 })
  }
  // o cartão da aeronave de cada modo, a sua configuração e o que é do local
  const MODOS = [
    [
      'Face',
      'fachada-aeronave',
      'faceConfig',
      ['baseline', 'side', 'sideToConfirm', 'takeoffBaseId'],
    ],
    ['Órbita', 'orbita-aeronave', 'orbitConfig', ['poi', 'poiHeightM', 'takeoffBaseId']],
    ['Corredor', 'corredor-aeronave', 'corridorConfig', ['centreline']],
    ['Circular', 'circular-aeronave', 'circularConfig', ['angleDeg', 'enabled']],
  ]
  const irPara = async ([nome, cartao]) => {
    await modo(page, new RegExp(`^${nome}$`))
    await abrirNoPainel(page, cartao)
  }

  /* ---- o projecto de origem, com a altura e as sobreposições da Área ---- */
  const base = await guardado()
  const origem = await abrir('modelos-modos-origem', {
    ...base,
    drone: { aircraftId: 'M300RTK', payloadId: 'P1', rtk: false, payloadPositionIndex: 0 },
    battery: { batteryId: 'TB65', usefulMin: 21 },
    safety: { ...base.safety, finishAction: 'autoLand' },
    params: { ...base.params, altitude: 62, frontOverlap: 77, sideOverlap: 66 },
    faceConfig: {
      ...base.faceConfig,
      baseline: [toLL(700, 1000), toLL(1500, 1000)],
      side: 'right',
      heightM: 42,
      standoffM: 18,
      capture: 'multi',
      multiPitches: [-30, 10],
    },
    orbitConfig: { ...base.orbitConfig, poi: toLL(900, 900), poiHeightM: 22, radiusM: 35 },
    corridorConfig: {
      ...base.corridorConfig,
      centreline: [toLL(700, 700), toLL(1500, 900)],
      bufferM: 45,
      split: 'battery',
    },
    circularConfig: { ...base.circularConfig, angleDeg: 33, radiusM: 40, overlapPct: 35 },
  })
  for (const m of MODOS) {
    await irPara(m)
    await id('template-save').click()
    if (m[0] === 'Corredor') await captura('gravar')
    // o mesmo nome em todos os modos: são modelos diferentes
    await page.keyboard.type('Obra')
    await page.keyboard.press('Enter')
    await id('template-saved').waitFor({ timeout: 5000 })
  }

  /* ---- outro projecto: outra aeronave, outra geometria, as omissões ---- */
  const antes = await abrir('modelos-modos-destino', {
    ...base,
    faceConfig: { ...base.faceConfig, baseline: [toLL(800, 700), toLL(800, 1300)] },
    orbitConfig: { ...base.orbitConfig, poi: toLL(1200, 800), poiHeightM: 7 },
    corridorConfig: { ...base.corridorConfig, centreline: [toLL(900, 500), toLL(900, 1400)] },
    circularConfig: { ...base.circularConfig, angleDeg: 120, enabled: true },
  })
  for (const m of MODOS) {
    const [nome, cartao, chave, local] = m
    await irPara(m)
    const antesModo = await guardado()
    await id('template-menu').click()
    const lista = await id('template-apply').allInnerTexts()
    // o cartão da Face é baixo: o menu cabe nele, sem se cortar
    const fimMenu = await page.getByRole('menu').boundingBox()
    const fimCartao = await id(`card-${cartao}`).boundingBox()
    if (nome === 'Face') await captura('menu')
    await id('template-apply').first().click()
    await id('template-applied').waitFor({ timeout: 5000 })
    const depois = await guardado()
    await captura(cartao)
    const esperado = {
      ...origem[chave],
      ...Object.fromEntries(local.map((k) => [k, antes[chave][k]])),
      // as da Área de origem, como próprias
      ...(nome === 'Corredor' && {
        ownParams: true,
        altitude: 62,
        frontOverlap: 77,
        sideOverlap: 66,
      }),
      ...(nome === 'Circular' && { ownParams: true, altitude: 62, frontOverlap: 77 }),
    }
    check(
      `modelos, ${nome}: a lista só tem o deste modo, e noutro local dá os mesmos parâmetros`,
      lista.length === 1 &&
        fimMenu.y + fimMenu.height <= fimCartao.y + fimCartao.height &&
        difere(depois[chave], esperado).length === 0,
      `${lista.join(' / ').replace(/\n/g, ': ')} | ${difere(depois[chave], esperado)}`,
    )
    check(
      `modelos, ${nome}: muda a aeronave, a bateria e a segurança, e mais nada do projecto`,
      ['drone', 'battery', 'safety'].every((k) => igual(depois[k], origem[k])) &&
        difere(depois, antesModo).every((k) =>
          [chave, 'drone', 'battery', 'safety', 'wpmlVersion', 'wpmlChosen'].includes(k),
        ),
      difere(depois, antesModo).join(','),
    )
    // desfazer no próprio modo, com o botão, e de outro modo, com o Ctrl+Z
    await id('template-applied').getByRole('button', { name: 'Desfazer' }).click()
    const botao = await guardado()
    await id('template-menu').click()
    await id('template-apply').first().click()
    await page.waitForTimeout(300)
    const outro = nome === 'Face' ? /^Geofísica$/ : /^Área$/
    await modo(page, outro)
    await page.waitForTimeout(300)
    await undo(page)
    const doOutro = await guardado()
    check(
      `modelos, ${nome}: desfeito no modo e a partir de outro, repõe tudo e volta ao modo`,
      igual(botao, antesModo) &&
        // a Geofísica, visitada, fica na memória
        difere(doOutro, antesModo).every((k) => k === 'modeMemory' && nome === 'Face') &&
        (await id(`card-${cartao}`).isVisible()),
      `${difere(botao, antesModo)} | ${difere(doOutro, antesModo)}`,
    )
  }

  // o que se mudou na Área depois de aplicar não se perde ao desfazer
  await irPara(MODOS[0])
  await id('template-menu').click()
  await id('template-apply').first().click()
  await modo(page, /^Área$/)
  await configure(page, { split: 'Quadrícula' })
  await undo(page)
  const comDivisao = await guardado()
  check(
    'modelos, Face: desfazer não mexe na divisão da Área mudada entretanto',
    comDivisao.split.mode === 'tiles' && igual(comDivisao.faceConfig, antes.faceConfig),
    comDivisao.split.mode,
  )

  /* ---- o ficheiro com todos os modos, e um modo que esta versão não tem ---- */
  await irPara(MODOS[1])
  await id('template-menu').click()
  await id('template-manage').click()
  const ficheiro = await panelExport(
    page,
    id('template-manager').getByRole('button', { name: 'Exportar todos (4)' }),
    join(OUT, 'modelos-modos.json'),
  )
  const json = JSON.parse(readFileSync(ficheiro, 'utf8'))
  await id('template-manager').getByRole('button', { name: 'Apagar o modelo Obra' }).click()
  await id('template-manager').getByRole('button', { name: 'Apagar', exact: true }).click()
  await id('template-file').setInputFiles(ficheiro)
  await id('template-imported').waitFor({ timeout: 5000 })
  const importado = await id('template-imported').innerText()
  const face = json.templates.find((x) => x.mode === 'face')
  await id('template-file').setInputFiles(
    escreve('modelos-modos-outros.json', {
      ...json,
      templates: [
        { ...face, name: 'Muro' },
        { ...face, mode: 'espiral' },
        { ...face, drone: { aircraftId: 'M300RTK', payloadId: 'R3' } },
      ],
    }),
  )
  await page.waitForTimeout(400)
  const recusas = await id('template-imported').innerText()
  await captura('importado')
  check(
    'modelos: o ficheiro leva os quatro modos sem nada do local, e importa-se',
    json.version === 2 &&
      json.templates.map((x) => x.mode).join() === 'face,orbit,corridor,circular' &&
      !/baseline|"side"|"poi|centreline|angleDeg|takeoffBaseId/.test(JSON.stringify(json)) &&
      /importados: 1\. Já existiam, iguais: 3/.test(importado),
    importado,
  )
  check(
    'modelos: um modo desconhecido e um sensor da Geofísica recusam-se com a razão',
    /De outros modos: Face 1/.test(recusas) &&
      /modo «espiral»/.test(recusas) &&
      /«R3» só se voa na Geofísica/.test(recusas),
    recusas,
  )
  check('modelos dos outros modos: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
