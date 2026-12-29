/**
 * Os «Primeiros passos» (src/components/FirstSteps.jsx): o texto de cada
 * passo é `guide.<passo>.<nota>`, com a nota que src/mission/guide.js dá, ou
 * o do modo (`guide.takeoffFace.<nota>`) quando ele o diz de outra maneira; o
 * título é `guide.<passo>`, e `.first` no primeiro passo por fazer.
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
  'guide.read': { pt: 'Ver', en: 'View' },

  /* ---- Área ---- */
  'guide.area': { pt: 'Área', en: 'Area' },
  'guide.area.first': { pt: 'Desenhe ou importe a área', en: 'Draw or import the area' },
  'guide.s1Polygon': {
    pt: 'clique em cada vértice e feche no primeiro, ou com duplo clique. As medidas também se escrevem. Esc cancela.',
    en: 'click each vertex and close on the first one, or with a double-click. The sizes can also be typed. Esc cancels.',
  },
  'guide.s1Rect': {
    pt: 'clique em dois pontos para um lado, puxe para o lado que quer e clique. As medidas também se escrevem.',
    en: 'click two points for one side, pull it to the side you want and click. The sizes can also be typed.',
  },
  'guide.s1Square': {
    pt: 'clique no centro e acerte as medidas no painel.',
    en: 'click the centre and set the size in the panel.',
  },
  'guide.s1Import': {
    pt: 'Ou importe um ficheiro no cartão 2: KML, KMZ, GeoJSON, SHP (.zip) ou missão WPML (.kmz).',
    en: 'Or import a file in card 2: KML, KMZ, GeoJSON, SHP (.zip) or a WPML mission (.kmz).',
  },
  'guide.area.invalid': {
    pt: 'O contorno cruza-se a si próprio: arraste os vértices até deixar de se cruzar.',
    en: 'The outline crosses itself: drag the vertices until it no longer does.',
  },
  'guide.area.done': {
    pt: 'Arraste os vértices para a corrigir. Há sítios a evitar? Desenhe-os com «Zona», na barra sobre o mapa.',
    en: 'Drag the vertices to adjust it. Places to avoid? Draw them with “Zone”, in the bar over the map.',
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
    pt: 'Está carregado, mas a missão do magnetómetro só se exporta a seguir o terreno: ligue «Seguir o terreno» no cartão 3.',
    en: 'It is loaded, but the magnetometer mission is only exported when it follows the terrain: turn on “Follow the terrain” in card 3.',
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
    pt: 'Com {h} m de altura, linhas a {s} m não servem {objective}: aplique os valores propostos em «Calcular altura e espaçamento», no cartão 3.',
    en: 'At a height of {h} m, lines {s} m apart do not serve {objective}: apply the values proposed in “Calculate height and spacing”, in card 3.',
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
    pt: 'Clique no ponto de descolagem. Esc cancela.',
    en: 'Click the take-off point. Esc cancels.',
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

  /* ---- Face ---- */
  'guide.foot': { pt: 'Pé da face', en: 'Foot of the face' },
  'guide.foot.first': {
    pt: 'Desenhe ou importe o pé da face',
    en: 'Draw or import the foot of the face',
  },
  'guide.foot.todo': {
    pt: 'Clique ao longo do pé da face e acabe com duplo clique. O sentido em que desenha define a esquerda e a direita do voo. Esc cancela.',
    en: 'Click along the foot of the face and end with a double-click. The direction you draw in defines the left and right of the flight. Esc cancels.',
  },
  'guide.foot.done': {
    pt: 'Para o corrigir, desenhe-o de novo na secção 2.',
    en: 'To correct it, draw it again in section 2.',
  },
  'guide.foot.pick': { pt: 'Desenhar no mapa', en: 'Draw on the map' },
  'guide.faceParams': { pt: 'Lado e parâmetros', en: 'Side and parameters' },
  'guide.faceParams.todo': {
    pt: 'O lado do voo, na secção 2; a altura da face, o afastamento e as sobreposições, na secção 3.',
    en: 'The flight side, in section 2; the face height, the standoff and the overlaps, in section 3.',
  },
  'guide.faceParams.camera': {
    pt: 'A face precisa de uma câmara: escolha outro sensor na secção 1.',
    en: 'The face needs a camera: choose another sensor in section 1.',
  },
  'guide.faceParams.failed': {
    pt: 'Com estes parâmetros não há plano: veja o aviso e corrija-os na secção 3.',
    en: 'There is no plan with these parameters: see the warning and correct them in section 3.',
  },
  'guide.faceParams.confirm': {
    pt: 'O voo está {side} da linha, no sentido dela, e a face do outro lado. Veja no mapa se é o lado livre; troca-se na secção 2. Confira também a altura da face ({h} m) e o afastamento ({s} m), na secção 3.',
    en: 'The flight is {side} of the line, along its direction, and the face on the other side. Check on the map that this is the clear side; it is changed in section 2. Check the face height ({h} m) and the standoff ({s} m) too, in section 3.',
  },
  'guide.faceParams.done': {
    pt: 'Voo {side} da linha, confirmado. Altura da face {h} m, afastamento {s} m.',
    en: 'Flight {side} of the line, confirmed. Face height {h} m, standoff {s} m.',
  },
  'guide.faceParams.pick': { pt: 'Confirmar o lado do voo', en: 'Confirm the flight side' },
  'guide.side.left': { pt: 'à esquerda', en: 'on the left' },
  'guide.side.right': { pt: 'à direita', en: 'on the right' },
  'guide.clearance': { pt: 'Folga', en: 'Clearance' },
  'guide.clearance.todo': {
    pt: 'Importe um relevo local (GeoTIFF) para verificar a distância à face: o global (~30 m) não tem resolução para isso.',
    en: 'Import a local terrain (GeoTIFF) to verify the distance to the face: the global one (~30 m) lacks the resolution for it.',
  },
  'guide.clearance.loading': { pt: 'A carregar o relevo…', en: 'Loading the terrain…' },
  'guide.clearance.failed': {
    pt: 'O relevo não carregou: importe um GeoTIFF que cubra a face.',
    en: 'The terrain did not load: import a GeoTIFF that covers the face.',
  },
  'guide.clearance.outside': {
    pt: 'O relevo importado não cobre a face: a folga continua por verificar. Importe outro.',
    en: 'The imported terrain does not cover the face: the clearance is still unverified. Import another.',
  },
  'guide.clearance.short': {
    pt: 'Há passagens a menos de {min} m do relevo: aumente o afastamento na secção 3.',
    en: 'Some passes are less than {min} m from the terrain: increase the standoff in section 3.',
  },
  'guide.clearance.done': {
    pt: 'Verificada no relevo local: pelo menos {min} m em todas as passagens.',
    en: 'Verified against the local terrain: at least {min} m on every pass.',
  },
  'guide.clearance.pick': { pt: 'Importar um GeoTIFF', en: 'Import a GeoTIFF' },
  'guide.clearance.skip': { pt: 'Seguir sem verificar', en: 'Continue unverified' },

  /* ---- Descolagem (Face e Órbita) ---- */
  'guide.takeoff': { pt: 'Descolagem', en: 'Take-off' },
  'guide.takeoff.loading': { pt: 'A carregar o relevo…', en: 'Loading the terrain…' },
  'guide.takeoff.failed': {
    pt: 'Falta a base escolhida, ou o relevo que converte as alturas para ela: veja a secção 5.',
    en: 'The chosen base is missing, or the terrain that converts the heights to it: see section 5.',
  },
  'guide.takeoff.onBase': {
    pt: 'Na base {b}, com as alturas convertidas para a cota dela. Muda-se na secção 5.',
    en: 'At base {b}, with the heights converted to its elevation. It is changed in section 5.',
  },
  'guide.takeoff.pick': { pt: 'Marcar a base no mapa', en: 'Mark the base on the map' },
  'guide.takeoffFace.todo': {
    pt: 'À cota do pé da face, ou numa base, com as alturas convertidas.',
    en: 'At the elevation of the foot of the face, or at a base, with the heights converted.',
  },
  'guide.takeoffFace.confirm': {
    pt: 'As alturas contam do pé da face: tem de descolar à cota dele. Se descola de outro sítio, marque a base.',
    en: 'The heights are measured from the foot of the face: you must take off at its elevation. If you take off elsewhere, mark the base.',
  },
  'guide.takeoffFace.done': {
    pt: 'À cota do pé da face, confirmado. Muda-se na secção 5.',
    en: 'At the elevation of the foot of the face, confirmed. It is changed in section 5.',
  },
  'guide.takeoffFace.skip': { pt: 'Descolar no pé da face', en: 'Take off at the foot' },
  'guide.takeoffOrbit.todo': {
    pt: 'À cota do chão do POI, ou numa base, com as alturas convertidas.',
    en: 'At the ground elevation of the POI, or at a base, with the heights converted.',
  },
  'guide.takeoffOrbit.confirm': {
    pt: 'As alturas contam do chão do POI: tem de descolar à cota dele. Se descola de outro sítio, marque a base.',
    en: 'The heights are measured from the ground at the POI: you must take off at its elevation. If you take off elsewhere, mark the base.',
  },
  'guide.takeoffOrbit.done': {
    pt: 'À cota do chão do POI, confirmado. Muda-se na secção 5.',
    en: 'At the ground elevation of the POI, confirmed. It is changed in section 5.',
  },
  'guide.takeoffOrbit.skip': { pt: 'Descolar à cota do POI', en: 'Take off at POI level' },

  /* ---- Órbita ---- */
  'guide.poi': { pt: 'Alvo (POI)', en: 'Target (POI)' },
  'guide.poi.first': { pt: 'Marque o alvo (POI)', en: 'Mark the target (POI)' },
  'guide.poi.todo': {
    pt: 'Clique no mapa sobre o centro do alvo. Esc cancela.',
    en: 'Click on the map over the centre of the target. Esc cancels.',
  },
  'guide.poi.done': {
    pt: 'Arraste o marcador para o corrigir.',
    en: 'Drag the marker to correct it.',
  },
  'guide.poi.pick': { pt: 'Marcar no mapa', en: 'Mark on the map' },
  'guide.orbitParams': { pt: 'Altura e geometria', en: 'Height and geometry' },
  'guide.orbitParams.todo': {
    pt: 'A altura do centro do alvo, na secção 2; o raio e os níveis, na secção 3.',
    en: 'The target centre height, in section 2; the radius and the levels, in section 3.',
  },
  'guide.orbitParams.failed': {
    pt: 'Com estes valores não há plano: veja o aviso na secção 6 e corrija-os na secção 3.',
    en: 'There is no plan with these values: see the warning in section 6 and correct them in section 3.',
  },
  'guide.orbitParams.confirm': {
    pt: 'A câmara aponta para o chão: a altura do centro do alvo está a 0 m. Se o alvo é alto, escreva-a na secção 2. Confira também o raio ({r} m), os níveis ({n}) e a altura do primeiro ({h0} m), na secção 3.',
    en: 'The camera aims at the ground: the target centre height is 0 m. If the target is tall, enter it in section 2. Check the radius ({r} m), the levels ({n}) and the height of the first one ({h0} m) too, in section 3.',
  },
  'guide.orbitParams.done': {
    pt: 'Centro do alvo a {h} m do chão, raio {r} m. Níveis: {n}, o primeiro a {h0} m.',
    en: 'Target centre {h} m above the ground, radius {r} m. Levels: {n}, the first at {h0} m.',
  },
  'guide.orbitParams.pick': { pt: 'Confirmar o alvo a 0 m', en: 'Confirm the target at 0 m' },

  /* ---- Corredor ---- */
  'guide.axis': { pt: 'Eixo e largura', en: 'Centreline and width' },
  'guide.axis.first': { pt: 'Desenhe ou importe o eixo', en: 'Draw or import the centreline' },
  'guide.axis.todo': {
    pt: 'Clique ao longo do eixo e acabe com duplo clique. A meia-largura a cobrir está na secção 2. Esc cancela.',
    en: 'Click along the centreline and end with a double-click. The half-width to cover is in section 2. Esc cancels.',
  },
  'guide.axis.done': {
    pt: 'Confira a meia-largura na secção 2: é o que se cobre para cada lado do eixo.',
    en: 'Check the half-width in section 2: it is what is covered on each side of the centreline.',
  },
  'guide.axis.pick': { pt: 'Desenhar no mapa', en: 'Draw on the map' },
  'guide.terrainCorridor.todo': {
    pt: 'O global (~30 m) descarrega sozinho com o eixo. Para voar baixo, importe um local (GeoTIFF) na secção 4.',
    en: 'The global one (~30 m) downloads by itself with the centreline. To fly low, import a local one (GeoTIFF) in section 4.',
  },
  'guide.terrainCorridor.failed': {
    pt: 'O relevo não carregou: tente de novo, ou importe um GeoTIFF, na secção 4.',
    en: 'The terrain did not load: try again, or import a GeoTIFF, in section 4.',
  },
  'guide.terrainCorridor.outside': {
    pt: 'O relevo carregado não cobre o corredor todo: importe outro, ou descarregue o global, na secção 4.',
    en: 'The loaded terrain does not cover the whole corridor: import another, or download the global one, in section 4.',
  },
  'guide.terrainCorridor.done': { pt: 'Cobre o corredor.', en: 'It covers the corridor.' },
  'guide.parametersCorridor.todo': {
    pt: 'Altura, sobreposições e velocidade, na secção 3.',
    en: 'Height, overlaps and speed, in section 3.',
  },
  'guide.parametersCorridor.failed': {
    pt: 'Com estes valores não há plano: veja o aviso na secção 2 e corrija-os nas secções 2 e 3.',
    en: 'There is no plan with these values: see the warning in section 2 and correct them in sections 2 and 3.',
  },
  'guide.parametersCorridor.done': {
    pt: 'O plano está calculado. Confira a altura e as sobreposições na secção 3.',
    en: 'The plan is calculated. Check the height and the overlaps in section 3.',
  },
  'guide.baseCorridor.done': {
    pt: 'Marcada: descole desse ponto. As outras bases estão na secção 5.',
    en: 'Marked: take off from that point. Other bases are in section 5.',
  },

  /* ---- Circular ---- */
  'guide.areaCircular.todo': {
    pt: 'Clique em cada vértice e feche no primeiro, ou com duplo clique. É a mesma área do modo Área. Esc cancela.',
    en: 'Click each vertex and close on the first one, or with a double-click. It is the same area as in the Area mode. Esc cancels.',
  },
  'guide.areaCircular.done': {
    pt: 'Arraste os vértices para a corrigir.',
    en: 'Drag the vertices to adjust it.',
  },
  'guide.areaCircular.pick': { pt: 'Desenhar no mapa', en: 'Draw on the map' },
  'guide.terrainCircular.todo': {
    pt: 'O global (~30 m) descarrega sozinho com a área. Para voar baixo, importe um local (GeoTIFF) na secção 4.',
    en: 'The global one (~30 m) downloads by itself with the area. To fly low, import a local one (GeoTIFF) in section 4.',
  },
  'guide.terrainCircular.failed': {
    pt: 'O relevo não carregou: tente de novo, ou importe um GeoTIFF, na secção 4.',
    en: 'The terrain did not load: try again, or import a GeoTIFF, in section 4.',
  },
  'guide.terrainCircular.outside': {
    pt: 'O relevo carregado não cobre os círculos todos, que saem da área: importe outro, ou descarregue o global, na secção 4.',
    en: 'The loaded terrain does not cover all the circles, which extend beyond the area: import another, or download the global one, in section 4.',
  },
  'guide.circles': { pt: 'Círculos', en: 'Circles' },
  'guide.circles.todo': {
    pt: 'O raio e a sobreposição, na secção 3; a altura e a inclinação da câmara, na secção 4.',
    en: 'The radius and the overlap, in section 3; the height and the camera pitch, in section 4.',
  },
  'guide.circles.tooMany': {
    pt: 'A área pede {n} círculos, e o máximo é {max}: aumente o raio ou baixe a sobreposição, na secção 3.',
    en: 'The area takes {n} circles, and the maximum is {max}: increase the radius or lower the overlap, in section 3.',
  },
  'guide.circles.failed': {
    pt: 'Com estes valores não há plano: veja o aviso na secção 3 e corrija-os nas secções 3 e 4.',
    en: 'There is no plan with these values: see the warning in section 3 and correct them in sections 3 and 4.',
  },
  'guide.circles.done': {
    pt: 'Círculos: {n}. Confira o raio na secção 3, e a altura e a inclinação da câmara na secção 4.',
    en: 'Circles: {n}. Check the radius in section 3, and the height and camera pitch in section 4.',
  },
  'guide.baseCircular.done': {
    pt: 'Marcada: descole desse ponto. As bases gerem-se no cartão 5 do modo Área.',
    en: 'Marked: take off from that point. Bases are managed in card 5 of the Area mode.',
  },

  'guide.project': {
    pt: 'Já tem um plano gravado? Abra o projecto (.json) com',
    en: 'Already have a saved plan? Open the project (.json) with',
  },
}
