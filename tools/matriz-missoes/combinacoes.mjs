/**
 * As combinações da matriz. Cada uma é um objecto simples: `kind` (o modo) e os
 * valores escolhidos; o identificador (idDe) junta-os todos, e chega para
 * repetir a combinação com `--so=`.
 */
import { FORMAS, EIXOS, FACHADAS } from './formas.mjs'

/** [aeronave, payload, modo do sensor próprio]. */
const EQUIPAMENTO = [
  ['M3E', 'M3E_WIDE'],
  ['M4T', 'M4T_WIDE'],
  ['M4T', 'M4T_THERMAL'],
  ['M300RTK', 'P1'],
  ['M300RTK', 'MAPPER_PLUS'],
  ['M300RTK', 'CUSTOM'],
  ['M300RTK', 'CUSTOM', 'lidar'],
  ['M400', 'P1'],
  ['M400', 'L3'],
  ['M400', 'CUSTOM'],
  ['M400', 'CUSTOM', 'lidar'],
  ['CUSTOM', 'CUSTOM'],
  ['CUSTOM', 'CUSTOM', 'lidar'],
]
const MAGNETOMETRO = [
  ['M300RTK', 'R3'],
  ['M400', 'R3'],
]
export const eLidar = (p, m) => p === 'MAPPER_PLUS' || p === 'L3' || m === 'lidar'

/** Opções da área: o que cada nome muda nos parâmetros do projecto. */
export const OPCOES_AREA = {
  simples: {},
  cruzada: { crosshatch: true, gimbalPitch: -60 },
  nadir: { crosshatch: true, includeNadir: true, gimbalPitch: -60 },
  amarra: { tieLine: true, overshoot: 20 },
  waypoint: { triggerMode: 'waypoint', waypointStops: 'corners' },
  tempoTodos: {
    triggerMode: 'time',
    waypointStops: 'all',
    bufferPct: 10,
    headingMode: 'fixed',
    headingDeg: 30,
  },
  wpTodosCruz: { triggerMode: 'waypoint', waypointStops: 'all', crosshatch: true },
}

/**
 * Opções do magnetómetro. `ov0`/`ov1`: linhas repetidas entre voos; o sufixo
 * diz o que se liga (parametrosMag, em planear.mjs).
 */
const OPCOES_MAG = [
  'ov0',
  'ov1',
  'ov0ref',
  'ov1ref',
  'ov1cantosVolta',
  'ov1semcontrolo',
  'ov1cal',
  'ov1margem',
]

// o octógono leva muito mais tempo do que as outras: menos ângulos e bases
const angulosDe = (forma) => (forma === 'octogono' ? [0, 137] : [0, 45, 85, 137])
const numerosDeBases = (forma) => (forma === 'octogono' ? [0, 3] : [0, 1, 3])

function opcoesDe(a, p, m) {
  if (p === 'CUSTOM' && a !== 'CUSTOM') return ['simples', 'nadir']
  if (eLidar(p, m)) return ['simples', 'cruzada', 'nadir', 'amarra']
  return Object.keys(OPCOES_AREA)
}

function* areas() {
  for (const [a, p, m = ''] of EQUIPAMENTO)
    for (const split of ['none', 'area', 'lines', 'battery', 'tiles'])
      for (const shape of Object.keys(FORMAS))
        for (const opt of opcoesDe(a, p, m))
          for (const angle of angulosDe(shape))
            for (const nb of opt === 'simples' ? numerosDeBases(shape) : [0, 3])
              for (const vlos of split === 'battery' ? [500, 1000] : [500]) {
                // relevo só num ângulo: é a parte cara
                const comRelevo = angle === (shape === 'octogono' ? 137 : 45)
                for (const tf of comRelevo && opt !== 'tempoTodos' ? [0, 1] : [0])
                  yield { kind: 'area', a, p, m, split, shape, opt, angle, nb, vlos, tf }
              }
}

function* magnetometro() {
  for (const [a, p] of MAGNETOMETRO)
    for (const split of ['none', 'area', 'lines', 'blocks', 'battery', 'tiles'])
      for (const shape of Object.keys(FORMAS))
        for (const opt of OPCOES_MAG)
          for (const angle of angulosDe(shape))
            for (const nb of numerosDeBases(shape))
              for (const vlos of [500, 1000])
                for (const tf of angle === 0 || angle === 137 ? [0, 1] : [0])
                  for (const form of split === 'blocks' ? ['rect', 'square'] : ['rect'])
                    yield { kind: 'mag', a, p, m: '', split, shape, opt, angle, nb, vlos, tf, form }
}

function* corredores(eq) {
  for (const axis of Object.keys(EIXOS))
    for (const photoMode of ['distance', 'waypoint'])
      for (const [alt, buf] of [
        [60, 30],
        [100, 60],
        [100, 200],
      ])
        for (const stops of ['corners', 'all'])
          for (const split of ['none', 'battery'])
            for (const tf of [0, 1])
              yield { kind: 'corredor', ...eq, axis, photoMode, alt, buf, stops, split, tf }
}

function* circulares(eq) {
  for (const shape of Object.keys(FORMAS))
    for (const [r, ov, pitch] of [
      [30, 50, -45],
      [80, 20, -60],
      [150, 0, -30],
      [20, 80, -80],
    ])
      for (const tf of [0, 1]) yield { kind: 'circular', ...eq, shape, r, ov, pitch, tf }
}

function* fachadas(eq) {
  for (const line of Object.keys(FACHADAS))
    for (const [h, so, pitch] of [
      [20, 15, 0],
      [60, 30, -20],
      [8, 5, 10],
    ])
      for (const side of ['left', 'right'])
        for (const cap of ['single', 'multi'])
          for (const ext of [false, true])
            yield { kind: 'face', ...eq, line, h, so, pitch, side, cap, ext }
}

function* orbitas(eq) {
  for (const [r, count, start, step, poi] of [
    [40, 2, 20, 10, 0],
    [15, 5, 5, 5, 20],
    [200, 1, 60, 10, 0],
    [5, 3, 2, 1, 30],
    [500, 8, 100, 20, 50],
  ])
    for (const cap of ['photo', 'video', 'multi'])
      for (const cw of [true, false])
        yield { kind: 'orbita', ...eq, r, count, start, step, poi, cap, cw }
}

function* inspeccoes(eq) {
  for (const v of ['um', 'tres', 'dez'])
    for (const hover of [0, 5])
      for (const head of ['rota', 'fixo']) yield { kind: 'inspeccao', ...eq, v, hover, head }
}

/** Todas as combinações, sempre pela mesma ordem. */
export function todasAsCombinacoes() {
  const out = [...areas(), ...magnetometro()]
  for (const [a, p, m = ''] of [...EQUIPAMENTO, ...MAGNETOMETRO]) {
    const eq = { a, p, m }
    out.push(
      ...corredores(eq),
      ...circulares(eq),
      ...fachadas(eq),
      ...orbitas(eq),
      ...inspeccoes(eq),
    )
  }
  return out
}

/** Identificador: o modo e todos os valores, `chave=valor`. */
export const idDe = (c) =>
  Object.entries(c)
    .map(([k, v]) => (k === 'kind' ? v : `${k}=${v}`))
    .join('|')

/** Quanto menor, mais simples: o relatório mostra o caso mais simples de cada achado. */
export const peso = (c) =>
  (FORMAS[c.shape]?.ordem ?? 0) * 10 +
  (c.nb ?? 0) * 4 +
  (c.tf ?? 0) * 6 +
  (['simples', 'ov0', undefined].includes(c.opt) ? 0 : 5) +
  (c.angle ? 1 : 0) +
  (c.vlos === 500 ? 0 : 1)
