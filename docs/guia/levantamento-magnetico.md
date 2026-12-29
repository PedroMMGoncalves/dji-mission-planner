# Levantamento magnético

Este guia cobre o levantamento com o magnetómetro SENSYS MagDrone R3, no Matrice 300 RTK ou no Matrice 400. Faz-se no modo «Geofísica», no menu lateral: ao escolhê-lo, o sensor passa ao R3 e a divisão em voos a «Bateria». Os cartões são os da missão de área, e o percurso comum está em [Missão de área](missao-de-area.md). O magnetómetro não aparece na lista de payloads da «Área». Cada modo guarda a sua aeronave, altura, espaçamento, divisão e seguimento de terreno: ao voltar à «Área» está tudo como o deixou.

**Estado de validação.** Nenhuma missão de magnetómetro exportada pela aplicação foi ainda voada. O ficheiro exportado reproduz a estrutura de uma rota que voou num M300 RTK, planeada noutro programa. As regras das linhas de controlo seguem o programa de processamento, mas não foram testadas em dados reais. No Matrice 400 os valores escritos no ficheiro são hipóteses por confirmar. Faça um voo de teste curto antes do primeiro levantamento.

## O guia «Primeiros passos»

Na «Geofísica», os [«Primeiros passos»](missao-de-area.md#o-guia-primeiros-passos) têm seis passos: área, relevo, objectivo, calibração, base e exportar.

- «Relevo» só fica feito com o «Seguir o terreno» ligado.
- «Objectivo» fica feito quando a altura e o espaçamento em uso servem o objectivo escolhido.
- «Calibração» fica feita com o ponto marcado, ou com o voo de calibração desligado. O guia tem um botão para marcar o ponto e, na lista aberta, «Voar sem calibração», que desliga o voo de calibração. Sem ponto marcado também pode exportar: a missão sai sem esse voo.

## O que o sensor impõe

- **Não há câmara.** O painel deixa de mostrar sobreposições e disparo; fica o espaçamento entre linhas.
- **Seguimento de terreno obrigatório.** Vem ligado; sem «Seguir o terreno», a exportação fica bloqueada. Abaixo de 50 m use um MDS local, que tem as árvores e as linhas eléctricas: o preflight avisa se estiver sobre o relevo global ou sobre um ficheiro marcado como MDT.
- **Linhas e controlo à mesma altura.** Em terreno inclinado a rota sobe com o ponto mais alto à volta, e a altura média fica acima da pedida. O preflight avisa se uma linha e uma linha de controlo se cruzarem a alturas diferentes.
- **Sem paragens nas linhas.** A aeronave faz curvas suaves e só pára no primeiro e no último ponto do voo.
- **Prolongamento das linhas.** O processamento corta o início e o fim de cada linha. O campo «Corte nos extremos» (2 s por omissão), na gaveta do cartão 3, define quanto: a 10 m/s, cada linha prolonga-se 20 m para lá da área em cada extremo.

## 1. Desenhar o levantamento

O cartão 3 tem à vista o objectivo, a altura, o espaçamento, a velocidade, a direcção das linhas, o seguimento de terreno e o voo de calibração. Dois grupos fechados têm o cálculo da altura e do espaçamento e o alinhamento com as estruturas geológicas ou com um lado da área. A gaveta («Linhas de controlo, margem e tempos», no fundo do cartão) tem os ajustes: linhas de controlo, sobreposição, linhas nos dois sentidos, margem, tolerância vertical, corte nos extremos, medidas da calibração e tempos. Fechados, os grupos e o botão da gaveta mostram os valores alterados.

1. Escolha o «Objectivo»: «Mapa», «Derivadas e tilt» ou «Modelação». Cada um pede linhas mais apertadas do que o anterior.
2. Em «Calcular altura e espaçamento», indique a «Fonte mais pequena» que quer detectar, em metros.
3. Carregue em «Aplicar altura e espaçamento», ou escreva os seus valores. A proposta nunca se aplica sozinha. A frase por baixo dos campos diz para que serve o espaçamento; a amarelo, diz porque não serve. O preflight avisa pelos mesmos critérios.
4. Se conhece a direcção das estruturas geológicas, abra «Alinhar com estruturas ou um lado», ligue «Direcção das estruturas conhecida», escreva-a e carregue em «Linhas perpendiculares». As cartas geológicas do LNEG e a carta da anomalia magnética do sul de Portugal estão no controlo de camadas do mapa, para ler essa direcção. Para seguir antes um lado da área, use «Alinhar com um lado», no mesmo grupo.

O espaçamento segue uma regra publicada (Reid, 1980); a altura igual à fonte é regra prática. O objectivo «Mapa» serve uma carta regional: com as linhas mais afastadas do que a fonte, uma fonte isolada pode ficar entre duas. Para a detectar, escolha «Derivadas e tilt» ou «Modelação». Para cobrir mais área com o mesmo tempo, suba a altura e alargue as linhas na mesma proporção: perde o detalhe das fontes mais pequenas.

## 2. Linhas de controlo

As linhas de controlo voam-se na perpendicular às do levantamento e servem para nivelar os dados entre linhas e entre voos. Estão na gaveta do cartão 3, no grupo «Desenho do levantamento».

- «Linhas de controlo a cada» N espaçamentos: 5 por omissão, sem passar de 1000 m; 5 a 10 é a regra prática; 0 desliga-as, e o preflight avisa.
- Numa área que não é rectangular, a aplicação acrescenta troços de controlo próprios nos cantos, onde as linhas curtas seriam cruzadas menos de duas vezes.
- O preflight avisa quando ficam linhas com menos de dois cruzamentos, e diz quantas. Linhas com menos de 100 m úteis ficam de fora do nivelamento e aparecem nesse aviso.

## 3. Dividir em voos

Ao entrar na «Geofísica», o cartão 4 passa para o modo «Bateria». A área é cortada em faixas na perpendicular às linhas, e cada faixa em voos pelo tempo útil. Cada voo é um bloco: o comprimento da faixa ao longo das linhas, e as linhas que cabem numa bateria.

- Em «Bateria» os blocos são rectangulares e do comprimento que cabe na bateria. Em «Blocos» escolhe-se: «Rectangulares» (por omissão) ou «Quadrados». Os rectangulares têm o dobro do comprimento ao longo das linhas e metade da largura, com a mesma área: menos viragens.
- «Comprimento pela bateria» (em «Blocos»): o comprimento sai do tempo útil, arredondado a um múltiplo do intervalo das linhas de controlo. Desligue-o para escrever o seu. O cartão diz o comprimento com que as faixas saíram.
- Os limites das faixas ficam sobre linhas de controlo, e essa linha voa-se nas duas faixas: é ela que liga as faixas no nivelamento. Quando as linhas de controlo que já existem não servem, cada limite leva uma sua. As faixas das pontas podem sair diferentes das do meio.
- Os voos de cada faixa saem parecidos: o último não fica com o que sobra.
- Cada voo cabe no alcance visual da «Configuração», medido do pior ponto da zona de descolagem. Com um alcance curto (500 m), é o tamanho e não a bateria que corta os voos, e saem mais. Um comprimento escrito à mão também não passa do que se vê.

O modo «Linhas inteiras» (em «Outra») continua disponível. Corta a rota no fim de uma linha quando o voo enche o tempo útil, com as linhas inteiras de ponta a ponta. Serve uma área estreita, em que as linhas não afastam a aeronave da base. Não corta pelo alcance visual: se algum voo não couber nele, o cartão e o preflight avisam, e o remédio é «Bateria» ou «Blocos». As duas opções seguintes funcionam nos modos «Bateria», «Blocos» e «Linhas».

- **Troços de controlo por voo.** Cada voo voa, no fim, o troço de cada linha de controlo que cruza as suas linhas. Não é preciso voltar aos blocos já voados.
- «Sobreposição entre voos»: cada voo recomeça pelas últimas linhas do anterior, dentro da mesma faixa. Vem ligada, com uma linha: sem ela, voos lado a lado não têm nada em comum e não se consegue acertar o nível entre eles. O preflight avisa se houver voos soltos, ou faixas sem nada em comum: numa área estreita com as linhas em diagonal, nenhuma linha passa de uma faixa para a outra, e cada voo fica no seu bloco em vez de ir buscar uma linha à faixa vizinha. Uma ou duas linhas é a regra prática, por testar em dados reais.

O modo «Blocos personalizados» (em «Outra») dá os mesmos voos que «Bateria», e deixa escolher a forma e o comprimento dos blocos. Em «Quadrícula» cada voo fica sozinho, sem linhas nem cruzamentos em comum com os outros, e não há como acertar o nível entre eles: a sobreposição não entra, e o preflight avisa.

Um projecto de uma versão anterior dividido por «Bateria» abre com os voos ligados e di-lo. Se já tiver voos feitos, fica com os quadrados em que se voaram; o cartão 4 oferece «Dividir de novo», que os liga mas pode pôr por voar o que já se voou.

## 4. Margem e zonas de exclusão

- «Margem à volta da área», na gaveta do cartão 3, alarga o levantamento para fora do contorno (100 m por omissão). Ligue-a só se a área desenhada ainda não inclui a margem.
- Uma zona de exclusão, desenhada no mapa ou importada, também fora da área ([Zonas de exclusão](missao-de-area.md#zonas-de-exclusão)), parte as linhas. Por omissão é «Não levantar»: o prolongamento de cada troço entra na zona e a aeronave atravessa-a ao ligar dois troços.
- Para um obstáculo ou um sítio onde não pode voar, marque a zona como «Não sobrevoar» no cartão 2. As linhas acabam antes dela, e as ligações e o trânsito de e para a base contornam-na. Descole junto da marca da base: a aeronave vai a direito de onde descola. Fica por levantar à volta da zona uma faixa de 1,3 vezes a distância escolhida mais o prolongamento: 33 m com 10 m de distância a 10 m/s.

## 5. Voo de calibração

Vem ligado. No cartão 3, carregue em «Marcar no mapa» para marcar o centro (Esc cancela); o cartão diz se o ponto já está escolhido. O lado e a altura do oito estão na gaveta, em «Medidas da calibração». É um oito de lados rectos nos rumos das linhas e do controlo, com curvas suaves.

**De onde descola.** Com bases marcadas, é um voo à parte, o primeiro da lista: descola da base mais próxima da figura e volta a ela (`A-1`, com a marca «calibração»). Descole mesmo nessa base, porque as alturas do ficheiro contam do chão de lá. Se a figura não se vir inteira da base, o preflight avisa e propõe «Descolar do ponto de calibração»: o voo passa a `CAL-1`, leva a aeronave ao ponto de calibração e descola lá. O interruptor com o mesmo nome, no cartão 3, desfaz a escolha; por cima dele, uma linha diz de onde o voo descola. Sem bases, a figura vai à cabeça do primeiro voo.

- Faça-o uma vez por dia de campo, e de novo se desmontar o sensor.
- Nos dias a seguir ao primeiro, carregue em «Exportar só o voo de calibração (KMZ)», em «Medidas da calibração», e voe esse ficheiro antes do primeiro voo do dia. Não desligue a calibração a meio da campanha: a divisão em voos e os números das linhas mudam. O ficheiro não sai se faltar relevo debaixo de parte da figura, ou se ela atravessar uma zona a não sobrevoar ou entrar no relevo; com bases, nem se faltar relevo no caminho entre a base e a figura, se ele entrar no relevo ou se não conseguir contornar uma zona. A aplicação diz qual é o caso, e o texto debaixo do botão diz de onde descolar.
- Em «Quadrícula» e sem bases marcadas, a figura não vai na missão: marque uma base, ou exporte-a à parte. O preflight avisa se esse voo tiver problemas de relevo, de zonas, de alcance ou de bateria.
- Com o ponto muito perto da primeira linha, os últimos lados do oito já descem para o levantamento. A 250 m ou mais ficam à altura pedida.
- O ponto é o desta área: ao limpar, desenhar ou importar outra, escolha-o de novo.
- Escolha um ponto onde o campo magnético varie pouco.
- Sem bases, em «Bateria» ou «Blocos», se a figura não couber no alcance visual com a primeira faixa, voa-se primeiro a faixa mais perto do ponto. Se o ponto ficar longe de todas as linhas, a figura faz um voo só seu e o preflight avisa: a aplicação não muda o ponto que marcou. O mesmo acontece se a figura e as linhas não couberem juntas na bateria.
- A altura por omissão é 120 m sobre o terreno e nunca fica abaixo da do levantamento.
- Se a figura ficar em cima de uma zona «Não sobrevoar», a missão não se exporta: mude o ponto de calibração (ou reduza o lado). A figura não contorna zonas.
- Sem ponto marcado, a missão sai sem o voo de calibração: o painel diz isso, e o aviso do preflight tem o botão «Escolher o ponto no mapa».

**Linhas nos dois sentidos.** Este interruptor, no grupo «Desenho do levantamento» da gaveta, faz voar duas linhas também ao contrário no início do primeiro voo das linhas, à altura do levantamento. A diferença entre os dois sentidos é o erro de rumo que a calibração deixou. Custa duas passagens, e o preflight avisa se nenhuma das duas se voar nos dois sentidos no mesmo voo: ligue-o no primeiro dia da campanha ou quando remontar o sensor.

A aplicação não comanda a inclinação da aeronave: as inclinações do oito são só as das curvas.

## 6. Tempo de cada voo

O grupo «Modelo de tempo», na mesma gaveta, tem três valores editáveis.

| Campo | Omissão | Conta para a bateria |
| --- | --- | --- |
| «Mudança de linha» | 41 s | sim |
| «Descolagem e aterragem» | 3,5 min por voo | sim |
| «No chão, por voo» | 2 min | não; só para a duração do dia |

O trânsito entre a base e as linhas é calculado a partir da base marcada. Sem base marcada, a aplicação supõe a base a meio do voo: marque a base real para o tempo ficar certo e para o preflight verificar o caminho até à rota e o regresso à base a meio do voo.

Estes valores vêm de um único levantamento, a 10 m/s com linhas a 50 m. Depois dos primeiros voos, corrija-os com os tempos que medir. A outra velocidade não foram medidos.

O cartão 7 mostra o tempo no ar do voo mais longo contra o tempo útil, com a rota sozinha por baixo.

## 7. Exportar

- «Exportar para o Pilot 2» diz quantos voos saem e dá um KMZ, ou um ZIP com um KMZ por voo quando a missão está dividida.
- «Tabela das linhas (CSV)», no grupo «Modelo de tempo», dá um ficheiro para o programa de processamento: uma entrada por linha, com o voo e o KMZ a que pertence, o tipo (`line`, `control`, `repeat`, `calibration`, `reciprocal`), os extremos da parte útil, o rumo, os comprimentos, a altura média planeada sobre o terreno (`height_agl_m`) e a velocidade, e no fim as alturas mínima, máxima e pedida (`height_min_m`, `height_max_m`, `height_req_m`). Só existe com o seguimento de terreno ligado.

Guarde a tabela junto dos dados de cada dia: é ela que diz ao processamento que linha é qual.

## No campo

A «Checklist de campo» tem um grupo para o magnetómetro, e não mostra os itens da fotografia. O relatório traz o controlo, as linhas repetidas, o voo de calibração (e em que voo vai) e as zonas de exclusão com a distância. O essencial:

- sensor bem fixo ao trem;
- estação base no mesmo ponto, a gravar em hora UTC do primeiro ao último voo;
- não voar com tempestade geomagnética (Kp 5 ou mais);
- «Linhas nos dois sentidos» ligado no primeiro dia da campanha;
- cerca de um minuto pousado a gravar antes e depois de cada voo;
- descolagem do ponto marcado como base.

## O que não está feito

- A velocidade com o R3 montado só foi voada a 10 m/s. A aplicação deixa escolher até 15 m/s, mas nem a montagem nem o modelo de tempo foram confirmados acima de 10 m/s, e o preflight avisa.
- Uma linha muito comprida pode ficar sozinha num voo, sem troços de controlo.
- As zonas a não sobrevoar não foram voadas, o corte em voos não conta o tempo do contorno das ligações (o tempo mostrado e o aviso da bateria contam-no), e um regresso a meio do voo (sinal perdido, bateria baixa) vai a direito, por cima da zona.
