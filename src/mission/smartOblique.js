/**
 * Oblíqua inteligente («Smart Oblique» da DJI): uma só grelha em que a câmara roda entre
 * fotografias, a prumo e inclinada para a frente, para a esquerda, para trás e para a
 * direita. Faz-se a partir da documentação da DJI e de rotas exportadas pelo Pilot 2:
 *
 *  - template-kml (Cloud API): um plano `mapping2d` com `smartObliqueEnable` a 1 e
 *    `smartObliqueGimbalPitch`; o Pilot 2 lê o template.kml e gera dele as linhas, a
 *    velocidade e as rotações. Nenhuma acção pública descreve essas rotações, e por isso o
 *    que se exporta é a área, e não a rota (buildMappingTemplateKML, utils/exporters.js).
 *  - perguntas frequentes da P1: não há oblíqua inteligente em corredor nem a seguir o
 *    terreno; na orla tiram-se menos direcções do que no meio.
 *  - perguntas frequentes do Matrice 4: o M4T tem-na com cinco direcções e uma rota; o
 *    Mavic 3E só com três, e precisa de duas rotas. Por isso não está aqui.
 *
 * O plano daqui serve para contar tempo, bateria e alcance visual: a mesma grelha, já
 * prolongada para fora da área, à velocidade que as cinco direcções deixam. Lógica pura.
 */

/**
 * Quanto as linhas saem da área para cada lado (m): a distância, no chão, a que a câmara
 * inclinada aponta. Sem isso a orla não se via de todos os lados.
 * @param {number} heightM
 * @param {number} pitchDeg inclinação da câmara (−90 a prumo)
 * @returns {number}
 */
export function obliqueReachM(heightM, pitchDeg) {
  const down = (Math.min(90, Math.abs(pitchDeg)) * Math.PI) / 180
  return down > 0 && heightM > 0 ? heightM / Math.tan(down) : 0
}

/**
 * Os parâmetros com a oblíqua inteligente ligada: o que o Pilot 2 decide sozinho volta à
 * omissão (uma grelha, a prumo no plano, disparo por distância ou por tempo, sobreposições
 * em percentagem), e junta-se o que o plano conta. Com um sensor que não a tem, desligada.
 * @param {Record<string, any>} params
 * @param {{smartOblique?: {views: number}}} sensor
 * @returns {Record<string, any>} o mesmo objecto com ela desligada
 */
export function withSmartOblique(params, sensor) {
  if (!params.smartOblique) return params
  const views = sensor?.smartOblique?.views
  if (!(views > 1)) return { ...params, smartOblique: false }
  return {
    ...params,
    obliqueViews: views,
    obliqueReachM: obliqueReachM(params.altitude, params.smartObliquePitch),
    gimbalPitch: -90,
    crosshatch: false,
    includeNadir: false,
    tieLine: false,
    overshoot: 0,
    bufferPct: 0,
    spacingMode: 'auto',
    intervalMode: 'auto',
    triggerMode: params.triggerMode === 'time' ? 'time' : 'distance',
    waypointStops: 'corners',
    headingMode: 'route',
  }
}

/**
 * O payload como a câmara o vê com `views` direcções: cada uma só volta a disparar depois
 * das outras.
 * @template {{minTriggerS?: number}|null|undefined} P
 * @param {P} payload
 * @param {number|undefined} views
 * @returns {P}
 */
export const perViewPayload = (payload, views) =>
  views > 1 && payload?.minTriggerS > 0
    ? { ...payload, minTriggerS: payload.minTriggerS * views }
    : payload

/**
 * A área de cada voo, pelo id do bloco: a célula dele. Um corte por linhas ou por área não
 * tem células, e o Pilot 2 precisa de um polígono.
 * @param {{cells: number[][][], ids: number[]|null}|null|undefined} active
 * @returns {Record<string, number[][]>}
 */
export const cellAreas = (active) =>
  Object.fromEntries((active?.cells ?? []).map((ring, i) => [active.ids?.[i] ?? i + 1, ring]))

/**
 * O que falta para a missão se exportar com a oblíqua inteligente; null sem ela.
 * @param {Record<string, any>} params os do sensor (effectiveParams)
 * @param {{blocks: any[]|null, active: any, holes: any[]|null|undefined,
 *   outside: any[]|null|undefined, fixed?: any}} o
 */
export function smartObliqueInput(params, { blocks, active, holes, outside, fixed = null }) {
  if (!params.smartOblique) return null
  const areas = cellAreas(active)
  return {
    reachM: params.obliqueReachM,
    zones: (holes?.length ?? 0) + (outside?.length ?? 0),
    // com voos já feitos planeia-se o que falta, que também não é uma célula
    noAreas: Boolean(fixed) || Boolean(blocks?.length && blocks.some((b) => !areas[b.id])),
  }
}
