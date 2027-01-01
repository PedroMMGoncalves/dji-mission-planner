# dji-mission-planner

**[English](README.md)** | Português

> Planeador de missões de drone para o DJI Pilot 2, no browser: levantamentos fotogramétricos, LiDAR e magnéticos sobre uma área, corredores, faces, órbitas e pontos de inspecção, com seguimento do terreno, zonas de exclusão, divisão em voos à medida da bateria e exportação KML e DJI WPML (KMZ).

> [!WARNING]
> **Aviso.** Software fornecido tal como está, sem garantia (GPL-3.0). O piloto remoto é o único responsável pela operação; verifique cada missão no DJI Pilot 2 antes de voar. Alguns modos ainda não foram validados em voo: ver a [matriz de compatibilidade](docs/VALIDACAO.md#5-matriz-de-compatibilidade-a-preencher). A aplicação mostra o aviso completo na primeira abertura.

[![React](https://img.shields.io/badge/React-19-20232a.svg?logo=react&logoColor=61dafb)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-8-646cff.svg?logo=vite&logoColor=ffd62e)](https://vitejs.dev)
[![Leaflet](https://img.shields.io/badge/Leaflet-1.9-199900.svg?logo=leaflet&logoColor=white)](https://leafletjs.com)
[![Turf.js](https://img.shields.io/badge/Turf.js-7-35495d.svg)](https://turfjs.org)
[![three.js](https://img.shields.io/badge/three.js-r187-000000.svg?logo=threedotjs&logoColor=white)](https://threejs.org)
[![Target](https://img.shields.io/badge/Alvo-DJI_Pilot_2-1f6feb.svg)](https://enterprise.dji.com)
[![WPML](https://img.shields.io/badge/Formato-WPML_%2B_KML-1f6feb.svg)](https://developer.dji.com/doc/cloud-api-tutorial/en/api-reference/dji-wpml/overview.html)
[![UI](https://img.shields.io/badge/UI-PT_%7C_EN-informational.svg)](#funcionalidades)
[![Data](https://img.shields.io/badge/Elevação-Terrarium_%7C_LiDAR_DGT-8a63d2.svg)](#fontes-de-dados)
[![License: GPL v3](https://img.shields.io/badge/Licença-GPLv3-blue.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/PedroMMGoncalves/dji-mission-planner?logo=github&label=Release)](https://github.com/PedroMMGoncalves/dji-mission-planner/releases)
[![DOI](https://zenodo.org/badge/1332291768.svg)](https://doi.org/10.5281/zenodo.22238440)
[![CI](https://github.com/PedroMMGoncalves/dji-mission-planner/actions/workflows/ci.yml/badge.svg)](https://github.com/PedroMMGoncalves/dji-mission-planner/actions/workflows/ci.yml)
[![deploy](https://github.com/PedroMMGoncalves/dji-mission-planner/actions/workflows/deploy.yml/badge.svg)](https://github.com/PedroMMGoncalves/dji-mission-planner/actions/workflows/deploy.yml)
[![Live](https://img.shields.io/website?url=https%3A%2F%2Fpedrommgoncalves.github.io%2Fdji-mission-planner%2F&label=GitHub%20Pages&logo=github&up_message=online&down_message=offline)](https://pedrommgoncalves.github.io/dji-mission-planner/)
[![Last commit](https://img.shields.io/github/last-commit/PedroMMGoncalves/dji-mission-planner.svg?logo=github)](https://github.com/PedroMMGoncalves/dji-mission-planner/commits/main)

Uma página que planeia um levantamento por drone, do contorno da área aos ficheiros que o comando voa. Corre toda no browser: sem conta, sem chaves de API, e nenhum servidor recebe o seu projecto. A interface está em português e em inglês.

**Para quem é.** Quem planeia e voa levantamentos de fotogrametria, LiDAR ou magnetómetro com uma aeronave DJI e o DJI Pilot 2, sempre à vista do piloto: um levantamento que não cabe numa bateria divide-se em blocos, cada um voado de uma base com a aeronave à vista.

**O que não faz.** A autorização de espaço aéreo, o licenciamento de zonas UAS e o próprio voo ficam fora da aplicação. Verifique sempre a missão importada no DJI Pilot 2 antes de voar.

**App publicada:** <https://pedrommgoncalves.github.io/dji-mission-planner/>

![O modo Área: uma área de demonstração dividida em quatro voos, com uma base, uma zona de exclusão e as métricas](docs/img/overview-pt.jpg)

## Índice

[Começo rápido](#começo-rápido) - [Funcionalidades](#funcionalidades) - [Exportações](#exportações) - [Limitações e notas](#limitações-e-notas) - [Estado da validação](#estado-da-validação) - [Notas DJI Pilot 2](#notas-dji-pilot-2) - [Requisitos](#requisitos) - [Fontes de dados](#fontes-de-dados) - [Método](#método) - [Documentação](#documentação) - [Desenvolvimento](#desenvolvimento) - [Publicação](#publicação) - [Contribuir](#contribuir) - [Código de terceiros](#código-de-terceiros) - [Citação](#citação) - [Licença](#licença)

---

## Começo rápido

1. **Abra a app** no endereço publicado (ou `npm install && npm run dev` localmente) e escolha o tipo de missão na barra da esquerda: **Área**, **Geofísica**, **Face**, **Órbita**, **Corredor** ou **Circular**.
2. **Desenhe a área** com a barra sobre o mapa (polígono, rectângulo ou quadrado), ou importe-a (KML, KMZ, GeoJSON, Shapefile em .zip, missão WPML).
3. **Marque as zonas de exclusão**, se há obstáculos ou sítios a evitar.
4. **Escolha a aeronave, o sensor e os parâmetros de voo**: altura ou GSD, velocidade, sobreposições ou espaçamento entre linhas, direcção das linhas.
5. **Confirme o relevo.** O global descarrega-se sozinho; para voar baixo, importe um GeoTIFF local. **Seguir o terreno** vem ligado.
6. **Divida em voos**, se uma bateria não chega, e **marque as bases** de onde vai descolar.
7. **Leia o preflight**, no cabeçalho, e resolva os bloqueios.
8. **Exporte** o KMZ, imprima o relatório de missão e leve a checklist de campo.

Os **Primeiros passos**, sobre o mapa, seguem esta ordem em todos os modos e dizem o que ainda falta. O percurso completo está no [guia de utilização](docs/guia/README.md); a ajuda da aplicação («?», no cabeçalho) tem um índice de tópicos e uma pesquisa.

---

## Funcionalidades

### Tipos de missão

| Modo | O que voa |
| --- | --- |
| **Área** | Uma grelha de linhas paralelas sobre um polígono, nadir ou oblíqua, com dupla grelha, passagem nadir, oblíqua inteligente (Zenmuse P1 e M4T, ainda por abrir num comando) e faixa de amarração LiDAR opcionais. Os pontos de inspecção são uma camada extra deste modo |
| **Geofísica** | Um levantamento magnético com o SENSYS MagDrone R3 no Matrice 300 RTK ou no Matrice 400: linhas do levantamento, linhas de controlo e voo de calibração. A altura e o espaçamento são propostos a partir do objectivo e da fonte mais pequena que interessa |
| **Face** | Uma serpentina vertical em frente de uma parede ou de um talude, a partir de uma linha desenhada ao longo do pé, com a folga verificada num modelo de superfície local |
| **Órbita** | Círculos a vários níveis em torno de um alvo, em fotografia, em várias inclinações da câmara ou numa espiral contínua em vídeo |
| **Corredor** | Passagens paralelas ao longo de um eixo: estradas, condutas, linhas de água, linhas eléctricas |
| **Circular** | Uma grelha de círculos sobrepostos sobre uma área, com a câmara apontada a cada centro (circlegrammetry) |

Aeronaves no catálogo: Mavic 3 Enterprise, Matrice 4T, Matrice 300 RTK (Zenmuse P1, YellowScan Mapper+, MagDrone R3) e Matrice 400 (P1, Zenmuse L3, R3), mais um perfil personalizado.

### 1. A área

- **Desenhar** um polígono, um rectângulo **por um lado** (dois pontos e uma profundidade) ou **pelo centro**, ou um quadrado.
- **Medidas certas**: durante o desenho escrevem-se a distância e o azimute de cada lado, ou as coordenadas do vértice, em PT-TM06 ou WGS84. O <kbd>Shift</kbd> dá ângulos de 45°. O perímetro, a área e a distância às bases ficam à vista.
- **Prender o cursor** aos vértices e lados que já existem, e às **camadas de referência**: ficheiros (um cadastro, caminhos, linhas anteriores) só para ver e prender o cursor, que nunca entram no projecto nem nas exportações.
- **Corrigir** um vértice ao arrastá-lo, com as setas ou a escrever as coordenadas; **mover ou rodar** a área inteira com as zonas de dentro; **alinhar** as linhas de voo com um dos lados.
- **Desfazer e refazer** as edições da área, das zonas, das células e das bases. Uma alteração que fizesse voltar a «por voar» voos já feitos pergunta primeiro, também num parâmetro de voo, na divisão ou num modelo; se se confirmar, o Ctrl+Z repõe-na.
- Uma **régua** dá a distância e o azimute entre dois pontos.

### 2. Zonas de exclusão

Desenham-se como **polígono**, **círculo** ou **faixa** (uma linha eléctrica, uma estrada), ou importam-se de um ficheiro. Cada uma tem um tipo:

- **Não levantar**: as linhas partem-se, mas a aeronave pode passar por cima.
- **Não sobrevoar**: com o seguimento do terreno ligado, a rota contorna-a à distância que definir, e a ida e volta entre a base e o bloco também. Se não há caminho seguro, a exportação fica bloqueada e o preflight diz porquê.

Um obstáculo **fora da área**, ou a atravessar o contorno, marca-se onde está: uma casa entre a base e o bloco, por exemplo. É sempre «Não sobrevoar», e fica no sítio quando a área se move ou roda.

### 3. Parâmetros de voo e relevo

- O GSD, a pegada, o espaçamento, o intervalo de disparo e a densidade e a faixa do LiDAR recalculam-se a cada alteração; o botão **Óptima** procura a direcção com menos linhas.
- **LiDAR**: escreva a densidade pretendida e a aplicação propõe a velocidade e o espaçamento que a dão com menos voos. Na Zenmuse L3 escolhem-se também a taxa de impulsos, a **forma de varrimento** (linear, estrela ou não repetitivo, com a indicação de quando usar cada uma) e a sobreposição das fotografias, com a velocidade máxima que ela permite.
- O **seguimento do terreno** dá a cada waypoint a sua altura, a partir do modelo global (~30 m) ou de um GeoTIFF local, como o LiDAR da DGT (50 cm ou 2 m). Nenhuma missão se exporta sem relevo debaixo da rota.
- A **vista 3D** e o **perfil de elevação** mostram a rota sobre o relevo e onde a folga é menor.

### 4. Voos e bases

- **Dividir em voos** por linhas, por área, em células à medida da bateria, em mosaicos quadrados ou, na Geofísica, em blocos; **Comparar divisões** diz quantas baterias gasta cada uma.
- As **bases** marcam-se no mapa ou são propostas pela aplicação. Cada uma é uma zona de descolagem, e as alturas, a distância VLOS e a deslocação são planeadas para o pior ponto dela. Os blocos atribuem-se a uma base à mão, se for preciso.
- As **bacias de visão** mostram que parte de cada bloco o relevo esconde do piloto, ou onde atrapalha a ligação rádio.
- Com o magnetómetro e bases marcadas, a **figura de calibração** é um voo próprio, o primeiro do plano, a partir da base mais próxima.
- **Calibração do IMU dos LiDAR**: a da L3 é automática, no início e no fim de cada voo, e o mapa e a vista 3D mostram onde. A do YellowScan Mapper+ faz-se à mão: não vai no KMZ, e a checklist de campo descreve a figura.

### 5. Preflight e exportação

- O **preflight**, no cabeçalho, lista os **bloqueios**, que impedem a exportação (sem relevo, uma rota que entra no chão ou numa zona a não sobrevoar, uma base que a bateria não alcança, waypoints seguidos a menos de 2 m), os avisos e as notas, com um botão que abre o sítio onde cada um se resolve.
- **Espaço aéreo**, o escudo no cabeçalho: um mapa nacional com as zonas da ANAC (aviação, natureza, militares e NOTAM), as interdições temporárias que a AAN publica e as capitanias. Um toque diz o que há nesse ponto, o que se tem de pedir, a quem e até que altura, com o formulário ou a plataforma do pedido. Nas áreas protegidas, diz se o ICNF (ou o IFCN, na Madeira) pode autorizar o voo e para que fins, e mostra em terra a margem que conta para cada capitania. O preflight avisa do que a missão toca. É uma cópia, com a hora à vista: confirme na ANAC e nos NOTAM antes do voo.
- **Acções de segurança**: o que a aeronave faz no fim da missão e quando perde o sinal.
- A exportação dá um KMZ por voo, agrupados por base. Todos os ficheiros estão em [Exportações](#exportações).

### 6. Dia de voo

- **Operação do dia**: os voos por ordem, o seguinte, o tempo e a distância de cada um, e quais estão feitos.
- **Checklist de campo**, por fases, com o registo de voos e uma folha por base para imprimir (coordenadas, código QR, voos, baterias).
- **Relatório de missão** para imprimir, com o mapa, os parâmetros e os voos.

O projecto fica guardado no browser e num ficheiro `.json`. Os módulos da aplicação e o relevo já visto ficam no browser, por isso uma missão planeada abre no campo sem rede; os mapas base não.

### Teclas

| Tecla | A desenhar | Vértice seleccionado | Em qualquer altura |
| --- | --- | --- | --- |
| <kbd>0–9</kbd> | Distância do lado (m), raio ou profundidade | | |
| <kbd>Tab</kbd> | Troca entre a distância e o azimute | | |
| <kbd>Enter</kbd> | Põe o vértice; sem nada escrito, acaba | Passa às coordenadas | |
| <kbd>Shift</kbd> | Ângulos de 45° | Com as setas, 10 m | |
| <kbd>Alt</kbd> | Solta o cursor | Solta o cursor, ao arrastar | |
| Setas | | Movem-no 1 m | Numa pega da área, movem 1 m ou rodam 1° |
| <kbd>Backspace</kbd> | Apaga o que escreveu e, depois, o último vértice | | |
| <kbd>Delete</kbd> | Como o <kbd>Backspace</kbd> | Remove-o | |
| <kbd>Ctrl+Z</kbd> | Remove o último vértice | | Desfaz a última edição |
| <kbd>Ctrl+Y</kbd>, <kbd>Ctrl+Shift+Z</kbd> | | | Refaz |
| <kbd>Esc</kbd> | Cancela | Larga-o | Fecha a gaveta ou a janela aberta |

---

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
| JSON do projecto | Estado completo do planeador; documentado pelo [esquema JSON](public/schema/project-v3.schema.json) publicado (`$schema` no ficheiro) | Arquivo, partilha |
| JSON de modelos de missão | Configurações com nome (sem nada do local), do cartão da aeronave de cada modo | Repetir uma configuração noutro local ou noutro computador |
| Checklist JSON / impressão | Registo de campo | Diário de operações |
| Relatório de missão (impressão) | Identificação, mapa com a operação e a legenda, parâmetros, voos por base (uma linha por base; as fichas de campo inteiras num botão por baixo), GCPs, pontos de inspecção, segurança, preflight, reprodutibilidade, assinaturas | Pasta de campo / anexos |

## Limitações e notas

### Ainda por voar ou por testar

- **Zonas de exclusão e contornos.** Nenhuma rota à volta de uma zona a não sobrevoar, dentro ou fora da área, nas linhas ou na ida e volta da base, foi voada ou aberta no Pilot 2.
- **Magnetómetro, Matrice 400 e Zenmuse L3.** Nenhum voou uma rota exportada por esta aplicação, incluindo o voo de calibração à parte. O KMZ do magnetómetro reproduz a estrutura de uma rota voada num M300 RTK em Dezembro de 2026, planeada noutro programa; as regras das linhas de controlo seguem o programa de processamento mas não foram testadas em dados reais; os valores do Matrice 400 com o magnetómetro (a H30 declarada no lugar dele) são uma hipótese. Os KMZ da P1 e do L3 no M400 reproduzem os valores de rotas do Pilot 2, mas não foram importados num comando.
- **Modo circular e espiral em vídeo.** As ligações em curva contínua entre círculos e entre anéis são o mesmo mecanismo, por confirmar na aeronave. A estimativa de tempo do modo circular cobra duas viragens por ligação e não está calibrada.
- **Enums dos payloads do M300** (P1 `50/1`, Mapper+ `65535/0`): fora da tabela de produtos do Cloud API da DJI e ainda por confirmar num comando; a alternativa está nas [notas DJI Pilot 2](#notas-dji-pilot-2).
- **Distância entre waypoints.** A rota mantém os waypoints seguidos a mais de 2 m, porque a documentação da DJI diz que a aeronave salta um ponto mais perto; nenhum voo o pôs à prova.
- **Toque e leitores de ecrã.** As ferramentas de desenho e de edição só foram testadas num browser de secretária, com o toque simulado: nunca num tablet ou telemóvel real, nem com um leitor de ecrã.

### O que a aplicação não controla

- **Um regresso a meio do voo** (sinal perdido, bateria baixa ou botão de regresso) é decidido pela aeronave: vai a direito, à altura de regresso, e pode passar por cima de uma zona a não sobrevoar. O mesmo vale para retomar uma missão a meio.
- **O que não marcou.** A aplicação só conhece as zonas que desenhar ou importar, e «Propor bases» não olha para elas: uma base proposta perto de mais de uma zona bloqueia a exportação até a mudar de sítio.
- **O ponto real de descolagem.** As alturas e os contornos contam da base marcada. Se descolar de outro sítio, a aeronave vai a direito até ao primeiro ponto.
- Nos modos **Face, Órbita, Corredor e Circular** a rota não contorna zonas: uma rota que atravessa uma zona a não sobrevoar fica bloqueada. A ida e a volta da base, a direito, dão um aviso quando cruzam uma zona ou passam a menos da distância pedida.

### Limites do modelo

- Alturas em modo `relativeToStartPoint`; a referência é a base marcada quando está sobre relevo carregado, senão a cota mínima do relevo debaixo da rota (nunca o 1.º waypoint). No modo Face o afastamento só é verificado com um DSM local: os tiles globais não têm resolução à escala de uma face.
- O tempo de voo é uma estimativa (faixas, ligações, custo de viragem, deslocação); valide-o contra a autonomia real da aeronave. Os registos dos voos de Setembro de 2026 são a entrada da calibração, ainda por aplicar.
- As células do mosaico e as células por bateria são recortadas pela área. Uma linha que caia sobre a aresta de uma célula é voada 0,6 m para um dos lados, numa só célula.
- O mapeamento de corredor é apenas nadir. A faixa desenhada no mapa mostra a largura pedida, não a efectivamente coberta, que é menor onde uma passagem teve de ser partida. O espaçamento fica cerca de 0,6% acima do pedido, pelo que a sobreposição lateral efectiva fica marginalmente abaixo do valor definido (69,8% para 70% pedidos).
- Com o magnetómetro acima de 10 m/s o preflight avisa: o sensor só foi voado a essa velocidade.
- Com o magnetómetro, a divisão por «Quadrícula» e uma grelha importada deixam cada voo sozinho, sem linhas nem cruzamentos em comum com os outros: não há como acertar o nível entre voos. Por «Bateria» ou «Blocos personalizados», com linhas de controlo, ficam ligados.
- A linha de optimização de elevação que o Pilot 2 acrescenta às rotas do L3 não é incluída.
- A colocação de GCPs é uma heurística geométrica; não modela a geometria das imagens.
- O planeamento precisa de rede (mapas base, CAOP, MDT global); ver em [Dia de voo](#6-dia-de-voo) o que funciona sem ela.

## Estado da validação

**Exportação verificada contra a especificação WPML, contra 81 KMZ reais escritos pelo DJI Pilot 2 e por testes automáticos; o primeiro voo real (M3E, Setembro de 2026) está feito e a calibração contra os registos de voo está pendente.**

Duas suites correm em cada push no CI (`npm test`): a `smoke-test.mjs` cobre a matemática de planeamento e a estrutura dos ficheiros exportados, e a `smoke-test-io.mjs` cobre a fronteira dos ficheiros — os leitores de KML/GeoJSON, WPML e GeoTIFF, incluindo entradas malformadas, com uma ida e volta que exporta uma missão e a volta a importar. Uma terceira camada, `npm run test:e2e`, conduz a build de produção em Chromium headless como um operador faria — importa um polígono e um MDT sintético, liga dupla grelha, terrain follow e blocos por bateria, exporta o KMZ — e mede o ficheiro exportado: folga ao solo ao longo de toda a rota, grupos de disparo, um KMZ por bloco. Uma quarta camada, `npm run test:unit`, tem os testes unitários por propriedades (Vitest + fast-check).

Cada `template.kml` e `waylines.wpml` gerado — uma matriz de 302 casos modos × aeronaves × payloads, os ficheiros dourados e cada KMZ que os E2E exportam — é validado contra um dicionário construído a partir da documentação WPML da DJI (`tests/lib/wpml-conformidade.mjs`). Ao todo, 1000+ asserções; o que elas não cobrem está no protocolo manual [docs/QA_MANUAL.md](docs/QA_MANUAL.md), corrido por release — a passagem da versão corrente está ainda por fazer.

O primeiro voo mostrou duas coisas que nenhum teste apanhava: o Pilot 2 tira o progresso e o tempo em falta de `wpml:distance` e `wpml:duration`, que o exportador passou a escrever, e a grelha com foto por waypoint parava em cada ponto, razão pela qual as grelhas passam agora sem parar pelas fotos por omissão. Um segundo voo (M4T, Outubro de 2026, disparo por distância) fotografou só nos waypoints — os cantos das faixas: os grupos de disparo por intervalo saíam com `actionGroupMode` `parallel`, que a especificação não define (só existe `sequence`), e nunca tinham voado; corrigido, **ainda por voar — conte as fotos no primeiro voo**. Os enums do M3E voaram num comando real; os do M300 vêm de ficheiros reais do Pilot 2, estão fora da tabela de produtos do Cloud API da DJI e ainda não foram importados num comando; os do M4T foram aceites e voados num comando real — ver as notas abaixo.

**Estado dos perfis:** todos os perfis de câmara (M3E, M4T grande-angular e térmica, P1) e o Mapper+ usam valores publicados nas fichas técnicas. A grande-angular do M4T (1/1.3", 24 mm eq., focal real 6,72 mm, 4032×3024 no modo 12 MP que a aeronave escreve por omissão) e a térmica (VOx 640×512, 12 µm, focal 12 mm, DFOV 45°) estão confirmadas contra o EXIF de fotografias originais da aeronave (firmware 10.00.21.17); o GSD térmico é calculado sobre o detector físico e não sobre o R-JPEG 1280×1024 de super-resolução. Para fotografias de 48 MP use o sensor custom com 8064 px (o GSD passa a metade).

## Notas DJI Pilot 2

Os enums WPML embarcados são `M3E = 77/66`, `M4T = 99/1/89`, `M300 RTK + P1 = 60/50/1` e `M300 + Mapper+ = 60/65535`. Os dois valores de payload do M300 vieram de 81 KMZ reais exportados pelo DJI Pilot 2 num M300 RTK (2023-2026), que escrevem `65535/0` nos payloads PSDK de terceiros — e não o `65534` da documentação da DJI de 2024 — e `50/1` no P1. Esses ficheiros declaram também o namespace `wpmz/1.0.3`, e os ficheiros reais do Matrice 4 `wpmz/1.0.6`, enquanto nós escrevemos `1.0.2` — o dos exemplos da DJI e o único que voou (M3E e M4T). Se o Pilot 2 rejeitar uma importação, o namespace é a primeira coisa a experimentar: no painel, ao lado das acções de segurança, **Versão do WPML** passa os dois ficheiros a `1.0.3` (o que o Pilot 2 escreve num M300) ou a `1.0.6` (o que escreve no Matrice 4), guardada no projecto e a mesma em todos os modos. Muda só o atributo do namespace — os ficheiros continuam com os elementos da `1.0.2` — e o preflight lembra-o enquanto a versão não for a `1.0.2`; registe o resultado em `docs/VALIDACAO.md` (secção 5.3). Os enums do M3E (`77/66`) foram **confirmados em voo** em Setembro de 2026 (Pilot 2 9.2.0.26, firmware 02.01.0322); os do M4T seguem a documentação da DJI e **foram aceites e voados num comando real em Outubro de 2026** — se o Pilot 2 rejeitar uma importação, ajuste em `src/data/drones.js` (ou na UI, no perfil custom) contra a [referência WPML da Cloud API](https://developer.dji.com/doc/cloud-api-tutorial/en/api-reference/dji-wpml/overview.html). As alturas são relativas ao ponto de descolagem: nas missões com terrain follow, marque a base no local real de descolagem antes de exportar (sem base, o planeador refere-se à cota mínima do relevo debaixo da rota e avisa quando o desnível passa de 10 m); nas fachadas, descole à cota do pé da face.

**Payloads do M300 (limitação conhecida).** A tabela de suporte de produtos do Cloud API da DJI lista para o M300 RTK só a série H20/H30 e diz que os payloads de terceiros não são suportados: nem a P1 nem um payload PSDK como o Mapper+ lá estão, por isso os `50/1` e `65535/0` que escrevemos assentam só no que o próprio Pilot 2 escreve, e nenhum KMZ nosso com eles foi ainda importado num comando (o preflight di-lo nessas duas combinações). Se o Pilot 2 recusar o ficheiro ou não reconhecer o payload, a [secção 5.4 do protocolo de validação](docs/VALIDACAO.md#54-p1-e-mapper-no-m300-enums-fora-da-tabela-do-cloud-api-por-fazer) diz o que experimentar, por ordem e sem mexer no código — namespace `1.0.3`, o suporte real, depois `50/0` ou `65534/0` pelo payload personalizado — e, como recurso para o dia de campo, planear a missão no comando a partir do KML da área.

O suporte do payload (`payloadPositionIndex`, o gimbalindex da DJI) escolhe-se no painel quando a aeronave tem mais do que um: no M300 RTK e na aeronave própria, **Posição do payload** oferece inferior esquerdo (0), inferior direito (1) e superior (2), esquerda e direita olhando para o nariz (o 7 é a câmara FPV e nunca aparece). Fica no projecto, aparece no relatório e na checklist ao lado da aeronave, e vai para o payloadInfo e para cada acção de câmara e de gimbal, nos dois ficheiros (e para o `payloadParam` do template, quando o payload nomeia a lente); **tem de ser o suporte onde o payload está montado**, senão as acções vão para um suporte vazio. As aeronaves integradas (M3E, M4T) escrevem sempre 0. Em que suporte vão a nossa P1 e o Mapper+, e se o Pilot 2 dirige ao payload certo as acções de uma posição diferente de 0, está por verificar no campo (`docs/VALIDACAO.md`, secção 5).

Os campos de segurança da missão são escritos a partir das enumerações WPML e validados na exportação, pelo que um valor fora do intervalo nunca chega ao ficheiro: `finishAction` (`goHome` / `noAction` / `autoLand` / `gotoFirstWaypoint`), `exitOnRCLost` (`executeLostAction` / `goContinue`) e `executeRCLostAction` (`goBack` / `landing` / `hover`). Por omissão regressam a casa (e, na perda de sinal, interrompem e regressam); os três primeiros escolhem-se no painel (**Acções de segurança**, iguais para todos os modos, guardadas no projecto), e o `rthHeightM` é um valor próprio do exportador que o painel não expõe. O `globalRTHHeight` assume o maior valor entre 100 m e o tecto da missão mais 20 m, para o regresso não descer para dentro da área — **confirme-o contra o terreno e os obstáculos do local antes de voar.**

Os parâmetros de viragem seguem o modo em vez de serem fixos: as fachadas e os pontos de inspecção voam troços rectos com paragem em cada waypoint (`useStraightLine` 1), enquanto as órbitas e as missões circulares usam curvatura contínua com `useStraightLine` 0, como a especificação exige para uma trajectória curva verdadeira. As grelhas de área e de corredor param, por omissão, só nos cantos das faixas e passam sem parar pelas fotos, pelos vértices do terreno e pelas dobras das passagens (o «Turns before waypoint. Flies through» do Pilot 2: curvatura contínua com `useStraightLine` 1 e um amortecimento pequeno); **Paragem nos waypoints: Em todos** repõe a paragem em cada ponto.

## Requisitos

- Um browser recente (Chrome ou Edge 111, Firefox 128, Safari 16.4, ou mais recentes). Sem conta, sem chaves de API.
- Para desenvolvimento: Node.js ≥ 22 e npm.
- Internet para mapas base, CAOP e MDT global (um GeoTIFF local serve de fonte de elevação depois de importado).

## Fontes de dados

- **Mapas base:** Esri World Imagery / etiquetas / topográfico, OpenStreetMap.
- **Geologia:** cartas geológicas de Portugal a 1:50 000, 1:200 000, 1:500 000 e 1:1 000 000 e carta da anomalia magnética do sul de Portugal, © LNEG, dos serviços públicos de `sig.lneg.pt`, como camadas semitransparentes para ler a direcção das estruturas e orientar as linhas de um levantamento geofísico. A 1:50 000 só existe onde há folha publicada.
- **Zonas de voo:** ANAC (zonas geográficas UAS), numa cópia datada, ou no ficheiro que se descarrega da ANAC e se abre na aplicação. Interdições temporárias: a lista da página da Autoridade Aeronáutica Nacional (AAN), copiada de hora a hora. Áreas protegidas: os diplomas publicados no Diário da República e na página do IFCN, lidos em 31 de Dezembro de 2026. Capitanias: editais da Autoridade Marítima Nacional; áreas aproximadas, a partir da linha de costa da DGT, dos limites marítimos da DGRM e dos rios © OpenStreetMap contributors.
- **Limites administrativos:** CAOP © Direção-Geral do Território (CC-BY 4.0) — municípios como vectores simplificados, freguesias via WMS da DGT.
- **Elevação global:** tiles Terrarium (Mapzen / AWS Open Data, ~30 m).
- **Elevação de alta resolução:** [Levantamento LiDAR de Portugal continental](https://www.dgterritorio.gov.pt/levantamento-lidar-de-portugal-continental-0) © DGT (CC-BY 4.0) — descarregue o MDT GeoTIFF (50 cm ou 2 m) da sua área no [portal CDD](https://cdd.dgterritorio.gov.pt/) e importe-o; só a janela sobre a área é lida, pelo que ficheiros municipais de vários GB abrem em segundos.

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

## Documentação

### Guia de utilização

[docs/guia/](docs/guia/README.md) é o guia para quem planeia e voa: o percurso de uma missão de área pela ordem dos cartões do painel, o levantamento LiDAR com a Zenmuse L3 ou o YellowScan Mapper+, e o levantamento magnético com o MagDrone R3, do desenho à tabela das linhas.

### Métodos

[docs/METODOS.md](docs/METODOS.md) é a referência para cada número que a aplicação mostra: as fórmulas tal como estão implementadas (pegada, GSD, espaçamento e intervalo, modelo de tempo e bateria, divisão em blocos, seguimento de terreno com Douglas-Peucker vertical, intervalos de disparo, fachada, órbita, corredor, grelha circular, GCPs, alturas e validação WPML), as constantes e tolerâncias numa só tabela, os datums verticais tal como são tratados, o que não é modelado e a calibração prevista para os voos de Setembro de 2026.

### Protocolo de validação de campo

[docs/VALIDACAO.md](docs/VALIDACAO.md) fixa as missões de referência (`docs/validacao/missoes/`, com a previsão do planeador em `esperado.json`), o procedimento por missão, os critérios de aceitação (`tools/lib/criterios.mjs`), a matriz de compatibilidade Pilot 2 / firmware e o round-trip semântico. `tools/relatorio-validacao.mjs` transforma os resultados planeado‑vs‑medido no relatório de validação e falha quando uma grandeza sai da tolerância; `tools/ensaio-seco.mjs` corre a cadeia inteira com voos sintéticos. O primeiro voo (M3E, Setembro de 2026) está registado na matriz de compatibilidade; o relatório planeado-vs-medido fica para os restantes voos.

### Planeado vs medido (validação de campo)

Depois de um voo real, `tools/planeado-vs-medido.mjs` compara o que o planeador previu com o que o voo produziu, a partir do ficheiro de projecto e de qualquer combinação de: fotos (pasta de JPEG lidos por EXIF/XMP, ou CSV do `exiftool -csv -n`), nuvem LiDAR (`.las`, com o CRS do ficheiro) e registo de voo (CSV tipo Airdata). Dá altura AGL, GSD, intervalo entre fotos e sobreposição frontal, espaçamento e sobreposição lateral, contagem de faixas e fotos, fotos dentro da área, duração, densidade de pontos (global e mínima por célula de 10 m) e velocidade, cada uma como planeado / medido / desvio:

```bash
node tools/planeado-vs-medido.mjs --projecto missao-projeto.json --fotos fotos.csv \
  --las nuvem.las --crs EPSG:3763 --log voo.csv --md relatorio.md
```

Corre sobre dados sintéticos na suite de testes; os voos de Setembro de 2026 são a primeira entrada real.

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

Os documentos exportados são comparados com ficheiros de referência em `tests/golden/`, pelo que qualquer alteração ao WPML aparece como diferença revisível. Quando é intencional, regenerar com `npm run test:update-golden` e incluir a diferença no commit. A cada release corre-se além disso o protocolo manual em [docs/QA_MANUAL.md](docs/QA_MANUAL.md) (interface no browser, incluindo verificação em tablet), registando a passagem na tabela do fim. Cada ficheiro gerado é ainda validado contra um dicionário JSON da especificação WPML (`tests/spec/wpml-spec.json`, construído a partir das tabelas das páginas vivas da documentação oficial da DJI, já com o Matrice 4): elementos, enums (os das aeronaves e das câmaras na página de suporte de produtos), intervalos, obrigatórios, suporte por modelo, versão do namespace, ordem dos filhos, coerência template ↔ waylines e empacotamento do KMZ, sobre uma matriz de 302 casos (todos os modos em cada aeronave e payload, posições do payload 1 e 2, namespaces 1.0.3 e 1.0.6) e os ficheiros dourados; cada desvio das tabelas está listado com a sua prova em `tests/lib/wpml-conformidade.mjs`.

## Publicação

Pushes a `main` constroem e publicam automaticamente no GitHub Pages via [.github/workflows/deploy.yml](.github/workflows/deploy.yml). O `base` do Vite aponta ao nome do repositório.

## Contribuir

Ver [CONTRIBUTING.md](CONTRIBUTING.md): ciclo de desenvolvimento, o que cada camada de testes garante, convenções e processo de release. As releases levam um SBOM CycloneDX e uma atestação de proveniência SLSA (`gh attestation verify <ficheiro> --repo PedroMMGoncalves/dji-mission-planner`).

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
> mission planner for DJI Pilot 2* (v2.1.0) [Software]. Zenodo.
> https://doi.org/10.5281/zenodo.22238440

```bibtex
@software{goncalves_dji_mission_planner,
  author  = {Gon\c{c}alves, Pedro},
  title   = {dji-mission-planner: browser-based drone mapping mission planner for DJI Pilot 2},
  year    = {2026},
  version = {2.1.0},
  doi     = {10.5281/zenodo.22238440},
  url     = {https://doi.org/10.5281/zenodo.22238440}
}
```

## Licença

[GPL-3.0](LICENSE)
