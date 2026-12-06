# Estado atual

Atualizado em: 2026-12-05
- v2 implementada: login/papéis, Escala do dia, Calendário (gerar mês), Equipe, Configurar e Ajuda. Testes de regras (12) e de interface (10 casos) passaram em modo demonstração.
- Ligada ao Supabase real (`js/config.js`). Migrações 001, 002 e 003 executadas pelo usuário no projeto. Verificado: sem login, tabelas e funções retornam "permission denied". Primeira conta criada e confirmada pelo SQL; entrou como administrador e o sistema carregou do banco sem erros.
- Site ainda só em localhost. Nada commitado (repositório Git sem commits).

## Pendências
- Publicar (GitHub Pages) e configurar Site URL/Redirect URLs no Supabase (Authentication → URL Configuration).
- Teste ponta a ponta no banco real: cadastrar, gerar, publicar, conflito e conta de leitura/pendente.
- Migração dos cadastros da versão anterior (combinado para depois).
- Confirmar se contagem de fiscais por período e limite de folgas por dia devem voltar.
