/**
 * Dicionário PT/EN do painel de controlo (ControlPanel.jsx).
 *
 * Convenção de chaves: `cp.<secção>.<campo>`. As secções seguem a ordem do
 * painel: mission · drone · flight · orientation · buffer · area · split ·
 * terrain · gcp. Interpolação com `{var}` (ver `useT()` em src/i18n.jsx).
 *
 * Nomes próprios e siglas (DJI Pilot 2, CAOP, DGT, Esri, LiDAR, GSD, VLOS,
 * WPML, KML, KMZ, GeoTIFF, PT-TM06) e unidades não são traduzidos.
 */

export default {
  /* ---- Missão ---- */
  'cp.mission.namePlaceholder': { pt: 'nome-da-missao', en: 'mission-name' },
  'cp.mission.nameHintA': {
    pt: 'Nome dos ficheiros exportados',
    en: 'Name of the exported files',
  },
  'cp.mission.nameHintB': {
    pt: 'e da missão no DJI Pilot 2.',
    en: 'and of the mission in DJI Pilot 2.',
  },
  'cp.mission.save': { pt: 'Guardar projecto', en: 'Save project' },
  'cp.mission.saveTitle': {
    pt: 'Descarregar o projecto completo (.json): o plano, a checklist de campo e o registo dos voos feitos',
    en: 'Download the complete project (.json): the plan, the field checklist and the log of the flights done',
  },
  'cp.mission.open': { pt: 'Abrir projecto', en: 'Open project' },
  'cp.mission.openTitle': {
    pt: 'Abrir um projecto guardado (.json), com a checklist e os voos feitos que trouxer',
    en: 'Open a saved project (.json), with the checklist and the flights done it carries',
  },
  'cp.mission.autosave': {
    pt: 'O trabalho é gravado automaticamente neste browser. O ficheiro de «Guardar projecto» leva o plano, a checklist de campo e o registo dos voos feitos; o relevo importado não vai nele.',
    en: 'Your work is saved automatically in this browser. The “Save project” file carries the plan, the field checklist and the log of the flights done; imported terrain is not in it.',
  },

  /* ---- Drone / Sensor ---- */
  'cp.drone.rtk': { pt: 'Posicionamento RTK activo', en: 'RTK positioning active' },
  'cp.drone.rtkHint': {
    pt: 'Reduz o erro de posição de ±0,5 / ±1,5 m (GNSS) para centímetros nos intervalos de GSD e sobreposição.',
    en: 'Narrows the position error from ±0.5 / ±1.5 m (GNSS) to centimetres in the GSD and overlap ranges.',
  },
  'cp.drone.payload': { pt: 'Payload / Sensor', en: 'Payload / Sensor' },
  /* posição do payload (wpml:payloadPositionIndex): os suportes do M300 RTK */
  'cp.drone.position': { pt: 'Posição do payload', en: 'Payload position' },
  'cp.drone.position.0': { pt: 'Inferior esquerdo (0)', en: 'Lower left (0)' },
  'cp.drone.position.1': { pt: 'Inferior direito (1)', en: 'Lower right (1)' },
  'cp.drone.position.2': { pt: 'Superior (2)', en: 'Upper (2)' },
  'cp.drone.positionHint': {
    pt: 'Tem de ser o suporte onde o payload está montado (esquerda e direita olhando para o nariz): as acções de gimbal e de foto do KMZ vão para esse suporte.',
    en: 'Must be the port the payload is fitted to (left and right looking towards the nose): the KMZ gimbal and photo actions go to that port.',
  },
  'cp.drone.positionShort.0': { pt: 'suporte inferior esquerdo (0)', en: 'lower-left port (0)' },
  'cp.drone.positionShort.1': { pt: 'suporte inferior direito (1)', en: 'lower-right port (1)' },
  'cp.drone.positionShort.2': { pt: 'suporte superior (2)', en: 'upper port (2)' },
  'cp.drone.lidarSpecs': {
    pt: '{desc} · FOV nominal {fov}° · tecto operacional {agl} m AGL',
    en: '{desc} · nominal FOV {fov}° · operational ceiling {agl} m AGL',
  },
  'cp.drone.effectiveFov': { pt: 'FOV de trabalho', en: 'Working FOV' },
  'cp.drone.effectiveFovReset': { pt: 'Nominal', en: 'Nominal' },
  'cp.drone.effectiveFovResetTitle': {
    pt: 'Voltar ao FOV nominal do sensor ({fov}°)',
    en: 'Back to the sensor nominal FOV ({fov}°)',
  },
  /* ---- Pontos de inspecção (R2.9) ---- */
  // o nome da acção, o mesmo no cartão 6 e na barra sobre o mapa («Inspecção»)
  'cp.inspect.mark': { pt: 'Marcar pontos de inspecção', en: 'Place inspection points' },
  'cp.inspect.markTitle': {
    pt: 'Cada clique no mapa acrescenta um ponto de inspecção; volte a carregar para terminar',
    en: 'Each map click adds an inspection point; press again to finish',
  },
  'cp.inspect.markHint': {
    pt: 'Clique no mapa para acrescentar pontos. Arraste um marcador para o mover.',
    en: 'Click the map to add points. Drag a marker to move it.',
  },
  'cp.inspect.height': { pt: 'altura', en: 'hgt' },
  'cp.inspect.heightTitle': {
    pt: 'Altura acima do ponto de descolagem, em metros',
    en: 'Height above the take-off point, in metres',
  },
  'cp.inspect.heading': { pt: 'rumo', en: 'hdg' },
  'cp.inspect.headingTitle': {
    pt: 'Rumo fixo em graus; vazio = segue a rota',
    en: 'Fixed heading in degrees; empty = follows the route',
  },
  'cp.inspect.pitch': { pt: 'pitch', en: 'pitch' },
  'cp.inspect.pitchTitle': {
    pt: 'Inclinação (pitch) do gimbal neste ponto; vazio = mantém o anterior',
    en: 'Gimbal pitch at this point; empty = keeps the previous one',
  },
  'cp.inspect.photo': { pt: 'Fotografar neste ponto', en: 'Take a photo at this point' },
  'cp.inspect.suggest': { pt: 'Sugerir ordem', en: 'Suggest order' },
  'cp.inspect.suggestTitle': {
    pt: 'Reordena por vizinho-mais-próximo a partir da base (ou do 1.º ponto)',
    en: 'Reorders by nearest neighbour starting at the base (or the 1st point)',
  },
  'cp.inspect.export': { pt: 'Exportar KMZ', en: 'Export KMZ' },
  'cp.inspect.crossesZone': {
    pt: 'A ligação entre dois pontos cruza uma zona a não sobrevoar: mude a ordem dos pontos, ou acrescente um que a contorne.',
    en: 'The leg between two points crosses a no-overflight zone: change the order of the points, or add one that goes around it.',
  },
  'cp.inspect.holes': {
    pt: 'Faltam dados de relevo entre os pontos, e não se pode exportar. Carregue o relevo em falta ou importe um MDT que os cubra.',
    en: 'Terrain data is missing between the points, so they cannot be exported. Load the missing terrain or import a DTM that covers them.',
  },
  'cp.inspect.collision': {
    pt: 'A rota colide com o terreno entre {a} e {b}: passa {m} m abaixo do solo. Aumente a altura destes pontos ou acrescente um que contorne o relevo.',
    en: 'The route collides with the terrain between {a} and {b}: it passes {m} m below ground. Increase the height of these points or add one that goes around the terrain.',
  },
  'cp.inspect.low': {
    pt: 'A rota passa a {m} m do solo entre {a} e {b}; o mínimo recomendado é 15 m.',
    en: 'The route passes {m} m above ground between {a} and {b}; the recommended minimum is 15 m.',
  },
  'cp.inspect.transitHoles': {
    pt: 'Faltam dados de relevo entre a base {base} e os pontos. Mude a base ou importe um MDT que cubra o percurso.',
    en: 'Terrain data is missing between base {base} and the points. Move the base or import a DTM covering the path.',
  },
  'cp.inspect.outCollision': {
    pt: 'A ida da base {base} ao primeiro ponto colide com o terreno: passa {m} m abaixo do solo, a {h} m acima da base. Mude a base, a altura do primeiro ponto ou a ordem dos pontos.',
    en: 'The way from base {base} to the first point collides with the terrain: it passes {m} m below ground, at {h} m above the base. Move the base, or change the height of the first point or the order of the points.',
  },
  'cp.inspect.outLow': {
    pt: 'A ida da base {base} ao primeiro ponto, a {h} m acima da base, passa a {m} m do solo; o mínimo recomendado é 15 m.',
    en: 'The way from base {base} to the first point, at {h} m above the base, passes {m} m above ground; the recommended minimum is 15 m.',
  },
  'cp.inspect.backCollision': {
    pt: 'O regresso do último ponto à base {base} colide com o terreno: passa {m} m abaixo do solo, a {h} m acima da base. Aumente o RTH ou mude a base.',
    en: 'The return from the last point to base {base} collides with the terrain: it passes {m} m below ground, at {h} m above the base. Increase the RTH or move the base.',
  },
  'cp.inspect.backLow': {
    pt: 'O regresso do último ponto à base {base}, a {h} m acima da base, passa a {m} m do solo; o mínimo recomendado é 15 m.',
    en: 'The return from the last point to base {base}, at {h} m above the base, passes {m} m above ground; the recommended minimum is 15 m.',
  },
  'cp.inspect.returnCollision': {
    pt: 'Com o RTH a {rth} m, um regresso a meio da inspecção colidiria com o terreno: passaria {m} m abaixo do solo. Defina o RTH para {need} m ou mais, ou mude a base.',
    en: 'With RTH at {rth} m, a return partway through the inspection would collide with the terrain: it would pass {m} m below ground. Set RTH to {need} m or more, or move the base.',
  },
  'cp.inspect.returnLow': {
    pt: 'Com o RTH a {rth} m, um regresso a meio da inspecção passaria a {m} m do solo. Para manter 15 m, defina o RTH para {need} m.',
    en: 'With RTH at {rth} m, a return partway through the inspection would pass {m} m above ground. To keep 15 m, set RTH to {need} m.',
  },
  'cp.inspect.vlos': {
    pt: 'A rota excede a distância VLOS: chega a {m} m da base {base} e o limite definido para a aeronave é {vlos} m. Mova a base ou reparta os pontos por várias missões. Na categoria aberta, a aeronave tem de estar sempre à vista.',
    en: 'The route exceeds the VLOS range: it reaches {m} m from base {base} and the limit set for the aircraft is {vlos} m. Move the base or divide the points into several missions. In the Open category the aircraft must always be in sight.',
  },
  'cp.inspect.vlosNoBase': {
    pt: 'A rota excede a distância VLOS, mesmo com a base no centro. Chega a {m} m; com {vlos} m de distância VLOS e {zone} m de zona de descolagem, o máximo é {r} m. Reparta os pontos por várias missões.',
    en: 'The route exceeds the VLOS range, even with the base at its centre. It reaches {m} m; with a VLOS range of {vlos} m and a take-off zone of {zone} m, the maximum is {r} m. Divide the points into several missions.',
  },
  'cp.inspect.noCloud': {
    pt: 'A inspecção ponto a ponto não se exporta com a L3: ela grava linhas, e só se exporta na área. Escolha uma câmara na secção Missão.',
    en: 'Point-by-point inspection is not exported with the L3: it records lines, and is only exported in the area mode. Choose a camera in the Mission section.',
  },
  'cp.inspect.noTerrain': {
    pt: 'Sem relevo sob os pontos: a exportação fica disponível quando o relevo os cobrir (é descarregado automaticamente; ou importe um MDT).',
    en: 'No terrain under the points: export becomes available once terrain covers them (it downloads on its own; or import a DTM).',
  },
  'cp.inspect.hint': {
    pt: 'As alturas são relativas ao ponto de descolagem.',
    en: 'Heights are relative to the take-off point.',
  },
  'cp.inspect.help': {
    pt: 'Missão própria, independente da grelha: rumo e inclinação por ponto, uma foto por ponto marcado.',
    en: 'A mission of its own, independent of the grid: per-point heading and pitch, one photo per marked point.',
  },
  'cp.terrain.slopeHint': {
    pt: 'Declive médio de {slope}°, a descer para {az}°. Em encostas íngremes, com seguimento do terreno: linhas ao longo das curvas de nível ({lines}°). Mantenha a câmara a nadir: com o rumo da aeronave a seguir a rota, uma câmara oblíqua inclinar-se-ia ao longo da curva de nível, não para a encosta.',
    en: 'Mean slope of {slope}° descending towards {az}°. For steep slopes with terrain following: lines along the contours ({lines}°). Keep the camera at nadir: with the aircraft heading following the route, an oblique camera would tilt along the contour, not towards the slope.',
  },
  'cp.terrain.slopeApplyLines': { pt: 'Linhas a {lines}°', en: 'Lines at {lines}°' },
  'cp.orientation.optimal': { pt: 'Óptima', en: 'Optimal' },
  'cp.orientation.optimalTitle': {
    pt: 'Procura a direcção com menos linhas dentro do polígono real (menos viragens, menos tempo)',
    en: 'Searches for the direction with the fewest lines inside the real polygon (fewer turns, less time)',
  },
  'cp.orientation.includeNadir': {
    pt: 'Passagem nadir extra (ortomosaico)',
    en: 'Extra nadir pass (orthomosaic)',
  },
  'cp.orientation.includeNadirHint': {
    pt: 'Terceira grelha na direcção da primeira, voada no fim com a câmara a −90°: garante o ortomosaico além do modelo 3D. Conta para o tempo, blocos e bateria; o GSD mostrado passa a ser o nadir (a resolução que condiciona o ortomosaico).',
    en: 'Third grid along the first direction, flown last with the camera at −90°: ensures the orthomosaic as well as the 3D model. Counts towards time, blocks and battery; the displayed GSD becomes the nadir one (the resolution that governs the orthomosaic).',
  },
  'cp.orientation.tieLine': {
    pt: 'Linha transversal de amarração',
    en: 'Perpendicular tie line',
  },
  'cp.orientation.tieLineHint': {
    pt: 'Uma passagem extra a meio do bloco, perpendicular às linhas e voada em último lugar — cruza todas as linhas, para o ajuste de faixas LiDAR (strip adjustment).',
    en: 'One extra pass across the middle of the block, perpendicular to the lines and flown last — it crosses every line, for LiDAR strip adjustment.',
  },
  'cp.flight.overshoot': { pt: 'Prolongamento por linha', en: 'Per-line overshoot' },
  'cp.flight.overshootHint': {
    pt: 'Prolonga cada linha nos dois extremos: as viragens ficam fora da área e os dados dentro dela são captados a velocidade e atitude estáveis. Sugerido 10–20 m para LiDAR; 0 desliga. Conta para o tempo e para os blocos.',
    en: 'Extends every line at both ends: turns happen outside the area and in-area data is captured at stable speed and attitude. Suggested 10–20 m for LiDAR; 0 disables. Counts towards time and block budgets.',
  },
  'cp.flight.aglCapWarn': {
    pt: 'O payload {payload} tem tecto operacional de {cap} m AGL e a rota chega a ~{worst} m sobre o terreno. Reduza a altura de voo.',
    en: 'The {payload} payload is rated to {cap} m AGL and the route reaches ~{worst} m above ground. Lower the flight height.',
  },
  'cp.drone.effectiveFovHint': {
    pt: 'Ângulo útil do feixe: a largura de varrimento e o espaçamento usam este ângulo. Os bordos do feixe têm mais ruído — é comum voar com um ângulo mais estreito do que o nominal. O sensor varre sempre o ângulo todo: os pontos de fora não contam para a densidade.',
    en: 'Working beam angle: swath and spacing use this angle. Beam edges are noisier — flying a narrower angle than nominal is common practice. The sensor always scans its full angle: the points outside do not count towards the density.',
  },
  'cp.drone.specs': {
    pt: '{camera} · sensor {w}×{h} mm · focal {focal} mm · payload {payload}',
    en: '{camera} · sensor {w}×{h} mm · focal length {focal} mm · payload {payload}',
  },
  'cp.drone.camera': { pt: 'Câmara', en: 'Camera' },
  'cp.drone.lidar': { pt: 'LiDAR (FOV)', en: 'LiDAR (FOV)' },
  'cp.drone.sensorWidth': { pt: 'Largura sensor', en: 'Sensor width' },
  'cp.drone.sensorHeight': { pt: 'Altura sensor', en: 'Sensor height' },
  'cp.drone.lens': { pt: 'Lente montada', en: 'Lens mounted' },
  'cp.drone.lensHint': {
    pt: 'Muda o GSD, a pegada, as linhas e o intervalo entre fotos. O KMZ não diz a lente ao Pilot 2: confirme a que está montada.',
    en: 'Changes the GSD, footprint, lines and photo interval. The KMZ does not tell Pilot 2 the lens: check which one is mounted.',
  },
  'cp.drone.focalLength': { pt: 'Distância focal', en: 'Focal length' },
  'cp.drone.imageWidth': { pt: 'Largura imagem', en: 'Image width' },
  'cp.drone.fov': { pt: 'FOV do feixe', en: 'Beam FOV' },
  'cp.drone.declares': { pt: 'O que o KMZ declara', en: 'What the KMZ declares' },
  'cp.drone.declaresHint': {
    pt: 'O Pilot 2 abre a missão com a aeronave e a câmara escritas no ficheiro. Com «Personalizado» não há omissão: escolha-as, ou a exportação fica bloqueada.',
    en: 'Pilot 2 opens the mission with the aircraft and the camera written in the file. With “Custom” there is no default: choose them, or the export stays blocked.',
  },
  'cp.drone.declaredAircraft': { pt: 'Aeronave declarada', en: 'Declared aircraft' },
  'cp.drone.declaredCamera': { pt: 'Câmara declarada', en: 'Declared camera' },
  'cp.drone.declareChoose': { pt: '— escolher —', en: '— choose —' },
  'cp.drone.declareOther': { pt: 'Outra (número)', en: 'Other (number)' },
  'cp.drone.declaresPending': {
    pt: 'Por confirmar: este projecto vem de uma versão anterior, em que «Personalizado» escrevia M300 RTK + Zenmuse P1 por omissão.',
    en: 'To confirm: this project comes from an earlier version, where “Custom” wrote M300 RTK + Zenmuse P1 by default.',
  },
  'cp.drone.declaresConfirm': {
    pt: 'Confirmar o que está escolhido',
    en: 'Confirm what is chosen',
  },
  'cp.drone.declaresMissing': { pt: 'Por escolher', en: 'Not chosen' },
  'cp.drone.opticsDefault': {
    pt: 'Os valores iniciais são os da câmara do Mavic 3E: escreva os da sua.',
    en: 'The initial values are those of the Mavic 3E camera: enter your own.',
  },

  /* ---- Parâmetros de voo ---- */
  'cp.flight.altitudeRel': { pt: 'Altura acima da descolagem', en: 'Height above take-off' },
  'cp.flight.altitudeTf': { pt: 'Altura AGL', en: 'AGL height' },
  'cp.flight.aglOverArea': {
    pt: 'Sobre a área, voa a {range} m acima do solo.',
    en: 'Over the area, it flies {range} m above ground.',
  },
  'cp.flight.gsdTarget': { pt: 'GSD', en: 'GSD' },
  'cp.flight.altWarnPre': { pt: 'Acima de', en: 'Above' },
  'cp.flight.altWarnPost': {
    pt: '— excede o limite geral da categoria aberta (UE): é preciso operar na categoria específica, com autorização operacional.',
    en: '— exceeds the general Open category limit (EU): operate in the Specific category, with an operational authorisation.',
  },
  'cp.flight.speed': { pt: 'Velocidade', en: 'Speed' },
  'cp.flight.frontOverlap': { pt: 'Sobreposição frontal', en: 'Forward overlap' },
  'cp.flight.sideOverlap': { pt: 'Sobreposição lateral', en: 'Side overlap' },
  'cp.flight.manualSpacing': {
    pt: 'Espaçamento manual entre linhas',
    en: 'Manual line spacing',
  },
  'cp.flight.lineDistance': { pt: 'Espaçamento entre linhas', en: 'Line spacing' },
  // a frase do que sai dos campos (panel/flightState.js)
  'cp.flight.backToSide': { pt: 'Voltar à sobreposição lateral', en: 'Back to side overlap' },
  'cp.flight.backToFront': { pt: 'Voltar à sobreposição frontal', en: 'Back to forward overlap' },
  'cp.flight.resLinesPct': {
    pt: '{m} m entre linhas ({pct} % de sobreposição lateral)',
    en: '{m} m between lines ({pct} % side overlap)',
  },
  'cp.flight.resLinesNone': {
    pt: '{m} m entre linhas (sem sobreposição lateral)',
    en: '{m} m between lines (no side overlap)',
  },
  'cp.flight.resPhotos': { pt: 'uma foto a cada {m} m', en: 'a photo every {m} m' },
  'cp.flight.resPhotosPct': {
    pt: '{every} ({pct} % de sobreposição frontal)',
    en: '{every} ({pct} % forward overlap)',
  },
  'cp.flight.resPhotosMax': {
    pt: 'uma foto a cada {m} m, no máximo',
    en: 'photos no more than {m} m apart',
  },
  'cp.flight.resL3Photos': {
    pt: 'Fotografias da L3 com {pct} % de sobreposição frontal.',
    en: 'L3 photos with {pct} % forward overlap.',
  },
  'cp.flight.resBoth': { pt: '{lines} e {photos}.', en: '{lines} and {photos}.' },
  'cp.flight.resAsked': { pt: 'À altura pedida, {text}', en: 'At the requested height, {text}' },
  'cp.flight.resDensity': {
    pt: 'Densidade média de {mean} pts/m², mínima de {min}.',
    en: 'Mean density of {mean} pts/m², minimum of {min}.',
  },
  'cp.flight.resDensityMean': {
    pt: 'Densidade média de {mean} pts/m².',
    en: 'Mean density of {mean} pts/m².',
  },
  'cp.flight.resDensityFewer': {
    pt: 'O valor mais baixo é onde o relevo estreita a faixa e o solo recebe menos passagens ({n} em vez de {of}).',
    en: 'The lowest value is where the terrain narrows the swath and the ground gets fewer passes ({n} instead of {of}).',
  },
  'cp.flight.resDensityTerrain': {
    pt: 'A densidade mínima não é calculada: sobre o relevo, a sobreposição lateral fica abaixo de 20 %.',
    en: 'The minimum density is not calculated: over the terrain, the side overlap drops below 20 %.',
  },
  'cp.flight.triggerBy': { pt: 'Disparo por', en: 'Trigger by' },
  'cp.flight.triggerDistance': { pt: 'Distância', en: 'Distance' },
  'cp.flight.triggerTime': { pt: 'Tempo', en: 'Time' },
  'cp.flight.triggerWaypoint': { pt: 'Waypoint', en: 'Waypoint' },
  'cp.flight.triggerWaypointHint': {
    pt: 'Uma foto por waypoint: cada linha é densificada a passos iguais ≤ intervalo, cada ponto leva uma acção de foto e o prolongamento não dispara. Não há disparo por distância; a paragem em cada ponto escolhe-se em «Paragem nos waypoints». Com «Seguir o terreno», os pontos de foto passam a fazer parte da rota que segue o relevo, à altura do perfil voado.',
    en: 'One photo per waypoint: each line is densified at equal steps ≤ interval, every point carries a take-photo action and the overshoot does not trigger. There is no distance trigger; stopping at each point is set in “Stop at waypoints”. With “Follow the terrain”, the photo points become part of the terrain-following route, at the height of the flown profile.',
  },
  'cp.flight.stops': { pt: 'Paragem nos waypoints', en: 'Stop at waypoints' },
  'cp.flight.stopsCorners': { pt: 'Só nos cantos', en: 'Corners only' },
  'cp.flight.stopsAll': { pt: 'Em todos', en: 'At every waypoint' },
  // a dica da escolha feita, e o que o KMZ leva nesses pontos à parte
  'cp.flight.stopsHintCorners': {
    pt: 'A aeronave pára no fim de cada linha e passa sem parar pelas fotos e pelos vértices do terreno («Turns before waypoint. Flies through» no Pilot 2).',
    en: 'The aircraft stops at the end of each line and flies through the photo points and terrain vertices (Pilot 2’s “Turns before waypoint. Flies through”).',
  },
  'cp.flight.stopsHintAll': {
    pt: 'A aeronave pára em cada waypoint (pouca luz, exposições longas), e o tempo previsto conta as paragens.',
    en: 'The aircraft stops at every waypoint (low light, long exposures), and the estimated time counts the stops.',
  },
  'cp.flight.stopsKmzCorners': { pt: 'No KMZ, nesses pontos:', en: 'In the KMZ, at those points:' },
  'cp.flight.stopsKmzAll': { pt: 'No KMZ:', en: 'In the KMZ:' },
  'cp.flight.waypointWarn': {
    pt: '{n} waypoints num só bloco — acima de 2000 a importação no Pilot 2 fica lenta; aumente o intervalo ou divida em blocos.',
    en: '{n} waypoints in a single block — above 2000 the Pilot 2 import gets slow; increase the interval or split into blocks.',
  },
  'cp.flight.gimbalPitch': { pt: 'Inclinação do gimbal', en: 'Gimbal pitch' },
  'cp.flight.overshootMin': {
    pt: 'Com a calibração do IMU, a L3 prolonga cada linha pelo menos {m} m, como o Pilot 2: um valor menor não se escreve no ficheiro.',
    en: 'With IMU calibration, the L3 extends every line by at least {m} m, as Pilot 2 does: a smaller value is not written to the file.',
  },
  'cp.flight.fixed.pointCloud': {
    pt: 'Com a L3, o ficheiro leva as escolhas do Pilot 2: gimbal a −90° e a aeronave virada para onde a rota segue. As fotografias configuram-se com a L3, no cartão «Missão».',
    en: 'With the L3, the file carries the Pilot 2 settings: gimbal at −90° and the aircraft facing along the route. The photos are set with the L3, in the “Mission” card.',
  },
  'cp.flight.fixed.lidar': {
    pt: 'Este LiDAR grava por comando próprio: o ficheiro não leva disparo nem inclinação do gimbal.',
    en: 'This LiDAR records under its own control: the file carries no trigger and no gimbal angle.',
  },
  'cp.flight.gimbalHint': {
    pt: '−90° = nadir (2D) · −60°/−45° = oblíqua, para reconstrução 3D',
    en: '−90° = nadir (2D) · −60°/−45° = oblique, for 3D reconstruction',
  },

  /* ---- Orientação das linhas ---- */
  'cp.orientation.title': { pt: 'Direcção das linhas', en: 'Line direction' },
  'cp.orientation.azimuthHint': {
    pt: 'Direcção das linhas: 0° = Norte–Sul · 90° = Este–Oeste',
    en: 'Line direction: 0° = North–South · 90° = East–West',
  },
  'cp.orientation.pending': { pt: 'por aplicar', en: 'not applied yet' },
  'cp.orientation.group': {
    pt: 'Direcção em relação ao bloco',
    en: 'Direction relative to the block',
  },
  'cp.orientation.parallel': { pt: 'Paralelas', en: 'Parallel' },
  // o rótulo curto do botão; o nome e a dica dizem o resto
  'cp.orientation.perpendicular': { pt: 'Perpendiculares', en: 'Perpendicular' },
  'cp.orientation.perpendicularShort': { pt: 'Perpend.', en: 'Perpend.' },
  'cp.orientation.oblique45': { pt: 'Oblíquas 45°', en: 'Oblique 45°' },
  'cp.orientation.relativeTitle': {
    pt: 'Direcção relativa à orientação do bloco (ou ao lado mais longo do polígono)',
    en: 'Direction relative to the block orientation (or to the longest edge of the polygon)',
  },
  'cp.orientation.reference': {
    pt: '«Paralelas», «Perpend.» e «45°» contam-se da orientação do bloco, ou do lado mais longo da área: {deg}°. «Óptima» é a direcção que cobre a área com menos linhas.',
    en: '“Parallel”, “Perpend.” and “45°” are measured from the block orientation, or from the longest side of the area: {deg}°. “Optimal” is the direction that covers the area with the fewest lines.',
  },
  'cp.orientation.smartOblique': {
    pt: 'Oblíqua inteligente (Smart Oblique, 3D)',
    en: 'Smart Oblique (3D)',
  },
  'cp.orientation.smartObliqueHint': {
    pt: 'Cinco direcções numa só passagem. As linhas saem {m} m da área, para cada lado.',
    en: 'Five directions in a single pass. The lines extend {m} m beyond the area on every side.',
  },
  'cp.orientation.smartObliqueHelp': {
    pt: 'A câmara roda entre fotografias: a prumo, para a frente, para a esquerda, para trás e para a direita. Substitui a dupla grelha num modelo 3D. O KMZ leva a área e as definições, e é o Pilot 2 que desenha as linhas e roda a câmara. Não segue o terreno nem contorna zonas de exclusão.',
    en: 'The camera swings between photos: straight down, forward, left, back and right. It replaces the crosshatch for a 3D model. The KMZ carries the area and the settings, and Pilot 2 lays out the lines and swings the camera. It does not follow the terrain or go around exclusion zones.',
  },
  'cp.orientation.smartObliquePitch': {
    pt: 'Inclinação das oblíquas',
    en: 'Oblique pitch',
  },
  'cp.orientation.crosshatch': {
    pt: 'Dupla grelha perpendicular (crosshatch, 3D)',
    en: 'Perpendicular crosshatch (3D)',
  },
  'cp.orientation.crosshatchHint': {
    pt: 'Segunda passagem a {deg}°.',
    en: 'Second pass at {deg}°.',
  },
  'cp.orientation.crosshatchHelp': {
    pt: 'Uma segunda passagem, perpendicular à primeira. Duplica o tempo de voo — os blocos por bateria são redimensionados. Sugere-se gimbal a −60°.',
    en: 'A second pass, perpendicular to the first. Doubles the flight time — the per-battery blocks are resized. A gimbal pitch of −60° is recommended.',
  },

  /* ---- Expansão (buffer) ---- */
  'cp.buffer.title': {
    pt: 'Margem da área (buffer)',
    en: 'Area buffer',
  },
  'cp.buffer.metres': {
    pt: '= {m} m para cada lado ({pct} % de √área ÷ 2; o Pilot 2 e o UgCS pedem metros)',
    en: '= {m} m on each side ({pct} % of √area ÷ 2; Pilot 2 and UgCS ask for metres)',
  },
  // com a área dividida, a margem lê-se pelo bloco (cellBuffersM): cada um
  // entra metade no vizinho, e os dois voam em comum {pct} % do lado
  'cp.buffer.blocks': {
    pt: '= {m} m para cada lado de cada bloco ({pct} % do lado de {s} m ÷ 2): dois blocos vizinhos voam {o} m em comum, às riscas no mapa',
    en: '= {m} m on each side of every block ({pct} % of the {s} m side ÷ 2): two neighbouring blocks fly {o} m in common, striped on the map',
  },
  'cp.buffer.rects': {
    pt: '= {m} m para cada lado de cada bloco ({pct} % do lado do quadrado de uma bateria, {s} m, ÷ 2): dois blocos vizinhos voam {o} m em comum, às riscas no mapa',
    en: '= {m} m on each side of every block ({pct} % of the side of a one-battery square, {s} m, ÷ 2): two neighbouring blocks fly {o} m in common, striped on the map',
  },
  'cp.buffer.cells': {
    pt: '= {m} m para cada lado de cada bloco ({pct} % de √área do bloco ÷ 2): dois blocos vizinhos voam {o} m em comum, às riscas no mapa',
    en: '= {m} m on each side of every block ({pct} % of the block’s √area ÷ 2): two neighbouring blocks fly {o} m in common, striped on the map',
  },
  'cp.buffer.cellsRange': {
    pt: '= {m} a {m2} m para cada lado, conforme o bloco ({pct} % de √área de cada bloco ÷ 2); onde dois blocos voam em comum, às riscas no mapa',
    en: '= {m} to {m2} m on each side, depending on the block ({pct} % of each block’s √area ÷ 2); where two blocks fly in common, striped on the map',
  },
  'cp.inspect.moveUp': { pt: 'Subir o ponto {n} na ordem', en: 'Move point {n} up' },
  'cp.inspect.moveDown': { pt: 'Descer o ponto {n} na ordem', en: 'Move point {n} down' },
  'cp.inspect.remove': { pt: 'Retirar o ponto {n}', en: 'Remove point {n}' },

  /* ---- Área de levantamento ---- */
  // por baixo de «Importar área»: o que se importa, ou desenhar
  'cp.area.drawOnMap': {
    pt: 'KML · KMZ · GeoJSON · SHP (.zip) · missão WPML (.kmz), ou desenhe a área na barra sobre o mapa (Polígono, Rectângulo ou Quadrado).',
    en: 'KML · KMZ · GeoJSON · SHP (.zip) · WPML mission (.kmz), or draw the area with the bar over the map (Polygon, Rectangle or Square).',
  },
  'cp.area.polygon': { pt: 'Polígono', en: 'Polygon' },
  // dicas da barra sobre o mapa: sem o nome da forma, que a barra lhes junta
  // quando o mostra só no ícone (num mapa estreito)
  'cp.area.polygonTitle': {
    pt: 'Livre, clique a clique no mapa',
    en: 'Free-form, click by click on the map',
  },
  'cp.area.rect': { pt: 'Rectângulo', en: 'Rectangle' },
  'cp.area.rectTitle': {
    pt: 'Centrado num ponto (comprimento × largura)',
    en: 'Centred on a point (length × width)',
  },
  'cp.area.rectBaseTitle': {
    pt: 'Dois pontos para um lado e a profundidade',
    en: 'Two points for one side, then the depth',
  },
  'cp.area.rectWay': { pt: 'Desenhar o rectângulo', en: 'Draw the rectangle' },
  'cp.area.rectBaseline': { pt: 'Por um lado', en: 'By one side' },
  'cp.area.rectCentre': { pt: 'Pelo centro', en: 'By the centre' },
  'cp.area.rectHintBase': {
    pt: 'Clique em dois pontos do mapa para o primeiro lado, a linha de base: ao longo de uma estrada ou de uma estrutura, por exemplo.',
    en: 'Click two points on the map for the first side, the baseline: along a road or a structure, for example.',
  },
  'cp.area.rectHintDepth': {
    pt: 'Puxe o rectângulo para um dos lados e clique, ou escreva a profundidade em metros e prima Enter.',
    en: 'Pull the rectangle to one side and click, or type the depth in metres and press Enter.',
  },
  'cp.area.rectHintKeys': {
    pt: 'A distância e o azimute do lado também se escrevem (Tab passa de um ao outro, Enter põe o ponto) e o Shift prende a 45°. Backspace volta um passo atrás; Esc cancela.',
    en: 'The distance and azimuth of the side can also be typed (Tab switches between them, Enter places the point) and Shift snaps to 45°. Backspace goes one step back; Esc cancels.',
  },
  'cp.area.anchorSizes': { pt: 'Medidas da forma', en: 'Shape size' },
  'cp.area.square': { pt: 'Quadrado', en: 'Square' },
  'cp.area.squareTitle': {
    pt: 'Centrado num ponto (lado único)',
    en: 'Centred on a point (single side)',
  },
  'cp.area.import': { pt: 'Importar área', en: 'Import area' },
  'cp.area.importHoles': {
    pt: 'Anéis interiores do polígono: {n}. São zonas de exclusão, em «Zonas de exclusão», e editam-se no mapa como a área.',
    en: 'Inner rings in the polygon: {n}. They are exclusion zones, under “Exclusion zones”, and are edited on the map like the area.',
  },
  'cp.zones.title': { pt: 'Zonas de exclusão', en: 'Exclusion zones' },
  'cp.zones.help': {
    pt: 'Uma zona desenhada aqui, ou um buraco do polígono importado (Z1, Z2, … no mapa). Um obstáculo fora da área, ou a atravessar o contorno, também se desenha aqui: fica sempre «Não sobrevoar», e conta para a deslocação e para as viragens. Clique num dos seus vértices para o seleccionar e arraste-o, ou mova-o com as setas (1 m; 10 m com Shift). Clique direito ou Delete remove-o.',
    en: 'A zone drawn here, or a hole of the imported polygon (Z1, Z2, … on the map). An obstacle outside the area, or across its outline, is drawn here too: it is always “No overflight”, and counts for the transit and the turns. Click one of its vertices to select it and drag it, or move it with the arrow keys (1 m; 10 m with Shift). Right-click or Delete removes it.',
  },
  'cp.zones.draw': { pt: 'Desenhar zona', en: 'Draw zone' },
  'cp.zones.drawTitle': {
    pt: 'Desenhar uma zona de exclusão, dentro ou fora da área: polígono, círculo ou faixa',
    en: 'Draw an exclusion zone, inside or outside the area: polygon, circle or strip',
  },
  'cp.zones.drawNoArea': {
    pt: 'Desenhar zona: desenhe ou importe primeiro a área',
    en: 'Draw zone: draw or import the area first',
  },
  'cp.zones.import': { pt: 'Importar zonas', en: 'Import zones' },
  'cp.zones.importTitle': {
    pt: 'Acrescentar à área os polígonos de um ficheiro KML, KMZ, GeoJSON ou Shapefile (.zip), como zonas de exclusão. A área fica como está.',
    en: 'Add the polygons of a KML, KMZ, GeoJSON or Shapefile (.zip) file to the area as exclusion zones. The area stays as it is.',
  },
  'cp.zones.import.found': { pt: 'polígonos no ficheiro: {n}.', en: 'polygons in the file: {n}.' },
  'cp.zones.import.crs': {
    pt: 'As coordenadas são projectadas. Escolha o sistema de origem:',
    en: 'The coordinates are projected. Choose the source system:',
  },
  'cp.zones.import.nofly': { pt: 'Marcar como não sobrevoar', en: 'Mark as no overflight' },
  'cp.zones.import.noflyHint': {
    pt: 'Sem isto ficam «Não levantar»: a rota pode passar por cima, e o que está fora da área não entra. Com isto entram todas, também as de fora.',
    en: 'Without it they are “No survey”: the route may fly over them, and what is outside the area is left out. With it they all go in, also those outside.',
  },
  'cp.zones.import.add': { pt: 'Acrescentar zonas', en: 'Add zones' },
  'cp.ref.title': { pt: 'Camadas de referência', en: 'Reference layers' },
  'cp.ref.help': {
    pt: 'Um ficheiro só para ver no mapa e prender o cursor: cadastro, caminhos, linhas de um voo anterior. Não entra na área, nas zonas, no plano nem nas exportações.',
    en: 'A file only to look at on the map and to snap to: cadastre, tracks, lines of an earlier flight. It is not part of the area, the zones, the plan or the exports.',
  },
  'cp.ref.load': { pt: 'Carregar camada de referência', en: 'Load a reference layer' },
  'cp.ref.loadTitle': {
    pt: 'Mostrar no mapa as linhas, os contornos e os pontos de um ficheiro KML, KMZ, GeoJSON ou Shapefile (.zip), sem mexer na área.',
    en: 'Show the lines, outlines and points of a KML, KMZ, GeoJSON or Shapefile (.zip) file on the map, without changing the area.',
  },
  'cp.ref.reading': { pt: 'A ler o ficheiro…', en: 'Reading the file…' },
  'cp.ref.counts': {
    pt: 'Linhas e contornos: {lines} · pontos: {points}',
    en: 'Lines and outlines: {lines} · points: {points}',
  },
  'cp.ref.show': { pt: 'Ver no mapa', en: 'Show on the map' },
  'cp.ref.remove': { pt: 'Tirar a camada {name}', en: 'Remove the layer {name}' },
  'cp.ref.session': {
    pt: 'Não se grava no projecto: depois de fechar ou recarregar a página, carregue o ficheiro outra vez.',
    en: 'Not saved in the project: after closing or reloading the page, load the file again.',
  },
  'cp.zones.cancel': { pt: 'Cancelar a zona (Esc)', en: 'Cancel the zone (Esc)' },
  'cp.zones.delete': { pt: 'Apagar a zona Z{n}', en: 'Delete zone Z{n}' },
  'cp.zones.shape': { pt: 'Forma da zona', en: 'Zone shape' },
  'cp.zones.shape.polygon': { pt: 'Polígono', en: 'Polygon' },
  'cp.zones.shape.circle': { pt: 'Círculo', en: 'Circle' },
  'cp.zones.shape.strip': { pt: 'Faixa', en: 'Strip' },
  'cp.zones.how.polygon': {
    pt: 'Clique em cada vértice e feche no primeiro, com duplo clique ou em «Concluir». Backspace tira o último; Esc cancela.',
    en: 'Click each vertex and close on the first one, with a double-click or with “Finish”. Backspace removes the last one; Esc cancels.',
  },
  'cp.zones.how.circle': {
    pt: 'Clique no centro e depois à distância do raio; ou escreva o raio e prima Enter. Esc cancela.',
    en: 'Click the centre and then at the radius distance; or type the radius and press Enter. Esc cancels.',
  },
  'cp.zones.how.strip': {
    pt: 'Clique ao longo da linha (uma linha eléctrica, uma estrada), também para lá da área, e conclua com duplo clique ou em «Concluir». Backspace tira o último; Esc cancela.',
    en: 'Click along the line (a power line, a road), also beyond the area, and end with a double-click or with “Finish”. Backspace removes the last one; Esc cancels.',
  },
  'cp.zones.radius': { pt: 'Raio', en: 'Radius' },
  'cp.zones.width': { pt: 'Largura da faixa', en: 'Strip width' },
  'cp.zones.lost': {
    pt: '{ha} ha da área ficam fora do plano: as zonas «Não sobrevoar» partem-na, e só o pedaço maior tem linhas. Vêem-se às riscas no mapa.',
    en: '{ha} ha of the area are left out of the plan: the “No overflight” zones split it, and only the largest part has lines. They are hatched on the map.',
  },
  'cp.zones.gone': {
    pt: 'As zonas «Não sobrevoar», com a faixa à volta, tapam a área toda: não há linhas em lado nenhum. Reduza a distância à zona, ou mude a zona ou a área.',
    en: 'The “No overflight” zones, with the strip around them, cover the whole area: there are no lines anywhere. Reduce the distance to the zone, or change the zone or the area.',
  },
  'cp.zones.lostLabel': { pt: 'fora do plano · {ha} ha', en: 'not planned · {ha} ha' },
  'cp.zones.closeNote': { pt: 'Fechar o aviso', en: 'Close the message' },
  // o que se diz por cima do mapa ao desenhar e ao editar (useZones.js)
  'cp.zones.note.made-survey': {
    pt: '{zones}: «Não levantar». A rota pode passar por cima; muda-se em «Zonas de exclusão».',
    en: '{zones}: “No survey”. The route may fly over it; change it under “Exclusion zones”.',
  },
  'cp.zones.note.made-nofly': {
    pt: '{zones}: «Não sobrevoar». Muda-se em «Zonas de exclusão».',
    en: '{zones}: “No overflight”. Change it under “Exclusion zones”.',
  },
  'cp.zones.note.made-outside': {
    pt: '{zones}: fora da área, ou a atravessar o contorno. Fica «Não sobrevoar»: a rota, as viragens e a deslocação de e para a base contornam-na.',
    en: '{zones}: outside the area, or across its outline. It is “No overflight”: the route, the turns and the transit to and from the base go around it.',
  },
  'cp.zones.note.now-outside': {
    pt: '{zones}: já não cabe na área. Fica inteira, «Não sobrevoar», e passa para o fim da lista.',
    en: '{zones}: no longer inside the area. It is kept whole, “No overflight”, at the end of the list.',
  },
  'cp.zones.note.clipped': {
    pt: 'Saía da área: ficou só a parte de dentro, e a rota pode passar por cima das duas. Se há aí um obstáculo, marque-a «Não sobrevoar»: volta com a forma inteira.',
    en: 'It went outside the area: only the inside part was kept, and the route may fly over both. If there is an obstacle there, mark it “No overflight”: its full shape comes back.',
  },
  'cp.zones.note.whole-again': {
    pt: '{zones}: «Não sobrevoar», outra vez com a forma inteira, também a parte que o contorno da área tinha cortado.',
    en: '{zones}: “No overflight”, with its full shape again, including the part the area outline had cut off.',
  },
  'cp.zones.note.whole-merged': {
    pt: 'Juntou-se com {zones}, que era da mesma zona.',
    en: 'Joined with {zones}, which was part of the same zone.',
  },
  'cp.zones.note.cut-unknown': {
    pt: 'Z{n}: «Não sobrevoar», mas a zona parece cortada pelo contorno da área, e este projecto não guardou a forma inteira. A rota só se afasta do que se vê no mapa: se o obstáculo continua para lá do contorno, puxe os vértices até o cobrir.',
    en: 'Z{n}: “No overflight”, but the zone looks cut by the area outline, and this project did not keep its full shape. The route only stays away from what the map shows: if the obstacle goes on beyond the outline, drag the vertices until they cover it.',
  },
  'cp.zones.cutUnknown': {
    pt: '{zones}: parece cortada pelo contorno da área, e o projecto não guardou a forma inteira. A distância só vale para o que se vê no mapa. Se o obstáculo continua para lá do contorno, puxe os vértices até o cobrir, ou apague a zona e desenhe-a de novo.',
    en: '{zones}: looks cut by the area outline, and the project did not keep the full shape. The distance only holds for what the map shows. If the obstacle goes on beyond the outline, drag the vertices until they cover it, or delete the zone and draw it again.',
  },
  'cp.zones.note.inset': {
    pt: 'Um vértice encostado ao contorno da área ou a outra zona recuou, para deixar meio metro entre os dois: não se podem tocar.',
    en: 'A vertex on the area outline or on another zone was moved back to leave half a metre between them: they cannot touch.',
  },
  'cp.zones.note.as-drawn': {
    pt: 'A área deixa de ser a forma centrada num ponto e fica como desenhada, com o seu contorno e as suas zonas de exclusão.',
    en: 'The area is no longer the shape centred on a point and is kept as drawn, with its outline and its exclusion zones.',
  },
  'cp.zones.note.few-polygon': {
    pt: 'A zona precisa de três vértices diferentes: marque mais.',
    en: 'The zone needs three different vertices: add more.',
  },
  'cp.zones.note.few-circle': {
    pt: 'Clique primeiro no centro do círculo.',
    en: 'Click the centre of the circle first.',
  },
  'cp.zones.note.few-strip': {
    pt: 'A faixa precisa de dois pontos diferentes: marque mais.',
    en: 'The strip needs two different points: add more.',
  },
  'cp.zones.note.loop': {
    pt: 'A faixa fecha-se sobre si própria: tire pontos com Backspace, ou desenhe-a em duas.',
    en: 'The strip closes on itself: remove points with Backspace, or draw it as two strips.',
  },
  'cp.zones.note.cross': {
    pt: 'A zona cruzava-se a si própria: ponha os vértices pela ordem do contorno.',
    en: 'The zone would cross itself: place the vertices in outline order.',
  },
  'cp.zones.note.small': {
    pt: 'A zona ficava com menos de 1 m²: afaste os vértices.',
    en: 'The zone would be smaller than 1 m²: move the vertices apart.',
  },
  'cp.zones.note.outside': {
    pt: 'A zona ficava fora da área: aí só pode ser «Não sobrevoar».',
    en: 'The zone would be outside the area: there it can only be “No overflight”.',
  },
  'cp.zones.note.partly': {
    pt: 'A zona tem de ficar toda dentro da área: ponha dentro os vértices que saem. Se é um obstáculo, marque-a primeiro «Não sobrevoar»: essa pode sair.',
    en: 'The zone must be entirely inside the area: place the vertices that stick out inside it. If it is an obstacle, mark it “No overflight” first: that one may go out.',
  },
  'cp.zones.note.covers': {
    pt: 'A zona cobria a área toda: use uma medida menor.',
    en: 'The zone would cover the whole area: use a smaller size.',
  },
  'cp.zones.note.overlap': {
    pt: 'A zona tocava na zona Z{n}: deixe espaço entre as duas, ou apague a Z{n} e desenhe uma só.',
    en: 'The zone would touch zone Z{n}: leave room between them, or delete Z{n} and draw a single one.',
  },
  'cp.zones.note.left-out': {
    pt: 'A zona Z{n} ficava fora da área: mova-a ou apague-a primeiro.',
    en: 'Zone Z{n} would be left outside the area: move it or delete it first.',
  },
  'cp.zones.note.small-area': {
    pt: 'A área ficava sem tamanho: precisa de pelo menos {minM2} m² e {minWidthM} m de largura. Afaste os vértices.',
    en: 'The area would be too small: it needs at least {minM2} m² and a width of {minWidthM} m. Move the vertices apart.',
  },
  'cp.zones.note.same-point': {
    pt: 'Ficava em cima do vértice do lado: deixe pelo menos {m} m entre eles.',
    en: 'It would fall on the vertex next to it: leave at least {m} m between them.',
  },
  'cp.zones.note.min-vertices': {
    pt: 'Não pode ter menos de três vértices.',
    en: 'It cannot have fewer than three vertices.',
  },
  'cp.zones.note.bad-area': {
    pt: 'O contorno da área cruza-se, ou não tem tamanho: corrija-o antes de acrescentar uma zona.',
    en: 'The area outline crosses itself, or is too small: fix it before adding a zone.',
  },
  // depois de importar zonas (mission/zoneImport.js)
  'cp.zones.note.imported-survey': {
    pt: 'Importadas {zones}: «Não levantar». A rota pode passar por cima; muda-se em «Zonas de exclusão».',
    en: 'Imported {zones}: “No survey”. The route may fly over; change it under “Exclusion zones”.',
  },
  'cp.zones.note.imported-nofly': {
    pt: 'Importadas {zones}: «Não sobrevoar». Muda-se em «Zonas de exclusão».',
    en: 'Imported {zones}: “No overflight”. Change it under “Exclusion zones”.',
  },
  'cp.zones.note.import-none': {
    pt: 'Nenhuma zona importada: a área fica como estava.',
    en: 'No zone imported: the area stays as it was.',
  },
  'cp.zones.note.import-clipped': {
    pt: 'Cortadas pelo contorno da área: {n}. A parte de fora não conta para a rota: se há aí um obstáculo, marque-as «Não sobrevoar», e voltam inteiras.',
    en: 'Clipped by the area outline: {n}. The outside part does not count for the route: if there is an obstacle there, mark them “No overflight” and their full shape comes back.',
  },
  'cp.zones.note.import-inset': {
    pt: 'Encostadas ao contorno ou a outra zona: {n}. Os vértices que lhes tocavam recuaram, para deixar meio metro entre as duas.',
    en: 'On the area outline or on another zone: {n}. The vertices touching them were moved back to leave half a metre in between.',
  },
  'cp.zones.note.import-filled': {
    pt: 'Com um buraco dentro: {n}. A zona ficou inteira, com o buraco incluído.',
    en: 'With a hole inside: {n}. The zone was kept whole, hole included.',
  },
  'cp.zones.note.import-outside': {
    pt: 'Fora da área, por isso de fora: {n}. Se são obstáculos, importe-as como «Não sobrevoar».',
    en: 'Outside the area, so left out: {n}. If they are obstacles, import them as “No overflight”.',
  },
  'cp.zones.note.import-beyond': {
    pt: 'Fora da área, ou a atravessar o contorno: {zones}. A rota, as viragens e a deslocação contornam-nas.',
    en: 'Outside the area, or across its outline: {zones}. The route, the turns and the transit go around them.',
  },
  'cp.zones.note.import-far': {
    pt: 'As mais longe da área, para lá das 100 de fora que se aceitam, ficaram de fora: {n}.',
    en: 'The farthest from the area, beyond the 100 outside ones accepted, were left out: {n}.',
  },
  'cp.zones.note.import-overlap': {
    pt: 'Recusadas por se sobreporem a outra zona: {n}. Junte-as no SIG, ou desenhe-as aqui com espaço entre elas.',
    en: 'Refused because they overlap another zone: {n}. Merge them in the GIS, or draw them here with room between them.',
  },
  'cp.zones.note.import-covers': {
    pt: 'Recusadas por cobrirem a área toda: {n}.',
    en: 'Refused because they cover the whole area: {n}.',
  },
  'cp.zones.note.import-bad': {
    pt: 'Recusadas por se cruzarem a si próprias ou terem menos de 1 m²: {n}.',
    en: 'Refused because they cross themselves or are smaller than 1 m²: {n}.',
  },
  'cp.zones.note.import-ignored': {
    pt: 'Ignorados: linhas, {lines}; pontos, {points}. Para uma linha eléctrica ou uma estrada, desenhe uma faixa, com a largura que ela pede.',
    en: 'Ignored: lines, {lines}; points, {points}. For a power line or a road, draw a strip with the width it needs.',
  },
  'cp.zones.hint': {
    pt: '«Não levantar»: as linhas partem-se, mas a aeronave passa por cima da zona. «Não sobrevoar»: a rota fica fora dela.',
    en: '"No survey": lines are split, but the aircraft flies over the zone. "No overflight": the route stays out of it.',
  },
  'cp.zones.zone': { pt: 'Zona Z{n}', en: 'Zone Z{n}' },
  'cp.zones.outside': { pt: 'fora da área, a {m} m', en: 'outside the area, {m} m away' },
  'cp.zones.across': { pt: 'atravessa o contorno', en: 'across the outline' },
  'cp.zones.outsideTitle': {
    pt: 'Fora da área não há linhas a partir: é sempre «Não sobrevoar»',
    en: 'Outside the area there are no lines to split: it is always “No overflight”',
  },
  'cp.zones.survey': { pt: 'Não levantar', en: 'No survey' },
  'cp.zones.nofly': { pt: 'Não sobrevoar', en: 'No overflight' },
  'cp.zones.margin': { pt: 'Distância à zona', en: 'Distance to the zone' },
  'cp.zones.noflyHelp': {
    pt: 'As linhas acabam a esta distância mais o prolongamento, e as ligações contornam a zona. Vale para todas as zonas «Não sobrevoar», também as de fora da área.',
    en: 'Lines end at this distance plus the overshoot, and the links go around the zone. It applies to every “No overflight” zone, also those outside the area.',
  },
  'cp.zones.noflyHint': {
    pt: 'O contorno, das ligações e da deslocação de e para a base, só entra na rota com o seguimento de terreno ligado. Um regresso a meio do voo é a direito. A distância mínima é 1 m: um valor abaixo passa a 1.',
    en: 'The detour, of the links and of the transit to and from the base, only goes into the route with terrain follow on. A return in mid-flight is straight. The minimum distance is 1 m: a lower value becomes 1.',
  },
  'cp.area.turn': { pt: 'Rodar', en: 'Rotate' },
  'cp.area.turnApply': { pt: 'Rodar a área', en: 'Rotate the area' },
  'cp.area.turnHelp': {
    pt: 'Roda a área à volta do seu centro, com as zonas e as células: positivo no sentido dos ponteiros do relógio. A direcção das linhas não muda. No mapa, a pega por cima da área faz o mesmo, e a do centro move-a; com o foco numa delas, use as setas.',
    en: 'Rotates the area about its centre, with its zones and cells: positive is clockwise. The line direction does not change. On the map, the handle above the area does the same, and the one at the centre moves it; with the focus on either, use the arrow keys.',
  },
  'cp.area.importUseAll': { pt: 'Usar todas as partes como células', en: 'Use all parts as cells' },
  'cp.area.importCrsHint': {
    pt: 'O ficheiro declara {crs}, que a aplicação não sabe converter; com outro sistema a posição pode ficar centenas de metros ao lado. Escolha o equivalente, se o conhece, ou volte a exportar em PT-TM06.',
    en: 'The file declares {crs}, which the app cannot convert; with another system the position can be hundreds of metres off. Pick the equivalent one, if you know it, or export again in PT-TM06.',
  },
  'cp.area.partsLeftOut': {
    pt: 'O ficheiro de que veio a área trazia {n} polígonos a mais: usou-se o maior. Para os voar, importe-o outra vez.',
    en: 'The file the area came from had {n} extra polygons: the largest one was used. To fly them, import it again.',
  },
  'cp.area.partsLeftOutOne': {
    pt: 'O ficheiro de que veio a área trazia 1 polígono a mais: usou-se o maior. Para voar o outro, importe-o outra vez.',
    en: 'The file the area came from had 1 extra polygon: the largest one was used. To fly the other, import it again.',
  },
  'cp.area.importDiscarded': {
    pt: 'Polígonos a mais no ficheiro: {n}. Usou-se o maior. Para os voar todos, use-os como células (botão abaixo) ou importe-os como projectos separados.',
    en: 'Extra polygons in the file: {n}. The largest one was used. To fly them all, use them as cells (button below) or import them as separate projects.',
  },
  'cp.area.importTitle': {
    pt: 'Importar área de ficheiro KML, GeoJSON ou Shapefile comprimido (.zip)',
    en: 'Import an area from a KML, GeoJSON or zipped Shapefile',
  },
  'cp.area.crsPrompt': {
    pt: 'coordenadas projectadas detectadas. Escolha o sistema de coordenadas de origem:',
    en: 'projected coordinates detected. Choose the source coordinate reference system:',
  },
  'cp.area.convert': { pt: 'Converter', en: 'Convert' },
  'cp.area.cancel': { pt: 'Cancelar', en: 'Cancel' },
  // o nome da acção, o mesmo no cartão 5 e na barra sobre o mapa («Base»)
  'cp.area.markBase': { pt: 'Marcar base', en: 'Set base' },
  'cp.area.baseTitle': {
    pt: 'Marcar o ponto de descolagem / posição do piloto',
    en: 'Set the take-off point / pilot position',
  },
  'cp.area.removeBase': { pt: 'Remover base', en: 'Remove base' },
  // os rótulos curtos na secção 5, ao lado de «Propor bases» (o nome e a
  // dica dos botões são os de cima)
  'cp.area.markBaseShort': { pt: 'Marcar', en: 'Set' },
  'cp.area.removeBaseShort': { pt: 'Remover', en: 'Remove' },
  'cp.area.baseHint': {
    pt: 'Clique no mapa para acrescentar uma base (A, B, C...; arrastável). Cada base é uma zona: as alturas dos seus blocos referem-se à cota mais baixa dela.',
    en: 'Click on the map to add a base (A, B, C...; draggable). Each base is a zone: the heights of its blocks refer to its lowest elevation.',
  },
  'cp.area.drawHintA': {
    pt: 'Clique no mapa para adicionar vértices ({n}).',
    en: 'Click on the map to add vertices ({n}).',
  },
  'cp.area.drawHintB': {
    pt: 'removem o último vértice ·',
    en: 'remove the last vertex ·',
  },
  'cp.area.drawHintFirst': { pt: 'clique no primeiro vértice', en: 'click the first vertex' },
  'cp.area.drawHintDblClick': { pt: 'duplo clique', en: 'double-click' },
  'cp.area.drawHintC': {
    pt: '(esquerdo ou direito) ou «Concluir» para fechar · Esc cancela.',
    en: '(left or right) or “Finish” to close · Esc cancels.',
  },
  'cp.area.undoVertex': { pt: 'Anular último', en: 'Undo last' },
  'cp.area.finish': { pt: 'Concluir', en: 'Finish' },
  'cp.area.anchorHint': {
    pt: 'Clique no mapa para definir o centro. A forma ajusta-se aos valores abaixo.',
    en: 'Click on the map to set the centre point. The shape adjusts to the values below.',
  },
  'cp.area.quickSizes': { pt: 'Tamanhos rápidos', en: 'Quick sizes' },
  'cp.area.sizeTitle': { pt: '{s}×{s} m', en: '{s}×{s} m' },
  'cp.area.sizeTitleBattery': {
    pt: '{s}×{s} m (≈{min} min com os parâmetros actuais)',
    en: '{s}×{s} m (≈{min} min with the current parameters)',
  },
  'cp.area.side': { pt: 'Lado', en: 'Side' },
  'cp.area.length': { pt: 'Comprimento', en: 'Length' },
  'cp.area.width': { pt: 'Largura', en: 'Width' },
  'cp.area.orientation': { pt: 'Orientação', en: 'Orientation' },
  'cp.area.blockGrid': {
    pt: 'Grelha de blocos (réplicas da forma)',
    en: 'Block grid (replicas of the shape)',
  },
  'cp.area.cols': { pt: 'Colunas (∥ orientação)', en: 'Columns (∥ orientation)' },
  'cp.area.rows': { pt: 'Filas (⊥ orientação)', en: 'Rows (⊥ orientation)' },
  'cp.area.gridHint': {
    pt: 'Com mais de 1 célula, cada célula torna-se um bloco de voo numerado (ex.: 3×2 quadrados de 250 m = 6 blocos; para os dimensionar pela bateria use a divisão «Bateria», cartão 4). Use a margem da área para criar sobreposição entre células.',
    en: 'With more than 1 cell, each cell becomes a numbered flight block (e.g. 3×2 squares of 250 m = 6 blocks; to size them by battery use the “Battery” split, card 4). Use the area buffer to create overlap between cells.',
  },
  'cp.area.editHintA': {
    pt: 'Edição: arraste os vértices · arraste os pontos intermédios para',
    en: 'Editing: drag the vertices · drag the midpoints to',
  },
  'cp.area.editHintInsert': { pt: 'inserir vértices', en: 'insert vertices' },
  'cp.area.editHintB': {
    pt: '· clique direito num vértice para o',
    en: '· right-click a vertex to',
  },
  'cp.area.editHintRemove': { pt: 'remover', en: 'remove it' },
  'cp.area.editHintSelect': {
    pt: 'Um clique num vértice selecciona-o (a âmbar): as setas movem-no 1 m (10 m com Shift), Delete remove-o e Esc larga-o. A caixa no mapa tem as coordenadas dele e o lado que lá chega, para as escrever.',
    en: 'Click a vertex to select it (amber): the arrow keys move it 1 m (10 m with Shift), Delete removes it and Esc releases it. The box on the map has its coordinates and the side leading to it, to type them.',
  },
  'cp.area.clear': { pt: 'Limpar área', en: 'Clear area' },
  'cp.area.planError.invalid-ring': {
    pt: 'Contorno inválido: a área cruza-se a si própria ou a um dos seus buracos (os cruzamentos estão marcados no mapa), ou tem menos de três vértices. Arraste os vértices para a corrigir, ou desenhe-a de novo.',
    en: 'Invalid outline: the area crosses itself or one of its holes (the crossings are marked on the map), or has fewer than three vertices. Drag the vertices to fix it, or draw it again.',
  },
  'cp.area.planError.small-area': {
    pt: 'A área não tem tamanho para se levantar: precisa de pelo menos {minM2} m² e {minWidthM} m de largura. Os vértices estão quase em linha: afaste-os, ou desenhe-a de novo.',
    en: 'The area is too small to survey: it needs at least {minM2} m² and a width of {minWidthM} m. Its vertices are almost in line: move them apart, or draw it again.',
  },
  'cp.area.planError.cell-uncovered': {
    pt: 'As células {cells} da grelha ficaram sem linhas — a missão NÃO cobre toda a área desenhada. Ajuste o espaçamento, a orientação ou o tamanho das células.',
    en: 'Grid cells {cells} received no flight lines — the mission does NOT cover the whole drawn area. Adjust the spacing, the orientation or the cell size.',
  },
  'cp.area.planError.cells-all-off': {
    pt: 'Todas as células da divisão estão desligadas: não há nenhum voo.',
    en: 'Every cell of the split is disabled: there is no flight.',
  },
  'cp.area.planError.cells-too-many': {
    pt: 'A divisão dá demasiadas células e não sai nenhum voo: veja o cartão 4.',
    en: 'The split gives too many cells and no flight comes out: see card 4.',
  },
  'cp.area.planError.cells-failed': {
    pt: 'A área não se conseguiu dividir em células e não sai nenhum voo: veja o cartão 4.',
    en: 'The area could not be split into cells and no flight comes out: see card 4.',
  },
  'cp.area.planError.dense-plan': {
    pt: 'O plano não foi calculado: daria demasiados voos. Veja o aviso por baixo do cabeçalho.',
    en: 'The plan was not calculated: it would give too many flights. See the notice below the header.',
  },
  'cp.area.planError.crosshatch-failed': {
    pt: 'A segunda grelha (perpendicular) não pôde ser gerada — sem dupla grelha a missão não sai. Ajuste o espaçamento ou a área.',
    en: 'The second (perpendicular) grid could not be generated — no mission without the crosshatch. Adjust the spacing or the area.',
  },
  'cp.area.planError.nadir-failed': {
    pt: 'A passagem nadir extra não pôde ser gerada — a missão não sai sem ela. Ajuste o espaçamento ou desligue a passagem nadir.',
    en: 'The extra nadir pass could not be generated — no mission without it. Adjust the spacing or switch the nadir pass off.',
  },
  'cp.area.tooManyLines': {
    pt: 'O espaçamento calculado gera linhas em excesso (>2500). Aumente a altura de voo, reduza a sobreposição lateral ou diminua a área.',
    en: 'The computed spacing produces too many flight lines (>2500). Increase the flight height, reduce the side overlap or shrink the area.',
  },

  /* ---- Divisão em blocos de voo ---- */
  'cp.split.gridActive': {
    pt: 'Grelha de blocos activa: cada célula é um bloco de voo. A divisão em voos (Faixas, Bateria ou Quadrícula) aplica-se apenas a áreas sem grelha de blocos.',
    en: 'Block grid active: each cell is a flight block. Splitting into flights (Strips, Battery or Tiles) applies only to areas without a block grid.',
  },
  'cp.split.modeNone': { pt: 'Voo único', en: 'Single flight' },
  'cp.split.modeOther': { pt: 'Outra', en: 'Other' },
  'cp.split.modeOtherIn': { pt: 'Outra: {name}', en: 'Other: {name}' },
  'cp.split.otherModes': { pt: 'Outras divisões', en: 'Other splits' },
  'cp.split.pickBlocks': { pt: 'Blocos personalizados', en: 'Custom blocks' },
  'cp.split.pickBlocksHint': {
    pt: 'Com a forma e o comprimento que definir.',
    en: 'With the shape and length you set.',
  },
  'cp.split.pickLines': { pt: 'Linhas inteiras', en: 'Whole lines' },
  'cp.split.pickLinesHint': {
    pt: 'Cada voo faz linhas completas.',
    en: 'Each flight takes complete lines.',
  },
  'cp.split.pickAreaHint': {
    pt: 'Com uma área máxima por voo.',
    en: 'With a maximum area per flight.',
  },
  'cp.split.pickTilesHint': {
    pt: 'Células quadradas, sem ligação entre voos.',
    en: 'Square cells, with no link between flights.',
  },
  'cp.split.oneFlight': { pt: '{a} min', en: '{a} min' },
  'cp.split.eachFlight': { pt: '{a} min por voo', en: '{a} min per flight' },
  'cp.split.eachFlightRange': {
    pt: '{a} a {z} min por voo',
    en: '{a} to {z} min per flight',
  },
  'cp.split.listNote': { pt: 'Por ordem de voo', en: 'In flight order' },
  'cp.split.linked': { pt: ', ligados entre si', en: ', linked to each other' },
  'cp.split.cellsOff': {
    pt: '{n} células desligadas não são voadas.',
    en: '{n} disabled cells are not flown.',
  },
  'cp.split.cellsOffOne': {
    pt: '1 célula desligada não é voada.',
    en: '1 disabled cell is not flown.',
  },
  'cp.split.modeArea': { pt: 'Faixas', en: 'Strips' },
  'cp.split.modeBattery': { pt: 'Bateria', en: 'Battery' },
  'cp.split.modeLines': { pt: 'Linhas inteiras', en: 'Whole lines' },
  'cp.split.modeBlocks': { pt: 'Blocos personalizados', en: 'Custom blocks' },
  'cp.split.blockShape': { pt: 'Forma dos blocos', en: 'Block shape' },
  'cp.split.blockRect': { pt: 'Rectangulares', en: 'Rectangular' },
  'cp.split.blockSquare': { pt: 'Quadrados', en: 'Square' },
  'cp.split.blockLengthAuto': {
    pt: 'Comprimento pela bateria',
    en: 'Length from the battery',
  },
  'cp.split.blockLength': { pt: 'Comprimento ao longo das linhas', en: 'Length along the lines' },
  'cp.split.blocksHint': {
    pt: 'Faixas de {len} m ao longo das linhas ({strips} faixas). Dentro de cada faixa, cada voo leva as linhas que cabem no tempo útil ({min} min, menos o tempo fixo) e na distância VLOS.',
    en: 'Strips of {len} m along the lines ({strips} strips). Within each strip, each flight takes the lines that fit the usable time ({min} min, minus the fixed time) and the VLOS range.',
  },
  'cp.split.blocksHelp': {
    pt: 'As linhas partem-se nos limites das faixas, que ficam sobre linhas de controlo voadas dos dois lados. Cada voo leva também os seus troços de controlo.',
    en: 'Lines are cut at the strip boundaries, which lie on control lines flown from both sides. Each flight also takes its control stretches.',
  },
  'cp.split.linesHint': {
    pt: 'Corta a rota no fim de uma linha quando o voo enche o tempo útil da bateria ({min} min, menos o tempo fixo por voo).',
    en: 'Cuts the route at the end of a line when the flight fills the usable battery time ({min} min, minus the fixed time per flight).',
  },
  'cp.split.linesEvenHint': {
    pt: 'Corta a rota no fim de uma linha, com o menor número de voos que cabem no tempo útil da bateria ({min} min), deslocação incluída, e as linhas repartidas entre eles.',
    en: 'Cuts the route at the end of a line, with the fewest flights that fit the usable battery time ({min} min), transit included, and the lines shared out between them.',
  },
  'cp.split.linesEvenHelp': {
    pt: 'As linhas ficam inteiras e seguem a ordem do plano. Com bases marcadas conta a deslocação da base de cada voo; sem elas, a de uma base junto do voo. Com o seguimento de terreno conta também as subidas.',
    en: 'Lines stay whole and follow the plan order. With bases marked it counts the transit from each flight’s base; without them, from a base beside the flight. With terrain following it also counts the climbs.',
  },
  'cp.split.linesHelp': {
    pt: 'As linhas ficam inteiras e seguem a ordem do plano.',
    en: 'Lines stay whole and follow the plan order.',
  },
  'cp.acq.rate': { pt: 'Taxa de impulsos', en: 'Pulse rate' },
  'cp.acq.rateOption': { pt: '{khz} kHz', en: '{khz} kHz' },
  'cp.acq.returns': { pt: 'Retornos', en: 'Returns' },
  'cp.acq.scan': { pt: 'Varrimento', en: 'Scan pattern' },
  'cp.acq.scan.linear': { pt: 'Linear', en: 'Linear' },
  'cp.acq.scan.star': { pt: 'Estrela', en: 'Star-shaped' },
  'cp.acq.scan.nonRepetitive': { pt: 'Não repetitivo', en: 'Non-repetitive' },
  'cp.acq.scanHelp': {
    pt: 'A forma como o laser varre o chão. Muda a distribuição dos pontos e a densidade mínima; a densidade média e as linhas ficam iguais. As indicações são as do manual da Zenmuse L3.',
    en: 'How the laser sweeps the ground. It changes how the points are spread and the minimum density; the mean density and the lines stay the same. The advice comes from the Zenmuse L3 manual.',
  },
  'cp.acq.scanUse.linear': {
    pt: 'Topografia e modelos do terreno: pontos mais uniformes e precisos.',
    en: 'Topography and terrain models: more even and accurate points.',
  },
  'cp.acq.scanUse.star': {
    pt: 'Floresta e zonas urbanas densas.',
    en: 'Forests and dense urban areas.',
  },
  'cp.acq.scanUse.nonRepetitive': {
    pt: 'Inventário florestal e linhas eléctricas: troncos e torres mais completos.',
    en: 'Forestry and power line surveys: more complete trunks and towers.',
  },
  'cp.acq.photo': { pt: 'Fotografia', en: 'Photo' },
  'cp.acq.photo.25mp': { pt: '25 MP', en: '25 MP' },
  'cp.acq.photo.100mp': { pt: '100 MP', en: '100 MP' },
  'cp.acq.photos': { pt: 'Fotografias da L3', en: 'L3 photos' },
  'cp.acq.photoOverlap': {
    pt: 'Sobreposição pretendida',
    en: 'Wanted overlap',
  },
  'cp.acq.photoOverlapHelp': {
    pt: 'Sobreposição frontal das fotografias, entre cada uma e a seguinte. 70 % serve para colorir a nuvem e fazer o ortomosaico no mesmo voo. Prefira 80 % para um modelo 3D a partir das fotografias, ou com relevo acentuado. Anda ligada à velocidade, em «Parâmetros de voo»: escolher uma calcula a outra. Quanto maior a sobreposição, mais devagar se voa e mais densa fica a nuvem. As linhas não mudam.',
    en: 'Forward overlap of the photos, between each one and the next. 70 % is enough to colour the point cloud and make the orthomosaic in the same flight. Prefer 80 % for a 3D model from the photos, or over steep terrain. It is linked to the speed, in “Flight parameters”: choosing one calculates the other. The higher the overlap, the slower the flight and the denser the point cloud. The lines do not change.',
  },
  'cp.acq.photoResult': {
    pt: 'A {v} m/s, uma fotografia a cada {s} s ({m} m).',
    en: 'At {v} m/s, one photo every {s} s ({m} m).',
  },
  'cp.acq.photoReached': {
    pt: 'A {v} m/s, as fotografias ficam com {pct} % de sobreposição. Para {asked} %, voe no máximo a {max} m/s.',
    en: 'At {v} m/s the photos get {pct} % overlap. For {asked} %, fly at {max} m/s at most.',
  },
  'cp.acq.photoReachedOnly': {
    pt: 'A {v} m/s, as fotografias ficam com {pct} % de sobreposição.',
    en: 'At {v} m/s the photos get {pct} % overlap.',
  },
  'cp.acq.photoSlow': {
    pt: 'Reduzir a velocidade para {v} m/s',
    en: 'Reduce the speed to {v} m/s',
  },
  'cp.acq.photoSpeeds': {
    pt: 'Velocidade máxima por sobreposição, a {h} m',
    en: 'Maximum speed by overlap, at {h} m',
  },
  'cp.acq.photoSpeed': { pt: '{v} m/s', en: '{v} m/s' },
  'cp.acq.photoSpeedNone': {
    pt: 'abaixo do mínimo da aeronave, {v} m/s',
    en: 'below the aircraft minimum, {v} m/s',
  },
  'cp.acq.photoSpeedsHelp': {
    pt: 'Entre duas fotografias passam pelo menos 2 s, como nas rotas do Pilot 2. Por isso, cada sobreposição tem uma velocidade máxima, que aumenta com a altura. Escolher um valor muda também a velocidade do voo. Um traço indica que seria preciso voar mais devagar do que a aeronave permite.',
    en: 'At least 2 s pass between two photos, as in Pilot 2 routes. Each overlap therefore has a maximum speed, which rises with the height. Choosing a value also changes the flight speed. A dash means the aircraft cannot fly that slowly.',
  },
  'cp.acq.photoTooSlow': {
    pt: 'Para {asked} % seria preciso voar a menos de {v} m/s, o mínimo da aeronave. Aumente a altura ou reduza a sobreposição.',
    en: '{asked} % would require flying below {v} m/s, the aircraft minimum. Increase the height or reduce the overlap.',
  },
  'cp.acq.imu': { pt: 'Calibração do IMU na rota', en: 'IMU calibration on the route' },
  'cp.acq.title': {
    pt: 'Aquisição do LiDAR',
    en: 'LiDAR acquisition',
  },
  'cp.acq.hint': {
    pt: 'Altura máxima recomendada a esta taxa: {agl} m.',
    en: 'Recommended maximum height at this rate: {agl} m.',
  },
  'cp.acq.help': {
    pt: 'A taxa de impulsos entra na densidade de pontos e fixa a altura máxima recomendada. Os outros campos ficam no projecto e na folha de campo, e escrevem-se no KMZ.',
    en: 'The pulse rate enters the point density and sets the recommended maximum height. The other fields are kept in the project and the field sheet, and are written to the KMZ.',
  },
  'cp.mag.specs': { pt: '{desc}.', en: '{desc}.' },
  'cp.mag.standInFlown': {
    pt: 'O KMZ declara a câmara {standIn} no lugar do magnetómetro (como já voou) e não escreve acções de câmara.',
    en: 'The KMZ declares the camera {standIn} in place of the magnetometer (as already flown) and writes no camera actions.',
  },
  'cp.mag.standInUnflown': {
    pt: 'O KMZ declara a câmara {standIn} no lugar do magnetómetro e não escreve acções de câmara.',
    en: 'The KMZ declares the camera {standIn} in place of the magnetometer and writes no camera actions.',
  },
  'cp.mag.cut': { pt: 'Corte nos extremos', en: 'Cut at line ends' },
  'cp.mag.overshoot': {
    pt: 'As linhas são prolongadas {m} m em cada extremo.',
    en: 'The lines are extended by {m} m at each end.',
  },
  'cp.mag.cutHint': {
    pt: 'Os segundos que o processamento corta em cada extremo da linha. A aplicação prolonga as linhas esse tempo, à velocidade de voo, para a área ficar toda coberta.',
    en: 'The seconds that processing cuts at each end of the line. The lines are extended by that time, at the flight speed, so the whole area stays covered.',
  },
  'cp.mag.needsTf': {
    pt: 'Ligue «Seguir o terreno»: o levantamento magnético exige altura constante acima do solo.',
    en: 'Turn on “Follow the terrain”: the magnetic survey requires a constant height above ground.',
  },
  'cp.split.blocksIdle': {
    pt: 'Com a área desenhada, divide-a em faixas ao longo das linhas e, em cada faixa, em voos com as linhas que cabem no tempo útil ({min} min, menos o tempo fixo) e na distância VLOS.',
    en: 'Once the area is drawn, it is split into strips along the lines and, in each strip, into flights with the lines that fit the usable time ({min} min, minus the fixed time) and the VLOS range.',
  },
  'cp.split.fixed': { pt: 'Voos feitos fixos', en: 'Flown flights kept' },
  'cp.split.fixedNote': {
    pt: '{n} voos feitos fixos; o resto foi dividido de novo.',
    en: '{n} flown flights kept as flown; the rest was divided again.',
  },
  'cp.split.fixedNoteOne': {
    pt: '1 voo feito fixo; o resto foi dividido de novo.',
    en: '1 flown flight kept as flown; the rest was divided again.',
  },
  'cp.split.fixedUndone': {
    pt: 'Sem a marca de feito: {list}. Mantém o bloco até à próxima mudança que refaça a divisão.',
    en: 'No longer marked as done: {list}. The block stays until the next change that divides again.',
  },
  'cp.split.redivideRest': { pt: 'Dividir o resto de novo', en: 'Divide the rest again' },
  'cp.split.redivide': { pt: 'Dividir tudo de novo', en: 'Divide everything again' },
  'cp.split.blocksOne': {
    pt: 'A área cabe numa só faixa (blocos de {len} m ao longo das linhas): as linhas ficam inteiras e cada voo leva as que cabem no tempo útil ({min} min, menos o tempo fixo) e na distância VLOS.',
    en: 'The area fits in a single strip (blocks of {len} m along the lines): lines stay whole and each flight takes those that fit the usable time ({min} min, minus the fixed time) and the VLOS range.',
  },
  'cp.mag.designTitle': {
    pt: 'Desenho do levantamento',
    en: 'Survey design',
  },
  // a frase de avaliação do cartão 3 (magVerdict)
  'cp.mag.fitMap': {
    pt: 'Espaçamento adequado para mapa.',
    en: 'Spacing suitable for mapping.',
  },
  'cp.mag.fitDerivatives': {
    pt: 'Espaçamento adequado para mapa e derivadas.',
    en: 'Spacing suitable for mapping and derivatives.',
  },
  'cp.mag.fitModelling': {
    pt: 'Espaçamento adequado para mapa, derivadas e modelação.',
    en: 'Spacing suitable for mapping, derivatives and modelling.',
  },
  'cp.mag.fitOver': {
    pt: 'Espaçamento excessivo: a {h} m de altura, o máximo recomendado é {max} m.',
    en: 'Spacing too wide: at a height of {h} m, the recommended maximum is {max} m.',
  },
  'cp.mag.fitOverDerivatives': {
    pt: 'Espaçamento excessivo para derivadas: a {h} m de altura, o máximo recomendado é {max} m.',
    en: 'Spacing too wide for derivatives: at a height of {h} m, the recommended maximum is {max} m.',
  },
  'cp.mag.fitOverModelling': {
    pt: 'Espaçamento excessivo para modelação: a {h} m de altura, o máximo recomendado é {max} m.',
    en: 'Spacing too wide for modelling: at a height of {h} m, the recommended maximum is {max} m.',
  },
  'cp.mag.fitSourceLost': {
    pt: 'A altura de voo é superior à dimensão da fonte mais pequena ({src} m), que pode não ser detectada.',
    en: 'The flight height is greater than the size of the smallest source ({src} m), which may go undetected.',
  },
  'cp.mag.fitAbout': { pt: 'avaliação do espaçamento', en: 'spacing assessment' },
  'cp.mag.fitHelp': {
    pt: 'Razão entre o espaçamento e a altura: {r}. O máximo é 2 para mapa, 1 para derivadas e 0.5 para modelação (Reid, 1980).',
    en: 'Ratio of spacing to height: {r}. The maximum is 2 for mapping, 1 for derivatives and 0.5 for modelling (Reid, 1980).',
  },
  // o espaçamento à vista no cartão 3 e os dois grupos dele que fecham
  'cp.mag.spacing': { pt: 'Espaçamento', en: 'Spacing' },
  'cp.mag.calcTitle': { pt: 'Calcular altura e espaçamento', en: 'Calculate height and spacing' },
  'cp.mag.orientTitle': {
    pt: 'Alinhar com estruturas ou um lado',
    en: 'Align with structures or a side',
  },
  // o grupo da gaveta com a tolerância vertical e o corte nos extremos
  'cp.mag.endsTitle': {
    pt: 'Tolerância e extremos das linhas',
    en: 'Tolerance and line ends',
  },
  'cp.mag.toleranceUsed': {
    pt: 'Em uso: {tol} m, o máximo recomendado para esta altura e este espaçamento.',
    en: 'In use: {tol} m, the recommended maximum for this height and spacing.',
  },
  // resumos dos grupos fechados: só o que se mudou (panel/magSummary.js)
  'cp.mag.sumSource': { pt: 'fonte {m} m', en: '{m} m source' },
  'cp.mag.sumStrike': { pt: 'estruturas a {deg}°', en: 'structures at {deg}°' },
  'cp.mag.sumControl': { pt: 'controlo a cada {n} esp.', en: 'control every {n} spacings' },
  'cp.mag.sumNoControl': { pt: 'sem linhas de controlo', en: 'no control lines' },
  'cp.mag.sumCorners': { pt: 'controlo nos cantos', en: 'corner control' },
  'cp.mag.sumOverlap': { pt: 'sobreposição {n} linhas', en: '{n}-line overlap' },
  'cp.mag.sumReciprocal': { pt: 'linhas nos dois sentidos', en: 'lines in both directions' },
  'cp.mag.sumMargin': { pt: 'margem {m} m', en: '{m} m margin' },
  'cp.mag.sumCut': { pt: 'corte {s} s', en: '{s} s cut' },
  'cp.mag.sumTolerance': { pt: 'tolerância {m} m', en: '{m} m tolerance' },
  'cp.mag.sumCal': { pt: 'calibração {l} m, a {h} m', en: '{l} m calibration, at {h} m' },
  'cp.mag.sumLineChange': { pt: 'mudança de linha {s} s', en: '{s} s line change' },
  'cp.mag.sumOverhead': {
    pt: 'descolagem e aterragem {min} min',
    en: '{min} min take-off and landing',
  },
  'cp.mag.sumGround': { pt: 'no chão {min} min', en: '{min} min on the ground' },
  'cp.mag.objective': {
    pt: 'Objectivo',
    en: 'Objective',
  },
  'cp.mag.objMap': {
    pt: 'Mapa',
    en: 'Map',
  },
  'cp.mag.objDerivatives': {
    pt: 'Derivadas e tilt',
    en: 'Derivatives and tilt',
  },
  'cp.mag.objModelling': {
    pt: 'Modelação',
    en: 'Modelling',
  },
  'cp.mag.minSource': {
    pt: 'Fonte mais pequena',
    en: 'Smallest source',
  },
  'lidar.wanted': { pt: 'Densidade pretendida', en: 'Wanted density' },
  'lidar.noArea': { pt: 'Desenhe a área para calcular.', en: 'Draw the area to calculate.' },
  'lidar.wantedHelp': {
    pt: 'A média da área com as grelhas todas, contando um só retorno por impulso: é o valor conservador, e com vários retornos o voo dá mais. A proposta é a de menos voos entre as que cobrem o relevo com pelo menos 20 % de sobreposição lateral, dentro da velocidade da aeronave, do intervalo das fotos da L3 e da altura máxima do sensor. A altura não muda, e nada entra na missão sem o botão. A densidade mínima é uma estimativa para o sítio com menos pontos entre as linhas (numa área estreita, em toda a largura); com 50 % exactos a real pode ficar cerca de 30 % abaixo, conforme o desenho do varrimento, que a DJI não publica, e com 55 % ou mais a estimativa é mais fiável. Não se indica com o Mapper+, cujo fabricante só publica a média, nem abaixo de 20 % de sobreposição lateral.',
    en: 'The area mean over all grids, counting a single return per pulse: that is the conservative figure, and with multiple returns the flight gives more. The proposal is the one with the fewest flights among those that cover the terrain with at least 20 % side overlap, within the aircraft speed, the L3 photo interval and the maximum height of the sensor. The height does not change, and nothing enters the mission without the button. The minimum density is an estimate for the spot with the fewest points between lines (across the full width in a narrow area); at exactly 50 % the real one may be about 30 % lower, depending on the scan pattern, which DJI does not publish, and at 55 % or more the estimate is more reliable. It is not given for the Mapper+, whose manufacturer publishes only the average, nor below 20 % side overlap.',
  },
  'lidar.proposal': {
    pt: 'Proposta: {v} m/s e linhas a {s} m ({pct} % de sobreposição lateral) dão {d} pts/m²{min} ({cost}).',
    en: 'Proposal: {v} m/s and lines {s} m apart ({pct} % side overlap) give {d} pts/m²{min} ({cost}).',
  },
  'lidar.same': {
    pt: 'A missão já está na melhor combinação: {v} m/s e linhas a {s} m ({pct} % de sobreposição lateral) dão {d} pts/m²{min} ({cost}).',
    en: 'The mission is already at the best combination: {v} m/s and lines {s} m apart ({pct} % side overlap) give {d} pts/m²{min} ({cost}).',
  },
  'lidar.minimum': { pt: ' em média e {min} no mínimo', en: ' on average and {min} at least' },
  'lidar.limit.photos': {
    pt: 'São mais do que os {w} pedidos: {v} m/s já é a velocidade máxima a que as fotos da L3, no intervalo mínimo entre elas, dão a sobreposição frontal pedida. Para voar com menos pontos, reduza a sobreposição pretendida das fotografias ou a taxa de impulsos, ou aumente a altura.',
    en: 'That is more than the {w} asked for: {v} m/s is already the highest speed at which the L3 photos, at the minimum interval between them, give the wanted forward overlap. To fly with fewer points, reduce the wanted photo overlap or the pulse rate, or increase the height.',
  },
  'lidar.limit.aircraft': {
    pt: 'São mais do que os {w} pedidos: {v} m/s já é a velocidade mais alta que a aplicação propõe. Para voar com menos pontos, suba.',
    en: 'That is more than the {w} asked for: {v} m/s is already the highest speed the app proposes. To fly with fewer points, fly higher.',
  },
  'lidar.faster': {
    pt: 'Com a taxa de {khz} kHz (altura até {cap} m) bastam {v} m/s e linhas a {s} m.',
    en: 'At a pulse rate of {khz} kHz (height up to {cap} m), {v} m/s and lines {s} m apart are enough.',
  },
  'lidar.costFlights': { pt: '{n} voos, agora {now}', en: '{n} flights, now {now}' },
  'lidar.costTime': { pt: '{n} min de voo, agora {now}', en: '{n} min of flight, now {now}' },
  'lidar.apply': { pt: 'Aplicar', en: 'Apply' },
  'lidar.working': { pt: 'A experimentar combinações…', en: 'Trying combinations…' },
  'lidar.again': {
    pt: 'Propor de novo para {d} pts/m²',
    en: 'Propose again for {d} pts/m²',
  },
  'lidar.error.above-cap': {
    pt: 'Sem proposta: a altura passa o máximo do sensor ({cap} m) com esta taxa de impulsos.',
    en: 'No proposal: the height is above the maximum of the sensor ({cap} m) at this pulse rate.',
  },
  'lidar.error.uncovered': {
    pt: 'Sem proposta: a esta altura nenhum espaçamento razoável cobre o relevo. Ligue «Seguir o terreno» ou suba.',
    en: 'No proposal: at this height no reasonable spacing covers the terrain. Turn on “Follow the terrain” or fly higher.',
  },
  'lidar.error.unreachable': {
    pt: 'Não se chega a essa densidade com esta taxa de impulsos: o máximo é {max} pts/m², à velocidade mínima.',
    en: 'That density is out of reach at this pulse rate: the maximum is {max} pts/m², at minimum speed.',
  },
  'cp.mag.proposal': {
    pt: 'Proposta: {h} m de altura e linhas a {s} m (Reid, 1980).',
    en: 'Proposal: {h} m height and lines {s} m apart (Reid, 1980).',
  },
  'cp.mag.proposalAbout': {
    pt: 'objectivo e proposta',
    en: 'objective and proposal',
  },
  'cp.mag.proposalHelp': {
    pt: 'O espaçamento é o de Reid (1980); a altura igual à fonte é regra prática. O objectivo «Mapa» serve uma carta regional: com as linhas mais afastadas do que a fonte, uma fonte isolada pode ficar entre duas. Para a detectar, use «Derivadas e tilt» ou «Modelação».',
    en: 'The spacing is from Reid (1980); height equal to the source is a rule of thumb. The “Map” objective suits a regional map: with lines further apart than the source, an isolated source can fall between two. To detect it, use “Derivatives and tilt” or “Modelling”.',
  },
  'cp.mag.proposalRaised': {
    pt: 'Proposta: {h} m de altura (o mínimo de voo, acima da fonte pedida) e linhas a {s} m (Reid, 1980).',
    en: 'Proposal: {h} m height (the flying minimum, above the requested source) and lines {s} m apart (Reid, 1980).',
  },
  'cp.mag.applyDesign': {
    pt: 'Aplicar altura e espaçamento',
    en: 'Apply height and spacing',
  },
  'cp.mag.strike': {
    pt: 'Direcção das estruturas conhecida',
    en: 'Strike of the structures known',
  },
  'cp.mag.strikeHint': {
    pt: 'As linhas devem ser perpendiculares às estruturas geológicas.',
    en: 'The lines should be perpendicular to the geological structures.',
  },
  'cp.mag.strikeDeg': {
    pt: 'Direcção das estruturas',
    en: 'Strike',
  },
  'cp.mag.perpendicular': {
    pt: 'Linhas perpendiculares',
    en: 'Perpendicular lines',
  },
  'cp.mag.controlEvery': {
    pt: 'Linhas de controlo a cada',
    en: 'Control lines every',
  },
  'cp.mag.controlMetres': { pt: 'uma a cada {m} m', en: 'one every {m} m' },
  'cp.mag.spacings': {
    pt: 'esp.',
    en: 'sp.',
  },
  'cp.mag.overlapLines': {
    pt: 'Sobreposição entre voos',
    en: 'Overlap between flights',
  },
  'cp.mag.overlapUnused.cells': {
    pt: 'Não se aplica a esta divisão: cada voo só leva as linhas do seu quadrado, e nada o liga aos outros. Com a divisão «Bateria» e linhas de controlo, os voos ficam ligados.',
    en: 'Does not apply to this split: each flight only takes the lines of its own square, and nothing links it to the others. With “Battery” and control lines, the flights are linked.',
  },
  'cp.mag.overlapUnused.kept': {
    pt: 'Não se aplica aos quadrados da divisão anterior: cada voo só leva as linhas do seu, e nada o liga aos outros. «Dividir de novo» liga os voos.',
    en: 'Does not apply to the squares of the earlier split: each flight only takes the lines of its own, and nothing links it to the others. “Split again” links the flights.',
  },
  'cp.mag.overlapUnused.area': {
    pt: 'Não se aplica a «Faixas»: os voos ligam-se só pelas linhas de controlo. Com a divisão «Bateria», cada voo repete também as últimas linhas do anterior.',
    en: 'Does not apply to “Strips”: the flights are linked only by the control lines. With “Battery”, each flight also repeats the last lines of the previous one.',
  },
  'cp.mag.overlapUnused.grid': {
    pt: 'Não se aplica a uma grelha importada: cada célula é um voo só com as suas linhas, e a divisão por «Bateria» não se aplica. Para os ligar, importe só o contorno da área.',
    en: 'Does not apply to an imported grid: each cell is a flight with only its own lines, and the split by “Battery” does not apply. To link them, import only the area outline.',
  },
  'cp.mag.linesUnit': {
    pt: 'linhas',
    en: 'lines',
  },
  'cp.mag.controlAbout': {
    pt: 'linhas de controlo e sobreposição',
    en: 'control lines and overlap',
  },
  'cp.mag.controlHint': {
    pt: 'Linhas de controlo: perpendiculares às linhas; 0 desliga, 5 a 10 espaçamentos é a regra prática, sem passar de 1000 m. Com blocos convém 5: cada voo nivela-se pelos seus cruzamentos. Ficam todas à mesma distância; as linhas curtas dos cantos só têm os dois cruzamentos com os troços nos cantos ligados. Na divisão por «Linhas inteiras», «Bateria» ou «Blocos personalizados», cada voo faz, no fim, o troço que cruza as suas linhas, sem voltar aos outros blocos. Sobreposição: cada voo recomeça pelas últimas linhas do anterior (nas mesmas divisões).',
    en: 'Control lines: perpendicular to the lines; 0 turns them off, 5 to 10 spacings is the rule of thumb, never above 1000 m. With blocks, 5 is better: each flight is levelled by its own crossings. They are all the same distance apart; the short lines at the corners only get their two crossings with the corner stretches turned on. When split by “Whole lines”, “Battery” or “Custom blocks”, each flight flies, at its end, the stretch that crosses its own lines, without returning to the other blocks. Overlap: each flight starts again with the last lines of the previous one (in the same splits).',
  },
  'cp.mag.cornerControl': {
    pt: 'Troços de controlo nos cantos',
    en: 'Control stretches at the corners',
  },
  'cp.mag.cornerHint': {
    pt: 'Troços curtos a mais, entre as linhas de controlo, para as linhas curtas dos cantos da área ficarem com dois cruzamentos. Desligado, as linhas de controlo ficam todas à mesma distância, e o preflight diz quantas linhas ficam sem os dois cruzamentos.',
    en: 'Extra short stretches, between the control lines, so the short lines at the corners of the area get two crossings. Turned off, the control lines are all the same distance apart, and the preflight says how many lines are left without the two crossings.',
  },
  'cp.mag.reciprocal': {
    pt: 'Linhas nos dois sentidos',
    en: 'Lines in both directions',
  },
  'cp.mag.reciprocalHint': {
    pt: 'No início do primeiro voo das linhas, duas voam-se também ao contrário (em quadrados por bateria, no primeiro voo em que caibam): a diferença entre os dois sentidos é o erro de rumo que a calibração deixou. Ligue no primeiro dia da campanha ou quando remontar o sensor.',
    en: 'At the start of the first flight of the lines, two are also flown in reverse (in battery-sized squares, in the first flight where they fit): the difference between the two directions is the heading error left by the calibration. Turn on for the first day of the campaign or after remounting the sensor.',
  },
  'cp.mag.margin': {
    pt: 'Margem à volta da área',
    en: 'Margin around the area',
  },
  'cp.mag.marginHint': {
    pt: 'Alarga o levantamento para fora do contorno; ligue só se a área desenhada ainda não inclui a margem.',
    en: 'Widens the survey beyond the outline; turn on only if the drawn area does not already include the margin.',
  },
  'cp.mag.marginM': {
    pt: 'Largura da margem',
    en: 'Margin width',
  },
  'cp.mag.cal': {
    pt: 'Voo de calibração',
    en: 'Calibration flight',
  },
  'cp.mag.calHint': {
    pt: 'Um oito nos rumos das linhas e do controlo, com curvas suaves e sem paragens, à cabeça do primeiro voo. Com bases marcadas é um voo à parte, a partir da base mais próxima; sem bases e longe das linhas, também. Faça-o uma vez por dia de campo, e de novo se desmontar o sensor. Com «Marcar no mapa», escolha um ponto onde o campo varie pouco.',
    en: 'A figure of eight on the headings of the lines and the control lines, with smooth turns and no stops, at the start of the first flight. With bases marked it is a separate flight, from the nearest base; also with no bases and far from the lines. Fly it once per field day, and again if the sensor is remounted. With “Mark on the map”, choose a point where the field varies little.',
  },
  'cp.mag.calExport': {
    pt: 'Exportar só o voo de calibração (KMZ)',
    en: 'Export only the calibration flight (KMZ)',
  },
  'cp.mag.calExportHint': {
    pt: 'O ficheiro conta as alturas do ponto de calibração: descole lá.',
    en: 'The file counts heights from the calibration point: take off there.',
  },
  'cp.mag.calExportHintBase': {
    pt: 'O ficheiro conta as alturas da zona da base {base}: descole de lá.',
    en: 'The file counts heights from the zone of base {base}: take off there.',
  },
  'cp.mag.calTransit': {
    pt: 'A ida e a volta levam {min} min, além da figura.',
    en: 'Going out and back takes {min} min, on top of the figure.',
  },
  'cp.mag.calWhereBase': {
    pt: 'Voo à parte, a descolar da base {base}.',
    en: 'Separate flight, taking off from base {base}.',
  },
  'cp.mag.calOut': {
    pt: 'Fica fora desta divisão: em células e sem bases marcadas, a missão sai sem ele. Marque uma base, e passa a ser mais um voo; ou exporte-o à parte, aqui.',
    en: 'It stays out of this split: in cells and with no base marked, the mission is exported without it. Mark a base and it becomes one more flight; or export it separately, here.',
  },
  'cp.mag.calKept': {
    pt: 'Não está na missão: há voos feitos, e a divisão ficou como na versão anterior, que não o incluía. «Dividir de novo», no cartão 4, inclui-o; também pode exportá-lo à parte, aqui.',
    en: 'It is not in the mission: some flights are done, and the split was kept as in the earlier version, which did not include it. “Split again”, in card 4, includes it; you can also export it separately, here.',
  },
  'cp.mag.calOutTerrain': {
    pt: 'Para o exportar, ligue «Seguir o terreno».',
    en: 'To export it, turn on “Follow the terrain”.',
  },
  'cp.mag.calWherePoint': {
    pt: 'Voo à parte, a descolar do ponto de calibração.',
    en: 'Separate flight, taking off from the calibration point.',
  },
  'cp.mag.calFromPoint': {
    pt: 'Descolar do ponto de calibração',
    en: 'Take off from the calibration point',
  },
  'cp.mag.calFromPointHint': {
    pt: 'Desligado, o voo de calibração descola da base mais próxima e volta a ela. Ligue-o se a figura não se vê bem de nenhuma base: leva-se a aeronave ao ponto de calibração, e as alturas contam do chão de lá.',
    en: 'When off, the calibration flight takes off from the nearest base and returns to it. Turn it on if the figure cannot be seen well from any base: the aircraft is taken to the calibration point, and heights count from the ground there.',
  },
  'cp.mag.calPick': {
    pt: 'Marcar no mapa',
    en: 'Mark on the map',
  },
  'cp.mag.calPicking': {
    pt: 'Clique no mapa…',
    en: 'Click on the map…',
  },
  'cp.mag.calMove': {
    pt: 'Mudar o ponto',
    en: 'Move the point',
  },
  'cp.mag.calAt': {
    pt: 'Centro: {lat}, {lon}',
    en: 'Centre: {lat}, {lon}',
  },
  'cp.mag.calNone': {
    pt: 'Marque o ponto de calibração. Sem ele, este voo não é exportado.',
    en: 'Mark the calibration point. Without it, this flight is not exported.',
  },
  'cp.mag.calTitle': { pt: 'Medidas da calibração', en: 'Calibration figure size' },
  'cp.mag.calSummary': {
    pt: 'lado de {l} m · {h} m sobre o terreno',
    en: '{l} m side · {h} m above ground',
  },
  'cp.mag.calSide': {
    pt: 'Lado',
    en: 'Side',
  },
  'cp.mag.calHeight': {
    pt: 'Altura sobre o terreno',
    en: 'Height above ground',
  },
  'cp.mag.timeTitle': { pt: 'Modelo de tempo', en: 'Time model' },
  'cp.mag.timeSummary': {
    pt: '{turn} s por mudança de linha · {fixed} min por voo no ar',
    en: '{turn} s per line change · {fixed} min per flight in the air',
  },
  'cp.mag.lineChange': { pt: 'Mudança de linha', en: 'Line change' },
  'cp.mag.overhead': { pt: 'Descolagem e aterragem', en: 'Take-off and landing' },
  'cp.mag.ground': { pt: 'No chão, por voo', en: 'On the ground, per flight' },
  'cp.mag.timeHint': {
    pt: 'Valores de um levantamento com o R3 num M300 a 10 m/s: 41 s por mudança de linha e 6 a 7 min por voo fora das linhas, dos quais cerca de 2 no chão a gravar e 1 de deslocação, com a base a meio do voo. A descolagem e a aterragem e a deslocação (da base marcada, ou do centro do voo) descontam ao tempo útil da bateria; o tempo no chão só conta para o dia de campo. Ajuste-os aos seus registos de voo.',
    en: 'Values from a survey with the R3 on an M300 at 10 m/s: 41 s per line change and 6 to 7 min per flight outside the lines, of which about 2 on the ground recording and 1 in transit, with the base in the middle of the flight. Take-off and landing and the transit (from the marked base, or from the centre of the flight) are taken from the usable battery time; the time on the ground only counts for the field day. Adjust them to your flight logs.',
  },
  'cp.mag.lineTable': { pt: 'Tabela das linhas (CSV)', en: 'Line table (CSV)' },
  'cp.split.modeTiles': { pt: 'Quadrícula', en: 'Tiles' },
  'cp.split.tileSideLabel': { pt: 'Lado do quadrado', en: 'Square side' },
  'cp.split.customSide': { pt: 'Lado personalizado', en: 'Custom side' },
  'cp.split.meshOrientation': { pt: 'Orientação da quadrícula', en: 'Tile orientation' },
  'cp.split.undo': { pt: 'Anular (Ctrl+Z)', en: 'Undo (Ctrl+Z)' },
  'cp.split.redo': { pt: 'Refazer (Ctrl+Y)', en: 'Redo (Ctrl+Y)' },
  'cp.split.redoTitle': {
    pt: 'Refaz a última alteração anulada, enquanto não mudar mais nada (também Ctrl+Shift+Z)',
    en: 'Redoes the last change undone, as long as nothing else has changed (also Ctrl+Shift+Z)',
  },
  'cp.split.undoTitle': {
    pt: 'Anular a última edição: área, células ou bases (Ctrl+Z)',
    en: 'Undo the last edit: area, cells or bases (Ctrl+Z)',
  },
  'cp.split.restoreAll': { pt: 'Ligar todas', en: 'Turn all on' },
  'cp.split.tilesHintA': {
    pt: 'O polígono é coberto por quadrados recortados pelo contorno; as tiras pequenas juntam-se ao vizinho.',
    en: 'The polygon is covered by squares clipped to its outline; small slivers are merged into a neighbour.',
  },
  'cp.split.clickCell': {
    pt: 'Clique numa célula no mapa',
    en: 'Click a cell on the map',
  },
  'cp.split.tilesHintB': {
    pt: 'para a desligar ou voltar a ligar (Ctrl+Z anula). Cada célula ligada é um bloco de voo numerado.',
    en: 'to turn it off or on again (Ctrl+Z undoes). Each cell that is on is a numbered flight block.',
  },
  'cp.split.cellsGenerated': { pt: '{n} células geradas', en: '{n} cells generated' },
  'cp.split.cells': { pt: '{n} células', en: '{n} cells' },
  'cp.split.cellsActive': { pt: ', {n} ligadas', en: ', {n} on' },
  'cp.split.tileSideCut': {
    pt: 'Quadrados de {side} m, e não de {asked} m: com esse lado, um voo excederia a distância VLOS, medida do pior ponto da zona de descolagem.',
    en: 'Squares of {side} m, not {asked} m: with that side, a flight would exceed the VLOS range, measured from the worst point of the take-off zone.',
  },
  'cp.split.tooManyCellsTile': {
    pt: 'Demasiadas células (mais de {max}). Aumente o lado do quadrado.',
    en: 'Too many cells (over {max}). Increase the square side.',
  },
  'cp.split.tooManyCellsBattery': {
    pt: 'Demasiadas células (mais de {max}). Aumente o tempo útil por voo ou o «Lado máx. (VLOS)».',
    en: 'Too many cells (over {max}). Increase the usable time per flight or the “Max. side (VLOS)”.',
  },
  'cp.split.cellGap.both': {
    pt: 'As células desligadas não passaram inteiras para a nova divisão: {back} ha voltam a ser voados e {taken} ha deixam de o ser. Confirme-as no mapa.',
    en: 'The disabled cells did not carry over whole to the new split: {back} ha are flown again and {taken} ha no longer are. Check them on the map.',
  },
  'cp.split.cellGap.back': {
    pt: 'As células desligadas não passaram inteiras para a nova divisão: {back} ha voltam a ser voados. Confirme-as no mapa.',
    en: 'The disabled cells did not carry over whole to the new split: {back} ha are flown again. Check them on the map.',
  },
  'cp.split.cellGap.taken': {
    pt: 'As células desligadas não passaram inteiras para a nova divisão: {taken} ha deixam de ser voados. Confirme-as no mapa.',
    en: 'The disabled cells did not carry over whole to the new split: {taken} ha are no longer flown. Check them on the map.',
  },
  'cp.split.maxAreaPerBlock': { pt: 'Área máx. por bloco', en: 'Max. area per block' },
  'cp.split.maxSide': { pt: 'Lado máx. (VLOS)', en: 'Max. side (VLOS)' },
  'cp.split.slackPct': { pt: 'Folga por voo', en: 'Slack per flight' },
  'cp.split.slackPctHelp': {
    pt: 'Os blocos medem-se em planta, com uma base num canto do bloco. As subidas do relevo e uma base mais longe gastam mais: esta folga fica livre em cada voo. É um mínimo: se um voo não couber, a divisão aumenta-a sozinha, até 30 %, ou, se isso não chegar, baixa o lado dos blocos, e o cartão diz o que aplicou.',
    en: 'Blocks are sized on flat ground, with a base at a corner of the block. Climbs and a base further away take longer: this slack stays free in every flight. It is a minimum: if a flight does not fit, the split raises it by itself, up to 30 %, or, if that is not enough, lowers the side of the blocks, and the card shows what was applied.',
  },
  'cp.split.autoSlack': {
    pt: 'Folga aplicada: {pct} % por voo (automática). Com {asked} %, a deslocação à base ou o relevo faziam passar voos do tempo útil. Voos na divisão: {n}; com {asked} %, {before}.',
    en: 'Slack applied: {pct} % per flight (automatic). With {asked} %, transit to the base or relief put flights over the usable time. Flights in the split: {n}; with {asked} %, {before}.',
  },
  'cp.split.autoSide': {
    pt: 'Lado máximo aplicado: {m} m (automático). A deslocação à base ou o relevo faziam passar voos do tempo útil, e a folga por voo não chega quando é a distância VLOS que limita os blocos. Voos na divisão: {n}; sem isso, {before}.',
    en: 'Maximum side applied: {m} m (automatic). Transit to the base or relief put flights over the usable time, and slack per flight is not enough when the VLOS range is what limits the blocks. Flights in the split: {n}; without it, {before}.',
  },
  'cp.split.squareBlocks': { pt: 'Blocos quadrados de', en: 'Square blocks of' },
  'cp.split.rectBlocks': { pt: 'Blocos rectangulares de', en: 'Rectangular blocks of' },
  'cp.split.rectSides': {
    pt: '(ao longo das linhas × através delas)',
    en: '(along the lines × across them)',
  },
  'cp.split.batteryHelp': {
    pt: 'A área divide-se em faixas ao longo das linhas, e cada faixa em voos de duração semelhante, com o tempo de cada um confirmado no plano. Nenhum lado de um bloco rectangular passa do «Lado máx. (VLOS)», e os blocos cortam-se para cada voo caber na distância VLOS: se algum não couber, o cartão di-lo. Se os quadrados iguais derem menos voos, ou os mesmos e mais equilibrados, ficam os quadrados. Se um voo não couber no tempo útil com a base onde está, ou com o relevo, a divisão deixa mais folga em cada voo, ou faz blocos de lado menor, e di-lo: mover uma base que marcou pode então mudar os blocos. As bases de «Propor bases» não os mudam.',
    en: 'The area is divided into strips along the lines, and each strip into flights of similar duration, with the time of each one confirmed on the plan. No side of a rectangular block exceeds the “Max. side (VLOS)”, and the blocks are cut for each flight to fit within the VLOS range: if one does not fit, this card says so. If equal squares need fewer flights, or the same number and better balanced, the squares are kept. If a flight does not fit in the usable time with the base where it is, or with the relief, the split leaves more slack in each flight, or makes blocks with a shorter side, and says so: moving a base you marked can then change the blocks. Bases from “Propose bases” do not change them.',
  },
  'cp.split.batteryLinkedHelp': {
    pt: 'Com o magnetómetro, «Bateria» escolhe sozinha a forma e o comprimento dos blocos: as linhas partem-se sobre linhas de controlo voadas dos dois lados, e os voos ficam ligados entre si para se acertar o nível. O corte conta com as bases marcadas: pôr ou mover uma pode mudar os voos. Para escolher a forma e o comprimento, use «Blocos personalizados», em «Outra». Para desligar partes da área, use «Quadrícula», em que os voos não ficam ligados, ou desenhe zonas «Não levantar».',
    en: 'With the magnetometer, “Battery” picks the shape and the length of the blocks by itself: lines are cut on control lines flown from both sides, and the flights are linked to each other so that their levels can be matched. The cut takes the marked bases into account: adding or moving one can change the flights. To choose the shape and length, use “Custom blocks”, under “Other”. To turn off parts of the area, use “Tiles”, where flights are not linked, or draw “No survey” zones.',
  },
  'cp.split.cellsFlownOne': {
    pt: 'O quadrado que estava desligado volta a ser voado: nesta divisão não há quadrados. Se não é para voar, desenhe aí uma zona «Não levantar».',
    en: 'The square that was disabled is flown again: this split has no squares. If it is not to be flown, draw a “No survey” zone there.',
  },
  'cp.split.cellsFlown': {
    pt: 'Os {n} quadrados que estavam desligados voltam a ser voados: nesta divisão não há quadrados. Se não são para voar, desenhe aí zonas «Não levantar».',
    en: 'The {n} squares that were disabled are flown again: this split has no squares. If they are not to be flown, draw “No survey” zones there.',
  },
  'cp.split.forgetOff': { pt: 'Voar tudo', en: 'Fly everything' },
  'cp.split.keptCells': {
    pt: 'A divisão ficou em quadrados, como na versão anterior, porque há voos feitos. Estes voos não ficam ligados entre si: não há como acertar o nível de uns com os outros. «Dividir de novo» liga-os, mas o chão dos voos feitos pode ter de se voar outra vez.',
    en: 'The split was kept in squares, as in the earlier version, because some flights are done. These flights are not linked to each other: their levels cannot be matched. “Split again” links them, but the ground of the flights already done may have to be flown again.',
  },
  'cp.split.keptPlan': {
    pt: 'Os voos ficaram como na versão anterior, porque há voos feitos: sem o voo de calibração nem as linhas nos dois sentidos. «Dividir de novo» inclui o que estiver ligado, mas os rótulos mudam e pode ser preciso repetir um voo feito.',
    en: 'The flights were kept as in the earlier version, because some are done: without the calibration flight or the lines flown in both directions. “Split again” includes whichever is on, but the labels change and a flight already done may have to be repeated.',
  },
  'cp.split.keptCellsOff': {
    pt: 'Os quadrados desligados também voltam a ser voados.',
    en: 'The disabled squares are flown again too.',
  },
  'cp.split.linkFlights': { pt: 'Dividir de novo', en: 'Split again' },
  'cp.split.batteryUse': {
    pt: ', dimensionados para {min} min úteis por voo',
    en: ', sized for {min} usable min per flight',
  },
  'cp.split.sideInSight': {
    pt: ', limitados pela distância VLOS (cada voo vê-se inteiro do pior ponto da zona de descolagem)',
    en: ', limited by the VLOS range (each flight is seen whole from the worst point of the take-off zone)',
  },
  'cp.split.sideShort': {
    pt: ', já perto do limite de {max} células, e ainda excedem a distância VLOS',
    en: ', already close to the {max}-cell limit, and still beyond the VLOS range',
  },
  'cp.split.outOfSight': {
    pt: '{n} de {total} voos excedem a distância VLOS. O maior tem {m} m de raio; o máximo é {r} m (a distância VLOS menos a zona de descolagem).',
    en: '{n} of {total} flights exceed the VLOS range. The largest has a {m} m radius; the maximum is {r} m (the VLOS range minus the take-off zone).',
  },
  'cp.split.outOfSightOne': {
    pt: '1 voo excede a distância VLOS. Tem {m} m de raio; o máximo é {r} m (a distância VLOS menos a zona de descolagem).',
    en: '1 flight exceeds the VLOS range. It has a {m} m radius; the maximum is {r} m (the VLOS range minus the take-off zone).',
  },
  'cp.split.outOfSight.cells': {
    pt: 'A divisão não faz mais de {max} células: reparta a área por vários projectos, com menos hectares cada um.',
    en: 'The split makes no more than {max} cells: divide the area into several projects, with fewer hectares each.',
  },
  'cp.split.outOfSight.lines': {
    pt: 'Esta divisão não corta as linhas. Escolha «Bateria» ou «Quadrícula», ou reparta a área por vários projectos.',
    en: 'This split does not cut the lines. Choose “Battery” or “Tiles”, or divide the area into several projects.',
  },
  'cp.split.outOfSight.zone': {
    pt: 'A divisão não corta voos abaixo de {min} m de raio: reduza o raio da zona de descolagem para {zone} m ou menos na «Configuração».',
    en: 'The split does not cut flights below a {min} m radius: reduce the take-off zone radius to {zone} m or less in “Settings”.',
  },
  'cp.split.outOfSight.other': {
    pt: 'Reparta a área por vários projectos ou, na grelha de blocos, faça células mais pequenas.',
    en: 'Divide the area into several projects or, in the block grid, make the cells smaller.',
  },
  'cp.split.sideCapped': {
    pt: ', limitados pelo lado máximo de {m} m (os voos não enchem os {min} min úteis)',
    en: ', capped by the {m} m maximum side (flights do not fill the {min} usable min)',
  },
  'cp.split.batteryHintA': {
    pt: 'Áreas compactas mantêm o voo dentro da distância VLOS e a troca de baterias perto do bloco.',
    en: 'Compact areas keep the flight within visual line of sight (VLOS) and battery swaps close to the block.',
  },
  'cp.split.batteryHintB': {
    pt: 'para a desligar ou voltar a ligar.',
    en: 'to turn it off or on again.',
  },
  'cp.split.markBaseHint': {
    pt: 'Marque ou proponha as bases: a deslocação de cada bloco conta a partir da sua.',
    en: 'Set or propose the bases: each block’s transit counts from its own.',
  },
  'cp.split.exportHint': {
    pt: 'A exportação WPML gera um ZIP com um KMZ por voo, pela ordem de voo e com o rótulo do voo no nome (…_A-1.kmz), cada um com as alturas referidas à zona da sua base. Os voos de uma só base, ou um só voo, exportam-se no cartão 7 (Resumo e exportar).',
    en: 'The WPML export produces a ZIP with one KMZ per flight, in flight order and named after the flight (…_A-1.kmz), each with heights referred to its base zone. One base’s flights, or a single flight, are exported from card 7 (Summary and export).',
  },

  /* ---- Terreno (DEM) ---- */
  'cp.terrain.loading': { pt: 'A carregar o relevo…', en: 'Loading terrain…' },
  'cp.terrain.rememberedDtm': {
    pt: 'Este projecto usou o MDT «{file}». O ficheiro não fica no projecto: importe-o de novo para o usar.',
    en: 'This project used the DTM “{file}”. The file is not stored in the project: import it again to use it.',
  },
  'cp.terrain.rememberedDsm': {
    pt: 'Este projecto usou o MDS «{file}». O ficheiro não fica no projecto: importe-o de novo e volta a ser tratado como MDS.',
    en: 'This project used the DSM “{file}”. The file is not stored in the project: import it again and it is treated as a DSM again.',
  },
  'cp.terrain.downloadGlobal': {
    pt: 'Descarregar relevo global (~30 m)',
    en: 'Download global terrain (~30 m)',
  },
  'cp.terrain.importDem': {
    pt: 'Importar MDT (GeoTIFF LiDAR DGT)',
    en: 'Import DTM (DGT LiDAR GeoTIFF)',
  },
  'cp.terrain.importDemTitle': {
    pt: 'MDT LiDAR da DGT (50 cm / 2 m) descarregado do Centro de Dados Geográficos — só é lida a janela da área, mesmo em ficheiros de vários GB',
    en: 'DGT LiDAR DTM (50 cm / 2 m) downloaded from the Centro de Dados Geográficos — only the area window is read, even in multi-GB files',
  },
  'cp.terrain.localDem': { pt: 'MDT local:', en: 'Local DTM:' },
  'cp.terrain.localDsm': { pt: 'MDS local:', en: 'Local DSM:' },
  'cp.terrain.surface': { pt: 'Este ficheiro é:', en: 'This file is:' },
  'cp.terrain.surfaceDtm': { pt: 'MDT · terreno', en: 'DTM · terrain' },
  'cp.terrain.surfaceDsm': { pt: 'MDS · superfície', en: 'DSM · surface' },
  'cp.terrain.surfaceHint': {
    pt: 'MDT: só o solo nu (ex. LiDAR da DGT). MDS: com a vegetação, as construções e as escombreiras (ex. o último voo da equipa). As bacias de visão somam a vegetação e os obstáculos da missão só a um MDT.',
    en: 'DTM: bare ground (e.g. DGT LiDAR). DSM: with vegetation, buildings and spoil heaps (e.g. the team’s last flight). The viewsheds add the mission’s vegetation and obstacle height only to a DTM.',
  },
  'cp.terrain.demGrid': {
    pt: '({crs}, grelha ~{res} m)',
    en: '({crs}, ~{res} m grid)',
  },
  'cp.terrain.missing': {
    pt: 'Sem relevo carregado, o voo não segue o terreno.',
    en: 'Without terrain loaded, the flight does not follow the ground.',
  },
  'cp.terrain.outOfCoverage': {
    pt: 'A área actual sai fora do relevo carregado — volte a descarregar o relevo global ou importe um MDT que a cubra.',
    en: 'The current area extends beyond the loaded terrain — download the global terrain again or import a DTM that covers it.',
  },
  'cp.terrain.follow': { pt: 'Seguir o terreno', en: 'Follow the terrain' },
  'cp.terrain.tolerance': { pt: 'Tolerância vertical', en: 'Vertical tolerance' },
  /* ---- erros do seguimento de terreno, por código (M3-C8) ---- */
  'cp.terrain.err.ref-outside-terrain': {
    pt: 'Sem cota de referência: nem a base nem a rota estão sobre o relevo carregado. Carregue relevo que cubra a base ou a rota.',
    en: 'No reference elevation: neither the base nor the route lies on the loaded terrain. Load terrain that covers the base or the route.',
  },
  'cp.terrain.err.no-plan': {
    pt: 'Sem plano: não há linhas para seguir o terreno.',
    en: 'No plan: there are no lines to follow the terrain with.',
  },
  'cp.terrain.err.terrain-failed': {
    pt: 'Falha no seguimento do terreno: {msg}',
    en: 'Terrain following failed: {msg}',
  },
  'cp.terrain.result': {
    pt: 'Cotas do terreno {range} m · {n} waypoints com altura própria (cota de referência {ref} m).',
    en: 'Terrain elevation {range} m · {n} waypoints with individual heights (reference elevation {ref} m).',
  },
  'cp.terrain.sourceHint': {
    pt: 'Fonte: Terrarium/AWS (~30 m). As alturas por waypoint são relativas ao ponto de descolagem — marque a base no local real de descolagem e valide no Pilot 2.',
    en: 'Source: Terrarium/AWS (~30 m). Waypoint heights are relative to the take-off point — set the base at the actual take-off location and validate in Pilot 2.',
  },
  'cp.terrain.cacheHint': {
    pt: '{hits} de {total} tiles vieram da cache local (as áreas já vistas carregam sem rede).',
    en: '{hits} of {total} tiles came from the local cache (areas seen before load without network).',
  },
  'cp.terrain.datumTitle': {
    pt: 'datum vertical',
    en: 'vertical datum',
  },
  'cp.terrain.datum': {
    pt: 'Datum vertical: {datum}.',
    en: 'Vertical datum: {datum}.',
  },
  'cp.terrain.datumHelp': {
    pt: 'As alturas exportadas são diferenças de cotas da mesma fonte, pelo que um desvio constante do datum se anula.',
    en: 'Exported heights are differences of elevations from the same source, so a constant datum offset cancels out.',
  },
  'cp.terrain.datumOrtho': { pt: 'ortométrico, {model}', en: 'orthometric, {model}' },
  'cp.terrain.datumEllip': { pt: 'ELIPSOIDAL, {model}', en: 'ELLIPSOIDAL, {model}' },
  'cp.terrain.datumUnknown': {
    pt: 'não declarado (assumido ortométrico)',
    en: 'not declared (assumed orthometric)',
  },
  'cp.terrain.datumAssumed': { pt: ' (assumido)', en: ' (assumed)' },
  'cp.terrain.datumUnit': {
    pt: ', valores em {unit} convertidos para metros',
    en: ', values in {unit} converted to metres',
  },
  'cp.terrain.datumEllipWarn': {
    pt: 'O MDT declara alturas elipsoidais: não misture com fontes ortométricas (Terrarium, MDT DGT) na mesma missão; a referência das alturas relativas continua a ser este ficheiro.',
    en: 'The DTM declares ellipsoidal heights: do not mix with orthometric sources (Terrarium, DGT DTM) in the same mission; relative heights are still referenced to this file.',
  },
  'cp.terrain.sourceHintFile': {
    pt: 'Fonte: MDT local {label} ({res} m). As alturas por waypoint são relativas ao ponto de descolagem — marque a base no local real de descolagem e valide no Pilot 2.',
    en: 'Source: local DTM {label} ({res} m). Waypoint heights are relative to the take-off point — set the base at the actual take-off location and validate in Pilot 2.',
  },

  /* ---- GCPs ---- */
  'cp.gcp.plan': { pt: 'Planear posições de GCPs', en: 'Plan GCP positions' },
  'cp.gcp.count': { pt: 'Número de GCPs', en: 'Number of GCPs' },
  'cp.gcp.auto': { pt: 'Auto', en: 'Auto' },
  'cp.gcp.autoTitle': {
    pt: 'Automático: {n} (≈1 por 5 ha, mín. 5)',
    en: 'Automatic: {n} (≈1 per 5 ha, min. 5)',
  },
  'cp.gcp.info': {
    pt: '{count} GCPs · ~{ha} ha/GCP · espaçamento mín. {spacing}',
    en: '{count} GCPs · ~{ha} ha/GCP · min. spacing {spacing}',
  },
  'cp.gcp.export': { pt: 'Exportar GCPs (KML)', en: 'Export GCPs (KML)' },
  'cp.gcp.manual': {
    pt: '{n} alvos movidos à mão no mapa; os outros seguem a heurística.',
    en: '{n} targets moved by hand on the map; the others follow the heuristic.',
  },
  'cp.gcp.manualOne': {
    pt: '1 alvo movido à mão no mapa; os outros seguem a heurística.',
    en: '1 target moved by hand on the map; the others follow the heuristic.',
  },
  'cp.gcp.reset': { pt: 'Repor posições', en: 'Reset positions' },
  'cp.gcp.hint': {
    pt: 'Heurística bordo + centro (distribuição de erro mínimo na literatura fotogramétrica). Arraste um alvo no mapa para o afinar; o ponto fica no projecto.',
    en: 'Edge + centre heuristic (minimum-error distribution in the photogrammetric literature). Drag a target on the map to adjust it; the point is kept in the project.',
  },

  'cp.terrain.auto': {
    pt: 'O relevo global descarrega-se automaticamente ao definir a área; o botão serve para recarregar. Um MDT importado tem sempre prioridade.',
    en: 'The global terrain downloads automatically once the area is defined; the button re-loads it. An imported DTM always takes priority.',
  },

  'cp.terrain.profile': {
    pt: 'Perfil de elevação do voo',
    en: 'Flight elevation profile',
  },
  'cp.flight.triggerFast': {
    pt: 'Pede uma foto a cada {s} s e a câmara só faz uma a cada {min} s. Para a sobreposição pedida, voe a {vmax} m/s ou menos; a {v} m/s obtém {pct} % ({m} m entre fotos).',
    en: 'This asks for a photo every {s} s and the camera only takes one every {min} s. For the wanted overlap, fly at {vmax} m/s or less; at {v} m/s you get {pct} % ({m} m between photos).',
  },
  'cp.flight.triggerFastStep': {
    pt: 'Pede uma foto a cada {s} s e a câmara só faz uma a cada {min} s. Para as fotos todas, voe a {vmax} m/s ou menos; a {v} m/s sai uma a cada {m} m.',
    en: 'This asks for a photo every {s} s and the camera only takes one every {min} s. For all the photos, fly at {vmax} m/s or less; at {v} m/s you get one every {m} m.',
  },
  'cp.flight.triggerMin': {
    pt: 'A câmara só faz uma foto a cada {min} s e não acompanha o pedido nem a {v} m/s, a velocidade mínima: obtém {pct} % ({m} m entre fotos). Suba a altura, peça menos sobreposição ou um intervalo maior.',
    en: 'The camera only takes a photo every {min} s and cannot keep up even at {v} m/s, the minimum speed: you get {pct} % ({m} m between photos). Raise the height, or ask for less overlap or a longer interval.',
  },
  'cp.flight.triggerMinStep': {
    pt: 'A câmara só faz uma foto a cada {min} s e não acompanha o pedido nem a {v} m/s, a velocidade mínima: sai uma a cada {m} m. Reduza a sobreposição entre fotos.',
    en: 'The camera only takes a photo every {min} s and cannot keep up even at {v} m/s, the minimum speed: you get one every {m} m. Reduce the overlap between photos.',
  },
  'cp.flight.speedLowered': {
    pt: 'Voa a {v} m/s (pedidos {asked}): a câmara precisa de {min} s entre fotos.',
    en: 'Flies at {v} m/s ({asked} requested): the camera needs {min} s between photos.',
  },
  'cp.flight.speedLoweredFlown': {
    pt: 'A esta velocidade a divisão em voos pode ser outra. Os registos ficam guardados: veja-os em «Operação do dia».',
    en: 'At this speed the split into flights may be different. The records are kept: see them in “Day operation”.',
  },

  /* ---- Presets de missão ---- */
  'cp.preset.label': { pt: 'Tipo de levantamento', en: 'Survey type' },
  'cp.preset.custom': { pt: 'Personalizado', en: 'Custom' },
  'cp.preset.hint': {
    pt: 'Escolha um tipo de levantamento para aplicar sobreposições, velocidade, gimbal e dupla grelha recomendados.',
    en: 'Pick a survey type to apply the recommended overlaps, speed, gimbal and crosshatch.',
  },

  /* ---- Intervalo manual, rumo fixo e espera nos pontos de inspecção ---- */
  'cp.flight.manualInterval': { pt: 'Intervalo de disparo manual', en: 'Manual trigger interval' },
  'cp.flight.intervalValue': { pt: 'Intervalo de disparo', en: 'Trigger interval' },
  'cp.flight.intervalOverlapLow': {
    pt: 'Com menos de 60 % de sobreposição frontal, a reconstrução perde robustez.',
    en: 'Below 60 % forward overlap the reconstruction loses robustness.',
  },
  'cp.flight.headingMode': { pt: 'Rumo da aeronave', en: 'Aircraft heading' },
  'cp.flight.headingRoute': { pt: 'Segue a rota', en: 'Follows the route' },
  'cp.flight.headingFixed': { pt: 'Fixo', en: 'Fixed' },
  'cp.flight.headingDeg': { pt: 'Rumo fixo', en: 'Fixed heading' },
  'cp.flight.headingHintRoute': {
    pt: 'As linhas alternam a direcção de vista; «Fixo» mantém as oblíquas viradas para o mesmo lado.',
    en: 'Lines alternate the viewing direction; “Fixed” keeps the obliques facing the same way.',
  },
  'cp.flight.headingHintFixed': {
    pt: 'A câmara aponta sempre para o mesmo lado, seja qual for o sentido da linha: oblíquas viradas para a encosta, e cada direcção de vista com a sobreposição lateral pedida. Sai como smoothTransition com o mesmo ângulo em todos os waypoints.',
    en: 'The camera always points the same way, whatever the direction of the line: obliques facing the slope, and each viewing direction with the requested side overlap. Written as smoothTransition with the same angle at every waypoint.',
  },
  'cp.inspect.hover': { pt: 'Espera', en: 'Wait' },
  'cp.inspect.hoverTitle': {
    pt: 'Segundos de espera no ponto antes do disparo (acção hover)',
    en: 'Seconds to wait at the point before the shot (hover action)',
  },
}
