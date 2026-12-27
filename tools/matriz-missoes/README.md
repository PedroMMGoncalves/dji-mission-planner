# Matriz de missões

Combina aeronave, payload, modo, divisão, forma da área, opções, ângulo,
bases, alcance visual e relevo; planeia cada combinação com o motor da
aplicação, exporta o KMZ, valida-o e verifica o que o planeador garante. Os
testes unitários verificam casos escolhidos; a matriz encontra os que ninguém
escolheu.

## Correr

```bash
npm run matriz:check           # o subconjunto do CI (740 combinações), comparado com o esperado
npm run matriz:update-golden   # o mesmo, e escreve o esperado
npm run matriz                 # a matriz inteira (49 972 combinações, uma a duas horas e meia)
```

O `matriz:check` leva entre um e dois minutos com 2 trabalhadores. As opções
passam-se depois de `--`:

| Opção | Efeito |
|---|---|
| `--modo=<modo>` | só um modo: `area`, `mag`, `corredor`, `circular`, `face`, `orbita`, `inspeccao` |
| `--so=<texto>` | só as combinações com este texto no identificador; com o identificador inteiro, repete uma |
| `--max=<n>` | uma amostra de `n` combinações, a passo igual |
| `--trabalhadores=<n>` | quantos trabalhadores (por omissão, os núcleos menos um, até 14) |

```bash
npm run matriz -- --modo=mag --max=500
npm run matriz -- "--so=split=blocks|shape=estreita|opt=ov1cal"
```

## Ler o resultado

Primeiro as contagens por modo, depois as classes de achados: quantas
combinações a têm, a mais simples, o pormenor e o maior valor em metros. O
pormenor de todas fica em `.cache/matriz-missoes/resultados.jsonl` (fora do
git), uma linha por combinação com achados.

| Gravidade | O que quer dizer |
|---|---|
| `ERRO` | o motor falhou uma garantia; o comando sai com 1 |
| `ACEITE` | um `ERRO` conhecido, coberto por uma regra de `aceites.mjs` |
| `AVISO` | a missão voa-se, com um limite que o operador tem de saber |
| `RECUSA` | a aplicação não deixa planear ou exportar a combinação |

Uma combinação conta uma vez por classe, mesmo que vários voos a tenham.

## O esperado

`docs/validacao/matriz-missoes/esperado.json` guarda as contagens do
subconjunto. O `matriz:check` falha quando uma muda e mostra a classe, o antes
e o depois e até cinco combinações. Se a mudança é a que se queria,
`npm run matriz:update-golden` e o diff vai no commit, explicado. Com um
`ERRO`, o ficheiro não se escreve: corrige-se o motor, corrige-se a
verificação, ou aceita-se em `aceites.mjs` com a razão e um limite.

O subconjunto (`subconjunto.mjs`) é sempre o mesmo: todos os pares de valores
de cada modo, os trios divisão × forma × ângulo na área e divisão × forma ×
opção no magnetómetro, e uma lista de combinações no limite.

## Waypoints a menos de 2 m

A aeronave salta um waypoint a menos de 2 m do anterior (#283). Um par assim é um
`ERRO`, `waypoints-a-menos-de-2m`: o motor não os produz. A excepção são os parâmetros
que pedem fotografias mais perto do que isso (uma órbita de 5 m de raio com 80 % de
sobreposição, uma fachada a 5 m com 70 %): são uma `RECUSA`,
`preflight:fotos-a-menos-de-2m`, porque o preflight bloqueia a exportação.

## Casos-limite conhecidos

Três casos que a matriz encontrou e que ficam como estão (#231).

- **P1 com as linhas quase ao comprido de uma faixa estreita** (`ACEITE`,
  `area-por-cobrir`). Na faixa de 1200 × 25 m a 85°, 2 dos 195 pontos da malha
  ficam a 20,5 m de uma linha, para 20,46 m que a verificação admite. Não é
  área por fotografar: numa malha de 1 m o pior ponto fica a 22,1 m, e a pegada
  da P1 a 80 m chega a 41 m ao través e a 27 m ao longo. O método garante
  `s/(1 + sen θ)`, 0,92 espaçamentos a 5° (`docs/METODOS.md`, secção 3). O que
  se perde é a sobreposição lateral: 67 % da faixa só se vê de uma linha. A
  regra de `aceites.mjs` cobre só estas combinações, até 2 pontos e 0,9
  espaçamentos.
- **Voo só de calibração no magnetómetro.** Quando a figura e as linhas não
  cabem no mesmo alcance visual, a calibração faz um voo seu, sem linhas da
  área. A verificação `bloco-sem-linhas-suas` aceita um voo em que todas as
  linhas são da calibração; qualquer outro voo sem linhas suas continua a ser
  um `ERRO`. Nas 2744 combinações com calibração não há nenhum. Com bases é
  sempre um voo só seu (#268): `calibracaoDaBase` verifica que não leva linhas,
  que tem base e que há aviso quando a figura não se vê de lá.
- **Mudar a velocidade pode tirar o «feito» a voos do registo.** A matriz não
  o verifica. Nas divisões que contam o tempo, outra velocidade dá outros voos.
  No magnetómetro, o prolongamento de cada linha é o tempo cortado vezes a
  velocidade: 2 m em cada extremo por cada 1 m/s, o que muda mais de 2 % a área
  de um voo com linhas de menos de 200 m. Repor a velocidade repõe o «feito»
  (`docs/METODOS.md`, secção 13.1).

## Ficheiros

| Ficheiro | O que tem |
|---|---|
| `formas.mjs` | áreas, bases, eixos, fachadas e relevo, em metros locais |
| `combinacoes.mjs` | a enumeração, o identificador e o peso de cada combinação |
| `subconjunto.mjs` | a escolha do subconjunto do CI |
| `planear.mjs` | o plano, as bases, o preflight e os parâmetros de exportação da área e do magnetómetro |
| `modos.mjs` | corre uma combinação; os outros cinco modos |
| `verificacoes-voo.mjs` | garantias de qualquer voo |
| `verificacoes-area.mjs` | garantias da área e da divisão em voos |
| `verificacoes-blocos.mjs` | garantias dos blocos do magnetómetro |
| `kmz.mjs` | exportação, leitura e validação dos ficheiros |
| `aceites.mjs` | os erros conhecidos que se aceitam, e porquê |
| `execucao.mjs`, `trabalhador.mjs` | a repartição pelos trabalhadores |
| `relatorio.mjs` | contagens, texto e comparação com o esperado |

## Acrescentar

- **Uma forma:** uma entrada em `FORMAS` (`formas.mjs`), a começar em 0,0, com
  a `ordem` de simplicidade. Uma forma grande multiplica o tempo: limite-lhe os
  ângulos e as bases em `combinacoes.mjs`, como ao octógono.
- **Uma opção:** na área, uma entrada em `OPCOES_AREA`; no magnetómetro, o nome
  em `OPCOES_MAG` e os parâmetros em `parametrosMag` (`planear.mjs`).
- **Uma verificação:** uma função que recebe o contexto (`contextoDaArea`
  descreve-o) e devolve achados com `erro` ou `aviso`, com um comentário a dizer
  o que garante e porquê, posta na lista do fim do ficheiro. A classe não leva
  números, que vão no pormenor: é a classe que se conta. Meça com
  `geometria.mjs`, e não com a função do motor que quer verificar.
- **Uma combinação que falhou:** o identificador em `FRAGEIS`
  (`subconjunto.mjs`), para o CI a voar sempre.

Depois, `npm run matriz:update-golden`: o subconjunto muda com a enumeração.
