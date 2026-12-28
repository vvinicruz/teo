const NS = 'http://www.w3.org/2000/svg';

/** cria um elemento de desenho, já com atributos e dentro de outro se for o caso. */
export const svg = (tag, attrs = {}, parent = null) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  parent?.append(el);
  return el;
};

/** cria um elemento da página, com classe e texto quando tiver. */
export const make = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
};
