/** a página pede todos os módulos de uma vez, sem esquecer nem sobrar nenhum, e todo percurso tem os retratos dos três veículos. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAPS } from '../js/routes.js';
import { FROTA } from '../js/veiculos.js';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const pagina = readFileSync(join(raiz, 'index.html'), 'utf8');
let bad = 0;
const check = (ok, msg, list = []) => {
  if (!ok) bad++;
  console.log(ok ? '   ✓' : '   ✗', msg, ok ? '' : list.join(' '));
};
const only = (a, b) => [...a].filter((x) => !b.has(x));

/** tudo que o jogo importa, a partir do primeiro módulo. */
const used = new Set();
const visit = (file) => {
  const name = relative(raiz, file);
  if (used.has(name)) return;
  used.add(name);
  if (name.startsWith('vendor')) return;
  for (const m of readFileSync(file, 'utf8').matchAll(/^(?:import|export)[^'"]*from ['"](\.[^'"]+)['"]/gm)) visit(join(dirname(file), m[1]));
};
visit(join(raiz, 'js/main.js'));
const asked = new Set([...pagina.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]));
check(!only(used, asked).length, `a página pede de uma vez os ${used.size} módulos`, only(used, asked));
check(!only(asked, used).length, 'nenhum módulo pedido à toa', only(asked, used));

const own = new Set(['js', 'js/gfx'].flatMap((d) => readdirSync(join(raiz, d)).filter((f) => f.endsWith('.js')).map((f) => `${d}/${f}`)));
check(!only(own, used).length, 'nenhum módulo esquecido na pasta', only(own, used));

/** o safari só entende estes dois trechos do ios 16.4 em diante, e um deles já impede o jogo de começar num iphone mais velho. */
const strict = [...used].filter((f) => /\bstatic\s*\{|\(\?<[=!]/.test(readFileSync(join(raiz, f), 'utf8')));
check(!strict.length, 'o safari do ios 15 consegue ler tudo', strict);

const refs = [...pagina.matchAll(/(?:href|src|srcset)="([^"#:]+)"/g)].map((m) => m[1]);
const lost = refs.filter((f) => !existsSync(join(raiz, f)));
check(!lost.length, 'todo arquivo citado na página existe', lost);

const want = new Set(MAPS.flatMap((m) => m.routes.flatMap((r) => FROTA.flatMap((v) => ['p', 'd'].map((k) => `${[m.id, r.id, ...(v.id === 'carro' ? [] : [v.id]), k].join('-')}.jpg`)))));
const have = new Set(readdirSync(join(raiz, 'img')));
check(!only(want, have).length, `os ${want.size} retratos estão na pasta`, only(want, have));
check(!only(have, want).length, 'nenhum retrato sobrando', only(have, want));

console.log(bad ? `\n${bad} problema(s)` : '\narquivos ok');
process.exit(bad ? 1 : 0);
