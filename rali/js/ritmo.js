/** o compasso da tela e o regulador da nitidez. são só contas, sem gráficos: dá para testar no node. */

/** 60 quadros por segundo, em milissegundos por quadro. */
export const META = 1000 / 60;

const JANELA = 48;
/** parte do tempo de um quadro que não muda com o tamanho da imagem (sombras, malhas, contas). */
const FIXO = 0.3;

/**
 * diz em quais chamadas do navegador desenhar. tela de 120 hz chama o dobro do que o jogo precisa.
 * a conta é por número de chamadas, não por tempo: assim um atraso de 2 ms não joga fora um quadro inteiro.
 */
export class Compasso {
  constructor() {
    this.raw = new Float32Array(40).fill(META);
    this.sorted = new Float32Array(40);
    this.n = 0;
    this.wait = 0;
    /** de quanto em quanto tempo esta tela chama. */
    this.beat = META;
    /** desenha uma a cada `stride` chamadas. */
    this.stride = 1;
    this.want = 1;
  }

  /** chegou uma chamada, `ms` depois da anterior. `rest` = quantas vezes mais devagar pode ir. devolve `true` na hora de desenhar. */
  call(ms, rest = 1) {
    if (ms > 1 && ms < 100) {
      this.raw[this.n++ % 40] = ms;
      if (this.n % 8 === 0) this.learn();
    }
    if (++this.wait < this.stride * rest) return false;
    this.wait = 0;
    return true;
  }

  learn() {
    this.sorted.set(this.raw);
    this.sorted.sort();
    // um quarto mais rápido: chamada atrasada por quadro pesado não engana a conta
    this.beat = this.sorted[10];
    const want = Math.max(1, Math.floor(META / this.beat + 0.2));
    if (want === this.want) this.stride = want;
    this.want = want;
  }
}

/** troca nitidez por fluidez quando o aparelho não dá conta, e devolve quando sobra fôlego. */
export class Regulador {
  /** `min` = menor tamanho aceito, em fração do maior. `scale` = por onde começar. */
  constructor(min, scale = 1) {
    this.min = min;
    this.scale = Math.min(1, Math.max(min, scale));
    this.ms = new Float32Array(JANELA);
    /** tempo sem engasgo até arriscar uma imagem mais nítida. dobra a cada tentativa que não deu certo. */
    this.patience = 4000;
    /** o aparelho só entrega 30 (economia de bateria, por exemplo): a meta passa a ser essa. */
    this.half = false;
    this.cap = 1;
    this.since = 1e9;
    this.vain = 0;
    this.cost = null;
    /** goteira: atrasos soltos dos últimos segundos. `drips` = quantas vezes seguidas encolher a imagem não resolveu. */
    this.drip = 0;
    this.drips = 0;
    this.restart();
  }

  /** esquece as medidas: mudou a tela, a corrida parou ou a imagem acabou de trocar de tamanho. */
  restart(skip = 6) {
    this.n = 0;
    this.skip = skip;
    this.calm = 0;
  }

  /** quanto levou um quadro inteiro, medido na placa de vídeo. sem essa medida o regulador também funciona. */
  gpu(ms) {
    this.cost = this.cost === null ? ms : this.cost + (ms - this.cost) * 0.35;
  }

  /** quanto maior ou menor a imagem precisa ficar para um quadro que leva `cost` caber em `room`. */
  fit(cost, room) {
    return Math.sqrt(Math.max(0.05, (room / cost - FIXO) / (1 - FIXO)));
  }

  move(scale) {
    if (this.cost !== null) this.cost *= FIXO + (1 - FIXO) * (scale / this.scale) ** 2;
    this.scale = scale;
    this.drip = 0;
    this.restart();
    return 'tamanho';
  }

  /**
   * um quadro ficou pronto `ms` depois do anterior; `beat` = o compasso da tela vezes o passo.
   * devolve 'tamanho' quando `scale` mudou, 'corta' quando já está no menor e ainda falta fôlego, 'metade' quando descobriu o limite de 30.
   */
  frame(ms, beat = META) {
    if (!(ms > 2 && ms < 400)) return null;
    if (this.skip > 0) {
      this.skip--;
      return null;
    }
    this.since += ms;
    this.ms[this.n++ % JANELA] = ms;
    const n = Math.min(this.n, JANELA);
    if (this.half && beat < 25) this.half = false;
    const goal = this.half ? META * 2 : Math.min(17.4, Math.max(10, beat));
    let sum = 0;
    let late = 0;
    let lo = 1e9;
    let hi = 0;
    for (let i = 0; i < n; i++) {
      const v = this.ms[i];
      sum += v;
      if (v > goal * 1.5) late++;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    const mean = sum / n;
    this.mean = mean;
    const slip = ms > goal * 1.5;
    this.calm = slip ? 0 : this.calm + ms;
    this.drip = this.drip * Math.exp(-ms / 4000) + (slip ? 1 : 0);
    if (this.calm > 6000) this.drips = 0;

    // trinta redondos, sem oscilar, com a placa folgada ou sem mudar nada ao encolher a imagem: é limite do aparelho, não peso
    const even = !this.half && n >= 14 && lo > 29 && hi < 38;
    if (even && n >= 30 && ((this.cost !== null && this.cost < META * 0.85) || this.vain >= 2)) {
      this.half = true;
      if (this.vain) this.scale = this.before;
      this.vain = 0;
      this.restart();
      return 'metade';
    }

    const heavy = (n >= 14 && late > n * 0.45) || (n >= 30 && late >= 4 && mean > goal * 1.07);
    if (heavy && !(even && this.vain >= 2) && !(even && this.cost !== null && this.cost < META * 0.85)) {
      if (this.since < 9000 && this.climbed) {
        // a subida não se pagou: volta e demora mais para tentar de novo
        this.patience = Math.min(60000, this.patience * 2);
        this.cap = this.climbed;
        this.held = 0;
      }
      this.climbed = null;
      if (this.scale <= this.min + 0.004) {
        this.restart();
        return 'corta';
      }
      if (!this.vain) this.before = this.scale;
      this.vain = even ? this.vain + 1 : 0;
      // a medida da placa inclui a fila de espera: nunca vale mais que o tempo entre quadros
      const cost = Math.max(goal, Math.min(mean, this.cost ?? mean));
      const k = Math.min(0.94, Math.max(0.72, this.fit(cost, goal * 0.88)));
      return this.move(Math.max(this.min, this.scale * k));
    }

    // atrasos espalhados, pouco mais de um por segundo: falta só um pouquinho
    if (this.drip > 5 && this.drips < 3 && !(this.cost !== null && this.cost < goal * 0.72) && this.scale > this.min + 0.004) {
      if (!this.drips) this.full = this.scale;
      this.drips++;
      if (this.climbed && this.since < 20000) {
        this.cap = this.climbed;
        this.held = 0;
      }
      this.climbed = null;
      // três vezes sem melhorar: o soluço não vem do tamanho da imagem, então devolve a nitidez
      return this.move(this.drips === 3 ? this.full : Math.max(this.min, this.scale * 0.94));
    }

    this.held = (this.held ?? 0) + ms;
    if (this.held > 90000) this.cap = 1;
    const top = Math.min(1, this.cap);
    if (this.scale < top - 0.004 && n >= JANELA && this.calm > (this.cost !== null ? Math.min(this.patience, 60000) * 0.5 : this.patience)) {
      let k = 1.09;
      if (this.cost !== null) k = Math.min(1.22, this.fit(this.cost, goal * 0.8));
      if (k > 1.03) {
        this.climbed = this.scale;
        this.since = 0;
        return this.move(Math.min(top, this.scale * k));
      }
    }
    return null;
  }
}
