/** o jogo em si: carrega o percurso, roda a física no passo certo e junta câmera, som, partículas e desenho. */
import * as THREE from '../vendor/three-0.187.0.min.js';
import { Acidente, CENA } from './acidente.js';
import { Ajuda, NIVEIS } from './ajuda.js';
import { POR_CONQUISTA, premio, troco } from './caixa.js';
import { Camera } from './camera.js';
import { EMBALO, dirigir, formar, roteiro, segurar } from './cenas.js';
import { Trofeus } from './conquistas.js';
import { Copiloto } from './copiloto.js';
import { Driver } from './driver.js';
import { Entrada } from './entrada.js';
import { Fantasma, Gravacao } from './fantasma.js';
import { acrobacia } from './gfx/acrobacia.js';
import { GHOST, Garage, RIVAL_PAINTS } from './gfx/garage.js';
import { Fogos } from './gfx/fogos.js';
import { P, Particles } from './gfx/particles.js';
import { GUST } from './gfx/sky.js';
import { PAROU, Quedas, Vez, abrir, comecar, medir } from './gfx/placa.js';
import { Stage, lights } from './gfx/stage.js';
import { View } from './gfx/view.js';
import { Manobras } from './manobras.js';
import { Missao } from './missao.js';
import { AJUDAS } from './physics.js';
import { montar } from './modelos.js';
import { Radio } from './radio.js';
import { COUNTDOWN, LEVELS, Race, STEP } from './race.js';
import { Compasso } from './ritmo.js';
import { MAPS, findRoute } from './routes.js';
import { doppler } from './som.js';
import { Filme, Tecnicas } from './tecnicas.js';
import { buildTrack } from './track.js';
import { clamp, damp, lerp, smooth, wrapAngle } from './util.js';
import { aparencia, cor } from './visual.js';

/** deixa a tela respirar entre duas etapas pesadas do carregamento. */
const breathe = () => new Promise((ok) => {
  let done = false;
  const go = () => {
    if (!done) {
      done = true;
      ok();
    }
  };
  requestAnimationFrame(() => setTimeout(go, 0));
  setTimeout(go, 90);
});
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** quadro que demora mais do que isto, em ms e já na menor nitidez: a placa é fraca demais para arriscar uma imagem maior. */
const SLOW = 90;

/** para onde vão as cores do fantasma. */
const PALE = new THREE.Color('#ffffff');
/** o motor de um rival que não está na pista. */
const SILENCE = { dist: 1e4, side: 0, rpm: 1000, throttle: 0, doppler: 1 };

/** de onde a câmera olha o veículo no menu. na garagem ela vai de uma ponta à outra, bem perto para não sair da fita; no visual, cada ficha tem o seu lugar. */
const OLHAR = {
  inicio: { angle: 2.62, sway: 0.34, height: 0.95, size: 0.84, aim: 0.7 },
  conversa: { angle: 2.38, sway: 0.5, height: 0.7, size: 0.8, aim: 0.85, rate: 0.13 },
  garagem: { angle: 1.52, sway: 1.08, height: 1.05, size: 0.88, aim: 0.78, rate: 0.42, lens: 72, room: 0.9 },
  cor: { angle: 2.25, sway: 0.62, height: 1.25, size: 0.88, aim: 0.75, rate: 0.3, lens: 60, room: 0.85 },
  desenho: { angle: 1.85, sway: 0.55, height: 1.2, size: 0.92, aim: 0.75, rate: 0.3, lens: 72, room: 0.9 },
  adesivo: { angle: 1.02, sway: 0.42, height: 1.75, size: 0.94, aim: 0.85, rate: 0.3, lens: 66, room: 0.9 },
  carroceria: { angle: 1.6, sway: 1.1, height: 1.35, size: 0.9, aim: 0.85, rate: 0.36, lens: 72, room: 0.9 },
  rodas: { angle: 1.62, sway: 0.42, height: 0.42, size: 1, aim: 0.55, rate: 0.3, lens: 78, room: 1 },
  luz: { angle: 2.05, sway: 0.7, height: 0.75, size: 0.84, aim: 0.5, rate: 0.3, lens: 72, room: 0.9 },
  nome: { angle: 0.44, sway: 0.24, height: 1.35, size: 0.84, aim: 0.85, rate: 0.35 },
};

/** quanto de sujeira o veículo já traz na largada e até onde ela chega. */
const DIRT = { serra: [0.16, 0.62], mata: [0.12, 0.85], chapada: [0.1, 0.7], rio: [-0.5, -0.05] };

export class Jogo {
  /** `ui` recebe os avisos: progress, opened, live, failed, lost, blind, scene, count, message, award, trick, radio, dark, wrecked, frame, finish, results, table, film, filmEnd. */
  constructor({ canvas, guarda, caixa, copa, historia, som, controles, ui }) {
    this.canvas = canvas;
    this.guarda = guarda;
    this.caixa = caixa;
    this.copa = copa;
    this.historia = historia;
    this.som = som;
    this.controles = controles;
    this.ui = ui;
    this.fx = new Tecnicas();
    this.trofeus = new Trofeus(guarda, () => caixa.ganhar(POR_CONQUISTA));
    /** menu | corrida | pausa | fim | filme */
    this.state = 'menu';
    this.scene = 'inicio';
    /** modelo que a pessoa está só olhando na garagem, sem ter comprado. */
    this.trial = null;
    this.live = false;
    this.job = 0;
    this.quedas = new Quedas();
    /** quando a página voltou a aparecer pela última vez. */
    this.back = -1e9;
    this.time = 0;
    this.acc = 0;
    this.last = 0;
    this.carry = 0;
    this.compasso = new Compasso();
    /** quando a pessoa mexeu em alguma coisa pela última vez. */
    this.touched = 0;
    this.poses = Array.from({ length: 4 }, () => ({ wheels: [{}, {}, {}, {}] }));
    this.old = Array.from({ length: 4 }, () => ({ wheels: [{}, {}, {}, {}] }));
    /** o que a garagem desenha: o jogador como aparece durante uma manobra, os rivais (nulos no treino) e o fantasma. */
    this.stunt = { wheels: [{}, {}, {}, {}] };
    this.shape = [...this.poses, null];
    /** corrida | treino | copa | historia */
    this.mode = 'corrida';
    /** a etapa da história que está na pista, como `Historia.mount` devolve. ela manda no veículo, nos rivais e na meta. */
    this.story = null;
    this.missao = null;
    this.radio = null;
    /** a cena do acidente, enquanto passa. */
    this.desastre = null;
    /** a apresentação antes da contagem, enquanto está passando. */
    this.entrada = null;
    this.ghost = null;
    this.dirt = [0, 0, 0, 0];
    this.focus = new THREE.Vector3();
    this.ahead = new THREE.Vector3();
    this.right = new THREE.Vector3();
    this.others = [1, 2, 3].map(() => ({}));
    this.tick = this.tick.bind(this);
    this.hits = new Map();
    this.bolt = 5;
    /** conta as trocas de veículo: só a última pedida entra na pista. */
    this.swaps = 0;
    requestAnimationFrame(this.tick);
  }

  // ------------------------------------------------------------------ carregamento

  /** abre o motor gráfico e monta o percurso escolhido. devolve uma promessa que vira `true` quando dá para correr. */
  async open() {
    const { guarda } = this;
    const job = ++this.job;
    const stale = () => job !== this.job;
    this.live = false;
    this.key = null;
    this.view = null;
    const fell = this.quedas.recent() > 0;
    this.report(0, fell ? 'abrindo de novo, mais leve' : 'ligando a placa de vídeo');
    guarda.opening(true);
    try {
      const got = await abrir(this.canvas, () => this.fresh(), { fell, check: () => {
        if (stale()) throw PAROU;
      } });
      if (!got.gl) {
        guarda.opening(false);
        this.ui.blind(got.why, got.said);
        return false;
      }
      this.gl = got.gl;
      const { canvas } = this;
      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.fall(canvas);
      });
      if (!guarda.data.tuned) await this.measure(stale);
      const { quality, sharp } = guarda.data;
      // começa na nitidez que este aparelho aguentou da última vez
      const view = new View(canvas, got.gl, quality, sharp[quality]);
      await view.prepare(new Vez(view.renderer, stale));
      this.view = view;
      this.fx.attach(view);
      this.camera = new Camera(view.camera, THREE.Vector3);
      this.resize();
      this.ui.opened();
    } catch (error) {
      // com a placa caída quem responde é o aviso dela
      if (error === PAROU || stale() || this.gl?.isContextLost()) return false;
      guarda.opening(false);
      this.ui.blind('falhou', error);
      return false;
    }
    const { map, route } = guarda.data;
    return this.load(map, route);
  }

  /** primeira vez neste aparelho: mede a placa e escolhe por onde começar. */
  async measure(stale) {
    const { ms, name } = await medir(this.gl);
    if (stale()) throw PAROU;
    const { width, height } = window.screen;
    const phone = /iPhone|iPod|Android.*Mobile/.test(navigator.userAgent);
    this.guarda.tune(comecar({ ms, name, memory: navigator.deviceMemory, phone, width, height, dpr: window.devicePixelRatio }));
  }

  /** a tela antiga não abre mais nada: põe outra igual no lugar. */
  fresh() {
    const next = this.canvas.cloneNode(false);
    this.canvas.replaceWith(next);
    this.canvas = next;
    return next;
  }

  /** a placa de vídeo caiu, ou o aparelho a recolheu. */
  fall(canvas) {
    // ao trocar a qualidade, o aviso do motor antigo só chega depois que o novo já abriu
    if (canvas !== this.canvas) return;
    const { heavy, again } = this.quedas.nova({ hidden: document.hidden, back: performance.now() - this.back, idle: this.state === 'menu' });
    this.live = false;
    this.job++;
    this.key = null;
    // nada mais é montado nesta: até reabrir, é como se o motor ainda não existisse
    this.drop();
    this.quit();
    this.view?.renderer.dispose();
    this.view = null;
    this.guarda.opening(false);
    if (heavy) this.guarda.ease();
    this.ui.lost(again, heavy);
  }

  /** recria tudo do zero: troca de qualidade ou volta depois de o aparelho derrubar os gráficos. */
  rebuild() {
    this.job++;
    this.live = false;
    this.drop();
    try {
      this.view?.renderer.dispose();
      this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      // contexto já perdido
    }
    this.gl = null;
    this.fresh();
    return this.open();
  }

  resize() {
    const box = this.canvas.parentElement.getBoundingClientRect();
    if (!this.view || box.width < 2 || box.height < 2) return;
    this.view.resize(box.width, box.height, window.devicePixelRatio || 1);
    this.camera.size(box.width / box.height);
  }

  drop() {
    this.fogos?.dispose();
    this.fogos = null;
    this.particles?.dispose();
    this.garage?.dispose();
    this.stage?.dispose();
    this.particles = null;
    this.garage = null;
    this.stage = null;
    this.race = null;
  }

  /** o veículo escolhido, com o modelo e as peças dele. */
  get kind() {
    const { guarda, trial, story } = this;
    if (story) return story.ride;
    return trial ? guarda.ride(undefined, trial) : guarda.ride();
  }

  look() {
    if (this.story?.hero) return this.story.hero;
    const d = { ...this.guarda.data, ...this.trying };
    const { id, model } = this.kind;
    return { ...aparencia(d, id, model), name: d.name.trim() || 'RALI', num: d.num || '0', model };
  }

  /** experimenta no veículo algo do visual, sem guardar. nulo = volta ao que é seu. */
  dress(patch) {
    this.trying = patch;
    this.repaint();
  }

  repaint() {
    this.garage?.repaint(0, this.look());
  }

  /** a pintura e o nome dos três rivais. na história, quem a etapa manda. */
  faces() {
    const cast = this.story?.looks ?? [];
    return RIVAL_PAINTS.map((r, i) => cast[i] ?? { ...r, name: r.name.toUpperCase() });
  }

  /** põe uma etapa da história na pista, ou nulo para voltar à corrida livre. quem troca de percurso junto chama isto antes de `load`. */
  cast(story) {
    if (!story && !this.story) return;
    this.story = story;
    this.trial = null;
    if (!this.live) return;
    if (this.garage.type !== this.kind.id) {
      this.swap();
      return;
    }
    this.faces().forEach((look, i) => this.garage.repaint(i + 1, look));
    this.repaint();
    this.refit();
  }

  /** as cores de quem gravou, já desbotadas, e mais nada: o fantasma é só um aviso. */
  pale({ paint, model } = {}) {
    const look = this.look();
    const own = paint ? cor(paint) : look;
    const fade = (hex) => `#${new THREE.Color(hex).lerp(PALE, 0.55).getHexString()}`;
    return { name: look.name, num: look.num, a: fade(own.a), b: fade(own.b), c: fade(own.c), rim: fade(own.rim), model: model ?? look.model };
  }

  /** põe na pista o fantasma do seu melhor tempo aqui, se houver um e a pessoa quiser. */
  haunt() {
    const { guarda, track, kind } = this;
    const { map, route } = track;
    // no campeonato e na história a disputa é com os rivais: o fantasma fica de fora
    this.ghost = guarda.data.ghost && this.mode !== 'copa' && this.mode !== 'historia' ? Fantasma.open(guarda.ghost(map.id, route.id), track) : null;
    if (!this.ghost) return;
    this.ghost.fit(montar(kind.id, this.ghost.model).spec);
    this.garage.repaint(GHOST, this.pale(this.ghost));
  }

  /** quantos segundos você está atrás do fantasma neste ponto da pista. negativo = na frente. nulo = não há com quem comparar. */
  lead() {
    const { ghost, race } = this;
    return ghost && race.state === 'corrida' && race.clock > 2.5 ? race.clock - ghost.timeAt(race.player.s) : null;
  }

  /** na garagem dá para ver um modelo antes de comprar. nulo = volta para o seu. */
  look3d(id) {
    this.trial = id;
    this.refit();
  }

  /** a garagem já tem o tipo certo: põe na pista o modelo e as peças de agora. */
  refit() {
    if (!this.live || this.garage.type !== this.kind.id || this.race.kind === this.kind) return;
    this.repaint();
    this.seat();
    this.grid();
  }

  /** a ajuda, a câmera e o motor passam a ser os do veículo de agora. */
  seat() {
    const { kind } = this;
    this.helper = new Ajuda(this.track, kind);
    this.camera.kind = kind;
    this.som.setMotor(kind);
  }

  /** monta um percurso aos poucos. devolve uma promessa que vira `true` quando dá para correr. */
  load(mapId, routeId, delay = 0) {
    const key = `${mapId}/${routeId}`;
    // enquanto o motor abre não há onde montar: no fim, `open` monta o percurso que estiver escolhido
    if (key === this.key || !this.view) return this.ready;
    this.key = key;
    this.live = false;
    this.state = 'menu';
    const job = ++this.job;
    this.report(0, 'abrindo o mapa');
    this.ready = this.build(job, mapId, routeId, delay).catch((error) => {
      if (job !== this.job || this.gl.isContextLost()) return false;
      this.key = null;
      this.guarda.opening(false);
      this.ui.failed(error);
      return false;
    });
    return this.ready;
  }

  report(f, text) {
    this.progress = f;
    this.ui.progress(f, text);
  }

  async build(job, mapId, routeId, delay) {
    if (delay) await wait(delay);
    if (job !== this.job) return false;
    const { view, guarda } = this;
    const vez = new Vez(view.renderer, () => job !== this.job);
    const pause = async () => {
      await breathe();
      vez.check();
    };
    let stage = null;
    try {
      guarda.opening(true);
      this.drop();
      await pause();
      const { map, route } = findRoute(mapId, routeId);
      const track = buildTrack(map, route);
      stage = new Stage(view, track);
      this.stage = stage;
      for await (const [f, text] of stage.build(vez)) {
        this.report(0.03 + f * 0.5, text);
        await pause();
      }
      this.track = track;
      this.report(0.54, this.kind.prep);
      await pause();
      this.particles = new Particles(view, map.id, route.sky, { heads: lights(track, view.light.preset) });
      if (view.light.preset.party) this.fogos = new Fogos(view, track, this.particles.scene, stage.city.party);
      this.copilot = new Copiloto(track);
      this.enter(this.fleet());
      this.report(0.58, 'acertando a luz');
      await pause();
      await this.warm(vez);
      // a pessoa pode ter trocado de veículo enquanto o cenário era montado
      while (this.garage.type !== this.kind.id) {
        await this.trade(vez);
        vez.check();
      }
      this.som.setScene({ map: map.id, sky: route.sky });
    } catch (error) {
      if (error !== PAROU) throw error;
      // pediram outro percurso no meio deste, que já pode ter jogado este fora
      if (stage && this.stage === stage) {
        this.stage = null;
        stage.dispose();
      }
      return false;
    }
    this.report(1, 'pronto');
    this.live = true;
    this.refit();
    this.view.first = true;
    this.quiet = 1.2;
    // passou dos primeiros segundos: esta abertura deu certo
    wait(4000).then(() => job === this.job && guarda.opening(false));
    this.ui.live();
    return true;
  }

  /** monta os quatro do veículo escolhido, já pintados. */
  fleet() {
    const { map } = this.track;
    const { view, kind } = this;
    return new Garage(view, map.id, MAPS.indexOf(map), { heads: lights(this.track, view.light.preset), type: kind.id }, [this.look(), ...this.faces(), this.pale()]);
  }

  /** estes quatro passam a ser os da corrida. */
  enter(garage) {
    this.garage?.dispose();
    this.garage = garage;
    this.garage.show(true);
    // o modelo e os rivais podem ter mudado enquanto este era preparado
    this.faces().forEach((look, i) => garage.repaint(i + 1, look));
    this.repaint();
    this.seat();
    this.grid();
  }

  /** prepara o veículo escolhido e troca. o antigo fica na tela até o novo poder aparecer sem engasgar. */
  async trade(vez) {
    const { view } = this;
    const next = this.fleet();
    next.show(false);
    let ok = false;
    try {
      const target = view.post.main;
      await vez.montar(next.group, view.camera, { target, scene: view.main });
      await vez.montar(next.back, view.camera, { target, scene: view.mirrored });
      await vez.montar(next.shade, view.c0.cam, { target, scene: view.casters });
      ok = next.type === this.kind.id;
    } catch (error) {
      if (error !== PAROU) throw error;
    }
    if (ok) this.enter(next);
    else next.dispose();
  }

  /** a pessoa escolheu outro veículo no menu. o percurso continua o mesmo, só a garagem muda. */
  async swap() {
    // ainda montando o percurso: ele mesmo confere o veículo no fim
    if (!this.live) return;
    const { job } = this;
    const turn = ++this.swaps;
    const stale = () => job !== this.job || turn !== this.swaps || this.state !== 'menu';
    await breathe();
    if (stale()) return;
    if (this.garage.type === this.kind.id) this.refit();
    else await this.trade(new Vez(this.view.renderer, stale));
  }

  /** monta os programas antes de mostrar qualquer coisa, para o jogo não engasgar na primeira curva. */
  async warm(vez) {
    const { view } = this;
    view.first = true;
    await view.warm(vez, (f) => this.report(0.58 + 0.38 * f, 'acertando a luz'));
    this.camera.snap();
    // os primeiros quadros inteiros saem na menor nitidez. se a placa der conta deles, vai para a de sempre
    const { scale } = view;
    view.scale = view.reg.min;
    view.apply();
    let ms = 0;
    for (let i = 0; i < 2; i++) {
      this.draw(1 / 60, 0);
      ms = await vez.folga();
    }
    if (ms > SLOW) return;
    view.scale = scale;
    view.apply();
    this.draw(1 / 60, 0);
    await vez.folga();
  }

  /** carros parados na largada. `solo` = treino: só o seu. */
  grid(solo = false, { level } = this.guarda.data) {
    const { colliders, decor } = this.stage.world;
    const field = this.story?.field ?? null;
    this.race = new Race(this.track, { level, colliders, kind: this.kind, solo: field ? !field.length : solo, crowd: decor.people, field });
    this.ghost = null;
    this.desastre = null;
    for (let i = 0; i < 150; i++) this.settle();
    this.stage.flora.restore();
    this.stage.props.reset();
    this.stage.fiscal.reset(this.race.player.s);
    this.particles.clear();
    this.view.trails.clear();
    this.copilot.reset();
    this.acc = 0;
    this.hits.clear();
    const [d0] = DIRT[this.track.map.id];
    this.dirt = [d0, d0 + 0.05, d0, d0 + 0.08];
    this.remember();
    this.blend(1);
  }

  /** assenta a suspensão sem contar tempo de corrida. */
  settle() {
    for (const c of this.race.cars) {
      c.input.throttle = 0;
      c.vx = 0;
      c.vz = 0;
      c.yawRate = 0;
      c.step(STEP);
    }
  }

  // ------------------------------------------------------------------ comandos

  /**
   * `mode` = corrida, treino, copa (a próxima etapa do campeonato deste mapa) ou historia (a etapa posta por `cast`).
   * `intro` = com a apresentação antes da contagem.
   */
  start(mode = this.mode, intro = false) {
    this.mode = mode;
    if (mode !== 'historia') this.cast(null);
    const { story } = this;
    // largou antes de o veículo novo ficar pronto: troca na hora
    this.trial = null;
    if (this.garage.type !== this.kind.id) this.enter(this.fleet());
    else this.refit();
    this.fx.set(this.fx.on);
    this.film = null;
    // a dificuldade do campeonato é a de quando ele começou
    this.grid(mode === 'treino', mode === 'copa' ? this.copa.of(this.track.map.id).now : undefined);
    this.haunt();
    this.tape = story ? null : new Gravacao();
    if (story?.from) this.roll(story);
    this.missao = story?.goal ? new Missao(story.goal) : null;
    this.radio = story ? new Radio(story.event, this.race, this.missao) : null;
    this.trofeus.begin(this.race);
    this.manobras = new Manobras(this.race);
    this.camera.snap();
    this.state = 'corrida';
    this.shown = false;
    // quem larga já andando não tem apresentação nem contagem
    if (story?.from) intro = false;
    this.entrada = intro ? new Entrada(this.race) : null;
    this.controles.enable(!intro);
    if (intro) this.remember();
    this.ui.scene(this.entrada?.take ?? null);
    this.som.play(true);
    this.quiet = 1;
  }

  /** a etapa começa no meio da pista, com o veículo embalado. */
  roll({ from, event }) {
    const { race } = this;
    race.roll(from, 30);
    if (event.kind === 'prologo') {
      // a árvore do acidente espera o carro chegar mais perto, e ninguém assiste dali
      for (const h of race.moving) if (Math.abs(h.s - CENA.bate) < 6) h.late = 0.74;
      this.stage.props.clear(this.track.toWorld(CENA.bate, 0, {}), 70);
    }
    for (let i = 0; i < 12; i++) race.step(STEP);
    race.drain();
    this.remember();
    this.blend(1);
  }

  /** os veículos chegam ao lugar deles enquanto a câmera passa de uma tomada para outra. */
  arrive(dt) {
    const { entrada } = this;
    const { i } = entrada;
    this.acc += dt;
    while (this.acc >= STEP && !entrada.done) {
      this.remember();
      entrada.step(STEP);
      this.acc -= STEP;
    }
    this.blend(this.acc / STEP, dt);
    this.shape[GHOST] = null;
    this.race.drain();
    if (entrada.done || this.controles.tapped()) return this.skip();
    if (entrada.i !== i) this.ui.scene(entrada.take);
    return undefined;
  }

  /** acaba a apresentação, ou pula o que falta dela: todo mundo no lugar e começa a contagem. no acidente, vai direto para o escuro. */
  skip() {
    const { race, entrada, desastre } = this;
    if (desastre && this.state === 'corrida' && desastre.real > 1) desastre.done = true;
    if (!entrada) return;
    this.entrada = null;
    entrada.park();
    for (let i = 0; i < 90; i++) this.settle();
    race.drain();
    race.state = 'largada';
    race.clock = -COUNTDOWN;
    this.acc = 0;
    this.remember();
    this.blend(1);
    this.camera.snap();
    this.quiet = 1;
    this.controles.enable(this.state === 'corrida');
    this.ui.scene(null);
  }

  pause() {
    if (this.state !== 'corrida') return false;
    this.state = 'pausa';
    this.controles.enable(false);
    this.som.play(false);
    this.camera.turn = undefined;
    this.keep();
    this.trofeus.save();
    return true;
  }

  /** anota a nitidez que o aparelho aguentou, para a próxima corrida já largar lisa. */
  keep() {
    const { view, guarda } = this;
    if (view.locked) return;
    guarda.set({ sharp: { ...guarda.data.sharp, [view.level]: Math.round(view.scale * 1000) / 1000 } });
  }

  resume() {
    if (this.state !== 'pausa') return;
    this.state = 'corrida';
    this.controles.enable(!this.entrada && !this.desastre);
    this.ui.scene(this.entrada?.take ?? (this.desastre ? { id: 'acidente' } : null));
    this.som.play(true);
    this.camera.snap();
    this.acc = 0;
  }

  quit() {
    this.state = 'menu';
    this.film = null;
    this.entrada = null;
    this.desastre = null;
    this.missao = null;
    this.ui.scene(null);
    this.controles.enable(false);
    this.som.play(false);
    if (this.race) {
      this.grid();
      this.camera.snap();
    }
  }

  /** filme das 12 técnicas: o piloto automático dirige e a câmera faz os planos do vídeo. */
  show() {
    this.trial = null;
    if (this.garage.type !== this.kind.id) this.enter(this.fleet());
    else {
      this.refit();
      this.grid();
    }
    const { race, track } = this;
    this.entrada = null;
    this.pace = dirigir(race);
    this.scenes = roteiro(track, this.view.light.sun, this.stage.world, this.pace);
    this.filmKey = null;
    this.lugar = 0;
    this.film = new Filme(this.fx, track.map.id, this.kind);
    this.state = 'filme';
    this.controles.enable(false);
    this.som.play(true);
    this.camera.snap();
    this.quiet = 1;
  }

  /** corta o filme para outro trecho, já com os carros embalados, a neve no ar e as marcas no chão. */
  cutTo(scene) {
    const { race, particles, view } = this;
    formar(race, this.pace, scene);
    particles.clear();
    view.trails.clear();
    const eye = { position: new THREE.Vector3() };
    for (let k = 1; k <= EMBALO / STEP; k++) {
      segurar(race, scene.lugar);
      race.step(STEP);
      if (k % 3) continue;
      const me = race.player;
      particles.update(STEP * 3, race.cars, { position: eye.position.set(me.x, me.y + 1, me.z) });
      view.trails.update(race.cars, me.x + Math.sin(me.yaw) * 11, me.z + Math.cos(me.yaw) * 11);
    }
    particles.last = null;
    race.drain();
    race.player.landing = 0;
    this.lugar = scene.lugar;
    this.remember();
    this.blend(1);
    this.camera.snap();
  }

  leaveFilm() {
    this.film = null;
    this.fx.set(new Array(12).fill(true));
    this.quit();
  }

  action(name) {
    if (this.state !== 'corrida' || this.entrada || this.desastre) return;
    if (name === 'camera') {
      const modes = ['perto', 'longe', 'capo'];
      const next = modes[(modes.indexOf(this.guarda.data.camera) + 1) % 3];
      this.guarda.set({ camera: next });
      this.camera.snap();
      this.ui.message({ perto: 'câmera de perto', longe: 'câmera de longe', capo: `câmera no ${this.kind.hood}` }[next]);
    } else if (name === 'volta') {
      if (this.race.state === 'corrida' && this.race.safe <= 0) this.race.reset(true);
    }
  }

  /** de onde sai a onda das técnicas. */
  origin() {
    const c = this.poses[0];
    return { x: c.x, y: c.y + 0.4, z: c.z };
  }

  toggle(i) {
    this.fx.toggle(i, this.origin());
    this.som.wave();
  }

  all(on) {
    this.fx.wave(new Array(12).fill(on), this.origin());
    this.som.wave();
  }

  // ------------------------------------------------------------------ física

  /** guarda onde tudo estava antes do passo, para desenhar entre um passo e outro. */
  remember() {
    this.race.cars.forEach((c, i) => {
      const o = this.old[i];
      o.x = c.x;
      o.y = c.y;
      o.z = c.z;
      o.yaw = c.yaw;
      o.pitch = c.pitch;
      o.roll = c.roll;
      o.lift = c.lift;
      o.tilt = c.tilt;
      o.trick = c.trick;
      c.wheels.forEach((w, k) => {
        const q = o.wheels[k];
        q.x = w.x;
        q.y = w.y;
        q.z = w.z;
        q.angle = w.angle;
      });
    });
  }

  /** `a` = quanto do próximo passo já passou, `dt` = tempo deste quadro. */
  blend(a, dt = 0) {
    this.race.cars.forEach((c, i) => {
      const o = this.old[i];
      const p = this.poses[i];
      const jump = Math.abs(c.x - o.x) + Math.abs(c.z - o.z) > 4;
      const k = jump ? 1 : a;
      p.x = lerp(o.x, c.x, k);
      p.y = lerp(o.y, c.y, k);
      p.z = lerp(o.z, c.z, k);
      p.yaw = jump ? c.yaw : o.yaw + wrapAngle(c.yaw - o.yaw) * k;
      p.pitch = lerp(o.pitch, c.pitch, k);
      p.roll = lerp(o.roll, c.roll, k);
      p.steer = c.wheelSteer ?? 0;
      p.brake = c.input.brake > 0.1 || this.race.state === 'largada';
      p.dirt = this.dirt[i];
      p.vx = c.vx;
      p.vz = c.vz;
      p.speed = c.speed;
      p.s = c.s;
      p.gLong = c.gLong;
      p.gLat = c.gLat;
      p.contact = c.contact;
      p.airTime = c.airTime;
      p.yawRate = c.yawRate;
      p.fallen = c.fallen;
      p.lift = lerp(o.lift, c.lift, k);
      p.tilt = lerp(o.tilt, c.tilt, k);
      p.tiltSide = c.tiltSide;
      p.trick = lerp(o.trick, c.trick, k);
      p.twist = c.twist;
      p.burn = c.burn;
      p.solid = c.solid;
      const rear = c.axles[1];
      p.off = (rear[0].surf.off + rear[rear.length - 1].surf.off) * 0.5;
      c.wheels.forEach((w, n) => {
        const q = o.wheels[n];
        const r = p.wheels[n];
        r.x = lerp(q.x, w.x, k);
        r.y = lerp(q.y, w.y, k);
        r.z = lerp(q.z, w.z, k);
        r.angle = lerp(q.angle, w.angle, k);
        r.spin = w.spin;
      });
    });
    const { cars, player, clock } = this.race;
    this.shape[0] = acrobacia(this.poses[0], player.spec, this.stunt);
    for (let i = 1; i < GHOST; i++) this.shape[i] = cars[i] ? this.poses[i] : null;
    // o jogador aparece um pedaço de passo atrás da física, e o fantasma tem de aparecer no mesmo instante
    this.shape[GHOST] = this.ghost?.pose(clock - STEP * (1 - a), dt) ?? null;
  }

  advance(dt) {
    const { race, guarda, controles, helper } = this;
    const me = race.player;
    const user = controles.update(dt);
    const { wheel, slide, feet } = NIVEIS[guarda.data.help];
    // o piloto automático, no filme e depois da chegada, conta sempre com a ajuda inteira
    me.help = race.auto ? AJUDAS.completa : AJUDAS[guarda.data.help];
    this.acc += dt;
    while (this.acc >= STEP) {
      this.remember();
      if (!race.auto) {
        const { gas, brake } = helper.pedals(me, user.throttle, user.brake, feet);
        me.input.steer = helper.steer(me, user.steer, user.hand ? slide : wheel);
        me.input.throttle = gas;
        me.input.brake = brake;
        me.input.hand = user.hand;
        me.input.trick = user.trick;
        me.input.nitro = user.nitro;
      }
      race.step(STEP);
      if (race.state === 'corrida') this.tape?.step(me);
      this.acc -= STEP;
    }
    // a troca de marcha fica anotada até as partículas usarem: aqui só toca uma vez
    if (me.shifted && !this.shifted) this.som.shift(me.shifted > 0);
    this.shifted = me.shifted;
    this.blend(this.acc / STEP, dt);
    race.cars.forEach((c, i) => {
      const [, top] = DIRT[this.track.map.id];
      const wet = c.axles[1][0].surf.kind === 'agua' && c.speed > 5;
      this.dirt[i] = wet ? damp(this.dirt[i], 0.2, 0.5, dt) : Math.min(top, this.dirt[i] + dt * Math.abs(c.speed) * (0.00022 + this.poses[i].off * 0.0011));
    });
    for (const e of race.drain()) {
      if (this.state === 'corrida') {
        this.trofeus.happen(e);
        this.manobras.happen(e);
        this.missao?.happen(e, race);
      }
      this.happen(e);
    }
    for (const c of race.cars) this.scrape(c, dt);
    if (me.landing > 0) {
      const v = me.landing;
      me.landing = 0;
      if (v > 0.12) {
        this.som.land(v);
        this.camera.bump(v * 0.55);
        for (const w of me.wheels) this.particles.burst(w.x, w.y, w.z, 2 + v * 5, me.vx, me.vz, w.surf.kind === 'agua' ? P.AGUA : P.CHAO);
      }
    }
  }

  /** moto escorregando deitada: vai raspando o chão até parar. */
  scrape(c, dt) {
    const v = Math.hypot(c.vx, c.vz);
    if (c.fallen <= 0 || v < 2.5) return;
    c.dust = (c.dust ?? 0) - dt;
    if (c.dust > 0) return;
    c.dust = 0.07;
    this.particles.burst(c.x, c.y + 0.12, c.z, 0.8 + v * 0.09, c.vx * 0.7, c.vz * 0.7, P.CHAO);
  }

  /** transforma o que aconteceu na corrida em som, partícula, tremor e aviso. */
  happen(e) {
    const { race, som, particles, camera, stage } = this;
    const me = race.player;
    const dist = (p) => Math.hypot(p.x - me.x, p.z - me.z);
    const h = e.hazard;
    if (e.type === 'conta') {
      som.beep(e.n);
      this.ui.count(e.n);
    } else if (e.type === 'bate') {
      const { car, power, what } = e;
      const far = dist(e);
      const mine = car === me || e.other === me;
      if (far > 90) return;
      const y = this.track.heightAt(e.x, e.z, car.s);
      if (what === 'muda') {
        stage.flora.remove(e.tree.tree);
        particles.burst(e.x, y + 0.5, e.z, 5, car.vx, car.vz, P.CHAO);
        som.twig(far);
        if (mine) camera.bump(0.12);
        return;
      }
      // a mesma encostada gera vários avisos seguidos: só o primeiro faz barulho
      const id = `${car.id}/${what}/${e.other?.id ?? ''}`;
      const last = this.hits.get(id) ?? -9;
      if (this.time - last < 0.16) return;
      this.hits.set(id, this.time);
      // lata contra lata solta faísca
      const tin = what === 'transito' || (what === 'carro' && !car.spec.half);
      particles.burst(e.x, y + (tin ? 0.5 : 0.15), e.z, power, car.vx, car.vz, tin ? P.FAISCA : P.CHAO);
      if (what === 'arvore' && this.track.map.id === 'serra') particles.burst(e.x, y + 3.2, e.z, 7, 0, 0, P.CHAO);
      som.hit(power, what === 'transito' ? 'carro' : what, far);
      if (what === 'transito' && power > 2) setTimeout(() => this.state === 'corrida' && som.honk(e.other.type.long > 7, far), 350);
      if (mine) camera.bump(clamp(power / 15, 0.06, 0.85));
    } else if (e.type === 'publico') {
      const far = dist(e);
      if (far > 90) return;
      particles.burst(e.x, this.track.heightAt(e.x, e.z, e.car.s) + 0.1, e.z, 3, e.car.vx * 0.5, e.car.vz * 0.5, P.CHAO);
      som.scare(far);
      if (e.car === me) camera.bump(0.16);
    } else if (e.type === 'tombo') {
      const { car, power } = e;
      const far = dist(e);
      if (far > 90) return;
      particles.burst(e.x, this.track.heightAt(e.x, e.z, car.s) + 0.3, e.z, 4 + power * 0.5, car.vx, car.vz, P.CHAO);
      som.tumble(clamp(power / 18, 0.4, 1), far);
      if (car === me) {
        camera.bump(0.7);
        this.ui.message('opa, foi ao chão. já levanta');
      }
    } else if (e.type === 'estala') {
      som.creak(dist(h.root));
    } else if (e.type === 'tombou') {
      particles.thud(h.root, h.tip);
      const far = dist(h.tip);
      som.thud(far);
      camera.bump(clamp(1 - far / 80, 0, 0.6));
    } else if (e.type === 'rola') {
      som.rumble(dist(h.from));
    } else if (e.type === 'volta') {
      camera.snap();
      this.ui.message('de volta à pista');
    } else if (e.type === 'chegada') {
      this.finish(e);
    }
  }

  /** um quadro da etapa da história: mede a meta, passa o rádio e, no prólogo, entrega o volante para a cena do acidente. */
  tell(dt) {
    const { race, missao, manobras, story, radio } = this;
    missao?.step(race, manobras, dt);
    const line = radio.step(dt);
    if (line) this.ui.radio(line);
    if (story.event.kind === 'prologo') {
      if (race.player.s > CENA.bate - 46) this.wreck();
    } else if (missao.state !== 'vale' && race.state === 'corrida') {
      // cumpriu a meta, ou perdeu ela de vez, antes da linha
      race.stop();
      this.settleStory();
    }
  }

  /** fim da etapa: a história anda e paga o que tem de pagar. não mexe nos tempos, nas taças nem no fantasma da corrida livre. */
  settleStory() {
    const { missao, manobras, race, story, caixa, trofeus, historia } = this;
    const points = manobras.finish();
    this.tricks();
    missao.finish(race, points);
    this.controles.enable(false);
    this.keep();
    this.ending = 0;
    this.camera.turn = undefined;
    const won = missao.state === 'feita';
    const reward = historia.settle(story.event, won);
    const tricks = troco(points);
    caixa.ganhar(tricks);
    trofeus.points(points, race.solo);
    const news = trofeus.finish({});
    const { map, route } = this.track;
    const pay = { prize: reward?.prize ?? 0, gift: reward?.gift ?? 0, tricks, points, medals: news.length * POR_CONQUISTA };
    this.som.finish(won);
    this.result = { mode: 'historia', story, won, why: missao.why, reward, time: race.clock, position: race.position(), map, route, kind: this.kind, news, pay, rows: race.solo ? [] : this.table() };
    this.ui.finish(this.result);
  }

  /** a cena do acidente assume: daqui em diante ninguém mais guia. */
  wreck() {
    this.manobras.finish();
    this.manobras.take();
    this.trofeus.save();
    this.desastre = new Acidente(this.race);
    this.controles.enable(false);
    this.inside = false;
    this.ui.scene({ id: 'acidente' });
    this.smoke = 0;
  }

  /** um quadro do acidente. devolve quantos segundos a cena andou, que em câmera lenta são menos que `dt`. */
  crash(dt) {
    const { desastre, race, som, camera, particles } = this;
    const live = desastre.step(dt);
    this.time += live - dt;
    race.moveHazards(live, desastre.tree);
    this.remember();
    this.blend(1, live);
    for (const e of race.drain()) this.happen(e);
    for (const e of desastre.drain()) {
      if (e.type === 'pancada') {
        const y = this.track.heightAt(e.x, e.z, race.player.s);
        particles.burst(e.x, y + 0.7, e.z, 11, race.player.vx * 0.5, race.player.vz * 0.5, P.LASCA);
        particles.burst(e.x, y + 0.3, e.z, 9, race.player.vx * 0.4, race.player.vz * 0.4, P.CHAO);
        som.hit(16, 'arvore');
        som.tumble(1);
        som.thunder(0.05);
        this.glow = 1;
        camera.bump(1);
        this.dirt[0] = 0.8;
      } else if (e.type === 'chao') {
        const k = clamp(e.power / 8, 0.25, 1);
        particles.burst(e.x, e.y + 0.1, e.z, 4 + k * 8, e.v[0] * 0.6, e.v[2] * 0.6, P.CHAO);
        if (k > 0.4) particles.burst(e.x, e.y + 0.2, e.z, 3 + k * 4, e.v[0] * 0.5, e.v[2] * 0.5, P.FAISCA);
        som.tumble(k);
        camera.bump(k * 0.7);
        this.dirt[0] = Math.min(1, this.dirt[0] + 0.05);
      } else if (e.type === 'tomada' && e.id === 'silencio') {
        // o motor apagou: fica a chuva, um apito no ouvido e o coração
        som.play(false);
        som.faint();
      }
    }
    // vapor do motor virado
    if (desastre.bloco && live > 0) {
      this.smoke += live * (desastre.i === 4 ? 9 : 3);
      const c = race.player;
      for (; this.smoke > 1; this.smoke--) {
        const p = this.garage.point(this.poses[0], [(Math.random() - 0.5) * 0.7, 0.7, 1.3]);
        particles.puff(p.x, p.y, p.z, c.vx * 0.2, 0.7 + Math.random() * 0.9, c.vz * 0.2, 0.18, 1.1 + Math.random(), 1.8 + Math.random() * 1.6, 0.4, P.FUMACA, 1.2, -0.6);
      }
    }
    // um relâmpago mostra o estrago
    if (desastre.rest > 1.4 && !desastre.shown) {
      desastre.shown = true;
      this.glow = 1;
      som.thunder(0.7);
    }
    this.ui.dark(desastre.done ? 1 : desastre.dark);
    if (desastre.done && !desastre.told) {
      desastre.told = true;
      this.ui.wrecked();
    }
    return live;
  }

  finish({ position, time }) {
    if (this.story) {
      this.settleStory();
      return;
    }
    const { map, route } = this.track;
    const { kind, manobras, race, guarda } = this;
    const { solo } = race;
    const points = manobras.finish();
    this.tricks();
    this.controles.enable(false);
    this.keep();
    this.ending = 0;
    this.camera.turn = undefined;
    const beat = !!this.ghost && time < this.ghost.time;
    const alone = !guarda.ghost(map.id, route.id);
    const born = guarda.haunt(map.id, route.id, this.tape.close(race.player, time, { model: kind.model, paint: guarda.data.paint })) && alone;
    this.tape = null;
    const mark = guarda.record(map.id, route.id, time, solo ? null : position);
    this.som.finish(solo ? mark.record : position === 1);
    const rows = solo ? [] : this.table();
    // a etapa vale com a ordem deste instante, e a última já dá o prêmio do campeonato
    const stage = this.mode === 'copa' ? this.copa.score(map.id, rows.map((r) => r.i)) : null;
    if (stage) this.caixa.ganhar(stage.prize);
    this.trofeus.points(points, solo);
    const news = this.trofeus.finish({ position, beat, ...mark });
    // o das conquistas já caiu na conta na hora de cada uma
    const pay = { prize: solo ? 0 : premio(position, LEVELS.indexOf(race.level)), tricks: troco(points, solo), points, medals: news.length * POR_CONQUISTA };
    this.caixa.ganhar(pay.prize + pay.tricks);
    this.result = { mode: this.mode, position, time, ...mark, born, map, route, kind, news, pay, rows, stage };
    this.ui.finish(this.result);
  }

  /** conta para a página e para as conquistas o que saiu de manobra. */
  tricks() {
    for (const e of this.manobras.take()) {
      this.trofeus.trick(e);
      this.ui.trick(e);
    }
  }

  /** classificação com o tempo de quem já chegou e a previsão de quem ainda está na pista. */
  table() {
    const { race, track } = this;
    const me = this.look();
    const cast = this.faces();
    return race.cars.map((c, i) => {
      const done = race.done[i];
      const left = Math.max(0, track.finishS - c.s);
      return {
        i, me: i === 0, name: (i === 0 ? me : cast[i - 1]).name.toLowerCase(), num: i === 0 ? me.num : cast[i - 1].num,
        color: i === 0 ? me.a : cast[i - 1].a, time: done ?? race.clock + left / clamp(c.speed, 20, 38), running: done === null,
      };
    }).sort((a, b) => a.time - b.time);
  }

  // ------------------------------------------------------------------ quadro

  /** altura do espelho d'água ou de gelo mais perto, ou null quando não há nenhum à vista. */
  mirror() {
    const s = this.race.player.s;
    for (const z of this.track.zones) if (s > z.s0 - (z.kind === 'lago' ? 210 : 120) && s < z.s1 + 25) return z.level;
    return null;
  }

  tick(now) {
    requestAnimationFrame(this.tick);
    const gap = now - this.last;
    this.last = now;
    if (!this.live || document.hidden) return;
    this.carry += gap;
    // menu parado há um tempo: metade dos quadros basta e poupa bateria
    const calm = this.state === 'menu' || this.state === 'pausa' || (this.state === 'fim' && this.shown);
    if (!this.compasso.call(gap, calm && now - this.touched > 15000 ? 2 : 1)) return;
    const ms = this.carry;
    this.carry = 0;
    const dt = clamp(ms / 1000, 0.001, 0.1);
    this.time += dt;
    this.step(dt, ms);
  }

  step(dt, ms) {
    const { race, camera, state } = this;
    const moving = state === 'corrida' || state === 'fim' || state === 'filme';
    let live = moving || state === 'menu' ? dt : 0;
    if (this.desastre && moving) {
      live = this.crash(dt);
      // o acidente acabou, e a história já saiu desta corrida
      if (!this.desastre) return;
    } else if (this.entrada && moving) this.arrive(dt);
    else if (moving) this.advance(dt);
    this.fx.update(dt);
    let film = null;
    if (state === 'filme') {
      if (this.lugar) segurar(this.race, this.lugar);
      film = this.film.update(dt, this.origin());
      if (film.key !== this.filmKey && this.scenes[film.key]) this.cutTo(this.scenes[film.key]);
    }

    this.place(dt, film);
    this.draw(dt, live);
    this.listen(dt);
    if (state === 'corrida' && !this.entrada && !this.desastre) {
      this.trofeus.step(this.guarda.data.camera, this.guarda.data.help);
      this.manobras.bonus = NIVEIS[this.guarda.data.help].bonus;
      this.manobras.step(dt);
      this.tricks();
      if (this.story && race.state !== 'chegada') this.tell(dt);
      this.ui.frame(this, dt);
    }
    if (film) {
      this.ui.film(this, film, film.pin ? this.spot(film.pin) : null, dt);
      if (film.done) {
        this.trofeus.give('filme');
        this.leaveFilm();
        this.ui.filmEnd();
      }
    }
    for (const c of this.trofeus.take()) this.ui.award(c);
    if (race.state === 'chegada' && state === 'corrida') {
      this.ending += dt;
      if (this.ending > 2.6) {
        this.state = 'fim';
        this.shown = true;
        this.ui.results(this.result, this.mode === 'corrida' ? this.table() : this.result.rows);
      }
    } else if (state === 'fim') {
      this.again = (this.again ?? 0) - dt;
      if (this.again <= 0) {
        this.again = 0.5;
        if (this.mode === 'corrida') this.ui.table(this.table());
      }
    }
    // os primeiros quadros depois de carregar são lentos em qualquer aparelho: não contam para a qualidade
    if (this.quiet > 0) this.quiet -= dt;
    else if (state === 'corrida' || state === 'filme') this.view.adapt(ms, this.compasso.beat * this.compasso.stride);
    // o aparelho só entrega 30 mesmo com folga: não é peso do jogo, e a pessoa pode resolver
    if (this.view.capped && !this.warned && state === 'corrida' && race.state === 'corrida') {
      this.warned = true;
      this.ui.message('o aparelho está segurando em 30 quadros. pode ser o modo pouca energia', true);
    }
    // já baixou a resolução e os efeitos e ainda engasga: só trocando a qualidade
    if (this.view.spent && !this.told && state === 'corrida' && this.guarda.data.quality !== 'leve') {
      this.told = true;
      this.ui.message('travando? use a qualidade leve nos ajustes', true);
    }
    camera.end(dt);
  }

  place(dt, film) {
    const { camera, race, track, state, guarda } = this;
    const me = this.poses[0];
    const before = this.inside;
    this.inside = false;
    camera.mode = guarda.data.camera;
    if (state === 'menu') {
      const look = OLHAR[this.scene];
      const side = this.scene === 'inicio' || this.scene === 'conversa' ? track.route.view ?? 1 : 1;
      camera.orbit(dt, me, track, side < 0 ? { ...look, angle: -look.angle } : look);
    } else if (state === 'pausa') {
      camera.orbit(dt, me, track, { angle: 2.72, sway: 0.3, height: 1.2, size: 0.72, aim: 0.6, rate: 0.2 });
    } else if (state === 'fim' || (state === 'corrida' && race.state === 'chegada' && this.ending > 0.7)) {
      camera.orbit(dt, me, track, { angle: 2.7, sway: 0.5, height: 1.2, size: 0.72, aim: 0.65, rate: 0.2 });
    } else if (this.desastre) {
      this.desastre.film(camera, me);
    } else if (this.entrada) {
      this.entrada.film(camera, dt, me);
    } else if (film?.shot) {
      camera.shot(dt, me, track, film.shot, film.k);
    } else {
      // quem cai da moto é visto de fora até levantar
      this.inside = camera.mode === 'capo' && !film && race.state !== 'largada' && !(me.fallen > 0);
      if (this.inside !== before) camera.snap();
      const eye = this.garage.cars[0].rig?.eye;
      const [shown] = this.shape;
      // só a moto tem os olhos do piloto. no carro e na caminhonete a câmera vai presa no capô
      if (this.inside) camera.hood(dt, me, eye, eye && shown !== me ? this.garage.point(shown, [-eye.x, eye.y, eye.z]) : null);
      else camera.chase(dt, me, track, film ? null : race);
    }
    this.filmKey = film ? film.key : null;
  }

  /** ponto do mundo (relativo ao carro) em pixels da tela, para a linha das técnicas. */
  spot(pin) {
    const [r, h, f] = pin;
    const c = this.poses[0];
    const s = Math.sin(c.yaw);
    const k = Math.cos(c.yaw);
    // no veículo, o ponto deita e empina com ele; fora dele, fica rente ao chão
    const own = h > 0 && Math.abs(r) < 1.3 && Math.abs(f) < 3;
    const p = own ? this.garage.point(c, pin) : new THREE.Vector3(c.x - k * r + s * f, 0, c.z + s * r + k * f);
    const ground = this.track.heightAt(p.x, p.z, c.s + f);
    p.y = own ? Math.max(p.y, ground) : h === 0 ? ground : Math.max(c.y + h, ground);
    p.project(this.view.camera);
    if (p.z > 1) return null;
    const [w, t] = this.view.css;
    return { x: (p.x * 0.5 + 0.5) * w, y: (0.5 - p.y * 0.5) * t };
  }

  draw(dt, live) {
    const { view, race, stage, garage, particles, poses } = this;
    const me = poses[0];
    const { safe } = race;
    const ghost = safe > 0 && this.state === 'corrida' ? 0.25 + 0.3 * (0.5 + 0.5 * Math.sin(this.time * 24)) : 0;
    // parado de frente para a câmera, o farol cheio esconderia o carro: na largada ele acende quando ela passa para trás
    const ready = this.entrada ? 0.16 : race.state === 'largada' ? lerp(0.1, 1, smooth(-2.5, -1.3, race.clock)) : 1;
    const lamps = this.state === 'filme' ? 1 : this.state === 'corrida' ? this.desastre?.lamp ?? ready : 0.1;
    // no menu a câmera olha para trás, com o grid às costas dela: ali rival só serviria para tapar o seu veículo
    const alone = this.state === 'menu' && Math.cos(this.camera.turn - me.yaw) < -0.55;
    garage.update(alone ? [this.shape[0]] : this.shape, Math.max(dt, 0.001), { lamps, ghost, inside: this.inside, close: this.state !== 'corrida' || !!this.desastre });
    // quem escolhe o que aparece precisa da câmera deste quadro, não da do anterior
    view.camera.updateMatrixWorld();
    const down = stage.update(view.camera, race, live, this.entrada?.take.id);
    for (const k of down) {
      particles.burst(k.x, k.y + 0.5, k.z, 4, race.player.vx * 0.6, race.player.vz * 0.6, P.LASCA);
      const far = Math.hypot(k.x - me.x, k.z - me.z);
      this.som.twig(far);
      if (far < 3.2 && this.state === 'corrida') this.trofeus.add('placas');
    }
    if (live > 0) particles.update(live, alone ? [race.player] : race.cars, view.camera, race.moving);
    this.storm(live);
    this.gale(live);
    if (this.fogos && live > 0) for (const far of this.fogos.update(view.camera)) this.som.rocket(far);
    this.focus.set(me.x, me.y, me.z);
    this.ahead.set(Math.sin(me.yaw), 0, Math.cos(me.yaw));
    // corte de câmera não é movimento: sem isso o quadro seguinte sairia todo borrado
    if (this.camera.cut) view.first = true;
    view.render({ cars: race.cars, focus: this.focus, ahead: this.ahead, mirror: this.mirror(), dt, time: this.time });
  }

  /** relâmpagos do temporal. */
  storm(dt) {
    const { view } = this;
    if (this.track.route.sky !== 'temporal' || dt <= 0) {
      view.flash.value = 0;
      return;
    }
    this.bolt -= dt;
    if (this.bolt <= 0) {
      this.bolt = 5 + Math.random() * 9;
      this.glow = 1;
      if (this.som.on) this.som.thunder(0.5 + Math.random() * 1.6);
    }
    this.glow = damp(this.glow ?? 0, 0, 4.2, dt);
    const flicker = 0.6 + 0.4 * Math.sin(this.time * 71) * Math.sin(this.time * 37);
    view.flash.value = this.glow > 0.02 ? this.glow * flicker : 0;
  }

  /** rajadas da nevasca e do vento de areia: a pista some por uns segundos e volta. */
  gale(dt) {
    const { gale, fog } = this.view.light.preset;
    if (!gale || dt <= 0) return;
    const t = this.time;
    const k = 0.5 + 0.34 * Math.sin(t * 0.71) + 0.22 * Math.sin(t * 1.63 + 1.7);
    this.view.G.uFog2.value.x = fog[3] * lerp(GUST[0], GUST[1], clamp(k, 0, 1) ** 1.5);
  }

  listen(dt) {
    const { race, som, poses, view } = this;
    const me = race.player;
    const cam = view.camera;
    const right = this.right.set(1, 0, 0).applyQuaternion(cam.quaternion);
    let slide = 0;
    let kind = 'pista';
    for (const w of me.wheels) {
      slide = Math.max(slide, w.slide);
      if (w.surf.kind !== 'pista' && w.surf.kind !== 'fora') kind = w.surf.kind;
    }
    if (kind === 'agua' && this.wasKind !== 'agua' && me.speed > 8) som.splash(clamp(me.speed / 30, 0.2, 1));
    this.wasKind = kind;
    this.others.forEach((o, i) => {
      const c = race.cars[i + 1];
      if (!c) {
        Object.assign(o, SILENCE);
        return;
      }
      const dx = c.x - cam.position.x;
      const dz = c.z - cam.position.z;
      o.dist = Math.max(1, Math.hypot(dx, dz));
      o.side = (dx * right.x + dz * right.z) / o.dist;
      o.rpm = c.rpm;
      o.throttle = c.throttle;
      o.doppler = doppler(-((c.vx - me.vx) * dx + (c.vz - me.vz) * dz) / o.dist);
    });
    // quem está na rua buzina quando a corrida passa colada
    for (const c of race.traffic?.cars ?? []) {
      if (c.honk > (c.heard ?? 0) && this.state === 'corrida' && Math.random() < 0.4) {
        const dx = c.x - cam.position.x;
        const dz = c.z - cam.position.z;
        const far = Math.hypot(dx, dz);
        som.honk(c.type.long > 7, far, (dx * right.x + dz * right.z) / Math.max(far, 1));
      }
      c.heard = c.honk;
    }
    som.update(dt, {
      rpm: me.rpm, throttle: me.throttle, boost: me.boost, turbo: me.spec.turbo ?? 0, burn: me.burn, speed: Math.hypot(me.vx, me.vz), slide, off: poses[0].off ?? 0, kind, air: me.airTime > 0.05,
      rivals: this.others, ...this.desastre?.noise,
    });
  }
}

