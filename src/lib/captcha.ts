import { Platform } from 'react-native';

/**
 * captcha (cloudflare turnstile, grátis) no login, no cadastro e no "esqueci minha senha" do site.
 * barra robôs que tentam adivinhar senhas ou criar contas em massa.
 *
 * só liga quando EXPO_PUBLIC_TURNSTILE_SITE_KEY está definida (variável da vercel). a chave
 * secreta fica no supabase (authentication → attack protection). sem a variável, nada muda.
 * no celular não há captcha: se ligar o captcha no supabase, o app nativo deixa de conseguir entrar.
 */
const SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY || '';
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface Turnstile {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  remove(id: string): void;
}

export const captchaEnabled = Platform.OS === 'web' && Boolean(SITE_KEY);

let loading: Promise<Turnstile> | null = null;

function loadTurnstile(): Promise<Turnstile> {
  const w = window as unknown as { turnstile?: Turnstile };
  if (w.turnstile) return Promise.resolve(w.turnstile);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => (w.turnstile ? resolve(w.turnstile) : reject(new Error('captcha indisponível')));
    s.onerror = () => {
      loading = null;
      reject(new Error('captcha indisponível'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** pede um token novo (cada um vale uma vez). sem captcha ligado, devolve undefined. */
export async function getCaptchaToken(): Promise<string | undefined> {
  if (!captchaEnabled) return undefined;
  const turnstile = await loadTurnstile();
  // a caixinha só aparece quando a cloudflare desconfia; na maioria das vezes é invisível.
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9999';
  document.body.appendChild(box);
  return new Promise<string>((resolve, reject) => {
    let id = '';
    const done = (fn: () => void) => {
      fn();
      setTimeout(() => {
        turnstile.remove(id);
        box.remove();
      }, 0);
    };
    id = turnstile.render(box, {
      sitekey: SITE_KEY,
      appearance: 'interaction-only',
      language: 'pt-br',
      callback: (token: string) => done(() => resolve(token)),
      'error-callback': () => done(() => reject(new Error('não deu para confirmar que você não é um robô. tenta de novo?'))),
      'timeout-callback': () => done(() => reject(new Error('a verificação demorou demais. tenta de novo?'))),
    });
  });
}
