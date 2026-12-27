/**
 * O teclado do vértice seleccionado no mapa (#274): as setas movem-no 1 m (10 m
 * com Shift), Delete remove-o e Esc larga-o.
 *
 * Só com o foco no mapa ou em lado nenhum: num campo de texto, num botão, numa
 * barra ou numa lista as setas são desses. E nunca com uma janela ou uma gaveta
 * aberta, que o vértice por trás dela mexia-se sem se ver.
 */
import { useEffect } from 'react'
import { VERTEX_STEP_BIG_M, VERTEX_STEP_M } from '../mission/limits/zones.js'

/** Este e norte de cada seta. @type {Record<string, [number, number]>} */
const ARROWS = {
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
}

/**
 * O foco está no mapa (mas não nos controlos dele), ou em lado nenhum. Numa pega da área
 * as setas são dela, e o Delete não é de ninguém; só o Esc (`esc`) larga na mesma o que
 * está escolhido no mapa.
 */
export function mapHasKeys(esc = false) {
  if (document.querySelector('[data-testid^="drawer-"]:not([hidden]), [aria-modal="true"]'))
    return false
  const el = document.activeElement
  if (!el || el === document.body) return true
  if (!el.closest('.leaflet-container') || el.closest('.leaflet-control-container')) return false
  return esc || !el.closest('.area-handle')
}

/** @param {{active: boolean, onNudge: (east: number, north: number) => void, onDelete: () => void, onDeselect: () => void}} o */
export function useVertexKeys({ active, onNudge, onDelete, onDeselect }) {
  useEffect(() => {
    if (!active) return
    const onKey = (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
      if (!mapHasKeys(e.key === 'Escape')) return
      const arrow = ARROWS[e.key]
      if (arrow) {
        const m = e.shiftKey ? VERTEX_STEP_BIG_M : VERTEX_STEP_M
        onNudge(arrow[0] * m, arrow[1] * m)
      } else if (e.key === 'Delete') onDelete()
      else if (e.key === 'Escape') onDeselect()
      else return
      // as setas também deslocam o mapa, e o Esc larga a base escolhida
      e.preventDefault()
      e.stopPropagation()
    }
    // antes do teclado do Leaflet, que ouve no documento
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [active, onNudge, onDelete, onDeselect])
}
