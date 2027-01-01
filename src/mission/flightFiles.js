/**
 * Ficheiros dos voos de uma missão de área dividida em blocos: um KMZ por
 * voo, com o rótulo do voo no nome (A-1, B-3), e a escolha do que sai —
 * todos os voos, os de uma base, ou um só. Lógica pura: o hook de área e a
 * checklist de campo usam os mesmos nomes.
 *
 *  - KMZ de um voo: `<missao>_<tipo>[-variantes]_<voo>.kmz`, ex.:
 *    `corta-norte_area-tf_A-1.kmz`. O nome é também o título da missão
 *    dentro do KMZ (o `<name>` do template.kml), que é o que o Pilot 2 lista.
 *  - ZIP de todos os voos: `<missao>_<tipo>[-variantes]_voos.zip`; de uma
 *    base: `..._base-B.zip`. Os KMZ entram pela ordem de voo.
 *  - Com 10 voos ou mais o número leva zeros à esquerda no nome do ficheiro
 *    (A-01 ... B-10), para a lista do Pilot 2, ordenada pelo nome, sair pela
 *    ordem de voo; o rótulo no mapa continua A-1.
 *  - O voo que só leva a figura de calibração do magnetómetro acaba em `-cal`
 *    (`..._A-1-cal.kmz`; se descola do ponto de calibração, `..._CAL-1-cal.kmz`;
 *    sem bases, `..._1-cal.kmz`): não tem linhas do levantamento (#231, #268).
 *  - Uma missão sem divisão continua a sair num só KMZ com o nome de sempre
 *    (buildExportName), sem sufixo de voo; com várias bases marcadas leva-o
 *    (`..._A-1.kmz`), para se saber de qual se descola (onlyFlightName).
 */
import { buildExportName } from '../utils/exporters.js'

/**
 * Nome base das exportações da área (sem extensão): o nome da missão, o
 * tipo e as variantes que mudam o voo (E3.1).
 * @param {{missionName: string, crosshatch?: boolean, includeNadir?: boolean,
 *   tieLine?: boolean, smartOblique?: any, terrainOk?: boolean}} opts
 */
export function areaExportName({
  missionName,
  crosshatch = false,
  includeNadir = false,
  tieLine = false,
  smartOblique = null,
  terrainOk = false,
}) {
  return buildExportName(missionName, 'area', {
    variant: [
      crosshatch && 'crosshatch',
      crosshatch && includeNadir && 'nadir',
      tieLine && 'tie',
      smartOblique && 'oblique',
      terrainOk && 'tf',
    ],
  })
}

/** Algarismos do maior número de voo (1 até 9 voos, 2 até 99, ...). */
export function flightDigits(count) {
  const n = Number.isFinite(count) && count > 0 ? Math.floor(count) : 1
  return String(n).length
}

/**
 * Parte do nome do ficheiro que identifica o voo: o rótulo ("A-1", ou "1"
 * sem bases), com o número a `digits` algarismos e só com letras,
 * algarismos, '-' e '_' (o Pilot 2 lista as missões pelo nome do ficheiro).
 * Um voo sem base ("?-3", que o preflight bloqueia) fica "x-3".
 * @param {string|number} label
 * @param {number} [digits]
 */
export function flightToken(label, digits = 1) {
  const raw = String(label ?? '').trim()
  const m = /^(.*?)(\d+)$/.exec(raw)
  const padded = m ? `${m[1]}${m[2].padStart(Math.max(1, digits), '0')}` : raw
  const safe = padded
    .replace(/\?/g, 'x')
    .replace(/[^\w-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return safe || 'voo'
}

/**
 * @typedef {object} FlightFile
 * @property {number} blockId
 * @property {number} flight        número do voo (1..n), a ordem de voo
 * @property {string} flightLabel   rótulo do mapa ("A-1")
 * @property {string|null} baseId
 * @property {string|null} baseLabel
 * @property {boolean} [calibrationOnly] só leva a figura de calibração
 * @property {boolean} [fromPoint] e descola do ponto de calibração, não de uma base
 * @property {string} name          nome sem extensão (também o título no KMZ)
 * @property {string} file          `${name}.kmz`
 */

/**
 * Os voos pela ordem de voo, com o nome do ficheiro de cada um. `layout` é
 * o de layoutBlocks (src/mission/baseLayout.js); sem ele, ou para um bloco
 * que não conhece, a ordem e o número são os do id do bloco. Os nomes são
 * únicos: uma colisão (não acontece com rótulos de layoutBlocks) leva o id
 * do bloco a seguir.
 * @param {{baseName: string, blockIds: number[], layout?: any}} args
 * @returns {FlightFile[]}
 */
export function flightFiles({ baseName, blockIds, layout = null }) {
  if (!Array.isArray(blockIds) || blockIds.length === 0) return []
  const rows = blockIds.map((id) => {
    const info = layout?.byBlock?.[id] ?? null
    const flight = Number.isFinite(info?.flight) && info.flight > 0 ? info.flight : null
    return {
      blockId: id,
      flight,
      flightLabel: info?.flightLabel || String(id),
      baseId: info?.baseId ?? null,
      baseLabel: info?.baseLabel ?? null,
      ...(info?.calibrationOnly ? { calibrationOnly: true } : {}),
      ...(info?.fromPoint ? { fromPoint: true } : {}),
    }
  })
  rows.sort((a, b) => (a.flight ?? a.blockId) - (b.flight ?? b.blockId) || a.blockId - b.blockId)
  const maxN = rows.reduce((m, r) => Math.max(m, r.flight ?? r.blockId), 0)
  const digits = Math.max(flightDigits(rows.length), flightDigits(maxN))
  const used = new Set()
  return rows.map((r, i) => {
    let name = `${baseName}_${flightToken(r.flightLabel, digits)}${r.calibrationOnly ? '-cal' : ''}`
    if (used.has(name)) name = `${name}-b${r.blockId}`
    used.add(name)
    return { ...r, flight: r.flight ?? i + 1, name, file: `${name}.kmz` }
  })
}

/**
 * O nome de um ficheiro que leva a missão num só voo: o da missão, e com várias bases
 * marcadas também o voo (`_A-1`), que diz de qual se descola. `label` null: uma só base
 * (labelAmong, takeoffBases.js), e o nome é o de sempre.
 * @param {string} baseName
 * @param {string|null} [label]
 */
export const onlyFlightName = (baseName, label = null) =>
  label ? `${baseName}_${flightToken(label)}` : baseName

/**
 * O nome de um ficheiro, ou de vários, que saem todos de uma base, com várias marcadas:
 * `_base-A`; com uma só (`label` null), o de sempre.
 * @param {string} baseName
 * @param {string|null} [label] o rótulo da base
 */
export const nameFromBase = (baseName, label = null) =>
  label ? flightsArchiveName(baseName, { kind: 'base' }, label) : baseName

/**
 * Os ficheiros que a exportação da missão escreve: um por voo (flightFiles);
 * quando a divisão dá um só voo, sai num KMZ com o nome da missão, sem o do
 * voo (buildAreaExport), e é esse o nome da ficha de campo (#202). Com várias bases
 * marcadas leva-o (`onlyLabel`, onlyFlightName).
 * @param {Parameters<typeof flightFiles>[0] & {onlyLabel?: string|null}} args
 * @returns {FlightFile[]}
 */
export function exportedFlightFiles(args) {
  const files = flightFiles(args)
  if (files.length !== 1) return files
  const name = onlyFlightName(args.baseName, args.onlyLabel)
  return [{ ...files[0], name, file: `${name}.kmz` }]
}

/**
 * Escolha do que se exporta: `{kind: 'all'}` (todos os voos soltos num ZIP),
 * `{kind: 'byBase'}` (todos, numa pasta por base: cada piloto leva as pastas
 * das suas bases), `{kind: 'both'}` (os dois ZIP, o botão do cabeçalho com
 * bases), `{kind: 'base', baseId}` ou `{kind: 'flight', blockId}`.
 * @typedef {{kind: string, baseId?: string|null, blockId?: number}} FlightSelection
 */

/**
 * Os itens (FlightFile, ou blocos com `id`/`blockId` e `baseId`) que a
 * escolha leva, pela ordem em que vêm.
 * @param {any[]} items
 * @param {FlightSelection|null|undefined} sel
 * @returns {any[]}
 */
export function selectFlights(items, sel) {
  const list = Array.isArray(items) ? items : []
  if (!sel || sel.kind === 'all' || sel.kind === 'byBase' || sel.kind === 'both') return [...list]
  if (sel.kind === 'base') return list.filter((x) => x.baseId != null && x.baseId === sel.baseId)
  if (sel.kind === 'flight')
    return list.filter((x) => (x.blockId ?? x.id) === sel.blockId).slice(0, 1)
  return []
}

/**
 * Nome do ZIP (sem extensão) de uma escolha: `<base>_voos` para todos,
 * `<base>_voos-por-base` para todos numa pasta por base, e `<base>_base-B`
 * para os de uma base (rótulo `baseLabel`).
 * @param {string} baseName
 * @param {FlightSelection|null|undefined} sel
 * @param {string|null} [baseLabel]
 */
export function flightsArchiveName(baseName, sel, baseLabel = null) {
  if (sel?.kind === 'byBase') return `${baseName}_voos-por-base`
  if (sel?.kind === 'base') {
    const label = String(baseLabel ?? '').replace(/[^\w-]+/g, '') || 'x'
    return `${baseName}_base-${label}`
  }
  return `${baseName}_voos`
}

/** Pasta de uma base dentro do ZIP dos voos por base: `base-A`; sem base, `sem-base`. */
export function baseFolder(label) {
  const clean = String(label ?? '').replace(/[^\w-]+/g, '')
  // um bloco sem base não cai na raiz do ZIP (K-M10): fica em sem-base/
  return clean ? `base-${clean}` : 'sem-base'
}

/**
 * Pasta de um voo no ZIP por base: a da sua base; a do voo de calibração que
 * descola do ponto dele, e não é de nenhuma, é `calibracao`.
 * @param {{baseLabel?: string|null, fromPoint?: boolean}} flight
 */
export const flightFolder = (flight) =>
  flight.fromPoint ? 'calibracao' : baseFolder(flight.baseLabel)

/**
 * Opções de exportação para o painel das bases: as bases com voos (pela
 * ordem dos rótulos, com os nomes dos seus ficheiros) e os voos todos.
 * @param {FlightFile[]} files
 * @param {Array<{id: string, label: string}>} baseRows summarizeBases
 */
export function exportChoices(files, baseRows) {
  const bases = (baseRows ?? [])
    .map((b) => ({
      id: b.id,
      label: b.label,
      files: (files ?? []).filter((f) => f.baseId === b.id),
    }))
    .filter((b) => b.files.length > 0)
  return { flights: files ?? [], bases }
}
