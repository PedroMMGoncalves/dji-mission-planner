// Checklist de campo: os campos da missão e das notas, e as colunas dos registos de voos e de GCPs.
import { bi } from './textos.js'

/**
 * Ordem das colunas do registo de voos no ecrã e na impressão: primeiro o
 * que vem do plano (voo, área, previsto), depois o que se preenche no
 * campo. COLS_VOO fica pela ordem de sempre — é a ordem das chaves de cada
 * linha gravada e exportada no JSON, que não muda.
 */
export const ORDEM_VOO = [
  'n',
  'area',
  'previsto',
  'inicio',
  'fim',
  'duracao',
  'baterias',
  'imagens',
  'sensor',
  'meteo',
  'obs',
]
/** Larguras das colunas no ecrã (as da prancha); a impressão reparte a folha. */
export const LARGURA = {
  voo: {
    n: 'w-[84px]',
    area: 'w-[92px]',
    previsto: 'w-[108px]',
    inicio: 'w-[100px]',
    fim: 'w-[100px]',
    duracao: 'w-[108px]',
    baterias: 'w-[116px]',
    imagens: 'w-[108px]',
    sensor: 'w-[116px]',
    meteo: 'w-[132px]',
    obs: 'min-w-[180px]',
  },
  gcp: {
    n: 'w-[56px]',
    ident: 'w-[120px]',
    lat: 'w-[150px]',
    lon: 'w-[150px]',
    alt: 'w-[120px]',
    crs: 'w-[140px]',
    metodo: 'w-[140px]',
    incerteza: 'w-[130px]',
    obs: 'min-w-[180px]',
  },
}

export const ASSINATURAS = [
  bi('Piloto responsável', 'Pilot in command'),
  bi('Supervisor técnico', 'Technical supervisor'),
  bi('Validação de dados', 'Data validation'),
]

export const CAMPOS_MISSAO = [
  {
    key: 'operador',
    label: bi('Operador / Piloto', 'Operator / Pilot'),
    placeholder: bi('Nome', 'Name'),
  },
  {
    key: 'missao',
    label: bi('Missão / Projecto', 'Mission / Project'),
    placeholder: bi('Designação', 'Designation'),
  },
  {
    key: 'local',
    label: bi('Área / Local', 'Area / Site'),
    placeholder: bi('Local do levantamento', 'Survey site'),
  },
  {
    key: 'plataforma',
    label: bi('Plataforma UAS', 'UAS platform'),
    placeholder: bi('Modelo', 'Model'),
  },
  {
    key: 'data',
    label: bi('Data', 'Date'),
    placeholder: bi('AAAA-MM-DD', 'YYYY-MM-DD'),
    type: 'date',
  },
]

export const COLS_VOO = [
  { key: 'n', label: bi('#', '#'), w: 'w-12' },
  { key: 'inicio', label: bi('Hora início', 'Start time'), w: 'w-24' },
  { key: 'fim', label: bi('Hora fim', 'End time'), w: 'w-24' },
  // o tempo previsto no plano (importado dos blocos) e, ao lado, o voado,
  // que o piloto escreve; uma checklist gravada antes desta coluna abre
  // com ela vazia (linhaVazia preenche as colunas em falta)
  { key: 'previsto', label: bi('Previsto (min)', 'Planned (min)'), w: 'w-24' },
  { key: 'duracao', label: bi('Duração (min)', 'Duration (min)'), w: 'w-24' },
  { key: 'baterias', label: bi('Bateria(s)', 'Battery(ies)'), w: 'w-28' },
  { key: 'area', label: bi('Área (ha)', 'Area (ha)'), w: 'w-24' },
  { key: 'imagens', label: bi('N.º imagens', 'No. of images'), w: 'w-24' },
  { key: 'sensor', label: bi('Sensor', 'Sensor'), w: 'w-32' },
  { key: 'meteo', label: bi('Meteo', 'Weather'), w: 'w-32' },
  { key: 'obs', label: bi('Observações', 'Remarks'), w: 'w-64' },
]

export const COLS_GCP = [
  { key: 'n', label: bi('#', '#'), w: 'w-12' },
  { key: 'ident', label: bi('ID', 'ID'), w: 'w-24' },
  { key: 'lat', label: bi('Latitude', 'Latitude'), w: 'w-32' },
  { key: 'lon', label: bi('Longitude', 'Longitude'), w: 'w-32' },
  { key: 'alt', label: bi('Altitude (m)', 'Altitude (m)'), w: 'w-24' },
  { key: 'crs', label: bi('Datum-SRC', 'Datum-CRS'), w: 'w-32' },
  { key: 'metodo', label: bi('Método', 'Method'), w: 'w-28' },
  { key: 'incerteza', label: bi('Incerteza (m)', 'Uncertainty (m)'), w: 'w-24' },
  { key: 'obs', label: bi('Observações', 'Remarks'), w: 'w-56' },
]

export const CAMPOS_NOTAS = [
  { key: 'anomalias', label: bi('Anomalias e incidentes', 'Anomalies and incidents') },
  { key: 'qualidade', label: bi('Qualidade dos dados', 'Data quality') },
  { key: 'condicoes', label: bi('Condições de campo', 'Field conditions') },
  { key: 'seguimento', label: bi('Acções de seguimento', 'Follow-up actions') },
]
