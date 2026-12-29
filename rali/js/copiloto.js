/** o navegador: transforma o percurso na lista de avisos que aparece (e pode ser falada) durante a corrida. */
import { HAZARDS } from './routes.js';

const SEV = { 1: 'grampo', 2: 'muito fechada', 3: 'fechada', 4: 'média', 5: 'aberta' };
const SAY = { 1: 'grampo', 2: 'dois', 3: 'três', 4: 'quatro', 5: 'cinco' };
const TIP = {
  gelo: 'segure a direção reta', poca: 'água na pista', areia: 'não alivie', salto: 'segura que vai voar',
  lago: 'freie bem antes de virar', vau: 'entre devagar', monte: '', rola: '', mega: 'pé embaixo e volante reto', lombada: 'alivie ou decole',
};

/** `side` no obstáculo: -1 = vem da esquerda, então o caminho livre é a direita. */
const free = (h) => (h.side < 0 ? 'direita' : 'esquerda');

export function buildCalls(track) {
  const calls = [];
  for (const n of track.notes) {
    const left = n.kind === 'L';
    const where = left ? 'esquerda' : 'direita';
    // na cidade a curva fechada é uma esquina
    const tight = track.city ? 'esquina' : 'grampo';
    calls.push({
      s: n.s, end: n.s + n.len * 0.6, kind: 'curva', left, sev: n.sev, angle: n.angle, title: n.sev === 1 ? `${tight} à ${where}` : `${where} ${SEV[n.sev]}`,
      tip: '', say: n.sev === 1 ? `${tight} ${where}` : `${where} ${SAY[n.sev]}`,
    });
  }
  for (const h of track.hazards) {
    const info = HAZARDS[h.type];
    if (!info) continue;
    const dodge = info.block || h.type === 'monte';
    calls.push({
      s: h.s - (h.span ?? 0), end: h.s + (h.span ?? 6), kind: 'perigo', type: h.type, hazard: h, block: info.block, title: info.label,
      left: dodge ? h.side > 0 : null, tip: dodge ? `vá pela ${free(h)}` : TIP[h.type] ?? '',
      say: dodge ? `${info.label}, vá pela ${free(h)}` : info.label,
    });
  }
  return calls.sort((a, b) => a.s - b.s);
}

export class Copiloto {
  constructor(track) {
    this.calls = buildCalls(track);
    this.i = 0;
    this.spoken = -1;
  }

  /** aviso atual e o seguinte, conforme a distância e a velocidade. */
  update(s, speed) {
    const { calls } = this;
    while (this.i < calls.length && s > calls[this.i].end) this.i++;
    while (this.i > 0 && s < calls[this.i - 1].s - 5) this.i--;
    const lead = 34 + Math.max(speed, 8) * 3.4;
    const now = calls[this.i];
    if (!now || now.s - s > lead) return null;
    const next = calls[this.i + 1];
    const fresh = this.spoken !== this.i;
    this.spoken = this.i;
    return { now, dist: Math.max(0, now.s - s), next: next && next.s - now.end < 75 && next.s - s < lead + 60 ? next : null, fresh };
  }

  reset() {
    this.i = 0;
    this.spoken = -1;
  }
}
