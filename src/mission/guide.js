/**
 * Os passos do guia «Primeiros passos» (#162), da página vazia ao ficheiro
 * exportado: recebe o estado da missão e devolve cada passo com o visto, o
 * que falta nele (`note`, o fim da chave do texto) e o passo actual. Um
 * visto diz sempre o que está na missão, nunca o que se supõe feito: apagar
 * a área ou mudar a altura tira-o. A Geofísica (magnetómetro) tem o
 * objectivo e a calibração no lugar dos parâmetros de voo. Lógica pura.
 */
import { magAssessment } from './magnetometer.js'

/**
 * @typedef {'area'|'terrain'|'parameters'|'objective'|'calibration'|'base'|'export'} StepKey
 * @typedef {{key: StepKey, done: boolean, optional: boolean, current: boolean,
 *   note: string, vars: Record<string, any>}} GuideStep
 *
 * @typedef {object} GuideState
 * @property {boolean} magnetic levantamento com o magnetómetro
 * @property {boolean} hasRing há um contorno
 * @property {boolean} ringValid e é um polígono válido
 * @property {string} terrainStatus 'idle' | 'loading' | 'ready' | 'error'
 * @property {boolean} terrainCovers o relevo carregado cobre a área
 * @property {boolean} terrainFollow o seguimento de terreno está ligado
 * @property {boolean} planOk há plano calculado, sem erro
 * @property {Record<string, any>} params os parâmetros de voo em uso
 * @property {number} bases quantas bases estão marcadas
 * @property {number} blockers quantos bloqueios tem o preflight
 * @property {boolean} exported a missão, como está agora, já foi exportada
 * @property {ReadonlyArray<string>} [skipped] passos opcionais que o operador saltou
 */

const step = (key, done, note, vars = {}, optional = false) => ({
  key,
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
  const steps = [
    step('area', hasArea, s.hasRing && !s.ringValid ? 'invalid' : 'todo'),
    terrainStep(s, hasArea),
    ...(s.magnetic
      ? [objectiveStep(s, hasArea), calibrationStep(s, hasArea)]
      : [step('parameters', hasArea && s.planOk, hasArea && !s.planOk ? 'failed' : 'todo')]),
    step('base', s.bases > 0, 'todo', { n: s.bases }, true),
    exportStep(s, hasArea),
  ]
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
