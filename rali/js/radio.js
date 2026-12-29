/** o rádio da história: quem fala o quê durante a corrida, e quando. só escolhe a frase, quem mostra é o painel. */

/** segundos entre uma fala e outra. as que têm lugar marcado na pista não esperam. */
const PAUSA = 6;

export class Radio {
  /** `event` = a etapa, de capitulos.js. */
  constructor(event, race, missao) {
    this.race = race;
    this.missao = missao;
    this.says = event.radio ?? {};
    this.marks = [...(event.pista ?? [])].sort((a, b) => a[0] - b[0]);
    this.said = new Set();
    this.quiet = 0;
    const him = race.cars[1];
    this.behind = him ? race.player.s < him.s : false;
    this.want = [];
  }

  /** pede uma fala, uma vez só cada uma. */
  ask(name) {
    if (this.said.has(name) || !this.says[name]) return;
    this.said.add(name);
    this.want.push(name);
  }

  /** a fala da vez, [quem, o quê], ou nulo. */
  step(dt) {
    const { race, missao, marks } = this;
    if (race.state !== 'corrida') return null;
    const me = race.player;
    this.quiet -= dt;
    let line = null;
    while (marks.length && me.s >= marks[0][0]) line = marks.shift().slice(1);
    if (line) {
      this.quiet = PAUSA;
      return line;
    }
    const at = race.progress();
    if (race.clock > 1.2) this.ask('larga');
    if (race.cars[1] && !race.solo) this.duel(me, race.cars[1], at);
    else if (missao) this.solo(missao, at);
    if (this.quiet > 0 || !this.want.length) return null;
    this.quiet = PAUSA;
    // esperou demais: vale a mais nova
    const name = this.want.pop();
    this.want = [];
    return this.says[name];
  }

  duel(me, him, at) {
    const gap = him.s - me.s;
    if (this.behind && gap < -5) {
      this.behind = false;
      this.ask('passou');
    } else if (!this.behind && gap > 5) {
      this.behind = true;
      this.ask('passado');
    }
    if (at > 0.5) this.ask('meio');
    if (at > 0.88) this.ask('fim');
  }

  solo(missao, at) {
    const { goal, part, hits } = missao;
    if (goal.value) {
      if (part >= 0.45) this.ask('meio');
      if (part >= 0.8) this.ask('quase');
      return;
    }
    if (at > 0.5) this.ask('meio');
    const left = goal.time === undefined ? Infinity : goal.time - this.race.clock;
    if ((left < 16 && at < 0.97) || (goal.hits !== undefined && goal.time === undefined && hits >= goal.hits)) this.ask('quase');
  }
}
