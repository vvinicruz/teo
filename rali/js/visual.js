/**
 * personalização: cor, desenho da lataria, adesivo, rodas, luz embaixo e peças de carroceria. aqui fica o que existe, quanto
 * custa, quem libera e o que cada modelo aceita. só dados e contas: quem desenha é gfx/, quem mostra é garagem.js.
 * `price` = quanto custa (zero = de todo mundo); `rival` = só depois de vencer aquela pessoa na história.
 */

/** a = cor principal, b = cor do desenho, c = cor clara das placas, rim = roda que acompanha. */
export const CORES = [
  { id: 'limao', name: 'limão', a: '#7ed321', b: '#16341a', c: '#f2f5ea', rim: '#f4f4f0', price: 0 },
  { id: 'laranja', name: 'laranja', a: '#ff6a13', b: '#20242c', c: '#fff4e4', rim: '#f4f4f0', price: 0 },
  { id: 'amarelo', name: 'amarelo', a: '#ffc400', b: '#12306b', c: '#ffffff', rim: '#e9b200', price: 0 },
  { id: 'turquesa', name: 'turquesa', a: '#17c3b2', b: '#0d2f47', c: '#fdf6e8', rim: '#f4f4f0', price: 0 },
  { id: 'preto', name: 'preto', a: '#1b1d22', b: '#c9a24b', c: '#f3ead6', rim: '#c9a24b', price: 0 },
  { id: 'rubi', name: 'rubi', a: '#b3121d', b: '#16171b', c: '#fff6ee', rim: '#f4f4f0', price: 200 },
  { id: 'ceu', name: 'céu', a: '#3aa0f0', b: '#0c2350', c: '#ffffff', rim: '#f4f4f0', price: 200 },
  { id: 'rosa', name: 'rosa', a: '#ff4f8b', b: '#2a1030', c: '#fff2f7', rim: '#f4f4f0', price: 200 },
  { id: 'roxo', name: 'roxo', a: '#5d24c9', b: '#f7c531', c: '#fbf4ff', rim: '#f7c531', price: 200 },
  { id: 'gelo', name: 'gelo', a: '#eef0ec', b: '#1557d6', c: '#ffffff', rim: '#2a2c30', price: 200 },
  { id: 'musgo', name: 'musgo', a: '#4d5c33', b: '#1d2417', c: '#ece6d0', rim: '#26282a', price: 200 },
  { id: 'vinho', name: 'vinho', a: '#560d20', b: '#d8b46a', c: '#f7ecd9', rim: '#d8b46a', price: 200 },
  { id: 'geada', name: 'geada', a: '#a9d8f7', b: '#1c5fb8', c: '#ffffff', rim: '#f4f4f0', rival: 'tico' },
  { id: 'mare', name: 'maré', a: '#ff6b57', b: '#0b3c49', c: '#fff6ea', rim: '#0b3c49', rival: 'lana' },
  { id: 'couro', name: 'couro', a: '#e9dcc4', b: '#6b3417', c: '#fff9ec', rim: '#a8631f', rival: 'tonho' },
  { id: 'onca', name: 'onça', a: '#eda327', b: '#1a120a', c: '#fff3d6', rim: '#1f1a15', rival: 'jaci' },
  { id: 'noite', name: 'noite', a: '#15181e', b: '#e21b2d', c: '#ffffff', rim: '#e21b2d', rival: 'caio' },
];

/** desenhos da lataria. `n` = o número que o shader conhece; `mini` = o desenho em 60 por 36, para o cartão da garagem. */
const quadros = () => {
  let d = '';
  for (let i = 0; i < 10; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2 === 0 && (i * 7 + j * 5) % 11 < 11 - i) d += `M${i * 6} ${j * 6}h6v6h-6z`;
  return d;
};
const ondas = () => [4, 16, 28].map((y) => `M0 ${y}q7.5 -7 15 0t15 0t15 0t15 0v6q-7.5 7 -15 0t-15 0t-15 0t-15 0z`).join('');
export const DESENHOS = [
  { id: 'fabrica', name: 'de fábrica', n: 0, price: 0, mini: 'M4 36L17 0h9L13 36zM19 36L32 0h4L23 36z' },
  { id: 'liso', name: 'liso', n: 1, price: 0, mini: '' },
  { id: 'corrida', name: 'faixas', n: 2, price: 300, mini: 'M0 9h60v7H0zM0 20h60v7H0z' },
  { id: 'metade', name: 'meio a meio', n: 3, price: 300, mini: 'M0 0h22l18 36H0z' },
  { id: 'xadrez', name: 'xadrez', n: 4, price: 500, mini: quadros() },
  { id: 'raio', name: 'raio', n: 5, price: 600, mini: 'M60 5L33 13l5 6L0 33l24-6-4-7L60 14z' },
  { id: 'camuflada', name: 'camuflada', n: 7, price: 600, mini: 'M4 6c8-6 14 0 20-1s6 7-2 9-6 7-13 5S-2 11 4 6zM34 2c9-3 18-1 22 5s-3 9-9 8-8 4-14 1-6-12 1-14zM16 25c7-4 12-1 17 0s7 8 0 10H12c-4-3-2-8 4-10zM46 24c5-3 12-2 14 1v11H44c-4-4-2-10 2-12z' },
  { id: 'chamas', name: 'chamas', n: 6, price: 800, mini: 'M60 0v36H34c7-1 10-3 13-5-12 1-24-1-34-6 11 1 20 0 28-3C28 21 15 17 2 8c15 5 28 6 40 3-6-3-10-6-12-11z' },
  { id: 'geada', name: 'geada', n: 8, rival: 'tico', mini: 'M0 36V26l4-8 5 13 5-22 6 20 5-13 5 15 6-26 6 24 5-14 5 13 5-17 3 9v16z' },
  { id: 'onda', name: 'calçadão', n: 9, rival: 'lana', mini: ondas() },
  { id: 'malhada', name: 'malhada', n: 10, rival: 'tonho', mini: 'M0 0h15c3 7-2 11-8 10S0 6 0 0zM27 5c8-4 16 1 14 8s-10 7-15 4-5-9 1-12zM48 14c6-2 12 1 12 4v12c-7 2-13 0-15-5s-2-9 3-11zM8 22c7-3 15 0 15 6s-4 8-10 8H5C1 32 2 25 8 22z' },
  { id: 'onca', name: 'onça', n: 11, rival: 'jaci', mini: 'M7 4c5-3 10 0 9 4l-3-1c0-2-3-3-5-1l-1 4-3-1c0-2 1-4 3-5zM26 14c5-3 10 0 9 5l-3-1c0-3-3-4-5-2l-1 4-3-1c0-2 1-4 3-5zM45 5c5-3 10 0 9 5l-3-1c0-3-3-4-5-2l-1 4-3-1c0-2 1-4 3-5zM9 23c5-3 10 0 9 5l-3-1c0-3-3-4-5-2l-1 4-3-1c0-2 1-4 3-5zM45 24c5-3 10 0 9 5l-3-1c0-3-3-4-5-2l-1 4-3-1c0-2 1-4 3-5zM28 29c4-2 8 0 8 4l-3-1c-1-1-3-1-4 1l-3-1c0-1 1-2 2-3z' },
  { id: 'vento', name: 'vento', n: 12, rival: 'caio', mini: 'M0 3h34l8 2-8 2H0zM0 11h18l6 1.5-6 1.5H0zM0 18h46l8 2.5-8 2.5H0zM0 27h26l8 2-8 2H0z' },
];

const TAU = Math.PI * 2;
const n1 = (v) => v.toFixed(1);
/** disco redondo em volta de um ponto. */
const disco = (x, y, r, h = r) => `M${n1(x - r)} ${y}a${r} ${h} 0 1 0 ${r * 2} 0a${r} ${h} 0 1 0 ${-r * 2} 0z`;
/** estrela de `n` pontas. */
const pontas = (n, x, y, R, r) => `M${Array.from({ length: n * 2 }, (_, i) => {
  const a = (i / (n * 2)) * TAU;
  const k = i % 2 ? r : R;
  return `${n1(x + Math.sin(a) * k)} ${n1(y - Math.cos(a) * k)}`;
}).join('L')}z`;
/** gira em volta do meio um desenho feito só de pontos soltos. */
const gira = (pts, graus) => `M${pts.map(([x, y]) => {
  const a = (graus * TAU) / 360;
  return `${n1(50 + x * Math.cos(a) - y * Math.sin(a))} ${n1(50 + x * Math.sin(a) + y * Math.cos(a))}`;
}).join('L')}z`;
const FLOCO = [0, 60, 120, 180, 240, 300].map((g) => gira([[-4, 0], [-4, -20], [-15, -27], [-12, -33], [-4, -28], [-4, -45], [4, -45], [4, -28], [12, -33], [15, -27], [4, -20], [4, 0]], g)).join('');
const FOLHA = [0, 90, 180, 270].map((g) => gira([[0, 0], [-10, -8], [-19, -21], [-19, -33], [-12, -41], [-4, -40], [0, -34], [4, -40], [12, -41], [19, -33], [19, -21], [10, -8]], g)).join('');

/** adesivos: camadas de [cor, desenho] em 100 por 100. a borda branca de adesivo recortado é feita por quem desenha. */
export const ADESIVOS = [
  { id: 'nenhum', name: 'sem adesivo', price: 0, art: [] },
  { id: 'estrela', name: 'estrela', price: 0, art: [['#ffc21a', pontas(5, 50, 53, 47, 20)], ['#ff8f00', pontas(5, 50, 53, 24, 10)]] },
  { id: 'raio', name: 'raio', price: 200, art: [['#ffd400', 'M60 3L18 56h27l-9 41 46-56H54z']] },
  { id: 'trevo', name: 'trevo', price: 200, art: [['#1d7a33', 'M50 52l6-3c2 18 8 32 18 42l-8 5C55 84 50 68 50 52z'], ['#36b553', FOLHA], ['#1d7a33', disco(50, 50, 6)]] },
  { id: 'fogo', name: 'fogo', price: 200, art: [['#f5481b', 'M53 3c6 17 26 27 26 55 0 23-14 38-30 38S19 83 19 62c0-16 11-23 14-37 5 6 9 11 9 19 8-9 13-23 11-41z'], ['#ffd21f', 'M50 48c3 9 14 15 14 29 0 11-7 17-15 17s-15-6-15-17c0-8 6-12 8-19 2 4 3 6 3 9 4-5 6-12 5-19z']] },
  { id: 'pimenta', name: 'pimenta', price: 200, art: [['#dd2419', 'M29 24c-9 20-2 54 53 69-17-19-14-50-22-68-8-9-24-10-31-1z'], ['#2f9a3e', 'M40 21C39 10 47 5 57 5l2 7c-6 1-9 4-10 10l8 5c-8 4-19 4-27 0z']] },
  { id: 'olho', name: 'olho grego', price: 300, art: [['#15399c', disco(50, 50, 46)], ['#ffffff', disco(50, 50, 31)], ['#55b4ff', disco(50, 50, 21)], ['#0b0d12', disco(50, 50, 10)]] },
  { id: 'brasil', name: 'brasil', price: 300, art: [['#149a3b', 'M6 20h88v60H6z'], ['#ffd41f', 'M50 25l38 25-38 25-38-25z'], ['#1d3c9c', disco(50, 50, 14.5)], ['#ffffff', 'M36 47c10-2 20 1 28 8l-2 4c-8-7-17-9-26-8z']] },
  { id: 'coroa', name: 'coroa', price: 400, art: [['#f5b921', 'M12 72L7 28l23 20L50 14l20 34 23-20-5 44z'], ['#cf860a', 'M12 77h76v12H12z'], ['#e23b3b', disco(50, 60, 6)], ['#2f7fe0', disco(29, 63, 4.5) + disco(71, 63, 4.5)]] },
  { id: 'caveira', name: 'caveira', price: 400, art: [['#f4f1e6', 'M50 6C26 6 10 23 10 45c0 14 7 23 17 28v14c0 4 3 6 6 6h34c3 0 6-2 6-6V73c10-5 17-14 17-28C90 23 74 6 50 6z'], ['#15171b', `${disco(34, 47, 11.5, 12.5)}${disco(66, 47, 11.5, 12.5)}M50 58l-6 11h12zM37 78h3.5v15H37zM48.2 78h3.5v15h-3.5zM59.5 78H63v15h-3.5z`]] },
  { id: 'floco', name: 'floco', rival: 'tico', art: [['#1f6fd0', FLOCO], ['#cdeaff', disco(50, 50, 7)]] },
  { id: 'onda', name: 'onda', rival: 'lana', art: [['#ffb52e', disco(76, 26, 15)], ['#0a8f9c', 'M4 84C4 42 28 16 60 18c22 1 35 17 32 34-7-10-19-12-27-6-10 8-4 23 14 23 7 0 13-3 17-8v23z'], ['#ffffff', 'M20 84c0-26 13-46 35-50-15 10-22 28-20 50z']] },
  { id: 'chifre', name: 'chifre', rival: 'tonho', art: [['#f2e4c6', 'M5 14c-2 25 9 39 31 39l2-11C24 41 17 32 15 14zM95 14c2 25-9 39-31 39l-2-11c14-1 21-10 23-28z'], ['#7a3e1c', 'M33 38h34l9 18-14 38H38L24 56z'], ['#e3b08a', 'M39 74h22l-4 20H43z'], ['#1a120a', `${disco(38, 57, 4)}${disco(62, 57, 4)}${disco(46, 83, 2.5)}${disco(54, 83, 2.5)}`]] },
  { id: 'pegada', name: 'pegada', rival: 'jaci', art: [['#eda327', disco(50, 50, 47)], ['#1a120a', `M50 47c-14 0-25 12-25 23 0 9 7 12 12 12s8-3 13-3 8 3 13 3 12-3 12-12c0-11-11-23-25-23z${disco(24, 45, 7.5, 10.5)}${disco(40, 28, 7.5, 11)}${disco(60, 28, 7.5, 11)}${disco(76, 45, 7.5, 10.5)}`]] },
  { id: 'asa', name: 'asa', rival: 'caio', art: [['#e21b2d', 'M4 27c25-3 58 0 92-19-7 25-26 36-49 37 18 2 28 0 36-4-8 18-25 23-43 19 12 6 20 6 28 4-10 17-37 16-47-6C14 48 8 38 4 27z']] },
];

/** cor das rodas. sem cor = a que vem com a pintura. */
export const RODAS = [
  { id: 'fabrica', name: 'da pintura', price: 0 },
  { id: 'branca', name: 'branca', color: '#f4f4f0', price: 150 },
  { id: 'preta', name: 'preta', color: '#17181b', price: 150 },
  { id: 'ouro', name: 'ouro', color: '#d99f16', price: 250 },
  { id: 'vermelha', name: 'vermelha', color: '#c81e24', price: 250 },
  { id: 'azul', name: 'azul', color: '#1e5fd0', price: 250 },
  { id: 'verde', name: 'verde', color: '#5fc31a', price: 250 },
  { id: 'rosa', name: 'rosa', color: '#ff4f8b', price: 250 },
];
/** desenho do aro. a moto usa raio de arame em todas. `style` = o número que o shader conhece. */
export const AROS = {
  carro: [
    { id: 'fabrica', name: 'do modelo', price: 0 },
    { id: 'oito', name: 'oito raios', style: 0, price: 300 }, { id: 'estrela', name: 'estrela', style: 1, price: 300 }, { id: 'leque', name: 'leque', style: 2, price: 300 },
    { id: 'disco', name: 'disco', style: 3, price: 450 }, { id: 'favo', name: 'favo', style: 4, price: 450 },
  ],
  caminhonete: [
    { id: 'fabrica', name: 'do modelo', price: 0 },
    { id: 'furos', name: 'oito furos', style: 0, price: 300 }, { id: 'seis', name: 'seis raios', style: 1, price: 300 }, { id: 'anel', name: 'anel de parafuso', style: 2, price: 300 },
    { id: 'disco', name: 'disco', style: 3, price: 450 }, { id: 'trilha', name: 'trilha', style: 4, price: 450 },
  ],
  moto: [],
};

/** luz embaixo do veículo. */
export const LUZES = [
  { id: 'nenhuma', name: 'apagada', price: 0 },
  { id: 'verde', name: 'verde', color: '#5dff2a', price: 500 },
  { id: 'azul', name: 'azul', color: '#1f8bff', price: 500 },
  { id: 'rosa', name: 'rosa', color: '#ff2f9a', price: 500 },
  { id: 'roxa', name: 'roxa', color: '#8b3dff', price: 500 },
  { id: 'laranja', name: 'laranja', color: '#ff7a1a', price: 500 },
  { id: 'branca', name: 'branca', color: '#dcecff', price: 500 },
];

/** peças de carroceria, várias ao mesmo tempo. `icon` = o traço do cartão, em 24 por 24. */
export const KITS = {
  carro: [
    { id: 'milha', name: 'faróis de milha', price: 500, icon: 'M3 17h18M6.5 13.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM12 13.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM17.5 13.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z' },
    { id: 'rack', name: 'bagageiro com estepe', price: 700, icon: 'M3 18h18M5 18v-3h14v3M12 12.5a4 2 0 1 0 0-4 4 2 0 0 0 0 4zM8 10.5v2.5a4 2 0 0 0 8 0v-2.5' },
    { id: 'larga', name: 'para-lamas largos', price: 800, icon: 'M3 18a9 9 0 0 1 18 0M6.5 18a5.5 5.5 0 0 1 11 0M12 18v.1' },
    { id: 'asa', name: 'aerofólio gigante', price: 1000, icon: 'M3 6h18v3H3zM7 9v10M17 9v10M4 19h16' },
  ],
  caminhonete: [
    { id: 'luz', name: 'barra de luz', price: 500, icon: 'M3 9h18v5H3zM7.5 9v5M12 9v5M16.5 9v5M6 5.5L5 3M12 5V2.5M18 5.5L19 3M6 17v3M18 17v3' },
    { id: 'snorkel', name: 'snorkel', price: 600, icon: 'M5 20h6V7a3 3 0 0 1 3-3h4v4h-3v12' },
    { id: 'pranchas', name: 'pranchas e pá', price: 700, icon: 'M4 7h12v3.5H4zM4 13.5h12V17H4zM20 4v11M18 15h4l-.5 4h-3z' },
    { id: 'larga', name: 'para-lamas largos', price: 800, icon: 'M3 18a9 9 0 0 1 18 0M6.5 18a5.5 5.5 0 0 1 11 0M12 18v.1' },
  ],
  moto: [
    { id: 'barra', name: 'barra de proteção', price: 400, icon: 'M7 4c-4 4-4 12 0 16M17 4c4 4 4 12 0 16M7 12h10M9 8h6M9 16h6' },
    { id: 'bolha', name: 'bolha alta', price: 500, icon: 'M7 20C6 12 8 6 13 3c4 5 5 11 4 17M8 14h9' },
    { id: 'rolo', name: 'rolo de viagem', price: 500, icon: 'M6 8h12a4 4 0 0 1 0 8H6a4 4 0 0 1 0-8zM6 8a4 4 0 0 1 0 8M10 8v8M15 8v8M3 20h18' },
    { id: 'baus', name: 'baús de alumínio', price: 800, icon: 'M3 9h7v10H3zM14 9h7v10h-7zM3 12h7M14 12h7M10 6h4v5h-4z' },
  ],
};
/** o que cada modelo já traz de fábrica: a peça da loja não entra de novo. */
const TRAZ = { pipoca: ['rack'], lince: ['milha'], onca: ['luz', 'snorkel'], carcara: ['luz'], trovoada: ['luz'], gaviao: ['bolha'], jaguatirica: ['bolha', 'baus', 'barra', 'rolo'] };
export const traz = (model, id) => !!TRAZ[model]?.includes(id);

/** as partes que dá para personalizar, na ordem da página. `key` = onde a escolha fica guardada. */
export const PARTES = [
  { id: 'cor', name: 'cor', key: 'paint', list: () => CORES },
  { id: 'desenho', name: 'desenho', key: 'art', list: () => DESENHOS },
  { id: 'adesivo', name: 'adesivo', key: 'badge', list: () => ADESIVOS },
  { id: 'kit', name: 'carroceria', key: 'kits', list: (type) => KITS[type] },
  { id: 'roda', name: 'rodas', key: 'rim', list: () => RODAS },
  { id: 'aro', name: 'aro', key: 'aros', list: (type) => AROS[type] },
  { id: 'luz', name: 'luz', key: 'glow', list: () => LUZES },
];
const POR_TIPO = ['kit', 'aro'];

/** nome de cada item na lista do que é seu. o que muda com o tipo de veículo leva o tipo junto. */
export const chave = (part, id, type) => (POR_TIPO.includes(part) ? `${part}:${type}:${id}` : `${part}:${id}`);
/** todos os itens que não são de graça, pelo nome que fica guardado. */
export const ITENS = new Map(PARTES.flatMap((p) => (POR_TIPO.includes(p.id) ? Object.keys(KITS) : ['']).flatMap((type) => p.list(type).filter((x) => x.price || x.rival).map((x) => [chave(p.id, x.id, type), { ...x, part: p.id, type }]))));
export const dono = (items, part, id, type) => {
  const key = chave(part, id, type);
  return !ITENS.has(key) || items.includes(key);
};
/** o que um adversário entrega da identidade dele. */
export const marca = (rival) => [...ITENS].filter(([, x]) => x.rival === rival).map(([key]) => key);

const achar = (list, id) => list.find((x) => x.id === id) ?? list[0];

/** o que muda no que está guardado ao escolher um item. nas peças de carroceria, põe ou tira. */
export function usar(d, part, id, type) {
  if (part === 'kit') {
    const on = d.kits[type];
    return { kits: { ...d.kits, [type]: on.includes(id) ? on.filter((k) => k !== id) : [...on, id] } };
  }
  if (part === 'aro') return { aros: { ...d.aros, [type]: id } };
  return { [PARTES.find((p) => p.id === part).key]: id };
}

/** como cada escolha começa. */
export const VISUAL = { paint: 'limao', art: 'fabrica', badge: 'nenhum', rim: 'fabrica', glow: 'nenhuma', aros: { carro: 'fabrica', caminhonete: 'fabrica' }, kits: { carro: [], caminhonete: [], moto: [] }, items: [] };

/** confere o que estava guardado: só vale o que existe e é da pessoa. */
export function lerVisual(raw) {
  const items = Array.isArray(raw?.items) ? [...ITENS.keys()].filter((k) => raw.items.includes(k)) : [];
  const out = { items, aros: {}, kits: {} };
  const pick = (part, list, v, type) => (list.some((x) => x.id === v) && dono(items, part, v, type) ? v : list[0].id);
  for (const [part, key, list] of [['cor', 'paint', CORES], ['desenho', 'art', DESENHOS], ['adesivo', 'badge', ADESIVOS], ['roda', 'rim', RODAS], ['luz', 'glow', LUZES]]) out[key] = pick(part, list, raw?.[key]);
  for (const t of ['carro', 'caminhonete']) out.aros[t] = pick('aro', AROS[t], raw?.aros?.[t], t);
  for (const t of Object.keys(KITS)) out.kits[t] = KITS[t].filter((k) => Array.isArray(raw?.kits?.[t]) && raw.kits[t].includes(k.id) && dono(items, 'kit', k.id, t)).map((k) => k.id);
  return out;
}

/** as peças escolhidas que entram neste modelo. */
export const pecasDe = (kits, type, model) => (kits?.[type] ?? []).filter((id) => !traz(model, id));

/** tudo que o desenho precisa saber da aparência. `d` = as escolhas, como ficam guardadas. */
export function aparencia(d, type, model) {
  const { a, b, c, rim } = achar(CORES, d.paint);
  return {
    a, b, c, rim: achar(RODAS, d.rim).color ?? rim, art: achar(DESENHOS, d.art).n, badge: achar(ADESIVOS, d.badge).id,
    style: AROS[type].length ? achar(AROS[type], d.aros?.[type]).style ?? null : null, glow: achar(LUZES, d.glow).color ?? null, kit: pecasDe(d.kits, type, model),
  };
}
export const adesivo = (id) => achar(ADESIVOS, id);
export const cor = (id) => achar(CORES, id);
