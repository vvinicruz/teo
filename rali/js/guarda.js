/**
 * guarda no aparelho os ajustes, os veículos, o dinheiro, os melhores tempos e as conquistas.
 * sem permissão do navegador, vale só enquanto a página estiver aberta.
 */
import { NIVEIS } from './ajuda.js';
import { lerCopa } from './campeonato.js';
import { lerHistoria } from './capitulos.js';
import { CONQUISTAS } from './conquistas.js';
import { MODELOS, TIPOS, TODOS, instalados, montar, niveis } from './modelos.js';
import { MAPS } from './routes.js';
import { VEICULOS } from './veiculos.js';
import { VISUAL, lerVisual } from './visual.js';

const KEY = 'rali:v1';
/** começo do endereço de cada fantasma. */
const GHOST = 'rali:f:';
/** existe enquanto o 3d está abrindo. achar isto ao chegar quer dizer que da última vez o aparelho derrubou a página no meio. */
const OPENING = 'rali:abrindo';

const CHOICES = {
  steer: ['arrastar', 'setas'],
  sense: ['leve', 'normal', 'rapida'],
  side: ['direita', 'esquerda'],
  camera: ['perto', 'longe', 'capo'],
  quality: ['leve', 'media', 'alta'],
  help: Object.keys(NIVEIS),
  vehicle: Object.keys(VEICULOS),
  mode: ['corrida', 'treino'],
};

/** os de fábrica são de todo mundo desde o começo. */
const FABRICA = Object.fromEntries(TIPOS.map((t) => [t, MODELOS[t][0].id]));

/** aparelho com 2 gb de memória ou menos já começa na qualidade leve. */
const small = (globalThis.navigator?.deviceMemory ?? 8) <= 2;

export const DEFAULTS = {
  /** versão do que está guardado. */
  v: 2,
  map: 'serra', route: 'bosque', level: 1,
  vehicle: 'carro', name: 'BRAVO', num: '88',
  /** cor, desenho, adesivo, rodas, luz e peças de carroceria em uso, e o que é seu. */
  ...VISUAL,
  steer: 'arrastar', sense: 'normal', side: 'direita', auto: true, help: 'completa',
  camera: 'perto', quality: small ? 'leve' : 'media', volume: 0.8, voice: false, fps: false,
  /** a qualidade já foi escolhida: pela pessoa, pela medida da placa ou porque ela caiu. */
  tuned: false,
  /** corrida ou treino, se o fantasma do seu melhor tempo aparece na pista e se a largada tem a apresentação. */
  mode: 'corrida', ghost: true, intro: true,
  best: {}, taught: false,
  /** o campeonato de cada mapa: o melhor final e o que está em andamento. */
  copas: Object.fromEntries(MAPS.map((m) => [m.id, lerCopa(null, m.id)])),
  /** onde a pessoa está na história. */
  historia: lerHistoria(null),
  /** nitidez que o aparelho aguentou em cada qualidade, de 0 a 1. */
  sharp: { leve: 1, media: 1, alta: 1 },
  /** modelo em uso de cada tipo, os que foram comprados, o nível das peças e dos extras de cada um e o dinheiro (nulo até abrir a conta). */
  models: FABRICA, owned: [], parts: {}, extras: {}, cash: null,
  /** conquistas já alcançadas, e o que vai sendo somado para as outras. `pontos` = de manobra, `melhor` = os de uma corrida só. */
  feitos: [], soma: { metros: 0, desvios: 0, travessias: 0, placas: 0, recordes: 0, pontos: 0, melhor: 0 },
};

/** cada veículo tem os seus tempos. os do carro ficam no endereço antigo, para quem já jogava não perder nada. */
const spot = (map, route, vehicle) => (vehicle === 'carro' ? `${map}/${route}` : `${map}/${route}/${vehicle}`);

/** deixa só o que cabe no aerofólio: letras, números e espaço. */
export const cleanName = (text) => String(text ?? '').normalize('NFC').toUpperCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trimStart().slice(0, 10);
export const cleanNumber = (text) => String(text ?? '').replace(/\D/g, '').slice(0, 2);

function valid(raw) {
  const out = { ...DEFAULTS, ...lerVisual(null), best: {}, sharp: { ...DEFAULTS.sharp }, feitos: [], soma: { ...DEFAULTS.soma }, models: { ...FABRICA }, owned: [], parts: {}, extras: {} };
  if (!raw || typeof raw !== 'object') return out;
  const map = MAPS.find((m) => m.id === raw.map);
  if (map) {
    out.map = map.id;
    out.route = (map.routes.find((r) => r.id === raw.route) ?? map.routes[0]).id;
  }
  if ([0, 1, 2].includes(raw.level)) out.level = raw.level;
  out.copas = Object.fromEntries(MAPS.map((m) => [m.id, lerCopa(raw.copas?.[m.id], m.id)]));
  out.historia = lerHistoria(raw.historia);
  for (const [k, list] of Object.entries(CHOICES)) if (list.includes(raw[k])) out[k] = raw[k];
  Object.assign(out, lerVisual(raw));
  // antes a ajuda só ligava e desligava
  if (raw.help === false) out.help = 'desligada';
  for (const k of ['auto', 'voice', 'fps', 'taught', 'ghost', 'intro']) if (typeof raw[k] === 'boolean') out[k] = raw[k];
  for (const k of CHOICES.quality) if (raw.sharp?.[k] >= 0.2 && raw.sharp[k] <= 1) out.sharp[k] = raw.sharp[k];
  if (Array.isArray(raw.feitos)) out.feitos = CONQUISTAS.filter((c) => raw.feitos.includes(c.id)).map((c) => c.id);
  for (const k of Object.keys(out.soma)) if (Number.isFinite(raw.soma?.[k]) && raw.soma[k] > 0) out.soma[k] = raw.soma[k];
  if (Array.isArray(raw.owned)) out.owned = TODOS.filter((m) => m.price && raw.owned.includes(m.id)).map((m) => m.id);
  for (const t of TIPOS) {
    const id = raw.models?.[t];
    if (out.owned.includes(id) && MODELOS[t].some((m) => m.id === id)) out.models[t] = id;
  }
  for (const m of TODOS) {
    if (m.price && !out.owned.includes(m.id)) continue;
    const n = niveis(raw.parts?.[m.id]);
    if (n.some(Boolean)) out.parts[m.id] = n;
    const x = instalados(raw.extras?.[m.id]);
    if (x.some(Boolean)) out.extras[m.id] = x;
  }
  if (Number.isFinite(raw.cash) && raw.cash >= 0) out.cash = Math.floor(raw.cash);
  if (Number.isFinite(raw.volume)) out.volume = Math.min(1, Math.max(0, raw.volume));
  // até a versão 1 a tecla m gravava o volume zero, e o jogo abria mudo para sempre
  if (!(raw.v >= 2) && out.volume === 0) out.volume = DEFAULTS.volume;
  if (typeof raw.name === 'string') out.name = cleanName(raw.name).trim() || DEFAULTS.name;
  if (typeof raw.num === 'string') out.num = cleanNumber(raw.num) || DEFAULTS.num;
  for (const m of MAPS) {
    for (const r of m.routes) {
      for (const v of CHOICES.vehicle) {
        const key = spot(m.id, r.id, v);
        const b = raw.best?.[key];
        if (b && Number.isFinite(b.time) && b.time > 5) out.best[key] = { time: b.time, position: b.position === null ? null : Math.min(4, Math.max(1, b.position | 0)) };
      }
    }
  }
  // quem mudou a qualidade ou já terminou uma corrida assim está bem servido: não precisa medir a placa
  out.tuned = raw.tuned === true || (CHOICES.quality.includes(raw.quality) && raw.quality !== 'media') || Object.keys(out.best).length > 0;
  return out;
}

export class Guarda {
  constructor(extra = {}) {
    let raw = null;
    try {
      raw = JSON.parse(localStorage.getItem(KEY));
    } catch {
      // navegador sem armazenamento: segue com o padrão
    }
    this.data = valid({ ...raw, ...extra });
    /** fantasmas já lidos ou gravados agora: valem mesmo quando o navegador não deixa guardar. */
    this.ghosts = new Map();
    let cut = false;
    try {
      cut = localStorage.getItem(OPENING) !== null;
    } catch {
      // idem
    }
    if (cut) {
      this.opening(false);
      this.ease();
    }
  }

  /** avisa que o 3d está abrindo, ou que já abriu. */
  opening(on) {
    try {
      if (on) localStorage.setItem(OPENING, '1');
      else localStorage.removeItem(OPENING);
    } catch {
      // idem
    }
  }

  /** por onde a medida da placa mandou começar. */
  tune({ quality, sharp }) {
    const old = this.data.sharp;
    this.set({ tuned: true, quality, sharp: { ...old, [quality]: Math.min(old[quality], sharp) } });
  }

  /** a placa não aguentou: a próxima abertura é na qualidade leve e, se já era, na menor nitidez. */
  ease() {
    const { quality, sharp } = this.data;
    this.set({ tuned: true, quality: 'leve', sharp: { ...sharp, leve: quality === 'leve' ? 0.5 : sharp.leve } });
  }

  set(patch) {
    Object.assign(this.data, patch);
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // idem
    }
  }

  /** é seu: veio de fábrica ou foi comprado. */
  owns(id) {
    return this.data.owned.includes(id) || Object.values(FABRICA).includes(id);
  }

  /** o veículo pronto para correr, com o modelo escolhido e as peças dele. `id` = outro modelo, para só olhar. */
  ride(type = this.data.vehicle, id = this.data.models[type]) {
    return montar(type, id, this.data.parts[id], this.data.extras[id]);
  }

  /** melhor tempo no percurso com o veículo escolhido agora, ou com outro. */
  best(map, route, vehicle = this.data.vehicle) {
    return this.data.best[spot(map, route, vehicle)] ?? null;
  }

  /** melhor colocação no percurso, com qualquer veículo. nulo = nunca correu ali, ou só treinou. */
  place(map, route) {
    let p = null;
    for (const v of CHOICES.vehicle) {
      const b = this.best(map, route, v);
      if (b?.position && (p === null || b.position < p)) p = b.position;
    }
    return p;
  }

  /** anota o resultado do veículo escolhido. no treino a posição é nula. devolve se foi recorde e qual era o tempo anterior. */
  record(map, route, time, position) {
    const old = this.best(map, route);
    const faster = !old || time < old.time;
    const places = [old?.position, position].filter(Boolean);
    const best = { time: faster ? time : old.time, position: places.length ? Math.min(...places) : null };
    this.set({ best: { ...this.data.best, [spot(map, route, this.data.vehicle)]: best } });
    return { first: !old, record: faster, previous: old?.time ?? null };
  }

  /** a corrida gravada do veículo escolhido neste percurso, ou nulo. fica fora do resto porque é grande e só serve na pista. */
  ghost(map, route, vehicle = this.data.vehicle) {
    const key = GHOST + spot(map, route, vehicle);
    if (!this.ghosts.has(key)) {
      let raw = null;
      try {
        raw = JSON.parse(localStorage.getItem(key));
      } catch {
        // nada guardado, ou texto estragado
      }
      this.ghosts.set(key, raw);
    }
    return this.ghosts.get(key);
  }

  /** guarda a corrida gravada, se for mais rápida do que a que já estava lá. */
  haunt(map, route, raw) {
    const old = this.ghost(map, route);
    if (!raw || old?.time <= raw.time) return false;
    const key = GHOST + spot(map, route, this.data.vehicle);
    this.ghosts.set(key, raw);
    try {
      localStorage.setItem(key, JSON.stringify(raw));
    } catch {
      // sem espaço ou sem permissão: vale até fechar a página
    }
    return true;
  }
}

/** 83.27 -> 1:23,3 */
export const clock = (t) => {
  if (t === null || t === undefined) return '–';
  const d = Math.max(0, Math.floor(t * 10 + 1e-6));
  return `${Math.floor(d / 600)}:${String(Math.floor(d / 10) % 60).padStart(2, '0')},${d % 10}`;
};
