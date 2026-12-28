/**
 * As etiquetas de um GeoTIFF que mudam as cotas ou o sítio delas: a escala, a soma e a
 * unidade da banda (metadados do GDAL e GeoKeys) e a posição da grelha.
 *
 * O geotiff.js não aplica nenhuma. Um MDT em centímetros inteiros (SCALE 0,01) entrava com
 * cotas cem vezes maiores, sem aviso, e um «pixel is point» caía meia célula ao lado.
 */
import { AppError } from './appError.js'

const FT = 0.3048
const FT_US = 1200 / 3937

/** Unidades verticais (VerticalUnitsGeoKey, EPSG) → metros. */
const UNIT_CODES = {
  9001: { factor: 1, label: 'm' },
  9002: { factor: FT, label: 'ft' },
  9003: { factor: FT_US, label: 'ft US' },
  1025: { factor: 0.001, label: 'mm' },
  1033: { factor: 0.01, label: 'cm' },
  9036: { factor: 1000, label: 'km' },
}

/** Sistemas verticais que são em pés, para quando a unidade não vem à parte. */
const FEET_CS = { 8228: 9002, 6360: 9003, 5702: 9003 }

/**
 * A unidade em texto (UNITTYPE do GDAL), sem maiúsculas nem pontos.
 * @type {Array<[RegExp, {factor: number, label: string}]>}
 */
const UNIT_NAMES = [
  [/^(m|met(er|re)s?|metros?)$/, UNIT_CODES[9001]],
  [/^(ft|feet|foot|international foot|p[eé]s?)$/, UNIT_CODES[9002]],
  [/^(ftus|ft us|us ft|us-ft|us survey (foot|feet)|foot_us|us survey ft)$/, UNIT_CODES[9003]],
  [/^(mm|millimet(er|re)s?)$/, UNIT_CODES[1025]],
  [/^(cm|centimet(er|re)s?)$/, UNIT_CODES[1033]],
  [/^(dm|decimet(er|re)s?)$/, { factor: 0.1, label: 'dm' }],
  [/^(km|kilomet(er|re)s?)$/, UNIT_CODES[9036]],
]

const usable = (c) => Number.isFinite(c) && c > 0 && c !== 32767

/** Os metadados do GDAL da primeira banda; {} sem eles, ou se não se lêem. */
function bandMetadata(image) {
  try {
    return image.getGDALMetadata(0) ?? {}
  } catch {
    return {}
  }
}

/**
 * A unidade das cotas. Uma que não se conhece, ou duas que não concordam, recusam-se: lidas
 * como metros, davam um voo a uma altura errada.
 * @returns {{factor: number, label: string}}
 */
function unitOf(geoKeys, text) {
  const code = Number(geoKeys?.VerticalUnitsGeoKey)
  const name = String(text ?? '')
    .trim()
    .toLowerCase()
    .replace(/\./g, '')
  const found = []
  if (usable(code)) {
    if (!UNIT_CODES[code]) throw new AppError('dem.unit-unknown', { unit: `EPSG:${code}` })
    found.push(UNIT_CODES[code])
  }
  if (name) {
    const unit = UNIT_NAMES.find(([re]) => re.test(name))?.[1]
    if (!unit) throw new AppError('dem.unit-unknown', { unit: String(text).trim().slice(0, 40) })
    found.push(unit)
  }
  const implied = FEET_CS[Number(geoKeys?.VerticalCSTypeGeoKey)]
  if (implied) found.push(UNIT_CODES[implied])
  const [first = UNIT_CODES[9001]] = found
  // o pé e o pé americano diferem em 2 partes por milhão: não é um desacordo
  const other = found.find((u) => Math.abs(u.factor / first.factor - 1) > 1e-5)
  if (other) throw new AppError('dem.unit-conflict', { a: first.label, b: other.label })
  return first
}

/**
 * Como passar do valor gravado para metros: `(valor · scale + offset) · factor`.
 * @param {any} image a do geotiff.js
 * @returns {{scale: number, offset: number, factor: number, label: string}}
 */
export function bandValues(image) {
  const meta = bandMetadata(image)
  const fd = image.fileDirectory ?? {}
  const number = (v, none) => (v === undefined ? none : String(v).trim() === '' ? NaN : Number(v))
  let scale = number(meta.SCALE, 1)
  let offset = number(meta.OFFSET, 0)
  // com um sistema vertical, a escala em Z da etiqueta do píxel também conta, como no GDAL
  const z = fd.ModelPixelScale?.[2]
  const tie = fd.ModelTiepoint
  if (
    meta.SCALE === undefined &&
    meta.OFFSET === undefined &&
    usable(Number(image.geoKeys?.VerticalCSTypeGeoKey)) &&
    z &&
    tie?.length === 6
  ) {
    scale = z
    offset = tie[5] - tie[2] * z
  }
  if (!Number.isFinite(scale) || scale === 0 || !Number.isFinite(offset))
    throw new AppError('dem.bad-values', {
      scale: String(meta.SCALE ?? scale),
      offset: String(meta.OFFSET ?? offset),
    })
  return { scale, offset, ...unitOf(image.geoKeys, meta.UNITTYPE) }
}

/**
 * O canto da primeira célula e o passo, no sistema do raster (`resY` negativo com o norte em
 * cima). O geotiff.js não olha à célula do ponto de amarração, troca o sinal do passo em Y
 * de uma matriz e ignora o «pixel is point», em que a coordenada é a do centro da célula.
 * @param {any} image
 * @returns {{originX: number, originY: number, resX: number, resY: number}}
 */
export function gridOf(image) {
  const fd = image.fileDirectory ?? {}
  const scale = fd.ModelPixelScale
  const tie = fd.ModelTiepoint
  const m = fd.ModelTransformation
  if (m && (Math.abs(m[1]) > 1e-12 || Math.abs(m[4]) > 1e-12)) throw new AppError('dem.rotated', {})
  let grid
  if (scale?.length >= 2 && tie?.length === 6) {
    const resX = scale[0]
    const resY = -Math.abs(scale[1])
    grid = { originX: tie[3] - tie[0] * resX, originY: tie[4] - tie[1] * resY, resX, resY }
  } else if (m?.length === 16) grid = { originX: m[3], originY: m[7], resX: m[0], resY: m[5] }
  else throw new AppError('dem.not-georeferenced', {})
  if (!Object.values(grid).every(Number.isFinite) || grid.resX === 0 || grid.resY === 0)
    throw new AppError('dem.bad-scale', {})
  // GTRasterTypeGeoKey 2, «pixel is point»
  if (Number(image.geoKeys?.GTRasterTypeGeoKey) === 2) {
    grid.originX -= grid.resX / 2
    grid.originY -= grid.resY / 2
  }
  return grid
}
