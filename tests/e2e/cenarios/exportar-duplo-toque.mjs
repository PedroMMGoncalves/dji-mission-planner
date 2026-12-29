import { check, scenario } from '../apoio/contas.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirProjecto, ficheiro, projectoComVoos } from '../apoio/persistencia.mjs'

// Cada toque a mais no botão de exportar descarregava outra vez o mesmo ficheiro.
scenario('exportar-duplo-toque', async () => {
  const { page, errors } = await openMission({})
  await abrirProjecto(page, ficheiro('duplo.json', projectoComVoos('duplo')))
  const botao = page.getByTestId('export-main')
  await page.getByTestId('day-open').waitFor({ timeout: 30000 })
  await page.waitForFunction(
    () => !document.querySelector('[data-testid="export-main"]')?.disabled,
    null,
    { timeout: 30000 },
  )
  const nomes = []
  page.on('download', (d) => nomes.push(d.suggestedFilename()))
  // os toques saem do relógio da página: mandados daqui, com a máquina carregada chegavam mais
  // de um segundo depois do ficheiro, e aí exportar outra vez é o que se quer
  await botao.evaluate(async (b) => {
    for (let i = 0; i < 4; i++) {
      b.click()
      await new Promise((r) => setTimeout(r, 40))
    }
  })
  await page.waitForTimeout(3000)
  check('quatro toques seguidos: um ficheiro', nomes.length === 1, nomes.join(', '))
  const outro = page.waitForEvent('download', { timeout: 15000 }).catch(() => null)
  await botao.click()
  await outro
  check('passado um segundo, exporta outra vez', nomes.length === 2, nomes.join(', '))

  // o polígono da área: o menu diz que as zonas não vão
  await page
    .locator('#export-menu, [aria-label="Outras exportações"]')
    .first()
    .waitFor({ timeout: 100 })
    .catch(() => {})
  await page.getByRole('button', { name: /Outras exportações|Mais exportações/ }).click()
  const item = page.getByTestId('header-export-area-polygon')
  check(
    'o menu diz que o polígono da área vai sem as zonas',
    /as zonas não vão no ficheiro/.test(await item.innerText()),
    await item.innerText(),
  )
  check('sem erros na consola', errors.length === 0, errors.join(' | '))
  await page.close()
})
