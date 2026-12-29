/**
 * Com o magnetómetro, «Bateria» divide como «Blocos»: em quadrados cada voo só levava as
 * suas linhas e nada o ligava aos outros. O projecto guarda «Bateria»; os anteriores com
 * voos feitos ficam com os quadrados em que se voaram.
 */
import { describe, expect, it } from 'vitest'
import { DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { flownDecision } from '../../src/mission/flownLoss.js'
import { flightGroups, flightsLinked, lineTable } from '../../src/mission/magnetometer.js'
import { splitOf, switchKind } from '../../src/mission/modeMemory.js'
import { blocksAsBattery, plannedSplit, splitPatch } from '../../src/mission/plannedSplit.js'
import { MOSAIC_VERSION, normalizeProject, serializeProject } from '../../src/mission/project.js'
import { settleDivision } from '../../src/mission/projectMigration.js'
import { campanha, planear, registo } from '../lib/medir-voos-fixos.mjs'

const semFigura = { magCalibration: false, magControlEvery: 5, magOverlapLines: 1 }
const missao = (split, mais = {}) => campanha({ params: semFigura, split, ...mais })
const cortes = ({ m }) => m.blocks.map((b) => b.lines)
const grupos = ({ m }) =>
  flightGroups(lineTable(m.planOk, { blocks: m.blocks, overshootM: m.options.plan.overshootM }))
    .length
/** O ficheiro como uma versão de geração `mosaic` o gravou. */
const ficheiro = (projecto, mosaic = 3) => {
  const { split, ...resto } = JSON.parse(JSON.stringify(projecto))
  return { version: 3, bases: [], ...resto, split: { ...DEFAULT_SPLIT, ...split, mosaic } }
}
const FEITO = { voos: [{ n: 'A-1', fim: '10:00' }] }
const POR_VOAR = { voos: [{ n: 'A-1', previsto: '20' }] }

describe('«Bateria» com o magnetómetro', () => {
  it('dá os voos de «Blocos», num só grupo', async () => {
    const bateria = await planear(missao({ mode: 'battery' }))
    expect(cortes(bateria)).toEqual(cortes(await planear(missao({ mode: 'blocks' }))))
    expect(bateria.m.blocks.length).toBeGreaterThan(1)
    expect(grupos(bateria)).toBe(1)
    // e o operador continua a ver o que escolheu
    expect(bateria.m.split.mode).toBe('battery')
  })

  it('tem a forma e o comprimento automáticos: o que estava guardado não conta', async () => {
    const guardado = {
      ...{ blockShape: 'square', blockLengthAuto: false, blockLengthM: 300 },
      ...{ maxSide: 250, maxSideAuto: false, slackPct: 20 },
    }
    expect(cortes(await planear(missao({ mode: 'battery', ...guardado })))).toEqual(
      cortes(await planear(missao({ mode: 'battery' }))),
    )
  })

  it('não muda nada na câmara, numa grelha importada nem nas outras divisões', () => {
    const s = { ...DEFAULT_SPLIT, mode: 'battery' }
    expect(plannedSplit(s, { lineSurvey: false, gridCells: null })).toBe(s)
    expect(plannedSplit(s, { lineSurvey: true, gridCells: [[]] })).toBe(s)
    for (const mode of ['none', 'area', 'lines', 'blocks', 'tiles']) {
      const o = { ...s, mode }
      expect(plannedSplit(o, { lineSurvey: true, gridCells: null })).toBe(o)
    }
  })
})

describe('o que o cartão da divisão diz', () => {
  const ligados = ({ m }, o = {}) =>
    flightsLinked(m.planOk, m.blocks, {
      sensorType: 'magnetometer',
      mode: (m.splitUsed ?? m.split).mode,
      overshootM: m.options.plan.overshootM,
      ...o,
    })

  it('«ligados entre si» só com os voos num só grupo', async () => {
    const blocos = await planear(missao({ mode: 'blocks' }))
    expect(ligados(blocos)).toBe(true)
    // em células, numa grelha e com outro sensor não se diz
    expect(ligados(blocos, { mode: 'battery' })).toBe(false)
    expect(ligados(blocos, { mode: 'tiles' })).toBe(false)
    expect(ligados(blocos, { grid: true })).toBe(false)
    expect(ligados(blocos, { sensorType: 'camera' })).toBe(false)
    expect(ligados(blocos, { sensorType: 'lidar' })).toBe(false)
    // sem plano, ou com um voo só, não há o que ligar
    expect(ligados({ m: { ...blocos.m, planOk: null } })).toBe(false)
    expect(ligados({ m: { ...blocos.m, blocks: blocos.m.blocks.slice(0, 1) } })).toBe(false)
    expect(ligados({ m: { ...blocos.m, blocks: null } })).toBe(false)
  })

  it('e não com voos soltos, na mesma divisão', async () => {
    const soltos = await planear(
      campanha({
        params: { ...semFigura, magControlEvery: 0, magOverlapLines: 0 },
        split: { mode: 'lines' },
      }),
    )
    expect(soltos.m.blocks.length).toBeGreaterThan(1)
    expect(grupos(soltos)).toBeGreaterThan(1)
    expect(ligados(soltos)).toBe(false)
  })

  it('«Blocos» só é o mesmo que «Bateria» com tudo automático', async () => {
    const o = { lineSurvey: true, gridCells: null }
    const s = { ...DEFAULT_SPLIT, mode: 'battery' }
    for (const mode of ['battery', 'blocks', 'lines', 'none'])
      expect(blocksAsBattery({ ...s, mode }, o)).toBe(true)
    expect(blocksAsBattery({ ...s, blockShape: 'square' }, o)).toBe(false)
    expect(blocksAsBattery({ ...s, blockLengthAuto: false }, o)).toBe(false)
    expect(blocksAsBattery({ ...s, maxSideAuto: false }, o)).toBe(false)
    expect(blocksAsBattery({ ...s, keptCells: true }, o)).toBe(false)
    expect(blocksAsBattery(s, { ...o, gridCells: [[]] })).toBe(false)
    expect(blocksAsBattery(s, { ...o, lineSurvey: false })).toBe(false)
  })
})

describe('um projecto anterior em «Bateria» com o magnetómetro', () => {
  const antigo = ficheiro(missao({ mode: 'battery' }))

  it('com voos feitos fica com os quadrados em que se voou, e reabre com eles', async () => {
    const n = normalizeProject({ ...antigo, checklist: FEITO })
    expect(n.split.keptCells).toBe(true)
    expect(n.divisionNote).toBeUndefined()
    const plano = await planear(n)
    expect(plano.m.mosaic.cells.length).toBe(plano.m.blocks.length)
    expect(grupos(plano)).toBe(plano.m.blocks.length)
    const gravado = JSON.parse(JSON.stringify(serializeProject(n)))
    expect(gravado.split).toMatchObject({ mode: 'battery', mosaic: MOSAIC_VERSION })
    // também sem a checklist à mão
    expect(cortes(await planear(normalizeProject(gravado)))).toEqual(cortes(plano))
  })

  it('sem voos feitos abre com os voos ligados, e diz-se', async () => {
    for (const checklist of [undefined, POR_VOAR]) {
      const n = normalizeProject({ ...antigo, checklist })
      expect(n.split.keptCells).toBeUndefined()
      expect(n.divisionNote).toBe('linked')
      expect(grupos(await planear(n))).toBe(1)
      // gravado, o aviso fica até se dispensar, e a divisão é a mesma
      expect(normalizeProject(JSON.parse(JSON.stringify(serializeProject(n))))).toMatchObject({
        divisionNote: 'linked',
      })
    }
  })

  it('decide com a checklist do browser, para um lado e para o outro', () => {
    const sem = normalizeProject(antigo)
    const com = normalizeProject({ ...antigo, checklist: FEITO })
    expect(settleDivision(sem, FEITO)).toMatchObject({ split: { keptCells: true } })
    expect(settleDivision(sem, FEITO).divisionNote).toBeUndefined()
    // no conflito ficou-se com a daqui, sem voos feitos
    expect(settleDivision(com, null).split.keptCells).toBeUndefined()
    expect(settleDivision(com, null).divisionNote).toBe('linked')
  })

  it('um projecto de agora não se decide outra vez', () => {
    const novo = { ...ficheiro(missao({ mode: 'battery' }), MOSAIC_VERSION), checklist: FEITO }
    const n = settleDivision(normalizeProject(novo), FEITO)
    expect(n.split.keptCells).toBeUndefined()
    expect(n.divisionNote).toBeUndefined()
  })

  it('na câmara, em «Blocos» ou numa grelha importada nada se decide nem se diz', () => {
    const camara = { aircraftId: 'M3E', payloadId: 'M3E_WIDE' }
    const outros = [
      { ...antigo, drone: camara },
      ficheiro(missao({ mode: 'blocks' })),
      { ...antigo, cells: [antigo.ring] },
    ]
    for (const p of outros) {
      const n = normalizeProject({ ...p, checklist: FEITO })
      expect(n.split.keptCells).toBeUndefined()
      expect(n.divisionNote).toBeUndefined()
    }
  })

  it('a que a Geofísica lembra, com voos feitos, também fica', () => {
    const p = {
      ...antigo,
      drone: { aircraftId: 'M3E', payloadId: 'M3E_WIDE' },
      split: { ...antigo.split, mode: 'none' },
      modeMemory: { drone: antigo.drone, params: {}, splitMode: 'battery' },
      checklist: FEITO,
    }
    const n = normalizeProject(p)
    expect(n.modeMemory.keptCells).toBe(true)
    expect(n.split.keptCells).toBeUndefined()
    expect(normalizeProject(serializeProject(n)).modeMemory.keptCells).toBe(true)
    expect(normalizeProject({ ...p, checklist: undefined }).modeMemory.keptCells).toBeUndefined()
  })

  it('«Dividir de novo» diz antes os voos feitos que se perdem', async () => {
    const project = normalizeProject({ ...antigo, checklist: FEITO })
    const plano = await planear(project)
    const rows = registo(plano, plano.rotulos.slice(0, 3))
    const agora = { rows, plan: plano.voos, project, optsFor: () => ({ vlosM: 600 }) }
    const d = flownDecision(agora, { split: { keptCells: undefined } })
    expect(d.total).toBe(3)
    expect(d.lost).toBeGreaterThan(0)
  })
})

describe('mudar de divisão', () => {
  it('sair dos quadrados de antes não os traz de volta com «Bateria»', () => {
    const s = { mode: 'battery', keptCells: true }
    expect(splitPatch(s, { mode: 'blocks' })).toEqual({ mode: 'blocks', keptCells: undefined })
    expect('keptCells' in splitPatch(s, { mode: 'blocks' })).toBe(true)
    // outro campo, ou a mesma divisão, não os tira
    for (const patch of [{ slackPct: 5 }, { mode: 'battery' }])
      expect(splitPatch(s, patch)).toBe(patch)
  })

  it('a Geofísica começa em «Bateria», e a troca de lado leva os quadrados de antes', () => {
    const foto = {
      drone: { aircraftId: 'M400', payloadId: 'P1' },
      ...{ params: {}, splitMode: 'none', terrainFollow: { enabled: false, tolerance: 5 } },
    }
    const la = switchKind(foto, true, null)
    expect(la.next.splitMode).toBe('battery')
    const ca = switchKind({ ...la.next, keptCells: true }, false, la.memory)
    expect(splitOf(ca.next)).toEqual({ mode: 'none', keptCells: undefined })
    expect(splitOf(switchKind(ca.next, true, ca.memory).next)).toEqual({
      ...{ mode: 'battery', keptCells: true },
    })
  })
})
