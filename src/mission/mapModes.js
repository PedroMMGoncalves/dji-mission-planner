// As ferramentas do mapa: o mapa, o cursor e o teclado têm de concordar em quais são.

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
