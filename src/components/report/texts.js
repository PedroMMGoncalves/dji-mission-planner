// Relatório da missão: os pares PT/EN e os textos só desta página.

/** Par bilingue PT/EN. */
const bi = (pt, en) => ({ pt, en })

/** Resolve um par bilingue (ou string simples) na língua pedida, com `{chave}` trocadas. */
export const tr = (v, lang, vars = null) => {
  if (v == null) return ''
  let s = typeof v === 'string' ? v : (v[lang] ?? v.pt ?? '')
  if (vars) for (const [k, x] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(x))
  return s
}

/* ---------------------------- Textos ---------------------------- */

export const UI = {
  // a barra de cima (não se imprime)
  sectionsNav: bi('Secções do relatório', 'Report sections'),
  paramsNav: bi('Parâmetros', 'Parameters'),
  a4: bi('A4 vertical · imprime em fundo branco', 'A4 portrait · prints on white'),
  print: bi('Imprimir', 'Print'),
  printTitle: bi(
    'Imprimir o relatório, ou guardá-lo em PDF',
    'Print the report, or save it as PDF',
  ),
  close: bi('Fechar', 'Close'),
  closeTitle: bi('Fechar o relatório (Esc)', 'Close the report (Esc)'),

  // identificação
  title: bi('Relatório de plano de missão', 'Mission plan report'),
  subtitle: bi(
    'Plano gerado no DJI Mission Planner · verificar em campo antes de voar',
    'Plan generated in DJI Mission Planner · verify in the field before flying',
  ),
  mission: bi('Missão', 'Mission'),
  date: bi('Data', 'Date'),
  platform: bi('Plataforma', 'Platform'),
  camera: bi('Câmara', 'Camera'),
  sensor: bi('Sensor', 'Sensor'),
  focal: bi('focal {f} mm', 'focal length {f} mm'),
  mode: bi('Modo', 'Mode'),
  terrain: bi('Relevo', 'Terrain'),
  noTerrain: bi('sem relevo carregado', 'no terrain loaded'),
  positioning: bi('Posicionamento', 'Positioning'),
  posGnss: bi('GNSS · RTK desligado', 'GNSS · RTK off'),
  posRtk: bi('RTK', 'RTK'),
  untitled: bi('Missão sem nome', 'Untitled mission'),
  flightsN: bi('{n} voos', '{n} flights'),
  flightsOne: bi('1 voo', '1 flight'),
  flightsIn: bi('{flights} em {bases}', '{flights} from {bases}'),

  // mapa, operação e legenda
  mapTitle: bi('Mapa', 'Map'),
  mapArea: bi('área', 'area'),
  mapLinesByFlight: bi('linhas por voo', 'lines by flight'),
  mapLines: bi('linhas de voo', 'flight lines'),
  mapBases: bi('bases', 'bases'),
  mapGcps: bi('GCPs', 'GCPs'),
  mapZones: bi('zonas de exclusão', 'exclusion zones'),
  and: bi(' e ', ' and '),
  mapImagery: bi('imagem: Esri World Imagery', 'imagery: Esri World Imagery'),
  mapOffline: bi('imagem de satélite indisponível', 'satellite imagery unavailable'),
  mapLoading: bi('A compor a imagem de satélite…', 'Composing the satellite imagery…'),
  mapMissing: bi('Sem área desenhada.', 'No area drawn.'),
  opTitle: bi('Operação', 'Operation'),
  opIn: bi('{n} em {bases}', '{n} from {bases}'),
  opRange: bi('{lead}, de {first} a {last}', '{lead}, {first} to {last}'),
  teamSets: bi('na equipa: {s}', 'in the team: {s}'),
  teamUnknown: bi('na equipa: por definir na Configuração', 'in the team: not set in Settings'),
  totalTime: bi('Tempo total', 'Total time'),
  // sem o tempo no chão: o que gasta bateria, a soma da coluna
  flownSum: bi('{time} em bateria (soma dos voos)', '{time} on battery (sum of the flights)'),
  vlosWorst: bi(
    '{vlos} m · pior caso {worst} m ({flight})',
    '{vlos} m · worst case {worst} m ({flight})',
  ),
  legendTitle: bi('Legenda', 'Legend'),
  legendBase: bi('Base, na cor da base', 'Base, in its colour'),
  legendFlight: bi('Voo, na cor da sua base', 'Flight, in the colour of its base'),
  legendFlightNoBase: bi('Voo', 'Flight'),
  legendPatterns: bi(
    'Linhas: traço cheio, tracejado ou ponteado, para separar voos da mesma cor',
    'Lines: solid, dashed or dotted, to tell flights of the same colour apart',
  ),
  legendTakeoff: bi('Zona de descolagem', 'Take-off zone'),
  legendNoFly: bi('Zona «Não sobrevoar» e a distância', '“No overflight” zone and distance'),
  legendSurvey: bi('Zona «Não levantar»', '“No survey” zone'),
  legendLost: bi('Fora do plano', 'Not planned'),
  legendTransit: bi('Trânsito que contorna uma zona', 'Transit around a zone'),
  legendLines: bi('Linhas de voo', 'Flight lines'),
  legendArea: bi('Contorno da área', 'Area outline'),
  legendGcp: bi('GCP, alvo de apoio', 'GCP, ground control target'),

  // parâmetros
  paramsTitle: bi('Parâmetros de voo', 'Flight parameters'),
  paramsSame: bi('os mesmos em todos os voos', 'the same for every flight'),
  pAltitudeRel: bi('Altura acima da descolagem', 'Height above take-off'),
  pAltitudeTf: bi('Altura AGL (segue o terreno)', 'AGL height (follows terrain)'),
  pGsd: bi('GSD', 'GSD'),
  pSpeed: bi('Velocidade', 'Speed'),
  pOverlap: bi('Sobreposição frontal / lateral', 'Forward / side overlap'),
  pSpacing: bi('Espaçamento entre linhas', 'Line spacing'),
  pAngle: bi('Azimute das linhas', 'Line azimuth'),
  pBuffer: bi('Margem da área', 'Area buffer'),
  pGimbal: bi('Inclinação do gimbal', 'Gimbal pitch'),
  pCrosshatch: bi('Dupla grelha', 'Crosshatch'),
  yes: bi('Sim', 'Yes'),
  no: bi('Não', 'No'),
  pTrigger: bi('Disparo', 'Trigger'),
  pSide: bi('Sobreposição lateral', 'Side overlap'),
  pPcPhotos: bi('Fotos RGB', 'RGB photos'),
  pSplit: bi('Divisão em voos', 'Split into flights'),
  // só de um levantamento por linhas (magnetómetro)
  pSample: bi('Uma medida ao longo da linha', 'One reading along the line'),
  sample: bi('a cada {m} m, a {hz} Hz', 'every {m} m, at {hz} Hz'),
  sampleUnknown: bi('cadência do sensor por saber', 'sensor rate not known'),
  pControl: bi('Linhas de controlo', 'Control lines'),
  controlLines: bi('{n} linhas', '{n} lines'),
  controlPieces: bi('{n} troços, nos voos', '{n} pieces, across the flights'),
  pOverlapLines: bi('Linhas repetidas entre voos', 'Lines repeated between flights'),
  pReciprocal: bi('Linhas nos dois sentidos', 'Lines in both directions'),
  pOvershoot: bi('Prolongamento das linhas', 'Line overshoot'),
  overshoot: bi('{m} · corte de {s} s nos extremos', '{m} · {s} s cut at the ends'),
  pBufferM: bi('Margem à volta da área', 'Margin around the area'),
  noMargin: bi('sem margem', 'no margin'),
  pCalibration: bi('Voo de calibração', 'Calibration flight'),
  calOwn: bi('voo {flight}, da base {base}', 'flight {flight}, from base {base}'),
  calOwnPoint: bi(
    'voo {flight}, do ponto de calibração',
    'flight {flight}, from the calibration point',
  ),
  calOwnNoBase: bi('voo {flight}, só dela', 'flight {flight}, on its own'),
  calHead: bi('no início do voo {flight}', 'at the start of flight {flight}'),
  // voos feitos (registo de voos da checklist)
  flownOf: bi('{done} de {n} voos feitos', '{done} of {n} flights done'),
  flownYes: bi('feito', 'done'),
  flownNo: bi('por voar', 'to fly'),
  // zonas de exclusão
  zonesTitle: bi('Zonas de exclusão', 'Exclusion zones'),
  zonesNote: bi(
    'distância às zonas «Não sobrevoar»: {m} m',
    'distance to the “No overflight” zones: {m} m',
  ),
  zNumber: bi('Zona', 'Zone'),
  zKind: bi('Tipo', 'Kind'),
  zWhere: bi('Onde', 'Where'),
  zInside: bi('dentro da área', 'inside the area'),
  zAcross: bi('a atravessar o contorno', 'across the outline'),
  zOutside: bi('fora da área, a {m} m', 'outside the area, {m} m away'),
  zSurveyWhat: bi(
    '«Não levantar»: não há linhas dentro, mas a rota pode passar por cima.',
    '“No survey”: no lines inside, but the route may fly over it.',
  ),
  zNoFlyWhat: bi(
    '«Não sobrevoar»: as linhas param à distância da zona e as ligações entre linhas contornam-na.',
    '“No overflight”: the lines stop at the distance from the zone and the links between lines go around it.',
  ),
  zLost: bi(
    '{ha} ha da área ficam fora do plano, cortados pelas zonas.',
    '{ha} ha of the area are left out of the plan, cut off by the zones.',
  ),
  zTransitBend: bi(
    'O trânsito de e para a base contorna as zonas nos voos: {flights}. Nos outros vai a direito, sem as atravessar.',
    'The transit to and from the base goes around the zones on flights: {flights}. On the others it is straight and does not cross them.',
  ),
  zTransitBendAll: bi(
    'O trânsito de e para a base contorna as zonas: {flights}.',
    'The transit to and from the base goes around the zones: {flights}.',
  ),
  zTransitStraight: bi(
    'O trânsito de e para a base vai a direito em todos os voos, sem atravessar nenhuma zona «Não sobrevoar».',
    'The transit to and from the base is straight on every flight and crosses no “No overflight” zone.',
  ),
  zTransitProblem: bi(
    'O trânsito passa por uma zona, ou perto de mais, nos voos: {flights}. Veja o preflight.',
    'The transit goes over a zone, or too close to one, on flights: {flights}. See the preflight.',
  ),
  zTransitNoBase: bi(
    'Sem base marcada não se sabe por onde vai o trânsito: pode atravessar uma zona.',
    'With no base set, the transit path is not known: it may cross a zone.',
  ),
  noStats: bi('Plano ainda não gerado.', 'Plan not generated yet.'),

  // voos
  flightsByBase: bi('Voos por base', 'Flights by base'),
  flights: bi('Voos', 'Flights'),
  flightsNoteBases: bi(
    '{bases} · {flights} · pela ordem de voo · a ficha de campo de cada base numa linha',
    '{bases} · {flights} · in flight order · each base’s field sheet on one line',
  ),
  flightsNote: bi('{flights} · pela ordem de voo', '{flights} · in flight order'),
  commonLead: bi('Comum a todos os voos:', 'Common to every flight:'),
  commonTakeoff: bi('subida de {m} m na descolagem', '{m} m climb at take-off'),
  commonSets: bi('1 conjunto de baterias por voo', '1 battery set per flight'),
  commonZone: bi('zona de descolagem pedida: {r} m', 'requested take-off zone: {r} m'),
  commonTransit: bi(
    '{min} min de deslocação em cada voo (ida e volta)',
    '{min} min of transit on each flight (there and back)',
  ),
  commonView: bi('cada bloco 100 % visível da sua base', 'each block 100 % visible from its base'),
  commonViewPending: bi('a vista da base a calcular…', 'the view from the base being computed…'),
  filesRange: bi(
    'Um KMZ por voo, com o nome do voo: de {first} a {last}.',
    'One KMZ per flight, named after the flight: {first} to {last}.',
  ),
  fileOne: bi('O KMZ do voo: {file}.', 'The flight’s KMZ: {file}.'),
  cBase: bi('Base', 'Base'),
  cBaseSub: bi('coordenadas', 'coordinates'),
  cZone: bi('Zona de descolagem', 'Take-off zone'),
  cZoneSub: bi('raio · o que a reduz', 'radius · what reduces it'),
  cRefSub: bi('voo acima do planeado', 'flight above plan'),
  cRth: bi('RTH', 'RTH'),
  cRthSub: bi('acima da descolagem', 'above take-off'),
  cFlightSub: bi('área · rota do KMZ', 'area · KMZ route'),
  cTimeUseful: bi('Tempo contra os {u} úteis', 'Time vs the {u} usable'),
  cTime: bi('Tempo', 'Time'),
  cTimeSub: bi('com deslocação · % útil', 'incl. transit · % usable'),
  cTimeSubNoUseful: bi('com deslocação', 'incl. transit'),
  cTimeSubPct: bi('% do tempo útil', '% of usable time'),
  cHeightsSub: bi('1.º waypoint–máximo', '1st waypoint–highest'),
  cVlos: bi('VLOS', 'VLOS'),
  cVlosSub: bi('pior caso', 'worst case'),
  cArea: bi('Área', 'Area'),
  cDistance: bi('Distância', 'Distance'),
  cDistanceSub: bi('a rota do KMZ', 'the KMZ route'),
  cLines: bi('Linhas', 'Lines'),
  cLinesSub: bi('só as linhas', 'the lines only'),
  areaNote: bi(
    'A área de cada voo é a das suas linhas, comprimento × espaçamento: soma {sum} ha e não os {area} ha da área, porque nas orlas a largura das linhas não segue o contorno.',
    'Each flight’s area is that of its lines, length × spacing: it adds up to {sum} ha and not the area’s {area} ha, because at the edges the width of the lines does not follow the outline.',
  ),
  linesKm: bi('{km} km de linhas', '{km} km of lines'),
  zoneReduced: bi('{r} m, reduzida', '{r} m, reduced'),
  zoneReducedFrom: bi('{r} m, reduzida de {req} m', '{r} m, reduced from {req} m'),
  zoneRelief: bi('{relief} m de desnível a {at} m', '{relief} m of relief at {at} m'),
  zoneNone: bi('sem redução', 'not reduced'),
  gainUpTo: bi('voo até +{gain} m', 'flight up to +{gain} m'),
  longest: bi('{pct} % · o mais longo ({clock})', '{pct} % · the longest ({clock})'),
  transitOf: bi('{min} min de deslocação', '{min} min of transit'),
  flyMin: bi('{min} min a voar', '{min} min flying'),
  barLabel: bi(
    '{flight}: {fly} a voar e {transit} de deslocação, {total} de {useful} úteis ({pct} %)',
    '{flight}: {fly} flying and {transit} of transit, {total} of {useful} usable ({pct} %)',
  ),
  barLabelNoTransit: bi(
    '{flight}: {total} de {useful} úteis ({pct} %)',
    '{flight}: {total} of {useful} usable ({pct} %)',
  ),
  total: bi('Total', 'Total'),
  setsN: bi('{n} conjuntos', '{n} sets'),
  setsOne: bi('1 conjunto', '1 set'),
  zonesReduced: bi('{n} zonas reduzidas', '{n} reduced zones'),
  zonesReducedOne: bi('1 zona reduzida', '1 reduced zone'),
  zonesNone: bi('nenhuma reduzida', 'none reduced'),
  // o número e a unidade juntos: no papel, se faltar largura, parte depois de «máx.»
  maxVlos: bi('máx. {m}\u00a0m', 'max. {m}\u00a0m'),
  sheetsShow: bi('Ver as fichas de campo das {n} bases', 'Show the field sheets of the {n} bases'),
  sheetsShowCal: bi(
    'Ver a ficha de campo do ponto de calibração',
    'Show the field sheet of the calibration point',
  ),
  sheetsShowWithCal: bi('Ver as {n} fichas de campo', 'Show the {n} field sheets'),
  sheetsShowOne: bi('Ver a ficha de campo da base {label}', 'Show the field sheet of base {label}'),
  sheetsHide: bi('Esconder as fichas de campo', 'Hide the field sheets'),
  sheetsHideOne: bi('Esconder a ficha de campo', 'Hide the field sheet'),
  sheetsHint: bi(
    'Inteiras, como na checklist de campo: os ficheiros, a vista da base e as baterias de cada base. Abertas, imprimem-se com o relatório.',
    'In full, as in the field checklist: each base’s files, view from the base and batteries. Open, they print with the report.',
  ),

  // GCPs e pontos de inspecção
  gcpsTitle: bi('GCPs', 'GCPs'),
  gcpsNote: bi('Coordenadas WGS84 (lat, lon)', 'WGS84 coordinates (lat, lon)'),
  inspectTitle: bi('Pontos de inspecção', 'Inspection points'),
  inspectNav: bi('Inspecção', 'Inspection'),
  inspectNote: bi('Esqueleto do relatório de campo', 'Field report skeleton'),
  inspectIdx: bi('N.º', 'No.'),
  inspectLabel: bi('Etiqueta', 'Label'),
  inspectCoords: bi('Lat, Lon', 'Lat, Lon'),
  inspectHeight: bi('Altura (m)', 'Height (m)'),
  inspectPhoto: bi('Foto prevista', 'Expected photo'),
  inspectYes: bi('sim', 'yes'),
  inspectNo: bi('não', 'no'),

  // segurança
  safetyTitle: bi('Segurança', 'Safety'),
  sTakeoff: bi('Altura de segurança na descolagem', 'Take-off safety height'),
  sHeights: bi('Alturas no KMZ', 'Heights in the KMZ'),
  rthAuto: bi('Automática: {range} m acima da descolagem', 'Automatic: {range} m above take-off'),
  rthAutoTable: bi(
    'Automática: {range} m acima da descolagem, a de cada voo na tabela «Voos por base»',
    'Automatic: {range} m above take-off, each flight’s in the “Flights by base” table',
  ),
  rthFixed: bi(
    '{range} m acima da descolagem, escrita pelo piloto, em todos os voos',
    '{range} m above take-off, typed by the pilot, on every flight',
  ),
  takeoffValue: bi(
    '{m} m de subida vertical antes da deslocação',
    '{m} m vertical climb before the transit',
  ),
  heightsTakeoff: bi('Relativas ao ponto de descolagem', 'Relative to the take-off point'),
  heightsBases: bi(
    'Relativas ao ponto de descolagem de cada base',
    'Relative to each base’s take-off point',
  ),

  // reprodutibilidade e incerteza
  reproTitle: bi('Reprodutibilidade e incerteza', 'Reproducibility and uncertainty'),
  reproNav: bi('Reprodutibilidade', 'Reproducibility'),
  rVersion: bi('Versão da aplicação', 'Application version'),
  rHash: bi('Impressão do projecto (SHA-256)', 'Project fingerprint (SHA-256)'),
  rPositioning: bi('Posicionamento', 'Positioning'),
  rAgl: bi('Altura AGL [pior, melhor]', 'AGL height [worst, best]'),
  rGsd: bi('GSD [pior, melhor]', 'GSD [worst, best]'),
  rOverlap: bi(
    'Sobreposição frontal / lateral [pior, melhor]',
    'Forward / side overlap [worst, best]',
  ),
  rBlur: bi('Arrastamento a 1/1000 · 1/500 s', 'Motion blur at 1/1000 · 1/500 s'),
  rDatum: bi('Datum vertical do relevo', 'Elevation vertical datum'),
  rPreflight: bi('Preflight', 'Preflight'),
  rPreflightOk: bi('sem bloqueios nem avisos', 'no blockers or warnings'),
  rNote: bi(
    'A impressão é o SHA-256 do ficheiro de projecto tal como se grava; com a mesma versão e a mesma impressão o plano regenera-se bit a bit.',
    'The fingerprint is the SHA-256 of the project file as saved; with the same version and fingerprint the plan regenerates bit for bit.',
  ),

  // assinaturas
  sigPilot: bi('Piloto responsável', 'Pilot in command'),
  sigSupervisor: bi('Supervisor técnico', 'Technical supervisor'),
  warning: bi(
    'Validar a missão no DJI Pilot 2 antes de voar.',
    'Validate the mission in DJI Pilot 2 before flying.',
  ),
}
