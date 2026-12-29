/**
 * a apresentação antes da largada: as tomadas de câmera, por onde os veículos chegam ao lugar deles no grid e onde fica
 * quem bate a bandeira. só contas, sem gráficos.
 */
import { clamp, lerp, wrapAngle } from './util.js';

/** m/s² com que cada um freia para parar no lugar, e a pressa máxima de quem vem chegando. */
const FREIO = 3.4;
const PASSO = 9;
/** passos da física antes de a tomada aparecer, para a suspensão já estar assentada. */
const EMBALO = 45;

/** quem bate a bandeira, de frente para quem vem: na largada, na beira da pista logo à frente do seu veículo (`from` = o metro em que ele larga). sem `from`, logo antes do arco da chegada. */
export function fiscal(track, from = null) {
  const s = from === null ? track.finishS - 5 : from + 12.5;
  const d = track.hw[Math.round(s)] + 0.35;
  const p = track.toWorld(s, d, {});
  return { s, d, x: p.x, y: track.heightAt(p.x, p.z, s), z: p.z, yaw: p.th + Math.PI - 0.35 };
}

export class Entrada {
  /** `race` = a corrida com todo mundo já no lugar de largar. */
  constructor(race) {
    this.race = race;
    this.track = race.track;
    this.slots = race.cars.map((c) => ({ s: c.s, d: c.d }));
    this.flag = fiscal(this.track, race.player.s);
    this.list = this.takes();
    this.i = -1;
    this.t = 0;
    this.done = false;
    /** troca de tomada: a câmera corta e o que estava na tela muda de lugar. */
    this.cut = true;
    race.state = 'entrada';
    this.next();
  }

  /** a tomada que está passando. */
  get take() {
    return this.list[this.i];
  }

  /** segundos da apresentação inteira. */
  get length() {
    return this.list.reduce((sum, q) => sum + q.time, 0);
  }

  /** ponto do mundo a `h` metros do chão, no metro `s` e a `d` metros do meio da pista. */
  at(s, d, h) {
    const { track } = this;
    const p = track.toWorld(s, d, {});
    const inside = Math.abs(d) < track.hw[clamp(Math.round(s), 0, track.n - 1)];
    return [p.x, (inside ? track.roadAt(s, d, p.x, p.z) : track.heightAt(p.x, p.z, s)) + h, p.z];
  }

  /**
   * cada tomada: `time` = segundos; `back` = a quantos metros do lugar cada um entra em cena (0 = já parado).
   * a câmera pode ir de um ponto a outro (`eye` e `to`, no começo e no fim), ficar parada acompanhando o seu veículo (`follow`)
   * ou andar junto dele (`shot`, como no filme das técnicas). `lens` = lente com a tela em pé e deitada.
   */
  takes() {
    const { track, slots, flag } = this;
    const [me, ...rest] = slots;
    const s0 = track.startS;
    const at = (...p) => this.at(...p);
    const edge = track.hw[Math.round(me.s)];
    const list = [
      { id: 'lugar', time: 2.7, back: 34, eye: [at(s0 + 48, 1, 15), at(s0 + 31, 0.4, 8.6)], to: [at(s0 - 6, 0, 2), at(s0 - 15, 0, 1.2)], lens: [60, 45] },
      { id: 'chega', time: 2, back: 20, eye: [at(me.s - 3.4, edge - 0.3, 0.34), at(me.s - 3.8, edge - 0.3, 0.42)], follow: [0, 0.55, 0.7], lens: [56, 40] },
      { id: 'voce', time: 2.3, back: 7, shot: { at: [2.85, 0.95, 2.9], slide: [0.1, 0.05, -2.6], to: [0, 0.66, 0.35], see: [0.6, 0.5, 0.4], fov: [66, 40], steady: 0.9 } },
    ];
    if (rest.length) {
      const front = Math.max(...rest.map((q) => q.s));
      const back = Math.min(...rest.map((q) => q.s));
      const mid = (front + back) / 2;
      list.push({ id: 'rivais', time: 2.2, back: 0, eye: [at(front + 8, 3.1, 1.15), at(front + 7, 0.7, 1)], to: [at(lerp(mid, front, 0.4), -0.2, 0.75), at(lerp(mid, front, 0.6), -0.2, 0.75)], lens: [74, 40] });
    }
    // de frente para quem segura a bandeira, um pouco de baixo
    const f = flag.yaw + 0.35;
    const near = (ahead, side, h) => [flag.x + Math.sin(f) * ahead + Math.cos(f) * side, flag.y + h, flag.z + Math.cos(f) * ahead - Math.sin(f) * side];
    list.push({ id: 'bandeira', time: 2.1, back: 0, eye: [near(3.9, -1.5, 1.2), near(3.3, -1.1, 1.35)], to: [near(0, -0.25, 1.4), near(0, -0.3, 1.9)], lens: [62, 44] });
    return list;
  }

  /** passa para a próxima tomada, com cada um no ponto em que entra em cena. */
  next() {
    this.i++;
    this.t = 0;
    if (this.i >= this.list.length) {
      this.i = this.list.length - 1;
      this.done = true;
      return;
    }
    this.cut = true;
    const { back } = this.take;
    this.race.cars.forEach((car, i) => {
      const { s, d } = this.slots[i];
      const from = Math.max(3, s - back);
      car.place(from, d, Math.min(PASSO, Math.sqrt(2 * FREIO * (s - from))));
    });
    for (let k = 0; k < (back ? 6 : EMBALO); k++) this.drive(1 / 120);
  }

  /** cada um segue reto até o lugar dele e para ali. */
  drive(dt) {
    this.race.cars.forEach((car, i) => {
      const slot = this.slots[i];
      const left = slot.s - car.s;
      const { input } = car;
      input.hand = false;
      if (left < 0.12 || (left < 0.6 && Math.abs(car.speed) < 0.25)) {
        // parou: o pé no freio engataria a ré
        input.throttle = 0;
        input.brake = 0;
        input.steer = 0;
        car.vx *= 0.8;
        car.vz *= 0.8;
        car.yawRate = 0;
      } else {
        const err = Math.min(PASSO, Math.sqrt(2 * FREIO * left)) - car.speed;
        input.throttle = err > 0 ? clamp(err * 0.35, 0, 0.5) : 0;
        input.brake = err < -0.25 && car.speed > 0.6 ? clamp(-err * 0.3, 0, 0.8) : 0;
        input.steer = clamp(-(car.d - slot.d) * 0.12 - wrapAngle(car.headingError()) * 1.6, -0.4, 0.4);
      }
      car.step(dt);
    });
  }

  step(dt) {
    if (this.done) return;
    this.t += dt;
    if (this.t >= this.take.time) this.next();
    else this.drive(dt);
    this.race.traffic?.step(dt, this.race.cars);
  }

  /** acaba a apresentação: todo mundo parado no lugar de largar. */
  park() {
    this.done = true;
    this.race.cars.forEach((car, i) => car.place(this.slots[i].s, this.slots[i].d, 0));
  }

  /** aponta a câmera. `me` = o seu veículo como aparece na tela. */
  film(camera, dt, me) {
    const { take, t, track } = this;
    const k = clamp(t / take.time, 0, 1);
    if (this.cut) camera.snap();
    this.cut = false;
    if (take.shot) return camera.shot(dt, me, track, take.shot, k);
    const mix = ([a, b]) => a.map((v, i) => lerp(v, b[i], k));
    let to;
    if (take.follow) {
      const [r, h, f] = take.follow;
      const s = Math.sin(me.yaw);
      const c = Math.cos(me.yaw);
      to = [me.x - c * r + s * f, me.y + h, me.z + s * r + c * f];
    } else to = mix(take.to);
    return camera.cena(mix(take.eye), to, take.lens);
  }
}
