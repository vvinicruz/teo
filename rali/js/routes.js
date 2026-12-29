/**
 * mapas e percursos.
 *
 * cada percurso é escrito como o caderno de um navegador de rali, um trecho por vez:
 *   S120        reta de 120 m
 *   L4:60       curva à esquerda, gravidade 4, 60 graus (R = direita)
 *   @3          sobe 3 m no trecho (@-3 desce)
 *   !tronco-e   obstáculo ou acidente no meio do trecho (e = vem da esquerda, d = da direita)
 *
 * gravidade: 1 grampo, 2 bem fechada, 3 fechada, 4 média, 5 aberta, 6 quase reta.
 *
 * `width` = meia largura só deste percurso, para trilha mais apertada que a estrada do mapa.
 * `crest` = metros acima da largada em que o terreno deixa de ser vale e vira crista, caindo dos dois lados.
 * `long` = percurso de uns três minutos.
 * `view: -1` = no menu, a câmera olha o veículo pelo outro lado, onde está o que o percurso tem de mais bonito.
 *
 * na cidade o caderno é escrito em quadras (cidade.js): `from` = de que esquina sai e para que lado, `Q3` = segue três quadras,
 * `L` e `R` = vira na esquina. `traffic` no mapa = tem trânsito.
 */

export const RADIUS = { 1: 21, 2: 40, 3: 64, 4: 100, 5: 160, 6: 260 };

export const MAPS = [
  {
    id: 'serra',
    name: 'serra gelada',
    blurb: 'neve funda, pinheiros carregados e um lago congelado no caminho',
    ground: 'neve',
    halfWidth: 4.9,
    grip: 1.03,
    offGrip: 0.74,
    offDrag: 0.62,
    barranco: 5.6,
    routes: [
      {
        id: 'bosque',
        name: 'estrada do bosque',
        when: 'fim de tarde',
        blurb: 'curvas largas entre os pinheiros, com árvores caídas na pista',
        seed: 27,
        sky: 'dourado',
        path: `S170 L5:50@2 S80!tronco-d R4:35@2 S60 L4:80@-2 S110!salto R5:30 S70!gelo
               L3:70@-2 S70!tronco-e R3:60 S80@2 L5:55 S130!cai-d R4:40@3 S70!monte-e L6:45
               S110!salto L4:50@-3 S80!toras-d R3:75 S70!pedra-e R5:30 S230`,
      },
      {
        id: 'lago',
        name: 'lago espelho',
        when: 'pôr do sol',
        blurb: 'desce a serra e atravessa 400 metros de gelo liso',
        seed: 61,
        sky: 'rosado',
        path: `S150 R5:50@-1 S80!tronco-e L4:40@-2 S60 R3:80@-2 S90!pedra-d L3:45@-1 S70!gelo R5:50@-2
               S60 L4:40@-1 S70@0 S420@0!lago S60@0 R4:60@1 S90!cai-e R3:85@3 S70!monte-d L5:35@3
               S120!salto R3:80@2 S80!tronco-d L4:70 S60 R2:60@2 S90!toras-e L5:40 S240`,
      },
      {
        id: 'aurora',
        name: 'passo da aurora',
        when: 'noite',
        blurb: 'subida em grampos no escuro, farol aceso e aurora no céu',
        seed: 94,
        sky: 'aurora',
        path: `S160 L4:50@3 S70!pedra-d R3:85@4 S80 L1:172@4 S130!tronco-e R1:172@4 S120!gelo L1:170@4
               S110 R2:105@3 S100!cai-e L5:45@2 S90!salto R3:70@-3 S60!monte-d L3:95@-4 S90!toras-d
               R4:75@-3 S70 L2:70@-4 S80!cai-d R5:55@-3 S110!salto R4:35@-2 S60!pedra-e L4:80@-2 S240`,
      },
      {
        id: 'nevasca',
        name: 'trilha da nevasca',
        when: 'neve e vento forte',
        blurb: 'mal se vê a próxima curva: siga o navegador e as placas',
        seed: 118,
        sky: 'nevasca',
        width: 4.6,
        path: `S160 R5:45@1 S90!monte-e L4:60@2 S80!tronco-d L3:75@2 S70!gelo R4:70@1 S110!salto R3:80@-2
               S80!toras-e L5:50@-1 S70!gelo L2:95@-2 S90!cai-d R3:65@-2 S70 R4:55@1 S80!pedra-d L3:90@2
               S120!salto L5:40@1 S80!tronco-e R2:100@2 S70!gelo L4:60 S90!monte-d R5:45 S230`,
      },
      {
        id: 'cume',
        name: 'acima das nuvens',
        when: 'amanhecer',
        blurb: 'larga dentro da neblina e sobe até o sol, com o vale lá embaixo',
        seed: 142,
        sky: 'alvorada',
        crest: 26,
        path: `S150@4 L4:55@4 S80@5!pedra-e R3:80@6 S90@6 L2:115@6 S110@7!tronco-d R2:125@7 S100@6!cai-e
               L3:75@6 S70@5!gelo R4:60@6 S90@5 R1:150@4 S110@6!toras-d L2:120@5 S120!salto L4:50@2 S80@2!monte-e
               R5:60@1 S130!salto R4:45@-1 S90!pedra-d L5:55@1 S80!tronco-e R3:70@2 S240@2`,
      },
      {
        id: 'travessia',
        name: 'travessia da serra',
        when: 'dia de sol',
        blurb: 'três minutos de neve: bosque, lago congelado e a descida até o vale',
        seed: 263,
        sky: 'azul',
        long: true,
        path: `S180 L5:50@2 S140!salto R4:60@2 S110!tronco-d L4:75@3 S120!gelo R3:80@3 S150!cai-e
               L5:55@1 S130!salto R3:85@2 S100!pedra-d L4:70@1 S90!monte-e R2:95@2 S110!toras-d L5:60 S70@0
               S360@0!lago S70@0 R4:80@-1 S120!tronco-e L3:95@-2 S100!gelo R5:65@-2 S150!salto L4:55@-2
               S110!cai-d R3:75@-3 S90!pedra-e L2:105@-3 S120!monte-d R4:60@-2 S140!salto L5:70@-2 S100!toras-e
               R3:90@-3 S110!tronco-d L4:60@-1 S240`,
      },
    ],
  },
  {
    id: 'mata',
    name: 'mata fechada',
    blurb: 'barro vermelho, neblina, poças fundas e travessia de rio',
    ground: 'barro',
    halfWidth: 4.7,
    grip: 1.03,
    offGrip: 0.76,
    offDrag: 0.52,
    barranco: 5.0,
    routes: [
      {
        id: 'jequitiba',
        name: 'trilha do jequitibá',
        when: 'manhã de neblina',
        blurb: 'sol entrando pelas copas e troncos atravessados',
        seed: 33,
        sky: 'neblina',
        path: `S160 R4:70@2 S70!poca R5:45@1 S80!tronco-d L3:50@-2 S60 R3:95@-2 S90!pedra-e L4:45@2
               S70!poca R5:60@2 S120!cai-e R3:70@-1 S70!monte-d L3:95@-2 S100!salto R4:50 S80!tronco-e
               L2:95@2 S70!poca R4:45@2 S90!toras-d L5:55@-2 S230`,
      },
      {
        id: 'rio',
        name: 'beira do rio',
        when: 'depois da chuva',
        blurb: 'duas travessias de rio e muita poça refletindo o céu',
        seed: 58,
        sky: 'limpo',
        path: `S150 L5:55@-2 S80!tronco-e R4:40@-2 S80@0 S70@0!vau S70@1 L3:80@2 S80!pedra-d R3:45@2
               S110!salto L4:85 S70!poca R5:50@-1 S120!cai-d L2:80@-2 S60!poca R3:50@-2 S80@0 S70@0!vau
               S80@1 L4:60@3 S80!toras-e R2:85@3 S70 L5:50 S90!tronco-d R4:45@-1 S60!monte-e S230`,
      },
      {
        id: 'temporal',
        name: 'temporal',
        when: 'chuva forte',
        blurb: 'raios, barro fundo e árvores caindo na sua frente',
        seed: 77,
        sky: 'temporal',
        path: `S150 L3:90@2 S90!cai-d R3:90@3 S60!poca L3:60@2 S80!tronco-e R2:110@3 S110!cai-e
               L2:100@-2 S70!poca R2:85@-2 S80!monte-d L5:50@-2 S100!salto R3:95@-1 S70!pedra-d L4:65@2
               S120!cai-d L3:70@2 S70!poca R3:85@-2 S80!toras-e L4:60@-3 S90!tronco-d R5:40 S240`,
      },
      {
        id: 'rios',
        name: 'três rios',
        when: 'manhã de sol',
        blurb: 'trilha apertada que cruza a água três vezes',
        seed: 151,
        sky: 'manha',
        width: 4.35,
        path: `S150 R5:50@-2 S80!tronco-d L4:55@-2 S80@0 S70@0!vau S80@1 R3:85@3 S90!cai-e L5:60@2 S70!poca
               R4:70@-2 S90@-1 S70@0!vau S70@1 L3:95@2 S110!salto R4:45@1 S80!toras-d L2:90@-2 S80@-1!monte-e
               S70@0 S70@0!vau S80@1 R2:85@3 S80!tronco-e L4:50@1 S90!pedra-d R5:45 S230`,
      },
      {
        id: 'vagalumes',
        name: 'trilha dos vaga-lumes',
        when: 'noite',
        blurb: 'só o farol, o barro e mil luzinhas no meio da mata',
        seed: 173,
        sky: 'vagalumes',
        width: 4.3,
        path: `S150 L5:45@1 S80!poca R3:70@2 S80!tronco-e L4:60@1 S100!salto R5:50@-1 S70!monte-d L2:100@2
               S90!cai-d R4:65@2 S70!poca R3:75@-1 S90!pedra-e L3:90@-2 S70 R2:95@-2 S80!toras-d L4:55@-1
               S110!salto L3:70@1 S70!poca R4:80@2 S90!tronco-d L5:40 S230`,
      },
      {
        id: 'expedicao',
        name: 'expedição da mata',
        when: 'fim de tarde',
        blurb: 'três minutos de barro: dois rios, tronco no chão e sol entre as copas',
        seed: 307,
        sky: 'ouro',
        long: true,
        path: `S170 R5:55@2 S120!poca L4:70@2 S110!tronco-e R4:60@1 S150!salto L5:50@-1 S90!pedra-d R3:85@-2
               S100!cai-e L4:65@-2 S80@0 S70@0!vau S80@1 R5:60@2 S130!toras-e L3:80@2 S90!poca R4:75@3
               S150!salto L5:55@2 S100!monte-d L2:100@2 S120!tronco-d R3:90@2 S110!cai-d R5:50@1 S90!pedra-e
               L4:80@-1 S140!salto R4:65@-2 S80!poca L3:75@-3 S110!tronco-e L5:60@-2 S90@0 S70@0!vau S90@1
               R2:95@2 S120!toras-d L4:60@1 S230`,
      },
    ],
  },
  {
    id: 'chapada',
    name: 'chapada',
    blurb: 'poeira, paredões de pedra e uma salina que vira espelho',
    ground: 'terra',
    halfWidth: 5.0,
    grip: 1.08,
    offGrip: 0.82,
    offDrag: 0.36,
    barranco: 4.2,
    routes: [
      {
        id: 'poeira',
        name: 'poeira vermelha',
        when: 'tarde',
        blurb: 'retões, lombadas que fazem voar e pedras soltas',
        seed: 19,
        sky: 'tarde',
        path: `S200 R5:60@1 S160!salto L4:35@-1 S90!pedra-e R5:50@1 S200!salto L3:120@-1 S80!tronco-d
               L5:55 S110!areia R3:60@2 S80!rola-e L4:65@2 S180!salto R5:45@-2 S80!toras-e R3:95@-2
               S90!pedra-d L4:60 S120!salto R5:35 S240`,
      },
      {
        id: 'canion',
        name: 'boca do cânion',
        when: 'poente',
        blurb: 'espremido entre paredões, com pedra rolando do alto',
        seed: 46,
        sky: 'poente',
        path: `S160 L4:75@-3 S80!pedra-d R3:110@-4 S90!rola-d L3:90@-4 S70 R2:130@-3 S80!tronco-e L2:120@-1
               S100!rola-e R4:60@1 S70!areia L1:150@3 S90!pedra-e R2:115@3 S100!rola-d L3:70@4 S80!toras-d
               R4:90@3 S120!salto L5:60@1 S70!tronco-d R5:45 S240`,
      },
      {
        id: 'salina',
        name: 'salina da lua',
        when: 'noite de lua',
        blurb: 'uma lâmina de água no sal que espelha o céu inteiro',
        seed: 83,
        sky: 'luar',
        path: `S160 L4:55@-2 S90!tronco-d R3:60@-2 S80!pedra-e L5:70@-1 S100!salto L4:50@-1 S70@0
               S460@0!lago S70@0 L4:75@1 S90!rola-e L3:85@2 S70!areia R3:55@2 S90!toras-d L5:60@1
               S120!salto R2:80@-1 S80!pedra-d L4:85 S70!tronco-e R5:40 S250`,
      },
      {
        id: 'vendaval',
        name: 'vento de areia',
        when: 'tempestade de areia',
        blurb: 'o vento apaga a pista e o paredão só aparece de perto',
        seed: 207,
        sky: 'vendaval',
        path: `S190 L5:55@1 S150!salto R4:50@1 S100!pedra-d L3:85@-1 S90!areia R5:60@1 S110!rola-e R3:90@2
               S80!tronco-e L4:70@-1 S170!salto L5:45@1 S90!areia L2:105@2 S100!rola-d R3:100@-2 S90!toras-e
               R5:50@-1 S140!salto L4:60 S90!pedra-e L5:35 S240`,
      },
      {
        id: 'mega',
        name: 'estrada da mega rampa',
        when: 'manhã clara',
        blurb: 'três minutos de chapada com a maior rampa do jogo no meio',
        seed: 331,
        sky: 'claro',
        long: true,
        path: `S200 R5:60@1 S180!salto L4:55@1 S120!pedra-e R4:70@2 S140!areia L5:60@2 S160!salto R3:85@2
               S110!tronco-d L4:65@2 S130!rola-e R5:55@2 S110!toras-e L3:90@2 S100@1 L5:35@1 S320!mega S120
               R5:50@-1 S150!salto L4:75@-1 S110!pedra-d R3:95@-2 S120!areia R5:45@-1 S140!cai-e L3:80@-2
               S130!rola-d L5:60@-1 S180!salto R4:70@-1 S100!tronco-e R2:100@-1 S120!toras-d L4:60@1 S250`,
      },
    ],
  },
  {
    id: 'rio',
    name: 'rio de janeiro',
    blurb: 'as ruas de copacabana e a orla do calçadão, com o trânsito no meio da corrida',
    ground: 'asfalto',
    halfWidth: 8,
    grip: 1.12,
    offGrip: 0.7,
    offDrag: 0.4,
    barranco: 0,
    traffic: true,
    routes: [
      {
        id: 'orla',
        name: 'orla de copacabana',
        when: 'manhã de praia',
        blurb: 'o calçadão de um lado, os prédios do outro e ônibus na contramão',
        seed: 401,
        sky: 'praia',
        from: [1, 0, 1],
        view: -1,
        path: `Q2 Q1!poca Q1!obra-e Q1 Q1!lombada Q1!areia L Q2 L Q1!obra-d Q1 Q1!lombada R Q1 R Q1!poca Q1!obra-e
               Q2!lombada Q1!obra-d R Q3 L Q1!areia Q1`,
      },
      {
        id: 'ruas',
        name: 'ruas de copacabana',
        when: 'fim de tarde',
        blurb: 'esquina atrás de esquina, da última rua até a beira do mar',
        seed: 419,
        sky: 'entardecer',
        from: [12, 1, -1],
        path: `Q3 R Q1 L Q1!poca Q1!obra-d L Q2!lombada R Q1!areia Q1!obra-e R Q3 L Q1!lombada L Q2 R Q1!obra-d Q2`,
      },
      {
        id: 'virada',
        name: 'noite da virada',
        when: 'réveillon',
        blurb: 'três minutos pela cidade acesa, com a orla em festa e fogos no mar',
        seed: 443,
        sky: 'virada',
        long: true,
        from: [0, 4, 1],
        path: `Q2 Q1!lombada Q1!obra-e R Q1 L Q1!poca Q1!obra-d Q1 L Q1 R Q1!lombada Q1 Q1!obra-e Q1 R Q2 R Q1!obra-d
               Q1!poca Q1!lombada Q1 L Q1 R Q1!obra-e Q1 Q1!poca R Q1 L Q1!lombada Q1!obra-d Q1 L Q2 L Q1 Q1!areia Q1!obra-e
               Q1!lombada Q1 Q1!obra-d Q1!areia Q1!lombada Q2`,
      },
    ],
  },
];

/** o que o navegador fala sobre cada obstáculo. `free` = lado livre quando ele vem da esquerda/direita. */
export const HAZARDS = {
  tronco: { label: 'árvore caída', block: true },
  cai: { label: 'árvore caindo', block: true },
  toras: { label: 'toras na pista', block: true },
  pedra: { label: 'pedras na pista', block: true },
  rola: { label: 'pedra rolando', block: true },
  monte: { label: 'monte na pista', block: false },
  gelo: { label: 'gelo', block: false },
  poca: { label: 'poça funda', block: false },
  areia: { label: 'areia fofa', block: false },
  salto: { label: 'salto', block: false },
  mega: { label: 'mega rampa', block: false },
  obra: { label: 'obra na rua', block: true },
  lombada: { label: 'lombada', block: false },
  lago: { label: 'lago', block: false },
  vau: { label: 'rio na pista', block: false },
};

/** céus em que se corre de farol aceso, no escuro. */
const NIGHTS = ['aurora', 'luar', 'vagalumes', 'virada'];
export const isNight = (route) => NIGHTS.includes(route.sky);

export const findRoute = (mapId, routeId) => {
  const map = MAPS.find((m) => m.id === mapId) ?? MAPS[0];
  const route = map.routes.find((r) => r.id === routeId) ?? map.routes[0];
  return { map, route };
};

/**
 * onde passa o filme das 12 técnicas. ele precisa de água parada que espelhe, como no vídeo: vale o percurso escolhido, outro
 * do mesmo mapa ou, em copacabana, que não tem nenhum, o lago da serra.
 */
export function palco(mapId, routeId) {
  const wet = (r) => /!(lago|vau)/.test(r.path);
  const { map, route } = findRoute(mapId, routeId);
  if (wet(route)) return { map, route };
  const near = map.routes.find(wet);
  return near ? { map, route: near } : findRoute('serra', 'lago');
}
