# Missão de área

O painel da esquerda tem sete cartões numerados, pela ordem de trabalho. Só um está aberto de cada vez; um cartão fechado mostra o essencial por baixo do nome.

O «?» ao lado de um campo ou de um título abre a explicação dele. Os avisos, os estados e os valores da missão estão sempre à vista.

## O guia «Primeiros passos»

Com a página vazia, os «Primeiros passos» aparecem por baixo da barra de desenho e levam até ao ficheiro exportado: área, relevo, parâmetros de voo, base e exportar. Quando a área entra, o guia passa a uma linha no canto de cima à direita do mapa, com o passo actual. A seta abre a lista toda.

- Cada visto vem do estado da missão. Se apagar a área, ou mudar a missão depois de a exportar, o visto sai.
- A base é opcional: marque-a com o botão do guia, ou escolha «Seguir sem base» na lista aberta.
- Com bloqueios no preflight, o passo «Exportar» diz quantos são e abre a lista.
- Só conta como exportada a missão inteira. Exportar um só voo, os voos de uma só base ou os KML não dá o visto. A aplicação também não sabe o que exportou antes de fechar a página.
- O ✕ esconde o guia e deixa um botão no mesmo sítio para o reabrir. A escolha fica no aparelho.

Os outros modos têm o mesmo guia, com os seus passos, e o cartão do mapa vazio tem o botão que começa o desenho:

| Modo | Passos |
| --- | --- |
| Face | Pé da face, lado e parâmetros, folga (opcional), descolagem, exportar |
| Órbita | Alvo (POI), altura e geometria, descolagem, exportar |
| Corredor | Eixo e largura, relevo, parâmetros de voo, base (opcional), exportar |
| Circular | Área, relevo, círculos, base (opcional), exportar |

Há três valores por omissão que só quem está no local sabe se servem: o lado do voo da Face, o centro do alvo a 0 m na Órbita e, nas duas, descolar à cota do alvo. O passo diz o valor e fica sem visto até carregar em «Confirmar» (ou, na descolagem, escolher de onde descola). Se redesenhar a geometria ou mudar o valor, volta a pedir. A aplicação deixa exportar sem confirmar: o visto é uma ajuda, não um bloqueio.

A folga da Face só se mede contra um relevo local, que se importa no próprio passo. Se ficar abaixo da «Folga mínima», o passo não se salta e a exportação fica bloqueada.

## 1. «Missão»

Escolha a aeronave e o payload. A escolha decide o que os outros cartões mostram: uma câmara pede sobreposições e disparo, um LiDAR pede a densidade de pontos e, na L3, a taxa de impulsos e a forma de varrimento ([Levantamento LiDAR](levantamento-lidar.md)). O magnetómetro não está nesta lista: escolhe-se pelo modo «Geofísica», no menu lateral ([Levantamento magnético](levantamento-magnetico.md)).

O tempo útil por voo e a distância a que vê a aeronave (VLOS) estão na «Configuração» (a roda dentada do cabeçalho), por aeronave e por tipo de bateria. Acerte-os uma vez com os valores da sua operação: a divisão em voos e os avisos de bateria dependem deles.

Na mesma tabela escreva os «Conjuntos na equipa» e os «Recarregados por dia»: quantos voos a mais faz num dia com os conjuntos que recarrega no local (0 se não recarrega). Com os dois números, a aplicação diz quantos dias a missão leva e que voos ficam em cada um.

### Repetir uma configuração noutra área

«Gravar como modelo» guarda, com um nome, a aeronave, o sensor e a sua afinação, a bateria, os parâmetros de voo, a divisão, o seguimento de terreno e as acções de segurança. «Aplicar modelo» leva essa configuração para a missão aberta. O aviso que aparece tem um botão «Desfazer», e o Ctrl+Z faz o mesmo: um só passo repõe tudo o que estava.

O que é do local não vai no modelo e fica como está: a área, as zonas de exclusão e a distância a elas, as bases, o relevo, os pontos, o nome da missão, o ângulo das linhas, a orientação dos quadrados, o rumo fixo da aeronave, a direcção das estruturas, o ponto de calibração (e a escolha de descolar dele), a altura de regresso e a altura de segurança na descolagem. Depois de aplicar um modelo, confira o ângulo das linhas e o preflight. As duas alturas de segurança dependem dos obstáculos e do relevo: o modelo não as guarda nem as muda, em nenhum modo, mesmo que venha de uma versão que as guardava.

Cada modo mostra os seus modelos: os da «Geofísica» só aparecem nesse modo.

A «Face», a «Órbita», o «Corredor» e o «Circular» têm os mesmos botões, no cartão «Aeronave e sensor». O modelo leva a aeronave, o sensor e a sua afinação, a bateria, as acções de segurança e os parâmetros desse modo. Ficam como estão:

| Modo | O que o modelo não leva | O que conferir depois de o aplicar |
| --- | --- | --- |
| Face | Pé da face, lado do voo, base de descolagem | Altura da face e afastamento |
| Órbita | Ponto de interesse, altura do centro do alvo, base de descolagem | Raio e altura dos níveis |
| Corredor | Eixo, bases, relevo, seguimento de terreno | Seguimento de terreno |
| Circular | Área, azimute das filas, bases, relevo, seguimento de terreno | Seguimento de terreno |

No «Corredor» e no «Circular», a altura e as sobreposições vão no modelo como próprias do modo, mesmo que estivessem a usar as da «Área». Os parâmetros da «Área» não mudam; a aeronave, a bateria e as acções de segurança são de todo o projecto e mudam em todos os modos.

Os modelos ficam neste browser. Para os passar a outro computador, abra «Aplicar modelo» > «Gerir modelos», exporte-os para um ficheiro JSON e importe-o do outro lado. Se a bateria do modelo não existir na «Configuração» desse computador, a aplicação avisa e fica a de omissão da aeronave. Um modelo com uma aeronave ou um sensor que a aplicação não conhece não se importa.

## 2. «Área e relevo»

Desenhe a área na barra sobre o mapa («Polígono», «Rectângulo» ou «Quadrado»), ou importe um ficheiro KML ou KMZ (Google Earth), GeoJSON, Shapefile em ZIP ou o KMZ de uma missão WPML.

### Desenhar com medidas

No «Polígono», clique em cada vértice e feche no primeiro, ou com duplo clique. Para um lado certo, escreva a distância, aponte a direcção com o rato e carregue em Enter. Com Tab passa ao azimute. A barra em baixo no mapa tem os mesmos campos, o perímetro e a área.

- Shift, ou «Ângulos de 45°» na barra, dá cantos rectos e lados paralelos.
- «Por coordenadas…» escreve o vértice em PT-TM06 ou em graus WGS84.
- Backspace apaga o que escreveu e, depois, o último vértice. Esc cancela.

O «Rectângulo» desenha-se por um lado: clique em dois pontos, por exemplo ao longo de uma estrada, puxe para o lado que quer e clique outra vez. A distância, o azimute e a profundidade também se escrevem, com Enter no fim de cada passo; Backspace volta um passo atrás. Para o pôr à volta de um ponto, escolha «Pelo centro» no cartão. O comprimento, a largura e a orientação ficam no cartão, para acertar depois.

### Seguir o que já existe

Junto de um vértice ou de um lado, o cursor prende-se a ele. Alt solta-o.

Para seguir um cadastro, um caminho ou as linhas de um voo anterior, carregue o ficheiro em «Camadas de referência». Serve só para ver e prender o cursor: não entra na área, nas exportações nem no projecto gravado, e carrega-se outra vez se recarregar a página.

A «Régua», na barra sobre o mapa, mede a distância e o azimute entre dois pontos.

### Corrigir a área

- **Um vértice:** arraste-o, ou clique nele e use as setas (1 m, com Shift 10 m). A caixa em baixo no mapa tem as coordenadas dele e as medidas do lado que lá chega, para as escrever.
- **A área inteira:** arraste a pega do centro para a mover, ou a de cima para a rodar. As zonas de dentro vão com ela; as bases, o ponto de calibração e as zonas de fora ficam onde estão, e o ângulo das linhas não muda.
- **As linhas:** «Alinhar com um lado», no cartão 3, ou um clique num lado no mapa, põe-nas paralelas ou perpendiculares a ele.

Ctrl+Z desfaz e Ctrl+Y refaz. Se já há voos marcados feitos e a mudança os põe outra vez por voar, a aplicação diz quais são e pergunta antes. O que já se voou fica no mapa às riscas verdes, e cada voo novo diz que parte dele já está voada.

### Zonas de exclusão

Com a área feita, «Zona», na barra sobre o mapa, ou «Desenhar zona», no cartão, marca um sítio a evitar:

| Forma | Como | Nasce como |
| --- | --- | --- |
| «Polígono» | Como a área | «Não levantar» |
| «Círculo» | Clique no centro e à distância do raio, ou escreva o raio | «Não sobrevoar» |
| «Faixa» | Clique ao longo de uma linha eléctrica ou de uma estrada, com a largura escrita | «Não sobrevoar» |

«Importar zonas» junta à área os polígonos de um ficheiro. Entram «Não levantar»: se são obstáculos, ligue «Marcar como não sobrevoar» antes de as juntar; só assim entram também as de fora da área. Um polígono importado com um buraco também fica com uma zona.

Um obstáculo fora da área desenha-se onde está: uma casa entre a base e o bloco, uma linha eléctrica que passa de um lado ao outro. Fora da área, ou a atravessar o contorno, a zona fica inteira e é sempre «Não sobrevoar». Desenhe a linha eléctrica até onde ela existe, porque a rota pode dar a volta à ponta da zona. As zonas de fora ficam quando desenha outra área; saem com «Limpar área». Uma que atravessa o contorno, marcada «Não levantar», fica só com a parte de dentro; marcada outra vez «Não sobrevoar», volta com a forma inteira. Duas zonas não se podem tocar.

Cada zona tem um número no mapa (Z1, Z2, …). No grupo «Zonas de exclusão» escolhe o tipo de cada uma:

- «Não levantar»: as linhas partem-se à volta da zona, mas a aeronave passa por cima dela ao ligar dois troços.
- «Não sobrevoar»: as linhas acabam antes da zona e as ligações contornam-na. A «Distância à zona» (10 m por omissão) é a distância mínima da rota à zona. Na circular, no corredor e nos outros modos a rota não contorna as zonas: se cruzar uma, a exportação fica bloqueada; se a ida ou a volta da base cruzarem uma, ou passarem a menos da distância pedida, há um aviso.

O contorno só entra na rota com «Seguir o terreno» ligado. Sem ele, a ordem das linhas quase sempre passa ao lado da zona; quando não passa, o preflight bloqueia a exportação.

Desenhe a zona com folga para a altura do obstáculo. A distância é à rota planeada, e a aeronave corta os cantos do contorno em curva. A ida e volta da base também contorna as zonas: ver [Bases e segurança](#5-bases-e-segurança).

### Relevo

O relevo global descarrega sozinho quando a área fica fechada. Para voar baixo ou em terreno acidentado, importe um modelo local (GeoTIFF do levantamento LiDAR da DGT). Abaixo de 50 m use o MDS, que tem as árvores e as linhas eléctricas; acima, o MDT serve. O relevo global falha em taludes e encostas íngremes.

## 3. «Parâmetros de voo»

Altura, velocidade, sobreposições, direcção das linhas, margem, prolongamento e terreno. Por baixo dos campos, uma frase diz a distância entre linhas e entre fotografias, ou a densidade do LiDAR. «Óptima» procura a direcção com menos linhas.

«Seguir o terreno» vem ligado numa missão nova: cada waypoint leva a sua altura. Um projecto já gravado abre como estava.

Com um LiDAR há mais um campo, a «Densidade pretendida». Escreva os pontos por m² de que precisa: o painel propõe a velocidade e o espaçamento que os dão com menos voos, e só os aplica no botão. O valor é a média da área, com um só retorno por impulso. A «Densidade mínima» das métricas é a do sítio com menos pontos entre as linhas, longe da orla da área. Na L3 depende do modo de varrimento; com o Mapper+ não há valor, porque o fabricante só publica a média.

As opções menos usadas (dupla grelha, inclinação da câmara, alinhar com um lado, espaçamento manual, tolerância vertical, disparo) abrem numa gaveta ao lado, pelo botão no fundo do cartão, que diz as passagens e a inclinação da câmara e realça o que foi alterado.

## 4. «Divisão em voos»

Quando a missão não cabe numa bateria, escolha como a partir. O cartão tem três botões: «Bateria», «Voo único» e «Outra», que abre a lista das outras divisões. Abrir a lista não muda nada; com uma delas em uso, o botão diz qual («Outra: Linhas inteiras»).

| Modo | O que faz | Quando usar |
| --- | --- | --- |
| «Voo único» | Um só voo | A missão cabe numa bateria |
| «Outra», «Faixas» | Corta a rota em grupos de linhas pela área máxima que indicar | Quer blocos de área conhecida |
| «Outra», «Linhas inteiras» | Corta a rota no fim de uma linha, com o menor número de voos que cabem no tempo útil e as linhas repartidas entre eles | Linhas compridas que não se devem partir, numa área estreita |
| «Outra», «Blocos personalizados» | Corta a área em faixas na perpendicular às linhas e cada faixa em voos pelo tempo útil | Só no modo «Geofísica», para escolher a forma e o comprimento dos blocos |
| «Bateria» | Divide a área em blocos rectangulares, ao longo das linhas, que cabem numa bateria | Áreas grandes com várias bases; cada bloco fica perto da sua base. É o modo por omissão da «Geofísica», onde divide como «Blocos personalizados», para os voos ficarem ligados |
| «Outra», «Quadrícula» | Quadrados do lado que indicar | Quer decidir o tamanho à mão |

Em «Linhas inteiras», o tempo de cada voo conta a deslocação de ida e volta. Com bases marcadas é a da base do voo, e o corte refaz-se quando a base muda de sítio. Sem bases é a de uma base junto do voo, a menor possível: marque as bases para o número de voos ficar certo. Com «Seguir o terreno» conta também as subidas. Uma linha que sozinha não caiba na bateria fica num voo só dela, com um aviso.

Em «Bateria» e «Quadrícula» pode desligar uma célula clicando nela no mapa. Na «Geofísica» só em «Quadrícula»: em «Bateria» não há células.

As bases atribuídas à mão e as células desligadas gravam-se com a divisão em que as escolheu. Se mudar de divisão, passam para os blocos novos que ficam no mesmo sítio; se voltar à anterior, voltam como estavam. Quando as células desligadas não passam inteiras, o cartão 4 diz quantos hectares voltam a ser voados e quantos deixam de o ser: confirme-as no mapa.

Em «Bateria», a aplicação procura o menor número de voos de duração parecida e confirma o tempo de cada um, com a deslocação de uma base num canto do bloco. Se os quadrados iguais servirem melhor, usa-os. O «Lado máx. (VLOS)» limita os dois lados de cada bloco. Por omissão é a distância VLOS da aeronave definida na «Configuração». Quando o cartão diz que os quadrados estão «limitados pelo lado máximo», os voos não enchem a bateria: é o preço de manter a aeronave à vista.

Em «Bateria» e em «Quadrícula», cada voo cabe na distância VLOS da aeronave, medida do pior ponto da zona de descolagem. Quando um quadrado, ou uma tira junta ao vizinho, daria um voo mais comprido do que isso, a divisão corta mais e saem mais voos. Se o lado que escreveu em «Quadrícula» não couber, os quadrados ficam mais pequenos e o cartão diz com que lado. A divisão não faz mais de 800 células: numa área muito grande para a distância VLOS, o cartão diz quantos voos não cabem; reparta a área por vários projectos.

Em «Linhas inteiras», em «Faixas» e com «Voo único» a divisão não olha à distância VLOS, porque as linhas se voam inteiras. Se um voo não couber (com 500 m de distância VLOS e uma zona de 100 m, mais de 400 m do centro ao ponto mais afastado), o preflight avisa, e havendo divisão também o cartão: escolha «Bateria» ou «Quadrícula», que cortam as linhas.

Com bases marcadas, cada bloco começa e acaba do lado que dá menos deslocação à sua base. Se mover uma base depois de exportar, volte a exportar todos os voos: o sentido de um bloco pode ter mudado.

As subidas, com «Seguir o terreno» ligado, e uma base longe dos blocos gastam mais bateria. Se um voo deixar de caber no tempo útil, a divisão «Bateria» da câmara e do LiDAR deixa sozinha mais folga em cada voo, até caberem todos. Quando é a distância VLOS que limita os blocos, a folga não os muda, e a divisão baixa o lado máximo. O cartão e uma nota do preflight dizem a folga ou o lado aplicado e os voos que dá. Por isso, mover uma base que marcou ou carregar o relevo pode mudar os blocos. As bases de «Propor bases» não os mudam: são feitas para os blocos que há, e aceitar a proposta, ou arrastar uma delas, deixa os blocos como estão. Dar à mão outra base a um bloco não os muda; se o voo deixar de caber com ela, o preflight avisa e oferece um botão que refaz os blocos, se houver uma folga ou um lado com que caibam todos. Em «Mais opções», «Folga por voo» é o mínimo que quer deixar livre. Se nem com 30 % de folga nem com blocos mais pequenos couberem todos, ou se isso pedir muitos mais voos, ficam os blocos pedidos e o preflight avisa: use o botão, se aparecer, aproxime a base ou marque outra.

Um projecto gravado por uma versão com outra divisão abre com a de agora. As células desligadas e as bases à mão gravadas sem a divisão a que pertenciam não passam: o cartão 1 di-lo, e pede para as escolher outra vez. Os números dos blocos mudam: num projecto com voos por acabar, reveja quais são antes de voltar a exportar.

### Planear por baterias

O cartão diz quantos voos dá a divisão, os minutos de cada um e, com o equipamento preenchido, os dias. O «?» ao lado tem o mínimo de baterias da área, os hectares por bateria, a parte das baterias que os voos usam e os minutos que ficam por usar. A «Lista de voos» abre-se por baixo.

O mínimo conta só o que qualquer divisão tem de voar. Nenhuma divisão com os voos dentro do tempo útil fica abaixo dele, mas pode não haver nenhuma que lá chegue. Com o magnetómetro não aparece, porque as linhas de controlo e as repetidas dependem da divisão.

«Comparar divisões» planeia a área com cada divisão e mostra o número de baterias e o uso de cada uma. Com o magnetómetro, «Blocos personalizados» só aparece quando não dá o mesmo que «Bateria». «Usar» escolhe-a, e Ctrl+Z desfaz. Marque as bases antes de comparar: sem elas, a deslocação não está contada.

Quando a missão não cabe num dia, a «Operação do dia» e o relatório dizem que voos ficam em cada dia, pela ordem de voo. Os voos de uma base ficam no mesmo dia, a não ser que isso custe mais um dia.

## 5. «Bases e segurança»

Marque no mapa de onde vai descolar («Marcar base»), ou peça uma proposta («Propor bases»). Com bases marcadas, cada voo fica atribuído a uma base, a deslocação entra no tempo do voo e a aplicação avisa quando um voo sai da distância VLOS.

Com relevo carregado, «Propor bases» também procura uma base melhor para os voos com aviso de visão ou de rádio: os que a base alcança, mas com o relevo pelo meio. As bases que marcou não se mexem, e um voo com a base já atribuída fica com ela. Em relevo inclinado, ou a voar baixo, aceita também sítios com pouco espaço plano (10 m à volta da marca): aí descole junto dela. Se não houver sítio melhor, o voo fica como está e a proposta diz quantos continuam com aviso.

Se mudar a altura ou a divisão, carregue outra vez em «Propor bases»: as da proposta anterior trocam-se por outras melhores, se as houver. As que marcou ou arrastou ficam, e também os voos que atribuiu à mão a uma delas.

Cada voo vai para a base que o vê de mais perto, e muda sozinho se arrastar as bases. Os que atribuiu à mão, ou que a proposta fixou por causa do máximo de voos por base, da vista ou do rádio, ficam onde estão: o cartão lista-os, e «Atribuir voos à base mais próxima» volta a pô-los no automático.

No mapa, os voos de uma base têm a cor dela, e voos seguidos têm traços diferentes: cheio, tracejado e ponteado.

Com uma zona «Não sobrevoar» entre a base e o bloco, a ida e a volta contornam-na: o KMZ leva pontos a mais no início e no fim, a tracejado no mapa. Tenha em conta:

- Descole junto da marca. A aeronave vai a direito de onde descola até ao primeiro ponto; o preflight diz até que distância da marca pode descolar.
- «Propor bases» não olha para as zonas. Se uma base proposta ficar dentro de uma, ou perto de mais, arraste-a.
- Sem base marcada, a aplicação não sabe por onde a aeronave vai, e avisa.
- Se não houver caminho, ou se a base estiver dentro da zona, a exportação fica bloqueada: mude a base ou reduza a «Distância à zona».
- Um regresso a meio do voo, com o sinal perdido, a bateria baixa ou o botão de regresso, vai a direito, à altura de regresso, e pode passar por cima da zona.

Neste cartão escolhe também o que a aeronave faz no fim da missão e quando perde o sinal do comando.

## 6. «Extras»

Pontos de controlo no terreno, pontos de inspecção e outras opções que não entram em todas as missões. Na «Geofísica» não há pontos de controlo; se o projecto já os tiver, continuam lá.

## 7. «Resumo e exportar»

O cartão mostra o voo mais longo contra o tempo útil, a duração total e a lista dos voos.

Antes de exportar, leia o «Preflight» no cabeçalho.

- **Bloqueios** impedem a exportação: sem relevo sob a rota, rota que entra no terreno, magnetómetro sem seguimento de terreno, rota ou ida e volta da base por cima de uma zona a não sobrevoar, chão que o LiDAR deixa por varrer, waypoints seguidos a menos de 2 m (a DJI diz que a aeronave salta o ponto), divisão sem nenhuma célula para voar.
- **Avisos** não impedem, mas dizem o que pode correr mal: voo acima do tempo útil, voo fora do VLOS, velocidade alta para a exposição.
- **Notas** são informação e vêm fechadas, com a contagem à vista: carregue em «Notas» para as ler. O relatório da missão traz tudo.

Os itens com solução têm um botão. Uns resolvem ali («Descarregar relevo global»), outros pedem um clique no mapa («Marcar a base no mapa») ou abrem o cartão certo («Abrir «Parâmetros de voo»»). Um botão que muda um parâmetro di-lo no rótulo. Uma falha de cobertura do LiDAR tem dois: seguir o terreno, ou apertar as linhas, com os voos que isso custa.

«Exportar para o Pilot 2» diz quantos voos saem e dá um KMZ, ou um ZIP com um KMZ por voo quando a missão está dividida. O «Relatório» e a «Checklist de campo» imprimem-se para a pasta de campo, e são sempre os do separador aberto: no Corredor, na Órbita, na Face e no Circular descrevem os voos que esse separador exporta.

## No Pilot 2, antes de voar

1. Importe o KMZ e abra a rota no mapa. Confira que cobre a área e que o primeiro waypoint está onde espera.
2. Confira a altura, a velocidade e a acção no fim da missão.
3. Descole do ponto marcado como base. As alturas são relativas a esse ponto: descolar de outro sítio, mais alto ou mais baixo, desloca toda a rota em altura.
4. Num voo com seguimento de terreno, veja a primeira linha com atenção antes de deixar a missão continuar.

## O que ainda não foi validado

Nem todas as combinações de aeronave, payload e modo foram voadas com missões exportadas pela aplicação. O estado de cada uma está em [VALIDACAO.md](../VALIDACAO.md). Numa combinação por validar, faça primeiro um voo curto de teste num local sem obstáculos. Os contornos das zonas a não sobrevoar, incluindo os da ida e volta da base, ainda não foram voados.

## Sol alto

Com câmara, o botão «Sol alto», por baixo das métricas, diz as horas do dia com menos sombras no local da missão. Escolha o dia do voo e a altura mínima do sol. As horas são as do aparelho e não contam nuvens nem a sombra do relevo.
