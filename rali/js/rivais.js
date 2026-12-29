/** os cinco adversários da história: quem são, com o que correm (`o` = o artigo do veículo) e a marca de cada um. o que eles contam fica em capitulos.js. */
export const RIVAIS = [
  { id: 'tico', de: 'do tico', name: 'tico geada', num: '19', type: 'carro', model: 'pipoca', o: 'a', map: 'serra', paint: 'geada', art: 'geada', badge: 'floco', kit: ['milha'] },
  { id: 'lana', de: 'da lana', name: 'lana maré', num: '21', type: 'carro', model: 'rabeta', o: 'a', map: 'rio', paint: 'mare', art: 'onda', badge: 'onda', kit: ['asa'] },
  { id: 'tonho', de: 'do tonho', name: 'tonho boiadeiro', num: '54', type: 'caminhonete', model: 'boiadeira', o: 'a', map: 'chapada', paint: 'couro', art: 'malhada', badge: 'chifre', kit: ['pranchas'] },
  { id: 'jaci', de: 'da jaci', name: 'jaci', num: '33', type: 'caminhonete', model: 'onca', o: 'a', map: 'mata', paint: 'onca', art: 'onca', badge: 'pegada', kit: ['larga'] },
  { id: 'caio', de: 'do caio', name: 'caio vento', num: '7', type: 'moto', model: 'gaviao', o: 'o', map: 'chapada', paint: 'noite', art: 'vento', badge: 'asa', kit: ['baus'] },
];
export const rivalDe = (id) => RIVAIS.find((r) => r.id === id);
