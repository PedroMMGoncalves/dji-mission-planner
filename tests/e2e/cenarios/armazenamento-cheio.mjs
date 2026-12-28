import { readFileSync } from 'node:fs'
import { check, scenario } from '../apoio/contas.mjs'
import { openMission } from '../apoio/pagina.mjs'
import {
  abrirChecklist,
  abrirProjecto,
  ficheiro,
  marcarVoos,
  projectoComVoos,
  voltarAoPlaneador,
} from '../apoio/persistencia.mjs'

// Com o armazenamento do browser cheio, só um «não gravado» pequeno no cabeçalho o dizia, e os
// voos marcados perdiam-se ao fechar sem nenhum aviso.
scenario('armazenamento-cheio', async () => {
  const { page, errors } = await openMission({})
  await abrirProjecto(page, ficheiro('cheio.json', projectoComVoos('cheio')))
  await page.getByTestId('day-open').waitFor({ timeout: 30000 })
  await page.waitForTimeout(800)
  const encher = () =>
    page.evaluate(() => {
      localStorage.setItem(
        'dji-mission-planner:project:v1:recusado:2026-01-01-00-00-00',
        'y'.repeat(200000),
      )
      let tam = 1000000
      let i = 0
      while (tam >= 1) {
        try {
          localStorage.setItem(`outro:${i}`, 'x'.repeat(tam))
          i += 1
        } catch {
          tam = Math.floor(tam / 2)
        }
      }
    })
  await encher()
  const aviso = page.getByTestId('save-failed')
  check('antes de uma alteração, sem aviso', (await aviso.count()) === 0)
  await marcarVoos(page, 1)
  await aviso.waitFor({ timeout: 5000 })
  await page.waitForTimeout(1500)
  check(
    'um voo marcado que não ficou gravado: o aviso fica, e diz o que fazer',
    (await aviso.count()) === 1 &&
      /Guarde o projecto em ficheiro/.test(await aviso.innerText()) &&
      /não gravado/.test(await page.locator('#project-button').innerText()),
  )
  await page.screenshot({ path: ficheiro('cheio.png', '') })

  const [d] = await Promise.all([
    page.waitForEvent('download'),
    aviso.getByRole('button', { name: 'Guardar em ficheiro' }).click(),
  ])
  const json = JSON.parse(readFileSync(await d.path(), 'utf8'))
  check(
    '«Guardar em ficheiro» leva o voo que o browser não gravou',
    json.checklist?.voos.filter((v) => v.fim).length === 1,
  )

  await page.keyboard.press('Escape')
  await abrirChecklist(page)
  check(
    'a checklist mostra esse voo e diz que não está gravada',
    (await page.getByTestId('checklist-unsaved').count()) === 1,
  )
  await voltarAoPlaneador(page)

  // fechar pergunta
  let perguntou = false
  page.on('dialog', async (dlg) => {
    perguntou = perguntou || dlg.type() === 'beforeunload'
    await dlg.dismiss()
  })
  await page.reload({ timeout: 4000 }).catch(() => {})
  check('fechar ou recarregar pergunta antes', perguntou)

  // com espaço outra vez
  await aviso.getByTestId('save-drop-copies').click()
  await page.waitForTimeout(800)
  await marcarVoos(page, 1)
  await aviso.waitFor({ state: 'detached', timeout: 5000 })
  const log = await page.evaluate(
    () => JSON.parse(localStorage.getItem('dji-mission-planner:checklist:v1:cheio') ?? '{}').voos,
  )
  check(
    'apagada a cópia antiga, volta a gravar e o aviso sai',
    log?.filter((v) => v.fim).length === 2,
  )
  check('sem erros na consola', errors.length === 0, errors.join(' | '))
  await page.close()
})
