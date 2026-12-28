/** Os botões de exportar e o ficheiro que cada um descarrega. */
import { check } from './contas.mjs'

// O botão de exportar a missão do cabeçalho; os painéis dos modos têm um
// botão com o mesmo nome (o cartão do plano), por isso cada um se procura
// no seu sítio. O rótulo diz quantos voos saem («(2 voos)»).
export const HEADER_EXPORT = /Exportar para o Pilot 2|Export to Pilot 2/
export const headerExport = (page) =>
  page.locator('header').getByRole('button', { name: HEADER_EXPORT })
// «Exportar KML da área», o par KML do botão da missão: o polígono da área,
// ou com a área em vários voos os KML dos blocos num ZIP; e, nesse caso,
// «Polígono da área (KML)», só o polígono, na seta
export const AREA_KML = /Exportar KML da área|Export area KML/
export const AREA_POLYGON = /Polígono da área|Area polygon/
// As outras exportações do separador estão no menu da seta do botão de
// exportar do cabeçalho (os itens só existem com o menu aberto): abre-o, se
// estiver fechado, e devolve o cabeçalho, onde estão os itens.
export async function headerMenu(page) {
  const seta = page
    .locator('header')
    .getByRole('button', { name: /Outras exportações|Other exports/ })
  if ((await seta.getAttribute('aria-expanded')) !== 'true') await seta.click()
  return page.locator('header')
}
// o polígono da área do cabeçalho, no menu da seta: «Polígono da área (KML)»
// com a área em vários voos, senão «Exportar KML da área», que é ele (o fim
// do cartão 7 tem o mesmo botão)
export const headerKml = async (page) => {
  const menu = await headerMenu(page)
  const poligono = menu.getByRole('menuitem', { name: AREA_POLYGON })
  return (await poligono.count()) > 0 ? poligono : menu.getByRole('menuitem', { name: AREA_KML })
}

/** O nome de um item do menu: a primeira linha (a segunda diz o que sai). */
export const itemName = async (item) => (await item.innerText()).split('\n')[0].trim()
export const panelExportButton = (page, card) =>
  page.getByTestId(`card-${card}`).getByRole('button', { name: HEADER_EXPORT })
/** Quantos voos diz o rótulo do botão de exportar (0: não diz). */
export const voosDoRotulo = (txt) => Number(/\((\d+) (?:voos?|flights?)\)/.exec(txt)?.[1] ?? 0)
/**
 * O rótulo do botão condiz com o ficheiro: um .zip são vários voos, um .kmz
 * um só (sem número quando a rota única não cabe numa bateria).
 */
export async function rotuloCondiz(locator, fileName) {
  const n = voosDoRotulo(await locator.innerText())
  return /\.zip$/i.test(fileName) ? n >= 2 : n <= 1
}

export async function exportKmz(page, file) {
  const btn = headerExport(page)
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), btn.click()])
  await dl.saveAs(file)
  check(
    'cabeçalho: o rótulo condiz com o ficheiro que saiu (um voo num KMZ, vários num ZIP)',
    await rotuloCondiz(btn, dl.suggestedFilename()),
    `${(await btn.innerText()).trim()} → ${dl.suggestedFilename()}`,
  )
  return file
}

/** Descarrega pelo botão `btn` (um Locator, ou o nome do botão). */
export const panelExport = async (page, btn, file) => {
  const loc = btn instanceof RegExp ? page.getByRole('button', { name: btn }) : btn
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), loc.click()])
  await dl.saveAs(file)
  return file
}

/** Quando acabou o último download de cada página. */
const ultimo = new WeakMap()

/** Carrega num botão e devolve [nome sugerido, caminho gravado] do download. */
export async function download(page, locator, file) {
  // dentro de um segundo, o mesmo ficheiro é um duplo toque e não sai (EXPORT_PAUSE_MS)
  await page.waitForTimeout(Math.max(0, (ultimo.get(page) ?? 0) + 1100 - Date.now()))
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    locator.click(),
  ])
  await dl.saveAs(file)
  ultimo.set(page, Date.now())
  return [dl.suggestedFilename(), file]
}
