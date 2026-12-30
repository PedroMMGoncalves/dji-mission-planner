/**
 * Trânsitos base ↔ rota (M2-T3 da revisão da matemática): as pernas a
 * verificar e a pior folga ao solo entre elas.
 *
 * Com `flyToWaylineMode` «safely» a aeronave sobe à altura do 1.º waypoint
 * (ou à de segurança da descolagem, se maior) e voa a direito até ele; no
 * fim regressa à altura de RTH. Com bases por bloco cada voo descola da sua
 * base, às alturas relativas à cota da zona dela — a rota do 3D está na cota
 * comum, pelo que cada perna é reexprimida na cota da sua zona, como no seu
 * KMZ. Funções puras sobre o que o App já calcula (M3-T3 da revisão do
 * código), para os testes as importarem sem montar o App.
 */
import { returnClearance, transitClearance } from './clearance.js'
import { DEFAULT_TAKEOFF_SECURITY_HEIGHT_M, defaultRthHeightM } from '../utils/exporters.js'
import { RETURN_RAYS, RETURN_RAYS_PER_FLIGHT } from './limits/terrain.js'

/**
 * @typedef {object} TransitLeg
 * @property {number[]} basePoint [lon, lat] da base de onde o voo descola
 * @property {number} refElev cota de referência das alturas da perna
 * @property {string|null} flight rótulo do voo ("A-1"), ou null na rota única
 * @property {number[][]} waypoints [lon, lat, altura relativa a refElev]
 * @property {number} [altitudeM] altura nominal do ficheiro, que entra no tecto do RTH
 * @property {boolean} [baseOutside] a base fica fora do relevo carregado
 */

/**
 * As pernas: uma por bloco com base (bases por bloco, cada uma na cota da sua
 * zona) ou uma só, da base de referência à rota inteira. O voo só com a figura de
 * calibração tem a sua, do ponto de calibração, também numa missão sem bases.
 * @param {object} a
 * @param {{waypoints: number[][], breaks?: number[]|null, refElev: number}|null} a.view3d
 *   rota de verificação na cota comum (blocksViewRoute) ou única
 * @param {boolean} a.perBlock há voos com a sua cota de referência (blockRefs)
 * @param {any[]|null} [a.blocks] blocos pela ordem da rota (ou blocks3 do seguimento de terreno)
 * @param {{byBlock?: Record<string, {baseId: string|null, flightLabel: string,
 *   takeoff?: number[]}>}|null} [a.baseLayout]
 * @param {Array<{id: string, point: number[]}>} [a.bases]
 * @param {{refs: (number|null)[]}|null} [a.blockRefs] cotas de referência por bloco (blockReferences)
 * @param {number[]|null} [a.basePoint] base da rota única
 * @param {number} [a.altitudeM] a altura pedida, que os ficheiros levam
 * @returns {TransitLeg[]}
 */
export function transitLegs({
  view3d,
  perBlock,
  blocks,
  baseLayout,
  bases,
  blockRefs,
  basePoint,
  altitudeM = 0,
}) {
  if (!view3d?.waypoints?.length || !Number.isFinite(view3d.refElev)) return []
  /** @type {TransitLeg[]} */
  const legs = []
  if (perBlock && blocks?.length) {
    const starts = [0, ...(view3d.breaks ?? [])]
    let k = 0
    blocks.forEach((b, i) => {
      if (!(b.waypoints?.length > 0)) return
      const start = starts[k]
      const end = starts[k + 1] ?? view3d.waypoints.length
      k += 1
      const info = baseLayout?.byBlock?.[b.id]
      const from = info?.takeoff ?? (bases ?? []).find((x) => x.id === info?.baseId)?.point
      const refElev = blockRefs?.refs?.[i]
      if (!from || !Number.isFinite(refElev)) return
      // alturas na cota da zona deste voo, como no seu KMZ
      const dh = view3d.refElev - refElev
      legs.push({
        basePoint: from,
        refElev,
        flight: info.flightLabel,
        altitudeM,
        waypoints: view3d.waypoints.slice(start, end).map((w) => [w[0], w[1], (w[2] ?? 0) + dh]),
      })
    })
    return legs
  }
  if (basePoint)
    legs.push({
      basePoint,
      refElev: view3d.refElev,
      flight: null,
      altitudeM,
      waypoints: view3d.waypoints,
    })
  return legs
}

/**
 * O ponto mais alto de uma perna (m, nunca abaixo de 0), como no ficheiro: a
 * conta da cota comum para a da zona deixa um resto (80,00000000000001) que o
 * arredondamento para cima do RTH transformava em mais 1 m (#202).
 */
function ceilingM(waypoints) {
  let top = 0
  for (const w of waypoints ?? []) {
    const h = Math.round(w[2] * 1e6) / 1e6
    if (h > top) top = h
  }
  return top
}

/** O tecto de que o ficheiro tira a altura de regresso: nunca abaixo da altura nominal. */
const fileCeilingM = (leg) =>
  Math.max(Number.isFinite(leg.altitudeM) ? leg.altitudeM : 0, ceilingM(leg.waypoints))

/**
 * Altura de regresso (RTH) de cada voo: a que o KMZ escreve
 * (`defaultRthHeightM` do tecto da rota desse voo, nas alturas da sua zona,
 * nunca abaixo da altitude pedida — como `missionConfigXml`), para o cartão,
 * a ficha, a checklist e o relatório mostrarem o que vai no ficheiro, e a
 * subida de descolagem (M3-U3 da revisão do código).
 * @param {Array<{flight: string|null, waypoints: number[][]}>} legs
 * @param {{altitudeM?: number, rthHeightM?: number|null}} [opts] altitude nominal
 *   (área), que entra no tecto, e a altura de regresso escrita pelo piloto
 * @returns {{flight: string|null, ceilingM: number, rthM: number}[]}
 */
export function rthByFlight(legs, { altitudeM = 0, rthHeightM = null } = {}) {
  const alt = Number.isFinite(altitudeM) ? altitudeM : 0
  const fixed = Number.isFinite(rthHeightM) ? rthHeightM : null
  return (legs ?? []).map((leg) => {
    const tecto = Math.max(alt, fileCeilingM(leg))
    // a altura escrita pelo piloto vale para todos os voos (é a do ficheiro)
    return { flight: leg.flight ?? null, ceilingM: tecto, rthM: fixed ?? defaultRthHeightM(tecto) }
  })
}

/** «100» ou «100–120»: o RTH de todos os voos, para os ecrãs. */
export function rthRangeLabel(info) {
  if (!info || !Number.isFinite(info.minM) || !Number.isFinite(info.maxM)) return '—'
  const a = Math.round(info.minM)
  const b = Math.round(info.maxM)
  return a === b ? String(a) : `${a}–${b}`
}

/**
 * A pior folga das pernas: o resultado de transitClearance da perna com a
 * menor folga, com o rótulo do voo. Cada perna regressa à altura de RTH do
 * seu tecto (o waypoint mais alto).
 * @param {TransitLeg[]} legs
 * @param {{elevationAt: (lon: number, lat: number) => number|null,
 *   takeOffSecurityHeightM?: number, rthHeightOf?: (ceilingM: number) => number,
 *   stepM?: number}} opts `stepM`: o passo da folga da rota (#190)
 * @returns {any} transitClearance do pior voo, com `flight`; `noData` é a soma de
 *   todos os voos e `noDataFlight` o primeiro que atravessa um buraco; `rthM`, a altura de
 *   regresso desse voo; `noDataOutside`, só há buracos nos voos com a base fora do relevo
 */
export function worstTransit(
  legs,
  {
    elevationAt,
    takeOffSecurityHeightM = DEFAULT_TAKEOFF_SECURITY_HEIGHT_M,
    rthHeightOf = defaultRthHeightM,
    stepM,
  },
) {
  let worst = null
  let noData = 0
  // o primeiro voo que os atravessa; primeiro os que têm a base no relevo, que bloqueiam
  /** @type {TransitLeg|null} */
  let hole = null
  for (const leg of legs) {
    const rthM = rthHeightOf(fileCeilingM(leg))
    const r = transitClearance(leg.basePoint, leg.waypoints, {
      elevationAt,
      refElev: leg.refElev,
      takeOffSecurityHeightM,
      rthHeightM: rthM,
      stepM,
    })
    if (!r) continue
    // os buracos do relevo somam-se em todos os voos: o pior voo em folga
    // pode não ser o que os atravessa (#139)
    if (r.noData > 0) {
      noData += r.noData
      if (!hole || (hole.baseOutside && !leg.baseOutside)) hole = leg
    }
    if (Number.isFinite(r.minM) && (!worst || r.minM < worst.minM))
      worst = { ...r, flight: leg.flight, rthM }
  }
  if (!worst && noData === 0) return null
  const noDataFlight = hole?.flight ?? null
  return {
    ...(worst ?? { minM: null, at: null, samples: 0, flight: noDataFlight }),
    noData,
    noDataFlight,
    // (só nos modos em que cada ficheiro diz se a sua base tem relevo)
    ...(hole?.baseOutside != null ? { noDataOutside: hole.baseOutside } : {}),
  }
}

/**
 * O pior regresso à base a meio de um voo (returnClearance), entre todos.
 * @param {TransitLeg[]} legs
 * @param {{elevationAt: (lon: number, lat: number) => number|null,
 *   rthHeightOf?: (ceilingM: number) => number, stepM?: number}} opts
 * @returns {any} returnClearance do pior voo, com `flight`; `noData` é a soma de
 *   todos e `noDataFlight` o primeiro que passa sobre um buraco do relevo
 */
export function worstReturn(legs, { elevationAt, rthHeightOf = defaultRthHeightM, stepM }) {
  const maxRays = Math.min(
    RETURN_RAYS_PER_FLIGHT[1],
    Math.max(RETURN_RAYS_PER_FLIGHT[0], Math.floor(RETURN_RAYS / Math.max(1, legs.length))),
  )
  let worst = null
  let noData = 0
  let noDataFlight = /** @type {string|null} */ (null)
  for (const leg of legs) {
    const r = returnClearance(leg.basePoint, leg.waypoints, {
      elevationAt,
      refElev: leg.refElev,
      rthHeightM: rthHeightOf(fileCeilingM(leg)),
      maxRays,
      stepM,
    })
    if (!r) continue
    if (r.noData > 0) {
      noData += r.noData
      noDataFlight ??= leg.flight
    }
    if (r.at && (!worst || r.minM < worst.minM)) worst = { ...r, flight: leg.flight }
  }
  if (!worst && noData === 0) return null
  return {
    ...(worst ?? { minM: null, needM: null, rthM: 0, at: null, flight: noDataFlight }),
    noData,
    noDataFlight,
  }
}

/**
 * Como se medem as pernas e o regresso (worstTransit, worstReturn): as alturas que o KMZ
 * escreve, as do piloto (acções de segurança) ou as omissões.
 * @param {((lon: number, lat: number) => number|null)|null|undefined} elevationAt
 * @param {{takeOffSecurityHeightM?: number|null, rthHeightM?: number|null, stepM: number}} o
 *   `stepM`: o passo da rota: a 20 m, um obstáculo estreito passava entre duas amostras (#190)
 * @returns {Parameters<typeof worstTransit>[1]|null} null sem relevo
 */
export function transitOptionsOf(elevationAt, { takeOffSecurityHeightM, rthHeightM, stepM }) {
  if (!elevationAt) return null
  return {
    elevationAt,
    takeOffSecurityHeightM: takeOffSecurityHeightM ?? DEFAULT_TAKEOFF_SECURITY_HEIGHT_M,
    rthHeightOf: (top) =>
      Number.isFinite(rthHeightM) ? /** @type {number} */ (rthHeightM) : defaultRthHeightM(top),
    stepM,
  }
}
