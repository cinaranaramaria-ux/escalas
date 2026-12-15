-- Regra do domingo no 5×2: em qual semana o domingo de folga substitui um dos dias da turma.
-- Cada linha vale para os domingos a partir de "inicio". Sem linhas, vale a semana vigente
-- (a que começa no próprio domingo), como era antes desta migração.
-- Aditiva e pode ser executada mais de uma vez.

create table if not exists public.regras_domingo (
  inicio         date primary key,
  semana         text not null check (semana in ('anterior', 'vigente', 'posterior')),
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid
);

drop trigger if exists regras_domingo_alteracao on public.regras_domingo;
create trigger regras_domingo_alteracao before insert or update on public.regras_domingo
  for each row execute function public.marcar_alteracao();

alter table public.regras_domingo enable row level security;
drop policy if exists regras_domingo_ler on public.regras_domingo;
drop policy if exists regras_domingo_inserir on public.regras_domingo;
drop policy if exists regras_domingo_alterar on public.regras_domingo;
drop policy if exists regras_domingo_excluir on public.regras_domingo;
create policy regras_domingo_ler on public.regras_domingo for select to authenticated using (public.pode_ler());
create policy regras_domingo_inserir on public.regras_domingo for insert to authenticated with check (public.pode_editar());
create policy regras_domingo_alterar on public.regras_domingo for update to authenticated using (public.pode_editar()) with check (public.pode_editar());
create policy regras_domingo_excluir on public.regras_domingo for delete to authenticated using (public.pode_editar());

revoke all on public.regras_domingo from anon;
grant select, insert, update, delete on public.regras_domingo to authenticated;

-- Faz a API enxergar a tabela nova na hora.
notify pgrst, 'reload schema';
