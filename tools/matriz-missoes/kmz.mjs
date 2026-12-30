/**
 * Exporta os voos como a aplicação (o zip com um KMZ por voo), volta a abrir os
 * ficheiros e verifica-os.
 */
import JSZip from 'jszip'
import { buildBlocksZip } from '../../src/utils/exporters.js'
import { validateKmz } from '../../tests/lib/wpml-conformidade.mjs'
import { erro, recusa } from './achados.mjs'

/**
 * A validação completa contra a especificação é cara: faz-se ao primeiro, ao do
 * meio, ao último e ao maior ficheiro de cada combinação. Os outros têm só de
 * abrir, sem valores inválidos e com os waypoints todos.
 */
function escolherParaValidar(ficheiros, voos) {
  const maior = voos.reduce((m, v) => (v.waypoints.length > m.waypoints.length ? v : m), voos[0])
  const meio = ficheiros.length >> 1
  const i = [0, ficheiros.length - 1, ficheiros.indexOf(`${maior.name}.kmz`), meio]
  return new Set(i.filter((k) => k >= 0 && k < ficheiros.length))
}

/** Nomes repetidos no zip: um voo escrevia por cima do outro. */
function* nomesUnicos(voos) {
  const vistos = new Set()
  for (const { name } of voos) {
    if (vistos.has(name)) yield erro('kmz-nome-repetido', name)
    vistos.add(name)
  }
}

/** Um valor não finito no ficheiro: o comando recusa-o ou, pior, lê 0. */
function* semValoresInvalidos(nome, texto) {
  if (/NaN|Infinity|undefined|>null</.test(texto)) yield erro('wpml-nao-finito', nome)
}

/**
 * O ficheiro leva todos os waypoints do voo, pela ordem, e a mais só os que partem um troço
 * comprido: nenhum passa dos 2000 m que a DJI aceita.
 */
function* waypointsTodos(nome, waylines, voos) {
  const pontos = [...waylines.matchAll(/<coordinates>([^,<]+),([^,<]+)/g)].map((m) => [
    Number(m[1]),
    Number(m[2]),
  ])
  const troco = (a, b) =>
    Math.hypot(
      (b[0] - a[0]) * 111320 * Math.cos(((a[1] + b[1]) * Math.PI) / 360),
      (b[1] - a[1]) * 110950,
    )
  const plano = voos.find((v) => `${v.name}.kmz` === nome)?.waypoints ?? []
  const igual = (p, q) => Math.abs(p[0] - q[0]) < 2e-8 && Math.abs(p[1] - q[1]) < 2e-8
  let k = 0
  for (const p of pontos) if (k < plano.length && igual(p, plano[k])) k += 1
  const compridos = plano.slice(1).reduce((n, p, i) => {
    const m = troco(plano[i], p)
    return n + (m > 1940 ? Math.ceil(m / 1940) : 0)
  }, 0)
  if (!plano.length || k !== plano.length || pontos.length > plano.length + compridos)
    yield erro('wpml-n-waypoints', `${nome}: ${pontos.length} != ${plano.length}`)
  const maior = pontos.slice(1).reduce((m, p, i) => Math.max(m, troco(pontos[i], p)), 0)
  if (maior > 2000) yield erro('wpml-troco-comprido', `${nome}: ${Math.round(maior)} m`)
}

async function lerSemValidar(bytes) {
  const z = await JSZip.loadAsync(bytes)
  return {
    errors: [],
    template: await z.file('wpmz/template.kml')?.async('string'),
    waylines: await z.file('wpmz/waylines.wpml')?.async('string'),
  }
}

/**
 * @param {any[]} params os parâmetros de exportação, um por voo
 * @returns {Promise<{achados: any[], kmz: number, validados: number}>}
 */
export async function verificarKmz(params) {
  const voos = params.map((f, i) => ({ ...f, id: i + 1, name: f.name || `m_${i + 1}` }))
  const achados = [...nomesUnicos(voos)]
  if (achados.length) return { achados, kmz: 0, validados: 0 }
  let zip
  try {
    // a data de criação é fixa: a mesma combinação dá sempre o mesmo ficheiro
    zip = await buildBlocksZip({ createTimeMs: 1760000000000, ...params[0] }, voos)
  } catch (e) {
    const prevista = e?.code || e?.name === 'MissionExportError'
    const achado = prevista ? recusa : erro
    achados.push(achado(`exportacao:${e?.code ?? e?.name}`, String(e?.message ?? e)))
    return { achados, kmz: 0, validados: 0 }
  }
  const fora = await JSZip.loadAsync(await zip.arrayBuffer())
  const ficheiros = Object.keys(fora.files).filter((f) => f.endsWith('.kmz'))
  if (ficheiros.length !== voos.length) {
    achados.push(erro('kmz-em-falta', `${ficheiros.length}/${voos.length}`))
  }
  const validar = escolherParaValidar(ficheiros, voos)
  for (const [i, nome] of ficheiros.entries()) {
    const bytes = await fora.file(nome).async('arraybuffer')
    const lido = await (validar.has(i) ? validateKmz(bytes) : lerSemValidar(bytes))
    const { errors, template, waylines } = lido
    if (!validar.has(i) && (!template || !waylines)) {
      achados.push(erro('kmz-sem-ficheiros', nome))
      continue
    }
    for (const e of errors.slice(0, 5)) {
      const onde = e.id ?? e.element ?? e.path ?? ''
      achados.push(erro(`wpml:${e.code}:${onde}`, JSON.stringify(e).slice(0, 300)))
    }
    achados.push(...semValoresInvalidos(nome, template + waylines))
    achados.push(...waypointsTodos(nome, waylines, voos))
  }
  return { achados, kmz: ficheiros.length, validados: validar.size }
}
