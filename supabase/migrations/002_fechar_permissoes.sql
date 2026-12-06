-- Fecha permissões que o Supabase concede por padrão a visitantes (anon)
-- em funções e tabelas criadas no schema public. Pode ser executado mais de uma vez.

revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon, public;

-- Funções usadas pelo site: só usuários logados (o papel é conferido dentro delas e pelo RLS).
grant execute on function public.meu_papel(), public.pode_ler(), public.pode_editar() to authenticated;
grant execute on function public.salvar_rascunho(date, jsonb, integer),
  public.publicar_escala(date, jsonb, integer),
  public.descartar_rascunho(date, integer),
  public.publicar_mes(jsonb, boolean) to authenticated;

-- Objetos criados no futuro também não ficam abertos a visitantes.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke execute on functions from anon, public;
