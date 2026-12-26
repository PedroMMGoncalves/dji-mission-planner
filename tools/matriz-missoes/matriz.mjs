#!/usr/bin/env node
/**
 * Matriz de missões: combina aeronave, payload, modo, divisão, forma, opções,
 * ângulo, bases, alcance visual e relevo; planeia cada combinação com o motor
 * da aplicação, exporta o KMZ, valida-o e verifica as garantias do planeador
 * (tempo, tamanho do voo, cobertura, zonas...). Ver README.md nesta pasta.
 *
 *   node tools/matriz-missoes/matriz.mjs [opções]
 *     --curta            só o subconjunto do CI
 *     --verificar        compara as contagens com o esperado.json (implica --curta)
 *     --gravar           escreve o esperado.json (implica --curta)
 *     --modo=<modo>      area, mag, corredor, circular, face, orbita ou inspeccao
 *     --so=<texto>       só as combinações com este texto no identificador
 *     --max=<n>          uma amostra de n, a passo igual
 *     --trabalhadores=<n>
 *
 * Sai com 1 se houver um ERRO, ou diferenças com --verificar. O pormenor de
 * cada combinação com achados fica em .cache/matriz-missoes/resultados.jsonl.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { idDe, todasAsCombinacoes } from './combinacoes.mjs'
import { correrTodas } from './execucao.mjs'
import { agrupar, diferencas, erros, escrever, resumo } from './relatorio.mjs'
import { subconjuntoCurto } from './subconjunto.mjs'

const raiz = new URL('../../', import.meta.url)
const pastaEsperado = new URL('docs/validacao/matriz-missoes/', raiz)
const ficheiroEsperado = new URL('esperado.json', pastaEsperado)
const pastaSaida = new URL('.cache/matriz-missoes/', raiz)

// deixa um núcleo livre quando os há; acima de 14 a memória pesa mais
const nucleos = os.availableParallelism()
const porOmissao = Math.min(14, nucleos > 4 ? nucleos - 1 : nucleos)

const { values: op } = parseArgs({
  options: {
    curta: { type: 'boolean', default: false },
    verificar: { type: 'boolean', default: false },
    gravar: { type: 'boolean', default: false },
    modo: { type: 'string' },
    so: { type: 'string' },
    max: { type: 'string', default: '0' },
    trabalhadores: { type: 'string', default: String(porOmissao) },
  },
})
const inteiro = (nome) => {
  const n = Number(op[nome])
  if (!Number.isInteger(n) || n < 0) throw new Error(`--${nome}: esperava um número inteiro`)
  return n
}

function escolher() {
  const comEsperado = op.verificar || op.gravar
  if (comEsperado && (op.modo || op.so || op.max !== '0')) {
    throw new Error(
      '--verificar e --gravar são para o subconjunto inteiro, sem --modo, --so nem --max',
    )
  }
  let casos = todasAsCombinacoes()
  if (op.curta || comEsperado) casos = subconjuntoCurto(casos)
  if (op.modo) casos = casos.filter((c) => c.kind === op.modo)
  if (op.so) casos = casos.filter((c) => idDe(c).includes(op.so))
  const max = inteiro('max')
  if (max && casos.length > max) {
    const passo = casos.length / max
    casos = Array.from({ length: max }, (_, i) => casos[Math.floor(i * passo)])
  }
  if (!casos.length) throw new Error('nenhuma combinação com estes filtros')
  return casos
}

const casos = escolher()
const trabalhadores = Math.max(1, inteiro('trabalhadores'))
const t0 = Date.now()
const segundos = () => ((Date.now() - t0) / 1000).toFixed(0)
// prioridade baixa: a matriz inteira demora, e a máquina continua a servir
try {
  os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL)
} catch {
  // sem permissão para mudar a prioridade: corre com a que tem
}
console.log(`${casos.length} combinações, ${trabalhadores} trabalhador(es)`)
let ditas = 0
const resultados = await correrTodas(casos, {
  trabalhadores,
  progresso: (feitas) => {
    if (feitas - ditas < 2000) return
    ditas = feitas
    console.log(`... ${feitas}/${casos.length} em ${segundos()} s`)
  },
})

mkdirSync(pastaSaida, { recursive: true })
const linhas = casos
  .map((c, i) => ({ id: idDe(c), ...resultados[i] }))
  .filter((r) => r.achados.length)
  .map((r) => JSON.stringify(r) + '\n')
writeFileSync(new URL('resultados.jsonl', pastaSaida), linhas.join(''))

const grupos = agrupar(casos, resultados)
console.log(escrever(grupos).join('\n'))
console.log(`\n${casos.length} combinações em ${segundos()} s`)

const comErro = erros(grupos)
if (comErro.length) {
  console.error(`\nERROS (${comErro.length} classes):\n  ${comErro.join('\n  ')}`)
  process.exitCode = 1
}
if (op.gravar) {
  // um ERRO não se grava como esperado: corrige-se, ou aceita-se em aceites.mjs
  if (comErro.length) console.error('\nesperado.json não foi escrito.')
  else {
    mkdirSync(pastaEsperado, { recursive: true })
    writeFileSync(ficheiroEsperado, JSON.stringify(resumo(grupos), null, 2) + '\n')
    console.log(`\nescrito ${fileURLToPath(ficheiroEsperado)}`)
  }
}
if (op.verificar) {
  const dif = diferencas(JSON.parse(readFileSync(ficheiroEsperado, 'utf8')), grupos)
  if (dif.length) {
    console.error(`\nAs contagens mudaram (esperado -> obtido):\n${dif.join('\n')}`)
    console.error(
      '\nSe a mudança é a que se queria: npm run matriz:update-golden, e o diff no commit.',
    )
    process.exitCode = 1
  } else console.log('\ncontagens iguais às do esperado.json')
}
