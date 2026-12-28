/**
 * Leitura e medição de uma exportação WPML: um KMZ (uma rota) ou um ZIP
 * com um KMZ por bloco. Mede o que interessa ao voo e não se vê na
 * interface — a folga ao solo ao longo de TODA a rota, ligações incluídas,
 * e os intervalos em que a câmara dispara.
 */
import { readFileSync } from 'node:fs'
import JSZip from 'jszip'
import { describeErrors, validateKmz } from '../lib/wpml-conformidade.mjs'

/**
 * Cada KMZ que sai pela interface passa pelo validador da especificação
 * (M3-T11): um ficheiro fora da especificação é um erro do cenário, mesmo
 * que a leitura e as medições passem.
 */
async function validado(name, bytes) {
  const { errors } = await validateKmz(bytes)
  if (errors.length)
    throw new Error(`${name} fora da especificação WPML: ${describeErrors(errors)}`)
}

const ficheiros = async (zip) => ({
  wpml: await zip.file('wpmz/waylines.wpml').async('string'),
  template: await zip.file('wpmz/template.kml').async('string'),
})

/** Devolve [{ name, wpml, template }] para cada rota dentro do ficheiro, cada KMZ validado. */
export async function readRoutes(file) {
  const bytes = readFileSync(file)
  const zip = await JSZip.loadAsync(bytes)
  const inner = Object.keys(zip.files).filter((n) => n.endsWith('.kmz'))
  if (inner.length === 0) {
    const name = file.split('/').pop()
    await validado(name, bytes)
    return [{ name, ...(await ficheiros(zip)) }]
  }
  const out = []
  for (const name of inner.sort()) {
    const inner = await zip.file(name).async('nodebuffer')
    await validado(name, inner)
    const kmz = await JSZip.loadAsync(inner)
    out.push({ name, ...(await ficheiros(kmz)) })
  }
  return out
}

/**
 * Mede uma rota. `toM` converte [lon, lat] para metros locais e `ground`
 * dá a cota do solo nesses metros. A altura de cada waypoint é relativa ao
 * solo do primeiro (é o que o WPML relativeToStartPoint significa quando a
 * base não está marcada), pelo que o AGL pedido é a altura do primeiro.
 */
/**
 * `aglNominalM` é a altura AGL pedida na interface. Não se infere da altura
 * do primeiro waypoint: com o corredor de segurança do terrain follow, a
 * altura relativa de um waypoint é a AGL pedida MAIS a subida que o terreno
 * ao lado da faixa exigiu, e o primeiro waypoint pode já vir subido. Sem
 * este parâmetro a folga mínima passava a ser comparada com um valor
 * inflacionado e o critério ficava mais apertado do que o pretendido.
 */
export function analyseRoute(wpml, { toM, ground, aglNominalM = null }) {
  const wps = wpml
    .split('<Placemark>')
    .slice(1)
    .map((p) => {
      const c = /<coordinates>\s*([-\d.]+),([-\d.]+)/.exec(p)
      const h = /<wpml:executeHeight>([-\d.]+)</.exec(p)
      return [...toM(Number(c[1]), Number(c[2])), Number(h[1])]
    })
  const ref = ground(wps[0][0], wps[0][1])
  const agl = Number.isFinite(aglNominalM) ? aglNominalM : wps[0][2]
  const groups = [
    ...wpml.matchAll(
      /<wpml:actionGroupStartIndex>(\d+)<\/wpml:actionGroupStartIndex>\s*<wpml:actionGroupEndIndex>(\d+)<\/wpml:actionGroupEndIndex>\s*<wpml:actionGroupMode>sequence<\/wpml:actionGroupMode>\s*<wpml:actionTrigger>\s*<wpml:actionTriggerType>multiple/g,
    ),
  ].map((m) => [Number(m[1]), Number(m[2])])
  const inGroup = (i) => groups.some(([s, e]) => i - 1 >= s && i <= e)

  let minClearance = Infinity
  let minAt = null
  let maxJump = 0
  let minStepM = Infinity // menor passo HORIZONTAL entre waypoints consecutivos
  let minStep3DM = Infinity // menor passo 3D: a DJI pede mais de 2 m
  let linksWithoutTrigger = 0
  for (let i = 1; i < wps.length; i++) {
    const [x0, y0, h0] = wps[i - 1]
    const [x1, y1, h1] = wps[i]
    maxJump = Math.max(maxJump, Math.hypot(x1 - x0, y1 - y0))
    minStepM = Math.min(minStepM, Math.hypot(x1 - x0, y1 - y0))
    minStep3DM = Math.min(minStep3DM, Math.hypot(x1 - x0, y1 - y0, h1 - h0))
    if (!inGroup(i)) linksWithoutTrigger += 1
    for (let s = 0; s <= 25; s++) {
      const t = s / 25
      const c = ref + h0 + (h1 - h0) * t - ground(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)
      if (c < minClearance) {
        minClearance = c
        minAt = `segmento ${i} em (${(x0 + (x1 - x0) * t).toFixed(0)}, ${(y0 + (y1 - y0) * t).toFixed(0)})`
      }
    }
  }
  const firstSegM = wps.length > 1 ? Math.hypot(wps[1][0] - wps[0][0], wps[1][1] - wps[0][1]) : 0
  // primeiro troço em metros locais [dx, dy]: a direcção diz se é uma faixa
  const firstSeg = wps.length > 1 ? [wps[1][0] - wps[0][0], wps[1][1] - wps[0][1]] : [0, 0]
  // alturas e posições, para medir a cota de referência de cada rota
  const points = wps
  const nan = wps.filter((w) => !w.every(Number.isFinite)).length
  return {
    n: wps.length,
    agl,
    groups,
    minClearance,
    minAt,
    maxJump,
    minStepM,
    minStep3DM,
    linksWithoutTrigger,
    firstSegM,
    firstSeg,
    points,
    nan,
  }
}
