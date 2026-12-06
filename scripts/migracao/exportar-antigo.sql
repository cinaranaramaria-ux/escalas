-- Export dos cadastros da versão antiga (projeto Supabase ANTIGO).
-- Somente leitura: não altera nada. Escalas publicadas e rascunhos não são exportados.
--
-- Como usar:
-- 1. No projeto antigo, abra o SQL Editor, cole este arquivo e execute.
-- 2. O resultado é uma única célula "export". Copie o conteúdo inteiro e salve
--    como export-antigo.json (fora do repositório: contém dados pessoais).
-- 3. Rode o conversor: node scripts/migracao/converter.mjs export-antigo.json migracao.sql
--
-- Se aparecer o erro "relation public.configuracoes_5x2 does not exist", o modo 5×2
-- nunca foi instalado: use a consulta alternativa no fim deste arquivo.

select jsonb_build_object(
  'formato', 'escalas-antigo/1',
  'exportado_em', now(),
  'funcionarios', coalesce((select jsonb_agg(to_jsonb(f) order by f.nome) from public.funcionarios f), '[]'::jsonb),
  'config_normal', (select to_jsonb(c) from public.configuracoes_sistema c where c.id = 'global'),
  'config_5x2', (select to_jsonb(c) from public.configuracoes_5x2 c where c.id = 'global')
)::text as export;

-- Consulta alternativa (sem modo 5×2): apague a consulta acima e descomente esta.
-- select jsonb_build_object(
--   'formato', 'escalas-antigo/1',
--   'exportado_em', now(),
--   'funcionarios', coalesce((select jsonb_agg(to_jsonb(f) order by f.nome) from public.funcionarios f), '[]'::jsonb),
--   'config_normal', (select to_jsonb(c) from public.configuracoes_sistema c where c.id = 'global'),
--   'config_5x2', null
-- )::text as export;
