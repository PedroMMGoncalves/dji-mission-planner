/**
 * Linhas nos dois sentidos com a missão em células: «Bateria», «Quadrícula» e uma grelha
 * importada. As duas linhas ao contrário vão à cabeça do primeiro voo do levantamento.
 */
import { describe, expect, it } from 'vitest'
import { lineTable, reciprocalState, withReciprocal } from '../../src/mission/magnetometer.js'
import { flightBatteryS } from '../../src/mission/batteryUse.js'
import { magnetometerInput } from '../../src/mission/areaPipeline/preflightInput.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { missao } from '../lib/calibracao-em-celulas.mjs'
import { campanha, ficheiros, P, planear, quadrado } from '../lib/medir-voos-fixos.mjs'

const CASOS = [
  ['Bateria', 'battery', {}],
  ['Quadrícula', 'tiles', {}],
  ['grelha importada', 'none', { grelha: true }],
]
/** A mesma missão com e sem a opção; `cal`: também com a figura de calibração. */
async function par(semente, modo, { cal = false, ...o } = {}) {
  const { com, sem, opts } = missao(semente, modo, o)
  const p = cal ? com : sem
  const com2 = { ...p, params: { ...p.params, magReciprocal: true } }
  return { on: await planear(com2, opts), off: await planear(p, opts) }
}
const tabela = ({ m, rotulos }) =>
  lineTable(m.planOk, {
    blocks: m.blocks,
    overshootM: m.params.overshoot,
    flightLabels: Object.fromEntries(m.blocks.map((b, i) => [b.id, rotulos[i]])),
  })
/** O índice do voo que leva as linhas ao contrário. */
const levam = (p) => p.m.blocks.map((b, i) => (b.reciprocalLines ? i : -1)).filter((i) => i >= 0)
/** O preflight da missão, com a disposição das bases. */
const preflight = ({ m, layout }, batteryMin = 28) => {
  const labels = Object.fromEntries(m.blocks.map((b) => [b.id, layout.byBlock[b.id].flightLabel]))
  const magnetometer = magnetometerInput({
    ...{ sensorType: m.sensor.type, params: m.params, speed: m.speed, spacingM: m.spacingM },
    ...{ plan: m.planOk, blocks: m.blocks, terrainResult: m.terrainResult, toleranceM: 5 },
    ...{ ring: m.ring, splitMode: m.splitUsed.mode, labels },
  })
  return preflightArea({
    ...{ plan: m.planOk, blocks: m.blocks, magnetometer, baseLayout: layout },
    ...{ batteryMin, reservePct: m.split.reservePct, speed: m.speed },
    flightOverheadS: m.options.overheadS,
  })
}

describe('linhas nos dois sentidos em células', () => {
  for (const [nome, modo, o] of CASOS)
    for (const cal of [false, true])
      it(`${nome}${cal ? ', com calibração' : ''}: à cabeça de um voo do levantamento, com as originais`, async () => {
        let vistas = 0
        for (let s = 0; s < 6; s++) {
          const { on, off } = await par(s, modo, { ...o, cal })
          if (!(on.m.blocks?.length > 1)) continue
          const rows = tabela(on)
          const back = rows.filter((r) => r.type === 'reciprocal')
          expect(back).toHaveLength(2)
          vistas++
          expect(new Set(back.map((r) => r.flight)).size).toBe(1)
          const voo = rows.filter((r) => r.flight === back[0].flight)
          // as duas primeiras do voo, e nenhuma é da figura
          expect(voo.slice(0, 2)).toEqual(back)
          expect(voo.some((r) => r.type === 'calibration')).toBe(false)
          for (const b of back) {
            const igual = voo.filter((r) => r.type === 'line' && r.planLine === b.planLine)
            expect(igual).toHaveLength(1)
            expect(igual[0].startLon).toBeCloseTo(b.endLon, 9)
            expect(igual[0].endLat).toBeCloseTo(b.startLat, 9)
          }
          expect(reciprocalState(on.m.planOk, rows)).toBeNull()
          // o resto da tabela é o mesmo
          const resto = (r) => [r.type, r.flight, r.startLon, r.startLat, r.endLon, r.endLat]
          expect(rows.filter((r) => r.type !== 'reciprocal').map(resto)).toEqual(
            tabela(off).map(resto),
          )
          // e os outros voos não mudam um ponto no KMZ
          const [a, b] = [await ficheiros(on), await ficheiros(off)]
          expect(a.map((v) => v.nome)).toEqual(b.map((v) => v.nome))
          const mudam = a.filter((v, i) => v.xml !== b[i].xml)
          expect(mudam.map((v) => v.rotulo)).toEqual([back[0].flight])
        }
        expect(vistas).toBeGreaterThan(3)
      }, 60000)

  it('com bases e calibração, é o voo do levantamento que se segue à figura', async () => {
    let n = 0
    for (let s = 0; s < 12; s++) {
      const { on } = await par(s, 'battery', { cal: true })
      const [i] = levam(on)
      const ordem = on.layout.order.filter(
        (id) => !on.m.blocks.find((b) => b.id === id).calibrationOnly,
      )
      const primeiro = on.m.blocks.find((b) => b.id === ordem[0])
      // (salta-se quando não cabe, ou não tem três linhas)
      if (primeiro.reciprocalLines) n++
      expect(i).toBeGreaterThanOrEqual(0)
    }
    expect(n).toBeGreaterThan(9)
  }, 60000)

  it('em «Bateria» o voo cabe no tempo útil: se o primeiro não tem folga, vai noutro', async () => {
    let noutro = 0
    for (let s = 0; s < 40; s++) {
      const { sem, opts } = missao(s, 'battery')
      const p = {
        ...sem,
        battery: { usefulMin: 14 + (s % 5) * 6 },
        params: { ...sem.params, magReciprocal: true, manualSpacing: [25, 50, 100][s % 3] },
      }
      const on = await planear(p, { vlosM: 1500 })
      if (!(on.m.blocks?.length > 1)) continue
      const [i] = levam(on)
      const b = on.m.blocks[i]
      if (b.id !== on.layout.order[0]) noutro++
      if (opts.terrain) continue
      expect(flightBatteryS(b, on.layout.byBlock[b.id])).toBeLessThanOrEqual(
        p.battery.usefulMin * 60 * (1 - (on.m.split.reservePct ?? 0) / 100) + 1,
      )
    }
    expect(noutro).toBeGreaterThan(0)
  }, 120000)

  it('o preflight diz que voo as leva', async () => {
    const { on, off } = await par(1, 'battery')
    const item = preflight(on).find((i) => i.code === 'mag-reciprocal-flight')
    expect(item?.params.flight).toBe(on.rotulos[levam(on)[0]])
    const codigos = (p) => preflight(p).map((i) => i.code)
    expect(codigos(on)).not.toContain('mag-reciprocal-missing')
    expect(codigos(off)).not.toContain('mag-reciprocal-flight')
  })

  it('na quadrícula, o voo que não cabe na bateria é dito', async () => {
    const p = campanha({
      campo: [
        [0, 0],
        [800, 0],
        [800, 800],
        [0, 800],
      ],
      params: { magCalibration: false, magReciprocal: true, manualSpacing: 40 },
      split: { mode: 'tiles', tileSize: 400 },
    })
    const minutos = (m) => ({ ...p, battery: { usefulMin: m } })
    const folga = await planear(minutos(40))
    const b = folga.m.blocks[levam(folga)[0]]
    const s = flightBatteryS(b, folga.layout.byBlock[b.id])
    const avisos = (q, m) => preflight(q, m).filter((i) => i.code === 'battery-block-base')
    expect(avisos(folga, 40)).toEqual([])
    const min = s / 60 - 0.5
    const justa = await planear(minutos(min))
    expect(levam(justa)).toEqual(levam(folga))
    expect(avisos(justa, min).map((i) => i.params.id)).toContain(b.id)
  })
})

describe('a célula que leva as linhas ao contrário', () => {
  const tempo = { speed: 10, lineChangeS: 40 }
  const linha = (y, para = 1) => {
    const l = [P([0, y]), P([300, y])]
    return para > 0 ? l : l.reverse()
  }
  const celula = (linhas, y0 = 0) => ({
    lines: linhas,
    waypoints: linhas.flat(),
    area: { type: 'Feature', properties: {}, geometry: poly(quadrado(-10, y0 - 10, 320, 400)) },
    stats: { lineCount: linhas.length, waypointCount: 2 * linhas.length, totalLineLengthM: 0 },
  })
  const poly = (r) => ({ type: 'Polygon', coordinates: [[...r, r[0]].map(P)] })
  const plano = (celulas) => ({
    lines: celulas.flatMap((c) => c.lines),
    waypoints: celulas.flatMap((c) => c.waypoints),
    cellPlans: celulas,
    stats: { lineCount: 0, waypointCount: 0, totalLineLengthM: 0, pathLengthM: 0, flightTimeS: 0 },
  })
  const boa = (y) => celula([linha(y), linha(y + 50, -1), linha(y + 100)], y)
  const curta = celula([linha(0), linha(50, -1)])

  it('sem três linhas em serpentina na primeira, é a seguinte que as tenha', () => {
    const p = withReciprocal(plano([curta, boa(500), boa(1000)]), true, tempo)
    expect(p.cellPlans.map((c) => c.reciprocalLines ?? 0)).toEqual([0, 2, 0])
    expect(p.lines).toHaveLength(10)
    expect(p.lines[2]).toEqual([...p.lines[5]].reverse())
    expect(p.lines[3]).toEqual([...p.lines[6]].reverse())
    expect(p.waypoints).toEqual(p.lines.flat())
    expect(p.cellPlans[0]).toBe(curta)
  })
  it('sem nenhuma, o plano fica como veio', () => {
    const p = plano([curta, celula([linha(0), linha(50), linha(100)])])
    expect(withReciprocal(p, true, tempo)).toBe(p)
    expect(reciprocalState(p, [])).toBe('missing')
    const q = plano([boa(0)])
    expect(withReciprocal(q, false, tempo)).toBe(q)
  })
  it('uma ligação nova que saísse da célula não serve', () => {
    // um U: entre a ponta da terceira linha e a da primeira há um vão fora da célula
    const emU = boa(0)
    emU.area.geometry = poly([
      [-10, -10],
      [310, -10],
      [310, 390],
      [-10, 390],
      [-10, 80],
      [100, 80],
      [100, 20],
      [-10, 20],
    ])
    const p = withReciprocal(plano([emU, boa(500)]), true, tempo)
    expect(p.cellPlans.map((c) => c.reciprocalLines ?? 0)).toEqual([0, 2])
  })
})
