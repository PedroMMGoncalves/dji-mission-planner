/**
 * A checklist pergunta só o que o payload tem. Com o magnetómetro ficavam os itens da
 * fotografia, quatro deles críticos (sobreposição 80/70 %, cartões SD, GCPs, número de
 * imagens); com a L3, a «Bateria própria do scanner», que não tem. O estado gravado é
 * indexado por fase/grupo/item: os índices não mudam com o sensor.
 */
import { describe, expect, test } from 'vitest'
import ChecklistPage from '../../src/components/ChecklistPage.jsx'
import { faseInicial, gruposAbertos } from '../../src/components/checklist/estado.js'
import { fasesDe, fasesPara } from '../../src/components/checklist/fases.js'
import { groupApplies } from '../../src/data/checklist.js'
import { PAYLOADS } from '../../src/data/drones.js'
import { checklistNeeds } from '../../src/data/sensorTypes.js'
import { translate } from '../../src/i18n.jsx'
import { planNoteText } from '../../src/i18n/spec.js'
import { mission } from '../lib/missao-com-zonas.mjs'
import { specOf, textOf } from '../lib/relatorio.mjs'

const ctx = (sensorType) => ({ plano: null, sensorType, imu: null, gcps: 0, terrainFollowOn: true })
const itens = (sensor, plan) =>
  fasesPara(fasesDe(ctx(sensor.type)), checklistNeeds(sensor, plan))
    .flatMap((f) => f.grupos.filter((g) => groupApplies(g, sensor.type)).flatMap((g) => g.itens))
    .map((i) => i.texto.pt)
const MAG = { type: 'magnetometer' }
const L3 = { type: 'lidar', pointCloud: true }
const P1 = { type: 'camera' }

describe('itens por payload', () => {
  test('magnetómetro: nada de câmara, cartões, imagens, painel nem GCPs', () => {
    const lista = itens(MAG, { calibration: true })
    expect(lista.join('\n')).not.toMatch(/imagen|c[âa]mara|SD|gimbal|lente|painel|EXIF|GCP/i)
    expect(lista).toContain('Voo de calibração feito antes das linhas')
    expect(lista).toContain('Descolagem do ponto marcado como base')
    expect(lista).toContain('Dados do sensor copiados para disco externo no campo')
    // sem calibração no plano não se pergunta por ela; com GCPs marcados, sim por eles
    expect(itens(MAG)).not.toContain('Voo de calibração feito antes das linhas')
    expect(itens(MAG, { gcps: 2 })).toContain('GCPs colocados e coordenadas registadas')
  })

  test('L3: as fotografias e o número delas ficam, a bateria do scanner e o painel não', () => {
    const lista = itens(L3)
    expect(lista).not.toContain('Bateria própria do scanner carregada')
    expect(lista.join('\n')).not.toMatch(/painel/i)
    expect(lista).toContain('Câmara a capturar')
    // o plano conta as fotografias RGB (lapsePhotoCounts)
    expect(lista).toContain('N.º de imagens verificado vs. plano')
    const semCamara = itens({ type: 'lidar' })
    expect(semCamara).toContain('Bateria própria do scanner carregada')
    expect(semCamara.join('\n')).not.toMatch(/N\.º de imagens/)
  })

  test('câmara: os itens de sempre; o painel só com um payload próprio', () => {
    expect(itens(P1)).toContain('N.º de imagens verificado vs. plano')
    expect(itens(P1).join('\n')).not.toMatch(/painel/i)
    expect(itens({ ...P1, own: true })).toContain('Painel radiométrico incluído')
  })

  test('cada item mantém o índice com que se grava, qualquer que seja o sensor', () => {
    const todas = fasesDe(ctx('camera'))
    for (const s of [MAG, L3, P1])
      fasesPara(fasesDe(ctx(s.type)), checklistNeeds(s)).forEach((f, fi) =>
        f.grupos.forEach((g, gi) =>
          g.itens.forEach((item) =>
            expect(todas[fi].grupos[gi].itens[item.ii].precisa).toBe(item.precisa),
          ),
        ),
      )
    // «Lente e sensor limpos» é o 2.º do grupo e não fica no magnetómetro
    const [, , pos] = fasesPara(fasesDe(ctx('magnetometer')), checklistNeeds(MAG))
    expect(pos.grupos[2].itens.map((i) => i.ii)).toEqual([0, 2, 3, 4, 5])
  })

  test('um grupo que ficou vazio não conta nem abre', () => {
    const fases = fasesPara(fasesDe(ctx('magnetometer')), checklistNeeds(MAG))
    const camara = fases[0].grupos[3]
    expect(camara.itens).toEqual([])
    expect(groupApplies(camara, 'magnetometer')).toBe(false)
    expect(gruposAbertos(fases, {})['pre.3']).toBe(false)
    expect(faseInicial(fases, {}, (g) => groupApplies(g, 'magnetometer'))).toBe('pre')
  })
})

describe('a nota do plano e a página', () => {
  test('Mapper+: o U da YellowScan, à mão, antes e depois das linhas; a L3 não o pede', () => {
    globalThis.window = /** @type {any} */ ({ localStorage: { getItem: () => null } })
    try {
      const { manualImu } = PAYLOADS.MAPPER_PLUS
      const texto = textOf(ChecklistPage, { sensorType: 'lidar', manualImu })
      expect(texto.split('U da YellowScan').length - 1).toBe(2)
      expect(texto).toMatch(/À mão, não vai no KMZ/)
      expect(PAYLOADS.L3.manualImu).toBeUndefined()
      expect(textOf(ChecklistPage, { sensorType: 'lidar' })).not.toMatch(/YellowScan/)
    } finally {
      delete globalThis.window
    }
  })

  test('o plano por conferir é o do sensor', () => {
    const t = (k, v) => translate('pt', k, v)
    const mag = specOf(mission({ params: { altitude: 15 } }))
    expect(planNoteText(t, mag)).toMatch(/^No plano: altura 15 m sobre o terreno/)
    expect(planNoteText(t, mag)).not.toMatch(/sobreposição|GSD/)
    const foto = specOf(mission({ mag: false, mode: 'none' }))
    expect(planNoteText(t, foto)).toMatch(/sobreposição .* 60\/50 %/)
  })

  test('a página mostra-a, sem nada da fotografia', () => {
    globalThis.window = /** @type {any} */ ({ localStorage: { getItem: () => null } })
    try {
      const props = {
        sensorType: 'magnetometer',
        spec: specOf(mission({ params: { altitude: 15 } })),
      }
      const texto = textOf(ChecklistPage, props)
      expect(texto).toMatch(/No plano: altura 15 m sobre o terreno/)
      expect(texto).not.toMatch(/80\/70|Cartões SD|N\.º de imagens/)
      expect(textOf(ChecklistPage, props, 'en')).toMatch(/In the plan: height 15 m/)
    } finally {
      delete globalThis.window
    }
  })
})
