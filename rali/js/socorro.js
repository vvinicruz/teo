/** quando o 3d não abre: descobre o motivo pelo que o navegador diz e explica o que fazer. são só textos: dá para testar no node. */

/**
 * bloqueado = o navegador bloqueou o site depois de duas quedas da placa | desligado = navegador sem placa de vídeo
 * antigo = só tem o webgl 1 | caiu = a placa caiu e não voltou | negado = não disse por quê | falhou = erro do próprio jogo
 */
export function porque(said, { old = false, fell = false } = {}) {
  if (/caused context loss/i.test(said)) return 'bloqueado';
  if (/disabled|blocklist|blacklist|denylist|not allowed|0xffff/i.test(said)) return 'desligado';
  if (old) return 'antigo';
  return fell ? 'caiu' : 'negado';
}

const NAMES = [[/Edg/, 'edge'], [/OPR\//, 'opera'], [/SamsungBrowser/, 'navegador da samsung'], [/Firefox|FxiOS/, 'firefox'], [/Chrome\/|CriOS/, 'chrome'], [/Safari\//, 'safari']];
/** nome do navegador, e com `full` também a versão e o sistema. */
export function navegador(ua, full = false) {
  const name = NAMES.find(([r]) => r.test(ua))?.[1] ?? 'navegador';
  if (!full) return name;
  const version = ua.match(/(?:Edg|OPR|SamsungBrowser|FxiOS|Firefox|CriOS|Chrome|Version)\/(\d+)/)?.[1] ?? '';
  const system = [[/iPhone|iPad|iPod/, `ios ${ua.match(/OS (\d+)_/)?.[1] ?? ''}`], [/Android/, 'android'], [/Windows/, 'windows'], [/Mac OS/, 'mac'], [/CrOS/, 'chromeos'], [/Linux/, 'linux']];
  return [name, version, 'no', system.find(([r]) => r.test(ua))?.[1] ?? 'outro sistema'].filter(Boolean).join(' ').trim();
}

/** onde se liga a placa de vídeo em cada navegador de computador. */
const SWITCH = {
  firefox: ['nas configurações do firefox, em geral, vá até “desempenho”', 'ligue “usar aceleração de hardware quando disponível”'],
  edge: ['nas configurações do edge, abra “sistema e desempenho”', 'ligue “usar aceleração gráfica quando disponível”'],
};

/** a parte do motivo que ajuda a entender de longe: qual placa e o que falhou. */
export function resumo(said) {
  const parts = String(said ?? '').split(', ').filter((k) => /^(VENDOR|DEVICE|GL_RENDERER|ErrorMessage)\b/.test(k.replace(/^.*context, /, '')));
  return (parts.length > 1 ? parts.join(', ').replace(/^.*context, /, '') : String(said ?? '')).slice(0, 160).toLowerCase() || 'sem motivo';
}

const AGAIN = 'tentar de novo';

const IPHONE = {
  antigo: { title: 'falta atualizar o iphone', text: 'o jogo precisa do ios 15.4 ou mais novo.', steps: ['abra ajustes, geral, atualização de software'] },
  caiu: { title: 'os gráficos não voltaram', text: 'o iphone desligou os gráficos para poupar memória e ainda não religou. seus tempos estão guardados.', steps: ['feche as outras abas e os outros aplicativos', 'toque em tentar de novo', 'se não resolver, reinicie o iphone'] },
  negado: { title: 'o iphone não abriu o 3d', text: 'costuma ser falta de memória de vídeo.', steps: ['feche as outras abas e os outros aplicativos', 'se não resolver, reinicie o iphone', 'com o modo de isolamento ligado, libere este site nele'] },
};

/** o que dizer e o que fazer em cada caso. */
export function socorro(why, ua) {
  const name = navegador(ua);
  const reopen = `feche ${/Mobi|Android/.test(ua) ? `o ${name} por completo` : `todas as janelas do ${name}`} e abra o jogo de novo`;
  if (/iPhone|iPad|iPod/.test(ua)) {
    const s = IPHONE[why === 'desligado' ? 'negado' : why];
    if (s) return { button: AGAIN, ...s };
  }
  if (/Android/.test(ua) && (why === 'desligado' || why === 'negado')) {
    return { title: 'o celular não abriu o 3d', text: 'o jogo precisa da placa de vídeo, e ela não respondeu.', steps: ['feche os outros aplicativos', `atualize o ${name}`, 'se não resolver, reinicie o celular'], button: AGAIN };
  }
  switch (why) {
    case 'bloqueado': return {
      title: `o ${name} pausou o 3d`,
      text: 'a placa de vídeo travou duas vezes seguidas, e o navegador dá um tempo antes de usar de novo. leva uns dois minutos: pode deixar aberto que o jogo volta sozinho, mais leve.',
      steps: [`com pressa? ${reopen}`], button: 'tentar agora',
    };
    case 'desligado': {
      const [where, what] = SWITCH[name] ?? [`nas configurações do ${name}, abra “sistema”`, 'ligue “usar aceleração gráfica quando disponível”'];
      return { title: `o ${name} está sem placa de vídeo`, text: 'o jogo é em 3d e precisa dela.', steps: [reopen, `se não resolver, ${where}`, `${what} e reinicie o navegador`], button: AGAIN };
    }
    case 'antigo': return { title: 'falta atualizar o navegador', text: 'este ainda não tem o 3d que o jogo usa, o webgl 2.', steps: ['atualize o navegador, ou abra em outro aparelho'], button: AGAIN };
    case 'caiu': return { title: 'a placa de vídeo não voltou', text: 'ela travou, e o navegador ainda não conseguiu religar. seus tempos estão guardados.', steps: ['feche as outras abas e tente de novo', 'se não resolver, reinicie o aparelho'], button: AGAIN };
    case 'falhou': return { title: 'o jogo tropeçou ao abrir', text: 'não é culpa do seu aparelho. mande uma foto desta tela para quem te passou o jogo.', steps: [], button: AGAIN };
    default: return { title: 'o 3d não abriu', text: `o ${name} não disse por quê.`, steps: [reopen, 'se não resolver, atualize o navegador'], button: AGAIN };
  }
}
