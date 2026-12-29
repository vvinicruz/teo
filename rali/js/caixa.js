/** o dinheiro do jogo: quanto cada coisa rende, quanto custa e o que muda ao comprar. aqui só há conta, quem mostra é o menu. */
import { PERCURSOS } from './conquistas.js';
import { EXTRAS, NIVEL_MAX, PECAS, TODOS, instalados, niveis, precoPeca } from './modelos.js';
import { ITENS, chave, usar } from './visual.js';

/** prêmio de cada chegada, do primeiro ao quarto, e o quanto a dificuldade muda nele. */
const CHEGADA = [600, 400, 250, 120];
const POR_RITMO = [0.7, 1, 1.5];
export const POR_CONQUISTA = 100;
/** o que vale cada taça de quem já jogava antes de existir dinheiro. */
const POR_TACA = [150, 100, 50];
/**
 * quantos pontos de manobra viram $ 1, por faixa: até aqui, tantos por um. quem passa a corrida inteira empinando ganha mais,
 * mas não o preço de uma moto. no treino vale metade.
 */
const TROCO = [[4000, 10], [16000, 30], [Infinity, 100]];

const dezena = (v) => Math.round(v / 10) * 10;
/** quanto a dificuldade multiplica um prêmio. */
export const premiar = (value, level) => dezena(value * POR_RITMO[level]);
export const premio = (position, level) => premiar(CHEGADA[position - 1], level);
export function troco(points, practice = false) {
  let sum = 0;
  let from = 0;
  for (const [to, rate] of TROCO) {
    sum += Math.max(0, Math.min(points, to) - from) / rate;
    from = to;
  }
  return Math.floor(sum / (practice ? 2 : 1));
}
/** 1250 -> 1.250 */
export const mil = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.');
/** o espaço não quebra: o cifrão nunca fica sozinho no fim da linha. */
export const dinheiro = (n) => `$\u00a0${mil(n)}`;

export class Caixa {
  constructor(guarda) {
    this.guarda = guarda;
    if (guarda.data.cash !== null) return;
    // quem já jogava começa com o valor das taças e das conquistas que tem
    const tacas = PERCURSOS.reduce((sum, { map, route }) => sum + (POR_TACA[(guarda.place(map.id, route.id) ?? 9) - 1] ?? 0), 0);
    guarda.set({ cash: tacas + guarda.data.feitos.length * POR_CONQUISTA });
  }

  get saldo() {
    return this.guarda.data.cash;
  }

  ganhar(n) {
    if (n > 0) this.guarda.set({ cash: this.saldo + Math.floor(n) });
  }

  /** compra um modelo e já deixa ele em uso. devolve se deu certo. */
  comprar(id) {
    const { guarda } = this;
    const m = TODOS.find((x) => x.id === id);
    if (!m || guarda.owns(id) || m.price > this.saldo) return false;
    guarda.set({ cash: this.saldo - m.price, owned: [...guarda.data.owned, id], models: { ...guarda.data.models, [m.type]: id } });
    return true;
  }

  /** preço do próximo nível da peça `i` naquele modelo, ou nulo se já está no máximo. */
  preco(id, i) {
    return precoPeca(TODOS.find((x) => x.id === id), PECAS[i], niveis(this.guarda.data.parts[id])[i]);
  }

  /** sobe um nível de uma peça. devolve o nível novo, ou zero se não deu. */
  melhorar(id, i) {
    const { guarda } = this;
    const list = niveis(guarda.data.parts[id]);
    const price = this.preco(id, i);
    if (!guarda.owns(id) || price === null || price > this.saldo) return 0;
    list[i]++;
    guarda.set({ cash: this.saldo - price, parts: { ...guarda.data.parts, [id]: list } });
    return list[i];
  }

  /** preço do próximo nível do extra `i`, ou nulo se já está no máximo. */
  precoExtra(id, i) {
    return precoPeca(TODOS.find((x) => x.id === id), EXTRAS[i], instalados(this.guarda.data.extras[id])[i]);
  }

  /** o nome do que falta instalar antes do extra `i`, ou nulo. */
  falta(id, i) {
    const { after } = EXTRAS[i];
    const k = EXTRAS.findIndex((e) => e.id === after);
    return k < 0 || instalados(this.guarda.data.extras[id])[k] ? null : EXTRAS[k].name;
  }

  /** instala ou melhora um extra. devolve o nível novo, ou zero se não deu. */
  instalar(id, i) {
    const { guarda } = this;
    const list = instalados(guarda.data.extras[id]);
    const price = this.precoExtra(id, i);
    if (!guarda.owns(id) || price === null || price > this.saldo || this.falta(id, i)) return 0;
    list[i]++;
    guarda.set({ cash: this.saldo - price, extras: { ...guarda.data.extras, [id]: list } });
    return list[i];
  }

  /** compra um item de personalização e já deixa ele no veículo. devolve se deu certo. */
  levar(part, id, type) {
    const { data } = this.guarda;
    const key = chave(part, id, type);
    const price = ITENS.get(key)?.price;
    if (!price || data.items.includes(key) || price > this.saldo) return false;
    this.guarda.set({ cash: this.saldo - price, items: [...data.items, key], ...usar(data, part, id, type) });
    return true;
  }
}

/** todas as peças daquele modelo no nível mais alto. */
export const completo = (list) => niveis(list).every((n) => n === NIVEL_MAX);
