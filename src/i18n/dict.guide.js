/**
 * Os «Primeiros passos» (src/components/FirstSteps.jsx): o texto de cada
 * passo é `guide.<passo>.<nota>`, com a nota que src/mission/guide.js dá.
 */
export default {
  'guide.title': { pt: 'Primeiros passos', en: 'First steps' },
  'guide.count': { pt: '{n} de {total}', en: '{n} of {total}' },
  'guide.hide': { pt: 'Esconder os primeiros passos', en: 'Hide the first steps' },
  'guide.expand': { pt: 'Ver todos os passos', en: 'Show all the steps' },
  'guide.collapse': { pt: 'Ver só o passo actual', en: 'Show only the current step' },
  'guide.now': { pt: 'Passo {n} · agora', en: 'Step {n} · now' },
  'guide.nowOptional': { pt: 'Passo {n} · agora · opcional', en: 'Step {n} · now · optional' },
  'guide.step': { pt: 'Passo {n}', en: 'Step {n}' },
  'guide.stepOptional': { pt: 'Passo {n} · opcional', en: 'Step {n} · optional' },
  'guide.stepDone': { pt: 'Passo {n} · feito', en: 'Step {n} · done' },
  'guide.optional': { pt: 'opcional', en: 'optional' },
  'guide.finished': { pt: 'Missão exportada', en: 'Mission exported' },
  'guide.mark': { pt: 'Marcar', en: 'Mark' },

  /* ---- Área ---- */
  'guide.area': { pt: 'Área', en: 'Area' },
  'guide.area.first': { pt: 'Desenhe ou importe a área', en: 'Draw or import the area' },
  'guide.s1Polygon': {
    pt: 'clique em cada vértice e feche no primeiro, ou com duplo clique. Esc cancela.',
    en: 'click each vertex and close on the first one, or with a double-click. Esc cancels.',
  },
  'guide.s1ShapesLead': { pt: 'Rectângulo e Quadrado:', en: 'Rectangle and Square:' },
  'guide.s1Shapes': {
    pt: 'clique no centro e acerte as medidas no painel.',
    en: 'click the centre and set the size in the panel.',
  },
  'guide.s1Import': {
    pt: 'Ou importe um ficheiro no cartão 2: KML, GeoJSON, SHP (.zip) ou KMZ WPML.',
    en: 'Or import a file in card 2: KML, GeoJSON, SHP (.zip) or WPML KMZ.',
  },
  'guide.area.invalid': {
    pt: 'O contorno cruza-se a si próprio: arraste os vértices até deixar de se cruzar.',
    en: 'The outline crosses itself: drag the vertices until it no longer does.',
  },
  'guide.area.done': {
    pt: 'Arraste os vértices para a corrigir.',
    en: 'Drag the vertices to adjust it.',
  },

  /* ---- Relevo ---- */
  'guide.terrain': { pt: 'Relevo', en: 'Terrain' },
  'guide.terrain.todo': {
    pt: 'O global (~30 m) descarrega sozinho com a área. Para voar baixo, importe um local (GeoTIFF LiDAR da DGT) no cartão 2.',
    en: 'The global one (~30 m) downloads by itself with the area. To fly low, import a local one (DGT LiDAR GeoTIFF) in card 2.',
  },
  'guide.terrain.loading': { pt: 'A carregar o relevo…', en: 'Loading the terrain…' },
  'guide.terrain.failed': {
    pt: 'O relevo não carregou: tente de novo, ou importe um GeoTIFF, no cartão 2.',
    en: 'The terrain did not load: try again, or import a GeoTIFF, in card 2.',
  },
  'guide.terrain.outside': {
    pt: 'O relevo carregado não cobre a área toda: importe outro, ou descarregue o global, no cartão 2.',
    en: 'The loaded terrain does not cover the whole area: import another, or download the global one, in card 2.',
  },
  'guide.terrain.follow': {
    pt: 'Está carregado, mas a missão do magnetómetro só se exporta a seguir o terreno: ligue «Seguir terreno» no cartão 3.',
    en: 'It is loaded, but the magnetometer mission is only exported when it follows the terrain: turn on “Follow terrain” in card 3.',
  },
  'guide.terrain.done': { pt: 'Cobre a área.', en: 'It covers the area.' },

  /* ---- Parâmetros de voo (Área) ---- */
  'guide.parameters': { pt: 'Parâmetros de voo', en: 'Flight parameters' },
  'guide.parameters.todo': {
    pt: 'Altura, velocidade e sobreposições, no cartão 3. O plano e as métricas aparecem no mapa.',
    en: 'Height, speed and overlaps, in card 3. The plan and the metrics appear on the map.',
  },
  'guide.parameters.failed': {
    pt: 'Com estes parâmetros não há plano: veja o aviso no painel e corrija-os no cartão 3.',
    en: 'There is no plan with these parameters: see the warning in the panel and correct them in card 3.',
  },
  'guide.parameters.done': {
    pt: 'O plano está calculado. Confira a altura e as sobreposições no cartão 3.',
    en: 'The plan is calculated. Check the height and the overlaps in card 3.',
  },

  /* ---- Objectivo (Geofísica) ---- */
  'guide.objective': { pt: 'Objectivo', en: 'Objective' },
  'guide.objective.todo': {
    pt: 'Escolha o objectivo no cartão 3: a altura e o espaçamento entre linhas dependem dele.',
    en: 'Choose the objective in card 3: the height and the line spacing depend on it.',
  },
  'guide.objective.unfit': {
    pt: 'Com {h} m de altura, linhas a {s} m não servem {objective}: aplique a altura e o espaçamento propostos no cartão 3.',
    en: 'At a height of {h} m, lines {s} m apart do not serve {objective}: apply the proposed height and spacing in card 3.',
  },
  'guide.objective.done': {
    pt: 'Com {h} m de altura, linhas a {s} m servem {objective}. O objectivo muda-se no cartão 3.',
    en: 'At a height of {h} m, lines {s} m apart serve {objective}. The objective is changed in card 3.',
  },
  'guide.obj.map': { pt: 'o mapa', en: 'the map' },
  'guide.obj.derivatives': { pt: 'as derivadas e o tilt', en: 'the derivatives and tilt' },
  'guide.obj.modelling': { pt: 'a modelação', en: 'the modelling' },

  /* ---- Calibração (Geofísica) ---- */
  'guide.calibration': { pt: 'Calibração', en: 'Calibration' },
  'guide.calibration.todo': {
    pt: 'Marque o centro do voo de calibração, num ponto onde o campo magnético varie pouco.',
    en: 'Mark the centre of the calibration flight, at a point where the magnetic field varies little.',
  },
  'guide.calibration.off': {
    pt: 'Desligada: a missão sai sem o voo de calibração. Liga-se no cartão 3.',
    en: 'Off: the mission is exported without the calibration flight. It is turned on in card 3.',
  },
  'guide.calibration.done': {
    pt: 'O ponto está marcado. Muda-se no cartão 3.',
    en: 'The point is placed. It is moved in card 3.',
  },
  'guide.calibration.pick': {
    pt: 'Marcar o ponto no mapa',
    en: 'Mark the point on the map',
  },
  'guide.calibration.picking': {
    pt: 'Clique no centro do voo de calibração. Esc cancela.',
    en: 'Click the centre of the calibration flight. Esc cancels.',
  },
  'guide.calibration.skip': { pt: 'Voar sem calibração', en: 'Fly without calibration' },

  /* ---- Base ---- */
  'guide.base': { pt: 'Base', en: 'Base' },
  'guide.base.todo': {
    pt: 'Marque de onde vai descolar. Com a base, o tempo de cada voo conta a deslocação e o preflight verifica o regresso.',
    en: 'Mark where you will take off. With the base, the time of each flight includes the transit and the preflight checks the return.',
  },
  'guide.base.done': {
    pt: 'Marcada: descole desse ponto. As outras bases e a proposta estão no cartão 5.',
    en: 'Marked: take off from that point. Other bases and the proposal are in card 5.',
  },
  'guide.base.pick': { pt: 'Marcar a descolagem no mapa', en: 'Mark the take-off on the map' },
  'guide.base.picking': {
    pt: 'Clique no ponto de descolagem.',
    en: 'Click the take-off point.',
  },
  'guide.base.skip': { pt: 'Seguir sem base', en: 'Continue without a base' },

  /* ---- Exportar ---- */
  'guide.export': { pt: 'Exportar', en: 'Export' },
  'guide.export.todo': {
    pt: 'Leia o preflight e carregue em «Exportar para o Pilot 2», no cabeçalho.',
    en: 'Read the preflight and click “Export to Pilot 2”, in the header.',
  },
  'guide.export.ready': {
    pt: 'O preflight não tem bloqueios. Leia os avisos e carregue em «Exportar para o Pilot 2», no cabeçalho.',
    en: 'The preflight has no blockers. Read the warnings and click “Export to Pilot 2”, in the header.',
  },
  'guide.export.blocked': {
    pt: 'O preflight tem {n} bloqueios: resolva-os para poder exportar.',
    en: 'The preflight has {n} blockers: solve them to be able to export.',
  },
  'guide.export.blockedOne': {
    pt: 'O preflight tem 1 bloqueio: resolva-o para poder exportar.',
    en: 'The preflight has 1 blocker: solve it to be able to export.',
  },
  'guide.export.done': {
    pt: 'Exportada tal como está agora. Se a mudar, exporte de novo.',
    en: 'Exported as it is now. If you change it, export again.',
  },
  'guide.export.blockers': { pt: '{n} bloqueios', en: '{n} blockers' },
  'guide.export.blockersOne': { pt: '1 bloqueio', en: '1 blocker' },
  'guide.export.openPreflight': { pt: 'Abrir o preflight', en: 'Open the preflight' },

  'guide.project': {
    pt: 'Já tem um plano gravado? Abra o projecto (.json) com',
    en: 'Already have a saved plan? Open the project (.json) with',
  },
}
