# Changelog

## 2026-12-05 — v2 inicial
- Reconstrução completa: HTML/CSS/JS em módulos sem build, Supabase com RLS, modos unificados.
- Validação: testes de regras (12) e de interface no Chrome headless (10 casos, incluindo PDF A4 e larguras de 360 a 1280 px), somente com dados de demonstração.

## 2026-12-05 — Publicação
- Ligada ao Supabase real (migrações 001–003) e publicada no GitHub Pages.
- Tratamento dos links de e-mail: confirmação, redefinição de senha e link expirado.

## 2026-12-05 — Preparação da migração
- `scripts/migracao/`: consulta de export (somente leitura) para o projeto antigo, conversor Node sem dependências que gera o SQL de INSERTs para a v2, e mapeamento com decisões a confirmar.
- Prévia de conferência (`--previa`): HTML local com as folgas de cada pessoa nas próximas semanas, agrupadas por turma (domingo de folga, folga mantida, afastamentos).
- Validação: 11 testes com dados fictícios (`tests/migracao.test.mjs`). Nada executado em banco real.
