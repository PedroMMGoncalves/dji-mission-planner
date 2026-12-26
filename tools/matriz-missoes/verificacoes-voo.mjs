/**
 * Verificações de um voo só, iguais em todos os modos. Um voo é
 * { rotulo, waypoints, ritmo }, feito por criarVoo.
 */
import { AIRCRAFT } from '../../src/data/drones.js'
import { routeClearance } from '../../src/mission/clearance.js'
import { WAYPOINT_SOFT_LIMIT } from '../../src/mission/preflight.js'
import { routeChecks } from '../../src/mission/uncertainty.js'
import { MAX_WAYPOINTS_PER_ROUTE } from '../../src/utils/exporters.js'
import { aviso, erro, erroSe } from './achados.mjs'
import { elevationAt } from './formas.mjs'

/** @param {number[][]} waypoints @param {string} rotulo @param {string} aeronave @param {number} speed */
export function criarVoo(waypoints, rotulo, aeronave, speed) {
  const { maxClimbMS, maxDescentMS } = AIRCRAFT[aeronave]
  return { rotulo, waypoints, ritmo: routeChecks(waypoints, { speed, maxClimbMS, maxDescentMS }) }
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

/** Dois waypoints seguidos a menos de 0,5 m: o comando recusa o ficheiro inteiro. */
function* waypointsSeparados({ ritmo, rotulo }) {
  const { duplicates } = ritmo
  if (duplicates.length) {
    const texto = `${rotulo}: ${duplicates.length} (1.º em ${duplicates[0]})`
    yield erro('waypoints-a-menos-de-0.5m', texto)
  }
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
