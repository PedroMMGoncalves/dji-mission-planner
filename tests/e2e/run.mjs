/**
 * E2E sobre a build de produção, em Chromium headless.
 *
 * O que as suites em Node não conseguem ver é a ligação entre o painel, o
 * estado e a exportação — foi aí que viveram os defeitos que só o browser
 * apanhou: o plano do corredor nulo fora do seu separador, o modo que não
 * chegava ao componente, as ligações do terrain follow a 17,8 m do solo.
 * Aqui faz-se o que um operador faria — importar um polígono e um MDT,
 * ligar modos, exportar — e mede-se o ficheiro que sairia para o comando.
 *
 *   npm run build && npm run test:e2e
 *
 * Os cenários estão em cenarios/ (todos os .mjs da pasta correm) e o que
 * partilham em apoio/. Cada trabalhador tem o seu browser e cada página o seu
 * contexto: nenhum cenário vê o armazenamento de outro.
 *
 * Variáveis: E2E_ONLY (nomes de cenários, separados por vírgula), E2E_WORKERS
 * (cenários ao mesmo tempo; por omissão um por cada quatro processadores, até
 * 6), E2E_SHARD (a parte i de n dos cenários, «1/4»), E2E_PORT (4173),
 * E2E_CHROMIUM (caminho de um Chromium local em vez do que o Playwright
 * instala), E2E_OUT (pasta das capturas em falha e do tempos.json, os segundos
 * de cada cenário), E2E_CPU (abranda o processador das páginas tantas vezes, «6»,
 * para repetir aqui o que só falha numa máquina lenta), E2E_COBERTURA=1 (cobertura do código do ecrã sobre a build
 * com mapas de fontes: `npm run test:e2e:cobertura`, ver cobertura.mjs).
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { DIST, OUT, cobertura } from './apoio/ambiente.mjs'
import { cenarios, correr } from './apoio/contas.mjs'
import { servir } from './apoio/servidor.mjs'
import { gravarReferencia } from './impressoes.mjs'

const erroDeUso = (msg) => {
  console.error(msg)
  process.exit(2)
}
const WORKERS = Number(
  process.env.E2E_WORKERS || Math.min(6, Math.max(1, Math.floor(availableParallelism() / 4))),
)
if (!Number.isInteger(WORKERS) || WORKERS < 1)
  erroDeUso(`E2E_WORKERS tem de ser um inteiro positivo: ${process.env.E2E_WORKERS}`)
const [parte, partes] = (process.env.E2E_SHARD || '1/1').split('/').map(Number)
if (!Number.isInteger(parte) || !Number.isInteger(partes) || parte < 1 || parte > partes)
  erroDeUso(`E2E_SHARD tem de ser i/n, com i de 1 a n: ${process.env.E2E_SHARD}`)

if (!existsSync(join(DIST, 'index.html')))
  erroDeUso(
    `sem ${DIST}/index.html — corra ${cobertura ? 'npm run test:e2e:cobertura' : 'npm run build'} primeiro`,
  )
mkdirSync(OUT, { recursive: true })

const pasta = new URL('./cenarios/', import.meta.url)
for (const f of readdirSync(pasta).sort())
  if (f.endsWith('.mjs')) await import(new URL(f, pasta).href)

/* ---- que cenários, e por que ordem --------------------------------------- */
const ONLY = process.env.E2E_ONLY ? process.env.E2E_ONLY.split(',') : null
// o tamanho do código (mais uma parcela fixa, a de abrir a página) faz de
// estimativa do tempo: os maiores primeiro, para nenhum ficar a correr sozinho
// no fim e as partes saírem equilibradas
const peso = (c) => 3000 + c.fn.toString().length
const porPeso = cenarios
  .filter((c) => !ONLY || ONLY.includes(c.nome))
  .sort((a, b) => peso(b) - peso(a))
const cargas = Array.from({ length: partes }, () => ({ peso: 0, lista: [] }))
for (const c of porPeso) {
  const menor = cargas.reduce((a, b) => (b.peso < a.peso ? b : a))
  menor.peso += peso(c)
  menor.lista.push(c)
}
const fila = cargas[parte - 1].lista.filter((c) => !c.sozinho)
const sozinhos = cargas[parte - 1].lista.filter((c) => c.sozinho)

/* ---- corrida --------------------------------------------------------------- */
const pararServidor = await servir()
const contas = []
const abrirBrowser = () =>
  chromium.launch({
    headless: true,
    executablePath: process.env.E2E_CHROMIUM || undefined,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--no-sandbox',
    ],
  })
async function trabalhador(browser, lista) {
  while (lista.length > 0) {
    const c = lista.shift()
    // um de cada vez, as linhas saem logo; vários, saem juntas no fim de cada
    // cenário, para não se misturarem
    const linhas = []
    const escreve = WORKERS === 1 ? (l) => console.log(l) : (l) => linhas.push(l)
    contas.push(await correr(c, browser, escreve))
    if (linhas.length) console.log(linhas.join('\n'))
  }
}
const browsers = await Promise.all(
  Array.from({ length: Math.min(WORKERS, Math.max(1, fila.length)) }, abrirBrowser),
)
await Promise.all(browsers.map((b) => trabalhador(b, fila)))
await trabalhador(browsers[0], sozinhos)
if (cobertura) await cobertura.recolherAbertas()
// um Edge que não acaba de fechar prendia o fim da corrida 3 minutos: não se
// espera por ele, e o process.exit mata o que ficar aberto
await Promise.race([
  Promise.all(browsers.map((b) => b.close())),
  new Promise((r) => setTimeout(r, 10000)),
])
pararServidor()
gravarReferencia()

/* ---- contas ---------------------------------------------------------------- */
const passes = contas.reduce((s, c) => s + c.passes, 0)
let fails = contas.reduce((s, c) => s + c.fails, 0)
writeFileSync(
  join(OUT, 'tempos.json'),
  `${JSON.stringify(
    contas.sort((a, b) => b.s - a.s).map((c) => ({ ...c, s: Number(c.s.toFixed(1)) })),
    null,
    2,
  )}\n`,
)
// o relatório da cobertura vem antes do veredicto; se falhar, o comando
// falha, mas as contas do E2E são as mesmas
const coberturaOk = cobertura ? await cobertura.relatorio(join(OUT, 'cobertura')) : true
// um E2E_ONLY com um nome que não existe não «passa» com 0 cenários (M3-T14)
if (ONLY) {
  const desconhecidos = ONLY.filter((n) => !cenarios.some((c) => c.nome === n))
  if (desconhecidos.length) {
    fails += 1
    console.log(`FAIL  E2E_ONLY com cenários que não existem: ${desconhecidos.join(', ')}`)
  }
}
if (passes + fails === 0) {
  fails += 1
  console.log('FAIL  nenhuma verificação correu')
}
console.log(`\n${passes} PASS, ${fails} FAIL`)
if (fails > 0) {
  console.log(`capturas e ficheiros em ${OUT}`)
  process.exit(1)
}
if (!coberturaOk) process.exit(1)
console.log('E2E: TODOS OS CENARIOS PASSARAM')
process.exit(0)
