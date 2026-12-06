# Migração dos cadastros da versão antiga

Leva colaboradores, regras de folga, turmas 5×2, férias, ausências, folgas extras, feriados, turnos, blocos e o padrão da escala da versão antiga (`../escalas`, n8n + PostgreSQL) para a v2. **Escalas publicadas e rascunhos antigos não são migrados.**

Nada aqui acessa banco ou rede: você roda a consulta no projeto antigo, o conversor gera um SQL local e você roda esse SQL no projeto novo.

## Passo a passo
1. **Exportar (projeto antigo).** SQL Editor → colar [`exportar-antigo.sql`](exportar-antigo.sql) → executar. Copiar a célula `export` inteira e salvar como `export-antigo.json` **fora do repositório** (tem dados pessoais).
2. **Converter (nesta máquina).** Com o 5×2 como escala principal:
   ```powershell
   node scripts/migracao/converter.mjs C:\caminho\export-antigo.json C:\caminho\migracao.sql --padrao=5x2 --previa=C:\caminho\previa.html
   ```
   Opções:
   - `--padrao=5x2`: turnos e padrão da escala vêm do modo 5×2 (sem a opção, vêm do Normal).
   - `--previa=arquivo.html`: gera a prévia de conferência. `--previa-inicio=AAAA-MM-DD` (padrão: hoje; sempre começa no domingo da semana) e `--semanas=N` (padrão 6, até 26).
   - `--inicio=AAAA-MM-DD`: início das regras do modo Normal (padrão `2000-01-01`).
3. **Conferir antes de importar.**
   - Abra `previa.html` no navegador: uma linha por pessoa, agrupadas pela turma, com cada dia das próximas semanas. **D** = domingo de folga, **M** = folga mantida na semana do domingo, **F** = folga semanal, **Fé/L/A/E** = férias, licença, atestado, folga extra. Passe o mouse numa célula para ver o motivo; a última linha conta quantos estão fora da escala em cada dia.
   - Compare com a escala real. Se algo estiver errado, corrija na versão antiga, exporte de novo e converta outra vez — ou importe e corrija depois na ficha da pessoa na v2.
   - Os avisos saem no terminal, no topo do `migracao.sql` e no fim da prévia.
   - O export, o SQL e a prévia têm nomes de pessoas: guarde fora do repositório e não compartilhe.
4. **Importar (projeto novo).** SQL Editor → colar `migracao.sql` → executar. Roda numa transação: qualquer erro desfaz tudo. Recusa rodar se já houver colaboradores, turmas, turnos, blocos, feriados ou afastamentos.
5. Abrir a v2, conferir Equipe (regra de cada pessoa), Configurar (turnos, blocos, padrão) e gerar um dia de teste.

## O que a versão antiga guardava
- `public.funcionarios`: uma linha por pessoa. Campos em texto, quase todos JSON:
  - `folga_fixa`: lista `[{tipo:'fixa', dia:'0'..'6'}, {tipo:'ciclo', dia, intervalo, dataBase}]`, ou, em cadastros muito antigos, um dia solto (`'3'`) com `ciclo_dias` + `ciclo_data_base`.
  - `folgas_extras`: `[{data, desc, feriadoRef?}]` ou `['AAAA-MM-DD']`.
  - `json_excecoes` (ausências): `[{ini, fim, motivo}]`, motivo em texto livre.
  - `ferias_ini`/`ferias_fim` (um período só), `data_limite` (desativa depois da data), `cor`, `alerta`.
- `public.configuracoes_sistema` (modo Normal) e `public.configuracoes_5x2` (modo 5×2), linha `id='global'`, mesmas colunas:
  - `cfg_turnos`: `[{id, nome, ent, int, sai, periodo:'manha'|'tarde_noite', defaultPessoas:'Nome A,Nome B'}]`.
  - `cfg_fiscais_padrao`: `[{nome, ent, int, sai, periodo}]`; `cfg_excecoes_padrao`: `[{nomes, ent, int, sai}]` (horário diferente para quem está num turno).
  - `cfg_tabelas_extras`: `[{id, titulo, colunas:['NOME', ...], defaultRows:[{NOME:'..', COL:'..'}], regraEscala}]`.
  - `cfg_alertas`: avisos ligados/desligados, `feriados: [{data, nome}]` e, no 5×2, `turmas5x2: [{inicio, turmas:[{id, nome, dias, diaMantido, membros, referencias, usarFixasCadastro, folgasFixasDomSeg}]}]` — uma vigência global com todas as turmas.
  - Limite de folgas (`modo_limite`, `max_folgantes`, `trava_estrita`) e cores.

## Mapeamento

| Antigo | Novo | Como |
|---|---|---|
| `funcionarios` (id, nome) | `colaboradores` | `id` novo é um UUID derivado do id antigo (mesmo export → mesmo SQL). `nome` aparado, até 80 caracteres. `funcao` vazia, `ativo` = sim. |
| `data_limite` | `colaboradores.contrato_ate` | Mesma regra: indisponível depois da data. |
| `folga_fixa` tipo `fixa` | `regras_folga.dias_fixos` | Todos os dias fixos juntos, numa regra com início `--inicio` (padrão 2000-01-01). |
| `folga_fixa` tipo `ciclo` | `regras_folga.ciclo_base` + `ciclo_intervalo` | Só o primeiro ciclo válido (a v2 aceita um). |
| `turmas5x2[].turmas[]` | `turmas` (uma por turma) | Agrupadas pelo id antigo da turma (`a`, `b`, …). Cada vigência vira uma versão `{inicio, dias, dia_mantido, intervalo_domingo: 21}`; versões iguais seguidas não se repetem. `dia_mantido` sem valor salvo segue a regra antiga (A → quinta, B → sexta, outras → 2º dia). |
| membro de turma | `regras_folga` com `turma_id` e `ciclo_base` | Nova regra na data da vigência. `ciclo_base` = referência individual da turma ou, sem ela, o ciclo de domingo do cadastro (mesma busca da versão antiga). |
| membro com "usar dias fixos do cadastro" | `regras_folga.dias_fixos` | Dias fixos do cadastro, sem turma (como na versão antiga). |
| membro com exceção "Dom e Seg" | `regras_folga.dias_fixos = {0,1}` | |
| saiu de todas as turmas | `regras_folga` | Volta à regra do modo Normal na data da vigência. Sem regra Normal: regra vazia (sem folgas automáticas). |
| `ferias_ini`/`ferias_fim` | `afastamentos` tipo `ferias` | Só se as duas datas forem válidas. |
| `json_excecoes` | `afastamentos` | Tipo pelo motivo: atestado/médico/doença/consulta → `atestado`; férias → `ferias`; licença/maternidade/paternidade/afastamento/INSS → `licenca`; outro → `licenca` com aviso. Motivo vai para `observacao` (o padrão "Atestado / Ausência" é omitido). |
| `folgas_extras` | `afastamentos` tipo `folga_extra`, um dia | `desc` → `observacao` (omitida se "Folga Extra"); `feriadoRef` → `feriado_ref`. |
| `cfg_alertas.feriados` (dos dois modos) | `feriados` | União por data; nome diferente na mesma data → fica o do modo Normal, com aviso. |
| `cfg_turnos` | `turnos` | `ent`/`sai` → `entrada`/`saida`; `tarde_noite` → `tarde`; sem período: antes das 11h = manhã. Ordem da lista. Sem horário válido: descartado. |
| `defaultPessoas` | `padrao.conteudo.turnos[turno]` | Nomes ligados aos cadastros pelo nome (sem acento/maiúsculas). |
| `cfg_excecoes_padrao` | `nota` da pessoa no padrão do turno | Ex.: `07:00 – 16:20 · int. 12:00/14:00`. |
| `cfg_fiscais_padrao` | bloco "Fiscais" (`grupos`, 1ª folha) + padrão | Colunas `Horário` (`ent – sai`) e `Intervalo`. |
| `cfg_tabelas_extras` | `grupos` (2ª folha) + padrão | `titulo` → `nome`; 1ª coluna (nome da pessoa) sai das colunas; até 6 colunas; valores até 40 caracteres. |

## Não migrado
- Escalas publicadas, rascunhos e tabelas antigas de escala (`escalas`, `escalas_simplificada`, `escalas_5x2`, `*_escala`, `escala_rascunhos`, `rascunhos_5x2`).
- `cor` e `alerta` de cada pessoa; avisos ligados/desligados, cores do sistema e limite de folgas (`modo_limite`, `max_folgantes`, `trava_estrita`) — a v2 não tem esses recursos; o limite está em "Fora do escopo atual" de `docs/PROJECT.md`.
- `int` (intervalo) dos turnos: o turno da v2 não tem esse campo.
- Período manhã/tarde dos fiscais e a regra "seguir 5×2 / regras próprias" das tabelas extras (na v2 cada pessoa já tem sua regra).
- Turnos e padrão do modo que não foi escolhido em `--padrao`.

## Decisões para o usuário confirmar
1. **Quem está numa turma 5×2 passa a seguir a turma.** Na versão antiga a mesma pessoa podia ter a regra do modo Normal numa escala e a da turma na outra. A v2 tem uma escala só: a partir da vigência, vale a turma; antes dela (e se sair da turma), vale a regra do Normal.
2. **Turnos e padrão vêm de um modo só.** Como o 5×2 será a escala principal, a recomendação é `--padrao=5x2`. Sem a opção, vêm do modo Normal.
3. **Início das regras do modo Normal = 2000-01-01** ("desde sempre"). Alternativa: `--inicio=` com a data real em que as regras começaram.
4. **Ausências de motivo não reconhecido viram "licença"**, com aviso por item para corrigir depois na ficha.
5. **Membro de turma sem domingo de referência** (nem na turma nem no cadastro): a v2 exige a referência, então vira folga fixa nos dois dias da turma, sem domingos, com aviso. Na versão antiga essa pessoa também nunca folgava domingo.
6. **Pessoas com mais de um ciclo**: fica só o primeiro; ciclo de múltiplo de 7 cuja data-base cai em outro dia da semana (nunca dava folga) é descartado; ciclo que não é múltiplo de 7 é migrado, mas na v2 folga em todo dia do ciclo (a antiga exigia também o dia da semana).
7. **Exceções de horário viram nota no turno** e **fiscais viram o bloco "Fiscais"** na primeira folha com colunas Horário e Intervalo; tabelas extras vão para a segunda folha.
8. **Nomes repetidos**: o padrão antigo ligava pessoas pelo nome; com dois cadastros de mesmo nome, o padrão aponta para o primeiro.
9. **Domingo de referência posterior à vigência**: a versão antiga não dava folga de domingo antes da referência; a v2 aplica o ciclo também para trás. Só afeta datas anteriores à referência (passadas, já que escalas antigas não migram).
10. **Escalas publicadas antigas não migram** (como combinado). Se precisar do histórico, dá para estender o export e converter depois.

## Testes
```powershell
node --test tests/migracao.test.mjs
```
Usa `tests/migracao/export-ficticio.json` (dados inventados). 11 testes. Confere: SQL dividido em comandos com colunas e valores batendo com `supabase/migrations/001_inicial.sql`; restrições do esquema (chaves, únicos, checks); folgas resultantes calculadas por `js/regras.js` para turma 5×2, dias fixos, ciclos, afastamentos e contrato; avisos esperados; opção `--padrao=5x2`; export sem 5×2; saída determinística, linha de comando e a prévia (códigos D/M/F, agrupamento por turma, totais por dia, HTML escapado). O SQL gerado **não** foi executado num Postgres real.
