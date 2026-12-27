// Ajuda: os tópicos em português.
import { DISCLAIMER_LINK, Kbd, whatChanged } from './shared.jsx'

/**
 * @typedef {{id: string, title: string, body?: any, children?: Topic[]}} Topic
 * Um tópico tem o corpo; um grupo tem `children`.
 */

/**
 * Os tópicos em português, pela ordem do índice. Cada parágrafo é um dos da
 * ajuda de sempre, com o mesmo texto.
 * @param {{onShowDisclaimer: (() => void)|null, t: (key: string) => string}} o
 * @returns {Topic[]}
 */
export function topicsPt({ onShowDisclaimer, t }) {
  return [
    {
      id: 'fluxo',
      title: 'Fluxo básico',
      body: (
        <ol>
          <li>
            Escolha a <strong>aeronave e o sensor</strong> e ajuste a altura de voo (ou o GSD alvo),
            a velocidade e as sobreposições.
          </li>
          <li>
            Defina a <strong>área</strong>: desenhe-a na barra sobre o mapa (polígono; rectângulo,
            por dois pontos de um lado e a profundidade, ou pelo centro; ou quadrado, pelo centro),
            ou importe KML/GeoJSON/Shapefile (cartão 2). Os «Primeiros passos», sobre o mapa, dizem
            o que falta até exportar.
          </li>
          <li>
            Confirme o <strong>relevo</strong> (cartão 2: o global descarrega-se sozinho, ou importe
            um MDT; sem relevo não há exportação) e, se quiser, marque a <strong>base</strong>{' '}
            («Marcar base», no cartão 5 ou na barra sobre o mapa, onde se lê «Base»), divida em{' '}
            <strong>blocos</strong> e planeie <strong>GCPs</strong>.
          </li>
          <li>
            <strong>Exporte</strong>: WPML/KMZ (missão completa para o DJI Pilot 2) no botão{' '}
            <strong>Exportar</strong> do cabeçalho, ou KML simples (área) na seta ao lado dele.
          </li>
        </ol>
      ),
    },
    {
      id: 'painel',
      title: 'Painel em cartões',
      body: (
        <p>
          No modo Área o painel é uma coluna de sete cartões numerados pela ordem do trabalho:{' '}
          <strong>1 Missão</strong> (nome, projecto, aeronave, sensor, RTK, tipo de levantamento),{' '}
          <strong>2 Área e relevo</strong>, <strong>3 Parâmetros de voo</strong>,{' '}
          <strong>4 Divisão em voos</strong>, <strong>5 Bases e segurança</strong>,{' '}
          <strong>6 Extras</strong> (GCPs e pontos de inspecção) e{' '}
          <strong>7 Resumo e exportar</strong>. Os cartões abrem e fecham no título, um de cada vez:
          abrir um fecha o que estava aberto, e carregar no título do que está aberto fecha-o (podem
          ficar todos fechados); fechado, cada um mostra o essencial numa linha (ex.: «451.96 ha ·
          relevo global (~30 m)»). À partida está aberto o 2 e, quando a área chega, o 3, a menos
          que já tenha aberto outro; o cartão que deixar aberto (ou nenhum) fica lembrado neste
          aparelho. Um cartão fechado abre-se sozinho quando passa a ter o que mostrar — um projecto
          que não abre ou que foi gravado por uma versão anterior (1); um erro, um aviso ou a
          pergunta das coordenadas ao importar a área, ou desenhá-la (2); marcar uma base ou
          escolhê-la no mapa (5); marcar pontos de inspecção (6) — e fecha o que estava aberto, sem
          mudar o que fica lembrado. O resto de alguns cartões abre numa gaveta ao lado do painel,
          por cima do mapa (só uma de cada vez; fecha no ✕ ou com <Kbd>Esc</Kbd>), no botão do fim
          do cartão, que diz o que ela tem: «Mais opções da aeronave» (1, com a aeronave
          «Personalizada»: o sensor próprio e os enums WPML); «Datum vertical e mais opções» (2: a
          forma centrada num ponto, a sugestão para o declive e a fonte do relevo); «Linhas de voo,
          disparo e câmara» (3: espaçamento manual, margem, prolongamento, disparo, gimbal, rumo,
          dupla grelha, faixa de amarração); «Células e orientação dos blocos» (4, com «Quadrícula»
          ou «Bateria»); «Pontos de apoio (GCP)» e «Pontos de inspecção» (6). No cartão 5 as bases
          estão numa tabela (base, voos, zona, cota): a linha de uma base abre o detalhe dela (raio
          da zona, voos, vista, «Atribuir blocos a esta base» ou, ainda sem blocos, «Mostrar a zona
          no mapa», retirar); as bacias de visão e as acções de segurança estão no mesmo cartão. Os
          outros modos usam o mesmo aspecto, também com uma secção aberta de cada vez. Em todos, o
          «?» ao lado de um campo ou de um título abre a explicação dele por baixo; os avisos, os
          estados e os valores desta missão estão sempre à vista. Na Geofísica, o cartão 3 começa
          pelo objectivo e acaba no voo de calibração, com o resto em «Linhas de controlo, margem e
          tempos».
        </p>
      ),
    },
    {
      id: 'tipos',
      title: 'Tipos de missão',
      children: [
        {
          id: 'tipo-area',
          title: 'Área',
          body: (
            <p>
              <strong>Área</strong> (na barra dos modos, à esquerda do painel) — grelha
              nadir/oblíqua sobre um polígono; inclui a dupla grelha 3D com «Passagem nadir extra
              (ortomosaico)» e os <strong>pontos de inspecção</strong> como camada extra: marque-os
              no mapa («Marcar pontos de inspecção», no botão «Pontos de inspecção» do cartão 6 ou
              na barra sobre o mapa, onde se lê «Inspecção»), edite etiqueta/rumo/pitch/foto,
              reordene por arrasto ou «Sugerir ordem», e exporte como missão própria.
            </p>
          ),
        },
        {
          id: 'tipo-face',
          title: 'Face',
          body: (
            <p>
              <strong>Face</strong> — na secção «Pé da face», clique «Desenhar» e marque o pé da
              face no mapa (o sentido do desenho define a esquerda/direita, e o «Lado do voo»
              escolhe-se aí), ou importe-o de um ficheiro e confirme o lado do voo; conclua com
              «Concluir» ou duplo clique. Em «Parâmetros da face» ajuste altura, afastamento,
              sobreposições e folga mínima: a caixa azul por baixo diz as passagens, o passo
              vertical e o GSD na face, e a pré-visualização mostra a linha de voo afastada e os
              rumos. Nenhuma passagem desce abaixo da altura mínima de segurança de 5 m — com
              afastamentos curtos a imagem é estreita e o painel avisa da parte que fica sem
              cobertura no pé da face. Exporta com rumo fixo e uma foto por waypoint. Numa face com
              cantos, as fotos extra ficam num arco à volta da aresta (do lado de fora) ou
              repartidas antes e depois do vértice (do lado de dentro). Pode esperar em cada foto
              (acção hover) e tirar várias inclinações em cada ponto («Captura»), prolongar as
              pontas meia imagem («Parâmetros da face») e descolar numa base («Descolagem e
              segurança»): as alturas passam a ser relativas a ela. Em todos os modos, a aeronave e
              o sensor escolhem-se na secção 1 do painel, «Aeronave e sensor».
            </p>
          ),
        },
        {
          id: 'tipo-orbita',
          title: 'Órbita',
          body: (
            <p>
              <strong>Órbita</strong> — na secção «Ponto de interesse (POI)», «Marcar POI» e clicar
              no alvo; em «Geometria da órbita» defina raio (ou GSD alvo), níveis e passo, e os
              anéis aparecem vistos de lado, com os pontos por volta e o gimbal por nível. Captura
              em fotografia (anéis, uma foto por waypoint), vídeo (espiral contínua a gravar, com o
              gimbal a rodar sem degraus) ou <strong>várias inclinações (com paragem)</strong>: a
              aeronave pára em cada ponto e tira uma foto por inclinação (por omissão −45°, 0° e o
              limite do gimbal menos 5°). No resumo, exporta a missão única («Exportar para o Pilot
              2», o mesmo botão do cabeçalho) ou um KMZ por nível (ZIP); «O que vai no KMZ» diz o
              que cada ficheiro leva, com os nomes do WPML. Como a face, pode descolar numa base.
            </p>
          ),
        },
        {
          id: 'tipo-circular',
          title: 'Circular',
          body: (
            <p>
              <strong>Circular</strong> — grelha de círculos sobrepostos sobre a mesma área do modo
              Área («Área a cobrir»: o polígono é o mesmo; mudá-lo aqui muda também a missão de
              área, e importa-se aqui ou lá), câmara inclinada e apontada ao centro de cada círculo,
              uma foto por ponto (circlegrammetry). Em «Círculos», raio e sobreposição entre
              círculos dão o número de círculos; a caixa azul sugere a maior sobreposição que não
              acrescenta um círculo («Usar …») e o «?» ao lado dos campos explica a conta. Com
              círculos a mais (máximo 400), o cartão diz o menor raio que cabe, com um botão que o
              aplica. Altura e sobreposição frontal: as da área, ou próprias («Parâmetros de voo»).
              «Voos e baterias» junta os círculos em blocos, um por bateria, e o resumo exporta a
              missão única ou um KMZ por bloco (ZIP).
            </p>
          ),
        },
        {
          id: 'tipo-corredor',
          title: 'Corredor',
          body: (
            <p>
              <strong>Corredor</strong> — para infraestruturas lineares (estradas, condutas, linhas
              de água, linhas eléctricas). Na secção «Eixo e largura», clique «Desenhar o eixo» e
              marque o <em>eixo</em> no mapa (conclua com «Concluir» ou duplo clique), ou importe-o
              de KML, KMZ, GeoJSON ou SHP (.zip): com várias linhas, usa-se a mais comprida. Defina
              a <strong>meia-largura</strong> (distância coberta de cada lado do eixo — a largura
              total é o dobro) e o número de passagens paralelas sai daí, da altura de voo e da
              sobreposição lateral: a caixa azul por baixo diz-o. Em «Parâmetros de voo» escolha o
              disparo por distância ou por waypoint. É <strong>apenas nadir</strong>; altura e
              sobreposições são as da área, ou próprias. Em «Voos e bases», «Divisão em voos: Por
              bateria» corta o eixo em troços que cabem na bateria; a tabela dá cada voo com a sua
              base, o tempo no troço e com a deslocação; cada voo descola da base mais próxima e sai
              num KMZ próprio (ZIP). Com relevo carregado, «Seguir terreno» (secção «Relevo») põe
              cada passagem sobre o seu próprio solo; a área e o corredor partilham o mesmo MDT.
            </p>
          ),
        },
      ],
    },
    {
      id: 'desenhar',
      title: 'Desenhar e editar a área',
      body: (
        <>
          <h3>Desenho do polígono</h3>
          <ul>
            <li>
              <Kbd>Clique</Kbd> — adiciona um vértice.
            </li>
            <li>
              <Kbd>Backspace</Kbd> ou <Kbd>Ctrl+Z</Kbd> — remove o último vértice (também no pé da
              face e no eixo do corredor).
            </li>
            <li>
              <Kbd>Clique no primeiro vértice</Kbd> (com 3 ou mais) ou <Kbd>Duplo clique</Kbd>{' '}
              (esquerdo ou direito) — fecha o polígono.
            </li>
            <li>
              <Kbd>Esc</Kbd> — cancela o desenho.
            </li>
          </ul>
          <h3>Medidas certas</h3>
          <ul>
            <li>
              <strong>Por coordenadas…</strong> (barra em baixo no mapa) — escreve o vértice
              seguinte, ou o primeiro, em PT-TM06 ou em graus. Fica aberto, para uma lista.
            </li>
            <li>
              <strong>Prender a vértices</strong> — junto de um vértice ou de um lado que já existe,
              o cursor prende-se a ele (anel a âmbar). <Kbd>Alt</Kbd> solta-o, também ao arrastar um
              vértice; o botão na barra desliga-o no desenho. O que se escreve e os ângulos de 45°
              mandam mais.
            </li>
            <li>
              <strong>Camadas de referência</strong> (cartão 2) — mostram um cadastro, caminhos ou
              as linhas de um voo anterior (KML, KMZ, GeoJSON ou shapefile .zip), só para ver e
              prender o cursor. Escondem-se na legenda. Não entram no plano nem nas exportações, e
              não se gravam: ao recarregar a página, carregue-as outra vez.
            </li>
            <li>
              <strong>Régua</strong> (barra do mapa) — dois cliques dão a distância e o azimute, sem
              mexer no projecto. <Kbd>Esc</Kbd> limpa a medida.
            </li>
          </ul>
          <h3>Edição da área</h3>
          <ul>
            <li>
              <Kbd>Arrastar vértice</Kbd> — move-o; <Kbd>arrastar ponto intermédio</Kbd> — insere um
              vértice novo.
            </li>
            <li>
              <Kbd>Clique direito num vértice</Kbd> — remove-o (mínimo 3).
            </li>
            <li>
              <Kbd>Clique num vértice</Kbd> — selecciona-o (a âmbar). As <Kbd>setas</Kbd> movem-no 1
              m, com <Kbd>Shift</Kbd> 10 m; <Kbd>Delete</Kbd> remove-o; <Kbd>Esc</Kbd> larga-o.
            </li>
            <li>
              A <strong>caixa do vértice</strong>, em baixo no mapa, tem as coordenadas dele, em
              PT-TM06 ou em graus WGS84, e o comprimento e o azimute do lado que lá chega. Escreva e
              prima <Kbd>Enter</Kbd> ou <strong>Aplicar</strong>: só este vértice se move.{' '}
              <Kbd>Enter</Kbd> num vértice seleccionado leva aos campos.
            </li>
            <li>
              <strong>Copiar coordenadas</strong> (na caixa e no cartão 2) — a lista dos vértices,
              para colar numa folha de cálculo.
            </li>
            <li>
              <Kbd>Arrastar a pega do centro</Kbd> — move a área inteira, com as zonas;{' '}
              <Kbd>arrastar a pega de cima</Kbd> — roda-a. Com o foco numa delas, as{' '}
              <Kbd>setas</Kbd> movem 1 m ou rodam 1° (com <Kbd>Shift</Kbd>, 10). «Rodar», no cartão
              2, recebe o ângulo escrito. As bases ficam no sítio, e o azimute das faixas não muda.
            </li>
            <li>
              <Kbd>Clique num lado</Kbd> — escolhe-o, para pôr as linhas de voo paralelas ou
              perpendiculares a ele. Também em «Alinhar com um lado», no cartão 3.
            </li>
            <li>
              <Kbd>Ctrl+Z</Kbd> — desfaz a última edição da área, das zonas, das células ou das
              bases; <Kbd>Ctrl+Y</Kbd> ou <Kbd>Ctrl+Shift+Z</Kbd> — refá-la, enquanto não editar
              mais nada. Os parâmetros de voo escritos nos campos não entram.
            </li>
            <li>Vértices vermelhos com aviso = auto-intersecção; corrija antes de exportar.</li>
          </ul>
          <h3>Zonas de exclusão</h3>
          <p>
            Com a área feita, <strong>Desenhar zona</strong> (cartão 2) ou <strong>Zona</strong>{' '}
            (barra do mapa) abre um buraco nela, ou marca um obstáculo fora dela.
          </p>
          <ul>
            <li>
              <strong>Polígono</strong> — os gestos do desenho da área. Nasce «Não levantar»: a
              aeronave pode passar por cima.
            </li>
            <li>
              <strong>Círculo</strong> — clique no centro e à distância do raio, ou escreva o raio.
              Nasce «Não sobrevoar».
            </li>
            <li>
              <strong>Faixa</strong> — clique ao longo de uma linha eléctrica ou de uma estrada, com
              a largura escrita. Nasce «Não sobrevoar».
            </li>
          </ul>
          <p>
            As zonas, também as importadas, editam-se como a área; o caixote do lixo do cartão
            apaga-as e <Kbd>Ctrl+Z</Kbd> desfaz. Uma zona não toca noutra: um vértice encostado a
            outra zona, ou por dentro ao contorno, recua meio metro.
          </p>
          <p>
            Uma casa entre a base e o bloco, ou uma linha eléctrica que atravessa a área, desenha-se
            onde está. <strong>Fora da área</strong>, ou a atravessar o contorno, a zona fica
            inteira e é sempre «Não sobrevoar»; o cartão diz a que distância está. Desenhe a linha
            eléctrica até onde ela existe: a rota pode dar a volta à ponta da zona. Estas zonas não
            se movem com a área e ficam quando desenha outra; «Limpar área» apaga-as.
          </p>
          <p>
            <strong>Importar zonas</strong> (cartão 2) acrescenta os polígonos de um ficheiro à área
            que já existe. Entram «Não levantar»; para a rota não passar por cima, ligue{' '}
            <strong>Marcar como não sobrevoar</strong> antes de as acrescentar: só assim entram
            também as de fora da área, e inteiras as que saem dela. O aviso no mapa conta as
            cortadas, as de fora e as recusadas. Linhas e pontos não dão zona: desenhe uma faixa.
          </p>
          <p>
            Com <strong>Seguir terreno</strong> ligado, as ligações entre linhas e o trânsito de e
            para a base contornam uma zona «Não sobrevoar», dentro ou fora da área. Isto é só no
            modo Área: nos outros, a rota não contorna zonas. Descole junto da marca da base: a
            aeronave vai a direito de onde descola. Um regresso a meio do voo (sinal perdido,
            bateria baixa) também é a direito, e pode passar por cima da zona.
          </p>
          <p>
            No modo ponto central, a <strong>grelha N×M</strong> replica a forma em colunas × filas.
          </p>
        </>
      ),
    },
    {
      id: 'voos',
      title: 'Voos e bases',
      children: [
        {
          id: 'divisao',
          title: 'Divisão em voos',
          body: (
            <>
              <p>
                <strong>Faixas</strong> — corta a serpentina por área máxima (faixas longas).
              </p>
              <p>
                <strong>Bateria</strong> — blocos dimensionados pelo{' '}
                <strong>tempo útil por voo</strong> (com a deslocação de uma base num canto do bloco
                e o «Lado máx. (VLOS)»). Escolha o tipo de bateria e acerte o tempo útil para as
                condições do dia; já inclui a reserva com que aterra, nada é descontado por cima. Os
                blocos são rectangulares e seguem as faixas, recortados pela área, no menor número
                de voos de duração semelhante; se os quadrados iguais servirem melhor, ficam os
                quadrados. Um projecto gravado por uma versão com outra divisão abre com a de agora,
                e o cartão 1 pede para rever os blocos.
              </p>
              <p>
                <strong>Quadrícula</strong> — quadrados de lado manual sobre o polígono, paralelos
                às faixas ou com a orientação escolhida.
              </p>
              <p>
                <strong>Baterias</strong> — por baixo, os voos da divisão, o mínimo de baterias da
                área, os hectares por bateria e os dias. <strong>Comparar divisões</strong> planeia
                a área com cada uma e diz quantas baterias pede; <strong>Usar</strong> escolhe-a e{' '}
                <Kbd>Ctrl</Kbd>+<Kbd>Z</Kbd> desfaz. Os dias precisam dos conjuntos da equipa e dos
                recarregados por dia, na Configuração.
              </p>
              <p>
                <strong>Margem</strong> (em «Linhas de voo, disparo e câmara», 0 a 30 %) — com a
                área dividida, lê-se pelo bloco e nunca pela área inteira: cada bloco alarga metade
                da percentagem do seu lado para cada lado, e dois blocos vizinhos voam em comum essa
                percentagem do lado (num bloco de 500 m, 10 % são 25 m para cada lado e 50 m em
                comum), para o ajuste entre as fiadas de voos diferentes. O tamanho dos blocos por
                bateria já a conta.
              </p>
              <p>
                <Kbd>Clique numa célula</Kbd> — desactiva/reactiva · <Kbd>Ctrl</Kbd>+<Kbd>Z</Kbd> —
                anula a última edição, da área, das células ou das bases (marcar, arrastar, retirar,
                raio, atribuir, propor), pela ordem.
              </p>
            </>
          ),
        },
        {
          id: 'bases',
          title: 'Bases de descolagem',
          body: (
            <>
              <p>
                Marque a <strong>base no local real de descolagem</strong> — as alturas WPML são
                relativas a esse ponto; com várias bases, cada bloco descola da zona da sua.
              </p>
              <p>
                <strong>Bases</strong> — «Marcar base» acrescenta A, B, C... (arraste para mover;
                retire-a no detalhe dela, na tabela do cartão 5). «Propor bases» cobre os blocos que
                nenhuma base vê dentro da distância VLOS, sem mexer nas suas. Com relevo, prefere
                sítios <strong>planos ou altos</strong> com o rádio livre: a zona de descolagem não
                pode ficar reduzida a menos de metade, cada bloco tem de ter o rádio livre (zona de
                Fresnel, com a vegetação da missão) em 95 % dos pontos, e entre os que servem ganha
                o melhor rádio, a melhor vista, o mais alto e o mais plano; procura também nos altos
                do relevo à volta dos blocos. Nunca escolhe um sítio baixo: uma altura relativa
                pequena a partir de uma base alta fica para o aviso do preflight. Corre em fatias
                («A propor bases… N %», com «Cancelar»). Cada base é uma <strong>zona</strong> (100
                m na Configuração): as alturas dos seus blocos referem-se à cota mais baixa da zona,
                e descolando em qualquer ponto dela voa-se entre 0 e +X m acima do planeado. Voos
                numerados por base: A-1, A-2, B-3. Para passar um bloco a uma base, seleccione-a (o
                marcador no mapa, ou «Atribuir blocos a esta base» no detalhe dela, na tabela do
                cartão 5) e clique no bloco (o rótulo ou a célula); um segundo clique deixa-o lá,
                Esc ou um novo clique no marcador desselecciona. Sem base seleccionada, o clique
                activa ou desactiva a célula. Refeita a divisão (ângulo, lado, bateria, área
                editada), cada bloco novo herda a base escolhida à mão do bloco antigo que cobre
                pelo menos metade dele, e fica desactivado se os desactivados cobrirem dois terços;
                o que não passa é dito nos cartões 5 (Bases e segurança) e 4 (Divisão em voos). Com
                a área substituída por outra (menos de metade em comum) nada passa.
              </p>
            </>
          ),
        },
        {
          id: 'zona',
          title: 'Zona de descolagem',
          body: (
            <p>
              O operador marca cada base como um ponto, mas no campo descola a 20–100 m dali. Por
              isso cada base é uma <strong>zona</strong> de raio r: 100 m por omissão
              (Configuração), ou um raio próprio de 0 a 500 m no detalhe da base, na tabela do
              cartão 5. O planeamento usa o pior caso: as alturas dos blocos da base referem-se à
              cota <strong>mais baixa</strong> da zona (o centro e anéis a cada 10 m em 16
              direcções), e descolando em qualquer ponto dela voa-se entre 0 e +ganho metros acima
              do planeado (ganho = cota máxima − cota mínima). Junto a uma corta, o raio reduz-se ao
              maior anel com um desnível até 10 m (o máximo da Configuração) e o preflight avisa. O
              alcance visual e o trânsito medem-se do pior ponto da zona: o vértice mais afastado do
              bloco mais r. No mapa, a base escolhida (um clique no marcador) mostra a zona a cheio
              e, se foi reduzida, o raio pedido a tracejado — o mesmo esquema da Configuração.
            </p>
          ),
        },
        {
          id: 'atribuir',
          title: 'Atribuir blocos a uma base',
          body: (
            <p>
              <strong>Atribuir blocos a esta base</strong> — à mão: carregue em «Atribuir blocos a
              esta base» no detalhe da base (abre-se na linha dela, na tabela do cartão 5), ou
              clique no marcador dela no mapa, e clique no mapa nos blocos que quer passar para ela,
              um a um (o rótulo ou a área do bloco); um clique num bloco que já é dela deixa-o lá.
              «Terminar» ou Esc acaba. Nada muda sozinho: só os blocos clicados. Um bloco para lá da
              distância VLOS a partir da base passa na mesma, e o preflight avisa. Ctrl+Z anula um
              clique de cada vez.
            </p>
          ),
        },
        {
          id: 'bacias',
          title: 'Bacias de visão',
          body: (
            <p>
              <strong>Bacias de visão</strong> — com bases, blocos e relevo, cada bloco é visto do{' '}
              <strong>melhor ponto da zona</strong> da sua base (à altura dos olhos da Configuração;
              o painel e a ficha dizem onde ficar, «olhos a 90 m E da base»; com vegetação somada, o
              ponto da base) numa grelha de 25 m, à cota a que a aeronave lá passa. Laranja: atrás
              do relevo; amarelo tracejado: à vista, mas o relevo entra em 60 % da zona de Fresnel
              do rádio (2,4 GHz, da antena do comando) e a ligação pode cair. O preflight avisa por
              voo a partir de 5 % do bloco («Voo A-3: 18 % do bloco fica atrás do relevo visto da
              base A, tapado a ~420 m», ou «sinal de rádio em risco»). Um MDT e o relevo global não
              têm árvores, edifícios nem escombreiras: some-os em «Vegetação e obstáculos» (por
              missão, a mais de 30 m da base) ou importe o MDS da equipa e marque «Este ficheiro é:
              MDS». A camada liga-se em «Mostrar no mapa», na caixa «Bacias de visão» do cartão 5,
              ou no controlo de camadas do mapa, e fica lembrada neste aparelho.
            </p>
          ),
        },
      ],
    },
    {
      id: 'relevo',
      title: 'Relevo, Vista 3D e perfil',
      body: (
        <>
          <p>
            Não há missão sem relevo: o relevo global (~30 m) descarrega-se logo que a área, o eixo,
            a face ou a órbita ficam definidos, e volta a tentar se falhar. Sem relevo sob a rota a
            exportação fica bloqueada. Com «Seguir terreno», cada waypoint recebe a altura que
            mantém o AGL constante.
          </p>
          <p>
            Para precisão máxima, importe um <strong>MDT GeoTIFF do LiDAR da DGT</strong> (50 cm/2
            m) — só a janela da área é lida, mesmo em ficheiros de vários GB.
          </p>
          <p>
            A <strong>Vista 3D</strong> mostra as linhas de voo à altura real sobre o relevo (órbita
            com o rato, exagero vertical).
          </p>
          <p>
            O <strong>perfil de elevação</strong> mostra o terreno sob a rota e a altitude de voo,
            da rota toda ou de um voo de cada vez; a <strong>folga mínima</strong>, onde o voo passa
            mais perto do relevo, fica em destaque: a verde a partir de 30 m, a âmbar de 15 a 30 m e
            a vermelho abaixo de 15 m.
          </p>
        </>
      ),
    },
    {
      id: 'mapa',
      title: 'Legenda e métricas',
      body: (
        <>
          <p>
            A <strong>Legenda</strong>, no canto de baixo do mapa e no de cima da vista 3D, diz o
            que é cada camada, com o símbolo que o mapa desenha (na vista 3D, nas cores da cena, com
            a escala das cotas do relevo e o exagero vertical), e mostra ou esconde cada uma no seu
            interruptor (faixas, fotos, bases, GCP…; no mapa, também as bacias de visão). Com a área
            dividida em células (mosaico ou quadrícula), onde dois blocos vizinhos voam a mesma
            faixa — a margem e os prolongamentos das faixas — a linha fica às riscas, nas cores dos
            dois, com a mesma espessura e cortes a 45°: é a sobreposição entre blocos; fora daí,
            cada bloco continua cheio.
          </p>
          <p>
            As <strong>Métricas</strong>, num cartão à direita do mapa, aparecem quando há plano: o
            voo mais longo contra o tempo útil da bateria (com uma barra) e a qualidade, o voo e a
            operação do separador aberto. A seta recolhe o cartão num botão com o GSD e os voos; num
            mapa estreito começa recolhido, e a escolha fica neste aparelho. Ao importar uma área ou
            abrir um projecto, o mapa enquadra-a por baixo da barra de desenho e à esquerda do
            cartão aberto. Com a área dividida em voos e as bases marcadas, por baixo das métricas
            fica o botão <strong>Operação do dia</strong> (os voos e o tempo total), que abre o
            painel do dia de campo no lugar delas.
          </p>
        </>
      ),
    },
    {
      id: 'operacao',
      title: 'Operação do dia e tablet',
      body: (
        <>
          <p>
            A <strong>Operação do dia</strong> abre-se no botão por baixo das métricas, com a área
            dividida em voos e as bases marcadas, e fica à direita do mapa; enquanto está aberta, as
            métricas e o painel de parâmetros recolhem-se, e o mapa fica só com a missão. Fecha no ✕
            ou com <Kbd>Esc</Kbd>. Em cima, os conjuntos de baterias necessários contra os da equipa
            («Definir na Configuração»), o tempo total com as deslocações (e o tempo na missão) e o
            voo mais longo contra o tempo útil. Depois, <strong>A seguir</strong>: o primeiro voo
            por fazer, com a base, o tempo com a deslocação, a parte da bateria, a maior distância à
            base e a zona de descolagem (a âmbar, quando foi reduzida); <strong>Ver no mapa</strong>{' '}
            enquadra o bloco e a base, e <strong>Marcar feito</strong> dá-o por feito. Na{' '}
            <strong>Ordem do dia</strong> há uma linha por voo, pela ordem de voo (A-1, B-2, …), com
            a base e os conjuntos dela, a barra do tempo no bloco e da deslocação (mais clara)
            contra o tempo útil, com um traço nos 90 %, a percentagem e a maior distância à base; a
            caixa da linha marca e desmarca o voo, e a base mostra-o no mapa. No mapa, o voo em foco
            fica com o contorno do bloco, um anel na base e o rótulo, e cada voo feito com um visto.
            «Ajustar o tempo útil» abre a secção 4 do painel, onde se acerta o tempo útil por voo
            para o vento e o frio do dia.
          </p>
          <p>
            Um voo está feito quando tem a <strong>Hora fim</strong> no{' '}
            <strong>Registo de voos</strong> da checklist de campo: <strong>Marcar feito</strong>{' '}
            escreve lá a hora de agora e desmarcar apaga-a; sem as linhas do plano no registo,
            juntam-se primeiro, como em «Importar blocos do plano». O painel e a checklist usam o
            mesmo registo, guardado neste browser com a checklist da missão: o que se marca num
            vê-se no outro.
          </p>
          <p>
            Mexer na área muda as linhas, e um voo feito com outras linhas fica por voar. Antes de
            isso acontecer, a aplicação diz quantos voos feitos se perdem e pergunta se continua;{' '}
            <Kbd>Esc</Kbd> cancela, e a área fica como estava. A altura, o espaçamento e a divisão
            não perguntam: repor o valor volta a dar os voos como feitos.
          </p>
          <p>
            Num ecrã estreito (um tablet, até 1179 px de largura) o cabeçalho fica numa linha, com
            botões de 44 px: o nome da aplicação só no ícone, e a configuração, a ajuda e a língua
            no menu <strong>⋮</strong> (num tablet ao alto, também as vistas). O painel de
            parâmetros é uma folha que se recolhe no botão ao lado do nome do modo; o botão{' '}
            <strong>Painel</strong>, no fundo da barra dos modos, mostra-o e esconde-o em qualquer
            ecrã, e escolher um modo mostra-o. As métricas começam recolhidas num botão.
          </p>
        </>
      ),
    },
    {
      id: 'exportar',
      title: 'Exportar',
      children: [
        {
          id: 'kml',
          title: 'KML da área e dos blocos',
          body: (
            <>
              <p>
                <strong>Exportar KML da área</strong> (no fim do cartão 7 e na seta do botão de
                exportar) — o par KML do botão da missão, com o mesmo critério: com a área num voo,
                o polígono da área; em vários voos, os KML dos blocos num ZIP, numa pasta por base
                com bases (o mesmo que «Blocos por base (KML, ZIP)») e todos soltos sem elas (o
                mesmo que «Todos os blocos (KML, ZIP)»); o rótulo diz «(ZIP)» e a dica diz qual.
              </p>
              <p>
                <strong>KML da área</strong> — só o anel exterior do polígono, para desenhar a
                missão no Pilot 2: os buracos, as partes secundárias e as células desactivadas ficam
                de fora (o botão avisa); é o que «Exportar KML da área» escreve com a área num voo,
                e com a área em vários voos está à parte, na seta do botão de exportar, como
                «Polígono da área (KML)». Os GCPs têm o seu KML, e as bases, zonas e blocos o «Bases
                e blocos (KML)».
              </p>
              <p>
                <strong>KML dos blocos</strong> — um KML por bloco, só o polígono, para a missão de
                mapeamento do Pilot 2 (o comando planeia a rota: confirme a altura, o ângulo das
                faixas e o tempo): «Todos os blocos (KML, ZIP)» (…_kml.zip, todos soltos) ou «Blocos
                por base (KML, ZIP)» (…_kml-por-base.zip, uma pasta por base, com mapa/ com a base,
                a zona e os blocos).
              </p>
            </>
          ),
        },
        {
          id: 'wpml',
          title: 'WPML (KMZ) e voos',
          body: (
            <>
              <p>
                <strong>WPML (KMZ)</strong> — missão executável com waypoints e disparo automático;
                com blocos activos gera um ZIP com um KMZ por voo, cada um com o nome do voo
                (missao_area-tf_A-1.kmz, que é o que o Pilot 2 mostra), pela ordem de voo.
              </p>
              <p>
                <strong>Exportar voos</strong> (cartão 7, Resumo e exportar) — dois pares iguais,
                KMZ e KML. KMZ: «Todos os voos (KMZ, ZIP)» (…_voos.zip, todos soltos), «Voos por
                base (KMZ, ZIP)» (…_voos-por-base.zip, uma pasta por base: com vários pilotos, cada
                um leva as pastas das suas bases) ou «Um voo (KMZ)»; KML: o polígono de cada bloco,
                todos ou por base (acima). O botão de exportar do cabeçalho é partido: a parte
                principal é a do fim do cartão 7, o mesmo botão (com bases descarrega o ZIP por
                base, sem bases o de todos, e a dica diz qual); a <strong>seta</strong> ao lado abre
                «Exportar KML da área» (e, com a área em vários voos, «Polígono da área (KML)»), em
                todos os separadores, e as outras exportações do separador aberto, com os nomes, as
                dicas e as acções do painel — na área, com a área em vários voos, as de «Exportar
                voos» (menos «Um voo», que pede a escolha do voo); na órbita, o KMZ por nível; no
                circular, o KMZ por bloco. A checklist de campo traz, em «Fichas por base», a folha
                A4 de cada base: coordenadas com um código QR que abre o ponto nos mapas do
                telemóvel, zona, cota, voos com os ficheiros, baterias, os críticos da descolagem e
                o registo do voo para preencher à mão; abre-se no cartão da base e imprime-se uma a
                uma ou todas («Imprimir as N fichas», uma página por base; uma base com muitos voos,
                que não cabe numa página nem com a letra reduzida, sai em várias, numeradas no
                rodapé, com a tabela dos voos partida entre linhas). O registo de voos da checklist
                recebe as horas que o planeador marca, mesmo com a checklist aberta noutro separador
                do browser; tenha uma só checklist aberta de cada vez: duas abertas gravam por cima
                uma da outra o resto do que se escreve. O relatório traz a ficha de cada base;
                «Bases e blocos (KML)» leva as bases, as zonas e os blocos com o rótulo do voo para
                o Google Earth ou o telemóvel. No relatório, cada base fica numa linha da tabela
                «Voos por base», com o que é comum a todos os voos por cima, e as fichas inteiras
                abrem-se no botão por baixo dela; o relatório imprime-se em A4, em branco, sem a
                barra de cima.
              </p>
            </>
          ),
        },
        {
          id: 'disparo',
          title: 'Disparo manual e por waypoint',
          body: (
            <>
              <p>
                <strong>Intervalo de disparo manual</strong> (cartão 3, gaveta «Linhas de voo,
                disparo e câmara», grupo «Disparo e câmara») — em metros com «Distância» e
                «Waypoint», em segundos com «Tempo»; o painel diz a sobreposição frontal que resulta
                e o ficheiro leva o valor escrito. <strong>Rumo da aeronave: fixo</strong> — todos
                os waypoints com o mesmo rumo, para oblíquas sempre viradas para o mesmo lado.
              </p>
              <p>
                <strong>Disparo por waypoint</strong> — em «Disparo por: Waypoint», cada faixa é
                densificada em waypoints a passos iguais ≤ intervalo e cada um leva uma acção de
                foto (sem disparo por distância); o prolongamento não fotografa. Com «Seguir
                terreno», os pontos de foto passam a fazer parte da rota que segue o relevo e cada
                um leva a altura do perfil nesse sítio. Em «Paragem nos waypoints» escolhe-se parar
                só nos cantos das faixas (por omissão) ou em cada ponto.
              </p>
            </>
          ),
        },
        {
          id: 'projecto',
          title: 'Guardar o projecto',
          body: (
            <>
              <p>
                O projecto grava-se automaticamente no browser; use «Guardar/Abrir projecto» para
                arquivar em ficheiro. Estão no cartão 1 e no <strong>menu do projecto</strong>, o
                nome da missão no cabeçalho, com «Mudar o nome»; ao lado do nome, «gravado», ou «não
                gravado» quando o browser recusa a gravação automática. Um ficheiro que não abre diz
                porquê no cartão 1 e, aberto pelo menu do projecto, também por baixo do cabeçalho.
              </p>
              <p>
                <strong>Repor tudo</strong>, nos mesmos dois sítios, recomeça do zero: o nome, a
                aeronave e o sensor, a área, os GCP, as bases, os parâmetros, os outros modos, o
                relevo, o registo de voos e a checklist da missão voltam ao início. Ficam a
                Configuração, os modelos de missão e a língua. Pergunta antes; «Desfazer», por baixo
                do cabeçalho, ou <Kbd>Ctrl+Z</Kbd> trazem tudo de volta, enquanto não se mudar nada
                no projecto novo. À primeira alteração, ou ao fechar o aviso, a reposição fica
                definitiva: o <Kbd>Ctrl+Z</Kbd> nunca apaga o trabalho feito depois dela. Mudar de
                modo não conta. «Limpar área», no cartão 2, apaga só a área.
              </p>
            </>
          ),
        },
      ],
    },
    {
      id: 'seguranca',
      title: 'Acções de segurança',
      body: (
        <p>
          <strong>Acções de segurança</strong> (cartão 5 da área; nos outros modos, numa caixa que
          se abre, em «Descolagem e segurança» na face e na órbita e em «Regresso e segurança» no
          corredor e no circular; as mesmas em todos) — <strong>No fim da missão</strong>: regressar
          ao ponto de descolagem (RTH, por omissão), pairar no último ponto, aterrar no local ou
          voltar ao primeiro waypoint. <strong>Perda de sinal</strong>: interromper a missão e
          regressar ao ponto de descolagem (por omissão), aterrar ou pairar; ou continuar a missão
          até ao fim sem comando (e depois a acção de fim). Vão no KMZ de todos os voos, ficam no
          projecto e a checklist de campo lembra-as; confirme no Pilot 2 que a altura de regresso
          livra o relevo. A <strong>altura de segurança na descolagem</strong> e a{' '}
          <strong>altura de regresso (RTH)</strong> podem ser escritas; vazias, ficam as automáticas
          (30 m; acima do ponto mais alto de cada voo, no mínimo 100 m).
        </p>
      ),
    },
    {
      id: 'preflight',
      title: 'Preflight',
      body: (
        <p>
          O <strong>preflight</strong> (a pastilha no cabeçalho) abre a lista por cima do mapa:
          bloqueios primeiro, depois avisos e, fechadas, as notas (o clique em «Notas» abre-as). O
          botão de um item resolve-o, pede um clique no mapa ou abre o cartão certo; se muda um
          parâmetro, di-lo no nome. Os avisos repetidos do mesmo tipo (a zona reduzida em várias
          bases, os voos longe da base) juntam-se numa tabela, uma linha por base ou por voo. Fecha
          no ✕ ou com <Kbd>Esc</Kbd>.
        </p>
      ),
    },
    {
      id: 'avisos',
      title: 'Avisos que deve compreender',
      body: (
        <>
          <p>
            <strong>«Afastamento não verificado contra o terreno»</strong> (modo Face) — sem um
            GeoTIFF local importado, nada valida a distância à face: os tiles globais (~30 m) não
            têm resolução à escala de uma parede. «Importar um GeoTIFF em Área e relevo», no próprio
            aviso, abre o separador Área. Com um modelo local (MDT/MDS) carregado, a app verifica a
            folga vertical e ao longo do rumo e lista as passagens em conflito — aumentar o
            afastamento resolve.
          </p>
          <p>
            <strong>«Passagens partidas»</strong> (corredor) — onde o eixo curva mais apertado do
            que a distância da passagem ao eixo, a linha desviada dobrar-se-ia sobre si própria e a
            aeronave voaria um laço. A app parte a passagem em troços em vez de a voar dobrada, e
            diz quantos partiram. Nessas zonas a cobertura real é menor do que o corredor desenhado
            no mapa, que mostra sempre a largura <em>pedida</em>: alargue a curva do eixo ou reduza
            a meia-largura se precisar de cobertura contínua.
          </p>
          <p>
            <strong>«GSD (centro da imagem)»</strong> — com o gimbal oblíquo, o GSD mostrado usa a
            distância inclinada ao centro da imagem (a −60° é ~15 % pior do que a nadir); os bordos
            superiores da imagem são ainda piores. O espaçamento das faixas continua calculado como
            a nadir, de propósito — o erro é conservador (sobreposição real ≥ pedida).
          </p>
          <p>
            <strong>LiDAR sobre o relevo</strong> — onde o terreno sobe a faixa estreita. O
            preflight bloqueia quando fica chão por varrer e avisa abaixo de 20 % de sobreposição
            lateral no pior ponto; os botões seguem o terreno ou apertam as linhas. No corredor isto
            não se verifica.
          </p>
        </>
      ),
    },
    {
      id: 'configuracao',
      title: 'Configuração',
      body: (
        <p>
          <strong>Configuração</strong> (roda dentada no cabeçalho), em quatro secções com um índice
          (aeronaves e baterias, zona de descolagem, piloto, ficheiro e dados) — por aeronave, a
          distância VLOS e os tipos de bateria com o tempo útil por conjunto e quantos conjuntos tem
          a equipa e quantos recarrega por dia (para dizer quando a missão precisa de mais voos e de
          mais dias); a altura dos olhos (1,7 m) e do comando (1,5 m) para as bacias de visão;
          guardada no browser, exporta-se e importa-se em ficheiro.
        </p>
      ),
    },
    {
      id: 'mudou',
      title: 'O que mudou',
      body: (
        <>
          <p>
            O projecto grava a versão da aplicação; ao reabri-lo com uma versão mais recente, o
            cartão 1 lista o que mudou no plano desde então (o quadrado ou o voo com o mesmo rótulo
            pode já não ser o mesmo). A mesma lista:
          </p>
          {whatChanged('pt')}
        </>
      ),
    },
    {
      id: 'acerca',
      title: t('help.about'),
      children: [
        {
          id: 'aplicacao',
          title: 'A aplicação',
          body: (
            <p>
              Planeador de missões de mapeamento com drones: grelhas fotogramétricas e LiDAR,
              divisão em blocos por bateria, seguimento de terreno, planeamento de GCPs e exportação
              KML/WPML optimizada para o DJI Pilot 2 (Mavic 3E, Matrice 4T, M300 RTK + P1 e perfis
              personalizados).
            </p>
          ),
        },
        {
          id: 'dados',
          title: 'Dados e serviços',
          body: (
            <ul>
              <li>Imagens de satélite e topónimos © Esri · OpenStreetMap contributors.</li>
              <li>Limites administrativos: CAOP © Direção-Geral do Território (CC-BY 4.0).</li>
              <li>Elevação global: terrain tiles Terrarium (Mapzen/AWS Open Data).</li>
              <li>
                MDT de alta resolução: LiDAR de Portugal Continental © DGT (CC-BY 4.0), via
                importação de GeoTIFF.
              </li>
            </ul>
          ),
        },
        {
          id: 'aviso',
          title: t('disc.title'),
          body: (
            <>
              <p>
                Esta ferramenta apoia o planeamento mas não substitui a validação no DJI Pilot 2 nem
                o cumprimento das regras UAS aplicáveis (categoria aberta: máx. 120 m AGL e voo em
                linha de vista). O piloto é sempre responsável pela operação. Verifique zonas de
                restrição e autorizações necessárias antes de voar.
              </p>
              {onShowDisclaimer && (
                <button type="button" onClick={onShowDisclaimer} className={DISCLAIMER_LINK}>
                  Ler o aviso completo
                </button>
              )}
            </>
          ),
        },
      ],
    },
  ]
}
