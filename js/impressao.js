// Monta a versão impressa (A4) de uma escala publicada e abre a impressão do navegador.
// Dois modelos: "Clássico" (igual à folha da versão antiga) e "Novo" (mais enxuto).
import { dataPorExtenso, diaSemana, excecaoDaPessoa, folgasDoDia, resumoExcecao } from './regras.js';
import { h, limpar } from './ui.js';

export const TAMANHOS = {
  compacto: { nome: 'Compacto', dica: 'Letra menor e linhas juntas. Cabe mais em uma folha.' },
  normal: { nome: 'Normal', dica: 'Equilíbrio entre leitura e espaço.' },
  amplo: { nome: 'Amplo', dica: 'Letra maior e mais espaço. Bom para mural.' },
};
export const MODELOS = {
  classico: { nome: 'Clássico', dica: 'Igual à versão antiga: verde e amarelo, entrada, intervalo e saída de cada pessoa, quadro de caixas, fiscais e folgas.' },
  novo: { nome: 'Novo', dica: 'Mais enxuto: uma linha por turno com a equipe e as folgas numa linha só.' },
};
const CHAVE = 'escalas.impressao.tamanho';
const CHAVE_MODELO = 'escalas.impressao.modelo';
export const tamanhoSalvo = () => (TAMANHOS[localStorage.getItem(CHAVE)] ? localStorage.getItem(CHAVE) : 'normal');
export const salvarTamanho = (t) => localStorage.setItem(CHAVE, t);
export const modeloSalvo = () => (MODELOS[localStorage.getItem(CHAVE_MODELO)] ? localStorage.getItem(CHAVE_MODELO) : 'classico');
export const salvarModelo = (m) => localStorage.setItem(CHAVE_MODELO, m);

// ───────────── Modelo novo ─────────────
const nomesTurno = (t) => t.pessoas.map((p) => { const r = resumoExcecao(p); return r ? `${p.nome} (${r})` : p.nome; }).join(' · ') || '—';

function tabelaGrupo(g) {
  return h('table', { class: 'imp-tabela' },
    h('caption', null, g.nome),
    h('thead', null, h('tr', null, h('th', null, 'Nome'), g.colunas.map((c) => h('th', null, c)))),
    h('tbody', null, g.linhas.length
      ? g.linhas.map((l) => h('tr', null, h('td', null, l.nome), g.colunas.map((c) => h('td', null, l.valores?.[c] || ''))))
      : h('tr', null, h('td', { colspan: g.colunas.length + 1 }, '—'))));
}

function folhasNovo(conteudo) {
  const pag1 = conteudo.grupos.filter((g) => g.pagina === 1);
  const pag2 = conteudo.grupos.filter((g) => g.pagina !== 1);
  return [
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
        folgasDoDia(conteudo).map((f) => f.nome).join(' · ') || '—'),
      conteudo.observacoes ? h('div', { class: 'imp-bloco imp-obs' }, h('strong', null, 'Observações: '), conteudo.observacoes) : null),
    pag2.length ? h('section', { class: 'imp-folha imp-quebra' },
      h('header', { class: 'imp-topo' }, h('h1', null, `Escala — ${dataPorExtenso(conteudo.data)} (continuação)`)),
      h('div', { class: 'imp-lado-a-lado' }, pag2.map(tabelaGrupo))) : null,
  ];
}

// ───────────── Modelo clássico (cópia da folha antiga) ─────────────
const DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const maiusc = (s) => String(s || '').toLocaleUpperCase('pt-BR');

/** Separa "07:00 – 15:20" em entrada e saída. */
function separarHorario(texto) {
  const horas = String(texto || '').match(/\d{1,2}:\d{2}/g) || [];
  return { entrada: horas[0] || '', saida: horas[1] || '' };
}

const pessoaLinha = ({ nome, nota, cor, entrada, intervalo, saida }) => h('tr', { style: cor ? { color: cor } : null },
  h('td', null, h('strong', null, maiusc(nome)), nota ? ` (${maiusc(nota)})` : null),
  h('td', null, entrada || ''), h('td', null, intervalo || ''), h('td', null, saida || ''));

const tabelaPessoas = (titulo, linhas, classe) => h('section', { class: classe },
  h('table', { class: 'extbl' },
    h('colgroup', null, ['44%', '14%', '27%', '15%'].map((w) => h('col', { style: { width: w } }))),
    h('thead', null,
      h('tr', null, h('th', { colspan: 4, class: 'exhdr' }, maiusc(titulo))),
      h('tr', null, ['COLABORADORES', 'ENTRADA', 'INTERVALO', 'SAÍDA'].map((c) => h('th', { class: 'exsub' }, c)))),
    h('tbody', null, linhas.map(pessoaLinha))));

const colunaDe = (g, re) => g.colunas.find((c) => re.test(c));

/** Grupo com horários (ex.: Fiscais) vira tabela de pessoas; os demais, tabela livre. */
function pessoasDoGrupo(g) {
  const cHorario = colunaDe(g, /hor[aá]rio/i);
  const cEntrada = colunaDe(g, /entrada/i);
  const cSaida = colunaDe(g, /sa[ií]da/i);
  const cIntervalo = colunaDe(g, /intervalo/i);
  if (!cHorario && !cEntrada && !cSaida) return null;
  return g.linhas.map((l) => {
    const v = l.valores || {};
    const sep = separarHorario(v[cHorario]);
    return { id: l.id, nome: l.nome, entrada: v[cEntrada] || sep.entrada, saida: v[cSaida] || sep.saida, intervalo: v[cIntervalo] || '' };
  });
}

const tabelaLivre = (g) => h('div', { class: 'sheet-extra' },
  h('table', { class: 'extbl' },
    h('thead', null,
      h('tr', null, h('th', { colspan: g.colunas.length + 1, class: 'exhdr' }, maiusc(g.nome))),
      h('tr', null, h('th', { class: 'exsub' }, 'NOME'), g.colunas.map((c) => h('th', { class: 'exsub' }, maiusc(c))))),
    h('tbody', null, g.linhas.map((l) => h('tr', null,
      h('td', null, maiusc(l.nome)), g.colunas.map((c) => h('td', null, maiusc(l.valores?.[c]) || '-')))))));

// Mesma regra da versão antiga para fiscais sem período: entrada antes das 11h é manhã.
const deManha = (entrada) => Number.parseInt(entrada, 10) < 11;

function folhasClassico(conteudo, cores) {
  const cor = (id) => cores.get(id) || '';
  let cxManha = 0; let cxTarde = 0;
  const turnos = conteudo.turnos.filter((t) => t.pessoas.length).map((t) => {
    if (t.periodo === 'manha') cxManha += t.pessoas.length; else cxTarde += t.pessoas.length;
    return tabelaPessoas(t.nome, t.pessoas.map((p) => {
      const n = excecaoDaPessoa(p);
      return { nome: p.nome, nota: n.resto, cor: cor(p.id), entrada: n.entrada || t.entrada, intervalo: n.intervalo || t.intervalo, saida: n.saida || t.saida };
    }), 'shift-block');
  });

  let fsManha = 0; let fsTarde = 0;
  const blocos1 = conteudo.grupos.filter((g) => g.pagina === 1 && g.linhas.length).map((g) => {
    const pessoas = pessoasDoGrupo(g);
    if (!pessoas) return tabelaLivre(g);
    if (/fisca/i.test(g.nome)) pessoas.forEach((p) => { if (deManha(p.entrada)) fsManha += 1; else fsTarde += 1; });
    return tabelaPessoas(g.nome, pessoas.map((p) => ({ ...p, cor: cor(p.id) })), 'sheet-fiscais');
  });

  const nomesFolga = [...new Set(folgasDoDia(conteudo).map((f) => maiusc(f.nome)))];
  const quadro = (titulo, linhas) => h('tbody', { class: 'sheet-aside-block' },
    h('tr', null, h('th', { class: 'exhdr' }, titulo)),
    h('tr', null, h('td', null, linhas.flatMap((l, i) => (i ? [h('br'), l] : [l])))));

  const extras = conteudo.grupos.filter((g) => g.pagina !== 1 && g.linhas.length);
  const d = conteudo.data;
  return [
    h('div', { class: 'sheet-page sheet-page-main' },
      h('div', { class: 'sheet-heading' },
        `ESCALA DE TRABALHO — ${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)} (${maiusc(DIAS[diaSemana(d)])})`,
        conteudo.feriado ? ` — FERIADO: ${maiusc(conteudo.feriado.nome)}` : null),
      h('div', { class: 'sheet-layout' },
        h('div', { class: 'sheet-main' }, turnos, blocos1),
        h('table', { class: 'extbl sheet-aside' },
          quadro('QUANTIDADE DE CAIXAS', [`${cxManha} PELA MANHÃ`, `${cxTarde} PELA TARDE/NOITE`]),
          quadro('QUANTIDADE DE FISCAIS', [`${fsManha} PELA MANHÃ`, `${fsTarde} PELA TARDE/NOITE`]),
          quadro('FOLGAS', nomesFolga.length ? nomesFolga : ['-']))),
      conteudo.observacoes ? h('div', { class: 'sheet-observacoes' }, h('strong', null, 'OBSERVAÇÕES:'), ` ${conteudo.observacoes}`) : null),
    extras.length ? h('div', { class: 'sheet-page sheet-page-extras' }, h('div', { class: 'sheet-extras' }, extras.map(tabelaLivre))) : null,
  ];
}

/**
 * @param conteudo escala publicada
 * @param tamanho compacto | normal | amplo
 * @param opcoes.modelo classico | novo; opcoes.cores Map(idPessoa → '#rrggbb') para o modelo clássico
 */
export function montarImpressao(conteudo, tamanho = tamanhoSalvo(), { modelo = modeloSalvo(), cores = new Map() } = {}) {
  const area = document.getElementById('impressao');
  const classico = modelo === 'classico';
  limpar(area, classico ? h('div', { class: 'sheet' }, folhasClassico(conteudo, cores)) : folhasNovo(conteudo));
  area.className = `area-impressao imp-${tamanho} modelo-${classico ? 'classico' : 'novo'}`;
  return area;
}

export function imprimir(conteudo, tamanho, opcoes) {
  montarImpressao(conteudo, tamanho, opcoes);
  window.print();
}

// ───────────── Quadros livres ─────────────
export const COLUNAS_QUADRO = { 1: 'Um bloco por linha', 2: 'Dois por linha', 3: 'Três por linha' };
const CHAVE_QUADRO = 'escalas.impressao.quadro';
export function opcoesQuadroSalvas() {
  try {
    const o = JSON.parse(localStorage.getItem(CHAVE_QUADRO) || '{}');
    return { tamanho: TAMANHOS[o.tamanho] ? o.tamanho : 'normal', colunas: COLUNAS_QUADRO[o.colunas] ? Number(o.colunas) : 2 };
  } catch { return { tamanho: 'normal', colunas: 2 }; }
}
export const salvarOpcoesQuadro = (o) => localStorage.setItem(CHAVE_QUADRO, JSON.stringify(o));

/**
 * Folha A4 de um quadro: título e blocos lado a lado, cada um com título, detalhe e nomes.
 * @param nomeDe Map(idPessoa → nome)
 */
export function montarImpressaoQuadro(titulo, conteudo, nomeDe, { tamanho = 'normal', colunas = 2 } = {}) {
  const area = document.getElementById('impressao');
  const blocos = conteudo.blocos.map((b) => {
    const nomes = b.pessoas.map((id) => nomeDe.get(id)).filter(Boolean);
    return h('section', { class: 'q-bloco' },
      h('header', { class: 'q-cab' },
        h('span', { class: 'q-titulo' }, b.titulo || '—'),
        b.detalhe ? h('span', { class: 'q-detalhe' }, b.detalhe) : null),
      h('ul', { class: ['q-nomes', colunas < 3 && nomes.length > 4 && 'q-duas'] },
        nomes.length ? nomes.map((n) => h('li', null, n)) : h('li', { class: 'q-vazio' }, '—')));
  });
  limpar(area, h('div', { class: ['q-folha', `q-colunas-${colunas}`] },
    h('h1', { class: 'q-titulo-folha' }, titulo),
    h('div', { class: 'q-grade' }, blocos)));
  area.className = `area-impressao imp-${tamanho} modelo-quadro`;
  return area;
}

export function imprimirQuadro(titulo, conteudo, nomeDe, opcoes) {
  montarImpressaoQuadro(titulo, conteudo, nomeDe, opcoes);
  window.print();
}

// ───────────── Grade de folgas do mês (A4 deitado) ─────────────
const CHAVE_GRADE = 'escalas.impressao.grade';
export function opcoesGradeSalvas() {
  try {
    const o = JSON.parse(localStorage.getItem(CHAVE_GRADE) || '{}');
    return { tamanho: TAMANHOS[o.tamanho] ? o.tamanho : 'normal' };
  } catch { return { tamanho: 'normal' }; }
}
export const salvarOpcoesGrade = (o) => localStorage.setItem(CHAVE_GRADE, JSON.stringify(o));
const LETRAS_DIA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

/**
 * Folha A4 deitada: uma linha por pessoa (nome, função, horários) e um X em cada dia de folga.
 * @param linhas [{nome, funcao, horario: {entrada, intervalo, saida, local, grupo}|null, dias: ['X'|'F'|'—'|'']}]
 * @param opcoes.feriados Map(data → nome)
 */
export function montarImpressaoGrade(titulo, dias, linhas, { tamanho = 'normal', feriados = new Map() } = {}) {
  const area = document.getElementById('impressao');
  const classe = (d) => [diaSemana(d) === 0 && 'gi-domingo', feriados.has(d) && 'gi-feriado'];
  limpar(area, h('div', { class: 'gi-folha' },
    h('table', { class: 'gi-tabela' },
      h('colgroup', null, h('col', { class: 'gc-nome' }), h('col', { class: 'gc-funcao' }), h('col', { class: 'gc-hora' }),
        h('col', { class: 'gc-intervalo' }), h('col', { class: 'gc-hora' }), dias.map(() => h('col'))),
      h('thead', null,
        h('tr', null, h('th', { class: 'gi-titulo', colspan: 5 + dias.length }, titulo)),
        h('tr', null,
          h('th', { rowspan: 2, class: 'gi-nome' }, 'Nome'), h('th', { rowspan: 2, class: 'gi-funcao' }, 'Função'),
          h('th', { rowspan: 2, class: 'gi-hora' }, 'Entrada'), h('th', { rowspan: 2, class: 'gi-hora' }, 'Intervalo'), h('th', { rowspan: 2, class: 'gi-hora' }, 'Saída'),
          dias.map((d) => h('th', { class: ['gi-dia', ...classe(d)] }, String(Number(d.slice(8)))))),
        h('tr', null, dias.map((d) => h('th', { class: ['gi-dia', ...classe(d)] }, LETRAS_DIA[diaSemana(d)])))),
      h('tbody', null, linhas.map((l) => h('tr', null,
        h('td', { class: 'gi-nome' }, l.nome), h('td', { class: 'gi-funcao' }, l.funcao),
        l.horario?.grupo
          ? h('td', { colspan: 3, class: 'gi-grupo' }, l.horario.local)
          : [h('td', { class: 'gi-hora' }, l.horario?.entrada || ''), h('td', { class: 'gi-hora' }, l.horario?.intervalo || ''), h('td', { class: 'gi-hora' }, l.horario?.saida || '')],
        l.dias.map((x, i) => h('td', { class: ['gi-dia', ...classe(dias[i])] }, x)))))),
    feriados.size && dias.some((d) => feriados.has(d))
      ? h('p', { class: 'gi-nota' }, 'Feriados: ', dias.filter((d) => feriados.has(d)).map((d) => `${d.slice(8)}/${d.slice(5, 7)} ${feriados.get(d)}`).join(' · '), '. X = folga · F = férias, licença ou atestado.')
      : h('p', { class: 'gi-nota' }, 'X = folga · F = férias, licença ou atestado.')));
  area.className = `area-impressao imp-${tamanho} modelo-grade`;
  return area;
}

export function imprimirGradeFolgas(titulo, dias, linhas, opcoes) {
  montarImpressaoGrade(titulo, dias, linhas, opcoes);
  window.print();
}

// ───────────── Calendários de folgas por pessoa (A4 em pé) ─────────────
export const COLUNAS_CALENDARIOS = { 2: 'Dois', 3: 'Três', 4: 'Quatro' };
const CHAVE_CALENDARIOS = 'escalas.impressao.calendarios';
export function opcoesCalendariosSalvas() {
  try {
    const o = JSON.parse(localStorage.getItem(CHAVE_CALENDARIOS) || '{}');
    return { tamanho: TAMANHOS[o.tamanho] ? o.tamanho : 'normal', colunas: COLUNAS_CALENDARIOS[o.colunas] ? Number(o.colunas) : 3 };
  } catch { return { tamanho: 'normal', colunas: 3 }; }
}
export const salvarOpcoesCalendarios = (o) => localStorage.setItem(CHAVE_CALENDARIOS, JSON.stringify(o));
const MARCA = { folga: 'X', ausente: 'F', fora: '—', trabalha: '' };

/**
 * Um calendário do mês por pessoa, vários por linha.
 * @param pessoas [{nome, detalhe, dias: [{data, tipo}]}]
 */
export function montarImpressaoCalendarios(titulo, dias, pessoas, { tamanho = 'normal', colunas = 3, feriados = new Map() } = {}) {
  const area = document.getElementById('impressao');
  const vazios = diaSemana(dias[0]);
  limpar(area, h('div', { class: ['ci-folha', `ci-colunas-${colunas}`] },
    h('h1', { class: 'q-titulo-folha' }, titulo),
    h('div', { class: 'ci-grade' }, pessoas.map((p) => {
      const folgas = p.dias.filter((d) => d.tipo === 'folga').length;
      return h('section', { class: 'ci-pessoa' },
        h('header', { class: 'ci-cab' }, h('span', { class: 'ci-nome' }, p.nome), h('span', { class: 'ci-total' }, `${folgas} folga${folgas === 1 ? '' : 's'}`)),
        p.detalhe ? h('p', { class: 'ci-detalhe' }, p.detalhe) : null,
        h('div', { class: 'ci-mes' },
          LETRAS_DIA.map((l, i) => h('span', { class: ['ci-letra', i === 0 && 'ci-domingo'] }, l)),
          Array.from({ length: vazios }, () => h('span', { class: 'ci-vazio' })),
          p.dias.map((d) => h('span', { class: ['ci-dia', `ci-${d.tipo}`, diaSemana(d.data) === 0 && 'ci-domingo', feriados.has(d.data) && 'ci-feriado'] },
            h('b', null, String(Number(d.data.slice(8)))), MARCA[d.tipo] ? h('i', null, MARCA[d.tipo]) : null))));
    })),
    h('p', { class: 'gi-nota' }, 'X = folga · F = férias, licença ou atestado.')));
  area.className = `area-impressao imp-${tamanho} modelo-calendarios`;
  return area;
}

export function imprimirCalendariosFolgas(titulo, dias, pessoas, opcoes) {
  montarImpressaoCalendarios(titulo, dias, pessoas, opcoes);
  window.print();
}
