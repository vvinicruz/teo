/** o compasso e o regulador em telas e aparelhos de mentira: 60 quadros sem desperdiçar nenhum, e a nitidez certa para cada placa. */
import { Compasso, META, Regulador } from '../js/ritmo.js';
import { rng } from '../js/util.js';

let bad = 0;
const check = (ok, msg) => {
  if (!ok) bad++;
  console.log(ok ? '   ✓' : '   ✗', msg);
};

/** desenhos por segundo de uma tela de `hz` cujas chamadas atrasam até `jitter` ms. */
function tela(hz, jitter, round = 0) {
  const r = rng(hz * 31 + jitter);
  const c = new Compasso();
  let last = 0;
  let drawn = 0;
  const total = hz * 20;
  for (let i = 1; i <= total; i++) {
    let t = (i * 1000) / hz + r() * jitter;
    if (round) t = Math.round(t / round) * round;
    if (c.call(t - last)) drawn++;
    last = t;
  }
  return drawn / 20;
}
console.log('compasso');
for (const j of [0, 1, 2, 4]) check(tela(60, j) > 59.9, `tela de 60 hz com atraso de até ${j} ms: ${tela(60, j).toFixed(1)} quadros por segundo`);
check(tela(60, 1, 1) > 59.9, `tela de 60 hz com relógio de 1 ms: ${tela(60, 1, 1).toFixed(1)}`);
check(Math.abs(tela(120, 2) - 60) < 1.5, `tela de 120 hz: ${tela(120, 2).toFixed(1)}`);
check(tela(90, 2) > 88, `tela de 90 hz: ${tela(90, 2).toFixed(1)}`);
check(Math.abs(tela(144, 1) - 72) < 1.5, `tela de 144 hz: ${tela(144, 1).toFixed(1)}`);
check(tela(30, 2) > 29.8, `aparelho limitado a 30: ${tela(30, 2).toFixed(1)}`);

/**
 * aparelho de mentira: cada quadro custa `cost(t)` ms na maior nitidez; o que passa da vez espera a próxima.
 * `probe` = o navegador deixa medir a placa. devolve o que aconteceu em `secs` segundos.
 */
function aparelho({ cost, hz = 60, secs = 60, min = 0.41, probe = false, start = 1, cpu = 3, spike = 0, end = 20 }) {
  const r = rng(77);
  const c = new Compasso();
  const g = new Regulador(min, start);
  const beat = 1000 / hz;
  const out = { late: 0, frames: 0, tail: 0, tailLate: 0, moves: 0, cuts: 0, first: null, scale: 1, half: 0 };
  let busy = 0;
  let last = 0;
  let shown = 0;
  let k = 0;
  while (k * beat < secs * 1000) {
    k++;
    // a fila só guarda um quadro: com a placa atrasada a chamada pula a vez
    while (busy - k * beat > beat) k++;
    const now = k * beat + r() * 1.5;
    const go = c.call(now - last);
    last = now;
    if (!go) continue;
    const ms = now - shown;
    shown = now;
    const s = g.scale;
    let gpu = cost(now / 1000) * (0.3 + 0.7 * s * s) * (0.94 + 0.12 * r());
    if (spike && out.frames % spike === spike - 1) gpu += 22;
    busy = Math.max(busy, now + cpu * 0.5) + gpu;
    if (probe && out.frames % 24 === 0) g.gpu(busy - now);
    const what = g.frame(ms, c.beat * c.stride);
    if (what === 'tamanho') out.moves++;
    if (what === 'corta') out.cuts++;
    if (what === 'metade') out.half++;
    out.frames++;
    const late = ms > META * 1.5;
    if (late) out.late++;
    if (now > (secs - end) * 1000) {
      out.tail++;
      if (late) out.tailLate++;
    }
  }
  out.scale = g.scale;
  out.share = out.tailLate / out.tail;
  return out;
}
const pct = (x) => `${(x * 100).toFixed(1)}%`;
console.log('regulador');
for (const probe of [false, true]) {
  const how = probe ? 'medindo a placa' : 'sem medir a placa';
  for (const ms of [8, 14, 17.5, 22, 30, 40]) {
    const o = aparelho({ cost: () => ms, probe });
    const ideal = Math.min(1, Math.sqrt(Math.max(0, (15.5 / ms - 0.3) / 0.7)));
    const ok = o.share < 0.02 && (o.scale <= 0.42 || o.scale > ideal * 0.8) && o.moves < 12;
    check(ok, `placa que pede ${String(ms).padStart(4)} ms, ${how}: ${pct(o.share)} de quadros atrasados no fim, nitidez ${pct(o.scale)}, ${o.moves} trocas`);
  }
  const hot = aparelho({ cost: (t) => (t < 60 ? 14 : 24), secs: 100, end: 38, probe });
  check(hot.share < 0.02 && hot.scale > 0.55, `aparelho que esquenta no meio, ${how}: 2 s depois já está liso, com ${pct(hot.share)} de atrasos e nitidez ${pct(hot.scale)}`);
  const cool = aparelho({ cost: (t) => (t < 20 ? 26 : 9), secs: 150, probe });
  check(cool.scale > 0.85 && cool.share < 0.02, `aparelho que esfria, ${how}: a nitidez volta a ${pct(cool.scale)}`);
  const gc = aparelho({ cost: () => 9, spike: 150, probe });
  check(gc.scale > 0.95, `um soluço a cada 2,5 s não derruba a nitidez, ${how}: ${pct(gc.scale)}`);
  const low = aparelho({ cost: () => 9, hz: 30, probe });
  check(low.half === 1 && low.scale > 0.95, `aparelho limitado a 30, ${how}: percebe e mantém a nitidez em ${pct(low.scale)}`);
  const drip = aparelho({ cost: () => 8, spike: 35, probe });
  check(drip.scale > 0.95, `soluços que não vêm da placa não derrubam a nitidez para sempre, ${how}: ${pct(drip.scale)}`);
  const weak = aparelho({ cost: () => 120, probe });
  check(weak.cuts > 0 && weak.scale < 0.42, `placa fraca demais, ${how}: chega no menor tamanho e pede para cortar efeitos`);
}
console.log(bad ? `\n${bad} problema(s)` : '\ntudo certo');
process.exit(bad ? 1 : 0);
