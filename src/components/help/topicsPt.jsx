// Ajuda: os tópicos em português.
import { DISCLAIMER_LINK, Kbd, whatChanged } from './shared.jsx'
import { MIN_WAYPOINT_DIST_M } from '../../mission/limits/terrain.js'

/**
 * @typedef {{id: string, title: string, body?: any, children?: Topic[]}} Topic
 * Um tópico tem o corpo; um grupo tem `children`.
 */

/**
 * Os tópicos em português, pela ordem do índice.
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
            Escolha a <strong>aeronave e o sensor</strong> e ajuste a altura de voo (ou o GSD), a
            velocidade e as sobreposições.
          </li>
          <li>
            Defina a <strong>área</strong>: desenhe-a na barra sobre o mapa (polígono; rectângulo,
            por dois pontos de um lado e a profundidade, ou pelo centro; ou quadrado, pelo centro),
            ou importe KML/GeoJSON/Shapefile (cartão 2). Os «Primeiros passos», sobre o mapa, dizem
            o que falta até exportar.
          </li>
          <li>
            Se há obstáculos ou sítios a evitar, marque as <strong>zonas de exclusão</strong>{' '}
            («Zona», na barra sobre o mapa, ou «Desenhar zona», no cartão 2).
          </li>
          <li>
            Confirme o <strong>relevo</strong> (cartão 2: o global descarrega-se sozinho, ou importe
            um MDT; sem relevo não há exportação) e, se quiser, marque a <strong>base</strong>{' '}
            («Marcar base», no cartão 5 ou na barra sobre o mapa, onde se lê «Base»), divida em{' '}
            <strong>blocos</strong> e planeie <strong>GCPs</strong>.
          </li>
          <li>
            Leia o <strong>preflight</strong>, no cabeçalho: os bloqueios impedem a exportação, os
            avisos dizem o que pode correr mal.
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
        <>
          <p>
            Na «Área» e na «Geofísica» o painel é uma coluna de sete cartões numerados pela ordem do
            trabalho. Alguns têm mais opções numa gaveta ao lado do painel, por cima do mapa, que se
            abre no botão do fim do cartão.
          </p>
          <ul>
            <li>
              <strong>1 Missão</strong> — nome, projecto, aeronave, sensor, RTK, tipo de
              levantamento. Gaveta «Mais opções da aeronave», com a aeronave «Personalizada»: o
              sensor próprio e os enums WPML.
            </li>
            <li>
              <strong>2 Área e relevo</strong> — importar, rodar e limpar a área, as zonas de
              exclusão, as coordenadas, as camadas de referência e o relevo. Com um rectângulo ou um
              quadrado, também as medidas da forma. Gaveta «Datum vertical e mais opções»: a grelha
              de blocos do rectângulo ou do quadrado, a sugestão para o declive e a fonte do relevo.
            </li>
            <li>
              <strong>3 Parâmetros de voo</strong> — altura, velocidade, sobreposições (com LiDAR, a
              lateral e a densidade pretendida), direcção das linhas, margem, prolongamento das
              linhas e terreno, que vem ligado numa missão nova, com uma frase que diz a distância
              entre linhas e entre fotografias, ou a densidade. Gaveta «Passagens, câmara e
              disparo»: oblíqua inteligente, dupla grelha, linha de amarração, gimbal, alinhar com
              um lado, espaçamento manual, tolerância vertical, disparo e rumo; com LiDAR só tem o
              que esse sensor usa. O botão dela realça o que se mudou. Na «Geofísica», o cartão tem
              à vista o objectivo, a altura, o espaçamento, a velocidade, a direcção das linhas e o
              voo de calibração. Fechados, os grupos «Calcular altura e espaçamento» e «Alinhar com
              estruturas ou um lado» e a gaveta «Linhas de controlo, margem e tempos» mostram os
              valores alterados.
            </li>
            <li>
              <strong>4 Divisão em voos</strong> — como a missão se parte por baterias. Gaveta
              «Células e orientação dos blocos», com «Quadrícula» ou «Bateria»: tem também «Anular»
              e «Refazer».
            </li>
            <li>
              <strong>5 Bases e segurança</strong> — a tabela das bases (base, voos, zona, cota), as
              bacias de visão e as acções de segurança. A linha de uma base abre o detalhe dela:
              raio da zona, voos, vista, «Atribuir blocos a esta base» (ou, ainda sem blocos,
              «Mostrar a zona no mapa») e retirar.
            </li>
            <li>
              <strong>6 Extras</strong> — «Pontos de apoio (GCP)» e «Pontos de inspecção», cada um
              no seu botão.
            </li>
            <li>
              <strong>7 Resumo e exportar</strong> — os números da missão e os ficheiros.
            </li>
          </ul>
          <h3>Abrir e fechar</h3>
          <p>
            Os cartões abrem e fecham no título, um de cada vez; fechado, cada um mostra o essencial
            numa linha (ex.: «451.96 ha · relevo global (~30 m)»). À partida está aberto o 2 e,
            quando a área chega, o 3, a menos que já tenha aberto outro; o que deixar aberto (ou
            nenhum) fica lembrado neste aparelho. Um cartão fechado abre-se sozinho quando passa a
            ter o que mostrar — um projecto que não abre ou que foi gravado por uma versão anterior
            (1); um erro, um aviso ou a pergunta das coordenadas ao importar a área, ou desenhá-la
            (2); marcar uma base ou escolhê-la no mapa (5); marcar pontos de inspecção (6) —, sem
            mudar o que fica lembrado. Só há uma gaveta aberta de cada vez; fecha no ✕ ou com{' '}
            <Kbd>Esc</Kbd>.
          </p>
          <p>
            Os outros modos usam o mesmo aspecto, também com uma secção aberta de cada vez. Em
            todos, o «?» ao lado de um campo ou de um título abre a explicação dele por baixo; os
            avisos, os estados e os valores desta missão estão sempre à vista.
          </p>
        </>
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
              (ortomosaico)», a «Oblíqua inteligente» com a P1 e o M4T (cinco direcções numa só
              grelha; é o Pilot 2 que desenha as linhas) e os <strong>pontos de inspecção</strong>{' '}
              como camada extra: marque-os no mapa («Marcar pontos de inspecção», no botão «Pontos
              de inspecção» do cartão 6 ou na barra sobre o mapa, onde se lê «Inspecção»), edite
              etiqueta/rumo/pitch/foto, reordene por arrasto ou «Sugerir ordem», e exporte como
              missão própria.
            </p>
          ),
        },
        {
          id: 'tipo-geofisica',
          title: 'Geofísica',
          body: (
            <>
              <p>
                <strong>Geofísica</strong> — o levantamento com o magnetómetro MagDrone R3, no
                Matrice 300 RTK ou no Matrice 400. Usa os cartões da «Área» e escolhe sozinha o
                sensor e a divisão por «Bateria». «Seguir o terreno» é obrigatório: sem ele, a
                exportação fica bloqueada.
              </p>
              <ul>
                <li>
                  <strong>Objectivo</strong> (cartão 3) — uma frase diz se a altura e o espaçamento
                  são adequados. Em «Calcular altura e espaçamento», indique a «Fonte mais pequena»:
                  a aplicação propõe os dois valores, que só o botão «Aplicar altura e espaçamento»
                  aplica.
                </li>
                <li>
                  <strong>Linhas de controlo</strong> — perpendiculares às do levantamento, para
                  nivelar os dados. Estão na gaveta «Linhas de controlo, margem e tempos».
                </li>
                <li>
                  <strong>Voo de calibração</strong> — um oito nos rumos das linhas e do controlo.
                  Marque o centro com «Marcar no mapa», num ponto onde o campo magnético varie
                  pouco; sem ponto, a missão sai sem ele.
                </li>
              </ul>
              <p>
                Com bases marcadas, a calibração é um <strong>voo à parte</strong>, o primeiro da
                lista: descola da base mais próxima da figura e volta a ela. Descole mesmo nessa
                base, porque as alturas contam do chão de lá. Se a figura não se vê inteira da base,
                o preflight avisa e propõe <strong>Descolar do ponto de calibração</strong>: leva a
                aeronave a esse ponto e descola lá. Sem bases, a figura vai à cabeça do primeiro
                voo; em «Quadrícula» ou com uma grelha importada fica fora da missão, e o cartão 3
                di-lo e exporta-a à parte. No mapa a figura vê-se a magenta, com o nome do seu voo;
                a tracejado, se ficar fora da missão. O ponto também se escreve em coordenadas, em
                «Mais opções» do cartão 3. Para os outros dias de campo, «Exportar só o voo de
                calibração (KMZ)» dá-a sozinha.
              </p>
            </>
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
              no alvo; em «Geometria da órbita» defina raio (ou «GSD pretendido no alvo»), níveis e
              passo, e os anéis aparecem vistos de lado, com os pontos por volta e o gimbal por
              nível. Captura em fotografia (anéis, uma foto por waypoint), vídeo (espiral contínua a
              gravar, com o gimbal a rodar sem degraus) ou{' '}
              <strong>várias inclinações (com paragem)</strong>: a aeronave pára em cada ponto e
              tira uma foto por inclinação (por omissão −45°, 0° e o limite do gimbal menos 5°). No
              resumo, exporta a missão única («Exportar para o Pilot 2», o mesmo botão do cabeçalho)
              ou um KMZ por nível (ZIP); «O que vai no KMZ» diz o que cada ficheiro leva, com os
              nomes do WPML. Como a face, pode descolar numa base.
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
              «Voos e baterias» junta os círculos em blocos, um por bateria, e «Exportar para o
              Pilot 2» descarrega um KMZ por bloco, num ZIP. «Exportar a rota num só KMZ» fica à
              parte: não cabe numa bateria, e a missão retoma-se no comando depois da troca.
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
              bateria» corta o eixo em troços que cabem na bateria, com a ida e a volta à base se
              houver alguma marcada; a tabela dá cada voo com a sua base, o tempo no troço e com a
              deslocação; cada voo descola da base mais próxima e sai num KMZ próprio (ZIP). Com
              relevo carregado, «Seguir o terreno» (secção «Relevo») põe cada passagem sobre o seu
              próprio solo; a área e o corredor partilham o mesmo MDT.
            </p>
          ),
        },
      ],
    },
    {
      id: 'desenho',
      title: 'Desenhar a área e as zonas',
      children: [
        {
          id: 'desenhar',
          title: 'Desenhar a área',
          body: (
            <>
              <p>
                As formas estão na barra sobre o mapa: <strong>Polígono</strong>,{' '}
                <strong>Rectângulo</strong> e <strong>Quadrado</strong>. Uma área também se importa,
                no cartão 2.
              </p>
              <h3>Polígono</h3>
              <ul>
                <li>
                  <Kbd>Clique</Kbd> — põe um vértice.
                </li>
                <li>
                  <Kbd>Clique no primeiro vértice</Kbd> (com 3 ou mais), <Kbd>Duplo clique</Kbd>{' '}
                  (esquerdo ou direito) ou «Concluir» — fecha o polígono.
                </li>
                <li>
                  <Kbd>Backspace</Kbd> ou <Kbd>Ctrl+Z</Kbd> — tira o último vértice.
                </li>
                <li>
                  <Kbd>Esc</Kbd> — cancela o desenho.
                </li>
              </ul>
              <p>
                Com uma área já no mapa, ela fica no projecto, esbatida, até concluir a nova: o que
                se grava ou se exporta entretanto é a de antes. Cancelar deixa-a como estava;
                concluir põe a nova no lugar dela, e um <Kbd>Ctrl+Z</Kbd> traz a de antes.
              </p>
              <p>
                Uma área precisa de pelo menos 25 m² e 1 m de largura. Com os vértices quase em
                linha não se conclui, e o desenho fica para o acertar.
              </p>
              <h3>Rectângulo por um lado</h3>
              <ol>
                <li>
                  Clique em dois pontos para o primeiro lado, a linha de base: ao longo de uma
                  estrada ou de uma estrutura, por exemplo.
                </li>
                <li>
                  Puxe para o lado que quer e clique: é a profundidade. Também se escreve, com{' '}
                  <Kbd>Enter</Kbd> no fim; «Outro lado», na barra das medidas, troca o lado.
                </li>
              </ol>
              <p>
                <Kbd>Backspace</Kbd> volta um passo atrás. Cada lado tem pelo menos 10 m.
              </p>
              <h3>Pelo centro</h3>
              <p>
                Com a ferramenta «Rectângulo» aberta, <strong>Pelo centro</strong>, no cartão 2,
                põe-no à volta de um ponto: clique no centro e acerte as medidas no cartão. A
                escolha vale até fechar a página. O quadrado é sempre pelo centro.
              </p>
              <p>
                Enquanto a área for um rectângulo ou um quadrado, o cartão 2 tem o comprimento, a
                largura (ou o lado), a orientação e os tamanhos rápidos. A gaveta tem a{' '}
                <strong>grelha de blocos</strong>, que repete a forma em colunas × filas.
              </p>
            </>
          ),
        },
        {
          id: 'medidas',
          title: 'Medidas certas ao desenhar',
          body: (
            <>
              <p>
                Ao desenhar, junto do cursor lêem-se a distância e o azimute do lado em curso. A
                barra das medidas, em baixo no mapa, dá o perímetro e a área. Com bases marcadas,
                vê-se também até onde a aeronave fica à vista de cada uma, e a distância à mais
                próxima.
              </p>
              <ul>
                <li>
                  <strong>Escrever a distância</strong> — com um vértice posto, escreva os metros e
                  aponte a direcção com o rato; <Kbd>Enter</Kbd> põe o vértice.
                </li>
                <li>
                  <strong>Escrever o azimute</strong> — <Kbd>Tab</Kbd> passa da distância ao
                  azimute, e volta. Os dois campos estão também na barra, com «Pôr vértice», para
                  quem está sem rato.
                </li>
                <li>
                  <strong>Ângulos de 45°</strong> — com <Kbd>Shift</Kbd> em baixo, ou com o botão da
                  barra, o lado prende-se a múltiplos de 45° do anterior: assim saem ângulos rectos
                  e lados paralelos. O primeiro lado conta do norte.
                </li>
                <li>
                  <strong>Por coordenadas…</strong> — escreve o vértice seguinte, ou o primeiro, em
                  PT-TM06 ou em graus WGS84. Fica aberto, para uma lista, e o mapa mostra cada
                  vértice.
                </li>
                <li>
                  <Kbd>Backspace</Kbd> apaga primeiro o que escreveu; depois, o último vértice.{' '}
                  <Kbd>Enter</Kbd> sem nada escrito conclui o desenho.
                </li>
              </ul>
              <p>
                As mesmas medidas servem as zonas de exclusão, o eixo do corredor e o pé da face.
                Num círculo, o que se escreve é o raio. A seta da barra recolhe-a e fica só a
                distância e o azimute; o que se escreve continua a valer.
              </p>
              <h3>Distâncias e coordenadas</h3>
              <p>
                As distâncias, as setas, as medidas do rectângulo e as áreas contam-se numa esfera,
                como as do plano de voo. As coordenadas PT-TM06 são de um elipsóide projectado. Por
                isso, em Portugal continental, 1000 m escritos para norte são 998 a 999 m nas
                coordenadas, e para leste 1002 a 1003 m. O azimute conta-se do norte geográfico, que
                chega a afastar-se 1,3° do norte da quadrícula PT-TM06. Para uma medida exacta,
                escreva as coordenadas.
              </p>
            </>
          ),
        },
        {
          id: 'prender',
          title: 'Prender, camadas de referência e régua',
          body: (
            <>
              <h3>Prender a vértices</h3>
              <p>
                Junto de um vértice ou de um lado que já existe, o cursor prende-se a ele (anel a
                âmbar), a desenhar e a arrastar um vértice. <Kbd>Alt</Kbd> solta-o enquanto estiver
                em baixo; «Prender a vértices», na barra das medidas, desliga-o no desenho. O que se
                escreve e os ângulos de 45° mandam mais.
              </p>
              <h3>Camadas de referência</h3>
              <p>
                No cartão 2, mostram no mapa um ficheiro só para ver e prender o cursor: um
                cadastro, caminhos, as linhas de um voo anterior (KML, KMZ, GeoJSON ou shapefile
                .zip). Podem ser várias, e escondem-se na legenda ou no cartão; escondidas não
                prendem. Não entram na área, nas zonas, no plano nem nas exportações, e não se
                gravam no projecto: ao recarregar a página, carregue-as outra vez.
              </p>
              <h3>Importar uma área</h3>
              <p>
                Um shapefile com <code>.prj</code> converte-se sozinho, também do Datum Lisboa, do
                Datum 73 e do ED50; o cartão diz o sistema e o erro que sobra (até 6, 3 e 5 m). Sem{' '}
                <code>.prj</code>, ou com um sistema que a aplicação não conhece, pergunta qual é.
                De um ZIP lêem-se todos os KML, GeoJSON e shapefiles; o cartão diz o que ficou por
                ler. Se a área cai fora de Portugal, longe do que está no mapa ou com a latitude e a
                longitude trocadas, pergunta antes de a aceitar, e também o que fazer às bases e às
                zonas que ficavam longe. De uma missão KMZ vêm o contorno, o nome, a altura e a
                velocidade; a aeronave e o sensor, não.
              </p>
              <h3>Régua</h3>
              <p>
                Na barra sobre o mapa: dois cliques dão a distância e o azimute, sem mexer no
                projecto. <Kbd>Esc</Kbd> limpa a medida e, sem medida, sai da régua.
              </p>
            </>
          ),
        },
        {
          id: 'editar',
          title: 'Editar, mover e rodar a área',
          body: (
            <>
              <h3>Vértices</h3>
              <ul>
                <li>
                  <Kbd>Arrastar um vértice</Kbd> — move-o; <Kbd>arrastar um ponto intermédio</Kbd> —
                  insere um vértice novo; <Kbd>clique direito num vértice</Kbd> — remove-o; com o
                  dedo, toque nele e em «Remover vértice», na caixa (ficam sempre pelo menos 3). Com
                  outra ferramenta na mão (base, pontos, régua), o clique direito não remove nada.
                </li>
                <li>
                  <Kbd>Clique num vértice</Kbd> — selecciona-o (a âmbar). As <Kbd>setas</Kbd>{' '}
                  movem-no 1 m, com <Kbd>Shift</Kbd> 10 m; <Kbd>Delete</Kbd> remove-o;{' '}
                  <Kbd>Esc</Kbd> larga-o.
                </li>
                <li>
                  A <strong>caixa do vértice</strong>, em baixo no mapa, tem as coordenadas dele, em
                  PT-TM06 ou em graus WGS84, e o comprimento e o azimute do lado que lá chega.
                  Escreva e prima <Kbd>Enter</Kbd> ou <strong>Aplicar</strong>: só este vértice se
                  move. <Kbd>Enter</Kbd> num vértice seleccionado leva aos campos.
                </li>
                <li>
                  <strong>Copiar coordenadas</strong> (na caixa e no cartão 2) — a lista dos
                  vértices, para colar numa folha de cálculo.
                </li>
                <li>
                  O contorno a <strong>vermelho</strong>, com um círculo em cada cruzamento, quer
                  dizer que os lados se cruzam: corrija-o antes de exportar. Um vértice não fica a
                  menos de 0,5 m do vértice do lado, arrastado ou escrito.
                </li>
              </ul>
              <h3>A área inteira</h3>
              <ul>
                <li>
                  <Kbd>Arrastar a pega do centro</Kbd> — move a área com as zonas de dentro;{' '}
                  <Kbd>arrastar a de rodar</Kbd>, por cima dela — roda-a. Se um cartão ou uma base
                  as tapava, passam para o lado. Com o foco numa delas, as <Kbd>setas</Kbd> movem 1
                  m ou rodam 1° (com <Kbd>Shift</Kbd>, 10).
                </li>
                <li>
                  <strong>Rodar</strong> (cartão 2) — recebe o ângulo escrito, positivo no sentido
                  dos ponteiros do relógio. Para lá de meia volta fica o mesmo ângulo pelo outro
                  lado: 270 é −90.
                </li>
                <li>
                  As bases, o ponto de calibração e as zonas de fora da área ficam no sítio, e o
                  direcção das linhas não muda.
                </li>
                <li>
                  <strong>Alinhar com um lado</strong> (gaveta do cartão 3, ou um{' '}
                  <Kbd>clique num lado</Kbd> no mapa) — põe as linhas de voo paralelas ou
                  perpendiculares a esse lado.
                </li>
              </ul>
              <h3>Desfazer e refazer</h3>
              <p>
                <Kbd>Ctrl+Z</Kbd> desfaz a última edição da área, das zonas, das células ou das
                bases; <Kbd>Ctrl+Y</Kbd> ou <Kbd>Ctrl+Shift+Z</Kbd> refá-la, enquanto não editar
                mais nada. «Anular» e «Refazer» estão também na gaveta do cartão 4. Os parâmetros de
                voo só entram quando a mudança pôs por voar voos marcados feitos; por isso o mapa
                diz o que cada <Kbd>Ctrl+Z</Kbd> desfez («Anulado: base B posta»).
              </p>
              <p>
                Se há <strong>voos marcados feitos</strong> e a mudança os põe por voar, a aplicação
                diz quantos são e pergunta antes de continuar: na área e nas zonas, mas também num
                parâmetro (a altitude, o espaçamento, o sensor), na divisão, numa base ou ao aplicar
                um modelo. Contam também os voos feitos da face, da órbita, do corredor e do
                circular, que usam a mesma aeronave e o mesmo sensor. O mesmo com um relevo novo ou
                com o <Kbd>Ctrl+Z</Kbd>. O que mudou sem o pedir (a Configuração, com outra missão
                aberta) diz-se num aviso no topo.
              </p>
            </>
          ),
        },
        {
          id: 'zonas',
          title: 'Zonas de exclusão',
          body: (
            <>
              <p>
                Com a área feita, <strong>Desenhar zona</strong> (cartão 2) ou <strong>Zona</strong>{' '}
                (barra sobre o mapa) abre um buraco nela, ou marca um obstáculo fora dela. Cada zona
                tem um número no mapa (Z1, Z2, …), que fica com ela quando desenha, importa ou apaga
                outras e não volta a ser usado no mesmo projecto. No cartão, tem o seu tipo:
              </p>
              <ul>
                <li>
                  <strong>Não levantar</strong> — as linhas partem-se, mas a aeronave pode passar
                  por cima.
                </li>
                <li>
                  <strong>Não sobrevoar</strong> — a rota fica fora dela, à «Distância à zona» (10 m
                  por omissão). Use-a para um obstáculo.
                </li>
              </ul>
              <p>
                Se uma zona «Não sobrevoar» partir a área, só o pedaço maior tem linhas. O outro
                fica às riscas no mapa, com «fora do plano» e os hectares, e o cartão também o diz.
                Para o levantar, faça outra missão.
              </p>
              <h3>Desenhar</h3>
              <ul>
                <li>
                  <strong>Polígono</strong> — os gestos do desenho da área. Nasce «Não levantar».
                </li>
                <li>
                  <strong>Círculo</strong> — clique no centro e à distância do raio, ou escreva o
                  raio. Nasce «Não sobrevoar».
                </li>
                <li>
                  <strong>Faixa</strong> — clique ao longo de uma linha eléctrica ou de uma estrada,
                  com a largura escrita. Nasce «Não sobrevoar».
                </li>
              </ul>
              <p>
                As zonas, também as importadas, editam-se como a área; o caixote do lixo do cartão
                apaga-as e <Kbd>Ctrl+Z</Kbd> desfaz. Uma zona não toca noutra: um vértice encostado
                a outra zona, ou por dentro ao contorno, recua meio metro.
              </p>
              <h3>Fora da área</h3>
              <p>
                Uma casa entre a base e o bloco, ou uma linha eléctrica que atravessa a área,
                desenha-se onde está. Fora da área, ou a atravessar o contorno, a zona fica inteira
                e é sempre «Não sobrevoar»; o cartão diz a que distância está, e no mapa o contorno
                é tracejado. Desenhe a linha eléctrica até onde ela existe: a rota pode dar a volta
                à ponta da zona.
              </p>
              <p>
                Estas zonas não se movem nem rodam com a área, e ficam quando desenha outra. «Limpar
                área» apaga-as. Uma zona «Não sobrevoar» que deixe de caber na área passa para as de
                fora. Uma que atravessa o contorno, marcada «Não levantar», fica só com a parte de
                dentro; marcada outra vez «Não sobrevoar», volta com a forma inteira.
              </p>
              <h3>Importar</h3>
              <p>
                <strong>Importar zonas</strong> (cartão 2) acrescenta os polígonos de um ficheiro à
                área que já existe. Entram «Não levantar»; para a rota não passar por cima, ligue{' '}
                <strong>Marcar como não sobrevoar</strong> antes de as acrescentar: só assim entram
                também as de fora da área, e inteiras as que saem dela. O aviso no mapa conta as
                cortadas, as de fora e as recusadas. Linhas e pontos não dão zona: desenhe uma
                faixa.
              </p>
              <h3>O que a rota faz</h3>
              <p>
                Com <strong>Seguir o terreno</strong> ligado, as ligações entre linhas e a ida e a
                volta da base contornam uma zona «Não sobrevoar», dentro ou fora da área. Nos modos
                Face, Órbita, Corredor e Circular a rota não contorna zonas: se cruzar uma, a
                exportação fica bloqueada; se a ida ou a volta da base cruzarem uma, ou passarem a
                menos da distância pedida, há um aviso. Um regresso a meio do voo vai a direito e
                pode passar por cima.
              </p>
            </>
          ),
        },
      ],
    },
    {
      id: 'teclas',
      title: 'Teclas e gestos',
      body: (
        <>
          <h3>Chegar ao mapa sem rato</h3>
          <ul>
            <li>
              <Kbd>Tab</Kbd> ao abrir a página, e <Kbd>Enter</Kbd> em «Saltar para o mapa» — leva à
              barra de desenho; as <Kbd>setas</Kbd> passam de uma ferramenta a outra.
            </li>
          </ul>
          <h3>A desenhar</h3>
          <ul>
            <li>
              <Kbd>0–9</Kbd> — a distância do lado em metros (num círculo, o raio; num rectângulo já
              com o primeiro lado, a profundidade).
            </li>
            <li>
              <Kbd>Tab</Kbd> — passa da distância ao azimute, e volta.
            </li>
            <li>
              <Kbd>Enter</Kbd> — põe o vértice; sem nada escrito, conclui.
            </li>
            <li>
              <Kbd>Shift</Kbd> — prende a ângulos de 45°; <Kbd>Alt</Kbd> — solta o cursor dos
              vértices e lados.
            </li>
            <li>
              <Kbd>Backspace</Kbd> — apaga o que escreveu; depois, o último vértice.{' '}
              <Kbd>Ctrl+Z</Kbd> também tira o último vértice.
            </li>
            <li>
              <Kbd>Esc</Kbd> — cancela o desenho.
            </li>
          </ul>
          <h3>Com um vértice seleccionado</h3>
          <ul>
            <li>
              <Kbd>Setas</Kbd> — movem-no 1 m; com <Kbd>Shift</Kbd>, 10 m.
            </li>
            <li>
              <Kbd>Delete</Kbd> ou <Kbd>clique direito</Kbd> — remove-o. Com o dedo, «Remover
              vértice», na caixa: um toque longo só o selecciona.
            </li>
            <li>
              <Kbd>Enter</Kbd> — leva às coordenadas dele; <Kbd>Esc</Kbd> — larga-o.
            </li>
          </ul>
          <h3>Com o foco numa pega da área</h3>
          <ul>
            <li>
              <Kbd>Setas</Kbd> — movem a área 1 m ou rodam-na 1°; com <Kbd>Shift</Kbd>, 10.
            </li>
          </ul>
          <h3>Em qualquer altura</h3>
          <ul>
            <li>
              <Kbd>Ctrl+Z</Kbd> — desfaz a última edição; <Kbd>Ctrl+Y</Kbd> ou{' '}
              <Kbd>Ctrl+Shift+Z</Kbd> — refá-la. Num campo em que está a escrever, são do campo.
            </li>
            <li>
              <Kbd>Clique numa célula</Kbd> (divisão «Bateria» ou «Quadrícula»; na «Geofísica», só
              «Quadrícula») — desliga-a ou volta a ligá-la.
            </li>
            <li>
              <Kbd>Esc</Kbd> — larga a ferramenta da barra ou o que está escolhido no mapa, ou fecha
              a gaveta ou a janela aberta. Um clique no botão da ferramenta também a larga.
            </li>
          </ul>
          <p>
            Com uma janela, a checklist ou uma gaveta por cima, as teclas são dela: o que está a
            meio no mapa fica como estava. Com uma gaveta ou a lista do preflight, <Kbd>Ctrl+Z</Kbd>{' '}
            desfaz na mesma as edições, que também se fazem lá.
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
                Quando a missão não cabe numa bateria, escolha no cartão 4 como a partir:{' '}
                <strong>Bateria</strong>, <strong>Voo único</strong> (sem divisão) ou{' '}
                <strong>Outra</strong>, que abre a lista das outras divisões e, com uma delas em
                uso, diz qual. O cartão mostra os voos e os minutos; a «Lista de voos» e «Comparar
                divisões» abrem-se por baixo, e o «?» explica como a divisão corta.
              </p>
              <p>
                Um plano com centenas de voos pode deixar a página parada enquanto se calcula. Antes
                disso, um aviso por baixo do cabeçalho diz quantos voos, linhas e quilómetros daria:
                aumente o espaçamento, reduza a área, ou <strong>Calcular mesmo assim</strong>.
              </p>
              <p>
                <strong>Faixas</strong> (em «Outra») — corta a serpentina por área máxima (faixas
                longas).
              </p>
              <p>
                <strong>Linhas inteiras</strong> (em «Outra») — corta a rota no fim de uma linha,
                com o menor número de voos que cabem no tempo útil. As linhas ficam inteiras: serve
                uma área estreita. Não olha à distância VLOS; se um voo a exceder, o cartão e o
                preflight avisam.
              </p>
              <p>
                <strong>Blocos personalizados</strong> (em «Outra») — só na «Geofísica»: corta a
                área em faixas na perpendicular às linhas e cada faixa em voos, pelo tempo útil e
                pela distância VLOS, com a forma e o comprimento que definir. «Bateria» faz o mesmo
                ali, com os dois automáticos.
              </p>
              <p>
                <strong>Bateria</strong> — blocos dimensionados pelo{' '}
                <strong>tempo útil por voo</strong> (com a deslocação de uma base num canto do bloco
                e o «Lado máx. (VLOS)»). Escolha o tipo de bateria e acerte o tempo útil para as
                condições do dia; já inclui a reserva com que aterra, nada é descontado por cima. Os
                blocos são rectangulares e seguem as linhas, recortados pela área, no menor número
                de voos de duração semelhante; se os quadrados iguais servirem melhor, ficam os
                quadrados. Um projecto gravado por uma versão com outra divisão abre com a de agora,
                e o cartão 1 pede para rever os blocos.
              </p>
              <p>
                <strong>Quadrícula</strong> (em «Outra») — quadrados de lado manual sobre o
                polígono, paralelos às linhas ou com a orientação escolhida.
              </p>
              <p>
                <strong>Baterias</strong> — o «?» do resultado tem o mínimo de baterias da área, os
                hectares por bateria e o que fica por usar. <strong>Comparar divisões</strong>{' '}
                planeia a área com cada uma e diz quantas baterias pede («Blocos personalizados» só
                aparece quando não dá o mesmo que «Bateria»); <strong>Usar</strong> escolhe-a e{' '}
                <Kbd>Ctrl</Kbd>+<Kbd>Z</Kbd> desfaz. Os dias precisam dos conjuntos da equipa e dos
                recarregados por dia, na Configuração.
              </p>
              <p>
                <strong>Margem</strong> (cartão 3, 0 a 30 %) — com a área dividida, lê-se pelo bloco
                e nunca pela área inteira: cada bloco alarga metade da percentagem do seu lado para
                cada lado, e dois blocos vizinhos voam em comum essa percentagem do lado (num bloco
                de 500 m, 10 % são 25 m para cada lado e 50 m em comum), para o ajuste entre as
                fiadas de voos diferentes. O tamanho dos blocos por bateria já a conta.
              </p>
              <p>
                <Kbd>Clique numa célula</Kbd> — desliga ou volta a ligar · <Kbd>Ctrl</Kbd>+
                <Kbd>Z</Kbd> — anula a última edição, da área, das células ou das bases (marcar,
                arrastar, retirar, raio, atribuir, propor), pela ordem; <Kbd>Ctrl</Kbd>+<Kbd>Y</Kbd>{' '}
                refá-la.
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
                retire-a no detalhe dela, na tabela do cartão 5).
              </p>
              <p>
                <strong>Propor bases</strong> cobre os blocos que nenhuma base vê dentro da
                distância VLOS, sem mexer nas suas. Com relevo, prefere sítios{' '}
                <strong>planos ou altos</strong> com o rádio livre: a zona de descolagem não pode
                ficar reduzida a menos de metade, cada bloco tem de ter o rádio livre (zona de
                Fresnel, com a vegetação da missão) em 95 % dos pontos, e entre os que servem ganha
                o melhor rádio, a melhor vista, o mais alto e o mais plano; procura também nos altos
                do relevo à volta dos blocos. Se assim ficarem voos mal vistos, aceita também sítios
                com 10 m planos à volta: aí descole junto da marca. Um voo maior do que a distância
                VLOS não se vê de base nenhuma: não se propõe base para ele, e o aviso leva à
                divisão. Nunca escolhe um sítio baixo: uma altura relativa pequena a partir de uma
                base alta fica para o aviso do preflight. Corre em fatias («A propor bases… N %»,
                com «Cancelar»).
              </p>
              <p>
                Cada base é uma <strong>zona</strong> (100 m na Configuração): as alturas dos seus
                blocos referem-se à cota mais baixa da zona, e descolando em qualquer ponto dela
                voa-se entre 0 e +X m acima do planeado. Voos numerados por base: A-1, A-2, B-3.
              </p>
              <p>
                Para passar um bloco a uma base, seleccione-a (o marcador no mapa, ou «Atribuir
                blocos a esta base» no detalhe dela, na tabela do cartão 5) e clique no bloco (o
                rótulo ou a célula); um segundo clique deixa-o lá, Esc ou um novo clique no marcador
                desselecciona. Sem base seleccionada, o clique liga ou desliga a célula. Os voos com
                a base atribuída não mudam ao arrastar uma base:{' '}
                <strong>Atribuir voos à base mais próxima</strong> volta a pô-los no automático.
              </p>
              <p>
                Refeita a divisão (ângulo, lado, bateria, área editada), cada bloco novo herda a
                base escolhida à mão do bloco antigo que cobre pelo menos metade dele, e fica
                desligado se os desligados cobrirem dois terços; o que não passa é dito nos cartões
                5 (Bases e segurança) e 4 (Divisão em voos). Com a área substituída por outra (menos
                de metade em comum) nada passa.
              </p>
            </>
          ),
        },
        {
          id: 'transito',
          title: 'Ida e volta da base',
          body: (
            <>
              <p>
                O preflight e o tempo de cada voo contam com o caminho da base ao primeiro ponto da
                rota e do último de volta à base. Marque a base onde vai mesmo descolar.
              </p>
              <p>
                Se esse caminho, a direito, passar por uma zona <strong>«Não sobrevoar»</strong> ou
                perto de mais dela, a aplicação contorna-a: põe pontos a mais no início e no fim da
                rota do KMZ. O contorno vê-se no mapa, a tracejado, e conta no tempo, na bateria e
                na distância VLOS.
              </p>
              <h3>Quando a exportação fica bloqueada</h3>
              <ul>
                <li>
                  A base está dentro de uma zona, ou a menos da distância pedida («Propor bases» não
                  olha para as zonas): mude a base ou reduza a «Distância à zona».
                </li>
                <li>
                  Não há caminho que respeite a distância às zonas: mude a base ou reduza essa
                  distância.
                </li>
                <li>«Seguir o terreno» está desligado: é ele que dá as alturas do contorno.</li>
              </ul>
              <h3>O que a aplicação não controla</h3>
              <ul>
                <li>
                  <strong>Um regresso a meio do voo</strong> (sinal perdido, bateria baixa ou o
                  botão de regresso) é a aeronave que o decide: vai a direito, à altura de regresso,
                  e pode passar por cima da zona. O mesmo ao retomar a missão a meio.
                </li>
                <li>
                  <strong>Descolar longe da marca.</strong> A aeronave vai a direito de onde
                  descola. Com zonas por perto, o preflight diz até que distância da marca pode
                  descolar.
                </li>
                <li>
                  <strong>Voos sem base marcada.</strong> A aplicação não sabe por onde a aeronave
                  vai, e avisa.
                </li>
              </ul>
              <p>
                Nos modos Face, Órbita, Corredor e Circular este caminho não se contorna: o
                preflight avisa. Nada disto foi ainda voado.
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
              maior anel com um desnível até 10 m (o máximo da Configuração) e o preflight avisa. A
              distância VLOS e a deslocação medem-se do pior ponto da zona: o vértice mais afastado
              do bloco mais r. No mapa, a base escolhida (um clique no marcador) mostra a zona a
              cheio e, se foi reduzida, o raio pedido a tracejado — o mesmo esquema da Configuração.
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
              voo a partir de 5 % do bloco («O relevo tapa 18 % do voo A-3: há um obstáculo a cerca
              de 420 m da base A.», ou «O relevo pode enfraquecer o sinal de rádio…»). Um MDT e o
              relevo global não têm árvores, edifícios nem escombreiras: some-os em «Vegetação e
              obstáculos» (por missão, a mais de 30 m da base) ou importe o MDS da equipa e marque
              «Este ficheiro é: MDS». A camada liga-se em «Mostrar no mapa», na caixa «Bacias de
              visão» do cartão 5, ou no controlo de camadas do mapa, e fica lembrada neste aparelho.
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
            exportação fica bloqueada. Com «Seguir o terreno», cada waypoint recebe a altura que
            mantém o AGL constante.
          </p>
          <p>
            Para precisão máxima, importe um <strong>MDT GeoTIFF do LiDAR da DGT</strong> (50 cm/2
            m) — só a janela da área é lida, mesmo em ficheiros de vários GB. Se as cotas não batem
            com as do relevo global, por estarem em pés ou em centímetros, a aplicação pergunta
            antes de o usar.
          </p>
          <p>
            A <strong>Vista 3D</strong> mostra as linhas de voo à altura real sobre o relevo (órbita
            com o rato, exagero vertical) e as zonas de exclusão: as de «Não sobrevoar» com um muro
            até à altura do voo.
          </p>
          <p>
            O <strong>perfil de elevação</strong> mostra a que altura do terreno se voa, com a faixa
            da altura pedida, ou a altitude do voo sobre o relevo; da rota toda, de um voo de cada
            vez ou linha a linha. A roda do rato ou dois dedos aproximam, e «Ir ao ponto mais baixo»
            leva à linha onde ele está. A <strong>folga mínima</strong>, onde o voo passa mais perto
            do relevo, fica em destaque: a verde a partir de 30 m, a âmbar de 15 a 30 m e a vermelho
            abaixo de 15 m. Com o magnetómetro a seguir o terreno, que voa mais baixo do que isso, a
            vermelho só o que passa abaixo da altura pedida menos a tolerância.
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
            interruptor (linhas, voos feitos, fotos, bases, GCP…; no mapa, também as bacias de
            visão). «Já voado (outro plano)» aparece quando há voos feitos que o plano já não tem: o
            contorno do que se voou, às riscas verdes, e em cada voo novo a parte dele que já está
            voada. No canto de baixo à direita está a escala, em metros. Com a área dividida em
            células (mosaico ou quadrícula), onde dois blocos vizinhos voam a mesma linha — a margem
            e os prolongamentos das linhas — a linha fica às riscas, nas cores dos dois, com a mesma
            espessura e cortes a 45°: é a sobreposição entre blocos; fora daí, cada bloco continua
            cheio.
          </p>
          <p>
            As <strong>Métricas</strong>, num cartão à direita do mapa, aparecem quando há plano: o
            voo mais longo contra o tempo útil da bateria (com uma barra) e a qualidade, o voo e a
            operação do separador aberto. Com margem, dão a área desenhada e a área com margem, que
            é o que as linhas cobrem. A seta recolhe o cartão num botão com o GSD e os voos; num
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
      id: 'espaco-aereo',
      title: 'Espaço aéreo',
      body: (
        <>
          <p>
            O escudo no cabeçalho abre o mapa nacional das zonas com voo condicionado: as da{' '}
            <strong>ANAC</strong> (aviação, natureza, militares e reservas por NOTAM) e as{' '}
            <strong>capitanias</strong>, no mar e nos rios. Toque no mapa, ou procure uma zona, uma
            capitania ou um concelho, para ver o que se aplica nesse ponto, o que tem de pedir, a
            quem e até que altura. A vermelho estão as zonas proibidas; a laranja, as proibidas
            salvo autorização, como muitas áreas protegidas do ICNF; a amarelo, as que pedem
            autorização ou têm condições. A faixa azul em terra é a margem que conta para a
            capitania. O nome de cada zona da lista realça-a no mapa.
          </p>
          <p>
            Em <strong>O seu voo</strong> escolha o dia e a altura: ficam só as zonas desse dia, e
            as que têm um limite de altura dizem se o voo cabe nele. O preflight não segue este dia:
            usa sempre todas as que vigoram ou estão por começar, e a altura da missão.
          </p>
          <p>
            As zonas vêem-se também no mapa da missão (desligam-se na <strong>Legenda</strong>), e o
            preflight avisa das que a missão toca. Não impedem a exportação: a autorização pode já
            existir.
          </p>
          <p>
            As zonas são uma cópia do ficheiro da ANAC, com a hora no fundo do painel. Para as ter
            em dia, descarregue o ficheiro antes do voo e abra-o em <strong>Abrir ficheiro</strong>:
            fica guardado neste browser, também sem rede. As áreas das capitanias são aproximadas, e
            as regras são as dos editais lidos na data indicada. Que não apareça nenhuma zona não
            quer dizer que se possa voar: confirme na ANAC e nos NOTAM antes do voo.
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
            («Definir na Configuração»), o tempo total, com o que ele conta (as deslocações, os
            minutos no chão), o tempo na missão e o voo mais longo contra o tempo útil. Depois,{' '}
            <strong>A seguir</strong>: o primeiro voo por fazer, com a base, o tempo com a
            deslocação, a parte da bateria, a maior distância à base e a zona de descolagem (a
            âmbar, quando foi reduzida); <strong>Ver no mapa</strong> enquadra o bloco e a base, e{' '}
            <strong>Marcar feito</strong> dá-o por feito. Na <strong>Ordem do dia</strong> há uma
            linha por voo, pela ordem de voo (A-1, B-2, …), com a base e os conjuntos dela, a barra
            do tempo no bloco e da deslocação (mais clara) contra o tempo útil, com um traço nos 90
            %, a percentagem e a maior distância à base; a caixa da linha marca e desmarca o voo, e
            a base mostra-o no mapa. No mapa, o voo em foco fica com o contorno do bloco, um anel na
            base e o rótulo, e cada voo feito com um visto ao lado do número e as linhas esbatidas;
            os vistos ficam no mapa com o painel fechado. «Ajustar o tempo útil» abre a secção 4 do
            painel, onde se acerta o tempo útil por voo para o vento e o frio do dia.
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
            Se o plano mudar depois de haver voos feitos, as linhas deles ficam no registo com{' '}
            <strong>plano anterior</strong> por baixo do número: são história, e não contam para o
            voo que hoje tem o mesmo rótulo. As linhas por fazer em que ninguém escreveu saem, e
            cada voo do plano de agora aparece uma vez. Um voo feito que mudou de rótulo diz o de
            agora («agora A-2»).
          </p>
          <p>
            Nas divisões em blocos, por linhas e por área máxima, uma zona nova, um contorno maior,
            uma base movida ou outra bateria deixam os <strong>voos feitos fixos</strong>: ficam
            como se voaram, com o mesmo rótulo, e só o resto da área se divide de novo. Cada voo
            novo fica de um só lado do chão já voado, sem o atravessar, e com o magnetómetro leva as
            suas linhas de controlo; se não houver por onde, o preflight diz qual é o voo. O cartão
            da divisão diz quantos são, e <strong>Dividir tudo de novo</strong> refaz a área
            inteira.
          </p>
          <p>
            Fora disso, mexer na área, num parâmetro de voo ou na divisão muda os voos, e um voo
            feito com outras linhas fica por voar. Antes de isso acontecer, a aplicação diz quantos
            e quais os voos feitos que se perdem e pergunta se continua; <Kbd>Esc</Kbd> cancela, e
            tudo fica como estava, com o valor antigo no campo. Mudar o nome da missão também
            pergunta: cada nome tem a sua checklist e o seu registo, que pode levar para o nome
            novo. Se continuar, <Kbd>Ctrl+Z</Kbd> repõe o que estava e os voos voltam a contar como
            feitos. Sem isso, o mapa continua a mostrar o chão já voado, e o painel avisa quando o
            voo seguinte fica em cima dele.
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
                missão no Pilot 2: os buracos, as partes secundárias e as células desligadas ficam
                de fora (o botão avisa); é o que «Exportar KML da área» escreve com a área num voo,
                e com a área em vários voos está à parte, na seta do botão de exportar, como
                «Polígono da área (KML)». Os GCPs têm o seu KML, e as bases, zonas e blocos o «Bases
                e blocos (KML)».
              </p>
              <p>
                <strong>KML dos blocos</strong> — um KML por bloco, só o polígono, para a missão de
                mapeamento do Pilot 2 (o comando planeia a rota: confirme a altura, o ângulo das
                linhas e o tempo): «Todos os blocos (KML, ZIP)» (…_kml.zip, todos soltos) ou «Blocos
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
                (missao_area-tf_A-1.kmz, que é o que o Pilot 2 mostra), pela ordem de voo. Com
                várias bases marcadas e uma rota só, o nome também o leva: descole dessa base, que
                as alturas e a rota do ficheiro só valem dali.
              </p>
              <p>
                <strong>Exportar voos</strong> (cartão 7, Resumo e exportar) — dois pares iguais,
                KMZ e KML. KMZ: «Todos os voos (KMZ, ZIP)» (…_voos.zip, todos soltos), «Voos por
                base (KMZ, ZIP)» (…_voos-por-base.zip, uma pasta por base: com vários pilotos, cada
                um leva as pastas das suas bases) ou «Um voo (KMZ)»; KML: o polígono de cada bloco,
                todos ou por base (acima).
              </p>
              <p>
                O botão de exportar do cabeçalho é partido: a parte principal é a do fim do cartão
                7, o mesmo botão (com bases descarrega o ZIP por base, sem bases o de todos, e a
                dica diz qual); a <strong>seta</strong> ao lado abre «Exportar KML da área» (e, com
                a área em vários voos, «Polígono da área (KML)»), em todos os separadores, e as
                outras exportações do separador aberto, com os nomes, as dicas e as acções do painel
                — na área, com a área em vários voos, as de «Exportar voos» (menos «Um voo», que
                pede a escolha do voo); na órbita, o KMZ por nível; no circular em vários voos, a
                rota num só KMZ.
              </p>
              <p>
                A <strong>checklist de campo</strong> traz, em «Fichas por base», a folha A4 de cada
                base: coordenadas com um código QR que abre o ponto nos mapas do telemóvel, zona,
                cota, voos com os ficheiros, baterias, os críticos da descolagem e o registo do voo
                para preencher à mão; abre-se no cartão da base e imprime-se uma a uma ou todas
                («Imprimir as N fichas», uma página por base; uma base com muitos voos, que não cabe
                numa página nem com a letra reduzida, sai em várias, numeradas no rodapé, com a
                tabela dos voos partida entre linhas).
              </p>
              <p>
                O registo de voos da checklist recebe as horas que o planeador marca, mesmo com a
                checklist aberta noutro separador do browser; com duas checklists abertas, cada uma
                junta o que a outra gravou.
              </p>
              <p>
                O <strong>relatório</strong> e as fichas são os do separador aberto. O relatório
                traz os parâmetros do sensor em uso, as zonas de exclusão, os voos já feitos e a
                ficha de cada base; «Bases e blocos (KML)» leva as bases, as zonas e os blocos com o
                rótulo do voo para o Google Earth ou o telemóvel. No relatório, cada base fica numa
                linha da tabela «Voos por base», com o que é comum a todos os voos por cima, e as
                fichas inteiras abrem-se no botão por baixo dela; o relatório imprime-se em A4, em
                branco, sem a barra de cima.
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
                <strong>Intervalo de disparo manual</strong> (cartão 3, gaveta «Passagens, câmara e
                disparo», grupo «Disparo, paragens e rumo») — em metros com «Distância» e
                «Waypoint», em segundos com «Tempo»; escreve-se no cartão, no lugar da sobreposição
                frontal, e o painel diz a sobreposição frontal que resulta e o ficheiro leva o valor
                escrito. <strong>Rumo da aeronave: fixo</strong> — todos os waypoints com o mesmo
                rumo, para oblíquas sempre viradas para o mesmo lado.
              </p>
              <p>
                <strong>Limite da câmara</strong> — cada câmara tem um intervalo mínimo entre fotos
                (0,7 s na P1). Se o que pediu não couber nele, a aplicação voa mais devagar e di-lo
                por baixo da velocidade. A que escreveu fica guardada e volta a valer quando a
                altura ou a sobreposição a deixarem. Se nem a velocidade mínima chegar, ou se a
                câmara for «Personalizada», vê a sobreposição e as fotos que ela consegue, com
                «limite da câmara» e um aviso. Com paragem em cada ponto não há esse limite.
              </p>
              <p>
                <strong>Lente da P1</strong> — a P1 aceita lentes de 24, 35 e 50 mm. Escolha a
                montada em «Lente montada», no cartão da missão: o GSD, a pegada, as linhas e o
                intervalo entre fotos seguem-na. O KMZ não diz a lente ao Pilot 2, por isso
                confirme-a antes de voar; o nome dela vai na checklist e na ficha de campo.
              </p>

              <p>
                <strong>Disparo por waypoint</strong> — em «Disparo por: Waypoint», cada linha é
                densificada em waypoints a passos iguais ≤ intervalo e cada um leva uma acção de
                foto (sem disparo por distância); o prolongamento não fotografa. Com «Seguir o
                terreno», os pontos de foto passam a fazer parte da rota que segue o relevo e cada
                um leva a altura do perfil nesse sítio. Em «Paragem nos waypoints» escolhe-se parar
                só nos cantos das linhas (por omissão) ou em cada ponto.
              </p>
              <p>
                <strong>Só aparece o que o sensor usa</strong> — com a Zenmuse L3 o ficheiro leva o
                gimbal a −90°, as fotos por tempo e o rumo da rota, como o Pilot 2 os escreve, e
                prolonga cada linha pelo menos 30 m com a calibração do IMU ligada. O tamanho e a
                sobreposição frontal das fotos escolhem-se no cartão 1, com os outros parâmetros da
                L3. Um LiDAR que grava por comando próprio não leva disparo nem gimbal. De uma
                câmara para um LiDAR, as sobreposições passam às desse tipo de sensor, e voltam com
                ele.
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
                O projecto grava-se automaticamente neste browser. Isso não é um ficheiro: para o
                arquivar, levar para outro computador ou abrir outro sem o perder, use «Guardar
                projecto». Este e «Abrir projecto» estão no cartão 1 e no{' '}
                <strong>menu do projecto</strong>, o nome da missão no cabeçalho, com «Mudar o
                nome»; ao lado do nome, «a gravar…» por um instante a cada alteração, «só no
                browser» enquanto houver alterações, ou voos marcados como feitos, que não estão em
                nenhum ficheiro, «em ficheiro» quando estão todas, ou «não gravado» quando o browser
                recusa a gravação automática. Um ficheiro que não abre diz porquê no cartão 1 e,
                aberto pelo menu do projecto, também por baixo do cabeçalho.
              </p>
              <p>
                <strong>Abrir projecto</strong> substitui o que está aberto. Se houver alterações,
                ou voos marcados como feitos, que não estão em nenhum ficheiro, pergunta antes:
                «Guardar primeiro», «Abrir sem guardar» ou «Cancelar». Logo a seguir, «Desfazer»,
                por baixo do cabeçalho, ou <Kbd>Ctrl+Z</Kbd> trazem o de antes, enquanto não mudar
                nada no que abriu.
              </p>
              <p>
                O browser guarda um só projecto. Com a aplicação em dois separadores, o que se muda
                num pára a gravação do outro, e um aviso por baixo do cabeçalho pergunta qual fica:{' '}
                <strong>Carregar a versão mais recente</strong> ou <strong>Ficar com esta</strong>.
              </p>
              <p>
                O ficheiro leva o plano, a <strong>checklist de campo</strong> e o{' '}
                <strong>registo dos voos feitos</strong> da missão; o relevo importado não vai nele
                (fica o nome do ficheiro, para o importar outra vez). Ao abrir, a checklist do
                ficheiro junta-se à que este browser tem para a mesma missão: os voos feitos em dois
                computadores ficam todos. Se as duas disserem coisas diferentes do mesmo voo, item
                ou nota, a aplicação pergunta com qual ficar antes de abrir. Um ficheiro de uma
                versão anterior, sem checklist, não mexe na que cá está.
              </p>
              <p>
                Se o browser não tiver espaço ou recusar gravar, um aviso por baixo do cabeçalho
                fica até voltar a gravar: use <strong>Guardar em ficheiro</strong> antes de fechar a
                página.
              </p>
              <p>
                Um valor fora dos limites do seu campo abre no limite mais próximo ou com o valor
                por omissão, e um campo desconhecido sai; a nota do cartão 1 diz cada um. Um
                ficheiro com coordenadas que não existem, ou com um contorno de mais de 5000
                vértices, não abre, e a mensagem diz porquê.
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
          O <strong>preflight</strong> (a pastilha no cabeçalho) abre a lista por cima do mapa. O
          topo diz se se pode exportar e quantos bloqueios e avisos há, um por assunto: vários voos
          com o mesmo aviso contam uma vez, com o pior caso na frase e a tabela em «Ver voos» (ou
          «Ver bases»). As notas vêm fechadas (o clique em «Notas» abre-as). O botão de um item
          resolve-o, pede um clique no mapa ou abre o cartão certo; se muda um parâmetro, di-lo no
          nome. O que a aplicação mudou (o espaçamento, a versão WPML) fica dito numa linha, com
          «Desfazer» ou «Repor». Fecha no ✕ ou com <Kbd>Esc</Kbd>.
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
            superiores da imagem são ainda piores. O espaçamento das linhas continua calculado como
            a nadir, de propósito — o erro é conservador (sobreposição real ≥ pedida).
          </p>
          <p>
            <strong>Waypoints a menos de {MIN_WAYPOINT_DIST_M} m</strong> — a DJI pede mais de 2 m
            entre eles, porque a aeronave salta um ponto mais perto do anterior, e a aplicação
            guarda uma folga. O preflight bloqueia a exportação, em todos os modos. Acontece quando
            se pedem fotografias muito juntas, como numa face a 5 m com muita sobreposição: baixe a
            sobreposição, ou aumente o afastamento ou o raio. Dois pontos de inspecção seguidos tão
            perto também não se exportam.
          </p>
          <p>
            <strong>LiDAR sobre o relevo</strong> — onde o terreno sobe a faixa estreita. O
            preflight bloqueia quando fica chão por varrer e avisa abaixo de 20 % de sobreposição
            lateral no pior ponto; os botões seguem o terreno ou apertam as linhas. No limite da
            área avisa a partir de 5 % por varrer e bloqueia a partir de 20 %, e o botão propõe uma
            margem, outra direcção das linhas ou menos espaçamento. No corredor isto não se
            verifica.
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
              levantamentos magnéticos, divisão em blocos por bateria, seguimento de terreno,
              planeamento de GCPs e exportação KML/WPML optimizada para o DJI Pilot 2 (Mavic 3E,
              Matrice 4T, Matrice 300 RTK, Matrice 400 e perfis personalizados).
            </p>
          ),
        },
        {
          id: 'dados',
          title: 'Dados e serviços',
          body: (
            <ul>
              <li>Imagens de satélite e topónimos © Esri · OpenStreetMap contributors.</li>
              <li>
                Zonas de voo: ANAC. Capitanias: editais da Autoridade Marítima Nacional, linha de
                costa © DGT, limites marítimos da DGRM e rios © OpenStreetMap contributors.
              </li>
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
