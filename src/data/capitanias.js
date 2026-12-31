/**
 * As capitanias dos portos e o que cada uma pede para voar um drone na sua área: mar,
 * margens, rias e troços de rio (Regulamento Geral das Capitanias, Decreto-Lei 265/72,
 * quadro n.º 1). As regras são as dos editais publicados em amn.pt, lidos em 31 de
 * Dezembro de 2026; as áreas estão em public/capitanias.json (docs/METODOS.md, secção 14.3).
 *
 * Ao actualizar um edital: mudar aqui a regra, o número e READ_ON.
 */

/** Dia em que os editais foram lidos. */
export const READ_ON = '2026-12-31'

/**
 * @typedef {'authorization'|'notice'|'aan'|'ask'} CapitaniaRule
 *   'authorization': autorização prévia do Capitão do Porto; 'notice': comunicação prévia;
 *   'aan': o edital permite, com a autorização da AAN; 'ask': o edital não fala de drones,
 *   ou não há edital publicado
 * @typedef {'beachClosed'|'beachUnits'|'beachPhotos'|'port'|'portWeek'|'wind'|'lighthouses'|
 *   'facilities'|'park'|'commercial'|'people'|'data'} CapitaniaNote
 * @typedef {{id: string, name: string, page: string, rule: CapitaniaRule, hours?: number,
 *   edital?: string, notes?: CapitaniaNote[], email?: string}} Capitania
 */

/** @type {Capitania[]} */
export const CAPITANIAS = [
  {
    id: 'caminha',
    name: 'Caminha',
    page: 'Caminha',
    rule: 'authorization',
    hours: 48,
    edital: '653/2023',
    notes: ['beachClosed'],
    email: 'capitania.caminha@amn.pt',
  },
  {
    id: 'viana',
    name: 'Viana do Castelo',
    page: 'VianaCastelo',
    rule: 'authorization',
    hours: 72,
    edital: '321/2023',
    email: 'capitania.vcastelo@amn.pt',
  },
  {
    id: 'povoa',
    name: 'Póvoa de Varzim',
    page: 'PovoaVarzim',
    rule: 'authorization',
    hours: 48,
    edital: '1028/2023',
    email: 'capitania.pvarzim@amn.pt',
  },
  {
    id: 'vila-do-conde',
    name: 'Vila do Conde',
    page: 'VilaConde',
    rule: 'authorization',
    hours: 48,
    edital: '870/2020',
    email: 'capitania.vconde@amn.pt',
  },
  {
    id: 'leixoes',
    name: 'Leixões',
    page: 'Leixoes',
    rule: 'ask',
    edital: '594/2018',
    email: 'capitania.leixoes@amn.pt',
  },
  {
    id: 'douro',
    name: 'Douro',
    page: 'Douro',
    rule: 'authorization',
    hours: 48,
    edital: '185/2019',
    email: 'capitania.douro@amn.pt',
  },
  {
    id: 'aveiro',
    name: 'Aveiro',
    page: 'Aveiro',
    rule: 'authorization',
    edital: '102/2016',
    notes: ['port'],
    email: 'capitania.aveiro@amn.pt',
  },
  {
    id: 'figueira',
    name: 'Figueira da Foz',
    page: 'FigueiraFoz',
    rule: 'notice',
    hours: 48,
    edital: '490/2025',
    notes: ['wind', 'facilities'],
    email: 'capitania.ffoz@amn.pt',
  },
  {
    id: 'nazare',
    name: 'Nazaré',
    page: 'Nazare',
    rule: 'authorization',
    hours: 48,
    edital: '171/2026',
    email: 'capitania.nazare@amn.pt',
  },
  {
    id: 'peniche',
    name: 'Peniche',
    page: 'Peniche',
    rule: 'authorization',
    hours: 48,
    edital: '712/2024',
    email: 'capitania.peniche@amn.pt',
  },
  {
    id: 'cascais',
    name: 'Cascais',
    page: 'Cascais',
    rule: 'authorization',
    hours: 48,
    edital: '950/2024',
    notes: ['beachPhotos'],
    email: 'capitania.cascais@amn.pt',
  },
  {
    id: 'lisboa',
    name: 'Lisboa',
    page: 'Lisboa',
    rule: 'aan',
    edital: '733/2019',
    email: 'capitania.lisboa@amn.pt',
  },
  {
    id: 'setubal',
    name: 'Setúbal',
    page: 'Setubal',
    rule: 'notice',
    hours: 48,
    edital: '97/2022',
    notes: ['beachClosed', 'lighthouses', 'port', 'park'],
    email: 'capitania.setubal@amn.pt',
  },
  // sem edital sobre drones; a norma é a do porto
  { id: 'sines', name: 'Sines', page: 'Sines', rule: 'ask', notes: ['portWeek'] },
  { id: 'lagos', name: 'Lagos', page: 'Lagos', rule: 'ask', edital: '173/2016' },
  {
    id: 'portimao',
    name: 'Portimão',
    page: 'Portimao',
    rule: 'authorization',
    hours: 48,
    edital: '1733/2023',
    notes: ['beachUnits', 'people'],
    email: 'capitania.portimao@amn.pt',
  },
  {
    id: 'faro',
    name: 'Faro',
    page: 'Faro',
    rule: 'authorization',
    edital: '522/2017',
    notes: ['port', 'data'],
    email: 'capitania.faro@amn.pt',
  },
  {
    id: 'olhao',
    name: 'Olhão',
    page: 'Olhao',
    rule: 'ask',
    edital: '1-A/2016',
    email: 'capitania.olhao@amn.pt',
  },
  { id: 'tavira', name: 'Tavira', page: 'Tavira', rule: 'ask' },
  { id: 'vrsa', name: 'Vila Real de Santo António', page: 'VilaRealStoAntonio', rule: 'ask' },
  {
    id: 'funchal',
    name: 'Funchal',
    page: 'Funchal',
    rule: 'ask',
    email: 'capitania.funchal@amn.pt',
  },
  {
    id: 'porto-santo',
    name: 'Porto Santo',
    page: 'PortoSanto',
    rule: 'ask',
    email: 'capitania.psanto@amn.pt',
  },
  {
    id: 'ponta-delgada',
    name: 'Ponta Delgada',
    page: 'PontaDelgada',
    rule: 'ask',
    edital: '813/2017',
    email: 'capitania.pdelgada@amn.pt',
  },
  {
    id: 'vila-do-porto',
    name: 'Vila do Porto',
    page: 'VilaPorto',
    rule: 'ask',
    edital: '420/2018',
    email: 'capitania.vporto@amn.pt',
  },
  {
    id: 'angra',
    name: 'Angra do Heroísmo',
    page: 'Angra',
    rule: 'ask',
    edital: '419/2018',
    email: 'capitania.angra@amn.pt',
  },
  {
    id: 'praia-da-vitoria',
    name: 'Praia da Vitória',
    page: 'PraiaVitoria',
    rule: 'ask',
    edital: '327/2018',
    email: 'capitania.pvitoria@amn.pt',
  },
  { id: 'horta', name: 'Horta', page: 'Horta', rule: 'ask' },
  {
    id: 'flores',
    name: 'Santa Cruz das Flores',
    page: 'Flores',
    rule: 'authorization',
    edital: '554/2018',
    notes: ['commercial', 'people'],
    email: 'capitania.flores@amn.pt',
  },
]

/** A página da capitania, com os editais. */
export const capitaniaUrl = (/** @type {Capitania} */ c) =>
  `https://www.amn.pt/DGAM/Capitanias/${c.page}`

export const capitaniaById = (/** @type {string} */ id) =>
  CAPITANIAS.find((c) => c.id === id) ?? null
