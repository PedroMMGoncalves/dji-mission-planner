/**
 * O que um passo do Ctrl+Z mudou, para se dizer por cima do mapa: compara-se o que o
 * passo guardou com o que lá estava. Quem carrega depois de mudar um parâmetro, que só
 * entra no histórico quando perde voos feitos, via sair uma base sem saber porquê.
 * Lógica pura.
 */
import { zoneNumbersOf } from './zoneNumbers.js'

/** @typedef {{code: string, vars?: Record<string, any>}} EditText chave `undo.what.<code>` */

const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b)
const list = (/** @type {any[]|null|undefined} */ v) => v ?? []

/** As zonas de um estado, com o número de cada uma. */
function zonesOf(s) {
  const holes = list(s.holes)
  const outside = list(s.outsideZones)
  const n = zoneNumbersOf(s.zoneNumbers, holes.length, outside.length)
  /** @type {Map<number, {ring: any, noFly: boolean, inside: boolean}>} */
  const by = new Map()
  holes.forEach((ring, i) =>
    by.set(n.inside[i], { ring, noFly: list(s.noFlyZones).includes(i), inside: true }),
  )
  outside.forEach((ring, i) => by.set(n.outside[i], { ring, noFly: true, inside: false }))
  return by
}

/** O que mudou entre dois conjuntos com nome: entrou, saiu ou é outro. */
function diff(from, to) {
  return {
    added: [...to.keys()].filter((k) => !from.has(k)),
    removed: [...from.keys()].filter((k) => !to.has(k)),
    changed: [...to.keys()].filter((k) => from.has(k) && !same(from.get(k), to.get(k))),
  }
}

const said = (code, names) => ({
  code: names.length === 1 ? `${code}One` : code,
  vars: { names: names.join(', ') },
})

/** @returns {EditText|null} */
function basesText(before, after) {
  const by = (/** @type {any} */ x) =>
    new Map(list(x?.bases).map((b) => [b.label, { point: b.point, radiusM: b.radiusM ?? null }]))
  const [from, to] = [by(before), by(after)]
  const d = diff(from, to)
  if (d.added.length > 0) return said('baseAdded', d.added)
  if (d.removed.length > 0) return said('baseRemoved', d.removed)
  const moved = d.changed.filter((k) => !same(from.get(k)?.point, to.get(k)?.point))
  if (moved.length > 0) return said('baseMoved', moved)
  if (d.changed.length > 0) return said('baseRadius', d.changed)
  return same(before?.blockBaseState, after?.blockBaseState) ? null : { code: 'assign' }
}

/** @returns {EditText|null} */
function zonesText(before, after, imported) {
  const [from, to] = [zonesOf(before), zonesOf(after)]
  const d = diff(from, to)
  const names = (/** @type {number[]} */ l) => l.map((n) => `Z${n}`)
  // a marca primeiro: numa zona cortada pelo contorno, muda também a forma (cutZones.js)
  const marked = d.changed.filter((k) => from.get(k)?.noFly !== to.get(k)?.noFly)
  if (marked.length > 0) return said('zoneKind', names(marked))
  if (d.added.length > 0) return said(imported ? 'zoneImported' : 'zoneAdded', names(d.added))
  if (d.removed.length > 0) return said('zoneRemoved', names(d.removed))
  const shaped = d.changed.filter((k) => !same(from.get(k)?.ring, to.get(k)?.ring))
  if (shaped.length > 0) return said('zoneEdited', names(shaped))
  return d.changed.length > 0 ? said('zoneKind', names(d.changed)) : null
}

/** Um valor que falta de um dos lados não se compara. */
const differ = (a, b) => a !== undefined && b !== undefined && !same(a ?? null, b ?? null)

/**
 * A edição que leva de um estado ao outro, a que o Ctrl+Z desfez ou o Ctrl+Y refez.
 * @param {Record<string, any>} before o que o passo guardou (pushStep)
 * @param {Record<string, any>} after o estado que ele deu
 * @returns {EditText}
 */
export function editText(before, after) {
  // parâmetros, um modelo ou uma divisão escolhida: o próprio passo di-lo
  if (before.what) return before.what
  // de um ficheiro: não se desenhou
  if (before.imported === 'area') return { code: 'areaImported' }
  if (before.imported === 'parts') return { code: 'partsImported' }
  if (!before.ring !== !after.ring) return { code: after.ring ? 'areaDrawn' : 'areaCleared' }
  const zones = zonesText(before, after, before.imported === 'zones')
  // uma área que se move leva as zonas consigo: o que mudou foi ela
  if (differ(before.ring, after.ring)) return { code: 'areaEdited' }
  if (zones) return zones
  const bases = basesText(before.extra?.bases, after.extra?.bases)
  if (bases) return bases
  if (differ(before.extra?.axis, after.extra?.axis)) return { code: 'axis' }
  if (differ(before.extra?.foot, after.extra?.foot)) return { code: 'foot' }
  if (differ(before.cal, after.cal)) return { code: 'calibration' }
  if (before.settings) return { code: 'settings' }
  return { code: 'cells' }
}
