/**
 * mantém o som acordado. o iphone pode interromper o áudio no meio de um carregamento, recusar a volta por
 * alguns segundos sem avisar, parar o relógio do som ou, depois de uma trava longa, perder a ligação com o
 * alto-falante e ficar mudo para sempre dizendo que está tocando. aqui cada caso tem o seu jeito de voltar.
 */

const EVERY = 500; // ms entre uma conferida e outra
const LONG = 1.6; // s de página travada a partir dos quais não dá mais para confiar na saída
const LOST = 6; // conferidas ruins seguidas até desistir deste contexto
const DEAF = 5; // conferidas seguidas sem nada saindo, com o motor ligado, até desistir dele

export class Vigia {
  /** `renew` monta um som novo do zero. só é chamado dentro de um toque, a única hora em que o aparelho deixa. */
  constructor(renew) {
    this.renew = renew;
    /** devia estar saindo som agora? quem sabe é o jogo. */
    this.loud = () => false;
    this.ctx = null;
    this.away = false;
    this.bad = 0;
    // só os navegadores da apple perdem a saída; nos outros, mexer nela à toa daria um estalo
    this.fragile = /^Apple/.test(globalThis.navigator?.vendor ?? '');
  }

  /** passa a cuidar deste contexto. */
  keep(ctx) {
    this.ctx = ctx;
    this.last = null;
    this.bad = 0;
    this.deaf = 0;
    this.ear = null;
    clearInterval(this.timer);
    this.timer = setInterval(() => this.check(), EVERY);
    this.wake();
  }

  /** o som está fora do ar faz um tempo: não adianta mandar nada para ele. */
  get lost() {
    return this.bad > 2 || this.deaf >= DEAF;
  }

  /** escuta a última peça antes do alto-falante: um número quebrado em qualquer filtro cala tudo dali em diante, sem erro nenhum. */
  listen(node) {
    this.ear = this.ctx.createAnalyser();
    this.ear.fftSize = 256;
    this.heard = new Float32Array(256);
    node.connect(this.ear);
  }

  hear() {
    if (!this.ear || !this.loud()) {
      this.deaf = 0;
      return;
    }
    this.ear.getFloatTimeDomainData(this.heard);
    const alive = this.heard.every(Number.isFinite) && this.heard.some((v) => v !== 0);
    this.deaf = alive ? 0 : this.deaf + 1;
  }

  wake() {
    this.ctx.resume().catch(() => {});
  }

  check() {
    const { ctx, last } = this;
    if (!ctx || this.away) return;
    const now = performance.now() / 1000;
    const heard = ctx.currentTime;
    if (ctx.state !== 'running') {
      this.last = null;
      this.bad++;
      this.wake();
      return;
    }
    this.last = { now, heard };
    if (!last) return;
    const gap = now - last.now;
    if (heard - last.heard < gap * 0.1) {
      // diz que está tocando, mas o relógio parou: desliga e liga de novo
      this.bad++;
      this.last = null;
      ctx.suspend().catch(() => {});
      if (this.bad > 1) this.reopen();
      this.wake();
    } else {
      if (this.bad || gap > LONG) this.reopen();
      this.bad = 0;
      this.hear();
    }
  }

  /**
   * abre uma ligação nova com o alto-falante sem mexer no resto: mudar o número de canais obriga o navegador a
   * refazer a saída, e isso funciona mesmo fora de um toque.
   */
  reopen() {
    if (!this.fragile || !this.ctx) return;
    const out = this.ctx.destination;
    const n = out.channelCount;
    try {
      out.channelCount = n > 1 ? 1 : 2;
      out.channelCount = n;
    } catch {
      // saída de um canal só: a primeira mudança já bastou, ou não há o que refazer
    }
  }

  /** a pessoa tocou na tela ou numa tecla. */
  touch() {
    const { ctx } = this;
    if (!ctx || this.away) return;
    if (ctx.state === 'closed' || this.bad >= LOST || this.deaf >= DEAF) this.renew();
    else if (ctx.state !== 'running') this.wake();
  }

  /** a página saiu da tela ou voltou para ela. */
  leave(away) {
    this.away = away;
    this.last = null;
    this.bad = 0;
    this.deaf = 0;
    if (!this.ctx) return;
    if (away) this.ctx.suspend().catch(() => {});
    else {
      this.reopen();
      this.wake();
    }
  }
}
