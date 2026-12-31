/** Espaço aéreo: as zonas da ANAC e as capitanias, no mapa nacional, na missão e no preflight. */
export default {
  'air.title': { pt: 'Espaço aéreo', en: 'Airspace' },
  'air.open': {
    pt: 'Zonas com voo condicionado: mapa nacional da ANAC e das capitanias',
    en: 'Areas with flight restrictions: national map from ANAC and the harbour offices',
  },
  'air.hint': {
    pt: 'Toque no mapa para ver o que há num ponto',
    en: 'Tap the map to see what applies at a point',
  },
  'air.close': { pt: 'Voltar à missão', en: 'Back to the mission' },
  'air.search': {
    pt: 'Procurar zona, capitania ou concelho',
    en: 'Search for a zone, harbour office or municipality',
  },
  'air.noHits': { pt: 'Nada com esse nome.', en: 'Nothing with that name.' },
  'air.place': { pt: 'Concelho', en: 'Municipality' },
  'air.office': { pt: 'Capitania', en: 'Harbour office' },
  'air.region': { pt: 'Região', en: 'Region' },
  'air.region.mainland': { pt: 'Continente', en: 'Mainland' },
  'air.region.azores': { pt: 'Açores', en: 'Azores' },
  'air.region.madeira': { pt: 'Madeira', en: 'Madeira' },
  'air.show': { pt: 'Mostrar', en: 'Show' },
  'air.group.air': { pt: 'Aviação', en: 'Aviation' },
  'air.group.nature': { pt: 'Natureza', en: 'Nature' },
  'air.group.military': { pt: 'Militares', en: 'Military' },
  'air.group.coast': { pt: 'Capitanias', en: 'Harbour offices' },
  'air.group.notam': { pt: 'NOTAM', en: 'NOTAM' },
  'air.legend': { pt: 'Legenda', en: 'Legend' },
  'air.legend.prohibited': { pt: 'Proibida', en: 'Prohibited' },
  'air.legend.restricted': {
    pt: 'Proibida, salvo autorização',
    en: 'Prohibited unless authorised',
  },
  'air.legend.shore': {
    pt: 'Margem que conta para a capitania',
    en: 'Shore counted for the harbour office',
  },
  'air.legend.limited': {
    pt: 'Com autorização ou condições',
    en: 'With authorisation or conditions',
  },
  'air.legend.small': { pt: 'Zona pequena a esta escala', en: 'Small zone at this scale' },
  'air.legend.coast': { pt: 'Capitania: mar e rios', en: 'Harbour office: sea and rivers' },
  'air.legend.mission': { pt: 'A missão aberta', en: 'The open mission' },

  'air.flight': { pt: 'O seu voo', en: 'Your flight' },
  'air.flight.day': { pt: 'Dia', en: 'Day' },
  'air.flight.height': { pt: 'Altura (m)', en: 'Height (m)' },
  'air.flight.at': { pt: 'a {h} m', en: 'at {h} m' },
  'air.flight.for': { pt: 'Para o voo: {flight}', en: 'For the flight: {flight}' },
  'air.flight.later': {
    pt: 'Até lá podem sair outras reservas por NOTAM: volte a ver na véspera.',
    en: 'More NOTAM reservations may be published by then: check again the day before.',
  },
  'air.pick': { pt: 'Realçar no mapa', en: 'Highlight on the map' },
  'air.fits': {
    pt: 'A {h} m, o voo fica dentro do limite de {m} m.',
    en: 'At {h} m, the flight stays within the {m} m limit.',
  },
  'air.over': {
    pt: 'A {h} m, o voo passa do limite de {m} m.',
    en: 'At {h} m, the flight exceeds the {m} m limit.',
  },

  'air.mission': { pt: 'A missão aberta', en: 'The open mission' },
  'air.mission.none': {
    pt: 'Ainda sem área nem rota.',
    en: 'No area or route yet.',
  },
  'air.mission.clear': {
    pt: 'Nenhuma zona desta cópia toca a missão.',
    en: 'No zone in this copy touches the mission.',
  },
  'air.mission.zones': { pt: 'Zonas que toca: {names}.', en: 'Zones it touches: {names}.' },
  'air.mission.see': { pt: 'Ver a missão', en: 'See the mission' },

  'air.copy': { pt: 'Cópia da ANAC: {when}', en: 'ANAC copy: {when}' },
  'air.copy.mine': {
    pt: 'Ficheiro da ANAC aberto por si: {when}',
    en: 'ANAC file you opened: {when}',
  },
  'air.file.how': {
    pt: 'Antes do voo, descarregue o ficheiro da ANAC e abra-o aqui para ter as zonas em dia.',
    en: 'Before flying, download the ANAC file and open it here to bring the zones up to date.',
  },
  'air.file.get': { pt: 'Descarregar', en: 'Download' },
  'air.file.open': { pt: 'Abrir ficheiro', en: 'Open file' },
  'air.file.ok': { pt: 'Zonas actualizadas.', en: 'Zones updated.' },
  'air.file.older': {
    pt: 'Este ficheiro é mais antigo do que as zonas à vista: não se usou.',
    en: 'This file is older than the zones shown, so it was not used.',
  },
  'air.file.bad': {
    pt: 'Este não é o ficheiro das zonas da ANAC, ou está incompleto.',
    en: 'This is not the ANAC zones file, or it is incomplete.',
  },
  'air.copy.offline': {
    pt: 'Sem ligação: é a última cópia lida neste browser.',
    en: 'Offline: this is the last copy read in this browser.',
  },
  'air.copy.old': {
    pt: 'Tem mais de um dia: pode faltar uma reserva recente.',
    en: 'It is more than a day old: a recent reservation may be missing.',
  },
  'air.copy.confirm': {
    pt: 'Confirme na ANAC e nos NOTAM antes do voo.',
    en: 'Check ANAC and the NOTAM before flying.',
  },
  'air.copy.loading': { pt: 'A ler as zonas da ANAC…', en: 'Reading the ANAC zones…' },
  'air.copy.failed': {
    pt: 'Não foi possível ler as zonas da ANAC: não estão no mapa.',
    en: 'The ANAC zones could not be read: they are not on the map.',
  },
  'air.copy.retry': { pt: 'Tentar de novo', en: 'Try again' },
  'air.openAnac': { pt: 'Abrir ANAC', en: 'Open ANAC' },
  'air.openAan': { pt: 'Interdições da AAN', en: 'AAN restrictions' },
  'air.aan': { pt: 'Interdições da AAN: {when}', en: 'AAN restrictions: {when}' },
  'air.aan.missing': {
    pt: 'A lista das interdições temporárias da AAN não se leu, ou é antiga: veja a página da AAN.',
    en: 'The AAN list of temporary restrictions was not read, or is old: see the AAN website.',
  },
  'air.aan.unread': {
    pt: 'Interdições por desenhar: {names}. Veja a página da AAN.',
    en: 'Restrictions not drawn: {names}. See the AAN website.',
  },
  'air.openNotam': { pt: 'NOTAM na NAV', en: 'NOTAM at NAV' },

  'air.point': { pt: 'Neste ponto', en: 'At this point' },
  'air.point.close': { pt: 'Fechar o ponto', en: 'Close the point' },
  'air.worst.prohibited': { pt: 'Zona proibida', en: 'Prohibited zone' },
  'air.worst.restricted': {
    pt: 'Proibido voar sem autorização',
    en: 'No flights without an authorisation',
  },
  'air.worst.authorization': {
    pt: 'Precisa de autorização para voar aqui',
    en: 'You need an authorisation to fly here',
  },
  'air.worst.conditional': { pt: 'Voo com condições', en: 'Flight with conditions' },
  'air.worst.coast': {
    pt: 'Orla marítima: fale com a capitania',
    en: 'Coast: contact the harbour office',
  },
  'air.worst.none': { pt: 'Nenhuma zona nesta cópia', en: 'No zone in this copy' },
  'air.worst.unread': { pt: 'Zonas da ANAC por ler', en: 'ANAC zones not read' },
  'air.national': {
    pt: 'As regras nacionais aplicam-se em todo o lado, e as fotografias aéreas podem precisar de autorização da AAN.',
    en: 'National rules apply everywhere, and aerial photographs may need an authorisation from the AAN.',
  },
  'air.know': { pt: 'Para saber', en: 'Good to know' },
  'air.know.nature': {
    pt: '{name}: zona de protecção das aves, que não se podem perturbar.',
    en: '{name}: bird protection area; birds must not be disturbed.',
  },
  'air.know.aerodrome': {
    pt: '{name}: aeródromo perto; o ponto está fora das áreas com restrições.',
    en: '{name}: aerodrome nearby; the point is outside its restricted areas.',
  },

  // o que se tem de fazer, por tipo de zona
  'air.do.prohibited': { pt: 'Voo proibido', en: 'Flight prohibited' },
  'air.do.openProhibited': {
    pt: 'Voo proibido na categoria aberta',
    en: 'Flight prohibited in the open category',
  },
  'air.do.restricted': {
    pt: 'Voo proibido, salvo autorização: {by}',
    en: 'Flight prohibited unless authorised: {by}',
  },
  'air.do.authorization': { pt: 'Pedir autorização: {by}', en: 'Request authorisation: {by}' },
  'air.do.conditional': { pt: 'Voo com condições', en: 'Flight with conditions' },
  'air.heights': { pt: 'Do solo a {to} m.', en: 'From the ground to {to} m.' },
  'air.heightsUnsaid': {
    pt: 'A altura não vem indicada: conte desde o solo.',
    en: 'No height is given: assume it starts at the ground.',
  },
  'air.heightsFrom': { pt: 'Dos {from} aos {to} m.', en: 'From {from} to {to} m.' },
  'air.heightsSea': {
    pt: 'Até {to} m acima do nível do mar.',
    en: 'Up to {to} m above sea level.',
  },
  'air.when.always': { pt: 'Sempre em vigor.', en: 'Always in force.' },
  'air.when.until': { pt: 'Em vigor até {to}.', en: 'In force until {to}.' },
  'air.when.span': { pt: 'De {from} a {to}.', en: 'From {from} to {to}.' },
  'air.when.daylight': { pt: 'Durante o dia.', en: 'During daylight.' },
  'air.when.hours': { pt: 'Das {hours} (UTC).', en: '{hours} (UTC).' },
  'air.when.hoursJoin': { pt: '{from} às {to}', en: '{from} to {to}' },
  'air.when.and': { pt: ' e das ', en: ' and ' },
  'air.call': { pt: 'Ligar', en: 'Call' },
  'air.callTo': { pt: 'Ligar para {who}: {phone}', en: 'Call {who}: {phone}' },
  'air.writeTo': { pt: 'Escrever a {who}: {email}', en: 'Write to {who}: {email}' },
  'air.website': { pt: 'Página', en: 'Website' },
  'air.websiteOf': { pt: 'Página de {who}', en: '{who} website' },
  'air.form': { pt: 'Formulário', en: 'Form' },
  'air.formOf': { pt: 'Formulário do pedido: {who}', en: 'Request form: {who}' },
  'air.platform': { pt: 'Fazer o pedido', en: 'Make the request' },
  'air.platformOf': { pt: 'Plataforma do pedido: {who}', en: 'Request platform: {who}' },
  'air.photos': { pt: 'Autorização de imagens (AAN)', en: 'Image authorisation (AAN)' },
  // como cada entidade recebe os pedidos (src/data/autoridades.js)
  'air.ask.icnf': {
    pt: 'Envie por email o formulário e o KML (ou as coordenadas) da área, 10 dias úteis antes ou mais. A resposta pode levar 30 a 45 dias úteis. Hélices metálicas não são permitidas.',
    en: 'Email the form and the KML (or coordinates) of the area at least 10 working days ahead. The reply may take 30 to 45 working days. Metal propellers are not allowed.',
  },
  'air.ask.aan': {
    pt: 'O pedido faz-se só na plataforma e-AAN, 10 dias antes ou mais. O email é para dúvidas.',
    en: 'Requests are made only on the e-AAN platform, at least 10 days ahead. The email is for questions.',
  },
  'air.ask.ifcn': {
    pt: 'O pedido faz-se na plataforma SIMplifica, 10 dias antes ou mais.',
    en: 'Requests are made on the SIMplifica platform, at least 10 days ahead.',
  },
  'air.ask.anacAbove': {
    pt: 'Acima disso, o voo é da categoria específica: a autorização pede-se na plataforma da ANAC, 60 dias antes ou mais.',
    en: 'Above that, the flight is in the specific category: request authorisation on the ANAC platform, at least 60 days ahead.',
  },
  'air.ask.azores': {
    pt: 'Para trabalhos técnicos ou científicos, o pedido faz-se por email, 10 dias antes ou mais. O formulário da página é só para voos lúdicos.',
    en: 'For technical or scientific work, make the request by email, at least 10 days ahead. The form on the website is for recreational flights only.',
  },
  'air.ask.anacSpec': {
    pt: 'A autorização da categoria específica pede-se na plataforma da ANAC, 60 dias antes ou mais.',
    en: 'Authorisation for the specific category is requested on the ANAC platform, at least 60 days ahead.',
  },

  // as mensagens da ANAC, por extenso (src/i18n/airspace.js)
  'air.msg.openProhibited': {
    pt: 'Na categoria específica, fale com a ANAC.',
    en: 'In the specific category, contact ANAC.',
  },
  'air.msg.aan': {
    pt: 'Em todas as categorias, só com autorização da AAN.',
    en: 'In all categories, only with an authorisation from the AAN.',
  },
  'air.msg.obstacle': {
    pt: 'Na categoria aberta, sem autorização só até à altura dos obstáculos num raio de 75 m. Acima disso, pedir a {who}.',
    en: 'In the open category, without authorisation only up to the height of the obstacles within 75 m. Above that, ask {who}.',
  },
  'air.msg.runway': { pt: 'quem dirige a pista', en: 'the airfield manager' },
  'air.msg.aerodrome': { pt: 'quem dirige o aeródromo', en: 'the aerodrome manager' },
  'air.msg.heliport': { pt: 'quem dirige o heliporto', en: 'the heliport manager' },
  'air.msg.afis': {
    pt: 'AFIS ou a quem dirige o aeródromo',
    en: 'AFIS or the aerodrome manager',
  },
  'air.msg.upTo': {
    pt: 'Na categoria aberta, até {m} m do solo ou à altura dos obstáculos num raio de 75 m. O drone tem de indicar a altura.',
    en: 'In the open category, up to {m} m above ground or the height of the obstacles within 75 m. The drone must show its height.',
  },
  'air.msg.aanBan': {
    pt: 'Interdição temporária ({event}): só voam aeronaves de Estado, de emergência médica e as que a AAN indicar.',
    en: 'Temporary restriction ({event}): only State and medical emergency aircraft may fly, and those the AAN allows.',
  },
  'air.msg.aanReserve': {
    pt: 'Espaço aéreo reservado ({event}): confirme com a AAN se pode voar.',
    en: 'Reserved airspace ({event}): check with the AAN whether you may fly.',
  },
  'air.msg.reserve': {
    pt: 'Reserva de espaço aéreo por NOTAM. Informações: {who}.',
    en: 'Airspace reservation by NOTAM. Information: {who}.',
  },
  // o que o diploma da área protegida deixa autorizar (src/data/planosNatureza.js)
  'air.plan.science': {
    pt: 'O ICNF pode autorizar voos para trabalhos científicos.',
    en: 'The ICNF may authorise flights for scientific work.',
  },
  'air.plan.island': {
    pt: 'Em terra, o ICNF pode autorizar voos para trabalhos científicos; no mar, o diploma não o prevê.',
    en: 'On land, the ICNF may authorise flights for scientific work; at sea, the regulation does not provide for it.',
  },
  'air.plan.manage': {
    pt: 'Podem ser autorizados voos com fins científicos ou de gestão da reserva: fale com o ICNF.',
    en: 'Flights for science or for managing the reserve may be authorised: contact the ICNF.',
  },
  'air.plan.works': {
    pt: 'O ICNF pode autorizar voos para trabalhos específicos.',
    en: 'The ICNF may authorise flights for specific work.',
  },
  'air.plan.study': {
    pt: 'O ICNF pode autorizar voos de investigação científica, monitorização ou educação ambiental.',
    en: 'The ICNF may authorise flights for research, monitoring or environmental education.',
  },
  'air.plan.monitoring': {
    pt: 'O ICNF pode autorizar voos de monitorização ambiental.',
    en: 'The ICNF may authorise environmental monitoring flights.',
  },
  'air.plan.drones': {
    pt: 'O uso de drones depende de autorização prévia do IFCN.',
    en: 'Drones need prior authorisation from the IFCN.',
  },
  'air.plan.none': {
    pt: 'O diploma não prevê autorização para este voo: confirme com o ICNF.',
    en: 'The regulation has no authorisation for this flight: check with the ICNF.',
  },
  'air.msg.web': {
    pt: 'As condições estão na página da entidade.',
    en: 'See the conditions on the authority’s website.',
  },

  'air.coast.office': { pt: 'Capitania do Porto de {name}', en: '{name} Harbour Office' },
  'air.coast.authorization': {
    pt: 'Pedir autorização ao Capitão do Porto',
    en: 'Request authorisation from the Harbour Master',
  },
  'air.coast.authorizationHours': {
    pt: 'Pedir autorização ao Capitão do Porto, {h} h antes ou mais',
    en: 'Request authorisation from the Harbour Master, at least {h} h ahead',
  },
  'air.coast.notice': {
    pt: 'Comunicar o voo à capitania antes de voar',
    en: 'Notify the harbour office before flying',
  },
  'air.coast.port': {
    pt: 'Sobre o porto, pedir autorização ao Capitão do Porto',
    en: 'Over the port, request authorisation from the Harbour Master',
  },
  'air.coast.portOnly': {
    pt: 'Fora do porto, o edital não pede autorização.',
    en: 'Outside the port, the notice does not ask for authorisation.',
  },
  'air.coast.aan': {
    pt: 'Levantamento permitido com autorização da AAN',
    en: 'Surveys allowed with an authorisation from the AAN',
  },
  'air.coast.ask': { pt: 'Perguntar à capitania', en: 'Ask the harbour office' },
  'air.coast.edital': { pt: 'Edital n.º {n}.', en: 'Notice no. {n}.' },
  'air.coast.silent': {
    pt: 'O edital n.º {n} não fala de drones.',
    en: 'Notice no. {n} does not mention drones.',
  },
  'air.coast.noEdital': {
    pt: 'Sem edital conhecido sobre drones.',
    en: 'No known notice about drones.',
  },
  'air.coast.where': {
    pt: 'Vale no mar, nas rias, nos rios indicados na lei e nos 50 m da margem. O limite no mapa é aproximado, e por isso contam-se 150 m em terra (300 m do eixo dos rios).',
    en: 'Applies at sea, in lagoons, in the rivers set by law and within 50 m of the shore. The limit on the map is approximate, so 150 m inland are counted (300 m from the centreline of rivers).',
  },
  'air.coast.read': { pt: 'Editais lidos em {date}.', en: 'Notices read on {date}.' },
  'air.coast.page': { pt: 'Editais', en: 'Notices' },
  'air.coast.pageOf': { pt: 'Editais da {who}', en: '{who} notices' },
  'air.note.beachClosed': {
    pt: 'Praias interditas a drones na época balnear.',
    en: 'Beaches closed to drones in the bathing season.',
  },
  'air.note.beachUnits': {
    pt: 'Na época balnear, não sobre as zonas concessionadas das praias.',
    en: 'In the bathing season, not over the serviced beach areas.',
  },
  'air.note.beachPhotos': {
    pt: 'Imagens nas praias entre as 9 h e as 19 h, na época balnear: só com autorização.',
    en: 'Images on beaches from 9:00 to 19:00 in the bathing season: only with authorisation.',
  },
  'air.note.port': {
    pt: 'Sobre o porto, também a autorização da autoridade portuária.',
    en: 'Over the port, the port authority must also agree.',
  },
  'air.note.portOpinion': {
    pt: 'Sobre o porto, também o parecer da administração do porto.',
    en: 'Over the port, the port administration must also give its opinion.',
  },
  'air.note.portWeek': {
    pt: 'Também a da autoridade portuária, com uma semana de antecedência.',
    en: 'The port authority must also agree, one week ahead.',
  },
  'air.note.others': {
    pt: 'O mesmo edital pede autorização, 48 h antes, às «restantes aeronaves»: pergunte se se aplica ao seu voo.',
    en: 'The same notice asks “other aircraft” for an authorisation, 48 h ahead: ask whether it applies to your flight.',
  },
  'air.note.wind': {
    pt: 'Proibido com aviso amarelo de vento, ou pior, do IPMA.',
    en: 'Prohibited under an IPMA wind warning, yellow or above.',
  },
  'air.note.lighthouses': {
    pt: 'Não sobre faróis, farolins e zonas militares.',
    en: 'Not over lighthouses, beacons or military areas.',
  },
  'air.note.facilities': {
    pt: 'Não sobre as instalações da Autoridade Marítima.',
    en: 'Not over Maritime Authority facilities.',
  },
  'air.note.park': {
    pt: 'No parque natural, só com parecer favorável do ICNF.',
    en: 'In the nature park, only with a favourable opinion from ICNF.',
  },
  'air.note.commercial': {
    pt: 'A autorização é para voos comerciais, e também a de quem administra o local.',
    en: 'The authorisation is for commercial flights, along with that of whoever manages the site.',
  },
  'air.note.people': { pt: 'Não sobre pessoas.', en: 'Not over people.' },
  'air.note.data': {
    pt: 'Juntar as autorizações da ANAC e da AAN que se apliquem, e a da CNPD se houver imagens.',
    en: 'Attach the ANAC and AAN authorisations that apply, and the CNPD one if images are taken.',
  },

  'map.airspace': {
    pt: 'Zonas de voo (ANAC e capitanias)',
    en: 'Flight zones (ANAC and harbour offices)',
  },
  'legend.airspace': { pt: 'Zonas de voo', en: 'Flight zones' },
  'legend.airspaceDesc': {
    pt: 'vermelho: proibida · laranja: proibida, salvo autorização · amarelo: autorização ou condições · azul: capitania',
    en: 'red: prohibited · orange: prohibited unless authorised · yellow: authorisation or conditions · blue: harbour office',
  },
}
