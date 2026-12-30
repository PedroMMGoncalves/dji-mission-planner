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

/**
 * Os controlos do voo que cada sensor usa. O que ele não usa não se mostra no
 * painel, que diz em vez disso o que se voa (`why`: a chave da explicação,
 * cp.flight.fixed.*), e passa ao valor que se voa nos parâmetros que o plano,
 * o ficheiro e o relatório lêem (effectiveParams, src/mission/effectiveParams.js).
 *
 *  - trigger: o disparo (distância, tempo, waypoint) e o intervalo à mão;
 *  - gimbal: a inclinação do gimbal;
 *  - heading: o rumo fixo da aeronave;
 *  - stops: a escolha da paragem nos waypoints;
 *  - hasGimbal: há uma inclinação do gimbal a dizer, mesmo que não se escolha.
 *
 * @typedef {{trigger: boolean, gimbal: boolean, heading: boolean, stops: boolean,
 *   hasGimbal: boolean, why: 'pointCloud'|'lidar'|null}} SensorControls
 */
/** @type {Record<'camera'|'pointCloud'|'lidar'|'noOptics', SensorControls>} */
const CONTROLS = {
  camera: { trigger: true, gimbal: true, heading: true, stops: true, hasGimbal: true, why: null },
  // a L3 no M400: o Pilot 2 aponta-a para baixo, dispara as fotos por tempo e
  // pára onde a gravação pede (pointCloudParams)
  pointCloud: {
    trigger: false,
    gimbal: false,
    heading: false,
    stops: false,
    hasGimbal: true,
    why: 'pointCloud',
  },
  // um LiDAR que se comanda a si próprio (o Mapper+): nada no ficheiro o
  // acciona nem o roda, mas o rumo e as paragens são da aeronave
  lidar: {
    trigger: false,
    gimbal: false,
    heading: true,
    stops: true,
    hasGimbal: false,
    why: 'lidar',
  },
  noOptics: {
    trigger: false,
    gimbal: false,
    heading: false,
    stops: false,
    hasGimbal: false,
    why: null,
  },
}

/**
 * @param {{type?: string, pointCloud?: any}|null|undefined} sensor o sensor
 *   resolvido (resolveSensor): o personalizado já é uma câmara ou um LiDAR
 * @returns {SensorControls}
 */
export function sensorControls(sensor) {
  if (sensorCaps(sensor?.type).noOptics) return CONTROLS.noOptics
  if (sensor?.type !== 'lidar') return CONTROLS.camera
  return sensor.pointCloud ? CONTROLS.pointCloud : CONTROLS.lidar
}

/**
 * O que a checklist de campo pergunta do payload, para cada item aparecer só onde faz
 * sentido: os itens dizem do que precisam (fases.js) e não de que sensor são.
 *
 *  - optics: tem lentes para limpar;
 *  - photos: grava fotografias (uma câmara, ou um LiDAR com câmara própria no gimbal);
 *  - photoCount: o plano diz quantas;
 *  - multispectral: pede painel radiométrico (só um payload próprio: nenhum do catálogo);
 *  - ownBattery: tem bateria sua, e não a da aeronave;
 *  - gcps: há alvos a medir, porque o sensor os vê ou porque o plano os tem;
 *  - calibration: o plano leva o voo de calibração do magnetómetro.
 * @param {{type?: string, pointCloud?: any, own?: boolean}|null|undefined} sensor `own`:
 *   o payload próprio
 * @param {{gcps?: number, calibration?: boolean}} [plan]
 */
export function checklistNeeds(sensor, { gcps = 0, calibration = false } = {}) {
  const camera = sensor?.type === 'camera'
  const lidar = sensor?.type === 'lidar'
  const optics = !sensorCaps(sensor?.type).noOptics
  return {
    optics,
    photos: camera || Boolean(sensor?.pointCloud),
    photoCount: camera || Boolean(sensor?.pointCloud),
    multispectral: camera && Boolean(sensor?.own),
    ownBattery: lidar && !sensor?.pointCloud,
    gcps: optics || gcps > 0,
    calibration,
  }
}
