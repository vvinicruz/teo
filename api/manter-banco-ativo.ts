/**
 * visita diária ao banco para o plano grátis do supabase não pausar por inatividade.
 *
 * roda pelo agendador da vercel (vercel.json → "schedules"), só em produção.
 * é uma função privada: não tem endereço público, só o agendador consegue chamá-la.
 *
 * a consulta passa pela api rest do supabase e chega ao postgres (mesmo que volte
 * vazia por causa das regras de segurança), o que conta como atividade no projeto.
 */
import { handleSchedule } from '@vercel/schedules';

import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../src/lib/config';

export const POST = handleSchedule(async (metadata) => {
  const resposta = await fetch(`${SUPABASE_URL}/rest/v1/categories?select=id&limit=1`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
    cache: 'no-store',
  });
  console.log(`visita ao banco (${metadata.executionId}): status ${resposta.status}`);
  // 5xx (incluindo 540, projeto pausado) aparece como falha no histórico do agendador.
  if (resposta.status >= 500) {
    throw new Error(`o supabase respondeu ${resposta.status}: o projeto pode estar pausado`);
  }
});
