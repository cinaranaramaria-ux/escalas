// Testes das funções puras dos quadros livres. Uso: node --test tests/quadro.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as Q from '../js/quadro.js';

const pessoas = [
  { id: 'ana', nome: 'Ana', ativo: true },
  { id: 'bia', nome: 'Bia', ativo: true },
  { id: 'caio', nome: 'Caio', ativo: true },
  { id: 'davi', nome: 'Davi', ativo: false },
];

test('mover no quadro: sai do bloco anterior, entra na posição pedida e pode voltar para "sem bloco"', () => {
  let q = { blocos: [{ id: 'b1', titulo: 'M1', detalhe: '', pessoas: ['ana', 'bia'] }, { id: 'b2', titulo: 'M2', detalhe: '', pessoas: [] }] };
  q = Q.moverNoQuadro(q, 'ana', 'b2');
  assert.deepEqual(q.blocos.map((b) => b.pessoas), [['bia'], ['ana']]);
  q = Q.moverNoQuadro(q, 'caio', 'b2', 0);
  assert.deepEqual(q.blocos[1].pessoas, ['caio', 'ana']);
  q = Q.moverNoQuadro(q, 'ana', 'b2', 0); // reordena dentro do mesmo bloco
  assert.deepEqual(q.blocos[1].pessoas, ['ana', 'caio']);
  q = Q.moverNoQuadro(q, 'bia', null);
  assert.deepEqual(q.blocos[0].pessoas, []);
  assert.deepEqual(Q.semBloco(q, pessoas).map((c) => c.id), ['bia'], 'inativos não aparecem');
});

test('limpar quadro tira repetidos e pessoas que não existem mais', () => {
  const q = Q.limparQuadro({ blocos: [{ id: 'b1', titulo: 'A', pessoas: ['ana', 'x', 'ana'] }, { id: 'b2', titulo: 'B', pessoas: ['ana', 'bia'] }] }, pessoas);
  assert.deepEqual(q.blocos.map((b) => b.pessoas), [['ana'], ['bia']]);
  assert.equal(q.blocos[0].detalhe, '');
});

test('quadro a partir das turmas: um bloco por turma e domingo de folga, com a regra vigente', () => {
  const turmas = [
    { id: 'm2', nome: 'M2', versoes: [{ inicio: '2026-01-01', dias: [3, 5], dia_mantido: 5, intervalo_domingo: 14 }] },
    { id: 'b', nome: 'Turma B', versoes: [{ inicio: '2026-01-01', dias: [3, 5], dia_mantido: 5, intervalo_domingo: 21 }] },
  ];
  const regras = [
    { colaborador_id: 'ana', inicio: '2026-01-01', turma_id: 'm2', ciclo_base: '2026-12-27' },
    { colaborador_id: 'bia', inicio: '2026-01-01', turma_id: 'm2', ciclo_base: '2026-12-20' },
    { colaborador_id: 'caio', inicio: '2026-01-01', turma_id: 'b', ciclo_base: '2026-12-20' },
    { colaborador_id: 'caio', inicio: '2026-12-14', turma_id: 'm2', ciclo_base: '2026-12-27' }, // trocou de turma
  ];
  const q = Q.quadroDasTurmas({ colaboradores: pessoas, regras, turmas }, '2026-12-14');
  assert.deepEqual(q.blocos.map((b) => [b.titulo, b.detalhe, b.pessoas]), [
    ['M2', 'Folga quarta e sexta · domingo 20/12', ['bia']],
    ['M2', 'Folga quarta e sexta · domingo 27/12', ['ana', 'caio']],
  ]);
});
