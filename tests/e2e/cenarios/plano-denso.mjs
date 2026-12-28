import { check, scenario } from '../apoio/contas.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { toLL } from '../fixtures.mjs'
import { abrirProjecto, ficheiro, projectoComVoos } from '../apoio/persistencia.mjs'

// 2000 ha com linhas a 5 m são mais de 2000 voos: a página parava 18 s, sem aviso. Pergunta-se
// antes, com os números, e o que está aberto continua a responder.
scenario('plano-denso', async () => {
  const { page, errors } = await openMission({ dem: false })
  const p = projectoComVoos('denso')
  const mag = {
    ...p,
    drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
    params: { ...p.params, altitude: 40, speed: 8, manualSpacing: 5 },
    split: { mode: 'blocks' },
    ring: [toLL(0, 0), toLL(5000, 0), toLL(5000, 4000), toLL(0, 4000)],
  }
  const t0 = Date.now()
  await abrirProjecto(page, ficheiro('denso.json', mag))
  const aviso = page.getByTestId('dense-plan')
  await aviso.waitFor({ timeout: 15000 })
  // o tempo que a página leva a responder depois do aviso
  await page.evaluate(() => 1)
  const texto = await aviso.innerText()
  const ms = Date.now() - t0
  const voos = Number(/cerca de ([\d\s]+) voos/.exec(texto)?.[1].replace(/\D/g, ''))
  check(
    'o aviso diz quantos voos daria, sem a página parar',
    voos > 1000 && ms < 5000,
    `${ms} ms: ${texto.replace(/\s+/g, ' ')}`,
  )
  await page.screenshot({ path: ficheiro('denso.png', '') })
  check('sem plano não se exporta', (await page.getByTestId('export-main').isDisabled()) === true)

  // um que ainda se faz depressa, para o botão
  await abrirProjecto(
    page,
    ficheiro('denso-b.json', {
      ...mag,
      params: { ...mag.params, manualSpacing: 10 },
      ring: [toLL(0, 0), toLL(3500, 0), toLL(3500, 3500), toLL(0, 3500)],
    }),
  )
  await page.waitForTimeout(800)
  const pedidos = Number(
    /cerca de ([\d\s]+) voos/.exec(await aviso.innerText())?.[1].replace(/\D/g, ''),
  )
  await page.getByTestId('dense-go').click()
  await aviso.waitFor({ state: 'detached', timeout: 60000 })
  await page.getByTestId('day-open').waitFor({ timeout: 60000 })
  const saem = Number(
    /([\d\s]+) voos/.exec(await page.getByTestId('day-open').innerText())?.[1].replace(/\D/g, ''),
  )
  check(
    '«Calcular mesmo assim» calcula-o, com os voos da ordem dos que disse',
    saem > pedidos / 2 && saem < pedidos * 2,
    `${pedidos} ditos, ${saem} no plano`,
  )
  check('sem erros na consola', errors.length === 0, errors.join(' | '))
  await page.close()
})
