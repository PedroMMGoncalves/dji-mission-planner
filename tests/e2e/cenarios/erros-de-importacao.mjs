import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { modo } from '../apoio/painel.mjs'
import { projectFile } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// erros de importação por código, junto do botão (M3-U18): um KML só com
// o eixo de uma estrada diz que é um eixo e manda para o Corredor; um
// projecto que não abre fica no cartão 1, junto de «Abrir projecto»
scenario('erros-de-importacao-junto-do-botao', async () => {
  const { page, errors } = await openMission({ dem: false })
  const eixo = join(OUT, 'eixo-estrada.kml')
  writeFileSync(
    eixo,
    `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><name>EN 2</name>
<LineString><coordinates>${toLL(200, 150).join(',')},0 ${toLL(2700, 1950).join(',')},0</coordinates></LineString>
</Placemark></Document></kml>`,
  )
  const areaInput = page.locator('input[accept=".kml,.geojson,.json,.zip,.kmz"]')
  await areaInput.waitFor({ state: 'attached', timeout: 20000 })
  await areaInput.setInputFiles(eixo)
  await page.waitForTimeout(800)
  const erro = page.getByTestId('import-error')
  check(
    'importação: um KML só com uma linha diz que é um eixo e manda para o Corredor',
    (await erro.count()) === 1 &&
      /só tem linhas \(1\), e nenhum polígono|only has lines \(1\), and no polygon/.test(
        await erro.innerText(),
      ) &&
      /Corredor|Corridor/.test(await erro.innerText()),
    (await erro.innerText().catch(() => '')).slice(0, 160),
  )
  check(
    'importação: o erro está no cartão 2, junto de «Importar área»',
    (await page.getByTestId('card-area').getByTestId('import-error').count()) === 1,
  )
  // em inglês a mesma mensagem traduzida (não o português cru)
  await page.getByTitle(/English/).click()
  await page.waitForTimeout(300)
  const en = await erro.innerText().catch(() => '')
  check(
    'importação: em EN a mensagem é a tradução, não o português cru',
    /only has lines \(1\), and no polygon/.test(en) && /Corridor/.test(en),
    en.slice(0, 120),
  )
  await page.getByTitle(/Português/).click()
  await page.waitForTimeout(300)
  // um projecto que não abre: erro no cartão 1, junto do botão
  const mau = join(OUT, 'projecto-mau.json')
  writeFileSync(mau, JSON.stringify({ version: 2, ring: 'x' }))
  await projectFile(page).setInputFiles(mau)
  await page.waitForTimeout(600)
  check(
    'projecto: o erro de um projecto que não abre está no cartão 1, junto de «Abrir projecto»',
    (await page.getByTestId('card-missao').getByTestId('project-error').count()) === 1,
  )
  // pelo menu do projecto do cabeçalho, noutro separador (o cartão 1 não se
  // vê): o erro aparece por baixo do cabeçalho e o separador não muda; o ✕
  // fecha-o, e um projecto que abre tira-o
  await modo(page, /^Face$/)
  const ficheiroCab = page.getByTestId('header-project-file')
  await ficheiroCab.setInputFiles(mau)
  await page.waitForTimeout(600)
  const faixa = page.getByTestId('header-project-error')
  const faixaTxt = await faixa.innerText().catch(() => '')
  check(
    'projecto: aberto pelo cabeçalho na Face, o erro aparece por baixo do cabeçalho',
    (await faixa.isVisible()) &&
      (await faixa.getAttribute('role')) === 'alert' &&
      /não é um projecto do planeador/.test(faixaTxt) &&
      (await page.getByTestId('card-fachada-1').isVisible()),
    faixaTxt.slice(0, 120),
  )
  await faixa.getByRole('button', { name: /Fechar|Close/ }).click()
  const fechada = (await faixa.count()) === 0
  await ficheiroCab.setInputFiles(mau)
  await page.waitForTimeout(600)
  const deNovo = await faixa.isVisible()
  const bom = join(OUT, 'projecto-face.json')
  writeFileSync(bom, JSON.stringify({ version: 2, missionName: 'face-ok', missionMode: 'face' }))
  await ficheiroCab.setInputFiles(bom)
  await page.waitForTimeout(600)
  const depois = await faixa.count()
  check(
    'projecto: o ✕ fecha a faixa do erro, e um projecto que abre tira-a',
    fechada && deNovo && depois === 0,
    `fechada: ${fechada}, de novo: ${deNovo}, depois do projecto bom: ${depois}`,
  )
  check('importação: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
