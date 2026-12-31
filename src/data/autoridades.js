/**
 * A quem pedir, e por onde, lido nas páginas de cada entidade em 31 de Dezembro de 2026.
 * O ficheiro da ANAC traz um contacto por zona, mas nem todos estão em vigor, e nenhum
 * leva ao formulário ou à plataforma onde se faz o pedido.
 *
 * - AAN: aan.pt › Levantamentos Aéreos › Aeronaves Não Tripuladas (o email antigo,
 *   imagens.aereas@aan.pt, acabou a 15 de Outubro de 2026).
 * - ICNF: icnf.pt › O que fazemos › Formulários › Drones. A tabela do formulário dá os
 *   mesmos emails por área que o ficheiro da ANAC.
 * - IFCN: ifcn.madeira.gov.pt › Serviços on-line, que leva à plataforma Simplifica.
 * - ANAC: uas.anac.pt recebe os pedidos da categoria específica.
 *
 * - Açores: o pedido técnico ou científico vai por email; a ANAC dá um endereço e o ICNF
 *   outro, e mostram-se os dois. As áreas marinhas são da autoridade da RAMPA (DLR
 *   28/2011/A, arts. 31.º e 33.º).
 * - Aeródromos: manual VFR da NAV e páginas dos municípios. O que não se confirmou fica
 *   como a ANAC o dá.
 */

/**
 * @typedef {'icnf'|'aan'|'ifcn'|'anacSpec'|'anacAbove'|'azores'} HowToAsk o texto está em `air.ask.*`
 * @typedef {{email?: string, email2?: string, phone?: string, url?: string, form?: string, platform?: string,
 *   how?: HowToAsk}} Contact
 */

export const AAN_PLATFORM = 'https://imagensaereas.aan.pt/'
const ANAC_DRONES =
  'https://www.anac.pt/vPT/Generico/drones/Paginas/AeronavesCivisPilotadasRemotamente.aspx'

const ANAC_PLATFORM = 'https://uas.anac.pt/anac-registry/'
/** As restrições e proibições em vigor, com o desenho de cada área. */
export const AAN_RESTRICTIONS = 'https://www.aan.pt/subPagina-AAN-001.004.007-areas-restritas'

/** A entidade das interdições que se lêem na página da AAN. */
export const AAN_ZONE_BY = {
  name: { pt: 'Autoridade Aeronáutica Nacional', en: 'National Aeronautical Authority' },
  email: 'ala.imagens.aereas@aan.gov.pt',
}

/** Quem gere as áreas marinhas protegidas dos Açores. */
export const AZORES_SEA = {
  name: {
    pt: 'DRPM - Direção Regional das Politicas Marítimas',
    en: 'DRPM - Regional Directorate for Maritime Policies',
  },
  email: 'info.drpm@azores.gov.pt',
  phone: '+351292202400',
  url: 'https://portal.azores.gov.pt/web/drpm',
}

/** As que o ficheiro da ANAC ainda dá à direcção do ambiente, que só gere a parte em terra. */
export const isAzoresSea = (/** @type {import('../mission/airspace/anac.js').Zone} */ z) =>
  /^drones\.sraac@azores/i.test(z.by?.[0]?.email ?? '') &&
  /Ilhéus das Formigas|Recursos da Costa Sudeste|da Caloura|Canal Faial ?- ?Pico/i.test(z.name.pt)

/** Ligações que não abrem, ou que vão dar a outro sítio. */
const DEAD_LINK =
  /dnt\.anac\.pt\/tutorial|\/\/www\.sata\.pt|aerodromodatojeira\.webs|cm-braga\.pt\/.*item-1-6281/i

/** Pelo email que o ficheiro da ANAC dá. @type {[RegExp, Contact][]} */
const KNOWN = [
  [
    /@aan\.(gov\.)?pt$/i,
    {
      email: 'ala.imagens.aereas@aan.gov.pt',
      phone: '+351214723536',
      url: 'https://www.aan.pt/subPagina-AAN-001.005.005-aeronaves-n-o-tripuladas-drones',
      platform: AAN_PLATFORM,
      how: 'aan',
    },
  ],
  [
    /@icnf\.pt$/i,
    {
      url: 'https://www.icnf.pt/oquefazemos/formularios',
      form: 'https://www.icnf.pt/api/file/doc/03170b97ae28ad6c',
      how: 'icnf',
    },
  ],
  [
    /^ifcn@madeira\.gov\.pt$/i,
    { platform: 'https://simplifica.madeira.gov.pt/services/8-25-282', how: 'ifcn' },
  ],
  [/^uas\.spec@anac\.pt$/i, { url: ANAC_DRONES, platform: ANAC_PLATFORM, how: 'anacSpec' }],
  [/@anac\.pt$/i, { url: ANAC_DRONES, platform: ANAC_PLATFORM, how: 'anacAbove' }],
  [
    /^drones\.sraac@azores\.gov\.pt$/i,
    { email2: 'info.sraac@azores.gov.pt', phone: '+351292207300', how: 'azores' },
  ],
  // o do director adjunto
  [/^josemvideira\.aero@/i, { email: 'diretor.aerodromo@chaves.pt' }],
  // os gerais das câmaras, ou os antigos
  [/^geral@cm-pontedesor\.pt$/i, { email: 'aerodromo.lpso@cm-pontedesor.pt' }],
  [/^afis@cm-vilareal\.pt$/i, { email: 'aerodromo@cm-vilareal.pt' }],
  [
    /@cm-braganca\.pt$/i,
    { url: 'https://www.cm-braganca.pt/servicos/logistica-e-mobilidade/mobilidade/aerodromo' },
  ],
]

/**
 * O contacto de uma zona, já com o que está em vigor. Uma reserva por NOTAM não se pede
 * num formulário: fica só com quem dá informações.
 * @param {import('../mission/airspace/anac.js').Zone} zone @returns {Contact}
 */
export function contactOf(zone) {
  const { email = '', phone, url } = zone.by[0] ?? {}
  const { form, platform, how, ...now } = KNOWN.find(([re]) => re.test(email))?.[1] ?? {}
  return {
    // emails a fingir, de um domínio que não existe, ou que o manual da NAV contradiz
    ...(email && !/notavailable|@aerolezeria\.pt|^joaoritof8@/i.test(email) ? { email } : {}),
    ...(phone ? { phone } : {}),
    ...(url && !DEAD_LINK.test(url) ? { url } : {}),
    ...now,
    ...(zone.group !== 'notam'
      ? { form, platform, how }
      : /@aan\./i.test(email)
        ? { url: AAN_RESTRICTIONS }
        : {}),
  }
}
