/**
 * A gravação automática com dois separadores abertos: o que se escreve leva o número da
 * revisão e a hora (`autosave`), e antes de escrever vê-se se o que lá está é o que este
 * separador deixou. Sem isto, o separador mais antigo escrevia o seu estado, também o
 * velho, por cima do que o outro tinha acabado de mudar.
 *
 * O ficheiro de projecto não leva o campo. Lógica pura, sem React.
 */
import { PROJECT_STORAGE_KEY } from './project.js'

/** @typedef {{raw: string|null, body: string|null, rev: number, at: string|null, name: string}} Saved */

/** O que há gravado, sem o número e a hora; `body` null se não há, ou não se lê. @returns {Saved} */
export function readSaved(/** @type {string|null} */ raw) {
  const none = { raw, body: null, rev: 0, at: null, name: '' }
  if (raw == null) return none
  try {
    const { autosave = null, ...project } = JSON.parse(raw)
    return {
      raw,
      body: JSON.stringify(project),
      rev: Number.isInteger(autosave?.rev) ? autosave.rev : 0,
      at: typeof autosave?.at === 'string' ? autosave.at : null,
      name: typeof project.missionName === 'string' ? project.missionName : '',
    }
  } catch {
    return none
  }
}

/** O texto a gravar: o projecto com a revisão seguinte à que lá está. */
export const stampSaved = (
  /** @type {string} */ body,
  /** @type {number} */ rev,
  /** @type {Date} */ now = new Date(),
) => JSON.stringify({ ...JSON.parse(body), autosave: { rev, at: now.toISOString() } })

/**
 * O que fazer com o estado `body` deste separador.
 * @param {string} body
 * @param {string|null} known o texto que este separador leu ou escreveu da última vez
 * @param {Saved} stored o que há agora
 * @returns {'write'|'same'|'conflict'} `same`: já lá está; `conflict`: outro separador escreveu
 *   outra coisa
 */
export function saveStep(body, known, stored) {
  if (stored.body === body) return 'same'
  // os voos feitos que contam saem do registo, que é dos dois separadores: um deles
  // já os ter visto não é outra coisa escrita
  if (stored.body != null && withoutMarks(stored.body) === withoutMarks(body)) return 'write'
  // apagado (os dados do site limpos): não há revisão nenhuma por cima da qual escrever
  return stored.raw === known || stored.raw == null ? 'write' : 'conflict'
}

const withoutMarks = (/** @type {string} */ body) =>
  JSON.stringify({ ...JSON.parse(body), flownMarks: undefined })

/** As chaves das cópias datadas de projectos que não se leram (rejectedProjectKey). */
export function rejectedCopies() {
  try {
    const at = `${PROJECT_STORAGE_KEY}:recusado:`
    return Object.keys(localStorage).filter((k) => k.startsWith(at))
  } catch {
    return []
  }
}

/** Apaga essas cópias, para dar espaço ao projecto. @param {string[]} keys */
export const dropRejected = (keys) => keys.forEach((k) => localStorage.removeItem(k))
