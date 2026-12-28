/**
 * O relatório e a ficha dizem o que o ficheiro leva, por tipo de sensor. Um levantamento
 * magnético mostrava «Modo: Área», gimbal, sobreposições 80/70 e GSD «—», e nada do
 * controlo, da calibração nem das zonas; uma L3 não dizia a aquisição, dava as fotos por
 * «—» e os 80 % pedidos onde o ficheiro dá 76 %.
 */
import { describe, expect, test } from 'vitest'
import BaseFieldSheets from '../../src/components/BaseFieldSheets.jsx'
import { translate } from '../../src/i18n.jsx'
import { specLine } from '../../src/i18n/spec.js'
import { reportZones } from '../../src/mission/reportZones.js'
import { mission, rect } from '../lib/missao-com-zonas.mjs'
import { reportProps, reportText, specOf, textOf } from '../lib/relatorio.mjs'

const t = (key, vars) => translate('pt', key, vars)
const CAMERA = /gimbal|sobreposição|GSD|dupla grelha|disparo|fotos|\bpx\b|SD/i
const MAG = {
  altitude: 15,
  speed: 8,
  manualSpacing: 50,
  tieLine: true,
  tieEveryM: 300,
  magOverlapLines: 1,
}

describe('magnetómetro', () => {
  const x = mission({ params: MAG })
  const props = reportProps(x, {
    splitText: 'Linhas',
    controlLines: Number.isInteger(x.m.planOk.tieStartLine)
      ? x.m.planOk.lines.length - x.m.planOk.tieStartLine
      : null,
  })

  test('o relatório não tem nada de câmara e diz o do levantamento', () => {
    const texto = reportText(props)
    const parametros = texto.slice(
      texto.indexOf('Parâmetros de voo'),
      texto.lastIndexOf('Voos por base'),
    )
    expect(parametros).not.toMatch(CAMERA)
    expect(texto).toMatch(/Modo Geofísica ·/)
    expect(parametros).toMatch(/Altura AGL \(segue o terreno\) 15 m ±1 m/)
    expect(parametros).toMatch(/Espaçamento entre linhas 50\.0 m/)
    expect(parametros).toMatch(/Uma medida ao longo da linha a cada 0\.040 m, a 200 Hz/)
    expect(parametros).toMatch(/Linhas de controlo a cada 250 m · \d+ (linhas|troços)/)
    expect(parametros).toMatch(/Linhas repetidas entre voos 1 linha/)
    expect(parametros).toMatch(/Divisão em voos Linhas/)
    expect(parametros).toMatch(/Voo de calibração (desligado|sem ponto marcado)/)
  })

  test('a linha dos parâmetros da ficha e do relatório é a do sensor', () => {
    const linha = specLine(t, props.spec)
    expect(linha).not.toMatch(CAMERA)
    expect(linha).toBe(
      'altura 15 m sobre o terreno (±1 m) · 8 m/s · linhas a 50.0 m · controlo a cada 250 m',
    )
    expect(textOf(BaseFieldSheets, { sheets: props.baseSheets })).toContain(linha)
    expect(reportText(props)).toContain(linha)
  })

  test('os voos feitos vêem-se, cada um', () => {
    const semRegisto = reportText({ ...props, done: new Set() })
    expect(semRegisto).toMatch(/0 de \d+ voos feitos/)
    expect(semRegisto).not.toMatch(/por voar/)
    const texto = reportText({ ...props, done: new Set(['A-1']) })
    expect(texto).toMatch(/1 de \d+ voos feitos/)
    expect(texto).toMatch(/A-1 feito/)
    expect(texto).toMatch(/A-2 por voar/)
  })
})

describe('voo de calibração', () => {
  test('o relatório diz em que voo vai', () => {
    const x = mission({
      params: {
        ...MAG,
        magCalibration: true,
        magCalPlaced: true,
        magCalLon: -7.9995,
        magCalLat: 37.9985,
        magCalSideM: 150,
        magCalHeightM: 15,
      },
    })
    const texto = reportText(reportProps(x))
    expect(texto).toMatch(
      /Voo de calibração oito de 150 m de lado, a 15 m do terreno · (voo A-\d+, da base A|no início do voo A-1)/,
    )
  })
})

describe('LiDAR e fotografia', () => {
  test('a L3: aquisição, fotos do ficheiro e calibração do IMU', () => {
    const x = mission({
      drone: { aircraftId: 'M400', payloadId: 'L3' },
      params: { altitude: 120, speed: 17, frontOverlap: 80, spacingMode: 'auto', sideOverlap: 30 },
      mode: 'none',
    })
    const spec = specOf(x)
    expect(spec.kind).toBe('lidar')
    expect(spec.acquisition.photoEveryS).toBeCloseTo(2.001, 3)
    const texto = reportText(reportProps(x))
    const frontal = Math.round(spec.acquisition.photoFrontPct)
    expect(frontal).toBeLessThan(80)
    expect(texto).toMatch(
      new RegExp(`Fotos RGB fotos de \\d+ MP a cada 2\\.0 s \\(${frontal} % frontal\\)`),
    )
    expect(texto).toMatch(/Taxa de impulsos \d+ kHz/)
    expect(texto).toMatch(/Retornos \d+/)
    expect(texto).toMatch(/Varrimento (Linear|Estrela|Não repetitivo)/)
    expect(texto).toMatch(/Calibração do IMU na rota 3 passagens de 30 m/)
    expect(texto).not.toMatch(/Fotos —|Intervalo de disparo|GSD/)
    const linha = specLine(t, spec)
    expect(linha).toMatch(/kHz · \d+ retornos? · varrimento/)
    expect(linha).not.toMatch(/GSD|80\//)
  })

  test('a P1: sobreposição, GSD, disparo e gimbal', () => {
    const x = mission({
      mag: false,
      mode: 'none',
      params: {
        altitude: 100,
        frontOverlap: 80,
        sideOverlap: 70,
        spacingMode: 'auto',
        triggerMode: 'distance',
      },
    })
    const spec = specOf(x)
    expect(spec.kind).toBe('photo')
    const texto = reportText(reportProps(x))
    expect(texto).toMatch(/Disparo uma foto a cada [\d.]+ m/)
    expect(texto).toMatch(/Sobreposição frontal \/ lateral 80 \/ 70 %/)
    expect(texto).toMatch(/Inclinação do gimbal/)
    expect(specLine(t, spec)).toMatch(/GSD [\d.]+ cm\/px · uma foto a cada/)
    for (const [mode, re] of [
      ['time', /uma foto a cada [\d.]+ s/],
      ['waypoint', /uma foto em cada waypoint/],
    ]) {
      const m = { ...x.m, params: { ...x.m.params, triggerMode: mode } }
      expect(specLine(t, specOf({ ...x, m }))).toMatch(re)
    }
  })
})

describe('zonas de exclusão', () => {
  test('o relatório diz cada uma, a distância e o que o trânsito faz', () => {
    const { m, layout, project } = mission({
      zones: [rect(300, 300, 420, 420)],
      outside: [rect(420, -200, 480, -100)],
      params: MAG,
    })
    const zones = reportZones({
      rings: [...project.holes, ...project.split.outsideZones],
      numbers: [2, 5],
      places: [{ place: 'inside' }, { place: 'outside', awayM: 100 }],
      noFly: m.noFly,
      transits: m.transits,
      labelOf: (id) => layout.byBlock[id].flightLabel,
    })
    expect(zones.zones.map((z) => [z.n, z.noFly, z.ha.toFixed(2)])).toEqual([
      [2, true, '1.44'],
      [5, true, '0.60'],
    ])
    expect(zones.paths.length).toBeGreaterThan(0)
    const texto = reportText(reportProps({ m, layout, project }, { zones }))
    expect(texto).toMatch(/Z2 Não sobrevoar dentro da área 1\.44 ha/)
    expect(texto).toMatch(/Z5 Não sobrevoar fora da área, a 100 m 0\.60 ha/)
    expect(texto).toMatch(/distância às zonas «Não sobrevoar»: 10 m/)
    expect(texto).toContain(`contorna as zonas nos voos: ${zones.detours.join(', ')}`)
    expect(reportZones({ rings: [], numbers: [] })).toBeNull()
  })

  test('com o contorno da área inválido, os lugares das zonas são nulos, e não pára', () => {
    const ring = rect(0, 0, 100, 100).map(([a, b]) => [-8 + a / 1e5, 38 + b / 1e5])
    const z = reportZones({ rings: [ring], numbers: [1], places: null })
    expect(z.zones[0]).toMatchObject({ n: 1, place: 'inside', awayM: 0 })
  })

  test('sem base não se sabe por onde vai; uma zona «Não levantar» deixa-se sobrevoar', () => {
    const ring = rect(0, 0, 100, 100).map(([a, b]) => [-8 + a / 1e5, 38 + b / 1e5])
    const z = reportZones({
      rings: [ring, ring],
      numbers: null,
      noFly: { indices: [1] },
      transits: [
        { id: null, problem: 'no-base' },
        { id: 3, problem: 'path' },
      ],
    })
    expect(z).toMatchObject({ noBase: true, problems: ['3'], detours: [], marginM: null })
    const texto = reportText(reportProps(mission({ params: MAG }), { zones: z }))
    expect(texto).toMatch(/Sem base marcada não se sabe/)
    expect(texto).toMatch(/a rota pode passar por cima/)
  })
})
