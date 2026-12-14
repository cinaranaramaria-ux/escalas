// Quadros livres: blocos com pessoas, montados à mão. Funções puras (sem tela, sem banco).
// conteudo = { blocos: [{ id, titulo, detalhe, pessoas: [colaboradorId] }] }
import { dataBR, diaSemana, folgaPorRegra, listaDias, regraVigente, somarDias, versaoTurma } from './regras.js';

export const novoId = () => (globalThis.crypto?.randomUUID?.() || `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);

export function quadroVazio() { return { blocos: [] }; }

/** Normaliza o que veio do banco: tira pessoas repetidas ou que não existem mais. */
export function limparQuadro(conteudo, colaboradores) {
  const existe = new Set((colaboradores || []).map((c) => c.id));
  const vistos = new Set();
  return {
    blocos: (conteudo?.blocos || []).map((b) => ({
      id: b.id || novoId(),
      titulo: String(b.titulo || ''),
      detalhe: String(b.detalhe || ''),
      pessoas: (b.pessoas || []).filter((id) => existe.has(id) && !vistos.has(id) && vistos.add(id)),
    })),
  };
}

/** Pessoas ativas que não estão em nenhum bloco, em ordem alfabética. */
export function semBloco(conteudo, colaboradores) {
  const usados = new Set(conteudo.blocos.flatMap((b) => b.pessoas));
  return (colaboradores || []).filter((c) => c.ativo && !usados.has(c.id))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/**
 * Põe a pessoa num bloco (ou tira de todos, com blocoId null), na posição `indice`
 * (fim da lista se omitido). Sai de qualquer outro bloco.
 */
export function moverNoQuadro(conteudo, pessoaId, blocoId, indice) {
  const novo = structuredClone(conteudo);
  for (const b of novo.blocos) b.pessoas = b.pessoas.filter((id) => id !== pessoaId);
  const destino = novo.blocos.find((b) => b.id === blocoId);
  if (destino) {
    const i = indice == null ? destino.pessoas.length : Math.max(0, Math.min(indice, destino.pessoas.length));
    destino.pessoas.splice(i, 0, pessoaId);
  }
  return novo;
}

/** Próximo domingo (a partir de `hoje`) em que a regra vigente dá folga de domingo. */
export function proximoDomingoDeFolga(colaboradorId, ctx, hoje, semanas = 12) {
  let domingo = somarDias(hoje, (7 - diaSemana(hoje)) % 7);
  for (let i = 0; i < semanas; i++, domingo = somarDias(domingo, 7)) {
    if (folgaPorRegra(regraVigente(ctx.regras || [], colaboradorId, domingo), ctx.turmas || [], domingo)) return domingo;
  }
  return null;
}

/**
 * Quadro inicial a partir das turmas: um bloco por turma e domingo de folga
 * (ex.: "Turma M2" · "Folga quarta e sexta · domingo 27/12"). Quem não está em turma fica sem bloco.
 */
export function quadroDasTurmas(ctx, hoje) {
  const grupos = new Map();
  for (const c of (ctx.colaboradores || []).filter((x) => x.ativo)) {
    const regra = regraVigente(ctx.regras || [], c.id, hoje);
    const turma = regra?.turma_id && (ctx.turmas || []).find((t) => t.id === regra.turma_id);
    if (!turma) continue;
    const domingo = proximoDomingoDeFolga(c.id, ctx, hoje);
    const chave = `${turma.nome}|${domingo || ''}`;
    if (!grupos.has(chave)) {
      const v = versaoTurma(turma, hoje);
      grupos.set(chave, {
        id: novoId(), titulo: turma.nome,
        detalhe: [v ? `Folga ${listaDias(v.dias)}` : '', domingo ? `domingo ${dataBR(domingo)}` : ''].filter(Boolean).join(' · '),
        pessoas: [], ordem: [turma.nome, domingo || '9999'],
      });
    }
    grupos.get(chave).pessoas.push(c);
  }
  const blocos = [...grupos.values()]
    .sort((a, b) => a.ordem[0].localeCompare(b.ordem[0], 'pt-BR', { numeric: true }) || a.ordem[1].localeCompare(b.ordem[1]))
    .map(({ ordem, pessoas, ...b }) => ({ ...b, pessoas: pessoas.sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR')).map((x) => x.id) }));
  return { blocos };
}
