/** o que fica guardado no aparelho: quem já jogava não perde nada, e cada veículo tem os seus tempos. */
import assert from 'node:assert/strict';

const caixa = new Map();
globalThis.localStorage = { getItem: (k) => caixa.get(k) ?? null, setItem: (k, v) => caixa.set(k, String(v)), removeItem: (k) => caixa.delete(k) };
const { DEFAULTS, Guarda } = await import('../js/guarda.js');
const KEY = 'rali:v1';
const abre = (dados) => {
  if (dados !== undefined) caixa.set(KEY, typeof dados === 'string' ? dados : JSON.stringify(dados));
  return new Guarda();
};

const casos = {
  'primeira vez: tudo no padrão, de carro': () => {
    caixa.clear();
    assert.deepEqual(new Guarda().data, DEFAULTS);
    assert.equal(DEFAULTS.vehicle, 'carro');
  },
  'quem jogava antes das motos: continua de carro, com os mesmos tempos e ajustes': () => {
    const g = abre({ map: 'mata', route: 'rio', level: 2, paint: 'preto', name: 'ANA', num: '7', camera: 'longe', best: { 'mata/rio': { time: 98.4, position: 2 }, 'serra/bosque': { time: 91.25, position: 1 } } });
    assert.equal(g.data.vehicle, 'carro');
    assert.deepEqual([g.data.map, g.data.route, g.data.level, g.data.paint, g.data.name, g.data.num, g.data.camera], ['mata', 'rio', 2, 'preto', 'ANA', '7', 'longe']);
    assert.deepEqual(g.best('mata', 'rio'), { time: 98.4, position: 2 });
    assert.deepEqual(g.best('serra', 'bosque'), { time: 91.25, position: 1 });
    assert.equal(g.best('mata', 'rio', 'moto'), null);
  },
  'cada veículo tem o seu tempo no mesmo percurso': () => {
    const g = abre({ best: { 'serra/lago': { time: 100, position: 3 } } });
    g.set({ vehicle: 'moto' });
    assert.deepEqual(g.record('serra', 'lago', 105, 2), { first: true, record: true, previous: null });
    g.set({ vehicle: 'caminhonete' });
    assert.equal(g.record('serra', 'lago', 111, 4).first, true);
    assert.deepEqual(['carro', 'moto', 'caminhonete'].map((v) => g.best('serra', 'lago', v).time), [100, 105, 111]);
    // depois de fechar e abrir a página
    const outra = abre();
    assert.equal(outra.data.vehicle, 'caminhonete');
    assert.deepEqual(['carro', 'moto', 'caminhonete'].map((v) => outra.best('serra', 'lago', v).time), [100, 105, 111]);
    outra.set({ vehicle: 'carro' });
    assert.deepEqual(outra.record('serra', 'lago', 99, 4), { first: false, record: true, previous: 100 });
    assert.deepEqual(outra.best('serra', 'lago'), { time: 99, position: 3 });
    assert.deepEqual(outra.record('serra', 'lago', 120, 1), { first: false, record: false, previous: 99 });
    assert.deepEqual(outra.best('serra', 'lago'), { time: 99, position: 1 });
    assert.equal(outra.best('serra', 'lago', 'moto').time, 105);
  },
  'dado estragado ou de outra versão não derruba o jogo': () => {
    for (const ruim of ['{', 'null', '7', '[]', '"oi"']) assert.deepEqual(abre(ruim).data, DEFAULTS);
    const g = abre({ vehicle: 'trator', map: 'lua', route: 'x', best: { 'serra/lago/trator': { time: 50, position: 1 }, 'serra/lago/moto': { time: 'x' }, 'serra/lago': { time: null }, 'mata/rio/moto': { time: 99, position: 40 } } });
    assert.deepEqual([g.data.vehicle, g.data.map, g.data.route], ['carro', DEFAULTS.map, DEFAULTS.route]);
    assert.deepEqual(g.data.best, { 'mata/rio/moto': { time: 99, position: 4 } });
  },
  'quem ficou sem som pela tecla m volta a ouvir, uma vez só': () => {
    const g = abre({ volume: 0 });
    assert.equal(g.data.volume, DEFAULTS.volume);
    // daqui em diante, zero é porque a pessoa quis
    g.set({ volume: 0 });
    assert.equal(abre().data.volume, 0);
    assert.equal(abre({ volume: 0.3 }).data.volume, 0.3);
  },
  'a ajuda que só ligava e desligava vira nível de assistência': () => {
    assert.equal(abre({ help: true }).data.help, 'completa');
    assert.equal(abre({ help: false }).data.help, 'desligada');
    assert.equal(abre({ help: 'leve' }).data.help, 'leve');
    assert.equal(abre({ help: 'turbo' }).data.help, 'completa');
  },
  'a nitidez que o aparelho aguentou volta na próxima vez, e valor estranho é ignorado': () => {
    const g = abre({ sharp: { media: 0.71 } });
    assert.deepEqual(g.data.sharp, { leve: 1, media: 0.71, alta: 1 });
    g.set({ sharp: { ...g.data.sharp, alta: 0.64 } });
    assert.deepEqual(abre().data.sharp, { leve: 1, media: 0.71, alta: 0.64 });
    assert.deepEqual(abre({ sharp: { leve: 0, media: 7, alta: 'x', outra: 0.5 } }).data.sharp, DEFAULTS.sharp);
  },
  'só quem nunca jogou nem escolheu a qualidade tem a placa medida': () => {
    const pronto = (dados) => abre(dados).data.tuned;
    caixa.clear();
    assert.equal(new Guarda().data.tuned, false);
    assert.equal(pronto({ quality: 'media', sharp: { media: 0.8 } }), false);
    assert.equal(pronto({ quality: 'leve' }), true);
    assert.equal(pronto({ quality: 'alta' }), true);
    assert.equal(pronto({ best: { 'serra/lago': { time: 100, position: 3 } } }), true);
    assert.equal(pronto({ tuned: true }), true);
    assert.equal(pronto({ tuned: 'sim', quality: 'turbo' }), false);
  },
  'a medida da placa escolhe a qualidade, e nunca aumenta a nitidez que já tinha baixado': () => {
    const g = abre({ sharp: { leve: 0.7, media: 0.9 } });
    g.tune({ quality: 'leve', sharp: 1 });
    assert.deepEqual([g.data.tuned, g.data.quality, g.data.sharp], [true, 'leve', { leve: 0.7, media: 0.9, alta: 1 }]);
    g.tune({ quality: 'leve', sharp: 0.5 });
    const outra = abre();
    assert.deepEqual([outra.data.tuned, outra.data.quality, outra.data.sharp.leve], [true, 'leve', 0.5]);
  },
  'depois que a placa cai, volta na leve. se já era leve, na menor nitidez': () => {
    const g = abre({ quality: 'alta', best: { 'mata/rio': { time: 98.4, position: 2 } }, cash: 900 });
    g.ease();
    assert.deepEqual([g.data.quality, g.data.sharp], ['leve', { leve: 1, media: 1, alta: 1 }]);
    g.ease();
    assert.deepEqual([g.data.quality, g.data.sharp], ['leve', { leve: 0.5, media: 1, alta: 1 }]);
    // o resto não muda
    assert.deepEqual([abre().best('mata', 'rio'), abre().data.cash], [{ time: 98.4, position: 2 }, 900]);
  },
  'página derrubada enquanto abria: a próxima vem mais leve, uma vez só. se terminou de abrir, nada muda': () => {
    const g = abre({ quality: 'media', best: { 'mata/rio': { time: 98.4, position: 2 } } });
    g.opening(true);
    g.opening(false);
    assert.equal(abre().data.quality, 'media');
    g.opening(true);
    assert.equal(abre().data.quality, 'leve');
    assert.deepEqual([abre().data.quality, abre().data.sharp.leve], ['leve', 1]);
    g.opening(true);
    assert.equal(abre().data.sharp.leve, 0.5);
    assert.deepEqual(abre().best('mata', 'rio'), { time: 98.4, position: 2 });
  },
  'navegador sem armazenamento: vale enquanto a página estiver aberta': () => {
    const certo = globalThis.localStorage;
    const nao = () => {
      throw new Error('bloqueado');
    };
    globalThis.localStorage = { getItem: nao, setItem: nao, removeItem: nao };
    const g = new Guarda();
    g.opening(true);
    g.opening(false);
    g.ease();
    assert.equal(g.data.quality, 'leve');
    g.set({ vehicle: 'moto' });
    g.record('chapada', 'poeira', 88, 1);
    assert.equal(g.best('chapada', 'poeira').time, 88);
    assert.equal(g.best('chapada', 'poeira', 'carro'), null);
    globalThis.localStorage = certo;
  },
};

let bad = 0;
for (const [nome, caso] of Object.entries(casos)) {
  try {
    caso();
    console.log('  ✓', nome);
  } catch (e) {
    bad++;
    console.log('  ✗', nome, '\n   ', e.message.split('\n').slice(0, 12).join('\n    '));
  }
}
console.log(bad ? `${bad} problema(s)` : 'tempos e ajustes ok');
process.exit(bad ? 1 : 0);
