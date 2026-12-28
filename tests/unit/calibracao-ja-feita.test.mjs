/**
 * O voo só com a figura de calibração não leva linhas do levantamento: outra altura ou outro
 * espaçamento dão o mesmo ficheiro, e o que se voou continua feito. Outra figura, não.
 */
import { beforeAll, describe, expect, test } from 'vitest'
import { matchFlightLog } from '../../src/mission/flownBlock.js'
import {
  campanha as deCampo,
  feitosEm,
  ficheiros,
  planear as planearEm,
  registo,
} from '../lib/medir-voos-fixos.mjs'

const PLANO = { elevationAt: () => 200, resolutionM: 10, bbox: [-9, 38, -6, 41] }
const campanha = (mais = {}) => deCampo({ terrainFollow: { enabled: true, tolerance: 5 }, ...mais })
const planear = (p, terrain = PLANO) => planearEm(p, { vlosM: 600, terrain })

const daFigura = async (plano) => (await ficheiros(plano)).find((v) => v.rotulo === 'A-1').xml
/** O ficheiro sem a hora a que se escreveu. */
const semHora = (xml) => xml.replace(/<wpml:(create|update)Time>\d+<\/wpml:\w+>/g, '')

let antes
beforeAll(async () => {
  const plano = await planear(campanha())
  antes = { plano, xml: semHora(await daFigura(plano)) }
})

describe('o voo de calibração já feito', () => {
  test.each([
    ['a altura', { altitude: 20 }],
    ['o espaçamento', { manualSpacing: 40 }],
  ])('%s: o mesmo ficheiro, continua feito; os do levantamento não', async (_, params) => {
    const plano = await planear(campanha({ params }))
    expect(semHora(await daFigura(plano))).toBe(antes.xml)
    expect(feitosEm(registo(antes.plano, ['A-1', 'B-8']), plano)).toEqual(['A-1'])
  })
  test.each([
    ['a altura da figura', { magCalHeightM: 100 }],
    ['o lado dos quadrados', { magCalSideM: 120 }],
    ['uma altura de voo acima da da figura', { altitude: 130 }],
    ['o rumo das linhas', { angle: 80 }],
  ])('%s: outro ficheiro, por fazer', async (_, params) => {
    const plano = await planear(campanha({ params }))
    expect(semHora(await daFigura(plano))).not.toBe(antes.xml)
    expect(feitosEm(registo(antes.plano, ['A-1']), plano)).toEqual([])
  })
  test('sem o seguimento de terreno a figura voa-se à altura do levantamento: outra é outro voo', async () => {
    const sem = (altitude) =>
      planear(deCampo({ params: { altitude }, terrainFollow: { enabled: false, tolerance: 5 } }))
    const [a, b] = [await sem(15), await sem(20)]
    expect(semHora(await daFigura(a))).not.toBe(semHora(await daFigura(b)))
    expect(feitosEm(registo(a, ['A-1']), b)).toEqual([])
  })
  test('um registo gravado antes compara-se como dantes', async () => {
    const rows = registo(antes.plano, ['A-1']).map((r) => {
      const { figura: _f, ...missao } = r.bloco.missao
      return { ...r, bloco: { ...r.bloco, missao } }
    })
    expect(matchFlightLog(rows, antes.plano.voos).done.size).toBe(1)
    const alto = await planear(campanha({ params: { altitude: 20 } }))
    expect(matchFlightLog(rows, alto.voos).done.size).toBe(0)
  })
})
