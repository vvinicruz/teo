/** desenhos das taças e o selo de cada conquista, em traço, no mesmo jeito do resto do caderno. */
import { svg } from './svg.js';

const METAL = { 1: 'ouro', 2: 'prata', 3: 'bronze' };
/** como cada colocação é dita. */
export const TACA = { 1: 'taça de ouro', 2: 'taça de prata', 3: 'taça de bronze' };

/** desenho de cada veículo de lado: traços e rodas [x, y, raio]. */
export const PERFIL = {
  carro: ['M3 17.6v-5l3.4-1.3 4.8-5.1h11.2l6 5.1 6.6 1.2c1.2.3 2 1.1 2 2.2v2.9M13.8 18h11.8M12.6 11.3h12.6M3.2 6.4h5.2M5.4 6.6v4.6', [10, 18, 3.4], [29.4, 18, 3.4]],
  caminhonete: ['M2.6 17.4v-6.2h15.2V4.6h8.4l4.8 6.5 5.4 1.1c.9.2 1.4.8 1.4 1.7v3.5M14 18h12M17.8 11.2h12.6M14.4 11V5.4', [9.8, 18, 3.9], [30.2, 18, 3.9]],
  moto: ['M8.6 16.6l8.2-1.4h6.4l4-8.4M26.4 4.4l5 12.2M23.8 4.6l3.4-.6M6 8.4l10.4 1.5 8.8-1.3M29.2 9.8l6.4.7M16.8 15.2l1.2-5.1', [8.6, 16.6, 5], [31.4, 16.6, 5]],
};

/** a taça de uma colocação. sem colocação de pódio, fica só o contorno do lugar vago. */
export function taca(place, cls = 'taca') {
  const metal = METAL[place];
  const el = svg('svg', { viewBox: '0 0 48 48', class: `${cls} ${metal ?? 'vaga'}`, 'aria-hidden': 'true' });
  svg('path', { class: 'alca', d: 'M14 11H7.5v2.5A7.5 7.5 0 0 0 15 21M34 11h6.5v2.5A7.5 7.5 0 0 1 33 21' }, el);
  svg('path', { class: 'corpo', d: 'M13.5 6.5h21V17a10.5 10.5 0 0 1-21 0zM21.5 27h5v7h-5zM16 34h16v7.5H16z' }, el);
  if (!metal) return el;
  svg('path', { class: 'luz', d: 'M18 10.5V17a6.4 6.4 0 0 0 1.7 4.4' }, el);
  svg('text', { x: 24, y: 20.6, 'text-anchor': 'middle' }, el).textContent = String(place);
  return el;
}

/** o troféu do campeonato: maior, com estrela e dois degraus na base. */
export function copa(place, cls = 'taca copa') {
  const metal = METAL[place];
  const el = svg('svg', { viewBox: '0 0 64 64', class: `${cls} ${metal ?? 'vaga'}`, 'aria-hidden': 'true' });
  svg('path', { class: 'alca', d: 'M19 11h-8.5v4A10.5 10.5 0 0 0 21 25.5M45 11h8.5v4A10.5 10.5 0 0 1 43 25.5' }, el);
  svg('path', { class: 'corpo', d: 'M18 6h28v14.5a14 14 0 0 1-28 0zM28.5 34h7v8h-7zM22 42h20v6.5H22zM16.5 48.5h31V57h-31z' }, el);
  if (!metal) return el;
  svg('path', { class: 'luz', d: 'M23 11v9.5a9 9 0 0 0 2.4 6.1' }, el);
  svg('path', { class: 'estrela', d: 'M32 11.6l2.4 4.9 5.4.7-3.9 3.8.9 5.3-4.8-2.5-4.8 2.5.9-5.3-3.9-3.8 5.4-.7z' }, el);
  return el;
}

const SELOS = {
  chegada: 'M5.5 21V4M5.5 5H18l-2.8 4L18 13H5.5',
  podio: 'M3 20v-6h6M9 20V8h6v12M15 11h6v9M2 20h20',
  vitoria: 'M4.5 19h15M4 15.5L3 7l5 4 4-6.5L16 11l5-4-1 8.5z',
  frota: 'M11.6 12.4L4 20M6.6 17.4l2.6 2.6M9 15l2 2M19.5 8.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0z',
  limpa: 'M12 3l7.5 3v5.2c0 4.8-3.1 7.9-7.5 9.8-4.4-1.9-7.5-5-7.5-9.8V6zM8.6 11.8l2.5 2.5 4.6-5',
  voo: 'M3 20h7.5l3-5M14.5 11.5c1.4-3.4 3.6-5 6.5-5M17.6 3.4L21 6.5l-3 3.4M3 15h3M3 10h5',
  veloz: 'M4.6 18a9 9 0 1 1 14.8 0M12 13.5l4.4-5.2M12 6.8v.1M6.6 12.6h.1M17.4 12.6h.1',
  virada: 'M12 19V5M6 10.5L12 4.5l6 6M5 21h14',
  ponta: 'M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4M12 9v6',
  triz: 'M20 13.5a8 8 0 1 1-16 0 8 8 0 0 1 16 0zM12 9v4.5l3 2M9.5 2.5h5M12 2.5v3',
  noite: 'M19.6 14.6A8.2 8.2 0 1 1 9.8 4.4a6.6 6.6 0 0 0 9.8 10.2zM17 4v3M15.5 5.5h3',
  dentro: 'M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  braco: 'M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0zM14.4 12a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 0 1 4.8 0zM12 14.4v6.1M9.7 11.2L3.9 9.6M14.3 11.2l5.8-1.6',
  campeao: 'M12 3.4l2.6 5.5 6 .8-4.4 4.2 1.1 6L12 17l-5.3 2.9 1.1-6-4.4-4.2 6-.8z',
  queda: 'M4 20.5h16M6 16.5c0-6 4-9.5 10-9.5M12.6 3.5L16.2 7l-3.6 3.5',
  sequencia: 'M9.5 14.5l5-5M10.8 7.2l1.9-1.9a4.2 4.2 0 0 1 6 6l-1.9 1.9M13.2 16.8l-1.9 1.9a4.2 4.2 0 0 1-6-6l1.9-1.9',
  piao: 'M19.5 8.5A8.3 8.3 0 1 0 20.3 13M20.3 4v4.8h-4.8M12 9.5v5M9.5 12h5',
  empina: 'M4 20.5h16M11.5 16a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM20.5 6.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM8 16l3.5-7 6-2.5M11.5 9L9 6.5',
  show: 'M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1M12 9l.9 2.1L15 12l-2.1.9L12 15l-.9-2.1L9 12l2.1-.9z',
  pontos: 'M4 20V10M9.3 20V4M14.7 20v-7M20 20V7.5',
  compra: 'M3.5 9.5L12 3.5l8.5 6V20h-17zM8 20v-6.5h8V20M8 16.8h8',
  oficina: 'M14.6 6.4a4.4 4.4 0 0 1 5.8 5.8l-3-1.2-1.8 1.8M15.6 12.8L8.4 20a2.5 2.5 0 0 1-3.6-3.5l7.3-7.3a4.4 4.4 0 0 1 5.7-5.6l-3.2 2.8',
  colecao: 'M3 20V7l4.5-3L12 7v13M12 20V7l4.5-3L21 7v13M2 20h20M6 20v-5h3v5M15 20v-5h3v5',
  fantasma: 'M5 20.5V11a7 7 0 0 1 14 0v9.5l-2.4-2-2.3 2-2.3-2-2.3 2-2.3-2zM9.6 10.6v.1M14.4 10.6v.1',
  filme: 'M3.5 10h17v10h-17zM3.5 10l1.3-5.6 16 1.2L20.5 10M9.3 4.8L8 10M14.8 5.2L13.5 10',
  desvios: 'M5 21c0-6 5-5 7.5-9s0-6.5 5-7.5M14 3l4 1.2L16.6 8M4 5.5l4.5 4.5M8.5 5.5L4 10',
  travessias: 'M3 9c3-3 6 3 9 0s6-3 9 0M3 15.5c3-3 6 3 9 0s6-3 9 0',
  placas: 'M8.5 21L12 10M5.2 3.6l14.4 4L18 13.2l-14.4-4z',
  estrada: 'M7 21l3-17.5M17 21L14 3.5M12 5v2M12 10.5V13M12 16.5v3.5',
  recordes: 'M3 17.5l6-6 4 4 8-9M15 6.5h6v6',
  'copa-serra': 'M7.5 3.5h9V9a4.5 4.5 0 0 1-9 0zM7.5 5H4.2v1.2A3.2 3.2 0 0 0 7.6 9.4M16.5 5h3.3v1.2a3.2 3.2 0 0 1-3.4 3.2M3 21l5-6.5 3 3.4 2.5-2.7L21 21z',
  'copa-mata': 'M7.5 3.5h9V9a4.5 4.5 0 0 1-9 0zM7.5 5H4.2v1.2A3.2 3.2 0 0 0 7.6 9.4M16.5 5h3.3v1.2a3.2 3.2 0 0 1-3.4 3.2M12 21v-7.5M12 19c-3.5 0-5.5-1.5-6-4 3.5 0 5.5 1.5 6 4zM12 19c3.5 0 5.5-1.5 6-4-3.5 0-5.5 1.5-6 4z',
  'copa-chapada': 'M7.5 3.5h9V9a4.5 4.5 0 0 1-9 0zM7.5 5H4.2v1.2A3.2 3.2 0 0 0 7.6 9.4M16.5 5h3.3v1.2a3.2 3.2 0 0 1-3.4 3.2M12 13.5V21M8.5 21v-5.5M8.5 18.5H12M15.5 21v-4M12 19.5h3.5M5 21h14',
  'copa-rio': 'M7.5 3.5h9V9a4.5 4.5 0 0 1-9 0zM7.5 5H4.2v1.2A3.2 3.2 0 0 0 7.6 9.4M16.5 5h3.3v1.2a3.2 3.2 0 0 1-3.4 3.2M12 13.5v2M3 17.6c2-2 4 2 6 0s4 2 6 0 4 2 6 0M3 21.2c2-2 4 2 6 0s4 2 6 0 4 2 6 0',
  beirada: 'M4 20.5h16M6.2 16.8l8.6-9.4 5.4 4.9-3.4 3.7M9.6 13.1l5.4 4.9M10.6 18.1a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 0 1 4.8 0zM20.6 6.2a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  mega: 'M2.5 20.5h9V9.5C10 15 7 18.6 2.5 20.5zM12.5 6.5c3.4-2.6 6.8-1.6 8.6 2.4M21.4 4.8l-.2 4.3-4.1-1M15 20.5h6.5',
  nitro: 'M8.5 21V10.5a3.5 3.5 0 0 1 7 0V21zM10 7.4V4h4v3.4M9.5 4h5M8.5 13h7M13 15l-2.2 2.6h2.6L11.4 20',
  transito: 'M8 3h8v18H8zM13.6 6.6a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0zM13.6 12a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0zM13.6 17.4a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0zM8 6H5l3 4M16 6h3l-3 4M8 12H5l3 4M16 12h3l-3 4',
  triplice: 'M8.5 9h7v4.5a3.5 3.5 0 0 1-7 0zM12 17v3M9 20.5h6M1.5 4.5h5v3.2a2.5 2.5 0 0 1-5 0zM4 10.2v2.3M17.5 4.5h5v3.2a2.5 2.5 0 0 1-5 0zM20 10.2v2.3',
  serra: 'M2.5 19.5L9.5 6l4 7.2L16 9.8l5.5 9.7zM7.2 10.6l2.2 1.6 2.2-1.6',
  mata: 'M5 19.5C4 9.5 10 4.5 20 4.5c0 10-5 16-15 15zM5 19.5c3-5.5 6-8.5 10-10.5',
  chapada: 'M2.5 19.5h19M4.5 19.5l2-9.5h6.5l1 4h4.5l1 5.5M9 10l-.4 4',
  rio: 'M2 19.5h20M3.5 19.5c.8-5 2.4-8 5-8 2.2 0 3 2.4 3.4 4.6M10.8 19.5c.2-8.4 1.8-14 4.8-14 3.2 0 4.6 5.6 5 14M8.8 11.5l6-6',
  estante: 'M8 4h8v5a4 4 0 0 1-8 0zM8 5.5H4.5v1.2A3.3 3.3 0 0 0 8 10M16 5.5h3.5v1.2A3.3 3.3 0 0 1 16 10M12 13v4M3 20h18M9 17h6v3H9z',
  ouro: 'M17.5 15a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0zM8.6 10.6L5.5 3h5L12 7l1.5-4h5l-3.1 7.6M12 12.6v4.8M10.7 13.7l1.3-1.1',
};

/** o selo redondo da conquista. */
export function selo(id) {
  const el = svg('svg', { viewBox: '0 0 24 24', class: 'selo', 'aria-hidden': 'true' });
  svg('path', { d: SELOS[id] }, el);
  return el;
}
