import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportReady } from '../apoio/pagina.mjs'
import {
  abrirNoPainel,
  escolherDivisao,
  opcaoDivisao,
  openDrawer,
  outraDivisao,
} from '../apoio/painel.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'

// O cartão 4 com três botões: «Outra» abre a lista das outras divisões sem mudar nada até se
// escolher uma; a bateria e o resultado ficam à vista, e a lista dos voos e a comparação
// fechadas. Igual com o magnetómetro, a câmara e o LiDAR.
const SENSORES = [
  {
    nome: 'magnetometro',
    drone: { aircraftId: 'M400', payloadId: 'R3' },
    params: { altitude: 100, manualSpacing: 50, magCalibration: false },
    lista: ['Blocos personalizados', 'Linhas inteiras', 'Faixas', 'Quadrícula'],
    comparadas: 'lines,battery',
  },
  {
    nome: 'camara',
    drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
    params: { altitude: 80 },
    lista: ['Linhas inteiras', 'Faixas', 'Quadrícula'],
    comparadas: 'lines,battery',
  },
  {
    nome: 'lidar',
    drone: { aircraftId: 'M400', payloadId: 'L3' },
    params: { altitude: 80 },
    lista: ['Linhas inteiras', 'Faixas', 'Quadrícula'],
    comparadas: 'lines,battery',
  },
]

for (const s of SENSORES)
  scenario(`divisao-tres-botoes-${s.nome}`, async () => {
    const { page, errors } = await comProjecto(
      { area: fx.rect, dem: false },
      {
        drone: s.drone,
        params: s.params,
        split: { mode: 'battery', mosaic: 4 },
        terrainFollow: { enabled: true, tolerance: 5 },
      },
    )
    const mag = s.nome === 'magnetometro'
    const cartao = page.getByTestId('card-divisao')
    const outra = outraDivisao(page)
    const lista = page.getByTestId('split-other-modes')
    const modo = async () => (await savedProject(page)).split.mode
    const minutos = async () => (await page.getByTestId('split-minutes').innerText()).trim()
    const espera = async () => {
      await page.waitForTimeout(900)
      await exportReady(page).catch(() => {})
    }
    const fotografar = async (estado) => {
      for (const [w, h] of [
        [1280, 1400],
        [400, 1600],
        [360, 1600],
      ]) {
        await page.setViewportSize({ width: w, height: h })
        await page.waitForTimeout(300)
        // nada sai do cartão, e nenhum botão corta o seu texto
        const fora = await cartao.evaluate((c) =>
          [...c.querySelectorAll('button, input, select, label, p')]
            .filter((e) => {
              if (!e.offsetParent) return false
              const r = e.getBoundingClientRect()
              const k = c.getBoundingClientRect()
              return (
                r.left < k.left ||
                r.right > k.right ||
                (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 1)
              )
            })
            .map((e) => e.textContent.trim() || e.tagName),
        )
        check(`${s.nome}, ${estado}, ${w} px: nada transborda`, !fora.length, fora.join(' | '))
        if (w !== 360)
          await cartao.screenshot({ path: join(OUT, `divisao-${s.nome}-${estado}-${w}.png`) })
      }
      await page.setViewportSize({ width: 1500, height: 950 })
      await page.waitForTimeout(200)
    }

    await abrirNoPainel(page, 'divisao')
    await espera()
    /* ---- «Bateria» ---- */
    const daBateria = await minutos()
    check(
      `${s.nome}: em «Bateria», os voos e os minutos; «ligados entre si» só com o magnetómetro`,
      /^\d+ voos/.test(await page.getByTestId('split-batteries').innerText()) &&
        /^\d+( a \d+)? min por voo/.test(daBateria) &&
        /, ligados entre si$/.test(daBateria) === mag,
      daBateria,
    )
    check(
      `${s.nome}: a lista das outras divisões, a dos voos e a comparação vêm fechadas`,
      !(await lista.isVisible()) &&
        !(await page.getByTestId('block-row').first().isVisible()) &&
        (await page.getByTestId('split-comparison').count()) === 0,
    )
    await fotografar('bateria')

    /* ---- «Outra», por escolher ---- */
    const voos = await page.getByTestId('block-row').count()
    await outra.click()
    await page.waitForTimeout(700)
    check(
      `${s.nome}: «Outra» abre a lista e não muda a divisão`,
      (await lista.isVisible()) &&
        (await modo()) === 'battery' &&
        (await page.getByTestId('block-row').count()) === voos &&
        (await outra.innerText()).trim() === 'Outra' &&
        (await outra.getAttribute('aria-pressed')) === 'false' &&
        (await outra.getAttribute('aria-expanded')) === 'true' &&
        (await lista.locator('input:checked').count()) === 0 &&
        (await page.getByTestId('mission-battery').isVisible()) &&
        (await page.getByTestId('mission-useful').isVisible()),
    )
    const nomes = await lista
      .locator('label > span > span:first-child')
      .evaluateAll((els) => els.map((e) => e.textContent.trim()))
    check(
      `${s.nome}: a lista tem as divisões do sensor`,
      nomes.join() === s.lista.join(),
      nomes.join(),
    )
    await fotografar('outra-por-escolher')
    await opcaoDivisao(page, 'Bateria').click()
    check(`${s.nome}: «Bateria» volta a fechar a lista`, !(await lista.isVisible()))

    /* ---- uma da lista ---- */
    await escolherDivisao(page, 'Linhas')
    await espera()
    check(
      `${s.nome}: escolhida, o botão diz qual e fica marcado, com a lista aberta`,
      (await modo()) === 'lines' &&
        (await outra.innerText()).trim() === 'Outra: Linhas inteiras' &&
        (await outra.getAttribute('aria-pressed')) === 'true' &&
        (await lista.isVisible()) &&
        (await opcaoDivisao(page, 'Linhas').isChecked()),
    )
    await fotografar('outra-linhas')
    await escolherDivisao(page, 'Faixas')
    await page.waitForTimeout(900)
    check(
      `${s.nome}: os campos da divisão escolhida ficam por baixo da lista`,
      await cartao.getByText('Área máx. por bloco').isVisible(),
    )
    // um projecto gravado assim abre assim
    await savedProject(page)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.getByTestId('preflight-pill').waitFor({ state: 'attached', timeout: 20000 })
    await abrirNoPainel(page, 'divisao')
    check(
      `${s.nome}: reaberto, o projecto mostra a divisão que tinha`,
      (await outra.innerText()).trim() === 'Outra: Faixas' &&
        (await opcaoDivisao(page, 'Faixas').isChecked()) &&
        (await modo()) === 'area',
    )

    /* ---- «Voo único» ---- */
    await escolherDivisao(page, 'Voo único')
    await espera()
    check(
      `${s.nome}: «Voo único» diz que a missão não cabe na bateria, sem voos inventados`,
      (await modo()) === 'none' &&
        /^1 voo\n/.test(await page.getByTestId('split-batteries').innerText()) &&
        /^\d+ min$/.test(await minutos()) &&
        /^A missão excede os [\d.]+ min de tempo útil da bateria\.$/.test(
          await page.getByTestId('split-over').innerText(),
        ) &&
        !(await lista.isVisible()),
      await page.getByTestId('split-batteries').innerText(),
    )
    await fotografar('voo-unico')

    /* ---- a comparação e as células ---- */
    await escolherDivisao(page, 'Bateria')
    await espera()
    await page.getByTestId('split-compare-box').locator('h4 > button').click()
    await page
      .locator('[data-testid="split-comparison"][aria-busy="false"]')
      .waitFor({ timeout: 60000 })
    const comparadas = () =>
      page.getByTestId('split-option').evaluateAll((els) => els.map((e) => e.dataset.mode).join())
    check(
      `${s.nome}: a comparação não repete a mesma divisão`,
      (await comparadas()) === s.comparadas,
      await comparadas(),
    )
    if (mag) {
      await escolherDivisao(page, 'Blocos')
      await espera()
      check(
        `${s.nome}: com «Blocos» em uso, a comparação mostra-os`,
        (await comparadas()) === 'lines,blocks,battery',
        await comparadas(),
      )
    }
    await escolherDivisao(page, 'Quadrícula')
    await espera()
    const aviso = page.getByTestId('split-cells-off')
    const semAviso = (await aviso.count()) === 0 && !/ligados/.test(await minutos())
    const p = await savedProject(page)
    check(`${s.nome}: em quadrados, sem células desligadas não há aviso`, semAviso, p.split.mode)
    check(`${s.nome}: a gaveta das células continua a abrir`, await openDrawer(page, 'divisao'))
    check(`${s.nome}: sem erros de página`, errors.length === 0, errors.join(' | '))
    await page.close()
    return { page }
  })
