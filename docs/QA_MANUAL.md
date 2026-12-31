# Protocolo de QA manual (≈50 min por release, sem o campo)

As suites automáticas (`npm test`, correm também no CI) cobrem a matemática, o
WPML e a fronteira de leitura de ficheiros; **não** cobrem a integração de
interface. Este protocolo verifica no browser o que as suites não veem. Correr uma vez por tag de release, contra a
app publicada (<https://pedrommgoncalves.github.io/dji-mission-planner/>),
de preferência num browser sem estado (janela privada) e depois uma segunda
passagem rápida com o estado normal (migração de projectos antigos).

Cada item: **acção → resultado esperado → ☐**. Qualquer desvio: abrir issue
com screenshot e os passos.

O painel da área é uma coluna de sete cartões numerados (1 Missão, 2 Área e
relevo, 3 Parâmetros de voo, 4 Divisão em voos, 5 Bases e segurança, 6
Extras, 7 Resumo e exportar), que abrem e fecham no título, um de cada vez
(fechados, o essencial numa linha; o que se deixou aberto, ou nenhum, fica
lembrado neste aparelho); o que não está no cartão está na gaveta dele, no
botão do fim do cartão, que diz o que ela tem (p. ex. **Linhas de voo,
disparo e câmara ›**). Os passos abaixo dizem em que cartão (e se na
gaveta).

## 1. Área em U — rota côncava-segura (~2 min)

- ☐ Desenhar um U (braços verticais largos, base em baixo; ~600×600 m) com
  **Polígono**, na barra sobre o mapa; direcção das linhas a **90°** (E-O).
  **Esperado:** na pré-visualização, nenhuma ligação entre linhas atravessa o
  vão do U — as pernas entre strips seguem pela base.
- ☐ Carregar em **Óptima**.
  **Esperado:** a direcção salta para ~0° (N-S), o nº de linhas desce
  (comparar «Linhas» nas métricas antes/depois) e a distância total baixa.
- ☐ Voltar a 90° e comparar "Distância total".
  **Esperado:** maior do que na direcção óptima.

## 2. Dupla grelha + terrain follow (~2 min)

- ☐ Área retangular ~500×300 m em terreno com relevo; preset
  **Modelo 3D · Dupla grelha** (cartão 1, **Tipo de levantamento**); esperar a descarga automática do relevo;
  activar **terrain follow**.
  **Esperado:** duas famílias de linhas perpendiculares; o GSD das métricas passa a
  **"GSD (centro da imagem)"** (gimbal −60°) com valor ~15% pior do que a
  −90°; o resultado do terreno indica waypoints densificados.
- ☐ Abrir o **perfil de elevação**.
  **Esperado:** a linha de voo acompanha o terreno dentro da tolerância; sem
  buracos inesperados.
- ☐ Desenhar a área em **U** (com uma concavidade) sobre uma encosta, com a
  dupla grelha e o terrain follow activos, e abrir a **vista 3D**.
  **Esperado:** as ligações entre linhas e entre as duas grelhas — os troços
  rectos que atravessam a concavidade — sobem sobre o relevo tal como as
  linhas; nenhum troço corta uma encosta.
- ☐ Exportar o KMZ dessa área em U e abri-lo no Pilot 2.
  **Esperado:** vários grupos de disparo (um por troço contíguo de linhas);
  nas ligações longas — através da concavidade e entre as duas grelhas — a
  câmara não dispara. Nas viragens normais continua a disparar.
- ☐ Importar um GeoJSON/KML com **dois polígonos**.
  **Esperado:** usa-se o maior e aparece o aviso âmbar "1 polígono a mais…
  ignorado"; com um MDT local carregado, a nota do terreno diz **"Fonte: MDT
  local <ficheiro>"** (cartão 2) e não Terrarium.
- ☐ Exportar WPML e abrir o KMZ (unzip) num editor.
  **Esperado:** `waylines.wpml` com `executeHeight` variável por waypoint e
  grupo de `gimbalRotate` a −60.

## 3. Round-trip de KMZ (~1.5 min)

- ☐ Exportar o WPML da missão do item 2; **Importar área** com esse mesmo
  `.kmz`.
  **Esperado:** a área é reconstruída sobre a original (contorno aproximado),
  nome/altitude/velocidade recuperados; sem erro na consola.

## 4. Blocos e bateria por combinação (~1.5 min)

- ☐ M300 RTK + payload **YellowScan Mapper+**; cartão 4 (Divisão), em qualquer
  divisão. **Esperado:** «Tipo de bateria» na TB60 com 25 min úteis e
  «Tempo útil» a 25 (os valores da Configuração para o M300); mudar
  para a TB65 dá 28 min; escrever 20 no tempo útil mostra «Repor (28)»; o
  cartão de métricas e o preflight passam a comparar com 20 min.
- ☐ Trocar o payload para P1. **Esperado:** o tempo útil continua o da
  bateria escolhida (a bateria é da aeronave, não do payload); o acerto à mão
  fica no projecto.
- ☐ No M400, com a P1 a 85/75 %, trocar para a L3 e voltar à P1. **Esperado:** 70/50 % com a L3 e
  85/75 % de volta; o que se escrever com a L3 também volta com ela. O M300 com o Mapper+ segue a
  mesma regra, e entre a L3 e o Mapper+ nada muda.
- ☐ L3 no M400 com «Calibração do IMU na rota» ligada, dividida em voos. **Esperado:** no mapa e
  em 3D, cada voo tem um ponto com um círculo de 30 m a tracejado no início e outro no fim, com o
  nome («IMU · A-1 · início»); numa linha com mais de 225 s há também um a meio. No mapa, o nome
  que tapasse linhas ou rótulos só aparece ao passar ou tocar no ponto.
  Desligada, não há nenhum.
- ☐ L3 no M400, a 80 m: escolher 80 % nas fotografias. **Esperado:** a velocidade passa a 6,7 m/s no
  cartão 3; a 70 %, a 10 m/s.
- ☐ L3 no M400, a 80 m: escrever 12 m/s no cartão 3. **Esperado:** a sobreposição das fotografias passa a 63 %
  no cartão da missão, e o cartão 3 di-lo também.
- ☐ L3 a 80 %, trocar para a P1, escrever 10 m/s e voltar à L3. **Esperado:** aviso no cartão da missão e no
  preflight, com «Reduzir a velocidade para 6.7 m/s», que o tira.
- ☐ Payload «Personalizado», «Mais opções da aeronave»: só câmara, sem LiDAR. **Esperado:** um
  projecto antigo com ele como LiDAR mostra a escolha e o FOV do feixe.
- ☐ Ainda com Mapper+: subir a altitude acima de 100 m.
  **Esperado:** aviso âmbar do tecto operacional (100 m AGL) no cartão 3 e no
  preflight. O cartão de métricas mostra **Densidade LiDAR** em vez de GSD.
- ☐ Com um LiDAR, uma área com relevo e «Seguir o terreno» desligado, baixar a
  altura até a rota passar perto do terreno. **Esperado:** primeiro o aviso da
  sobreposição lateral no pior ponto, depois o bloqueio do chão por varrer, com
  «Seguir o terreno» e «Reduzir o espaçamento para N m (…)». O botão tira o item, o
  número de voos fica o do botão, e o Ctrl+Z repõe.
- ☐ Com a L3 a 100 m, uma tira de cerca de 400 × 30 m a 45° das linhas e 20 % de sobreposição lateral.
  **Esperado:** bloqueio com os hectares e a percentagem por varrer no limite da área; o botão («Linhas a
  N° (…)», uma margem ou menos espaçamento) tira-o, e o Ctrl+Z repõe. Uma área grande a 50 % não avisa.
- ☐ L3 numa área de 900 × 134 m, 80 m, 10 m/s e 50 %, varrimento linear. **Esperado:** cerca de 391 pts/m²
  de média e 209 de mínima, iguais no cartão, nas métricas e no relatório.
- ☐ Altura 33.3 m e velocidade 7.25 m/s. **Esperado:** os mesmos valores no cartão, no preflight, no
  relatório, na ficha de campo, na checklist e no KMZ; com 33 m e 7 m/s, sem casas decimais.
- ☐ Geofísica, área de 2000 × 1500 m com linhas a 0°, «Bateria»: fichas de campo. **Esperado:** «linhas a
  0°/180°» em todos os voos, também nos que têm linhas de controlo mais compridas.
- ☐ Divisão «Bateria» com prolongamento 30 m, linha transversal de amarração e margem 10 %.
  **Esperado:** blocos mais pequenos do que sem esses extras (com o lado
  limitado pela bateria e não pelo tecto de 500 m); cada bloco cabe no tempo
  útil (cartão 7, «Voo mais longo / tempo útil» sem vermelho); por baixo da
  margem, «= N m para cada lado de cada bloco (10 % do lado de L m ÷ 2):
  dois blocos vizinhos voam 2N m em comum», com N = 5 % de L e não da área
  inteira; no mapa, onde dois blocos vizinhos voam a mesma linha (a margem e
  o prolongamento), uma só linha às riscas nas cores dos dois, com a
  espessura das outras e cortes a 45°, e a linha cheia de cada bloco acaba
  onde ela começa; a legenda das linhas diz «às riscas onde dois blocos voam
  a mesma linha».
- ☐ Cartão 4, **Outra** sem escolher nada; depois **Linhas inteiras**; guardar e reabrir.
  **Esperado:** abrir a lista não muda os voos; escolhida, o botão diz «Outra:
  Linhas», e o projecto reabre assim. Bateria, tempo útil e avisos sempre à vista.
- ☐ Cartão 4, abrir **Comparar divisões**; **Usar** noutra divisão; Ctrl+Z.
  **Esperado:** os voos da tabela são os que a divisão dá ao escolhê-la, nenhum
  abaixo do mínimo (salvo com voos acima do tempo útil, a âmbar); Ctrl+Z repõe a
  divisão de antes; mudar um parâmetro apaga a tabela.
- ☐ Configuração, **Conjuntos na equipa** 3 e **Recarregados por dia** 2, numa
  área de mais de 5 voos.
  **Esperado:** os dias no cartão 4, um título por dia na **Operação do dia** e a
  caixa «Dias» no relatório; com um dos campos vazio não se fala em dias.
- ☐ Checklist (com Mapper+ activo).
  **Esperado:** grupos **LiDAR** no pré-campo e no durante; com um perfil de
  câmara os grupos desaparecem e as contagens de progresso ajustam. As manobras de calibração, antes
  e depois das linhas, descrevem o U da YellowScan e dizem que não vai no KMZ.

## 5. Presets e projectos antigos (~1.5 min)

- ☐ Na janela com estado antigo (pré-round-1): abrir a app.
  **Esperado:** o projecto carrega sem erro; o drone seleccionado migra para o
  par aeronave+payload equivalente; a divisão é a de agora. Com blocos
  desligados ou bases à mão no projecto antigo, o cartão 1 diz que não
  passaram e pede para os escolher outra vez; a nota fica até «Entendido»,
  também depois de recarregar.
- ☐ Editar um ficheiro de projecto e pôr `"tileSize": -250` em `split`; abri-lo.
  **Esperado:** o cartão 1 lista `split.tileSize: -250 → 250`; o projecto
  guardado a seguir já não traz o valor inválido.
- ☐ Guardar projecto (JSON), limpar tudo, reabrir o ficheiro.
  **Esperado:** área, hardware, parâmetros, blocos e afinações (FOV de
  trabalho, bateria por combinação) restaurados.

## 6. Modo face (~2.5 min)

- ☐ Barra dos modos → **Face**; na secção 2 «Pé da face», **Desenhar**;
  clicar um L no mapa (dois troços perpendiculares, ~300 m cada); Concluir
  (ou duplo clique).
  **Esperado:** baseline laranja; linha afastada tracejada ao standoff do
  lado escolhido; traços amarelos de rumo perpendiculares a cada troço,
  a rodarem na esquina; na secção 3 «Parâmetros da face», a caixa azul com
  as passagens, o passo vertical e o GSD; o tempo no resumo (secção 6).
- ☐ Percorrer as seis secções do painel.
  **Esperado:** só uma aberta de cada vez; fechada, cada uma diz o
  essencial numa linha e o estado (✓, avisos, bloqueios); no resumo, o
  botão **Exportar para o Pilot 2 (1 voo)** é o do cabeçalho (o mesmo nome, a
  mesma dica, o mesmo estado), «Ver» abre a lista do preflight e «O que vai
  no KMZ» diz o que o ficheiro leva.
- ☐ Trocar o **Lado do voo** (secção 2).
  **Esperado:** a linha afastada salta para o outro lado da baseline e os
  rumos invertem.
- ☐ Baixar o **Afastamento** para 5 m (o mínimo) e ler a secção 3.
  **Esperado:** passo vertical POSITIVO e aviso âmbar da altura mínima de segurança
  com a faixa por cobrir no pé da face; as alturas das passagens sobem
  sempre, nenhuma abaixo dos 5 m. Repor o afastamento a 25 m faz o aviso
  desaparecer.
- ☐ Sem GeoTIFF local carregado, observar os avisos.
  **Esperado:** aviso âmbar «Afastamento não verificado contra o terreno»
  (os tiles globais nunca validam uma face), com a ligação «Importar um
  GeoTIFF em Área e relevo», que abre o separador Área.
- ☐ Importar um GeoTIFF local (separador Área, «Área e relevo») que cubra a face —
  idealmente o DSM sintético de rampa dos testes de campo.
  **Esperado:** o aviso muda para folga verificada (verde) ou para a lista
  vermelha de passagens em conflito; subir o standoff limpa a lista.
- ☐ No resumo, exportar e abrir o KMZ.
  **Esperado:** nome `<missao>_face_p1-N.kmz`, o que o resumo diz em «Sai
  como»; `waylines.wpml` com `smoothTransition` e um `takePhoto` em cada
  waypoint.
- ☐ Guardar o projecto, limpar tudo, reabrir.
  **Esperado:** baseline, parâmetros e modo activo restaurados.

## 7. Modo órbita (~2 min)

- ☐ Barra dos modos → **Órbita**; na secção 2, **Marcar POI** e clicar no
  alvo; na secção 3 «Geometria da órbita», raio 60 m, 3 níveis.
  **Esperado:** anel tracejado ao raio, traços de rumo a apontarem ao POI,
  marcador arrastável; por baixo da geometria, os anéis vistos de lado com
  os pontos por volta e o gimbal por nível (mais inclinado nos níveis
  altos).
- ☐ Ajustar o **GSD pretendido no alvo**.
  **Esperado:** o raio recalcula-se em conformidade.
- ☐ No resumo (secção 6), **Exportar para o Pilot 2 (1 voo)** (a missão
  única); reimportar o KMZ no modo Área.
  **Esperado:** `<missao>_orbit_nN.kmz` com
  `toPointAndPassWithContinuityCurvature` em todos os waypoints; o
  reimport reconstrói um contorno em redor do círculo sem erro.
- ☐ **Exportar um KMZ por nível (ZIP)**, por baixo do botão principal.
  **Esperado:** ZIP com N ficheiros `_b01..bNN`, um nível cada, alturas
  crescentes; em vídeo o botão fica inactivo e diz porquê.

## 8. Modo corredor (~2 min)

- ☐ Barra dos modos → **Corredor**; na secção 2 «Eixo e largura»,
  **Desenhar o eixo**; clicar um eixo com uma curva larga (3–4 vértices,
  ~500 m); Concluir (ou duplo clique).
  **Esperado:** eixo desenhado, faixa ilustrativa da largura pedida e as
  passagens paralelas; por baixo da meia-largura, a caixa azul com o número
  de passagens e o espaçamento; na secção 3 «Parâmetros de voo», «As do
  separador Área (Parâmetros de voo): … acima da descolagem · sobreposição
  …/… %»; os waypoints e o tempo no resumo (secção 7).
- ☐ Aumentar a **meia-largura** de 60 para 120 m.
  **Esperado:** o número de passagens cresce **uma de cada vez**, nunca aos
  saltos, e a faixa alarga em conformidade.
- ☐ Desenhar um eixo com uma curva APERTADA (raio menor do que a
  meia-largura) e ler o painel e o preflight.
  **Esperado:** aviso de passagens sem cobertura, com a contagem, no painel e
  na lista do preflight; nenhuma passagem desenha um laço sobre si própria.
- ☐ Trocar o **Disparo** entre «Por distância» e «Por waypoint».
  **Esperado:** por waypoint, a contagem de waypoints sobe e a de fotos
  iguala-a; por distância, volta aos extremos das passagens.
- ☐ Com **Seguir o terreno** ligado (vem assim numa missão nova; secção 4 «Relevo») sobre relevo carregado.
  **Esperado:** as alturas de cada waypoint seguem o relevo (painel «waypoints
  com altura própria»), o KMZ sai com `-tf` no nome e a folga ao solo mantém-se
  em toda a rota; sem relevo a cobrir o eixo o preflight bloqueia.
- ☐ Exportar WPML e abrir o KMZ.
  **Esperado:** `waylines.wpml` analisa, gimbal a −90 em todos os waypoints
  (o corredor é apenas nadir) e nenhum valor não-finito nas coordenadas.
- ☐ Na secção 5 «Voos e bases», **Divisão em voos: Nenhuma**.
  **Esperado:** o corredor é um só voo, com a barra contra o tempo útil; o
  preflight avisa quando passa o tempo útil (com o trânsito da base, se
  marcada).
- ☐ Guardar o projecto, limpar tudo, reabrir.
  **Esperado:** eixo, meia-largura, modo de disparo e seguir terreno
  restaurados.

## 9. Pontos de inspecção — ordem e persistência (~1.5 min)

- ☐ Modo Área → cartão 6 **Extras** → **Pontos de inspecção ›** → **Marcar pontos de
  inspecção** e 4 pontos no mapa; renomear dois; arrastar o cartão do 4.º
  para a 2.ª posição; carregar em Sugerir ordem.
  **Esperado:** o arrasto reordena (números do mapa acompanham); a sugestão
  reordena por proximidade a partir da base.
- ☐ Guardar projecto → limpar → reabrir → exportar KMZ.
  **Esperado:** etiquetas e ordem sobrevivem ao ciclo gravar/abrir e a
  ordem do KMZ (`_inspect_nN.kmz`) segue a lista.

## 10. Disparo por waypoint (~1.5 min)

- ☐ Perfil de câmara (M3E); área rectangular ~100 × 60 m; no cartão 3,
  **Passagens, câmara e disparo ›**: prolongamento 10 m e **Disparo
  por: Waypoint**.
  **Esperado:** a opção só existe com câmara (desaparece com o Mapper+); o
  mapa mostra waypoints intermédios em cada linha, nenhum nos troços de
  overshoot; o cartão **Fotos** passa a contar waypoints com foto (sem o
  valor entre parênteses) e **Waypoints** sobe em conformidade.
- ☐ Exportar WPML e abrir `waylines.wpml`.
  **Esperado:** um `actionGroup` com `takePhoto` por waypoint intermédio
  (`reachPoint`), sem `multipleDistance`/`multipleTiming`; os extremos de
  overshoot não têm grupo de foto.
- ☐ Activar **Seguir o terreno** com o disparo por waypoint (com relevo
  carregado a cobrir a área).
  **Esperado:** sem erro nem bloqueio; **Waypoints** sobe (pontos de foto
  mais as amostras do relevo); o WPML exportado continua a ter um
  `takePhoto` por ponto de foto, agora com alturas que acompanham o relevo;
  na vista 3D as fotos aparecem sobre a rota.
- ☐ Abrir um projecto gravado antes desta versão.
  **Esperado:** carrega em **Distância** (nada muda no plano nem na exportação).
- ☐ Em **Distância**, exportar WPML e abrir `waylines.wpml`.
  **Esperado:** cada `actionGroup` de disparo com `multipleDistance`,
  `actionGroupMode` **`sequence`** e `actionId` 0; nunca `parallel`.
- ☐ **No campo** (M4T, e depois M300 RTK + P1): grelha pequena de 3–4
  linhas em **Distância**, intervalo ≥ 20 m. Importar no Pilot 2, abrir a
  rota e confirmar que a acção de disparo por distância aparece no
  waypoint 0; voar e contar as fotos.
  **Esperado:** fotos ao longo de cada linha, `floor(len/intervalo) + 1`
  por linha (± 1), e não só nos cantos (foi o sintoma do M4T em Outubro de
  2026, com os grupos em `parallel`). Registar Pilot 2, firmware e o
  resultado na matriz do `docs/VALIDACAO.md`.

## 11. Verificação em tablet (~2 min)

A app é usada em campo: numa janela de **1024 × 768** e noutra de **834 ×
1112** (DevTools ou tablet real):

- ☐ O cabeçalho numa só linha, com botões de 44 px: o ícone da aplicação, o
  projecto, as vistas (só os ícones; a 834 px passam para o menu), o
  preflight, o botão de exportar com o nome de sempre e o menu **⋮**.
  **Esperado:** no **⋮**, Configuração, Ajuda e Português/English (a
  língua em uso marcada); nada sai do ecrã nem obriga a deslizar para o
  lado.
- ☐ Recolher o painel no botão ao lado do nome do modo, e voltar a abri-lo
  no **Painel**, no fundo da barra dos modos.
  **Esperado:** o mapa fica com a largura toda (e volta), sem faixas
  cinzentas nem cliques desviados; escolher um modo na barra mostra o
  painel; as métricas começam recolhidas num botão.
- ☐ A barra dos modos (à esquerda do painel) e os cinco painéis
  (Área/Face/Órbita/Corredor/Circular) são usáveis sem sobreposições; os
  campos numéricos aceitam toque; as listas fazem scroll dentro do painel.
- ☐ Abrir a gaveta de um cartão (o botão do fim dele, p. ex. **Linhas de
  voo, disparo e câmara ›**).
  **Esperado:** a gaveta abre ao lado do painel, por cima do mapa, sem sair
  do ecrã; os botões das gavetas têm 44 px de altura, e os títulos dos
  cartões mais; o ✕ e o Escape fecham.
- ☐ No modo inspecção, reordenar com as **setas** (o arrastar HTML5 não
  dispara em ecrã táctil — comportamento esperado).
- ☐ O resumo do projecto (2+ planos), por cima das métricas, e o cartão
  das métricas não tapam a barra de desenho nem o zoom; a 1024 × 768 o
  cartão desce para baixo da barra e, sem escolha gravada, começa
  recolhido; aberto, pára acima da atribuição do mapa (canto de baixo).

## 12. Não há missão sem relevo (~1.5 min)

- ☐ Desenhar uma área nova e concluir.
  **Esperado:** o relevo começa logo a descarregar (sem esperar); a
  pastilha do preflight mostra «A descarregar o relevo» e o KMZ fica
  desactivado até terminar.
- ☐ Com a rede desligada (DevTools → Offline) numa zona nunca vista,
  desenhar uma área.
  **Esperado:** bloqueio «a descarga falhou», com o botão **Descarregar
  relevo global** no próprio item. Voltar a ligar a rede: o relevo chega
  sozinho (nova tentativa) ou com o botão, e o bloqueio desaparece.
- ☐ Importar um MDT da DGT que cubra só a área e desenhar um corredor que
  saia dele.
  **Esperado:** o MDT importado não é substituído; no separador Corredor o
  preflight diz que o MDT importado não cobre a rota e oferece o relevo
  global.

## 13. Várias bases e exportação por base (~3 min + campo)

- ☐ M300 RTK, área de alguns km², divisão por **Bateria**, relevo carregado.
  Marcar **duas bases** (A e B) nos dois extremos e **Propor bases**.
  **Esperado:** cada bloco com uma base; voos numerados A-1, A-2, B-3...;
  na lista, a zona e «voo entre 0 e +X m acima do planeado» de cada base.
- ☐ Com relevo, uma só base atrás de uma crista e voos com aviso de visão ou de
  rádio: **Propor bases**.
  **Esperado:** esses voos passam para uma base que os vê melhor; a base marcada não
  se mexe; se algum continuar com aviso, o resumo da proposta di-lo.
- ☐ Sem **máximo de voos por base**, numa área de ~150 ha sem bases: **Propor bases** e arrastar
  uma delas para o lado.
  **Esperado:** cada voo tem a cor da base mais perto dele, antes e depois de arrastar; voos
  seguidos da mesma base têm traços diferentes; os rótulos não ficam por baixo dos vértices
  nem das bases.
- ☐ Atribuir um voo à mão a outra base; no cartão 5, **Atribuir voos à base mais próxima**.
  **Esperado:** o voo está na lista dos atribuídos; depois do botão volta à base mais perto e a
  lista desaparece; **Ctrl+Z** repõe-na.
- ☐ No cartão 7 **Resumo e exportar**, em **Exportar voos**, dois pares:
  KMZ e KML, cada um com «todos» e «por base». **Voos por base (KMZ, ZIP)**.
  **Esperado:** `<missão>_area[-variantes]_voos-por-base.zip` com uma pasta
  por base (`base-A/`, `base-B/`…), cada uma com os seus voos pela ordem de
  voo (`..._B-3.kmz`, `..._B-4.kmz`, com zeros a partir de 10 voos); **Todos
  os voos (KMZ, ZIP)** dá `..._voos.zip` com todos soltos; **Um voo (KMZ)**
  com B-3 dá `..._B-3.kmz`; o botão de exportar do cabeçalho diz quantos
  voos saem (**Exportar para o Pilot 2 (8 voos)**) e descarrega o ZIP por base, com a dica a dizê-lo; o botão do fim do cartão
  7 é a parte principal desse botão, com o mesmo nome, a mesma dica e o
  mesmo ficheiro; **Exportar KML da área (ZIP)**, no fim do cartão 7, dá o
  mesmo `..._kml-por-base.zip` que **Blocos por base (KML, ZIP)** (sem
  bases, o `..._kml.zip` de **Todos os blocos (KML, ZIP)**), com a dica a
  dizê-lo; a seta do botão do cabeçalho abre **Exportar KML da área (ZIP)**,
  o mesmo, **Polígono da área (KML)**, só o polígono da área
  (`<missão>.kml`), e as de **Exportar voos** (menos **Um voo**), com os
  nomes, as dicas e os ficheiros do cartão 7. Com um bloqueio no preflight
  ficam os KMZ desactivados (os KML não), no cartão e no menu.
- ☐ **Bases e blocos (KML)** aberto no Google Earth (ou no telemóvel).
  **Esperado:** pontos «Base A» e «Base B» com a ficha ao clicar, círculos
  das zonas, contornos dos blocos com o rótulo do voo.
- ☐ **Blocos por base (KML, ZIP)**; abrir o ZIP.
  **Esperado:** `<missão>_area[-variantes]_kml-por-base.zip` com `base-A/`,
  `base-B/`…, cada uma com um KML por voo (`<missão>_poligono_B-3.kml`,
  pela ordem de voo) e `mapa/<missão>_mapa_base-B.kml`; **Todos os blocos
  (KML, ZIP)** dá `..._kml.zip` com os mesmos KML de bloco soltos, sem
  `mapa/`; cada KML de bloco abre no Google Earth como um só polígono com o
  nome do ficheiro. Sem bases (divisão sem bases marcadas) há só os dois
  «todos», KMZ e KML. **No
  Pilot 2** (M3E/M4T e M300 com P1): importar um KML de bloco como área
  de uma missão de mapeamento e ver o nome mostrado e o polígono; o mesmo
  com o **KML da área** de uma área com um buraco (sai sem ele) e, como
  controlo, com um KML de um polígono com `innerBoundaryIs`: registar se o
  Pilot 2 o recusa, o importa sem o buraco ou o preserva; registar
  em `docs/VALIDACAO.md`.
- ☐ **Espaço aéreo** (o escudo no cabeçalho), no computador e no telemóvel: procurar um sítio que conheça,
  tocar no mapa e comparar com `dnt.anac.pt`; abrir o e-mail de uma capitania.
  **Esperado:** as mesmas zonas que a ANAC mostra nesse ponto, com o que se tem de pedir e a quem; a hora da cópia no
  fundo do painel. Em «Descarregar» e «Abrir ficheiro», as zonas passam a ter a hora do ficheiro. Com a rede desligada e a página recarregada, diz que é a última cópia lida.
- ☐ **Checklist de campo** e **Relatório**, e imprimir.
  **Esperado:** uma ficha por base: coordenadas (6 casas) que abrem nos
  mapas, zona (reduzida e porquê), cota de referência, voos com tempo
  (trânsito incluído) e o nome do KMZ, conjuntos de baterias contra os da
  equipa, distância VLOS; cada base inteira numa página. Na checklist,
  **Fichas por base** tem um cartão por base (zona, RTH, tempo): abrir um
  mostra a folha A4 da base, com o aviso da zona reduzida, a régua da zona,
  os críticos da descolagem e o registo do voo; **Imprimir esta ficha** dá
  uma página, **Imprimir as N fichas** uma página por base; Esc volta à
  checklist. Uma base com muitos voos (p. ex. 20, com a distância VLOS da
  Configuração a 2500 m e relevo plano) sai em várias páginas, sem blocos
  cortados, com a tabela dos voos partida entre linhas e «página 2 de 3»
  no rodapé e na linha de continuação.
- ☐ **Operação do dia**, no botão por baixo das métricas; **Marcar feito**
  no voo seguinte, desmarcar um voo na caixa da linha, **Ver no mapa**
  noutro voo; depois abrir a checklist e voltar.
  **Esperado:** o painel à direita do mapa, com as métricas e o painel de
  parâmetros recolhidos (Esc ou ✕ fecham, e voltam); os conjuntos, o tempo
  total e o voo mais longo iguais aos das métricas; uma linha por voo pela
  ordem de voo (A-1, A-2, B-3…), com a barra do tempo no bloco e da
  deslocação contra o tempo útil e a distância à base; o voo seguinte
  marcado no mapa (contorno, anel e rótulo) e os feitos com um visto; o
  voo marcado tem a hora de agora na **Hora fim** do **Registo de voos** da
  checklist (com as linhas do plano, como «Importar blocos do plano»), e
  apagada lá volta a estar por fazer no painel; abrir o painel sem marcar
  não muda o JSON exportado da checklist.
- ☐ **Operação do dia com os voos renumerados**: marcar dois voos feitos,
  desligar a célula do primeiro e mudar o segundo de base.
  **Esperado:** só o segundo continua feito, com o rótulo novo; o voo que
  herdou o rótulo do primeiro está por fazer; o painel avisa que 1 registo
  não corresponde a nenhum voo do plano, e a linha dele continua na
  checklist com a hora. Religada a célula, volta a feito e o aviso sai.
- ☐ **No telemóvel**, ler o código QR de uma folha impressa.
  **Esperado:** abre o ponto da base no Google Maps (as mesmas coordenadas
  da folha) e a navegação até lá.
- ☐ Checklist com luvas, no tablet: as fases em separadores (o número de
  críticos por fazer em cada), um grupo que fecha no título, marcar itens.
  **Esperado:** cada item marca-se com um toque (linhas de 52 px, caixas
  de 24 px); na fase **Durante** o selector de voo diz a base, a zona, o
  RTH e o KMZ do voo escolhido, sem mudar as caixas; **Exportar JSON** dá
  o mesmo ficheiro de antes.
- ☐ Registo de voos com a checklist aberta noutro separador: no planeador,
  marcar um voo feito; na checklist, escrever numa célula e voltar logo ao
  planeador; reabrir e **Importar blocos do plano** outra vez.
  **Esperado:** a «Hora fim» do voo marcado aparece na checklist sem
  recarregar e fica depois de a checklist gravar (marcar e desmarcar logo
  a seguir deixa o voo por fazer); a célula escrita mesmo antes de voltar
  ficou gravada; importar de novo não repete os voos que já têm linha. Só
  a «Hora fim» e as linhas novas do planeador se juntam: tenha uma só
  checklist aberta de cada vez (duas gravam por cima uma da outra).
- ☐ **No campo**, na base B: copiar a pasta `base-B/` do ZIP por base para o
  comando e importar no DJI Pilot 2 (cartão ou cabo).
  **Esperado:** as missões aparecem com o nome do ficheiro (`..._B-3`), pela
  ordem de voo; abrir uma e confirmar a altura do primeiro waypoint contra a
  do plano (relativa à cota da zona de B, «voo entre 0 e +X m acima do
  planeado»); descolar dentro do raio da zona.

- ☐ Clicar no pino da base B; clicar no rótulo de um bloco de A e depois
  noutro ponto da célula de outro bloco de A; clicar de novo no mesmo bloco.
  **Esperado:** o cartão 5 diz «Base B seleccionada…»; os dois blocos passam
  para B (cor e rótulo B-…); o segundo clique deixa-o em B. **Esc**: o
  cartão volta à indicação geral e um clique num bloco desactiva-o
  (**Ctrl+Z** repõe). **Marcar base** e um ponto de inspecção com o clique
  dentro de uma célula criam a base e o ponto (a célula não se desactiva).
  Com uma gaveta aberta, o primeiro Esc fecha a gaveta e a base continua
  seleccionada.
- ☐ Na tabela das bases (cartão 5), abrir a linha da base A e carregar em
  **Atribuir blocos a esta base**; clicar na área de dois blocos de outras
  bases (um na divisão por faixas, onde não há quadrados).
  **Esperado:** nada muda ao carregar no botão; o detalhe da base diz «A
  atribuir blocos à base A…»; cada bloco clicado passa para A e só esses;
  **Terminar** sai do modo; dois **Ctrl+Z** repõem os blocos.

## 14. Bacias de visão e rádio — verificação no campo (~2 min + campo)

- ☐ Na missão com bases e blocos, cartão 5 → caixa **Bacias de visão** →
  **Mostrar no mapa**.
  **Esperado:** quadrados laranja onde o drone fica atrás do relevo visto do
  ponto da base, amarelos tracejados onde se vê mas a zona de Fresnel do
  rádio não está livre; a percentagem visível em cada bloco; no painel e na
  ficha de campo, por voo, «N % visível — tapado a ~X m do piloto» e o rádio
  em risco; o relevo usado («relevo global ~30 m», «MDT importado …» ou
  «MDS importado …»). A camada fica ligada ao recarregar neste aparelho.
- ☐ Com MDT, **Vegetação e obstáculos** a 15 m (ex. pinhal entre a base e
  um bloco); depois marcar o ficheiro como **MDS**.
  **Esperado:** com o MDT as zonas laranja crescem e o painel diz «+ 15 m de
  vegetação e obstáculos»; com o MDS o campo fica desligado e nada se soma.
- ☐ Base num alto de topo arredondado, seguir terreno a 40-60 m.
  **Esperado:** no painel, por voo, «(olhos a X m DIR da base)» quando o
  melhor ponto da zona não é o ponto da base; na ficha de campo o mesmo,
  com as coordenadas. Com **Vegetação e obstáculos** acima de 0 o texto
  desaparece (o olho fica no ponto).
- ☐ **No campo**, de pé no ponto indicado para o voo (o da base, ou o dos
  «olhos a X m» da ficha) e com o comando à altura habitual: comparar as zonas laranja de um bloco com o que
  se vê (cristas de cortas, bancadas, escombreiras, árvores). Durante o voo,
  anotar onde o sinal do comando cai ou o vídeo falha e comparar com as
  zonas amarelas e laranja.
  **Esperado:** o que fica atrás do relevo no mapa não se vê; onde o mapa
  diz que se vê mas há árvores ou escombreiras que o MDT não tem, a vista e
  o rádio são piores do que o mapa (corrigir com a vegetação ou o MDS da
  equipa, e registar a diferença nas notas).

## 15. Cartões, gavetas e acções de segurança (~2 min)

- ☐ Modo Área: abrir os sete cartões no título, um a um, e fechar o que
  ficou aberto; recarregar a página; abrir o 4, marcar uma base na barra do
  mapa e importar um ficheiro de área que não abre; recarregar.
  **Esperado:** só um aberto de cada vez (abrir um fecha o outro; o título
  do aberto fecha-o, e podem ficar todos fechados); fechado, cada cartão diz
  o essencial numa linha (p. ex. «451.96 ha · relevo global (~30 m)»); sem
  escolha gravada, aberto o 2 e, quando a área chega, o 3 (se ainda não se
  abriu outro); depois de recarregar, aberto o que se deixou (ou nenhum);
  marcar a base abre o 5 e o erro da importação o 2, cada um fechando o
  outro, e ao recarregar volta o 4 (o que se abre sozinho não fica
  lembrado).
- ☐ Abrir as gavetas: **Datum vertical e mais opções ›** (2), **Passagens,
  câmara e disparo ›** (3), **Células e orientação dos blocos ›** (4,
  com Quadrícula ou Bateria), **Pontos de apoio (GCP)** e **Pontos de
  inspecção** (6).
  **Esperado:** só uma gaveta aberta de cada vez, com a seta virada para o
  botão que a abriu; o foco entra na gaveta e volta a esse botão ao fechar
  (✕ ou Escape); um valor mudado numa gaveta fica depois de a fechar e
  reabrir.
- ☐ Cartão 3 com uma câmara, com a L3 e com o Mapper+: ler a frase por baixo dos campos; na
  gaveta, ligar **Espaçamento manual entre linhas** e a dupla grelha; fechar e carregar em
  **Voltar à sobreposição lateral** (com o Enter, o foco passa ao campo que volta).
  **Esperado:** com câmara, a frase diz a distância entre linhas e entre fotografias; com LiDAR,
  a densidade média e a mínima (quando se calcula), e a densidade pretendida vem vazia. O campo «Espaçamento» toma o
  lugar da sobreposição lateral, e o cabeçalho deixa de a dizer; o botão da gaveta realça «dupla
  grelha» e o espaçamento. A direcção tem à vista o número, a barra e os quatro botões, como na
  Geofísica.
- ☐ Geofísica, cartão 3: mudar o objectivo, a altura e o espaçamento; abrir **Calcular
  altura e espaçamento** e **Alinhar com estruturas ou um lado**; mudar a fonte mais pequena, a direcção
  das estruturas e, em **Linhas de controlo, margem e tempos ›**, a margem; fechar tudo.
  **Esperado:** a frase por baixo dos campos diz para que serve o espaçamento, a verde, ou a
  causa, a amarelo; o número da direcção e a barra são o mesmo valor; fechados, os dois grupos
  e o botão da gaveta mostram só os valores alterados; o ponto de calibração por marcar e o
  terreno por seguir estão à vista sem se abrir nada.
- ☐ Num tablet, em cada modo: carregar num «?» de cada cartão, com o dedo e
  com o teclado (Tab e Enter), e voltar a carregar.
  **Esperado:** a explicação abre por baixo do campo e volta a fechar; os
  avisos, os estados, os valores da missão e as alturas relativas à
  descolagem estão à vista sem se abrir nada; nenhum resumo de cartão está
  cortado.
- ☐ Cartão 5 com várias bases: a tabela (base, voos, zona, cota); carregar
  numa linha; depois escolher outra base no mapa.
  **Esperado:** o detalhe abre na linha, à vista no painel (raio da zona,
  voos, zona, cota, vista, **Atribuir blocos a esta base**, remover); a base
  escolhida no mapa abre a linha dela, à vista no painel.
- ☐ Cartão 5, uma base e a área ainda sem divisão em voos: abrir a linha
  da base; carregar em **Mostrar a zona no mapa**, outra vez, e depois Esc.
  **Esperado:** sem blocos não aparece **Atribuir blocos a esta base**;
  **Mostrar a zona no mapa** desenha a zona da base (premido) e esconde-a
  no segundo clique, como um clique no marcador; Esc também a esconde.
- ☐ Cartão 5, caixa **Acções de segurança**: **No fim da missão: Aterrar no
  local**; **Perda de sinal:
  Interromper a missão** com **Pairar**. Exportar o KMZ.
  **Esperado:** em `waylines.wpml` e `template.kml`,
  `<wpml:finishAction>autoLand`, `<wpml:exitOnRCLost>executeLostAction` e
  `<wpml:executeRCLostAction>hover`; com **Continuar a missão até ao fim** a
  acção ao interromper fica desligada e o KMZ leva `goContinue`.
- ☐ Mudar para Corredor, Circular, Face e Órbita.
  **Esperado:** a caixa **Acções de segurança**, fechada e com o resumo numa
  linha, em «Descolagem e segurança» (face e órbita) ou em «Regresso e
  segurança» (corredor e circular), com a mesma escolha; o KMZ de cada modo
  leva-a.
- ☐ Com uma área e a sua divisão, abrir Face, Órbita e Corredor e desenhar
  por cima dela.
  **Esperado:** a área e as linhas aparecem esbatidas, por baixo, sem
  vértices para arrastar; os cliques desenham o que é do modo; as zonas a
  não sobrevoar continuam em destaque. No Circular o polígono edita-se.
- ☐ Circular numa área grande, com o raio de 30 m.
  **Esperado:** o preflight diz quantos círculos são e leva ao cartão
  «Círculos», que propõe o menor raio que cabe; «Usar o raio de …» dá um
  plano, e nada muda antes do clique.
- ☐ **Checklist de campo**; guardar e reabrir o projecto; abrir um projecto
  anterior.
  **Esperado:** a checklist diz as acções escritas no KMZ; o projecto
  guarda-as; um projecto anterior abre com **Regressar ao ponto de descolagem (RTH)** e
  **Interromper a missão → Regressar ao ponto de descolagem (RTH)**.
- ☐ **No campo**, abrir a rota no DJI Pilot 2.
  **Esperado:** a acção de fim e a de perda de sinal da rota são as do
  planeador.

---

## 16. Primeiro voo de cada modo (~campo)

Os ficheiros que o comando já aceitou estão na matriz de compatibilidade
(`docs/VALIDACAO.md`, §5): M3E + grande-angular e M4T + grande-angular, na
área. O preflight não lembra as combinações por voar. No primeiro voo de
cada uma, e de cada modo, confirmar e registar na matriz:

- ☐ **M4T térmica (B2)**: cada foto do KMZ leva a lente `ir`; no cartão
  saem ficheiros `_T` (e não `_V`), uma por disparo; contar as fotos contra
  o «N.º de fotos» do painel.
- ☐ **M300 RTK (M3)**: três waypoints colineares nas pontas das linhas; a
  rota voa a direito sem o comando os rejeitar, e o gimbal fica a −90.
- ☐ **Template com acções e rumos (M2)**: o Pilot 2 abre a missão com as
  acções de câmara por waypoint e os rumos escritos; conferir a primeira
  foto e o rumo do primeiro waypoint contra o plano.
- ☐ **Foto por waypoint sem paragem**: com «Paragem nos waypoints: só nos
  cantos», confirmar que a foto dispara ao passar pelo ponto (contagem de
  fotos igual à de waypoints); se não disparar, exportar com «Em todos».
- ☐ **Alturas no comando**: a altura do primeiro waypoint que o comando
  mostra é a da ficha de campo («Altura no comando») e do KMZ; o RTH do
  cartão 5 é o que o comando propõe ao abrir a rota.
- ☐ **Corredor, circular, órbita e face**: o KMZ aceite no comando, a
  primeira passagem na posição e altura do plano, e as fotos a sair; face
  e órbita com o rumo fixo escrito.

Registo na matriz: aeronave, payload, modo, versão do Pilot 2 e do firmware,
«KMZ aceite», e o que falhou.

## 17. Parâmetros novos, legenda e fotos (~6 min)

- ☐ **Face em L**: desenhar um L e exportar.
  **Esperado:** o preflight não bloqueia; no mapa, na esquina, as fotos
  extra ficam num arco à volta da aresta (lado de fora) ou repartidas antes
  e depois do vértice (lado de dentro), nunca no mesmo ponto; no
  `waylines.wpml`, nenhum par de waypoints seguidos a menos de 1 m.
- ☐ **Face em V muito fechado, por dentro**: um V de braços de 40 m com
  uma deflexão de 150°, lado de dentro, afastamento 5 m, sobreposição
  horizontal 90 %.
  **Esperado:** a exportação fica disponível (sem bloqueio no preflight);
  junto ao vértice fica uma foto a olhar para o fundo do canto; nenhum par
  de waypoints seguidos a menos de 0,55 m.
- ☐ **Face: prolongamento e espera**: com «Prolongar as pontas meia
  imagem» ligado (secção 3), a primeira e a última coluna de fotos ficam
  para lá das pontas (o painel diz quanto); «Espera em cada foto» a 2 s
  (secção 4 «Captura»).
  **Esperado:** cada grupo de foto com `hover` (`hoverTime` 2) antes do
  `takePhoto`, e o tempo de voo sobe 2 s por foto.
- ☐ **Descolagem numa base** (face e órbita, com relevo e uma base): em
  «Descolagem e segurança», escolher «Na base A».
  **Esperado:** o painel diz a diferença de cotas, as alturas do KMZ sobem
  (ou descem) dessa diferença, e a vista 3D mostra a rota no mesmo sítio;
  apagar a base: o preflight bloqueia até escolher outra descolagem.
- ☐ **Intervalo de disparo manual** (área): «Intervalo de disparo manual»
  em «Distância», 25 m; depois «Tempo», 2,3 s.
  **Esperado:** o painel mostra a sobreposição frontal resultante e o campo
  da frontal esbate-se; as estatísticas, as fotos no mapa e o KMZ seguem o
  valor (`multipleDistance` 25, depois `multipleTiming` 2,3); o intervalo
  das estatísticas é o do ficheiro, com «manual».
- ☐ **Rumo fixo** (área): «Rumo da aeronave: fixo», 270°.
  **Esperado:** no `waylines.wpml`, todos os waypoints com
  `smoothTransition` e ângulo −90; com blocos, todos os KMZ do ZIP.
- ☐ **Alturas de segurança**: nas acções de segurança, 45 m de descolagem e
  RTH 150 m.
  **Esperado:** o cartão e a ficha mostram 45 e 150; `takeOffSecurityHeight`
  45 e `globalRTHHeight` 150 em todos os KMZ; apagar os campos volta às
  automáticas.
- ☐ **Corredor e circular com parâmetros próprios**: ligar «Altura e
  sobreposições próprias» e mudar a altura.
  **Esperado:** o plano e o KMZ seguem a altura do corredor (ou do
  circular), e a área não muda.
- ☐ **Corredor partido em voos**: corredor de vários quilómetros, «Divisão
  em voos: Por bateria».
  **Esperado:** a tabela da secção «Voos e bases» lista os voos (C-1,
  C-2…) com a base, o tempo no troço e com a deslocação, todos abaixo do
  tempo útil, e a barra do mais longo; as estatísticas dizem o mesmo número
  de voos e o mais longo com a deslocação da sua base; o mapa mostra cada
  voo na sua cor, com o rótulo; a exportação dá um ZIP com um KMZ por voo;
  a vista 3D mostra os voos separados.
- ☐ **Campos escritos devagar**: no RTH, escrever 150 tecla a tecla, com uma
  pausa entre teclas; no raio do circular, 30.
  **Esperado:** os campos ficam em 150 e 30 (antes davam 205 e 50).
- ☐ **Aeronave e sensor nos outros modos**: na face, na órbita, no corredor
  e no circular, mudar a aeronave e o payload na secção 1 «Aeronave e
  sensor» do painel.
  **Esperado:** o cartão 1 da área mostra a mesma escolha; com um LiDAR, a
  órbita e o circular não levam `takePhoto` no KMZ e o painel diz 0 fotos.
- ☐ **Várias inclinações (órbita e face)**: «Várias inclinações (com
  paragem)», ângulos por omissão.
  **Esperado:** −45°, 0° e o limite do gimbal menos 5° (M3E 30°, P1 25°);
  no KMZ, em cada ponto, `gimbalRotate` → `hover` (se houver espera) →
  `takePhoto`, depois `gimbalRotate` → `takePhoto` por inclinação, e a
  órbita em `toPointAndStopWithDiscontinuityCurvature`; fotos ×3. **Em
  voo:** a aeronave pára e cada foto sai com a sua inclinação.
- ☐ **Vídeo da órbita sem degraus**: exportar em vídeo.
  **Esperado:** um `gimbalEvenlyRotate` por troço (`betweenAdjacentPoints`,
  índices `i` e `i+1`) e um só `gimbalRotate` (o do waypoint 0). **Em
  voo:** o gimbal desce de forma contínua, sem saltos entre pontos.
- ☐ **Espera nos pontos de inspecção**: 3 s num ponto.
  **Esperado:** só esse ponto leva `hover`.
- ☐ **Legenda e fotos**: abrir «Legenda» no mapa e na vista 3D, desligar
  «Fotos» e voltar a ligar, em cada modo (área, corredor com foto por
  waypoint, face, órbita, circular).
  **Esperado:** a legenda só lista as camadas com conteúdo, com os símbolos
  do mapa (os blocos e as linhas na cor da base, o início e o fim da rota);
  cada interruptor esconde e mostra a sua camada; as fotos (âmbar) aparecem
  em todos os modos, no mapa e no 3D; com bases e blocos, «Bacias de visão»
  em «Análise» liga a mesma camada do controlo de camadas e do cartão 5.
- ☐ **Primeiro ecrã e métricas**: abrir a app sem área (janela privada).
  **Esperado:** sobre o mapa, a barra de desenho (Polígono, Rectângulo e
  Quadrado realçados; Zona, Base, Inspecção e Régua) e, por baixo, os «Primeiros passos»
  (5 passos; 6 na «Geofísica»); o ✕ esconde-os e fica o botão «Primeiros
  passos · 1 de 5» (lembrado neste aparelho); sem métricas até haver plano. Na barra, a dica
  de «Base» diz «Marcar base» e a de «Inspecção» «Marcar pontos de
  inspecção», os nomes dos botões dos cartões 5 e 6. Importar uma área:
  o cartão «Métricas» à direita, com o voo mais longo e a barra contra o
  tempo útil, e a área enquadrada à esquerda dele e por baixo da barra de
  desenho; a seta recolhe-o num botão «Métricas · GSD · voos», e assim
  fica ao recarregar.
- ☐ **Primeiros passos até exportar** (#162), na «Área» e na «Geofísica»:
  com a área importada, seguir só o guia até ao ficheiro.
  **Esperado:** o guia passa a uma linha no canto de cima à direita, com o
  passo actual, sem tapar o plano; a seta abre a lista com os vistos; ao
  marcar a base ou a calibração fica só a instrução, e clica-se no mapa
  através dela; com bloqueios no preflight o passo «Exportar» diz quantos;
  depois de exportar, «Missão exportada», que volta a «Exportar» quando se
  muda a missão.
- ☐ **Primeiros passos nos outros modos** (#167): na «Face», «Órbita»,
  «Corredor» e «Circular», do mapa vazio ao KMZ só pelos botões do guia.
  **Esperado:** o cartão do mapa vazio não tapa o painel nem os controlos do
  mapa e some enquanto se desenha; o lado do voo, o alvo a 0 m e a
  descolagem à cota do alvo só têm visto depois de confirmados, e voltam a
  pedi-lo com outro lado ou outra geometria; no «Circular», com círculos a
  mais, o passo «Círculos» diz quantos são e fica por fazer.

## 18. Cabeçalho: projecto, exportar e preflight (~2 min)

- ☐ Abrir o menu do projecto (o nome da missão, no cabeçalho) e escolher
  **Mudar o nome**; escrever outro nome e Enter.
  **Esperado:** o cabeçalho e o cartão 1 mostram o nome novo, o menu não
  reabre e o foco volta ao botão do projecto; com Esc em vez de Enter o
  nome fica como estava. Ao lado do nome, «só no browser»; numa janela com o
  armazenamento do site bloqueado, «não gravado»; logo ao abrir, antes da
  primeira gravação automática (meio segundo), nenhum dos dois.
- ☐ No mesmo menu, **Guardar projecto** e depois **Abrir projecto** com esse
  ficheiro, num separador que não seja o da área.
  **Esperado:** o mesmo .json do botão do cartão 1; o projecto abre igual.
- ☐ No separador Face, **Abrir projecto** do mesmo menu com um .json que
  não é um projecto.
  **Esperado:** por baixo do cabeçalho, uma faixa com o erro e um ✕ que a
  fecha; o separador não muda; no cartão 1, o mesmo erro. Um projecto que
  abre a seguir tira a faixa.
- ☐ Com o teclado: Tab até à seta do botão **Exportar**, seta para baixo,
  setas, Esc; outra vez seta para baixo, e Tab.
  **Esperado:** o menu abre com o foco no primeiro item activo, as setas
  andam por todos os itens (um inactivo recebe o foco e o leitor de ecrã lê
  a dica, mas o Enter não o escolhe), Esc fecha e o foco volta à seta, Tab
  fecha e o foco segue para o botão seguinte; em todos os separadores o
  primeiro item é **Exportar KML da área** (inactivo sem área; com a área em
  vários voos, **Exportar KML da área (ZIP)**, seguido de **Polígono da área
  (KML)**), sem outros nos separadores Face e Corredor; na Órbita segue-se o
  KMZ por nível e, no Circular em vários voos, a rota num só KMZ.
- ☐ Área com 15 ou mais bases e zonas reduzidas (relevo acidentado); abrir
  o **preflight** no cabeçalho.
  **Esperado:** a lista abre por cima do mapa, sem o empurrar; no topo, «Pode
  exportar» ou «Não pode exportar» e quantos bloqueios e avisos há, os
  mesmos da pastilha (um por assunto, não por voo); os bloqueios primeiro, depois os
  avisos, sempre abertos, e as notas, fechadas atrás de **Notas** com a
  contagem (o clique abre-as); as zonas reduzidas num só item, com a tabela
  (base, zona, desnível, voo mais baixo) fechada atrás de **Ver bases**, da pior
  para a melhor; Esc ou ✕ fecha, e o foco volta à pastilha.
- ☐ Área com vários voos fora da distância VLOS e uma base; no aviso, **Ver
  voos** e depois **Propor bases**.
  **Esperado:** um só aviso, com o pior voo na frase e a tabela fechada até ao
  clique; «Propor bases» fecha a lista, abre o cartão 5 e a proposta corre lá,
  com o progresso e **Cancelar**; Ctrl+Z desfaz.
- ☐ «Geofísica», divisão «Linhas inteiras», voos maiores do que a distância VLOS e uma base.
  **Esperado:** o aviso leva à divisão, e não a «Propor bases»; com «Propor bases» do cartão 5,
  não se criam bases para esses voos, e o cartão diz quantos ficam por resolver.
- ☐ Base numa encosta, com a zona reduzida; no aviso, **Usar N m**.
  **Esperado:** o raio pedido passa a ser esse, e o aviso sai.
- ☐ YellowScan Mapper+ a 95 m, a seguir o terreno, com o aviso do tecto do sensor; **Usar N m de
  altura**. **Esperado:** o aviso sai à primeira.
- ☐ L3 com fotografias. **Esperado:** «Métricas» e o relatório dizem quantas são e o intervalo, as
  mesmas que o KMZ dispara.
- ☐ Corredor, face e órbita com uns 2 km, e dois pontos de inspecção a 2 km um
  do outro, sem base e depois com uma base (na face e na órbita, escolhida na
  descolagem).
  **Esperado:** cada modo avisa uma vez que a distância VLOS se excede, e o
  botão abre o cartão onde se resolve; nos pontos de inspecção o aviso está na
  gaveta, por baixo de «Exportar KMZ».
- ☐ Face e órbita com uma base longe, marcada mas por escolher; depois escolher uma base num sítio mais
  alto do que toda a rota.
  **Esperado:** primeiro o aviso da distância VLOS diz de que base mediu, a mais próxima; depois o
  preflight bloqueia porque a base fica mais alta do que a rota, com o botão «Abrir «Descolagem e
  segurança»». Com «No chão do alvo», o bloqueio sai.
- ☐ Órbita e face com a base de descolagem escolhida e um monte mais alto do que o primeiro
  waypoint entre a base e a rota; depois, dois pontos de inspecção na mesma situação.
  **Esperado:** «A deslocação entre a base e a rota … colide com o terreno» bloqueia, e o botão abre
  «Descolagem e segurança»; com a base do outro lado do monte o bloqueio sai. Nos pontos, o aviso está
  por baixo de «Exportar KMZ», que fica inactivo.
- ☐ Área em U com um vale entre os braços, sem bases.
  **Esperado:** o preflight avisa do desnível e diz «Não descole abaixo de» a cota de referência.
- ☐ «Geofísica» com as linhas mais afastadas do que o objectivo pede; no
  aviso, **Usar N m** e depois **Desfazer**.
  **Esperado:** o aviso sai sem dar lugar a outro do espaçamento; uma linha diz o
  espaçamento novo e de quantos para quantos voos passa a missão; «Desfazer»
  repõe o anterior. **Alterar altura** abre o cartão 3.
- ☐ Área nova; mudar a aeronave para o M400. Depois **Repor**, na linha
  «Versão WPML alterada para 1.0.6».
  **Esperado:** a versão muda sozinha e a lista di-lo; «Repor» volta à anterior,
  conta como escolha, e fica o aviso com o botão, também depois de recarregar.
- ☐ Área com relevo, sem base; abrir o **preflight**, abrir **Notas** e
  carregar em **Marcar a base no mapa**. Num aviso, carregar em **Abrir
  «Parâmetros de voo»**.
  **Esperado:** a lista fecha; o primeiro botão deixa o mapa à espera do
  clique da base, sem marcar nada; o segundo abre o cartão 3, com o foco no
  título. Nenhum parâmetro muda sem que o rótulo do botão o diga.
- ☐ A 1440 × 900 e a 1280 × 800, sem área e com uma área planeada com um bloqueio.
  **Esperado:** o cabeçalho numa só linha (abaixo de 1400 px, sem o número da versão); as vistas só com o ícone (a dica
  e o leitor de ecrã dizem qual é); a partir de 1800 px, com o nome.
- ☐ A 1024 px de largura.
  **Esperado:** o cabeçalho parte-se em duas linhas sem sair do ecrã; a lista
  do preflight e os menus ficam dentro do ecrã.

## 19. Janelas: configuração, ajuda e aviso; perfil e vista 3D (~4 min)

- ☐ Abrir a **Configuração** (roda dentada).
  **Esperado:** quatro secções num índice à esquerda (Aeronaves e baterias,
  Zona de descolagem, Piloto, Ficheiro e dados), a primeira aberta e na
  aeronave da missão («usada no projecto aberto»); as setas e Home/End
  andam no índice; na zona, o esquema diz o raio configurado («Raio pedido
  (100 m)»); no piloto, as alturas dos olhos e do comando. Uma alteração
  fica guardada logo («Cada alteração fica guardada neste browser»); Esc,
  o ✕ ou **Fechar** fecham.
- ☐ Em **Ficheiro e dados**: Exportar, Importar o mesmo ficheiro, **Repor…**
  (e Cancelar), **Limpar a cache**.
  **Esperado:** o .json de sempre; a importação diz «Configuração
  importada.» na secção; Repor pede confirmação antes de apagar; a cache
  diz o espaço usado.
- ☐ Abrir a **Ajuda** em português.
  **Esperado:** o índice à esquerda (grupos que abrem e fecham) e o tópico à
  direita, com o caminho («Ajuda › Voos e bases») e «Ver também»; a
  pesquisa já tem o foco: «rth» deixa só «Acções de segurança» e «O que
  mudou», com as palavras realçadas (e não o «Earth» do Google Earth);
  «seguranca», sem cedilha, encontra «segurança»; Enter passa ao tópico
  seguinte; Esc limpa a pesquisa e, depois, fecha. Em inglês, o mesmo.
- ☐ Numa janela privada, abrir a app.
  **Esperado:** o **Aviso antes de usar** em cinco pontos numerados, com a
  declaração ao lado de «Li e compreendo»; PT/EN mudam a língua; Esc e um
  clique fora não o fecham; aceite, não volta ao recarregar. Na ajuda,
  Acerca › Aviso antes de usar › «Ler o aviso completo» reabre-o, e aí Esc
  fecha.
- ☐ Área com relevo e seguir terreno; abrir o **perfil de elevação**.
  **Esperado:** à direita, a **folga mínima** em destaque (a verde a partir
  de 30 m, âmbar de 15 a 30 m, vermelho abaixo de 15 m, escrito no cartão) e
  marcada no gráfico com o valor; os números do resumo iguais aos de antes;
  com bases, cada voo no selector com a cor da sua base. A 30 m sem seguir
  terreno: a folga negativa, a vermelho.
- ☐ No perfil, «Ir ao ponto mais baixo», as setas das linhas, a roda do rato (dois dedos num
  telemóvel), arrastar, «Altitude» e um toque na tira de baixo.
  **Esperado:** abre em «Altura ao terreno», com a faixa da altura pedida; o botão leva à linha do
  ponto mais baixo, com o valor do cartão; as linhas de controlo contam-se à parte; «Ver tudo» volta
  ao percurso inteiro; o rato ou o dedo lêem a altura, a distância e a altitude.
- ☐ «Geofísica» a 12 m com relevo e seguir terreno; o preflight e o **perfil**.
  **Esperado:** não sai «A rota passa a N m do solo» só por se voar baixo, nem se manda ligar «Seguir
  o terreno»; se a rota passar abaixo dos 12 m menos a tolerância, o aviso di-lo e o perfil também.
  «Altura relativa mínima» sai uma vez, com os voos.
- ☐ Magnetómetro em «Bateria» numa faixa estreita e comprida, com as linhas a 45°, até sair o aviso dos
  voos por ligar; abrir a lista.
  **Esperado:** a lista abre logo e o botão diz «A procurar o que liga os voos…»; depois propõe a
  mudança, com o tempo de voo a mais e, se for caso disso, o aviso que ela traz. Aplicada, o aviso sai
  e não aparece nenhum que o botão não dissesse.
- ☐ Ponto de calibração em cima de uma zona «Não sobrevoar».
  **Esperado:** o preflight manda mudar o ponto de calibração, com o botão que o escolhe no mapa;
  «Exportar só o voo de calibração» fica apagado e diz porquê, por baixo e na dica.
- ☐ Uma zona «Não sobrevoar» com bases, sem relevo carregado; depois carregar o relevo.
  **Esperado:** primeiro só falta o relevo; depois, nada das zonas a bloquear.
- ☐ Abrir a **vista 3D** com bases.
  **Esperado:** a legenda aberta no canto de cima, à direita, nas cores da
  cena (a rota e os waypoints nas cores das bases, o início a verde e o fim
  a vermelho); o relevo com a escala das cotas enquanto as imagens não
  chegam (sem imagens, a escala fica, com a nota) e o exagero vertical
  escolhido no cabeçalho; em baixo, à esquerda, como mexer na vista. Com zonas de
  exclusão, a camada «Zonas de exclusão»: contorno e número de cada uma, e um muro até à
  altura do voo nas de «Não sobrevoar».

## 20. Relatório da missão (~2 min)

- ☐ Área com relevo e seguir terreno, divisão por **Bateria** e **Propor
  bases** (cartão 5); abrir o **Relatório** no cabeçalho.
  **Esperado:** uma barra em cima com as secções, **Imprimir** e **Fechar
  Esc**; a identificação (missão, data, plataforma, câmara, modo, área,
  relevo, posicionamento) com as contagens do preflight; o mapa com os voos
  A-1 … e as bases nas suas cores, e ao lado a operação (voos, conjuntos de
  baterias, tempo total, o voo mais longo contra o tempo útil, VLOS) e a
  legenda; os parâmetros e os números do plano; **Voos por base** com o
  comum a todos os voos por cima e a ficha de cada base numa linha
  (coordenadas que abrem nos mapas, zona, cota, RTH, voo, tempo com a
  barra contra o tempo útil e, por baixo, os minutos a voar, alturas no
  comando, VLOS) e o total com e sem deslocações (a soma dos voos); a
  segurança, o preflight com os avisos do mesmo tipo numa tabela, a
  reprodutibilidade e as assinaturas. As secções da barra levam a cada
  uma; Esc fecha e o foco volta ao botão do relatório.
- ☐ Relatório e checklist com o **magnetómetro**, com a **L3** e com a **P1**, com uma zona «Não
  sobrevoar» e, no magnetómetro, o ponto de calibração fora da área.
  **Esperado:** magnetómetro: «Modo: Geofísica», controlo, medida ao longo da linha, linhas
  repetidas e voo de calibração, sem gimbal, sobreposição, GSD nem fotos, e na checklist nada de
  cartões SD, imagens nem GCPs; L3: impulsos, retornos, varrimento, IMU e fotos a cada 2 s com a
  sobreposição que sai (76 % a 100 m e 10 m/s com 80 % pedidos), sem «Bateria própria do scanner»;
  P1: sobreposições, GSD e disparo. Nos três, a tabela das zonas e, no mapa, a zona às riscas com o
  número e a distância, as bases e a calibração inteiras; impresso a preto e branco, «Não
  sobrevoar» (riscas) e «Não levantar» (pontos) distinguem-se.
- ☐ **Ver as fichas de campo das N bases**, por baixo da tabela.
  **Esperado:** as fichas inteiras de cada base, as da checklist (os
  ficheiros, a vista da base, as baterias); o botão passa a **Esconder as
  fichas de campo**.
- ☐ **Imprimir** (ou guardar em PDF), com as fichas fechadas e abertas.
  **Esperado:** A4 vertical em fundo branco, sem a barra nem o botão das
  fichas; na primeira página a identificação, o mapa, a operação e a
  legenda; a tabela dos voos parte entre páginas, com o cabeçalho repetido,
  cada linha inteira (uma base com muitos voos parte entre eles) e o total
  só no fim (com 20 bases, cinco páginas, eram treze); os valores dos
  parâmetros e da reprodutibilidade inteiros; abertas, as fichas saem por
  baixo da tabela, cada base inteira.
- ☐ Uma área dividida em mais de 12 blocos (uma área grande, divisão por
  **Bateria**), sem bases; **Relatório**.
  **Esperado:** em **Voos**, cada voo numa linha (área, distância, minutos
  e percentagem do tempo útil), em duas tabelas lado a lado pela ordem de
  voo, e o total numa linha por baixo; impresso, também lado a lado.

## 21. Desenho, zonas e deslocação (~8 min)

- ☐ **Polígono** na barra sobre o mapa: clicar um vértice, escrever `200`,
  apontar para leste e Enter; Tab, escrever `0` e Enter; depois segurar Shift
  e clicar; «Por coordenadas…» e escrever um ponto em PT-TM06; fechar
  «Por coordenadas…» (com o cursor num campo, o Backspace é do campo) e carregar em
  Backspace; fechar com duplo clique.
  **Esperado:** o lado sai com 200 m; com o azimute escrito, o seguinte vai
  para norte; com Shift o lado prende a múltiplos de 45° do anterior; o
  Backspace apaga primeiro o que se escreveu e só depois o vértice; a barra em
  baixo mostra o perímetro e a área, e a seta recolhe-a.
- ☐ **Rectângulo**: dois cliques ao longo de uma estrada, puxar e escrever a
  profundidade, Enter. Repetir com **Pelo centro** (cartão 2).
  **Esperado:** por omissão vai «Por um lado»; o lado fica sobre a estrada;
  uma profundidade abaixo de 10 m não é aceite; «Pelo centro» põe-no à volta
  do ponto clicado, com as medidas do cartão.
- ☐ No **Corredor** e na **Face**, desenhar a linha com a distância escrita.
  **Esperado:** a mesma barra de medidas; «Concluir» ou duplo clique acaba.
- ☐ **Camadas de referência** (cartão 2): carregar um KML com caminhos;
  desenhar outra área junto deles, com e sem Alt; escondê-la na legenda;
  exportar o KML da área; recarregar a página.
  **Esperado:** o cursor prende-se à linha (anel âmbar) e o Alt solta-o;
  escondida, não prende; não vai no KML; ao recarregar já não está.
- ☐ **Régua**: dois cliques; Esc duas vezes.
  **Esperado:** a distância e o azimute no mapa; o primeiro Esc apaga a
  medida, o segundo sai da régua; o projecto não muda.
- ☐ Clicar num vértice; setas e Shift+setas; mudar o azimute na caixa em baixo
  e **Aplicar**; **Copiar coordenadas**.
  **Esperado:** 1 m e 10 m; o lado que a caixa diz («Lado 2→3») é o que está a
  âmbar no mapa; só esse vértice se move; a lista cola numa folha
  de cálculo.
- ☐ **Zona**: um polígono e um círculo (raio escrito) dentro da área, uma
  faixa que a atravesse e um círculo fora dela. **Importar zonas** com um
  ficheiro de dois polígonos, um deles fora da área, com e sem **Marcar como
  não sobrevoar**.
  **Esperado:** Z1, Z2, … no mapa e no cartão 2; o polígono
  «Não levantar», os círculos e a faixa «Não sobrevoar»; a faixa fica inteira
  e o cartão diz «atravessa o contorno», e do círculo de fora «fora da área»,
  com a distância; a tracejado no mapa. O polígono importado de fora só entra
  com «Marcar como não sobrevoar». Nenhuma zona muda de número quando outra entra
  ou se apaga. O lado menor que a faixa separa fica às riscas no mapa, com «fora do
  plano» e os hectares, e o cartão di-lo. As mensagens que só informam saem
  sozinhas.
- ☐ Com uma base marcada e, na **Geofísica**, o ponto de calibração: arrastar a
  pega do centro e a de rodar; **Rodar** 30 no cartão 2; clicar num lado e
  escolher paralelas.
  **Esperado:** as zonas de dentro vão com a área; as de fora, as que
  atravessam o contorno, as bases e o ponto de calibração ficam; o ângulo das linhas só muda ao alinhar.
- ☐ Ctrl+Z várias vezes, Ctrl+Y e Ctrl+Shift+Z; e um Ctrl+Z logo a seguir a mudar a altura.
  **Esperado:** cada passo desfaz-se e refaz-se pela ordem, e o mapa diz qual foi («Anulado: base B
  posta»); a altura não volta atrás; num campo em que se
  está a escrever, as teclas são do campo; uma edição nova deita fora o que havia por
  refazer.
- ☐ Cada ferramenta da barra: activá-la e carregar em Esc; outra vez, e clicar no
  botão dela. **Pelo centro**: pôr o rectângulo, clicar noutro sítio, Esc.
  **Esperado:** a ferramenta larga-se e a área fica; o segundo clique muda o
  centro, e uma linha em baixo di-lo enquanto a ferramenta está activa.
- ☐ Com área, **Polígono** e um clique no mapa; esperar um segundo e recarregar a
  página. Outra vez, e Esc. Outra vez, e concluir; Ctrl+Z.
  **Esperado:** a meio do desenho a área de antes vê-se esbatida e sem pegas;
  ao recarregar e com Esc está lá, com as zonas; concluído, fica a nova, e um
  Ctrl+Z traz a de antes.
- ☐ **Polígono**, três cliques; abrir a Configuração e carregar em Backspace,
  Delete, Ctrl+Z e Esc. O mesmo com a Ajuda (depois de clicar num tema), a
  checklist e a gaveta do cartão 2.
  **Esperado:** a janela ou a gaveta fecha-se com o Esc e os três vértices
  continuam lá; só o Esc seguinte cancela o desenho.
- ☐ **Guardar projecto**, arrastar um vértice, e **Abrir projecto** com o ficheiro
  guardado: Cancelar; outra vez, e **Abrir sem guardar**; Ctrl+Z. Outra vez, e
  **Guardar primeiro**.
  **Esperado:** ao lado do nome, «em ficheiro» depois de guardar e «só no browser»
  depois de arrastar; cancelar não muda nada; o Ctrl+Z traz o vértice arrastado;
  «Guardar primeiro» descarrega o ficheiro e abre o outro. Com tudo guardado, abre
  sem perguntar. Com tudo guardado, marcar um voo feito passa também a «só no browser»,
  e **Abrir projecto** pergunta, dizendo que são voos ou a checklist.
- ☐ **Rodar** (cartão 2) 270 e Enter; 360 e Enter. Num rectângulo, **Orientação** 400
  e −20.
  **Esperado:** roda −90° e o campo mostra −90; 360 não roda; a orientação fica em 40
  e em 340.
- ☐ **Polígono** com três cliques em linha, e concluir; mais um clique fora da linha, e
  concluir. Num triângulo, arrastar um vértice até ao lado oposto.
  **Esperado:** a primeira vez não se conclui e a mensagem diz o mínimo (25 m² e 1 m); os
  vértices ficam; a segunda conclui-se. O vértice arrastado volta ao sítio.
- ☐ Janela a 1000 × 600 (ou zoom do browser a 150 %), métricas abertas; clicar num vértice de
  baixo da área; na caixa, trocar entre PT-TM06 e WGS84.
  **Esperado:** as coordenadas lêem-se inteiras; a caixa não tapa o vértice nem a barra de
  desenho.
- ☐ Com um .zip estragado: importá-lo como área, como camada de referência e, no
  **Corredor**, como eixo.
  **Esperado:** a mensagem diz que o shapefile não se lê e como o exportar outra vez.
- ☐ Arrastar um vértice para cima do vizinho.
  **Esperado:** volta ao sítio, e a mensagem pede 0,5 m entre eles.
- ☐ Mudar para **EN** com o mapa à vista.
  **Esperado:** no canto, «Imagery © Esri, Labels © Esri»; na caixa do vértice, «WGS84 (degrees)».
- ☐ Com uma base dentro da área, afastar o mapa até a área ficar mais pequena do que o pino, e
  arrastar a pega de mover. A 1024 px de largura, arrastar o mapa até o lado norte da área
  ficar por baixo das métricas.
  **Esperado:** a pega está ao lado do pino, e move a área e não a base; a de rodar passa para
  outro lado da área.
- ☐ **Polígono**, um vértice, e clicar na escala do mapa e na atribuição.
  **Esperado:** nenhum põe um vértice.
- ☐ Janela a 1024 px de largura. **Polígono**, «Por coordenadas…», e escrever quatro pontos com
  500 m entre eles; concluir. Desenhar outra área pequena, a meio do mapa.
  **Esperado:** cada vértice fica à vista, por cima da barra; a área acabada vê-se toda, ao lado
  dos cartões; com a segunda, que já se via, o mapa não se mexe.
- ☐ Seleccionar um vértice e abrir o «?» ao lado do sistema de coordenadas; com um desenho a meio, abrir o da barra
  das medidas: os dois dizem quanto as distâncias diferem das coordenadas PT-TM06.
- ☐ Área em blocos com bases; **Marcar feito** num voo (Operação do dia);
  mover a área.
  **Esperado:** «Perder voos marcados feitos?», com quantos e quais; «Cancelar» deixa
  a área e a marca; «Continuar» muda a área e o voo volta a estar por voar. O mapa
  mostra o chão já voado às riscas verdes, com o nome do voo, e os voos novos em cima
  dele dizem «já voado N %», também na operação do dia; a legenda esconde-o.
- ☐ Mover um vértice com as setas, com todos os voos em quadrados feitos, e **Continuar** a cada pergunta.
  **Esperado:** volta a perguntar só quando a seta chega a mais voos, e nunca pelos mesmos.
- ☐ Mover a área, marcar os voos feitos, e Ctrl+Z.
  **Esperado:** pergunta; «Cancelar» deixa a área e as marcas, e o Ctrl+Z seguinte volta a perguntar.
  Depois de um «Continuar», o Ctrl+Z traz as marcas sem perguntar.
- ☐ P1 em «Bateria», seguir terreno ligado, um MDT importado e os voos feitos; descarregar o relevo
  global, **Cancelar**; recarregar a página.
  **Esperado:** pergunta, e «Cancelar» fica com o ficheiro. Recarregada, um aviso no topo diz os voos
  que deixaram de contar e o ficheiro que falta; importá-lo tira o aviso.
- ☐ Gravar essa missão num ficheiro, abrir outra, mudar a distância VLOS na Configuração e abrir a
  primeira.
  **Esperado:** o aviso diz os voos e o valor de antes e de agora; **Repor** devolve as marcas. No
  magnetómetro, os voos ficam fixos, sem aviso.
- ☐ Dois separadores com a mesma missão: num, mudar o sensor e deixar a pergunta aberta; no outro,
  marcar mais voos; no primeiro, **Continuar**.
  **Esperado:** mostra a lista nova antes de mudar.
- ☐ Com o browser a 1366 × 768, abrir a **Operação do dia** numa missão com 10 ou
  mais voos; depois mudar a altitude com voos feitos e abri-la outra vez.
  **Esperado:** a missão inteira no mapa que sobra, o voo seguinte sem cortes, e a
  lista toda ao alcance da roda do rato, também com os avisos dos registos.
- ☐ Na «Área», margem de 10 %, divisão em quadrados.
  **Esperado:** «Área desenhada» e «Área com margem» nas métricas e no relatório.
- ☐ Clicar num lado da área e em «Linhas paralelas a este lado».
  **Esperado:** as linhas rodam e a barra sai do mapa.
- ☐ Fechar a **Operação do dia** com dois voos feitos; abrir a legenda.
  **Esperado:** os dois ficam no mapa com um visto ao lado do número e as linhas
  esbatidas, no fundo escuro e nas imagens; a legenda tem «Voos feitos» e esconde-os.
- ☐ Preparar a pergunta dos parâmetros: antes de haver voos feitos, gravar um
  **modelo** com outra altitude (um browser limpo não tem nenhum) e voltar à
  altitude de antes. Aeronave M3E, divisão «Linhas», seguir terreno ligado, tempo
  útil de 9 min, uma base e uma zona «Não sobrevoar» dentro da área. Marcar dois
  voos feitos. Depois, um de cada vez, com **Cancelar** e outra vez com
  **Continuar** e Ctrl+Z:
  - a **altitude**, com Enter;
  - o cursor do **ângulo**, arrastado e largado; depois três toques rápidos na
    seta direita;
  - o **sensor**: a M3E só tem um, por isso mudar a aeronave para M4T;
  - a **divisão**;
  - uma **base**, arrastada para longe (perto, os voos podem ficar iguais, e
    então não pergunta);
  - o **nome da missão**; na Configuração, o tempo útil de uma bateria;
  - o **modelo** gravado no início.

  **Esperado:** uma pergunta por gesto, com o que se muda e quantos voos se
  perdem, nunca a meio da escrita. Ao arrastar o ângulo, o número ao lado segue
  o cursor e diz «por aplicar»; os três toques dão uma pergunta, e com
  «Continuar» o ângulo sobe 3°. Cancelada, o campo, o cursor, a lista ou a base
  voltam ao que eram e o foco volta ao campo; o Ctrl+Z, também com o foco no
  campo, repõe o valor e as marcas. Na Configuração, a pergunta abre por cima da
  janela.
- ☐ Com voos feitos, mudar uma coisa que não muda as linhas (a **Inclinação
  do gimbal**, no cartão 3 → «Passagens, câmara e disparo», ou o tempo útil
  em «Quadrícula»).
  **Esperado:** muda logo, sem pergunta.
- ☐ No **Corredor**, com a P1, marcar o voo na checklist; trocar para a L3 com
  **Cancelar** e depois com **Continuar**, e Ctrl+Z. O mesmo com um voo da
  **Órbita**, arrastando o POI.
  **Esperado:** pergunta antes, com o voo e o modo; «Cancelar» deixa tudo como
  estava, com o POI no sítio; o Ctrl+Z traz a marca de volta. Mudar a altura na
  Área não pergunta pela órbita.
- ☐ Um círculo «Não sobrevoar» entre a base e o bloco, grande bastante para
  cortar as duas rectas (da base ao primeiro ponto e do último à base; 80 m de
  raio, por exemplo), seguir terreno ligado; exportar e abrir o KMZ no Pilot 2.
  **Esperado:** a ida e a volta contornam a zona, a tracejado no mapa; o
  preflight diz até que distância da marca se descola; no Pilot 2 vêem-se os
  pontos a mais no início e no fim da rota.
- ☐ Na mesma missão: pôr a base dentro da zona; depois fora dela, mas
  desligar «Seguir o terreno»; depois ligá-lo e remover a base.
  **Esperado:** bloqueio nos dois primeiros casos, cada um com o que mudar
  (dentro da zona, só a base);
  sem base, um aviso.
- ☐ Modo **Face** com a P1 (aeronave M300 ou M400), afastamento de 5 m e 70 % de
  sobreposição; depois subir o afastamento para 15 m. No modo Área, com o mapa
  no zoom máximo, dois pontos de inspecção a cerca de 1 m um do outro e exportar os pontos.
  **Esperado:** o preflight bloqueia os waypoints a menos de 2 m e diz o que
  mudar; com o afastamento maior esse bloqueio sai (pode ficar «A rota
  colide com o terreno», conforme o terreno); os dois pontos não se exportam, e a
  mensagem diz quais são, pelos nomes da lista.
- ☐ Com o dedo: manter premido um vértice um segundo e largar; manter premido e arrastar;
  tocar num vértice e em **Remover vértice**.
  **Esperado:** a primeira vez abre a caixa e nada sai; a segunda move-o; a terceira remove-o.
- ☐ **Só com o teclado**, ao abrir a página: Tab, Enter, Enter; escrever um polígono em «Por
  coordenadas…» e concluir; ir a um vértice, Enter, setas.
  **Esperado:** «Saltar para o mapa» aparece no canto e leva a «Polígono». Com um leitor de
  ecrã, ouve-se «Área concluída: …» e, ao parar as setas, as coordenadas do vértice.
- ☐ **Num tablet real**: arrastar um vértice com o dedo; tocar num ponto
  intermédio; mover e rodar a área; desenhar uma zona.
  **Esperado:** apanha-se a pega certa à primeira, também com dois vértices
  próximos, e o mapa não se desloca. (Nunca foi feito num aparelho real:
  registar o modelo e o browser.)
- ☐ **Com um leitor de ecrã** (NVDA ou Narrador): percorrer a barra de desenho
  com as setas, pôr um vértice pela barra de medidas e ouvir o resultado.
  **Esperado:** cada ferramenta diz o nome e se está activa; os campos dizem o
  que são. (Nunca foi feito: registar o que não se percebe.)

## 22. Gravação, ficheiro de projecto e importação (~8 min)

- ☐ Área em quadrados com uma base; marcar dois voos feitos, assinalar um item
  da checklist de campo e escrever o operador. Com a checklist aberta, **F5**.
  **Esperado:** tudo como estava, na checklist e na Operação do dia.
- ☐ **Guardar projecto**; abrir o ficheiro noutro browser (ou numa janela privada).
  **Esperado:** os dois voos feitos, o item e o operador; o cartão 1 diz que a
  checklist veio com o ficheiro.
- ☐ Nessa janela, marcar um terceiro voo e guardar; abrir esse ficheiro na primeira.
  **Esperado:** três voos feitos, sem pergunta.
- ☐ Escrever outra hora de fim num voo feito e abrir outra vez o mesmo ficheiro.
  **Esperado:** «Qual das checklists fica?», com os voos feitos e os itens de cada
  uma; **Cancelar** não abre nada; as outras duas respostas deixam a que se escolheu.
- ☐ Abrir um projecto da 1.6.0 com o magnetómetro em «Bateria», «Linhas nos dois sentidos» ligada e dois
  voos feitos.
  **Esperado:** os mesmos voos, rótulos e bases, e os dois feitos; o preflight diz que essas linhas
  ficam de fora, e **Dividir de novo** pergunta pelos voos feitos antes de as incluir.
- ☐ Com voos feitos, mudar o lado dos quadrados, **Continuar**, e abrir a checklist.
  **Esperado:** no registo, os voos feitos em cima com «plano anterior» e cada voo
  do plano de agora uma vez; «Importar blocos do plano» não acrescenta linhas.
- ☐ Importar como área um shapefile em Lisboa Hayford-Gauss com `.prj` (ArcGIS ou
  QGIS), e uma camada do mesmo sítio em PT-TM06 como camada de referência.
  **Esperado:** coincidem a menos de 6 m; o cartão diz «EPSG:20790» e o erro.
- ☐ Importar um GeoJSON com a latitude e a longitude trocadas; **Trocar latitude e
  longitude**. **Esperado:** a área no sítio certo.
- ☐ Com uma área e uma base, importar uma área noutro concelho, a mais de 50 km;
  **Importar e retirá-las**; Ctrl+Z. **Esperado:** diz os quilómetros e o nome da
  base; a base sai com a área e volta com ela.
- ☐ Abrir a aplicação em dois separadores com o mesmo projecto; num, mudar a altura
  de voo; voltar ao outro. **Esperado:** um aviso por baixo do cabeçalho com a hora
  e o nome; mudar o que for nele não se grava até se escolher; «Carregar a versão
  mais recente» traz a altura nova.
- ☐ Mudar o nome da missão e fechar o separador de imediato; abrir outra vez.
  **Esperado:** o nome novo. O cabeçalho passa por «a gravar…» antes de «só no browser».
- ☐ Num editor de texto, pôr `"altitude": 9999` num ficheiro de projecto e abri-lo.
  **Esperado:** abre com 1500 m, e a nota de valores corrigidos do cartão 1 di-lo.
  Trocar a longitude de um vértice por 361. **Esperado:** não abre, e diz qual é o vértice.
- ☐ Do mesmo modo, com um ponto de calibração marcado, pôr `"magCalLon": 999`.
  **Esperado:** abre sem o ponto, e a nota di-lo; o preflight pede para o marcar. Aí, **Marcar no
  mapa** deixa o foco no mapa; na gaveta do cartão 3, o ponto escreve-se em coordenadas.
- ☐ No magnetómetro, uma área de 2000 ha com 5 m de espaçamento. **Esperado:** um aviso
  com o número de voos, sem a página parar; **Calcular mesmo assim** calcula-o.
- ☐ Tocar várias vezes seguidas em **Exportar**. **Esperado:** um ficheiro.
- ☐ Na consola do browser, encher o armazenamento
  (`for (let i = 0, n = 1e6; n >= 1;) try { localStorage['x' + i++] = 'x'.repeat(n) } catch { n = n / 2 | 0 }`)
  e marcar um voo feito. **Esperado:** um aviso que não sai, com **Guardar em ficheiro**;
  fechar a página pergunta antes. No fim, apagar as chaves `x…`.

## Registo de execução

| Data | Versão/commit | Executor | Resultado | Notas |
| --- | --- | --- | --- | --- |
|  |  |  |  |  |
