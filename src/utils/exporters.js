import JSZip from 'jszip'
import { sensorCaps } from '../data/sensorTypes.js'
import { routeLengthM } from './geo.js'
import { clampGimbalPitch } from '../mission/gimbal.js'
import { withinLegLimit } from './legLimit.js'
import { textMark } from './textMark.js'
import { EXPORT_PAUSE_MS } from '../mission/limits/interface.js'
import {
  CALIBRATIONS_PER_FLIGHT,
  PC_LINE_CALIBRATION,
  calibrationS,
} from '../mission/pointCloud.js'
import {
  MAX_WAYPOINTS_PER_ROUTE,
  MAX_SPEED_MS,
  MAX_TRANSITIONAL_SPEED_MS,
  DEFAULT_TAKEOFF_SECURITY_HEIGHT_M,
  MIN_TAKEOFF_SECURITY_HEIGHT_M,
  MAX_TAKEOFF_SECURITY_HEIGHT_M,
  MIN_GLOBAL_RTH_HEIGHT_M,
  MAX_RTH_HEIGHT_M,
  DEFAULT_RTH_MIN_M,
  DEFAULT_RTH_ABOVE_M,
  WPML_PITCH_DEG,
  WPML_HOVER_S,
  WPML_MAX_SHOTS,
  TRIGGER_PARAM_SCALE,
  MIN_TRIGGER_PARAM,
  FOCUS_MAX_PITCH,
  PASS_DAMPING_M,
  PASS_MIN_DAMPING_M,
  PASS_LEG_FRAC,
  PASS_COLLINEAR_DEG,
} from '../mission/limits/exporting.js'

export {
  MAX_WAYPOINTS_PER_ROUTE,
  MAX_SPEED_MS,
  MAX_TRANSITIONAL_SPEED_MS,
  DEFAULT_TAKEOFF_SECURITY_HEIGHT_M,
  MIN_TAKEOFF_SECURITY_HEIGHT_M,
  MAX_TAKEOFF_SECURITY_HEIGHT_M,
  MIN_GLOBAL_RTH_HEIGHT_M,
  MAX_RTH_HEIGHT_M,
  FOCUS_MAX_PITCH,
  PASS_DAMPING_M,
  PASS_MIN_DAMPING_M,
  PASS_COLLINEAR_DEG,
} from '../mission/limits/exporting.js'

/**
 * Módulos de exportação:
 *  - KML simples: polígono 2D da área, para importação rápida no DJI Pilot 2.
 *  - KMZ WPML:    estrutura oficial DJI (wpmz/template.kml + wpmz/waylines.wpml)
 *                 com waypoints 3D e disparo automático da câmara.
 */

/**
 * Erro de exportação com código estável, para a interface poder traduzir a
 * mensagem sem depender do texto. Um plano inválido tem de falhar aqui: um
 * KMZ com `NaN` numas coordenadas ou `undefined` numa altura é aceite por
 * qualquer verificação de subcadeia mas rejeitado (ou pior, mal interpretado)
 * pelo DJI Pilot 2, e o erro só aparece no campo.
 */
export class MissionExportError extends Error {
  constructor(code, detail) {
    super(detail ? `${code}: ${detail}` : code)
    this.name = 'MissionExportError'
    this.code = code
    this.detail = detail
  }
}

/**
 * Posições de payload aceites em `wpml:payloadPositionIndex` (gimbalindex da
 * página de suporte de produtos da DJI): 0, 1 e 2; o 7 é a câmara FPV.
 */
export const PAYLOAD_POSITION_INDEXES = [0, 1, 2]
/**
 * Versões do namespace WPML (`xmlns:wpml="http://www.dji.com/wpmz/<versão>"`)
 * que a exportação pode declarar. A 1.0.2 é a dos exemplos do template e do
 * waylines da especificação (EN e CN) e a única com voo real (M3E em
 * Setembro e M4T em Outubro de 2026, VALIDACAO §5): é a de omissão, em
 * todas as aeronaves. A 1.0.3 é a que o Pilot 2 escreve num M300 RTK (81
 * KMZ, 2023-2026) e a 1.0.6 a dos ficheiros reais do Matrice 4 (M4E e M4T).
 * Só muda o atributo: os elementos escritos continuam os da 1.0.2. Serve
 * para o ensaio de campo do comando que recuse a 1.0.2 (VALIDACAO §5.3).
 */
export const WPML_VERSIONS = ['1.0.2', '1.0.3', '1.0.6']
export const DEFAULT_WPML_VERSION = '1.0.2'
/**
 * Altura de regresso (RTH) por omissão: acima do ponto mais alto da rota
 * (`tectoM`, em metros acima da descolagem), com o mínimo de 100 m do Pilot
 * 2, para o regresso não descer para dentro da área.
 */
export function defaultRthHeightM(tectoM) {
  const t = Number.isFinite(tectoM) ? tectoM : 0
  return Math.min(MAX_RTH_HEIGHT_M, Math.max(DEFAULT_RTH_MIN_M, Math.ceil(t) + DEFAULT_RTH_ABOVE_M))
}

// A tolerância existe porque 0.3 * 10 dá 2.9999999999999996 em vírgula
// flutuante, e um floor cru cortaria um passo inteiro a um valor que já
// estava certo. 1e-9 é muitas ordens de grandeza menor do que qualquer
// intervalo de disparo real, logo nunca arredonda para cima por engano.
const floorToParam = (v) => Math.floor(v * TRIGGER_PARAM_SCALE + 1e-9) / TRIGGER_PARAM_SCALE

/** O valor de disparo como sai no ficheiro: por defeito à décima, nunca abaixo de 0,1. */
export const triggerParamValue = (v) => Math.max(MIN_TRIGGER_PARAM, floorToParam(v))

/**
 * Segundos do disparo por tempo que vão para o ficheiro: o intervalo em
 * metros a dividir pela velocidade, por defeito à décima. O painel mostra
 * este valor, e não um arredondamento ao mais próximo.
 */
export function triggerSecondsFor(intervalM, speed) {
  if (!(intervalM > 0) || !(speed > 0)) return null
  return triggerParamValue(intervalM / speed)
}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v)
/**
 * Decimal como texto, sem notação científica nem zeros à direita: a
 * especificação pede graus decimais, e `Number(x.toFixed(8))` interpolado
 * dava `4e-7` a menos de 11 cm do meridiano de Greenwich ou do equador.
 */
const fmtDec = (v, places) => {
  const s = v.toFixed(places).replace(/\.?0+$/, '')
  return s === '-0' ? '0' : s
}
/** Distância (m) ou duração (s) com duas casas, sem zeros à direita. */
const fmtStat = (v) => fmtDec(v, 2)

/** Um waypoint é [lon, lat] ou [lon, lat, altura]; valida domínio e finitude. */
function checkWaypoint(wp, i) {
  if (!Array.isArray(wp) || wp.length < 2) {
    throw new MissionExportError('waypoint-malformed', `índice ${i}`)
  }
  const [lon, lat, h] = wp
  if (!isNum(lon) || !isNum(lat)) {
    throw new MissionExportError('waypoint-not-finite', `índice ${i}`)
  }
  if (lon < -180 || lon > 180 || lat < -90 || lat > 90) {
    throw new MissionExportError('waypoint-out-of-range', `índice ${i}: ${lon}, ${lat}`)
  }
  if (h !== undefined && h !== null && !isNum(h)) {
    throw new MissionExportError('height-not-finite', `índice ${i}`)
  }
}

/**
 * Validação na fronteira da exportação. Corre antes de qualquer concatenação
 * de XML, para nenhum valor não-finito ou em falta chegar ao ficheiro.
 */
export function validateExportParams(params) {
  const { waypoints, altitude, speed, wpml } = params ?? {}
  if (!Array.isArray(waypoints) || waypoints.length === 0) {
    throw new MissionExportError('no-waypoints')
  }
  if (waypoints.length > MAX_WAYPOINTS_PER_ROUTE) {
    throw new MissionExportError('too-many-waypoints', String(waypoints.length))
  }
  waypoints.forEach(checkWaypoint)
  // a especificação não fixa um mínimo, mas o editor do Pilot 2 exige dois
  // pontos numa rota de waypoints: um só ponto (pontos de inspecção) não voa
  if (waypoints.length < 2) {
    throw new MissionExportError('too-few-waypoints', String(waypoints.length))
  }
  // A altitude global é o valor de recurso de cada waypoint sem altura
  // própria, por isso tem de ser finita mesmo quando todos a trazem. Tem
  // também de ser positiva: um valor nulo ou negativo é aceite por qualquer
  // verificação de finitude mas não descreve nenhuma missão real.
  if (!isNum(altitude)) throw new MissionExportError('altitude-not-finite', String(altitude))
  if (altitude <= 0) throw new MissionExportError('altitude-not-positive', String(altitude))
  // MAX_SPEED_MS é um limiar de sanidade (ver a constante): apanha unidades
  // trocadas ou um campo em bruto, não impõe o limite de um modelo, que é o
  // speedRange da interface.
  if (!isNum(speed) || speed <= 0) throw new MissionExportError('speed-invalid', String(speed))
  if (speed > MAX_SPEED_MS) throw new MissionExportError('speed-out-of-range', String(speed))
  if (!wpml || !isNum(wpml.droneEnumValue) || !isNum(wpml.payloadEnumValue)) {
    throw new MissionExportError('wpml-enums-missing')
  }
  // a L3: uma definição de aquisição sem valor confirmado por um ficheiro
  // do Pilot 2 não vai para o ficheiro (pointCloudWpml, src/data/drones.js)
  if (wpml.pointCloud && wpml.pointCloud.missing?.length) {
    throw new MissionExportError('pointcloud-unconfirmed', wpml.pointCloud.missing.join(','))
  }
  // sem o início e o fim das linhas (o corredor, a inspecção) não há onde
  // mandar gravar: o ficheiro voava sem recolher nada (#152)
  if (
    wpml.pointCloud &&
    params.sensorType === 'lidar' &&
    !params.perWaypoint?.some?.((m) => m?.pointCloud)
  ) {
    throw new MissionExportError('pointcloud-no-lines')
  }
  for (const key of [
    'photoIntervalM',
    'photoIntervalS',
    'gimbalPitch',
    'rthHeightM',
    'turnDampingDistM',
    'coordinatedTurnM',
    'coordinatedCornerM',
    'durationS',
    'pointCloudIntervalS',
  ]) {
    const v = params[key]
    if (v !== undefined && v !== null && !isNum(v)) {
      throw new MissionExportError('param-not-finite', key)
    }
  }
  // Domínios: um intervalo de disparo negativo desliga o disparo em silêncio,
  // e uma altura de regresso negativa mandaria o regresso para baixo do
  // ponto de descolagem. A altura de regresso vai de 2 a 1500 m
  // (globalRTHHeight, template-kml e waylines-wpml): entre 0 e 2 m passava
  // a fronteira e saía fora do intervalo documentado.
  if (isNum(params.photoIntervalM) && params.photoIntervalM < 0) {
    throw new MissionExportError('param-out-of-range', 'photoIntervalM')
  }
  if (isNum(params.photoIntervalS) && params.photoIntervalS < 0) {
    throw new MissionExportError('param-out-of-range', 'photoIntervalS')
  }
  if (isNum(params.durationS) && params.durationS < 0) {
    throw new MissionExportError('param-out-of-range', 'durationS')
  }
  if (
    isNum(params.rthHeightM) &&
    (params.rthHeightM < MIN_GLOBAL_RTH_HEIGHT_M || params.rthHeightM > MAX_RTH_HEIGHT_M)
  ) {
    throw new MissionExportError('param-out-of-range', 'rthHeightM')
  }
  // As acções por waypoint escapavam a esta fronteira: um rumo ou um pitch
  // não numérico — vindo de um projecto importado à mão, ou de um campo de
  // texto — era interpolado tal e qual no XML. Um `heading` de "270°" saía
  // como <wpml:waypointHeadingAngle>NaN</...> e um pitch de "nadir" saía
  // literalmente, sem excepção nenhuma. O ficheiro passava a validação
  // sintáctica de XML e só o comando o recusava, no campo.
  if (params.perWaypoint != null) {
    if (!Array.isArray(params.perWaypoint)) {
      throw new MissionExportError('param-not-finite', 'perWaypoint')
    }
    params.perWaypoint.forEach((pw, i) => {
      if (pw == null) return // buracos são normais: só alguns waypoints têm acções
      if (typeof pw !== 'object') {
        throw new MissionExportError('per-waypoint-invalid', `${i}`)
      }
      if (pw.heading != null && !isNum(pw.heading)) {
        throw new MissionExportError('per-waypoint-not-finite', `${i}.heading=${pw.heading}`)
      }
      // Os geradores produzem rumos em 0..359 (faceMode, orbit, pontos de
      // inspecção) e o WPML exige [-180, 180] em smoothTransition. Aceita-se a
      // convenção de entrada dos geradores e normaliza-se na escrita; o que
      // não se aceita é um valor fora de ambas as convenções.
      if (isNum(pw.heading) && (pw.heading < -180 || pw.heading >= 360)) {
        throw new MissionExportError('param-out-of-range', `perWaypoint[${i}].heading`)
      }
      if (pw.gimbalPitch != null && !isNum(pw.gimbalPitch)) {
        throw new MissionExportError(
          'per-waypoint-not-finite',
          `${i}.gimbalPitch=${pw.gimbalPitch}`,
        )
      }
      if (
        isNum(pw.gimbalPitch) &&
        (pw.gimbalPitch < WPML_PITCH_DEG[0] || pw.gimbalPitch > WPML_PITCH_DEG[1])
      ) {
        throw new MissionExportError('param-out-of-range', `perWaypoint[${i}].gimbalPitch`)
      }
      // hover: hoverTime > 0 s na especificação (common-element.md); 0 ou
      // ausente = sem espera
      if (pw.hoverS != null && !isNum(pw.hoverS)) {
        throw new MissionExportError('per-waypoint-not-finite', `${i}.hoverS=${pw.hoverS}`)
      }
      if (isNum(pw.hoverS) && (pw.hoverS < WPML_HOVER_S[0] || pw.hoverS > WPML_HOVER_S[1])) {
        throw new MissionExportError('param-out-of-range', `perWaypoint[${i}].hoverS`)
      }
      if (pw.actions != null && !Array.isArray(pw.actions)) {
        throw new MissionExportError('per-waypoint-invalid', `${i}.actions`)
      }
      // várias inclinações: 1 a 10 ângulos finitos no intervalo do gimbalPitch
      if (
        pw.shots != null &&
        (!Array.isArray(pw.shots) ||
          pw.shots.length === 0 ||
          pw.shots.length > WPML_MAX_SHOTS ||
          pw.shots.some((p) => !isNum(p) || p < WPML_PITCH_DEG[0] || p > WPML_PITCH_DEG[1]))
      ) {
        throw new MissionExportError('param-out-of-range', `perWaypoint[${i}].shots`)
      }
    })
  }
  // Pontos de passagem: lista paralela aos waypoints (buracos = paragem)
  if (params.passThrough != null) {
    if (!Array.isArray(params.passThrough)) {
      throw new MissionExportError('param-not-finite', 'passThrough')
    }
    if (params.passThrough.length > waypoints.length) {
      throw new MissionExportError('param-out-of-range', 'passThrough')
    }
    params.passThrough.forEach((v, i) => {
      if (v != null && typeof v !== 'boolean') {
        throw new MissionExportError('param-out-of-range', `passThrough[${i}]`)
      }
    })
  }
  // Divida da fronteira que a auditoria registou: estes campos chegavam ao
  // ficheiro em cru. `turnMode: 'a & b'` e `payloadPositionIndex: '<mau>'`
  // produzem XML MAL FORMADO — um KMZ que o Pilot 2 nem chega a abrir — e um
  // takeOffSecurityHeightM nao numerico escreve NaN.
  if (params.turnMode != null && !TURN_MODES.includes(params.turnMode)) {
    throw new MissionExportError('param-out-of-range', `turnMode=${params.turnMode}`)
  }
  if (params.takeOffSecurityHeightM != null) {
    if (!isNum(params.takeOffSecurityHeightM)) {
      throw new MissionExportError('param-not-finite', 'takeOffSecurityHeightM')
    }
    if (
      params.takeOffSecurityHeightM < MIN_TAKEOFF_SECURITY_HEIGHT_M ||
      params.takeOffSecurityHeightM > MAX_TAKEOFF_SECURITY_HEIGHT_M
    ) {
      throw new MissionExportError('param-out-of-range', 'takeOffSecurityHeightM')
    }
  }
  for (const chave of ['droneSubEnumValue', 'payloadSubEnumValue', 'payloadPositionIndex']) {
    const v = wpml[chave]
    if (v !== undefined && v !== null && !isNum(v)) {
      throw new MissionExportError('param-not-finite', `wpml.${chave}`)
    }
  }
  // A posicao do payload vem do projecto (o suporte escolhido no painel) e
  // vai para cada accao de camara e de gimbal: so 0, 1 e 2 sao suportes de
  // payload (gimbalindex, pagina de suporte de produtos da DJI); o 7 e a
  // camara FPV e o resto esta reservado. Um 3 ou um 1.5 apontariam as accoes
  // a um suporte que nao existe.
  const pos = wpml.payloadPositionIndex
  if (isNum(pos) && !PAYLOAD_POSITION_INDEXES.includes(pos)) {
    throw new MissionExportError('param-out-of-range', `wpml.payloadPositionIndex=${pos}`)
  }
  // A versao do WPML vai para dentro de um atributo XML (o namespace): so as
  // da lista, tal e qual; um texto livre (`1.0.2" x="`) partia o cabecalho.
  const ver = wpml.wpmlVersion
  if (ver != null && !WPML_VERSIONS.includes(ver)) {
    throw new MissionExportError('param-out-of-range', `wpml.wpmlVersion=${JSON.stringify(ver)}`)
  }
  if (
    isNum(params.gimbalPitch) &&
    (params.gimbalPitch < WPML_PITCH_DEG[0] || params.gimbalPitch > WPML_PITCH_DEG[1])
  ) {
    throw new MissionExportError('param-out-of-range', 'gimbalPitch')
  }
  // Intervalos de disparo: pares [inicio, fim] de indices inteiros, crescentes
  // e sem sobreposicao, dentro da rota. Um intervalo torto escreveria um
  // actionGroup a apontar para waypoints que nao existem.
  if (params.triggerRanges != null) {
    if (!Array.isArray(params.triggerRanges)) {
      throw new MissionExportError('param-not-finite', 'triggerRanges')
    }
    let prevEnd = -1
    for (const r of params.triggerRanges) {
      const ok =
        Array.isArray(r) &&
        r.length === 2 &&
        Number.isInteger(r[0]) &&
        Number.isInteger(r[1]) &&
        r[0] > prevEnd &&
        r[1] >= r[0] &&
        r[1] < waypoints.length
      if (!ok)
        throw new MissionExportError('param-out-of-range', `triggerRanges=${JSON.stringify(r)}`)
      prevEnd = r[1]
    }
  }
  return params
}

/**
 * Grau decimal dos ficheiros: 8 casas, sem zeros à direita nem notação
 * científica. Uma só regra para o KMZ, o KML da área, o dos GCPs e o das
 * bases.
 */
export function fmtCoord(v) {
  return fmtDec(v, 8)
}

/**
 * E3.1: nome canónico dos ficheiros exportados, com o tipo de missão e a
 * variante codificados: `<missao>_<tipo>[-variante][_parte]`, ex.:
 *   quinta_area-crosshatch-nadir_A-1 · quinta_face-p1-6 · quinta_orbit-n3
 * (os voos de uma área dividida levam o rótulo do voo: src/mission/flightFiles.js)
 * `variant` pode ser string ou lista (filtra vazios e junta com '-');
 * `part` é o sufixo de bloco/nível. Sem extensão — o chamador acrescenta.
 */
export function buildExportName(missionName, type, { variant = null, part = null } = {}) {
  const variants = (Array.isArray(variant) ? variant : [variant]).filter(Boolean)
  const typeBit = [type, ...variants].filter(Boolean).join('-')
  return [safeFileStem(missionName), typeBit, part].filter(Boolean).join('_')
}

/**
 * Raiz de um nome de ficheiro: sem diacríticos (NFD), só `[A-Za-z0-9_-]`,
 * traços colapsados e aparados; vazio dá `missao`. Uma só regra para o KML
 * da área, o dos GCPs e os KMZ — havia duas, e «Évora» dava `-vora.kml`
 * ao lado de `vora_area.kmz`.
 *
 * Um nome noutro alfabeto perdia as letras todas, e «日本» e «Χίος» davam o mesmo `missao`; dois
 * nomes compridos com o mesmo começo também. Esses levam no fim uma marca do nome inteiro.
 */
export function safeFileStem(s) {
  const name = String(s ?? '')
    .trim()
    .normalize('NFC')
  const latin = name
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/[ßæœøłđðþıÆŒØŁĐÐÞẞ]/g, (c) => LATIN[c])
  const mark = textMark(name).slice(0, 6)
  const stem = stemOf(latin)
  // o que sobra é letra ou algarismo que o nome do ficheiro não pode levar (menos o ª e o º)
  if (/[^\p{ASCII}ªº]/u.test(latin.replace(/[^\p{L}\p{N}]/gu, '')))
    return `${stem.slice(0, STEM_MAX - 7).replace(/-+$/, '')}-${mark}`.replace(/^-/, 'missao-')
  if (stem.length > STEM_MAX) return `${stem.slice(0, STEM_MAX - 7).replace(/-+$/, '')}-${mark}`
  return stem || 'missao'
}

/** O Windows não aceita nomes de ficheiro acima de 255 caracteres. */
const STEM_MAX = 100
/** As letras latinas que não se desfazem numa base com acento. */
const LATIN = {
  ...{ ß: 'ss', ẞ: 'SS', æ: 'ae', Æ: 'AE', œ: 'oe', Œ: 'OE', ø: 'o', Ø: 'O' },
  ...{ ł: 'l', Ł: 'L', đ: 'd', Đ: 'D', ð: 'd', Ð: 'D', þ: 'th', Þ: 'Th', ı: 'i' },
}
const stemOf = (/** @type {string} */ latin) =>
  latin
    .replace(/[^\w-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')

/** O último ficheiro descarregado. */
let lastDownload = { name: '', blob: /** @type {any} */ (null), at: 0 }

/** @param {any} blob @param {string} filename */
export function downloadBlob(blob, filename) {
  // o mesmo ficheiro logo a seguir é um duplo toque
  const now = Date.now()
  const last = lastDownload
  const again =
    last.name === filename && last.blob?.size === blob.size && now - last.at < EXPORT_PAUSE_MS
  if (!again) {
    saveBlob(blob, filename, now)
    return
  }
  // um ZIP leva a hora em que se fez: o tamanho igual chega. Num texto, uma área movida dá um
  // ficheiro do mesmo tamanho, e esse tem de sair
  if (/zip|kmz/.test(blob.type) || /\.(zip|kmz)$/i.test(filename)) return
  Promise.all([last.blob.text(), blob.text()]).then(([a, b]) => {
    if (a !== b) saveBlob(blob, filename, now)
  })
}

/** @param {any} blob @param {string} filename @param {number} now */
function saveBlob(blob, filename, now) {
  lastDownload = { name: filename, blob, at: now }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

/* ------------------------------------------------------------------ */
/* KML simples (polígono 2D)                                          */
/* ------------------------------------------------------------------ */

/**
 * KML da ÁREA de levantamento.
 *
 * Por omissão sai o ficheiro mínimo que o DJI Pilot 2 aceita para definir
 * uma área: um só `Document`, um só `Placemark`, um só `Polygon` fechado e
 * assente no solo. É esse o caso de uso — exportar a área e fazer todas as
 * configurações no comando.
 *
 * O parser de KML do Pilot 2 é estrito: um ficheiro com vários Placemarks
 * (ponto de base, GCPs, uma pasta com uma LineString por faixa) é recusado
 * ou importado em branco. Por isso os extras são explícitos e opcionais, e
 * só servem para inspecção em SIG (QGIS, Google Earth) — nunca para levar
 * ao comando.
 *
 * @param {number[][]} ring anel exterior [lon, lat]
 * @param {string} name nome do documento e do placemark
 * @param {{holes?: number[][][]|null, basePoint?: number[]|null,
 *   gcps?: Array<{id: any, point: number[]}>|null,
 *   lines?: number[][][]|null}} [opts] extras para SIG; vazio = ficheiro do Pilot 2
 */
export function buildAreaKML(ring, name, opts = {}) {
  const { holes = null, basePoint = null, gcps = null, lines = null } = opts
  if (!Array.isArray(ring) || ring.length < 3) throw new MissionExportError('ring-too-short')
  ring.forEach(checkWaypoint)
  if (basePoint) checkWaypoint(basePoint, -1)
  gcps?.forEach((g, i) => checkWaypoint(g.point, i))
  lines?.forEach((seg) => seg.forEach(checkWaypoint))
  // fecha o anel; um anel que já venha fechado não repete o último vértice
  const closed = (r) =>
    r.length > 3 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]
  const ringCoords = (r) =>
    [...(closed(r) ? r.slice(0, -1) : r), r[0]]
      .map(([lon, lat]) => `${fmtCoord(lon)},${fmtCoord(lat)},0`)
      .join(' ')
  const coords = ringCoords(ring)
  // anéis interiores (buracos) importados com a área
  const innerRings = (holes ?? [])
    .filter((h) => Array.isArray(h) && h.length >= 3)
    .map((h) => {
      h.forEach(checkWaypoint)
      return `
        <innerBoundaryIs>
          <LinearRing>
            <coordinates>${ringCoords(h)}</coordinates>
          </LinearRing>
        </innerBoundaryIs>`
    })
    .join('')

  const basePlacemark = basePoint
    ? `
    <Placemark>
      <name>Base</name>
      <Point>
        <coordinates>${fmtCoord(basePoint[0])},${fmtCoord(basePoint[1])},0</coordinates>
      </Point>
    </Placemark>`
    : ''

  const gcpPlacemarks = gcps?.length
    ? gcps
        .map(
          (g) => `
    <Placemark>
      <name>${escapeXml(g.id)}</name>
      <Point>
        <coordinates>${fmtCoord(g.point[0])},${fmtCoord(g.point[1])},0</coordinates>
      </Point>
    </Placemark>`,
        )
        .join('')
    : ''

  // O estilo só entra com os extras: no ficheiro do Pilot 2 tudo o que não
  // seja o polígono é ruído que o parser pode não atravessar.
  const extras = `${basePlacemark}${gcpPlacemarks}${linesFolder(lines)}`
  const style = extras
    ? `
    <Style id="surveyArea">
      <LineStyle><color>ffd8bd38</color><width>2</width></LineStyle>
      <PolyStyle><color>4dd8bd38</color></PolyStyle>
    </Style>`
    : ''
  const styleUrl = extras
    ? `
      <styleUrl>#surveyArea</styleUrl>`
    : ''

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${escapeXml(name)}</name>${style}
    <Placemark>
      <name>${escapeXml(name)}</name>${styleUrl}
      <Polygon>
        <tessellate>1</tessellate>
        <altitudeMode>clampToGround</altitudeMode>
        <outerBoundaryIs>
          <LinearRing>
            <coordinates>${coords}</coordinates>
          </LinearRing>
        </outerBoundaryIs>${innerRings}
      </Polygon>
    </Placemark>${extras}
  </Document>
</kml>
`
}

/** Pasta opcional com as faixas de voo (útil no QGIS; nunca no Pilot 2). */
function linesFolder(lines) {
  if (!lines?.length) return ''
  const placemarks = lines
    .map(
      (seg, i) => `
      <Placemark>
        <name>L${String(i + 1).padStart(3, '0')}</name>
        <styleUrl>#flightLine</styleUrl>
        <LineString>
          <coordinates>${seg
            .map(([lon, lat]) => `${fmtCoord(lon)},${fmtCoord(lat)},0`)
            .join(' ')}</coordinates>
        </LineString>
      </Placemark>`,
    )
    .join('')
  return `
    <Style id="flightLine">
      <LineStyle><color>ffeed322</color><width>1.5</width></LineStyle>
    </Style>
    <Folder>
      <name>Flight lines</name>${placemarks}
    </Folder>`
}

export function exportAreaKML(ring, name, opts = {}) {
  const kml = buildAreaKML(ring, name, opts)
  downloadBlob(new Blob([kml], { type: 'application/vnd.google-earth.kml+xml' }), `${name}.kml`)
}

/* ------------------------------------------------------------------ */
/* KMZ WPML (DJI Pilot 2)                                             */
/* ------------------------------------------------------------------ */

/**
 * Caracteres que a produção `Char` do XML 1.0 não admite (controlos C0 fora de
 * tab/LF/CR, e os não-caracteres U+FFFE/U+FFFF), mais os controlos C1, que são
 * legais mas nunca intencionais num nome de missão. Um único destes — colado
 * sem querer de outra aplicação — produz um ficheiro que nenhum analisador
 * conforme abre, e o Pilot 2 rejeita-o sem explicar porquê.
 */
// eslint-disable-next-line no-control-regex
const XML_ILLEGAL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uFFFE\uFFFF]/g

/**
 * Substitutos isolados (uma metade de um par sem a outra). Também não são
 * caracteres XML válidos, mas nenhum analisador em JavaScript os denuncia,
 * porque as strings de JavaScript admitem-nos: chegariam ao ficheiro e só o
 * leitor do Pilot 2 recusaria. Aparecem em texto truncado a meio de um
 * emoji ou colado de uma aplicação que cortou por unidades de código.
 */
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g

export function escapeXml(s) {
  return String(s)
    .replace(XML_ILLEGAL, '')
    .replace(LONE_SURROGATE, '')
    .replace(
      /[<>&'"]/g,
      (c) =>
        ({
          '<': '&lt;',
          '>': '&gt;',
          '&': '&amp;',
          "'": '&apos;',
          '"': '&quot;',
        })[c],
    )
}

/**
 * Ações de segurança admitidas pela especificação WPML (dji-sdk/Cloud-API-Doc,
 * template-kml.md e waylines-wpml.md, verificado 2026-08-27). Valores fora
 * destas listas são rejeitados pelo DJI Pilot 2, por isso o exportador
 * valida e cai no valor por omissão em vez de escrever lixo no ficheiro.
 */
export const FINISH_ACTIONS = ['goHome', 'noAction', 'autoLand', 'gotoFirstWaypoint']
export const RC_LOST_MODES = ['executeLostAction', 'goContinue']
export const RC_LOST_ACTIONS = ['goBack', 'landing', 'hover']

// Em falta, a omissão; inválido, erro — como o resto da fronteira (antes
// trocava-se em silêncio pelo primeiro valor da lista)
const pick = (value, allowed, key) => {
  if (value == null) return allowed[0]
  if (!allowed.includes(value))
    throw new MissionExportError('param-out-of-range', `${key}=${value}`)
  return value
}

/**
 * Parâmetros de viragem coerentes com o modo, conforme a especificação
 * (common-element.md, `wpml:waypointTurnMode` / `wpml:waypointTurnDampingDist`
 * / `wpml:useStraightLine`):
 *
 *  - `toPointAndStopWithDiscontinuityCurvature` — troço recto com paragem no
 *    ponto. É o modo das grelhas e das fachadas: mantém-se `useStraightLine`
 *    a 1 e amortecimento 0, exactamente como antes.
 *  - `toPointAndPassWithContinuityCurvature` — voo curvo contínuo, sem parar
 *    (órbitas). Exige `useStraightLine` a 0: a 1 significa "aproxima o troço
 *    de uma recta entre os dois pontos", o que transformaria a órbita num
 *    polígono de cantos arredondados. Com 0, `waypointTurnDampingDist` deixa
 *    de ser obrigatório — só o é em `coordinateTurn` ou nesta curvatura com
 *    `useStraightLine` a 1, e aí tem de ser > 0 (0 está fora do intervalo).
 */
const TURN_MODE_STRAIGHT_LINE = {
  toPointAndStopWithDiscontinuityCurvature: 1,
  toPointAndStopWithContinuityCurvature: 0,
  toPointAndPassWithContinuityCurvature: 0,
  coordinateTurn: 0,
}

/** Modos de viragem aceites — as chaves do mapa acima, sem os repetir. */
export const TURN_MODES = Object.keys(TURN_MODE_STRAIGHT_LINE)

export function turnParams(turnMode, dampingDistM = 0) {
  const straightLine = TURN_MODE_STRAIGHT_LINE[turnMode] ?? 1
  const needsDamping =
    turnMode === 'coordinateTurn' ||
    (turnMode === 'toPointAndPassWithContinuityCurvature' && straightLine === 1)
  // Quando é obrigatório tem de ser > 0; sem valor utilizável cai em 1 m, o
  // menor amortecimento que a especificação aceita para segmentos normais.
  const damping = needsDamping ? Math.max(dampingDistM, 1) : 0
  return { straightLine, damping }
}

/**
 * A nuvem de pontos da L3 (`wpml.pointCloud`, missionWpml), já validada:
 * todas as definições com valor confirmado. null nos outros payloads.
 */
function pointCloudOf(wpml) {
  const pc = wpml?.pointCloud
  return pc && !pc.missing?.length ? pc : null
}

/**
 * Grupo de arranque da L3 (`wpml:startActionGroup`), tal como o Pilot 2 o
 * escreve na rota de referência (#77): o gimbal a −90°, uma espera, o foco
 * automático calibrado ao centro, outra espera, o foco manual no infinito
 * e uma última espera. Só no waylines.wpml, que é onde o Pilot 2 o põe.
 */
function startActionGroupXml(wpml, pitch, focus = 'infinity') {
  const idx = wpml.payloadPositionIndex ?? 0
  const act = (id, func, body) => `        <wpml:action>
          <wpml:actionId>${id}</wpml:actionId>
          <wpml:actionActuatorFunc>${func}</wpml:actionActuatorFunc>
          <wpml:actionActuatorFuncParam>
${body}
          </wpml:actionActuatorFuncParam>
        </wpml:action>`
  const p = (k, v) => `            <wpml:${k}>${v}</wpml:${k}>`
  return `
    <wpml:startActionGroup>
${[
  act(
    0,
    'gimbalRotate',
    [
      p('gimbalHeadingYawBase', 'aircraft'),
      p('gimbalRotateMode', 'absoluteAngle'),
      p('gimbalPitchRotateEnable', 1),
      p('gimbalPitchRotateAngle', pitch),
      p('gimbalRollRotateEnable', 0),
      p('gimbalRollRotateAngle', 0),
      p('gimbalYawRotateEnable', 1),
      p('gimbalYawRotateAngle', 0),
      p('gimbalRotateTimeEnable', 0),
      p('gimbalRotateTime', 10),
      p('payloadPositionIndex', idx),
    ].join('\n'),
  ),
  act(1, 'hover', p('hoverTime', 1)),
  act(2, 'setFocusType', [p('cameraFocusType', 'auto'), p('payloadPositionIndex', idx)].join('\n')),
  act(3, 'hover', p('hoverTime', 0.5)),
  ...(focus === 'firstPoint'
    ? [
        act(
          4,
          'focus',
          [
            p('focusX', 0.25),
            p('focusY', 0.25),
            p('focusRegionWidth', 0.5),
            p('focusRegionHeight', 0.5),
            p('isPointFocus', 0),
            p('isInfiniteFocus', 0),
            p('payloadPositionIndex', idx),
            p('isCalibrationFocus', 0),
          ].join('\n'),
        ),
        act(5, 'hover', p('hoverTime', 1)),
        act(
          6,
          'setFocusType',
          [p('cameraFocusType', 'manual'), p('payloadPositionIndex', idx)].join('\n'),
        ),
      ]
    : [
        act(
          4,
          'focus',
          [
            p('focusX', 0.5),
            p('focusY', 0.5),
            p('isPointFocus', 1),
            p('isInfiniteFocus', 0),
            p('payloadPositionIndex', idx),
            p('isCalibrationFocus', 1),
          ].join('\n'),
        ),
        act(
          5,
          'setFocusType',
          [p('cameraFocusType', 'manual'), p('payloadPositionIndex', idx)].join('\n'),
        ),
        act(
          6,
          'focus',
          [
            p('focusX', 0),
            p('focusY', 0),
            p('focusRegionWidth', 0),
            p('focusRegionHeight', 0),
            p('isPointFocus', 0),
            p('isInfiniteFocus', 1),
            p('payloadPositionIndex', idx),
            p('isCalibrationFocus', 0),
          ].join('\n'),
        ),
      ]),
  act(7, 'hover', p('hoverTime', 1)),
].join('\n')}
    </wpml:startActionGroup>`
}

function firstPointFocusPitch(params) {
  if (!params.autoFocus || params.wpml?.payloadParam?.focusMode !== 'firstPoint') return null
  const pitch = clampGimbalPitch(params.gimbalPitch ?? -90, params.wpml.gimbalPitchRange)
  return pitch <= FOCUS_MAX_PITCH ? pitch : null
}
function firstPointFocusXml(params) {
  const pitch = firstPointFocusPitch(params)
  return pitch == null ? '' : startActionGroupXml(params.wpml, pitch, 'firstPoint')
}

/**
 * payloadParam do template: só quando o payload nomeia a lente (`imageFormat`
 * visable | ir | ...), o que importa nos payloads multi-lente — sem ele um
 * levantamento térmico no M4T disparava a grande-angular, que é o que o
 * Pilot 2 assume por omissão. Nos restantes payloads fica omitido, como no
 * ficheiro que voou no M3E.
 */
function payloadParamXml(params) {
  const { wpml } = params
  const pc = pointCloudOf(wpml)
  if (pc)
    return `
    <wpml:payloadParam>
      <wpml:payloadPositionIndex>${wpml.payloadPositionIndex ?? 0}</wpml:payloadPositionIndex>
      <wpml:returnMode>${pc.returnMode}</wpml:returnMode>
      <wpml:samplingRate>${pc.samplingRate}</wpml:samplingRate>
      <wpml:scanningMode>${pc.scanningMode}</wpml:scanningMode>
      <wpml:modelColoringEnable>${pc.modelColoringEnable}</wpml:modelColoringEnable>
      <wpml:photoSize>${pc.photoSize}</wpml:photoSize>
    </wpml:payloadParam>`
  // a P1 no Matrice 400: foco e correcção da distorção, como no ficheiro (#74)
  const own = wpml?.payloadParam
  if (own)
    return `
    <wpml:payloadParam>
      <wpml:payloadPositionIndex>${wpml.payloadPositionIndex ?? 0}</wpml:payloadPositionIndex>
      <wpml:focusMode>${firstPointFocusPitch(params) == null ? 'custom' : own.focusMode}</wpml:focusMode>
      <wpml:dewarpingEnable>${own.dewarpingEnable}</wpml:dewarpingEnable>
    </wpml:payloadParam>`
  const fmt = wpml?.imageFormat
  if (typeof fmt !== 'string' || !/^[a-z_,]+$/.test(fmt)) return ''
  return `
    <wpml:payloadParam>
      <wpml:payloadPositionIndex>${wpml.payloadPositionIndex ?? 0}</wpml:payloadPositionIndex>
      <wpml:imageFormat>${fmt}</wpml:imageFormat>
    </wpml:payloadParam>`
}

/**
 * `wpml:globalRTHHeight` é obrigatório em waylines.wpml. O regresso é
 * planeado acima do tecto da missão (mínimo 100 m, o valor por omissão do
 * Pilot 2) para o trajecto de regresso não descer para dentro da área.
 *
 * O tecto é o ponto MAIS ALTO da rota, não a altitude nominal. Com
 * seguimento de terreno cada waypoint leva a sua própria altura
 * (agl + relevo − cota de descolagem): numa missão sobre um planalto 250 m
 * acima do ponto de descolagem, os waypoints ficam a ~350 m enquanto a
 * altitude pedida continua a ser 100. Derivar só de `altitude` dava um
 * regresso a 120 m — 230 m abaixo da própria rota, e abaixo do relevo que
 * ela acompanha. O valor derivado é limitado ao mesmo tecto que a validação
 * na fronteira exige de um valor vindo do chamador.
 * @param {any} params os da exportação
 * @returns {number}
 */
function rthHeightOf({ waypoints, altitude, rthHeightM = null }) {
  const alturasRota = (waypoints ?? []).map((w) => Number(w?.[2])).filter((h) => Number.isFinite(h))
  const tectoM = Math.max(Number(altitude) || 0, ...(alturasRota.length ? alturasRota : [0]))
  return rthHeightM ?? defaultRthHeightM(tectoM)
}

function missionConfigXml({ wpml, speed, altitude, ...opts }) {
  const finishAction = pick(opts.finishAction, FINISH_ACTIONS, 'finishAction')
  const exitOnRCLost = pick(opts.exitOnRCLost, RC_LOST_MODES, 'exitOnRCLost')
  const rcLostAction = pick(opts.executeRCLostAction, RC_LOST_ACTIONS, 'executeRCLostAction')
  const takeOffSecurityHeight = opts.takeOffSecurityHeightM ?? DEFAULT_TAKEOFF_SECURITY_HEIGHT_M
  const rthHeight = rthHeightOf({ ...opts, altitude })
  return `  <wpml:missionConfig>
    <wpml:flyToWaylineMode>safely</wpml:flyToWaylineMode>
    <wpml:finishAction>${finishAction}</wpml:finishAction>
    <wpml:exitOnRCLost>${exitOnRCLost}</wpml:exitOnRCLost>
    <wpml:executeRCLostAction>${rcLostAction}</wpml:executeRCLostAction>
    <wpml:takeOffSecurityHeight>${takeOffSecurityHeight}</wpml:takeOffSecurityHeight>
    <wpml:globalRTHHeight>${rthHeight}</wpml:globalRTHHeight>
    <wpml:globalTransitionalSpeed>${Math.min(MAX_TRANSITIONAL_SPEED_MS, Math.max(1, speed))}</wpml:globalTransitionalSpeed>
    <wpml:droneInfo>
      <wpml:droneEnumValue>${wpml.droneEnumValue}</wpml:droneEnumValue>
      <wpml:droneSubEnumValue>${wpml.droneSubEnumValue ?? 0}</wpml:droneSubEnumValue>
    </wpml:droneInfo>
    <wpml:payloadInfo>
      <wpml:payloadEnumValue>${wpml.payloadEnumValue}</wpml:payloadEnumValue>
      <wpml:payloadSubEnumValue>${wpml.payloadSubEnumValue ?? 0}</wpml:payloadSubEnumValue>
      <wpml:payloadPositionIndex>${wpml.payloadPositionIndex ?? 0}</wpml:payloadPositionIndex>
    </wpml:payloadInfo>
  </wpml:missionConfig>`
}

/**
 * template.kml — "molde" da missão, com a configuração global e os waypoints.
 * O DJI Pilot 2 usa este ficheiro para reconstruir/editar a missão.
 */
const PASS_TURN_MODE = 'toPointAndPassWithContinuityCurvature'
/**
 * M3 (revisão): `useStraightLine` não é suportado no M300 RTK nem no M350
 * RTK (waylines-wpml.md e template-kml.md: só M30, M3E/M3T/M3M e M3D/M3TD).
 * Nessas aeronaves o ponto de passagem fica «voa em curva e não pára», e
 * numa dobra o comando corta a curva com um raio que o ficheiro não
 * controla (o amortecimento de 1 m só vale com useStraightLine 1). Só se
 * deixa passar os pontos onde o rumo não muda mais do que isto.
 */
export const NO_STRAIGHT_LINE_DRONES = new Set([60, 89])

/** Mudança de rumo (graus, 0–180) no waypoint i, numa aproximação métrica local. */
function headingChangeDeg(waypoints, i) {
  const [x0, y0] = waypoints[i - 1]
  const [x1, y1] = waypoints[i]
  const [x2, y2] = waypoints[i + 1]
  const k = Math.cos((y1 * Math.PI) / 180)
  const a = Math.atan2(y1 - y0, (x1 - x0) * k)
  const b = Math.atan2(y2 - y1, (x2 - x1) * k)
  let d = Math.abs(((b - a) * 180) / Math.PI) % 360
  if (d > 180) d = 360 - d
  return d
}

/**
 * CURVAS COORDENADAS (`coordinatedTurnM`). Num levantamento com magnetómetro
 * a aeronave não pára em ponto nenhum da rota: todos os waypoints do meio —
 * extremos das linhas, do prolongamento e vértices do terreno — levam
 * `coordinateTurn` com `useStraightLine` a 1, e só o primeiro e o último
 * ficam com a paragem da missão. É a forma do KMZ que voou num M300 RTK com
 * o MagDrone R3 (UgCS 5.11, Dezembro de 2026): 129 de 132 waypoints assim,
 * com 20 m de amortecimento nos troços longos e 6,67 m junto aos troços de
 * 20 m do prolongamento — um terço do troço adjacente mais curto, de modo
 * que cada troço é maior do que a soma das curvas das suas pontas, como a
 * DJI exige. Aqui a regra é essa: min(`coordinatedTurnM`, troço mais curto
 * / 3). Vale também no M300, onde a documentação não lista
 * `useStraightLine`: foi assim que o ficheiro voou.
 *
 * No ficheiro de referência o prolongamento é um troço à parte (20 m), e é
 * ele que dá os 6,67 m nos extremos das linhas. Aqui a linha sai já
 * prolongada, sem esse waypoint; `coordinatedCornerM` repõe o mesmo valor
 * nos pontos onde a rota muda de rumo (um terço do prolongamento), de modo
 * que a curva começa dentro do que o processamento corta e não sobre a
 * parte útil da linha.
 */
export function coordinatedTurnAt(waypoints, i, maxDampingM, cornerM = null) {
  if (i === 0 || i === waypoints.length - 1) return null
  // pelo comprimento na horizontal (#108): a três dimensões, um troço curto
  // com desnível recebia dois amortecimentos que somados passavam o troço
  const flat = (a, b) => routeLengthM([a.slice(0, 2), b.slice(0, 2)])
  const prev = flat(waypoints[i - 1], waypoints[i])
  const next = flat(waypoints[i], waypoints[i + 1])
  const corner =
    isNum(cornerM) && cornerM > 0 && headingChangeDeg(waypoints, i) > PASS_COLLINEAR_DEG
  const max = corner ? Math.min(maxDampingM, cornerM) : maxDampingM
  const damping = Math.min(max, Math.min(prev, next) / 3)
  if (!(damping >= PASS_MIN_DAMPING_M)) return null
  return { mode: 'coordinateTurn', damping: Number(damping.toFixed(2)) }
}

/** As curvas coordenadas pedidas nos parâmetros da exportação. */
const coordinatedOf = (params) => ({
  maxM: params.coordinatedTurnM,
  cornerM: params.coordinatedCornerM,
  // onde a gravação da L3 começa e acaba pára-se, como no primeiro e no último ponto
  stopAt: pointCloudOf(params.wpml) ? params.surveyRange : null,
})

/** Viragem do waypoint i quando passa sem parar; null = a da missão. */
function passTurnAt(waypoints, passThrough, i, wpml = null, coordinated = null) {
  if (coordinated?.stopAt?.includes(i)) return null
  if (isNum(coordinated?.maxM) && coordinated.maxM > 0)
    return coordinatedTurnAt(waypoints, i, coordinated.maxM, coordinated.cornerM)
  if (!passThrough?.[i] || i === 0 || i === waypoints.length - 1) return null
  if (NO_STRAIGHT_LINE_DRONES.has(Number(wpml?.droneEnumValue))) {
    if (headingChangeDeg(waypoints, i) > PASS_COLLINEAR_DEG) return null
  }
  const prev = routeLengthM([waypoints[i - 1], waypoints[i]])
  const next = routeLengthM([waypoints[i], waypoints[i + 1]])
  const damping = Math.min(PASS_DAMPING_M, PASS_LEG_FRAC * Math.min(prev, next))
  if (!(damping >= PASS_MIN_DAMPING_M)) return null
  return { mode: PASS_TURN_MODE, damping: Number(damping.toFixed(2)) }
}

/** A versão do namespace dos dois ficheiros (já validada): a pedida, ou a de omissão. */
function wpmlVersionOf(params) {
  return params.wpml?.wpmlVersion ?? DEFAULT_WPML_VERSION
}

export function buildTemplateKML(input) {
  const params = withinLegLimit(validateExportParams(input))
  const { name, waypoints, altitude, speed } = params
  const turnMode = params.turnMode ?? 'toPointAndStopWithDiscontinuityCurvature'
  const turn = turnParams(turnMode, params.turnDampingDistM)
  // Injectável para as comparações com ficheiros de referência serem
  // determinísticas; em uso normal é o instante da exportação.
  const now = params.createTimeMs ?? Date.now()

  // os mesmos rumos e grupos de acções do waylines.wpml (M2): o Pilot 2
  // regenera o waylines a partir do template quando a missão é editada e
  // gravada no comando, e sem eles aqui perdia fotos, rumos e gravação
  const groupsByIndex = buildActionGroups(params)
  const placemarks = waypoints
    .map(([lon, lat, h], i) => {
      const pw = params.perWaypoint?.[i] ?? null
      const pass = passTurnAt(waypoints, params.passThrough, i, params.wpml, coordinatedOf(params))
      const passXml = pass
        ? `
        <wpml:waypointTurnParam>
          <wpml:waypointTurnMode>${pass.mode}</wpml:waypointTurnMode>
          <wpml:waypointTurnDampingDist>${pass.damping}</wpml:waypointTurnDampingDist>
        </wpml:waypointTurnParam>`
        : ''
      const ownHeading = pw?.heading != null
      const headingXml = ownHeading ? `\n${headingParamXml(pw, { template: true })}` : ''
      const groupsXml = groupsByIndex[i]
      return `      <Placemark>
        <Point>
          <coordinates>${fmtCoord(lon)},${fmtCoord(lat)}</coordinates>
        </Point>
        <wpml:index>${i}</wpml:index>
        <wpml:ellipsoidHeight>${h ?? altitude}</wpml:ellipsoidHeight>
        <wpml:height>${h ?? altitude}</wpml:height>
        <wpml:useGlobalHeight>${h != null ? 0 : 1}</wpml:useGlobalHeight>
        <wpml:useGlobalSpeed>1</wpml:useGlobalSpeed>
        <wpml:useGlobalHeadingParam>${ownHeading ? 0 : 1}</wpml:useGlobalHeadingParam>${headingXml}
        <wpml:useGlobalTurnParam>${pass ? 0 : 1}</wpml:useGlobalTurnParam>${passXml}
        <wpml:useStraightLine>${pass ? 1 : turn.straightLine}</wpml:useStraightLine>${groupsXml ? '\n' + groupsXml : ''}
      </Placemark>`
    })
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2" xmlns:wpml="http://www.dji.com/wpmz/${wpmlVersionOf(params)}">
<Document>
  <wpml:author>dji-mission-planner</wpml:author>
  <wpml:createTime>${now}</wpml:createTime>
  <wpml:updateTime>${now}</wpml:updateTime>
${missionConfigXml(params)}
  <Folder>
    <name>${escapeXml(name)}</name>
    <wpml:templateType>waypoint</wpml:templateType>
    <wpml:templateId>0</wpml:templateId>
    <wpml:waylineCoordinateSysParam>
      <wpml:coordinateMode>WGS84</wpml:coordinateMode>
      <wpml:heightMode>relativeToStartPoint</wpml:heightMode>
    </wpml:waylineCoordinateSysParam>${payloadParamXml(params)}
    <wpml:autoFlightSpeed>${speed}</wpml:autoFlightSpeed>
    <wpml:globalHeight>${altitude}</wpml:globalHeight>
    <wpml:gimbalPitchMode>manual</wpml:gimbalPitchMode>
    <wpml:globalWaypointHeadingParam>
      <wpml:waypointHeadingMode>followWayline</wpml:waypointHeadingMode>
      <wpml:waypointHeadingAngle>0</wpml:waypointHeadingAngle>
      <wpml:waypointPoiPoint>0.000000,0.000000,0.000000</wpml:waypointPoiPoint>
      <wpml:waypointHeadingPathMode>followBadArc</wpml:waypointHeadingPathMode>
    </wpml:globalWaypointHeadingParam>
    <wpml:globalWaypointTurnMode>${turnMode}</wpml:globalWaypointTurnMode>
    <wpml:globalUseStraightLine>${turn.straightLine}</wpml:globalUseStraightLine>
${placemarks}
  </Folder>
</Document>
</kml>
`
}

/** Aeronaves com `caliFlightEnable`: M300 RTK e M350 RTK na tabela, M400 nas rotas do Pilot 2 (#74). */
const CALIBRATION_FLIGHT_DRONES = new Set([60, 89, 103])

/**
 * template.kml de uma área (`mapping2d`) com a oblíqua inteligente ligada, pela
 * especificação (template-kml.md, «Mapping Aerial Template») e pela forma das três rotas da
 * P1 no Matrice 400 exportadas pelo Pilot 2 (#74), em que o campo vem desligado. Leva a
 * área, as sobreposições e a inclinação: as linhas, a velocidade em cada troço e as
 * rotações da câmara são do Pilot 2, que as gera deste ficheiro.
 *
 * O waylines.wpml que vai ao lado é a grelha do nosso plano, a prumo: as acções que rodam a
 * câmara não estão publicadas, e não se inventam.
 */
export function buildMappingTemplateKML(input) {
  const params = validateExportParams(input)
  const { name, altitude, speed, mapping } = params
  const now = params.createTimeMs ?? Date.now()
  const whole = (v, [min, max], key) => {
    if (!isNum(v) || v < min || v > max)
      throw new MissionExportError('param-out-of-range', `${key}=${v}`)
    return Math.round(v)
  }
  if (!(mapping?.ring?.length >= 3)) throw new MissionExportError('oblique-no-area')
  const [first] = mapping.ring
  const last = mapping.ring[mapping.ring.length - 1]
  const closed =
    first[0] === last[0] && first[1] === last[1] ? mapping.ring : [...mapping.ring, first]
  const coordinates = closed
    .map(([lon, lat]) => `              ${fmtCoord(lon)},${fmtCoord(lat)},0`)
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2" xmlns:wpml="http://www.dji.com/wpmz/${wpmlVersionOf(params)}">
<Document>
  <wpml:author>dji-mission-planner</wpml:author>
  <wpml:createTime>${now}</wpml:createTime>
  <wpml:updateTime>${now}</wpml:updateTime>
${missionConfigXml(params)}
  <Folder>
    <name>${escapeXml(name)}</name>
    <wpml:templateType>mapping2d</wpml:templateType>
    <wpml:templateId>0</wpml:templateId>
    <wpml:waylineCoordinateSysParam>
      <wpml:coordinateMode>WGS84</wpml:coordinateMode>
      <wpml:heightMode>relativeToStartPoint</wpml:heightMode>
      <wpml:globalShootHeight>${altitude}</wpml:globalShootHeight>
    </wpml:waylineCoordinateSysParam>${payloadParamXml(params)}
    <wpml:autoFlightSpeed>${speed}</wpml:autoFlightSpeed>
    <Placemark>${CALIBRATION_FLIGHT_DRONES.has(Number(params.wpml.droneEnumValue)) ? '\n      <wpml:caliFlightEnable>0</wpml:caliFlightEnable>' : ''}
      <wpml:elevationOptimizeEnable>0</wpml:elevationOptimizeEnable>
      <wpml:smartObliqueEnable>1</wpml:smartObliqueEnable>
      <wpml:smartObliqueGimbalPitch>${whole(mapping.pitch, [-90, -30], 'smartObliqueGimbalPitch')}</wpml:smartObliqueGimbalPitch>
      <wpml:shootType>${params.triggerMode === 'time' ? 'time' : 'distance'}</wpml:shootType>
      <wpml:direction>${whole(mapping.direction, [0, 360], 'direction')}</wpml:direction>
      <wpml:margin>0</wpml:margin>
      <wpml:overlap>
        <wpml:orthoCameraOverlapH>${whole(mapping.frontPct, [0, 100], 'orthoCameraOverlapH')}</wpml:orthoCameraOverlapH>
        <wpml:orthoCameraOverlapW>${whole(mapping.sidePct, [0, 100], 'orthoCameraOverlapW')}</wpml:orthoCameraOverlapW>
      </wpml:overlap>
      <Polygon>
        <outerBoundaryIs>
          <LinearRing>
            <coordinates>
${coordinates}
            </coordinates>
          </LinearRing>
        </outerBoundaryIs>
      </Polygon>
      <wpml:ellipsoidHeight>${altitude}</wpml:ellipsoidHeight>
      <wpml:height>${altitude}</wpml:height>
    </Placemark>
  </Folder>
</Document>
</kml>
`
}

/**
 * Grupos de acções de cada waypoint (M2 da revisão): o gimbal no waypoint 0,
 * os grupos de disparo por intervalo no waypoint onde começam e os grupos
 * por waypoint (rumo/pitch/foto/gravação). Calculados uma vez por exportação
 * e escritos nos DOIS ficheiros, porque o Pilot 2 regenera o waylines.wpml
 * a partir do template.kml quando a missão é editada e gravada no comando
 * — sem eles no template, uma reedição perdia fotos, rumos e gravação.
 * Devolve, por índice, o XML dos grupos desse waypoint (string vazia sem).
 */
function buildActionGroups(params) {
  const {
    waypoints,
    speed,
    wpml,
    photoIntervalM,
    // segundos escritos pelo piloto (disparo por tempo com intervalo manual):
    // vão tal qual para o ficheiro, sem passar pela conversão de metros
    photoIntervalS = null,
    triggerMode,
    sensorType,
    perWaypoint = null,
    triggerRanges = null,
  } = params
  const pitchOf = (p) => clampGimbalPitch(p, wpml.gimbalPitchRange)
  const gimbalPitch = pitchOf(params.gimbalPitch ?? -90)
  // Um LiDAR de terceiros (o Mapper+ num Skyport do M300) não tem gimbal que
  // o WPML rode nem câmara que o takePhoto ou o startRecord accionem: a
  // recolha é comandada pelo próprio sistema. Com sensorType 'lidar' não sai
  // NENHUMA acção de câmara, nos dois ficheiros — nem o grupo global de
  // gimbal, nem o gatilho por distância/tempo, nem as acções por waypoint
  // que os geradores põem (gimbalRotate e gimbalEvenlyRotate da órbita e da
  // circular, fotos da fachada, da inspecção e da foto por waypoint, o
  // marcador nadir da dupla grelha). A fronteira é aqui, e não em cada
  // construtor de parâmetros, para nenhum caminho novo as voltar a deixar
  // passar. Ficam o rumo por waypoint e a espera (hover: «Hover and wait»,
  // common-element.md), que são da aeronave e não da câmara.
  // Um magnetómetro (o MagDrone R3, nos pés da aeronave) ainda menos: a
  // porta do gimbal vai vazia e o KMZ que voou não tinha acção nenhuma.
  const isLidar = sensorType === 'lidar' || sensorCaps(sensorType).noOptics
  // A L3 grava a nuvem de pontos e tira fotos RGB: as acções saem dos
  // marcadores do início e do fim útil de cada linha (pointCloudGroups)
  const pc = sensorType === 'lidar' ? pointCloudOf(wpml) : null

  // B2 (revisão da exportação): nos payloads multi-lente a lente vai em cada
  // acção de câmara (`payloadLensIndex` = o `imageFormat` do template); com
  // `useGlobalPayloadLensIndex` 0 e sem lista, a lente ficava ao critério
  // do firmware — no M4T térmico ninguém sabia se saíam _T ou _V. Os
  // payloads de uma lente (M3E, P1) ficam como no ficheiro que voou.
  const lensXml =
    typeof wpml.imageFormat === 'string' && /^[a-z_,]+$/.test(wpml.imageFormat)
      ? `
              <wpml:payloadLensIndex>${wpml.imageFormat}</wpml:payloadLensIndex>`
      : ''
  const triggerXml = (() => {
    if (isLidar || !photoIntervalM || photoIntervalM <= 0) return null
    if (triggerMode === 'time') {
      const seconds =
        isNum(photoIntervalS) && photoIntervalS > 0
          ? triggerParamValue(photoIntervalS)
          : triggerParamValue(photoIntervalM / speed)
      return `          <wpml:actionTriggerType>multipleTiming</wpml:actionTriggerType>
          <wpml:actionTriggerParam>${seconds.toFixed(1)}</wpml:actionTriggerParam>`
    }
    const metres = triggerParamValue(photoIntervalM)
    return `          <wpml:actionTriggerType>multipleDistance</wpml:actionTriggerType>
          <wpml:actionTriggerParam>${metres.toFixed(1)}</wpml:actionTriggerParam>`
  })()

  // Grupos globais no waypoint 0: o de gimbal sai omitido com LiDAR, e o de
  // disparo sempre que não há gatilho (photoIntervalM nulo ou 0, ou LiDAR).
  // Os ids continuam consecutivos a partir de 0; sem nenhum dos dois, o
  // waypoint 0 não leva acção global nenhuma.
  // (gimbalHeadingYawBase: `north` é o único valor do enum, common-element.md;
  // escrevia-se `aircraft`, sem efeito porque o yaw do gimbal fica desligado)
  const gimbalGroup = isLidar
    ? null
    : `        <wpml:actionGroup>
          <wpml:actionGroupId>0</wpml:actionGroupId>
          <wpml:actionGroupStartIndex>0</wpml:actionGroupStartIndex>
          <wpml:actionGroupEndIndex>0</wpml:actionGroupEndIndex>
          <wpml:actionGroupMode>sequence</wpml:actionGroupMode>
          <wpml:actionTrigger>
            <wpml:actionTriggerType>reachPoint</wpml:actionTriggerType>
          </wpml:actionTrigger>
          <wpml:action>
            <wpml:actionId>0</wpml:actionId>
            <wpml:actionActuatorFunc>gimbalRotate</wpml:actionActuatorFunc>
            <wpml:actionActuatorFuncParam>
              <wpml:gimbalHeadingYawBase>north</wpml:gimbalHeadingYawBase>
              <wpml:gimbalRotateMode>absoluteAngle</wpml:gimbalRotateMode>
              <wpml:gimbalPitchRotateEnable>1</wpml:gimbalPitchRotateEnable>
              <wpml:gimbalPitchRotateAngle>${gimbalPitch}</wpml:gimbalPitchRotateAngle>
              <wpml:gimbalRollRotateEnable>0</wpml:gimbalRollRotateEnable>
              <wpml:gimbalRollRotateAngle>0</wpml:gimbalRollRotateAngle>
              <wpml:gimbalYawRotateEnable>0</wpml:gimbalYawRotateEnable>
              <wpml:gimbalYawRotateAngle>0</wpml:gimbalYawRotateAngle>
              <wpml:gimbalRotateTimeEnable>0</wpml:gimbalRotateTimeEnable>
              <wpml:gimbalRotateTime>0</wpml:gimbalRotateTime>
              <wpml:payloadPositionIndex>${wpml.payloadPositionIndex ?? 0}</wpml:payloadPositionIndex>
            </wpml:actionActuatorFuncParam>
          </wpml:action>
        </wpml:actionGroup>`
  // Grupos de disparo: por omissão um só, a cobrir a rota inteira. Com
  // `triggerRanges` há um por intervalo contíguo de waypoints, escrito no
  // Placemark do waypoint onde começa: entre o fim de um intervalo e o início
  // do seguinte — as ligações longas da serpentina, entre as duas grelhas da
  // dupla grelha ou através de uma concavidade — não se dispara nada.
  const photoGroupBase = gimbalGroup ? 1 : 0
  const ranges = triggerXml
    ? Array.isArray(triggerRanges) && triggerRanges.length > 0
      ? triggerRanges
      : [[0, waypoints.length - 1]]
    : []
  // `sequence` é o único modo de grupo da especificação (common-element.md).
  // Escrevia-se `parallel`, que não existe, e nenhum voo o tinha testado:
  // num M4T (Outubro de 2026) as fotos saíram só nos waypoints — os cantos
  // das faixas —, como se o grupo disparasse ao chegar a cada waypoint do
  // intervalo e não a cada X metros. O id da acção é único dentro do grupo
  // e conta do 0, como a especificação recomenda.
  const photoGroupXml = (gid, [from, to]) => `        <wpml:actionGroup>
          <wpml:actionGroupId>${gid}</wpml:actionGroupId>
          <wpml:actionGroupStartIndex>${from}</wpml:actionGroupStartIndex>
          <wpml:actionGroupEndIndex>${to}</wpml:actionGroupEndIndex>
          <wpml:actionGroupMode>sequence</wpml:actionGroupMode>
          <wpml:actionTrigger>
${triggerXml}
          </wpml:actionTrigger>
          <wpml:action>
            <wpml:actionId>0</wpml:actionId>
            <wpml:actionActuatorFunc>takePhoto</wpml:actionActuatorFunc>
            <wpml:actionActuatorFuncParam>
              <wpml:payloadPositionIndex>${wpml.payloadPositionIndex ?? 0}</wpml:payloadPositionIndex>${lensXml}
              <wpml:useGlobalPayloadLensIndex>0</wpml:useGlobalPayloadLensIndex>
            </wpml:actionActuatorFuncParam>
          </wpml:action>
        </wpml:actionGroup>`
  // grupos globais por waypoint de arranque: o gimbal no 0, cada grupo de
  // disparo no primeiro waypoint do seu intervalo
  const globalGroupsAt = new Map()
  if (gimbalGroup) globalGroupsAt.set(0, [gimbalGroup])
  ranges.forEach((r, k) => {
    const list = globalGroupsAt.get(r[0]) ?? []
    list.push(photoGroupXml(photoGroupBase + k, r))
    globalGroupsAt.set(r[0], list)
  })

  // T4.1: grupos de ações por waypoint, com ids consecutivos a seguir aos
  // grupos globais. Cada grupo dispara em reachPoint no próprio waypoint.
  let nextGroupId = photoGroupBase + ranges.length
  // M7 (revisão): o gimbalRotate por waypoint só sai quando o pitch muda em
  // relação ao ponto anterior (no waypoint 0, ao grupo global): a órbita e a
  // circular repetiam-no em todos os pontos (391 grupos em 30 círculos)
  let lastPitch = gimbalGroup ? gimbalPitch : null
  const payloadIdx = wpml.payloadPositionIndex ?? 0
  const rotateXml = (id, pitch) => `          <wpml:action>
            <wpml:actionId>${id}</wpml:actionId>
            <wpml:actionActuatorFunc>gimbalRotate</wpml:actionActuatorFunc>
            <wpml:actionActuatorFuncParam>
              <wpml:gimbalHeadingYawBase>north</wpml:gimbalHeadingYawBase>
              <wpml:gimbalRotateMode>absoluteAngle</wpml:gimbalRotateMode>
              <wpml:gimbalPitchRotateEnable>1</wpml:gimbalPitchRotateEnable>
              <wpml:gimbalPitchRotateAngle>${pitch}</wpml:gimbalPitchRotateAngle>
              <wpml:gimbalRollRotateEnable>0</wpml:gimbalRollRotateEnable>
              <wpml:gimbalRollRotateAngle>0</wpml:gimbalRollRotateAngle>
              <wpml:gimbalYawRotateEnable>0</wpml:gimbalYawRotateEnable>
              <wpml:gimbalYawRotateAngle>0</wpml:gimbalYawRotateAngle>
              <wpml:gimbalRotateTimeEnable>0</wpml:gimbalRotateTimeEnable>
              <wpml:gimbalRotateTime>0</wpml:gimbalRotateTime>
              <wpml:payloadPositionIndex>${payloadIdx}</wpml:payloadPositionIndex>
            </wpml:actionActuatorFuncParam>
          </wpml:action>`
  const hoverXml = (id, s) => `          <wpml:action>
            <wpml:actionId>${id}</wpml:actionId>
            <wpml:actionActuatorFunc>hover</wpml:actionActuatorFunc>
            <wpml:actionActuatorFuncParam>
              <wpml:hoverTime>${fmtDec(s, 1)}</wpml:hoverTime>
            </wpml:actionActuatorFuncParam>
          </wpml:action>`
  // Accoes de camara conhecidas (common-element.md): takePhoto e o par
  // startRecord/stopRecord da orbita em video. stopRecord so leva a
  // posicao do payload; as outras levam tambem useGlobalPayloadLensIndex.
  const cameraXml = (id, act) => {
    const lens =
      act === 'stopRecord'
        ? ''
        : `${lensXml}
              <wpml:useGlobalPayloadLensIndex>0</wpml:useGlobalPayloadLensIndex>`
    return `          <wpml:action>
            <wpml:actionId>${id}</wpml:actionId>
            <wpml:actionActuatorFunc>${act}</wpml:actionActuatorFunc>
            <wpml:actionActuatorFuncParam>
              <wpml:payloadPositionIndex>${payloadIdx}</wpml:payloadPositionIndex>${lens}
            </wpml:actionActuatorFuncParam>
          </wpml:action>`
  }
  const perWaypointGroup = (i, pw) => {
    const actions = []
    const rotate = (p) => {
      if (pitchOf(p) === lastPitch) return
      lastPitch = pitchOf(p)
      actions.push(rotateXml(actions.length, lastPitch))
    }
    const hover = () => {
      // hover, common-element.md: hoverTime > 0 s, em todas as aeronaves
      if (isNum(pw.hoverS) && pw.hoverS > 0) actions.push(hoverXml(actions.length, pw.hoverS))
    }
    const shots =
      Array.isArray(pw.shots) && pw.shots.length > 0 && (pw.actions ?? []).includes('takePhoto')
        ? pw.shots
        : null
    if (isLidar) {
      // só a espera, que é da aeronave; nada de gimbal nem de câmara
      hover()
    } else if (shots) {
      // Várias inclinações (com paragem): uma foto por inclinação, cada uma
      // com o seu gimbalRotate; a espera depois da primeira rotação, para a
      // primeira foto sair com a aeronave parada
      shots.forEach((p, k) => {
        rotate(p)
        if (k === 0) hover()
        actions.push(cameraXml(actions.length, 'takePhoto'))
      })
    } else {
      // M7 (revisão): o gimbalRotate por waypoint só sai quando o pitch muda;
      // com gimbalEven (vídeo da órbita) a rotação é a uniforme do troço
      if (pw.gimbalPitch != null && pw.gimbalEven !== true) rotate(pw.gimbalPitch)
      // Espera antes do disparo: depois de o gimbal rodar, para a imagem
      // sair com a aeronave e a câmara paradas
      hover()
      // accoes desconhecidas ignoram-se, como antes
      for (const act of pw.actions ?? []) {
        if (act === 'takePhoto' || act === 'startRecord' || act === 'stopRecord')
          actions.push(cameraXml(actions.length, act))
      }
    }
    if (actions.length === 0) return ''
    const gid = nextGroupId
    nextGroupId += 1
    return `        <wpml:actionGroup>
          <wpml:actionGroupId>${gid}</wpml:actionGroupId>
          <wpml:actionGroupStartIndex>${i}</wpml:actionGroupStartIndex>
          <wpml:actionGroupEndIndex>${i}</wpml:actionGroupEndIndex>
          <wpml:actionGroupMode>sequence</wpml:actionGroupMode>
          <wpml:actionTrigger>
            <wpml:actionTriggerType>reachPoint</wpml:actionTriggerType>
          </wpml:actionTrigger>
${actions.join('\n')}
        </wpml:actionGroup>`
  }
  // Rotação uniforme do gimbal no troço i → i+1 até ao ângulo do ponto
  // seguinte (gimbalEvenlyRotate, common-element.md: «rotates the pitch
  // angle of gimbal evenly during the segments of the flight route. The
  // trigger must be betweenAdjacentPoints»): o vídeo da órbita deixa de
  // andar aos solavancos, um gimbalRotate à chegada de cada ponto
  const evenGroup = (i, pw, next) => {
    if (isLidar || pw?.gimbalEven !== true || next?.gimbalPitch == null) return ''
    const gid = nextGroupId
    nextGroupId += 1
    lastPitch = pitchOf(next.gimbalPitch)
    return `        <wpml:actionGroup>
          <wpml:actionGroupId>${gid}</wpml:actionGroupId>
          <wpml:actionGroupStartIndex>${i}</wpml:actionGroupStartIndex>
          <wpml:actionGroupEndIndex>${i + 1}</wpml:actionGroupEndIndex>
          <wpml:actionGroupMode>sequence</wpml:actionGroupMode>
          <wpml:actionTrigger>
            <wpml:actionTriggerType>betweenAdjacentPoints</wpml:actionTriggerType>
          </wpml:actionTrigger>
          <wpml:action>
            <wpml:actionId>0</wpml:actionId>
            <wpml:actionActuatorFunc>gimbalEvenlyRotate</wpml:actionActuatorFunc>
            <wpml:actionActuatorFuncParam>
              <wpml:gimbalPitchRotateAngle>${lastPitch}</wpml:gimbalPitchRotateAngle>
              <wpml:payloadPositionIndex>${payloadIdx}</wpml:payloadPositionIndex>
            </wpml:actionActuatorFuncParam>
          </wpml:action>
        </wpml:actionGroup>`
  }

  // A L3 (#77), como na rota de referência do Pilot 2: no início útil de
  // cada linha, a gravação da nuvem (startRecord na primeira, com a
  // calibração do IMU antes; resumeRecord nas outras), o gimbal fixo e as
  // fotos por intervalo até ao fim útil; no fim útil, a pausa da gravação
  // (stopRecord na última, com a calibração depois), o fim das fotos e o
  // gimbal solto. O gimbal mantém-se a cada intervalo (multipleTiming).
  const pcEndOf = new Map()
  let pcFirst = -1
  let pcLast = -1
  if (pc && Array.isArray(perWaypoint)) {
    let open = null
    perWaypoint.forEach((m, i) => {
      if (m?.pointCloud === 'start') {
        open = i
        if (pcFirst < 0) pcFirst = i
      } else if (m?.pointCloud === 'end' && open != null) {
        pcEndOf.set(open, i)
        pcLast = i
        open = null
      }
    })
    // sem calibração do IMU o Pilot 2 grava de uma vez, do início da primeira
    // linha ao fim da última, com um só grupo de fotos (#150)
    if (!pc.imuCalibration && pcLast > pcFirst) {
      // (com prolongamento, do primeiro ao último waypoint das linhas: nos extremos
      // úteis a aeronave passa sem parar, #156). O contorno das zonas entre a base e
      // as linhas fica de fora
      pcEndOf.clear()
      pcFirst = params.surveyRange?.[0] ?? 0
      pcLast = params.surveyRange?.[1] ?? waypoints.length - 1
      pcEndOf.set(pcFirst, pcLast)
    }
  }
  const pcEnds = new Set(pcEndOf.values())
  // sempre a pique, como o Pilot 2: a faixa e a densidade calculam-se assim
  const pcPitch = pitchOf(-90)
  const pcInterval = pc ? String(params.pointCloudIntervalS ?? pc.shootIntervalS) : ''
  const pcAct = (id, func, body = '') => `          <wpml:action>
            <wpml:actionId>${id}</wpml:actionId>
            <wpml:actionActuatorFunc>${func}</wpml:actionActuatorFunc>${
              body
                ? `
            <wpml:actionActuatorFuncParam>
${body}
            </wpml:actionActuatorFuncParam>`
                : ''
            }
          </wpml:action>`
  const pcP = (k, v) => `              <wpml:${k}>${v}</wpml:${k}>`
  const pcIdx = pcP('payloadPositionIndex', payloadIdx)
  const pcRecord = (op) => [pcP('recordPointCloudOperate', op), pcIdx].join('\n')
  const pcCalibration = (heading, cal = pc.calibration) =>
    [
      pcP('calibrationHeading', heading),
      pcP('calibrationTimes', cal.times),
      pcP('calibrationDistance', cal.distanceM),
    ].join('\n')
  const pcRotate = () =>
    [
      pcP('gimbalHeadingYawBase', 'aircraft'),
      pcP('gimbalRotateMode', 'absoluteAngle'),
      pcP('gimbalPitchRotateEnable', 1),
      pcP('gimbalPitchRotateAngle', pcPitch),
      pcP('gimbalRollRotateEnable', 0),
      pcP('gimbalRollRotateAngle', 0),
      pcP('gimbalYawRotateEnable', 0),
      pcP('gimbalYawRotateAngle', 0),
      pcP('gimbalRotateTimeEnable', 0),
      pcP('gimbalRotateTime', 10),
      pcIdx,
    ].join('\n')
  const pcGroup = (from, to, trigger, funcs) => {
    const gid = nextGroupId
    nextGroupId += 1
    return `        <wpml:actionGroup>
          <wpml:actionGroupId>${gid}</wpml:actionGroupId>
          <wpml:actionGroupStartIndex>${from}</wpml:actionGroupStartIndex>
          <wpml:actionGroupEndIndex>${to}</wpml:actionGroupEndIndex>
          <wpml:actionGroupMode>sequence</wpml:actionGroupMode>
          <wpml:actionTrigger>
${trigger}
          </wpml:actionTrigger>
${funcs.map(([f, body], k) => pcAct(k, f, body)).join('\n')}
        </wpml:actionGroup>`
  }
  const reach = '            <wpml:actionTriggerType>reachPoint</wpml:actionTriggerType>'
  const pointCloudGroups = (i) => {
    if (!pc) return ''
    const out = []
    const end = pcEndOf.get(i)
    if (end != null) {
      const first = i === pcFirst
      out.push(
        pcGroup(i, i, reach, [
          ...(first && pc.imuCalibration ? [['aircraftCalibration', pcCalibration(0)]] : []),
          ['recordPointCloud', pcRecord(first ? 'startRecord' : 'resumeRecord')],
        ]),
        pcGroup(
          i,
          end,
          '            <wpml:actionTriggerType>betweenAdjacentPoints</wpml:actionTriggerType>',
          [
            ['gimbalAngleLock', pcIdx],
            ['gimbalRotate', pcRotate()],
            [
              'startTimeLapse',
              [
                pcIdx,
                pcP('useGlobalPayloadLensIndex', 0),
                pcP('minShootInterval', pcInterval),
              ].join('\n'),
            ],
          ],
        ),
        pcGroup(
          i,
          end,
          `            <wpml:actionTriggerType>multipleTiming</wpml:actionTriggerType>
            <wpml:actionTriggerParam>${pcInterval}</wpml:actionTriggerParam>`,
          [['gimbalRotate', pcRotate()]],
        ),
      )
    }
    // a meio de uma linha longa: só a calibração, sem parar a gravação (#156)
    if (pc.imuCalibration && perWaypoint?.[i]?.pointCloud === 'calibrate')
      out.push(
        pcGroup(i, i, reach, [['aircraftCalibration', pcCalibration(0, PC_LINE_CALIBRATION)]]),
      )
    if (pcEnds.has(i)) {
      const last = i === pcLast
      out.push(
        pcGroup(i, i, reach, [
          ['recordPointCloud', pcRecord(last ? 'stopRecord' : 'pauseRecord')],
          ['stopTimeLapse', pcIdx],
          ...(last && pc.imuCalibration ? [['aircraftCalibration', pcCalibration(1)]] : []),
          ['gimbalAngleUnlock', ''],
        ]),
      )
    }
    return out.join('\n')
  }

  return waypoints.map((_, i) => {
    const pw = perWaypoint?.[i] ?? null
    const pcGroups = pointCloudGroups(i)
    const pwGroup = pw ? perWaypointGroup(i, pw) : ''
    const even = i + 1 < waypoints.length ? evenGroup(i, pw, perWaypoint?.[i + 1]) : ''
    return [...(globalGroupsAt.get(i) ?? []), pcGroups, pwGroup, even].filter(Boolean).join('\n')
  })
}

/**
 * `<wpml:waypointHeadingParam>` de um waypoint: rumo próprio (smoothTransition)
 * ou o da rota. `waypointHeadingAngleEnable` não está nas tabelas da DJI e só
 * vai no waylines (`template: false`): o Pilot 2 escreve-o no waylines (81
 * KMZ do M300, patrulha de um M4T, missão de waypoints de um M4E), mas no
 * template dessa missão do M4E o `waypointHeadingParam` do Placemark sai sem
 * ele — modo, ângulo, ponto de interesse e sentido de rotação.
 */
function headingParamXml(pw, { template = false } = {}) {
  const hasHeading = pw?.heading != null
  const enableXml = template
    ? ''
    : `
          <wpml:waypointHeadingAngleEnable>${hasHeading ? 1 : 0}</wpml:waypointHeadingAngleEnable>`
  return `        <wpml:waypointHeadingParam>
          <wpml:waypointHeadingMode>${hasHeading ? 'smoothTransition' : 'followWayline'}</wpml:waypointHeadingMode>
          <wpml:waypointHeadingAngle>${hasHeading ? ((Math.round(pw.heading) + 540) % 360) - 180 : 0}</wpml:waypointHeadingAngle>
          <wpml:waypointPoiPoint>0.000000,0.000000,0.000000</wpml:waypointPoiPoint>${enableXml}
          <wpml:waypointHeadingPathMode>followBadArc</wpml:waypointHeadingPathMode>
        </wpml:waypointHeadingParam>`
}

/**
 * O que o ficheiro diz da rota: a distância, a duração, a altura de regresso, a de segurança
 * na descolagem e as alturas dos waypoints. É daqui que buildWaylinesWPML escreve, e que o
 * relatório e as fichas lêem: o papel não faz contas suas. (À duração da L3, na área,
 * somam-se as calibrações do IMU.)
 * @param {any} params os de exportWPMLKmz (ou blockExportParams); `durationS`, a duração
 *   prevista (s), a que o painel mostra
 * @returns {{distanceM: number, routeS: number, rthM: number, takeoffM: number,
 *   h1M: number, hminM: number, hmaxM: number}}
 */
export function routeFacts(params) {
  const { waypoints, altitude, speed, durationS = null } = params
  const distanceM = routeLengthM(waypoints)
  // Uma duração de 0 (um plano sem previsão, ou um bloco de tempo nulo)
  // devolvia o 100 % e 00:00 do primeiro voo: só uma duração positiva vai tal
  // qual; o resto cai em distância / velocidade, que só é 0 numa rota de
  // comprimento nulo (a velocidade é > 0 na fronteira, logo nunca NaN).
  const routeS = isNum(durationS) && durationS > 0 ? durationS : distanceM / speed
  const heights = waypoints.map((w) => w[2] ?? altitude)
  return {
    distanceM,
    routeS,
    rthM: rthHeightOf(params),
    takeoffM: params.takeOffSecurityHeightM ?? DEFAULT_TAKEOFF_SECURITY_HEIGHT_M,
    h1M: heights[0],
    hminM: heights.reduce((a, b) => Math.min(a, b), Infinity),
    hmaxM: heights.reduce((a, b) => Math.max(a, b), -Infinity),
  }
}

/**
 * waylines.wpml — a rota executável: waypoints 3D + ações de câmara.
 * O disparo automático usa um actionGroup que cobre toda a rota (ou cada
 * intervalo de `triggerRanges`) com trigger multipleDistance (disparo a
 * cada X metros) ou multipleTiming (a cada X s), em modo `sequence`.
 *
 * Teto de waypoints por wayline (T3.3/R2.3, decisão: NÃO implementar corte):
 * a especificação WPML documenta wpml:index com alcance [0, 65535]
 * (dji-sdk/Cloud-API-Doc, waylines-wpml.md, verificado 2026-08-20) e nenhum
 * limite menor por wayline. O pior caso realista desta app — terrain follow
 * densificado (passo mínimo 40 m, simplificação Douglas-Peucker), teto de
 * segurança de 2500 faixas e blocos cortados por bateria — fica ordens de
 * grandeza abaixo de 65536, pelo que o padrão split_by_waypoint_count do
 * FlyPath não foi portado de propósito. Se um teste real no comando revelar
 * um limite prático menor do Pilot 2, reabrir a tarefa com essa evidência.
 */
export function buildWaylinesWPML(input) {
  const params = withinLegLimit(validateExportParams(input))
  const {
    waypoints,
    altitude,
    speed,
    // T4.1: ações por waypoint — array paralelo a `waypoints` com entradas
    // opcionais { gimbalPitch, heading, actions: ['takePhoto', ...] }.
    // heading fixa o rumo nesse waypoint (waypointHeadingMode
    // smoothTransition); sem entrada, o comportamento global mantém-se
    // byte a byte (followWayline, sem grupos extra). Os grupos de acções
    // (gimbal, disparo por intervalo em `triggerRanges`, acções por
    // waypoint) vêm de buildActionGroups, partilhado com o template.
    perWaypoint = null,
    // T5.1: modo de viragem (ex.: toPointAndPassWithContinuityCurvature
    // para órbitas em voo curvo contínuo); por defeito o comportamento
    // atual de parar em cada waypoint.
    turnMode = 'toPointAndStopWithDiscontinuityCurvature',
    // Distância de amortecimento da viragem (m). Só é escrita quando a
    // especificação a exige — ver turnParams().
    turnDampingDistM = 0,
    // Waypoints que passam sem parar (lista paralela); null = todos param
    passThrough = null,
  } = params
  const turn = turnParams(turnMode, turnDampingDistM)
  const groupsByIndex = buildActionGroups(params)

  const placemarks = waypoints
    .map(([lon, lat, h], i) => {
      const pw = perWaypoint?.[i] ?? null
      const pass = passTurnAt(waypoints, passThrough, i, params.wpml, coordinatedOf(params))
      const groupsXml = groupsByIndex[i]
      return `      <Placemark>
        <Point>
          <coordinates>${fmtCoord(lon)},${fmtCoord(lat)}</coordinates>
        </Point>
        <wpml:index>${i}</wpml:index>
        <wpml:executeHeight>${h ?? altitude}</wpml:executeHeight>
        <wpml:waypointSpeed>${speed}</wpml:waypointSpeed>
${headingParamXml(pw)}
        <wpml:waypointTurnParam>
          <wpml:waypointTurnMode>${pass ? pass.mode : turnMode}</wpml:waypointTurnMode>
          <wpml:waypointTurnDampingDist>${pass ? pass.damping : turn.damping}</wpml:waypointTurnDampingDist>
        </wpml:waypointTurnParam>
        <wpml:useStraightLine>${pass ? 1 : turn.straightLine}</wpml:useStraightLine>${groupsXml ? '\n' + groupsXml : ''}
      </Placemark>`
    })
    .join('\n')

  // O Pilot 2 tira destes dois campos o progresso da rota e o tempo em
  // falta. Sem eles, o primeiro voo real (M3E, 2026-09) mostrou 100 % e
  // 00:00 com a missão na foto 114 de 139. Os 81 KMZ escritos pelo comando
  // trazem-nos aqui, entre waylineId e autoFlightSpeed, e o template.kml
  // nunca (docs/VALIDACAO.md, 5.1). A distância é a 3D, como a do comando.
  const { distanceM, routeS } = routeFacts(params)
  // a L3: as duas calibrações do IMU, que o Pilot 2 conta na duração
  // (só numa rota com os marcadores da gravação: a da área)
  const pc =
    params.sensorType === 'lidar' && params.perWaypoint?.some((m) => m?.pointCloud)
      ? pointCloudOf(params.wpml)
      : null
  const durationOut =
    routeS +
    (pc?.imuCalibration ? CALIBRATIONS_PER_FLIGHT * calibrationS(pc.calibration, speed) : 0)

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2" xmlns:wpml="http://www.dji.com/wpmz/${wpmlVersionOf(params)}">
<Document>
${missionConfigXml(params)}
  <Folder>
    <wpml:templateId>0</wpml:templateId>
    <wpml:executeHeightMode>relativeToStartPoint</wpml:executeHeightMode>
    <wpml:waylineId>0</wpml:waylineId>
    <wpml:distance>${fmtStat(distanceM)}</wpml:distance>
    <wpml:duration>${fmtStat(durationOut)}</wpml:duration>
    <wpml:autoFlightSpeed>${speed}</wpml:autoFlightSpeed>${pc ? startActionGroupXml(params.wpml, clampGimbalPitch(-90, params.wpml.gimbalPitchRange)) : firstPointFocusXml(params)}
${placemarks}
  </Folder>
</Document>
</kml>
`
}

/**
 * Empacota template.kml + waylines.wpml na estrutura oficial DJI:
 *   missao.kmz
 *   └── wpmz/
 *       ├── template.kml
 *       └── waylines.wpml
 */
/** @param {'blob'|'arraybuffer'} [type] formato do JSZip */
async function buildKmz(params, type = 'blob') {
  const zip = new JSZip()
  const wpmz = zip.folder('wpmz')
  wpmz.file(
    'template.kml',
    params.mapping ? buildMappingTemplateKML(params) : buildTemplateKML(params),
  )
  wpmz.file('waylines.wpml', buildWaylinesWPML(params))
  return zip.generateAsync({
    type,
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  })
}

export async function exportWPMLKmz(params) {
  const blob = await buildKmz(params)
  downloadBlob(blob, `${params.name}.kmz`)
}

/**
 * Parâmetros de um bloco: os da missão, com o que é local ao bloco trocado
 * pelo do bloco. O nome é o do bloco quando o traz (`block.name`: os voos
 * da área, `<missao>_area_A-1`), senão `<missao>_bNN` pelo id (órbita por
 * nível, blocos da circular).
 */
export function blockExportParams(params, block) {
  return {
    ...params,
    name: block.name || `${params.name}_b${String(block.id).padStart(2, '0')}`,
    waypoints: block.waypoints,
    // um perWaypoint global indexaria mal as fatias — cada bloco traz o
    // seu (ex.: marcador de gimbal nadir do R2.10), ou nenhum
    perWaypoint: block.perWaypoint ?? null,
    // idem para os intervalos de disparo: indices locais ao bloco
    triggerRanges: block.triggerRanges ?? null,
    // e para a duração: a da missão inteira daria a cada bloco um tempo em
    // falta várias vezes o real; sem a do bloco, distância / velocidade
    durationS: block.durationS ?? null,
    // idem para os pontos de passagem
    passThrough: block.passThrough ?? null,
    // e para o troço do levantamento, entre o trânsito de ida e o de volta
    surveyRange: block.surveyRange ?? null,
    // e para a área de que o Pilot 2 tira as linhas (oblíqua inteligente)
    ...(params.mapping ? { mapping: block.mapping ?? null } : {}),
    // a inclinação do grupo global do waypoint 0, se o bloco tiver a sua (órbita por nível)
    gimbalPitch: block.gimbalPitch ?? params.gimbalPitch,
  }
}

/**
 * ZIP com um KMZ WPML por bloco de voo, pela ordem de `blocks` (a ordem de
 * voo): missao_area_A-1.kmz, missao_area_A-2.kmz, … ou, nos blocos sem
 * nome, missao_b01.kmz, … Cada KMZ é uma missão completa e independente
 * para o DJI Pilot 2 (uma bateria por bloco). Nomes repetidos são recusados
 * (um ficheiro escreveria por cima do outro dentro do ZIP). `folderOf(bloco)`
 * põe cada KMZ numa pasta (os voos por base: base-A/…, base-B/…).
 * @param {any} params
 * @param {any[]} blocks
 * @param {{folderOf?: ((block: any) => string|null)|null}} [opts]
 * @returns {Promise<Blob>}
 */
export async function buildBlocksZip(params, blocks, { folderOf = null } = {}) {
  const master = new JSZip()
  const seen = new Set()
  for (const block of blocks) {
    const p = blockExportParams(params, block)
    // com `folderOf`, cada KMZ vai para a pasta que ela der (ex.: a da base)
    const folder = typeof folderOf === 'function' ? folderOf(block) : null
    const file = folder ? `${folder}/${p.name}.kmz` : `${p.name}.kmz`
    if (seen.has(file)) throw new MissionExportError('duplicate-file-name', file)
    seen.add(file)
    master.file(file, await buildKmz(p, 'arraybuffer'))
  }
  return master.generateAsync({ type: 'blob' })
}

/**
 * ZIP de ficheiros de texto já construídos (o KML por base,
 * src/mission/blocksKml.js): `entries` { path, text } pela ordem dada; um
 * caminho repetido é recusado (`duplicate-file-name`), como em buildBlocksZip.
 * @param {Array<{path: string, text: string}>} entries
 * @returns {Promise<Blob>}
 */
export async function buildFilesZip(entries) {
  const zip = new JSZip()
  const seen = new Set()
  for (const e of entries) {
    if (seen.has(e.path)) throw new MissionExportError('duplicate-file-name', e.path)
    seen.add(e.path)
    zip.file(e.path, e.text)
  }
  return zip.generateAsync({ type: 'blob' })
}

/**
 * Descarrega o ZIP dos blocos como `<zipName>.zip` (por omissão
 * `<missao>_blocos.zip`; os voos da área usam `_voos` e `_base-B`).
 */
export async function exportBlocksZip(params, blocks, zipName = null, opts = {}) {
  const blob = await buildBlocksZip(params, blocks, opts)
  downloadBlob(blob, `${zipName || `${params.name}_blocos`}.zip`)
}
