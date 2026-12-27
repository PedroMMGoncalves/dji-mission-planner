/**
 * Verificações da divisão «Blocos» do magnetómetro, medidas só pela geometria:
 * u ao longo das linhas, w na perpendicular, em metros. A regra: um voo não
 * sai do seu bloco.
 */
import { surveyWaypoints } from '../../src/mission/reliefTimes.js'
import { enclosingRadius } from '../../src/mission/takeoffZones.js'
import { aviso, erro, erroSe } from './achados.mjs'
import { metros } from './formas.mjs'
import { rotaAmostrada } from './geometria.mjs'

// meio troço de controlo mínimo (100 m úteis)
const MEIO_CONTROLO_M = 50
const medidos = new WeakMap()

/** Cada voo com as suas linhas e o rectângulo do seu bloco. */
function medirBlocos(ctx) {
  const { c, r, plan, blocos, voos, linhasCal } = ctx
  if (c.split !== 'blocks' || !blocos) return []
  if (medidos.has(ctx)) return medidos.get(ctx)
  const prolongamento = r.params.overshoot
  const th = (c.angle * Math.PI) / 180
  const e = [Math.sin(th), Math.cos(th)]
  const u = (p) => p[0] * e[0] + p[1] * e[1]
  const w = (p) => -p[0] * e[1] + p[1] * e[0]
  const { strips } = plan
  const daFaixa = strips?.map((s) => new Set(s.lines.map((i) => plan.lines[i])))
  const out = voos.map(({ b, waypoints, transit }) => {
    const rotulo = `voo ${b.id}/${blocos.length} faixa ${b.strip}`
    const deControlo = b.controlFrom ?? b.lines.length
    const linhas = b.lines.slice(0, deControlo).filter((s) => !linhasCal.has(s))
    const suas = daFaixa?.length > 1 ? linhas.filter((s) => daFaixa[b.strip - 1].has(s)) : linhas
    const pontos = suas.flat().map(metros)
    const [us, ws] = [pontos.map(u), pontos.map(w)]
    const [u0, u1] = [Math.min(...us), Math.max(...us)]
    const [w0, w1] = [Math.min(...ws), Math.max(...ws)]
    const margemW = MEIO_CONTROLO_M + prolongamento + 2
    /** Quanto o pior dos pontos (em metros locais) sai do rectângulo do bloco. */
    const sai = (ps) =>
      Math.max(
        0,
        ...ps.map((p) =>
          Math.max(u0 - 2 - u(p), u(p) - u1 - 2, w0 - margemW - w(p), w(p) - w1 - margemW, 0),
        ),
      )
    return {
      b,
      waypoints,
      transit,
      rotulo,
      suas,
      repetidas: linhas.filter((s) => !suas.includes(s)),
      controlo: b.lines.slice(deControlo),
      calibracao: b.lines.filter((s) => linhasCal.has(s)),
      comprimento: u1 - u0 - 2 * prolongamento,
      sai,
      saemLinhas: (ls) => sai(ls.flat().map(metros)),
      unico: blocos.length === 1,
    }
  })
  medidos.set(ctx, out)
  return out
}
const comLinhas = (ctx) => medirBlocos(ctx).filter((v) => v.suas.length > 0)

/**
 * Cada voo tem linhas da sua faixa. Só a calibração é que pode não ter: quando
 * a figura e as linhas da área não cabem no mesmo alcance visual, voa sozinha,
 * e isso é o que se quer.
 */
function* blocoComLinhas(ctx) {
  for (const { b, rotulo, suas, calibracao } of medirBlocos(ctx)) {
    const soCalibracao = calibracao.length > 0 && calibracao.length === b.lines.length
    if (!suas.length && !soCalibracao) yield erro('bloco-sem-linhas-suas', rotulo)
  }
}

/** O bloco não é mais comprido do que as faixas admitem (45 m de folga). */
function* comprimentoDoBloco(ctx) {
  const { c, r, plan } = ctx
  // com faixas, o que o alcance visual deixa; numa faixa só, o pedido e 10 %
  const maximo = plan.strips?.length > 1 ? 1.65 * c.vlos : 1.1 * r.blockLengthM
  for (const { rotulo, comprimento } of comLinhas(ctx)) {
    if (comprimento > maximo + 45) {
      const limites = `(pedido ${r.blockLengthM}, máximo ${maximo.toFixed(0)})`
      const texto = `${rotulo}: ${comprimento.toFixed(0)} m ${limites}`
      yield erro('bloco-mais-comprido-do-que-o-admitido', texto)
    }
  }
}

/** Um voo não repete a linha de outra faixa: levava-o para fora do seu bloco. */
function* semLinhasDeOutraFaixa(ctx) {
  const { vlos } = ctx.c
  for (const { b, rotulo, repetidas, saemLinhas } of comLinhas(ctx)) {
    const x = saemLinhas(repetidas)
    if (!(x > 0)) continue
    const r0 = enclosingRadius(b.lines.filter((s) => !repetidas.includes(s)).flat())
    const r1 = enclosingRadius(b.waypoints)
    const passa = r1 > vlos * 1.01 && r0 <= vlos * 1.01
    yield erro(
      `bloco-repete-linha-de-outra-faixa${passa ? ':passa-o-vlos' : ''}`,
      `${rotulo}: ${repetidas.length} linha(s), sai ${x.toFixed(0)} m do bloco; ` +
        `raio ${r0.toFixed(0)} -> ${r1.toFixed(0)} m, VLOS ${vlos}`,
    )
  }
}

/** As linhas de controlo cortam-se pelo bloco. */
function* controloNoBloco(ctx) {
  for (const { rotulo, repetidas, controlo, unico, saemLinhas } of comLinhas(ctx)) {
    if (unico || repetidas.length) continue
    const x = saemLinhas(controlo)
    if (x > 0) yield erro('controlo-sai-do-bloco', `${rotulo}: ${x.toFixed(0)} m`)
  }
}

/**
 * A rota inteira, ligações incluídas, fica no bloco; o contorno do trânsito, que vem da
 * base (#279), não conta. Com uma zona a não
 * sobrevoar o contorno pode ter de sair (AVISO).
 */
function* rotaNoBloco(ctx) {
  const { noFly } = ctx.r
  for (const v of comLinhas(ctx)) {
    const { rotulo, repetidas, calibracao, unico, sai } = v
    if (unico || repetidas.length || calibracao.length) continue
    const x = sai(rotaAmostrada(surveyWaypoints(v)))
    const classe = noFly ? 'contorno-da-zona-sai-do-bloco' : 'rota-sai-do-bloco'
    if (x > 0) yield erroSe(!noFly, classe, `${rotulo}: ${x.toFixed(0)} m`)
  }
}

/** A figura de calibração e as linhas nos dois sentidos põe-as o operador: só se diz. */
function* calibracaoNoBloco(ctx) {
  for (const { rotulo, calibracao, saemLinhas } of comLinhas(ctx)) {
    const x = saemLinhas(calibracao)
    if (x > 0) yield aviso('calibracao-ou-reciproca-fora-do-bloco', `${rotulo}: ${x.toFixed(0)} m`)
  }
}

export const VERIFICACOES_BLOCOS = [
  blocoComLinhas,
  comprimentoDoBloco,
  semLinhasDeOutraFaixa,
  controloNoBloco,
  rotaNoBloco,
  calibracaoNoBloco,
]
