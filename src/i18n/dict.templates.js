/** Modelos de missão (src/components/MissionTemplates.jsx, #163). */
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
    pt: 'Guarda neste browser a aeronave, o sensor, a bateria, os parâmetros de voo, a divisão, o seguimento de terreno e as acções de segurança. Não guarda nada do local.',
    en: 'Keeps in this browser the aircraft, sensor, battery, flight parameters, split, terrain following and safety actions. Nothing about the site is kept.',
  },
  'tpl.name': { pt: 'Nome do modelo', en: 'Template name' },
  'tpl.nameHint': {
    pt: 'Não leva a área, as bases, as zonas nem as direcções (ângulo das linhas, estruturas, rumo fixo).',
    en: 'It leaves out the area, bases, zones and directions (line angle, structures, fixed heading).',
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
    en: 'The template’s battery, “{battery}”, is not in this browser’s Settings. The aircraft’s default battery is now used: check the battery and useful time in card 4.',
  },
  'tpl.undo': { pt: 'Desfazer', en: 'Undo' },
  'tpl.close': { pt: 'Fechar', en: 'Close' },
  'tpl.export': { pt: 'Exportar', en: 'Export' },
  'tpl.exportName': { pt: 'Exportar o modelo {name}', en: 'Export template {name}' },
  'tpl.exportAll': { pt: 'Exportar todos ({n})', en: 'Export all ({n})' },
  'tpl.exportAllTitle': {
    pt: 'Um ficheiro JSON com os modelos da Área e da Geofísica, para importar noutro computador',
    en: 'One JSON file with the Area and Geophysics templates, to import on another computer',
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
  'tpl.inGeo': {
    pt: 'Da Geofísica: {n}. Aparecem só nesse modo.',
    en: 'For Geophysics: {n}. They are listed only in that mode.',
  },
  'tpl.inArea': {
    pt: 'Da Área: {n}. Aparecem só nesse modo.',
    en: 'For Area: {n}. They are listed only in that mode.',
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
