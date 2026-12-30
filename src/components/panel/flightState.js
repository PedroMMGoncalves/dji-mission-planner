// O que o cartão 3 diz com câmara ou LiDAR, em texto: o cabeçalho, a frase do resultado e o
// estado do que está na gaveta, com o que se mudou marcado. Lógica pura.
import { rangeText } from '../../i18n/format.js'
import { DEFAULT_PARAMS, DEFAULT_TERRAIN_FOLLOW } from '../../mission/defaults.js'

/** @typedef {import('./magSummary.js').T} T */
/** @typedef {{text: string, changed: boolean}} StateItem `changed`: diferente do predefinido */

/** Uma distância com uma casa decimal, sem o «.0». */
const metres = (/** @type {number} */ m) => String(Number(m.toFixed(1)))
/** Um ângulo com o sinal menos tipográfico («−90»). */
const signed = (/** @type {number} */ v) => String(v).replace('-', '−')

/**
 * O prolongamento que o sensor impõe (m): a L3 prolonga as linhas como o Pilot 2, com a
 * calibração do IMU.
 * @param {any} sensor
 */
export const sensorOvershootM = (sensor) =>
  sensor?.pointCloud?.imuCalibration === true ? sensor.pointCloud.lineExtensionM : 0

/**
 * As sobreposições no cabeçalho do cartão: só as que valem. O LiDAR não tem frontal, e com o
 * espaçamento ou o intervalo escritos à mão a percentagem do campo não conta.
 * @param {T} t
 * @param {any} params
 * @param {boolean} lidar
 */
export function coverageSummary(t, params, lidar) {
  if (params.spacingMode === 'manual') return t('cards.sum.spacing', { m: params.manualSpacing })
  return lidar || params.intervalMode === 'manual'
    ? t('cards.sum.side', { pct: params.sideOverlap })
    : `${params.frontOverlap}/${params.sideOverlap} %`
}

/**
 * @typedef {{mean: number, minimum: number|null, minimumWhy?: string|null, range?: number[],
 *   fewer?: {n: number, of: number}|null}} Density
 */

/**
 * A densidade média e, quando se sabe, a mínima: sobre o relevo, do pior ao melhor sítio, e
 * porque desce onde passam menos faixas. Diz também quando é o relevo que não a deixa saber.
 * @param {T} t
 * @param {Density} d
 */
function densityText(t, { mean, minimum, minimumWhy, range, fewer }) {
  const of = { mean: Math.round(mean) }
  if (minimum == null) {
    const text = t('cp.flight.resDensityMean', of)
    return minimumWhy === 'terrain' ? `${text} ${t('cp.flight.resDensityTerrain')}` : text
  }
  const [lo, hi] = range ?? [minimum, minimum]
  const text = t('cp.flight.resDensity', { ...of, min: rangeText(lo, hi, Math.round) })
  if (!fewer) return text
  return `${text} ${t('cp.flight.resDensityFewer', { n: fewer.n, of: fewer.of })}`
}

/**
 * O passo entre fotografias, e a sobreposição que dá. Com uma foto por waypoint é o que o
 * plano tem (`steps`), mais curto do que o pedido; sem plano, só se sabe que não passa dele.
 * Quando manda a câmara, é o dela.
 * @param {import('../../mission/photoPace.js').PhotoPace} pace
 * @param {{params: any, steps?: {minM: number, maxM: number}|null}} o
 */
export function photoStep(pace, { params, steps = null }) {
  const perPoint = params.triggerMode === 'waypoint' && !pace.limited
  const maxM = (perPoint && steps?.maxM) || pace.stepM
  // menos de 1 % entre linhas é das contas: um só valor
  const minM = perPoint && steps && steps.minM < 0.99 * maxM ? steps.minM : maxM
  const pct = (/** @type {number} */ m) =>
    pace.overlapPct == null ? null : 100 - ((100 - pace.overlapPct) * m) / pace.stepM
  return { minM, maxM, minPct: pct(maxM), maxPct: pct(minM), atMost: perPoint && !steps }
}

/** Abaixo desta sobreposição frontal (%), pedida ou de um intervalo escrito à mão, avisa-se. */
const LOW_FRONT_PCT = 60

/** A sobreposição frontal, como o cartão a escreve, fica abaixo do recomendado? */
export function lowFrontOverlap(pace, o) {
  const pct = pace ? photoStep(pace, o).minPct : null
  return pct != null && Math.round(pct) < LOW_FRONT_PCT
}

/**
 * O que sai dos campos: a distância entre linhas e, com câmara, entre fotografias (a que ela
 * consegue: `pace.stepM`), ou a densidade do LiDAR. Com um valor escrito à mão, a sobreposição
 * que ele dá.
 * @param {T} t
 * @param {{params: any, spacingM: number|null|undefined, acrossM?: number|null,
 *   pace?: import('../../mission/photoPace.js').PhotoPace|null,
 *   steps?: {minM: number, maxM: number}|null, density?: Density|null, varies?: boolean, l3PhotoPct?: number|null}} o
 *   `steps`: os passos entre fotografias do plano (flownPhotoSteps);
 *   `acrossM`: a largura da faixa; `varies`: sem seguir o terreno, os valores são os da
 *   altura pedida
 * @returns {string|null}
 */
export function flightResult(
  t,
  {
    params,
    spacingM,
    acrossM = null,
    pace = null,
    steps = null,
    density = null,
    varies = false,
    l3PhotoPct = null,
  },
) {
  if (!(spacingM > 0)) return null
  const m = metres(spacingM)
  const side = acrossM > 0 ? Math.round(100 * (1 - spacingM / acrossM)) : null
  const lines =
    params.spacingMode !== 'manual' || side == null
      ? t('cards.sum.spacing', { m })
      : side > 0
        ? t('cp.flight.resLinesPct', { m, pct: side })
        : t('cp.flight.resLinesNone', { m })
  const step = pace && photoStep(pace, { params, steps })
  const every =
    step &&
    t(step.atMost ? 'cp.flight.resPhotosMax' : 'cp.flight.resPhotos', {
      m: rangeText(step.minM, step.maxM, metres),
    })
  const photos =
    step && params.intervalMode === 'manual' && step.minPct != null
      ? t('cp.flight.resPhotosPct', {
          every,
          pct: rangeText(step.minPct, step.maxPct, Math.round),
        })
      : every
  const text = photos ? t('cp.flight.resBoth', { lines, photos }) : `${lines}.`
  return [
    varies ? t('cp.flight.resAsked', { text }) : text,
    density && densityText(t, density),
    l3PhotoPct != null && t('cp.flight.resL3Photos', { pct: Math.round(l3PhotoPct) }),
  ]
    .filter(Boolean)
    .join(' ')
}

/**
 * O estado de cada grupo da gaveta, pela ordem dela.
 * @param {T} t
 * @param {any} params
 * @param {{uses: import('../../data/sensorTypes.js').SensorControls, spacingM?: number|null,
 *   terrainFollow?: {enabled: boolean, tolerance: number}|null, overshootMinM?: number,
 *   stopsShown?: boolean}} o `overshootMinM`: o prolongamento que o sensor impõe;
 *   `stopsShown`: a paragem nos waypoints escolhe-se
 * @returns {{passes: StateItem[], lines: StateItem[], terrain: StateItem[], capture: StateItem[]}}
 */
export function drawerGroups(
  t,
  params,
  { uses, spacingM = null, terrainFollow = null, overshootMinM = 0, stopsShown = false },
) {
  const p = params
  /** @type {(text: string, changed: boolean) => StateItem} */
  const item = (text, changed) => ({ text, changed })
  /** @type {(on: any, text: () => string) => StateItem[]} */
  const when = (on, text) => (on ? [item(text(), true)] : [])
  const manual = p.spacingMode === 'manual'
  const fixed = p.headingMode === 'fixed'
  return {
    passes: [
      item(t(p.crosshatch ? 'cards.sum.cross' : 'cards.sum.onePass'), Boolean(p.crosshatch)),
      ...when(p.crosshatch && p.includeNadir, () => t('cards.sum.nadir')),
      ...when(p.tieLine, () => t('cards.sum.tie')),
      ...(uses.gimbal
        ? [
            item(
              t('cards.sum.camera', { deg: signed(p.gimbalPitch) }),
              p.gimbalPitch !== DEFAULT_PARAMS.gimbalPitch,
            ),
          ]
        : []),
    ],
    lines: [
      ...(manual || spacingM > 0
        ? [item(t('cards.sum.spacing', { m: manual ? p.manualSpacing : metres(spacingM) }), manual)]
        : []),
      item(
        p.bufferPct > 0 ? t('cards.sum.buffer', { pct: p.bufferPct }) : t('cards.sum.noBuffer'),
        p.bufferPct > 0,
      ),
      ...when(p.overshoot > overshootMinM, () => t('cards.sum.overshoot', { m: p.overshoot })),
    ],
    terrain: terrainFollow?.enabled
      ? [
          item(
            t('cp.mag.sumTolerance', { m: terrainFollow.tolerance }),
            terrainFollow.tolerance !== DEFAULT_TERRAIN_FOLLOW.tolerance,
          ),
        ]
      : [],
    capture: [
      ...(uses.trigger
        ? [
            item(
              t(`cards.sum.trigger.${p.triggerMode}`),
              p.triggerMode !== DEFAULT_PARAMS.triggerMode,
            ),
            ...when(p.intervalMode === 'manual', () => t('cards.sum.intervalManual')),
          ]
        : []),
      ...when(stopsShown && p.waypointStops === 'all', () => t('cards.sum.stopsAll')),
      ...(uses.heading
        ? [
            item(
              fixed
                ? t('cards.sum.headingFixed', { deg: p.headingDeg })
                : t('cards.sum.headingRoute'),
              fixed,
            ),
          ]
        : []),
    ],
  }
}

/**
 * O estado no botão da gaveta: as passagens e a câmara (com LiDAR, a margem); do resto,
 * só o que se mudou.
 * @param {ReturnType<typeof drawerGroups>} groups
 * @param {boolean} lidar
 * @returns {StateItem[]}
 */
export function drawerState({ passes, lines, terrain, capture }, lidar) {
  // o último das linhas sem alterações é a margem
  const changed = (/** @type {StateItem[]} */ list) => list.filter((i) => i.changed)
  const buffer = lidar && changed(lines).length === 0 ? lines.slice(-1) : changed(lines)
  return [...passes, ...buffer, ...changed(terrain), ...changed(capture)]
}
