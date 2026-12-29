/**
 * a história: quem é quem, os cinco capítulos, o que cada etapa pede e o que cada um fala. só texto e números: quem guarda o
 * progresso é historia.js, quem mede a meta é missao.js e quem mostra é conversa.js.
 * {nome} vira o nome que a pessoa escreveu no veículo.
 */

/** quem fala. sem `retrato`, a frase aparece sozinha na tela. */
export const GENTE = {
  bravo: { name: '{nome}', retrato: true },
  zefa: { name: 'dona zefa', retrato: true },
  tico: { name: 'tico', retrato: true },
  lana: { name: 'lana', retrato: true },
  tonho: { name: 'seu tonho', retrato: true },
  jaci: { name: 'jaci', retrato: true },
  caio: { name: 'caio', retrato: true },
  locutor: { name: 'locutor' },
  alguem: { name: 'uma voz na chuva' },
  narra: { name: '' },
};

/** a história de cada rival, que aparece na página depois que ele é vencido. */
export const PASSADO = {
  tico: 'filho do nonato, que apertava as rodas do seu carro. quando a equipe fechou, o pai ficou sem trabalho e a oficina quase foi junto. aprendeu a dirigir na neve, levando peça para os outros.',
  lana: 'entrega pão em copacabana desde os dezesseis, às quatro da manhã. três vezes tentou entrar no campeonato e três vezes ouviu que rua não é pista. a carta tinha a sua assinatura.',
  tonho: 'trinta anos de caminhão e quinze aniversários da filha perdidos na estrada. com o que sobrou dos fretes, levantou sozinho a maior rampa da chapada.',
  jaci: 'chefe do resgate na mata. chega aonde a ambulância não chega. foi quem tirou você de dentro do carro naquela noite, e quem não deixou você dormir.',
  caio: 'abria a trilha de moto para a sua equipe e nunca tinha ganhado nada. viu a árvore, apertou o rádio e soltou. foi campeão naquele ano e virou a taça para a parede.',
};

/** os capítulos. `type` = com o que se corre; `rival` = quem espera no fim. */
export const CAPITULOS = [
  { name: 'do zero', type: 'carro', map: 'serra', rival: 'tico', line: 'um carro de fábrica, uma oficina e um garoto que cansou de esperar' },
  { name: 'rua não é pista', type: 'carro', map: 'rio', rival: 'lana', line: 'copacabana aberta, com o trânsito no meio da corrida' },
  { name: 'estrada de terra', type: 'caminhonete', map: 'chapada', rival: 'tonho', line: 'trinta anos de frete e uma rampa maior que o juízo' },
  { name: 'onde tudo parou', type: 'caminhonete', map: 'mata', rival: 'jaci', line: 'de volta à curva do acidente, com quem estava lá' },
  { name: 'vento contra', type: 'moto', map: 'chapada', rival: 'caio', line: 'duas rodas, um segredo e a última corrida' },
];

/**
 * as etapas, na ordem. `cap` = capítulo (o prólogo não tem); `kind` = prologo, missao ou duelo; `goal` = a meta, com um valor
 * para cada dificuldade; `prize` = prêmio na dificuldade média; `antes`, `depois` e `perdeu` = conversas, [quem, o quê, com que cara];
 * `radio` = o que se ouve durante a corrida; `dica` = como se faz.
 */
export const ETAPAS = [
  {
    id: 'acidente', cap: null, kind: 'prologo', name: 'a última etapa', map: 'mata', route: 'temporal', type: 'carro', larga: 180,
    antes: [
      ['locutor', 'última etapa do ano, e a chuva não dá trégua. {nome} larga na frente, atrás do sexto título seguido.'],
      ['locutor', 'cinco anos sem perder. tem criança aqui que nunca viu outro campeão.'],
      ['caio', 'abri a trilha de moto até a ponte. é só trazer o carro inteiro, {nome}. o sexto é nosso.', 'riso'],
      ['bravo', 'inteiro? hoje eu quero o recorde.', 'riso'],
    ],
    /** no metro tal, quem fala o quê. */
    pista: [
      [225, 'caio', 'três segundos na frente. pode respirar.'],
      [395, 'bravo', 'essa quase me pegou. gostei.', 'riso'],
      [505, 'caio', 'segura um pouco, a pista está virando rio.', 'serio'],
      [630, 'bravo', 'segurar é para quem está atrás.', 'riso'],
      [742, 'caio', '{nome}, depois da curva tem...', 'susto'],
    ],
    escuro: [
      ['caio', '{nome}? {nome}, responde!', 'susto'],
      ['alguem', 'achei! aqui embaixo, traz a luz!'],
      ['alguem', 'fica comigo. olha para mim. não dorme, não.'],
      ['narra', 'três cirurgias. oito meses reaprendendo a andar.'],
      ['narra', 'a equipe fechou. nenhum patrocinador ligou.'],
      ['narra', 'um ano depois'],
    ],
  },

  // ------------------------------------------------------------------ 1: tico
  {
    id: 'gelo', cap: 0, kind: 'missao', name: 'a mão ainda lembra', map: 'serra', route: 'lago', type: 'carro', prize: 400,
    goal: { type: 'lado', value: [5, 8, 12] },
    dica: 'entre embalado na curva e puxe o freio de mão',
    antes: [
      ['zefa', 'o médico disse que você não corria mais.', 'serio'],
      ['bravo', 'o médico nunca me viu largar.', 'serio'],
      ['zefa', 'eu vi. vi você largar, vi você ganhar, e vi o carro voltar no guincho.', 'triste'],
      ['zefa', 'daquele tempo sobrou o pioneiro. é velho, é lento e nunca deixou ninguém na mão.'],
      ['bravo', 'já tive começo pior.', 'riso'],
      ['zefa', 'não teve, não. vai para o gelo e me mostra que essa mão ainda sabe escorregar.', 'riso'],
    ],
    radio: { meio: ['zefa', 'isso! deixa a traseira vir!', 'riso'], quase: ['zefa', 'só mais um pouquinho de lado.'] },
    depois: [
      ['zefa', 'a mão lembra. agora falta a cabeça parar de frear antes da hora.'],
      ['bravo', 'como você sabe que eu freei?', 'susto'],
      ['zefa', 'meu filho, eu escuto motor há quarenta anos. ele me conta tudo.', 'riso'],
    ],
    perdeu: [['zefa', 'gelo não se apressa. entra embalado, puxa o freio de mão e deixa ele levar.']],
  },
  {
    id: 'peca', cap: 0, kind: 'missao', name: 'antes de fechar', map: 'serra', route: 'bosque', type: 'carro', prize: 450,
    goal: { type: 'chegar', time: [115, 100, 91] },
    dica: 'o balcão da rodoviária fecha quando o tempo acabar',
    antes: [
      ['zefa', 'está ouvindo essa batida? é a junta do motor pedindo aposentadoria.', 'serio'],
      ['bravo', 'tem outra?'],
      ['zefa', 'na rodoviária, do outro lado do bosque. e o balcão fecha já, já.'],
      ['bravo', 'eu vou.'],
      ['zefa', 'vai com jeito, que o motor que te leva é o mesmo que está quebrando.'],
    ],
    radio: { meio: ['zefa', 'metade do caminho. o moço já está varrendo a loja.'], quase: ['zefa', 'corre, que ele pegou a chave!', 'susto'] },
    depois: [
      ['bravo', 'peguei a última. o moço já estava apagando a luz.', 'riso'],
      ['zefa', 'e tem um garoto lá fora que veio atrás de você o caminho todo. no retrovisor você não olha, né?', 'riso'],
      ['tico', 'é ele mesmo? achei que fosse mais alto.'],
    ],
    perdeu: [['zefa', 'fechou. amanhã ele abre de novo, e a gente também.']],
  },
  {
    id: 'tico', cap: 0, kind: 'duelo', name: 'o garoto do pôster', map: 'serra', route: 'travessia', type: 'carro', prize: 1200,
    goal: { type: 'vencer', rival: 'tico' }, skill: [0.14, 0.34, 0.6],
    antes: [
      ['tico', 'eu tinha um pôster seu no quarto. aquele da chuva.'],
      ['bravo', 'tinha?', 'triste'],
      ['tico', 'meu pai é o nonato, que apertava as rodas do seu carro. quando fecharam a equipe, ele vendeu as ferramentas uma por uma.', 'serio'],
      ['tico', 'no hospital você falou para ele que voltava logo. a gente esperou.', 'triste'],
      ['bravo', 'eu não sabia que alguém estava esperando.', 'triste'],
      ['tico', 'esta corrida paga o aluguel da oficina. então hoje eu não sou seu fã.', 'serio'],
    ],
    radio: {
      larga: ['tico', 'vamos ver se o pôster anda.', 'riso'], passou: ['tico', 'ei! essa linha não estava no pôster!', 'susto'], passado: ['tico', 'com licença, campeão.', 'riso'],
      meio: ['tico', 'meu pai está lá na chegada, sabia?'], fim: ['tico', 'não alivia, hein. ia ser pior.', 'serio'],
    },
    depois: [
      ['tico', 'meu pai sempre disse que você dirige como quem conversa com a estrada. agora eu entendi.'],
      ['bravo', 'o prêmio paga o aluguel. fala para ele abrir a oficina amanhã.'],
      ['tico', 'por quê?', 'susto'],
      ['bravo', 'porque eu preciso de um mecânico. e desta vez eu volto na hora que falei.', 'riso'],
      ['tico', 'então toma a chave da pipoca. na serra, quem perde entrega a chave.', 'riso'],
    ],
    perdeu: [['tico', 'calma, campeão. eu esperei um ano, espero mais um pouco.']],
  },

  // ------------------------------------------------------------------ 2: lana
  {
    id: 'finos', cap: 1, kind: 'missao', name: 'fino em copacabana', map: 'rio', route: 'orla', type: 'carro', prize: 500,
    goal: { type: 'finos', value: [3, 5, 7] },
    dica: 'passe raspando nos carros da rua, sem encostar. acertar o público tira um',
    antes: [
      ['zefa', 'no rio tem corrida de rua, e tem uma moça que ninguém alcança.'],
      ['bravo', 'corrida de rua com a rua aberta?', 'susto'],
      ['lana', 'a rua nunca fecha, querido. nem para campeão.', 'riso'],
      ['lana', 'passa raspando nos carros e a gente conversa. só não encosta no povo do calçadão, que é meu freguês.', 'riso'],
    ],
    radio: { meio: ['lana', 'mais perto! esse aí dormiu com o vidro aberto.', 'riso'], quase: ['lana', 'falta um. escolhe com carinho.', 'riso'] },
    depois: [
      ['lana', 'e o retrovisor ainda está aí. sorte de turista.', 'riso'],
      ['bravo', 'e a conversa?'],
      ['lana', 'trabalho primeiro. você sabe carregar pão?'],
    ],
    perdeu: [['lana', 'de longe assim eu também passo. é para sentir o cheiro da tinta.', 'riso']],
  },
  {
    id: 'pao', cap: 1, kind: 'missao', name: 'pão quente', map: 'rio', route: 'ruas', type: 'carro', prize: 550,
    goal: { type: 'chegar', time: [125, 110, 99], hits: [10, 7, 5] },
    dica: 'chegue antes de esfriar, sem bater demais',
    antes: [
      ['lana', 'entrego pão desde os dezesseis, quatro da manhã, todo dia. conheço cada buraco daqui pelo nome.'],
      ['bravo', 'os buracos têm nome?', 'susto'],
      ['lana', 'aquele ali é o geraldo. já levou três rodas minhas.', 'riso'],
      ['lana', 'leva esta fornada até a última padaria. se chegar fria ou amassada, nem precisa voltar.', 'serio'],
    ],
    radio: { meio: ['lana', 'o cheiro já chegou aqui. só falta você.', 'riso'], quase: ['lana', 'está esfriando, hein!', 'susto'] },
    depois: [
      ['lana', 'quentinho e inteiro. você leva jeito para trabalhar de verdade.', 'riso'],
      ['bravo', 'e a corrida?'],
      ['lana', 'na virada do ano. copacabana inteira vai estar olhando.', 'riso'],
    ],
    perdeu: [['lana', 'esse aí virou farinha de rosca. vou buscar outra fornada.', 'triste']],
  },
  {
    id: 'lana', cap: 1, kind: 'duelo', name: 'a noite da virada', map: 'rio', route: 'virada', type: 'carro', prize: 1500,
    goal: { type: 'vencer', rival: 'lana' }, skill: [0.06, 0.3, 0.58],
    antes: [
      ['lana', 'três vezes eu me inscrevi no campeonato. três vezes voltou a mesma carta: rua não é pista.', 'serio'],
      ['bravo', 'quem assinou essa carta?'],
      ['lana', 'a comissão dos pilotos. tem cinco nomes embaixo. o primeiro é o seu.', 'serio'],
      ['bravo', 'eu assinava sem ler.', 'triste'],
      ['lana', 'eu sei. hoje você vai ler de perto, na traseira do meu carro.', 'riso'],
    ],
    radio: {
      larga: ['lana', 'boa noite, copacabana!', 'riso'], passou: ['lana', 'olha só. ele aprendeu o caminho.', 'riso'], passado: ['lana', 'rua não é pista, né?', 'riso'],
      meio: ['lana', 'cuidado com o geraldo aí na frente!', 'susto'], fim: ['lana', 'se a carta fosse hoje, você assinava?', 'serio'],
    },
    depois: [
      ['bravo', 'domingo abre a inscrição. desta vez eu li antes de assinar.'],
      ['lana', 'e a regra?', 'serio'],
      ['bravo', 'rua é pista. perdi um para-choque para aprender.', 'riso'],
      ['lana', 'então leva a rabeta. eu fico de ônibus um tempo, que ônibus aqui também corre.', 'riso'],
    ],
    perdeu: [['lana', 'não fica triste, não. amanhã às quatro tem mais pão para entregar.']],
  },

  // ------------------------------------------------------------------ 3: tonho
  {
    id: 'beira', cap: 2, kind: 'missao', name: 'a ponte do curral', map: 'chapada', route: 'poeira', type: 'caminhonete', prize: 550,
    goal: { type: 'borda', value: [2, 3, 4] },
    dica: 'na curva, embalado, vire e segure manobra. depois é equilíbrio: agulha no meio',
    antes: [
      ['zefa', 'carro baixo na chapada vira farofa. daqui para a frente é caminhonete.', 'riso'],
      ['tonho', 'campeão de pista molhada veio sujar a bota?', 'serio'],
      ['bravo', 'vim correr com o senhor.'],
      ['tonho', 'meu pai atravessava a ponte do curral em duas rodas, para poupar a madeira. faz igual e eu desço da varanda.'],
    ],
    radio: { meio: ['tonho', 'subiu! agora segura ela no meio.', 'riso'], quase: ['tonho', 'segura, segura, segura...', 'susto'] },
    depois: [
      ['tonho', 'a ponte era mais comprida. mas a madeira também era melhor.', 'riso'],
      ['bravo', 'o senhor desceu da varanda.', 'riso'],
      ['tonho', 'desci. agora vem ver a minha loucura.', 'riso'],
    ],
    perdeu: [['tonho', 'sem pressa. vira, segura a manobra e solta quando ela quiser deitar.']],
  },
  {
    id: 'rampa', cap: 2, kind: 'missao', name: 'a loucura do tonho', map: 'chapada', route: 'mega', type: 'caminhonete', prize: 600, larga: 1830,
    goal: { type: 'salto', value: [70, 84, 92] },
    dica: 'pé embaixo até o fim da rampa, sem frear na subida',
    antes: [
      ['bravo', 'quem foi o doido que fez isso?', 'susto'],
      ['tonho', 'este doido aqui. trinta anos de frete, e tudo que sobrou virou madeira e prego.', 'riso'],
      ['bravo', 'para quê?'],
      ['tonho', 'de caminhão a gente passa a vida olhando para o chão.', 'triste'],
      ['tonho', 'pisa até o fim e não freia na subida. ela só gosta de quem vai inteiro.', 'riso'],
    ],
    radio: { meio: ['tonho', 'agora não tira o pé!', 'susto'] },
    depois: [
      ['tonho', 'viu lá de cima? dá para ver a casa da minha filha.', 'riso'],
      ['bravo', 'ela já pulou?'],
      ['tonho', 'ela mal fala comigo. mas disse que vem ver a corrida.', 'triste'],
    ],
    perdeu: [['tonho', 'faltou coragem ou faltou embalo. os dois se resolvem com o pé direito.', 'riso']],
  },
  {
    id: 'tonho', cap: 2, kind: 'duelo', name: 'quinze aniversários', map: 'chapada', route: 'vendaval', type: 'caminhonete', prize: 1700,
    goal: { type: 'vencer', rival: 'tonho' }, skill: [0.16, 0.42, 0.7],
    antes: [
      ['tonho', 'trinta anos de estrada. perdi quinze aniversários da minha filha. contei um por um.', 'triste'],
      ['tonho', 'hoje ela está na chegada. prometi levar um troféu para casa.'],
      ['bravo', 'quer que eu alivie?'],
      ['tonho', 'se você aliviar, eu paro a caminhonete e te tiro da sua pela orelha.', 'serio'],
    ],
    radio: {
      larga: ['tonho', 'segura o chapéu, menino.', 'riso'], passou: ['tonho', 'vai, vai. descida também cansa.', 'riso'], passado: ['tonho', 'trinta anos sem atrasar uma carga!', 'riso'],
      meio: ['tonho', 'não enxerga nada? eu também não. vai pelo barulho.'], fim: ['tonho', 'ela está lá. estou vendo o lenço dela.', 'riso'],
    },
    depois: [
      ['bravo', 'seu tonho, o troféu é seu. leva para ela.'],
      ['tonho', 'levei. ela nem olhou para o troféu.', 'triste'],
      ['tonho', 'disse que foi a primeira vez na vida que me viu chegar.', 'riso'],
      ['tonho', 'fica com a boiadeira. não vou precisar dela tão cedo. tenho quinze aniversários para pagar.', 'riso'],
    ],
    perdeu: [['tonho', 'a estrada ensina devagar. volta amanhã, que ela ainda vai estar aqui.']],
  },

  // ------------------------------------------------------------------ 4: jaci
  {
    id: 'remedio', cap: 3, kind: 'missao', name: 'a ponte caiu', map: 'mata', route: 'rios', type: 'caminhonete', prize: 600,
    goal: { type: 'chegar', time: [140, 124, 113] },
    dica: 'a insulina tem de chegar gelada',
    antes: [
      ['jaci', 'eu conheço você.', 'serio'],
      ['bravo', 'muita gente conhece.'],
      ['jaci', 'não. eu conheço o seu peso. fui eu que tirei você de dentro daquele carro.', 'serio'],
      ['jaci', 'depois a gente conversa. a ponte caiu e a vila está sem insulina. o caminho agora é por dentro do rio.', 'serio'],
    ],
    radio: { meio: ['jaci', 'metade. a caixa ainda está fria.'], quase: ['jaci', 'o gelo está acabando. vem!', 'susto'] },
    depois: [
      ['jaci', 'chegou gelada. a dona creuza mandou um beijo.', 'riso'],
      ['bravo', 'você faz isso todo dia?'],
      ['jaci', 'todo dia alguém cai. nem todo mundo tem torcida.'],
    ],
    perdeu: [['jaci', 'consegui outra caixa com o posto vizinho. respira e vem de novo.']],
  },
  {
    id: 'vacina', cap: 3, kind: 'missao', name: 'carga de vidro', map: 'mata', route: 'expedicao', type: 'caminhonete', prize: 700,
    goal: { type: 'chegar', hits: [7, 5, 3] },
    dica: 'sem pressa. cada batida quebra um pouco da carga',
    antes: [
      ['jaci', 'agora é vacina, e vacina não gosta de tranco.'],
      ['bravo', 'eu também não.'],
      ['jaci', 'você ainda freia quando vê árvore.', 'serio'],
      ['bravo', 'você reparou.', 'triste'],
      ['jaci', 'reparar é o meu trabalho. aqui não é para chegar primeiro. é para chegar inteiro.'],
    ],
    radio: { meio: ['jaci', 'está indo bem. os vidros ainda estão conversando.', 'riso'], quase: ['jaci', 'cuidado, não cabe mais nenhum tranco.', 'susto'] },
    depois: [
      ['jaci', 'um ano atrás você chegaria dez minutos antes, com a caixa em pedaços.', 'riso'],
      ['bravo', 'a federação quer a sua assinatura para me deixar correr.', 'serio'],
      ['jaci', 'eu sei. então vamos até lá.', 'riso'],
    ],
    perdeu: [['jaci', 'quebrou. tem mais no posto. desta vez vem pensando na carga, e não no relógio.']],
  },
  {
    id: 'jaci', cap: 3, kind: 'duelo', name: 'a mesma chuva', map: 'mata', route: 'temporal', type: 'caminhonete', prize: 1900,
    goal: { type: 'vencer', rival: 'jaci' }, skill: [0.14, 0.44, 0.76],
    antes: [
      ['jaci', 'é a mesma curva. a mesma chuva, até.', 'serio'],
      ['bravo', 'eu sonho com ela toda noite.', 'triste'],
      ['jaci', 'eu corro aqui para o socorro chegar antes. hoje eu corro para ver se você consegue passar.'],
      ['jaci', 'se me vencer, eu assino a sua volta. se travar, eu te levo para casa.'],
    ],
    radio: {
      larga: ['jaci', 'respira. eu estou aqui do lado.'], passou: ['jaci', 'isso. assim mesmo.', 'riso'], passado: ['jaci', 'vem. eu abro o caminho.'], fim: ['jaci', 'falta pouco. continua comigo.'],
    },
    pista: [[765, 'jaci', 'é aqui. não olha para a árvore. olha para a saída.', 'serio'], [905, 'bravo', 'passei.', 'riso']],
    depois: [
      ['jaci', 'assinado. você está de volta.', 'riso'],
      ['bravo', 'obrigado por não me deixar dormir.'],
      ['jaci', 'tem uma coisa que não entrou no laudo. o tronco já estava rachado, e tinha marca de moto contornando a árvore.', 'serio'],
      ['bravo', 'só tinha uma moto na minha frente.', 'serio'],
      ['jaci', 'leva a onça. ela conhece caminho ruim, e essa conversa vai ser um.'],
    ],
    perdeu: [['jaci', 'você passou pela curva. hoje isso já é muito. descansa e a gente tenta de novo.', 'riso']],
  },

  // ------------------------------------------------------------------ 5: caio
  {
    id: 'roda', cap: 4, kind: 'missao', name: 'uma roda só', map: 'chapada', route: 'salina', type: 'moto', prize: 650,
    goal: { type: 'empina', value: [4, 6, 9] },
    dica: 'na reta, segure manobra até a frente subir. depois segure e solte para a agulha ficar no meio',
    antes: [
      ['zefa', 'o caio largou os carros. agora só corre de moto, e só fala com quem corre também.', 'triste'],
      ['bravo', 'faz dez anos que eu não subo numa.', 'susto'],
      ['zefa', 'moto não é força, é equilíbrio. olha a agulha no meio e esquece o resto.'],
      ['bravo', 'esquecer é a parte difícil.', 'triste'],
      ['zefa', 'por isso mesmo.', 'riso'],
    ],
    radio: { meio: ['zefa', 'subiu. não pensa em nada.'], quase: ['zefa', 'está quase. respira.'] },
    depois: [
      ['zefa', 'esse tempo todo sem pensar em nada. quando foi a última vez?', 'riso'],
      ['bravo', 'antes daquela árvore.', 'triste'],
    ],
    perdeu: [['zefa', 'você briga com ela. moto a gente convida.', 'riso']],
  },
  {
    id: 'show', cap: 4, kind: 'missao', name: 'noite de festa', map: 'mata', route: 'vagalumes', type: 'moto', prize: 750,
    goal: { type: 'pontos', value: [1500, 3000, 6000] },
    dica: 'emende manobras diferentes para multiplicar os pontos',
    antes: [
      ['lana', 'o caio anda sumido. só aparece onde tem festa.'],
      ['tico', 'então a gente faz uma. você empina, salta, derrapa, e eu filmo.', 'riso'],
      ['tonho', 'eu trouxe o café.', 'riso'],
      ['bravo', 'vocês vieram todos.', 'susto'],
      ['lana', 'achou que a gente entregava a chave e ia embora?', 'riso'],
    ],
    radio: { meio: ['tico', 'está lindo! faz outra diferente!', 'riso'], quase: ['tico', 'só mais uma para fechar o vídeo!', 'riso'] },
    depois: [
      ['tico', 'meio milhão de pessoas viram. uma delas foi ele.', 'riso'],
      ['caio', 'vi o vídeo. amanhã, na rampa da chapada. só nós dois.', 'serio'],
      ['tonho', 'só os dois, nada. a rampa é minha.', 'riso'],
    ],
    perdeu: [['tico', 'a bateria acabou. já carreguei. vamos de novo?', 'triste']],
  },
  {
    id: 'caio', cap: 4, kind: 'duelo', name: 'vento contra', map: 'chapada', route: 'mega', type: 'moto', prize: 3000,
    goal: { type: 'vencer', rival: 'caio' }, skill: [0.16, 0.48, 0.82],
    /** quem mais corre, só pela festa. */
    junto: [{ id: 'lana', model: 'gafanhoto', skill: 0.05 }, { id: 'tico', model: 'mosquito', skill: 0 }],
    antes: [
      ['caio', 'achei que você nunca mais ia olhar na minha cara.', 'triste'],
      ['bravo', 'a jaci me contou do tronco.', 'serio'],
      ['caio', 'eu vi que a árvore ia cair. apertei o rádio para avisar.', 'triste'],
      ['caio', 'aí eu soltei. por três segundos eu quis ganhar uma vez na vida.', 'triste'],
      ['bravo', 'e ganhou.', 'serio'],
      ['caio', 'a taça fica virada para a parede. eu não consigo olhar para ela.', 'triste'],
      ['bravo', 'passei um ano com raiva de uma árvore, caio. cansei. vamos correr.'],
    ],
    radio: {
      larga: ['caio', 'hoje eu não solto o botão.', 'serio'], passou: ['caio', 'é assim que eu lembro de você.', 'riso'], passado: ['caio', 'vem! não me deixa ganhar assim!', 'riso'],
      fim: ['caio', 'última reta. faz o que você sempre fez.', 'riso'],
    },
    pista: [[2180, 'caio', 'a rampa está livre. pode vir inteiro.'], [2960, 'caio', 'pedra na direita, depois do salto. estou avisando.']],
    depois: [
      ['caio', 'toma. a taça daquele ano sempre foi sua.'],
      ['bravo', 'fica com ela. só desvira da parede.', 'riso'],
      ['bravo', 'eu quero a deste ano.', 'riso'],
      ['caio', 'e eu, faço o quê?', 'triste'],
      ['bravo', 'domingo tem treino. leva o rádio.', 'riso'],
    ],
    perdeu: [['caio', 'não. assim não vale. larga de novo, que eu espero.']],
    final: [
      ['locutor', 'senhoras e senhores, depois de um ano fora, ele voltou. e não voltou sozinho.'],
      ['zefa', 'o médico ligou. queria saber se ainda tem ingresso.', 'riso'],
      ['tico', 'meu pai apertou as rodas pessoalmente.', 'riso'],
      ['lana', 'eu largo em segundo. rua é pista, lembra?', 'riso'],
      ['tonho', 'minha filha trouxe bolo. dezesseis velas.', 'riso'],
      ['jaci', 'eu fico na curva. só por garantia.', 'riso'],
      ['bravo', 'agora sim. corrida de verdade.', 'riso'],
    ],
  },
];

/** lê o progresso guardado, sem confiar nele: quantas etapas já foram, quantas vezes perdeu a de agora e o mais longe a que chegou. */
export function lerHistoria(raw) {
  const inteiro = (v, max) => (Number.isInteger(v) && v >= 0 ? Math.min(v, max) : 0);
  const at = inteiro(raw?.at, ETAPAS.length);
  return { at, fails: inteiro(raw?.fails, 99), far: Math.max(at, inteiro(raw?.far, ETAPAS.length)) };
}

/** as etapas de um capítulo. */
export const etapasDe = (cap) => ETAPAS.filter((e) => e.cap === cap);
export const etapa = (id) => ETAPAS.find((e) => e.id === id) ?? null;
