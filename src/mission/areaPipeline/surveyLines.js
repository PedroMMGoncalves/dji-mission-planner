/**
 * As linhas do levantamento de cada voo, sem as da calibração nem as de controlo. Lógica pura.
 */

/**
 * Em que linha de cada voo começa o controlo. Os voos que cortam as linhas de controlo
 * trazem-no (`controlFrom`); os da divisão por área e o das linhas a seguir ao voo de
 * calibração, em «Voo único», são o plano cortado por ordem, e conta-se a partir dele.
 * @param {any} plan
 * @param {any[]|null} blocks
 * @returns {{of: Map<number, number>, across: boolean}} `across`: contado do plano, com o
 *   controlo talvez noutro voo do que as linhas que cruza
 */
export function controlStarts(plan, blocks) {
  /** @type {Map<number, number>} */
  const of = new Map()
  const flown = blocks ?? []
  for (const b of flown) if (Number.isInteger(b.controlFrom)) of.set(b.id, b.controlFrom)
  const n = flown.reduce((sum, b) => sum + b.lines.length, 0)
  const across = of.size === 0 && Number.isInteger(plan?.tieStartLine) && n === plan.lines.length
  let at = 0
  for (const b of across ? flown : []) {
    of.set(b.id, Math.min(b.lines.length, Math.max(0, plan.tieStartLine - at)))
    at += b.lines.length
  }
  return { of, across }
}

/**
 * As linhas de cada voo de que se diz o rumo: as do levantamento. Um voo só de controlo, ou só
 * da figura de calibração, fica com as que tem.
 * @param {any} plan
 * @param {any[]|null} blocks null com um voo só, que é o plano
 * @returns {Map<number|string|null, number[][][]>} por voo; com um voo só, em `null`
 */
export function surveyLinesByFlight(plan, blocks) {
  const { of } = controlStarts(plan, blocks)
  const flights = blocks ?? [{ id: null, lines: plan?.lines ?? [] }]
  if (!blocks && Number.isInteger(plan?.tieStartLine)) of.set(null, plan.tieStartLine)
  return new Map(
    flights.map((b, i) => {
      const own = b.lines.slice(i === 0 ? (plan?.calLines ?? 0) : 0, of.get(b.id) ?? b.lines.length)
      return [b.id, own.length ? own : b.lines]
    }),
  )
}
