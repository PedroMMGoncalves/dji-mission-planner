/**
 * Desenho e edição com precisão: coordenadas escritas e prisão a vértices e lados.
 * Entre parênteses rectos, a unidade. A tabela do METODOS (secção 15) tem de
 * as ter a todas, com estes valores (tests/unit/metodos-limiares.test.mjs).
 */

/** [px] Distância no ecrã a que o cursor se prende a um vértice ou a um lado. */
export const VERTEX_SNAP_PX = 12

/** [m] Rectângulo pela linha de base: quanto os dois pontos podem ficar do lado dele. */
export const RECT_FIT_M = 0.01

/** [fracção] E, num rectângulo grande, a fracção do lado maior (5 cm em 1 km). */
export const RECT_FIT_FRAC = 5e-5

/** [m] Lado mais pequeno de um rectângulo ou quadrado desenhado, e dos campos dele. */
export const RECT_MIN_SIDE_M = 10

/** [°] Longitudes em que o PT-TM06 vale (Portugal continental, registo EPSG). */
export const PT_TM06_LON_DEG = [-9.56, -6.19]

/** [°] Latitudes em que o PT-TM06 vale (Portugal continental, registo EPSG). */
export const PT_TM06_LAT_DEG = [36.95, 42.16]

/** [°] Latitude escrita, para norte ou para sul: até onde o mapa vai. */
export const TYPED_LAT_MAX_DEG = 85

/**
 * [m] Um vértice de uma zona a esta distância do contorno da área ou de outra
 * zona está encostado, e recua ZONE_INSET_M.
 */
export const ZONE_TOUCH_M = 0.05

/** [× recuo] Quanto um vértice encostado recua num canto agudo, no máximo. */
export const ZONE_MITRE_MAX = 4

/** [nível] Zoom do mapa num ponto escrito, se estava mais afastado do que isto. */
export const TYPED_POINT_ZOOM = 16
