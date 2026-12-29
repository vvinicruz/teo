/**
 * o som precisa voltar sozinho quando o aparelho atrapalha. aqui um iphone de mentira, com relógio próprio,
 * interrompe, recusa, congela e perde a ligação com o alto-falante no meio da troca de percurso.
 * as regras dele foram copiadas do código do webkit (AudioContext, RemoteAudioDestination e CARingBuffer).
 *
 *   node testes/som.mjs
 */
import { Som } from '../js/som.js';

const RATE = 48000;
const RING = 131072; // 2,7 s: o tanto de som que o iphone guarda entre a página e o alto-falante

// ------------------------------------------------------------------ o aparelho de mentira

const world = { t: 100, timers: new Map(), id: 0, made: [], touching: false, refuse: false, deaf: false };

class Param {
  constructor(value) {
    this.base = value;
    this.events = [];
  }

  get value() {
    return this.base;
  }

  set value(v) {
    this.base = v;
    this.events = [];
  }

  setTargetAtTime(v, t, tau) {
    if (![v, t, tau].every(Number.isFinite)) throw new TypeError('valor quebrado');
    this.events.push({ v, t, tau });
    return this;
  }

  setValueAtTime(v, t) {
    this.events.push({ v, t, tau: 0 });
    return this;
  }

  linearRampToValueAtTime(v, t) {
    return this.setValueAtTime(v, t);
  }

  exponentialRampToValueAtTime(v, t) {
    return this.setValueAtTime(v, t);
  }

  at(t) {
    let v = this.base;
    this.events.forEach((e, i) => {
      if (e.t > t) return;
      const end = Math.min(t, this.events[i + 1]?.t ?? t);
      v = e.tau ? e.v + (v - e.v) * Math.exp(-(end - e.t) / e.tau) : e.v;
    });
    return v;
  }
}

class Node {
  constructor() {
    for (const name of ['gain', 'frequency', 'Q', 'playbackRate', 'pan', 'threshold', 'ratio', 'attack', 'release', 'detune']) this[name] = new Param(1);
  }

  connect(to) {
    return to;
  }

  start() {
    this.playing = true;
  }

  stop() {
    this.playing = false;
  }
}

/** a página produz som, o alto-falante consome; entre os dois há um anel que só guarda os últimos segundos. */
class Speaker {
  constructor(ctx) {
    this.ctx = ctx;
    this.channels = 2;
    this.opened = 0;
    this.open();
  }

  open() {
    Object.assign(this, { start: 0, end: 0, asked: 0, read: 0, sounding: false });
    this.opened++;
  }

  get channelCount() {
    return this.channels;
  }

  set channelCount(n) {
    if (n < 1 || n > 2) throw new RangeError('canais demais');
    if (n === this.channels) return;
    this.channels = n;
    this.open();
  }

  run(frames, stalled) {
    this.sounding = this.read >= this.start && this.read + frames <= this.end;
    if (this.sounding) this.read += frames;
    this.asked += frames;
    if (stalled) return;
    this.ctx.now += (this.asked - this.end) / RATE;
    this.end = this.asked;
    this.start = Math.max(this.start, this.end - RING);
  }
}

class FakeContext extends EventTarget {
  constructor() {
    super();
    this.sampleRate = RATE;
    this.state = 'suspended';
    this.now = 0;
    this.allowed = world.touching;
    this.stuck = false;
    this.destination = new Speaker(this);
    this.calls = 0;
    world.made.push(this);
    for (const name of ['Gain', 'BiquadFilter', 'BufferSource', 'Oscillator', 'StereoPanner', 'DynamicsCompressor']) this[`create${name}`] = () => new Node();
    this.createWaveShaper = () => (this.top = new Node());
    // o ouvido na saída: o que ele escuta é o que o aparelho de mentira estiver mandando
    this.createAnalyser = () => Object.assign(new Node(), { fftSize: 2048, getFloatTimeDomainData: (v) => v.fill(this.broken ?? 0.1) });
  }

  get currentTime() {
    return this.now;
  }

  createBuffer(channels, length) {
    const data = new Float32Array(length);
    return { duration: length / RATE, length, getChannelData: () => data };
  }

  turn(state) {
    if (state === this.state) return;
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }

  resume() {
    this.calls++;
    if (this.state === 'closed') return Promise.reject(new Error('fechado'));
    if (world.touching) this.allowed = true;
    // o safari não avisa que recusou: a promessa só fica pendurada
    if (!this.allowed || world.refuse || this.dead) return new Promise(() => {});
    if (this.state !== 'running') this.stuck = false;
    this.turn('running');
    return Promise.resolve();
  }

  suspend() {
    if (this.state === 'closed') return Promise.reject(new Error('fechado'));
    if (this.state === 'running') this.turn('suspended');
    return Promise.resolve();
  }

  close() {
    this.turn('closed');
    return Promise.resolve();
  }
}

const set = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
set('performance', { now: () => world.t * 1000 });
const iphone = (extra) => set('navigator', { vendor: 'Apple Computer, Inc.', ...extra });
iphone({ audioSession: { type: 'auto' } });
/** som de página, o de um arquivo: nos iphones antigos é ele que tira o jogo do canal da campainha. */
class FakeAudio {
  constructor(src) {
    Object.assign(this, { src, paused: true });
    FakeAudio.made.push(this);
  }

  setAttribute() {}

  play() {
    if (!world.touching) return Promise.reject(new Error('sem toque'));
    this.paused = false;
    return Promise.resolve();
  }

  pause() {
    this.paused = true;
  }
}
FakeAudio.made = [];
set('Audio', FakeAudio);
set('document', { hidden: false });
set('window', { AudioContext: FakeContext });
set('setInterval', (fn, ms) => {
  world.timers.set(++world.id, { fn, every: ms / 1000, next: world.t + ms / 1000 });
  return world.id;
});
set('setTimeout', (fn, ms = 0) => {
  world.timers.set(++world.id, { fn, every: 0, next: world.t + ms / 1000 });
  return world.id;
});
set('clearInterval', (id) => world.timers.delete(id));
set('clearTimeout', (id) => world.timers.delete(id));

const STEP = 0.01;
/** deixa o tempo passar. `frozen`: a página inteira travada, mas o alto-falante segue pedindo som. */
async function pass(seconds, frozen = false) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    world.t += STEP;
    for (const c of world.made) if (c.state === 'running' && !c.stuck) c.destination.run(RATE * STEP, frozen);
    if (!frozen) {
      for (const [id, k] of [...world.timers]) {
        if (k.next > world.t) continue;
        if (k.every) k.next = world.t + k.every;
        else world.timers.delete(id);
        k.fn();
      }
    }
    await null;
  }
}

function touch(som, what = () => {}) {
  world.touching = true;
  som.touch();
  what();
  world.touching = false;
}

/** o que a pessoa ouve da corrida, de 0 a 1. */
function heard(som) {
  const { ctx } = som;
  if (!ctx || ctx.state !== 'running' || ctx.stuck || !ctx.destination.sounding || !som.air?.some((n) => n.playing)) return 0;
  return som.world.gain.at(ctx.now) * som.master.gain.at(ctx.now);
}

// ------------------------------------------------------------------ as cenas

const A = { map: 'serra', sky: 'manha' };
const B = { map: 'mata', sky: 'temporal' };
let bad = 0;

async function racing() {
  world.timers.clear();
  world.made.length = 0;
  Object.assign(world, { touching: false, refuse: false });
  document.hidden = false;
  const som = new Som();
  som.setScene(A);
  touch(som, () => som.start());
  som.play(true);
  await pass(4);
  return som;
}

/** acaba um percurso e carrega o outro; `trouble` acontece no meio do carregamento. */
async function change(som, trouble = async () => {}) {
  som.play(false);
  await pass(1);
  await trouble();
  await pass(1);
  som.setScene(B);
  som.play(true);
}

async function check(name, limit, som, after = async () => {}) {
  let wait = 0;
  await after();
  while (heard(som) < 0.2 && wait < 20) {
    await pass(0.05);
    wait += 0.05;
  }
  // voltar por um instante não vale: tem de continuar tocando
  await pass(1.5);
  const ok = wait <= limit && heard(som) > 0.2;
  if (!ok) bad++;
  console.log(`${ok ? 'ok    ' : 'FALHOU'} ${name.padEnd(58)} ${wait >= 20 ? 'não voltou' : `${wait.toFixed(2)} s`}`);
}

{
  const som = await racing();
  await change(som);
  await check('troca de percurso sem nenhum problema', 0.5, som);
}
{
  const som = await racing();
  await change(som, async () => {
    som.ctx.turn('interrupted');
    world.refuse = true;
    await pass(0.8);
    world.refuse = false;
    som.ctx.turn('suspended');
  });
  await check('aparelho interrompe o som durante o carregamento', 0.5, som);
}
{
  const som = await racing();
  await change(som, async () => {
    som.ctx.turn('interrupted');
    world.refuse = true;
  });
  await check('aparelho só deixa o som voltar depois da largada', 1.5, som, async () => {
    await pass(5);
    world.refuse = false;
  });
}
{
  const som = await racing();
  await change(som, async () => {
    som.ctx.stuck = true;
  });
  await check('relógio do som para, mas o aparelho diz que está tocando', 1.5, som);
}
{
  const som = await racing();
  await change(som, () => pass(3.4, true));
  await check('trava longa: a ligação com o alto-falante se perde', 1.5, som);
}
{
  const som = await racing();
  await pass(3.4, true);
  await check('trava longa no meio da corrida', 1.5, som);
}
{
  const som = await racing();
  som.hush(document.hidden = true);
  await pass(12);
  const { calls } = som.ctx;
  await pass(12);
  const slept = som.ctx.calls === calls && som.ctx.state === 'suspended';
  if (!slept) bad++;
  console.log(`${slept ? 'ok    ' : 'FALHOU'} com a página escondida o som fica quieto`);
  world.refuse = true;
  som.hush(document.hidden = false);
  await check('volta de outro aplicativo com o som ainda ocupado', 1.5, som, async () => {
    await pass(1.2);
    world.refuse = false;
  });
}
{
  const som = await racing();
  som.setVolume(0.5);
  await change(som, async () => {
    som.ctx.dead = true;
    som.ctx.turn('interrupted');
  });
  await pass(6);
  const early = world.made.length;
  await check('som que não volta mais: o próximo toque abre outro', 0.5, som, async () => {
    touch(som);
    await pass(0.05);
  });
  const same = Math.abs(som.master.gain.at(som.ctx.now) - 0.3) < 0.02 && som.scene === B && early === 1 && world.made.length === 2 && world.made[0].state === 'closed';
  if (!same) bad++;
  console.log(`${same ? 'ok    ' : 'FALHOU'} o som novo nasce no toque, com o volume e o ambiente certos, e o velho é fechado`);
}
{
  const som = await racing();
  som.setVolume(0);
  await change(som, () => pass(3.4, true));
  await pass(3);
  const quiet = som.master.gain.at(som.ctx.now) < 0.001;
  if (!quiet) bad++;
  console.log(`${quiet ? 'ok    ' : 'FALHOU'} volume zero continua zero`);
}
{
  // a última peça antes do alto-falante: som normal passa igual, pico nenhum chega ao limite, onde viraria chiado
  const { curve } = (await racing()).ctx.top;
  const mid = (curve.length - 1) / 2;
  const equal = [0.1, 0.4, 0.7].every((v) => Math.abs(curve[Math.round(mid + (mid * v) / 2)] - v) < 0.003);
  const under = curve.every((v, i) => Math.abs(v) < 1 && (!i || v >= curve[i - 1]) && Math.abs(v + curve[curve.length - 1 - i]) < 1e-6);
  if (!equal || !under) bad++;
  console.log(`${equal && under ? 'ok    ' : 'FALHOU'} pico de volume é arredondado, sem cortar`);
}

const say = (ok, name) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok    ' : 'FALHOU'} ${name}`);
};
{
  // a chave de silencioso do iphone cala tudo que sai pelo canal da campainha, que é o normal do som gerado na página
  iphone({ audioSession: { type: 'auto' } });
  const som = await racing();
  say(navigator.audioSession.type === 'playback', 'iphone no silencioso: o jogo sai pelo canal de mídia');
  som.setVolume(0);
  say(navigator.audioSession.type === 'ambient', 'com o volume no zero, a música de outro aplicativo pode tocar');
  som.setVolume(0.6);
  say(navigator.audioSession.type === 'playback', 'volume de volta, canal de mídia de volta');
}
{
  iphone({});
  FakeAudio.made.length = 0;
  const som = await racing();
  const [file] = FakeAudio.made;
  say(FakeAudio.made.length === 1 && file.loop && !file.paused, 'iphone antigo no silencioso: um arquivo mudo tocando leva o jogo para o canal de mídia');
  som.hush(true);
  say(file.paused, 'com a página escondida o arquivo mudo para');
  som.hush(false);
  touch(som);
  say(!file.paused, 'e volta no próximo toque');
  set('navigator', { vendor: 'Google Inc.' });
  FakeAudio.made.length = 0;
  await racing();
  say(!FakeAudio.made.length, 'fora do iphone nada disso é preciso');
  iphone({ audioSession: { type: 'auto' } });
}
{
  const som = await racing();
  som.mute(true);
  await pass(1);
  const off = heard(som) < 0.001 && som.silent;
  som.mute(false);
  await pass(1);
  say(off && heard(som) > 0.2 && !som.silent && som.volume === 0.8, 'mudo cala sem mexer no volume escolhido, e a página fica sabendo');
}
for (const [broken, what] of [[0, 'sem mandar nada'], [NaN, 'mandando um número quebrado']]) {
  const som = await racing();
  som.ctx.broken = broken;
  await pass(4);
  const told = som.silent;
  const before = world.made.length;
  touch(som);
  await pass(0.6);
  say(told && world.made.length === before + 1 && heard(som) > 0.2, `som ligado, ${what}: avisa, e o próximo toque monta outro`);
}
{
  const som = await racing();
  som.play(false);
  som.ctx.broken = 0;
  await pass(6);
  touch(som);
  say(world.made.length === 1, 'no menu o silêncio é normal: nada é montado à toa');
  som.setVolume(0);
  som.play(true);
  await pass(6);
  touch(som);
  say(world.made.length === 1, 'com o volume no zero também');
}

console.log(bad ? `${bad} problema(s)` : 'o som sempre volta');
process.exitCode = bad ? 1 : 0;
