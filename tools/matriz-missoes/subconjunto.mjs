/**
 * O subconjunto curto, para o CI: poucas combinações, sempre as mesmas, em que
 * cada par de valores do mesmo modo aparece pelo menos uma vez (cada
 * equipamento com cada divisão, cada divisão com cada forma, cada forma com
 * cada opção...), mais os trios de TRIOS e as combinações de FRAGEIS.
 */
import { idDe, peso } from './combinacoes.mjs'

/**
 * Trios que também aparecem todos: a forma é que parte as linhas, e o que a
 * divisão faz com elas depende do ângulo (área) ou das linhas de controlo e de
 * calibração (magnetómetro).
 */
const TRIOS = {
  area: ['split', 'shape', 'angle'],
  mag: ['split', 'shape', 'opt'],
}

/** Combinações fixas: casos no limite, que os pares e os trios não garantem. */
export const FRAGEIS = [
  // dois pontos do bordo da tira a mais de 0,75 espaçamentos (ver aceites.mjs)
  'area|a=M300RTK|p=P1|m=|split=battery|shape=estreita|opt=simples|angle=85|nb=0|vlos=500|tf=0',
  // a figura de calibração voa sozinha
  'mag|a=M400|p=R3|m=|split=blocks|shape=estreita|opt=ov1cal|angle=0|nb=0|vlos=500|tf=0|form=rect',
  // a ida e volta à base passa o tempo útil por segundos
  'area|a=M4T|p=M4T_THERMAL|m=|split=battery|shape=interdita|opt=simples|angle=85|nb=1|vlos=500|tf=0',
  'mag|a=M300RTK|p=R3|m=|split=blocks|shape=interdita|opt=ov1cal|angle=0|nb=1|vlos=1000|tf=1|form=rect',
  'mag|a=M400|p=R3|m=|split=lines|shape=buraco|opt=ov1cal|angle=137|nb=0|vlos=500|tf=1|form=rect',
  // a ligação que mais sai da célula, no braço do U
  'area|a=M4T|p=M4T_WIDE|m=|split=battery|shape=U|opt=amarra|angle=0|nb=0|vlos=1000|tf=0',
  // subida acima do que a aeronave dá, com relevo
  'area|a=M300RTK|p=P1|m=|split=battery|shape=buraco|opt=nadir|angle=45|nb=0|vlos=500|tf=1',
  'corredor|a=M3E|p=M3E_WIDE|m=|axis=curva|photoMode=waypoint|alt=100|buf=200|stops=all|split=battery|tf=1',
  // fora do raio, e à vista só porque o relevo reduziu a zona da base
  'mag|a=M400|p=R3|m=|split=area|shape=interdita|opt=ov1margem|angle=0|nb=3|vlos=500|tf=1|form=rect',
]

/** Os valores de uma combinação; a aeronave e o payload contam como um só. */
function valoresDe({ kind: _kind, a, p, m, ...resto }) {
  return [`eq=${a}+${p}${m}`, ...Object.entries(resto).map(([k, v]) => `${k}=${v}`)]
}

/** Os pares (e o trio do modo) que uma combinação cobre. */
function gruposDe(c) {
  const v = valoresDe(c)
  const pares = v.flatMap((x, i) => v.slice(i + 1).map((y) => `${x}&${y}`))
  const trio = TRIOS[c.kind]?.map((k) => `${k}=${c[k]}`).join('&')
  return trio ? [...pares, trio] : pares
}

/** Escolhe, uma a uma, a combinação que traz mais grupos novos; em empate, a mais simples. */
function cobrirGrupos(casos) {
  const numeros = new Map()
  const numeroDe = (grupo) => {
    if (!numeros.has(grupo)) numeros.set(grupo, numeros.size)
    return numeros.get(grupo)
  }
  const grupos = casos.map((c) => gruposDe(c).map(numeroDe))
  const pesos = casos.map((c) => peso(c))
  const falta = new Uint8Array(numeros.size).fill(1)
  const escolhidas = []
  for (;;) {
    let melhor = -1
    let ganho = 0
    grupos.forEach((gs, i) => {
      let n = 0
      for (const k of gs) n += falta[k]
      if (n > ganho || (n === ganho && n > 0 && pesos[i] < pesos[melhor])) {
        melhor = i
        ganho = n
      }
    })
    if (ganho === 0) return escolhidas
    escolhidas.push(casos[melhor])
    for (const k of grupos[melhor]) falta[k] = 0
  }
}

/** O subconjunto, pela ordem da matriz inteira. */
export function subconjuntoCurto(todas) {
  const porModo = Map.groupBy(todas, (c) => c.kind)
  const escolhidas = new Set([...porModo.values()].flatMap(cobrirGrupos))
  const porId = new Map(todas.map((c) => [idDe(c), c]))
  for (const id of FRAGEIS) {
    if (!porId.has(id)) throw new Error(`FRAGEIS: não há a combinação ${id}`)
    escolhidas.add(porId.get(id))
  }
  return todas.filter((c) => escolhidas.has(c))
}
