/**
 * validação de e-mail e tradução dos erros de login para o tom do teo.
 * fica no domínio (sem react) para poder ser testado.
 */

export type AuthField = 'email' | 'senha' | 'geral';

export interface AuthProblem {
  field: AuthField;
  message: string;
}

const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;

/** limpa o e-mail digitado e explica o problema, se houver. */
export function validateEmail(raw: string): { email: string; problem: null } | { email: string; problem: string } {
  const email = raw.trim().toLowerCase();
  if (!email) return { email, problem: 'digita seu e-mail aqui.' };
  if (/\s/.test(email)) return { email, problem: 'o e-mail não pode ter espaços.' };
  // acentos e ç são o erro mais comum: e-mails só aceitam letras sem acento.
  const accented = email.match(/[^\x00-\x7f]/);
  if (accented) {
    return {
      email,
      problem: `e-mails não aceitam acento nem ç (tem um "${accented[0]}" aí). confere se digitou certinho?`,
    };
  }
  if (!email.includes('@')) return { email, problem: 'faltou o @ no e-mail.' };
  if (!EMAIL_RE.test(email)) return { email, problem: 'esse e-mail não parece certo. confere se digitou certinho?' };
  return { email, problem: null };
}

/** tamanho mínimo da senha nova. o supabase também precisa estar configurado com esse mínimo. */
export const MIN_PASSWORD = 8;

/** explica o que falta numa senha nova, ou null se ela serve. */
export function validateNewPassword(password: string): string | null {
  if (password.length < MIN_PASSWORD) return `a senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`;
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) return 'use letras e números na senha, para ela ficar mais difícil de adivinhar.';
  return null;
}

/** traduz um erro ao conferir o código do app autenticador. */
export function describeMfaError(err: unknown, online?: boolean): string {
  const connection = describeConnectionProblem(err, online);
  if (connection) return connection;
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code?: unknown }).code ?? '') : '';
  if (code === 'mfa_verification_failed' || code === 'mfa_challenge_expired') {
    return 'esse código não bateu. confere no app autenticador e digita o código que está aparecendo agora.';
  }
  if (code === 'over_request_rate_limit') return 'muitas tentativas seguidas. espera um minutinho e tenta de novo.';
  return 'não deu para conferir o código agora. tenta de novo?';
}

/**
 * o servidor (supabase) não respondeu: sem resposta nenhuma ("failed to fetch") com a internet ligada
 * (`online` true; undefined quando não dá para saber),
 * ou uma resposta 5xx (o supabase responde 540 quando o projeto está pausado).
 */
export function isServerUnavailable(err: unknown, online?: boolean): boolean {
  const status = typeof err === 'object' && err && 'status' in err ? Number((err as { status?: unknown }).status) : NaN;
  if (status >= 500) return true;
  const name = typeof err === 'object' && err && 'name' in err ? String((err as { name?: unknown }).name ?? '') : '';
  // sem saber se há internet (celular), uma falha de rede não prova que o servidor caiu.
  if (online !== true) return false;
  if (name === 'AuthRetryableFetchError') return true;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err ?? '').toLowerCase();
  return (msg.includes('failed to fetch') || msg.includes('network request failed') || msg.includes('load failed'));
}

/** mensagem para quando não deu para falar com o servidor, separando "sem internet" de "o teo fora do ar". */
export function describeConnectionProblem(err: unknown, online?: boolean): string | null {
  if (online === false) return 'parece que você está sem internet. confere a conexão e tenta de novo?';
  if (isServerUnavailable(err, online)) {
    return 'o teo está com uma instabilidade agora. seus dados estão seguros. tenta de novo em alguns minutos?';
  }
  return null;
}

/**
 * traduz um erro do supabase (pelo código e, na falta dele, pela mensagem).
 * `online` vem do navegador (navigator.onLine); no celular fica undefined (não dá para saber).
 */
export function describeAuthError(err: unknown, online?: boolean): AuthProblem {
  const connection = describeConnectionProblem(err, online);
  if (connection) return { field: 'geral', message: connection };
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code?: unknown }).code ?? '') : '';
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err ?? '').toLowerCase();
  const is = (...codes: string[]) => codes.includes(code);

  if (is('email_address_invalid') || msg.includes('validate email') || msg.includes('invalid format')) {
    return { field: 'email', message: 'esse e-mail não parece certo. confere se digitou certinho?' };
  }
  if (is('email_address_not_authorized') || msg.includes('not authorized')) {
    return { field: 'email', message: 'ainda não conseguimos enviar e-mails para esse endereço. tenta outro?' };
  }
  if (is('user_already_exists', 'email_exists') || msg.includes('already registered')) {
    return { field: 'email', message: 'esse e-mail já tem conta. que tal entrar?' };
  }
  if (is('invalid_credentials') || msg.includes('invalid login')) {
    return { field: 'senha', message: 'e-mail ou senha não conferem. tenta de novo?' };
  }
  if (is('email_not_confirmed') || msg.includes('email not confirmed')) {
    return { field: 'geral', message: 'falta confirmar seu e-mail. dá uma olhadinha na sua caixa de entrada.' };
  }
  if (is('weak_password') || msg.includes('password')) {
    return { field: 'senha', message: 'essa senha é fraca. use pelo menos 8 caracteres, misturando letras e números.' };
  }
  if (is('over_request_rate_limit', 'over_email_send_rate_limit') || msg.includes('rate limit')) {
    return { field: 'geral', message: 'muitas tentativas seguidas. espera um pouquinho e tenta de novo.' };
  }
  if (is('captcha_failed') || msg.includes('captcha') || msg.includes('robô') || msg.includes('verificação demorou')) {
    return { field: 'geral', message: 'não deu para confirmar que você não é um robô. tenta de novo?' };
  }
  if (is('signup_disabled') || msg.includes('signups not allowed')) {
    return { field: 'geral', message: 'os cadastros estão fechados no momento.' };
  }
  if (msg.includes('network') || msg.includes('fetch')) {
    return { field: 'geral', message: 'parece que você está sem internet. confere a conexão?' };
  }
  return { field: 'geral', message: 'algo não deu certo. tenta de novo em instantes?' };
}
