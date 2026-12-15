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
- Conversor alinhado à regra 5×2 da versão publicada: só a última configuração de turmas vale, agenda própria do 5×2 (dias fixos ou ciclo), `ciclosSemanas`, referência de domingo futura e tabela de regras próprias.
- Conversor leva a cor das pessoas e o intervalo dos turnos (colunas da migração 004) e recusa rodar sem ela.
- Validação: 12 testes com dados fictícios (`tests/migracao.test.mjs`). Export real convertido localmente e comparado com uma reimplementação da regra 5×2 antiga: nenhuma diferença em 10 semanas. Nada executado em banco real.

## 2026-12-05 — Dois modelos de impressão
- Diálogo de imprimir com escolha de modelo, lembrada no aparelho: **Clássico** (padrão), cópia da folha da versão antiga (verde #00b050 e amarelo #ffc000, Calibri, tabela por turno com Colaboradores/Entrada/Intervalo/Saída, quadro de caixas e fiscais por período e folgas, observações, blocos extras na 2ª folha, mesmas medidas dos tamanhos 0/50/100%), e **Novo**.
- Turno ganha "Intervalo" e pessoa ganha "Cor na impressão clássica" (migração `004_impressao_classica.sql`). O site só envia esses campos quando preenchidos, então funciona antes da migração.
- Horário diferente na nota da pessoa ("10:00 – 16:00 · int. 13:00", "entra 09:00", "sai 15:00") vai para as colunas; o resto da nota fica ao lado do nome.
- Validação: teste de interface confere estrutura, cores, intervalo, contagem de fiscais e PDF de 2 folhas nos dois modelos; PDF clássico conferido visualmente.

## 2026-12-06 — Férias fora das folgas
- Quem está de férias não entra na lista de folgas nem na contagem do calendário e não sai na impressão (nos dois modelos). No dia, aparece numa linha separada "De férias", com o motivo. Vale também para dias já publicados (filtro na exibição).
- Validação: teste de regra e teste de interface que confere a impressão com alguém de férias.

## 2026-12-11 — Horário diferente no domingo
- Turno pode ter entrada, saída e intervalo próprios no domingo (ex.: 12:36 na semana, 11:36 no domingo). Só as escalas de domingo geradas depois usam esse horário; dias já gerados ou publicados não mudam. Migração `005_horario_domingo.sql` (só acrescenta colunas); o site só envia os campos quando usados.
- Validação: teste de regra (domingo usa o horário próprio, outros dias e o padrão não) e teste de interface (cadastro e geração de um domingo). Os 14 testes de regras e os 11 casos de interface passaram.

## 2026-12-13 — Horário próprio da pessoa em campos
- Na escala e no padrão, "Horário e observação" tem campos de entrada, início e fim do intervalo e saída (vazio = horário do turno), além da observação. Na impressão clássica cada campo vai para a sua coluna; ao lado do nome fica só a observação.
- Observações antigas com horário escrito ("12:36 - 22:00 INT. 16:00/17:00", "saída 15h") são lidas e separadas em campos ao gerar o dia, ao abrir o padrão e ao imprimir, inclusive em dias já publicados. O que é igual ao turno é descartado, para a pessoa seguir o horário de domingo do turno. O conversor de migração já grava em campos.
- Validação: 15 testes de regras, 12 de migração e 12 casos de interface passaram (dados de demonstração).

## 2026-12-13 — Ordem dos nomes no padrão e no dia
- Setas de subir e descer ao lado de cada nome nos turnos e blocos, no Padrão da escala e na Escala do dia. No computador, também dá para arrastar um nome para cima de outro. A ordem é a da impressão e das escalas geradas a partir do padrão.
- Validação: 16 testes de regras e 13 casos de interface passaram (dados de demonstração).

## 2026-12-13 — Copiar e colar a escala de um dia
- Na Escala do dia (administrador), "Copiar" guarda a escala mostrada neste aparelho; em outro dia, "Colar {dia}" cria um rascunho igual: mesmas pessoas, lugares e ordem, horários próprios, valores dos blocos, folgas marcadas à mão e observações. Dia que já tem escala pede confirmação; a publicada continua valendo até publicar de novo.
- Os turnos usam o horário da nova data (ex.: domingo). Quem folga, está de férias ou afastado no novo dia vai para "Folgas" e aparece num aviso com o motivo.
- Validação: 17 testes de regras, 12 de migração e 14 casos de interface passaram (dados de demonstração).

## 2026-12-14 — Mudanças de regra programadas visíveis na ficha
- Problema: a migração cria, para quem tinha o domingo de referência no futuro, uma regra de turma que começa nesse domingo. Ao trocar a pessoa de turma "a partir de hoje", essa regra antiga programada continuava valendo a partir da data dela, e a ficha não mostrava isso (a prévia ignorava as regras da pessoa).
- A ficha agora avisa as mudanças programadas (data e regra), com botão para cancelar cada uma. A prévia das 4 semanas usa as regras reais da pessoa como ficarão ao salvar. Ao trocar a regra, se houver mudança programada depois da data escolhida, o sistema pergunta se deve cancelá-la.
- Validação: 17 testes de regras e 15 casos de interface passaram (dados de demonstração).

## 2026-12-14 — Aba Quadros (tabelas livres)
- Nova aba "Quadros": tabelas montadas à mão, como a folha de folgas da semana e domingos por turma. Blocos com título e detalhe; pessoas movidas tocando no nome (celular) ou arrastando (computador), com ordem dentro do bloco; lista "Sem bloco" com busca; vários quadros (criar, renomear, duplicar, excluir). Salvamento manual com aviso de alteração por outra pessoa. Não mexe em escalas nem regras.
- "Começar pelas turmas" monta um bloco por turma e domingo de folga, já com as pessoas, pela regra vigente.
- Migração `006_quadros.sql` (tabela `quadros` com RLS: leitura para quem lê, edição só administrador). No celular, "Ajuda" sai da barra inferior (continua no menu da conta) para caber "Quadros".
- Validação: 17 testes de regras, 3 de quadros, 12 de migração e 16 casos de interface passaram (dados de demonstração). Migração 006 não executada em banco real.

## 2026-12-14 — Imprimir quadros
- Botão "Imprimir" na aba Quadros (também para a conta de leitura): folha A4 com o nome do quadro em verde e cada bloco com título e detalhe em amarelo e os nomes abaixo, como a impressão clássica. Escolhas de blocos por linha (1, 2 ou 3) e tamanho, lembradas no aparelho. Imprime o que está na tela, inclusive o que ainda não foi salvo.
- Validação: 16 casos de interface passaram, incluindo o PDF A4 de uma folha com três blocos por linha.

## 2026-12-14 — Colar como cópia exata
- Ao colar uma escala, o sistema mostra quem da cópia folga no novo dia pela regra e deixa escolher: **Cópia exata** (tudo igual, essas pessoas trabalham como exceção; mesmas folgas e observações) ou **Ajustar às folgas deste dia** (comportamento anterior). A escolha fica lembrada no aparelho; a exata é o padrão. Nos dois casos, data, feriado e horário dos turnos seguem o novo dia.
- Validação: 17 testes de regras e 16 casos de interface passaram (dados de demonstração).

## 2026-12-14 — Aba Folgas
- Nova aba "Folgas" com duas visões do mês: **Por pessoa** (um calendário para cada pessoa, com a regra em texto e o total de folgas) e **Grade do mês** (uma linha por pessoa com função, entrada, intervalo e saída do padrão, e X nos dias de folga, como a folha de papel). Tocar em qualquer dia abre o motivo e o atalho para a escala do dia.
- Vale a escala salva do dia (inclusive folgas trocadas à mão); dias sem escala mostram a previsão pela regra, em tom mais claro. Férias, licença e atestado aparecem como "F".
- Busca, filtros por função e turma, ordem (padrão da escala, nome, função ou entrada) e período (do dia X até Y) na grade. Impressão da grade em A4 deitado, com domingos e feriados destacados e escolha de tamanho.
- Validação: 19 testes de regras e 17 casos de interface passaram (dados de demonstração), incluindo o PDF de uma folha.

## 2026-12-14 — Folgas: imprimir por pessoa e mudar o dia direto do calendário
- "Imprimir" também na visão Por pessoa: um calendário do mês por pessoa (nome, função, regra, total de folgas, X nas folgas e F nas ausências), 2, 3 ou 4 por linha em A4. Imprime quem está na tela: todos ou só os filtrados.
- Ao tocar num dia: "Ver ficha" abre a ficha da pessoa; o administrador pode "Dar folga neste dia" ou "Escalar neste dia" (escolhendo o turno ou bloco). A mudança vale só para aquele dia: publica a escala do dia (gerada pelo padrão se ainda não existir) ou, se o dia já tem rascunho, vai para o rascunho.
- Validação: 19 testes de regras e 17 casos de interface passaram (dados de demonstração).

## 2026-12-15 — Regra do domingo configurável
- Configurar → "Regra do domingo": escolhe se o domingo de folga substitui o dia da turma na semana anterior, vigente ou posterior, com data de início, datas de exemplo e lista de mudanças. Vale para todas as turmas 5×2; dias fixos não mudam.
- O motivo da folga mantida agora diz qual domingo conta naquela semana. Ajuda acompanha a regra em vigor.
- Migração `007_regra_domingo.sql`. Sem ela, o site funciona com a semana vigente e a tela avisa.
- Validação: 21 testes de regras, 3 de quadros, 12 de migração e 18 casos de interface passaram (dados de demonstração). Migração 007 não executada em banco real.

## 2026-12-15 — Escala manual
- Nova tela "Escala manual" (menu lateral; no celular, menu da conta) para quando a escala vem pronta e não segue as regras, ex.: do RH. Turnos como planilha, com entrada, intervalo, saída e observação de cada pessoa na própria tabela; turnos podem ser criados, editados, reordenados e excluídos só naquela folha; várias pessoas de uma vez e nomes fora do cadastro.
- Começa pelo padrão (sem tirar ninguém por folga), pela escala de um dia ou em branco. Mostra quem ficou fora da folha e coloca todos em Folgas com um botão.
- Salva várias folhas, com duplicar, renomear e excluir. Na impressão (Clássico ou Novo) só mudam a data e o feriado. Não altera a Escala do dia nem as regras.
- Guardada na tabela `quadros` (`conteudo.tipo = 'escala'`): não precisa de migração além da 006.
- Correção: os nomes em "Folgas" voltam a ter a cor própria na Escala do dia (a classe CSS era montada errada).
- Validação: 21 testes de regras, 3 de quadros, 2 da escala manual, 12 de migração e 19 casos de interface passaram (dados de demonstração).
