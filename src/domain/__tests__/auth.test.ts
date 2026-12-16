import { describe, expect, it } from 'vitest';
import { describeAuthError, describeConnectionProblem, isServerUnavailable, validateEmail, validateNewPassword, describeMfaError } from '../auth';

const supabaseError = (message: string, code?: string) => Object.assign(new Error(message), { code });

describe('validação de e-mail', () => {
  it('aceita e-mails normais e limpa espaços e maiúsculas', () => {
    expect(validateEmail('  Vini.Cruz+teo@Gmail.com ')).toEqual({ email: 'vini.cruz+teo@gmail.com', problem: null });
  });
  it('explica quando tem acento ou ç', () => {
    const r = validateEmail('teteugostozão44@gmail.com');
    expect(r.problem).toContain('acento');
    expect(r.problem).toContain('ã');
    expect(validateEmail('joão@gmail.com').problem).toContain('ã');
    expect(validateEmail('françoise@gmail.com').problem).toContain('ç');
  });
  it('pega erros comuns de digitação', () => {
    expect(validateEmail('').problem).toBeTruthy();
    expect(validateEmail('vini gmail.com').problem).toContain('espaços');
    expect(validateEmail('vinigmail.com').problem).toContain('@');
    expect(validateEmail('vini@gmail').problem).toBeTruthy();
    expect(validateEmail('vini@@gmail.com').problem).toBeTruthy();
  });
});

describe('erros do supabase', () => {
  it('formato inválido aponta para o campo de e-mail (o erro que aconteceu de verdade)', () => {
    const r = describeAuthError(supabaseError('Unable to validate email address: invalid format', 'validation_failed'));
    expect(r.field).toBe('email');
    expect(r.message).not.toContain('algo não deu certo');
  });
  it('traduz pelo código', () => {
    expect(describeAuthError(supabaseError('x', 'invalid_credentials')).field).toBe('senha');
    expect(describeAuthError(supabaseError('x', 'user_already_exists')).message).toContain('já tem conta');
    expect(describeAuthError(supabaseError('x', 'over_email_send_rate_limit')).message).toContain('tentativas');
    expect(describeAuthError(supabaseError('x', 'weak_password')).field).toBe('senha');
  });
  it('erro desconhecido vira mensagem geral, nunca embaixo da senha', () => {
    expect(describeAuthError(new Error('boom')).field).toBe('geral');
  });
});

describe('servidor fora do ar × sem internet', () => {
  const fetchFail = () => Object.assign(new Error('Failed to fetch'), { name: 'AuthRetryableFetchError', status: 0 });

  it('resposta 5xx (ex.: 540, projeto pausado) é instabilidade do teo', () => {
    const err = Object.assign(new Error('x'), { status: 540 });
    expect(isServerUnavailable(err)).toBe(true);
    expect(describeAuthError(err).message).toContain('instabilidade');
  });
  it('falha de rede com internet ligada é instabilidade do teo, não da pessoa', () => {
    expect(describeAuthError(fetchFail(), true).message).toContain('instabilidade');
    expect(describeConnectionProblem('Failed to fetch', true)).toContain('dados estão seguros');
  });
  it('sem internet avisa da conexão', () => {
    expect(describeAuthError(fetchFail(), false).message).toContain('sem internet');
  });
  it('sem saber da internet (celular), falha de rede continua como conexão', () => {
    expect(isServerUnavailable(fetchFail())).toBe(false);
    expect(describeAuthError(fetchFail()).message).toContain('sem internet');
  });
  it('erros comuns não viram instabilidade', () => {
    expect(describeAuthError(Object.assign(new Error('x'), { code: 'invalid_credentials', status: 400 }), true).field).toBe('senha');
    expect(describeConnectionProblem(new Error('boom'), true)).toBeNull();
  });
});

describe('validateNewPassword', () => {
  it('pede pelo menos 8 caracteres com letras e números', () => {
    expect(validateNewPassword('abc123')).toMatch(/8 caracteres/);
    expect(validateNewPassword('abcdefgh')).toMatch(/letras e números/);
    expect(validateNewPassword('12345678')).toMatch(/letras e números/);
    expect(validateNewPassword('teo2026ok')).toBeNull();
  });
});

describe('describeMfaError', () => {
  it('explica código errado e excesso de tentativas', () => {
    expect(describeMfaError({ code: 'mfa_verification_failed' })).toMatch(/não bateu/);
    expect(describeMfaError({ code: 'over_request_rate_limit' })).toMatch(/muitas tentativas/);
  });
});
