/**
 * Verificações da área e do magnetómetro, uma função por garantia, sobre o
 * contexto de planear.mjs. Para acrescentar uma: escrever a função e pô-la em
 * VERIFICACOES, no fim.
 */
import { routeCrossings, noFlyZones } from '../../src/mission/noFly.js'
import { enclosingRadius, flightRadiusFor } from '../../src/mission/takeoffZones.js'
import { aviso, erro, erroSe } from './achados.mjs'
import { FORMAS, dimensoes, metros } from './formas.mjs'
import { dentro, distSegmento, distanciaFora, rotaAmostrada } from './geometria.mjs'
import { RAIO_ZONA_M, planear } from './planear.mjs'
import { VERIFICACOES_BLOCOS } from './verificacoes-blocos.mjs'
import {
  estatisticasFinitas,
  folgaAoSolo,
  tempoPositivo,
  verificarVoo,
} from './verificacoes-voo.mjs'

// margem entre a zona a não sobrevoar e a rota (m), a da aplicação
const MARGEM_ZONA_M = 10

/** Pediu-se seguimento de terreno sobre um relevo bom: tem de haver resultado. */
function* terrenoCalculado({ c, relevo }) {
  if (c.tf && (!relevo || relevo.error)) yield erro(`terreno:${relevo?.error ?? 'sem-resultado'}`)
}

/** Uma divisão pedida faz-se, e dá pelo menos um voo. */
function* divisaoFeita({ c, blocos }) {
  if (blocos && blocos.length === 0) yield erro('sem-voos')
  if (blocos === null && c.split !== 'none') yield erro('divisao-ignorada', c.split)
}

function* estatisticas({ plan }) {
  const chaves = ['flightTimeS', 'pathLengthM', 'totalLineLengthM', 'areaHa', 'photoCount']
  yield* estatisticasFinitas(plan.stats, chaves)
}

/** O preflight corre até ao fim: uma excepção deixava o operador sem avisos. */
function* preflightCorre({ preflight }) {
  if (preflight.excepcao) yield erro('preflight-excepcao', preflight.excepcao.stack?.slice(0, 300))
}

/** Cada voo tem rota e tempo: um voo vazio era um ficheiro que não se voa. */
function* voosComRota({ semRota }) {
  for (const rotulo of semRota) yield erro('voo-vazio', rotulo)
}
function* voosComTempo({ voos }) {
  for (const { b, rotulo } of voos) yield* tempoPositivo(b.timeS, `${rotulo}: ${b.timeS}`)
}

function* cadaVoo({ voos }) {
  for (const voo of voos) yield* verificarVoo(voo)
}

/**
 * Cada voo cabe na bateria, com a descolagem, a aterragem e a ida e volta à
 * base. O que não cabe tem sempre de ter aviso no preflight; nas divisões que
 * cortam pela bateria é também um AVISO, porque a divisão devia tê-lo evitado
 * (uma linha só não se corta).
 */
function* bateria({ c, r, voos, blocos, disposicao, overheadS, preflight }) {
  const limiteS = r.batteryMin * 60
  const codigos = [
    'battery-block',
    'battery-block-grid',
    'battery-block-base',
    'block-base-unreachable',
  ]
  for (const { b, rotulo } of voos) {
    const transitoS = disposicao?.hasBases
      ? disposicao.byBlock[b.id].transitS
      : (b.selfTransitS ?? b.transitS ?? 0)
    const total = b.timeS + overheadS + transitoS
    if (!(total > limiteS + 1)) continue
    const minutos = (total / 60).toFixed(1)
    const texto = `${rotulo}: ${minutos} min para ${r.batteryMin} (linhas ${b.lines.length})`
    const avisado =
      preflight.avisos.some((x) => codigos.includes(x.code) && x.params.id === b.id) ||
      (!blocos && preflight.avisos.some((x) => x.code === 'battery'))
    if (!avisado) yield erro('bateria-excedida-sem-aviso', texto)
    if (['lines', 'blocks', 'battery'].includes(c.split)) {
      const suas = b.lines.slice(0, b.controlFrom ?? b.lines.length).length
      const contas = `${c.nb ? 'com-base' : 'sem-base'}${c.tf ? '+relevo' : ''}`
      yield aviso(`bateria-excedida:${c.split}:${suas <= 1 ? 'linha-unica' : contas}`, texto)
    }
  }
}

const temCalibracao = (b, linhasCal) => b.lines.some((s) => linhasCal.has(s))

/**
 * Há um sítio na zona de descolagem de onde se vê o voo todo: o voo cabe num
 * círculo com o alcance visual menos o raio da zona. Os blocos, a bateria e o
 * mosaico garantem-no (ERRO); as outras divisões não limitam o tamanho
 * (AVISO), mas o preflight tem de o dizer (`SEM-AVISO`). O voo só com a figura de
 * calibração vê-se do ponto de calibração: conta o alcance inteiro.
 */
function* cabeNoRaio({ c, plan, voos, preflight, linhasCal }) {
  const figura = new Set(plan.lines.slice(0, plan.calFigure ?? plan.calLines ?? 0))
  const codigos = [
    'vlos-no-base',
    'vlos-no-base-grid',
    'vlos-zone-short',
    'route-vlos',
    'route-vlos-split',
  ]
  const porVoo = ['block-vlos', 'block-vlos-split', 'block-vlos-split-grid', 'block-vlos-zone']
  for (const { b, rotulo, waypoints } of voos) {
    const soFigura = b.lines.every((s) => figura.has(s))
    const maximo = soFigura ? c.vlos : flightRadiusFor(c.vlos, RAIO_ZONA_M)
    const raio = enclosingRadius(waypoints)
    if (!(raio > maximo + 1)) continue
    const avisado = preflight.avisos.some((x) =>
      soFigura
        ? x.code === 'mag-cal-vlos'
        : codigos.includes(x.code) || (porVoo.includes(x.code) && x.params.id === b.id),
    )
    const comprida = b.lines.some((l) => enclosingRadius(l) > maximo)
    const classe = [
      `fora-do-raio:${c.split}:${comprida ? 'linha-comprida' : 'evitavel'}`,
      temCalibracao(b, linhasCal) ? ':cal' : '',
      c.nb ? ':com-base' : '',
      avisado ? '' : ':SEM-AVISO',
    ].join('')
    const limitada = ['blocks', 'battery', 'tiles'].includes(c.split)
    yield erroSe(limitada, classe, `${rotulo}: raio ${raio.toFixed(0)} m para ${maximo}`)
  }
}

/**
 * Com bases, a figura de calibração é um voo só seu, a partir de uma base (#268): se
 * dela não se vê inteira, há um aviso.
 */
function* calibracaoDaBase({ c, plan, voos, disposicao, preflight }) {
  const figura = new Set(plan.lines.slice(0, plan.calFigure ?? plan.calLines ?? 0))
  if (!disposicao?.hasBases || !figura.size) return
  for (const { b, rotulo } of voos) {
    if (!temCalibracao(b, figura)) continue
    if (!b.calibrationOnly) yield erro(`calibracao-com-linhas:${c.split}:com-base`, rotulo)
    const { baseId, withinVlos } = disposicao.byBlock[b.id]
    if (!baseId) yield erro('calibracao-sem-base', rotulo)
    const codigos = ['mag-cal-base-vlos', 'mag-cal-vlos']
    if (!withinVlos && !preflight.avisos.some((x) => codigos.includes(x.code)))
      yield erro('calibracao-fora-do-alcance-sem-aviso', rotulo)
  }
}

/**
 * O voo não é maior do que o próprio alcance visual: aí nem a melhor posição
 * serve. Com 1 % de folga. ERRO nas divisões que limitam o tamanho do voo.
 */
function* cabeNoAlcanceVisual({ c, voos, blocos, preflight, linhasCal }) {
  for (const { b, rotulo, waypoints } of voos) {
    const raio = enclosingRadius(waypoints)
    if (!(raio > c.vlos * 1.01)) continue
    const avisado = preflight.avisos.some(
      (x) =>
        x.code.startsWith('vlos-no-base') ||
        (x.code.startsWith('block-vlos') && x.params.id === b.id),
    )
    const texto = `${rotulo}: raio ${raio.toFixed(0)} m para ${c.vlos}`
    yield aviso(`vlos-excedido:${c.split}${avisado || !blocos ? '' : ':sem-aviso'}`, texto)
    if (['blocks', 'battery', 'tiles'].includes(c.split)) {
      const cal = temCalibracao(b, linhasCal) ? ':com-calibracao' : ''
      yield erro(`voo-maior-do-que-o-vlos:${c.split}${cal}`, texto)
    }
  }
}

function* folga({ r, voos, comRelevo }) {
  if (!comRelevo) return
  for (const voo of voos) {
    if (!Number.isFinite(voo.refElev)) continue
    yield* folgaAoSolo(voo, voo.refElev, r.params.altitude, { maxSamples: 100000 })
  }
}

/**
 * A rota não passa por cima de uma zona a não sobrevoar. Com relevo as ligações
 * contornam a zona e um atravessamento é um ERRO; em plano a aplicação só avisa.
 * O mesmo na ida da base e na volta, a direito até à rota (#279): se atravessam uma
 * zona, o preflight tem de bloquear.
 */
function* zonaInterdita({ c, r, voos }) {
  if (!r.noFly) return
  const zonas = noFlyZones(r.holes, [0], MARGEM_ZONA_M)
  for (const { waypoints, rotulo, transito } of voos) {
    const { n } = routeCrossings(waypoints, zonas)
    const classe = `atravessa-zona-interdita:${c.tf ? 'com-relevo' : 'plano'}`
    if (n) yield erroSe(c.tf, classe, `${rotulo}: ${n}`)
    if (!transito?.base || transito.problem) continue
    const pernas = [
      [transito.base, waypoints[0]],
      [waypoints[waypoints.length - 1], transito.base],
    ]
    const k = pernas.reduce((s, p) => s + routeCrossings(p, zonas).n, 0)
    if (k) yield erro('transito-atravessa-zona-interdita', `${rotulo}: ${k}`)
  }
}

/** O número do voo é a chave das bases, das cores e dos ficheiros. */
function* numerosUnicos({ blocos }) {
  if (blocos && new Set(blocos.map((b) => b.id)).size !== blocos.length) yield erro('ids-repetidos')
}

/** Cada linha do plano fica nalgum voo (as células do mosaico têm as suas). */
function* linhasVoadas({ c, plan, blocos }) {
  if (!blocos || plan.cellPlans) return
  // o controlo do magnetómetro corta-se por voo: não se procura a linha inteira
  const semControlo = plan.tieStartLine != null && c.kind === 'mag'
  const linhas = plan.lines.slice(0, semControlo ? plan.tieStartLine : plan.lines.length)
  const voadas = new Set(blocos.flatMap((b) => b.lines))
  const faltam = linhas.filter((s) => !voadas.has(s)).length
  if (faltam) yield erro('linhas-sem-voo', `${faltam}/${linhas.length}`)
}

/**
 * A área fica coberta: numa malha de 15 x 13 pontos, cada ponto da área está a
 * menos de 0,75 espaçamentos (e 2 m) de uma linha voada. Meio espaçamento era o
 * ideal; a folga deixa passar as faixas cortadas em oblíquo.
 */
function* areaCoberta({ c, r, lista }) {
  const { ring, holes = [] } = FORMAS[c.shape]
  const [w, h] = dimensoes(c.shape)
  const linhas = lista.flatMap((b) => b.lines.map((s) => [metros(s[0]), metros(s[s.length - 1])]))
  // à volta de uma zona a não sobrevoar falta a margem, o prolongamento e uma faixa
  const afastado = r.noFly ? MARGEM_ZONA_M * 1.3 + (r.params.overshoot || 0) + r.spacingM : 0
  let pontos = 0
  let falhas = 0
  let piorM = 0
  let onde = null
  for (let i = 0; i < 15; i++) {
    for (let j = 0; j < 13; j++) {
      const p = [((i + 0.5) * w) / 15, ((j + 0.5) * h) / 13]
      if (!dentro(p, ring) || holes.some((b) => distanciaFora(p, b) <= afastado)) continue
      pontos++
      let d = Infinity
      for (const [a, b] of linhas) {
        d = Math.min(d, distSegmento(p, a, b))
        if (d < 0.5 * r.spacingM) break
      }
      if (d <= 0.75 * r.spacingM + 2) continue
      falhas++
      if (d > piorM) {
        piorM = d
        onde = p
      }
    }
  }
  if (!falhas) return
  const pior = `pior ${piorM.toFixed(0)} m (espaçamento ${r.spacingM.toFixed(0)})`
  const texto = `${falhas}/${pontos} pontos; ${pior} em ${onde?.map(Math.round)}`
  yield erro('area-por-cobrir', texto, { falhas, piorM, espacamentoM: r.spacingM })
}

/**
 * Um voo não sai do seu bloco: nas divisões com células, nenhum waypoint fica
 * fora da célula além do que se pediu (prolongamento, margem, 50 m de controlo
 * no magnetómetro). As ligações que saem são um AVISO.
 */
function* vooNaSuaCelula({ c, r, blocos, voos }) {
  if (!['battery', 'tiles'].includes(c.split) || !blocos) return
  const p = r.params
  const previsto =
    (p.overshoot || 0) +
    (c.kind === 'mag' ? 50 : 0) +
    (p.bufferM || 0) +
    ((p.bufferPct || 0) / 100) * (r.tileSide ?? 0)
  const waypoint = { m: 0, voo: '' }
  const ligacao = { m: 0, voo: '' }
  const medir = (pior, pontos, celula, id) => {
    for (const q of pontos) {
      const m = distanciaFora(q, celula)
      if (m > pior.m) Object.assign(pior, { m, voo: id })
    }
  }
  for (const { b, waypoints } of voos) {
    if (!b.cellRing) continue
    const celula = b.cellRing.map(metros)
    medir(waypoint, b.waypoints.map(metros), celula, b.id)
    medir(ligacao, rotaAmostrada(waypoints), celula, b.id)
  }
  const texto = ({ m, voo }) => `voo ${voo}: ${m.toFixed(1)} m (previsto ${previsto.toFixed(0)}`
  if (waypoint.m > previsto + 2) {
    const espacamento = `, espaçamento ${r.spacingM.toFixed(0)})`
    yield erro(`waypoint-fora-da-celula:${c.split}`, texto(waypoint) + espacamento)
  } else if (ligacao.m > previsto + 2) {
    yield aviso(`ligacao-fora-da-celula:${c.split}`, `${texto(ligacao)})`)
  }
}

/**
 * A linha de referência do magnetómetro é uma marca no relatório: ligá-la não
 * muda os voos dos blocos. Na divisão por linhas pode mudar (AVISO), mas nunca
 * levar os voos para lá do alcance visual.
 */
function* referenciaNaoMudaOsVoos({ c, blocos }) {
  if (c.kind !== 'mag' || !c.opt.endsWith('ref')) return
  if (!['blocks', 'lines'].includes(c.split)) return
  const antes = planear(c, { magReferenceLine: false }).blocks
  if (JSON.stringify(antes) === JSON.stringify(blocos)) return
  if (c.split === 'blocks') {
    yield erro('referencia-muda-os-voos-dos-blocos', `${antes?.length} -> ${blocos?.length}`)
  } else if (blocos && antes) {
    const raio = (bs) => Math.max(...bs.map((b) => enclosingRadius(b.waypoints)))
    const [r0, r1] = [raio(antes), raio(blocos)]
    const passa = r1 > c.vlos && r0 <= c.vlos
    yield erroSe(
      passa,
      `referencia-alarga-os-voos-por-linhas${passa ? ':passa-o-vlos' : ''}`,
      `raio ${r0.toFixed(0)} -> ${r1.toFixed(0)} m; voos ${antes.length} -> ${blocos.length}`,
    )
  }
}

/** Por esta ordem; cada uma recebe o contexto e devolve achados. */
const VERIFICACOES = [
  terrenoCalculado,
  divisaoFeita,
  estatisticas,
  preflightCorre,
  voosComRota,
  cadaVoo,
  voosComTempo,
  bateria,
  cabeNoRaio,
  calibracaoDaBase,
  cabeNoAlcanceVisual,
  folga,
  zonaInterdita,
  numerosUnicos,
  linhasVoadas,
  areaCoberta,
  vooNaSuaCelula,
  ...VERIFICACOES_BLOCOS,
  referenciaNaoMudaOsVoos,
]

export const verificarArea = (ctx) => VERIFICACOES.flatMap((v) => [...v(ctx)])
