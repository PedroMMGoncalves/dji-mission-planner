import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { headerExport } from '../apoio/exportar.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import {
  abrirNoPainel,
  configure,
  label,
  pillText,
  semBloqueio,
  TF,
  semSeguirTerreno,
} from '../apoio/painel.mjs'
import { abrirProjecto } from '../apoio/projecto.mjs'
import { hillRing, HOLE, toLL, toM } from '../fixtures.mjs'

/* ---- colisao com o relevo ---------------------------------------------- */
// Com o MDT carregado e seguir terreno desligado, uma altitude relativa que
// nao chega ao topo do relevo e um bloqueio, nao um numero vermelho num
// painel: foi assim que um perfil com o voo a -86 m do solo chegou ao campo.
scenario('preflight-bloqueia-colisao-com-relevo', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await semSeguirTerreno(page)
  const alt = page
    .locator('label', { hasText: /Altura acima da descolagem|Altura AGL|Altitude/ })
    .locator('input')
    .first()
  await alt.fill('30')
  await alt.press('Tab')
  await page.waitForTimeout(900)
  const pill = page.getByTestId('preflight-pill')
  const exportBtn = headerExport(page)
  check(
    'colisao: a 30 m sem seguir terreno o preflight bloqueia e o KMZ fica desactivado',
    /bloqueio|blocker/.test(await pill.innerText()) && !(await exportBtn.isEnabled()),
    await pill.innerText(),
  )
  await pill.click()
  check(
    'colisao: a lista diz que a rota entra no relevo',
    /colide com o terreno|collides with the terrain/.test(
      await page.getByTestId('preflight-list').innerText(),
    ),
  )
  // seguir terreno resolve: a rota passa a acompanhar o relevo
  await label(page, TF).check()
  await page.waitForFunction(
    () => {
      const b = [...document.querySelectorAll('header button')].find((b) =>
        /Exportar para o Pilot 2|Export to Pilot 2/.test(b.textContent),
      )
      return b && !b.disabled
    },
    null,
    { timeout: 20000 },
  )
  const lista = await page.getByTestId('preflight-list').innerText()
  check(
    'colisao: com seguir terreno o bloqueio desaparece',
    !/colide com o terreno|collides with the terrain/.test(lista),
  )
  // sem base, o relevo do fixture tem dezenas de metros de desnivel: a cota
  // assumida e a minima da area, e o preflight di-lo com o valor
  check(
    'colisao: sem base, o preflight diz que assumiu a cota minima da area',
    /a \d+ m, a cota mínima debaixo dos voos/.test(lista),
    lista.split('\n').find((l) => /mínima|lowest/.test(l)) ?? '',
  )
  check('colisao: sem erros de pagina', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

/* ---- M3-T3: a ligação do App às verificações de segurança -------------- */
/** Importa um MDT pela interface e espera que o relevo fique carregado. */
async function importDem(page, file) {
  await page.waitForFunction(
    () => {
      const b = [...document.querySelectorAll('button')].find((b) =>
        /Importar MDT|Import DTM/.test(b.textContent),
      )
      return b && !b.disabled
    },
    null,
    { timeout: 15000 },
  )
  await page.locator('input[accept=".tif,.tiff"]').setInputFiles(file)
  await page.waitForFunction(
    () => {
      const l = [...document.querySelectorAll('label')].find((l) =>
        /Seguir o terreno|Follow the terrain/.test(l.textContent),
      )
      const i = l?.querySelector('input')
      return i && !i.disabled
    },
    null,
    { timeout: 20000 },
  )
}

// um MDT com um disco de 150 m sem dados debaixo da rota: o preflight
// bloqueia (terrain-holes), diz quantos pontos e onde, e o KMZ fica
// desactivado; com o MDT íntegro o bloqueio desaparece
scenario('preflight-bloqueia-buracos-no-mdt', async () => {
  const { page, errors } = await openMission({ area: fx.rect, demFile: fx.demHole })
  // a seguir o terreno (a rota plana entrava nas colinas): o único bloqueio
  // é o dos buracos
  await configure(page, { tf: true })
  await page.waitForTimeout(1500)
  const pill = page.getByTestId('preflight-pill')
  const exportBtn = headerExport(page)
  check(
    'buracos: um disco sem dados debaixo da rota é um bloqueio e o KMZ fica desactivado',
    (await pill.count()) === 1 &&
      /1 bloqueio|1 blocker/.test(await pillText(page)) &&
      !(await exportBtn.isEnabled()),
    await pillText(page),
  )
  await pill.click()
  const txt = await page.getByTestId('preflight-list').innerText()
  const m =
    /Faltam dados de relevo em (\d+) de (\d+) pontos|Terrain data is missing at (\d+) of (\d+)/.exec(
      txt,
    )
  const n = Number(m?.[1] ?? m?.[3])
  const total = Number(m?.[2] ?? m?.[4])
  check(
    'buracos: a lista diz quantos pontos da rota ficam sem relevo e o primeiro onde',
    Boolean(m) && /38\.7\d+, -9\.1\d+/.test(txt),
    txt.replace(/\s+/g, ' ').slice(0, 220),
  )
  // o disco é uma pequena parte da rota, não a rota toda (nem um só ponto)
  check(
    'buracos: são os pontos do disco, uma pequena parte da rota',
    n >= 5 && n < total * 0.2,
    `${n} de ${total}`,
  )
  // o primeiro ponto sem dados está no disco
  const at = /(38\.7\d+), (-9\.1\d+)/.exec(txt)
  const [ax, ay] = at ? toM(Number(at[2]), Number(at[1])) : [NaN, NaN]
  check(
    'buracos: o ponto anunciado está dentro do disco (±1 passo de 40 m)',
    Math.hypot(ax - HOLE.x, ay - HOLE.y) <= HOLE.r + 45,
    `(${ax.toFixed(0)}, ${ay.toFixed(0)}) m, disco em (${HOLE.x}, ${HOLE.y}) r ${HOLE.r}`,
  )
  await importDem(page, fx.dem)
  await exportReady(page)
  check(
    'buracos: com o MDT íntegro o bloqueio desaparece',
    semBloqueio(await pillText(page)),
    await pillText(page),
  )
  check('buracos: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// a base na planície (150 m) a oeste da cumeada estreita das MESAS (95 m, em
// x = 850), fora do alto de oeste: o trânsito «safely» faz-se à altura do
// 1.º waypoint (40 m sobre a cota da zona) e entra na cumeada — bloqueio
// transit-collision, com o voo; a 150 m passa por cima e o bloqueio desaparece
scenario('preflight-bloqueia-transito-atras-da-cumeada', async () => {
  const { page, errors } = await openMission({ dem: false })
  const ficheiro = join(OUT, 'transito-cumeada.json')
  writeFileSync(
    ficheiro,
    JSON.stringify({
      version: 2,
      missionName: 'transito-cumeada',
      ring: hillRing.slice(0, 4),
      params: { altitude: 40 },
      bases: [{ id: 'base-a', label: 'A', point: toLL(650, 850) }],
    }),
  )
  await abrirProjecto(page, ficheiro)
  await page.waitForTimeout(1000)
  await importDem(page, fx.demMesas)
  await configure(page, { split: 'Quadrícula' })
  const nBlocks = await page.getByTestId('block-row').count()
  check('trânsito: dois blocos de 250 m, com a base A', nBlocks === 2, `${nBlocks} blocos`)
  await page.waitForTimeout(1500)
  const pill = page.getByTestId('preflight-pill')
  const exportBtn = headerExport(page)
  check(
    'trânsito: a 40 m atrás da cumeada é um bloqueio e o KMZ fica desactivado',
    (await pill.count()) === 1 &&
      /1 bloqueio|1 blocker/.test(await pillText(page)) &&
      !(await exportBtn.isEnabled()),
    await pillText(page),
  )
  await pill.click()
  const txt = await page.getByTestId('preflight-list').innerText()
  const m =
    /deslocação entre a base e a rota \(voo (A-\d)\) colide com o terreno: passa (\d+(?:\.\d)?) m abaixo do solo, a (\d+) m acima da base|travel between the base and the route \(flight (A-\d)\) collides with the terrain: it passes (\d+(?:\.\d)?) m below ground, at (\d+) m above the base/.exec(
      txt,
    )
  const abaixo = Number(m?.[2] ?? m?.[5])
  const altura = Number(m?.[3] ?? m?.[6])
  check(
    'trânsito: a lista nomeia o voo, quanto entra no relevo e a altura do trânsito',
    Boolean(m) && altura === 40,
    txt.replace(/\s+/g, ' ').slice(0, 260),
  )
  // a cumeada tem 95 m sobre a planície: a 40 m, ~55 m abaixo do topo
  check(
    'trânsito: entra ~55 m no relevo (cumeada de 95 m a 40 m de altura)',
    abaixo >= 45 && abaixo <= 60,
    `${abaixo} m`,
  )
  const alt = page
    .locator('label', { hasText: /Altura acima da descolagem|Altura AGL|Altitude/ })
    .locator('input')
  await abrirNoPainel(page, 'voo')
  await alt.fill('150')
  await alt.press('Tab')
  await page.waitForTimeout(1500)
  check(
    'trânsito: a 150 m passa por cima da cumeada e o bloqueio desaparece',
    semBloqueio(await pillText(page)),
    await pillText(page),
  )
  check('trânsito: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
