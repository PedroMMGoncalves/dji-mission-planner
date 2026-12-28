/** Os cenários da persistência: um projecto pequeno com voos, bases e nome, e o que o browser guarda. */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { toLL } from '../fixtures.mjs'
import { OUT } from './ambiente.mjs'
import { projectFile } from './projecto.mjs'

/** 1000 × 600 m em quadrados, com uma base: uns poucos voos, sempre os mesmos. */
export const projectoComVoos = (missionName, extra = {}) => ({
  version: 2,
  missionName,
  drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
  battery: { batteryId: null, usefulMin: 25 },
  params: { altitude: 100, angle: 90, speed: 10, spacingMode: 'manual', manualSpacing: 50 },
  split: { mode: 'tiles', tileSize: 330, tileOrientation: 90, tileOrientationAuto: false },
  ring: [toLL(0, 0), toLL(1000, 0), toLL(1000, 600), toLL(0, 600)],
  areaOrigin: 'draw',
  bases: [{ id: 'b1', label: 'A', point: toLL(500, 300), radiusM: null }],
  ...extra,
})

export function ficheiro(nome, conteudo) {
  const f = join(OUT, nome)
  writeFileSync(f, typeof conteudo === 'string' ? conteudo : JSON.stringify(conteudo))
  return f
}

/** Abre o ficheiro pelo cartão 1. */
export async function abrirProjecto(page, f) {
  await projectFile(page).setInputFiles(f)
}

export const lerChave = (page, k) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), k)

/** Marca os `n` primeiros voos na operação do dia, que abre se for preciso. */
export async function marcarVoos(page, n) {
  const painel = page.getByTestId('day-panel')
  if (!(await painel.count())) {
    await page.getByTestId('day-open').waitFor({ timeout: 30000 })
    await page.getByTestId('day-open').click()
    await painel.waitFor({ timeout: 5000 })
  }
  for (let i = 0; i < n; i += 1) {
    await painel.getByTestId('day-mark-next').click()
    await page.waitForTimeout(250)
  }
}
/** Quantos voos o painel do dia dá por feitos. */
export const voosFeitos = async (page) => {
  await page.getByTestId('day-open').waitFor({ timeout: 30000 })
  await page.getByTestId('day-open').click()
  await page.getByTestId('day-panel').waitFor({ timeout: 5000 })
  return page.locator('[data-testid="day-row"][data-done="true"]').count()
}
export const abrirChecklist = async (page) => {
  await page.getByRole('button', { name: /Checklist de campo|Field checklist/ }).click()
  await page.locator('.chk-root').waitFor({ timeout: 5000 })
}
export const voltarAoPlaneador = async (page) => {
  await page.getByRole('button', { name: /Voltar ao planeador|Back to planner/ }).click()
  await page.getByTestId('card-missao').waitFor({ state: 'attached', timeout: 10000 })
}
