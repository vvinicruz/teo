/**
 * conversa com a placa de vídeo: abre o 3d, mede quanto ela aguenta e entrega um trabalho por vez.
 * placa presa tempo demais ou sem memória é derrubada pelo navegador, e depois de duas quedas ele nega o 3d por uns
 * minutos. por isso nada pesado entra na fila antes de o anterior sair.
 */
import { porque } from '../socorro.js';

/** lançado quando não adianta continuar: a pessoa pediu outra coisa ou a placa caiu no meio. */
export const PAROU = Symbol('parou');

const nap = (ms) => new Promise((ok) => setTimeout(ok, ms));

let bell = null;
const line = [];
/** dá a vez para a página sem a espera mínima do setTimeout. */
const turn = () => new Promise((ok) => {
  if (!bell) {
    bell = new MessageChannel();
    bell.port1.onmessage = () => line.shift()?.();
  }
  line.push(ok);
  bell.port2.postMessage(0);
});
/** pergunta depressa no começo, e cada vez menos se a resposta demora. */
const pause = (i) => (i < 8 ? turn() : nap(Math.min(12, i - 6)));

// ------------------------------------------------------------------ abrir

const WANT = { alpha: true, depth: false, stencil: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false };
/** quem já caiu volta pedindo a placa de sempre, não a mais forte. */
const POWER = ['high-performance', 'default'];
const CALM = ['default', 'low-power'];

/** este navegador só tem o webgl antigo? */
function old() {
  const gl = document.createElement('canvas').getContext('webgl');
  const has = !!gl && !gl.isContextLost();
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return has;
}

/** um pedido de webgl 2. `said` = o motivo que o navegador deu para negar. */
function ask(canvas, powers) {
  let said = '';
  const hear = (e) => {
    said = e.statusMessage || said;
  };
  canvas.addEventListener('webglcontextcreationerror', hear);
  let gl = null;
  for (const powerPreference of powers) {
    gl = canvas.getContext('webgl2', { ...WANT, powerPreference });
    if (gl) break;
  }
  canvas.removeEventListener('webglcontextcreationerror', hear);
  // logo depois de uma queda o contexto pode nascer morto
  const dead = !!gl?.isContextLost();
  return { gl: dead ? null : gl, dead, said };
}

/**
 * abre o webgl 2, insistindo um pouco: depois de uma queda o navegador ainda está religando a placa.
 * `fresh` põe uma tela nova no lugar, porque a que falhou não serve mais. `fell` = a placa já caiu nesta visita.
 * `check` lança `PAROU` quando a pessoa já pediu outra coisa. devolve { canvas, gl }, com `why` e `said` se `gl` for nulo.
 */
export async function abrir(canvas, fresh, { fell = false, waits = [0, 350, 1200], check = () => {}, old: only = old } = {}) {
  let why = null;
  let said = '';
  for (const ms of waits) {
    if (ms) {
      await nap(ms);
      check();
      canvas = fresh();
    }
    const r = ask(canvas, fell ? CALM : POWER);
    if (r.gl) return { canvas, gl: r.gl };
    said = r.said || said;
    why = porque(said, { fell: fell || r.dead, old: !r.dead && only() });
    if (why === 'bloqueado' || why === 'antigo') break;
  }
  return { canvas, gl: null, why, said };
}

/** o navegador já aceita abrir o 3d de novo? */
export function liberou() {
  const { gl } = ask(document.createElement('canvas'), CALM);
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return !!gl;
}

// ------------------------------------------------------------------ esperar

/** espera a placa terminar tudo o que já recebeu, sem prender a página. devolve quantos ms levou. */
async function drain(gl, check, limit = 30000) {
  check();
  const from = performance.now();
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  try {
    for (let i = 0; sync; i++) {
      await pause(i);
      check();
      if (gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED || performance.now() - from > limit) break;
    }
  } finally {
    if (sync) gl.deleteSync(sync);
  }
  return performance.now() - from;
}

// ------------------------------------------------------------------ medir

const TEST_VS = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;
const TEST_FS = `#version 300 es
precision highp float;
out vec4 o;
void main() {
  vec4 a = gl_FragCoord.xyxy * vec4(0.013, 0.017, 0.019, 0.023);
  for (int i = 0; i < 256; i++) a = fract(a * vec4(1.7, 1.3, 1.9, 1.1) + a.wxyz * 0.37 + 0.11);
  o = a;
}`;

/** nome da placa, quando o navegador conta. */
function named(gl) {
  const more = /firefox/i.test(navigator.userAgent) ? null : gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
}

/** cronometra uma conta de tamanho fixo na placa. `ms` = a melhor de três: ela pode ainda estar acordando. */
export async function medir(gl) {
  const check = () => {
    if (gl.isContextLost()) throw PAROU;
  };
  const name = named(gl);
  const program = gl.createProgram();
  for (const [type, text] of [[gl.VERTEX_SHADER, TEST_VS], [gl.FRAGMENT_SHADER, TEST_FS]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, text);
    gl.compileShader(s);
    gl.attachShader(program, s);
    gl.deleteShader(s);
  }
  gl.linkProgram(program);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 512, 512);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const box = gl.getParameter(gl.VIEWPORT);
  gl.viewport(0, 0, 512, 512);
  gl.useProgram(program);
  let ms = Infinity;
  try {
    // a primeira vez ainda monta o programa, e não conta
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    await drain(gl, check);
    for (let i = 0; i < 3; i++) {
      for (let k = 0; k < 4; k++) gl.drawArrays(gl.TRIANGLES, 0, 3);
      ms = Math.min(ms, await drain(gl, check));
      if (ms < 10 || ms > 60) break;
    }
  } finally {
    gl.useProgram(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    if (box) gl.viewport(...box);
    gl.deleteFramebuffer(fb);
    gl.deleteTexture(tex);
    gl.deleteProgram(program);
  }
  return { ms, name };
}

/** em que qualidade e nitidez começar num aparelho que ainda não jogou. */
export function comecar({ ms = 0, name = '', memory = 8, phone = false, width = 0, height = 0, dpr = 1 }) {
  // desenhar no processador, ou numa placa que leva um quadro inteiro só na conta de teste
  const weak = /swiftshader|llvmpipe|softpipe|basic render|software/i.test(name) || ms > 60;
  // iphone de tela pequena tem pouca memória de vídeo, e o safari não conta quanta
  const small = memory <= 4 || (phone && dpr <= 2 && Math.max(width, height) < 700);
  return { quality: weak || small || ms > 24 ? 'leve' : 'media', sharp: weak ? 0.5 : 1 };
}

// ------------------------------------------------------------------ quedas

/** depois de voltar para a página, por quanto tempo uma queda ainda conta como culpa do aparelho, que recolhe a placa de quem saiu. */
const AWAY = 4000;
/** queda mais velha que isto, em ms, já não pesa na conta do navegador nem na nossa. */
const OLD = 300000;

/** o que fazer cada vez que a placa cai. duas quedas seguidas por peso e o navegador bloqueia o site: a segunda não se arrisca sozinha. */
export class Quedas {
  constructor() {
    this.list = [];
  }

  /** quantas vezes caiu há pouco na frente da pessoa, por peso. */
  recent(now = performance.now()) {
    this.list = this.list.filter((t) => now - t < OLD);
    return this.list.length;
  }

  /**
   * `hidden` = a página está escondida; `back` = há quantos ms ela voltou a aparecer; `idle` = ninguém estava correndo.
   * devolve `heavy` (foi peso: a próxima abertura tem de ser mais leve) e `again` (dá para reabrir sem perguntar).
   */
  nova({ hidden = false, back = Infinity, idle = false }, now = performance.now()) {
    const heavy = !hidden && back > AWAY;
    if (heavy) this.list.push(now);
    return { heavy, again: idle && this.recent(now) < 2 };
  }
}

// ------------------------------------------------------------------ um trabalho por vez

/** lado, em pontos, do cantinho onde cada material estreia. */
const SPOT = 64;

export class Vez {
  /** `stale` diz se o pedido já não vale: a pessoa escolheu outro percurso, por exemplo. */
  constructor(renderer, stale = () => false) {
    this.renderer = renderer;
    this.gl = renderer.getContext();
    this.stale = stale;
    /** o navegador monta programas em segundo plano e avisa quando ficam prontos? */
    this.apart = !!this.gl.getExtension('KHR_parallel_shader_compile');
    /** quantos programas podem ficar em montagem ao mesmo tempo. */
    this.most = this.apart ? Math.min(4, Math.max(2, (globalThis.navigator?.hardwareConcurrency ?? 4) >> 1)) : 1;
    this.check = this.check.bind(this);
  }

  check() {
    if (this.stale() || this.gl.isContextLost()) throw PAROU;
  }

  folga() {
    return drain(this.gl, this.check);
  }

  /** espera sair um dos programas que estão sendo montados. */
  async one(open) {
    if (!this.apart) {
      await this.folga();
      open.length = 0;
      return;
    }
    const from = performance.now();
    for (let i = 0; ; i++) {
      const k = open.findIndex((p) => p.isReady());
      if (k >= 0 || performance.now() - from > 60000) {
        open.splice(Math.max(k, 0), 1);
        return;
      }
      await pause(i);
      this.check();
    }
  }

  /**
   * monta os programas de um grupo, poucos de cada vez. `target` = onde ele vai ser desenhado (nulo = na tela);
   * `scene` = a cena dele, se for outra. `tell` recebe a fração pronta.
   */
  async montar(group, camera, { target = null, scene = group, tell } = {}) {
    const { renderer, most } = this;
    const { programs } = renderer.info;
    const list = [];
    group.traverse((o) => {
      if (o.material) list.push(o);
    });
    const open = [];
    for (let i = 0; i < list.length; i++) {
      this.check();
      const had = programs.length;
      renderer.setRenderTarget(target);
      renderer.compile(list[i], camera, scene);
      open.push(...programs.slice(had));
      while (open.length >= most) await this.one(open);
      tell?.((i + 1) / list.length);
    }
    while (open.length) await this.one(open);
  }

  /**
   * primeiro desenho de cada material, um por vez e num cantinho do alvo: é só nessa hora que muita placa termina de
   * preparar o programa, e todos juntos no primeiro quadro prendem a placa por segundos.
   */
  async estrear(scene, camera, target, tell) {
    const { renderer } = this;
    const list = new Map();
    scene.traverse((o) => {
      if (o.material && !list.has(o.material)) list.set(o.material, o);
    });
    const { children } = scene;
    const box = target.viewport.clone();
    const cut = target.scissor.clone();
    const { scissorTest } = target;
    let i = 0;
    for (const o of list.values()) {
      const { visible, frustumCulled, geometry } = o;
      const none = geometry.isInstancedBufferGeometry && !geometry.instanceCount;
      scene.children = [o];
      o.visible = true;
      o.frustumCulled = false;
      if (none) geometry.instanceCount = 1;
      target.viewport.set(0, 0, SPOT, SPOT);
      target.scissor.set(0, 0, SPOT, SPOT);
      target.scissorTest = true;
      try {
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
      } finally {
        target.viewport.copy(box);
        target.scissor.copy(cut);
        target.scissorTest = scissorTest;
        if (none) geometry.instanceCount = 0;
        o.frustumCulled = frustumCulled;
        o.visible = visible;
        scene.children = children;
      }
      await this.folga();
      tell?.(++i / list.size);
    }
  }

  /** pinta uma imagem que cobre o alvo inteiro, em faixas do tamanho que a placa aguenta. */
  async pintar(quad, material, target) {
    const { renderer } = this;
    const { width, height, textures } = target;
    await this.montar(quad.with(material), quad.cam, { target });
    const mips = textures.map((t) => t.generateMipmaps);
    target.scissorTest = true;
    try {
      let tall = Math.max(8, height >> 5);
      for (let y = 0; y < height;) {
        const n = Math.min(tall, height - y);
        const last = y + n >= height;
        // as versões menores só depois da última faixa
        textures.forEach((t, i) => {
          t.generateMipmaps = last && mips[i];
        });
        target.scissor.set(0, y, width, n);
        quad.draw(renderer, material, target);
        y += n;
        const ms = await this.folga();
        if (ms < 10) tall *= 6;
        else if (ms < 24) tall *= 2;
        else if (ms > 60) tall = Math.max(4, tall >> 1);
      }
    } finally {
      textures.forEach((t, i) => {
        t.generateMipmaps = mips[i];
      });
      target.scissorTest = false;
      target.scissor.set(0, 0, width, height);
    }
  }
}
