import { Platform } from 'react-native';

/**
 * no site, manda para /api/erro os erros que acontecem no navegador de quem usa o teo,
 * para eles aparecerem nos logs da vercel. no máximo 5 por visita, sem repetir o mesmo erro.
 * não manda dados financeiros: só a mensagem do erro, a pilha e a tela.
 */
let installed = false;

export function installErrorReporter(): void {
  if (installed || Platform.OS !== 'web' || typeof window === 'undefined') return;
  if (process.env.NODE_ENV !== 'production') return;
  installed = true;
  const sent = new Set<string>();

  const report = (mensagem: string, pilha?: string) => {
    if (sent.size >= 5 || sent.has(mensagem)) return;
    sent.add(mensagem);
    const body = JSON.stringify({
      mensagem: mensagem.slice(0, 500),
      pilha: pilha?.slice(0, 2000),
      tela: window.location.pathname,
    });
    try {
      if (navigator.sendBeacon) navigator.sendBeacon('/api/erro', new Blob([body], { type: 'application/json' }));
      else fetch('/api/erro', { method: 'POST', body, keepalive: true }).catch(() => {});
    } catch {
      // avisar do erro nunca pode quebrar o app.
    }
  };

  window.addEventListener('error', (e) => report(e.message || 'erro', e.error instanceof Error ? e.error.stack : undefined));
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    report(r instanceof Error ? r.message : String(r), r instanceof Error ? r.stack : undefined);
  });
}
