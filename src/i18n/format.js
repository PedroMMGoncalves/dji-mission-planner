/**
 * Formatação dos textos dos dicionários: um intervalo «a–b» que fica num só
 * valor quando as duas pontas, tal como se mostram, são iguais («150–150 m»
 * era o que a ficha dizia com a altura do 1.º waypoint igual à máxima), e a
 * escolha entre a chave do singular e a do plural de uma contagem («1
 * necessários»). Lógica pura; os componentes só chamam.
 */
import { fileNumber } from '../utils/units.js'

/**
 * «150–180», ou «150» quando as duas pontas, já formatadas por `fmt`, são
 * iguais: compara-se o que se mostra, não os números.
 * @param {number} a
 * @param {number} b
 * @param {(v: number) => string|number} [fmt]
 * @param {string} [sep] separador entre as pontas
 */
export function rangeText(a, b, fmt = (v) => String(v), sep = '–') {
  const x = String(fmt(a))
  const y = String(fmt(b))
  return x === y ? x : `${x}${sep}${y}`
}

/** Um número, ou um intervalo, e a sua unidade: «24.6 m», «150–180 m», «63 %». */
const WITH_UNIT =
  /(\d[\d.,]*(?:–[\d.,]+)?\s(?:pts\/m²|cm\/px|m\/s|kHz|km|cm|mm|ha|min|%|m|s))(?![\p{L}\d/²])/u

/**
 * Um texto partido nos números com unidade, que não se separam ao mudar de linha: os de
 * índice ímpar (ui/Units.jsx).
 * @param {string} text
 */
export const unitParts = (text) => text.split(WITH_UNIT)

/**
 * As alturas de um voo, com as casas do ficheiro: «80–120», ou «−5 a 109» quando desce abaixo do ponto de descolagem
 * («-5–109» lia-se mal).
 * @param {(key: string, vars?: Record<string, any>) => string} t
 * @param {number} lo
 * @param {number} hi
 */
export function heightRange(t, lo, hi) {
  const n = (v) => String(fileNumber(v)).replace(/^-/, '−')
  return fileNumber(lo) < 0 && fileNumber(lo) !== fileNumber(hi)
    ? t('spec.range', { a: n(lo), b: n(hi) })
    : rangeText(lo, hi, n)
}

/**
 * A chave do singular (`${key}One`) com n = 1, a do plural (`key`) com o
 * resto: «1 necessário» / «{n} necessários». As variáveis são as de quem
 * chama (a chave do singular pode usar menos).
 * @param {(key: string, vars?: Record<string, any>) => string} t
 * @param {string} key chave do plural; o singular é `${key}One`
 * @param {number} n
 * @param {Record<string, any>} [vars]
 */
export function tCount(t, key, n, vars = {}) {
  return t(n === 1 ? `${key}One` : key, vars)
}

/**
 * O nome único da exportação da missão do separador aberto — o do botão do
 * cabeçalho, «Exportar para o Pilot 2 (2 voos)» —: o destino e quantos voos
 * saem, um KMZ cada um. O App conta-os dos mesmos dados da exportação, para o
 * rótulo e o ficheiro nunca discordarem; sem número a dizer (sem plano, ou
 * uma rota que não cabe numa bateria), null.
 * @param {(key: string, vars?: Record<string, any>) => string} t
 * @param {number|null} [flights]
 */
export function missionExportLabel(t, flights = null) {
  if (!(flights > 0)) return t('app.exportMission')
  return tCount(t, 'app.exportMissionN', flights, { n: flights })
}

/** Quantos voos se dizem pelo nome antes de «e mais N». */
const NAMED_FLIGHTS = 6

/**
 * «voos A-1, A-2, B-3 e mais 5»: os rótulos dos voos numa frase.
 * @param {(key: string, vars?: Record<string, any>) => string} t
 * @param {Array<string|number>} labels
 */
export function flightNames(t, labels) {
  const more = labels.length > NAMED_FLIGHTS ? labels.length - NAMED_FLIGHTS + 1 : 0
  const list = labels.slice(0, more ? NAMED_FLIGHTS - 1 : NAMED_FLIGHTS).join(', ')
  return more
    ? t('flights.namedMore', { list, n: more })
    : tCount(t, 'flights.named', labels.length, { list })
}

/**
 * Os voos de vários modos: os da área e, com o nome do modo, os dos outros.
 * @param {(key: string, vars?: any) => string} t
 * @param {Array<{mode: string, labels: string[]}>} groups
 * @param {(labels: string[]) => string} [of] como se escreve cada lista
 */
export const flightsByMode = (t, groups, of = (list) => flightNames(t, list)) =>
  groups
    .filter((g) => g.labels.length > 0)
    .map((g) =>
      g.mode === 'area'
        ? of(g.labels)
        : t('flownMarks.ofMode', { flights: of(g.labels), mode: t(`mode.${g.mode}`) }),
    )
    .join('; ')
