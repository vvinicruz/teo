/**
 * tira do próprio jogo os retratos que aparecem enquanto o cenário carrega (pasta img/).
 * rode de novo quando mudar o visual de um percurso ou de um veículo. precisa do playwright instalado.
 * aceita, em qualquer ordem, nomes de mapa, de percurso e de veículo: node ferramentas/retratos.mjs serra moto
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAPS } from '../js/routes.js';
import { FROTA } from '../js/veiculos.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const raiz = fileURLToPath(new URL('..', import.meta.url));
const TIPO = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/\/$/, '/index.html');
  try {
    const file = await readFile(join(raiz, path));
    res.writeHead(200, { 'content-type': TIPO[extname(path)] ?? 'application/octet-stream' }).end(file);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok) => server.listen(0, ok));
const casa = `http://localhost:${server.address().port}/`;

const FORMATOS = [['p', 390, 844, 1.75, true], ['d', 1440, 900, 1, false]];
const pedido = process.argv.slice(2);
/** o que foi pedido pelo nome nesta lista; sem pedido nenhum, a lista toda. */
const escolhe = (lista) => {
  const dito = lista.filter((x) => pedido.includes(x.id));
  return dito.length ? dito : lista;
};
// quem pede só o percurso não precisa dizer o mapa dele
const onde = MAPS.filter((m) => m.routes.some((r) => pedido.includes(r.id)));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const map of onde.length ? onde : escolhe(MAPS)) {
  for (const route of escolhe(map.routes)) for (const veiculo of escolhe(FROTA)) {
    for (const [nome, width, height, deviceScaleFactor, celular] of FORMATOS) {
      const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor, hasTouch: celular, isMobile: celular });
      const page = await ctx.newPage();
      await page.addInitScript((s) => localStorage.setItem('rali:v1', s), JSON.stringify({ map: map.id, route: route.id, vehicle: veiculo.id, quality: 'alta', tuned: true }));
      await page.goto(casa);
      await page.waitForFunction(() => window.rali?.jogo?.live, null, { timeout: 120000 });
      await page.addStyleTag({ content: '#folha, .marca, #hud, #toque, #foto { visibility: hidden !important; animation: none !important; }' });
      await page.evaluate(() => {
        const { jogo } = window.rali;
        const { view } = jogo;
        jogo.tick = () => {};
        view.locked = true;
        view.scale = 1;
        view.apply();
        // sem grão: ele só engorda o arquivo
        view.post.grade.uniforms.uLens.value.y = 0;
        const { draw } = jogo;
        jogo.draw = () => {};
        for (let i = 0; i < 60; i++) {
          jogo.time += 1 / 30;
          jogo.step(1 / 30, 16);
        }
        jogo.draw = draw;
        for (let i = 0; i < 4; i++) {
          jogo.time += 1 / 60;
          jogo.step(1 / 60, 16);
        }
        view.renderer.getContext().finish();
      });
      // o carro fica sem o nome dele no arquivo, como antes de existirem os outros
      const arquivo = `${[map.id, route.id, ...(veiculo.id === 'carro' ? [] : [veiculo.id]), nome].join('-')}.jpg`;
      const foto = await page.screenshot({ path: join(raiz, 'img', arquivo), type: 'jpeg', quality: 78, timeout: 120000 });
      console.log(arquivo, `${Math.round(foto.length / 1024)} KB`);
      await ctx.close();
    }
  }
}
await browser.close();
server.close();
