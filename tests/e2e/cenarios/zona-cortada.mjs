import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { zonesReady } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportKmz } from '../apoio/exportar.mjs'
import { exportReady } from '../apoio/pagina.mjs'
import { abrirNoPainel } from '../apoio/painel.mjs'
import { BASE_A, comProjecto, savedProject } from '../apoio/projecto.mjs'
import { distanciaAZona, voosDoKmz } from '../apoio/zonas.mjs'
import { toLL, toM } from '../fixtures.mjs'

// Uma zona a atravessar o contorno, «Não levantar» e outra vez «Não sobrevoar»: o KMZ
// respeita a distância à zona inteira, e não só ao pedaço de dentro.

scenario('zona-cortada-volta-inteira', async () => {
  // atravessa o lado de baixo da área (y = 150), entre a base e as linhas
  const ZONA = [
    [900, 60],
    [1150, 60],
    [1150, 260],
    [900, 260],
  ]
  const base = { ...BASE_A, point: toLL(1025, -60) }
  const { page, errors } = await comProjecto(
    { area: fx.rect },
    {
      drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
      terrainFollow: { enabled: true },
      split: { mode: 'battery', outsideZones: [ZONA.map((p) => toLL(...p))] },
      bases: [base],
    },
  )
  const tipo = (nome) =>
    page.getByTestId('zone-kind-1').getByRole('button', { name: nome, exact: true })
  const nota = async () => (await page.getByTestId('zone-note').innerText()).trim()
  const gravado = async () => {
    await page.waitForTimeout(1300)
    return savedProject(page)
  }
  await abrirNoPainel(page, 'area')
  await tipo('Não levantar').click()
  const cortada = await gravado()
  const dito = await nota()
  check(
    'zona cortada: «Não levantar» fica com o pedaço de dentro e guarda a forma inteira',
    cortada.holes.length === 1 &&
      Math.min(...cortada.holes[0].map((p) => toM(...p)[1])) > 150 &&
      cortada.split.cutZones.length === 1 &&
      /volta com a forma inteira/.test(dito),
    dito,
  )
  // recarregar: a forma inteira vem do projecto gravado
  await page.reload({ waitUntil: 'domcontentloaded' })
  await abrirNoPainel(page, 'area')
  await tipo('Não sobrevoar').click()
  const inteira = await gravado()
  const agora = await nota()
  check(
    'zona cortada: «Não sobrevoar» traz a forma inteira, e a mensagem di-lo',
    inteira.holes.length === 0 &&
      inteira.split.outsideZones.length === 1 &&
      Math.abs(Math.min(...inteira.split.outsideZones[0].map((p) => toM(...p)[1])) - 60) < 0.1 &&
      /^Z1: «Não sobrevoar»/.test(agora),
    agora,
  )
  await zonesReady(page)
  await exportReady(page)
  const voos = await voosDoKmz(await exportKmz(page, join(OUT, 'zona-cortada.zip')))
  const B = toM(...base.point)
  const perto = Math.min(...voos.map((r) => distanciaAZona([B, ...r, B], ZONA)))
  check(
    'zona cortada: nos KMZ, da base à base, ninguém passa a menos de 10 m da zona inteira',
    voos.length > 0 && perto >= 10 - 0.05,
    `${perto.toFixed(2)} m, ${voos.length} voos`,
  )
  check('zona cortada: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
