// Monta a versão impressa (A4) de uma escala publicada e abre a impressão do navegador.
import { dataPorExtenso } from './regras.js';
import { h, limpar } from './ui.js';

export const TAMANHOS = {
  compacto: { nome: 'Compacto', dica: 'Letra menor e linhas juntas. Cabe mais em uma folha.' },
  normal: { nome: 'Normal', dica: 'Equilíbrio entre leitura e espaço.' },
  amplo: { nome: 'Amplo', dica: 'Letra maior e mais espaço. Bom para mural.' },
};
const CHAVE = 'escalas.impressao.tamanho';
export const tamanhoSalvo = () => (TAMANHOS[localStorage.getItem(CHAVE)] ? localStorage.getItem(CHAVE) : 'normal');
export const salvarTamanho = (t) => localStorage.setItem(CHAVE, t);

const nomesTurno = (t) => t.pessoas.map((p) => (p.nota ? `${p.nome} (${p.nota})` : p.nome)).join(' · ') || '—';

function tabelaGrupo(g) {
  return h('table', { class: 'imp-tabela' },
    h('caption', null, g.nome),
    h('thead', null, h('tr', null, h('th', null, 'Nome'), g.colunas.map((c) => h('th', null, c)))),
    h('tbody', null, g.linhas.length
      ? g.linhas.map((l) => h('tr', null, h('td', null, l.nome), g.colunas.map((c) => h('td', null, l.valores?.[c] || ''))))
      : h('tr', null, h('td', { colspan: g.colunas.length + 1 }, '—'))));
}

export function montarImpressao(conteudo, tamanho = tamanhoSalvo()) {
  const area = document.getElementById('impressao');
  const pag1 = conteudo.grupos.filter((g) => g.pagina === 1);
  const pag2 = conteudo.grupos.filter((g) => g.pagina !== 1);
  limpar(area,
    h('section', { class: 'imp-folha' },
      h('header', { class: 'imp-topo' },
        h('h1', null, `Escala — ${dataPorExtenso(conteudo.data)} de ${conteudo.data.slice(0, 4)}`),
        conteudo.feriado ? h('p', { class: 'imp-feriado' }, `Feriado: ${conteudo.feriado.nome}`) : null),
      h('table', { class: 'imp-tabela imp-turnos' },
        h('thead', null, h('tr', null, h('th', null, 'Horário'), h('th', null, 'Equipe'))),
        h('tbody', null, conteudo.turnos.map((t) => h('tr', null,
          h('td', { class: 'imp-horario' }, t.nome !== `${t.entrada} – ${t.saida}` ? `${t.nome} (${t.entrada}–${t.saida})` : t.nome),
          h('td', null, nomesTurno(t)))))),
      pag1.map(tabelaGrupo),
      h('div', { class: 'imp-bloco' }, h('strong', null, 'Folgas e ausências: '),
        conteudo.folgas.map((f) => f.nome).join(' · ') || '—'),
      conteudo.observacoes ? h('div', { class: 'imp-bloco imp-obs' }, h('strong', null, 'Observações: '), conteudo.observacoes) : null),
    pag2.length ? h('section', { class: 'imp-folha imp-quebra' },
      h('header', { class: 'imp-topo' }, h('h1', null, `Escala — ${dataPorExtenso(conteudo.data)} (continuação)`)),
      h('div', { class: 'imp-lado-a-lado' }, pag2.map(tabelaGrupo))) : null);
  area.className = `area-impressao imp-${tamanho}`;
  return area;
}

export function imprimir(conteudo, tamanho) {
  montarImpressao(conteudo, tamanho);
  window.print();
}
