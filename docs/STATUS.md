# Estado atual

Atualizado em: 2026-12-05
- v2 implementada: login/papéis, Escala do dia, Calendário (gerar mês), Equipe, Configurar e Ajuda. Testes de regras (12) e de interface (10 casos) passaram em modo demonstração.
- Ligada ao Supabase real (`js/config.js`). Migrações 001, 002 e 003 executadas pelo usuário no projeto. Verificado: sem login, tabelas e funções retornam "permission denied". Primeira conta criada e confirmada pelo SQL; entrou como administrador e o sistema carregou do banco sem erros.
- Publicado em https://cinaranaramaria-ux.github.io/escalas/ (GitHub Pages, branch main, raiz; repositório cinaranaramaria-ux/escalas, victor-orbbotia como colaborador com escrita). Site URL e Redirect URLs configurados no Supabase pelo usuário. Página publicada abre a tela de entrada sem erros no console.
- Links de e-mail (confirmação e "Esqueci a senha") tratados no app; redefinição de senha ainda não testada com e-mail real.

## Pendências
- Teste ponta a ponta no banco real: cadastrar, gerar, publicar, conflito e conta de leitura/pendente.
- Migração dos cadastros: ferramenta pronta em `scripts/migracao/` (testes com dados fictícios). Recomendado: `--padrao=5x2` (5×2 é a escala principal) e conferir a prévia (`--previa`) antes de importar. Export real já convertido e conferido contra a regra antiga (sem diferenças nas folgas 5×2). Decisões confirmadas (D006). Falta o usuário importar o SQL no projeto novo e conferir na v2.
- Rodar `supabase/migrations/004_impressao_classica.sql` no Supabase para gravar intervalo do turno e cor da pessoa (impressão clássica).
- Confirmar se o limite de folgas por dia deve voltar (a contagem de fiscais por período voltou na impressão clássica).
