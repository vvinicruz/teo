/** monta o cenário de um percurso em etapas, avisando o progresso de verdade para a tela de carregamento. */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { MAPS } from '../routes.js';
import { populate } from '../world.js';
import { Flora } from './flora.js';
import { Props } from './props.js';
import { buildMountains, buildRibbon, buildTerrain, groundMaterials } from './ground.js';
import { makeTextures } from './textures.js';
import { SKIES } from './sky.js';

/** cor média do chão de cada mapa: é a luz que rebate de baixo para cima. */
const ALBEDO = { serra: [0.8, 0.83, 0.88], mata: [0.2, 0.15, 0.075], chapada: [0.55, 0.34, 0.2] };

const DEPTH_VS = 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const DEPTH_FS = `precision highp float;
out vec4 o;
void main() { float d = gl_FragCoord.z * 255.0; o = vec4(floor(d) / 255.0, fract(d), 0.0, 1.0); }`;

export const depthMaterial = (extra = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: DEPTH_VS, fragmentShader: DEPTH_FS, ...extra });

export class Stage {
  constructor(view, track) {
    this.view = view;
    this.track = track;
    this.group = new THREE.Group();
    this.shade = new THREE.Group();
    this.back = new THREE.Group();
    view.main.add(this.group);
    view.casters.add(this.shade);
    view.mirrored.add(this.back);
    this.trash = [];
  }

  /** gerador: cada `yield` devolve [fração pronta, o que está sendo feito]. */
  * build() {
    const { view, track } = this;
    const { map, route } = track;
    const mapIndex = MAPS.indexOf(map);
    const preset = SKIES[route.sky];
    const heads = !!preset.night;
    yield [0.04, 'acendendo o céu'];
    view.setLight(route.sky, ALBEDO[map.id], route.seed, track.y[track.startS] - 2);
    yield [0.16, 'espalhando as árvores'];
    this.world = populate(track, view.q.trees);
    yield [0.3, map.id === 'serra' ? 'cobrindo tudo de neve' : map.id === 'mata' ? 'molhando o barro' : 'levantando a poeira'];
    const tex = makeTextures(view.renderer, view.quad, mapIndex, view.q.tex, view.aniso);
    this.tex = tex;
    const own = { ...view.own };
    for (const k of ['side', 'road', 'rock']) {
      own[`u${k[0].toUpperCase()}${k.slice(1)}`] = { value: tex[k].texture };
      own[`u${k[0].toUpperCase()}${k.slice(1)}N`] = { value: tex[`${k}N`].texture };
    }
    this.ground = groundMaterials(view.G, own, mapIndex, { heads, blockers: view.q.blockers, taps: view.q.taps });
    yield [0.42, 'abrindo a estrada'];
    buildRibbon(track, this.group, this.ground.road);
    yield [0.5, 'subindo o morro'];
    for (const f of buildTerrain(track, this.group, this.ground.land, this.world.shade)) yield [0.5 + f * 0.16, 'subindo o morro'];
    // o chão também faz sombra nele mesmo
    const depth = depthMaterial({ side: THREE.DoubleSide });
    this.trash.push(depth);
    for (const m of [...this.group.children]) {
      if ((m.userData.near ?? 0) > 260) continue;
      const c = new THREE.Mesh(m.geometry, depth);
      c.matrixAutoUpdate = false;
      this.shade.add(c);
    }
    yield [0.68, 'desenhando o horizonte'];
    this.mountains = buildMountains(track, this.group, this.ground.far, view.light.sun);
    const mm = new THREE.Mesh(this.mountains.geometry, this.ground.far);
    mm.frustumCulled = false;
    mm.matrixAutoUpdate = false;
    this.back.add(mm);
    yield [0.76, 'plantando a mata'];
    this.flora = new Flora(view, map.id, mapIndex, this.world, { heads });
    view.caster = (which, c, wx, wy) => this.flora.cast(c, wx, wy);
    yield [0.9, 'espalhando obstáculos'];
    this.props = new Props(view, map.id, mapIndex, track, this.world, tex, this.flora, { heads });
    yield [0.96, 'chamando a torcida'];
  }

  /** devolve as placas derrubadas neste quadro. */
  update(camera, cars, dt) {
    this.flora.update(camera);
    return this.props.update(camera, cars, dt);
  }

  dispose() {
    this.flora?.dispose();
    this.props?.dispose();
    for (const g of [this.group, this.shade, this.back]) {
      g.traverse((o) => o.geometry?.dispose());
      g.removeFromParent();
    }
    if (this.ground) for (const m of Object.values(this.ground)) m.dispose();
    for (const t of Object.values(this.tex ?? {})) t.dispose();
    for (const m of this.trash) m.dispose();
    this.view.caster = null;
  }
}
