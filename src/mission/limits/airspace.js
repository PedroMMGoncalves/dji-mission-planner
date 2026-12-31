/**
 * Espaço aéreo: zonas da ANAC e capitanias.
 * Entre parênteses rectos, a unidade. A tabela do METODOS (secção 15.1) tem de
 * as ter a todas, com estes valores (tests/unit/metodos-limiares.test.mjs).
 */

/**
 * [m] Orla marítima: até esta distância do mar, da ria ou do estuário conta-se a capitania.
 * São os 50 m da margem mais a incerteza da linha de costa, que é à escala 1:250 000.
 */
export const COAST_NEAR_M = 150

/** [m] O mesmo para os rios, desenhados só pelo eixo: a meia largura e a margem. */
export const RIVER_NEAR_M = 300

/** [h] Cópia da ANAC mais antiga do que isto: o preflight avisa. */
export const COPY_OLD_H = 24

/** [h] Lista das interdições da AAN mais antiga do que isto: avisa-se. Copia-se de hora a hora. */
export const AAN_OLD_H = 6

/** [dias] Uma zona em vigor por mais do que isto é permanente: não se mostram datas. */
export const PERMANENT_DAYS = 730

/** [°] Uma zona mais larga do que isto cobre o país: é uma nota, não se desenha. */
export const NATIONAL_SPAN_DEG = 12

/** [px] No mapa nacional, uma zona mais pequena do que isto é um ponto. */
export const DOT_PX = 14
