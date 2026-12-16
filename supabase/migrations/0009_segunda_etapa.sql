-- teo — verificação em duas etapas (mfa) também no banco.
-- quem ligou o app autenticador só acessa os dados depois de digitar o código (sessão "aal2").
-- assim, mesmo com a senha vazada, ninguém lê nem altera nada chamando a api direto.
-- quem não ligou continua entrando só com a senha (aal1).
-- rode no supabase: sql editor → cole este arquivo → run. pode rodar mais de uma vez.

create or replace function public.mfa_ok()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors f
        where f.user_id = (select auth.uid()) and f.status = 'verified'
      );
$$;

revoke all on function public.mfa_ok() from public, anon;
grant execute on function public.mfa_ok() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['profiles', 'categories', 'recurrences', 'transactions', 'budgets', 'goals', 'cards', 'investments', 'accounts']
  loop
    execute format('drop policy if exists "exige a segunda etapa" on public.%I', t);
    -- "restrictive": soma-se à regra do dono; as duas precisam valer.
    execute format(
      'create policy "exige a segunda etapa" on public.%I as restrictive for all to authenticated
         using ((select public.mfa_ok())) with check ((select public.mfa_ok()))', t);
  end loop;
end $$;

-- apagar a conta também exige a segunda etapa de quem a ligou.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'não autenticado';
  end if;
  if not public.mfa_ok() then
    raise exception 'falta a verificação em duas etapas';
  end if;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
