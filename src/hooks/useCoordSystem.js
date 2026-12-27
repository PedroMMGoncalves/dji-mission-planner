/**
 * O sistema em que se mostram e escrevem as coordenadas (#274): um só para a caixa do
 * vértice, o desenho e o botão de copiar. A escolha vale até se fechar a página; antes
 * dela, é o que serve o sítio (mission/coordinates.js, defaultSystem).
 */
import { useSyncExternalStore } from 'react'
import { defaultSystem } from '../mission/coordinates.js'

/** @type {import('../mission/coordinates.js').CoordSystem|null} */
let chosen = null
const listeners = new Set()
const subscribe = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
const choose = (/** @type {import('../mission/coordinates.js').CoordSystem} */ system) => {
  chosen = system
  for (const fn of listeners) fn()
}

/** @param {number[]|null} [point] o ponto de que se trata */
export function useCoordSystem(point = null) {
  const now = useSyncExternalStore(subscribe, () => chosen)
  return { system: now ?? defaultSystem(point), choose }
}
