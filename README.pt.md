# dji-mission-planner

**[English](README.md)** | Português

> Planeador de missões de mapeamento por drone, no browser: áreas de levantamento, grelhas fotogramétricas/LiDAR com seguimento do terreno, fachadas, órbitas e pontos de inspecção, divisão em blocos à medida da bateria e exportação KML e DJI WPML (KMZ) para o DJI Pilot 2.

> [!WARNING]
> **Aviso.** Software fornecido tal como está, sem garantia (GPL-3.0). O piloto remoto é o único responsável pela operação; verifique cada missão no DJI Pilot 2 antes de voar. Alguns modos ainda não foram validados em voo: ver a [matriz de compatibilidade](docs/VALIDACAO.md#5-matriz-de-compatibilidade-a-preencher). A aplicação mostra o aviso completo na primeira abertura.

[![React](https://img.shields.io/badge/React-19-20232a.svg?logo=react&logoColor=61dafb)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-8-646cff.svg?logo=vite&logoColor=ffd62e)](https://vitejs.dev)
[![Leaflet](https://img.shields.io/badge/Leaflet-1.9-199900.svg?logo=leaflet&logoColor=white)](https://leafletjs.com)
[![Turf.js](https://img.shields.io/badge/Turf.js-7-35495d.svg)](https://turfjs.org)
[![three.js](https://img.shields.io/badge/three.js-r186-000000.svg?logo=threedotjs&logoColor=white)](https://threejs.org)
[![Target](https://img.shields.io/badge/Alvo-DJI_Pilot_2-1f6feb.svg)](https://enterprise.dji.com)
[![WPML](https://img.shields.io/badge/Formato-WPML_%2B_KML-1f6feb.svg)](https://developer.dji.com/doc/cloud-api-tutorial/en/api-reference/dji-wpml/overview.html)
[![UI](https://img.shields.io/badge/UI-PT_%7C_EN-informational.svg)](#utilizacao)
[![Data](https://img.shields.io/badge/Elevação-Terrarium_%7C_LiDAR_DGT-8a63d2.svg)](#fontes-de-dados)
[![License: GPL v3](https://img.shields.io/badge/Licença-GPLv3-blue.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/PedroMMGoncalves/dji-mission-planner?logo=github&label=Release)](https://github.com/PedroMMGoncalves/dji-mission-planner/releases)
[![DOI](https://zenodo.org/badge/1332291768.svg)](https://doi.org/10.5281/zenodo.22238440)
[![CI](https://github.com/PedroMMGoncalves/dji-mission-planner/actions/workflows/ci.yml/badge.svg)](https://github.com/PedroMMGoncalves/dji-mission-planner/actions/workflows/ci.yml)
[![deploy](https://github.com/PedroMMGoncalves/dji-mission-planner/actions/workflows/deploy.yml/badge.svg)](https://github.com/PedroMMGoncalves/dji-mission-planner/actions/workflows/deploy.yml)
[![Live](https://img.shields.io/website?url=https%3A%2F%2Fpedrommgoncalves.github.io%2Fdji-mission-planner%2F&label=GitHub%20Pages&logo=github&up_message=online&down_message=offline)](https://pedrommgoncalves.github.io/dji-mission-planner/)
[![Last commit](https://img.shields.io/github/last-commit/PedroMMGoncalves/dji-mission-planner.svg?logo=github)](https://github.com/PedroMMGoncalves/dji-mission-planner/commits/main)

Aplicação de página única, 100% no cliente (sem backend, sem chaves de API), que planeia missões de ponta a ponta: perfis de aeronave+payload, definição da área, grelha de voo côncava-segura, seguimento do terreno a partir de um MDT, divisão em blocos à medida da bateria, modo fachada, órbitas multi-nível, pontos de inspecção, GCPs, relatório imprimível e checklist de campo. As missões exportam como KML da área ou na estrutura oficial DJI WPML (`wpmz/template.kml` + `waylines.wpml`), prontas a importar no **DJI Pilot 2**.

Esta ferramenta é **apenas o motor de planeamento**. A autorização de espaço aéreo, o licenciamento de zonas UAS e a execução do voo acontecem a montante/jusante e NÃO fazem parte da app. Valide sempre a missão importada no DJI Pilot 2 antes de voar.

**App publicada:** <https://pedrommgoncalves.github.io/dji-mission-planner/>

<!-- As capturas são feitas na passagem de QA de cada versão e repostas aqui.
![Vista geral do planeador](docs/img/overview.png "Planeador: área, grelha e painel — captura por acrescentar") -->

## Índice

[Começo rápido](#comeco-rapido) - [Resumo](#resumo) - [Método](#metodo) - [Estado da validação](#estado-da-validacao) - [Requisitos](#requisitos) - [Fontes de dados](#fontes-de-dados) - [Utilização](#utilizacao) - [Exportações](#exportacoes) - [Notas DJI Pilot 2](#notas-dji-pilot-2) - [Desenvolvimento](#desenvolvimento) - [Publicação](#publicacao) - [Limitações e notas](#limitacoes-e-notas) - [Citação](#citacao) - [Licença](#licenca)

---

## Começo rápido

1. **Abra a app** no endereço publicado (ou `npm install && npm run dev` localmente).
2. **Escolha a aeronave e o payload** (M3E, M4T, M300 RTK com P1, YellowScan Mapper+ ou magnetómetro MagDrone R3, Matrice 400 com P1, Zenmuse L3 ou o R3, ou custom) e um **tipo de levantamento** — ou defina altitude/GSD, velocidade e sobreposições à mão.
3. **Escolha o tipo de missão** na barra dos modos, à esquerda do painel: **Área** (grelha nadir/oblíqua), **Corredor** (passagens paralelas a um eixo), **Face** (serpentina vertical sobre uma face), **Órbita** (círculos multi-nível em torno de um alvo) ou **Circular** (grelha de círculos sobrepostos sobre a área, câmara apontada a cada centro — circlegrammetry). Os pontos de inspecção vivem como camada extra do modo Área.
4. **Área**: desenhe um polígono, um rectângulo (por um lado e a profundidade, ou pelo centro) ou um quadrado na barra de desenho sobre o mapa, ou importe KML / GeoJSON / Shapefile zipado / KMZ WPML. A direcção **Óptima** procura a orientação com menos faixas dentro do polígono real.
5. **Divida em voos** quando a área excede uma bateria: faixas por área, linhas inteiras cortadas pelo tempo útil de cada voo, blocos rectangulares dimensionados pela bateria, ao longo das linhas (com o tecto da distância VLOS da aeronave) ou quadrícula manual com células clicáveis.
6. **Terreno**: não há missão sem relevo. O MDT global descarrega logo que a geometria fica fechada (e volta a tentar se falhar); um MDT importado nunca é substituído enquanto tocar na área; sem relevo sobre a rota, a exportação fica bloqueada; active o *terrain follow* para alturas por waypoint, ou importe um GeoTIFF LiDAR da DGT (50 cm / 2 m). Verifique na **vista 3D** e no **perfil de elevação** — a vista 3D também mostra as passagens de fachada, os anéis de órbita e as grelhas circulares.
7. **Exporte**: o KML (o da área, ou um KML por bloco num ZIP com blocos activos) ou a missão WPML (KMZ) — um KMZ por bloco (ZIP) com blocos activos, um KMZ por nível nas órbitas, um por bloco de bateria nas missões circulares. Imprima o **relatório de missão** e leve a **checklist de campo**.

---

## Resumo

- **Modelo aeronave + payload** (`src/data/drones.js`): aeronaves com limites de velocidade, bateria por omissão e enums WPML; payloads com óptica (câmara) ou geometria do feixe (LiDAR), incluindo o YellowScan Mapper+ no M300 (enum PSDK `65535/0`, o que o Pilot 2 escreve); tempo útil de voo por tipo de bateria (já sem a reserva de aterragem) e alcance visual por aeronave na janela **Configuração**, guardados no browser e exportáveis para ficheiro; migração automática de projectos antigos.
- **Grelha de voo côncava-segura** (`src/utils/geo.js` + `src/utils/sweepRoute.js`): decomposição celular boustrophedon (Choset & Pignon, 1998) — em polígonos côncavos escolhe-se a rota com menos ligações fora da área e, entre essas, a mais curta (exacta até 8 regiões); em áreas convexas é a serpentina clássica (garantido por teste). Pesquisa de **direcção óptima** (menos faixas no polígono real), **prolongamento** por faixa (viragens fora da área), **faixa transversal de amarração** para LiDAR e alinhamento global das faixas entre blocos.
- **Honestidade numérica**: GSD oblíquo pelo alcance inclinado ao centro do quadro (a −60° é ~15% pior que o nadir; o espaçamento continua nadir-based por ser conservador); densidade de pontos LiDAR (PRR ÷ velocidade × faixa, com a âncora de 170 pts/m² do Mapper+ verificada, todas as grelhas somadas); cobertura do LiDAR medida sobre o relevo, com bloqueio quando fica chão por varrer; aviso de tecto operacional AGL por payload.
- **Desenho do levantamento magnético** (SENSYS MagDrone R3 no M300 RTK e no Matrice 400; `src/mission/magnetometer.js`), num modo **Geofísica** próprio no menu lateral, que escolhe o sensor e divide o levantamento em blocos: faixas na perpendicular às linhas com os limites sobre linhas de controlo voadas dos dois lados, e cada faixa em voos equilibrados pelo tempo útil da bateria. O sensor não tem óptica, gimbal nem disparo, pelo que o painel pede o espaçamento entre linhas e o tempo que o processamento corta em cada extremo, de onde sai o prolongamento (2 s × velocidade). A altura e o espaçamento são propostos a partir do objectivo do levantamento e da fonte mais pequena que interessa (Reid, 1980), no princípio do cartão 3, e só um botão os aplica. Linhas de controlo perpendiculares às do levantamento a cada N espaçamentos, troços de controlo adicionais, opcionais, para as linhas curtas das áreas que não são rectangulares, sobreposição opcional de linhas entre voos consecutivos, um oito de calibração à cabeça do primeiro voo, margem em metros e zonas de exclusão. Na divisão por linhas, cada voo voa os seus troços de controlo, dimensionados pelos critérios do programa de processamento (pelo menos 100 m úteis e duas linhas cruzadas, cruzamentos a pelo menos 10 m para dentro da parte útil). O seguimento de terreno é obrigatório. O tempo de voo usa um modelo medido num único levantamento (comprimento das linhas à velocidade de cruzeiro, 41 s por mudança de linha, 3,5 min de descolagem e aterragem, trânsito à base e 2 min no chão, que contam para o dia de campo mas não para a bateria); os valores editam-se e são ordem de grandeza até haver mais voos medidos.
- **Zenmuse L3 e Matrice 400**: o L3 é planeado pelas especificações publicadas (FOV de 80°, taxas de impulsos de 100 a 2000 kHz com os retornos e a altura máxima recomendada de cada uma); o Matrice 400 está no catálogo com a P1, o L3 e o R3. A exportação do L3 segue uma rota de área escrita pelo Pilot 2 num M400: gravação da nuvem de pontos no troço útil de cada linha, fotografias RGB a cada 2 s, calibração do IMU no início e no fim de cada voo (contada no tempo de voo), prolongamento de 30 m e as mesmas paragens. Exportam-se todas as taxas, retornos, varrimentos e tamanhos de fotografia, com os valores lidos de rotas do Pilot 2; sem calibração do IMU a rota faz curvas sem paragem e uma só gravação, como no Pilot 2. A linha de optimização de elevação que o Pilot 2 acrescenta não é incluída (ver Limitações).
- **Modo circular, circlegrammetry** (`src/utils/circular.js`): a área coberta por uma grelha de círculos sobrepostos, cada um voado com a câmara inclinada (−45° por omissão) e o rumo ao seu centro, uma foto por ponto. A sobreposição entre círculos dá o passo entre centros `2R(1−p)`; a grelha é centrada na caixa da área, alinhada com a aresta mais longa, e sai da fronteira como no UgCS; as fiadas alternam o sentido de rotação e voam-se em serpentina, cada círculo a entrar pelo ponto virado ao anterior. Seguimento de terreno por ponto, blocos por bateria com círculos inteiros, conselho de sobreposição (a maior que não acrescenta um círculo), o menor raio que cabe quando há círculos a mais e o tempo da grelha da Área lado a lado. Geometria de Bilodeau et al. (2025).
- **Mapeamento de corredor** (`src/utils/corridor.js`): cobre infraestruturas lineares — estradas, condutas, linhas de água, linhas eléctricas — a partir de um eixo desenhado em vez de um polígono. Define-se a meia-largura e o número de passagens sai daí, da altitude e da sobreposição lateral; a contagem cresce uma passagem de cada vez, nunca aos saltos. O desvio paralelo usa **juntas em esquadria**, para um vértice ficar exactamente à distância do desvio dos *dois* segmentos adjacentes (uma normal média encolheria a cobertura para `desvio · cos φ` justamente na curva). Onde a curvatura é mais apertada do que o desvio, a linha desviada dobrar-se-ia sobre si própria e o drone voaria um laço: cada ponto do desvio só é mantido se distar do eixo o próprio desvio, pelo que as dobras desaparecem por construção e a passagem parte-se em troços — o painel diz quantas partiram e porquê. Com relevo carregado, o **seguimento de terreno** põe cada passagem sobre o seu próprio chão (as dobras ficam, acrescentam-se os pontos que o relevo exige, com o corredor de ±30 m da área e sem tecto de altura), e a foto por waypoint é reindexada em vez de recusada; a área e o corredor partilham o mesmo MDT. As posições de fotografia são amostradas **pelo comprimento de arco de cada passagem**, não projectadas do eixo, porque numa curva a passagem interior é mais curta do que a exterior e projectar daria sobreposição a mais no interior e a menos na berma exterior, precisamente onde é necessária.
- **Modo face** (`src/utils/faceMode.js`): serpentina vertical sobre o pé da face desenhado no mapa — passagens a alturas crescentes, rumo perpendicular ao troço local, uma foto por waypoint; o piso de segurança de 5 m limita todo o intervalo de passagens (com afastamentos curtos a imagem é estreita, pelo que o painel indica a faixa no pé da face que fica sem cobertura); verificação de **folga contra um DSM local** (vertical e ao longo do rumo), com aviso claro de "afastamento não verificado" quando só há tiles globais.
- **Órbitas multi-nível** (`src/utils/orbit.js`): círculos empilhados em torno de um POI, pontos por volta a partir da sobreposição, rumo ao alvo, gimbal por nível apontado à cota do centro, exportação em voo curvo contínuo — missão única ou um KMZ por nível. Captura em **fotografia** (anéis, uma foto por waypoint), **vídeo** (espiral contínua que sobe um passo por volta, a gravar do primeiro ao último ponto, com o gimbal a rodar sem degraus) ou **várias inclinações** (paragem em cada ponto e uma foto por inclinação, também na face).
- **Pontos de inspecção** (`src/utils/inspect.js`): waypoints avulsos com etiqueta, rumo/pitch/foto por ponto, ordenação por arrasto ou sugestão vizinho-mais-próximo, exportação própria e tabela no relatório.
- **Dupla grelha 3D com passagem nadir opcional**: crosshatch a −60° e, se activada, uma terceira grelha nadir no fim (o gimbal roda a −90° por acções de waypoint) — o GSD apresentado passa ao nadir, a resolução governante do orto.
- **Blocos**: faixas por área máxima; **por linhas**, a rota cortada no fim de uma linha, com o menor número de voos que cabem no tempo útil, deslocação e relevo incluídos, e as linhas repartidas entre eles (as linhas ficam inteiras e pela ordem do plano); blocos por bateria: rectângulos ao longo das linhas, no menor número de voos de duração semelhante, cada um confirmado com o tempo do seu plano (tempo útil por voo − trânsito de uma base num canto do bloco), ou quadrados iguais quando servem melhor, com os dois lados limitados pela distância VLOS da aeronave definida na Configuração (1000 m no M300 RTK e no Matrice 400, 500 m nas restantes; um valor escrito no painel prevalece); quadrícula de quadrados recortada pela área, com o deslocamento da grelha que deixa menos células e menos tiras, tiras fundidas no vizinho quando o conjunto ainda cabe numa bateria e, por omissão, quadrados paralelos às faixas; nota quando a missão precisa de mais voos do que os conjuntos de baterias da equipa, ou do que cabe num dia com os recarregados, e que voos ficam em cada dia; o mínimo teórico de baterias da área e a comparação das divisões em número de baterias (`src/mission/batteryPlan.js`); quadrícula manual com células clicáveis e Ctrl+Z; grelhas N×M do ponto central.
- **Várias bases de descolagem** (missão de área): bases A, B, C... marcadas e arrastadas no mapa, ou propostas a partir dos blocos dentro do alcance visual da aeronave (com um máximo opcional de voos por base; com relevo, em sítios planos ou altos com o rádio livre para os seus blocos, nunca num baixo); cada base é uma zona de descolagem (100 m por omissão, reduzida junto a uma corta) e o planeamento usa o pior caso — as alturas de cada bloco referem-se à cota mais baixa da zona da sua base, o alcance visual e o trânsito medem-se do pior ponto da zona; blocos na cor da base e numerados base a base (A-1, A-2, B-3); preflight bloco a bloco (alcance visual, bateria com trânsito, zona, base fora do relevo). **Atribuir blocos a esta base**, à mão: carrega-se na linha da base (ou no pino dela) e clica-se no mapa nos blocos a passar para ela, um a um — o rótulo ou a área do bloco; um segundo clique deixa o bloco lá, «Terminar» ou Esc acaba, nada muda sozinho, um bloco fora do alcance visual passa na mesma e o preflight avisa, e o Ctrl+Z desfaz um clique de cada vez; sem base seleccionada, o clique activa ou desactiva a célula. **Exportação**: todos os voos soltos num ZIP (`_voos.zip`), todos os voos com uma pasta por base (`_voos-por-base.zip`: com vários pilotos, cada um leva as pastas das suas bases) ou um só voo, cada KMZ com o nome do voo (`missao_area-tf_A-1.kmz`, também o título da missão no Pilot 2); ficha de campo por base na checklist e no relatório (coordenadas com ligação para os mapas, zona, cota de referência e ganho, voos com o tempo com trânsito e os KMZ, conjuntos de baterias contra os da equipa, alcance visual) — na checklist, uma página A4 por base com um código QR da ligação dos mapas do ponto da base, os críticos da descolagem e o registo do voo para preencher à mão, impressas uma a uma ou todas; KML «Bases e blocos» para o Google Earth ou o telemóvel; na vista 3D cada voo, contorno e área de bloco na cor da base, com o rótulo e a zona de descolagem de cada base, e sem os saltos entre voos.
- **Bacias de visão e ligação rádio** (missão de área com bases e blocos): cada bloco visto à altura dos olhos do melhor ponto da zona de descolagem da sua base (o operador anda até à beira do patamar para ver uma encosta convexa; o painel e a ficha dizem onde: «olhos a 90 m E da base»; com vegetação somada, do ponto da base) numa grelha de 25 m, com curvatura da Terra e refracção, à cota a que o drone lá passa (plano ou a seguir o terreno); camada «Bacias de visão» no mapa (desligada por omissão, lembrada neste aparelho) com o que fica atrás do relevo e, mais claro e tracejado, o que se vê mas entra em 60 % da primeira zona de Fresnel da ligação do comando a 2,4 GHz; por voo no painel das bases e na ficha de campo («82 % visível — tapado a ~420 m do piloto»); avisos do preflight por voo a partir de 5 % do bloco. Altura de vegetação e obstáculos por missão somada a um MDT ou ao relevo global (nunca a um ficheiro marcado como MDS); alturas dos olhos e do comando na **Configuração**. Calculadas em fatias de ~12 ms depois de uma pausa nas edições, guardadas por bloco.
- **Seguimento do terreno** (`src/utils/terrain.js`): tiles Terrarium (~30 m) com despiking, ou GeoTIFF LiDAR da DGT lido por janela (`src/utils/demFile.js`, ficheiros multi-GB seguros); densificação + Douglas-Peucker em alturas por waypoint; sugestões para encostas íngremes (linhas ao longo das curvas de nível, gimbal oblíquo). A referência das alturas relativas é a base quando está sobre relevo carregado, senão a cota mínima do relevo debaixo da rota — nunca 0, nunca o primeiro waypoint — e a mesma referência alimenta o perfil, a vista 3D, a folga ao solo e a exportação; a vista 3D preenche os buracos do MDT por difusão em vez de deixar cair a superfície a zero.
- **Exportador WPML** (`src/utils/exporters.js`): acções por waypoint (rumo fixo, gimbal, foto), disparo por waypoint nas grelhas de área (passagens densificadas a passos iguais ≤ intervalo, uma acção de foto por ponto, sem gatilho por distância), grupos de disparo por intervalo em `sequence`, modo de viragem configurável, `startRecord`/`stopRecord` na órbita em vídeo, `wpml:distance` e `wpml:duration` para o Pilot 2 mostrar o progresso e o tempo em falta, sem acções de câmara nos payloads LiDAR, nomes com o tipo de missão codificado (`missao_area-crosshatch-nadir_A-1`, `missao_face_p1-6`, `missao_orbit_n3`, `missao_circular_n20`). Auditado contra a especificação WPML: velocidade de transição limitada a 15 m/s, pitch do gimbal recortado ao intervalo do payload, lente do M4T escrita em `payloadParam`, altura de segurança de descolagem em [1,2, 1500] m.
- **GCPs, relatório e checklist**: heurística bordo+centro para GCPs; relatório A4 com mapa; checklist de 75+ itens com grupos condicionais por payload (LiDAR) e por modo (Face), as fases em separadores com o progresso e itens à medida das luvas (linhas de 52 px, caixas de 24 px), um selector de voo na fase Durante, registos de voo e GCPs, exportação JSON e impressão.
- **Preflight**: verificação única antes de exportar — bloqueios (sem plano, relevo que não cobre a rota, seguir terreno sem relevo ou com foto por waypoint, rota que entra no relevo, base inalcançável com a bateria, waypoints consecutivos a menos dos 2 m que a DJI pede, limite de waypoints do WPML) desactivam o botão do KMZ; avisos (bateria, tecto AGL, obturador, tamanho da rota, velocidade acima dos 15 m/s que a especificação WPML documenta, folga ao solo abaixo de 15 m, base a mais de 2 km, pitch do gimbal fora do intervalo do payload, taxa de subida, troços longos, sem base sobre relevo acidentado) e lembretes (alturas relativas à descolagem) listam-se a partir de uma pastilha no cabeçalho, numa lista que abre por cima do mapa — os bloqueios primeiro, depois os avisos e as notas (estas fechadas, com a contagem), cada um com um botão que o resolve ou abre o cartão certo, quando o há, e com os avisos repetidos do mesmo tipo (a zona de descolagem reduzida em várias bases, os voos longe da sua base) juntos numa tabela.
- **Painéis dos outros modos**: a Face, a Órbita, o Corredor e o Circular usam o mesmo painel em secções numeradas do modo Área, pela ordem do trabalho (aeronave, o que se desenha ou marca, os parâmetros, a captura ou o relevo, os voos, a descolagem e a segurança, o resumo), uma aberta de cada vez, cada uma fechada com o essencial numa linha e o estado. Os resultados ficam onde se decidem — as passagens e o GSD nos parâmetros da face, os anéis vistos de lado na geometria da órbita, as passagens debaixo da meia-largura do corredor, o número de círculos e o conselho da sobreposição nos círculos, os voos do corredor numa tabela com a base e a deslocação — e cada painel acaba em «Resumo e exportar»: mosaicos, o voo mais longo contra a bateria, a linha do preflight, o botão de exportar (o do cabeçalho), o nome do ficheiro e **O que vai no KMZ**, com os nomes técnicos do WPML.
- **Projectos**: gravação automática no browser + ficheiro JSON; resumo agregado (tempo, baterias, fotos) quando coexistem vários planos. **UI bilingue** (PT/EN).

<!-- As capturas são feitas na passagem de QA de cada versão e repostas aqui.
![Modo fachada com pré-visualização](docs/img/face-mode.png "Fachada: baseline, linha afastada e rumos — captura por acrescentar") -->
<!-- As capturas são feitas na passagem de QA de cada versão e repostas aqui.
![Órbitas multi-nível](docs/img/orbit-mode.png "Órbita: anel, POI e rumos — captura por acrescentar") -->

---

## Método

```mermaid
flowchart TD
    P["Aeronave + payload + preset<br/>óptica, feixe, limites, enums WPML"]
    P --> C["Pegada / GSD / espaçamento<br/>modelo pin-hole, sobreposições"]
    A["Área / baseline / POI<br/>desenho, ponto central, importação"]
    A --> V["Validação topológica<br/>turf.kinks + edição de vértices"]
    V --> G["Motor de grelha<br/>scanlines no referencial rodado,<br/>células boustrophedon, direcção óptima"]
    C --> G
    G --> B["Blocos<br/>faixas / blocos por bateria /<br/>mosaico / grelha N×M"]
    D["MDT<br/>Terrarium ~30 m (auto) ou<br/>GeoTIFF LiDAR DGT 50 cm/2 m"]
    D --> T["Terrain follow<br/>densificar + Douglas-Peucker<br/>alturas por waypoint"]
    B --> T
    FC["Fachada<br/>passagens verticais,<br/>folga vs DSM local"]
    OR["Órbitas<br/>níveis, rumo ao POI,<br/>gimbal trigonométrico"]
    CI["Circular<br/>grelha de círculos sobrepostos,<br/>câmara a cada centro"]
    A --> FC
    A --> OR
    A --> CI
    D --> CI
    T --> O3["Vista 3D + perfil de elevação"]
    FC --> O3
    OR --> O3
    CI --> O3
    B --> E2["WPML KMZ<br/>acções por waypoint,<br/>um KMZ por bloco/nível"]
    FC --> E2
    OR --> E2
    CI --> E2
    E2 --> PILOT["DJI Pilot 2<br/>(validar antes de voar)"]

    classDef step fill:#1f6feb,stroke:#0d3b8a,color:#ffffff;
    classDef data fill:#eaf2ff,stroke:#1f6feb,color:#0b2a5b;
    classDef ext fill:#f5f5f5,stroke:#999999,color:#333333,stroke-dasharray:4 3;
    class P,C,V,G,B,T,FC,OR,CI step;
    class A,D,O3,E2 data;
    class PILOT ext;
```

O espaçamento entre faixas vem da pegada transversal no solo, `altitude × largura_do_sensor / focal`, vezes `(1 − sobreposição_lateral)`; o intervalo de disparo usa a pegada longitudinal e a sobreposição frontal (a faixa LiDAR usa `2 × altitude × tan(FOV/2)`). A grelha calcula-se num referencial rodado (área rodada de `90° − azimute` em torno de um pivô partilhado) com scanlines horizontais agrupadas em células contíguas; com blocos, todas as células partilham a mesma origem de alinhamento, mantendo as faixas colineares entre blocos.

---

## Estado da validação

**Exportação verificada contra a especificação WPML, contra 81 KMZ reais escritos pelo DJI Pilot 2 e por testes automáticos; o primeiro voo real (M3E, Setembro de 2026) está feito e a calibração contra os registos de voo está pendente.** Duas suites correm em cada push no CI (`npm test`): a `smoke-test.mjs` cobre a matemática de planeamento e a estrutura dos ficheiros exportados, e a `smoke-test-io.mjs` cobre a fronteira dos ficheiros — os leitores de KML/GeoJSON, WPML e GeoTIFF, incluindo entradas malformadas, com uma ida e volta que exporta uma missão e a volta a importar. Uma terceira camada, `npm run test:e2e`, conduz a build de produção em Chromium headless como um operador faria — importa um polígono e um MDT sintético, liga dupla grelha, terrain follow e blocos por bateria, exporta o KMZ — e mede o ficheiro exportado: folga ao solo ao longo de toda a rota, grupos de disparo, um KMZ por bloco. Uma quarta camada, `npm run test:unit`, tem os testes unitários por propriedades (Vitest + fast-check). Cada `template.kml` e `waylines.wpml` gerado — uma matriz de 287 casos modos × aeronaves × payloads, os ficheiros dourados e cada KMZ que os E2E exportam — é validado contra um dicionário construído a partir da documentação WPML da DJI (`tests/lib/wpml-conformidade.mjs`). Ao todo, 1000+ asserções; o que elas não cobrem está no protocolo manual [docs/QA_MANUAL.md](docs/QA_MANUAL.md), corrido por release — a passagem da versão corrente está ainda por fazer. O primeiro voo mostrou duas coisas que nenhum teste apanhava: o Pilot 2 tira o progresso e o tempo em falta de `wpml:distance` e `wpml:duration`, que o exportador passou a escrever, e a grelha com foto por waypoint parava em cada ponto, razão pela qual as grelhas passam agora sem parar pelas fotos por omissão. Um segundo voo (M4T, Outubro de 2026, disparo por distância) fotografou só nos waypoints — os cantos das faixas: os grupos de disparo por intervalo saíam com `actionGroupMode` `parallel`, que a especificação não define (só existe `sequence`), e nunca tinham voado; corrigido, **ainda por voar — conte as fotos no primeiro voo**. Os enums do M3E voaram num comando real; os do M300 vêm de ficheiros reais do Pilot 2, estão fora da tabela de produtos do Cloud API da DJI e ainda não foram importados num comando; os do M4T foram aceites e voados num comando real — ver as notas abaixo.

**Estado dos perfis:** todos os perfis de câmara (M3E, M4T grande-angular e térmica, P1) e o Mapper+ usam valores publicados nas fichas técnicas. A grande-angular do M4T (1/1.3", 24 mm eq., focal real 6,72 mm, 4032×3024 no modo 12 MP que a aeronave escreve por omissão) e a térmica (VOx 640×512, 12 µm, focal 12 mm, DFOV 45°) estão confirmadas contra o EXIF de fotografias originais da aeronave (firmware 10.00.21.17); o GSD térmico é calculado sobre o detector físico e não sobre o R-JPEG 1280×1024 de super-resolução. Para fotografias de 48 MP use o sensor custom com 8064 px (o GSD passa a metade).

## Requisitos

- Um browser recente (Chrome ou Edge 111, Firefox 128, Safari 16.4, ou mais recentes). Sem conta, sem chaves de API.
- Para desenvolvimento: Node.js ≥ 22 e npm.
- Internet para mapas base, CAOP e MDT global (um GeoTIFF local serve de fonte de elevação depois de importado).

## Fontes de dados

- **Mapas base:** Esri World Imagery / etiquetas / topográfico, OpenStreetMap.
- **Geologia:** cartas geológicas de Portugal a 1:50 000, 1:200 000, 1:500 000 e 1:1 000 000 e carta da anomalia magnética do sul de Portugal, © LNEG, dos serviços públicos de `sig.lneg.pt`, como camadas semitransparentes para ler a direcção das estruturas e orientar as linhas de um levantamento geofísico. A 1:50 000 só existe onde há folha publicada.
- **Limites administrativos:** CAOP © Direção-Geral do Território (CC-BY 4.0) — municípios como vectores simplificados, freguesias via WMS da DGT.
- **Elevação global:** tiles Terrarium (Mapzen / AWS Open Data, ~30 m).
- **Elevação de alta resolução:** [Levantamento LiDAR de Portugal continental](https://www.dgterritorio.gov.pt/levantamento-lidar-de-portugal-continental-0) © DGT (CC-BY 4.0) — descarregue o MDT GeoTIFF (50 cm ou 2 m) da sua área no [portal CDD](https://cdd.dgterritorio.gov.pt/) e importe-o; só a janela sobre a área é lida, pelo que ficheiros municipais de vários GB abrem em segundos.

## Utilização

A barra dos modos, à esquerda do painel, escolhe o tipo de missão (**Área | Face | Órbita | Corredor | Circular**) e troca a ferramenta de desenho e os parâmetros; os pontos de inspecção são uma camada extra do modo Área. O eixo do corredor e o pé da face também se importam de KML, KMZ, GeoJSON ou Shapefile zipado (a linha mais comprida do ficheiro), e o Circular importa a área como o modo Área. No modo Área as ferramentas de desenho flutuam sobre o mapa (polígono, rectângulo, quadrado, e **Base** e **Inspecção**, rótulos curtos de **Marcar base** e **Marcar pontos de inspecção** dos cartões: a mesma acção tem o mesmo nome em todo o lado) e, sem área, os «Primeiros passos» ficam por baixo delas; todos os modos têm os seus, que acompanham até exportar. Dentro de cada modo o painel guia de cima para baixo; no modo Área, em cartões numerados que abrem e fecham no título, um de cada vez (fechados, o essencial numa linha), com o que se usa menos numa gaveta sobre o mapa, no botão do fim do cartão que diz o que ela tem; o cabeçalho tem a vista 3D, o relatório, a checklist, as exportações do separador aberto, a ajuda e a língua. Tudo recalcula reactivamente; uma área importada ou aberta fica enquadrada por baixo da barra de desenho e à esquerda do cartão de métricas aberto; o cartão de métricas (opaco, à direita do mapa, só com plano, recolhível num botão com o GSD e os voos, e recolhido de início num mapa estreito) mostra o voo mais longo contra o tempo útil de uma bateria, com uma barra, e três grupos: a qualidade (GSD ou densidade LiDAR, pegada, espaçamento, intervalo de disparo), o voo (área, faixas, waypoints, distância, fotos, tempo) e a operação (voos, bases, conjuntos de baterias, tempo total com as deslocações), a âmbar ou a vermelho perto ou acima de um limite; a legenda (canto inferior esquerdo do mapa) desenha cada camada como o mapa e liga-a ou desliga-a, e na vista 3D usa as cores da cena, com a escala das cotas do relevo e o exagero vertical; o perfil de elevação mostra cada voo à parte e, na rota inteira, deixa os saltos entre voos fora da folga e do percurso, com a folga mínima em destaque e os limites das cores escritos; a configuração tem quatro secções com um índice, e a ajuda um índice de tópicos e uma pesquisa; e uma linha por cima do cartão de métricas soma os totais quando há vários planos no projecto. Em todos os painéis, as explicações fixas estão atrás de um **?** ao lado do campo ou do título (rato, toque ou teclado); os avisos, os estados e os valores da missão ficam à vista.

No cabeçalho, o nome da missão abre o menu do projecto (mudar o nome, guardar e abrir o projecto, as acções do cartão 1, e se o browser o gravou); o botão **Exportar** é partido: a parte principal exporta a missão do separador aberto (o mesmo botão do fim do painel desse separador), e a seta abre **Exportar KML da área**, o par KML da parte principal (o polígono da área ou, com a área dividida em voos, os KML dos blocos num ZIP, por base com bases) — com a área dividida, também o polígono da área sozinho («Polígono da área (KML)») —, em todos os separadores, e as outras exportações do separador, com os nomes do painel — no modo Área, com a área dividida em voos, as dos voos e dos blocos do cartão «Resumo e exportar»; na Órbita, o KMZ por nível; no Circular, o KMZ por bloco.

Com a área dividida em voos e as bases marcadas, o botão **Operação do dia**, por baixo das métricas, abre à direita do mapa o painel do dia de campo (as métricas e o painel de parâmetros recolhem-se enquanto está aberto): os conjuntos de baterias necessários contra os da equipa, o tempo total com as deslocações e o voo mais longo; o voo **A seguir**, que **Ver no mapa** enquadra e **Marcar feito** dá por feito; e a ordem do dia, uma linha por voo pela ordem de voo (A-1, B-2, …), com a base, a barra do tempo no bloco e da deslocação contra o tempo útil, a percentagem e a maior distância à base. No mapa, o voo em foco fica com o contorno do bloco e um anel na base, e os feitos com um visto. Um voo está feito quando tem a **Hora fim** no **Registo de voos** da checklist de campo: **Marcar feito** escreve lá a hora de agora (juntando antes as linhas do plano, como **Importar blocos do plano**) e desmarcar apaga-a, e o painel e a checklist dizem sempre o mesmo. A marca é do bloco voado e segue-o se o rótulo do voo mudar; um bloco redesenhado fica por fazer, e o painel avisa dos registos que já não correspondem a nenhum voo do plano. Uma mudança da área que ponha voos feitos por voar pergunta antes, com quantos se perdem. Num ecrã estreito (um tablet, até 1179 px de largura) o cabeçalho fica numa linha, com botões de 44 px, a configuração, a ajuda e a língua num menu **⋮** (num tablet ao alto, também as vistas), o painel de parâmetros é uma folha que se recolhe no botão dela e as métricas começam num botão; o botão **Painel**, no fundo da barra dos modos, mostra e esconde o painel de parâmetros em qualquer ecrã.

Gestos de edição: clique acrescenta vértices (durante o desenho, Backspace ou Ctrl+Z remove o último vértice, clique no primeiro vértice ou duplo clique fecha, Esc cancela; para lados certos, escreva a distância e aponte a direcção, ou passe com o Tab ao azimute e escreva-o, e o Enter põe o vértice; o Shift prende a ângulos de 45°; a barra em baixo no mapa tem os mesmos campos, e **Por coordenadas…** para escrever o vértice em PT-TM06 ou em graus WGS84; o cursor prende-se aos vértices e lados que já existem, e o Alt solta-o; em **Camadas de referência**, no cartão 2, carrega-se um cadastro, caminhos ou linhas de um voo anterior só para ver e prender o cursor, sem entrarem no projecto nem nas exportações); arraste vértices, arraste os pontos médios das arestas para inserir, clique num vértice para o seleccionar (as setas movem-no 1 m, com Shift 10 m, Delete remove-o, e a caixa que abre no mapa tem as coordenadas dele e o comprimento e o azimute do lado que lá chega, para os escrever, e **Copiar coordenadas** de todos); arraste a pega do centro para mover a área inteira, com as zonas, ou a de cima para a rodar (as setas servem nas duas; no cartão 2 escreve-se o ângulo); clique num lado para pôr as linhas de voo paralelas ou perpendiculares a ele; **Régua** mede a distância e o azimute entre dois cliques, sem mexer no projecto; **Desenhar zona** abre uma zona de exclusão dentro da área (polígono, círculo ou faixa), ou marca um obstáculo fora dela ou a atravessar o contorno (sempre «não sobrevoar»), que se edita da mesma forma (a distância e o azimute escritos servem também o polígono e a faixa; no círculo, o que se escreve é o raio), e **Importar zonas** acrescenta à área os polígonos de um ficheiro como zonas («Não levantar», salvo se as marcar como não sobrevoar); clique nas células da quadrícula para as desactivar; **Ctrl+Z** desfaz edições de área, células e bases (bases marcadas, arrastadas, retiradas, raio da zona, atribuições de blocos, propostas), um passo de cada vez, pela ordem, e **Ctrl+Y** (ou Ctrl+Shift+Z) refá-las; os cartões dos pontos de inspecção arrastam-se na lista.

## Exportações

| Exportação | Conteúdo | Uso |
| --- | --- | --- |
| KML da área | Só o anel exterior do polígono do levantamento (sem buracos: o Pilot 2 não tem zonas de exclusão; o botão avisa); «Exportar KML da área» com a área num voo, senão «Polígono da área (KML)» na seta de exportar | Definir a área no DJI Pilot 2 e configurar aí a missão |
| WPML (KMZ) — Área | `template.kml` + `waylines.wpml`, alturas por waypoint com terrain follow, disparo por distância/tempo/waypoint, `_area[-variantes]`, um KMZ por voo `_area[-variantes]_A-1` | Importação directa no Pilot 2; área dividida: todos os voos (`_voos.zip`), voos por base (`_voos-por-base.zip`, uma pasta por base) ou um voo; com bases o botão do cabeçalho — o mesmo do fim do cartão «Resumo e exportar» — descarrega o ZIP por base |
| WPML (KMZ) — Corredor | Passagens ao longo de um eixo, gimbal nadir, disparo por distância ou por waypoint, seguimento de terreno por passagem, `_corridor_nN` (`-tf` com relevo) | Estradas, condutas, linhas de água, linhas eléctricas, rampas de mina |
| WPML (KMZ) — Fachada | Rumo fixo e foto por waypoint, `_face_p1-N` | Faces, taludes, estruturas |
| WPML (KMZ) — Órbita | Voo curvo contínuo, rumo ao POI, gimbal por nível, `_orbit_nN` (única ou ZIP por nível); espiral em vídeo com `startRecord`/`stopRecord`, `_orbit-video_nN` | Inspecção/3D de alvos isolados |
| WPML (KMZ) — Circular | Grelha de círculos sobrepostos, rumo a cada centro, gimbal oblíquo fixo, uma foto por ponto, voo curvo contínuo, `_circular_nN` (única ou ZIP por bloco, `-tf` com relevo) | 3D de vegetação, afloramentos, pedreiras, sítios apertados |
| WPML (KMZ) — Inspecção | Pontos avulsos com rumo/pitch/foto, `_inspect_nN` | Inspecção dirigida |
| Tabela das linhas (CSV) — magnetómetro | `<missão>-linhas.csv`: uma linha por linha de voo, com o voo, o KMZ a que pertence, a linha do plano, o tipo (`line`, `control`, `repeat`, `calibration`, `reciprocal`), os extremos da parte útil em WGS84, o rumo, os comprimentos voado e útil, a altura média planeada sobre o terreno e a velocidade, mais as alturas mínima, máxima e pedida. Só se exporta com seguimento de terreno | Entrada para o programa de processamento magnético |
| KML de GCPs | Pontos numerados | Rover RTK / campo |
| KML de bases e blocos | Pontos das bases com a ficha, zonas de descolagem e contornos dos blocos com o rótulo do voo | Google Earth, telemóvel, campo |
| Todos os blocos (KML, ZIP) | Um KML por bloco (só o polígono, para a missão de mapeamento do Pilot 2), todos soltos, pela ordem de voo: `_kml.zip`, também sem bases | Deixar o Pilot 2 planear cada bloco |
| Blocos por base (KML, ZIP) | Os mesmos KML de bloco numa pasta por base, mais `mapa/` com a base, a zona e os blocos (vários elementos: Google Earth, não o Pilot 2): `_kml-por-base.zip` | Deixar o Pilot 2 planear cada bloco, base a base |
| JSON do projecto | Estado completo do planeador; documentado pelo [esquema JSON](public/schema/project-v2.schema.json) publicado (`$schema` no ficheiro) | Arquivo, partilha |
| JSON de modelos de missão | Configurações com nome (sem nada do local), do cartão da aeronave de cada modo | Repetir uma configuração noutro local ou noutro computador |
| Checklist JSON / impressão | Registo de campo | Diário de operações |
| Relatório de missão (impressão) | Identificação, mapa com a operação e a legenda, parâmetros, voos por base (uma linha por base; as fichas de campo inteiras num botão por baixo), GCPs, pontos de inspecção, segurança, preflight, reprodutibilidade, assinaturas | Pasta de campo / anexos |

## Notas DJI Pilot 2

Os enums WPML embarcados são `M3E = 77/66`, `M4T = 99/1/89`, `M300 RTK + P1 = 60/50/1` e `M300 + Mapper+ = 60/65535`. Os dois valores de payload do M300 vieram de 81 KMZ reais exportados pelo DJI Pilot 2 num M300 RTK (2023-2026), que escrevem `65535/0` nos payloads PSDK de terceiros — e não o `65534` da documentação da DJI de 2024 — e `50/1` no P1. Esses ficheiros declaram também o namespace `wpmz/1.0.3`, e os ficheiros reais do Matrice 4 `wpmz/1.0.6`, enquanto nós escrevemos `1.0.2` — o dos exemplos da DJI e o único que voou (M3E e M4T). Se o Pilot 2 rejeitar uma importação, o namespace é a primeira coisa a experimentar: no painel, ao lado das acções de segurança, **Versão do WPML** passa os dois ficheiros a `1.0.3` (o que o Pilot 2 escreve num M300) ou a `1.0.6` (o que escreve no Matrice 4), guardada no projecto e a mesma em todos os modos. Muda só o atributo do namespace — os ficheiros continuam com os elementos da `1.0.2` — e o preflight lembra-o enquanto a versão não for a `1.0.2`; registe o resultado em `docs/VALIDACAO.md` (secção 5.3). Os enums do M3E (`77/66`) foram **confirmados em voo** em Setembro de 2026 (Pilot 2 9.2.0.26, firmware 02.01.0322); os do M4T seguem a documentação da DJI e **foram aceites e voados num comando real em Outubro de 2026** — se o Pilot 2 rejeitar uma importação, ajuste em `src/data/drones.js` (ou na UI, no perfil custom) contra a [referência WPML da Cloud API](https://developer.dji.com/doc/cloud-api-tutorial/en/api-reference/dji-wpml/overview.html). As alturas são relativas ao ponto de descolagem: nas missões com terrain follow, marque a base no local real de descolagem antes de exportar (sem base, o planeador refere-se à cota mínima do relevo debaixo da rota e avisa quando o desnível passa de 10 m); nas fachadas, descole à cota do pé da face.

**Payloads do M300 (limitação conhecida).** A tabela de suporte de produtos do Cloud API da DJI lista para o M300 RTK só a série H20/H30 e diz que os payloads de terceiros não são suportados: nem a P1 nem um payload PSDK como o Mapper+ lá estão, por isso os `50/1` e `65535/0` que escrevemos assentam só no que o próprio Pilot 2 escreve, e nenhum KMZ nosso com eles foi ainda importado num comando (o preflight di-lo nessas duas combinações). Se o Pilot 2 recusar o ficheiro ou não reconhecer o payload, a [secção 5.4 do protocolo de validação](docs/VALIDACAO.md#54-p1-e-mapper-no-m300-enums-fora-da-tabela-do-cloud-api-por-fazer) diz o que experimentar, por ordem e sem mexer no código — namespace `1.0.3`, o suporte real, depois `50/0` ou `65534/0` pelo payload personalizado — e, como recurso para o dia de campo, planear a missão no comando a partir do KML da área.

O suporte do payload (`payloadPositionIndex`, o gimbalindex da DJI) escolhe-se no painel quando a aeronave tem mais do que um: no M300 RTK e na aeronave própria, **Posição do payload** oferece inferior esquerdo (0), inferior direito (1) e superior (2), esquerda e direita olhando para o nariz (o 7 é a câmara FPV e nunca aparece). Fica no projecto, aparece no relatório e na checklist ao lado da aeronave, e vai para o payloadInfo e para cada acção de câmara e de gimbal, nos dois ficheiros (e para o `payloadParam` do template, quando o payload nomeia a lente); **tem de ser o suporte onde o payload está montado**, senão as acções vão para um suporte vazio. As aeronaves integradas (M3E, M4T) escrevem sempre 0. Em que suporte vão a nossa P1 e o Mapper+, e se o Pilot 2 dirige ao payload certo as acções de uma posição diferente de 0, está por verificar no campo (`docs/VALIDACAO.md`, secção 5).

Os campos de segurança da missão são escritos a partir das enumerações WPML e validados na exportação, pelo que um valor fora do intervalo nunca chega ao ficheiro: `finishAction` (`goHome` / `noAction` / `autoLand` / `gotoFirstWaypoint`), `exitOnRCLost` (`executeLostAction` / `goContinue`) e `executeRCLostAction` (`goBack` / `landing` / `hover`). Por omissão regressam a casa (e, na perda de sinal, interrompem e regressam); os três primeiros escolhem-se no painel (**Acções de segurança**, iguais para todos os modos, guardadas no projecto), e o `rthHeightM` é um valor próprio do exportador que o painel não expõe. O `globalRTHHeight` assume o maior valor entre 100 m e o tecto da missão mais 20 m, para o regresso não descer para dentro da área — **confirme-o contra o terreno e os obstáculos do local antes de voar.**

Os parâmetros de viragem seguem o modo em vez de serem fixos: as fachadas e os pontos de inspecção voam troços rectos com paragem em cada waypoint (`useStraightLine` 1), enquanto as órbitas e as missões circulares usam curvatura contínua com `useStraightLine` 0, como a especificação exige para uma trajectória curva verdadeira. As grelhas de área e de corredor param, por omissão, só nos cantos das faixas e passam sem parar pelas fotos, pelos vértices do terreno e pelas dobras das passagens (o «Turns before waypoint. Flies through» do Pilot 2: curvatura contínua com `useStraightLine` 1 e um amortecimento pequeno); **Paragem nos waypoints: Em todos** repõe a paragem em cada ponto.

## Desenvolvimento

```bash
npm install
npm run dev                # servidor local
npm run lint               # ESLint (inclui as regras react-hooks)
npm run typecheck          # tsc --checkJs sobre toda a src/ (tipos JSDoc, React e Vite; sem emitir)
npm run format:check       # Prettier (npm run format corrige)
npm run test               # smoke + E/S e os testes unitários do Vitest (correm também no CI antes de cada deploy)
npm run test:unit          # só o Vitest: propriedades (fast-check), esquema, dicionários, conformidade WPML, ficheiros reais (tests/unit/)
npm run test:coverage      # as três suites sob c8 com limiares de cobertura em src/utils/ e src/mission/
npm run test:update-golden # regenerar tests/golden/ após alteração intencional
npm run spec:wpml          # regenerar tests/spec/wpml-spec.json a partir das páginas vivas da DJI em .cache/dji-docs (descarregá-las antes com -- --fetch)
npm run test:e2e           # E2E no browser sobre a build de produção (precisa de npm run build; Chromium via Playwright)
npm run build              # build de produção em dist/
npm run size               # orçamento do pacote (exige build)
```

O [.github/workflows/ci.yml](.github/workflows/ci.yml) corre o Prettier, o ESLint, o typecheck, as três suites com os limiares de cobertura, a build de produção com o orçamento do pacote, o `npm audit` e os E2E no browser em cada push e em cada pull request; o site ([deploy.yml](.github/workflows/deploy.yml)) e a release ([release.yml](.github/workflows/release.yml)) só se publicam depois de o CI ficar verde nesse commit, pelo que o `main` não pode publicar em vermelho; o [nightly.yml](.github/workflows/nightly.yml) repete de madrugada os testes por propriedades com uma semente aleatória. O [codeql.yml](.github/workflows/codeql.yml) corre a análise estática do GitHub no `main`, em pull request e semanalmente, e o Dependabot mantém os pacotes npm e as acções dos workflows actualizados. Todas as acções estão fixadas ao SHA e ambos os workflows declaram `contents: read` — o job de publicação é o único com permissão de escrita.

Os documentos exportados são comparados com ficheiros de referência em `tests/golden/`, pelo que qualquer alteração ao WPML aparece como diferença revisível. Quando é intencional, regenerar com `npm run test:update-golden` e incluir a diferença no commit. A cada release corre-se além disso o protocolo manual de ~15 minutos em [docs/QA_MANUAL.md](docs/QA_MANUAL.md) (interface no browser, incluindo verificação em tablet), registando a passagem na tabela do fim. Cada ficheiro gerado é ainda validado contra um dicionário JSON da especificação WPML (`tests/spec/wpml-spec.json`, construído a partir das tabelas das páginas vivas da documentação oficial da DJI, já com o Matrice 4): elementos, enums (os das aeronaves e das câmaras na página de suporte de produtos), intervalos, obrigatórios, suporte por modelo, versão do namespace, ordem dos filhos, coerência template ↔ waylines e empacotamento do KMZ, sobre uma matriz de 287 casos (todos os modos em cada aeronave e payload, posições do payload 1 e 2, namespaces 1.0.3 e 1.0.6) e os ficheiros dourados; cada desvio das tabelas está listado com a sua prova em `tests/lib/wpml-conformidade.mjs`.

## Publicação

Pushes a `main` constroem e publicam automaticamente no GitHub Pages via [.github/workflows/deploy.yml](.github/workflows/deploy.yml). O `base` do Vite aponta ao nome do repositório.

## Limitações e notas

- Alturas em modo `relativeToStartPoint`; a referência é a base marcada quando está sobre relevo carregado, senão a cota mínima do relevo debaixo da rota (nunca o 1.º waypoint). No modo fachada o afastamento só é verificado com um DSM local — os tiles globais não têm resolução à escala de uma face.
- O dimensionamento por bateria usa um modelo de tempo (faixas, ligações, custo de viragem, trânsito) — é uma estimativa; valide contra a autonomia real da aeronave (os registos dos voos de Setembro de 2026 são a entrada da calibração, ainda por aplicar).
- As células do mosaico e as células por bateria são recortadas pela área. Uma linha que caia sobre a aresta de uma célula é voada 0,6 m para um dos lados, numa só célula.
- O espaçamento das passagens do corredor fica cerca de 0,6% acima do pedido (constante do referencial planar face aos metros por grau reais), pelo que a sobreposição lateral efectiva fica marginalmente *abaixo* do valor definido — 69,8% para 70% pedidos. Irrelevante em sobreposições normais; a ter em conta ao planear junto a um mínimo.
- O mapeamento de corredor é apenas nadir e não suporta divisão em blocos por bateria. A faixa desenhada no mapa é ilustrativa: mostra a largura pedida, não a efectivamente coberta, que é menor onde uma passagem teve de ser partida.
- O modo circular e a espiral em vídeo da órbita ainda não voaram: as ligações em curva contínua entre círculos e entre anéis são o mesmo mecanismo, por confirmar na aeronave. A estimativa de tempo do modo circular cobra duas viragens por ligação e não está calibrada.
- Os enums dos payloads do M300 (P1 `50/1`, Mapper+ `65535/0`) estão fora da tabela de produtos do Cloud API da DJI e ainda não foram confirmados num comando; a alternativa está nas [notas DJI Pilot 2](#notas-dji-pilot-2).
- As missões do magnetómetro, o Matrice 400 e a Zenmuse L3 não foram voados com uma rota exportada por esta aplicação. O KMZ do magnetómetro reproduz a estrutura de uma rota voada num M300 RTK em Dezembro de 2026, planeada noutro programa; as regras das linhas de controlo seguem o programa de processamento mas não foram testadas em dados reais; os valores do Matrice 400 com o magnetómetro (a H30 declarada no lugar dele) são uma hipótese. Os KMZ da P1 e do L3 no M400 reproduzem os valores de rotas do Pilot 2, mas não foram importados num comando.
- Uma zona de exclusão é, por omissão, uma zona a não levantar: a aeronave passa por cima dela. Marcada como «não sobrevoar», a rota contorna-a, com o seguimento de terreno ligado (sem ele, a ordem das faixas quase sempre passa ao lado, e o preflight bloqueia quando não passa), o trânsito de e para a base contorna-a da mesma maneira, com a base marcada, mas um regresso a meio do voo (sinal perdido, bateria baixa) é a direito, por cima dela, e nada disto foi voado. Vale também para as zonas desenhadas fora da área ou a atravessar o contorno, só no modo Área: nos outros, o preflight só avisa.
- Com o magnetómetro acima de 10 m/s o preflight avisa: o sensor só foi voado a essa velocidade.
- As células por bateria com o magnetómetro cabem no tempo útil mas dão mais voos do que a divisão em blocos ou por linhas, porque cada célula leva as suas linhas de controlo e o seu tempo de descolagem.
- A colocação de GCPs é uma heurística geométrica; não modela a geometria das imagens.
- O planeamento precisa de rede (mapas base, CAOP, MDT global). Para o campo, os tiles de relevo das áreas já vistas e os módulos sob demanda da aplicação ficam em cache no browser (a Configuração tem um botão para a limpar), pelo que uma missão planeada no gabinete abre sem cobertura; os mapas base não.

## Código de terceiros

O motor de planeamento foi escrito para este projecto e não inclui código de
outros planeadores. As bibliotecas estão no `package.json`.

A ordem das faixas (`src/utils/sweepRoute.js`) segue um algoritmo publicado:
Choset & Pignon, *Coverage Path Planning: The Boustrophedon Cellular
Decomposition*, Field and Service Robotics, 1998. Até à versão 1.6.0 essa peça
(`gridRoute.js`) era uma tradução adaptada de `grid_route.py` do
[dronnix-io/FlyPath](https://github.com/dronnix-io/FlyPath) (GPL-3.0), e continua
assim no histórico; foi substituída por uma implementação de raiz (#186). A ideia
de procurar a direcção óptima pelo menor número de faixas
(`findOptimalDirection`) também veio do FlyPath, com código próprio.

A letra da interface, Inter (© The Inter Project Authors), vai na build a
partir do `@fontsource-variable/inter`, com a licença SIL Open Font License
1.1, e por isso não depende da rede no campo.

O código QR da ficha de campo de cada base (a ligação dos mapas do ponto da
base) é codificado pelo `lean-qr` 2.7.4 (© David Evans, licença MIT; o texto
da licença vai no pacote), que vai na build, e por isso a ficha imprime-se sem
rede.

## Citação

Cada release é arquivada no Zenodo com o seu DOI. Para citar uma versão
específica usa-se o DOI dela (v1.0.1: 10.5281/zenodo.22238441); para citar o
software independentemente da versão usa-se o DOI conceptual
**10.5281/zenodo.22238440**, que resolve sempre para a release mais recente. O
repositório inclui um `CITATION.cff` (o GitHub mostra-o em *Cite this
repository*).

> Gonçalves, P. (2026). *dji-mission-planner: browser-based drone mapping
> mission planner for DJI Pilot 2* (v1.6.0) [Software]. Zenodo.
> https://doi.org/10.5281/zenodo.22238440

```bibtex
@software{goncalves_dji_mission_planner,
  author  = {Gon\c{c}alves, Pedro},
  title   = {dji-mission-planner: browser-based drone mapping mission planner for DJI Pilot 2},
  year    = {2026},
  version = {1.6.0},
  doi     = {10.5281/zenodo.22238440},
  url     = {https://doi.org/10.5281/zenodo.22238440}
}
```

## Guia de utilização

[docs/guia/](docs/guia/README.md) é o guia para quem planeia e voa: o percurso de uma missão de área pela ordem dos cartões do painel e o levantamento magnético com o MagDrone R3, do desenho à tabela das linhas.

## Métodos

[docs/METODOS.md](docs/METODOS.md) é a referência para cada número que a aplicação mostra: as fórmulas tal como estão implementadas (pegada, GSD, espaçamento e intervalo, modelo de tempo e bateria, divisão em blocos, seguimento de terreno com Douglas-Peucker vertical, intervalos de disparo, fachada, órbita, corredor, grelha circular, GCPs, alturas e validação WPML), as constantes e tolerâncias numa só tabela, os datums verticais tal como são tratados, o que não é modelado e a calibração prevista para os voos de Setembro de 2026.

## Protocolo de validação de campo

[docs/VALIDACAO.md](docs/VALIDACAO.md) fixa as missões de referência (`docs/validacao/missoes/`, com a previsão do planeador em `esperado.json`), o procedimento por missão, os critérios de aceitação (`tools/lib/criterios.mjs`), a matriz de compatibilidade Pilot 2 / firmware e o round-trip semântico. `tools/relatorio-validacao.mjs` transforma os resultados planeado‑vs‑medido no relatório de validação e falha quando uma grandeza sai da tolerância; `tools/ensaio-seco.mjs` corre a cadeia inteira com voos sintéticos. O primeiro voo (M3E, Setembro de 2026) está registado na matriz de compatibilidade; o relatório planeado-vs-medido fica para os restantes voos.

## Planeado vs medido (validação de campo)

Depois de um voo real, `tools/planeado-vs-medido.mjs` compara o que o planeador previu com o que o voo produziu, a partir do ficheiro de projecto e de qualquer combinação de: fotos (pasta de JPEG lidos por EXIF/XMP, ou CSV do `exiftool -csv -n`), nuvem LiDAR (`.las`, com o CRS do ficheiro) e registo de voo (CSV tipo Airdata). Dá altura AGL, GSD, intervalo entre fotos e sobreposição frontal, espaçamento e sobreposição lateral, contagem de faixas e fotos, fotos dentro da área, duração, densidade de pontos (global e mínima por célula de 10 m) e velocidade, cada uma como planeado / medido / desvio:

```bash
node tools/planeado-vs-medido.mjs --projecto missao-projeto.json --fotos fotos.csv \
  --las nuvem.las --crs EPSG:3763 --log voo.csv --md relatorio.md
```

Corre sobre dados sintéticos na suite de testes; os voos de Setembro de 2026 são a primeira entrada real.

## Contribuir

Ver [CONTRIBUTING.md](CONTRIBUTING.md): ciclo de desenvolvimento, o que cada camada de testes garante, convenções e processo de release. As releases levam um SBOM CycloneDX e uma atestação de proveniência SLSA (`gh attestation verify <ficheiro> --repo PedroMMGoncalves/dji-mission-planner`).

## Licença

[GPL-3.0](LICENSE)
