/**
 * O número de cada zona de exclusão (Z1, Z2…): é como o piloto fala delas, e por isso não
 * muda quando outra se desenha, importa, apaga ou passa para fora da área, nem volta a dar-se
 * no mesmo projecto.
 *
 * Guardam-se em `split.zoneNumbers`, ao pé das marcas: os dos buracos (`holes`) e os das de
 * fora (`outsideZones`), pela ordem delas, e o último que se deu. Um projecto sem o campo —
 * todos os anteriores — tem os da ordem, os que sempre mostrou: primeiro os buracos, depois
 * as de fora.
 *
 * Lógica pura, sem React.
 */

/** @typedef {{inside: number[], outside: number[], last: number}} ZoneNumbers */

const isNumber = (n) => Number.isInteger(n) && n >= 1

/** O campo de um projecto lê-se: números que não se repetem, e nenhum acima do último. */
export function validZoneNumbers(v) {
  if (!Array.isArray(v?.inside) || !Array.isArray(v.outside)) return false
  const all = [...v.inside, ...v.outside]
  return (
    all.every(isNumber) &&
    new Set(all).size === all.length &&
    Number.isInteger(v.last) &&
    v.last >= Math.max(0, ...all)
  )
}

const next = (from, count) => Array.from({ length: count }, (_, i) => from + i + 1)

/**
 * Os números das zonas que há. Uma a mais do que as gravadas (um ficheiro que juntou
 * buracos) leva o seguinte ao último.
 * @param {ZoneNumbers|null|undefined} saved
 * @param {number} holes quantos buracos há
 * @param {number} outside e quantas de fora
 * @returns {ZoneNumbers}
 */
export function zoneNumbersOf(saved, holes, outside) {
  const was = saved && validZoneNumbers(saved) ? saved : { inside: [], outside: [], last: 0 }
  const inside = was.inside.slice(0, holes)
  const out = was.outside.slice(0, outside)
  let { last } = was
  const fill = (list, count) => {
    const more = next(last, count - list.length)
    last += more.length
    return [...list, ...more]
  }
  return { inside: fill(inside, holes), outside: fill(out, outside), last }
}

/** O que se guarda: null, se são os da ordem. @param {ZoneNumbers} n */
export function savedNumbers(n) {
  const all = [...n.inside, ...n.outside]
  return n.last === all.length && all.every((v, i) => v === i + 1) ? null : n
}

/** Os números que `count` zonas novas levam. @param {ZoneNumbers} n */
export const nextNumbers = (n, count) => next(n.last, count)

/** Com `holes` buracos e `outside` de fora a mais, no fim de cada lista. */
export function addNumbers(n, holes, outside = 0) {
  const made = nextNumbers(n, holes + outside)
  return {
    inside: [...n.inside, ...made.slice(0, holes)],
    outside: [...n.outside, ...made.slice(holes)],
    last: n.last + made.length,
  }
}

const without = (list, i) => list.filter((_, k) => k !== i)

/** Sem a zona `index` (os buracos e, a seguir, as de fora): o número dela não volta. */
export const dropNumber = (n, index) => ({
  inside: without(n.inside, index),
  outside: without(n.outside, index - n.inside.length),
  last: n.last,
})

/** Os buracos `indices` passam para o fim das de fora, com os seus números. */
export const numbersOut = (n, indices) => ({
  inside: n.inside.filter((_, i) => !indices.includes(i)),
  outside: [...n.outside, ...indices.map((i) => n.inside[i])],
  last: n.last,
})

/**
 * Os buracos `indices`, pedaços da mesma zona, voltam a ser uma só, com o número `own`: no
 * fim dos buracos (`outside` false) ou das de fora.
 */
export function numbersJoined(n, indices, own, outside) {
  const inside = n.inside.filter((_, i) => !indices.includes(i))
  return outside
    ? { inside, outside: [...n.outside, own], last: n.last }
    : { inside: [...inside, own], outside: n.outside, last: n.last }
}

/** A de fora `index` passa a `pieces` buracos: o primeiro fica com o número dela. */
export function numberIn(n, index, pieces) {
  const own = n.outside[index - n.inside.length]
  const more = nextNumbers(n, pieces - 1)
  return {
    inside: [...n.inside, own, ...more],
    outside: without(n.outside, index - n.inside.length),
    last: n.last + more.length,
  }
}

/** A área nova não tem os buracos da de antes; as de fora ficam, salvo se também saírem. */
export const freshNumbers = (n, keepOutside = true) => ({
  inside: [],
  outside: keepOutside ? n.outside : [],
  last: n.last,
})
