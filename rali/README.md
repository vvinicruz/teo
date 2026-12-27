# rali bravo

jogo de rali em 3d para o navegador do celular (em pé) e do computador. você larga em P4 contra três rivais e passa por árvores caídas, pedras, toras, gelo, lama, rio e saltos.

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
| freio de mão | freio de mão | espaço |
| câmera, voltar à pista, som, pausa | botões no alto | c, r, m, esc |

## mapas e percursos

| mapa | percursos |
| --- | --- |
| serra gelada (neve) | estrada do bosque, lago espelho, passo da aurora |
| mata fechada (lama) | trilha do jequitibá, beira do rio, temporal |
| chapada (terra) | poeira vermelha, boca do cânion, salina da lua |

cada percurso é um texto em `js/routes.js`, escrito como o caderno de um navegador. para criar outro, basta escrever a linha:

```
S120        reta de 120 m
L4:60       curva à esquerda, gravidade 4, 60 graus (R = direita)
@3          sobe 3 m no trecho (@-3 desce)
!tronco-e   obstáculo no meio do trecho (e = vem da esquerda, d = da direita)
```

obstáculos: `tronco` (árvore já caída), `cai` (árvore que cai quando você chega perto), `toras`, `pedra`, `rola` (pedra que desce o barranco), `monte`, `gelo`, `poca`, `areia`, `salto`, `lago` e `vau`. o navegador avisa cada um, e os que já estão no chão têm setas apontando o lado livre. depois de criar um percurso, rode os testes e gere o retrato dele.

## as 12 técnicas do vídeo

dá para ligar e desligar cada uma dentro do jogo, em "12 técnicas", ou ver o filme que mostra uma por vez.

| | técnica | onde está |
| --- | --- | --- |
| 1 | ruído procedural | `js/gfx/textures.js`: neve, lama, terra, casca, folha e pedra nascem de ruído, sem nenhuma imagem pronta |
| 2 | mapa de normais | `js/gfx/textures.js`, `ground.js` e `trails.js`: relevo fino do chão e marca de pneu fresca |
| 3 | mapa de rugosidade | `js/gfx/ground.js` e `car.js`: gelo e poça lisos ao lado de neve e barro foscos |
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
- `js/physics.js`, `driver.js`, `race.js`: carro, rivais e regras da corrida
- `js/jogo.js`, `camera.js`, `controles.js`: o jogo rodando
- `js/som.js`, `vigia.js`: o som, e o vigia que religa ele quando o aparelho corta
- `js/menu.js`, `painel.js`, `main.js`: menus e painel da corrida
- `js/tecnicas.js`, `cenas.js`: o filme das 12 técnicas
- `js/gfx/`: tudo que é desenho. `view.js` tem as três qualidades (leve, média e alta) e ajusta a resolução sozinho para a corrida ficar lisa

os tempos, o carro e os ajustes ficam guardados só no aparelho de quem joga.

## testes

não precisam de navegador nem de instalação:

```bash
node rali/testes/percursos.mjs           # todo percurso tem passagem livre e não se cruza
node rali/testes/corridas.mjs [mapa]     # corridas inteiras, nos três ritmos, sem carro preso
node rali/testes/jogador.mjs             # um jogador comum consegue terminar e disputar
node rali/testes/filme.mjs [mapa]        # o filme das técnicas passa sem batida nem câmera tampada
node rali/testes/som.mjs                 # o som volta sozinho quando o aparelho corta, congela ou trava
```

os retratos da pasta `img/`, que aparecem enquanto o cenário carrega, são tirados do próprio jogo. mudou o visual de um percurso? gere de novo (precisa do playwright):

```bash
node rali/ferramentas/retratos.mjs [mapa] [percurso]
```

## de terceiros

- [three.js](https://threejs.org) 0.187.0, licença mit (`vendor/three-LICENSE.txt`)
- fontes archivo e figtree, licença ofl (`fontes/`)
