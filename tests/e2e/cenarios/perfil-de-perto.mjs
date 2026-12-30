import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { inv, modo, reach } from '../apoio/painel.mjs'

// O perfil visto de perto: linha a linha, o botão do ponto mais baixo, a roda, dois dedos e
// a tira do percurso inteiro, no computador e num telemóvel.

const GEO = /^(Geofísica|Geophysics)$/

async function abrir(page) {
  const { el } = await reach(page, 'area', inv.btn(/Perfil de elevação|elevation profile/))
  await el.click()
  const perfil = page.getByTestId('elevation-profile')
  await perfil.waitFor({ timeout: 10000 })
  await perfil.getByTestId('profile-chart').waitFor({ timeout: 10000 })
  return perfil
}
const janela = async (perfil) => {
  const c = perfil.getByTestId('profile-chart')
  return [Number(await c.getAttribute('data-from')), Number(await c.getAttribute('data-to'))]
}
const largura = ([a, b]) => b - a
const num = (s) =>
  Number(
    String(s)
      .replace('−', '-')
      .match(/-?\d+(\.\d+)?/)[0],
  )

scenario('perfil-de-perto', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await modo(page, GEO)
  await exportReady(page)
  const perfil = await abrir(page)
  const linha = perfil.getByTestId('profile-line')
  const folga = await perfil.getByTestId('profile-clearance-value').innerText()
  const tudo = await janela(perfil)

  check(
    'perfil: abre na altura ao terreno, com o percurso inteiro e a faixa da altura pedida',
    (await perfil.getByTestId('profile-mode-height').getAttribute('aria-pressed')) === 'true' &&
      tudo[0] === 0 &&
      (await perfil.getByTestId('profile-band').count()) === 1 &&
      (await perfil.getByTestId('profile-whole').isDisabled()) &&
      /^\d+ linhas$/.test(await linha.innerText()),
    `${tudo.join('–')} m · ${await linha.innerText()}`,
  )
  await perfil.screenshot({ path: join(OUT, 'perfil-altura.png') })

  await perfil.getByTestId('profile-go-lowest').click()
  const perto = await janela(perfil)
  check(
    'perfil: «Ir ao ponto mais baixo» mostra a linha dele, com o mesmo valor',
    largura(perto) < largura(tudo) / 4 &&
      (await perfil.getByTestId('profile-worst').textContent()).trim() === folga.trim() &&
      /^(Linha|Controlo) \d+ de \d+$/.test(await linha.innerText()),
    `${perto.join('–')} m · ${await linha.innerText()} · ${folga}`,
  )
  await perfil.screenshot({ path: join(OUT, 'perfil-linha.png') })

  // da primeira à última: cada linha uma vez, as de controlo contadas à parte
  await perfil.getByTestId('profile-whole').click()
  const seguinte = perfil.getByTestId('profile-next')
  const nomes = []
  let minimo = Infinity
  while (nomes.length < 400 && !(await seguinte.isDisabled())) {
    await seguinte.click()
    nomes.push(await linha.innerText())
    minimo = Math.min(minimo, num(await perfil.getByTestId('profile-worst').textContent()))
  }
  const n = (re) => nomes.filter((x) => re.test(x)).length
  const totais = (re) => new Set(nomes.filter((x) => re.test(x)).map((x) => x.split(' de ')[1]))
  check(
    'perfil: «Linha seguinte» passa por todas, uma vez cada, com as de controlo à parte',
    new Set(nomes).size === nomes.length &&
      n(/^Linha/) > 1 &&
      n(/^Controlo/) > 0 &&
      [...totais(/^Linha/)].join() === String(n(/^Linha/)) &&
      [...totais(/^Controlo/)].join() === String(n(/^Controlo/)),
    `${n(/^Linha/)} linhas, ${n(/^Controlo/)} de controlo · ${nomes[0]} … ${nomes.at(-1)}`,
  )
  check(
    'perfil: o mínimo das linhas não fica abaixo do da rota',
    minimo >= num(folga) - 0.051,
    `${minimo} m nas linhas, ${folga} na rota`,
  )

  await perfil.getByTestId('profile-whole').click()
  const caixa = await perfil.getByTestId('profile-chart').boundingBox()
  await page.mouse.move(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2)
  await page.mouse.wheel(0, -900)
  await page.waitForTimeout(150)
  const roda = await janela(perfil)
  const leitura = await perfil.getByTestId('profile-reading').textContent()
  await page.mouse.down()
  await page.mouse.move(caixa.x + caixa.width / 2 - 200, caixa.y + caixa.height / 2, { steps: 4 })
  await page.mouse.up()
  const arrastada = await janela(perfil)
  check(
    'perfil: a roda aproxima, arrastar move a janela, e a leitura diz a altura',
    largura(roda) < largura(tudo) * 0.6 &&
      Math.abs(largura(arrastada) - largura(roda)) <= 2 &&
      arrastada[0] > roda[0] &&
      / m do terreno.*altitude/.test(leitura),
    `${roda.join('–')} → ${arrastada.join('–')} m · ${leitura}`,
  )

  await perfil.getByTestId('profile-mode-altitude').click()
  check(
    'perfil: «Altitude» guarda a janela e larga a faixa',
    (await janela(perfil)).join() === arrastada.join() &&
      (await perfil.getByTestId('profile-band').count()) === 0,
  )
  const tira = await perfil.getByTestId('profile-strip').boundingBox()
  await perfil.getByTestId('profile-whole').click()
  await page.mouse.click(tira.x + tira.width * 0.02, tira.y + tira.height / 2)
  const [alvo, tocada] = [tudo[1] * 0.02, await janela(perfil)]
  check(
    'perfil: um toque na tira leva à linha',
    /^Linha \d+ de/.test(await linha.innerText()) && tocada[0] <= alvo && alvo <= tocada[1],
    `${await linha.innerText()}: ${tocada.join('–')} m, toque a ${Math.round(alvo)} m`,
  )
  await perfil.screenshot({ path: join(OUT, 'perfil-altitude.png') })
  check('perfil de perto: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})

scenario('perfil-de-perto-telemovel', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await modo(page, GEO)
  await exportReady(page)
  const perfil = await abrir(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(300)
  const grafico = perfil.getByTestId('profile-chart')
  await grafico.scrollIntoViewIfNeeded()
  const m = await grafico.evaluate((svg) => {
    const k = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width
    const letras = [...svg.querySelectorAll('text')].map((t) => Number(t.getAttribute('font-size')))
    return { letra: Math.min(...letras) * k, largura: svg.getBoundingClientRect().width }
  })
  check(
    'perfil no telemóvel: o texto do gráfico lê-se e cabe no ecrã',
    m.letra >= 11.5 && m.largura <= 390,
    `${m.letra.toFixed(1)} px, gráfico de ${Math.round(m.largura)} px`,
  )
  const antes = await janela(perfil)
  // dois dedos a afastarem-se
  await grafico.evaluate((svg) => {
    const r = svg.getBoundingClientRect()
    const y = r.top + r.height / 2
    const ev = (tipo, id, x) =>
      svg.dispatchEvent(
        new PointerEvent(tipo, {
          pointerId: id,
          pointerType: 'touch',
          clientX: r.left + x,
          clientY: y,
          bubbles: true,
        }),
      )
    svg.setPointerCapture = () => {}
    ev('pointerdown', 11, 150)
    ev('pointerdown', 12, 200)
    ev('pointermove', 12, 300)
    ev('pointerup', 11, 150)
    ev('pointerup', 12, 300)
  })
  const depois = await janela(perfil)
  check(
    'perfil no telemóvel: dois dedos aproximam',
    largura(depois) < largura(antes) * 0.5,
    `${antes.join('–')} → ${depois.join('–')} m`,
  )
  await perfil.getByTestId('profile-go-lowest').click()
  await grafico.scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(OUT, 'perfil-telemovel.png') })
  check('perfil no telemóvel: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})
