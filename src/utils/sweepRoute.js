/**
 * Ordem de voo das passagens de uma área varrida por linhas paralelas.
 *
 * Decomposição boustrophedon (Choset e Pignon, 1998): há uma região nova sempre que a linha se
 * parte, se junta, aparece ou desaparece. Depois escolhe-se a ordem das regiões e o sentido de
 * cada passagem. Contam primeiro as ligações que saem da área, dentro e fora das regiões, e só
 * depois o comprimento. Como muitas ligações seguem o bordo, `inside` deve ter folga na fronteira.
 *
 * @typedef {{ row: number, y: number, x0: number, x1: number }} Pass
 * @typedef {{ id: number, passes: Pass[], touches: Set<number> }} Region
 * @typedef {{ region: number, row: number, y: number, from: number, to: number }} Leg
 * @typedef {{ enter: number, leave: number, bad: number, length: number, sides: number[] }} Stop
 *   uma região voada de um canto a outro; `sides` é o lado de entrada por linha, de cima para baixo
 */

// Até aqui a solução exacta custa poucos milissegundos e poucos testes de `inside`.
const EXACT_LIMIT = 8
const TOLERANCE = 1e-9
const MAX_SAMPLES = 96
const MAX_ROUNDS = 30
const MAX_MOVED = 3
const NEARBY = 8
const MAX_STARTS = 6
const MAX_IMPROVED = 3
// Melhorar custa o quadrado das regiões: com muitas, melhoram-se menos construções.
const IMPROVED_REGIONS = 100

/**
 * @param {Array<[number, Array<[number, number]>]>} rows
 * @param {{ minOverlap?: number }} [options]
 * @returns {Region[]}
 */
export function findRegions(rows, { minOverlap = 0 } = {}) {
  const regions = []
  let previous = []
  let previousOwners = []
  rows.forEach(([y, pieces], row) => {
    const pairs = connectedPairs(previous, pieces, minOverlap)
    const above = new Array(previous.length).fill(0)
    const below = new Array(pieces.length).fill(0)
    for (const [i, j] of pairs) {
      above[i]++
      below[j]++
    }
    const owners = new Array(pieces.length).fill(null)
    // Só a ligação de um para um continua a região; tudo o resto é divisão ou junção.
    for (const [i, j] of pairs) {
      if (above[i] === 1 && below[j] === 1) owners[j] = previousOwners[i]
    }
    pieces.forEach(([x0, x1], j) => {
      if (!owners[j]) {
        owners[j] = { id: regions.length, passes: [], touches: new Set() }
        regions.push(owners[j])
      }
      owners[j].passes.push({ row, y, x0, x1 })
    })
    for (const [i, j] of pairs) {
      if (owners[j] === previousOwners[i]) continue
      owners[j].touches.add(previousOwners[i].id)
      previousOwners[i].touches.add(owners[j].id)
    }
    previous = pieces
    previousOwners = owners
  })
  return regions
}

/** Pares [i, j] de troços sobrepostos; as listas estão ordenadas, bastam dois ponteiros. */
function connectedPairs(upper, lower, minOverlap) {
  const pairs = []
  let i = 0
  let j = 0
  while (i < upper.length && j < lower.length) {
    const overlap = Math.min(upper[i][1], lower[j][1]) - Math.max(upper[i][0], lower[j][0])
    if (overlap > minOverlap) pairs.push([i, j])
    if (upper[i][1] <= lower[j][1]) i++
    else j++
  }
  return pairs
}

/**
 * A rota começa no canto que der a melhor solução, seja qual for a região.
 * @param {Region[]} regions
 * @param {{ xScale?: number, inside?: ((point: [number, number]) => boolean) | null,
 *   from?: [number, number] | null, to?: Array<[number, number]> }} [options]
 *   `from`: de onde se vem; `to`: os pontos onde pode começar o que se voa a seguir. A
 *   ligação a eles conta como as outras
 * @returns {Leg[]}
 */
export function routeRegions(regions, { xScale = 1, inside = null, from = null, to = [] } = {}) {
  if (!regions.length) return []
  const net = buildNetwork(regions, xScale, inside, { from, to })
  const stops = regions.length <= EXACT_LIMIT ? exactStops(net) : heuristicStops(net)
  return stops.flatMap((stop) => flyRegion(regions[regionOf(stop.enter)], stop))
}

/**
 * Quantas ligações de uma rota saem da área.
 * @param {Array<{ y: number, from: number, to: number }>} legs
 * @param {{ xScale?: number, inside: (point: [number, number]) => boolean }} options
 */
export function countLeaving(legs, { xScale = 1, inside }) {
  const ys = [...new Set(legs.map((leg) => leg.y))].sort((a, b) => a - b)
  const spacing = ys.reduce((least, y, i) => (i ? Math.min(least, y - ys[i - 1]) : least), Infinity)
  const leavesArea = areaTest(inside, spacing === Infinity ? 0 : spacing, xScale)
  return legs.filter(
    ({ y, from }, i) => i > 0 && leavesArea([legs[i - 1].to, legs[i - 1].y], [from, y]),
  ).length
}

/** Menos ligações más primeiro, depois menos comprimento; a folga evita que o ruído decida. */
function isBetter(bad, length, than) {
  if (bad !== than.bad) return bad < than.bad
  if (than.length === Infinity) return length < Infinity
  return length < than.length - TOLERANCE * (length + than.length)
}

// Canto = 4 * região + 2 * (última linha) + (lado x1).
const regionOf = (corner) => corner >> 2
const isLastRow = (corner) => (corner >> 1) & 1

/** Tudo o que a escolha da ordem precisa: cantos, planos por dentro e ligações entre regiões. */
function buildNetwork(regions, xScale, inside, { from, to }) {
  const leavesArea = inside ? areaTest(inside, rowSpacing(regions), xScale) : () => false
  const corners = regions.flatMap(({ passes }) =>
    [passes[0], passes[passes.length - 1]].flatMap(({ y, x0, x1 }) => [
      [x0, y],
      [x1, y],
    ]),
  )
  const linkLength = (a, b) => distance(corners[a], corners[b], xScale)

  const stopsOf = regions.map(({ passes }, region) => {
    const down = planRegion(passes, xScale, leavesArea).map(({ enter, leave, ...plan }) => {
      return { ...plan, enter: 4 * region + enter, leave: 4 * region + 2 + leave }
    })
    // De baixo para cima é o mesmo plano ao contrário; com uma só linha não há baixo nem cima.
    const up = down.map((stop) => ({ ...stop, enter: stop.leave, leave: stop.enter }))
    up.sort((a, b) => a.enter - b.enter)
    return passes.length > 1 ? [...down, ...up] : down
  })

  // Numa região de uma só linha, a primeira e a última são a mesma.
  const sameCorner = (corner) =>
    regions[regionOf(corner)].passes.length > 1 ? corner : corner & ~2
  const known = new Map()
  const isBad = (a, b) => {
    if (!inside) return false
    // Ordenados, para a ligação e a sua inversa darem a mesma resposta com um só teste.
    const [from, to] = [sameCorner(a), sameCorner(b)].sort((p, q) => p - q)
    const key = from * corners.length + to
    if (!known.has(key)) known.set(key, leavesArea(corners[from], corners[to]))
    return known.get(key)
  }
  const byId = regions.map((_, i) => i).sort((a, b) => regions[a].id - regions[b].id)
  /** A ligação de um canto ao melhor destes pontos de fora da rota. */
  const linkTo = (points) => (corner) =>
    points
      .map((p) => ({
        bad: leavesArea(p, corners[corner]) ? 1 : 0,
        length: distance(p, corners[corner], xScale),
      }))
      .reduce((a, b) => (isBetter(b.bad, b.length, a) ? b : a), { bad: Infinity, length: Infinity })
  const none = () => ({ bad: 0, length: 0 })
  return {
    regions,
    byId,
    stopsOf,
    linkLength,
    inside,
    isBad,
    linkIn: from ? linkTo([from]) : none,
    linkOut: to.length ? linkTo(to) : none,
  }
}

/** Mais rápido do que Math.hypot, e aqui não há risco de overflow. */
function distance([ax, ay], [bx, by], xScale) {
  const dx = (bx - ax) * xScale
  const dy = by - ay
  return Math.sqrt(dx * dx + dy * dy)
}

/** Menor distância entre linhas, contando com as linhas que faltam no meio. */
function rowSpacing(regions) {
  const yByRow = new Map()
  for (const { passes } of regions) for (const { row, y } of passes) yByRow.set(row, y)
  const rows = [...yByRow].sort((a, b) => a[0] - b[0])
  let spacing = Infinity
  for (let i = 1; i < rows.length; i++) {
    const gap = Math.abs(rows[i][1] - rows[i - 1][1]) / (rows[i][0] - rows[i - 1][0])
    spacing = Math.min(spacing, gap)
  }
  // Uma só linha não diz o espaçamento: usa-se o máximo de amostras.
  return spacing === Infinity ? 0 : spacing
}

/**
 * Diz se uma ligação sai da área. Começa pelo meio e vai refinando, porque é aí que uma ligação má
 * costuma sair. As pontas não se testam: são pontas de passagens, comuns a todas as opções.
 */
function areaTest(inside, spacing, xScale) {
  return (a, b) => {
    // Arredondar, em vez de subir, poupa um teste nas ligações curtas ao longo do bordo.
    const wanted = Math.round((3 * distance(a, b, xScale)) / spacing)
    const samples = Math.min(MAX_SAMPLES, Math.max(2, wanted))
    let stride = 1
    while (stride * 2 < samples) stride *= 2
    for (; stride >= 1; stride /= 2) {
      for (let i = stride; i < samples; i += 2 * stride) {
        const t = i / samples
        if (!inside([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])) return true
      }
    }
    return false
  }
}

/**
 * Melhores sentidos por dentro, da primeira linha para a última, por lado de entrada e de saída.
 * Supõe boas as ligações por testar, testa só as dos planos escolhidos e repete se alguma for má:
 * o plano que resiste é o melhor, e quase nenhuma ligação comprida chega a ser testada.
 */
function planRegion(passes, xScale, leavesArea) {
  const last = passes.length - 1
  /** @returns {[number, number]} */
  const point = (i, side) => [side ? passes[i].x1 : passes[i].x0, passes[i].y]
  // Ligação = 4 * linha + 2 * (entrou por x1) + (entra na seguinte por x1).
  /** @returns {[[number, number], [number, number]]} */
  const ends = (link) => {
    const i = link >> 2
    return [point(i, link & 2 ? 0 : 1), point(i + 1, link & 1)]
  }
  const lengths = Float64Array.from({ length: 4 * last }, (_, k) => distance(...ends(k), xScale))
  const bad = new Uint8Array(4 * last)
  const tested = new Uint8Array(4 * last)

  /** Programação dinâmica da última linha para a primeira; o estado é o lado da entrada. */
  const planTo = (leave) => {
    const nextSide = new Uint8Array(2 * last)
    const none = { bad: Infinity, length: Infinity }
    const done = { bad: 0, length: 0 }
    let costs = leave ? [done, none] : [none, done]
    for (let i = last - 1; i >= 0; i--) {
      costs = [0, 1].map((enter) => {
        const [viaX0, viaX1] = costs.map((rest, side) => {
          const link = 4 * i + 2 * enter + side
          return { bad: rest.bad + bad[link], length: rest.length + lengths[link] }
        })
        const pick = isBetter(viaX1.bad, viaX1.length, viaX0) ? 1 : 0
        nextSide[2 * i + enter] = pick
        return pick ? viaX1 : viaX0
      })
    }
    return [0, 1]
      .filter((enter) => costs[enter].length < Infinity)
      .map((enter) => {
        const sides = [enter]
        for (let i = 0; i < last; i++) sides.push(nextSide[2 * i + sides[i]])
        return { ...costs[enter], enter, leave, sides }
      })
  }
  /** Devolve se apareceu alguma ligação má, que obriga a refazer o plano. */
  const findsBad = ({ sides }) => {
    let found = false
    for (let i = 0; i < last; i++) {
      const link = 4 * i + 2 * sides[i] + sides[i + 1]
      if (tested[link]) continue
      tested[link] = 1
      bad[link] = leavesArea(...ends(link)) ? 1 : 0
      if (bad[link]) found = true
    }
    return found
  }
  const plans = [1, 0].flatMap((leave) => {
    let found = planTo(leave)
    while (found.map(findsBad).includes(true)) found = planTo(leave)
    return found
  })
  return plans.sort((a, b) => a.enter - b.enter)
}

function flyRegion({ id, passes }, { enter, sides }) {
  const legs = passes.map(({ row, y, x0, x1 }, i) => {
    const [from, to] = sides[i] ? [x1, x0] : [x0, x1]
    return { region: id, row, y, from, to }
  })
  if (!isLastRow(enter)) return legs
  return legs.reverse().map((leg) => ({ ...leg, from: leg.to, to: leg.from }))
}

/**
 * Melhor continuação a partir de cada estado, com memória. Resolver do fim para o princípio faz
 * com que os empates caiam na primeira opção da rota, e não na última.
 * `starts` e `successors(state)` são pares [região, estado seguinte], por ordem de preferência.
 */
function bestStops(net, starts, successors) {
  const memo = new Map()
  const width = 4 * net.regions.length
  const bestAfter = (state, corner) => {
    const key = state * width + corner
    if (!memo.has(key)) memo.set(key, choose(successors(state), corner))
    return memo.get(key)
  }
  const choose = (options, corner) => {
    if (!options.length) return { ...net.linkOut(corner), stop: null, next: null }
    let best = { bad: Infinity, length: Infinity, stop: null, next: null }
    for (const [region, state] of options) {
      for (const stop of net.stopsOf[region]) {
        const next = bestAfter(state, stop.leave)
        const first = corner === null ? net.linkIn(stop.enter) : null
        const link = first ? first.length : net.linkLength(corner, stop.enter)
        const length = link + stop.length + next.length
        let bad = stop.bad + next.bad + (first?.bad ?? 0)
        // Só vale a pena testar a ligação se, sendo boa, melhorar o que já há.
        if (!isBetter(bad, length, best)) continue
        if (corner !== null && net.isBad(corner, stop.enter)) bad++
        if (isBetter(bad, length, best)) best = { bad, length, stop, next }
      }
    }
    return best
  }
  const best = choose(starts, null)
  const stops = []
  for (let node = best; node.stop; node = node.next) stops.push(node.stop)
  return { bad: best.bad, length: best.length, stops }
}

/** Todas as ordens, com o conjunto de regiões já voadas como estado. */
function exactStops(net) {
  const successors = (flown) =>
    net.byId.filter((i) => !(flown & (1 << i))).map((i) => [i, flown | (1 << i)])
  const starts = net.regions.map((_, i) => [i, 1 << i])
  return bestStops(net, starts, successors).stops
}

/** Ordem fixa: só se escolhem as entradas e as saídas. */
const orderedStops = (net, order) =>
  bestStops(net, [[order[0], 1]], (i) => (i < order.length ? [[order[i], i + 1]] : []))

/**
 * Várias construções a partir de regiões espalhadas pela área; só as mais prometedoras se melhoram.
 * A ordem dada entra sempre, para o resultado nunca ficar pior do que ela.
 */
function heuristicStops(fullNet) {
  const net = fullNet.inside ? { ...fullNet, isBad: testOnlyNearby(fullNet) } : fullNet
  const given = net.regions.map((_, i) => i)
  const starts = given.filter((i) => i % Math.ceil(given.length / MAX_STARTS) === 0)
  const built = starts
    .flatMap((start) => [greedyOrder(net, start, true), greedyOrder(net, start, false)])
    .map((order) => orderedStops(net, order))
    .sort((a, b) => a.bad - b.bad || a.length - b.length)
  const affordable = Math.max(1, Math.floor(IMPROVED_REGIONS / given.length))
  return [orderedStops(net, given), ...built.slice(0, Math.min(MAX_IMPROVED, affordable))]
    .map((tour) => improve(net, tour))
    .reduce((best, tour) => (isBetter(tour.bad, tour.length, best) ? tour : best)).stops
}

/**
 * Com muitas regiões, testar todos os pares custava segundos. As ligações compridas dão-se como
 * más sem teste; as da ordem dada testam-se sempre, para a comparação com ela ser verdadeira.
 */
function testOnlyNearby({ regions, linkLength, isBad }) {
  const corners = [0, 1, 2, 3]
  const nearby = regions.map((region, i) => {
    const gapTo = (j) =>
      Math.min(...corners.flatMap((a) => corners.map((b) => linkLength(4 * i + a, 4 * j + b))))
    const gaps = regions.map((_, j) => [gapTo(j), j]).filter(([, j]) => j !== i)
    gaps.sort((a, b) => a[0] - b[0] || a[1] - b[1])
    const near = new Set(gaps.slice(0, NEARBY).map(([, j]) => j)).add(i - 1).add(i + 1)
    regions.forEach(({ id }, j) => region.touches.has(id) && near.add(j))
    return near
  })
  return (a, b) => {
    const [from, to] = [regionOf(a), regionOf(b)]
    return (!nearby[from].has(to) && !nearby[to].has(from)) || isBad(a, b)
  }
}

/** Segue para a região mais próxima, de preferência uma vizinha no grafo de adjacência. */
function greedyOrder({ regions, byId, stopsOf, linkLength, isBad }, start, followGraph) {
  // Para cada entrada basta a saída mais curta.
  const cheapest = stopsOf.map((stops) =>
    stops.filter((a) => !stops.some((b) => b.enter === a.enter && isBetter(b.bad, b.length, a))),
  )
  const pending = new Set(byId)
  const order = []
  let stop = cheapest[start][0]
  while (stop) {
    const { leave } = stop
    const here = regionOf(leave)
    order.push(here)
    pending.delete(here)
    let best = { bad: Infinity, length: Infinity }
    stop = null
    for (const region of pending) {
      const far = followGraph && !regions[here].touches.has(regions[region].id) ? 1 : 0
      for (const next of cheapest[region]) {
        const length = linkLength(leave, next.enter)
        if (!isBetter(far, length, best)) continue
        const bad = far + (isBad(leave, next.enter) ? 2 : 0)
        if (!isBetter(bad, length, best)) continue
        best = { bad, length }
        stop = next
      }
    }
  }
  return order
}

/** Alterna trocas na ordem com a escolha óptima das entradas, até nenhuma ajudar. */
function improve(net, tour) {
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const order = improveOrder(net, tour.stops).map(({ enter }) => regionOf(enter))
    const next = orderedStops(net, order)
    if (!isBetter(next.bad, next.length, tour)) break
    tour = next
  }
  return tour
}

/** Uma volta por todas as inversões de um trecho e mudanças de lugar de trechos curtos. */
function improveOrder({ linkLength, isBad }, initial) {
  let stops = initial
  // As ligações vêm aos pares de cantos seguidos; `undefined` é antes do início ou depois do fim.
  const sumLinks = (links, value) => {
    let sum = 0
    for (let i = 0; i < links.length; i += 2) {
      const [a, b] = [links[i], links[i + 1]]
      if (a !== undefined && b !== undefined) sum += value(a, b)
    }
    return sum
  }
  const countBad = (links) => sumLinks(links, (a, b) => (isBad(a, b) ? 1 : 0))
  const isGain = (removed, added) => {
    const now = { bad: countBad(removed), length: sumLinks(removed, linkLength) }
    const length = sumLinks(added, linkLength)
    return isBetter(0, length, now) && isBetter(countBad(added), length, now)
  }
  const part = (start, end, flip) => {
    const segment = stops.slice(start, end)
    if (!flip) return segment
    return segment.map(({ enter, leave }) => ({ enter: leave, leave: enter })).reverse()
  }
  const replace = (start, end, middle) => {
    stops = [...stops.slice(0, start), ...middle, ...stops.slice(end)]
  }

  const tryReverse = (start, end) => {
    const before = stops[start - 1]?.leave
    const after = stops[end]?.enter
    const first = stops[start].enter
    const last = stops[end - 1].leave
    if (isGain([before, first, last, after], [before, last, first, after])) {
      replace(start, end, part(start, end, true))
    }
  }
  /** Troca de lugar os trechos [start, cut[ e [cut, end[, virando um deles se for pedido. */
  const trySwap = (start, cut, end, flipHead, flipTail) => {
    const before = stops[start - 1]?.leave
    const after = stops[end]?.enter
    const head = [stops[start].enter, stops[cut - 1].leave]
    const tail = [stops[cut].enter, stops[end - 1].leave]
    const removed = [before, head[0], head[1], tail[0], tail[1], after]
    if (flipHead) head.reverse()
    if (flipTail) tail.reverse()
    if (isGain(removed, [before, tail[0], tail[1], head[0], head[1], after])) {
      replace(start, end, [...part(cut, end, flipTail), ...part(start, cut, flipHead)])
    }
  }

  for (let start = 0; start < stops.length; start++) {
    for (let end = start + 1; end <= stops.length; end++) {
      tryReverse(start, end)
      for (let moved = 1; moved <= MAX_MOVED && moved < end - start; moved++) {
        for (const flip of [false, true]) {
          trySwap(start, start + moved, end, flip, false)
          trySwap(start, end - moved, end, false, flip)
        }
      }
    }
  }
  return stops
}
