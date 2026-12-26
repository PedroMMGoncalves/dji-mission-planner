/**
 * Os quadrados que as versões 1.4.0 a 1.6.0 davam, para as escolhas gravadas só
 * com o número da célula (withChoiceLayouts, planFromProject.js). O mosaico é o
 * de agora sem o corte pelo alcance visual; na «Bateria» muda a conta do lado:
 * - o «Lado máx.» do ficheiro valia tal e qual (hoje os 500 m de então, sem
 *   `maxSideAuto`, seguem a aeronave: maxSideFor);
 * - até à 1.5.0 o lado não contava o prolongamento, a fiada nem a margem; na
 *   1.5.0 a margem era a da área inteira, em metros; desde a 1.6.0 é a de cada
 *   bloco.
 * Até à 1.4.2 o grau também media outra coisa em metros (0,4 % na latitude), e os
 * quadrados saem alguns metros ao lado: esses nunca são certos (`sure`).
 * Lógica pura.
 */
import { bufferDistanceMeters, ringToPolygon } from '../utils/geo.js'
import { cellFitsBattery, squareSideWithBaseTransit } from './baseLayout.js'
import { DEFAULT_SPLIT } from './defaults.js'
import { buildSquareMosaic } from './squareMosaic.js'

/** a < b em versões «x.y»; sem versão (até à 1.4.2 não se gravava), a mais antiga. */
const before = (v, major, minor) => {
  const [a = 0, b = 0] = String(v ?? '')
    .split('.')
    .map((x) => Number(x) || 0)
  return a < major || (a === major && b < minor)
}

/** O ficheiro é dessas versões: a seguir, a divisão passou a gravar `maxSideAuto`. */
export const hasOlderSquares = (split) => typeof split?.maxSideAuto !== 'boolean'

/**
 * @param {{appVersion?: string|null, split: any, ring: number[][],
 *   holes?: number[][][]|null, orientationDeg: number, lineAngleDeg: number,
 *   batteryMin: number, speed: number, spacingM: number, passes?: number,
 *   stopEveryM?: number, overshootM?: number, tieLine?: boolean, bufferPct?: number,
 *   zoneRadiusM?: number}} o `split.mode`: 'tiles' ou 'battery'
 * @returns {{rings: number[][][]|null, sure: boolean}} `sure`: false quando a
 *   conta mudou entre duas edições com a mesma versão gravada, ou não se refaz igual
 */
export function olderSquares({
  appVersion = null,
  split,
  ring,
  holes = null,
  orientationDeg,
  lineAngleDeg,
  batteryMin,
  speed,
  spacingM,
  passes = 1,
  stopEveryM = 0,
  overshootM = 0,
  tieLine = false,
  bufferPct = 0,
  zoneRadiusM,
}) {
  let side = split.tileSize ?? DEFAULT_SPLIT.tileSize
  let fits = null
  const first = before(appVersion, 1, 5)
  let sure = !first
  if (split.mode === 'battery') {
    const timing = { speed, spacingM, passes, stopEveryM }
    const beyond = first ? {} : { overshootM, tieLine }
    const areaMargin =
      !first && before(appVersion, 1, 6) && bufferPct > 0
        ? bufferDistanceMeters(ringToPolygon(ring, holes), bufferPct)
        : null
    const blockMargin = !before(appVersion, 1, 6) && bufferPct > 0
    side = squareSideWithBaseTransit(
      {
        ...timing,
        ...beyond,
        batteryMin,
        reservePct: 0,
        maxSideM: split.maxSide ?? DEFAULT_SPLIT.maxSide,
        ...(areaMargin ? { bufferM: areaMargin } : blockMargin ? { bufferPct } : {}),
      },
      { zoneRadiusM },
    ).side
    fits = cellFitsBattery({
      ...timing,
      ...beyond,
      usableS: batteryMin > 0 ? batteryMin * 60 : 0,
      lineAngleDeg,
      zoneRadiusM,
      bufferM: areaMargin ?? (blockMargin ? (bufferPct / 100) * (side / 2) : 0),
    })
    sure &&= !(bufferPct > 0 && before(appVersion, 1, 6))
  }
  const { cells } = buildSquareMosaic(ring, { holes, sideM: side, orientationDeg, fits })
  return { rings: cells?.map((c) => c.ring) ?? null, sure }
}
