/** Preflight: mensagens dos itens de src/mission/preflight.js (chave = preflight.<code>). */
import { MIN_WAYPOINT_DIST_M } from '../mission/limits/terrain.js'

export default {
  'preflight.title': { pt: 'Preflight', en: 'Preflight' },
  'app.exportBlockedHint': {
    pt: 'Exportação bloqueada pelo preflight: veja a lista no botão «Preflight» do cabeçalho.',
    en: 'Export blocked by the preflight: see the list under the “Preflight” button in the header.',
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
    pt: 'Escolher o ponto no mapa',
    en: 'Pick the point on the map',
  },
  'preflight.act.calibrationFromPoint': {
    pt: 'Descolar do ponto de calibração',
    en: 'Take off from the calibration point',
  },
  'preflight.act.followTerrain': {
    pt: 'Ligar «Seguir terreno»',
    en: 'Turn on “Follow terrain”',
  },
  'preflight.act.blockSlack': {
    pt: 'Refazer os blocos com {pct} % de folga por voo ({n} voos, agora {now})',
    en: 'Recompute the blocks with {pct} % slack per flight ({n} flights, now {now})',
  },
  'preflight.act.blockSide': {
    pt: 'Refazer os blocos com o lado máximo de {m} m ({n} voos, agora {now})',
    en: 'Recompute the blocks with a maximum side of {m} m ({n} flights, now {now})',
  },
  'preflight.act.tightenLines': {
    pt: 'Apertar as linhas para {s} m ({cost})',
    en: 'Tighten the lines to {s} m ({cost})',
  },
  'preflight.act.restoreCells': {
    pt: 'Reactivar todas as células',
    en: 'Re-enable all cells',
  },
  'preflight.act.splitBlocks': {
    pt: 'Mudar a divisão para «Blocos»',
    en: 'Change the split to “Blocks”',
  },
  'preflight.act.setWpml': {
    pt: 'Mudar a versão do WPML para {v}',
    en: 'Change the WPML version to {v}',
  },
  'preflight.readyWarnings': {
    pt: 'Sem bloqueios: pode exportar. Leia os avisos antes de voar.',
    en: 'No blockers: you can export. Read the warnings before flying.',
  },
  'preflight.readyClean': {
    pt: 'Sem bloqueios nem avisos: pode exportar.',
    en: 'No blockers or warnings: you can export.',
  },
  'preflight.noPlanArea': {
    pt: 'sem plano: defina a área (cartão 2)',
    en: 'no plan: define the area (card 2)',
  },
  'preflight.noPlan': { pt: 'sem plano ainda', en: 'no plan yet' },
  'preflight.pillTitle': {
    pt: 'Verificação única antes de exportar: bloqueios, avisos e lembretes da missão activa',
    en: 'Single check before exporting: blockers, warnings and reminders for the active mission',
  },
  'preflight.no-plan': {
    pt: 'Sem plano de voo: defina a área, o eixo, o pé da face ou o POI.',
    en: 'No flight plan yet: define the area, axis, baseline or POI.',
  },
  'preflight.plan-error': {
    pt: 'O plano tem um erro: {error} Corrija-o antes de exportar.',
    en: 'The plan has an error: {error} Fix it before exporting.',
  },
  'preflight.cells-all-off': {
    pt: 'Todas as células da divisão estão desligadas: não há nenhum voo a exportar. Reactive as que quer voar no mapa, ou todas.',
    en: 'Every cell of the split is disabled: there is no flight to export. Re-enable the ones to fly on the map, or all of them.',
  },
  'preflight.cells-too-many': {
    pt: 'A divisão dá demasiadas células ({n}, máximo {max}) e não sai nenhum voo. Aumente o lado do quadrado ou, em «Bateria», o tempo útil por voo ou o «Lado máx. (VLOS)».',
    en: 'The split gives too many cells ({n}, maximum {max}) and no flight comes out. Increase the square side or, in “Battery”, the usable time per flight or the “Max. side (VLOS)”.',
  },
  'preflight.cells-failed': {
    pt: 'A área não se conseguiu dividir em células e não sai nenhum voo. Mude o lado do quadrado, a orientação ou o tempo útil por voo, ou escolha outra divisão.',
    en: 'The area could not be split into cells and no flight comes out. Change the square side, the orientation or the usable time per flight, or choose another split.',
  },
  'preflight.dense-plan': {
    pt: 'Este plano não foi calculado: daria cerca de {n} voos. Aumente o espaçamento entre faixas ou reduza a área, ou mande calculá-lo no aviso por baixo do cabeçalho.',
    en: 'This plan was not calculated: it would give about {n} flights. Increase the line spacing or reduce the area, or have it calculated from the notice below the header.',
  },
  'preflight.photo-pass-unverified': {
    pt: 'Foto por waypoint sem paragem: ainda não foi confirmado em voo que o Pilot 2 dispara ao passar pelo ponto. Confira o número de fotos no primeiro voo, ou escolha «Paragem nos waypoints: Em todos».',
    en: 'Photo per waypoint without stopping: it is not yet confirmed in flight that Pilot 2 fires while passing the point. Check the photo count on the first flight, or choose “Stop at waypoints: At every waypoint”.',
  },
  'preflight.terrain-not-loaded': {
    pt: '«Seguir terreno» está ligado mas não há relevo a cobrir a área; sem ele o KMZ sairia com altura constante, sem seguir o relevo.',
    en: '“Follow terrain” is on but no elevation data covers the area; without it the KMZ would carry a constant height, not following the terrain.',
  },
  'preflight.terrain-loading': {
    pt: 'A descarregar o relevo da rota; a exportação fica disponível quando terminar.',
    en: 'Downloading terrain for the route; export becomes available when it finishes.',
  },
  'preflight.terrain-download-error': {
    pt: 'Não há relevo sob a rota: a descarga falhou ({msg}). Volta a tentar sozinha; pode também tentar já ou importar um MDT.',
    en: 'No terrain under the route: the download failed ({msg}). It retries on its own; you can also retry now or import a DTM.',
  },
  'preflight.terrain-file-outside': {
    pt: 'O MDT importado não chega a toda a rota (o ficheiro acaba antes dela). Importe um MDT que a cubra, ou use o relevo global (~30 m).',
    en: 'The imported DTM does not reach the whole route (the file ends before it). Import a DTM that covers it, or use the global terrain (~30 m).',
  },
  'preflight.terrain-file-error': {
    pt: 'Não há relevo sob a rota: a leitura do MDT importado falhou ({msg}). Importe outro ficheiro ou use o relevo global (~30 m).',
    en: 'No terrain under the route: reading the imported DTM failed ({msg}). Import another file or use the global terrain (~30 m).',
  },
  'preflight.terrain-missing': {
    pt: 'Não há relevo sob a rota: sem ele não se sabe a que altura do solo se voa. Descarregue o relevo global ou importe um MDT que a cubra.',
    en: 'No terrain under the route: without it the height above ground is unknown. Download the global terrain or import a DTM that covers it.',
  },
  'preflight.terrain-error': {
    pt: 'O seguimento do terreno falhou: {msg}',
    en: 'Terrain following failed: {msg}',
  },
  'preflight.too-many-waypoints': {
    pt: '{n} waypoints numa rota excede o limite WPML de {max}: divida a missão em blocos.',
    en: '{n} waypoints in one route exceeds the WPML limit of {max}: split the mission into blocks.',
  },
  'preflight.waypoints-many': {
    pt: '{n} waypoints numa só rota: o Pilot 2 importa lentamente; considere dividir em blocos.',
    en: '{n} waypoints in one route: Pilot 2 imports slowly; consider splitting into blocks.',
  },
  'preflight.speed-above-documented': {
    pt: 'Velocidade de {v} m/s acima dos {max} m/s que a especificação WPML documenta: a transição para a rota sai limitada a {max} m/s, e o Pilot 2 pode limitar a rota. Confirme a velocidade no comando antes de voar.',
    en: 'Speed of {v} m/s above the {max} m/s the WPML specification documents: the transition to the route is capped at {max} m/s, and Pilot 2 may cap the route. Check the speed on the remote controller before flying.',
  },
  'preflight.agl-cap': {
    pt: 'A rota passa a {worst} m do terreno, mais do que o tecto AGL do payload ({cap} m): baixe a altura de voo ou escolha outro payload.',
    en: 'The route is {worst} m above the ground at its highest, more than the payload AGL ceiling ({cap} m): lower the flight height or choose another payload.',
  },
  'preflight.shutter': {
    pt: 'O disparo pede uma foto a cada {s} s e a câmara só faz uma a cada {min} s. Para a sobreposição frontal pedida, voe a {vmax} m/s ou menos; a {v} m/s obtém {pct} %.',
    en: 'The trigger asks for a photo every {s} s and the camera only takes one every {min} s. For the wanted forward overlap, fly at {vmax} m/s or less; at {v} m/s you get {pct} %.',
  },
  'preflight.shutter-step': {
    pt: 'A rota pede uma foto a cada {s} s e a câmara só faz uma a cada {min} s. Para as fotos todas, voe a {vmax} m/s ou menos; a {v} m/s sai uma a cada {m} m.',
    en: 'The route asks for a photo every {s} s and the camera only takes one every {min} s. For all the photos, fly at {vmax} m/s or less; at {v} m/s you get one every {m} m.',
  },
  'preflight.shutter-min': {
    pt: 'O disparo pede uma foto a cada {s} s e a câmara só faz uma a cada {min} s, mesmo a {v} m/s, a velocidade mínima. Obtém {pct} % de sobreposição frontal ({m} m entre fotos). Suba a altura, peça menos sobreposição ou um intervalo maior.',
    en: 'The trigger asks for a photo every {s} s and the camera only takes one every {min} s, even at {v} m/s, the minimum speed. You get {pct} % forward overlap ({m} m between photos). Raise the height, or ask for less overlap or a longer interval.',
  },
  'preflight.shutter-min-step': {
    pt: 'A rota pede uma foto a cada {s} s e a câmara só faz uma a cada {min} s, mesmo a {v} m/s, a velocidade mínima: sai uma a cada {m} m. Reduza a sobreposição entre fotos.',
    en: 'The route asks for a photo every {s} s and the camera only takes one every {min} s, even at {v} m/s, the minimum speed: you get one every {m} m. Reduce the overlap between photos.',
  },
  'preflight.shutter-short-line': {
    pt: 'Em {n} linha(s) com uma zona a não sobrevoar em cada ponta, as fotografias ficam a {s} s uma da outra e a câmara só faz uma a cada {min} s: faltam fotografias aí. Baixe a velocidade ou pare em cada foto.',
    en: 'On {n} line(s) with a no-overflight zone at each end, the photos are {s} s apart and the camera only takes one every {min} s: photos will be missing there. Lower the speed or stop at each photo.',
  },
  'preflight.speed-lowered': {
    pt: 'Voa a {v} m/s, e não aos {asked} m/s pedidos: a câmara precisa de {min} s entre fotos. O ficheiro, os tempos e as baterias contam com {v} m/s.',
    en: 'Flies at {v} m/s, not the {asked} m/s requested: the camera needs {min} s between photos. The file, the times and the batteries use {v} m/s.',
  },
  'preflight.battery': {
    pt: 'Tempo estimado de {min} min excede o tempo útil por voo ({usable} min, já com a reserva de aterragem): divida em blocos.',
    en: 'Estimated {min} min exceeds the usable time per flight ({usable} min, landing reserve included): split into blocks.',
  },
  // um círculo não se parte: um voo só passa o tempo útil com um círculo inteiro
  'preflight.battery-circular': {
    pt: 'Um voo de {min} min excede o tempo útil ({usable} min, já com a reserva de aterragem): um círculo sozinho, com a deslocação, não cabe numa bateria. Reduza o raio, aumente a velocidade ou aproxime a base.',
    en: 'A flight of {min} min exceeds the usable time ({usable} min, landing reserve included): a single circle, with the transit, does not fit one battery. Reduce the radius, raise the speed or move the base closer.',
  },
  'preflight.battery-face': {
    pt: 'A face demora {min} min (com a ida e a volta, se descola de uma base) e cabem {usable} min numa bateria (já com a reserva de aterragem). A face não se divide em voos: trace-a em troços mais curtos, uma missão cada, ou aumente o afastamento ou a velocidade.',
    en: 'The face takes {min} min (out and back included, if it takes off from a base) and one battery gives {usable} min (landing reserve included). The face is not split into flights: draw it in shorter stretches, one mission each, or raise the stand-off or the speed.',
  },
  'preflight.battery-orbit': {
    pt: 'A órbita demora {min} min (com a ida e a volta, se descola de uma base) e cabem {usable} min numa bateria (já com a reserva de aterragem). Com fotografias e dois níveis ou mais, «Exportar um KMZ por nível (ZIP)» faz um voo por nível; senão, reduza os níveis ou aumente a velocidade.',
    en: 'The orbit takes {min} min (out and back included, if it takes off from a base) and one battery gives {usable} min (landing reserve included). With photos and two levels or more, “Export one KMZ per level (ZIP)” makes one flight per level; otherwise reduce the levels or raise the speed.',
  },
  'preflight.battery-orbit-level': {
    pt: 'A órbita demora {min} min com a ida e a volta à base, e cabem {usable} min numa bateria (já com a reserva de aterragem). Um KMZ por nível também não chega: o nível {level} leva {levelMin} min. Aproxime a base, reduza o raio ou aumente a velocidade.',
    en: 'The orbit takes {min} min, out and back to the base included, and one battery gives {usable} min (landing reserve included). One KMZ per level is not enough either: level {level} takes {levelMin} min. Move the base closer, reduce the radius or raise the speed.',
  },
  'preflight.battery-block': {
    pt: 'Voo {flight}: {min} min excede o tempo útil por voo ({usable} min, já com a reserva de aterragem). Reduza o lado das células (no mosaico, o lado; por bateria, o «Lado máx. (VLOS)»), divida mais ou aumente a velocidade.',
    en: 'Flight {flight}: {min} min exceeds the usable time per flight ({usable} min, landing reserve included). Reduce the cell side (in the mosaic, the side; by battery, the “Max. side (VLOS)”), split further or raise the speed.',
  },
  'preflight.battery-block-base': {
    pt: 'Voo {flight} (bloco {id}, base {base}): {min} min com {transit} min de deslocação de ida e volta do pior ponto da zona excede o tempo útil por voo ({usable} min). Aproxime a base ou reduza o lado do bloco.',
    en: 'Flight {flight} (block {id}, base {base}): {min} min including {transit} min of round-trip transit from the worst point of the zone exceeds the usable time per flight ({usable} min). Move the base closer or reduce the block side.',
  },
  'preflight.battery-slack-auto': {
    pt: 'A divisão deixou {pct} % de folga por voo (automática): com {asked} %, a deslocação à base ou o relevo faziam passar voos do tempo útil. Voos na divisão: {n}; com {asked} %, {before}.',
    en: 'The split left {pct} % slack per flight (automatic): with {asked} %, transit to the base or relief put flights over the usable time. Flights in the split: {n}; with {asked} %, {before}.',
  },
  'preflight.battery-side-auto': {
    pt: 'A divisão baixou o lado máximo dos blocos para {m} m (automático): a deslocação à base ou o relevo faziam passar voos do tempo útil, e com os blocos limitados pelo alcance visual a folga por voo não chega. Voos na divisão: {n}; sem isso, {before}.',
    en: 'The split lowered the maximum side of the blocks to {m} m (automatic): transit to the base or relief put flights over the usable time, and with blocks limited by visual range the slack per flight is not enough. Flights in the split: {n}; without it, {before}.',
  },
  'preflight.block-base-unreachable': {
    pt: 'Voo {flight} (bloco {id}): só a deslocação de ida e volta da base {base} leva {min} min, acima dos {usable} min úteis de um conjunto de baterias. Mude a base deste bloco.',
    en: 'Flight {flight} (block {id}): the round trip from base {base} alone takes {min} min, above the {usable} usable minutes of one battery set. Change this block’s base.',
  },
  'preflight.block-vlos': {
    pt: 'Voo {flight} (bloco {id}) longe demais da base {base} para VLOS: {m} m no pior caso (descolando na orla da zona), acima da distância VLOS da aeronave ({vlos} m). Mude a base do bloco ou aproxime-a.',
    en: 'Flight {flight} (block {id}) beyond visual line of sight from base {base}: {m} m in the worst case (taking off at the edge of the zone), above the aircraft’s VLOS range ({vlos} m). Change the block’s base or move it closer.',
  },
  'preflight.block-vlos-detour': {
    pt: 'Voo {flight} (bloco {id}): o contorno de uma zona a não sobrevoar leva a aeronave a {m} m da base {base} no pior caso (descolando na orla da zona), acima da distância VLOS ({vlos} m). As linhas, sozinhas, ficavam dentro dela. Mude a base para um sítio de onde o voo não tenha de contornar a zona, ou reduza a distância pedida a ela.',
    en: 'Flight {flight} (block {id}): going around a no-overflight zone takes the aircraft {m} m from base {base} in the worst case (taking off at the edge of the zone), above the VLOS range ({vlos} m). The lines alone would be within it. Move the base to where the flight does not have to go around the zone, or reduce the distance requested to it.',
  },
  'preflight.block-vlos-zone': {
    pt: 'Voo {flight} (bloco {id}): só se vê inteiro porque o relevo reduziu a zona da base {base} a {r} m ({m} m no pior caso, para {vlos} m de alcance visual). É maior do que o alcance deixa com a zona pedida de {req} m: não se afaste da base mais do que a zona reduzida, ou use uma divisão que corte as linhas.',
    en: 'Flight {flight} (block {id}): it can be seen whole only because the terrain reduced the zone of base {base} to {r} m ({m} m in the worst case, for {vlos} m of visual range). It is larger than the range allows with the requested {req} m zone: do not move away from the base beyond the reduced zone, or use a split that cuts the lines.',
  },
  'preflight.block-viewshed': {
    pt: 'Voo {flight}: {pct} % do bloco fica atrás do relevo visto da base {base}, tapado a ~{m} m. A aeronave sai da vista do piloto: mude ou suba a base, ou confirme no campo (bacias de visão no mapa).',
    en: 'Flight {flight}: {pct} % of the block is behind the terrain seen from base {base}, blocked at ~{m} m. The aircraft leaves the pilot’s sight: move or raise the base, or check in the field (viewsheds on the map).',
  },
  'preflight.block-viewshed-minor': {
    pt: 'Voo {flight}: {pct} % do bloco fica atrás do relevo visto da base {base} (tapado a ~{m} m).',
    en: 'Flight {flight}: {pct} % of the block is behind the terrain seen from base {base} (blocked at ~{m} m).',
  },
  'preflight.block-radio': {
    pt: 'Voo {flight}: {pct} % do bloco com o sinal de rádio em risco visto da base {base}: à vista, mas o relevo entra na zona de Fresnel (60 % a 2,4 GHz) a ~{m} m. Pode perder a ligação do comando: suba o comando ou a base, ou confirme no campo.',
    en: 'Flight {flight}: {pct} % of the block with the radio signal at risk from base {base}: in sight, but the terrain enters the Fresnel zone (60 % at 2.4 GHz) at ~{m} m. The controller link may drop: raise the controller or the base, or check in the field.',
  },
  'preflight.block-radio-minor': {
    pt: 'Voo {flight}: {pct} % do bloco com o sinal de rádio em risco visto da base {base} (relevo na zona de Fresnel a ~{m} m).',
    en: 'Flight {flight}: {pct} % of the block with the radio signal at risk from base {base} (terrain in the Fresnel zone at ~{m} m).',
  },
  'preflight.block-no-base': {
    pt: 'Voo {flight} (bloco {id}) sem base: não se sabe de onde descola nem a que cota se referem as alturas.',
    en: 'Flight {flight} (block {id}) has no base: neither the take-off point nor the reference elevation of its heights is known.',
  },
  'preflight.base-zone-no-terrain': {
    pt: 'A base {base} está fora do relevo carregado: as alturas dos voos {flights} não têm cota de referência conhecida (assumiu-se a mínima de cada bloco). Mova a base para dentro do relevo ou carregue relevo que a cubra.',
    en: 'Base {base} is outside the loaded elevation data: flights {flights} have no known reference elevation (each block’s lowest point was assumed). Move the base inside the elevation data or load terrain that covers it.',
  },
  'preflight.base-zone-reduced': {
    pt: 'Zona da base {base} reduzida a {r} m (pedidos {req} m): {relief} m de desnível a {at} m da base. Descole a menos de {r} m do ponto marcado.',
    en: 'Zone of base {base} reduced to {r} m ({req} m requested): {relief} m of relief at {at} m from the base. Take off within {r} m of the marked point.',
  },
  'preflight.base-zone-drop': {
    pt: 'Zona da base {base} reduzida a {r} m (pedidos {req} m): {relief} m de desnível a {at} m da base. Descolar até {req} m do ponto pode pôr o voo {drop} m mais baixo do que o planeado: descole a menos de {r} m, ou mova a base para um sítio plano.',
    en: 'Zone of base {base} reduced to {r} m ({req} m requested): {relief} m of relief at {at} m from the base. Taking off up to {req} m from the point may fly {drop} m lower than planned: take off within {r} m, or move the base to flat ground.',
  },
  'preflight.base-zone-zero': {
    pt: 'A zona da base {base} ficou sem raio: já a {at} m do ponto há {relief} m de desnível, e descolar até {req} m pode pôr o voo {drop} m mais baixo. Descole no ponto marcado, ou mova a base para um sítio plano.',
    en: 'The zone of base {base} has no radius left: {relief} m of relief already at {at} m from the point, and taking off up to {req} m away may fly {drop} m lower. Take off at the marked point, or move the base to flat ground.',
  },
  'preflight.route-vlos': {
    pt: 'A rota chega a {m} m da base no pior ponto da zona, acima da distância VLOS da aeronave ({vlos} m). Mova a base, divida a área em blocos com bases, ou voe com observadores.',
    en: 'The route reaches {m} m from the base at the worst point of the zone, beyond the aircraft’s VLOS range ({vlos} m). Move the base, split the area into blocks with bases, or fly with observers.',
  },
  'preflight.terrain-doubt-offset': {
    pt: 'As cotas do MDT importado andam pelos {own} m e as do relevo global pelos {global} m: confirme a unidade e a escala do ficheiro antes de voar.',
    en: 'The imported DTM has elevations around {own} m and the global terrain around {global} m: check the file’s unit and scale before flying.',
  },
  'preflight.terrain-doubt-relief': {
    pt: 'O desnível do MDT importado é {ratio} vezes o do relevo global: confirme a unidade e a escala do ficheiro antes de voar.',
    en: 'The relief of the imported DTM is {ratio} times that of the global terrain: check the file’s unit and scale before flying.',
  },
  'preflight.terrain-doubt-range': {
    pt: 'O MDT importado tem cotas de {min} a {max} m, que não há neste sítio: confirme a unidade e a escala do ficheiro antes de voar.',
    en: 'The imported DTM has elevations from {min} to {max} m, which do not exist here: check the file’s unit and scale before flying.',
  },
  'preflight.terrain-datum-ellipsoidal': {
    pt: 'O MDT declara alturas elipsoidais ({model}): as alturas relativas continuam certas, mas não compare cotas deste ficheiro com fontes ortométricas.',
    en: 'The DTM declares ellipsoidal heights ({model}): relative heights are still right, but do not compare its elevations with orthometric sources.',
  },
  'preflight.overlap-uncertain': {
    pt: 'No pior caso do posicionamento {mode} e do relevo, a sobreposição cai para {front} % frontal / {side} % lateral, abaixo do mínimo habitual (60 / 50 %).',
    en: 'In the worst case of {mode} positioning and relief, overlap drops to {front} % forward / {side} % side, below the usual minimum (60 / 50 %).',
  },
  'preflight.blur': {
    pt: 'A esta velocidade o arrastamento a 1/500 s é de {px} px ({cm} cm): fixe uma exposição mais curta ou reduza a velocidade.',
    en: 'At this speed the motion blur at 1/500 s is {px} px ({cm} cm): use a shorter exposure or reduce speed.',
  },
  'preflight.route-duplicate-waypoint': {
    pt: `A rota tem {n} par(es) de waypoints consecutivos a menos de ${MIN_WAYPOINT_DIST_M} m (o primeiro no voo {flight}, em {lat}, {lon}). A DJI pede mais de 2 m entre eles, e aqui guarda-se uma folga: a aeronave salta o ponto e a missão não sai como planeada. Aumente o intervalo entre fotos ou o espaçamento entre linhas, ou dispare por distância em vez de foto por waypoint.`,
    en: `The route has {n} pair(s) of consecutive waypoints closer than ${MIN_WAYPOINT_DIST_M} m (the first on flight {flight}, at {lat}, {lon}). DJI asks for more than 2 m between them, and a margin is kept here: the aircraft skips the waypoint and the mission does not run as planned. Increase the photo interval or the line spacing, or trigger by distance instead of a photo per waypoint.`,
  },
  'preflight.route-duplicate-waypoint-corridor': {
    pt: `A rota tem {n} par(es) de waypoints consecutivos a menos de ${MIN_WAYPOINT_DIST_M} m (o primeiro no voo {flight}, em {lat}, {lon}). A DJI pede mais de 2 m entre eles, e aqui guarda-se uma folga: a aeronave salta o ponto e a missão não sai como planeada. Aumente o intervalo entre fotos ou dispare por distância em vez de foto por waypoint; se for no eixo, afaste ou retire um dos vértices.`,
    en: `The route has {n} pair(s) of consecutive waypoints closer than ${MIN_WAYPOINT_DIST_M} m (the first on flight {flight}, at {lat}, {lon}). DJI asks for more than 2 m between them, and a margin is kept here: the aircraft skips the waypoint and the mission does not run as planned. Increase the photo interval or trigger by distance instead of a photo per waypoint; if it is on the axis, move or remove one of the vertices.`,
  },
  'preflight.route-duplicate-waypoint-circular': {
    pt: `A rota tem {n} par(es) de waypoints consecutivos a menos de ${MIN_WAYPOINT_DIST_M} m (o primeiro no voo {flight}, em {lat}, {lon}). A DJI pede mais de 2 m entre eles, e aqui guarda-se uma folga: a aeronave salta o ponto e a missão não sai como planeada. Aumente o raio ou baixe a sobreposição ao longo do círculo ou entre círculos.`,
    en: `The route has {n} pair(s) of consecutive waypoints closer than ${MIN_WAYPOINT_DIST_M} m (the first on flight {flight}, at {lat}, {lon}). DJI asks for more than 2 m between them, and a margin is kept here: the aircraft skips the waypoint and the mission does not run as planned. Increase the radius or lower the overlap along the circle or between circles.`,
  },
  'preflight.route-duplicate-waypoint-face': {
    pt: `A rota tem {n} par(es) de waypoints consecutivos a menos de ${MIN_WAYPOINT_DIST_M} m (o primeiro no voo {flight}, em {lat}, {lon}). A DJI pede mais de 2 m entre eles, e aqui guarda-se uma folga: a aeronave salta o ponto e a missão não sai como planeada. Baixe a sobreposição ou aumente a distância à face.`,
    en: `The route has {n} pair(s) of consecutive waypoints closer than ${MIN_WAYPOINT_DIST_M} m (the first on flight {flight}, at {lat}, {lon}). DJI asks for more than 2 m between them, and a margin is kept here: the aircraft skips the waypoint and the mission does not run as planned. Lower the overlap or increase the distance to the face.`,
  },
  'preflight.route-duplicate-waypoint-orbit': {
    pt: `A rota tem {n} par(es) de waypoints consecutivos a menos de ${MIN_WAYPOINT_DIST_M} m (o primeiro no voo {flight}, em {lat}, {lon}). A DJI pede mais de 2 m entre eles, e aqui guarda-se uma folga: a aeronave salta o ponto e a missão não sai como planeada. Aumente o raio ou baixe a sobreposição entre fotos, ou grave em vídeo.`,
    en: `The route has {n} pair(s) of consecutive waypoints closer than ${MIN_WAYPOINT_DIST_M} m (the first on flight {flight}, at {lat}, {lon}). DJI asks for more than 2 m between them, and a margin is kept here: the aircraft skips the waypoint and the mission does not run as planned. Increase the radius or lower the overlap between photos, or record video.`,
  },
  'preflight.route-climb-rate': {
    pt: 'Subida de {rate} m/s exigida no voo {flight}, a partir de {lat}, {lon} ({n} segmento(s) acima da velocidade máxima de subida da aeronave): a rota vai atrasar-se ou o Pilot 2 vai suavizá-la. Reduza a velocidade ou a tolerância do seguimento de terreno.',
    en: 'Climb of {rate} m/s required on flight {flight}, from {lat}, {lon} ({n} segment(s) above the aircraft’s maximum climb rate): the route will lag or Pilot 2 will smooth it. Reduce the speed or the terrain-following tolerance.',
  },
  'preflight.route-climb-rate-face': {
    pt: 'Subida de {rate} m/s exigida ao passar de uma passagem à seguinte, a partir de {lat}, {lon} ({n} segmento(s) acima da velocidade máxima de subida da aeronave): a rota vai atrasar-se ou o Pilot 2 vai suavizá-la. Reduza a velocidade.',
    en: 'Climb of {rate} m/s required between one pass and the next, from {lat}, {lon} ({n} segment(s) above the aircraft’s maximum climb rate): the route will lag or Pilot 2 will smooth it. Reduce the speed.',
  },
  'preflight.route-climb-rate-orbit': {
    pt: 'Subida de {rate} m/s exigida ao passar de um nível ao seguinte, a partir de {lat}, {lon} ({n} segmento(s) acima da velocidade máxima de subida da aeronave): a rota vai atrasar-se ou o Pilot 2 vai suavizá-la. Reduza a velocidade ou a altura entre níveis.',
    en: 'Climb of {rate} m/s required between one level and the next, from {lat}, {lon} ({n} segment(s) above the aircraft’s maximum climb rate): the route will lag or Pilot 2 will smooth it. Reduce the speed or the height between levels.',
  },
  'preflight.route-descent-rate': {
    pt: 'Descida de {rate} m/s exigida no voo {flight}, a partir de {lat}, {lon} ({n} segmento(s) acima da velocidade máxima de descida da aeronave): a rota vai atrasar-se, e a aeronave passa mais alto do que o planeado. Reduza a velocidade.',
    en: 'Descent of {rate} m/s required on flight {flight}, from {lat}, {lon} ({n} segment(s) above the aircraft’s maximum descent rate): the route will lag, and the aircraft passes higher than planned. Reduce the speed.',
  },
  'preflight.route-long-segment': {
    pt: 'Segmento de {km} km no voo {flight}, a partir de {lat}, {lon}: confirme que o segmento atravessa terreno seguro à altura de deslocação.',
    en: '{km} km segment on flight {flight}, from {lat}, {lon}: confirm the segment crosses safe terrain at transit height.',
  },
  'preflight.base-far': {
    pt: 'Base a {km} km da área: a deslocação conta na bateria e o regresso tem de a cobrir. Confirme que é o ponto real de descolagem.',
    en: 'Base {km} km from the area: the transit counts against the battery and the return has to cover it. Confirm it is the real take-off point.',
  },
  'preflight.base-unreachable': {
    pt: 'Base a {km} km da área: só a deslocação de ida e volta leva {min} min, acima dos {usable} min úteis de um conjunto de baterias. Mova a base para junto da área.',
    en: 'Base {km} km from the area: the round trip alone takes {min} min, above the {usable} usable minutes of one battery set. Move the base next to the area.',
  },
  'preflight.base-no-terrain': {
    pt: 'A base está fora do relevo carregado: assumiu-se a descolagem à cota mínima da área ({elev} m) no perfil, na vista 3D, na folga ao solo e no seguimento de terreno. Mova a base para dentro do relevo para ter alturas exactas.',
    en: 'The base is outside the loaded elevation data: take-off is assumed at the lowest elevation of the area ({elev} m) for the profile, the 3D view, the ground clearance and terrain following. Move the base inside the elevation data for exact heights.',
  },
  'preflight.no-base-relief': {
    pt: 'Sem base numa área com {relief} m de desnível: assumiu-se a descolagem à cota mínima ({elev} m), o lado seguro. A descolar mais alto a rota fica mais alta do que o planeado (menos detalhe); a descolar fora e abaixo da área, mais baixa. Marque a base para ter alturas exactas.',
    en: 'No base in an area with {relief} m of relief: take-off is assumed at the lowest elevation ({elev} m), the safe side. Taking off higher puts the route higher than planned (less detail); taking off outside and below the area, lower. Mark the base for exact heights.',
  },
  'preflight.terrain-collision': {
    pt: 'A rota entra no relevo: {m} m abaixo do solo no pior ponto. Suba a altura de voo ou ligue «Seguir terreno».',
    en: 'The route goes into the terrain: {m} m below ground at the worst point. Raise the flight height or turn on “Follow terrain”.',
  },
  'preflight.clearance-low': {
    pt: 'Folga mínima ao solo de {m} m, abaixo de 15 m. Suba a altura de voo ou ligue «Seguir terreno».',
    en: 'Minimum ground clearance of {m} m, below 15 m. Raise the flight height or turn on “Follow terrain”.',
  },
  // a face e a órbita não têm altura de voo nem «Seguir terreno» (#171)
  'preflight.terrain-collision-face': {
    pt: 'A rota entra no relevo: {m} m abaixo do solo no pior ponto. Com várias passagens, a mais baixa sobe com mais «Afastamento»; com uma só, sobe com mais «Altura da face». Se o pé da face muda de cota, trace-a a começar pela ponta mais alta: as alturas contam dela.',
    en: 'The route goes into the terrain: {m} m below ground at the worst point. With several passes, the lowest one rises with a larger “Standoff”; with a single pass, with a larger “Face height”. If the foot of the face changes elevation, draw it starting from the highest end: the heights count from there.',
  },
  'preflight.terrain-collision-orbit': {
    pt: 'A rota entra no relevo: {m} m abaixo do solo no pior ponto. Suba o «Primeiro nível» da órbita: os outros sobem com ele.',
    en: 'The route goes into the terrain: {m} m below ground at the worst point. Raise the “First level” of the orbit: the others rise with it.',
  },
  'preflight.clearance-low-follow': {
    pt: 'Folga mínima ao solo de {m} m, abaixo de 15 m, já com «Seguir terreno». Suba a altura de voo.',
    en: 'Minimum ground clearance of {m} m, below 15 m, already with “Follow terrain”. Raise the flight height.',
  },
  'preflight.clearance-low-mag': {
    pt: 'Folga mínima ao solo de {m} m: mais baixo do que os {h} m pedidos com {tol} m de tolerância. Veja onde no perfil de elevação; se o relevo o pedir, suba a altura de voo.',
    en: 'Minimum ground clearance of {m} m: lower than the requested {h} m with {tol} m of tolerance. See where in the elevation profile; if the terrain calls for it, raise the flight height.',
  },
  'preflight.clearance-low-face': {
    pt: 'Folga mínima ao solo de {m} m, abaixo de 15 m. Com várias passagens, a mais baixa sobe com mais «Afastamento»; com uma só, sobe com mais «Altura da face». Se o pé da face muda de cota, trace-a a começar pela ponta mais alta: as alturas contam dela.',
    en: 'Minimum ground clearance of {m} m, below 15 m. With several passes, the lowest one rises with a larger “Standoff”; with a single pass, with a larger “Face height”. If the foot of the face changes elevation, draw it starting from the highest end: the heights count from there.',
  },
  'preflight.clearance-low-orbit': {
    pt: 'Folga mínima ao solo de {m} m, abaixo de 15 m. Suba o «Primeiro nível» da órbita: os outros sobem com ele.',
    en: 'Minimum ground clearance of {m} m, below 15 m. Raise the “First level” of the orbit: the others rise with it.',
  },
  'preflight.terrain-holes': {
    pt: 'Sem relevo em {n} de {total} pontos da rota ({pct} %), o primeiro em {lat}, {lon}: a rota atravessa um buraco do modelo (tile em falta ou zona sem dados do MDT), onde o seguimento de terreno e a folga ao solo não sabem a que altura do solo se voa. Volte a carregar o relevo ou importe um MDT que cubra a rota.',
    en: 'No elevation data at {n} of {total} route points ({pct} %), the first at {lat}, {lon}: the route crosses a hole in the model (a missing tile or a no-data area of the DTM), where terrain following and ground clearance cannot know the height above ground. Reload the elevation data or import a DTM that covers the route.',
  },
  'preflight.transit-collision': {
    pt: 'A deslocação entre a base e a rota (voo {flight}) entra no relevo: {m} m abaixo do solo a {h} m acima da base. A aeronave sobe na descolagem à altura do 1.º waypoint (ou à altura de segurança na descolagem) e voa a direito até ele; no fim regressa a {rth} m acima da descolagem (RTH, escrito no KMZ). Mova a base para o lado de cá do relevo ou aproxime-a da rota, suba a altura de voo, ou comece a rota noutro ponto.',
    en: 'The transit between the base and the route (flight {flight}) goes into the terrain: {m} m below ground at {h} m above the base. The aircraft climbs at take-off to the first waypoint’s height (or the take-off safety height) and flies straight to it; at the end it returns at {rth} m above take-off (the RTH written in the KMZ). Move the base to this side of the terrain or closer to the route, raise the flight height, or start the route elsewhere.',
  },
  'preflight.transit-low': {
    pt: 'Folga mínima de {m} m na deslocação entre a base e a rota (voo {flight}, a {h} m acima da base), abaixo de 15 m.',
    en: 'Minimum clearance of {m} m on the transit between the base and the route (flight {flight}, at {h} m above the base), below 15 m.',
  },
  'preflight.transit-holes': {
    pt: 'Sem relevo em {n} pontos da deslocação entre a base e a rota (voo {flight}): não se sabe se a aeronave passa por cima do terreno. Volte a carregar o relevo, importe um MDT que cubra a base e o caminho até à rota, ou mude a base.',
    en: 'No elevation data at {n} points of the transit between the base and the route (flight {flight}): whether the aircraft clears the terrain is unknown. Reload the elevation data, import a DTM that covers the base and the way to the route, or move the base.',
  },
  'preflight.return-collision': {
    pt: 'Um regresso à base a meio do voo {flight} (perda de sinal ou bateria baixa) entraria no relevo: {m} m abaixo do solo, a partir de {lat}, {lon}, com a altura de regresso de {rth} m. Escreva uma altura de regresso de {need} m ou mais, ou mude a base.',
    en: 'A return to base midway through flight {flight} (signal loss or low battery) would go into the terrain: {m} m below ground, from {lat}, {lon}, with a return height of {rth} m. Set a return height of {need} m or more, or move the base.',
  },
  'preflight.return-low': {
    pt: 'Um regresso à base a meio do voo {flight} (perda de sinal ou bateria baixa) passaria a {m} m do solo, a partir de {lat}, {lon}, com a altura de regresso de {rth} m. Com {need} m fica acima dos 15 m.',
    en: 'A return to base midway through flight {flight} (signal loss or low battery) would pass {m} m above ground, from {lat}, {lon}, with a return height of {rth} m. With {need} m it stays above 15 m.',
  },
  'preflight.vlos-no-base': {
    pt: '{n} de {total} voos não cabem no alcance visual: no voo {flight}, mesmo do centro, há pontos a {m} m, e podiam estar a {r} m (alcance de {vlos} m menos a zona de descolagem de {zone} m). Divida em «Bateria» ou «Quadrícula» («Blocos» na Geofísica), que cortam as linhas; se já está dividida assim, reparta a área por vários projectos.',
    en: '{n} of {total} flights do not fit within visual range: in flight {flight}, even from its centre, some points are {m} m away, and they could be {r} m away ({vlos} m of range minus the {zone} m take-off zone). Split by “Battery” or “Tiles” (“Blocks” in Geophysics), which cut the lines; if it is already split that way, divide the area into several projects.',
  },
  'preflight.vlos-zone-short': {
    pt: 'Com {vlos} m de alcance visual e uma zona de descolagem de {zone} m, um voo só podia ir a {r} m do seu centro, e a divisão não corta abaixo de {min} m. {n} de {total} voos passam disso (o voo {flight} vai a {m} m) e não se vêem inteiros de toda a zona. Reduza o raio da zona para {need} m ou menos na «Configuração».',
    en: 'With {vlos} m of visual range and a {zone} m take-off zone, a flight could only reach {r} m from its centre, and the split does not cut below {min} m. {n} of {total} flights go beyond that (flight {flight} reaches {m} m) and cannot be seen whole from all of the zone. Reduce the zone radius to {need} m or less in “Settings”.',
  },
  'preflight.base-zone-partial': {
    pt: 'A zona da base {base} tem {n} pontos sem relevo: a cota mínima e o desnível só contam a parte com dados. Carregue relevo que cubra a zona inteira.',
    en: 'The take-off zone of base {base} has {n} points without elevation data: the minimum elevation and relief only count the covered part. Load elevation data that covers the whole zone.',
  },
  'preflight.gimbal-range': {
    pt: 'Inclinação do gimbal de {worst}° pedida fora do que o payload alcança ({min}° a {max}°): o KMZ sai recortado ao limite. Ajuste a inclinação.',
    en: 'Gimbal pitch of {worst}° requested outside what the payload reaches ({min}° to {max}°): the KMZ is clamped to the limit. Adjust the pitch.',
  },
  'preflight.no-base': {
    pt: 'Sem ponto de base: a deslocação não conta para a bateria e as alturas referem-se à cota mínima do relevo debaixo da rota.',
    en: 'No base point: transit is not counted against the battery and heights refer to the minimum terrain elevation under the route.',
  },
  'preflight.no-base-beside': {
    pt: 'Sem ponto de base: cada voo conta só a deslocação de uma base junto dele, a menor possível, e as alturas referem-se à cota mínima do relevo debaixo da rota. Marque as bases para os voos contarem a deslocação real.',
    en: 'No base point: each flight only counts the transit of a base beside it, the shortest possible, and heights refer to the minimum terrain elevation under the route. Mark the bases so that flights count the real transit.',
  },
  'preflight.no-base-centre': {
    pt: 'Sem ponto de base: a deslocação conta-se a partir do centro de cada voo e as alturas referem-se à cota mínima do relevo debaixo da rota. Marque a base para verificar o caminho até à rota e o regresso.',
    en: 'No base point: transit is counted from the centre of each flight and heights refer to the minimum terrain elevation under the route. Mark the base to check the way to the route and the return.',
  },
  'preflight.unverified-combo': {
    pt: 'Primeiro voo desta combinação ({aircraft} + {payload}, {mode}): ainda não há KMZ confirmado no Pilot 2. No primeiro voo conte as fotos, confira as alturas e a lente, e registe na matriz de compatibilidade (manual de QA, §16 «Primeiro voo de cada modo»).',
    en: 'First flight of this combination ({aircraft} + {payload}, {mode}): no KMZ confirmed in Pilot 2 yet. On the first flight count the photos, check the heights and the lens, and record it in the compatibility matrix (QA manual, §16 “First flight of each mode”).',
  },
  'preflight.unverified-combo-mag': {
    pt: 'Primeiro voo desta combinação ({aircraft} + {payload}, {mode}): ainda não há KMZ confirmado no Pilot 2. No primeiro voo confirme que a missão abre no comando, confira as alturas, a velocidade e as curvas, verifique que o magnetómetro gravou o voo inteiro, e registe na matriz de compatibilidade (manual de QA, §16 «Primeiro voo de cada modo»).',
    en: 'First flight of this combination ({aircraft} + {payload}, {mode}): no KMZ confirmed in Pilot 2 yet. On the first flight check that the mission opens on the controller, check the heights, the speed and the turns, verify that the magnetometer recorded the whole flight, and record it in the compatibility matrix (QA manual, §16 “First flight of each mode”).',
  },
  'preflight.unverified-combo-enums': {
    pt: 'Primeiro voo desta combinação ({aircraft} + {payload}, {mode}), com os enums do payload {enums}: vêm de ficheiros escritos pelo Pilot 2 num M300 e estão fora da tabela de suporte do Cloud API da DJI, e nenhum comando importou ainda um KMZ desta aplicação com eles. Importe-o no comando antes do dia de campo, confirme que o aceita e que reconhece o payload, e registe na matriz de compatibilidade (VALIDACAO §5.4, com a alternativa se o comando o recusar).',
    en: 'First flight of this combination ({aircraft} + {payload}, {mode}), with the payload enums {enums}: they come from files written by Pilot 2 on an M300 and are outside the product support table of DJI’s Cloud API, and no controller has yet imported a KMZ from this app with them. Import it on the controller before the field day, check that it is accepted and the payload recognised, and record it in the compatibility matrix (VALIDACAO §5.4, with the workaround if the controller refuses it).',
  },
  'preflight.wpml-version': {
    pt: 'O KMZ declara o WPML {v} (escolhido em «Versão do WPML»), com os elementos da {base}: só a {base} tem voo confirmado. Se o comando aceitar ou recusar, registe-o na matriz de compatibilidade (VALIDACAO §5).',
    en: 'The KMZ declares WPML {v} (chosen in “WPML version”), with the elements of {base}: only {base} has a confirmed flight. Whether the controller accepts or refuses it, record it in the compatibility matrix (VALIDACAO §5).',
  },
  'preflight.custom-enums-missing': {
    pt: 'Falta escolher a aeronave e a câmara que o KMZ declara ao Pilot 2 (Área › cartão 1 › Mais opções › «O que o KMZ declara»). Com «Personalizado» não há omissão: o comando abre a missão com o que estiver escrito no ficheiro.',
    en: 'Choose the aircraft and the camera the KMZ declares to Pilot 2 (Area › card 1 › More options › “What the KMZ declares”). With “Custom” there is no default: the controller opens the mission with whatever the file says.',
  },
  'preflight.custom-enums-missing-payload': {
    pt: 'Falta escolher a câmara que o KMZ declara ao Pilot 2 (Área › cartão 1 › Mais opções › «O que o KMZ declara»). Com o payload «Personalizado» não há omissão: o comando abre a missão com a câmara que estiver escrita no ficheiro.',
    en: 'Choose the camera the KMZ declares to Pilot 2 (Area › card 1 › More options › “What the KMZ declares”). With the “Custom” payload there is no default: the controller opens the mission with the camera written in the file.',
  },
  'preflight.custom-enums-confirm': {
    pt: 'Este projecto declara {aircraft} + {payload} no KMZ, e é assim que o Pilot 2 abre a missão. Eram os valores de omissão de «Personalizado» nas versões anteriores: confirme-os ou escolha os certos (Área › cartão 1 › Mais opções › «O que o KMZ declara»).',
    en: 'This project declares {aircraft} + {payload} in the KMZ, and that is how Pilot 2 opens the mission. They were the “Custom” defaults in earlier versions: confirm them or choose the right ones (Area › card 1 › More options › “What the KMZ declares”).',
  },
  'preflight.custom-enums-confirm-payload': {
    pt: 'Este projecto declara a câmara {payload} no KMZ, e é com ela que o Pilot 2 abre a missão. Era o valor de omissão do payload «Personalizado» nas versões anteriores: confirme-a ou escolha a certa (Área › cartão 1 › Mais opções › «O que o KMZ declara»).',
    en: 'This project declares the camera {payload} in the KMZ, and Pilot 2 opens the mission with it. It was the “Custom” payload default in earlier versions: confirm it or choose the right one (Area › card 1 › More options › “What the KMZ declares”).',
  },
  'preflight.custom-enums-declared': {
    pt: 'O KMZ declara ao Pilot 2: {aircraft} + {payload} (escolhidos em «O que o KMZ declara»). O comando abre a missão com esta aeronave e esta câmara.',
    en: 'The KMZ declares to Pilot 2: {aircraft} + {payload} (chosen in “What the KMZ declares”). The controller opens the mission with this aircraft and this camera.',
  },
  'preflight.custom-enums-declared-payload': {
    pt: 'O KMZ declara ao Pilot 2 a câmara {payload} (escolhida em «O que o KMZ declara»). O comando abre a missão com esta câmara.',
    en: 'The KMZ declares the camera {payload} to Pilot 2 (chosen in “What the KMZ declares”). The controller opens the mission with this camera.',
  },
  'preflight.wpml-version-aircraft': {
    pt: 'O KMZ declara o WPML {v}, e o Pilot 2 escreve o {ref} nesta aeronave. Escolha o {ref} em «Versão do WPML».',
    en: 'The KMZ declares WPML {v}, and Pilot 2 writes {ref} on this aircraft. Choose {ref} in “WPML version”.',
  },
  'preflight.pointcloud-unconfirmed': {
    pt: 'Exportação por confirmar: {settings} sem valor confirmado por um ficheiro do Pilot 2. Falta uma rota do Pilot 2 com o Matrice 400 e a L3 assim configurada. O planeamento (faixa, densidade, tempos) é válido.',
    en: 'Export not yet confirmed: {settings} without a value confirmed by a Pilot 2 file. A Pilot 2 route with the Matrice 400 and the L3 so configured is missing. The planning (swath, density, times) is valid.',
  },
  'preflight.pointcloud-area-only': {
    pt: 'A Zenmuse L3 só se exporta na área: noutros modos o KMZ não leva as ordens de gravação da nuvem, e o voo não recolhia nada. Falta uma rota do Pilot 2 com a L3 neste modo.',
    en: 'The Zenmuse L3 is only exported in the area mode: in other modes the KMZ carries no point-cloud recording commands, and the flight would collect nothing. A Pilot 2 route with the L3 in this mode is missing.',
  },
  'preflight.pointcloud-photo-overlap': {
    pt: 'As fotos da L3 ficam com {pct} % de sobreposição frontal em vez dos {asked} % pedidos: a esta altura a câmara não dispara mais depressa do que uma vez a cada 2 s. Voe a {vmax} m/s ou menos, suba, ou aceite menos sobreposição. A nuvem de pontos não é afectada.',
    en: 'The L3 photos get {pct} % front overlap instead of the {asked} % requested: at this height the camera cannot fire faster than once every 2 s. Fly at {vmax} m/s or less, fly higher, or accept less overlap. The point cloud is not affected.',
  },
  'preflight.p1-focus-first': {
    pt: 'P1: o KMZ manda focar no primeiro ponto da rota e fixar o foco, como o Pilot 2. Confirme a nitidez nas primeiras fotos. Os pontos de inspecção não levam ordem de focagem.',
    en: 'P1: the KMZ autofocuses at the first point of the route and locks the focus, as Pilot 2 does. Check the sharpness of the first photos. Inspection points carry no focus command.',
  },
  'preflight.p1-focus-unset': {
    pt: 'P1: com a câmara nesta inclinação o KMZ não manda focar, e ela fica com o foco que tiver. Foque à mão no alvo antes de começar.',
    en: 'P1: with the camera at this pitch the KMZ does not set the focus, and the camera keeps whatever it had. Focus by hand on the target before starting.',
  },
  'preflight.return-holes': {
    pt: 'Falta relevo debaixo de um possível regresso à base a meio do voo {flight}: não se sabe se a altura de regresso chega. Carregue relevo que cubra o espaço entre a rota e a base.',
    en: 'Elevation data is missing under a possible return to base midway through flight {flight}: whether the return height is enough is unknown. Load elevation data that covers the space between the route and the base.',
  },
  'preflight.mag-reciprocal-split': {
    pt: 'Nenhuma linha se voa nos dois sentidos dentro do mesmo voo: não coube na bateria, e a diferença medida leva também o desnível entre voos. Divida por «Blocos», ou por blocos mais curtos, use uma bateria com mais tempo útil, ou desligue o voo de calibração se é ele que enche este voo.',
    en: 'No line is flown in both directions within the same flight: it did not fit the battery, and the measured difference also includes the offset between flights. Split by “Blocks”, or by shorter blocks, use a battery with more useful time, or turn the calibration flight off if it is what fills this flight.',
  },
  'preflight.pointcloud-imu-off': {
    pt: 'Calibração do IMU desligada: como no Pilot 2, a aeronave deixa de parar nos extremos das linhas e a nuvem grava-se de uma vez, com as viragens, as ligações e as zonas de exclusão que a rota atravesse. O voo é mais curto, mas a DJI recomenda a calibração para a precisão da trajectória da L3.',
    en: 'IMU calibration off: as in Pilot 2, the aircraft no longer stops at the line ends and the cloud is recorded in one go, including turns, links and any exclusion zones the route crosses. The flight is shorter, but DJI recommends the calibration for the trajectory accuracy of the L3.',
  },
  'preflight.pointcloud-wpml-version': {
    pt: 'O KMZ declara o WPML {v}, e a rota de referência do Matrice 400 com a L3 foi escrita pelo Pilot 2 com o {ref}. Escolha o {ref} em «Versão do WPML».',
    en: 'The KMZ declares WPML {v}, and the Matrice 400 + L3 reference route was written by Pilot 2 with {ref}. Choose {ref} in “WPML version”.',
  },
  'preflight.pointcloud-reference': {
    pt: 'L3: as acções seguem as rotas do Pilot 2. Com a calibração do IMU: gravação e fotos no troço útil de cada linha, paragem nos extremos e {min} min de calibração por voo, contados nos tempos. A linha de optimização de elevação que o Pilot 2 acrescenta não é incluída.',
    en: 'L3: the actions follow the Pilot 2 routes. With IMU calibration: recording and photos on the useful stretch of each line, a stop at the ends and {min} min of calibration per flight, counted in the times. The elevation optimisation line that Pilot 2 adds is not included.',
  },
  'preflight.pointcloud-reference-continuous': {
    pt: 'L3 sem a calibração do IMU na rota: grava de uma vez, do início da primeira linha ao fim da última, com as mudanças de linha incluídas e curvas sem paragem. A ida e a volta à base não se gravam. Calibre o IMU à mão antes e depois do levantamento. A linha de optimização de elevação que o Pilot 2 acrescenta não é incluída.',
    en: 'L3 without the IMU calibration on the route: it records in one go, from the start of the first line to the end of the last, line changes included, with turns without stopping. The way from and to the base is not recorded. Calibrate the IMU by hand before and after the survey. The elevation optimisation line that Pilot 2 adds is not included.',
  },
  'preflight.pair-blocked': {
    pt: 'Exportação por confirmar: não se conhecem os valores WPML de {payload} em {aircraft}.',
    en: 'Export not yet confirmed: the WPML values of {payload} on {aircraft} are not known.',
  },
  'preflight.standin-flown': {
    pt: 'O KMZ declara ao Pilot 2 a câmara {standIn} no lugar de {payload}, que a DJI não lista. Não escreve nenhuma acção de câmara nem de gimbal. Uma missão com estes valores já voou em {aircraft}.',
    en: 'The KMZ declares the camera {standIn} to Pilot 2 in place of {payload}, which DJI does not list. It writes no camera or gimbal action. A mission with these values has already flown on {aircraft}.',
  },
  'preflight.standin-unflown': {
    pt: 'Primeiro voo: o KMZ declara ao Pilot 2 a câmara {standIn} no lugar de {payload}, que a DJI não lista, e ainda nenhum {aircraft} voou assim. A rota só abre se o Pilot 2 a aceitar sem essa câmara montada, o que está por verificar. Antes do levantamento, carregue o KMZ no comando e confirme que a missão abre e se carrega para a aeronave.',
    en: 'First flight: the KMZ declares the camera {standIn} to Pilot 2 in place of {payload}, which DJI does not list, and no {aircraft} has flown this way yet. The route opens only if Pilot 2 accepts it without that camera fitted, which has not been verified. Before the survey, load the KMZ on the controller and confirm that the mission opens and uploads to the aircraft.',
  },
  'preflight.mag-mode-unsupported': {
    pt: 'O magnetómetro só se planeia no modo Área (linhas paralelas com seguimento de terreno). Os outros modos são da câmara.',
    en: 'The magnetometer is planned only in Area mode (parallel lines with terrain follow). The other modes are for the camera.',
  },
  'preflight.mag-needs-terrain-follow': {
    pt: 'Levantamento magnético sem seguimento de terreno: a altura acima do solo variaria com o relevo, e com ela a amplitude das anomalias. Carregue o relevo e ligue o seguimento de terreno.',
    en: 'Magnetic survey without terrain follow: the height above ground would vary with the relief, and the anomaly amplitude with it. Load the terrain and turn terrain follow on.',
  },
  'preflight.mag-reid-over': {
    pt: 'Linhas a {s} m com {h} m de altura (razão {r}): acima de 2 × altura nem o mapa do campo total fica bem amostrado entre linhas (Reid, 1980). Aproxime as linhas até {max} m ou suba a altura.',
    en: 'Lines {s} m apart at {h} m height (ratio {r}): above 2 × height not even the total-field map is properly sampled between lines (Reid, 1980). Bring the lines to {max} m or fly higher.',
  },
  'preflight.mag-objective-derivatives': {
    pt: 'Objectivo «derivadas e tilt»: pede linhas até 1 × altura ({max} m); a {s} m com {h} m de altura (razão {r}) as derivadas e o ângulo de tilt não são fiáveis.',
    en: 'Objective "derivatives and tilt": needs lines up to 1 × height ({max} m); at {s} m with {h} m height (ratio {r}) derivatives and tilt angle are not reliable.',
  },
  'preflight.mag-objective-modelling': {
    pt: 'Objectivo «modelação»: pede linhas até 0,5 × altura ({max} m); a {s} m com {h} m de altura (razão {r}) a modelação fica mal constrangida entre linhas.',
    en: 'Objective "modelling": needs lines up to 0.5 × height ({max} m); at {s} m with {h} m height (ratio {r}) modelling is poorly constrained between lines.',
  },
  'preflight.mag-reid-map': {
    pt: 'Compromisso assumido: linhas a {s} m com {h} m de altura (razão {r}) servem o mapa do campo total; as derivadas e o ângulo de tilt não são fiáveis (pedem razão ≤ 1) e a modelação também não (≤ 0,5). Critérios de Reid (1980), com as fontes à superfície.',
    en: 'Trade-off taken: lines {s} m apart at {h} m height (ratio {r}) serve the total-field map; derivatives and tilt angle are not reliable (they need ratio ≤ 1), nor is modelling (≤ 0.5). Reid (1980) criteria, with sources at the surface.',
  },
  'preflight.mag-reid-derivatives': {
    pt: 'Linhas a {s} m com {h} m de altura (razão {r}): servem o mapa do campo total, as derivadas e o ângulo de tilt; a modelação pede razão ≤ 0,5 (Reid, 1980).',
    en: 'Lines {s} m apart at {h} m height (ratio {r}): they serve the total-field map, derivatives and tilt angle; modelling needs ratio ≤ 0.5 (Reid, 1980).',
  },
  'preflight.mag-reid-modelling': {
    pt: 'Linhas a {s} m com {h} m de altura (razão {r}): servem o mapa do campo total, as derivadas e a modelação (Reid, 1980).',
    en: 'Lines {s} m apart at {h} m height (ratio {r}): they serve the total-field map, derivatives and modelling (Reid, 1980).',
  },
  'preflight.mag-source-lost': {
    pt: 'Voo a {h} m para uma fonte de interesse de {src} m: perde-se o detalhe das fontes mais pequenas do que a altura.',
    en: 'Flying at {h} m for a source of interest of {src} m: the detail of sources smaller than the height is lost.',
  },
  'preflight.mag-lines-oblique': {
    pt: 'As linhas fazem {ang}° com a direcção das estruturas; devem ser perpendiculares (90°), ou uma estrutura alongada fica mal amostrada.',
    en: 'The lines make {ang}° with the strike of the structures; they should be perpendicular (90°), or an elongated structure is poorly sampled.',
  },
  'preflight.mag-no-control': {
    pt: 'Sem linhas de controlo: uma fonte alongada paralela às linhas confunde-se com um erro de nível e é retirada em parte pelo nivelamento. Ligue-as na gaveta «Desenho do levantamento» (a cada 5 a 10 espaçamentos, regra prática).',
    en: 'No control lines: an elongated source parallel to the lines is mistaken for a level error and partly removed by levelling. Turn them on in the “Survey design” drawer (every 5 to 10 spacings, rule of thumb).',
  },
  'preflight.mag-control-few': {
    pt: '{n} de {total} linhas sem dois cruzamentos válidos com linhas de controlo, a 30 m ou mais um do outro: com um cruzamento não se estima a deriva ao longo da linha, sem nenhum a linha não é nivelada. São linhas com menos de 100 m úteis, que o processamento recusa, linhas que nenhuma vizinha acompanha, ou linhas de um voo que só leva uma.',
    en: '{n} of {total} lines without two valid crossings with control lines, 30 m or more apart: one crossing cannot estimate drift along the line, and with none the line is not levelled. They are lines with less than 100 m of useful length, which processing rejects, lines with no neighbour alongside, or lines of a flight that carries only one.',
  },
  'preflight.mag-flight-no-control': {
    pt: 'Sem linhas de controlo: {flights}. As linhas destes voos não se podem nivelar com as dos outros. Uma linha de controlo cruza duas linhas ou mais: mude a divisão, a zona ou o contorno para estas linhas irem com as do lado.',
    en: 'No control lines: {flights}. The lines of these flights cannot be levelled with the others. A control line crosses two lines or more: change the split, the zone or the outline so that these lines go with the ones beside them.',
  },
  'preflight.mag-flights-unlinked': {
    pt: 'Os {n} voos ficam em {groups} grupos sem nenhum cruzamento nem linha em comum: não há como medir a diferença de nível entre grupos. Ligue a sobreposição de uma linha entre voos. Se já estiver ligada, há faixas sem nenhuma linha de controlo em comum (cada voo só repete linhas da sua faixa): acrescente linhas de controlo ou mude a direcção das linhas.',
    en: 'The {n} flights fall into {groups} groups with no crossing or line in common: the level difference between groups cannot be measured. Turn on a one-line overlap between flights. If it is already on, some strips share no control line (each flight only repeats lines of its own strip): add control lines or change the line direction.',
  },
  'preflight.mag-flights-unlinked-cells': {
    pt: 'Os {n} voos ficam em {groups} grupos sem nenhum cruzamento nem linha em comum: não há como medir a diferença de nível entre grupos. Nesta divisão nenhum voo repete nem cruza linhas de outro, e nem a sobreposição nem mais linhas de controlo o mudam: divida por «Blocos», com linhas de controlo.',
    en: 'The {n} flights fall into {groups} groups with no crossing or line in common: the level difference between groups cannot be measured. In this split no flight repeats or crosses lines of another, and neither the overlap nor more control lines change that: split by “Blocks”, with control lines.',
  },
  'preflight.mag-flights-unlinked-area': {
    pt: 'Os {n} voos ficam em {groups} grupos sem nenhum cruzamento nem linha em comum: não há como medir a diferença de nível entre grupos. Por «Faixas» a sobreposição entre voos não entra: ligue as linhas de controlo, que cruzam as linhas de todos, ou divida por «Blocos».',
    en: 'The {n} flights fall into {groups} groups with no crossing or line in common: the level difference between groups cannot be measured. With “Strips” the overlap between flights does not apply: turn on the control lines, which cross the lines of all flights, or split by “Blocks”.',
  },
  'preflight.mag-flights-unlinked-grid': {
    pt: 'Os {n} voos ficam em {groups} grupos sem nenhum cruzamento nem linha em comum: não há como medir a diferença de nível entre grupos. Com uma grelha importada cada célula é um voo só com as suas linhas, e nem a sobreposição, nem as linhas de controlo, nem a divisão o mudam: para os ligar, importe só o contorno da área e divida por «Blocos».',
    en: 'The {n} flights fall into {groups} groups with no crossing or line in common: the level difference between groups cannot be measured. With an imported grid each cell is a flight with only its own lines, and neither the overlap, nor the control lines, nor the split change that: to link them, import only the area outline and split by “Blocks”.',
  },
  'preflight.mag-coarse-terrain': {
    pt: 'Voo a {h} m com o relevo global, de cerca de 30 m de resolução: abaixo de {min} m, o erro do modelo e o que ele não tem (árvores, postes, linhas eléctricas) são da ordem da altura de voo. Importe um MDS local, que tem o que está acima do chão.',
    en: 'Flying at {h} m on the global elevation model, about 30 m in resolution: below {min} m, the model error and what it leaves out (trees, poles, power lines) are of the order of the flight height. Import a local DSM, which has what stands above the ground.',
  },
  'preflight.mag-bare-terrain': {
    pt: 'Voo a {h} m sobre um ficheiro indicado como MDT, que só tem o chão: abaixo de {min} m, árvores, postes e linhas eléctricas ficam à altura de voo sem a aplicação os ver. Importe um MDS, ou marque o ficheiro como MDS se o for.',
    en: 'Flying at {h} m on a file marked as a DTM, which only has the ground: below {min} m, trees, poles and power lines reach the flight height without the app seeing them. Import a DSM, or mark the file as a DSM if it is one.',
  },
  'preflight.mag-cal-far': {
    pt: 'O ponto do voo de calibração está a {km} km da área. Se ficou de outra missão, escolha-o de novo no mapa.',
    en: 'The calibration flight point is {km} km from the area. If it was left over from another mission, pick it again on the map.',
  },
  'preflight.mag-cal-alone': {
    pt: 'A figura de calibração não cabe no alcance visual ou na bateria junto com as linhas, e faz um voo só seu, o primeiro. Para poupar esse voo, escolha um ponto mais perto das linhas ou, se o que falta é bateria, reduza o lado dos quadrados.',
    en: 'The calibration figure does not fit within visual range or the battery together with the lines, and is flown as a flight of its own, the first one. To save that flight, pick a point closer to the lines or, if the battery is what falls short, reduce the side of the squares.',
  },
  'preflight.mag-cal-stand': {
    pt: 'Voo de calibração: descole e fique no ponto de calibração; a figura (raio de {r} m) vê-se de lá.',
    en: 'Calibration flight: take off and stay at the calibration point; the figure ({r} m radius) can be seen from there.',
  },
  'preflight.mag-cal-from-base': {
    pt: 'Voo de calibração: descola da base {base} e volta a ela; a figura fica a {m} m no máximo.',
    en: 'Calibration flight: it takes off from base {base} and returns to it; the figure is at most {m} m away.',
  },
  'preflight.mag-cal-base-vlos': {
    pt: 'Voo de calibração: a figura não se vê inteira da base {base}, a mais próxima: chega a {m} m, com {vlos} m de alcance visual. Descole do ponto de calibração, ou escolha um ponto mais perto de uma base.',
    en: 'Calibration flight: the figure cannot be seen whole from base {base}, the nearest one: it reaches {m} m, with {vlos} m of visual range. Take off from the calibration point, or pick a point closer to a base.',
  },
  'preflight.mag-cal-no-terrain': {
    pt: 'O ponto de calibração está fora do relevo carregado: as alturas do voo {flight}, que descola de lá, não têm cota de referência conhecida (assumiu-se a mínima debaixo da figura). Mude o ponto ou carregue relevo que o cubra.',
    en: 'The calibration point is outside the loaded elevation data: flight {flight}, which takes off there, has no known reference elevation for its heights (the lowest point under the figure was assumed). Move the point or load terrain that covers it.',
  },
  'preflight.mag-cal-vlos': {
    pt: 'Voo de calibração: a figura tem {r} m de raio e não se vê inteira, nem do ponto de calibração, com {vlos} m de alcance visual. Reduza o lado dos quadrados (gaveta do cartão 3, «Medidas da calibração»).',
    en: 'Calibration flight: the figure has a {r} m radius and cannot be seen whole, not even from the calibration point, with {vlos} m of visual range. Reduce the side of the squares (card 3 drawer, “Calibration figure size”).',
  },
  // o ficheiro avulso da figura, em células, onde ela não está no plano (#261)
  'preflight.mag-cal-file-point': {
    pt: 'Voo de calibração à parte: o ponto está fora do relevo carregado, e o ficheiro não se exporta. A missão não é afectada. Mude o ponto ou carregue relevo que o cubra.',
    en: 'Separate calibration flight: the point is outside the loaded elevation data, and the file is not exported. The mission is not affected. Move the point or load terrain that covers it.',
  },
  'preflight.mag-cal-file-base': {
    pt: 'Voo de calibração à parte: a base {base}, de onde descola, está fora do relevo carregado, e o ficheiro não se exporta. A missão não é afectada. Descole do ponto de calibração ou carregue relevo que cubra a base.',
    en: 'Separate calibration flight: base {base}, where it takes off, is outside the loaded elevation data, and the file is not exported. The mission is not affected. Take off from the calibration point or load terrain that covers the base.',
  },
  'preflight.mag-cal-file-transit-holes': {
    pt: 'Voo de calibração à parte: falta relevo em {n} pontos entre a base {base} e a figura, e o ficheiro não se exporta. A missão não é afectada. Descole do ponto de calibração ou carregue relevo que cubra o caminho.',
    en: 'Separate calibration flight: no elevation data at {n} points between base {base} and the figure, and the file is not exported. The mission is not affected. Take off from the calibration point or load terrain that covers the way.',
  },
  'preflight.mag-cal-file-transit': {
    pt: 'Voo de calibração à parte: entre a base {base} e a figura a aeronave entra {m} m no relevo, e o ficheiro não se exporta. A missão não é afectada. Descole do ponto de calibração, ou suba a altura de segurança na descolagem e a de regresso.',
    en: 'Separate calibration flight: between base {base} and the figure the aircraft goes {m} m into the terrain, and the file is not exported. The mission is not affected. Take off from the calibration point, or raise the take-off safety height and the return height.',
  },
  'preflight.mag-cal-file-transit-low': {
    pt: 'Voo de calibração à parte: entre a base {base} e a figura a aeronave passa a {m} m do solo, abaixo de 15 m. Descole do ponto de calibração, ou suba a altura de segurança na descolagem e a de regresso.',
    en: 'Separate calibration flight: between base {base} and the figure the aircraft passes {m} m above the ground, below 15 m. Take off from the calibration point, or raise the take-off safety height and the return height.',
  },
  'preflight.mag-cal-battery': {
    pt: 'Voo de calibração {flight}: {min} min excede o tempo útil por voo ({usable} min, já com a reserva de aterragem). Reduza o lado da figura, ou aproxime-a da base.',
    en: 'Calibration flight {flight}: {min} min exceeds the usable time per flight ({usable} min, landing reserve included). Reduce the side of the figure, or bring it closer to the base.',
  },
  'preflight.mag-cal-file-battery': {
    pt: 'Voo de calibração à parte: {min} min com a ida e a volta, acima dos {usable} min úteis. Reduza o lado dos quadrados ou aproxime o ponto de onde descola.',
    en: 'Separate calibration flight: {min} min including the way out and back, above the {usable} useful min. Reduce the side of the squares or bring the point closer to where it takes off.',
  },
  'preflight.mag-cal-file-terrain': {
    pt: 'Voo de calibração à parte: falta relevo em {n} de {total} pontos da figura, o primeiro em {lat}, {lon}, e o ficheiro não se exporta. A missão não é afectada. Mude o ponto, reduza o lado dos quadrados ou carregue relevo que cubra a figura.',
    en: 'Separate calibration flight: no elevation data at {n} of {total} points of the figure, the first at {lat}, {lon}, and the file is not exported. The mission is not affected. Move the point, reduce the side of the squares or load terrain that covers the figure.',
  },
  'preflight.mag-cal-file-nofly': {
    pt: 'Voo de calibração à parte: a figura atravessa uma zona a não sobrevoar, em {lat}, {lon}, e o ficheiro não se exporta. A missão não é afectada. Mude o ponto ou reduza o lado dos quadrados.',
    en: 'Separate calibration flight: the figure crosses a no-overflight zone, at {lat}, {lon}, and the file is not exported. The mission is not affected. Move the point or reduce the side of the squares.',
  },
  'preflight.mag-cal-file-nofly-base': {
    pt: 'Voo de calibração à parte: a base {base}, de onde descola, está dentro de uma zona a não sobrevoar ou perto de mais dela, e o ficheiro não se exporta. A missão não é afectada. Mude a base ou descole do ponto de calibração.',
    en: 'Separate calibration flight: base {base}, where it takes off, is inside a no-overflight zone or too close to it, and the file is not exported. The mission is not affected. Move the base or take off from the calibration point.',
  },
  'preflight.mag-cal-file-nofly-path': {
    pt: 'Voo de calibração à parte: não há caminho entre o sítio de onde descola e a figura que respeite a distância às zonas a não sobrevoar, e o ficheiro não se exporta. A missão não é afectada. Mude o ponto de calibração.',
    en: 'Separate calibration flight: no path between the take-off place and the figure keeps the distance to the no-overflight zones, and the file is not exported. The mission is not affected. Move the calibration point.',
  },
  'preflight.mag-cal-file-nofly-zone': {
    pt: 'Voo de calibração à parte: na base {base}, descole a menos de {r} m da marca, e não dos {req} m da zona de descolagem. De mais longe, a recta até à figura pode passar a menos de {margin} m de uma zona a não sobrevoar.',
    en: 'Separate calibration flight: at base {base}, take off less than {r} m from the mark, not the {req} m of the take-off zone. From farther away, the straight line to the figure can pass less than {margin} m from a no-overflight zone.',
  },
  'preflight.mag-cal-file-near': {
    pt: 'Voo de calibração à parte: a figura passa a {m} m de uma zona a não sobrevoar, menos do que a distância pedida de {margin} m (em {lat}, {lon}). Mude o ponto ou reduza o lado dos quadrados.',
    en: 'Separate calibration flight: the figure passes {m} m from a no-overflight zone, less than the requested {margin} m (at {lat}, {lon}). Move the point or reduce the side of the squares.',
  },
  'preflight.mag-cal-file-collision': {
    pt: 'Voo de calibração à parte: a figura entra {m} m no relevo, e o ficheiro não se exporta. A missão não é afectada. Mude o ponto ou suba a altura de calibração.',
    en: 'Separate calibration flight: the figure goes {m} m into the terrain, and the file is not exported. The mission is not affected. Move the point or raise the calibration height.',
  },
  'preflight.mag-cal-file-low': {
    pt: 'Voo de calibração à parte: folga mínima ao solo de {m} m, abaixo de 15 m. Suba a altura de calibração.',
    en: 'Separate calibration flight: minimum ground clearance of {m} m, below 15 m. Raise the calibration height.',
  },
  'preflight.mag-crossing-height': {
    pt: 'Em {n} de {total} cruzamentos, a linha e a linha de controlo passam a alturas diferentes (até {m} m). O campo muda com a altura, e o nivelamento não corrige essa diferença: reduza a tolerância do seguimento de terreno ou voe mais alto.',
    en: 'At {n} of {total} crossings, the line and the control line fly at different heights (up to {m} m). The field changes with height, and levelling does not correct that difference: reduce the terrain follow tolerance or fly higher.',
  },
  'preflight.mag-tolerance': {
    pt: 'Tolerância do seguimento de terreno de {tol} m em vez dos {asked} m pedidos: com o magnetómetro não passa de um vigésimo da altura nem do que o espaçamento admite (Reid, 1980).',
    en: 'Terrain follow tolerance of {tol} m instead of the requested {asked} m: with the magnetometer it does not exceed a twentieth of the height nor what the line spacing allows (Reid, 1980).',
  },
  'preflight.mag-source-between': {
    pt: 'Linhas a {s} m para fontes de {src} m: chega para o mapa, mas uma fonte isolada pode ficar entre duas linhas. Para a detectar, o espaçamento não deve passar do tamanho dela.',
    en: 'Lines {s} m apart for {src} m sources: enough for the map, but an isolated source can fall between two lines. To detect it, the spacing should not exceed its size.',
  },
  'preflight.mag-few-lines': {
    pt: 'Só {n} linhas de levantamento: com menos de {min} a malha é quase só interpolação. Reduza o espaçamento ou alargue a área.',
    en: 'Only {n} survey lines: with fewer than {min} the grid is mostly interpolation. Reduce the spacing or enlarge the area.',
  },
  'preflight.mag-reciprocal-missing': {
    pt: 'As linhas nos dois sentidos não entram neste plano: precisam de um voo com três linhas seguidas, em sentidos alternados, e que as ligações entre elas não saiam do seu chão. Use blocos maiores ou menos espaço entre linhas.',
    en: 'The lines in both directions are not in this plan: they need a flight with three consecutive lines in alternating directions, with links between them that do not leave its ground. Use larger blocks or less space between lines.',
  },
  'preflight.mag-reciprocal-flight': {
    pt: 'As linhas nos dois sentidos vão à cabeça do voo {flight}: a diferença entre as duas passagens mede-se nesse voo.',
    en: 'The lines in both directions are at the start of flight {flight}: the difference between the two passes is measured in that flight.',
  },
  'preflight.mag-edge': {
    pt: 'A cerca de 100 m do limite da área, a redução ao polo e o ângulo de tilt são pouco fiáveis, porque dependem do campo de fora, que não é medido. A área desenhada deve incluir essa margem (ou ligue «Margem»).',
    en: 'Within about 100 m of the area limit, reduction to the pole and tilt angle are unreliable, because they depend on the field outside, which is not measured. The drawn area should include that margin (or turn "Margin" on).',
  },
  'preflight.mag-speed-unvalidated': {
    pt: 'Magnetómetro a {v} m/s: o sensor fixo ao trem só foi voado a {max} m/s. Acima disso nem a montagem nem o modelo de tempo foram confirmados.',
    en: 'Magnetometer at {v} m/s: the sensor fixed to the landing gear was only flown at {max} m/s. Above that neither the mounting nor the time model has been confirmed.',
  },
  'preflight.nofly-crossed': {
    pt: 'A rota cruza uma zona a não sobrevoar em {n} troço(s); o primeiro no voo {flight}, em {lat}, {lon}. Mude a orientação das linhas, a divisão em voos ou a distância à zona.',
    en: 'The route crosses a no-overflight zone on {n} leg(s); the first in flight {flight}, at {lat}, {lon}. Change the line direction, the split into flights or the distance to the zone.',
  },
  'preflight.nofly-crossed-flat': {
    pt: 'A rota cruza uma zona a não sobrevoar em {n} troço(s); o primeiro no voo {flight}, em {lat}, {lon}. As ligações só contornam a zona com o seguimento de terreno: carregue o relevo e ligue-o.',
    en: 'The route crosses a no-overflight zone on {n} leg(s); the first in flight {flight}, at {lat}, {lon}. Links only go around the zone with terrain follow: load the terrain and turn it on.',
  },
  'preflight.nofly-crossed-cal': {
    pt: 'A figura de calibração cruza uma zona a não sobrevoar, em {lat}, {lon}. Mude o ponto de calibração para longe da zona, ou reduza o lado dos quadrados.',
    en: 'The calibration figure crosses a no-overflight zone, at {lat}, {lon}. Move the calibration point away from the zone, or reduce the side of the squares.',
  },
  'preflight.nofly-near-cal': {
    pt: 'A figura de calibração passa a {m} m de uma zona a não sobrevoar, menos do que a distância pedida de {margin} m (em {lat}, {lon}). Mude o ponto de calibração para longe da zona, ou reduza o lado dos quadrados.',
    en: 'The calibration figure passes {m} m from a no-overflight zone, less than the requested {margin} m (at {lat}, {lon}). Move the calibration point away from the zone, or reduce the side of the squares.',
  },
  'preflight.nofly-crossed-mode': {
    pt: 'A rota cruza uma zona a não sobrevoar em {n} troço(s); o primeiro no voo {flight}, em {lat}, {lon}. Neste modo a rota não contorna as zonas: mude-a, ou use o separador «Área».',
    en: 'The route crosses a no-overflight zone on {n} leg(s); the first in flight {flight}, at {lat}, {lon}. In this mode the route does not go around the zones: change it, or use the "Area" tab.',
  },
  'preflight.nofly-curve': {
    pt: 'Os waypoints ficam fora da zona a não sobrevoar, mas uma curva corta o canto e entra nela (voo {flight}, em {lat}, {lon}), e nenhum contorno o evita. Aumente a distância à zona; se for junto da base, também serve mudá-la de sítio.',
    en: 'The waypoints stay out of the no-overflight zone, but a turn cuts the corner and enters it (flight {flight}, at {lat}, {lon}), and no detour avoids it. Increase the distance to the zone; if it is next to the base, moving the base also works.',
  },
  'preflight.nofly-curve-near': {
    pt: 'Uma curva corta o canto e passa a {m} m de uma zona a não sobrevoar, menos do que a distância pedida de {margin} m (voo {flight}, em {lat}, {lon}), e nenhum contorno o evita. Não entra na zona. Pode exportar; se {m} m não chegam, aumente a distância à zona ou, se for junto da base, mude-a de sítio.',
    en: 'A turn cuts the corner and passes {m} m from a no-overflight zone, less than the requested {margin} m (flight {flight}, at {lat}, {lon}), and no detour avoids it. It does not enter the zone. You can export; if {m} m is not enough, increase the distance to the zone or, if it is next to the base, move the base.',
  },
  'preflight.nofly-near-mode': {
    pt: 'A rota passa a {m} m de uma zona a não sobrevoar, menos do que a distância pedida de {margin} m (voo {flight}, em {lat}, {lon}). Neste modo a rota não se afasta das zonas.',
    en: 'The route passes {m} m from a no-overflight zone, less than the requested {margin} m (flight {flight}, at {lat}, {lon}). In this mode the route does not move away from the zones.',
  },
  'preflight.nofly-zones-checked': {
    pt: '{n} zona(s) a não sobrevoar, com {margin} m de distância pedida: neste modo a rota e o trânsito de e para a base não as contornam. Verifica-se se as cruzam, ou se passam a menos dessa distância.',
    en: '{n} no-overflight zone(s), with {margin} m requested distance: in this mode neither the route nor the transit to and from the base goes around them. Both are checked for crossing them or passing closer than that distance.',
  },
  'preflight.nofly-near': {
    pt: 'A rota passa a {m} m de uma zona a não sobrevoar, menos do que a distância pedida de {margin} m (voo {flight}, em {lat}, {lon}). Mude a orientação das linhas ou desligue a margem da área.',
    en: 'The route passes {m} m from a no-overflight zone, less than the requested {margin} m (flight {flight}, at {lat}, {lon}). Change the line direction or turn the area margin off.',
  },
  'preflight.nofly-transit-mode': {
    pt: 'O trânsito em linha recta entre a base e a rota cruza uma zona a não sobrevoar em {n} troço(s). Neste modo a aplicação não o contorna: mude a base ou voe esse troço à mão.',
    en: 'The straight transit between the base and the route crosses a no-overflight zone on {n} leg(s). In this mode the app does not route around it: move the base or fly that leg manually.',
  },
  'preflight.nofly-transit-near-mode': {
    pt: 'O trânsito em linha recta entre a base e a rota passa a {m} m de uma zona a não sobrevoar, menos do que a distância pedida de {margin} m. Neste modo a aplicação não o afasta: mude a base ou voe esse troço à mão.',
    en: 'The straight transit between the base and the route passes {m} m from a no-overflight zone, less than the requested {margin} m. In this mode the app does not move it away: move the base or fly that leg manually.',
  },
  'preflight.nofly-transit-inside': {
    pt: 'A base {base} está dentro de uma zona a não sobrevoar (voo(s) {flights}). A aeronave descola e aterra ali: mude a base para fora da zona.',
    en: 'Base {base} is inside a no-overflight zone (flight(s) {flights}). The aircraft takes off and lands there: move the base out of the zone.',
  },
  'preflight.nofly-transit-cal': {
    pt: 'O ponto de calibração está dentro de uma zona a não sobrevoar, e a aeronave descola dele: mude-o para fora da zona.',
    en: 'The calibration point is inside a no-overflight zone, and the aircraft takes off from it: move it out of the zone.',
  },
  'preflight.nofly-transit-base': {
    pt: 'A base {base} está a menos dos {margin} m pedidos de uma zona a não sobrevoar (voo(s) {flights}). A aeronave descola e aterra ali: mude a base ou reduza a distância à zona.',
    en: 'Base {base} is closer than the requested {margin} m to a no-overflight zone (flight(s) {flights}). The aircraft takes off and lands there: move the base or reduce the distance to the zone.',
  },
  'preflight.nofly-transit-closed': {
    pt: 'A base {base} está numa reentrância de uma zona a não sobrevoar, sem saída a {margin} m (voo(s) {flights}). Mude a base para fora dela, ou reduza a distância à zona: a abertura só dá para {max} m.',
    en: 'Base {base} is in a recess of a no-overflight zone with no way out at {margin} m (flight(s) {flights}). Move the base out of it, or reduce the distance to the zone: the opening only allows {max} m.',
  },
  'preflight.nofly-transit-path': {
    pt: 'Não há caminho entre a base e a rota a {margin} m ou mais das zonas a não sobrevoar (voo(s) {flights}). Mude a base ou o ponto de calibração, ou reduza a distância à zona.',
    en: 'There is no path between the base and the route that stays {margin} m or more from the no-overflight zones (flight(s) {flights}). Move the base or the calibration point, or reduce the distance to the zone.',
  },
  'preflight.nofly-transit-flat': {
    pt: 'A linha recta entre a base e a rota passa por uma zona a não sobrevoar, ou perto de mais dela (voo(s) {flights}). O trânsito só a contorna com o seguimento de terreno: carregue o relevo e ligue-o, ou mude a base.',
    en: 'The straight line between the base and the route goes over a no-overflight zone, or too close to it (flight(s) {flights}). The transit only goes around it with terrain follow: load the terrain and turn it on, or move the base.',
  },
  'preflight.nofly-transit-zone': {
    pt: 'Base {base}: descole a menos de {r} m da marca, e não dos {req} m da zona de descolagem. A aeronave vai a direito de onde descola até ao primeiro ponto, e de mais longe pode passar a menos de {margin} m de uma zona a não sobrevoar.',
    en: 'Base {base}: take off less than {r} m from the mark, not the {req} m of the take-off zone. The aircraft flies straight from where it takes off to the first point, and from farther away it can pass less than {margin} m from a no-overflight zone.',
  },
  'preflight.nofly-no-base': {
    pt: 'Há zonas a não sobrevoar e voos sem base marcada: a aeronave vai a direito de onde descola até ao primeiro ponto, e a aplicação não sabe se passa por uma delas. Marque a base.',
    en: 'There are no-overflight zones and flights with no base marked: the aircraft flies straight from where it takes off to the first point, and the app does not know whether it goes over one of them. Mark the base.',
  },
  'preflight.nofly-rth': {
    pt: 'Um regresso a meio do voo (sinal perdido, bateria baixa ou o botão de regresso) é decidido pela aeronave e não contorna as zonas a não sobrevoar: de parte da rota vai a direito, à altura de regresso (até {rth} m), por cima ou a menos da distância pedida de uma (voo(s) {flights}). O mesmo ao retomar a missão a meio.',
    en: 'A return in mid-flight (signal lost, low battery or the return button) is decided by the aircraft and does not go around the no-overflight zones: from part of the route it flies straight, at the return height (up to {rth} m), over one or closer to it than requested (flight(s) {flights}). The same goes for resuming the mission midway.',
  },
  'preflight.nofly-area-gone': {
    pt: 'Sem plano de voo: as zonas a não sobrevoar ({zones}), com a faixa sem linhas à volta de cada uma ({strip} m, com a distância pedida de {margin} m, a folga e o prolongamento), tapam a área toda. Reduza a distância ou o prolongamento, ou mude a zona ou a área.',
    en: 'No flight plan: the no-overflight zones ({zones}), with the strip without lines around each ({strip} m, with the requested distance of {margin} m, the slack and the overshoot), cover the whole area. Reduce the distance or the overshoot, or change the zone or the area.',
  },
  'preflight.nofly-flown': {
    pt: 'Já feitos, tocam numa zona a não sobrevoar ou passam a menos da distância pedida: {flights}. Continuam feitos, e a exportação deixa-os de fora.',
    en: 'Already flown, they touch a no-overflight zone or pass closer than the distance asked for: {flights}. They stay done, and the export leaves them out.',
  },
  'preflight.area-parts-left': {
    pt: 'O ficheiro da área trazia {n} polígono(s) a mais, que esta missão não voa: usou-se o maior.',
    en: 'The area file had {n} extra polygon(s), which this mission does not fly: the largest one was used.',
  },
  'preflight.flown-outside': {
    pt: 'Já feitos, têm linhas fora do contorno de agora: {flights}. Continuam feitos.',
    en: 'Already flown, they have lines outside the current outline: {flights}. They stay done.',
  },
  'preflight.nofly-area-lost': {
    pt: 'Uma zona a não sobrevoar separa {ha} ha do resto da área: essa parte fica por levantar.',
    en: 'A no-overflight zone cuts {ha} ha off the rest of the area: that part is left unsurveyed.',
  },
  'preflight.nofly-zone-cut': {
    pt: '{zones}: zona a não sobrevoar que parece cortada pelo contorno da área, num projecto que não guardou a forma inteira. A distância só se verifica ao que se vê no mapa. Se o obstáculo continua para lá do contorno, puxe os vértices até o cobrir, ou apague a zona e desenhe-a de novo.',
    en: '{zones}: no-overflight zone that looks cut by the area outline, in a project that did not keep its full shape. The distance is only checked against what the map shows. If the obstacle goes on beyond the outline, drag the vertices until they cover it, or delete the zone and draw it again.',
  },
  'preflight.nofly-zones-unheld': {
    pt: '{n} zona(s) a não sobrevoar, com {margin} m de distância pedida, que não está garantida em toda a rota: veja os bloqueios e os avisos das zonas. Fica por levantar uma faixa de {strip} m à volta de cada uma.',
    en: '{n} no-overflight zone(s), with {margin} m requested distance, not guaranteed along the whole route: see the zone blocks and warnings. A {strip} m strip around each is left unsurveyed.',
  },
  'preflight.nofly-zones': {
    pt: '{n} zona(s) a não sobrevoar: a rota fica a {margin} m ou mais, e fica por levantar uma faixa de {strip} m à volta de cada uma. O tempo de cada voo conta o contorno.',
    en: '{n} no-overflight zone(s): the route stays {margin} m or more away, and a {strip} m strip around each is left unsurveyed. The time of each flight counts the detours.',
  },
  'preflight.nofly-zones-away': {
    pt: '{n} zona(s) a não sobrevoar, fora da área: a rota fica a {margin} m ou mais, e nenhuma tira linhas à área. O tempo de cada voo conta o contorno.',
    en: '{n} no-overflight zone(s), outside the area: the route stays {margin} m or more away, and none takes lines from the area. The time of each flight counts the detours.',
  },
  'preflight.mag-cal-unplaced': {
    pt: 'Voo de calibração ligado, mas sem ponto: escolha-o no mapa (cartão 3, «Parâmetros de voo»). Enquanto não o escolher, a missão sai sem ele.',
    en: 'Calibration flight on, but with no point: pick it on the map (card 3, “Flight parameters”). Until you do, the mission is exported without it.',
  },
  'preflight.mag-cal-cells': {
    pt: 'O voo de calibração não entra nesta missão: está dividida em células («Bateria», «Quadrícula» ou uma grelha) e não há bases marcadas. Marque uma base, e passa a ser mais um voo; ou exporte-o à parte, no cartão 3.',
    en: 'The calibration flight does not go into this mission: it is split into cells (“Battery”, “Tiles” or a grid) and no base is marked. Mark a base and it becomes one more flight; or export it separately, in card 3.',
  },
  'preflight.mag-cal': {
    pt: 'Voo de calibração à cabeça do primeiro voo: um oito com lados de {side} m nos rumos das linhas e das linhas de controlo, a {h} m sobre o terreno no máximo, com curvas coordenadas e sem paragens. As inclinações são as das curvas; o KMZ não comanda roll nem pitch. Confirme no local que o campo varia pouco nesse ponto e que o espaço aéreo o permite. Nos outros dias de campo, exporte o voo de calibração à parte (gaveta do cartão 3, «Medidas da calibração»), sem o desligar no cartão: desligado, os voos mudam.',
    en: 'Calibration flight at the start of the first flight: a figure of eight with {side} m sides on the headings of the lines and the control lines, at most {h} m above the ground, with coordinated turns and no stops. The tilts are those of the turns; the KMZ does not command roll or pitch. Check on site that the field varies little at that point and that the airspace allows it. On other field days, export the calibration flight on its own (card 3 drawer, “Calibration figure size”) without turning it off in the card: turning it off changes the flights.',
  },
  'preflight.mag-cal-apart': {
    pt: 'Voo de calibração, num voo só seu: um oito com lados de {side} m nos rumos das linhas e das linhas de controlo, a {h} m sobre o terreno no máximo, com curvas coordenadas e sem paragens. As inclinações são as das curvas; o KMZ não comanda roll nem pitch. Confirme no local que o campo varia pouco nesse ponto e que o espaço aéreo o permite. Nos outros dias de campo, repita este voo (o ficheiro que acaba em «-cal»).',
    en: 'Calibration flight, as a flight of its own: a figure of eight with {side} m sides on the headings of the lines and the control lines, at most {h} m above the ground, with coordinated turns and no stops. The tilts are those of the turns; the KMZ does not command roll or pitch. Check on site that the field varies little at that point and that the airspace allows it. On other field days, repeat this flight (the file ending in “-cal”).',
  },
  'preflight.mag-short-lines': {
    pt: '{n} linha(s) com menos de {min} m úteis depois do corte de {over} m em cada extremo: sobra menos do que o que se corta. Veja a forma da área ou o azimute das linhas.',
    en: '{n} line(s) with less than {min} m of useful length after the {over} m cut at each end: less remains than is cut. Check the area shape or the line azimuth.',
  },
  'preflight.mag-time-model': {
    pt: 'Tempos pelo modelo medido em voo: comprimento das linhas à velocidade de cruzeiro, {turn} s por mudança de linha e {fixed} min fixos por voo (descolagem e aterragem), mais o trânsito à base. Cada linha prolonga-se {over} m ({cut} s) em cada extremo, para o corte do processamento.',
    en: 'Times from the model measured in flight: line length at cruise speed, {turn} s per line change and {fixed} min fixed per flight (take-off and landing), plus the transit to the base. Each line is extended {over} m ({cut} s) at each end, for the processing cut.',
  },
  'preflight.lidar-gap': {
    pt: 'Fica chão por varrer entre linhas: {area}. A maior falha tem {w} m de largura, em {lat}, {lon}, onde a rota passa a {agl} m do terreno e a faixa não chega à linha seguinte.',
    en: 'Ground is left unscanned between lines: {area}. The widest gap is {w} m, at {lat}, {lon}, where the route is {agl} m above the terrain and the swath does not reach the next line.',
  },
  'preflight.lidar-gap-edge': {
    pt: 'Fica chão por varrer na orla da área: {area}. Uma linha acaba no contorno e a faixa da vizinha não chega ao canto; a maior falha tem {w} m de largura, em {lat}, {lon}, com a rota a {agl} m do terreno.',
    en: 'Ground is left unscanned along the edge of the area: {area}. A line ends at the outline and the swath of the next one does not reach the corner; the widest gap is {w} m, at {lat}, {lon}, with the route {agl} m above the terrain.',
  },
  'preflight.lidar-gap-edge-no-line': {
    pt: 'Fica chão por varrer na orla da área: {area}. As linhas acabam antes do contorno; a maior falha tem {w} m de largura, em {lat}, {lon}, onde nenhuma linha passa.',
    en: 'Ground is left unscanned along the edge of the area: {area}. The lines end before the outline; the widest gap is {w} m, at {lat}, {lon}, where no line passes.',
  },
  'preflight.lidar-edge-left': {
    pt: 'Ficam {ha} ha por varrer na orla da área ({pct} %), nos cantos onde as linhas acabam. Com mais sobreposição lateral ou uma margem à volta da área ficam menos.',
    en: '{ha} ha are left unscanned along the edge of the area ({pct} %), in the corners where the lines end. More side overlap or a margin around the area leaves less.',
  },
  'preflight.lidar-overlap-low': {
    pt: 'Sobreposição lateral do LiDAR de {pct} % no pior ponto, em {lat}, {lon}, onde a rota passa a {agl} m do terreno; o mínimo é {min} %.',
    en: 'LiDAR side overlap of {pct} % at the worst point, at {lat}, {lon}, where the route is {agl} m above the terrain; the minimum is {min} %.',
  },
  'preflight.lidar-too-low': {
    pt: 'Voo a {alt} m, abaixo da distância mínima de detecção do LiDAR ({min} m): os retornos mais próximos perdem-se.',
    en: 'Flying at {alt} m, below the minimum detection range of the LiDAR ({min} m): the nearest returns are lost.',
  },
  'preflight.open-category-rth': {
    pt: 'O regresso (RTH) a {rth} m acima da descolagem passa os {cap} m da categoria aberta junto à base.',
    en: 'The return (RTH) at {rth} m above take-off exceeds the {cap} m of the Open category near the base.',
  },
  'preflight.face-unverified': {
    pt: 'Afastamento à face não verificado contra o terreno: sem MDT/MDS local, os tiles globais não têm resolução à escala de uma face. Importe um GeoTIFF no separador Área, cartão 2 (Área e relevo), para a verificação de folga.',
    en: 'Face standoff not verified against the terrain: without a local DTM/DSM, global tiles lack resolution at face scale. Import a GeoTIFF in the Area tab, card 2 (Area and terrain), for the clearance check.',
  },
  'preflight.face-clearance': {
    pt: 'O corredor de voo junto à face corta a superfície do modelo local (MDT/MDS) nas passagens {passes} (folga mínima {min} m): aumente o afastamento ou, conscientemente, reduza a «Folga mínima».',
    en: 'The face flight corridor clips the local model surface (DTM/DSM) on passes {passes} (minimum clearance {min} m): raise the standoff or knowingly lower the “Minimum clearance”.',
  },
  'preflight.face-uncovered': {
    pt: 'Ficam {m} m de parede sem fotografias, num canto para dentro: não há espaço para a câmara rodar. Use uma lente mais curta, mude o afastamento ou voe cada parede à parte.',
    en: '{m} m of wall are left without photos in an inward corner: there is no room for the camera to turn. Use a shorter lens, change the standoff or fly each wall separately.',
  },
  'preflight.corridor-uncovered': {
    pt: '{n} passagem(ns) do corredor sem cobertura: a curvatura do eixo é mais apertada do que a distância ao eixo e o KMZ não cobre a largura pedida aí. Reduza a meia-largura, suavize a curva ou voe essa passagem à parte.',
    en: '{n} corridor pass(es) without coverage: the centreline curves tighter than the pass distance and the KMZ leaves the requested width uncovered there. Reduce the half-width, ease the bend, or fly that pass separately.',
  },
  'preflight.open-category-agl': {
    pt: 'A rota chega a {max} m acima do solo. O máximo na categoria aberta é {cap} m; acima disso é preciso voar na categoria específica, com autorização operacional.',
    en: 'The route reaches {max} m above ground. The Open category maximum is {cap} m; above that you need to fly in the Specific category, with an operational authorisation.',
  },
  'preflight.heights-relative': {
    pt: 'As alturas do KMZ são relativas ao ponto de descolagem: descole na base marcada (ou dentro da zona dela). Sem base, o plano assume a cota mínima da área: descolar mais alto sobe a rota.',
    en: 'KMZ heights are relative to the take-off point: take off at the marked base (or inside its zone). Without a base the plan assumes the area’s lowest elevation: taking off higher raises the route.',
  },
  // na face e na órbita, sem base, o zero das alturas é o chão do alvo (#171)
  'preflight.heights-relative-face': {
    pt: 'As alturas do KMZ são relativas ao ponto de descolagem: descole à cota do pé da face, no primeiro ponto desenhado. Descolar mais alto sobe a rota; mais baixo, desce-a. Para descolar de outro sítio, escolha uma base em «Descolagem e segurança».',
    en: 'KMZ heights are relative to the take-off point: take off at the elevation of the foot of the face, at the first point drawn. Taking off higher raises the route; lower, lowers it. To take off elsewhere, choose a base in “Take-off and safety”.',
  },
  'preflight.heights-relative-orbit': {
    pt: 'As alturas do KMZ são relativas ao ponto de descolagem: descole à cota do chão do ponto de interesse. Descolar mais alto sobe a rota; mais baixo, desce-a. Para descolar de outro sítio, escolha uma base em «Descolagem e segurança».',
    en: 'KMZ heights are relative to the take-off point: take off at the elevation of the ground at the point of interest. Taking off higher raises the route; lower, lowers it. To take off elsewhere, choose a base in “Take-off and safety”.',
  },
  'preflight.heights-relative-base': {
    pt: 'As alturas do KMZ são relativas ao ponto de descolagem, a base {base}: descole nela, ou dentro da zona dela. Descolar mais alto sobe a rota; mais baixo, desce-a.',
    en: 'KMZ heights are relative to the take-off point, base {base}: take off there, or inside its zone. Taking off higher raises the route; lower, lowers it.',
  },

  /* ---- Descolagem da face e da órbita numa base ---- */
  'preflight.takeoff-base-missing': {
    pt: 'Descolagem na base {base}: a base já não existe no projecto. Escolha outra descolagem.',
    en: 'Take-off at base {base}: the base is no longer in the project. Choose another take-off.',
  },
  'preflight.takeoff-terrain-missing': {
    pt: 'Descolagem na base {base}: sem relevo carregado, as alturas não se convertem para a base.',
    en: 'Take-off at base {base}: with no terrain loaded, the heights cannot be converted to the base.',
  },
  'preflight.takeoff-ref-outside-terrain': {
    pt: 'Descolagem na base {base}: o relevo carregado não cobre a base e o alvo.',
    en: 'Take-off at base {base}: the loaded terrain does not cover both the base and the target.',
  },

  /* ---- várias bases marcadas e uma rota só ---- */
  'preflight.takeoff-base': {
    pt: 'Descola-se da base {base}: as alturas e a rota do ficheiro só valem dali. As outras bases ({others}) não têm voos.',
    en: 'Take-off is from base {base}: the heights and the route in the file only hold from there. The other bases ({others}) have no flights.',
  },
  'preflight.takeoff-base-one': {
    pt: 'Descola-se da base {base}: as alturas e a rota do ficheiro só valem dali. A base {others} não tem voos.',
    en: 'Take-off is from base {base}: the heights and the route in the file only hold from there. Base {others} has no flights.',
  },
  'preflight.takeoff-other-crosses': {
    pt: 'Não descole da base {other}: dali, a linha recta até à rota cruza uma zona a não sobrevoar. Este voo é da base {base}.',
    en: 'Do not take off from base {other}: from there the straight line to the route crosses a no-overflight zone. This flight belongs to base {base}.',
  },
  'preflight.takeoff-other-near': {
    pt: 'Não descole da base {other}: dali, a linha recta até à rota passa a {m} m de uma zona a não sobrevoar, menos do que os {margin} m pedidos. Este voo é da base {base}.',
    en: 'Do not take off from base {other}: from there the straight line to the route passes {m} m from a no-overflight zone, less than the requested {margin} m. This flight belongs to base {base}.',
  },

  /* ---- Itens do mesmo código numa tabela (src/mission/preflightGroups.js) ---- */
  // o título ({count} itens), a parte comum das frases e uma coluna por
  // número: nenhum número das frases fica de fora
  'preflight.group.base-zone-drop': {
    pt: 'Zona de descolagem reduzida em {count} bases',
    en: 'Take-off zone reduced at {count} bases',
  },
  'preflight.groupNote.base-zone-drop': {
    pt: 'Há desnível perto destas bases: descolar até à distância pedida pode pôr o voo mais baixo do que o planeado. Descole dentro da zona, ou mova a base para um sítio plano.',
    en: 'There is relief near these bases: taking off up to the requested distance may fly lower than planned. Take off inside the zone, or move the base to flat ground.',
  },
  'preflight.group.base-zone-zero': {
    pt: 'Zona de descolagem sem raio em {count} bases',
    en: 'Take-off zone with no radius left at {count} bases',
  },
  'preflight.groupNote.base-zone-zero': {
    pt: 'Já perto do ponto há desnível, e descolar até à distância pedida pode pôr o voo mais baixo. Descole no ponto marcado, ou mova a base para um sítio plano.',
    en: 'There is relief right next to the point, and taking off up to the requested distance may fly lower. Take off at the marked point, or move the base to flat ground.',
  },
  'preflight.group.base-zone-reduced': {
    pt: 'Zona de descolagem reduzida em {count} bases, sem baixar o voo',
    en: 'Take-off zone reduced at {count} bases, without lowering the flight',
  },
  'preflight.groupNote.base-zone-reduced': {
    pt: 'Descole dentro da zona reduzida, à volta do ponto marcado.',
    en: 'Take off inside the reduced zone, around the marked point.',
  },
  'preflight.group.base-zone-partial': {
    pt: 'Pontos sem relevo na zona de {count} bases',
    en: 'Points without elevation data in the zone of {count} bases',
  },
  'preflight.groupNote.base-zone-partial': {
    pt: 'A cota mínima e o desnível só contam a parte com dados. Carregue relevo que cubra a zona inteira.',
    en: 'The minimum elevation and relief only count the covered part. Load elevation data that covers the whole zone.',
  },
  'preflight.group.base-zone-no-terrain': {
    pt: '{count} bases fora do relevo carregado',
    en: '{count} bases outside the loaded elevation data',
  },
  'preflight.groupNote.base-zone-no-terrain': {
    pt: 'As alturas dos seus voos não têm cota de referência conhecida (assumiu-se a mínima de cada bloco). Mova a base para dentro do relevo ou carregue relevo que a cubra.',
    en: 'Their flights have no known reference elevation (each block’s lowest point was assumed). Move the base inside the elevation data or load terrain that covers it.',
  },
  'preflight.group.block-no-base': {
    pt: '{count} voos sem base',
    en: '{count} flights without a base',
  },
  'preflight.groupNote.block-no-base': {
    pt: 'Não se sabe de onde descolam nem a que cota se referem as alturas.',
    en: 'Neither the take-off point nor the reference elevation of their heights is known.',
  },
  'preflight.group.block-base-unreachable': {
    pt: '{count} voos com a base longe demais para as baterias',
    en: '{count} flights with the base too far for the batteries',
  },
  'preflight.groupNote.block-base-unreachable': {
    pt: 'Só a deslocação de ida e volta da base leva mais do que os {usable} min úteis de um conjunto de baterias. Mude a base destes blocos.',
    en: 'The round trip from the base alone takes more than the {usable} usable minutes of one battery set. Change these blocks’ base.',
  },
  'preflight.group.block-vlos': {
    pt: '{count} voos longe demais da base para VLOS',
    en: '{count} flights beyond visual line of sight from the base',
  },
  'preflight.groupNote.block-vlos': {
    pt: 'No pior caso (descolando na orla da zona), acima da distância VLOS da aeronave ({vlos} m). Mude a base do bloco ou aproxime-a.',
    en: 'In the worst case (taking off at the edge of the zone), above the aircraft’s VLOS range ({vlos} m). Change the block’s base or move it closer.',
  },
  'preflight.group.block-vlos-detour': {
    pt: '{count} voos fora do alcance visual ao contornar uma zona',
    en: '{count} flights beyond visual range when going around a zone',
  },
  'preflight.groupNote.block-vlos-detour': {
    pt: 'As linhas vêem-se inteiras da base; o contorno de uma zona a não sobrevoar é que passa a distância VLOS da aeronave ({vlos} m). Mude a base para um sítio de onde não se tenha de contornar a zona, ou reduza a distância pedida a ela.',
    en: 'The lines are seen whole from the base; it is going around a no-overflight zone that exceeds the aircraft’s VLOS range ({vlos} m). Move the base to where the flights do not have to go around the zone, or reduce the distance requested to it.',
  },
  'preflight.group.block-vlos-zone': {
    pt: '{count} voos que só se vêem inteiros com a zona da base reduzida',
    en: '{count} flights seen whole only with the reduced base zone',
  },
  'preflight.groupNote.block-vlos-zone': {
    pt: 'São maiores do que o alcance visual ({vlos} m) deixa com a zona pedida. Não se afaste da base mais do que a zona reduzida, ou use uma divisão que corte as linhas.',
    en: 'They are larger than the visual range ({vlos} m) allows with the requested zone. Do not move away from the base beyond the reduced zone, or use a split that cuts the lines.',
  },
  'preflight.group.battery-block-base': {
    pt: '{count} voos acima do tempo útil, com a deslocação',
    en: '{count} flights over the usable time, including transit',
  },
  'preflight.groupNote.battery-block-base': {
    pt: 'Com a deslocação de ida e volta do pior ponto da zona, excedem o tempo útil por voo ({usable} min). Aproxime a base ou reduza o lado do bloco.',
    en: 'Including the round-trip transit from the worst point of the zone, they exceed the usable time per flight ({usable} min). Move the base closer or reduce the block side.',
  },
  'preflight.group.battery-block': {
    pt: '{count} voos acima do tempo útil',
    en: '{count} flights over the usable time',
  },
  'preflight.groupNote.battery-block': {
    pt: 'Excedem o tempo útil por voo ({usable} min, já com a reserva de aterragem). Reduza o lado das células (no mosaico, o lado; por bateria, o «Lado máx. (VLOS)»), divida mais ou aumente a velocidade.',
    en: 'They exceed the usable time per flight ({usable} min, landing reserve included). Reduce the cell side (in the mosaic, the side; by battery, the “Max. side (VLOS)”), split further or raise the speed.',
  },
  'preflight.group.block-viewshed': {
    pt: 'Parte do bloco atrás do relevo em {count} voos',
    en: 'Part of the block behind the terrain on {count} flights',
  },
  'preflight.groupNote.block-viewshed': {
    pt: 'A aeronave sai da vista do piloto: mude ou suba a base, ou confirme no campo (bacias de visão no mapa).',
    en: 'The aircraft leaves the pilot’s sight: move or raise the base, or check in the field (viewsheds on the map).',
  },
  'preflight.group.block-viewshed-minor': {
    pt: 'Parte do bloco atrás do relevo em {count} voos',
    en: 'Part of the block behind the terrain on {count} flights',
  },
  'preflight.group.block-radio': {
    pt: 'Sinal de rádio em risco em {count} voos',
    en: 'Radio signal at risk on {count} flights',
  },
  'preflight.groupNote.block-radio': {
    pt: 'À vista, mas o relevo entra na zona de Fresnel (60 % a 2,4 GHz). Pode perder a ligação do comando: suba o comando ou a base, ou confirme no campo.',
    en: 'In sight, but the terrain enters the Fresnel zone (60 % at 2.4 GHz). The controller link may drop: raise the controller or the base, or check in the field.',
  },
  'preflight.group.block-radio-minor': {
    pt: 'Sinal de rádio em risco em {count} voos',
    en: 'Radio signal at risk on {count} flights',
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
}
