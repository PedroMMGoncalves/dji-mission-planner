/** Janelas e vistas: a ajuda (índice e pesquisa), o aviso antes de usar e a vista 3D. */
export default {
  /* ---- Ajuda: índice e pesquisa ---- */
  'help.close': { pt: 'Fechar a ajuda', en: 'Close the help' },
  'help.search': { pt: 'Procurar na ajuda', en: 'Search the help' },
  'help.searchPlaceholder': {
    pt: 'Procurar (ex.: RTH, bateria, KMZ)',
    en: 'Search (e.g. RTH, battery, KMZ)',
  },
  'help.topics': { pt: 'Tópicos da ajuda', en: 'Help topics' },
  // «12 resultados em 3 tópicos», com o singular de cada parte
  'help.results': { pt: '{results} em {topics}', en: '{results} in {topics}' },
  'help.resultCount': { pt: '{n} resultados', en: '{n} results' },
  'help.resultCountOne': { pt: '1 resultado', en: '1 result' },
  'help.topicCount': { pt: '{n} tópicos', en: '{n} topics' },
  'help.topicCountOne': { pt: '1 tópico', en: '1 topic' },
  'help.noResults': { pt: 'Nada encontrado para «{q}».', en: 'Nothing found for “{q}”.' },
  'help.noResultsHint': {
    pt: 'Experimente outra palavra, ou menos palavras.',
    en: 'Try another word, or fewer words.',
  },
  'help.seeAlso': { pt: 'Ver também', en: 'See also' },

  /* ---- Aviso antes de usar ---- */
  'disc.title': { pt: 'Aviso antes de usar', en: 'Before you use this app' },
  'disc.subtitle': {
    pt: 'Aparece uma vez em cada aparelho, e de novo quando o texto mudar.',
    en: 'Shown once on each device, and again when the text changes.',
  },
  'disc.lang': { pt: 'Língua do aviso', en: 'Language of the disclaimer' },
  'disc.accept': { pt: 'Li e compreendo', en: 'I understand' },
  'disc.newTab': { pt: '(abre noutro separador)', en: '(opens in a new tab)' },

  /* ---- Vista 3D: cabeçalho, legenda nas cores da cena e escala do relevo ---- */
  'map3d.resetTitle': {
    pt: 'Voltar ao enquadramento inicial, de sudeste',
    en: 'Back to the initial view, from the south-east',
  },
  'map3d.flights': { pt: '{n} voos', en: '{n} flights' },
  'map3d.flightsOne': { pt: '1 voo', en: '1 flight' },
  'map3d.flightsRange': {
    pt: '{n} voos ({first} a {last})',
    en: '{n} flights ({first} to {last})',
  },
  'map3d.bases': { pt: '{n} bases', en: '{n} bases' },
  'map3d.basesOne': { pt: '1 base', en: '1 base' },
  'map3d.legendHint': {
    pt: 'Clique numa camada para a esconder',
    en: 'Click a layer to hide it',
  },
  'map3d.layers': { pt: '{n} camadas', en: '{n} layers' },
  'map3d.layersOne': { pt: '1 camada', en: '1 layer' },
  'map3d.terrainFile': { pt: 'MDT local {label} · ~{res} m', en: 'Local DTM {label} · ~{res} m' },
  'map3d.terrainGlobal': { pt: 'Relevo global · ~30 m', en: 'Global terrain · ~30 m' },
  'map3d.scaleAria': {
    pt: 'Escala de cores do relevo, de {min} m a {max} m',
    en: 'Terrain colour scale, from {min} m to {max} m',
  },
  'map3d.scaleLoading': {
    pt: 'Cor pela cota enquanto as imagens de satélite carregam.',
    en: 'Coloured by elevation while the satellite imagery loads.',
  },
  'map3d.scaleFallback': {
    pt: 'Cor pela cota: as imagens de satélite não carregaram.',
    en: 'Coloured by elevation: the satellite imagery did not load.',
  },
  'map3d.scaleImagery': {
    pt: 'Imagens de satélite sobre o relevo, com cotas de {min} m a {max} m.',
    en: 'Satellite imagery over the terrain, with elevations from {min} m to {max} m.',
  },
  'map3d.scaleFlat': {
    pt: 'Relevo plano, à cota de {v} m.',
    en: 'Flat terrain, at an elevation of {v} m.',
  },
  'map3d.exag': { pt: 'Exagero vertical {k}', en: 'Vertical exaggeration {k}' },
  'map3d.zonesNoFly': {
    pt: 'A não sobrevoar: muro até à altura do voo',
    en: 'No overflight: wall up to the flight height',
  },
  'map3d.zonesSurvey': { pt: 'Sem levantamento: contorno', en: 'No survey: outline' },
  'map3d.areaDesc': { pt: 'Contorno, sobre o relevo', en: 'Outline, on the terrain' },
  'map3d.blocksDesc': {
    pt: 'Contorno e rótulo de cada voo',
    en: 'Outline and label of each flight',
  },
  'map3d.routeBase': { pt: 'Cor da base', en: 'Base colour' },
  'map3d.routePlain': { pt: 'Ciano, com realce âmbar', en: 'Cyan, with an amber glow' },
  'map3d.inBaseColour': { pt: '{n} · na cor da base', en: '{n} · in the base colour' },
  'map3d.photosOver': {
    pt: '{n} · tapam a cor de cada voo',
    en: '{n} · over each flight’s colour',
  },
  'map3d.basesDesc': { pt: '{n} bases e as suas zonas', en: '{n} bases and their zones' },
  'map3d.basesDescOne': { pt: '1 base e a sua zona', en: '1 base and its zone' },
  'map3d.gcpsDesc': { pt: '{n} alvos no solo', en: '{n} ground targets' },
  'map3d.gcpsDescOne': { pt: '1 alvo no solo', en: '1 ground target' },
  'map3d.noteNoGcp': {
    pt: 'Só aparecem as camadas com conteúdo: este plano não tem GCP.',
    en: 'Only the layers with content are listed: this plan has no GCPs.',
  },
  'map3d.hints': { pt: 'Como mexer na vista', en: 'How to move the view' },
  'map3d.hintDrag': { pt: 'Arrastar: rodar', en: 'Drag: rotate' },
  'map3d.hintWheel': { pt: 'Roda do rato: zoom', en: 'Wheel: zoom' },
  'map3d.hintRight': { pt: 'Botão direito: deslocar', en: 'Right button: pan' },
  'map3d.hintTouch': {
    pt: 'Ecrã táctil: um dedo roda, dois dedos aproximam e deslocam',
    en: 'Touch screen: one finger rotates, two fingers zoom and pan',
  },
  /* ---- Repor tudo (#249) ---- */
  'reset.open': { pt: 'Repor tudo…', en: 'Reset everything…' },
  'reset.openHint': {
    pt: 'Começar do zero: o projecto em curso volta ao início',
    en: 'Start over: the current project goes back to the beginning',
  },
  'reset.ask': { pt: 'Repor todo o projecto?', en: 'Reset the whole project?' },
  'reset.clears': { pt: 'Volta ao início', en: 'Goes back to the start' },
  'reset.clears.hardware': {
    pt: 'Nome da missão, aeronave, sensor e bateria escolhida',
    en: 'Mission name, aircraft, sensor and selected battery',
  },
  'reset.clears.area': {
    pt: 'Área, zonas a não sobrevoar, pontos de controlo (GCP) e bases',
    en: 'Area, no-fly zones, ground control points (GCPs) and bases',
  },
  'reset.clears.flight': {
    pt: 'Parâmetros de voo, divisão em voos e acções de segurança',
    en: 'Flight parameters, split into flights and safety actions',
  },
  'reset.clears.modes': {
    pt: 'Geofísica, face, órbita, corredor, circular e pontos de inspecção',
    en: 'Geophysics, face, orbit, corridor, circular and inspection points',
  },
  'reset.clears.terrain': {
    pt: 'Relevo importado ou descarregado, e camadas de referência',
    en: 'Imported or downloaded terrain, and reference layers',
  },
  'reset.clears.log': {
    pt: 'Registo de voos e checklist desta missão',
    en: 'Flight log and checklist of this mission',
  },
  'reset.clears.logBoth': {
    pt: 'Registo de voos e checklist desta missão e de «{name}», o nome a que o projecto volta',
    en: 'Flight log and checklist of this mission and of “{name}”, the name the project goes back to',
  },
  'reset.keeps': { pt: 'Fica como está', en: 'Stays as it is' },
  'reset.keeps.settings': {
    pt: 'Configuração: distância VLOS, conjuntos de baterias e zona de descolagem',
    en: 'Settings: VLOS range, battery sets and take-off zone',
  },
  'reset.keeps.templates': {
    pt: 'Modelos de missão, língua e projectos guardados em ficheiro',
    en: 'Mission templates, language and projects saved to a file',
  },
  'reset.undoHint': {
    pt: 'Pode desfazer logo a seguir, enquanto não mudar nada no projecto, não fechar o aviso nem recarregar a página.',
    en: 'You can undo it right afterwards, as long as you do not change anything in the project, close the notice or reload the page.',
  },
  'reset.cancel': { pt: 'Cancelar', en: 'Cancel' },
  'reset.confirm': { pt: 'Repor tudo', en: 'Reset everything' },
  'reset.done': {
    pt: 'O projecto voltou ao início.',
    en: 'The project is back to the start.',
  },
  'open.ask': { pt: 'Abrir outro projecto?', en: 'Open another project?' },
  'open.body': {
    pt: 'O projecto aberto tem alterações que não estão em nenhum ficheiro. Abrir outro substitui-o.',
    en: 'The open project has changes that are not in any file. Opening another one replaces it.',
  },
  'open.bodyLog': {
    pt: 'Há voos marcados como feitos, ou outras alterações na checklist desta missão, que não estão em nenhum ficheiro: só neste browser.',
    en: 'There are flights marked as done, or other changes in this mission’s checklist, that are not in any file: only in this browser.',
  },
  'open.saveFirst': { pt: 'Guardar primeiro', en: 'Save first' },
  'open.confirm': { pt: 'Abrir sem guardar', en: 'Open without saving' },
  'open.done': {
    pt: 'Outro projecto aberto, no lugar do que tinha alterações.',
    en: 'Another project opened, in place of the one with changes.',
  },
  'reset.undo': { pt: 'Desfazer', en: 'Undo' },
  'reset.close': { pt: 'Fechar', en: 'Close' },
  /* ---- Voos feitos que uma mudança põe por voar (#279) ---- */
  /* a checklist do ficheiro que se abre e a deste browser dizem coisas diferentes */
  'fileLog.title': { pt: 'Qual das checklists fica?', en: 'Which checklist to keep?' },
  'fileLog.body': {
    pt: 'O ficheiro e este browser têm checklists da missão «{name}» que não coincidem, e não se podem juntar sem perder nada.',
    en: 'The file and this browser have checklists of the mission “{name}” that disagree, and they cannot be joined without losing something.',
  },
  'fileLog.file': { pt: 'No ficheiro', en: 'In the file' },
  'fileLog.here': { pt: 'Neste browser', en: 'In this browser' },
  'fileLog.flights': { pt: '{n} voos feitos', en: '{n} flights done' },
  'fileLog.flightsOne': { pt: '1 voo feito', en: '1 flight done' },
  'fileLog.items': { pt: '{n} itens marcados', en: '{n} items ticked' },
  'fileLog.itemsOne': { pt: '1 item marcado', en: '1 item ticked' },
  'fileLog.savedAt': { pt: 'gravada em {date}', en: 'saved on {date}' },
  'fileLog.hint': {
    pt: 'O plano abre-se em ambos os casos. Com a do ficheiro, a deste browser é substituída; com a deste browser, a outra continua no ficheiro. Cancelar não abre o projecto.',
    en: 'The plan opens either way. Keeping the one in the file replaces the one in this browser; keeping this browser’s leaves the other in the file. Cancel does not open the project.',
  },
  'fileLog.useFile': { pt: 'Ficar com a do ficheiro', en: 'Keep the file’s' },
  'fileLog.useHere': { pt: 'Ficar com a deste browser', en: 'Keep this browser’s' },
  'fileLog.cancel': { pt: 'Cancelar', en: 'Cancel' },
  'fileLog.brought': {
    pt: 'A checklist de campo e o registo de voos vieram com o ficheiro. Voos feitos no registo: {n}.',
    en: 'The field checklist and the flight log came with the file. Flights done in the log: {n}.',
  },
  'fileLog.broughtOne': {
    pt: 'A checklist de campo veio com o ficheiro, com 1 voo feito no registo.',
    en: 'The field checklist came with the file, with 1 flight done in the log.',
  },
  'flownMarks.ask': { pt: 'Perder voos marcados feitos?', en: 'Lose flights marked as done?' },
  'flownMarks.done': {
    pt: 'Há {n} voos marcados como feitos;',
    en: '{n} flights are marked as done;',
  },
  'flownMarks.doneOne': {
    pt: 'Há 1 voo marcado como feito;',
    en: '1 flight is marked as done;',
  },
  'flownMarks.loses': {
    pt: 'esta alteração põe {m} por voar.',
    en: 'this change puts {m} back to be flown.',
  },
  'flownMarks.losesOne': {
    pt: 'esta alteração põe 1 por voar.',
    en: 'this change puts 1 back to be flown.',
  },
  /* com o que se muda à frente: um parâmetro, a divisão, uma base… */
  'flownMarks.named': {
    pt: '{what} põe {m} dos {n} voos feitos por voar.',
    en: '{what} puts {m} of the {n} flights marked as done back to be flown.',
  },
  'flownMarks.namedOne': {
    pt: '{what} põe o voo feito por voar.',
    en: '{what} puts the flight marked as done back to be flown.',
  },
  'flownMarks.which': { pt: 'Ficam por voar: {list}.', en: 'Back to be flown: {list}.' },
  // os voos de um modo que não é a Área
  'flownMarks.ofMode': { pt: '{flights} ({mode})', en: '{flights} ({mode})' },
  'flownMarks.all': { pt: 'Ver os {n}', en: 'See all {n}' },
  'flownMarks.fewer': { pt: 'Ver menos', en: 'See fewer' },
  // o que o Ctrl+Z ou o Ctrl+Y acabou de mudar (undoText.js)
  'undo.undone': { pt: 'Anulado: {what}. Ctrl+Y refaz.', en: 'Undone: {what}. Ctrl+Y redoes it.' },
  'undo.redone': { pt: 'Refeito: {what}. Ctrl+Z anula.', en: 'Redone: {what}. Ctrl+Z undoes it.' },
  'undo.what.params': { pt: 'parâmetros do voo', en: 'flight parameters' },
  'undo.what.field': { pt: '«{label}»', en: '“{label}”' },
  'undo.what.drone': { pt: 'aeronave ou sensor', en: 'aircraft or sensor' },
  'undo.what.battery': { pt: 'bateria ou tempo útil', en: 'battery or usable time' },
  'undo.what.equipment': { pt: 'Configuração', en: 'Settings' },
  'undo.what.terrain': { pt: 'seguimento de terreno', en: 'terrain following' },
  'undo.what.safety': { pt: 'acções de segurança', en: 'safety actions' },
  'undo.what.name': { pt: 'nome da missão', en: 'mission name' },
  'undo.what.redivide': { pt: 'dividir tudo de novo', en: 'dividing everything again' },
  'undo.what.split': { pt: 'divisão em voos', en: 'split into flights' },
  'undo.what.link': { pt: 'ligação entre voos', en: 'link between flights' },
  'undo.what.lidar': { pt: 'proposta de altura e velocidade', en: 'height and speed proposal' },
  'undo.what.settings': { pt: 'modelo de missão', en: 'mission template' },
  'undo.what.baseAddedOne': { pt: 'base {names} posta', en: 'base {names} set' },
  'undo.what.baseAdded': { pt: 'bases {names} postas', en: 'bases {names} set' },
  'undo.what.baseRemovedOne': { pt: 'base {names} retirada', en: 'base {names} removed' },
  'undo.what.baseRemoved': { pt: 'bases {names} retiradas', en: 'bases {names} removed' },
  'undo.what.baseMovedOne': { pt: 'base {names} movida', en: 'base {names} moved' },
  'undo.what.baseMoved': { pt: 'bases {names} movidas', en: 'bases {names} moved' },
  'undo.what.baseRadiusOne': {
    pt: 'raio da zona da base {names}',
    en: 'zone radius of base {names}',
  },
  'undo.what.baseRadius': {
    pt: 'raio da zona das bases {names}',
    en: 'zone radius of bases {names}',
  },
  'undo.what.assign': { pt: 'atribuição de voos às bases', en: 'assignment of flights to bases' },
  'undo.what.zoneAddedOne': { pt: 'zona {names} desenhada', en: 'zone {names} drawn' },
  'undo.what.zoneAdded': { pt: 'zonas {names} acrescentadas', en: 'zones {names} added' },
  'undo.what.zoneImportedOne': { pt: 'zona {names} importada', en: 'zone {names} imported' },
  'undo.what.zoneImported': { pt: 'zonas {names} importadas', en: 'zones {names} imported' },
  'undo.what.zoneRemovedOne': { pt: 'zona {names} apagada', en: 'zone {names} deleted' },
  'undo.what.zoneRemoved': { pt: 'zonas {names} apagadas', en: 'zones {names} deleted' },
  'undo.what.zoneEditedOne': { pt: 'forma da zona {names}', en: 'shape of zone {names}' },
  'undo.what.zoneEdited': { pt: 'forma das zonas {names}', en: 'shape of zones {names}' },
  'undo.what.zoneKindOne': { pt: 'tipo da zona {names}', en: 'type of zone {names}' },
  'undo.what.zoneKind': { pt: 'tipo das zonas {names}', en: 'type of zones {names}' },
  'undo.what.areaDrawn': { pt: 'área desenhada', en: 'area drawn' },
  'undo.what.areaImported': { pt: 'área importada', en: 'area imported' },
  'undo.what.partsImported': {
    pt: 'partes do ficheiro usadas como células',
    en: 'file parts used as cells',
  },
  'undo.what.areaCleared': { pt: 'área apagada', en: 'area cleared' },
  'undo.what.areaEdited': { pt: 'área alterada', en: 'area changed' },
  'undo.what.axis': { pt: 'eixo do corredor', en: 'corridor axis' },
  'undo.what.foot': { pt: 'pé da face', en: 'face foot line' },
  'undo.what.calibration': { pt: 'voo de calibração', en: 'calibration flight' },
  'undo.what.cells': { pt: 'células a voar', en: 'cells to fly' },
  // com o rótulo que o campo tem no painel
  'flownMarks.what.field': { pt: 'Mudar «{label}»', en: 'Changing “{label}”' },
  'flownMarks.what.calibration': {
    pt: 'Mudar o voo de calibração',
    en: 'Changing the calibration flight',
  },
  'flownMarks.what.params': {
    pt: 'Mudar os parâmetros do voo',
    en: 'Changing the flight parameters',
  },
  'flownMarks.what.split': {
    pt: 'Mudar a divisão em voos',
    en: 'Changing the split into flights',
  },
  'flownMarks.what.redivide': { pt: 'Dividir tudo de novo', en: 'Dividing everything again' },
  'flownMarks.what.cells': {
    pt: 'Mudar as células a voar',
    en: 'Changing the cells to fly',
  },
  'flownMarks.what.drone': {
    pt: 'Mudar a aeronave ou o sensor',
    en: 'Changing the aircraft or the sensor',
  },
  'flownMarks.what.battery': {
    pt: 'Mudar a bateria ou o tempo útil',
    en: 'Changing the battery or its usable time',
  },
  'flownMarks.what.equipment': {
    pt: 'Mudar a Configuração',
    en: 'Changing the Settings',
  },
  'flownMarks.what.terrain': {
    pt: 'Mudar o seguimento de terreno',
    en: 'Changing the terrain following',
  },
  'flownMarks.what.safety': {
    pt: 'Mudar as acções de segurança',
    en: 'Changing the safety actions',
  },
  'flownMarks.what.name': {
    pt: 'Mudar o nome da missão, que passa a outro registo de voos,',
    en: 'Changing the mission name, which moves to another flight log,',
  },
  // o nome da missão com a checklist preenchida (hooks/missionRename.js)
  'flownMarks.rename.ask': {
    pt: 'Levar a checklist para o nome novo?',
    en: 'Take the checklist to the new name?',
  },
  'flownMarks.rename.body': {
    pt: 'A checklist e o registo de voos guardam-se pelo nome da missão, e «{to}» ainda não tem os seus.',
    en: 'The checklist and the flight log are stored by mission name, and “{to}” does not have its own yet.',
  },
  'flownMarks.rename.has': { pt: '«{from}» tem {list}.', en: '“{from}” has {list}.' },
  'flownMarks.rename.flights': { pt: '{n} voos feitos', en: '{n} flights done' },
  'flownMarks.rename.flightsOne': { pt: '1 voo feito', en: '1 flight done' },
  'flownMarks.rename.items': { pt: '{n} itens marcados', en: '{n} items ticked' },
  'flownMarks.rename.itemsOne': { pt: '1 item marcado', en: '1 item ticked' },
  'flownMarks.rename.carry': { pt: 'Levar para o nome novo', en: 'Take it to the new name' },
  'flownMarks.rename.empty': { pt: 'Começar vazia', en: 'Start empty' },
  'flownMarks.rename.takenAsk': {
    pt: 'Usar a checklist de «{to}»?',
    en: 'Use the checklist of “{to}”?',
  },
  'flownMarks.rename.takenBody': {
    pt: '«{to}» já tem uma checklist e um registo de voos: com esse nome, passam a usar-se esses.',
    en: '“{to}” already has a checklist and a flight log: with that name, those are used.',
  },
  'flownMarks.rename.lost': {
    pt: 'No plano, {m} de {n} voos feitos deixam de contar.',
    en: 'In the plan, {m} of {n} flights done stop counting.',
  },
  'flownMarks.rename.takenUse': { pt: 'Usar essa', en: 'Use that one' },
  'flownMarks.rename.hint': {
    pt: 'A de «{from}» fica guardada com o nome antigo.',
    en: 'The one of “{from}” stays stored under the old name.',
  },
  'flownMarks.rename.unnamed': { pt: 'sem nome', en: 'unnamed' },
  'flownMarks.what.template': { pt: 'Aplicar o modelo', en: 'Applying the template' },
  'flownMarks.what.link': { pt: 'Ligar os voos', en: 'Linking the flights' },
  'flownMarks.what.lidar': { pt: 'Aplicar a proposta', en: 'Applying the proposal' },
  'flownMarks.what.mode': { pt: 'Mudar de modo', en: 'Changing the mode' },
  'flownMarks.what.axis': { pt: 'Mudar o eixo', en: 'Changing the centreline' },
  'flownMarks.what.foot': { pt: 'Mudar o pé da face', en: 'Changing the foot of the face' },
  'flownMarks.what.undo': { pt: 'Anular a última alteração', en: 'Undoing the last change' },
  'flownMarks.what.redo': { pt: 'Refazer a alteração', en: 'Redoing the change' },
  'flownMarks.what.relief': { pt: 'Usar este relevo', en: 'Using this terrain' },
  'flownMarks.changed': {
    pt: 'A lista mudou desde que a pergunta se abriu: confirme-a.',
    en: 'The list has changed since the question was opened: please check it.',
  },
  // o aviso do que deixou de contar sem se perguntar (FlownLostNotice)
  'flownLost.title': {
    pt: '{n} voos feitos deixaram de contar',
    en: '{n} flights done no longer count',
  },
  'flownLost.titleOne': {
    pt: '1 voo feito deixou de contar',
    en: '1 flight done no longer counts',
  },
  'flownLost.limit.vlosM': {
    pt: 'Na Configuração, a distância VLOS era {was} m e agora é {now} m.',
    en: 'In the settings, the VLOS range was {was} m and is now {now} m.',
  },
  'flownLost.limit.zoneRadiusM': {
    pt: 'Na Configuração, o raio da zona de descolagem era {was} m e agora é {now} m.',
    en: 'In the settings, the take-off zone radius was {was} m and is now {now} m.',
  },
  'flownLost.limit.zoneMaxReliefM': {
    pt: 'Na Configuração, o desnível máximo da zona de descolagem era {was} m e agora é {now} m.',
    en: 'In the settings, the maximum relief of the take-off zone was {was} m and is now {now} m.',
  },
  'flownLost.why.dem': {
    pt: 'O projecto usava o relevo «{name}», que não está carregado. Se o importar, estes voos podem voltar a contar.',
    en: 'The project used the terrain file “{name}”, which is not loaded. If you import it, these flights may count again.',
  },
  'flownLost.why.relief': {
    pt: 'O relevo descarregado muda estes voos.',
    en: 'The downloaded terrain changes these flights.',
  },
  'flownLost.why.other': {
    pt: 'O plano de agora divide a missão de outra maneira.',
    en: 'The current plan splits the mission differently.',
  },
  'flownLost.kept': {
    pt: 'O registo de voos fica guardado.',
    en: 'The flight log is kept.',
  },
  'flownLost.restore': { pt: 'Repor {was} m', en: 'Restore {was} m' },
  'flownLost.restoreAll': { pt: 'Repor os valores', en: 'Restore the values' },
  'flownLost.terrain': { pt: 'Importar o relevo', en: 'Import the terrain' },
  'flownLost.close': { pt: 'Fechar', en: 'Close' },
  'flownMarks.what.poi': { pt: 'Mudar o POI', en: 'Changing the POI' },
  'flownMarks.what.baseMove': { pt: 'Mover a base', en: 'Moving the base' },
  'flownMarks.what.baseAdd': { pt: 'Marcar outra base', en: 'Setting another base' },
  'flownMarks.what.baseRemove': { pt: 'Retirar a base', en: 'Removing the base' },
  'flownMarks.what.baseRadius': {
    pt: 'Mudar o raio da zona da base',
    en: 'Changing the radius of the base zone',
  },
  'flownMarks.what.basesPropose': {
    pt: 'Ficar com as bases propostas',
    en: 'Taking the proposed bases',
  },
  'flownMarks.what.assign': {
    pt: 'Passar o voo para outra base',
    en: 'Moving the flight to another base',
  },
  'flownMarks.what.automatic': {
    pt: 'Voltar à base mais próxima',
    en: 'Going back to the nearest base',
  },
  'flownMarks.hintSettings': {
    pt: 'O registo de voos fica guardado: se voltar ao que estava, à mão ou com Ctrl+Z, esses voos voltam a contar como feitos. O mapa continua a mostrar o que já se voou.',
    en: 'The flight log is kept: if you go back to what it was, by hand or with Ctrl+Z, those flights count as done again. The map keeps showing what was already flown.',
  },
  // só voos de outros modos: o mapa não mostra o que deles já se voou
  'flownMarks.hintModes': {
    pt: 'O registo de voos fica guardado: se voltar ao que estava, à mão ou com Ctrl+Z, esses voos voltam a contar como feitos.',
    en: 'The flight log is kept: if you go back to what it was, by hand or with Ctrl+Z, those flights count as done again.',
  },
  'flownMarks.continue': { pt: 'Continuar?', en: 'Continue?' },
  'flownMarks.hint': {
    pt: 'As linhas desses voos mudam. O registo de voos fica guardado: se a área voltar ao que estava, voltam a contar como feitos. O mapa continua a mostrar o que já se voou.',
    en: 'The lines of those flights change. The flight log is kept: if the area goes back to what it was, they count as done again. The map keeps showing what was already flown.',
  },
  'flownMarks.hintRelief': {
    pt: 'O registo de voos fica guardado: com o relevo de antes, voltam a contar como feitos.',
    en: 'The flight log is kept: with the previous terrain, they count as done again.',
  },
  'flownMarks.confirm': { pt: 'Continuar', en: 'Continue' },
  'flownMarks.cancel': { pt: 'Cancelar', en: 'Cancel' },
}
