/**
 * taças e conquistas. aqui só há conta: quem desenha é o menu e o painel.
 *
 * taça = a melhor colocação em cada percurso, com qualquer veículo. sai dos tempos que já estavam guardados.
 * conquista = um feito. `of` diz quanto já foi feito e `goal` quanto falta juntar; sem `of`, é a corrida que entrega.
 */
import { ETAPAS } from './capitulos.js';
import { NIVEL_MAX, TODOS, niveis } from './modelos.js';
import { HAZARDS, MAPS, isNight } from './routes.js';
import { FROTA } from './veiculos.js';

export const PERCURSOS = MAPS.flatMap((map) => map.routes.map((route) => ({ map, route })));
/** km/h, metros no ar, fração da pista e segundos: as medidas dos feitos de uma corrida só. */
export const VELOZ = 150;
export const SALTO = 30;
/** pontos de manobra em uma corrida, e segundos com a moto empinada. */
export const SHOW = 3000;
export const EMPINADA = 5;
/** metros de um voo de mega rampa, e segundos da caminhonete em duas rodas. */
export const SALTAO = 85;
export const BEIRADA = 4;
/** raspões no trânsito em uma corrida, sem encostar em ninguém. */
export const FININHOS = 5;
/** pinturas, desenhos, adesivos, rodas e peças de carroceria. */
const ESTILO = 5;
const CEDO = 0.2;
const TRIZ = 0.5;
/** encostar de leve em outro carro, abaixo disto (m/s), não conta como batida. */
const LEVE = 2;

const wins = (g, list) => list.filter(({ map, route }) => g.place(map.id, route.id) === 1).length;
const best = (g) => Math.min(...PERCURSOS.map(({ map, route }) => g.place(map.id, route.id) ?? 9));
const land = (id, name, text) => {
  const list = PERCURSOS.filter((p) => p.map.id === id);
  return { id, name, text, goal: list.length, of: (g) => wins(g, list) };
};

const title = (id, name, text) => ({ id: `copa-${id}`, name, text, goal: 1, of: (g) => (g.data.copas[id].best === 1 ? 1 : 0) });

export const CONQUISTAS = [
  { id: 'chegada', name: 'bandeirada', text: 'termine uma corrida', goal: 1, of: (g) => (best(g) <= 4 ? 1 : 0) },
  { id: 'podio', name: 'no pódio', text: 'chegue entre os três primeiros', goal: 1, of: (g) => (best(g) <= 3 ? 1 : 0) },
  { id: 'vitoria', name: 'lugar mais alto', text: 'vença uma corrida', goal: 1, of: (g) => (best(g) === 1 ? 1 : 0) },
  { id: 'frota', name: 'três chaves', text: 'termine uma corrida com cada veículo', goal: FROTA.length, of: (g) => FROTA.filter((v) => PERCURSOS.some(({ map, route }) => g.best(map.id, route.id, v.id)?.position)).length },
  { id: 'limpa', name: 'pista limpa', text: 'termine sem bater em nada' },
  { id: 'voo', name: 'sem asas', text: `voe mais de ${SALTO} metros em um salto` },
  { id: 'veloz', name: 'pé embaixo', text: `passe de ${VELOZ} km/h` },
  { id: 'virada', name: 'de trás para a frente', text: 'esteja em último na metade e vença' },
  { id: 'ponta', name: 'de ponta a ponta', text: 'assuma a frente logo no começo e não perca mais' },
  { id: 'triz', name: 'por um triz', text: 'vença por menos de meio segundo' },
  { id: 'noite', name: 'coruja', text: 'vença uma corrida à noite' },
  { id: 'dentro', name: 'olho na estrada', text: 'vença com a câmera de dentro do começo ao fim' },
  { id: 'braco', name: 'no braço', text: 'termine uma corrida com a assistência de direção desligada' },
  { id: 'campeao', name: 'osso duro', text: 'vença uma corrida no difícil' },
  { id: 'queda', name: 'levanta e vai', text: 'caia da moto e ainda chegue ao pódio' },
  { id: 'sequencia', name: 'uma atrás da outra', text: 'emende 4 manobras diferentes' },
  { id: 'piao', name: 'pião', text: 'dê um giro completo na pista' },
  { id: 'empina', name: 'uma roda só', text: `empine a moto por ${EMPINADA} segundos` },
  { id: 'beirada', name: 'meio fora do chão', text: `ande ${BEIRADA} segundos em duas rodas com a caminhonete` },
  { id: 'mega', name: 'cadê o chão?', text: `voe mais de ${SALTAO} metros em um salto só` },
  { id: 'nitro', name: 'até a última gota', text: 'esvazie um tanque cheio de nitro de uma vez' },
  { id: 'transito', name: 'hora do rush', text: `tire ${FININHOS} finos no trânsito e chegue sem encostar em ninguém` },
  { id: 'show', name: 'artista da pista', text: 'faça 3.000 pontos de manobra em uma corrida' },
  { id: 'pontos', name: 'quem viu, viu', text: 'junte 50.000 pontos de manobra', goal: 50000, of: (g) => g.data.soma.pontos },
  { id: 'chave', name: 'primeira chave', text: 'vença um duelo do modo história', goal: 1, of: (g) => duels(g) },
  { id: 'volta', name: 'a volta por cima', text: 'termine o modo história', goal: ETAPAS.length, of: (g) => g.data.historia.far },
  { id: 'compra', name: 'cheiro de novo', text: 'tenha um veículo além dos de fábrica', goal: 1, of: (g) => g.data.owned.length },
  { id: 'estilo', name: 'cara própria', text: `tenha ${ESTILO} itens de personalização`, goal: ESTILO, of: (g) => g.data.items.length },
  { id: 'oficina', name: 'no talo', text: 'deixe um veículo com todas as peças no máximo', goal: 1, of: (g) => Object.values(g.data.parts).filter((p) => niveis(p).every((n) => n === NIVEL_MAX)).length },
  { id: 'colecao', name: 'garagem cheia', text: `tenha os ${TODOS.length} veículos`, goal: TODOS.length, of: (g) => TODOS.filter((m) => g.owns(m.id)).length },
  { id: 'fantasma', name: 'adeus, fantasma', text: 'chegue na frente do seu próprio fantasma' },
  { id: 'filme', name: 'atrás das câmeras', text: 'veja o filme das 12 técnicas até o fim' },
  { id: 'desvios', name: 'olho vivo', text: 'passe por 60 obstáculos sem encostar', goal: 60, of: (g) => g.data.soma.desvios },
  { id: 'travessias', name: 'pé molhado', text: 'atravesse um rio ou lago 10 vezes', goal: 10, of: (g) => g.data.soma.travessias },
  { id: 'placas', name: 'desculpa, placa', text: 'derrube 15 placas', goal: 15, of: (g) => g.data.soma.placas },
  { id: 'estrada', name: 'estrada longa', text: 'rode 50 km', goal: 50, unit: 'km', of: (g) => Math.floor(g.data.soma.metros / 1000) },
  { id: 'recordes', name: 'cada vez mais rápido', text: 'melhore 5 vezes um tempo seu', goal: 5, of: (g) => g.data.soma.recordes },
  title('serra', 'campeão da serra', 'vença o campeonato da serra gelada'),
  title('mata', 'campeão da mata', 'vença o campeonato da mata fechada'),
  title('chapada', 'campeão da chapada', 'vença o campeonato da chapada'),
  title('rio', 'campeão do rio', 'vença o campeonato do rio de janeiro'),
  { id: 'triplice', name: 'quatro coroas', text: 'vença os quatro campeonatos', goal: MAPS.length, of: (g) => titles(g) },
  land('serra', 'a serra é sua', 'vença todos os percursos da serra gelada'),
  land('mata', 'a mata é sua', 'vença todos os percursos da mata fechada'),
  land('chapada', 'a chapada é sua', 'vença todos os percursos da chapada'),
  land('rio', 'copacabana é sua', 'vença todos os percursos do rio de janeiro'),
  { id: 'estante', name: 'estante cheia', text: 'ganhe uma taça em cada percurso', goal: PERCURSOS.length, of: (g) => cups(g) },
  { id: 'ouro', name: 'só ouro', text: 'vença todos os percursos', goal: PERCURSOS.length, of: (g) => wins(g, PERCURSOS) },
];

/** quantos duelos da história já foram vencidos. */
export const duels = (g) => ETAPAS.slice(0, g.data.historia.far).filter((e) => e.kind === 'duelo').length;
/** quantos campeonatos já foram vencidos. */
export const titles = (g) => MAPS.filter((m) => g.data.copas[m.id].best === 1).length;
/** quantos percursos já têm taça. */
export const cups = (g) => PERCURSOS.filter(({ map, route }) => (g.place(map.id, route.id) ?? 9) <= 3).length;

export class Trofeus {
  /** `pay` = chamado a cada conquista nova, para o prêmio dela cair na conta. */
  constructor(guarda, pay = () => {}) {
    this.guarda = guarda;
    this.pay = pay;
    this.race = null;
    this.run = null;
    /** conquistas que ainda não apareceram na tela. */
    this.news = [];
    // quem já jogava recebe de uma vez o que já tinha feito, sem uma fila de avisos
    this.check();
    this.news = [];
  }

  has(id) {
    return this.guarda.data.feitos.includes(id);
  }

  give(id) {
    if (this.has(id)) return;
    const c = CONQUISTAS.find((x) => x.id === id);
    this.guarda.set({ feitos: [...this.guarda.data.feitos, id] });
    this.pay(c);
    this.news.push(c);
    this.run?.won.push(c);
  }

  /** entrega as que saem das taças e das somas. */
  check() {
    for (const c of CONQUISTAS) if (c.of && c.of(this.guarda) >= c.goal) this.give(c.id);
  }

  /** uma manobra feita, com a sequência em que ela entrou. */
  trick({ type, id, mult, t }) {
    if (type !== 'fez') return;
    if (mult >= 4) this.give('sequencia');
    if (id === 'giro') this.give('piao');
    if (id === 'empinada' && t >= EMPINADA) this.give('empina');
    if (id === 'borda' && t >= BEIRADA) this.give('beirada');
    if (id === 'raspao' && this.run && this.race.traffic) this.run.near++;
  }

  /** os pontos de manobra de quem chegou ao fim. os do treino entram na soma, mas o melhor de uma corrida é só de corrida. */
  points(n, solo = false) {
    const { soma } = this.guarda.data;
    soma.pontos += n;
    if (!solo) {
      soma.melhor = Math.max(soma.melhor, n);
      if (n >= SHOW) this.give('show');
    }
    this.check();
  }

  add(key, n = 1) {
    this.guarda.data.soma[key] += n;
    this.check();
  }

  /** as novas, uma vez só. */
  take() {
    const list = this.news;
    if (list.length) this.news = [];
    return list;
  }

  begin(race) {
    const { track, player } = race;
    this.race = race;
    this.run = {
      x: player.x, z: player.z, hits: 0, falls: 0, resets: 0, km: Math.floor(this.guarda.data.soma.metros / 1000),
      /** de cada obstáculo: 0 = pela frente, 1 = encostou, 2 = já passou. */
      marks: track.hazards.map(() => 0),
      wet: track.zones.map(() => false),
      near: 0, gas: 0, up: null, half: false, last: false, front: null, inside: true, alone: true, won: [],
    };
  }

  /** uma vez por quadro. `mode` = câmera escolhida, `help` = nível da assistência de direção. */
  step(mode, help) {
    const { race, run } = this;
    if (!run || race.state !== 'corrida') return;
    const { soma } = this.guarda.data;
    const me = race.player;
    const moved = Math.hypot(me.x - run.x, me.z - run.z);
    // um pulo grande é a volta para a pista, não estrada rodada
    if (moved < 8) soma.metros += moved;
    run.x = me.x;
    run.z = me.z;
    const km = Math.floor(soma.metros / 1000);
    if (km !== run.km) {
      run.km = km;
      this.check();
    }
    if (me.speed * 3.6 > VELOZ) this.give('veloz');
    // o tanque cheio que queima sem soltar o botão, até secar
    if (me.burn > 0) {
      if (me.tank <= 0.01 && run.gas > 0.95) this.give('nitro');
    } else run.gas = me.tank;
    if (me.airTime > 0) run.up ??= { x: me.x, z: me.z };
    else if (run.up) {
      const far = Math.hypot(me.x - run.up.x, me.z - run.up.z);
      if (far > SALTO) this.give('voo');
      if (far > SALTAO) this.give('mega');
      run.up = null;
    }
    if (mode !== 'capo') run.inside = false;
    if (help !== 'desligada') run.alone = false;
    const done = race.progress();
    const place = race.position();
    if (!run.half && done >= 0.5 && !race.solo) {
      run.half = true;
      run.last = place === race.cars.length;
    }
    run.front = place === 1 ? run.front ?? done : null;
    this.pass(me.s);
  }

  /** obstáculos, rios e lagos que ficaram para trás. */
  pass(s) {
    const { run } = this;
    const { hazards, zones } = this.race.track;
    for (let i = 0; i < hazards.length; i++) {
      const h = hazards[i];
      if (run.marks[i] === 2 || s < h.s) continue;
      if (s < h.s + (h.span ?? 3) + 4) continue;
      const clean = run.marks[i] === 0;
      run.marks[i] = 2;
      if (clean && HAZARDS[h.type]?.block) this.add('desvios');
    }
    for (let i = 0; i < zones.length; i++) {
      if (run.wet[i] || s < zones[i].s1 + 4) continue;
      run.wet[i] = true;
      this.add('travessias');
    }
  }

  happen(e) {
    const { race, run } = this;
    if (!run || race.state !== 'corrida') return;
    const me = race.player;
    if (e.type === 'bate' && e.what !== 'muda' && (e.car === me || e.other === me)) {
      if (e.what !== 'carro' || e.power > LEVE) run.hits++;
      const i = race.track.hazards.findIndex((h) => h.type === e.what && Math.abs(h.s - me.s) < 20);
      if (run.marks[i] === 0) run.marks[i] = 1;
    } else if (e.type === 'tombo' && e.car === me) run.falls++;
    else if (e.type === 'volta') {
      run.resets++;
      run.up = null;
    }
  }

  /** chamado depois de guardar o tempo. `beat` = passou o próprio fantasma. na história não há `position`. devolve tudo que esta corrida rendeu. */
  finish({ position, first, record, beat = false }) {
    const { race, run } = this;
    if (!race.solo && position) this.arrive(position);
    if (beat) this.give('fantasma');
    if (record && !first) this.guarda.data.soma.recordes++;
    this.check();
    this.save();
    this.run = null;
    this.news = [];
    return run.won;
  }

  /** o que só vale contra rivais. */
  arrive(position) {
    const { race, run } = this;
    const { track, cars, player, level } = race;
    if (run.hits + run.falls + run.resets === 0) this.give('limpa');
    if (run.falls > 0 && position <= 3) this.give('queda');
    if (run.alone) this.give('braco');
    if (run.near >= FININHOS && run.hits === 0) this.give('transito');
    if (position === 1) {
      const gap = Math.min(...cars.filter((c) => c !== player).map((c) => (track.finishS - c.s) / Math.max(c.speed, 8)));
      if (gap < TRIZ) this.give('triz');
      if (run.last) this.give('virada');
      if (run.front !== null && run.front <= CEDO) this.give('ponta');
      if (isNight(track.route)) this.give('noite');
      if (run.inside) this.give('dentro');
      if (level.id === 'dificil') this.give('campeao');
    }
  }

  /** a corrida parou no meio: o que foi somado até aqui vale. */
  save() {
    this.guarda.set({ soma: this.guarda.data.soma });
  }
}
