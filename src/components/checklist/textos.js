// Checklist de campo: os pares PT/EN e os textos de interface da página.

/** Par bilingue PT/EN. */
export const bi = (pt, en) => ({ pt, en })

/** Resolve um par bilingue (ou string simples) na língua pedida. */
export const tr = (v, lang) => {
  if (v == null) return ''
  if (typeof v === 'string') return v
  return v[lang] ?? v.pt ?? ''
}

/** Strings de interface — dicionário interno a esta página. */
export const UI = {
  back: bi('Voltar ao planeador', 'Back to planner'),
  title: bi('Checklist de Campo UAS', 'UAS Field Checklist'),
  // o subtítulo: a missão, a plataforma e os voos do plano
  flightsBases: bi('{n} voos em {b} bases', '{n} flights from {b} bases'),
  flightsBase: bi('{n} voos em 1 base', '{n} flights from 1 base'),
  flightBase: bi('1 voo em 1 base', '1 flight from 1 base'),
  flights: bi('{n} voos', '{n} flights'),
  flightOne: bi('1 voo', '1 flight'),
  exportJson: bi('Exportar JSON', 'Export JSON'),
  printFilled: bi('Imprimir preenchido', 'Print filled in'),
  printBlank: bi('Imprimir em branco', 'Print blank'),
  clear: bi('Limpar', 'Clear'),
  otherMission: bi(
    'Há uma checklist de outra missão, «{m}» ({d}). Esta missão começa com a sua própria, e a outra fica guardada: abre-se com a missão «{m}».',
    'There is a checklist from another mission, “{m}” ({d}). This mission starts its own, and the other one is kept: it opens with the mission “{m}”.',
  ),
  otherUnknown: bi(
    'Há uma checklist de uma versão anterior ({d}) que não diz de que missão é. É desta? Se não for, continua guardada, e pergunta-se outra vez na missão seguinte.',
    'There is a checklist from an earlier version ({d}) that does not say which mission it belongs to. Is it this one? If not, it stays stored, and the next mission asks again.',
  ),
  startNew: bi('Começar uma nova', 'Start a new one'),
  continueUnknown: bi('É desta missão', 'It belongs to this mission'),
  continueOld: bi('Continuar com a de «{m}»', 'Continue with the one from “{m}”'),
  clearConfirm: bi(
    'Limpar toda a checklist, tabelas e notas? Esta acção não pode ser anulada.',
    'Clear the whole checklist, tables and notes? This action cannot be undone.',
  ),
  missionSection: bi('Identificação da missão', 'Mission identification'),
  flightsSection: bi('Registo de voos', 'Flight log'),
  gcpSection: bi('GCPs', 'GCPs'),
  notesSection: bi('Notas de missão', 'Mission notes'),
  // rótulo curto à vista; o nome e a dica dizem a acção inteira
  addFlight: bi('Voo', 'Flight'),
  addFlightFull: bi('Acrescentar uma linha de voo', 'Add a flight row'),
  addGcp: bi('GCP', 'GCP'),
  addGcpFull: bi('Acrescentar uma linha de GCP', 'Add a GCP row'),
  removeLast: bi('Remover a última', 'Remove the last'),
  removeFlightFull: bi('Remover a última linha de voo', 'Remove the last flight row'),
  removeGcpFull: bi('Remover a última linha de GCP', 'Remove the last GCP row'),
  emptyRows: bi('Sem linhas.', 'No rows.'),
  importBlocks: bi('Importar blocos do plano', 'Import plan blocks'),
  importGcps: bi('Importar GCPs do plano', 'Import planned GCPs'),
  flightsHint: bi(
    '«Importar blocos do plano» escreve o voo, a área e o tempo previsto; o resto preenche-se no campo. Se o plano mudar, as linhas por voar acertam-se com ele e as voadas ficam, com «plano anterior».',
    '“Import plan blocks” writes the flight, the area and the planned time; the rest is filled in on site. If the plan changes, the rows not flown follow it and the flown ones stay, marked “earlier plan”.',
  ),
  previousPlan: bi('plano anterior', 'earlier plan'),
  previousPlanTitle: bi(
    'Voo de um plano anterior: não conta para nenhum voo do plano de agora, mesmo com o mesmo rótulo',
    'Flight from an earlier plan: it counts for no flight in the current plan, even with the same label',
  ),
  previousPlanOf: bi(
    'Voo de um plano anterior ({p}): não conta para nenhum voo do plano de agora, mesmo com o mesmo rótulo',
    'Flight from an earlier plan ({p}): it counts for no flight in the current plan, even with the same label',
  ),
  otherMode: bi(
    'Voo de outro separador ({m}): não conta para os voos deste',
    'Flight from another tab ({m}): it does not count for the flights of this one',
  ),
  planHeight: bi('{m} m de altura', '{m} m high'),
  planSpacing: bi('{m} m entre linhas', '{m} m between lines'),
  nowFlight: bi('agora {v}', 'now {v}'),
  nowFlightTitle: bi(
    'No plano de agora, o bloco voado é o voo {v}',
    'In the current plan, the block flown is flight {v}',
  ),
  gcpsHint: bi(
    'Sem GCP planeados no plano: registe aqui os que colocar no campo.',
    'No GCPs planned: record here the ones you lay out in the field.',
  ),
  gcpsHintPlanned: bi(
    '«Importar GCPs do plano» escreve o ID e as coordenadas dos {n} planeados; o resto preenche-se no campo.',
    '“Import planned GCPs” writes the ID and coordinates of the {n} planned; the rest is filled in on site.',
  ),
  flightCol: bi('Voo', 'Flight'),
  cellFlight: bi('{col} do voo {v}', '{col} of flight {v}'),
  cellRow: bi('{col} da linha {i}', '{col}, row {i}'),
  cellGcp: bi('{col} do GCP da linha {i}', '{col} of the GCP in row {i}'),
  autosave: bi('Guardado automaticamente neste navegador', 'Saved automatically in this browser'),
  // a checklist em fases
  checklist: bi('Checklist', 'Checklist'),
  overall: bi('{f} de {t} itens · {p} %', '{f} of {t} items · {p} %'),
  critPending: bi('{n} críticos por fazer', '{n} critical items to do'),
  critPendingOne: bi('1 crítico por fazer', '1 critical item to do'),
  critAllDone: bi('Todos os críticos feitos', 'All critical items done'),
  phases: bi('Fases da checklist', 'Checklist phases'),
  tabCritOk: bi('Críticos feitos', 'Critical items done'),
  tabCrit: bi('{n} críticos', '{n} critical'),
  tabCritOne: bi('1 crítico', '1 critical'),
  itemsOf: bi('{f} de {t} itens', '{f} of {t} items'),
  itemsOfOne: bi('{f} de 1 item', '{f} of 1 item'),
  groupDone: bi('feito', 'done'),
  groupDoneIcon: bi('Grupo feito', 'Group done'),
  perFlight: bi('Por voo', 'Per flight'),
  critical: bi('Crítico', 'Critical'),
  flightPick: bi('Voo a que se referem as caixas por voo', 'Flight the per-flight boxes refer to'),
  flightOption: bi('Voo {v}', 'Flight {v}'),
  flightOf: bi('de {n}', 'of {n}'),
  perFlightNote: bi(
    'Descolagem, Monitorização em voo, Aterragem e Entre voos repetem-se em cada voo: as caixas «Por voo» são as mesmas em todos; confira-as antes de cada um.',
    'Take-off, In-flight monitoring, Landing and Between flights repeat on every flight: the “Per flight” boxes are the same for all of them; check them before each one.',
  ),
  flightZone: bi('zona {r} m', 'zone {r} m'),
  flightTime: bi('{m} min com a deslocação', '{m} min incl. transit'),
  flightPct: bi('{p} % do tempo útil', '{p} % of usable time'),
  flightPlanned: bi('{m} min previstos', '{m} min planned'),
  flightLogged: bi('registo: {a}–{b}', 'log: {a}–{b}'),
  // as fichas por base e a folha A4
  sheetsTitle: bi('Fichas por base', 'Sheets by base'),
  printSheets: bi('Imprimir as {n} fichas', 'Print the {n} sheets'),
  printSheet: bi('Imprimir a ficha', 'Print the sheet'),
  sheetsA4: bi('Cada ficha é uma folha A4.', 'Each sheet is one A4 page.'),
  zonePill: bi('Zona {r} m', 'Zone {r} m'),
  zoneWord: bi('Zona', 'Zone'),
  sheetCard: bi(
    'Ficha de campo da base {l}, {v}: zona {z} m, RTH {r} m, {m} min. Abre a folha para imprimir.',
    'Field sheet of base {l}, {v}: zone {z} m, RTH {r} m, {m} min. Opens the sheet to print.',
  ),
  sheetCardCal: bi(
    'Ficha de campo do ponto de calibração, {v}: RTH {r} m, {m} min. Abre a folha para imprimir.',
    'Field sheet of the calibration point, {v}: RTH {r} m, {m} min. Opens the sheet to print.',
  ),
  cardFlight: bi('voo {v}', 'flight {v}'),
  cardFlights: bi('voos {v}', 'flights {v}'),
  zonesReduced: bi(
    'reduzida pelo desnível em {n} bases: descolar dentro dela (a base {l} só tem {r} m).',
    'reduced by the relief at {n} bases: take off inside it (base {l} has only {r} m).',
  ),
  zonesReducedOne: bi(
    'reduzida pelo desnível na base {l}: descolar dentro dela ({r} m).',
    'reduced by the relief at base {l}: take off inside it ({r} m).',
  ),
  sheetBack: bi('Voltar à checklist', 'Back to the checklist'),
  sheetOf: bi('{n} de {t}', '{n} of {t}'),
  sheetPrev: bi('Base anterior', 'Previous base'),
  sheetNext: bi('Base seguinte', 'Next base'),
  printThis: bi('Imprimir esta ficha', 'Print this sheet'),
  // acções de segurança e assinaturas
  rthValue: bi('{rth} m acima da descolagem', '{rth} m above take-off'),
  signatures: bi('Assinaturas', 'Signatures'),
  signaturesHint: bi('assinam-se na folha impressa', 'signed on the printed sheet'),
}

/** Um texto do dicionário da página com as {variáveis} preenchidas. */
export const fmt = (s, vars) =>
  Object.entries(vars).reduce((acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)), s)

/** «3 críticos por fazer» / «1 crítico por fazer». */
export const critText = (n, L) => (n === 1 ? L(UI.critPendingOne) : fmt(L(UI.critPending), { n }))
