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

/**
 * uma aba para cada mapa. o segundo nome ("gelada", "de janeiro") some quando os quatro não cabem numa linha só.
 * `pick` recebe o mapa tocado.
 */
export function mapTabs(row, name, maps, pick) {
  for (const m of maps) {
    const [first, ...rest] = m.name.split(' ');
    const text = make('span', '', first);
    if (rest.length) text.append(make('i', '', ` ${rest.join(' ')}`));
    const i = Object.assign(make('input'), { type: 'radio', name, value: m.id });
    i.setAttribute('aria-label', m.name);
    i.addEventListener('change', () => pick(m));
    const l = make('label');
    l.append(i, text);
    row.append(l);
  }
  const fit = () => {
    row.removeAttribute('data-curto');
    if (row.scrollWidth > row.clientWidth + 1) row.setAttribute('data-curto', '');
  };
  new ResizeObserver(fit).observe(row);
  document.fonts?.ready.then(fit);
}
