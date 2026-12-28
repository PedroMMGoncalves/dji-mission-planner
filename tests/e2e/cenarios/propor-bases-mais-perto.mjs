import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import {
  basePin,
  baseRows,
  kmlBlocks,
  proposeAndWait,
  savedBase,
  zonesReady,
} from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { download } from '../apoio/exportar.mjs'
import { dragMarker } from '../apoio/mapa.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'
import { abrirNoPainel, undo } from '../apoio/painel.mjs'
import { toLL } from '../fixtures.mjs'

// «Propor bases» sem máximo: cada voo é da base que o vê de mais perto, segue as bases ao
// arrastá-las, e um voo atribuído à mão volta ao automático com «Atribuir voos à base mais
// próxima». No mapa, voos seguidos com a cor da mesma base têm traços diferentes.

const caixa = (x0, y0, x1, y1) => [toLL(x0, y0), toLL(x1, y0), toLL(x1, y1), toLL(x0, y1)]
const M_LAT = 111195

scenario('propor-bases-mais-perto', async () => {
  const [nx, ny, lado] = [6, 4, 300]
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    {
      ring: caixa(0, 0, nx * lado, ny * lado),
      areaOrigin: 'draw',
      split: { mode: 'tiles', tileSize: lado },
      bases: [],
    },
  )
  await proposeAndWait(page)
  await zonesReady(page)
  const metros = (a, b) =>
    Math.hypot((a[0] - b[0]) * M_LAT * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * M_LAT)
  /** Os voos cuja base não é a mais perto, pelo canto mais afastado do bloco. */
  const longe = async () => {
    const rows = await baseRows(page)
    const pontos = Object.fromEntries((await savedProject(page)).bases.map((b) => [b.id, b.point]))
    // o contorno de cada bloco, do KML «Bases e blocos»
    await abrirNoPainel(page, 'resumo')
    const kml = await download(page, page.getByTestId('export-bases-kml'), join(OUT, 'perto.kml'))
    const aneis = new Map(
      kmlBlocks(readFileSync(kml[1], 'utf8')).map((b) => [b.id, b.poly.geometry.coordinates[0]]),
    )
    const pior = (id, p) => Math.max(...aneis.get(id).map((v) => metros(v, p)))
    const fora = rows.flatMap((r) =>
      r.blocks
        .filter((id) => Object.values(pontos).some((p) => pior(id, p) < pior(id, pontos[r.id]) - 2))
        .map((id) => `${r.label}:${id}`),
    )
    return { fora, n: await page.locator('.block-label [data-block-id]').count(), rows }
  }
  const antes = await longe()
  await page.screenshot({ path: join(OUT, 'propor-bases-mais-perto.png') })
  check(
    'mais perto: cada voo é da base que o vê de mais perto',
    antes.n === nx * ny && antes.rows.length >= 2 && antes.fora.length === 0,
    `${antes.rows.map((r) => `${r.label}:${r.blocks.join('.')}`).join(' ')} · longe ${antes.fora}`,
  )
  check(
    'mais perto: nenhum fica atribuído',
    (await page.getByTestId('bases-assigned').count()) === 0,
  )

  // arrastada uma base, os voos seguem-na
  const p0 = (await savedBase(page, 'A')).point
  await dragMarker(page, basePin(page, 'A'), 70, 40)
  await page.waitForTimeout(800)
  const depois = await longe()
  check(
    'mais perto: depois de arrastar uma base, também',
    p0.join() !== (await savedBase(page, 'A')).point.join() && depois.fora.length === 0,
    depois.fora.join(' '),
  )

  // atribuído à mão, e de volta ao automático
  const conta = (rows) => rows.map((r) => `${r.label}:${r.blocks.join('.')}`).join(' ')
  const auto = conta(await baseRows(page))
  const A = (await baseRows(page)).find((r) => r.label === 'A')
  await basePin(page, 'B').click()
  await page.locator(`.block-label [data-block-id="${A.blocks[0]}"]`).click()
  await page.waitForTimeout(600)
  await page.keyboard.press('Escape')
  await abrirNoPainel(page, 'bases')
  const caixaAtribuidos = page.getByTestId('bases-assigned')
  const mao = conta(await baseRows(page))
  check(
    'mais perto: um voo atribuído à mão fica na lista',
    mao !== auto && (await caixaAtribuidos.getByRole('button').count()) === 2,
  )
  await page.getByTestId('bases-automatic').click()
  await page.waitForTimeout(600)
  const volta = conta(await baseRows(page))
  await undo(page)
  await page.waitForTimeout(600)
  check(
    'mais perto: «Atribuir voos à base mais próxima» devolve-o, e o Ctrl+Z desfaz',
    volta === auto && conta(await baseRows(page)) === mao,
    `${volta} · ${conta(await baseRows(page))}`,
  )
  check('mais perto: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
