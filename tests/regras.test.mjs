import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/regras.js';

// 01/11/2026 é domingo.
const turmaA = { id: 'tA', nome: 'Turma A', versoes: [{ inicio: '2026-01-01', dias: [2, 4], dia_mantido: 4, intervalo_domingo: 21 }] };
const regraTurma = { colaborador_id: 'ana', inicio: '2026-01-01', turma_id: 'tA', ciclo_base: '2026-11-01', dias_fixos: [] };
const folga = (regra, data, turmas = [turmaA]) => R.folgaPorRegra(regra, turmas, data);

test('datas: dia da semana, meses e validação', () => {
  assert.equal(R.diaSemana('1970-01-01'), 4);
  assert.equal(R.diaSemana('2026-11-01'), 0);
  assert.equal(R.diasDoMes('2026-02').length, 28);
  assert.equal(R.somarMeses('2026-12', 1), '2027-01');
  assert.equal(R.somarMeses('2027-01', -1), '2026-12');
  assert.ok(R.dataValida('2026-02-28'));
  assert.ok(!R.dataValida('2026-02-30'));
  assert.equal(R.dataPorExtenso('2026-11-01'), 'domingo, 1 de novembro');
});

test('turma 5×2: domingo a cada 21 dias e dia mantido na semana do domingo de folga', () => {
  assert.ok(folga(regraTurma, '2026-11-01'), 'domingo de referência é folga');
  assert.equal(folga(regraTurma, '2026-11-08'), null, 'domingo seguinte trabalha');
  assert.equal(folga(regraTurma, '2026-11-15'), null);
  assert.ok(folga(regraTurma, '2026-11-22'), '21 dias depois é folga');
  assert.equal(folga(regraTurma, '2026-11-29'), null, 'não usa mais 28 dias');
  // Semana do domingo de folga (01/11): terça trabalha, quinta (mantida) folga.
  assert.equal(folga(regraTurma, '2026-11-03'), null);
  assert.match(folga(regraTurma, '2026-11-05').texto, /mantém só a quinta/);
  // Semana comum: terça e quinta.
  assert.ok(folga(regraTurma, '2026-11-10'));
  assert.ok(folga(regraTurma, '2026-11-12'));
  assert.equal(folga(regraTurma, '2026-11-11'), null);
});

test('turma: nova versão vale a partir da data de início e preserva o passado', () => {
  const t = { ...turmaA, versoes: [...turmaA.versoes, { inicio: '2026-12-01', dias: [3, 5], dia_mantido: 5, intervalo_domingo: 21 }] };
  assert.ok(folga(regraTurma, '2026-11-10', [t]), 'terça antiga continua folga');
  assert.equal(folga(regraTurma, '2026-12-01', [t]), null, 'terça nova trabalha');
  assert.ok(folga(regraTurma, '2026-12-02', [t]), 'quarta nova é folga');
});

test('dias fixos e ciclo individual', () => {
  const fixa = { colaborador_id: 'b', inicio: '2026-01-01', dias_fixos: [1] };
  assert.match(folga(fixa, '2026-11-02').texto, /segunda/);
  assert.equal(folga(fixa, '2026-11-03'), null);
  const ciclo = { colaborador_id: 'c', inicio: '2026-01-01', dias_fixos: [], ciclo_base: '2026-11-01', ciclo_intervalo: 7 };
  assert.ok(folga(ciclo, '2026-11-08'));
  assert.equal(folga(ciclo, '2026-10-25'), null, 'ciclo não vale antes da data-base');
});

test('vigência: vale a regra com o início mais recente até a data', () => {
  const regras = [
    { colaborador_id: 'x', inicio: '2026-01-01', dias_fixos: [1] },
    { colaborador_id: 'x', inicio: '2026-11-15', dias_fixos: [3] },
  ];
  assert.deepEqual(R.regraVigente(regras, 'x', '2026-11-14').dias_fixos, [1]);
  assert.deepEqual(R.regraVigente(regras, 'x', '2026-11-15').dias_fixos, [3]);
  assert.equal(R.regraVigente(regras, 'x', '2025-12-31'), null);
});

test('situação: contrato, desativado e prioridade dos afastamentos', () => {
  const ctx = {
    regras: [regraTurma], turmas: [turmaA], feriados: [],
    afastamentos: [
      { colaborador_id: 'ana', tipo: 'folga_extra', inicio: '2026-11-10', fim: '2026-11-10' },
      { colaborador_id: 'ana', tipo: 'ferias', inicio: '2026-11-09', fim: '2026-11-20' },
    ],
  };
  const ana = { id: 'ana', nome: 'Ana', ativo: true };
  assert.equal(R.situacao(ana, '2026-11-10', ctx).motivo.tipo, 'ferias');
  assert.equal(R.situacao({ ...ana, contrato_ate: '2026-11-01' }, '2026-11-02', ctx).motivo.tipo, 'contrato');
  assert.equal(R.situacao({ ...ana, ativo: false }, '2026-11-02', ctx).motivo.tipo, 'inativo');
  assert.ok(R.situacao(ana, '2026-11-04', ctx).disponivel);
});

function cenario() {
  const turnos = [
    { id: 't8', nome: '', entrada: '08:00:00', saida: '16:20:00', periodo: 'manha', ordem: 1, ativo: true },
    { id: 't14', nome: 'Tarde', entrada: '14:00:00', saida: '22:20:00', periodo: 'tarde', ordem: 2, ativo: true },
  ];
  const grupos = [{ id: 'g1', nome: 'Fiscais', colunas: ['Horário'], pagina: 1, ordem: 1 }];
  const colaboradores = [
    { id: 'ana', nome: 'Ana', ativo: true },
    { id: 'bia', nome: 'Bia', ativo: true },
    { id: 'caio', nome: 'Caio', ativo: true },
    { id: 'davi', nome: 'Davi', ativo: false },
    { id: 'eva', nome: 'Eva', ativo: true },
  ];
  const regras = [
    regraTurma,
    { colaborador_id: 'bia', inicio: '2026-01-01', dias_fixos: [2] },
    { colaborador_id: 'caio', inicio: '2026-01-01', dias_fixos: [2] },
  ];
  const padrao = {
    turnos: { t8: [{ id: 'ana', nota: 'até 14h' }, { id: 'bia' }, { id: 'ana' }], t14: [{ id: 'davi' }] },
    grupos: { g1: [{ id: 'eva', valores: { Horário: '07:00' } }] },
  };
  const feriados = [{ data: '2026-11-15', nome: 'Proclamação' }];
  const afastamentos = [{ colaborador_id: 'eva', tipo: 'folga_extra', inicio: '2026-11-03', fim: '2026-11-03', feriado_ref: '2026-11-15' }];
  return { turnos, grupos, colaboradores, regras, turmas: [turmaA], padrao, feriados, afastamentos };
}

test('gerar dia: aplica folgas, não duplica e explica o motivo', () => {
  const ctx = cenario();
  const dia = R.gerarDia('2026-11-03', ctx); // terça
  assert.deepEqual(dia.turnos[0].pessoas.map((p) => p.id), ['ana'], 'Ana entra uma vez; Bia está de folga');
  assert.equal(dia.turnos[0].pessoas[0].nota, 'até 14h');
  assert.equal(dia.turnos[0].nome, '08:00 – 16:20');
  assert.deepEqual(dia.turnos[1].pessoas, [], 'desativado não entra');
  assert.deepEqual(dia.folgas.map((f) => f.id), ['bia', 'caio', 'eva'], 'inclui quem folga mesmo fora do padrão');
  assert.ok(dia.folgas.every((f) => f.motivo.texto));
  assert.match(dia.observacoes, /Eva: folga compensatória do feriado proclamação de 15\/11/i);
  assert.equal(R.avisos(dia, ctx).filter((a) => a.bloqueia).length, 0);
});

test('gerar dia em feriado mantém os turnos e marca o feriado', () => {
  const dia = R.gerarDia('2026-11-15', cenario());
  assert.equal(dia.feriado.nome, 'Proclamação');
  assert.ok(dia.turnos[0].pessoas.length > 0);
});

test('mover tira a pessoa de onde estava; duplicação gera aviso que bloqueia', () => {
  const ctx = cenario();
  let dia = R.gerarDia('2026-11-03', ctx);
  dia = R.mover(dia, { id: 'bia', nome: 'Bia' }, { tipo: 'turno', id: 't14' });
  assert.equal(dia.folgas.some((f) => f.id === 'bia'), false);
  assert.equal(dia.turnos[1].pessoas[0].id, 'bia');
  const av = R.avisos(dia, ctx);
  assert.ok(av.some((a) => a.tipo === 'escalado_de_folga' && a.texto.includes('Bia')));

  dia.grupos[0].linhas.push({ id: 'ana', nome: 'Ana', valores: {} });
  const dup = R.avisos(dia, ctx).find((a) => a.tipo === 'duplicado');
  assert.ok(dup?.bloqueia);
  assert.match(dup.texto, /Ana aparece em mais de um lugar/);
});

test('reordenar muda a posição só dentro do turno ou bloco e vale para o padrão e o dia gerado', () => {
  const ctx = cenario();
  const base = { turnos: [{ id: 'tA', pessoas: [{ id: 'a', nome: 'A' }, { id: 'b', nome: 'B' }, { id: 'c', nome: 'C' }] }], grupos: [{ id: 'gA', linhas: [{ id: 'x', nome: 'X' }, { id: 'y', nome: 'Y' }] }], folgas: [] };
  assert.deepEqual(R.reordenar(base, 'tA', 'c', 0).turnos[0].pessoas.map((p) => p.id), ['c', 'a', 'b']);
  assert.deepEqual(R.reordenar(base, 'tA', 'a', 99).turnos[0].pessoas.map((p) => p.id), ['b', 'c', 'a']);
  assert.deepEqual(R.reordenar(base, 'gA', 'y', -1).grupos[0].linhas.map((p) => p.id), ['y', 'x']);
  assert.deepEqual(base.turnos[0].pessoas.map((p) => p.id), ['a', 'b', 'c'], 'não altera o original');

  // No padrão: a nova ordem é gravada e o dia gerado segue a mesma ordem.
  const tId = ctx.turnos[0].id;
  const ids = ctx.colaboradores.slice(0, 3).map((x) => x.id);
  const c = R.padraoParaConteudo({ turnos: { [tId]: ids.map((id) => ({ id, nota: '' })) }, grupos: {} }, ctx);
  const padrao = R.conteudoParaPadrao(R.reordenar(c, tId, ids[2], 0));
  assert.deepEqual(padrao.turnos[tId].map((p) => p.id), [ids[2], ids[0], ids[1]]);
});

test('copiar dia: mesma escala na nova data, sem quem folga nela', () => {
  const ctx = cenario();
  ctx.turnos[1].domingo_entrada = '13:00';
  ctx.turnos[1].domingo_saida = '21:20';
  let origem = R.gerarDia('2026-11-04', ctx); // quarta: Ana, Bia no 08:00; Eva nos Fiscais
  origem = R.mover(origem, { id: 'caio', nome: 'Caio' }, { tipo: 'turno', id: 't14' });
  origem = R.reordenar(origem, 't8', 'bia', 0);
  origem.turnos[0].pessoas.find((p) => p.id === 'bia').saida = '12:00';
  origem.observacoes = 'Inventário às 7h';
  const livre = (id, data) => R.situacao(ctx.colaboradores.find((c) => c.id === id), data, ctx).disponivel;

  // Para outra quarta: tudo igual, inclusive ordem, horário próprio, valores e observação.
  const quarta = R.copiarDia(origem, '2026-11-11', ctx);
  const nomes = (c) => c.turnos.map((t) => t.pessoas.map((p) => p.id));
  const esperado = nomes(origem).map((l) => l.filter((id) => livre(id, '2026-11-11')));
  assert.deepEqual(nomes(quarta.conteudo), esperado);
  assert.equal(quarta.conteudo.data, '2026-11-11');
  if (livre('bia', '2026-11-11')) assert.equal(quarta.conteudo.turnos[0].pessoas[0].saida, '12:00');
  assert.equal(quarta.conteudo.grupos[0].linhas[0].valores['Horário'], '07:00');
  assert.equal(quarta.conteudo.observacoes, 'Inventário às 7h');

  // Para uma terça: Bia e Caio folgam (dias fixos) e saem, com o motivo.
  const terca = R.copiarDia(origem, '2026-11-10', ctx);
  const deFolga = ['ana', 'bia', 'caio', 'eva'].filter((id) => !livre(id, '2026-11-10'));
  assert.ok(deFolga.includes('bia') && deFolga.includes('caio'));
  assert.deepEqual(terca.fora.map((f) => f.id).sort(), deFolga);
  assert.ok(terca.fora.every((f) => f.motivo?.texto));
  assert.equal(R.locais(terca.conteudo).get('bia')[0].tipo, 'folga');
  assert.equal(R.avisos(terca.conteudo, ctx).filter((a) => a.bloqueia).length, 0);

  // Para um domingo: turno usa o horário de domingo.
  const domingo = R.copiarDia(origem, '2026-11-08', ctx);
  assert.equal(domingo.conteudo.turnos[1].entrada, '13:00');

  // Cópia exata: todos ficam onde estavam, mesmo quem folga na nova data; turno no horário dela.
  const exata = R.copiarDiaExato(origem, '2026-11-08', ctx);
  assert.deepEqual(nomes(exata), nomes(origem));
  assert.deepEqual(exata.folgas, origem.folgas);
  assert.equal(exata.data, '2026-11-08');
  assert.equal(exata.turnos[1].entrada, '13:00');
  assert.equal(exata.observacoes, 'Inventário às 7h');
  assert.equal(origem.data, '2026-11-04', 'não altera a origem');

  // Folga marcada à mão é copiada se a pessoa estiver livre.
  const comFolga = R.mover(origem, { id: 'eva', nome: 'Eva' }, { tipo: 'folga' });
  const copia = R.copiarDia(comFolga, '2026-11-11', ctx).conteudo;
  assert.equal(copia.folgas.find((f) => f.id === 'eva')?.motivo.tipo, 'manual');
});

test('aviso de pessoas disponíveis fora da escala', () => {
  const ctx = cenario();
  const dia = R.gerarDia('2026-11-04', ctx); // quarta: Bia, Caio e Eva disponíveis
  const aviso = R.avisos(dia, ctx).find((a) => a.tipo === 'sem_lugar');
  assert.match(aviso.texto, /Caio/);
});

test('padrão: ida e volta sem perder notas e valores', () => {
  const ctx = cenario();
  const c = R.padraoParaConteudo(ctx.padrao, ctx);
  const p = R.conteudoParaPadrao(c);
  assert.equal(p.turnos.t8[0].nota, 'até 14h');
  assert.equal(p.grupos.g1[0].valores['Horário'], '07:00');
});

test('resumo em linguagem natural', () => {
  assert.match(R.resumoRegra(regraTurma, [turmaA], '2026-11-02'), /Turma A: folga terça e quinta; domingo a cada 21 dias \(próximo: 22\/11\)/);
  assert.match(R.resumoRegra({ dias_fixos: [1, 3] }, [], '2026-11-02'), /Folga fixa segunda e quarta/);
  assert.match(R.resumoRegra(null, [], '2026-11-02'), /Sem regra/);
});

test('férias ficam fora das folgas do dia', async () => {
  const { folgasDoDia, feriasDoDia } = await import('../js/regras.js');
  const c = { folgas: [
    { id: 'a', nome: 'Ana', motivo: { tipo: 'turma', texto: 'Folga da turma' } },
    { id: 'b', nome: 'Bia', motivo: { tipo: 'ferias', texto: 'Férias' } },
    { id: 'c', nome: 'Caio', motivo: { tipo: 'atestado', texto: 'Atestado' } },
  ] };
  assert.deepEqual(folgasDoDia(c).map((f) => f.id), ['a', 'c']);
  assert.deepEqual(feriasDoDia(c).map((f) => f.id), ['b']);
});

test('horário de domingo: vale só no domingo e só para o turno que tem', () => {
  const ctx = cenario();
  ctx.turnos[1] = { ...ctx.turnos[1], nome: '', intervalo: '18:00 – 19:00', domingo_entrada: '13:00:00', domingo_saida: '21:20:00', domingo_intervalo: '' };
  const domingo = R.gerarDia('2026-11-08', ctx);
  assert.equal(R.diaSemana('2026-11-08'), 0);
  assert.equal(domingo.turnos[1].nome, '13:00 – 21:20');
  assert.deepEqual([domingo.turnos[1].entrada, domingo.turnos[1].saida, domingo.turnos[1].intervalo], ['13:00', '21:20', '18:00 – 19:00'], 'sem intervalo de domingo, usa o normal');
  assert.equal(domingo.turnos[0].entrada, '08:00', 'turno sem horário de domingo não muda');
  const segunda = R.gerarDia('2026-11-09', ctx);
  assert.deepEqual([segunda.turnos[1].entrada, segunda.turnos[1].saida], ['14:00', '22:20']);
  assert.equal(R.horarioDomingo(ctx.turnos[1]), 'Domingo 13:00 – 21:20');
  assert.equal(R.horarioDomingo(ctx.turnos[0]), '');
  assert.equal(R.conteudoVazio('padrao', ctx).turnos[1].entrada, '14:00', 'o padrão mostra o horário normal');
});

test('horário próprio da pessoa: lê a observação antiga e grava em campos', () => {
  assert.deepEqual(R.horarioDaNota('12:36 - 22:00 INT. 16:00/17:00'), { entrada: '12:36', saida: '22:00', intervalo: '16:00/17:00', resto: '' });
  assert.deepEqual(R.horarioDaNota('sai 15h, cobre o caixa 3'), { saida: '15:00', resto: 'cobre o caixa 3' });
  assert.deepEqual(R.horarioDaNota('até 14h'), { resto: 'até 14h' });
  const ctx = cenario();
  ctx.turnos[1] = { ...ctx.turnos[1], intervalo: '18:00/19:00', domingo_entrada: '13:00', domingo_saida: '21:20' };
  ctx.padrao.turnos.t14 = [{ id: 'caio', nota: '14:00 - 22:20 INT. 17:00/18:00 · caixa 3' }];
  const segunda = R.gerarDia('2026-11-09', ctx);
  assert.deepEqual(segunda.turnos[1].pessoas[0], { id: 'caio', nome: 'Caio', nota: 'caixa 3', intervalo: '17:00/18:00' },
    'igual ao turno não vira exceção; só o intervalo diferente fica');
  const domingo = R.gerarDia('2026-11-08', ctx);
  assert.equal(domingo.turnos[1].entrada, '13:00', 'no domingo a pessoa segue o horário de domingo do turno');
  assert.equal(domingo.turnos[1].pessoas[0].entrada, undefined);
  const padrao = R.conteudoParaPadrao(R.padraoParaConteudo(ctx.padrao, ctx));
  assert.deepEqual(padrao.turnos.t14, [{ id: 'caio', nota: 'caixa 3', intervalo: '17:00/18:00' }], 'o padrão salvo passa a ter campos');
  assert.equal(R.resumoExcecao({ nota: 'caixa 3', entrada: '10:00' }), 'entra 10:00 · caixa 3');
});

test('folgas de cada pessoa: escala salva tem prioridade; sem escala, vale a previsão', () => {
  const ctx = cenario();
  const bia = ctx.colaboradores.find((c) => c.id === 'bia');
  const previsto = R.diaDaPessoa(bia, '2026-11-03', null, ctx); // terça: folga fixa
  assert.equal(previsto.tipo, 'folga');
  assert.equal(previsto.previsto, true);
  assert.match(previsto.motivo.texto, /terça/);
  // Na escala salva, Bia foi escalada na terça: vale a escala.
  const dia = R.mover(R.gerarDia('2026-11-03', ctx), { id: 'bia', nome: 'Bia' }, { tipo: 'turno', id: 't14' });
  assert.deepEqual(R.diaDaPessoa(bia, '2026-11-03', dia, ctx), { tipo: 'trabalha', motivo: null, previsto: false, onde: 'Tarde' });
  // Folga marcada à mão na quarta aparece com o motivo da escala.
  const quarta = R.mover(R.gerarDia('2026-11-04', ctx), { id: 'bia', nome: 'Bia' }, { tipo: 'folga' });
  const q = R.diaDaPessoa(bia, '2026-11-04', quarta, ctx);
  assert.equal(q.tipo, 'folga');
  assert.equal(q.previsto, false);
  assert.match(q.motivo.texto, /manualmente/);
  // Férias contam como ausência.
  ctx.afastamentos.push({ colaborador_id: 'caio', tipo: 'ferias', inicio: '2026-11-10', fim: '2026-11-20' });
  assert.equal(R.diaDaPessoa(ctx.colaboradores[2], '2026-11-12', null, ctx).tipo, 'ausente');
});

test('horário da pessoa no padrão: turno, exceção própria e bloco', () => {
  const ctx = cenario();
  ctx.turnos[1].intervalo = '18:00/19:00';
  ctx.padrao.turnos.t14 = [{ id: 'caio', nota: '', entrada: '12:36' }];
  assert.deepEqual(R.horarioNoPadrao('bia', ctx), { entrada: '08:00', intervalo: '', saida: '16:20', local: '08:00 – 16:20', ordem: 2 });
  const caio = R.horarioNoPadrao('caio', ctx);
  assert.equal(caio.entrada, '12:36');
  assert.equal(caio.intervalo, '18:00/19:00');
  assert.equal(caio.saida, '22:20');
  assert.equal(R.horarioNoPadrao('eva', ctx).grupo, true);
  assert.equal(R.horarioNoPadrao('ninguem', ctx), null);
});

test('regra do domingo: desconta na semana anterior, vigente ou posterior', () => {
  // Domingo de folga 22/11; Turma A folga terça e quinta e mantém a quinta.
  const tercas = ['2026-11-17', '2026-11-24', '2026-12-01'];
  const quintas = ['2026-11-19', '2026-11-26', '2026-12-03'];
  const folgas = (dias, regras) => dias.map((d) => !!R.folgaPorRegra(regraTurma, [turmaA], d, regras));
  for (const [semana, esperado] of Object.entries({ anterior: [false, true, true], vigente: [true, false, true], posterior: [true, true, false] })) {
    const regras = [{ inicio: '2026-01-01', semana }];
    assert.deepEqual(folgas(tercas, regras), esperado, semana);
    assert.deepEqual(folgas(quintas, regras), [true, true, true], `${semana}: a quinta mantida continua`);
    assert.ok(R.folgaPorRegra(regraTurma, [turmaA], '2026-11-22', regras), 'o domingo não muda');
  }
  assert.deepEqual(folgas(tercas, []), [true, false, true], 'sem configuração, vale a vigente');
  assert.deepEqual(R.semanaDescontada('2026-11-22', 'anterior'), { segunda: '2026-11-16', sabado: '2026-11-21' });
});

test('regra do domingo: na troca de regra, cada domingo de folga desconta uma vez só', () => {
  // Domingos de folga: 01/11, 22/11, 13/12, 03/01. Uma terça trabalhada por domingo, em qualquer troca.
  const tercas = Array.from({ length: 12 }, (_, i) => R.somarDias('2026-10-27', i * 7));
  for (const de of Object.keys(R.SEMANAS_DOMINGO)) {
    for (const para of Object.keys(R.SEMANAS_DOMINGO)) {
      for (const inicio of ['2026-11-22', '2026-11-23', '2026-11-29', '2026-12-13']) {
        const regras = [{ inicio, semana: para }, { inicio: '2026-01-01', semana: de }];
        const trabalhadas = tercas.filter((d) => !R.folgaPorRegra(regraTurma, [turmaA], d, regras)).length;
        assert.equal(trabalhadas, 4, `${de} → ${para} em ${inicio}`);
      }
    }
  }
  const regras = [{ inicio: '2026-11-22', semana: 'anterior' }];
  assert.ok(!R.folgaPorRegra(regraTurma, [turmaA], '2026-11-03', regras), 'domingo 01/11 segue a regra antiga');
});
