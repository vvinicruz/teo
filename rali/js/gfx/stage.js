/** monta o cenário de um percurso em etapas, avisando o progresso de verdade para a tela de carregamento. */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { MAPS } from '../routes.js';
import { populate } from '../world.js';
import { Bandeirada } from './bandeira.js';
import { Cidade } from './cidade.js';
import { Flora } from './flora.js';
import { textAtlas } from './kit.js';
import { Mobilia } from './mobilia.js';
import { Props } from './props.js';
import { Rua } from './transito.js';
import { buildMountains, buildRibbon, buildTerrain, groundMaterials } from './ground.js';
import { STILL_FS } from './glsl.js';
import { makeTextures, retire } from './textures.js';
import { SKIES } from './sky.js';

/** cor média do chão de cada mapa: é a luz que rebate de baixo para cima. */
const ALBEDO = { serra: [0.8, 0.83, 0.88], mata: [0.2, 0.15, 0.075], chapada: [0.55, 0.34, 0.2], rio: [0.34, 0.32, 0.29] };
const WASH = { serra: 'cobrindo tudo de neve', mata: 'molhando o barro', chapada: 'levantando a poeira', rio: 'assentando a pedra portuguesa' };

/** como a noite é iluminada neste percurso: vira o `HEADS` dos shaders. */
export const lights = (track, preset) => (!preset.night ? 0 : track.city ? 2 : 1);

const DEPTH_VS = 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

export class Stage {
  constructor(view, track) {
    this.view = view;
    this.track = track;
    this.group = new THREE.Group();
    this.shade = new THREE.Group();
    this.back = new THREE.Group();
    /** sombra de quem anda na rua. */
    this.moving = new THREE.Group();
    view.main.add(this.group);
    view.still.add(this.shade);
    view.mirrored.add(this.back);
    view.casters.add(this.moving);
    this.trash = [];
  }

  /** gerador: cada `yield` devolve [fração pronta, o que está sendo feito]. o que vai para a placa de vídeo passa pela `vez`. */
  async * build(vez) {
    const { view, track } = this;
    const { map, route } = track;
    const mapIndex = MAPS.indexOf(map);
    const preset = SKIES[route.sky];
    /** 0 = de dia, 1 = noite só com os faróis, 2 = noite com os postes da cidade. */
    const heads = lights(track, preset);
    this.text = textAtlas();
    const gale = !!preset.gale;
    yield [0.04, 'acendendo o céu'];
    await view.setLight(vez, route.sky, ALBEDO[map.id], route.seed, track.y[track.startS] - 2);
    yield [0.16, 'espalhando as árvores'];
    this.world = populate(track, view.q.trees);
    const wash = WASH[map.id];
    yield [0.22, wash];
    for await (const f of this.skins(mapIndex, vez)) yield [0.22 + f * 0.2, wash];
    const { tex } = view.skins;
    const own = { ...view.own };
    for (const k of ['side', 'road', 'rock']) {
      own[`u${k[0].toUpperCase()}${k.slice(1)}`] = { value: tex[k].texture };
      own[`u${k[0].toUpperCase()}${k.slice(1)}N`] = { value: tex[`${k}N`].texture };
    }
    this.ground = groundMaterials(view.G, own, mapIndex, { heads, blockers: view.q.blockers, taps: view.q.taps, gale });
    if (track.city) yield * this.town(tex, { heads, gale, mapIndex });
    else yield * this.country(gale);
    for (const k of this.mountains) {
      k.twin = new THREE.Mesh(k.mesh.geometry, this.ground.far);
      k.twin.frustumCulled = false;
      k.twin.matrixAutoUpdate = false;
      k.twin.renderOrder = 5;
      this.back.add(k.twin);
    }
    yield [0.76, track.city ? 'plantando as amendoeiras' : 'plantando a mata'];
    this.flora = new Flora(view, map.id, mapIndex, this.world, { heads });
    await this.flora.bake(vez);
    yield [0.9, 'espalhando obstáculos'];
    this.props = new Props(view, map.id, mapIndex, track, this.world, tex, this.flora, { heads, text: this.text });
    this.fiscal = new Bandeirada(view, track, {
      defines: { MAP: mapIndex, BLOCKERS: view.q.blockers, TAPS: view.q.taps, ...(heads ? { HEADS: heads } : {}) },
      uniforms: { uText: { value: this.text }, uGlow: { value: 0.35 }, uWet: view.own.uWet, uCarA: view.own.uCarA },
    });
    view.caster = (q) => {
      this.flora.cast(q);
      this.props.cast(q);
      this.mobilia?.shadow(q);
    };
    view.mover = (q) => this.props.move(q);
    yield [0.96, 'chamando a torcida'];
  }

  /** estrada, terreno e montanhas dos mapas de natureza. */
  * country(gale) {
    const { view, track } = this;
    yield [0.42, 'abrindo a estrada'];
    buildRibbon(track, this.group, this.ground.road);
    yield [0.5, 'subindo o morro'];
    for (const f of buildTerrain(track, this.group, this.ground.land, this.world.shade)) yield [0.5 + f * 0.16, 'subindo o morro'];
    // o chão também faz sombra nele mesmo
    const depth = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: DEPTH_VS, fragmentShader: STILL_FS, side: THREE.DoubleSide });
    this.trash.push(depth);
    const box = new THREE.Box3();
    for (const m of [...this.group.children]) {
      if ((m.userData.near ?? 0) > 260) continue;
      const c = new THREE.Mesh(m.geometry, depth);
      c.matrixAutoUpdate = false;
      this.shade.add(c);
      m.geometry.computeBoundingBox();
      box.union(m.geometry.boundingBox);
    }
    view.span(box);
    yield [0.68, 'desenhando o horizonte'];
    // na nevasca e no vento de areia o horizonte nunca aparece
    this.mountains = gale ? [] : buildMountains(track, this.group, this.ground.far, view.light.sun);
  }

  /** ruas, calçadão, praia e prédios de copacabana. */
  * town(tex, { heads, mapIndex }) {
    const { view, track } = this;
    const { q } = view;
    yield [0.42, 'asfaltando a avenida'];
    const defines = { MAP: mapIndex, BLOCKERS: q.blockers, TAPS: q.taps, ...(heads ? { HEADS: heads } : {}) };
    this.city = new Cidade(view, track, this.world, tex, this.ground.far, { defines, trash: this.trash });
    const words = (f) => (f < 0.4 ? 'asfaltando a avenida' : f < 0.85 ? 'subindo os prédios' : 'enchendo o mar');
    const it = this.city.build(this.group, this.shade);
    let r = it.next();
    for (; !r.done; r = it.next()) yield [0.42 + r.value * 0.32, words(r.value)];
    this.mountains = r.value;
    const { trash, group, shade: still } = this;
    this.mobilia = new Mobilia(view, track, this.world, this.text, { defines, trash, own: view.own, group, still, night: !!heads });
    this.rua = new Rua(view, { defines, trash, group, casters: this.moving, lamps: heads ? 1 : view.light.sun.y < 0.3 ? 0.6 : 0, count: 16 });
    const box = new THREE.Box3();
    for (const m of this.shade.children) {
      if (m.geometry.isInstancedBufferGeometry) continue;
      m.geometry.computeBoundingBox();
      box.union(m.geometry.boundingBox);
    }
    view.span(box);
  }

  /** as texturas do chão são do mapa, não do percurso: só refaz quando o mapa muda. */
  async * skins(mapIndex, vez) {
    const { view } = this;
    if (view.skins?.mapIndex === mapIndex) return;
    for (const t of Object.values(view.skins?.tex ?? {})) t.dispose();
    view.skins = null;
    const tex = {};
    try {
      yield * makeTextures(vez, view.quad, mapIndex, view.q.tex, view.aniso, tex);
      view.skins = { mapIndex, tex };
    } finally {
      // parou no meio: o que já estava pronto não fica esquecido na memória
      if (!view.skins) for (const t of Object.values(tex)) t.dispose();
    }
  }

  /** devolve as placas derrubadas neste quadro. `race` = a corrida, e `intro` = a tomada da apresentação que está passando, se houver. */
  update(camera, race, dt, intro = null) {
    const { cars, traffic } = race;
    this.flora.update(camera);
    this.horizon(camera);
    this.mobilia?.update(camera);
    this.rua?.update(traffic?.cars ?? [], camera, dt);
    this.fiscal.update(camera, dt, { state: race.state, clock: race.clock, cars, intro });
    return this.props.update(camera, cars, dt);
  }

  /** esconde as fatias de montanha fora do campo de visão. vale também para o espelho, que olha para o mesmo lado. */
  horizon(camera) {
    const m = camera.matrixWorld.elements;
    const { x, z } = camera.position;
    const l = Math.hypot(m[8], m[10]) || 1;
    const fx = -m[8] / l;
    const fz = -m[10] / l;
    // folga para a câmera inclinada, que enxerga mais para os lados nos cantos da tela
    const half = Math.atan((Math.tan((camera.fov * Math.PI) / 360) * (camera.aspect + 0.2) * 1.15) / Math.max(l, 0.3)) + 0.05;
    const sn = Math.sin(half);
    const cs = Math.cos(half);
    for (const { mesh, twin, rim } of this.mountains) {
      let left = false;
      let right = false;
      let front = false;
      for (let i = 0; i < rim.length; i += 2) {
        const dx = rim[i] - x;
        const dz = rim[i + 1] - z;
        const along = dx * fx + dz * fz;
        const side = dx * fz - dz * fx;
        front ||= along > 0;
        left ||= side * cs - along * sn < 0;
        right ||= -side * cs - along * sn < 0;
      }
      mesh.visible = front && left && right;
      twin.visible = mesh.visible;
    }
  }

  dispose() {
    this.flora?.dispose();
    this.props?.dispose();
    this.fiscal?.dispose();
    this.city?.dispose();
    this.mobilia?.dispose();
    this.rua?.dispose();
    this.text?.dispose();
    for (const g of [this.group, this.shade, this.back, this.moving]) {
      g.traverse((o) => o.geometry?.dispose());
      g.removeFromParent();
    }
    retire(this.view.renderer, [...Object.values(this.ground ?? {}), ...this.trash]);
    this.view.caster = null;
    this.view.mover = null;
  }
}
