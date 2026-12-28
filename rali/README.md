# rali bravo

jogo de rali em 3d para o navegador do celular (em pé) e do computador. você escolhe carro, caminhonete ou moto de trilha, larga em P4 contra três rivais e passa por árvores caídas, pedras, toras, gelo, lama, rio e saltos.

é um projeto à parte: mora só nesta pasta e não mexe no aplicativo teo. não tem instalação, montagem nem servidor próprio: são arquivos prontos para abrir no navegador.

## jogar no computador

```bash
npx serve rali        # na raiz do repositório; abra o endereço que aparecer
```

precisa ser por um servidor (o navegador não carrega os módulos abrindo o arquivo direto) e de um navegador com webgl 2.

| | celular | teclado |
| --- | --- | --- |
| virar | arrastar o dedo para os lados, ou setas na tela | ← → ou a d |
| acelerar | sozinho, ou pedal (nos ajustes) | ↑ ou w |
| frear e dar ré | freio | ↓ ou s |
| freio de mão (na moto, freio de trás) | botão menor | espaço |
| câmera, voltar à pista, som, pausa | botões no alto | c, r, m, esc |

## veículos

| | como anda | câmera de dentro | motor |
| --- | --- | --- | --- |
| carro | equilibrado, gruda no chão e perdoa erro | capô | cinco cilindros com turbo |
| caminhonete | pesada e alta, passa fácil por barro, água e buraco, segura menos na curva | capô | v8 |
| moto de trilha | leve e ágil, deita na curva, cai se bater forte e levanta sozinha | capacete do piloto | um cilindro |

os rivais correm com o mesmo tipo de veículo que você, e cada um tem os seus melhores tempos. o que muda de um para o outro (física, folga nos obstáculos, câmera e textos) está em `js/veiculos.js`; o desenho está em `js/gfx/`; o som, em `js/som.js`.

## mapas e percursos

| mapa | percursos |
| --- | --- |
| serra gelada (neve) | estrada do bosque, lago espelho, passo da aurora, trilha da nevasca, acima das nuvens |
| mata fechada (lama) | trilha do jequitibá, beira do rio, temporal, três rios, trilha dos vaga-lumes |
| chapada (terra) | poeira vermelha, boca do cânion, salina da lua, vento de areia |

cada percurso é um texto em `js/routes.js`, escrito como o caderno de um navegador. para criar outro, basta escrever a linha:

```
S120        reta de 120 m
L4:60       curva à esquerda, gravidade 4, 60 graus (R = direita)
@3          sobe 3 m no trecho (@-3 desce)
!tronco-e   obstáculo no meio do trecho (e = vem da esquerda, d = da direita)
```

obstáculos: `tronco` (árvore já caída), `cai` (árvore que cai quando você chega perto), `toras`, `pedra`, `rola` (pedra que desce o barranco), `monte`, `gelo`, `poca`, `areia`, `salto`, `lago` e `vau`. o navegador avisa cada um, e os que já estão no chão têm setas apontando o lado livre. ao lado do texto dá para dizer a largura da pista (`width`), o céu (`sky`, em `js/gfx/sky.js`) e a altura em que a estrada sai do vale e vira crista de montanha (`crest`). depois de criar um percurso, rode os testes e gere o retrato dele. a taça dele e as metas que contam percursos se ajustam sozinhas.

## troféus e conquistas

- cada percurso guarda uma taça de ouro, prata ou bronze: vale a melhor chegada, com qualquer veículo e em qualquer ritmo.
- as conquistas estão em `js/conquistas.js`: um texto, um desenho (`js/selos.js`) e a conta que diz se foi feita. as que somam (quilômetros, desvios, rios) guardam quanto já andou.
- as que acontecem na pista avisam na hora, no alto da tela; as da chegada aparecem no resultado. tudo fica em "troféus".

## como o jogo fica liso

a meta é 60 quadros por segundo:

- `js/ritmo.js` marca o compasso (em tela de 120 hz desenha uma chamada sim, outra não) e sobe ou desce a resolução conforme o tempo de cada quadro, dentro dos limites da qualidade escolhida;
- o que a neblina, a neve ou a areia esconde nem é desenhado, e o que está longe usa desenho simples (`js/gfx/view.js`, `flora.js` e `ground.js`);
- ao trocar de percurso, o que já foi montado para o anterior e serve para o novo é reaproveitado;
- o `index.html` pede todos os módulos de uma vez (`modulepreload`), em vez de descobrir um por um. criou um módulo novo? acrescente a linha dele lá.

para conferir no aparelho, ligue "mostrar quadros por segundo" nos ajustes: o número aparece embaixo do tempo da corrida, junto da nitidez em uso.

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
- `js/veiculos.js`: os números e os textos de cada veículo
- `js/physics.js`, `driver.js`, `race.js`: a física dos três, os rivais e as regras da corrida
- `js/jogo.js`, `camera.js`, `controles.js`: o jogo rodando
- `js/som.js`, `vigia.js`: o som, e o vigia que religa ele quando o aparelho corta
- `js/menu.js`, `painel.js`, `main.js`: capa, menus e painel da corrida
- `js/conquistas.js`, `selos.js`: taças, conquistas e os desenhos delas
- `js/tecnicas.js`, `cenas.js`: o filme das 12 técnicas
- `js/gfx/garage.js`: monta os quatro da corrida; `car.js`, `truck.js`, `bike.js` e `rider.js` são os modelos, feitos de `parts.js`, `wheel.js` e `paint.js`
- `js/ritmo.js`: os 60 quadros por segundo
- `js/gfx/`: tudo que é desenho. `view.js` tem as três qualidades (leve, média e alta)

os tempos, as conquistas, o veículo e os ajustes ficam guardados só no aparelho de quem joga (`js/guarda.js`).

## testes

não precisam de navegador nem de instalação:

```bash
node rali/testes/percursos.mjs                    # todo percurso tem passagem livre para os três e não se cruza
node rali/testes/corridas.mjs [mapa] [veículo]    # corridas inteiras, nos três ritmos, sem ninguém preso
node rali/testes/jogador.mjs [mapa] [veículo]     # um jogador comum consegue terminar e disputar
node rali/testes/filme.mjs [mapa] [veículo]       # o filme das técnicas passa sem batida nem câmera tampada
node rali/testes/conquistas.mjs                   # cada conquista sai quando deve, e só quando deve
node rali/testes/guarda.mjs                       # tempos e ajustes guardados, inclusive os de versões antigas
node rali/testes/arquivos.mjs                     # a lista de módulos da página está em dia e nenhum percurso ficou sem retrato
node rali/testes/ritmo.mjs                        # no mínimo 60 quadros em telas de 60 hz ou mais, e a nitidez certa para cada aparelho
node rali/testes/som.mjs                          # o som volta sozinho quando o aparelho corta, congela ou trava
```

sem dizer mapa nem veículo, `corridas`, `jogador` e `filme` passam por todos, o que leva alguns minutos.

os retratos da pasta `img/`, que aparecem enquanto o cenário carrega, são tirados do próprio jogo. mudou o visual de um percurso ou de um veículo? gere de novo (precisa do playwright):

```bash
node rali/ferramentas/retratos.mjs [mapa] [percurso] [veículo]
```

## de terceiros

- [three.js](https://threejs.org) 0.187.0, licença mit (`vendor/three-LICENSE.txt`)
- fontes archivo e figtree, licença ofl (`fontes/`)
