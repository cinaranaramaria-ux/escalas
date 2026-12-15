import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ehEscalaManual, embrulhar, foraDaEscala, manualDoPadrao, naData, todosDeFolga } from '../js/manual.js';

const ctx = {
  turnos: [{ id: 't8', nome: '', entrada: '08:00', saida: '16:20', periodo: 'manha', ordem: 1, ativo: true, domingo_entrada: '09:00', domingo_saida: '15:00' }],
  grupos: [],
  colaboradores: [
    { id: 'ana', nome: 'Ana', ativo: true }, { id: 'bia', nome: 'Bia', ativo: true },
    { id: 'caio', nome: 'Caio', ativo: true }, { id: 'davi', nome: 'Davi', ativo: false },
  ],
  // Todos folgariam todos os dias pela regra: a escala manual ignora.
  regras: ['ana', 'bia', 'caio'].map((id) => ({ colaborador_id: id, inicio: '2026-01-01', dias_fixos: [0, 1, 2, 3, 4, 5, 6] })),
  turmas: [], afastamentos: [], feriados: [{ data: '2026-12-25', nome: 'Natal' }],
  padrao: { turnos: { t8: [{ id: 'ana', entrada: '12:36' }, { id: 'ana' }, { id: 'davi' }, { id: 'bia' }] }, grupos: {} },
};

test('escala manual: começa pelo padrão sem regra de folga, repetidos ou inativos', () => {
  const e = manualDoPadrao(ctx);
  assert.deepEqual(e.turnos[0].pessoas.map((p) => p.id), ['ana', 'bia']);
  assert.equal(e.turnos[0].pessoas[0].entrada, '12:36');
  assert.deepEqual(foraDaEscala(e, ctx.colaboradores).map((c) => c.id), ['caio']);
  const comFolgas = todosDeFolga(e, foraDaEscala(e, ctx.colaboradores));
  assert.deepEqual(comFolgas.folgas.map((f) => f.nome), ['Caio']);
  assert.equal(foraDaEscala(comFolgas, ctx.colaboradores).length, 0);
});

test('escala manual: trocar a data muda só data e feriado', () => {
  const e = manualDoPadrao(ctx);
  const natal = naData(e, '2026-12-25', ctx);
  const domingo = naData(e, '2026-12-27', ctx);
  assert.deepEqual(natal.feriado, { nome: 'Natal' });
  assert.equal(domingo.feriado, null);
  assert.deepEqual(domingo.turnos, e.turnos, 'nem o horário de domingo entra sozinho');
  assert.equal(e.data, '', 'a folha original não muda');
  assert.ok(ehEscalaManual({ conteudo: embrulhar(e) }));
  assert.ok(!ehEscalaManual({ conteudo: { blocos: [] } }));
});
