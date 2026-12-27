/**
 * As medidas de um desenho por acabar, no mapa e na barra por cima dele, e as linhas
 * alinhadas com um lado da área (#274).
 */
export default {
  'draw.bar': { pt: 'Medidas do desenho', en: 'Drawing measures' },
  'draw.distance': { pt: 'Distância (m)', en: 'Distance (m)' },
  'draw.azimuth': { pt: 'Azimute (°)', en: 'Azimuth (°)' },
  'draw.place': { pt: 'Pôr vértice', en: 'Place vertex' },
  'draw.snap': { pt: 'Ângulos de 45°', en: '45° angles' },
  'draw.snapTitle': {
    pt: 'Prende o lado a múltiplos de 45° do lado anterior (do norte, no primeiro). O mesmo que manter o Shift.',
    en: 'Locks the side to multiples of 45° from the previous side (from north, for the first one). Same as holding Shift.',
  },
  'draw.snapped': { pt: 'preso a 45°', en: 'snapped to 45°' },
  'draw.length': { pt: 'Comprimento', en: 'Length' },
  'draw.perimeter': { pt: 'Perímetro', en: 'Perimeter' },
  'draw.area': { pt: 'Área', en: 'Area' },
  'draw.totalsTitle': {
    pt: 'Do desenho como está, fechado no primeiro vértice',
    en: 'Of the drawing as it stands, closed at the first vertex',
  },
  'draw.radius': { pt: 'Raio', en: 'Radius' },
  'draw.zoneTotalsTitle': {
    pt: 'Da zona como está desenhada, antes de cortada pelo contorno da área',
    en: 'Of the zone as drawn, before it is clipped by the area outline',
  },
  'draw.base': { pt: 'Base {label}: {m} m', en: 'Base {label}: {m} m' },
  'draw.baseBeyond': {
    pt: 'Base {label}: {m} m · fora do alcance visual',
    en: 'Base {label}: {m} m · beyond visual range',
  },
  'draw.reach': { pt: 'Base {label}: à vista até {m} m', en: 'Base {label}: in sight up to {m} m' },
  'draw.hint': {
    pt: 'Para medidas certas, escreva a distância e aponte a direcção, ou passe ao azimute com Tab; Enter põe o vértice e, sem nada escrito, conclui. Shift prende a ângulos de 45°.',
    en: 'For exact measures, type the distance and point the direction, or press Tab for the azimuth; Enter places the vertex and, with nothing typed, finishes. Shift snaps to 45° angles.',
  },
  // o que se anuncia e aparece na barra
  'draw.placedFirst': { pt: 'Primeiro vértice posto.', en: 'First vertex placed.' },
  'draw.placedCentre': {
    pt: 'Centro marcado: escreva o raio e prima Enter, ou clique à distância dele.',
    en: 'Centre placed: type the radius and press Enter, or click at that distance.',
  },
  'draw.badRadius': {
    pt: 'O raio vai de {min} a {max} m.',
    en: 'The radius goes from {min} to {max} m.',
  },
  'draw.needRadius': {
    pt: 'Falta o raio: escreva-o, ou clique no mapa à distância dele.',
    en: 'The radius is missing: type it, or click on the map at that distance.',
  },
  'draw.placed': {
    pt: 'Vértice {n} posto: {m} m, {deg}°.',
    en: 'Vertex {n} placed: {m} m, {deg}°.',
  },
  'draw.removed': {
    pt: 'Último vértice retirado; ficam {n}.',
    en: 'Last vertex removed; {n} left.',
  },
  'draw.typing': {
    pt: 'Distância: {d}. Azimute: {a}. A escrever: {field}.',
    en: 'Distance: {d}. Azimuth: {a}. Typing: {field}.',
  },
  'draw.typingRadius': { pt: 'Raio: {r} m.', en: 'Radius: {r} m.' },
  'draw.free': { pt: 'livre', en: 'free' },
  'draw.fieldD': { pt: 'distância', en: 'distance' },
  'draw.fieldA': { pt: 'azimute', en: 'azimuth' },
  'draw.badDistance': {
    pt: 'A distância tem de ser maior do que 0 e até {max} km.',
    en: 'The distance must be more than 0 and up to {max} km.',
  },
  'draw.badAzimuth': {
    pt: 'O azimute vai de 0 a 360°.',
    en: 'The azimuth goes from 0 to 360°.',
  },
  'draw.tooShort': {
    pt: 'Demasiado perto do vértice anterior.',
    en: 'Too close to the previous vertex.',
  },
  'draw.needBoth': {
    pt: 'Escreva a distância e o azimute, ou clique no mapa.',
    en: 'Type the distance and the azimuth, or click on the map.',
  },
  'draw.needDistance': {
    pt: 'Falta a distância: escreva-a ou aponte no mapa.',
    en: 'The distance is missing: type it or point on the map.',
  },
  'draw.needDirection': {
    pt: 'Falta a direcção: escreva o azimute ou aponte no mapa.',
    en: 'The direction is missing: type the azimuth or point on the map.',
  },
  'draw.needVertices': {
    pt: 'São precisos pelo menos {n} vértices para concluir.',
    en: 'At least {n} vertices are needed to finish.',
  },
  // alinhar as linhas com um lado da área (SideAlign.jsx)
  'side.title': { pt: 'Alinhar com um lado', en: 'Align with a side' },
  'side.help': {
    pt: 'Escolha um lado na lista, ou clique nele no mapa. Com um vértice seleccionado, é o lado a seguir a ele. As linhas ficam paralelas ou perpendiculares ao lado, a 0,1°.',
    en: 'Choose a side in the list, or click it on the map. With a vertex selected, it is the side that follows it. The lines become parallel or perpendicular to the side, to 0.1°.',
  },
  'side.choose': { pt: 'Lado da área', en: 'Side of the area' },
  'side.none': { pt: 'Escolher um lado', en: 'Choose a side' },
  'side.name': { pt: 'Lado {n}: {m} m, {deg}°', en: 'Side {n}: {m} m, {deg}°' },
  'side.actions': { pt: 'Linhas em relação ao lado', en: 'Lines relative to the side' },
  'side.parallel': { pt: 'Linhas paralelas', en: 'Lines parallel' },
  'side.perpendicular': { pt: 'Linhas perpendiculares', en: 'Lines perpendicular' },
  'side.parallelTitle': {
    pt: 'Linhas paralelas a este lado',
    en: 'Lines parallel to this side',
  },
  'side.perpendicularTitle': {
    pt: 'Linhas perpendiculares a este lado',
    en: 'Lines perpendicular to this side',
  },
  'side.close': { pt: 'Largar o lado (Esc)', en: 'Deselect the side (Esc)' },
}
