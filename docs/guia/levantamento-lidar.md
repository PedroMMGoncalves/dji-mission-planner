# Levantamento LiDAR

Este guia cobre a Zenmuse L3, no Matrice 400, e o YellowScan Mapper+, no Matrice 300 RTK. Planeiam-se no modo «Área», pelos mesmos cartões de qualquer levantamento: o percurso comum está em [Missão de área](missao-de-area.md). Aqui está o que muda com um LiDAR.

**Estado de validação.** Nenhuma missão LiDAR exportada pela aplicação foi ainda voada. O ficheiro da L3 reproduz as acções e os valores de rotas criadas no Pilot 2, mas não foi importado num comando. O estado de cada combinação está em [VALIDACAO.md](../VALIDACAO.md).

## Os dois sensores

| | Zenmuse L3 | YellowScan Mapper+ |
| --- | --- | --- |
| Aeronave | Matrice 400 | Matrice 300 RTK |
| Altura máxima recomendada | 500, 300, 100 ou 50 m, conforme a taxa de impulsos | 100 m |
| Ângulo de varrimento | 80° | 70,4° |
| Impulsos por segundo | 100 000 a 2 000 000 | 240 000 |
| Fotografias | Duas câmaras próprias, planeadas na aplicação | Não |
| Gravação | Vai no KMZ: começa e acaba com as linhas | Comanda-se no próprio sensor |
| Calibração do IMU | Automática, no KMZ | À mão |

## 1. Parta do que precisa de entregar

Decida primeiro a densidade de pontos por m². Um LiDAR dá mais pontos por m² quando se voa mais devagar, com as linhas mais juntas ou com uma taxa de impulsos mais alta.

1. No cartão 1, escolha a aeronave e o payload. As sobreposições passam às de um LiDAR: 50 % entre linhas.
2. No cartão 2, desenhe a área e confirme o relevo.
3. No cartão 3, escolha a altura. Fica abaixo da altura máxima do sensor e acima dos obstáculos, à vista do piloto.
4. Escreva a «Densidade pretendida». A aplicação propõe a velocidade e o espaçamento que a dão com menos voos; nada muda até carregar em «Aplicar».
5. Deixe «Seguir o terreno» ligado, como vem, se o relevo varia. Onde o terreno sobe, a faixa varrida estreita, e uma falha de cobertura bloqueia a exportação.
6. Divida em voos, marque as bases e leia o preflight, como em qualquer missão de área.

As métricas mostram duas densidades. A média é a da área toda, com um só retorno por impulso. A mínima é uma estimativa para o sítio com menos pontos entre as linhas, longe da orla. Com 50 % exactos de sobreposição, a real pode ficar cerca de 30 % abaixo dessa estimativa: se tem uma mínima a garantir, use 55 % ou mais. Com o Mapper+ não há mínima, porque o fabricante só publica a média.

## 2. A aquisição da L3

Os valores da L3 escolhem-se no cartão 1 e vão no KMZ.

### Taxa de impulsos

Uma taxa mais alta dá mais pontos, mas obriga a voar mais baixo:

| Taxa | Altura máxima recomendada | Retornos |
| --- | --- | --- |
| 100 kHz | 500 m | 1, 4, 8 ou 16 |
| 350 kHz (de origem) | 300 m | 4, 8 ou 16 |
| 1000 kHz | 100 m | 1, 4 ou 8 |
| 2000 kHz | 50 m | 4 |

Os 300 m são o limite recomendado para 350 kHz, e não a altura a que se deve voar.

### Varrimento

É a forma como o laser varre o chão. Muda a distribuição dos pontos e a densidade mínima; a densidade média e as linhas ficam iguais.

| Forma | Quando usar |
| --- | --- |
| «Linear» | Topografia e modelos do terreno: pontos mais uniformes e precisos |
| «Estrela» | Floresta e zonas urbanas densas |
| «Não repetitivo» (de origem) | Inventário florestal e linhas eléctricas: troncos e torres mais completos |

As indicações são as do manual da Zenmuse L3.

### Fotografias

A L3 fotografa durante as linhas. A sobreposição pretendida começa em 70 %, que serve para colorir a nuvem e fazer o ortomosaico no mesmo voo. Prefira 80 % para um modelo 3D a partir das fotografias ou com relevo acentuado.

Entre duas fotografias passam pelo menos 2 s. Por isso, cada sobreposição tem uma velocidade máxima, que aumenta com a altura. A 80 m:

| Sobreposição | Velocidade máxima |
| --- | --- |
| 60 % | 13,3 m/s |
| 70 % | 10 m/s |
| 80 % | 6,7 m/s |

O painel mostra os valores para a altura escolhida. A sobreposição e a velocidade, em «Parâmetros de voo», andam ligadas: escolher uma calcula a outra. Ao mudar a altura, mantém-se a sobreposição. As linhas não mudam, mas a densidade de pontos sim: mais devagar, a nuvem fica mais densa.

## 3. Calibração do IMU

### L3: automática

No início da primeira linha de cada voo a aeronave vai e volta 30 m, três vezes, e repete no fim da última. Nas linhas longas pode haver mais uma calibração a meio. Já vai no KMZ e o tempo está contado.

O mapa e a vista 3D marcam cada ponto, com um círculo de 30 m à volta. Confira que não há obstáculos dentro dos círculos, à altura do voo.

Para a fazer à mão, desligue «Calibração do IMU na rota», no cartão 1. Faça-a então no Pilot 2, antes e depois das linhas de cada voo.

### Mapper+: à mão

O KMZ do Mapper+ não leva calibração. Antes e depois das linhas de cada voo, faça o U da YellowScan:

1. 120 m em frente, a 15 m/s, alinhado com o vento.
2. Os mesmos 120 m para trás, sem rodar a aeronave.
3. Outra vez em frente.
4. Volta em U.

Conte com esse tempo na bateria: a aplicação não o inclui. A checklist de campo lembra a figura nos dois momentos.

## 4. Antes de exportar

- Leia o preflight: diz se há chão por varrer, se a altura passa o máximo do sensor e se as fotografias da L3 ficam abaixo da sobreposição pretendida.
- «Linha transversal de amarração», na gaveta do cartão 3, junta uma passagem a cruzar todas as linhas, que ajuda a alinhar as faixas no processamento.
- Imprima a «Checklist de campo»: com um LiDAR traz a base GNSS, o alinhamento estático e as calibrações.
