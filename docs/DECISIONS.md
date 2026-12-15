# Decisões

## D001 — Supabase direto com RLS, sem n8n
- Data: 2026-12-05. Situação: adotada (escolha do usuário).
- Decisão: o site fala com o Supabase (Auth + PostgREST); permissões nas políticas RLS e funções do banco.
- Motivo: a versão anterior tinha 20 webhooks abertos sem autenticação; menos peças e segurança no banco.
- Consequência: exige projeto Supabase novo e `js/config.js` com URL e chave pública.

## D002 — Sem biblioteca supabase-js
- Data: 2026-12-05. Situação: adotada.
- Decisão: `js/api.js` usa `fetch` direto nos endpoints de Auth e REST.
- Motivo: a biblioteca não estava disponível localmente e baixá-la exigiria aprovação; o uso necessário é pequeno. Zero dependência de produção e nenhum código de terceiros no site.
- Consequência: renovação de sessão e tradução de erros implementadas em `api.js`; recursos avançados (tempo real, storage) não estão disponíveis sem nova decisão.

## D003 — Modos unificados por regra individual
- Data: 2026-12-05. Situação: adotada (escolha do usuário).
- Decisão: uma escala por dia; o regime (5×2, fixo, ciclo) é da pessoa, não da escala.
- Consequência: fim da tela de modos e dos cadastros/padrões duplicados. Fiscais e aprendizes viram "blocos extras" e seguem a regra de cada pessoa.

## D004 — Rascunho e publicada na mesma linha, com versão
- Data: 2026-12-05. Situação: adotada.
- Decisão: tabela `escalas` com colunas `rascunho` e `publicada` e contador `versao`; gravação só por funções que exigem a versão vista.
- Motivo: substitui a tabela separada de rascunhos e a releitura após salvar por uma garantia do próprio banco.

## D005 — Primeiro usuário é administrador; demais aguardam
- Data: 2026-12-05. Situação: adotada.
- Decisão: gatilho cria o perfil; o primeiro vira `admin`, os seguintes `pendente` (sem acesso a dados) até liberação.
- Consequência: criar a conta do responsável antes de divulgar o endereço.

## D006 — Migração dos cadastros segue a regra 5×2 publicada
- Data: 2026-12-05. Situação: confirmada pelo usuário.
- Decisão: turnos e padrão vêm do modo 5×2; vale só a última configuração de turmas (como a versão antiga aplicava); a regra do 5×2 prevalece sobre a do Normal; Turma A sem dia mantido salvo usa quinta; quem está fora do 5×2 vai com a regra do Normal (desativar depois, se for o caso); folgas extras são todas migradas, embora o 5×2 antigo as ignorasse.
- Alternativas: migrar o histórico de configurações como versões de turma (divergia do que a versão antiga mostrava); ignorar folgas extras de quem está no 5×2.

## D007 — Dois modelos de impressão, Clássico como padrão
- Data: 2026-12-05. Situação: adotada (pedido do usuário: a usuária prefere a folha antiga).
- Decisão: manter o modelo novo e acrescentar o Clássico, idêntico à folha antiga; escolha no diálogo de imprimir, lembrada por aparelho.
- Alternativas: só o modelo antigo (perderia a opção enxuta); configuração global no banco (exigiria tabela nova para uma preferência pessoal).

## D008 — Semana em que o domingo de folga conta é configurável
- Data: 2026-12-15. Situação: adotada (mudança de regra pedida pelo usuário).
- Decisão: regra geral para todas as turmas, com data de início, na tabela `regras_domingo`. Quem decide é a regra vigente no domingo, não no dia da semana: cada domingo de folga desconta de uma semana só, mesmo na troca de regra.
- Alternativas: guardar em cada versão de turma (obrigaria a editar todas a cada mudança); opção única sem data (mudaria as previsões do passado).

## D009 — Escala manual separada da Escala do dia
- Data: 2026-12-15. Situação: adotada (pedido do usuário, para meses em que o RH manda a escala pronta).
- Decisão: folha independente, sem regras, com a data escolhida só na impressão, guardada na tabela `quadros` com um tipo próprio. Consequência: Folgas e Calendário não refletem a escala manual.
- Alternativas: editar as folgas na Grade do mês e publicar os dias (continuaria preso à geração automática); montar no Excel (perderia cadastro e formato).
