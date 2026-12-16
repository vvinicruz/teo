/**
 * recebe erros que aconteceram no navegador de quem usa o teo (src/lib/errorReporter.ts)
 * e grava nos logs da vercel como erro. ver em vercel → teo → logs (ou observability), filtrando por "erro no navegador".
 *
 * é público, então só aceita um json pequeno e não guarda nada além do log.
 */
const LIMITE = 4000;

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined);

// limite por endereço: no máximo 20 avisos por minuto em cada instância da função.
// não é perfeito (cada instância conta sozinha), mas impede alguém de encher os logs num laço.
const JANELA_MS = 60_000;
const MAX_POR_JANELA = 20;
const contagem = new Map<string, { inicio: number; n: number }>();

function passouDoLimite(ip: string, agora: number): boolean {
  if (contagem.size > 5000) contagem.clear();
  const c = contagem.get(ip);
  if (!c || agora - c.inicio > JANELA_MS) {
    contagem.set(ip, { inicio: agora, n: 1 });
    return false;
  }
  c.n += 1;
  return c.n > MAX_POR_JANELA;
}

function mesmaOrigem(origem: string | null, url: string): boolean {
  if (!origem) return true; // sendBeacon de alguns navegadores não manda origem.
  try {
    return new URL(origem).host === new URL(url).host;
  } catch {
    return false; // "null" ou lixo.
  }
}

export async function POST(request: Request): Promise<Response> {
  // só aceita avisos vindos do próprio site (o navegador sempre manda a origem num POST).
  if (!mesmaOrigem(request.headers.get('origin'), request.url)) return new Response(null, { status: 403 });
  const ip = request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '?';
  if (passouDoLimite(ip, Date.now())) return new Response(null, { status: 429 });
  if (Number(request.headers.get('content-length') || 0) > LIMITE) return new Response(null, { status: 413 });
  const corpo = await request.text();
  if (corpo.length > LIMITE) return new Response(null, { status: 413 });
  let dados: Record<string, unknown>;
  try {
    dados = JSON.parse(corpo);
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) throw new Error('não é um objeto');
  } catch {
    return new Response(null, { status: 400 });
  }
  console.error('[erro no navegador]', JSON.stringify({
    mensagem: texto(dados.mensagem, 500),
    pilha: texto(dados.pilha, 2000),
    tela: texto(dados.tela, 200),
    navegador: texto(request.headers.get('user-agent'), 200),
  }));
  return new Response(null, { status: 204 });
}
