# Protocolo e relatório de validação de campo

Este documento é o que fecha a ciência do planeador: a comparação entre o
que ele prevê e o que a aeronave faz, em missões de referência fixas,
com critérios de aceitação definidos **antes** de voar. A parte
mecânica (missões, previsão, medição, avaliação e relatório) está feita e
ensaiada a seco com dados sintéticos; a secção 7 fica por preencher com
os voos de Setembro de 2026.

## 1. Objectivo

Verificar, com hardware real (DJI Pilot 2 + aeronave + payload), que:

1. os KMZ WPML exportados são aceites e voados tal como planeados (enums,
   alturas relativas, grupos de disparo, blocos, seguimento de terreno);
2. as grandezas previstas (altura AGL, GSD, intervalo e espaçamento,
   sobreposições, número de fotos e faixas, duração, densidade LiDAR)
   coincidem com as medidas dentro das tolerâncias da secção 4;
3. os modelos por calibrar (tempo de viragem, autonomia, velocidade em
   faixa; `docs/METODOS.md` §16) recebem os seus valores.

## 2. Missões de referência

Ficheiros de projecto em `docs/validacao/missoes/`, gerados por
`node tools/missoes-referencia.mjs`, com a previsão do planeador em
`esperado.json` (o diff desse ficheiro é a prova de qualquer mudança no
motor). A previsão vem de `planMissionFromProject`
(`src/mission/planFromProject.js`), o mesmo motor da aplicação, mosaico e
blocos incluídos: por missão, além da pegada, das faixas, das fotos e do
tempo, o número de blocos (`blockCount`), o voo mais longo
(`longestFlightS`) e esse voo em fracção do tempo útil
(`flightUsefulRatio`; acima de 1 não cabe numa bateria). As áreas estão num
terreno genérico; antes de voar, mover a área para o local real na
interface e guardar o projecto com o mesmo nome.

| Código | Missão | O que testa |
|---|---|---|
| R1 | Rectângulo 400 × 250 m, nadir, 80 m, 80/70 %, M3E | caso base: GSD, intervalo, espaçamento, sobreposições, fotos, duração |
| R2 | Polígono em U 600 × 500 m com entalhe, seguimento de terreno (5 m), dupla grelha + passagem nadir, gimbal −60°, 100 m | ligações amostradas no relevo, disparo suspenso nas ligações, marcador do gimbal nadir, alturas relativas |
| R3 | Rectângulo 900 × 700 m a 60 m, faixas a 45°, blocos por bateria (tempo útil por voo da bateria escolhida) | um KMZ por bloco, arranque de cada bloco na base, tempo por bloco vs bateria real |
| L1 | Rectângulo 500 × 300 m, M300 RTK + YellowScan Mapper+, 80 m, 5 m/s, 50 % lateral, fiada de amarração | swath e densidade LiDAR, enum PSDK 65535 (o que o comando escreve), fiada perpendicular |

Cada missão voa-se **duas vezes** no mesmo dia (repetibilidade) e, se o
tempo permitir, R1 também com RTK activo.

## 3. Procedimento por missão

1. Na aplicação (versão indicada no cabeçalho), abrir o projecto da
   missão, mover a área para o local, marcar a base no ponto real de
   descolagem, confirmar o preflight sem bloqueios, guardar o projecto
   (`<missão>-projecto.json`) e exportar o KMZ (ou o zip de blocos).
2. Importar no Pilot 2 e registar na matriz (secção 5): versão do Pilot 2,
   firmware da aeronave, aceitação do ficheiro, avisos do comando.
3. Voar sem alterar nada no comando; anotar vento, temperatura, baterias
   usadas e qualquer intervenção manual.
4. Recolher: as fotos (JPEG originais), o registo de voo (CSV do Airdata
   ou exportação do DJI Flight Log), a nuvem LAS (LiDAR) e, se possível,
   o KMZ tal como o comando o guardou (round-trip, secção 6).
5. Medir:

```bash
exiftool -csv -n -GPSLatitude -GPSLongitude -GPSAltitude -RelativeAltitude \
  -DateTimeOriginal -SubSecTimeOriginal -FocalLength -ImageWidth \
  -GimbalPitchDegree -ImageSource fotos/*.JPG > R1-fotos.csv
node tools/planeado-vs-medido.mjs --projecto R1-projecto.json --fotos R1-fotos.csv \
  --log R1-voo.csv --json R1-rel.json --md R1-rel.md
# LiDAR: acrescentar --las nuvem.las --crs EPSG:3763
```

No M4T cada disparo escreve dois ficheiros com as mesmas coordenadas e o
mesmo instante (`_V` grande-angular, `_T` térmica); a ferramenta usa o
`ImageSource` do XMP para ficar só com a câmara do payload planeado e
indica quantas fotos da outra pôs de parte. Sem esse campo as fotos
ficariam duplicadas e o intervalo medido sairia a metade.

6. Avaliar e juntar ao relatório:

```bash
node tools/relatorio-validacao.mjs --saida docs/validacao/RELATORIO.md \
  R1=R1-rel.json R2=R2-rel.json R3=R3-rel.json L1=L1-rel.json
```

O comando sai com código 1 se alguma grandeza ficar fora de tolerância.

## 4. Critérios de aceitação

Definidos em `tools/lib/criterios.mjs`; basta cumprir uma das colunas
quando existem as duas.

| Grandeza | Absoluto | Relativo | Justificação |
|---|---|---|---|
| Altura AGL (mediana das fotos) | ±3 m GNSS · ±0,5 m RTK | — | fichas DJI (pairagem) com margem para o voo |
| GSD | — | ±5 % | segue da AGL; o processamento tolera mais |
| Intervalo entre fotos | — | ±10 % | disparo por distância do comando |
| Sobreposição frontal | ±5 pontos | — | mínimo habitual 60 %, pedido 80 % |
| Espaçamento entre faixas | — | ±5 % | guiamento GNSS/RTK |
| Sobreposição lateral | ±5 pontos | — | mínimo habitual 50 %, pedido 70 % |
| Faixas | 0 | — | a rota é a planeada |
| Fotos | — | ±5 % | fotos nas ligações curtas contam |
| Duração | — | ±15 % | modelo de tempo por calibrar (viragens) |
| Densidade de pontos (média, todas as passagens) | — | ±20 % | PRR de retorno único é conservadora |
| Densidade mínima por célula | — | −30 % (a mais não conta) | só L3 (o Mapper+ não tem mínima prevista); medir longe da orla. A DJI não diz o tamanho da célula das suas curvas |
| Velocidade média | — | ±10 % | velocidade efectiva em faixa |
| Altura máxima (registo) | ±3 m GNSS · ±0,5 m RTK | — | como a AGL |

Além da tabela, por inspecção do KMZ e do voo: folga ao solo ao longo de
toda a rota ≥ AGL − tolerância − 3 m (R2); um grupo de disparo por
intervalo, sem fotos nas ligações longas (R2); cada bloco arranca da base
(R3); RTH acima do tecto da rota (todas). Com foto por waypoint e
«Paragem nos waypoints: Só nos cantos», o número de fotos tem de ser igual
ao de pontos de foto do plano, e o drone só pára nos cantos das faixas:
é essa verificação que retira o aviso de preflight da foto sem paragem.

## 5. Matriz de compatibilidade (a preencher)

| Aeronave | Payload | Pilot 2 | Firmware | KMZ aceite | Enums (drone/payload) | Alturas relativas | Grupos de disparo | Blocos | Observações |
|---|---|---|---|---|---|---|---|---|---|
| M3E | Wide RGB | 9.2.0.26 | 02.01.0322 | sim (2026-09) | 77/66 | | foto por waypoint dispara, mas pára em cada ponto | | 1.º voo: sem `distance`/`duration` no waylines, o comando mostrou 100 % e 00:00 a meio (corrigido) |
| M4T | grande-angular | (a registar) | (a registar) | sim (2026-10) | 99/1/89 | | disparo por distância com `actionGroupMode` `parallel`: fotos **só nos waypoints** (cantos das faixas). Corrigido para `sequence`; por voar | | 2.º voo real; enums do M4T confirmados num comando real |
| M4T | térmica (IR) | | | por importar | 99/1/89 | | | | por voar: os enums são os da grande-angular (aceites em 2026-10), mas a lente `ir` (`imageFormat` e `payloadLensIndex`) nunca foi importada; falta confirmar que as fotos saem da térmica (`ImageSource` `InfraredCamera`) |
| M300 RTK | Mapper+ | | | por importar | 60/65535/0 | | | | por importar e voar: enums tirados de ficheiros escritos pelo Pilot 2 (§5.1), fora da tabela de suporte do Cloud API; procedimento e alternativa em §5.4, suporte em §5.2, namespace em §5.3 |
| M300 RTK | P1 | | | por importar | 60/50/1 | | | | por importar e voar: como o Mapper+ (§5.4) |

### 5.1 O que os ficheiros do comando já provam

Levantamento de 81 KMZ WPML exportados pelo DJI Pilot 2 num M300 RTK
entre 2023-07 e 2026-07 (arquivo do LNEG). São ficheiros **escritos pelo
comando**, não importados a partir desta aplicação: provam o que o
Pilot 2 escreve, não o que aceita. A coluna «KMZ aceite» da matriz acima
continua por preencher e só um voo a fecha.

| Campo | Pilot 2 real (81 KMZ) | O que exportamos | |
|---|---|---|---|
| `droneEnumValue` | 60/0 (×81) | 60/0 | igual |
| `payloadEnumValue` PSDK | 65535/0 (×66) | 65535/0 | corrigido a partir daqui |
| `payloadEnumValue` P1 | 50/1 (×15) | 50/1 | corrigido a partir daqui |
| `waypointHeadingMode` | followWayline (6447/6447) | followWayline | igual |
| `heightMode` | relativeToStartPoint (EGM96) | relativeToStartPoint | subconjunto |
| `templateType` | mapping2d (×81) | waypoint | por desenho |
| `xmlns:wpml` | 1.0.3 (×81) | 1.0.2 por omissão; 1.0.3 ou 1.0.6 à escolha | difere, ver §11 dos métodos e §5.3 |
| `finishAction` | goHome (×80), noAction (×1) | goHome por omissão; escolha no painel | igual |
| `distance` / `duration` (waylines) | escritos (×81) | escritos | corrigido a partir daqui |

Duas verificações independentes do motor saíram do mesmo corpus, e estão
aplicadas no código:

- **Geodesia**: somando a rota de cada missão com a mesma função do motor
  e comparando com o `wpml:distance` do ficheiro, o desvio mediano é
  0,00 % em rotas de 859 m a 36,9 km e de 12 a 372 waypoints.
- **Comprimento 3D e custo de viragem**: ver §16 dos métodos. O
  desvio residual só aparecia nas missões com modelo de terreno
  embarcado, e era a componente vertical que faltava somar.

Nove missões do corpus são oblíquas (`smartObliqueEnable`), com 13 a
110 s por faixa de sobrecusto de rotação de gimbal. **Não é o mesmo
regime das nossas missões oblíquas**: o Pilot 2 roda o gimbal a cada
ponto de disparo, enquanto a nossa exportação fixa o gimbal uma vez no
waypoint 0 (mais um marcador quando a dupla grelha leva passagem nadir).
Por isso não há aviso de preflight para gimbal oblíquo — seria um falso
alarme; fica registado em §16 dos métodos como limite conhecido, e
importar uma missão de oblíqua inteligente do comando dará sempre um
tempo muito abaixo do real.

### 5.2 Posição do payload no M300 (por fazer)

A exportação escreve a posição escolhida em «Posição do payload» (0
inferior esquerdo, 1 inferior direito, 2 superior; METODOS §11) no
`payloadInfo` e em cada acção de câmara e de gimbal dos dois ficheiros.
Falta saber, e registar aqui:

1. Que `payloadPositionIndex` escrevem os 81 KMZ do M300 (§5.1), por
   payload (P1, PSDK), e se algum é diferente de 0 — o levantamento do
   corpus registou os enums, não a posição.
2. Em que suporte estão montados, de facto, a P1 e o Mapper+ do LNEG.
3. Exportar uma missão M300 com a posição do suporte real e outra com uma
   posição diferente de 0 (o mesmo plano), importar as duas no Pilot 2 e
   registar se abrem, se o editor mostra o payload certo e, em voo ou em
   simulação, se o gimbal e as fotos vão para o payload montado.

Até lá a posição 0 é a única escrita por todas as versões anteriores, e
nenhuma posição diferente de 0 foi importada num comando.

### 5.3 Versão do WPML no M300 e no M4T (por fazer)

A exportação declara `wpmz/1.0.2` por omissão (a da especificação; aceite
no M3E em 2026-09 e no M4T em 2026-10); os 81 KMZ do M300 escritos pelo
Pilot 2 declaram `1.0.3`, e os ficheiros reais do Matrice 4 `1.0.6`.
«Versão do WPML», ao lado das acções de segurança, muda só o namespace dos
dois ficheiros (os elementos ficam os da 1.0.2). Procedimento, no M300 RTK
e depois no M4T:

1. Exportar dois KMZ do mesmo plano, iguais salvo a versão: um com 1.0.2
   e outro com 1.0.3 (no M4T, também um com 1.0.6). Confirmar, abrindo os
   dois, que só a linha do `xmlns:wpml` difere.
2. Importar os dois no Pilot 2. Registar, para cada um: aceite ou
   recusado, os avisos que o comando mostrar, se a missão abre no editor
   e se voa (ou, sem voo, se o editor mostra os waypoints, as alturas e as
   acções).
3. Registar se o firmware actual exige algum elemento que só a 1.0.3 (ou
   a 1.0.6) tenha.
4. Registar as versões do Pilot 2 e do firmware da aeronave e do comando.

Resultado: por registar. Até lá a 1.0.2 continua a de omissão em todas as
aeronaves.

### 5.4 P1 e Mapper+ no M300: enums fora da tabela do Cloud API (por fazer)

**A limitação.** A página de suporte de produtos do Cloud API da DJI
(versão viva, 2026-11) lista para o M300 RTK só os payloads
H20/H20T/H20N/H30/H30T e diz «Can't support third-party payload now»; a
tabela de câmaras não tem a Zenmuse P1 nem nenhum payload PSDK. Os enums
que exportamos — P1 `50/1`, Mapper+ `65535/0` — vêm dos 81 KMZ escritos
pelo Pilot 2 neste M300 (§5.1): provam o que o comando **escreve**, não
que **aceite importar** um KMZ com eles, nem que reconheça o payload. Nenhum
KMZ desta aplicação com a P1 ou o Mapper+ foi ainda importado num comando;
o preflight di-lo nessas duas combinações. Há ainda um gerador de campo
público (M300 e M350 com a P1, só `template.kml`) que escreve `50/0` com o
namespace `wpmz/1.0.4`, o que não bate com os `50/1` dos 81 ficheiros; o
ficheiro não diz se o comando o aceitou.

**Procedimento**, no M300 RTK do LNEG, com o payload montado:

1. Exportar da aplicação o mesmo plano (área pequena, sem seguimento de
   terreno) com a P1 e com o Mapper+, cada um com a «Posição do payload» do
   suporte onde está montado (§5.2) e a versão do WPML de omissão.
2. Importar cada KMZ no Pilot 2 e registar: aceite ou recusado (com o texto
   do aviso), se a missão abre no editor, se o editor mostra o payload certo
   e, em voo ou em simulação, se as acções vão para o payload montado (a P1
   fotografa; o Mapper+ não recebe acções de câmara).
3. No mesmo comando, criar no Pilot 2 uma missão para o mesmo payload e
   exportá-la; comparar com o nosso KMZ os `payloadEnumValue` e
   `payloadSubEnumValue`, o `payloadPositionIndex`, o `xmlns:wpml` e o
   `payloadParam` do template (e o que mais um só dos dois tiver).
4. Registar as versões do Pilot 2, do firmware da aeronave e do comando e,
   no Mapper+, do firmware do payload.

**Alternativa, se o comando recusar o ficheiro ou não reconhecer o
payload.** Uma mudança de cada vez, pela ordem abaixo, registando cada
tentativa na tabela; nenhuma exige mexer no código.

| # | Tentativa | Evidência | Como, na interface |
|---|---|---|---|
| 1 | namespace `1.0.3` | os 81 KMZ do Pilot 2 neste M300 declaram 1.0.3 (§5.1, §5.3) | «Versão do WPML», ao lado das acções de segurança |
| 2 | o suporte real, se o payload não for reconhecido | o `payloadPositionIndex` endereça o payload em cada acção (§5.2) | «Posição do payload», no cartão 1 |
| 3 | P1 com `50/0` | o gerador de campo público acima; era o valor das versões antigas da aplicação | payload «Personalizado», sensor câmara com a óptica da P1 (35,9 × 24,0 mm, 35 mm, 8192 px) e, na gaveta do cartão 1, «Enums WPML (avançado)» `payloadEnumValue` 50 |
| 4 | Mapper+ com `65534/0` | «PSDK Payload Device» na tabela do `payloadEnumValue` do clone de 2024 da documentação (`dji-sdk/cloud-api-doc`); a página viva remete para a tabela de câmaras do suporte de produtos, que não o lista (nem o dicionário regenerado em 2026-11) | payload «Personalizado», sensor LiDAR com FOV 70,4°, `payloadEnumValue` 65534 |
| 5 | planear no comando | o Pilot 2 escreve os enums que ele próprio reconhece | «Exportar KML da área» (ou o ZIP dos KML por bloco) e criar a missão de mapeamento no Pilot 2 |

O que a interface deixa e não deixa fazer:

- O `payloadEnumValue` só se edita com o payload «Personalizado»;
  os da P1 e do Mapper+ do catálogo são fixos. O `droneEnumValue` só se
  edita com a aeronave «Personalizada»; no M300 fica o 60.
- O `payloadSubEnumValue` não se edita: o payload personalizado escreve
  sempre 0. Chega para as tentativas 3 e 4 (`50/0`, `65534/0`); um
  sub-enum diferente de 0 com outro enum não é alcançável sem código, e
  nenhum ficheiro real ou página da DJI o sugere.
- Com o payload personalizado perde-se o que o perfil do catálogo traz: na
  P1, o pitch até −120° (o personalizado recorta a [−90°, 30°]); no
  Mapper+, a densidade de pontos (PRR) e o aviso do tecto de 100 m acima do
  solo — confira-os à mão. O sensor e os enums ficam no projecto.
- O namespace `1.0.4` do gerador de campo não está entre as versões da
  lista (1.0.2, 1.0.3, 1.0.6); experimentá-lo exige código.
- A tentativa 5 perde o que o planeamento da aplicação faz e o Pilot 2 não
  (seguimento de terreno pela rota, disparo suspenso nas ligações, blocos
  com base); é o recurso para voar no dia, não a correcção.

| Payload | Tentativa | Pilot 2 | Firmware | Aceite | Payload reconhecido | Observações |
|---|---|---|---|---|---|---|
| P1 | `50/1`, 1.0.2 (a exportação) | | | | | por registar |
| Mapper+ | `65535/0`, 1.0.2 (a exportação) | | | | | por registar |

Resultado: por registar. Se uma alternativa for a aceite, os enums do
catálogo (`src/data/drones.js`) mudam num commit à parte, com esta tabela
como evidência.

### 5.5 Matrice 400, Zenmuse L3 e magnetómetro (por fazer)

**O que está provado.** O KMZ do magnetómetro no M300 RTK reproduz a forma
de um ficheiro que voou (UgCS 5.11, Dezembro de 2026): M300 RTK (60/0) com
a Zenmuse H20 (42/0) na posição 0, nenhuma acção, `coordinateTurn` com
`useStraightLine` a 1 nos waypoints do meio e paragem só nos extremos. As
diferenças face a esse ficheiro: o namespace (1.0.2 em vez de 1.0.0), a
linha exportada já prolongada, com dois waypoints por linha em vez de
quatro, e os elementos próprios desta aplicação (`distance`, `duration`,
acções de segurança). Nenhum KMZ **desta aplicação** com o magnetómetro
voou ainda.

**O que falta.** Para cada linha, importar o KMZ no comando e registar:

| Par | O que o KMZ declara | Pilot 2 | Firmware | Abre | Carrega para a aeronave | Voou | Observações |
|---|---|---|---|---|---|---|---|
| M300 RTK + R3 | 60/0, H20 `42/0`, 1.0.2 | | | | | | por registar |
| M400 + R3 | 103/0, H30 `82/0`, 1.0.6 | | | | | | por registar; o M400 não aceita a série H20 |
| M400 + P1 | 103/0, P1 `50/1`, 1.0.6; focagem no primeiro ponto, sem correcção da distorção | | | | | | por registar; os enums são os de três rotas do Pilot 2 e a focagem a de uma delas (#74) |
| Oblíqua inteligente: M300 RTK + P1, M400 + P1 e M4T | template `mapping2d` com `smartObliqueEnable` 1 (METODOS §11.5) | | | | | | por registar; ver se o Pilot 2 refaz as linhas e se a câmara roda, e comparar o tempo com o da aplicação |
| M400 + L3 | 103/0, L3 `117/1`, 1.0.6; 350 kHz, 16 retornos, não repetitivo, 100 MP | | | | | | por registar; também com as outras taxas, retornos, varrimentos e fotos, e sem calibração do IMU (#150) |

**Zenmuse L3.** A exportação reproduz uma rota de área escrita pelo Pilot 2
no Matrice 400 com a L3 (Dezembro de 2026, WPML 1.0.6; METODOS §11.4). O
que está verificado sem aeronave: os enums, o `payloadParam`, o grupo de
arranque e cada grupo de acções das linhas têm a ordem e os parâmetros dos
do ficheiro (comparação feita sobre um KMZ gerado; a impressão digital
fica num teste unitário, sem as coordenadas); cada voo de uma missão
dividida começa e acaba a gravação; com seguimento de terreno, os
marcadores ficam nos pontos do plano. Sobre os waypoints do ficheiro, o
comprimento coincide (7309,3 m) e o tempo do modelo fica 2,5 % abaixo do
do Pilot 2 (1349,6 s contra 1384,8 s), com a calibração do IMU estimada e
não medida. O que difere: o modelo é `waypoint` e não `mapping2d`, sem a
linha de optimização de elevação nem a margem. Falta importar o KMZ no
comando, confirmar que a L3 grava com as definições declaradas e voar.

**Comparação com 24 rotas do Pilot 2 (22/12/2026, #74, #150).** Cada missão
foi refeita na aplicação com o polígono e as definições do ficheiro. O
`payloadParam` da L3 é igual nos 21 ficheiros. O da P1 segue o do ficheiro
que foca no primeiro ponto; os outros dois não mandam focar. Os grupos de
acções da L3 têm a ordem, os índices e os parâmetros do ficheiro, e o
intervalo das fotos difere menos de 0,01 s. Correcção (#156): em dois dos
ficheiros, com linhas de 256 a 665 s num só troço, o Pilot 2 escreve 132
calibrações do IMU, 130 delas a meio das linhas, que a aplicação não escrevia
e que a comparação não viu; passou a escrevê-las. O limite de tempo foi
deduzido desses ficheiros. A comparação não cobre a dupla
grelha, que nenhum ficheiro tem. O tempo fica
a 12 % ou menos do do Pilot 2 nas rotas à altura da descolagem ou com
seguimento em tempo real, e abaixo dele (129 contra 168 min) nas de
seguimento por modelo com muitos vértices, onde o Pilot 2 pára em cada um e
a aplicação não. Os ficheiros não estão no repositório.

No M400 o comando pode recusar a missão se a câmara declarada não for a
montada; o R3 voa nos pés da aeronave com o suporte do gimbal vazio. Se a
H30 não for aceite, a alternativa a tentar é a câmara que o Pilot 2
escrever num ficheiro de referência sem payload.

**Modelo de tempo.** Os 41 s por mudança de linha e o tempo de cada voo
fora das linhas saíram de um só levantamento (10 m/s, linhas a 50 m, 18
mudanças de linha entre 40 e 43 s, 6 a 7 min por voo fora das linhas). A
repartição desse tempo em descolagem e aterragem (3,5 min), trânsito e
tempo no chão (2 min) não foi medida parcela a parcela: o trânsito vem da
distância e o resto por diferença. O total que o modelo dá para esse voo
coincide com o medido por construção: é coerência, não validação. A validar com um levantamento a
outra velocidade e a outro espaçamento.

**Desenho do levantamento.** As linhas de controlo e a sobreposição entre
voos estão verificadas na geometria (testes
unitários e E2E: perpendiculares, centradas, repetidas nos voos certos,
KMZ conformes), não no resultado: nenhum levantamento com elas foi voado
nem nivelado. Os 5 a 10 espaçamentos e a uma a duas linhas de
sobreposição são regras práticas por testar com dados. O tempo das
ligações compridas (entre linhas afastadas) é uma estimativa
por excesso, sem medição.

**Velocidade.** O sensor fixo ao trem só voou a 10 m/s. O catálogo deixa
escolher até 15 m/s; acima de 10 m/s o preflight avisa que nem a montagem
nem o modelo de tempo foram confirmados (#87). O M300 RTK voou a 15 m/s
com LiDAR, não com o magnetómetro; a velocidade máxima do Matrice 400 em
missão está por confirmar.

**Zonas a não sobrevoar.** Verificadas na geometria: nos testes unitários
(18 combinações de forma, rumo e divisão) nenhum troço da rota cruza a
zona e a rota fica à distância pedida; no E2E, o KMZ exportado não tem
nenhum troço sobre a zona. Não foram voadas: está por confirmar que a
aeronave segue o contorno sem parar e com que raio corta os seus cantos. O trânsito
entre a base e a rota (#279) está no mesmo caso: verificado na geometria e no KMZ, por voar.
As zonas fora da área, ou a atravessar o contorno (#279), também: em nove divisões e modos de
cobertura, com a zona em cinco sítios, e em casos ao acaso, a rota inteira, da base à base, fica
à distância pedida ou a exportação fica bloqueada; no E2E mede-se nos KMZ. Nenhuma foi voada.
A distância é à rota planeada, não à trajectória voada.

**Distância entre waypoints (#283).** A regra dos 2 m vem da página da DJI, e nenhum voo
desta aplicação a pôs à prova: não se sabe o que cada aeronave faz a dois pontos mais
perto. A aplicação mede-a em 3D. Numa fachada, a passagem seguinte começa na vertical da
anterior, com 0 m entre os dois pontos em planta: no primeiro voo de fachada com
várias passagens, confirmar que a aeronave não salta esse ponto e que a primeira foto de
cada passagem existe.

**Desenho e edição no mapa.** As medidas escritas, a prisão do cursor, as zonas desenhadas, as
pegas de mover e rodar e as áreas de toque maiores foram verificadas nos testes automáticos, num
browser de secretária, com o toque simulado. Está por fazer num tablet ou telemóvel real, com
luvas, e com um leitor de ecrã (QA_MANUAL, secção 21).

**Voo de calibração.** A geometria (oito lados, dois em cada rumo das linhas e do controlo,
sem pontos repetidos nem inversões), a altura e a posição no primeiro voo
estão verificadas nos testes; o KMZ passa o validador. Não foi voado: está
por confirmar que o comando aceita o salto de altura entre o oito e a
primeira linha, e que os dados servem para a compensação.

### 5.6 M400 com P1 e L3: o que só o Pilot 2 e um voo decidem (por fazer)

Nada disto se confirma no computador. Marcar com a data, a versão do Pilot 2 e o firmware,
e o que se viu quando não bater certo.

**Ao importar no comando** (sem voar)

- [ ] M400 + P1: `103/0` + `50/1`, namespace 1.0.6. Abre, sem aviso, e reconhece a P1.
- [ ] M400 + L3: `103/0` + `117/1`, namespace 1.0.6. Abre, sem aviso, e reconhece a L3.
- [ ] P1 com a lente de 24 e com a de 50 mm montada: o ficheiro é o mesmo da de 35 mm. Ver se o Pilot 2
      a aceita, e que `payloadSubEnumValue` escreve ele próprio numa rota gravada com cada lente
      (temos 50/1, sem saber com que lente).
- [ ] L3: 4, 8 e 16 retornos, 1000 e 2000 kHz e o varrimento `repetitivePro` ficam como no plano depois de
      importar. Um KMZ por combinação; reexportar do Pilot 2 e comparar o `payloadParam`.
- [ ] P1: o formato da imagem que o Pilot 2 assume, porque o ficheiro não leva `imageFormat`.
- [ ] Correcção da distorção (dewarping) desligada na P1.
- [ ] Número de waypoints: um ficheiro com mais de 2 000 e um com mais de 10 000 abrem, e em quanto
      tempo. A aplicação avisa a partir de 2 000 e só recusa acima de 65 536, o limite da especificação.
- [ ] Magnetómetro: a rota declarada com a H30 (`82/0`) abre e carrega-se sem H30 montada.

**A voar, com a P1**

- [ ] Gimbal a −90° desde a primeira linha.
- [ ] O foco no arranque corre antes da primeira foto, e as primeiras fotos estão nítidas.
- [ ] Disparo por distância: número de fotos contra o do plano; se dispara nas viragens curtas; numa
      encosta com seguimento de terreno, se o passo se mede em 3D (o que a contagem supõe) ou em planta.
- [ ] Disparo por tempo: o mesmo número, e o que faz nas viragens.
- [ ] Foto por waypoint sem parar: uma foto por ponto, sem falhas.
- [ ] Um voo à velocidade que a aplicação baixou (0,7 s por foto): o número de fotos contra o do plano, e se
      falta alguma.
- [ ] Dupla grelha: o gimbal muda de inclinação entre as grelhas, e em que ponto.

**A voar, com a L3**

- [ ] Calibração do IMU nas duas pontas de cada linha, e gravação em pausa nas viragens.
- [ ] Sem calibração do IMU: grava de seguida, sem parar nos waypoints, e só nas linhas (com uma zona «Não
      sobrevoar» entre a base e a área, a ida e a volta não se gravam).

**Com as duas**

- [ ] Seguimento de terreno: a altura sobre o solo nos logs, contra o intervalo do relatório.
- [ ] Tempo útil real das TB100 com a P1 e com a L3, para o equipamento da Configuração.

## 6. Round-trip semântico

Exportar da aplicação → importar no Pilot 2 → exportar do comando (ou
copiar o KMZ guardado) → importar de volta na aplicação. Aceitação: os
waypoints coincidem a menos de 0,5 m, a altitude e a velocidade a menos
de 0,1, e o número de waypoints é igual. A importação está em
`src/utils/importWpml.js`; a comparação faz-se com a ferramenta
planeado-vs-medido sobre o projecto reimportado, ou à mão sobre o KML.

**Rumos e gimbal na reedição (por fazer no comando).** O `template.kml`
leva os mesmos rumos e grupos de acções do `waylines.wpml` (METODOS §11;
fixado nos testes, nunca verificado num comando). Num KMZ de fachada e
noutro de órbita: (1) abrir no editor do Pilot 2 e registar, por waypoint,
o modo de rumo e o ângulo mostrados, e o pitch do gimbal (o template usa
`gimbalPitchMode` `manual` e o pitch vai nos `gimbalRotate`: o campo de
pitch do ponto pode ficar vazio); (2) gravar sem alterar, exportar do
comando e comparar o `waylines.wpml` com o original (rumos, `gimbalRotate`,
`takePhoto`, `startRecord`/`stopRecord`); (3) repetir depois de uma edição
nula (mover um ponto e voltar a pô-lo). Aceitação: os rumos e as acções de
cada waypoint coincidem com o original.

## 7. Resultados

Por preencher com os voos de Setembro de 2026: `docs/validacao/RELATORIO.md`
gerado pelo comando da secção 3, a matriz da secção 5 e os valores
calibrados (tempo de viragem, autonomia por combinação, velocidade em
faixa) com o commit que os aplicou.

## 7.1 Conformidade automática com a especificação

Desde Outubro de 2026, `npm run test:unit` valida cada ficheiro gerado
contra o dicionário da especificação (`tests/spec/wpml-spec.json`; ver
METODOS §11.2): o que a app escreve fora das tabelas da DJI está na lista
de excepções do validador com a prova respectiva. A matriz da secção 5
continua a ser a única prova de que o comando aceita e voa o ficheiro.

Desde Novembro de 2026 o dicionário vem das páginas vivas da documentação
(template-kml e waylines-wpml actualizadas a 2026-12-10, common-element a 2026-11-05;
suporte de produtos a 2026-12-01), já com o Matrice 4; até aí vinha do
clone `dji-sdk/cloud-api-doc`, parado em 2024-11. As referências abaixo são
à página viva, por secção (a âncora do URL) e linha do Markdown convertido
que o dicionário guarda (`line`, `anchor`).

**Divergências conhecidas face à documentação de 2026-11-05.** A matriz de
302 casos (todos os modos em cada aeronave e payload, a posição do payload
1 e 2, o namespace 1.0.3 e 1.0.6, e desde Dezembro de 2026 a área com o
magnetómetro no M300 RTK e no Matrice 400) passa com estas excepções, e só com elas
(o teste falha também se uma excepção deixar de ser usada):

| Categoria | Elemento | O que a app escreve | O que a documentação viva diz | Prova / estado |
|---|---|---|---|---|
| (i) aberta | `Placemark/useStraightLine` e `Folder/globalUseStraightLine` no M300 RTK | escritos em todos os waypoints (M3 da revisão: no M300 só passam sem parar os pontos colineares) | «Product Support» sem o M300 RTK (waylines-wpml `#waypoint-info-placemark`, template-kml `#waypoint-info-parent-element-placemark` e `#waypoint-flight-template-element-parent-element-folder`) | sem ficheiro real nem voo do M300; o teste conta-as (2) até alguém decidir: deixar de as escrever no M300 ou trazer a prova |
| (i) aberta | Matrice 400 (103/0), todos os elementos | os mesmos elementos do M300 RTK | o M400 está na tabela de aeronaves do suporte de produtos, mas nenhuma coluna «Product Support» das páginas dos elementos o nomeia (template-kml, waylines-wpml e common-element de 2026-11-05) | sem ficheiro do Pilot 2 nem voo; uma excepção por aeronave (`ALLOW.aircraft`), que suspende a verificação de suporte elemento a elemento para o modelo; sai quando a DJI documentar o M400 ou houver ficheiros reais |
| (ii) | `payloadEnumValue` 50 (P1, e o payload próprio por omissão) e 65535 (Mapper+) | 50/1 e 65535/0 | tabela de câmaras do suporte de produtos sem a P1 nem payloads PSDK; «Can't support third-party payload now» | 15 e 66 KMZ reais do Pilot 2 no M300 (§5.1); importação por confirmar (§5.4) |
| (ii) | `imageFormat` `visable` (M4T) | `visable` | EN `#wpml-payloadparam`: `visible`; CN e o `payloadLensIndex` (EN e CN): `visable` | ficheiros reais do Pilot 2 no M4E e no M4T |
| (ii) | `fileSuffix` em `takePhoto` e `startRecord` | omitido | obrigatório (`#takephoto`, `#startrecord`); no `takePhoto` a página viva acrescenta o M4E/M4T | voos do M3E e do M4T; os ficheiros reais do Pilot 2 no M4E e no M4T também o omitem |
| (ii) | `globalShootHeight`, `surfaceFollowModeEnable` no template waypoint | omitidos | obrigatórios na tabela do `waylineCoordinateSysParam` | só os templates de mapeamento os usam; voos do M3E e do M4T |
| (ii) | namespace `wpmz/1.0.3` e `1.0.6` | opção do projecto | os exemplos (EN e CN) declaram 1.0.2 | 81 KMZ do M300 (1.0.3), ficheiros reais do Matrice 4 (1.0.6); por voar (§5.3) |
| (ii) | `payloadSubEnumValue`, `waypointHeadingAngleEnable` (waylines), `Folder/distance`, `Folder/duration`, `Folder/name` | escritos | não documentados | 81 KMZ reais; voo M3E de 2026-09 (`distance`/`duration`); KML 2.2 (`name`) |
| (iii) | `imageFormat` | — | EN diz `visible`, CN diz `visable` | erro da documentação |
| (iii) | `useStraightLine` (template) | — | EN: M30, M3E, M3D, M4D, M4E/M4T, M5TD; CN: M300 RTK, M350 RTK, M30, M3E, M3D, M4D (sem M4E/M4T) | EN e CN discordam |
| (iii) | colunas de suporte | — | «M3D/M3TD，M4D/M4TD» com a vírgula chinesa; «M3E/M3T» sem o M3M em algumas acções | o gerador separa nas duas vírgulas |
| (iii) | `quickOrthoMappingPitch`, `megaphoneOperateLoop` | — | a unidade «°» na coluna do tipo; «是» no nome inglês | erros de edição da página |

As excepções que o clone de 2024 obrigava e a página viva dispensa saíram:
`droneEnumValue` 99 e o subtipo 1 (o M4T está na tabela de aeronaves),
`payloadEnumValue` 89 (a câmara do M4T está na tabela de câmaras), a lente
por acção (`payloadLensIndex`) no M4T (a coluna de suporte lista o
M4E/M4T; antes o M4 validava-se como a classe M3E) e as do M350 RTK (que a
app não tem); entrou a do namespace (1.0.3 e 1.0.6), que o validador passou
a verificar. A lista `ALLOW` passa de 38 para 33 excepções (mais a do
amortecimento 0 nos modos de paragem, que o exemplo da DJI escreve), todas
usadas pela matriz ou pelos dourados; 2 abertas. Em Dezembro de 2026 entra
a do Matrice 400 (35 excepções com a do amortecimento, 3 abertas).

O magnetómetro acrescenta uma prova de campo à divergência do
`useStraightLine` no M300 RTK: o KMZ que voou com o MagDrone R3 (UgCS
5.11, namespace 1.0.0, 132 waypoints) escreve `useStraightLine` a 1 em
129 waypoints com `coordinateTurn`, e a aeronave executou a rota. Prova
que o M300 aceita o elemento com esse modo de viragem; não o prova com o
modo de passagem contínua que a aplicação usa com câmara, e por isso a
divergência continua aberta.

Elementos novos de Outubro de 2026, confrontados com a documentação WPML
da DJI (página viva, através do dicionário) e ainda **por confirmar em
voo**:

| Elemento | O que a app escreve | Documentação DJI | Por confirmar no comando |
|---|---|---|---|
| `hover` / `hoverTime` | espera antes do disparo na face e nos pontos de inspecção, depois do `gimbalRotate` | common-element `#hover` (l. 177; l. 178 no clone): `hoverTime` float > 0 s, obrigatório, todas as aeronaves, M4E/M4T incluído; sem exemplo (excepção de ordem com a prova) | que a aeronave pára o tempo escrito antes da foto |
| `waypointHeadingMode` `smoothTransition` com o mesmo ângulo em todos os waypoints | rumo fixo na grelha da área | common-element `#wpml-waypointheadingparam-wpml-globalwaypointheadingparam` (l. 43): enum com `fixed` e `smoothTransition`; o ângulo só é obrigatório em `smoothTransition` | que o rumo se mantém nas viragens entre faixas e na passagem por grupos de disparo |
| `takeOffSecurityHeight` escrito pelo piloto | 1,2 a 1500 m | template-kml l. 158, waylines-wpml l. 128 (`#mission-information-parent-element-wpml-missionconfig`): [1,2; 1500] m | que o comando aceita valores diferentes de 30 m |
| `globalRTHHeight` escrito pelo piloto | 20 a 1500 m (recorte da app; a fronteira recusa fora de [2, 1500]) | páginas vivas de template-kml e waylines-wpml (2026-11), EN e CN: [2, 1500] m (o clone de 2024 não dava intervalo) | que o comando usa o valor do ficheiro e o seu próprio limite |
| lente do M4T: `imageFormat` e `payloadLensIndex` `visable` (grande-angular) e `ir` (térmica) | o mesmo valor no `payloadParam` do template e em cada `takePhoto`/`startRecord` dos dois ficheiros | página viva do common-element (2026-11): `payloadLensIndex` lista `visable`, «M4D/M4TD only supports visable and ir»; a tabela do `imageFormat` diz `visible`, mas os ficheiros reais do Matrice 4 escritos pelo Pilot 2 (M4E e M4T) escrevem `visable` nos dois campos. O voo de Outubro foi anterior à lente por acção (B2) e não prova o valor | que a grande-angular sai só com `_V` e a térmica só com `_T` (contar os dois sufixos em cada voo); que `visable` com o zoom no máximo não fotografa com a tele |
| `actionTriggerParam` com segundos escritos | intervalo manual em «Tempo» | common-element `#wpml-actiontrigger` (l. 78): float > 0, «s or m» | que o disparo por tempo segue o valor (contar fotos) |
| vários KMZ por corredor | corredor partido em voos | sem elemento próprio (`mappingStrip/cuttingDistance` é do mapeamento) | que cada KMZ do ZIP se importa e voa como um corredor normal |
| `gimbalEvenlyRotate` com gatilho `betweenAdjacentPoints` | vídeo da órbita: um grupo por troço (`i`–`i+1`), ao ângulo do ponto seguinte | common-element `#wpml-actiontrigger`, `#wpml-action` e `#gimbalevenlyrotate` (l. 77, 85 e 157–164): «The trigger must be betweenAdjacentPoints»; M300/M350, M30, M3E/M3T/M3M, M3D e, na página viva, M4D/M4TD, M4E/M4T e M5TD (o clone de 2024 não tinha o M4) | que o gimbal roda sem degraus durante a gravação, também no M4T |
| vários `gimbalRotate` + `takePhoto` no mesmo grupo | várias inclinações com paragem (órbita e face) | common-element.md: grupo em `sequence`, acções executadas por ordem | que cada foto sai com a sua inclinação e com a aeronave parada |

## 8. Ensaio a seco

`node tools/ensaio-seco.mjs` gera, para R1 e L1, um voo sintético a partir
do próprio plano (fotos ao longo das faixas, nuvem LAS com densidade
conhecida, registo de voo), corre a medição e a avaliação, e escreve
`docs/validacao/ensaio-seco.md`. Serve para provar que a cadeia inteira
funciona e que um plano voado exactamente como previsto passa nos
critérios; **não é validação**, porque os dados são sintéticos.

## 9. Matriz de missões

As missões de referência são quatro; a matriz (`tools/matriz-missoes/`)
planeia 49 972 combinações de aeronave, payload, modo, divisão, forma,
opções, ângulo, bases, alcance visual e relevo com o motor da aplicação,
exporta e valida os KMZ e verifica as garantias do planeador: o tempo de voo
e a bateria, o tamanho do voo e o alcance visual, a cobertura da área, a
distância entre waypoints, as zonas a não sobrevoar, a folga ao solo, o voo
dentro do seu bloco. `npm run matriz:check` corre um subconjunto fixo de 740
e compara as contagens por classe de achado com
`docs/validacao/matriz-missoes/esperado.json`; `npm run matriz:update-golden`
regenera o ficheiro, e o diff é a prova do que mudou no motor, como no
`esperado.json` das missões. `npm run matriz` corre todas. Não é validação de
campo: prova que o plano e o ficheiro são coerentes, não que a aeronave os voa.
Ver `tools/matriz-missoes/README.md`.
