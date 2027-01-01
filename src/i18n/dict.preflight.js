/** Preflight: mensagens dos itens de src/mission/preflight.js (chave = preflight.<code>). */
import { MIN_WAYPOINT_DIST_M } from '../mission/limits/terrain.js'

export default {
  'preflight.title': { pt: 'Preflight', en: 'Preflight' },
  'app.exportBlockedHint': {
    pt: 'Exportação bloqueada. Consulte a lista em «Preflight», no cabeçalho.',
    en: 'Export blocked. See the list under “Preflight” in the header.',
  },
  'preflight.ok': { pt: 'Pronto a exportar', en: 'Ready to export' },
  'preflight.summary': {
    pt: '{b} {bw}, {w} {ww}',
    en: '{b} {bw}, {w} {ww}',
  },
  'preflight.word.blocker': { pt: 'bloqueio', en: 'blocker' },
  'preflight.word.blockers': { pt: 'bloqueios', en: 'blockers' },
  'preflight.word.warning': { pt: 'aviso', en: 'warning' },
  'preflight.word.warnings': { pt: 'avisos', en: 'warnings' },
  'preflight.word.note': { pt: 'nota', en: 'note' },
  'preflight.word.notes': { pt: 'notas', en: 'notes' },
  /* ---- A lista aberta (PreflightList) ---- */
  'preflight.close': { pt: 'Fechar o preflight', en: 'Close the preflight' },
  'preflight.section.block': { pt: 'Bloqueios', en: 'Blockers' },
  'preflight.section.warn': { pt: 'Avisos', en: 'Warnings' },
  'preflight.section.info': { pt: 'Notas', en: 'Notes' },
  'preflight.section.suggest': { pt: 'Sugestões', en: 'Suggestions' },
  'preflight.head.can': { pt: 'Pode exportar', en: 'Can export' },
  'preflight.head.cannot': { pt: 'Não pode exportar', en: 'Cannot export' },
  'preflight.head.clean': { pt: 'sem avisos', en: 'no warnings' },
  'preflight.head.rth': {
    pt: 'RTH a {rth} m, acima do limite de {cap} m',
    en: 'RTH at {rth} m, above the {cap} m limit',
  },
  'preflight.rows.flights': { pt: 'Ver voos', en: 'See flights' },
  'preflight.rows.bases': { pt: 'Ver bases', en: 'See bases' },
  /* ---- O que mudou, com o botão que o repõe (usePreflightChanges) ---- */
  'preflight.change.spacing': {
    pt: 'Espaçamento alterado para {s} m.',
    en: 'Spacing changed to {s} m.',
  },
  'preflight.change.flights': {
    pt: 'A missão passa de {from} para {to} voos.',
    en: 'The mission goes from {from} to {to} flights.',
  },
  'preflight.change.flightsOne': {
    pt: 'A missão passa de {from} voos para 1.',
    en: 'The mission goes from {from} flights to 1.',
  },
  'preflight.change.flightsSame': {
    pt: 'O número de voos não muda ({to}).',
    en: 'The number of flights does not change ({to}).',
  },
  'preflight.change.undo': { pt: 'Desfazer', en: 'Undo' },
  'preflight.change.wpml': {
    pt: 'Versão WPML alterada para {v}',
    en: 'WPML version changed to {v}',
  },
  'preflight.change.restore': { pt: 'Repor', en: 'Restore' },
  /* ---- Os botões dos itens (src/mission/preflightActions.js) ---- */
  'preflight.act.open': { pt: 'Abrir «{place}»', en: 'Open “{place}”' },
  'preflight.act.openIn': {
    pt: 'Abrir «{place}» no separador «{mode}»',
    en: 'Open “{place}” in the “{mode}” tab',
  },
  'preflight.act.goMode': {
    pt: 'Mudar para o separador «{mode}»',
    en: 'Switch to the “{mode}” tab',
  },
  'preflight.act.markBase': { pt: 'Marcar a base no mapa', en: 'Mark the base on the map' },
  'preflight.act.pickCalibration': {
    pt: 'Marcar no mapa',
    en: 'Mark on the map',
  },
  'preflight.act.calibrationFromPoint': {
    pt: 'Descolar do ponto de calibração',
    en: 'Take off from the calibration point',
  },
  'preflight.act.followTerrain': {
    pt: 'Ligar «Seguir o terreno»',
    en: 'Turn on “Follow the terrain”',
  },
  'preflight.act.unfollowTerrain': {
    pt: 'Desligar «Seguir o terreno»',
    en: 'Turn off “Follow the terrain”',
  },
  'preflight.act.blockSlack': {
    pt: 'Dividir com {pct} % de folga por voo ({n} voos, agora {now})',
    en: 'Split with {pct} % slack per flight ({n} flights, now {now})',
  },
  'preflight.act.blockSide': {
    pt: 'Dividir com blocos até {m} m ({n} voos, agora {now})',
    en: 'Split with blocks up to {m} m ({n} flights, now {now})',
  },
  'preflight.act.tightenLines': {
    pt: 'Reduzir o espaçamento para {s} m ({cost})',
    en: 'Reduce the spacing to {s} m ({cost})',
  },
  'preflight.act.coverMargin': {
    pt: 'Margem de {pct} % à volta da área ({cost})',
    en: '{pct} % margin around the area ({cost})',
  },
  'preflight.act.coverAngle': {
    pt: 'Linhas a {deg}° ({cost})',
    en: 'Lines at {deg}° ({cost})',
  },
  'preflight.act.useHeight': { pt: 'Usar {h} m de altura', en: 'Use a height of {h} m' },
  'preflight.act.zoneRadius': { pt: 'Usar {r} m', en: 'Use {r} m' },
  'preflight.act.zoneRadii': {
    pt: 'Usar o raio reduzido nas {n} bases',
    en: 'Use the reduced radius at all {n} bases',
  },
  'preflight.act.linkControl': {
    pt: 'usar linhas de controlo a cada {n} espaçamentos',
    en: 'use control lines every {n} spacings',
  },
  'preflight.act.linkCorners': {
    pt: 'troços de controlo nos cantos',
    en: 'control stretches at the corners',
  },
  'preflight.act.linkAnd': { pt: ' e ', en: ' and ' },
  'preflight.act.linkAngle': {
    pt: 'direcção das linhas a {deg}°',
    en: 'line direction at {deg}°',
  },
  'preflight.act.linkTime': { pt: '+{pct} % de tempo de voo', en: '+{pct} % flight time' },
  'preflight.act.linkNoTime': { pt: 'sem mais tempo de voo', en: 'no extra flight time' },
  'preflight.act.linkSearch': {
    pt: 'A procurar o que liga os voos…',
    en: 'Looking for what links the flights…',
  },
  'preflight.act.linkWarns': { pt: 'com aviso: {warns}', en: 'with a warning: {warns}' },
  'preflight.act.linkWarn.lines': { pt: 'poucas linhas', en: 'few lines' },
  'preflight.act.linkWarn.battery': {
    pt: 'voos acima do tempo útil da bateria',
    en: 'flights over the usable battery time',
  },
  'preflight.act.linkWarn.control': {
    pt: 'linhas com controlo a menos',
    en: 'lines short of control',
  },
  'preflight.act.linkWarn.short': {
    pt: 'linhas curtas ou troços compridos',
    en: 'short lines or long legs',
  },
  'preflight.act.linkWarn.crossing': {
    pt: 'cruzamentos a alturas diferentes',
    en: 'crossings at different heights',
  },
  'preflight.act.linkWarn.climb': {
    pt: 'subida ou descida acima do limite da aeronave',
    en: 'climb or descent over the aircraft limit',
  },
  'preflight.act.linkWarn.sight': {
    pt: 'voos para lá da distância VLOS',
    en: 'flights beyond the VLOS distance',
  },
  'preflight.act.linkWarn.view': {
    pt: 'voos em parte tapados pelo relevo',
    en: 'flights partly hidden by the terrain',
  },
  'preflight.act.linkWarn.radio': { pt: 'ligação rádio em risco', en: 'radio link at risk' },
  'preflight.act.linkWarn.clearance': {
    pt: 'altura ao solo fora do limite',
    en: 'height above ground outside the limit',
  },
  'preflight.act.linkWarn.return': {
    pt: 'regresso a meio do voo contra o relevo ou sem dados',
    en: 'mid-flight return into the terrain or without data',
  },
  'preflight.act.linkWarn.relief': {
    pt: 'desnível no sítio da descolagem',
    en: 'relief where you take off',
  },
  'preflight.act.linkWarn.zones': {
    pt: 'rota perto de uma zona a não sobrevoar',
    en: 'route close to a no-overflight zone',
  },
  'preflight.act.linkWarn.waypoints': { pt: 'muitos waypoints', en: 'many waypoints' },
  'preflight.act.linkWarn.oblique': {
    pt: 'linhas oblíquas às estruturas',
    en: 'lines oblique to the structures',
  },
  'preflight.act.linkWarn.reciprocal': {
    pt: 'linhas nos dois sentidos por verificar',
    en: 'two-way lines to be checked',
  },
  'preflight.act.restoreCells': {
    pt: 'Ligar todas as células',
    en: 'Re-enable all cells',
  },
  'preflight.act.splitBattery': {
    pt: 'Mudar a divisão para «Bateria»',
    en: 'Change the split to “Battery”',
  },
  'preflight.act.setWpml': {
    pt: 'Usar a versão WPML {v}',
    en: 'Use WPML version {v}',
  },
  'preflight.act.useSpacing': { pt: 'Usar {s} m', en: 'Use {s} m' },
  'preflight.act.changeHeight': { pt: 'Alterar altura', en: 'Change height' },
  'preflight.act.proposeBases': { pt: 'Propor bases', en: 'Propose bases' },
  'preflight.act.loadDsm': { pt: 'Carregar DSM', en: 'Load DSM' },
  'preflight.readyWarnings': {
    pt: 'Pode exportar. Leia os avisos antes de voar.',
    en: 'Ready to export. Read the warnings before flying.',
  },
  'preflight.readyClean': {
    pt: 'Pode exportar. Sem bloqueios nem avisos.',
    en: 'Ready to export. No blockers or warnings.',
  },
  'preflight.noPlanArea': {
    pt: 'sem plano: defina a área (cartão 2)',
    en: 'no plan: define the area (card 2)',
  },
  'preflight.noPlan': { pt: 'sem plano ainda', en: 'no plan yet' },
  'preflight.pillTitle': {
    pt: 'Verificação da missão antes de exportar',
    en: 'Mission check before exporting',
  },
  'preflight.no-plan': {
    pt: 'Não há plano de voo. Defina a área, o eixo, o pé da face ou o ponto de interesse.',
    en: 'There is no flight plan. Define the area, the axis, the foot of the face or the point of interest.',
  },
  'preflight.plan-error': {
    pt: 'O plano tem um erro: {error}',
    en: 'The plan has an error: {error}',
  },
  'preflight.cells-all-off': {
    pt: 'Todas as células estão desligadas. Ligue no mapa as que pretende voar.',
    en: 'All cells are disabled. Enable the ones you want to fly on the map.',
  },
  'preflight.cells-too-many': {
    pt: 'A divisão gera demasiadas células ({n}; o máximo é {max}). Aumente o lado do quadrado ou, em «Bateria», o tempo útil por voo ou o «Lado máx. (VLOS)».',
    en: 'The split creates too many cells ({n}; the maximum is {max}). Increase the square side or, in “Battery”, the usable time per flight or the “Max. side (VLOS)”.',
  },
  'preflight.cells-failed': {
    pt: 'Não foi possível dividir a área. Altere o lado do quadrado, a orientação ou o tempo útil, ou escolha outra divisão.',
    en: 'The area could not be split. Change the square side, the orientation or the usable time, or choose another split.',
  },
  'preflight.dense-plan': {
    pt: 'O plano não foi calculado porque teria cerca de {n} voos. Aumente o espaçamento, reduza a área ou calcule-o mesmo assim no aviso abaixo do cabeçalho.',
    en: 'The plan was not calculated because it would have about {n} flights. Increase the spacing, reduce the area, or calculate it anyway from the notice below the header.',
  },
  'preflight.photo-pass-unverified': {
    pt: 'O disparo por waypoint sem paragem ainda não foi testado em voo. Confirme o número de fotografias ou escolha «Paragem nos waypoints: Em todos».',
    en: 'Shooting at waypoints without stopping has not been flight-tested yet. Check the number of photos, or choose “Stop at waypoints: At every waypoint”.',
  },
  'preflight.terrain-not-loaded': {
    pt: 'O seguimento do terreno está ligado, mas falta carregar o relevo da área.',
    en: 'Terrain following is on, but the terrain for the area has not been loaded.',
  },
  'preflight.terrain-loading': {
    pt: 'A carregar o relevo. A exportação fica disponível quando terminar.',
    en: 'Loading the terrain. Export becomes available when it finishes.',
  },
  'preflight.terrain-download-error': {
    pt: 'Não há dados de relevo na rota. A aplicação volta a tentar automaticamente; também pode importar um MDT. Detalhe: {msg}',
    en: 'There is no terrain data along the route. The app retries automatically; you can also import a DTM. Details: {msg}',
  },
  'preflight.terrain-file-outside': {
    pt: 'O MDT importado não cobre toda a rota. Importe outro ficheiro ou use o relevo global (~30 m).',
    en: 'The imported DTM does not cover the whole route. Import another file or use the global terrain (~30 m).',
  },
  'preflight.terrain-file-error': {
    pt: 'Não foi possível usar o MDT importado. {msg}',
    en: 'The imported DTM could not be used. {msg}',
  },
  'preflight.terrain-missing': {
    pt: 'Não há dados de relevo na rota. Descarregue o relevo global ou importe um MDT.',
    en: 'There is no terrain data along the route. Download the global terrain or import a DTM.',
  },
  'preflight.terrain-error': {
    pt: 'Erro no seguimento do terreno: {msg}',
    en: 'Terrain following error: {msg}',
  },
  'preflight.too-many-waypoints': {
    pt: 'A rota tem {n} waypoints e o limite é {max}. Divida a missão.',
    en: 'The route has {n} waypoints and the limit is {max}. Split the mission.',
  },
  'preflight.waypoints-many': {
    pt: 'A rota tem {n} waypoints e pode demorar a abrir no Pilot 2. Considere dividir a missão.',
    en: 'The route has {n} waypoints and may be slow to open in Pilot 2. Consider splitting the mission.',
  },
  'preflight.speed-above-documented': {
    pt: 'A velocidade de {v} m/s excede os {max} m/s previstos na especificação WPML e pode ser reduzida pelo Pilot 2. Confirme-a no comando.',
    en: 'The speed of {v} m/s exceeds the {max} m/s in the WPML specification and Pilot 2 may reduce it. Check it on the controller.',
  },
  'preflight.agl-cap': {
    pt: 'A rota chega a {worst} m acima do solo e o máximo para este sensor é {cap} m. Reduza a altura de voo ou escolha outro sensor.',
    en: 'The route reaches {worst} m above ground and the maximum for this sensor is {cap} m. Lower the flight height or choose another sensor.',
  },
  'preflight.shutter': {
    pt: 'A câmara não consegue disparar a esta velocidade: são necessários {min} s entre fotografias e a missão pede {s} s. Reduza a velocidade para {vmax} m/s; a {v} m/s, a sobreposição frontal é de {pct} %.',
    en: 'The camera cannot shoot at this speed: it needs {min} s between photos and the mission asks for {s} s. Reduce the speed to {vmax} m/s; at {v} m/s the forward overlap is {pct} %.',
  },
  'preflight.shutter-step': {
    pt: 'A câmara não consegue disparar a esta velocidade: são necessários {min} s entre fotografias e a missão pede {s} s. Reduza a velocidade para {vmax} m/s; a {v} m/s, há uma fotografia a cada {m} m.',
    en: 'The camera cannot shoot at this speed: it needs {min} s between photos and the mission asks for {s} s. Reduce the speed to {vmax} m/s; at {v} m/s there is one photo every {m} m.',
  },
  'preflight.shutter-min': {
    pt: 'A câmara precisa de {min} s entre fotografias e a missão pede {s} s, mesmo à velocidade mínima ({v} m/s). A sobreposição frontal será de {pct} %, com {m} m entre fotografias. Aumente a altura ou reduza a sobreposição.',
    en: 'The camera needs {min} s between photos and the mission asks for {s} s, even at the minimum speed ({v} m/s). The forward overlap will be {pct} %, with {m} m between photos. Increase the height or reduce the overlap.',
  },
  'preflight.shutter-min-step': {
    pt: 'A câmara precisa de {min} s entre fotografias e a missão pede {s} s, mesmo à velocidade mínima ({v} m/s). Haverá uma fotografia a cada {m} m. Reduza a sobreposição.',
    en: 'The camera needs {min} s between photos and the mission asks for {s} s, even at the minimum speed ({v} m/s). There will be one photo every {m} m. Reduce the overlap.',
  },
  'preflight.shutter-short-line': {
    pt: 'Podem faltar fotografias em {n} linhas curtas entre zonas a não sobrevoar: a missão pede {s} s entre fotografias e a câmara precisa de {min} s. Reduza a velocidade ou pare em cada fotografia.',
    en: 'Photos may be missing on {n} short lines between no-overflight zones: the mission asks for {s} s between photos and the camera needs {min} s. Reduce the speed or stop at each photo.',
  },
  'preflight.shutter-short-lineOne': {
    pt: 'Podem faltar fotografias em {n} linha curta entre zonas a não sobrevoar: a missão pede {s} s entre fotografias e a câmara precisa de {min} s. Reduza a velocidade ou pare em cada fotografia.',
    en: 'Photos may be missing on {n} short line between no-overflight zones: the mission asks for {s} s between photos and the camera needs {min} s. Reduce the speed or stop at each photo.',
  },
  'preflight.speed-lowered': {
    pt: 'Velocidade reduzida de {asked} para {v} m/s, porque a câmara precisa de {min} s entre fotografias.',
    en: 'Speed reduced from {asked} to {v} m/s, because the camera needs {min} s between photos.',
  },
  'preflight.battery': {
    pt: 'O voo dura {min} min e excede o tempo útil da bateria ({usable} min). Divida a missão.',
    en: 'The flight takes {min} min and exceeds the usable battery time ({usable} min). Split the mission.',
  },
  // um círculo não se parte: um voo só passa o tempo útil com um círculo inteiro
  'preflight.battery-circular': {
    pt: 'Um dos voos dura {min} min e excede o tempo útil da bateria ({usable} min). Reduza o raio, aumente a velocidade ou aproxime a base.',
    en: 'One of the flights takes {min} min and exceeds the usable battery time ({usable} min). Reduce the radius, increase the speed or move the base closer.',
  },
  'preflight.battery-face': {
    pt: 'O voo dura {min} min e excede o tempo útil da bateria ({usable} min). Divida a face em troços, um por missão, ou aumente o afastamento ou a velocidade.',
    en: 'The flight takes {min} min and exceeds the usable battery time ({usable} min). Split the face into sections, one per mission, or increase the standoff or the speed.',
  },
  'preflight.battery-orbit': {
    pt: 'A órbita dura {min} min e excede o tempo útil da bateria ({usable} min). Reduza os níveis ou aumente a velocidade. Com fotografias e vários níveis, pode usar «Exportar um KMZ por nível (ZIP)».',
    en: 'The orbit takes {min} min and exceeds the usable battery time ({usable} min). Reduce the levels or increase the speed. With photos and several levels, you can use “Export one KMZ per level (ZIP)”.',
  },
  'preflight.battery-orbit-level': {
    pt: 'A órbita dura {min} min e excede o tempo útil da bateria ({usable} min). Exportar um KMZ por nível não resolve: o nível {level} dura {levelMin} min. Aproxime a base, reduza o raio ou aumente a velocidade.',
    en: 'The orbit takes {min} min and exceeds the usable battery time ({usable} min). Exporting one KMZ per level does not solve it: level {level} takes {levelMin} min. Move the base closer, reduce the radius or increase the speed.',
  },
  'preflight.battery-block': {
    pt: 'O voo {flight} dura {min} min e excede o tempo útil da bateria ({usable} min). Divida a missão em mais voos ou aumente a velocidade.',
    en: 'Flight {flight} takes {min} min and exceeds the usable battery time ({usable} min). Split the mission into more flights or increase the speed.',
  },
  'preflight.battery-block-grid': {
    pt: 'O voo {flight} dura {min} min e excede o tempo útil da bateria ({usable} min). Na grelha de blocos, cada célula é um voo: use células mais pequenas, ou só o contorno da área com a divisão «Bateria». Também pode aumentar a velocidade.',
    en: 'Flight {flight} takes {min} min and exceeds the usable battery time ({usable} min). In the block grid each cell is a flight: use smaller cells, or only the area outline with the “Battery” split. You can also increase the speed.',
  },
  'preflight.battery-block-base': {
    pt: 'O voo {flight} (bloco {id}) dura {min} min, dos quais {transit} min em deslocação à base {base}, e excede o tempo útil da bateria ({usable} min). Aproxime a base ou reduza o bloco.',
    en: 'Flight {flight} (block {id}) takes {min} min, {transit} min of it travelling to and from base {base}, and exceeds the usable battery time ({usable} min). Move the base closer or reduce the block.',
  },
  'preflight.battery-slack-auto': {
    pt: 'Folga por voo ajustada de {asked} % para {pct} %, para todos os voos caberem na bateria. A missão fica com {n} voos; com {asked} % seriam {before}.',
    en: 'Slack per flight adjusted from {asked} % to {pct} % so that every flight fits in the battery. The mission has {n} flights; with {asked} % it would have {before}.',
  },
  'preflight.battery-side-auto': {
    pt: 'Lado máximo dos blocos ajustado para {m} m, para todos os voos caberem na bateria. A missão fica com {n} voos; sem o ajuste seriam {before}.',
    en: 'Maximum block side adjusted to {m} m so that every flight fits in the battery. The mission has {n} flights; without the change it would have {before}.',
  },
  'preflight.block-base-unreachable': {
    pt: 'A base {base} está demasiado longe do bloco {id} (voo {flight}): a deslocação demora {min} min e a bateria tem {usable} min úteis. Escolha outra base.',
    en: 'Base {base} is too far from block {id} (flight {flight}): travel takes {min} min and the battery has {usable} usable min. Choose another base.',
  },
  'preflight.block-vlos': {
    pt: 'O voo {flight} (bloco {id}) excede a distância VLOS: chega a {m} m da base {base} e o limite definido para a aeronave é {vlos} m. Na categoria aberta, a aeronave tem de estar sempre à vista.',
    en: 'Flight {flight} (block {id}) exceeds the VLOS range: it reaches {m} m from base {base} and the limit set for the aircraft is {vlos} m. In the Open category the aircraft must always be in sight.',
  },
  'preflight.block-vlos-split': {
    pt: 'O voo {flight} (bloco {id}) é maior do que a distância VLOS: chega a {m} m da base {base} e, mesmo com a base no centro, excede os {vlos} m. Mude a divisão para voos mais pequenos.',
    en: 'Flight {flight} (block {id}) is larger than the VLOS range: it reaches {m} m from base {base} and, even with the base at its centre, exceeds {vlos} m. Change the split to get smaller flights.',
  },
  'preflight.block-vlos-split-grid': {
    pt: 'O voo {flight} (bloco {id}) é maior do que a distância VLOS: chega a {m} m da base {base} e, mesmo com a base no centro, excede os {vlos} m. Na grelha de blocos, cada célula é um voo: use células mais pequenas, ou só o contorno da área com a divisão «Bateria».',
    en: 'Flight {flight} (block {id}) is larger than the VLOS range: it reaches {m} m from base {base} and, even with the base at its centre, exceeds {vlos} m. In the block grid each cell is a flight: use smaller cells, or only the area outline with the “Battery” split.',
  },
  'preflight.block-vlos-detour': {
    pt: 'O voo {flight} (bloco {id}) excede a distância VLOS ao contornar uma zona a não sobrevoar: chega a {m} m da base {base} e o limite é {vlos} m. Mude a base ou reduza a distância à zona.',
    en: 'Flight {flight} (block {id}) exceeds the VLOS range when going around a no-overflight zone: it reaches {m} m from base {base} and the limit is {vlos} m. Move the base or reduce the distance to the zone.',
  },
  'preflight.block-vlos-zone': {
    pt: 'Para o voo {flight} (bloco {id}) não exceder a distância VLOS ({vlos} m), descole a menos de {r} m da base {base}, e não dos {req} m pedidos. No pior caso, o voo chega a {m} m.',
    en: 'To keep flight {flight} (block {id}) within the VLOS range ({vlos} m), take off less than {r} m from base {base}, not the requested {req} m. In the worst case the flight reaches {m} m.',
  },
  'preflight.block-viewshed': {
    pt: 'O relevo tapa {pct} % do voo {flight}: há um obstáculo a cerca de {m} m da base {base}. Escolha uma base com melhor visibilidade ou confirme no local.',
    en: 'The terrain hides {pct} % of flight {flight}: there is an obstacle about {m} m from base {base}. Choose a base with a better view or check on site.',
  },
  'preflight.block-viewshed-minor': {
    pt: 'O relevo tapa {pct} % do voo {flight}: há um obstáculo a cerca de {m} m da base {base}.',
    en: 'The terrain hides {pct} % of flight {flight}: there is an obstacle about {m} m from base {base}.',
  },
  'preflight.block-radio': {
    pt: 'O relevo pode enfraquecer o sinal de rádio em {pct} % do voo {flight}, a cerca de {m} m da base {base}. Escolha uma base mais alta ou confirme no local.',
    en: 'The terrain may weaken the radio link on {pct} % of flight {flight}, at about {m} m from base {base}. Choose a higher base or check on site.',
  },
  'preflight.block-radio-minor': {
    pt: 'O relevo pode enfraquecer o sinal de rádio em {pct} % do voo {flight}, a cerca de {m} m da base {base}.',
    en: 'The terrain may weaken the radio link on {pct} % of flight {flight}, at about {m} m from base {base}.',
  },
  'preflight.block-no-base': {
    pt: 'O voo {flight} (bloco {id}) não tem base. Sem ela, não é possível verificar as alturas nem a deslocação.',
    en: 'Flight {flight} (block {id}) has no base. Without one, the heights and the travel cannot be checked.',
  },
  'preflight.base-zone-no-terrain': {
    pt: 'Não há dados de relevo na base {base}. As alturas dos voos {flights} usam a cota mínima de cada bloco como referência. Mova a base ou carregue o relevo em falta.',
    en: 'There is no terrain data at base {base}. The heights of flights {flights} use the lowest elevation of each block as reference. Move the base or load the missing terrain.',
  },
  'preflight.base-zone-reduced': {
    pt: 'Descole a menos de {r} m da base {base}, e não dos {req} m pedidos: há {relief} m de desnível a {at} m do ponto.',
    en: 'Take off less than {r} m from base {base}, not the requested {req} m: the ground changes by {relief} m at {at} m from the point.',
  },
  'preflight.base-zone-drop': {
    pt: 'Na base {base}, a zona de descolagem fica reduzida a {r} m (pedidos {req} m): há {relief} m de desnível a {at} m do ponto e, mais longe, o voo poderia ficar {drop} m mais baixo. Reduza o «Raio da zona» para {r} m ou mova a base para um local plano.',
    en: 'At base {base}, the take-off zone is reduced to {r} m ({req} m requested): the ground changes by {relief} m at {at} m from the point and, farther away, the flight could be {drop} m lower. Reduce the “Zone radius” to {r} m or move the base to flat ground.',
  },
  'preflight.base-zone-zero': {
    pt: 'Descole exactamente na base {base}: há {relief} m de desnível a {at} m do ponto e, a {req} m, o voo poderia ficar {drop} m mais baixo. Em alternativa, mova a base para um local plano.',
    en: 'Take off exactly at base {base}: the ground changes by {relief} m at {at} m from the point and, at {req} m, the flight could be {drop} m lower. Alternatively, move the base to flat ground.',
  },
  'preflight.route-vlos': {
    pt: 'A rota excede a distância VLOS: chega a {m} m da base e o limite definido para a aeronave é {vlos} m. Mova a base ou divida a área. Na categoria aberta, a aeronave tem de estar sempre à vista.',
    en: 'The route exceeds the VLOS range: it reaches {m} m from the base and the limit set for the aircraft is {vlos} m. Move the base or split the area. In the Open category the aircraft must always be in sight.',
  },
  'preflight.route-vlos-corridor': {
    pt: 'O corredor excede a distância VLOS: um voo chega a {m} m da base e o limite definido para a aeronave é {vlos} m. Mova a base, marque outra ao longo do eixo com a divisão «Por bateria» ou reparta o corredor por vários projectos. Na categoria aberta, a aeronave tem de estar sempre à vista.',
    en: 'The corridor exceeds the VLOS range: a flight reaches {m} m from the base and the limit set for the aircraft is {vlos} m. Move the base, mark another one along the axis with the “By battery” split or divide the corridor into several projects. In the Open category the aircraft must always be in sight.',
  },
  'preflight.route-vlos-circular': {
    pt: 'A rota excede a distância VLOS: chega a {m} m da base e o limite definido para a aeronave é {vlos} m. Mova a base ou reparta a área por vários projectos. Na categoria aberta, a aeronave tem de estar sempre à vista.',
    en: 'The route exceeds the VLOS range: it reaches {m} m from the base and the limit set for the aircraft is {vlos} m. Move the base or divide the area into several projects. In the Open category the aircraft must always be in sight.',
  },
  'preflight.route-vlos-face-near': {
    pt: 'O voo da face excede a distância VLOS: chega a {m} m da base {base}, a mais próxima, e o limite definido para a aeronave é {vlos} m. Marque uma base mais perto e escolha-a como descolagem, ou divida a face em troços, um por missão. Na categoria aberta, a aeronave tem de estar sempre à vista.',
    en: 'The face flight exceeds the VLOS range: it reaches {m} m from base {base}, the nearest one, and the limit set for the aircraft is {vlos} m. Mark a closer base and choose it as the take-off point, or split the face into sections, one per mission. In the Open category the aircraft must always be in sight.',
  },
  'preflight.route-vlos-orbit-near': {
    pt: 'A órbita excede a distância VLOS: chega a {m} m da base {base}, a mais próxima, e o limite definido para a aeronave é {vlos} m. Marque uma base mais perto e escolha-a como descolagem, ou reduza o raio. Na categoria aberta, a aeronave tem de estar sempre à vista.',
    en: 'The orbit exceeds the VLOS range: it reaches {m} m from base {base}, the nearest one, and the limit set for the aircraft is {vlos} m. Mark a closer base and choose it as the take-off point, or reduce the radius. In the Open category the aircraft must always be in sight.',
  },
  'preflight.route-vlos-split': {
    pt: 'A rota excede a distância VLOS: chega a {m} m da base e, mesmo com a base no centro, chegaria a {centre} m (o limite é {vlos} m). Divida a área em voos.',
    en: 'The route exceeds the VLOS range: it reaches {m} m from the base and, even with the base at its centre, would reach {centre} m (the limit is {vlos} m). Split the area into flights.',
  },
  'preflight.route-vlos-face': {
    pt: 'O voo da face excede a distância VLOS: chega a {m} m da base e o limite definido para a aeronave é {vlos} m. Mova a base, escolha outra ou divida a face em troços, um por missão. Na categoria aberta, a aeronave tem de estar sempre à vista.',
    en: 'The face flight exceeds the VLOS range: it reaches {m} m from the base and the limit set for the aircraft is {vlos} m. Move the base, choose another one or split the face into sections, one per mission. In the Open category the aircraft must always be in sight.',
  },
  'preflight.route-vlos-orbit': {
    pt: 'A órbita excede a distância VLOS: chega a {m} m da base e o limite definido para a aeronave é {vlos} m. Mova a base, escolha outra ou reduza o raio. Na categoria aberta, a aeronave tem de estar sempre à vista.',
    en: 'The orbit exceeds the VLOS range: it reaches {m} m from the base and the limit set for the aircraft is {vlos} m. Move the base, choose another one or reduce the radius. In the Open category the aircraft must always be in sight.',
  },
  'preflight.terrain-doubt-offset': {
    pt: 'As cotas do MDT importado (cerca de {own} m) não coincidem com as do relevo global (cerca de {global} m). Confirme a unidade e a escala do ficheiro.',
    en: 'The elevations in the imported DTM (about {own} m) do not match the global terrain (about {global} m). Check the unit and scale of the file.',
  },
  'preflight.terrain-doubt-relief': {
    pt: 'O desnível do MDT importado é {ratio} vezes o do relevo global. Confirme a unidade e a escala do ficheiro.',
    en: 'The height range of the imported DTM is {ratio} times that of the global terrain. Check the unit and scale of the file.',
  },
  'preflight.terrain-doubt-range': {
    pt: 'O MDT importado tem cotas de {min} a {max} m, improváveis neste local. Confirme a unidade e a escala do ficheiro.',
    en: 'The imported DTM has elevations from {min} to {max} m, unlikely at this location. Check the unit and scale of the file.',
  },
  'preflight.terrain-datum-ellipsoidal': {
    pt: 'O MDT usa alturas elipsoidais ({model}). A missão não é afectada, mas as cotas não são comparáveis com as de fontes ortométricas.',
    en: 'The DTM uses ellipsoidal heights ({model}). The mission is not affected, but its elevations cannot be compared with orthometric sources.',
  },
  'preflight.overlap-uncertain': {
    pt: 'Com a incerteza do posicionamento {mode} e do relevo, a sobreposição pode descer para {front} % frontal e {side} % lateral. O mínimo recomendado é 60 % e 50 %.',
    en: 'With the uncertainty of {mode} positioning and of the terrain, the overlap may drop to {front} % front and {side} % side. The recommended minimum is 60 % and 50 %.',
  },
  'preflight.blur': {
    pt: 'A esta velocidade, as fotografias podem ficar arrastadas: {px} px ({cm} cm) a 1/500 s. Reduza a velocidade ou o tempo de exposição.',
    en: 'At this speed the photos may be blurred: {px} px ({cm} cm) at 1/500 s. Reduce the speed or the exposure time.',
  },
  'preflight.route-duplicate-waypoint': {
    pt: `A rota tem {n} pares de waypoints a menos de ${MIN_WAYPOINT_DIST_M} m; a aeronave pode ignorar um deles. O primeiro está no voo {flight} ({lat}, {lon}). Aumente o espaçamento ou o intervalo entre fotografias, ou dispare por distância.`,
    en: `The route has {n} pairs of waypoints less than ${MIN_WAYPOINT_DIST_M} m apart; the aircraft may skip one of them. The first is in flight {flight} ({lat}, {lon}). Increase the spacing or the photo interval, or shoot by distance.`,
  },
  'preflight.route-duplicate-waypointOne': {
    pt: `A rota tem {n} par de waypoints a menos de ${MIN_WAYPOINT_DIST_M} m; a aeronave pode ignorar um deles. O primeiro está no voo {flight} ({lat}, {lon}). Aumente o espaçamento ou o intervalo entre fotografias, ou dispare por distância.`,
    en: `The route has {n} pair of waypoints less than ${MIN_WAYPOINT_DIST_M} m apart; the aircraft may skip one of them. The first is in flight {flight} ({lat}, {lon}). Increase the spacing or the photo interval, or shoot by distance.`,
  },
  'preflight.route-duplicate-waypoint-corridor': {
    pt: `A rota tem {n} pares de waypoints a menos de ${MIN_WAYPOINT_DIST_M} m; a aeronave pode ignorar um deles. O primeiro está no voo {flight} ({lat}, {lon}). Aumente o intervalo entre fotografias, dispare por distância ou afaste os vértices do eixo.`,
    en: `The route has {n} pairs of waypoints less than ${MIN_WAYPOINT_DIST_M} m apart; the aircraft may skip one of them. The first is in flight {flight} ({lat}, {lon}). Increase the photo interval, shoot by distance or move the axis vertices apart.`,
  },
  'preflight.route-duplicate-waypoint-corridorOne': {
    pt: `A rota tem {n} par de waypoints a menos de ${MIN_WAYPOINT_DIST_M} m; a aeronave pode ignorar um deles. O primeiro está no voo {flight} ({lat}, {lon}). Aumente o intervalo entre fotografias, dispare por distância ou afaste os vértices do eixo.`,
    en: `The route has {n} pair of waypoints less than ${MIN_WAYPOINT_DIST_M} m apart; the aircraft may skip one of them. The first is in flight {flight} ({lat}, {lon}). Increase the photo interval, shoot by distance or move the axis vertices apart.`,
  },
  'preflight.route-duplicate-waypoint-circular': {
    pt: `A rota tem {n} pares de waypoints a menos de ${MIN_WAYPOINT_DIST_M} m; a aeronave pode ignorar um deles. O primeiro está no voo {flight} ({lat}, {lon}). Aumente o raio ou reduza a sobreposição.`,
    en: `The route has {n} pairs of waypoints less than ${MIN_WAYPOINT_DIST_M} m apart; the aircraft may skip one of them. The first is in flight {flight} ({lat}, {lon}). Increase the radius or reduce the overlap.`,
  },
  'preflight.route-duplicate-waypoint-circularOne': {
    pt: `A rota tem {n} par de waypoints a menos de ${MIN_WAYPOINT_DIST_M} m; a aeronave pode ignorar um deles. O primeiro está no voo {flight} ({lat}, {lon}). Aumente o raio ou reduza a sobreposição.`,
    en: `The route has {n} pair of waypoints less than ${MIN_WAYPOINT_DIST_M} m apart; the aircraft may skip one of them. The first is in flight {flight} ({lat}, {lon}). Increase the radius or reduce the overlap.`,
  },
  'preflight.route-duplicate-waypoint-face': {
    pt: `A rota tem {n} pares de waypoints a menos de ${MIN_WAYPOINT_DIST_M} m; a aeronave pode ignorar um deles. O primeiro está no voo {flight} ({lat}, {lon}). Reduza a sobreposição ou aumente a distância à face.`,
    en: `The route has {n} pairs of waypoints less than ${MIN_WAYPOINT_DIST_M} m apart; the aircraft may skip one of them. The first is in flight {flight} ({lat}, {lon}). Reduce the overlap or increase the distance to the face.`,
  },
  'preflight.route-duplicate-waypoint-faceOne': {
    pt: `A rota tem {n} par de waypoints a menos de ${MIN_WAYPOINT_DIST_M} m; a aeronave pode ignorar um deles. O primeiro está no voo {flight} ({lat}, {lon}). Reduza a sobreposição ou aumente a distância à face.`,
    en: `The route has {n} pair of waypoints less than ${MIN_WAYPOINT_DIST_M} m apart; the aircraft may skip one of them. The first is in flight {flight} ({lat}, {lon}). Reduce the overlap or increase the distance to the face.`,
  },
  'preflight.route-duplicate-waypoint-orbit': {
    pt: `A rota tem {n} pares de waypoints a menos de ${MIN_WAYPOINT_DIST_M} m; a aeronave pode ignorar um deles. O primeiro está no voo {flight} ({lat}, {lon}). Aumente o raio, reduza a sobreposição ou grave em vídeo.`,
    en: `The route has {n} pairs of waypoints less than ${MIN_WAYPOINT_DIST_M} m apart; the aircraft may skip one of them. The first is in flight {flight} ({lat}, {lon}). Increase the radius, reduce the overlap or record video.`,
  },
  'preflight.route-duplicate-waypoint-orbitOne': {
    pt: `A rota tem {n} par de waypoints a menos de ${MIN_WAYPOINT_DIST_M} m; a aeronave pode ignorar um deles. O primeiro está no voo {flight} ({lat}, {lon}). Aumente o raio, reduza a sobreposição ou grave em vídeo.`,
    en: `The route has {n} pair of waypoints less than ${MIN_WAYPOINT_DIST_M} m apart; the aircraft may skip one of them. The first is in flight {flight} ({lat}, {lon}). Increase the radius, reduce the overlap or record video.`,
  },
  'preflight.route-climb-rate': {
    pt: 'O voo {flight} exige uma subida de {rate} m/s, superior à máxima da aeronave, em {n} segmentos. O primeiro está em {lat}, {lon}. Reduza a velocidade ou a tolerância vertical.',
    en: 'Flight {flight} requires a climb of {rate} m/s, above the aircraft’s maximum, on {n} segments. The first is at {lat}, {lon}. Reduce the speed or the vertical tolerance.',
  },
  'preflight.route-climb-rateOne': {
    pt: 'O voo {flight} exige uma subida de {rate} m/s, superior à máxima da aeronave, em {n} segmento. O primeiro está em {lat}, {lon}. Reduza a velocidade ou a tolerância vertical.',
    en: 'Flight {flight} requires a climb of {rate} m/s, above the aircraft’s maximum, on {n} segment. The first is at {lat}, {lon}. Reduce the speed or the vertical tolerance.',
  },
  'preflight.route-climb-rate-face': {
    pt: 'A mudança de passagem exige uma subida de {rate} m/s, superior à máxima da aeronave, em {n} segmentos. O primeiro está em {lat}, {lon}. Reduza a velocidade.',
    en: 'Changing pass requires a climb of {rate} m/s, above the aircraft’s maximum, on {n} segments. The first is at {lat}, {lon}. Reduce the speed.',
  },
  'preflight.route-climb-rate-faceOne': {
    pt: 'A mudança de passagem exige uma subida de {rate} m/s, superior à máxima da aeronave, em {n} segmento. O primeiro está em {lat}, {lon}. Reduza a velocidade.',
    en: 'Changing pass requires a climb of {rate} m/s, above the aircraft’s maximum, on {n} segment. The first is at {lat}, {lon}. Reduce the speed.',
  },
  'preflight.route-climb-rate-orbit': {
    pt: 'A mudança de nível exige uma subida de {rate} m/s, superior à máxima da aeronave, em {n} segmentos. O primeiro está em {lat}, {lon}. Reduza a velocidade ou a altura entre níveis.',
    en: 'Changing level requires a climb of {rate} m/s, above the aircraft’s maximum, on {n} segments. The first is at {lat}, {lon}. Reduce the speed or the height between levels.',
  },
  'preflight.route-climb-rate-orbitOne': {
    pt: 'A mudança de nível exige uma subida de {rate} m/s, superior à máxima da aeronave, em {n} segmento. O primeiro está em {lat}, {lon}. Reduza a velocidade ou a altura entre níveis.',
    en: 'Changing level requires a climb of {rate} m/s, above the aircraft’s maximum, on {n} segment. The first is at {lat}, {lon}. Reduce the speed or the height between levels.',
  },
  'preflight.route-descent-rate': {
    pt: 'O voo {flight} exige uma descida de {rate} m/s, superior à máxima da aeronave, em {n} segmentos. O primeiro está em {lat}, {lon}. A aeronave passará mais alto do que o planeado. Reduza a velocidade.',
    en: 'Flight {flight} requires a descent of {rate} m/s, above the aircraft’s maximum, on {n} segments. The first is at {lat}, {lon}. The aircraft will pass higher than planned. Reduce the speed.',
  },
  'preflight.route-descent-rateOne': {
    pt: 'O voo {flight} exige uma descida de {rate} m/s, superior à máxima da aeronave, em {n} segmento. O primeiro está em {lat}, {lon}. A aeronave passará mais alto do que o planeado. Reduza a velocidade.',
    en: 'Flight {flight} requires a descent of {rate} m/s, above the aircraft’s maximum, on {n} segment. The first is at {lat}, {lon}. The aircraft will pass higher than planned. Reduce the speed.',
  },
  'preflight.route-long-segment': {
    pt: 'O voo {flight} tem um segmento de {km} km, a partir de {lat}, {lon}. Confirme que o percurso é seguro à altura de deslocação.',
    en: 'Flight {flight} has a {km} km segment, starting at {lat}, {lon}. Check that the path is safe at the travel height.',
  },
  'preflight.base-far': {
    pt: 'A base está a {km} km da área. Confirme que é este o local de descolagem.',
    en: 'The base is {km} km from the area. Check that this is the take-off site.',
  },
  'preflight.base-unreachable': {
    pt: 'A base está a {km} km da área: a deslocação demora {min} min e a bateria tem {usable} min úteis. Aproxime a base.',
    en: 'The base is {km} km from the area: travel takes {min} min and the battery has {usable} usable min. Move the base closer.',
  },
  'preflight.base-no-terrain': {
    pt: 'Não há dados de relevo na base. As alturas usam a cota mínima da área ({elev} m) como referência. Mova a base ou carregue o relevo em falta.',
    en: 'There is no terrain data at the base. The heights use the lowest elevation of the area ({elev} m) as reference. Move the base or load the missing terrain.',
  },
  'preflight.no-base-relief': {
    pt: 'Marque a base: o terreno dos voos e entre eles tem {relief} m de desnível, e as alturas estão calculadas para uma descolagem a {elev} m, a cota mínima debaixo dos voos. Não descole abaixo de {elev} m: voaria mais baixo do que o planeado. Se descolar mais alto, voa mais alto.',
    en: 'Mark the base: the terrain under and between the flights has {relief} m of relief, and the heights are calculated for a take-off at {elev} m, the lowest elevation under the flights. Do not take off below {elev} m: you would fly lower than planned. Taking off higher means flying higher.',
  },
  'preflight.terrain-collision': {
    pt: 'A rota colide com o terreno: passa {m} m abaixo do solo no pior ponto. Aumente a altura de voo ou ligue «Seguir o terreno».',
    en: 'The route collides with the terrain: it passes {m} m below ground at the worst point. Increase the flight height or turn on “Follow the terrain”.',
  },
  'preflight.clearance-low': {
    pt: 'A rota passa a {m} m do solo; o mínimo recomendado é 15 m. Aumente a altura de voo ou ligue «Seguir o terreno».',
    en: 'The route passes {m} m above ground; the recommended minimum is 15 m. Increase the flight height or turn on “Follow the terrain”.',
  },
  // a face e a órbita não têm altura de voo nem «Seguir o terreno» (#171)
  'preflight.terrain-collision-face': {
    pt: 'A rota colide com o terreno: passa {m} m abaixo do solo no pior ponto. Aumente o «Afastamento» ou, com uma só passagem, a «Altura da face». Se o pé da face tiver desnível, comece a desenhá-lo pela extremidade mais alta.',
    en: 'The route collides with the terrain: it passes {m} m below ground at the worst point. Increase the “Standoff” or, with a single pass, the “Face height”. If the foot of the face is not level, start drawing it from the higher end.',
  },
  'preflight.terrain-collision-orbit': {
    pt: 'A rota colide com o terreno: passa {m} m abaixo do solo no pior ponto. Aumente o «Primeiro nível» da órbita.',
    en: 'The route collides with the terrain: it passes {m} m below ground at the worst point. Raise the “First level” of the orbit.',
  },
  'preflight.clearance-low-follow': {
    pt: 'A rota passa a {m} m do solo; o mínimo recomendado é 15 m. Aumente a altura de voo.',
    en: 'The route passes {m} m above ground; the recommended minimum is 15 m. Increase the flight height.',
  },
  'preflight.clearance-low-mag': {
    pt: 'A rota passa a {m} m do solo, abaixo dos {h} m definidos com {tol} m de tolerância. Veja o ponto no perfil de elevação e, se necessário, aumente a altura de voo.',
    en: 'The route passes {m} m above ground, below the {h} m set with {tol} m of tolerance. Check the point on the elevation profile and increase the flight height if needed.',
  },
  'preflight.clearance-low-face': {
    pt: 'A rota passa a {m} m do solo; o mínimo recomendado é 15 m. Aumente o «Afastamento» ou, com uma só passagem, a «Altura da face». Se o pé da face tiver desnível, comece a desenhá-lo pela extremidade mais alta.',
    en: 'The route passes {m} m above ground; the recommended minimum is 15 m. Increase the “Standoff” or, with a single pass, the “Face height”. If the foot of the face is not level, start drawing it from the higher end.',
  },
  'preflight.clearance-low-orbit': {
    pt: 'A rota passa a {m} m do solo; o mínimo recomendado é 15 m. Aumente o «Primeiro nível» da órbita.',
    en: 'The route passes {m} m above ground; the recommended minimum is 15 m. Raise the “First level” of the orbit.',
  },
  'preflight.terrain-holes': {
    pt: 'Faltam dados de relevo em {n} de {total} pontos da rota ({pct} %), o primeiro em {lat}, {lon}. Não é possível garantir a altura ao solo. Carregue de novo o relevo ou importe um MDT completo.',
    en: 'Terrain data is missing at {n} of {total} points of the route ({pct} %), the first at {lat}, {lon}. The height above ground cannot be guaranteed. Reload the terrain or import a complete DTM.',
  },
  'preflight.transit-collision': {
    pt: 'A deslocação entre a base e a rota (voo {flight}) colide com o terreno: passa {m} m abaixo do solo, a {h} m acima da base. O RTH está definido para {rth} m. Mude a base, aumente a altura de voo ou comece a rota noutro ponto.',
    en: 'The travel between the base and the route (flight {flight}) collides with the terrain: it passes {m} m below ground, at {h} m above the base. RTH is set to {rth} m. Move the base, increase the flight height or start the route elsewhere.',
  },
  'preflight.transit-low': {
    pt: 'A deslocação entre a base e a rota (voo {flight}, a {h} m acima da base) passa a {m} m do solo; o mínimo recomendado é 15 m.',
    en: 'The travel between the base and the route (flight {flight}, at {h} m above the base) passes {m} m above ground; the recommended minimum is 15 m.',
  },
  'preflight.transit-holes': {
    pt: 'Faltam dados de relevo em {n} pontos da deslocação entre a base e a rota (voo {flight}). Carregue de novo o relevo, importe um MDT que cubra o percurso ou mude a base.',
    en: 'Terrain data is missing at {n} points of the travel between the base and the route (flight {flight}). Reload the terrain, import a DTM covering the path or move the base.',
  },
  'preflight.transit-holesOne': {
    pt: 'Faltam dados de relevo em 1 ponto da deslocação entre a base e a rota (voo {flight}). Carregue de novo o relevo, importe um MDT que cubra o percurso ou mude a base.',
    en: 'Terrain data is missing at 1 point of the travel between the base and the route (flight {flight}). Reload the terrain, import a DTM covering the path or move the base.',
  },
  'preflight.orbit-levels-collision': {
    pt: '«Um KMZ por nível» não se pode exportar: a deslocação entre a base e o nível {level} colide com o terreno, {m} m abaixo do solo, a {h} m acima da base. A órbita num só KMZ passa. Para voar por níveis, mude a base ou aumente o RTH.',
    en: '“One KMZ per level” cannot be exported: the travel between the base and level {level} collides with the terrain, {m} m below ground, at {h} m above the base. The orbit in a single KMZ clears it. To fly by levels, move the base or increase the RTH.',
  },
  'preflight.orbit-levels-holes': {
    pt: '«Um KMZ por nível» não se pode exportar: faltam dados de relevo entre a base e o nível {level}. Carregue o relevo em falta ou mude a base.',
    en: '“One KMZ per level” cannot be exported: terrain data is missing between the base and level {level}. Load the missing terrain or move the base.',
  },
  'preflight.return-collision': {
    pt: 'Com o RTH a {rth} m, um regresso a meio do voo {flight} colidiria com o terreno: passaria {m} m abaixo do solo, a partir de {lat}, {lon}. Defina o RTH para {need} m ou mais, ou mude a base.',
    en: 'With RTH at {rth} m, a return partway through flight {flight} would collide with the terrain: it would pass {m} m below ground, starting from {lat}, {lon}. Set RTH to {need} m or more, or move the base.',
  },
  'preflight.return-low': {
    pt: 'Com o RTH a {rth} m, um regresso a meio do voo {flight} passaria a {m} m do solo, a partir de {lat}, {lon}. Para manter 15 m, defina o RTH para {need} m.',
    en: 'With RTH at {rth} m, a return partway through flight {flight} would pass {m} m above ground, starting from {lat}, {lon}. To keep 15 m, set RTH to {need} m.',
  },
  'preflight.vlos-no-base': {
    pt: '{n} de {total} voos excedem a distância VLOS, mesmo com a base no centro do voo. O voo {flight} chega a {m} m; com {vlos} m de distância VLOS e {zone} m de zona de descolagem, o máximo é {r} m. Use a divisão «Bateria» ou «Quadrícula», ou reparta a área por vários projectos.',
    en: '{n} of {total} flights exceed the VLOS range, even with the base at the centre of the flight. Flight {flight} reaches {m} m; with a VLOS range of {vlos} m and a take-off zone of {zone} m, the maximum is {r} m. Use the “Battery” or “Tiles” split, or divide the area into several projects.',
  },
  'preflight.vlos-no-base-grid': {
    pt: '{n} de {total} voos excedem a distância VLOS, mesmo com a base no centro do voo. O voo {flight} chega a {m} m; com {vlos} m de distância VLOS e {zone} m de zona de descolagem, o máximo é {r} m. Na grelha de blocos, cada célula é um voo: use células mais pequenas, ou só o contorno da área com a divisão «Bateria».',
    en: '{n} of {total} flights exceed the VLOS range, even with the base at the centre of the flight. Flight {flight} reaches {m} m; with a VLOS range of {vlos} m and a take-off zone of {zone} m, the maximum is {r} m. In the block grid each cell is a flight: use smaller cells, or only the area outline with the “Battery” split.',
  },
  'preflight.vlos-no-baseOne': {
    pt: '1 voo excede a distância VLOS, mesmo com a base no centro. O voo {flight} chega a {m} m; com {vlos} m de distância VLOS e {zone} m de zona de descolagem, o máximo é {r} m. Use a divisão «Bateria» ou «Quadrícula», ou reparta a área por vários projectos.',
    en: '1 flight exceeds the VLOS range, even with the base at its centre. Flight {flight} reaches {m} m; with a VLOS range of {vlos} m and a take-off zone of {zone} m, the maximum is {r} m. Use the “Battery” or “Tiles” split, or divide the area into several projects.',
  },
  'preflight.vlos-no-base-gridOne': {
    pt: '1 voo excede a distância VLOS, mesmo com a base no centro. O voo {flight} chega a {m} m; com {vlos} m de distância VLOS e {zone} m de zona de descolagem, o máximo é {r} m. Na grelha de blocos, cada célula é um voo: use células mais pequenas, ou só o contorno da área com a divisão «Bateria».',
    en: '1 flight exceeds the VLOS range, even with the base at its centre. Flight {flight} reaches {m} m; with a VLOS range of {vlos} m and a take-off zone of {zone} m, the maximum is {r} m. In the block grid each cell is a flight: use smaller cells, or only the area outline with the “Battery” split.',
  },
  'preflight.vlos-no-base-corridor': {
    pt: '{n} de {total} voos excedem a distância VLOS, mesmo com a base no centro do voo. O voo {flight} chega a {m} m; com {vlos} m de distância VLOS e {zone} m de zona de descolagem, o máximo é {r} m. Reparta o corredor por vários projectos.',
    en: '{n} of {total} flights exceed the VLOS range, even with the base at the centre of the flight. Flight {flight} reaches {m} m; with a VLOS range of {vlos} m and a take-off zone of {zone} m, the maximum is {r} m. Divide the corridor into several projects.',
  },
  'preflight.vlos-no-base-corridorOne': {
    pt: '1 voo excede a distância VLOS, mesmo com a base no centro. O voo {flight} chega a {m} m; com {vlos} m de distância VLOS e {zone} m de zona de descolagem, o máximo é {r} m. Reparta o corredor por vários projectos.',
    en: '1 flight exceeds the VLOS range, even with the base at its centre. Flight {flight} reaches {m} m; with a VLOS range of {vlos} m and a take-off zone of {zone} m, the maximum is {r} m. Divide the corridor into several projects.',
  },
  'preflight.vlos-no-base-circular': {
    pt: '{n} de {total} voos excedem a distância VLOS, mesmo com a base no centro do voo. O voo {flight} chega a {m} m; com {vlos} m de distância VLOS e {zone} m de zona de descolagem, o máximo é {r} m. Reparta a área por vários projectos.',
    en: '{n} of {total} flights exceed the VLOS range, even with the base at the centre of the flight. Flight {flight} reaches {m} m; with a VLOS range of {vlos} m and a take-off zone of {zone} m, the maximum is {r} m. Divide the area into several projects.',
  },
  'preflight.vlos-no-base-circularOne': {
    pt: '1 voo excede a distância VLOS, mesmo com a base no centro. O voo {flight} chega a {m} m; com {vlos} m de distância VLOS e {zone} m de zona de descolagem, o máximo é {r} m. Reparta a área por vários projectos.',
    en: '1 flight exceeds the VLOS range, even with the base at its centre. Flight {flight} reaches {m} m; with a VLOS range of {vlos} m and a take-off zone of {zone} m, the maximum is {r} m. Divide the area into several projects.',
  },
  'preflight.vlos-no-base-face': {
    pt: 'O voo da face excede a distância VLOS, mesmo com a base no centro. Chega a {m} m; com {vlos} m de distância VLOS e {zone} m de zona de descolagem, o máximo é {r} m. Divida a face em troços, um por missão.',
    en: 'The face flight exceeds the VLOS range, even with the base at its centre. It reaches {m} m; with a VLOS range of {vlos} m and a take-off zone of {zone} m, the maximum is {r} m. Split the face into sections, one per mission.',
  },
  'preflight.vlos-no-base-orbit': {
    pt: 'A órbita excede a distância VLOS, mesmo com a base no centro. Chega a {m} m; com {vlos} m de distância VLOS e {zone} m de zona de descolagem, o máximo é {r} m. Reduza o raio.',
    en: 'The orbit exceeds the VLOS range, even with the base at its centre. It reaches {m} m; with a VLOS range of {vlos} m and a take-off zone of {zone} m, the maximum is {r} m. Reduce the radius.',
  },
  'preflight.vlos-zone-short': {
    pt: '{n} de {total} voos excedem a distância VLOS ({vlos} m). O voo {flight} chega a {m} m e, com uma zona de descolagem de {zone} m, o máximo é {r} m; a divisão não faz blocos com menos de {min} m. Reduza a zona de descolagem para {need} m na «Configuração».',
    en: '{n} of {total} flights exceed the VLOS range ({vlos} m). Flight {flight} reaches {m} m and, with a take-off zone of {zone} m, the maximum is {r} m; the split does not make blocks under {min} m. Reduce the take-off zone to {need} m in “Settings”.',
  },
  'preflight.vlos-zone-shortOne': {
    pt: '1 voo excede a distância VLOS ({vlos} m). O voo {flight} chega a {m} m e, com uma zona de descolagem de {zone} m, o máximo é {r} m; a divisão não faz blocos com menos de {min} m. Reduza a zona de descolagem para {need} m na «Configuração».',
    en: '1 flight exceeds the VLOS range ({vlos} m). Flight {flight} reaches {m} m and, with a take-off zone of {zone} m, the maximum is {r} m; the split does not make blocks under {min} m. Reduce the take-off zone to {need} m in “Settings”.',
  },
  'preflight.base-zone-partial': {
    pt: 'Faltam dados de relevo em {n} pontos da zona de descolagem da base {base}. Carregue relevo que cubra toda a zona.',
    en: 'Terrain data is missing at {n} points of the take-off zone of base {base}. Load terrain covering the whole zone.',
  },
  'preflight.base-zone-partialOne': {
    pt: 'Faltam dados de relevo em 1 ponto da zona de descolagem da base {base}. Carregue relevo que cubra toda a zona.',
    en: 'Terrain data is missing at 1 point of the take-off zone of base {base}. Load terrain covering the whole zone.',
  },
  'preflight.gimbal-range': {
    pt: 'A inclinação de {worst}° está fora dos limites do gimbal ({min}° a {max}°) e será limitada no KMZ. Ajuste a inclinação.',
    en: 'The {worst}° tilt is outside the gimbal limits ({min}° to {max}°) and will be capped in the KMZ. Adjust the tilt.',
  },
  'preflight.no-base': {
    pt: 'Marque a base para verificar as alturas, os tempos e o RTH.',
    en: 'Mark the base to check the heights, the times and the RTH.',
  },
  'preflight.no-base-beside': {
    pt: 'Marque as bases para verificar as alturas, os tempos e o RTH. Os tempos actuais assumem uma base junto de cada voo.',
    en: 'Mark the bases to check the heights, the times and the RTH. The current times assume a base next to each flight.',
  },
  'preflight.no-base-centre': {
    pt: 'Marque a base para verificar as alturas, os tempos e o RTH. Os tempos actuais assumem uma base no centro de cada voo.',
    en: 'Mark the base to check the heights, the times and the RTH. The current times assume a base at the centre of each flight.',
  },
  'preflight.unverified-combo-enums': {
    pt: 'Os códigos do payload {payload} ({enums}) não constam da documentação da DJI para o {aircraft}. Confirme que o Pilot 2 aceita o KMZ.',
    en: 'The payload codes for {payload} ({enums}) are not in DJI’s documentation for the {aircraft}. Check that Pilot 2 accepts the KMZ.',
  },
  'preflight.wpml-version': {
    pt: 'O KMZ usa a versão WPML {v}, escolhida em «Versão do WPML». A versão testada em voo é a {base}.',
    en: 'The KMZ uses WPML version {v}, chosen in “WPML version”. The flight-tested version is {base}.',
  },
  'preflight.custom-enums-missing': {
    pt: 'Escolha a aeronave e a câmara a indicar no KMZ (Área › cartão 1 › Mais opções › «O que o KMZ declara»).',
    en: 'Choose the aircraft and camera to declare in the KMZ (Area › card 1 › More options › “What the KMZ declares”).',
  },
  'preflight.custom-enums-missing-payload': {
    pt: 'Escolha a câmara a indicar no KMZ (Área › cartão 1 › Mais opções › «O que o KMZ declara»).',
    en: 'Choose the camera to declare in the KMZ (Area › card 1 › More options › “What the KMZ declares”).',
  },
  'preflight.custom-enums-confirm': {
    pt: 'O KMZ indica {aircraft} + {payload}, os valores predefinidos de uma versão anterior. Confirme-os em Área › cartão 1 › Mais opções › «O que o KMZ declara».',
    en: 'The KMZ declares {aircraft} + {payload}, the defaults of an earlier version. Confirm them in Area › card 1 › More options › “What the KMZ declares”.',
  },
  'preflight.custom-enums-confirm-payload': {
    pt: 'O KMZ indica a câmara {payload}, o valor predefinido de uma versão anterior. Confirme-a em Área › cartão 1 › Mais opções › «O que o KMZ declara».',
    en: 'The KMZ declares the camera {payload}, the default of an earlier version. Confirm it in Area › card 1 › More options › “What the KMZ declares”.',
  },
  'preflight.custom-enums-declared': {
    pt: 'O Pilot 2 abrirá a missão com {aircraft} + {payload}.',
    en: 'Pilot 2 will open the mission with {aircraft} + {payload}.',
  },
  'preflight.custom-enums-declared-payload': {
    pt: 'O Pilot 2 abrirá a missão com a câmara {payload}.',
    en: 'Pilot 2 will open the mission with the camera {payload}.',
  },
  'preflight.wpml-version-aircraft': {
    pt: 'O KMZ usa a versão WPML {v}; para esta aeronave, o Pilot 2 usa a {ref}. Altere-a em «Versão do WPML».',
    en: 'The KMZ uses WPML version {v}; for this aircraft Pilot 2 uses {ref}. Change it in “WPML version”.',
  },
  'preflight.pointcloud-unconfirmed': {
    pt: 'Não é possível exportar com esta configuração da L3: {settings}. Falta validá-la com um ficheiro do Pilot 2. O planeamento é válido.',
    en: 'This L3 configuration cannot be exported: {settings}. It has not been validated against a Pilot 2 file. The planning is valid.',
  },
  'preflight.pointcloud-area-only': {
    pt: 'A Zenmuse L3 só pode ser exportada no modo «Área».',
    en: 'The Zenmuse L3 can only be exported in “Area” mode.',
  },
  'preflight.pointcloud-photo-overlap': {
    pt: 'A {v} m/s, as fotografias da L3 ficam com {pct} % de sobreposição frontal. Para os {asked} % pretendidos, reduza a velocidade para {vmax} m/s ou aumente a altura. A nuvem de pontos não é afectada.',
    en: 'At {v} m/s the L3 photos get {pct} % forward overlap. For the {asked} % wanted, reduce the speed to {vmax} m/s or increase the height. The point cloud is not affected.',
  },
  'preflight.pointcloud-photo-overlap-min': {
    pt: 'A {v} m/s, as fotografias da L3 ficam com {pct} % de sobreposição frontal. Os {asked} % pretendidos não se atingem a esta altura, nem à velocidade mínima ({min} m/s): aumente a altura ou reduza a sobreposição. A nuvem de pontos não é afectada.',
    en: 'At {v} m/s the L3 photos get {pct} % forward overlap. The {asked} % wanted cannot be reached at this height, even at the minimum speed ({min} m/s): increase the height or reduce the overlap. The point cloud is not affected.',
  },
  'preflight.p1-focus-first': {
    pt: 'A P1 foca no primeiro ponto da rota e mantém essa focagem. Confirme a nitidez das primeiras fotografias. Os pontos de inspecção não têm focagem própria.',
    en: 'The P1 focuses at the first point of the route and keeps that focus. Check the sharpness of the first photos. Inspection points have no focus of their own.',
  },
  'preflight.p1-focus-unset': {
    pt: 'Com esta inclinação, a P1 não foca automaticamente. Foque manualmente antes de iniciar a missão.',
    en: 'At this tilt the P1 does not focus automatically. Focus manually before starting the mission.',
  },
  'preflight.return-holes': {
    pt: 'Faltam dados de relevo entre a rota e a base (voo {flight}). Não é possível confirmar que a altura do RTH é segura. Carregue o relevo em falta.',
    en: 'Terrain data is missing between the route and the base (flight {flight}). The RTH height cannot be confirmed as safe. Load the missing terrain.',
  },
  'preflight.mag-reciprocal-split': {
    pt: 'As linhas nos dois sentidos ficaram em voos diferentes, porque não cabem na mesma bateria. Use blocos mais curtos ou uma bateria com mais tempo útil, ou desligue o voo de calibração.',
    en: 'The lines flown in both directions ended up in different flights, because they do not fit in the same battery. Use shorter blocks or a battery with more usable time, or turn off the calibration flight.',
  },
  'preflight.pointcloud-imu-off': {
    pt: 'A calibração do IMU está desligada. O voo é mais curto, mas a DJI recomenda-a para a precisão da L3. A nuvem inclui também as viragens e as ligações entre linhas.',
    en: 'IMU calibration is off. The flight is shorter, but DJI recommends it for L3 accuracy. The cloud also includes the turns and the links between lines.',
  },
  'preflight.pointcloud-wpml-version': {
    pt: 'O KMZ usa a versão WPML {v}; para a L3, o Pilot 2 usa a {ref}. Altere-a em «Versão do WPML».',
    en: 'The KMZ uses WPML version {v}; for the L3 Pilot 2 uses {ref}. Change it in “WPML version”.',
  },
  'preflight.pointcloud-reference': {
    pt: 'A L3 grava nas linhas e pára nos extremos para calibrar o IMU: {min} min por voo, já incluídos nos tempos. A linha de optimização de elevação do Pilot 2 não é incluída.',
    en: 'The L3 records along the lines and stops at the ends to calibrate the IMU: {min} min per flight, already included in the times. Pilot 2’s elevation optimisation line is not included.',
  },
  'preflight.pointcloud-reference-continuous': {
    pt: 'A L3 grava sem interrupções, da primeira à última linha. Calibre o IMU manualmente antes e depois do levantamento. A linha de optimização de elevação do Pilot 2 não é incluída.',
    en: 'The L3 records without interruption from the first line to the last. Calibrate the IMU manually before and after the survey. Pilot 2’s elevation optimisation line is not included.',
  },
  'preflight.pair-blocked': {
    pt: 'Não é possível exportar para {payload} em {aircraft}: os códigos WPML desta combinação não são conhecidos.',
    en: 'Export is not available for {payload} on {aircraft}: the WPML codes for this combination are not known.',
  },
  'preflight.standin-flown': {
    pt: 'A DJI não reconhece o {payload}. No {aircraft}, o KMZ indica a câmara {standIn}, sem acções de câmara nem de gimbal.',
    en: 'DJI does not recognise the {payload}. On the {aircraft}, the KMZ declares the camera {standIn}, with no camera or gimbal actions.',
  },
  'preflight.mag-mode-unsupported': {
    pt: 'O magnetómetro só está disponível no modo «Área».',
    en: 'The magnetometer is only available in “Area” mode.',
  },
  'preflight.mag-needs-terrain-follow': {
    pt: 'O levantamento magnético exige altura constante acima do solo. Carregue o relevo e ligue «Seguir o terreno».',
    en: 'The magnetic survey requires a constant height above ground. Load the terrain and turn on “Follow the terrain”.',
  },
  'preflight.mag-reid-over': {
    pt: 'Espaçamento entre linhas excessivo. Para voar a {h} m de altura, o máximo recomendado é {max} m. Está em {s} m.',
    en: 'Line spacing too wide. To fly at a height of {h} m, the recommended maximum is {max} m. It is set to {s} m.',
  },
  'preflight.mag-objective-derivatives': {
    pt: 'Espaçamento excessivo para calcular derivadas. Para voar a {h} m de altura, o máximo recomendado é {max} m. Está em {s} m.',
    en: 'Spacing too wide to calculate derivatives. To fly at a height of {h} m, the recommended maximum is {max} m. It is set to {s} m.',
  },
  'preflight.mag-objective-modelling': {
    pt: 'Espaçamento excessivo para modelação. Para voar a {h} m de altura, o máximo recomendado é {max} m. Está em {s} m.',
    en: 'Spacing too wide for modelling. To fly at a height of {h} m, the recommended maximum is {max} m. It is set to {s} m.',
  },
  'preflight.mag-reid-map': {
    pt: 'Espaçamento adequado para mapa ({s} m, a {h} m de altura). Não é suficiente para derivadas nem modelação.',
    en: 'Spacing suitable for mapping ({s} m, at a height of {h} m). Not sufficient for derivatives or modelling.',
  },
  'preflight.mag-reid-derivatives': {
    pt: 'Espaçamento adequado para mapa e derivadas ({s} m, a {h} m de altura). Não é suficiente para modelação.',
    en: 'Spacing suitable for mapping and derivatives ({s} m, at a height of {h} m). Not sufficient for modelling.',
  },
  'preflight.mag-reid-modelling': {
    pt: 'Espaçamento adequado para mapa, derivadas e modelação ({s} m, a {h} m de altura).',
    en: 'Spacing suitable for mapping, derivatives and modelling ({s} m, at a height of {h} m).',
  },
  'preflight.mag-source-lost': {
    pt: 'A altura de voo ({h} m) é superior à dimensão da fonte mais pequena ({src} m), que pode não ser detectada. Considere voar mais baixo.',
    en: 'The flight height ({h} m) is greater than the size of the smallest source ({src} m), which may go undetected. Consider flying lower.',
  },
  'preflight.mag-lines-oblique': {
    pt: 'As linhas fazem {ang}° com as estruturas geológicas. Recomenda-se que sejam perpendiculares (90°).',
    en: 'The lines are at {ang}° to the geological structures. Perpendicular lines (90°) are recommended.',
  },
  'preflight.mag-no-control': {
    pt: 'A missão não tem linhas de controlo, necessárias para nivelar os dados. Active-as em «Desenho do levantamento»; recomenda-se uma a cada 5 a 10 linhas.',
    en: 'The mission has no control lines, which are needed to level the data. Turn them on in “Survey design”; one every 5 to 10 lines is recommended.',
  },
  'preflight.mag-control-few': {
    pt: '{n} de {total} linhas têm menos de dois cruzamentos com linhas de controlo e não podem ser bem niveladas. São normalmente linhas muito curtas ou isoladas; reveja o contorno ou a divisão.',
    en: '{n} of {total} lines have fewer than two crossings with control lines and cannot be levelled properly. These are usually very short or isolated lines; review the outline or the split.',
  },
  'preflight.mag-control-fewOne': {
    pt: '1 linha tem menos de dois cruzamentos com linhas de controlo e não pode ser bem nivelada. É normalmente uma linha muito curta ou isolada; reveja o contorno ou a divisão.',
    en: '1 line has fewer than two crossings with control lines and cannot be levelled properly. It is usually a very short or isolated line; review the outline or the split.',
  },
  'preflight.mag-control-wide': {
    pt: '{n} de {total} linhas têm menos de dois cruzamentos com linhas de controlo e não podem ser bem niveladas. Reduza o intervalo das linhas de controlo ou active os troços de controlo nos cantos.',
    en: '{n} of {total} lines have fewer than two crossings with control lines and cannot be levelled properly. Reduce the control line interval or enable the control stretches at the corners.',
  },
  'preflight.mag-control-wideOne': {
    pt: 'Uma das {total} linhas tem menos de dois cruzamentos com linhas de controlo e não pode ser bem nivelada. Reduza o intervalo das linhas de controlo ou active os troços de controlo nos cantos.',
    en: 'One of the {total} lines has fewer than two crossings with control lines and cannot be levelled properly. Reduce the control line interval or enable the control stretches at the corners.',
  },
  'preflight.mag-flight-no-control': {
    pt: 'Estes voos não têm linhas de controlo e não podem ser nivelados com os restantes: {flights}. Altere a divisão ou o contorno da área.',
    en: 'These flights have no control lines and cannot be levelled with the others: {flights}. Change the split or the area outline.',
  },
  'preflight.mag-flights-unlinked': {
    pt: 'Os {n} voos formam {groups} grupos sem ligação entre si, o que impede o nivelamento conjunto. Active a sobreposição de uma linha entre voos ou acrescente linhas de controlo.',
    en: 'The {n} flights form {groups} groups with no link between them, which prevents levelling them together. Turn on the one-line overlap between flights or add control lines.',
  },
  'preflight.mag-flights-unlinked-active': {
    pt: 'Os {n} voos formam {groups} grupos sem ligação entre si, o que impede o nivelamento conjunto. Com esta forma da área e esta direcção das linhas, a sobreposição entre voos e as linhas de controlo activas não chegam para os ligar.',
    en: 'The {n} flights form {groups} groups with no link between them, which prevents levelling them together. With this area shape and line direction, the overlap between flights and the control lines already on are not enough to link them.',
  },
  'preflight.mag-flights-unlinked-cells': {
    pt: 'Os {n} voos formam {groups} grupos sem ligação entre si, o que impede o nivelamento conjunto. Use a divisão «Bateria» com linhas de controlo.',
    en: 'The {n} flights form {groups} groups with no link between them, which prevents levelling them together. Use the “Battery” split with control lines.',
  },
  'preflight.mag-flights-unlinked-kept': {
    pt: 'Os {n} voos formam {groups} grupos sem ligação entre si, o que impede o nivelamento conjunto. A divisão ficou em quadrados porque há voos feitos. «Dividir de novo» liga os voos com linhas de controlo, mas pode ser preciso voltar a voar parte da área.',
    en: 'The {n} flights form {groups} groups with no link between them, which prevents levelling them together. The split was kept in squares because some flights are done. “Split again” links the flights with control lines, but part of the area may have to be flown again.',
  },
  'preflight.mag-flights-unlinked-area': {
    pt: 'Os {n} voos formam {groups} grupos sem ligação entre si, o que impede o nivelamento conjunto. Active as linhas de controlo ou use a divisão «Bateria».',
    en: 'The {n} flights form {groups} groups with no link between them, which prevents levelling them together. Turn on the control lines or use the “Battery” split.',
  },
  'preflight.mag-flights-unlinked-grid': {
    pt: 'Os {n} voos formam {groups} grupos sem ligação entre si, o que impede o nivelamento conjunto. Numa grelha importada não é possível ligá-los: importe só o contorno da área e use a divisão «Bateria».',
    en: 'The {n} flights form {groups} groups with no link between them, which prevents levelling them together. They cannot be linked in an imported grid: import only the area outline and use the “Battery” split.',
  },
  'preflight.mag-coarse-terrain': {
    pt: 'Para esta altura de voo ({h} m), considere carregar um DSM de alta resolução. O relevo global não inclui árvores, postes nem linhas eléctricas.',
    en: 'For this flight height ({h} m), consider loading a high-resolution DSM. The global terrain does not include trees, poles or power lines.',
  },
  'preflight.mag-bare-terrain': {
    pt: 'Para esta altura de voo ({h} m), considere carregar um DSM. O MDT carregado não inclui árvores, postes nem linhas eléctricas. Se o ficheiro já for um DSM (MDS), indique-o.',
    en: 'For this flight height ({h} m), consider loading a DSM. The loaded DTM does not include trees, poles or power lines. If the file is already a DSM, mark it as such.',
  },
  'preflight.mag-cal-far': {
    pt: 'O ponto de calibração está a {km} km da área. Confirme se pertence a esta missão.',
    en: 'The calibration point is {km} km from the area. Check that it belongs to this mission.',
  },
  'preflight.mag-cal-alone': {
    pt: 'A calibração é feita num voo próprio, o primeiro, porque não cabe na bateria ou na distância VLOS com as linhas. Para a juntar às linhas, aproxime o ponto ou reduza o lado dos quadrados.',
    en: 'The calibration has its own flight, the first one, because it does not fit in the battery or the VLOS range together with the lines. To join it to the lines, move the point closer or reduce the side of the squares.',
  },
  'preflight.mag-cal-stand': {
    pt: 'Voo de calibração: descole do ponto de calibração e permaneça aí durante o voo. A figura tem {r} m de raio.',
    en: 'Calibration flight: take off from the calibration point and stay there during the flight. The figure has a radius of {r} m.',
  },
  'preflight.mag-cal-from-base': {
    pt: 'Voo de calibração: descola da base {base} e chega a {m} m de distância.',
    en: 'Calibration flight: takes off from base {base} and reaches a distance of {m} m.',
  },
  'preflight.mag-cal-base-vlos': {
    pt: 'O voo de calibração excede a distância VLOS: chega a {m} m da base {base} e o limite é {vlos} m. Descole do ponto de calibração ou aproxime-o de uma base.',
    en: 'The calibration flight exceeds the VLOS range: it reaches {m} m from base {base} and the limit is {vlos} m. Take off from the calibration point or move it closer to a base.',
  },
  'preflight.mag-cal-no-terrain': {
    pt: 'Não há dados de relevo no ponto de calibração. As alturas do voo {flight} usam a cota mínima sob a figura como referência. Mude o ponto ou carregue o relevo em falta.',
    en: 'There is no terrain data at the calibration point. The heights of flight {flight} use the lowest elevation under the figure as reference. Move the point or load the missing terrain.',
  },
  'preflight.mag-cal-vlos': {
    pt: 'A figura de calibração, com {r} m de raio, excede a distância VLOS ({vlos} m). Reduza o lado dos quadrados em «Medidas da calibração».',
    en: 'The calibration figure, with a radius of {r} m, exceeds the VLOS range ({vlos} m). Reduce the side of the squares in “Calibration figure size”.',
  },
  // o ficheiro avulso da figura, em células, onde ela não está no plano (#261)
  'preflight.mag-cal-file-point': {
    pt: 'O voo de calibração à parte não pode ser exportado: não há dados de relevo no ponto. Mude o ponto ou carregue o relevo em falta. A missão não é afectada.',
    en: 'The separate calibration flight cannot be exported: there is no terrain data at the point. Move the point or load the missing terrain. The mission is not affected.',
  },
  'preflight.mag-cal-file-base': {
    pt: 'O voo de calibração à parte não pode ser exportado: não há dados de relevo na base {base}. Descole do ponto de calibração ou carregue o relevo em falta. A missão não é afectada.',
    en: 'The separate calibration flight cannot be exported: there is no terrain data at base {base}. Take off from the calibration point or load the missing terrain. The mission is not affected.',
  },
  'preflight.mag-cal-file-transit-holes': {
    pt: 'O voo de calibração à parte não pode ser exportado: faltam dados de relevo em {n} pontos entre a base {base} e a figura. Descole do ponto de calibração ou carregue o relevo em falta. A missão não é afectada.',
    en: 'The separate calibration flight cannot be exported: terrain data is missing at {n} points between base {base} and the figure. Take off from the calibration point or load the missing terrain. The mission is not affected.',
  },
  'preflight.mag-cal-file-transit-holesOne': {
    pt: 'O voo de calibração à parte não pode ser exportado: faltam dados de relevo em 1 ponto entre a base {base} e a figura. Descole do ponto de calibração ou carregue o relevo em falta. A missão não é afectada.',
    en: 'The separate calibration flight cannot be exported: terrain data is missing at 1 point between base {base} and the figure. Take off from the calibration point or load the missing terrain. The mission is not affected.',
  },
  'preflight.mag-cal-file-transit': {
    pt: 'O voo de calibração à parte não pode ser exportado: colide com o terreno entre a base {base} e a figura ({m} m abaixo do solo). Descole do ponto de calibração ou aumente as alturas de segurança e de RTH. A missão não é afectada.',
    en: 'The separate calibration flight cannot be exported: it collides with the terrain between base {base} and the figure ({m} m below ground). Take off from the calibration point or raise the safety and RTH heights. The mission is not affected.',
  },
  'preflight.mag-cal-file-transit-low': {
    pt: 'No voo de calibração à parte, a deslocação entre a base {base} e a figura passa a {m} m do solo; o mínimo recomendado é 15 m. Descole do ponto de calibração ou aumente as alturas de segurança e de RTH.',
    en: 'In the separate calibration flight, the travel between base {base} and the figure passes {m} m above ground; the recommended minimum is 15 m. Take off from the calibration point or raise the safety and RTH heights.',
  },
  'preflight.mag-cal-battery': {
    pt: 'O voo de calibração {flight} dura {min} min e excede o tempo útil da bateria ({usable} min). Reduza a figura ou aproxime-a da base.',
    en: 'Calibration flight {flight} takes {min} min and exceeds the usable battery time ({usable} min). Reduce the figure or move it closer to the base.',
  },
  'preflight.mag-cal-file-battery': {
    pt: 'O voo de calibração à parte dura {min} min e excede o tempo útil da bateria ({usable} min). Reduza o lado dos quadrados ou aproxime o ponto de descolagem.',
    en: 'The separate calibration flight takes {min} min and exceeds the usable battery time ({usable} min). Reduce the side of the squares or move the take-off point closer.',
  },
  'preflight.mag-cal-file-terrain': {
    pt: 'O voo de calibração à parte não pode ser exportado: faltam dados de relevo em {n} de {total} pontos, o primeiro em {lat}, {lon}. Mude o ponto, reduza o lado dos quadrados ou carregue o relevo em falta. A missão não é afectada.',
    en: 'The separate calibration flight cannot be exported: terrain data is missing at {n} of {total} points, the first at {lat}, {lon}. Move the point, reduce the side of the squares or load the missing terrain. The mission is not affected.',
  },
  'preflight.mag-cal-file-nofly': {
    pt: 'O voo de calibração à parte não pode ser exportado: a figura atravessa uma zona a não sobrevoar, em {lat}, {lon}. Mude o ponto ou reduza o lado dos quadrados. A missão não é afectada.',
    en: 'The separate calibration flight cannot be exported: the figure crosses a no-overflight zone, at {lat}, {lon}. Move the point or reduce the side of the squares. The mission is not affected.',
  },
  'preflight.mag-cal-file-nofly-base': {
    pt: 'O voo de calibração à parte não pode ser exportado: a base {base} está dentro de uma zona a não sobrevoar ou demasiado perto dela. Mude a base ou descole do ponto de calibração. A missão não é afectada.',
    en: 'The separate calibration flight cannot be exported: base {base} is inside a no-overflight zone or too close to one. Move the base or take off from the calibration point. The mission is not affected.',
  },
  'preflight.mag-cal-file-nofly-path': {
    pt: 'O voo de calibração à parte não pode ser exportado: não há percurso até à figura que respeite a distância às zonas a não sobrevoar. Mude o ponto de calibração. A missão não é afectada.',
    en: 'The separate calibration flight cannot be exported: there is no path to the figure that keeps the distance to the no-overflight zones. Move the calibration point. The mission is not affected.',
  },
  'preflight.mag-cal-file-nofly-zone': {
    pt: 'No voo de calibração à parte, descole a menos de {r} m da base {base}, e não dos {req} m pedidos, para manter {margin} m de distância às zonas a não sobrevoar.',
    en: 'For the separate calibration flight, take off less than {r} m from base {base}, not the requested {req} m, to keep {margin} m from the no-overflight zones.',
  },
  'preflight.mag-cal-file-near': {
    pt: 'No voo de calibração à parte, a figura passa a {m} m de uma zona a não sobrevoar, em {lat}, {lon}; a distância pedida é {margin} m. Mude o ponto ou reduza o lado dos quadrados.',
    en: 'In the separate calibration flight, the figure passes {m} m from a no-overflight zone, at {lat}, {lon}; the requested distance is {margin} m. Move the point or reduce the side of the squares.',
  },
  'preflight.mag-cal-file-collision': {
    pt: 'O voo de calibração à parte não pode ser exportado: colide com o terreno ({m} m abaixo do solo). Mude o ponto ou aumente a altura de calibração. A missão não é afectada.',
    en: 'The separate calibration flight cannot be exported: it collides with the terrain ({m} m below ground). Move the point or raise the calibration height. The mission is not affected.',
  },
  'preflight.mag-cal-file-low': {
    pt: 'O voo de calibração à parte passa a {m} m do solo; o mínimo recomendado é 15 m. Aumente a altura de calibração.',
    en: 'The separate calibration flight passes {m} m above ground; the recommended minimum is 15 m. Raise the calibration height.',
  },
  'preflight.mag-crossing-height': {
    pt: 'Em {n} de {total} cruzamentos, a linha e a linha de controlo têm alturas diferentes (até {m} m), o que prejudica o nivelamento. Reduza a tolerância vertical ou voe mais alto.',
    en: 'At {n} of {total} crossings, the line and the control line are at different heights (up to {m} m), which affects levelling. Reduce the vertical tolerance or fly higher.',
  },
  'preflight.mag-tolerance': {
    pt: 'Tolerância vertical reduzida de {asked} para {tol} m, o máximo recomendado com o magnetómetro para esta altura e este espaçamento.',
    en: 'Vertical tolerance reduced from {asked} to {tol} m, the recommended maximum with the magnetometer for this height and spacing.',
  },
  'preflight.mag-source-between': {
    pt: 'O espaçamento ({s} m) é superior à dimensão da fonte mais pequena ({src} m), que pode ficar entre duas linhas. Para a detectar, use um espaçamento até {src} m.',
    en: 'The spacing ({s} m) is greater than the size of the smallest source ({src} m), which may fall between two lines. To detect it, use a spacing of up to {src} m.',
  },
  'preflight.mag-few-lines': {
    pt: 'O levantamento tem {n} linhas; recomendam-se pelo menos {min}. Reduza o espaçamento ou aumente a área.',
    en: 'The survey has {n} lines; at least {min} are recommended. Reduce the spacing or enlarge the area.',
  },
  'preflight.mag-few-linesOne': {
    pt: 'O levantamento tem 1 linha; recomendam-se pelo menos {min}. Reduza o espaçamento ou aumente a área.',
    en: 'The survey has 1 line; at least {min} are recommended. Reduce the spacing or enlarge the area.',
  },
  'preflight.mag-reciprocal-missing': {
    pt: 'Não foi possível incluir as linhas nos dois sentidos: é necessário um voo com três linhas seguidas. Use blocos maiores ou reduza o espaçamento.',
    en: 'The lines flown in both directions could not be included: a flight with three consecutive lines is needed. Use larger blocks or reduce the spacing.',
  },
  'preflight.mag-reciprocal-kept': {
    pt: 'As linhas nos dois sentidos não estão incluídas: há voos feitos, e a divisão ficou como na versão anterior, que não as incluía. «Dividir de novo» inclui-as.',
    en: 'The lines flown in both directions are not included: some flights are done, and the split was kept as in the earlier version, which did not include them. “Split again” includes them.',
  },
  'preflight.mag-reciprocal-flight': {
    pt: 'As linhas nos dois sentidos são voadas no início do voo {flight}.',
    en: 'The lines in both directions are flown at the start of flight {flight}.',
  },
  'preflight.mag-edge': {
    pt: 'Os resultados são menos fiáveis a cerca de 100 m do limite da área. Inclua essa margem no contorno ou active «Margem à volta da área».',
    en: 'Results are less reliable within about 100 m of the area boundary. Include that margin in the outline or turn on “Margin around the area”.',
  },
  'preflight.mag-speed-unvalidated': {
    pt: 'A velocidade de {v} m/s ainda não foi testada com o magnetómetro fixo ao trem de aterragem; o máximo testado é {max} m/s.',
    en: 'The speed of {v} m/s has not been tested with the magnetometer fixed to the landing gear; the maximum tested is {max} m/s.',
  },
  'preflight.nofly-crossed': {
    pt: 'A rota atravessa uma zona a não sobrevoar em {n} troços, o primeiro no voo {flight} ({lat}, {lon}). Altere a direcção das linhas, a divisão ou a distância à zona.',
    en: 'The route crosses a no-overflight zone on {n} sections, the first in flight {flight} ({lat}, {lon}). Change the line direction, the split or the distance to the zone.',
  },
  'preflight.nofly-crossedOne': {
    pt: 'A rota atravessa uma zona a não sobrevoar em {n} troço, o primeiro no voo {flight} ({lat}, {lon}). Altere a direcção das linhas, a divisão ou a distância à zona.',
    en: 'The route crosses a no-overflight zone on {n} section, the first in flight {flight} ({lat}, {lon}). Change the line direction, the split or the distance to the zone.',
  },
  'preflight.nofly-crossed-flat': {
    pt: 'A rota atravessa uma zona a não sobrevoar em {n} troços, o primeiro no voo {flight} ({lat}, {lon}). Para a contornar, carregue o relevo e ligue «Seguir o terreno».',
    en: 'The route crosses a no-overflight zone on {n} sections, the first in flight {flight} ({lat}, {lon}). To go around it, load the terrain and turn on “Follow the terrain”.',
  },
  'preflight.nofly-crossed-flatOne': {
    pt: 'A rota atravessa uma zona a não sobrevoar em {n} troço, o primeiro no voo {flight} ({lat}, {lon}). Para a contornar, carregue o relevo e ligue «Seguir o terreno».',
    en: 'The route crosses a no-overflight zone on {n} section, the first in flight {flight} ({lat}, {lon}). To go around it, load the terrain and turn on “Follow the terrain”.',
  },
  'preflight.nofly-crossed-cal': {
    pt: 'A figura de calibração atravessa uma zona a não sobrevoar, em {lat}, {lon}. Afaste o ponto de calibração ou reduza o lado dos quadrados.',
    en: 'The calibration figure crosses a no-overflight zone, at {lat}, {lon}. Move the calibration point away or reduce the side of the squares.',
  },
  'preflight.nofly-near-cal': {
    pt: 'A figura de calibração passa a {m} m de uma zona a não sobrevoar, em {lat}, {lon}; a distância pedida é {margin} m. Afaste o ponto de calibração ou reduza o lado dos quadrados.',
    en: 'The calibration figure passes {m} m from a no-overflight zone, at {lat}, {lon}; the requested distance is {margin} m. Move the calibration point away or reduce the side of the squares.',
  },
  'preflight.nofly-crossed-mode': {
    pt: 'A rota atravessa uma zona a não sobrevoar em {n} troços, o primeiro no voo {flight} ({lat}, {lon}). Neste modo as zonas não são contornadas: altere a rota ou use o separador «Área».',
    en: 'The route crosses a no-overflight zone on {n} sections, the first in flight {flight} ({lat}, {lon}). Zones are not avoided in this mode: change the route or use the “Area” tab.',
  },
  'preflight.nofly-crossed-modeOne': {
    pt: 'A rota atravessa uma zona a não sobrevoar em {n} troço, o primeiro no voo {flight} ({lat}, {lon}). Neste modo as zonas não são contornadas: altere a rota ou use o separador «Área».',
    en: 'The route crosses a no-overflight zone on {n} section, the first in flight {flight} ({lat}, {lon}). Zones are not avoided in this mode: change the route or use the “Area” tab.',
  },
  'preflight.nofly-curve': {
    pt: 'Uma curva do voo {flight} entra numa zona a não sobrevoar, em {lat}, {lon}. Aumente a distância à zona ou, se for junto da base, mude a base.',
    en: 'A turn in flight {flight} enters a no-overflight zone, at {lat}, {lon}. Increase the distance to the zone or, if it is next to the base, move the base.',
  },
  'preflight.nofly-curve-near': {
    pt: 'Uma curva do voo {flight} passa a {m} m de uma zona a não sobrevoar, em {lat}, {lon}; a distância pedida é {margin} m. Não entra na zona. Se necessário, aumente a distância ou mude a base.',
    en: 'A turn in flight {flight} passes {m} m from a no-overflight zone, at {lat}, {lon}; the requested distance is {margin} m. It does not enter the zone. If needed, increase the distance or move the base.',
  },
  'preflight.nofly-near-mode': {
    pt: 'O voo {flight} passa a {m} m de uma zona a não sobrevoar, em {lat}, {lon}; a distância pedida é {margin} m. Neste modo a rota não é ajustada automaticamente.',
    en: 'Flight {flight} passes {m} m from a no-overflight zone, at {lat}, {lon}; the requested distance is {margin} m. The route is not adjusted automatically in this mode.',
  },
  'preflight.nofly-zones-checked': {
    pt: 'Há {n} zonas a não sobrevoar, com {margin} m de distância pedida. Neste modo não são contornadas; a aplicação só avisa se a rota as atravessar ou passar demasiado perto.',
    en: 'There are {n} no-overflight zones, with a requested distance of {margin} m. They are not avoided in this mode; the app only warns if the route crosses them or passes too close.',
  },
  'preflight.nofly-zones-checkedOne': {
    pt: 'Há {n} zona a não sobrevoar, com {margin} m de distância pedida. Neste modo não é contornada; a aplicação só avisa se a rota a atravessar ou passar demasiado perto.',
    en: 'There is {n} no-overflight zone, with a requested distance of {margin} m. It is not avoided in this mode; the app only warns if the route crosses it or passes too close.',
  },
  'preflight.nofly-near': {
    pt: 'O voo {flight} passa a {m} m de uma zona a não sobrevoar, em {lat}, {lon}; a distância pedida é {margin} m. Altere a direcção das linhas ou desligue a margem da área.',
    en: 'Flight {flight} passes {m} m from a no-overflight zone, at {lat}, {lon}; the requested distance is {margin} m. Change the line direction or turn off the area margin.',
  },
  'preflight.nofly-transit-mode': {
    pt: 'A deslocação entre a base e a rota atravessa uma zona a não sobrevoar em {n} troços. Neste modo não é contornada: mude a base ou voe esse troço manualmente.',
    en: 'The travel between the base and the route crosses a no-overflight zone on {n} sections. It is not avoided in this mode: move the base or fly that section manually.',
  },
  'preflight.nofly-transit-modeOne': {
    pt: 'A deslocação entre a base e a rota atravessa uma zona a não sobrevoar em {n} troço. Neste modo não é contornada: mude a base ou voe esse troço manualmente.',
    en: 'The travel between the base and the route crosses a no-overflight zone on {n} section. It is not avoided in this mode: move the base or fly that section manually.',
  },
  'preflight.nofly-transit-near-mode': {
    pt: 'A deslocação entre a base e a rota passa a {m} m de uma zona a não sobrevoar; a distância pedida é {margin} m. Mude a base ou voe esse troço manualmente.',
    en: 'The travel between the base and the route passes {m} m from a no-overflight zone; the requested distance is {margin} m. Move the base or fly that section manually.',
  },
  'preflight.nofly-transit-inside': {
    pt: 'A base {base} está dentro de uma zona a não sobrevoar (voos {flights}). Mude a base.',
    en: 'Base {base} is inside a no-overflight zone (flights {flights}). Move the base.',
  },
  'preflight.nofly-transit-cal': {
    pt: 'O ponto de calibração, de onde a aeronave descola, está dentro de uma zona a não sobrevoar. Mude o ponto.',
    en: 'The calibration point, where the aircraft takes off, is inside a no-overflight zone. Move the point.',
  },
  'preflight.nofly-transit-base': {
    pt: 'A base {base} está a menos de {margin} m de uma zona a não sobrevoar (voos {flights}). Mude a base ou reduza a distância à zona.',
    en: 'Base {base} is less than {margin} m from a no-overflight zone (flights {flights}). Move the base or reduce the distance to the zone.',
  },
  'preflight.nofly-transit-closed': {
    pt: 'A base {base} está rodeada por uma zona a não sobrevoar, sem saída a {margin} m de distância (voos {flights}). Mude a base ou reduza a distância à zona para {max} m ou menos.',
    en: 'Base {base} is surrounded by a no-overflight zone, with no way out at a distance of {margin} m (flights {flights}). Move the base or reduce the distance to the zone to {max} m or less.',
  },
  'preflight.nofly-transit-path': {
    pt: 'Não há percurso entre a base e a rota a {margin} m ou mais das zonas a não sobrevoar (voos {flights}). Mude a base ou o ponto de calibração, ou reduza a distância às zonas.',
    en: 'There is no path between the base and the route at {margin} m or more from the no-overflight zones (flights {flights}). Move the base or the calibration point, or reduce the distance to the zones.',
  },
  'preflight.nofly-transit-flat': {
    pt: 'A deslocação entre a base e a rota atravessa uma zona a não sobrevoar ou passa demasiado perto dela (voos {flights}). Para a contornar, carregue o relevo e ligue «Seguir o terreno», ou mude a base.',
    en: 'The travel between the base and the route crosses a no-overflight zone or passes too close to it (flights {flights}). To go around it, load the terrain and turn on “Follow the terrain”, or move the base.',
  },
  'preflight.nofly-transit-zone': {
    pt: 'Descole a menos de {r} m da base {base}, e não dos {req} m pedidos, para manter {margin} m de distância às zonas a não sobrevoar.',
    en: 'Take off less than {r} m from base {base}, not the requested {req} m, to keep {margin} m from the no-overflight zones.',
  },
  'preflight.nofly-no-base': {
    pt: 'Marque a base: sem ela, não é possível verificar se a deslocação até à rota atravessa uma zona a não sobrevoar.',
    en: 'Mark the base: without it, it is not possible to check whether the travel to the route crosses a no-overflight zone.',
  },
  'preflight.nofly-rth': {
    pt: 'O RTH não contorna as zonas a não sobrevoar. Um regresso a meio destes voos pode atravessar uma zona, ou passar demasiado perto, até {rth} m de altura: {flights}. O mesmo acontece ao retomar a missão a meio.',
    en: 'RTH does not avoid the no-overflight zones. A return partway through these flights may cross a zone, or pass too close, at up to {rth} m height: {flights}. The same applies when resuming the mission partway.',
  },
  'preflight.nofly-area-gone': {
    pt: 'As zonas a não sobrevoar ({zones}) ocupam toda a área, contando com {strip} m sem linhas à volta de cada uma ({margin} m de distância pedida). Reduza a distância ou o prolongamento das linhas, ou altere a zona ou a área.',
    en: 'The no-overflight zones ({zones}) take up the whole area, counting {strip} m without lines around each one ({margin} m of requested distance). Reduce the distance or the line extension, or change the zone or the area.',
  },
  'preflight.nofly-flown': {
    pt: 'Estes voos já realizados tocam numa zona a não sobrevoar ou passam demasiado perto: {flights}. Continuam marcados como realizados e não são exportados.',
    en: 'These flown flights touch a no-overflight zone or pass too close: {flights}. They remain marked as flown and are not exported.',
  },
  'preflight.area-parts-left': {
    pt: 'O ficheiro tem mais {n} polígonos, que não foram incluídos. A missão usa o maior.',
    en: 'The file has {n} more polygons, which were not included. The mission uses the largest.',
  },
  'preflight.area-parts-leftOne': {
    pt: 'O ficheiro tem mais {n} polígono, que não foi incluído. A missão usa o maior.',
    en: 'The file has {n} more polygon, which was not included. The mission uses the largest.',
  },
  'preflight.flown-outside': {
    pt: 'Estes voos já realizados têm linhas fora do contorno actual: {flights}. Continuam marcados como realizados.',
    en: 'These flown flights have lines outside the current outline: {flights}. They remain marked as flown.',
  },
  'preflight.nofly-area-lost': {
    pt: 'Uma zona a não sobrevoar isola {ha} ha da área, que ficam por levantar.',
    en: 'A no-overflight zone isolates {ha} ha of the area, which will not be surveyed.',
  },
  'preflight.nofly-zone-cut': {
    pt: 'Zona a não sobrevoar possivelmente cortada pelo contorno da área: {zones}. Se o obstáculo continuar para fora do contorno, ajuste os vértices ou desenhe a zona de novo.',
    en: 'No-overflight zone possibly cut by the area outline: {zones}. If the obstacle continues beyond the outline, adjust the vertices or draw the zone again.',
  },
  'preflight.nofly-zones-unheld': {
    pt: 'A distância de {margin} m às zonas a não sobrevoar ({n}) não está garantida em toda a rota; veja os bloqueios e os avisos. Fica por levantar uma faixa de {strip} m à volta de cada zona.',
    en: 'The {margin} m distance to the no-overflight zones ({n}) is not guaranteed along the whole route; see the blockers and warnings. A {strip} m strip around each zone will not be surveyed.',
  },
  'preflight.oblique-terrain': {
    pt: 'A oblíqua inteligente não segue o terreno. Desligue «Seguir o terreno».',
    en: 'Smart Oblique does not follow the terrain. Turn off “Follow the terrain”.',
  },
  'preflight.oblique-zones': {
    pt: 'A oblíqua inteligente não contorna zonas de exclusão: o Pilot 2 voa a área inteira. Retire as zonas ou desenhe a área sem elas.',
    en: 'Smart Oblique does not go around exclusion zones: Pilot 2 flies the whole area. Remove the zones or draw the area without them.',
  },
  'preflight.oblique-split': {
    pt: 'Com a oblíqua inteligente, cada voo tem de ser uma área fechada. Divida a missão em «Bateria» ou em «Quadrícula».',
    en: 'With Smart Oblique, each flight must be a closed area. Split the mission by “Battery” or “Grid”.',
  },
  'preflight.oblique-lines': {
    pt: 'É o Pilot 2 que desenha as linhas da oblíqua inteligente. Os tempos e as distâncias são estimados, com as linhas a sair {m} m da área para cada lado: confira-os no comando.',
    en: 'Pilot 2 lays out the Smart Oblique lines. Times and distances are estimates, with the lines extending {m} m beyond the area on every side: check them on the controller.',
  },
  'preflight.nofly-zones': {
    pt: 'A rota mantém {margin} m de distância a {n} zonas a não sobrevoar. Fica por levantar uma faixa de {strip} m à volta de cada uma.',
    en: 'The route keeps {margin} m from {n} no-overflight zones. A {strip} m strip around each one will not be surveyed.',
  },
  'preflight.nofly-zonesOne': {
    pt: 'A rota mantém {margin} m de distância a {n} zona a não sobrevoar. Fica por levantar uma faixa de {strip} m à volta dela.',
    en: 'The route keeps {margin} m from {n} no-overflight zone. A {strip} m strip around it will not be surveyed.',
  },
  'preflight.nofly-zones-away': {
    pt: 'A rota mantém {margin} m de distância a {n} zonas a não sobrevoar, fora da área.',
    en: 'The route keeps {margin} m from {n} no-overflight zones outside the area.',
  },
  'preflight.nofly-zones-awayOne': {
    pt: 'A rota mantém {margin} m de distância a {n} zona a não sobrevoar, fora da área.',
    en: 'The route keeps {margin} m from {n} no-overflight zone outside the area.',
  },
  'preflight.mag-cal-unplaced': {
    pt: 'Marque o ponto de calibração (cartão 3, «Parâmetros de voo»). Sem ele, o voo de calibração não é exportado.',
    en: 'Mark the calibration point (card 3, “Flight parameters”). Without it, the calibration flight is not exported.',
  },
  'preflight.mag-cal-cells': {
    pt: 'O voo de calibração não está incluído, porque a missão está dividida em células e não tem bases. Marque uma base ou exporte-o à parte no cartão 3.',
    en: 'The calibration flight is not included, because the mission is split into cells and has no bases. Mark a base or export it separately from card 3.',
  },
  'preflight.mag-cal-kept': {
    pt: 'O voo de calibração não está incluído: há voos feitos, e a divisão ficou como na versão anterior, que não o incluía. «Dividir de novo» inclui-o; também pode exportá-lo à parte no cartão 3.',
    en: 'The calibration flight is not included: some flights are done, and the split was kept as in the earlier version, which did not include it. “Split again” includes it; you can also export it separately from card 3.',
  },
  'preflight.mag-cal': {
    pt: 'A calibração é feita no início do primeiro voo: um oito com lados de {side} m, até {h} m acima do solo. Confirme que o local tem pouca variação magnética. Nos outros dias, exporte a calibração à parte em «Medidas da calibração».',
    en: 'The calibration is flown at the start of the first flight: a figure of eight with {side} m sides, up to {h} m above ground. Check that the site has little magnetic variation. On other days, export the calibration separately from “Calibration figure size”.',
  },
  'preflight.mag-cal-apart': {
    pt: 'A calibração é feita num voo próprio: um oito com lados de {side} m, até {h} m acima do solo. Confirme que o local tem pouca variação magnética. Repita este voo (ficheiro «-cal») em cada dia de campo.',
    en: 'The calibration has its own flight: a figure of eight with {side} m sides, up to {h} m above ground. Check that the site has little magnetic variation. Repeat this flight (the “-cal” file) on each field day.',
  },
  'preflight.mag-short-lines': {
    pt: '{n} linhas têm menos de {min} m úteis, depois de retirados {over} m em cada extremo. Reveja o contorno da área ou a direcção das linhas.',
    en: '{n} lines have less than {min} usable m after removing {over} m at each end. Review the area outline or the line direction.',
  },
  'preflight.mag-short-linesOne': {
    pt: '{n} linha tem menos de {min} m úteis, depois de retirados {over} m em cada extremo. Reveja o contorno da área ou a direcção das linhas.',
    en: '{n} line has less than {min} usable m after removing {over} m at each end. Review the area outline or the line direction.',
  },
  'preflight.mag-time-model': {
    pt: 'Os tempos incluem {turn} s por mudança de linha, {fixed} min de descolagem e aterragem e a deslocação à base. Cada linha é prolongada {over} m ({cut} s) em cada extremo.',
    en: 'The times include {turn} s per line change, {fixed} min for take-off and landing, and the travel to the base. Each line is extended {over} m ({cut} s) at each end.',
  },
  'preflight.lidar-gap': {
    pt: 'Falta cobertura LiDAR entre linhas: {area} ({pct} % da área). A maior falha tem {w} m de largura, em {lat}, {lon}, onde a rota passa a {agl} m do solo. Reduza o espaçamento.',
    en: 'LiDAR coverage is missing between lines: {area} ({pct} % of the area). The largest gap is {w} m wide, at {lat}, {lon}, where the route passes {agl} m above ground. Reduce the spacing.',
  },
  'preflight.lidar-gap-edge': {
    pt: 'Falta cobertura LiDAR no limite da área: {area} ({pct} %). A maior falha tem {w} m de largura, em {lat}, {lon}, onde a rota passa a {agl} m do solo.',
    en: 'LiDAR coverage is missing at the area boundary: {area} ({pct} %). The largest gap is {w} m wide, at {lat}, {lon}, where the route passes {agl} m above ground.',
  },
  'preflight.lidar-gap-edge-no-line': {
    pt: 'Falta cobertura LiDAR no limite da área: {area} ({pct} %). A maior falha tem {w} m de largura, em {lat}, {lon}, onde não passa nenhuma linha.',
    en: 'LiDAR coverage is missing at the area boundary: {area} ({pct} %). The largest gap is {w} m wide, at {lat}, {lon}, where no line passes.',
  },
  'preflight.lidar-edge-low': {
    pt: 'Ficam {ha} ha ({pct} % da área) sem cobertura LiDAR no limite da área.',
    en: '{ha} ha ({pct} % of the area) are left without LiDAR coverage at the area boundary.',
  },
  'preflight.lidar-edge-left': {
    pt: 'Ficam {ha} ha ({pct} %) sem cobertura no limite da área. Para os reduzir, aumente a sobreposição lateral ou active a margem.',
    en: '{ha} ha ({pct} %) are left without coverage at the area boundary. To reduce them, increase the side overlap or turn on the margin.',
  },
  'preflight.lidar-overlap-low': {
    pt: 'Pediu {asked} % de sobreposição lateral. Contando com o relevo e com {err} m de erro de posição, o LiDAR pode ficar com {pct} % em {lat}, {lon}, onde a rota passa a {agl} m do solo. Recomenda-se pelo menos {min} %.',
    en: 'You asked for {asked} % side overlap. Allowing for the terrain and a {err} m position error, the LiDAR may get {pct} % at {lat}, {lon}, where the route passes {agl} m above ground. At least {min} % is recommended.',
  },
  'preflight.lidar-overlap-low-spacing': {
    pt: 'Com {s} m entre linhas, e contando com o relevo e com {err} m de erro de posição, a sobreposição lateral do LiDAR pode descer para {pct} % em {lat}, {lon}, onde a rota passa a {agl} m do solo. Recomenda-se pelo menos {min} %.',
    en: 'With {s} m between lines, and allowing for the terrain and a {err} m position error, the LiDAR side overlap may drop to {pct} % at {lat}, {lon}, where the route passes {agl} m above ground. At least {min} % is recommended.',
  },
  'preflight.lidar-too-low': {
    pt: 'A altura de voo ({alt} m) é inferior à distância mínima de medição do LiDAR ({min} m). Aumente a altura.',
    en: 'The flight height ({alt} m) is below the minimum measuring distance of the LiDAR ({min} m). Increase the height.',
  },
  'preflight.open-category-rth': {
    pt: 'O RTH está a {rth} m e excede os {cap} m permitidos na categoria aberta.',
    en: 'RTH is set to {rth} m and exceeds the {cap} m allowed in the Open category.',
  },
  'preflight.face-unverified': {
    pt: 'Não é possível verificar a distância à face com o relevo global. Importe um MDT ou DSM local no separador «Área», cartão 2.',
    en: 'The distance to the face cannot be checked with the global terrain. Import a local DTM or DSM in the “Area” tab, card 2.',
  },
  'preflight.face-clearance': {
    pt: 'A rota passa demasiado perto da face nas passagens {passes}; a folga mínima é {min} m. Aumente o afastamento.',
    en: 'The route passes too close to the face on passes {passes}; the minimum clearance is {min} m. Increase the standoff.',
  },
  'preflight.face-uncovered': {
    pt: 'Ficam {m} m da face sem fotografias, num canto interior. Use uma distância focal menor, altere o afastamento ou faça uma missão para cada parede.',
    en: '{m} m of the face are left without photos, at an inner corner. Use a shorter focal length, change the standoff or plan one mission per wall.',
  },
  'preflight.corridor-uncovered': {
    pt: '{n} passagens do corredor ficam sem cobertura numa curva apertada do eixo. Reduza a meia-largura, suavize a curva ou voe essas passagens à parte.',
    en: '{n} passes of the corridor are left without coverage at a tight bend of the axis. Reduce the half-width, smooth the bend or fly those passes separately.',
  },
  'preflight.corridor-uncoveredOne': {
    pt: '1 passagem do corredor fica sem cobertura numa curva apertada do eixo. Reduza a meia-largura, suavize a curva ou voe essa passagem à parte.',
    en: '1 pass of the corridor is left without coverage at a tight bend of the axis. Reduce the half-width, smooth the bend or fly that pass separately.',
  },
  'preflight.open-category-agl': {
    pt: 'A rota chega a {max} m acima do solo e excede os {cap} m permitidos na categoria aberta. É necessária uma autorização para a categoria específica.',
    en: 'The route reaches {max} m above ground and exceeds the {cap} m allowed in the Open category. An authorisation for the Specific category is required.',
  },
  'preflight.heights-relative': {
    pt: 'As alturas do KMZ são relativas ao ponto de descolagem. Descole na base marcada; sem base, a referência é a cota mínima da área.',
    en: 'The heights in the KMZ are relative to the take-off point. Take off from the marked base; without one, the reference is the lowest elevation of the area.',
  },
  // na face e na órbita, sem base, o zero das alturas é o chão do alvo (#171)
  'preflight.heights-relative-face': {
    pt: 'As alturas do KMZ são relativas ao ponto de descolagem. Descole à cota do primeiro ponto do pé da face ou escolha uma base em «Descolagem e segurança».',
    en: 'The heights in the KMZ are relative to the take-off point. Take off at the elevation of the first point of the foot of the face, or choose a base in “Take-off and safety”.',
  },
  'preflight.heights-relative-orbit': {
    pt: 'As alturas do KMZ são relativas ao ponto de descolagem. Descole à cota do solo no ponto de interesse ou escolha uma base em «Descolagem e segurança».',
    en: 'The heights in the KMZ are relative to the take-off point. Take off at ground level at the point of interest, or choose a base in “Take-off and safety”.',
  },
  'preflight.heights-relative-base': {
    pt: 'As alturas do KMZ são relativas à base {base}. Descole dentro da sua zona de descolagem.',
    en: 'The heights in the KMZ are relative to base {base}. Take off within its take-off zone.',
  },

  /* ---- Descolagem da face e da órbita numa base ---- */
  'preflight.takeoff-base-missing': {
    pt: 'A base {base}, definida para a descolagem, já não existe. Escolha outra.',
    en: 'Base {base}, set for take-off, no longer exists. Choose another.',
  },
  'preflight.takeoff-terrain-missing': {
    pt: 'Carregue o relevo para calcular as alturas a partir da base {base}.',
    en: 'Load the terrain to calculate the heights from base {base}.',
  },
  'preflight.takeoff-above-route': {
    pt: 'A base {base} fica mais alta do que a rota: a altura maior, contada da base, é {h} m, e a exportação pede uma altura positiva. Escolha uma base mais baixa ou descole no chão do alvo.',
    en: 'Base {base} is higher than the route: the greatest height, measured from the base, is {h} m, and the export needs a positive height. Choose a lower base or take off from the target ground.',
  },
  'preflight.takeoff-ref-outside-terrain': {
    pt: 'O relevo carregado não cobre a base {base} e o alvo.',
    en: 'The loaded terrain does not cover base {base} and the target.',
  },

  /* ---- várias bases marcadas e uma rota só ---- */
  'preflight.takeoff-base': {
    pt: 'Esta missão descola da base {base}. As bases {others} não têm voos.',
    en: 'This mission takes off from base {base}. Bases {others} have no flights.',
  },
  'preflight.takeoff-base-one': {
    pt: 'Esta missão descola da base {base}. A base {others} não tem voos.',
    en: 'This mission takes off from base {base}. Base {others} has no flights.',
  },
  'preflight.takeoff-other-crosses': {
    pt: 'Este voo é da base {base}. Não descole da base {other}: a deslocação atravessaria uma zona a não sobrevoar.',
    en: 'This flight belongs to base {base}. Do not take off from base {other}: the travel would cross a no-overflight zone.',
  },
  'preflight.takeoff-other-near': {
    pt: 'Este voo é da base {base}. Não descole da base {other}: a deslocação passaria a {m} m de uma zona a não sobrevoar, e a distância pedida é {margin} m.',
    en: 'This flight belongs to base {base}. Do not take off from base {other}: the travel would pass {m} m from a no-overflight zone, and the requested distance is {margin} m.',
  },

  /* ---- Itens do mesmo código numa tabela (src/mission/preflightGroups.js) ---- */
  // o título ({count} itens), a parte comum das frases e uma coluna por
  // número: nenhum número das frases fica de fora
  'preflight.group.base-zone-drop': {
    pt: '{count} bases com zona de descolagem reduzida',
    en: '{count} bases with a reduced take-off zone',
  },
  'preflight.groupNote.base-zone-drop': {
    pt: 'O terreno tem desnível junto destas bases. Reduza o «Raio da zona» de cada uma para o da tabela ou mova a base para um local plano.',
    en: 'The ground is uneven near these bases. Reduce the “Zone radius” of each one to the value in the table or move the base to flat ground.',
  },
  'preflight.group.base-zone-zero': {
    pt: '{count} bases em terreno com desnível',
    en: '{count} bases on uneven ground',
  },
  'preflight.groupNote.base-zone-zero': {
    pt: 'Descole exactamente no ponto marcado ou mova a base para um local plano.',
    en: 'Take off exactly at the marked point or move the base to flat ground.',
  },
  'preflight.group.base-zone-reduced': {
    pt: '{count} bases com zona de descolagem reduzida',
    en: '{count} bases with a reduced take-off zone',
  },
  'preflight.groupNote.base-zone-reduced': {
    pt: 'Descole dentro da zona reduzida.',
    en: 'Take off within the reduced zone.',
  },
  'preflight.group.base-zone-partial': {
    pt: '{count} bases com falta de dados de relevo',
    en: '{count} bases with missing terrain data',
  },
  'preflight.groupNote.base-zone-partial': {
    pt: 'Carregue relevo que cubra toda a zona de descolagem.',
    en: 'Load terrain covering the whole take-off zone.',
  },
  'preflight.group.base-zone-no-terrain': {
    pt: '{count} bases sem dados de relevo',
    en: '{count} bases without terrain data',
  },
  'preflight.groupNote.base-zone-no-terrain': {
    pt: 'As alturas usam a cota mínima de cada bloco como referência. Mova as bases ou carregue o relevo em falta.',
    en: 'The heights use the lowest elevation of each block as reference. Move the bases or load the missing terrain.',
  },
  'preflight.group.block-no-base': {
    pt: '{count} voos sem base',
    en: '{count} flights without a base',
  },
  'preflight.groupNote.block-no-base': {
    pt: 'Sem base, não é possível verificar as alturas nem a deslocação.',
    en: 'Without a base, the heights and the travel cannot be checked.',
  },
  'preflight.group.block-base-unreachable': {
    pt: '{count} voos demasiado longe da base',
    en: '{count} flights too far from the base',
  },
  'preflight.groupNote.block-base-unreachable': {
    pt: 'Só a deslocação excede os {usable} min úteis da bateria. Escolha outra base.',
    en: 'The travel alone exceeds the {usable} usable min of the battery. Choose another base.',
  },
  'preflight.group.block-vlos': {
    pt: '{count} voos excedem a distância VLOS',
    en: '{count} flights exceed the VLOS range',
  },
  'preflight.groupNote.block-vlos': {
    pt: 'O limite definido para a aeronave é {vlos} m. Na categoria aberta, a aeronave tem de estar sempre à vista. Mude as bases ou acrescente outra.',
    en: 'The limit set for the aircraft is {vlos} m. In the Open category the aircraft must always be in sight. Move the bases or add another.',
  },
  'preflight.group.block-vlos-split': {
    pt: '{count} voos maiores do que a distância VLOS',
    en: '{count} flights larger than the VLOS range',
  },
  'preflight.group.block-vlos-split-grid': {
    pt: '{count} voos maiores do que a distância VLOS',
    en: '{count} flights larger than the VLOS range',
  },
  'preflight.groupNote.block-vlos-split': {
    pt: 'O limite definido para a aeronave é {vlos} m, e estes voos não se vêem inteiros de nenhuma base. Mude a divisão para voos mais pequenos.',
    en: 'The limit set for the aircraft is {vlos} m, and no base sees these flights entirely. Change the split to get smaller flights.',
  },
  'preflight.groupNote.block-vlos-split-grid': {
    pt: 'O limite definido para a aeronave é {vlos} m, e estes voos não se vêem inteiros de nenhuma base. Na grelha de blocos, cada célula é um voo: use células mais pequenas, ou só o contorno da área com a divisão «Bateria».',
    en: 'The limit set for the aircraft is {vlos} m, and no base sees these flights entirely. In the block grid each cell is a flight: use smaller cells, or only the area outline with the “Battery” split.',
  },
  'preflight.group.block-vlos-detour': {
    pt: '{count} voos excedem a distância VLOS ao contornar uma zona',
    en: '{count} flights exceed the VLOS range when going around a zone',
  },
  'preflight.groupNote.block-vlos-detour': {
    pt: 'O limite definido para a aeronave é {vlos} m. Mude a base ou reduza a distância à zona a não sobrevoar.',
    en: 'The limit set for the aircraft is {vlos} m. Move the base or reduce the distance to the no-overflight zone.',
  },
  'preflight.group.block-vlos-zone': {
    pt: '{count} voos com zona de descolagem reduzida pela distância VLOS',
    en: '{count} flights with a take-off zone reduced by the VLOS range',
  },
  'preflight.groupNote.block-vlos-zone': {
    pt: 'Para não exceder os {vlos} m, descole dentro da zona reduzida ou use blocos mais pequenos.',
    en: 'To stay within {vlos} m, take off within the reduced zone or use smaller blocks.',
  },
  'preflight.group.battery-block-base': {
    pt: '{count} voos excedem o tempo útil da bateria',
    en: '{count} flights exceed the usable battery time',
  },
  'preflight.groupNote.battery-block-base': {
    pt: 'O tempo inclui a deslocação à base e o limite é {usable} min. Aproxime a base ou reduza o bloco.',
    en: 'The time includes the travel to the base and the limit is {usable} min. Move the base closer or reduce the block.',
  },
  'preflight.group.battery-block': {
    pt: '{count} voos excedem o tempo útil da bateria',
    en: '{count} flights exceed the usable battery time',
  },
  'preflight.group.battery-block-grid': {
    pt: '{count} voos excedem o tempo útil da bateria',
    en: '{count} flights exceed the usable battery time',
  },
  'preflight.groupNote.battery-block': {
    pt: 'O limite é {usable} min. Divida a missão em mais voos ou aumente a velocidade.',
    en: 'The limit is {usable} min. Split the mission into more flights or increase the speed.',
  },
  'preflight.groupNote.battery-block-grid': {
    pt: 'O limite é {usable} min. Na grelha de blocos, cada célula é um voo: use células mais pequenas, ou só o contorno da área com a divisão «Bateria». Também pode aumentar a velocidade.',
    en: 'The limit is {usable} min. In the block grid each cell is a flight: use smaller cells, or only the area outline with the “Battery” split. You can also increase the speed.',
  },
  'preflight.group.block-viewshed': {
    pt: '{count} voos com troços tapados pelo relevo',
    en: '{count} flights with sections hidden by the terrain',
  },
  'preflight.groupNote.block-viewshed': {
    pt: 'Escolha uma base com melhor visibilidade ou confirme no local.',
    en: 'Choose a base with a better view or check on site.',
  },
  'preflight.group.block-viewshed-minor': {
    pt: '{count} voos com pequenos troços tapados pelo relevo',
    en: '{count} flights with short sections hidden by the terrain',
  },
  'preflight.group.block-radio': {
    pt: '{count} voos com possível perda de sinal de rádio',
    en: '{count} flights with possible loss of radio signal',
  },
  'preflight.groupNote.block-radio': {
    pt: 'O relevo pode enfraquecer o sinal. Escolha uma base mais alta ou confirme no local.',
    en: 'The terrain may weaken the signal. Choose a higher base or check on site.',
  },
  'preflight.group.block-radio-minor': {
    pt: '{count} voos com possível perda de sinal de rádio',
    en: '{count} flights with possible loss of radio signal',
  },
  // o pior caso de um grupo, antes da nota: a tabela vem fechada
  'preflight.worst.base-zone-drop': {
    pt: 'Na base {base}, há {relief} m de desnível a {at} m do ponto e o voo poderia ficar {drop} m mais baixo.',
    en: 'At base {base}, the ground changes by {relief} m at {at} m from the point and the flight could be {drop} m lower.',
  },
  'preflight.worst.base-zone-zero': {
    pt: 'Na base {base}, há {relief} m de desnível a {at} m do ponto e o voo poderia ficar {drop} m mais baixo.',
    en: 'At base {base}, the ground changes by {relief} m at {at} m from the point and the flight could be {drop} m lower.',
  },
  'preflight.worst.block-base-unreachable': {
    pt: 'No voo {flight}, a deslocação demora {min} min.',
    en: 'On flight {flight}, travel takes {min} min.',
  },
  'preflight.worst.block-vlos': {
    pt: 'O voo {flight} chega a {m} m da base {base}.',
    en: 'Flight {flight} reaches {m} m from base {base}.',
  },
  'preflight.worst.block-vlos-split': {
    pt: 'O voo {flight} chega a {m} m da base {base}.',
    en: 'Flight {flight} reaches {m} m from base {base}.',
  },
  'preflight.worst.block-vlos-split-grid': {
    pt: 'O voo {flight} chega a {m} m da base {base}.',
    en: 'Flight {flight} reaches {m} m from base {base}.',
  },
  'preflight.worst.block-vlos-detour': {
    pt: 'O voo {flight} chega a {m} m da base {base}.',
    en: 'Flight {flight} reaches {m} m from base {base}.',
  },
  'preflight.worst.block-vlos-zone': {
    pt: 'No pior caso, o voo {flight} chega a {m} m da base {base}.',
    en: 'In the worst case, flight {flight} reaches {m} m from base {base}.',
  },
  'preflight.worst.battery-block': {
    pt: 'O voo {flight} dura {min} min.',
    en: 'Flight {flight} takes {min} min.',
  },
  'preflight.worst.battery-block-grid': {
    pt: 'O voo {flight} dura {min} min.',
    en: 'Flight {flight} takes {min} min.',
  },
  'preflight.worst.battery-block-base': {
    pt: 'O voo {flight} dura {min} min.',
    en: 'Flight {flight} takes {min} min.',
  },
  'preflight.worst.block-viewshed': {
    pt: 'O relevo tapa {pct} % do voo {flight}, a cerca de {m} m da base {base}.',
    en: 'The terrain hides {pct} % of flight {flight}, at about {m} m from base {base}.',
  },
  'preflight.worst.block-viewshed-minor': {
    pt: 'O relevo tapa {pct} % do voo {flight}, a cerca de {m} m da base {base}.',
    en: 'The terrain hides {pct} % of flight {flight}, at about {m} m from base {base}.',
  },
  'preflight.worst.block-radio': {
    pt: 'O sinal pode falhar em {pct} % do voo {flight}, a cerca de {m} m da base {base}.',
    en: 'The signal may fail on {pct} % of flight {flight}, at about {m} m from base {base}.',
  },
  'preflight.worst.block-radio-minor': {
    pt: 'O sinal pode falhar em {pct} % do voo {flight}, a cerca de {m} m da base {base}.',
    en: 'The signal may fail on {pct} % of flight {flight}, at about {m} m from base {base}.',
  },
  // as colunas: o cabeçalho e a célula, com os params de cada item
  'preflight.col.base': { pt: 'Base', en: 'Base' },
  'preflight.cell.base': { pt: 'Base {base}', en: 'Base {base}' },
  'preflight.col.flight': { pt: 'Voo', en: 'Flight' },
  'preflight.cell.flight': { pt: '{flight}', en: '{flight}' },
  'preflight.col.block': { pt: 'Bloco', en: 'Block' },
  'preflight.cell.block': { pt: '{id}', en: '{id}' },
  'preflight.col.flights': { pt: 'Voos', en: 'Flights' },
  'preflight.cell.flights': { pt: '{flights}', en: '{flights}' },
  'preflight.col.zone': { pt: 'Zona / pedida', en: 'Zone / requested' },
  'preflight.cell.zone': { pt: '{r} / {req} m', en: '{r} / {req} m' },
  'preflight.col.relief': { pt: 'Desnível', en: 'Relief' },
  'preflight.cell.relief': { pt: '{relief} m a {at} m', en: '{relief} m at {at} m' },
  'preflight.col.requested': { pt: 'Zona pedida', en: 'Requested zone' },
  'preflight.cell.requested': { pt: '{req} m', en: '{req} m' },
  'preflight.col.drop': { pt: 'Voo mais baixo', en: 'Flight lower by' },
  'preflight.cell.drop': { pt: '−{drop} m', en: '{drop} m' },
  'preflight.col.noData': { pt: 'Pontos sem relevo', en: 'Points without data' },
  'preflight.cell.noData': { pt: '{n}', en: '{n}' },
  'preflight.col.distance': { pt: 'Distância (pior caso)', en: 'Distance (worst case)' },
  'preflight.cell.distance': { pt: '{m} m', en: '{m} m' },
  'preflight.col.time': { pt: 'Tempo', en: 'Time' },
  'preflight.cell.time': { pt: '{min} min', en: '{min} min' },
  'preflight.col.transit': { pt: 'Deslocação', en: 'Transit' },
  'preflight.cell.transit': { pt: '{transit} min', en: '{transit} min' },
  'preflight.col.transitAlone': { pt: 'Só a deslocação', en: 'Transit alone' },
  'preflight.cell.transitAlone': { pt: '{min} min', en: '{min} min' },
  'preflight.col.hidden': { pt: 'Atrás do relevo', en: 'Behind terrain' },
  'preflight.cell.hidden': { pt: '{pct} %', en: '{pct} %' },
  'preflight.col.hiddenAt': { pt: 'Tapado a', en: 'Blocked at' },
  'preflight.cell.hiddenAt': { pt: '~{m} m', en: '~{m} m' },
  'preflight.col.radio': { pt: 'Rádio em risco', en: 'Radio at risk' },
  'preflight.cell.radio': { pt: '{pct} %', en: '{pct} %' },
  'preflight.col.radioAt': { pt: 'Relevo a', en: 'Terrain at' },
  'preflight.cell.radioAt': { pt: '~{m} m', en: '~{m} m' },
  /* ---- Espaço aéreo (#323) ---- */
  'preflight.airspace-prohibited': { pt: '{name}: {what}', en: '{name}: {what}' },
  'preflight.airspace-restricted': { pt: '{name}: {what}', en: '{name}: {what}' },
  'preflight.airspace-authorization': { pt: '{name}: {what}', en: '{name}: {what}' },
  'preflight.airspace-conditional': { pt: '{name}: {what}', en: '{name}: {what}' },
  'preflight.airspace-notam': { pt: 'NOTAM {name}: {what}', en: 'NOTAM {name}: {what}' },
  'preflight.airspace-coast': { pt: '{name}: {what}', en: '{name}: {what}' },
  'preflight.airspace-know': {
    pt: 'A missão toca {names}: sem restrição ao voo, mas não se podem perturbar as aves nem os aviões.',
    en: 'The mission touches {names}: no flight restriction, but birds and aircraft must not be disturbed.',
  },
  'preflight.airspace-old': {
    pt: 'A cópia das zonas da ANAC é de {when}: pode faltar uma reserva recente. Confirme na ANAC antes do voo.',
    en: 'The copy of the ANAC zones is from {when}: a recent reservation may be missing. Check with ANAC before flying.',
  },
  'preflight.airspace-unread': {
    pt: 'As zonas de voo da ANAC não se leram: consulte-as na página da ANAC antes do voo.',
    en: 'The ANAC flight zones were not read: check them on the ANAC website before flying.',
  },
  'preflight.airspace-aan': {
    pt: 'A lista das interdições temporárias da AAN não se leu, ou é antiga: consulte-a na página da AAN antes do voo.',
    en: 'The AAN list of temporary restrictions was not read, or is old: check it on the AAN website before flying.',
  },
  'preflight.airspace-aan-unread': {
    pt: 'A AAN publica interdições que não se conseguiram desenhar: {names}. Consulte-as na página da AAN.',
    en: 'The AAN publishes restrictions that could not be drawn: {names}. Check them on the AAN website.',
  },
  'preflight.act.airspace': { pt: 'Ver no mapa do espaço aéreo', en: 'See on the airspace map' },
}
