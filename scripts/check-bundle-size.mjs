/**
 * Orçamento de tamanho do pacote produzido.
 *
 * A aplicação é servida como um sítio estático e é usada em campo, muitas
 * vezes por ligação móvel, por isso o peso do JavaScript é um requisito e não
 * um detalhe. Este guarda-costas falha a construção quando o total cresce
 * acima do orçamento, para uma dependência pesada acrescentada por descuido
 * aparecer na revisão em vez de só no terreno.
 *
 * Ajustar BUDGET_KB deliberadamente, com a justificação no commit.
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// 2200 → 2250 no pacote R-B da revisão do código (2026-10): o dicionário dos
// erros com código (41 mensagens PT/EN) e os textos do preflight; nenhuma
// dependência nova. O total ia em 2203 KB.
// 2250 → 2400 nas actualizações de Outubro de 2026: React 19 (o react-dom
// cresce 77 KB) e three 0.186 (a vista 3D cresce 54 KB). O total ia em
// 2354 KB; o orçamento continua a obrigar a uma decisão por cada subida.
// 2400 → 2450 no lote dos parâmetros de missão (Outubro de 2026): a legenda
// do mapa e da vista 3D, o corredor partido em voos, a descolagem numa base,
// o intervalo manual, o rumo fixo, as alturas de segurança, os cantos da
// face, o campo numérico partilhado e os textos PT/EN e da ajuda; nenhuma
// dependência nova. O lote acrescenta 45 KB (2361 → 2406 KB).
// 2450 → 2500 na conversão para o desenho aprovado (fase 1, Outubro de
// 2026): o cabeçalho com o menu do projecto e o botão de exportar partido,
// a lista do preflight com as tabelas dos avisos repetidos, os componentes
// partilhados (src/components/ui), a barra dos modos com ícones, a barra de
// desenho sobre o mapa, os primeiros passos, o cartão de métricas com a
// barra do voo mais longo, a legenda com os símbolos do mapa e
// interruptores, e os textos PT/EN e da ajuda; nenhuma dependência de
// JavaScript nova (a letra Inter são ficheiros .woff2, que não contam). As
// duas partes acrescentam 31 + 22 KB (2435 → 2489 KB).
// 2500 → 2625 na fase 2 da conversão para o desenho aprovado (Outubro de
// 2026). O painel da área: as sete secções que fecham, com o resumo de cada
// uma numa linha, a tabela das bases com o detalhe na linha, o «Resumo e
// exportar» com a tabela dos voos e as exportações em linhas, as gavetas em
// grupos, o interruptor e o controlo segmentado partilhados
// (src/components/ui) — 27 KB. As janelas: a configuração em quatro secções
// com índice e esquemas, a ajuda com índice de tópicos e pesquisa (os textos
// de sempre, PT e EN, arrumados em 26 tópicos), o aviso em pontos numerados,
// a legenda da vista 3D nas cores da cena com a escala do relevo, o perfil
// com a folga mínima em destaque e as peças comuns das janelas
// (src/components/ui/Window.jsx) — 51 KB: 36 no pacote principal, 11 na
// vista 3D e 4 no perfil, que se carregam à parte. Os painéis da face, da
// órbita, do corredor e do circular em secções, com as peças partilhadas
// dos modos (src/components/ModePanel.jsx) — 48 KB. Nenhuma dependência
// nova; os textos PT/EN de tudo isto. O total ia em cerca de 2617 KB.
// 2625 → 2770 na fase 3 da conversão (Outubro de 2026), parte da operação do
// dia e do tablet: o painel «Operação do dia» à direita do mapa (os três
// números do dia, o voo seguinte e a ordem do dia, uma linha por voo com a
// barra contra o tempo útil) — 16 KB; os seus textos PT/EN e os do tablet
// (src/i18n/dict.operation.js) — 6 KB; o tópico novo da ajuda, PT e EN — 6
// KB; o voo em foco e os feitos no mapa, e o registo de voos da checklist
// lido e escrito pelo painel (src/mission/dayPlan.js, useFlightLog.js,
// useDayOperation.js) — 7 KB; o cabeçalho do tablet com o menu «Mais», o
// botão «Painel» e a folha que se recolhe — 4 KB. Nenhuma dependência nova.
// E o relatório da missão do desenho novo: a barra com as secções, a
// identificação, a operação e a legenda ao lado do mapa, a tabela «Voos por
// base» com a ficha de cada base numa linha (barra contra o tempo útil, a
// linha comum, as fichas inteiras num botão), a segurança, o preflight com
// as peças da lista do cabeçalho e as regras de impressão do A4, com os
// textos PT/EN — 30 KB, quase todos no bloco do relatório, que só se carrega
// ao abrir. Nenhuma dependência nova.
// E a checklist de campo e a folha A4 de cada base: as fases em separadores,
// os grupos que fecham, os itens para luvas, o selector de voo, os cartões
// das bases, a folha A4 (o aviso da zona, a régua, as alturas e o alcance,
// os voos, o registo para preencher à mão, em várias páginas com muitos
// voos) com a impressão de uma ou de todas, o registo de voos partilhado com
// o planeador, e os textos PT/EN — cerca de 64 KB; e uma dependência nova, o
// lean-qr 2.7.4 (MIT, sem dependências), que codifica o código QR do ponto
// da base — 7 KB. As três partes juntas: 2620 → cerca de 2760 KB.
// 2770 → 2773 com a posição do payload (#47, Novembro de 2026): o selector
// do suporte no cartão 1 e no topo dos painéis dos outros modos, o suporte
// no rótulo da aeronave do relatório e da checklist, a validação na
// fronteira e os textos PT/EN — 3 KB. Nenhuma dependência nova.
// 2773 → 2776 com a versão do WPML (#48, Novembro de 2026): a escolha ao
// lado das acções de segurança, na área e nos outros modos, o campo do
// projecto, a nota do preflight, a validação na fronteira e os textos
// PT/EN das três versões — 3 KB. Nenhuma dependência nova.
// 2776 → 2777 com o lembrete da P1 e do Mapper+ no M300 (#53, Novembro de
// 2026): o texto PT/EN que diz de onde vêm os enums e que a importação está
// por confirmar — 1 KB. Nenhuma dependência nova.
// 2777 → 2787 com a escolha do que o KMZ declara em «Personalizado»
// (Dezembro de 2026): as listas de aeronaves e de câmaras da DJI, o grupo
// «O que o KMZ declara» com a escolha pelo nome, os seis textos do preflight
// (por escolher, por confirmar, declarado) e os do painel, em PT/EN — 9 KB
// medidos numa build local (2786), mais 1 KB de folga para a do CI. Nenhuma
// dependência nova.
// 2787 → 2790 com a vista 3D à escala da missão (Dezembro de 2026): a caixa
// de pormenor e o seu encaixe na grelha (utils/scene3d.js) e a malha do
// relevo em volta, no pedaço do Map3D — 3 KB medidos numa build local
// (2789), mais 1 KB de folga para a do CI. Nenhuma dependência nova.
// 2790 → 2814 com o Matrice 400, a Zenmuse L3 e o magnetómetro MagDrone R3
// (#73 a #77, Dezembro de 2026): 23 KB medidos numa build local (2812), dos
// quais cerca de metade são os textos em PT e EN dos avisos do preflight e
// dos campos do painel, e o resto o catálogo, o modelo de tempo medido, a
// divisão por linhas, as curvas coordenadas do exportador e os controlos do
// painel; mais 2 KB de folga para a do CI. Nenhuma dependência nova.
// 2814 → 2837 com o desenho do levantamento magnético (Dezembro de 2026):
// 22 KB medidos numa build local (2834), sobretudo os textos em PT e EN dos
// onze avisos do desenho, do grupo «Desenho do levantamento» e da checklist
// do magnetómetro, mais as linhas de controlo, as repetições entre voos e
// as camadas de geologia do LNEG; 3 KB de folga para a do CI. Nenhuma
// dependência nova.
// 2837 → 2844 com o voo de calibração do magnetómetro (Dezembro de 2026):
// 7 KB medidos numa build local (2841), dos textos em PT e EN, dos campos
// do painel e da geometria do oito; 3 KB de folga para a do CI. Nenhuma
// dependência nova.
// 2844 → 2848 com as colunas da tabela das linhas, o aviso dos cruzamentos e
// os troços de controlo adicionais (#88, #91; Dezembro de 2026): 3 KB medidos
// numa build local (2844); 4 KB de folga para a do CI. Nenhuma dependência
// nova.
// 2848 → 2859 com a actualização das dependências de produção (#90; turf
// 7.5.1, proj4 2.23.0, three 0.187.0 e a fonte Inter 5.3.1, Dezembro de
// 2026): 11 KB medidos na build do CI (2855); 4 KB de folga. Nenhuma
// dependência nova.
// 2859 → 2864 com o tempo de cada voo do magnetómetro em três parcelas (#94;
// Dezembro de 2026): o trânsito na divisão em voos, o campo do tempo no chão,
// a linha da rota no painel e os textos PT/EN. 2 KB medidos (2860 na build
// do CI); 4 KB de folga. Nenhuma dependência nova.
// 2864 → 2875 com a exportação da L3 (#77), que gastou a folga (2863), e a
// divisão em blocos do magnetómetro (#134; Dezembro de 2026): o corte em
// faixas, a escolha dos limites, o equilíbrio dos voos, os campos do
// cartão da divisão e os textos PT/EN. 8 KB medidos numa build local (2871);
// 4 KB de folga para a do CI. Nenhuma dependência nova.
// 2875 → 2905 com a revisão da Geofísica (#138 a #147; Dezembro de 2026): as
// verificações novas do preflight, as alturas nos cruzamentos, o controlo
// por faixa, a ligação entre voos, a memória de cada modo e os textos PT/EN.
// 26 KB medidos numa build local (2897); a folga para a do CI. Nenhuma
// dependência nova.
// 2905 → 2915 com a segunda revisão (#74, #150, #152; Dezembro de 2026): os
// valores da P1 e da L3 no Matrice 400, a focagem da P1, o intervalo das fotos
// da L3 e os avisos novos em PT/EN. 9 KB medidos; nenhuma dependência nova.
// 2915 → 2930 com a terceira revisão (#153 a #158; Dezembro de 2026): a
// verificação das zonas em todos os modos e nas curvas, a figura de calibração
// à parte, a ligação entre faixas, as calibrações da L3 a meio das linhas e os
// textos PT/EN. Nenhuma dependência nova.
// 2930 → 2980 na ronda da facilidade de uso (#160 a #165): os botões do
// preflight, os modelos de missão, o guia que acompanha até exportar, as
// explicações atrás de um «?» e os textos PT/EN; nenhuma dependência nova.
// O total ia em 2973 KB.
// 2980 → 3025 com a mesma ronda na Face, na Órbita, no Corredor e no Circular
// (#167 a #171): o guia, os modelos, a importação da geometria, o raio
// proposto e os textos PT/EN; nenhuma dependência nova. O total ia em 3018 KB.
// 3025 → 3095 com o planeamento por baterias e o LiDAR (#173 a #179): os blocos
// rectangulares, o corte por linhas, o mínimo de baterias, a comparação e os
// dias, a cobertura e a densidade sobre o relevo, a folga por voo e os textos
// PT/EN; nenhuma dependência nova. O total ia em 3091 KB.
// 3095 → 3110 com o sentido dos blocos pela base (#184): 2 KB, e folga para a
// diferença entre a build local e a do CI. O total ia em 3094 KB.
// 3110 → 3120 com as escolhas gravadas com a sua divisão e a divisão sem voos
// (#192, #193, #194): as regras e as mensagens PT/EN, 8 KB; nenhuma dependência
// nova. O total ia em 3104 KB e passa a 3112 KB.
// 3120 → 3126 com o bloco voado no registo de voos (#191): 6 KB, e folga para a
// diferença entre a build local e a do CI. O total passa a 3118 KB.
// 3126 → 3138 com o resto da revisão da divisão (#198 a #202): os troços de
// controlo juntos, as rotas pelos dois extremos, os blocos côncavos, a base pelas
// linhas em comum e os avisos PT/EN; nenhuma dependência nova. O total passa a 3130 KB.
// 3138 → 3146 com o painel da área partido em cartões e gavetas (#212): a
// passagem dos adereços de ControlPanel a cada ficheiro de src/components/panel,
// 6 KB; nenhuma dependência nova nem funcionalidade nova. O total passa a 3140 KB.
// 3146 → 3158 com o alcance visual no mosaico e na «bateria» (4 KB) e com as
// linhas em falta, os pedaços que se tocam, o contorno das zonas dentro do voo e
// as ligações por dentro da célula (6 KB); nenhuma dependência nova. O total
// passa a 3150 KB.
// 3158 → 3176 com as correcções da revisão: o voo feito com a missão voada, as
// escolhas de projectos sem disposição (e as regras das versões que os gravaram),
// o lado do mosaico que cabe no alcance visual e os avisos PT/EN, 17 KB, e folga
// para a diferença entre a build local e a do CI; nenhuma dependência nova. O
// total passa a 3167 KB.
// 3176 → 3188 com a checklist, o relatório, a ajuda, a vista 3D e o mapa partidos
// por ficheiros (#221): a passagem dos adereços a cada ficheiro, 7 KB, e folga
// para o corte do magnetómetro com o relevo (#228); nenhuma dependência nova nem
// funcionalidade nova. O total passa a 3175 KB.
// 3188 → 5000 por decisão do dono do projecto (Dezembro de 2026): o limite
// justo obrigava a subi-lo em quase todas as alterações (o total ia em 3186 KB)
// sem apanhar nada. Com 5 MB fica a apanhar só uma dependência pesada
// acrescentada por descuido; o total continua a sair escrito em cada build.
const BUDGET_KB = 5000
// fileURLToPath e não .pathname: este descodifica percent-encoding e trata
// os caminhos do Windows, o outro devolve-os em bruto.
const DIST = fileURLToPath(new URL('../dist/', import.meta.url))

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = join(dir, e.name)
    return e.isDirectory() ? walk(full) : [full]
  })
}

let files
try {
  files = walk(DIST)
} catch {
  console.error('dist/ não existe — correr `npm run build` primeiro.')
  process.exit(1)
}

const js = files.filter((f) => f.endsWith('.js'))
const totalKb = Math.round(js.reduce((s, f) => s + statSync(f).size, 0) / 1024)

const biggest = js
  .map((f) => [f.replace(DIST, ''), Math.round(statSync(f).size / 1024)])
  .sort((a, b) => b[1] - a[1])
  .slice(0, 5)

console.log(`JavaScript total: ${totalKb} KB (orçamento ${BUDGET_KB} KB)`)
for (const [name, kb] of biggest) console.log(`  ${String(kb).padStart(5)} KB  ${name}`)

if (totalKb > BUDGET_KB) {
  console.error(`\nOrçamento excedido em ${totalKb - BUDGET_KB} KB.`)
  process.exit(1)
}
