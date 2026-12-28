import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { caixaAnel } from '../apoio/mapa.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, undo } from '../apoio/painel.mjs'
import { savedProject } from '../apoio/projecto.mjs'
import { toLL, toM } from '../fixtures.mjs'

// Zonas de exclusão importadas para uma área que já existe (#274): uma dentro, uma
// a sair, uma fora e uma linha; com e sem «não sobrevoar»; e o Ctrl+Z.

const rect = (x, y, l, h) => [toLL(x, y), toLL(x + l, y), toLL(x + l, y + h), toLL(x, y + h)]
const ficheiro = (nome, aneis, mais = []) => {
  const file = join(OUT, nome)
  const geoms = [...aneis.map((r) => ({ type: 'Polygon', coordinates: [[...r, r[0]]] })), ...mais]
  const features = geoms.map((geometry) => ({ type: 'Feature', properties: {}, geometry }))
  writeFileSync(file, JSON.stringify({ type: 'FeatureCollection', features }))
  return file
}
const gravado = async (page) => {
  await page.waitForTimeout(700)
  const { ring, holes, split } = await savedProject(page)
  return { ring, holes: holes ?? [], marcas: split.noFlyZones }
}
const caixa = (r) => {
  const ms = r.map((p) => toM(...p))
  const [xs, ys] = [ms.map((p) => p[0]), ms.map((p) => p[1])]
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(Math.round)
}
const perto = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 2)
const nota = async (page) => (await page.getByTestId('zone-note').innerText()).trim()
const escolher = async (page, file) => {
  await page.getByTestId('zone-import-file').setInputFiles(file)
  await page.getByTestId('zone-import').waitFor()
}
const acrescentar = (page) =>
  page.getByTestId('zone-import').getByRole('button', { name: 'Acrescentar zonas' }).click()

scenario('zonas-importar-para-a-area', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await abrirNoPainel(page, 'area')
  const antes = await gravado(page)
  const tres = ficheiro(
    'zi-tres.geojson',
    [rect(600, 600, 300, 200), rect(2500, 1000, 500, 200), rect(5000, 600, 200, 200)],
    [{ type: 'LineString', coordinates: [toLL(300, 300), toLL(900, 300)] }],
  )
  await escolher(page, tres)
  const caixaFicheiro = await page.getByTestId('zone-import').innerText()
  const naoSobrevoar = page.getByTestId('zone-import-nofly')
  check(
    'importar zonas: diz o ficheiro e os polígonos, e «não sobrevoar» vem por escolher',
    /zi-tres\.geojson/.test(caixaFicheiro) &&
      /polígonos no ficheiro: 3/.test(caixaFicheiro) &&
      !(await naoSobrevoar.isChecked()) &&
      (await gravado(page)).holes.length === 0,
    caixaFicheiro,
  )
  await acrescentar(page)
  // pela ordem de sempre da importação: o maior polígono do ficheiro primeiro
  const a = await gravado(page)
  const texto = await nota(page)
  check(
    'importar zonas: a de dentro inteira, a que sai cortada, a de fora não entra',
    a.holes.length === 2 &&
      perto(caixa(a.holes[0]), [2500, 1000, 2700, 1200]) &&
      perto(caixa(a.holes[1]), [600, 600, 900, 800]),
    JSON.stringify(a.holes.map(caixa)),
  )
  check(
    'importar zonas: sem a escolha ficam «não levantar», e a área é a mesma',
    a.marcas.length === 0 && JSON.stringify(a.ring) === JSON.stringify(antes.ring),
  )
  check(
    'importar zonas: o aviso conta a cortada, a de fora e a linha, e manda desenhar uma faixa',
    /Importadas Z1–Z2: «Não levantar»/.test(texto) &&
      /Cortadas[^:]*: 1/.test(texto) &&
      /Fora da área[^:]*: 1/.test(texto) &&
      /linhas, 1; pontos, 0.*desenhe uma faixa/.test(texto),
    texto,
  )
  const cartao = page.getByTestId('zone-import-left')
  const ficou = await cartao.innerText()
  await page.getByTestId('zone-note').getByRole('button').first().click()
  await page.waitForFunction(
    () => !document.querySelector('[data-testid="zone-note"]')?.textContent,
  )
  check(
    'importar zonas: o que não entrou fica no cartão depois de a mensagem do mapa sair',
    /Fora da área[^:]*: 1/.test(ficou) &&
      /linhas, 1; pontos, 0/.test(ficou) &&
      !/Importadas/.test(ficou) &&
      (await cartao.isVisible()),
    ficou,
  )
  await cartao.getByRole('button', { name: 'Fechar o aviso' }).click()
  check('importar zonas: o do cartão fecha-se', (await cartao.count()) === 0)

  // as pegas da área continuam em cima dos cantos, com as das zonas no mapa
  const anel = await caixaAnel(page)
  const cantos = await page.locator('.vertex-handle').evaluateAll((els) =>
    els.map((e) => {
      const b = e.getBoundingClientRect()
      const { left, top, width } = getComputedStyle(e, '::after')
      return [b.x + parseFloat(left) + parseFloat(width) / 2, b.y + parseFloat(top) + 6]
    }),
  )
  const fuga = Math.max(
    ...cantos.map(([x, y]) =>
      Math.max(
        Math.min(Math.abs(x - anel.x), Math.abs(x - anel.x - anel.w)),
        Math.min(Math.abs(y - anel.y), Math.abs(y - anel.y - anel.h)),
      ),
    ),
  )
  check(
    'importar zonas: os vértices da área ficam em cima dos cantos',
    cantos.length === 4 && fuga < 2,
    `${fuga.toFixed(1)} px`,
  )

  // um segundo ficheiro, a não sobrevoar: uma nova e uma em cima da Z1
  const outras = ficheiro('zi-outras.geojson', [
    rect(1400, 1400, 200, 200),
    rect(800, 700, 200, 150),
  ])
  await escolher(page, outras)
  await naoSobrevoar.check()
  await acrescentar(page)
  const b = await gravado(page)
  const texto2 = await nota(page)
  check(
    'importar zonas: com a escolha, só a nova fica «não sobrevoar»; a que toca na Z1 é recusada',
    b.holes.length === 3 &&
      JSON.stringify(b.marcas) === '[2]' &&
      perto(caixa(b.holes[2]), [1400, 1400, 1600, 1600]) &&
      /Importadas Z3: «Não sobrevoar»/.test(texto2) &&
      /se sobreporem a outra zona: 1/.test(texto2),
    `${JSON.stringify(b.marcas)} ${texto2}`,
  )
  await escolher(page, outras)
  check(
    'importar zonas: num ficheiro novo a escolha volta a estar por fazer',
    !(await naoSobrevoar.isChecked()),
  )
  await page.getByTestId('zone-import').getByRole('button', { name: 'Cancelar' }).click()
  await undo(page)
  const c = await gravado(page)
  await undo(page)
  const d = await gravado(page)
  check(
    'importar zonas: cada importação desfaz-se num Ctrl+Z, com as marcas',
    JSON.stringify([c.holes, c.marcas]) === JSON.stringify([a.holes, []]) &&
      d.holes.length === 0 &&
      JSON.stringify(d.ring) === JSON.stringify(antes.ring),
    `${c.holes.length} e ${d.holes.length} zonas`,
  )

  // só com linhas: nada entra, e o erro diz o que fazer
  await page
    .getByTestId('zone-import-file')
    .setInputFiles(
      ficheiro(
        'zi-linha.geojson',
        [],
        [{ type: 'LineString', coordinates: [toLL(300, 300), toLL(900, 300)] }],
      ),
    )
  const erro = await page.getByTestId('zone-import-error').innerText()
  check(
    'importar zonas: um ficheiro só com linhas é recusado, e manda desenhar uma faixa',
    /linhas: 1/.test(erro) && /desenhe uma faixa/.test(erro),
    erro,
  )
  check('importar zonas: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
