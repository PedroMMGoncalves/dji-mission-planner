# Registo de alterações

Formato: [Keep a Changelog](https://keepachangelog.com/pt-PT/1.1.0/); versões
[SemVer](https://semver.org/lang/pt-BR/). A etiqueta git `vX.Y.Z` é a
versão do `package.json`, e a GitHub Release traz o build estático em zip.

## Por publicar

### Corrigido (proposta de bases)

- **«Propor bases» em relevo inclinado e a voar baixo**: só aceitava sítios com 50 m planos à volta, e
  deixava voos quase todos tapados pelo relevo. Quando esses não chegam, procura também sítios mais pequenos (10 m).
- **Propor de novo depois de mudar a altura ou a divisão** troca as bases da proposta anterior que já não vêem os
  voos. As marcadas ou arrastadas pelo operador ficam.

### Alterado (parâmetros de voo)

- **A margem da área e o prolongamento por linha estão à vista** no cartão «Parâmetros de voo», com câmara ou
  LiDAR, e não na gaveta.
- **«Seguir o terreno» vem ligado** numa missão nova e depois de «Repor tudo», em todos os sensores. Os projectos
  gravados abrem como estavam.

### Alterado (fotografias da L3)

- **A sobreposição das fotografias e a velocidade andam ligadas**: escolher uma calcula a outra. A 50 m, 80 %
  dá 4,2 m/s e 8 m/s dá 61 %. Mudar a altura mantém a sobreposição. O cartão «Parâmetros de voo» diz a
  sobreposição que sai.
- **O M400 aceita até 25 m/s**, a velocidade máxima da aeronave. Acima de 15 m/s o preflight avisa que o Pilot 2
  pode reduzi-la. As propostas de densidade não passam dos 15 m/s.

### Documentação

- **Guia de levantamento LiDAR** (`docs/guia/levantamento-lidar.md`): densidade, taxa de impulsos, formas de
  varrimento, fotografias da L3 e calibração do IMU da L3 e do Mapper+. Os dois README passam a falar delas.

### Corrigido (marcas dos voos feitos)

- **Aviso dos voos que deixaram de contar**: fechado, não volta, nem repete os que se aceitou perder; «Ver os N»
  mostra a lista toda. Também avisa dos voos marcados antes de o relevo chegar.
- **Guardar o projecto logo a seguir a marcar um voo**: o ficheiro já o conta, e a impressão do relatório é a
  desse ficheiro.
- **Ctrl+Z e Ctrl+Y perguntam** antes de tirar a marca a voos feitos; «Cancelar» deixa tudo como estava.
- **Um relevo novo também**: ao importar um ficheiro ou ao descarregar o relevo global, os voos feitos
  ficam fixos quando a divisão o permite, ou a aplicação pergunta. Se o relevo chega sozinho, um aviso
  diz os voos que deixaram de contar.
- **Ao abrir uma missão com a Configuração mudada**, os voos feitos ficam como se voaram ou, onde não é
  possível, um aviso diz quais deixaram de contar e que valor mudou, com um botão para o repor.
- **Setas seguidas** voltam a perguntar quando chegam a mais voos, e nunca pelos mesmos. **«Continuar»**
  mostra a lista de novo se ela entretanto mudou noutro separador.
- **Corredor e circular**: um relevo com mais subidas já não tira a marca a um voo com a mesma rota.
- **Ir à Geofísica e reabrir a missão** já não passa o tempo útil acertado numa aeronave para a outra.

### Adicionado (calibração do IMU no mapa)

- **O mapa e a vista 3D mostram onde a L3 calibra o IMU**, voo a voo: no início, no fim e a meio das
  linhas longas. O ficheiro não muda.
- **Mapper+: a checklist descreve o U de calibração da YellowScan**, a fazer à mão antes e depois das
  linhas. Não vai no KMZ.

### Corrigido (números do LiDAR, do magnetómetro e das fichas)

- **A densidade média do LiDAR é a que chega à área.** Contava as faixas como se coubessem inteiras lá
  dentro: em 900 × 134 m dizia 521 pts/m² em vez de 391, e numa tira a 45° das linhas mais 72 %. A
  mínima conta os braços e as tiras com uma só linha, e a densidade pretendida dá a que se pediu. O
  corredor também: chegava a dizer mais 56 %.
- **Área por varrer junto do limite**: avisa a partir de 5 % da área e bloqueia a partir de 20 %, com os
  hectares e a percentagem. Uma tira de 400 × 30 m com 64 % por varrer dava «Pronto a exportar». O botão
  propõe o que resolve com menos voos: uma margem, outra direcção das linhas ou menos espaçamento.
- **Magnetómetro: o cartão recomenda o mesmo espaçamento máximo do aviso e do botão.**
- **Ficha de campo: o rumo das linhas é o do levantamento**, e não o das linhas de controlo quando são
  mais compridas.
- **A altura e a velocidade aparecem com as casas que o KMZ leva**: 33.3 m já não passa a 33 m no
  relatório, na ficha e na checklist, nem 7.25 m/s a 7.3, também na tabela das linhas (CSV).
- **Sobreposição frontal abaixo de 60 %**: o cartão avisa também quando se escreve a sobreposição, e já
  não o diz ao lado de «60 %».

### Corrigido (segurança dos voos em todos os modos)

- **A ida e o regresso de cada ficheiro verificam-se contra o relevo em todos os modos.** Na face e na
  órbita com uma base escolhida não se verificavam, e um voo que entrava 30 m numa cumeada podia
  exportar-se. O corredor e o circular em vários voos medem-se agora ficheiro a ficheiro, cada um com a
  sua base e a sua altura de regresso. Na órbita, «Um KMZ por nível» verifica-se à parte.
- **Os pontos de inspecção verificam-se contra o relevo**: a ida, o regresso e as pernas entre pontos.
  Uma colisão impede a exportação, e o aviso diz onde se resolve.
- **Sem base, o aviso do desnível conta também o terreno entre os voos**, onde se pode descolar, e diz a
  cota abaixo da qual não se deve descolar. Um vale entre dois braços da área passava por terreno plano.
- **O botão que liga os voos do magnetómetro já não troca o aviso por outro problema.** Uma mudança que
  traga um bloqueio não se propõe; se todas trouxerem um aviso, o botão diz qual. O tempo de voo que
  mostra conta também as deslocações e as descolagens, e a lista abre sem esperar pela procura.
- **Uma base mais alta do que a rota da face ou da órbita bloqueia a missão**, com o botão para escolher
  outra. O preflight dava-a por pronta e a exportação falhava.
- **Face e órbita com bases marcadas e nenhuma escolhida**: a distância VLOS mede-se da base mais próxima,
  e o aviso diz qual. Media-se do centro da rota, e uma base longe passava calada.
- **Os avisos da distância VLOS só propõem o que resolve em cada modo**: o corredor sem base reparte-se por
  vários projectos (a divisão «Por bateria» não o encurtava), e o corredor e o circular com base já não
  mandam dividir a área.
- A 360 px, o texto dos botões dos avisos da inspecção já não sai deles.

### Corrigido (avisos com solução, ecrãs estreitos e textos)

- **«Propor bases» não anda em ciclo**: um voo maior do que a distância VLOS não ganha uma base que não o
  resolve, e o aviso leva à divisão. O cartão 5 diz quantos voos ficam por resolver.
- **Dois avisos resolvem-se num clique**: a zona de descolagem reduzida, com o raio que o relevo deixa, e o
  tecto do sensor, com uma altura verificada no plano.
- **Fotografias da L3** nas métricas e no relatório: quantas e a que intervalo, como no KMZ.
- **Ponto de calibração**: escreve-se também em coordenadas; com uma coordenada inválida no ficheiro, sai e
  diz-se; no mapa, o voo de calibração à parte já não se liga à área.
- **Grelha de blocos**: os avisos de um voo grande de mais já não mandam mudar a divisão, que ali não conta;
  propõem células mais pequenas, ou só o contorno da área com a «Bateria».
- **Muitas linhas com menos de dois cruzamentos** pedem um controlo mais apertado, e não a revisão do
  contorno. Um valor acima do limite nunca se escreve igual a ele.
- **A 360 e a 1280 px**: o guia não tapa as camadas, as tabelas cabem e o cabeçalho fica numa linha.
- **Textos**: singulares, «ligar» e «desligar», «deslocação» e «Blocos personalizados» em todo o lado.

### Corrigido (distância VLOS em todos os modos e avisos do magnetómetro)

- **Todos os modos avisam quando um voo passa da distância VLOS**, com base e sem ela. A face e a órbita
  nunca o diziam, e o corredor e o circular só com uma base marcada. Cada aviso diz o que resolve naquele
  modo, e os pontos de inspecção avisam ao lado de «Exportar KMZ».
- **Magnetómetro em «Voo único», com base e voo de calibração**: já não diz que faltam linhas de controlo a
  um voo que as leva, e a diferença de altura nos cruzamentos volta a verificar-se. Verifica-se também na
  divisão «Faixas», onde o controlo vai noutro voo.
- **O espaçamento máximo que o aviso recomenda é o que o botão põe**: a 33.3 m de altura dizia 16.7 m e
  punha 16.6 m.
- **Células desligadas**: ao passar para uma divisão sem células («Voo único», por exemplo), o cartão diz
  que voltam a ser voadas, também com câmara e LiDAR.

### Corrigido (densidade, cobertura e fotografias com LiDAR)

- **A densidade não conta mais faixas do que as linhas que há.** Numa área de uma só linha, a 50 % de
  sobreposição, dizia o dobro: 521 pts/m² em média, em vez de 261. Vale para o painel, as métricas, o
  relatório e a densidade pretendida.
- **O corredor usa as passagens que tem**, e a taxa de impulsos e o varrimento escolhidos: com uma
  passagem dizia 652 pts/m² a qualquer taxa.
- **A 20 e a 50 %, a densidade mínima muda aos mesmos valores a qualquer altura.** A 10 m contava duas
  faixas desde 47 %. Um texto diz quando no relevo passam menos faixas, ou quando é ele que não deixa
  calcular a mínima. A ajuda diz que a mínima é uma estimativa.
- **A densidade pretendida mostra também a mínima**, quando a há.
- **Linhas mais afastadas do que a faixa bloqueiam a missão**: numa área pequena, quase metade por varrer
  dava só uma nota.
- **Fotografias da L3: a velocidade máxima mostrada é a que tira o aviso** (13.3, 10 e 6.7 m/s para 60, 70
  e 80 % a 80 m). Uma que a aeronave não consegue voar aparece com um traço.

### Corrigido (cartões da missão e dos parâmetros de voo)

- **Com uma foto por waypoint, a frase do resultado diz o passo que se voa**, e não o pedido; sem
  plano, diz «no máximo a cada».
- **«Seguir o terreno» sem relevo, ou com relevo que não cobre a área, avisa no próprio cartão**, com
  os botões para o carregar.
- Num ecrã de 360 px o texto dos botões do projecto e dos modelos já não sai deles, um número não se
  separa da sua unidade e os «?» não ficam por cima uns dos outros. Com o teclado, o foco passa ao
  campo que o botão mudou, e o leitor de ecrã diz o que foi alterado na gaveta.

### Corrigido (alturas sem bases e voos do magnetómetro por ligar)

- **Sem bases marcadas, a cota de referência só conta o chão debaixo dos voos.** Contava também as
  ligações entre o fim de um voo e o princípio do seguinte, que ninguém voa: um vale ali mudava a altura
  de todos, e ligar as «Linhas nos dois sentidos» num voo podia mudar a dos outros. Muda
  só as missões divididas, sem bases e a seguir o terreno, em que o ponto mais baixo estava numa dessas ligações.
- **O aviso de voos por ligar deixa de mandar activar o que já está activo.** Com a sobreposição e as
  linhas de controlo ligadas, o botão propõe as linhas de controlo que ligam todos os voos ou, se
  nenhumas chegarem, outra direcção das linhas, com o tempo de voo que isso custa.

### Corrigido (densidade mínima do LiDAR)

- **A densidade mínima conta o modo de varrimento e as faixas que passam em todo o lado.** Supunha os
  pontos espalhados por igual e uma só passagem, mesmo a 50 % de sobreposição. Segue agora as curvas
  do manual da Zenmuse L3: a 350 kHz, 80 m, 10 m/s e 50 %, em vez de 261 pts/m² dá 417 (linear), 334
  (estrela) ou 214 (não repetitivo). Com relevo, o intervalo vai do sítio onde passa uma só linha ao
  melhor. Abaixo de 20 % de sobreposição, e com o Mapper+, cujo fabricante só publica a média, diz que
  não há valor. A densidade média e a densidade pretendida não mudam.

### Alterado (fotografias da L3 e sobreposições de cada sensor)

- **As fotografias da Zenmuse L3 configuram-se nos parâmetros dela**, no cartão da missão: a
  sobreposição frontal fica junto do tamanho da foto, com o intervalo e a sobreposição que saem e a
  velocidade máxima para 60, 70 e 80 %. O botão do preflight leva lá.
- **O varrimento da L3 escolhe-se numa lista com as três formas** (linear, estrela e não repetitivo),
  cada uma com o desenho e o uso que o manual indica.
- **Cada tipo de sensor tem as suas sobreposições**: 80/70 % com câmara e 70/50 % com LiDAR. Trocar de
  um para o outro repõe as que lá estavam, também no corredor e com um modelo de missão, e um só
  Ctrl+Z desfaz tudo. Os projectos gravados abrem com as suas.
- **Os LiDAR são a L3 e o Mapper+**: o sensor personalizado passa a ser só uma câmara. Um projecto que
  já o tenha como LiDAR abre, calcula e edita-se como antes.

### Corrigido (pergunta sobre voos feitos)

- **Os voos feitos do corredor, da face, da órbita e do circular também contam.** Trocar de sensor ou
  de aeronave, aplicar um modelo ou mudar os parâmetros, a linha ou o POI desses modos punha-os por
  voar sem perguntar. A pergunta diz de que modo são, só conta os que a mudança perde, e um Ctrl+Z
  trá-los de volta.
- **A conta dos voos feitos que uma mudança perde usa o projecto inteiro.** Ao mudar um só campo do
  seguimento do terreno, da segurança ou do sensor personalizado, os outros campos desse grupo faltavam
  na conta.

### Alterado (parâmetros de voo com câmara e LiDAR)

- **O cartão «Parâmetros de voo» mostra o que se decide em cada missão**, e uma frase diz o que sai:
  a distância entre linhas e entre fotografias, ou a densidade média e a mínima do LiDAR. Com o
  espaçamento ou o intervalo manual, o campo toma o lugar da sobreposição. O resto fica na gaveta
  «Passagens, câmara e disparo» (com LiDAR, só o que o sensor usa), e o botão dela realça o que foi
  alterado. Alinhar com um lado, a tolerância vertical e as cotas do terreno passam para lá.
- **A direcção das linhas é igual nos três sensores**: o número, a barra e «Paralelas», «Perpend.»,
  «45°» e «Óptima», à vista também com o magnetómetro.
- «Seguir terreno» chama-se «Seguir o terreno» em toda a aplicação.

### Alterado (cartão «Divisão em voos»)

- **Três botões em vez de seis:** «Bateria», «Voo único» (era «Nenhuma») e «Outra», que abre a lista
  das outras divisões sem mudar nada até se escolher. O cartão mostra o número de voos e os minutos;
  as explicações passam para o «?», e a lista dos voos e a comparação abrem-se por baixo. Os avisos
  ficam sempre à vista, e as células desligadas também se dizem no cartão. A comparação omite
  «Blocos» quando dá o mesmo que «Bateria». As divisões e os projectos gravados não mudam.

### Alterado (parâmetros de voo com o magnetómetro)

- **O cartão «Parâmetros de voo» mostra só o essencial**: objectivo, altura, espaçamento, velocidade,
  direcção das linhas, terreno e calibração, com uma frase que diz para que serve o espaçamento ou
  porque não serve. O cálculo da altura e do espaçamento e o alinhamento com as estruturas ficam em
  dois grupos que fecham; a tolerância vertical, o corte nos extremos e a direcção das estruturas mudam de
  sítio. Fechados, os grupos dizem os valores alterados, e os botões do preflight abrem o grupo certo.
  Os cálculos não mudam.

### Alterado (lista do preflight)

- **O preflight conta assuntos, e o topo diz se se pode exportar**: 9 voos fora da distância VLOS são
  1 aviso, com o pior caso na frase e os voos na tabela que «Ver voos» abre.
- **Avisos com o botão que os resolve**: «Propor bases» na distância VLOS e «Usar N m» no espaçamento
  do magnetómetro, com o efeito no número de voos e «Desfazer».
- **A versão WPML ajusta-se à da aeronave quando ninguém a escolheu**, com «Repor». Um projecto
  anterior com outra versão não muda sozinho: fica o aviso.

### Alterado (textos do preflight)

- **Todos os avisos do preflight foram reescritos**, em português e em inglês: o problema, os valores
  e o que fazer, com os mesmos termos em todos. As verificações e os ficheiros exportados não mudam.
- **O primeiro voo de uma combinação de aeronave e payload já não dá aviso nem nota.**
- **A falta de um DSM de alta resolução a baixa altura, com o magnetómetro, passa de aviso a nota.**
- **O aviso da sobreposição lateral do LiDAR diz o que se pediu e o erro de posição que a baixa.** Em
  terreno plano, a 20 m, o campo dizia 25 % e o aviso 18 %, sem explicar.
- **O preflight já não propõe, para as fotografias da L3, uma velocidade abaixo da mínima da
  aeronave**: diz que a sobreposição não se atinge àquela altura.
- **Com um só voo, linha, ponto ou passagem, os avisos dizem-no no singular.**
- **Os avisos do magnetómetro propõem «Bateria»**, que liga os voos, e não «Blocos»; com os quadrados
  de voos feitos, «Dividir de novo».
- «Folga por voo», «distância VLOS» e «Direcção das linhas» têm o mesmo nome em toda a aplicação.

### Alterado (magnetómetro por «Bateria»)

- **Com o magnetómetro, os voos por «Bateria» ficam ligados entre si.** Cada voo levava só as linhas
  do seu quadrado, e nada permitia acertar o nível de uns com os outros. «Bateria» divide agora como
  «Blocos», com a forma e o comprimento automáticos: em 180 missões ao acaso, todas com os voos num
  só grupo (antes, 4), com menos 25 % de voos e a mesma cobertura. A calibração, as linhas nos dois
  sentidos e a sobreposição entre voos contam, e a área volta a editar-se pelos vértices. Câmara,
  LiDAR, «Quadrícula» e grelhas importadas não mudam.
- **A Geofísica começa em «Bateria»**, e não em «Blocos».
- **Um projecto anterior com voos feitos fica como se voou**: os mesmos voos, linhas, rótulos e bases.
  O cartão da divisão diz que não ficam ligados e oferece «Dividir de novo», com a pergunta de sempre.
  O voo de calibração e as linhas nos dois sentidos, que a versão anterior não voava em células,
  ficam de fora, também em «Quadrícula» e numa grelha importada; o preflight di-lo, com o botão que
  os inclui.
  Sem voos feitos, abre com a divisão nova e di-lo; os quadrados desligados voltam a ser voados, e
  o cartão diz quantos.

### Corrigido (magnetómetro em células)

- **O voo de calibração entra na missão em «Quadrícula» e com uma grelha importada.**
  O cartão dizia «Voo à parte, a descolar da base…», e a missão saía sem ele. Com bases marcadas é
  mais um voo, como em «Blocos»; as linhas, as bases escolhidas e os voos feitos dos outros não
  mudam. Sem bases fica de fora, e o cartão 3 di-lo e exporta-o à parte.
- **O voo de calibração vê-se no mapa.** Ficava por baixo das linhas, na cor da base e com o mesmo
  traço. Aparece assim que se marca o ponto, por cima de tudo, a magenta com traço duplo e o nome
  «Calibração · A-1»; de longe, um losango. Se não vai na missão, está a tracejado e di-lo. Também na
  legenda, na vista 3D, no relatório e no mapa das fichas de campo.
- **«Linhas nos dois sentidos» entra na missão em «Quadrícula» e com uma grelha importada.** Ligada, não fazia nada, e só o preflight o dizia. As duas linhas ao contrário vão à
  cabeça do primeiro voo das linhas, com as que repetem.
  Os outros voos não mudam, e o preflight diz qual as leva.
- **«Sobreposição entre voos» diz onde não entra.** Em «Quadrícula», «Faixas» e com uma
  grelha importada não fazia nada, sem se dizer. O campo fica desactivado, guarda o valor, diz
  porquê e propõe «Bateria», menos na grelha importada, onde também não resolve. A missão não muda.
- **O aviso de voos sem nada em comum diz o que resolve em cada divisão.** Por «Faixas» mandava ligar
  uma sobreposição já ligada e sem efeito; em «Quadrícula», acrescentar linhas de controlo, que ali
  não ligam os voos.
- **O aviso de que o voo de calibração passa da bateria manda encolher a figura**, e não os blocos.

### Acrescentado (voos feitos fixos)

- **Uma zona nova a meio da campanha já não põe por voar os voos feitos.** Marcar, mudar ou tirar
  uma zona, aumentar o contorno, mexer numa base ou mudar a bateria voltava a cortar todos os
  blocos: num ensaio, 3 de 4 voos feitos deixavam de contar e repetia-se 38 % do chão. Os voos feitos
  ficam agora como se voaram, com as linhas, o rótulo e a base, e só o resto da área se divide de
  novo, na mesma grelha de linhas e com as suas linhas de controlo. O painel e o mapa dizem quantos
  ficaram fixos, e «Dividir tudo de novo» desfaz isso, com a pergunta de sempre.
- **Um voo novo fica de um lado do chão já voado.** Não leva linhas dos dois lados, nem o atravessa
  de umas para as outras, em nenhuma das três divisões. Pode dar mais voos.
- **Um voo novo do magnetómetro leva linhas de controlo suas.** Se nenhuma das do plano cruza o
  pedaço que lhe cabe, leva uma própria; com uma só linha do levantamento, repete antes a do lado.
- **O preflight diz quais os voos sem linhas de controlo**, também numa divisão feita de raiz, onde
  acontecia sem aviso próprio.
- **Um voo feito que toque numa zona marcada depois continua feito.** O preflight di-lo, e a
  exportação deixa-o de fora.
- Vale nas divisões em blocos, por linhas e por área máxima (esta sem linhas de controlo). Nas
  outras, e ao mudar a altura, o espaçamento, a direcção ou o sensor, a aplicação pergunta como
  antes.

### Corrigido (órbita com um KMZ por nível)

- **Cada ficheiro diz a duração do seu voo.** Com várias inclinações da câmara, dizia só a distância
  a dividir pela velocidade, sem as paragens, a espera e as fotos, e o Pilot 2 mostrava tempo a
  menos. A rota e as fotografias são as mesmas.

### Corrigido (projectos, checklist e ficheiros importados)

- **«Começar uma nova» já não apaga a checklist e os voos feitos de outra missão.** A checklist
  única das versões 1.3 e 1.4 era apagada, sem aviso, também com «Continuar com a de…». Fica
  guardada na missão com o nome gravado dentro dela, e abre-se com essa missão. Uma sem nome fica
  por atribuir, e a página pergunta se é desta missão.
- **A checklist gravada pela 1.6.0 já não aparece numa missão de nome parecido.** «Serra Évora 1» e
  «serra-evora-1» partilhavam a mesma chave, e a segunda recebia os voos feitos da primeira e
  escrevia-lhe por cima. Vale o nome gravado na checklist.
- **Mudar o nome da missão pergunta se a checklist vai para o nome novo.** Com itens marcados e
  nenhum voo feito, a checklist aparecia vazia, sem se dizer. Pode levá-la, com os voos feitos, ou
  começar outra; a do nome antigo fica guardada, e a de um nome que já tem a sua não se toca.
- **Um contorno com 100 000 vértices importa-se em menos de um segundo.** Parava a página 23 s. Os
  buracos dele e as zonas com muitos vértices também deixam de demorar.
- **O erro de um projecto recusado sai do cartão quando se abre outro.**
- **Um nome de missão com mais de 200 caracteres já não muda de checklist ao recarregar.** Cortava-se
  só ao gravar; corta-se agora no campo.
- **Missões com nomes noutro alfabeto dão ficheiros com nomes diferentes.** Saíam todos como
  `missao`; levam agora uma marca do nome inteiro, como os nomes compridos com o mesmo começo. Os
  nomes em português ficam na mesma.
- **Um GeoJSON dentro de um ZIP usa o sistema de coordenadas que declara.** O sistema não se lia:
  uma área em Datum Lisboa caía 203 m ao lado, sem aviso, quando o mesmo ficheiro solto ficava
  certo. Vale para a área, as zonas, as linhas e as camadas de referência.
- **De um ZIP ou KMZ lê-se tudo.** Só se lia o primeiro KML, e os outros, com as zonas que
  trouxessem, perdiam-se sem se dizer. Lêem-se agora todos os KML, GeoJSON e shapefiles, também os
  de um KMZ dentro do ZIP, e o cartão diz o que ficou por ler. Os ZIP de KML da própria aplicação
  voltam a entrar bloco a bloco; um só com missões diz que são missões.
- **Uma coordenada que não é um número recusa o ficheiro, a dizer qual é.** Deitava a aplicação
  abaixo. Coordenadas escritas como texto lêem-se.
- **Um MDT com escala, soma ou unidade nas cotas lê-se bem.** Um GeoTIFF em centímetros inteiros,
  com a escala nos metadados, entrava com cotas cem vezes maiores, e a aeronave voava à altura
  errada sem aviso. Uma unidade que a aplicação não conhece, ou duas que não concordam, recusam o
  ficheiro.
- **Um MDT «pixel is point» deixa de cair meia célula ao lado** (15 m num de 30 m). Também os que
  têm o ponto de amarração noutra célula, ou o sul em cima, ficam no sítio.
- **Um MDT com cotas que não parecem certas pergunta antes de se usar.** Compara-se com o relevo
  global no mesmo sítio (mais de 100 m de diferença, ou o dobro do desnível); sem rede, com as cotas
  que há em Portugal. Se se usar mesmo assim, fica um aviso no preflight.
- **Um sistema declarado com a versão do registo (`EPSG:9.9:3763`) reconhece-se**, e um em graus sem
  código EPSG conhecido recusa-se em vez de se ler como WGS84.
### Corrigido (LiDAR e rotas)

- **Com a divisão «Nenhuma» ou «Linhas», a rota começa do lado da base.** Começava sempre no mesmo
  canto da área, e a aeronave atravessava-a na ida e na volta. Cada voo leva as mesmas linhas, no
  sentido e pela ordem que dão menos deslocação à sua base; os voos já feitos continuam marcados.
  No magnetómetro o sentido continua alternado, e um voo com um número ímpar de linhas pode começar
  do outro lado e acabar junto à base. **As rotas exportadas mudam**: exporte de novo os voos por
  fazer.
- **Estreitar o «FOV de trabalho» deixa de fazer subir a densidade.** O sensor varre sempre o ângulo
  todo, e a aplicação punha os impulsos todos na faixa estreita: 40° na L3 mostravam 2,3 vezes os
  pontos que se obtinham. Contam agora só os que caem dentro do ângulo de trabalho, também na
  «densidade pretendida». O relatório e a ficha de campo dizem o ângulo quando não é o do sensor.
- **Os retornos da L3 baixados pela taxa de impulsos voltam com ela.** A 2000 kHz só há 4; repor
  a taxa deixava os 4 em vez dos 16, e os voos feitos com 16 ficavam «fora do plano».
- **O «Tempo na missão» da L3 conta as calibrações do IMU do início e do fim de cada voo**, como a
  duração do KMZ e a tabela dos voos já contavam.
- **O relatório, a ficha de campo e a checklist dizem quantas calibrações do IMU há a meio das linhas
  longas da L3.** Só falavam das do início e do fim, e a aeronave parava a meio sem o papel o dizer.
- **Uma nota diz quantos hectares ficam por varrer na orla**, quando a falha se tolera mas passa de
  1 % da área. Numa área de 12 ha chegava a 3,8 % sem se dizer.
### Corrigido (relatório, fichas de campo e checklist)

- **O relatório, as fichas e o registo de voos são os do separador aberto.** No Corredor, na Órbita,
  na Face e no Circular o relatório descrevia a missão da Área, ou não abria sem ela, e não havia
  ficha de campo. Lêem-se agora do que se exporta: um voo por KMZ, com a distância, o tempo, as
  alturas e o RTH desse ficheiro.
- **No registo, os voos de um separador não contam nem se perdem com os de outro.** O voo 1 da Área
  feito não dá por feito o voo 1 da Órbita.
- **«Altura no comando» é a mínima e a máxima de cada voo**, e pode ser negativa («−5 a 109 m»). A
  ficha dizia a do primeiro ponto como se fosse a mais baixa.
- **A ficha diz, por voo, o RTH, onde fica o primeiro waypoint e o azimute das linhas**; diz as zonas
  a não sobrevoar, que voos as contornam e quais podem regressar por cima de uma; e traz um mapa
  pequeno quando cabe na folha.
- **O voo só com a figura de calibração confere-se pela figura**, e não pela altura e pelas linhas do
  levantamento. Com o magnetómetro, a ficha diz também o tempo que o comando mostra.
- **Sem base marcada, a Face e a Órbita têm a ficha «Sem base marcada»**, com a cota do alvo, de onde
  contam as alturas do ficheiro.
- **A checklist em branco tem uma linha por voo do plano**, e não pede imagens nem GCP com o
  magnetómetro. O corredor deixa de dizer que não se divide por bateria, e a bateria mínima de 30 %
  deixa de contradizer a reserva de 15–20 %.
- **Circular em vários voos: o tempo e a distância são a soma dos ficheiros**; a rota inteira dava
  mais «tempo na missão» do que o total. O aviso da bateria conta com o trânsito do pior ponto da
  zona de descolagem, como a ficha.
- **Circular em vários voos: cada voo cabe no tempo útil, com a ida e a volta.** A divisão contava
  duas vezes a ida, sem o raio da zona de descolagem, e um voo que acabava longe da base chegava a
  104 % da bateria. Conta agora o mesmo que o relatório e o preflight. **Só mudam as rotas das
  divisões em que algum voo passava**, que podem ter mais um voo: exporte-as de novo. Um círculo que
  sozinho não cabe continua a ter o aviso.
- **Face e Órbita com base de descolagem: a bateria conta a ida e a volta.** O aviso do preflight, as
  métricas e o resumo do projecto contavam só a rota, menos do que o relatório e a ficha de campo. Na
  órbita, o painel diz o tempo do nível mais longo, e o aviso diz quando nem um KMZ por nível cabe
  na bateria. Sem base escolhida nada muda, e os ficheiros são os mesmos.
- **Corredor dividido por bateria, com bases marcadas: cada voo cabe com a ida e a volta.** A divisão
  contava só o troço, e um voo longe da base passava o tempo útil. Quando algum passa, o eixo corta-se
  em mais troços; os que uma base longe de mais não deixa caber ficam inteiros, com o aviso. **Só
  mudam as rotas dessas divisões**: exporte-as de novo. Os voos já feitos delas ficam no registo da
  checklist como do plano anterior. Sem bases, ou se tudo já cabia, nada muda.
- **A 200 % de zoom, e num telemóvel, a página não transborda**: exportar e desenhar ficam à vista.
- O mapa do relatório tem escala e norte; o cabeçalho da tabela dos voos não fica sozinho no fundo
  da folha; a régua da zona de descolagem não sai cortada; a página diz a língua escolhida.
- Uma zona «Não sobrevoar» fora da área deixa de dizer que fica uma faixa por levantar.
- Face a entrar no relevo: o aviso diz também para a traçar a começar pela ponta mais alta do pé.

### Corrigido (zonas a não sobrevoar)

- **Uma zona cortada pelo contorno da área volta inteira quando passa a «Não sobrevoar».** Uma zona
  que atravessa o contorno, «Não levantar», fica só com a parte de dentro. Marcada depois «Não
  sobrevoar», ficava cortada, e a rota podia entrar no obstáculo verdadeiro sem aviso. A forma
  desenhada ou importada guarda-se agora com o projecto. Um projecto antigo não a tem: a aplicação
  avisa que a zona parece cortada e não garante a distância.
- **Na Órbita e na Face, a ida ou a volta da base por cima de uma zona «Não sobrevoar» avisa**, como
  no Corredor e no Circular. Não diziam nada, e a órbita aparecia «Pronto a exportar». Sem base
  marcada, e com uma zona ao alcance, a aplicação diz que não sabe por onde a aeronave vai.
- **Nos quatro modos, a ida ou a volta que passa a menos da distância pedida de uma zona, sem a
  cruzar, avisa com a distância medida.** Num corredor partido em voos, cada um conta com a sua
  base; no Circular e na Órbita contam também os ficheiros por bloco e por nível.
- **Com distâncias pequenas (1 a 5 m), a curva deixa de cortar o canto para dentro da distância
  pedida.** Num levantamento com magnetómetro a aeronave começa a virar antes do ponto. O contorno
  só se verificava a direito: com 2 m pedidos, passava a 0,7 m, com um aviso que dava o conselho
  errado. Os pontos do contorno vão agora mais fora quando a curva o pede; as curvas do KMZ não
  mudam. Se nenhum contorno servir, a aplicação avisa com a distância a que a curva passa e deixa
  exportar. Uma curva que entra na própria zona continua a bloquear.
- **Uma base numa reentrância estreita de uma zona dá a razão certa**: não há saída à distância
  pedida, e diz-se a maior com que há. Dizia-se que a base estava a menos dessa distância, mesmo a
  120 m. Uma base entre 1 e 1,05 vezes a distância pedida (a 10,2 m, com 10) deixa de bloquear.
- **Quando é a figura de calibração que cruza uma zona, a mensagem di-lo** e dá os remédios que
  servem: mudar o ponto ou reduzir o lado dos quadrados. Mandava mudar a orientação das linhas, a
  divisão ou a distância, e nada disso resolvia.
- **Zonas que tapam a área toda dizem-se.** O preflight pedia para definir a área, e o cartão dizia
  que «só o pedaço maior tem linhas» sem haver nenhuma.
- **O rótulo «fora do plano» deixa de ficar por baixo da pega de mover a área e dos números das
  zonas.**
- **O contorno de uma zona deixa descolar a 3 m da marca, quando há por onde.** O aviso «descole a
  menos de 1 m da marca» aparecia muitas vezes, porque o primeiro ponto ficava encostado ao limite;
  o contorno vai agora um pouco mais fora. A distância à zona não diminui.
- **Um círculo pequeno, ou uma faixa que acaba ao pé do começo, aceita o clique.** Um clique em cima
  da marca de um vértice já posto não fazia nada, e nada o dizia.
- **O que um ficheiro de zonas trazia e não entrou fica escrito no cartão**, até se fechar ou se ler
  outro. Só se dizia numa mensagem do mapa, que sai sozinha.
- **O cartão das zonas diz que a distância mínima é 1 m**: um 0,5 passava a 1 sem explicação.
- **A mensagem de uma zona muda quando se lhe muda a marca**: continuava a dizer «Não levantar».
### Corrigido (exportação e câmaras: P1 e L3 no M400)

- **No circular em vários voos, «Exportar para o Pilot 2» descarrega um KMZ por voo**, num ZIP, como na
  área. Escrevia a missão inteira num só ficheiro (85 a 104 min) ao lado de «Voos 3». A rota num só KMZ
  fica à parte e diz os minutos que leva. O preflight conta a bateria e os waypoints por ficheiro.
- **Órbita: cada KMZ por nível começa na inclinação do seu nível.** O segundo e o terceiro rodavam
  primeiro o gimbal para a do primeiro.
- **A face e a órbita acima do tempo útil dizem o que se pode fazer nelas**; mandavam dividir em blocos,
  e não há essa divisão. O aviso de subida da órbita e da face deixa de falar da tolerância do terreno.
- **A L3 sem a calibração do IMU grava só as linhas.** Com o contorno de uma zona «Não sobrevoar» no
  caminho da base, gravava também a ida e a volta. A nota do preflight deixa de falar em «0 min de
  calibração» e diz o que se grava.
- **Um voo do mosaico que começa onde o anterior acaba já não perde a primeira linha.** Com
  seguimento de terreno, o ficheiro começava no fim dela. Valia para todas as câmaras.
- **A inclinação na face e nos pontos de inspecção vai até onde o gimbal do sensor chega** (na P1, −120° a
  +30°), e o painel di-lo.
- **A gaveta do voo mostra só o que o sensor usa.** Com a L3 deixam de aparecer a inclinação do gimbal,
  o disparo e o rumo: o ficheiro leva sempre os do Pilot 2, e o painel diz quais. O relatório imprimia
  os valores escritos para outra câmara. O prolongamento não desce dos 30 m que a L3 voa.
- **Mudar a taxa de impulsos, os retornos ou o varrimento da L3 com voos feitos pergunta antes.** Os
  registos anteriores, que não os guardavam, continuam a valer.
- **A densidade pedida abaixo do que se consegue diz o que a limita**, a velocidade das fotos da L3 ou a
  da aeronave. O aviso de chão por varrer já não traz «a — m do terreno», nem o do tecto «300 m acima
  de 300 m». A inspecção com a L3 tem o botão desligado e a razão ao lado.
- **Quando a câmara não acompanha o disparo, a aplicação baixa a velocidade e di-lo.** A P1 a 50 m,
  85/70 e 15 m/s pede uma foto a cada 0,34 s e só faz uma a cada 0,7 s: saía metade das fotos. Voa
  agora a 7,2 m/s, com a sobreposição pedida, e o painel diz «Voa a 7.2 m/s (pedidos 15)». O KMZ, os
  tempos, a divisão por baterias, as fotos, o relatório e as fichas contam com essa velocidade. A
  escrita fica guardada, e volta a valer se a altura ou a sobreposição a deixarem. Vale na área, no
  corredor, no circular e na órbita.
- **Um projecto antigo que pedia mais do que a câmara dá pode abrir com outra divisão em voos.** Um voo
  feito que já não corresponda a nenhum bloco fica guardado, em «Operação do dia», e o painel avisa.
- **Quando nem a velocidade mínima chega, ou numa câmara «Personalizada»**, cujo intervalo não se
  conhece, as fotos e a sobreposição mostradas são as que a câmara consegue tirar, com «limite da
  câmara» e um aviso que diz o que mudar.
- **A parar em todos os waypoints já não há avisos de intervalo nem de arrastamento**, e o corredor, o
  circular e a órbita passam a ter o de arrastamento.
- **O número de fotos é o do ficheiro**: conta-se na rota 3D e com o intervalo arredondado que se escreve.
  Saíam até 7 % a menos.
- **O pior GSD e a maior altura são os das linhas como se voam**, e não a altura pedida mais a tolerância.
- O aviso de waypoints demasiado juntos diz o limite que aplica, 2.1 m.
- **A P1 tem a lente por escolher: 24, 35 ou 50 mm**, no cartão da missão e nos outros modos. O GSD, a
  pegada, as linhas e o intervalo seguem-na, e o nome da aeronave na ficha e na checklist diz qual é. Os
  projectos gravados abrem com a de 35 mm. O KMZ não diz a lente ao Pilot 2.
- **Uma câmara «Personalizada» declarada como P1 no M400 leva o foco no arranque da P1.** Perdia-o, com o
  `payloadParam`, sem aviso.
- **«Multiespectral» só se oferece à câmara personalizada**; as do catálogo não têm essas bandas.
- **Dupla grelha com passagem nadir: mostra-se também o GSD das passagens oblíquas.**
- **O resumo e as Métricas dizem os mesmos conjuntos de baterias**; sem divisão em voos o resumo mostrava
  «—». «Sem trocas de bateria…» passa a «O tempo não conta as trocas de bateria…».
- **O relatório e a ficha de campo dizem que câmara o KMZ declara no lugar do magnetómetro**: no M400, a H30
  (82/0), que está por verificar no Pilot 2 sem ela montada. O ficheiro não muda.
- **Face: um canto para dentro fica fotografado com qualquer lente e sobreposição.** Com 50 mm a 25 m
  ficavam 6 m de parede sem nenhuma fotografia a 70 %, e 14 m a 80 %, sem aviso. A câmara roda agora
  por passos à volta do canto, com mais umas fotografias por passagem. Se não houver espaço para
  rodar, o painel e o preflight dizem quantos metros de parede faltam.
- **Com «Disparo por waypoint», a câmara acompanha todas as fotos.** Numa linha curta os passos saíam
  mais curtos do que o intervalo, e a P1, que faz uma foto a cada 0,7 s, tinha pontos a 0,45 s. As fotos
  dessa linha ficam agora ao passo que a câmara dá e passam das pontas, menos de um intervalo ao todo, e
  nunca para dentro de uma zona a não sobrevoar. No corredor, também nos cantos. A velocidade não muda.
- **Na junta entre dois voos a sobreposição frontal é a pedida.** Na Quadrícula e na Bateria sem margem, a
  linha que passa de um voo para o seguinte ficava com até dois intervalos sem fotografias: 48 a 61 % onde
  se pediam 70 a 80 %. As fotos ficam centradas em cada linha. A rota, o tempo, os blocos e os voos feitos
  não mudam; o KMZ leva até mais um ponto por linha, sem paragem, e deixa de fotografar nas viragens.
### Corrigido (desenhar e editar no mapa, abrir projectos)

- **Com várias bases e uma rota só, a aplicação diz de qual se descola.** O ficheiro só vale da base
  mais próxima, e o painel dizia «sem voos» em todas. O voo `A-1` aparece agora no painel das bases,
  no mapa, nas métricas, no preflight e no nome do ficheiro (`…_A-1.kmz`). Se de outra base marcada a
  recta até à rota cruza uma zona «Não sobrevoar», ou passa perto de mais, o preflight avisa para não
  descolar dela. O mesmo no Corredor, no Circular, na Face e na Órbita (nestas duas, com a descolagem
  numa base); os ficheiros de vários voos levam `_base-A`. Com uma só base os nomes não mudam.
- **O botão direito num vértice já não o remove com outra ferramenta na mão** (marcar base, pontos,
  régua). Sem ferramenta, continua a remover.
- **A pega de mover a área deixa de tapar um vértice**: com uma zona no centro da área, o arrasto do
  vértice levava a área. A pega passa para o lado, como já fazia com o pino de uma base; a de rodar
  também.
- **Um Ctrl+Z já não desfaz duas deslocações.** Com as setas na pega da área ou num vértice, depois de
  um Ctrl+Z, a deslocação seguinte juntava-se à de antes, e o Ctrl+Z a seguir tirava as duas. O mesmo
  no raio de uma base e nas medidas da forma.
- **O Ctrl+Z depois de importar diz «área importada»** ou «zona Z1 importada». Dizia «desenhada».
- **Começar a desenhar outra área já não apaga a que lá está do projecto gravado.** Com um vértice
  posto, recarregar a página perdia a área, e «Guardar projecto» escrevia-a vazia. Agora fica no
  projecto, esbatida no mapa, até se concluir a nova; a pergunta dos voos feitos vem ao concluir, e
  um Ctrl+Z traz a de antes. «Quadrado» seguido de Esc também já não muda as medidas do rectângulo.
- **As teclas são da janela aberta.** Fechar a Configuração, a Ajuda ou uma gaveta com Esc cancelava
  também o desenho a meio, e Backspace, Delete e Ctrl+Z tiravam-lhe vértices ou desfaziam a área sem
  se ver. Por trás de uma janela, da checklist ou de uma gaveta, o mapa já não as recebe.
- **«Abrir projecto» pergunta antes de substituir trabalho que não está em nenhum ficheiro**, com
  «Guardar primeiro», «Abrir sem guardar» e «Cancelar». Depois de abrir, «Desfazer» ou Ctrl+Z trazem
  o de antes, com a checklist que lá estava. O cabeçalho passa a dizer «só no browser» ou «em
  ficheiro», em vez de «gravado»; um voo marcado depois de guardar também conta, para os dois.
- **Um ângulo para lá do fim do campo dá a volta ao círculo, e não pára no limite.** «Rodar» 270
  rodava 180°. Agora são −90°, e o campo mostra-o. O mesmo na orientação do rectângulo e da
  quadrícula, no azimute das faixas, no rumo fixo e na direcção das estruturas.
- **Uma área sem tamanho já não passa no preflight.** Três vértices em linha (0,00 ha), ou uma tira
  de centímetros, davam «pode exportar». Abaixo de 25 m², ou de 1 m de largura, o desenho não se
  conclui, a edição e a importação recusam-se, e um projecto gravado assim fica bloqueado.
- **As coordenadas do vértice seleccionado lêem-se inteiras num ecrã pequeno** (1000 × 600, ou o
  browser com zoom de 150 %). Os rótulos passam para cima dos campos, e se não houver sítio para a
  caixa sem tapar o vértice ou a barra de desenho, o mapa sobe.
- **Um vértice arrastado não fica em cima do vizinho.** A 0,46 m aceitava-se, e escrito não. Agora
  são 0,5 m para os dois, na área e nas zonas.
- **Pormenores do mapa ao desenhar.** Shift+clique já não selecciona o texto da página; o comprimento
  da linha de base não tapa a profundidade; a legenda não tapa os «Primeiros passos»; a dica da pega
  de mover lê-se inteira; em inglês, a atribuição das imagens e «WGS84 (degrees)» estão em inglês; um
  .zip que não se lê diz o que fazer, em vez de «but-unzip~2».
- **As pegas de mover e de rodar a área não ficam por baixo de nada.** Com um cartão ou uma base por
  cima, passam para outro lado: ao longe, o arrasto da pega do centro levava a base.
- **Um clique na escala do mapa já não põe um vértice.**
- **A área acabada de desenhar vê-se toda.** Se parte dela ficava fora do mapa ou por baixo das
  métricas, o mapa enquadra-a; se já se vê, não se mexe. Um vértice escrito em coordenadas também
  não fica por baixo da barra das medidas, que num ecrã estreito tapa metade do que tapava.
- **O cabeçalho fica numa linha** entre 1200 e 1440 px de largura.
- **Um dedo parado num vértice já não o remove.** Ao fim de 0,6 s o vértice saía, também quando a
  seguir se arrastava. Agora um toque longo selecciona-o e abre a caixa dele, onde está «Remover
  vértice». Com o rato, o clique direito continua a remover.
- **O mapa pelo teclado e com leitor de ecrã.** O primeiro Tab da página é «Saltar para o mapa», que
  leva à barra de desenho (chegar a «Polígono» pedia 34 Tabs). Anunciam-se a área concluída, com os
  vértices e os hectares, e o sítio a que as setas levam um vértice ou a área.
- **O ecrã diz quanto as distâncias diferem das coordenadas PT-TM06.** O «?» da caixa do vértice e da
  barra das medidas, e a Ajuda: 1000 m escritos são 998 a 999 m para norte e 1002 a 1003 m para leste.

### Corrigido (geofísica: números, relatório, checklist e bases)

- **ED50: os «até 5 m» do cartão estão medidos.** Contra a grelha do IGN espanhol, o erro no
  continente é de 2,1 m em média e 4,4 m no máximo. O PROJ usa por omissão outros parâmetros e
  põe o mesmo ficheiro até 9,4 m ao lado; são esses que não batem certo com a grelha (METODOS,
  secção 13). As coordenadas importadas não mudam.
- **Foto por waypoint, linhas curtas entre zonas a não sobrevoar.** Com uma zona em cada ponta,
  as fotografias não podiam passar das pontas da linha e ficavam mais juntas do que a câmara
  dispara, sem nada o dizer. O preflight avisa: quantas linhas são, o tempo entre fotografias e
  o que fazer.
- **Uma área vinda de um ficheiro com vários polígonos continua a dizer que só usou o maior.** Só se
  dizia ao importar, e perdia-se ao recarregar. Vai agora no projecto, no cartão da área, no
  preflight e no relatório, com quantos ficaram de fora.
- **Outra altura ou outro espaçamento já não põem por voar o voo de calibração feito.** O ficheiro
  dele é o mesmo: contam a altura da figura, o lado e o rumo. Sem o seguimento de terreno a figura
  voa-se à altura do levantamento, e aí a altura conta.
- **Mudando só a altura, a checklist ganha uma linha para cada voo a repetir.** Com os outros voos
  por fazer na mesma, os feitos passavam a história e os que os substituem ficavam sem linha.
- **Uma figura de calibração em cima de uma zona dá um bloqueio só, com o conselho certo.** As
  ligações com que a figura tentava contornar a zona contavam como linhas do levantamento, e o
  primeiro bloqueio mandava mudar a orientação ou a divisão, o que não resolvia.
- **O «Tempo total» é o mesmo número em todo o lado**, e diz o que conta: «com deslocações e 2 min
  no chão por voo». O relatório somava os voos sem o tempo no chão com as palavras das métricas
  (5 h 48 min contra 6 h 20 min). A soma dos voos chama-se agora «em bateria».
- **A distância de cada voo é a do KMZ**, na tabela dos voos, no dia e no relatório, e soma a
  «Distância total». Era só a das linhas, 21 a 27 % abaixo do ficheiro. Com o magnetómetro, a
  coluna «Linhas» dá o comprimento das linhas à parte.
- **A impressão do projecto (SHA-256) no relatório é a do ficheiro que se grava**; era a do mesmo
  conteúdo sem a indentação, e nunca batia certo com o ficheiro. Conta com a checklist e os voos
  feitos que o ficheiro leva: muda ao marcar um voo.
- **O intervalo de disparo mostrado é o que vai para o ficheiro**: 5,4 m, e não 5,5, porque o
  ficheiro corta à décima. O GSD da ficha e do relatório tem duas casas nos dois sítios.
- **O relatório explica a soma das áreas dos voos** quando não é a da área: é a das linhas, o
  comprimento vezes o espaçamento.
- **O relatório e a ficha de campo dizem os parâmetros do sensor.** Com o magnetómetro: linhas de
  controlo, uma medida a cada quantos metros, linhas repetidas entre voos, voo de calibração e em
  que voo vai, e nada de câmara (saíam sobreposição 80/70 %, gimbal e «GSD —»). Com a L3: impulsos,
  retornos, varrimento, calibração do IMU e as fotos como o ficheiro as leva (uma a cada 2 s, 76 %
  e não os 80 % pedidos). Com uma câmara, também o disparo.
- **O relatório tem as zonas de exclusão**, com o número, o tipo, a distância e que voos as
  contornam, e diz que voos já estão feitos.
- **O mapa do relatório mostra as zonas, o que ficou fora do plano, as zonas de descolagem e o
  trânsito que contorna**, com legenda, e enquadra tudo: cortava o voo de calibração e as bases.
  «Não sobrevoar» e «Não levantar» distinguem-se numa cópia a preto e branco.
- **A vista 3D mostra as zonas de exclusão**, com o número: as de «Não sobrevoar» têm um muro até à
  altura do voo. Uma linha na legenda liga-as e desliga-as.
- **A checklist só pergunta o que o payload tem.** Com o magnetómetro saíam itens críticos de
  fotografia; entram o voo de calibração feito e a descolagem no ponto da base. Com a L3 sai a
  bateria própria do scanner. Uma checklist já começada mantém o que estava marcado.
- **«Propor bases» dá cada voo à base que o vê de mais perto**, sem máximo de voos por base. Numa área
  de 153 ha, cinco voos à volta da B pertenciam à A. Os voos seguem as bases quando se arrastam;
  antes ficavam presos à da proposta.
- **A proposta explica-se**: que bases ficam sem voos, e porque há duas perto uma da outra.
- **«Atribuir voos à base mais próxima»**, no cartão 5, desfaz as atribuições, todas ou uma a uma.
- **O aviso das atribuições perdidas não fala de atribuições manuais que não houve.**
- **Os voos distinguem-se no mapa sem ser só pela cor**, que se repete da nona base em diante: cheio,
  tracejado e ponteado, à vez. Os rótulos fogem dos vértices e das bases.
- **Fora do alcance visual por causa do contorno de uma zona, o aviso di-lo.** Mandava aproximar a base
  sem dizer a causa.
- **O aviso de folga deixa de sair em todas as missões baixas do magnetómetro.** A 10–15 m por norma, conta
  agora a altura pedida menos a tolerância, também no perfil de elevação. Com «Seguir terreno» ligado,
  já não manda ligá-lo.
- **«Altura relativa mínima» é um aviso só, com os voos a que se refere.** Saía um por voo, sem dizer qual.
- **Um botão de exportar apagado diz porquê**, na dica e ao leitor de ecrã, também o de «Exportar só o
  voo de calibração».
- **Sem relevo, o preflight só diz que falta o relevo.** Bloqueava com «A rota cruza uma zona» e «Não há
  caminho», que saíam assim que ele chegava: é ele que deixa contornar as zonas.
- **Em «Bateria» e na quadrícula, o aviso dos voos por ligar não manda ligar a sobreposição**, que ali não
  existe.
- **O cartão 4 não diz que a área cabe numa só faixa quando ainda não há área.**
- **O Ctrl+Z e o Ctrl+Y dizem o que desfizeram ou refizeram**, por cima do mapa: «Anulado: base B posta».
  Depois de mudar um parâmetro, que só entra no histórico quando põe voos feitos por voar, saía uma base
  sem uma palavra.
- **O que já se voou fica no mapa quando os voos mudam**, às riscas verdes, com o nome do voo («A-1 já
  voado»). Depois de «Continuar» desaparecia, e podia voar-se outra vez ou deixar um buraco. Cada voo novo
  em cima desse chão diz quanto («já voado 40 %»), no mapa e na operação do dia. A legenda esconde-o.
- **A pergunta dos voos feitos diz quais são**, e não só quantos.
- **«Faixas» é só a divisão em faixas.** As linhas de voo chamam-se «linhas» nas métricas, no relatório, nos
  campos e na ajuda; «Faixas 70» eram 70 linhas.
- **Com margem, dão-se as duas áreas**: «Área desenhada» e «Área com margem», nas métricas, no cartão 7 e no
  relatório. Entre blocos vizinhos, a margem que se voa duas vezes conta uma.
- **Uma zona chama-se Z1 em todo o lado**; no cartão 2 e nas coordenadas era «Zona 1».
- **A barra «Linhas paralelas a este lado» sai do mapa depois de usada**, e não se abre quando o lado se
  escolhe na lista do cartão 3.
- **A checklist impressa leva as três fases** e os grupos recolhidos. Só saía a fase aberta no ecrã: o
  «Durante» e o «Pós-campo» ficavam de fora do papel.
- **A ficha de campo já não sai cortada no papel.** Uma ficha que precisava da letra reduzida para caber numa
  página perdia a redução ao imprimir: faltavam os críticos antes de descolar, o registo dos voos e o rodapé.
  A do magnetómetro deixa de pedir o número de imagens.
- **A operação do dia cabe num ecrã de 1366 × 768**: a missão volta a caber no mapa que sobra, o voo seguinte
  fica à vista dele, e com vários avisos o painel rola inteiro em vez de deixar a lista sem altura.

### Corrigido (gravação, ficheiro de projecto e importação)

- **Recarregar a página na «Checklist de campo» apagava a checklist e o registo de voos da missão.**
  O mesmo ao abrir a ligação `#checklist` num separador novo. A checklist só abre depois de o
  projecto gravado voltar, só grava o que se mexeu e, com duas abertas, junta o que cada uma mudou.
- **O ficheiro de «Guardar projecto» leva a checklist de campo e o registo dos voos feitos.** Aberto
  noutro computador, abria sem nenhum voo feito e sem o dizer. Ao abrir, junta-se ao que o browser
  tem para a mesma missão; se os dois disserem coisas diferentes, pergunta com qual ficar. O formato
  passa à versão 3; os ficheiros das versões 1 e 2 abrem como abriam.
- **O registo de voos acompanha o plano.** Depois de uma mudança ficavam as linhas do plano velho e as
  do novo, com dois A-1, e uma hora escrita numa das velhas dava por feito um voo do novo. As linhas
  voadas ficam, com «plano anterior»; as por voar do plano velho saem.
- **Duas missões com nomes sem letras latinas partilhavam a checklist.** O mesmo entre «Évora» e
  «evora». Cada nome tem agora a sua; as gravadas continuam a abrir-se.
- **Um shapefile em Lisboa Hayford-Gauss entrava 201 m ao lado, e um em Datum 73 cerca de 115 m, sem
  aviso.** O `.prj` não diz como passar do datum antigo para o WGS84; a aplicação passa a usar os seus
  parâmetros, e o cartão diz o sistema e o erro que sobra (até 6 m e 3 m). Vale para áreas, zonas,
  linhas e camadas de referência. Um datum que não se sabe converter pergunta-se.
- **Uma área importada com ar de estar no sítio errado pergunta-se antes de entrar**: latitude e
  longitude trocadas (propõe trocá-las), fora de Portugal, a mais de 50 km do que está no mapa, ou
  com mais de 10 000 ha. As bases e as zonas a mais de 5 km da área nova ficam ou saem, à escolha.
- **Com o mesmo projecto em dois separadores, o mais antigo desfazia o que se mudava no outro**, sem
  aviso. A gravação automática pára nesse, e um aviso por baixo do cabeçalho pergunta qual fica:
  «Carregar a versão mais recente» ou «Ficar com esta (substitui a outra)».
- **Fechar ou recarregar a página logo a seguir a uma alteração já não a perde.** A gravação esperava
  meio segundo e o cabeçalho dizia «gravado» entretanto; agora grava ao sair, e até lá diz «a gravar…».
- **Um ficheiro de projecto com valores fora dos limites abria sem o dizer** (9999 m de altitude
  exportavam-se). Cada número fica com os limites do seu campo, e a nota do cartão 1 diz o que mudou,
  também os campos desconhecidos. Coordenadas que não existem ou contornos com mais de 5000 vértices,
  que deixavam o browser parado, recusam-se com a razão.
- **Com o armazenamento do browser cheio, o trabalho perdia-se quase sem se dizer**: um «não gravado»
  pequeno, e nada para os voos marcados. Um aviso por baixo do cabeçalho fica até voltar a gravar,
  diz o que fazer e guarda o projecto em ficheiro; fechar a página pergunta antes.
- **Um plano de milhares de voos pergunta antes de se calcular**, com os voos, as linhas e os
  quilómetros que daria. 2000 ha com linhas a 5 m deixavam a página parada 18 s.
- **Tocar duas vezes em exportar descarregava o mesmo ficheiro duas vezes.** E o menu diz que o
  «Polígono da área (KML)» leva só o contorno de fora, sem as zonas: o Pilot 2 não aceita buracos.
- **O que a importação faz diz-se no cartão:** quantos vértices ficaram e o desvio máximo, os
  polígonos sem área, e que uma missão KMZ não traz a aeronave nem o sensor. Um ficheiro com a
  extensão errada lê-se pelo que traz dentro.

### Alterado (mapa, zonas e voos feitos)

- **O número de uma zona fica com ela.** Desenhar, importar ou apagar outra renumerava as que lá
  estavam: a Z3 passava a Z4. Um número apagado não volta a ser usado no mesmo projecto. Os
  projectos gravados abrem com os números que tinham.
- **O mapa mostra os voos feitos com a «Operação do dia» fechada**: um visto ao lado do número e as
  linhas esbatidas. Escondem-se na legenda.
- **O pedaço da área que uma zona «Não sobrevoar» deixa sem linhas vê-se às riscas no mapa**, com os
  hectares. O cartão das zonas e a mensagem ao desenhar também o dizem; antes, só o preflight.
- **Escala em metros no mapa**, no canto de baixo à direita.
- **O cursor do ângulo, com voos feitos, mostra o valor «por aplicar» enquanto se arrasta.** Toques
  seguidos nas setas contam todos e dão uma só pergunta: de três, perdiam-se dois.
- **A mensagem de uma zona acabada de desenhar sai sozinha**, salvo com o rato por cima. A de uma
  recusa fica até se fechar.
- **«Zona», na barra do mapa, traz as opções da zona à vista** com o painel rolado para baixo.
- **«Propor bases» tem o símbolo das bases**; o de antes parecia uma espera.

### Corrigido (conjuntos de baterias nas métricas)

- **Uma rota acima do tempo útil dizia «1 necessário».** Uma fachada de 89 min com baterias de 35 pede
  3 conjuntos, os que o resumo do projecto já contava. Valia para a área sem divisão, a face, a
  órbita, o corredor e o circular.

### Corrigido (guião de QA manual, secção 21)

- **A pergunta dos voos marcados feitos abre por cima da Configuração.** Abria por trás dela, e a
  janela parecia presa. Diz o campo pelo nome que ele tem no painel: «Mudar «Altura acima da
  descolagem» põe 12 dos 30 voos feitos por voar.»
- **Com um vértice seleccionado, o lado a âmbar no mapa é o que a caixa muda**, e a caixa diz qual
  («Lado 2→3»). Estava marcado o lado seguinte. O «Alinhar com um lado» usa o mesmo.
- **O Ctrl+Z num campo em que não se escreveu desfaz a última alteração da aplicação.** Logo a
  seguir a «Continuar» não fazia nada. A meio da escrita continua a ser o do campo.
- **O Esc larga qualquer ferramenta da barra, e um clique no botão dela também**, sem apagar a área.
  Com o rectângulo ou o quadrado pelo centro já posto, uma linha em baixo diz que outro clique lhe
  muda o centro.
- **Um desenho novo cancelado a meio devolve a área que lá estava**, com as zonas e as marcas, e não
  fica no histórico.
- **Sem área, o cartão 2 já não diz que ela sai fora do relevo.**
- **A legenda aberta e a mensagem das zonas não tapam** os campos das medidas nem a coluna das
  métricas, também a 1024 × 768. O tipo de bateria lê-se inteiro no cartão 4.
- **Com a base dentro de uma zona, o preflight só diz para mudar a base**: reduzir a distância à
  zona não resolvia. O mesmo para o ponto de calibração.
- **A recusa de pontos de inspecção a menos de 2 m usa os nomes da lista** (P01, P02).
- **A dica da pega de mover diz que zonas ficam no sítio**: as de fora e as que atravessam o contorno.

### Alterado (voos feitos e parâmetros, #279)

- **Mudar um parâmetro com voos marcados feitos também pergunta antes de os pôr por voar**, com o
  que se muda e quantos se perdem. Vale para
  os parâmetros de voo, a aeronave e o sensor, a bateria, a divisão e as células, as bases, o voo
  de calibração, o seguimento de terreno, a segurança, a Configuração, os modelos de missão, a
  passagem entre Área e Geofísica e o nome da missão. A mudança que não perde nenhum faz-se logo.
- **A pergunta é uma por gesto**: num campo, ao sair dele ou com Enter; num cursor, ao largar; num
  modelo, uma com o total. «Cancelar» repõe o valor no campo e o foco.
- **Ctrl+Z repõe um parâmetro que se confirmou na pergunta**, e com ele as marcas. O Ctrl+Z e o
  Ctrl+Y não perguntam. Os outros parâmetros continuam fora do histórico.

### Alterado (README, ajuda e guias, #274, #279, #280, #283)

- **A ajuda da aplicação tem tópicos novos**: medidas certas ao desenhar, prender o cursor,
  camadas de referência e régua, corrigir, mover e rodar a área, zonas de exclusão, ida e volta
  da base, Geofísica e uma lista das teclas. A pesquisa encontra-os.
- **Os dois README seguem a ordem do trabalho e têm as mesmas secções**: área, zonas, parâmetros,
  bases e voos, preflight, exportação e dia de voo. Uma parte nova diz o que ainda não foi voado
  nem testado, e o que a aplicação não controla. Dizia-se que o corredor não se divide por
  bateria: divide-se.
- **O guia da missão de área e o protocolo de QA cobrem o desenho, as zonas e o trânsito.**

### Acrescentado (voos feitos, refazer, pegas e camada de referência, #279, #280)

- **Mexer na área com voos marcados feitos pergunta antes de os pôr por voar**, com quantos
  se perdem: ao arrastar ou rodar a área, num vértice, numa zona, nos campos da âncora, ao
  desenhar outra vez, importar ou limpar. «Cancelar» deixa a área e as marcas como estavam. A
  mudança que não perde nenhum faz-se sem pergunta.
- **Ctrl+Y e Ctrl+Shift+Z refazem o que o Ctrl+Z desfez**: área, zonas e marcas, células, bases,
  linhas da face e do corredor, propostas e modelos de missão. Também em «Refazer», ao lado de
  «Anular» e no aviso de um modelo desfeito. Uma alteração nova deita fora o que havia por refazer.
- **As pegas dos vértices, dos pontos intermédios e da área apanham o toque à volta do centro**:
  24 a 28 px com o rato, 32 a 44 px com o dedo. Antes, a zona sensível tinha 12 px e ficava acima e
  à esquerda do vértice. Duas pegas próximas não apanham o toque uma da outra.
- **«Camadas de referência», no cartão 2, mostra no mapa um ficheiro só para ver e prender o
  cursor**: cadastro, caminhos, linhas de um voo anterior, em KML, KMZ, GeoJSON ou shapefile
  (.zip). Podem ser vários; cada um esconde-se na legenda ou no cartão, e escondido não prende.
  Não entram na área, nas zonas, no plano, nas exportações nem no projecto gravado: ao
  recarregar a página, carregam-se outra vez. O limite é de 50 000 vértices em todas juntas e
  30 MB por ficheiro.

### Corrigido (waypoints a menos de 2 m, #283)

- **Dois waypoints seguidos ficam a mais de 2 m um do outro.** A documentação da DJI diz,
  desde Dezembro de 2026, que a aeronave salta um ponto mais perto do que isso. A regra é
  da página, não foi posta à prova em voo.
- **O que muda nas rotas:** a ponta de uma linha colada à da seguinte recua até 4,2 m ao
  longo dela; saem pontos que o relevo pedia perto de outros, com a rota nunca mais baixa do
  que estava; e o contorno de uma zona perde os cantos perto de mais. Com menos de 3,5 m de
  distância a uma zona, as linhas acabam até 0,75 m mais longe dela. Numa linha curta, o
  passo entre fotos por waypoint pode passar um pouco do intervalo pedido.
- **O preflight bloqueia, em todos os modos, uma rota que fique abaixo disso** (era 0,5 m),
  e diz em que voo, onde e o que mudar. Acontece quando os parâmetros pedem fotografias tão
  juntas, como numa fachada a 5 m com 70 % de sobreposição. Um projecto assim continua a
  abrir, mas não se exporta sem o mudar.
- **Dois pontos de inspecção seguidos a menos de 2 m não se exportam**, e a mensagem diz quais.

### Acrescentado (zonas «não sobrevoar» fora da área, #279)

- **Uma zona pode ficar fora da área, ou a atravessar o contorno**: uma casa entre a base e o
  bloco, uma linha eléctrica que passa de um lado ao outro. Desenha-se com as mesmas três formas,
  fica inteira e é sempre «Não sobrevoar». As linhas, as viragens, as linhas de controlo, a
  calibração e o trânsito de e para a base respeitam a distância pedida, e o preflight conta-a
  nos bloqueios e nos avisos que já havia.
- **O cartão 2 diz «fora da área», com a distância, ou «atravessa o contorno»**, e o mapa
  desenha-as com o contorno a tracejado. Os vértices editam-se como os das outras.
- **«Importar zonas» com «Marcar como não sobrevoar» aceita também as de fora**, até 100, as mais
  perto da área. Sem essa escolha continuam a cortar-se pelo contorno.
- **As zonas de fora não se movem com a área** e ficam quando se desenha ou importa outra; saem
  com «Limpar área».

### Alterado (zonas «não sobrevoar» fora da área, #279)

- **Um círculo, uma faixa ou um polígono que saia da área deixa de ser cortado ou recusado**: a
  parte de fora passa a contar para a rota.
- **Uma zona «não sobrevoar» que deixe de caber na área, por se mexer nela ou no contorno, passa
  para as de fora**, em vez de a edição ser recusada ou bloquear o plano.
- Nos outros modos nem a rota nem o trânsito contornam zonas: uma rota que atravesse uma zona
  bloqueia a exportação, um trânsito que a atravesse dá aviso, e as de fora contam. Nada disto
  foi voado.

### Alterado (trânsito entre a base e a rota, #279)

- **A ida da base ao primeiro ponto e a volta do último contornam as zonas «não sobrevoar»**,
  à distância pedida, com pontos a mais no início e no fim da rota de cada KMZ. Antes iam a
  direito, e o preflight só avisava. Vale também para o voo de calibração. O contorno
  vê-se no mapa, a tracejado, e conta no tempo, na bateria e no alcance visual.
- **Sem caminho, a exportação fica bloqueada**, e a mensagem diz o que mudar: a base está
  dentro de uma zona ou perto de mais dela, nenhum contorno serve, ou falta ligar o
  seguimento de terreno.
- **Entre duas zonas «não sobrevoar» muito próximas, a ligação entre linhas passa por fora
  das duas.** Ia e vinha dezenas de vezes de uma para a outra, e podia passar mais perto do
  que a distância pedida.
- **O preflight diz a que distância da marca se pode descolar** e avisa quando há zonas sem
  base marcada.
- **O que a aplicação não controla fica escrito:** um regresso a meio do voo, com o sinal
  perdido, a bateria baixa ou o botão de regresso, vai a direito à altura de regresso, por
  cima das zonas.

### Alterado (rectângulo por um lado e medidas nos outros desenhos, #280)

- **«Rectângulo» desenha-se agora por um lado**: dois cliques para a linha de base, por exemplo
  ao longo de uma estrada, e um terceiro para a profundidade, do lado em que o rato estiver. A
  distância, o azimute e a profundidade também se escrevem. Backspace volta um passo atrás.
- **Pelo centro continua a haver**: «Pelo centro», no cartão 2, com a ferramenta aberta. A escolha
  vale até se fechar a página. O quadrado não mudou.
- **O comprimento, a largura, a orientação, os tamanhos rápidos e a grelha de blocos ficam no
  cartão enquanto a área for um rectângulo ou um quadrado**; saíam com a ferramenta. Mudar um
  deles passa a ser um passo do Ctrl+Z.
- **O eixo do corredor e o pé da face desenham-se com as medidas do polígono**: o rótulo junto do
  cursor, a distância e o azimute escritos, os ângulos de 45° e a prisão a vértices e lados.
- **A barra das medidas recolhe-se** e fica só a distância e o azimute. O que se escreve continua a
  valer.

### Acrescentado (mover, rodar e alinhar a área inteira; importar zonas, #274)

- **A área roda-se inteira, com as zonas e as células**: pela pega por cima dela, no mapa,
  ou pelo ângulo escrito em «Rodar», no cartão 2. O azimute das faixas não muda.
- **Mover a área mostra a tracejado onde ela fica**, e leva também as outras partes do
  ficheiro importado. O deslocamento conta-se em metros: os lados mantêm o comprimento, também
  longe. Com o foco numa das pegas, as setas movem 1 m ou rodam 1°, com Shift 10. Cada gesto é um
  passo do Ctrl+Z.
- **«Alinhar com um lado», nos parâmetros de voo, põe as linhas paralelas ou
  perpendiculares a um lado da área**, a 0,1°. O lado escolhe-se na lista ou com um clique
  nele no mapa; com um vértice seleccionado, é o que se lhe segue.
- **«Importar zonas», no cartão 2, acrescenta os polígonos de um ficheiro a uma área que já
  existe**, sem a substituir. Os que saem da área cortam-se por ela, os de fora não entram, os
  que se sobrepõem a outra zona são recusados, os que só encostam recuam meio metro, e o aviso
  conta-os. Entram «não levantar»; «Marcar
  como não sobrevoar» é uma escolha feita em cada ficheiro.

### Corrigido (pegas dos vértices fora do sítio, #274)

- Com zonas no mapa, as pegas dos vértices da área desenhavam-se abaixo do vértice, 1 px por cada
  ponto intermédio de uma zona, e o vértice largado ficava acima do rato.

### Acrescentado (coordenadas, prisão a vértices e régua, #274)

- **O vértice seleccionado, da área ou de uma zona, tem uma caixa no mapa** com as
  coordenadas dele, em PT-TM06/ETRS89 ou em graus WGS84, e o comprimento e o azimute do
  lado que lá chega. O que se escreve move só esse vértice, com as recusas de um arrasto, e
  o Ctrl+Z desfaz.
- **«Por coordenadas…», na barra do desenho**, escreve o vértice seguinte, ou o primeiro. O
  mapa vai até ele.
- **«Copiar coordenadas»**, na caixa do vértice e no cartão 2, põe na área de transferência
  a lista dos vértices, para colar numa folha de cálculo.
- **Ao desenhar e ao arrastar um vértice, o cursor prende-se aos vértices e lados que já
  existem**, com um anel a âmbar. O Alt solta-o, e «Prender a vértices», na barra, desliga-o
  no desenho.
- **«Régua», na barra do mapa**, dá a distância e o azimute entre dois cliques. Não mexe no
  projecto.

### Alterado (zonas encostadas ao contorno, #274)

- **Um vértice de uma zona encostado ao contorno da área, ou a outra zona, recua meio metro**
  em vez de a zona ser recusada, e o aviso no mapa di-lo.
- As métricas passam para baixo da barra do mapa em ecrãs com menos de 1500 px de largura
  (eram 1360 px): a barra tem mais um botão.

### Acrescentado (medidas ao desenhar a área e as zonas, #274)

- **O polígono da área desenha-se com medidas.** Junto do cursor lêem-se o comprimento e
  o azimute do lado em curso; cada lado já desenhado tem o seu comprimento, e uma barra em
  baixo no mapa dá o perímetro e a área.
- **A distância e o azimute escrevem-se no próprio desenho.** Com um vértice posto, os
  algarismos prendem a distância e o rato só dá a direcção; o Tab passa ao azimute e o
  Enter põe o vértice. Sem nada escrito, o Enter conclui. O Backspace apaga primeiro o que
  se escreveu. A barra tem os mesmos campos e o botão «Pôr vértice», para quem está sem
  rato.
- **Com o Shift, ou com «Ângulos de 45°» na barra, o lado prende-se a múltiplos de 45°** do
  lado anterior; o primeiro, a contar do norte.
- **Com bases marcadas, o desenho mostra até onde se vê de cada uma** (o alcance visual da
  aeronave menos a zona de descolagem) e a distância à mais próxima, a vermelho fora do
  alcance.
- **As zonas de exclusão desenham-se com as mesmas medidas.** Um polígono e uma faixa, com
  a distância e o azimute escritos e os ângulos de 45°; num círculo, os algarismos escrevem
  o raio, que é o do campo do cartão, e o Enter cria-o. O perímetro, o comprimento e a área
  na barra são os da zona, antes de cortada pelo contorno.
- A tecla «6» deixa de afastar o mapa.

### Corrigido (testes E2E: a gravação do projecto espera-se, não se conta)

- **Os E2E que lêem o projecto gravado deixam de falhar com a máquina carregada.** Esperavam
  um tempo fixo pela gravação automática; a aplicação passa a marcar no documento
  (`data-autosave`) quando ela está pendente e quando acaba, e os testes esperam por isso.

### Adicionado (zonas de exclusão desenhadas no mapa, e vértices que se seleccionam, #274)

- **«Desenhar zona», no cartão 2, e «Zona», na barra do mapa, abrem um buraco na área.**
  Um polígono, com os gestos do desenho da área; um círculo, com o centro e um segundo
  clique ou o raio escrito; ou uma faixa ao longo de uma linha, com a largura escrita. Até
  aqui um buraco só vinha num ficheiro importado.
- **Um polígono nasce «não levantar»; um círculo e uma faixa, «não sobrevoar».** Muda-se no
  cartão, como nas zonas importadas.
- **As zonas editam-se no mapa, também as importadas**: arrastar um vértice, inserir outro
  no ponto intermédio, remover com o clique direito. «Apagar a zona», no cartão, tira-a. A
  marca «não sobrevoar» fica sempre na sua zona.
- **Um clique num vértice, da área ou de uma zona, selecciona-o** (a âmbar e maior): as
  setas movem-no 1 m, com Shift 10 m, Delete remove-o e Esc larga-o. Nunca ficam menos de
  três vértices.
- Uma zona fica toda dentro da área, sem se cruzar e sem tocar noutra; o que não puder ser
  é recusado, e o aviso no mapa diz o que fazer. Um círculo ou uma faixa que saiam da área
  cortam-se por ela: **a parte de fora não conta para a rota**.
- O Ctrl+Z desfaz cada desenho, edição, marca ou zona apagada.
- Uma zona numa área de «Rectângulo», «Quadrado» ou grelha deixa a área como desenhada, com
  o contorno e as células, e o aviso di-lo.

### Corrigido (marcas de uma área anterior, #274)

- Desenhar uma área nova, ou «Limpar área», também tira as marcas «não sobrevoar» da
  anterior. Ficavam no projecto e passavam para as zonas que a área nova viesse a ter.

### Corrigido (projecto gravado: as zonas de uma área da âncora e o resto das notas, #264)

- **Um projecto com zonas de exclusão ao lado de uma área gerada por um ponto já não abre
  sem elas.** A área refazia-se do ponto, e as zonas, também as a não sobrevoar,
  desapareciam sem aviso: a rota passava-lhes por cima. A área fica agora como desenhada,
  com o contorno, a grelha e as zonas, e a nota di-lo. Só acontece com ficheiros mexidos à
  mão. Se o ficheiro não tem área nenhuma, as zonas saem e a nota também o diz.
- **A nota «valores corrigidos» e os avisos do motor sem interface passam a ter tudo o que
  se corrige** no tipo de missão, no sensor próprio, nas afinações do payload, nos GCP, nas
  acções de segurança, na versão do WPML, no que se lembra do outro tipo de missão, nos ids
  e nomes das bases e nas bases escolhidas para os blocos. Um campo em falta não dá nota.
- A óptica do sensor próprio e as afinações do LiDAR inválidas passam a corrigir-se;
  chegavam ao plano tal como estavam no ficheiro.
- **A nota diz o nome que o campo tem na interface** («Folga por voo: 90 → 30»), em
  português e em inglês. O nome no ficheiro fica na dica, e à vista só nos campos sem outro.
- O número de GCP e os números da aeronave e da câmara declaradas ficam inteiros ao
  escrevê-los. Com casas decimais, o projecto reabria sem eles.
- `npm run test:e2e` com outro `vite preview` do projecto aberto diz o que se passa, o
  endereço e o PID desse processo e como o parar, logo que o servidor falha. Esperava 30 s e
  dizia só «servidor não respondeu».

### Corrigido («Propor bases» e os voos com aviso, #269)

- **Com relevo, «Propor bases» também procura base para os voos com aviso de visão ou
  de rádio.** Só contava a distância: um voo que a base alcançava, mas com o relevo pelo
  meio, ficava com ela e com o aviso. O critério é o do preflight.
- Se outra base já marcada vê o voo sem aviso, o voo passa para ela, sem base nova.
- Um voo só muda para um sítio que o veja melhor; senão fica onde está, e a proposta diz
  quantos voos continuam com aviso. As bases marcadas não se mexem e as atribuições
  ficam.
- Uma base nova já não leva, só por estar mais perto, um voo que de lá passava a ter
  aviso.
### Alterado (com bases, o voo de calibração é um voo à parte, #268)

- **Com uma base marcada, a calibração do magnetómetro é um voo à parte, a partir
  dela.** Descola da base mais próxima da figura, voa o oito e volta. As alturas contam
  da zona dessa base, e a ida e a volta contam no tempo. É o primeiro voo da lista
  (`A-1`, com a marca «calibração»), e está na ficha e na pasta da base. Antes ia à
  cabeça do primeiro voo das linhas, ou saía do ponto de calibração. Vale em «Linhas»,
  «Blocos», «Área» e sem divisão, onde a missão passa a dois voos.
- Os voos das linhas são os que a missão teria sem a figura.
- **Se a figura não se vê inteira da base, o preflight avisa e propõe «Descolar do ponto
  de calibração».** O voo passa a `CAL-1`, com as alturas a contar do chão desse ponto.
  A escolha grava-se no projecto (`magCalFromPoint`) e desfaz-se no cartão 3, que diz de
  onde o voo descola.
- **«Exportar só o voo de calibração» dá esse mesmo voo**, também em «Bateria» e
  «Quadrícula». O painel diz de onde descolar. O ficheiro não sai se faltar relevo na
  base ou no caminho até à figura, ou se a aeronave entrar no relevo nesse caminho.
- **Um projecto gravado com bases e calibração abre com mais um voo.** Os números dos
  voos mudam: os KMZ já exportados não são os da lista nova. Sem bases, nada muda.
- **As bases postas à mão ficam nos voos que fazem as mesmas linhas**, ao abrir esse
  projecto e ao ligar ou desligar a calibração. O voo da figura não herda nenhuma. No
  registo, um voo de linhas feito continua feito se as linhas forem as mesmas. O antigo
  primeiro voo, que levava a figura, fica por fazer, e também os que ganharam ou
  perderam linhas com a bateria que ela gastava.
- **No magnetómetro, com voos de duas ou três linhas, uma base posta à mão já não passa
  para os voos ao lado** quando a divisão se refaz.

### Corrigido (a página deixa de poder rolar, #264)

- **O cabeçalho já não sai do ecrã.** Um texto para leitores de ecrã no fundo do painel
  e a seta escondida de uma gaveta ficavam fora da sua coluna e esticavam a página
  (1457 px numa janela de 950). Um clique ou um foco podia então rolar a página inteira,
  em vez de só o painel. As colunas do painel passam a conter o que têm dentro, e a seta
  escondida fica no cimo da gaveta.
- Os testes no browser falham quando a página fica a poder rolar, em qualquer cenário, e
  dizem que elemento a esticou. Era a causa de uma falha intermitente no CI.
### Corrigido (desfazer não leva trabalho feito depois, #263)

- **O Ctrl+Z depois de «Repor tudo» já não apaga o projecto novo.** A reposição
  desfaz-se enquanto nada mudou desde ela. À primeira alteração (o nome, um parâmetro,
  a aeronave, um ponto de inspecção, a área…), ou ao fechar o aviso, fica definitiva:
  sai do histórico e o aviso «Desfazer» desaparece. Antes, o Ctrl+Z trazia o projecto
  antigo inteiro por cima do novo, e a gravação automática guardava-o. Ver outro modo ou
  mudar a Configuração não conta.
- O Ctrl+Z fora de um campo de texto, sem nada a desfazer, já não mexe no último campo que
  se escreveu (podia repetir o nome da missão).
- **Desfazer um modelo de missão repõe só os campos que ele mudou e que ainda têm o
  valor que ele lhes deu.** A Geofísica fica como se deixou, também quando se desfaz a
  partir dela. Ficam a versão do WPML escolhida depois, a afinação de outro payload e o
  sensor próprio. A versão do WPML podia voltar da 1.0.6 à 1.0.2 sem aviso, e mudava o
  ficheiro exportado.
- O mesmo vale para a divisão nos outros passos aplicados de uma vez (a folga do
  preflight e «Usar», em «Comparar divisões»): um campo mudado à mão depois fica.

### Corrigido (projecto gravado, #264)

- **Mais valores inválidos entram na nota «valores corrigidos»** do cartão 1, e nos avisos
  do motor sem interface: a âncora, as bases, os pontos de inspecção, a duração de
  bateria por combinação e uma aeronave, um payload ou um suporte que não são do
  catálogo. Só acontece com ficheiros mexidos à mão; mudavam ou desapareciam sem aviso.
- **Uma âncora inválida já não muda a área.** Com um contorno gravado, vale o contorno, e
  a área passa a contar como desenhada. Abria com um rectângulo de 500 m por cima.
- **Um ficheiro com os buracos ou as células que não são uma lista recusa-se**, como os
  de coordenadas inválidas. Abria sem as zonas a não sobrevoar.
- A duração de bateria por combinação escrita em texto («24») lê-se como número; dava a do
  catálogo, mais longa.
- A grelha da âncora tem 800 células, no máximo; uma de 3000 × 3000 esgotava a memória.
- Com uma área da âncora e células no mesmo ficheiro, o painel e o motor dão o mesmo
  plano: as células refazem-se da âncora e as do ficheiro saem, com nota.
- **O ficheiro de relevo de um projecto já não passa para outro aberto por cima.** Ficava
  gravado no segundo, que perdia a memória de o seu ser um MDS. Se o projecto que se
  abre grava um ficheiro com o mesmo nome, o que está carregado fica; senão, descarrega-se o
  relevo global até se importar o dele.
- Os passos do guia saltados ou confirmados e o aviso do modelo aplicado limpam-se ao
  abrir outro projecto.
### Corrigido (magnetómetro: o ficheiro avulso de calibração, #261, e a figura na bateria, #264)

- **«Exportar só o voo de calibração» recusa o ficheiro quando falta relevo debaixo de
  parte da figura.** Só se via o ponto do centro: onde o relevo acabava, a figura
  seguia à última cota conhecida, e numa encosta saía mais baixa do que o pedido, ou
  mesmo dentro do terreno. Também não sai se a figura atravessar uma zona a não
  sobrevoar ou entrar no relevo. A aplicação diz porquê. **Os ficheiros
  `_calibracao.kmz` já exportados com o ponto perto do limite do relevo devem ser
  exportados de novo.**
- **O relevo a carregar inclui a figura de calibração em todas as divisões.** Em
  «Bateria» e «Quadrícula» pedia-se só o das linhas.
- **Em «Bateria» e «Quadrícula» o preflight verifica o voo de calibração avulso:**
  relevo em falta, zonas a não sobrevoar, folga ao solo e alcance visual. São avisos,
  porque a missão não leva a figura e continua a poder exportar-se.
- **O alcance visual mede-se na rota que se exporta, com o contorno das zonas a não
  sobrevoar.** Um voo que só passava do alcance no contorno não avisava. Vale para
  todos os sensores: uma missão com zonas pode passar a ter avisos de alcance.
- **A figura de calibração que não cabe na bateria com as linhas faz um voo só seu.**
  O primeiro voo ficava acima do tempo útil com a figura e uma só linha, ou a figura
  separava as duas passagens das linhas nos dois sentidos. Pode haver mais um voo; se
  separar não encurtar nada, fica como estava. **Missões com pouca bateria podem ter
  outra divisão:** confira os voos antes de voltar a exportar.
### Corrigido (folga automática da «Bateria», #262)

- **Aceitar «Propor bases» já não muda os blocos.** As bases novas encurtavam a
  deslocação, a folga automática diminuía, os blocos cresciam, e ficavam voos fora do
  alcance visual das bases acabadas de propor. A divisão passa a escolher a folga só com
  as bases que o operador marcou. As propostas gravam-se marcadas no projecto
  (`proposed`), também depois de arrastadas. Num projecto gravado antes, as bases contam
  todas, como até aqui.
- **Quando é o alcance visual que limita os blocos, a divisão baixa o lado máximo.** A
  folga por voo não mudava esses blocos, e os voos ficavam acima do tempo útil. O cartão
  e uma nota do preflight dizem o lado aplicado, que não se grava no projecto. Se isso
  pedir muitos mais voos, fica o aviso, com um botão que o faz.
- **O botão do aviso da bateria propõe a folga ou o lado máximo**, e só aparece quando
  com isso cabem todos os voos.
- **A procura da folga é mais curta.** Não se fazem as divisões que não podem servir nem
  as repetidas: numa área em L de 1,5 km, com a base a 1,5 km, a folga automática
  acrescentava 1,1 s a cada alteração e deixa de acrescentar tempo que se note. Em
  alguns casos a folga escolhida não é a mesma de antes, e os blocos de um projecto
  gravado podem mudar.

### Alterado (até 800 células numa divisão, #230)

- **Uma divisão pode ter 800 células; eram 400.** Com 500 m de alcance visual, uma
  área de 10 × 10 km já se divide em voos que se vêem inteiros. Antes ficava um lado
  maior, com voos fora do alcance, ou a divisão era recusada.
- As divisões em que o lado tem de baixar para caber no alcance visual calculam-se mais
  depressa, e desligar uma célula numa área com muitas bases leva cerca de metade do
  tempo.

### Alterado (magnetómetro: o voo de calibração e o alcance visual, #229)

- **Por «Linhas», uma figura de calibração longe das linhas faz um voo só seu.**
  Quando leva o primeiro voo para fora do alcance visual, passa para um voo de
  calibração, o primeiro, com a marca «calibração» na lista e o ficheiro a acabar em
  `-cal`, como em «Blocos». Os outros voos são os que a missão teria sem ela. Ao pé
  das linhas nada muda.
- **O alcance do voo só de calibração mede-se do ponto de calibração**, em «Linhas» e
  em «Blocos», e não de qualquer ponto da zona de descolagem. Avisa se o alcance
  for menor do que o raio da figura.
- **O voo só de calibração descola do ponto de calibração, e não de uma base.** As
  alturas do ficheiro contam do chão desse ponto, e a deslocação deixa de incluir a
  ida e volta à base. O preflight diz ao piloto para descolar e ficar lá, e bloqueia
  se o ponto não tiver relevo. Com bases é o voo `CAL-1`: não conta para nenhuma, e
  tem a sua ficha, o seu lugar na operação do dia e a pasta `calibracao/` no ZIP por
  base. **Um KMZ de calibração já exportado tem alturas de outra descolagem:
  exporte-o de novo.**
- **«Exportar só o voo de calibração» conta sempre as alturas do ponto de
  calibração**, também quando no plano a figura vai no voo das linhas; contava-as da
  base mais próxima ou, sem bases, da cota mínima da área. O painel diz para descolar
  lá, e sem relevo no ponto o ficheiro não sai. O voo do plano com a figura e as linhas
  não muda. **Os ficheiros avulsos de calibração (`_calibracao.kmz`) já exportados em
  missões com bases devem ser exportados de novo:** descolando do ponto, as alturas
  ficam erradas na diferença de cota entre a base e o ponto. Sem bases, os antigos voam
  mais alto do que o pedido.
- **Um voo que só se vê inteiro porque o relevo reduziu a zona da base tem aviso.**
  É maior do que o alcance deixa com a zona pedida, e o preflight não o dizia.

### Alterado (a divisão por bateria deixa a folga precisa, #228)

- **Câmara ou LiDAR em «Bateria»: quando um voo não cabe no tempo útil, pela
  deslocação à base ou pelo relevo, a divisão deixa sozinha mais folga em cada voo**,
  até caberem todos ou até 30 %. O cartão da divisão e uma nota do preflight dizem a
  folga aplicada e quantos voos dá. Antes era preciso carregar no botão do aviso.
- A «Folga por voo» escrita à mão passa a ser o mínimo. A automática não se grava no
  projecto.
- **Mover uma base ou carregar o relevo pode agora mudar os blocos desta divisão.** As
  células desligadas e as bases à mão passam para os novos por sobreposição. Ligar uma
  célula ou dar outra base a um bloco não os muda: se com ela o voo não couber, fica o
  aviso, com o botão da folga.
- Quando nenhuma folga resolve (base longe de mais), ficam os blocos pedidos e o aviso
  de sempre. O magnetómetro não muda.

### Alterado (o painel e o motor sem interface dão o mesmo, #240)

- **Uma área inválida diz-se como erro do plano.** Com o contorno a cruzar-se, ou
  com menos de três vértices, o cartão 2 e o preflight mostram «Contorno
  inválido», com o que fazer; o preflight dizia só que não havia plano. A
  desenhar não aparece.
- **Câmara ou LiDAR em «Blocos» com seguimento de terreno: o corte conta as
  subidas.** O painel não oferece esta divisão a esses sensores; só chega por um
  ficheiro de projecto. Havia voos acima do tempo útil da bateria.
- **Um relevo que falha ao ler um ponto da rota dá o erro do seguimento de
  terreno**, em vez de valer como ponto sem dados.
- Motor sem interface: um relevo sem cota de referência ou que falha dá um erro
  com nome em `terrainResult` e em `terrainError`, em vez de nulo ou de uma
  excepção; seguir o terreno sem relevo dá `terrain-not-loaded`, e o relatório
  planeado/medido escreve-o. Devolve também o comprimento dos blocos da câmara e
  do LiDAR.

### Alterado (projectos de versões anteriores, #222)

- **Um projecto antigo abre com a divisão de agora.** A divisão da versão que o
  gravou deixa de se refazer. Os blocos desligados e as bases à mão gravados sem
  a divisão a que pertenciam não passam: esses blocos voltam a ser voados, as
  bases são as automáticas, e o cartão 1 pede para os escolher outra vez. A nota
  grava-se com o projecto até ser dispensada. Substitui, para estes ficheiros, o
  que está abaixo em «as escolhas seguem as células e os voos que tinham»; as
  escolhas gravadas com a sua divisão ficam como estavam.
- **Os quadrados por bateria de um projecto antigo dão lugar aos blocos de
  agora ao abrir**, com uma nota; sai o botão «Refazer com blocos rectangulares».
- **Valores inválidos na divisão, na bateria, nos parâmetros ou no seguimento de
  terreno passam à omissão, e o cartão 1 lista os campos corrigidos.** O projecto
  gravado a seguir passa no esquema publicado. Um lado máximo ou um tempo útil
  acima do limite deixam de abrir no limite.
- O motor sem interface devolve o mesmo em `warnings`, e o relatório
  planeado/medido escreve-o. Com um tempo útil inválido, usa o do equipamento e
  não a duração nominal.
- Os formatos antigos passam ao de agora numa só camada
  (`src/mission/projectMigration.js`).
- Esquema do projecto: aceita o disparo por tempo (`params.triggerMode: "time"`),
  que a aplicação já gravava, e o campo novo `divisionNote`.

### Adicionado (repor tudo, #249)

- **«Repor tudo…» recomeça o projecto do zero**, no menu do projecto (o nome da
  missão no cabeçalho, em todos os modos) e no cartão 1, por baixo de «Guardar» e
  «Abrir projecto». Voltam ao início o nome, a aeronave e o sensor, a área e as
  suas zonas, os GCP, as bases, os parâmetros de voo e a divisão, os outros modos,
  os pontos de inspecção, o relevo, o registo de voos e a checklist da missão.
- **Ficam** a Configuração (alcance visual, baterias, zona de descolagem), os
  modelos de missão, a língua e o relevo já descarregado em cache.
- **Pergunta antes e pode desfazer-se:** «Desfazer», no aviso por baixo do
  cabeçalho, ou Ctrl+Z trazem tudo de volta, com o MDT importado e a checklist,
  enquanto não se mudar nada no projecto, nem se fechar o aviso ou recarregar a página.

### Corrigido (desfazer um modelo, minutos do quadrado e relevo que falha)

- **Desfazer um modelo de missão na Área ou na Geofísica repõe só os campos da
  divisão que ele mudou.** A margem às zonas a não sobrevoar, a folga por voo e
  a orientação dos quadrados, mudadas depois de o aplicar, voltavam ao valor de
  antes sem aviso: a margem podia encolher de 45 para 10 m.
- **Os minutos de um quadrado contam a passagem nadir só com a dupla grelha**,
  como o plano. Com ela ligada e a dupla grelha desligada, o cartão dava o
  dobro do tempo.
- **Um relevo que falha ao ler um ponto deixa de fechar o painel.** O ponto fica
  sem relevo, e o preflight bloqueia a rota que lá passe.
- Testes E2E: `preflight-bloqueia-terreno-em-falta` espera pelo texto da falha do
  relevo, em vez de o ler durante uma nova tentativa, e volta a correr em paralelo.

### Adicionado (matriz de missões)

- **A matriz de missões passa para o repositório** (`tools/matriz-missoes/`):
  49 972 combinações planeadas, exportadas e verificadas com `npm run matriz`,
  e um subconjunto fixo de 740 com `npm run matriz:check`, que falha quando as
  contagens de `docs/validacao/matriz-missoes/esperado.json` mudam.

### Corrigido (magnetómetro: cada voo cabe na bateria, #228 e #231)

- **«Bateria» com um buraco ou uma zona a não sobrevoar:** o lado das células
  conta as linhas que a zona parte e a volta que se dá; havia voos até 1,8 min
  acima do tempo útil. As ligações por dentro da célula deixam de gastar o tempo
  da deslocação à base.
- **«Linhas» e «Blocos» com seguimento de terreno:** o corte conta as subidas e o
  contorno das zonas de cada voo.
- **O voo que só leva a figura de calibração** aparece como «calibração» na lista
  dos voos, e o seu ficheiro acaba em `-cal`.

### Corrigido (projectos gravados: as escolhas seguem as células e os voos que tinham)

- **As células desligadas de um projecto antigo ficam as que se desligaram**,
  também quando o ficheiro foi gravado noutra divisão («Linhas», «Área»,
  nenhuma). A divisão antiga refaz-se com as regras da versão que gravou o
  ficheiro (o lado máximo escrito, a margem por bloco), e as escolhas passam
  para a divisão de agora por sobreposição. Ao voltar à «Bateria» ficavam
  desligadas outras células, e as escolhidas voavam-se, sem aviso.
- **Bases atribuídas à mão em «Linhas», «Área», «Blocos» ou sem divisão: a
  aplicação pede para as confirmar.** Os voos de versões anteriores não se
  conseguem refazer, e as bases ficavam no mesmo número com outros voos, sem
  nota. A nota não depende do número da versão, grava-se com o projecto e,
  dispensada, não volta.
- **Onde a divisão de agora é mesmo outra, o cartão diz quantos hectares
  mudaram.** Uma célula inteira religada deixa de passar sem aviso (a tolerância
  era 1 % do total desligado; é 1 % da célula mais pequena), e um número de
  célula que já não existe deixa de deitar fora as outras escolhas.
- Um ficheiro com `split.maxSide` fora dos limites do painel abre com 5000 m, e
  o tempo útil escrito à mão na divisão por bateria grava-se e lê-se.

### Corrigido (mosaico em áreas muito grandes e waypoints junto de zonas)

- **O lado do mosaico é o maior que cabe no alcance visual.** A procura saltava
  lados que cabiam, e pedir um lado menor podia dar muito mais voos (1500 × 1500 m
  com 250 m de alcance: 86 ou 238 voos conforme o lado pedido; agora 86). Numa
  área que só cabia com mais de 400 células ficava o lado pedido, com voos muito
  para lá do alcance e sem nada no cartão (9 × 9 km: 807 m de raio para 400);
  fica o menor lado que o limite deixa, e o cartão e o preflight dizem que voos
  não cabem. **Com 500 m de alcance ou menos alguns mosaicos mudam de lado; com
  1000 m e na «Bateria» com 500 m ou mais nada muda.**
- **Deixa de haver waypoints a menos de 0,5 m junto de uma zona a não
  sobrevoar no mosaico**, que bloqueavam a exportação: as duas filas da mesma
  linha, uma de cada lado de uma aresta, voavam o mesmo troço; e a fiada de
  amarração podia começar onde a última linha acabava.
- **O preflight mede o alcance visual como a divisão**: o alcance menos a zona
  de descolagem. Avisava só acima de 1,01 × o alcance. Nas divisões por
  «Linhas» e por «Área», que voam as linhas inteiras, o aviso passa a recomendar
  a divisão que as corta («Blocos», «Quadrícula» ou «Bateria»); e diz quando o
  alcance é curto para a zona de descolagem escolhida.

### Corrigido (operação do dia: o voo feito)

- **Um voo de uma só linha já fica feito.** O registo comparava áreas, e uma
  linha não tem área.
- **Feito quer dizer a mesma missão voada.** Um bloco de células continuava
  feito depois de mudar a altura, a sobreposição lateral, a dupla grelha ou o
  sensor; agora o registo guarda as linhas, a altura, o espaçamento e o sensor,
  e o voo volta a ficar por fazer se mudarem. **Os registos que já existem
  continuam a valer pela área.**
- Uma linha estragada no registo guardado no browser deixa de impedir a página
  de abrir.

### Corrigido (modelos de missão e textos)

- **Um modelo de missão deixa de levar a altura de RTH e a altura de segurança
  da descolagem**, que dependem do local: aplicá-lo mantém as do projecto.
- No Corredor, dois erros do seguimento de terreno apareciam em código.

### Corrigido (linhas: área por cobrir, waypoints repetidos e contorno das zonas)

- **Uma área estreita deixa de ficar com troços sem linha.** Com as linhas
  quase ao longo de uma área mais estreita do que o espaçamento, cada linha só
  apanhava parte do comprimento: num rectângulo de 1200 × 25 m, com linhas a
  35 m e a 5° do lado comprido, ficavam 114 m em cada 401 sem nenhuma. Aí
  voa-se mais um troço a meio das duas linhas, só onde falta. As linhas que já
  existiam não mudam de sítio, e uma área sem falhas fica com as mesmas.
  **Os projectos gravados com áreas assim abrem com mais linhas.**
- **Dois pedaços da mesma linha que se tocam são uma linha só**, com qualquer
  sensor. Uma linha que roçasse o canto de um buraco, de uma zona ou de uma
  reentrância dava dois waypoints no mesmo ponto, e o preflight bloqueava a
  exportação.
- **O contorno de uma zona a não sobrevoar fica dentro do voo.** Ia sempre
  pelo lado mais curto, que podia levar o voo para fora do seu bloco; vai
  agora pelo lado que fica dentro do que o voo já ocupa, mesmo mais comprido.
  No magnetómetro em «Blocos» o contorno conta para o tamanho do voo.

### Alterado (células de áreas com reentrâncias, buracos ou zonas: ligações por dentro)

- **Numa célula, as ligações entre grelhas e às linhas de controlo ou à fiada
  de amarração procuram ficar dentro dela.** Só no mosaico, na «bateria», na
  grelha da âncora e nas partes importadas, e só em áreas com buraco, zona a
  não sobrevoar ou reentrância: as linhas são as mesmas, muda a ordem, se assim
  se voar menos fora da célula e o voo continuar a caber na bateria. **Numa
  área convexa, e nas divisões por linhas, por área e em «Blocos», a rota não
  muda.**

### Alterado (mosaico e «bateria»: cada voo cabe no alcance visual)

- **Os quadrados do mosaico e os blocos por «bateria» deixam de se juntar ou
  de crescer para lá do alcance visual.** As tiras pequenas juntavam-se ao
  vizinho só pela área, e os blocos por bateria só pelo tempo: numa área de
  1200 × 25 m saía um só voo de 1192 m para 500 m de alcance. Uma junção só se
  faz se o voo se vir inteiro (o menor círculo do voo cabe no alcance menos a
  zona de descolagem); se um quadrado não couber, o lado baixa, e o painel diz
  o lado usado e porquê.
- **Com 1000 m de alcance (M300, M400) e sem margem nada muda.** Com 500 m há
  mais voos onde algum passava do alcance, com o tempo total quase igual: num
  octógono de 2 × 1,9 km com M3E, de 14 para 15 voos (221,8 para 223,4 min).
  **Os projectos gravados abrem com as células novas; as células desligadas e
  as bases passam para elas por sobreposição.**

### Corrigido («bateria» com margem: um voo passava do tempo útil)

- **A divisão por «bateria» conta a margem de todos os lados da célula que dão
  para o contorno.** Contava só um lado em cada direcção: uma tira de 25 m com
  100 m de margem estimava-se em 74 692 m² e voava-se em 305 657 m², e saía um
  voo de 38,4 min para 35 úteis. O que a estimativa recusa mede-se com o plano
  verdadeiro, e o lado baixa até caber.

### Alterado (magnetómetro: em «Blocos» cada voo cabe no alcance visual)

- **Os voos de «Blocos» cortam-se também pelo tamanho**, e não só pela
  bateria: o menor círculo que contém o voo, com o seu controlo, tem de caber
  no alcance visual descontada a zona de descolagem. Num rectângulo de
  1200 × 25 m com linhas de 25 m saía um só voo com 620 m de raio para 500 m de
  alcance; saem dois.
- **O comprimento máximo de uma faixa vale para a faixa inteira.** Media-se
  linha a linha, e em áreas com buraco ou em U a faixa chegava a 1037 m para um
  máximo de 825 m. O máximo passa também a caber no círculo do voo (cerca de
  700 m com 500 m de alcance; 1650 m com 1000 m, como antes), e limita o
  comprimento escrito à mão.
- **O voo de calibração fica à vista.** Se a figura não cabe no alcance com as
  primeiras linhas, voa-se primeiro a faixa mais próxima do ponto; se não cabe
  com nenhuma, a figura faz um voo só seu e o preflight diz porquê.
- **Com 1000 m de alcance visual o número de voos não muda.** Com 500 m há mais
  voos: num octógono de 2 × 1,9 km com M400, de cerca de 10 para 14 a 18.

### Alterado (magnetómetro: cada voo só leva linhas da sua faixa)

- **Em «Blocos», um voo deixa de repetir linhas de outra faixa.** Quando duas
  faixas vizinhas não tinham nenhuma linha em comum, a que se voava depois
  repetia uma linha da outra para as ligar, e essa linha podia estar longe: num
  rectângulo de 1200 × 25 m com as linhas a 85° os voos saíam 452 e 570 m do seu
  bloco. Cada voo fica agora na sua faixa. As faixas com colunas de controlo
  em comum continuam ligadas por elas; as que não têm ficam por ligar, e o
  preflight avisa. **Os projectos gravados nestas condições passam a ter voos
  mais curtos e o aviso das faixas por ligar.**
- **A linha de referência deixa de existir**, também na divisão por «Linhas»:
  levava voos para fora do alcance visual. A opção sai do painel; um projecto
  gravado com ela ligada abre e planeia sem ela.

### Adicionado (o commit da build ao lado da versão)

- **O cabeçalho, as fichas de campo e o relatório mostram a versão com o commit
  da build**, «v1.7.0 (7a4f63a)». O site publica-se a cada alteração aprovada,
  entre versões, e duas fichas com o mesmo número de versão podiam vir de
  planeadores diferentes.

### Corrigido (proposta de bases: blocos que cabiam no alcance visual ficavam de fora)

- **«Propor bases» experimenta também o centro do menor círculo de cada bloco.**
  Os candidatos eram os vértices, os pontos médios das arestas e os centróides;
  num bloco comprido ou em bico nenhum deles vê o bloco inteiro quando o centro
  do círculo vê. Num octógono de 2 × 1,9 km em «Blocos», com 500 m de alcance
  visual e zona de 30 m, 4 de 15 voos ficavam assinalados fora do alcance (até
  579 m); ficam todos dentro (499 m). Um bloco maior do que o alcance visual
  fica com a base nesse centro, em vez do centróide: com zona de 100 m, de 6
  voos fora (até 649 m) para 4 (até 550 m).

### Alterado (magnetómetro: sem linha de referência nos blocos)

- **Em «Blocos», a linha de referência deixa de se voar** e a opção deixa de
  aparecer. Era a coluna de controlo mais comprida da faixa, inteira, no fim de
  cada voo: num octógono de 2 × 1,9 km levava os voos até 1,5 km do seu bloco,
  fora do alcance visual. Os voos continuam ligados pela linha repetida do voo
  anterior e pelas colunas de controlo dos limites, e o preflight avisa se algum
  ficar sem ligação. **Os projectos gravados em «Blocos» com a opção ligada
  passam a ter menos voos.** Na divisão por «Linhas» nada muda.

### Alterado (magnetómetro: linhas de controlo todas à mesma distância)

- **As linhas de controlo passam a ser só as da malha regular**, a cada N
  espaçamentos. Os troços curtos a mais, que davam dois cruzamentos às linhas
  curtas dos cantos, ficavam a meio ou a um quarto do intervalo, ao lado das
  colunas, e passam a opção: «Troços de controlo nos cantos», no desenho do
  levantamento, desligada por omissão. Sem eles o preflight diz quantas linhas
  ficam sem os dois cruzamentos. **Os projectos gravados abrem sem os troços**;
  quem os quiser liga a opção.

### Alterado (magnetómetro: linhas de controlo desencontradas nos blocos das pontas)

- **Em «Blocos», as linhas das pontas da área voam-se inteiras com o bloco
  vizinho** quando o pedaço de fora só cruzava a linha de controlo do limite.
  Cortadas, cada bloco da ponta ganhava troços de controlo próprios, a meio ou
  a um quarto do intervalo, ao lado das colunas da malha e desencontrados delas.
  Essas linhas ficam até um intervalo mais compridas do que o bloco, dentro do
  alcance visual. Um bloco da ponta que ficasse com menos de 5 min de linhas
  desfaz-se no vizinho. Os planos em «Blocos» de áreas que não são rectangulares
  mudam: menos troços de controlo e, em regra, menos voos.

### Alterado (conjuntos de baterias de vários tipos)

- **Os conjuntos na equipa somam os tipos de bateria que voam a missão**: os da
  bateria da missão e os dos outros tipos da aeronave com o mesmo tempo útil ou
  mais. No Matrice 300, com 3 conjuntos de TB60 (25 min) e 5 de TB65 (28 min), uma
  missão cortada para a TB60 conta 8; cortada para a TB65 conta 5, porque um voo
  de 28 min não cabe numa TB60. Vale para as métricas, o plano do dia, as fichas
  de campo e o relatório.

### Alterado (projectos gravados sem a divisão das escolhas, #201)

- **Um projecto com blocos rectangulares por bateria, gravado antes de as bases à mão
  e os blocos desligados guardarem a sua divisão, avisa ao abrir** para os confirmar:
  os blocos podem ter mudado.

### Corrigido (magnetómetro: troços de controlo repetidos, #198)

- **A exportação já não bloqueia por troços de controlo com pontas no mesmo sítio.**
  Os troços da mesma coluna que se sobrepõem, ou cujas pontas ficam a 10 m ou
  menos, voam-se num só. Acontecia em «Blocos» com 80 m ou mais entre linhas, e com
  60 m a 10 m/s; com 25 e 50 m, parte de um troço voava-se duas vezes.

### Corrigido (magnetómetro: menores da revisão, #199)

- **Sem o aviso falso de linhas com menos de dois cruzamentos** em rectângulos com
  as linhas a norte: os troços de controlo passam 11 m para lá da última linha, em
  vez de 10.
- **O corte conta o trânsito da base que fica com o voo**, a mesma do preflight. Com
  várias bases podia contar outra, e o voo passava do tempo útil.
- Um voo que não cabe na bateria leva só a sua linha, sem repetidas nem controlo a
  mais; e a ligação entre blocos já não repete linhas que não ligam nada.
- O guia dizia controlo a cada 8 espaçamentos por omissão; são 5.

### Corrigido (bases e fichas, #202)

- **«Propor bases» respeita o máximo de voos por base** quando já há uma base
  marcada. Os blocos que ela já via ficam nela; antes, os mais perto de uma base nova
  passavam para essa. Se uma base marcada tiver mais voos do que o máximo, a proposta
  não lhe tira blocos e di-lo.
- **Dupla grelha com «Linhas»: uma base atribuída à mão já não alastra** a voos
  sem linhas em comum quando o corte muda. O projecto passa a gravar as linhas dos voos
  atribuídos; os ficheiros anteriores abrem como antes.
- **Ficha de campo com o nome do ficheiro** também quando a divisão dá um só voo.
- **RTH da ficha igual ao do ficheiro**: um arredondamento somava-lhe 1 m em alguns
  voos.
- As ferramentas que planeiam a partir do projecto gravado (`planFromProject.js`)
  refazem a grelha da âncora e dão as alturas de cada voo na cota da sua base,
  como a aplicação.

### Corrigido (bateria em áreas côncavas, #201)

- **Menos voos em áreas com braços e reentrâncias.** Numa área em E de 800 × 600 m
  saíam 4 voos, alguns com um quarto da bateria, onde bastam 2. Os blocos voltam
  a juntar-se depois de partidos, com o tempo verdadeiro do voo. Nenhum passa do
  tempo útil. Um projecto já gravado com blocos por bateria pode abrir com
  outros, com menos voos; os gravados com quadrados não mudam.
- **A folga por voo encontra-se sempre que exista** até 30 %, e propõe-se a que dá
  menos voos. Em certas áreas dizia-se que nenhuma resolvia.

### Corrigido (sentido dos blocos, #200)

- **Mais blocos começam e acabam do lado da sua base.** Num bloco com lados
  inclinados, a segunda rota experimentada saía igual à primeira, e o voo
  podia começar do lado errado. Também na dupla grelha, no nadir e com fiada de
  amarração. As linhas são as mesmas, e o sentido só muda se não houver mais
  ligações fora da área nem mais zonas a não sobrevoar no caminho da base.

### Corrigido (revisão da divisão da missão, #190, #195, #196)

- **Obstáculos estreitos entre a base e o bloco.** O trânsito verificava-se de 20 em
  20 m e passa a usar o passo da rota (10 m ou menos): com relevo importado fino,
  um obstáculo de 10 m de largura escapava em metade das posições. O regresso a
  meio do voo também se verifica com um passo mais curto.
- **A folha A4 segue a ordem de voo do dia** quando a calibração do magnetómetro não
  é da primeira base.
- **Quadrícula: já não se perdem linhas** em células fundidas cujo contorno ficava com
  uma ida e volta pelo mesmo sítio.

### Corrigido (operação do dia, #191)

- **Um bloco por voar já não aparece como feito quando os voos se renumeram.**
  O registo de voos guarda agora o bloco voado (contorno, e nos voos por linhas
  também as linhas), e o «feito» segue-o quando se desliga um bloco, se lhe muda a
  base ou se refaz a divisão. Só conta o mesmo bloco (98 % de área comum); um bloco
  que o voado cobre só em parte fica por fazer. O painel do dia avisa dos registos
  que já não correspondem a nenhum voo do plano; ficam todos na checklist.
- **Os registos antigos, só com o rótulo, não contam como feitos** até se
  carregar em «Confirmar pelos rótulos», no mesmo painel.
- O JSON exportado da checklist leva, em cada voo feito, o campo `bloco`. A
  tabela e a impressão não mudam.

### Corrigido (divisão sem voos, #194)

- **Com todas as células desligadas, ou com células a mais, a exportação bloqueia e
  diz porquê.** Saía a área inteira num só voo, sem aviso, com a ficha de campo a
  condizer. O preflight tem um botão para reactivar todas as células ou para abrir
  o cartão da divisão.

### Corrigido (blocos desligados, #193)

- **Os blocos desligados já não se voltam a ligar quando os blocos crescem.** Um
  bloco novo fica desligado quando os antigos desligados, somados, cobrem pelo menos
  dois terços dele; antes, um só tinha de cobrir metade. **O cartão 4 diz quando a
  escolha não passou inteira**, com os hectares que voltam a ser voados e os que
  deixam de o ser: confirme então as células no mapa.

### Corrigido (reabrir um projecto, #192)

- **Reabrir um projecto já não troca as bases atribuídas à mão nem os blocos
  desligados.** Gravam-se com a divisão em que foram escolhidos. Em «Linhas» com
  relevo, a atribuição passava para o voo vizinho ao reabrir, ou quando o relevo se
  recarregava; mudar de divisão depois de reabrir desligava outras células; e com
  a divisão em «Nenhuma» as atribuições não se gravavam. Mudar o ângulo ou o lado
  e voltar atrás repõe agora as escolhas de partida. **Num projecto gravado antes
  desta versão, confirme as bases dos voos ao abri-lo e volte a guardá-lo.**

### Alterado (ordem das faixas, #186)

- **A ordem das faixas em áreas côncavas ou com buracos foi escrita de raiz**
  (`src/utils/sweepRoute.js`) e o programa deixa de incluir código do FlyPath. As
  faixas são as mesmas; as ligações entre elas ficam mais curtas (7 % em 200 áreas
  côncavas, 18 % em 100 áreas com buracos) e quase nunca saem da área (3 em vez de
  145, em 498 áreas). Com uma zona a não sobrevoar e sem seguimento de terreno,
  as rotas que a cruzavam passam de 58 para 1 em 360 planos, e essa continua
  bloqueada. Nas áreas convexas o comprimento é o mesmo. **Um projecto
  gravado com uma área côncava pode abrir com outra ordem: volte a exportar todos
  os voos.**

### Adicionado (janela de sol, #187)

- **«Sol alto», por baixo das métricas**, em todos os modos com câmara: as horas
  do dia com o sol acima de 20°, 30°, 40° ou 50° no local da missão, a maior
  altura e a hora dela, e o comprimento das sombras. No Inverno, quando o sol não
  chega lá, mostra as horas em que está mais alto. Diz também quando a operação
  não cabe na janela. Só informa.

### Alterado (blocos e bases, #184)

- **Cada bloco começa e acaba do lado que dá menos deslocação à sua base**, em
  «Bateria», em «Quadrícula» e nas grelhas, com câmara ou LiDAR: as mesmas
  linhas, pela mesma ordem, no outro sentido quando compensa. **Mover uma base
  pode mudar o sentido de um bloco: volte a exportar todos os voos.** Sem bases,
  por «Linhas» e com o magnetómetro nada muda.

### Alterado (magnetómetro: linhas de controlo, #180)

- **As linhas de controlo vêm a cada 5 espaçamentos**, em vez de 8, com o
  intervalo em metros ao lado. Com blocos, cada voo se nivela pelos seus
  cruzamentos. O valor continua a poder mudar-se, e um projecto gravado mantém o
  que tem.
- **A malha vai até às pontas da área**, e os troços acrescentados para as
  linhas curtas dos cantos ficam na malha, ou a meio dela, sempre que isso dá os
  dois cruzamentos. **Um projecto gravado pode abrir com as linhas de controlo
  noutros sítios e outra divisão em blocos.**

### Corrigido (divisão por linhas e tempo dos voos, #173, #178)

- **A divisão por «Linhas» da câmara e do LiDAR conta tudo o que o voo
  gasta** e reparte as linhas: a deslocação de ida e volta à base, a ligação
  comprida entre as grelhas da dupla grelha ou à volta de um buraco e o tempo
  fixo. Sai o menor número de voos que cabem e, com ele, o voo mais longo é o
  mais curto possível. Em 30 casos simulados, 203 voos em vez de 188, nenhum
  acima do tempo útil (17 casos tinham voos até 121 %). **Os projectos com
  esta divisão podem abrir com mais voos do que antes.**
- **Sem bases marcadas o preflight também avisa** quando um voo por linhas não
  cabe: conta a deslocação de uma base junto do voo, a menor possível.
- **O tempo de cada voo conta o relevo** quando se segue o terreno, no aviso da
  bateria, nas métricas, nas fichas, no dia de campo e no relatório, em todas
  as divisões. Por «Linhas», se um voo deixar de caber, o corte refaz-se com
  esse tempo.
- O magnetómetro mantém os seus voos; o tempo de cada um passa a contar o
  relevo.

### Adicionado (planear por baterias, #177)

- **O cartão «Divisão em voos» diz o mínimo de baterias da área**, ao lado dos
  voos da divisão, os hectares por bateria e o tempo que fica por usar. Nenhuma
  divisão com os voos dentro do tempo útil fica abaixo do mínimo. Com o
  magnetómetro não se dá um mínimo, porque o controlo depende da divisão.
- **«Comparar divisões»** planeia a área com cada divisão e mostra as baterias
  e o uso de cada uma. Escolher uma é um clique, e Ctrl+Z desfaz.
- **Os dias da missão**: na Configuração, cada tipo de bateria tem agora os
  conjuntos recarregados por dia. Com eles e os conjuntos da equipa, o cartão, a
  «Operação do dia» e o relatório dizem quantos dias são e que voos ficam em
  cada um, sem partir uma base por dois dias quando se pode evitar. Os avisos
  dos conjuntos passam a contar com o que cabe num dia. Sem os dois números, tudo
  fica como estava.

### Corrigido (#177)

- No Corredor, na Face e na Órbita, os conjuntos de baterias
  necessários mostravam os que a equipa tem, quando estavam na Configuração.

### Adicionado (LiDAR: cobertura e densidade, #175, #176)

- **O preflight mede o que o LiDAR varre sobre o relevo**, na área, com o
  Mapper+, a L3 e um LiDAR próprio. Chão por varrer entre linhas ou na orla
  bloqueia a exportação, com o sítio, a largura da falha e a altura sobre o
  terreno; uma sobreposição lateral abaixo de 20 % no pior ponto avisa. A L3 a
  50 m com 50 % deixava chão por varrer onde o terreno sobe 30 m, sem aviso.
- **O item tem dois botões**: «Ligar «Seguir terreno»» e «Apertar as linhas
  para N m», com os voos que custa e os de agora. Só aparecem quando tiram o
  item, e apertar desfaz-se com Ctrl+Z.
- **Densidade pretendida**: escreve-se em pts/m² e o painel propõe a velocidade
  e o espaçamento que a dão com menos voos, sem deixar chão por varrer. Na L3
  diz também quando outra taxa de impulsos serve melhor. Só o botão aplica.
- As métricas e o relatório mostram a **densidade mínima**, do sítio mais baixo
  ao mais alto do relevo.

### Corrigido (LiDAR, #176)

- **Em dupla grelha a densidade contava uma só passagem**: o Mapper+ a 80 m e
  10 m/s mostrava 425 pts/m² em vez de 850.

### Corrigido (validação de campo, #179)

- **`tools/planeado-vs-medido.mjs` compara a densidade do LAS com a média
  planeada**, somada por todas as passagens, e não com a de uma só: um voo certo
  com 50 % de sobreposição aparecia com o dobro. A mínima por célula só falha
  por baixo.

### Alterado (divisão por bateria, #174)

- **O modo «Bateria» passa a dividir a área em blocos rectangulares** ao longo
  das linhas de voo, no menor número de voos de duração semelhante. O tempo de
  cada bloco é confirmado com o plano verdadeiro e com a deslocação de uma base
  no pior canto. Se os quadrados iguais servirem melhor, ficam os quadrados.
  Nas 30 combinações da revisão: 303 voos passam a 275. O «Lado máx. (VLOS)»
  vale nas duas direcções; onde é ele que manda (o M3E, com 500 m), o número de
  voos não muda.
- **Os projectos gravados mantêm os quadrados que tinham**, com as células
  desactivadas e as bases. O cartão 4 tem um botão para os refazer com os blocos
  de agora, que o Ctrl+Z repõe. Uma missão nova e um modelo aplicado usam os
  blocos novos.
- No magnetómetro e com a orientação escolhida à mão a divisão por bateria
  continua a ser por quadrados.
- **Folga por voo**: os blocos medem-se em planta, com uma base num canto do
  bloco, e enchem a bateria. Quando as subidas do relevo ou uma base mais longe
  fazem um voo passar do tempo útil, o aviso tem um botão que refaz os blocos com
  a folga que chega e diz os voos que custa. A folga grava-se no projecto e
  muda-se também em «Mais opções».

### Alterado (Face, Órbita, Corredor e Circular, #169, #171)

- **Circular: com círculos a mais, o cartão «Círculos» propõe o menor raio
  que cabe**, com um botão que o aplica; nada muda sem o clique. O cartão diz
  sempre quantos círculos saem, o máximo e o passo entre centros, e o
  preflight leva a esse cartão.
- **O plano da área passa a segundo plano na Face, na Órbita e no Corredor**:
  esbatido, por baixo do que se está a planear, sem vértices, células nem
  pontos que se arrastem ou carreguem por engano. As zonas a não sobrevoar
  continuam em destaque, porque valem em todos os modos. No Circular o
  polígono é o do modo e continua editável.
- **Corredor e Circular dizem de quem são a altura e as sobreposições** («Da
  Área: 100 m»), com um botão que as muda só ali.
- **As acções de segurança vêm resumidas nos quatro modos.** No Corredor e no
  Circular o cartão chama-se «Regresso e segurança», e um aviso do preflight
  sobre a altura de regresso abre a caixa onde ela está.
- O último cartão do Corredor e do Circular diz os bloqueios, ou «sem
  bloqueios», como na Face e na Órbita.

### Corrigido (Face, Órbita, Corredor e Circular, #171)

- O preflight mostrava «Demasiados círculos ({n}, máximo {max})», com as
  chaves por preencher, e na área «As células  da grelha», sem os números. O
  erro de um plano passa a ter um só texto, o do painel. Um erro do
  seguimento de terreno no Corredor e no Circular saía como um código.
- **Face e Órbita**: o aviso da folga ao solo mandava ligar «Seguir terreno»,
  que esses modos não têm. Diz agora o que sobe a rota: o afastamento ou a
  altura da face, e o primeiro nível da órbita.
- **Face e Órbita**: a nota das alturas dizia que, sem base, se assumia a cota
  mínima da área. É a do pé da face ou a do chão do ponto de interesse, ou a
  da base escolhida para descolar.

### Adicionado («Primeiros passos» nos outros modos, #167)

- **A Face, a Órbita, o Corredor e o Circular têm os seus «Primeiros
  passos»**, do mapa vazio ao KMZ, com o botão que começa o desenho.
- **O que é por omissão e só o operador sabe se serve fica por confirmar**: o
  lado do voo na Face, o alvo a 0 m na Órbita e a descolagem à cota do alvo
  nas duas. O passo diz o valor e só leva o visto depois de confirmado; outra
  geometria ou outro valor voltam a pedi-lo.
- A folga da Face verifica-se com um GeoTIFF importado no próprio passo, e a
  base marcada pelo guia na Face e na Órbita fica escolhida na descolagem.
- Esc cancela também a marcação de uma base e do POI.

### Adicionado (importar a geometria em cada modo, #170)

- **O Corredor importa o eixo e a Face o pé da face**, de KML, KMZ, GeoJSON
  ou SHP (.zip), sem sair do separador. Um ficheiro com várias linhas usa a
  mais comprida e diz quantas ficaram de fora; a altitude ignora-se. Só com
  polígonos ou pontos, recusa-se com a razão.
- Uma linha com mais de 400 vértices simplifica-se, com um desvio até 1 m
  que o painel diz; se ainda ficar com mais de 1000, recusa-se.
- **Na Face, o painel pede para confirmar o lado do voo**, que depende do
  sentido da linha do ficheiro, até se confirmar ou mudar. Não bloqueia, e
  fica no projecto.
- **O Circular importa a área** como o separador Área.
- **O Ctrl+Z desfaz o eixo e o pé da face**: importar, desenhar e limpar.
  Concluir um desenho ou limpá-lo não se desfazia.
- Um KML com espaços depois das vírgulas das coordenadas já se lê bem.
- **A Área e o Circular lêem os KMZ do Google Earth**, que recusavam por não
  serem missões WPML.
- O lado do voo da Face confirma-se no painel ou no guia: um vale pelo outro.

### Alterado (facilidade de uso: preflight e exportação, #160, #165)

- **Cada aviso do preflight com o seu botão**: escolhe o ponto de calibração
  ou marca a base no mapa, liga «Seguir terreno», muda a divisão para
  «Blocos» ou a versão do WPML, ou abre o cartão certo. Também nas tabelas de
  avisos repetidos. Nada muda sem o clique, e o rótulo diz o que muda.
- **Notas fechadas**, com a contagem à vista; bloqueios e avisos sempre
  abertos. O relatório continua a imprimir tudo.
- O botão de exportar diz o destino e quantos voos saem: **«Exportar para o
  Pilot 2 (2 voos)»**, em vez de «Exportar WPML Avançado (ZIP)».
- **Waypoints das Métricas e do relatório**: contam os que vão nos KMZ, voo a
  voo. Contavam os do plano por dividir, sem os que o relevo acrescenta nem
  as linhas repetidas entre voos, e o cartão 3 dizia outro número.
- A nota do primeiro voo com o magnetómetro já não manda contar fotos nem
  conferir a lente, e chama «Geofísica» ao modo.

### Adicionado (modelos de missão, #163)

- **Modelos de missão**, no cartão 1 da Área e da Geofísica: gravar uma
  configuração com nome (aeronave, sensor, bateria, parâmetros de voo,
  divisão, seguimento de terreno e acções de segurança) e aplicá-la noutra
  área, sem mexer no que é do local. Desfaz-se num só passo.
- Os modelos ficam no browser e passam-se a outro computador num ficheiro
  JSON. Uma aeronave ou um sensor desconhecidos recusam-se, e uma bateria
  que falte na Configuração dá aviso.

### Adicionado (modelos nos outros modos, #168)

- **Modelos de missão também na Face, na Órbita, no Corredor e no Circular**,
  no cartão «Aeronave e sensor». Cada modo mostra só os seus. Levam a
  aeronave, o sensor, a bateria, as acções de segurança e os parâmetros do
  modo; a geometria do local e o seguimento de terreno ficam como estão.
- A altura e as sobreposições que o Corredor e o Circular usam da Área vão no
  modelo como próprias: dão o mesmo noutro projecto, sem mexer nas da Área.
- Os ficheiros de modelos anteriores continuam a ler-se. Um ficheiro com
  modelos destes modos, aberto numa versão anterior da aplicação, pede para a
  actualizar.
- Desfazer um modelo a partir da Geofísica (ou o contrário) repõe também o
  ângulo das linhas e os outros parâmetros que a troca de modo tinha mudado.

### Alterado (guia «Primeiros passos», #162)

- **Os «Primeiros passos» acompanham até exportar.** Com a área definida
  passam a uma linha no canto do mapa, com o passo actual, que se abre na
  lista toda. Cada visto lê o estado da missão, e o de exportar sai quando
  a missão muda.
- **A «Geofísica» tem os seus passos**: área, relevo, objectivo,
  calibração, base e exportar.

### Alterado (painéis, #164, #165)

- **As explicações passam para um «?»** ao lado do campo ou do título, na
  Área, na Geofísica, nos outros modos e no painel do dia. Abre com o rato,
  o dedo ou o teclado, por baixo do campo, e é também a descrição do
  controlo para o leitor de ecrã. Ficam à vista os avisos, os erros, os
  estados, os valores desta missão e o que é de segurança (alturas relativas
  à descolagem, posição do payload, folga do RTH).
- **Os resumos dos cartões já não se cortam**: passam para a linha seguinte.
- **A Geofísica deixa de oferecer pontos de apoio (GCP)**. Num projecto que
  já os tenha continuam nos «Extras», para os exportar ou desligar.
- A explicação dos modos de aquisição da L3 dizia que o varrimento, os
  retornos e as fotos não se escreviam no KMZ; escrevem-se desde o #150.

### Alterado (Geofísica, #161)

- **O cartão 3 da Geofísica começa pelo objectivo** e pela fonte mais
  pequena, com a altura e o espaçamento propostos, o botão que os aplica e o
  que o par em uso serve. O voo de calibração e a escolha do ponto no mapa
  também estão no cartão. Na gaveta ficam os ajustes: direcção das
  estruturas, linhas de controlo, sobreposição, linha de referência, dois
  sentidos, margem, medidas da calibração e tempos. Os cálculos, os valores
  por omissão e o KMZ são os mesmos.

### Adicionado (P1 e L3 no Matrice 400, #74, #150)

- **A P1 no Matrice 400 já se exporta**, com os valores de rotas do
  Pilot 2: 50/1 na posição 0, focagem automática no primeiro ponto e
  correcção da distorção (dewarping) desligada, que fica para o programa de
  fotogrametria. Na fachada e na órbita foca-se à mão, e o preflight avisa.
- **Todas as definições da L3 se exportam**: 100, 350, 1000 e 2000 kHz; 1,
  4, 8 e 16 retornos; varrimento linear, em estrela e não repetitivo; 25 e
  100 MP. Um só retorno a 100 e a 1000 kHz.
- **L3 sem calibração do IMU**: a rota passa a ser a do Pilot 2, com curvas
  sem paragem e uma só gravação. Antes só saía a calibração e a aeronave
  continuava a parar em cada extremo.
- Escolher o Matrice 400 passa a versão do WPML para a 1.0.6, a que o
  Pilot 2 escreve nele; outra dá aviso.

### Corrigido (segunda revisão, #152)

- **L3 com dupla grelha**: uma grelha voada ao contrário gravava as
  viragens em vez das linhas. Na foto por waypoint com prolongamento, a
  mesma falha punha cada foto um ponto ao lado.
- **L3 em corredor**: o KMZ não gravava nada. Fica bloqueado até haver uma
  rota do Pilot 2 com a L3 nesse modo.
- **Fotos da L3**: o intervalo calcula-se da altura, da velocidade e da
  sobreposição frontal, como no Pilot 2, em vez de 2 s fixos, com aviso
  quando a velocidade não a permite. O gimbal vai sempre a −90°.
- **Tempos**: a calibração do IMU conta em todos os voos da L3, o relatório
  conta a descolagem e o trânsito de uma missão magnética sem divisão, e
  uma missão magnética de um só voo que passava da bateria leva as linhas
  de controlo cortadas.
- **Geofísica**: as linhas de controlo novas não saltam os vãos de áreas
  côncavas; o preflight avisa quando as linhas nos dois sentidos ficam em
  voos diferentes. Uma zona «Não sobrevoar» junto ao contorno volta a ser
  respeitada com a margem ligada: a correcção do #143 não chegava à
  aplicação, só aos testes. O mapa desenha as linhas de controlo cortadas
  que o KMZ voa.
- Ctrl+Z já não volta a ligar o voo de calibração; o ângulo das linhas
  lembrado por cada modo só vale na área em que se escolheu, com a mesma
  orientação; falta de
  relevo debaixo de um regresso a meio do voo dá aviso.

### Adicionado (Geofísica, #147)

- **Linhas nos dois sentidos**, opcional: duas linhas do primeiro voo
  voam-se também ao contrário, para medir o erro de rumo que a calibração
  deixou. Tipo `reciprocal` na tabela das linhas, com a `plan_line` da linha
  que repetem.
- O código pergunta pelas capacidades do sensor (`src/data/sensorTypes.js`)
  e não pelo nome: prepara a entrada do espectrómetro de radiação gama.

### Corrigido (revisão da Geofísica, #138 a #147)

- **Segurança.** Sem base marcada, o preflight verificava a rota por
  dividir e não a dos KMZ (#138). Passam a ter bloqueio ou aviso: relevo em
  falta entre a base e a rota e em buracos de menos de 40 m, regresso à base
  a meio do voo, voos que ninguém vê inteiros, ponto de calibração longe da
  área, distância às zonas «Não sobrevoar» e relevo global a baixa altura
  (#139). A margem da área deixa de repor linhas sobre uma zona junto ao
  contorno, e o controlo dos cantos deixa de atravessar zonas pequenas (#143).
- **Dados.** Linhas e linhas de controlo voam à mesma altura onde se
  cruzam: num declive de 20 % havia 6 m de diferença (#140). A tabela das
  linhas traz a altura planeada (média em `height_agl_m`) e três colunas
  novas no fim: `height_min_m`, `height_max_m` e `height_req_m`. Os blocos
  dão dois cruzamentos por linha também em áreas rodadas ou irregulares, e
  o comprimento pedido cumpre-se (#141). Uma linha de sobreposição entre
  voos por omissão, e o aviso de voos soltos passa a medir a ligação real
  (#142).
- **Tempos.** Fichas, checklist, relatório, KML e cartão da divisão contam
  a descolagem e a aterragem, como o preflight; o corte dos voos conta o
  trânsito até ao fim real (#144).
- **Uso.** Cada modo guarda a sua aeronave, RTK, altura, espaçamento,
  divisão e seguimento de terreno, também no projecto. Ctrl+Z desfaz o ponto
  de calibração em vez da área, e Esc cancela a escolha (#145). A divisão em
  voos é cerca de dez vezes mais rápida e o espaçamento mínimo do
  magnetómetro é 5 m (#146).
- **Desenho.** O voo de calibração vem ligado e segue o rumo das linhas; a
  tolerância do terreno desce com a altura; o controlo não passa de 1000 m;
  avisos para poucas linhas e para linhas mais afastadas do que a fonte
  (#147).

### Adicionado (Matrice 400, Zenmuse L3 e magnetómetro MagDrone R3)

- **Modo «Geofísica»** no menu lateral (#135). Usa o motor da missão de
  área, e o magnetómetro passa a escolher-se aqui: ao entrar, o sensor
  passa ao R3 e a divisão a «Blocos». As listas de aeronaves e de payloads
  de cada modo mostram só os sensores do seu tipo: o magnetómetro sai da
  «Área» e dos outros modos. Ao voltar à «Área» volta o último payload que
  lá se usou, e os blocos passam a «Linhas». Um projecto com o R3 abre na
  «Geofísica». É o sítio onde entra o espectrómetro de radiação gama,
  quando houver especificações.

- **Divisão em blocos do levantamento magnético** (#134), o modo por
  omissão ao escolher o magnetómetro. A área corta-se em faixas na
  perpendicular às linhas, com os limites sobre linhas de controlo voadas
  nas duas faixas, e cada faixa em voos pelo tempo útil, com os troços de
  controlo, a sobreposição e a linha de referência da faixa. Os blocos são
  rectangulares (2:1 ao longo das linhas, por omissão) ou quadrados, com o
  comprimento pela bateria ou escrito à mão, e os voos de cada faixa saem
  equilibrados. As linhas de controlo passam a vir ligadas, a cada 8
  espaçamentos. Numa área de vários km², os voos de linhas inteiras
  afastavam a aeronave para lá do alcance visual, e o modo «Bateria» não
  tinha a sobreposição, a referência nem a calibração.

- **Levantamento magnético com o SENSYS MagDrone R3** (#73, #75), no
  Matrice 300 RTK e no Matrice 400. O R3 é um tipo de sensor novo, sem
  óptica, gimbal nem disparo: no painel ficam o espaçamento entre linhas e
  o tempo que o processamento corta em cada extremo (2 s por omissão), de
  onde sai o prolongamento de cada linha (corte × velocidade: 20 m a
  10 m/s). O seguimento de terreno é obrigatório e a exportação bloqueia
  sem ele. O KMZ tem a forma do que voou num M300 RTK em Dezembro de 2026
  (planeado no UgCS 5.11): declara uma câmara DJI no lugar do
  magnetómetro, que a DJI não lista (a Zenmuse H20 no M300, como voou; a
  H30 no M400, por confirmar), não escreve nenhuma acção de câmara nem de
  gimbal, e todos os waypoints do meio levam `coordinateTurn` com
  `useStraightLine` a 1, de modo que a aeronave só pára no primeiro e no
  último. O amortecimento é o menor entre 20 m e um terço do troço
  adjacente mais curto, e um terço do prolongamento nos extremos das
  linhas (6,67 m com 20 m), como no ficheiro de referência.
- **Modelo de tempo medido** para o magnetómetro: comprimento das linhas à
  velocidade de cruzeiro, 41 s por mudança de linha e, fora das linhas,
  3,5 min de descolagem e aterragem, o trânsito à base e 2 min no chão
  (ver #94 abaixo). Os valores vêm de um único levantamento (M300 RTK, 10 m/s, linhas a 50 m, 18
  mudanças de linha entre 40 e 43 s) e editam-se no painel. São ordem de
  grandeza até haver mais voos.
- **Divisão por linhas**: modo novo da divisão da área, que corta a rota no
  fim de uma linha quando o voo enche o tempo útil da bateria, descontado
  o tempo fixo por voo. As linhas ficam inteiras e pela ordem do plano.
- **Tabela das linhas em CSV** (magnetómetro): uma entrada por linha, com o
  voo, os extremos do núcleo (sem o prolongamento) em WGS84, o rumo e os
  comprimentos voado e útil.
- **Matrice 400** (#74) no catálogo: 103/0, uma posição de payload, 59 min
  de voo máximo (35 min úteis por omissão com a TB100, estimativa a
  corrigir na Configuração), subida a 10 m/s e descida a 8 m/s. Payloads:
  Zenmuse P1, Zenmuse L3, MagDrone R3 e «Personalizado».
- **Zenmuse L3** (#76): modelo de planeamento pelas especificações
  publicadas (FOV de 80°, distância mínima de detecção de 10 m) e os modos
  de aquisição: taxa de impulsos de 100, 350, 1000 ou 2000 kHz, com os
  retornos que cada taxa permite e a altura máxima recomendada (500, 300,
  100 e 50 m), padrão de varrimento, tamanho da fotografia e calibração do
  IMU. A taxa entra na densidade de pontos e no tecto de altura; as
  escolhas ficam no projecto.
- **Exportação da Zenmuse L3 no Matrice 400** (#77, #74), a partir de uma
  rota de área exportada pelo Pilot 2 com este par (WPML 1.0.6): 117/1 na
  posição 0, o `payloadParam` da aquisição, o grupo de arranque (gimbal e
  foco), a gravação da nuvem de pontos no troço útil de cada linha
  (início, pausa, retoma e fim), as fotografias RGB a cada 2 s, a
  calibração do IMU no início e no fim de cada voo, o prolongamento de
  30 m e as paragens nos extremos e no início e fim útil. Cada voo de uma
  missão dividida é uma gravação completa. As duas calibrações (51 s a
  6,16 m/s) entram na duração, na bateria e na divisão em voos. Só se
  exportam os valores de aquisição do ficheiro (350 kHz, 16 retornos,
  varrimento não repetitivo, 100 MP), que passam a ser os de omissão;
  outro valor bloqueia a exportação e o preflight diz qual. Fica de fora a
  linha de optimização de elevação que o Pilot 2 acrescenta ao fim.

### Adicionado (desenho do levantamento magnético)

- **Desenho do levantamento** (magnetómetro), na gaveta dos parâmetros de
  voo. Escolhe-se o objectivo (mapa do campo total, derivadas e tilt, ou
  modelação) e a fonte mais pequena que interessa; a aplicação propõe a
  altura e o espaçamento pelos critérios de Reid (1980): linhas até 2 ×,
  1 × e 0,5 × a altura. O preflight diz o que o par altura / espaçamento
  em uso suporta e avisa quando não serve o objectivo, quando se voa acima
  da fonte de interesse e quando as linhas não são perpendiculares à
  direcção das estruturas (opcional, com um botão que as põe a 90°).
- **Linhas de controlo**: perpendiculares às linhas, a cada N espaçamentos,
  centradas na área e voadas no fim. Na divisão por «Linhas» cada voo voa,
  no fim, o troço de cada linha de controlo que cruza as suas linhas: não
  é preciso voltar aos blocos já voados só para as linhas de controlo. Os
  troços de voos vizinhos ligam-se pela linha de sobreposição, que ambos
  cruzam. Sem linhas de controlo o preflight avisa.
- **Sobreposição entre voos e linha de referência** (divisão por «Linhas»):
  cada voo pode recomeçar pelas últimas linhas do anterior, e uma linha de
  referência (a linha de controlo central, ou a do meio) pode ser voada no
  fim de todos os voos, sempre no mesmo sentido. O tempo de ambas entra no
  orçamento de cada voo, e o seguimento de terreno amostra cada voo pelas
  suas linhas.
- **Voo de calibração** (magnetómetro): um interruptor no desenho do
  levantamento e um clique no mapa para escolher o ponto. É um oito de
  lados rectos nos quatro rumos cardeais (dois lados em cada rumo, quatro
  curvas à direita e três à esquerda), com os cantos cortados e curvas
  coordenadas, sem paragens, à altura escolhida (120 m por omissão, nunca
  abaixo da do levantamento). Entra à cabeça do primeiro voo e nunca se
  parte por dois voos. As inclinações são as das curvas: o WPML não
  comanda roll nem pitch. Não entra em missões divididas em quadrícula ou
  por bateria. Na tabela das linhas os lados têm `type` `calibration`.
- **Margem à volta da área** como interruptor (100 m por omissão,
  editável), para quando a área desenhada ainda não a inclui.
- **Tabela das linhas**: duas colunas novas, `plan_line` (a linha do
  plano, igual nas repetições) e `type` (`line`, `control`, `repeat`).
  Para o programa de processamento (#88), cada linha traz ainda `mission`
  (o nome da missão, igual em todos os voos), `kmz` (o ficheiro do voo a
  que pertence), `height_agl_m` e `speed_ms` (a altura sobre o terreno e a
  velocidade planeadas; os lados do voo de calibração têm a altura dele).
  Há um ficheiro por missão, com todos os voos.
- **Cruzamentos com as linhas de controlo** (#91): o preflight avisa
  quando há linhas do levantamento cruzadas por menos de duas linhas de
  controlo (as linhas curtas dos cantos de uma área que não é
  rectangular), com o número de linhas nessa condição.
- **Troços de controlo adicionais** (#91): numa área que não é
  rectangular, as linhas dos cantos que as fiadas de controlo centradas
  cruzam menos de duas vezes recebem troços de controlo próprios, a um
  quarto e a três quartos da linha mais curta de cada canto. Cada troço
  cobre as linhas vizinhas na mesma condição e continua até uma linha que
  já tem dois cruzamentos. Pelos limites do processamento, um cruzamento a
  menos de 10 m do extremo útil não conta, linhas com menos de 100 m úteis
  ficam de fora (e no aviso do preflight), e cada troço tem pelo menos
  100 m e cruza pelo menos duas linhas.
- **Divisão por linhas com linhas de controlo** (#94): cada voo fecha
  quando a linha seguinte já não cabe no tempo que o voo realmente gasta
  (linhas, troços de controlo que as cruzam e linha de referência). Antes
  reservava tempo para todas as linhas de controlo do plano em cada voo, e
  os voos saíam muito abaixo do tempo útil da bateria.
- **Checklist de campo do magnetómetro**: fixação do sensor, estação base
  no mesmo ponto e a gravar do primeiro ao último voo, e cerca de um
  minuto pousado a gravar antes e depois de cada voo.
- **Geologia do LNEG no mapa**: as cartas geológicas a 1:50 000,
  1:200 000, 1:500 000 e 1:1 000 000 e a carta da anomalia magnética do sul
  de Portugal, como camadas semitransparentes no controlo de camadas, dos
  serviços públicos de `sig.lneg.pt`. A 1:50 000 só existe onde há folha
  publicada.

### Alterado (tempo de cada voo com o magnetómetro, #94)

- O tempo fixo de 6,5 min por voo foi separado em três parcelas. A
  **descolagem e aterragem** (3,5 min por omissão) e o **trânsito**
  (da base marcada mais próxima, ou do centro do voo quando não há bases)
  descontam ao tempo útil da bateria, na divisão em voos, no preflight e
  no painel. O **tempo no chão** (2 min por omissão) conta só para a
  duração do dia de campo. Com a base a meio do voo, cada voo ganha
  cerca de 2 min de rota; com a base longe, o desconto cresce com a
  distância.
- O painel mostra o tempo no ar do voo mais longo contra o tempo útil, e
  por baixo a rota sozinha. Antes mostrava só a rota, e um voo cheio
  aparecia a 73 % da bateria.
- No preflight, o tempo fixo soma-se ao trânsito; antes contava o maior
  dos dois.

### Adicionado (zonas a não sobrevoar, #86)

- Cada zona de exclusão (anel interior do polígono importado) tem agora
  um tipo, escolhido no cartão «Área e relevo»: **«Não levantar»** (o
  comportamento anterior, por omissão) ou **«Não sobrevoar»**. As zonas
  aparecem numeradas no mapa (Z1, Z2, …).
- Numa zona a não sobrevoar, as linhas acabam antes dela (a distância
  escolhida, 10 m por omissão, mais o prolongamento das linhas), as linhas
  de controlo não se prolongam para dentro da margem, e as ligações entre
  linhas contornam-na com os waypoints a mais que isso pede. O contorno
  entra na rota com seguimento de terreno.
- Preflight: a rota que cruze uma zona a não sobrevoar **bloqueia** a
  exportação (é o caso sem seguimento de terreno); o trânsito de e para a
  base que a cruze é um aviso, porque não é contornado; e uma nota diz a
  distância e a faixa que fica por levantar à volta de cada zona.
- O projecto guarda as zonas marcadas e a distância (`split.noFlyZones`,
  `split.noFlyMarginM`).
- Por validar em voo. O tempo de cada voo não conta o contorno.

### Adicionado (aviso de velocidade com o magnetómetro, #87)

- Preflight: com o magnetómetro acima de 10 m/s, um aviso diz que o sensor
  fixo ao trem só foi voado a essa velocidade e que acima dela nem a
  montagem nem o modelo de tempo foram confirmados. Não bloqueia.

### Documentação

- **Guia de utilização** (#128) em `docs/guia/`, para quem planeia e voa:
  a missão de área pela ordem dos cartões e o levantamento magnético.
- **README** (#125) com o levantamento magnético, o Matrice 400, a Zenmuse
  L3, a divisão por linhas, a tabela das linhas e as cartas do LNEG.

### Alterado (dependências, #124)

- **Tailwind CSS 4** (era o 3.4): o tema passa do `tailwind.config.js`
  para `src/index.css` (`@theme`), o PostCSS usa `@tailwindcss/postcss`
  e o `autoprefixer` sai. As classes renomeadas pela versão nova foram
  convertidas pela ferramenta oficial; o aspeto mantém-se (cor dos
  contornos, cursor dos botões e texto de exemplo dos campos ficam como no
  Tailwind 3, por regras em `index.css`), salvo os tons da paleta de
  origem, ligeiramente mais vivos. O Tailwind 4 pede Safari 16.4, Chrome
  111 ou Firefox 128, ou mais recentes.

### Corrigido (revisão da divisão por células, #115)

- **Linhas sobre a fronteira das células** (#118): uma linha que caísse
  sobre a aresta de uma célula podia não ser voada (a do bordo superior da
  área; troços de 550 a 940 m em células em L ou com zonas de exclusão) ou
  ser voada duas vezes (rumo diferente do das células). Em 480 retângulos
  da âncora com espaçamentos redondos, 296 tinham linhas em falta e 78
  duplicadas; agora nenhum. A linha é desviada 0,6 m para dentro, sempre
  para o mesmo lado nas duas células.
- **Magnetómetro por células** (#117): o lado da célula passa a ser
  dimensionado com o tempo medido por mudança de linha, as linhas de
  controlo e a descolagem e aterragem. Os voos saíam a 108–182 % do tempo
  útil; nos mesmos casos ficam entre 61 e 86 %. O resumo da operação conta
  o tempo fixo também nos voos por células.
- **Margem do magnetómetro nas células** (#119): a margem em metros era
  substituída pela margem por célula e o levantamento saía sem ela, sem
  aviso. As células do bordo levam agora a margem que lhes fica encostada
  (203,1 ha no caso de teste, como no plano único; eram 150,0 ha).
- **Dupla grelha** (#120): a duração da lista de voos conta a inversão
  entre grelhas, como o KMZ (diferiam cerca de 12 s).
- O aviso de voo acima do tempo útil deixa de mandar reduzir um campo que
  o modo «Bateria» não tem.

### Alterado (tecto do lado das células, #121)

- O «Lado máx. (VLOS)» da divisão por bateria deixa de ser 500 m fixos e
  passa a ler a distância VLOS da aeronave no equipamento: 1000 m no
  M300 RTK e no M400, 500 m nas restantes. Com câmara ou LiDAR no M300 e
  no M400 os voos ficavam entre 24 e 54 % do tempo útil por causa do
  tecto. Um valor escrito no painel prevalece; os 500 m gravados nos
  projetos anteriores leem-se como automático, pelo que um projeto de
  M300 ou M400 dividido por bateria abre com células maiores. O cartão
  diz quando é o tecto, e não a bateria, que limita o lado.

### Corrigido (revisão do código do magnetómetro, #99)

- **Divisão por linhas** (#100): com linhas compridas, a divisão dava um
  voo por linha, sem troços de controlo (13 voos a 27 % do tempo útil
  num rectângulo de 3000 × 600 m). Um voo leva agora pelo menos duas
  linhas, com menos troços de controlo se for preciso (nunca menos do
  que dois cruzamentos por linha), e o último voo não fica com uma só
  linha. As linhas repetidas e a linha de referência deixaram de poder
  levar um voo acima do tempo útil (chegava ao dobro), e sem linhas de
  controlo o tempo de cada voo passa a contar as ligações compridas.
- **Linha de referência** (#101): é a linha de controlo que cruza mais
  linhas, e não a do meio da lista, que desde os troços dos cantos caía
  muitas vezes num troço curto. Cada voo voa-a uma vez, inteira, e na
  tabela das linhas sai como `control`; deixou de gerar um aviso de
  cruzamentos que não se podia resolver.
- **Troços de controlo** (#102), pelos critérios do programa de
  processamento: o troço útil passa 10 m para lá da primeira e da última
  linha que cruza (antes terminava sobre elas, e esses cruzamentos não
  contavam), tem pelo menos 100 m úteis (alongado sobre as linhas
  vizinhas nos voos de duas linhas) e só conta cruzamentos no troço útil
  das linhas. As fiadas que cruzam uma só linha deixaram de ser voadas.
  O aviso do preflight conta com as mesmas regras, incluindo os 30 m
  entre os dois cruzamentos de uma linha.
- **Troços dos cantos** (#106): quando a um quarto ou a três quartos da
  linha o troço só cruzava essa linha, não era gerado; tentam-se agora
  outras posições. Uma linha com dois cruzamentos a menos de 30 m recebe
  outro troço.
- **Tabela das linhas com um só voo** (#103): quando a divisão por
  linhas cabia num voo, a tabela trazia as linhas de controlo por outra
  ordem, com outros sentidos e comprimentos do que o KMZ, e a coluna
  `kmz` vazia. Um só voo é agora o plano tal como se exporta, e a coluna
  `kmz` vem sempre preenchida.
- **Divisão em células** (#104): as linhas de controlo de cada célula
  saíam como `line`, e o aviso dizia que nenhuma linha tinha
  cruzamentos.
- **Ordem de voo com bases** (#105): a base do voo que leva a manobra de
  calibração passa a ser a primeira na numeração dos voos, para a manobra
  ficar à cabeça do primeiro voo que se voa; a tabela das linhas segue a
  ordem de voo, e uma linha só é `repeat` se já tiver sido voada.
- **Parâmetros gravados com o magnetómetro** (#107): o projecto e a
  sessão gravavam os parâmetros já com o que o sensor impõe (espaçamento
  manual, prolongamento, linha de controlo), e a troca para outro sensor
  depois de recarregar ficava com eles. Grava-se agora o que o utilizador
  deixou.
- **Erros menores** (#108): o aviso das linhas curtas deixou de contar os
  lados da manobra de calibração e diz o limite certo (o dobro do
  prolongamento); o amortecimento das curvas mede o troço na horizontal
  (com desnível, dois amortecimentos somados podiam passar o troço); o
  preflight mostra o corte em segundos que o prolongamento dá de facto
  (limitado a 300 m, a 15 m/s são 20 s e não 30); a tabela das linhas só
  se exporta com o seguimento de terreno, como o KMZ; e no relatório o
  magnetómetro aparece como «Sensor», sem GSD nem número de fotografias.

### Alterado

- **A margem da área já não entra nas zonas de exclusão.** A margem
  crescia também para dentro de cada buraco do polígono, que encolhia da
  largura da margem e podia desaparecer. Agora cresce só para fora do
  contorno. O prolongamento das linhas continua a entrar no buraco: o
  buraco é uma zona a não levantar, e a rota atravessa-o em trânsito.
- **Modelo de tempo medido**: uma ligação comprida entre linhas (a
  travessia de uma zona de exclusão, a ida para uma linha de controlo) já
  não cabe nos segundos medidos entre linhas vizinhas; o que passa de
  metade desse tempo à velocidade de cruzeiro conta por cima. É uma
  estimativa por excesso, sem medição própria. Uma mudança de direcção
  sem inversão de sentido (a entrada numa linha de controlo, os cantos do
  voo de calibração) conta metade do tempo medido, que é o de uma
  inversão; também sem medição própria.

### Por confirmar (exportação no Matrice 400)

- **Nenhum KMZ desta aplicação para o Matrice 400 foi importado num
  comando.** As páginas da DJI não nomeiam o M400 em nenhuma coluna
  «Product Support» dos elementos WPML; a aplicação escreve para ele os
  mesmos elementos do M300 RTK. O validador de conformidade regista-o como
  divergência aberta (docs/VALIDACAO.md, 7.1).

### Alterado (vista 3D)

- **A vista 3D fica à escala da missão.** A cena era o relevo carregado
  inteiro: com o relevo global, mais de 20 km de lado, sobre os quais se
  estendia uma imagem de satélite de 2048 píxeis (cerca de 11 m por píxel,
  quando o mapa de base chega a 0,3 m) e uma malha de 200 quadrículas (mais
  de 100 m cada). O pormenor passa a ser a missão — área, rota, bases, alvos
  e fotos — com uma margem; a imagem usa o maior zoom que lá cabe (até 4096
  píxeis num computador, 2048 num telemóvel) e a malha vai até 400
  quadrículas, com 2 m por alvo. Numa área de 1 km a imagem fica abaixo de
  1 m por píxel. O resto do relevo carregado continua desenhado em volta,
  mais escuro e em baixa resolução, para o horizonte e a vizinhança não
  desaparecerem. Com um MDT importado, que já vem recortado pela missão, a
  cena continua a ser o relevo todo, agora com a malha e a imagem mais finas.

### Corrigido (exportação)

- **«Personalizado» deixa de declarar M300 RTK + Zenmuse P1 sem ninguém o
  ter escolhido.** A aeronave e o payload «Personalizado» nasciam com os
  enums 60 e 50 escritos num grupo fechado («Enums WPML (avançado)»), e uma
  missão exportada assim abria no Pilot 2 como M300 RTK com a P1, com a
  óptica de omissão a ser a do Mavic 3E. Já não há omissão: o grupo chama-se
  **O que o KMZ declara**, abre à vista, e a aeronave e a câmara escolhem-se
  pelo nome (a lista da página de suporte de produtos da DJI, com o par
  `tipo/subtipo` ao lado; «Outra» para escrever os números, agora também o
  subtipo, que ia sempre a 0). Por escolher, o preflight bloqueia a
  exportação em todos os modos e a fronteira do exportador recusa o ficheiro
  (`wpml-enums-missing`); escolhido, o preflight diz o que o KMZ declara. Um
  projecto gravado por uma versão anterior com «Personalizado» abre com os
  enums que tinha e **por confirmar**: não se distingue um M300 + P1
  escolhido da omissão em que ninguém tocou, e é preciso confirmar ou
  escolher antes de exportar. Num M300 RTK com payload «Personalizado» só a
  câmara se escolhe (a aeronave é a do catálogo). Os payloads de catálogo
  não mudam, nem os ficheiros de referência. O editor da câmara própria diz
  que os valores iniciais são os do Mavic 3E.

### Acrescentado (exportação)

- **Posição do payload no M300 RTK e na aeronave própria.** A
  `payloadPositionIndex` ia sempre a 0 (o suporte de baixo à esquerda do
  M300), e nada a mudava: uma P1 ou um Mapper+ montados noutro suporte
  recebiam as acções de gimbal e de foto num suporte vazio. A aeronave
  passa a dizer os suportes que tem (no M300 RTK e na própria, 0, 1 e 2 da
  página de suporte de produtos da DJI; nas integradas, M3E e M4T, só 0) e
  o cartão 1, e o topo dos painéis dos outros modos, mostram **Posição do
  payload** quando há mais do que um, com a nota de que tem de ser o suporte
  onde o payload está montado. A escolha fica no projecto (um projecto
  anterior, ou um valor que a aeronave não tem, abre em 0; mudar para uma
  aeronave sem o suporte volta a 0), aparece no relatório, na checklist e na
  ficha da base ao lado da aeronave, e vai para o `payloadInfo` e para cada
  acção de câmara e de gimbal, nos dois ficheiros. A fronteira da exportação
  recusa uma posição que não seja 0, 1 ou 2 (aceitava qualquer número). Os
  ficheiros de referência não mudam. **Por verificar no campo**: o suporte
  real da P1 e do Mapper+, e se o Pilot 2 dirige ao payload certo as acções
  de um KMZ com posição diferente de 0.
- **Versão do WPML à escolha** (namespace dos dois ficheiros). A
  exportação continua a declarar `wpmz/1.0.2`, a dos exemplos da
  especificação e a única que voou (M3E e M4T), em todas as aeronaves; os
  KMZ escritos pelo Pilot 2 num M300 declaram `1.0.3` e os do Matrice 4
  `1.0.6`. Para o ensaio de um comando que recuse a 1.0.2 se fazer sem
  mexer no código, **Versão do WPML**, ao lado das acções de segurança (no
  cartão «Bases e segurança» da área e no cartão das acções dos outros
  modos), escolhe 1.0.2, 1.0.3 ou 1.0.6. Só muda o atributo, o mesmo nos
  dois ficheiros e em cada KMZ de um ZIP; os elementos continuam os da
  1.0.2. Fica no projecto (um projecto anterior abre com a 1.0.2), o
  preflight deixa uma nota enquanto a versão não for a 1.0.2, e a fronteira
  recusa qualquer outro valor (iria para dentro de um atributo XML). Os
  ficheiros de referência não mudam. **Por ensaiar no campo** (VALIDACAO
  §5.3): dois KMZ iguais salvo a versão, no M300 e no M4T.

### Corrigido (exportação)

- **M4T grande-angular: a lente passa a `visable`** (era `wide`), no
  `imageFormat` do template e no `payloadLensIndex` de cada acção de
  câmara, nos dois ficheiros. É a grafia de todos os ficheiros reais do
  Matrice 4 escritos pelo Pilot 2 (missão de waypoints de um M4E, patrulha
  e modelo de terreno de um M4T), nenhum dos quais escreve `wide`; a página
  viva da especificação lista `visable` no `payloadLensIndex` e diz que o
  M4D/M4TD só aceita `visable` e `ir`. A térmica continua `ir`; o M3E e a
  P1 continuam sem lente. `visable` não escolhe entre a grande-angular e as
  teles: a foto sai da câmara do zoom corrente. **Por confirmar em voo**
  (contar `_V` e `_T`): o voo de Outubro foi anterior à lente por acção.
  Os ficheiros de referência não mudam (não há nenhum do M4T).
- **O rumo próprio de um waypoint no `template.kml` sai sem
  `waypointHeadingAngleEnable`**, como no template que o Pilot 2 escreve
  numa missão de waypoints de um M4E; o elemento não está nas tabelas da
  DJI e continua no `waylines.wpml`, onde o Pilot 2 o escreve. Modo,
  ângulo e sentido de rotação são os mesmos nos dois ficheiros, e um teste
  compara-os waypoint a waypoint, com os grupos de acções, na fachada, na
  órbita, na circular e nos pontos de inspecção. O gimbal fica em `manual`,
  com o pitch nos `gimbalRotate` dos dois ficheiros (METODOS §11). Mudam
  os ficheiros de referência da fachada e da órbita (só o template, uma
  linha a menos por waypoint). A ida e volta no comando está por fazer.
- **Nenhuma acção de câmara com LiDAR, em nenhum modo e em nenhum dos dois
  ficheiros.** Um LiDAR montado num Skyport (o Mapper+ no M300) não tem
  gimbal nem disparo que o WPML comande. A exportação já omitia o grupo
  global de gimbal, mas os grupos por waypoint não olhavam para o sensor:
  uma órbita M300 + Mapper+ saía com uma rotação de gimbal por mudança de
  pitch (e, em vídeo, com `gimbalEvenlyRotate` em cada troço e o
  `startRecord`/`stopRecord`), e o mesmo acontecia na circular, na
  fachada, nos pontos de inspecção, na foto por waypoint e no marcador nadir
  da dupla grelha — no `waylines.wpml` e no `template.kml`, que leva os
  mesmos grupos. O gatilho por distância ou tempo também não olhava para o
  sensor (no corredor só não saía porque o intervalo de um LiDAR é nulo).
  Com LiDAR deixa de sair qualquer `takePhoto`, `startRecord`,
  `stopRecord`, `gimbalRotate` ou `gimbalEvenlyRotate`; o rumo por
  waypoint e a espera (`hover`) ficam, porque são da aeronave. Os ficheiros
  de referência não mudam.
- **Campos dentro dos intervalos das páginas vivas da especificação WPML**
  (Novembro de 2026). A altura de regresso (`globalRTHHeight`) passa a ser
  recusada na fronteira fora de [2, 1500] m (aceitava de 0 a 2 m); o valor
  automático é sempre ≥ 100 m e a interface já recortava a 20 m. O tecto de
  waypoints passa a ser uma só constante: `wpml:index` vai de 0 a 65535,
  logo 65536 waypoints cabem numa rota, e o preflight, que tinha a sua
  própria constante, bloqueava já esse caso. Uma `durationS` de 0 deixa de
  sair como `wpml:duration` 0 — o que dava outra vez o 100 % e «00:00» do
  primeiro voo — e cai em distância / velocidade, como sem ela; numa rota
  de comprimento nulo sai 0, nunca NaN.
- **Aviso de velocidade acima de 15 m/s.** A transição para a rota
  (`globalTransitionalSpeed`) já saía limitada a 15 m/s, o tecto
  documentado, mas a velocidade da rota (`autoFlightSpeed`, [1, 15] na
  tabela CN) vai tal qual, e a aeronave personalizada deixa pedir até
  20 m/s. O preflight passa a avisar acima de 15 m/s; não bloqueia, porque o
  próprio Pilot 2 escreve 21 m/s numa missão de waypoints de um M4E.
- **`fileSuffix` continua omitido no `takePhoto`**, desvio aceite (E2 da
  revisão de Outubro), agora com a evidência dos ficheiros reais: nenhum
  escreve `fileSuffix` num `takePhoto`, e o M3E e o M4T voaram e
  fotografaram sem ele. Um sufixo com texto mudaria o nome de todas as
  fotos.

### Alterado (preflight e documentação)

- **P1 e Mapper+ no M300: a limitação dita, com a alternativa.** A página
  de suporte de produtos do Cloud API lista para o M300 RTK só a série
  H20/H30 e diz «Can't support third-party payload now»; os `50/1` da P1
  e `65535/0` do Mapper+ vêm só dos 81 KMZ escritos pelo Pilot 2 neste
  M300, que provam o que o comando escreve e não o que aceita importar. O
  lembrete do primeiro voo dessas duas combinações, que era o genérico,
  passa a dizê-lo (`unverified-combo-enums`, nota): de onde vêm os enums,
  que estão fora da tabela, e que a importação está por confirmar antes do
  dia de campo. Em `docs/VALIDACAO.md`, a matriz ganha a linha da térmica
  do M4T e diz, em cada linha por voar, o que falta; a nova §5.4 tem o
  procedimento (importar a P1 e o Mapper+, comparar com um KMZ do Pilot 2
  para o mesmo payload, registar versões) e as alternativas por ordem,
  todas sem mexer no código: namespace 1.0.3, o suporte real, `50/0` ou
  `65534/0` pelo payload personalizado, e planear no comando a partir do
  KML da área. Os READMEs dizem a limitação e deixam de chamar «documentado»
  ao 65534 do Mapper+, que a exportação não escreve. A exportação e os
  ficheiros de referência não mudam. **Por fazer no campo**: a importação
  dos dois KMZ.

### Interno (testes)

- **O KML da área que a interface dá para o Pilot 2 fica fixado de ponta a
  ponta.** Um cenário E2E importa uma área com um buraco, exporta o KML
  pelo botão e confirma um só Placemark com um só Polygon, só o anel
  exterior (sem buracos, base, GCPs nem faixas), e o aviso do buraco no
  título do botão; os KML de bloco já o tinham. Nos READMEs, o `mapa/` do
  ZIP por base diz que é para o Google Earth e não para o Pilot 2.
- **Dicionário da especificação WPML a partir das páginas vivas da DJI.**
  `tests/spec/wpml-spec.json` vinha do clone `dji-sdk/cloud-api-doc`,
  parado em 2024-11, sem o Matrice 4; passa a vir das páginas vivas do
  Cloud API (template-kml, waylines-wpml e common-element de 2026-11-05;
  suporte de produtos de 2026-10-14). `npm run spec:wpml -- --fetch`
  descarrega-as para `.cache/dji-docs` (git-ignorada: o texto da DJI não
  entra no repositório), `tools/lib/pagina-dji.mjs` lê o pedaço JavaScript
  de cada página sem o executar e converte-o no Markdown das fontes do
  clone, e o JSON regista o URL, a data que cada página declara e a do
  descarregamento; `--check` continua a falhar se o JSON divergir, e
  `tools/wpml-spec-diff.mjs` dá a diferença semântica entre dois
  dicionários. O dicionário ganha 16 elementos (os do Matrice 4 e do
  M4D/M5TD), o intervalo do `globalRTHHeight`, o M4D/M4TD, M4E/M4T e M5TD
  em 203 colunas de suporte, os enums das aeronaves e das câmaras (tabelas
  da página de suporte de produtos, para onde os da tabela passaram a
  remeter), a secção de cada entrada e a versão do namespace dos exemplos;
  e deixa de tomar «Note» por um valor de enum e de perder os valores das
  listas (`payloadLensIndex`). O validador passa a verificar o modelo
  exacto (o M4T já não se valida como a classe M3E), os enums da página de
  suporte de produtos, as listas valor a valor e o namespace; saíram as
  excepções que a página viva dispensa (o M4T nas tabelas de aeronaves e
  câmaras, a lente por acção no M4T, as do M350), e o teste falha também
  quando uma excepção deixa de ser usada. A matriz passa de 64 para 287
  casos: todos os modos em cada aeronave e payload (M3E, M4T grande-angular
  e térmica, M300 + P1, M300 + Mapper+, própria em câmara e em LiDAR), a
  posição do payload 1 e 2 e o namespace 1.0.3 e 1.0.6. Duas divergências
  ficam abertas e contadas: `useStraightLine` e `globalUseStraightLine`
  escritos no M300 RTK, que a coluna de suporte não lista (VALIDACAO §7.1,
  com a tabela das divergências face à documentação de 2026-11-05). A
  exportação não muda.

## 1.6.0 — 2026-10-21

### Alterado

- **Operação do dia e tablet.** Com a área dividida em voos e as bases
  marcadas, o botão «Operação do dia», por baixo das métricas, abre à
  direita do mapa o painel do dia de campo, no lugar delas e com o painel
  de parâmetros recolhido: os conjuntos de baterias contra os da equipa, o
  tempo total com as deslocações e o voo mais longo; o voo seguinte, com
  «Ver no mapa» e «Marcar feito»; e a ordem do dia, uma linha por voo pela
  ordem de voo, com a base, a barra do tempo no bloco e da deslocação
  contra o tempo útil, a percentagem e a maior distância à base. No mapa,
  o voo em foco fica com o contorno do bloco, um anel na base e o rótulo,
  e os feitos com um visto. Feito é o voo com a «Hora fim» no «Registo de
  voos» da checklist de campo: «Marcar feito» escreve lá a hora de agora
  (com as linhas do plano, como «Importar blocos do plano») e desmarcar
  apaga-a, sem um registo à parte; o JSON da checklist só muda quando o
  registo muda. No tablet (até 1179 px de largura) o cabeçalho fica numa
  linha, com botões de 44 px e a configuração, a ajuda e a língua num menu
  «⋮» (num tablet ao alto, também as vistas); o painel de parâmetros é uma
  folha que se recolhe, e o botão «Painel», no fundo da barra dos modos,
  mostra-o e esconde-o em qualquer ecrã; as métricas começam num botão. Os
  números, os ficheiros exportados e os controlos são os mesmos.
- **Checklist de campo em separadores e folha A4 de cada base.** As três
  fases sobem para o topo, em separadores com o progresso e os críticos
  por fazer (as setas mudam de fase); os grupos fecham no título, com o
  progresso numa linha, e os itens têm 52 px com caixas de 24 px, para
  usar com luvas. Na fase Durante, um selector de voo mostra a base, a
  zona, o RTH, o tempo e o KMZ do voo escolhido (as caixas «Por voo» são
  as mesmas em todos os voos, como sempre). As acções de segurança do KMZ
  ficam em linhas e as fichas por base num cartão por base, que abre a
  folha A4 dela: o voo e o lugar no dia, o aviso da zona reduzida, a zona,
  a altura no comando, o RTH e o tempo, um código QR com a ligação dos
  mapas do ponto da base, a zona numa régua, as alturas e o alcance, os
  voos com o KMZ, o que conferir no Pilot 2, os críticos da descolagem e o
  registo do voo para preencher à mão; imprime-se uma ou todas
  («Imprimir as N fichas», uma página A4 por base; a de uma base com
  muitos voos sai em várias, sem blocos cortados e com o número de cada
  página no rodapé). O registo de voos mostra primeiro o que vem do
  plano. O JSON exportado e a checklist gravada são os mesmos, byte a
  byte; o código QR é do lean-qr 2.7.4 (MIT).
- **Painel da área em secções que fecham.** Os sete cartões abrem e
  fecham no título, um de cada vez, como os dos outros modos (abrir um
  fecha o que estava aberto), e, fechados, dizem o essencial numa linha
  («451.96 ha · relevo global (~30 m)», «20 voos · 5 h 27 min · sem
  bloqueios»); à partida abre-se a área e, quando ela chega, os parâmetros
  de voo, e o cartão que o operador deixa aberto (ou nenhum) fica lembrado
  neste aparelho; um cartão fechado abre-se sozinho quando passa a ter o
  que mostrar (marcar uma base, a base escolhida no mapa, um erro ao
  importar) e fecha o outro, sem mudar a escolha do operador. Os campos
  ficam em grelha, com a unidade dentro da caixa, e as escolhas curtas em
  botões segmentados. As
  bases passam a uma tabela (base, voos, zona, cota) e o detalhe de cada
  uma abre na sua linha: com 20 bases o painel deixa de ter perto de
  7800 px. «Seleccionar a base A» (o rótulo) e «Atribuir blocos a esta
  base» eram a mesma acção com dois nomes: fica a segunda, no detalhe; sem
  blocos, o detalhe tem «Mostrar a zona no mapa». O
  «Resumo e exportar» junta os números do plano, a tabela dos voos, as
  exportações em linhas (os mesmos nomes do menu do cabeçalho) e, no fim, o
  par do cabeçalho, sem botões repetidos. As gavetas abrem-se num botão
  que diz o que têm («Linhas de voo, disparo e câmara», «Datum vertical e
  mais opções», «Pontos de apoio (GCP)», «Pontos de inspecção»), com uma
  seta virada para ele; as das bases e do resumo, pequenas, passaram para
  dentro da secção. Os números, os ficheiros exportados e os controlos são
  os mesmos.
- **Exportar voos: dois pares iguais, KMZ e KML.** O cartão «Resumo e
  exportar» da área dividida em voos passa a ter as duas saídas em pares,
  cada uma com todos os voos soltos num ZIP e numa pasta por base: KMZ, a
  rota de cada voo — «Todos os voos (KMZ, ZIP)» (`…_voos.zip`) e «Voos por
  base (KMZ, ZIP)» (`…_voos-por-base.zip`), mais «Um voo (KMZ)» —; KML, o
  polígono de cada bloco para a missão de mapeamento do Pilot 2 — o novo
  «Todos os blocos (KML, ZIP)» (`…_kml.zip`, os KML de bloco soltos na
  raiz, também sem bases) e «Blocos por base (KML, ZIP)»
  (`…_kml-por-base.zip`) —, mais o mapa «Bases e blocos (KML)». Os KML de
  bloco são os mesmos nos dois ZIP (nome, ordem e texto); os KMZ e o ZIP
  por base não mudam. Os pares por base aparecem só com bases, os dois ao
  mesmo tempo.
- **Face, Órbita, Corredor e Circular em secções.** Os painéis dos outros
  quatro modos passam ao painel em secções do modo Área, pela ordem do
  trabalho, uma aberta de cada vez e, fechadas, com o essencial numa linha
  e o estado (✓, avisos, o voo mais longo contra a bateria). Os resultados
  ficam onde se decidem: as passagens e o GSD por baixo dos parâmetros da
  face, os anéis vistos de lado por baixo da geometria da órbita, as
  passagens por baixo da meia-largura do corredor, o conselho da
  sobreposição nos círculos, os voos do corredor numa tabela com a base,
  o tempo no troço e com a deslocação. Cada painel acaba em «Resumo e
  exportar»: mosaicos, a barra do voo mais longo com os números das
  métricas, a linha do preflight («Ver» abre a lista), o botão de exportar,
  que é o do cabeçalho, o nome do ficheiro e «O que vai no KMZ», para onde
  passam os nomes técnicos do WPML que estavam nas dicas. O aviso do
  afastamento não verificado da face leva ao separador Área. As acções do
  desenho têm os nomes da área («Anular último», «Concluir»; no circular,
  «Polígono» e «Limpar área»), o eixo do corredor desenha-se em «Desenhar o
  eixo», e cada base do corredor retira-se na sua linha. Os números, os
  ficheiros exportados e os controlos são os mesmos.
- **Cabeçalho e preflight do desenho novo.** A letra passa a ser a Inter,
  que vem com a aplicação (funciona sem rede), e a paleta a azul-ardósia do
  desenho aprovado, em toda a interface. O cabeçalho: o nome e a versão; o
  projecto — o nome da missão e se está gravado, com mudar o nome, guardar
  e abrir (as acções do cartão 1, que lá continuam; um ficheiro que não
  abre diz o erro por baixo do cabeçalho, em qualquer separador) —; as
  vistas (só com o ícone abaixo de 1800 px de largura, para o cabeçalho
  caber numa linha a 1440 px); a pastilha do preflight; o botão de exportar
  partido — a parte principal é a de sempre, com o mesmo nome e a mesma
  dica, e a seta abre «Exportar KML da área», que sai do cabeçalho para
  este menu e lá está em todos os separadores, e as outras exportações do
  separador com os nomes do painel: na área, as de «Exportar voos»; na
  órbita, o KMZ por nível; no circular, o KMZ por bloco —; configuração,
  ajuda e língua. O preflight abre por cima do mapa, sem o empurrar, com as
  contagens no topo, os bloqueios primeiro e os avisos repetidos do mesmo
  tipo numa tabela: as quinze frases «Zona da base X reduzida…» passam a
  uma linha por base, com os mesmos números. Esc fecha. Sem bloqueios, a
  pastilha diz só os avisos («3 avisos»). Os ficheiros exportados não
  mudam.
- **Ecrã principal: modos à esquerda, desenho e métricas sobre o mapa.**
  Os cinco modos passam a uma barra vertical à esquerda do painel (ícone e
  nome), e o painel, de 360 px, ganha a altura da antiga grelha de botões;
  o mapa fica com o resto e nada o empurra. As formas da área (Polígono,
  Rectângulo, Quadrado) saem do cartão 2 para uma barra de desenho sobre o
  mapa, com «Base» e «Inspecção», rótulos curtos das acções dos cartões
  5 e 6, que dão o nome e a dica aos botões: a mesma acção tem o mesmo
  nome em todo o lado, e «Marcar pontos no mapa» passa a «Marcar pontos de
  inspecção». O zoom e as camadas ficam no canto de cima à esquerda. As
  métricas são um cartão opaco à direita do mapa, rótulo à esquerda e
  valor à direita, com o voo mais longo e uma barra contra o tempo útil;
  recolhem-se num botão com o GSD e os voos (num mapa estreito começam
  recolhidas), e sem plano não aparecem (eram mosaicos translúcidos por
  cima da missão, com traços antes de haver área). Os números são os
  mesmos. Uma área importada ou aberta fica enquadrada por baixo da barra
  de desenho e à esquerda do cartão aberto, e não ao centro, por baixo
  dele. A legenda é um cartão opaco com interruptores e os símbolos do
  mapa (blocos e faixas na cor da base, início e fim da rota, o pino da
  base, as bacias de visão em «Análise»), e a margem a 0 % deixa de se
  desenhar por cima do contorno da área. Sem área, os «Primeiros passos»
  (três) ficam por baixo da barra de desenho.
- **Janelas e vistas do desenho novo.** A Configuração passa a quatro
  secções com um índice (aeronaves e baterias, zona de descolagem, piloto,
  ficheiro e dados), com as baterias numa tabela e esquemas da zona e da
  linha de vista com os valores configurados; os mesmos campos, limites e
  valores por omissão, guardados como antes (eram uma coluna em que só se
  via a primeira parte). A Ajuda ganha um índice de tópicos, com grupos, e
  uma pesquisa na língua aberta, sem maiúsculas nem acentos, que deixa no
  índice só os tópicos com as palavras e as realça; os textos são os
  mesmos, só arrumados (eram uma coluna de ~5400 px), mais o perfil de
  elevação, a legenda da vista 3D e um tópico «Zona de descolagem» (o
  raio, a cota mais baixa, o ganho, a redução junto a uma corta e o pior
  caso do alcance visual e do trânsito). O Aviso antes de usar mostra o texto
  integral em cinco pontos numerados, com a declaração ao lado do botão;
  aceita-se e guarda-se como antes. A vista 3D tem a legenda nas cores da
  cena (a rota e os waypoints nas cores das bases), com a escala das cotas
  do relevo e o exagero vertical escolhido; a cena não muda. O perfil de
  elevação põe a folga mínima em destaque, com os limites das cores
  escritos (verde a partir de 30 m, âmbar de 15 a 30 m, vermelho abaixo de
  15 m) e o valor marcado no gráfico; cada voo do selector na cor da sua
  base; os mesmos números. As janelas fecham com Esc sem fechar a gaveta
  por baixo, e o foco entra nelas e volta a quem as abriu.
- **Relatório da missão do desenho novo.** O relatório passa a cartões,
  com uma barra em cima (as secções, Imprimir e Fechar) que não se
  imprime: a identificação (missão, data, plataforma, câmara, modo, área,
  relevo e posicionamento) com as contagens do preflight; o mapa, com os
  voos e as bases nos nomes e nas cores do planeador (A-1 … T-20), e ao
  lado a operação (voos, conjuntos de baterias, tempo total, o voo mais
  longo contra o tempo útil, VLOS) e a legenda; os parâmetros de voo e os
  números do plano; «Voos por base», com o que é comum a todos os voos
  numa linha e a ficha de campo de cada base numa linha da tabela
  (coordenadas, zona e o que a reduz, cota, RTH, voo, tempo com a barra
  contra o tempo útil e a deslocação noutro tom, e os minutos a voar,
  alturas no comando, VLOS), que junta a antiga tabela dos blocos (sem
  bases, uma linha por voo, em duas tabelas lado a lado quando são muitos:
  com 70 voos, 3 páginas, eram 4); as fichas inteiras de cada base
  abrem-se no botão por baixo da tabela e, abertas, imprimem-se; a
  segurança (fim da missão, perda de sinal, RTH, subida na descolagem,
  alturas no KMZ); o preflight como a lista do cabeçalho, com os avisos do
  mesmo tipo numa tabela e as notas (eram uma frase por aviso, sem as
  notas); a reprodutibilidade e as assinaturas. Com 20 bases o relatório
  passa de ~10 750 para ~4 300 px e a impressão de 13 para 5 páginas A4,
  em branco, com a identificação, o mapa, a operação e a legenda na
  primeira. Os números, os avisos e os ficheiros são os mesmos.
- **«Personalizada» em português.** A aeronave personalizada chama-se
  «Personalizada» (em inglês, «Custom») em todo o lado: nos selectores do
  cartão 1 e dos outros modos, na Configuração, no aviso do preflight, na
  checklist e no relatório; o payload personalizado chama-se «Personalizado
  / LiDAR» e a sua descrição («Definido manualmente») também se traduz.
  Os KMZ e KML não mudam: levam só os códigos da aeronave e do payload.
- **«Exportar KML da área» como o botão da missão.** O botão do KML no fim
  do cartão 7 e o primeiro item da seta do botão de exportar escrevem, em
  KML, o que o botão da missão escreve em KMZ: com a área num voo, o
  polígono da área, como antes; com a área em vários voos, os KML dos
  blocos num ZIP, numa pasta por base com bases (o mesmo
  `…_kml-por-base.zip` de «Blocos por base (KML, ZIP)») e todos soltos sem
  elas (`…_kml.zip`, o de «Todos os blocos (KML, ZIP)»). Chama-se
  «Exportar KML da área», com «(ZIP)» quando sai um ZIP, e a dica diz qual
  dos ZIP sai; o polígono da área inteira, sozinho, fica na seta, como
  «Polígono da área (KML)». Os ficheiros são os mesmos.
- **Sobreposição entre blocos no mapa.** Com a área dividida em células
  (mosaico ou quadrícula), onde dois blocos vizinhos voam a mesma faixa —
  a margem e os prolongamentos das faixas — o mapa desenha uma só linha às
  riscas, nas cores dos dois, com a espessura das outras e cortes a 45°, e
  a linha cheia de cada bloco acaba onde ela começa; antes via-se só uma
  linha por cima da outra. Com sobreposição, a legenda das faixas diz «às
  riscas onde dois blocos voam a mesma faixa». As rotas e os ficheiros são
  os mesmos.
- **Margem por bloco.** Com a área dividida em blocos, a margem (0 a
  30 %) lê-se pelo bloco e não pela área inteira: cada bloco alarga metade
  da percentagem do seu lado para cada lado, e dois blocos vizinhos voam
  em comum essa percentagem do lado (num bloco de 500 m, 10 % são 25 m
  para cada lado e 50 m em comum), para o ajuste entre as fiadas de voos
  diferentes. Antes, a percentagem era da área inteira: numa área grande,
  10 % eram centenas de metros à volta de cada bloco, que o lado por
  bateria não conseguia absorver (voos de LiDAR a 599 % do tempo útil). O
  lado dos blocos conta a margem nova, e o painel diz os metros de cada
  lado e os que os vizinhos voam em comum. Sem divisão, a margem continua
  a ser a da área.

### Corrigido

- **Checklist de campo: a última edição antes de voltar ao planeador.** A
  gravação espera 400 ms, e sair da página antes disso cancelava-a: faz-se
  agora ao sair (também ao fechar ou recarregar o separador). O registo de
  voos tem outro escritor, o planeador, que marca um voo feito escrevendo a
  «Hora fim» na linha dele: antes de gravar, e quando outro separador
  grava, a checklist junta o que lá está (as horas novas e as linhas do
  plano que ele juntou), em vez de escrever por cima; uma hora ou uma
  linha que a checklist apagou não volta. **Importar blocos do plano** já
  não repete os voos que têm linha. Sem outro escritor, a checklist gravada
  é a mesma, byte a byte. Só se juntam essas horas e linhas: duas
  checklists da mesma missão abertas ao mesmo tempo ainda gravam por cima
  uma da outra o resto (a ajuda e o manual de testes dizem para ter uma
  só aberta).
- **Desenho com cliques quase no mesmo sítio.** Três cliques quase no
  mesmo ponto podiam deixar dois vértices quase iguais seguidos, e o
  corredor ou a fachada aceitavam um eixo de um só ponto (dois vértices a
  2 cm): cada clique compara-se agora com o último vértice que ficou, e
  não com o clique anterior.
- **Inclinação sugerida numa faixa fina na diagonal.** Com as amostras do
  relevo alinhadas, o plano médio saía com qualquer inclinação (90° numa
  rampa de 5,7°) e a sugestão para encostas propunha faixas a 45°: quando
  as amostras não definem um plano, não há sugestão. Nos outros casos o
  plano é o mesmo, bit a bit.
- **Importar uma missão .kmz com etiquetas vazias.** Um `<wpml:index>`
  vazio ou em falta punha o waypoint no início da rota, um
  `<wpml:autoFlightSpeed>` vazio dava 0 m/s por cima das velocidades dos
  waypoints e as alturas vazias contavam como 0 m na altura da missão:
  uma etiqueta vazia conta agora como em falta.
- **Coordenadas junto a 0° no KML dos GCP e no das bases.** A menos de
  11 cm do equador ou do meridiano de Greenwich saíam em notação
  científica (`4e-7`): passam a graus decimais, como no KMZ e no KML da
  área. Fora disso o texto é o mesmo, carácter a carácter.
- **Métricas do separador aberto.** Nos separadores Corredor e Circular o
  grupo «Qualidade» do painel de métricas (GSD com o intervalo da incerteza,
  pegada, espaçamento e intervalo de disparo) mostrava os números da grelha
  da área. Passa a mostrar os do próprio separador: o corredor à sua altura,
  com o gimbal nadir e sem o intervalo da incerteza (que é da área); o
  circular o GSD à inclinação do gimbal e a corda entre fotos ao longo do
  círculo, sem pegada nem espaçamento. Uma métrica que o modo não tem fica
  de fora; a área não muda.
- **Fotos por waypoint com várias inclinações.** A face e a órbita diziam
  «150 fotos (1 por waypoint)» com três inclinações por ponto: passam a
  dizer quantas fotos cada waypoint tira («450 fotos (3 por waypoint, uma
  por inclinação)»). Na órbita com várias inclinações a nota da exportação
  falava de voo curvo contínuo com uma foto por waypoint, quando o KMZ pára
  em cada ponto e tira uma foto por inclinação, e a linha «gimbal por nível»
  repetia a primeira inclinação: passam a dizer a paragem e as inclinações
  de cada ponto; a nota da face idem. Só texto: os ficheiros não mudam.
- **Checklist de campo: o previsto não é o voado.** «Importar blocos do
  plano» escrevia o tempo previsto de cada voo na coluna «Duração (min)»,
  que é a do tempo realmente voado, e o registo exportado ou impresso
  mostrava tempos planeados como se tivessem sido voados. O registo de
  voos ganha a coluna «Previsto (min)», antes da duração, que a importação
  preenche; a duração fica em branco para o piloto. As checklists gravadas
  antes abrem com a coluna nova vazia; o JSON e a impressão levam-na.
- **«1 necessário» e intervalos com as pontas iguais.** Os conjuntos de
  baterias diziam «1 necessários» (painel de métricas, cartão 7, ficha de
  campo e linha do dia, que dizia também «1 voos»): com um voo passam ao
  singular. A ficha dizia «150–150 m (rel. à descolagem)» quando a altura
  do 1.º waypoint é a máxima: fica «150 m», e o mesmo para os outros
  intervalos que podiam sair com as duas pontas iguais depois do
  arredondamento (GSD e sobreposição efectiva nas métricas e no relatório,
  altura AGL no relatório, cotas do terreno e altura acima do solo nos
  painéis). A lista das bases dizia «voos A-1» com um só voo («voo A-1»), e
  o conselho do circular «de 50 % a 50 %» quando só essa sobreposição dá o
  número de círculos.
- **Botões de exportar: um nome, e o que sai.** A exportação da missão do
  separador aberto tinha quatro nomes (cabeçalho «Exportar WPML Avançado
  (KMZ)», face e corredor «Exportar WPML (KMZ)», órbita e circular
  «Exportar missão única (KMZ)», área «Exportar a missão (KMZ)»), e dizia
  «(KMZ)» quando escrevia um ZIP (área com blocos, corredor partido em
  voos). Todos passam a chamar-se «Exportar WPML Avançado», com «(KMZ)» ou
  «(ZIP)» conforme o que esse clique escreve, decidido dos mesmos dados da
  exportação. O mesmo botão, no cabeçalho e no fim do painel do separador,
  tem também a mesma dica. O cartão «Resumo e exportar» da área acaba
  sempre no par do cabeçalho, igual em tudo — «Exportar KML da área» e
  «Exportar WPML Avançado», pela mesma ordem, com a mesma dica, o mesmo
  preflight e o mesmo ficheiro: o KML chamava-se ali «Área em KML» e vinha
  depois, e com a divisão em voos o botão da missão dizia «Exportar os
  voos por base (ZIP)». Com vários voos a dica dos dois diz qual dos ZIP
  de «Exportar voos» sai: o dos voos por base, com bases, ou o de todos.
- **Relatório: um nome e uma cor por voo.** O relatório numerava os voos
  1…20 no mapa, B01…B20 na tabela e A-1… nas fichas de campo, com
  todas as bases num ponto laranja e os blocos nas cores dos blocos. Passa
  a usar os rótulos dos voos do planeador (A-1…) no mapa e na tabela (pela
  ordem de voo), a desenhar cada base com a sua cor e letra, e a colorir
  os blocos como o mapa (a cor da base de cada um). A linha do preflight
  mostra as mensagens traduzidas em vez dos códigos («base-zone-drop») com
  um glifo, e o datum vertical sai na língua da interface («unknown»).
- **Os totais de uma missão dividida em voos são a soma dos voos**:
  «Distância total» e «Tempo na missão (sem deslocação)» (métricas,
  relatório, resumo do projecto) somam a rota de cada bloco — a 3D, com
  seguimento de terreno —, o mesmo que cada KMZ leva em `wpml:distance` e
  `wpml:duration`, sem os troços entre blocos, que não se voam. Com
  seguimento de terreno contavam a rota de toda a área numa só peça, com
  esses troços e uma inversão a mais por bloco: 20 blocos de 500 m davam
  128,5 km e 3 h 55 min para 116,3 km e 3 h 33 min voados (+10 %); o corte
  da serpentina por faixas contava-os também sem seguimento de terreno
  (+1–2 %). Os ficheiros exportados, o preflight e o tempo de cada voo não
  mudam. O cartão 3 contava também os pontos desses troços nos «waypoints
  com altura própria» (612 para 589 voados): passa a contar os dos voos.

### Interno (testes)

- **O limiar de cobertura mede a união das três suites.** Sob o c8 o
  vitest corria os módulos transformados pelo Vite, que o c8 lia sem o mapa
  de fonte: os deslocamentos do código transformado caíam no ficheiro
  original nas linhas erradas (em `gimbal.js` as funções «cobertas» eram
  comentários e `shotPitches` nem aparecia), e juntar essa versão à do
  smoke perdia o que os unitários executavam. Com o c8 a medir, o vitest
  carrega `src/utils`, `src/mission`, `src/data` e `src/i18n` no Node tal
  como estão, como o smoke; só com isto os totais passam de 95,4 / 94,1 /
  80,5 % (linhas, funções, ramos) para 97,8 / 97,3 / 87,1 %.
- **Cobertura do código do ecrã pelo E2E** (`npm run test:e2e:cobertura`,
  só relatório, sem limiar e fora do CI): o E2E corre sobre uma build com
  mapas de fontes e recolhe a cobertura JS de cada página; os componentes,
  os hooks e o `App.jsx` (e `mission` e `utils`, para comparação) saem em
  resumo, tabela por ficheiro, HTML e lcov em `tests/e2e/out/cobertura/`.
  Até aqui só se media `src/utils/` e `src/mission/`, com as suites em Node.
- **Testes unitários para a lógica que não os tinha e para os casos
  raros**: o desenho, o armazenamento do browser, a ficha de campo, a
  inspecção, os erros com código, o MDT local, a importação de missões e de
  áreas, as recusas da exportação (cada uma com o código e a mensagem nas
  duas línguas), o corredor, a fachada, a órbita, o modo circular, os GCP,
  a geometria do plano e a cache do relevo, com entradas inválidas,
  caminhos de erro e combinações raras. Com eles, e a medida certa, a
  cobertura de `src/utils/` e `src/mission/` fica em 99,7 % das linhas,
  100 % das funções e 96,6 % dos ramos, e os limiares passam de 94/94/80
  para 99/99/96. Encontraram os quatro erros de «Corrigido» acima (o
  desenho, a inclinação sugerida, a importação de um .kmz e as
  coordenadas junto a 0°).

### Interno (repartição do `App.jsx`)

- **O `App.jsx` passa de 3422 para 1118 linhas**, sem mudar o que a
  aplicação faz: o que ligava os modos sai, tal como estava, para hooks em
  `src/hooks/` — aeronave, payload e bateria (`useHardware`), parâmetros de
  voo da área (`useAreaParams`), bases (`useBasesState`,
  `useBaseActions`), trânsitos, baterias e métricas (`useMissionOps`),
  rota activa, vista 3D e fotos (`useActiveRoute`), verificações de
  segurança e preflight (`useRouteChecks`, `usePreflight`), fichas de
  campo e KML das bases (`useFieldSheets`), bacias de visão, mapa e
  atalhos da área (`useBaseViewsheds`, `useMapInteractions`,
  `useAreaTools`) —, e o cabeçalho, a área do mapa e as janelas passam a
  componentes (`AppHeader`, `MapPane`, `AppOverlays`).
- **Props e entradas agrupadas por domínio**: o resultado de cada hook tem
  nome no App (`hw`, `area`, `corridor`, `routeView`, `preflightState`…)
  e os painéis, os componentes do ecrã e os hooks recebem esses objectos
  inteiros, desmontados nas primeiras linhas nos mesmos nomes de antes (o
  painel da área passa de 113 props soltas para 10 grupos e 31 props; o
  `usePreflight` de 69 entradas para 21). Acrescentar um valor a um painel
  passa a mexer no hook e no painel, sem passar pelo App. A ligação ao
  projecto gravado (`useProjectSession`) fica como estava.
- **Impressões digitais no E2E**: um projecto fixo por modo (área com
  bases, área simples, corredor partido, face, órbita em vídeo e com várias
  inclinações, circular, inspecção) exportado pela interface; o resumo de
  cada ficheiro e o texto do preflight, das métricas, das bases e dos
  blocos têm de sair iguais aos de referência. Cada passo da repartição as
  reproduziu.
- **O lint falha com avisos** (`--max-warnings 0`): a regra das
  dependências dos hooks só avisava, e um memo mudado de sítio com uma
  dependência a menos passava a cadeia.

## 1.5.0 — 2026-10-20

### Adicionado (órbita e face: aeronave no painel, várias inclinações, vídeo sem degraus)

- **Aeronave e sensor no topo dos outros modos** (face, órbita, corredor e
  circular): a mesma escolha do cartão 1 da área, uma por projecto. Antes
  só se mudava no separador Área, e um modo sem câmara ficava sem fotos e
  sem maneira de a escolher.
- **Várias inclinações (com paragem)**, na órbita (terceiro modo de
  captura) e na face: em cada ponto a aeronave pára, espera o tempo pedido
  e tira uma foto por inclinação (`gimbalRotate` → `takePhoto`, num só grupo
  em sequência). Inclinações editáveis (1 a 5); por omissão −45°, 0° e o
  limite de cima do gimbal menos 5° (M3E e M4T 30°, P1 25°). Fotos e tempo
  contam cada inclinação. **Por confirmar em voo.**
- **Vídeo da órbita sem degraus**: o gimbal roda de forma uniforme ao
  longo de cada troço até ao ângulo do ponto seguinte (`gimbalEvenlyRotate`,
  gatilho `betweenAdjacentPoints`, como a especificação manda), com o
  ângulo à décima; antes saltava 1° à chegada de alguns pontos. **Por
  confirmar em voo**, também no M4T, que não está na tabela da DJI.

### Corrigido (sem câmara, sem fotos)

- Sem câmara activa (um LiDAR), a órbita e o circular contavam 0 fotos no
  painel e o KMZ levava na mesma um `takePhoto` em cada ponto: deixam de o
  levar.

### Corrigido (face com cantos: a exportação estava bloqueada)

- **Uma face com cantos não exportava.** As fotografias extra que rodam o
  rumo num canto (M2-E11, de 19 de Outubro) iam todas para o ponto da
  amostra seguinte: dois ou mais waypoints no mesmo ponto, que a DJI recusa
  (mínimo de 0,5 m), e o preflight bloqueava a exportação de qualquer linha
  de base em L. Passam a ficar entre as duas amostras, ao longo da linha
  afastada: do lado de fora do canto num arco à volta da aresta, ao
  afastamento exacto; do lado de dentro, repartidas pelo troço antes e
  depois do vértice da esquadria, que corta o canto a afastar-se das duas
  faces. A 1 m ou mais umas das outras ao longo da linha, e só com acções
  já voadas (waypoint com rumo e foto). A rotação no próprio canto (acção
  `rotateYaw`) fica para depois de um voo de teste.
- **Cantos agudos do lado de dentro.** Ao longo da linha afastada as fotos
  ficavam a um passo, mas em linha recta, através do vértice da esquadria,
  duas seguidas ficavam a 0,06–0,4 m (deflexões de 105° a 170° a 5 m de
  afastamento) e o preflight bloqueava. Cada grupo de posições a menos de
  0,9 m em linha recta passa a uma só: a que fica junto ao vértice, com o
  rumo do meio, a olhar para o fundo do canto. Só se tiram posições da
  linha afastada, nenhuma se aproxima da face. Num varrimento de 936 faces
  (deflexões de 10° a 170°, os dois lados, troços de 20 a 200 m,
  afastamentos de 5 a 60 m), nenhuma fica com waypoints seguidos a menos de
  0,5 m (eram 24).
- **Sobreposição muito alta a afastamentos curtos.** A amostragem da face
  nunca é mais densa do que 0,6 m ao longo da linha nem do que 0,7 m entre
  passagens: 95 % de sobreposição a 5 m pedia fotos a 0,35 m, e uma face
  baixa com imagens altas duas passagens quase à mesma altura, abaixo do
  mínimo da DJI.
- Do lado de dentro de um canto agudo com troços curtos, a linha afastada
  colapsava num coto (0,2 m num V de 135° com troços de 60 m) e saía um
  plano de dois waypoints quase no mesmo ponto: passa a ser recusado com a
  mensagem de canto ou troço curto.

### Adicionado (parâmetros de missão, confrontados com a especificação DJI)

- **Intervalo de disparo escrito à mão**: metros com «Distância» e
  «Waypoint», segundos com «Tempo». Vazio, o calculado de sempre (pegada ao
  longo da faixa × (1 − sobreposição frontal)). Escrito, entra em tudo o que
  usa o intervalo (plano, fotos no mapa e no 3D, estatísticas, avisos do
  obturador, sobreposição real), o painel mostra a sobreposição frontal que
  resulta, e o ficheiro leva o valor exacto: em «Tempo», os segundos
  escritos (`actionTriggerParam` > 0, common-element.md). O corredor
  continua com o intervalo automático.
- **Rumo fixo na grelha**: «Rumo da aeronave: segue a rota | fixo». Fixo,
  todos os waypoints (da rota e de cada bloco) levam o mesmo ângulo em
  `smoothTransition` (o modo que a especificação manda usar com um ângulo;
  `fixed` não leva ângulo): a câmara aponta sempre para o mesmo lado, para
  oblíquas viradas para a encosta e cada direcção de vista com a
  sobreposição lateral pedida.
- **Espera em cada foto** (acção `hover`, `hoverTime` > 0 s em todas as
  aeronaves, common-element.md): na face e em cada ponto de inspecção,
  depois de o gimbal rodar e antes do disparo; conta no tempo de voo.
- **Altura de segurança na descolagem e altura de regresso (RTH)
  editáveis**, nas acções de segurança de todos os modos: vazio = as de
  sempre (30 m; RTH acima do ponto mais alto de cada voo, no mínimo 100 m).
  Limites da especificação: `takeOffSecurityHeight` de 1,2 a 1500 m;
  `globalRTHHeight` sem limite na tabela, recortado a 20–1500 m. Os valores
  escritos entram nas verificações da deslocação, no cartão, na ficha e no
  preflight.
- **Altura e sobreposições próprias no corredor e no circular** (opção «…
  próprias», que começa nos valores da área); sem ela, as da área, como
  antes.
- **Descolagem da face e da órbita numa base**: «Descolagem: no pé da face
  (no chão do POI) | na base X». Numa base, as alturas exportadas somam a
  diferença de cotas entre o chão do alvo e a base (a cota da zona da base,
  como na área e no corredor); sem relevo que cubra os dois, ou com a base
  apagada, o preflight bloqueia.
- **Prolongamento nas pontas da face**: meia largura de imagem para lá de
  cada ponta, como o M2-E12 no corredor, para as pontas terem a mesma
  sobreposição do resto; desligável junto a outras paredes.
- **Corredor partido em vários voos** («Divisão em voos: por bateria»): o
  eixo corta-se em troços iguais, o mínimo para cada voo caber no tempo útil
  (5 % de margem); os troços sobrepõem-se uma pegada no corte. Cada voo
  descola da base mais próxima (ou à cota mínima do seu troço), tem o seu
  seguimento de terreno e sai num KMZ próprio, num ZIP; o mapa mostra cada
  voo na sua cor, com o rótulo (C-1, C-2…). As estatísticas, as baterias do
  projecto e o preflight contam cada voo com a deslocação da sua base: o
  voo mais longo e o aviso de bateria são os do pior voo com a sua
  deslocação, e o alcance visual o do pior voo.

### Adicionado (mapa e vista 3D)

- **Legenda das camadas** no mapa e na vista 3D: abre e fecha num botão, com
  o símbolo de cada camada com conteúdo e uma caixa para a mostrar ou
  esconder (área, margem, faixas, fotos, GCP, bases, pontos de inspecção,
  corredor, face, órbita, circular; no 3D, relevo, área, blocos, rota,
  waypoints, fotos, bases e GCP).
- **Fotos em todos os modos**: no mapa e na vista 3D, também na face, na
  órbita, no circular, e na área e no corredor com foto por waypoint (os
  waypoints com a acção de foto; na área com foto por waypoint só apareciam
  no 3D); as do corredor passam para a camada das fotos.
- Os textos fixos da vista 3D (estado das imagens, comandos, sem relevo)
  passam para os dicionários, em PT e EN.

### Corrigido (desacertos entre texto e código)

- Em «Tempo», o painel arredondava o intervalo ao mais próximo e o ficheiro
  por defeito: podia mostrar 2,2 s e escrever 2,1 s. Mostra agora o valor
  do ficheiro.

### Corrigido (campos numéricos e botões da divisão)

- **Campos levados ao limite a cada tecla.** Nos painéis do corredor, do
  circular, da face e da órbita, o valor ia para o limite à primeira tecla:
  com mínimo 5 m, escrever 30 no raio do circular dava 50 (o «3» passava a
  5), e os campos novos (altura do corredor, sobreposições, RTH com mínimo
  20 m) davam o mesmo. Estes painéis e as alturas de segurança passam a usar
  o campo do painel da área, que só aplica o valor quando se acaba de
  escrever (ao sair do campo, com Enter, ou 400 ms depois da última tecla se
  o número já estiver dentro dos limites) e só então o leva ao limite; um
  número por acabar («2.») já não apaga o valor.
- Os quatro botões da divisão em voos ficam em 2 × 2 no painel estreito
  (abaixo de 1024 px de largura): «Quadrícula» e «Nenhuma» não cabiam.

### Adicionado (fotos no mapa e no 3D, GCP à mão, terreno com foto por waypoint)

- **Onde as fotos saem com disparo por distância ou por tempo**: pontos
  âmbar no mapa, a cada intervalo ao longo da rota dentro de cada grupo de
  disparo (os mesmos grupos da exportação; sem fotos nas ligações longas),
  na área, nos blocos e no corredor. Com foto por waypoint cada foto já era
  um ponto da rota.
- **Fotos na vista 3D**: esferas âmbar sobre a rota onde a aeronave dispara,
  na área, nos blocos e no corredor — por distância ou por tempo, os pontos
  do mapa à altura do troço mais próximo da rota; por waypoint, os waypoints
  com acção de foto. Seguem o exagero vertical. O plano do corredor com
  relevo, o que a vista 3D e as verificações recebem, passa a levar as
  acções por waypoint reindexadas para os pontos do relevo (levava as do
  plano plano; a exportação já usava as certas).
- **Seguir terreno com foto por waypoint** (era um bloqueio): os pontos de
  foto do plano entram na rota densificada pela distância ao longo de cada
  faixa, com a altura interpolada entre as amostras do relevo (um ponto a
  menos de 0,5 m de uma amostra funde-se com ela), e as acções seguem os
  pontos; o WPML leva um `takePhoto` por ponto de foto com alturas que
  acompanham o relevo, também por bloco com bases. O código de erro
  `photo-waypoint` e o seu bloqueio no preflight deixaram de existir.
- **Alvos GCP arrastáveis**: o ponto do operador fica no projecto pelo id do
  alvo (`gcpConfig.manual`, no esquema), assinalado a branco; os outros
  seguem a heurística bordo + centro; «Repor posições» limpa-os. O KML dos
  GCP, o relatório e a área por GCP usam os pontos finais.
- **Palavras**: «conjuntos de baterias: n necessários» (era «precisos»);
  «Tempo na missão (sem deslocação)» e «Tempo total com deslocações» (era
  «trânsito»; em EN «Mission time (no transit)»), e «deslocação» em todas as
  mensagens em PT, na ajuda e nas notas de versão, com a concordância no
  feminino («a deslocação», «as deslocações»; a primeira troca deixou dez
  mensagens com «o deslocação»).

### Corrigido (M4T: fotos só nos cantos das faixas)

- **Grupos de disparo por intervalo em `sequence`.** Voo real num M4T
  (Outubro de 2026), grelha com disparo por distância: as fotos saíram só
  nos waypoints, que numa grelha são os cantos das faixas. Os grupos de
  disparo por distância e por tempo (`multipleDistance`, `multipleTiming`)
  saíam com `actionGroupMode` `parallel`, que não existe na especificação —
  o único modo de grupo é `sequence` (common-element.md) —, e nunca tinham
  voado: o voo do M3E (Setembro) foi com foto por waypoint. O resultado é o
  que se espera de um comando que, sem um modo válido, trata o grupo como
  «disparar ao chegar a cada waypoint do intervalo» em vez de «a cada X
  metros». Passam a `sequence`, com `actionId` 0, como a especificação
  recomenda. **Por confirmar em voo**: conte as fotos no primeiro voo (QA,
  secção 10). A estrutura da missão não muda: os waypoints ficam nos cantos
  das faixas e o disparo é por distância ao longo delas, como nas missões
  de mapeamento do próprio Pilot 2; a alternativa com um waypoint em cada
  foto é o «Disparo por: Waypoint».
- O KMZ do M4T foi aceite e voado pelo Pilot 2: os enums `99/1/89` ficam
  confirmados num comando real (`docs/VALIDACAO.md`, matriz).

### Adicionado (conformidade WPML automática — «nunca mais no campo»)

- **Dicionário da especificação WPML em JSON** (`tests/spec/wpml-spec.json`,
  gerado por `npm run spec:wpml` a partir das tabelas Markdown da
  documentação oficial da DJI, `dji-sdk/cloud-api-doc`): por elemento e pai,
  tipo, valores do enum, intervalo, obrigatoriedade (incluindo «obrigatório
  se…»), aeronaves suportadas e a ordem dos filhos dos exemplos.
- **Validador de conformidade** (`tests/lib/wpml-conformidade.mjs`) sobre
  uma matriz de 58 casos modos × aeronaves (área por distância, tempo e
  waypoint, com terreno, LiDAR; corredor; fachada; órbita em foto, por nível
  e em vídeo; circular; pontos de inspecção; em M3E, M4T grande-angular e
  térmica, M300 RTK com P1 e Mapper+, custom) e sobre os ficheiros
  dourados: cada par pai→filho existe na especificação ou numa lista de
  excepções com a prova (ficheiros reais do Pilot 2, voos); enums, booleanos,
  numéricos em decimal, intervalos, obrigatórios e «obrigatório se…»,
  suporte por aeronave, ordem dos filhos, coerência template ↔ waylines e
  empacotamento do KMZ. Apanha sozinho o `parallel` do M4T, o `aircraft`
  e o `caliFlightEnable` desta revisão.

### Corrigido (revisão da exportação, pacote B — exportador)

- **A lente vai em cada acção de câmara nos payloads multi-lente** (B2): no
  M4T, `takePhoto` e `startRecord` levam `payloadLensIndex` com o
  `imageFormat` do template (`wide` ou `ir`), antes de
  `useGlobalPayloadLensIndex`. Com 0 e sem lista, a lente ficava ao critério
  do firmware: no térmico ninguém sabia se saíam `_T` ou `_V`. M3E e P1
  (uma lente) ficam como no ficheiro que voou. **Por confirmar no primeiro
  voo térmico** (contar os `_T`): a tabela da DJI só lista
  `payloadLensIndex` para M30 e M3D, e o M4 não está na documentação.
- **O `template.kml` leva os mesmos grupos de acções e rumos do
  `waylines.wpml`** (M2): o Pilot 2 regenera o `waylines` a partir do
  template quando a missão é editada e gravada no comando, e sem eles no
  template uma reedição perdia, em silêncio, as fotos por waypoint, os
  rumos, o pitch por ponto e a gravação da órbita. Os waypoints com rumo
  próprio levam `useGlobalHeadingParam` 0 e o seu `waypointHeadingParam`;
  os grupos são calculados uma vez e escritos nos dois ficheiros, com os
  mesmos ids. O validador de conformidade passa a exigir a igualdade.
- **M300 RTK e M350 RTK: passagem sem parar só nos pontos colineares**
  (M3): `useStraightLine` não é suportado nessas aeronaves (a tabela da
  DJI só lista M30, M3E/M3T/M3M e M3D/M3TD), e o modo «vira antes do
  waypoint, passa» depende dele; sem ele, numa dobra o comando corta a
  curva com um raio que o ficheiro não controla. Nessas aeronaves só
  passam sem parar os pontos em que o rumo muda menos de 5° (vértices do
  terreno e fotos numa faixa recta); nas dobras do corredor a aeronave
  pára. M3E e M4T ficam como estavam.
- **O leitor de KMZ lê o referencial das alturas** (M8): um KMZ do comando
  com alturas absolutas (`WGS84`, `EGM96`) entrava como alturas relativas
  (116 m de cota viravam 116 m acima da descolagem); passa a ser recusado
  com a razão. Lê também os sub-enums de aeronave e payload, e, sem
  `<name>` (o Pilot 2 não o escreve), o nome da rota é o do ficheiro.
- **`gimbalRotate` por waypoint só quando o pitch muda** (M7): a órbita e a
  missão circular repetiam-no em todos os pontos (391 grupos em 30
  círculos); o waypoint 0 compara com o grupo global.
- **Velocidade de transição em [1, 15]** (M9): a versão chinesa da
  especificação dá [1, 15] a `globalTransitionalSpeed`; abaixo de 1 m/s
  saía o valor pedido.
- **O KML da área para o Pilot 2 vai sem buracos** (K-B1): a missão de
  mapeamento do Pilot 2 não tem zonas de exclusão, e um `innerBoundaryIs`
  no ficheiro era recusado ou voado por cima. Os buracos continuam a valer
  para os KMZ, que os contornam, e vão no KML «Bases e blocos». Os dois
  botões do KML avisam (título, e nota no cartão «Resumo e exportar»)
  quando ficam buracos de fora, quando a área tem várias partes e o KML
  leva só a maior (K-E1) e quando há células desactivadas dentro do
  polígono (K-M8).
- **KML «Bases e blocos»**: uma pasta por base, com o ponto, a zona e os
  blocos dela, e os blocos sem base numa pasta própria (K-M4); a descrição
  da base leva a ligação do Google Maps da ficha de campo (K-M5); o rótulo
  do bloco fica dentro do contorno, também numa célula côncava (K-M6); as
  células do mosaico levam os seus buracos (K-M7); no corte por faixas o
  contorno de cada bloco é a área ∩ a faixa de ±espaçamento/2 à volta das
  suas linhas, em vez do invólucro convexo da rota, que deixava 32 % de um
  rectângulo fora de qualquer bloco e sobrepunha blocos num U (K-E2); um
  bloco em U pode dar mais de uma peça.
- No ZIP por base, um voo sem base vai para `sem-base/` em vez da raiz
  (K-M10).

### Corrigido (revisão da matemática da missão, pacote M-A)

Revisão da matemática do planeamento contra o `METODOS.md` e a prática
fotogramétrica (`docs/REVISAO-MATEMATICA-2026-10.md`, 42 achados). Os seis
que bloqueavam:

- **O lado do bloco por bateria conta o prolongamento, a fiada e a
  margem** (M2-G1): o dimensionamento ignorava as três opções e um bloco
  «cheio» com prolongamento de 30 m e fiada voava 112 % do tempo útil (127 %
  com margem de 20 %); cada voo comia 2–7 min da reserva e o preflight
  avisava em todos. Com as opções ligadas os quadrados do mosaico por
  bateria ficam mais pequenos (ex.: Mapper+ a 60 m, 50 %, 5 m/s, 25 min:
  360 → 320 m com prolongamento e fiada) e a célula planeada, com o
  trânsito, fica em 92–95 % do útil. O mesmo modelo na fusão das tiras.
- **Relevo em falta debaixo da rota bloqueia** (M2-T1): um tile falhado ou
  uma zona sem dados do MDT dentro da caixa carregada contava como
  coberto; o seguimento de terreno atravessava o buraco à cota do último
  ponto válido e a folga ao solo saltava a amostra (uma colina de 80 m num
  buraco de 250 m passava com «60 m» de folga e −10 m reais). A rota
  exportável é amostrada a 40 m e qualquer ponto sem relevo bloqueia
  (`terrain-holes`, com a fracção e o sítio); um tile falhado ou preso é
  pedido outra vez antes de o relevo ficar pronto; uma zona de descolagem
  com pontos sem relevo avisa.
- **Os trânsitos base ↔ rota são verificados contra o relevo** (M2-T3):
  com `flyToWaylineMode` «safely» a aeronave sobe à altura do 1.º waypoint
  (ou à de segurança, 30 m) e voa a direito até ele, e no fim regressa à
  altura de RTH; nenhum destes troços era amostrado — uma lomba entre a
  base e a área era atravessada 20 m abaixo do topo sem nenhum número o
  mostrar. Bloqueio quando entram no relevo, aviso abaixo de 15 m; por voo
  com bases (às alturas da base de cada um) e na rota única, também no
  corredor e no circular.
- **Os blocos do circular cabem na bateria** (M2-E1): o encaixe de cada
  círculo só contava o deslocamento, sem as duas inversões por círculo nem
  o trânsito à base: a 8 m/s cada bloco durava 1591 s para 1200 úteis
  (+33 %; +77 % a 12 m/s) e o painel dizia «N blocos por bateria». Passam a
  contar as inversões e o trânsito de ida e volta, e cada bloco leva o seu
  `transitS` para o resumo de operação.
- **Fachada com a câmara inclinada** (M2-E2): a pegada, as alturas das
  passagens e o GSD eram de câmara nivelada e o pitch ia só para o gimbal;
  a −20° um M3E a 25 m deixava um terço do topo da face sem imagem com as
  estatísticas a dizer «coberta». A banda vista na face passa a ser
  `[h + d·tan(p − v), h + d·tan(p + v)]`, as passagens vão do pé ao topo
  com essa banda, o GSD é ao longo do eixo óptico e uma inclinação que já
  não vê a face é recusada (`pitch-too-steep`).
- **Cantos da fachada ao afastamento pedido** (M2-E3): a linha desviada
  usava mitra até 132° e, acima, um «bisel» que punha o drone a 6–12 m de
  uma face a 25 m (cantos de 135–170°), e um troço curto num U voado por
  dentro saía invertido, com o rumo a apontar para longe da face. Passa a
  usar a junta do corredor (arco a `d` exactos do vértice do lado convexo,
  com o rumo a apontar ao vértice; esquadria do lado côncavo) e o plano é
  recusado (`standoff-corner`) quando alguma amostra da linha desviada
  fica a menos de 95 % do afastamento da face.
- METODOS: o modelo de tempo escrito com `v/1,7` por viragem em §4 e §9
  (o código já o fazia; o texto ainda dizia 3 s), o lado por bateria com
  as três opções, a fachada com o pitch e as juntas, e os itens novos do
  preflight em §14.

### Corrigido (revisão da matemática da missão, pacote M-B: os números que mentiam)

- **Trânsito e alcance visual da rota única** (M2-T4/G5): o trânsito era
  `2 × distância à fronteira da área` — 0 com a base dentro — e o alcance
  visual não era verificado; passa a ser o do pior ponto da zona da base
  ao 1.º waypoint e do último de volta, como nos blocos, e a rota além do
  VLOS da aeronave avisa (`route-vlos`); também no corredor e no circular,
  cuja bateria não contava trânsito nenhum.
- **Baterias e conjuntos por voo, com o trânsito** (M2-G6): o resumo do
  projecto contava `ceil(tempo/útil)` por plano, sem trânsito nem blocos
  (5 conjuntos para 6 voos); e uma rota única acima do tempo útil contava
  sempre 1 voo contra os conjuntos.
- **Corredor e circular com a cota mínima da zona da base** (M2-T6), como
  a área; usavam a cota do ponto, e descolar na mínima da zona baixava o
  voo até ao desnível dela.
- **Tecto AGL do payload com a subida do corredor e o ganho da zona**
  (M2-T8): com 30°/45° transversais um AGL de 80 m chegava a 97/110 m sem
  aviso (Mapper+, 100 m); a nota dos 120 m também conta o ganho.
- **Obturador na órbita** (M2-E6): aviso no painel e no preflight, como o
  circular (M4T IV por omissão: uma foto por 1,5 s com 2 s de mínimo).
- **Fachada: a folga vertical deixa de ser um alarme permanente** (M2-E4):
  comparava-se com os 15 m da folga horizontal, mas a passagem mais baixa
  fica em ~13 m e em solo plano saía sempre a vermelho; marca só quando o
  solo sobe acima do pé da face.
- **Zona em encosta diz quanto baixa o voo** (M2-T7): a zona reduzida era
  só uma nota, também numa encosta uniforme em que descolar até ao raio
  pedido baixava o voo 6–33 m; passa a aviso com o valor (`base-zone-drop`)
  quando o chão dentro do raio pedido fica abaixo da referência, e uma
  zona sem raio avisa (`base-zone-zero`).
- **Faixas das células alinhadas com as do plano único** (M2-G2): a régua
  global tinha a origem no centróide e a faixa exterior de uma célula
  ficava até um espaçamento inteiro do contorno (41 m com 42,5 de
  espaçamento; o bordo passava de 2 faixas para 1); passa a ser a do plano
  único, com a margem entre 0 e s/2.
- **Ligações nos polígonos côncavos dentro da área** (M2-G3): a direcção
  de cada faixa dentro de uma célula e a ordem das faixas escolhem-se por
  programação dinâmica sobre as ligações, com um passo de antecipação e
  penalização das ligações que saem do polígono — num U a ligação deixava
  até 300 m fora da área, por cima do vão.
- **Linha de varrimento num vértice reentrante** (M2-G4): a linha que
  passava exactamente na ponta de um entalhe perdia o resto da fila sem
  erro; desloca-se 1 mm (só nos vértices extremos: as linhas sobre arestas
  não mudam).
- **Perfil de terreno e folga ao solo à resolução do relevo** (M2-T2): a
  densificação a 40 m deixava uma crista entre duas amostras 7–20 m abaixo
  do planeado e a folga validava o perfil contra si próprio; o eixo é
  densificado a meia resolução (15 m no Terrarium, meio píxel num MDT) e a
  folga amostrada à mesma (tecto 10 m).
- **Um bloco de uma só faixa tem base** (M2-T5): a cauda do corte por área
  ficava «?-3», bloqueada, sem proposta e sem maneira de lhe dar uma base.
- METODOS §3, §4, §4.1, §5, §7, §8 e §14 actualizados.

### Corrigido (revisão da matemática da missão, pacote M-C: modelos e melhorias)

- **Referencial local sobre a esfera do Turf** (M2-G8): o rectângulo da
  âncora, a grelha de réplicas e o mosaico eram construídos com 110574
  m/grau (o grau de meridiano no equador) e rodados com o `transformRotate`
  esférico — um pedido de 500 × 500 m saía 498,7 × 504,1 m. As constantes
  passam a ser as da esfera com que o Turf mede todas as distâncias da app
  (111194,93 m/grau) e a rotação faz-se em metros no referencial local:
  500 × 500 mede 500 × 500 nas estatísticas. Os ficheiros de referência
  (`tests/golden`, `esperado.json`) mudam nas últimas casas decimais.
- **Circular: fotos por círculo pelo bordo distante da pegada** (M2-E5): a
  corda à distância do eixo óptico media o deslocamento do drone, não a
  pegada, que roda em torno do centro — P1 a 60 m, −45°, R 30 e 80 %: 12
  pontos e 66 % reais. Passa ao bordo distante (21 pontos a R 30, 15 a R
  60); com a câmara demasiado rasa (|pitch| ≤ meia abertura vertical)
  recusa com `pitch-too-shallow`; sem câmara, zero fotos.
- **Circular: círculos que não vêem a área** (M2-E10): a grelha cobre a
  caixa envolvente e num L ou num triângulo até 21 % dos círculos ficavam a
  mais de 2R da área; descartam-se os centros a mais do que o alcance da
  pegada do contorno (`discardedCount`), mantendo a serpentina.
- **Órbita: corda voada e rumo inicial** (M2-E14, M2-E13): `chordM` e
  `transitionM` passam a ser a corda real `2R·sin(π/n)` (com o mínimo de 8
  pontos a pedida podia ser quase o dobro); a órbita começa no azimute da
  base mais próxima; sem câmara, zero fotos.
- **Fachada: cantos** (M2-E11): entre amostras cujo rumo salte mais do que
  `HFOV·(1 − sobreposição)` inserem-se fotografias no mesmo ponto com rumos
  intermédios, para a face junto a um canto côncavo não ficar vista só de
  esguelha.
- **Corredor: pontas** (M2-E12): cada passagem prolonga-se meia pegada
  longitudinal nas duas pontas, com disparo; antes a primeira e a última
  foto ficavam com metade da pegada fora do eixo.
- **GCPs** (M2-E8, M2-E9): os candidatos da fronteira recuam pela normal
  interior da aresta (numa faixa de 3000 × 100 m o recuo para o centróide
  alinhava-os no eixo); a área por GCP desconta os buracos.
- **Dupla grelha encadeada** (M2-G9): a segunda e a terceira grelha começam
  pelo extremo mais perto do fim da anterior (num bloco de 500 m a ligação
  entre grelhas passa de 685 m para ~490 m).
- **Margem do contorno, com células** (M2-G10): a margem em % era de √área
  de cada célula (24 m numa célula de 480 m contra 59 m no contorno) e a
  margem exterior mudava ao ligar a divisão; passa a calcular-se uma vez
  do contorno, em metros, para as células e para o lado por bateria.
- **Densidade LiDAR média** (M2-G11): o painel mostrava a densidade de uma
  passagem e, entre parênteses, a de duas (só certa a 50 %); mostra a média
  na área, `PRR/(v·espaçamento)`, e, entre parênteses, o mínimo de uma
  passagem.
- **Fotos das ligações** (M2-G12): o disparo por distância continua nas
  ligações curtas entre faixas; a contagem passa a ser contínua por grupo
  de disparo, ligações incluídas (+3–5 %: 1 km² com o M3E a 100 m, 1172 em
  vez de 1128).
- **Blocos por área sem o prolongamento** (M2-G15): a área de cada faixa
  contava o prolongamento (com 30 m os blocos saíam 12 % abaixo do
  pedido); conta só o núcleo.
- **Filtro de picos sobre o mosaico** (M2-T12): cada tile é filtrado com
  uma orla de 1 píxel dos tiles vizinhos; tile a tile, uma crista de 1
  píxel que cruzasse o bordo era rebaixada (300 → 100 m, para o lado
  inseguro).
- **Sugestão de gimbal na encosta retirada** (M2-T9): com o rumo a seguir a
  rota a câmara oblíqua inclinava-se ao longo da curva de nível, não para
  a encosta, e piorava a incidência (20° → 28°); fica a sugestão do ângulo
  das linhas, e o plano da encosta amostra só dentro do contorno (num L a
  caixa envolvente media encosta de fora).
- **Descidas** (M2-T13): a verificação de rota compara as descidas com a
  velocidade de descida da aeronave (M3E/M4T 6, M300 4, custom 4 m/s), não
  só as subidas com a de subida.
- Testes: `tests/unit/matematica-mc.test.mjs`; goldens e `esperado.json`
  regenerados (referencial, pontas do corredor, cantos da fachada, fotos
  das ligações).

### Corrigido (revisão da matemática da missão, pacote M-D: documentação e fichas)

- **EPSG do datum vertical de Cascais** (M2-T10): o código 5782 vinha
  etiquetado «Cascais»; 5782 é «Alicante height» (Espanha) e Cascais é
  **5780**. Um MDT da DGT com o datum de Cascais passa a ser reconhecido
  pelo código certo, e um MDT espanhol deixa de ser rotulado como Cascais.
- **METODOS posto de acordo com o código** (M2-T11): a altura exportada com
  seguimento de terreno conta o ponto mais alto a ±15 e ±30 m de cada lado
  do eixo, não só o eixo; o Douglas-Peucker não dá o conjunto mínimo de
  pontos; o aviso dos 20 m de altura relativa é do painel do relevo, não
  do preflight; a zona de descolagem é varrida com 37 pontos de vista nas
  bacias de visão. Por fechar com dados de campo: a focal real do M3E
  (EXIF de uma foto do próximo voo) e o tempo útil por payload no M300.

### Corrigido (revisão do código, pacote R-A: projecto e dados)

Terceira vaga da revisão completa — código, testes e usabilidade
(`docs/REVISAO-CODIGO-2026-10.md`, 54 achados). O primeiro pacote fecha os
dez que bloqueiam no ciclo de vida do projecto e nos dados:

- **Abrir um projecto substitui a sessão inteira** (M3-C1): com a grelha da
  âncora aberta, abrir um projecto desenhado exportava um ZIP com todos os
  waypoints na grelha da sessão anterior e o nome do projecto novo; o
  Ctrl+Z repunha o anel da sessão anterior; um projecto antigo herdava o
  prolongamento, a fiada, a margem e o seguir terreno da sessão. Agora o
  anel, os buracos, as células, as partes importadas, os avisos e o
  histórico partem do ficheiro ou do nada, e os parâmetros das omissões.
- **Um vértice editado num rectângulo da âncora sobrevive** (M3-C2): a
  edição à mão solta a âncora; antes o rectângulo era regenerado ao
  recarregar ou ao mover a área e o vértice acertado perdia-se — e era o
  rectângulo puro que voava. O «click» que o browser dispara a seguir ao
  arrasto de um vértice deixa de contar como clique no mapa (a âncora
  voltava a centrar o rectângulo no sítio do vértice). Essa guarda
  começava a contar do abrir da página e, numa máquina rápida, engolia o
  primeiro clique do desenho nos primeiros 400 ms: corrigido.
- **«Usar todas as partes como células» fica no projecto** (M3-C3): o campo
  `cells` no ficheiro e no esquema; ao recarregar continuam os voos de todas
  as partes (antes ficava só a maior, sem aviso).
- **Fronteiras de erro** (M3-C4): sem rede, abrir o relatório com o bloco
  ainda por carregar apagava a aplicação inteira (idem a vista 3D sem
  WebGL); agora a janela diz que não abriu e «Fechar» repõe o planeador; no
  topo, «Recarregar» ou guardar uma cópia do projecto e recarregar sem ele.
  Os blocos do relatório, da vista 3D e do perfil são pedidos depois do
  arranque, para estarem na cache antes de se ir para o campo.
- **Projecto com coordenadas inválidas** (M3-C5): deixava a página em branco
  em todos os arranques; é recusado com uma mensagem, e a geometria, os
  pontos de inspecção, a âncora e os parâmetros são validados à entrada.
- **Armazenamento recusado** (M3-C6): a leitura da língua deixava a página
  em branco; abre em português.
- **Projecto gravado que não se lê** (M3-C7): era substituído em silêncio
  pelo projecto vazio 500 ms depois; fica numa cópia datada e a aplicação
  di-lo.
- **EPSG:20790 (Hayford-Gauss Militar)** (M3-T1): o meridiano central estava
  0,065° a leste do do registo EPSG — uma área ou um MDT nesse sistema
  entravam 5,4–5,8 km a leste, sem erro. Pontos de controlo em teste para
  todas as definições.
- **Ida e volta do projecto** (M3-T4): `PROJECT_KEYS` e um teste que percorre
  todos os campos fora da omissão; retirar `holes`, `terrainFollow`,
  `anchor` ou `gcpConfig` da gravação ou da leitura passava em tudo.
- **Checklist de campo por missão** (M3-U5): era uma para todos os projectos
  e abria com a missão, a plataforma e os itens críticos da missão
  anterior já marcados; cada missão tem a sua, e a antiga é anunciada.
- Testes: `tests/unit/projecto-ida-volta.test.mjs`,
  `tests/unit/crs-controlo.test.mjs`; E2E «projecto-por-cima-da-sessao»,
  «ancora-editada-sobrevive», «partes-como-celulas-sobrevivem»,
  «armazenamento-recusado-abre», «relatorio-sem-bloco-nao-apaga-a-app»,
  «projecto-gravado-malformado», «checklist-por-projecto».

### Corrigido (faixa da borda cortada a meio)

- **Faixa na aresta da área com metade do comprimento.** Com as faixas
  paralelas a uma aresta e a altura da área um múltiplo exacto do
  espaçamento (um quadrado de 200 m a 20 m, uma âncora de 500 m a 50 m), as
  faixas que caíam exactamente na aresta de cima e na de baixo saíam com
  metade do comprimento: a rotação esférica do Turf deixa uma aresta
  «horizontal» com as pontas a alturas diferentes (1 mm num quadrado de
  200 m, 28 cm num de 3 km) e a fila cortava-a a meio, deixando meia faixa
  por cobrir num canto. As filas a menos de 1 m da aresta ficam agora
  imediatamente para dentro dos vértices dessa banda. Apanhado pela
  propriedade nova de `tests/unit/area.test.mjs` (faixas paralelas a uma
  aresta: sentido alternado e ligações de um espaçamento).
- **Teste de propriedade da serpentina.** A alternância estrita de sentido
  deixou de ser exigida em todos os rectângulos: com as faixas a cortar as
  arestas compridas num ângulo raso, as cordas deslocam-se centenas de
  metros de fila para fila e a rota mais curta (M2-G3) repete o sentido
  numa fila, com o mesmo total de ligações; a propriedade passa a ser «as
  ligações nunca somam mais do que a serpentina simples», e a alternância
  estrita fica para as faixas paralelas a uma aresta. A CI apanhou um caso
  destes.

### Adicionado (KML por base)

- **«Blocos por base (KML, ZIP)»** no cartão «Resumo e exportar», com bases
  e mais de um voo: `<missão>_area[-variantes]_kml-por-base.zip` com uma
  pasta por base (`base-A/`…, `sem-base/`) e, em cada uma, um KML por bloco
  com o polígono e nada mais — o ficheiro que o Pilot 2 aceita para definir
  uma missão de mapeamento, que o comando planeia (altura, ângulo, margens
  e tempo são os dele) —, mais `mapa/` com o KML «Bases e blocos» só dessa
  base. Nomes como os dos KMZ (`corta-norte_poligono_A-1.kml`, com o tipo
  `poligono` para não se confundir com a rota WPML do mesmo voo), um KML
  por peça num bloco de faixas em U (`_A-1a`, `_A-1b`), sem buracos. **Por
  confirmar no Pilot 2** (QA, secção 13): o nome mostrado e o polígono ao
  importar um KML de bloco.

### Corrigido (revisão da exportação contra a especificação, pacote A)

Revisão completa da exportação KML e KMZ contra a especificação WPML
oficial (`docs/REVISAO-EXPORTACAO-2026-10.md`). As correcções pequenas:

- **Uma rota de um só waypoint é recusada** (`too-few-waypoints`): o
  Pilot 2 exige dois pontos numa rota; os pontos de inspecção só exportam
  com dois ou mais.
- **`gimbalHeadingYawBase` passa a `north`**, o único valor do enum;
  escrevia-se `aircraft`, sem efeito em voo (o yaw do gimbal fica
  desligado).
- **Sai o `caliFlightEnable`** do `template.kml`: só existe nos templates
  de mapeamento, e só para M300/M350.
- **Coordenadas, distância e duração sempre em decimal**, nunca em notação
  científica (`4e-7` a menos de 11 cm do meridiano de Greenwich ou do
  equador).
- **Uma acção de segurança inválida é erro de exportação**, em vez de ser
  trocada em silêncio pela primeira da lista.
- **Um só higienizador de nomes de ficheiro** para o KML da área, o dos
  GCPs e os KMZ: sem diacríticos, traços colapsados e aparados. Os nomes
  mudam: «Évora» dava `-vora.kml` ao lado de `vora_area.kmz`, «Corta Norte
  (2026)» dava `Corta-Norte-2026-.kml`; passam a `Evora.kml` e
  `Corta-Norte-2026.kml`.
- **Um anel já fechado não repete o último vértice** no KML; **um «buraco»
  fora do anel exterior** fica de fora na importação; **dois ficheiros com
  o mesmo nome num ZIP** dão o erro próprio (`duplicate-file-name`).
- Teste de ida e volta do KML da área (exportar e voltar a ler); ajuda,
  README (tabela das exportações, com o KML de bases e blocos), METODOS
  (exportação por base) e VALIDACAO (`finishAction`, enum PSDK)
  actualizados.

### Corrigido (revisão do código, pacote R-C: desempenho e portão de testes)

O segundo pacote da terceira vaga: o que tornava a interface lenta a
escrever e o que o portão de testes deixava passar.

- **Escrever no painel deixa de recalcular tudo** (M3-C8): `useT` devolve
  a mesma função enquanto a língua não muda — antes cada render criava uma
  nova, e o seguimento de terreno e as fichas das bases, que a tinham como
  dependência, recalculavam-se a cada tecla no nome da missão; o resultado
  do seguimento de terreno passa a trazer códigos (`photo-waypoint`,
  `ref-outside-terrain`, `no-plan`, `terrain-failed` com o detalhe) que os
  painéis e o preflight traduzem; os blocos do perfil de elevação são
  memorizados.
- **Os campos numéricos confirmam o valor inteiro** (M3-C9): guardam um
  rascunho e só o confirmam no blur, no Enter ou 400 ms depois da última
  tecla — escrever «120» na altitude planeava a 1 m (1882 faixas) e a
  12 m pelo caminho; e recortam ao intervalo do parâmetro (`PARAM_LIMITS`:
  altitude 5-1500 m, sobreposições 10-95 %, ângulo 0-359°, margem 0-50 %,
  espaçamento manual 1-2000 m, prolongamento 0-300 m, gimbal −90..45°),
  que `min`/`max` não aplicavam ao que se escrevia.
- **A ligação do App às verificações de segurança tem teste** (M3-T3):
  as pernas de trânsito base ↔ rota (`src/mission/transitLegs.js`) e os
  campos WPML da missão (`src/mission/missionWpml.js`) são funções puras,
  usadas pelo App e por `tests/unit/ligacao-app-seguranca.test.mjs`;
  quatro cenários E2E novos: um MDT com um disco sem dados debaixo da
  rota bloqueia (`terrain-holes`, com a contagem e o ponto), uma base na
  planície atrás da cumeada das mesas bloqueia o trânsito
  (`transit-collision`, com o voo e os metros) e a 150 m deixa de
  bloquear, a M4T térmica exporta todas as fotos com a lente `ir` (a
  larga com `wide`), e a divisão por bateria com prolongamento de 30 m,
  fiada e margem de 10 % dá mais blocos e cada KMZ cabe no tempo útil com
  o trânsito do canto.
- **Publicar e lançar só com o CI verde** (M3-T2): `deploy.yml` e
  `release.yml` correm depois de o workflow `CI` concluir com sucesso no
  `main` (`workflow_run`), sobre o mesmo commit; antes corriam em paralelo
  com o CI, só com lint, testes e build, e um push com o E2E ou a cobertura
  vermelhos publicava o site na mesma.
- **Semente fixa nas propriedades e exploração nocturna** (M3-T7): os
  testes com fast-check correm no portão com a semente 20261019 (`FC_SEED`
  escolhe outra); as asserções de tempo (`expectFast`) só valem com
  `PERF=1` (`npm run test:perf`), no portão ficam registadas; o workflow
  `Nocturno` (03:17 UTC) corre as propriedades com uma semente aleatória e
  os tempos a valer — um contra-exemplo da noite passa a teste fixo.
- **Cobertura sobre as três suites** (M3-T8): `npm run test:coverage` mede
  smoke, E/S e unitários juntos, sobre todos os ficheiros de `src/utils` e
  `src/mission` (também os que nenhum teste importa), com limiares de 94 %
  de linhas e funções e 80 % de ramos; antes só o smoke e a E/S contavam
  (os unitários davam 0 % com `pool: 'forks'`) e `src/mission` não tinha
  limiar.
- **Teste dos dicionários** (M3-T13): cada `t('chave')` do código existe,
  PT e EN não vazios e com as mesmas variáveis, sem chaves repetidas entre
  ficheiros, os códigos do preflight têm texto e as famílias das acções de
  segurança estão completas.
- **Portão do E2E** (M3-T14): um `E2E_ONLY` com um nome que não existe
  falha (antes corria 0 cenários e passava), uma corrida sem verificações
  falha, e um cenário que lança guarda a captura da página aberta e
  fecha-a.

### Corrigido (revisão do código, pacote R-B: preflight, textos e identificadores)

O terceiro pacote da terceira vaga: o que o preflight deixava de fora, o
que os textos diziam mal e os identificadores que não batiam certo.

- **A fachada e o corredor no preflight** (M3-U1): o corredor de voo da
  fachada a cortar a superfície do DSM bloqueia (`face-clearance`, com as
  passagens e a folga), sem DSM local o afastamento não verificado é um
  aviso (`face-unverified`) e as passagens do corredor sem cobertura são um
  aviso (`corridor-uncovered`) — antes só existiam nas caixas dos painéis,
  com a pastilha verde e o KMZ activo.
- **A altura diz o que é** (M3-U2): «Altura acima da descolagem» sem seguir
  terreno, com a linha «Sobre a área: {min}–{max} m acima do solo» (a âmbar
  quando o mínimo fica abaixo de metade), e «Altura AGL (segue o terreno)»
  com o seguimento; o mesmo no relatório. «AGL 80» com a base no vale e a
  área 60 m acima eram 20 m do chão, e nada o dizia.
- **A altura de regresso (RTH) à vista** (M3-U3): «Regresso (RTH): {rth} m
  acima da descolagem · subida na descolagem: 30 m» no cartão 5 e nos
  cartões de segurança dos outros modos, na ficha de cada base, na
  checklist e no relatório — os mesmos valores que o KMZ escreve, por voo
  com bases; nota da categoria aberta quando o regresso passa os 120 m; o
  remédio do trânsito que entra no relevo deixa de mandar «subir o RTH»,
  que não há onde.
- **Um só identificador de voo** (M3-U4): o cartão 4 mostra o rótulo do
  voo (o do mapa e do ficheiro), não «B04», e o aviso da bateria diz «Voo
  3», não «Bloco 4» — com uma célula desactivada o operador ia ao quadrado
  errado.
- **O cartão 7 diz o que bloqueia** (M3-U6): caixa vermelha com os dois
  primeiros bloqueios e «Ver todos no Preflight», ao pé dos botões cinzentos;
  os textos que mandavam para a «secção Terreno» e o «painel das bases»
  apontam para os cartões 2 e 5, e o passo 3 da ajuda deixa de chamar
  opcional ao relevo.
- **Mensagens que dizem onde e o quê** (M3-U8): o erro do plano chega
  traduzido («O plano tem um erro: Afastamento demasiado curto…»), não como
  código («standoff-corner»); os itens de rota dão o voo e as coordenadas
  em vez do índice do waypoint; os avisos da bateria por bloco, do tecto do
  payload e das alturas relativas dizem o passo seguinte.
- **Cores pelo nível** (M3-U12): as caixas dos cartões usam o nível e o
  ícone do item do preflight (⛔ impede a exportação, ⚠ avisa) — faixas a
  mais e relevo fora da cobertura a vermelho, o tecto do payload a âmbar;
  plurais na pastilha («1 bloqueio, 1 aviso»); sem plano a pastilha é neutra
  e diz «defina a área (cartão 2)», não «⛔ 1 bloqueios» a quem abre a
  aplicação.
- **Erros de exportação com detalhe** (M3-C10): um erro que não é da
  validação mostra a mensagem (`export.err.unknown`), não a chave crua; os
  erros por waypoint trazem o detalhe; «A exportação foi cancelada» deixa de
  culpar o plano por uma falha do ZIP.
- **Mensagens por código, PT/EN, junto do botão** (M3-C11, M3-U18): as
  importações de áreas e de missões, o MDT (16 mensagens), o relevo global,
  o equipamento e os avisos do seguimento de terreno passam a erros com
  código e variáveis (`src/utils/appError.js`, `src/i18n/dict.errors.js`),
  traduzidos nos painéis — antes saíam em português cru também em EN; o
  erro de um projecto que não abre fica no cartão 1, junto de «Abrir
  projecto»; um KML só com linhas diz que é um eixo e manda para o
  separador Corredor; «Formato não suportado» lista o .kmz; «Bateria padrão»
  traduz-se.
- **Grafias pré-AO90 e um só nome de ficheiro** (M3-U21, M3-T15, M3-C12):
  «Rectângulo», «auto-intersecções», «Selecção», «correcto», «eléctrica»,
  «inspeccionada», «projectar»; um só inglês («centre»); o projecto grava-se
  como `<nome>-projecto.json` pela mesma regra dos KML e KMZ
  (`safeFileStem`: «Évora» dava `-vora-projeto.json`), e o ficheiro da
  checklist também. Ficam de fora, de propósito: a formatação pt-PT dos
  números (os números do painel seguem os dos ficheiros e das medições, com
  ponto decimal) e o nome por omissão com data.
- **Orçamento do JavaScript** de 2200 para 2250 KB (`scripts/check-bundle-size.mjs`):
  o dicionário dos erros com código (41 mensagens PT/EN) e os textos novos
  do preflight levaram o total a 2203 KB; nenhuma dependência nova.
- **Testes dos limiares na fronteira** (M3-T5): `transit-collision` a
  −0,1/0 m, `clearance-low` a 14,9/15 m, VLOS um metro aquém e além do pior
  caso, RTH 40→100 e 90→110 m, subida de descolagem 30 m
  (`tests/unit/preflight-limiares.test.mjs`); `baseZoneFor` (M3-T10) com um
  patamar a 200 m e 196 m à volta.

### Corrigido (revisão do código, pacote R-D, primeira parte: campo e textos)

- **Bateria e tempo útil em todas as divisões** (M3-U7): o tipo de bateria e
  o tempo útil por voo, que decidem os avisos e a cor do voo mais longo,
  estão no cartão 4 em «Nenhuma», «Faixas» e «Mosaico», não só em «Bateria»;
  «Área máx. por bloco» passa da gaveta para o cartão; o corredor diz a
  altitude e as sobreposições que usa (as do separador Área, cartão 3).
- **A ficha de campo completa, e para todos os modos** (M3-U10): por voo
  «Altura no comando: {h1}–{hmax} m» (a do KMZ) e a percentagem do tempo útil
  (a âmbar acima de 90 %); por base os parâmetros que o piloto confere no
  Pilot 2 e o RTH; no topo a linha do dia (voos de todas as bases contra os
  conjuntos da equipa); uma rota única, um corredor ou um circular com a base
  marcada levam a base para o papel.
- **A checklist tirada do plano** (M3-U11): «Sobreposição do plano: {f}/{s} %
  (mínimo habitual 60/50 %)» em vez de «≥ 70/80 %»; «regressar com a reserva
  com que o tempo útil foi medido» em vez de «retorno se < 30 %» (cada bloco
  seria interrompido antes do fim); «{n} GCPs planeados» em vez de «mínimo 5
  por bloco»; o item da altura única só sem seguir terreno.
- **Painel de métricas** (M3-U13, M3-U23): as dicas dos mosaicos voltam a
  aparecer (recebem o rato; os espaços entre eles continuam a deixar passar
  os cliques para o mapa); «Tempo na rota (sem trânsito)» e «Tempo total com
  trânsitos», com o mesmo formato; o cartão 7 ganha «Voo mais longo / útil»;
  o painel recolhe-se («Recolher as métricas», lembrado neste aparelho).
- **Uma frase para os conjuntos de baterias** (M3-U14): «{n} precisos · {s} na
  equipa» no painel, no cartão 7 e nas fichas.
- **Glossário** (M3-U15): em EN «base» em vez de «home point» (o Home Point
  do DJI é o ponto gravado ao descolar) e «take-off» sempre.
- **Um clique, um ficheiro** (M3-U16): com bases o botão do cabeçalho e o do
  cartão 7 descarregam só o ZIP por base (o rótulo di-lo); o ZIP dos voos
  soltos e cada voo à parte continuam em «Exportar voos». Antes saíam dois
  ZIP com os mesmos KMZ, e cada voo aparecia duas vezes no Pilot 2.
- **A versão da aplicação no projecto** (M3-U17): `appVersion` no ficheiro e
  no esquema; ao reabrir um projecto gravado por uma versão anterior o
  cartão 1 lista o que mudou no plano desde então (quadrados por bateria,
  bloqueios novos, pontos por círculo, órbita, identificador de voo, RTH);
  a ajuda tem a mesma lista («O que mudou»).
- **QA e primeiro voo** (M3-U19): o manual de QA refaz o §4 (bateria por
  aeronave e acerto por missão) e o §8 (o corredor segue o terreno) e ganha
  «Primeiro voo de cada modo» (lente do M4T, M300 colinear, acções e rumos,
  foto sem paragem, alturas no comando); fora das combinações com KMZ
  confirmado (`src/data/validation.js`, a matriz de VALIDACAO §5) o preflight
  põe a nota «Primeiro voo desta combinação».
- **A dica da grelha diz minutos** (M3-U20): «{s}×{s} m (≈{min} min com os
  parâmetros actuais)» em vez de «≈1 bateria» (um quadrado de 250 m dura 3
  min no M3E e 6 no P1, contra 25-32 min úteis); «6 blocos» em vez de «6
  baterias», com a remissão para a divisão «Bateria».
- **Margem em metros** (M3-U22): «= {m} m para cada lado» ao lado das
  percentagens (o Pilot 2 e o UgCS pedem metros); a dica das paragens dá os
  nomes WPML do Pilot 2 (`waypointTurnMode`); em EN «Forward overlap» sempre.
- **Contraste e alvos tácteis** (M3-U23): dicas e rótulos secundários a
  `slate-400` e 12 px; botões de exportar em `sky-700`/`emerald-700`;
  vértices e pontos intermédios com 24/18 px de alvo (o visual fica igual);
  retirar um vértice também por toque longo (600 ms), não só com o clique
  direito; `aria-label` nas setas e no ✕ dos pontos de inspecção; a `select`
  das paragens mais larga.

### Dependências (Outubro de 2026)

- **React 19** (`react` e `react-dom` 18.3 → 19.3, com os tipos 19): sem
  alterações no código — a aplicação já usava `createRoot`, sem
  `defaultProps`, `propTypes` nem refs por nome; a cadeia completa e os E2E
  passam. O `react-dom` 19 é 77 KB maior.
- **three 0.170 → 0.186** (a vista 3D): nenhuma das mudanças de API das 16
  versões toca nas classes que o `Map3D` usa (renderer, cena, câmara,
  `OrbitControls`, malhas Lambert, linhas, sprites, texturas de canvas,
  instâncias); a vista cresce 54 KB. **jszip** 3.10.2 (corrige o suporte de
  Blob em Node, que os testes usam) e **proj4** 2.22.
- **vitest 5** e o grupo de ferramentas de desenvolvimento (vite 8.3,
  prettier 3.9.10, playwright 1.64, fast-check 4.10, …).
- O orçamento do bundle sobe de 2250 para 2400 KB, pelo React 19 e pelo
  three (o total vai em 2354 KB); o `check-bundle-size.mjs` continua a
  obrigar a uma decisão por cada subida.
- Por fazer: **eslint 10** espera que o `eslint-plugin-react` o aceite (a
  7.37.5 declara eslint ≤ 9).

### Infra-estrutura (CI)

- O CI deixa de guardar as capturas dos E2E como artefactos: num
  repositório público qualquer conta as descarregava; o registo da execução
  diz que verificação falhou e porquê, e as capturas obtêm-se a correr os
  E2E localmente (`tests/e2e/out/`).
- Os runners ficam fixos em `ubuntu-24.04` (o `ubuntu-latest` passa a
  Ubuntu 26 a partir de 19 de Outubro de 2026; os E2E dependem do Chromium
  do Playwright e das suas bibliotecas); `codeql-action` 4.39.0 nos dois
  passos ao mesmo tempo (o Dependabot subia `init` e `analyze` em PRs
  separados, e a análise falhava com versões diferentes); `setup-node`
  7.1.0 e `deploy-pages` 5.0.1.

### Corrigido (revisão do código, pacote R-D, segunda parte: estrutura e testes)

- **O typecheck cobre toda a `src/`** (M3-C14): `tsconfig.json` inclui o
  `App.jsx`, os componentes e o `main.jsx` (antes só `utils`, `mission`,
  `data` e `hooks`), com os tipos do React (`@types/react`, devDependency) e
  do Vite (`import.meta.env`, importações de CSS). Os 779 erros que isso
  revelava vinham de uma dúzia de definições, não de 779 sítios: `useT`
  tipado com as variáveis opcionais; os planos do corredor, do circular e do
  seguimento de terreno com o resultado declarado (`{error?}` com os campos
  opcionais em vez de uma união que o `!plan.error` não estreitava); o tipo
  `Block` em `src/mission/blocks.js`; `Reference` com a `zone`; a `color`
  das bases na disposição; as props opcionais dos componentes pequenos
  (`Field`, `NumberInput`, `Stat`, ícones, `Botao`, `NumField`, `Section`)
  declaradas como tal; os estados do App com forma (`drone` com `rtk`,
  `payloadTuning`); dois elementos do DOM com o tipo certo. Nenhum ficheiro
  ficou de fora com `@ts-nocheck`.
- **`App.jsx` mais pequeno, três extracções puras ou quase** (M3-C15): a
  rota exportável do separador aberto — para o 3D, a folga, os buracos do
  relevo e os trânsitos — é `activeRoute()` em `src/mission/activeRoute.js`
  (testada em Node por modo, com e sem terreno, com bases); o preflight do
  separador aberto é `preflightFor(modo, estado)` em
  `src/mission/preflightFor.js` (cada modo lê só o seu plano: testado); a
  gravação, a reposição e a validação do projecto estão no hook
  `useProjectSession` (`src/hooks/useProjectSession.js`): o que se guarda e
  o que se repõe, lado a lado. `useBases()` fica por fazer — ver o relatório.
- **Os goldens têm um resumo estrutural** (M3-T6): a cada cenário do smoke
  junta-se `tests/golden/<cenário>.resumo.json` (waypoints, distância,
  duração, elementos por nome em cada ficheiro, acções e gatilhos); num diff
  dos goldens é o resumo que diz o que mudou. O golden `area-lidar` passa a
  ser a combinação real (M300 RTK + Zenmuse L2/Mapper+, enums 60/65535), não
  o M3E com `sensorType: 'lidar'`.
- **O plano a partir do projecto é uma função do motor** (M3-T9):
  `planMissionFromProject(n)` em `src/mission/planFromProject.js` — sensor,
  pegada, espaçamento, intervalo, mosaico manual ou por bateria, plano por
  célula e blocos, com o voo mais longo em fracção do tempo útil. A
  ferramenta planeado-vs-medido e as missões de referência usam-na;
  `esperado.json` ganha `blockCount`, `longestFlightS` e `flightUsefulRatio`,
  e a R3 (blocos por bateria) passa a ser o plano do mosaico, como na
  aplicação (95 faixas em 4 blocos, não 45 numa serpentina inteira).
- **A matriz de conformidade cobre o que faltava** (M3-T11): corredor no M4T
  e LiDAR no M300 + Mapper+, fachada e inspecção no M300 + P1, órbita e
  circular no M4T e no M300, e a área pelo montador real (`buildAreaExport`)
  — blocos por área, dupla grelha com nadir, seguimento de terreno e mosaico
  por bateria, um ficheiro por bloco — 60 casos. Em todos: a câmara dispara
  (nunca com LiDAR) e a lente escrita é a do payload. Os E2E validam cada
  KMZ exportado contra a especificação ao lê-lo (`tests/e2e/kmz.mjs`).
- **Ficheiros reais na suite** (M3-T12): `tests/fixtures/` tem uma área como
  o Google Earth a escreve (KML com estilos, pino e caminho), como o QGIS a
  exporta (GeoJSON em CRS84 e em PT-TM06 com o membro `crs`, shapefile com e
  sem `.prj`), um recorte de MDT em PT-TM06 (GeoTIFF float32) e projectos
  como as versões 1.0.1, 1.3.0 e 1.4.2 os gravavam; `tests/unit/ficheiros-reais.test.mjs`
  lê-os com as funções da interface e o gerador (`tests/lib/fixtures-reais.mjs`,
  com `tests/lib/shapefile.mjs`) reproduz os ficheiros byte a byte.
- **Duplicações e código de serviço** (M3-C12b/c, M3-C13): `escapeXml` dos
  GCP é o do exportador; o fecho de um desenho (área, corredor, fachada) é
  `finishDraft` em `src/mission/draft.js`, uma só vez; a configuração tem
  «Limpar a cache de mapas» com o que ocupa.
- **Por fazer, de propósito** (M3-T16): a partição do `smoke-test.mjs` por
  áreas não se fez — ver o relatório.

## 1.4.2 — 2026-10-08

### Alterado (desenho)

- **O clique no primeiro vértice fecha o polígono** (com 3 ou mais
  vértices), como o duplo clique ou «Concluir». Enquanto se desenha, o
  primeiro vértice aparece maior e branco, com a dica «Clique para fechar
  o polígono». Antes, o clique no primeiro vértice removia-o.
- **Backspace e Ctrl+Z removem o último vértice** em qualquer desenho: o
  polígono da área (e o da missão circular), a linha de base da fachada e
  o eixo do corredor; no corredor passam também a valer o Backspace e o
  Esc. O clique num vértice do rascunho já não o remove. Antes, o Ctrl+Z
  durante o desenho desfazia a última edição da área por baixo dele, e não
  o último ponto.

## 1.4.1 — 2026-10-08

### Alterado («Juntar blocos a esta base», à mão)

- **Sai o «Juntar aqui (+N voos)» da 1.4.0**: a agregação automática de
  todos os blocos ao alcance visual (no pior caso), com a pré-visualização
  e a barra por cima do mapa, que retirava as bases que ficavam vazias.
  Com blocos por bateria quase nunca cabia nenhum bloco vizinho («6 ficam
  de fora, o mais perto a 1068 m»), e misturava-se com o «Atribuir base».
- **«Juntar blocos a esta base»**, em cada linha de base (ou o clique no
  pino da base), entra no modo de juntar sem mexer em nada: cada clique
  num bloco do mapa — o rótulo ou a área do bloco — passa-o para essa
  base, e só esse; um segundo clique deixa-o lá. «Terminar», Esc ou um
  novo clique no pino acabam. Um bloco fora do alcance visual passa na
  mesma e o preflight avisa. Ctrl+Z desfaz um clique de cada vez.
- **Sem base seleccionada, o clique num bloco activa ou desactiva a
  célula**, como antes. Saem os botões «Activar / desactivar» e «Atribuir
  base» do cartão 5, que passa a dizer em que estado está. Antes, com a
  base B seleccionada, clicar no bloco A-1 desactivava-o (o clique só
  passava o bloco no modo «Atribuir base», escondido no cartão 5), e nesse
  modo um segundo clique passava-o à base seguinte.

### Corrigido (cliques no mapa)

- **Divisão por faixas**: os blocos não têm quadrado e os pinos das bases
  ficavam em cima dos rótulos, sem onde clicar. Com uma base seleccionada,
  o contorno de cada bloco é a área clicável e os rótulos ficam por cima
  dos pinos das outras bases.
- Os traços das faixas, o caminho e os waypoints deixam de apanhar o
  clique, que chega à célula por baixo.
- Com o mosaico à vista, um clique dentro de uma célula ia sempre para a
  célula: «Marcar base», um ponto de inspecção, o POI da órbita ou o eixo
  do corredor dentro de um quadrado desactivavam o quadrado em vez de
  fazer a acção. Nos modos de marcar ou desenhar o clique passa para o
  mapa, também na pega de mover a área (no centro dela).
- O Esc fecha primeiro o que está por cima: com uma gaveta ou uma janela
  aberta (3D, perfil, ajuda, relatório, configuração), fecha-a e a base
  continua seleccionada.

## 1.4.0 — 2026-10-07

### Acrescentado (várias bases de descolagem)

- **Várias bases** na missão de área. «Marcar base» acrescenta bases A, B,
  C...: marcadores arrastáveis com o rótulo, que se retiram na lista do
  painel. Cada base é uma **zona** (o raio da Configuração, 100 m por
  omissão, ou um raio próprio por base), porque no campo se descola onde
  as condições deixam; a seleccionada mostra a zona no mapa, e o raio
  pedido a tracejado quando foi reduzido junto a uma corta ou talude. A
  aplicação nunca move uma base marcada pelo operador.
- **Alturas por bloco.** As alturas de cada bloco referem-se à cota MAIS
  BAIXA da zona da sua base: descolando em qualquer ponto da zona voa-se
  igual ou acima do plano, nunca abaixo. Com seguir terreno, o KMZ de cada
  bloco sai com `AGL + terreno − cota da zona`; sem ele as alturas ficam
  planas. A folga ao solo, o 3D, o perfil e o preflight usam a cota de
  cada bloco, e os troços de um voo para o seguinte, que não se voam, não
  contam.
- **Atribuição dos blocos**: à base mais próxima no pior caso, ou à
  escolhida à mão (com «Clique num bloco → Atribuir base», o clique passa
  o bloco para a base seleccionada, ou para a seguinte). Voos numerados
  base a base pela ordem dos rótulos e, em cada base, pela ordem do
  mosaico — A-1, A-2, B-3 — no mapa (blocos na cor da sua base), na lista
  de blocos, no perfil e na vista 3D.
- **Lista de bases** no painel: os voos de cada uma, a zona (raio,
  reduzida e porquê, fora do relevo), a cota de referência e «voo entre 0
  e +X m acima do planeado».
- **Preflight bloco a bloco**: voo fora do alcance visual da sua base, com
  a distância no pior caso (aviso); tempo do voo com o trânsito de ida e
  volta acima do tempo útil (aviso; bloqueio quando só o trânsito o passa);
  base fora do relevo (bloqueio); zona reduzida (nota); bloco sem base
  (bloqueio).
- **Ctrl+Z nas bases**: marcar, arrastar e retirar uma base, o raio da zona
  (escrito tecla a tecla, um só passo), atribuir um bloco à mão, «Propor
  bases» e «Juntar aqui» entram no mesmo histórico das edições da área e
  das células.
- **Mosaico refeito sem perder as escolhas.** Mudar o ângulo das faixas, o
  lado, a orientação, o tempo útil ou editar a área mantém, em cada bloco
  novo, a base escolhida à mão e o estado desactivado do bloco antigo que
  cobre pelo menos metade dele; os outros ficam com a base automática e
  activos. Com a área substituída por outra (menos de metade em comum)
  nada passa. As atribuições que não passam são ditas no painel das bases,
  com um botão para dispensar o aviso. METODOS §4.2.
- **Perfil de elevação**: cada voo à parte, com a cota da zona da sua base;
  em «Tudo», os saltos entre voos ficam como falhas e não contam na folga
  nem no percurso.
- **Vista 3D**: cada voo na cor da sua base (traçado, waypoints, contorno
  do bloco drapejado no relevo, área do bloco pintada na imagem de satélite
  e rótulo do voo), cada base com o rótulo e o círculo da zona de
  descolagem, e sem os saltos entre voos.
- Os outros modos (corredor, circular, fachada, órbita, inspecção)
  continuam com uma base de referência: a mais próxima da sua rota. Com
  uma só base, como antes.

### Acrescentado (propor bases e «Juntar aqui»)

- **«Propor bases»** (área dividida em blocos): bases para os blocos que
  nenhuma base vê inteiros dentro do alcance visual da aeronave (M300
  1000 m), com o «máximo de voos por base» da Configuração (0 = sem
  limite); as bases já marcadas ficam onde estão.
- **Sítios planos ou altos, com o rádio livre.** A prática da equipa é
  descolar de um sítio PLANO ou de um dos pontos mais ALTOS da área, nunca
  de um baixo, por causa da ligação rádio (em Mata de Vilar, Lousada, um
  monte pequeno com árvores altas, o sinal caiu quando o drone passou para
  trás dele). Com relevo, um sítio serve se a sua zona de descolagem não
  ficar reduzida abaixo de metade do raio pedido; um bloco aceita-o quando,
  numa bacia de visão grosseira (grelha de 60 m, raio lido a 20 m, rádio
  pela zona de Fresnel, alturas dos olhos e do comando, vegetação da
  missão, cota do drone como nas bacias de visão), o rádio fica livre em
  pelo menos 95 % do bloco, vista do ponto ou de um de 8 pontos na beira
  da zona (com vegetação somada, só do ponto). Entre candidatos: mais
  blocos; melhor rádio; melhor vista; o sítio mais alto; o mais plano. Sem
  sítio aceite para um bloco, propõe-se o melhor que há e o painel diz
  quantas bases ficaram assim. Alturas relativas pequenas ou negativas a
  partir de uma base alta ficam para o aviso do preflight.
- **Candidatos nos altos do relevo**, além dos vértices, pontos médios e
  centros dos blocos: uma grelha de 100 m sobre os blocos e uma margem do
  tamanho do alcance visual, os máximos locais e os patamares planos, até 3
  por bloco.
- **Um sítio, uma base, e consolidação no fim**: os blocos que vão para um
  sítio que já é base juntam-se a ela; uma base cujos blocos possam todos
  passar para outras já escolhidas (dentro do alcance visual, com o sítio
  aceite ou o rádio pelo menos tão bom, sem passar o limite) desaparece, e
  as letras são renumeradas. Menos deslocações.
- **Sem prender o browser**: a proposta corre em fatias de 12 ms, com «A
  propor bases… N %» e «Cancelar»; o resultado não depende das fatias. Sem
  relevo, a proposta é só a da cobertura. METODOS §4.1.
- **«Juntar aqui»**, para descolar de um alto sem mudar de base: o botão de
  cada base diz quantos voos mais ela pode levar dentro do alcance visual
  (pior caso, com o raio da zona), mesmo os de outras bases («Juntar aqui
  (+4 voos)», ou «Nada a juntar»). Ao passar o rato o mapa mostra o
  alcance a tracejado, os blocos que entram e os que ficam de fora; clicar
  no pino da base no mapa abre a mesma acção numa barra por cima do mapa.
  As bases que ficam sem voos saem; o rádio e a vista continuam no
  preflight.

### Acrescentado (bacias de visão e ligação rádio)

- **Bacias de visão por voo.** Com a área dividida em blocos, bases e
  relevo, cada bloco é visto à altura dos olhos do **melhor ponto da zona
  de descolagem** da sua base, numa grelha de 25 m, à cota a que o drone lá
  passa (cota da zona + altura, ou relevo + AGL com seguir terreno), com
  curvatura da Terra e refracção. O operador anda até à beira do patamar
  para ver a encosta: num alto convexo o ombro esconde do ponto da base a
  parte baixa da encosta (na área de teste, a 120 m AGL, 87 % dos pontos à
  vista do ponto da base, 98 % do melhor ponto da zona). Com vegetação
  somada ao relevo, o olho fica no ponto da base (a beira de um cabeço
  arborizado não é clareira).
- No painel das bases e na ficha de campo, por voo, «82 % visível — olhos a
  90 m E da base — tapado a ~420 m do operador» (as coordenadas dos olhos
  na ficha), e o relevo usado («relevo global ~30 m», «MDT importado
  «ficheiro»», «MDS importado …») com a ressalva de que um MDT não tem
  árvores, edifícios nem escombreiras.
- **Rádio (zona de Fresnel).** Cada ponto também com a ligação do comando:
  em risco quando o relevo entra em 60 % da primeira zona de Fresnel a
  2,4 GHz, a partir da antena do comando. Um bloco pode ver-se todo e ter o
  rádio em risco na orla de uma crista.
- **Preflight por voo e por causa**: «Voo A-3: 18 % do bloco fica atrás do
  relevo visto da base A, tapado a ~420 m» e «… com o sinal de rádio em
  risco …», aviso a partir de 5 % do bloco, nota abaixo; nunca bloqueia.
- **Camada «Bacias de visão»** no mapa (painel das bases ou controlo de
  camadas; desligada por omissão, lembrada neste aparelho): atrás do relevo
  a laranja, à vista com o rádio em risco a amarelo tracejado, e a
  percentagem visível de cada bloco.
- **Vegetação e obstáculos** a somar ao relevo, por missão (no projecto,
  0-60 m), a mais de 30 m da base, só com um MDT ou o relevo global. Ao
  importar um ficheiro de relevo, «Este ficheiro é: MDT / MDS» (MDT por
  omissão); com MDS nada se soma. A escolha fica no projecto com o nome do
  ficheiro (que não vai no projecto): ao reabrir, o painel do terreno
  lembra que ficheiro reimportar, e o mesmo ficheiro volta como foi
  gravado.
- **Configuração**: altura dos olhos (1,7 m) e do comando (1,5 m), 1-5 m.
- Cálculo sem prender a interface: depois de 350 ms sem edições, em fatias
  de 12 ms, só para os blocos cujo resultado mudou (mover a base A refaz os
  blocos de A; Ctrl+Z reaproveita). METODOS §4.3.

### Acrescentado (exportação por voo e ficha de campo)

- **Exportar voos** no cartão 7, com a área dividida em voos: **Todos os
  voos (ZIP)** (`..._voos.zip`, todos soltos), **Todos os voos por base
  (ZIP)** (`..._voos-por-base.zip`, uma pasta por base: com vários pilotos,
  cada um leva as pastas das suas bases) e **Um voo (KMZ)** com a escolha
  do voo. Com bases, o botão de exportar do cabeçalho descarrega os dois
  ZIP. Tudo atrás do mesmo preflight.
- **Nomes dos ficheiros**: cada voo sai em
  `<missão>_<tipo>[-variantes]_<voo>.kmz`, ex. `corta-norte_area-tf_A-1.kmz`
  (antes `..._bNN.kmz` pelo id do bloco), e o nome é também o título da
  missão dentro do KMZ, que é o que o Pilot 2 mostra; dentro dos ZIP, os
  KMZ vão pela ordem de voo. Com 10 voos ou mais o número leva zeros
  (`A-01` ... `B-10`), para a lista do Pilot 2 sair pela ordem de voo. Uma
  missão sem divisão mantém o nome de sempre; a órbita por nível e os
  blocos da circular mantêm `_bNN`.
- **Ficha de campo por base** na checklist de campo e no relatório da
  missão: rótulo, coordenadas (6 casas) com ligação para abrir na
  aplicação de mapas (`https` e `geo:`), zona («descolar até R m do
  ponto», reduzida e porquê), cota de referência e «voo entre 0 e +X m
  acima do planeado», voos com o tempo com trânsito e o nome do KMZ de
  cada um, a vista de cada voo, conjuntos de baterias que a base pede
  contra os da equipa e o alcance visual usado. Imprimível, cada base
  inteira numa página. «Importar blocos do plano» na checklist numera o
  registo de voos pelos voos (A-1, ...), com o trânsito.
- **«Bases e blocos (KML)»** para o Google Earth ou a navegação no
  telemóvel: bases com o rótulo e a ficha na descrição, zonas de
  descolagem (círculo com o raio efectivo) e o contorno de cada bloco com
  o rótulo do seu voo, nas cores das bases.

### Alterado (mosaico de quadrados)

- A divisão por bateria e o mosaico usam o mosaico novo: quadrados
  recortados pela área (antes podiam sair dela e voava-se o quadrado
  inteiro), grelha deslocada para dar menos células e menos tiras, tiras
  pequenas fundidas no vizinho quando o conjunto ainda cabe numa bateria,
  e buracos por célula. Os quadrados seguem as faixas por omissão (o
  ângulo usado, também o «Óptimo»); «Quadrados paralelos às faixas»
  desligado devolve a orientação manual.
- O lado do quadrado por bateria passa a contar o trânsito de uma base
  num canto do bloco (zona incluída) e não depende de onde estão as bases;
  o trânsito real de cada bloco é verificado no preflight.
- Projecto: guarda `bases` e `blockBase` (atribuições manuais), e a
  geração do mosaico (`split.mosaic`). Um projecto antigo abre com a base
  única como base A; as células desactivadas no mosaico antigo passam para
  as células novas que ficam pelo menos meio dentro delas; um mosaico
  manual antigo mantém a orientação guardada. Esquema actualizado.

### Acrescentado (configuração do equipamento e tempo útil por voo)

- **Janela «Configuração»** (roda dentada no cabeçalho, ao lado da ajuda).
  Por aeronave: o alcance visual (VLOS) e os tipos de bateria, cada um com
  o **tempo útil por conjunto** — os minutos de voo já descontada a
  reserva com que se aterra — e, opcionalmente, quantos conjuntos a equipa
  tem; acrescentam-se e retiram-se tipos (fica sempre um) e escolhe-se o
  que as missões usam por omissão. O M300 RTK traz os tempos medidos no
  campo (TB60 25 min, TB65 28 min); os das outras aeronaves são
  estimativas e estão marcados como tal. Guarda também o raio e o
  desnível máximo das zonas de descolagem, para as bases múltiplas. Fica
  no browser, à parte dos projectos, e leva-se para outro computador com
  Exportar / Importar (ficheiro JSON; um ficheiro errado dá o motivo na
  própria janela). «Repor valores por omissão» pede confirmação.
- **Bateria da missão em tempo útil.** Na divisão por bateria, «Duração
  da bateria» e «Reserva de regresso» dão lugar a um selector do tipo de
  bateria e ao «Tempo útil por voo», que segue o da bateria e se acerta à
  mão para as condições do dia (com reposição ao valor da bateria). A
  reserva deixa de ser aplicada por cima: blocos, lado do quadrado,
  preflight, resumo do projecto e circular usam o tempo útil tal como
  está, o que é como o operador conta as baterias.
- **Voos contra conjuntos.** Com a contagem de conjuntos conhecida, a
  lista de blocos (e os blocos da circular) mostra uma nota quando a
  missão precisa de mais voos do que os conjuntos que a equipa tem.

### Alterado (projecto: bateria)

- O projecto guarda a bateria da missão (`battery`: tipo e tempo útil) e
  a reserva fica a 0; `batteryByCombo` deixa de ser escrito. Um projecto
  antigo abre com o tempo útil equivalente — duração nominal × (1 −
  reserva), ao meio minuto, com os 30 % de então quando a reserva falta —
  e os seus blocos ficam como estavam. Esquema
  `public/schema/project-v2.schema.json` actualizado; os ficheiros antigos
  continuam a validar.

### Alterado (painel da área em cartões)

- **O painel da área passou a uma coluna de sete cartões numerados pela
  ordem do trabalho**: 1 Missão, 2 Área e relevo, 3 Parâmetros de voo, 4
  Divisão em voos, 5 Bases e segurança, 6 Extras, 7 Resumo e exportar. Cada
  cartão mostra o essencial; o resto abre em **Mais opções ›**, uma gaveta ao
  lado do painel, por cima do mapa (num tablet também): uma de cada vez, fecha
  no ✕ e com Escape, o foco entra nela e volta ao botão. Nas gavetas: preset
  de missão, sensor próprio, FOV de trabalho e enums WPML (1); grelha de
  réplicas, datum, sugestões de encosta e reimportar o MDT ou voltar ao
  relevo global (2); espaçamento manual, disparo e paragens, gimbal,
  overshoot, expansão, dupla grelha, passagem nadir e fiada de amarração
  (3); orientação do mosaico, lado máximo, área por bloco, anular/reactivar
  células e as contagens (4); bacias de visão e vegetação (5); GCPs e pontos
  de inspecção (6). A exportação por voo e por base e o KML «Bases e blocos»
  passaram para o cartão 7, com os números da missão (voos, tempo, voos
  contra conjuntos de baterias, área) e os botões da missão (KMZ) e da área
  (KML). Nenhum controlo saiu: um
  cenário E2E novo (`inventario-painel-area`) verifica os 124 controlos do
  painel antigo, no cartão ou na gaveta. Os outros modos (corredor,
  circular, fachada, órbita) usam o mesmo aspecto de cartões.

### Alterado (painel de estatísticas)

- **Três grupos:** qualidade (GSD, pegada, espaçamento, intervalo de
  disparo), voo (linhas, waypoints, distância, fotos, tempo) e operação.
- **Operação, nova:** voos e bases; baterias necessárias contra os
  conjuntos da equipa; o voo mais longo, com o trânsito desde a sua base,
  contra o tempo útil de uma bateria («A-2 23:20 / 25:00»); tempo total de
  voo com os trânsitos.
- **Cor nos limites:** voo mais longo a âmbar acima de 90 % do tempo útil e
  a vermelho acima de 100 %; menos conjuntos do que voos e intervalo de
  disparo abaixo do mínimo da câmara a âmbar. O preflight tem os avisos
  completos; o painel só os põe à vista.
- **Corrigido:** nos separadores corredor, fachada e órbita o painel
  mostrava os números da área; passa a mostrar os do separador aberto (o
  GSD da fachada e da órbita vem do plano delas, e a pegada, o espaçamento
  e o intervalo das grelhas não se aplicam). «Base → área» só aparece com
  uma base.
- Tempos de uma hora ou mais em horas («17 h 19 min» em vez de «1039 min
  11 s»), também no resumo do cartão 7.

### Acrescentado (acções de segurança)

- **No fim da missão** (regressar à base, por omissão; pairar no último
  ponto; aterrar no local; voltar ao primeiro waypoint) e **Perda de sinal**
  (interromper a missão e regressar à base, aterrar ou pairar; ou continuar
  a missão até ao fim), no cartão 5 da área e num cartão próprio nos outros
  modos, as mesmas em todos. Saem no `missionConfig` do KMZ de todos os
  modos (área, por voo incluído, corredor, circular, fachada, órbita e
  pontos de inspecção), ficam no projecto (`safety`, no esquema JSON) e a
  checklist de campo diz quais são. Um projecto anterior abre com as
  omissões, que são os valores que a exportação sempre escreveu.

### Acrescentado (aviso antes de usar)

- **Aviso na primeira abertura.** Uma janela com cinco pontos: sem
  garantia (GPL-3.0, os autores não respondem por danos na medida máxima
  permitida pela lei), a responsabilidade é do piloto remoto (incluindo o
  seguro de responsabilidade civil, quando exigido), verificar cada missão
  no DJI Pilot 2 antes de descolar, limitações do relevo e o que ainda não
  foi validado em voo, com ligação para a matriz de compatibilidade. Em PT
  e EN, com a escolha de língua no próprio aviso. Aparece uma vez por
  aparelho e volta quando o texto muda; só fecha no botão «Li e
  compreendo». Relê-se a partir da ajuda («Acerca»). Secção curta de aviso
  no topo dos dois README.

### Alterado (não há missão sem relevo)

- **O relevo passa a ser obrigatório.** As alturas do KMZ são relativas à
  descolagem, e sem relevo a aplicação exportava na mesma, com a cota de
  referência no próprio ponto de descolagem e a folga ao solo por
  verificar. Agora o preflight bloqueia a exportação, em todos os modos,
  enquanto o relevo carregado não cobrir a rota exportada, e diz porquê
  (a descarregar, descarga falhada, MDT importado que não cobre a rota, ou
  nenhum), com o botão para descarregar o relevo global no próprio item.
- **Descarga imediata.** Fechar uma geometria (área desenhada, importada
  ou ancorada, eixo do corredor, fachada, órbita) descarrega logo o relevo
  global que a cubra; antes esperava 1,5 s. Editar uma geometria já com
  relevo para lá dele espera 0,8 s. Cada tile tem 20 s.
- **Novas tentativas.** Uma descarga falhada tentava uma vez e desistia até
  se mudar a área. Agora volta a tentar aos 3, 10 e 30 s e quando a
  ligação volta; uma descarga antiga que chegue tarde já não substitui a
  da geometria actual.
- **Uma caixa de relevo para todo o projecto.** A fachada, a órbita, os
  pontos de inspecção e as células das partes importadas de um
  MultiPolygon entram na caixa a cobrir, com a área, o corredor e a rota do
  separador aberto (até 20 km). O relevo global declara coberta a extensão
  dos tiles descarregados, e não só a caixa pedida.
- **MDT importado.** Nunca é substituído enquanto tocar na geometria; um
  MDT de outro sítio, que não lhe toca, dá lugar ao relevo global. Fica em
  memória e é recortado de novo, do mesmo ficheiro, para o separador
  aberto, para não perder resolução (a grelha lida tem no máximo 2048
  píxeis de lado). A falha a ler um ficheiro tem mensagem própria.
- **Pontos de inspecção com a mesma regra.** A sua exportação não passava
  por preflight nenhum: o botão do KMZ fica desactivado, com o motivo,
  enquanto o relevo não os cobrir.
- A nota do preflight sobre a categoria aberta mede-se só sobre o relevo.

### Alterado (sem tecto de altura)

- **A altura de voo é decisão do operador.** O seguimento de terreno
  cortava por omissão aos 120 m acima do solo a subida que o relevo dos
  lados da faixa exige. Não impedia voar mais alto, mas a 100 m a
  protecção lateral ficava limitada a 20 m, e a 120 m ou mais
  desligava-se por completo: tirava segurança precisamente a quem voa
  mais alto, com autorização na categoria específica. O corte sai. Quando
  a rota passa os 120 m acima do solo, o preflight mostra uma nota com a
  altura máxima e o limite da categoria aberta; não é aviso nem bloqueio.
  Nas missões de referência a R2 passa a manter os 100 m de folga pedidos
  (antes 89,6 m, com 48 pontos travados); o instantâneo foi regenerado.
- A nota «sem base» do preflight dizia que o seguimento de terreno usa o
  primeiro waypoint como referência; passa a dizer a verdade: a cota
  mínima do relevo debaixo da rota.

### Corrigido (revisão confrontada: sete problemas reais, dois menores)

Cada achado de uma revisão ao código foi posto à prova por dois agentes,
um a tentar demonstrá-lo e outro a tentar refutá-lo, com um juiz a
decidir. Dos dez, sete confirmaram-se, dois eram menores e um não era
problema.

- **Os botões de exportação dos painéis respeitam o preflight.** Na
  fachada, órbita, corredor e circular, o botão do painel exportava rotas
  que o preflight bloqueava: rota a entrar no relevo, waypoints repetidos,
  base inalcançável. Só o botão do cabeçalho estava ligado aos bloqueios,
  e nesses modos exportava a área, com o preflight do outro modo ao lado.
  Agora todos os botões de uma missão ficam desactivados pelos bloqueios
  dela, com a razão no painel, e o do cabeçalho exporta a missão do
  separador aberto.
- **Pontos dos círculos sem relevo deixam de sair à altura plana.** Com
  seguimento de terreno, um ponto fora do MDT ou num pixel sem dados usava
  a AGL relativa à descolagem e, numa encosta, podia ficar abaixo do chão
  sem a verificação de folga o ver. Passa a usar a cota mais alta do seu
  círculo; um círculo sem relevo nenhum é bloqueio. A cobertura do relevo
  mede-se sobre os círculos, que saem da área até um raio.
- **Circular com seguimento de terreno sem cota de referência é
  bloqueio**, e não uma exportação com alturas planas.
- **Missão circular fantasma no resumo.** Qualquer área gerava uma missão
  circular que o resumo do projecto somava, com tempo, fotos e baterias
  várias vezes acima do real. A missão circular passa a existir só depois
  de se abrir o separador, e pode ser retirada no painel. Projectos
  guardados no separador circular abrem com ela; os outros, sem ela.
- **Aviso do obturador do circular** passa a medir a distância entre fotos
  ao longo do círculo, e não o intervalo das grelhas da área.
- **Um MDT importado para a área continua a cobri-la** depois de se
  desenhar um corredor ao lado: a cobertura da área volta a medir-se
  contra a caixa da área, e a caixa conjunta serve só para carregar.
- **«Seguir terreno» pode sempre desligar-se.** A opção é partilhada pela
  área, corredor e circular, e ficava marcada e bloqueada no separador
  cujo relevo não cobria a rota.
- Menores: a caixa do relevo deixa de ser recalculada a cada render (a
  descarga automática deixava de ser adiada enquanto se editavam campos);
  a espiral em vídeo interpola entre níveis desiguais em vez de assumir o
  primeiro passo (só alcançável por programação).

### Acrescentado (corredor com seguimento de terreno)

- **O corredor passa a seguir o terreno.** Era a limitação declarada do
  modo: as passagens voavam a uma altitude única relativa à descolagem, e
  um corredor segue precisamente o que sobe e desce encostas, como rampas
  de acesso a cortas, coroamentos de barragens de rejeitados, condutas e
  linhas de água. Com relevo carregado, «Seguir terreno» no painel do
  corredor põe cada passagem sobre o seu próprio chão: o motor da área
  (densificação, corredor de ±30 m dos lados da faixa, tecto de 120 m,
  Douglas-Peucker com a tolerância) passa a aceitar passagens com dobras,
  perfila cada troço entre vértices e mantém-nos todos. Numa encosta
  atravessada as passagens de cima e de baixo ficam a alturas diferentes,
  e não à do eixo.
- Na **foto por waypoint** as acções são reindexadas para os vértices na
  rota nova e os pontos acrescentados pelo relevo seguem sem foto; a área,
  nesse modo, continua a recusar o seguimento de terreno.
- **Um só relevo para a área e o corredor**: com corredor no projecto, o
  relevo global e o MDT importado cobrem a união dos dois quando cabe em
  20 km, para um só MDT da DGT, ou o último levantamento, servir ambos.
- A referência das alturas do corredor passa a ser a da área (base com
  relevo, senão a mínima debaixo da rota), também sem seguimento de
  terreno; antes era a cota no início do eixo. O painel ganha a secção
  «Relevo e Base» (descarregar, importar MDT, marcar base, perfil), o
  preflight bloqueia o seguimento pedido sem relevo que cubra a rota e diz
  a cota assumida sem base, e o KMZ leva `-tf` no nome. O perfil e o 3D
  mostram a referência do modo aberto.

## 1.3.0 — 2026-09-24

### Adicionado (modo circular, circlegrammetry)

- **Quinto tipo de missão: Circular.** A área do modo Área coberta por uma
  grelha de círculos sobrepostos, cada um voado com a câmara inclinada
  (−45° por omissão) e o rumo ao seu centro, uma foto em cada ponto, em
  voo curvo contínuo. É a geometria de Bilodeau, Esau, MacDonald e Farooque
  (ISPRS Open J. Photogramm. Remote Sens. 18, 2025), tal como o UgCS a
  planeia: a sobreposição entre círculos dá o passo entre centros
  `2R(1−p)`, a grelha `⌈L/s⌉ × ⌈W/s⌉` é centrada na caixa da área alinhada
  com a aresta mais longa e sai da fronteira, as fiadas alternam o sentido
  de rotação e voam-se em serpentina, e cada círculo entra e sai pelo
  ponto virado ao anterior, pelo que a ligação na fiada mede um passo.
  Verificado contra o campo do artigo (93 × 131 m, raio 30 m): 20 círculos
  a 50 % e 9 a 25 %, extensão fora da área de 25 e 28 m.
- Herda da área o relevo, a cota de referência e o seguimento de terreno,
  aplicado ponto a ponto (sem densificação, para as acções de foto não
  mudarem de índice); blocos por bateria com círculos inteiros; mover a
  área inteira funciona também neste modo. O painel mostra o número de
  círculos, a extensão fora da área, o tempo lado a lado com a grelha do
  separador Área, e sugere a maior sobreposição que mantém o número de
  círculos (a regra do artigo: o tempo sobe em degraus, e no topo do
  degrau os círculos saem menos da área). KMZ `_circular_nN` (`-tf` com
  relevo), único ou um por bloco. Guardado no projecto (`circularConfig`,
  esquema v2). Métodos: METODOS §9A.

### Adicionado (órbita em vídeo)

- **A órbita passa a ter um parâmetro de captura: Fotografia ou Vídeo.**
  Em Fotografia nada muda: anéis a altura constante, uma foto em cada
  waypoint, altura, gimbal e sobreposição iguais em todo o nível, para
  fotogrametria. Em Vídeo a geometria é uma espiral contínua com a mesma
  planta (raio, pontos por volta, rumo ao POI) que sobe um passo por volta
  do primeiro ao último nível, com o gimbal a reapontar ao centro em cada
  ponto; grava do primeiro ao último ponto (`startRecord`/`stopRecord`) e
  não tira fotografias, porque a câmara não fotografa enquanto grava. A
  exportação por nível fica desactivada em vídeo (a gravação é uma só) e o
  KMZ leva a variante no nome (`_orbit-video_nN`). Guardado no projecto
  (`orbitConfig.capture`, esquema actualizado; projectos antigos caem em
  Fotografia). Métodos: METODOS §8.

### Corrigido (exportação)

- **O comando passa a saber o comprimento e a duração da rota.** No primeiro
  voo real (M3E, Setembro de 2026) o Pilot 2 mostrou a rota a 100 % e
  «00:00» em falta com a missão na foto 114 de 139. O Pilot 2 tira o
  progresso e o tempo em falta de `wpml:distance` e `wpml:duration`, no
  `Folder` do `waylines.wpml`, e a exportação não escrevia nenhum dos dois.
  Os 81 KMZ escritos pelo comando trazem-nos entre `waylineId` e
  `autoFlightSpeed`, e o `template.kml` nunca; é aí que passam a sair.

  A distância é o comprimento 3D da rota, a mesma função que já reproduzia o
  `wpml:distance` do comando com desvio mediano de 0,00 %. A duração é a que
  o painel mostra para cada modo: na área, a rota com o custo das inversões,
  sobre os waypoints 3D quando há seguimento de terreno; na fachada, no
  corredor e na órbita, a do respectivo plano. Na divisão em blocos cada
  bloco leva a sua, sem o trânsito até à base, que o Pilot 2 não conta na
  rota. Onde não há previsão (pontos de inspecção, níveis de órbita
  exportados um a um) sai distância / velocidade, que fica por baixo mas
  nunca é zero. Uma `durationS` não finita ou negativa é recusada na
  fronteira. Os sete ficheiros de referência ganham as duas linhas e nada
  mais.

### Alterado (paragem nos waypoints)

- **As grelhas deixam de parar em cada foto e em cada vértice do terreno.**
  O modo de viragem que a exportação escrevia em todos os waypoints das
  grelhas (`toPointAndStopWithDiscontinuityCurvature`) pára no ponto, como a
  DJI documenta, e no primeiro voo real o M3E parava em cada foto da foto por
  waypoint. O mesmo acontecia, sem aviso, em cada vértice do seguimento de
  terreno e em cada dobra do corredor, mesmo com disparo por distância.

  Novo parâmetro **«Paragem nos waypoints»** na área e no corredor:
  **Só nos cantos** (por omissão) pára no fim de cada faixa e passa sem
  parar pelos pontos intermédios; **Em todos** repõe a paragem em cada
  ponto, para pouca luz ou exposições longas. Nos pontos de passagem sai o
  modo que o Pilot 2 chama «Turns before waypoint. Flies through»
  (`toPointAndPassWithContinuityCurvature` com `useStraightLine` 1), com
  amortecimento de 1 m, reduzido para caber nos troços curtos; abaixo de
  0,2 m o ponto pára. Projectos anteriores abrem em «Só nos cantos».

  Com «Em todos», o tempo previsto, a duração enviada ao comando, o corte
  da serpentina e o lado dos quadrados por bateria contam cada paragem como
  meia inversão — um valor **deduzido** da calibração das inversões, a
  trocar pelo medido no registo de voo. Um aviso de preflight lembra que
  ainda nenhum voo provou que o Pilot 2 dispara a foto ao passar pelo ponto
  sem parar.

### Corrigido (protocolo de validação)

- **As missões de referência voltam a provar o que dizem provar.** A secção 2
  do `docs/VALIDACAO.md` afirma que «o diff do `esperado.json` é a prova de
  qualquer mudança no motor». Não era: a R2 declarava `terrainFollow` e não
  trazia modelo de terreno nenhum, por isso o seguimento nunca corria e os
  onze campos do instantâneo saíam todos do plano em planta. Uma alteração
  às alturas exportadas — como a do corredor de segurança, nesta mesma
  versão — passava-lhe ao lado sem mover um dígito.

  As missões passam a ter um relevo sintético determinista (rampa,
  cordilheira estreita e ondulação), e o instantâneo ganha seis campos do
  seguimento de terreno: número de waypoints, altura relativa mínima e
  máxima, folga mínima, subida máxima vista no corredor e pontos travados
  pelo tecto. Na R2 o tecto trava em 48 pontos, o que põe o caminho do
  recorte aos 120 m dentro da prova.

- **O instantâneo deixa de poder ficar para trás em silêncio.** Nada obrigava
  a correr `tools/missoes-referencia.mjs` depois de mexer no motor, e um
  instantâneo desactualizado é pior do que nenhum: passa a afirmar que o
  motor não mudou quando mudou. A suite passa a regenerá-lo em memória e a
  compará-lo com o ficheiro em disco, e falha com o diff à vista quando os
  dois divergem. O gerador foi separado em funções puras (`esperadoDe`,
  `esperadoDeTodas`) e só escreve ficheiros quando corrido como script.

### Alterado

- **Seguimento de terreno passa a olhar para os lados da faixa.** O perfil era
  construído só com o relevo debaixo do eixo; numa encosta atravessada, o que
  ameaça a aeronave está ao lado e mais alto, e o eixo não o vê. Passa a
  amostrar-se um corredor de **±30 m** e a usar-se o ponto mais alto para
  calcular a altura de cada waypoint. Medido nos modelos de terreno que os
  próprios KMZ do DJI Pilot 2 trazem (ASTER GDEM V3, ~23 m), em 40 missões
  reais: a 30 m do eixo existe terreno que o eixo não vê, com mediana de 1 a
  11 m e máximos de 8 a 68 m conforme a missão. No pior caso encontrado
  (FB09, planeada a 120 m) havia terreno **70 m mais alto a 50 m do eixo** — a
  folga real nesse ponto era de 50 m, não os 120 m do plano.

  A subida está limitada ao tecto de **120 m acima do solo** da categoria
  aberta (Regulamento (UE) 2019/947, UAS.OPEN.010). Onde manter a folga pedida
  exigiria passar disso, a rota fica no tecto, a folga desce abaixo da pedida
  e sai aviso a dizer quanto e em quantos pontos — subir mais seria ilegal.
  `corridorM: 0` reproduz o comportamento anterior.

  Isto muda as alturas exportadas das missões com seguimento de terreno em
  terreno de encosta. Em terreno plano, e onde a encosta corre ao longo da
  faixa em vez de a atravessar, nada muda. Os ficheiros de referência não
  mexeram, e o `esperado.json` também não: o instantâneo das missões de
  referência guarda a previsão do plano em planta, não as alturas do
  seguimento de terreno — ou seja, não cobre esta classe de alteração.

### Corrigido

- **Intervalo de disparo arredondado por defeito, nunca por excesso.** O
  `wpml:actionTriggerParam` vai no ficheiro com uma casa decimal, e
  arredondá-lo ao mais próximo deixava-o passar para cima em metade dos
  casos — um intervalo maior do que o planeado entrega menos sobreposição
  frontal do que o operador pediu, sem aviso. Medido sobre 11 025
  combinações de payload, altura, sobreposição e velocidade: até **3,34
  pontos percentuais** a menos em disparo por tempo (térmica do M4T a 40 m
  e 14,5 m/s; 1,67 pp na grande-angular do M3E), dois terços da tolerância
  de aceitação de ±5 pontos. Em disparo por distância o pior caso era 0,20
  pp. Agora dispara-se no máximo um passo mais cedo, que é o lado que sobra
  cobertura em vez de faltar. A geometria da rota não muda.

### Corrigido (auditoria contra a especificação WPML)

- **Velocidade de transição limitada a 15 m/s**, o intervalo que a
  especificação dá a `globalTransitionalSpeed`; o M300 RTK deixa de oferecer
  17 m/s (os 81 KMZ escritos pelo comando nunca passam de 15).
- **Inclinação do gimbal por payload.** A fachada aceitava até +45° quando o
  gimbal do M3E chega a +35°; cada payload declara agora o intervalo, a
  exportação recorta o valor e o preflight avisa do pedido fora do intervalo.
- **Lente do M4T no ficheiro.** O template passa a levar `payloadParam` com
  `imageFormat` (`wide` / `ir`) para o par grande-angular / térmica do M4T;
  sem ele o levantamento térmico dispararia a grande-angular, que o Pilot 2
  assume por omissão. Os outros payloads ficam como no ficheiro que voou.
- Fronteira da altura de segurança de descolagem alinhada com o comando
  ([1,2, 1500] m). A auditoria completa, com o que está conforme e o que é
  omitido e tolerado, está em `docs/METODOS.md` §11.2.

### Corrigido (verificações de rota em todos os modos)

- **As verificações de rota corriam só na área.** Órbita, fachada, corredor
  e pontos de inspecção exportavam sem nenhuma verificação de waypoints
  demasiado próximos, taxa de subida ou troços longos — e foi na órbita que
  apareceu o troço inexecutável. Passam a correr sobre a geometria que sai
  no KMZ do modo activo, a mesma que o perfil e o 3D mostram.
- **Limiar de proximidade a 0,5 m em 3D**, o mínimo do SDK da DJI entre
  waypoints consecutivos (a especificação WPML não fixa um); antes só se apanhavam pontos coincidentes a 5 cm.
  O E2E mede-o em todas as rotas exportadas.

### Corrigido (órbita: parava no fim do primeiro anel)

- **Transição entre anéis da órbita.** Cada anel fechava no rumo inicial e o
  anel seguinte começava no mesmo ponto horizontal, um passo acima: um
  segmento de comprimento horizontal **nulo**. A órbita voa em curva
  contínua ajustada pelos pontos (`useStraightLine` 0, sem amortecimento) e
  num troço vertical a tangente horizontal fica indefinida. Em voo
  a aeronave completava o primeiro anel e não continuava. A transição passa
  a ser helicoidal: o anel termina uma corda antes do rumo inicial e o
  seguinte começa nesse rumo, um passo acima; a última corda de cada anel
  voa-se a subir e só o último anel fecha a volta. O ZIP por nível continua
  a dar um KMZ por anel. O E2E passa a garantir que a missão única não tem
  nenhum segmento com menos de 1 m na horizontal.

### Corrigido (base longe da área: perfil debaixo da terra e blocos de 80 m)

- **Cota de referência nunca é 0, e sem base é a mínima da área.** A cota
  da descolagem vinha da elevação no ponto de base; com a base fora do relevo
  carregado — esquecida de outro projecto, ou deixada para trás ao mover a
  área — caía silenciosamente em 0 m, e o perfil de elevação e o 3D
  desenhavam o voo a 80 m absolutos debaixo de um terreno a 100–160 m, com a
  folga a −86 m e nada a avisar. Sem base, o seguimento de terreno usava o
  primeiro waypoint, que também não é seguro: descolar num vale abaixo dele
  punha a rota exportada mais baixa do que a folga dizia. A cadeia passa a
  ser base com relevo → cota **mínima** do relevo debaixo da rota → nenhuma
  (`src/mission/reference.js`), uma só para o perfil, o 3D, a folga ao solo e
  as alturas do seguimento de terreno. A mínima é a única escolha em que
  descolar em qualquer ponto da área põe o drone mais alto, e nunca mais
  baixo, do que o planeado; o perfil mostra a cota assumida e a origem, e o
  preflight avisa quando a base não tem relevo e, sem base, quando o desnível
  da área passa de 10 m — com a cota assumida e o custo na mensagem.
- **Rota que entra no relevo é um bloqueio.** A pior folga ao solo da rota
  exportável é calculada sobre o relevo carregado (`src/mission/clearance.js`,
  amostragem a 40 m como o seguimento de terreno) e entra no preflight: abaixo
  de 0 m bloqueia a exportação («a rota entra no relevo: N m abaixo do solo»),
  abaixo de 15 m avisa. Vale para todos os modos. Antes só o perfil o
  mostrava, a vermelho, para quem o abrisse.
- **Base longe da área** avisa acima de 2 km e bloqueia quando só o trânsito de
  ida e volta excede o tempo útil de uma bateria, com a distância e os minutos
  na mensagem.
- **Blocos por bateria com base inalcançável.** O trânsito entrava no
  orçamento do bloco; com a base a dezenas de km o orçamento caía no mínimo
  de 60 s e saíam 239 quadrados de 80 m — ridículos e sem explicação. Um
  trânsito que não cabe numa bateria deixa de encolher os blocos: dimensionam-se
  sem ele e o preflight bloqueia com a razão.
- A pega de mover a área passa a dizer que a base fica no sítio.

### Corrigido (KML da área, mover a área, 3D)

- **KML da área recusado pelo DJI Pilot 2.** O ficheiro dito «simples» levava,
  além do polígono, o ponto de base, um `Placemark` por GCP e uma pasta com uma
  `LineString` por faixa — dezenas a centenas de geometrias. O parser do
  Pilot 2 quer um polígono e mais nada. Passa a sair o ficheiro mínimo: um
  `Document`, um `Placemark`, um `Polygon` fechado, `clampToGround`, sem
  estilos nem pastas. É esse o caso de uso — exportar a área e fazer as
  configurações no comando. Os GCPs continuam a ter exportação própria, e o
  KML anotado para SIG continua disponível no construtor.
- **Mover a área inteira** deixou de depender da origem da área. A pega
  central só existia quando a área vinha da âncora; numa área desenhada à mão
  ou importada de ficheiro não havia nenhuma, e com a divisão em mosaico ou por
  bateria ligada a edição de vértices está desligada de propósito — que é
  justamente quando faz falta arrastar o conjunto todo para o lado. Agora há
  sempre pega no modo de área: arrasta anel, buracos e células, preserva a
  forma e mantém a selecção de células desactivadas. O Ctrl+Z desfaz o
  movimento inteiro — o histórico passa a guardar a área toda (anel,
  buracos, células e âncora) e não só o anel, que era o que repunha antes e
  deixaria buracos e células desalinhados depois de um movimento.
- **Visualizador 3D com buracos no relevo.** Os vértices sem dado de elevação
  herdavam a última cota válida, que na ordem de varrimento da malha é o
  vizinho da esquerda: saíam bandas horizontais e degraus artificiais, e um
  buraco na primeira linha punha o terreno a começar no nível do mar. Passam a
  ser preenchidos por difusão a partir dos vizinhos válidos. O Terrarium
  tolera até 20 % de tiles em falta e um MDT local pode não cobrir a bbox
  toda, pelo que isto aparecia e desaparecia consoante a área.
- **Contorno, base e GCPs no 3D** liam a elevação directamente da fonte e
  caíam em 0 m onde não houvesse dados — o contorno mergulhava centenas de
  metros abaixo do relevo e o alvo da câmara ia para o nível do mar. Passam a
  ler, por interpolação bilinear, a mesma grelha que é desenhada: o que se vê
  assenta exactamente na malha.

## 1.2.0 — 2026-09-04

### Corrigido

- **Comprimento da rota com seguimento de terreno**: o motor somava só a
  projecção horizontal, enquanto o `wpml:distance` do Pilot 2 é o
  comprimento 3D. Em terreno acidentado a rota saía curta até 1,8 %, e o
  erro era sempre optimista — menos rota, menos tempo, menos baterias. A
  geometria exportada não muda.
- **Custo de viragem** proporcional à velocidade (`v/1,7`, travar e voltar
  a acelerar) em vez dos 3 s fixos, que só estavam certos perto dos 5 m/s.
  Ajustado ao `wpml:duration` de 72 missões nadir reais do Pilot 2: erro
  RMS de 1,9 % contra 5,2 %. Alinha-nos com a **previsão** do Pilot 2, não
  com voo medido.
- `TURN_TIME_S` deixa de existir em duplicado (havia uma cópia local em
  `corridor.js`) e a contagem de inversões fica em n−1 nos dois motores: a
  área contava n.
- **Enums WPML do M300**, corrigidos pelo que o comando real escreve:
  payloads PSDK de terceiros passam de `65534` a `65535`, e a Zenmuse P1 de
  `50/0` a `50/1`.
- **Ensaio a seco** deixa de esgotar a memória: a perna LiDAR gerava 67
  milhões de pontos sintéticos (~1,3 GB de LAS) sobre a área inteira de L1.
  Passa a correr sobre uma cópia com a área reduzida, com a mesma densidade
  prevista e um limite explícito de 4 milhões de pontos. O registo de voo
  sintético passa a incluir as paragens nos topos de faixa que o modelo de
  tempo cobra.
- `.gitattributes` com `text=auto eol=lf`: um clone em Windows com
  `core.autocrlf=true` punha quase todo o repositório fora do Prettier.

### Alterado

- Perfil **M4T** com as ópticas reais, confirmadas contra o EXIF de fotografias originais da aeronave: grande-angular 1/1.3" (9,7 × 7,3 mm, focal real 6,72 mm, 4032 × 3024 no modo 12 MP que a aeronave escreve por omissão) em vez dos valores provisórios da classe M3E. A pegada e o GSD do M4T passam a ser fiáveis (≈3,6 cm/px a 100 m; metade em 48 MP, via sensor custom com 8064 px).

### Adicionado

- Payload **térmico do M4T** (`M4T_THERMAL`): VOx 640 × 512, 12 µm (7,68 × 6,14 mm), focal 12 mm (EXIF; 52 mm eq., DFOV 44,5°), GSD calculado sobre o detector físico (≈10 cm/px a 100 m) e não sobre o R-JPEG 1280 × 1024 de super-resolução. O M4T passa a mostrar o selector de payload; projectos antigos continuam a carregar com a grande-angular.
- Ferramenta planeado-vs-medido: nas aeronaves que escrevem um ficheiro por lente (M4T: `_V` e `_T` com as mesmas coordenadas e instante), fica só com a câmara do payload planeado, pelo `ImageSource` do XMP, e indica quantas fotos da outra pôs de parte. O CSV do exiftool passa a incluir `-ImageSource`.

## 1.1.0 — 2026-09-02

Primeira versão depois da 1.0.1: preflight único, esquema do ficheiro de
projecto, datums verticais, cache do relevo, buracos e MultiPolygon na
importação, incerteza propagada, ferramenta planeado-vs-medido, métodos e
protocolo de validação. Sem alterações incompatíveis: o ficheiro de
projecto continua na versão 2 (campos novos opcionais: `holes`,
`drone.rtk`, `$schema`).

### Fiabilidade
- Suite E2E (`npm run test:e2e`) em Chromium headless sobre a build de
  produção: importa polígono e MDT sintéticos pela interface, liga dupla
  grelha, terrain follow e blocos por bateria, exporta e mede o KMZ (folga ao
  solo em toda a rota, grupos de disparo, um KMZ por bloco, aviso de
  polígonos ignorados). Corre no CI a seguir às verificações.
- Escritor de GeoTIFF sintético partilhado entre o teste de E/S e o E2E
  (`tests/lib/geotiff.mjs`).
- Testes por propriedades (Vitest + fast-check, `npm run test:unit`) sobre os
  invariantes do corredor, do terrain follow, dos intervalos de disparo, da
  fronteira de exportação e da grelha de área, com entradas aleatórias.
- Limiares de cobertura (c8) sobre `src/utils/` no CI: 92 % linhas, 90 %
  funções, 82 % ramos — só podem subir.

### Preflight
- Verificação única antes de exportar (`src/mission/preflight.js`, pastilha
  no cabeçalho): bloqueios que desactivam o KMZ — sem plano ou plano com
  erro, seguir terreno com foto por waypoint, seguir terreno ligado sem
  relevo a cobrir a área (antes saía um KMZ com alturas planas, sem aviso),
  falha do cálculo do terreno, mais de 65535 waypoints numa rota —, avisos
  (rota acima de 2000 waypoints, tecto AGL do payload, obturador, tempo
  acima do útil de uma bateria, por missão ou por bloco) e lembretes (sem
  ponto de base; alturas relativas ao ponto de descolagem). Cobre os quatro
  modos; oito testes unitários e um cenário E2E (42 asserções E2E no total).

### Importação de áreas
- Buracos (anéis interiores) preservados: entram no polígono do plano, as
  faixas partem-se à volta deles, nenhum GCP cai dentro, o KML exporta-os e
  o mapa desenha-os; não são editáveis. Um polígono com buracos avisa.
- MultiPolygon preservado: todas as partes são lidas com os seus buracos e
  o aviso passa a oferecer "usar todas as partes como células" (a maior é o
  contorno; um KMZ por parte). Antes só o maior era usado.
- Detecção de CRS conservadora: além da magnitude, uma extensão acima de
  2° em qualquer eixo marca as coordenadas como projectadas — um polígono
  em metros locais (0–5000) passava por WGS84 e caía no golfo da Guiné. O
  membro `crs` do GeoJSON é aplicado quando declara um EPSG da lista e
  serve de pista quando declara outro.

### Incerteza e verificações
- Incerteza propagada (ponto 9 do plano): GSD, pegada e sobreposições
  apresentados como intervalos [pior, melhor] a partir do erro de
  posicionamento da aeronave (GNSS ou RTK, caixa nova no painel do drone,
  guardada no projecto) e do relevo dentro da área (ou da tolerância do
  seguimento). O painel de métricas mostra o GSD com o intervalo e a
  sobreposição real no pior caso; o preflight avisa abaixo de 60/50 %.
- Arrastamento por movimento a 1/1000 e 1/500 s, em cm e em píxeis; aviso
  acima de 1 px a 1/500 s.
- Verificação da rota exportada segmento a segmento: waypoints repetidos
  bloqueiam; taxa de subida acima da aeronave e segmentos acima de 5 km
  avisam.
- Relatório com bloco de reprodutibilidade: versão da aplicação, SHA-256
  do ficheiro de projecto, posicionamento e intervalos, arrastamento,
  datum do relevo e resultado do preflight.

### Terreno
- Cache persistente dos tiles de relevo (Cache API): as áreas já vistas
  carregam sem rede, o painel indica quantos tiles vieram da cache e, sem
  ligação, a mensagem de erro diz que só essas áreas estão disponíveis.
  Sem Cache API ou com a quota cheia, o fetch simples serve na mesma.
- Datum vertical declarado por fonte: o Terrarium como ortométrico EGM96
  assumido; um MDT local pelas GeoKeys verticais (EGM96, EGM2008, MSL,
  Cascais, EVRF; unidade em metros, pés ou pés US, convertida na leitura —
  um MDT em pés lia-se como metros). Um GeoTIFF geográfico 3D (EPSG:4979/
  4937) fica marcado como alturas elipsoidais, com aviso no painel e no
  preflight. `docs/METODOS.md` §12 descreve o que cancela e o que não.

### Documentação
- `docs/METODOS.md`: métodos do planeador — fórmulas tal como estão
  implementadas, constantes e tolerâncias, hipóteses, datums verticais tal
  como são tratados, o que não é modelado, calibração prevista e
  referências. Dezassete secções, uma por módulo do motor.

### Validação de campo
- Protocolo de validação (`docs/VALIDACAO.md`): quatro missões de
  referência com ficheiro de projecto e previsão do planeador
  (`docs/validacao/missoes/`, `tools/missoes-referencia.mjs`),
  procedimento por missão, critérios de aceitação por grandeza
  (`tools/lib/criterios.mjs`), matriz de compatibilidade Pilot 2 /
  firmware e round-trip semântico. `tools/relatorio-validacao.mjs` avalia
  os resultados e escreve o relatório; `tools/ensaio-seco.mjs` prova a
  cadeia com voos sintéticos (`docs/validacao/ensaio-seco.md`). Os
  resultados reais ficam para Setembro.
- Ferramenta planeado-vs-medido (`tools/planeado-vs-medido.mjs`): a partir
  do ficheiro de projecto e das fotos (EXIF/XMP ou CSV do exiftool), da
  nuvem LAS (com o CRS do ficheiro) e do registo de voo, mede altura AGL,
  GSD, intervalo e sobreposição frontal, espaçamento e sobreposição lateral
  (faixas detectadas pelo rumo dos passos), fotos dentro da área, duração,
  densidade de pontos global e mínima por célula, velocidade e distância à
  base, e escreve o relatório planeado / medido / desvio em Markdown e JSON.
  Leitor de LAS 1.2–1.4 sem dependências; seis testes com voos sintéticos
  gerados do próprio plano (um igual ao plano, outro desviado).

### Manutenção
- Prettier como formatador único (`npm run format`, `format:check` no CI),
  com uma passagem única de formatação sem alteração de comportamento;
  `CONTRIBUTING.md` com o ciclo de desenvolvimento, as camadas de teste,
  as convenções e o processo de release.
- A release passa a publicar, além do zip da build, o SBOM CycloneDX das
  dependências de produção (gerado pelo npm a partir do lockfile) e uma
  atestação de proveniência SLSA dos dois ficheiros, verificável com
  `gh attestation verify`.
- Primeiro corte do motor fora do `App.jsx`: o reagrupamento por blocos do
  terrain follow (`src/mission/terrainFollow.js`) e a montagem da exportação
  de área — nome com variantes, intervalos de disparo, marcador do gimbal
  nadir, blocos (`src/mission/areaExport.js`) — passam a funções puras com
  testes próprios. Comportamento inalterado (goldens e E2E verdes).
- Segundo corte: os parâmetros de exportação da fachada, da órbita, do
  corredor e dos pontos de inspecção (`src/mission/exportParams.js`), testados
  a partir de planos reais contra a fronteira de validação.
- Terceiro corte: a divisão em blocos (`src/mission/blocks.js`) e o ficheiro
  de projecto — serialização, leitura e migração v1 → v2
  (`src/mission/project.js`) — com testes de ida e volta e de lixo.
- Quarto corte: o plano de área com células alinhadas
  (`src/mission/areaPlan.js`).
- Hooks por modo em `src/hooks/`: `useCorridorMission`, `useOrbitMission`,
  `useFaceMission`, `useInspection`, `useTerrain` e, para a área,
  `useAreaGeometry` (anel, âncora, grelha, mosaico, histórico Ctrl+Z,
  importação de ficheiros) e `useAreaMission` (plano, blocos, GCPs, alturas
  do terrain follow, exportações) — estado, planos, pré-visualizações,
  desenho no mapa e exportação de cada modo, fora do `App.jsx`, que passou
  de 2219 para 1023 linhas e ficou como raiz de composição (hardware,
  parâmetros de voo, resumo e layout). A persistência do projecto (autosave
  com debounce, hidratação no arranque, guardar e abrir ficheiro) está em
  `useProject`; o App só distribui o projecto normalizado pelo estado.
- Cenário E2E do projecto: autosave em localStorage, recarregar a página,
  guardar em ficheiro e abrir com o estado limpo (36 asserções E2E no total).
- Esquema JSON (draft 2020-12) do ficheiro de projecto v2, publicado com a
  aplicação em `schema/project-v2.schema.json` e referenciado pelo campo
  `$schema` de cada ficheiro guardado. Os testes validam contra ele o estado
  por omissão, cada preset e um projecto completo, e recusam lixo; o E2E
  valida o ficheiro que a aplicação realmente escreve. Os valores por
  omissão do estado guardado passam a viver em `src/mission/defaults.js`.
- Verificação de tipos sem TypeScript no código: `npm run typecheck` corre
  `tsc --checkJs` sobre os tipos JSDoc de `src/utils/`, `src/mission/`,
  `src/data/` e `src/hooks/` (sem emitir ficheiros) e faz parte do CI. Os
  tipos das polilinhas marcadas do corredor, dos blocos e das opções de
  agregação ficaram explicitos.
- E2E com o corredor, a fachada e a órbita desenhados no mapa por cliques,
  como o operador faz.

## 1.0.1 — 2026-09-01

Sem alterações funcionais. Primeira versão arquivada no Zenodo.

- Metadados de citação: `.zenodo.json`, `CITATION.cff` e os campos
  `description`, `license`, `author`, `repository` e `homepage` do
  `package.json`.
- Workflow de release: publica a partir do push a `main` quando a etiqueta
  da versão ainda não existe; aceita também etiqueta ou disparo manual.

## 1.0.0 — 2026-09-01

Primeira versão estável. Aplicação 100% no browser, sem servidor nem chaves,
publicada em https://pedrommgoncalves.github.io/dji-mission-planner/.

### Modos de missão
- **Área**: grelha fotogramétrica ou LiDAR por sobreposição/espaçamento,
  polígonos côncavos, dupla grelha (crosshatch) com passagem nadir extra,
  fiada de amarração, overshoot, rectângulo por ponto central, buffer.
- **Corredor**: passagens paralelas a um eixo (estradas, condutas, linhas de
  água, linhas eléctricas) com juntas redondas e critério geométrico
  anti-dobra; recusa explícita em vez de cobertura silenciosamente menor.
- **Fachada**: passagens horizontais empilhadas a distância constante, rumo
  fixo, folga verificada contra MDT local.
- **Órbita**: níveis múltiplos em torno de um ponto, voo curvo contínuo.
- **Pontos de inspecção**: rumo e pitch por ponto, ordenação.

### Terreno
- MDT global (Terrarium, ~30 m) descarregado automaticamente; MDT LiDAR da
  DGT (GeoTIFF, multi-GB) lido por janela.
- Terrain follow por densificação + Douglas-Peucker vertical, nas linhas de
  voo **e nas ligações entre elas**; vista 3D e perfil de elevação;
  sugestões de orientação e gimbal em encostas.

### Planeamento e exportação
- Perfis de aeronave e payload (câmara e LiDAR, com densidade de pontos),
  GSD, footprint, aviso de obturador, tempo e baterias.
- Divisão em blocos por faixas, bateria ou mosaico; resumo do projecto.
- GCPs, relatório de missão, checklist de campo, projectos com autosave,
  PT/EN.
- Importação de KML, GeoJSON, Shapefile e KMZ WPML (com escolha de CRS);
  exportação KML simples e DJI WPML (KMZ) para o Pilot 2, um KMZ por bloco.
- Disparo por distância ou tempo suspenso nas ligações longas; disparo por
  waypoint em alternativa.

### Fiabilidade
- 625 asserções em duas suites (lógica pura e fronteira de ficheiros),
  ficheiros de referência para os cinco tipos de missão, validação de
  tipos e intervalos na fronteira de exportação, XML bem formado garantido.
- Três rondas de auditoria adversarial com refutação independente; todos os
  defeitos confirmados corrigidos e reproduzidos antes/depois (ver
  `docs/revisao-relatorio.md`).
- CI (lint, testes, build, orçamento de bundle, auditoria de dependências),
  CodeQL, Dependabot, acções fixadas ao SHA, deploy bloqueado por falha.

### Validação pendente
- A matriz drone/payload/firmware/Pilot 2 e o comportamento em voo dos KMZ
  (incluindo os grupos de disparo por intervalo e as ligações com terrain
  follow) ficam para ensaio em hardware — ver `docs/QA_MANUAL.md`.
