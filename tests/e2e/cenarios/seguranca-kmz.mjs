import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportKmz, HEADER_EXPORT, rotuloCondiz } from '../apoio/exportar.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, configure, modo, revelar } from '../apoio/painel.mjs'
import { readRoutes } from '../kmz.mjs'

/* ---- acções de segurança no KMZ ---------------------------------------- */
const accoes = (wpml) =>
  ['finishAction', 'exitOnRCLost', 'executeRCLostAction'].map(
    (k) => new RegExp(`<wpml:${k}>([^<]*)</wpml:${k}>`).exec(wpml)?.[1],
  )
scenario('accoes-seguranca-kmz', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await configure(page, { tf: true })
  await exportReady(page)
  const fim = page.getByTestId('safety-finish')
  const sinal = page.getByTestId('safety-rc-lost')
  const accao = page.getByTestId('safety-rc-action')
  // a caixa das acções de segurança, aberta, na secção «Bases e segurança»
  await revelar(page, page.getByTestId('safety-actions'))
  check(
    'segurança: no cartão «Bases e segurança», com as omissões (RTH; interromper e RTH)',
    (await page.getByTestId('card-bases').getByTestId('safety-actions').isVisible()) &&
      (await fim.inputValue()) === 'goHome' &&
      (await sinal.inputValue()) === 'executeLostAction' &&
      (await accao.inputValue()) === 'goBack',
  )
  let [r] = await readRoutes(await exportKmz(page, join(OUT, 'seguranca-omissao.kmz')))
  check(
    'segurança: por omissão o KMZ leva goHome, executeLostAction, goBack',
    JSON.stringify(accoes(r.wpml)) === JSON.stringify(['goHome', 'executeLostAction', 'goBack']),
    accoes(r.wpml).join(','),
  )
  // a altura de regresso e a subida de descolagem escritas no KMZ estão no
  // cartão 5, iguais às do ficheiro (M3-U3)
  const rthTxt = await page.getByTestId('card-bases').getByTestId('safety-rth').innerText()
  const rthKmz = Number(/<wpml:globalRTHHeight>([\d.]+)</.exec(r.wpml)?.[1])
  const subidaKmz = Number(/<wpml:takeOffSecurityHeight>([\d.]+)</.exec(r.wpml)?.[1])
  const mRth = /RTH\): (\d+) m/.exec(rthTxt)
  const mSubida = /descolagem: (\d+) m|safety height: (\d+) m/.exec(rthTxt)
  check(
    'segurança: o cartão 5 diz o RTH e a subida de descolagem do KMZ',
    Boolean(mRth) &&
      Number(mRth[1]) === rthKmz &&
      Number(mSubida?.[1] ?? mSubida?.[2]) === subidaKmz,
    `${rthTxt.replace(/\s+/g, ' ').slice(0, 120)} | KMZ ${rthKmz} / ${subidaKmz}`,
  )
  await fim.selectOption('autoLand')
  await accao.selectOption('hover')
  await page.waitForTimeout(400)
  ;[r] = await readRoutes(await exportKmz(page, join(OUT, 'seguranca-aterrar.kmz')))
  check(
    'segurança: aterrar no fim e pairar sem sinal mudam o KMZ',
    JSON.stringify(accoes(r.wpml)) === JSON.stringify(['autoLand', 'executeLostAction', 'hover']),
    accoes(r.wpml).join(','),
  )
  await sinal.selectOption('goContinue')
  await page.waitForTimeout(400)
  check(
    'segurança: com «Continuar a missão» a acção ao interromper fica desligada',
    await accao.isDisabled(),
  )
  // o botão do cartão «Resumo e exportar» é a mesma exportação do cabeçalho
  await abrirNoPainel(page, 'resumo')
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    page.getByTestId('summary-export-mission').click(),
  ])
  await dl.saveAs(join(OUT, 'seguranca-continuar.kmz'))
  check(
    'cartão 7: o botão da missão tem o nome do cabeçalho, com um voo, e sai um KMZ',
    HEADER_EXPORT.test(await page.getByTestId('summary-export-mission').innerText()) &&
      (await rotuloCondiz(page.getByTestId('summary-export-mission'), dl.suggestedFilename())),
    `${(await page.getByTestId('summary-export-mission').innerText()).trim()} → ${dl.suggestedFilename()}`,
  )
  ;[r] = await readRoutes(join(OUT, 'seguranca-continuar.kmz'))
  check(
    'segurança: «Continuar a missão» sai no KMZ (exportado no cartão «Resumo e exportar»)',
    JSON.stringify(accoes(r.wpml)) === JSON.stringify(['autoLand', 'goContinue', 'hover']),
    accoes(r.wpml).join(','),
  )
  await page.waitForTimeout(800)
  const saved = JSON.parse(
    (await page.evaluate(() => localStorage.getItem('dji-mission-planner:project:v1'))) ?? 'null',
  )
  check(
    'segurança: as acções ficam no projecto',
    JSON.stringify(saved?.safety) ===
      JSON.stringify({
        finishAction: 'autoLand',
        exitOnRCLost: 'goContinue',
        executeRCLostAction: 'hover',
      }),
    JSON.stringify(saved?.safety),
  )
  // os outros modos mostram o mesmo cartão, com a mesma escolha
  await modo(page, /^Corredor$|^Corridor$/)
  check(
    'segurança: o corredor tem o cartão das acções, com a mesma escolha',
    (await page.getByTestId('card-corredor-seguranca').isVisible()) &&
      (await page.getByTestId('safety-finish').inputValue()) === 'autoLand' &&
      (await page.getByTestId('safety-rc-lost').inputValue()) === 'goContinue',
  )
  await modo(page, /^Área$|^Area$/)
  // a checklist de campo diz quais são
  await page.getByRole('button', { name: /Checklist de campo|Field checklist/ }).click()
  const chk = await page.getByTestId('checklist-safety').innerText()
  // em linhas «rótulo … valor»: «Regresso (RTH)  136 m acima da descolagem»
  check(
    'segurança: a checklist diz o RTH do KMZ',
    (await page.getByTestId('checklist-rth').count()) === 1 &&
      new RegExp(`RTH\\)\\s+${rthKmz} m`).test(chk),
    chk.replace(/\s+/g, ' ').slice(0, 160),
  )
  check(
    'segurança: a checklist de campo diz as acções escritas no KMZ',
    /Aterrar no local/.test(chk) && /Continuar a missão até ao fim/.test(chk),
    chk.replace(/\s+/g, ' ').slice(0, 200),
  )
  check('segurança: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// Alturas de segurança escritas pelo piloto: a subida de descolagem e o RTH
// saem no KMZ e no cartão; vazias, voltam às automáticas. Escritas tecla a
// tecla e devagar, como no campo: «150» não pode passar pelo mínimo (20 m)
// a meio da escrita (o campo levava cada tecla ao limite e dava 205).
scenario('alturas-seguranca-kmz', async () => {
  // relevo global plano: com o MDT de colinas, a grelha sem seguir terreno bloqueia
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await exportReady(page)
  const alturas = (wpml) => ({
    rth: Number(/<wpml:globalRTHHeight>([\d.]+)</.exec(wpml)?.[1]),
    subida: Number(/<wpml:takeOffSecurityHeight>([\d.]+)</.exec(wpml)?.[1]),
  })
  let [r] = await readRoutes(await exportKmz(page, join(OUT, 'alturas-auto.kmz')))
  const auto = alturas(r.wpml)
  const subida = page.getByTestId('safety-takeoff-height')
  const rth = page.getByTestId('safety-rth-height')
  // na caixa das acções de segurança, na secção «Bases e segurança»
  await revelar(page, rth)
  await rth.click()
  await rth.pressSequentially('150', { delay: 450 })
  await subida.click()
  await subida.pressSequentially('45', { delay: 450 })
  await subida.press('Tab')
  await page.waitForTimeout(500)
  ;[r] = await readRoutes(await exportKmz(page, join(OUT, 'alturas-escritas.kmz')))
  const escritas = alturas(r.wpml)
  const cartao = await page.getByTestId('card-bases').getByTestId('safety-rth').innerText()
  check(
    'segurança: as alturas escritas (45 e 150 m) saem no KMZ e no cartão',
    escritas.subida === 45 &&
      escritas.rth === 150 &&
      /RTH\): 150 m/.test(cartao) &&
      /(descolagem|safety height): 45 m/.test(cartao),
    `KMZ ${escritas.subida} / ${escritas.rth} · ${cartao.replace(/\s+/g, ' ').slice(0, 120)}`,
  )
  await rth.fill('')
  await rth.press('Tab')
  await subida.fill('')
  await subida.press('Tab')
  await page.waitForTimeout(500)
  ;[r] = await readRoutes(await exportKmz(page, join(OUT, 'alturas-repostas.kmz')))
  const repostas = alturas(r.wpml)
  check(
    'segurança: com os campos vazios, as alturas voltam às automáticas',
    repostas.rth === auto.rth && repostas.subida === auto.subida,
    `${repostas.subida} / ${repostas.rth} (automáticas ${auto.subida} / ${auto.rth})`,
  )
  check('alturas de segurança: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
