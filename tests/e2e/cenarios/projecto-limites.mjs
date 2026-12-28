import { CPU_LENTA } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirProjecto, ficheiro, projectoComVoos } from '../apoio/persistencia.mjs'
import { projectFile } from '../apoio/projecto.mjs'

// Um projecto mexido à mão ou de outro programa: uma altitude de 9999 m abria e exportava sem
// uma palavra, e um buraco com 250 000 vértices ou um ponto em 1e300 deixavam o separador parado.
scenario('projecto-limites', async () => {
  const { page, errors } = await openMission({})
  const p = projectoComVoos('limites')
  const mau = { ...p, params: { ...p.params, altitude: 9999, speed: 500 }, outroPrograma: 1 }
  await abrirProjecto(page, ficheiro('lim-valores.json', mau))
  // com correcções, o cartão 1 abre-se sozinho
  const nota = page.getByTestId('project-corrected-note')
  await nota.waitFor({ timeout: 10000 })
  const texto = await nota.innerText()
  check(
    'altitude, velocidade e um campo desconhecido: a nota diz o que se mudou',
    /9999 → 1500/.test(texto) && /500 → 15/.test(texto) && /outroPrograma/.test(texto),
    texto.replace(/\s+/g, ' '),
  )
  await page.screenshot({ path: ficheiro('lim-nota.png', '') })

  const redondo = Array.from({ length: 250000 }, (_, i) => {
    const a = (2 * Math.PI * i) / 250000
    return [p.ring[0][0] + 0.004 + 0.001 * Math.cos(a), p.ring[0][1] + 0.003 + 0.001 * Math.sin(a)]
  })
  for (const [nome, extra, diz] of [
    ['um buraco com 250 000 vértices', { holes: [redondo] }, /250000|250\s000/],
    ['um vértice em 1e300', { ring: [...p.ring.slice(0, 3), [1e300, 1e300]] }, /1e\+300/],
  ]) {
    const f = ficheiro('lim-pesado.json', { ...p, missionName: 'pesado', ...extra })
    const t0 = Date.now()
    // sem esperar pela pergunta de abrir por cima: aqui mede-se o tempo
    await projectFile(page).setInputFiles(f)
    const erro = page.getByTestId('project-error').filter({ hasText: diz })
    await erro.waitFor({ timeout: 10000 })
    const msg = await erro.innerText()
    const ms = Date.now() - t0
    // a página responde: a nota do projecto que lá estava continua
    check(
      `${nome}: recusa-se depressa e diz porquê, e o que estava aberto fica`,
      ms < 5000 * CPU_LENTA && (await nota.count()) === 1 && (await erro.boundingBox()).y < 600,
      `${ms} ms: ${msg}`,
    )
  }
  await page.screenshot({ path: ficheiro('lim-recusa.png', '') })
  check('sem erros na consola', errors.length === 0, errors.join(' | '))
  await page.close()
})
