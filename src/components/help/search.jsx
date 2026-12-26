// Ajuda: a pesquisa no texto dos tópicos e o realce do que se encontrou.
import { cloneElement, isValidElement } from 'react'
import { findTerms } from '../../utils/textSearch.js'

/** Os elementos que separam o texto em blocos: a pesquisa não junta palavras de dois blocos. */
const BLOCKS = new Set(['p', 'li', 'ol', 'ul', 'h3'])

/**
 * O texto de um corpo, pela ordem em que se lê, com uma quebra entre blocos:
 * o que a pesquisa compara e cujos intervalos o realce percorre.
 * @param {any} node
 * @param {string[]} [out]
 */
export function bodyText(node, out = []) {
  if (typeof node === 'string' || typeof node === 'number') out.push(String(node))
  else if (Array.isArray(node)) for (const n of node) bodyText(n, out)
  else if (isValidElement(node)) {
    const el = /** @type {import('react').ReactElement<any>} */ (node)
    const block = typeof el.type === 'string' && BLOCKS.has(el.type)
    if (block) out.push('\n')
    bodyText(el.props.children, out)
    if (block) out.push('\n')
  }
  return out.join('')
}

/** Um texto com os intervalos [a, b) (em `at`, a posição dele no corpo) dentro de <mark>. */
export function markText(text, at, ranges) {
  const end = at + text.length
  const parts = []
  let pos = at
  for (const [a, b] of ranges) {
    if (b <= pos || a >= end) continue
    const s = Math.max(a, pos)
    const e = Math.min(b, end)
    if (s > pos) parts.push(text.slice(pos - at, s - at))
    parts.push(
      <mark key={`m${s}`} className={MARK}>
        {text.slice(s - at, e - at)}
      </mark>,
    )
    pos = e
  }
  if (!parts.length) return text
  if (pos < end) parts.push(text.slice(pos - at))
  return parts
}

/** Realce de um termo encontrado. */
const MARK = 'rounded-[3px] bg-amber-300/30 px-px text-amber-50'

/**
 * O corpo com os intervalos `ranges` (do bodyText dele) realçados: o mesmo
 * percurso, com `state.off` a contar o texto já visto.
 * @param {any} node
 * @param {Array<[number, number]>} ranges
 * @param {{off: number}} state
 * @returns {any}
 */
export function markTree(node, ranges, state) {
  if (typeof node === 'string' || typeof node === 'number') {
    const s = String(node)
    const out = markText(s, state.off, ranges)
    state.off += s.length
    return out
  }
  if (Array.isArray(node)) return node.map((n) => markTree(n, ranges, state))
  if (!isValidElement(node)) return node
  const el = /** @type {import('react').ReactElement<any>} */ (node)
  const block = typeof el.type === 'string' && BLOCKS.has(el.type)
  if (block) state.off += 1
  const kids = el.props.children
  const marked =
    kids === undefined
      ? el
      : Array.isArray(kids)
        ? cloneElement(el, undefined, ...kids.map((k) => markTree(k, ranges, state)))
        : cloneElement(el, undefined, markTree(kids, ranges, state))
  if (block) state.off += 1
  return marked
}

/** Os tópicos com corpo, pela ordem do índice, cada um com o seu grupo (ou null). */
export function leavesOf(topics) {
  return topics.flatMap((x) =>
    x.children ? x.children.map((c) => ({ ...c, group: x })) : [{ ...x, group: null }],
  )
}

/**
 * Os tópicos que têm todas as palavras (no título ou no corpo) e quantas
 * vezes aparecem, por id; null sem pesquisa.
 * @param {string[]} terms
 * @param {Array<{id: string, title: string}>} leaves
 * @param {Map<string, string>} texts o bodyText de cada tópico
 * @returns {Map<string, number>|null}
 */
export function hitsOf(terms, leaves, texts) {
  if (!terms.length) return null
  const out = new Map()
  for (const l of leaves) {
    const a = findTerms(l.title, terms).counts
    const b = findTerms(texts.get(l.id) ?? '', terms).counts
    if (terms.every((_, i) => a[i] + b[i] > 0))
      out.set(
        l.id,
        [...a, ...b].reduce((s, n) => s + n, 0),
      )
  }
  return out
}
