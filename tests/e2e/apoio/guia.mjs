/** Os «Primeiros passos»: ler o guia e esperar por um passo. */
/** O guia: o passo actual e, de cada passo, o visto e a nota (a lista aberta). */
export async function lerGuia(page) {
  const abrir = page.getByTestId('first-steps-expand')
  const fechado =
    (await abrir.count()) > 0 && (await abrir.getAttribute('aria-expanded')) !== 'true'
  if (fechado) await abrir.click()
  const passos = await page
    .getByTestId('first-steps')
    .locator('li[data-step]')
    .evaluateAll((ls) =>
      ls.map((l) => ({
        passo: l.dataset.step,
        feito: l.dataset.done === 'true',
        nota: l.dataset.note,
        actual: l.getAttribute('aria-current') === 'step',
      })),
    )
  if (fechado) await abrir.click()
  return {
    passos,
    actual: passos.find((p) => p.actual)?.passo ?? null,
    feitos: passos.filter((p) => p.feito).map((p) => p.passo),
    nota: (k) => passos.find((p) => p.passo === k)?.nota,
    txt: passos.map((p) => `${p.passo}${p.feito ? ' ✓' : ` (${p.nota})`}`).join(', '),
  }
}
/** Espera que o passo actual, na linha compacta, seja `passo` ('finished' no fim). */
export const esperaPasso = (page, passo) =>
  page
    .locator(`[data-testid="first-steps-line"][data-step="${passo}"]`)
    .waitFor({ state: 'visible', timeout: 40000 })

/** Sobreposição de duas caixas do ecrã (px de lado), 0 sem ela. */
export const sobrepoe = (a, b) =>
  a && b
    ? Math.min(
        Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)),
        Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)),
      )
    : 0
