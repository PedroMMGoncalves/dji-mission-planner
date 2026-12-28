/**
 * Os ERROS conhecidos que se aceitam. Cada regra diz a classe, as combinações,
 * o tamanho até onde se aceita e porquê; fora disso volta a ser um ERRO. Uma
 * regra que deixe de ser precisa vê-se no diff do esperado.json (a contagem
 * ACEITE desaparece) e tira-se daqui.
 */
export const ACEITES = [
  {
    classe: 'area-por-cobrir',
    // P1 a 80 m, faixas quase ao comprido (85°) numa tira de 1200 x 25 m: cada
    // faixa atravessa a tira em oblíquo, de um bordo ao outro, e a seguinte
    // começa ao lado. No canto entre o fim de uma e a vizinha há 2 dos 195
    // pontos da malha a 20,5 m da faixa mais próxima, e a verificação admite
    // 0,75 espaçamentos + 2 m (20,46 m). A P1 vê 41 m para cada lado da faixa:
    // as fotos cobrem-nos à mesma, com menos sobreposição.
    combinacoes: (c) =>
      c.kind === 'area' &&
      c.p === 'P1' &&
      c.shape === 'estreita' &&
      c.angle === 85 &&
      ['simples', 'waypoint'].includes(c.opt),
    ate: (m) => m.falhas <= 2 && m.piorM < 0.9 * m.espacamentoM,
  },
  {
    classe: 'bateria-excedida:corredor',
    // 9 km de eixo com paragens em todas as fotos e uma só base, numa ponta: na
    // outra, a ida e a volta levam mais de 60 % do tempo útil, e nem um quarto do
    // troço cabe. O voo fica inteiro, com o aviso da bateria no preflight.
    combinacoes: (c) =>
      c.kind === 'corredor' &&
      c.p === 'P1' &&
      c.axis === 'longa' &&
      c.buf === 200 &&
      c.stops === 'all',
    ate: (m) => m.deslocacao > 0.6,
  },
]

/** O achado, com a gravidade ACEITE se alguma regra o cobre. */
export function aceitar(c, achado) {
  const [gravidade, classe, pormenor, medida] = achado
  if (gravidade !== 'ERRO' || !medida) return achado
  const regra = ACEITES.find((a) => a.classe === classe && a.combinacoes(c) && a.ate(medida))
  return regra ? ['ACEITE', classe, pormenor, medida] : achado
}
