/**
 * recebe erros que aconteceram no navegador de quem usa o teo (src/lib/errorReporter.ts)
 * e grava nos logs da vercel como erro. ver em vercel → teo → logs (ou observability), filtrando por "erro no navegador".
 *
 * é público, então só aceita um json pequeno e não guarda nada além do log.
 */
const LIMITE = 4000;

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined);

export async function POST(request: Request): Promise<Response> {
  // só aceita avisos vindos do próprio site (o navegador sempre manda a origem num POST).
  const origem = request.headers.get('origin');
  if (origem && new URL(origem).host !== new URL(request.url).host) return new Response(null, { status: 403 });
  const corpo = await request.text();
  if (corpo.length > LIMITE) return new Response(null, { status: 413 });
  let dados: Record<string, unknown>;
  try {
    dados = JSON.parse(corpo);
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
