# Desenvolvimento

Sem build e sem dependências de produção. Node 24 usado nesta máquina.

## Rodar localmente
```powershell
node scripts/servidor.mjs 5180
```
Abrir `http://localhost:5180/?demo` (dados de exemplo) ou `http://localhost:5180/?demo=vazio` (começa do zero). Com `js/config.js` vazio, o site só abre em demonstração. O modo demonstração guarda tudo no `sessionStorage` da aba; nada sai do navegador.

## Testes (executados em 2026-12-05)
```powershell
node --test tests/regras.test.mjs
```
12 testes das regras puras: 5×2 com domingo a cada 21 dias e dia mantido, versões de turma, dias fixos, ciclo, vigência, prioridade dos afastamentos, geração do dia, avisos, mover, padrão e resumos.

```powershell
$env:NODE_PATH='C:\Users\vhera\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\node_modules'
node tests/ui.test.mjs
```
Chrome headless (Playwright 1.62.1 do runtime local, canal `chrome`). Bloqueia qualquer requisição que não seja do servidor local e falha se houver erro no console. Cobre: primeiros passos, gerar/explicar folga/publicar, PDF A4 de duas folhas, mover sem duplicar, conflito de edição, queda de rede com cópia no aparelho, cadastro com prévia da regra, papel de leitura e ausência de rolagem horizontal em 360/390/768/1280 px. Gera `tests/artifacts/` (ignorado pelo Git).

Em outra máquina: `npm install` (instala só o Playwright) e `npm test`. Essa instalação não foi executada aqui.

## Não testado
SQL de `supabase/migrations/001_inicial.sql` ainda não foi executado em um Postgres/Supabase real; o mesmo vale para `criarApiSupabase` contra o servidor real.
