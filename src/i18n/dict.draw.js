/**
 * O desenho e a edição com medidas e coordenadas, no mapa e nas barras por cima dele, e
 * as linhas alinhadas com um lado da área (#274).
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
  // a esfera das medidas face às coordenadas PT-TM06: o tamanho está medido em
  // tests/unit/coordenadas-vertice.test.mjs
  'draw.modelNote': {
    pt: 'As distâncias medem-se numa esfera, como as do plano de voo. Nas coordenadas PT-TM06, 1000 m são 998 a 999 m para norte e 1002 a 1003 m para leste.',
    en: 'Distances are measured on a sphere, like those of the flight plan. In PT-TM06 coordinates, 1000 m are 998 to 999 m to the north and 1002 to 1003 m to the east.',
  },
  'draw.modelAbout': { pt: 'Distâncias e coordenadas', en: 'Distances and coordinates' },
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
  // com uma área já no mapa, a desenhar outra
  'draw.keepsArea': {
    pt: 'A área de agora fica no projecto até concluir o desenho. Esc larga o desenho e deixa-a como está.',
    en: 'The current area stays in the project until you finish the drawing. Esc drops the drawing and leaves it as it is.',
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
  // o rectângulo: a linha de base e a profundidade
  'draw.placedBaseline': {
    pt: 'Linha de base: {m} m, {deg}°. Falta a profundidade.',
    en: 'Baseline: {m} m, {deg}°. The depth is next.',
  },
  'draw.depth': { pt: 'Profundidade (m)', en: 'Depth (m)' },
  'draw.depthName': { pt: 'Profundidade', en: 'Depth' },
  'draw.depthShort': { pt: 'prof.', en: 'depth' },
  'draw.typingDepth': { pt: 'Profundidade: {m} m.', en: 'Depth: {m} m.' },
  'draw.flip': { pt: 'Outro lado', en: 'Other side' },
  'draw.flipTitle': {
    pt: 'Passa o rectângulo para o outro lado da linha de base',
    en: 'Moves the rectangle to the other side of the baseline',
  },
  'draw.needDepth': {
    pt: 'Falta a profundidade: escreva-a, ou clique no mapa a essa distância do lado.',
    en: 'The depth is missing: type it, or click on the map at that distance from the side.',
  },
  'draw.smallRect': {
    pt: 'Cada lado do rectângulo tem de ter pelo menos {min} m.',
    en: 'Each side of the rectangle must be at least {min} m.',
  },
  // recolher a barra
  'draw.details': { pt: 'Campos e totais do desenho', en: 'Drawing fields and totals' },
  'draw.collapse': { pt: 'Recolher a barra', en: 'Collapse the bar' },
  'draw.expand': { pt: 'Mostrar os campos e os totais', en: 'Show the fields and totals' },
  // prender a vértices e lados, e o vértice por coordenadas
  'draw.catch': { pt: 'Prender a vértices', en: 'Snap to vertices' },
  'draw.catchTitle': {
    pt: 'Prende o cursor aos vértices e lados que já existem (área, zonas e partes importadas). O Alt solta-o enquanto estiver em baixo.',
    en: 'Snaps the cursor to existing vertices and sides (area, zones and imported parts). Hold Alt to release it.',
  },
  'draw.onVertex': { pt: 'num vértice', en: 'on a vertex' },
  'draw.onSide': { pt: 'num lado', en: 'on a side' },
  'draw.coords': { pt: 'Por coordenadas…', en: 'By coordinates…' },
  'draw.coordsPlace': { pt: 'Pôr aqui', en: 'Place here' },
  'coord.title': { pt: 'Coordenadas dos vértices', en: 'Vertex coordinates' },
  'coord.system': { pt: 'Sistema de coordenadas', en: 'Coordinate system' },
  'coord.pttm06': { pt: 'PT-TM06 / ETRS89', en: 'PT-TM06 / ETRS89' },
  'coord.wgs84': { pt: 'WGS84 (graus)', en: 'WGS84 (degrees)' },
  'coord.x': { pt: 'X/M (m)', en: 'X/M (m)' },
  'coord.y': { pt: 'Y/P (m)', en: 'Y/P (m)' },
  'coord.lon': { pt: 'Longitude (°)', en: 'Longitude (°)' },
  'coord.lat': { pt: 'Latitude (°)', en: 'Latitude (°)' },
  'coord.number': { pt: 'N.º', en: 'No.' },
  'coord.copy': { pt: 'Copiar coordenadas', en: 'Copy coordinates' },
  'coord.copyArea': { pt: 'Copiar coordenadas da área', en: 'Copy area coordinates' },
  'coord.copyZone': { pt: 'Copiar coordenadas da zona Z{n}', en: 'Copy zone Z{n} coordinates' },
  'coord.copyAreaTitle': {
    pt: 'Copia os vértices da área, para colar numa folha de cálculo',
    en: 'Copies the area vertices, to paste into a spreadsheet',
  },
  'coord.copyZoneTitle': {
    pt: 'Copia os vértices da zona Z{n}, para colar numa folha de cálculo',
    en: 'Copies the vertices of zone Z{n}, to paste into a spreadsheet',
  },
  'coord.copied': {
    pt: '{n} vértices copiados em {system}.',
    en: '{n} vertices copied in {system}.',
  },
  'coord.copyFailed': {
    pt: 'Não se copiou nada: o browser recusou o acesso à área de transferência. Dê-lhe essa permissão e tente outra vez.',
    en: 'Nothing was copied: the browser refused access to the clipboard. Grant that permission and try again.',
  },
  // o que impede um ponto escrito
  'coord.err.number': {
    pt: 'Escreva as duas coordenadas em algarismos, com vírgula ou ponto decimal.',
    en: 'Type both coordinates as numbers, with a decimal comma or point.',
  },
  'coord.err.degrees': {
    pt: 'A longitude vai de −180 a 180° e a latitude de −85 a 85°.',
    en: 'The longitude goes from −180 to 180° and the latitude from −85 to 85°.',
  },
  'coord.err.pttm06': {
    pt: 'Fica fora de Portugal continental, onde o PT-TM06 vale: verifique os valores ou escolha WGS84.',
    en: 'It is outside mainland Portugal, where PT-TM06 is valid: check the values or choose WGS84.',
  },
  'coord.err.same': {
    pt: 'Fica em cima de um vértice vizinho: afaste-o pelo menos meio metro.',
    en: 'It falls on a neighbouring vertex: move it at least half a metre away.',
  },
  'coord.err.far': {
    pt: 'Fica a mais de {max} km do vértice vizinho: verifique se as coordenadas não estão trocadas.',
    en: 'It is more than {max} km from the neighbouring vertex: check that the coordinates are not swapped.',
  },
  'coord.err.distance': {
    pt: 'A distância tem de ser maior do que 0 e até {max} km.',
    en: 'The distance must be more than 0 and up to {max} km.',
  },
  'coord.err.azimuth': {
    pt: 'O azimute vai de 0 a 360°.',
    en: 'The azimuth goes from 0 to 360°.',
  },
  // a caixa do vértice seleccionado
  /* ---- Rectângulo e quadrado pelo centro ---- */
  'anchor.bar': { pt: 'Forma pelo centro', en: 'Shape from the centre' },
  'anchor.place': {
    pt: 'Clique no mapa para marcar o centro. Esc larga a ferramenta.',
    en: 'Click the map to set the centre. Esc leaves the tool.',
  },
  'anchor.move': {
    pt: 'Outro clique muda o centro. Esc larga a ferramenta.',
    en: 'Another click moves the centre. Esc leaves the tool.',
  },
  'vertex.box': { pt: 'Vértice seleccionado', en: 'Selected vertex' },
  'vertex.close': {
    pt: 'Fechar e largar o vértice (Esc)',
    en: 'Close and deselect the vertex (Esc)',
  },
  'vertex.side': { pt: 'Lado que chega ao vértice', en: 'Side arriving at the vertex' },
  'vertex.sideTitle': {
    pt: 'O lado que vem do vértice anterior. Mudá-lo move só este vértice.',
    en: 'The side coming from the previous vertex. Changing it moves only this vertex.',
  },
  'vertex.length': { pt: 'Lado {a}→{b} (m)', en: 'Side {a}→{b} (m)' },
  'vertex.apply': { pt: 'Aplicar', en: 'Apply' },
  'vertex.remove': { pt: 'Remover vértice', en: 'Remove vertex' },
  // a régua
  'ruler.tool': { pt: 'Régua', en: 'Ruler' },
  'ruler.name': { pt: 'Régua: medir no mapa', en: 'Ruler: measure on the map' },
  'ruler.first': {
    pt: 'Régua: clique no primeiro ponto. Esc sai.',
    en: 'Ruler: click the first point. Esc exits.',
  },
  'ruler.second': { pt: 'Clique no segundo ponto.', en: 'Click the second point.' },
  'ruler.result': { pt: '{m} m · {deg}°', en: '{m} m · {deg}°' },
  'ruler.again': {
    pt: 'Clique para medir outra vez; Esc limpa.',
    en: 'Click to measure again; Esc clears.',
  },
  // alinhar as linhas com um lado da área (SideAlign.jsx)
  'side.title': { pt: 'Alinhar com um lado', en: 'Align with a side' },
  'side.help': {
    pt: 'Escolha um lado na lista, ou clique nele no mapa. Com um vértice seleccionado, é o lado que lhe chega, a âmbar no mapa. As linhas ficam paralelas ou perpendiculares ao lado, a 0,1°.',
    en: 'Choose a side in the list, or click it on the map. With a vertex selected, it is the side arriving at it, in amber on the map. The lines become parallel or perpendicular to the side, to 0.1°.',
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
