/**
 * os retratos da história, desenhados aqui mesmo em traço: um busto de 200 por 220 para cada pessoa, no jeito dos adesivos da garagem.
 *
 * cada um é uma lista de camadas, de trás para a frente: [cor, caminho] pinta, [cor, caminho, largura] risca, e 'cara' é onde
 * entram olhos, nariz e boca, que mudam com o humor. todos olham de frente, com a luz vindo do alto, à esquerda.
 */
import { make, svg } from './svg.js';

/** o mesmo caminho do outro lado do rosto. só para caminhos com comandos absolutos. */
const vira = (d) => d.replace(/([MLCQHVAZ])([^MLCQHVAZ]*)/g, (_, c, rest) => {
  const v = rest.trim().split(/[\s,]+/);
  const x = (k) => { v[k] = +(200 - v[k]).toFixed(1); };
  if (c === 'A') {
    v[4] = 1 - v[4];
    x(5);
  } else if (c !== 'V' && c !== 'Z') v.forEach((_, k) => k % 2 || x(k));
  return c + v.join(' ');
});
/** a mesma camada dos dois lados. */
const dois = (cor, d, w = 0, alfa = 0) => [[cor, d, w, alfa], [cor, vira(d), w, alfa]];
const bola = (x, y, r) => `M${x - r} ${y}A${r} ${r} 0 1 1 ${x + r} ${y}A${r} ${r} 0 1 1 ${x - r} ${y}Z`;

const TINTA = '#1c1613';
const CORPO = 'M12 220C13 194 28 181 60 172C74 168 81 164 82 154H118C119 164 126 168 140 172C172 181 187 194 188 220Z';
const PESCOCO = 'M81 126V158C84 176 116 176 119 158V126Z';
const GOLA = 'M81 140C90 150 110 150 119 140V150C108 162 92 162 81 152Z';
const ORELHA = 'M66 86C57 81 53 88 55 97C57 107 62 112 68 109Z';
const DENTRO = 'M64 92C60 90 58 93 60 99C61 103 63 105 65 104Z';

/** pele, sombra da pele e como é a cara de cada um. */
const PELE = {
  bravo: ['#cf966c', '#ab7350'], zefa: ['#a86f49', '#855236'], tico: ['#edbb95', '#d1946c'], lana: ['#85502f', '#643821'],
  tonho: ['#c08258', '#9a6040'], jaci: ['#b0744b', '#8b5735'], caio: ['#e0ae85', '#c08a62'],
};

const camadas = {
  bravo(antes) {
    const [p, s] = PELE.bravo;
    return [
      ['#1b1f1a', CORPO],
      // ombros e faixa do macacão
      ...dois('#a2e02c', 'M20 198C28 186 42 179 60 173L66 188C48 192 36 200 28 220H12C13 212 15 204 20 198Z'),
      ['#2b312a', 'M78 176L100 192L122 176L130 220H70Z'],
      ['#8d968a', 'M100 192V220', 2.2],
      ['#f2f5ea', 'M136 200H166V211H136Z'], ['#a2e02c', 'M139 203H150V208H139Z'], ['#1b1f1a', 'M153 204.5H163V207H153Z'],
      ...dois(s, ORELHA), ...dois(p, 'M66 88C59 84 56 90 57 97C59 105 63 109 68 107Z'), ...dois(s, DENTRO),
      [p, PESCOCO], [s, GOLA],
      // gola em pé
      ['#141713', 'M72 160C82 176 118 176 128 160L134 174C120 190 80 190 66 174Z'], ['#a2e02c', 'M72 161C82 177 118 177 128 161', 2.6],
      [p, 'M64 82C62 58 80 46 100 46C120 46 138 58 136 82C137 98 135 112 130 123C124 135 111 142 100 142C89 142 76 135 70 123C65 112 63 98 64 82Z'],
      [s, 'M136 82C137 98 135 112 130 123C124 135 111 142 100 142C112 137 121 128 124 115C127 102 127 92 126 80C129 74 133 76 136 82Z', 0, 0.6],
      // barba por fazer
      ['#2a201c', 'M64 94C66 108 68 117 73 126C80 137 91 142 100 142C109 142 120 137 127 126C132 117 134 108 136 94C133 107 130 115 124 119C117 115 109 114 100 116.500C91 114 83 115 76 119C70 115 67 107 64 94Z', 0, 0.22],
      'cara',
      ['#2b221e', 'M61 94C55 66 63 40 92 35C101 29 128 32 137 50C143 62 143 78 139 94L134 90C135 80 132 72 127 67C117 70 104 67 95 60C90 67 80 71 72 71C68 77 66 84 66 90Z'],
      ['#463831', 'M74 50C82 42 92 39 103 40M84 58C92 50 102 47 116 50M112 58C120 57 126 59 131 64', 2.4],
      ...(antes ? [] : [
        ['#a09c96', 'M61 94C58 82 59 73 63 65L69 72C67 78 66 84 66 90Z'], ['#a09c96', 'M139 94C142 82 141 73 137 64L130 70C133 77 135 84 134 90Z'],
        // a cicatriz do acidente corta a sobrancelha
        [p, 'M75 77.500L77 84.500', 3.6], ['#f3cfb2', 'M74.500 75.500L77.800 86.500', 1.300],
      ]),
    ];
  },

  zefa() {
    const [p, s] = PELE.zefa;
    return [
      ['#c9c4bd', bola(100, 27, 17)], ['#a7a199', 'M88 36C92 44 110 44 116 30C120 40 112 45 100 45C94 45 89 41 88 36Z'], ['#aba59d', 'M90 24C96 16 106 16 111 24', 2],
      ['#e8b23c', CORPO], ['#cc9426', 'M136 171C172 181 187 194 188 220H160C160 200 150 184 136 171Z'],
      // jardineira
      ...dois('#3c6ca6', 'M50 175L70 169L80 200L64 203Z'), ['#3c6ca6', 'M62 198H138L142 220H58Z'], ['#31598b', 'M84 206H116V220H84Z'],
      ...dois('#f3d27a', bola(71, 203, 3.6)),
      ...dois(s, ORELHA), ...dois(p, 'M66 88C59 84 56 90 57 97C59 105 63 109 68 107Z'),
      [p, PESCOCO], [s, GOLA], ['#e8b23c', 'M72 164C84 178 116 178 128 164L136 174C122 192 78 192 64 174Z'], ['#cc9426', 'M80 176L100 190L120 176', 2.4],
      [p, 'M65 84C64 62 80 50 100 50C120 50 136 62 135 84C136 102 132 116 125 127C118 137 108 141 100 141C92 141 82 137 75 127C68 116 64 102 65 84Z'],
      [s, 'M135 84C136 102 132 116 125 127C118 137 108 141 100 141C111 136 119 127 122 114C125 102 125 92 124 82C128 76 132 78 135 84Z', 0, 0.6],
      // rugas de quem ri
      ...dois(s, 'M79 110C75 116 75 122 78 127', 2.2), ...dois(s, 'M65 88L70 90M65 95L70 94', 1.8), ['#855236', 'M88 71C95 69 105 69 112 71', 1.8],
      'cara',
      // óculos
      ...dois('#ffffff', bola(82, 93, 13.5), 0, 0.16), ...dois('#2a2523', bola(82, 93, 13.5), 2.6), ['#2a2523', 'M95.5 91C98 88.5 102 88.5 104.5 91', 2.6], ...dois('#2a2523', 'M68.5 91L62 88', 2.6),
      // cabelo e lenço
      ['#d9d5ce', 'M62 90C57 60 74 42 100 42C126 42 143 60 138 90C134 78 124 68 100 66C76 68 66 78 62 90Z'],
      ['#d8342f', 'M60 78C62 54 78 41 100 41C122 41 138 54 140 78C130 64 116 58 100 58C84 58 70 64 60 78Z'],
      ['#b32420', 'M140 78C138 60 128 49 114 43C124 54 126 60 126 65C132 69 136 73 140 78Z'],
      ['#d8342f', 'M100 47C94 36 84 30 78 34C74 40 84 48 100 50C116 48 126 40 122 34C116 30 106 36 100 47Z'], ['#b32420', bola(100, 47, 5)],
      ...['M74 58', 'M86 50', 'M114 50', 'M126 58'].map((m) => ['#ffffff', `${m}h.1`, 4]),
      // lápis atrás da orelha
      ['#f4c430', 'M134 66L148 90', 4.6], ['#2a2523', 'M148.5 91L150 94', 3],
    ];
  },

  tico() {
    const [p, s] = PELE.tico;
    const pelo = [[58, 174, 11], [68, 166, 11], [80, 163, 10], [142, 174, 11], [132, 166, 11], [120, 163, 10], [92, 170, 11], [108, 170, 11], [100, 173, 11]];
    return [
      ['#86c5ee', CORPO], ['#5fa3d3', 'M140 172C172 181 187 194 188 220H164C162 200 154 184 140 172Z'],
      ['#5fa3d3', 'M20 200C40 196 58 200 72 206M100 192V220M128 206C142 200 160 196 180 200', 2.4],
      ['#1c5fb8', 'M128 192H158V206H128Z'], ['#ffffff', 'M143 194.5V203.5M139.1 196.8L146.9 201.2M146.9 196.8L139.1 201.2', 1.6],
      ...dois(s, 'M68 88C60 84 56 90 58 98C60 107 64 111 70 109Z'), ...dois(p, 'M68 90C62 86 59 91 60 98C62 105 65 108 70 107Z'),
      ['#8f4d28', 'M63 78C58 90 60 104 67 110C67 100 69 90 76 82Z'], ['#8f4d28', vira('M63 78C58 90 60 104 67 110C67 100 69 90 76 82Z')],
      [p, 'M83 126V158C86 174 114 174 117 158V126Z'], [s, 'M83 138C91 148 109 148 117 138V150C107 160 93 160 83 151Z'],
      [p, 'M68 84C67 62 82 52 100 52C118 52 133 62 132 84C133 100 129 113 123 124C117 134 108 139 100 139C92 139 83 134 77 124C71 113 67 100 68 84Z'],
      [s, 'M132 84C133 100 129 113 123 124C117 134 108 139 100 139C110 134 117 125 120 113C122 102 122 92 121 82C125 76 130 78 132 84Z', 0, 0.55],
      // sardas
      ...[[76, 106], [80, 109], [84, 105.5], [88, 109], [112, 109], [116, 105.5], [120, 109], [124, 106], [98, 104], [103, 105.5]].map(([x, y]) => ['#b9754c', `M${x} ${y}h.1`, 2.4]),
      'cara',
      // franja
      ['#8f4d28', 'M72 76C76 92 88 94 95 79C100 92 112 91 114 78C118 88 126 88 128 76Z'], ['#a85f35', 'M80 80C82 86 87 87 91 81M102 80C104 86 109 86 111 80', 1.8],
      // gorro
      ['#1c5fb8', 'M62 72C56 38 78 22 100 22C122 22 144 38 138 72Z'], ['#164c94', 'M138 72C142 48 132 32 118 25C126 38 128 56 126 72Z'],
      ['#ffffff', 'M64 52L74 44L84 52L94 44L104 52L114 44L124 52L136 44', 3.4],
      ['#cfeaff', 'M57 68C60 60 140 60 143 68C146 75 146 82 142 87C126 77 74 77 58 87C54 82 54 75 57 68Z'],
      ['#9fcdec', 'M68 66V79M79 64V77M90 63V76M101 63V76M112 63V76M123 65V78M134 67V81', 2],
      ['#ffffff', bola(100, 18, 12)], ['#cfe3f2', 'M94 27C102 30 111 25 112 16C114 26 106 31 100 30C97 30 95 29 94 27Z'],
      // gola de pelo
      ...pelo.map(([x, y, r]) => ['#d8e6f0', bola(x + 1, y + 2, r)]), ...pelo.map(([x, y, r]) => ['#ffffff', bola(x, y, r - 1.5)]),
    ];
  },

  lana() {
    const [p, s] = PELE.lana;
    const tranca = (d) => [['#241613', d, 9.5], ['#4a2f27', d, 1.6]];
    const atras = ['M64 74C50 98 50 130 44 158', 'M66 74C58 104 60 140 56 172', 'M136 74C150 98 150 130 156 158', 'M134 74C142 104 140 140 144 172'];
    return [
      ...atras.flatMap(tranca),
      ['#0e4655', CORPO], ['#0a3642', 'M140 172C172 181 187 194 188 220H162C162 200 154 184 140 172Z'],
      ['#fff6ea', 'M74 172L100 200L126 172L134 220H66Z'],
      ['#17c3b2', 'M84 212Q88 207 92 212Q96 217 100 212Q104 207 108 212Q112 217 116 212', 2.8],
      // gola da jaqueta
      ...dois('#ff6b57', 'M62 171L77 166L88 198L72 208L60 184Z'), ...dois('#d94f3c', 'M72 208L88 198L86 210L76 220Z'),
      ...dois(s, ORELHA), ...dois(p, 'M66 88C59 84 56 90 57 97C59 105 63 109 68 107Z'),
      [p, PESCOCO], [s, GOLA], [p, 'M80 160C88 178 112 178 120 160L112 186C106 194 94 194 88 186Z'],
      ['#f2b632', 'M82 168C90 182 110 182 118 168', 1.8],
      [p, 'M65 82C64 60 80 48 100 48C120 48 136 60 135 82C136 100 131 114 122 127C115 137 107 141 100 141C93 141 85 137 78 127C69 114 64 100 65 82Z'],
      [s, 'M135 82C136 100 131 114 122 127C115 137 107 141 100 141C110 135 118 126 121 113C124 102 125 92 124 80C128 74 132 76 135 82Z', 0, 0.6],
      ...dois('#d9694f', bola(79, 110, 8), 0, 0.26),
      'cara',
      ['#241613', 'M61 92C50 58 70 32 100 32C130 32 150 58 139 92C137 76 126 62 101 56C76 62 63 76 61 92Z'],
      ['#4a2f27', 'M101 56C88 52 76 54 66 66M101 56C92 44 78 42 66 50M101 56C98 44 90 36 80 36M101 56C112 52 124 54 134 66M101 56C110 44 122 42 134 50M101 56C104 44 112 36 120 36', 1.8],
      // tranças da frente, com contas
      ...tranca('M66 78C56 100 60 120 54 144'), ...tranca('M134 78C144 100 140 120 146 144'),
      ...[[54, 146], [53, 154], [56, 174], [44, 160], [146, 146], [147, 154], [144, 174], [156, 160]].flatMap(([x, y]) => [['#0f8f83', `M${x - 5} ${y - 3}H${x + 5}V${y + 4}H${x - 5}Z`], ['#25d3c1', `M${x - 5} ${y - 3}H${x + 5}V${y + 1}H${x - 5}Z`]]),
      ...dois('#f2b632', bola(64, 121, 9), 3),
    ];
  },

  tonho() {
    const [p, s] = PELE.tonho;
    const xadrez = [];
    for (let x = 81; x < 122; x += 9.5) xadrez.push(`M${x} 186V220`);
    for (let y = 194; y < 220; y += 10) xadrez.push(`M76 ${y}H124`);
    return [
      ['#d9cbb0', CORPO], ['#b8432f', xadrez.join(''), 2.8],
      // colete de couro
      ...dois('#6b3a1c', 'M10 220C12 194 28 181 58 172L70 169L86 220Z'), ...dois('#8a5129', 'M58 172L70 169L86 220H79Z'), ...dois('#4e2811', 'M30 204H54', 2.2),
      ...dois(s, 'M62 86C54 81 50 88 52 97C54 107 59 112 65 109Z'), ...dois(p, 'M62 88C56 84 53 90 54 97C56 105 60 109 65 107Z'),
      [p, 'M78 126V158C82 178 118 178 122 158V126Z'], [s, 'M78 140C89 151 111 151 122 140V150C110 163 90 163 78 152Z'],
      ['#d9cbb0', 'M70 162L98 184L84 204L62 174Z'], ['#d9cbb0', 'M130 162L102 184L116 204L138 174Z'], ['#b8432f', 'M72 170L90 194M128 170L110 194', 3],
      ['#3a1f10', 'M100 184V212', 2.6], ['#d8b46a', bola(100, 186, 5.5)], ['#8c6a2c', bola(100, 186, 2.4)],
      ['#a39c92', 'M61 74C58 88 60 100 64 108L71 100V74Z'], ['#a39c92', vira('M61 74C58 88 60 100 64 108L71 100V74Z')],
      [p, 'M63 82C62 60 80 48 100 48C120 48 138 60 137 82C139 100 137 113 132 123C125 136 112 142 100 142C88 142 75 136 68 123C63 113 61 100 63 82Z'],
      [s, 'M137 82C139 100 137 113 132 123C125 136 112 142 100 142C113 137 122 128 126 114C128 102 128 92 127 80C131 74 135 76 137 82Z', 0, 0.6],
      // rugas de sol
      ...dois(s, 'M64 92L70 93M64 99L70 97M74 104C77 107 82 108 86 107', 2), ...dois(s, 'M78 108C74 114 73 120 75 126', 2),
      'cara',
      // bigode
      ['#8f887e', 'M100 113C90 105 74 111 64 127C77 133 92 130 100 121C108 130 123 133 136 127C126 111 110 105 100 113Z'],
      ['#cfc9bf', 'M100 113C91 106 76 111 66 125C79 128 92 126 100 118C108 126 121 128 134 125C124 111 109 106 100 113Z'],
      ['#a39c92', 'M92 114C86 114 79 118 75 122M108 114C114 114 121 118 125 122', 1.8],
      // chapéu
      ['#4e2811', 'M22 66C44 80 72 77 100 77C128 77 156 80 178 66C168 84 136 85 100 85C64 85 32 84 22 66Z'],
      ['#96562a', 'M60 66C58 34 70 18 84 21C92 22 96 27 100 27C104 27 108 22 116 21C130 18 142 34 140 66Z'], ['#7a4420', 'M140 66C142 40 134 24 122 21C128 34 129 52 127 66Z'], ['#7a4420', 'M100 27C98 36 98 42 100 48', 2.4],
      ['#5c3014', 'M59 56C76 63 124 63 141 56L141 68C124 74 76 74 59 68Z'], ...[70, 85, 115, 130].map((x) => ['#d8b46a', `M${x} ${x === 70 || x === 130 ? 64.5 : 67}h.1`, 3.4]), ['#d8b46a', 'M100 62L102.2 66L106.6 66.6L103.4 69.6L104.2 74L100 71.8L95.8 74L96.6 69.6L93.4 66.6L97.8 66Z'],
      ['#a8632f', 'M18 60C34 54 48 70 100 70C152 70 166 54 182 60C184 74 148 82 100 82C52 82 16 74 18 60Z'], ['#c47b41', 'M20 61C36 57 50 72 100 72C150 72 164 57 180 61', 2],
    ];
  },

  jaci() {
    const [p, s] = PELE.jaci;
    return [
      // rabo de cavalo, caído no ombro
      ['#17151a', 'M128 96C150 108 160 140 156 184C154 200 142 204 136 194C142 170 140 140 122 118Z'], ['#38343f', 'M140 118C150 138 152 160 149 186', 2.2], ['#ff7a1a', 'M134 134.500L150 128.500', 6.5],
      ['#31503b', CORPO],
      // colete do resgate
      ...dois('#ff7a1a', 'M18 220C20 198 36 184 62 174L74 170L92 220Z'), ...dois('#d95f0a', 'M80 186L92 220H86L72 172L74 170Z'),
      ...dois('#f4f7e6', 'M26 198L83 194L85 204L22 208Z'), ...dois('#c9f22e', 'M22 208L85 204L86 207L21 211.5Z'),
      ['#1b1a1c', 'M46 172H60V194H46Z'], ['#4b4a4e', 'M49 176H57V182H49Z'], ['#1b1a1c', 'M50 172V160', 2.6], ['#1b1a1c', 'M60 188C70 192 72 204 66 220', 2.2],
      ...dois(s, ORELHA), ...dois(p, 'M66 88C59 84 56 90 57 97C59 105 63 109 68 107Z'),
      [p, PESCOCO], [s, GOLA], ['#31503b', 'M72 164C84 180 116 180 128 164L132 176C118 194 82 194 68 176Z'], ['#263f2f', 'M74 168C86 183 114 183 126 168', 2.4],
      [p, 'M64 82C63 60 80 49 100 49C120 49 137 60 136 82C137 98 134 110 127 122C119 134 109 141 100 141C91 141 81 134 73 122C66 110 63 98 64 82Z'],
      [s, 'M136 82C137 98 134 110 127 122C119 134 109 141 100 141C111 135 120 125 123 112C125 102 126 92 125 80C129 74 133 76 136 82Z', 0, 0.6],
      ...dois('#c96a4a', bola(79, 109, 8), 0, 0.2),
      'cara',
      ['#17151a', 'M61 100C50 62 70 36 100 36C130 36 150 62 139 100C139 84 134 72 118 60C108 66 84 70 74 76C66 82 63 90 61 100Z'],
      ['#38343f', 'M118 60C104 54 84 56 70 68M118 58C104 46 86 46 72 54M120 58C128 60 134 68 137 78', 2],
      ...dois('#f3d27a', bola(63, 112, 2.6)),
    ];
  },

  caio() {
    const [p, s] = PELE.caio;
    return [
      ['#1a1e27', CORPO], ['#12151c', 'M140 172C172 181 187 194 188 220H162C162 200 154 184 140 172Z'],
      ...dois('#e21b2d', 'M20 197C30 186 44 179 62 173L65 179C48 185 34 194 25 206Z'), ...dois('#2c3342', 'M34 204C44 196 54 192 66 189', 2.4),
      ['#f3f5f7', 'M80 172L100 204L120 172Z'],
      ...dois(s, ORELHA), ...dois(p, 'M66 88C59 84 56 90 57 97C59 105 63 109 68 107Z'),
      [p, 'M82 126V160C86 184 114 184 118 160V126Z'], [s, 'M82 142C91 152 109 152 118 142V152C108 164 92 164 82 154Z'],
      // gola alta, aberta
      ...dois('#12151c', 'M70 158L62 174L88 214L98 206L80 176Z'), ...dois('#e21b2d', 'M70 158L80 176L98 206', 2.6),
      [p, 'M66 80C65 58 81 46 100 46C119 46 135 58 134 80C135 98 132 113 126 125C119 138 109 144 100 144C91 144 81 138 74 125C68 113 65 98 66 80Z'],
      [s, 'M134 80C135 98 132 113 126 125C119 138 109 144 100 144C111 138 119 129 122 115C125 102 125 92 124 78C128 72 132 74 134 80Z', 0, 0.6],
      ['#3b2416', 'M88 132C92 128 108 128 112 132C112 140 106 145 100 145C94 145 88 140 88 132Z', 0, 0.35],
      'cara',
      ['#4b2f1c', 'M62 92C54 56 70 30 104 30C132 30 147 54 138 92C138 78 133 66 122 58C108 54 90 55 78 62C68 69 64 80 62 92Z'],
      ['#7a5232', 'M74 62C80 48 94 40 110 40M82 58C90 48 104 44 120 48M98 55C108 50 120 52 130 62M66 74C68 64 70 58 74 52', 2.2],
      // óculos escuros no alto da cabeça
      ['#0e1016', 'M70 42C78 36 92 36 98 42C98 54 90 60 80 57C73 55 69 50 70 42Z'], ['#0e1016', 'M130 42C122 36 108 36 102 42C102 54 110 60 120 57C127 55 131 50 130 42Z'], ['#0e1016', 'M64 48L72 42M96 42H104M128 42L136 48', 3],
      ['#6f7ddb', 'M76 44C81 41 88 41 92 44L84 52C79 51 76 48 76 44Z'], ['#6f7ddb', 'M108 44C113 41 120 41 124 44L116 52C111 51 108 48 108 44Z'],
    ];
  },
};

/** olhos, sobrancelhas, nariz e boca de cada um. `y` = altura dos olhos, `gap` = do meio até cada olho, `my` = altura da boca. */
const TRACO = {
  bravo: { y: 92, gap: 17.5, w: 9, h: 5.4, iris: '#5b3a20', brow: ['#2b221e', 5.6, 0], nariz: 'M102 92C107 102 110 108 107 112C103 115 97 115 94 112', my: 126, mw: 11 },
  zefa: { y: 93, gap: 18, w: 7.6, h: 4.8, iris: '#4a2c18', brow: ['#c9c4bd', 4.4, -3], nariz: 'M102 95C107 104 109 109 106 112C102 115 97 115 94 112', my: 125, mw: 11 },
  tico: { y: 93, gap: 16.5, w: 9, h: 6.4, iris: '#3f7d54', brow: ['#8f4d28', 4.4, 0], nariz: 'M101 96C105 103 107 108 105 110C102 112.500 98 112.500 96 111', my: 122, mw: 11 },
  lana: { y: 92, gap: 17.5, w: 9.6, h: 6, iris: '#3a2114', brow: ['#241613', 4.4, -1.500], nariz: 'M102 95C106 104 109 108 106 111C102 113.500 97 113.500 93 111', my: 124, mw: 11.5, boca: ['#a83f49', '#c4545c'], cilio: true },
  tonho: { y: 93, gap: 18, w: 8, h: 4.4, iris: '#4a3320', brow: ['#a39c92', 6, -1], nariz: 'M102 93C108 103 112 108 108 112C103 116 96 116 92 112', my: 129, mw: 8 },
  jaci: { y: 92, gap: 18, w: 9.2, h: 5.2, iris: '#2c1a10', brow: ['#17151a', 4.6, -1], nariz: 'M102 94C107 103 110 108 107 111C103 114 97 114 93 111', my: 124, mw: 11, boca: ['#a35345', '#bd6857'], cilio: true },
  caio: { y: 91, gap: 17, w: 8.8, h: 5, iris: '#4f6b7d', brow: ['#4b2f1c', 5, 1], nariz: 'M102 91C107 102 109 108 106 112C102 115 97 115 94 112', my: 125, mw: 11 },
};

/** quanto a sobrancelha desce na ponta de dentro e na de fora, a curva da boca e o tanto que o olho abre. */
const HUMOR = {
  calmo: { in: 0, out: 0, curva: 2.5, abre: 1 },
  riso: { in: -1.500, out: 1, curva: 8, abre: 0.86 },
  serio: { in: 3, out: -1, curva: -0.500, abre: 0.9 },
  triste: { in: -4, out: 2.500, curva: -4.500, abre: 0.84 },
  susto: { in: -5, out: -4, curva: -2, abre: 1.18 },
};

const n = (v) => +v.toFixed(1);

/** desenha os traços do rosto dentro de `g`. fechada ou aberta, a boca que aparece quem escolhe é a página, pelo humor e pela fala. */
function cara(g, id, mood) {
  g.setAttribute('data-humor', mood);
  const t = TRACO[id];
  const m = HUMOR[mood] ?? HUMOR.calmo;
  const [, sombra] = PELE[id];
  const { y, gap, w } = t;
  const h = t.h * m.abre;
  for (const k of [-1, 1]) {
    const x = 100 + k * gap;
    const eye = svg('g', { class: 'olho' }, g);
    svg('path', { fill: '#fdf8f0', d: `M${n(x - w)} ${y + 1}C${n(x - w * 0.5)} ${n(y - h * 1.15)} ${n(x + w * 0.5)} ${n(y - h * 1.15)} ${n(x + w)} ${y + 1}C${n(x + w * 0.5)} ${n(y + h * 0.95)} ${n(x - w * 0.5)} ${n(y + h * 0.95)} ${n(x - w)} ${y + 1}Z` }, eye);
    svg('circle', { cx: x + 0.6, cy: y, r: n(t.h * 0.82), fill: t.iris }, eye);
    svg('circle', { cx: x + 0.6, cy: y, r: n(t.h * 0.4), fill: TINTA }, eye);
    svg('circle', { cx: x - 1.4, cy: n(y - 2), r: 1.5, fill: '#fff' }, eye);
    // a pálpebra, mais pesada do lado de fora
    svg('path', { fill: 'none', stroke: TINTA, 'stroke-width': 2.8, d: `M${n(x - k * (w + 0.4))} ${y + 0.8}C${n(x - k * w * 0.5)} ${n(y - h * 1.2 - 0.6)} ${n(x + k * w * 0.5)} ${n(y - h * 1.2 - 0.6)} ${n(x + k * (w + (t.cilio ? 3.4 : 1.4)))} ${n(y - (t.cilio ? 2 : 0))}` }, eye);
    const [cor, grossa, base] = t.brow;
    const by = y - t.h - 7.5 - (h - t.h);
    svg('path', { fill: 'none', stroke: cor, 'stroke-width': grossa, d: `M${n(x - k * (w - 1))} ${n(by + m.in + base * 0.2)}Q${n(x + k * 2)} ${n(by - 3.4 + (m.in + m.out) * 0.3 + base)} ${n(x + k * (w + 2.4))} ${n(by + 1.500 + m.out)}` }, g);
  }
  svg('path', { fill: 'none', stroke: sombra, 'stroke-width': 3, d: t.nariz }, g);
  const { my, mw } = t;
  const c = m.curva;
  const shut = svg('g', { class: 'boca-fechada' }, g);
  const open = svg('g', { class: 'boca-aberta' }, g);
  const wide = mw + Math.max(0, c) * 0.4;
  if (t.boca) {
    // lábios cheios: o de cima em arco, o de baixo mais claro
    const [cima, baixo] = t.boca;
    svg('path', { fill: baixo, d: `M${n(100 - wide)} ${n(my - c * 0.4)}Q100 ${n(my + c * 0.7 + 1)} ${n(100 + wide)} ${n(my - c * 0.4)}Q100 ${n(my + c * 0.7 + 12)} ${n(100 - wide)} ${n(my - c * 0.4)}Z` }, shut);
    svg('path', { fill: cima, d: `M${n(100 - wide)} ${n(my - c * 0.4)}Q${n(100 - wide * 0.5)} ${n(my - 4.6)} 100 ${n(my - 2.6)}Q${n(100 + wide * 0.5)} ${n(my - 4.6)} ${n(100 + wide)} ${n(my - c * 0.4)}Q100 ${n(my + c * 0.7 + 1.5)} ${n(100 - wide)} ${n(my - c * 0.4)}Z` }, shut);
  }
  svg('path', { fill: 'none', stroke: t.boca ? '#4a1a1c' : '#5e2f22', 'stroke-width': t.boca ? 1.8 : 2.8, d: `M${n(100 - wide)} ${n(my - c * 0.4)}Q100 ${n(my + c * 0.7 + (t.boca ? 1 : 0))} ${n(100 + wide)} ${n(my - c * 0.4)}` }, shut);
  if (mood === 'susto') {
    svg('path', { fill: '#4a1618', stroke: t.boca ? t.boca[0] : '#5e2f22', 'stroke-width': 2.2, d: bola(100, my + 2, 6.6) }, open);
    return;
  }
  // rindo, a boca já fica aberta
  const tall = 8 + Math.max(0, c) * 0.5;
  const top = n(my - 3 - Math.max(0, c) * 0.25);
  svg('path', { fill: '#4a1618', stroke: t.boca ? t.boca[0] : 'none', 'stroke-width': 2.6, d: `M${n(100 - wide * 0.86)} ${top}Q100 ${n(top + 2 + c * 0.2)} ${n(100 + wide * 0.86)} ${top}Q${n(100 + wide * 0.6)} ${n(top + tall)} 100 ${n(top + tall)}Q${n(100 - wide * 0.6)} ${n(top + tall)} ${n(100 - wide * 0.86)} ${top}Z` }, open);
  svg('path', { fill: '#fff', d: `M${n(100 - wide * 0.7)} ${n(top + 0.6)}Q100 ${n(top + 2.4 + c * 0.2)} ${n(100 + wide * 0.7)} ${n(top + 0.6)}L${n(100 + wide * 0.55)} ${n(top + 3.4)}Q100 ${n(top + 5 + c * 0.2)} ${n(100 - wide * 0.55)} ${n(top + 3.4)}Z` }, open);
}

/** o fundo do medalhão de cada um. */
export const FUNDO = { bravo: '#c9f22e', zefa: '#ffd884', tico: '#d3ecfd', lana: '#8fe3d8', tonho: '#f0d3a2', jaci: '#bfe3b4', caio: '#e8636d' };

/**
 * o retrato de alguém. `mood` = calmo, riso, serio, triste ou susto; `rosto` = só a cabeça, para os medalhões;
 * `antes` = o piloto antes do acidente, sem a cicatriz e os fios brancos.
 */
export function retrato(id, { mood = 'calmo', rosto = false, antes = false, cls = 'retrato' } = {}) {
  const el = svg('svg', { viewBox: rosto ? '34 22 132 132' : '0 0 200 220', class: cls, 'aria-hidden': 'true' });
  const g = svg('g', { stroke: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, el);
  for (const layer of camadas[id](antes)) {
    if (layer === 'cara') {
      cara(svg('g', { class: 'cara' }, g), id, mood);
      continue;
    }
    const [cor, d, risco, alfa] = layer;
    svg('path', { d, ...(risco ? { fill: 'none', stroke: cor, 'stroke-width': risco } : { fill: cor }), ...(alfa ? { opacity: alfa } : {}) }, g);
  }
  return el;
}

/** o rosto de alguém num círculo, com a cor dele no fundo. `vulto` = quem ainda não apareceu: só a sombra. */
export function medalha(id, { vulto = false, mood = 'calmo' } = {}) {
  const el = make('span', vulto ? 'medalha vulto' : 'medalha');
  el.style.setProperty('--fundo', vulto ? 'var(--risco)' : FUNDO[id]);
  el.append(retrato(id, { rosto: true, mood }));
  return el;
}

/** troca só a expressão de um retrato que já está na tela. */
export function humor(el, id, mood) {
  const g = el.querySelector('.cara');
  g.replaceChildren();
  cara(g, id, mood);
}
