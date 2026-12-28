/**
 * a conversa com a placa de vídeo: abrir com calma, um trabalho por vez, e saber dizer por que não abriu.
 * a placa daqui é de mentira: anota o que recebe e só termina quando o teste deixa o tempo passar.
 */
import { PAROU, Quedas, Vez, abrir, comecar } from '../js/gfx/placa.js';
import { porque, resumo, socorro } from '../js/socorro.js';

let bad = 0;
const check = (ok, msg, seen = '') => {
  if (!ok) bad++;
  console.log(ok ? '   ✓' : '   ✗', msg, ok ? '' : seen);
};

/** canvas que nega as primeiras vezes. `script` = o que cada pedido devolve: 'nega', 'morto' ou 'abre'. */
function telas(script, said = '') {
  const asked = [];
  const make = () => {
    const ears = new Map();
    return {
      addEventListener: (n, f) => ears.set(n, f),
      removeEventListener: (n) => ears.delete(n),
      getContext(type, want) {
        const what = script[Math.min(asked.length, script.length - 1)];
        asked.push([type, want.powerPreference]);
        if (what === 'nega') {
          ears.get('webglcontextcreationerror')?.({ statusMessage: said });
          return null;
        }
        return { isContextLost: () => what === 'morto' };
      },
    };
  };
  return { asked, make };
}
const quick = { waits: [0, 1, 1], old: () => false };

console.log('abrir');
{
  const t = telas(['abre']);
  const r = await abrir(t.make(), t.make, quick);
  check(r.gl && t.asked.length === 1 && t.asked[0][0] === 'webgl2', 'placa boa abre no primeiro pedido', JSON.stringify(t.asked));
}
{
  const t = telas(['nega', 'abre']);
  const r = await abrir(t.make(), t.make, quick);
  check(r.gl && t.asked[1][1] !== t.asked[0][1], 'negou a placa forte: pede de novo sem exigir nada', JSON.stringify(t.asked));
}
{
  const t = telas(['morto', 'abre']);
  let swaps = 0;
  const r = await abrir(t.make(), () => { swaps++; return t.make(); }, quick);
  check(r.gl && swaps === 1, 'nasceu morta logo depois de uma queda: espera, troca a tela e abre', `${swaps} trocas`);
}
{
  const t = telas(['nega'], 'Web page caused context loss and was blocked');
  const r = await abrir(t.make(), t.make, quick);
  check(!r.gl && r.why === 'bloqueado' && t.asked.length <= 2, 'site bloqueado: não insiste e diz que foi bloqueio', `${r.why}, ${t.asked.length} pedidos`);
}

console.log('\npor que não abriu');
for (const [said, more, want] of [
  ['Web page caused context loss and was blocked', {}, 'bloqueado'],
  ['Could not create a WebGL context, VENDOR = 0xffff, DEVICE = 0xffff, GL_VENDOR = Disabled, GL_RENDERER = Disabled, ErrorMessage = BindToCurrentSequence failed: .', {}, 'desligado'],
  ['disabled by enterprise policy or commandline switch', {}, 'desligado'],
  ['disabled by enterprise policy or commandline switch', { old: true }, 'desligado'],
  ['', { old: true }, 'antigo'],
  ['Refused to create WebGL2 context because of blocklist entry: FEATURE_FAILURE', {}, 'desligado'],
  ['', { fell: true }, 'caiu'],
  ['Could not create a WebGL context, VENDOR = 0x8086, DEVICE = 0x0152, ErrorMessage = BindToCurrentSequence failed: .', { fell: true }, 'caiu'],
  ['', {}, 'negado'],
]) check(porque(said, more) === want, `${want}: ${said.slice(0, 60) || '(sem motivo)'}${more.fell ? ', depois de uma queda' : ''}${more.old ? ', só com webgl 1' : ''}`, porque(said, more));
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36';
const EDGE = `${PC} Edg/149.0.0.0`;
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Mobile Safari/537.36';
for (const why of ['bloqueado', 'desligado', 'antigo', 'caiu', 'negado', 'falhou']) {
  for (const ua of [IPHONE, ANDROID, PC, EDGE]) {
    const s = socorro(why, ua);
    const text = [s.title, s.text, ...s.steps, s.button].join(' ');
    check(s.title && s.text && s.button && text === text.toLowerCase() && !/undefined|null/.test(text), `${why} tem o que dizer em ${{ [IPHONE]: 'iphone', [ANDROID]: 'android', [PC]: 'chrome', [EDGE]: 'edge' }[ua]}`, text);
  }
}
check(!/chrome/.test(JSON.stringify(socorro('caiu', IPHONE))) && /edge/.test(JSON.stringify(socorro('desligado', EDGE))), 'cada um lê o nome do navegador que está usando');
const LONGO = 'Could not create a WebGL context, VENDOR = 0x8086, DEVICE = 0x0152, GL_VENDOR = Intel, GL_RENDERER = HD 2500, GL_VERSION = 4, Sandboxed = no, Optimus = no, ErrorMessage = BindToCurrentSequence failed: .';
check(resumo(LONGO) === 'vendor = 0x8086, device = 0x0152, gl_renderer = hd 2500, errormessage = bindtocurrentsequence failed: .' && resumo('') === 'sem motivo' && resumo('WebGL is disabled') === 'webgl is disabled', 'a linha técnica fica curta e diz qual é a placa', resumo(LONGO));

console.log('\numa coisa por vez');
/** `slow` = quantas perguntas a placa leva para terminar cada trabalho. */
function placa({ parallel = false, slow = 3 } = {}) {
  const log = { most: 0, programs: [], queue: 0, lost: false, draws: 0, polls: 0 };
  let busy = 0;
  const gl = {
    SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, SIGNALED: 3,
    getExtension: (n) => (n === 'KHR_parallel_shader_compile' && parallel ? {} : null),
    isContextLost: () => log.lost,
    fenceSync: () => ({}), deleteSync() {}, flush() {},
    getSyncParameter() {
      log.polls++;
      if (--busy > 0) return 0;
      log.queue = 0;
      return 3;
    },
  };
  let target = null;
  const renderer = {
    info: { programs: log.programs },
    getContext: () => gl,
    getRenderTarget: () => target,
    setRenderTarget(t) { target = t; },
    compile(o) {
      if (log.programs.some((p) => p.of === o.material)) return;
      let left = slow;
      log.programs.push({ of: o.material, isReady: () => !parallel || (left > 0 ? (--left, false) : (log.queue--, true)) });
      log.queue++;
      busy = slow;
      log.most = Math.max(log.most, log.queue);
    },
  };
  return { log, renderer };
}
const cena = (n) => ({ traverse(f) { for (let i = 0; i < n; i++) f({ material: `m${i % 20}` }); } });
{
  const { log, renderer } = placa();
  const seen = [];
  await new Vez(renderer).montar(cena(60), null, { tell: (f) => seen.push(f) });
  check(log.programs.length === 20 && log.most === 1, 'sem montagem paralela, um programa de cada vez', `${log.programs.length} programas, ${log.most} na fila`);
  check(seen.at(-1) === 1 && seen.every((f, i) => !i || f >= seen[i - 1]), 'a barra só anda para a frente e chega ao fim', seen.slice(-3).join(' '));
}
{
  const { log, renderer } = placa({ parallel: true });
  await new Vez(renderer).montar(cena(60), null);
  check(log.programs.length === 20 && log.most <= 4, 'com montagem paralela, poucos juntos', `${log.most} na fila`);
}
{
  const { log, renderer } = placa();
  let left = 5;
  const end = await new Vez(renderer, () => left-- < 0).montar(cena(60), null).then(() => 'foi até o fim', (e) => e);
  check(end === PAROU && log.programs.length < 20, 'a pessoa trocou de percurso: para no meio', String(end));
}
{
  const { log, renderer } = placa();
  setTimeout(() => { log.lost = true; }, 5);
  const { getSyncParameter } = renderer.getContext();
  renderer.getContext().getSyncParameter = () => (log.lost ? getSyncParameter() : 0);
  const end = await new Vez(renderer).folga().then(() => 'terminou', (e) => e);
  check(end === PAROU, 'a placa caiu enquanto esperava: para em vez de esperar para sempre', String(end));
}
/** pinta uma imagem e anota as faixas. `cost` = milissegundos por linha. */
async function pintura(cost, height = 1024) {
  const { renderer } = placa({ slow: 1 });
  const strips = [];
  const texture = { generateMipmaps: true };
  const target = { width: 512, height, textures: [texture], scissorTest: false, scissor: { set(x, y, w, h) { this.at = [y, h]; } } };
  const quad = {
    cam: null, with: () => ({ traverse: (f) => f({ material: 'pintura' }) }),
    draw() { strips.push([...(target.scissorTest ? target.scissor.at : [0, height]), texture.generateMipmaps]); },
  };
  const vez = new Vez(renderer);
  vez.folga = async () => strips.length ? strips.at(-1)[1] * cost : 0;
  await vez.pintar(quad, 'pintura', target);
  return { strips, target, texture };
}
for (const [name, cost, most] of [['forte', 0.002, 4], ['fraca', 0.5, 40]]) {
  const { strips, target, texture } = await pintura(cost);
  let y = 0;
  const whole = strips.every(([from, n]) => { const ok = from === y; y += n; return ok; }) && y === 1024;
  check(whole, `placa ${name}: as ${strips.length} faixas cobrem a imagem inteira, sem falha nem repetição`, JSON.stringify(strips));
  check(strips.length <= most && Math.max(...strips.map((s) => s[1])) * cost <= 130, `placa ${name}: nenhuma faixa demora mais de 130 ms`, JSON.stringify(strips));
  check(strips.slice(0, -1).every((s) => !s[2]) && strips.at(-1)[2] && texture.generateMipmaps && !target.scissorTest, `placa ${name}: as versões menores da imagem são feitas uma vez só, no fim`);
}

/** cena com um pouco de tudo que há no jogo. anota o que cada desenho mostra. */
{
  const { log, renderer } = placa();
  const vec = (...v) => ({ v, set(...n) { this.v = n; }, copy(o) { this.v = [...o.v]; }, clone: () => vec(...v) });
  const objeto = (material, more = {}) => ({ material, visible: true, frustumCulled: true, geometry: {}, ...more });
  const mata = { isInstancedBufferGeometry: true, instanceCount: 0 };
  const all = [objeto('chão'), objeto('chão'), objeto('mata', { visible: false, geometry: mata }), objeto('carro')];
  const scene = { children: all, traverse(f) { all.forEach(f); } };
  const target = { viewport: vec(0, 0, 900, 600), scissor: vec(0, 0, 900, 600), scissorTest: false };
  const seen = [];
  renderer.render = (s) => seen.push([s.children.length, s.children[0].material, s.children[0].visible, s.children[0].geometry.instanceCount ?? null, target.viewport.v[2]]);
  await new Vez(renderer).estrear(scene, null, target);
  check(seen.length === 3 && seen.every((s) => s[0] === 1 && s[2] && s[4] < 100), 'cada material estreia sozinho, num cantinho', JSON.stringify(seen));
  check(seen[1][1] === 'mata' && seen[1][3] === 1, 'até o que ainda está escondido, como as árvores de longe', JSON.stringify(seen[1]));
  check(scene.children === all && !all[2].visible && mata.instanceCount === 0 && target.viewport.v[2] === 900 && !target.scissorTest, 'e a cena volta a ser como era');
  log.lost = true;
  const end = await new Vez(renderer).estrear(scene, null, target).then(() => 'foi até o fim', (e) => e);
  check(end === PAROU && scene.children === all, 'se a placa cai no meio, para sem deixar a cena pela metade', String(end));
}

console.log('\nquando a placa cai');
{
  const q = new Quedas();
  const a = q.nova({ idle: true });
  check(a.heavy && a.again, 'na abertura: reabre sozinho, mais leve', JSON.stringify(a));
  const b = q.nova({ idle: true });
  check(b.heavy && !b.again, 'caiu de novo: não arrisca, porque a próxima faria o navegador bloquear', JSON.stringify(b));
}
{
  const c = new Quedas().nova({ idle: false });
  check(c.heavy && !c.again, 'no meio da corrida: avisa, e quem decide é a pessoa', JSON.stringify(c));
  const q = new Quedas();
  const away = [q.nova({ hidden: true, idle: true }), q.nova({ back: 300, idle: true }), q.nova({ hidden: true, idle: true })];
  check(away.every((d) => !d.heavy && d.again) && q.recent() === 0, 'com a página escondida ou recém-aberta de novo: foi o aparelho, não o peso', JSON.stringify(away));
}

{
  const q = new Quedas();
  q.nova({ idle: true }, 1000);
  const later = q.nova({ idle: true }, 1000 + 6 * 60000);
  check(later.again, 'uma queda de vários minutos atrás já não conta', JSON.stringify(later));
}

console.log('\nonde começar');
for (const [what, seen, want] of [
  ['computador com placa boa', { ms: 6, name: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)', memory: 8 }, ['media', 1]],
  ['iphone grande', { ms: 9, name: 'Apple GPU', phone: true, width: 393, height: 852, dpr: 3 }, ['media', 1]],
  ['iphone se', { ms: 11, name: 'Apple GPU', phone: true, width: 375, height: 667, dpr: 2 }, ['leve', 1]],
  ['aparelho com 4 gb', { ms: 12, name: 'Adreno (TM) 730', memory: 4 }, ['leve', 1]],
  ['vídeo integrado antigo', { ms: 95, name: 'ANGLE (Intel, Intel(R) HD Graphics 2500 Direct3D11 vs_5_0 ps_5_0, D3D11)', memory: 8 }, ['leve', 0.5]],
  ['sem placa, desenhando no processador', { ms: 40, name: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)', memory: 8 }, ['leve', 0.5]],
]) {
  const got = comecar(seen);
  check(got.quality === want[0] && got.sharp === want[1], `${what}: ${want[0]}${want[1] < 1 ? ', na menor nitidez' : ''}`, JSON.stringify(got));
}

console.log(bad ? `\n${bad} problema(s)` : '\nplaca ok');
process.exit(bad ? 1 : 0);
