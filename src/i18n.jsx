import { createContext, useContext, useMemo } from 'react'
import { MIN_WAYPOINT_DIST_M } from './mission/limits/terrain.js'
import controlPanelDict from './i18n/dict.controlPanel.js'
import missionModesDict from './i18n/dict.missionModes.js'
import preflightDict from './i18n/dict.preflight.js'
import settingsDict from './i18n/dict.settings.js'
import basesDict from './i18n/dict.bases.js'
import cardsDict from './i18n/dict.cards.js'
import errorsDict from './i18n/dict.errors.js'
import windowsDict from './i18n/dict.windows.js'
import operationDict from './i18n/dict.operation.js'
import templatesDict from './i18n/dict.templates.js'
import guideDict from './i18n/dict.guide.js'
import specDict from './i18n/dict.spec.js'
import drawDict from './i18n/dict.draw.js'
import importsDict from './i18n/dict.imports.js'
import airspaceDict from './i18n/dict.airspace.js'

/**
 * Internacionalização PT/EN.
 *
 * Uso: envolver a app em <LangContext.Provider value={lang}> e, nos
 * componentes, `const t = useT()` seguido de `t('chave')` ou
 * `t('chave', { n: 3 })` para interpolar `{n}`. Chaves em falta caem para
 * pt e, em último caso, para a própria chave (visível, para ser corrigida).
 */

export const LANGS = [
  { code: 'pt', flag: '🇵🇹', label: 'Português' },
  { code: 'en', flag: '🇬🇧', label: 'English' },
]

export const LangContext = createContext('pt')

export function useLang() {
  return useContext(LangContext)
}

/** Tradução pura: a mesma de `useT`, para quem não pode usar hooks (fronteiras de erro). */
export function translate(lang, key, vars) {
  const entry = DICT[key]
  let s = entry ? (entry[lang] ?? entry.pt) : key
  if (vars) {
    for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v))
  }
  return s
}

/** @returns {(key: string, vars?: Record<string, any>) => string} */
export function useT() {
  const lang = useContext(LangContext)
  // memoizada por língua (M3-C8): uma função nova em cada render era
  // dependência do seguimento de terreno e das fichas de campo, que se
  // refaziam — com a rota, a folga, o preflight e o mapa — a cada tecla no
  // nome da missão (4,6 s de tarefas longas em 10 teclas numa área de 5 × 4 km)
  return useMemo(
    () =>
      (key, vars = undefined) =>
        translate(lang, key, vars),
    [lang],
  )
}

const BASE_DICT = {
  /* ---- Cabeçalho ---- */
  'app.subtitle': {
    pt: 'Grelhas fotogramétricas / LiDAR · exportação KML & WPML para DJI Pilot 2',
    en: 'Photogrammetry / LiDAR grids · KML & WPML export for DJI Pilot 2',
  },
  'app.helpTitle': {
    pt: 'Instruções e informação da aplicação',
    en: 'Instructions and app information',
  },
  'app.help': { pt: 'Ajuda', en: 'Help' },
  'app.lang': { pt: 'Língua', en: 'Language' },
  'app.views': { pt: 'Vistas', en: 'Views' },
  // o projecto no cabeçalho: o nome da missão, se está gravado, e o menu
  'app.project.menu': { pt: 'Projecto', en: 'Project' },
  'app.project.title': {
    pt: 'Projecto: mudar o nome, guardar, abrir, repor tudo',
    en: 'Project: rename, save, open, reset everything',
  },
  'app.project.label': { pt: 'Projecto {name}, {state}', en: 'Project {name}, {state}' },
  // antes da primeira gravação automática, sem o estado
  'app.project.labelPending': { pt: 'Projecto {name}', en: 'Project {name}' },
  'app.project.saved': { pt: 'só no browser', en: 'browser only' },
  'app.project.savedTitle': {
    pt: 'Gravado automaticamente neste browser. As últimas alterações não estão em nenhum ficheiro: use «Guardar projecto».',
    en: 'Saved automatically in this browser. The latest changes are not in any file: use “Save project”.',
  },
  'app.project.inFile': { pt: 'em ficheiro', en: 'saved to file' },
  'app.project.inFileTitle': {
    pt: 'Tudo o que está aqui foi guardado num ficheiro, ou aberto dele.',
    en: 'Everything here was saved to a file, or opened from one.',
  },
  'app.project.saving': { pt: 'a gravar…', en: 'saving…' },
  'app.project.savingTitle': {
    pt: 'A gravar a última alteração neste browser.',
    en: 'Saving the latest change in this browser.',
  },
  'app.project.stopped': { pt: 'gravação parada', en: 'saving stopped' },
  'app.project.stoppedTitle': {
    pt: 'Este projecto foi alterado noutro separador: escolha no aviso qual fica.',
    en: 'This project was changed in another tab: choose in the notice which one stays.',
  },
  'app.conflict.title': {
    pt: 'Este projecto foi alterado noutro separador.',
    en: 'This project was changed in another tab.',
  },
  'app.conflict.body': {
    pt: 'A gravação automática deste parou, para não apagar o que o outro gravou. Escolha o que fica:',
    en: 'Automatic saving stopped here, so as not to erase what the other one saved. Choose which stays:',
  },
  'app.conflict.bodyAt': {
    pt: 'A gravação automática deste parou, para não apagar o que o outro gravou às {time} («{name}»). Escolha o que fica:',
    en: 'Automatic saving stopped here, so as not to erase what the other one saved at {time} (“{name}”). Choose which stays:',
  },
  'app.conflict.unread': {
    pt: 'O que o outro gravou não se consegue ler aqui: recarregue a página.',
    en: 'What the other one saved cannot be read here: reload the page.',
  },
  'app.conflict.load': { pt: 'Carregar a versão mais recente', en: 'Load the latest version' },
  'app.conflict.keep': {
    pt: 'Ficar com esta (substitui a outra)',
    en: 'Keep this one (replaces the other)',
  },
  'app.unsaved.title': {
    pt: 'O trabalho não está a ficar gravado neste browser.',
    en: 'Your work is not being saved in this browser.',
  },
  'app.unsaved.body': {
    pt: 'O espaço dele está cheio ou bloqueado, e o que mudou perde-se ao fechar a página. Guarde o projecto em ficheiro: leva o plano, a checklist e os voos feitos. Para libertar espaço, apague os dados deste site nas definições do browser (leva as checklists de todas as missões: guarde-as antes) e abra o ficheiro.',
    en: 'Its space is full or blocked, and what changed is lost when the page closes. Save the project to a file: it carries the plan, the checklist and the flights done. To free space, delete this site’s data in the browser settings (that takes the checklists of every mission: save them first) and open the file.',
  },
  'app.unsaved.checklist': {
    pt: 'O espaço dele está cheio ou bloqueado, e o que mudou na checklist perde-se ao fechar a página. Volte ao planeador e use «Guardar projecto»: o ficheiro leva a checklist e os voos feitos.',
    en: 'Its space is full or blocked, and what changed in the checklist is lost when the page closes. Go back to the planner and use “Save project”: the file carries the checklist and the flights done.',
  },
  'app.unsaved.save': { pt: 'Guardar em ficheiro', en: 'Save to a file' },
  'app.unsaved.copies': {
    pt: 'Apagar {n} cópias de projectos que não abriram',
    en: 'Delete {n} copies of projects that did not open',
  },
  'app.unsaved.copies.one': {
    pt: 'Apagar a cópia de um projecto que não abriu',
    en: 'Delete the copy of a project that did not open',
  },
  'app.unsaved.retry': { pt: 'Tentar outra vez', en: 'Try again' },
  'app.dense.title': { pt: 'Este plano não foi calculado.', en: 'This plan was not calculated.' },
  'app.dense.body': {
    pt: 'Daria cerca de {flights} voos, com {lines} linhas e {km} km, e a página pode ficar parada enquanto o calcula (com milhares de voos, dezenas de segundos). Aumente o espaçamento entre faixas ou reduza a área.',
    en: 'It would give about {flights} flights, with {lines} lines and {km} km, and the page may freeze while calculating it (with thousands of flights, tens of seconds). Increase the line spacing or reduce the area.',
  },
  'app.dense.go': { pt: 'Calcular mesmo assim', en: 'Calculate anyway' },
  'app.dense.busy': { pt: 'A calcular…', en: 'Calculating…' },
  'app.exporting': { pt: 'A exportar…', en: 'Exporting…' },
  'app.project.notSaved': { pt: 'não gravado', en: 'not saved' },
  'app.project.notSavedTitle': {
    pt: 'O browser recusou a gravação automática: use «Guardar projecto» para não perder o trabalho.',
    en: 'The browser refused the automatic save: use “Save project” so you do not lose your work.',
  },
  'app.project.rename': { pt: 'Mudar o nome', en: 'Rename' },
  // a seta do botão de exportar: as outras exportações do separador, com
  // os nomes do painel e uma linha a dizer o que sai
  'app.exportMore': { pt: 'Outras exportações', en: 'Other exports' },
  'app.menu.areaKml': {
    pt: 'Só o contorno de fora, para o Pilot 2, que não aceita buracos: as zonas não vão no ficheiro',
    en: 'The outer outline only, for Pilot 2, which does not accept holes: the zones are not in the file',
  },
  'app.menu.all': {
    pt: 'Um KMZ por voo, pela ordem de voo',
    en: 'One KMZ per flight, in flight order',
  },
  'app.menu.byBase': {
    pt: 'Uma pasta por base, para vários pilotos',
    en: 'One folder per base, for several pilots',
  },
  'app.menu.kmlAll': {
    pt: 'Um KML por bloco, para a missão de mapeamento do Pilot 2',
    en: 'One KML per block, for a Pilot 2 mapping mission',
  },
  'app.menu.kmlByBase': {
    pt: 'Uma pasta por base e um KML por bloco',
    en: 'One folder per base and one KML per block',
  },
  'app.menu.basesKml': {
    pt: 'As bases, as zonas e os blocos, para o Google Earth',
    en: 'The bases, zones and blocks, for Google Earth',
  },
  /* ---- Falhas de exportação (E4.1) ---- */
  'export.failed': {
    pt: 'A exportação foi cancelada e o ficheiro não foi escrito.',
    en: 'Export cancelled; no file was written.',
  },
  'export.err.unknown': {
    pt: 'Erro inesperado ao escrever o ficheiro: {d}',
    en: 'Unexpected error while writing the file: {d}',
  },
  'export.err.no-waypoints': { pt: 'O plano não tem waypoints.', en: 'The plan has no waypoints.' },
  'export.err.too-few-waypoints': {
    pt: 'Uma rota precisa de pelo menos dois waypoints: o Pilot 2 não aceita um só.',
    en: 'A route needs at least two waypoints: Pilot 2 does not accept a single one.',
  },
  'export.err.oblique-no-area': {
    pt: 'Há um voo sem área fechada: a oblíqua inteligente precisa de «Bateria», «Quadrícula» ou um só voo.',
    en: 'One flight has no closed area: Smart Oblique needs “Battery”, “Grid” or a single flight.',
  },
  'export.err.duplicate-file-name': {
    pt: 'Dois ficheiros com o mesmo nome no ZIP.',
    en: 'Two files with the same name in the ZIP.',
  },
  'export.err.too-many-waypoints': {
    pt: 'O plano excede os 65\u00a0536 waypoints que uma rota WPML admite.',
    en: 'The plan exceeds the 65,536 waypoints a WPML route allows.',
  },
  'export.err.waypoint-malformed': { pt: 'Waypoint malformado.', en: 'Malformed waypoint.' },
  'export.err.waypoint-not-finite': {
    pt: 'Coordenada não numérica num waypoint.',
    en: 'Non-numeric coordinate in a waypoint.',
  },
  'export.err.waypoint-out-of-range': {
    pt: 'Coordenada fora do alcance geográfico válido.',
    en: 'Coordinate outside the valid geographic range.',
  },
  'export.err.height-not-finite': {
    pt: 'Altura não numérica num waypoint (verifique o seguimento de terreno).',
    en: 'Non-numeric height in a waypoint (check terrain following).',
  },
  'export.err.altitude-not-finite': { pt: 'Altura inválida.', en: 'Invalid height.' },
  'export.err.altitude-not-positive': {
    pt: 'A altura tem de ser positiva.',
    en: 'The height must be positive.',
  },
  'export.err.speed-out-of-range': {
    pt: 'Velocidade fora do intervalo admissível: reveja os parâmetros do plano.',
    en: 'Speed outside the admissible range: check the plan parameters.',
  },
  'export.err.per-waypoint-not-finite': {
    pt: 'Uma acção por waypoint tem um rumo ou uma inclinação que não é número ({d}). A exportação foi travada — sem isto o valor entrava tal e qual no ficheiro e só o comando o recusaria, já no campo.',
    en: 'A per-waypoint action has a non-numeric heading or pitch ({d}). Export was stopped — without this the value would land verbatim in the file and only the controller would reject it, already in the field.',
  },
  'export.err.per-waypoint-invalid': {
    pt: 'Uma entrada de acções por waypoint tem um formato inesperado ({d}).',
    en: 'A per-waypoint action entry has an unexpected shape ({d}).',
  },
  'export.err.param-out-of-range': {
    pt: 'Parâmetro de missão fora do intervalo admissível: reveja os parâmetros do plano.',
    en: 'Mission parameter outside the admissible range: check the plan parameters.',
  },
  'export.err.speed-invalid': { pt: 'Velocidade inválida.', en: 'Invalid speed.' },
  'export.err.pointcloud-unconfirmed': {
    pt: 'Exportação recusada: há definições de aquisição da L3 sem valor confirmado por um ficheiro do Pilot 2 (veja o preflight).',
    en: 'Export refused: some L3 acquisition settings have no value confirmed by a Pilot 2 file (see the preflight).',
  },
  'export.err.pointcloud-no-lines': {
    pt: 'A Zenmuse L3 só se exporta na área: neste modo o ficheiro não levava as ordens de gravação da nuvem de pontos.',
    en: 'The Zenmuse L3 is only exported in the area mode: in this mode the file would carry no point-cloud recording commands.',
  },
  'export.err.wpml-enums-missing': {
    pt: 'Perfil de aeronave/payload sem os enums WPML necessários.',
    en: 'Aircraft/payload profile is missing the required WPML enums.',
  },
  'export.err.param-not-finite': {
    pt: 'Parâmetro de missão não numérico.',
    en: 'Non-numeric mission parameter.',
  },
  'export.err.ring-too-short': {
    pt: 'A área precisa de pelo menos três vértices.',
    en: 'The area needs at least three vertices.',
  },
  'export.err.calibration-no-terrain': {
    pt: 'O ponto de calibração está fora do relevo carregado, e é do chão dele que contam as alturas do ficheiro. Mude o ponto ou carregue relevo que o cubra.',
    en: 'The calibration point is outside the loaded elevation data, and the heights in the file count from the ground there. Move the point or load terrain that covers it.',
  },
  'export.err.calibration-base-no-terrain': {
    pt: 'A base de onde o voo de calibração descola está fora do relevo carregado, e é do chão dela que contam as alturas do ficheiro. Descole do ponto de calibração (cartão 3) ou carregue relevo que cubra a base.',
    en: 'The base where the calibration flight takes off is outside the loaded elevation data, and the heights in the file count from the ground there. Take off from the calibration point (card 3) or load terrain that covers the base.',
  },
  'export.err.calibration-transit-no-terrain': {
    pt: 'Falta relevo entre a base e a figura de calibração: ali não se sabe a que altura do chão se voa. Descole do ponto de calibração (cartão 3) ou carregue relevo que cubra o caminho.',
    en: 'There is no elevation data between the base and the calibration figure, so the height above ground there is unknown. Take off from the calibration point (card 3) or load terrain that covers the way.',
  },
  'export.err.calibration-transit-collision': {
    pt: 'Entre a base e a figura de calibração a aeronave entra no relevo. Descole do ponto de calibração (cartão 3) ou suba a altura de segurança na descolagem e a de regresso.',
    en: 'Between the base and the calibration figure the aircraft goes into the terrain. Take off from the calibration point (card 3) or raise the take-off safety height and the return height.',
  },
  'export.err.calibration-figure-no-terrain': {
    pt: 'Falta relevo debaixo de parte da figura de calibração: ali não se sabe a que altura do chão se voa. Mude o ponto, reduza o lado dos quadrados ou carregue relevo que cubra a figura.',
    en: 'Part of the calibration figure has no elevation data under it, so the height above ground there is unknown. Move the point, reduce the side of the squares or load terrain that covers the figure.',
  },
  'export.err.flight-over-zone': {
    pt: 'Já feito, e toca numa zona a não sobrevoar marcada depois: {d}. Não se volta a exportar.',
    en: 'Already flown, and it touches a no-overflight zone marked afterwards: {d}. It is not exported again.',
  },
  'export.err.calibration-nofly': {
    pt: 'A figura de calibração atravessa uma zona a não sobrevoar. Mude o ponto ou reduza o lado dos quadrados.',
    en: 'The calibration figure crosses a no-overflight zone. Move the point or reduce the side of the squares.',
  },
  'export.err.calibration-nofly-base': {
    pt: 'A base de onde o voo de calibração descola está dentro de uma zona a não sobrevoar, ou perto de mais dela. Mude a base ou descole do ponto de calibração (cartão 3).',
    en: 'The base the calibration flight takes off from is inside a no-overflight zone, or too close to it. Move the base or take off from the calibration point (card 3).',
  },
  'export.err.calibration-nofly-path': {
    pt: 'Não há caminho entre o sítio de onde o voo de calibração descola e a figura que respeite a distância às zonas a não sobrevoar. Mude o ponto de calibração.',
    en: 'No path between the place the calibration flight takes off from and the figure keeps the distance to the no-overflight zones. Move the calibration point.',
  },
  'export.err.inspection-points-close': {
    pt: `Dois pontos de inspecção seguidos estão a menos de ${MIN_WAYPOINT_DIST_M} m ({d}). A DJI pede mais de 2 m entre waypoints, e aqui guarda-se uma folga: a aeronave saltava um deles. Afaste-os, mude a ordem ou retire um.`,
    en: `Two consecutive inspection points are closer than ${MIN_WAYPOINT_DIST_M} m ({d}). DJI asks for more than 2 m between waypoints, and a margin is kept here: the aircraft would skip one of them. Move them apart, change the order or remove one.`,
  },
  'export.err.calibration-collision': {
    pt: 'A figura de calibração entra no relevo. Mude o ponto ou suba a altura de calibração.',
    en: 'The calibration figure enters the terrain. Move the point or raise the calibration height.',
  },
  'app.view3d': { pt: 'Vista 3D', en: '3D View' },
  'app.view3dReady': {
    pt: 'Ver as linhas de voo em 3D sobre o relevo',
    en: 'View the flight lines in 3D over the terrain',
  },
  'app.view3dNotReady': {
    pt: 'Carregue primeiro o relevo (cartão 2, Área e relevo) e gere um plano',
    en: 'Load the terrain first (card 2, Area and terrain) and generate a plan',
  },
  'app.checklist': { pt: 'Checklist de campo', en: 'Field checklist' },
  'app.checklistTitle': {
    pt: 'Checklist de campo UAS (pré-campo, durante, pós-campo) + relatório de missão',
    en: 'UAS field checklist (pre-field, in-field, post-field) + mission report',
  },
  // o par KML do botão de exportar (fim do cartão 7 e seta do cabeçalho): com
  // a área em vários voos, os KML dos blocos num ZIP, como o KMZ
  'app.exportKml': { pt: 'Exportar KML da área', en: 'Export area KML' },
  'app.exportKmlZip': { pt: 'Exportar KML da área (ZIP)', en: 'Export area KML (ZIP)' },
  // só o polígono da área inteira, na seta, quando o de cima é um ZIP
  'app.areaKml': { pt: 'Polígono da área (KML)', en: 'Area polygon (KML)' },
  'map.region': { pt: 'Mapa', en: 'Map' },
  'map.skip': { pt: 'Saltar para o mapa', en: 'Skip to the map' },
  // o que o leitor de ecrã ouve (useMapStatus)
  'map.said.done': {
    pt: 'Área concluída: {n} vértices, {ha} ha.',
    en: 'Area finished: {n} vertices, {ha} ha.',
  },
  'map.said.move': { pt: 'Área movida. Centro: {at}', en: 'Area moved. Centre: {at}' },
  'map.said.turn': {
    pt: 'Área rodada. O primeiro lado fica a {deg}°.',
    en: 'Area rotated. The first side is now at {deg}°.',
  },
  'map.said.atTm06': { pt: 'M {x} m, P {y} m.', en: 'E {x} m, N {y} m.' },
  'map.said.atWgs84': {
    pt: 'longitude {x}°, latitude {y}°.',
    en: 'longitude {x}°, latitude {y}°.',
  },
  'map.creditImagery': { pt: 'Imagens © Esri', en: 'Imagery © Esri' },
  'map.creditLabels': { pt: 'Etiquetas © Esri', en: 'Labels © Esri' },
  'map.creditTopo': { pt: 'Topográfico © Esri', en: 'Topographic © Esri' },
  'map.moveArea': {
    pt: 'Arraste para mover a área, com as zonas de dentro. As bases e as outras zonas ficam.',
    en: 'Drag to move the area, with the zones inside it. The bases and the other zones stay.',
  },
  'map.moveAreaName': {
    pt: 'Mover a área: arraste, ou use as setas (1 m; 10 m com Shift)',
    en: 'Move the area: drag, or use the arrow keys (1 m; 10 m with Shift)',
  },
  'map.turnArea': {
    pt: 'Arrastar para rodar a área à volta do centro (a direcção das linhas não muda)',
    en: 'Drag to rotate the area about its centre (the line direction does not change)',
  },
  'map.turnAreaName': {
    pt: 'Rodar a área: arraste, ou use as setas (1°; 10° com Shift)',
    en: 'Rotate the area: drag, or use the arrow keys (1°; 10° with Shift)',
  },
  'map.closePolygon': {
    pt: 'Clique para fechar o polígono',
    en: 'Click to close the polygon',
  },
  'app.exportKmlTitle': {
    pt: 'Só o polígono da área, para definir o levantamento no DJI Pilot 2',
    en: 'The area polygon only, to set the survey up in DJI Pilot 2',
  },
  // a área em vários voos: qual dos ZIP de «Exportar voos» o botão escreve
  'app.exportKmlAllTitle': {
    pt: 'Um KML por bloco, todos soltos num ZIP ({file}): o mesmo que «Todos os blocos (KML, ZIP)» em «Exportar voos». O polígono da área inteira, sozinho, é «Polígono da área (KML)», na seta do botão de exportar.',
    en: 'One KML per block, all loose in a ZIP ({file}): the same as “All blocks (KML, ZIP)” under “Export flights”. The whole area polygon alone is “Area polygon (KML)”, under the export button’s arrow.',
  },
  'app.exportKmlByBaseTitle': {
    pt: 'Um KML por bloco, numa pasta por base ({file}): o mesmo que «Blocos por base (KML, ZIP)» em «Exportar voos». O polígono da área inteira, sozinho, é «Polígono da área (KML)», na seta do botão de exportar.',
    en: 'One KML per block, in one folder per base ({file}): the same as “Blocks by base (KML, ZIP)” under “Export flights”. The whole area polygon alone is “Area polygon (KML)”, under the export button’s arrow.',
  },
  'app.kmlHoleNote': {
    pt: 'O buraco fica de fora do KML (o Pilot 2 não tem zonas de exclusão): a missão do Pilot 2 vai cobri-lo.',
    en: 'The hole is left out of the KML (Pilot 2 has no exclusion zones): the Pilot 2 mission will cover it.',
  },
  'app.kmlOutsideNote': {
    pt: 'As zonas fora da área também não vão no KML ({n}): a missão do Pilot 2 não as contorna.',
    en: 'The zones outside the area are not in the KML either ({n}): the Pilot 2 mission does not go around them.',
  },
  'app.kmlHolesNote': {
    pt: 'Os {n} buracos ficam de fora do KML (o Pilot 2 não tem zonas de exclusão): a missão do Pilot 2 vai cobri-los.',
    en: 'The {n} holes are left out of the KML (Pilot 2 has no exclusion zones): the Pilot 2 mission will cover them.',
  },
  'app.kmlPartsNote': {
    pt: 'A área tem {n} partes: o KML leva só a maior.',
    en: 'The area has {n} parts: the KML carries only the largest.',
  },
  'app.kmlCellNote': {
    pt: 'A célula desligada fica dentro do polígono do KML: a missão do Pilot 2 vai cobri-la.',
    en: 'The disabled cell stays inside the KML polygon: the Pilot 2 mission will cover it.',
  },
  'app.kmlCellsNote': {
    pt: 'As {n} células desligadas ficam dentro do polígono do KML: a missão do Pilot 2 vai cobri-las.',
    en: 'The {n} disabled cells stay inside the KML polygon: the Pilot 2 mission will cover them.',
  },
  // um só nome para a exportação da missão do separador aberto (cabeçalho e
  // painéis): o destino e quantos voos saem (sem plano, só o destino)
  'app.exportMission': { pt: 'Exportar para o Pilot 2', en: 'Export to Pilot 2' },
  'app.exportMissionN': {
    pt: 'Exportar para o Pilot 2 ({n} voos)',
    en: 'Export to Pilot 2 ({n} flights)',
  },
  'app.exportMissionNOne': {
    pt: 'Exportar para o Pilot 2 (1 voo)',
    en: 'Export to Pilot 2 (1 flight)',
  },
  'app.exportWpmlTitle': {
    pt: 'Um ficheiro KMZ com a missão completa da DJI (WPML: wpmz/template.kml + waylines.wpml)',
    en: 'One KMZ file with the full DJI mission (WPML: wpmz/template.kml + waylines.wpml)',
  },
  // a área em vários voos: qual dos ZIP de «Exportar voos» o botão escreve
  'app.exportWpmlAllTitle': {
    pt: 'Um KMZ por voo, todos soltos num ZIP ({file}): o mesmo que «Todos os voos (KMZ, ZIP)» em «Exportar voos».',
    en: 'One KMZ per flight, all loose in a ZIP ({file}): the same as “All flights (KMZ, ZIP)” under “Export flights”.',
  },
  'app.exportWpmlByBaseTitle': {
    pt: 'Um KMZ por voo, numa pasta por base ({file}): o mesmo que «Voos por base (KMZ, ZIP)» em «Exportar voos».',
    en: 'One KMZ per flight, in one folder per base ({file}): the same as “Flights by base (KMZ, ZIP)” under “Export flights”.',
  },
  'app.loading3d': { pt: 'A carregar a vista 3D…', en: 'Loading 3D view…' },
  'app.report': { pt: 'Relatório', en: 'Report' },
  'app.reportTitle': {
    pt: 'Relatório imprimível do plano de missão (mapa, parâmetros, blocos, GCPs)',
    en: 'Printable mission plan report (map, parameters, blocks, GCPs)',
  },
  'app.loadingReport': { pt: 'A preparar o relatório…', en: 'Preparing the report…' },
  /* ---- Fronteiras de erro (M3-C4) ---- */
  'app.errTitle': { pt: 'Algo correu mal', en: 'Something went wrong' },
  'app.errWindow': { pt: 'Esta janela não abriu: {msg}', en: 'This window could not open: {msg}' },
  'app.errApp': { pt: 'A aplicação parou: {msg}', en: 'The application stopped: {msg}' },
  'app.errOffline': {
    pt: 'Sem rede, uma janela que ainda não tinha sido aberta nesta sessão pode não carregar; o planeador e o projecto continuam como estavam.',
    en: 'Without a network, a window not yet opened in this session may fail to load; the planner and the project are unchanged.',
  },
  'app.errClose': { pt: 'Fechar', en: 'Close' },
  'app.errReload': { pt: 'Recarregar a página', en: 'Reload the page' },
  'app.errClearProject': {
    pt: 'Guardar uma cópia do projecto gravado e recarregar sem ele',
    en: 'Keep a copy of the stored project and reload without it',
  },
  /* ---- Ficheiro de projecto ---- */
  'project.err.invalid': {
    pt: 'Este ficheiro não é um projecto do planeador (um .json guardado com «Guardar projecto»), ou tem coordenadas inválidas.',
    en: 'This file is not a planner project (a .json saved with “Save project”), or it has invalid coordinates.',
  },
  'project.err.vertices': {
    pt: 'Este projecto não abre: tem {n} vértices onde a aplicação aguenta {max}. Simplifique o contorno no SIG e importe-o como área.',
    en: 'This project does not open: it has {n} vertices where the app can handle {max}. Simplify the outline in the GIS and import it as an area.',
  },
  'project.err.range': {
    pt: 'Este projecto não abre: tem um vértice em longitude {lon}, latitude {lat}, que não existe. As coordenadas são em graus (WGS84), e não em metros.',
    en: 'This project does not open: it has a vertex at longitude {lon}, latitude {lat}, which does not exist. Coordinates are in degrees (WGS84), not in metres.',
  },
  'project.err.span': {
    pt: 'Este projecto não abre: tem um contorno que se estende por {deg}°, e o máximo são {max}°. Um dos vértices está fora do sítio.',
    en: 'This project does not open: it has an outline that spans {deg}°, and the maximum is {max}°. One of the vertices is out of place.',
  },
  'project.err.rejected': {
    pt: 'O projecto gravado neste browser não foi lido (de outra versão, ou danificado). Ficou guardado numa cópia ({key}) e não foi substituído.',
    en: 'The project stored in this browser could not be read (another version, or damaged). It was kept as a copy ({key}) and not overwritten.',
  },

  /* ---- Painel de métricas ---- */
  'stats.gsd': { pt: 'GSD', en: 'GSD' },
  'stats.gsdCentre': { pt: 'GSD (centro da imagem)', en: 'GSD (frame centre)' },
  'stats.gsdCentreHint': {
    pt: 'Com o gimbal oblíquo o GSD usa a distância inclinada ao centro da imagem (altura ÷ sen|pitch|); nos bordos superiores da imagem é pior.',
    en: 'With an oblique gimbal the GSD uses the slant range to the frame centre (height ÷ sin|pitch|); the upper frame edges are worse.',
  },
  'stats.gsdBoth': {
    pt: '{nadir} nadir · {oblique} cm/px oblíqua',
    en: '{nadir} nadir · {oblique} cm/px oblique',
  },
  'stats.gsdBothHint': {
    pt: 'Duas das três passagens são oblíquas: o GSD delas é ao centro da imagem. A nadir extra decide o ortomosaico e a altura que se calcula do «GSD».',
    en: 'Two of the three passes are oblique: their GSD is at the frame centre. The extra nadir pass drives the orthomosaic and the height calculated from the “GSD”.',
  },
  'stats.storageHint': {
    pt: 'O espaço no cartão não se calcula: o catálogo não tem o tamanho por ficheiro desta câmara. Meça uma foto no formato que vai usar e multiplique.',
    en: 'Card space is not computed: the catalogue has no size per file for this camera. Measure one photo in the format you will use and multiply.',
  },
  'stats.gsdOblique': { pt: '— (oblíqua)', en: 'n/a (oblique)' },
  'stats.gsdRangeHint': {
    pt: 'Intervalo [pior, melhor] com o erro de posicionamento e o relevo dentro da área (ver Métodos §2).',
    en: 'Range [worst, best] with positioning error and relief inside the area (see Methods §2).',
  },
  'stats.overlapRange': { pt: 'Sobreposição efectiva', en: 'Effective overlap' },
  'stats.overlapRangeHint': {
    pt: 'Frontal / lateral no pior caso do posicionamento e do relevo; o mínimo habitual é 60 / 50 %.',
    en: 'Forward / side in the worst case of positioning and relief; the usual minimum is 60 / 50 %.',
  },
  'stats.density': { pt: 'Densidade LiDAR', en: 'LiDAR density' },
  'stats.densityHint': {
    pt: 'Média na área, PRR ÷ (velocidade × espaçamento), com as grelhas todas somadas e o PRR (taxa de repetição de impulsos) de retorno único — conservador; com retornos múltiplos aumenta. Com um FOV de trabalho mais estreito, só contam os impulsos que caem dentro dele. Não muda com a altura.',
    en: 'Area mean, PRR ÷ (speed × line spacing), with every grid added up and the single-return PRR (pulse repetition rate) — conservative; multiple returns raise it. With a narrower working FOV, only the pulses inside it count. It does not change with height.',
  },
  'stats.densityMin': { pt: 'Densidade mínima', en: 'Minimum density' },
  'stats.densityMinHint': {
    pt: 'Estimativa para o sítio com menos pontos entre linhas, longe da orla da área. Na L3 sai das curvas do manual, por modo de varrimento e taxa de impulsos. Com o relevo carregado, do pior sítio ao melhor: onde a faixa estreita e a sobreposição desce de 50 % passa uma só linha. Não se calcula abaixo de 20 % de sobreposição lateral, nem com o Mapper+: o fabricante só publica a média.',
    en: 'Estimate for the spot with the fewest points between lines, away from the edge of the area. For the L3 it comes from the curves in the manual, by scan mode and pulse rate. With terrain loaded, from the worst spot to the best: where the swath narrows and the overlap drops below 50 %, only one line passes. It is not computed below 20 % side overlap, nor for the Mapper+: the manufacturer publishes only the average.',
  },
  'stats.densityMinWhere': { pt: 'longe da orla da área', en: 'away from the edge of the area' },
  'stats.densityMinNone.terrain': {
    pt: 'sem valor: no relevo, a sobreposição desce de 20 %',
    en: 'no value: over the terrain, the overlap drops below 20 %',
  },
  'stats.densityMinNone.profile': {
    pt: 'não publicada',
    en: 'not published',
  },
  'stats.densityMinNone.edge': {
    pt: 'sem valor: há chão por varrer no limite da área',
    en: 'no value: some ground at the area limit is not covered',
  },
  'stats.densityMinNone.overlap': {
    pt: 'requer 20 % lateral',
    en: 'needs 20 % side overlap',
  },
  'stats.footprint': { pt: 'Pegada no solo', en: 'Ground footprint' },
  'stats.swath': { pt: 'largura {v} m', en: 'swath {v} m' },
  'stats.spacing': { pt: 'Espaçamento entre linhas', en: 'Line spacing' },
  'stats.interval': { pt: 'Intervalo de disparo', en: 'Trigger interval' },
  'stats.area': { pt: 'Área', en: 'Area' },
  'stats.areaDrawn': { pt: 'Área desenhada', en: 'Drawn area' },
  'stats.areaMargin': { pt: 'Área com margem', en: 'Area with buffer' },
  'stats.areaMarginHint': {
    pt: 'O que as linhas cobrem: a área desenhada mais a margem à volta. Entre blocos vizinhos, a margem que se voa duas vezes conta uma.',
    en: 'What the lines cover: the drawn area plus the buffer around it. Between neighbouring blocks, the buffer flown twice counts once.',
  },
  'stats.withMargin': { pt: '{ha} ha com margem', en: '{ha} ha with buffer' },
  'stats.lines': { pt: 'Linhas', en: 'Lines' },
  'stats.circles': { pt: 'Círculos', en: 'Circles' },
  'stats.waypoints': { pt: 'Waypoints', en: 'Waypoints' },
  'stats.waypointsHint': {
    pt: 'Os waypoints que vão nos KMZ, somados todos os voos, com os que o seguimento de terreno acrescenta.',
    en: 'The waypoints written to the KMZ files, all flights added up, including those terrain following adds.',
  },
  'stats.totalDist': { pt: 'Distância total', en: 'Total distance' },
  'stats.photos': { pt: 'Fotos', en: 'Photos' },
  'stats.photosHint': {
    pt: 'Total (o disparo por distância cobre também o prolongamento) e, entre parênteses, as fotos sobre a área.',
    en: 'Total (the distance trigger also fires along the overshoot) and, in parentheses, the photos over the area.',
  },
  'stats.time': { pt: 'Tempo na missão (sem deslocação)', en: 'Mission time (no transit)' },
  'stats.timeImu': {
    pt: 'Tempo na missão (sem deslocação), com as calibrações do IMU no início e no fim de cada voo',
    en: 'Mission time (no transit), with the IMU calibrations at the start and end of each flight',
  },
  'stats.missionTime': { pt: 'Tempo na missão', en: 'Mission time' },
  'stats.baseToArea': { pt: 'Base → área', en: 'Base → area' },
  'stats.insideArea': { pt: 'dentro da área', en: 'inside the area' },
  'stats.groupQuality': { pt: 'Qualidade', en: 'Quality' },
  'stats.groupFlight': { pt: 'Voo', en: 'Flight' },
  'stats.groupOps': { pt: 'Operação', en: 'Operation' },
  'stats.passes': { pt: 'Passagens', en: 'Passes' },
  'stats.levels': { pt: 'Níveis', en: 'Levels' },
  'stats.intervalWarnHint': {
    pt: 'O pedido fica abaixo do intervalo mínimo da câmara a esta velocidade: a sobreposição e as fotos mostradas são as que ela consegue. Ver o preflight.',
    en: 'The request is below the camera’s minimum interval at this speed: the overlap and photos shown are what it can deliver. See the preflight.',
  },
  'stats.flights': { pt: 'Voos', en: 'Flights' },
  'stats.title': { pt: 'Métricas', en: 'Metrics' },
  'stats.hide': { pt: 'Recolher as métricas', en: 'Collapse the metrics' },
  'stats.show': { pt: 'Mostrar as métricas', en: 'Show the metrics' },
  'stats.basesN': { pt: '{b} bases', en: '{b} bases' },
  'stats.basesNOne': { pt: '1 base', en: '1 base' },
  'stats.fromBase': { pt: 'base {b}', en: 'base {b}' },
  'stats.flightsN': { pt: '{n} voos', en: '{n} flights' },
  'stats.flightsNOne': { pt: '1 voo', en: '1 flight' },
  'stats.batteries': { pt: 'Conjuntos de baterias', en: 'Battery sets' },
  'stats.setsNeeded': { pt: '{n} necessários', en: '{n} needed' },
  'stats.setsNeededOne': { pt: '1 necessário', en: '1 needed' },
  'stats.setsVs': { pt: '{n} necessários · {s} na equipa', en: '{n} needed · {s} in the team' },
  'stats.setsVsOne': { pt: '1 necessário · {s} na equipa', en: '1 needed · {s} in the team' },
  // com os recarregados por dia na Configuração: o que cabe num dia (#177)
  'stats.setsDay': { pt: '{n} necessários · {c} por dia', en: '{n} needed · {c} per day' },
  'stats.setsDayOne': { pt: '1 necessário · {c} por dia', en: '1 needed · {c} per day' },
  'stats.setsShortHint': {
    pt: 'A missão pede mais voos do que os conjuntos de baterias que a equipa tem: conte com recarregar no campo.',
    en: 'The mission needs more flights than the battery sets the team has: plan on recharging in the field.',
  },
  'stats.longest': { pt: 'Voo mais longo', en: 'Longest flight' },
  'stats.longestOf': { pt: 'Voo mais longo · {label}', en: 'Longest flight · {label}' },
  'stats.vsBattery': { pt: 'Duração do voo', en: 'Flight time' },
  'stats.ofUseful': { pt: 'de {u}', en: 'of {u}' },
  'stats.routeOnly': { pt: 'rota {r}', en: 'route {r}' },
  'stats.usefulPct': {
    pt: '{p} % do tempo útil da bateria',
    en: "{p} % of the battery's usable time",
  },
  'stats.longestHint': {
    pt: 'Com a deslocação desde a base, contra o tempo útil de um conjunto de baterias. Âmbar acima de 90 %, vermelho acima de 100 %.',
    en: 'Including transit from the base, against the usable time of one battery set. Amber above 90 %, red above 100 %.',
  },
  'stats.totalTime': { pt: 'Tempo total', en: 'Total time' },
  'stats.totalTimeHint': {
    pt: 'Soma de todos os voos, {note}; sem trocas de bateria nem mudanças de base.',
    en: 'Sum of all flights, {note}; without battery swaps or base moves.',
  },
  // o que o «Tempo total» conta (totalTimeNote, src/i18n/sets.js)
  'time.transit.bases': { pt: 'com deslocações', en: 'with transit' },
  'time.transit.estimated': {
    pt: 'com deslocações estimadas (sem base marcada)',
    en: 'with estimated transit (no base marked)',
  },
  'time.transit.none': { pt: 'sem deslocações', en: 'without transit' },
  'time.offRoute': { pt: 'com o tempo fora da rota', en: 'with the off-route time' },
  'time.withGround': {
    pt: '{way} e {min} min no chão por voo',
    en: '{way} and {min} min on the ground per flight',
  },

  /* ---- Vista 3D ---- */
  'map3d.title': { pt: 'Vista 3D', en: '3D View' },
  'map3d.exaggeration': { pt: 'Exagero vertical', en: 'Vertical exaggeration' },
  'map3d.reset': { pt: 'Repor vista', en: 'Reset view' },
  'map3d.close': { pt: 'Fechar', en: 'Close' },
  'map3d.noWebgl': {
    pt: 'A vista 3D não abre neste browser (sem WebGL): {msg}. O planeador continua; feche esta janela.',
    en: 'The 3D view cannot open in this browser (no WebGL): {msg}. The planner carries on; close this window.',
  },

  /* ---- Ajuda ---- */
  'help.about': { pt: 'Acerca', en: 'About' },
  'help.closeTitle': { pt: 'Fechar (Esc)', en: 'Close (Esc)' },

  /* ---- Camadas do mapa ---- */
  'map.hybrid': { pt: 'Híbrido (Esri)', en: 'Hybrid (Esri)' },
  'map.satellite': { pt: 'Satélite (Esri)', en: 'Satellite (Esri)' },
  'map.topo': { pt: 'Topográfico (Esri)', en: 'Topographic (Esri)' },
  'map.municipalities': { pt: 'Municípios (CAOP)', en: 'Municipalities (CAOP)' },
  'map.parishes': { pt: 'Freguesias (CAOP)', en: 'Parishes (CAOP)' },
  'map.geo50k': { pt: 'Geologia 1:50 000 (LNEG)', en: 'Geology 1:50 000 (LNEG)' },
  'map.geo200k': { pt: 'Geologia 1:200 000 (LNEG)', en: 'Geology 1:200 000 (LNEG)' },
  'map.geo500k': { pt: 'Geologia 1:500 000 (LNEG)', en: 'Geology 1:500 000 (LNEG)' },
  'map.geo1m': { pt: 'Geologia 1:1 000 000 (LNEG)', en: 'Geology 1:1 000 000 (LNEG)' },
  'map.magnetic': {
    pt: 'Anomalia magnética, sul de Portugal (LNEG)',
    en: 'Magnetic anomaly, southern Portugal (LNEG)',
  },
  'map.viewsheds': { pt: 'Bacias de visão', en: 'Viewsheds' },
  'map.viewshedRadio': { pt: '{vis} % · rádio −{pct} %', en: '{vis} % · radio −{pct} %' },
  'map.zoomIn': { pt: 'Aproximar', en: 'Zoom in' },
  'map.zoomOut': { pt: 'Afastar', en: 'Zoom out' },
  'map.layers': { pt: 'Camadas do mapa', en: 'Map layers' },
  'map.drawTools': { pt: 'Desenhar no mapa', en: 'Draw on the map' },
  'map.toolBase': { pt: 'Base', en: 'Base' },
  'map.toolZone': { pt: 'Zona', en: 'Zone' },
  'map.toolInspect': { pt: 'Inspecção', en: 'Inspection' },
  'map.zoneRadius': { pt: 'raio {r} m', en: 'radius {r} m' },
  'map.vertexArea': { pt: 'Vértice {i} da área', en: 'Area vertex {i}' },
  'map.vertexZone': { pt: 'Vértice {i} da zona Z{n}', en: 'Zone Z{n} vertex {i}' },
  // a dica de uma forma só com o ícone (mapa estreito): o nome e a explicação
  'map.toolTip': { pt: '{label} · {tip}', en: '{label} · {tip}' },

  /* ---- Legenda das camadas, vista 3D, intervalo manual e descolagem da face e da órbita ---- */
  'legend.title': { pt: 'Legenda', en: 'Legend' },
  'legend.area': { pt: 'Área', en: 'Area' },
  'legend.buffer': { pt: 'Margem', en: 'Buffer' },
  'legend.lines': { pt: 'Linhas e rota', en: 'Lines and route' },
  'legend.flown': { pt: 'Já voado (outro plano)', en: 'Already flown (other plan)' },
  'legend.flownDesc': {
    pt: 'O que o registo diz que se voou antes de o plano mudar, com o número de então.',
    en: 'What the log says was flown before the plan changed, with the number it had then.',
  },
  'legend.flownTag': { pt: '{flight} já voado', en: '{flight} flown' },
  'map.calibration': { pt: 'Calibração', en: 'Calibration' },
  'map.calibrationOut': { pt: 'fora da missão', en: 'not in the mission' },
  'legend.calibration': { pt: 'Voo de calibração', en: 'Calibration flight' },
  'legend.calibrationFlight': { pt: 'Voo só seu: {flight}', en: 'A flight of its own: {flight}' },
  'legend.calibrationLines': {
    pt: 'No início do primeiro voo',
    en: 'At the start of the first flight',
  },
  'legend.calibrationOut': {
    pt: 'A tracejado: não vai na missão',
    en: 'Dashed: not in the mission',
  },
  'map.imuStart': { pt: 'início', en: 'start' },
  'map.imuEnd': { pt: 'fim', en: 'end' },
  'map.imuMid': { pt: 'a meio da linha', en: 'mid-line' },
  'legend.imu': { pt: 'Calibração do IMU', en: 'IMU calibration' },
  'legend.imuPoint': {
    pt: 'No início e no fim de cada voo: {n} vezes, até {m} m do ponto',
    en: 'At the start and end of each flight: {n} times, within {m} m of the point',
  },
  'legend.imuMid': {
    pt: 'uma passagem a meio das linhas longas',
    en: 'one pass midway along long lines',
  },
  'legend.done': { pt: 'Voos feitos', en: 'Flown flights' },
  'legend.doneDesc': {
    pt: 'Visto ao lado do número, linhas esbatidas',
    en: 'Tick next to the number, muted lines',
  },
  'legend.photos': { pt: 'Fotos', en: 'Photos' },
  'legend.gcps': { pt: 'GCP', en: 'GCP' },
  'legend.bases': { pt: 'Bases e zonas de descolagem', en: 'Bases and take-off zones' },
  'legend.inspect': { pt: 'Pontos de inspecção', en: 'Inspection points' },
  'legend.corridor': { pt: 'Corredor', en: 'Corridor' },
  'legend.face': { pt: 'Face', en: 'Face' },
  'legend.orbit': { pt: 'Órbita', en: 'Orbit' },
  'legend.circular': { pt: 'Circular', en: 'Circular' },
  'legend.terrain': { pt: 'Relevo', en: 'Terrain' },
  // os voos de que um aviso fala (flightNames)
  'flights.named': { pt: 'voos {list}', en: 'flights {list}' },
  'flights.namedOne': { pt: 'voo {list}', en: 'flight {list}' },
  'flights.namedMore': { pt: 'voos {list} e mais {n}', en: 'flights {list} and {n} more' },
  'legend.zones': { pt: 'Zonas de exclusão', en: 'Exclusion zones' },
  'legend.blocks': { pt: 'Blocos', en: 'Blocks' },
  'legend.route': { pt: 'Rota', en: 'Route' },
  'legend.waypoints': { pt: 'Waypoints', en: 'Waypoints' },
  'legend.hint': { pt: 'mostrar no mapa', en: 'show on the map' },
  'legend.expand': { pt: 'Mostrar a legenda', en: 'Show the legend' },
  'legend.collapse': { pt: 'Recolher a legenda', en: 'Collapse the legend' },
  'legend.groupMission': { pt: 'Missão', en: 'Mission' },
  'legend.groupAnalysis': { pt: 'Análise', en: 'Analysis' },
  'legend.groupReference': { pt: 'Camadas de referência', en: 'Reference layers' },
  'legend.referenceDesc': {
    pt: 'Só para ver e prender o cursor',
    en: 'Only to look at and to snap to',
  },
  'legend.areaBlocks': { pt: 'Área e blocos', en: 'Area and blocks' },
  'legend.blocksBase': {
    pt: 'Cada bloco na cor da sua base',
    en: "Each block in its base's colour",
  },
  'legend.linesBase': { pt: 'Na cor da base', en: "In the base's colour" },
  'legend.linesBlock': { pt: 'Uma cor por bloco', en: 'One colour per block' },
  'legend.linesDash': {
    pt: 'voos seguidos com traços diferentes',
    en: 'successive flights with different dashes',
  },
  // a sobreposição entre blocos (MapView, sharedStretches)
  'legend.linesOverlap': {
    pt: 'às riscas onde dois blocos voam a mesma linha',
    en: 'striped where two blocks fly the same line',
  },
  // o plano da área visto dos outros modos
  'legend.areaBack': {
    pt: 'Da missão de área, em segundo plano',
    en: 'From the area mission, in the background',
  },
  'legend.start': { pt: 'início', en: 'start' },
  'legend.end': { pt: 'fim', en: 'end' },
  'legend.photosDesc': { pt: 'Onde a câmara dispara', en: 'Where the camera fires' },
  'legend.basesDesc': {
    pt: '{n} bases · a tracejado, o raio pedido se foi reduzido',
    en: '{n} bases · dashed, the requested radius if it was reduced',
  },
  'legend.basesDescOne': {
    pt: '1 base · a tracejado, o raio pedido se foi reduzido',
    en: '1 base · dashed, the requested radius if it was reduced',
  },
  'legend.viewshedOn': {
    pt: 'Ligada · lembrada neste aparelho',
    en: 'On · remembered on this device',
  },
  'legend.viewshedOff': {
    pt: 'Desligada · lembrada neste aparelho',
    en: 'Off · remembered on this device',
  },
  'legend.viewshedHidden': {
    pt: 'Atrás do relevo, visto da base',
    en: 'Behind the terrain, seen from the base',
  },
  'legend.viewshedRadio': {
    pt: 'À vista, mas com o rádio em risco',
    en: 'In view, but with the radio link at risk',
  },
  'legend.viewshedPct': {
    pt: 'No centro de cada bloco, a parte à vista',
    en: 'At the centre of each block, the share in view',
  },
  'legend.note': {
    pt: 'Só aparecem as camadas com conteúdo.',
    en: 'Only the layers with content are listed.',
  },
  'map3d.imageryOk': { pt: 'Imagens © Esri', en: 'Imagery © Esri' },
  'map3d.imageryLoading': {
    pt: 'A carregar as imagens de satélite…',
    en: 'Loading the satellite imagery…',
  },
  'map3d.imageryFallback': {
    pt: 'Relevo sombreado (sem imagens)',
    en: 'Shaded relief (no imagery)',
  },
  'map3d.noTerrain': {
    pt: 'Sem relevo carregado: descarregue o relevo da área para ver a missão em 3D.',
    en: "No terrain loaded: download the area's terrain to see the mission in 3D.",
  },
  'stats.overlapAsked': {
    pt: 'frontal pedida {pct} %; limite da câmara',
    en: 'forward requested {pct} %; camera limit',
  },
  'stats.intervalLimited': { pt: 'limite da câmara', en: 'camera limit' },
  'stats.intervalManual': { pt: 'manual', en: 'manual' },
  'takeoff.label': { pt: 'Descolagem', en: 'Take-off' },
  'takeoff.base': { pt: 'Na base {label}', en: 'At base {label}' },
  'takeoff.err.base-missing': {
    pt: 'A base escolhida já não existe no projecto: escolha outra descolagem.',
    en: 'The chosen base is no longer in the project: choose another take-off.',
  },
  'takeoff.err.terrain-missing': {
    pt: 'Sem relevo carregado: carregue-o para converter as alturas para a base.',
    en: 'No terrain loaded: load it to convert the heights to the base.',
  },
  'takeoff.err.ref-outside-terrain': {
    pt: 'O relevo carregado não cobre a base e o alvo: carregue relevo que cubra os dois.',
    en: 'The loaded terrain does not cover both the base and the target: load terrain that covers both.',
  },
}

const DICT = {
  ...BASE_DICT,
  ...controlPanelDict,
  ...missionModesDict,
  ...preflightDict,
  ...settingsDict,
  ...basesDict,
  ...cardsDict,
  ...errorsDict,
  ...windowsDict,
  ...operationDict,
  ...templatesDict,
  ...guideDict,
  ...specDict,
  ...drawDict,
  ...importsDict,
  ...airspaceDict,
}

export default DICT
