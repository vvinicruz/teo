import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { isCloudConfigured } from '../lib/config';
import { getCaptchaToken } from '../lib/captcha';
import { getSupabase } from '../lib/supabase';

/** mfa = a senha está certa, mas falta o código do app autenticador (verificação em duas etapas). */
type AuthStatus = 'loading' | 'signedOut' | 'mfa' | 'signedIn';

export interface TotpEnrollment {
  factorId: string;
  /** imagem do qr code (svg em data url) para ler com o app autenticador. */
  qrCode: string;
  /** o mesmo código em texto, para digitar no app se não der para ler o qr code. */
  secret: string;
}

interface AuthValue {
  /** local = sem nuvem, dados só neste aparelho. */
  mode: 'local' | 'cloud';
  status: AuthStatus;
  userId: string | null;
  email: string | null;
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string): Promise<{ needsConfirmation: boolean }>;
  resetPassword(email: string): Promise<void>;
  /** a pessoa abriu o link de "esqueci minha senha" e precisa escolher uma nova antes de usar o app. */
  recovering: boolean;
  updatePassword(password: string): Promise<void>;
  signOut(): Promise<void>;
  /** confere o código de 6 dígitos do app autenticador e libera o app. */
  verifyMfa(code: string): Promise<void>;
  /** id do autenticador já ligado, ou null se a verificação em duas etapas está desligada. */
  getTotpFactor(): Promise<string | null>;
  startTotpEnrollment(): Promise<TotpEnrollment>;
  confirmTotpEnrollment(factorId: string, code: string): Promise<void>;
  disableTotp(factorId: string): Promise<void>;
  /** apaga a conta e todos os dados na nuvem, de forma definitiva. */
  deleteAccount(): Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<AuthStatus>(isCloudConfigured ? 'loading' : 'signedIn');
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    if (!isCloudConfigured) return;
    const sb = getSupabase();
    // com a verificação em duas etapas ligada, a senha sozinha não libera os dados.
    const apply = async (next: Session | null) => {
      setSession(next);
      if (!next) return setStatus('signedOut');
      const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      setStatus(aal?.nextLevel === 'aal2' && aal.currentLevel !== 'aal2' ? 'mfa' : 'signedIn');
    };
    sb.auth.getSession().then(({ data }) => apply(data.session));
    const { data } = sb.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      if (event === 'SIGNED_OUT') setRecovering(false);
      // fora do callback: o supabase pede para não chamar outras funções de auth dentro dele.
      setTimeout(() => apply(next), 0);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      mode: isCloudConfigured ? 'cloud' : 'local',
      status,
      // enquanto falta o código da segunda etapa, nenhum dado é carregado.
      userId: isCloudConfigured ? (status === 'signedIn' ? (session?.user.id ?? null) : null) : 'local',
      email: session?.user.email ?? null,
      async signIn(email, password) {
        const { error } = await getSupabase().auth.signInWithPassword({ email, password, options: { captchaToken: await getCaptchaToken() } });
        if (error) throw error;
      },
      async signUp(email, password) {
        const { data, error } = await getSupabase().auth.signUp({ email, password, options: { captchaToken: await getCaptchaToken() } });
        if (error) throw error;
        return { needsConfirmation: !data.session };
      },
      async resetPassword(email) {
        // o link volta para o próprio site, que abre a tela de nova senha.
        const redirectTo = typeof window !== 'undefined' && window.location ? window.location.origin : undefined;
        const { error } = await getSupabase().auth.resetPasswordForEmail(email, { redirectTo, captchaToken: await getCaptchaToken() });
        if (error) throw error;
      },
      recovering,
      async updatePassword(password) {
        const { error } = await getSupabase().auth.updateUser({ password });
        if (error) throw error;
        setRecovering(false);
      },
      async signOut() {
        if (isCloudConfigured) await getSupabase().auth.signOut();
      },
      async verifyMfa(code) {
        const sb = getSupabase();
        const factorId = await verifiedTotp();
        if (!factorId) throw new Error('nenhum autenticador ligado');
        const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
        if (error) throw error;
      },
      getTotpFactor: verifiedTotp,
      async startTotpEnrollment() {
        const mfa = getSupabase().auth.mfa;
        // um cadastro que ficou pela metade impede começar outro: limpa antes.
        const { data: list } = await mfa.listFactors();
        for (const f of list?.all ?? []) {
          if (f.factor_type === 'totp' && f.status === 'unverified') await mfa.unenroll({ factorId: f.id });
        }
        const { data, error } = await mfa.enroll({ factorType: 'totp', friendlyName: `teo ${Date.now()}` });
        if (error) throw error;
        return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
      },
      async confirmTotpEnrollment(factorId, code) {
        const { error } = await getSupabase().auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
        if (error) throw error;
      },
      async disableTotp(factorId) {
        const { error } = await getSupabase().auth.mfa.unenroll({ factorId });
        if (error) throw error;
        // a sessão continua em aal2 até renovar; renova já para refletir a mudança.
        await getSupabase().auth.refreshSession();
      },
      async deleteAccount() {
        if (!isCloudConfigured) return;
        const sb = getSupabase();
        const { error } = await sb.rpc('delete_my_account');
        if (error) throw error;
        // a conta já não existe no servidor: basta limpar a sessão deste aparelho.
        await sb.auth.signOut({ scope: 'local' });
      },
    }),
    [session, status, recovering],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

async function verifiedTotp(): Promise<string | null> {
  const { data, error } = await getSupabase().auth.mfa.listFactors();
  if (error) throw error;
  return data.totp.find((f) => f.status === 'verified')?.id ?? null;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth fora do AuthProvider');
  return ctx;
}
