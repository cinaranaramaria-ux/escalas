// Prévia de conferência: folgas e ausências de cada pessoa nas próximas semanas,
// calculadas pelas regras da v2 (js/regras.js) a partir dos dados convertidos.
// Gera um HTML local e autocontido (tem nomes de pessoas: não publicar).

import {
  situacao, regraVigente, versaoTurma, resumoRegra, somarDias, diaSemana, dataBR, dataBRCompleta, DIAS_CURTOS,
} from '../../js/regras.js';

const CODIGOS = {
  folga: ['F', 'Folga semanal (turma, dia fixo ou ciclo)'],
  domingo: ['D', 'Domingo de folga'],
  mantida: ['M', 'Folga mantida na semana do domingo de folga'],
  ferias: ['Fé', 'Férias'],
  licenca: ['L', 'Licença'],
  atestado: ['A', 'Atestado'],
  folga_extra: ['E', 'Folga extra'],
  contrato: ['—', 'Contrato encerrado'],
  inativo: ['—', 'Cadastro desativado'],
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Domingo da semana da data. */
export const domingoDaSemana = (data) => somarDias(data, -diaSemana(data));

/**
 * Calcula a grade da prévia (sem HTML), útil para testes.
 * @returns {{dias: string[], grupos: {nome: string, linhas: {nome, regra, celulas: {data, tipo, codigo, texto}[]}[]}[], totais: number[]}}
 */
export function calcularPrevia(m, { inicio, semanas = 6 }) {
  const dias = Array.from({ length: semanas * 7 }, (_, i) => somarDias(inicio, i));
  const ctx = { ...m, regras: m.regras_folga };
  const turmaPorId = new Map(m.turmas.map((t) => [t.id, t]));
  const grupos = new Map();
  const totais = dias.map(() => 0);
  const pessoas = [...m.colaboradores].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  for (const c of pessoas) {
    const regra = regraVigente(m.regras_folga, c.id, inicio);
    const turma = regra?.turma_id ? turmaPorId.get(regra.turma_id) : null;
    const grupo = turma ? turma.nome : 'Sem turma';
    const celulas = dias.map((data, i) => {
      const s = situacao(c, data, ctx);
      if (s.disponivel) return { data, tipo: '', codigo: '', texto: '' };
      const chave = s.motivo.tipo !== 'folga' ? s.motivo.tipo
        : diaSemana(data) === 0 ? 'domingo' : /mantém só/.test(s.motivo.texto) ? 'mantida' : 'folga';
      const [codigo] = CODIGOS[chave] || ['?'];
      if (!['contrato', 'inativo'].includes(s.motivo.tipo)) totais[i]++;
      return { data, tipo: chave, codigo, texto: s.motivo.texto };
    });
    // Mudanças de regra dentro do período aparecem no resumo.
    const mudancas = m.regras_folga.filter((r) => r.colaborador_id === c.id && r.inicio > inicio && r.inicio <= dias.at(-1))
      .sort((a, b) => a.inicio.localeCompare(b.inicio))
      .map((r) => `A partir de ${dataBR(r.inicio)}: ${resumoRegra(r, m.turmas, r.inicio)}`);
    if (!grupos.has(grupo)) grupos.set(grupo, []);
    grupos.get(grupo).push({ nome: c.nome, regra: [resumoRegra(regra, m.turmas, inicio), ...mudancas].join(' '), celulas });
  }
  const ordem = [...grupos.keys()].sort((a, b) => (a === 'Sem turma') - (b === 'Sem turma') || a.localeCompare(b, 'pt-BR'));
  return { dias, grupos: ordem.map((nome) => ({ nome, linhas: grupos.get(nome) })), totais };
}

function descricaoTurmas(m, inicio) {
  return m.turmas.map((t) => {
    const v = versaoTurma(t, inicio);
    const futuras = t.versoes.filter((x) => x.inicio > inicio).map((x) => ` A partir de ${dataBR(x.inicio)}: folga ${x.dias.map((d) => DIAS_CURTOS[d]).join(' e ')}, mantém ${DIAS_CURTOS[x.dia_mantido]}.`);
    return v ? `<li><b>${esc(t.nome)}</b>: folga ${v.dias.map((d) => DIAS_CURTOS[d]).join(' e ')}; na semana do domingo de folga mantém só ${DIAS_CURTOS[v.dia_mantido]}; domingo a cada ${v.intervalo_domingo} dias.${esc(futuras.join(''))}</li>` : '';
  }).join('');
}

export function gerarPrevia(m, avisos, { inicio, semanas = 6 }) {
  const { dias, grupos, totais } = calcularPrevia(m, { inicio, semanas });
  const feriados = new Map(m.feriados.map((f) => [f.data, f.nome]));
  const classeDia = (d) => [diaSemana(d) === 0 ? 'dom' : '', diaSemana(d) === 6 ? 'fimsem' : '', feriados.has(d) ? 'feriado' : ''].filter(Boolean).join(' ');
  const cabecalho = `<tr><th class="nome">Pessoa</th>${dias.map((d) => `<th class="${classeDia(d)}" title="${esc(feriados.get(d) || '')}">${DIAS_CURTOS[diaSemana(d)]}<br>${dataBR(d)}</th>`).join('')}</tr>`;
  const corpo = grupos.map((g) => `
    <tr class="grupo"><th colspan="${dias.length + 1}">${esc(g.nome)} · ${g.linhas.length} ${g.linhas.length === 1 ? 'pessoa' : 'pessoas'}</th></tr>
    ${g.linhas.map((l) => `<tr><th class="nome">${esc(l.nome)}<small>${esc(l.regra)}</small></th>${l.celulas.map((c) => `<td class="${classeDia(c.data)} ${c.tipo}" title="${esc(c.texto)}">${esc(c.codigo)}</td>`).join('')}</tr>`).join('')}`).join('');
  const rodape = `<tr class="total"><th class="nome">Fora da escala no dia</th>${totais.map((n, i) => `<td class="${classeDia(dias[i])}">${n}</td>`).join('')}</tr>`;
  const legenda = Object.entries(CODIGOS).filter(([k]) => k !== 'inativo').map(([k, [cod, txt]]) => `<span class="${k}">${esc(cod)}</span> ${esc(txt)}`).join(' · ');
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Prévia da migração</title>
<style>
  :root { --fundo:#fff; --texto:#1e293b; --linha:#e2e8f0; --suave:#64748b; --dom:#f1f5f9; --folga:#bbf7d0; --ferias:#bfdbfe; --licenca:#e9d5ff; --atestado:#fecaca; --extra:#fed7aa; --feriado:#fef9c3; }
  @media (prefers-color-scheme: dark) { :root { --fundo:#0f172a; --texto:#e2e8f0; --linha:#334155; --suave:#94a3b8; --dom:#1e293b; --folga:#166534; --ferias:#1e40af; --licenca:#6b21a8; --atestado:#991b1b; --extra:#9a3412; --feriado:#713f12; } }
  body { font: 14px/1.4 system-ui, sans-serif; margin: 16px; background: var(--fundo); color: var(--texto); }
  h1 { font-size: 1.3rem; margin: 0 0 4px; } h2 { font-size: 1.1rem; margin: 20px 0 4px; } p, li { max-width: 80ch; } .suave { color: var(--suave); }
  .tabela { overflow-x: auto; border: 1px solid var(--linha); }
  table { border-collapse: collapse; font-size: 12px; }
  th, td { border: 1px solid var(--linha); padding: 3px 4px; text-align: center; min-width: 30px; }
  th.nome { text-align: left; min-width: 180px; max-width: 260px; position: sticky; left: 0; background: var(--fundo); z-index: 1; font-weight: 600; }
  th.nome small { display: block; font-weight: 400; color: var(--suave); font-size: 11px; }
  thead th { position: sticky; top: 0; background: var(--fundo); z-index: 2; font-weight: 600; }
  thead th.nome { z-index: 3; }
  .dom { background: var(--dom); } .feriado { background: var(--feriado); }
  td.folga, span.folga, td.domingo, span.domingo, td.mantida, span.mantida { background: var(--folga); }
  td.domingo, td.mantida { font-weight: 700; } td.ferias, span.ferias { background: var(--ferias); }
  td.licenca, span.licenca { background: var(--licenca); } td.atestado, span.atestado { background: var(--atestado); }
  td.folga_extra, span.folga_extra { background: var(--extra); } td.contrato, td.inativo { color: var(--suave); }
  .legenda span { display: inline-block; min-width: 22px; text-align: center; border: 1px solid var(--linha); }
  tr.grupo th { text-align: left; background: var(--dom); font-size: 13px; }
  tr.total td, tr.total th { font-weight: 600; }
  @media print { .tabela { overflow: visible; } th.nome, thead th { position: static; } }
</style></head><body>
<h1>Prévia da migração</h1>
<p class="suave">Avisos da conversão no fim da página. De ${dataBRCompleta(dias[0])} a ${dataBRCompleta(dias.at(-1))}, calculada pelas regras da v2 com os dados convertidos. Compare com a escala real antes de importar. Passe o mouse (ou toque) numa célula para ver o motivo. Arquivo local com nomes de pessoas: não compartilhe.</p>
<p class="legenda">${legenda} · <span class="feriado">&nbsp;</span> Feriado · <span class="dom">&nbsp;</span> Domingo</p>
${m.turmas.length ? `<ul>${descricaoTurmas(m, dias[0])}</ul>` : ''}
<div class="tabela"><table><thead>${cabecalho}</thead><tbody>${corpo}${rodape}</tbody></table></div>
${avisos.length ? `<h2>${avisos.length} aviso(s) da conversão</h2><ul>${avisos.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : '<p>Nenhum aviso da conversão.</p>'}
</body></html>
`;
}
