/**
 * Os passos do guia «Primeiros passos» (#162), da página vazia ao ficheiro
 * exportado: recebe o estado da missão e devolve cada passo com o visto, o
 * que falta nele (`note`, o fim da chave do texto) e o passo actual. Um
 * visto diz sempre o que está na missão, nunca o que se supõe feito: apagar
 * a área ou mudar a altura tira-o. A Geofísica (magnetómetro) tem o
 * objectivo e a calibração no lugar dos parâmetros de voo; a Face, a Órbita,
 * o Corredor e o Circular têm os seus passos (#167). Um valor por omissão que
 * só o operador pode saber se serve (o lado do voo, o alvo a 0 m, descolar à
 * cota do alvo) fica por fazer, com a nota `confirm`, até ele o confirmar.
 * Lógica pura.
 */
import { magAssessment } from './magnetometer.js'

/**
 * @typedef {'area'|'terrain'|'parameters'|'objective'|'calibration'|'base'|'export'
 *   |'foot'|'faceParams'|'clearance'|'takeoff'|'poi'|'orbitParams'|'axis'|'circles'} StepKey
 * @typedef {{key: StepKey, text: string, done: boolean, optional: boolean, current: boolean,
 *   note: string, vars: Record<string, any>}} GuideStep `text`: onde se procuram os
 *   textos (`guide.<text>.<nota>`) antes dos do passo, quando o modo os diz de outra maneira
 *
 * @typedef {object} GuideState
 * @property {'area'|'face'|'orbit'|'corridor'|'circular'} [mode] o separador ('area' por omissão)
 * @property {boolean} [magnetic] levantamento com o magnetómetro
 * @property {boolean} hasRing há a geometria do modo: o contorno, o pé da face, o POI ou o eixo
 * @property {boolean} ringValid e é válida (o contorno não se cruza)
 * @property {string} terrainStatus 'idle' | 'loading' | 'ready' | 'error'
 * @property {boolean} [terrainCovers] o relevo carregado cobre a área, a faixa ou os círculos
 * @property {boolean} [terrainFollow] o seguimento de terreno está ligado
 * @property {boolean} planOk há plano calculado, sem erro
 * @property {string|null} [planError] o erro do plano (Circular)
 * @property {number} [circles] quantos círculos a área pede
 * @property {number} [maxCircles] e quantos pode ter
 * @property {boolean} [cameraOk] o sensor é uma câmara (Face)
 * @property {boolean} [localTerrain] há um relevo local importado (Face)
 * @property {boolean|null} [clearanceOk] a folga medida nele; null se não cobre a face
 * @property {{mode: string, base?: any, error?: string}|null} [takeoff] a descolagem
 *   (takeoffReference, na Face e na Órbita)
 * @property {Record<string, any>} params os parâmetros de voo em uso
 * @property {number} bases quantas bases estão marcadas
 * @property {number} blockers quantos bloqueios tem o preflight
 * @property {boolean} exported a missão, como está agora, já foi exportada
 * @property {ReadonlyArray<string>} [skipped] passos opcionais que o operador saltou
 * @property {ReadonlyArray<string>} [confirmed] passos cujo valor por omissão ele confirmou
 */

const step = (key, done, note, vars = {}, optional = false) => ({
  key,
  text: key,
  done,
  optional,
  current: false,
  note: done && note === 'todo' ? 'done' : note,
  vars,
})

function terrainStep(s, hasArea) {
  // o levantamento magnético só se exporta com o seguimento de terreno
  const follow = !s.magnetic || s.terrainFollow
  const covers = hasArea && s.terrainStatus === 'ready' && s.terrainCovers
  let note = 'todo'
  if (hasArea && !covers) {
    if (s.terrainStatus === 'loading') note = 'loading'
    else if (s.terrainStatus === 'error') note = 'failed'
    else if (s.terrainStatus === 'ready') note = 'outside'
  } else if (covers && !follow) note = 'follow'
  return step('terrain', covers && follow, note)
}

/** Altura e espaçamento que servem o objectivo escolhido (Reid, 1980). */
function objectiveStep(s, hasArea) {
  const { altitude, manualSpacing, magObjective } = s.params
  const fit = magAssessment({ altitudeM: altitude, spacingM: manualSpacing })
  const suits = Boolean(fit?.[magObjective])
  return step('objective', hasArea && suits, hasArea && !suits ? 'unfit' : 'todo', {
    h: altitude,
    s: manualSpacing,
    objective: magObjective,
  })
}

function calibrationStep(s, hasArea) {
  const { magCalibration: on, magCalPlaced: placed } = s.params
  return step(
    'calibration',
    hasArea && Boolean(!on || placed),
    hasArea && !on ? 'off' : 'todo',
    {},
    true,
  )
}

function exportStep(s, hasArea) {
  const n = s.blockers
  // com bloqueios não há nada pronto, mesmo que já se tenha exportado
  if (n > 0) return step('export', false, hasArea ? 'blocked' : 'todo', { n })
  const ready = hasArea && s.planOk
  return step('export', ready && s.exported, ready && !s.exported ? 'ready' : 'todo', { n })
}

/** Um passo com os textos de um modo. */
const saying = (text, s) => ({ ...s, text })

const baseStep = (s) => step('base', s.bases > 0, 'todo', { n: s.bases }, true)
const areaStep = (s, has) => step('area', has, s.hasRing && !s.ringValid ? 'invalid' : 'todo')
const parametersStep = (s, has) =>
  step('parameters', has && s.planOk, has && !s.planOk ? 'failed' : 'todo')
const isConfirmed = (s, key) => (s.confirmed ?? []).includes(key)

/** O lado do voo não se adivinha: depende do sentido em que se desenhou. */
function faceParamsStep(s, has) {
  const { side, heightM, standoffM } = s.params
  let note = 'todo'
  if (has && !s.cameraOk) note = 'camera'
  else if (has && !s.planOk) note = 'failed'
  else if (has && !isConfirmed(s, 'faceParams')) note = 'confirm'
  return step('faceParams', has && note === 'todo', note, { side, h: heightM, s: standoffM })
}

/** A folga só se mede contra um relevo local; curta de mais, não se salta. */
function clearanceStep(s, has) {
  let note = 'todo'
  if (has && s.planOk) {
    if (s.terrainStatus === 'loading') note = 'loading'
    else if (s.terrainStatus === 'error') note = 'failed'
    else if (s.localTerrain && s.clearanceOk == null) note = 'outside'
    else if (s.localTerrain && !s.clearanceOk) note = 'short'
  }
  const done = has && s.planOk && Boolean(s.localTerrain) && note === 'todo'
  return step('clearance', done, note, { min: s.params.minClearanceM }, note !== 'short')
}

/**
 * A descolagem: numa base, com as alturas convertidas, ou à cota do pé da
 * face ou do chão do POI, o valor por omissão, que se confirma.
 */
function takeoffStep(s, has) {
  const ref = s.takeoff
  let note = 'todo'
  if (has && s.planOk) {
    if (ref?.error) note = s.terrainStatus === 'loading' ? 'loading' : 'failed'
    else if (ref?.mode === 'base') note = 'onBase'
    else if (!isConfirmed(s, 'takeoff')) note = 'confirm'
  }
  const done = has && s.planOk && (note === 'onBase' || note === 'todo')
  return step('takeoff', done, note, { b: ref?.base?.label ?? '' })
}

/** A câmara aponta à altura do alvo; com várias inclinações, essa altura não conta. */
function orbitParamsStep(s, has) {
  const { poiHeightM, radiusM, levelCount, levelStartM, capture } = s.params
  let note = 'todo'
  if (has && !s.planOk) note = 'failed'
  else if (has && poiHeightM === 0 && capture !== 'multi' && !isConfirmed(s, 'orbitParams'))
    note = 'confirm'
  const vars = { h: poiHeightM, r: radiusM, n: levelCount, h0: levelStartM }
  return step('orbitParams', has && note === 'todo', note, vars)
}

function circlesStep(s, has) {
  let note = 'todo'
  if (has && !s.planOk) note = s.planError === 'too-many-circles' ? 'tooMany' : 'failed'
  return step('circles', has && s.planOk, note, { n: s.circles, max: s.maxCircles })
}

/** Os passos de cada modo, pela ordem do trabalho; `has`: a geometria está lá e é válida. */
const STEPS = {
  area: (s, has) => [
    areaStep(s, has),
    terrainStep(s, has),
    ...(s.magnetic ? [objectiveStep(s, has), calibrationStep(s, has)] : [parametersStep(s, has)]),
    baseStep(s),
  ],
  face: (s, has) => [
    step('foot', has, 'todo'),
    faceParamsStep(s, has),
    clearanceStep(s, has),
    saying('takeoffFace', takeoffStep(s, has)),
  ],
  orbit: (s, has) => [
    step('poi', has, 'todo'),
    orbitParamsStep(s, has),
    saying('takeoffOrbit', takeoffStep(s, has)),
  ],
  corridor: (s, has) => [
    step('axis', has, 'todo'),
    saying('terrainCorridor', terrainStep(s, has)),
    saying('parametersCorridor', parametersStep(s, has)),
    saying('baseCorridor', baseStep(s)),
  ],
  circular: (s, has) => [
    saying('areaCircular', areaStep(s, has)),
    saying('terrainCircular', terrainStep(s, has)),
    circlesStep(s, has),
    saying('baseCircular', baseStep(s)),
  ],
}

/**
 * Os passos e o actual: o primeiro por fazer, sem os opcionais saltados. Os
 * opcionais não prendem os seguintes, e com a missão exportada o guia
 * acaba, mesmo que um deles tenha ficado por fazer (`current` null).
 * @param {GuideState} s
 * @returns {{steps: GuideStep[], current: GuideStep|null, n: number, total: number, finished: boolean}}
 *   `n`: o número do passo actual (o total, quando acabou)
 */
export function missionGuide(s) {
  const hasArea = s.hasRing && s.ringValid
  const steps = [...STEPS[s.mode ?? 'area'](s, hasArea), exportStep(s, hasArea)]
  const finished = steps[steps.length - 1].done
  const skipped = s.skipped ?? []
  const at = finished
    ? -1
    : steps.findIndex((x) => !x.done && !(x.optional && skipped.includes(x.key)))
  if (at >= 0) steps[at].current = true
  return {
    steps,
    current: at >= 0 ? steps[at] : null,
    n: at >= 0 ? at + 1 : steps.length,
    total: steps.length,
    finished,
  }
}
