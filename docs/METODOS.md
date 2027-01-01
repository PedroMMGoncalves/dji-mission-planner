# Métodos: fórmulas, hipóteses, tolerâncias e limites

Este documento descreve o que o planeador calcula e como, com as
fórmulas tal como estão implementadas, as constantes e os limiares que as
governam, as hipóteses em que assentam e o que fica deliberadamente por
modelar. É o documento que um revisor deve ler antes de confiar num
número da interface. Cada secção indica o módulo onde a fórmula vive; as
constantes citadas são as do código na data desta versão (ver
`CHANGELOG.md`), e as da secção 15.1 verificam-se por um teste.

Convenções gerais:

- Coordenadas em WGS84 (EPSG:4326), `[longitude, latitude]` em graus.
  Distâncias em metros, tempos em segundos, ângulos em graus.
- Um "anel" é um polígono aberto (o último vértice não repete o primeiro).
- Azimutes medidos no sentido horário a partir do Norte: 0° = faixas
  Norte–Sul, 90° = faixas Este–Oeste.
- Alturas exportadas são relativas ao ponto de descolagem (secção 12).

## 1. Referencial métrico e geodesia

Não há projecção cartográfica. Coexistem dois modelos (`src/utils/units.js`,
`src/utils/geo/`):

- funções esféricas do Turf (`distance`, `bearing`, `area`, `buffer`,
  `transformRotate`, `destination`, `along`), sobre uma esfera de raio
  6371008,8 m, para medir e rodar;
- uma conversão local grau ↔ metro (equirectangular) para construir
  rectângulos, grelhas, mosaicos, desvios e o referencial plano da direcção
  óptima, sobre a **mesma** esfera:

```
M_PER_DEG_LAT = 2π · 6371008,8 / 360 = 111194,93 m/grau
metersPerDegLon(lat) = M_PER_DEG_LAT · cos(lat)
```

O coseno é avaliado uma vez por chamada, numa latitude de referência
(centro da área, média dos vértices ou primeiro vértice, consoante o
módulo). Hipótese declarada em `units.js`: à escala de um levantamento
(poucos km) o erro face à geodésica fica muito abaixo da resolução de
qualquer MDT usado aqui. Até Outubro de 2026 as constantes eram 110574 (o
grau de meridiano no equador, −0,4 % a 37–42° N) e `111320·cos(lat)`, e o
rectângulo da âncora e a grelha de réplicas eram construídos nesse
referencial e depois rodados com o `transformRotate` esférico: um pedido de
500 × 500 m saía 498,7 × 504,1 m e os quadrados do mosaico 500,7 × 502,0
(M2-G8 da revisão da matemática). Agora a conversão é a da esfera com que
o Turf mede todas as distâncias da app, e o rectângulo e a grelha rodam em
metros no referencial local (`rotatedRect`): o que se pede mede-se nas
estatísticas. Face ao elipsóide WGS84, a 32–42° N a esfera erra ≤ 0,25 %
no paralelo e ≤ 0,2 % no meridiano — o erro do próprio Turf em tudo o que
a app mede. A rotação das faixas usa `transformRotate` (esférica)
mas o passo em latitude entre faixas sai de uma escala linear da altura da
caixa envolvente (`latStep = Δlat · spacing / heightM`), uma hipótese de
linearidade local.

As medidas de um desenho por acabar (`mission/drawMeasure.js`) são as do Turf:
`distance` e `bearing` para o rótulo de cada lado, `destination` para o vértice de
uma distância e de um azimute escritos (inversas uma da outra, a menos de 1 mm até
`DRAFT_SIDE_MAX_M`) e `area` para a área, a mesma do cartão. Face às coordenadas
PT-TM06 que se lêem ao lado (elipsóide projectado), em Portugal continental uma
distância escrita dá 0,09 a 0,20 % a menos para norte e 0,23 a 0,29 % a mais para
leste (5000 m para norte são cerca de 4991 m); o ecrã e a ajuda dizem-no. Com os ângulos presos,
o azimute é o do lado anterior mais o múltiplo de `DRAFT_SNAP_DEG` mais próximo (do
norte, no primeiro lado) e o comprimento a projecção do cursor nesse lado. O círculo
à volta de cada base tem de raio o alcance visual da aeronave menos o raio da zona,
a conta do preflight, e a distância à base mais próxima avisa com mais de
`OUT_OF_SIGHT_TOL_M` acima dele. Numa zona de exclusão as medidas são as do anel que se
grava, antes de cortado pelo contorno da área: o do círculo é um polígono de
`ZONE_CIRCLE_VERTICES` lados por fora do raio pedido, e o da faixa a linha alargada de
metade da largura para cada lado, com as pontas redondas.

Os mesmos rótulos, campos e ângulos servem os desenhos por vértices de todos os modos: a
área, as zonas, o eixo do corredor e o pé da face (`DRAFT_SHAPES`). Numa linha a barra dá o
comprimento, sem área.

**Rectângulo pela linha de base** (`mission/rectFromBaseline.js`). Dois pontos dão um lado e a
profundidade é a distância do cursor à recta que passa por eles; o sinal é o lado em que o
cursor está. Uma profundidade escrita fica do lado do cursor ou, com ele fora do mapa, do
último em que esteve; se ainda não esteve em nenhum, à direita de quem vai do primeiro ponto
para o segundo. O que se guarda é a âncora de sempre (centro, comprimento, largura e
orientação): o meio da linha de base fica no meio dos dois pontos, e o centro a meia
profundidade dele, no referencial local à latitude do centro. O comprimento e a orientação
são os lidos ao desenhar, a 0,01 m e 0,01°, se os cantos ficarem a menos de `RECT_FIT_M` dos
pontos (`RECT_FIT_FRAC` do lado maior, num rectângulo com mais de 200 m); senão são os do
referencial do centro, com até cinco casas na orientação. Nenhum lado tem menos de
`RECT_MIN_SIDE_M`. A grelha de blocos volta a 1 × 1, para a área ser a que se desenhou.

**Coordenadas escritas** (`mission/coordinates.js`). Um vértice escreve-se em
PT-TM06/ETRS89 (EPSG:3763, a mesma definição da importação) ou em graus WGS84; entre os
dois não há mudança de datum, como na importação (secção 13). O PT-TM06 só se aceita na
caixa do continente (`PT_TM06_LON_DEG`, `PT_TM06_LAT_DEG`), porque longe do meridiano
central a projecção devolve um valor sem sentido. Os textos têm 2 casas em metros e 7 em
graus (cerca de 1 cm), e a coordenada em que não se mexeu fica a que estava, sem o
arredondamento. Recusa-se um ponto a menos de `SAME_POINT_M` de um vértice vizinho, ou a mais de
`DRAFT_SIDE_MAX_M` dele (longitude e latitude trocadas). O lado que chega a um vértice
escreve-se com o `destination` acima, a partir do vértice anterior, e só move este.

**Área sem tamanho** (`mission/areaSize.js`). Recusa-se uma área com menos de `AREA_MIN_M2`,
ou com uma largura média abaixo de `AREA_MIN_WIDTH_M`: duas vezes a área pelo perímetro, que
numa tira comprida é a largura dela e num quadrado metade do lado. Vale ao concluir o desenho,
ao mexer ou tirar um vértice e ao importar; num projecto gravado com uma assim o plano é o
erro `small-area`, que bloqueia a exportação. Num contorno que se cruza mede-se o contorno
convexo à volta dele, porque as partes se descontam na área.

**Prender a vértices e lados** (`mission/vertexSnap.js`). A distância é a do ecrã
(`VERTEX_SNAP_PX`): vale o vértice mais próximo e, sem nenhum, o ponto mais próximo de um
lado. As referências são a área, as zonas e as partes ou células à vista. Um vértice que
se arrasta não se prende ao próprio anel, nem um da área a uma zona: dava uma forma
recusada. A distância e o azimute escritos, e os ângulos de 45°, mandam mais. A régua usa a
mesma prisão e as mesmas contas (`distance`, `bearing`) e não toca no projecto.

**Camadas de referência** (`utils/importReference.js`, `mission/referenceLayer.js`). Um
ficheiro que só se vê e a que se prende: os contornos (também os furos), as linhas, os
percursos `gx:Track` e os pontos, tal como lá estão. Tudo se prende aos vértices, aos lados e
aos pontos das camadas à vista, também um vértice da área. Os sistemas de coordenadas são os da
importação (secção 13), mas só se perguntam quando há valores que não cabem em graus: uma extensão
acima de `MAX_SPAN_DEG` é normal numa rede de caminhos. A prisão usa os vértices do ficheiro, sem
simplificação; só o traço no mapa se simplifica, pelo Leaflet, conforme o zoom. Para não projectar
dezenas de milhares de vértices a cada movimento do rato, cada linha parte-se em troços de
`REFERENCE_CHUNK_VERTICES` lados, com o vértice comum nos dois, e só se vêem os que têm a caixa
junto do cursor: o resultado é o de os ver todos. O limite é `REFERENCE_VERTICES_LIMIT` para todas
as camadas juntas e `REFERENCE_FILE_MB` por ficheiro. Nenhum cálculo, exportação ou verificação as
lê, e o projecto não as guarda nem ao nome delas: ao contrário do relevo, a falta de uma não muda
nada no plano.

## 2. Sensor: pegada, GSD, espaçamento, intervalo, densidade LiDAR

Módulo `src/utils/geo/sensor.js`. Modelo pin-hole, câmara a nadir, solo plano e
horizontal exactamente à altura `H` (AGL). Sem distorção, sem relevo
dentro da imagem, sem atitude.

```
across = H · sensorWidth  / focalLength          pegada transversal (m)
along  = H · sensorHeight / focalLength          pegada longitudinal (m)
LiDAR: across = 2 · H · tan(FOV/2); along = null
```

GSD ao centro do quadro, em cm/píxel, com o alcance inclinado quando o
gimbal é oblíquo:

```
slant = H / sin(min(90°, |pitch|))
GSD   = sensorWidth · slant · 100 / (focalLength · imageWidth)
```

Abaixo de 20° de |pitch| o GSD deixa de ter sentido (quase-horizonte) e a
interface mostra n/a. A −60° o GSD é ~15 % pior do que a nadir.

Espaçamento entre linhas e intervalo de disparo, definidos como fracção da
pegada **nadir** mesmo com gimbal oblíquo (decisão deliberada: a pegada
oblíqua no solo é maior, pelo que a sobreposição real fica sempre ≥ à
pedida, erro conservador):

```
spacing  = across · (1 − sideOverlap/100)      (modo manual: max(1 m, valor))
interval = along  · (1 − frontOverlap/100)     distância entre fotos (m)
```

Intervalo manual (`src/mission/triggerInterval.js`): com «Intervalo de
disparo manual», o piloto escreve metros (disparo por distância ou por
waypoint, 0,5 a 1000 m, por defeito à décima, o valor do ficheiro) ou
segundos (por tempo, 0,1 a 60 s; `interval = segundos · v`). O intervalo
efectivo entra em tudo o que usa `interval` (plano, fotos no mapa e no 3D,
contagem, avisos, incerteza da sobreposição), e a sobreposição frontal
passa a resultar dele: `100 · (1 − interval / along)`, mostrada no painel
(âmbar abaixo de 60 %). A especificação só pede `actionTriggerParam > 0`;
o mapeamento do Pilot 2 não guarda o valor, só o tipo de disparo, mas as
rotas de waypoints guardam. A sobreposição lateral não entra no intervalo
(é o espaçamento), e a velocidade só entra na conversão para segundos e no
aviso do obturador.

Lente (`lensOf`, `src/data/drones.js`): a P1 aceita as DJI DL de 24, 35 e 50 mm (ficha
da P1), e a montada guarda-se no projecto (`payloadTuning.P1.lensMm`; sem ela, 35 mm, a de
todos os projectos anteriores). `focalLength` segue-a em toda a parte: a 80 m, 1,46, 1,00 e
0,70 cm/px (a ficha dá `H/55`, `H/80` e `H/114`). O KMZ não leva a lente: nem o
`payloadParam` nem o arranque das rotas do Pilot 2 que temos a trazem, e os ficheiros das três
diferem só nas linhas, no intervalo e nas contas que saem deles. Se o `payloadSubEnumValue` 1
dos ficheiros reais depende da lente não se sabe (docs/VALIDACAO.md).

Com a dupla grelha e a passagem nadir extra, duas das três passagens são oblíquas: mostram-se
o GSD da nadir, que decide o ortomosaico e o GSD do cartão, e o das oblíquas. O espaço no cartão
não se estima: nem o catálogo nem a ficha da P1 têm o tamanho por ficheiro.

Limite da câmara (`src/mission/photoPace.js`): entre duas fotos passa pelo menos
`minTriggerS` (0,7 s na P1, 2 s na térmica). Se o plano pede mais, baixa-se a velocidade
(`cameraSpeed`):

```
pedido = os metros entre fotos que se querem
v      = min(v escrita, max(v mínima, pedido / minTriggerS))   (à décima, por defeito)
```

Por tempo, `minTriggerS` arredonda-se antes por excesso à décima, porque o ficheiro leva os
segundos à décima por defeito. A velocidade escrita guarda-se como está; `v` é a que vai
para o KMZ e para os tempos, as baterias, as fotos, o arrastamento, o relatório, as fichas e
os registos. O painel e uma nota do preflight dizem as duas. A P1 a 50 m, 85/70 e 15 m/s
pede uma foto a cada 0,34 s: voa a 7,2 m/s. Vale para o disparo por distância e por tempo, e
para a foto por ponto sem paragem (área, corredor, circular e órbita, `modePace.js`). A
aeronave que pára em cada foto tem o tempo que for preciso: sem limite, sem aviso e sem
arrastamento.

Fica fora do alcance da câmara o plano que nem à velocidade mínima (1 m/s) ela acompanha, e o
da câmara «Personalizada», que não declara intervalo (contam-se 0,7 s, sem mexer na
velocidade). Aí mostra-se o que se obtém:

```
passo   = max(passo do ficheiro, minTriggerS · v)
frontal = 1 − passo / along
```

A sobreposição, o intervalo, o número de fotos e os pontos no mapa são os do `passo`,
marcados «limite da câmara», e o aviso diz o que mudar. Na foto por ponto saem
`n · pedido / passo` fotos.

Na foto por waypoint, uma linha curta com uma zona a não sobrevoar em cada ponta não deixa as
fotografias passarem das pontas, e o passo dela fica abaixo de `minTriggerS · v`. A velocidade
do voo não baixa por causa dela: o preflight avisa, com quantas linhas são e o tempo entre
fotografias (`tightPhotoLines`, medido nos waypoints do plano).

Os voos feitos reconhecem-se pela forma do bloco, pelas linhas e pela altura, e não pela
velocidade. Uma velocidade mais baixa só os desliga se mudar a divisão por baterias: o registo
fica em «Operação do dia», e o painel avisa.

O número de fotos conta-se na rota de cada ficheiro: por grupo de disparo,
`floor(comprimento / passo) + 1`, com o comprimento 3D quando há seguimento de terreno.
Em planta e com o passo por arredondar saíam até 7 % a menos. A distância que o Pilot 2
mede no disparo (3D ou em planta) está por confirmar (docs/VALIDACAO.md).

Incerteza propagada (`src/mission/uncertainty.js`): as grandezas acima
são apresentadas também como intervalos [pior, melhor], por propagação de
intervalos (sem hipótese de distribuição; todas as funções são monótonas
no domínio). Entradas: o erro de posicionamento da aeronave (fichas DJI,
precisão em pairagem: GNSS ±0,5 m vertical / ±1,5 m horizontal; RTK
1–1,5 cm + 1 ppm, aqui ±0,03 / ±0,02 m; caixa "RTK activo") e o relevo
dentro da área relativo à referência (amostrado no relevo carregado até
400 waypoints) ou, com seguimento de terreno, a tolerância. Com o relevo carregado
mede-se a altura ao longo das linhas como se voam (`aglAlongLines`, com o passo da folga
ao solo), e só se lhe junta σv: o seguimento sobe com o terreno mais alto da faixa, e a
altura sobre o ponto mais baixo passa `H + tol`:

```
AGL  ∈ [min − σv,  max + σv]      ao longo das linhas        (com relevo)
AGL  ∈ [H − subida_max − σv,  H + descida_max + σv]      (sem altura medida, sem seguimento)
AGL  ∈ [H − tol − σv,  H + tol + σv]                      (sem altura medida, com seguimento)
GSD, pegada: avaliados nos dois extremos de AGL
frontal_pior = 1 − (interval + σh) / along(AGL_min);  melhor com (interval − σh) e AGL_max
lateral_pior = 1 − (spacing  + σh) / across(AGL_min); idem
```

Abaixo de 60 % frontal ou 50 % lateral no pior caso o preflight avisa.
Arrastamento por movimento: `blur = v · t_exp`, apresentado a 1/1000 s e
1/500 s em cm e em píxeis do GSD nominal; acima de 1 px a 1/500 s o
preflight avisa, na área, no corredor, no circular e na órbita. Na face, e onde a
aeronave pára em cada foto, não há arrastamento. O erro em voo é maior do que em pairagem; os valores
ficam para calibrar com os logs (secção 16).

Densidade LiDAR (pontos/m²), com a PRR de retorno único como valor
conservador:

```
single  = PRR / (v · across)     uma só passagem
mean    = single · Σ (faixa_i ∩ área) / área   média na área: as faixas que passam em cada
                                 ponto, somadas as linhas todas
minimum = k · single · Σ min(m, L)   o pior sítio entre linhas (ver abaixo)
overlap = 2 · single             banda de duas passagens (só coincide
                                 com a média a 50 % de sobreposição)
Σ sobre as grelhas voadas: 1; 2 em dupla grelha; 3 com a passagem nadir
m = floor((across + min(1 m, 0,75 % · across)) / spacing)   faixas de uma grelha que
                                 passam em todo o lado
```

A média mede-se no plano (`sweptByPlan`, `src/mission/lidarDensity.js`): em 400 cortes por grelha,
perpendiculares às linhas, soma-se a parte de cada faixa que cai dentro da área, sem zonas a não
sobrevoar nem células desligadas, e divide-se pela área. Uma linha só conta no troço que grava: na L3
com calibração do IMU, sem o prolongamento. Longe da orla dá a conhecida `n · PRR / (v · spacing)`;
junto dela passam menos faixas, o que quase não pesa numa área grande (1 % em 2500 × 1500 m, 5 % em
900 × 600 m) e pesa muito numa tira. L3 linear, 350 kHz, 80 m, 10 m/s e 50 %, em pts/m²; o real é uma
contagem à parte, célula a célula:

| Área | Até Dezembro de 2026 | Agora | Real |
| --- | --- | --- | --- |
| 900 × 60 m, uma linha | 521 | 261 | 261 |
| 900 × 60 m, linhas a 45° do lado maior | 521 | 304 | 303 |
| 900 × 134 m | 521 | 391 | 391 |
| 900 × 200 m | 521 | 436 | 438 |
| L com um braço de 1300 × 60 m | 521 | 398 | 398 |
| 900 × 600 m | 521 | 494 | 494 |
| 2500 × 1500 m | 521 | 517 | 517 |

`L` são as linhas lado a lado onde são menos. Num corte mais estreito do que a faixa não há chão longe
da orla, e contam-se as faixas que o varrem todo. Os bicos onde a área acaba, com uma só linha em
qualquer missão de viés, não contam até 5 % da área (`FEWEST_LINES_FRAC`). No corredor
(`corridorDensity`) a média é a das passagens voadas, cada uma com a parte da faixa que cai na largura
pedida, e a mínima conta as tiras junto da berma. Com 5 % ou mais da área por varrer
(`EDGE_LEFT_WARN_FRAC`) não há mínima, e a razão dada é a orla (`minimumWhy: 'edge'`).

A ficha do Mapper+ (09/2025, página 3) dá `single` ao inteiro: 680, 425 e 340 pts/m² a 50, 80 e 100 m
e 5 m/s, metade a 10 m/s e um quarto a 20 m/s. Conta 240 000 disparos/s com um retorno; os 720 000
pontos/s da mesma ficha são o máximo teórico, com os três ecos.

**A mínima** é a do sítio com menos pontos no interior da área: entre duas linhas vizinhas,
longe da orla. Junto do contorno e para lá da primeira e da última linha passam menos faixas, e a
densidade é mais baixa do que a mínima. `m` é 1 até 50 % de sobreposição lateral, 2 a partir daí e 3
a partir de 67 %. A tolerância é o metro da cobertura (`GAP_MIN_WIDTH_M`), sem a qual 3 cm de erro
na altura tiravam uma passagem a uma missão a 50 %, mas nunca mais de 0,75 % da faixa
(`SWEEP_TOL_FRAC`): só com o metro, a 10 m de altura contavam-se duas faixas desde 47 %. `k` é a parte de `single` que fica no pior
sítio, porque o varrimento não espalha os pontos por igual (`acquisition.minimumShare`,
`src/data/drones.js`):

| L3 | 100 kHz | 350 kHz | 1000 kHz | 2000 kHz |
| --- | --- | --- | --- | --- |
| Linear | 0,73 | 0,80 | 0,82 | 0,82 |
| Estrela | 0,57 | 0,64 | 0,66 | 0,70 |
| Não repetitivo | 0,41 | 0,41 | 0,42 | 0,43 |

Vem das curvas do manual da Zenmuse L3 (página 7: densidade média, e mínima por modo de varrimento,
com 20 % de sobreposição e 15 m/s), lidas do desenho vectorial do PDF. A 20 % há uma só faixa no
meio de cada uma, e `k` é a mínima da DJI a dividir por `single`: o menor valor de cada curva,
arredondado para baixo. A média da DJI é a nossa, a 1 %. A mínima não fica acima da curva: até 6 %
abaixo no linear, 9 % no não repetitivo e 18 % na estrela, onde `k` desce com a altura e se usa o
valor mais baixo (`tests/unit/densidade-minima.test.mjs`).

A outras sobreposições a DJI não publica nada, e `m · k` é uma hipótese. Acima de 20 % as linhas estão
mais perto, e o chão de uma só faixa fica mais perto do centro dela, dentro da parte que a curva já
mede. A partir de 50 % soma-se `k` por cada faixa certa. **É uma estimativa, e não um limite
garantido.** Simulados varrimentos a duas dimensões que cabem nas curvas da DJI (pontos espalhados num
disco ou numa elipse, que rareiam na borda), o pior sítio ficou, em relação a `m · k`:

| Sobreposição lateral | Pior sítio simulado / estimado |
| --- | --- |
| 20 a 49 % | 1 ou mais: o valor é prudente |
| 50 % exactos | 0,69 a 0,87 |
| 55 a 60 % | 0,94 ou mais |
| 67 % ou mais | 0,88 a 0,97 |

Aos 50 % exactos o pior sítio está nas bordas das duas faixas, que é onde estes desenhos têm menos
pontos; com 55 % cada sítio fica mais dentro delas. Mantém-se a conta de duas faixas a 50 % porque a
DJI não publica o desenho, e quem precisa de garantir a mínima voa com 55 % ou mais. O teste fixa
os limites dos discos e do quadrado (`tests/unit/densidade-minima.test.mjs`). Abaixo de 20 % o chão de
uma só faixa chega à borda, onde a densidade não se conhece: não se dá valor.
Por ser um limite por baixo, `minimum` salta para o dobro aos 50 %: logo abaixo há uma tira onde a
segunda faixa pode não chegar.

Com o relevo carregado mostra-se o intervalo entre a faixa mais estreita e a mais larga, incluindo as
larguras em que `m` muda (`lidarDensityOverTerrain`). Uma missão a 50 % que sobe e desce com o terreno
tem sítios com uma só faixa, e o extremo de baixo é cerca de metade do de cima: o cartão diz então
quantas faixas passam no sítio pior (`fewer`). Se é só no relevo que a sobreposição desce de 20 %, não
há mínima e a razão dada é o relevo (`minimumWhy: 'terrain'`), e não a sobreposição pedida. A faixa
medida é a da altura do plano; o erro de posicionamento entra na cobertura, não na densidade.

Não se sabe:

- a distribuição dos pontos ao longo da faixa, em nenhum modo, nem em que sítio da faixa está a mínima;
- como a DJI mede a mínima (o tamanho da célula, se conta a orla) e se depende da velocidade: só há
  curvas a 15 m/s, e aqui supõe-se `1/v`, como na média;
- a mínima do Mapper+. A ficha só dá a média. O campo de visão que publica, 70,4° × 4,5°, é o do modo
  repetitivo em linha do Livox AVIA (o não repetitivo tem 70,4° × 77,2°), mas o `k` linear da L3 é de
  outro sensor e não se usa. Uma tese da TU Delft mediu no AVIA 2,4 vezes mais pontos na metade central
  do campo de visão, sem que o resumo diga em que modo. A aplicação diz «não publicada»; uma
  nuvem nossa, medida entre linhas, resolve-o.

A `PRR` é a dos impulsos que caem na faixa de trabalho. O sensor varre sempre
o seu ângulo todo (na L3, 80° na horizontal em todos os modos de varrimento), e
o FOV de trabalho só diz que parte da faixa se aproveita:

```
PRR = PRR_sensor · tan(FOV_trabalho/2) / tan(FOV_sensor/2)      (nunca acima de PRR_sensor)
```

É a fracção da largura varrida, como se os pontos caíssem por igual no chão. Num
varrimento uniforme em ângulo a parte de dentro seria um pouco maior
(FOV_trabalho/FOV_sensor: 50 % em vez de 43 % para 40° de 80°), e por isso o
valor é conservador; a DJI não publica a distribuição ao longo da faixa. Os
pontos fora do ângulo de trabalho não contam, na média nem no mínimo: quem o
estreita vai cortá-los. Daqui sai que estreitar o ângulo não muda o que uma
passagem dá por metro quadrado (`single`), nem a média à mesma sobreposição, e
que à mesma distância entre linhas a média desce. A densidade pretendida usa a
mesma conta. Até Dezembro de 2026 a PRR inteira era posta na faixa estreita, e
40° na L3 mostravam 2,3 vezes a densidade que se obtinha. O ângulo de trabalho
vai no relatório e na ficha de campo quando não é o do sensor; o KMZ não o leva.

O feixe do LiDAR aponta sempre a pique: a passagem nadir repete a primeira
grelha e conta como mais uma. A fiada de amarração não entra (é uma linha).
Até Dezembro de 2026 a média contava uma só grelha, e em dupla grelha saía
metade: o Mapper+ a 80 m, 10 m/s e 50 % mostrava 425 em vez de 850 (#176).

A média não muda com a altura: com a faixa mais larga cada passagem rende
menos, mas passam mais. O que muda com o relevo é o mínimo. As métricas e o
relatório levam os dois números. Até Dezembro de 2026 a mínima era `n · single`,
igual em todos os modos e com qualquer sobreposição. Até
Outubro de 2026 o painel mostrava `single (overlap)`: a 70 % de sobreposição o
valor entre parênteses ficava 40 % abaixo da média real, e a 30 % acima dela
(M2-G11).

Não é modelado: retornos múltiplos.

### Cobertura do LiDAR sobre o relevo

Módulo `src/mission/lidarCoverage.js` (#175). Com LiDAR, no modo de área e
com o relevo carregado, mede-se o que as linhas varrem à altura a que se voam:
a do seguimento de terreno, com os seus waypoints, ou a altura fixa sobre a
cota da descolagem de cada voo.

Não servem aqui os extremos da secção da incerteza: o ponto mais alto da área
não tem de ficar entre duas linhas vizinhas, e com eles bloqueava-se uma missão
que cobre tudo. Fazem-se cortes perpendiculares às linhas e, em cada um:

```
z_i          cota da linha i no corte, menos σv
alcance      r: z_i − d/tan(FOV/2) = terreno(d), o primeiro d de cada lado
sobreposição 1 − (d_ij + σh) / (r_i + r_j)     vizinhas i, j; r_i e r_j os
                                               alcances de uma para a outra
por varrer   chão da área fora de todos os [w_i − r + σh/2, w_i + r − σh/2]
```

Em terreno plano dá a sobreposição nominal. Numa encosta a faixa chega mais
longe para o lado que desce, e o chão para lá do primeiro encontro do raio
com o terreno está na sombra dele. σv e σh são os do posicionamento, usados
como na incerteza. A sobreposição só se mede entre duas linhas com o chão todo
dentro da área: uma zona de exclusão entre elas não é uma falha. Duas linhas a
menos de 2 m são a mesma passagem (a terceira grelha, ou dois blocos que se
sobrepõem na margem). Com dupla grelha, o que falta a uma procura-se na outra,
e só conta o que nenhuma varre; a fiada de amarração também varre. Na L3 com
calibração do IMU as linhas contam sem o prolongamento, onde a nuvem não se
grava. As células desligadas do mosaico não contam.

| Resultado | Preflight |
| --- | --- |
| 100 m² ou mais por varrer entre linhas | bloqueio `lidar-gap` |
| Por varrer só na orla, acima de max(0,1 % da área, espaçamento²/2), ou de max(0,1 % da área, 100 m²) com as linhas mais afastadas do que a faixa | bloqueio `lidar-gap-edge` (`lidar-gap-edge-no-line` onde nenhuma linha passa: não há altura da rota a dizer) |
| Sem falhas, sobreposição abaixo de 20 % no pior ponto | aviso `lidar-overlap-low` |
| Por varrer só na orla, 20 % da área ou mais (`EDGE_LEFT_BLOCK_FRAC`) | o mesmo bloqueio |
| Orla dentro da tolerância, de 5 a 20 % da área (`EDGE_LEFT_WARN_FRAC`) | aviso `lidar-edge-low`, com os hectares e a percentagem |
| Orla dentro da tolerância, de 1 a 5 % da área | nota `lidar-edge-left`, com os hectares |

As tolerâncias:

- Uma falha com menos de 1 m de largura não conta, que é a precisão com que se
  segue uma linha; 100 m² são um quadrado de 10 m.
- Na orla, onde o contorno corta as linhas de viés, a linha acaba e a faixa da
  vizinha não chega ao canto com menos de 50 % de sobreposição, também em
  terreno plano. Num polígono irregular de 414 ha com a L3 a 50 m, ficam 0,29 %
  da área por varrer a 30 % de sobreposição (1,2 ha), 0,57 % a 20 % e nada a
  50 %. Os bicos para lá da primeira e da última linha existem com qualquer
  sobreposição (até um oitavo de espaçamento² cada um, a 45°): é o que o segundo
  termo desculpa numa área pequena. Só vale com linhas que se tocam: quando o
  espaçamento passa a faixa média em mais de 1 m, o que falta na orla é uma tira
  inteira, e conta como entre linhas. Com a L3 a 80 m e 400 m entre linhas, numa área
  de 500 × 250 m, ficavam 47,5 % por varrer só com uma nota.
- Numa área pequena ou estreita, espaçamento²/2 pode ser metade dela: uma tira de 400 × 30 m a 45°
  das linhas, com a L3 a 100 m e 20 %, ficava com 64 % por varrer e «Pronto a exportar». Por isso a
  fracção da área também conta. Em 432 polígonos ao acaso com 50 ou 70 % de sobreposição, nenhum com
  5 ha ou mais avisa, e nenhum bloqueia.
- 20 % é a omissão da DJI para a sobreposição lateral do laser (manual da
  Zenmuse L2, que a manda aumentar com relevo ou para mais densidade); o guia da
  L1 recomenda 50 % e avisa das falhas em relevo. É o que sobra para ajustar as
  faixas umas às outras.

Exemplo da issue, L3 a 50 m com 50 %, sem seguir o terreno e sem erro de
posicionamento: com o chão 20 m mais alto a sobreposição cai para 17 %; com
30 m a faixa fica com 34 m, as linhas estão a 42 m e o preflight bloqueia. A
seguir o terreno, o pior ponto fica acima de 40 %.

O passo dos cortes e das amostras é meia resolução do relevo, com pelo menos
seis amostras por espaçamento, e alarga-se para não passar de cerca de 30 000
cotas (5 a 20 ms). As cotas vêm de uma malha regular sobre a área (`groundGrid`,
até 40 000 nós, com passo nunca menor do que meia resolução), lida do relevo só
onde faz falta e uma vez por nó: um GeoTIFF em metros converte as coordenadas a
cada leitura, e repeti-las a cada parâmetro escrito levava décimas de segundo.
Entre cortes nada se vê: uma crista mais estreita do que o passo escapa. Sem relevo carregado não se verifica nada, e um corte com relevo
em falta debaixo de uma linha fica de fora (o buraco já bloqueia por si).

O corredor fica de fora. As passagens são polilinhas paralelas ao eixo, com
curvas, e os cortes perpendiculares a um rumo único não lhes servem; a L3 não
se exporta nesse modo. Num corredor com outro LiDAR, a sobreposição sobre o
relevo continua por verificar.

### Propostas para o LiDAR

Módulo `src/mission/lidarProposal.js`. Cada hipótese é planeada com o motor
da aplicação (`planMissionFromProject`), segue o terreno se a missão o segue, e
a cobertura mede-se outra vez: o que o botão diz é o que se obtém. Na procura as
alturas do seguimento saem da malha; o escolhido confirma-se no relevo original. Nada muda
sem o clique, e o Ctrl+Z repõe.

- **Reduzir o espaçamento** (#175). O maior espaçamento que tira o item: muda a
  sobreposição lateral (inteira) ou, com espaçamento manual, o espaçamento (a
  meio metro). Não se oferece acima de 90 % de sobreposição, cinco vezes as
  linhas de uma missão a 50 %: aí o que está mal é a altura. «Seguir o terreno» só
  se oferece quando também tira o item.
- **Cobrir a orla**. Para os itens da orla experimentam-se uma margem (a menor, em pontos inteiros), as
  linhas ao longo do lado maior ou na direcção óptima, e menos espaçamento; oferece-se a hipótese que
  tira o item com menos voos e, em empate, menos tempo.
- **Densidade pretendida** `D` (#176). A velocidade e o espaçamento ficam presos
  por `v · spacing = n · PRR / D`. Experimentam-se vários espaçamentos (25, ou 9
  com um mosaico, que custa mais a planear), do maior que cobre o relevo com
  20 % ao que se voa à velocidade máxima, e mais quatro à volta do melhor; fica
  o de menos voos e, em empate, o de menos tempo. É preciso experimentar: à
  mesma densidade os voos mudam aos saltos com o espaçamento (de 16 a 29 numa
  área de 3 × 1,2 km cortada por linhas). Em 20 missões ao acaso, contra todas
  as sobreposições possíveis, ficou no mínimo em 19 e um voo acima numa. A velocidade está entre os limites
  da aeronave e, na L3, não passa a que dá a sobreposição frontal das fotos com
  2 s entre elas. Numa área de poucas linhas passam menos faixas do que o espaçamento
  diz: a densidade é a do plano de cada hipótese, e voa-se mais devagar até a dar. A
  proposta diz também a mínima, quando a há. Se numa área pequena nenhum espaçamento evita o aviso da
  orla, aceita-se uma que não bloqueie. Acima da altura máxima do sensor à taxa de impulsos em uso não
  há proposta. Quando a taxa é que limita, diz-se a taxa mais alta que serve a
  essa altura; mudá-la fica para o operador.

## 3. Grelha de área

Módulos `src/utils/geo/flightLines.js` (`generateFlightLines`),
`src/utils/geo/flightPlan.js` (`generateFlightPlan`, `composeCellPlans`) e
`src/utils/sweepRoute.js`.

Passos:

1. Margem exterior opcional (`turf.buffer`); com ela, as métricas e o relatório dão a
   área desenhada e a que as linhas cobrem, que é a reunião das células com margem
   (`marginAreaHa`). Sem divisão, a distância é
   `d = (bufferPct/100) · √área / 2` da área: com 10 % cada lado avança 5 %
   da dimensão característica. Com células (mosaico, grelha da âncora,
   partes importadas) a percentagem lê-se pelo bloco, nunca pela área
   inteira (`cellBuffersM`, decisão do autor de Outubro de 2026): no
   mosaico, `d = (bufferPct/100) · L / 2` do lado `L` do quadrado, a mesma
   em todas as células, também nas que a orla recorta; na grelha e nas
   partes, a de cada célula, `(bufferPct/100) · √área da célula / 2`. Dois
   blocos vizinhos voam assim em comum `bufferPct/100 · L` — a sobreposição
   entre blocos, de 0 a 30 %, para o ajuste entre as fiadas de voos
   diferentes (num bloco de 500 m, 10 % são 25 m para cada lado e 50 m em
   comum). Até então a margem das células era a do contorno, em metros
   (M2-G10): numa área grande, 10 % eram centenas de metros à volta de cada
   bloco, que o lado por bateria não conseguia absorver (voos de LiDAR a
   599 % do tempo útil). O lado por bateria (§4) conta a margem do bloco.
2. Rotação da área por `90° − ângulo` em torno do centróide, para as faixas
   ficarem horizontais no referencial rodado.
3. Linhas de varrimento espaçadas de `spacing`, centradas na caixa
   envolvente; `nLines = floor(altura/spacing) + 1`, com trava
   `MAX_LINES = 2500` (erro `too-many-lines`).
4. Intersecção de cada linha com o polígono (`turf.lineIntersect`),
   ordenação das intersecções, emparelhamento par-a-par e teste do ponto
   médio dentro do polígono, o que trata polígonos côncavos (vários troços
   por linha). Troços com menos de `MIN_SEGMENT_M = 1 m` são descartados;
   as linhas vazias contam para a conectividade. Dois pedaços seguidos da
   mesma linha a menos de `MIN_WAYPOINT_DIST_M` um do outro (a linha roça o canto de uma
   zona, de um buraco ou de uma reentrância), ou cujos prolongamentos acabam
   no mesmo ponto, são uma linha só (`joinTouching`): a aeronave saltava um
   dos dois extremos (secção 11.2, «Distância entre waypoints»).
5. Ordem das faixas por decomposição celular boustrophedon (Choset & Pignon,
   1998; `src/utils/sweepRoute.js`, escrito de raiz, #186): troços de linhas
   seguidas ligados um a um formam uma região, voada em zig-zag; onde a linha se
   parte ou se junta começam outras. O custo de uma rota é, primeiro, o número de
   ligações com amostras fora do polígono (com 1 m de folga, porque os extremos
   das faixas estão na fronteira) e, depois, o comprimento das ligações. O sentido
   de cada faixa sai de uma programação dinâmica dentro da região; a ordem das
   regiões, e por onde se entra e sai de cada uma, é exacta até 8 regiões
   (programação dinâmica sobre os subconjuntos) e, acima disso, uma heurística
   melhorada por inversões e trocas, nunca pior do que a ordem dada. A rota começa
   onde for mais curta; em empate, no lado esquerdo da primeira faixa, pelo que um
   rectângulo dá a serpentina clássica.
6. Rotação inversa.

Linhas em falta (`missingRows`, `src/utils/rowGaps.js`): cada linha acaba no
contorno. Numa área mais estreita do que o espaçamento, com as linhas quase ao
longo dela, entre o fim de uma linha e o princípio da seguinte ficava área sem
nenhuma: num rectângulo de 1200 × 25 m, com linhas a 35 m e a 5° do lado
comprido, 114 m em cada 401. Aí acrescenta-se um troço a meio das duas linhas, e
a meio dessas enquanto faltar (até 5 vezes). Falta linha onde a mais próxima
fica a mais de 0,75 espaçamentos; mais perto de uma linha da grelha do que da
outra, o limite é a distância à mais afastada com 5 % de folga, até um
espaçamento, porque junto de um lado oblíquo de uma área larga uma das duas
passa sempre ao lado. Um troço por cobrir com menos de 0,25 espaçamentos não
conta, e a linha nova entra meio espaçamento ao lado das vizinhas. Junto de um
lado a um ângulo θ das linhas, o ponto mais longe fica por isso a `s/(1 + sen θ)`
da linha mais próxima, sempre menos do que um espaçamento: a 5°, 0,92 `s`, tanto
numa faixa de 1200 × 25 m como num rectângulo de 1200 × 600 m (P1, espaçamento
de 25 m: 23 m nos dois). Com 50 % ou mais de sobreposição lateral a imagem de uma linha
chega a um espaçamento, e esse ponto fica coberto; com menos, o bordo pede
margem, como em qualquer área. Medido na faixa de 1200 × 25 m com a P1 a 80 m
(#231, malha de 1 m): a 5° do lado comprido, nenhum ponto fica a mais de 22,1 m
de uma linha, para 41 m de meia pegada ao través e 27 m ao longo, e nada fica por
fotografar. Mas 67 % da faixa só se vê de uma linha, sem sobreposição lateral
(43 % a 10°, 85 % a 2°); com as linhas ao longo da faixa, ou atravessadas, toda
ela se vê de duas ou mais. Numa área mais estreita do que a pegada, as linhas
quase ao comprido são a pior direcção. As linhas da
grelha não mudam de sítio, e uma área sem falhas fica com as mesmas. Com células,
as falhas vêem-se na área toda e cada célula voa a parte que lhe cabe. Na rota,
cada troço acrescentado é uma região sua ou entra na serpentina, conforme a que
der menos ligações fora da área e, em empate, menos metros (`routeRows`).

Filas na aresta: uma fila a menos de ~1 m (`EDGE_BAND_DEG` = 1e-5°) da
aresta de cima ou de baixo da área rodada é fixada imediatamente para
dentro de todos os vértices dessa banda. A rotação esférica do Turf deixa
uma aresta «horizontal» com as pontas a alturas diferentes (1 mm num
quadrado de 200 m, 28 cm num de 3 km) e uma fila nessa banda cortava a
aresta a meio: com as faixas paralelas a uma aresta e a altura um múltiplo
exacto do espaçamento (quadrado de 200 m a 20 m), as duas faixas da borda
saíam com 100 m em vez de 200, meia faixa por cobrir num canto.

Prolongamento (overshoot): cada faixa é estendida nos dois extremos, na
direcção de voo já escolhida, em `overshootM`; as viragens caem fora da
área. Fiada de amarração (LiDAR): uma passagem perpendicular a meio do
bloco, voada no fim, com o mesmo prolongamento, a começar no extremo mais
próximo do fim da última faixa.

Dupla grelha: segunda grelha a `ângulo + 90°`, sem fiada de amarração;
sem segunda grelha o plano é um erro explícito (`crosshatch-failed`), nunca
uma grelha única silenciosa. Passagem nadir extra: terceira grelha na
direcção da primeira, voada no fim, com o gimbal rodado para −90° no seu
primeiro waypoint (marcador `nadirStartLine`/`nadirStartWaypoint`). Cada
grelha seguinte começa pelo extremo mais perto do fim da anterior (a
grelha é invertida — faixas, waypoints e marcadores — quando o seu último
waypoint fica mais perto): num bloco de 500 m a ligação entre grelhas
passava de 685 m para ~490 m (M2-G9).

Ligações por dentro da célula (`insideLinks`): só nas células (mosaico,
«bateria», grelha da âncora e partes importadas) e só com um buraco, uma zona a
não sobrevoar ou uma reentrância de mais de 1 m (`linksCanLeave`); numa área
convexa a rota é a de cima. Quando a ligação entre duas grelhas sai da célula,
refaz-se a rota da seguinte a partir do fim da anterior (`insideGrids`); quando
sai a da última faixa à fiada de amarração ou às linhas de controlo, procura-se
uma rota que acabe do lado delas (`linkedPlan`). Contam-se os metros fora da
célula entre os troços de dentro das linhas, sem o prolongamento nem o que uma
linha de controlo passa do contorno (`insidePart`), e a rota nova fica se poupar
mais de 1 m; na dupla grelha, sem ligações de menos de 3 m que a de sempre não tenha. As linhas são
as mesmas, e por isso o voo, que é a célula inteira, não fica maior. As células
dimensionam-se com a rota de sempre, e a que por dentro passasse da bateria, com
a deslocação da sua base, fica com essa (sem bases, o magnetómetro conta a do centro
do voo; antes não contava nenhuma, e um voo passava 54 s do tempo útil, #228). Nas divisões por linhas e por área cada voo é uma fatia da rota: outra
ordem dava-lhe outras linhas (num U com amarração, de 537 para 708 m de raio), e a
rota não muda.

Células (grelha da âncora ou mosaico): todas partilham o mesmo pivô e a
mesma origem de múltiplos do espaçamento (`computeAlignment`), pelo que as
faixas de células adjacentes são colineares; a origem é a das faixas do
plano único (centradas na caixa do contorno, `n = floor(h/s) + 1`), para a
faixa exterior ficar a menos de s/2 do contorno como no plano único — com
a origem no centróide ficava a `(bordo − origem) mod s`, até um
espaçamento inteiro (M2-G2). Um múltiplo que caia sobre uma aresta de uma
célula (a menos de 0,4 m, a folga da rotação esférica) é desviado 0,6 m
para o lado do meio da área: o sentido depende só da régua global, por
isso as duas células que partilham a aresta desviam-no para o mesmo lado e
o troço fica numa só; onde a aresta é o limite da área (contorno côncavo,
buraco) e o lado do meio fica fora dela, a célula voa o outro lado, só nos
troços em que o lado do meio não é área (#118). As duas filas ficam a 1,2 m;
quando a banda do bordo de cima ou de baixo chega a do meio a menos de 1 m da
outra, a de fora fica só com o que a do meio não voa (eram duas linhas a 0,48 m,
com waypoints repetidos, que bloqueiam a exportação). Uma fiada de amarração que
comece onde a última linha acaba começa 1 m mais dentro. O intervalo semi-aberto
que antes fazia esta atribuição perdia a faixa do bordo superior da área
e, em células em L ou com rumo diferente do das células, deixava troços
sem dono ou voados duas vezes. Uma
célula mais estreita do que o espaçamento recebe uma única faixa, o
múltiplo mais próximo do centro, encostado para dentro em
`min(0,1 m, 10 % da altura)`. Uma célula sem plano é o erro
`cell-uncovered`, nunca uma missão mais curta do que a área.

Direcção óptima (`findOptimalDirection`, estratégia de
`find_optimal_direction` do FlyPath, implementação independente): custo =
número de troços dentro do polígono, desempate pela menor extensão
perpendicular; varrimento grosseiro a 5° e refinamento ±4° a 1°, com o
número de linhas de varrimento limitado a ~200 por ângulo.

Rectângulo e grelha da âncora: lados em metros convertidos a graus na
latitude da âncora, rotação `orientação − 90°`; células numeradas em
serpentina.

Mosaico de quadrados: o actual é `buildSquareMosaic` (secção 4, células
recortadas pela área). `tilePolygonWithSquares` é o mosaico antigo, de
células inteiras centradas na caixa envolvente rodada: a aplicação já não o
usa, e serve só de termo de comparação nos testes.

### 3.1 Zonas de exclusão: não levantar e não sobrevoar

Uma zona de exclusão é um buraco da área: um anel interior do polígono
importado, ou uma zona desenhada no mapa. Por omissão, a importada é uma zona a
**não levantar**: entra no polígono como buraco, as linhas partem-se à
volta dela, o prolongamento de cada troço entra nela e a ligação entre
troços atravessa-a. Uma zona a **não sobrevoar** pode também ficar **fora da área, ou a
atravessar o contorno** (abaixo).

**Desenhar** (`src/mission/zones.js`, `makeZones`). As três formas gravam-se
como um anel, sem mais nada no projecto; dentro da área, em `holes`:

- *Polígono*: os vértices clicados. Nasce «não levantar».
- *Círculo*: 32 lados, por fora do círculo (o meio de cada lado está à
  distância do raio): a zona nunca é menor do que a pedida. Nasce «não
  sobrevoar».
- *Faixa*: a linha alargada de metade da largura para cada lado, com as pontas
  redondas, também por fora. Uma linha que se fecha sobre si própria é
  recusada. Nasce «não sobrevoar».

Uma zona não se cruza a si própria, não toca noutra e não cobre a área toda; uma da área
fica toda dentro dela, sem tocar no contorno (`zoneProblems`). Uma forma que
não o cumpra é recusada, e o desenho fica para se acertar. **Os vértices encostados**
(a `ZONE_TOUCH_M` ou menos do contorno ou de outra zona, como os que se prendem a eles)
recuam antes disso `ZONE_INSET_M` para dentro da zona (`drawInside`), e o mapa di-lo; num
canto agudo o recuo ao longo da bissectriz não passa de `ZONE_MITRE_MAX` vezes isso. A
distância a um lado mede-se no plano local (`planarDistanceM`): a do Turf segue o círculo
máximo, que num lado de 2,5 km se afasta 10 cm da linha que se grava. Duas zonas que se tocam
não se juntam: podiam ter marcas diferentes, e a junção mudava uma delas.

**Fora da área, ou a atravessar o contorno** (#279, `src/mission/outsideZones.js`). O que se
desenha aí, com qualquer das três formas, é sempre «não sobrevoar», também a parte que fica
dentro da área: uma zona a não levantar só parte linhas, e fora não há nenhuma. Grava-se
**inteira, como se desenhou**, em `split.outsideZones`, ao pé das marcas e da distância das
outras, e não em `holes`, que são os anéis de dentro da área. O plano tira-lhe a parte de
dentro (passo 1, abaixo). No mapa e no painel as zonas são uma só lista, os buracos primeiro e
as de fora a seguir, e o painel diz a que distância do contorno cada uma está, ou
que o atravessa (`zonePlace`).

**Os números** (Z1, Z2, …; `src/mission/zoneNumbers.js`) são da zona, e não da posição na lista:
gravam-se em `split.zoneNumbers`, por ordem dos buracos e das de fora, com o último que se deu.
Uma zona nova leva o seguinte a esse; uma apagada deixa o seu por usar, também com «Limpar
área»; a que passa de dentro para fora, ou ao contrário, leva-o consigo. O Ctrl+Z repõe-nos com as
zonas. Um projecto sem o campo (todos os de antes) tem os da ordem, os que sempre mostrou, e o
campo só se grava (não `null`) quando deixam de ser esses. Ilegível, repetido ou acima do último: os da ordem.
O painel, o mapa, as mensagens, as coordenadas e o relatório mostram o mesmo; nem o preflight nem as exportações dizem zonas pelo número.

**O que uma zona deixa de fora.** Se o que se tira partir a área, planeia-se só o pedaço maior
(`planningArea`). Os outros, acima de `NO_FLY_LOST_HA`, voltam em `lost`: o mapa pinta-os às
riscas com os hectares, e o cartão das zonas, a mensagem de quando se desenha e o preflight dizem
o total.

A zona acaba onde se desenhou, e o contorno pode dar a volta à ponta dela: uma linha
eléctrica desenha-se até onde ela existe, ou para lá do alcance visual da base.

**Editar.** Os vértices de uma zona, desenhada ou importada, arrastam-se, inserem-se
e removem-se como os da área, também com a área feita de células. Uma edição que
deixe a zona fora das regras é recusada, salvo se o problema já lá estava (um
ficheiro com a zona encostada ao contorno). Uma «não sobrevoar» que deixe de caber na área,
porque se puxou um vértice dela ou porque o contorno mudou, passa inteira para as de fora
(`releaseZones`), e o mapa di-lo. Com uma «não levantar», um contorno que a atravesse
continua a ver-se a vermelho e a bloquear o plano, e um que a deixe toda de fora é
recusado. Uma zona de fora que venha a caber na área fica onde está gravada: para a rota é a
mesma coisa. Passada a «não levantar», corta-se pelo contorno, a 0,5 m, e fica um buraco (ou
mais); toda fora da área, não se pode passar.

**A forma inteira de uma zona cortada** (`src/mission/cutZones.js`). O corte serve só enquanto a
zona é «não levantar». A forma de origem, desenhada ou importada, fica em `split.cutZones` com os
números dos seus pedaços, e volta inteira, no lugar de todos eles, quando um se marca «não
sobrevoar». Com o pedaço, a rota afastava-se só da parte de dentro e entrava no obstáculo
verdadeiro. Se entretanto se puxou um vértice para fora da forma de origem, fica a união das duas;
se a forma inteira toca agora noutra zona, a mudança é recusada. Segue a área quando ela se move ou
roda, como os buracos, e o Ctrl+Z e o projecto levam-na. Um projecto sem o campo não a tem: um
buraco com dois vértices ou mais a `ZONE_INSET_M` do contorno (± `ZONE_CUT_TOL_M`) fica marcado como
cortado sem forma conhecida (`suspectedCuts`), e, sendo «não sobrevoar», o cartão e o preflight
avisam (`nofly-zone-cut`) e nenhum texto garante a distância. Se o contorno mudou depois do corte,
o projecto antigo já não o dá a ver.

**Numa área da âncora** (rectângulo, quadrado ou grelha), que não tem buracos, a
primeira zona dentro dela passa-a a desenhada, com o contorno e as células que tinha e a nota
da leitura de um projecto (`correctAnchor`, secção 13.1).

**As marcas.** «Não sobrevoar» é o índice da zona em `split.noFlyZones`. Apagar
uma zona desce as marcas das seguintes com elas (`marksAfterDelete`), acrescentar
tira primeiro as que não são de nenhuma (`marksAfterAdd`), e uma área nova ou
apagada sai sem marcas. Cada passo do Ctrl+Z repõe os buracos, as marcas e as zonas de fora
juntos. **As zonas de fora ficam** quando se desenha, se gera ou se importa outro contorno: são
sítios no terreno. Saem com «Limpar área» e ao abrir outro projecto.

**Importar para uma área que já existe** (`src/mission/zoneImport.js`). O ficheiro
lê-se como o de uma área (secção 13), e cada polígono passa a zona, pelas regras
das desenhadas; a área não muda. Do maior para o menor:

- dentro da área, entra tal como está;
- encostado ao contorno ou a outra zona (dois polígonos do SIG com um lado em comum),
  recuam primeiro os vértices que lá tocam, como num polígono desenhado (`drawInside`);
- a sair dela, corta-se pelo contorno, a 0,5 m (pode dar mais do que uma zona), e a parte de
  fora não conta para a rota; todo fora, não entra;
- com «Marcar como não sobrevoar», nem uma coisa nem outra: entra inteiro, como zona de fora.
  De um ficheiro de um concelho inteiro ficam as `ZONE_IMPORT_OUTSIDE_MAX` (100) mais perto da
  área, e as outras contam-se no aviso;
- sobreposto a outra zona, já no projecto ou do mesmo ficheiro, a
  cobrir a área toda ou a cruzar-se a si próprio, é recusado;
- com buracos, a zona fica inteira, buracos incluídos. Só o corte e o recuo, de
  0,5 m a cada lado (num canto agudo a ponta recua até 2 m, `ZONE_MITRE_MAX`), a tornam
  menor do que a do ficheiro;
- com mais de 400 vértices, simplifica-se e alarga-se do maior desvio que a
  simplificação deixou, para cobrir sempre o contorno original (`coveringRing`).

O aviso no mapa conta cada caso (só com recusas fica até se fechar; o que informa sai ao fim de
6 s mais 50 ms por letra, salvo com o rato ou o foco nele). As linhas e os pontos não dão zona e contam-se: a
largura de um obstáculo não se adivinha, e pede uma faixa. As zonas entram «não
levantar», salvo se o operador escolher «Marcar como não sobrevoar» nesse
ficheiro; os nomes e os atributos do ficheiro nunca decidem isso. As marcas das
zonas que já lá estavam ficam nelas, e cada importação é um passo do Ctrl+Z.

### 3.2 Mover e rodar a área inteira, e alinhar as linhas com um lado

Módulo `src/mission/areaTransform.js`. O contorno, as zonas, as células da grelha
e as outras partes importadas mudam juntos (`moveShape`). Cada vértice guarda a
**distância e o azimute** ao centro de massa do contorno, na esfera do
Turf: mover põe-nos à volta do centro novo, rodar soma o ângulo ao azimute,
positivo no sentido dos ponteiros. Deslocar em graus encolhia ou alargava a área
com a latitude; assim os lados e a área mantêm-se (testes: menos de 0,01 % em 4 km). Uma área
gerada por um ponto muda pelo ponto e pela orientação dela.

O que não vai com a área: as bases, o ponto de calibração e os GCP arrastados à mão,
que são sítios no terreno, e as zonas de fora da área, pela mesma razão. As marcas «não
sobrevoar» são índices das zonas de dentro, que não mudam de ordem. As bases escolhidas para os blocos e as células desactivadas
seguem a secção 4.2: ao mover, acompanham a área; ao rodar, passam pela área em
comum, e o que se perde diz-se. Um voo marcado feito é do bloco voado, com as linhas dele: num
bloco que se moveu ou rodou, fica por fazer. Antes de uma mudança que ponha voos feitos por voar, a
aplicação pergunta; conta os da área e, cada um com o seu plano (`modeFlights.js`), os do corredor,
da face, da órbita e do circular, que voam com a mesma aeronave e o mesmo sensor.

**As linhas não rodam com a área**: o azimute das linhas é um parâmetro de voo, muitas
vezes imposto pela geologia. Para o acertar com a área, «Alinhar com um lado» põe-no
igual ao azimute do lado, ou a 90° dele (`lineAngleFor`), entre 0 e 180° e a 0,1°: em 500 m,
um grau inteiro afastava as linhas do lado mais de 4 m (`500·sen 0,5°`). Vale também para o
magnetómetro, que usa o mesmo parâmetro.

**No mapa há uma escolha de cada vez**: um vértice, com a caixa dele, ou um lado, com a
barra das linhas, no mesmo sítio; escolher um larga o outro, e um clique longe de ambos
larga o que houver. As teclas são de quem tem o foco:

| Foco | Setas | Delete | Enter | Esc |
|---|---|---|---|---|
| mapa, com um vértice escolhido | movem o vértice | remove-o | no vértice, passa à caixa | larga o vértice |
| pega de mover ou de rodar | movem ou rodam a área | nada | nada | larga o vértice ou o lado |
| campo da caixa do vértice | do campo | do campo | aplica | fecha a caixa |
| barra do lado | nada | nada | o botão | larga o lado |

A zona sensível de cada pega é um círculo centrado nela (#280): 28 px de diâmetro nos vértices e nas
pegas da área, 24 px nos pontos intermédios; com o dedo (`pointer: coarse`), 40, 44 e 32 px. O que
se vê não muda. Dois vértices próximos dividem ao meio o espaço entre eles, um vértice não tapa o
ponto intermédio de um lado curto, e as pegas da área param antes dos vértices
(`src/components/map/handleHits.js`). De baixo para cima: os pontos intermédios, os vértices, as
pegas da área e o vértice escolhido. Em repouso, a pega de mover fica no centro da área e a de rodar
por cima dela; se aí tapassem um vértice (menos de 19 px) ou o pino de uma base (menos de 29 px),
passam para o lado, ou, sem sítio livre, para o que fica mais longe deles (`freeSpot`).

Com uma ferramenta de marcar na mão (base, pontos, régua), nenhum gesto num vértice o escolhe ou
remove; o clique é um clique no mapa. A de pôr a forma, que fica na mão com ela já posta, não conta.

A pega de mover não se prende a vértices nem a lados: é o centro da área, e não um ponto
dela que se queira pôr em cima de outro.

### 3.3 Zonas a não sobrevoar: as linhas, as ligações e o trânsito

Marcada como zona a **não sobrevoar** (`src/mission/noFly.js`), com uma
distância mínima `m` (10 m por omissão, de 1 a 500 m), a rota fica fora
dela em três passos:

1. **Área de planeamento** (`planningArea`). As linhas e o mosaico
   fazem-se sobre a área desenhada menos a zona alargada de
   `1,3·m + prolongamento` (`noFlyStripM`). O troço útil de cada linha
   acaba nesse limite e o prolongamento, que avança no máximo o seu
   comprimento, fica a `1,3·m` ou mais da zona. Com uma margem abaixo de 3,5 m, em vez de
   `1,3·m` conta `m` mais metade de `MIN_WAYPOINT_DIST_M`, aqui e no contorno: é o que uma
   linha pode avançar ao separar waypoints (secção 11.2). Uma zona alargada que
   chegue ao contorno recorta-o; se a área ficar em pedaços, planeia-se o
   maior e o preflight diz quantos hectares ficaram de fora. Com as zonas de fora
   repete-se a conta sobre o que sobrou (`cutByOutside`): só tiram área as que, alargadas,
   lhe tocam, e as que estão a mais de `ZONE_AREA_REACH_M` (1100 m) não entram em conta
   nenhuma das linhas. Uma zona longe dá o mesmo plano, ponto por ponto, que não a ter.
2. **Linhas de controlo.** O prolongamento que lhes dá o comprimento
   mínimo (secção 14.1) pára no anel a `1,05·m` da zona, e o troço útil
   recua com ele (`keepOut` em `generateFlightLines`).
3. **Ligações** (`detourFor`, aplicado em `terrainFollowLines`). A
   ligação recta entre o fim de uma linha e o início da seguinte que
   cruze o anel a `1,05·m` é substituída por uma polilinha pelos vértices
   do anel a `1,3·m`, reduzida aos vértices necessários para nenhum troço
   cruzar o anel interior. Vai pelo lado que fica dentro do anel convexo das
   linhas do voo (com 1 m de folga), mesmo mais comprido, para o contorno não
   levar o voo para fora do seu bloco; se os dois lados saem, ou se nenhum
   sai, pelo mais curto. Um voo que é uma fatia da rota do plano, com a cota de
   referência do plano, fica com o contorno do plano inteiro, pelo mais curto. Os pontos do
   contorno são waypoints da ligação (`perLink`), com a altura do relevo
   como os restantes, e passam-se sem paragem.
4. **Curvas.** Com curvas coordenadas (magnetómetro, e L3 sem calibração do IMU) a
   aeronave começa a virar antes do waypoint e corta o canto, para o lado da zona. A
   forma exacta não vem na documentação; conta-se o arco de círculo, que corta mais do
   que uma parábola: `d·(1 − sen φ)/cos φ` com `d` o amortecimento que o KMZ leva
   (`routeTurns.js`) e `φ` metade do ângulo entre os troços. Num canto de 90° com 6,67 m são
   2,8 m, mais do que os 30 % de folga até aos 9 m de distância pedida. Um contorno em que
   a curva passa a menos da distância pedida (`turnsClear`) dá lugar ao do primeiro anel
   mais fora em que não passa, de `MIN_WAYPOINT_DIST_M` em `MIN_WAYPOINT_DIST_M` até cobrir
   o amortecimento. O amortecimento não muda. Vale nas ligações e no trânsito.

Os 5 % a mais no anel interior cobrem o que o alargamento em arco
poligonal tira aos cantos; os 30 % do exterior deixam uma ligação ao
longo da zona sem contorno. Nas 18 combinações dos testes (três formas
de zona, três rumos, com e sem divisão por linhas) a rota fica a 10,4 m
ou mais com `m` = 10 m.

Limites, todos ditos no preflight:

- O contorno só existe na rota com seguimento de terreno, que é onde as
  ligações são amostradas. Sem ele as ligações são rectas, e a rota que
  cruze a zona **bloqueia** a exportação (`routeCrossings` sobre a rota
  de cada voo, contra a zona sem margem).
- Um regresso a meio do voo não contorna nada: nota (`nofly-rth`, abaixo).
- O tempo de cada voo conta o contorno, e a divisão por linhas da câmara e
  do LiDAR também (§4). O corte do magnetómetro conta o contorno no tamanho do
  voo, em «Blocos», mas no tempo conta as ligações rectas: o contorno (até cerca
  de 330 m numa rota única nos casos de teste) só entra no tempo mostrado e no
  aviso da bateria.
- Com a grelha da âncora ou as partes importadas usadas como células, a zona que chegue ao
  contorno não muda o desenho das células; as linhas de cada uma fazem-se sem ela
  (`withoutZones`).

**Trânsito entre a base e a rota** (#279, `src/mission/transitDetour.js`). O KMZ
não o descreve. Com `flyToWaylineMode` `safely`, a aeronave sobe na descolagem à
altura de segurança ou à do primeiro waypoint, a maior, e vai a direito até ele; com
`goHome`, regressa a direito do último (secção 11; vem da especificação, não de um
voo). Para o contornar, escrevem-se pontos na rota, antes da primeira linha e depois
da última, de modo que as duas rectas que a aeronave faz sozinha respeitem a zona:

1. **Caminho.** O das ligações (`detourFor`), com os mesmos anéis, e só quando a
   recta entra no anel a `1,05·m`. Entre os dois lados, o que fica dentro do alcance
   visual da base; depois, o mais curto. As zonas cujos anéis a `1,3·m` se tocam
   tentam-se também juntas (`joinedZones`): uma a uma, o contorno de duas casas
   próximas ia de uma para a outra. O caminho confirma-se no fim contra as zonas de
   origem (`endsClear`). Quando um canto do anel do contorno fica em
   cima da ponta de uma linha, usa-se outro mais fora, a `MIN_WAYPOINT_DIST_M` ou ao dobro (`roomyZones`). As ligações entre linhas usam as zonas juntas quando o seu
   contorno não respeita a margem. A ponta de uma linha fica às vezes entre `m` e
   `1,05·m`: daí o caminho sai primeiro a direito para fora (`stepOut`), e esse troço só
   se afasta da zona.
2. **Volta.** Conforme `finishAction`: com `goHome` e `noAction`, em direcção à base
   (com `noAction` a aeronave paira no último desses pontos); com
   `gotoFirstWaypoint`, até ao primeiro ponto; com `autoLand` não há.
3. **Alturas.** As do seguimento de terreno, nunca abaixo da altura de segurança da
   descolagem (30 m por omissão), a que a recta se faria. Da linha até lá, uma rampa
   com a inclinação da saída da figura de calibração (`descentPerM`). Entre os pontos
   acrescentados fica pelo menos `MIN_WAYPOINT_DIST_M` (secção 11.2, «Distância entre
   waypoints»).
4. **Contas.** Os pontos da ida são a ligação da primeira linha (`perLink[0]`) e os da
   volta ficam depois da última; não disparam, e passam-se sem paragem. O tempo do voo
   conta-os, e a deslocação é só a que fica fora da rota. O corte por linhas, por
   blocos e a folga automática da «Bateria» contam o caminho (`transitLength`), e o
   alcance visual mede-se com eles (`withFlownSight`).

Sem caminho, a exportação **bloqueia**: a base está dentro da zona
(`nofly-transit-inside`: só mudar a base resolve; o ponto de calibração, `nofly-transit-cal`)
fora dela mas a menos de `m` (`nofly-transit-base`), ou numa reentrância cuja boca o anel a
`1,05·m` fecha (`nofly-transit-closed`, com a maior distância inteira em que não fecha), nenhum contorno serve (`nofly-transit-path`), ou falta o
seguimento de terreno, que dá as alturas (`nofly-transit-flat`). O voo de calibração
segue as mesmas regras, também no ficheiro avulso.

O que a aplicação **não garante**:

- *O regresso a meio do voo.* Com o sinal perdido, a bateria baixa ou o botão de
  regresso, a aeronave vai a direito de onde estiver, à altura de regresso, por cima
  das zonas; ao retomar ou começar a missão a meio, também vai a direito. O KMZ não
  tem como o impedir. O preflight di-lo quando a recta de algum ponto da rota até à
  base entra no anel a `1,05·m` (`nofly-rth`). Escolher pairar com o sinal perdido
  evita só esse caso.
- *O sítio exacto da descolagem.* A primeira recta parte de onde a aeronave descola, e
  não da marca. O preflight diz o raio em que ainda serve (`nofly-transit-zone`),
  calculado com o invólucro do círculo e do ponto da rota. O contorno vai pelo primeiro anel
  que deixa descolar a `TAKEOFF_ROOM_M` da marca, se algum deixar; a recta sem contorno fica.
- *Sem base marcada* não se sabe por onde vai: aviso (`nofly-no-base`), calado quando só há
  zonas de fora e estão todas mais longe da rota do que o alcance visual (`zonesInReach`).
- *Nos outros modos* nem a rota nem o trânsito contornam nada. `modeTransit.js` mede a recta da
  base ao primeiro waypoint e a do último à base, no corredor, no circular, na face e na órbita:
  aviso se uma delas cruza uma zona (`nofly-transit-mode`) ou passa a menos da distância pedida,
  com a medida (`nofly-transit-near-mode`). Conta também as zonas de fora da área, e os ficheiros
  em que o modo se pode exportar (um por voo do corredor, por bloco de círculos, por nível). Na face
  e na órbita vale a base de descolagem escolhida, senão a marcada mais próxima; sem nenhuma,
  `nofly-no-base`.
- *O que não se marcou.* As zonas são as que o operador desenhou ou importou, com o contorno
  que lhes deu. Um contorno que leve um voo para fora do alcance visual dá o aviso do alcance,
  como qualquer rota. A «Propor bases» não olha para as zonas: uma base proposta dentro de uma
  delas, ou perto de mais, bloqueia a exportação, e arrasta-se. Nada disto foi voado.

## 4. Tempo de voo, baterias e blocos

Modelo de tempo, igual em todo o motor:

```
flightTimeS = pathLengthM / v + (nLines − 1) · v / 1,7  (+ paragens, §6)
```

com `pathLengthM` a soma das distâncias entre waypoints consecutivos
(ligações incluídas) e `v/1,7` o custo de uma inversão de sentido
(`turnCostS`, calibrado contra a previsão do Pilot 2: §15 e §16; os 3 s
constantes de antes só coincidem perto dos 5 m/s). Não são modelados:
aceleração e desaceleração, raio de viragem, subida e descida, descolagem
e aterragem, vento, pairagem.

Trânsito: numa rota única, do pior ponto da zona da base de referência ao
1.º waypoint e do último de volta, `(d(centro, 1.º) + r) + (d(centro,
último) + r)`, a dividir por `v` (`blockWorstTransitM`, a mesma régua dos
blocos; `routeOpsFor` no App). Era `2 · distância à fronteira da área`, 0
com a base dentro — 1,7 km e 2,8 min por contar numa área de 1 × 1 km com
a base no centro (M2-T4/G5); a distância à fronteira só serve ao aviso de
base a mais de 2 km. O alcance visual da rota única é o vértice mais
afastado do invólucro da rota, do pior ponto da zona (`blockWorstVlosM`),
contra o VLOS da aeronave (`route-vlos`). Com blocos e bases, cada bloco conta o da SUA base
no pior caso da zona: `(d(centro, 1.º waypoint) + r) + (d(centro, último
waypoint) + r)`, a dividir por `v` (`blockWorstTransitM`). Na face e na órbita com uma
base de descolagem escolhida conta-se o mesmo, no preflight, nas métricas, no resumo do
projecto, no relatório e na ficha; sem ela não se sabe de onde se vem, e conta só a rota. Um
KMZ por nível da órbita é um voo, com a sua ida e a sua volta (`orbitLevelTimes`, que leva a
paragem, a espera e as fotos de cada ponto): se o nível mais longo não couber, o preflight
di-lo (`battery-orbit-level`) em vez de aconselhar a exportação por nível. Entre células do
mosaico o trânsito não é contado; entre as grelhas da dupla grelha é.

Totais de uma missão dividida em voos (`areaRouteStats`,
`src/mission/blocks.js`): «Distância total» e «Tempo na missão (sem
deslocação)» — no painel de métricas, nas estatísticas do relatório e no
resumo do projecto — são a soma do que cada voo voa: a rota do seu bloco
(a 3D, com seguimento de terreno), as suas `n − 1` inversões e, com «Em
todos», as paragens intermédias, o mesmo que cada KMZ leva em
`wpml:distance` e `wpml:duration` (§11); sem os troços do fim de um bloco
ao início do seguinte, que não se voam (cada bloco descola da sua base), e
sem trânsito. «Tempo total» é um só (`totalS` de `opsSummary`), nas métricas, no cartão 7, na
«Operação do dia» e no relatório: a soma dos voos com o trânsito de cada um da sua
base e, com o magnetómetro, o tempo no chão de cada voo. Por baixo do número diz-se
sempre o que entrou (`totalTimeNote`): «com deslocações», «com deslocações estimadas
(sem base marcada)» ou «sem deslocações», e «e 2 min no chão por voo». A soma dos voos
sem o tempo no chão, a que gasta bateria, chama-se «em bateria (soma dos voos)»
(`flownS`), e o voo mais longo é o maior deles. Sem base marcada, os voos por linhas e
os do magnetómetro contam uma deslocação estimada e as células das câmaras não contam
nenhuma: por isso a mesma área pode dar totais diferentes em «Bateria» e em «Linhas», e
o rótulo di-lo. A distância de cada voo é a da sua rota (`routeM`, `withRouteLengths`):
a que o KMZ voa, na tabela do cartão 4, no dia e no relatório, e a soma é a «Distância
total». Com o magnetómetro, a coluna «Linhas» dá à parte o comprimento só das linhas
(`lengthM`), as de controlo incluídas. Até Outubro de 2026, com
seguimento de terreno, os dois
totais vinham da rota de toda a área numa só peça (`terrainFollowLines`
sobre todas as faixas): contavam os troços entre blocos e uma inversão a
mais por bloco — no projecto de teste do E2E, 20 blocos de 500 m, 128,5 km
e 235 min para 116,3 km e 213 min voados (+10 %); o corte da serpentina
por área contava-os também sem seguimento de terreno (+0,8 % no
comprimento e +1,9 % no tempo, com 21 ligações e 21 inversões a mais).

Tempo de cada voo com o relevo (#178; `withReliefTimes`,
`src/mission/reliefTimes.js`): com seguimento de terreno, o tempo de um voo
no resumo da operação, no preflight, nas fichas, no dia de campo e no
relatório é o da rota 3D dele (`blocks3`), com os vértices, as paragens e o
contorno das zonas a não sobrevoar, o mesmo do seu `wpml:duration`. Era o do
plano em planta: num voo cheio, +1 % com ondas de 60 m de desnível a cada
800 m e +4 a +8 % com 120 m a cada 600 m, sem aviso. Com o magnetómetro o
modelo medido (§14) mede as linhas em planta; soma-se o que o relevo lhes
acrescenta, `(Σ (L₃ᴅ − L) + Σ (máx(0, l₃ᴅ − l₀) − máx(0, l − l₀)))/v`, com
`L` as linhas, `l` as ligações e `l₀ = lineChangeS · v/2` os metros que o
tempo por mudança de linha já inclui. Só o tempo mostrado e o aviso mudam: o
corte do magnetómetro e o `wpml:duration` dele ficam em planta.

Tempo útil por voo: o operador conta as baterias em minutos de voo por
conjunto já descontada a reserva com que aterra (15-20 %): no M300 RTK,
TB60 25 min e TB65 28 min, medidos no campo; nas outras aeronaves os
valores por omissão são estimativas (`src/mission/equipment.js`, marcadas
como tal). Cada tipo de bateria guarda esse tempo na Configuração
(equipamento, no browser); a missão escolhe o tipo e pode acertar o tempo
útil para o dia. Esse valor entra no motor como `batteryMin` com reserva
0, e todas as contas usam `útil = batteryMin · 60 · (1 − reserva/100)` =
`batteryMin · 60`: não há reserva aplicada por cima, em lado nenhum (a
reserva por omissão dos módulos puros é 0). Os projectos anteriores
guardavam a duração nominal e a reserva à parte (30 % por omissão); ao
abrir, `legacyUsefulMin` converte-as em tempo útil, `nominal · (1 −
reserva/100)` arredondado ao meio minuto (55 min a 30 % → 38,5 min), e a
reserva passa a 0 (`src/mission/projectMigration.js`). Baterias do projecto
(`aggregatePlans`): por VOO, porque missões separadas não partilham uma
bateria a meio — com blocos, `Σ max(1, ceil((tempo + trânsito) / útil))`
por bloco, cada um com o trânsito da sua base; numa rota única, `max(1,
ceil((tempo + trânsito) / útil))`. Contava-se `ceil(tempo / útil)` por
plano, sem trânsito nem blocos: 5 conjuntos para 6 voos (M2-G6). Com o
número de conjuntos da equipa conhecido, a lista de blocos avisa quando há
mais voos do que conjuntos (`flightsVsSets`), também numa rota única acima
do tempo útil. Com os conjuntos recarregados por dia também conhecidos, a
comparação é com o que cabe num dia (§4.4).

Divisão em blocos (`splitIntoBlocks`; modelo do UgCS "Large Projects" e do
DroneDeploy multi-flight): a grelha global mantém-se e é cortada em grupos
de faixas contíguas pela ordem de voo. Orçamento por área
`max(0,5 ha, maxAreaHa)`, com a área de cada faixa `≈ núcleo × spacing`,
sem o prolongamento (com 30 m de prolongamento os blocos saíam 12 % abaixo
do pedido, M2-G15). O modo «Linhas» da câmara e do LiDAR tem o corte
seguinte, e o do magnetómetro o da §14; o modo «Bateria» são os
blocos rectangulares ou os quadrados, abaixo.
Como os blocos partilham faixas adjacentes da mesma grelha, a sobreposição
lateral entre blocos mantém-se sem margens extra.

Corte por linhas da câmara e do LiDAR (`lineFlights`, `cutLines`,
`src/mission/lineFlights.js`; #173). O custo de um voo com as linhas `i..j` é
o que o preflight conta depois:

```
C(i, j) = Σ linhas/v + Σ ligações/v + (j − i) · v/1,7 + paragens + fixo + trânsito
trânsito = (d(base, primeiro) + r + d(base, último) + r) / v
```

com a base que `layoutBlocks` atribui ao voo (a de menor alcance visual no
pior caso) e o raio efectivo da zona dela. Sem bases marcadas, a base está
junto do voo: `(d(primeiro, último) + 2r)/v`, o mínimo de qualquer base com o
mesmo raio (desigualdade triangular), que fica em `selfTransitS` e que o preflight e as
métricas contam; `transitS` do bloco fica a 0, para não se somar duas vezes.
Escolhe-se, entre todos os cortes que respeitam a ordem das linhas:

1. o menor número de voos com `C ≤ útil`;
2. com esse número, o menor voo mais longo;
3. com esse máximo, a menor soma dos quadrados de `C`, para os outros voos
   também ficarem parecidos.

É programação dinâmica e não um enchimento voo a voo: `C` não cresce sempre
com `j` (o fim da linha seguinte pode ficar mais perto da base), pelo que
parar na primeira linha que não cabe pode dar voos a mais. Com o número de
voos mínimo, o número de voos que falta a partir de cada linha é um só, e
basta uma passagem por critério. A procura de `j` pára quando a rota, que
essa cresce sempre, com o menor trânsito possível passa do útil: cerca de
50 ms com 2500 linhas de 300 m. O corte na mudança de grelha da dupla grelha
é um dos candidatos: sai quando poupa um voo ou encurta o mais longo, porque
a ligação entre as grelhas conta em `C`. Uma linha que sozinha passe do útil
fica num voo só dela, com aviso, e não entra no equilíbrio dos outros. Uma
base atribuída à mão não entra no corte (a atribuição refere-se a blocos já
cortados); o preflight verifica-a.

Antes o voo enchia-se até ao útil sem trânsito e com a ligação vinda da
faixa anterior fora do teste. Em 30 casos simulados (6 equipamentos × 5
áreas, bases junto dos voos, zona de 100 m): 188 voos, 17 casos com voos
acima do útil (até 121 %) e últimos voos com 2 a 28 % da bateria; agora são
203 voos (+8 %), nenhum acima do útil.

Com seguimento de terreno (#178), a rota do plano inteiro é amostrada antes de
cortar (`reliefRouteFor`). Se algum voo do corte em planta, com o tempo do
relevo, passar do útil, corta-se de novo com o tempo de cada linha com relevo.
Não há volta entre o corte, as cotas das bases e o relevo: os pontos que o
relevo pede em cada linha não dependem da cota de referência nem dos blocos,
só o arredondamento das alturas a 0,1 m, que vale centésimas de segundo e que
1 s de folga cobre.

Lado do quadrado por bateria (`squareSideForBattery`): para um quadrado de
lado voado `L'`, `L'/s` faixas de `L' + 2o` (`o` o prolongamento), tempo
por passagem `(L'² + 2o·L')/(s·v) + 2L'/v + (L'/s) · v/1,7 + v/1,7` (as
paragens intermédias entram no termo em `L'²`), vezes as passagens, mais a
fiada de amarração uma só vez, `(1,5·L' + 2o)/v + v/1,7` (a faixa a meio e
a ligação até ela), igualado a `max(60 s · passagens, útil − trânsito)` e
resolvido como quadrática em `L'`; o lado do mosaico é `L = L'/(1 +
margem/100)`, porque a margem do bloco alarga cada célula `margem/100 ·
L/2` de cada lado (§3; com uma margem em metros `b`, `L = L' − 2·b`). Sem contar o prolongamento, a fiada e
a margem, um bloco «cheio» voava 101–127 % do tempo útil (M2-G1 da revisão
da matemática; com as três opções a 0 o modelo já dava 92–100 %). Limitado
a `maxSide` (500 m por omissão, conforto VLOS, piso 100 m), arredondado
para baixo à dezena, mínimo 50 m.

**Sentido de cada bloco (#184, #200).** Nas divisões em células com bases, cada
célula pode voar as mesmas linhas a começar noutros extremos (`flightPlanWays`,
`src/utils/geo/flightPlan.js`): a rota do plano com cada passagem no sentido contrário e, com a
célula em várias regiões, também a que a procura dá na imagem ao espelho. Com fiada
de amarração ou várias grelhas, cada rota conta também de trás para a frente, e na
dupla grelha e no nadir combinam-se as rotas de cada grelha; numa grelha só, isso
não muda a deslocação. Fica a de menor tempo de rota mais deslocação à base da
célula, do pior ponto da zona, se ganhar 2 s ou mais (`planArea`, `cellTransits`).

Uma rota não conta se tiver mais ligações fora da célula do que a do plano, se as
ligações entre grelhas fizerem mais metros fora da área (com 1 m de tolerância, mais
duas vezes o prolongamento) ou se a rota ou o caminho da base atravessarem mais zonas
a não sobrevoar. A base de cada célula não depende do sentido, e as células não dependem
das bases. Com o magnetómetro, nos «Blocos», o sentido não muda: vai nele o erro de rumo.

**Sem divisão, por linhas e por faixas.** Com «Voo único», a câmara e o LiDAR escolhem entre as
mesmas rotas, com a deslocação à base mais conveniente. Com «Linhas» (e num corte por área sem
células), o corte faz-se primeiro e não muda; depois cada voo escolhe entre quatro maneiras de voar
as linhas que tem: como estava, ao espelho, pela ordem contrária, ou as duas
(`flightsTowardsBases`, `src/mission/flightSide.js`). Fica a de menor tempo de rota mais
deslocação à base que o voo tem; entre as que empatam a menos de 2 s, a que começa mais perto. As
mesmas recusas valem aqui: mais zonas atravessadas, mais ligações fora da área, ou uma ligação mais
curta do que as que havia.

No magnetómetro vira-se o sentido em todos os voos ou em nenhum, para continuar alternado de linha
para linha e as linhas repetidas e de sentido contrário formarem os mesmos pares. Só a ordem se
escolhe voo a voo. Um voo com um número ímpar de linhas começa num lado e acaba no outro: pode
começar do lado oposto e acabar junto à base, com a mesma deslocação. As linhas de controlo voam-se
no fim, a começar pela mais perto, e a figura de calibração não muda. O voo que leva as linhas de
sentido contrário guarda a ordem delas.

Um voo já feito reconhece-se pelas linhas, qualquer que seja o sentido (`matchFlightLog`), e por
isso não perde a marca.

Trânsito no dimensionamento (`squareSideWithBaseTransit`,
`src/mission/baseLayout.js`): o lado não pode depender de onde estão as
bases — mover uma base refaria o mosaico e perderia as células
desactivadas e as atribuições. Dimensiona-se para uma base num CANTO do
bloco, com a zona: a serpentina começa e acaba em cantos do quadrado, e a
soma das distâncias do pior canto ao primeiro e ao último waypoint é no
máximo `(1 + √2) · L` (um canto adjacente e o oposto). Trânsito
`(2 · raio + (1 + √2) · L) / v`, e o lado é o maior `L` à dezena com `L ≤
squareSideForBattery(trânsito(L))` (o segundo membro decresce com `L`).
Uma base no bordo ou dentro do bloco cabe sempre; as mais longe vão ao
preflight bloco a bloco, com o trânsito real da sua base (secção 14). Com
o lado limitado pelo tecto (`maxSide`) sobra bateria e o trânsito não o
muda. Até Outubro de 2026 o trânsito era o da base única até à área (0
com a base dentro dela), e uma base longe encolhia todos os quadrados.

Mosaico de quadrados (`buildSquareMosaic`, `src/mission/squareMosaic.js`),
nas divisões por bateria e mosaico: quadrados de lado `L` recortados pela
área (e pelos buracos, que vão por célula para o plano); grelha deslocada
em 4 × 4 fracções do lado (2 × 2 acima de ~150 células, 1 × 1 acima de
~600), mais a grelha centrada antiga, escolhendo menos células, depois
menos tiras (`fillFrac < 0,25`), depois menos área em tiras; cada tira
funde-se no vizinho com mais fronteira comum se o conjunto couber numa
bateria (`cellFitsBattery`: o mesmo modelo, com a área `A` e a maior
extensão `W` da célula alargadas pela margem do quadrado em metros, `b =
margem/100 · L/2`, `(√A + 2·b)²` e
`W + 2·b`, `passagens · (A·a + W·b + v/1,7) + fiada + (2r + (1+√2)·W)/v ≤
útil`, com o prolongamento em `b`; no mosaico manual, `A ≤ 1,25 · L²`). Orientação: arestas paralelas
às faixas do ângulo usado (também o «Óptimo», que escreve o ângulo),
`mosaicOrientationForLines`; desligado, a orientação manual. Numeração em
serpentina. O mosaico antigo (`tilePolygonWithSquares`) mantinha quadrados
inteiros que saíam da área, e o plano voava-os inteiros.

Cada célula cabe no alcance visual (`cellDivision`,
`src/mission/cellDivision.js`, a mesma conta no painel e a partir de um
projecto). O critério é o dos «Blocos» do magnetómetro (§14): o menor círculo
que contém o voo tem raio até `R = alcance visual − raio da zona de descolagem`
(`flightRadiusFor`, no mínimo 150 m), e então há um sítio de onde o voo se vê
inteiro do pior ponto da zona.

- *Fusão das tiras.* Só se funde se o conjunto couber na bateria (ou em
  `1,25 · L²`) e em `R`. Antes olhava só à área: em 1200 × 25 m, todos os
  quadrados são tiras, e fundiam-se num voo de 1192 m com o M3E (500 m).
- *Lado.* Se uma célula não couber, fica o maior lado, à dezena e até 50 m, com
  que todas cabem, têm plano e não passam de 800. Vale também para o lado escrito
  à mão, e o cartão da divisão diz que lado ficou e porquê. Experimentam-se
  lados cada um 10 % abaixo do anterior, os mesmos seja qual for o pedido,
  saltando os que de certeza não cabem, o pedido incluído (um disco livre dentro
  da área garante uma célula com um quadrado inteiro desse lado); entre o primeiro que serve e o
  anterior (ou até mais um quarto, com 24 células ou menos) fica o maior que
  serve, à dezena. O lado baixava por passos de `√2` vezes o excesso, sem voltar
  atrás, que com margem saltavam por cima do que servia: 1500 × 1500 m com 250 m
  de alcance e 20 % de margem davam 180 m e 86 voos a quem pedisse 1000 m, e 100
  m e 238 voos a quem pedisse 800. Agora dão 180 m e 86 voos nos dois.
- *Área grande demais.* Se nenhum lado couber antes das 800 células, fica um
  perto do mais pequeno que esse limite deixa e que tenha plano, ou o pedido se
  nenhum tiver, e o cartão e o preflight dizem quantos voos não cabem, por quanto,
  e que a área se reparta por vários projectos. 9 × 9 km com 1000 m e 20 % de
  margem ficava com voos de 807 m de raio para 400 m, sem aviso no cartão; fica com
  490 m e 395 m.
- *Limite de células (#230).* Eram 400, e com 500 m de alcance uma área de
  10 × 10 km em «Bateria» recusava-se. Medido no browser com 400 e com 784 células:
  mudar a altitude leva 1,0 e 1,2 s sem bases (1,8 e 3,2 s com uma base por km²),
  desligar uma célula 0,9 e 1,1 s (1,6 e 3,4 s), exportar todos os voos 0,7 a 2,4 s
  sem parar o ecrã, e a página ocupa 65 e 90 MB. Acima de 800 não se mediu.
- *Medida.* `cellSight` (`src/mission/cellSight.js`) soma ao contorno da
  célula o que a rota passa dele (prolongamento, margem, linhas
  perpendiculares), por excesso. A fusão usa esta conta; o lado só baixa se o
  plano verdadeiro (`cellFlights`) confirmar que se passa de `R`.
- *Margem em metros (magnetómetro).* O modelo do quadrado conta a margem de um
  lado em cada direcção, como na célula de um canto. Uma tira, ou uma área do
  tamanho de um bloco, tem-na dos dois: 1200 × 25 m com 100 m de margem são
  30,6 ha voados, e contavam-se 7,5 (um voo de 38,4 min para 35 úteis). Cada
  célula estima-se agora com a margem dos lados que dão para o contorno
  (`cellWithMargin`), e a que não couber mede-se com o plano; se passar do tempo
  útil, o lado baixa 10 m de cada vez.
- *Buracos e zonas (magnetómetro, #228).* O modelo do quadrado também não conta as
  linhas que um buraco ou uma zona a não sobrevoar parte: cada troço é mais uma
  mudança de linha, e a ligação dá a volta. Com eles, as células da «Bateria»
  medem-se todas com o plano. Em 300 áreas ao acaso com um buraco: 2487 voos
  para 2491.

- *Linhas inteiras.* «Linhas» e «Área» não cortam pelo tamanho, só avisam.
  Experimentou-se acabar aí o voo na linha em que deixa de caber: com linhas quase
  do comprimento de `2R` os voos ficam com uma a três linhas (1760 × 1500 m com o R3
  e 1000 m de alcance: de 10 para 30 voos, para tirar 3 m de excesso; no
  magnetómetro, sem linhas de controlo). As divisões que cortam as linhas fazem a
  mesma área em poucos voos à vista, e é para elas que o aviso manda.
- *O que não cabe diz-se (`flightsOutOfSight`).* O cartão da divisão e o
  preflight medem os voos tal como ficaram contra `alcance − raio da zona`, sem
  o mínimo de 150 m a que a divisão ainda corta. O voo só com a figura de
  calibração mede-se à parte, da base de onde descola ou do centro dela (§14.1). Com 200 m de alcance e 100 m de
  zona só se vê até 100 m do centro do voo: o aviso diz a que raio a zona tem de
  descer, se isso chegar e ficar em 10 m ou mais (`zoneRemedyM`); senão, manda
  dividir.

Fora do critério ficam a grelha da âncora (as células são as do operador; o
cartão avisa das que não cabem) e, no corte, os desvios às zonas a não
sobrevoar. Os avisos contam-nos: o alcance mede-se na rota que se exporta
(`flownRoutes`, `src/mission/reliefTimes.js`), com e sem bases (`withFlownSight`,
#264), e um voo que só no contorno passa do alcance avisa. As bases
atribuem-se pela rota em planta.

Blocos rectangulares por bateria (`src/mission/batteryBlocks.js`, #174). Os
quadrados iguais sobram a meio, porque a área quase nunca é múltipla do
lado. No modo «Bateria» calcula-se também uma divisão em faixas ao longo das
linhas, cada uma cortada em voos, e fica a de menos voos:

1. *Linhas e cortes.* As linhas são as da régua global (§3). Um corte através
   delas cai a meio de duas, pelo que dois cortes distam um múltiplo do
   espaçamento, nenhuma linha se voa duas vezes e a distância entre linhas
   não muda de um bloco para o outro.
2. *Larguras das faixas.* Programação dinâmica sobre limites candidatos
   (divisões iguais, uma malha de 12 passos por tecto, os vértices), com o
   número de voos por custo e `(Σt/T)²/n` a desempatar. As faixas não têm de
   ter a mesma largura. Numa área côncava ou com buracos experimenta-se
   parti-la à altura de cada reentrância, e cada parte tem as suas faixas.
3. *Voos de uma faixa.* Juntam-se linhas enquanto o tempo estimado couber em
   `T` e a extensão no tecto; troços separados são voos separados até se
   juntarem. Depois, com o mesmo número de voos, procura-se por bissecção o
   menor tempo do mais longo, e os voos ficam parecidos.
4. *Bocados.* Um bloco junta-se ao vizinho com mais fronteira comum quando
   cabem os dois num voo e no tecto; um bocado sem linha própria junta-se
   sempre (e pode passar do tecto no máximo um espaçamento).
5. *Confirmação.* O tempo de cada bloco é o do plano verdadeiro
   (`planArea`: faixas, prolongamento, ligações, inversões, paragens, fiada,
   passagens, margem), mais o tempo fixo do voo (as duas calibrações do IMU
   da L3) e o trânsito `(2r + d₁ + d₂)/v` de uma base no PIOR canto do
   rectângulo do bloco, com `d₁` e `d₂` as distâncias desse canto ao
   primeiro e ao último waypoint. Num quadrado de lado `L` isto é no máximo
   o `(1 + √2)·L` de `squareSideWithBaseTransit`. O que passar do tempo útil
   refaz-se com menos folga ou parte-se em dois.
6. *Dois cortes e nova fusão (#201).* Numa faixa com braços, uma peça pode levar
   linhas de voos diferentes. Calcula-se a divisão cortando só onde os voos acabam e
   outra vez cortando também onde começam (a segunda só quando há por onde), e fica a
   de menos voos; em empate a primeira, que é a dos projectos já gravados. Em cada
   uma, os blocos vizinhos que cabem num voo com o tempo do plano verdadeiro e no
   tecto juntam-se no fim (`mergeConfirmed`, no máximo 40 uniões confirmadas). Em
   1798 áreas ao acaso: 27 340 voos passam a 26 980, com mudança em 229 áreas.

Os blocos medem-se em planta, com uma base no pior canto do próprio bloco. Com o
seguimento de terreno, as subidas somam tempo a cada voo, e uma base fora do
bloco soma deslocação: um bloco cheio pode passar do tempo útil.
`split.slackPct` (0 por omissão, até 30) deixa essa folga: os blocos
dimensionam-se com `útil / (1 + folga)`.

*Folga automática (#228, `withAutoSlack`, `src/mission/areaPipeline/batteryDivision.js`).*
A divisão feita com a folga pedida voa-se até ao fim, com as bases, as zonas de
descolagem e o relevo (`flightsOnDivision`, a mesma cadeia do plano). Se um voo
passar do tempo útil, refaz-se com mais folga até caberem todos ou, quando é o alcance
visual que limita os blocos, com um lado máximo menor. O valor pedido é o mínimo, e o
aplicado é um resultado: o cartão da divisão e uma nota do preflight dizem-no, e não se
grava no projecto. Quando a procura não encontra nenhuma que sirva, fica a divisão
pedida, com o aviso da bateria.

- *Procura (`slackSearch`, `src/mission/slackSearch.js`).* Uma folga pode servir
  entre duas que não servem, porque os blocos mudam de forma. Experimenta-se a que se
  estima precisa, depois o dobro e a de 30 %; achada uma, procura-se a meio, abaixo dela,
  outra com menos voos (em empate, menos folga). São no máximo quatro divisões, com a
  pedida, e 300 voos ao todo. Com o pior voo mais de 40 % acima do tempo útil não se procura.
- *O que os voos já feitos dizem (`divisionNeeds`, #262).* Do pior voo, com a
  deslocação `t` e o trabalho `W`, cabe a parte `q = (útil − t) / W`. A divisão conta
  com a deslocação de um canto do bloco, `c`, que diminui com o lado: os blocos têm de
  ter `(útil − t) + c·√q` planeados, e a folga precisa é `útil / isso − 1`. Experimenta-se
  1,1 vezes esse valor, e não se procura se for maior do que 60 % (36 % na procura
  automática, com blocos rectangulares, que enchem o tempo útil). E o voo planeado
  mais comprido diz até que folga cabem todos: as folgas abaixo dela contam como a
  mesma divisão e não se fazem. É uma aproximação: em 4898 pares de folgas
  seguidas ensaiados, 404 mudavam o número de voos onde ela dizia que não.
- *Lado máximo (`sideSearch`, #262).* Se aos blocos da maior folga experimentada ainda
  sobra 20 % do tempo com uma base ao pé, não é a bateria que os limita, e a folga
  não os muda. Baixa-se então o lado máximo: o primeiro é `0,9·√q` do lado de agora,
  porque o trabalho vai com o quadrado do lado, e cada um 0,9 do anterior, até metade do
  lado de agora e quatro divisões; achado um, experimenta-se a meio do anterior. A
  procura automática só o faz com `q ≥ 0,65`: abaixo disso são muitos mais voos, e quem
  decide é o operador, no botão do preflight.
- *Tempo.* Cada divisão custa entre centésimos e segundos, e a procura corre a cada
  alteração. O tecto (1,5 s em cada parte da procura automática, 4 s no botão) é sobre
  uma estimativa, `8 ms·√(pontos × vértices)`, e não sobre o relógio: o mesmo projecto
  tem de dar os mesmos blocos em qualquer computador, no painel e no motor. As
  últimas 32 divisões por bateria guardam-se (`areaCells`), e o botão, a comparação das
  divisões e o desfazer aproveitam-nas. Quando a folga que se estima precisa não passa
  de 25 %, há quase sempre uma que serve: até a achar, o tecto do tempo não conta, e o
  dos voos planeados é 1200.
- *Alcance visual.* Mais folga, ou um lado menor, só faz blocos menores, cortados com o
  mesmo critério. Uma divisão que se via toda das bases não se troca por outra que não se
  vê.
- *Mover uma base pode mudar os blocos*, e carregar o relevo também, quando muda a
  folga. As células desligadas e as bases à mão guardam a divisão em que se
  escolheram e passam para a nova por sobreposição (§4.2). Nem umas nem outras contam
  na folga, que supõe em cada bloco a base que lhe calha: clicar num bloco não refaz os
  outros. Se uma base à mão fizer um voo passar do tempo útil, fica o aviso, com o
  botão da folga.
- *Bases propostas (#262).* As bases que «Propor bases» acrescenta gravam-se com
  `proposed: true` e não contam na folga (`countedBases`): fizeram-se para os blocos que
  havia e, se contassem, a deslocação mais curta dava blocos maiores, que elas já não
  viam inteiros. Aceitar a proposta não muda os blocos, e arrastar uma base proposta
  também não. Uma base proposta pode ficar longe do seu bloco e o voo passar do tempo
  útil: fica o aviso, com o botão da folga. Mudar as bases do operador muda os blocos como
  antes; os que uma base proposta deixe de ver voltam a entrar na proposta seguinte.
- *Efeito.* Nas 7450 combinações de câmara e LiDAR em «Bateria» da matriz de missões,
  244 tinham voos acima do tempo útil, todas pela deslocação à base (numa delas só
  com o relevo somado). Nenhuma fica com eles: 40 041 voos passam a 41 016.
- *Botão do aviso.* Quando fica um voo acima do tempo útil, o preflight faz a
  procura comprida (`blockSlack`, `src/mission/batteryPlan.js`: até 20 divisões, e 12
  à procura de menos voos), com todas as bases e as escolhas à mão, e a mesma procura do
  lado. Só aparece se houver uma folga, ou um lado, com que todos os voos cabem. Aqui
  sobe-se até seis folgas pelo que falta ao pior voo; se a de 30 % não servir por
  mais de 10 %, desiste-se da folga, e senão experimentam-se as abaixo dela.

O tecto («Lado máx. (VLOS)») vale nas duas direcções, e baixa até o voo de um
quadrado com esse lado caber em `R`. Se ainda assim algum bloco não couber,
ficam os quadrados. A margem em % continua a referir-se ao lado do quadrado de uma
bateria, igual em todos os blocos.

Escolha (`chooseBatteryMosaic`): menos voos; em empate, os rectângulos só
quando os seus tempos são mais iguais (desvio-padrão menor em mais de 0,5 %
do tempo útil). Os quadrados só contam se os seus tempos verdadeiros couberem
no tempo útil: o lado sai de uma fórmula, e com tiras fundidas alguns
passavam. Nesse caso podem ficar mais voos do que os quadrados, todos dentro
do tempo útil. Com a orientação escolhida à mão e no magnetómetro (em que
cada bloco leva as suas linhas de controlo) ficam os quadrados.

Efeito nas 30 combinações da revisão (seis conjuntos, cinco áreas de 1,2 a
6 km²): 303 voos com quadrados, 275 agora. Sem o M3E, 231 para 203; no M3E
nada muda, porque o tecto de 500 m manda nas duas direcções e o número de
quadrados já é o mínimo. O protótipo do #174 dava 238 com blocos de
500 × 1000 m no M3E, em que o canto fica a 559 m do centro, fora do alcance
visual, e com a base no melhor sítio em vez do pior canto. Em 495 áreas ao
acaso (côncavas, com buracos, dupla grelha, margem, fiada, zonas a não
sobrevoar): 13 260 quadrados para 11 492 voos (−13 %), nenhum acima do tempo
útil, sem vazios nem sobreposições. Em 16 delas há mais voos do que quadrados,
sempre porque estes passavam do tempo útil (até 120 %).

Projectos gravados: a divisão de uma versão anterior não se refaz. Um ficheiro
de outra geração (`split.mosaic` diferente de `MOSAIC_VERSION`, 4) abre com a
divisão de agora, e o cartão da missão di-lo. Da 3 para a 4 só mudou a «Bateria» do
magnetómetro (§14), e só ela se diz ou se guarda. As escolhas do operador (células
desligadas, bases à mão) gravam-se com os blocos em que foram feitas e passam
para os de agora por sobreposição (§4.2); as que vêm só com o número, sem esses
blocos (até à 1.6.0), ou com eles estragados, saem: as células voltam a ser
voadas, as bases são as automáticas, e a nota pede para as escolher outra vez.
Grava-se com o projecto (`divisionNote`: `dropped` com escolhas que saíram,
`redone` só com a divisão outra) até o operador a dispensar. Numa área que já vem
em células (partes importadas, grelha da âncora) os números são os dessas
células, que estão no ficheiro, e as bases à mão ficam. Um ficheiro com
`confirmChoices` foi gravado por uma versão intermédia, que refazia a divisão
antiga: as escolhas trazem os seus blocos, mantêm-se, e continua o pedido para as
confirmar.

Ids dos blocos: o da célula no mosaico (`índice + 1`), estável ao
desactivar outras células (a «célula N» do mapa e do preflight). Os
ficheiros exportados levam o rótulo do voo (A-1, B-3: §4.1 e §11.3).

### 4.1 Bases múltiplas e zonas de descolagem

Módulos `src/mission/takeoffZones.js`, `src/mission/bases.js`,
`src/mission/baseLayout.js`. Uma área de 5-10 km² voa-se de várias bases;
o operador marca cada uma como um ponto (A, B, C...), mas no campo descola
a 20-100 m dali. Cada base é uma ZONA de raio `r` (equipamento, 100 m por
omissão, ou o raio próprio da base) e o planeamento usa o pior caso:

- cota de referência = a MÍNIMA do relevo na zona (centro e anéis a cada
  10 m em 16 azimutes); descolando em qualquer ponto da zona o voo fica
  entre 0 e +ganho metros acima do planeado, `ganho = máx − mín`;
- junto a uma corta, o raio reduz-se ao maior anel em que o desnível
  acumulado é ≤ 10 m (equipamento), e regista-se o anel e o desnível que o
  limitaram;
- alcance visual no pior caso de um bloco = vértice mais afastado do
  invólucro convexo (célula e waypoints) + `r`; trânsito como acima.

Atribuição: a escolha manual do operador (`blockBase`), senão a base de
menor alcance visual no pior caso (`assignBlocksToBases`). As atribuições
manuais guardam a disposição de blocos em que foram feitas (mosaico,
grelha ou corte), com as células e o contorno da área, na sessão e no
projecto; refeito o mosaico, passam dela para os blocos novos por
sobreposição (§4.2). «Propor bases»
(`proposalTargets`, `proposeBases`, `applyProposal`; de uma vez em
`proposeMoreBases`, em fatias em `createBaseProposalRun`) corre a cobertura
gulosa de `proposeBases` só sobre os blocos que nenhuma base vê inteiros e,
com relevo, os que a sua vê com aviso (abaixo; as bases do operador não se
mexem), com o máximo de voos por base da
Configuração (0 = sem limite); as bases novas recebem os rótulos livres
pela ordem do primeiro bloco que servem. Sem máximo, cada bloco vai para a
base que o vê mais de perto (`nearestProposal`): a gulosa escolhe os sítios, e
dava os blocos ao primeiro que os cobria, mesmo com outro escolhido depois ao pé
deles. Só fica atribuído o bloco que a atribuição automática daria a outra base; os
outros continuam automáticos e seguem as bases quando se arrastam. Com um máximo,
os blocos ficam atribuídos à base que a proposta lhes deu, e os blocos que uma base do operador já via ficam
nela: os que estão mais perto de uma base nova atribuem-se-lhe à mão, e só
esses (#202; antes passavam para a nova, por cima do máximo, em 66 de 185
propostas ensaiadas). Uma base do operador que tenha mais voos do que o
máximo continua com eles, e a proposta di-lo (`overLimit`). Diz também que bases do
operador ficam sem voos (`idle`), porque as novas vêem tudo de mais perto, e porque há
duas bases a menos de 35 % do alcance visual uma da outra (`near`, `proposalNotes`):
nenhuma alcança sozinha os voos das duas, o máximo de voos, o rádio ou a vista, ou uma
que o operador marcou e que a nova dispensa. A proposta nunca retira uma base dele. Voos: base a base pela ordem dos
rótulos e, em cada base, pela ordem do mosaico: A-1, A-2, B-3.

«Atribuir blocos a esta base» é manual: o botão da base (ou o clique no seu
pino) selecciona-a, e cada clique num bloco do mapa (o rótulo, a célula do
mosaico ou, nas faixas, o contorno do bloco) passa-o para ela por
atribuição manual (`blockClickTarget`: um bloco que já é dela fica). Nada
muda sozinho; um bloco para lá do alcance visual da base passa na mesma e o
preflight avisa voo a voo. «Terminar», Esc ou um novo clique no pino
desseleccionam; cada clique é um passo do Ctrl+Z. O cartão 5 lista os voos com a base
atribuída, à mão ou pela proposta, que não mudam ao arrastar uma base: «×» devolve um à
base mais próxima e «Atribuir voos à base mais próxima» devolve todos (com voos feitos,
depois da pergunta). Com blocos por bateria o
limite é geométrico: um bloco de lado L só fica todo dentro do VLOS de uma
base se o vértice mais afastado + `r` ≤ VLOS; com a base no canto comum de
quatro blocos, L·√2 + `r` ≤ VLOS (com 1000 m e `r` = 100 m, L ≤ 636 m).

Bons sítios na proposta (`src/mission/baseSites.js`, com relevo sobre a
área, com ou sem seguimento de terreno). A prática da equipa é descolar de
um sítio PLANO ou de um dos pontos mais ALTOS da área, nunca de um baixo,
por causa da ligação rádio (Mata de Vilar, Lousada: monte pequeno com
árvores altas, sinal perdido com o drone do outro lado). Uma regra anterior
desta mesma versão (`lowSiteRule`) preferia sítios baixos para evitar
alturas relativas pequenas com seguir terreno; saiu: alturas relativas
pequenas ou negativas a partir de uma base alta são aceitáveis, o aviso de
altura relativa (< 20 m, `MIN_SAFE_REL_M`) e as verificações de folga ao
solo já falam, e a proposta não troca o rádio nem a vista por elas.

- **Sítio utilizável** (`siteInfo`): relevo no ponto, e a zona de
  descolagem (`computeTakeoffZone`, raio e desnível do equipamento) com o
  raio efectivo ≥ `SITE_MIN_ZONE_FRAC` = 50 % do pedido — há chão plano
  para descolar à volta. Uma encosta ou a crista íngreme de uma cumeada não
  servem.
- **Candidatos**: os de sempre (vértices, pontos médios das arestas,
  centróides dos blocos e centros dos seus menores círculos envolventes: num
  bloco comprido ou em bico só do centro do círculo o bloco se vê inteiro, e
  é lá que fica a base de um bloco maior do que o VLOS) e os altos do relevo (`highPointsStepper`): uma
  grelha de `SITE_HIGHPOINT_GRID_M` = 100 m, alinhada a múltiplos de 100 m
  (não depende da caixa), sobre os blocos e uma margem igual ao VLOS; entram
  os máximos locais (nenhum dos 8 vizinhos mais alto) e os patamares planos
  (desnível do nó e dos vizinhos ≤ desnível máximo da zona). Por bloco, os
  `SITE_HIGHPOINTS_PER_BLOCK` = 3 mais altos (depois os mais planos) que o
  vêem inteiro dentro do VLOS, utilizáveis e a pelo menos 2 nós uns dos
  outros; a união vai para a proposta. Acima de 40 000 nós o passo cresce.
- **Rádio e vista por par candidato/bloco**: bacia de visão GROSSEIRA
  (§4.3) a partir do ponto do candidato e de `SITE_EYE_DIRS` = 8 pontos na
  beira da sua zona (`siteEyes`; só o ponto com vegetação somada ao relevo),
  fica a melhor (mais à vista, depois melhor rádio) — grelha de `SITE_VIEW_GRID_M` =
  60 m, relevo lido a `SITE_VIEW_STEP_M` = 20 m (sem descer à resolução do
  MDT), 60 % da 1.ª zona de Fresnel a 2,4 GHz desde a antena do comando,
  altura dos olhos e do comando da Configuração, vegetação da missão (só
  com MDT ou relevo global) e a cota do drone como nas bacias de visão: com
  seguir terreno `relevo + AGL`, sem ele `cota da zona do candidato +
  altura`. Fracção com o rádio livre = pontos sem intrusão na zona de
  Fresnel (os tapados contam como em risco) / pontos do bloco; fracção
  visível idem. As bacias finas (25 m, 10 m) ficam para o painel, o mapa e
  o preflight, já com as bases escolhidas.
- **Aceitação e escolha**: um bloco aceita um candidato quando a fracção com
  o rádio livre é ≥ `SITE_RADIO_OK_FRAC` = 95 %. `proposeBases` recebe a
  regra pelo gancho `site = { info(ponto), view(ponto, bloco, info),
  accepts(view) }` (o módulo não sabe de relevo) e corre a gulosa sobre a
  cobertura aceite (um sítio dá uma só base: os blocos que um passo
  seguinte lhe atribua juntam-se a ela, nunca uma segunda base no mesmo
  ponto; no fim, uma consolidação desfaz as bases cujos blocos todos
  passem para outras já escolhidas, dentro do VLOS, com o sítio aceite ou
  o rádio pelo menos tão bom, e sem passar o limite de voos); desempates, por esta ordem: mais blocos; maior fracção
  média com o rádio livre dos blocos que serviria (pesada pelos pontos, ±0,5
  %); maior fracção visível (±0,5 %); os blocos mais difíceis (como sem
  regra); o sítio mais alto (cota no ponto, ±0,5 m); o mais plano (desnível
  da zona, ±0,5 m); o mais perto. Os blocos que nenhum candidato aceite
  cobre recebem, numa segunda volta, o melhor sítio que os vê (utilizável
  primeiro, depois rádio, vista, mais blocos, cota, desnível) com
  `siteOk: false`, contado no painel («sem sítio com o rádio livre em 95 %
  …»): as bacias de visão e o preflight avisam. Sem relevo não há regra e a
  proposta é a de sempre.
- **Relevo inclinado e propostas repetidas** (`src/mission/baseProposal.js`). A
  proposta dá as voltas que forem precisas e fica com a melhor, vista com as
  bacias finas do painel: menos voos fora do alcance, menos voos com aviso,
  menos bases, e mais à vista. Se com os sítios planos ficarem voos com aviso,
  procura também sítios com uma zona de `SITE_SMALL_ZONE_M` = 10 m: a 20 m de
  altura, num relevo inclinado, os poucos sítios com 50 m planos não vêem os
  voos. Nesses sítios descola-se junto da marca (o preflight diz o raio da
  zona). Ao propor de novo, se de uma base da proposta anterior já se vê mal
  algum voo (mudou a altura, o relevo ou a divisão), a proposta tenta também
  sem as bases dela; as que o operador marcou ou arrastou, e as de onde já se
  voou, ficam.
- **Voos com aviso (#269,** `src/mission/baseSight.js`**).** Um voo que a sua base
  alcança mas vê com aviso de vista ou de rádio também pede base, se a base não
  lhe foi atribuída (à mão ou por outra proposta). O critério é o do preflight: a
  bacia fina do painel (§4.3: a mesma grelha, o mesmo passo e resolução do relevo,
  a mesma procura do olho na zona) com uma fracção ≥ `VIEWSHED_WARN_FRAC` tapada,
  ou à vista com o rádio em risco. Por ordem:
  1. se outra base já marcada o alcança e o vê sem aviso, passa para ela (a mais
     perto, dentro do máximo de voos), sem base nova;
  2. senão entra na cobertura, só com os candidatos que na bacia grosseira o vêem
     melhor do que a base que tem. Melhor é o aviso acabar, ou melhorar a vista ou
     o rádio (mais de `SITE_FRAC_TOL`) sem piorar o outro;
  3. o sítio escolhido confirma-se com a bacia fina. Se afinal não for melhor, sai, e
     a gulosa repete-se; ao fim de `SITE_FINE_TRIES` = 3 sítios o voo fica onde está.

  Um voo sem atribuição que passava para uma base nova só por ela ficar mais perto,
  e a via pior e com aviso, fica atribuído à base que tinha. O painel diz quantos
  voos passaram para outra base marcada (`reassigned`) e quantos continuam com aviso
  (`stillWarned`). Sem relevo, ou sem bases marcadas, nada disto corre.
- **Agendamento** (`createBaseProposalRun`, hook `useBaseProposal`): com bases, as
  bacias finas dos voos (um ponto por passo); os
  blocos sem base que os veja, a grelha dos altos (uma linha por passo), a
  escolha dos altos (um bloco por passo), a cobertura (um candidato por
  passo), as zonas (uma por passo), as bacias grosseiras (um ponto da
  grelha por passo) e a gulosa no fim; fatias de 12 ms separadas por um
  `setTimeout`, com «A propor bases… N %» e «Cancelar» no painel. Uma
  edição a meio (blocos, bases, atribuições, relevo) cancela a corrida; as
  bases só mudam no fim, num passo do Ctrl+Z. O resultado não depende das
  fatias (testado contra o cálculo de uma vez). Medido em Node, relevo
  analítico: 9 blocos de 660 m em ~35 ms, 150 blocos de 300 m em ~270 ms,
  passo indivisível mais longo ≤ 10 ms; no browser, MDT importado: 9 blocos
  em ~0,1 s e 163 blocos de 175 m em ~0,75 s, fatias até 20 ms (a última
  com a gulosa). Com bases marcadas somam-se as bacias finas: 150 blocos de 300 m
  com duas bases, em Node, passam de ~190 para ~480 ms, com as mesmas fatias.

Ctrl+Z: as edições das bases (marcar, arrastar, retirar, raio da zona,
atribuir um bloco, propor) entram no mesmo histórico das edições da área e
das células (`useAreaGeometry`, até 100 passos). Cada passo é o estado
inteiro de antes da edição — área, células desactivadas com a disposição a
que se referem, bases e atribuições —, e um Ctrl+Z desfaz a última edição
de qualquer tipo, pela ordem. O raio escrito tecla a tecla num campo é um
só passo (até o campo perder o foco). O mapa diz o que cada Ctrl+Z desfez e cada Ctrl+Y refez
(`editText`, em `src/mission/undoText.js`): compara o que o passo guardou com o que lá estava, ou,
num parâmetro, num modelo ou numa divisão, usa o nome que o passo leva. A mudança de um parâmetro
que não perde voos feitos não é um passo, e sem isto o Ctrl+Z a seguir tirava outra coisa em
silêncio. Uma importação fica marcada no passo (`imported`), para se dizer «importada» e não
«desenhada». As setas seguidas na mesma pega ou no mesmo vértice são um só passo, até se escolher
outra coisa ou se desfazer: depois de um Ctrl+Z, a tecla seguinte começa outro.

Ctrl+Y ou Ctrl+Shift+Z (#280): cada passo desfeito fica guardado com o estado que havia, zonas de
fora da área incluídas, e refazê-lo repõe esse estado e devolve o passo ao histórico. Uma edição nova esvazia essa pilha, e abrir outro
projecto também. O que um passo mudou fora da geometria (um modelo de missão, a proposta de uma
densidade, a altura de uma missão importada, o azimute alinhado com um lado) refaz-se campo a campo:
o que se mudou depois de desfazer fica. Cada medida de um rectângulo já posto (comprimento, largura,
orientação, filas e colunas) é um passo, com as teclas seguidas no mesmo campo. «Repor tudo»
desfaz-se, mas não se refaz. Os parâmetros escritos nos outros campos (altura, sobreposição,
divisão) não são passos do histórico: nem se desfazem nem se refazem. Durante um desenho as duas teclas não fazem
nada, e num campo de texto são do browser.

### 4.2 Mosaico refeito: atribuições e células desactivadas

Módulo `src/mission/cellCarryOver.js`. O mosaico refaz-se ao mudar o
ângulo das faixas, o lado, a orientação, o tempo útil ou a área; antes, as
atribuições manuais e as células desactivadas perdiam-se em silêncio. A
regra:

1. Mesma área? A área nova e a antiga têm de ter em comum pelo menos metade
   da MENOR das duas (contornos exteriores). Abaixo disso a área foi
   substituída — um desenho ou uma importação noutro sítio — e nada passa.
   Uma área deslocada inteira (todos os vértices com o mesmo deslocamento em
   metros, ±1 m: a pega de mover; também uma cópia exacta noutro sítio) é a
   mesma área, e as células antigas acompanham o deslocamento antes da
   comparação. Uma área rodada (secção 3.2) compara-se como está.
2. Cada célula nova herda a base escolhida à mão da célula antiga que cobre
   pelo menos metade da sua área (no máximo uma, as antigas não se
   sobrepõem). Sem essa célula fica com a atribuição automática.
3. Uma célula nova fica desactivada quando as antigas desactivadas, todas
   somadas, cobrem pelo menos dois terços da sua área
   (`OFF_MIN_FRACTION`, #193). Até à 1.6.0 exigia-se que uma só cobrisse
   metade, e quatro blocos desligados voltavam a ligar-se quando os blocos
   cresciam. Cada célula é decidida pela área e não por quantas antigas a
   cobrem, e o erro tem um limite dos dois lados: nunca se desliga mais de um
   terço de área que se voava, nem se volta a voar uma célula com mais de dois
   terços desligados. Somar com metade, o critério até à 1.6.0,
   muda menos área no total mas desliga mais da que se voava, e essa é a que
   obriga a voltar ao campo. Em divisões por bateria refeitas ao acaso (outro
   tempo útil, outro ângulo), em hectares:

   | critério | voltam a ser voados | deixam de o ser |
   | --- | --- | --- |
   | uma a uma, metade (antes) | 3842 | 1138 |
   | somadas, metade | 2367 | 1581 |
   | somadas, dois terços | 3631 | 680 |

   O que não passa inteiro, a mais de 1 % da mais pequena das células em causa
   (`OFF_WHOLE_TOL`), diz-se no cartão
   4 nos dois sentidos («{x} ha voltam a ser voados e {y} ha deixam de o
   ser»), até o operador o dispensar, mexer numa célula ou o mosaico mudar. A
   tolerância era de 1 % do total desligado: com 179 de 180 células de 200 m
   desligadas, passar a 260 m voltava a voar duas (4,45 ha) sem o dizer.
4. As atribuições manuais que nenhuma célula nova herdou contam-se, e o
   cartão 5 (Bases e segurança) diz quantos voos tinham a base atribuída, à mão ou por
   «Propor bases», e a nova divisão desfez, até o operador o dispensar ou o mosaico mudar de novo.

Entre dois cortes por linhas («Linhas», por área ou em blocos do
magnetómetro) a regra 2 conta as linhas em comum e não a área (#202,
`matchLines`): o voo novo herda do antigo que voava mais de metade do
comprimento das suas linhas (1 m a mais, `CARRY_LEAD_M`). Os contornos destes voos sobrepõem-se, e na dupla
grelha a atribuição alastrava a voos da outra grelha. Uma linha antiga vale
pela faixa de um espaçamento à volta dela, para o espaçamento e o ângulo
poderem mudar; com duas grelhas no corte novo só contam as linhas da mesma
direcção (±45°), e a passagem nadir, que repete as linhas da primeira, só conta
consigo. Em 40 áreas de várias formas, com a velocidade, a bateria, o ângulo
ou o espaçamento mudados (8 805 atribuições), as que iam parar a voos com menos
de 40 % das linhas do voo de partida passaram de 6 708 a zero, e as certas de
5 853 a 6 655. Perdem-se mais quando o ângulo muda 30° (1 149 em 1 761, eram
1 056), que antes passavam para voos de outras linhas; contam-se como as outras
(regra 4).

No magnetómetro só contam as linhas do levantamento (#268). A figura de calibração
sai das duas disposições antes de se compararem: um projecto gravado quando ela ia à
cabeça do primeiro voo abre com ela num voo seu e os outros um número acima, e cada
base fica no voo que faz as mesmas linhas. O voo da figura não dá nem herda nenhuma.
As linhas de controlo também não contam, nem no espaçamento: estão várias vezes mais
longe umas das outras, e num voo de duas ou três linhas a faixa de cada uma tapava os
voos ao lado, que herdavam a base dele. A chave da disposição marca o voo só com a
figura (`blockLayoutKey`).

Os contornos valem para o mosaico e a grelha da âncora (células), entre um
mosaico e um corte por linhas, e para os projectos gravados sem as linhas. Sobreposições por
Sutherland–Hodgman num plano local em metros quando uma das células é
convexa (quase sempre: quadrados), turf.intersect nas outras; ~150 células
todas atribuídas em poucos milissegundos.

As escolhas ficam sempre guardadas na disposição em que o operador as fez
(`src/mission/splitChoices.js`, #192): `key`, as células `{id, ring}` (num
corte por linhas também `lines`, os extremos de cada linha, e `nadirFrom`) e o
contorno da área. As da divisão de agora calculam-se dela, numa só passagem,
e nunca a substituem; passar de disposição em disposição somava o erro de
cada passagem. Assim, voltar à divisão de partida repõe as escolhas exactas,
e o corte por linhas, que muda quando o relevo falta (ao abrir um projecto,
ou enquanto se recarrega a meio da sessão), acaba com cada atribuição no seu
voo. Só uma escolha nova muda a disposição guardada, com as que passaram até
ela. A área editada passo a passo leva a disposição consigo
(`followArea`): o contorno passa a ser o de agora e, movida inteira, as
células deslocam-se com ela; substituída por outra (regra 1), as escolhas
deitam-se fora. Sem blocos (divisão desligada, área a ser redesenhada) ficam
como estavam. Um Ctrl+Z repõe as escolhas com a sua disposição.

O projecto grava as escolhas dessa disposição (`blockBase`,
`disabledTiles`), e não as calculadas para a divisão de agora, com a
disposição ao lado (`blockBaseLayout`, `disabledTilesLayout`: a chave, o
contorno e só as células com escolhas). Um número que
a disposição não tem sai das escolhas, e as outras ficam (`dropUnknown`); conta no
aviso do que não passou, um bloco pela área média dos outros. Um projecto
anterior, sem estes campos, ou com eles estragados (falta a chave ou o contorno,
não há nenhuma das células escolhidas, ou há coordenadas que não são números)
abre sem essas escolhas, e a nota do cartão 1 di-lo (§4). `planFromProject.js` faz a mesma passagem.
Em 80 áreas por linhas com relevo, uma atribuição gravada e reaberta ficava no
seu voo em 56, passava para o vizinho em 18 e perdia-se em 6; agora fica nas
80.

Os modos de rota única (corredor, circular, fachada, órbita, inspecção, e
a área sem blocos) usam uma base de referência: a mais próxima da sua rota
ou geometria (`nearestBase`), a primeira pela ordem dos rótulos sem rota.
Com uma só base é sempre ela. Na área sem blocos, no corredor e no
circular a cota é a mínima da zona dela (`baseZoneFor`, com o raio e o
desnível do equipamento): o corredor e o circular usavam a cota do PONTO
da base, e descolar na mínima da zona baixava o voo até ao desnível da
zona (M2-T6).

Com várias bases marcadas, uma rota só sai de uma delas, e as alturas e o
contorno das zonas do ficheiro só valem dali. `takeoffBases.js` diz de qual
sai cada voo do separador aberto (`takeoffFlights`): é o que mostram o
painel das bases, o mapa (o rótulo `A-1`, e esbatidos os pinos sem voos), as
métricas, que contam as bases de onde se descola e não as marcadas, e o
nome do ficheiro (§11). O preflight di-lo numa nota (`takeoff-base`), e mede de
cada uma das outras a recta ao primeiro waypoint do ficheiro e a do último
de volta (`takeoffAmong`): se cruza uma zona a não sobrevoar, avisa
(`takeoff-other-crosses`); se passa a menos da distância pedida, também, com
a medida (`takeoff-other-near`). Na área a volta só conta quando a missão
acaba a regressar ou parada no fim. Na face e na órbita com a descolagem no
chão do alvo não se diz nenhuma.

### 4.3 Bacias de visão e ligação rádio

Módulos `src/mission/viewshed.js` (linha de vista, grelha do bloco),
`src/mission/viewshedPlan.js` (trabalhos, resumos, faixas do mapa) e
`src/hooks/useViewsheds.js` (agendamento). Com a área dividida em blocos,
bases e relevo sobre a área, cada bloco é visto da base que o serve.

- **Olho e antena.** No **melhor ponto da zona de descolagem** para cada
  voo: relevo nesse ponto + altura dos olhos (Configuração, 1,7 m, 1-5 m)
  para a vista, + altura do comando (1,5 m, 1-5 m) para o rádio. O operador
  anda até à beira do patamar para ver a encosta: num alto convexo (topo
  arredondado que primeiro desce devagar e depois a pique), o ombro esconde
  do ponto da base a parte baixa da encosta. Na área de teste (alto de
  486 m, seguir terreno, relevo global), os pontos à vista passam de 436
  para 489 em 500 a 120 m AGL, e de 181 para 318 a 40 m. Procura
  (`zoneEyePoints`, `createViewshedRun`): o ponto da base e 3 anéis (r/3,
  2r/3, r, com `r` o raio efectivo da zona, já reduzido onde o desnível
  passa o do equipamento) de 12 pontos, cada um com uma bacia GROSSEIRA
  (`EYE_SEARCH_GRID_M` = 60 m, `EYE_SEARCH_STEP_M` = 20 m); fica o que vê
  mais do bloco, depois o de melhor rádio, depois o mais perto do ponto, e
  a bacia fina sai dele. O painel e a ficha de campo dizem onde ficar
  («olhos a 90 m E da base», com as coordenadas na ficha) quando sai a
  `EYE_SHIFT_MIN_M` = 5 m ou mais do ponto. Com **vegetação somada ao
  relevo** o olho fica no ponto: não se sabe onde há clareiras, e a beira de
  um cabeço arborizado não é uma (Mata de Vilar). Sem zona (base fora do
  relevo), o ponto.
- **Drone.** A cota absoluta a que o KMZ o põe em cada ponto: sem seguir
  terreno `cota de referência do bloco + altura` (a mínima da zona — o drone
  mais baixo possível, o lado pessimista); com seguir terreno `relevo + AGL`.
- **Grelha.** Centros das células de 25 m que cobrem o rectângulo envolvente
  do invólucro do bloco (célula e waypoints, o mesmo do alcance visual), só
  os de dentro. Cada ponto é um raio olho → drone.
- **Raio.** Relevo lido a passos de 10 m (a resolução do MDT quando é mais
  fina, nunca abaixo de 1 m; o global conta como ~30 m), sem o primeiro e o
  último passo (o chão debaixo dos pés e do drone). A linha desce
  `d·(D − d)·(1 − k)/(2R)` face ao relevo (curvatura da Terra com a
  refracção normal, k = 0,13): centímetros num bloco, decisivo a vários km.
  Tapado no primeiro obstáculo (`margem < 0`); a distância desse obstáculo é
  o «tapado a ~X m da base» (mediana dos pontos tapados, à dezena). Relevo
  em falta não tapa e conta como desconhecido.
- **Rádio (zona de Fresnel).** O comando perde a ligação antes de o
  operador perder o drone de vista quando o relevo, ou a vegetação, entra na
  primeira zona de Fresnel: raio `r₁ = √(λ·d₁·d₂/D)`, λ = c/f. Um ponto fica
  com o rádio em risco quando, em alguma amostra, a folga da linha antena →
  drone é menor do que `0,6·r₁` (60 % livre, a regra habitual; frequência
  2,4 GHz, a banda mais exigente do OcuSync do M300 — `RADIO_FREQ_GHZ`,
  `FRESNEL_FRACTION`). A meio de um raio de 800 m são 3,0 m; de 2 km, 4,7 m:
  uma crista que deixa passar a vista a 2 m da linha corta o rádio. Para o
  veredicto do rádio o raio lê-se até ao fim (sem a saída no 1.º obstáculo),
  e guarda-se a distância da pior intrusão. Distâncias horizontais
  (d₁ + d₂ = D): a inclinação muda r₁ em menos de 1 %. O painel e o preflight
  contam à parte os pontos **à vista** com o rádio em risco (os tapados já
  contam na vista).
- **Vegetação e obstáculos.** Um MDT (DGT) e o relevo global só têm o chão:
  sem árvores, edifícios nem escombreiras, a bacia sai optimista. Por missão
  (no projecto: depende do sítio) pode somar-se uma altura uniforme (0-60 m)
  ao relevo nas amostras dos raios a mais de 30 m da base (a clareira onde o
  operador está; nunca nos pés do operador nem na cota do drone). Só com um
  MDT ou o relevo global: um ficheiro importado marcado como **MDS** («Este
  ficheiro é: MDT / MDS», MDT por omissão) já os tem, e nada se soma. O
  ficheiro não vai no projecto, mas o nome e a escolha sim (`demFile`): ao
  reabrir, o painel lembra qual reimportar, e o ficheiro com o mesmo nome
  volta com a escolha gravada; outro ficheiro começa como MDT. Uma
  altura uniforme é pessimista em campo aberto; o MDS da equipa (último voo)
  é o que mais se aproxima do que se vê. O painel e a ficha dizem o modelo e
  a altura somada.
- **Limiares do preflight.** Por voo e por causa: «atrás do relevo» quando a
  fracção tapada do bloco é ≥ 5 % (`VIEWSHED_WARN_FRAC`), nota abaixo e acima
  de 0; o rádio em risco com a mesma regra sobre a fracção à vista
  com o rádio em risco. Só pontos desconhecidos: nada. Nunca bloqueia: a
  decisão é do operador, que pode confirmar no campo. «Propor bases» usa o mesmo
  critério para procurar uma base melhor para estes voos (§4.1).
- **Agendamento.** Os trabalhos têm uma chave com tudo o que muda o
  resultado (ponto da base, anel, cota do drone, alturas, vegetação, relevo,
  resolução): mover uma base só refaz os blocos dela, e um Ctrl+Z reaproveita
  o que já foi calculado. Depois de 350 ms sem mudanças, corre em fatias de
  12 ms (o relógio é visto a cada ponto da grelha), separadas por um
  `setTimeout`; uma mudança a meio cancela a corrida. Medido: 150 blocos de
  660 m em 260-350 ms de cálculo (2,4 s com um MDT de 1 m), fatias até 13 ms
  (25 ms com 1 m); 192 blocos no browser sem nenhuma tarefa acima de 50 ms.
  Um bloco de 660 m sem fatias leva 2-3 ms com 10-30 m e 15-22 ms com 1 m.
- **Mapa.** Camada «Bacias de visão» (desligada por omissão, lembrada neste
  aparelho): os pontos tapados como quadrados de 25 m a laranja, os à vista
  com o rádio em risco a amarelo tracejado, juntos em faixas por linha da
  grelha, e a percentagem visível de cada bloco.

### 4.4 Planear por baterias

Módulo `src/mission/batteryPlan.js` (#177). Uma bateria é um conjunto, e um
conjunto é um voo.

**Mínimo de baterias** (`projectMinimum`). É um limite inferior: nenhuma
divisão com todos os voos dentro do tempo útil fica abaixo dele. Sai do plano
sem divisão, feito pelo motor (`planMissionFromProject`), sem fiadas de
amarração e sem margem em %. Com `L` o comprimento das linhas, `n` os troços,
`p` as passagens (dupla grelha, nadir), `r` as filas de linhas, `e` o
espaçamento, `i = v / 1,7` a inversão (§4), `f` o tempo fixo de um voo, `t` o
menor trânsito e `U` o tempo útil, `N` voos têm de satisfazer

```
N · (U − f − t)  ≥  L/v + (n − N) · i + (r − p·N) · e/v
N  ≥  (L/v + n·i + r·e/v) / (U − f − t + i + p·e/v)
```

Porque é um limite, para cada parcela:

- **L**: todas as divisões usam a mesma régua de filas (`computeAlignment`) e
  as células do mosaico cobrem a área, por isso cada fila é voada inteira, numa
  ou em várias partes. A margem só acrescenta. Com margem em %, o corte por
  linhas usa a régua da área alargada: calcula-se também com ela e fica o menor
  dos dois resultados.
- **(n − N) · i**: partir uma linha dá mais troços, nunca menos, e um voo de
  `k` troços tem `k − 1` inversões.
- **(r − p·N) · e/v**: num voo, cada passagem que visita `k` filas anda pelo
  menos `k − 1` espaçamentos na perpendicular.
- **t**: `2 · (d + r_zona) / v`, com `d` a distância da base mais próxima à
  área, menos o que as linhas a passam. Sem bases é 0.
- As paragens entram pelo que qualquer divisão tem: duas por linha com a L3,
  uma por intervalo de foto com paragem em todos. As calibrações do IMU a meio
  das linhas não entram, porque partir a linha pode dispensá-las.

Ficam 0,5 % de folga em `L` e 1,5 m em `e`, porque as filas que caem na aresta
de uma célula se desviam 0,6 m; os troços com menos de 5 m não contam. Em 4200
missões ao acaso (áreas convexas, em L e irregulares, com e sem bases, margem,
dupla grelha, amarração e foto por waypoint) e quase 16 800 divisões, nenhuma gastou
menos tempo do que o limite, e a mais apertada ficou 0,2 % acima. Nas 30
missões da revisão de Dezembro (cinco áreas, M400 com L3, M300 com Mapper+ e
P1, e M3E, com uma base) o mínimo soma 178 voos; as «Linhas» davam então 188 e a
«Bateria» 303.

Com células desligadas ou partes importadas, o mínimo é o do que se voa, com as
filas em vez dos troços. **Com o magnetómetro não se dá um mínimo**: os troços
de controlo, as linhas repetidas entre voos e a calibração dependem da divisão,
e um limite sem eles enganava.

**Uso** (`batteryUse`): `Σ min(tempo do voo, U) / (N · U)`, com o tempo do resumo
da operação (rota, tempo fixo e trânsito da base). Os hectares por bateria são
a área da missão a dividir pelos voos.

**Comparar divisões** (`planSplit`): planeia a missão com cada divisão pelo
motor, sem fórmulas. Entram as divisões dimensionadas pela bateria («Linhas»,
«Bateria» e, com o magnetómetro, «Blocos») e a que estiver escolhida. As células
desligadas passam para o mosaico novo por sobreposição (§4.2).

**Dias** (`splitIntoDays`). Num dia cabem os conjuntos da equipa mais os que se
recarregam nesse dia (`dayCapacity`); sem um dos dois números não se diz nada
sobre dias. Os voos repartem-se pela ordem de voo no menor número de dias,
`ceil(N / capacidade)`. Entre as repartições com esse número escolhe-se, por
programação dinâmica, a que parte menos bases por dois dias e, em empate, a que
enche mais os primeiros.

### 4.5 Voos feitos fixos

Uma mudança que refaz o corte (uma zona nova, um contorno que cresce, uma base movida, outra
bateria) já não põe por voar os voos feitos (`src/mission/fixedFlights.js`). Ficam como se
voaram, com as linhas, o rótulo, a base e a marca, e só o resto da área se divide de novo.

- **O que fica fixo.** Os voos feitos no momento da mudança, quando algum deixaria de contar ou
  mudaria de rótulo ou de linhas. Gravam-se no projecto (`split.fixedFlights`) com a grelha em que se voaram:
  o pivô, a primeira linha, o passo, a primeira linha de controlo e os limites das faixas.
- **As linhas do resto.** As passagens da área fazem-se na grelha gravada, e a cada uma tira-se o
  troço voado. Uma linha a menos de `FLOWN_ROW_FRAC` do espaçamento de uma voada é a mesma. Onde
  uma passagem toca um troço voado entra nele o dobro de `STRIP_OVERLAP_M`, o que duas faixas
  vizinhas partilham. Ao lado de linhas voadas repetem-se as que cada voo repete do anterior. O
  que falta na ponta de uma linha voada, abaixo de `FLOWN_END_M`, não se volta a voar.
- **O controlo do resto.** Fica na malha gravada e só cruza as linhas que faltam. Cada junta com
  um troço voado leva uma linha de controlo que cruza as linhas dos dois lados.
- **O controlo próprio.** Um pedaço pode ficar entre duas linhas da malha, ou com uma delas a menos
  de `CONTROL_END_MARGIN_M` da ponta das linhas, onde o cruzamento não conta. O voo leva então as
  suas (`src/mission/ownControls.js`): a que cruza mais linhas, e outra enquanto houver duas linhas
  seguidas por cruzar, fora das zonas a não sobrevoar, no tempo útil e, nos blocos, no raio de um
  voo. Se só tem uma linha do levantamento, repete antes a do lado, de outro voo novo.
- **Sem controlo possível.** Linhas mais curtas do que as margens do cruzamento, ou sem outra ao
  lado, não têm por onde ser cruzadas. O preflight diz quais são os voos
  (`mag-flight-no-control`), também numa divisão feita de raiz, que não leva controlo próprio.
  Não se aplica por área máxima, onde o controlo vai inteiro nos últimos voos.
- **Os pedaços.** Um voo novo fica num só pedaço do que falta (`src/mission/flownPieces.js`). Duas
  linhas são do mesmo pedaço se o que têm por voar se toca, fila a fila, ou se ficam a menos de
  `PART_GAP_M` e se vai de uma à outra sem passar mais de `FLOWN_CROSS_M` por cima do voado. Dentro
  de um pedaço a ordem das linhas é uma em que nenhuma ligação o atravessa; onde não a há, como nos
  dois braços à volta de um bloco feito, são pedaços à parte. Cada um corta-se em voos sozinho. Uma
  viragem de uma linha para a do lado não conta, nem o que as linhas novas partilham com as voadas
  nas pontas. Nos blocos de uma câmara, a ligação entre linhas conta para caber no tempo útil:
  à volta do voado é mais comprida do que o espaçamento. Sem voos fixos nada disto se aplica.
- **As faixas.** Mantêm os limites da divisão que se começou a voar, enquanto derem faixas do
  comprimento pedido.
- **Os rótulos.** Os voos novos levam os números que os fixos deixam livres.
- **Quando não se aplica.** Outra altura, outro espaçamento, outro rumo ou outro sensor não juntam
  linhas com as voadas: a pergunta de sempre mantém-se. O mesmo nas divisões por bateria, em
  mosaico, em grelha e por partes de um ficheiro, na dupla grelha, na foto por waypoint, na
  gravação linha a linha da L3 e nas divisões por área com linhas de controlo.
- **Por marcar.** Um voo fixo a que se tira a marca continua com o mesmo bloco, por voar, até à
  mudança seguinte que refaça o corte, ou até «Dividir o resto de novo»: aí volta a ser chão por
  dividir.
- **Zonas sobre chão voado.** Um voo já feito que cruze uma zona nova continua feito, porque se
  voou antes dela; o preflight di-lo e a exportação deixa-o de fora.

## 5. Terreno

Módulos `src/utils/terrain.js`, `src/utils/demFile.js`,
`src/mission/terrainFollow.js`.

Sem tecto de altura. A altura de voo é decisão operacional (30, 80, 120,
300 m, conforme a categoria e a autorização): o seguimento de terreno sobe
o que o relevo dos lados da faixa exige e não corta nada. Quando a rota
passa os 120 m acima do solo, o máximo da categoria aberta (Reg. (UE)
2019/947, UAS.OPEN.010), o preflight mostra uma nota, que não é aviso nem
bloqueio. A maior altura acima do solo mede-se sobre o relevo com a mesma
amostragem da folga ao solo (`routeClearance.maxM`). Até Setembro de 2026 a subida lateral era cortada aos
120 m por omissão, o que tirava a protecção lateral a quem voava mais alto;
o corte continua disponível no motor (`aglCapM`) para quem o pedir.

Não há missão sem relevo. As alturas do KMZ são relativas à descolagem, e
só o relevo diz a que altura do chão se voa; sem ele a cota de referência
seria o próprio ponto de descolagem e a folga ao solo ficaria por
verificar. Por isso:

- cada geometria fechada (área desenhada, importada ou ancorada, eixo do
  corredor, linha de fachada, órbita) descarrega logo o relevo global que
  a cubra, sem espera; editar uma geometria já com relevo para lá dele
  espera 0,8 s, para não descarregar a cada vértice arrastado;
- a caixa a cobrir junta todas as geometrias do projecto (a área com as
  células das partes importadas e os pontos de inspecção, o corredor, a
  fachada e a órbita) quando o maior lado não passa de 20 km, para um só
  MDT servir todas; acima disso, a do separador aberto
  (`terrainTargetBbox`). Junta-se ainda a caixa da rota do separador
  aberto, que pode sair da geometria (círculos que passam o contorno,
  margem da área);
- o relevo global declara como coberta a extensão dos tiles descarregados
  (com o tile de margem, ~7 km a zoom 12), e não só a caixa pedida; um
  tile que não chega em 20 s conta como falhado, para uma ligação presa
  não deixar o relevo em «a descarregar» para sempre;
- uma descarga falhada volta a tentar sozinha aos 3, 10 e 30 s, e outra
  vez quando a ligação volta; só conta a descarga mais recente;
- um MDT importado nunca é trocado pelo global sem o operador o pedir (a
  DGT ou o último levantamento valem mais do que os ~30 m globais). A
  aplicação guarda o ficheiro e a sua extensão completa, e recorta-o só
  para o separador aberto (geometria e rota), não para a união de todas as
  geometrias: a grelha lida tem no máximo 2048 píxeis de lado, e a união
  de uma área com um corredor ao lado baixava a resolução (um MDT de 50 cm
  passava de ~1 m para ~3 m de grelha). Ao mudar de separador, ou quando a
  geometria cresce, o relevo volta a ser recortado do mesmo ficheiro (uma
  vez por caixa, 0,3 s depois da última mudança); só se o ficheiro acabar
  antes da rota o preflight bloqueia. Um MDT que não toca na caixa (de outro sítio) dá lugar ao
  global para essa caixa, e volta quando se regressa à geometria que ele
  cobre. A falha a ler um ficheiro fica à vista, com mensagem própria;
- o preflight bloqueia a exportação, em todos os modos, enquanto o relevo
  carregado não cobrir a caixa da rota exportada, e diz porquê: a
  descarregar, descarga falhada (com a mensagem), MDT importado que não
  cobre a rota, ou ainda nada. O próprio item traz o botão para
  descarregar o relevo global.

Relevo global: tiles Terrarium (AWS `elevation-tiles-prod`), zoom 12 por
omissão (~30 m/píxel a latitudes médias), com 1 tile de margem em todas as
direcções e trava de 600 tiles; falha se mais de 20 % dos tiles não
chegarem. Os tiles são imutáveis e ficam numa cache persistente do browser
(Cache API, `src/utils/tileCache.js`): uma área já vista carrega sem rede
e o painel diz quantos tiles vieram da cache; sem Cache API ou com a
quota cheia o fetch simples serve na mesma. Sem ligação, a mensagem de
erro diz que só as áreas já descarregadas estão disponíveis. Descodificação por píxel:

```
elev = R · 256 + G + B / 256 − 32768   (m)
```

Filtro de picos, sobre o **mosaico** (`despikeMosaic`): cada tile é
filtrado com uma orla de 1 píxel copiada dos tiles vizinhos, para a
vizinhança 3×3 ser completa também nos bordos e cantos; um píxel sem pelo
menos 2 vizinhos a menos de 150 m (nos bordos do mosaico, um quarto dos
que tem) é substituído pela mediana dos vizinhos (um erro de ±1 em R vale
±256 m). Tile a tile, a ponta de um esporão ou uma crista de 1 píxel que
cruzasse o bordo via só 3–5 vizinhos e era rebaixada de 300 para 100 m,
para o lado inseguro (M2-T12).
Amostragem bilinear nos centros dos píxeis; tiles em falta são saltados e
os pesos renormalizados.

MDT local (GeoTIFF): só rasters north-up (rotação recusada); CRS lido das
GeoKeys, aceites os geográficos (4326, 4258, 4979, 4937, usados como
lon/lat sem reprojecção) e os projectados de `CRS_OPTIONS` (3763, 25829,
32629, 27493, 20790, 20791, 23029); janela = área + margem de 500 m, lida do primeiro IFD
(sem overviews), reamostrada por vizinho mais próximo (para não contaminar
o sem-dados) até 2048 píxeis de lado; sem-dados = valor GDAL (com
tolerância relativa 1e-6), não finito ou |v| ≥ 1e30; amostragem bilinear
com renormalização. Erro se o MDT não cobre a área ou não tem valores
válidos. A posição da grelha (`src/utils/demTags.js`) conta com a célula do ponto
de amarração, com a matriz (também com o sul em cima) e com o «pixel is point»
(`GTRasterTypeGeoKey` = 2), em que a coordenada é a do centro da célula: sem
isso, o MDT caía meia célula ao lado.

**Valores da banda.** Metros = (valor gravado · escala + soma) · unidade. A escala
e a soma são as dos metadados do GDAL (`SCALE`, `OFFSET`), ou, com um sistema
vertical declarado, a escala em Z do píxel e a cota do ponto de amarração. O
sem-dados compara-se com o valor gravado. A unidade vem de `VerticalUnitsGeoKey`,
de `UNITTYPE` ou do sistema vertical (8228, 6360 e 5702 são em pés): m, mm, cm,
dm, km, pés e pés US. Uma unidade que não se conhece, duas que não concordam ou
uma escala que não é um número recusam o ficheiro.

**Cotas que não parecem certas** (`src/mission/demCheck.js`). Ao importar,
compara-se o MDT com o relevo global em 15 × 15 pontos da caixa a cobrir (sem os
que têm zero no global, mar ou buraco; com 20 pontos ou mais) e pergunta-se se se
usa quando o desvio mediano passa de 100 m, ou quando o desnível é mais do dobro
ou menos de metade com a mesma forma (correlação acima de 0,8, desnível de 30 m
ou mais). Sem relevo global (sem rede, ou 10 s sem resposta) contam só os limites
do sítio: −150 a 2500 m em Portugal, −450 a 8900 m no resto. Um ficheiro aceite
com dúvidas deixa um aviso no preflight (`terrain-doubt-*`), em todos os modos.

Cobertura: teste de caixa envolvente da área dentro da caixa do relevo
carregado (não é um teste por píxel).

Seguimento de terreno (`terrainFollowLines`): cada faixa **e cada ligação
entre faixas** é densificada a passos ≤ 40 m e ≤ meia resolução do relevo
(15 m no Terrarium, meio píxel num MDT importado, mínimo 1 m; interpolação
linear em lon/lat, ≤ 20000 pontos por segmento), amostrada no relevo e simplificada
por Douglas-Peucker sobre o desvio **vertical**: mantém-se um conjunto
reduzido de pontos (o que o Douglas-Peucker escolhe, que não é o mínimo)
tal que a interpolação linear entre eles nunca se afasta mais de
`tolerância` (5 m por omissão, mínimo 1 m) do perfil amostrado. A altura
exportada de cada ponto é

```
rel = round10( AGL + (elev_corredor(ponto) − elev(referência)) )
```

com `elev_corredor` o ponto mais alto entre o eixo e as amostras a ±15 e
±30 m de cada lado (`CORRIDOR_HALF_WIDTH_M` = 30 m; amostras sem dados
ignoradas) — a protecção lateral que §9 descreve para o corredor vale para
todas as faixas (M2-T11: §5 só falava do eixo) — e a referência = base
marcada com relevo, senão a cota **mínima** do
relevo debaixo da rota (`src/mission/reference.js`), a mesma cota que o
perfil, o 3D e a folga ao solo usam. Com vários voos sem base, conta-se a rota de cada
um: a ligação do fim de um ao princípio do seguinte não se voa. Na missão de área com bases (secção
4.1) a referência é a cota mínima da ZONA: numa rota única, a da base de
referência; com blocos, a da base de CADA bloco — o bloco é recalculado
com a sua cota (os mesmos pontos: cada troço é amostrado por si e a
ligação que o antecede não entra), e as alturas exportadas desse bloco são
`AGL + terreno − cota da zona`. Sem seguir terreno as alturas ficam planas
(`AGL`) e é a altitude absoluta de cada bloco que muda (`cota + AGL`). O
3D, o perfil e a folga ao solo juntam os blocos numa só rota na cota comum
(a mais baixa das zonas), `h + cotaBloco − comum`, e não contam o troço que
começa cada bloco: não se voa (cada bloco descola da sua base), e os totais
da missão também não o contam (§4). Uma base
fora do relevo deixa os seus blocos na mínima de cada bloco, e o preflight
bloqueia. A mínima, porque a altura real acima
do solo é `AGL planeado + (cota real da descolagem − cota assumida)`:
descolando em qualquer ponto da área o termo é ≥ 0 e o drone voa mais
alto do que o planeado, nunca mais baixo; o custo é GSD quando a
descolagem é acima da mínima, e é a base marcada que o recupera. Os pontos
inseridos numa ligação contam para a faixa a que conduzem (`perLine`) e
ficam registados à parte (`perLink`); um bloco descarta os da ligação que
antecede a sua primeira faixa, porque arranca da base. Sem dados numa
amostra usa-se a última elevação válida, e a rota que atravesse um buraco
do modelo é bloqueada pelo preflight (`terrain-holes`, §14: a cobertura
media-se só pela caixa dos tiles, e um tile falhado dentro dela — até 20 %
são tolerados — era um buraco de ~7,5 km de lado que passava sem aviso;
um tile falhado é agora pedido outra vez antes de o relevo ficar pronto).
Aviso no painel do relevo (não no preflight; não bloqueia) se a altura
relativa mínima for inferior a 20 m (`MIN_SAFE_REL_M`), ou, com o magnetómetro a menos
de 20 m, à altura pedida menos a tolerância (`minSafeRelM`). Um só aviso, com os voos a
que se refere, cada um da cota de onde descola; a rota inteira, na cota comum, não conta
(saía um aviso igual por voo, sem dizer de qual).

Limites: a garantia da tolerância vale nos pontos amostrados, a meia
resolução do relevo; um acidente mais estreito do que o píxel é invisível
ao perfil (com os 40 m de antes, uma cumeada com flancos de 45° passava
20 m abaixo do planeado entre duas amostras, M2-T2; a folga ao solo do
preflight amostra à mesma resolução, com tecto de 10 m). O Terrarium é
um modelo de superfície de origem mista (~30 m), sem vegetação nem
edifícios modelados; a diferença de resolução entre fontes não é
assinalada. Com foto por waypoint, os pontos de foto do plano entram na
rota densificada (`mergePhotoWaypoints`: por faixa, pela distância ao
longo da linha, com a altura interpolada entre as amostras vizinhas; um
ponto a menos de 0,5 m da ponta da linha funde-se com ela, e uma amostra do
relevo a menos de `MIN_WAYPOINT_DIST_M` de uma foto dá-lhe o lugar, com a rota nunca
mais baixa do que estava, `spacedProfile`) e as acções de
foto seguem esses pontos; os dois modos deixaram de ser exclusivos.

Sugestão para encostas: plano `z = ax + by + c` ajustado por mínimos
quadrados a uma grelha 12×12 na caixa da área, só com os nós dentro do
contorno (≥ 8 amostras; num L ou numa diagonal a caixa inteira media
encosta de fora, M2-T9); declive `atan(√(a²+b²))`, azimute descendente
`atan2(−a, −b)`, curvas de nível a +90°; só com declive ≥ 8°. Só a
sugestão do ângulo das linhas: a de gimbal a `−(90 − declive)` caiu —
com `followWayline` a câmara inclina-se para a frente, ao longo da curva
de nível e em sentidos alternados na serpentina, não para a encosta, e
aplicá-la piorava a incidência em relação a nadir (20° → 28°).

## 6. Disparo: intervalos, grupos e ligações longas

`triggerRangesForLines` (`geo/waypoints.js`) percorre as faixas pela ordem de voo e
quebra o intervalo de disparo onde a ligação entre o fim de uma faixa e o
início da seguinte excede `maxLinkM = max(2,5 · spacing, 60 m)`, deixando
de fora os pontos que o seguimento de terreno inseriu nessa ligação. O
exportador escreve um `actionGroup` por intervalo (disparo por distância,
`multipleDistance`, ou por tempo, `multipleTiming` com
`max(0,1 s, interval / v)`), no waypoint onde começa, em modo `sequence`
— o único modo de grupo da especificação (common-element.md). Até Outubro
de 2026 escrevia-se `parallel`, que não existe, e nenhum voo o tinha
testado: num M4T as fotos saíram só nos waypoints (os cantos das faixas),
como se o grupo disparasse ao chegar a cada waypoint do intervalo. Numa
viragem normal o disparo continua; numa travessia de concavidade, entre
grelhas ou entre células, pára. Contagem de fotos por distância: contínua
por grupo de disparo, `floor(comprimento do grupo / interval) + 1`, com as
ligações curtas incluídas — o disparo continua nelas (1 km² com o M3E a
100 m, 80/70: 1172 fotos; faixa a faixa, sem ligações, contavam-se 1128,
M2-G12); `photoCountArea` conta só o núcleo de cada faixa, sem o
prolongamento. O disparo por intervalo com `sequence` está **por
confirmar em voo**.

Nos voos por células (quadrícula e bateria), cada linha tem o seu grupo de disparo
(`src/mission/seamShots.js`). Com o grupo contínuo, a última foto de uma linha calhava até
um passo antes do fim. Onde outro voo continua a linha, as duas faltas somavam-se: até
`2 · passo` sem fotografias, e com 70 a 80 % pedidos a frontal descia a 48–61 % na junta.
As fotos ficam agora centradas na linha: o grupo começa a `(L mod passo) / 2` da ponta, num
ponto de passagem novo, e falta no máximo meio passo em cada ponta, e um passo na junta. O
ponto novo respeita `MIN_WAYPOINT_DIST_M`; numa linha em que não cabe, o disparo começa no
waypoint existente que deixa a menor falta. A rota, o tempo e a divisão não mudam. Deixa de
haver fotos nas viragens, que não cobriam a área. Sem células, o grupo é o de sempre.

Modo foto por waypoint: cada linha é densificada a passos iguais
≤ `interval` (`n = ceil(len/interval)`, extremos incluídos; numa linha curta, os que
cabem a `MIN_WAYPOINT_DIST_M` uns dos outros, `stepsFor`) e cada ponto
leva `takePhoto`; com prolongamento os extremos estendidos não disparam. Esses passos podem
ser bem mais curtos do que `interval`, e a velocidade sai do `interval`: a 11,7 m/s havia
fotos a 0,45 s numa câmara de 0,7 s. Quando `len/n < minTriggerS · v` (`photoPass`,
`utils/geo/photoSteps.js`), o passo é `minTriggerS · v`, nunca acima do `interval`, e as
fotos passam das pontas o que faltar, metade para cada lado, menos de um passo ao todo. Se
de um lado há uma zona a não sobrevoar, passam para o outro; se há dos dois, a linha fica
como estava. Baixar a velocidade por uma linha curta atrasava a missão inteira. No corredor
(`chordSteps`) os passos medem-se em linha recta entre fotos, que é o que se voa: num canto a
corda é mais curta do que o arco. Procura-se a menor corda que chega ao fim com os mesmos
passos, entre esse mínimo e o `interval`. O circular e a órbita já usavam a corda.

Paragem nos waypoints (`waypointStops`): **cantos** são o primeiro e o
último waypoint de cada faixa (com prolongamento, as pontas prolongadas);
**intermédios** são os outros — fotos do núcleo, vértices do seguimento de
terreno e os pontos que este insere nas ligações. Com `corners` (omissão)
só os cantos param; com `all` param todos, e o tempo soma
`stopCostS = n · turnCostS(v) / 2` pelas `n` paragens intermédias
(`stripRouteStats`). Uma inversão são duas paragens, daí a metade; é um
valor deduzido, não medido (secção 16). O corredor usa a mesma regra por
troço de passagem, com as dobras como intermédios. No M300 RTK e no M350
RTK, que não suportam `useStraightLine` (M3 da revisão da exportação), só
passam sem parar os pontos em que o rumo muda menos de 5°
(`PASS_COLLINEAR_DEG`); nas dobras a aeronave pára.

## 7. Fachada

Módulo `src/utils/faceMode.js`. Linha de base = pé da face; passagens
horizontais empilhadas ao longo da linha desviada de `standoff` para o
lado escolhido; rumo perpendicular ao segmento local, virado para a face;
alturas acima do pé da face, exportadas relativas à descolagem escolhida:
no pé da face, como sempre, ou numa base do projecto, com a diferença de
cotas somada (§8, `takeoffRef.js`).

Pegada **na face**, à distância standoff `d`, com a câmara a `p` graus
de inclinação e meia-abertura vertical `v = atan(sensorHeight/2f)`: a
banda vista numa face vertical é `[h + d·tan(p − v), h + d·tan(p + v)]`
(`bandBottomM`, `bandTopM`; nivelada, `±imgH/2` com `imgH = d ·
sensorHeight / f`), `imgW = d · sensorWidth / f`; passos `vStep = imgH ·
(1 − vOverlap)`, `hStep = imgW · (1 − hOverlap)` (erro `overlap-too-high`
abaixo de 0,1 m; `pitch-too-steep` quando `|p| + v ≥ 90°`). Centros das
imagens de `max(−bandBottom, piso 5 m)` a `H − bandTop` (a banda da
primeira passagem começa no pé, a da última acaba no topo), com `n =
ceil((último − primeiro)/vStep) + 1` passagens redistribuídas
uniformemente (passo real ≤ vStep); o piso aplica-se ao intervalo inteiro;
`uncoveredBottomM = max(0, primeiro + bandBottom)` é a banda que o piso
deixa por fotografar. Antes a geometria era só a nivelada e o pitch ia
apenas para o gimbal: a −20° um M3E a 25 m deixava um terço do topo sem
imagem (M2-E2). Desvio da linha de base num referencial métrico local (o
`lineOffset` do Turf, em graus, encolhe os desvios E-O em cos(lat)) com a
junta do corredor (`offsetPolylineMiter`, §9): arco a `d` exactos do
vértice do lado convexo — em que o rumo, perpendicular à tangente, aponta
ao próprio vértice — e esquadria do lado côncavo. A linha desviada é
amostrada a `d/10` e, se alguma amostra ficar a menos de `0,95·d` da linha
de base (canto côncavo demasiado fechado, troço mais curto do que o
afastamento permite, um U voado por dentro), o plano é recusado com
`standoff-corner` (a mitra com bisel de antes punha o drone a 6–12 m de
uma face a 25 m, M2-E3). Amostragem ao longo da linha desviada a passos ≤
hStep, extremos incluídos, e nunca abaixo de `CORNER_MIN_SPACING_M = 2,15 m`
(nem de 2,2 m entre passagens, com o arredondamento das alturas a 0,1 m), se o
passo pedido o permitir. Uma sobreposição que peça menos do que os 2 m da DJI
(70 % a 5 m com a P1 são 1,5 m na vertical) fica como se pediu, até
`MIN_SAMPLE_STEP_M = 0,6 m`, e o preflight bloqueia a exportação (secção 11.2). Rumo por
diferença central arredondado ao grau. Nos cantos (M2-E11): entre duas amostras cujo rumo salte mais do que
`HFOV · (1 − hOverlap)` (`HFOV = 2·atan(sW/2f)`; mínimo 5°) inserem-se
fotografias **entre** as duas amostras, ao longo da linha desviada, com o
rumo a rodar em passos até esse limite, para a face junto a um vértice não
ficar vista só de esguelha (`pointsPerPass` fotos por passagem,
`samplesPerPass` amostras). Do lado de fora do canto a linha desviada é o
arco à volta da aresta, e as fotografias ficam nele, ao afastamento
exacto; do lado de dentro, repartem-se pelo troço antes e depois do
vértice da esquadria, cuja corda se afasta das duas faces. O número de
passos é limitado para nunca ficarem a menos de `CORNER_MIN_SPACING_M`
umas das outras ao longo da linha.

Quando o rumo, do lado de dentro de um canto, ainda salta mais do que isso, ou fica parede sem
fotografias, a rotação faz-se à volta do vértice e não entre duas amostras (`innerCornerTurns`,
`src/utils/faceCorners.js`). Põe-se uma fotografia no vértice da linha desviada e outras para os
dois lados, a 2,15 m em linha recta umas das outras, tantas quantas `rotação / passo`, com o rumo a
rodar por igual. A aeronave anda enquanto roda, e na parede os dois passos somam-se: o passo de
rumo é `HFOV · min(1 − o, max(0,5, 1 − o) − 2,15/imgW)` (mínimo 5°), para cada ponto ficar em duas
fotografias. Dois cantos cujas rotações se tocam fazem uma só, e onde a linha não chega fazem-se os
passos que cabem. Antes, os passos eram os que cabiam entre duas amostras, que se aproximam com a
sobreposição: com 50 mm a 25 m ficavam 6 m de parede sem fotografias a 70 %, e 14 m a 80 %. As faces
direitas, os cantos para fora e os cantos que já estavam cobertos não mudam.

A parede por fotografar mede-se de meio em meio metro ao longo do pé da face (`unseenFaceM`): um
ponto conta como visto se estiver no campo horizontal de uma fotografia, sem outra parede pelo meio
e a menos de `FACE_COVER_REACH` vezes o afastamento (ou a distância da fotografia mais próxima). A
partir de `FACE_UNSEEN_WARN_M` o painel e o preflight dizem quantos metros faltam (`face-uncovered`).

Do lado de dentro de um canto agudo, a distância em
linha recta através do vértice da esquadria é muito menor do que ao longo
da linha (0,06–0,4 m com deflexões de 105° a 170° a 5 m de afastamento):
`spacePhotos` passa cada grupo de posições seguidas a menos de
`MIN_WAYPOINT_DIST_M` umas das outras (com um passo pedido mais curto, de `max(0,55,
0,9 · min(1, passo))` m) a uma só — a ponta da passagem, se
o grupo a tiver, senão a de rumo mais perto da média dos rumos à volta, a
que fica junto ao vértice a olhar para o fundo do canto. Só se tiram
posições da linha desviada: nenhuma se aproxima da face. Até Outubro de
2026 iam todas para o ponto da amostra seguinte: waypoints seguidos a 0 m,
que o preflight bloqueava em qualquer face com cantos. Uma
linha desviada com menos de 1 m (o coto que a esquadria deixa do lado de
dentro de um canto agudo com troços curtos) é recusada com
`standoff-corner`. Prolongamento nas pontas (`extendEnds`, ligado por
omissão): a linha desviada prolonga-se `imgW/2` em cada ponta, na direcção
do troço, para as pontas terem a sobreposição do resto (a primeira e a
última foto ficavam centradas na ponta, como no corredor antes do M2-E12);
`endExtensionM` nas estatísticas. Um `takePhoto` por waypoint, precedido
de `hover` quando há espera (`hoverS`, §11); pitch do gimbal constante em
todas as passagens. Com várias inclinações (`capture: 'multi'`), uma foto
por inclinação em cada ponto, com a sequência e as inclinações por
omissão da órbita (§8); as passagens continuam espaçadas para o pitch do
gimbal, e o tempo soma `2 s` por inclinação. Serpentina com subida no mesmo ponto horizontal.
Tempo `L/v + (2 s + espera) · waypoints` (paragem, espera e disparo). GSD
ao longo do eixo óptico, `d / cos p`.

Folga (`checkFaceClearance`), só contra um DSM **local** (o Terrarium é
inutilizável à escala de uma face): por waypoint, folga vertical =
`cota do drone − DSM` e folga horizontal = distância, ao longo do rumo da
câmara, à primeira amostra (a 1/4, 1/2 e 3/4 do standoff) cuja superfície
chega à cota do drone; a horizontal abaixo de `minClearance` (15 m por
omissão) marca a passagem; a vertical abaixo de `min(minClearance, altura
da passagem mais baixa − 0,5 m)` — o solo a subir acima do pé da face —,
porque a passagem mais baixa fica em `max(imgH/2, piso)`, em regra abaixo
dos 15 m, e em solo plano saía sempre a vermelho (M2-E4). Limites: três amostras por waypoint num só
azimute; um obstáculo abaixo da cota do drone não é detectado. Sem DSM
local o standoff fica "não verificado".

## 8. Órbita

Módulo `src/utils/orbit.js`. Círculos empilhados em torno de um POI; pontos
por volta a partir da sobreposição horizontal à distância `R`:

```
corda = max(1 m, across(R) · (1 − hOverlap/100))    (sem câmara: 2πR/24)
nPts  = clamp(ceil(2πR / corda), 8, 120)            (e nunca mais do que cabem a 2,1 m)
chordM = 2R · sin(π / nPts)                          (a corda voada)
```

A corda **voada** (`chordM`, e `transitionM` da ligação entre anéis) é a
de `nPts` pontos, nunca acima da pedida: com o mínimo de 8 pontos fica
muito abaixo dela (46 m em vez de 85 m, M2-E14). O rumo inicial é o
azimute do POI para a base mais próxima (`startBearingDeg`), para a órbita
começar e acabar do lado da base (M2-E13); sem bases, norte. Sem câmara a
órbita não conta fotos.

Descolagem da face e da órbita (`src/mission/takeoffRef.js`): as alturas
do plano medem-se acima do chão do alvo (o pé da face, no seu primeiro
vértice; o chão no POI). Com «Descolagem: no pé da face / no chão do POI»
exportam-se tal qual, e o piloto descola à cota do alvo (como sempre).
Com «na base X», somam `dh = cota do alvo − cota da base` (a da zona de
descolagem da base, a mínima, como na área e no corredor; senão a do
ponto), e a vista 3D e as verificações usam a cota da base como
referência. Sem relevo, com o relevo a não cobrir a base e o alvo, ou com
a base apagada, o preflight bloqueia (`takeoff-terrain-missing`,
`takeoff-ref-outside-terrain`, `takeoff-base-missing`): as alturas
ficariam relativas a uma cota desconhecida.

Posições por `turf.destination` (círculo geodésico), `nPts` pontos por
anel; só o último anel fecha a volta no rumo inicial (um waypoint a mais).
Rumo apontado ao POI arredondado ao grau, pitch por nível
`clamp(−round(atan((h − poiHeight)/R)), −90, +20)`. A transição entre anéis
é helicoidal: o anel termina uma corda antes do rumo inicial e o seguinte
começa nesse rumo um passo acima, pelo que o troço de ligação tem uma
corda na horizontal e o passo na vertical — nunca um segmento de
comprimento horizontal nulo: a órbita voa em curva contínua ajustada pelos
pontos (`useStraightLine` 0, sem amortecimento) e num troço vertical a
tangente horizontal fica indefinida — em voo a aeronave parava aí. `turnMode = toPointAndPassWithContinuityCurvature`
(voo curvo contínuo), tempo `L/v` sem paragens, GSD a `R` (o alcance real
ao centro do alvo, `√(R² + Δh²)`, é maior). Não modelado: colisão com a
estrutura, sobreposição vertical entre níveis (passo dado pelo operador),
oclusões.

Captura, parâmetro `capture` da configuração da órbita:

- **`photo` (anéis, por omissão)**: o descrito acima. `gimbalRotate` +
  `takePhoto` em cada waypoint; altura, pitch e sobreposição iguais em
  todas as fotografias de um nível, o que dá controlo granular para
  fotogrametria.
- **`video` (espiral)**: a mesma geometria horizontal (raio, pontos por
  volta, rumo ao POI), mas a altura sobe a cada ponto: a volta `t` sobe do
  nível `t` ao nível `t+1`, interpolando ponto a ponto (`L` níveis =
  `L − 1` voltas; um nível = uma volta a altura constante), e o último
  ponto fecha no rumo inicial à altura do último nível. Com níveis a passo
  constante, o que a interface gera, é `h₀ + (j / nPts) · passo`. O gimbal reaponta ao centro do alvo em cada ponto
  (`pitch(h)`, a descer com a altura, à décima de grau) e roda de forma
  uniforme ao longo de cada troço até ao ângulo do ponto seguinte: um grupo
  `gimbalEvenlyRotate` por troço, gatilho `betweenAdjacentPoints` e
  índices `i`–`i+1` (`common-element.md`: «rotates the pitch angle of
  gimbal evenly during the segments of the flight route. The trigger must
  be betweenAdjacentPoints»). Antes era um `gimbalRotate` à chegada de cada
  ponto onde o grau inteiro mudava, e o vídeo andava aos degraus de 1°.
  Acções: `startRecord` no primeiro
  ponto (depois do `gimbalRotate`, no mesmo grupo em sequência),
  `stopRecord` no último, nada nos intermédios; nenhum `takePhoto`,
  porque a câmara não fotografa enquanto grava. `photoCount` é 0, não há
  transição entre anéis, e a exportação por nível fica desactivada: a
  gravação é uma só e fatiá-la deixava os KMZ intermédios sem
  `startRecord`/`stopRecord`. O nome do KMZ leva a variante
  (`_orbit-video_nN`). Parâmetros das acções conforme
  `common-element.md`: `startRecord` com `payloadPositionIndex` e
  `useGlobalPayloadLensIndex` 0, `stopRecord` só com
  `payloadPositionIndex`; `fileSuffix` omitido, como no `takePhoto`, e
  `payloadLensIndex` só nos payloads multi-lente (M4T, §11.2).

- **`multi` (várias inclinações, com paragem)**: os anéis do `photo`, mas
  a aeronave pára em cada ponto (`toPointAndStopWithDiscontinuityCurvature`)
  e tira uma foto por inclinação, pela ordem escrita: em cada ponto
  `gimbalRotate` → `hover` (só antes da primeira, se houver espera) →
  `takePhoto`, e `gimbalRotate` → `takePhoto` em cada uma das outras, num
  só grupo em sequência. As inclinações (1 a 5) são absolutas, não
  relativas ao centro do alvo; por omissão −45°, 0° e o limite de cima do
  gimbal menos 5° (M3E e M4T 35° → 30°, P1 30° → 25°), e as escritas ficam
  entre o limite de baixo e o de cima menos 5° (`shotPitches`,
  `src/mission/gimbal.js`). Fotos `n · k`; tempo `L/v + n · (2 + espera +
  2 · k)` (travar e arrancar, a espera e rodar e disparar cada uma). Sem
  câmara, nem fotos nem inclinações.

Sem câmara (LiDAR, ou nenhum sensor), nenhum modo tira fotos: o painel
contava 0 e o KMZ levava na mesma um `takePhoto` em cada ponto (também no
circular). Com LiDAR também não roda o gimbal: a exportação não escreve
nenhuma acção de câmara (§11). A aeronave e o sensor escolhem-se no topo do painel de cada
modo, com a escolha do cartão 1 da área (uma por projecto).

«Vídeo + fotografia» no mesmo anel não é possível pela razão acima; a
alternativa anel a anel (uns a gravar, outros a fotografar) foi posta de
parte por deixar os dois produtos a alturas diferentes.

Obturador: a corda voada entre fotos, `2R · sin(π / nPts)`, a dividir pela
velocidade, contra o intervalo mínimo do payload. Se não chega, baixa a
velocidade, como no circular (§9A) e na área (§2) (M2-E6: um M4T IV com a
órbita por omissão disparava a cada 1,5 s com 2 s de mínimo, sem aviso).

## 9. Corredor

Módulo `src/utils/corridor.js`. Referencial métrico local com origem no
primeiro vértice. Passagens paralelas ao eixo:

```
nPasses = ceil((2·half − across) / spacing) + 1     (uma só se across ≥ 2·half)
offsets = (i − (n−1)/2) · spacing
```

as exteriores transbordam um pouco a berma para manter a sobreposição até
ao limite. Trava `MAX_PASSES = 200` (recusa, nunca corte silencioso).

Desvio de cada passagem com junta **redonda** do lado convexo (arcos a 5°,
sempre a |offset| exactos do vértice; a esquadria dava |offset|/cos(θ/2),
170 m numa deflexão de 120° com 85 m) e **esquadria** do lado côncavo (o
arco mergulharia para dentro). Critério de validade: um ponto do desvio só
é válido se distar do eixo `|offset| ± max(0,25 m, 1 %)`; os pontos de
uma dobra (curvatura mais apertada do que o desvio) são descartados por
construção e a passagem parte-se em troços contíguos (≥ 5 m), em vez de
ganhar um laço; um salto entre pontos densos maior do que 2 × o passo
também parte o troço. Passo de amostragem
`max(0,5, min(spacing/4, comprimento/4, 10))` m, trava `MAX_SAMPLES = 20000`
por eixo e por desvio (erro `corridor-too-long`, ~21 km a 30 m com 90 %
de sobreposição). Passagens partidas e passagens perdidas contam-se em
separado; a largura anunciada é a pedida, não a voada quando há perdidas.
Serpentina invertendo a ordem e o sentido dos troços nas passagens ímpares.
Cada passagem é prolongada nas duas pontas em meia pegada longitudinal
(`endExtendM = along/2`), tangencialmente e com disparo: sem isso a
primeira e a última foto ficavam com o centro na ponta do eixo e metade
da pegada fora dele (M2-E12).

Fotos: no modo por waypoint, posições por comprimento de arco **de cada
passagem** (a interior é mais curta do que a exterior; projectar do eixo
daria sobreposição a mais dentro e a menos fora); no modo distância, o
traçado é simplificado por Douglas-Peucker (1 m) e o disparo é do drone,
com os intervalos de disparo quebrados nas ligações longas. Sem rumo por
waypoint (segue a rota), gimbal −90°. Tempo `L/v + (troços − 1) · v/1,7`
(+ paragens com «Em todos», §6).

Altura e sobreposições: as do separador Área, ou as próprias do corredor
(`corridorConfig.ownParams`, que começa nos valores da área); o intervalo
de disparo do corredor é sempre o automático, `along(h) · (1 − frontal)`
(o intervalo manual, §2, é da área).

Divisão em voos por bateria (`src/mission/corridorFlights.js`): o eixo
corta-se em `n` troços de igual comprimento e cada troço é um corredor com
o seu plano; `n` é o menor com todos os voos em `≤ 0,95 · tempo útil` (a
margem cobre as subidas do seguimento de terreno), a partir de
`ceil(tempo total / limite)` e saltando para `ceil(n · pior / limite)`
quando um voo não cabe (as viragens nas pontas crescem com `n`); tecto de
60 voos. Como cada passagem se prolonga meia pegada em cada ponta
(M2-E12), troços vizinhos sobrepõem-se uma pegada inteira no corte. Cada
voo descola da base mais próxima do seu troço (cota da zona dela), ou à
cota mínima do relevo debaixo do troço, e tem o seu seguimento de terreno;
a rota de todos junta-se na cota comum (a menor das referências), com
`breaks` onde começa cada voo, para a vista 3D e as verificações, como os
blocos da área. Exporta-se um KMZ por voo num ZIP. As estatísticas, as
baterias do projecto e o preflight medem cada voo da sua base: a bateria
pelo pior voo com o seu trânsito (`worstFlightS`; sem bases, o voo mais
longo, `longestFlightS`), o alcance visual pelo pior voo e a distância à
base pelo voo mais longe da sua.

Sem bases, a divisão conta só o troço: o piloto muda de sítio ao longo do
eixo. Com uma base ou mais, cada voo tem de caber com a ida e a volta à
sua (`corridorFlightsForBases`), medidas como no relatório e no preflight
(`blockWorstTransitM`, com o raio efectivo da zona):

1. Se os voos da divisão sem bases já cabem no tempo útil, com o tempo
   real da rota (seguimento de terreno incluído) mais o trânsito, ficam
   iguais, ficheiro a ficheiro.
2. Senão procura-se o menor `n` de troços iguais, a partir de `n₀ + 1`
   (`n₀`: os voos sem bases), em que todos têm `tempo · k + trânsito
   ≤ 0,95 · tempo útil`; `k ≥ 1` é o maior alongamento que o relevo deu
   aos voos do passo 1. Vai até `min(2·n₀ + 2, 4·n₀, 60)`.
3. Em alternativa, cortam-se ao meio só os voos que não cabem, até
   `CORRIDOR_BASE_HALVINGS` vezes (2: um quarto do troço). Vale o que põe
   tudo a caber com menos voos; em empate, os troços iguais.

A base de um voo depende de onde se corta, e o corte da base: corta-se
primeiro e mede-se depois cada troço a partir da base que lhe calha, a mais
próxima, sem iterar. Cortar mais não aproxima a base: se nenhum pedaço de
um voo cabe, ele fica inteiro, a vermelho e com o aviso (`battery`). Assim
a divisão tem no máximo `4·n₀` voos, e se passasse de 60 fica a de sem
bases. Os voos já feitos de uma divisão que muda ficam no registo como
história, tal como ao mexer no eixo.

Seguimento de terreno (`src/mission/corridorTerrain.js`): o motor da área
(§5) aplicado às passagens. Cada passagem é uma polilinha com dobras;
cada troço entre vértices consecutivos é perfilado à parte (densificação,
corredor de ±30 m, Douglas-Peucker com a tolerância, sem tecto), e
os vértices ficam todos, porque dão a forma à passagem. As ligações entre
passagens são amostradas com as mesmas regras. Cada passagem fica assim
sobre o seu próprio chão: numa encosta atravessada, as passagens de cima
e de baixo têm alturas diferentes, e não a do eixo. A referência é a da
área (base com relevo, senão a mínima debaixo da rota). Na foto por
waypoint os vértices são as posições de foto: o motor devolve o índice de
cada vértice na rota nova (`vertexIndex`) e as acções são reindexadas; os
pontos acrescentados pelo relevo seguem sem foto. É a diferença para a
área, que nesse modo recusa o seguimento de terreno. Estatísticas sobre a
rota 3D; nome `_corridor-tf_nN`.

Relevo partilhado: a área e o corredor entram na mesma caixa de relevo
(secção 5), para um só MDT (da DGT ou o último levantamento) servir os
dois. A cobertura do corredor verifica-se
sobre a própria rota com margem para a amostragem lateral. Preflight:
seguimento pedido sem relevo que cubra a rota é bloqueio; sem base, diz a
cota assumida e avisa acima de 10 m de desnível, como na área.

## 9A. Circular («circlegrammetry»)

Módulo `src/utils/circular.js`. A área do modo Área coberta por uma grelha
de círculos sobrepostos, cada um voado com a câmara oblíqua apontada ao
seu centro: a geometria de Bilodeau, Esau, MacDonald e Farooque (2025),
tal como o UgCS 5.5 a planeia, verificada contra o campo do artigo.

Parâmetros: raio `R` (30 m por omissão, o recomendado pelo UgCS e usado
no estudo), sobreposição entre círculos `p` (50 % por omissão), pitch do
gimbal fixo (−45° por omissão; o UgCS aceita 45 a 70), velocidade própria
e rumo das fiadas (por omissão a aresta mais longa). A altura e a
sobreposição frontal são as do separador Área, ou as próprias do circular
(`circularConfig.ownParams`, que começa nos valores da área).

```
s     = 2R · (1 − p)                              passo entre centros
N     = ⌈L / s⌉ × ⌈W / s⌉                         fórmula (2) do artigo
u_i   = u_mid − (cols − 1)·s/2 + i·s               grelha centrada na caixa
ext   = (cols − 1)·s/2 + R − L/2                   extensão fora da área
```

`L` e `W` são os lados da caixa da área no referencial local alinhado
com o rumo das fiadas (metros por grau do elipsóide WGS84, série
clássica). A grelha é centrada na caixa e sai da fronteira, como no
UgCS; a extensão de cada lado é a que o artigo mede na fig. 7. Fiadas
em serpentina; o sentido de rotação alterna por fiada (horário numa,
anti-horário na seguinte). Cada círculo entra pelo ponto virado ao
círculo anterior (o primeiro pelo lado oposto ao segundo), dá a volta
completa e sai pelo mesmo ponto, que se repete sem fotografia; a ligação
entre círculos da mesma fiada mede assim exactamente `s`. Rumo ao centro
em cada ponto, pitch fixo, `takePhoto` em cada ponto, `turnMode`
`toPointAndPassWithContinuityCurvature` (`useStraightLine` 0), como a
órbita.

Fotos por círculo pelo **bordo distante** da pegada (M2-E5): a câmara
aponta ao centro e a pegada roda em torno dele — o bordo distante, à
distância `ρ_far` do centro, é o que mais anda entre fotos. Com a
meia-abertura vertical `v = atan(sH/2f)`, o bordo distante toca o chão a
`D_far = H / tan(|p| − v)` do ponto nadir, à distância oblíqua `t_far = H
/ sin(|p| − v)`, com a largura `w_far = t_far · sW/f`; `ρ_far = |D_far −
R|`, passo angular `Δθ = (1 − o) · w_far / ρ_far` e `nPts =
clamp(⌈2π/Δθ⌉, 12, 120)`; sem câmara, 24. Com `|p| ≤ v` o topo da imagem
é céu: recusa (`pitch-too-shallow`; com o pitch mínimo de −20° da
interface só os sensores de grande angular lá chegam). No campo do artigo
(P1 a 60 m, −45°, 80 %) dá 21 pontos a R 30 e 15 a R 60; a corda à
distância do eixo óptico, de antes, dava 12 pontos e 66 % reais, e o UgCS
usou cerca de 20 (399 waypoints em 20 círculos). Círculos que não vêem a
área (M2-E10): a grelha cobre a caixa alinhada com as fiadas e num L ou
num triângulo até 21 % dos círculos ficavam a mais de 2R da área;
descartam-se os centros a mais do que o alcance da pegada (`ρ_far +
w_far/2`, nunca menos de 2R) do contorno, mantendo a serpentina
(`discardedCount`). Tempo: `L₃D/v + 2·(N − 1)·v/1,7`, uma inversão à saída e outra
à entrada de cada ligação; estimativa por calibrar em voo. GSD no eixo
óptico (`computeGSD` com o pitch).

Seguimento de terreno por ponto: `h = AGL + (cota − referência)`, com a
cota de referência da área (§5: base com relevo, senão a mínima da
área); sem densificação, para as acções de foto não mudarem de índice.
Um ponto sem relevo (fora do MDT, ou um pixel sem dados) usa a cota mais
alta do seu círculo, o que o põe mais alto e nunca mais baixo; um círculo
sem relevo nenhum é erro, e sem cota de referência também: o preflight
bloqueia, nunca saem alturas planas. A cobertura do relevo mede-se sobre
os próprios círculos, que saem da área até um raio, e não sobre a área.
Blocos por círculos inteiros (`circularBlocks`): o bloco fecha quando o
círculo seguinte não cabe no tempo útil da bateria, contando o
deslocamento, duas inversões (`v/1,7`) por círculo que se junta — o fim do
anterior e a entrada neste — e o trânsito. Só com o deslocamento cada bloco
passava o tempo útil em 11–77 % consoante a velocidade (M2-E1).

O trânsito do bloco (`transitS`) é o do relatório e do preflight
(`blockWorstTransitM`): `((d(centro, 1.º) + r) + (d(centro, último) + r)) / v`,
com `r` o raio efectivo da zona da base. Contava-se `2 · d(centro, 1.º) / v`,
e um bloco que acabava longe da base chegava a 104 % do tempo útil. O bloco
fecha quando não cabe com a maior das duas contas: juntar um círculo nunca
encurta a rota mais a volta, e por isso uma divisão em que todos os voos já
cabiam fica igual, ficheiro a ficheiro. Não há outros tempos fixos neste modo
(as calibrações do IMU e o modelo medido do magnetómetro são só da área). Um
círculo que sozinho não cabe fica num voo seu, e o preflight avisa
(`battery-circular`). O corredor conta a deslocação só com bases marcadas
(§9), e a órbita não se divide pela bateria.

Obturador: a distância entre fotos ao longo do círculo é a corda
`2R · sin(π / nPts)`; compara-se, a dividir pela velocidade, com o
intervalo mínimo do payload, e a velocidade baixa se for preciso (§2) (antes usava, por engano, o intervalo das
grelhas da área).

A missão circular não tem geometria própria: usa o polígono da área e só
existe no projecto depois de se abrir o separador (`enabled`), até ser
retirada no painel. Antes, qualquer área gerava uma missão circular que o
resumo do projecto somava.

Conselho de sobreposição (`overlapAdvice`): o número de colunas mantém-se
enquanto `p ≤ 1 − L / (2R · cols)`, e o de linhas enquanto
`p ≤ 1 − W / (2R · rows)`; o painel mostra o intervalo `[min, max]` de
sobreposições com o mesmo `N` e sugere o máximo, porque no topo do degrau
os círculos saem menos da área (secção 4.2 do artigo).

Círculos a mais (`too-many-circles`, acima de 400): `suggestCircleRadius`
procura o menor raio que dá um plano, em múltiplos de 5 m entre 5 e 500 m.
`N` nunca sobe com `R`, e a procura é por bissecção na grelha; o raio
achado passa depois por `generateCircularPlan`, para a proposta dar mesmo um
plano. Quando nem 500 m chegam, ou o plano tem outro erro que o raio não
resolve (a inclinação rasa demais), não se propõe raio e o painel diz
porquê. A proposta só se aplica com o clique.

Verificação contra o artigo (93 × 131 m, R = 30 m): 50 % → 5 × 4 = 20
círculos a 30 m de passo, 25 % → 3 × 3 = 9 a 45 m; extensão de 25 m e
28 m (o artigo mede 28 e 24 m a 50 %, e 28 e 9 m a 25 %, com a
orientação da fiada trocada em relação à nossa). Não modelado: a
«cintura» de passagens de baixa inclinação que o artigo sugere para a
copa baixa; imagens nadir (o modo é só oblíquo, e o ortomosaico não está
avaliado); calibração do tempo em voo.

## 10. Pontos de inspecção e GCPs

Inspecção (`src/utils/inspect.js`): ordem manual com sugestão gulosa de
vizinho mais próximo (distância horizontal, sem altura, sem regresso à
base); cada ponto com altura (30 m por omissão), rumo (ausente = segue a
rota), pitch, foto e espera (`hoverS`: acção `hover` antes do disparo).

GCPs (`src/utils/gcp.js`), com base em Martínez-Carricondo et al. (2018)
e Sanz-Ablanedo et al. (2018): número sugerido
`clamp(5 + floor(ha/5), 5, 25)`; candidatos na fronteira (64 amostras,
recuadas `max(15 m, 3 % · √área)` para o interior pela normal da aresta
local — o lado em que um passo de 1 m fica dentro; o centróide só como
recurso: numa faixa de 3000 × 100 m o recuo para o centróide alinhava os
candidatos no eixo, M2-E8) e numa grelha interior (passo `max(50 m,
√(área/n)/2)`, ≤ 2500 nós), todos a pelo menos metade do recuo da
fronteira; selecção gulosa do ponto mais afastado, parando quando o
melhor candidato fica a menos de 10 m dos já escolhidos (pode devolver
menos do que o pedido). A área por GCP (`gcpStats`) desconta os buracos
(M2-E9).

Os alvos arrastam-se no mapa: o ponto do operador substitui o da heurística
para esse id (`gcpConfig.manual`, no projecto e no esquema), os outros
continuam a seguir a heurística, e «Repor posições» limpa-os
(`applyGcpManual`). O KML dos GCP, o relatório e a área por GCP usam os
pontos finais.

Com disparo por distância ou por tempo o mapa mostra onde as fotos saem
(`src/mission/photoPoints.js`): a cada intervalo ao longo da rota voada
dentro de cada grupo de disparo (os mesmos `triggerRangesForLines` da
exportação), a começar no primeiro waypoint do grupo e a continuar pelas
viragens curtas; nas ligações longas, fora dos grupos, não há fotos. Nos voos por células
cada linha tem o seu grupo (secção 6). Por
tempo o intervalo em metros é o mesmo (os segundos vêm de velocidade ×
intervalo). Com foto por waypoint cada foto é um ponto da rota, como sempre.

## 11. Exportação WPML

Módulo `src/utils/exporters.js`. Dois ficheiros num KMZ (`wpmz/template.kml`
e `wpmz/waylines.wpml`, `xmlns:wpml="http://www.dji.com/wpmz/1.0.2"` por
omissão; a versão escolhe-se, ver abaixo).
Coordenadas a 8 casas decimais. Alturas: `heightMode` e
`executeHeightMode` = `relativeToStartPoint`; cada placemark leva
`executeHeight` (waylines) e `height` + `ellipsoidHeight` (template) com o
mesmo valor `h ?? altitude`; `useGlobalHeight` = 0 quando o waypoint tem
altura própria. Rumo: `followWayline`, ou `smoothTransition` com o ângulo
normalizado de [0, 360) para [−180, 180]; o rumo fixo da grelha da área
(«Rumo da aeronave: fixo») escreve o mesmo ângulo em `smoothTransition` em
todos os waypoints da rota e de cada bloco — é o modo que a especificação
manda usar com um ângulo (`waypointHeadingAngle` obrigatório em
`smoothTransition`; `fixed` não leva ângulo). Gimbal: grupo `gimbalRotate`
no waypoint 0 (omitido com LiDAR) e por waypoint quando indicado. Espera
por waypoint (`hoverS`): acção `hover` com `hoverTime` (> 0 s em todas as
aeronaves, common-element.md), depois do `gimbalRotate` e antes do
`takePhoto` do mesmo grupo. Com `sensorType` LiDAR não sai nenhuma acção de
câmara, nem no `waylines.wpml` nem no `template.kml`: nem `gimbalRotate`
(global ou por waypoint), nem `gimbalEvenlyRotate`, nem `takePhoto`
(gatilho por distância ou tempo, ou por waypoint), nem
`startRecord`/`stopRecord` — um LiDAR num Skyport não tem gimbal nem
disparo que o WPML comande. Ficam o rumo por waypoint e a espera
(`hover`), que são da aeronave. Disparo por tempo: com o intervalo manual em
segundos, `photoIntervalS` vai tal qual para o `actionTriggerParam`; sem
ele, `interval / v` por defeito à décima (§6), o valor que o painel mostra.
`globalRTHHeight = min(1500, max(100, ceil(tecto da rota) + 20))`, com o
tecto = máximo entre a altitude nominal e todas as alturas dos waypoints
(uma missão num planalto 250 m acima da descolagem tem waypoints a ~350 m);
`takeOffSecurityHeight` 30 m. As duas alturas podem ser escritas pelo
piloto nas acções de segurança (`safety.takeOffSecurityHeightM`, de 1,2 a
1500 m como a especificação; `safety.rthHeightM`, de 20 a 1500 m, sem
limite na tabela): valem para todos os voos e entram nas verificações da
deslocação (`worstTransit`, `rthByFlight`).

Acções de segurança (`src/mission/safety.js`), escolhidas no cartão «Bases
e segurança» da área e no cartão «Acções de segurança» dos outros modos, e
as mesmas em todos: `finishAction` (no fim da missão: `goHome`, por
omissão, `noAction`, `autoLand` ou `gotoFirstWaypoint`), `exitOnRCLost`
(com o sinal do comando perdido: `executeLostAction`, por omissão, que
interrompe a missão, ou `goContinue`, que acaba a rota sem comando e depois
faz a acção de fim) e `executeRCLostAction` (a acção ao interromper:
`goBack`, por omissão, `landing` ou `hover`; só vale com
`executeLostAction`). Os parâmetros de exportação de todos os modos
(`buildAreaExport` e os de `exportParams.js`: corredor, circular, fachada,
órbita e pontos de inspecção) levam-nas, e os blocos herdam-nas; saem no
`missionConfig` do `template.kml` e do `waylines.wpml`. Ficam no projecto
(`safety`); um projecto anterior abre com as omissões, que são os valores
que a exportação escrevia antes. Na fronteira, um valor fora das listas cai
no primeiro valor permitido.
Posição do payload (`payloadPositionIndex`, o gimbalindex da página de
suporte de produtos da DJI): 0 é o suporte principal — no M300 RTK o de
baixo à esquerda, olhando para o nariz —, 1 o de baixo à direita e 2 o de
cima; 7 é a câmara FPV, nunca um payload de missão, e os outros valores
estão reservados. Cada aeronave declara os suportes que tem
(`payloadPositions`, `src/data/drones.js`): o M300 RTK e a aeronave própria
0, 1 e 2 (a própria parte dos enums do M300 e é o caminho para uma
aeronave modular que o catálogo não tem), as integradas (M3E, M4T) só 0.
A escolha é do projecto (`drone.payloadPositionIndex`, só escrita quando
não é 0); um projecto anterior, um valor fora da lista ou o de uma
aeronave sem esse suporte abrem em 0, e trocar para uma aeronave sem o
suporte volta a 0. O painel só mostra a escolha quando há mais do que um
suporte. O valor vai para o `payloadInfo` do `missionConfig`, para o
`payloadParam` do template (quando o payload nomeia a lente) e para cada
acção de câmara e de gimbal (`takePhoto`, `startRecord`, `stopRecord`,
`gimbalRotate`, `gimbalEvenlyRotate`), nos dois ficheiros, sempre o mesmo;
na fronteira, um número que não seja 0, 1 ou 2 é recusado. O relatório, a
checklist e a ficha da base dizem o suporte ao lado da aeronave quando ela
tem mais do que um. Nenhum ficheiro do comando com uma posição diferente
de 0 foi ainda importado (VALIDACAO §5).
O `Folder` do `waylines.wpml` leva `distance` (m) e `duration` (s), de onde
o Pilot 2 tira o progresso e o tempo em falta da rota: a distância é o
comprimento 3D (`routeLengthM`), a duração é a previsão do plano
(`durationS`) ou, sem ela ou com ela a 0, distância / velocidade (só 0
numa rota de comprimento nulo). Por bloco, a do bloco, sem trânsito.
Pontos de passagem (`passThrough`, lista paralela aos waypoints): no
`waylines.wpml`, `waypointTurnMode` =
`toPointAndPassWithContinuityCurvature`, `useStraightLine` = 1 e
`waypointTurnDampingDist` = `min(1 m, 0,45 × troço adjacente mais curto)`
(3D), que cumpre a regra da DJI de cada troço ser maior do que a soma das
curvas das suas pontas; abaixo de 0,2 m, e sempre no primeiro e no último
waypoint, o ponto fica com o modo da missão. No `template.kml` esses
pontos levam `useGlobalTurnParam` = 0 e `waypointTurnParam` próprio. Sem a
lista, o XML é o de sempre.

O `template.kml` conta a mesma missão que o `waylines.wpml` (M2 da revisão
de Outubro), porque o Pilot 2 voa o `waylines` tal como vem mas regenera-o
a partir do template quando a missão é editada e gravada no comando. Os
grupos de acções saem de uma só função (`buildActionGroups`) para os dois
ficheiros, com os mesmos ids. Um waypoint com rumo próprio leva no template
`useGlobalHeadingParam` 0 e o mesmo `waypointHeadingParam` do waylines
(modo, ângulo, ponto de interesse e sentido de rotação), sem
`waypointHeadingAngleEnable`: o elemento não está nas tabelas da DJI, e o
Pilot 2 só o escreve no waylines — no template de uma missão de waypoints
de um M4E o `waypointHeadingParam` do Placemark sai sem ele. Os restantes
ficam com o rumo global (`followWayline`). Gimbal: `gimbalPitchMode`
`manual`, com o pitch planeado nos `gimbalRotate` dos grupos, iguais nos
dois ficheiros — o que o Pilot 2 escreve nessa missão do M4E (`manual` e um
`gimbalRotate` no grupo do Placemark). Não se usa `usePointSetting` +
`gimbalPitchAngle`: com ele o pitch vai mudando ao longo de cada troço até
ao do ponto seguinte (template-kml, tabela do `gimbalPitchMode`), quando a
grelha quer o pitch fixo desde o waypoint 0 e a fachada e a órbita várias
inclinações com a aeronave parada no mesmo ponto. Consequência aceite: o
editor do Pilot 2 pode não mostrar o pitch planeado no campo de pitch do
ponto, só nas acções. Os testes comparam waypoint a waypoint o rumo e os
grupos dos dois ficheiros nos dourados da fachada e da órbita e nos casos
da circular e dos pontos de inspecção
(`tests/unit/template-waylines-rumos.test.mjs`), e o validador de
conformidade faz o mesmo em todos os ficheiros gerados. A ida e volta no
comando (abrir, gravar sem alterar, comparar o `waylines`) está por fazer
(VALIDACAO §6).

Validação na fronteira (`validateExportParams`), que lança
`MissionExportError` em vez de escrever o ficheiro: waypoints presentes e
≤ 65536, coordenadas finitas em [−180, 180] × [−90, 90], alturas finitas,
altitude finita > 0, velocidade em (0, 30] m/s, enums WPML numéricos,
posição do payload em {0, 1, 2}, versão do WPML só uma das de `WPML_VERSIONS`,
`photoIntervalM ≥ 0`, RTH em [2, 1500] (`globalRTHHeight`), pitch em [−120, 60], rumos em
[−180, 360), `takeOffSecurityHeight` em [1,2, 1500], intervalos de disparo
inteiros, crescentes e dentro da rota. Caracteres XML ilegais e substitutos
isolados são retirados dos textos. Blocos: um KMZ por voo num zip, com
waypoints, acções e intervalos de disparo locais ao bloco (nomes em
§11.3); a órbita por nível e os blocos da circular continuam com
`<nome>_b01.kmz`, ... pelo id.

Enums de aeronave e payload (`src/data/drones.js`) vêm da documentação
DJI (`dji-sdk/Cloud-API-Doc`), excepto os dois do M300 que 81 KMZ reais
exportados pelo Pilot 2 (M300 RTK, 2023–2026) contradizem: os payloads
PSDK de terceiros aparecem sempre como `65535/0`, e não como o `65534`
("PSDK Payload Device") da tabela do clone de 2024, e o P1 como `50/1` e
não `50/0`. A página viva de suporte de produtos (2026-11) não lista para
o M300 nem a P1 nem payloads PSDK («Can't support third-party payload
now»): esses dois pares assentam só nos ficheiros do comando, e o
preflight di-lo (`unverified-combo-enums`, VALIDACAO §5.4). Esses
ficheiros declaram ainda o namespace `wpmz/1.0.3`, e os ficheiros reais do
Matrice 4 (missão de waypoints de um M4E, patrulha e modelo de terreno de
um M4T) declaram `wpmz/1.0.6`, enquanto a exportação escreve `1.0.2`. A
1.0.2 é a dos exemplos do template e do waylines da especificação (EN e
CN) e a única com voo real (M3E em Setembro, M4T em Outubro de 2026,
VALIDACAO §5): fica a de omissão, em todas as aeronaves (decisão M12 da
revisão da exportação). Não há evidência de que o cabeçalho 1.0.3 ou 1.0.6
seja aceite com os elementos que escrevemos, nem de que o 1.0.2 seja
recusado; para o ensaio se fazer sem mexer no código, a versão é um campo
do projecto (`wpmlVersion`, «Versão do WPML» ao lado das acções de
segurança, a mesma em todos os modos), só de entre `WPML_VERSIONS` (1.0.2,
1.0.3, 1.0.6). Muda só o atributo do namespace, o mesmo nos dois ficheiros
e em cada KMZ de um ZIP de voos: os elementos continuam os da 1.0.2, e o
ficheiro é, fora dessa linha, igual byte a byte. Na fronteira, outro valor
(outra versão, um número, um texto vazio, um texto com aspas) é recusado,
porque iria para dentro de um atributo XML; um projecto anterior ou com um
valor fora da lista abre com a 1.0.2. Com outra versão o preflight deixa
uma nota (só a 1.0.2 tem voo confirmado). Enquanto o piloto não escolhe a versão
(`wpmlChosen` a falso), ela segue a da aeronave, também ao abrir o projecto, e o
preflight di-lo; escolhida, fica, e o preflight avisa se a aeronave pede outra. Um
projecto sem `wpmlChosen` e com outra versão não se ajusta (`src/mission/wpmlChoice.js`).
O importador lê as três (lê os
elementos sem olhar ao namespace) e o validador de conformidade também.
Nenhum enum do M300 foi ainda testado num comando real (ver `README`); o
procedimento e as alternativas, sem mexer no código, estão em VALIDACAO
§5.4.

### 11.1 KML da área

O KML que a aplicação exporta tem um só `Document`, um só `Placemark` e um
só `Polygon`, fechado, com `tessellate` e `altitudeMode clampToGround`, e
só o anel exterior. Não leva estilos, pastas, ponto de base nem GCPs: o
parser de KML do DJI Pilot 2 é estrito e um ficheiro com várias geometrias
é recusado ou importado em branco. Também não leva os buracos (K-B1 da
revisão da exportação): a missão de mapeamento do Pilot 2 não tem zonas de
exclusão, e um `innerBoundaryIs` é recusado ou voado por cima; os buracos
continuam a valer para os KMZ, que os contornam, e vão no KML «Bases e
blocos». Numa área em várias partes vai só a maior (as outras são células,
que o KMZ voa); as células desactivadas ficam dentro do polígono. Os
botões que o escrevem avisam destes três casos (no título, e numa nota no
cartão 7). O caso de uso é exportar a área e fazer o resto das
configurações no comando.

«Exportar KML da área» (no fim do cartão 7 e na seta do botão de exportar)
é o par KML do botão da missão e segue o critério dele: com a área num
voo, este KML da área; em vários voos, os KML dos blocos num ZIP (11.3),
numa pasta por base com bases e todos soltos sem elas — o rótulo diz
«(ZIP)» e a dica diz qual. Com a área em vários voos, este KML fica à
parte, na seta, como «Polígono da área (KML)».

O construtor (`buildAreaKML`) aceita extras — buracos, base, GCPs e uma
pasta com as faixas — que servem para inspecção em SIG e para o teste de
ida e volta, nunca para levar ao comando.

### 11.2 Conformidade com a especificação WPML

Auditada em 2026-09-24 contra `dji-sdk/Cloud-API-Doc` (template.kml,
waylines.wpml, common-element), campo a campo. Corrigido nesta auditoria:

- `globalTransitionalSpeed` tem intervalo [0, 15] m/s: passa a sair
  limitada a 15, e o M300 RTK deixa de oferecer 17 m/s (os 81 KMZ do comando
  nunca passam de 15).
- `gimbalPitchRotateAngle` tem intervalo por gimbal (M3E/M3T [−90, 35];
  P1 [−120, 30] pela ficha técnica; M4 série [−90, 35] pela ficha técnica, a
  confirmar): a fachada aceitava até +45°. Cada payload declara o intervalo
  (`src/data/drones.js`), a exportação recorta o pitch e o preflight avisa
  do valor pedido.
- uma câmara «Personalizada» que declara o par de um payload com `payloadParam` próprio (a P1
  no M400: 103/0 + 50/1) leva o mesmo `payloadParam` e a mesma sequência de foco no arranque
  (`declaredPayloadParam`, `src/mission/missionWpml.js`): para o comando é a mesma câmara, e
  sem eles perdia o foco sem aviso. Com outro par não há nada confirmado para escrever.
- `payloadParam.imageFormat` nomeia a lente nos payloads multi-lente: sem
  ele um levantamento térmico no M4T dispararia a grande-angular, que o
  Pilot 2 assume por omissão. O par do M4T escreve `visable` / `ir`, no
  `imageFormat` do template e no `payloadLensIndex` de cada acção de câmara
  (B2): é a grafia de todos os ficheiros reais do Matrice 4 escritos pelo
  Pilot 2 (missão de waypoints de um M4E, patrulha e modelo de terreno de um
  M4T), e a página viva lista `visable` no `payloadLensIndex`, com «M4D/M4TD
  only supports visable and ir»; a tabela do `imageFormat` diz `visible`,
  mas nenhum ficheiro real o escreve. Até Novembro de 2026 a grande-angular
  escrevia `wide`, que nenhum ficheiro do Matrice 4 usa. Limite conhecido:
  `visable` não escolhe entre a grande-angular e as teles do M4T — a foto
  sai da câmara do zoom corrente. Por confirmar em voo (VALIDACAO §5).
- `takeOffSecurityHeight` tem intervalo [1,2, 1500] m no comando; a
  fronteira aceitava (0, 200].

Corrigido na verificação contra as páginas vivas (Novembro de 2026):

- `globalRTHHeight` tem intervalo [2, 1500] m; a fronteira aceitava
  (0, 1500]. O valor automático é sempre ≥ 100 m.
- O tecto de waypoints é um só (`MAX_WAYPOINTS_PER_ROUTE` = 65536, de
  `wpml:index` em [0, 65535]): o preflight bloqueava já a partir de 65536.
- Nenhum troço do ficheiro passa de `MAX_LEG_M` (1950 m): a DJI pode recusar
  mais de 2000 m entre waypoints (o UgCS 6.2.0 corrigiu essa recusa, e a FAQ do
  Mobile SDK dá o mesmo limite). Os pontos a mais entram na recta, à altura do
  troço, com passagem sem paragem (`src/utils/legLimit.js`); o percurso, a
  distância e a duração não mudam, e o plano fica com os seus waypoints.
- `wpml:duration` a 0 (uma `durationS` de 0) voltava a dar o 100 % e
  00:00 do primeiro voo: só uma duração positiva vai tal qual.

Verificado e conforme: enums de `finishAction`, `exitOnRCLost`,
`executeRCLostAction`, `flyToWaylineMode`, `waypointTurnMode`,
`waypointHeadingMode`; `waypointHeadingAngle` em [−180, 180];
`waypointTurnDampingDist` > 0 só onde é obrigatório e nunca acima de 0,45
do troço adjacente; `useStraightLine` coerente com o modo; `actionTriggerParam`
> 0; `coordinateMode` WGS84 e `heightMode` relativeToStartPoint;
`positioningType` é opcional e não afecta a execução.

Documentado como obrigatório e omitido, tolerado nos voos reais do M3E
(Setembro) e do M4T (Outubro): `fileSuffix` da acção `takePhoto` (desvio
aceite, E2 da revisão de Outubro); `payloadParam` nos payloads de uma
só lente. Fica registado, não alterado, porque o ficheiro que voou é o que
está validado. Sem uso: `coordinateTurn` global (amortecimento fixo sem
verificação do troço) não é alcançável pela interface. 

**Distância entre waypoints (Dezembro de 2026, #283).** A página da DJI
(template-kml e waylines-wpml, `Point`, actualizada a 2026-12-10) diz: «The distance
between two adjacent waypoints must be greater than 2 m. If it is less than 2 m, the
aircraft will skip the waypoint and the task will not be executed as expected.» Até aí
não fixava nenhuma, e o preflight usava os 0,5 m do SDK. A constante é uma só,
`MIN_WAYPOINT_DIST_M = 2,1 m` (os 2 m e 0,1 de margem); a regra é da página, e nenhum
voo a pôs à prova.

A distância mede-se **em 3D**. A nota não diz se é em planta, e está num elemento só
com longitude e latitude; mas em planta proibia subir na vertical, que é como a
fachada muda de passagem e como se marca uma inspecção a duas alturas. Por prudência,
onde é a aplicação que escolhe os pontos a distância respeita-se em planta, que também
a garante em 3D. A subida da fachada entre passagens (0 m em planta) é a parte por
confirmar no primeiro voo (`docs/VALIDACAO.md`).

- **Pontas das linhas** (`separatePlan`, `utils/geo/separate.js`): o início de uma linha
  a menos disso do fim da anterior anda para dentro dela, ao longo dela; sem
  comprimento para isso, recua o fim da anterior, e só em último caso o início sai para
  fora. Uma linha mais curta do que o mínimo cresce até ele. A mudança é menor do
  que 4,2 m, as acções e o disparo acompanham a ponta, e o rumo é o mesmo.
  Com um waypoint em cada foto (ou nas marcas da L3), um núcleo mais curto também cresce,
  e um prolongamento abaixo de 3,15 m não tem waypoint próprio.
- **Relevo** (`spacedProfile`): só saem pontos que o relevo pediu, os mais baixos, e os
  vizinhos sobem o que faltar para a rota não passar em lado nenhum abaixo da que lá
  estava. Pontas, dobras, contornos de zonas e fotografias ficam.
- **Zonas a não sobrevoar** (`detourFor`): sai do contorno um canto perto de mais, se a
  margem continuar respeitada; senão, contorna-se pelo anel mais fora.
- **Fotografias por waypoint, corredor, fachada, órbita e circular**: o arredondamento do
  número de passos não os encurta abaixo do mínimo. Numa linha curta o passo pode por
  isso passar do intervalo pedido (5 m a 2,3 m são dois passos de 2,5 m, e não três
  de 1,7 m). No corredor, de duas fotografias a menos disso à volta de um canto fica uma.
- **Um passo pedido abaixo de 2,1 m não se alarga**: tirava sobreposição sem ninguém
  saber. O preflight bloqueia, e diz por modo o que mudar.

Bloqueia, e não avisa, porque a consequência que a DJI descreve é uma missão que não se
voa como planeada, com fotografias ou linhas em falta, e há sempre maneira de o evitar.
Os pontos de inspecção não passam pelo preflight: a exportação recusa-os com a mesma regra
e diz quais são (`inspectionExportParams`).

**Conformidade automática (Outubro de 2026; dicionário das páginas vivas
desde Novembro).** `tools/wpml-spec.mjs` lê as tabelas da documentação
oficial da DJI e grava `tests/spec/wpml-spec.json`: por elemento e pai,
tipo, enum, intervalo, obrigatoriedade (com os «obrigatório se…»),
aeronaves suportadas, ficheiro, linha e secção, a ordem dos filhos e a
versão do namespace nos exemplos, e, da página de suporte de produtos, os
enums das aeronaves (tipo e subtipo) e das câmaras (tipo, subtipo e
`gimbalindex`). A fonte é a página viva
(<https://developer.dji.com/doc/cloud-api-tutorial/en/api-reference/dji-wpml/>:
template-kml e waylines-wpml, actualizadas a 2026-12-10, common-element, de 2026-11-05, e
`/en/overview/product-support.html`, de 2026-12-01), que o JSON regista com
o URL, a data que cada página declara e a data do descarregamento. O
repositório `dji-sdk/cloud-api-doc`, de onde o dicionário vinha até
Novembro, parou em 2024-11, antes do Matrice 4.

O site é um VuePress: o HTML de cada página é uma casca e o conteúdo vem
num pedaço JavaScript com a função de render compilada. `tools/lib/
pagina-dji.mjs` lê esse pedaço com um analisador do subconjunto de
JavaScript que o compilador do Vue produz (sem o executar) e converte-o no
Markdown das fontes do repositório (tabelas com `|`, `código`, `<br/>`,
blocos XML), que o gerador lê pelas mesmas regras. Prova da conversão:
sobre o clone de 2024 e sobre a página viva, o mesmo gerador dá, nos 261
pares elemento/documento comuns, 55 iguais em tudo, 241 iguais excepto as
aeronaves suportadas (o acréscimo do M4D/M4TD, M4E/M4T e M5TD) e 20 com
mudanças reais da página (os enums remetidos para a página de suporte de
produtos, o intervalo do `globalRTHHeight`, a nota do `payloadLensIndex`);
o Markdown convertido, comparado linha a linha com o do clone, só difere no
que a DJI mudou. Para regenerar:

```
npm run spec:wpml -- --fetch     # descarrega as páginas para .cache/dji-docs (git-ignorada)
npm run spec:wpml                # regenera o JSON
npm run spec:wpml:check          # falha se o JSON divergir das páginas
node tools/wpml-spec-diff.mjs antigo.json tests/spec/wpml-spec.json   # o que mudou
```

O texto das páginas não entra no repositório; só o JSON derivado.
`--clone <pasta>` lê ainda o Markdown de um clone de `dji-sdk/cloud-api-doc`,
para comparar.

`tests/lib/wpml-conformidade.mjs` valida cada `template.kml` e
`waylines.wpml` gerados — a matriz modos × aeronaves de
`tests/lib/wpml-matriz.mjs` e os ficheiros dourados — contra esse
dicionário: pares pai→filho, enums (os das aeronaves e dos payloads na
tabela de suporte de produtos; as listas como `wide,ir` valor a valor),
booleanos, numéricos em decimal, intervalos, obrigatórios, «obrigatório
se…» codificados à mão, suporte por aeronave (pelo modelo exacto, do par
`droneEnumValue`-`droneSubEnumValue`: «M4E/M4T» suporta o M4T, «M4E» não),
versão do namespace (a dos exemplos, 1.0.2, ou uma com prova), ordem dos
filhos, coerência entre os dois ficheiros e empacotamento do KMZ. Tudo o
que a app escreve fora das tabelas está na lista `ALLOW` do validador com a
prova (81 KMZ reais, ficheiros reais do Matrice 4, voos): um elemento novo
sem prova faz o teste falhar, uma excepção que nenhum caso usa também, e
as divergências sem prova de campo ficam marcadas como abertas, com a
referência da documentação, e contadas no teste (VALIDACAO §7.1).

A matriz (M3-T11, alargada em Novembro e em Dezembro de 2026) tem 302 casos: a área por
distância, por tempo, por waypoint e com terreno, a fachada (uma e várias
inclinações), a órbita (foto, por nível, vídeo, várias inclinações), a
circular, o corredor (por distância e por waypoint) e os pontos de
inspecção em cada par com câmara (M3E, M4T grande-angular, M4T térmica,
M300 + P1, aeronave e payload próprios); LiDAR em área, área com terreno e
corredor (M300 + Mapper+ e o payload próprio em LiDAR); a área pelo
montador real (`buildAreaExport`, sobre o plano de
`planMissionFromProject`): blocos por área e dupla grelha com nadir em cada
par, LiDAR incluído, seguimento de terreno e mosaico por bateria, um
ficheiro por bloco; a posição do payload 1 e 2 (M300 + P1, M300 + Mapper+ e
a aeronave própria, em todos os modos); e o namespace 1.0.3 e 1.0.6 em cada
par. Em todos os casos com câmara há disparo (grupo por distância ou por
tempo, foto no waypoint ou gravação) e a lente escrita (`payloadLensIndex`)
é a do payload; com LiDAR não há acção de câmara, nem com o magnetómetro
(M300 RTK e Matrice 400 com o MagDrone R3, área com e sem relevo, com
curvas coordenadas em todos os waypoints do meio). A excepção é a Zenmuse
L3 no Matrice 400, que tira as fotografias RGB por intervalo ao longo de
cada linha (§11.4): plana, com relevo e em dois voos. As excepções da L3
na lista do validador têm por prova a rota de referência do Pilot 2, e o
`gimbalHeadingYawBase` `aircraft` só é aceite com o payload 117: noutra
câmara continua a ser o erro E1 da revisão. Os E2E validam cada KMZ
exportado ao lê-lo (`tests/e2e/kmz.mjs`), e os goldens do smoke levam um
resumo estrutural (`tests/golden/<cenário>.resumo.json`) que diz o que
mudou num diff.

### 11.3 Voos de uma área dividida: nomes e exportação por base

Módulos `src/mission/flightFiles.js`, `src/mission/areaExport.js`,
`src/mission/fieldSheet.js` e `src/mission/basesKml.js`. No campo
trabalha-se base a base (chega-se à base B e voam-se os voos dela), e o
Pilot 2 lista as missões pelo nome do ficheiro, que é também o título da
missão dentro do KMZ (`<name>` da pasta do `template.kml`). Por isso:

- **Um KMZ por voo**, com o rótulo do voo: `<missão>_<tipo>[-variantes]_<voo>.kmz`,
  com o nome e as variantes de `buildExportName` (E3.1), ex.:
  `corta-norte_area-tf_A-1.kmz`, `corta-norte_area-crosshatch-nadir-tf_B-3.kmz`.
  Sem bases, o voo é o número (`corta-norte_area_1.kmz`). O voo que só leva a
  figura de calibração acaba em `-cal` (`corta-norte_area_1-cal.kmz`). Só letras ASCII,
  algarismos, `-` e `_` (o nome da missão é limpo como sempre; um noutro alfabeto,
  ou com mais de 100 caracteres, leva uma marca do nome inteiro, `safeFileStem`; um voo sem
  base, `?-3`, que o preflight bloqueia, sairia `x-3`). Com 10 voos ou mais
  o número leva zeros à esquerda no ficheiro (`A-01` ... `B-10`), para a
  lista do Pilot 2, ordenada pelo nome, sair pela ordem de voo; no mapa o
  rótulo continua `A-1`. Nomes repetidos não acontecem (o número do voo é
  único); se acontecessem, o segundo leva `-b<id>`, e o ZIP recusa dois
  ficheiros com o mesmo nome em vez de escrever um por cima do outro.
- **Escolhas** (cartão «Resumo e exportar», atrás do mesmo preflight do
  botão do cabeçalho): «Todos os voos (KMZ, ZIP)» =
  `<missão>_<tipo>[-variantes]_voos.zip`, todos soltos; «Voos por base (KMZ,
  ZIP)» = `..._voos-por-base.zip`, uma pasta por base (`base-A/`,
  `base-B/`…) com os voos dessa base; «Um voo (KMZ)» = o KMZ desse voo
  sozinho. Com bases, o botão do cabeçalho descarrega o ZIP por base (um
  clique, um ficheiro: os dois ZIP com os mesmos KMZ punham cada voo duas
  vezes no Pilot 2), sem bases o de todos; o fim do cartão repete o par do
  cabeçalho («Exportar KML da área», «Exportar para o Pilot 2»), igual em
  tudo — nome, dica, preflight e ficheiro —, e a dica diz qual dos ZIP sai.
  Dentro de um ZIP, os KMZ vão pela ordem de voo (base a base, pela ordem
  dos rótulos, e em cada base pela ordem do mosaico). Os KML dos blocos
  fazem o mesmo par, todos soltos ou numa pasta por base (KML dos blocos,
  abaixo), e «Exportar KML da área» escreve um deles pelo mesmo critério: o
  por base com bases, o de todos sem elas.
- As alturas de cada KMZ são as do seu bloco (cota da zona da sua base,
  §4.1), qualquer que seja a escolha: exportar só a base B dá exactamente
  os mesmos ficheiros de B que exportar tudo.
- Uma missão sem divisão continua a sair num só KMZ, `<missão>_<tipo>[-variantes].kmz`.
  Com várias bases marcadas leva o voo, `..._A-1.kmz`, para se saber de qual se descola
  (`onlyFlightName`), em todos os modos; os ficheiros que partilham a base (um por bloco de
  círculos, por nível da órbita ou por voo do corredor) levam `_base-A` (`nameWithBase`). Os
  pontos de inspecção não têm base escolhida, e o nome não a diz.
- Antes (até à 1.3.0) os ficheiros dos blocos da área chamavam-se
  `..._bNN.kmz` pelo id do bloco e o ZIP `..._blocos.zip`; nenhum ficheiro
  nem teste dependia desses nomes, e o id do bloco continua na descrição do
  KML de campo.

**Ficha de campo por base** (`baseFieldSheets`), na checklist de campo e
no relatório: rótulo; coordenadas WGS84 com 6 casas (~0,1 m) e ligação
`https://www.google.com/maps/search/?api=1&query=lat,lon` (abre a aplicação
de mapas no telemóvel) mais `geo:lat,lon?q=lat,lon(Base B)` (RFC 5870);
zona («descolar até R m do ponto», o raio efectivo, e quando reduzida o
pedido, o desnível e a distância que a limitaram); cota de referência e
«voo entre 0 e +X m acima do planeado»; voos com o tempo do bloco mais o
trânsito de ida e volta no pior caso da zona, e o nome do KMZ de cada um;
conjuntos de baterias que a base pede (um por voo) contra os da equipa
(`flightsVsSets`); alcance visual da aeronave e o pior caso dos voos.
Na checklist, cada ficha é uma folha A4 (`BaseSheetPage`) com um código QR
da ligação `https` (lean-qr, correcção M, margem de 4 módulos, em SVG), o
lugar do voo no dia (`dayFlightOrder`) e o aviso da zona com a regra do
preflight (`zoneNotice`: sem raio, a baixar o voo `cause.belowM`, só
reduzida, fora do relevo); impressa, a letra só encolhe quando o conteúdo
passa a área útil da A4.

Por voo, a ficha leva a altura mínima e máxima e o RTH do KMZ, o 1.º waypoint visto da base
(distância e rumo) e o azimute das linhas, que falta quando a mais comprida dobra mais de 5°. Leva
também as zonas a não sobrevoar: os voos cujo trânsito as contorna, e os que, regressando a meio,
vão a direito por cima de uma (`returnCrosses`). O mapa (`SheetMap`, em SVG, sem imagem de satélite)
só entra se a folha continuar numa página com a letra a 88 % ou mais. Na Face e na Órbita sem base
há uma ficha do alvo, porque é do chão dele que contam as alturas.

**O papel dos outros separadores** (`modeMission`, `src/mission/modeMission.js`). A missão do
Corredor, da Órbita, da Face e do Circular lê-se dos argumentos com que cada um exporta
(`exportWPMLKmz` ou `exportBlocksZip`): um voo por ficheiro, com os números de `routeFacts`, a
função de onde `buildWaylinesWPML` escreve a distância, a duração, o RTH e as alturas. O relatório,
as fichas e a checklist recebem-na na forma da missão de área, e nenhum refaz as contas.

**Os parâmetros, por tipo de sensor** (`planSpec`, `src/mission/planSpec.js`; os textos em
`src/i18n/spec.js`). A linha dos parâmetros da ficha, o relatório e a nota do «Plano de voo
carregado» da checklist dizem o que o ficheiro leva, e não o que se pediu:

- por linhas (magnetómetro): altura com a tolerância com que a rota se fez (`magToleranceM`),
  velocidade, espaçamento, intervalo do controlo e, no relatório, a distância entre medidas
  (velocidade / cadência do registador), linhas repetidas entre voos, os dois sentidos,
  prolongamento e corte, margem, tipo de divisão e voo de calibração;
- LiDAR: a sobreposição lateral que sai do espaçamento e, na L3, impulsos, retornos, varrimento, a
  calibração do IMU e as fotos de `pointCloudPhotos` (intervalo e sobreposição frontal reais);
- câmara: as sobreposições que saem do disparo e do espaçamento, o GSD, o disparo e o gimbal.

O relatório tem ainda as zonas de exclusão (`reportZones`): número, tipo, sítio, área, a distância e
que voos as contornam no trânsito. O mapa dele enquadra tudo o que desenha (`mapPoints`): área,
linhas, bases com a zona de descolagem, zonas com a distância, o que ficou fora do plano e o
trânsito que contorna.

**A checklist por payload** (`checklistNeeds`, `src/data/sensorTypes.js`). Cada item diz do que
precisa (óptica, fotografias, bateria própria, GCPs, voo de calibração), e `fasesPara` tira os que
não se aplicam sem mudar o índice dos outros: o estado gravado é por fase, grupo e item.

**KML «Bases e blocos»** (`buildBasesKML`, `<missão>_bases.kml`), para o
Google Earth ou a navegação no telemóvel — nunca para o Pilot 2: uma pasta
por base, como as pastas do ZIP por base, com o ponto da base (a ficha na
descrição, mais a ligação do Google Maps da ficha de campo), a zona de
descolagem (círculo de 72 lados com o raio efectivo) e os blocos dela, pela
ordem de voo; os blocos sem base ficam na pasta «Blocos sem base». O
contorno de cada bloco é a célula do mosaico, com os seus buracos em
`innerBoundaryIs`, ou, no corte da serpentina por faixas, a área ∩ a faixa
de ±espaçamento/2 à volta das linhas do bloco (`blockOutlines`: `buffer` de
cada linha, união, intersecção com a área, turf) — o invólucro convexo da
rota, que se usava, deixava 32 % de um rectângulo fora de qualquer bloco e
sobrepunha blocos num U; num U um bloco pode dar mais de uma peça, cada
uma o seu `Placemark`. O rótulo do voo vai num ponto dentro do contorno
(`pointOnFeature`, também numa célula côncava), na maior peça, numa
`MultiGeometry` — é onde o Google Earth escreve o nome. Sem espaçamento
nem linhas, o invólucro convexo, como antes. Cores das bases do mapa
(`aabbggrr`). As descrições são HTML: cada valor é escapado como HTML (a
ligação como `<a href>`) e a descrição inteira como XML.

**KML dos blocos** (`src/mission/blocksKml.js`), cartão 7, o par dos dois
ZIP dos KMZ, com o mesmo prefixo. Um KML por bloco com o polígono e nada
mais — o ficheiro que o Pilot 2 aceita para definir uma missão de
mapeamento, que o comando planeia (altura, ângulo, margens e tempo são os
dele; a app refere cada bloco à cota mínima da zona da base e o KML não
leva altura) —, em dois ZIP: «Todos os blocos (KML, ZIP)» (`blocksKmlAll`,
`<missão>_area[-variantes]_kml.zip`), com mais de um voo, com ou sem
bases, os KML de bloco soltos na raiz pela ordem de voo; e «Blocos por
base (KML, ZIP)» (`blocksKmlByBase`,
`<missão>_area[-variantes]_kml-por-base.zip`), com bases, os mesmos KML
(o mesmo nome e o mesmo texto) numa pasta por base (`base-A/`, …;
`sem-base/` para um bloco sem base), mais `mapa/` em cada uma com o KML
«Bases e blocos» só dessa base. Nomes por `flightFiles`
com o tipo `poligono` (`corta-norte_poligono_A-1.kml`: a mesma ordem, os
mesmos zeros e o mesmo desempate dos KMZ, e um nome que não se confunde
com a rota WPML do mesmo voo na biblioteca do Pilot 2); o nome é o mesmo
no ficheiro, no `Document` e no `Placemark`. Um bloco de faixas com mais
de uma peça (um U) dá um KML por peça, `_A-1a.kml`, `_A-1b.kml`. Sem
buracos (K-B1): um bloco com buracos interiores fica nos avisos da
função; os recortados na fronteira já fazem parte do contorno. Um caminho
repetido dentro do ZIP é recusado (`duplicate-file-name`,
`buildFilesZip`).

### 11.4 Zenmuse L3 no Matrice 400: a gravação da nuvem de pontos

A referência é uma rota de área exportada pelo Pilot 2 no comando do
Matrice 400 com a L3 (Dezembro de 2026, WPML 1.0.6, #77). O ficheiro não
está no repositório porque tem a localização de um levantamento. A sua
impressão digital, que não depende do sítio, está em
`tests/unit/exportacao-l3.test.mjs`: enums, `payloadParam`, grupo de
arranque, ordem e parâmetros das acções de cada linha, intervalo das fotos
e calibração. O Pilot 2 escreve a rota como modelo `mapping2d`. A
aplicação escreve um modelo `waypoint` com as mesmas acções e a mesma
forma de rota; os grupos de acções têm a ordem e os parâmetros do ficheiro
de referência, e o intervalo das fotos calcula-se como o dele.

- **Par e aquisição.** `payloadInfo` 117/1 na posição 0. O
  `payloadParam` do template leva `returnMode`, `samplingRate`,
  `scanningMode`, `modelColoringEnable` (1) e `photoSize`. A tradução
  das escolhas do painel está em `acquisition.wpml` (`drones.js`):
  a taxa em Hz; 1, 4, 8 e 16 retornos → `singleReturnStrongest`,
  `quadrupleReturn`, `octupleReturn` e `sedecupleReturn`; varrimento
  linear, em estrela e não repetitivo → `repetitive`, `repetitivePro` e
  `nonRepetitive`; 25 e 100 MP → `default_l` e `large`. Vêm de 21 rotas
  exportadas pelo Pilot 2 no M400 com a L3 (#77, #150). Um só retorno
  oferece-se a 100 e a 1000 kHz, onde os ficheiros o mostram. Um valor sem
  ficheiro não se exporta: a fronteira recusa-o (`pointcloud-unconfirmed`).
  Um nome adivinhado poderia ser aceite pelo comando e ignorado pelo
  sensor, que voaria com outra definição sem aviso.
- **Arranque** (`startActionGroup`, só no waylines, como no Pilot 2):
  gimbal a −90° (`gimbalHeadingYawBase` `aircraft`), 1 s de espera, foco
  automático calibrado no centro da imagem, 0,5 s, foco manual no
  infinito, 1 s.
- **Cada linha.** O plano marca o início e o fim do troço útil com dois
  waypoints (`generateFlightLines` com `coreMarks`) e prolonga a linha
  30 m para lá de cada um (o prolongamento do Pilot 2; um maior, escrito
  no painel, fica). Os marcadores passam pelo seguimento de terreno
  (`mergePhotoWaypoints`) e pela divisão em voos. No início útil, a
  gravação: `startRecord` na primeira linha do voo, precedida da
  calibração do IMU, e `resumeRecord` nas outras. Do início ao fim útil
  (`betweenAdjacentPoints`): `gimbalAngleLock`, `gimbalRotate` a −90° e
  `startTimeLapse`, e um `multipleTiming` com o mesmo intervalo que repõe
  o gimbal. O intervalo é $(1 - s_f)\cdot 0{,}8221\,h / v$, com $s_f$ a
  sobreposição frontal pedida, e nunca menos de 2,001 s
  (`pointCloudPhotos`, #152): reproduz os 21 ficheiros. Quando o mínimo
  manda, a sobreposição sai menor, e o cartão da missão e o preflight dizem
  quanto e a que velocidade chegava. Essa velocidade tem a folga do aviso
  (`PC_SHORT_TOL_PCT`): é a maior a que a sobreposição ainda se lê como a pedida, 13,3, 10 e
  6,7 m/s para 60, 70 e 80 % a 80 m. As duas andam
  ligadas no painel (`linkPhotoSpeed`): escolher a sobreposição calcula a velocidade, dentro da aeronave,
  e escrever a velocidade calcula a sobreposição que ela dá com o intervalo mínimo. Mudar a altura mantém a
  sobreposição e recalcula a velocidade, se era a calculada ou deixou de chegar. Uma proposta de
  densidade já respeita a sobreposição, e não a muda. O aviso fica para uma missão que chegue com as duas em
  desacordo. Os 2,001 s são o intervalo mais curto
  desses ficheiros, com 25 e com 100 MP, e não o limite da câmara: a folha de
  especificações dá 0,5 s a 25 MP e 1 s a 100 MP (JPEG; 1,2 s em RAW, lida em
  2026-12-29). A pegada confere com ela: $0{,}8221 \times 300 / 8192$ dá 3,0 cm
  por píxel, o GSD médio que a DJI indica a 300 m. A sobreposição pedida
  começa em 70 % (guia de operação da L2, pág. 28, para ter nuvem e ortofoto no
  mesmo voo); a omissão do manual da L3 é 80 % (pág. 16). A lateral começa em
  50 % com LiDAR (`src/mission/sensorOverlaps.js`). O gimbal vai sempre a −90° e o rumo segue a rota, seja
  qual for o valor escrito para outra câmara: o painel não mostra esses
  controlos (`sensorControls`, `src/data/sensorTypes.js`) e o plano, o
  ficheiro e o relatório lêem os parâmetros que se voam (`effectiveParams`,
  `src/mission/effectiveParams.js`). No fim útil: `pauseRecord`
  (`stopRecord` na última linha, seguido da calibração), `stopTimeLapse`
  e `gimbalAngleUnlock`. Cada voo de uma missão dividida é uma gravação
  completa, com as duas calibrações.
- **Calibração do IMU** (`aircraftCalibration`): 3 idas e voltas de 30 m,
  `calibrationHeading` 0 no início e 1 no fim. Desliga-se na aquisição,
  e a rota passa a ser outra, como no Pilot 2 (#150): dois waypoints por
  linha, sem prolongamento; curvas coordenadas de 10 m, ou um terço do
  troço mais curto, em vez de paragens; uma só gravação, de
  `startRecord` no primeiro waypoint a `stopRecord` no último, com um
  grupo de fotos e um de gimbal a cobrir a rota. Um prolongamento escrito
  no painel mantém-se, e a gravação vai do primeiro ao último waypoint,
  onde a aeronave pára (#156). Com o contorno de uma zona a não sobrevoar
  entre a base e as linhas (§3.3), os pontos dele ficam fora da gravação: ela
  começa no primeiro ponto da primeira linha e acaba no último da última, e
  a aeronave pára nos dois (`surveyRangeOf`). As ligações entre linhas
  gravam-se. O preflight avisa.
- **Calibrações a meio das linhas (#156).** Uma linha num só troço, com mais
  de 225 s entre o início e o fim útil, parte-se em troços iguais, com uma
  paragem e uma calibração de uma passagem em cada divisão, sem interromper
  a gravação. É o que os dois ficheiros do Pilot 2 com linhas longas fazem:
  uma calibração numa linha de 256 s, duas nas de 549 a 665 s, e o maior
  troço que sobra tem 222 s. O limite exacto está entre 222 e 256 s, e
  usa-se o lado que calibra mais. O relatório, a ficha de campo e a checklist
  dizem quantas são na missão (`midLineCalibrations`). Nas rotas que seguem um modelo do terreno,
  partidas em muitos waypoints, o Pilot 2 não calibra a meio (linhas até
  277 s): aqui também não, quando o relevo parte a linha.
- **No mapa e em 3D.** Cada calibração vê-se no waypoint que leva a acção, com um círculo a
  tracejado no raio dela (30 m, à escala; `pointCloudMarks`, `src/mission/imuMarks.js`). O nome do
  voo fica à vista onde não tapa as linhas nem os rótulos dos voos (`labelRoom`), e aparece ao
  passar ou tocar em qualquer ponto.
  Não se desenha para que lado a aeronave parte: o ficheiro leva o ponto, a distância e as vezes,
  e o significado de `calibrationHeading` não está documentado. Está por ver em voo.
- **Só na área.** No corredor e na inspecção não há início e fim de linhas
  onde mandar gravar: o preflight bloqueia e a fronteira recusa
  (`pointcloud-no-lines`), até haver uma rota do Pilot 2 com a L3 num
  desses modos.
- **Dupla grelha.** Uma grelha voada ao contrário troca o início com o fim
  útil de cada linha (`reversePart`).
- **Paragens.** A aeronave pára nos extremos de cada linha e nos dois
  marcadores, como no Pilot 2 (`waypointStops` `'marks'`). Com
  seguimento de terreno, os vértices que o relevo acrescenta passam-se sem
  parar (`passThroughFor`). O painel não oferece a escolha das paragens
  com a L3.
- **O que fica de fora.** A linha de optimização de elevação que o Pilot 2
  acrescenta ao fim da rota (dois waypoints, gimbal a −45°, esperas), que
  serve a precisão altimétrica da nuvem no `mapping2d`. A margem do
  `mapping2d`. Os campos `waypointGimbalHeadingParam`, `isRisky` e
  `waypointWorkType` que o Pilot 2 escreve em cada waypoint. O ângulo de
  rumo de cada waypoint, que o Pilot 2 escreve mas que o modo
  `followWayline` não usa. O preflight diz que a linha de elevação não é
  incluída, e avisa quando o KMZ declara outra versão do WPML que não a
  1.0.6 do ficheiro.

**Tempo.** A rota conta quatro paragens por linha (dois extremos e dois
marcadores) com o modelo das inversões (§4, `lineStops`). Cada voo soma
duas calibrações:

`calibrationS = vezes · (2·d / v + 2·turnCostS(v))`,

ou seja, 51 s a 6,16 m/s com 3 idas e voltas de 30 m. As calibrações
entram na duração do KMZ, na bateria do preflight e na divisão em voos,
como tempo fixo por voo (`pcCalibrationS`, o mesmo mecanismo do tempo
fora das linhas do magnetómetro). As calibrações a meio de uma linha contam
no tempo dessa linha (`lineCalibrationsS`: uma passagem e a paragem, também
por medir). Sobre os waypoints da rota de
referência, o comprimento coincide (7309,3 m) e o modelo dá 1349,6 s
contra os 1384,8 s do Pilot 2 (−2,5 %). É coerência com o comando, não
validação: o tempo de uma calibração não foi medido em voo. O
dimensionamento das células por bateria (mosaico) não conta as duas
paragens extra por linha.

### 11.5 Oblíqua inteligente (Smart Oblique)

Com a Zenmuse P1 (M300 RTK e M400) e a grande angular do M4T, o Pilot 2 pode
voar uma só grelha e rodar a câmara entre fotografias, por cinco direcções: a
prumo, para a frente, para a esquerda, para trás e para a direita. A função vem
desligada e está em `src/mission/smartOblique.js`. Fontes, todas da DJI: a
tabela do template `mapping2d` (template-kml.md) e as perguntas frequentes da
P1 e da série Matrice 4.

**O ficheiro.** O `template.kml` sai como `mapping2d`, com
`smartObliqueEnable` a 1, a inclinação em `smartObliqueGimbalPitch`, a área de
cada voo, as sobreposições e a direcção das linhas. Segundo a documentação, é
o Pilot 2 que gera a rota a partir do template. As acções que rodam a câmara
entre fotografias não estão publicadas: o `waylines.wpml` leva a grelha do
nosso plano, a prumo. Um comando que não refaça a rota tiraria só as
fotografias a prumo, e por isso o preflight pede que se confiram as linhas no
comando. **Nenhum destes ficheiros foi ainda aberto num comando.**

**O plano que se vê é uma estimativa.**

- **Alcance das linhas.** Uma oblíqua vê um ponto a `h / tan|p|` da aeronave,
  com `h` a altura e `p` a inclinação. Para que a beira da área fique vista das
  cinco direcções, a grelha sai da área essa distância para cada lado: 120 m a
  120 m de altura e 45°. Conta para o tempo, a bateria e o alcance visual. Com
  a área dividida, cada bloco tem o seu prolongamento.
- **Espaçamento e passo.** Os da fotografia a prumo, com as sobreposições
  pedidas.
- **Velocidade.** Em cada passo cabem cinco fotografias:
  `v ≤ passo / (5 · t)`, com `t` o intervalo mínimo da câmara (0,7 s na P1).
- **Fotografias.** Cinco por passo em toda a grelha. O Pilot 2 tira menos junto
  à beira da área, e o número real é menor.

**O que não faz.** Não segue o terreno nem contorna zonas de exclusão, e cada
voo tem de ser uma área fechada: as três situações bloqueiam a exportação. Fica
de fora a M3E, que só fotografa três direcções e precisa de duas rotas.

## 12. Datums verticais tal como estão implementados

Módulo `src/utils/verticalDatum.js`. Cada fonte de relevo declara o seu
datum vertical (`verticalDatum`: tipo ortométrico / elipsoidal /
desconhecido, modelo, código EPSG, se é assumido, unidade):

- Terrarium: elevações em metros; a fonte não declara datum, assume-se
  ortométrico EGM96 (é o que os dados de origem, na maior parte, são) e o
  painel diz "assumido".
- MDT local: lidas as GeoKeys `VerticalCSTypeGeoKey` (5773 EGM96, 3855
  EGM2008, 5714 MSL, 5780 Cascais, 5782 Alicante, 5730/5621 EVRF; outros códigos
  assumidos ortométricos), `VerticalDatumGeoKey` e `VerticalUnitsGeoKey`
  (9001 m, 9002 pés, 9003 pés US; as outras fontes da unidade na secção 5); os valores da banda passam a metros na
  leitura. Sem GeoKeys verticais o datum fica "desconhecido (assumido
  ortométrico)". Um GeoTIFF geográfico 3D (4979/4937) declara alturas
  elipsoidais: o painel avisa e o preflight regista um aviso com seguir
  terreno ligado. Não há conversão elipsoidal ↔ ortométrico (o modelo de
  geóide não está embebido).
- WPML: alturas relativas ao ponto de descolagem; `ellipsoidHeight` é uma
  cópia do mesmo valor relativo, não uma altura elipsoidal.

O que anula o datum na prática: a altura exportada é uma **diferença** de
duas elevações da mesma fonte (`elev(ponto) − elev(referência)`), pelo que
um desvio constante do datum (a ondulação do geóide, que varia lentamente
à escala de um levantamento) cancela; o erro residual é a variação da
ondulação dentro da área, que não é modelada. As duas fontes nunca se
misturam num mesmo cálculo.

## 13. Importação de áreas e de missões

`src/utils/importArea.js`: KML (tags por nome local, `outerBoundaryIs`
preferido, `innerBoundaryIs` lidos como buracos), GeoJSON e Shapefile
zipado (reprojectado pelo `.prj` quando existe, abaixo). O formato é o do
conteúdo (`src/utils/fileKind.js`); a extensão só decide quando ele não o diz. Todos os polígonos do
ficheiro são devolvidos com os seus buracos, por ordem decrescente de área
(fórmula do cadarço); o maior é o contorno e os buracos dele entram no
polígono do plano (as faixas partem-se à volta deles; nenhum GCP cai
dentro; o KML exporta-os como `innerBoundaryIs`; editam-se no mapa, secção 3.1). As
partes restantes ficam disponíveis para voar como células, com a maior
como contorno. Anéis com mais de 400 vértices são simplificados
(Douglas-Peucker do Turf, tolerância de 1e-5 graus ≈ 1 m, dobrada até 8
vezes), e o cartão diz quantos havia, quantos ficaram e o maior desvio de um
vértice do ficheiro ao contorno. Um polígono cujo invólucro convexo tem menos
de 1 m² não se usa. Coordenadas projectadas detectadas por magnitude (|x| > 180 ou
|y| > 90) **ou por extensão** (mais de 2° em qualquer eixo: um polígono em
metros locais 0–5000 passava por WGS84) pedem um CRS de `CRS_OPTIONS`; o
membro `crs` de um GeoJSON, quando declara um EPSG da lista, é aplicado
sem perguntar, e quando declara outro fica como pista no pedido de CRS. Um
sistema em graus que a aplicação não conhece recusa-se: lido como WGS84, podia
cair centenas de metros ao lado. Uma coordenada que não é um número recusa o
ficheiro, com a coordenada na mensagem; uma escrita como texto (`"-8.42"`) lê-se.

**ZIP e KMZ** (`src/utils/archive.js`, o mesmo para a área, as zonas, as linhas e
as camadas de referência): lêem-se todos os KML, GeoJSON e shapefiles, também os
de KMZ e ZIP lá dentro (até dois níveis), com as regras do ficheiro solto, o
sistema de cada um incluído. Os polígonos de todos juntam-se por ordem de área,
como os de um só ficheiro com vários; um contorno igual em dois ficheiros conta
uma vez. O cartão diz os ficheiros com geometria que não se leram (GeoPackage,
DXF, missões, …). Dos ZIP de KML da própria aplicação lêem-se os blocos, e não o
KML da pasta `mapa/`, que os repete com as zonas e as bases. Um ZIP só com
missões recusa-se, a dizer quantas tem: importa-se uma de cada vez.

**Sistemas de coordenadas** (`src/utils/crs.js`, o mesmo para áreas, zonas,
linhas, camadas de referência e MDT). Um `.prj` da ESRI ou do QGIS diz a
projecção e o nome do datum, mas não como passar dele para o WGS84; lido tal
como está, um shapefile em Lisboa Hayford-Gauss entrava 201 m ao lado (E +103,
N −172 m) sem aviso, e um em Datum 73 cerca de 115 m. A aplicação lê do `.prj`
(WKT 1 ou 2) os parâmetros da projecção, o elipsóide e o nome do datum, e
aplica a transformação **de três parâmetros** que tem para ele (`+towgs84`).
Não usa grelhas NTv2: as da DGT são mais exactas (0,1 m) mas pesam megabytes e
teriam de ir com a aplicação. O erro, medido contra essas grelhas (PROJ 9.5) em
3937 pontos do continente:

| Datum | Δx, Δy, Δz (m) | médio | percentil 95 | máximo | o que se diz |
|---|---|---|---|---|---|
| Lisboa (Hayford 1924) | −304,046; −60,576; 103,640 | 2,2 m | 3,9 m | 5,8 m | 6 m |
| Datum 73 | −223,237; 110,193; 36,649 | 1,0 m | 2,0 m | 2,5 m | 3 m |
| ED50 | −87,987; −108,639; −121,593 | 2,1 m | 3,7 m | 4,4 m (grelha espanhola) | 5 m |
| ETRS89, PTRA08 | 0; 0; 0 | — | — | < 1 m (deriva das placas) | nada |

Os sete parâmetros da DGT baixariam o máximo para 5,0 m e 1,4 m: ficaram os três,
que são os que o MDT importado já usava, para a área e o relevo não se
desencontrarem. No ED50 a DGT não tem grelha: o erro mede-se contra a do
IGN espanhol (`SPED2ETV2`), que cobre a península, em 3869 pontos do continente. Os três
parâmetros são os da EPSG:5040. O PROJ escolhe por omissão os sete da EPSG:1989, que se
dizem exactos a 1 m, e o mesmo ficheiro cai lá até 9,4 m ao lado do que se vê aqui; mas esses
sete ficam a 7,8 m em média da grelha espanhola (11,2 m no máximo; 6,8 m junto à fronteira
leste), e com o sinal da rotação em Y trocado passam a concordar com os três parâmetros a 0,6 m
em média: é o que se espera de um sinal errado no registo. O cartão diz o sistema e o erro
sempre que passa de 1 m. Um
`.prj` com outro datum (Porto Santo, Açores, Lisboa 1890) não se converte às
cegas: em metros, pergunta-se o sistema com o nome do que o ficheiro declara; em
graus, recusa-se. Se o próprio `.prj` traz os parâmetros (`TOWGS84`), usam-se e
diz-se que a exactidão não se conhece. Pontos de controlo calculados com o PROJ,
e não com estas definições: `tests/unit/crs-prj.test.mjs`.

**Antes de aceitar** (`src/mission/importCheck.js`): pergunta-se se a área ou a
linha é essa quando o meio dela cai fora de Portugal (contorno a traço grosso,
com 10 km de folga; se com a latitude e a longitude trocadas cai dentro,
propõe-se trocá-las), quando fica a mais de 50 km da área e das bases do mapa, ou
quando tem mais de 10 000 ha. Ao pé do trabalho que lá está não se pergunta pelo
país. As bases e as zonas de fora a mais de 5 km da área nova ficam ou saem,
conforme a resposta, no mesmo passo do Ctrl+Z.

As
definições são as do registo EPSG e têm pontos de controlo em teste
(`tests/unit/crs-controlo.test.mjs`: Militar = Hayford-Gauss 73 +
(200 000, 300 000) a menos de 1 m em quatro cidades; as origens das grelhas
em Melriça; os meridianos centrais) — até Outubro de 2026 o EPSG:20790 tinha
`+lon_0=1,065 417` em vez de `+lon_0=1` e uma área ou um MDT nesse sistema
entravam 5,4–5,8 km a leste sem erro (M3-T1 da revisão do código).

`src/utils/importWpml.js`: reimportação de um KMZ (desta aplicação ou do
Pilot 2): rota pela ordem de `wpml:index`, altura por `executeHeight` →
`height` → `ellipsoidHeight` (valor único, ou mediana), velocidade por
`autoFlightSpeed` ou mediana por waypoint, área reconstruída pelo
invólucro convexo (ou rectângulo com 20 m de margem quando degenerado).

### 13.1 Ficheiro de projecto e sessão

`src/mission/project.js` (lógica pura) e `src/hooks/useProject.js`
(gravação automática em `localStorage` com 500 ms de espera, ficheiro
`.json`, hidratação única no arranque). O que se guarda são os campos de
`PROJECT_KEYS` — os mesmos que o App junta em `projectState`, que
`serializeProject` escreve, que `normalizeProject` lê e que o esquema
publicado (`public/schema/project-v3.schema.json`) conhece; o teste de ida
e volta (`tests/unit/projecto-ida-volta.test.mjs`) percorre-os todos num
estado fora da omissão, para um campo esquecido num dos sítios não
desaparecer em silêncio (M3-T4). Entre eles, `cells`: as células de uma
área importada em partes («Usar todas as partes como células»), que não
eram gravadas e deixavam a parte pequena fora do plano ao reabrir (M3-C3);
as células de uma área da âncora não se gravam, regeneram-se dela.

A gravação que esteja à espera faz-se logo ao sair da página ou ao escondê-la
(`pagehide`, `visibilitychange`), e o cabeçalho diz «a gravar…» enquanto o estado
não é o que está gravado.

O que está num ficheiro sabe-se por um resumo ao lado do projecto gravado (`PROJECT_FILE_KEY`):
o do projecto (`projectFingerprint`) e o do que se escreveu ou marcou na checklist
(`fieldLogMark`; as linhas do plano por voar não contam). O cabeçalho diz «em ficheiro» só com
os dois iguais, e «Abrir projecto» pergunta antes se algum não estiver; se a checklist do ficheiro
que se abre diz outra coisa, pergunta-se a seguir com qual ficar. A impressão (SHA-256) do
relatório é a do ficheiro que «Guardar projecto» gravaria nesse momento, com a checklist e os voos
feitos (`projectFileText`).
Desfazer a abertura repõe também a checklist, salvo se entretanto se escreveu nela.

**Dois separadores** (`src/mission/autosave.js`, `src/hooks/useAutosave.js`): há
um só projecto gravado por browser. Cada gravação leva `autosave: {rev, at}`
(número e hora; não vai no ficheiro) e, antes de escrever, compara o texto que lá
está com o que este separador leu ou escreveu por último. Se for outro, e não for
igual ao que se ia gravar, a gravação pára e pergunta-se qual fica. O evento
`storage` mostra o aviso logo, sem esperar pela alteração seguinte. Entre a
comparação e a escrita não há bloqueio: são da mesma tarefa síncrona. As marcas
de voos feitos têm chave própria e juntam-se, sem pergunta.

Ler um projecto: a geometria é validada à entrada — anel, buracos e
células com vértices `[lon, lat]` de números finitos e pelo menos 3, pontos
de inspecção com coordenadas e ids inteiros, âncora com centro ponto ou
nulo e dimensões positivas, parâmetros só com as chaves e os tipos da
omissão; um ficheiro com coordenadas que não são números é recusado
(`null`), não aberto a meio, porque deixava a página em branco — e, vindo
do armazenamento, em todos os arranques (M3-C5). A suite lê ficheiros
reais (M3-T12, `tests/fixtures/`): uma área como o Google Earth a escreve
(KML com estilos, um pino e um caminho que se ignoram), como o QGIS a
exporta (GeoJSON em CRS84 e em PT-TM06 com o membro `crs`, shapefile com e
sem `.prj` — sem ele a aplicação pede o CRS), um recorte de MDT em PT-TM06
(GeoTIFF float32) e projectos como as versões 1.0.1, 1.3.0 e 1.4.2 os
gravavam (a base única vira a base A, a bateria por combinação vira tempo
útil, o mosaico antigo com células desligadas abre com o de agora e uma
nota, o 1.4.2 valida contra o esquema). Um projecto gravado que
não se consiga ler (JSON inválido, versão desconhecida, coordenadas
inválidas) fica numa cópia datada
(`dji-mission-planner:project:v1:recusado:<data>`) antes de a gravação
automática escrever o estado vazio por cima, e a aplicação di-lo
(M3-C7).

A checklist de campo e o registo de voos vão no ficheiro de projecto desde a
versão 3 do formato (`checklist`, `src/mission/fieldLog.js`); um ficheiro das
versões 1 e 2 é igual, sem ela, e abre como abria. Na gravação automática não
vão: no browser têm a sua chave (`src/data/checklistStore.js`), uma por nome de
missão. A chave leva o nome simplificado e, quando a simplificação o muda, o
nome inteiro depois de um «~»: duas missões só com letras não latinas
partilhavam a mesma. As chaves antigas (uma só para todas as missões até à 1.4.2, a do nome
simplificado até à 1.6.0) continuam a ler-se, se a checklist que lá está diz que é da missão: vale
o nome gravado dentro dela, e não a chave. Uma chave de nome simplificado com a checklist de outra
missão fica como está, e a missão que a pedia grava na do nome inteiro. Nenhuma se apaga por se
abrir ou começar outra; só «Repor tudo» apaga, e só as da missão.

Ao abrir um ficheiro, a checklist dele junta-se à que o browser tem para a
mesma missão (`mergeFieldLogs`). Os voos feitos emparelham-se pelo bloco e pela
missão voada, com a regra de `matchFlightLog` (98 % da área, direcção e
comprimento das linhas, espaçamento, altura e sensor), e só sem o bloco pelo
rótulo; cada campo vazio fica com o do outro lado. Pergunta-se com qual ficar
quando os dois dizem coisas diferentes: horas diferentes do mesmo voo, um voo
feito num lado e desmarcado no outro, um item marcado num e desmarcado no
outro, ou uma nota, um campo ou um GCP com textos diferentes.

O registo acompanha o plano (`syncFlightLog`, `src/data/checklist.js`): cada
voo de agora tem uma linha; as linhas feitas que já não são de nenhum voo ficam
em cima, com «plano anterior», e nunca contam para o voo que hoje tem o mesmo
rótulo; as por fazer em que ninguém escreveu saem.

Os formatos antigos conhecem-se num só sítio, `src/mission/projectMigration.js`
(#222): `migrateProject` passa o ficheiro ao formato de agora uma vez, ao abrir,
no painel e no motor sem interface (os dois por `normalizeProject`), e diz de que
versão vinha (`migration.from`: `version`, `appVersion` e o formato, 1 a 4). Os
passos são três: a aeronave por um só nome e a duração da bateria na divisão (1),
a duração nominal com a reserva à parte (2), e a base única, a divisão de outra
geração e as escolhas sem os seus blocos (3). Antes deles, cada valor de
`split`, `battery`, `params` e `terrainFollow` que o esquema publicado não aceita
(`src/mission/projectFields.js`, comparado com o esquema por um teste) passa à
omissão e fica na lista `migration.corrected`, que o cartão 1 mostra e o motor
devolve em `warnings`. Um número positivo fora dos limites do seu campo no painel
(`PARAM_LIMITS`, `SPLIT_LIMITS`, `TOLERANCE_LIMITS`; a velocidade, o que a aeronave voa) fica no
limite mais próximo; zero ou menos, onde só cabe um número positivo, é a omissão: uma altitude
de -10 m não passa a 5 m do chão. O «Lado máx.» fora dos limites é sempre a omissão, para não
levar os blocos para fora da vista. Os campos que a aplicação não conhece saem, e dizem-se.

A geometria vê-se antes de qualquer conta (`src/mission/projectGeometry.js`): um vértice que não
é do mundo, um contorno com mais de `MAX_SPAN_DEG` ou mais vértices do que `PROJECT_RING_VERTICES`
e `PROJECT_VERTICES` recusam o ficheiro, com a razão. Um contorno de 5000 vértices planeia-se em
cerca de 1 s; um de 250 000 deixava o separador do browser parado.

Um plano de área com mais de `DENSE_PLAN_FLIGHTS` voos ou `DENSE_PLAN_LINES` linhas não se calcula
sem se confirmar (`src/mission/planSize.js`): 2000 ha com linhas a 5 m são mais de 2000 voos e
deixavam a página parada 18 s. A conta faz-se antes e por alto: a área, o espaçamento, o tempo útil
e a ida e volta à base mais próxima, sem geometria; fica em geral abaixo do que sai (até um terço).
Enquanto não se confirma, não há plano nem exportação, e o aviso por baixo do cabeçalho diz os números.

Se o browser recusa gravar, um aviso por baixo do cabeçalho fica até voltar a gravar, com o botão
que guarda o projecto em ficheiro, e fechar a página pergunta antes. O mesmo para a checklist, que
fica só na sessão.

Há três excepções, para o ficheiro não ficar menos seguro
do que pedia: uma margem às zonas a não sobrevoar ou uma folga por voo acima do
máximo ficam no máximo, e das marcas das zonas saem só as que não se lêem ou são de uma zona que o ficheiro não tem. Um projecto sem
`split.outsideZones`, como todos os de antes, abre sem zonas de fora e dá o mesmo plano.
Migrar o resultado outra vez não muda nada.

A mesma lista leva o que se corrige fora dessas quatro partes (#264): os campos da
âncora; as bases e os pontos de inspecção sem coordenadas, que saem, e o raio, a
altura, o rumo e a inclinação deles; a aeronave, o payload ou o suporte que não são
do catálogo; e a duração por combinação do formato 2 (`batteryByCombo`) que não se
lê, quando é ela que dá o tempo útil. Um número escrito em texto lê-se como número em
`batteryByCombo`, no raio de uma base e nos pontos de inspecção. A grelha da âncora
tem `MAX_CELLS` células no máximo (secção 15.1). `holes`, `cells` ou `split.outsideZones` que
não são uma lista de anéis recusam o ficheiro, como as coordenadas inválidas: aberto sem eles,
planeava-se por cima das zonas a não sobrevoar.

O resto do ficheiro corrige-se em `src/mission/projectValues.js`, com as regras de quem lê
cada parte, e entra na mesma lista:

| Parte | O que fica de um valor inválido |
|---|---|
| `missionMode` | a Área |
| `custom` | a omissão; um FOV acima de 180° fica em 179°; um enum ilegível fica por declarar, e a confirmação cai com o da câmara |
| `payloadTuning` | uma lente que a P1 não aceita sai (fica a de 35 mm); nos modos de aquisição, o que o LiDAR voaria (`lidarAcquisition`); o resto sai |
| `gcpConfig` | desligado; número automático, ou o inteiro abaixo se tinha casas decimais; os alvos ilegíveis saem |
| `faceConfig`, `orbitConfig`, `corridorConfig`, `circularConfig`, `obstacleHeightM` | cada número, o limite do seu campo |
| `safety` | a acção de omissão; uma altura fora dos limites fica neles, e uma ilegível é a automática |
| `wpmlVersion` | 1.0.2 |
| `wpmlChosen` | sai; a versão fica como está |
| `modeMemory` | campo a campo; sem um par de aeronave e payload do catálogo, sai inteira |
| `bases` (id e nome) | refeitos os vazios, repetidos ou ilegíveis; minúsculas e espaços são o mesmo nome |
| `blockBase` | sai a atribuição a uma base que não existe ou de uma chave que não é um número de bloco |

Um campo em falta, ou a `null`, não é uma correcção, e um projecto gravado pela aplicação
nunca dá nota (`tests/unit/projecto-ida-volta.test.mjs`). O cartão 1 diz cada campo pelo nome
que tem na interface (`src/components/panel/correctedField.js`); o motor, pelo nome no ficheiro.

A geometria de uma área com `areaOrigin 'anchor'` tem uma só regra, na migração, para o
painel e o motor darem o mesmo plano: a área refaz-se da âncora, e as células que venham
ao lado saem, com nota. Uma área da âncora não tem buracos: se o ficheiro os traz, a área
passa a `draw`, com nota, e ficam o contorno gravado (sem ele, o da âncora), os buracos e
as marcas de `split.noFlyZones`. Refeita da âncora, perdia-os, e a rota passava por cima das
zonas a não sobrevoar. As células são as do ficheiro ou, sem elas, as da grelha da âncora;
se o contorno gravado não é o dela, a grelha sai e diz-se (`anchor.cols`, `anchor.rows`).
Sem contorno e sem âncora que o dê não há área: saem os buracos e as marcas, com nota. Com um contorno gravado e uma âncora que não o sabe refazer (um
campo inválido, ou sem centro e com células), vale o contorno com as suas células, e a
área passa a `draw`; as omissões da âncora davam outra área.

Abrir um projecto substitui a **sessão inteira**: o anel, os buracos, as
células, as partes importadas, os avisos e o histórico de desfazer partem
do ficheiro ou do nada, e os parâmetros, o sensor próprio, o seguimento de
terreno e os GCPs partem das omissões e recebem o que o ficheiro traz —
antes só o anel era posto `if (n.ring)` e o resto fundia-se no estado
corrente: com a grelha da âncora aberta, o KMZ saía com a geometria da
sessão anterior e o nome do projecto novo, e um projecto v1 herdava o
prolongamento, a fiada e a margem que nunca teve (M3-C1). A âncora só
manda numa área com `areaOrigin 'anchor'`; qualquer edição à mão de um
vértice (arrastar, inserir, apagar) solta-a (`center: null`, origem
`draw`), porque com o centro posto o efeito regenerava o rectângulo ao
recarregar, ao mover a área ou ao abrir o projecto, e o vértice acertado
pelo operador perdia-se em silêncio (M3-C2). O «click» que o browser
dispara a seguir ao arrasto de um marcador cai no mapa (o marcador foi
redesenhado entretanto) e é ignorado durante 400 ms, para num modo de
clique (âncora, base, pontos) não contar como um clique do operador.

O ficheiro de relevo carregado é do projecto que estava aberto (#264): ao abrir outro só
fica se este gravar um com o mesmo nome (`demFile`), com o tipo, MDT ou MDS, que ele
grava; senão sai, e descarrega-se o relevo global. O que é do projecto e não se grava
(os passos do guia saltados ou confirmados, o aviso do modelo aplicado) segue o número
do projecto em curso (`epoch`, `useProjectSession`), que muda a cada abertura.

**Desfazer nunca apaga o que se fez depois** (#263). «Repor tudo» (`useProjectReset`) é
um passo que troca o projecto inteiro: só vale enquanto o projecto, tal como se grava,
for o de logo a seguir à reposição, sem contar o modo aberto nem o tempo útil da
Configuração. À primeira diferença, a outro passo do histórico ou ao fechar o aviso, o
passo sai do histórico. Um modelo de missão (`useMissionTemplates`) e os outros passos que
mudam vários campos da divisão de uma vez repõem, campo a campo, só os que ainda têm o
valor que o passo lhes deu (`undoFields`). A aeronave e o payload voltam juntos, com a
versão do WPML que levaram consigo, e o que o KMZ de um sensor próprio declara volta em
conjunto ou não volta. Desfeito do outro lado (a Geofísica, ou os outros modos), o lado
em que se está passa para a memória (`modeMemory`) como ao mudar de modo pelo menu.

Robustez do arranque e das janelas (M3-C4, M3-C6): a língua gravada lê-se
com guarda (um browser que recusa o armazenamento deixava a página em
branco); uma fronteira de erro no topo (`ErrorBoundary`, `scope="app"`:
«Recarregar», ou guardar uma cópia do projecto gravado e recarregar sem
ele) e uma à volta de cada janela carregada sob demanda — relatório, vista
3D, perfil — que mostra a mensagem dentro da janela e cujo «Fechar» repõe
o planeador; sem rede, o bloco do relatório que não chegava apagava a
aplicação inteira. Os três blocos pedem-se depois do arranque
(`requestIdleCallback`), para estarem na cache do browser antes de se ir
para o campo; um `WebGLRenderer` que não nasce fica como mensagem na vista
3D. A checklist de campo guarda-se **por missão**
(`dji-mission-planner:checklist:v1:<nome>`); a checklist antiga, sem
chave de missão, é anunciada como de outra missão, com «Começar uma nova»
ou «Continuar com a de …» (M3-U5). Com qualquer das respostas a antiga copia-se para a chave da
missão dela, se essa ainda não tem nenhuma. Sem nome gravado e com alguma coisa escrita, a página
pergunta se é desta missão.

**O bloco voado no registo de voos** (`src/mission/flownBlock.js`, #191). O
rótulo de um voo (A-1) muda quando se desliga um bloco, se muda uma base ou
se refaz a divisão. Uma linha com «Hora fim» guarda por isso o campo
`bloco`, que não aparece na tabela nem na impressão mas vai na gravação e no
JSON exportado: o id, o rótulo de então (`voo`), o contorno e os buracos da
célula ou, num voo por linhas, o invólucro da rota; o comprimento das linhas
em cada direcção; e a missão (`missao`: a altura, o espaçamento e o sensor,
que `withFlownMission` junta aos blocos). Um voo do plano está feito quando
uma linha com hora é do mesmo bloco, voado com a mesma missão:

1. A área comum é pelo menos 98 % da área de cada um dos dois. Um bloco
   refeito que o voado só cobre em parte, ou que é só parte do voado, fica
   por fazer; dois blocos voados não se somam. Um voo de uma só linha
   (invólucro com menos de 0,5 m de largura) não tem área: os extremos ficam
   a menos de 0,5 m da linha voada, com 98 % do comprimento em comum. Dois
   voos iguais em tudo distinguem-se pelo id; sem ele, nenhum fica feito.
   Uma área movida leva os blocos para outro sítio: ficam por fazer.
2. A direcção das linhas (±5°), o comprimento delas (±2 %), no total e em
   cada direcção, ser ou não a grelha nadir, o espaçamento (±2 %), a altura
   (a 0,1 m), o sensor e, na L3, a aquisição (taxa de impulsos, retornos,
   varrimento, resolução das fotos e calibração do IMU) têm de coincidir: mudar a altura, a sobreposição
   lateral ou o sensor, ou ligar a dupla grelha, deixa os voos por fazer, e
   repor o que estava volta a dá-los por feitos. Uma linha gravada antes
   desta regra não tem esses dados, e o que falta não se compara: uma célula
   reconhece-se só pela área, um voo por linhas pela área e pelas linhas. A
   sobreposição frontal, a inclinação da câmara e o seguimento de terreno não
   contam. A velocidade não se compara, mas pode mudar o voo (#231). Nas
   divisões que contam o tempo («Bateria», «Linhas», «Blocos») cabem mais ou
   menos linhas em cada voo, e os voos passam a ser outros. No magnetómetro,
   o prolongamento de cada linha é o tempo cortado vezes a velocidade
   (`magOvershootM`): com 2 s, mais 1 m/s são 2 m em cada extremo, e um voo
   com linhas de menos de 200 m muda mais de 2 % de área e fica por fazer.
   Repor a velocidade volta a dá-lo por feito. Na câmara e no LiDAR em
   «Quadrícula» a velocidade não muda nada. Um voo só com a figura de calibração não leva
   linhas do levantamento: em vez da altura e do espaçamento compara-se a altura da figura
   (`figura`, a maior entre a pedida e a do voo, com o seguimento de terreno).
3. Uma linha só com o rótulo (registos antigos) não conta como feita até o
   operador a confirmar no painel do dia («Confirmar pelos rótulos»), que lhe
   grava o bloco do voo com esse rótulo.
4. Escrita na checklist, a «Hora fim» grava o bloco do voo que tem o rótulo
   da linha nesse momento; corrigi-la não muda o bloco, e mudar o rótulo de
   uma linha feita passa-a para o voo desse rótulo.
5. Uma linha sem hora é uma linha do plano e segue o rótulo. Uma linha feita
   de outro bloco com o mesmo rótulo fica como está: «Marcar feito» e
   «Importar blocos do plano» juntam outra para o voo de agora.

Cada voo do registo é de um modo (`missao.modo` no bloco, `modo` numa linha por fazer; sem nenhum, da
Área). `matchFlightLog` só compara as linhas do modo do plano: as dos outros ficam no registo como
estão. Fora da Área, o comprimento da rota também tem de ser o mesmo (2 %). No corredor e no
circular compara-se em planta (`planta`), que outro relevo não muda: as subidas de um MDS alongavam a
rota no ar e tiravam a marca. Um registo sem `planta`, de uma versão anterior, compara-se com o
comprimento de então (`rota`).

O painel do dia diz quantos registos feitos não têm voo no plano, e quais;
nenhum se apaga.

O mapa marca os voos feitos com o painel aberto ou fechado (`useDayOperation`, a conta do painel):
um visto ao canto do rótulo e um véu escuro por cima das linhas do bloco (`drawDone`). Não vão no
relatório nem nas exportações.

**O chão já voado** (`src/mission/flownGround.js`). Uma mudança que refaz a divisão tira os voos
feitos do plano, e o véu e o visto iam com eles: não se via o que já estava voado, e podia
voar-se outra vez ou deixar um buraco. O registo guarda o contorno do que se voou, e o mapa mostra-o,
às riscas verdes com o rótulo com que se voou, seja qual for o plano. Só os que o plano já não tem: os
outros vêem-se como feitos. Cada voo por fazer com 2 % ou mais da área (`FLOWN_PART_FRACTION`) em cima
desse chão diz quanto, no mapa e no painel do dia; com 98 % ou mais está todo voado. É a área comum
com a reunião dos contornos. O voo de calibração não conta, que não levanta a área. É só o contorno: voar
outra vez a outra altura, ou com outro espaçamento, pode ser o que se quer, e nada se impede. Uma linha
do registo só com o rótulo (sem bloco) não tem contorno, e não aparece.

**A pergunta antes de perder marcas** (`src/mission/flownLoss.js`, #279). Com voos feitos, uma
mudança da geometria — mover ou rodar a área, um vértice, uma zona (também as de fora da área), os campos do rectângulo,
desenhar outra vez (também o rectângulo), importar, limpar, alinhar com um lado — calcula primeiro o plano que daria, com o motor
do painel (`planMissionFromProject`, com o mesmo relevo, bases e divisão), e compara o registo com
ele pelas regras de cima. Os voos feitos que deixam de o estar são os que a pergunta conta; nenhum,
e a mudança faz-se logo. Antes de perguntar, a aplicação vê se fixar os voos feitos (§4.5) os salva. Cancelada, nem a área nem o histórico mudam. Um arrasto pergunta ao
largar. Setas seguidas, ou um campo escrito tecla a tecla, são uma sequência: volta a perguntar só
quando a tecla seguinte tira voos a que ainda não se respondeu, e nunca duas vezes pelo mesmo. Ao
carregar em «Continuar» conta-se outra vez; se a lista mudou (um voo marcado noutro separador), a
pergunta mostra a nova antes de avançar.

Tudo o mais que muda os voos do plano pergunta da mesma maneira, com a mesma conta, e a frase diz o
que se muda, com o rótulo que o campo tem no painel («Mudar «Altura acima da descolagem» põe 12 dos
30 voos feitos por voar») ou, mudando vários, com o do grupo:

- os parâmetros do voo, a proposta do LiDAR e a do magnetómetro; a aeronave e o sensor;
  a bateria e o tempo útil; a divisão; o seguimento de terreno; as acções de segurança (a
  volta à base conta no tempo de cada voo, com zonas a contornar);
- na Configuração, só o que chega ao plano (`flightLimits`): as baterias, a zona da base, o alcance
  visual. Um nome ou o número de conjuntos não se conta;
- as bases (marcar, arrastar, retirar, o raio, «Propor bases», passar um voo para outra), uma
  célula ligada ou desligada e o ponto do voo de calibração;
- um modelo de missão e a passagem entre Área e Geofísica, que mudam vários campos e perguntam uma
  vez, com o total;
- o nome da missão: a checklist e o registo de voos guardam-se por nome. Com alguma coisa escrita
  ou marcada, mesmo sem voos feitos, pergunta-se se vão para o nome novo (`src/hooks/missionRename.js`):
  levar (uma cópia), começar vazia ou cancelar. A do nome antigo fica sempre guardada. Se o nome novo
  já tem a sua, só se usa essa: nunca se escreve por cima.

Os painéis recebem os setters de `useGuardedSettings` (`src/hooks/useGuardedSettings.js`), o único
sítio por onde os parâmetros passam pela pergunta; as bases e as células perguntam onde se mudam.
Com voos feitos, um campo ou um cursor não conta nem aplica nada a meio: espera pelo Enter, por se
sair dele ou por se largar (`src/components/ui/editGesture.js`), e a pergunta é uma só. No cursor
do ângulo, os toques seguidos nas setas são um só gesto, que acaba `KEYS_PAUSE_MS` (600 ms) depois do
último; entretanto o número ao lado mostra o valor «por aplicar», e o Esc ou o Ctrl+Z largam-no. Cancelada, o
campo volta ao valor que tinha e ao foco. O Ctrl+Z com o foco num campo é do campo só enquanto se
escreve nele (`src/hooks/areaGeometry/typedField.js`); logo a seguir a «Continuar» é o da aplicação. O que se confirma num parâmetro fica num passo do Ctrl+Z,
para as marcas poderem voltar; uma mudança que não perde voos não entra no histórico.

O Ctrl+Z e o Ctrl+Y fazem a mesma pergunta quando tiram marcas (`watch`, em
`src/hooks/useFlownGuard.js`). O que um passo repõe só se sabe depois de o dar: conta-se logo a seguir,
e «Cancelar» dá o passo contrário, com as pilhas de desfazer e de refazer como estavam. Desfazer uma
mudança a que se disse «Continuar» devolve as marcas, e não pergunta.

Um relevo novo conta-se com os voos feitos antes de entrar (`putTerrain`, em `src/hooks/useTerrain.js`).
Se algum se perdesse e os voos se puderem fixar (§4.5), ficam fixos. Senão, um ficheiro importado ou o
relevo global a pedido do operador perguntam, e «Cancelar» fica com o relevo de antes; uma descarga
automática não pára o trabalho: entra, e um aviso no topo diz os voos. Não se fixam os quadrados da
«Bateria» com câmara ou LiDAR nem os voos da L3, gravados linha a linha.

**O que muda sem ninguém o pedir** (`src/hooks/useFlownMarks.js`, `src/mission/flownMarks.js`). O
projecto guarda as linhas do registo que contavam e os valores da Configuração com que se planeou
(`flownMarks`: a distância VLOS, o raio e o desnível da zona de descolagem). Ao abrir, o que contava e
já não conta compara-se com o plano que esses valores davam. Se os voos se puderem fixar, ficam como se
voaram; senão, um aviso no topo diz quais e porquê: o valor que mudou, com um botão que o repõe, o
ficheiro de relevo que falta (não vai no projecto), ou o relevo descarregado. Por resolver, o aviso
volta ao reabrir; fechado, não. Sem nenhum a contar, a lista grava-se vazia. Um voo
marcado antes de o relevo chegar entra logo na lista, para se dizer se o relevo lhe tirar a marca. Um projecto sem o campo compara-se com os valores de origem da
Configuração, e só se diz o que eles expliquem. As linhas que se aceitou perder numa pergunta não se
repetem no aviso.

Não perguntam abrir um projecto nem «Repor tudo», que têm a sua pergunta. Os voos do corredor, da face,
da órbita e do circular contam-se com o plano de cada modo (`otherModesLoss`); a inspecção não tem voos
marcados. Os registos ficam sempre, e repor o que estava volta a dá-los por feitos.

## 14. Preflight

`src/mission/preflight.js`, calculado do mesmo estado que a exportação.
É o preflight do separador aberto, e desactiva todos os botões de
exportação dessa missão: o do cabeçalho, que exporta a missão do
separador aberto, e os de cada painel. Antes só o do cabeçalho estava
ligado ao preflight, e exportava a área qualquer que fosse o separador.
Cada item tem um botão que o resolve ou leva ao cartão onde se decide, ou
uma razão registada para não o ter (`src/mission/preflightActions.js`, #160;
um código novo sem entrada falha no teste); nada muda sem o clique, e o
rótulo diz o que muda. As notas vêm fechadas, com a contagem; o relatório
imprime tudo.
Bloqueios (desactivam o KMZ): sem plano; plano com erro (também a área
inválida, `invalid-ring`, #240); divisão em
células sem nenhuma para voar (`cellSplitError`, #194: `cells-all-off`,
todas desligadas, com o botão que as reactiva; `cells-too-many`, mais de
800; `cells-failed`, qualquer outro erro do mosaico), em que o plano não sai
— antes caía na área inteira, num só voo e sem bloqueio —, não há folhas de
voo nem relatório, e `planFromProject.js` dá o mesmo erro; relevo que não
cobre a rota exportada, em todos os modos (a descarregar, descarga
falhada, MDT importado curto, ou nenhum: secção 5); relevo em falta
debaixo da rota dentro da caixa carregada (`terrain-holes`: um tile em
falta ou uma zona sem dados do MDT, amostrada como a folga ao solo, a meia
resolução do relevo e 10 m no máximo (#139), com a fracção e o
primeiro ponto — o seguimento de terreno atravessava-o à cota do último
ponto válido e a folga saltava a amostra, M2-T1); trânsito entre a base e
a rota que entra no relevo (`transit-collision`, `transitClearance`: a ida
à altura do 1.º waypoint ou à de segurança da descolagem, 30 m, a maior; o
regresso à maior entre a altura do último waypoint e a de RTH; por voo com
bases, M2-T3; as pernas são `transitLegs`/`worstTransit` em
`src/mission/transitLegs.js`, funções puras que o App usa e os testes
importam, M3-T3); seguir terreno ligado sem relevo a cobrir a área; erro
do cálculo do terreno (o resultado do seguimento traz um código —
`ref-outside-terrain`, `no-plan`, `terrain-failed` com
o detalhe — que os painéis e o preflight traduzem, M3-C8; o bloqueio
«seguir terreno com foto por waypoint» desapareceu quando os pontos de
foto passaram a entrar na rota densificada); mais de 65536
waypoints numa rota (a maior, com
blocos); waypoints consecutivos a menos de `MIN_WAYPOINT_DIST_M` em 3D na rota exportada, em
todos os modos (secção 11.2, «Distância entre waypoints»). Nota (não é aviso): rota acima de 120 m do solo, o máximo da categoria aberta. Avisos: rota acima de 2000 waypoints; velocidade acima de 15 m/s, fora do
intervalo documentado de `globalTransitionalSpeed` e do de `autoFlightSpeed`
na tabela CN (chegam lá o M400, até aos 25 m/s da folha de especificações, e a aeronave personalizada); tecto AGL do
payload (`altitude + tolerância` com seguimento de terreno); fotos que a câmara não
acompanha nem à velocidade mínima, ou de uma câmara sem intervalo conhecido (secção 2; quando a
velocidade baixa e chega, é uma nota);
sobreposição no pior caso abaixo de 60/50 % (secção 2); arrastamento
acima de 1 px a 1/500 s; MDT com alturas elipsoidais; taxa de subida
exigida num segmento acima da velocidade de subida da aeronave, e de
descida acima da de descida (`Δh / (comprimento / v)`, subida/descida
M3E/M4T 6/6 m/s, M300 5/4 m/s, M2-T13); segmento acima de
5 km; tempo acima do útil de uma bateria (missão com trânsito de ida e
volta, ou por bloco com `timeS + transitS`); foto por waypoint sem paragem
(«Só nos cantos»), por validar em voo (área e corredor); base a mais de
2 km da área; base fora do relevo carregado (assumida a cota mínima da
área); sem base numa área com mais de 10 m de desnível (cota assumida e
desnível na mensagem); folga mínima ao solo abaixo de 15 m, ou, com o magnetómetro a
seguir o terreno, que voa a 10–15 m por norma, abaixo da altura pedida menos a tolerância
e 1 m (`magClearanceFloorM`: só o que passa mais baixo do que se pediu); folga do
trânsito base ↔ rota abaixo de 15 m (`transit-low`); zona de descolagem
com pontos sem relevo (`base-zone-partial`: a cota mínima só conta a parte
com dados). Bloqueios
acrescentados: rota que entra no relevo (folga negativa, amostrada a 40 m
sobre o relevo carregado, em todos os modos); base a uma distância cujo
trânsito de ida e volta excede o tempo útil de uma bateria. Lembretes: sem
base em terreno plano; alturas relativas à descolagem.

Pacote R-B da revisão do código: a fachada bloqueia quando o corredor de
voo corta a superfície do DSM (`face-clearance`, com as passagens e a folga
mínima, de `checkFaceClearance`) e avisa sem DSM local (`face-unverified`) e com parede por fotografar num canto (`face-uncovered`);
o corredor avisa das passagens sem cobertura (`corridor-uncovered`); a
altura de regresso que o KMZ escreve (`rthByFlight`, por voo com bases: o
tecto da rota desse voo + 20 m, mínimo 100 m) está no cartão 5, na ficha,
na checklist e no relatório, entra no remédio do `transit-collision` e dá a
nota `open-category-rth` acima dos 120 m (M3-U3). O erro do plano chega ao
preflight traduzido (`planErrorText`, dos dicionários de cada modo) e os
itens de rota dão o voo e as coordenadas do waypoint (`routePoints`,
`flightOfIndex`), não o índice; o aviso da bateria por bloco diz o rótulo
do voo (`blockFlightLabels`), o mesmo do mapa e do ficheiro (M3-U4, M3-U8).
A pastilha conta no singular e no plural, é neutra sem plano, e as caixas
dos cartões usam o nível do item correspondente (M3-U12). Os limiares são
testados na fronteira em `tests/unit/preflight-limiares.test.mjs` (M3-T5).

Revisão da Geofísica (#138, #139). A rota verificada de uma missão dividida
é a dos voos, um a seguir ao outro, com ou sem bases (`activeRoute`): sem
bases verificava-se o plano por dividir, que não tem os troços de controlo
de cada voo nem a sobreposição. Verificações novas:

- `transit-holes`: relevo em falta entre a base e a rota. Bloqueio, ou
  aviso com a base já fora do relevo.
- `return-collision` e `return-low`: o regresso a direito à base a partir
  de até 150 pontos da rota (`returnClearance`), à maior entre a altura da
  aeronave e a de regresso. Aviso, porque só acontece se algo falhar, com a
  altura de regresso que deixa 15 m de folga.
- Nos outros modos, as mesmas contas, códigos e gravidade, ficheiro a ficheiro (`modeFiles`,
  `src/mission/modeLegs.js`): no corredor, cada voo da sua base e na cota da zona dela; no circular
  em vários voos, cada bloco; na face e na órbita, a rota inteira, da base de descolagem escolhida.
  O RTH é o do ficheiro: `max(100, tecto + 20)`, com o tecto nunca abaixo da altura nominal que ele
  leva (`altitudeM`). Com a descolagem no chão do alvo não se sabe de onde a aeronave vem, e a ida e o
  regresso não se verificam. `transit-holes` só fica em aviso se todos os voos com buracos tiverem a base
  fora do relevo.
- `orbit-levels-collision` e `orbit-levels-holes`: os ficheiros de «Um KMZ por nível»
  (`orbitLevelLegs`). Um nível que não é o último acaba um ponto antes de fechar a volta, e o regresso
  de lá não é o da órbita inteira. Aviso no preflight, e só essa exportação fica impedida.
- Pontos de inspecção (`inspectRelief`), fora do preflight: folga das pernas entre pontos, ida, regresso
  e regresso a meio, da base mais próxima, com os mesmos 15 m. Colisão ou relevo em falta impede a
  exportação; o aviso está por baixo de «Exportar KMZ». Sem base, as alturas contam da cota mais baixa
  debaixo da rota e só se verificam as pernas.
- `no-base-relief`: sem base, a cota de referência é a mínima debaixo dos voos, e o desnível conta o
  terreno onde se pode descolar (`withTakeoffRelief`, `src/mission/takeoffRelief.js`): uma grelha de
  40 m, com `TAKEOFF_GRID_MAX` pontos no máximo, dentro do contorno convexo dos voos, e a rota inteira
  com as ligações entre eles. Aviso acima de 10 m. Numa área sem reentrâncias é o desnível da própria
  área; o terreno por fora do contorno não conta, porque qualquer encosta daria um aviso.
- `vlos-no-base`: sem base, voos em que o menor círculo que contém a rota
  passa do alcance visual menos o raio da zona de descolagem, a medida com que
  a divisão corta (`flightsOutOfSight`, 1 m de folga). Aviso. Era o alcance
  inteiro mais 1 %: com 500 m e uma zona de 100 m, um voo de 400 a 505 m de raio
  passava calado.
- `vlos-no-base-grid`, `block-vlos-split-grid` e `battery-block-grid`: os mesmos avisos numa grelha de
  blocos, onde cada célula é um voo e a «Divisão em voos» não conta: o que resolve são células mais
  pequenas, ou só o contorno da área com a «Bateria».
- `vlos-no-base-corridor`, `-circular`, `-face` e `-orbit`: a mesma conta nos
  outros modos, sobre os voos que saem em cada ficheiro. Até aqui só a área se
  verificava sem base, e a face e a órbita nem com ela (`route-vlos-face`,
  `route-vlos-orbit`; no corredor e no circular, `route-vlos-corridor` e `route-vlos-circular`, porque o
  que resolve não é dividir a área). Na face e na órbita com bases marcadas e nenhuma escolhida mede-se
  da mais próxima da rota (`route-vlos-face-near` e `route-vlos-orbit-near`, `nearestBase`), como as zonas
  e a inspecção, e o aviso diz qual; os tempos continuam sem ida nem volta, que não se sabe de onde são.
  Os pontos de inspecção, que não passam pelo preflight,
  dizem-no ao lado de «Exportar KMZ» (`inspectSight`).
- `vlos-zone-short`: o mesmo, quando o alcance menos a zona fica abaixo dos
  150 m a que a divisão deixa de cortar e uma zona menor chega. Aviso.
- `nofly-near`: rota a menos da distância pedida de uma zona a não
  sobrevoar, sem a cruzar (`routeTooClose`). Aviso.
- `mag-cal-far`: ponto de calibração a mais de 500 m da área (aviso) ou
  além do alcance visual (bloqueio). O ponto larga-se ao limpar, desenhar
  ou importar uma área.
- `mag-cal-alone`: sem bases, a figura de calibração não cabe, no alcance ou na
  bateria, com as linhas do seu voo e faz um voo só seu. Aviso. Com bases é sempre um
  voo só seu (#268), e a nota é `mag-cal-apart`.
- `mag-cal-battery`: o voo só com a figura passa do tempo útil. Aviso.
- `mag-cal-cells`: em células e sem bases marcadas, a figura fica fora da missão. Aviso.
- `mag-cal-from-base`: de que base descola o voo de calibração, e a que distância fica
  o ponto mais afastado da figura. Nota.
- `mag-cal-base-vlos`: a figura não se vê inteira do pior ponto da zona dessa base, a
  mais próxima. Aviso, com a acção «Descolar do ponto de calibração».
- `mag-cal-file-point`, `mag-cal-file-terrain`, `mag-cal-file-nofly` e
  `mag-cal-file-collision`: em «Bateria» e «Quadrícula», o que impede o ficheiro
  avulso da figura de sair (§14.1, #261). `mag-cal-file-near` e `mag-cal-file-low`:
  sai, mas a menos da distância pedida de uma zona, ou com menos de 15 m de folga.
  `mag-cal-file-nofly-base` e `mag-cal-file-nofly-path`: não sai, porque o trânsito não
  se consegue contornar; `mag-cal-file-nofly-zone`: a que distância da marca se pode
  descolar para ele (#279).
  `mag-cal-file-base`, `mag-cal-file-transit-holes` e `mag-cal-file-transit`: não sai,
  por falta de relevo na base ou no caminho até à figura, ou por entrar no relevo nesse
  caminho; `mag-cal-file-transit-low`: passa ali a menos de 15 m do solo;
  `mag-cal-file-battery`: não cabe no tempo útil com a ida e a volta (#268).
  Avisos, porque a missão não leva a figura.
- `mag-cal-stand`: no voo só com a figura, sem bases ou por escolha, a aeronave
  descola do ponto de calibração e o piloto fica lá (#229). Nota.
- `mag-cal-no-terrain`: o ponto de onde esse voo descola não tem relevo, e as
  alturas dele não têm cota de referência. Bloqueio, como numa base.
- `mag-cal-vlos`: o alcance visual é menor do que o raio da figura, que não se vê
  inteira nem do seu centro. Aviso.
- `block-vlos-zone`: um voo maior do que o alcance deixa com a zona de descolagem
  pedida, que se vê inteiro da sua base só porque o relevo reduziu a zona dela
  (#229). Aviso: 426 m de raio, para os 400 que 500 m de alcance e 100 m de zona
  deixam, cabem numa zona reduzida a 20 m, e o preflight calava-se.
- `block-vlos-detour`: as linhas estão ao alcance visual da base, e é o contorno de uma
  zona a não sobrevoar que o passa. Aviso, em vez de `block-vlos`, que mandava aproximar
  a base sem dizer a causa.
- Sem relevo que cubra a rota (`terrain-missing`, `terrain-loading`…), na Área, não se dizem os
  cruzamentos da rota, os trânsitos sem caminho nem as distâncias curtas: as ligações só
  contornam uma zona com o seguimento de terreno, e o que falta é o relevo. Ficam a base dentro
  de uma zona e a figura de calibração, que o relevo não muda.
- `nofly-curve`: só a curva coordenada entra na zona, com os waypoints fora
  dela (`curvedRoute`: o arco de círculo tangente aos dois troços, à distância do
  amortecimento). Bloqueio. `nofly-curve-near`: os troços a direito respeitam a distância
  pedida, e só a curva passa mais perto, sem contorno que o evite. Aviso, com a distância a
  que a curva passa: a zona em si não é atravessada, e a exportação fica livre. A nota das
  zonas deixa de dizer que a rota fica à distância pedida (`nofly-zones-unheld`).
- `nofly-crossed-cal` e `nofly-near-cal`: é a figura de calibração que cruza uma zona
  (bloqueio) ou passa a menos da distância pedida (aviso). A figura não se desvia das
  zonas, e os remédios são os dela: o ponto e o lado dos quadrados.
- `nofly-area-gone`: as zonas, com a faixa à volta, tapam a área toda, e não há plano. Bloqueio,
  em vez de `no-plan`.
- `nofly-crossed-mode` e `nofly-near-mode`: nos outros modos a rota não
  contorna as zonas; cruzá-las bloqueia (#154). `nofly-transit-mode`: o trânsito
  também não; `nofly-transit-near-mode`: passa a menos da distância pedida. Avisos.
- `nofly-zone-cut`: zona a não sobrevoar que parece cortada pelo contorno num projecto que não
  guardou a forma inteira (§3.1). Aviso.
- `nofly-transit-inside`, `nofly-transit-cal`, `nofly-transit-base`, `nofly-transit-closed`, `nofly-transit-path` e
  `nofly-transit-flat`: o trânsito de um voo não se consegue contornar (§3.3, #279). Bloqueio.
- `nofly-transit-zone`: a que distância da marca se pode descolar; `nofly-no-base`:
  zonas sem base marcada. Avisos.
- `nofly-rth`: um regresso a meio do voo passa a direito por uma zona. Nota: a
  aplicação não o pode impedir.
- `route-descent-rate`: descida acima do que a aeronave faz, à parte das
  subidas. Aviso.
- `mag-coarse-terrain` e `mag-bare-terrain`: magnetómetro abaixo de 50 m
  sobre o relevo global, ou sobre um ficheiro indicado como MDT, que só tem o
  chão (#157). Nota: sugere um DSM de alta resolução.

Bases múltiplas, bloco a bloco (missão de área com blocos e bases,
`blockBaseItems`; os blocos nomeados pelo voo e pelo id, «Voo B-4 (bloco
7)», as bases pelo rótulo): voo fora do alcance visual da sua base no pior
caso da zona, com a distância (aviso); tempo do bloco com o trânsito de
ida e volta da sua base acima do tempo útil (aviso, o nível de sempre da
bateria), e bloqueio quando só o trânsito já o passa (como a base
inalcançável); base fora do relevo carregado (bloqueio: a cota de
referência dos seus voos é desconhecida); bloco sem base com bases no
projecto (bloqueio; não devia acontecer); zona reduzida junto a um
desnível, com o raio, o pedido, o desnível e onde (`base-zone-reduced`,
nota, quando o chão dentro do raio pedido não baixa o voo — uma corta a
subir; `base-zone-drop`, aviso com quanto baixaria, quando descolar até ao
raio pedido punha o voo mais baixo — uma corta a descer ou uma encosta,
M2-T7; `base-zone-zero`, aviso, quando a zona fica sem raio; também na
rota única com bases, no corredor e no circular). Com blocos e bases
deixam de se aplicar o aviso de base a mais de 2 km da área, a bateria por
bloco sem trânsito e o `route-vlos` da rota única.

Bacias de visão (secção 4.3), por voo e por causa: parte do bloco atrás do
relevo visto do ponto da base (aviso a partir de 5 %, nota abaixo,
«O relevo tapa 18 % do voo A-3: há um obstáculo a cerca de 420 m da base A.»), e parte à vista
com o relevo em 60 % da zona de Fresnel do rádio
(«O relevo pode enfraquecer o sinal de rádio…», a mesma regra). Nada enquanto se calcula, com a
base fora do relevo ou só com pontos desconhecidos.

Descolagem da face e da órbita numa base sem cota conhecida (§8):
bloqueio (`takeoff-base-missing`, `takeoff-terrain-missing`,
`takeoff-ref-outside-terrain`), e também quando a altura maior da rota, contada da base e em metros
inteiros, não é positiva (`takeoff-above-route`): a exportação recusa esse ficheiro. Corredor partido em voos (§9): a bateria
conta-se pelo pior voo com o trânsito da sua base (`worstFlightS`), ou
pelo mais longo sem bases (`longestFlightS`), nunca pela soma.

### 14.1 Desenho de um levantamento magnético

Com um magnetómetro o preflight avalia também o desenho
(`magDesignItems`, `src/mission/preflight.js`; as funções em
`src/mission/magnetometer.js`).

**Espaçamento e altura.** Segundo Reid (1980), com $h$ a altura sobre as
fontes, o espaçamento $s$ entre linhas não deve passar de $2h$ para o mapa
do campo total, de $h$ para as derivadas e o ângulo de tilt, e de $h/2$
para a modelação. A aplicação toma $h$ como a altura sobre o terreno
(fontes à superfície, o caso mais exigente) e classifica a razão $s/h$.
A proposta (`magDesign`) voa à altura da fonte mais pequena que
interessa, nunca abaixo de 15 m, e espaça pelo critério do objectivo.
Tudo isto são avisos e notas: nada bloqueia. Reid trata do espaçamento; a
altura igual à fonte é regra prática. O critério do mapa evita a
sobreposição de espectros, mas com linhas a $2h$ uma fonte isolada do
tamanho de $h$ pode ficar entre duas: o preflight nota-o quando o
espaçamento passa da fonte pedida. Menos de 8 linhas dão aviso (regra
prática).

**Uma só superfície de altura (#140).** O seguimento de terreno sobe cada
ponto ao terreno mais alto à volta. Nos outros sensores procura-o a 30 m
para cada lado do eixo; num declive perpendicular às linhas isso subia-as
$30\,m$ vezes o declive e deixava as de controlo na altura pedida: 6 m de
diferença em todos os cruzamentos a 20 %. Com o magnetómetro procura-se em
círculo, em oito direcções fixas a 15 e a 30 m, e a altura passa a depender
só do sítio. A margem de segurança não diminui; a altura média fica acima
da pedida em terreno inclinado, e a tabela das linhas diz quanto. A
tolerância da simplificação não passa de um vigésimo da altura (as duas
linhas de um cruzamento têm cada uma a sua, e a soma cabe no limite abaixo) nem de
$s/2\pi$ (`magToleranceM`): é a condição $r\,\Delta h < 0{,}5$ de Reid no
número de onda de Nyquist, $r = \pi/s$. O preflight mede a diferença em
cada cruzamento de cada voo e avisa acima de um décimo da altura (2 m no
mínimo).

**Linhas de controlo.** Com N espaçamentos entre elas, a distância é
$N \cdot s$, sem passar de 1000 m (#147); o número é $\lceil W / (N s) - 0{,}1 \rceil$ (mínimo 1), com $W$ a
largura da área ao longo das linhas, e ficam centradas nessa largura: a
primeira e a última ficam a 0,55 do intervalo das pontas, no máximo (#180;
com o arredondamento por defeito, a ponta podia ficar a um intervalo inteiro).
São voadas no fim, em serpentina, com o mesmo prolongamento das linhas.
Na divisão por «Linhas» não ficam para os últimos voos: cada voo leva o
troço de cada linha de controlo que cruza as suas linhas
(`clipControlLine`). A logística fica a de um bloco por voo; o preço é que
uma linha de controlo deixa de ser voada de uma só vez, e a ligação entre
troços de voos vizinhos depende da linha de sobreposição, que os dois
cruzam. Por isso ela vem ligada (uma linha, #142), e o preflight verifica a
ligação que existe de facto (`flightGroups`): dois voos ligam-se quando
voam uma linha em comum ou quando o controlo de um cruza uma linha do
outro, e há aviso quando sobra mais de um grupo (também entre faixas, na
divisão por «Blocos»). Sem sobreposição, 1 km² em
três voos dava três grupos; com ela, um só em todos os casos corridos.

**O que é um troço de controlo válido.** O programa de processamento corta
2 s em cada extremo de cada passagem e chama troço útil ao que sobra; o
prolongamento $o$ das linhas é esse corte vezes a velocidade. Aceita uma
linha de controlo com pelo menos 100 m úteis e duas linhas cruzadas, e em
cada cruzamento ajusta as leituras a menos de 10 m do ponto, nas duas
passagens. Um troço de controlo que termine sobre a linha exterior não
conta esse cruzamento. Por isso cada troço, no plano e em cada voo, vai do
primeiro ao último cruzamento com o troço útil das linhas, mais 11 m, mais
o prolongamento, de cada lado: o comprimento útil é $(n-1)\,s + 22$ m para
$n$ linhas cruzadas. São os 10 m do processamento e mais 1: numa área de alguns
quilómetros, a convergência dos meridianos afasta as linhas norte-sul dezenas de
centímetros, e com 10 m à justa a linha do bordo perdia cruzamentos (#199). Se ficar abaixo de 100 m (duas linhas a 50 m), o troço
é alongado para os dois lados até aos 100 m úteis, sobre as linhas
vizinhas. Um troço que cruze uma só linha, ou que não chegue aos 100 m
dentro da linha de controlo do plano, não é voado.

Dois troços na mesma coluna (a menos de 1 m) que se sobreponham, ou cujas
pontas fiquem a 10 m ou menos, são um só (`joinControls`, #198), no plano e
depois do corte em faixas, onde a coluna de um limite podia cair sobre troços
já existentes. Dois troços afastados ficam separados, e nenhuma junção
atravessa uma zona a não sobrevoar. Cada voo leva partes dos troços do plano,
que por isso não voltam a tocar-se. Um troço que comece onde a linha anterior acaba
começa 1 m ao lado, e dois pedaços de uma linha do levantamento cujos
prolongamentos acabem no mesmo ponto são uma linha só. Sem isto havia
waypoints seguidos no mesmo sítio, e o preflight bloqueia a exportação.

**Tempo de cada voo.** Com o magnetómetro o tempo é o do modelo medido
(`measuredLinesTimeS`): o comprimento das linhas à velocidade de cruzeiro
$v$, mais $t_m$ (41 s por omissão) por mudança de linha com inversão do
rumo e $t_m/2$ por viragem até 135°, mais o que a ligação entre duas
passagens exceder $t_m v / 2$, à velocidade de cruzeiro. O que um voo
gasta fora da rota tem três parcelas, que se tratam de forma diferente
(#94). A descolagem, a subida, a descida e a aterragem são um tempo fixo
(3,5 min por omissão) descontado ao tempo útil da bateria. O trânsito é a
distância da base ao início da primeira linha mais a do fim da última de
volta, à velocidade de cruzeiro (`selfTransitM`): a base é, entre as
marcadas, a que fica com o voo na disposição das bases, a de menor alcance no
pior caso com o raio da zona (`flightBase`, #199), e sem bases é o próprio centro, que é
onde a base costuma ficar; também é descontado ao tempo útil. O tempo no
chão (2 min por omissão, a gravação do sensor antes de descolar) não gasta
bateria e conta só para a duração do dia de campo. Os três valores saem de
uma única medição de 6 a 7 min por voo fora das linhas, com a base a meio
do bloco: cerca de 2 min no chão, 1,2 min de trânsito (345 m para cada
lado a 10 m/s) e o resto na descolagem e aterragem; este último é uma
diferença entre dois valores aproximados. O tempo é o único orçamento: o
consumo não é modelado por fase do voo. No modo «Bateria», o lado das
células, que com o magnetómetro só ficam em projectos anteriores com voos feitos
(abaixo), é dimensionado com o mesmo modelo (`cellTimeCoeffs`): o tempo
medido por mudança de linha em vez do custo de uma inversão, as linhas de
controlo (`W/T + 1` linhas de comprimento `W` mais o prolongamento e a
margem para lá do último cruzamento) e o tempo fixo descontado ao tempo
útil; antes usava o modelo das inversões, e os voos saíam a 108–182 % do
tempo útil (#117). A margem em metros é repartida pelas células do bordo
(`cellsWithMargin`): cada uma leva a parte da margem que lhe fica
encostada, das células mais pequenas para as maiores, e a régua das
faixas é a da área alargada, como no plano único (#119). Na divisão, um voo fecha quando
o tempo assim calculado para as suas linhas e os seus troços de controlo
deixa de caber; as linhas repetidas do voo anterior
só entram se couberem com a primeira linha nova. Um voo precisa de duas
linhas para ter troços de controlo. Quando duas linhas com todos os troços
não cabem (linhas compridas), o voo leva menos troços, os que cruzam mais
linhas, repartidos ao longo delas, e nunca menos do que os necessários
para dois cruzamentos por linha; só fica com uma linha se nem assim
couber. O último voo não fica com uma só linha: recebe a última do voo
anterior, ou repete-a.

Uma linha que nem sozinha cabe no tempo útil voa-se sozinha, sem linhas
repetidas nem controlo, para o voo passar do tempo o menos possível (#199). O
corte não conhece as bases atribuídas à mão: a atribuição faz-se sobre os
voos já cortados, e contar com ela mudava os voos a que se refere. Nesse
caso o trânsito é o da base escolhida no resumo e no preflight, que avisa se o
voo não couber.

**Cruzamentos por linha.** O nivelamento quer dois cruzamentos por linha:
um fixa o nível, o segundo dá a deriva ao longo da linha. O mínimo de 30 m
entre os dois é o que o programa de processamento aceita, não o que uma boa
estimativa pede: numa linha comprida, dois cruzamentos tão próximos quase
não dizem nada da deriva no outro extremo. As fiadas
centradas não chegam às linhas curtas dos cantos de uma área que não é
rectangular. Para cada troço de linha com menos de dois cruzamentos, do
mais curto para o mais comprido, acrescenta-se um troço de controlo a um
quarto e outro a três quartos do seu comprimento útil (só o mais afastado
da fiada que já o cruza, se houver uma). Cada troço cobre as linhas
vizinhas contíguas na mesma condição e continua uma linha para cada lado,
para cruzar uma linha que já tem dois cruzamentos e ligar o canto ao resto
da rede. Os limites são os do programa de processamento: um cruzamento a
menos de 10 m do extremo útil de uma linha não conta, porque o valor no
cruzamento vem das leituras 10 m para cada lado; linhas com menos de 100 m
úteis não recebem troços, porque o processamento as recusa; e um troço de
controlo tem pelo menos 100 m e cruza pelo menos duas linhas, ou não é
reconhecido como linha de controlo. A um quarto e a três quartos de uma
linha de 100 m, os dois cruzamentos ficam a 50 m um do outro e a 25 m dos
extremos. Os dois cruzamentos têm de estar a 30 m ou mais um do outro:
uma linha com dois mais próximos recebe outro troço. Se a um quarto ou a
três quartos o troço só cruzar a própria linha (vizinhas desalinhadas),
tentam-se outras posições ao longo dela. As fiadas regulares que não
cruzam duas linhas (pontas de uma área em bico) não são voadas. O
preflight conta, pelos mesmos critérios, as linhas que ficam sem dois
cruzamentos válidos: são as de menos de 100 m úteis e as que nenhuma
vizinha acompanha em 30 m. Num varrimento de 1365 planos (rectângulos,
triângulos, trapézios, formas em L, T e U, áreas estreitas e irregulares),
38 linhas de 31 120 com 100 m úteis ou mais ficaram sem dois cruzamentos,
nenhuma em rectângulos.

As posições a um quarto e a três quartos são o ponto de partida: cada troço
vai para a posição mais próxima da malha das linhas de controlo (sobre ela, a
meio de dois intervalos ou, numa linha curta, a um quarto deles), se não se
afastar mais de um quarto do comprimento da linha (#180). Só fica fora da malha
quando assim a linha não teria os dois cruzamentos, ou no limite de uma faixa.

Estes troços são uma opção («Troços de controlo nos cantos», `magCornerControl`),
desligada por omissão: sem eles as linhas de controlo são só as da malha, todas
à mesma distância, as linhas curtas dos cantos ficam com um cruzamento ou
nenhum, e o preflight conta-as. Num octógono de 2 × 1,9 km com linhas a 40 m e
controlo a 200 m ficam 5 linhas em 125 sem os dois cruzamentos; com a opção
ligada, 1, à custa de dois troços de 140 e 200 m ao lado das colunas.

**Voos.** Na divisão por «Linhas», a sobreposição repete no início de cada
voo as últimas $k$ linhas do anterior (nunca entre linhas e linhas de
controlo). Nada mais se repete. Houve uma linha de referência, a linha de
controlo central voada inteira no fim de cada voo; deixou de existir, em
qualquer divisão, porque levava os voos para lá do alcance visual (até
1058 m de raio, para 1000 m). Um projecto antigo que a peça abre, e o valor
ignora-se.

**Divisão em blocos (#134).** Numa área grande, voos de linhas inteiras
afastam a aeronave da base para lá do alcance visual. A divisão por
«Blocos», e a «Bateria», que é a do magnetómetro por omissão e dá os mesmos voos
(abaixo), corta primeiro a área em faixas
na perpendicular às linhas (`cutIntoStrips`, `src/mission/magBlocks.js`)
e depois os voos pelo tempo útil dentro de cada faixa, como na divisão por
«Linhas» (`stripBlocks`). Cada voo é um bloco com o comprimento $L$ da
faixa ao longo das linhas e as linhas que cabem numa bateria.

- *Comprimento.* $L$ é o lado do quadrado que cabe numa bateria
  (`squareSideWithBaseTransit`, o mesmo do modo «Bateria», limitado pelo
  lado máximo VLOS), ou $\sqrt{2}$ vezes esse lado nos blocos
  rectangulares, de proporção 2:1 e com a mesma área, alongados ao longo
  das linhas e com metade das viragens. Com linhas de controlo, $L$
  arredonda a um múltiplo do intervalo entre elas. Pode escrever-se à mão,
  até ao comprimento da faixa mais comprida.
- *Limites.* As faixas são $n = \lceil S/L - 0{,}1 \rceil$, com $S$ a
  extensão do troço útil das linhas. Os limites escolhem-se entre as
  posições das linhas de controlo (`stripBounds`, programação dinâmica):
  as que dão a faixa mais comprida mais curta e, entre essas, as faixas
  mais iguais, com duas linhas de controlo ou mais em cada faixa (os
  limites contam), para cada linha ter os dois cruzamentos. Só contam as que
  cruzam 90 % das linhas que se cortam aí: um troço dos cantos cruza meia
  dúzia (#141). Se nenhuma escolha dá faixas até 15 % acima de $L$,
  acrescenta-se uma faixa; se ainda assim a mais comprida passa de
  $1{,}7\,L$, ou do máximo de uma faixa (abaixo),
  as faixas são iguais e cada limite sem linha de controlo leva
  uma sua. $L$ automático não passa de 1,5 vezes o alcance visual $V$, nem do
  lado comprido de um bloco 2:1 que caiba no círculo de um voo, de raio $R$:
  $4R/\sqrt{5}$ menos a margem dos limites e o prolongamento nas duas pontas
  (`lengthCap`). Aí o
  múltiplo arredonda para baixo, e se perder mais de um quarto fica o valor
  calculado. Como
  as linhas de controlo estão centradas na área, as faixas das pontas
  podem sair mais curtas ou mais compridas do que as do meio. Sem linhas
  de controlo, as faixas são partes iguais.
- *Máximo de uma faixa* (`longestStripFor`): 1,1 vezes o maior $L$
  automático, 1650 m com $V$ = 1000 m e uma zona de descolagem de 100 m, e
  cerca de 700 m com $V$ = 500 m. Vale para a faixa inteira, a união dos seus
  pedaços: um pedaço que a passe do limite só entra se a faixa ficar dentro do
  máximo. Se mesmo assim passar, a área corta-se em faixas iguais ou em mais
  faixas. Linha a linha, como era, uma crescia para um lado e outra para o
  outro, e havia faixas de 1037 m para um máximo de 825 m.
- *Tamanho de um voo.* Cada voo, controlo incluído, cabe num círculo de raio
  $R = V - r$, com $r$ o raio da zona de descolagem e um mínimo de 150 m
  (`flightRadiusFor`): do centro desse círculo o voo vê-se inteiro do pior
  ponto da zona, que é a regra das bases. O corte de uma faixa em voos é pelo
  que acabar primeiro, o tempo útil ou o tamanho (`inSight` em
  `splitIntoBlocks`). Com $V$ = 1000 m e as baterias do M300 e do M400 manda
  quase sempre o tempo; com 500 m manda o tamanho, e há mais voos.
- *Pedaços.* Cada linha parte-se nos limites. O troço útil de cada pedaço
  passa 20 m (`STRIP_OVERLAP_M`) para lá de um limite interior, os 10 m que
  o cruzamento pede e outros 10 m para um corte um segundo mais comprido,
  e o pedaço leva o prolongamento das linhas para lá disso. Assim, a linha
  de controlo do limite cruza o troço útil das linhas das duas faixas e
  voa-se nas duas: é ela que liga as faixas no nivelamento. Um pedaço com
  menos de 100 m dentro da sua faixa junta-se ao pedaço vizinho da mesma
  linha. Dentro de cada faixa a ordem de voo volta a calcular-se sobre os
  pedaços (`routeStrip`), e partes a mais de 800 m uma da outra, os braços
  de uma área côncava, não partilham voos.
- *Linhas inteiras na ponta.* O pedaço da ponta de uma linha que, na sua
  faixa, só cruza a linha de controlo do limite não se corta: a linha voa-se
  inteira com a faixa vizinha, onde cruza o limite e a coluna seguinte da
  malha. Cortado, o pedaço pedia um troço de controlo só seu, a meio ou a um
  quarto de um intervalo, desencontrado das colunas. A linha inteira pode
  passar de $L$ em quase um intervalo, e nunca do que o alcance visual admite
  (o máximo de uma faixa); acima disso corta-se e fica o troço. O que
  sobrar numa faixa da ponta com menos de 5 min de linhas, mudanças de linha
  incluídas (`MIN_STRIP_FLIGHT_S`), passa também para a vizinha: não vale uma
  descolagem. Em 80 casos (um octógono, um losango, um triângulo, um hexágono
  e um rectângulo, a quatro rumos, 40 e 50 m entre linhas, 20 e 30 min úteis)
  os troços fora da malha passam de 599 para 171, contra 170 na área sem
  blocos; os voos de 1409 para 1312 e o tempo total desce 7,6 %, sem nenhuma
  linha perder cruzamentos.
- *Controlo por faixa.* Os pedaços que ficam com menos de dois cruzamentos
  recebem troços próprios, como os cantos da área. Num rectângulo de
  2500 × 2000 m rodado 10° ficavam 38 de 170 pedaços mal cruzados; ficam 2,
  linhas de 50 m úteis que o processamento recusa.
- *Relevo (#228).* Por «Linhas» e por «Blocos» corta-se em planta e mede-se cada
  voo com o seguimento de terreno (as subidas e o contorno das zonas). Se algum
  passar do tempo útil, corta-se de novo com menos tempo, o que faltou ao pior
  mais 1 s, até seis vezes (`cutForRelief`, `src/mission/blocks.js`). Um voo com
  uma só linha do levantamento não encurta, e o preflight avisa. O da figura de
  calibração ainda encurta (#264): se leva uma linha ou nenhuma e passa do tempo
  útil, corta-se outra vez com a figura num voo só seu, e fica esse corte se os voos,
  somados, passarem menos. Os «Blocos» de uma
  câmara ou de um LiDAR, que só um ficheiro de projecto traz, cortam-se da mesma
  maneira (#240).
- *Voos.* Em cada faixa, a divisão por tempo útil corre sobre o plano da
  faixa: os seus pedaços, as linhas de controlo que cruzam duas ou mais
  delas e, na primeira, o voo de calibração. A sobreposição entre voos
  fica dentro da faixa: um voo só leva linhas da sua. Os voos ligam-se pela
  linha repetida e pelas colunas dos limites. O corte guloso enchia os voos pela ordem e deixava
  o último com o que sobrava (duas linhas, num voo de 9 min); com o mesmo
  número de voos, procura-se o tempo útil mais curto que ainda o dá
  (bissecção), sem aceitar um corte que perca cruzamentos ou linhas
  repetidas, e os voos de uma faixa ficam parecidos. O tempo de cada voo
  conta o trânsito até ao fim real, no controlo, e com
  bases o do pior ponto da zona de descolagem (#144). Numa área de
  2,5 × 2 km com linhas a 50 m e 30 min úteis, os voos de cada faixa
  ficam a menos de 30 % uns dos outros.
- *Faixas sem nada em comum (#155).* Numa área estreita com as linhas em
  diagonal, cada linha cabe inteira numa faixa e o limite não corta nenhuma.
  Nenhum controlo é comum às duas, e as faixas ficam por ligar no
  nivelamento: o preflight avisa (`mag-flights-unlinked`; onde a sobreposição não
  entra, o aviso é outro, ver adiante). Antes, a faixa de
  depois repetia uma linha da outra, que podia estar a centenas de metros
  (até 812 m para fora do bloco, numa área em U): cada voo fica no seu
  bloco, mesmo à custa da ligação. Com a sobreposição e o controlo já activos o aviso é
  `mag-flights-unlinked-active`, e o botão propõe o que liga os voos (`linkFlights`,
  `src/mission/linkFlights.js`): linhas de controlo mais apertadas, com ou sem os troços dos
  cantos, ou, onde nenhuma chega, a direcção óptima ou a perpendicular, nunca a menos de 60° das
  estruturas quando estão indicadas. Cada proposta planeia-se antes de se mostrar, até 1500 linhas, e
  passa pelo preflight (`areaTrial`, `src/mission/areaTrial.js`), que se compara com o do plano de
  agora: a que traz um bloqueio não se mostra; mostra-se a primeira que não traz avisos ou, se todas
  os trouxerem, a que traz menos, com o nome deles no botão. O tempo é o de todos os voos, com as
  manobras, as deslocações e as descolagens. A procura começa com o aviso à vista e faz-se por etapas,
  sem prender a lista. Em 500 missões ao acaso, 75 com o aviso: 57 propostas, nenhuma com bloqueio
  novo, 46 sem nenhum aviso novo e 11 com ele no botão.
  Em 1329 missões ao acaso (7 formas, rectangulares, côncavas e estreitas), 168 ficavam por ligar: o controlo resolve 120, a
  direcção 47 e nada resolve 1. O tempo de voo sobe 10 % na mediana e até 101 %. Mais linhas de
  sobreposição não resolveram nenhuma de 60.
- *Onde a sobreposição entre voos não entra* (`overlapUnused`). Só há linhas
  repetidas por «Linhas», «Bateria» e «Blocos». Nas outras divisões o campo fica desactivado, com a
  razão, e o aviso diz o que ali resolve. Medido em 1200 × 1200 m, linhas a 25 m, com e sem
  sobreposição: na quadrícula e nos quadrados por bateria (os de projectos anteriores) cada voo
  fica sozinho (14 a 36 voos, outros tantos grupos), com qualquer intervalo de controlo, porque o controlo de cada célula não sai dela; por
  «Faixas» (área máxima) 9 voos em 9 grupos sem controlo, e um só grupo com ele, que cruza as
  linhas de todos; por «Blocos» com controlo, um só grupo. Numa grelha importada é como na
  quadrícula, e a divisão por «Blocos» não se aplica.
- *«Bateria» com o magnetómetro* (`plannedSplit`, `src/mission/plannedSplit.js`). O projecto
  guarda `split.mode: 'battery'`, e planeia-se como «Blocos», com a forma e o comprimento
  automáticos: o que estiver guardado de forma, comprimento, lado máximo, folga e quadrados
  desligados não conta, e o cartão di-lo onde o havia. Em quadrados cada voo ficava sozinho. Em
  180 missões ao acaso, medidas nos KMZ com contas à parte: 2182 voos passam a 1629, 586,5 h a
  553,3 h, as missões com os voos num só grupo de 4 a 180, nenhum ponto da área por cobrir e
  nenhum voo acima do tempo útil, antes e depois. *Limite:* o corte garante que cada voo cabe no
  alcance visual a partir de um sítio, e não da base marcada, como por «Blocos». Com as bases ao
  acaso, 880 voos fora do alcance da sua base passam a 784; mas em cerca de 4 das 180 missões há
  um, por 4 a 24 m, onde não havia nenhum. O preflight avisa sempre.
- *Projectos anteriores em «Bateria» com o magnetómetro* (`settleDivision`,
  `src/mission/projectMigration.js`). Com algum voo feito na checklist, a do ficheiro ou a do
  browser para o mesmo nome de missão, ficam os quadrados em que se voou (`split.keptCells`), com
  as mesmas rotas, números, rótulos e bases; o cartão diz que os voos não se ligam e oferece
  «Dividir de novo». O voo de calibração e as linhas nos dois sentidos, que essas versões não punham
  nas células, ficam de fora, também em «Quadrícula» e numa grelha importada (`asFlown`,
  `areaPlan`): a figura mudava os rótulos de todos, e as linhas punham por voar o voo que as levasse.
  O preflight di-lo (`mag-cal-kept`, `mag-reciprocal-kept`), e «Dividir de novo» inclui-os. Sem voos feitos, abre com a divisão de agora e a nota `linked`. Decide-se uma vez, ao
  abrir ou ao recarregar a página. *Limite:* um ficheiro sem checklist, num browser que também
  não a tem, abre como sem voos feitos.
- *Uma faixa só.* Uma área que cabe numa faixa divide-se só pelo tempo
  útil, como por «Linhas».

**Voo de calibração.** Um oito de lados rectos, alinhado com as linhas do
levantamento (#147) e centrado no ponto escolhido (`calibrationLegs`): os
quatro rumos são os das linhas e os do controlo, nos dois sentidos. Kaub et
al. (2021) voaram o R3 com quatro das oito pernas alinhadas com o
levantamento e recomendam calibrar todos os dias (parâmetros de seis dias
davam cerca de 20 nT de desvio); por isso vem ligado. Com as linhas a
norte, sobe pelo lado comum (N), contorna o quadrado de leste no sentido dos ponteiros (E, S, O),
sobe outra vez pelo lado comum (N) e contorna o de oeste ao contrário
(O, S, E). Cada canto é cortado 20 m de cada lado (ou um quarto do lado, se
for menor), e a aeronave faz duas curvas coordenadas de 45° em vez de uma
de 90°, sem parar. Os oito lados entram como as primeiras linhas do plano
(`withCalibration`), ficam inteiros no primeiro voo.

**Com bases marcadas (#268)**, a figura é sempre um voo só seu, o primeiro, em
qualquer divisão, também em células: «Quadrícula» e uma grelha importada
(`calApart`, `figureApart` em `src/mission/blocks.js`). Os outros são os da missão sem a figura (`withoutFigure`):
ela junta-se ao plano no fim, depois das faixas e das linhas nos dois sentidos. Sem
divisão são dois voos, o dela e o das linhas. Em células, cada bloco fica com o número do
seu sítio no mosaico, e a figura leva o 0 (`CELLS_FIGURE_ID`): as bases escolhidas à mão,
os blocos desligados e os voos feitos não mudam ao pôr ou tirar a calibração. Só mudam os
rótulos (`A-1`), que contam os voos.

- Descola da base que deixa mais perto o ponto mais afastado da figura, com o raio da
  zona (`calibrationBase`, a medida de `assignBlocksToBases`), e volta a ela. Não se
  atribui à mão: para mudar de base, muda-se o ponto.
- As alturas contam da cota da zona dessa base, como as de qualquer voo dela. A ida e a
  volta contam no tempo, do pior ponto da zona.
- É o primeiro número da base (`A-1`), com o ficheiro em `-cal`, a pasta e a ficha
  dela. O rótulo `CAL-1` fica para o que descola do ponto: diz que não se descola na base.
- Se do pior ponto da zona a figura não se vê inteira, o preflight avisa
  (`mag-cal-base-vlos`) e propõe descolar do ponto de calibração. A escolha grava-se no
  projecto (`magCalFromPoint`), desfaz-se no cartão 3 e volta a desligada no primeiro
  ponto de outra área. Se nem do ponto se vê, o aviso é `mag-cal-vlos`: o remédio é uma
  figura menor.

Exemplo: base a 185 m de cota e ponto a 230 m. Um vértice da figura a 60 m acima do
chão do ponto sai a 105 m no ficheiro que descola da base, e a 60 m no que descola do
ponto. Trocar os dois sítios no campo punha a aeronave 45 m fora da altura pedida.

**Sem bases**, a figura partilha o voo com as linhas quando cabe. Em «Blocos», esse voo é
o da faixa a que a figura fica ao alcance: se não cabe no círculo de um voo
com as primeiras linhas da primeira faixa, voa-se primeiro a que tem linhas
mais perto do ponto, a começar por esse lado (`withFigure`). Se não cabe com
nenhuma, a figura faz um voo só seu, o primeiro (`calibrationOnly`): o preflight
avisa (`mag-cal-alone`), a lista dos voos diz «calibração» e o ficheiro acaba em
`-cal` (#231). O ponto é o que o operador marcou, e não se muda.

Por «Linhas» (#229) corta-se com a figura no primeiro voo. Se esse voo passar do
raio que se vê (`flightRadiusFor`, 1 m de folga) e for menor sem a figura
(`figureTooFar`, `src/mission/calibrationFlight.js`), ela faz também um voo só seu,
o primeiro, e os outros são os do plano sem ela, com os mesmos cortes e o mesmo
controlo. Com o ponto entre as linhas, tirar a figura não encurtava o voo, e fica
tudo como estava. Exemplo: 600 × 2000 m com linhas a 50 m, 35 min úteis e 500 m de
alcance, o ponto 500 m a oeste e 300 m a sul do canto: o primeiro voo tinha 766 m
de raio para 400; ficam a figura (160 m) e os quatro voos do plano sem ela. Em
«Área» e sem divisão a figura fica no primeiro voo, e o preflight avisa.

Sem bases e em células, a figura não entra na missão: o corte das células não tem lugar
para mais linhas, e sem base não há de onde descolar o voo dela. O cartão 3 e o preflight
(`mag-cal-cells`) dizem-no, com o ficheiro avulso e a acção de marcar a base.

**Nos mapas** a figura desenha-se por cima das linhas, dos waypoints e dos rótulos, em
qualquer divisão, assim que há ponto (`src/mission/calibrationMark.js`): traço escuro, branco e
magenta (`CALIBRATION_COLOR`, a mais de 40 em ΔE*ab das cores das bases e dos blocos), mais
grosso do que as linhas, e o nome num rótulo branco, «Calibração · A-1». Fora da missão vai a
tracejado e o nome di-lo. Abaixo de 34 px no ecrã (`MARK_MIN_PX`) dá lugar a um losango no
centro. A legenda, a vista 3D (à altura do voo), o relatório e o mapa das fichas de campo têm
o equivalente.

**A descolar do ponto de calibração** (sem bases, ou por escolha), o alcance do voo só
com a figura mede-se do centro dela, que é o ponto de calibração (`calibrationReachM`), sem descontar a zona de descolagem nem contar a
distância a uma base: o piloto fica ali. Com lados de 150 m são 160 m. O preflight
di-lo (`mag-cal-stand`), e avisa se o alcance for menor do que isso
(`mag-cal-vlos`).

Nesse caso (`fromPoint` no voo, `takeoff` em `layoutBlocks`):

- as alturas contam do chão do ponto (`refElev = cota(ponto)`), e não da cota da
  zona de uma base nem da mínima da área. Sem relevo no ponto, o preflight bloqueia
  (`mag-cal-no-terrain`);
- a deslocação é a do ponto ao primeiro waypoint da figura e do último ao ponto,
  dezenas de metros, e a bateria conta com ela;
- não é de nenhuma base: não conta para os voos dela nem para o máximo por base, a
  proposta de bases ignora-o, e não se atribui à mão. Com bases é o voo `CAL-1`, com
  a sua ficha e a pasta `calibracao/` nos ZIP por base. Sem bases é o voo 1;
- as bacias de visão não o calculam: são a vista de uma base, e o piloto está no
  meio da figura. A folga dos trânsitos e do regresso mede-se do ponto.

Sem bases, os outros voos continuam na cota mínima da área.

«Exportar só o voo de calibração» (`<missão>_calibracao.kmz`) é o mesmo voo, em
qualquer divisão. Com bases conta as alturas da zona da base mais próxima
(`calibrationTakeoffBase`); sem elas, ou por escolha, do chão do ponto de calibração
(`calibrationGround`), também quando no plano a figura vai no voo das linhas. O painel
diz, ao lado do botão, onde se descola.

Antes de sair, esse ficheiro verifica-se inteiro (`calibrationFile`,
`src/mission/calibrationFile.js`, #261). Não sai, e a aplicação diz porquê, sem
relevo no ponto, sem relevo em alguma amostra da rota da figura, se ela, as suas
curvas ou a ida desde o ponto entrarem numa zona a não sobrevoar, ou se a figura
entrar no chão. De uma base também não sai sem relevo na zona dela ou no caminho até à
figura, nem se a aeronave entrar no relevo na ida ou na volta (`worstTransit`, a conta
dos voos do plano). Não se verifica o regresso a meio da figura. Só se via o ponto: onde o relevo acaba, o seguimento de terreno fica
na última cota válida, e numa encosta de 30 % com o relevo cortado 70 m para lá da
área, uma figura pedida a 30 m passava a 9 m do chão com lados de 150 m, e 36 m
abaixo dele com 300 m. Quando a figura vai na missão, está na rota, e as verificações
da missão já a vêem; em células sem bases o preflight mostra as do ficheiro
(`mag-cal-file-*` e `mag-cal-vlos`). A caixa do relevo a carregar inclui a figura em
todas as divisões.

Com seguimento de terreno os pontos da figura sobem a diferença entre a altura de
calibração e a do levantamento, e a descida reparte-se por toda a ligação até à
primeira linha (#144). Se a ligação for curta para a descida máxima da aeronave (com
10 % de folga), a descida começa nos últimos lados da figura (#155). A altura pedida
é a máxima sobre o relevo: a figura fica entre ela e a do levantamento. Para os
outros dias de campo exporta-se a figura sozinha (`buildCalibrationExport`): os voos
do levantamento não mudam. A manobra dá os quatro rumos e as inclinações das curvas
nos dois sentidos; não dá inclinações comandadas, que o WPML não tem.

**Linhas nos dois sentidos (#147).** Opcional (`withReciprocal`): a segunda
e a terceira linhas do primeiro voo (com bases, do primeiro voo das linhas) voam-se
primeiro ao contrário, depois da figura e à altura do levantamento, e a seguir no seu sítio e sentido. A
diferença entre as duas passagens mede o erro de rumo que a calibração
deixou. São duas, e não uma, para a aeronave chegar à primeira linha pelo
lado certo sem inverter sobre a própria linha. Na tabela têm o tipo
`reciprocal` e a `plan_line` da linha que repetem; não entram nos
cruzamentos nem na ligação entre voos. Quando o primeiro voo não leva as
duas passagens de pelo menos uma das linhas, o preflight avisa
(`reciprocalState`): a diferença levaria também o desnível entre voos.

*Em células* («Quadrícula» e grelha importada; `reciprocalInCells`,
`src/mission/reciprocalCells.js`). O par vai à cabeça de um voo do levantamento, o primeiro
pela ordem de voo que tenha três linhas em serpentina e em que as duas ligações novas não
saiam do chão da célula. As células são fixas, e o preflight diz se esse voo passa da bateria. O preflight diz sempre que voo o leva
(`mag-reciprocal-flight`), e avisa se nenhum pode (`mag-reciprocal-missing`). Em 942 missões
ao acaso, medidas nos KMZ, os outros voos ficaram com a mesma rota, ponto a ponto. Sem bases, o zero das alturas é o chão mais baixo debaixo da
rota, e o par pode baixá-lo (0,3 m no pior caso): mudam os números das alturas, não a altitude.

**Um só voo (#103, #152).** Uma missão que cabe num voo voa as linhas de
controlo inteiras, as do plano. Se com elas passar do tempo útil, leva-as
cortadas às linhas que cruza, como nos outros voos, e é esse voo que se
exporta.

**O que não está testado.** Os 5 a 10 espaçamentos entre linhas de controlo
(5 por omissão desde #180, 8 antes; com blocos cada voo se nivela pelos seus cruzamentos) e a uma a duas linhas de sobreposição são regras
práticas: a aplicação
gera a geometria, não garante que chega para nivelar. A ligação entre
faixas pela linha de controlo do limite não foi testada com dados reais. O
voo de calibração não foi voado, e não se sabe se as inclinações das curvas chegam para o
ajuste de compensação. A velocidade máxima segura com o sensor não é
tratada.

### 14.2 Janela de sol

`src/mission/sun.js` (#187). Declinação $\delta$ e equação do tempo saem da
fórmula de baixa precisão do *Astronomical Almanac* (erro abaixo de 0,02° entre
1950 e 2050); a altura do Sol é
$\arcsin(\sin\varphi\sin\delta + \cos\varphi\cos\delta\cos H)$, com $H$ o ângulo
horário. O início e o fim da janela procuram-se por bissecção de cada lado da
passagem pelo meridiano. A refracção não entra: a 20° ou mais fica abaixo de
0,05°. Quando a maior altura do dia não chega à pedida, a janela é a das horas a
menos de 5° da maior. Sombra por metro de altura: $1/\tan$ da altura. Nuvens e a
sombra do relevo não contam. O local é o centro da rota, a 0,01°.

### 14.3 Espaço aéreo

`src/mission/airspace/` (#323). Diz o que uma cópia dos dados oficiais tem num ponto ou na missão; nunca
diz que se pode voar, e não bloqueia a exportação, porque a autorização pode já existir.

**Zonas da ANAC.** O ficheiro oficial (ED-318, `dnt.anac.pt`) reúne as zonas da aviação civil, da Autoridade
Aeronáutica Nacional, do ICNF e as reservas por NOTAM. A página da ANAC não deixa outra lê-lo, por isso a
aplicação lê uma cópia curta do ramo `dados` (`scripts/anac-copia.mjs`) ou o ficheiro que se descarrega da ANAC e se
abre na página: conta a mais recente. A hora do ficheiro é a mais antiga entre a do nome e a de modificação. O processo
que refazia a cópia de três em três horas (`.github/workflows/anac.yml`) está parado, porque a ANAC recusa os servidores
do GitHub (HTTP 403). Uma zona que não se perceba, ou um ficheiro com menos de 200 zonas, faz falhar a leitura, e fica
a cópia anterior. A página mostra sempre a hora da cópia, e o preflight avisa se tem mais de
`COPY_OLD_H`. Uma zona cujos períodos já acabaram não conta; uma que ainda não começou conta, com as datas. As
horas do dia mostram-se, mas não se usam: não se sabe a que horas se voa. As alturas que contam do solo comparam-se
com a altura máxima da rota; nas que contam do nível do mar a zona conta sempre.

No mapa nacional pode escolher-se o dia do voo: contam então as zonas em vigor nalguma hora desse dia, no fuso do
browser. O preflight não segue essa escolha. Nas zonas que a ANAC deixa voar até uma altura (30, 60 ou 80 m), compara-se
o limite com a altura do voo, ou com a máxima da missão. O nome de um código militar diz o tipo de área do AIP: D
perigosa, R restrita, P proibida, TRA reserva temporária.

**Proibidas que se podem autorizar.** O tipo que a ANAC dá revê-se à leitura (`reviewed`, em `anac.js`). As zonas
«proibidas» cuja mensagem diz que carecem de autorização da AAN passam a pedir autorização. As áreas protegidas dadas como
interditas nos termos de um diploma ficam «proibidas, salvo autorização» quando ele deixa o ICNF (ou o IFCN, na Madeira)
autorizar alguns voos, e diz-se quais. Os 17 diplomas do continente e os 2 da Madeira foram lidos no Diário da República
e na página do IFCN em 31 de Dezembro de 2026, e o artigo de cada um está em `src/data/planosNatureza.js`. Os do Tejo
Internacional, São Jacinto, Malcata, Sado, Arriba Fóssil da Caparica, parte marinha da Arrábida e ZPE do Estuário do
Tejo não prevêem essa
autorização e ficam proibidas. Quase todos falam de «aeronaves com motor» abaixo de 1000 pés, e não de drones; a ANAC aplica-os
aos drones. Um diploma que não esteja na lista fica como a ANAC o dá.

**Contactos.** O email, o formulário e a plataforma de cada entidade estão em `src/data/autoridades.js`, lidos nas
páginas da AAN, do ICNF, do IFCN e da ANAC em 31 de Dezembro de 2026; substituem os do ficheiro da ANAC, que ainda
dá um email da AAN descontinuado a 15 de Outubro de 2026. Nos Açores o
pedido técnico vai por email e mostram-se os dois endereços publicados (o da ANAC e o que o ICNF indica); cinco áreas
marinhas passam para a autoridade que as gere (DLR 28/2011/A, arts. 31.º e 33.º). Nos aeródromos corrigem-se só os
contactos que o manual VFR da NAV ou a página do município desmentem.

**Interdições temporárias.** O ficheiro da ANAC não traz todas: a 31 de Dezembro de 2026 tinha 3 NOTAM, e a página de
restrições da AAN mais nove interdições. Essa página copia-se de hora a hora para o ramo `dados-aan`
(`scripts/aan-copia.mjs`, `src/mission/airspace/aan.js`), e juntam-se às zonas as que a ANAC não traz, pelo número do
NOTAM. A tabela é escrita à mão: uma linha sem coordenadas ou datas legíveis não se desenha, mas diz-se o nome no mapa
nacional e no preflight; se a tabela mudar de forma, a cópia falha e fica a anterior, com a hora. Uma lista com mais de
`AAN_OLD_H`, ou que não se leu, dá um aviso. A página não diz se as horas são UTC ou de Lisboa: no Verão conta-se a hora
a mais. Sem altura indicada, conta desde o solo. As linhas que dizem que não se voa são interdições; as outras (Mirandela, Lousã e Monchique, para
os drones do Estado que vigiam os incêndios) são reservas, e pede-se que se confirme com a AAN.

**Capitanias.** As regras vêm dos editais publicados em amn.pt e no Diário da República, lidos em 31 de Dezembro de 2026
(`src/data/capitanias.js`). As áreas (`public/capitanias.json`) são aproximadas: linha de costa da DGT
(EuroRegionalMap, 1:250 000), limite das 12 milhas da DGRM, limites laterais do quadro n.º 1 do Regulamento
Geral das Capitanias (Decreto-Lei 265/72) e, para os rios, o eixo do OpenStreetMap. Em Aveiro, Caminha e Figueira da Foz
juntou-se o polígono oficial da DGRM; a área traçada coincide com ele em 96 %, 82 % e 99,8 % (intersecção sobre
reunião). O limite entre a Praia da Vitória e Angra é aproximado. Conta-se a capitania até `COAST_NEAR_M` da orla e
`RIVER_NEAR_M` do eixo de um rio: os 50 m da margem mais a incerteza do desenho. É a faixa que o mapa mostra em terra
(`orla`, simplificada a 20 m). Falhas de menos de 1500 m entre troços do mesmo rio foram ligadas em linha recta.

**O que toca.** Verificam-se a área, cada voo (sem os saltos entre voos) e as bases: pontos dentro da zona, troços
que cruzam o contorno e zonas pequenas dentro da área. As distâncias são planas, com o cosseno da latitude local.

## 15. Tabela de constantes e tolerâncias

Os limiares vivem em `src/mission/limits/`, um módulo por assunto, e são
importados onde se aplicam. A secção 15.1 tem-nos a todos e é escrita à mão;
`tests/unit/metodos-limiares.test.mjs` lê-a e falha se um valor ou uma unidade
não for a do código, se faltar uma constante ou se houver uma a mais. A secção
15.2 tem as regras que juntam várias constantes, as fórmulas e os dados que não
são um limiar: cita as constantes pelo nome, em vez de lhes repetir o valor, e o
teste só verifica que os nomes existem.

### 15.1 Limiares, por módulo

Vírgula decimal; `a` separa os dois extremos de um intervalo (inclusive) e `/`
os elementos de uma lista; `≈` marca um valor arredondado às casas escritas
(2/3, √½, 5·π/180). Um campo de um conjunto de limites escreve-se
`CONJUNTO.campo`.

#### `limits/geometry.js`

Geometria das faixas: folgas, comprimentos mínimos e tectos de contagem.

| Constante | Valor | Unidade | Grandeza |
|---|---|---|---|
| `SAME_POINT_M` | 0,5 | m | dois pontos mais perto do que isto são o mesmo sítio |
| `AREA_MIN_M2` | 25 | m² | uma área mais pequena não se levanta |
| `AREA_MIN_WIDTH_M` | 1 | m | nem uma tira mais estreita, em média (duas vezes a área pelo perímetro) |
| `MAX_LINES` | 2500 | faixas | máximo de faixas de um plano |
| `MIN_SEGMENT_M` | 1 | m | troço de faixa mais curto que se voa |
| `MIN_STRIP_OVERLAP_M` | 1e-6 | m | troços de linhas seguidas que se sobrepõem menos não estão ligados |
| `EDGE_BAND_DEG` | 1e-5 | ° | banda da aresta de cima ou de baixo em que uma fila é puxada para dentro (~1 m) |
| `EDGE_NUDGE_DEG` | 1e-8 | ° | quanto uma fila se desvia de um vértice ou para dentro da banda da aresta (~1 mm) |
| `MIN_SPACING_M` | 0,05 | m | espaçamento entre faixas a partir do qual há plano |
| `EDGE_INSET_M` | 0,1 | m | recuo mínimo de uma passagem face à aresta de uma célula baixa |
| `ON_EDGE_M` | 0,4 | m | uma linha a esta distância de um vértice ou aresta corre ao longo do lado |
| `BESIDE_M` | 0,6 | m | uma linha que corre ao longo de um lado voa-se ao lado dele, a esta distância |
| `FAR_K` | 0,75 | espaçamentos | linhas em falta: distância às linhas a partir da qual um sítio está por cobrir |
| `OBLIQUE_K` | 1,05 | factor | linhas em falta: folga sobre a distância à linha mais afastada |
| `MIN_GAP_K` | 0,25 | espaçamentos | linhas em falta: troço mais curto que não vale uma linha |
| `JOIN_K` | 0,5 | espaçamentos | linhas em falta: quanto a linha nova entra ao lado das vizinhas |
| `LOOK_DEPTH` | 2 | vezes | linhas em falta: vezes que se parte um intervalo à procura de uma falha |
| `MAX_DEPTH` | 5 | vezes | linhas em falta: vezes que se parte, no máximo, enquanto faltarem |
| `DIRECTION_MAX_LINES` | 200 | faixas | faixas por ângulo na procura da direcção óptima, no máximo |
| `FULL_TURN_DEG` | 135 | ° | mudança de rumo a partir da qual uma mudança de linha conta inteira (abaixo, metade) |
| `MIN_LINK_M` | 3 | m | uma rota refeita não tem ligações mais curtas, salvo se a de sempre já as tiver |
| `LINK_STEP_M` | 5 | m | passo a que se mede o que uma ligação faz fora da área |
| `MIN_INSIDE_GAIN_M` | 1 | m | ligação que poupa menos fora da área não vale outra rota |
| `FLAT_M` | 1 | m | reentrância mais funda do que isto pode fazer uma ligação sair da área |
| `MIN_GAIN_S` | 2 | s | ganho mínimo para mudar o sentido de uma célula ou de um voo |
| `MARGIN_SCRAP_M2` | 25 | m² | restos de margem de uma célula mais pequenos são aparas das operações |
| `MARGIN_BRIDGE_M` | 0,5 | m | largura da ponte entre uma célula e a sua margem, para a união sair inteira |
| `SAME_LINE_M` | 0,25 | m | sobreposição entre blocos: faixas mais perto são a mesma |
| `SAME_ANGLE` | 0,002 | rad | sobreposição entre blocos: direcções mais próximas são a mesma passagem |
| `MIN_LEN_M` | 0,01 | m | sobreposição entre blocos: troços mais curtos não contam |
| `SAME_AREA_MIN` | 0,85 | fracção | ângulo lembrado: coincidência de duas áreas para ainda servir |
| `SAME_AXIS_MIN` | 0,6 | fracção | ângulo lembrado: a mesma coincidência, com os lados na mesma direcção |
| `SAME_AXIS_DEG` | 3 | ° | ângulo lembrado: até onde os lados contam como na mesma direcção |
| `POLY_GRID_PER_DEG` | 1 000 000 000 | passos/° | grelha a que os vértices se arredondam antes das operações com polígonos |
| `EXACT_LIMIT` | 8 | regiões | ordem dos troços: até aqui a solução é exacta |
| `ROUTE_TOLERANCE` | 1e-9 | relativa | ordem dos troços: diferença de comprimento que não conta |
| `LINK_MAX_SAMPLES` | 96 | amostras | ordem dos troços: amostras de uma ligação, no máximo |
| `MAX_ROUNDS` | 30 | voltas | ordem dos troços: voltas de melhoria, no máximo |
| `MAX_MOVED` | 3 | regiões | ordem dos troços: regiões seguidas que se mudam de sítio de uma vez |
| `NEARBY` | 8 | regiões | ordem dos troços: vizinhas experimentadas por região |
| `MAX_STARTS` | 6 | começos | ordem dos troços: começos experimentados |
| `MAX_IMPROVED` | 3 | construções | ordem dos troços: construções que se melhoram, no máximo |
| `IMPROVED_REGIONS` | 100 | regiões | ordem dos troços: regiões que se melhoram ao todo |
| `KML_STRIP_EXTRA_M` | 0,05 | m | KML dos blocos: folga mínima de cada faixa, para as vizinhas se tocarem |
| `KML_STRIP_EXTRA_FRAC` | 0,01 | espaçamentos | KML dos blocos: folga de cada faixa, em fracção do espaçamento |
| `KML_MIN_PIECE_M2` | 1 | m² | KML dos blocos: peças até esta área são fendas numéricas |
| `FLOWN_ROW_FRAC` | 0,1 | espaçamentos | voos fixos: uma linha da área a menos disto de uma voada é a mesma |
| `FLOWN_ROW_MIN_M` | 1,5 | m | voos fixos: a folga mínima dessa comparação |
| `FLOWN_ROW_MAX_FRAC` | 0,2 | espaçamentos | voos fixos: a folga máxima dessa comparação |
| `GRID_MARGIN_MAX_K` | 0,5 | espaçamentos | voos fixos: margem até ao contorno acima da qual se acrescenta uma linha |
| `FLOWN_END_M` | 10 | m | voos fixos: ponta por voar, junto de uma linha voada, que não se volta a voar |
| `FLOWN_END_FRAC` | 0,25 | espaçamentos | voos fixos: o máximo dessa ponta, em fracção do espaçamento |

#### `limits/sight.js`

Alcance visual, bacias de visão e ligação rádio.

| Constante | Valor | Unidade | Grandeza |
|---|---|---|---|
| `MIN_FLIGHT_RADIUS_M` | 150 | m | raio de voo mais pequeno a que se corta |
| `ZONE_EPS_M` | 1e-6 | m | folga numérica das distâncias e desníveis das zonas |
| `SIGHT_EPS_M` | 0,001 | m | folga numérica do raio de uma célula |
| `CONTOUR_NEAR_M` | 0,5 | m | um vértice até esta distância do contorno da área está nele |
| `MIN_ZONE_RADIUS_M` | 10 | m | zona de descolagem mais pequena que se propõe como remédio |
| `OUT_OF_SIGHT_TOL_M` | 1 | m | folga antes de um voo contar como fora do alcance visual |
| `DEFAULT_EYE_HEIGHT_M` | 1,7 | m | altura dos olhos do operador acima do ponto da base |
| `DEFAULT_ANTENNA_HEIGHT_M` | 1,5 | m | altura da antena do comando acima do ponto da base |
| `DEFAULT_GRID_STEP_M` | 25 | m | passo da grelha de pontos do bloco |
| `DEFAULT_LOS_STEP_M` | 10 | m | passo do relevo ao longo de cada linha de vista |
| `VIEW_MIN_STEP_M` | 1 | m | passo mais pequeno ao longo da linha de vista, com modelos muito finos |
| `VIEW_EPS_M` | 1e-6 | m | folga numérica das distâncias das bacias de visão |
| `REFRACTION_K` | 0,13 | coeficiente | refracção atmosférica normal |
| `RADIO_FREQ_GHZ` | 2,4 | GHz | frequência do rádio para a zona de Fresnel |
| `FRESNEL_FRACTION` | 0,6 | fracção | parte da 1.ª zona de Fresnel que tem de ficar livre |
| `DEFAULT_OBSTACLE_CLEAR_M` | 30 | m | clareira à volta do olho, sem vegetação somada |
| `OBSTACLE_LIMITS_M` | 0 a 60 | m | altura da vegetação e dos obstáculos por missão |
| `EYE_ZONE_RINGS` | 3 | anéis | procura do olho na zona: anéis |
| `EYE_ZONE_DIRS` | 12 | direcções | procura do olho na zona: direcções por anel |
| `EYE_SEARCH_GRID_M` | 60 | m | procura do olho: passo da grelha grosseira |
| `EYE_SEARCH_STEP_M` | 20 | m | procura do olho: passo do relevo ao longo da linha |
| `EYE_SHIFT_MIN_M` | 5 | m | abaixo disto o olho conta como no ponto da base |
| `VIEWSHED_WARN_FRAC` | 0,05 | fracção | parte escondida (ou com o rádio em risco) de um bloco que se avisa |

#### `limits/bases.js`

Zonas de descolagem e proposta de bases.

| Constante | Valor | Unidade | Grandeza |
|---|---|---|---|
| `BASE_RADIUS_MAX_M` | 500 | m | raio próprio de uma base, no máximo |
| `DEFAULT_ZONE_RADIUS_M` | 100 | m | raio da zona de descolagem por omissão |
| `DEFAULT_MAX_RELIEF_M` | 10 | m | desnível aceite na zona por omissão, antes de a reduzir |
| `ZONE_RING_STEP_M` | 10 | m | amostragem da zona: distância entre anéis |
| `ZONE_BEARINGS` | 16 | azimutes | amostragem da zona: azimutes por anel |
| `SITE_MIN_ZONE_FRAC` | 0,5 | fracção | sítio utilizável: parte do raio pedido que a zona mantém |
| `SITE_SMALL_ZONE_M` | 10 | m | sítio utilizável quando os planos não chegam: raio mínimo da zona |
| `SITE_SMALL_HIGHPOINTS` | 12 | altos | altos do relevo por bloco, com a zona de `SITE_SMALL_ZONE_M` |
| `SITE_RADIO_OK_FRAC` | 0,95 | fracção | bloco aceita o sítio: pontos com o rádio livre |
| `SITE_HIGHPOINT_GRID_M` | 100 | m | altos do relevo: passo da grelha |
| `SITE_HIGHPOINTS_PER_BLOCK` | 3 | altos | altos do relevo guardados por bloco |
| `SITE_HIGHPOINT_MAX_NODES` | 40 000 | nós | altos do relevo: nós da grelha, no máximo |
| `SITE_VIEW_GRID_M` | 60 | m | bacia grosseira: passo da grelha |
| `SITE_VIEW_STEP_M` | 20 | m | bacia grosseira: passo do relevo ao longo do raio |
| `SITE_EYE_DIRS` | 8 | olhos | olhos na beira da zona de cada candidato, além do ponto |
| `SITE_FINE_TRIES` | 3 | tentativas | voo com aviso: sítios verificados com a bacia fina antes de ficar com a base que tem |
| `SITE_FRAC_TOL` | 0,005 | fracção | desempate entre sítios: diferença de rádio ou de vista que não conta |
| `SITE_ELEV_TOL_M` | 0,5 | m | desempate entre sítios: diferença de cota que não conta |
| `SITE_RELIEF_TOL_M` | 0,5 | m | desempate entre sítios: diferença de desnível que não conta |
| `DEFAULT_MAX_FLIGHTS_PER_BASE` | 0 | voos | voos por base na proposta, por omissão (0: sem limite) |

#### `limits/battery.js`

Bateria e tempo de voo: viragens, folgas do corte e procura dos blocos.

| Constante | Valor | Unidade | Grandeza |
|---|---|---|---|
| `TURN_ACCEL_MS2` | 1,7 | m/s² | aceleração de viragem (custo de uma inversão: v / a) |
| `MIN_USABLE_S` | 60 | s | tempo útil mínimo com que se corta um voo, por passagem |
| `FLIGHT_EPS_S` | 1e-6 | s | folga numérica do tempo de um voo |
| `RELIEF_MARGIN_S` | 1 | s | folga do corte com os tempos do relevo (alturas arredondadas na cota de cada base) |
| `RELIEF_CUTS` | 6 | cortes | cortes repetidos à procura de voos que caibam com o relevo, no máximo |
| `MIN_FLIGHT_LINES` | 2 | linhas | linhas de um voo até às quais se tiram troços de controlo antes de o fechar |
| `MIN_BLOCK_HA` | 0,5 | ha | área por bloco mais pequena que se aceita na divisão por área |
| `OVER_USABLE_TOL_S` | 0,5 | s | folga antes de um voo contar como acima do tempo útil |
| `RESERVE_MAX_PCT` | 95 | % | reserva de bateria mais alta que se aceita (projectos antigos) |
| `MIN_COUNTED_M` | 5 | m | mínimo de baterias: troços mais curtos não contam |
| `LENGTH_TOLERANCE` | 0,005 | fracção | mínimo de baterias: folga do comprimento das linhas |
| `ROW_SHIFT_M` | 1,5 | m | mínimo de baterias: quanto duas filas se podem aproximar |
| `MAX_SLACK_PCT` | 30 | % | maior folga por voo |
| `SLACK_CLIMB` | 6 | folgas | procura da folga: tentativas a subir pelo que falta ao pior voo |
| `SLACK_CLIMB_FLIGHTS_MAX` | 1200 | voos | procura da folga: voos planeados a partir dos quais já não se sobe |
| `HOPELESS_NOW` | 1,4 | factor | procura da folga: pior voo, na folga pedida, acima do qual não se procura |
| `SLACK_NEED_MAX_PCT` | 60 | % | procura da folga: folga estimada acima da qual não se procura |
| `AUTO_SLACK_NEED_MAX_PCT` | 36 | % | folga automática: o mesmo, com blocos cheios até ao tempo útil |
| `SLACK_NEED_FACTOR` | 1,1 | factor | procura da folga: primeira folga, face à estimada |
| `SLACK_LIKELY_PCT` | 25 | % | procura da folga: folga estimada até à qual o tempo não a pára antes de achar uma |
| `SLACK_STRIDE` | 2 | factor | folga automática: a segunda folga, face à primeira |
| `DIVISION_COST_MS` | 8 | ms | tempo estimado de uma divisão, por raiz de (pontos × vértices) |
| `DIVISION_COST_MARGIN` | 1,6 | factor | tempo estimado de uma divisão: com margem em % |
| `AUTO_SLACK_COST_MS` | 1500 | ms | folga automática: tempo estimado das divisões, em cada parte da procura |
| `SLACK_COST_MS` | 4000 | ms | botão do preflight: o mesmo |
| `SIDE_WORK_MIN` | 0,65 | fracção | lado automático: trabalho do pior voo que cabe, no mínimo, para se procurar |
| `SIDE_SPARE_PCT` | 20 | % | lado máximo: folga que os blocos já têm, a partir da qual é o alcance que os limita |
| `SIDE_FIRST` | 0,9 | factor | lado máximo: o primeiro, face ao que o trabalho pede |
| `SIDE_NEXT` | 0,9 | factor | lado máximo: cada um, face ao anterior |
| `SIDE_LEAST_FRAC` | 0,5 | fracção | lado máximo: o mais pequeno, face ao dos blocos pedidos |
| `SIDE_TRIES` | 4 | divisões | lado máximo: lados que se experimentam, no máximo |
| `AUTO_SLACK_TRIES_MAX` | 4 | folgas | folga automática: divisões até haver uma que sirva, com a primeira |
| `AUTO_SLACK_TRIES` | 4 | folgas | folga automática: divisões à procura de menos voos |
| `AUTO_SLACK_FLIGHTS_MAX` | 300 | voos | folga automática: voos planeados ao todo |
| `HOPELESS_AT_MAX` | 1,1 | factor | procura da folga: pior voo, na folga maior, acima do qual nenhuma o resolve |
| `SLACK_TRIES_MAX` | 20 | folgas | procura da folga: tentativas até haver uma que sirva |
| `SLACK_TRIES` | 12 | folgas | procura da folga: tentativas à procura de menos voos |
| `SLACK_FLIGHTS_MAX` | 300 | voos | procura da folga: voos planeados ao todo |
| `KEPT_DIVISIONS` | 32 | divisões | divisões por bateria já feitas que se guardam |
| `MIN_CAP_M` | 50 | m | blocos: o tecto do lado não desce abaixo disto para caber no alcance |
| `BLOCK_EPS_M` | 0,0001 | m | blocos: tolerância geométrica |
| `MIN_CLIP_M` | 0,05 | m | blocos: troço recortado pela faixa a partir do qual conta |
| `BLOCK_TOUCH_M` | 0,05 | m | blocos: troços a esta distância tocam-se |
| `BLOCK_MIN_PIECE_M2` | 0,01 | m² | blocos: peças do recorte até esta área não contam |
| `CAND_PER_CAP` | 12 | por tecto | blocos: limites candidatos das faixas |
| `MAX_CANDS` | 90 | limites | blocos: limites candidatos na malha, no máximo |
| `MIN_CANDS` | 16 | limites | blocos: limites candidatos na malha, no mínimo |
| `CAND_GAP_M` | 0,5 | m | blocos: candidatos mais perto são o mesmo |
| `MAX_WORK` | 150 000 | linhas | blocos: linhas percorridas numa procura antes de parar de experimentar partes |
| `MAX_PART_CUTS` | 10 | alturas | blocos: alturas de reentrância experimentadas, no máximo |
| `MAX_CONFIRMED` | 40 | uniões | blocos: uniões que se confirmam com o plano, no máximo |
| `MERGE_TRY` | 1,15 | factor | blocos: tempo estimado de uma união, em tempos úteis, até ao qual se tenta |
| `TIE_WEIGHT` | 0,0001 | peso | blocos: peso do equilíbrio na procura, só para desempatar |
| `BLOCK_ROUNDS` | 8 | voltas | blocos: voltas da procura enquanto não há solução |
| `BLOCK_ROUNDS_FOUND` | 3 | voltas | blocos: voltas da procura depois de haver uma |
| `SPLIT_LONG_ROUNDS` | 4 | voltas | blocos: vezes que se partem em dois os que não cabem |
| `EVEN_GAIN_FRAC` | 0,005 | fracção | blocos em vez de quadrados, com os mesmos voos: ganho de equilíbrio, em tempos úteis |

#### `limits/division.js`

Divisão em células e passagem de escolhas entre divisões.

| Constante | Valor | Unidade | Grandeza |
|---|---|---|---|
| `MIN_SIDE_M` | 50 | m | lado mais pequeno de uma célula por bateria ou por alcance visual |
| `SIDE_STEP_M` | 10 | m | arredondamento do lado das células |
| `MIN_SIDE_CAP_M` | 100 | m | tecto mais pequeno que se aceita para o lado por bateria |
| `MIN_TILE_M` | 10 | m | lado mínimo do mosaico |
| `MAX_CELLS` | 800 | células | células de uma divisão, no máximo |
| `BBOX_CELLS_FACTOR` | 50 | factor | células da caixa envolvente, em múltiplos do máximo, antes de recusar sem calcular |
| `MIN_FILL_FRAC` | 0,25 | fracção | preenchimento abaixo do qual uma célula é uma tira, que se funde na vizinha |
| `OFFSET_STEPS` | 4 | por eixo | deslocamentos experimentados na grelha do mosaico |
| `MANY_CELLS_2x2` | 150 | células | acima disto experimentam-se só 2×2 deslocamentos |
| `MANY_CELLS_1x1` | 600 | células | acima disto experimenta-se só a grelha centrada |
| `SPIKE_EPS_DEG` | 1e-7 | ° | afastamento entre a ida e a volta de um espinho (~1 cm) |
| `LADDER_TOP_M` | 5000 | m | lados que se experimentam: o maior |
| `LADDER_RATIO` | 0,9 | factor | lados que se experimentam: cada um face ao anterior |
| `CLIMB_FACTOR` | 1,25 | factor | com poucas células, até onde se procura acima do lado que serviu |
| `FIRST_CELLS` | 4 | células | células duvidosas que se voam primeiro |
| `FEW_CELLS` | 24 | células | até aqui procura-se também acima do lado que falhou |
| `DISC_STEPS` | 24 | pontos/lado | grelha onde se procura o maior disco livre |
| `SAME_BLOCK_MIN_FRACTION` | 0,98 | fracção | registo de voos: parte comum de dois blocos para serem o mesmo |
| `FLOWN_PART_FRACTION` | 0,02 | fracção | chão já voado: parte da área de um voo por fazer a partir da qual se diz |
| `SAME_BEARING_DEG` | 5 | ° | registo de voos: diferença da direcção das linhas |
| `SAME_LENGTH_FRACTION` | 0,02 | fracção | registo de voos: diferença do comprimento e do espaçamento |
| `LINE_WIDTH_M` | 0,5 | m | registo de voos: voo mais estreito é uma só linha, e desvio dessa linha |
| `CARRY_MIN_FRACTION` | 0,5 | fracção | base herdada: parte da célula nova coberta por uma antiga |
| `CARRY_LEAD_M` | 1 | m | base herdada pelas linhas: o que tem de passar de metade |
| `OFF_MIN_FRACTION` | ≈ 0,6667 | fracção | célula desactivada: parte da nova coberta pelas desactivadas, somadas |
| `OFF_WHOLE_TOL` | 0,01 | fracção | escolha inteira: o que muda, em partes da célula mais pequena, sem se dizer |
| `SAME_AREA_MIN_FRACTION` | 0,5 | fracção | a mesma área: parte da menor em comum |
| `SHIFT_TOL_M` | 1 | m | área movida inteira: desvio de cada vértice face à translação |
| `SAME_GRID_COS` | ≈ 0,7071 | co-seno | duas direcções a mais de 45° são de grelhas diferentes |
| `TWO_GRIDS_FRACTION` | 0,25 | fracção | linhas através das outras a partir da qual há duas grelhas |
| `LONE_LINE_HALF_M` | 1 | m | meia faixa quando nenhum voo dá o espaçamento |
| `PARALLEL_COS` | 0,999 | co-seno | duas linhas do mesmo voo contam como paralelas |
| `SAME_ROW_GAP_M` | 0,5 | m | linhas paralelas mais perto são pedaços da mesma |
| `GAP_TEXT_MIN_M2` | 50 | m² | área que mudou de estado e que só se diz se não houver mais nada |
| `FLOWN_AGAIN_FRAC` | 0,99 | fracção | linha nova que os voos fixos já cobrem: repetida, e não conta como área |
| `FLOWN_CROSS_M` | 5 | m | ligação entre linhas novas por cima do chão já voado acima da qual não vão no mesmo voo |

#### `limits/controlLines.js`

Linhas de controlo, blocos e alturas do levantamento magnético; zonas a não sobrevoar.

| Constante | Valor | Unidade | Grandeza |
|---|---|---|---|
| `CONTROL_MIN_M` | 100 | m | comprimento útil mínimo de uma linha ou de um troço de controlo |
| `CONTROL_END_MARGIN_M` | 10 | m | leituras para cada lado de um cruzamento |
| `CONTROL_PAD_M` | 11 | m | quanto um troço de controlo passa para lá das linhas que cruza |
| `CONTROL_SEP_M` | 30 | m | distância mínima entre os dois cruzamentos de uma linha |
| `CONTROL_JOIN_M` | 10 | m | troços de controlo na mesma coluna que se juntam: distância entre pontas |
| `CONTROL_SAME_COLUMN_M` | 1 | m | troços de controlo mais perto estão na mesma coluna |
| `CONTROL_JOIN_EPS_M` | 0,5 | m | folga nas pontas de um troço junto, no limite de uma zona |
| `CLIP_TOL_M` | 0,05 | m | folga do processamento nos comprimentos e nas distâncias dos cruzamentos |
| `CROSSING_SLACK_M` | 0,002 | m | folga nas pontas do troço útil de uma linha cruzada |
| `CONTROL_TOL_M` | 0,1 | m | folga ao decidir se uma coluna de controlo cruza uma linha, ao cortar as faixas |
| `TIE_EXTRA_FRAC` | 0,1 | intervalos | largura a mais que não pede outra linha de controlo |
| `TIE_MARGIN_MAX_K` | 0,55 | intervalos | voos fixos: distância da última linha de controlo à ponta da área acima da qual se acrescenta outra |
| `CONTROL_MAX_M` | 1000 | m | distância máxima entre linhas de controlo |
| `SHARED_CONTROL_M` | 50 | m | troço de controlo voado por dois voos que os liga |
| `MAG_MIN_SPACING_M` | 5 | m | espaçamento mínimo entre linhas do magnetómetro |
| `MAG_TURN_DAMPING_M` | 20 | m | amortecimento das curvas coordenadas, no máximo |
| `MAG_MIN_DAMPING_M` | 1 | m | amortecimento das curvas coordenadas, no mínimo |
| `MAG_VALIDATED_SPEED` | 10 | m/s | velocidade validada com o magnetómetro (aviso acima) |
| `MAG_OBJECTIVES.map` | 2 | espaçamento/altura | mapa |
| `MAG_OBJECTIVES.derivatives` | 1 | espaçamento/altura | derivadas |
| `MAG_OBJECTIVES.modelling` | 0,5 | espaçamento/altura | modelação |
| `MAG_MIN_ALTITUDE_M` | 15 | m | altura mínima que o desenho do levantamento propõe |
| `CAL_MIN_SIDE_M` | 40 | m | lado mínimo de cada quadrado do voo de calibração |
| `MAG_MIN_ROWS` | 8 | linhas | menos linhas não dão uma malha para interpolar (aviso) |
| `CAL_FAR_M` | 500 | m | calibração mais longe da área (aviso) |
| `COARSE_TERRAIN_MIN_AGL_M` | 50 | m | altura abaixo da qual o relevo global não chega |
| `CROSSING_LIMIT_MIN_M` | 2 | m | diferença de altura nos cruzamentos que se avisa, no mínimo |
| `CROSSING_LIMIT_FRAC` | 0,1 | alturas | diferença de altura nos cruzamentos que se avisa, em fracção da altura de voo |
| `MAG_TOLERANCE_DIVISOR` | 20 | divisor | tolerância do relevo com o magnetómetro: altura a dividir por isto |
| `MAG_MIN_TOLERANCE_M` | 1 | m | tolerância do relevo com o magnetómetro, no mínimo |
| `STRIP_OVERLAP_M` | 20 | m | quanto cada pedaço de linha passa para lá de um limite interior |
| `SNAP_MAX` | 1,7 | comprimentos | faixa mais comprida para os limites caírem sobre linhas de controlo |
| `MIN_STRIP_FLIGHT_S` | 300 | s | uma faixa da ponta com menos linhas não tem um voo seu |
| `PART_GAP_M` | 800 | m | partes de uma faixa mais afastadas não partilham voos |
| `STRIP_EPS_M` | 0,001 | m | folga numérica dos comprimentos das faixas |
| `STRIP_VLOS_FACTOR` | 1,5 | alcances | comprimento automático dos blocos, no máximo |
| `STRIP_CAP_FACTOR` | 1,1 | factor | faixa mais comprida, sobre o comprimento automático máximo |
| `STRIP_EXTRA_FRAC` | 0,1 | comprimentos | área a mais que ainda fica numa faixa |
| `STRIP_LONGEST_FACTOR` | 1,15 | factor | faixa sobre o comprimento pedido, a partir da qual se junta outra |
| `STRIP_COVER_FRAC` | 0,9 | fracção | linhas cortadas que uma coluna de controlo tem de cruzar para ser limite |
| `TIE_LENGTH_MIN_FRAC` | 0,75 | fracção | múltiplo do intervalo de controlo, face ao comprimento calculado, que ainda se usa |
| `MIN_BLOCK_LENGTH_M` | 50 | m | comprimento automático mais pequeno de um bloco |
| `LANE_GAP_K` | 1,6 | espaçamentos | vão entre linhas a partir do qual falta uma |
| `MAX_CHECKED_LINES` | 8000 | linhas | até aqui verificam-se os cruzamentos e a ligação entre voos |
| `LINK_CONTROL_STEPS` | 0,8 / 0,6 / 0,4 | fracções | intervalos do controlo que se experimentam para ligar voos |
| `LINK_MAX_LINES` | 1500 | linhas | até aqui procura-se o que liga os voos |
| `MIN_STRIKE_ANGLE_DEG` | 60 | ° | ângulo entre as linhas e as estruturas (aviso abaixo) |
| `NO_FLY_DEFAULT_MARGIN_M` | 10 | m | distância a uma zona a não sobrevoar, por omissão |
| `NO_FLY_MARGIN_LIMITS_M` | 1 a 500 | m | distância a uma zona a não sobrevoar que se aceita |
| `OUTER_K` | 1,3 | margens | contorno de uma zona e extremos das linhas |
| `INNER_K` | 1,05 | margens | anel de uma zona que nenhuma ligação cruza |
| `NO_FLY_NEAR_FRAC` | 0,98 | margens | rota mais perto de uma zona do que isto está perto de mais |
| `NO_FLY_WITHIN_M` | 1 | m | quanto o contorno pode passar do voo e contar como dentro dele |
| `NO_FLY_LOST_HA` | 0,005 | ha | área perdida para as zonas que se avisa |
| `NO_FLY_JOIN_K` | 0,2 | margens | quanto o anel que o caminho não cruza fica para dentro do contorno de zonas juntas |
| `TRANSIT_CIRCLE_SIDES` | 36 | lados | círculos da zona de descolagem e do alcance, no trânsito |
| `TAKEOFF_RADIUS_TOL_M` | 1 | m | precisão do raio a que se pode descolar sem tocar uma zona |
| `TAKEOFF_ROOM_M` | 3 | m | raio de descolagem que o contorno de uma zona procura deixar |
| `CONTROL_FEW_FRAC` | 0,2 | fracção | linhas com menos de dois cruzamentos a partir da qual o controlo está largo |

#### `limits/terrain.js`

Relevo: descarga, amostragem, seguimento de terreno e folga ao solo.

| Constante | Valor | Unidade | Grandeza |
|---|---|---|---|
| `TERRAIN_ZOOM` | 12 | zoom | nível dos tiles do relevo global |
| `TERRAIN_ZOOM_MAX` | 15 | zoom | nível mais fino que se pede |
| `MAX_TERRAIN_TILES` | 600 | tiles | tiles por descarga, no máximo |
| `MAX_FAIL_RATIO` | 0,2 | fracção | tiles em falha acima da qual se desiste |
| `MAX_CONCURRENT_FETCHES` | 8 | pedidos | pedidos simultâneos de tiles |
| `TILE_TIMEOUT_MS` | 20 000 | ms | espera por um tile |
| `GLOBAL_TERRAIN_RESOLUTION_M` | 30 | m | resolução assumida do relevo global, ou de um modelo que não a diz |
| `SPIKE_M` | 150 | m | filtro de picos: diferença para a mediana dos vizinhos |
| `SPIKE_MIN_NEIGHBOURS` | 3 | vizinhos | filtro de picos: vizinhos com dados para decidir |
| `SPIKE_SUPPORT_DIVISOR` | 4 | divisor | filtro de picos: um em cada tantos vizinhos ao mesmo nível torna o valor real |
| `TERRAIN_STEP_M` | 40 | m | passo mais largo a que se lê o relevo de uma rota |
| `TERRAIN_MIN_STEP_M` | 1 | m | passo mais fino a que se lê o relevo de uma rota |
| `TERRAIN_TOLERANCE_M` | 5 | m | tolerância do seguimento de terreno por omissão |
| `MAX_PROFILE_POINTS` | 20 000 | pontos | pontos do perfil de um troço, no máximo |
| `CORRIDOR_HALF_WIDTH_M` | 30 | m | corredor lateral do seguimento de terreno, para cada lado |
| `MIN_SAFE_REL_M` | 20 | m | altura relativa mínima no seguimento de terreno (aviso) |
| `MERGE_VERTEX_M` | 0,5 | m | uma foto mais perto da ponta da linha é nela |
| `CAL_DESCENT_FRAC` | 0,9 | fracção | parte da descida da aeronave usada ao sair da figura de calibração |
| `SLOPE_GRID` | 12 | nós/lado | plano de encosta: grelha na caixa da área |
| `SLOPE_MIN_POINTS` | 8 | pontos | plano de encosta: pontos com relevo dentro da área |
| `SLOPE_MIN_DEG` | 8 | ° | plano de encosta: declive a partir do qual se sugere |
| `TAKEOFF_GRID_MAX` | 4000 | pontos | terreno onde se pode descolar sem base: pontos lidos entre os voos, no máximo |
| `ROUTE_MAX_SAMPLES` | 20 000 | amostras | relevo debaixo de uma rota: amostras, no máximo |
| `CHECK_STEP_M` | 10 | m | verificação da rota: passo mais largo |
| `CHECK_MAX_SAMPLES` | 60 000 | amostras | verificação da rota: amostras, no máximo |
| `RETURN_STEP_M` | 50 | m | regresso à base: passo dos pontos de partida ao longo da rota |
| `RETURN_RAYS` | 3000 | regressos | regresso à base: amostrados ao todo, a repartir pelos voos |
| `RETURN_RAYS_PER_FLIGHT` | 20 a 150 | regressos | regresso à base: amostrados por voo |
| `RETURN_MIN_STEP_M` | 5 | m | regresso à base: passo mais fino do relevo |
| `MAX_SEGMENT_M` | 5000 | m | troço entre waypoints mais comprido sem aviso |
| `MIN_WAYPOINT_DIST_M` | 2,1 | m | distância mínima, em 3D, entre waypoints seguidos (a DJI pede mais de 2 m) |
| `WAYPOINT_DIST_EPS_M` | 1e-3 | m | o que falta à distância mínima por arredondamento e não conta |
| `CLIMB_MIN_RUN_M` | 0,05 | m | troço mais curto não tem taxa de subida |
| `TERRAIN_UNION_MAX_KM` | 20 | km | acima disto as geometrias não partilham o relevo |
| `BASE_BOX_MARGIN_DEG` | 0,01 | ° | margem da descarga à volta da área (~1 km) |
| `COVER_MARGIN_DEG` | 0,001 | ° | margem à volta do corredor que o relevo tem de cobrir (~100 m) |
| `DEM_MARGIN_M` | 500 | m | margem do recorte de um MDT importado à volta da área |
| `MAX_MAX_DIM` | 8192 | px | lado do recorte de um MDT, no máximo |
| `DEFAULT_MAX_DIM` | 2048 | px | lado do recorte de um MDT, por omissão |
| `EDGE_SAMPLES` | 8 | pontos/aresta | projecção da caixa de um MDT |
| `HUGE_SENTINEL` | 1e30 | m | cota a partir da qual um píxel é «sem dados» |
| `DEM_CHECK_GRID` | 15 | nós/lado | MDT importado contra o relevo global: grelha na caixa a cobrir |
| `DEM_CHECK_MIN_POINTS` | 20 | pontos | MDT importado: pontos com as duas cotas para comparar |
| `DEM_OFFSET_M` | 100 | m | MDT importado: desvio mediano do global a partir do qual se pergunta |
| `DEM_RELIEF_RATIO` | 2 | vezes | MDT importado: desnível em relação ao global a partir do qual se pergunta |
| `DEM_RELIEF_MIN_M` | 30 | m | MDT importado: com menos desnível não se compara a escala |
| `DEM_CORRELATION` | 0,8 | r | MDT importado: correlação para ser o mesmo relevo noutra escala |
| `DEM_ELEVATION_PT_M` | −150 a 2500 | m | cotas que pode haver em Portugal |
| `DEM_ELEVATION_WORLD_M` | −450 a 8900 | m | cotas que pode haver na Terra |
| `DEM_COMPARE_MS` | 10 000 | ms | MDT importado: espera pelo relevo global para comparar |

#### `limits/lidar.js`

LiDAR: cobertura, propostas e gravação da nuvem de pontos.

| Constante | Valor | Unidade | Grandeza |
|---|---|---|---|
| `MIN_LIDAR_SIDE_OVERLAP_PCT` | 20 | % | sobreposição lateral mínima no pior ponto (aviso) |
| `GAP_MIN_WIDTH_M` | 1 | m | falhas mais estreitas não contam |
| `SWEEP_TOL_FRAC` | 0,0075 | fracção | densidade mínima: tolerância ao contar as faixas, em fracção da faixa (até `GAP_MIN_WIDTH_M`) |
| `FEWEST_LINES_FRAC` | 0,05 | fracção | densidade mínima: o chão com menos linhas lado a lado que não conta (os bicos da área), em fracção dela |
| `GAP_MIN_AREA_M2` | 100 | m² | chão por varrer entre linhas que bloqueia; na orla também, com as linhas mais afastadas do que a faixa |
| `EDGE_GAP_MAX_FRAC` | 0,001 | fracção | chão por varrer na orla que bloqueia, em fracção da área (ou espaçamento²/2) |
| `EDGE_LEFT_NOTE_FRAC` | 0,01 | fracção | orla por varrer que se tolera e se diz numa nota, em fracção da área |
| `EDGE_LEFT_WARN_FRAC` | 0,05 | fracção | a mesma orla, a partir de que fracção da área avisa |
| `EDGE_LEFT_BLOCK_FRAC` | 0,2 | fracção | e a partir de que fracção bloqueia |
| `LIDAR_MAX_SAMPLES` | 30 000 | amostras | amostras do relevo nos cortes, no máximo |
| `SAME_ROW_M` | 2 | m | linhas mais perto são a mesma passagem |
| `END_SLACK_M` | 1 | m | folga nas pontas das linhas |
| `CROSS_POINTS` | 12 | pontos | pontos de uma falha procurados nas outras grelhas |
| `GRID_NODES` | 40 000 | nós | malha do relevo para as amostras |
| `GROUND_PAD_M` | 200 | m | margem da malha do relevo à volta da área |
| `MAX_PROPOSED_OVERLAP_PCT` | 90 | % | sobreposição mais alta que se propõe |
| `LIDAR_SPACING_STEP` | 0,92 | factor | quanto encolhe o espaçamento em cada tentativa |
| `LIDAR_MAX_TRIES` | 12 | tentativas | tentativas de encolher o espaçamento até cobrir |
| `TRIES_LINES` | 24 | espaçamentos | densidade pedida: espaçamentos experimentados sem células |
| `TRIES_CELLS` | 8 | espaçamentos | densidade pedida: espaçamentos experimentados com um mosaico |
| `FASTER_RATE_FRAC` | 0,95 | fracção | alcance da taxa de impulsos abaixo do qual se propõe outra |
| `DENSITY_OVER_FRAC` | 1,03 | fracção | densidade que sai acima da pedida a partir da qual se diz o que a limita |
| `CALIBRATIONS_PER_FLIGHT` | 2 | por voo | L3: calibrações do IMU |
| `LINE_CALIBRATION_M` | 30 | m | L3: ida e volta de uma calibração a meio de uma linha |
| `PC_MAX_LINE_S` | 225 | s | L3: maior troço de linha sem calibração |
| `PC_TURN_DAMPING_M` | 10 | m | L3: amortecimento das curvas sem calibração do IMU |
| `PC_MIN_SHOOT_S` | 2,00099945068359 | s | L3: intervalo mínimo entre fotos |
| `PC_PHOTO_FOOTPRINT` | 0,82214 | alturas | L3: pegada de uma foto no sentido do voo |
| `PC_SHORT_TOL_PCT` | 0,5 | % | L3: folga antes de a sobreposição das fotos contar como abaixo da pedida |

#### `limits/modes.js`

Fachada, órbita, corredor e circular.

| Constante | Valor | Unidade | Grandeza |
|---|---|---|---|
| `FACE_LIMITS.heightM` | 2 a 500 | m | fachada: altura da face |
| `FACE_LIMITS.standoffM` | 5 a 200 | m | fachada: afastamento |
| `FACE_LIMITS.verticalOverlapPct` | 0 a 95 | % | fachada: sobreposição vertical |
| `FACE_LIMITS.horizontalOverlapPct` | 0 a 95 | % | fachada: sobreposição horizontal |
| `FACE_LIMITS.gimbalPitch` | −120 a 45 | ° | fachada: inclinação do gimbal |
| `FACE_LIMITS.minClearanceM` | 2 a 100 | m | fachada: folga ao relevo |
| `FACE_LIMITS.speedMS` | 1 a 10 | m/s | fachada: velocidade |
| `FACE_LIMITS.hoverS` | 0 a 60 | s | fachada: espera por ponto |
| `STANDOFF_MIN_FRAC` | 0,95 | fracção | fachada: afastamento abaixo do qual a linha é recusada |
| `CORNER_MIN_SPACING_M` | 2,15 | m | fachada: espaçamento mínimo das fotografias ao longo da linha |
| `MIN_SAMPLE_STEP_M` | 0,6 | m | fachada: o mesmo, com um passo pedido abaixo do que a DJI aceita |
| `MIN_PHOTO_GAP_M` | 0,55 | m | fachada: distância em linha recta entre fotografias seguidas |
| `FACE_MIN_STEP_M` | 0,1 | m | fachada: passo pedido abaixo do qual a sobreposição é recusada |
| `FACE_MIN_TURN_DEG` | 5 | ° | fachada: passo de rumo nos cantos, no mínimo |
| `FACE_COVER_STEP_M` | 0,5 | m | fachada: passo com que se procura parede por fotografar |
| `FACE_COVER_SAMPLES` | 4000 | pontos | fachada: pontos em que se procura, no máximo |
| `FACE_COVER_REACH` | 1,5 | × | fachada: até quantas vezes o afastamento uma fotografia conta como cobertura |
| `FACE_UNSEEN_WARN_M` | 1 | m | fachada: parede por fotografar a partir da qual se avisa |
| `FACE_CLEARANCE_M` | 15 | m | fachada: folga ao relevo que se avisa, por omissão |
| `FACE_FOOT_RISE_M` | 0,5 | m | fachada: quanto o solo sobe acima do pé da face antes de se avisar |
| `FACE_FLOOR_M` | 5 | m | fachada: altura mínima de uma passagem |
| `ORBIT_LIMITS.radiusM` | 5 a 500 | m | órbita: raio |
| `ORBIT_LIMITS.levelCount` | 1 a 12 | níveis | órbita: número de níveis |
| `ORBIT_LIMITS.levelStartM` | 2 a 300 | m | órbita: altura do primeiro nível |
| `ORBIT_LIMITS.levelStepM` | 1 a 100 | m | órbita: distância entre níveis |
| `ORBIT_LIMITS.horizontalOverlapPct` | 0 a 95 | % | órbita: sobreposição horizontal |
| `ORBIT_LIMITS.poiHeightM` | −50 a 300 | m | órbita: altura do ponto de interesse |
| `ORBIT_LIMITS.speedMS` | 1 a 10 | m/s | órbita: velocidade |
| `ORBIT_LIMITS.hoverS` | 0 a 60 | s | órbita: espera por ponto |
| `ORBIT_POINTS` | 8 a 120 | pontos | órbita: pontos por volta |
| `ORBIT_PITCH_DEG` | −90 a 20 | ° | órbita: inclinação do gimbal |
| `NO_CAMERA_POINTS` | 24 | pontos | pontos por volta sem câmara (órbita e circular) |
| `STOP_TIME_S` | 2 | s | órbita: travar e arrancar numa paragem |
| `SHOT_UP_MARGIN_DEG` | 5 | ° | várias inclinações: margem abaixo do limite de cima do gimbal |
| `MAX_SHOTS` | 5 | inclinações | várias inclinações: máximo por ponto |
| `SHOT_TIME_S` | 2 | s | várias inclinações: tempo de cada uma |
| `CIRCULAR_LIMITS.overlapPct` | 0 a 90 | % | circular: sobreposição entre círculos |
| `CIRCULAR_LIMITS.gimbalPitch` | −90 a −20 | ° | circular: inclinação do gimbal |
| `CIRCULAR_LIMITS.speedMS` | 1 a 15 | m/s | circular: velocidade |
| `CIRCULAR_LIMITS.altitude` | 5 a 1500 | m | circular: altura de voo |
| `CIRCULAR_LIMITS.frontOverlap` | 10 a 95 | % | circular: sobreposição frontal |
| `MIN_RADIUS_M` | 5 | m | circular: raio mínimo |
| `MAX_RADIUS_M` | 500 | m | circular: raio máximo |
| `RADIUS_STEP_M` | 5 | m | circular: passo do raio |
| `MAX_CIRCLES` | 400 | círculos | circular: círculos por missão, no máximo |
| `MIN_POINTS_PER_CIRCLE` | 12 | pontos | circular: pontos por círculo, no mínimo |
| `MAX_POINTS_PER_CIRCLE` | 120 | pontos | circular: pontos por círculo, no máximo |
| `CORRIDOR_LIMITS.bufferM` | 1 a 5000 | m | corredor: largura para cada lado |
| `CORRIDOR_LIMITS.speedMS` | 0,5 a 25 | m/s | corredor: velocidade |
| `CORRIDOR_LIMITS.simplifyM` | 0 a 25 | m | corredor: simplificação do eixo |
| `CORRIDOR_LIMITS.altitude` | 5 a 1500 | m | corredor: altura de voo |
| `CORRIDOR_LIMITS.frontOverlap` | 10 a 95 | % | corredor: sobreposição frontal |
| `CORRIDOR_LIMITS.sideOverlap` | 10 a 95 | % | corredor: sobreposição lateral |
| `MAX_PASSES` | 200 | passagens | corredor: passagens, no máximo |
| `MAX_OFFSET_ALLOC` | 100 000 | passagens | corredor: contagem acima da qual nem se constrói a lista |
| `CORRIDOR_MAX_SAMPLES` | 20 000 | amostras | corredor: amostras do eixo, no máximo |
| `MIN_RUN_M` | 5 | m | corredor: troço mais curto que é uma passagem |
| `ARC_STEP_RAD` | ≈ 0,08727 | rad | corredor: passo do arco das juntas redondas (5°) |
| `CORRIDOR_MIN_SPACING_M` | 0,5 | m | corredor: espaçamento a partir do qual há plano |
| `CORRIDOR_BAND_M` | 0,25 | m | corredor: banda de validade, no mínimo |
| `CORRIDOR_BAND_FRAC` | 0,01 | fracção | corredor: banda de validade, em fracção do desvio |
| `CORRIDOR_STEP_M` | 0,5 a 10 | m | corredor: passo de amostragem do eixo |
| `MAX_CORRIDOR_FLIGHTS` | 60 | voos | corredor: voos, no máximo |
| `CORRIDOR_SPLIT_MARGIN` | 0,95 | fracção | corredor: parte do tempo útil que um voo ocupa |
| `CORRIDOR_BASE_HALVINGS` | 2 | cortes | corredor com base: cortes ao meio de um voo que não cabe |

#### `limits/exporting.js`

Exportação WPML e disparo.

| Constante | Valor | Unidade | Grandeza |
|---|---|---|---|
| `MAX_WAYPOINTS_PER_ROUTE` | 65 536 | waypoints | waypoints por rota, no máximo |
| `MAX_LEG_M` | 1950 | m | troço mais comprido no ficheiro; acima, entram pontos pelo meio |
| `MAX_SPEED_MS` | 30 | m/s | velocidade: limiar de sanidade |
| `MAX_TRANSITIONAL_SPEED_MS` | 15 | m/s | velocidade de transição, no máximo |
| `DEFAULT_TAKEOFF_SECURITY_HEIGHT_M` | 30 | m | altura de segurança da descolagem, por omissão |
| `MIN_TAKEOFF_SECURITY_HEIGHT_M` | 1,2 | m | altura de segurança da descolagem, no mínimo |
| `MAX_TAKEOFF_SECURITY_HEIGHT_M` | 1500 | m | altura de segurança da descolagem, no máximo |
| `MIN_GLOBAL_RTH_HEIGHT_M` | 2 | m | altura de regresso no ficheiro, no mínimo |
| `MAX_RTH_HEIGHT_M` | 1500 | m | altura de regresso, no máximo |
| `MIN_RTH_HEIGHT_M` | 20 | m | altura de regresso no campo do painel, no mínimo |
| `DEFAULT_RTH_MIN_M` | 100 | m | altura de regresso por omissão, no mínimo |
| `DEFAULT_RTH_ABOVE_M` | 20 | m | altura de regresso por omissão, acima do ponto mais alto da rota |
| `WPML_PITCH_DEG` | −120 a 60 | ° | inclinação do gimbal que o ficheiro aceita |
| `WPML_HOVER_S` | 0 a 900 | s | espera num waypoint que o ficheiro aceita |
| `WPML_MAX_SHOTS` | 10 | inclinações | inclinações por ponto que o ficheiro aceita |
| `TRIGGER_PARAM_SCALE` | 10 | por unidade | disparo: casas do valor escrito (uma casa decimal) |
| `MIN_TRIGGER_PARAM` | 0,1 | s ou m | disparo: valor escrito mais pequeno |
| `DEFAULT_MIN_TRIGGER_S` | 0,7 | s | intervalo mínimo entre fotos de um payload que não o declara |
| `TRIGGER_LINK_SPACINGS` | 2,5 | espaçamentos | ligação entre faixas que quebra o disparo |
| `TRIGGER_LINK_MIN_M` | 60 | m | ligação entre faixas mais curta que pode quebrar o disparo |
| `FOCUS_MAX_PITCH` | −45 | ° | inclinação até à qual se foca no primeiro ponto |
| `PASS_DAMPING_M` | 1 | m | ponto de passagem: amortecimento |
| `PASS_MIN_DAMPING_M` | 0,2 | m | ponto de passagem: amortecimento mais pequeno; abaixo, pára |
| `PASS_LEG_FRAC` | 0,45 | fracção | ponto de passagem: amortecimento face ao troço mais curto |
| `PASS_COLLINEAR_DEG` | 5 | ° | mudança de rumo até à qual um ponto conta como em linha recta |

#### `limits/preflight.js`

Avisos do preflight, sobreposições, sol e operação.

| Constante | Valor | Unidade | Grandeza |
|---|---|---|---|
| `WAYPOINT_SOFT_LIMIT` | 2000 | waypoints | acima disto o Pilot 2 importa devagar (aviso) |
| `BASE_FAR_M` | 2000 | m | base longe da área (aviso) |
| `CLEARANCE_WARN_M` | 15 | m | folga ao solo (aviso; abaixo de zero bloqueia) |
| `LOW_FLIGHT_SLACK_M` | 1 | m | magnetómetro a seguir o terreno: desconto à altura pedida menos a tolerância, no aviso de folga |
| `NO_BASE_RELIEF_WARN_M` | 10 | m | desnível da área sem base (aviso) |
| `SAME_CLEARANCE_M` | 0,5 | m | regresso a meio do voo que não é pior do que o do fim |
| `OPEN_CATEGORY_MAX_AGL_M` | 120 | m | altura acima do solo na categoria aberta (nota) |
| `GROUP_MIN` | 2 | itens | itens do mesmo código a partir dos quais se faz a tabela |
| `MIN_FRONT_OVERLAP_PCT` | 60 | % | sobreposição frontal mínima no pior caso (aviso) |
| `MIN_SIDE_OVERLAP_PCT` | 50 | % | sobreposição lateral mínima no pior caso (aviso) |
| `GSD_MIN_PITCH_DEG` | 20 | ° | inclinação abaixo da qual não há GSD |
| `OPS_NEAR_FRAC` | 0,9 | fracção | voo mais longo perto do tempo útil (âmbar) |
| `DEFAULT_SUN_LIMIT` | 30 | ° | altura mínima do sol, por omissão |
| `NEAR_MAX_DEG` | 5 | ° | sem sol à altura pedida, horas a menos disto da maior do dia |

#### `limits/params.js`

Limites dos campos: parâmetros de voo, equipamento e modelos.

| Constante | Valor | Unidade | Grandeza |
|---|---|---|---|
| `PARAM_LIMITS.altitude` | 5 a 1500 | m | altura de voo |
| `PARAM_LIMITS.frontOverlap` | 10 a 95 | % | sobreposição frontal |
| `PARAM_LIMITS.sideOverlap` | 10 a 95 | % | sobreposição lateral |
| `PARAM_LIMITS.angle` | 0 a 359 | ° | direcção das faixas |
| `PARAM_LIMITS.bufferPct` | 0 a 50 | % | margem da área |
| `PARAM_LIMITS.manualSpacing` | 1 a 2000 | m | espaçamento manual |
| `PARAM_LIMITS.manualIntervalM` | 0,5 a 1000 | m | intervalo manual, em distância |
| `PARAM_LIMITS.manualIntervalS` | 0,1 a 60 | s | intervalo manual, em tempo |
| `PARAM_LIMITS.overshoot` | 0 a 300 | m | prolongamento das faixas |
| `PARAM_LIMITS.gimbalPitch` | −90 a 45 | ° | inclinação do gimbal |
| `PARAM_LIMITS.smartObliquePitch` | −75 a −45 | ° | inclinação das fotografias da oblíqua inteligente |
| `PARAM_LIMITS.headingDeg` | 0 a 359 | ° | rumo fixo |
| `PARAM_LIMITS.magCutS` | 0 a 30 | s | magnetómetro: leituras cortadas nas pontas |
| `PARAM_LIMITS.magLineChangeS` | 0 a 300 | s | magnetómetro: tempo de mudança de linha |
| `PARAM_LIMITS.magOverheadMin` | 0 a 30 | min | magnetómetro: tempo a mais por voo |
| `PARAM_LIMITS.magGroundMin` | 0 a 30 | min | magnetómetro: tempo no chão entre voos |
| `PARAM_LIMITS.magMinSourceM` | 1 a 2000 | m | magnetómetro: fonte mais pequena |
| `PARAM_LIMITS.magStrikeDeg` | 0 a 179 | ° | magnetómetro: direcção das estruturas |
| `PARAM_LIMITS.magControlEvery` | 0 a 50 | linhas | magnetómetro: intervalo das linhas de controlo |
| `PARAM_LIMITS.magOverlapLines` | 0 a 5 | linhas | magnetómetro: linhas comuns a dois voos |
| `PARAM_LIMITS.magMarginM` | 0 a 1000 | m | magnetómetro: margem à volta da área |
| `PARAM_LIMITS.magCalSideM` | 40 a 1000 | m | lado do voo de calibração |
| `PARAM_LIMITS.magCalHeightM` | 5 a 1500 | m | altura do voo de calibração |
| `EQUIPMENT_LIMITS.vlosM` | 50 a 5000 | m | alcance visual |
| `EQUIPMENT_LIMITS.usefulMin` | 1 a 120 | min | tempo útil de um conjunto |
| `EQUIPMENT_LIMITS.count` | 0 a 999 | conjuntos | conjuntos de baterias |
| `EQUIPMENT_LIMITS.recharged` | 0 a 999 | conjuntos | conjuntos recarregados no dia |
| `EQUIPMENT_LIMITS.zoneRadiusM` | 0 a 500 | m | raio da zona de descolagem |
| `EQUIPMENT_LIMITS.zoneMaxReliefM` | 1 a 100 | m | desnível aceite na zona |
| `EQUIPMENT_LIMITS.maxFlightsPerBase` | 0 a 50 | voos | voos por base na proposta |
| `EQUIPMENT_LIMITS.eyeHeightM` | 1 a 5 | m | altura dos olhos |
| `EQUIPMENT_LIMITS.antennaHeightM` | 1 a 5 | m | altura da antena do comando |
| `GENERIC_VLOS_M` | 500 | m | alcance visual de uma aeronave sem valor próprio |
| `GENERIC_USEFUL_FRACTION` | 0,6 | fracção | tempo útil sem dados de campo, face ao nominal |
| `FALLBACK_USEFUL_MIN` | 15 | min | tempo útil sem duração nominal |
| `SPLIT_LIMITS.blockLengthM` | 200 a 10 000 | m | modelo: comprimento dos blocos |
| `SPLIT_LIMITS.maxAreaHa` | 0,5 a 100 000 | ha | modelo: área por bloco |
| `SPLIT_LIMITS.maxSide` | 100 a 5000 | m | modelo: tecto do lado por bateria |
| `SPLIT_LIMITS.tileSize` | 50 a 5000 | m | modelo: lado do mosaico |
| `TOLERANCE_LIMITS` | 1 a 20 | m | tolerância do relevo guardada num modelo |
| `FOV_LIMITS_DEG` | 5 a 179 | ° | abertura de um sensor: corte do feixe, no mínimo, e sensor próprio, no máximo |
| `MAX_TEMPLATES_BYTES` | 1 048 576 | bytes | ficheiro de modelos, no máximo |
| `MAX_TEMPLATES` | 200 | modelos | modelos guardados, no máximo |
| `MAX_NAME_LENGTH` | 60 | caracteres | nome de um modelo, no máximo |

#### `limits/imports.js`

Importação de áreas, linhas e missões; pontos de controlo.

| Constante | Valor | Unidade | Grandeza |
|---|---|---|---|
| `MAX_VERTICES` | 400 | vértices | contorno importado: acima disto simplifica-se |
| `MAX_SPAN_DEG` | 2 | ° | extensão a partir da qual as coordenadas são projectadas |
| `SIMPLIFY_FIRST_DEG` | 1e-5 | ° | contorno importado: primeira tolerância (~1 m), que duplica em cada volta |
| `SIMPLIFY_ROUNDS` | 8 | voltas | contorno importado: voltas de simplificação, no máximo |
| `FLAT_AREA_M2` | 1 | m² | polígono importado sem área: não se usa |
| `IMPORT_HUGE_HA` | 10000 | ha | área importada: acima disto pergunta-se se é essa |
| `IMPORT_FAR_KM` | 50 | km | importação longe da área e das bases do mapa: pergunta-se |
| `IMPORT_LEFT_KM` | 5 | km | bases e zonas de fora longe da área nova: pergunta-se se ficam |
| `PORTUGAL_MARGIN_KM` | 10 | km | folga do contorno de Portugal, a traço grosso, nessa pergunta |
| `MAX_LINE_VERTICES` | 400 | vértices | linha importada: acima disto simplifica-se |
| `LINE_VERTICES_LIMIT` | 1000 | vértices | linha importada: vértices que ficam, no máximo |
| `LINE_TOLERANCES_M` | 0,25 / 0,5 / 1 | m | linha importada: tolerâncias experimentadas |
| `REFERENCE_VERTICES_LIMIT` | 50000 | vértices | camadas de referência: vértices e pontos de todas juntas, no máximo |
| `REFERENCE_FILE_MB` | 30 | MB | camada de referência: tamanho do ficheiro, no máximo |
| `UNZIPPED_MB` | 200 | MB | ZIP e KMZ: conteúdo descompactado que se lê, no máximo |
| `REFERENCE_CHUNK_VERTICES` | 64 | vértices | camada de referência: troço com caixa própria, na procura do vértice próximo |
| `RECT_MARGIN_M` | 20 | m | missão importada: folga do rectângulo de recurso |
| `MIN_HULL_BBOX_RATIO` | 0,05 | fracção | missão importada: invólucro, face à caixa, abaixo do qual é degenerado |
| `GCP_COUNT` | 5 a 25 | pontos | pontos de controlo sugeridos |
| `GCP_HA_PER_EXTRA` | 5 | ha | hectares por ponto de controlo a mais |
| `MIN_INSET_M` | 15 | m | recuo dos pontos de controlo, no mínimo |
| `INSET_FRACTION` | 0,03 | √área | recuo dos pontos de controlo, em fracção |
| `MIN_SEPARATION_M` | 10 | m | separação entre pontos de controlo |
| `BOUNDARY_SAMPLES` | 64 | amostras | candidatos ao longo do perímetro |
| `MAX_GRID_POINTS` | 2500 | pontos | candidatos na grelha interior, no máximo |
| `GCP_GRID_MIN_M` | 50 | m | passo da grelha interior, no mínimo |

#### `limits/zones.js`

Zonas de exclusão desenhadas no mapa, edição de vértices e da área inteira (secções 3.1 e 3.2).

| Constante | Valor | Unidade | Grandeza |
|---|---|---|---|
| `ZONE_INSET_M` | 0,5 | m | distância do contorno a que se corta uma zona «não levantar» que saia da área |
| `ZONE_CUT_TOL_M` | 0,05 | m | folga dessa distância ao reconhecer, num projecto antigo, uma zona cortada pelo contorno |
| `ZONE_AREA_REACH_M` | 1100 | m | uma zona de fora mais longe da área não entra no desenho das linhas |
| `ZONE_IMPORT_OUTSIDE_MAX` | 100 | zonas | zonas de fora que uma importação aceita, as mais perto da área |
| `ZONE_MIN_AREA_M2` | 1 | m² | uma zona, ou um pedaço dela, mais pequena não conta |
| `ZONE_CIRCLE_VERTICES` | 32 | vértices | lados do polígono com que se grava um círculo |
| `ZONE_RADIUS_LIMITS_M` | 2 a 2000 | m | raio de uma zona circular, no campo |
| `ZONE_RADIUS_DEFAULT_M` | 25 | m | raio de uma zona circular, por omissão |
| `ZONE_WIDTH_LIMITS_M` | 2 a 500 | m | largura de uma faixa |
| `ZONE_WIDTH_DEFAULT_M` | 30 | m | largura de uma faixa, por omissão |
| `VERTEX_STEP_M` | 1 | m | quanto uma seta move o vértice seleccionado |
| `VERTEX_STEP_BIG_M` | 10 | m | o mesmo, com Shift |
| `AREA_TURN_DEG` | 1 | ° | quanto uma seta roda a área, com o foco na pega de rodar |
| `AREA_TURN_BIG_DEG` | 10 | ° | o mesmo, com Shift |
| `ROTATE_STEM_PX` | 32 | px | altura da pega de rodar acima da área, no ecrã |
| `SIDE_PICK_PX` | 8 | px | um clique até esta distância de um lado da área escolhe-o |
| `VERTEX_GAP_PX` | 18 | px | dois vértices de uma zona mais perto do que isto no ecrã mostram um só |
| `MIDPOINT_SIDE_PX` | 48 | px | lado de uma zona, no ecrã, a partir do qual se mostra o ponto intermédio |
| `HANDLE_HIT_MIN_PX` | 6 | px | raio mínimo da zona sensível de uma pega |
| `MIDPOINT_DOT_PX` | 5 | px | raio de um ponto intermédio, que a zona sensível de um vértice não tapa |

#### `limits/precision.js`

Desenho e edição com precisão: coordenadas escritas e prisão a vértices e lados
(secções 1 e 3.1).

| Constante | Valor | Unidade | Grandeza |
|---|---|---|---|
| `VERTEX_SNAP_PX` | 12 | px | distância no ecrã a que o cursor se prende a um vértice ou a um lado |
| `RECT_FIT_M` | 0,01 | m | rectângulo pela linha de base: quanto os dois pontos podem ficar do lado dele |
| `RECT_FIT_FRAC` | 0,00005 | fracção | e, num rectângulo grande, a fracção do lado maior |
| `RECT_MIN_SIDE_M` | 10 | m | lado mais pequeno de um rectângulo ou quadrado desenhado, e dos campos dele |
| `PT_TM06_LON_DEG` | −9,56 a −6,19 | ° | longitudes em que o PT-TM06 vale (Portugal continental) |
| `PT_TM06_LAT_DEG` | 36,95 a 42,16 | ° | latitudes em que o PT-TM06 vale (Portugal continental) |
| `TYPED_LAT_MAX_DEG` | 85 | ° | latitude escrita, para norte ou para sul, no máximo |
| `ZONE_TOUCH_M` | 0,05 | m | um vértice de uma zona a esta distância do contorno da área ou de outra zona está encostado e recua `ZONE_INSET_M` |
| `ZONE_MITRE_MAX` | 4 | × recuo | quanto um vértice encostado recua num canto agudo, no máximo |
| `TYPED_POINT_ZOOM` | 16 | nível | zoom do mapa num primeiro vértice escrito, se estava mais afastado |

#### `limits/fieldLog.js`

A checklist de campo num ficheiro de projecto: o que se lê dela (secção 13.1).

| Constante | Valor | Unidade | Grandeza |
|---|---|---|---|
| `MAX_LOG_ROWS` | 5000 | linhas | registo de voos, ou GCP: linhas que se lêem |
| `MAX_LOG_KEYS` | 1000 | campos | itens da lista, ou colunas de uma linha |
| `MAX_LOG_TEXT` | 20 000 | caracteres | texto de um campo |

#### `limits/projectFile.js`

O que se abre de um ficheiro de projecto (secção 13.1).

| Constante | Valor | Unidade | Grandeza |
|---|---|---|---|
| `PROJECT_RING_VERTICES` | 5000 | vértices | um contorno, buraco ou célula, no máximo |
| `PROJECT_VERTICES` | 50 000 | vértices | todos os contornos juntos, no máximo |
| `PROJECT_ANCHOR_SIDE_M` | 50 000 | m | lado de uma área da âncora, no máximo |
| `FIXED_LABEL_CHARS` | 40 | caracteres | rótulo de um voo feito fixo |
| `PROJECT_FLOWN_MARKS_MAX` | 5000 | voos | voos feitos que um projecto diz contar, no máximo |

#### `limits/planSize.js`

Quando se pergunta antes de calcular um plano de área (secção 13.1).

| Constante | Valor | Unidade | Grandeza |
|---|---|---|---|
| `DENSE_PLAN_FLIGHTS` | 400 | voos | um plano com mais voos estimados pergunta-se antes |
| `DENSE_PLAN_LINES` | 6000 | linhas | o mesmo, em linhas de voo e de controlo |
| `PLAN_TURN_S` | 8 | s | mudança de linha de um sensor sem um tempo medido, nessa estimativa |
| `DENSE_AGREED_FACTOR` | 1,2 | factor | até quantas vezes o plano já confirmado não se volta a perguntar |

#### `limits/airspace.js`

Espaço aéreo (secção 14.3).

| Constante | Valor | Unidade | Grandeza |
|---|---|---|---|
| `COAST_NEAR_M` | 150 | m | distância ao mar, à ria ou ao estuário em que conta a capitania |
| `RIVER_NEAR_M` | 300 | m | o mesmo, ao eixo de um rio |
| `COPY_OLD_H` | 24 | h | cópia da ANAC mais antiga: o preflight avisa |
| `AAN_OLD_H` | 6 | h | lista das interdições da AAN mais antiga: o preflight avisa |
| `PERMANENT_DAYS` | 730 | dias | uma zona em vigor por mais tempo é permanente, e não se mostram datas |
| `NATIONAL_SPAN_DEG` | 12 | ° | uma zona mais larga cobre o país: é uma nota, não se desenha |
| `DOT_PX` | 14 | px | no mapa nacional, uma zona mais pequena é um ponto |

#### `limits/interface.js`

Esperas, fatias de cálculo, histórico, cena 3D e desenho no mapa.

| Constante | Valor | Unidade | Grandeza |
|---|---|---|---|
| `HISTORY_MAX` | 100 | passos | histórico de edição (Ctrl+Z) |
| `AUTOSAVE_DELAY_MS` | 500 | ms | espera da gravação automática |
| `EXPORT_PAUSE_MS` | 1000 | ms | depois de uma exportação, o mesmo ficheiro não sai outra vez (duplo toque) |
| `PROGRESS_MS` | 100 | ms | proposta de bases: intervalo entre actualizações do progresso |
| `SETTLE_MS` | 350 | ms | contas da bateria: espera depois da última mudança |
| `EDIT_DEBOUNCE_MS` | 800 | ms | relevo: espera depois de uma edição |
| `FILE_CROP_DELAY_MS` | 300 | ms | relevo: espera antes de recortar de novo o MDT |
| `RETRY_DELAYS_MS` | 3000 / 10 000 / 30 000 | ms | relevo: esperas antes de cada nova tentativa |
| `DEBOUNCE_MS` | 350 | ms | bacias de visão: espera depois da última mudança |
| `SLICE_MS` | 12 | ms | bacias de visão e proposta de bases: fatia de cálculo |
| `PROFILE_MARGIN` | 0,03 | fracção | perfil: o que se vê antes e depois de uma linha |
| `PROFILE_MIN_WINDOW_M` | 40 | m | perfil: a janela mais curta a que se aproxima |
| `PROFILE_JUMP_M` | 200 | m | perfil: para cada lado do ponto mais baixo, sem linhas conhecidas |
| `VIEW_CACHE_MAX` | 2000 | resultados | bacias de visão: resultados guardados, no máximo |
| `OUTER_SEGMENTS` | 128 | quadrículas | 3D: lado da malha do relevo em volta |
| `MIN_SEGMENTS` | 200 | quadrículas | 3D: lado da malha de pormenor, no mínimo |
| `MAX_SEGMENTS` | 400 | quadrículas | 3D: lado da malha de pormenor, no máximo |
| `TARGET_CELL_M` | 2 | m | 3D: lado alvo de uma quadrícula de pormenor |
| `FOCUS_MARGIN_FRAC` | 0,35 | fracção | 3D: margem da caixa de pormenor, face ao lado maior |
| `FOCUS_MIN_MARGIN_M` | 300 | m | 3D: margem da caixa de pormenor, no mínimo |
| `SNAP_FULL_FRAC` | 0,6 | fracção | 3D: pormenor face ao relevo, a partir do qual a cena é o relevo inteiro |
| `DRAFT_SNAP_DEG` | 45 | ° | desenho: múltiplos a que o azimute de um lado se prende |
| `DRAFT_SIDE_MAX_M` | 100 000 | m | desenho: lado mais comprido que se pode escrever |
| `DRAFT_LABEL_MIN_PX` | 60 | px | desenho: um lado mais curto no ecrã fica sem o rótulo |
| `SECOND_CLICK_MS` | 300 | ms | desenho: intervalo entre os dois cliques de um duplo clique, no máximo |
| `SECOND_CLICK_PX` | 10 | px | desenho: afastamento dos dois cliques de um duplo clique, no máximo |

### 15.2 Regras, fórmulas e dados

| Grandeza | Regra | Módulo |
|---|---|---|
| Metros por grau de latitude / longitude | 2π·6371008,8/360 = 111194,93 (a esfera do Turf) / ×cos(lat) | utils/units.js |
| Custo de uma inversão | v / `TURN_ACCEL_MS2`; metade se o rumo muda até `FULL_TURN_DEG` | utils/geo/flightTime.js |
| Fila na aresta | dentro de `EDGE_BAND_DEG` da aresta, desvia-se `EDGE_NUDGE_DEG` para dentro | utils/geo/sweep.js |
| Zona a não sobrevoar: contorno / faixa sem linhas / ligações | `OUTER_K`·m / `OUTER_K`·m + prolongamento / nenhuma cruza `INNER_K`·m, com m a distância pedida | mission/noFly.js |
| L3: calibração do IMU | 3 × `LINE_CALIBRATION_M`, `CALIBRATIONS_PER_FLIGHT` por voo, e 1 × a meio das linhas de mais de `PC_MAX_LINE_S` | data/drones.js (`acquisition.wpml`), mission/pointCloud.js |
| Lado por bateria | tecto: a distância VLOS da aeronave, ou o valor escrito (≥ `MIN_SIDE_CAP_M`); arredonda-se a `SIDE_STEP_M`, no mínimo `MIN_SIDE_M` | mission/defaults.js (`maxSideFor`), utils/geo/cells.js |
| Trânsito de um voo por linhas sem bases | (d(primeiro, último) + 2·raio) / v (base junto do voo) | mission/lineFlights.js |
| Trânsito de dimensionamento do quadrado | (2·raio + (1+√2)·L) / v (base num canto) | mission/baseLayout.js |
| Célula no alcance visual: raio do voo | ≤ VLOS − raio da zona, no mínimo `MIN_FLIGHT_RADIUS_M` | mission/takeoffZones.js, mission/cellDivision.js |
| Mosaico: deslocamentos da grelha | `OFFSET_STEPS`²; 2×2 acima de `MANY_CELLS_2x2` células; só a centrada acima de `MANY_CELLS_1x1` | mission/squareMosaic.js |
| Mosaico manual: fusão de uma tira | até (1 + `MIN_FILL_FRAC`)·L² | mission/squareMosaic.js |
| Registo de voos: o mesmo bloco | `SAME_BLOCK_MIN_FRACTION` da área de cada um em comum (uma só linha: do comprimento, a menos de `LINE_WIDTH_M`), a mesma direcção, comprimento e espaçamento, a mesma altura e o mesmo sensor | mission/flownBlock.js |
| Proposta de bases: altos do relevo | grelha de `SITE_HIGHPOINT_GRID_M` com margem = VLOS; `SITE_HIGHPOINTS_PER_BLOCK` por bloco, a ≥ 2 nós | mission/baseSites.js |
| Zona de descolagem: cota / ganho | a mínima dos pontos amostrados / máxima − mínima | mission/takeoffZones.js |
| Alcance visual (VLOS) | M300 RTK 1000 m; M3E, M4T, outras 500 m (`GENERIC_VLOS_M`) | mission/equipment.js |
| Pior caso: VLOS / trânsito | vértice mais afastado + raio / (d₁ + r) + (d₂ + r) | mission/takeoffZones.js |
| Curvatura e refracção | d·(D − d)·(1 − `REFRACTION_K`)/(2·6371 km) | mission/viewshed.js |
| Bacias de visão: passo do raio | min(`DEFAULT_LOS_STEP_M`, resolução do relevo), no mínimo `VIEW_MIN_STEP_M`; em cada ponta salta-se um `DEFAULT_LOS_STEP_M` | mission/viewshed.js, mission/viewshedPlan.js |
| Bacias de visão no preflight | aviso a partir de `VIEWSHED_WARN_FRAC` do bloco; nota acima de 0 | mission/preflight.js |
| Campos numéricos: confirmação do rascunho | blur, Enter ou 400 ms depois da última tecla | components/NumberInput.jsx |
| Bases na caixa do relevo | a menos de 3 km da área, com 500 m à volta | app/useModeTerrain.js |
| Reserva de bateria aplicada pelo motor | 0 % (já no tempo útil; projectos antigos: 30 % convertidos ao abrir) | mission/equipment.js, mission/projectMigration.js |
| Tempo útil por conjunto, M300 RTK | TB60 25 min / TB65 28 min | mission/equipment.js |
| Quebra do disparo nas ligações | max(`TRIGGER_LINK_SPACINGS`·espaçamento, `TRIGGER_LINK_MIN_M`) (`triggerMaxLinkM`) | utils/geo/waypoints.js, mission/areaExport.js, mission/exportParams.js |
| Filtro de picos: valor que se mantém | tem a menos de `SPIKE_M`, ao seu nível, um em cada `SPIKE_SUPPORT_DIVISOR` dos vizinhos com dados (2 em 8), arredondado para cima; com menos de `SPIKE_MIN_NEIGHBOURS` não se decide | utils/terrain.js |
| Seguimento de terreno: passo | min(`TERRAIN_STEP_M`, resolução/2), no mínimo `TERRAIN_MIN_STEP_M` | utils/terrain.js |
| Seguimento de terreno: corredor lateral | a `CORRIDOR_HALF_WIDTH_M` e a metade, para cada lado; vale o ponto mais alto | utils/terrain.js |
| Velocidade de subida / descida (verificação de rota) | M3E 6/6, M4T 6/6, M300 5/4, custom 4/4 m/s | data/drones.js, mission/uncertainty.js |
| Fachada: afastamento e altura por omissão | 25 m / 30 m | utils/faceMode.js |
| Fachada: passo máximo de rumo nos cantos | max(`FACE_MIN_TURN_DEG`, HFOV·(1 − sobreposição horizontal)) | utils/faceMode.js |
| Corredor: prolongamento das pontas | along/2 | utils/corridor.js |
| Corredor: banda de validade | ±max(`CORRIDOR_BAND_M`, `CORRIDOR_BAND_FRAC`·desvio) | utils/corridor.js |
| Circular: alcance da pegada (descarte de círculos) | max(2R, ρ_far + w_far/2) | utils/circular.js |
| GCPs: recuo, pela normal da aresta | max(`MIN_INSET_M`, `INSET_FRACTION`·√A) | utils/gcp.js |
| 3D: malha de pormenor | quadrículas de `TARGET_CELL_M`, entre `MIN_SEGMENTS` e `MAX_SEGMENTS` por lado | utils/scene3d.js |
| 3D: preenchimento do relevo em falta | uma camada de vértices por passagem, até ao número de vértices do lado | utils/terrainGrid.js |

## 16. O que não é modelado e calibração prevista

Não modelado, em resumo: dinâmica do voo (raio de viragem, vento — a
aceleração entra apenas no custo de viragem); rotações de gimbal, que nas
missões oblíquas do Pilot 2 custam entre 13 e 110 s por faixa, uma ordem
de grandeza acima de uma inversão de sentido, pelo que o tempo de uma
missão oblíqua pode ser o dobro do previsto; as paragens nos
vértices do terreno no corte do magnetómetro; as subidas no lado dos quadrados por
bateria, que é calculado antes de o perfil existir (o preflight avisa com
o tempo de cada bloco e o trânsito); atitude da aeronave (rolamento/arfagem)
na pegada; obstáculos
fora da folga da fachada; conversão entre datums verticais (só a
declaração); retornos múltiplos do LiDAR e a distribuição dos pontos na faixa; a
distribuição estatística dos erros (a incerteza é propagada por
intervalos, com os extremos das fichas técnicas). Nas bacias de visão: a
zona de descolagem é varrida com 37 pontos de vista (o centro e 3 anéis de
12 direcções, `zoneEyePoints`), não à resolução do MDT; vegetação e
construções só como altura uniforme ou pelo MDS; o rádio é só a geometria da
zona de Fresnel (sem diagrama das antenas, potência, interferência nem
multipercurso), à frequência mais exigente.

Calibração com logs de voo (E3.3, prevista para Setembro de 2026), com um
ponto de inserção único no código para cada grandeza:

1. tempo de viragem medido = mediana de (tempo entre o fim de uma faixa e
   o início da seguinte − distância da ligação / v), a substituir
   `TURN_ACCEL_MS2`. **Pré-calibrado**, não calibrado: o valor de
   1,7 m/s² vem do ajuste de `L₃D/v + n·(v/a)` ao `wpml:duration` de 72
   missões nadir reais exportadas pelo DJI Pilot 2 (M300 RTK, ~1344
   faixas, 2023–2026), com erro RMS de 1,9 % contra 5,2 % do modelo de
   3 s constantes, e estável (a entre 1,61 e 1,75 m/s²) em 20 variantes
   do critério que conta as faixas. Isso alinha-nos com a **previsão** do
   Pilot 2, não com voo medido: o `wpml:duration` é o modelo da DJI, não
   um cronómetro;
2. tempo útil real por tipo de bateria e aeronave, na Configuração
   (equipamento) ou nos valores por omissão de `src/mission/equipment.js`;
3. custo de uma paragem intermédia (`stopCostS`, com «Em todos»):
   **deduzido**, metade de uma inversão, porque uma inversão são duas
   paragens. Medir no registo de um voo com paragem em cada foto (o
   primeiro voo do M3E, 139 fotos, é um) como mediana do tempo parado mais
   o de travar e acelerar em cada ponto;
4. velocidade efectiva em faixa = distância voada em faixa / tempo em
   faixa; se o rácio for estável e < 1, entra como factor multiplicativo
   nos dois modelos de tempo. Ajustado sobre as mesmas 72 missões do
   Pilot 2 o factor dá 1,02 — indistinguível de 1 e do lado errado para
   ser uma penalização —, pelo que **fica em 1,0** enquanto não houver
   voo medido que mostre o contrário.

A ferramenta `tools/planeado-vs-medido.mjs` (ver `README`) mede a partir
das fotos, da nuvem LAS e do registo de voo as grandezas destas secções e
é a entrada dessa calibração.

## 17. Referências

- Choset, H., Pignon, P. (1998). Coverage Path Planning: The Boustrophedon
  Cellular Decomposition. *Field and Service Robotics*.
- dronnix-io/FlyPath: a estratégia de `find_optimal_direction` (ver
  `findOptimalDirection` em `geo/direction.js`).
- Kaub, L., Keller, G., Bouligand, C. e Glen, J. M. G. (2021). Magnetic
  Surveys With Unmanned Aerial Systems: Software for Assessing and Comparing
  the Accuracy of Different Sensor Systems, Suspension Designs and
  Compensation Methods. *Geochemistry, Geophysics, Geosystems*, 22(7),
  e2021GC009745. doi:10.1029/2021GC009745.
- Martínez-Carricondo, P. et al. (2018). Assessment of UAV-photogrammetric
  mapping accuracy based on variation of ground control points.
  *Int. J. Applied Earth Observation and Geoinformation*, 72, 1–10.
- Reid, A. B. (1980). Aeromagnetic survey design. *Geophysics*, 45(5),
  973–976.
- Sanz-Ablanedo, E. et al. (2018). Accuracy of Unmanned Aerial Vehicle
  (UAV) and SfM Photogrammetry Survey as a Function of the Number and
  Location of Ground Control Points Used. *Remote Sensing*, 10(10), 1606.
- Bilodeau, M. F., Esau, T. J., MacDonald, M. T., Farooque, A. A. (2025).
  Circlegrammetry for drone imaging: Evaluating a novel technique for
  mission planning and 3D mapping. *ISPRS Open Journal of Photogrammetry
  and Remote Sensing*, 18, 100111.
- DJI, `dji-sdk/Cloud-API-Doc`: `template-kml.md`, `waylines-wpml.md`,
  `common-element.md` (WPML 1.0.2).
- Mapzen/AWS Terrarium: `elevation-tiles-prod`, codificação RGB.
- YellowScan Mapper+ (Livox AVIA): ficha técnica de 09/2025.
- ANAC, zonas geográficas UAS (ED-318), `dnt.anac.pt`.
- Autoridade Marítima Nacional, editais das capitanias, `amn.pt`; Decreto-Lei n.º 265/72, quadro n.º 1.
- DJI, *Zenmuse L3 User Manual* (2025), «Point Cloud Density», página 7.
- TU Delft, *Dynamic Remote Sensing with the LIVOX AVIA LiDAR: Technical Evaluation and
  Comparative Analysis* (tese de mestrado; só o resumo foi consultado).
  repository.tudelft.nl/record/uuid:e72f359b-74b3-449e-bf1f-ec91e900276d
