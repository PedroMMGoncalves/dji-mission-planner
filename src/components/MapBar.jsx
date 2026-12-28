/**
 * Uma barra ou caixa por cima do mapa, em baixo ao centro (#274): as medidas do desenho,
 * a régua e o vértice seleccionado. Fica entre a margem esquerda e a coluna das métricas,
 * quando ela chega lá abaixo, e com um `point` sai de cima dele (src/utils/mapFit.js).
 * A legenda aberta sobe para cima dela, se a tapava: `--bar-top` diz-lhe até onde.
 */
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { barPlace } from '../utils/mapFit.js'

/** Até onde a legenda aberta chega, da margem esquerda do mapa, e a folga até à barra (px). */
const LEGEND_REACH = 340
const GAP = 8
/** @type {{current: HTMLElement|null}} */
const NO_TOOLS = { current: null }

/**
 * @param {{map: any, columnRef: {current: HTMLElement|null}, point?: number[]|null,
 *   topRef?: {current: HTMLElement|null}, label: string, testId: string, className?: string, onKeyDown?: (e: any) => void,
 *   children?: any}} props `columnRef`: o que flutua à direita; `topRef`: a barra de cima;
 *   `point` em [lon, lat]
 */
export default function MapBar({
  map,
  columnRef,
  topRef = NO_TOOLS,
  point = null,
  label,
  testId,
  className = 'flex flex-col gap-1.5',
  onKeyDown,
  children,
}) {
  const ref = useRef(/** @type {HTMLDivElement|null} */ (null))
  // o ponto por que o mapa já subiu: uma vez só, para não lutar com quem o arrasta
  const lifted = useRef(/** @type {number[]|null} */ (null))
  const place = useCallback(() => {
    const bar = ref.current
    if (!map || !bar) return
    const box = map.getContainer().getBoundingClientRect()
    const col = columnRef.current?.getBoundingClientRect()
    const column = col?.height ? { left: col.left - box.left, bottom: col.bottom - box.top } : null
    const tools = topRef.current?.getBoundingClientRect()
    const above = tools ? tools.bottom - box.top + GAP : 0
    const at = point ? map.latLngToContainerPoint([point[1], point[0]]) : null
    // a altura depende da largura: mede-se com a largura toda e, se a coluna
    // estreitar o espaço, outra vez
    let width = box.width
    let put
    for (let i = 0; i < 2; i += 1) {
      bar.style.maxWidth = `${width - 32}px`
      const size = { w: bar.offsetWidth, h: bar.offsetHeight }
      put = barPlace(size, { x: box.width, y: box.height }, { column, point: at, top: above })
      bar.style.left = `${put.x}px`
      bar.style.bottom = `${put.bottom}px`
      if (put.width === width) break
      width = put.width
    }
    const reaches = put.x - bar.offsetWidth / 2 < LEGEND_REACH
    const top = reaches ? put.bottom + bar.offsetHeight + GAP : 0
    bar.parentElement?.style.setProperty('--bar-top', `${top}px`)
    if (put.lift > 0 && lifted.current !== point) {
      lifted.current = point
      map.panBy([0, put.lift], { animate: false })
    }
  }, [map, columnRef, topRef, point])
  useLayoutEffect(place)
  // o que se abre dentro dela (a nota do «?») muda-lhe a altura sem passar por aqui
  useEffect(() => {
    const seen = new ResizeObserver(place)
    if (ref.current) seen.observe(ref.current)
    return () => seen.disconnect()
  }, [place])
  useLayoutEffect(() => {
    const over = ref.current?.parentElement
    return () => void over?.style.removeProperty('--bar-top')
  }, [])
  useEffect(() => {
    if (!map) return
    map.on('moveend zoomend resize', place)
    return () => map.off('moveend zoomend resize', place)
  }, [map, place])
  return (
    <div
      ref={ref}
      role="group"
      aria-label={label}
      data-testid={testId}
      onKeyDown={onKeyDown}
      className={`map-bar absolute bottom-[68px] left-1/2 z-1000 w-max max-w-[calc(100%-32px)] -translate-x-1/2 rounded-[10px] border border-slate-700 bg-slate-900/95 px-3 py-2 text-xs text-slate-300 shadow-[0_8px_24px_rgba(0,0,0,0.45)] ${className}`}
    >
      {children}
    </div>
  )
}
