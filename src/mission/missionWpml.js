import { DEFAULT_WPML_VERSION } from '../utils/exporters.js'
import { AIRCRAFT, PAYLOADS, payloadPair, pointCloudWpml } from '../data/drones.js'

/**
 * O que o Pilot 2 escreve no payloadParam do par que um ficheiro declara, pelos
 * enums dele: uma câmara «Personalizada» que se declara como a P1 no M400 leva o
 * mesmo foco no arranque que a P1 do catálogo, porque para o comando é ela.
 * @param {Record<string, any>} w os campos já montados
 * @returns {Record<string, any>|null}
 */
function declaredPayloadParam(w) {
  for (const p of Object.values(PAYLOADS))
    for (const [id, own] of Object.entries(p.byAircraft ?? {}))
      if (
        own.payloadParam &&
        AIRCRAFT[id].wpml.droneEnumValue === w.droneEnumValue &&
        (AIRCRAFT[id].wpml.droneSubEnumValue ?? 0) === (w.droneSubEnumValue ?? 0) &&
        own.wpml?.payloadEnumValue === w.payloadEnumValue &&
        (own.wpml?.payloadSubEnumValue ?? 0) === (w.payloadSubEnumValue ?? 0)
      )
        return { ...own.payloadParam }
  return null
}

/**
 * Os campos WPML da missão (M3-T3 da revisão do código): os da aeronave, os
 * do payload, os limites do gimbal e a lente. A lente (`imageFormat`) é a que
 * a exportação escreve em cada acção de câmara dos payloads multi-lente —
 * sem ela o M4T térmico fotografava com a lente que o Pilot 2 tivesse por
 * omissão (B2 da revisão da exportação). Com um payload próprio os enums
 * vêm do editor; com uma aeronave própria, também o da aeronave.
 *
 * Os enums do editor só valem depois de escolhidos (`enumsConfirmed`,
 * customEnumsStatus em src/data/drones.js): sem a escolha ficam em falta, e
 * a fronteira da exportação recusa o ficheiro (`wpml-enums-missing`). Não
 * há omissão — eram 60 e 50, e um KMZ exportado com «Personalizado» abria
 * no Pilot 2 como M300 RTK + Zenmuse P1 sem ninguém o ter escolhido.
 *
 * Os enums do payload são os do par (payloadPair, src/data/drones.js): os
 * do payload, ou os que ele declara NESTA aeronave — o magnetómetro R3, que
 * a DJI não lista, declara uma câmara de substituição diferente no M300 e
 * no M400. Um par cujos enums ninguém conhece ainda (a P1 e a L3 no M400)
 * fica sem eles, e a fronteira recusa o ficheiro como acima.
 *
 * A posição do payload (`payloadPositionIndex`) é a do suporte onde está
 * montado, escolhida no projecto (payloadPositionFor, src/data/drones.js):
 * vai para o payloadInfo, o payloadParam e cada acção de câmara e de gimbal.
 * A versão do WPML (`wpmlVersion`) é a do namespace dos dois ficheiros,
 * também do projecto (WPML_VERSIONS, src/utils/exporters.js).
 *
 * Um LiDAR que grava a nuvem de pontos (a L3) leva `pointCloud`: a
 * aquisição escolhida traduzida para os valores do WPML, com `missing` a
 * dizer o que nenhum ficheiro do Pilot 2 confirmou (pointCloudWpml); a
 * exportação recusa enquanto faltar algum.
 *
 * Função pura, para os testes a importarem sem montar o App.
 * @param {{id?: string, wpml?: object}} aircraft
 * @param {{type?: string, wpml?: object, gimbalPitch?: {min: number, max: number}|null,
 *   imageFormat?: string|null, byAircraft?: Record<string, any>}} payload
 * @param {{payloadEnumValue?: number|null, payloadSubEnumValue?: number|null,
 *   droneEnumValue?: number|null, droneSubEnumValue?: number|null,
 *   enumsConfirmed?: boolean, mode?: string}} [custom]
 * @param {{payloadPositionIndex?: number, wpmlVersion?: string, acquisition?: any}} [opts]
 * @returns {Record<string, any>}
 */
export function missionWpml(
  aircraft,
  payload,
  custom = {},
  { payloadPositionIndex = 0, wpmlVersion = DEFAULT_WPML_VERSION, acquisition = null } = {},
) {
  /** @type {Record<string, any>} */
  const merged = {
    ...(aircraft?.wpml ?? {}),
    // um par sem enums conhecidos não declara nenhum: a exportação recusa
    ...(payloadPair(aircraft, payload).wpml ?? {}),
    payloadPositionIndex,
    wpmlVersion,
    // limites do gimbal e lente do payload: a exportação recorta o pitch ao
    // intervalo e nomeia a lente nas acções dos payloads multi-lente
    gimbalPitchRange: payload?.gimbalPitch ?? null,
    imageFormat: payload?.imageFormat ?? null,
  }
  // o que o Pilot 2 escreve no payloadParam deste par (a P1 no M400, #74)
  const own = payload?.byAircraft?.[aircraft?.id ?? '']?.payloadParam
  if (own) merged.payloadParam = { ...own }
  const pc = pointCloudWpml(payload, acquisition)
  if (pc) merged.pointCloud = pc
  if (payload?.type === 'custom') {
    const chosen = custom?.enumsConfirmed === true
    merged.payloadEnumValue = chosen ? (custom.payloadEnumValue ?? undefined) : undefined
    merged.payloadSubEnumValue = chosen ? (custom.payloadSubEnumValue ?? 0) : 0
    if (aircraft?.id === 'CUSTOM') {
      merged.droneEnumValue = chosen ? (custom.droneEnumValue ?? undefined) : undefined
      merged.droneSubEnumValue = chosen ? (custom.droneSubEnumValue ?? 0) : 0
    }
    // um LiDAR próprio não foca
    const declared = chosen && custom.mode !== 'lidar' ? declaredPayloadParam(merged) : null
    if (declared) merged.payloadParam = declared
  }
  return merged
}
