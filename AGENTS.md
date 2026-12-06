# Instruções do projeto

## Contexto mínimo
- Escalas v2: reconstrução limpa do sistema de escalas (a versão anterior está em `../escalas` e não deve ser alterada).
- Frontend HTML/CSS/JavaScript em módulos ES, sem build e sem dependências de produção. Backend: Supabase (Auth + PostgREST + RLS), acessado por `fetch` em `js/api.js`.
- Responder em português brasileiro. Não tratar hipóteses como requisitos aprovados.
- Ao retomar, ler `docs/STATUS.md`. Regras de negócio: `docs/PROJECT.md`. Decisões: `docs/DECISIONS.md`.
- Comandos de validação: `docs/DEVELOPMENT.md`. Testes nunca chamam o Supabase real: usam o modo demonstração (`js/api.js` em memória).

## Regras de código
- Regras de negócio só em `js/regras.js` (funções puras, testadas por `node --test`).
- Acesso a dados só por `js/api.js`. Telas não chamam `fetch`.
- Nunca usar `innerHTML` com dados: criar elementos com `h()` de `js/ui.js`.
- Toda permissão é garantida no banco (RLS em `supabase/migrations`). O frontend apenas esconde o que o papel não pode fazer.
- Textos para o usuário: linguagem simples, dizendo o que acontece e o que fazer em seguida.

## Registros
- Atualizar somente registros afetados. STATUS curto; histórico no CHANGELOG. Não copiar segredos ou dados pessoais reais.
