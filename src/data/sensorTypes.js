/**
 * O que cada tipo de sensor pede ao planeador (#147), para o código
 * perguntar pela capacidade e não pelo nome do sensor: um sensor geofísico
 * novo (o espectrómetro de radiação gama) entra com as suas, sem herdar o
 * que é só do magnetómetro.
 *
 *  - geophysical: voa-se no modo «Geofísica»;
 *  - noOptics: sem câmara nem disparo (GSD, pegada, sobreposição, acções);
 *  - lineSurvey: levantamento por linhas — espaçamento manual, prolongamento,
 *    linhas de controlo, blocos, modelo de tempo medido, tabela das linhas;
 *  - magnetic: os critérios do campo magnético (Reid, voo de calibração,
 *    tolerância de altura).
 *
 * As câmaras, os LiDAR e o payload próprio não têm nenhuma.
 */
const NONE = { geophysical: false, noOptics: false, lineSurvey: false, magnetic: false }

export const SENSOR_CAPS = {
  magnetometer: { geophysical: true, noOptics: true, lineSurvey: true, magnetic: true },
}

/**
 * @param {string|null|undefined} type
 * @returns {{geophysical: boolean, noOptics: boolean, lineSurvey: boolean, magnetic: boolean}}
 */
export function sensorCaps(type) {
  return SENSOR_CAPS[type ?? ''] ?? NONE
}
