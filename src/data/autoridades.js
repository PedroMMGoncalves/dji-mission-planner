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
 * Os Açores ficam como a ANAC os dá: o sítio do Governo Regional não se deixou ler.
 */

/**
 * @typedef {'icnf'|'aan'|'ifcn'|'anacSpec'} HowToAsk o texto está em `air.ask.*`
 * @typedef {{email?: string, phone?: string, url?: string, form?: string, platform?: string,
 *   how?: HowToAsk}} Contact
 */

export const AAN_PLATFORM = 'https://imagensaereas.aan.pt/'
const ANAC_DRONES =
  'https://www.anac.pt/vPT/Generico/drones/Paginas/AeronavesCivisPilotadasRemotamente.aspx'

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
  [
    /^uas\.spec@anac\.pt$/i,
    { url: ANAC_DRONES, platform: 'https://uas.anac.pt/anac-registry/', how: 'anacSpec' },
  ],
  [/@anac\.pt$/i, { url: ANAC_DRONES }],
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
    // alguns aeródromos trazem um email a fingir e o tutorial da ANAC no lugar da página
    ...(email && !/notavailable/i.test(email) ? { email } : {}),
    ...(phone ? { phone } : {}),
    ...(url && !/dnt\.anac\.pt\/tutorial/i.test(url) ? { url } : {}),
    ...now,
    ...(zone.group === 'notam' ? {} : { form, platform, how }),
  }
}
