// Relatório da missão: os estilos de impressão (A4).

/* --------------------------- Estilos de impressão --------------------------- */

// Só o relatório se imprime (o planeador por baixo fica invisível), em A4
// vertical e em branco: sem fundos nem sombras, texto preto e contornos
// cinzentos; as cores das bases, dos voos e das barras ficam, que são
// informação (os elementos com o fundo no estilo: pinos, rótulos, barras). A
// barra de cima e o botão das fichas não saem. A identificação, o mapa, a
// operação e a legenda cabem na primeira página; a tabela dos voos e o
// preflight partem entre páginas, cada linha e cada aviso inteiros (e as
// bases de até três linhas: uma base com muitos voos parte entre eles, em vez
// de deixar meia página em branco), e a
// tabela tem colunas fixas na largura do A4, com o texto a partir e os
// números não (nem os valores dos parâmetros e da reprodutibilidade, cujo
// rótulo parte); o total sai só no fim (e não ao fundo de cada página), e o cabeçalho
// nunca fica sozinho no fundo da folha (o ::before da tabela guarda lugar para uma linha). As
// fichas das bases, abertas, imprimem-se cada uma inteira.
export const PRINT_CSS = `
@media print {
@page { size: A4 portrait; margin: 10mm; }
html, body { background: #fff !important; color: #000 !important; }
body { visibility: hidden !important; }
.rep-root, .rep-root * { visibility: visible !important; }
.rep-root { position: absolute !important; inset: auto !important; left: 0 !important; top: 0 !important; width: 100% !important; height: auto !important; overflow: visible !important; }
.rep-root, .rep-root *:not(.rep-swatch, .rep-fill, .rep-track, [style*="background"]) { background: transparent !important; color: #000 !important; box-shadow: none !important; text-shadow: none !important; border-color: #bbb !important; }
.rep-swatch, .rep-fill, .rep-track, .rep-root [style*="background"] { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.rep-root .rep-track { background: #e2e8f0 !important; }
.rep-root .rep-muted, .rep-root .rep-muted * { color: #444 !important; }
.rep-root .rep-outline { background: #333 !important; }
.rep-root .rep-outline-stroke { stroke: #333 !important; }
.no-print { display: none !important; }
.rep-page { max-width: none !important; margin: 0 !important; padding: 0 !important; gap: 3mm !important; font-size: 9pt; }
.rep-card { border: 1px solid #bbb !important; border-radius: 0 !important; padding: 2.5mm 3mm !important; break-inside: avoid; }
.rep-card.rep-flow { break-inside: auto; }
.rep-root h1 { font-size: 13pt !important; }
.rep-root h2 { font-size: 10pt !important; }
.rep-box, .rep-root li[data-level] { border: 1px solid #ccc !important; border-radius: 0 !important; }
.rep-box, .rep-root li[data-level]:not([data-group]), .rep-root li[data-group] tr { break-inside: avoid; }
.rep-root li[data-group] > div:first-child { break-inside: avoid; break-after: avoid; }
.rep-ident { grid-template-columns: repeat(4, minmax(0, 1fr)) !important; row-gap: 2mm !important; margin-top: 2.5mm !important; padding-top: 2.5mm !important; }
.rep-ident dd, .rep-side dd { font-size: 8.5pt !important; }
.rep-ident dt, .rep-side dt { font-size: 7pt !important; }
.rep-map { display: block !important; }
.rep-map canvas { width: 100% !important; height: auto !important; max-height: 92mm !important; object-fit: contain !important; border: 1px solid #999 !important; border-radius: 0 !important; }
.rep-side { display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 3mm !important; margin-top: 3mm !important; }
.rep-side .rep-box { padding: 2mm 2.5mm !important; }
.rep-side dl { gap: 1.2mm !important; }
.rep-two { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; column-gap: 6mm !important; }
.rep-two dd { white-space: nowrap !important; }
.rep-tiles { grid-template-columns: repeat(6, minmax(0, 1fr)) !important; }
.rep-tile { border: 1px solid #ccc !important; border-radius: 0 !important; }
.rep-tile dd { font-size: 10pt !important; }
.rep-gcps { grid-template-columns: repeat(4, minmax(0, 1fr)) !important; font-size: 7.5pt !important; }
.rep-scroll { overflow: visible !important; border-radius: 0 !important; }
.rep-table, .rep-root li[data-group] table { font-size: 7.5pt !important; }
.rep-table *, .rep-root li[data-group] table * { font-size: inherit !important; }
.rep-table .rep-sub { font-size: 6.6pt !important; }
.rep-table th, .rep-table td { padding: 0.7mm 1.2mm !important; overflow-wrap: anywhere; }
.rep-nb th, .rep-nb td { padding: 0.3mm 1.2mm !important; }
.rep-run, .rep-row, .rep-total { break-inside: avoid; }
.rep-root h2, .rep-root h3 { break-after: avoid; }
.rep-scroll::before { content: ''; display: block; height: 34mm; margin-bottom: -34mm; break-inside: avoid; }
.rep-scroll > .rep-table { table-layout: fixed !important; }
.rep-c-base, .rep-c-zone { width: 15%; } .rep-c-ref, .rep-c-heights { width: 11%; }
.rep-c-rth { width: 9%; } .rep-c-flight { width: 12%; } .rep-c-time { width: 19%; }
.rep-c-vlos { width: 8%; }
.rep-nb .rep-c-flight { width: 16%; } .rep-nb .rep-c-area, .rep-nb .rep-c-dist { width: 22%; } .rep-nb .rep-c-time { width: 40%; }
.rep-twoup { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 3mm !important; }
.rep-kv { min-height: 6.5mm !important; }
.rep-kv2 { padding-top: 1.2mm !important; padding-bottom: 1.2mm !important; }
.rep-table .rep-wrap, .rep-total td:last-child { white-space: normal !important; }
.rep-time, .rep-bar { min-width: 0 !important; }
.rep-table tfoot { display: table-row-group; }
.rep-base { border: 1px solid #ccc !important; border-radius: 0 !important; padding: 1.5mm !important; break-inside: avoid; }
.rep-sheet-table th, .rep-sheet-table td { border: 1px solid #ccc !important; padding: 0.4mm 1.2mm !important; font-size: 7.5pt !important; }
.rep-pair { display: block !important; }
.rep-pair > * + * { margin-top: 3mm !important; }
.rep-footer { break-inside: avoid; }
.rep-footer .rep-sig { height: 8mm !important; border-bottom: 1px solid #000 !important; }
.rep-root a { text-decoration: none !important; }
}
`
