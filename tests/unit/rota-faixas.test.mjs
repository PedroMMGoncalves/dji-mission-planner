/**
 * A ordem das faixas (src/utils/sweepRoute.js, #186): regiões, sentidos e ligações,
 * comparados com a força bruta em casos pequenos.
 */
import { describe, expect, test } from 'vitest'
import { expectFast } from '../lib/perf.mjs'
import { routeCrossings } from '../../src/mission/noFly.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { findRegions, routeRegions } from '../../src/utils/sweepRoute.js'

/** Corta um polígono (vários anéis, regra par-ímpar) por linhas horizontais. */
function slice(rings, ys) {
  return ys.map((y) => {
    const xs = []
    for (const ring of rings) {
      ring.forEach(([ax, ay], i) => {
        const [bx, by] = ring[(i + 1) % ring.length]
        if (ay > y !== by > y) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay))
      })
    }
    xs.sort((a, b) => a - b)
    const pieces = []
    for (let i = 0; i + 1 < xs.length; i += 2) pieces.push([xs[i], xs[i + 1]])
    return [y, pieces]
  })
}
const range = (n, from = 0.5, step = 1) => Array.from({ length: n }, (_, i) => from + i * step)
const box = (x0, y0, x1, y1) => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
]

/** Dentro de um polígono, com folga para os pontos na fronteira. */
function insideOf(rings, slack = 1e-6) {
  const even = ([x, y]) => {
    let result = false
    for (const ring of rings) {
      ring.forEach(([ax, ay], i) => {
        const [bx, by] = ring[(i + 1) % ring.length]
        if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) result = !result
      })
    }
    return result
  }
  const near = [
    [0, 0],
    [slack, slack],
    [-slack, slack],
    [slack, -slack],
    [-slack, -slack],
  ]
  return ([x, y]) => near.some(([dx, dy]) => even([x + dx, y + dy]))
}

const linkOf = (a, b, xScale = 1) => Math.hypot((b.from - a.to) * xScale, b.y - a.y)
/** Sai da área? Amostras a um terço do espaçamento, que é 1 nos casos medidos. */
function leaves(a, b, inside, xScale) {
  const samples = Math.max(2, Math.round(3 * linkOf(a, b, xScale)))
  for (let i = 1; i < samples; i++) {
    const t = i / samples
    if (!inside([a.to + (b.from - a.to) * t, a.y + (b.y - a.y) * t])) return true
  }
  return false
}
function measure(route, { xScale = 1, inside = null } = {}) {
  let bad = 0
  let length = 0
  for (let i = 1; i < route.length; i++) {
    const [a, b] = [route[i - 1], route[i]]
    length += linkOf(a, b, xScale)
    if (inside && leaves(a, b, inside, xScale)) bad++
  }
  return { bad, length }
}

/** Requisito 1, válido para qualquer rota. */
function expectValid(route, regions) {
  const byId = new Map(regions.map((region) => [region.id, region]))
  expect(route.length).toBe(regions.reduce((sum, { passes }) => sum + passes.length, 0))
  const blocks = []
  for (const leg of route) {
    if (blocks.at(-1)?.[0].region === leg.region) blocks.at(-1).push(leg)
    else blocks.push([leg])
  }
  expect(blocks.length).toBe(regions.length)
  for (const block of blocks) {
    const { passes } = byId.get(block[0].region)
    const ordered = block[0].row === passes[0].row ? passes : [...passes].reverse()
    expect(block.map(({ row, y }) => [row, y])).toEqual(ordered.map(({ row, y }) => [row, y]))
    expect(block.map(({ from, to }) => [Math.min(from, to), Math.max(from, to)])).toEqual(
      ordered.map(({ x0, x1 }) => [x0, x1]),
    )
  }
}
function expectBackAndForth(route) {
  route.forEach((leg, i) => expect(leg.from < leg.to).toBe(i % 2 === 0))
}

/** Gerador com semente, para os casos aleatórios serem sempre os mesmos. */
function randomFrom(seed) {
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
}
function randomRows(random, count) {
  let y = 0
  return Array.from({ length: count }, () => {
    y += 1
    const cuts = Array.from({ length: 2 * Math.floor(random() * 3) }, () => random() * 12)
    cuts.sort((a, b) => a - b)
    const pieces = []
    for (let i = 0; i < cuts.length; i += 2) pieces.push([cuts[i], cuts[i + 1]])
    return [y, pieces]
  })
}

/** Melhor rota por enumeração de arranques, ordens, sentidos de linhas e sentidos de passagens. */
function bruteForce(regions, { xScale = 1, inside = null } = {}) {
  const best = { bad: Infinity, length: Infinity }
  const cache = new Map()
  const isBad = (a, b) => {
    const key = [a.to, a.y, b.from, b.y].join()
    if (!cache.has(key)) cache.set(key, leaves(a, b, inside, xScale))
    return cache.get(key)
  }
  const visit = (last, passes, pending, bad, length) => {
    if (bad > best.bad || (bad === best.bad && length >= best.length)) return
    if (passes.length) {
      const [{ y, x0, x1 }, ...rest] = passes
      for (const [from, to] of [
        [x0, x1],
        [x1, x0],
      ]) {
        const leg = { y, from, to }
        const extra = last && inside && isBad(last, leg) ? 1 : 0
        visit(leg, rest, pending, bad + extra, length + (last ? linkOf(last, leg, xScale) : 0))
      }
    } else if (pending.length) {
      for (const region of pending) {
        const others = pending.filter((other) => other !== region)
        visit(last, region.passes, others, bad, length)
        visit(last, [...region.passes].reverse(), others, bad, length)
      }
    } else Object.assign(best, { bad, length })
  }
  visit(null, [], regions, 0, 0)
  return best
}

const RING = [box(0, 0, 10, 12), box(4, 4, 6, 8)]
const U_SHAPE = [
  [
    [0, 0],
    [3, 0],
    [3, 6],
    [7, 6],
    [7, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ],
]
const C_SHAPE = [
  [
    [0, 0],
    [10, 0],
    [10, 3],
    [3, 3],
    [3, 7],
    [10, 7],
    [10, 10],
    [0, 10],
  ],
]
const comb = (teeth) => {
  const outline = [
    [0, 0],
    [4 * teeth - 2, 0],
  ]
  for (let i = teeth - 1; i >= 0; i--) {
    outline.push([4 * i + 2, 20], [4 * i, 20])
    if (i > 0) outline.push([4 * i, 4], [4 * i - 2, 4])
  }
  return [outline]
}

describe('findRegions', () => {
  test('área convexa dá uma só região', () => {
    const regions = findRegions(slice([box(0, 0, 10, 8)], range(8)))
    expect(regions.length).toBe(1)
    expect(regions[0].id).toBe(0)
    expect(regions[0].passes[2]).toEqual({ row: 2, y: 2.5, x0: 0, x1: 10 })
    expect([...regions[0].touches]).toEqual([])
  })

  test('U, C e anel partem-se onde a linha muda', () => {
    const summary = (rings, n) =>
      findRegions(slice(rings, range(n))).map(({ passes, touches }) => {
        return [passes.length, [...touches].sort()]
      })
    expect(summary(U_SHAPE, 10)).toEqual([
      [6, [2]],
      [6, [2]],
      [4, [0, 1]],
    ])
    expect(summary(C_SHAPE, 10)).toEqual([[10, []]])
    expect(summary(RING, 12)).toEqual([
      [4, [1, 2]],
      [4, [0, 3]],
      [4, [0, 3]],
      [4, [1, 2]],
    ])
  })

  test('C deitado: a linha parte-se e volta a haver braços', () => {
    const turned = [C_SHAPE[0].map(([x, y]) => [y, x])]
    expect(findRegions(slice(turned, range(10))).length).toBe(3)
  })

  test('linha vazia quebra a região, e uma troca de dois para dois também', () => {
    const broken = findRegions([
      [0, [[0, 5]]],
      [1, []],
      [2, [[0, 5]]],
    ])
    expect(broken.map(({ passes }) => passes.length)).toEqual([1, 1])
    expect(broken.map(({ touches }) => touches.size)).toEqual([0, 0])
    const zigzag = findRegions([
      [
        0,
        [
          [0, 4],
          [6, 9],
        ],
      ],
      [
        1,
        [
          [1, 7],
          [8, 10],
        ],
      ],
    ])
    expect(zigzag.map(({ touches }) => [...touches])).toEqual([[2], [2, 3], [0, 1], [1]])
  })

  test('a sobreposição tem de ser maior do que minOverlap', () => {
    const rows = [
      [0, [[0, 5]]],
      [1, [[4, 9]]],
    ]
    expect(findRegions(rows).length).toBe(1)
    expect(findRegions(rows, { minOverlap: 0.9 }).length).toBe(1)
    expect(findRegions(rows, { minOverlap: 1 }).length).toBe(2)
    expect(
      findRegions([
        [0, [[0, 5]]],
        [1, [[5, 9]]],
      ]).length,
    ).toBe(2)
  })
})

describe('routeRegions, uma região', () => {
  test('entradas vazias', () => {
    expect(findRegions([])).toEqual([])
    expect(
      findRegions([
        [0, []],
        [1, []],
      ]),
    ).toEqual([])
    expect(routeRegions([])).toEqual([])
  })

  test('uma linha', () => {
    const route = routeRegions(findRegions([[3, [[1, 4]]]]))
    expect(route).toEqual([{ region: 0, row: 0, y: 3, from: 1, to: 4 }])
  })

  test('área convexa e y decrescente dão vaivém', () => {
    const ys = range(8)
    for (const order of [ys, [...ys].reverse()]) {
      const regions = findRegions(
        slice(
          [
            [
              [2, 0],
              [9, 1],
              [10, 8],
              [0, 7],
            ],
          ],
          order,
        ),
      )
      const route = routeRegions(regions)
      expectValid(route, regions)
      expectBackAndForth(route)
    }
  })

  test('paralelogramo muito inclinado: ganha o caminho mais curto, não o vaivém', () => {
    const gentle = findRegions(
      slice(
        [
          [
            [0, 0],
            [20, 0],
            [28, 8],
            [8, 8],
          ],
        ],
        range(8),
      ),
    )
    expectBackAndForth(routeRegions(gentle))
    const steep = findRegions(
      slice(
        [
          [
            [0, 0],
            [5, 0],
            [45, 8],
            [40, 8],
          ],
        ],
        range(8),
      ),
    )
    const route = routeRegions(steep)
    expectValid(route, steep)
    // Cada linha avança 5: voar sempre para o mesmo lado deixa ligações só com o espaçamento.
    expect(route.every(({ from, to }) => from < to)).toBe(true)
  })

  test('um rectângulo começa em x0 da primeira linha', () => {
    for (const n of [1, 2, 7, 8]) {
      const [first] = routeRegions(findRegions(range(n).map((y) => [y, [[0, 10]]])))
      expect([first.row, first.from]).toEqual([0, 0])
    }
  })

  test('começa no canto que der a rota mais curta', () => {
    const regions = findRegions([
      [0, [[0, 10]]],
      [1, [[0, 4]]],
      [2, [[0, 4]]],
    ])
    const route = routeRegions(regions)
    expect(route[0].from).toBe(10)
    expect(measure(route).length).toBe(2)
  })

  test('entalhe aberto para um lado: a ligação dá a volta por dentro', () => {
    const notch = [
      [0, 150],
      [250, 150],
      [250, 100],
      [0, 100],
    ]
    const outline = [[0, 0], [600, 0], [600, 250], [0, 250], ...notch]
    const regions = findRegions(slice([outline], range(5, 25, 50)))
    expect(regions.length).toBe(1)
    const crossings = (route) => {
      return route.slice(1).filter((leg, i) => {
        return [1, 2, 3, 4, 5, 6, 7, 8, 9].some((k) => {
          const x = route[i].to + ((leg.from - route[i].to) * k) / 10
          const y = route[i].y + ((leg.y - route[i].y) * k) / 10
          return !insideOf([outline], 1)([x, y])
        })
      }).length
    }
    expect(crossings(routeRegions(regions)) > 0).toBe(true)
    const route = routeRegions(regions, { inside: insideOf([outline], 1) })
    expectValid(route, regions)
    expect(crossings(route)).toBe(0)
  })

  test('a escala de x muda a decisão', () => {
    const rows = [
      [0, [[0, 2]]],
      [1, [[1.5, 4]]],
      [2, [[3, 4.5]]],
    ]
    for (const xScale of [0.01, 1, 80]) {
      const regions = findRegions(rows)
      const route = routeRegions(regions, { xScale })
      const { length } = measure(route, { xScale })
      expect(Math.abs(length - bruteForce(regions, { xScale }).length) < 1e-9 * length).toBe(true)
    }
    const turns = (xScale) => {
      const steps = [
        [0, [[0, 10]]],
        [1, [[9, 20]]],
        [20, [[0, 30]]],
      ]
      return routeRegions(findRegions(steps), { xScale }).map(({ from, to }) => from < to)
    }
    expect(turns(1)).toEqual([true, true, false])
  })
})

describe('routeRegions, várias regiões', () => {
  for (const [name, rings, n] of [
    ['U', U_SHAPE, 10],
    ['anel', RING, 12],
    ['C', C_SHAPE, 10],
  ]) {
    test(`${name}: nenhuma ligação sai da área`, () => {
      const inside = insideOf(rings)
      const regions = findRegions(slice(rings, range(n)))
      const route = routeRegions(regions, { inside })
      expectValid(route, regions)
      expect(measure(route, { inside }).bad).toBe(0)
    })
  }

  test('pente de 8 dentes, dos dois lados', () => {
    const rings = comb(8)
    const inside = insideOf(rings)
    for (const ys of [range(20), range(20).reverse()]) {
      const regions = findRegions(slice(rings, ys))
      expect(regions.length).toBe(9)
      const route = routeRegions(regions, { inside })
      expectValid(route, regions)
      const inOrder = regions.flatMap(({ id, passes }) => {
        return passes.map(({ y, x0, x1 }, i) => {
          return { region: id, y, from: i % 2 ? x1 : x0, to: i % 2 ? x0 : x1 }
        })
      })
      const [ours, naive] = [route, inOrder].map((legs) => measure(legs, { inside }))
      // De um dente para o seguinte sai-se sempre da área: aqui só se pode empatar.
      expect(ours.bad <= naive.bad).toBe(true)
      expect(measure(routeRegions(regions)).length < naive.length).toBe(true)
    }
  })

  test('duas ilhas: uma única ligação má', () => {
    const rings = [box(0, 0, 5, 6), box(9, 0, 14, 6)]
    const inside = insideOf(rings)
    const regions = findRegions(slice(rings, range(5)))
    const route = routeRegions(regions, { inside })
    expectValid(route, regions)
    expect(measure(route, { inside })).toEqual({ bad: 1, length: 4 + 4 + 4 })
  })

  test('subconjunto de regiões, com ids soltos', () => {
    const all = findRegions(slice(comb(8), range(20).reverse()))
    const some = [all[8], all[2], all[5]]
    const route = routeRegions(some, { inside: insideOf(comb(8)) })
    expectValid(route, some)
    const many = all.slice(1)
    expectValid(routeRegions(many), many)
  })

  test('igual à força bruta em casos pequenos ao acaso', () => {
    const random = randomFrom(7)
    let compared = 0
    let forced = 0
    while (compared < 300) {
      const rows = randomRows(random, 2 + Math.floor(random() * 4))
      const regions = findRegions(rows)
      const passes = regions.reduce((sum, region) => sum + region.passes.length, 0)
      if (!passes || regions.length > 5 || passes > 8) continue
      // Com uma só linha não há espaçamento, e o módulo amostra mais fino do que este teste.
      if (new Set(regions.flatMap(({ passes }) => passes.map(({ row }) => row))).size < 2) continue
      const wall = random() * 12
      const door = random() * 5
      const besideWall = ([x, y]) => Math.abs(x - wall) > 1.2 || Math.abs(y - door) < 1.2
      const options = {
        xScale: [1, 0.2, 2][compared % 3],
        // Uma parede com uma porta, para haver ligações boas e más.
        inside: compared % 2 ? besideWall : null,
      }
      const route = routeRegions(regions, options)
      expectValid(route, regions)
      const ours = measure(route, options)
      const best = bruteForce(regions, options)
      if (best.bad) forced++
      expect(ours.bad).toBe(best.bad)
      expect(Math.abs(ours.length - best.length) <= 1e-7 * (1 + best.length)).toBe(true)
      compared++
    }
    // Tem de haver casos em que nem a melhor rota evita sair da área.
    expect(forced > 10).toBe(true)
  })

  test('com muitas regiões nunca fica pior do que a ordem dada', () => {
    const random = randomFrom(11)
    const PENALTY = 1e6
    let compared = 0
    while (compared < 40) {
      const regions = findRegions(randomRows(random, 14))
      if (regions.length < 9) continue
      const wall = random() * 12
      const inside = compared % 2 ? ([x, y]) => Math.abs(x - wall) > 1.2 || y % 5 < 2 : null
      const route = routeRegions(regions, { inside })
      expectValid(route, regions)
      // Os melhores sentidos possíveis na ordem dada, cada região da primeira linha para a última.
      let ends = []
      const passes = regions.flatMap((region) => region.passes)
      passes.forEach(({ y, x0, x1 }, n) => {
        ends = [
          [x0, x1],
          [x1, x0],
        ].map(([from, to]) => {
          const leg = { y, from, to }
          if (n === 0) return { leg, cost: 0 }
          const costs = ends.map(({ leg: last, cost }) => {
            const penalty = inside && leaves(last, leg, inside) ? PENALTY : 0
            return cost + linkOf(last, leg) + penalty
          })
          return { leg, cost: Math.min(...costs) }
        })
      })
      const { bad, length } = measure(route, { inside })
      const given = Math.min(...ends.map(({ cost }) => cost))
      expect(bad * PENALTY + length <= given + 1e-6).toBe(true)
      compared++
    }
  })
})

describe('garantias', () => {
  const freeze = (value) => {
    if (value && typeof value === 'object') Object.values(Object.freeze(value)).forEach(freeze)
    return value
  }

  test('não altera as entradas e repete sempre a mesma resposta', () => {
    const rows = freeze(slice(comb(8), range(20)))
    const regions = freeze(findRegions(rows))
    const touches = regions.map((region) => [...region.touches])
    const options = freeze({ xScale: 1, inside: insideOf(comb(8)) })
    const first = routeRegions(regions, options)
    expect(routeRegions(regions, options)).toEqual(first)
    expect(routeRegions(findRegions(rows), options)).toEqual(first)
    expect(regions.map((region) => [...region.touches])).toEqual(touches)
  })

  test('empate: fica a região de id menor', () => {
    const rows = [
      [0, [[4, 6]]],
      [1, []],
      [
        2,
        [
          [0, 2],
          [8, 10],
        ],
      ],
    ]
    const [middle, left, right] = findRegions(rows)
    const symmetric = { ...left, passes: [{ ...right.passes[0] }] }
    const route = routeRegions([middle, right, symmetric])
    expect(route.map(({ region }) => region)).toEqual([0, 1, 2])
  })

  test('cada ligação só é testada uma vez', () => {
    // Troços irregulares: ligações diferentes não partilham pontos, por isso não há repetidos.
    const random = randomFrom(5)
    for (let n = 0; n < 20; n++) {
      const points = []
      routeRegions(findRegions(randomRows(random, 12)), {
        inside: (point) => {
          points.push(point.join())
          return point[0] % 3 > 0.5
        },
      })
      expect(new Set(points).size).toBe(points.length)
    }
  })

  test('numa área convexa quase só se testam as ligações do bordo', () => {
    let calls = 0
    const inside = () => {
      calls++
      return true
    }
    const regions = findRegions(range(200).map((y) => [y, [[0, 40]]]))
    expectBackAndForth(routeRegions(regions, { inside }))
    // 199 ligações de cada lado, com 2 pontos cada, e umas poucas de um lado ao outro.
    expect(calls < 1200).toBe(true)
  })

  test('velocidade', () => {
    const fastest = (work) => {
      const times = [1, 2, 3].map(() => {
        const start = performance.now()
        work()
        return performance.now() - start
      })
      return Math.min(...times)
    }
    const wavy = range(2500).map((y) => [y, [[Math.sin(y / 50), 40 + Math.cos(y / 90)]]])
    const long = findRegions(wavy)
    expectFast(
      fastest(() => routeRegions(long)),
      100,
      'rota: 2500 linhas',
    )
    const random = randomFrom(3)
    const rows = range(120).map((y, i) => {
      if (i % 21 === 20) return [y, []]
      return [y, range(12, 0, 10).map((x) => [x + random(), x + 6 + random()])]
    })
    const many = findRegions(rows)
    expect(many.length).toBe(72)
    expectFast(
      fastest(() => routeRegions(many)),
      200,
      'rota: 72 regiões',
    )
  })
})

describe('zona a não sobrevoar, sem seguimento de terreno (#186)', () => {
  test('a rota passa ao lado da zona sempre que há por onde', () => {
    const ll = ([x, y]) => [-8 + x / 86500, 39 + y / 111000]
    let crossed = 0
    for (let k = 0; k < 40; k++) {
      const [cx, cy] = [350 + 9 * k, 620 - 8 * k]
      const hole = [
        [cx - 90, cy - 70],
        [cx + 90, cy - 50],
        [cx + 60, cy + 80],
        [cx - 80, cy + 60],
      ].map(ll)
      const r = planMissionFromProject({
        drone: { aircraftId: 'M3E', payloadId: 'M3E_WIDE' },
        ring: box(0, 0, 1000, 900).map(ll),
        holes: [hole],
        bases: [],
        params: { altitude: 80, angle: (k * 37) % 180 },
        split: { mode: 'none', noFlyZones: [0] },
      })
      crossed += routeCrossings(r.planOk.waypoints, r.noFly.zones).n
    }
    expect(crossed).toBe(0)
  })
})
