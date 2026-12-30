import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { exportKmz } from '../apoio/exportar.mjs'
import { kmzTextos } from '../apoio/ficheiros.mjs'
import { RECT_M } from '../apoio/mapa.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import {
  abrirNoPainel,
  abrirNotas,
  closeDrawer,
  configure,
  label,
  modo,
  openDrawer,
  TF,
} from '../apoio/painel.mjs'
import { rectRing, toLL } from '../fixtures.mjs'

// Zonas de exclusão (#86): por omissão a zona é «não levantar» e a rota
// atravessa-a; marcada «não sobrevoar», com o seguimento de terreno, nenhum
// troço do KMZ a cruza, e sem ele a ordem das faixas passa ao lado.
scenario('zonas-nao-sobrevoar', async () => {
  const ficheiro = join(OUT, 'area-com-zona.geojson')
  const zona = [toLL(1200, 800), toLL(1600, 800), toLL(1600, 1200), toLL(1200, 1200)]
  writeFileSync(
    ficheiro,
    JSON.stringify({
      type: 'Feature',
      properties: {},
      geometry: { type: 'Polygon', coordinates: [rectRing, [...zona, zona[0]]] },
    }),
  )
  const { page, errors } = await openMission({ area: ficheiro })
  await configure(page, { tf: true })
  const [x0, y0] = zona[0]
  const [x1, y1] = zona[2]
  // quantos troços da rota do KMZ passam por dentro da zona (amostrados)
  const cruzamentos = async (file) => {
    const { waylines } = await kmzTextos(file)
    const pts = [...waylines.matchAll(/<coordinates>\s*([-\d.]+),([-\d.]+)/g)].map((m) => [
      Number(m[1]),
      Number(m[2]),
    ])
    let n = 0
    for (let k = 0; k + 1 < pts.length; k++) {
      let dentro = false
      for (let j = 1; j < 200 && !dentro; j++) {
        const x = pts[k][0] + ((pts[k + 1][0] - pts[k][0]) * j) / 200
        const y = pts[k][1] + ((pts[k + 1][1] - pts[k][1]) * j) / 200
        dentro = x > x0 && x < x1 && y > y0 && y < y1
      }
      if (dentro) n += 1
    }
    return { n, pontos: pts.length }
  }
  await exportReady(page)
  const antes = await cruzamentos(await exportKmz(page, join(OUT, 'zona-nao-levantar.kmz')))
  check(
    'zonas: por omissão («não levantar») a rota atravessa a zona',
    antes.n > 0,
    `${antes.n} troços em ${antes.pontos} pontos`,
  )
  await abrirNoPainel(page, 'area')
  const grupo = page.getByTestId('exclusion-zones')
  check('zonas: o cartão da área lista a zona importada', (await grupo.count()) === 1)
  await page
    .getByTestId('zone-kind-1')
    .getByRole('button', { name: /Não sobrevoar|No overflight/ })
    .click()
  await page.waitForTimeout(1500)
  await exportReady(page)
  const depois = await cruzamentos(await exportKmz(page, join(OUT, 'zona-nao-sobrevoar.kmz')))
  check(
    'zonas: marcada «não sobrevoar», nenhum troço do KMZ cruza a zona',
    depois.n === 0 && depois.pontos > 4,
    `${depois.n} troços em ${depois.pontos} pontos`,
  )
  await page.getByTestId('preflight-pill').click()
  await abrirNotas(page)
  const lista = await page.getByTestId('preflight-list').innerText()
  check(
    'zonas: o preflight diz a distância e a faixa que fica por levantar',
    /m de distância a 1 zona a não sobrevoar|m from 1 no-overflight zone/.test(lista),
    lista.slice(0, 200),
  )
  check(
    'zonas: com o contorno, o preflight não acusa a rota de cruzar a zona',
    !/A rota atravessa uma zona|The route crosses a no-overflight/.test(lista),
  )
  await page.keyboard.press('Escape')
  // sem seguimento de terreno as ligações não se desviam, mas a ordem das faixas
  // já passa ao lado da zona (#186): não há nada a bloquear por ela
  await abrirNoPainel(page, 'voo')
  await label(page, TF).uncheck()
  await page.waitForTimeout(1500)
  if ((await page.getByTestId('preflight-list').count()) === 0)
    await page.getByTestId('preflight-pill').click()
  await abrirNotas(page)
  const semTf = await page.getByTestId('preflight-list').innerText()
  check(
    'zonas: sem seguimento de terreno a rota também não cruza a zona, e o preflight di-lo',
    /m de distância a 1 zona a não sobrevoar|m from 1 no-overflight zone/.test(semTf) &&
      !/Para a contornar, carregue o relevo|To go around it, load the terrain/.test(semTf),
    semTf.slice(0, 200),
  )
  check('zonas: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// Uma zona a não sobrevoar encostada ao contorno, com a margem do
// magnetómetro ligada: a margem não volta a cobri-la (#143, #152). Na
// aplicação, porque os testes unitários planeiam por outro caminho e não
// viram que ela não recebia as zonas alargadas.
scenario('zona-junto-ao-contorno', async () => {
  const ficheiro = join(OUT, 'area-zona-no-bordo.geojson')
  const zx = RECT_M.x0 + 20
  const zy = (RECT_M.y0 + RECT_M.y1) / 2
  const zona = [toLL(zx, zy), toLL(zx + 100, zy), toLL(zx + 100, zy + 100), toLL(zx, zy + 100)]
  writeFileSync(
    ficheiro,
    JSON.stringify({
      type: 'Feature',
      properties: {},
      geometry: { type: 'Polygon', coordinates: [rectRing, [...zona, zona[0]]] },
    }),
  )
  const { page, errors } = await openMission({ area: ficheiro })
  await abrirNoPainel(page, 'missao')
  await page
    .getByTestId('card-missao')
    .locator('select')
    .filter({ has: page.locator('option[value="M300RTK"]') })
    .first()
    .selectOption('M300RTK')
  await modo(page, /^(Geofísica|Geophysics)$/)
  await configure(page, { split: 'Voo único' })
  await abrirNoPainel(page, 'area')
  await page
    .getByTestId('zone-kind-1')
    .getByRole('button', { name: /Não sobrevoar|No overflight/ })
    .click()
  await openDrawer(page, 'voo')
  await label(page, /Margem à volta da área|Margin around the area/).check()
  await closeDrawer(page)
  await page.waitForTimeout(1500)
  await exportReady(page)
  await page.getByTestId('preflight-pill').click()
  const cs = await page
    .getByTestId('preflight-list')
    .locator('[data-code]')
    .evaluateAll((es) => es.map((e) => e.dataset.code))
  check(
    'zona no bordo: com a margem ligada, a rota nem a cruza nem lhe passa a menos da distância pedida',
    cs.includes('nofly-zones') && !cs.some((c) => /^nofly-(crossed|near)/.test(c)),
    cs.filter((c) => /^nofly/.test(c)).join(','),
  )
  check('zona no bordo: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
