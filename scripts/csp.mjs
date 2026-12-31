/**
 * A política de conteúdo do site (Content-Security-Policy): de onde a página pode carregar
 * código, imagens e dados. O GitHub Pages não deixa pôr cabeçalhos, por isso vai numa
 * etiqueta <meta> da build; em desenvolvimento não se põe, que o Vite usa scripts na página.
 *
 * Um serviço de mapas ou de relevo novo tem de entrar aqui (tests/unit/csp.test.mjs).
 */

/** Mapas: imagens, no 2D, no 3D e na ficha. */
export const MAP_HOSTS = [
  'https://server.arcgisonline.com',
  'https://tile.openstreetmap.org',
  'https://geo2.dgterritorio.gov.pt',
  'https://sig.lneg.pt',
]

/** Relevo global: lido como dados. */
export const TERRAIN_HOSTS = ['https://s3.amazonaws.com/elevation-tiles-prod/']

/** A cópia das zonas da ANAC, no ramo `dados` deste repositório (src/hooks/useAirspace.js). */
export const DATA_HOSTS = [
  'https://raw.githubusercontent.com/PedroMMGoncalves/dji-mission-planner/',
]

const POLICY = {
  'default-src': ["'none'"],
  // o WebAssembly é o que lê os GeoTIFF comprimidos em LERC
  'script-src': ["'self'", "'wasm-unsafe-eval'"],
  // os símbolos do mapa e o React escrevem estilos nos elementos
  'style-src': ["'self'", "'unsafe-inline'"],
  'font-src': ["'self'"],
  'img-src': ["'self'", 'data:', 'blob:', ...MAP_HOSTS, ...TERRAIN_HOSTS],
  // `data:`: o módulo do LERC vem dentro do próprio ficheiro
  'connect-src': ["'self'", 'data:', ...TERRAIN_HOSTS, ...DATA_HOSTS],
  'base-uri': ["'none'"],
  'form-action': ["'none'"],
  'object-src': ["'none'"],
}

export const CSP = Object.entries(POLICY)
  .map(([k, v]) => `${k} ${v.join(' ')}`)
  .join('; ')

/** Põe a política na página da build, logo a seguir à codificação e antes de qualquer script. */
export const cspPlugin = () => ({
  name: 'csp',
  apply: /** @type {const} */ ('build'),
  transformIndexHtml(/** @type {string} */ html) {
    const charset = /<meta charset="[^"]*"\s*\/?>/i
    if (!charset.test(html)) throw new Error('index.html sem <meta charset>: a CSP não entrou')
    return html.replace(
      charset,
      (m) => `${m}\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
    )
  },
})
