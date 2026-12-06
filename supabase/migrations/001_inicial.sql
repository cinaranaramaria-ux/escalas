-- Escalas v2 — estrutura inicial.
-- Executar uma vez no SQL Editor de um projeto Supabase NOVO.
-- Segurança: RLS em todas as tabelas. O site usa somente a chave pública (anon);
-- quem pode ler ou editar é decidido aqui, pelo papel do usuário logado.

create extension if not exists pgcrypto;

-- ───────────────────────── Perfis e papéis ─────────────────────────
create table public.perfis (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  email     text not null,
  nome      text not null default '',
  papel     text not null default 'pendente' check (papel in ('admin','leitura','pendente')),
  criado_em timestamptz not null default now()
);

create or replace function public.meu_papel() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select papel from public.perfis where user_id = auth.uid()), 'pendente')
$$;
create or replace function public.pode_ler() returns boolean
language sql stable as $$ select public.meu_papel() in ('admin','leitura') $$;
create or replace function public.pode_editar() returns boolean
language sql stable as $$ select public.meu_papel() = 'admin' $$;

-- Novo usuário: o primeiro vira administrador; os demais aguardam aprovação.
create or replace function public.criar_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (user_id, email, nome, papel)
  values (
    new.id, new.email,
    coalesce(new.raw_user_meta_data->>'nome', ''),
    case when exists (select 1 from public.perfis where papel = 'admin') then 'pendente' else 'admin' end
  );
  return new;
end $$;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.criar_perfil();

-- Não deixar o último administrador perder o papel. (Excluir o usuário é permitido:
-- sem administrador, a próxima conta criada vira administradora.)
create or replace function public.proteger_ultimo_admin() returns trigger
language plpgsql as $$
begin
  if old.papel = 'admin' and (tg_op = 'DELETE' or new.papel <> 'admin')
     and (select count(*) from public.perfis where papel = 'admin') = 1 then
    raise exception 'ultimo_admin';
  end if;
  return coalesce(new, old);
end $$;
create trigger perfis_ultimo_admin before update on public.perfis
  for each row execute function public.proteger_ultimo_admin();

-- ───────────────────────── Auditoria simples ─────────────────────────
create or replace function public.marcar_alteracao() returns trigger
language plpgsql as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := auth.uid();
  return new;
end $$;

-- ───────────────────────── Cadastros ─────────────────────────
create table public.colaboradores (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null check (char_length(trim(nome)) between 1 and 80),
  funcao        text not null default '' check (char_length(funcao) <= 60),
  ativo         boolean not null default true,
  contrato_ate  date,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid
);

-- Turmas 5×2. Cada alteração é uma nova versão com data de início:
-- [{ "inicio": "2026-12-01", "dias": [2,4], "dia_mantido": 4, "intervalo_domingo": 21 }]
create table public.turmas (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null unique check (char_length(trim(nome)) between 1 and 40),
  versoes       jsonb not null default '[]' check (jsonb_typeof(versoes) = 'array'),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid
);

-- Regra de folga de cada pessoa, com vigência. Vale a de maior início <= data.
-- Turma: segue a turma e usa ciclo_base como domingo de referência.
-- Sem turma: dias_fixos (0=domingo … 6=sábado) e, opcionalmente, um ciclo.
create table public.regras_folga (
  id              uuid primary key default gen_random_uuid(),
  colaborador_id  uuid not null references public.colaboradores(id) on delete cascade,
  inicio          date not null,
  turma_id        uuid references public.turmas(id) on delete restrict,
  dias_fixos      smallint[] not null default '{}' check (dias_fixos <@ array[0,1,2,3,4,5,6]::smallint[]),
  ciclo_base      date,
  ciclo_intervalo smallint check (ciclo_intervalo between 1 and 365),
  atualizado_em   timestamptz not null default now(),
  atualizado_por  uuid,
  unique (colaborador_id, inicio),
  check (turma_id is null or ciclo_base is not null),
  check ((ciclo_base is null) = (ciclo_intervalo is null) or turma_id is not null)
);

create table public.afastamentos (
  id             uuid primary key default gen_random_uuid(),
  colaborador_id uuid not null references public.colaboradores(id) on delete cascade,
  tipo           text not null check (tipo in ('ferias','licenca','atestado','folga_extra')),
  inicio         date not null,
  fim            date not null,
  feriado_ref    date,
  observacao     text not null default '' check (char_length(observacao) <= 200),
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid,
  check (fim >= inicio),
  check (feriado_ref is null or tipo = 'folga_extra')
);

create table public.feriados (
  data           date primary key,
  nome           text not null check (char_length(trim(nome)) between 1 and 60),
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid
);

create table public.turnos (
  id             uuid primary key default gen_random_uuid(),
  nome           text not null default '' check (char_length(nome) <= 40),
  entrada        time not null,
  saida          time not null,
  periodo        text not null default 'manha' check (periodo in ('manha','tarde')),
  ordem          integer not null default 0,
  ativo          boolean not null default true,
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid
);

-- Blocos da escala além dos turnos (ex.: Fiscais, Jovem Aprendiz).
create table public.grupos (
  id             uuid primary key default gen_random_uuid(),
  nome           text not null check (char_length(trim(nome)) between 1 and 40),
  colunas        text[] not null default '{}',
  pagina         smallint not null default 2 check (pagina in (1,2)),
  ordem          integer not null default 0,
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid
);

-- Padrão da escala: quem fica em cada turno e grupo quando o dia é gerado.
create table public.padrao (
  id             smallint primary key default 1 check (id = 1),
  conteudo       jsonb not null default '{"turnos":{},"grupos":{}}' check (jsonb_typeof(conteudo) = 'object'),
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid
);
insert into public.padrao (id) values (1);

-- Uma linha por data. "publicada" é a versão oficial (a única que imprime);
-- "rascunho" guarda edições ainda não publicadas. versao evita sobrescrever
-- o trabalho de outra pessoa.
create table public.escalas (
  data           date primary key,
  rascunho       jsonb,
  publicada      jsonb,
  versao         integer not null default 1,
  publicada_em   timestamptz,
  publicada_por  uuid,
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid
);

do $$
declare t text;
begin
  foreach t in array array['colaboradores','turmas','regras_folga','afastamentos','feriados','turnos','grupos','padrao','escalas'] loop
    execute format('create trigger %I_alteracao before insert or update on public.%I for each row execute function public.marcar_alteracao()', t, t);
  end loop;
end $$;

-- ───────────────────────── Permissões (RLS) ─────────────────────────
alter table public.perfis enable row level security;
create policy perfis_ler on public.perfis for select to authenticated
  using (user_id = auth.uid() or public.pode_editar());
create policy perfis_editar on public.perfis for update to authenticated
  using (public.pode_editar()) with check (public.pode_editar());
create policy perfis_excluir on public.perfis for delete to authenticated
  using (public.pode_editar());

do $$
declare t text;
begin
  foreach t in array array['colaboradores','turmas','regras_folga','afastamentos','feriados','turnos','grupos','padrao','escalas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I_ler on public.%I for select to authenticated using (public.pode_ler())', t, t);
    execute format('create policy %I_inserir on public.%I for insert to authenticated with check (public.pode_editar())', t, t);
    execute format('create policy %I_alterar on public.%I for update to authenticated using (public.pode_editar()) with check (public.pode_editar())', t, t);
    execute format('create policy %I_excluir on public.%I for delete to authenticated using (public.pode_editar())', t, t);
  end loop;
end $$;


-- ───────────────────────── Operações da escala ─────────────────────────
-- Todas exigem a versão que o usuário viu. Se outra pessoa salvou antes,
-- falham com "conflito" e nada é sobrescrito.

create or replace function public.salvar_rascunho(p_data date, p_conteudo jsonb, p_versao integer)
returns public.escalas language plpgsql security invoker set search_path = public as $$
declare r public.escalas;
begin
  if not public.pode_editar() then raise exception 'sem_permissao'; end if;
  if coalesce(p_versao, 0) = 0 then
    insert into escalas (data, rascunho) values (p_data, p_conteudo)
      on conflict (data) do nothing returning * into r;
  else
    update escalas set rascunho = p_conteudo, versao = versao + 1
      where data = p_data and versao = p_versao returning * into r;
  end if;
  if r is null then raise exception 'conflito'; end if;
  return r;
end $$;

create or replace function public.publicar_escala(p_data date, p_conteudo jsonb, p_versao integer)
returns public.escalas language plpgsql security invoker set search_path = public as $$
declare r public.escalas;
begin
  if not public.pode_editar() then raise exception 'sem_permissao'; end if;
  if coalesce(p_versao, 0) = 0 then
    insert into escalas (data, publicada, publicada_em, publicada_por)
      values (p_data, p_conteudo, now(), auth.uid())
      on conflict (data) do nothing returning * into r;
  else
    update escalas set publicada = p_conteudo, rascunho = null, versao = versao + 1,
           publicada_em = now(), publicada_por = auth.uid()
      where data = p_data and versao = p_versao returning * into r;
  end if;
  if r is null then raise exception 'conflito'; end if;
  return r;
end $$;

create or replace function public.descartar_rascunho(p_data date, p_versao integer)
returns public.escalas language plpgsql security invoker set search_path = public as $$
declare r public.escalas;
begin
  if not public.pode_editar() then raise exception 'sem_permissao'; end if;
  update escalas set rascunho = null, versao = versao + 1
    where data = p_data and versao = p_versao returning * into r;
  if r is null then raise exception 'conflito'; end if;
  if r.publicada is null then delete from escalas where data = p_data; end if;
  return r;
end $$;

-- Publica vários dias de uma vez (tudo ou nada).
-- p_dias: [{ "data": "2026-12-01", "conteudo": {...} }, ...]
-- Sem p_substituir, dias que já têm escala ou rascunho são mantidos.
create or replace function public.publicar_mes(p_dias jsonb, p_substituir boolean default false)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  item jsonb; d date; atual public.escalas;
  criados int := 0; substituidos int := 0; mantidos jsonb := '[]';
begin
  if not public.pode_editar() then raise exception 'sem_permissao'; end if;
  for item in select * from jsonb_array_elements(p_dias) loop
    d := (item->>'data')::date;
    select * into atual from escalas where data = d for update;
    if atual is null then
      insert into escalas (data, publicada, publicada_em, publicada_por)
        values (d, item->'conteudo', now(), auth.uid());
      criados := criados + 1;
    elsif not p_substituir then
      mantidos := mantidos || to_jsonb(d);
    else
      update escalas set publicada = item->'conteudo', rascunho = null, versao = versao + 1,
             publicada_em = now(), publicada_por = auth.uid()
        where data = d;
      substituidos := substituidos + 1;
    end if;
  end loop;
  return jsonb_build_object('criados', criados, 'substituidos', substituidos, 'mantidos', mantidos);
end $$;

-- Visitantes sem login não acessam nada. Fica no fim para valer também
-- para as funções acima (o Supabase concede acesso a anon por padrão).
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon, public;
grant execute on function public.meu_papel(), public.pode_ler(), public.pode_editar() to authenticated;
grant execute on function public.salvar_rascunho(date, jsonb, integer),
  public.publicar_escala(date, jsonb, integer),
  public.descartar_rascunho(date, integer),
  public.publicar_mes(jsonb, boolean) to authenticated;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke execute on functions from anon, public;
