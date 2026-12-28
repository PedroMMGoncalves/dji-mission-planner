// O que se diz de um ficheiro importado e que não é um erro (`imp.*`): o sistema de
// coordenadas, o que se simplificou, o que não veio e o que não parece certo.
export default {
  'imp.crs': {
    pt: 'Convertido de {name}: a passagem para WGS84 usada aqui tem um erro até {m} m. Se precisar de melhor, exporte o ficheiro do SIG em PT-TM06/ETRS89.',
    en: 'Converted from {name}: the transformation to WGS84 used here has an error of up to {m} m. If you need better, export the file from the GIS in PT-TM06/ETRS89.',
  },
  'imp.crsOwn': {
    pt: 'Convertido de {name} com a transformação que o próprio ficheiro traz, de exactidão desconhecida. Confirme a posição no mapa.',
    en: 'Converted from {name} with the transformation the file itself carries, of unknown accuracy. Check the position on the map.',
  },
  'imp.skipped': {
    pt: 'Ficheiros do ZIP que não se leram: {names}.',
    en: 'Files in the ZIP that were not read: {names}.',
  },
  'imp.simplified': {
    pt: 'O contorno tinha {from} vértices e ficou com {to}: desvia-se até {m} m do que está no ficheiro.',
    en: 'The outline had {from} vertices and kept {to}: it departs by up to {m} m from the one in the file.',
  },
  'imp.flat': {
    pt: 'Polígonos sem área que ficaram de fora: {n}.',
    en: 'Polygons with no area, left out: {n}.',
  },
  'imp.mission': {
    pt: 'Da missão vieram o contorno, o nome, a altura e a velocidade. A aeronave, o sensor e as sobreposições são os que já cá estavam: confirme-os em «Aeronave e sensor».',
    en: 'The outline, name, height and speed came from the mission. The aircraft, the sensor and the overlaps are the ones already set here: check them under “Aircraft and sensor”.',
  },
  // as cotas de um MDT que não parecem certas (mission/demCheck.js)
  'imp.dem.title': {
    pt: 'As cotas deste MDT estão certas?',
    en: 'Are this DTM’s elevations right?',
  },
  'imp.dem.offset': {
    pt: 'as cotas andam pelos {own} m, e o relevo global no mesmo sítio pelos {global} m ({m} m de diferença).',
    en: 'its elevations are around {own} m, and the global terrain in the same place around {global} m ({m} m apart).',
  },
  'imp.dem.relief': {
    pt: 'o desnível é {ratio} vezes o do relevo global no mesmo sítio.',
    en: 'its relief is {ratio} times that of the global terrain in the same place.',
  },
  'imp.dem.range': {
    pt: 'tem cotas de {min} a {max} m, que não há neste sítio.',
    en: 'it has elevations from {min} to {max} m, which do not exist here.',
  },
  'imp.dem.hint': {
    pt: 'Costuma ser a unidade (pés, centímetros) ou uma escala que o ficheiro não declara. Com cotas erradas, a aeronave voa à altura errada.',
    en: 'It is usually the unit (feet, centimetres) or a scale the file does not declare. With wrong elevations, the aircraft flies at the wrong height.',
  },
  'imp.dem.use': { pt: 'Usar mesmo assim', en: 'Use it anyway' },
  'imp.dem.cancel': { pt: 'Não usar', en: 'Do not use it' },
  // a pergunta antes de aceitar (hooks/useImportCheck.js)
  'imp.ask.title': { pt: 'É esta a área?', en: 'Is this the right area?' },
  'imp.ask.titleLine': { pt: 'É esta a linha?', en: 'Is this the right line?' },
  'imp.ask.titleLeft': {
    pt: 'E o que fica longe da área nova?',
    en: 'What about what is left far from the new area?',
  },
  'imp.ask.swapped': {
    pt: 'Fica fora de Portugal (latitude {lat}, longitude {lon}); com a latitude e a longitude trocadas fica em Portugal.',
    en: 'It is outside Portugal (latitude {lat}, longitude {lon}); with latitude and longitude swapped it is in Portugal.',
  },
  'imp.ask.outside': {
    pt: 'Fica fora de Portugal (latitude {lat}, longitude {lon}). Se não é lá o voo, o sistema de coordenadas está errado.',
    en: 'It is outside Portugal (latitude {lat}, longitude {lon}). If the flight is not there, the coordinate system is wrong.',
  },
  'imp.ask.far.area': {
    pt: 'Fica a {km} km da área que está no mapa.',
    en: 'It is {km} km from the area on the map.',
  },
  'imp.ask.far.base': {
    pt: 'Fica a {km} km da base mais próxima.',
    en: 'It is {km} km from the nearest base.',
  },
  'imp.ask.huge': { pt: 'Tem {ha} ha.', en: 'It measures {ha} ha.' },
  'imp.ask.leftBases': {
    pt: 'Bases a mais de {km} km da área nova: {names}.',
    en: 'Bases more than {km} km from the new area: {names}.',
  },
  'imp.ask.leftZones': {
    pt: 'Zonas de exclusão a mais de {km} km da área nova: {names}.',
    en: 'Exclusion zones more than {km} km from the new area: {names}.',
  },
  'imp.ask.yes': { pt: 'Importar assim', en: 'Import as it is' },
  'imp.ask.swap': { pt: 'Trocar latitude e longitude', en: 'Swap latitude and longitude' },
  'imp.ask.remove': { pt: 'Importar e retirá-las', en: 'Import and remove them' },
  'imp.ask.keep': { pt: 'Importar e deixá-las', en: 'Import and keep them' },
  'imp.ask.cancel': { pt: 'Cancelar', en: 'Cancel' },
}
