# rali bravo

jogo de rali em 3d para o navegador do celular (em pé) e do computador. no modo história, um campeão se acidenta e recomeça do zero contra cinco pilotos. na corrida livre, você escolhe carro, caminhonete ou moto de trilha, larga em P4 contra três rivais e passa por árvores caídas, pedras, gelo, lama, rio, saltos e o trânsito de copacabana. manobra rende ponto e dinheiro, e o dinheiro compra veículos, peças e visual.

é um projeto à parte: mora só nesta pasta e não mexe no aplicativo teo. não tem instalação, montagem nem servidor próprio: são arquivos prontos para abrir no navegador.

## jogar no computador

```bash
npx serve rali        # na raiz do repositório; abra o endereço que aparecer
```

precisa ser por um servidor (o navegador não carrega os módulos abrindo o arquivo direto) e de um navegador com webgl 2: chrome 93, ou ios 15.4 no iphone, em diante.

| | celular | teclado |
| --- | --- | --- |
| virar | arrastar o dedo para os lados, ou setas na tela | ← → ou a d |
| acelerar | sozinho, ou pedal (nos ajustes) | ↑ ou w |
| frear e, parado, dar ré | freio | ↓ ou s |
| freio de mão (na moto, freio de trás) | botão menor | espaço |
| manobra (na moto e na caminhonete) | botão manobra | x ou shift |
| nitro (para quem instalou) | botão nitro | e ou n |
| câmera, voltar à pista, som, pausa | botões no alto | c, r, m, esc |

bateu e ficou preso? o botão de freio vira "ré" e brilha: é só segurar. quem não se mexer por sete segundos volta sozinho para a pista.

## assistência de direção

vale para os três veículos. escolhe-se antes de largar, na pausa ou nos ajustes, e pode mudar no meio da corrida.

| | o que faz | pontos de manobra |
| --- | --- | --- |
| completa | segura as curvas, freia antes das fechadas e não deixa a moto cair por causa de manobra | normais |
| leve | um toque no volante; quem freia é você | 10% a mais |
| desligada | volante e freio só seus | 25% a mais |

## modo história

cinco títulos seguidos, um acidente na última etapa do ano e tudo do zero. são 16 etapas: o prólogo, em que não dá para escapar da batida, e cinco capítulos. em cada capítulo há duas missões e, no fim, um duelo. dois capítulos são de carro, dois de caminhonete e o último de moto.

| capítulo | missões | duelo | o que se ganha dele |
| --- | --- | --- | --- |
| do zero | derrapar, chegar antes de a loja fechar | tico geada | a chave da pipoca |
| rua não é pista | finos no trânsito, entrega com pressa e cuidado | lana maré | a chave da rabeta |
| estrada de terra | andar em duas rodas, voar na mega rampa | tonho boiadeiro | a chave da boiadeira |
| onde tudo parou | corrida contra o relógio, carga de vidro | jaci | a chave da onça |
| vento contra | empinar, noite de manobras | caio vento | a chave do gavião |

- cada um dos cinco tem um motivo para querer ganhar. a história de quem já perdeu fica na página dos capítulos, junto da cor, do desenho e do adesivo que ele entrega.
- perdeu duas vezes a mesma etapa? a meta e o rival começam a aliviar, e o cartão avisa.
- etapa vencida pode ser repetida por um quarto do prêmio, e recomeçar a história não tira nada da garagem.
- o texto todo está em `js/capitulos.js`: quem fala, o quê e com que cara (`riso`, `serio`, `triste`, `susto`). `{nome}` vira o nome que a pessoa escreveu no veículo. a cena do acidente está em `js/acidente.js`, e os rostos, em `js/retratos.js`.

## jeitos de correr

as três dificuldades (fácil, médio e difícil) valem para tudo, inclusive a história: mudam os rivais, as metas, o trânsito, o equilíbrio da empinada e o prêmio.

- **corrida:** um percurso contra três rivais.
- **treino:** o mesmo percurso sem rivais. o tempo vale como recorde, e a manobra paga metade.
- **campeonato:** os percursos de um mapa em sequência, com o mesmo tipo de veículo e a mesma dificuldade do começo ao fim. a chegada vale 10, 7, 5 ou 3 pontos; no empate, vale a última etapa. dá para parar entre uma etapa e outra e continuar outro dia, e o pódio dá troféu e prêmio.

na corrida e no treino, o **fantasma** repete a sua melhor passagem por aquele percurso com aquele tipo de veículo. ele nasce na primeira chegada, não bate em ninguém e pode ser desligado.

antes da largada passam algumas tomadas da chegada dos pilotos, e uma pessoa bate a bandeira. dá para pular com um toque ou desligar nos ajustes.

## veículos

| | como anda | câmera de dentro | motor |
| --- | --- | --- | --- |
| carro | equilibrado, gruda no chão e perdoa erro | capô | cinco cilindros com turbo |
| caminhonete | pesada e alta, passa fácil por barro, água e buraco, segura menos na curva | capô | v8 |
| moto de trilha | leve e ágil, deita na curva, cai se bater forte e levanta sozinha | capacete do piloto | um cilindro |

os rivais correm com o mesmo tipo de veículo que você, e cada um tem os seus melhores tempos. o que muda de um para o outro (física, folga nos obstáculos, câmera e textos) está em `js/veiculos.js`; o desenho está em `js/gfx/`; o som, em `js/som.js`.

## garagem

cada tipo tem o modelo de fábrica e mais cinco, do mais barato ao mais rápido:

| | modelos |
| --- | --- |
| carro | pioneiro (de fábrica), pipoca, rabeta, cordilheira, lince, cometa |
| caminhonete | tropeira (de fábrica), mula, boiadeira, onça, carcará, trovoada |
| moto | cutia (de fábrica), mosquito, gafanhoto, marimbondo, gavião, jaguatirica |

- na oficina, cada modelo sobe até três níveis em velocidade, aceleração, freio, tração e suspensão. turbo e nitro não vêm em nenhum: só instalando, e o nitro pede o turbo antes. a garrafa de nitro enche com manobra.
- na aba visual: cor, desenho da lataria, adesivo, rodas, luz embaixo, nome, número e peças de carroceria (para-lamas, aerofólio, bagageiro, snorkel, baús e outras). as três coisas de cada rival da história só se ganham dele. a lista está em `js/visual.js`; as peças, em `js/gfx/pecas.js`.
- as barras e os números não são escritos à mão: `js/provas.js` põe cada um para correr numa pista de provas, com a mesma física da corrida.
- os rivais acompanham só uma parte do que a sua garagem ganha, então melhorar sempre compensa.
- os modelos, preços e peças estão em `js/modelos.js`; a carroceria de cada um, em `js/gfx/carros.js`, `caminhonetes.js` e `motos.js`.

## manobras e dinheiro

- **para todos:** derrapagem, cavalo de pau, giro completo, salto, raspão e ultrapassagem. **só na moto:** empinada, moto de lado e sem as mãos. **só na caminhonete:** andar em duas rodas.
- na empinada e nas duas rodas aparece um medidor de equilíbrio: a agulha foge para os lados e quem segura é você. caiu do medidor, perdeu a sequência.
- o público fica atrás da fita e pula quando o veículo vem. acertar alguém tira pontos.
- emendar manobras diferentes multiplica os pontos, até 5 vezes. bater perde o que ainda não foi guardado.
- 10 pontos valem $ 1 até 4 mil; daí em diante rendem menos (`troco`, em `js/caixa.js`). chegada, conquista e campeonato também pagam, e a dificuldade muda o prêmio.
- quem já jogava antes de existir dinheiro abre a conta com o que valem as taças e conquistas que já tinha.
- as manobras e os pontos estão em `js/manobras.js`; prêmios e preços das peças, em `js/caixa.js` e `js/modelos.js`.

## mapas e percursos

| mapa | percursos |
| --- | --- |
| serra gelada (neve) | estrada do bosque, lago espelho, passo da aurora, trilha da nevasca, acima das nuvens, travessia da serra |
| mata fechada (lama) | trilha do jequitibá, beira do rio, temporal, três rios, trilha dos vaga-lumes, expedição da mata |
| chapada (terra) | poeira vermelha, boca do cânion, salina da lua, vento de areia, estrada da mega rampa |
| rio de janeiro (asfalto) | orla de copacabana, ruas de copacabana, noite da virada |

a travessia, a expedição, a mega rampa e a noite da virada são as longas, de uns três minutos. no rio há trânsito nas duas mãos (`js/transito.js`), e os prédios, o calçadão e a praia são montados por `js/cidade.js` e `bairro.js`.

cada percurso é um texto em `js/routes.js`, escrito como o caderno de um navegador. para criar outro, basta escrever a linha:

```
S120        reta de 120 m
L4:60       curva à esquerda, gravidade 4, 60 graus (R = direita)
@3          sobe 3 m no trecho (@-3 desce)
!tronco-e   obstáculo no meio do trecho (e = vem da esquerda, d = da direita)
Q2 L        só na cidade: duas quadras em frente e a esquina, à esquerda ou à direita
```

obstáculos: `tronco` (árvore já caída), `cai` (árvore que cai quando alguém chega perto, você ou um rival), `toras`, `pedra`, `rola` (pedra que desce o barranco), `monte`, `gelo`, `poca`, `areia`, `salto`, `mega` (a rampa gigante), `lago`, `vau` e, na cidade, `lombada` e `obra`. o navegador avisa cada um, e os que já estão no chão têm setas apontando o lado livre. ao lado do texto dá para dizer a largura da pista (`width`), o céu (`sky`, em `js/gfx/sky.js`) e a altura em que a estrada sai do vale e vira crista de montanha (`crest`). depois de criar um percurso, rode os testes e gere o retrato dele. a taça dele e as metas que contam percursos se ajustam sozinhas.

## troféus e conquistas

- cada percurso guarda uma taça de ouro, prata ou bronze: vale a melhor chegada, com qualquer veículo e em qualquer dificuldade.
- cada campeonato guarda um troféu, pelo melhor final.
- as conquistas estão em `js/conquistas.js`: um texto, um desenho (`js/selos.js`) e a conta que diz se foi feita. as que somam (quilômetros, desvios, rios) guardam quanto já andou.
- as que acontecem na pista avisam na hora, no alto da tela; as da chegada aparecem no resultado. tudo fica em "troféus".

## como o jogo fica liso

a meta é 60 quadros por segundo:

- `js/ritmo.js` marca o compasso (em tela de 120 hz desenha uma chamada sim, outra não) e sobe ou desce a resolução conforme o tempo de cada quadro, dentro dos limites da qualidade escolhida;
- o que a neblina, a neve ou a areia esconde nem é desenhado, e o que está longe usa desenho simples (`js/gfx/view.js`, `flora.js` e `ground.js`);
- ao trocar de percurso, o que já foi montado para o anterior e serve para o novo é reaproveitado;
- o `index.html` pede todos os módulos de uma vez (`modulepreload`), em vez de descobrir um por um. criou um módulo novo? acrescente a linha dele lá.

para conferir no aparelho, ligue "mostrar quadros por segundo" nos ajustes: o número aparece embaixo do tempo da corrida, junto da nitidez em uso.

## como o jogo abre sem derrubar a placa de vídeo

placa que recebe trabalho demais de uma vez, ou fica sem memória, é desligada pelo navegador. depois de duas quedas seguidas, o chrome nega o 3d para o site por uns dois minutos. por isso:

- `js/gfx/placa.js` entrega um trabalho por vez: monta poucos programas juntos, pinta as texturas em faixas e só segue quando a placa termina. o que for novo na abertura passa pela `Vez` dela, nunca direto;
- na primeira vez em cada aparelho, uma conta curta mede a placa e escolhe se começa na qualidade média ou na leve;
- se a placa cai no menu, o jogo reabre sozinho, mais leve. no meio da corrida, ele avisa e volta pelo botão. página derrubada durante a abertura também volta mais leve na visita seguinte;
- `js/socorro.js` diz por que o 3d não abriu e o que fazer em cada navegador. a linha miúda embaixo do botão é o motivo técnico: é ela que ajuda quando alguém manda foto da tela;
- navegador velho demais para ler os módulos cai no aviso escrito dentro do próprio `index.html`.

## as 12 técnicas do vídeo

dá para ligar e desligar cada uma dentro do jogo, em "12 técnicas", ou ver o filme que mostra uma por vez.

| | técnica | onde está |
| --- | --- | --- |
| 1 | ruído procedural | `js/gfx/textures.js`: neve, lama, terra, casca, folha e pedra nascem de ruído, sem nenhuma imagem pronta |
| 2 | mapa de normais | `js/gfx/textures.js`, `ground.js` e `trails.js`: relevo fino do chão e marca de pneu fresca |
| 3 | mapa de rugosidade | `js/gfx/ground.js` e `paint.js`: gelo e poça lisos ao lado de neve e barro foscos |
| 4 | oclusão de ambiente | `js/gfx/post.js`: sombra de contato embaixo do carro e entre as árvores |
| 5 | céu hdri | `js/gfx/sky.js`: o céu ilumina a cena e aparece no reflexo da lataria |
| 6 | sombras suaves | `js/gfx/view.js` e `glsl.js`: nítidas perto do objeto, macias longe dele |
| 7 | reflexo planar | `js/gfx/view.js` e `ground.js`: a cena desenhada de novo, de cabeça para baixo, no gelo e na água |
| 8 | dispersão de luz | `js/gfx/glsl.js`: a luz atravessa a neve e as folhas |
| 9 | partículas | `js/gfx/particles.js`: neve, lama, poeira, chuva e lascas |
| 10 | luz volumétrica | `js/gfx/post.js`: raios de sol entre as árvores |
| 11 | desfoque de movimento | `js/gfx/post.js`: cada ponto borra na velocidade dele |
| 12 | correção de cor | `js/gfx/post.js`: tons de sombra e de luz diferentes em cada percurso |

## como está organizado

- `js/routes.js`, `track.js`, `world.js`: percursos, relevo, obstáculos e vegetação
- `js/veiculos.js`, `modelos.js`, `provas.js`, `visual.js`: os números e os textos de cada tipo, os modelos com as peças, a pista de provas e a personalização
- `js/physics.js`, `driver.js`, `race.js`: a física dos três, os rivais e as regras da corrida
- `js/transito.js`, `cidade.js`, `bairro.js`: o trânsito e as ruas do rio
- `js/capitulos.js`, `historia.js`, `missao.js`, `radio.js`, `rivais.js`: o texto da história, o progresso, as metas, as falas na corrida e os cinco rivais
- `js/cronica.js`, `conversa.js`, `retratos.js`: a página dos capítulos, as conversas e os rostos
- `js/entrada.js`, `acidente.js`: a apresentação da largada e a cena do acidente
- `js/ajuda.js`: a assistência de direção
- `js/manobras.js`, `caixa.js`: os pontos e o dinheiro
- `js/campeonato.js`, `fantasma.js`: as etapas com a classificação, e a gravação da melhor passagem
- `js/jogo.js`, `camera.js`, `controles.js`: o jogo rodando
- `js/som.js`, `vigia.js`: o som, e o vigia que religa ele quando o aparelho corta
- `js/menu.js`, `garagem.js`, `copa.js`, `painel.js`, `main.js`: capa, menus, garagem, página do campeonato e painel da corrida
- `js/conquistas.js`, `selos.js`: taças, conquistas e os desenhos delas
- `js/tecnicas.js`, `cenas.js`: o filme das 12 técnicas
- `js/gfx/garage.js`: monta os quatro da corrida; `car.js`, `truck.js`, `bike.js` e `rider.js` são as formas de fábrica, feitas de `sculpt.js`, `parts.js`, `wheel.js` e `paint.js`; `dobra.js` transforma cada uma nos outros modelos
- `js/gfx/acrobacia.js`: empinar, deitar no ar e soltar as mãos
- `js/gfx/props.js`, `bandeira.js`, `transito.js`: o público com os obstáculos, quem bate a bandeira e os carros da rua
- `js/ritmo.js`: os 60 quadros por segundo
- `js/gfx/`: tudo que é desenho. `view.js` tem as três qualidades (leve, média e alta), e `placa.js` conversa com a placa de vídeo
- `js/socorro.js`: o que dizer quando o 3d não abre

a história, os tempos, o fantasma, o dinheiro, a garagem, os campeonatos, as conquistas e os ajustes ficam guardados só no aparelho de quem joga (`js/guarda.js`).

## testes

não precisam de navegador nem de instalação:

```bash
node rali/testes/percursos.mjs                    # todo percurso tem passagem livre para os três e não se cruza
node rali/testes/corridas.mjs [mapa] [veículo]    # corridas inteiras, nas três dificuldades, sem ninguém preso
node rali/testes/jogador.mjs [mapa] [veículo]     # um jogador comum consegue terminar e disputar
node rali/testes/filme.mjs [mapa] [veículo]       # o filme das técnicas passa sem batida nem câmera tampada
node rali/testes/conquistas.mjs                   # cada conquista sai quando deve, e só quando deve
node rali/testes/campeonato.mjs                   # pontos, desempate, prêmio e um campeonato inteiro corrido na pista
node rali/testes/historia.mjs                     # o roteiro fecha, cada meta se ganha e se perde certo e nada paga duas vezes
node rali/testes/manobras.mjs                     # cada manobra vale quando deve, na física de verdade
node rali/testes/regras.mjs                       # ré depois de bater, obstáculo que cai com rival, público, trânsito e nitro
node rali/testes/entrada.mjs                      # a apresentação da largada, com todo mundo no lugar no fim
node rali/testes/visual.mjs                       # cores, adesivos e peças: cada um no veículo certo e pago uma vez só
node rali/testes/caixa.mjs                        # prêmios, preços e o tempo que leva para comprar tudo
node rali/testes/modelos.mjs [tipo]               # cada modelo corre inteiro, e cada peça melhora o que promete
node rali/testes/fantasma.mjs                     # a gravação repete a corrida com erro de centímetros e cabe no aparelho
node rali/testes/guarda.mjs                       # tempos e ajustes guardados, inclusive os de versões antigas
node rali/testes/arquivos.mjs                     # a lista de módulos da página está em dia e nenhum percurso ficou sem retrato
node rali/testes/ritmo.mjs                        # no mínimo 60 quadros em telas de 60 hz ou mais, e a nitidez certa para cada aparelho
node rali/testes/som.mjs                          # o som volta sozinho quando o aparelho corta, congela ou trava
node rali/testes/placa.mjs                        # a abertura em pedaços, o que fazer em cada queda da placa e o que dizer quando o 3d não abre
```

sem dizer mapa nem veículo, `corridas`, `jogador` e `filme` passam por todos, o que leva alguns minutos.

os retratos da pasta `img/`, que aparecem enquanto o cenário carrega, são tirados do próprio jogo. mudou o visual de um percurso ou de um veículo? gere de novo (precisa do playwright):

```bash
node rali/ferramentas/retratos.mjs [mapa] [percurso] [veículo]
```

## programa para windows

quem prefere baixar joga por um arquivo só, sem internet e sem instalar: `rali bravo.exe` (windows 10 ou mais novo, 64 bits). ele guarda o jogo dentro dele, serve só para o próprio computador e abre numa janela sem abas, usando o chrome ou o edge que já estiver lá. fechou a janela, ele termina.

```bash
rali/ferramentas/executavel/montar.sh <pasta de saída>    # precisa do go
```

- mudou o jogo? monte de novo: o programa não se atualiza sozinho.
- os tempos ficam em `%localappdata%\rali bravo`, separados dos de quem joga pelo link. não troque a primeira porta em `main.go`: ela é o endereço deles.
- o programa não tem assinatura digital (é paga), então o windows avisa na primeira vez: mais informações, executar assim mesmo.

## de terceiros

- [three.js](https://threejs.org) 0.187.0, licença mit (`vendor/three-LICENSE.txt`). seis trechos foram reescritos (`static {}` virou campo `static`) para o safari do ios 15 conseguir ler. ao atualizar a biblioteca, refaça: `testes/arquivos.mjs` acusa se faltar
- fontes archivo e figtree, licença ofl (`fontes/`)
