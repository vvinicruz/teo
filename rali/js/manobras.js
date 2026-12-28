/**
 * manobras: derrapar, girar, saltar, passar raspando, ultrapassar e, na moto, empinar e brincar no ar.
 *
 * cada uma vale pontos. manobras diferentes, uma atrás da outra, multiplicam; bater, cair ou voltar para a pista perde a sequência.
 * aqui só há conta: quem mostra é o painel, e quem troca os pontos por dinheiro é a caixa.
 */
import { EMPINA } from './physics.js';
import { clamp, smooth } from './util.js';

/** a lista da página de manobras. {mao} vira o nome do freio daquele veículo. `bike` = só de moto. */
export const MANOBRAS = [
  { id: 'derrapagem', name: 'derrapagem', how: 'entre na curva embalado, puxe o {mao} e deixe a traseira sair', gain: 'mais tempo de lado, mais pontos' },
  { id: 'cavalo', name: 'cavalo de pau', how: '{mao} puxado e direção toda virada, até ficar de costas', gain: 'cerca de 300' },
  { id: 'giro', name: 'giro completo', how: 'continue o cavalo de pau até dar a volta inteira', gain: 'cerca de 800' },
  { id: 'salto', name: 'salto', how: 'passe embalado pelos montes da pista', gain: 'mais tempo no ar, mais pontos' },
  { id: 'raspao', name: 'raspão', how: 'passe a um palmo de um tronco, pedra ou árvore, sem encostar', gain: 'de 120 a 210' },
  { id: 'passada', name: 'ultrapassagem', how: 'deixe um rival para trás', gain: 'de 120 a 240' },
  { id: 'empinada', name: 'empinada', how: 'segure manobra na reta. solte para baixar a frente', gain: 'quanto mais alto e mais tempo, mais pontos', bike: true },
  { id: 'lado', name: 'moto de lado', how: 'no ar, segure manobra enquanto vira, e solte antes de pousar', gain: 'de 250 a 600', bike: true },
  { id: 'maos', name: 'sem as mãos', how: 'no ar, segure manobra sem virar, e solte antes de pousar', gain: 'de 250 a 600', bike: true },
];

/** segundos para emendar a próxima antes de a sequência ser guardada, e até quanto ela multiplica. */
export const EMENDA = 3;
export const TETO = 5;
/** encostar mais de leve do que isto (m/s) não derruba a sequência. */
const LEVE = 2.2;
/**
 * derrapagem, em radianos: de que ângulo em diante conta, até onde continua contando e onde rende cheio.
 * a moto já faz qualquer curva um pouco de lado, então só vale quando a traseira sai mesmo.
 */
const LADO = { on: 0.19, off: 0.12, full: 0.38 };
const LADO_MOTO = { on: 0.33, off: 0.2, full: 0.62 };
const dezena = (v) => Math.round(v / 10) * 10;
const size = (t, [long, huge], names) => names[t >= huge ? 2 : t >= long ? 1 : 0];

export class Manobras {
  /** `bonus` = quanto valem a mais os pontos, conforme a assistência de direção. */
  constructor(race, bonus = 1) {
    this.race = race;
    this.bonus = bonus;
    this.side = race.player.spec.lean ? LADO_MOTO : LADO;
    /** pontos já guardados nesta corrida. */
    this.total = 0;
    /** a sequência em aberto. */
    this.sum = 0;
    this.kinds = [];
    this.left = 0;
    this.last = '';
    /** o que está acontecendo agora, por tipo. */
    this.on = {};
    this.ahead = race.cars.map((c) => c !== race.player && c.s > race.player.s);
    this.passed = 0;
    this.calm = 0;
    this.events = [];
    /** quantas de cada, nesta corrida. */
    this.tally = {};
    this.longest = 0;
    this.best = 0;
  }

  /** multiplica pelo número de manobras diferentes na sequência: repetir soma pontos, mas é variar que rende. */
  get mult() {
    return clamp(new Set(this.kinds).size, 1, TETO);
  }

  /** as novidades, uma vez só: fez, guarda e perde. */
  take() {
    const list = this.events;
    if (list.length) this.events = [];
    return list;
  }

  /** `t` = quantos segundos durou, para as conquistas. */
  score(id, name, points, t = 0) {
    const value = dezena(points);
    if (value <= 0) return;
    this.sum += value;
    this.kinds.push(id);
    this.left = EMENDA;
    this.last = name;
    this.tally[id] = (this.tally[id] ?? 0) + 1;
    this.longest = Math.max(this.longest, this.kinds.length);
    this.events.push({ type: 'fez', id, name, points: value, mult: this.mult, count: this.kinds.length, t });
  }

  bank() {
    if (!this.kinds.length) return;
    const points = dezena(this.sum * this.mult * this.bonus);
    this.total += points;
    this.best = Math.max(this.best, points);
    this.events.push({ type: 'guarda', points, total: this.total });
    this.clear();
  }

  lose() {
    const open = Object.values(this.on).reduce((sum, m) => sum + (m.points ?? 0), 0);
    const points = dezena((this.sum + open) * this.mult);
    if (points >= 50) this.events.push({ type: 'perde', points });
    this.on = {};
    this.calm = 0.8;
    this.clear();
  }

  clear() {
    this.sum = 0;
    this.kinds = [];
    this.left = 0;
    this.last = '';
  }

  /** fecha o que estiver em andamento e guarda tudo: é a linha de chegada. */
  finish() {
    for (const k of Object.keys(this.on)) this.close(k);
    this.bank();
    return this.total;
  }

  /** uma vez por quadro. */
  step(dt) {
    const { race } = this;
    const me = race.player;
    if (race.state !== 'corrida' || me.fallen > 0) return;
    // logo depois de uma batida, o carro rodando não é manobra
    if (this.calm > 0) {
      this.calm -= dt;
      this.passing(me);
      return;
    }
    this.slide(me, dt);
    this.whirl(me, dt);
    this.fly(me, dt);
    this.wheelie(me, dt);
    this.passing(me);
    if (Object.keys(this.on).length) this.left = Math.max(this.left, this.kinds.length ? 1 : 0);
    else if (this.kinds.length) {
      this.left -= dt;
      if (this.left <= 0) this.bank();
    }
  }

  close(kind) {
    const m = this.on[kind];
    delete this.on[kind];
    if (!m) return;
    if (kind === 'slide' && m.t > 0.5) this.score('derrapagem', size(m.t, [1.8, 3.2], ['derrapagem', 'derrapagem longa', 'derrapagem sem fim']), m.points);
    if (kind === 'wheelie' && m.t > 0.6) this.score('empinada', size(m.t, [2.5, 5], ['empinada', 'empinada longa', 'empinada sem fim']), m.points, m.t);
    if (kind === 'whirl') {
      const a = Math.abs(m.turn);
      // repetir o giro no mesmo lugar vale cada vez menos
      const again = 0.6 ** ((this.tally.giro ?? 0) + (this.tally.cavalo ?? 0));
      if (a > 5.7) this.score('giro', 'giro completo', 800 * again);
      else if (a > 2.6) this.score('cavalo', 'cavalo de pau', 300 * again);
    }
  }

  /** de lado, com a traseira solta. */
  slide(me, dt) {
    const angle = Math.abs(Math.atan2(me.side, Math.max(me.speed, 1)));
    const s = this.on.slide;
    const loose = me.speed > 7 && me.contact > 0.4 && angle > (s ? this.side.off : this.side.on);
    if (loose) {
      const m = s ?? (this.on.slide = { name: 'derrapagem', t: 0, points: 0, wait: 0 });
      m.t += dt;
      m.wait = 0.32;
      m.points += dt * 110 * clamp(angle / this.side.full, 0.5, 2) * clamp(me.speed / 22, 0.5, 1.5);
    } else if (s) {
      s.wait -= dt;
      if (s.wait <= 0) this.close('slide');
    }
  }

  /** rodando: soma quanto a frente já girou sem parar. */
  whirl(me, dt) {
    const w = this.on.whirl;
    const angle = Math.abs(Math.atan2(me.side, me.speed));
    const fast = Math.abs(me.yawRate) > (w ? 0.7 : 1.3) && me.contact > 0.4;
    if (fast && (w || (angle > 0.55 && Math.hypot(me.speed, me.side) > 5))) {
      // o quanto já tinha virado quando deu para perceber conta também
      const m = w ?? (this.on.whirl = { name: 'cavalo de pau', turn: Math.sign(me.yawRate) * angle, wait: 0, points: 0 });
      m.turn += me.yawRate * dt;
      m.wait = 0.25;
      m.name = Math.abs(m.turn) > 4 ? 'giro completo' : 'cavalo de pau';
      m.quiet = Math.abs(m.turn) < 1.9;
    } else if (w) {
      w.wait -= dt;
      if (w.wait <= 0) this.close('whirl');
    }
  }

  /** no ar: o tempo de voo e, na moto, o que se fez nele. só vale depois de pousar. */
  fly(me, dt) {
    const a = this.on.air;
    if (me.airTime > 0.22) {
      const m = a ?? (this.on.air = { name: 'salto', open: 0, points: 0 });
      m.t = me.airTime;
      m.points = 175 * m.t ** 1.2;
      if (me.trick > 0.3) {
        m.open += dt * me.trick;
        m.kind = me.twist ? 'lado' : 'maos';
        m.name = me.twist ? 'moto de lado' : 'sem as mãos';
        m.points += 220 + 520 * m.open;
        /** hora de soltar o botão. */
        m.now = me.eta < 0.38;
      } else m.now = false;
    } else if (a && me.airTime === 0) {
      delete this.on.air;
      if (a.t > 0.42) this.score('salto', size(a.t, [0.85, 1.25], ['salto', 'salto longo', 'voo']), 175 * a.t ** 1.2);
      if (a.open > 0.1) this.score(a.kind, a.name, 220 + 520 * a.open);
    }
  }

  /** a moto só na roda de trás: perto do ponto de equilíbrio rende mais. */
  wheelie(me, dt) {
    const w = this.on.wheelie;
    if (me.lift > (w ? 0.16 : 0.24)) {
      const m = w ?? (this.on.wheelie = { name: 'empinada', t: 0, points: 0 });
      m.t += dt;
      m.points += dt * 130 * (0.5 + 1.5 * smooth(0.35, EMPINA.even, me.lift)) * clamp(me.speed / 20, 0.5, 1.4) * (1 - 0.45 * me.help.care);
      m.now = me.help.care < 1 && me.lift > EMPINA.even;
    } else if (w) this.close('wheelie');
  }

  passing(me) {
    this.race.cars.forEach((c, i) => {
      if (!this.ahead[i] || me.s < c.s + 2.5) return;
      this.ahead[i] = false;
      this.passed++;
      this.score('passada', 'ultrapassagem', 60 + 60 * this.passed);
    });
  }

  /** o que veio da corrida: raspão vale ponto; batida, tombo e volta para a pista perdem a sequência. */
  happen(e) {
    const { race } = this;
    const me = race.player;
    if (race.state !== 'corrida') return;
    if (e.type === 'raspa') {
      if (this.calm <= 0) this.score('raspao', 'raspão', 210 - 130 * clamp(e.gap, 0, 0.7));
    } else if (e.type === 'bate') {
      if (e.what !== 'muda' && (e.car === me || e.other === me) && e.power > LEVE) this.lose();
    } else if ((e.type === 'tombo' && e.car === me) || e.type === 'volta') this.lose();
  }

  /** o que o painel mostra agora, ou nulo. */
  view() {
    let live = null;
    for (const m of Object.values(this.on)) if (!m.quiet && m.points >= 40 && (!live || m.points > live.points)) live = m;
    const whirl = this.on.whirl;
    if (whirl && !whirl.quiet) live = whirl;
    if (!live && !this.kinds.length) return null;
    return { name: live?.name ?? this.last, live: !!live, now: !!live?.now, points: dezena(this.sum + (live?.points ?? 0)), mult: this.mult, left: live ? 1 : clamp(this.left / EMENDA, 0, 1) };
  }
}
