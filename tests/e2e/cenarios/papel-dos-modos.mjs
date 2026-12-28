import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import JSZip from 'jszip'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { download, headerExport } from '../apoio/exportar.mjs'
import { exportReady } from '../apoio/pagina.mjs'
import { BASE_A, comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// No campo só há o papel e o comando: o relatório e as fichas de cada separador dizem os
// voos que ele exporta, com os números que estão dentro de cada KMZ. Descreviam sempre a
// missão da Área, ou nada.

const num = (xml, tag) => Number(new RegExp(`<wpml:${tag}>([-\\d.]+)<`).exec(xml)?.[1])

/** O que cada KMZ diz do seu voo, lido do ficheiro sem código da aplicação. */
async function voosDoFicheiro(nome, caminho) {
  const zip = await JSZip.loadAsync(readFileSync(caminho))
  const dentro = Object.keys(zip.files).filter((n) => n.endsWith('.kmz'))
  const kmzs = dentro.length
    ? await Promise.all(
        dentro.map(async (n) => [
          n.split('/').pop(),
          await JSZip.loadAsync(await zip.file(n).async('nodebuffer')),
        ]),
      )
    : [[nome, zip]]
  const voos = []
  for (const [file, kmz] of kmzs) {
    const w = await kmz.file('wpmz/waylines.wpml').async('string')
    const alturas = [...w.matchAll(/<wpml:executeHeight>([-\d.]+)</g)].map((m) => Number(m[1]))
    voos.push({
      file,
      km: (num(w, 'distance') / 1000).toFixed(2),
      min: num(w, 'duration') / 60,
      rth: `${Math.round(num(w, 'globalRTHHeight'))} m`,
      lo: Math.round(Math.min(...alturas)),
      hi: Math.round(Math.max(...alturas)),
      pontos: alturas.length,
    })
  }
  return voos
}

/** «−5 a 109 m» ou «80–120 m» em números. */
const alturasDe = (txt) => {
  const n = [...txt.replaceAll('−', '-').matchAll(/(^|[^\d])(-?\d+)/g)].map((m) => Number(m[2]))
  return [Math.min(...n), Math.max(...n)]
}

const EIXO = [toLL(330, 905), toLL(1450, 1275), toLL(2565, 905)]
const CASOS = {
  corredor: {
    missionMode: 'corridor',
    drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
    bases: [{ ...BASE_A, point: toLL(1400, 700) }],
    corridorConfig: { centreline: EIXO, bufferM: 200, split: 'battery', terrainMode: 'follow' },
  },
  orbita: {
    missionMode: 'orbit',
    bases: [{ ...BASE_A, point: toLL(1380, 1000) }],
    orbitConfig: { poi: toLL(1450, 1050), takeoffBaseId: 'imp-a' },
  },
  'face-sem-base': {
    missionMode: 'face',
    faceConfig: { baseline: [toLL(705, 1050), toLL(900, 1050)] },
  },
  circular: {
    missionMode: 'circular',
    bases: [{ ...BASE_A, point: toLL(1450, 1050) }],
    circularConfig: { radiusM: 150, overlapPct: 25 },
  },
}

for (const [nome, projecto] of Object.entries(CASOS))
  scenario(`papel-${nome}`, async () => {
    const { page, errors } = await comProjecto({ area: fx.rect }, projecto)
    await exportReady(page)
    await page.waitForTimeout(1500)
    const [ficheiro, caminho] = await download(
      page,
      headerExport(page),
      join(OUT, `papel-${nome}.bin`),
    )
    const kmz = await voosDoFicheiro(ficheiro, caminho)
    check(`papel, ${nome}: há voos no ficheiro`, kmz.length > 0, ficheiro)

    // o relatório
    await page
      .getByRole('button', { name: /^Relatório/ })
      .first()
      .click()
    const rep = page.locator('.rep-root')
    await rep.waitFor()
    const linhas = await rep.getByTestId('report-block-row').allInnerTexts()
    const texto = (await rep.innerText()).replace(/\s+/g, ' ')
    check(
      `papel, ${nome}: o relatório tem um voo por KMZ, com a distância dele`,
      linhas.length === kmz.length &&
        kmz.every((k) => linhas.some((l) => l.includes(`${k.km} km`))),
      `${kmz.map((k) => k.km)} | ${linhas.join(' / ').replace(/\s+/g, ' ')}`,
    )
    const modo = { corredor: 'Corredor', orbita: 'Órbita', circular: 'Circular' }[nome] ?? 'Face'
    check(
      `papel, ${nome}: diz o modo, e não a Área`,
      texto.includes(`Modo ${modo} ·`) &&
        !texto.includes('Contorno da área') === (nome !== 'circular'),
      texto.slice(0, 400),
    )
    await page.keyboard.press('Escape')

    // as fichas de campo e o registo de voos
    await page
      .getByRole('button', { name: /Checklist de campo/ })
      .first()
      .click()
    await page.locator('.chk-root').waitFor()
    await page.getByTestId('base-sheet-card').first().click()
    const ficha = page.getByTestId('base-sheet').first()
    await ficha.waitFor()
    const voos = await ficha.getByTestId('base-sheet-flight').evaluateAll((els) =>
      els.map((e) => ({
        texto: e.innerText,
        alturas: e.querySelector('[data-testid="base-sheet-heights"]').innerText,
        rth: e.querySelector('[data-testid="base-sheet-flight-rth"]').innerText,
        min: Number(/(\d+) min/.exec(e.innerText)?.[1]),
      })),
    )
    for (const k of kmz) {
      const v = voos.find((x) => x.texto.includes(k.file))
      const [lo, hi] = v ? alturasDe(v.alturas) : []
      check(
        `papel, ${nome}: a ficha tem o ${k.file} com as alturas, o RTH e o tempo do KMZ`,
        Boolean(v) &&
          lo === k.lo &&
          hi === k.hi &&
          v.rth.trim() === k.rth &&
          v.min >= Math.floor(k.min),
        `${JSON.stringify(k)} | ${JSON.stringify(v)}`,
      )
    }
    check(
      `papel, ${nome}: a ficha tem os voos do ficheiro e mais nenhum`,
      voos.length === kmz.length,
      `${voos.length} de ${kmz.length}`,
    )
    if (nome === 'face-sem-base')
      check(
        'papel, face sem base: a ficha diz que as alturas contam do chão do alvo',
        /Sem base marcada\. As alturas do ficheiro contam do chão do alvo/.test(
          (await ficha.innerText()).replace(/\s+/g, ' '),
        ),
      )
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: /Importar blocos do plano/ }).click()
    const registo = page.getByRole('table', { name: /Registo de voos/ })
    const previstos = await registo
      .locator('tbody tr')
      .evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll('input')].map((i) => i.value)))
    check(
      `papel, ${nome}: o registo de voos é o deste separador`,
      previstos.length === kmz.length &&
        previstos.every((r, i) => Math.abs(Number(r[1]) - voos[i].min) <= 1),
      JSON.stringify(previstos.map((r) => r.slice(0, 2))),
    )
    check(`papel, ${nome}: sem erros`, errors.length === 0, errors.join(' | '))
  })

// A Área com relevo, duas bases, a figura de calibração e zonas a não sobrevoar: cada voo da
// ficha com as alturas (que descem abaixo da descolagem) e o RTH do seu KMZ
const retangulo = (x0, y0, x1, y1) => [toLL(x0, y0), toLL(x1, y0), toLL(x1, y1), toLL(x0, y1)]
scenario('papel-area-magnetometro', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect },
    {
      drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
      battery: { batteryId: 'TB60', usefulMin: 25 },
      ring: retangulo(200, 150, 1700, 1050),
      bases: [
        { ...BASE_A, point: toLL(700, 570) },
        { ...BASE_A, id: 'imp-b', label: 'B', point: toLL(1210, 350) },
      ],
      split: { mode: 'blocks', noFlyMarginM: 10, outsideZones: [retangulo(560, 350, 640, 420)] },
      params: {
        magCalibration: true,
        magCalPlaced: true,
        magCalLon: toLL(400, 200)[0],
        magCalLat: toLL(400, 200)[1],
      },
      terrainFollow: { enabled: true, tolerance: 5 },
    },
  )
  // o relevo de um ficheiro não vai no projecto: volta a escolher-se
  await page.locator('input[accept=".tif,.tiff"]').first().setInputFiles(fx.dem)
  await page.waitForTimeout(3000)
  await exportReady(page)
  await page.waitForTimeout(1500)
  const [ficheiro, caminho] = await download(page, headerExport(page), join(OUT, 'papel-mag.bin'))
  const kmz = await voosDoFicheiro(ficheiro, caminho)
  await page
    .getByRole('button', { name: /Checklist de campo/ })
    .first()
    .click()
  await page.locator('.chk-root').waitFor()
  // as folhas só existem enquanto se imprimem: guarda-se o que lá está
  await page.evaluate(() => {
    window.print = () => {
      const f = document.querySelector('[data-testid="sheets-print"]')
      window.__folhas = {
        texto: f.textContent,
        voos: [...f.querySelectorAll('[data-testid="base-sheet-flight"]')].map((e) => ({
          texto: e.textContent,
          alturas: e.querySelector('[data-testid="base-sheet-heights"]').textContent,
          rth: e.querySelector('[data-testid="base-sheet-flight-rth"]').textContent.trim(),
        })),
      }
    }
  })
  await page.getByTestId('sheets-print-all').click()
  await page.waitForFunction(() => window.__folhas)
  const folhas = await page.evaluate(() => window.__folhas)
  const { voos } = folhas
  const mal = kmz.filter((k) => {
    const v = voos.find((x) => x.texto.includes(k.file))
    const [lo, hi] = v ? alturasDe(v.alturas) : []
    return !v || lo !== k.lo || hi !== k.hi || v.rth !== k.rth
  })
  check(
    'papel, área: cada voo da ficha tem as alturas e o RTH do seu KMZ',
    kmz.length > 2 && voos.length === kmz.length && mal.length === 0,
    JSON.stringify({ mal, voos: voos.map((v) => [v.alturas, v.rth]) }),
  )
  check(
    'papel, área: o caso tem alturas diferentes no mesmo voo, e uma abaixo da descolagem',
    kmz.some((k) => k.lo < 0) && kmz.every((k) => k.lo < k.hi),
    kmz.map((k) => `${k.lo}/${k.hi}`).join(' '),
  )
  const texto = folhas.texto.replace(/\s+/g, ' ')
  check(
    'papel, área: o voo da calibração confere-se pela figura, e a ficha diz as zonas',
    /só a calibração: oito de/.test(texto) && /Zonas a não sobrevoar: Z1, com 10 m/.test(texto),
    texto.slice(0, 1500),
  )
  check('papel, área: sem erros', errors.length === 0, errors.join(' | '))
})

scenario('relatorio-sem-area', async () => {
  const { page, errors } = await comProjecto({ area: fx.rect }, CASOS['face-sem-base'])
  const p = await page.evaluate(() => {
    const k = 'dji-mission-planner:project:v1'
    const x = JSON.parse(localStorage.getItem(k))
    delete x.ring
    localStorage.setItem(k, JSON.stringify(x))
    return x.missionMode
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('preflight-pill').waitFor({ state: 'attached' })
  await exportReady(page)
  const botao = page.getByRole('button', { name: /^Relatório/ }).first()
  check('sem área, a Face tem relatório', p === 'face' && (await botao.isEnabled()))
  check('relatório sem área: sem erros', errors.length === 0, errors.join(' | '))
})
