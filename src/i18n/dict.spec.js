// O que o ficheiro leva, por sensor (src/i18n/spec.js): a ficha de campo, a checklist e o
// relatório.
export default {
  'spec.planNote': { pt: 'No plano: {x}', en: 'In the plan: {x}' },
  'spec.planNotePhoto': {
    pt: 'No plano: {x} (mínimo habitual da sobreposição: 60/50 %)',
    en: 'In the plan: {x} (usual minimum overlap: 60/50 %)',
  },
  'spec.height': { pt: 'altura {m} m', en: 'height {m} m' },
  'spec.heightFollow': {
    pt: 'altura {m} m sobre o terreno (±{tol} m)',
    en: 'height {m} m above the ground (±{tol} m)',
  },
  // um intervalo de alturas que começa abaixo da descolagem
  'spec.range': { pt: '{a} a {b}', en: '{a} to {b}' },
  // a forma do que se voa nos separadores que não são o da Área
  'spec.shape.face': {
    pt: '{n} passagens a {d} m da face, de {range} m acima do chão dela',
    en: '{n} passes {d} m from the face, {range} m above its foot',
  },
  'spec.shape.faceOne': {
    pt: '1 passagem a {d} m da face, a {range} m do chão dela',
    en: '1 pass {d} m from the face, {range} m above its foot',
  },
  'spec.shape.orbit': {
    pt: '{n} níveis a {r} m do alvo, de {range} m acima do chão dele',
    en: '{n} levels {r} m from the target, {range} m above its ground',
  },
  'spec.shape.orbitOne': {
    pt: '1 nível a {r} m do alvo, a {range} m do chão dele',
    en: '1 level {r} m from the target, {range} m above its ground',
  },
  'spec.shape.corridor': {
    pt: '{n} linhas ao longo do eixo',
    en: '{n} lines along the centreline',
  },
  'spec.shape.corridorOne': {
    pt: '1 linha ao longo do eixo',
    en: '1 line along the centreline',
  },
  'spec.shape.circular': {
    pt: '{n} círculos de {r} m de raio',
    en: '{n} circles of {r} m radius',
  },
  'spec.shape.circularOne': {
    pt: '1 círculo de {r} m de raio',
    en: '1 circle of {r} m radius',
  },
  'spec.shape.video': { pt: 'vídeo', en: 'video' },
  'spec.shots': { pt: '{n} fotos por ponto', en: '{n} photos per point' },
  'spec.overlapFront': { pt: 'sobreposição horizontal {f} %', en: 'horizontal overlap {f} %' },
  'spec.speed': { pt: '{v} m/s', en: '{v} m/s' },
  'spec.spacing': { pt: 'linhas a {m} m', en: 'lines {m} m apart' },
  'spec.overlap': { pt: 'sobreposição {f}/{s} %', en: 'overlap {f}/{s} %' },
  'spec.side': { pt: 'sobreposição lateral {p} %', en: 'side overlap {p} %' },
  'spec.fov': { pt: 'FOV de trabalho {x}', en: 'working FOV {x}' },
  'spec.fovOf': { pt: '{d}° de {full}°', en: '{d}° of {full}°' },
  'spec.gsd': { pt: 'GSD {v} cm/px', en: 'GSD {v} cm/px' },
  'spec.gimbal': { pt: 'gimbal a {d}°', en: 'gimbal at {d}°' },
  'spec.oblique': { pt: 'oblíqua inteligente a {d}°', en: 'Smart Oblique at {d}°' },
  'spec.cross': { pt: 'dupla grelha', en: 'crosshatch' },
  'spec.crossNadir': { pt: 'dupla grelha e passagem nadir', en: 'crosshatch and nadir pass' },
  'spec.trigger.distance': { pt: 'uma foto a cada {m} m', en: 'one photo every {m} m' },
  'spec.trigger.time': { pt: 'uma foto a cada {s} s', en: 'one photo every {s} s' },
  'spec.trigger.waypoint': {
    pt: 'uma foto em cada waypoint, a {m} m',
    en: 'one photo at each waypoint, {m} m apart',
  },
  'spec.rate': { pt: '{khz} kHz', en: '{khz} kHz' },
  'spec.returns': { pt: '{n} retornos', en: '{n} returns' },
  'spec.returnsOne': { pt: '1 retorno', en: '1 return' },
  'spec.scan': { pt: 'varrimento {mode}', en: '{mode} scan' },
  'spec.pcPhoto': {
    pt: 'fotos de {size} a cada {s} s ({pct} % frontal)',
    en: '{size} photos every {s} s ({pct} % forward)',
  },
  'spec.imuIs': { pt: 'IMU: {x}', en: 'IMU: {x}' },
  'spec.imu': {
    pt: '{n} passagens de {m} m no início e no fim de cada voo, no KMZ',
    en: '{n} passes of {m} m at the start and end of each flight, in the KMZ',
  },
  'spec.imuMid': {
    pt: 'mais {n} a meio das linhas longas, com paragem, na missão toda',
    en: 'plus {n} halfway along long lines, with a stop, over the whole mission',
  },
  'spec.imuMidOne': {
    pt: 'mais 1 a meio de uma linha longa, com paragem, na missão toda',
    en: 'plus 1 halfway along a long line, with a stop, over the whole mission',
  },
  'spec.imuManual': {
    pt: 'À mão, não vai no KMZ. U da YellowScan: frente, trás e frente sem rodar a aeronave, e volta em U; 120 m a 15 m/s, alinhado com o vento',
    en: 'By hand, not in the KMZ. YellowScan U pattern: forward, back and forward without turning the aircraft, then a U-turn; 120 m at 15 m/s, aligned with the wind',
  },
  'spec.imuOff': { pt: 'sem calibração na rota', en: 'no calibration on the route' },
  'spec.control': { pt: 'controlo {x}', en: 'control lines {x}' },
  'spec.controlEvery': { pt: 'a cada {m} m', en: 'every {m} m' },
  'spec.controlNone': { pt: 'desligado', en: 'off' },
  'spec.overlapLines': { pt: '{n} linhas', en: '{n} lines' },
  'spec.overlapLinesOne': { pt: '1 linha', en: '1 line' },
  'spec.overlapNone': { pt: 'nenhuma', en: 'none' },
  'spec.cal': {
    pt: 'oito de {side} m de lado, a {h} m do terreno',
    en: 'figure of eight, {side} m sides, {h} m above the ground',
  },
  'spec.calOff': { pt: 'desligado', en: 'off' },
  'spec.calNoPoint': {
    pt: 'sem ponto marcado: a missão sai sem ele',
    en: 'no point set: the mission leaves without it',
  },
}
