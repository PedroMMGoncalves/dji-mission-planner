import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportKmz, panelExport } from '../apoio/exportar.mjs'
import { esperaPasso, lerGuia, sobrepoe } from '../apoio/guia.mjs'
import { clickMapCentro } from '../apoio/mapa.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, modo } from '../apoio/painel.mjs'
import { comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

/* ---- os «Primeiros passos» na Face, Órbita, Corredor e Circular (#167) --- */
// Do mapa vazio ao KMZ só pelos botões do guia (e o de exportar, para onde
// ele manda). O cartão não tapa o painel nem os controlos do mapa e sai
// enquanto se desenha; um valor por omissão por confirmar não tem visto; e
// o visto de exportar é da missão como está.
for (const [modoGuia, viewport] of [
  ['face', { width: 1500, height: 950 }],
  ['orbita', { width: 1500, height: 950 }],
  ['corredor', { width: 1500, height: 950 }],
  ['circular', { width: 1500, height: 950 }],
  ['face', { width: 1024, height: 768 }],
  ['orbita', { width: 1024, height: 768 }],
  ['corredor', { width: 1024, height: 768 }],
  ['circular', { width: 1024, height: 768 }],
]) {
  const nome = `guia-${modoGuia}-${viewport.width}`
  const caso = {
    face: {
      separador: /^Face$/,
      passos: 'foot,faceParams,clearance,takeoff,export',
      primeiro: 'foot',
      pontos: [
        [-60, 60],
        [60, 60],
      ],
      seccao: 'fachada-2',
      campo: /Afastamento|Standoff/,
    },
    orbita: {
      separador: /^(Órbita|Orbit)$/,
      passos: 'poi,orbitParams,takeoff,export',
      primeiro: 'poi',
      pontos: [[0, 60]],
      seccao: 'orbita-3',
      campo: /^Raio|^Radius/,
    },
    corredor: {
      separador: /^(Corredor|Corridor)$/,
      passos: 'axis,terrain,parameters,base,export',
      primeiro: 'axis',
      pontos: [
        [-90, 60],
        [0, 30],
        [90, 70],
      ],
      seccao: 'corredor-2',
      campo: /^Velocidade|^Speed/,
    },
    circular: {
      separador: /^Circular$/,
      passos: 'area,terrain,circles,base,export',
      primeiro: 'area',
      pontos: [
        [-90, -20],
        [90, -20],
        [90, 130],
        [-90, 130],
      ],
      seccao: 'circular-2',
      campo: /^Raio|^Radius/,
    },
  }[modoGuia]
  scenario(nome, async () => {
    const { page, errors } = await openMission({ viewport })
    await modo(page, caso.separador)
    // o mapa abre à escala do país: aproxima-se até se ver o sítio
    for (let i = 0; i < 9; i += 1) {
      await page.locator('.leaflet-control-zoom-in').click()
      await page.waitForTimeout(350)
    }
    const passo = (k) => page.getByTestId(`first-steps-${k}`)
    const abrirLista = async () => {
      const seta = passo('expand')
      if ((await seta.getAttribute('aria-expanded')) !== 'true') await seta.click()
    }
    const vazio = await lerGuia(page)
    // sem o elemento (a legenda, com o mapa vazio) não há caixa, nem se espera
    const caixa = async (sel) =>
      (await page.locator(sel).count()) > 0 ? page.locator(sel).first().boundingBox() : null
    const cartao = await caixa('[data-testid="first-steps"]')
    const tapa = {
      painel: sobrepoe(cartao, await caixa('#mode-panel')),
      zoom: sobrepoe(cartao, await caixa('.leaflet-control-zoom')),
      camadas: sobrepoe(cartao, await caixa('.leaflet-control-layers')),
      legenda: sobrepoe(cartao, await caixa('[data-testid="map-legend"]')),
    }
    check(
      `${nome}: no mapa vazio, os passos do modo, sem tapar o painel nem os controlos do mapa`,
      vazio.passos.map((p) => p.passo).join() === caso.passos &&
        vazio.actual === caso.primeiro &&
        vazio.feitos.length === 0 &&
        Object.values(tapa).every((v) => v === 0),
      `${vazio.txt}; ${JSON.stringify(tapa)}`,
    )
    await page.screenshot({ path: join(OUT, `${nome}-vazio.png`) })
    // 1. a geometria, pelo botão do cartão, que sai da frente
    await passo(caso.primeiro).click()
    const aDesenhar = await page.getByTestId('first-steps').count()
    await page.keyboard.press('Escape')
    const voltou = await page.getByTestId('first-steps').isVisible()
    check(
      `${nome}: a desenhar, o guia não está no mapa; Esc cancela e ele volta`,
      aDesenhar === 0 && voltou,
    )
    await passo(caso.primeiro).click()
    for (const [dx, dy] of caso.pontos) await clickMapCentro(page, dx, dy)
    if (caso.pontos.length > 1) {
      const [dx, dy] = caso.pontos.at(-1)
      const m = await caixa('.leaflet-container')
      await page.mouse.dblclick(m.x + m.width / 2 + dx, m.y + m.height / 2 + dy)
    }
    // 2. o que fica até exportar, em cada modo
    if (modoGuia === 'face') {
      await esperaPasso(page, 'faceParams')
      await passo('faceParams-read').click()
      const pede = await lerGuia(page)
      await page.waitForTimeout(400)
      await page.screenshot({ path: join(OUT, `${nome}-confirmar.png`) })
      check(
        `${nome}: o lado do voo e a descolagem por omissão estão por confirmar, sem visto`,
        pede.feitos.join() === 'foot' &&
          pede.nota('faceParams') === 'confirm' &&
          pede.nota('takeoff') === 'confirm',
        pede.txt,
      )
      await passo('faceParams').click()
      await esperaPasso(page, 'clearance')
      await passo('clearance-skip').click()
      await esperaPasso(page, 'takeoff')
      await passo('takeoff-skip').click()
    } else if (modoGuia === 'orbita') {
      await esperaPasso(page, 'orbitParams')
      await passo('orbitParams-read').click()
      const pede = await lerGuia(page)
      await page.waitForTimeout(400)
      await page.screenshot({ path: join(OUT, `${nome}-confirmar.png`) })
      check(
        `${nome}: o alvo a 0 m está por confirmar, sem visto`,
        pede.feitos.join() === 'poi' && pede.nota('orbitParams') === 'confirm',
        pede.txt,
      )
      await passo('orbitParams').click()
      await esperaPasso(page, 'takeoff')
      // a base marcada pelo guia fica a ser a da descolagem
      await passo('takeoff').click()
      const dica = await page.getByTestId('first-steps-picking').isVisible()
      await clickMapCentro(page, -120, 100)
      await esperaPasso(page, 'export')
      await abrirNoPainel(page, 'orbita-seguranca')
      const escolhida = await page
        .getByTestId('orbit-takeoff-select')
        .evaluate((s) => s.options[s.selectedIndex].text)
      const g = await lerGuia(page)
      check(
        `${nome}: a base marcada pelo guia fica escolhida na descolagem`,
        dica && g.nota('takeoff') === 'onBase' && /base A/i.test(escolhida),
        `${escolhida}; ${g.txt}`,
      )
    } else {
      await esperaPasso(page, 'base')
      if (modoGuia === 'circular') {
        // círculos a mais: não há plano, e o passo diz quantos são
        await abrirNoPainel(page, caso.seccao)
        const raio = page.locator('label', { hasText: caso.campo }).locator('input').first()
        const antes = await raio.inputValue()
        await raio.fill('6')
        await raio.press('Tab')
        await esperaPasso(page, 'circles')
        const muitos = await lerGuia(page)
        await abrirLista()
        const txt = await page.getByTestId('first-steps').innerText()
        check(
          `${nome}: com círculos a mais o passo dos círculos não está feito e diz quantos`,
          muitos.nota('circles') === 'tooMany' &&
            muitos.feitos.join() === 'area,terrain' &&
            /pede \d+ círculos, e o máximo é 400/.test(txt),
          muitos.txt,
        )
        await raio.fill(antes)
        await raio.press('Tab')
        await esperaPasso(page, 'base')
        await passo('base-skip').click()
      } else {
        await passo('base').click()
        await clickMapCentro(page, -120, 110)
      }
    }
    await esperaPasso(page, 'export')
    await exportReady(page)
    await abrirLista()
    await page.waitForTimeout(500)
    const pronto = await lerGuia(page)
    await page.screenshot({ path: join(OUT, `${nome}-aberto.png`) })
    await passo('expand').click()
    check(`${nome}: o exportar está pronto`, pronto.nota('export') === 'ready', pronto.txt)
    // 3. exportar, mudar a missão e repô-la
    await exportKmz(page, join(OUT, `${nome}.kmz`))
    await esperaPasso(page, 'finished')
    await page.screenshot({ path: join(OUT, `${nome}-fim.png`) })
    await abrirNoPainel(page, caso.seccao)
    const campo = page.locator('label', { hasText: caso.campo }).locator('input').first()
    const valor = await campo.inputValue()
    await campo.fill(String(Number(valor) + 5))
    await campo.press('Tab')
    await esperaPasso(page, 'export')
    await campo.fill(valor)
    await campo.press('Tab')
    await esperaPasso(page, 'finished')
    check(`${nome}: mudar a missão tira o visto do exportar, repô-la devolve-o`, true)
    if (modoGuia === 'face') {
      // o outro lado é outra missão; escolhê-lo é confirmá-lo
      await abrirNoPainel(page, 'fachada-1')
      await page.getByTestId('face-side').getByText('Direita').click()
      await esperaPasso(page, 'export')
      check(
        `${nome}: trocar o lado do voo confirma-o, e a missão fica por exportar`,
        (await lerGuia(page)).nota('faceParams') === 'done',
      )
    }
    if (modoGuia === 'orbita') {
      // um KMZ por nível também é a missão inteira
      await abrirNoPainel(page, 'orbita-3')
      await campo.fill(String(Number(valor) + 5))
      await campo.press('Tab')
      await esperaPasso(page, 'export')
      await abrirNoPainel(page, 'orbita-5')
      await panelExport(page, /um KMZ por nível/, join(OUT, `${nome}-niveis.zip`))
      await esperaPasso(page, 'finished')
      check(`${nome}: exportar um KMZ por nível conta como a missão exportada`, true)
    }
    check(`${nome}: sem erros de página`, errors.length === 0, errors.join(' | '))
    await page.close()
    return { page }
  })
}

// A folga da face pelo guia: o relevo local importa-se do próprio passo,
// recortado para a face, sem passar pela Área.
scenario('guia-face-folga', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    {
      missionMode: 'face',
      faceConfig: { baseline: [toLL(800, 800), toLL(880, 800)], heightM: 20, standoffM: 15 },
    },
  )
  await esperaPasso(page, 'faceParams')
  await page.getByTestId('first-steps-faceParams-read').click()
  await page.getByTestId('first-steps-faceParams').click()
  await esperaPasso(page, 'clearance')
  const antes = await lerGuia(page)
  await page.getByTestId('first-steps-dem').setInputFiles(fx.dem)
  await page
    .locator(
      '[data-step="clearance"]:is([data-note="done"], [data-note="short"], [data-note="outside"])',
    )
    .waitFor({ timeout: 20000 })
  const depois = await lerGuia(page)
  await page.screenshot({ path: join(OUT, 'guia-face-folga.png') })
  // o que o passo diz é o que o painel mediu
  await abrirNoPainel(page, 'fachada-2')
  const txt = await page.getByTestId('card-fachada-2').innerText()
  const boa = /Folga verificada/.test(txt)
  const curta = /Folga abaixo de/.test(txt)
  check(
    'guia da face: o relevo importado no passo da folga mede-a, e o visto é o do painel',
    antes.nota('clearance') === 'todo' &&
      boa !== curta &&
      depois.nota('clearance') === (boa ? 'done' : 'short'),
    depois.txt,
  )
  check('guia da face: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
