-- Quadros livres: tabelas montadas à mão (ex.: folgas da semana e domingos por turma),
-- com blocos e pessoas arrastadas entre eles. Não interferem nas escalas nem nas regras.
-- Aditiva e pode ser executada mais de uma vez.

create table if not exists public.quadros (
  id             uuid primary key default gen_random_uuid(),
  nome           text not null check (char_length(nome) between 1 and 80),
  conteudo       jsonb not null default '{"blocos":[]}' check (jsonb_typeof(conteudo) = 'object'),
  ordem          integer not null default 0,
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid
);

drop trigger if exists quadros_alteracao on public.quadros;
create trigger quadros_alteracao before insert or update on public.quadros
  for each row execute function public.marcar_alteracao();

alter table public.quadros enable row level security;
drop policy if exists quadros_ler on public.quadros;
drop policy if exists quadros_inserir on public.quadros;
drop policy if exists quadros_alterar on public.quadros;
drop policy if exists quadros_excluir on public.quadros;
create policy quadros_ler on public.quadros for select to authenticated using (public.pode_ler());
create policy quadros_inserir on public.quadros for insert to authenticated with check (public.pode_editar());
create policy quadros_alterar on public.quadros for update to authenticated using (public.pode_editar()) with check (public.pode_editar());
create policy quadros_excluir on public.quadros for delete to authenticated using (public.pode_editar());

revoke all on public.quadros from anon;
grant select, insert, update, delete on public.quadros to authenticated;
