/**
 * Mensagens dos erros com código (src/utils/appError.js: chave = err.<code>),
 * das importações, do MDT, do relevo global e do equipamento, e os avisos do
 * seguimento de terreno. Cada uma diz o que se passou e o passo seguinte
 * (M3-C11/M3-U18 da revisão do código).
 */
export default {
  // importação de áreas
  'err.import.kml-invalid': {
    pt: 'KML inválido: o ficheiro não é XML bem formado. Volte a exportá-lo do SIG.',
    en: 'Invalid KML: the file is not well-formed XML. Export it again from the GIS.',
  },
  'err.import.no-polygon': {
    pt: 'Nenhum polígono encontrado no {what}: o ficheiro da área tem de trazer pelo menos um polígono fechado.',
    en: 'No polygon found in the {what}: the area file must contain at least one closed polygon.',
  },
  'err.import.no-polygon-lines': {
    pt: 'O {what} só tem linhas ({n}), e nenhum polígono. Para um eixo (estrada, conduta, linha eléctrica) importe-o no separador Corredor; para uma área, exporte-a do SIG como polígono.',
    en: 'The {what} only has lines ({n}), and no polygon. For an axis (road, pipeline, power line) import it in the Corridor tab; for an area, export it from the GIS as a polygon.',
  },
  'err.import.geojson-invalid': {
    pt: 'GeoJSON inválido: o ficheiro não é JSON. Volte a exportá-lo do SIG.',
    en: 'Invalid GeoJSON: the file is not JSON. Export it again from the GIS.',
  },
  'err.import.unsupported-format': {
    pt: 'Formato não suportado: use .kml, .kmz (Google Earth ou missão WPML), .geojson/.json ou .zip (shapefile).',
    en: 'Unsupported format: use .kml, .kmz (Google Earth or WPML mission), .geojson/.json or .zip (shapefile).',
  },
  'err.import.small-area': {
    pt: 'A área do ficheiro não tem tamanho para se levantar: precisa de pelo menos {minM2} m² e {minWidthM} m de largura.',
    en: 'The area in the file is too small to survey: it needs at least {minM2} m² and a width of {minWidthM} m.',
  },
  'err.import.crs-failed': {
    pt: 'Falha na conversão de coordenadas: confirme o sistema escolhido ou exporte o ficheiro em WGS84.',
    en: 'Coordinate conversion failed: confirm the chosen system or export the file in WGS84.',
  },
  'err.import.crs-unknown-datum': {
    pt: 'O ficheiro está em graus de {crs}, um sistema que a aplicação não sabe converter: usado como WGS84, a área podia cair centenas de metros ao lado. Exporte-o do SIG em WGS84 ou em PT-TM06/ETRS89.',
    en: 'The file is in degrees of {crs}, a system the app cannot convert: read as WGS84, the area could land hundreds of metres away. Export it from the GIS in WGS84 or in PT-TM06/ETRS89.',
  },
  'err.import.zip-unreadable': {
    pt: 'O ZIP não se consegue abrir: está estragado ou não é um ZIP. Volte a exportá-lo do SIG.',
    en: 'The ZIP cannot be opened: it is damaged or is not a ZIP. Export it again from the GIS.',
  },
  'err.import.zip-too-large': {
    pt: 'O arquivo tem mais de {max} MB depois de descompactado, e não se abriu. Se é mesmo a sua área, exporte só essa camada.',
    en: 'The archive is over {max} MB once unpacked, so it was not opened. If it really is your area, export only that layer.',
  },
  'err.import.zip-no-shapefile': {
    pt: 'O ZIP não tem nenhum shapefile, KML ou GeoJSON. Se for um shapefile, junte nele o .shp, o .shx, o .dbf e o .prj.',
    en: 'There is no shapefile, KML or GeoJSON in the ZIP. For a shapefile, put the .shp, .shx, .dbf and .prj in it.',
  },
  'err.import.zip-unread': {
    pt: 'O ZIP só tem ficheiros que a aplicação não lê ({names}). Exporte-os do SIG em KML, GeoJSON ou shapefile.',
    en: 'The ZIP only has files the app does not read ({names}). Export them from the GIS as KML, GeoJSON or shapefile.',
  },
  'err.import.zip-missions': {
    pt: 'O ZIP tem {n} missões de voo (KMZ do DJI) e nenhum contorno. Tire-as do ZIP e importe uma de cada vez, ou abra o ficheiro do projecto.',
    en: 'The ZIP has {n} flight missions (DJI KMZ) and no outline. Take them out of the ZIP and import one at a time, or open the project file.',
  },
  'err.import.zip-other-crs': {
    pt: 'O ZIP tem camadas em sistemas de coordenadas diferentes que a aplicação não conhece ({names}). Ponha cada uma no seu ZIP.',
    en: 'The ZIP has layers in different coordinate systems the app does not know ({names}). Put each one in its own ZIP.',
  },
  'err.import.bad-coordinates': {
    pt: 'O ficheiro tem uma coordenada que não é um número ({c}). Corrija-o no SIG e volte a exportá-lo.',
    en: 'The file has a coordinate that is not a number ({c}). Fix it in the GIS and export it again.',
  },
  'err.import.shapefile-invalid': {
    pt: 'O shapefile {name} não se consegue ler. Volte a exportá-lo do SIG.',
    en: 'The shapefile {name} cannot be read. Export it again from the GIS.',
  },
  'err.import.zip-mixed-crs': {
    pt: 'O ZIP tem camadas com sistema de coordenadas e outras sem ele ({names}). Ponha cada uma no seu ZIP, com o .prj.',
    en: 'The ZIP has layers with a coordinate system and others without one ({names}). Put each one in its own ZIP, with its .prj.',
  },
  'err.import.read-failed': {
    pt: 'Falha ao ler o ficheiro: {d}',
    en: 'Could not read the file: {d}',
  },
  // importação de uma linha: o eixo do corredor, o pé da face (importLine.js)
  'err.import.no-line': {
    pt: 'Nenhuma linha encontrada no {what}: o ficheiro tem de trazer pelo menos uma linha.',
    en: 'No line found in the {what}: the file must contain at least one line.',
  },
  'err.import.no-line-polygons': {
    pt: 'O {what} só tem polígonos ({n}) e aqui importa-se uma linha. Para uma área, importe-o no separador Área; para uma linha, exporte-a do SIG como linha.',
    en: 'The {what} only has polygons ({n}), and a line is needed here. For an area, import it in the Area tab; for a line, export it from the GIS as a line.',
  },
  'err.import.no-line-points': {
    pt: 'O {what} só tem pontos ({n}): una-os numa linha no SIG e volte a exportar.',
    en: 'The {what} only has points ({n}): join them into a line in the GIS and export again.',
  },
  'err.import.line-too-short': {
    pt: 'A linha do ficheiro não tem dois pontos distintos: não define um traçado.',
    en: 'The line in the file does not have two distinct points: it does not define a path.',
  },
  'err.import.line-too-dense': {
    pt: 'A linha tem {n} vértices e, simplificada com um desvio até {m} m, ainda fica com {left} (máximo {max}). Simplifique-a no SIG ou divida-a em troços.',
    en: 'The line has {n} vertices and, simplified with a deviation of up to {m} m, still has {left} (maximum {max}). Simplify it in the GIS or split it into sections.',
  },
  'err.import.line-mission': {
    pt: 'Este KMZ é uma missão WPML, com waypoints e sem linha: uma missão importa-se no separador Área.',
    en: 'This KMZ is a WPML mission, with waypoints and no line: import a mission in the Area tab.',
  },
  'err.import.kmz-no-kml': {
    pt: 'O KMZ não tem nenhum ficheiro KML dentro. Volte a exportá-lo.',
    en: 'There is no KML file inside the KMZ. Export it again.',
  },
  'err.import.line-format': {
    pt: 'Formato não suportado: use .kml, .kmz, .geojson/.json ou .zip (shapefile).',
    en: 'Unsupported format: use .kml, .kmz, .geojson/.json or .zip (shapefile).',
  },
  // importação de zonas para uma área que já existe (useZoneImport.js)
  'err.import.zones-no-polygon': {
    pt: 'O {what} não tem nenhum polígono (linhas: {n}; pontos: {points}). Uma zona importa-se de um polígono; para uma linha eléctrica ou uma estrada, desenhe uma faixa, com a largura que ela pede.',
    en: 'The {what} has no polygon (lines: {n}; points: {points}). A zone is imported from a polygon; for a power line or a road, draw a strip with the width it needs.',
  },
  'err.import.zones-mission': {
    pt: 'Este KMZ é uma missão WPML, com waypoints e sem polígonos: não tem zonas para importar.',
    en: 'This KMZ is a WPML mission, with waypoints and no polygons: it has no zones to import.',
  },
  // camadas de referência (useReferenceLayers.js)
  'err.import.reference-size': {
    pt: 'O ficheiro tem {mb} MB; uma camada de referência vai até {max} MB. Recorte-o no SIG à zona do levantamento.',
    en: 'The file is {mb} MB; a reference layer can be up to {max} MB. Clip it to the survey zone in the GIS.',
  },
  'err.import.reference-vertices': {
    pt: 'O ficheiro tem {n} vértices; uma camada de referência vai até {max}. Recorte-o no SIG à zona do levantamento.',
    en: 'The file has {n} vertices; a reference layer can have up to {max}. Clip it to the survey zone in the GIS.',
  },
  'err.import.reference-vertices-all': {
    pt: 'O ficheiro tem {n} vértices, e as outras camadas de referência já têm {used}; todas juntas vão até {max}. Tire uma, ou recorte o ficheiro no SIG.',
    en: 'The file has {n} vertices, and the other reference layers already have {used}; together they can have up to {max}. Remove one, or clip the file in the GIS.',
  },
  'err.import.reference-empty': {
    pt: 'O ficheiro não tem linhas, contornos nem pontos para mostrar.',
    en: 'The file has no lines, outlines or points to show.',
  },
  'err.import.reference-mission': {
    pt: 'Este KMZ é uma missão WPML. Para ver as linhas de um voo anterior, exporte-as em KML ou GeoJSON.',
    en: 'This KMZ is a WPML mission. To see the lines of an earlier flight, export them as KML or GeoJSON.',
  },
  // missões WPML reimportadas
  'err.wpml.unreadable': {
    pt: 'KMZ ilegível: o ficheiro está corrompido ou não é um .kmz.',
    en: 'Unreadable KMZ: the file is corrupted or is not a .kmz.',
  },
  'err.wpml.not-mission': {
    pt: 'KMZ sem waylines.wpml nem template.kml: não é uma missão WPML.',
    en: 'KMZ without waylines.wpml or template.kml: not a WPML mission.',
  },
  'err.wpml.xml-invalid': {
    pt: 'XML da missão ilegível: o ficheiro WPML está corrompido.',
    en: 'Unreadable mission XML: the WPML file is corrupted.',
  },
  'err.wpml.no-coordinates': {
    pt: 'KMZ sem coordenadas válidas: nenhum waypoint encontrado.',
    en: 'KMZ without valid coordinates: no waypoint found.',
  },
  'err.wpml.too-few-waypoints': {
    pt: 'KMZ sem waypoints suficientes (mínimo 3) para reconstruir a área.',
    en: 'KMZ with too few waypoints (minimum 3) to rebuild the area.',
  },
  'err.wpml.height-mode': {
    pt: 'KMZ com alturas em {mode}: só se importam missões com alturas relativas ao ponto de descolagem (relativeToStartPoint).',
    en: 'KMZ with heights in {mode}: only missions with heights relative to the take-off point (relativeToStartPoint) can be imported.',
  },
  // MDT importado (GeoTIFF)
  'err.dem.no-crs': {
    pt: 'O GeoTIFF não indica o sistema de coordenadas (sem GeoKeys): exporte o MDT em PT-TM06 (EPSG:3763).',
    en: 'The GeoTIFF does not state its coordinate system (no GeoKeys): export the DTM in PT-TM06 (EPSG:3763).',
  },
  'err.dem.crs-unsupported': {
    pt: 'SRC não suportado: EPSG:{code}. Exporte o MDT em PT-TM06 (EPSG:3763).',
    en: 'Unsupported CRS: EPSG:{code}. Export the DTM in PT-TM06 (EPSG:3763).',
  },
  'err.dem.project-failed': {
    pt: 'Não foi possível projectar a área para o sistema de coordenadas do MDT. Reexporte o MDT do SIG (GeoTIFF georreferenciado, PT-TM06) ou use o relevo global (~30 m).',
    en: 'The area could not be projected into the DTM coordinate system. Re-export the DTM from the GIS (georeferenced GeoTIFF, PT-TM06) or use the global terrain (~30 m).',
  },
  'err.dem.file-invalid': {
    pt: 'Ficheiro de MDT inválido. Reexporte o MDT do SIG (GeoTIFF georreferenciado, PT-TM06) ou use o relevo global (~30 m).',
    en: 'Invalid DTM file. Re-export the DTM from the GIS (georeferenced GeoTIFF, PT-TM06) or use the global terrain (~30 m).',
  },
  'err.dem.area-invalid': {
    pt: 'Área de levantamento inválida para recortar o MDT.',
    en: 'Invalid survey area for cropping the DTM.',
  },
  'err.dem.open-failed': {
    pt: 'Não foi possível abrir o GeoTIFF ({d}). Reexporte o MDT do SIG (GeoTIFF georreferenciado, PT-TM06) ou use o relevo global (~30 m).',
    en: 'Could not open the GeoTIFF ({d}). Re-export the DTM from the GIS (georeferenced GeoTIFF, PT-TM06) or use the global terrain (~30 m).',
  },
  'err.dem.unreadable': {
    pt: 'GeoTIFF ilegível ({d}). Reexporte o MDT do SIG (GeoTIFF georreferenciado, PT-TM06) ou use o relevo global (~30 m).',
    en: 'Unreadable GeoTIFF ({d}). Re-export the DTM from the GIS (georeferenced GeoTIFF, PT-TM06) or use the global terrain (~30 m).',
  },
  'err.dem.no-pixels': {
    pt: 'O GeoTIFF não tem píxeis. Reexporte o MDT do SIG (GeoTIFF georreferenciado, PT-TM06) ou use o relevo global (~30 m).',
    en: 'The GeoTIFF has no pixels. Re-export the DTM from the GIS (georeferenced GeoTIFF, PT-TM06) or use the global terrain (~30 m).',
  },
  'err.dem.rotated': {
    pt: 'MDT com rotação não suportado: reexporte o raster sem rotação (orientado a norte).',
    en: 'Rotated DTM not supported: re-export the raster without rotation (north-up).',
  },
  'err.dem.not-georeferenced': {
    pt: 'O GeoTIFF não está georreferenciado (sem origem/escala de píxel). Reexporte o MDT do SIG (GeoTIFF georreferenciado, PT-TM06) ou use o relevo global (~30 m).',
    en: 'The GeoTIFF is not georeferenced (no pixel origin/scale). Re-export the DTM from the GIS (georeferenced GeoTIFF, PT-TM06) or use the global terrain (~30 m).',
  },
  'err.dem.bad-scale': {
    pt: 'O GeoTIFF tem uma escala de píxel inválida. Reexporte o MDT do SIG (GeoTIFF georreferenciado, PT-TM06) ou use o relevo global (~30 m).',
    en: 'The GeoTIFF has an invalid pixel scale. Re-export the DTM from the GIS (georeferenced GeoTIFF, PT-TM06) or use the global terrain (~30 m).',
  },
  'err.dem.bad-values': {
    pt: 'O MDT tem uma escala de cotas que não se consegue ler (escala {scale}, soma {offset}). Reexporte-o do SIG com as cotas em metros.',
    en: 'The DTM has an elevation scale that cannot be read (scale {scale}, offset {offset}). Re-export it from the GIS with elevations in metres.',
  },
  'err.dem.unit-unknown': {
    pt: 'O MDT declara as cotas numa unidade que a aplicação não conhece ({unit}). Reexporte-o do SIG com as cotas em metros.',
    en: 'The DTM declares its elevations in a unit the app does not know ({unit}). Re-export it from the GIS with elevations in metres.',
  },
  'err.dem.unit-conflict': {
    pt: 'O MDT declara duas unidades para as cotas ({a} e {b}). Reexporte-o do SIG com as cotas em metros.',
    en: 'The DTM declares two units for its elevations ({a} and {b}). Re-export it from the GIS with elevations in metres.',
  },
  'err.dem.outside-area': {
    pt: 'O MDT não cobre a área de levantamento: importe um ficheiro que a inclua, ou use o relevo global (~30 m).',
    en: 'The DTM does not cover the survey area: import a file that includes it, or use the global terrain (~30 m).',
  },
  'err.dem.read-failed': {
    pt: 'Falha ao ler os píxeis do MDT ({d}). Reexporte o MDT do SIG (GeoTIFF georreferenciado, PT-TM06) ou use o relevo global (~30 m).',
    en: 'Could not read the DTM pixels ({d}). Re-export the DTM from the GIS (georeferenced GeoTIFF, PT-TM06) or use the global terrain (~30 m).',
  },
  'err.dem.no-data-window': {
    pt: 'O MDT não devolveu dados na janela pedida. Reexporte o MDT do SIG (GeoTIFF georreferenciado, PT-TM06) ou use o relevo global (~30 m).',
    en: 'The DTM returned no data in the requested window. Re-export the DTM from the GIS (georeferenced GeoTIFF, PT-TM06) or use the global terrain (~30 m).',
  },
  'err.dem.incomplete': {
    pt: 'O MDT devolveu uma grelha incompleta. Reexporte o MDT do SIG (GeoTIFF georreferenciado, PT-TM06) ou use o relevo global (~30 m).',
    en: 'The DTM returned an incomplete grid. Re-export the DTM from the GIS (georeferenced GeoTIFF, PT-TM06) or use the global terrain (~30 m).',
  },
  'err.dem.no-valid-values': {
    pt: 'O MDT não tem cotas válidas na área de levantamento. Reexporte o MDT do SIG (GeoTIFF georreferenciado, PT-TM06) ou use o relevo global (~30 m).',
    en: 'The DTM has no valid elevation values in the survey area. Re-export the DTM from the GIS (georeferenced GeoTIFF, PT-TM06) or use the global terrain (~30 m).',
  },
  'err.dem.generic': {
    pt: 'Falha ao ler o MDT. Reexporte o MDT do SIG (GeoTIFF georreferenciado, PT-TM06) ou use o relevo global (~30 m).',
    en: 'Could not read the DTM. Re-export the DTM from the GIS (georeferenced GeoTIFF, PT-TM06) or use the global terrain (~30 m).',
  },
  // relevo global
  'err.terrain.download-failed': {
    pt: 'Falha ao descarregar o relevo global: verifique a ligação e volte a tentar, ou importe um MDT.',
    en: 'Could not download the global terrain: check the connection and retry, or import a DTM.',
  },
  'err.terrain.too-large': {
    pt: 'Área demasiado grande para o relevo global: reduza a área.',
    en: 'Area too large for the global terrain: reduce the area.',
  },
  'err.terrain.bbox-invalid': {
    pt: 'Rectângulo envolvente inválido para o relevo global.',
    en: 'Invalid bounding box for the global terrain.',
  },
  'err.terrain.unsupported': {
    pt: 'Este browser não consegue descodificar o relevo ({d}).',
    en: 'This browser cannot decode the terrain ({d}).',
  },
  'err.terrain.offline': {
    pt: 'Sem ligação à Internet: só as áreas já descarregadas estão na cache.',
    en: 'No Internet connection: only the areas already downloaded are in the cache.',
  },
  'err.terrain.generic': { pt: 'Falha ao obter o relevo.', en: 'Could not load the terrain.' },
  // avisos do seguimento de terreno
  'err.tf.min-relative-flights': {
    pt: 'A rota desce a {min} m em relação ao ponto de descolagem ({flights}); recomendam-se pelo menos {rec} m. Verifique o relevo e os obstáculos.',
    en: 'The route goes down to {min} m relative to the take-off point ({flights}); at least {rec} m is recommended. Check the terrain and obstacles.',
  },
  'err.tf.min-relative': {
    pt: 'A rota desce a {min} m em relação ao ponto de descolagem; recomendam-se pelo menos {rec} m. Verifique o relevo e os obstáculos.',
    en: 'The route goes down to {min} m relative to the take-off point; at least {rec} m is recommended. Check the terrain and obstacles.',
  },
  'err.tf.no-data': {
    pt: 'Sem dados de terreno em {n} de {total} pontos amostrados: nessas zonas foi usada a última cota válida.',
    en: 'No terrain data at {n} of {total} sampled points: the last valid elevation was used there.',
  },
  'err.tf.capped': {
    pt: 'Terreno até {rise} m mais alto dentro de {half} m do eixo da linha: para manter {height} m de folga a rota teria de passar o tecto de {cap} m acima do solo. Ficou limitada ao tecto e a folga desce a {min} m em {n} de {total} pontos: baixe a altura, rode as linhas ou parta a área.',
    en: 'Terrain up to {rise} m higher within {half} m of the line: to keep {height} m of clearance the route would exceed the {cap} m ceiling above ground. It was capped at the ceiling and the clearance drops to {min} m at {n} of {total} points: lower the height, rotate the lines or split the area.',
  },
  // equipamento (Configuração)
  'err.equipment.not-json': {
    pt: 'Ficheiro de equipamento inválido: o conteúdo não é JSON.',
    en: 'Invalid equipment file: the content is not JSON.',
  },
  'err.equipment.wrong-kind': {
    pt: 'Este ficheiro não é uma configuração de equipamento (esperado kind «{kind}»).',
    en: 'This file is not an equipment configuration (expected kind “{kind}”).',
  },
  // modelos de missão (src/mission/missionTemplates.js)
  'err.templates.not-json': {
    pt: 'Ficheiro de modelos inválido: o conteúdo não é JSON. Volte a exportá-lo.',
    en: 'Invalid templates file: the content is not JSON. Export it again.',
  },
  'err.templates.wrong-kind': {
    pt: 'Este ficheiro não é de modelos de missão. Um projecto abre-se com «Abrir projecto».',
    en: 'This is not a mission templates file. To open a project, use “Open project”.',
  },
  'err.templates.newer': {
    pt: 'Estes modelos são de outra versão da aplicação. Actualize-a (recarregue a página) e volte a importar.',
    en: 'These templates come from another version of the app. Update it (reload the page) and import again.',
  },
  'err.templates.empty': {
    pt: 'O ficheiro não tem nenhum modelo.',
    en: 'The file has no templates.',
  },
  'err.templates.too-big': {
    pt: 'O ficheiro passa de {max} MB: não é um ficheiro de modelos.',
    en: 'The file is over {max} MB: it is not a templates file.',
  },
  'err.templates.too-many': {
    pt: 'O limite é de {max} modelos. Apague os que já não usa.',
    en: 'The limit is {max} templates. Delete the ones you no longer use.',
  },
  'err.templates.invalid': {
    pt: '«{name}»: falta o nome, a aeronave ou os parâmetros de voo.',
    en: '“{name}”: the name, the aircraft or the flight parameters are missing.',
  },
  'err.templates.unknown-aircraft': {
    pt: '«{name}»: esta versão da aplicação não tem a aeronave «{id}».',
    en: '“{name}”: this version of the app does not have the aircraft “{id}”.',
  },
  'err.templates.unknown-sensor': {
    pt: '«{name}»: esta versão da aplicação não tem o sensor «{id}» na aeronave {aircraft}.',
    en: '“{name}”: this version of the app does not have the sensor “{id}” on the aircraft {aircraft}.',
  },
  'err.templates.unknown-mode': {
    pt: '«{name}»: esta versão da aplicação não tem modelos do modo «{id}».',
    en: '“{name}”: this version of the app has no templates for the mode “{id}”.',
  },
  'err.templates.wrong-sensor': {
    pt: '«{name}»: o sensor «{id}» só se voa na Geofísica, e o modelo é de outro modo.',
    en: '“{name}”: the sensor “{id}” is only flown in Geophysics, and the template is for another mode.',
  },
  'err.templates.not-saved': {
    pt: 'O browser recusou gravar: o armazenamento está cheio ou bloqueado. Os modelos ficaram como estavam.',
    en: 'The browser refused to save: storage is full or blocked. The templates were left as they were.',
  },
}
