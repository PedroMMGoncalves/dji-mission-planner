/**
 * Verificações de um voo só, iguais em todos os modos. Um voo é
 * { rotulo, waypoints, ritmo }, feito por criarVoo.
 */
import { AIRCRAFT } from '../../src/data/drones.js'
import { routeClearance } from '../../src/mission/clearance.js'
import { MIN_WAYPOINT_DIST_M } from '../../src/mission/limits/terrain.js'
import { WAYPOINT_SOFT_LIMIT } from '../../src/mission/preflight.js'
import { routeChecks } from '../../src/mission/uncertainty.js'
import { MAX_WAYPOINTS_PER_ROUTE } from '../../src/utils/exporters.js'
import { aviso, erro, erroSe, recusa } from './achados.mjs'
import { elevationAt } from './formas.mjs'

/**
 * @param {number[][]} waypoints
 * @param {string} rotulo
 * @param {string} aeronave
 * @param {number} speed
 * @param {number} [passoPedidoM] o passo entre fotos que os parâmetros pedem, quando cada
 *   foto é um waypoint
 */
export function criarVoo(waypoints, rotulo, aeronave, speed, passoPedidoM = Infinity) {
  const { maxClimbMS, maxDescentMS } = AIRCRAFT[aeronave]
  const ritmo = routeChecks(waypoints, { speed, maxClimbMS, maxDescentMS })
  return { rotulo, waypoints, ritmo, passoPedidoM }
}

/** Todas as coordenadas são números: um NaN na rota chega ao comando como 0. */
function* coordenadasFinitas({ waypoints, rotulo }) {
  if (!waypoints.every((w) => w.every((v) => Number.isFinite(v)))) {
    yield erro('coordenada-nao-finita', rotulo)
  }
}

/** O número de waypoints que o comando aceita por rota, e o que já abre devagar. */
function* numeroDeWaypoints({ waypoints, rotulo }) {
  const n = waypoints.length
  if (n > MAX_WAYPOINTS_PER_ROUTE) yield aviso('waypoints-acima-do-limite', `${rotulo}: ${n}`)
  else if (n > WAYPOINT_SOFT_LIMIT) yield aviso('waypoints-muitos', `${rotulo}: ${n}`)
}

/**
 * Dois waypoints seguidos a menos de 2 m: a aeronave salta um deles (#283). É um ERRO, a
 * não ser que os parâmetros peçam fotos mais perto do que isso: aí o preflight bloqueia a
 * exportação, e é o operador que muda o passo.
 */
function* waypointsSeparados({ ritmo, rotulo, passoPedidoM }) {
  const { duplicates } = ritmo
  if (duplicates.length === 0) return
  const texto = `${rotulo}: ${duplicates.length} (1.º em ${duplicates[0]})`
  if (passoPedidoM < MIN_WAYPOINT_DIST_M) yield recusa('preflight:fotos-a-menos-de-2m', texto)
  else yield erro('waypoints-a-menos-de-2m', texto)
}

/** A subida e a descida que a rota pede à velocidade planeada cabem na aeronave. */
function* ritmoDeSubida({ ritmo, rotulo }) {
  const { climb } = ritmo
  if (climb.length) {
    const pior = Math.max(...climb.map((x) => x.rateMS)).toFixed(1)
    yield aviso('subida-ou-descida-acima-do-limite', `${rotulo}: ${climb.length}, ${pior} m/s`)
  }
}

/** As quatro de cima. */
export function* verificarVoo(voo) {
  yield* coordenadasFinitas(voo)
  yield* numeroDeWaypoints(voo)
  yield* waypointsSeparados(voo)
  yield* ritmoDeSubida(voo)
}

/**
 * Com seguimento de terreno, a rota inteira (ligações incluídas, de 5 em 5 m)
 * fica à altura pedida acima do solo, menos a tolerância de 5 m e 1,5 m de
 * amostragem. A menos de 15 m do solo é um ERRO: já não é qualidade, é bater.
 */
export function* folgaAoSolo({ waypoints, rotulo }, refElev, altura, opcoes = {}) {
  const { minM } = routeClearance(waypoints, { elevationAt, refElev, stepM: 5, ...opcoes })
  if (minM < altura - 6.5) {
    const texto = `${rotulo}: ${minM.toFixed(1)} m para ${altura}`
    yield erroSe(minM < 15, 'folga-abaixo-do-pedido', texto)
  }
}

/** As estatísticas que a aplicação mostra são números (`chaves`: só estas). */
export function* estatisticasFinitas(stats, chaves = Object.keys(stats ?? {})) {
  for (const k of chaves) {
    const v = stats?.[k]
    if (typeof v === 'number' && !Number.isFinite(v)) {
      yield erro(`estatistica-nao-finita:${k}`, String(v))
    }
  }
}

/** O tempo de voo previsto existe e é positivo. */
export function* tempoPositivo(timeS, texto = String(timeS)) {
  if (!Number.isFinite(timeS) || !(timeS > 0)) yield erro('tempo-nao-finito', texto)
}
