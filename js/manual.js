// Escala manual: folha montada à mão, sem regra de folga. Funções puras.
// Fica na tabela "quadros" como conteudo = {tipo: 'escala', blocos: [], escala: <conteúdo da escala>}.
import { conteudoVazio, locais, mover, padraoParaConteudo } from './regras.js';

export const ehEscalaManual = (quadro) => quadro?.conteudo?.tipo === 'escala';
export const embrulhar = (escala) => ({ tipo: 'escala', blocos: [], escala });

export const manualEmBranco = (ctx) => conteudoVazio('', { ...ctx, feriados: [] });

/** Todos os ativos do padrão nos seus lugares, sem tirar ninguém por folga. */
export function manualDoPadrao(ctx) {
  const ativos = { ...ctx, colaboradores: (ctx.colaboradores || []).filter((c) => c.ativo) };
  const c = padraoParaConteudo(ctx.padrao, ativos);
  const vistos = new Set();
  const unico = (p) => !vistos.has(p.id) && vistos.add(p.id);
  for (const t of c.turnos) t.pessoas = t.pessoas.filter(unico);
  for (const g of c.grupos) g.linhas = g.linhas.filter(unico);
  return { ...c, data: '' };
}

/** Pessoas ativas que não estão em nenhum turno, bloco ou na lista de folgas. */
export function foraDaEscala(escala, colaboradores) {
  const onde = locais(escala);
  return colaboradores.filter((c) => c.ativo && !onde.has(c.id));
}

export const todosDeFolga = (escala, pessoas) => pessoas.reduce(
  (e, p) => mover(e, { id: p.id, nome: p.nome }, { tipo: 'folga', id: 'folga' }), escala);

/** A mesma folha com a data escolhida. Só a data e o feriado mudam. */
export function naData(escala, data, ctx) {
  const feriado = (ctx.feriados || []).find((f) => f.data === data);
  return { ...structuredClone(escala), data, feriado: feriado ? { nome: feriado.nome } : null };
}
