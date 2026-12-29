/**
 * as conversas da história: uma pessoa de cada lado e a frase aparecendo no ritmo de quem fala. um toque completa a frase, outro
 * passa para a próxima. também mostra as falas no escuro, depois do acidente, e a abertura de cada capítulo.
 * só fecha quando mandam: assim uma cena emenda na outra sem piscar.
 */
import { GENTE } from './capitulos.js';
import { FUNDO, humor, retrato } from './retratos.js';

/** letras por segundo, e quanto a fala descansa em cada pontuação. */
const RITMO = 48;
const RESPIRO = { ',': 0.14, '.': 0.26, '?': 0.26, '!': 0.22, ':': 0.22 };
/** o tom da voz de cada um, em hz. */
const VOZ = { bravo: 132, zefa: 232, tico: 300, lana: 268, tonho: 104, jaci: 212, caio: 158, locutor: 176, alguem: 190 };
/** no escuro ninguém precisa tocar: cada frase fica um tempo na tela, que cresce com o tamanho dela. */
const ESPERA = { base: 1.1, letra: 0.032, titulo: 3 };
/** quem pediu menos movimento no aparelho lê a frase inteira de uma vez. */
const QUIETO = matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Conversa {
  constructor(root, som) {
    this.root = root;
    this.som = som;
    const $ = (sel) => root.querySelector(sel);
    this.el = { who: $('#fala-quem'), text: $('#fala-texto'), said: $('#fala-lida'), skip: $('#fala-pula'), on: $('#fala-segue') };
    this.sides = [...root.querySelectorAll('.pessoa')].map((box) => ({ box, id: null, face: null }));
    this.shown = document.createElement('span');
    this.rest = Object.assign(document.createElement('span'), { className: 'resto' });
    this.el.text.append(this.shown, this.rest);
    this.lines = [];
    this.answer = null;
    this.tick = this.tick.bind(this);
    root.addEventListener('click', (e) => (e.target.closest('#fala-pula') ? this.end(true) : this.next()));
    window.addEventListener('keydown', (e) => {
      if (!this.answer || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Escape') this.end(true);
      else if (e.target !== this.el.skip && ['Enter', 'Space', 'ArrowRight', 'KeyX'].includes(e.code)) this.next();
      else return;
      e.preventDefault();
    });
  }

  get open() {
    return !this.root.hidden;
  }

  /** a cena do jogo aparece atrás desta conversa, ou é tudo escuro. */
  get clear() {
    return this.open && this.root.dataset.modo === 'fala';
  }

  /** tira tudo da tela. quem estava esperando a conversa acabar recebe `false`. */
  close() {
    this.root.hidden = true;
    for (const side of this.sides) this.leave(side);
    this.end(false);
  }

  /**
   * mostra as falas, [quem, o quê, com que cara]. a promessa termina com `true` quando a última passa ou a pessoa pula.
   * `name` = o nome de quem joga; `black` = no escuro, sem retrato; `young` = o piloto antes do acidente.
   */
  say(lines, { name, black = false, young = false } = {}) {
    this.end(false);
    this.name = name.trim().toLowerCase() || 'bravo';
    this.lines = [...lines];
    this.mode(black ? 'escuro' : 'fala');
    for (const side of this.sides) this.leave(side);
    if (!black) {
      // quem vai conversar já está em cena antes da primeira frase
      const cast = lines.map(([id]) => id).filter((id) => GENTE[id].retrato);
      const other = cast.find((id) => id !== 'bravo');
      if (other) this.enter(this.sides[0], other);
      if (cast.includes('bravo')) this.enter(this.sides[1], 'bravo', young);
    }
    this.young = young;
    return this.wait();
  }

  /** a abertura de um capítulo, no escuro: letra pequena, nome e uma frase. */
  title(small, big, line) {
    this.end(false);
    this.mode('titulo');
    for (const side of this.sides) this.leave(side);
    this.lines = [];
    this.el.who.textContent = small;
    this.write(big);
    this.n = big.length;
    this.show();
    this.el.said.textContent = `${small}, ${big}. ${line}`;
    this.root.querySelector('#fala-linha').textContent = line;
    this.left = ESPERA.titulo;
    return this.wait(false);
  }

  // ------------------------------------------------------------------ por dentro

  mode(name) {
    this.root.hidden = false;
    this.root.dataset.modo = name;
    this.root.querySelector('#fala-linha').textContent = '';
  }

  wait(start = true) {
    const done = new Promise((ok) => {
      this.answer = ok;
    });
    this.at = performance.now();
    if (start) this.next(true);
    this.el.on.focus({ preventScroll: true });
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.tick);
    return done;
  }

  end(ok) {
    cancelAnimationFrame(this.raf);
    const { answer } = this;
    this.answer = null;
    this.quiet();
    answer?.(ok);
  }

  /** completa a frase ou, com ela inteira, passa para a próxima. */
  next(first = false) {
    if (!this.answer) return;
    if (!first && this.full.length > this.n) {
      this.n = this.full.length;
      this.show();
      return;
    }
    const line = this.lines.shift();
    if (!line) {
      this.end(true);
      return;
    }
    const [id, text, mood = 'calmo'] = line;
    if (!first) this.som.tap();
    this.speaker = id;
    this.el.who.textContent = GENTE[id].name.replace('{nome}', this.name);
    this.el.who.hidden = !GENTE[id].name;
    this.el.who.style.setProperty('--fundo', FUNDO[id] ?? 'var(--papel-2)');
    this.root.toggleAttribute('data-narra', !GENTE[id].name);
    if (this.root.dataset.modo === 'fala') this.turn(id, mood);
    this.write(text.replaceAll('{nome}', this.name));
    this.el.said.textContent = this.full;
    this.left = ESPERA.base + this.full.length * ESPERA.letra;
  }

  write(text) {
    this.full = text;
    this.n = 0;
    this.pause = 0;
    this.beat = 0;
    this.shown.textContent = '';
    this.rest.textContent = text;
    this.root.removeAttribute('data-pronta');
    // recomeça a entrada da frase
    this.el.text.classList.remove('entra');
    void this.el.text.offsetWidth;
    this.el.text.classList.add('entra');
  }

  show() {
    const n = Math.floor(this.n);
    this.shown.textContent = this.full.slice(0, n);
    this.rest.textContent = this.full.slice(n);
    if (n < this.full.length) return;
    this.root.setAttribute('data-pronta', '');
    this.quiet();
  }

  /** a boca de quem falava para. */
  quiet() {
    for (const { box } of this.sides) box.removeAttribute('data-fala');
  }

  tick(now) {
    const dt = Math.min(0.1, (now - this.at) / 1000);
    this.at = now;
    this.raf = requestAnimationFrame(this.tick);
    const mode = this.root.dataset.modo;
    if (this.n < this.full.length && mode !== 'titulo') {
      if (mode === 'escuro' || QUIETO) this.n = this.full.length;
      else this.type(dt);
      this.show();
      return;
    }
    if (mode === 'fala') return;
    this.left -= dt;
    if (this.left > 0) return;
    if (mode === 'titulo') this.end(true);
    else this.next();
  }

  /** mais umas letras, com a voz de quem fala por baixo. */
  type(dt) {
    this.pause -= dt;
    if (this.pause > 0) return;
    const from = Math.floor(this.n);
    let to = Math.min(this.full.length, this.n + dt * RITMO);
    for (let i = from; i < Math.floor(to); i++) {
      const c = this.full[i];
      if (c !== ' ' && this.beat++ % 3 === 0 && VOZ[this.speaker]) this.som.voz(VOZ[this.speaker]);
      if (RESPIRO[c] && i < this.full.length - 1 && this.full[i + 1] === ' ') {
        this.pause = RESPIRO[c];
        to = i + 1;
        break;
      }
    }
    this.n = to;
  }

  /** a vez de alguém: quem fala fica à frente, com a expressão da frase, e quem escuta escurece. voz de fora não muda ninguém. */
  turn(id, mood) {
    const side = this.sides[id === 'bravo' ? 1 : 0];
    const here = !!GENTE[id].retrato;
    if (here) {
      if (side.id !== id) this.enter(side, id, this.young);
      humor(side.face, id, mood);
    }
    for (const s of this.sides) {
      const on = s === side && s.id === id;
      s.box.toggleAttribute('data-ouve', here && !on);
      s.box.toggleAttribute('data-fala', on);
    }
  }

  enter(side, id, young = false) {
    this.leave(side);
    side.id = id;
    side.face = retrato(id, { antes: young && id === 'bravo' });
    side.box.append(side.face);
  }

  leave(side) {
    side.id = null;
    side.face = null;
    side.box.replaceChildren();
    for (const k of ['data-ouve', 'data-fala']) side.box.removeAttribute(k);
  }
}
