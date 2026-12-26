// As ligações entre linhas e o que delas fica fora da área.
import * as turf from '@turf/turf'
import { shortDistM } from './distance.js'
import { insideTester } from './polygon.js'

/**
 * O troço de uma linha entre o primeiro e o último ponto dentro da área: sem o
 * prolongamento das pontas, nem o que uma linha de controlo passa do contorno.
 */
export function insidePart(seg, inside) {
  const [a, b] = [seg[0], seg[seg.length - 1]]
  const n = Math.max(1, Math.ceil(shortDistM(a, b)))
  const at = (k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]
  let [i, j] = [0, n]
  while (i < n && !inside(...at(i))) i++
  while (j > i && !inside(...at(j))) j--
  return i < j ? [at(i), at(j)] : [a, b]
}

/**
 * Os metros que as ligações entre linhas seguidas fazem fora da área. Contam-se
 * entre os troços de dentro (insidePart): numa área convexa são sempre zero.
 * @param {number[][][]} lines
 * @param {(x: number, y: number) => boolean} inside
 */
export function linksOutsideM(lines, inside) {
  const STEP_M = 5
  let out = 0
  for (let i = 1; i < lines.length; i++) {
    const a = insidePart(lines[i - 1], inside)[1]
    const b = insidePart(lines[i], inside)[0]
    const len = shortDistM(a, b)
    const n = Math.max(2, Math.ceil(len / STEP_M))
    let far = 0
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n
      if (!inside(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) far++
    }
    out += (far / n) * len
  }
  return out
}

/** Dentro da área, com a folga de 1 m das ligações ao longo do contorno. */
export const nearArea = (area) => insideTester(turf.buffer(area, 1, { units: 'meters' }) ?? area)

/** Uma ligação que poupa menos do que isto fora da área não vale outra rota (m). */
export const MIN_INSIDE_GAIN_M = 1

/** Os metros que as ligações de uma célula fazem fora dela. */
export const cellLinksOutsideM = (plan) => linksOutsideM(plan.lines, nearArea(plan.area))
