// Mapa: o que os desenhos partilham (coordenadas, painel do segundo plano, modos de clique, cores).

/** @type {(p: number[]) => [number, number]} */
export const toLatLng = ([lon, lat]) => [lat, lon]

/**
 * O plano da área nos outros modos (#171): num painel do Leaflet só dele, por
 * baixo do que se está a planear, esbatido e transparente aos cliques
 * (MapView.css). Nada nele se arrasta nem se carrega.
 */
export const BACK_PANE = 'area-back'
export const BACK = { pane: BACK_PANE, interactive: false }

/** Modos em que um clique no mapa marca ou desenha (vértice, base, ponto, POI). */
export const MAP_CLICK_MODES = new Set([
  'draw',
  'rect',
  'anchor',
  'base',
  'inspect',
  'face',
  'orbit',
  'corridor',
  'magcal',
  'takeoff',
  'ruler',
])

/** A zona de exclusão que se está a desenhar. */
export const ZONE_DRAFT_COLOR = '#fbbf24'

// Faixas de voo com divisão e sem bases: uma cor por bloco
export const BLOCK_COLORS = [
  '#22d3ee',
  '#a3e635',
  '#f472b6',
  '#fbbf24',
  '#c084fc',
  '#34d399',
  '#fb923c',
  '#60a5fa',
]
