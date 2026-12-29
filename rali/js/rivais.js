/** os cinco adversários da história: quem são, com o que correm e a marca de cada um. o que eles contam fica em capitulos.js. */
export const RIVAIS = [
  { id: 'tico', de: 'do tico', name: 'tico geada', num: '19', type: 'carro', model: 'pipoca', map: 'serra', paint: 'geada', art: 'geada', badge: 'floco', kit: ['milha'] },
  { id: 'lana', de: 'da lana', name: 'lana maré', num: '21', type: 'carro', model: 'rabeta', map: 'rio', paint: 'mare', art: 'onda', badge: 'onda', kit: ['asa'] },
  { id: 'tonho', de: 'do tonho', name: 'tonho boiadeiro', num: '54', type: 'caminhonete', model: 'boiadeira', map: 'chapada', paint: 'couro', art: 'malhada', badge: 'chifre', kit: ['pranchas'] },
  { id: 'jaci', de: 'da jaci', name: 'jaci', num: '33', type: 'caminhonete', model: 'onca', map: 'mata', paint: 'onca', art: 'onca', badge: 'pegada', kit: ['larga'] },
  { id: 'caio', de: 'do caio', name: 'caio vento', num: '7', type: 'moto', model: 'gaviao', map: 'chapada', paint: 'noite', art: 'vento', badge: 'asa', kit: ['baus'] },
];
export const rivalDe = (id) => RIVAIS.find((r) => r.id === id);
