/**
 * volante, acelerador e freio vindos do dedo, do teclado ou de um controle de videogame.
 *
 * no toque dá para dirigir de dois jeitos: arrastando o dedo em qualquer lugar da tela
 * ou pelas setas. o resultado é sempre o mesmo objeto: { steer, throttle, brake, hand, trick, nitro }.
 */
import { clamp, damp } from './util.js';

const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'hand', KeyX: 'trick', ShiftLeft: 'trick', ShiftRight: 'trick', KeyE: 'nitro', KeyN: 'nitro', KeyZ: 'nitro',
};
const ACTIONS = { KeyC: 'camera', KeyR: 'volta', KeyP: 'pausa', Escape: 'pausa', KeyM: 'mudo' };
const SENSE = { leve: 1.35, normal: 1, rapida: 0.74 };
const PAD_ACTIONS = { 9: 'pausa', 3: 'camera', 1: 'volta' };

export class Controles {
  /** `parts` = { surface, left, right, gas, brake, hand, trick, nitro, guide }: os elementos da tela. */
  constructor(parts, { onAction, onKind }) {
    this.parts = parts;
    this.onAction = onAction;
    this.onKind = onKind;
    this.on = false;
    this.kind = matchMedia('(pointer: coarse)').matches ? 'toque' : 'teclado';
    this.input = { steer: 0, throttle: 0, brake: 0, hand: false, trick: false, nitro: false };
    this.keys = new Set();
    this.press = { left: false, right: false, gas: false, brake: false, hand: false, trick: false, nitro: false };
    this.drag = null;
    this.wheel = 0;
    this.ramp = 0;
    this.padWas = {};
    this.set({ steer: 'arrastar', sense: 'normal', auto: true });
    this.listen();
  }

  set({ steer, sense, auto }) {
    this.mode = steer;
    this.sense = SENSE[sense] ?? 1;
    this.auto = auto;
  }

  /** só escuta o volante durante a corrida; no menu o teclado volta a ser do navegador. */
  enable(on) {
    this.on = on;
    if (!on) this.release();
  }

  release() {
    this.keys.clear();
    this.drag = null;
    this.wheel = 0;
    this.ramp = 0;
    for (const k of Object.keys(this.press)) this.hold(k, false);
    Object.assign(this.input, { steer: 0, throttle: 0, brake: 0, hand: false, trick: false, nitro: false });
    this.guide();
  }

  use(kind) {
    if (this.kind === kind) return;
    this.kind = kind;
    this.onKind(kind);
  }

  hold(name, down) {
    this.press[name] = down;
    this.parts[name]?.toggleAttribute('data-down', down);
  }

  listen() {
    window.addEventListener('keydown', (e) => {
      if (!this.on || e.ctrlKey || e.metaKey || e.altKey) return;
      const act = ACTIONS[e.code];
      if (KEYS[e.code]) {
        e.preventDefault();
        this.use('teclado');
        this.keys.add(KEYS[e.code]);
      } else if (act) {
        e.preventDefault();
        if (!e.repeat) this.onAction(act);
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(KEYS[e.code]));
    window.addEventListener('blur', () => this.release());

    const { surface } = this.parts;
    surface.addEventListener('pointerdown', (e) => {
      if (!this.on || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      if (e.pointerType !== 'mouse') this.use('toque');
      if (this.mode !== 'arrastar' || this.drag || this.kind !== 'toque') return;
      surface.setPointerCapture?.(e.pointerId);
      this.drag = { id: e.pointerId, x: e.clientX, now: e.clientX };
      this.guide();
    });
    surface.addEventListener('pointermove', (e) => {
      if (this.drag?.id !== e.pointerId) return;
      const d = this.drag;
      d.now = e.clientX;
      // a âncora acompanha o dedo quando ele passa do fim do curso: voltar um pouco já vira para o outro lado
      const R = this.range();
      if (d.now - d.x > R) d.x = d.now - R;
      if (d.x - d.now > R) d.x = d.now + R;
    });
    const drop = (e) => {
      if (this.drag?.id !== e.pointerId) return;
      this.drag = null;
      this.guide();
    };
    surface.addEventListener('pointerup', drop);
    surface.addEventListener('pointercancel', drop);
    surface.addEventListener('contextmenu', (e) => e.preventDefault());

    for (const name of ['left', 'right', 'gas', 'brake', 'hand', 'trick', 'nitro']) {
      const el = this.parts[name];
      if (!el) continue;
      const fingers = new Set();
      el.addEventListener('pointerdown', (e) => {
        if (!this.on) return;
        e.preventDefault();
        if (e.pointerType !== 'mouse') this.use('toque');
        el.setPointerCapture?.(e.pointerId);
        fingers.add(e.pointerId);
        this.hold(name, true);
      });
      const up = (e) => {
        fingers.delete(e.pointerId);
        if (!fingers.size) this.hold(name, false);
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', up);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }

  /** curso do dedo, em pixels, do centro até o volante todo virado. */
  range() {
    return clamp(innerWidth * 0.17, 54, 84) * this.sense;
  }

  /** barrinha que mostra o quanto o volante está virado. */
  guide() {
    const { guide } = this.parts;
    if (!guide) return;
    guide.toggleAttribute('data-on', !!this.drag);
    guide.style.setProperty('--v', (-this.wheel).toFixed(3));
  }

  pad() {
    const pads = navigator.getGamepads?.() ?? [];
    for (const p of pads) {
      if (!p?.connected || p.axes.length < 2) continue;
      const b = (i) => p.buttons[i]?.value ?? 0;
      const x = Math.abs(p.axes[0]) > 0.12 ? p.axes[0] : b(15) - b(14);
      if (Math.abs(x) + b(7) + b(6) + b(5) + b(0) > 0.2) this.use('controle');
      for (const [i, act] of Object.entries(PAD_ACTIONS)) {
        const down = b(i) > 0.5;
        if (down && !this.padWas[i]) this.onAction(act);
        this.padWas[i] = down;
      }
      return { steer: -Math.sign(x) * Math.abs(x) ** 1.4, gas: b(7), brake: b(6), hand: b(0) > 0.5, trick: b(2) > 0.5, nitro: b(5) > 0.5 || b(4) > 0.5 };
    }
    return null;
  }

  /** numa cena os comandos estão desligados: aqui só interessa se algum botão do controle foi apertado agora. */
  tapped() {
    const now = Array.from(navigator.getGamepads?.() ?? []).some((p) => p?.connected && p.buttons.some((b) => b.pressed));
    const fresh = now && this.idle === true;
    this.idle = !now;
    return fresh;
  }

  update(dt) {
    const { input, press, keys } = this;
    if (!this.on) return input;
    const pad = this.pad();
    if (this.kind === 'controle' && pad) {
      input.steer = pad.steer;
      input.throttle = pad.gas;
      input.brake = pad.brake;
      input.hand = pad.hand;
      input.trick = pad.trick;
      input.nitro = pad.nitro;
      return input;
    }
    const touch = this.kind === 'toque';
    let want = 0;
    if (touch && this.mode === 'arrastar') {
      if (this.drag) {
        const x = clamp((this.drag.now - this.drag.x) / this.range(), -1, 1);
        want = -Math.sign(x) * Math.abs(x) ** 1.25;
      }
      this.wheel = damp(this.wheel, want, this.drag ? 26 : 13, dt);
    } else {
      const l = touch ? press.left : keys.has('left');
      const r = touch ? press.right : keys.has('right');
      want = (l ? 1 : 0) - (r ? 1 : 0);
      // tecla é tudo ou nada: o volante gira aos poucos e volta mais rápido do que vai
      const back = want === 0 || Math.sign(want) !== Math.sign(this.wheel);
      this.wheel = damp(this.wheel, want, back ? 11 : 5.2 / this.sense, dt);
    }
    if (Math.abs(this.wheel) < 0.002) this.wheel = 0;
    input.steer = this.wheel;
    input.hand = press.hand || keys.has('hand');
    input.trick = press.trick || keys.has('trick');
    input.nitro = press.nitro || keys.has('nitro');
    input.brake = press.brake || keys.has('brake') ? 1 : 0;
    const gas = touch && this.auto ? 1 : press.gas || keys.has('gas') ? 1 : 0;
    input.throttle = input.brake ? 0 : gas * (input.hand && touch ? 0.6 : 1);
    this.guide();
    return input;
  }
}
