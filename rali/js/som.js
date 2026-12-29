/**
 * som do jogo, todo gerado aqui mesmo: motor, turbo, pneus, vento, batidas e o ambiente de cada mapa.
 * só começa depois de um toque, como os navegadores exigem, e nunca derruba o jogo se falhar.
 */
import { clamp, rng, smooth } from './util.js';
import { Vigia } from './vigia.js';

const TWO = Math.PI * 2;

/**
 * o motor de cada veículo.
 * `beat` = força de cada estouro no ciclo; `spread` = quanto uma volta difere da outra; `ring` = segundos que o escapamento ressoa;
 * `click` = estalo de cada estouro; `modes` = notas do escapamento [frequência, quanto some, volume]; `drive` = rouquidão.
 * `rpm` = rotação das três gravações e `mix` = onde uma passa para a outra. `tone` = brilho [parado, por giro, acelerando],
 * `body` = nota do peito do motor, `level` = volume [parado, acelerando, no giro alto], `rival` = volume dos outros.
 * `turbo`, `tin` e `wind` = quanto se ouve de turbina, de cascalho na lata e de vento.
 */
const MOTORES = {
  // cinco cilindros com turbo, o ronco descompassado dos ralis dos anos 80
  carro: {
    beat: [1, 1, 1, 1, 1], spread: 0.55, ring: 0.075, click: [0.5, 460], drive: 2.4,
    modes: [[84, 19, 1], [171, 30, 0.95], [292, 46, 0.72], [515, 74, 0.46], [905, 128, 0.27], [1640, 220, 0.15], [2900, 350, 0.08]],
    rpm: [2100, 4100, 6500], mix: [2300, 3700, 4700, 6200], tone: [420, 0.16, 4600], body: [190, 5], level: [0.2, 0.24, 0.1], rival: 0.34, turbo: 1, tin: 1, wind: 1,
  },
  // oito cilindros em v: grave, com o gorgolejo de quando os dois lados não estouram um de cada vez
  caminhonete: {
    beat: [1, 0.5, 0.56, 1, 0.5, 0.96, 1, 0.54], spread: 0.3, ring: 0.11, click: [0.34, 380], drive: 2.7,
    modes: [[52, 13, 1], [104, 21, 1], [188, 34, 0.8], [330, 56, 0.5], [590, 96, 0.28], [1080, 170, 0.14], [2000, 290, 0.06]],
    rpm: [1300, 2600, 4500], mix: [1500, 2400, 3100, 4200], tone: [330, 0.15, 3300], body: [105, 6], level: [0.3, 0.33, 0.1], rival: 0.42, turbo: 0, tin: 0.9, wind: 0.95,
  },
  // um cilindro só: cada estouro aparece, e entre um e outro batem as válvulas
  moto: {
    beat: [1, 0.05, 0.15, 0.07], spread: 0.24, ring: 0.05, click: [0.95, 620], drive: 3.4,
    modes: [[112, 34, 0.8], [228, 44, 1], [455, 66, 0.92], [890, 112, 0.62], [1560, 180, 0.42], [2700, 290, 0.26], [4400, 470, 0.13]],
    rpm: [2600, 5200, 8600], mix: [3000, 4500, 6100, 7900], tone: [900, 0.14, 6000], body: [320, 4], level: [0.2, 0.22, 0.08], rival: 0.36, turbo: 0, tin: 0.4, wind: 1.6,
  },
};

/** teto do volume: igual até 0,75 e daí em diante encosta em 1 sem passar. a entrada chega pela metade e vale até 2. */
const TETO = Float32Array.from({ length: 2049 }, (_, i) => {
  const x = i / 512 - 2;
  const a = Math.abs(x);
  return a < 0.75 ? x : Math.sign(x) * (0.75 + 0.24 * Math.tanh((a - 0.75) / 0.24));
});

/** meio segundo de nada, em wav. */
function silence() {
  const n = 4000;
  const bytes = new Uint8Array(44 + n).fill(128);
  const v = new DataView(bytes.buffer);
  const text = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  v.setUint32(4, 36 + n, true);
  text(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true);
  v.setUint32(28, 8000, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  text(36, 'data');
  v.setUint32(40, n, true);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return `data:audio/wav;base64,${btoa(s)}`;
}

/** ciclos de motor gravados numa rotação fixa; depois é só acelerar a fita. */
function engineLoop(ctx, motor, rpm, seed) {
  const sr = ctx.sampleRate;
  const r = rng(seed);
  const { beat, modes, click } = motor;
  const cyl = beat.length;
  const cycle = 120 / rpm;
  const cycles = Math.max(8, Math.round(1.2 / cycle));
  const n = Math.round(cycles * cycle * sr);
  const out = new Float32Array(n);
  const len = Math.floor(motor.ring * sr);
  const ir = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    let v = (r() * 2 - 1) * click[0] * Math.exp(-t * click[1]);
    modes.forEach(([f, d, g], k) => {
      v += g * Math.sin(TWO * f * t + k * 1.3) * Math.exp(-d * t);
    });
    ir[i] = v;
  }
  const amp = beat.map((b) => b * (1 + (r() - 0.5) * motor.spread));
  const late = Array.from({ length: cyl }, () => (r() - 0.5) * 0.02 * cycle);
  for (let c = 0; c < cycles; c++) {
    for (let k = 0; k < cyl; k++) {
      const at = Math.floor(((c + k / cyl) * cycle + late[k] + cycle) * sr);
      const a = amp[k] * (1 + (r() - 0.5) * 0.22);
      for (let i = 0; i < len; i++) out[(at + i) % n] += ir[i] * a;
    }
  }
  let mean = 0;
  for (let i = 0; i < n; i++) mean += out[i];
  mean /= n;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    out[i] -= mean;
    peak = Math.max(peak, Math.abs(out[i]));
  }
  const buf = ctx.createBuffer(1, n, sr);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.tanh((out[i] / peak) * motor.drive) * 0.8;
  return buf;
}

function noiseLoop(ctx, seconds, seed) {
  const r = rng(seed);
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
  return buf;
}

/** grãos soltos: cascalho na lata, neve rangendo. `rate` = grãos por segundo. */
function grainLoop(ctx, rate, soft, seed) {
  const sr = ctx.sampleRate;
  const r = rng(seed);
  const buf = ctx.createBuffer(1, sr * 2, sr);
  const d = buf.getChannelData(0);
  const count = rate * 2;
  for (let k = 0; k < count; k++) {
    const at = Math.floor(r() * d.length);
    const len = Math.floor(sr * (soft ? 0.004 + r() * 0.016 : 0.001 + r() * 0.006));
    const a = 0.25 + 0.75 * r() ** 3;
    const f = (soft ? 500 : 1500) + r() * (soft ? 1900 : 4200);
    for (let i = 0; i < len; i++) {
      const e = Math.exp((-5 * i) / len);
      d[(at + i) % d.length] += a * e * (soft ? r() * 2 - 1 : Math.sin((TWO * f * i) / sr) * 0.7 + (r() - 0.5) * 0.6);
    }
  }
  return buf;
}

const GROUND = {
  serra: { roll: [260, 0.5], skid: [1050, 0.7, 0.34], grain: [520, true, 0.5] },
  mata: { roll: [210, 0.62], skid: [620, 0.6, 0.4], grain: [240, true, 0.34] },
  chapada: { roll: [320, 0.56], skid: [1500, 0.6, 0.36], grain: [330, false, 0.44] },
  // asfalto: o pneu canta fino e quase não há cascalho
  rio: { roll: [420, 0.3], skid: [1250, 7, 0.5], grain: [60, false, 0.08] },
};

export class Som {
  constructor() {
    this.ctx = null;
    this.volume = 0.8;
    this.muted = false;
    this.on = false;
    this.rivals = [];
    this.next = 0;
    this.scene = null;
    this.motor = MOTORES.carro;
    this.layers = [];
    this.guard = new Vigia(() => this.renew());
    this.guard.loud = () => this.on && this.level > 0;
  }

  /** o volume que vale agora. */
  get level() {
    return this.muted ? 0 : this.volume;
  }

  /** a pessoa não está ouvindo nada: por escolha dela ou porque o aparelho calou o jogo. */
  get silent() {
    return this.level === 0 || (!!this.ctx && this.guard.lost);
  }

  /** chame dentro de um toque ou clique. */
  start() {
    if (this.ctx) {
      this.touch();
      return;
    }
    const Ctx = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctx) return;
    try {
      this.ctx = new Ctx({ latencyHint: 'interactive' });
      this.build();
      // o aparelho pode demorar a liberar o som, então nada aqui espera por ele
      this.guard.keep(this.ctx);
      this.guard.listen(this.out);
      if (this.scene) this.setScene(this.scene);
      this.setVolume(this.volume);
      this.play(this.on);
      this.lift();
    } catch {
      this.ctx = null;
    }
  }

  /** qualquer toque ou tecla: é a hora em que o aparelho deixa o som voltar. */
  touch() {
    this.guard.touch();
    this.lift();
  }

  /**
   * a chave de silencioso do iphone cala o som gerado na página, mas não o de mídia. os mais novos deixam pedir o canal
   * de mídia; nos antigos, um arquivo mudo tocando junto muda o jogo de canal.
   */
  channel() {
    const { audioSession } = navigator;
    if (audioSession) {
      try {
        audioSession.type = this.level > 0 ? 'playback' : 'ambient';
      } catch {
        // fica no canal que o aparelho escolheu
      }
    } else if (this.guard.fragile && this.ctx) {
      this.still ??= Object.assign(new Audio(silence()), { loop: true, preload: 'auto' });
      if (this.level === 0) this.still.pause();
    }
  }

  /** o arquivo mudo só começa dentro de um toque. */
  lift() {
    if (this.still?.paused && this.level > 0 && !this.guard.away) this.still.play().catch(() => {});
  }

  /** joga fora um som que não volta mais e monta outro igual. */
  renew() {
    const old = this.ctx;
    this.ctx = null;
    this.rivals = [];
    this.layers = [];
    this.air = null;
    this.grainSrc = null;
    old?.close().catch(() => {});
    this.start();
  }

  /** dá para mandar som agora? senão, tudo que ficou na fila sairia junto quando ele voltasse. */
  get ready() {
    return !!this.ctx && !this.guard.lost;
  }

  build() {
    const { ctx } = this;
    const master = ctx.createGain();
    master.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.16;
    // o compressor deixa escapar picos rápidos: a ponta deles sai arredondada, em vez de cortada com chiado
    const half = ctx.createGain();
    half.gain.value = 0.5;
    const top = ctx.createWaveShaper();
    top.curve = TETO;
    master.connect(comp).connect(half).connect(top).connect(ctx.destination);
    this.master = master;
    this.out = top;
    // tudo que pertence à corrida passa por aqui, para calar no menu e na pausa
    this.world = ctx.createGain();
    this.world.gain.value = 0;
    this.duck = ctx.createGain();
    this.world.connect(this.duck).connect(master);
    this.noise = noiseLoop(ctx, 2.7, 3);

    const gain = (v, to) => {
      const g = ctx.createGain();
      g.gain.value = v;
      g.connect(to);
      return g;
    };
    const filter = (type, f, q, to) => {
      const b = ctx.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      b.connect(to);
      return b;
    };
    const loop = (buffer, to, rate = 1) => {
      const s = ctx.createBufferSource();
      s.buffer = buffer;
      s.loop = true;
      s.playbackRate.value = rate;
      s.connect(to);
      s.start(0, Math.random() * buffer.duration);
      return s;
    };
    this.make = { gain, filter, loop };

    // motor do jogador
    this.engineOut = gain(0, this.world);
    this.engineTone = filter('lowpass', 900, 0.7, this.engineOut);
    this.engineBody = filter('peaking', 190, 0.9, this.engineTone);
    this.whistle = gain(0, this.world);
    this.whistleOsc = ctx.createOscillator();
    this.whistleOsc.type = 'sine';
    this.whistleOsc.connect(this.whistle);
    this.whistleOsc.start();
    this.hiss = gain(0, this.world);
    this.hissTone = filter('bandpass', 5200, 1.6, this.hiss);
    loop(this.noise, this.hissTone);

    // nitro: um jato largo por cima do motor
    this.jet = gain(0, this.world);
    this.jetTone = filter('bandpass', 700, 0.55, this.jet);
    loop(this.noise, this.jetTone, 1.2);

    // pneus, vento e respingos
    this.roll = gain(0, this.world);
    this.rollTone = filter('lowpass', 300, 0.4, this.roll);
    loop(this.noise, this.rollTone, 0.8);
    this.skid = gain(0, this.world);
    this.skidTone = filter('bandpass', 1000, 0.7, this.skid);
    loop(this.noise, this.skidTone, 1.1);
    this.wind = gain(0, this.world);
    this.windTone = filter('bandpass', 700, 0.5, this.wind);
    loop(this.noise, this.windTone, 0.7);
    this.wash = gain(0, this.world);
    loop(this.noise, filter('highpass', 900, 0.4, this.wash), 0.9);
    this.grain = gain(0, this.world);

    for (let i = 0; i < 3; i++) {
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
      pan.connect(this.world);
      const g = gain(0, pan);
      const tone = filter('lowpass', 1400, 0.6, g);
      this.rivals.push({ g, tone, pan: pan.pan ?? null, src: null });
    }
    this.ambient = gain(0, master);
    this.mount();
  }

  /** o motor do veículo da corrida. */
  setMotor({ id }) {
    const motor = MOTORES[id] ?? MOTORES.carro;
    if (motor === this.motor) return;
    this.motor = motor;
    if (this.ctx) this.mount();
  }

  /** grava o motor escolhido: três rotações que se misturam no do jogador, e a do meio serve aos rivais. */
  mount() {
    const { ctx, motor } = this;
    const { gain, loop } = this.make;
    for (const l of this.layers) {
      l.src.stop();
      l.g.disconnect();
    }
    [this.engineBody.frequency.value, this.engineBody.gain.value] = motor.body;
    this.layers = motor.rpm.map((rpm, i) => {
      const buffer = engineLoop(ctx, motor, rpm, 11 + i);
      const g = gain(0, this.engineBody);
      return { rpm, buffer, g, src: loop(buffer, g) };
    });
    this.rivals.forEach((r, i) => {
      r.src?.stop();
      r.src = loop(this.layers[1].buffer, r.tone, 0.8 + i * 0.03);
    });
  }

  setVolume(v) {
    this.volume = v;
    this.channel();
    if (this.ctx) this.master.gain.setTargetAtTime(this.level ** 2 * 1.2, this.ctx.currentTime, 0.04);
  }

  /** cala ou devolve o som sem esquecer o volume escolhido. */
  mute(on) {
    this.muted = on;
    this.setVolume(this.volume);
  }

  /** liga ou cala os sons da corrida. o ambiente continua baixinho no menu. */
  play(on) {
    this.on = on;
    if (!this.ctx) return;
    if (on) this.guard.check();
    this.world.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, on ? 0.12 : 0.05);
    this.ambient.gain.setTargetAtTime(on ? 1 : 0.55, this.ctx.currentTime, 0.3);
  }

  hush(hidden) {
    this.guard.leave(hidden);
    if (hidden) this.still?.pause();
  }

  setScene(scene) {
    this.scene = scene;
    if (!this.ctx) return;
    // montar o percurso trava a página, e é aí que o iphone perde a saída de som
    this.guard.reopen();
    const { map, sky } = scene;
    const { gain, filter, loop } = this.make;
    const g = GROUND[map];
    const now = this.ctx.currentTime;
    this.rollTone.frequency.setValueAtTime(g.roll[0], now);
    this.skidTone.frequency.setValueAtTime(g.skid[0], now);
    this.skidTone.Q.value = g.skid[1];
    this.grainSrc?.stop();
    this.grainSrc = loop(grainLoop(this.ctx, g.grain[0], g.grain[1], 5), this.grain, 0.8);
    this.air?.forEach((n) => n.stop?.());
    this.air = [];
    const bed = (type, f, q, v, rate = 0.6) => {
      const s = loop(this.noise, filter(type, f, q, gain(v, this.ambient)), rate);
      this.air.push(s);
      return s;
    };
    const gale = sky === 'nevasca' || sky === 'vendaval';
    if (map === 'rio') this.sea(bed);
    else bed('bandpass', map === 'mata' ? 420 : 330, 0.6, gale ? 0.15 : sky === 'temporal' ? 0.1 : map === 'chapada' ? 0.075 : 0.055, 0.5);
    if (gale) {
      // o vento assobia em rajadas: o tom e o volume sobem e descem juntos
      const v = gain(0.1, this.ambient);
      const howl = filter('bandpass', sky === 'nevasca' ? 760 : 560, 9, v);
      const gust = this.ctx.createOscillator();
      gust.frequency.value = 0.13;
      for (const [param, amount] of [[howl.frequency, 260], [v.gain, 0.07]]) {
        const depth = this.ctx.createGain();
        depth.gain.value = amount;
        gust.connect(depth).connect(param);
      }
      gust.start();
      this.air.push(loop(this.noise, howl, 0.8), gust);
      bed('highpass', sky === 'nevasca' ? 3800 : 2600, 0.3, 0.02, 1);
    }
    if (sky === 'temporal') {
      bed('highpass', 1700, 0.3, 0.1, 1);
      bed('lowpass', 420, 0.4, 0.11, 0.9);
    }
    const night = sky === 'aurora' || sky === 'luar' || sky === 'vagalumes';
    if (!gale && (map === 'chapada' || sky === 'ouro' || sky === 'limpo' || sky === 'manha' || sky === 'vagalumes')) {
      // cigarras de dia, grilos à noite: chiado agudo que pulsa
      const v = gain(night ? 0.014 : 0.022, this.ambient);
      const pulse = gain(0.5, v);
      const s = loop(this.noise, filter('bandpass', night ? 4300 : 5600, 14, pulse), 1);
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = night ? 3.1 : 17;
      lfo.type = night ? 'square' : 'triangle';
      const depth = this.ctx.createGain();
      depth.gain.value = 0.5;
      lfo.connect(depth).connect(pulse.gain);
      lfo.start();
      this.air.push(s, lfo);
    }
    this.ambient.gain.setTargetAtTime(this.on ? 1 : 0.55, now, 0.5);
  }

  /** o mar de copacabana: ondas que chegam e recuam, com a cidade zumbindo baixinho atrás. */
  sea(bed) {
    const { gain, filter, loop } = this.make;
    bed('lowpass', 190, 0.4, 0.075, 0.5);
    for (const [f, rate, vol] of [[520, 0.105, 0.055], [1300, 0.077, 0.03]]) {
      const v = gain(vol, this.ambient);
      const surge = this.ctx.createOscillator();
      surge.frequency.value = rate;
      const depth = this.ctx.createGain();
      depth.gain.value = vol * 0.85;
      surge.connect(depth).connect(v.gain);
      surge.start();
      this.air.push(loop(this.noise, filter('bandpass', f, 0.5, v), 0.6), surge);
    }
  }

  /** `s` = { rpm, throttle, boost, turbo, burn, speed, slide, off, kind, air, rivals: [{ dist, side, rpm, throttle }] }. `turbo` = nível do instalado na oficina. */
  update(dt, s) {
    const { ctx } = this;
    if (!this.ready || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const set = (param, v, tau = 0.04) => param.setTargetAtTime(v, t, tau);
    if (this.on) {
      const { rpm } = s;
      const { mix, tone, level, tin, wind, rival } = this.motor;
      const turbo = this.motor.turbo + s.turbo * 0.55;
      const mid = smooth(mix[0], mix[1], rpm);
      const top = smooth(mix[2], mix[3], rpm);
      const w = [1 - mid, mid * (1 - top), top];
      this.layers.forEach((l, i) => {
        set(l.src.playbackRate, clamp(rpm / l.rpm, 0.3, 2.6), 0.025);
        set(l.g.gain, Math.sqrt(w[i]), 0.03);
      });
      set(this.engineTone.frequency, tone[0] + rpm * tone[1] + tone[2] * s.throttle ** 1.4);
      set(this.engineOut.gain, level[0] + level[1] * s.throttle + level[2] * smooth(mix[0] * 1.09, mix[3] * 1.13, rpm));
      set(this.whistleOsc.frequency, 1900 + s.boost * 4700 + rpm * 0.1, 0.06);
      set(this.whistle.gain, 0.011 * turbo * s.boost ** 2, 0.08);
      set(this.hissTone.frequency, 3000 + s.boost * 4200, 0.08);
      set(this.hiss.gain, 0.03 * turbo * s.boost ** 2, 0.08);
      // tirou o pé com o turbo cheio: a válvula espirra
      if (s.turbo && this.press > 0.5 && s.throttle < 0.25) this.burst('highpass', 5600, 2300, 0.6, 0.2, 0.05 * turbo * s.boost, 0, this.world);
      this.press = s.throttle < 0.25 ? 0 : Math.max(s.throttle * s.boost, 0);
      if (s.burn > 0.3 && !this.lit) {
        this.burst('bandpass', 420, 2600, 0.8, 0.42, 0.5, 0, this.world);
        this.tone(74, 40, 0.4, 0.4, 'sine', this.world);
      }
      this.lit = s.burn > 0.3;
      set(this.jet.gain, 0.3 * s.burn, 0.05);
      set(this.jetTone.frequency, 520 + 900 * s.burn + rpm * 0.06, 0.08);
      const g = GROUND[this.scene?.map ?? 'serra'];
      const v = clamp(s.speed / 45, 0, 1.2);
      const touch = s.air ? 0 : 1;
      const wet = s.kind === 'agua' ? 1 : 0;
      const ice = s.kind === 'gelo' ? 0.35 : 1;
      set(this.roll.gain, touch * g.roll[1] * ice * v * (0.55 + 0.8 * s.off), 0.05);
      set(this.skid.gain, touch * g.skid[2] * smooth(1.6, 9, s.slide) * (0.6 + 0.4 * ice), 0.05);
      set(this.grain.gain, touch * g.grain[2] * tin * ice * smooth(0.04, 0.8, v) * (0.6 + 0.7 * s.off) * (1 - wet), 0.05);
      if (this.grainSrc) set(this.grainSrc.playbackRate, 0.55 + 0.75 * v, 0.1);
      set(this.wash.gain, touch * wet * 0.42 * smooth(0.05, 0.6, v), 0.05);
      set(this.wind.gain, 0.2 * wind * v * v * (s.air ? 1.5 : 1), 0.1);
      set(this.windTone.frequency, 420 + 760 * v, 0.1);
      this.rivals.forEach((r, i) => {
        const o = s.rivals[i];
        if (!o) return;
        const near = 1 / (1 + (o.dist / 9) ** 1.7);
        set(r.src.playbackRate, clamp(o.rpm / this.layers[1].rpm, 0.35, 1.9) * o.doppler, 0.05);
        set(r.g.gain, rival * near * (0.6 + 0.4 * o.throttle), 0.06);
        set(r.tone.frequency, 500 + 3600 * near, 0.06);
        if (r.pan) set(r.pan, clamp(o.side, -0.9, 0.9), 0.06);
      });
    }
    // passarinhos da mata em horários soltos
    this.next -= dt;
    if (this.next <= 0) {
      this.next = 1.2 + Math.random() * 4.5;
      if (this.scene?.sky === 'vagalumes') this.croak();
      else if (this.scene?.map === 'mata' && this.scene.sky !== 'temporal') this.chirp();
      else if (this.scene?.map === 'serra' && this.scene.sky !== 'nevasca' && Math.random() < 0.3) this.tone(1300, 900, 0.34, 0.01, 'sine', this.ambient);
    }
  }

  tone(f0, f1, dur, vol, type = 'sine', to = this.master, delay = 0) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.008, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(to);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** uma sílaba de conversa, no tom de quem fala. */
  voz(hz) {
    const f = hz * (0.94 + Math.random() * 0.16);
    this.tone(f, f * 0.9, 0.06, 0.05, 'triangle');
  }

  /** o rádio abre: um estalo e um chiado curto. */
  radio() {
    this.dip(0.1);
    this.burst('bandpass', 2600, 1700, 1.1, 0.09, 0.24);
    this.tone(1500, 1480, 0.06, 0.06, 'square', this.master, 0.07);
  }

  burst(type, f0, f1, q, dur, vol, delay = 0, to = this.master) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const b = this.ctx.createBiquadFilter();
    b.type = type;
    b.Q.value = q;
    b.frequency.setValueAtTime(f0, t);
    b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(b).connect(g).connect(to);
    s.start(t, Math.random() * 2);
    s.stop(t + dur + 0.03);
  }

  chirp() {
    const base = 2300 + Math.random() * 2600;
    const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) this.tone(base * (1 + Math.random() * 0.2), base * (0.7 + Math.random() * 0.6), 0.07 + Math.random() * 0.08, 0.012, 'sine', this.ambient, i * 0.13);
  }

  /** sapo na beira do brejo: duas ou três notas graves e raspadas. */
  croak() {
    const base = 150 + Math.random() * 130;
    const n = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) this.tone(base * 1.25, base, 0.12 + Math.random() * 0.05, 0.02, 'sawtooth', this.ambient, i * 0.24);
  }

  tap() {
    this.tone(620, 480, 0.05, 0.05, 'triangle');
  }

  beep(n) {
    if (n > 0) this.tone(440, 440, 0.2, 0.2, 'triangle');
    else {
      this.tone(880, 880, 0.55, 0.22, 'triangle');
      this.tone(1320, 1320, 0.4, 0.06, 'sine');
    }
  }

  /** troca de marcha. o turbo espirra e estoura; motor sem turbo só dá o tranco. */
  shift(up) {
    if (!this.motor.turbo) {
      const light = this.motor === MOTORES.moto;
      this.burst('lowpass', light ? 2600 : 900, light ? 600 : 180, 0.7, light ? 0.05 : 0.1, up ? 0.26 : 0.18, 0.01, this.world);
      if (up && Math.random() < 0.4) this.burst('lowpass', light ? 2200 : 1000, 260, 0.7, 0.06, 0.26, 0.09, this.world);
    } else if (up) {
      this.burst('bandpass', 5200, 1500, 1.2, 0.2, 0.1, 0.02, this.world);
      if (Math.random() < 0.6) for (let i = 0; i < 2; i++) this.burst('lowpass', 1500, 300, 0.6, 0.07, 0.34, 0.05 + i * 0.07 * (1 + Math.random()), this.world);
    } else {
      this.burst('lowpass', 1200, 260, 0.6, 0.08, 0.22, 0.01, this.world);
    }
  }

  hit(power, what, far = 0) {
    const v = clamp(power / 16, 0.08, 1) / (1 + far * 0.12);
    this.tone(120, 34, 0.26, 0.55 * v, 'sine');
    this.burst('lowpass', 1300, 160, 0.5, 0.2, 0.5 * v);
    if (what === 'carro' || what === 'pedra') {
      for (const f of [420, 1130, 1870]) this.tone(f * (0.9 + Math.random() * 0.2), f * 0.8, 0.13 + Math.random() * 0.1, 0.05 * v, 'square');
      this.burst('bandpass', 3400, 1800, 2.4, 0.14, 0.24 * v);
    } else {
      this.burst('bandpass', 900, 380, 1.4, 0.16, 0.5 * v, 0.015);
      this.crackle(0.25, 0.2 * v, 5);
    }
  }

  /** moto no chão: a pancada, o plástico raspando e o guidão quicando. */
  tumble(p, far = 0) {
    const v = p / (1 + far * 0.1);
    this.hit(15 * p, 'carro', far);
    this.burst('bandpass', 2500, 900, 0.8, 0.8, 0.34 * v, 0.06);
    this.burst('highpass', 3800, 1900, 0.5, 0.55, 0.12 * v, 0.1);
    for (const at of [0.21, 0.44]) {
      this.tone(150, 58, 0.13, 0.26 * v, 'sine', this.master, at);
      this.burst('lowpass', 1500, 300, 0.7, 0.1, 0.3 * v, at);
    }
  }

  /** estalos de madeira. */
  crackle(dur, vol, n, delay = 0) {
    for (let i = 0; i < n; i++) this.burst('bandpass', 700 + Math.random() * 2200, 500, 3, 0.03 + Math.random() * 0.04, vol * (0.4 + Math.random()), delay + Math.random() * dur);
  }

  twig(far = 0) {
    this.crackle(0.12, 0.3 / (1 + far * 0.15), 5);
    this.burst('highpass', 1800, 900, 0.4, 0.22, 0.12 / (1 + far * 0.15));
  }

  /** a árvore geme, estala e começa a tombar. */
  creak(far) {
    const v = 1 / (1 + far * 0.012);
    this.crackle(0.25, 0.75 * v, 7);
    this.crackle(1.7, 0.4 * v, 20, 0.25);
    this.tone(190, 70, 1.5, 0.1 * v, 'sawtooth', this.master, 0.1);
    this.burst('bandpass', 380, 170, 5, 1.6, 0.3 * v, 0.1);
  }

  thud(far) {
    const v = 1 / (1 + far * 0.016);
    this.tone(74, 26, 0.75, 0.95 * v, 'sine');
    this.burst('lowpass', 900, 70, 0.5, 0.7, 0.8 * v);
    this.burst('highpass', 1500, 500, 0.3, 0.9, 0.16 * v, 0.05);
    this.crackle(0.5, 0.35 * v, 10, 0.04);
  }

  rumble(far) {
    const v = 1 / (1 + far * 0.016);
    for (let i = 0; i < 7; i++) this.burst('lowpass', 420, 60, 0.6, 0.26, 0.6 * v, i * 0.31 + Math.random() * 0.1);
  }

  land(p) {
    this.tone(95, 34, 0.24, 0.5 * p, 'sine');
    this.burst('lowpass', 700, 120, 0.5, 0.2, 0.5 * p);
  }

  splash(p) {
    this.burst('bandpass', 1500, 500, 0.5, 0.5, 0.55 * p);
    this.burst('highpass', 3200, 1500, 0.4, 0.7, 0.18 * p, 0.05);
  }

  thunder(delay) {
    this.burst('lowpass', 520, 45, 0.4, 3.4, 0.8, delay);
    this.burst('lowpass', 1500, 120, 0.4, 0.5, 0.42, delay);
    this.burst('lowpass', 240, 40, 0.4, 2.6, 0.55, delay + 0.7);
  }

  /** um rojão estourou a `far` metros: o estalo chega depois do clarão, e mais abafado quanto mais longe. */
  rocket(far) {
    const late = Math.min(far / 340, 1.6);
    const near = Math.max(0.12, 1 - far / 620);
    this.burst('lowpass', 420, 60, 0.6, 1.1, 0.34 * near, late);
    this.burst('bandpass', 2600, 900, 0.8, 0.7, 0.11 * near, late + 0.1);
  }

  wave() {
    this.burst('bandpass', 260, 5200, 1.2, 1.15, 0.12);
    this.tone(330, 990, 0.8, 0.03, 'sine');
  }

  /** a corrida abaixa por um instante, para o aviso aparecer por cima do motor. */
  dip(hold) {
    if (!this.ready) return;
    const { gain } = this.duck;
    const t = this.ctx.currentTime;
    gain.cancelScheduledValues(t);
    gain.setTargetAtTime(0.6, t, 0.012);
    gain.setTargetAtTime(1, t + hold, 0.14);
  }

  /** de cabeça para baixo, na chuva: um apito que some e o coração, cada vez mais devagar. */
  faint() {
    if (!this.ready) return;
    this.tone(3150, 3080, 4.6, 0.018);
    let at = 0.3;
    for (let i = 0; i < 6; i++) {
      this.tone(64, 40, 0.15, 0.55, 'sine', this.master, at);
      this.tone(58, 38, 0.13, 0.36, 'sine', this.master, at + 0.2);
      at += 0.72 + i * 0.05;
    }
  }

  finish(first) {
    const notes = first ? [523, 659, 784, 1047] : [440, 523, 659];
    this.dip(0.7);
    notes.forEach((f, i) => {
      this.tone(f, f, 0.5, 0.17, 'triangle', this.master, i * 0.12);
      this.tone(f * 2, f * 2, 0.4, 0.09, 'sine', this.master, i * 0.12);
    });
    this.cheer(first ? 1 : 0.6);
  }

  // as notas da corrida ficam acima de 1100 hz, onde os três motores são mais fracos: mais graves, somem debaixo deles

  /** conquista nova: três notas curtas subindo, que não se confundem com o apito da largada nem com a chegada. */
  award() {
    this.dip(0.42);
    [1175, 1480, 1976].forEach((f, i) => {
      this.tone(f, f, 0.3, 0.17, 'triangle', this.master, i * 0.09);
      this.tone(f * 2, f * 2, 0.22, 0.05, 'sine', this.master, i * 0.09);
    });
  }

  /** manobra feita: uma nota que sobe a cada emenda. */
  trick(count) {
    const f = 1175 * 2 ** ((Math.min(count, 7) * 2) / 12);
    this.dip(0.1);
    this.tone(f, f * 1.02, 0.14, 0.18, 'triangle');
  }

  /** sequência guardada ou perdida. */
  chain(kept) {
    this.dip(0.2);
    (kept ? [1568, 2093] : [1175, 831]).forEach((f, i) => this.tone(f, kept ? f : f * 0.94, 0.24, kept ? 0.16 : 0.2, 'triangle', this.master, i * (kept ? 0.07 : 0.11)));
  }

  /** gaveta do caixa: dois tinidos e o baque. */
  cash() {
    [2093, 2794].forEach((f, i) => {
      this.tone(f, f, 0.32, 0.05, 'sine', this.master, 0.05 + i * 0.07);
      this.tone(f * 1.5, f * 1.5, 0.2, 0.02, 'triangle', this.master, 0.05 + i * 0.07);
    });
    this.burst('lowpass', 520, 160, 0.9, 0.12, 0.16);
  }

  cheer(p) {
    for (let i = 0; i < 9; i++) this.burst('bandpass', 700 + Math.random() * 900, 900 + Math.random() * 700, 3.5, 1.4 + Math.random() * 1.4, 0.1 * p, Math.random() * 0.8);
  }

  /** buzina de quem está na rua. `low` = grave, de ônibus. */
  honk(low, far = 0, side = 0) {
    if (!this.ready) return;
    const { ctx } = this;
    const out = ctx.createGain();
    out.gain.value = 0.17 / (1 + (far / 15) ** 1.7);
    const pan = ctx.createStereoPanner?.();
    if (pan) {
      pan.pan.value = clamp(side, -0.8, 0.8);
      out.connect(pan).connect(this.world);
    } else out.connect(this.world);
    const f = (low ? 208 : 392) * (0.95 + Math.random() * 0.1);
    for (const [at, dur] of Math.random() < 0.55 ? [[0, 0.42]] : [[0, 0.11], [0.19, 0.3]]) {
      const t = ctx.currentTime + at;
      for (const k of [1, 1.26]) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.value = f * k;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(1, t + 0.012);
        g.gain.setValueAtTime(1, t + dur);
        g.gain.linearRampToValueAtTime(0, t + dur + 0.05);
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + dur + 0.07);
      }
    }
  }

  /** a torcida leva um susto: um "ô!" curto de várias vozes. */
  scare(far = 0) {
    const v = 1 / (1 + far * 0.07);
    this.burst('lowpass', 700, 180, 0.6, 0.16, 0.5 * v);
    for (let i = 0; i < 6; i++) {
      const f = 420 + Math.random() * 520;
      this.burst('bandpass', f * 1.5, f, 6, 0.42 + Math.random() * 0.3, 0.42 * v, 0.03 + Math.random() * 0.12);
    }
  }

  /** perdeu pontos por acertar o público. */
  fine() {
    this.dip(0.35);
    this.tone(300, 150, 0.22, 0.17, 'square');
    this.tone(220, 96, 0.32, 0.17, 'square', this.master, 0.16);
  }

  /** voz do navegador, só quando a pessoa liga nos ajustes. */
  say(text) {
    const synth = window.speechSynthesis;
    if (!synth || !window.SpeechSynthesisUtterance || !this.level) return;
    try {
      if (synth.speaking) synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'pt-BR';
      u.rate = 1.28;
      u.volume = clamp(this.level * 1.2, 0, 1);
      const voice = synth.getVoices().find((v) => v.lang.replace('_', '-').toLowerCase() === 'pt-br');
      if (voice) u.voice = voice;
      synth.speak(u);
    } catch {
      // sem voz neste aparelho: o aviso continua na tela
    }
  }
}

export const doppler = (closing) => clamp(1 + closing / 340, 0.86, 1.16);
