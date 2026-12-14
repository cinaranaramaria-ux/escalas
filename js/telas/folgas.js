// Folgas: calendário de folgas de cada pessoa e a grade do mês (estilo da folha de papel).
import {
  NOMES_DIAS, dataBR, dataPorExtenso, diaDaPessoa, diaSemana, diasDoMes, hojeISO, horarioNoPadrao, mesPorExtenso,
  regraVigente, resumoRegra, somarMeses,
} from '../regras.js';
import { ctx, escalasEntre, estado, podeEditar } from '../store.js';
import { TAMANHOS, imprimirGradeFolgas, opcoesGradeSalvas, salvarOpcoesGrade } from '../impressao.js';
import { aviso, botao, botaoIcone, campo, comoFunciona, dialogo, h, icone, limpar, mostrarErro } from '../ui.js';

const VISOES = [
  { id: 'pessoas', texto: 'Por pessoa' },
  { id: 'grade', texto: 'Grade do mês' },
];
const ORDENS = { padrao: 'Ordem da escala (padrão)', nome: 'Nome', funcao: 'Função', entrada: 'Horário de entrada' };
const CHAVE_FILTROS = 'escalas.folgas.filtros';
const LETRAS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const SIGLA = { folga: 'X', ausente: 'F', fora: '—', trabalha: '' };
const normalizar = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');

function filtrosSalvos() {
  try {
    const f = JSON.parse(sessionStorage.getItem(CHAVE_FILTROS) || '{}');
    return { termo: f.termo || '', funcao: f.funcao || '', turma: f.turma || '', ordem: ORDENS[f.ordem] ? f.ordem : 'padrao', de: Number(f.de) || 1, ate: Number(f.ate) || 31 };
  } catch { return { termo: '', funcao: '', turma: '', ordem: 'padrao', de: 1, ate: 31 }; }
}

export async function tela(raiz, [visaoParam, mesParam]) {
  const visao = VISOES.some((v) => v.id === visaoParam) ? visaoParam : 'pessoas';
  const mes = /^\d{4}-\d{2}$/.test(mesParam || '') ? mesParam : hojeISO().slice(0, 7);
  const diasMes = diasDoMes(mes);
  const hoje = hojeISO();
  const f = filtrosSalvos();
  const guardar = () => sessionStorage.setItem(CHAVE_FILTROS, JSON.stringify(f));
  let escalas = new Map();

  const rota = (v, m) => `#/folgas/${v}/${m}`;
  const resultado = h('div', { class: 'pilha' }, h('p', { class: 'texto-2' }, 'Carregando…'));
  const contagem = h('span', { class: 'contagem' });

  // ───── Filtros ─────
  const funcoes = [...new Set(estado.colaboradores.map((c) => c.funcao).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const opcoes = (lista, atual) => lista.map(([v, t]) => h('option', { value: v, selected: v === atual }, t));
  const busca = h('input', { type: 'search', value: f.termo, placeholder: 'Buscar por nome ou função', 'aria-label': 'Buscar pessoa', oninput: (e) => { f.termo = e.target.value; guardar(); desenhar(); } });
  const selFuncao = h('select', { onchange: (e) => { f.funcao = e.target.value; guardar(); desenhar(); } },
    opcoes([['', 'Todas as funções'], ...funcoes.map((x) => [x, x])], f.funcao));
  const selTurma = h('select', { onchange: (e) => { f.turma = e.target.value; guardar(); desenhar(); } },
    opcoes([['', 'Todas'], ...estado.turmas.map((t) => [t.id, t.nome]), ['sem', 'Sem turma (dias fixos)']], f.turma));
  const selOrdem = h('select', { onchange: (e) => { f.ordem = e.target.value; guardar(); desenhar(); } },
    opcoes(Object.entries(ORDENS), f.ordem));
  const diasOpcoes = diasMes.map((d) => [String(Number(d.slice(8))), `${Number(d.slice(8))} (${NOMES_DIAS[diaSemana(d)].slice(0, 3)})`]);
  const selDe = h('select', { 'aria-label': 'Do dia', onchange: (e) => { f.de = Number(e.target.value); if (f.ate < f.de) { f.ate = f.de; selAte.value = String(f.ate); } guardar(); desenhar(); } },
    opcoes(diasOpcoes, String(Math.min(f.de, diasMes.length))));
  const selAte = h('select', { 'aria-label': 'Até o dia', onchange: (e) => { f.ate = Number(e.target.value); if (f.de > f.ate) { f.de = f.ate; selDe.value = String(f.de); } guardar(); desenhar(); } },
    opcoes(diasOpcoes, String(Math.min(f.ate, diasMes.length))));

  const periodo = () => {
    const de = Math.min(f.de, diasMes.length);
    const ate = Math.max(de, Math.min(f.ate, diasMes.length));
    return diasMes.slice(de - 1, ate);
  };

  limpar(raiz,
    h('div', { class: 'pagina-topo' },
      h('div', { class: 'seletor-data' },
        botaoIcone('esquerda', 'Mês anterior', () => { location.hash = rota(visao, somarMeses(mes, -1)); }),
        h('div', null, h('h1', null, `Folgas — ${mesPorExtenso(mes)}`), h('p', { class: 'subtitulo' }, 'Toque em um dia para ver o motivo.')),
        botaoIcone('direita', 'Próximo mês', () => { location.hash = rota(visao, somarMeses(mes, 1)); })),
      h('div', { class: 'pagina-acoes' },
        visao === 'grade' ? botao('Imprimir', { icone: 'imprimir', aoClicar: imprimirGrade }) : null)),
    h('nav', { class: 'abas', 'aria-label': 'Visões' }, VISOES.map((v) => h('a', {
      class: 'aba', href: rota(v.id, mes), 'aria-current': v.id === visao ? 'page' : null,
    }, v.texto))),
    h('div', { class: 'pilha' },
      comoFunciona('folgas', 'De onde vêm estas folgas',
        h('p', null, 'Quando o dia já tem escala salva, vale o que está nela (inclusive folgas trocadas à mão). Quando ainda não tem, o sistema mostra a previsão pela regra de folga de cada pessoa, em tom mais claro.'),
        h('div', { class: 'exemplo' }, h('strong', null, 'Dica'), 'Use "Grade do mês" para conferir e imprimir a folha de folgas, como a folha de papel. Escolha "Do dia" e "até" para imprimir só uma parte do mês.')),
      h('div', { class: 'filtros-folgas' },
        h('div', { class: 'busca' }, icone('busca'), busca),
        campo('Função', selFuncao),
        campo('Turma', selTurma),
        campo('Ordenar por', selOrdem),
        h('div', { class: 'campo' }, h('label', null, 'Período'), h('div', { class: 'linha periodo-dias' }, selDe, h('span', null, 'até'), selAte))),
      h('div', { class: 'legenda' },
        h('span', null, h('i', { class: 'leg-folga' }), 'Folga'),
        h('span', null, h('i', { class: 'leg-ausente' }), 'Férias, licença ou atestado'),
        h('span', null, h('i', { class: 'leg-previsto' }), 'Previsto (dia ainda sem escala)'),
        contagem),
      resultado));

  // ───── Pessoas e dias ─────
  const pessoasDoPeriodo = (dias) => {
    const c = ctx();
    const termo = normalizar(f.termo);
    const lista = estado.colaboradores.filter((p) => p.ativo && !(p.contrato_ate && p.contrato_ate < dias[0]))
      .filter((p) => !termo || normalizar(`${p.nome} ${p.funcao}`).includes(termo))
      .filter((p) => !f.funcao || p.funcao === f.funcao)
      .filter((p) => {
        if (!f.turma) return true;
        const turmas = new Set(dias.map((d) => regraVigente(estado.regras, p.id, d)?.turma_id || 'sem'));
        return turmas.has(f.turma);
      })
      .map((p) => ({ p, horario: horarioNoPadrao(p.id, c) }));
    const nome = (a, b) => a.p.nome.localeCompare(b.p.nome, 'pt-BR');
    const ordens = {
      padrao: (a, b) => (a.horario?.ordem ?? 1e6) - (b.horario?.ordem ?? 1e6) || nome(a, b),
      nome,
      funcao: (a, b) => String(a.p.funcao || '~').localeCompare(String(b.p.funcao || '~'), 'pt-BR') || nome(a, b),
      entrada: (a, b) => String(a.horario?.entrada || '99').localeCompare(String(b.horario?.entrada || '99')) || nome(a, b),
    };
    return lista.sort(ordens[f.ordem]);
  };
  const conteudoDe = (data) => { const l = escalas.get(data); return l?.publicada || (podeEditar() ? l?.rascunho : null) || null; };
  const situacaoDe = (p, data) => diaDaPessoa(p, data, conteudoDe(data), ctx());

  function explicar(p, data, s) {
    const feriado = estado.feriados.find((x) => x.data === data);
    const titulo = { folga: 'Folga', ausente: 'Ausente', fora: 'Fora da equipe', trabalha: 'Trabalha' }[s.tipo];
    const corpo = h('div', { class: 'pilha' },
      h('div', { class: ['aviso', s.tipo === 'trabalha' ? 'aviso-ok' : 'aviso-info'] }, icone(s.tipo === 'trabalha' ? 'ok' : 'porque'),
        h('div', null, h('strong', null, titulo), s.motivo?.texto || (s.onde ? `Na escala: ${s.onde}` : 'Sem folga prevista neste dia.'))),
      feriado ? h('p', null, h('strong', null, 'Feriado: '), feriado.nome) : null,
      h('p', { class: 'dica' }, s.previsto
        ? 'Este dia ainda não tem escala salva: é a previsão pela regra de folga do cadastro.'
        : 'Conforme a escala salva deste dia.'));
    dialogo({
      titulo: p.nome, descricao: `${dataPorExtenso(data)} de ${data.slice(0, 4)}`, corpo,
      acoes: [{ texto: 'Fechar', valor: null }, { texto: 'Abrir a escala do dia', tipo: 'primario', valor: 'abrir' }],
    }).then((v) => { if (v === 'abrir') location.hash = `#/dia/${data}`; });
  }

  const rotuloDia = (p, data, s) => `${p.nome}, ${dataBR(data)}: ${s.tipo === 'trabalha' ? 'trabalha' : s.motivo?.texto || s.tipo}${s.previsto ? ' (previsto)' : ''}`;

  // ───── Por pessoa ─────
  function desenharPessoas(lista, dias) {
    const vazios = diaSemana(dias[0]);
    return h('div', { class: 'cartoes-folgas' }, lista.map(({ p }) => {
      const regra = regraVigente(estado.regras, p.id, dias[0] > hoje ? dias[0] : hoje);
      let folgas = 0;
      const celulas = dias.map((data) => {
        const s = situacaoDe(p, data);
        if (s.tipo === 'folga') folgas++;
        const feriado = estado.feriados.some((x) => x.data === data);
        return h('button', {
          type: 'button', class: ['lt-dia', s.tipo === 'trabalha' ? '' : s.tipo === 'fora' ? 'inativo' : s.tipo, s.previsto && s.tipo !== 'trabalha' && 'previsto', data === hoje && 'hoje', feriado && 'feriado'],
          'aria-label': rotuloDia(p, data, s), title: rotuloDia(p, data, s), onclick: () => explicar(p, data, s),
        }, h('b', null, String(Number(data.slice(8)))), s.tipo === 'folga' ? 'Folga' : s.tipo === 'ausente' ? 'Aus.' : s.tipo === 'fora' ? '—' : '');
      });
      return h('section', { class: 'cartao cartao-corpo pilha cartao-folgas' },
        h('header', { class: 'cartao-folgas-topo' },
          h('div', null, h('h2', null, p.nome), h('p', { class: 'texto-2 texto-p' }, [p.funcao, resumoRegra(regra, estado.turmas, hoje)].filter(Boolean).join(' · '))),
          h('span', { class: 'selo selo-folga' }, `${folgas} ${folgas === 1 ? 'folga' : 'folgas'}`)),
        h('div', { class: 'linha-tempo' },
          LETRAS.map((d) => h('div', { class: 'cal-cabeca', 'aria-hidden': 'true' }, d)),
          Array.from({ length: vazios }, () => h('div', { 'aria-hidden': 'true' })),
          celulas));
    }));
  }

  // ───── Grade do mês ─────
  function desenharGrade(lista, dias) {
    const feriados = new Map(estado.feriados.map((x) => [x.data, x.nome]));
    const classeDia = (d) => [diaSemana(d) === 0 && 'g-domingo', feriados.has(d) && 'g-feriado', d === hoje && 'g-hoje'];
    return h('div', { class: 'grade-folgas-rolagem' },
      h('table', { class: 'grade-folgas' },
        h('thead', null,
          h('tr', null,
            h('th', { class: 'g-nome', rowspan: 2, scope: 'col' }, 'Nome'),
            h('th', { class: 'g-info', rowspan: 2, scope: 'col' }, 'Função'),
            h('th', { class: 'g-hora', rowspan: 2, scope: 'col' }, 'Entrada'),
            h('th', { class: 'g-hora', rowspan: 2, scope: 'col' }, 'Intervalo'),
            h('th', { class: 'g-hora', rowspan: 2, scope: 'col' }, 'Saída'),
            dias.map((d) => h('th', { class: ['g-dia', ...classeDia(d)], scope: 'col', title: feriados.get(d) || NOMES_DIAS[diaSemana(d)] }, LETRAS[diaSemana(d)]))),
          h('tr', null, dias.map((d) => h('th', { class: ['g-dia', ...classeDia(d)], scope: 'col', title: feriados.get(d) || '' }, String(Number(d.slice(8))))))),
        h('tbody', null, lista.map(({ p, horario }) => h('tr', null,
          h('th', { class: 'g-nome', scope: 'row' }, p.nome),
          h('td', { class: 'g-info' }, p.funcao || ''),
          horario?.grupo
            ? h('td', { class: 'g-hora g-grupo', colspan: 3 }, horario.local)
            : [h('td', { class: 'g-hora' }, horario?.entrada || ''), h('td', { class: 'g-hora' }, horario?.intervalo || ''), h('td', { class: 'g-hora' }, horario?.saida || '')],
          dias.map((d) => {
            const s = situacaoDe(p, d);
            return h('td', { class: ['g-dia', ...classeDia(d)] },
              h('button', {
                type: 'button', class: ['g-marca', `g-${s.tipo}`, s.previsto && 'previsto'],
                'aria-label': rotuloDia(p, d, s), title: rotuloDia(p, d, s), onclick: () => explicar(p, d, s),
              }, SIGLA[s.tipo]));
          }))))));
  }

  function desenhar() {
    const dias = visao === 'grade' ? periodo() : diasMes;
    const lista = pessoasDoPeriodo(dias);
    contagem.textContent = `${lista.length} ${lista.length === 1 ? 'pessoa' : 'pessoas'}`;
    selDe.closest('.campo').hidden = visao !== 'grade';
    if (!estado.colaboradores.length) { limpar(resultado, aviso('info', 'Nenhuma pessoa cadastrada ainda. Cadastre a equipe na aba Equipe.')); return; }
    if (!lista.length) { limpar(resultado, h('p', { class: 'vazio-bloco' }, 'Ninguém encontrado com esses filtros.')); return; }
    limpar(resultado, visao === 'grade' ? desenharGrade(lista, dias) : desenharPessoas(lista, dias));
  }

  async function imprimirGrade() {
    const o = opcoesGradeSalvas();
    const opcao = (valor, t) => h('label', { class: 'cartao-opcao' },
      h('input', { type: 'radio', name: 'tamanho-grade', checked: o.tamanho === valor, onchange: () => { o.tamanho = valor; } }),
      h('span', null, h('strong', null, t.nome), h('small', null, t.dica)));
    const dias = periodo();
    const ok = await dialogo({
      titulo: 'Imprimir grade de folgas',
      descricao: `${dias.length} dias (${dataBR(dias[0])} a ${dataBR(dias.at(-1))}), ${pessoasDoPeriodo(dias).length} pessoas, em A4 deitado. Os filtros e a ordem da tela valem para a impressão.`,
      corpo: h('div', { class: 'cartoes-opcao', style: { gridTemplateColumns: '1fr' }, role: 'radiogroup', 'aria-label': 'Tamanho' },
        Object.entries(TAMANHOS).map(([k, t]) => opcao(k, t))),
      acoes: [{ texto: 'Cancelar', valor: false }, { texto: 'Imprimir', tipo: 'primario', icone: 'imprimir', valor: true }],
    });
    if (!ok) return;
    salvarOpcoesGrade(o);
    const linhas = pessoasDoPeriodo(dias).map(({ p, horario }) => ({
      nome: p.nome, funcao: p.funcao || '', horario,
      dias: dias.map((d) => SIGLA[situacaoDe(p, d).tipo]),
    }));
    const titulo = dias.length === diasMes.length
      ? `Escala mês de ${mesPorExtenso(mes)}`
      : `Folgas de ${dataBR(dias[0])} a ${dataBR(dias.at(-1))}/${mes.slice(0, 4)}`;
    imprimirGradeFolgas(titulo, dias, linhas, { tamanho: o.tamanho, feriados: new Map(estado.feriados.map((x) => [x.data, x.nome])) });
  }

  try {
    escalas = await escalasEntre(diasMes[0], diasMes.at(-1));
  } catch (e) {
    mostrarErro(e, 'Não foi possível carregar as escalas do mês; mostrando só a previsão');
  }
  desenhar();
}
