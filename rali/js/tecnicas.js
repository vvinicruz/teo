/**
 * as 12 técnicas do vídeo, uma por uma.
 *
 * cada técnica pode ser ligada ou desligada com o jogo rodando. a troca sai do carro como uma onda
 * verde: de um lado da onda o mundo está sem a técnica, do outro já está com ela.
 */
import { fitTo } from './camera.js';
import { VEICULOS } from './veiculos.js';

/**
 * `shot` = câmera presa ao carro: [direita, altura, frente] em metros. `pin` = o ponto que a linha mostra na tela, e
 * `duas` = esse ponto na moto, que tem as rodas no meio. `{brilho}` vira a lataria ou o plástico, conforme o veículo.
 */
export const TECNICAS = [
  {
    name: 'ruído procedural', en: 'procedural noise', line: 'o papel branco vira neve', mata: 'o papel pardo vira barro', chapada: 'o papel liso vira terra',
    shot: { at: [2.15, 1.0, -3.4], to: [2.0, 0.5, 6], fov: 56, slide: [0.1, 0.1, 0.8] }, pin: [2.5, 0, 2.6],
  },
  {
    name: 'mapa de normais', en: 'normal map', line: 'a marca do pneu afunda',
    shot: { at: [-2.3, 1.15, -5.6], to: [-0.5, 0.1, -2.4], fov: 50, slide: [0.7, -0.25, 0.7] }, pin: [-0.77, 0, -2.7], duas: [0, 0, -1.9],
  },
  {
    name: 'mapa de rugosidade', en: 'roughness map', line: 'o gelo brilha, a borracha não', mata: 'a poça brilha, a borracha não', chapada: '{brilho} brilha, a borracha não',
    shot: { at: [2.75, 0.62, 3.1], to: [0.85, 0.42, 1.1], see: [0.95, 0.12, 1.27], fov: 42, slide: [0.2, 0, -0.9], steady: 1 }, pin: [0.93, 0.5, 1.27], duas: [0.06, 0.6, 0.9],
  },
  {
    name: 'oclusão de ambiente', en: 'ambient occlusion', line: 'sombra debaixo das árvores', chapada: 'sombra no pé do paredão',
    shot: { at: [1.6, 1.5, 1.5], to: [9.5, 1.1, 17], fov: 50, slide: [0.5, 0, 0] }, pin: [8.6, 0, 15],
  },
  {
    name: 'céu hdri', en: 'hdri sky', line: 'chega o fim de tarde', mata: 'o céu acende a mata', chapada: 'o céu acende a chapada',
    shot: { at: [0.9, 1.5, -7.6], to: [0.5, 3.5, 8], fov: 64, slide: [-0.3, 0.3, 0] }, pin: null,
  },
  {
    name: 'sombras suaves', en: 'soft shadows', line: 'a floresta deita na estrada', chapada: 'o paredão deita na estrada',
    shot: { at: [0.4, 9.4, -5.4], to: [0.2, 0, 5.2], fov: 56, slide: [0, -1, 0.6] }, pin: [0.4, 0, 6.6],
  },
  {
    name: 'reflexo planar', en: 'planar reflection', line: 'o lago vira espelho', mata: 'o rio vira espelho',
    shot: { at: [3.7, 0.72, -3.5], to: [0.5, 0.42, 1.4], see: [0.95, 0.12, 0], fov: 50, slide: [-0.2, 0.05, 0.7] }, pin: [1.5, 0, 0.3],
  },
  {
    name: 'dispersão de luz', en: 'subsurface scattering', line: 'a neve acende por dentro', mata: 'a folha acende por dentro', chapada: 'a folha acende por dentro',
    shot: { at: [3.1, 1.15, -2.2], to: [4.6, 0.55, 8], fov: 50, slide: [0.2, 0, 0.5] }, pin: [5.7, 0.55, 6.5],
  },
  {
    name: 'partículas', en: 'particles', line: 'neve voando de cada roda', mata: 'barro voando de cada roda', chapada: 'poeira subindo de cada roda',
    shot: { at: [2.75, 0.62, -4.3], to: [0.5, 0.5, -0.4], see: [0.95, 0.12, -1.3], fov: 50, slide: [0, 0, 0.6], steady: 1 }, pin: [0.9, 0.3, -1.5], duas: [0.05, 0.22, -1.05],
  },
  {
    name: 'luz volumétrica', en: 'volumetric light', line: 'o farol ganha facho',
    shot: { at: [2.0, 1.0, 7.0], to: [0.1, 0.75, 0.8], see: [0.7, 0.3, 2], fov: 46, slide: [0.5, -0.1, -0.7], steady: 1 }, pin: [0.56, 0.74, 2.02], duas: [0, 1.04, 0.68],
  },
  {
    name: 'desfoque de movimento', en: 'motion blur', line: 'agora parece rápido',
    shot: { at: [2.5, 0.85, -4.9], to: [0.6, 0.85, 5], see: [0.95, 0.2, -1.3], fov: 64, slide: [0, 0, 0.3], steady: 1 }, pin: null,
  },
  {
    name: 'correção de cor', en: 'color grade', line: 'o jogo vira filme',
    shot: { at: [-3.4, 1.05, 4.7], to: [0, 0.68, 0.2], see: [-0.95, 0.15, 1.27], fov: 46, slide: [-0.4, 0, -3.4], steady: 1 }, pin: null,
  },
];

export const lineOf = (t, mapId, kind) => (t[mapId] ?? t.line).replace('{brilho}', kind.shine);
const pinOf = (t, kind) => (!kind.spec.half && t.duas) || (t.pin && fitTo(kind, t.pin));

const REACH = 430;

export class Tecnicas {
  constructor() {
    this.on = new Array(12).fill(true);
    this.t = -1;
    this.view = null;
  }

  attach(view) {
    this.view = view;
    this.set(this.on);
  }

  get count() {
    return this.on.reduce((n, v) => n + (v ? 1 : 0), 0);
  }

  /** muda tudo de uma vez, sem onda. */
  set(next) {
    this.on = next.map(Boolean);
    this.finish();
  }

  /** muda com a onda saindo de `at`. */
  wave(next, at) {
    if (!this.view) return this.set(next);
    this.finish();
    const { G, fxOn } = this.view;
    next.forEach((v, i) => {
      G.uFxA.value[i] = this.on[i] ? 1 : 0;
      G.uFxB.value[i] = v ? 1 : 0;
      fxOn[i] = this.on[i] || v ? 1 : 0;
    });
    this.on = next.map(Boolean);
    this.t = 0;
    G.uWave.value.set(at.x, at.y, at.z, 0.01);
  }

  toggle(i, at) {
    this.wave(this.on.map((v, k) => (k === i ? !v : v)), at);
  }

  update(dt) {
    if (this.t < 0) return;
    this.t += dt;
    const r = 1.5 + REACH * (this.t / 1.55) ** 2.5;
    if (r > REACH) this.finish();
    else this.view.G.uWave.value.w = r;
  }

  finish() {
    this.t = -1;
    if (!this.view) return;
    const { G, fxOn } = this.view;
    G.uWave.value.w = -1;
    this.on.forEach((v, i) => {
      G.uFxA.value[i] = G.uFxB.value[i] = fxOn[i] = v ? 1 : 0;
    });
  }
}

const INTRO = 2.7;
const EACH = 2.85;
const OUTRO = 5.2;

/** o filme: começa sem nenhuma técnica e liga uma por vez, com o mesmo enquadramento do vídeo. */
export class Filme {
  constructor(tecnicas, mapId, kind = VEICULOS.carro) {
    this.fx = tecnicas;
    this.mapId = mapId;
    this.kind = kind;
    this.t = 0;
    this.at = -2;
    this.length = INTRO + TECNICAS.length * EACH + OUTRO;
    tecnicas.set(new Array(12).fill(false));
  }

  /** `origin` = de onde sai a onda. devolve o que mostrar: { title, line, en, shot, k, pin, done }. */
  update(dt, origin) {
    this.t += dt;
    const { fx, t } = this;
    if (t < INTRO) return { title: 'sem nenhuma técnica', line: 'só forma e cor chapada', key: 'antes', shot: null, k: 0 };
    const i = Math.floor((t - INTRO) / EACH);
    if (i < TECNICAS.length) {
      const k = (t - INTRO) / EACH - i;
      const it = TECNICAS[i];
      if (k > 0.16 && !fx.on[i]) fx.wave(fx.on.map((v, j) => v || j === i), origin);
      return { title: it.name, line: lineOf(it, this.mapId, this.kind), en: it.en, key: i, shot: it.shot, k, pin: k > 0.2 && k < 0.94 ? pinOf(it, this.kind) : null };
    }
    const k = t - INTRO - TECNICAS.length * EACH;
    if (k < 1.7) {
      if (fx.count) fx.set(new Array(12).fill(false));
      return { title: 'antes', line: `a mesma estrada, ${this.kind.same}`, key: 'x', shot: null, k: 0 };
    }
    if (!fx.count) fx.wave(new Array(12).fill(true), origin);
    return { title: 'depois', line: 'as doze técnicas juntas', key: 'y', shot: null, k: 0, done: t >= this.length };
  }
}
