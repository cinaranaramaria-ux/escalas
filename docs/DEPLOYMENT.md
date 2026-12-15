# Implantação

1. Criar um projeto **novo** no Supabase (o projeto da versão anterior não é usado).
2. SQL Editor → colar e executar, em ordem e uma vez cada, os arquivos de `supabase/migrations/` (001, 002, 003, 004, 005, 006, 007).
3. Authentication → Providers → Email: manter ativo. Recomendado: exigir confirmação de e-mail. Opcional: desativar "Allow new users to sign up" e convidar usuários pelo painel.
4. Authentication → URL Configuration: colocar o endereço publicado do site (ex.: GitHub Pages) em Site URL e Redirect URLs.
5. Project Settings → API: copiar **Project URL** e a chave **anon/public** para `js/config.js`. Nunca usar a chave `service_role` no site.
6. Publicar a pasta (GitHub Pages servindo a raiz, ou qualquer hospedagem estática com HTTPS).
7. Primeiro acesso: criar a conta. **O primeiro usuário vira administrador**; os seguintes ficam "Aguardando" até um administrador liberar em Configurar → Usuários. Por isso, crie a sua conta antes de divulgar o endereço.

## Segurança
- Todas as tabelas têm RLS: sem login nada é acessível; Leitura só consulta; Administrador altera.
- Gravações da escala passam por funções com controle de versão (`salvar_rascunho`, `publicar_escala`, `descartar_rascunho`, `publicar_mes`).
- A página tem Content-Security-Policy que só permite scripts do próprio site e conexões com `*.supabase.co`.

## Migração de dados da versão anterior
Ainda não feita (pedido do usuário: fazer depois). Os cadastros antigos ficam no Supabase da versão anterior e precisarão de um script de conversão para colaboradores, regras, afastamentos, turnos e padrão.
