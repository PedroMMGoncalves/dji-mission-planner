// Checklist de campo: os estilos de impressão (A4).

/* --------------------------- Estilos de impressão --------------------------- */

export const PRINT_CSS = `
@media print {
  @page { size: A4 portrait; margin: 10mm; }

  html, body {
    background: #fff !important;
    color: #000 !important;
  }

  .no-print { display: none !important; }

  /* o que se imprime: a checklist, a folha da base aberta, ou as de todas */
  .chk-root { min-height: 0 !important; background: #fff !important; }
  .chk-root[data-imprimir='ficha'] .chk-page,
  .chk-root[data-imprimir='fichas'] .chk-page,
  .chk-root[data-imprimir='fichas'] .chk-vista { display: none !important; }
  .chk-root .chk-vista {
    position: static !important;
    display: block !important;
    background: #fff !important;
  }
  .chk-root .chk-vista-corpo { overflow: visible !important; padding: 0 !important; }
  .chk-root .chk-papel { width: auto !important; box-shadow: none !important; }
  .chk-root .chk-fichas-impressao {
    position: static !important;
    visibility: visible !important;
  }
  /* a folha de cada base nas suas páginas (a margem é a da página): uma,
     reduzida só quando o conteúdo não cabe (--print-zoom), ou várias, de
     propósito, com muitos voos (BaseSheetPage mede e pagina); nenhum bloco
     se parte, e as tabelas só entre linhas */
  .chk-root .chk-ficha {
    width: auto !important;
    padding: 0 !important;
    margin: 0 !important;
    gap: 0 !important;
    zoom: var(--print-zoom, 1);
    break-after: page;
  }
  .chk-root .chk-ficha:last-child { break-after: auto; }
  .chk-root .chk-ficha-pagina {
    width: auto !important;
    min-height: calc(276mm / var(--print-zoom, 1)) !important;
    padding: 0 !important;
    margin: 0 !important;
    box-shadow: none !important;
  }
  .chk-root .chk-ficha-pagina:not(:last-child) { break-after: page; }
  .chk-root .chk-ficha [data-bloco],
  .chk-root .chk-ficha tr { break-inside: avoid; }
  .chk-root .chk-ficha a { text-decoration: none !important; }

  /* a checklist: a preto e branco, compacta */
  .chk-page,
  .chk-page * {
    background: transparent !important;
    color: #000 !important;
    border-color: #ccc !important;
    box-shadow: none !important;
    text-shadow: none !important;
  }
  .chk-page { font-size: 9pt; }
  .chk-page .chk-registo { break-inside: avoid; }
  .chk-page .chk-campos input {
    height: auto !important;
    padding: 1mm 1.5mm !important;
  }
  .chk-page main { max-width: none !important; padding: 0 !important; gap: 4mm !important; }
  .chk-page .chk-cabecalho {
    min-height: 0 !important;
    padding: 0 0 3mm !important;
    border-bottom: 1px solid #000 !important;
  }
  .chk-page .chk-bloco {
    border: 1px solid #bbb !important;
    border-radius: 0 !important;
    padding: 3mm !important;
  }
  .chk-page .chk-colunas,
  .chk-page .chk-lado { display: block !important; }
  .chk-page .chk-lado { margin-top: 4mm; }
  .chk-page .chk-lado > * + * { margin-top: 4mm; }
  /* a identificação em duas linhas: a plataforma («DJI Matrice 300 RTK +
     Zenmuse P1») não cabe num quinto da folha, e um campo não dobra */
  .chk-page .chk-campos { grid-template-columns: repeat(6, minmax(0, 1fr)) !important; }
  .chk-page .chk-campos > label { grid-column: span 2; }
  .chk-page .chk-campos > label[data-campo='plataforma'] { grid-column: span 4; }

  /* as três fases lado a lado, com os grupos todos abertos */
  .chk-page .chk-fases {
    display: grid !important;
    grid-template-columns: 1fr 1fr 1fr !important;
    gap: 4mm !important;
  }
  .chk-page .chk-fase { display: block !important; }
  .chk-page .chk-fase-titulo {
    display: block !important;
    margin: 0 0 1.5mm !important;
    font-size: 8pt !important;
    font-weight: 700 !important;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .chk-page .chk-grupo {
    border: 0 !important;
    border-radius: 0 !important;
    margin-bottom: 2mm;
    break-inside: avoid;
  }
  .chk-page .chk-grupo-btn {
    min-height: 0 !important;
    padding: 0 !important;
    gap: 1.5mm !important;
  }
  .chk-page .chk-grupo-titulo { font-size: 7.5pt !important; font-weight: 700 !important; }
  .chk-page .chk-anel,
  .chk-page .chk-seta,
  .chk-page .chk-crit-pill svg,
  .chk-page .chk-crit svg { display: none !important; }
  .chk-page .chk-progresso { font-size: 7pt !important; }
  .chk-page .chk-por-voo,
  .chk-page .chk-crit-pill {
    height: auto !important;
    padding: 0 1mm !important;
    border: 1px solid #777 !important;
    font-size: 6pt !important;
  }
  .chk-page .chk-itens { display: block !important; border: 0 !important; }
  .chk-page .chk-itens li { border: 0 !important; }
  .chk-page .chk-item {
    min-height: 0 !important;
    padding: 0.4mm 0 !important;
    gap: 1.5mm !important;
  }
  .chk-page .chk-box {
    width: 3mm !important;
    height: 3mm !important;
    margin-top: 0.4mm;
    border: 1px solid #444 !important;
    border-radius: 0.5mm !important;
  }
  .chk-page .chk-mark { width: 2.6mm !important; height: 2.6mm !important; }
  .chk-page .chk-text,
  .chk-page .chk-note {
    font-size: 7.5pt !important;
    line-height: 1.25 !important;
  }
  .chk-page .chk-crit {
    height: auto !important;
    padding: 0 1mm !important;
    border: 1px solid #777 !important;
    font-size: 6pt !important;
  }

  /* as fichas por base: os cartões em quatro colunas; a lista passa à página
     seguinte entre filas, nunca a meio de um cartão, e o título vai com ela */
  .chk-page .chk-bases > div,
  .chk-page .chk-bases > p { break-after: avoid; }
  .chk-page .chk-bases li { break-inside: avoid; }
  .chk-page .chk-bases ul {
    grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
    gap: 1.5mm !important;
  }
  .chk-page .chk-cartao-base {
    min-height: 0 !important;
    padding: 1mm 1.5mm !important;
    gap: 0.5mm !important;
    border: 1px solid #ccc !important;
    border-radius: 0 !important;
  }
  /* no papel, tudo na mesma letra pequena e os voos de cada base por
     inteiro; a cor da base não passa ao preto e branco, e o nome já diz
     a letra */
  .chk-page .chk-cartao-base,
  .chk-page .chk-cartao-base * { font-size: 7pt !important; }
  .chk-page .chk-cartao-base span {
    overflow: visible !important;
    text-overflow: clip !important;
  }
  .chk-page .chk-zona { height: auto !important; padding: 0 !important; }
  .chk-page .chk-cor { display: none !important; }
  .chk-page .chk-zona-nota { gap: 1.2mm !important; }
  .chk-page .chk-zona-nota > span { padding-top: 0 !important; }

  .chk-page input,
  .chk-page textarea {
    border: 1px solid #ccc !important;
    border-radius: 0 !important;
    font-size: 8pt !important;
    resize: none !important;
  }
  .chk-page .chk-moldura { overflow: visible !important; border: 0 !important; }
  .chk-page .chk-tabela {
    min-width: 0 !important;
    width: 100% !important;
    table-layout: fixed;
    font-size: 7.5pt !important;
  }
  .chk-page .chk-tabela th,
  .chk-page .chk-tabela td {
    border: 1px solid #ccc !important;
    padding: 0.5mm 1mm !important;
    width: auto !important;
    min-width: 0 !important;
  }
  /* os títulos na letra da tabela (a linha do ecrã traz a sua), e a
     primeira coluna, só com o voo ou o número, estreita: «Observações»
     cabe na sua */
  .chk-page .chk-tabela th { font-size: 7pt !important; line-height: 1.2 !important; }
  .chk-page .chk-tabela th:first-child { width: 11mm !important; }
  .chk-page .chk-tabela td > span { height: auto !important; }
  .chk-page .chk-tabela input {
    height: auto !important;
    border: 0 !important;
    padding: 0 !important;
    width: 100% !important;
    min-width: 0 !important;
    font-size: 7.5pt !important;
  }
  .chk-page .chk-tabela input::placeholder { color: transparent !important; }

  .chk-page .chk-notas { grid-template-columns: 1fr 1fr !important; gap: 3mm !important; }
  /* as notas, como o registo e as assinaturas, não se partem; e um título
     não fica sozinho no fim da página */
  .chk-page .chk-notas-bloco,
  .chk-page .chk-assinaturas { break-inside: avoid; }
  .chk-page h2,
  .chk-page h3 { break-after: avoid; }
  .chk-page .chk-linha { border-bottom: 1px solid #000 !important; }
}

/* ------- Impressão em branco: esconder tudo o que foi preenchido ------- */
@media print {
  body.print-blank .chk-fill {
    color: transparent !important;
    -webkit-text-fill-color: transparent !important;
  }

  body.print-blank input.chk-fill {
    border: 0 !important;
    border-bottom: 1px solid #999 !important;
  }

  body.print-blank .chk-nota {
    border: 1px solid #ccc !important;
    background-image: repeating-linear-gradient(
      to bottom,
      transparent 0,
      transparent 5.2mm,
      #ddd 5.2mm,
      #ddd 5.3mm
    ) !important;
  }

  body.print-blank .chk-mark { display: none !important; }

  body.print-blank .chk-box {
    border: 1px solid #444 !important;
    background: transparent !important;
  }

  body.print-blank .chk-progresso { visibility: hidden !important; }

  /* o estado dos críticos também é preenchimento */
  body.print-blank .chk-crit-pill { display: none !important; }
}
`
