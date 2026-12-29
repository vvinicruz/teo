/** o painel por cima da corrida: posição, barra de 12 traços e velocidade como no vídeo, mais mini-mapa e avisos do navegador. */
import { mil } from './caixa.js';
import { GENTE } from './capitulos.js';
import { clock } from './guarda.js';
import { GHOST } from './gfx/garage.js';
import { AGULHA } from './physics.js';
import { medalha } from './retratos.js';
import { selo } from './selos.js';
import { svg } from './svg.js';
import { sketch } from './track.js';
import { clamp } from './util.js';

/** encaixa o traçado num quadrado de lado `size`. */
export function fitRoute(route, size, pad) {
  const { points, marks, length } = sketch(route);
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const k = (size - pad * 2) / Math.max(x1 - x0, y1 - y0);
  const ox = (size - (x1 - x0) * k) / 2 - x0 * k;
  const oy = (size - (y1 - y0) * k) / 2 - y0 * k;
  const pts = points.map(([x, y]) => [x * k + ox, y * k + oy]);
  return { pts, marks, length, d: pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('') };
}

const ANGLE = { 1: 168, 2: 118, 3: 82, 4: 52, 5: 28 };

/** seta do caderno de navegação: sobe e dobra conforme a curva. */
function turnPath(left, sev) {
  const A = ((ANGLE[sev] ?? 40) * Math.PI) / 180;
  const r = sev === 1 ? 4.2 : sev === 2 ? 5.5 : 9;
  const side = left ? -1 : 1;
  const x0 = 12 - side * (sev <= 2 ? 4.5 : 3);
  const y0 = sev <= 2 ? 12 : 13.5;
  const ex = x0 + side * r * (1 - Math.cos(A));
  const ey = y0 - r * Math.sin(A);
  const dx = side * Math.sin(A);
  const dy = -Math.cos(A);
  const l = sev === 1 ? 5 : 3.4;
  const tx = ex + dx * l;
  const ty = ey + dy * l;
  const h = 3.7;
  const wing = (s) => `${(tx - dx * h - dy * h * 0.8 * s).toFixed(1)} ${(ty - dy * h + dx * h * 0.8 * s).toFixed(1)}`;
  return `M${x0} 21V${y0}A${r} ${r} 0 ${A > Math.PI ? 1 : 0} ${left ? 0 : 1} ${ex.toFixed(1)} ${ey.toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}M${wing(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}L${wing(-1)}`;
}

const HAZARD = {
  free: (left) => (left ? 'M20.5 12H4M11 5L4 12L11 19' : 'M3.5 12H20M13 5L20 12L13 19'),
  warn: 'M12 4L21 20H3ZM12 10V14.5M12 17.2V17.3',
  jump: 'M3 19L13 11H16M9 7L17 5M17 5L13.4 2.6M17 5L14.6 8.8',
  bump: 'M2.5 16H6.5C9 16 9 10 12 10S15 16 17.5 16H21.5M2.5 20.5H21.5',
  water: 'M3 9C6 6 9 12 12 9S18 6 21 9M3 15C6 12 9 18 12 15S18 12 21 15',
};

export class Painel {
  constructor(root, prize) {
    const $ = (id) => root.querySelector(`#${id}`);
    this.root = root;
    this.prize = prize;
    /** conquistas esperando a vez de aparecer. */
    this.queue = [];
    this.showing = false;
    this.el = { pos: $('pos'), bar: $('barra'), speed: $('vel-num'), clock: $('relogio'), gap: $('folga'), pace: $('quadros'), map: $('mapinha'), note: $('aviso'), icon: $('aviso-seta'), what: $('aviso-que'), tip: $('aviso-dica'), next: $('aviso-depois'), big: $('conta'), toast: $('recado'), cap: $('legenda'), title: $('legenda-titulo'), line: $('legenda-frase'), en: $('legenda-en'), guide: $('linha-guia'), hint: $('dica'), trick: $('manobra'), trickName: $('manobra-nome'), trickPoints: $('manobra-pontos'), trickTimes: $('manobra-vezes'), total: $('pontos'), needle: $('agulha'), quest: $('missao'), questName: $('missao-que'), questNow: $('missao-tanto'), questOf: $('missao-de'), questMore: $('missao-mais'), radio: $('radio'), face: $('radio-rosto'), who: $('radio-quem'), said: $('radio-fala') };
    this.segs = Array.from({ length: 12 }, () => {
      const i = document.createElement('i');
      this.el.bar.append(i);
      return i;
    });
    /** o tanque de nitro fica embaixo do conta-giros, e o botão da tela mostra o mesmo tanto. */
    this.el.tank = document.createElement('b');
    this.el.tank.hidden = true;
    this.el.bar.append(this.el.tank);
    this.nitroButton = document.getElementById('t-nitro');
    this.was = {};
    this.slow = 0;
    this.guidePath = svg('path', {}, this.el.guide);
    this.guideDot = svg('circle', { r: 6 }, this.el.guide);
    this.guideCore = svg('circle', { r: 2.4, class: 'miolo' }, this.el.guide);
  }

  /** só mexe na página quando o valor muda. */
  text(key, value) {
    if (this.was[key] === value) return false;
    this.was[key] = value;
    this.el[key].textContent = value;
    return true;
  }

  /** `paints` = a cor de cada rival. */
  route(route, paints) {
    const { map } = this.el;
    map.replaceChildren();
    this.slow = 0;
    const fit = fitRoute(route, 72, 7);
    this.fit = fit;
    svg('path', { d: fit.d, class: 'fundo' }, map);
    svg('path', { d: fit.d, class: 'faixa' }, map);
    this.done = svg('path', { d: fit.d, class: 'feito', pathLength: 100, 'stroke-dasharray': '0 200' }, map);
    this.dots = [2, 1, 0].map((i) => svg('circle', { r: 2.7, fill: paints[i], class: 'ponto', 'data-i': i + 1 }, map));
    this.soul = svg('circle', { r: 2.9, class: 'alma' }, map);
    this.dots.push(svg('circle', { r: 3.9, class: 'eu', 'data-i': 0 }, map));
  }

  /** `mode`: corrida | filme | null. */
  show(mode) {
    this.root.dataset.modo = mode ?? '';
    this.root.hidden = !mode;
    this.was = {};
    this.slow = 0;
    this.el.big.dataset.n = '';
    this.el.big.textContent = '';
    this.hush();
    this.el.radio.removeAttribute('data-on');
    this.el.quest.hidden = true;
    this.root.removeAttribute('data-missao');
    this.el.trick.dataset.estado = '';
    this.el.total.textContent = '';
    this.el.gap.textContent = '';
    this.el.needle.removeAttribute('data-on');
    this.root.removeAttribute('data-agulha');
    this.el.tank.hidden = true;
    this.after = 0;
    this.wait = 0;
    this.note(null);
    if (mode !== 'filme') this.el.guide.removeAttribute('data-on');
  }

  bar(n) {
    if (this.was.bar === n) return;
    this.was.bar = n;
    this.segs.forEach((e, i) => e.toggleAttribute('data-on', i < n));
  }

  base(jogo, dt) {
    const { race } = jogo;
    const me = race.player;
    const place = race.position();
    // sozinho na pista: treino, uma missão ou, no começo da história, quem larga na frente de todo mundo
    const alone = !jogo.story ? 'treino' : jogo.missao ? 'missão' : 'P1';
    if (this.text('pos', race.solo ? alone : `P${place}`) && this.place !== undefined && place !== this.place) {
      this.el.pos.dataset.vai = place < this.place ? 'sobe' : 'desce';
      clearTimeout(this.posT);
      this.posT = setTimeout(() => delete this.el.pos.dataset.vai, 700);
    }
    this.place = place;
    // número que troca 60 vezes por segundo ninguém lê: onze bastam, e a página descansa
    this.slow -= dt;
    if (this.slow > 0) return;
    this.slow = 0.09;
    this.text('speed', String(Math.round(Math.abs(me.speed) * 3.6)));
    for (const dot of this.dots) this.put(dot, race.cars[Number(dot.dataset.i)]);
    this.put(this.soul, jogo.shape[GHOST]);
    this.done.setAttribute('stroke-dasharray', `${((clamp(me.s - 60, 0, 1e5) / 6 / this.fit.pts.length) * 100).toFixed(1)} 200`);
  }

  /** leva um ponto do mapinha para onde `c` está. quem não está na pista some. */
  put(dot, c) {
    dot.style.display = c ? '' : 'none';
    if (!c) return;
    const { pts } = this.fit;
    const k = clamp((c.s - 60) / 6, 0, pts.length - 1.001);
    const i = Math.floor(k);
    const f = k - i;
    dot.setAttribute('cx', (pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f).toFixed(1));
    dot.setAttribute('cy', (pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f).toFixed(1));
  }

  /** quanto você está na frente ou atrás do fantasma, quatro vezes por segundo. */
  lead(jogo, dt) {
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.25;
    const t = jogo.lead();
    // depois da chegada, o último valor fica na tela. sem fantasma, não há o que mostrar
    if (t === null) {
      if (!jogo.ghost) this.text('gap', '');
      return;
    }
    const { gap } = this.el;
    const side = Math.abs(t) < 0.05 ? 0 : Math.sign(t);
    this.text('gap', `${['−', '', '+'][side + 1]}${Math.min(99, Math.abs(t)).toFixed(1).replace('.', ',')} s`);
    gap.dataset.vai = ['frente', '', 'atras'][side + 1];
  }

  update(jogo, dt) {
    this.base(jogo, dt);
    const { race } = jogo;
    const me = race.player;
    // conta-giros: os três últimos traços só acendem na hora de trocar de marcha
    const { idle, redline } = me.spec;
    this.bar(Math.round(clamp((me.rpm - idle - 200) / (redline * 0.965 - idle - 200), 0, 1) * 12));
    this.text('clock', clock(Math.max(0, race.done[0] ?? race.clock)));
    this.lead(jogo, dt);
    this.mission(jogo, dt);
    this.pace(jogo, dt);
    this.trick(jogo.manobras, dt);
    this.tank(me);
    this.balance(me);
    const call = race.state === 'corrida' ? jogo.copilot.update(me.s, me.speed) : null;
    this.note(call);
    return call;
  }

  /** o que a etapa da história pede e quanto já foi, dez vezes por segundo. */
  mission({ missao, race }, dt) {
    const { quest, questOf, questMore } = this.el;
    if (this.was.quest !== !!missao) {
      this.was.quest = !!missao;
      quest.hidden = !missao;
      this.root.toggleAttribute('data-missao', !!missao);
      this.turn = 0;
    }
    this.turn -= dt;
    if (!missao || this.turn > 0) return;
    this.turn = 0.1;
    const { name, now, of, note = '', part, extra = '', warn } = missao.view(race);
    this.text('questName', name);
    this.text('questNow', now);
    if (this.text('questOf', of ? `de ${of}` : note)) questOf.hidden = !of && !note;
    if (this.text('questMore', extra)) questMore.hidden = !extra;
    const f = part === null ? '' : part.toFixed(2);
    if (this.was.part !== f) {
      this.was.part = f;
      quest.toggleAttribute('data-barra', !!f);
      quest.style.setProperty('--f', f || 0);
    }
    if (this.was.warn !== warn) {
      this.was.warn = warn;
      quest.toggleAttribute('data-aperto', warn);
    }
  }

  /** alguém fala no rádio, [quem, o quê, com que cara]: o rosto, o nome e a frase, pelo tempo de ler. */
  radio([id, text, mood], name) {
    const { radio, face, who, said } = this.el;
    face.replaceChildren(GENTE[id].retrato ? medalha(id, { mood }) : '');
    who.textContent = GENTE[id].name.replace('{nome}', name);
    said.textContent = text.replaceAll('{nome}', name);
    radio.setAttribute('data-on', '');
    clearTimeout(this.radioT);
    this.radioT = setTimeout(() => radio.removeAttribute('data-on'), 1700 + said.textContent.length * 48);
  }

  /** para quem ligou nos ajustes: quadros por segundo e quanto da nitidez a placa está aguentando. */
  pace(jogo, dt) {
    const on = jogo.guarda.data.fps;
    if (this.was.on !== on) {
      this.was.on = on;
      this.el.pace.hidden = !on;
      this.drawn = 0;
      this.spent = 0;
    }
    if (!on) return;
    this.drawn++;
    this.spent += dt;
    if (this.spent < 0.5) return;
    this.text('pace', `${Math.round(this.drawn / this.spent)} fps\nnitidez ${Math.round(jogo.view.scale * 100)}%`);
    this.drawn = 0;
    this.spent = 0;
  }

  /** quanto nitro tem. o número anda de 2 em 2 por cento, para a página não trabalhar à toa. */
  tank(me) {
    const { tank } = this.el;
    const has = !!me.spec.nitro;
    if (this.was.nitro !== has) {
      this.was.nitro = has;
      tank.hidden = !has;
      document.body.toggleAttribute('data-nitro', has);
    }
    if (!has) return;
    const n = Math.round(me.tank * 50) / 50;
    if (this.was.tank !== n) {
      this.was.tank = n;
      tank.style.setProperty('--n', n);
      this.nitroButton.style.setProperty('--n', n);
      tank.toggleAttribute('data-cheio', n === 1);
    }
    const lit = me.burn > 0.4;
    if (this.was.lit !== lit) {
      this.was.lit = lit;
      tank.toggleAttribute('data-queima', lit);
    }
  }

  /** o medidor de equilíbrio, enquanto a moto empina ou a caminhonete anda em duas rodas. */
  balance(me) {
    const { needle } = this.el;
    const n = me.needle;
    if (this.was.needle !== !!n) {
      this.was.needle = !!n;
      needle.toggleAttribute('data-on', !!n);
      // equilibrando ninguém lê: a dica some e, na tela deitada, o rádio vai para baixo
      this.root.toggleAttribute('data-agulha', !!n);
      // na caminhonete o medidor deita, e a ponta que cai fica do lado para onde ela vai cair
      if (n && me.spec.lean) needle.removeAttribute('data-lado');
      else if (n) {
        needle.dataset.lado = me.tiltSide;
        needle.style.setProperty('--lado', me.tiltSide);
      }
    }
    if (!n) return;
    needle.style.setProperty('--x', n.x.toFixed(3));
    const zone = Math.abs(n.x) <= AGULHA.zone ? 'verde' : n.x > 0.72 ? 'perigo' : n.x < -0.55 ? 'cai' : '';
    if (this.was.zone === zone) return;
    this.was.zone = zone;
    needle.dataset.zona = zone;
  }

  /** a manobra em andamento, quanto a sequência já vale e o tempo que resta para emendar outra. */
  trick(show, dt) {
    const v = show.view();
    const box = this.el.trick;
    if (v) {
      this.after = 0;
      this.mood(v.now ? 'solte' : 'vivo');
      this.text('trickName', v.now ? 'solte!' : v.name);
      this.text('trickPoints', mil(v.points));
      this.text('trickTimes', v.mult > 1 ? `×${v.mult}` : '');
      const left = Math.round(v.left * 30) / 30;
      if (this.was.left !== left) {
        this.was.left = left;
        box.style.setProperty('--f', left);
      }
    } else if (this.after > 0) {
      this.after -= dt;
      if (this.after <= 0) this.mood('');
    }
  }

  mood(name) {
    if (this.was.mood === name) return;
    this.was.mood = name;
    this.el.trick.dataset.estado = name;
  }

  /** a sequência foi guardada ou se perdeu, ou alguém do público levou um susto: aparece por um instante no mesmo lugar. */
  chain({ type, points, total }) {
    if (type === 'multa') {
      this.after = 1.8;
      this.mood('multa');
      this.text('trickName', 'cuidado com o público');
      this.text('trickPoints', `−${mil(points)}`);
      this.text('trickTimes', '');
      this.text('total', `${mil(total)} pts`);
      return;
    }
    const kept = type === 'guarda';
    this.after = 1.5;
    this.mood(kept ? 'guardado' : 'perdido');
    this.text('trickName', kept ? 'guardado' : 'perdeu a sequência');
    this.text('trickPoints', `${kept ? '+' : ''}${mil(points)}`);
    this.text('trickTimes', '');
    if (kept) this.text('total', `${mil(total)} pts`);
  }

  note(call) {
    const { note, icon, what, tip, next } = this.el;
    if (!call) {
      if (this.was.note !== null) note.removeAttribute('data-on');
      this.was.note = null;
      return;
    }
    const { now, dist } = call;
    if (this.was.note !== now) {
      this.was.note = now;
      note.setAttribute('data-on', '');
      note.dataset.tipo = now.kind === 'curva' ? (now.sev <= 2 ? 'forte' : 'curva') : now.block ? 'perigo' : 'atencao';
      const wet = now.type === 'poca' || now.type === 'vau';
      icon.setAttribute('d', now.kind === 'curva' ? turnPath(now.left, now.sev) : now.left !== null ? HAZARD.free(now.left) : now.type === 'salto' || now.type === 'mega' ? HAZARD.jump : now.type === 'lombada' ? HAZARD.bump : wet ? HAZARD.water : HAZARD.warn);
      what.textContent = now.title;
      tip.textContent = now.tip;
      tip.hidden = !now.tip;
    }
    const after = call.next ? `depois, ${call.next.title}` : '';
    if (this.was.after !== after) {
      this.was.after = after;
      next.textContent = after;
      next.hidden = !after;
    }
    const near = Math.round(clamp(1 - dist / 130, 0, 1) * 40) / 40;
    if (this.was.near !== near) {
      this.was.near = near;
      note.style.setProperty('--perto', near);
    }
  }

  count(n) {
    const { big } = this.el;
    big.textContent = n > 0 ? String(n) : 'vai!';
    big.dataset.n = '';
    void big.offsetWidth; // recomeça a animação
    big.dataset.n = String(n);
  }

  message(text, long = false) {
    const { toast } = this.el;
    toast.textContent = text;
    toast.setAttribute('data-on', '');
    // o que divide o lugar com o recado sai de baixo enquanto ele está na tela
    this.root.setAttribute('data-recado', '');
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => this.hush(), long ? 3400 : 1700);
  }

  hush() {
    clearTimeout(this.toastT);
    this.el.toast.removeAttribute('data-on');
    this.root.removeAttribute('data-recado');
  }

  /** conquista nova: entra pelo canto, uma de cada vez, sem parar a corrida. */
  award(c) {
    this.queue.push(c);
    if (!this.showing) this.nextAward();
  }

  nextAward() {
    const c = this.queue.shift();
    this.showing = !!c;
    if (!c) return;
    const { prize } = this;
    const text = document.createElement('p');
    text.append(Object.assign(document.createElement('span'), { textContent: 'conquista' }), Object.assign(document.createElement('strong'), { textContent: c.name }));
    prize.replaceChildren(selo(c.id), text);
    prize.setAttribute('data-on', '');
    setTimeout(() => {
      prize.removeAttribute('data-on');
      setTimeout(() => this.nextAward(), 260);
    }, 2900);
  }

  /** legenda grande do filme, com a linha apontando para onde a técnica aparece. */
  film(jogo, f, spot, dt) {
    this.base(jogo, dt);
    this.bar(jogo.fx.count);
    const { cap, title, line, en, guide } = this.el;
    if (this.was.film !== f.key) {
      this.was.film = f.key;
      title.textContent = f.title;
      line.textContent = f.line;
      en.textContent = f.en ?? '';
      cap.removeAttribute('data-on');
      void cap.offsetWidth;
      cap.setAttribute('data-on', '');
      this.capBottom = cap.getBoundingClientRect().bottom - this.root.getBoundingClientRect().top;
    }
    const box = this.root.getBoundingClientRect();
    const ok = spot && spot.x > 14 && spot.x < box.width - 14 && spot.y > this.capBottom + 40 && spot.y < box.height - 20;
    guide.toggleAttribute('data-on', !!ok);
    if (!ok) return;
    const x = spot.x.toFixed(1);
    this.guidePath.setAttribute('d', `M${x} ${(this.capBottom + 12).toFixed(1)}V${(spot.y - 6).toFixed(1)}`);
    for (const c of [this.guideDot, this.guideCore]) {
      c.setAttribute('cx', x);
      c.setAttribute('cy', spot.y.toFixed(1));
    }
  }
}
