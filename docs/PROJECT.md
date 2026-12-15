# Projeto — Escalas v2

## Confirmado com o usuário (2026-12-05)
- Reconstrução limpa da versão em `../escalas`, que permanece intacta. Sem dados anteriores; migração de cadastros fica para depois.
- Objetivos: UI/UX superior em desktop e celular, simplicidade, eficiência, segurança, sem redundância, usuário entendendo o que faz (tutoriais, exemplos, "como funciona").
- Supabase direto (Auth + RLS), sem n8n.
- Contas individuais com papéis: Administrador e Leitura (novas contas aguardam liberação).
- Modos Normal e 5×2 unificados: uma escala só; cada pessoa tem sua regra de folga.

## Regras de negócio
- Regra de folga por pessoa, com vigência: turma 5×2, dias fixos (com ciclo opcional) ou nenhuma.
- Turma 5×2: dois dias de folga semanais (segunda a sábado); domingo de folga a cada 21 dias a partir do domingo de referência da pessoa; o domingo de folga substitui um dos dias da turma, e a pessoa mantém só o "dia mantido". A semana (segunda a sábado) em que isso acontece é configurável com data de início: anterior, vigente (a que começa no domingo; valor sem configuração) ou posterior. Alterações de turma têm data de início.
- Prioridade: cadastro desativado/contrato encerrado > férias > licença > atestado > folga extra > regra de folga.
- Feriados destacam o dia e não dão folga geral. Folga extra pode compensar um feriado; a escala registra a compensação nas observações.
- Gerar um dia copia o padrão e tira quem não está disponível, listando em "Folgas e ausências" com o motivo.
- Uma pessoa não aparece em dois lugares no mesmo dia; duplicação bloqueia a publicação. Escalar alguém de folga é permitido com confirmação e gera aviso.
- Cada dia tem no máximo uma versão publicada (oficial, única imprimível) e um rascunho (salvo automaticamente). Conflitos entre editores são detectados por versão.
- Gerar mês preserva dias existentes, salvo escolha explícita de refazer.
- Impressão A4: turnos, blocos da primeira folha, folgas e observações; blocos da segunda folha lado a lado. Texto em negrito e maiúsculas; três tamanhos.

## Fora do escopo atual
- Contagem de fiscais por período e limite de folgas por dia (existiam ou estavam desativados na versão anterior; aguardam confirmação).
- Modelos de padrão diferentes por dia da semana.
