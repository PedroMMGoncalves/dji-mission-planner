/**
 * O terreno de ensaio da matriz: as formas das áreas, as bases, os eixos dos
 * corredores e das fachadas e o relevo. Tudo em metros locais (x para Este, y
 * para Norte), passado a longitude e latitude só à entrada do motor.
 */
const LAT0 = 38.04
const LON0 = -8.42
const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180)
const KY = 110950

/** Metros locais para [lon, lat]. */
export const lonLat = ([x, y]) => [LON0 + x / KX, LAT0 + y / KY]
/** [lon, lat] para metros locais. */
export const metros = (p) => [(p[0] - LON0) * KX, (p[1] - LAT0) * KY]

const rectangulo = (w, h) => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h],
]
const BURACO = [
  [280, 230],
  [430, 230],
  [430, 380],
  [280, 380],
]

/**
 * As áreas. `ordem` diz quão simples é a forma: o relatório mostra, de cada
 * achado, a combinação mais simples. `noFly`: o buraco é uma zona a não
 * sobrevoar, e não só a não levantar.
 */
export const FORMAS = {
  // cabe num voo: o caso base
  rect: { ring: rectangulo(200, 150), ordem: 0 },
  // mais comprida do que o alcance visual e mais estreita do que duas faixas
  estreita: { ring: rectangulo(1200, 25), ordem: 1 },
  buraco: { ring: rectangulo(700, 600), holes: [BURACO], ordem: 2 },
  interdita: { ring: rectangulo(700, 600), holes: [BURACO], noFly: true, ordem: 3 },
  // côncava: as faixas partem-se e as ligações saem da área
  U: {
    ring: [
      [0, 0],
      [1200, 0],
      [1200, 900],
      [850, 900],
      [850, 300],
      [350, 300],
      [350, 900],
      [0, 900],
    ],
    ordem: 4,
  },
  // 2000 x 1900 m: muitos voos em qualquer divisão
  octogono: {
    ring: [
      [600, 0],
      [1400, 0],
      [2000, 550],
      [2000, 1350],
      [1400, 1900],
      [600, 1900],
      [0, 1350],
      [0, 550],
    ],
    ordem: 5,
  },
}

/** Largura e altura da área (todas começam em 0,0). */
export const dimensoes = (forma) => {
  const { ring } = FORMAS[forma]
  return [Math.max(...ring.map((p) => p[0])), Math.max(...ring.map((p) => p[1]))]
}

/** 0, 1 ou 3 bases, a 50 m da área. */
export function basesDe(forma, n) {
  const [w, h] = dimensoes(forma)
  const canto = [-50, -50]
  const pontos = n === 0 ? [] : n === 1 ? [canto] : [canto, [w + 50, h / 2], [w / 2, h + 50]]
  return pontos.map((p, i) => ({ id: `b${i}`, label: 'ABC'[i], point: lonLat(p), radiusM: null }))
}

/** Rampa de 4 % para Este com colinas de 25 m. */
export const elevationAt = (lon, lat) => {
  const [x, y] = metros([lon, lat])
  return 200 + 0.04 * x + 25 * Math.sin(x / 180) * Math.cos(y / 220)
}
export const RELEVO = { elevationAt, resolutionM: 10, bbox: [-9, 37.5, -8, 38.5] }

/** Eixos dos corredores. */
export const EIXOS = {
  recta: [
    [0, 0],
    [600, 0],
  ],
  curva: Array.from({ length: 13 }, (_, i) => [i * 80, 120 * Math.sin(i / 2)]),
  cotovelo: [
    [0, 0],
    [400, 0],
    [420, 380],
  ],
  longa: [
    [0, 0],
    [3000, 400],
    [6000, -300],
    [9000, 200],
  ],
}

/** Linhas do pé das fachadas. */
export const FACHADAS = {
  recta: [
    [0, 0],
    [60, 5],
  ],
  L: [
    [0, 0],
    [60, 0],
    [60, 40],
  ],
  V: [
    [0, 0],
    [40, 30],
    [80, 0],
  ],
  curta: [
    [0, 0],
    [4, 0],
  ],
}
