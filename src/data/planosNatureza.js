/**
 * O que os diplomas das áreas protegidas dizem do sobrevoo, lidos em 31 de Dezembro de 2026.
 * A ANAC dá estas zonas como interditas, «nos termos de» um diploma; quase todos deixam
 * o ICNF autorizar alguns voos. Uma área que não esteja aqui fica como a ANAC a dá.
 */

export const PLANS_READ = '2026-12-31'

/**
 * O que se pode autorizar (textos em `air.plan.*`); `none`: o diploma só exceptua
 * vigilância, incêndios, salvamento e afins.
 * @typedef {'science'|'island'|'manage'|'works'|'study'|'monitoring'|'drones'|'none'} PlanRoute
 */

/** Pelo número do diploma que a mensagem da ANAC cita. @type {Record<string, PlanRoute>} */
export const PLAN_ROUTES = {
  '179/2008': 'science', // Montesinho, art. 8.º l)
  '175/2008': 'science', // Litoral Norte, arts. 8.º e) e 38.º g)
  '176/2008': 'none', // Tejo Internacional, art. 9.º h)
  '75/2004': 'manage', // Paul de Arzila, art. 7.º n.os 1 l) e 2
  '76/2005': 'none', // Dunas de São Jacinto, art. 7.º n.º 1 l)
  '80/2005': 'none', // Serra da Malcata, art. 8.º p)
  '183/2008': 'science', // Serra do Açor, art. 8.º o)
  '141/2005': 'none', // Arrábida, no mar, art. 34.º n.º 1 m); em terra a ANAC já pede autorização
  '50/2008': 'works', // Paul do Boquilobo, art. 6.º f)
  '182/2008': 'none', // Estuário do Sado, art. 8.º r)
  '180/2008': 'island', // Berlengas, art. 8.º j); no mar, art. 31.º n.º 1 i), sem excepção
  '177/2008': 'science', // Estuário do Tejo, art. 8.º m)
  '178/2008': 'none', // Arriba Fóssil da Caparica, art. 8.º x)
  '117/2007': 'study', // Santo André e Sancha, arts. 8.º n.º 1 s) e 9.º n.º 1 ae)
  '11-B/2011': 'science', // Sudoeste Alentejano e Costa Vicentina, arts. 8.º p) e 59.º n.º 1 s)
  '181/2008': 'monitoring', // Castro Marim, art. 8.º z)
  // ZPE do Estuário do Tejo; a excepção do DL 154/2026 foi revogada pelo DL 229/2026, art. 14.º e)
  '670-A/99': 'none',
}

/** As da Madeira não citam diploma: DLR 27/2021/M e 8/2022/M, art. 7.º. */
export const DRONES_WITH_PERMIT = /Ilhas (Desertas|Selvagens)/i
