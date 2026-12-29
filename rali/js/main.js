/** liga tudo: página, menu, painel, controles, som e o jogo. */
import { Caixa } from './caixa.js';
import { Campeonato } from './campeonato.js';
import { Controles } from './controles.js';
import { Conversa } from './conversa.js';
import { Cronica } from './cronica.js';
import { Guarda } from './guarda.js';
import { Historia } from './historia.js';
import { liberou } from './gfx/placa.js';
import { Jogo } from './jogo.js';
import { Menu } from './menu.js';
import { frase } from './missao.js';
import { Painel } from './painel.js';
import { modelo } from './modelos.js';
import { rivalDe } from './rivais.js';
import { findRoute } from './routes.js';
import { navegador, resumo, socorro } from './socorro.js';
import { Som } from './som.js';
import { VEICULOS } from './veiculos.js';

const $ = (id) => document.getElementById(id);
const { body } = document;
const page = document.documentElement;
/** páginas em que enter, sem nada escolhido, aperta o botão grande. a garagem fica de fora: lá ele gasta dinheiro. */
const ENTRAM = ['inicio', 'historia', 'missao', 'percursos', 'campeonato', 'pausa', 'fim', 'erro'];
/** as páginas em que a etapa da história continua na pista, atrás do caderno. */
const CONTADAS = ['historia', 'missao'];
/** até os primeiros pontos, a largada ensina uma manobra de cada veículo. */
const DICA = {
  carro: 'derrapar, saltar e passar raspando valem pontos',
  caminhonete: 'numa curva embalada, segure manobra: duas rodas valem ponto',
  moto: 'na reta, segure manobra para empinar: vale ponto',
};

function start(saved) {
  const guarda = new Guarda(saved ?? {});
  const { data } = guarda;
  const som = new Som();
  som.volume = data.volume;
  const painel = new Painel($('hud'), $('premio'));
  let waiting = null; // o que fazer assim que o percurso ficar pronto
  let desk = null; // em que página a pessoa pediu para largar
  let broken = false; // deu erro e nada está sendo montado
  let refuge = 'percursos'; // a página para onde o botão do aviso de erro leva
  let peep = null; // de tempos em tempos vê se o navegador já libera o 3d
  let teachT = 0;
  /** o nome de quem joga, como as pessoas da história dizem. */
  const called = () => data.name.trim().toLowerCase() || 'bravo';

  // --------------------------------------------------------------- jogo -> página

  const ui = {
    progress(f, text) {
      menu.progress(f, text, !!waiting);
      if (f === 0) delete body.dataset.vivo;
    },
    opened: () => frame(),
    live() {
      body.dataset.vivo = '';
      frame();
      menu.progress(1, '', false);
      const go = waiting;
      waiting = null;
      go?.();
    },
    failed(error) {
      console.error(error);
      waiting = null;
      trouble('não deu para montar este percurso', 'pode ter faltado memória no aparelho. feche outras abas e tente de novo, ou escolha a qualidade leve nos ajustes.', 'tentar de novo');
    },
    /** a placa de vídeo caiu. `again` = ninguém estava correndo: reabre sozinho, e quem já tinha pedido para largar continua na vez. */
    lost(again, heavy) {
      if (again) {
        ui.progress(0, 'abrindo de novo, mais leve');
        seen(() => setTimeout(() => jogo.view || broken || revive(), 900));
        return;
      }
      waiting = null;
      trouble('a imagem foi interrompida', `o aparelho desligou os gráficos${heavy ? '' : ' para poupar memória'}. seus tempos estão guardados.${heavy ? ' o jogo volta na qualidade leve, e dá para mudar isso nos ajustes.' : ''}`, 'voltar ao jogo');
    },
    /** o 3d não abriu. `said` = o que o navegador respondeu, ou o erro do próprio jogo. */
    blind(why, said) {
      if (why === 'falhou') console.error(said);
      waiting = null;
      const { title, text, steps, button } = socorro(why, navigator.userAgent);
      trouble(title, text, button, steps, `${why} · ${navegador(navigator.userAgent, true)} · ${resumo(said?.message ?? said)}`);
      if (why !== 'bloqueado') return;
      // o bloqueio vence sozinho em uns dois minutos
      peep = setInterval(() => {
        if (document.hidden || !liberou()) return;
        if (menu.page === 'erro') menu.go(refuge);
        revive();
      }, 7000);
    },
    /** a apresentação antes da largada: `take` = a tomada que entrou no ar, ou nada quando começa a contagem. */
    scene(take) {
      const box = $('tomada');
      if (!take) return body.removeAttribute('data-cena');
      body.dataset.cena = take.id;
      const [title, line] = jogo.story ? told(take.id) : caption(take.id);
      $('tomada-titulo').textContent = title;
      $('tomada-linha').textContent = line;
      box.toggleAttribute('data-vazia', !title);
      // reinicia a entrada do letreiro
      box.classList.remove('entra');
      void box.offsetWidth;
      return box.classList.add('entra');
    },
    count(n) {
      painel.count(n);
      if (n === 0 && !data.taught) {
        guarda.set({ taught: true });
        teachT = setTimeout(() => {
          $('dica').hidden = true;
        }, 2600);
      } else if (n === 0 && !data.soma.pontos && !jogo.story) {
        // até os primeiros pontos, lembra na largada que manobra rende dinheiro
        teachT = setTimeout(() => {
          if (jogo.state === 'corrida') painel.message(guarda.ride(data.vehicle).spec.nitro ? 'manobra enche o tanque de nitro' : DICA[data.vehicle], true);
        }, 3200);
      }
    },
    message: (text, long) => painel.message(text, long),
    /** alguém da história fala durante a corrida. */
    radio(line) {
      som.radio();
      painel.radio(line, called());
    },
    /** o acidente vai apagando a tela, de 0 a 1. */
    dark: (f) => breu(f),
    wrecked: () => cronica.wreck(jogo.story.again),
    award(c) {
      som.award();
      painel.award(c);
    },
    trick(e) {
      if (e.type === 'fez') som.trick(e.count);
      else if (e.type === 'multa') {
        som.fine();
        painel.chain(e);
      } else {
        som.chain(e.type === 'guarda');
        painel.chain(e);
      }
    },
    frame(game, dt) {
      quiet();
      stuck(game.race);
      const call = painel.update(game, dt);
      if (call?.fresh && data.voice) som.say(call.now.say);
    },
    finish(r) {
      body.dataset.tela = 'chegada';
      painel.note(null);
      const { big } = painel.el;
      if (r.mode === 'historia') big.textContent = !r.won ? 'não deu' : r.story.event.kind === 'duelo' ? 'vitória!' : 'feito!';
      else big.textContent = r.mode === 'treino' ? (r.record && !r.first ? 'recorde!' : 'chegada!') : r.position === 1 ? 'vitória!' : 'chegada!';
      big.dataset.n = '';
      void big.offsetWidth;
      big.dataset.n = 'fim';
    },
    results(r, rows) {
      painel.show(null);
      menu.result(r, rows);
      if (r.mode === 'historia') cronica.after(r);
      else menu.go('fim');
    },
    table: (rows) => menu.table(rows),
    film: (game, f, spot, dt) => painel.film(game, f, spot, dt),
    filmEnd() {
      painel.show(null);
      menu.go('tecnicas');
    },
  };

  const controles = new Controles({
    surface: $('pista'), left: $('t-esq'), right: $('t-dir'), gas: $('t-gas'), brake: $('t-freio'), hand: $('t-mao'), trick: $('t-manobra'), nitro: $('t-nitro'), guide: $('guia'),
  }, {
    onKind: (kind) => body.toggleAttribute('data-toque', kind === 'toque'),
    onAction(name) {
      if (name === 'pausa') pause();
      else if (name === 'mudo') sound(som.level === 0);
      else {
        jogo.action(name);
        menu.sync('camera');
      }
    },
  });

  // --------------------------------------------------------------- página -> jogo

  const act = {
    tap: () => som.tap(),
    state: () => jogo.fx.on,
    pick() {
      waiting = null;
      travel(420);
    },
    start() {
      som.start();
      whenReady(() => race(data.mode, data.intro));
    },
    /** larga a etapa que está na página do campeonato. */
    stage() {
      som.start();
      whenReady(() => race('copa', data.intro));
    },
    view(name) {
      body.dataset.tela = name ?? 'corrida';
      // saiu da página enquanto o percurso era montado: desistiu de largar
      if (waiting && name && name !== desk) forget();
      if (name !== 'garagem') jogo.scene = 'inicio';
      // o modelo e o visual que só estavam sendo olhados ficam na loja
      if (name !== 'garagem') {
        jogo.dress(null);
        jogo.look3d(null);
      }
      // fora da história quem entra na pista é o veículo escolhido no menu
      if (name && jogo.state === 'menu' && !CONTADAS.includes(name)) jogo.cast(null);
      frame();
    },
    change(key) {
      if (key === 'volume') {
        som.muted = false;
        som.setVolume(data.volume);
        quiet();
      }
      else if (key === 'quality') {
        guarda.set({ tuned: true });
        // o cenário é montado de novo, então a corrida em andamento termina aqui
        if (jogo.state !== 'menu') {
          painel.show(null);
          jogo.quit();
          menu.trail = [];
        }
        revive();
      }
      else if (key === 'voice' && data.voice) som.say('voz ligada');
      else if (key === 'mode') som.tap();
      // ligar ou desligar o fantasma vale já nesta corrida
      else if (key === 'ghost' && jogo.state === 'pausa') jogo.haunt();
      apply();
    },
    vehicle() {
      // com o cenário na tela o retrato fica escondido: não precisa baixar outro
      if (!jogo.live) photo(data.map, data.route);
      jogo.swap();
    },
    dress: (patch) => jogo.dress(patch),
    levar() {
      som.cash();
      jogo.trofeus.check();
    },
    look: (id) => jogo.look3d(id),
    scene(name) {
      jogo.scene = name;
    },
    buy(id) {
      som.cash();
      jogo.trofeus.check();
      jogo.look3d(null);
    },
    tune() {
      som.cash();
      jogo.trofeus.check();
      jogo.look3d(null);
    },
    resume() {
      som.start();
      menu.go(null);
      painel.root.hidden = false;
      jogo.resume();
    },
    restart() {
      som.start();
      if (jogo.mode === 'historia') cronica.run();
      else race(jogo.mode);
    },
    /** do treino para a corrida de verdade, no mesmo percurso. */
    valer() {
      som.start();
      guarda.set({ mode: 'corrida' });
      race();
    },
    quit() {
      painel.show(null);
      jogo.quit();
      menu.go({ copa: 'campeonato', historia: 'historia' }[jogo.mode] ?? 'percursos');
    },
    // --- história
    historiar() {
      som.start();
      cronica.go();
    },
    recomecar: () => cronica.reset(),
    /** larga a etapa do cartão. */
    correr() {
      som.start();
      whenReady(() => cronica.run(data.intro));
    },
    seguir() {
      som.start();
      cronica.follow();
    },
    /** não deu: sai da corrida e vai à garagem. o voltar de lá cai no cartão da etapa. */
    oficina() {
      painel.show(null);
      jogo.quit();
      menu.go('missao', true);
      menu.command('garagem');
    },
    /** na pausa do começo da história: não corre nem vê o acidente. */
    pular() {
      menu.go(null);
      breu(1);
      cronica.wreck(jogo.story.again);
    },
    /** depois de uma etapa: a classificação ou, na última, o pódio do campeonato. */
    copa() {
      const { done, place } = jogo.result.stage;
      act.quit();
      if (done && place < 4) som.finish(place === 1);
    },
    home() {
      painel.show(null);
      jogo.quit();
      menu.go('inicio');
    },
    next() {
      som.start();
      const { map, route } = menu.next;
      guarda.set({ map: map.id, route: route.id });
      jogo.quit();
      menu.go('percursos');
      travel();
      whenReady(() => race(data.mode, data.intro));
    },
    toggle: (i) => jogo.live && jogo.toggle(i),
    all() {
      if (!jogo.live) return;
      jogo.all(jogo.fx.count < 12);
      menu.refreshTechs();
    },
    film() {
      som.start();
      if (jogo.state !== 'menu') jogo.quit();
      jogo.cast(null);
      // o filme passa no percurso do lago, como no vídeo; sem lago por perto não há o que espelhar
      const { map, route } = findRoute(data.map, data.route);
      if (!/!(lago|vau)/.test(route.path)) {
        const wet = map.routes.find((r) => /!(lago|vau)/.test(r.path));
        guarda.set({ map: map.id, route: wet.id });
        travel();
      }
      if (!jogo.live) menu.go('percursos');
      whenReady(film);
    },
    retry() {
      menu.go(refuge);
      revive();
    },
  };

  const caixa = new Caixa(guarda);
  const copa = new Campeonato(guarda);
  const historia = new Historia(guarda, caixa);
  const menu = new Menu($('folha'), guarda, caixa, copa, act);
  const conversa = new Conversa($('conversa'), som);
  const jogo = new Jogo({ canvas: $('tela'), guarda, caixa, copa, historia, som, controles, ui });
  const cronica = new Cronica(menu.$, { guarda, historia, conversa }, {
    breu, tap: act.tap, page: (name) => menu.go(name),
    cast(story) {
      // cada etapa tem o seu tipo de veículo, mesmo que na garagem a pessoa tenha ido ver outro
      const { type } = story.event;
      if (data.vehicle !== type) {
        guarda.set({ vehicle: type });
        menu.dress();
        photo(data.map, data.route);
      }
      jogo.cast(story);
    },
    travel({ map, route, type }) {
      guarda.set({ map, route, vehicle: type });
      menu.dress();
      travel();
    },
    /** tira o caderno da frente e deixa só as pessoas e o cenário, ou devolve a tela. */
    talk(on) {
      if (on) {
        menu.go(null);
        body.dataset.tela = 'conversa';
        jogo.scene = 'conversa';
      } else conversa.close();
      frame();
    },
    race: (intro) => race('historia', intro),
    quit() {
      painel.show(null);
      jogo.quit();
    },
  });
  menu.cronica = cronica;
  // só para testes automáticos no computador de quem desenvolve
  if (location.hostname === 'localhost') window.rali = { jogo, menu, painel, som, guarda, controles, caixa, copa, historia, cronica, conversa };

  /** liga ou cala o som. o mudo vale só até fechar a página: abrir o jogo calado sem lembrar por quê parecia defeito. */
  function sound(on) {
    if (on && !data.volume) guarda.set({ volume: 0.8 });
    som.volume = data.volume;
    som.mute(!on);
    som.start();
    menu.sync('volume');
    painel.message(on ? 'som ligado' : 'som desligado');
    quiet();
  }

  /** escurece a tela inteira. `soft` = aos poucos. */
  function breu(f, soft = f === 0) {
    const el = $('breu');
    el.toggleAttribute('data-macio', soft);
    el.style.opacity = f;
  }

  /** enquanto não sai som, a tela mostra o botão que liga. */
  function quiet() {
    const off = som.silent;
    if (off === quiet.was) return;
    quiet.was = off;
    body.toggleAttribute('data-mudo', off);
  }

  /** parou de cara em alguma coisa: o pedal de freio vira ré e, na primeira vez, um aviso diz como sair dali. */
  function stuck(race) {
    const on = race.jam;
    if (on === stuck.on) return;
    stuck.on = on;
    const pedal = $('t-freio');
    pedal.textContent = on ? 'ré' : 'freio';
    pedal.toggleAttribute('data-chama', on);
    if (!on || !race.still) return;
    painel.message({ toque: 'segure ré para sair daí', teclado: 'segure a seta para baixo para dar ré', controle: 'segure o freio para dar ré' }[controles.kind], true);
  }

  function whenReady(fn) {
    if (jogo.live) return fn();
    waiting = fn;
    desk = menu.page;
    menu.progress(jogo.progress ?? 0, 'abrindo o mapa', true);
    if (broken) revive();
    return undefined;
  }

  function forget() {
    waiting = null;
    menu.progress(jogo.live ? 1 : jogo.progress ?? 0, 'abrindo o mapa', false);
  }

  /** leva para o percurso escolhido. */
  function travel(delay) {
    photo(data.map, data.route);
    if (broken) revive();
    else jogo.load(data.map, data.route, delay);
  }

  /** monta tudo do zero no percurso escolhido: troca de qualidade ou volta depois de um erro. */
  function revive() {
    broken = false;
    clearInterval(peep);
    photo(data.map, data.route);
    return jogo.rebuild();
  }

  /** assim que a pessoa estiver olhando para a página. */
  function seen(fn) {
    if (!document.hidden) return fn();
    return document.addEventListener('visibilitychange', () => seen(fn), { once: true });
  }

  /** o letreiro de cada tomada da apresentação. */
  function caption(id) {
    const { map, route } = findRoute(data.map, data.route);
    const { kind, race: r, track, mode } = jogo;
    if (id === 'lugar') return [map.name, `${route.name} · ${((track.finishS - track.startS) / 1000).toFixed(1).replace('.', ',')} km · ${route.when}`];
    if (id === 'voce') return [`${data.name.toLowerCase()} ${data.num}`, modelo(kind.id, data.models[kind.id]).name];
    if (id === 'rivais') return [mode === 'copa' ? `etapa ${copa.stage(map.id) + 1} de ${map.routes.length}` : `${r.cars.length - 1} rivais`, `dificuldade: ${r.level.name}`];
    if (id === 'bandeira') return [mode === 'treino' ? 'treino' : 'vai começar', mode === 'treino' ? 'só você na pista' : 'olho na bandeira'];
    return ['', ''];
  }

  /** o letreiro de cada tomada quando a corrida é uma etapa da história. */
  function told(id) {
    const { map, route } = findRoute(data.map, data.route);
    const { event, goal, ride } = jogo.story;
    if (id === 'lugar') return [event.name, `${map.name}, ${route.name}`];
    if (id === 'voce') return [`${called()} ${data.num}`, modelo(event.type, ride.model).name];
    if (id === 'rivais' && event.kind === 'duelo') return [rivalDe(goal.rival).name, `dificuldade: ${jogo.race.level.name}`];
    if (id === 'bandeira') return ['vai começar', frase(goal)];
    return ['', ''];
  }

  function race(mode = data.mode, intro = false) {
    const { map, route } = findRoute(data.map, data.route);
    if (mode === 'copa' && !copa.stage(map.id)) copa.open(map.id);
    clearTimeout(teachT);
    painel.route(route, jogo.faces().map((f) => f.a));
    menu.go(null);
    painel.show('corrida');
    const hint = $('dica');
    hint.hidden = data.taught;
    hint.toggleAttribute('data-teclado', controles.kind !== 'toque');
    $('dica-texto').textContent = controles.kind !== 'toque' ? `setas ou w a s d para dirigir, espaço para o ${VEICULOS[data.vehicle].hand}`
      : data.steer === 'setas' ? 'use as setas para virar' : 'arraste o dedo para os lados para virar';
    const { story } = jogo;
    $('pausa-sair').textContent = mode === 'copa' ? 'sair da etapa' : mode === 'historia' ? 'ver os capítulos' : 'trocar de percurso';
    $('pausa-pular').hidden = mode !== 'historia' || story.event.kind !== 'prologo';
    if (mode === 'copa') painel.message(`etapa ${copa.stage(map.id) + 1} de ${map.routes.length}`, true);
    else if (mode === 'historia' && story.goal) painel.message(frase(story.goal), true);
    jogo.start(mode, intro);
    // quem já larga embalado não passa pela contagem, que é quem esconde a dica de como dirigir
    if (mode === 'historia' && story.from && !data.taught) {
      teachT = setTimeout(() => {
        hint.hidden = true;
        guarda.set({ taught: true });
      }, 5200);
    }
  }

  function film() {
    const { route } = findRoute(data.map, data.route);
    painel.route(route, jogo.faces().map((f) => f.a));
    menu.go(null);
    body.dataset.tela = 'filme';
    painel.show('filme');
    $('dica').hidden = true;
    jogo.show();
  }

  function pause() {
    if (jogo.state === 'filme') {
      jogo.leaveFilm();
      ui.filmEnd();
    } else if (jogo.race?.state !== 'chegada' && jogo.pause()) {
      painel.root.hidden = true;
      menu.go('pausa');
    }
  }
  $('b-pausa').addEventListener('click', pause);
  // na corrida quem escuta o esc são os controles; aqui ele fecha a pausa, o filme e as páginas do caderno
  window.addEventListener('keydown', (e) => {
    // na apresentação da largada e no acidente qualquer tecla pula, menos as de pausar e a do som
    if ((jogo.entrada || jogo.desastre) && jogo.state === 'corrida' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (e.code === 'Escape' || e.code === 'KeyP') pause();
      else if (e.code === 'KeyM') sound(som.level === 0);
      else if (e.code !== 'Tab') jogo.skip();
      else return;
      e.preventDefault();
      return;
    }
    if (e.key === 'Enter' && !e.defaultPrevented && !e.repeat && ENTRAM.includes(menu.page)) {
      const at = document.activeElement;
      // logo que a página abre não vale: quem vinha apertando enter na conversa largaria sem ler a missão
      if (performance.now() - menu.since < 700 || (at && at !== body && !at.hasAttribute('data-foco'))) return;
      const go = [...document.querySelectorAll(`[data-pagina="${menu.page}"] .principal`)].find((b) => b.offsetParent);
      if (!go) return;
      e.preventDefault();
      go.click();
      return;
    }
    if (e.defaultPrevented || e.repeat || (e.code !== 'Escape' && !(e.code === 'KeyP' && menu.page === 'pausa'))) return;
    if (jogo.state === 'filme') pause();
    else if (menu.page === 'pausa') act.resume();
    else if (menu.page && menu.page !== 'inicio') menu.leave();
    else return;
    e.preventDefault();
  });
  $('b-sair').addEventListener('click', pause);
  $('tomada').addEventListener('click', () => jogo.skip());
  $('b-camera').addEventListener('click', () => {
    jogo.action('camera');
    menu.sync('camera');
  });

  /** `steps` = o que fazer, um por linha; `detail` = uma linha técnica, para quem for ajudar por foto. */
  function trouble(title, text, button, steps = [], detail = '') {
    broken = true;
    clearInterval(peep);
    // quem estava na história volta para os capítulos, e não para a lista de percursos
    const { page: from } = menu;
    const inStory = conversa.open || CONTADAS.includes(from) || (jogo.mode === 'historia' && [null, 'pausa', 'fim'].includes(from));
    if (from !== 'erro') refuge = inStory ? 'historia' : 'percursos';
    cronica.stop();
    $('erro-titulo').textContent = title;
    $('erro-texto').textContent = text;
    $('erro-botao').textContent = button;
    $('erro-passos').replaceChildren(...steps.map((s) => Object.assign(document.createElement('li'), { textContent: s })));
    $('erro-passos').hidden = !steps.length;
    $('erro-detalhe').textContent = detail;
    painel.show(null);
    delete body.dataset.vivo;
    menu.go('erro');
  }

  /** retrato do percurso com o veículo escolhido, que aparece na hora enquanto o cenário de verdade é montado. */
  function photo(map, route) {
    const name = `img/${map}-${route}${data.vehicle === 'carro' ? '' : `-${data.vehicle}`}`;
    $('foto-deitada').srcset = `${name}-d.jpg`;
    $('foto-em-pe').src = `${name}-p.jpg`;
  }

  // sem a foto (rede caiu, arquivo faltando), fica só o fundo, nunca o desenho de imagem quebrada
  $('foto-em-pe').addEventListener('error', (e) => e.target.setAttribute('hidden', ''));
  $('foto-em-pe').addEventListener('load', (e) => e.target.removeAttribute('hidden'));

  function apply() {
    controles.set(data);
    body.dataset.dirige = data.steer;
    body.dataset.lado = data.side;
    body.toggleAttribute('data-auto', data.auto);
  }

  /** conta para a câmera qual pedaço da tela o caderno deixa livre. */
  function frame() {
    if (!jogo.camera) return;
    const w = page.clientWidth;
    const h = page.clientHeight;
    const sheet = $('folha');
    let box = [0, 0, w, h];
    if (conversa.clear) {
      // quem conversa fica embaixo ou, com a tela deitada, dos lados
      const r = $('conversa').querySelector('.pessoas').getBoundingClientRect();
      box = w >= h ? [w * 0.24, 0, w * 0.76, r.bottom] : [0, 30, w, r.top + 24];
    } else if (!sheet.hidden) {
      const r = sheet.getBoundingClientRect();
      box = w >= h ? [r.right, 0, w, h] : [0, 30, w, r.top];
    }
    const [x0, y0, x1, y1] = box;
    jogo.camera.free = { x: (x0 + x1) / w - 1, y: 1 - (y0 + y1) / h, w: Math.max(0.2, (x1 - x0) / w), h: Math.max(0.2, (y1 - y0) / h) };
  }

  new ResizeObserver(() => {
    jogo.resize();
    frame();
  }).observe($('palco'));
  new ResizeObserver(frame).observe($('folha'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && jogo.state === 'corrida') pause();
    som.hush(document.hidden);
    // página que saiu da frente pode ser fechada pelo aparelho a qualquer hora: isso não é sinal de peso
    if (document.hidden) guarda.opening(false);
    else {
      jogo.back = performance.now();
      if (!jogo.live && !broken) guarda.opening(true);
    }
  });
  window.addEventListener('pagehide', () => guarda.opening(false));
  window.addEventListener('pageshow', (e) => e.persisted && som.hush(document.hidden));
  // o som nasce no primeiro toque, em qualquer lugar. e quando o aparelho corta, quase sempre só um toque ou uma tecla
  // tem permissão de religar: encostar o dedo ainda não vale, soltar vale
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
    window.addEventListener(type, () => {
      if (type === 'pointerdown') som.touch();
      else som.start();
      jogo.touched = performance.now();
    }, { capture: true, passive: true });
  }
  $('b-som').addEventListener('click', () => sound(true));
  document.addEventListener('gesturestart', (e) => e.preventDefault());

  apply();
  body.toggleAttribute('data-toque', controles.kind === 'toque');
  photo(data.map, data.route);
  menu.go('inicio', true);
  const type = Promise.all([document.fonts.load('800 100px Archivo', 'BRAVO 88'), document.fonts.load('600 20px Figtree')]);
  Promise.race([type, new Promise((ok) => setTimeout(ok, 2500))]).catch(() => {}).then(() => jogo.open());

  window.claude?.hot?.snapshot?.(() => ({ map: data.map, route: data.route, level: data.level }));
}

if (window.claude?.hot?.ready) window.claude.hot.ready(start);
else start(window.claude?.hot?.data ?? {});
