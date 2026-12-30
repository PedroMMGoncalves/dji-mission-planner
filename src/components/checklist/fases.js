// Checklist de campo: as fases, os grupos e os itens, com os textos tirados do plano.
import { bi } from './textos.js'

/**
 * Atalho para declarar um item: texto, nota opcional, crítico opcional e o que o payload
 * tem de ter para o item fazer sentido (uma de checklistNeeds, src/data/sensorTypes.js).
 */
const it = (texto, nota = null, critico = false, precisa = null) => ({
  texto,
  nota,
  critico,
  precisa,
})

/**
 * As fases com o que se aplica ao payload: cada item leva o índice com que foi declarado
 * (`ii`), porque o estado gravado é indexado por fase/grupo/item e não pode mudar com o
 * sensor. Um grupo sem itens fica no seu sítio, vazio, e não se mostra.
 * @param {any[]} fases
 * @param {Record<string, boolean>} needs checklistNeeds
 */
export const fasesPara = (fases, needs) =>
  fases.map((f) => ({
    ...f,
    grupos: f.grupos.map((g) => ({
      ...g,
      itens: g.itens
        .map((item, ii) => ({ ...item, ii }))
        .filter((item) => !item.precisa || needs[item.precisa]),
    })),
  }))

/**
 * As fases e os itens, com os textos tirados do plano (M3-U11): o que o ficheiro
 * leva, por tipo de sensor (planSpec), os GCPs planeados, a reserva com que o tempo útil
 * foi medido, e o item da altura única só sem seguir terreno. `ctx`:
 * {plano: par PT/EN, sensorType, imu: par PT/EN ou null, gcps, terrainFollowOn}.
 */
/** Os dados que se trazem do campo, pelo nome que têm com cada sensor. */
const DADOS = {
  magnetometer: bi('Dados do sensor copiados', 'Sensor data copied'),
  lidar: bi('Dados do scanner e imagens copiados', 'Scanner data and images copied'),
}
const copiados = (tipo) => {
  const d = DADOS[tipo] ?? bi('Imagens copiadas', 'Images copied')
  return bi(`${d.pt} para disco externo no campo`, `${d.en} to an external drive in the field`)
}

export const fasesDe = (ctx) => [
  {
    id: 'pre',
    titulo: bi('Pré-campo', 'Pre-field'),
    grupos: [
      {
        titulo: bi('Plataforma', 'Platform'),
        itens: [
          it(
            bi(
              'Inspecção visual — fuselagem, braços, hélices',
              'Visual inspection — airframe, arms, propellers',
            ),
            bi('Fissuras, folgas, danos físicos', 'Cracks, play, physical damage'),
            true,
          ),
          it(
            bi(
              'Hélices fixas com sentido correcto por motor',
              'Propellers secured with correct rotation per motor',
            ),
            null,
            true,
          ),
          it(
            bi(
              'Motores livres de detritos, sem ruído anormal',
              'Motors free of debris, no abnormal noise',
            ),
          ),
          it(bi('Sistema de aterragem / patins verificado', 'Landing gear / skids checked')),
        ],
      },
      {
        titulo: bi('Software e firmware', 'Software and firmware'),
        itens: [
          it(
            bi(
              'Firmware do UAS actualizado — versão estável',
              'UAS firmware up to date — stable release',
            ),
            bi(
              'Não actualizar em campo, apenas em base',
              'Do not update in the field, only at base',
            ),
            true,
          ),
          it(
            bi('Software de missão actualizado', 'Mission planning software up to date'),
            bi('DJI Pilot 2', 'DJI Pilot 2'),
          ),
          it(
            bi(
              'Software de processamento testado e licenças válidas',
              'Processing software tested and licences valid',
            ),
            ctx.sensorType === 'camera'
              ? bi('WebODM, Pix4D, Metashape', 'WebODM, Pix4D, Metashape')
              : null,
          ),
          it(
            bi('Plano de voo carregado e validado', 'Flight plan uploaded and validated'),
            ctx.plano,
            true,
          ),
        ],
      },
      {
        titulo: bi('Energia', 'Power'),
        itens: [
          it(
            bi(
              'Baterias de voo ≥ 95% — tensão por célula ok',
              'Flight batteries ≥ 95% — cell voltage OK',
            ),
            null,
            true,
          ),
          it(
            bi(
              'Bateria do comando e tablet carregadas',
              'Remote controller and tablet batteries charged',
            ),
          ),
          it(
            bi(
              'Baterias reserva em bolsa LiPo anti-chama',
              'Spare batteries in fireproof LiPo bag',
            ),
          ),
          it(
            bi(
              'Carregador de campo + powerbank disponíveis',
              'Field charger + power bank available',
            ),
          ),
          it(
            bi('Gerador verificado com combustível', 'Generator checked and fuelled'),
            bi(
              'Missões em áreas remotas sem rede eléctrica',
              'Missions in remote areas with no mains power',
            ),
          ),
        ],
      },
      {
        titulo: bi('Câmara / Sensor', 'Camera / Sensor'),
        itens: [
          it(
            bi(
              'Cartões SD formatados na câmara, capacidade suficiente + extras',
              'SD cards formatted in the camera, sufficient capacity + spares',
            ),
            null,
            true,
            'photos',
          ),
          it(
            bi(
              'Lente limpa — sem poeira ou impressões digitais',
              'Lens clean — no dust or fingerprints',
            ),
            null,
            false,
            'optics',
          ),
          it(
            bi('Parâmetros da câmara configurados', 'Camera settings configured'),
            bi('ISO, obturador', 'ISO, shutter speed'),
            false,
            'photos',
          ),
          it(
            bi('Gimbal desbloqueado com movimentação livre', 'Gimbal unlocked and moving freely'),
            null,
            false,
            'photos',
          ),
          it(
            bi('Painel radiométrico incluído', 'Radiometric panel packed'),
            bi(
              'Multiespectral: fotografar antes e depois do voo',
              'Multispectral: photograph before and after the flight',
            ),
            false,
            'multispectral',
          ),
        ],
      },
      {
        titulo: bi('Referenciação', 'Georeferencing'),
        itens: [
          it(
            bi(
              'Sistema de referência e datum definidos e documentados',
              'Reference system and datum defined and documented',
            ),
            bi('WGS84 / PT-TM06', 'WGS84 / PT-TM06'),
          ),
          it(
            bi(
              'Equipamento GNSS/RTK preparado e testado',
              'GNSS/RTK equipment prepared and tested',
            ),
          ),
          it(
            bi('Targets GCP preparados e identificados', 'GCP targets prepared and labelled'),
            bi(
              `Contraste com o terreno; ${ctx.gcps} ${ctx.gcps === 1 ? 'planeado' : 'planeados'} no cartão 6`,
              `Contrast against the ground; ${ctx.gcps} planned on card 6`,
            ),
            false,
            'gcps',
          ),
          it(bi('Cartografia de base da área disponível', 'Base mapping of the area available')),
        ],
      },
      {
        titulo: bi('Plano de voo e segurança', 'Flight plan and safety'),
        itens: [
          it(
            bi(
              'Altura de segurança acima dos obstáculos definida',
              'Safe height above obstacles defined',
            ),
          ),
          it(
            bi(
              'Autonomia: cada voo cabe no tempo útil do plano',
              'Endurance: every flight fits in the plan’s usable time',
            ),
            bi(
              'O tempo útil já desconta a reserva com que foi medido (15–20 %)',
              'The usable time already deducts the reserve it was measured with (15–20 %)',
            ),
          ),
          it(
            bi('Autorização de voo / NOTAM obtida', 'Flight authorisation / NOTAM obtained'),
            null,
            true,
          ),
          it(
            bi('Previsão meteorológica consultada', 'Weather forecast checked'),
            bi(
              'Vento ≤ 10 m/s, sem chuva, boa visibilidade',
              'Wind ≤ 10 m/s, no rain, good visibility',
            ),
            true,
          ),
          it(
            bi('Briefing de segurança à equipa preparado', 'Safety briefing for the crew prepared'),
          ),
        ],
      },
      // Grupo condicional (T2.4): só aparece com payload LiDAR activo.
      // Textos provisórios — redacção final e durações a validar em campo.
      {
        titulo: bi('LiDAR', 'LiDAR'),
        appliesTo: 'lidar',
        itens: [
          it(
            bi('Armazenamento do scanner com espaço livre', 'Scanner storage with free space'),
            bi(
              'Cartão/SSD formatado; capacidade para o dia',
              'Card/SSD formatted; capacity for the day',
            ),
            true,
          ),
          it(
            bi('Bateria própria do scanner carregada', 'Scanner battery charged'),
            null,
            true,
            'ownBattery',
          ),
          it(
            bi('Plano PPK: base GNSS e ficheiros RINEX', 'PPK plan: GNSS base and RINEX files'),
            bi(
              'Estação base própria montada ou CORS definida',
              'Own base station planned or CORS chosen',
            ),
            true,
          ),
        ],
      },
      // Grupo condicional: só aparece com uma missão de corredor activa
      // (appliesTo 'corridor'). Acrescentado no FIM dos grupos da fase, como
      // o de fachada, para não deslocar índices já publicados — o estado
      // gravado é indexado por fase/grupo/item.
      {
        titulo: bi('Corredor', 'Corridor'),
        appliesTo: 'corridor',
        itens: [
          it(
            bi(
              'Traçado do eixo confirmado contra cartografia actual',
              'Centreline checked against current mapping',
            ),
            bi(
              'Obras, desvios e troços cortados desde o último levantamento',
              'Works, diversions and closed sections since the last survey',
            ),
          ),
          it(
            bi(
              'Autorização de sobrevoo do corredor e do domínio público envolvido',
              'Overflight permission for the corridor and the public domain crossed',
            ),
            null,
            true,
          ),
          it(
            bi(
              'Pontos de descolagem e recolha ao longo do traçado, com acesso viário',
              'Take-off and recovery points along the route, with road access',
            ),
            bi(
              'Dividido por bateria, o corredor tem um voo por troço do eixo: um ponto para cada. Com bases marcadas, a ida e a volta contam na divisão',
              'Split by battery, the corridor has one flight per stretch of the centreline: one point for each. With bases marked, the way out and back counts in the split',
            ),
          ),
          ...(ctx.terrainFollowOn
            ? [
                it(
                  bi(
                    'Alturas a seguir o terreno validadas contra o relevo (perfil e folga ao solo)',
                    'Terrain-following heights validated against the relief (profile and ground clearance)',
                  ),
                  bi(
                    'Modo nadir com seguimento de terreno: cada waypoint leva a sua altura; a cota de descolagem é a referência',
                    'Nadir with terrain following: each waypoint carries its own height; the take-off elevation is the reference',
                  ),
                  true,
                ),
              ]
            : [
                it(
                  bi(
                    'Altura única validada contra o ponto mais alto de todo o traçado',
                    'Single height validated against the highest point of the whole route',
                  ),
                  bi(
                    'Modo nadir sem seguimento de terreno: a cota de descolagem é a referência de tudo',
                    'Nadir only, no terrain following: the take-off elevation is the reference throughout',
                  ),
                  true,
                ),
              ]),
        ],
      },
      // Grupo condicional: só aparece com um magnetómetro activo (appliesTo
      // 'magnetometer'). No FIM dos grupos da fase, para não deslocar os
      // índices já gravados. Textos a validar em campo.
      {
        titulo: bi('Magnetómetro', 'Magnetometer'),
        appliesTo: 'magnetometer',
        itens: [
          it(
            bi(
              'Sensor fixo ao trem de aterragem, sem folgas',
              'Sensor fixed to the landing gear, no play',
            ),
            bi(
              'Cabos presos; nada solto junto dos sensores',
              'Cables secured; nothing loose near the sensors',
            ),
            true,
          ),
          it(
            bi('Armazenamento e bateria do sensor', 'Sensor storage and battery'),
            bi(
              'Espaço e carga para todos os voos do dia',
              'Space and charge for all the flights of the day',
            ),
            true,
          ),
          it(
            bi('Estação base no ponto de sempre', 'Base station at the usual point'),
            bi(
              'O mesmo ponto em todos os dias; longe de estradas, veículos, vedações e linhas eléctricas',
              'The same point every day; away from roads, vehicles, fences and power lines',
            ),
            true,
          ),
          it(
            bi(
              'Estação base a gravar antes do primeiro voo',
              'Base station recording before the first flight',
            ),
            bi('Anotar a hora de início', 'Note the start time'),
            true,
          ),
          it(
            bi(
              'Objectos metálicos longe do sensor e da base',
              'Metal objects away from the sensor and the base',
            ),
            bi('Viaturas, ferramentas, telemóveis', 'Vehicles, tools, phones'),
          ),
          it(
            bi(
              'Estação base: registo contínuo, em hora UTC',
              'Base station: continuous recording, in UTC',
            ),
            bi(
              'O mesmo relógio do sensor; sem ela a variação diurna não se separa da deriva entre voos',
              'The same clock as the sensor; without it the diurnal variation cannot be separated from the drift between flights',
            ),
            true,
          ),
          it(
            bi('Actividade geomagnética do dia', 'Geomagnetic activity of the day'),
            bi(
              'Não voar com tempestade geomagnética (Kp 5 ou mais); parar se a estação base mostrar variação rápida',
              'Do not fly during a geomagnetic storm (Kp 5 or higher); stop if the base station shows rapid variation',
            ),
            true,
          ),
          it(
            bi(
              '«Linhas nos dois sentidos» ligado no primeiro dia da campanha',
              '“Lines in both directions” on for the first day of the campaign',
            ),
            bi(
              'A diferença entre os dois sentidos é o erro de rumo que a calibração deixou',
              'The difference between the two directions is the heading error left by the calibration',
            ),
            false,
          ),
        ],
      },
    ],
  },
  {
    id: 'durante',
    titulo: bi('Durante', 'In-field'),
    grupos: [
      {
        titulo: bi('Chegada ao local', 'Arrival on site'),
        itens: [
          it(
            bi('Reconhecimento visual da área', 'Visual survey of the area'),
            bi(
              'Obstáculos, linhas de alta tensão, espaço aéreo',
              'Obstacles, high-voltage power lines, airspace',
            ),
          ),
          it(
            bi(
              'Zona de exclusão demarcada e briefing feito',
              'Exclusion zone marked out and briefing delivered',
            ),
          ),
          it(
            bi('GCPs colocados e coordenadas registadas', 'GCPs laid out and coordinates recorded'),
            null,
            true,
            'gcps',
          ),
          it(
            bi('Calibração IMU se necessário', 'IMU calibration if required'),
            bi('novo local', 'new site'),
          ),
          it(
            bi('Calibração da bússola se necessário', 'Compass calibration if required'),
            bi('Obrigatório após transporte longo', 'Mandatory after long-distance transport'),
          ),
          it(
            bi(
              'Painel radiométrico fotografado antes do voo',
              'Radiometric panel photographed before flight',
            ),
            null,
            false,
            'multispectral',
          ),
        ],
      },
      // os quatro grupos que se repetem em cada voo («Por voo»): as mesmas
      // caixas em todos os voos; o selector de voo só escolhe o que se mostra
      {
        titulo: bi('Descolagem', 'Take-off'),
        porVoo: true,
        itens: [
          it(
            bi('Sinal GNSS estável', 'GNSS signal stable'),
            bi('≥ 12 satélites, HDOP < 1.5', '≥ 12 satellites, HDOP < 1.5'),
            true,
          ),
          it(bi('Home Point definido e confirmado', 'Home Point set and confirmed'), null, true),
          it(
            bi(
              'Nível de bateria confirmado antes de armar',
              'Battery level confirmed before arming',
            ),
          ),
          it(
            bi(
              'Área de descolagem livre de pessoas e obstáculos',
              'Take-off area clear of people and obstacles',
            ),
            null,
            true,
          ),
          it(
            bi(
              'Hover 30 s após descolagem — comportamento normal',
              'Hover 30 s after take-off — behaviour normal',
            ),
            null,
            true,
          ),
          it(bi('Hora de início registada', 'Start time recorded')),
        ],
      },
      {
        titulo: bi('Monitorização em voo', 'In-flight monitoring'),
        porVoo: true,
        itens: [
          it(
            bi(
              'Bateria monitorizada: regressar com a reserva com que o tempo útil foi medido (15–20 %); o plano já a desconta',
              'Battery monitored: return with the reserve the usable time was measured with (15–20 %); the plan already deducts it',
            ),
            null,
            true,
          ),
          it(bi('Sinal de telemetria e RC estáveis', 'Telemetry and RC links stable')),
          it(
            bi('Câmara a capturar', 'Camera capturing'),
            bi('live feed confirmado', 'live feed confirmed'),
            false,
            'photos',
          ),
          it(bi('Meteorologia reavaliada em voo', 'Weather reassessed during flight')),
          it(bi('Espaço aéreo monitorizado', 'Airspace monitored')),
          it(bi('Anomalias registadas em tempo real', 'Anomalies logged in real time')),
        ],
      },
      {
        titulo: bi('Aterragem', 'Landing'),
        porVoo: true,
        itens: [
          it(bi('Confirmar bateria antes do retorno', 'Confirm battery before return leg')),
          it(bi('Zona de aterragem livre e visível', 'Landing zone clear and in sight')),
          it(
            bi(
              'Motores desarmados após aterragem completa',
              'Motors disarmed after touchdown is complete',
            ),
            null,
            true,
          ),
          it(bi('Hora de fim e duração registadas', 'End time and duration recorded')),
        ],
      },
      {
        titulo: bi('Entre voos', 'Between flights'),
        porVoo: true,
        itens: [
          it(bi('Substituição de bateria — registar ID', 'Battery swap — record ID')),
          it(
            bi('Verificação rápida de câmara e cartão SD', 'Quick check of camera and SD card'),
            null,
            false,
            'photos',
          ),
          it(
            bi(
              'Painel radiométrico refotografado se a luz mudou',
              'Radiometric panel re-photographed if the light changed',
            ),
            null,
            false,
            'multispectral',
          ),
          it(
            bi('Plano do voo seguinte confirmado', 'Next flight plan confirmed'),
            bi('sem falhas', 'no gaps'),
          ),
          it(
            bi('Inspecção visual rápida da plataforma', 'Quick visual inspection of the aircraft'),
          ),
        ],
      },
      // Grupo condicional (T2.4): só aparece com payload LiDAR activo.
      // Textos provisórios — redacção final e durações a validar em campo.
      {
        titulo: bi('LiDAR', 'LiDAR'),
        appliesTo: 'lidar',
        itens: [
          it(
            bi('Base GNSS a registar antes da descolagem', 'GNSS base logging before take-off'),
            bi('Confirmar gravação e taxa (≥ 1 Hz)', 'Confirm recording and rate (≥ 1 Hz)'),
            true,
          ),
          it(
            bi(
              'Alinhamento estático do IMU antes de descolar',
              'Static IMU alignment before take-off',
            ),
            bi(
              'Scanner ligado, plataforma imóvel (~1–3 min)',
              'Scanner on, aircraft still (~1–3 min)',
            ),
            true,
          ),
          it(
            bi(
              'Manobras de calibração antes das linhas',
              'Calibration manoeuvres before the lines',
            ),
            ctx.imu ??
              bi(
                'Ex.: oitos / acelerações, conforme o fabricante',
                'E.g. figure-eights / accelerations, per manufacturer',
              ),
            true,
          ),
          it(
            bi(
              'Manobras de calibração depois das linhas',
              'Calibration manoeuvres after the lines',
            ),
            ctx.imu,
          ),
          it(bi('Alinhamento estático final após aterrar', 'Final static alignment after landing')),
        ],
      },
      // Grupo condicional (R2.6): só aparece com uma missão de fachada
      // activa (appliesTo 'face'). Acrescentado DEPOIS do grupo LiDAR para
      // não deslocar índices de grupos já publicados — o estado gravado é
      // indexado por fase/grupo/item. Textos provisórios, o Pedro afina.
      {
        titulo: bi('Modo Face', 'Face mode'),
        appliesTo: 'face',
        itens: [
          it(
            bi(
              'Fix RTK verificado antes da primeira passagem',
              'RTK fix verified before the first pass',
            ),
            null,
            true,
          ),
          it(
            bi(
              'Sombreamento GNSS / multipath junto à face avaliado',
              'GNSS shadowing / multipath near the face assessed',
            ),
            bi(
              'Faces altas bloqueiam constelação — vigiar o n.º de satélites',
              'High faces block the constellation — watch satellite count',
            ),
            true,
          ),
          it(
            bi(
              'Rotores de vento no lado de sotavento considerados',
              'Wind rotors on the lee side considered',
            ),
            bi(
              'Turbulência junto à crista e à base da face',
              'Turbulence near the crest and the foot of the face',
            ),
            true,
          ),
          it(
            bi(
              'Linha de vista visual ao longo de toda a face',
              'Visual line of sight along the whole face',
            ),
          ),
          it(
            bi(
              'Afastamento confirmado com o conhecimento mais recente da superfície',
              'Standoff confirmed against the newest surface knowledge',
            ),
            bi(
              'Modelo local (MDT/MDS) se existir; sem ele o afastamento fica por verificar',
              'Local DTM/DSM when available; without it the standoff stays unverified',
            ),
            true,
          ),
        ],
      },
      // Grupo condicional: só aparece com uma missão de corredor activa
      // (appliesTo 'corridor'). Acrescentado no FIM dos grupos da fase, como
      // o de fachada, para não deslocar índices já publicados — o estado
      // gravado é indexado por fase/grupo/item.
      {
        titulo: bi('Corredor', 'Corridor'),
        appliesTo: 'corridor',
        itens: [
          it(
            bi(
              'Obstáculos verticais no corredor levantados',
              'Vertical obstacles in the corridor surveyed',
            ),
            bi(
              'Postes, cabos, pontes, antenas, guindastes',
              'Poles, cables, bridges, antennas, cranes',
            ),
            true,
          ),
          it(
            bi(
              'Distância mínima a linhas eléctricas em tensão respeitada',
              'Minimum distance to live power lines respected',
            ),
            bi(
              'Vigiar também a interferência electromagnética na bússola',
              'Watch for electromagnetic interference on the compass as well',
            ),
            true,
          ),
          it(
            bi(
              'Trânsito por baixo do corredor acautelado e avisado',
              'Traffic under the corridor accounted for and warned',
            ),
            bi(
              'Rodoviário, ferroviário, pedonal — e quem faz o aviso',
              'Road, rail, pedestrian — and who issues the warning',
            ),
          ),
          it(
            bi(
              'Passagens partidas do planeamento revistas troço a troço',
              'Split passes from planning reviewed run by run',
            ),
            bi(
              'Decidir o que fazer à cobertura em falta nas curvas apertadas',
              'Decide what to do about the coverage missing on tight bends',
            ),
          ),
          it(
            bi('Vento transversal ao eixo avaliado', 'Crosswind to the centreline assessed'),
            bi(
              'Corredores longos dão exposição prolongada num só rumo',
              'Long corridors mean prolonged exposure on a single heading',
            ),
          ),
          it(
            bi(
              'Ponto de retoma anotado a cada troca de bateria',
              'Resume point noted at every battery change',
            ),
            null,
            true,
          ),
        ],
      },
      // Grupo condicional: só aparece com um magnetómetro activo (appliesTo
      // 'magnetometer'). No FIM dos grupos da fase, para não deslocar os
      // índices já gravados. Textos a validar em campo.
      {
        titulo: bi('Magnetómetro', 'Magnetometer'),
        appliesTo: 'magnetometer',
        itens: [
          it(
            bi(
              'Sensor a gravar antes de armar os motores',
              'Sensor recording before arming the motors',
            ),
            null,
            true,
          ),
          it(
            bi(
              'Cerca de 1 min pousado a gravar, antes da descolagem',
              'About 1 min on the ground recording, before take-off',
            ),
            bi(
              'Mede o erro de altitude do GPS do sensor',
              'Measures the altitude error of the sensor GPS',
            ),
            true,
          ),
          it(
            bi(
              'Cerca de 1 min pousado a gravar, depois da aterragem',
              'About 1 min on the ground recording, after landing',
            ),
            bi('Só depois parar a gravação', 'Only then stop recording'),
            true,
          ),
          it(
            bi(
              'Mesma velocidade nos dois sentidos das linhas',
              'Same speed in both line directions',
            ),
            bi('Não alterar a velocidade a meio do voo', 'Do not change the speed mid-flight'),
          ),
          it(
            bi(
              'Estação base a gravar durante todo o voo',
              'Base station recording throughout the flight',
            ),
            null,
            true,
          ),
          it(
            bi(
              'Voo de calibração feito antes das linhas',
              'Calibration flight done before the lines',
            ),
            bi(
              'Uma vez por dia de campo, e de novo se o sensor foi desmontado; nos dias seguintes, o KMZ só da calibração',
              'Once per field day, and again if the sensor was removed; on the following days, the calibration-only KMZ',
            ),
            true,
            'calibration',
          ),
          it(
            bi('Descolagem do ponto marcado como base', 'Take-off from the point marked as base'),
            bi(
              'As alturas do ficheiro e a deslocação à volta das zonas contam daí',
              'The heights in the file and the transit around the zones are measured from there',
            ),
            true,
          ),
        ],
      },
    ],
  },
  {
    id: 'pos',
    titulo: bi('Pós-campo', 'Post-field'),
    grupos: [
      {
        titulo: bi('Backup imediato', 'Immediate backup'),
        itens: [
          it(
            copiados(ctx.sensorType),
            bi(
              '3-2-1: 3 cópias, 2 suportes, 1 fora do local',
              '3-2-1: 3 copies, 2 media types, 1 offsite',
            ),
            true,
          ),
          it(
            bi('N.º de imagens verificado vs. plano', 'Image count checked against the plan'),
            null,
            true,
            'photoCount',
          ),
          it(bi('Logs de voo exportados', 'Flight logs exported')),
          it(
            bi(
              'Coordenadas GNSS/RTK dos GCPs exportadas',
              'GNSS/RTK coordinates of the GCPs exported',
            ),
            null,
            false,
            'gcps',
          ),
          it(
            bi(
              'Cartões SD sem formatar até backup confirmado',
              'SD cards left unformatted until backup is confirmed',
            ),
            null,
            false,
            'photos',
          ),
        ],
      },
      {
        titulo: bi('Controlo de qualidade', 'Quality control'),
        itens: [
          it(
            bi('Amostra de imagens inspeccionada', 'Sample of images inspected'),
            bi('blur, exposição', 'blur, exposure'),
            false,
            'photos',
          ),
          it(
            bi('Metadados EXIF verificados', 'EXIF metadata checked'),
            bi('GPS, timestamp', 'GPS, timestamp'),
            false,
            'photos',
          ),
          it(
            bi(
              'Painel radiométrico pós-voo fotografado',
              'Post-flight radiometric panel photographed',
            ),
            null,
            false,
            'multispectral',
          ),
          it(bi('Cobertura confirmada, sem falhas', 'Coverage confirmed with no gaps')),
        ],
      },
      {
        titulo: bi('Plataforma e energia', 'Platform and power'),
        itens: [
          it(
            bi('Inspecção pós-voo', 'Post-flight inspection'),
            bi('hélices, motores, estrutura', 'propellers, motors, airframe'),
          ),
          it(bi('Lente e sensor limpos', 'Lens and sensor cleaned'), null, false, 'optics'),
          it(
            bi('Baterias a 40–60% para armazenamento', 'Batteries at 40–60% for storage'),
            bi(
              'LiPo degradam a 100% ou 0% prolongados',
              'LiPo cells degrade if left at 100% or 0% for long periods',
            ),
            true,
          ),
          it(bi('Baterias em local fresco e seco', 'Batteries stored in a cool, dry place')),
          it(
            bi('Inchamento/aquecimento anormal reportado', 'Swelling or abnormal heating reported'),
            null,
            true,
          ),
          it(
            bi(
              'Ciclos por bateria actualizados no registo',
              'Cycle count per battery updated in the log',
            ),
          ),
        ],
      },
      {
        titulo: bi('Documentação', 'Documentation'),
        itens: [
          it(bi('Diário de voo preenchido', 'Flight logbook completed')),
          it(bi('Condições meteo registadas', 'Weather conditions recorded')),
          it(bi('Incidentes documentados', 'Incidents documented')),
          it(
            bi('Estrutura de pastas criada', 'Folder structure created'),
            bi('YYYYMMDD_LOCAL_SENSOR_RAW / PROCESSED', 'YYYYMMDD_SITE_SENSOR_RAW / PROCESSED'),
          ),
          it(bi('Dados sincronizados para servidor', 'Data synchronised to the server')),
          it(bi('Inventário conferido', 'Inventory checked'), bi('saída = chegada', 'out = back')),
        ],
      },
      // Grupo condicional: só aparece com uma missão de corredor activa
      // (appliesTo 'corridor'). Acrescentado no FIM dos grupos da fase, como
      // o de fachada, para não deslocar índices já publicados — o estado
      // gravado é indexado por fase/grupo/item.
      {
        titulo: bi('Corredor', 'Corridor'),
        appliesTo: 'corridor',
        itens: [
          it(
            bi(
              'Cobertura contínua verificada nas curvas',
              'Continuous coverage verified on the bends',
            ),
            bi(
              'O corredor desenhado mostra a largura pedida, não a coberta',
              'The drawn band shows the requested width, not the covered one',
            ),
            true,
          ),
          it(
            bi(
              'Troços voados em sessões separadas conferidos ponta a ponta',
              'Runs flown in separate sorties checked end to end',
            ),
            bi(
              'Dividido por bateria, os voos seguidos sobrepõem-se uma pegada no corte: conferir a junção',
              'Split by battery, consecutive flights overlap by one footprint at the cut: check the join',
            ),
          ),
        ],
      },
      // Grupo condicional: só aparece com um magnetómetro activo (appliesTo
      // 'magnetometer'). No FIM dos grupos da fase, para não deslocar os
      // índices já gravados. Textos a validar em campo.
      {
        titulo: bi('Magnetómetro', 'Magnetometer'),
        appliesTo: 'magnetometer',
        itens: [
          it(
            bi(
              'Dados do sensor e da estação base descarregados',
              'Sensor and base station data downloaded',
            ),
            bi(
              'Um ficheiro por voo; conferir com o registo de voos',
              'One file per flight; check against the flight log',
            ),
            true,
          ),
          it(
            bi(
              'Estação base a gravar até depois da última aterragem',
              'Base station recording until after the last landing',
            ),
            bi('Anotar a hora a que parou', 'Note the time it stopped'),
            true,
          ),
          it(
            bi(
              'Tabela das linhas (CSV) guardada com os dados',
              'Line table (CSV) stored with the data',
            ),
            bi(
              'Linhas, linhas de controlo e repetições, por voo',
              'Lines, control lines and repeats, per flight',
            ),
          ),
        ],
      },
    ],
  },
]
