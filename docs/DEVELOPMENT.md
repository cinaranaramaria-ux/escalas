# Desenvolvimento

Sem build e sem dependências de produção. Node 24 usado nesta máquina.

## Rodar localmente
```powershell
node scripts/servidor.mjs 5180
```
Abrir `http://localhost:5180/?demo` (dados de exemplo) ou `http://localhost:5180/?demo=vazio` (começa do zero). Com `js/config.js` vazio, o site só abre em demonstração. O modo demonstração guarda tudo no `sessionStorage` da aba; nada sai do navegador.

## Testes (executados em 2026-12-14)
```powershell
node --test tests/regras.test.mjs
```
21 testes das regras puras: 5×2 com domingo a cada 21 dias e dia mantido, versões de turma, horário de domingo do turno, horário próprio da pessoa (campos e leitura da observação antiga), férias fora das folgas, dias fixos, ciclo, vigência, prioridade dos afastamentos, geração do dia, avisos, mover, reordenar, copiar dia para outra data (ajustada e exata), situação de cada pessoa no dia (escala salva antes da previsão) e horário da pessoa no padrão, padrão, resumos e regra do domingo (três semanas e troca de regra sem descontar duas vezes).

```powershell
node --test tests/manual.test.mjs
```
2 testes da escala manual (`js/manual.js`): começar pelo padrão sem regras de folga e trocar só a data e o feriado.

```powershell
node --test tests/quadro.test.mjs
```
3 testes dos quadros livres (`js/quadro.js`): mover entre blocos e reordenar, limpeza de repetidos e quadro inicial a partir das turmas (bloco por turma e domingo de folga, usando a regra vigente).

```powershell
$env:NODE_PATH='C:\Users\vhera\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\node_modules'
node tests/ui.test.mjs
```
Chrome headless (Playwright 1.62.1 do runtime local, canal `chrome`). Bloqueia qualquer requisição que não seja do servidor local e falha se houver erro no console. Cobre: primeiros passos, gerar/explicar folga/publicar, impressão nos modelos Clássico e Novo (estrutura, cores, contagens e PDF A4 de duas folhas), mover sem duplicar, conflito de edição, queda de rede com cópia no aparelho, cadastro com prévia da regra, horário próprio da pessoa (diálogo com entrada/intervalo/saída), turno com horário de domingo (cadastro e geração), ordem dos nomes no padrão (setas, salvar e recarregar), copiar e colar um dia em outro (ajustado às folgas e cópia exata), mudança de regra programada (aviso, prévia e cancelamento ao trocar a turma), quadro livre (criar pelas turmas, novo bloco, mover tocando no nome, salvar e recarregar no celular, imprimir com três blocos por linha em uma folha A4), aba Folgas (calendário por pessoa com motivo ao tocar, dar folga e escalar no dia direto do calendário, ver ficha, impressão dos calendários filtrados e de todos, busca, grade do mês com X nas folgas, período parcial e PDF A4 deitado de uma folha), regra do domingo (salvar, trocar e excluir), escala manual (horários na tabela, folgas, turno novo, nome fora do cadastro, salvar, imprimir vários dias mudando só a data, duplicar e copiar um dia), papel de leitura e ausência de rolagem horizontal em 360/390/768/1280 px. Gera `tests/artifacts/` (ignorado pelo Git).

Em outra máquina: `npm install` (instala só o Playwright) e `npm test`. Essa instalação não foi executada aqui.

## Migração da versão antiga (executado em 2026-12-05)
```powershell
node --test tests/migracao.test.mjs
```
12 testes do conversor `scripts/migracao/converter.mjs` e da prévia `scripts/migracao/previa.mjs` com `tests/migracao/export-ficticio.json` (dados inventados): SQL conferido contra o esquema das migrações (001–004), restrições, folgas resultantes via `js/regras.js`, avisos, prévia e linha de comando. Uso e mapeamento em `scripts/migracao/README.md`.

## Não testado
As migrações 001–003 foram executadas no Supabase real e o login funcionou; cadastro, geração e publicação ainda não foram exercitados no servidor real. O SQL gerado pelo conversor de migração não foi executado em Postgres.
