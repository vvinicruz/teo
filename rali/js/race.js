/** regras da corrida: largada, posições, obstáculos que se mexem, público, trânsito, batidas, chegada e tempos. */
import { Driver } from './driver.js';
import { rival } from './modelos.js';
import { Car, hitCars, hitShape } from './physics.js';
import { Transito } from './transito.js';
import { clamp, lerp, noise2, rng } from './util.js';
import { VEICULOS } from './veiculos.js';

export const STEP = 1 / 120;
export const RIVALS = [
  { name: 'azul', skill: 0.0, bias: 0.7 },
  { name: 'branco', skill: 0.14, bias: -0.7 },
  { name: 'vermelho', skill: 0.28, bias: 0.3 },
];
/**
 * as três dificuldades. `add` = o quanto os rivais são melhores; `ease` = quanto aliviam quando estão longe na frente; `chase` = quanto
 * apertam atrás; `share` = quanto do ganho da sua garagem o veículo deles acompanha; `nerve` = o quanto a agulha do medidor de
 * equilíbrio é arisca; `traffic` = quantos veículos andam na rua ao mesmo tempo.
 */
export const LEVELS = [
  { id: 'facil', name: 'fácil', line: 'rivais tranquilos, pouco trânsito e equilíbrio mais manso', add: 0, ease: 0.6, chase: 1, share: 0.12, nerve: 0.75, traffic: 7 },
  { id: 'medio', name: 'médio', line: 'rivais que disputam a corrida até o fim', add: 0.2, ease: 0.76, chase: 1.03, share: 0.22, nerve: 1, traffic: 11 },
  { id: 'dificil', name: 'difícil', line: 'rivais no limite, rua cheia e prêmio 50% maior', add: 0.6, ease: 0.93, chase: 1.06, share: 0.38, nerve: 1.35, traffic: 16 },
];
export const COUNTDOWN = 3.6;
/** parado este tempo com o motor acelerando, está preso: é hora da ré. e depois deste outro, volta sozinho para a pista. */
const JAM = 0.7;
const GIVE_UP = 7;

export class Race {
  /**
   * `colliders` = árvores e pedras da beira da pista, separadas por trecho de 8 m. `kind` = o veículo do jogador; os rivais
   * correm com um do mesmo tipo. `solo` = treino, sem rival nenhum. `crowd` = quem está assistindo na beira. `field` = rivais
   * escolhidos a dedo, no lugar dos três de sempre: [{ kind, skill, bias }].
   */
  constructor(track, { level = 1, colliders = null, kind = VEICULOS.carro, solo = false, crowd = null, field = null } = {}) {
    this.track = track;
    this.kind = kind;
    this.solo = solo;
    this.line = track.lineFor(kind);
    this.colliders = colliders;
    this.time = 0;
    this.clock = -COUNTDOWN;
    this.state = 'largada';
    this.events = [];
    this.random = rng(track.route.seed + 5);
    this.player = new Car(track, 0, kind);
    this.cars = [this.player];
    this.drivers = [null];
    this.level = LEVELS[level] ?? LEVELS[1];
    const { add } = this.level;
    const s0 = track.startS;
    this.player.nerve = this.level.nerve;
    const theirs = rival(kind, this.level.share);
    const against = solo ? [] : field ?? RIVALS.map((r) => ({ kind: theirs, skill: r.skill + add, bias: r.bias }));
    // fila de dois em dois, com o jogador no fim
    const rows = against.length || 3;
    this.player.place(s0 - 10 - kind.grid * rows, 1.7, 0);
    against.forEach((r, i) => {
      const car = new Car(track, i + 1, r.kind);
      car.place(s0 - 10 - kind.grid * (rows - 1 - i), i % 2 ? 1.7 : -1.7, 0);
      this.cars.push(car);
      this.drivers.push(new Driver(track, car, { skill: clamp(r.skill, 0, 1), bias: r.bias }));
    });
    /** o trânsito, nas ruas que têm. */
    this.traffic = track.map.traffic ? new Transito(track, { count: this.level.traffic, seed: track.route.seed }) : null;
    /** todo mundo de quem um piloto desvia. */
    this.around = this.traffic ? [...this.cars, ...this.traffic.cars] : this.cars;
    this.done = this.cars.map(() => null);
    /** onde cada carro para depois de chegar. */
    this.park = this.cars.map(() => null);
    this.auto = null;
    /** até quantos m/s o piloto automático leva o carro do jogador. */
    this.cruise = 30;
    this.away = 0;
    this.safe = 0;
    /** há quanto tempo o jogador acelera sem sair do lugar. */
    this.still = 0;
    this.best = 0;
    this.down = false;
    /** a coisa que está passando rente ao jogador: some um instante depois de ficar para trás. */
    this.brush = null;
    this.moving = track.hazards.filter((h) => h.type === 'cai' || h.type === 'rola');
    for (const h of this.moving) this.arm(h);
    // mudas quebradas na corrida anterior voltam a ficar de pé
    for (const list of colliders ?? []) for (const sh of list ?? []) if (sh.soft) sh.off = false;
    /** quem assiste, separado por trecho de 8 m, só até onde um carro alcança. */
    this.crowd = [];
    for (const p of crowd ?? []) {
      p.hit = null;
      (this.crowd[Math.floor(p.s / 8)] ??= []).push(p);
    }
  }

  /** acelera e não sai do lugar, ou já está de ré: o botão de freio vira ré. */
  get jam() {
    return this.state === 'corrida' && (this.still > JAM || (this.player.gear === 0 && this.player.input.brake > 0.1));
  }

  arm(h) {
    h.state = 'espera';
    h.late = 1;
    h.t = 0;
    h.bounces = 0;
    if (h.type === 'cai') {
      h.angle = 0;
      h.rate = 0;
      for (const sh of h.shapes) sh.off = true;
    } else {
      h.pos = { x: h.from.x, y: h.from.y + h.to.r, z: h.from.z };
      h.turn = 0;
      for (const sh of h.shapes) sh.off = true;
    }
  }

  emit(type, data = {}) {
    this.events.push({ type, ...data });
  }

  /** entrega e esvazia a lista de acontecimentos (sons, partículas e avisos usam isso). */
  drain() {
    const e = this.events;
    this.events = [];
    return e;
  }

  position() {
    const me = this.player;
    let p = 1;
    for (let i = 1; i < this.cars.length; i++) {
      const mine = this.done[0];
      const his = this.done[i];
      if (mine !== null) {
        if (his !== null && his < mine) p++;
      } else if (his !== null || this.cars[i].s > me.s) p++;
    }
    return p;
  }

  progress() {
    const { startS, finishS } = this.track;
    return clamp((this.player.s - startS) / (finishS - startS), 0, 1);
  }

  /** `speed` = embalo com que volta para a pista. */
  reset(manual = true, speed = 7) {
    const { player: me, line } = this;
    const { n } = this.track;
    // nunca volta em cima de um obstáculo
    let s = clamp(me.s - (manual ? 6 : 3), 8, n - 8);
    for (const h of this.track.hazards) {
      if (h.lo !== undefined && Math.abs(h.s - s) < h.span + 7) s = h.s - h.span - 12;
    }
    s = clamp(s, 8, n - 8);
    me.place(s, line.d[Math.round(s)], this.state === 'corrida' ? speed : 0);
    this.down = false;
    this.safe = 1.6;
    this.away = 0;
    this.still = 0;
    this.emit('volta');
  }

  /** larga já andando, no metro `s`, sem contagem. os rivais vêm logo atrás. */
  roll(s, speed) {
    const { line, cars, drivers } = this;
    cars.forEach((car, i) => car.place(s - i * 14, line.d[Math.round(s - i * 14)], speed));
    for (const d of drivers) if (d) d.awake = true;
    this.state = 'corrida';
    this.clock = 0;
  }

  /** acabou antes da linha: o piloto automático assume e encosta logo adiante, longe de obstáculo e de água. */
  stop() {
    const { track, player } = this;
    const busy = (at) => track.hazards.some((h) => Math.abs(h.s - at) < (h.span ?? 6) + 16) || track.zones.some((z) => at > z.s0 - 12 && at < z.s1 + 12);
    let at = player.s + 75;
    while (busy(at) && at < track.n - 14) at += 6;
    this.park[0] = Math.min(at, track.n - 14);
    this.relay(player.d > 0 ? 1.5 : -1.5);
  }

  /** daqui em diante quem guia é o piloto automático. */
  relay(bias) {
    const { track, player } = this;
    this.state = 'chegada';
    player.input.trick = false;
    player.input.nitro = false;
    this.auto = new Driver(track, player, { skill: 0.3, bias });
    this.auto.awake = true;
  }

  step(dt) {
    this.time += dt;
    const { track, cars, player } = this;
    const before = this.clock;
    this.clock += dt;

    if (this.state === 'largada') {
      for (const n of [3, 2, 1]) if (before < -n && this.clock >= -n) this.emit('conta', { n });
      if (this.clock >= 0) {
        this.state = 'corrida';
        for (const d of this.drivers) if (d) d.awake = true;
        this.emit('conta', { n: 0 });
      }
    }
    const hold = this.state === 'largada';

    for (let i = 1; i < cars.length; i++) {
      const driver = this.drivers[i];
      const gap = cars[i].s - player.s;
      // rivais aliviam se abrirem demais e apertam se ficarem muito para trás.
      driver.pace = gap > 0 ? lerp(1, this.level.ease, clamp((gap - 30) / 130, 0, 1)) : lerp(1, this.level.chase, clamp((-gap - 60) / 200, 0, 1));
      if (this.done[i] !== null && cars[i].s > track.finishS + 25) driver.cap = clamp((this.park[i] - cars[i].s) * 0.5, 0, 40);
      driver.drive(dt, this.around);
    }
    if (this.auto) {
      this.auto.cap = clamp(((this.park[0] ?? track.n - 12) - player.s) * 0.45, 0, this.cruise);
      this.auto.drive(dt, this.around);
    }
    for (const car of cars) {
      if (hold) {
        const rev = car.input.throttle;
        car.input.throttle = 0;
        car.input.brake = 0;
        car.input.steer = 0;
        car.vx = 0;
        car.vz = 0;
        car.yawRate = 0;
        car.step(dt);
        car.rpm = lerp(car.rpm, 1300 + rev * 4800, 0.12);
        car.input.throttle = rev;
      } else {
        car.step(dt);
      }
    }

    if (player.oops) {
      player.oops = false;
      this.emit('tombo', { car: player, power: 9, x: player.x, z: player.z, alone: true });
    }

    this.moveHazards(dt);
    this.traffic?.step(dt, cars);
    this.collide();
    this.watch();
    if (this.brush && (this.brush.t += dt) > 0.15) {
      const { hit, gap, what } = this.brush;
      if (!hit && this.safe <= 0) this.emit('raspa', { gap, what });
      this.brush = null;
    }

    for (let i = 0; i < cars.length; i++) {
      // na história a corrida pode parar metros antes da linha: passar por ela depois não é chegar outra vez
      const over = i === 0 && this.state === 'chegada';
      if (this.done[i] === null && !over && cars[i].s >= track.finishS && this.state !== 'largada') {
        this.done[i] = this.clock;
        // para na ordem de chegada, um de cada lado: o primeiro vai mais longe
        const place = this.done.filter((t) => t !== null).length - 1;
        this.park[i] = track.n - 14 - place * 11;
        const bias = place % 2 ? 1.7 : -1.7;
        if (i) this.drivers[i].bias = bias;
        if (i === 0) {
          this.relay(bias);
          this.emit('chegada', { position: this.position(), time: this.clock });
        }
      }
    }

    if (player.fallen > 0) this.down = true;
    else if (this.down) {
      // o piloto levantou: volta para a pista já andando, antes do que derrubou ele
      this.down = false;
      if (this.state === 'corrida') this.reset(false, 12);
    }
    if (this.state === 'corrida') {
      if (this.safe > 0) this.safe -= dt;
      const far = this.track.outside(player.x, player.z, player.d) || player.s < 4;
      // na praia dá para passear um pouco; quem fica rodando na areia longe da avenida volta depois de uns 10 segundos
      const lost = Math.abs(player.d) > track.hw[Math.round(clamp(player.s, 0, track.n - 1))] + 22;
      this.away = far ? this.away + dt : lost ? this.away + dt * 0.16 : 0;
      if (this.away > 1.6) this.reset(false);
      const push = player.input.throttle > 0.5 && Math.abs(player.speed) < 1.2 && player.fallen <= 0;
      if (push) this.still += dt;
      // de ré não conta, e andar um pouco já zera
      else if (Math.abs(player.speed) > 2.5 || player.gear === 0) this.still = 0;
      if (this.still > GIVE_UP) this.reset(false);
    }
  }

  /** leva um obstáculo que se mexe direto para o lugar final: árvore já caída, pedra já parada. */
  settle(h) {
    if (h.state === 'parado') return;
    h.state = 'movendo';
    h.t = 0;
    h.rate = 0.42;
    h.angle = 0.02;
    for (let i = 0; i < 1500 && h.state === 'movendo'; i++) this.moveHazards(STEP, h);
  }

  /** quem está chegando perto deste obstáculo que se mexe: ele cai para o primeiro que vier, seja quem for. */
  comes(h) {
    for (const c of this.cars) {
      const gap = h.s - c.s;
      const speed = Math.max(c.speed, 8);
      // `late` = esta demora mais a cair do que as outras
      if (gap > -5 && gap < (h.type === 'cai' ? 26 + speed * 2.9 : 22 + speed * 2.6) * (h.late ?? 1)) return c;
    }
    return null;
  }

  /** `only` = mexe só este obstáculo. */
  moveHazards(dt, only = null) {
    for (const h of only ? [only] : this.moving) {
      if (h.state === 'espera') {
        const by = this.state === 'corrida' && this.comes(h);
        if (by) {
          h.state = 'movendo';
          h.rate = 0.42;
          h.angle = 0.02;
          this.emit(h.type === 'cai' ? 'estala' : 'rola', { hazard: h, by });
        }
      } else if (h.state === 'movendo') {
        h.t += dt;
        if (h.type === 'cai') {
          h.rate += 1.75 * Math.sin(Math.max(h.angle, 0.03)) * dt;
          h.angle += h.rate * dt;
          const end = Math.PI / 2;
          if (h.angle > 1.18) for (const sh of h.shapes) sh.off = false;
          if (h.angle >= end) {
            h.angle = end;
            h.bounces = (h.bounces ?? 0) + 1;
            if (h.rate > 0.45 && h.bounces < 4) {
              if (h.bounces === 1) this.emit('tombou', { hazard: h });
              h.rate *= -0.16;
            } else {
              h.state = 'parado';
            }
          }
        } else {
          const T = 2.5;
          const k = clamp(h.t / T, 0, 1);
          const e = 1 - (1 - k) * (1 - k);
          const { from, to } = h;
          const x = lerp(from.x, to.x, e);
          const z = lerp(from.z, to.z, e);
          const ground = this.track.heightAt(x, z, h.s);
          const hop = Math.abs(Math.sin(k * Math.PI * 3.5)) * (1 - k) * 2.1;
          h.turn += (Math.hypot(x - h.pos.x, z - h.pos.z)) / to.r;
          h.pos.x = x;
          h.pos.z = z;
          h.pos.y = ground + to.r * 0.8 + hop;
          h.hop = hop;
          const sh = h.shapes[0];
          sh.ax = sh.bx = x;
          sh.az = sh.bz = z;
          sh.y = h.pos.y + to.r;
          sh.off = hop > 1.4;
          if (k >= 1) h.state = 'parado';
        }
      }
    }
  }

  /** pancada forte derruba quem está de moto. */
  topple(car, hit, ghost = false) {
    const { fall } = car.spec;
    if (!fall || hit < fall || ghost || car.fallen > 0 || this.state === 'largada') return;
    const nx = car.x - car.hitX;
    const nz = car.z - car.hitZ;
    const l = Math.hypot(nx, nz) || 1;
    if (car.drop(nx / l, nz / l)) this.emit('tombo', { car, power: hit, x: car.x, z: car.z });
  }

  /** passou perto de alguma coisa parada, em velocidade: guarda a menor folga e se encostou. */
  graze(sh, what) {
    const { player: me, brush } = this;
    if (me.gap > 0.7 || (me.speed < 13 && brush?.sh !== sh)) return;
    if (brush?.sh !== sh) {
      // um monte de toras é uma coisa só
      if (brush?.what === what) this.brush = { sh, what, gap: Math.min(brush.gap, me.gap), hit: brush.hit || me.gap < 0, t: 0 };
      else this.brush = { sh, what, gap: me.gap, hit: me.gap < 0, t: 0 };
      return;
    }
    brush.gap = Math.min(brush.gap, me.gap);
    brush.hit ||= me.gap < 0;
    brush.t = 0;
  }

  /** quem assiste e não saiu da frente pula para fora, e o jogador que passou por cima do público perde pontos. */
  watch() {
    if (!this.crowd.length || this.state === 'largada') return;
    for (const car of this.cars) {
      const v = Math.hypot(car.vx, car.vz);
      if (v < 2.5 || car.fallen > 0) continue;
      const c = Math.floor(car.s / 8);
      const { half, r } = car.body;
      const fx = Math.sin(car.yaw);
      const fz = Math.cos(car.yaw);
      for (let k = c - 1; k <= c + 1; k++) {
        for (const p of this.crowd[k] ?? []) {
          if (p.hit) continue;
          const dx = p.x - car.x;
          const dz = p.z - car.z;
          const along = clamp(dx * fx + dz * fz, -half, half);
          const ox = dx - fx * along;
          const oz = dz - fz * along;
          if (ox * ox + oz * oz > (r + 0.34) ** 2) continue;
          // sai para o lado de fora da pista, e um pouco para onde o carro ia
          const { tx, tz } = heading(this.track, p.s);
          const out = Math.sign(p.d) || 1;
          const l = Math.hypot(-tz * out * 1.6 + car.vx / v, tx * out * 1.6 + car.vz / v) || 1;
          p.hit = { t: this.time, x: (-tz * out * 1.6 + car.vx / v) / l, z: (tx * out * 1.6 + car.vz / v) / l, power: clamp(v / 22, 0.35, 1) };
          this.emit('publico', { car, person: p, power: v, x: p.x, z: p.z });
        }
      }
    }
  }

  collide() {
    const { cars, track, colliders } = this;
    for (const car of cars) {
      car.impact = 0;
      const ghost = car === this.player && this.safe > 0;
      for (const h of track.hazards) {
        if (!h.shapes?.length || Math.abs(h.s - car.s) > 16) continue;
        for (const sh of h.shapes) {
          const hit = hitShape(car, sh);
          if (car === this.player) this.graze(sh, h.type);
          if (hit > 1.2) this.emit('bate', { car, power: hit, what: h.type, x: car.hitX, z: car.hitZ });
          this.topple(car, hit, ghost);
        }
      }
      if (colliders) {
        const c = Math.floor(car.s / 8);
        for (let k = c - 1; k <= c + 1; k++) {
          const list = colliders[k];
          if (!list) continue;
          for (const sh of list) {
            const hit = hitShape(car, sh);
            if (car === this.player && !sh.soft) this.graze(sh, 'arvore');
            if (hit > (sh.soft ? 0 : 1.2)) this.emit('bate', { car, power: hit, what: sh.soft ? 'muda' : 'arvore', x: car.hitX, z: car.hitZ, tree: sh });
            if (!sh.soft) this.topple(car, hit, ghost);
          }
        }
      }
      if (ghost) car.impact = 0;
    }
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        if (this.safe > 0 && i === 0) continue;
        const hit = hitCars(cars[i], cars[j]);
        if (hit > 0.8) this.emit('bate', { car: cars[i], other: cars[j], power: hit, what: 'carro', x: cars[i].hitX, z: cars[i].hitZ });
        // entre motos quem cai é quem vinha atrás e acertou a outra
        if (hit) this.topple(cars[i].s < cars[j].s ? cars[i] : cars[j], hit);
      }
    }
    this.traffic?.hit(cars, (car, other, hit) => {
      if (hit > 0.8) this.emit('bate', { car, other, power: hit, what: 'transito', x: car.hitX, z: car.hitZ });
      this.topple(car, hit);
    }, (car, other) => {
      if (car === this.player) this.graze(other, 'transito');
    }, this.safe > 0 ? this.player : null);
  }
}

/** direção da pista neste ponto. */
const heading = (track, s) => {
  const i = clamp(Math.round(s), 0, track.n - 1);
  return { tx: track.tx[i], tz: track.tz[i] };
};

/** pequena variação de aderência por carro, para os rivais não andarem colados. */
export const wobble = (id, t) => noise2(t * 0.2, id * 7.7);
