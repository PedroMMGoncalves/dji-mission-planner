/**
 * Etapa 5 da missão de área: o que a montagem do KMZ recebe (buildAreaExport,
 * src/mission/areaExport.js) — o plano, os voos com as alturas e as opções de
 * exportação (options.js; planFromProject.js dá-as em `options`). Lógica pura.
 */

/**
 * @param {{missionName: string, plan: any, terrainResult: any, blocks: any[]|null,
 *   layout: any, options: import('./options.js').ExportOptions, wpml: any,
 *   intervalS: number|null, safety: any, onlyLabel?: string|null,
 *   areas?: {ring: number[][]|null, byBlock: Record<string, number[][]>}|null}} o `areas`: a área
 *   toda e a de cada voo, para a oblíqua inteligente; `intervalS`: os segundos do disparo por
 *   tempo que vão para o ficheiro (triggerInterval); `layout`: a base de cada voo
 *   (layoutBlocks), null sem elas; `safety`: as acções de segurança (safety.js);
 *   `onlyLabel`: o voo no nome de um só KMZ, com várias bases (labelAmong)
 */
export const areaExportInput = ({
  missionName,
  plan,
  terrainResult,
  blocks,
  layout,
  options,
  wpml,
  intervalS,
  safety,
  onlyLabel = null,
  areas = null,
}) => ({
  ...options,
  missionName,
  plan,
  terrainResult,
  blocks,
  wpml,
  photoIntervalS: intervalS,
  layout,
  safety,
  onlyLabel,
  areas,
})
