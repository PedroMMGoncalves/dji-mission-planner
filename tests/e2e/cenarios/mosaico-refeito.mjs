import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import * as turf from '@turf/turf'
import { OUT } from '../apoio/ambiente.mjs'
import { baseRows, proposeAndWait } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { download } from '../apoio/exportar.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, configure } from '../apoio/painel.mjs'
import { savedProject } from '../apoio/projecto.mjs'

// Mosaico refeito pelo ângulo das faixas: as atribuições manuais passam para
// as células novas que ficam pelo menos meio dentro de uma antiga, e as que
// não passaram são ditas no painel das bases. Verificado contra o contorno
// dos blocos no KML de campo, antes e depois, com o turf.
const setAngle = (page, deg) =>
  page.evaluate((v) => {
    const el = [...document.querySelectorAll('input[type=range]')].find((i) => i.max === '360')
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    set.call(el, String(v))
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }, deg)
/** Blocos do KML «Bases e blocos»: id, rótulo do voo e contorno. */
const kmlBlocks = (kml) =>
  [...kml.matchAll(/<Placemark>([\s\S]*?)<\/Placemark>/g)]
    .map((m) => m[1])
    .filter((p) => /<Polygon>/.test(p) && /bloco (\d+)/.test(p))
    .map((p) => {
      const coords = /<LinearRing><coordinates>([^<]*)<\/coordinates>/.exec(p)[1]
      const ring = coords
        .trim()
        .split(/\s+/)
        .map((c) => c.split(',').slice(0, 2).map(Number))
      return {
        id: Number(/bloco (\d+)/.exec(p)[1]),
        label: /<name>([^<]*)<\/name>/.exec(p)[1],
        poly: turf.polygon([ring]),
      }
    })
scenario('mosaico-refeito-mantem-atribuicoes', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await abrirNoPainel(page, 'missao')
  await page
    .locator('select')
    .filter({ has: page.locator('option[value="M300RTK"]') })
    .first()
    .selectOption('M300RTK')
  await configure(page, { tf: true, split: 'Bateria' })
  await proposeAndWait(page)
  // «Bases e blocos (KML)», no «Resumo e exportar»
  const kml = async (file) => {
    await abrirNoPainel(page, 'resumo')
    return readFileSync(
      (await download(page, page.getByTestId('export-bases-kml'), join(OUT, file)))[1],
      'utf8',
    )
  }
  const old = kmlBlocks(await kml('refeito-antes.kml'))
  const manual0 = (await savedProject(page))?.blockBase ?? {}
  check(
    'refeito: depois da proposta todos os blocos estão atribuídos à mão',
    old.length > 4 && old.every((b) => manual0[b.id]),
    `${old.length} blocos, ${Object.keys(manual0).length} atribuições`,
  )
  check(
    'refeito: sem aviso antes de refazer o mosaico',
    (await page.getByTestId('bases-carry-lost').count()) === 0,
  )

  await setAngle(page, 72)
  await page.waitForTimeout(2500)
  const neu = kmlBlocks(await kml('refeito-depois.kml'))
  // a base de cada bloco pelo rótulo do voo (A-1): o ficheiro guarda as
  // atribuições na divisão em que foram feitas (#192)
  const letra = Object.fromEntries((await savedProject(page)).bases.map((b) => [b.id, b.label]))
  check(
    'refeito: o ângulo novo refez o mosaico',
    neu.map((b) => b.poly.geometry.coordinates[0][0].join()).join() !==
      old.map((b) => b.poly.geometry.coordinates[0][0].join()).join(),
  )
  // o oráculo: a célula antiga que cobre mais de cada célula nova
  let carried = 0
  let wrong = []
  const heirs = new Set()
  for (const n of neu) {
    const A = turf.area(n.poly)
    let best = { f: 0, o: null }
    for (const o of old) {
      const x = turf.intersect(turf.featureCollection([n.poly, o.poly]))
      const f = x ? turf.area(x) / A : 0
      if (f > best.f) best = { f, o }
    }
    if (best.f >= 0.5) heirs.add(best.o.id)
    if (best.f >= 0.55) {
      if (n.label.split('-')[0] === letra[manual0[best.o.id]]) carried += 1
      else wrong.push(`${n.id}<-${best.o.id}:${n.label}/${letra[manual0[best.o.id]]}`)
    }
  }
  check(
    'refeito: as células novas meio dentro de uma antiga ficam com a base escolhida',
    carried > 0 && wrong.length === 0,
    `${carried} herdadas; ${wrong.slice(0, 6).join(' ')}`,
  )
  const lostWanted = old.filter((o) => !heirs.has(o.id)).length
  // o aviso está no painel das bases
  await abrirNoPainel(page, 'bases')
  const info = page.getByTestId('bases-carry-lost')
  const lost = (await info.count()) ? Number(await info.getAttribute('data-lost')) : 0
  check(
    'refeito: o painel diz quantas atribuições não passaram',
    lostWanted > 0 &&
      lost === lostWanted &&
      /atribuições manuais não passaram para a nova divisão/.test(await info.innerText()),
    `${lost} no painel, ${lostWanted} esperadas`,
  )
  // os blocos sem herança voltam à base automática: todos com base
  const rows = await baseRows(page)
  check(
    'refeito: todos os blocos novos continuam com uma base',
    rows.flatMap((r) => r.blocks).length === neu.length,
  )
  await setAngle(page, 90)
  await page.waitForTimeout(2500)
  check(
    'refeito: o ângulo de partida repõe as atribuições, todas',
    JSON.stringify(kmlBlocks(await kml('refeito-volta.kml')).map((b) => [b.id, b.label])) ===
      JSON.stringify(old.map((b) => [b.id, b.label])) &&
      (await page.getByTestId('bases-carry-lost').count()) === 0,
  )
  check('refeito: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
