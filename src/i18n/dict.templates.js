/** Modelos de missão (src/components/MissionTemplates.jsx, #163, #168). */
export default {
  'tpl.title': { pt: 'Modelos de missão', en: 'Mission templates' },
  'tpl.menu': { pt: 'Aplicar modelo', en: 'Apply template' },
  'tpl.menuTitle': {
    pt: 'Aplica a esta missão a configuração de um modelo. A área, as bases e o ângulo das linhas ficam como estão.',
    en: 'Applies a template’s configuration to this mission. The area, the bases and the line angle stay as they are.',
  },
  'tpl.none': { pt: 'Ainda não há modelos neste modo', en: 'No templates in this mode yet' },
  'tpl.noneHint': {
    pt: 'Grave a configuração corrente ou importe um ficheiro.',
    en: 'Save the current configuration or import a file.',
  },
  'tpl.manage': { pt: 'Gerir modelos', en: 'Manage templates' },
  'tpl.manageHint': { pt: 'Exportar, importar e apagar', en: 'Export, import and delete' },
  'tpl.save': { pt: 'Gravar como modelo', en: 'Save as template' },
  'tpl.saveTitle': {
    pt: 'Guarda neste browser a aeronave, o sensor, a bateria, os parâmetros de voo, a divisão, o seguimento de terreno e as acções de segurança (sem as alturas de regresso e de descolagem). Não guarda nada do local.',
    en: 'Keeps in this browser the aircraft, sensor, battery, flight parameters, split, terrain following and safety actions (without the return and take-off heights). Nothing about the site is kept.',
  },
  'tpl.name': { pt: 'Nome do modelo', en: 'Template name' },
  'tpl.nameHint': {
    pt: 'Não leva a área, as bases, as zonas nem as direcções (ângulo das linhas, estruturas, rumo fixo).',
    en: 'It leaves out the area, bases, zones and directions (line angle, structures, fixed heading).',
  },
  // Face, Órbita, Corredor e Circular (#168)
  'tpl.saveTitle.mode': {
    pt: 'Guarda neste browser a aeronave, o sensor, a bateria, as acções de segurança (sem as alturas de regresso e de descolagem) e os parâmetros deste modo. Não guarda nada do local.',
    en: 'Keeps in this browser the aircraft, sensor, battery, safety actions (without the return and take-off heights) and the parameters of this mode. Nothing about the site is kept.',
  },
  'tpl.menuTitle.face': {
    pt: 'Aplica a esta missão a configuração de um modelo. O pé da face, o lado do voo e a base de descolagem ficam como estão.',
    en: 'Applies a template’s configuration to this mission. The face foot, the flight side and the take-off base stay as they are.',
  },
  'tpl.menuTitle.orbit': {
    pt: 'Aplica a esta missão a configuração de um modelo. O ponto de interesse, a altura do centro do alvo e a base de descolagem ficam como estão.',
    en: 'Applies a template’s configuration to this mission. The point of interest, the height of the target’s centre and the take-off base stay as they are.',
  },
  'tpl.menuTitle.corridor': {
    pt: 'Aplica a esta missão a configuração de um modelo. O eixo, as bases, o relevo e o seguimento de terreno ficam como estão.',
    en: 'Applies a template’s configuration to this mission. The axis, the bases, the terrain and terrain following stay as they are.',
  },
  'tpl.menuTitle.circular': {
    pt: 'Aplica a esta missão a configuração de um modelo. A área, o azimute das filas, as bases, o relevo e o seguimento de terreno ficam como estão.',
    en: 'Applies a template’s configuration to this mission. The area, the row azimuth, the bases, the terrain and terrain following stay as they are.',
  },
  'tpl.nameHint.face': {
    pt: 'Não leva o pé da face, o lado do voo nem a base de descolagem.',
    en: 'It leaves out the face foot, the flight side and the take-off base.',
  },
  'tpl.nameHint.orbit': {
    pt: 'Não leva o ponto de interesse, a altura do centro do alvo nem a base de descolagem.',
    en: 'It leaves out the point of interest, the height of the target’s centre and the take-off base.',
  },
  'tpl.nameHint.corridor': {
    pt: 'Não leva o eixo, as bases nem o seguimento de terreno. A altura e as sobreposições vão como próprias do Corredor.',
    en: 'It leaves out the axis, the bases and terrain following. Height and overlaps are kept as the Corridor’s own.',
  },
  'tpl.nameHint.circular': {
    pt: 'Não leva a área, o azimute das filas, as bases nem o seguimento de terreno. A altura e a sobreposição frontal vão como próprias do Circular.',
    en: 'It leaves out the area, the row azimuth, the bases and terrain following. Height and forward overlap are kept as Circular’s own.',
  },
  'tpl.figures.face': {
    pt: 'face de {heightM} m a {standoffM} m',
    en: '{heightM} m face at {standoffM} m',
  },
  'tpl.figures.orbit': {
    pt: 'raio {radiusM} m, níveis: {levelCount}',
    en: 'radius {radiusM} m, levels: {levelCount}',
  },
  'tpl.figures.corridor': {
    pt: '{altitude} m, meia-largura {bufferM} m',
    en: '{altitude} m, half-width {bufferM} m',
  },
  'tpl.figures.circular': {
    pt: '{altitude} m, círculos de {radiusM} m',
    en: '{altitude} m, {radiusM} m circles',
  },
  'tpl.check.face': {
    pt: 'Confirme a altura da face e o afastamento para este local.',
    en: 'Check the face height and the standoff for this site.',
  },
  'tpl.check.orbit': {
    pt: 'Confirme o raio e a altura dos níveis para este alvo.',
    en: 'Check the radius and the level heights for this target.',
  },
  'tpl.check.corridor': {
    pt: 'O seguimento de terreno ficou como estava: confirme-o.',
    en: 'Terrain following was left as it was: check it.',
  },
  'tpl.check.circular': {
    pt: 'O seguimento de terreno ficou como estava: confirme-o.',
    en: 'Terrain following was left as it was: check it.',
  },
  'tpl.batteryMissing.mode': {
    pt: 'A bateria do modelo, «{battery}», não está na Configuração deste browser. Ficou a de omissão da aeronave: confirme a bateria e o tempo útil no cartão 4 da Área.',
    en: 'The template’s battery, “{battery}”, is not in this browser’s Settings. The aircraft’s default battery is now used: check the battery and usable time in card 4 of Area.',
  },
  'tpl.saveNow': { pt: 'Gravar', en: 'Save' },
  'tpl.cancel': { pt: 'Cancelar', en: 'Cancel' },
  'tpl.exists': {
    pt: 'Já existe um modelo «{name}» com outra configuração. Substituir?',
    en: 'A template “{name}” with a different configuration already exists. Replace it?',
  },
  'tpl.replace': { pt: 'Substituir', en: 'Replace' },
  'tpl.saved': { pt: 'Modelo «{name}» gravado.', en: 'Template “{name}” saved.' },
  'tpl.applied': { pt: 'Modelo «{name}» aplicado.', en: 'Template “{name}” applied.' },
  'tpl.batteryMissing': {
    pt: 'A bateria do modelo, «{battery}», não está na Configuração deste browser. Ficou a de omissão da aeronave: confirme a bateria e o tempo útil no cartão 4.',
    en: 'The template’s battery, “{battery}”, is not in this browser’s Settings. The aircraft’s default battery is now used: check the battery and usable time in card 4.',
  },
  'tpl.undo': { pt: 'Desfazer', en: 'Undo' },
  'tpl.redo': { pt: 'Refazer', en: 'Redo' },
  'tpl.undone': {
    pt: 'Modelo «{name}» desfeito: a missão voltou ao que estava.',
    en: 'Template “{name}” undone: the mission is back to what it was.',
  },
  'tpl.close': { pt: 'Fechar', en: 'Close' },
  'tpl.export': { pt: 'Exportar', en: 'Export' },
  'tpl.exportName': { pt: 'Exportar o modelo {name}', en: 'Export template {name}' },
  'tpl.exportAll': { pt: 'Exportar todos ({n})', en: 'Export all ({n})' },
  'tpl.exportAllTitle': {
    pt: 'Um ficheiro JSON com os modelos de todos os modos, para importar noutro computador',
    en: 'One JSON file with the templates of every mode, to import on another computer',
  },
  'tpl.import': { pt: 'Importar ficheiro', en: 'Import file' },
  'tpl.delete': { pt: 'Apagar', en: 'Delete' },
  'tpl.deleteName': { pt: 'Apagar o modelo {name}', en: 'Delete template {name}' },
  'tpl.deleteAsk': {
    pt: 'Apagar «{name}» deste browser?',
    en: 'Delete “{name}” from this browser?',
  },
  'tpl.imported': { pt: 'Modelos importados: {n}.', en: 'Templates imported: {n}.' },
  'tpl.importedSame': {
    pt: 'Já existiam, iguais: {n}.',
    en: 'Already here, unchanged: {n}.',
  },
  'tpl.otherModes': {
    pt: 'De outros modos: {list}. Cada modo mostra só os seus.',
    en: 'For other modes: {list}. Each mode lists only its own.',
  },
  'tpl.rejected': { pt: 'Não importados:', en: 'Not imported:' },
  'tpl.conflict': {
    pt: 'Já existem com outra configuração: {names}.',
    en: 'Already exist with a different configuration: {names}.',
  },
  'tpl.keepBoth': { pt: 'Ficar com os dois', en: 'Keep both' },
  'tpl.unread': {
    pt: 'Gravados que esta versão não lê (ficam guardados):',
    en: 'Saved but not readable by this version (they are kept):',
  },
  'tpl.corrupt': {
    pt: 'Os modelos gravados neste browser não se conseguem ler. Ao gravar outro, os antigos ficam numa cópia.',
    en: 'The templates saved in this browser cannot be read. When you save another, the old ones are kept in a copy.',
  },
}
