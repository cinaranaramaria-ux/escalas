// Calendário do mês: situação de cada dia, folgas de uma pessoa e geração do mês.
import { DIAS_CURTOS, diaSemana, diasDoMes, gerarDia, hojeISO, mesPorExtenso, situacao, somarMeses } from '../regras.js';
import { carregarTudo, ctx, escalasEntre, estado, podeEditar } from '../store.js';
import { aviso, botao, botaoIcone, campo, comoFunciona, dialogo, h, limpar, mostrarErro, notificar } from '../ui.js';

export async function tela(raiz, [param]) {
  const mes = /^\d{4}-\d{2}$/.test(param || '') ? param : hojeISO().slice(0, 7);
  const dias = diasDoMes(mes);
  const hoje = hojeISO();
  let escalas = new Map();
  let pessoaId = sessionStorage.getItem('escalas.calendario.pessoa') || '';
  if (pessoaId && !estado.colaboradores.some((c) => c.id === pessoaId)) pessoaId = '';

  const filtro = h('select', {
    onchange: (e) => { pessoaId = e.target.value; sessionStorage.setItem('escalas.calendario.pessoa', pessoaId); desenharGrade(); },
  }, h('option', { value: '' }, 'Toda a equipe'),
  estado.colaboradores.filter((c) => c.ativo).map((c) => h('option', { value: c.id, selected: c.id === pessoaId }, c.nome)));

  const grade = h('div', { class: 'calendario', role: 'grid', 'aria-label': `Dias de ${mesPorExtenso(mes)}` });
  const legenda = h('div', { class: 'legenda' });

  limpar(raiz,
    h('div', { class: 'pagina-topo' },
      h('div', { class: 'seletor-data' },
        botaoIcone('esquerda', 'Mês anterior', () => { location.hash = `#/calendario/${somarMeses(mes, -1)}`; }),
        h('div', null, h('h1', null, mesPorExtenso(mes)), h('p', { class: 'subtitulo' }, 'Toque em um dia para abrir a escala.')),
        botaoIcone('direita', 'Próximo mês', () => { location.hash = `#/calendario/${somarMeses(mes, 1)}`; })),
      h('div', { class: 'pagina-acoes' },
        podeEditar() ? botao('Gerar mês', { tipo: 'primario', icone: 'gerar', aoClicar: gerarMes }) : null)),
    h('div', { class: 'pilha' },
      podeEditar() ? comoFunciona('calendario', 'Como gerar o mês',
        h('p', null, '"Gerar mês" monta todos os dias de uma vez a partir do padrão da escala, aplicando folgas, férias e feriados de cada pessoa. Os dias saem publicados e podem ser ajustados um a um depois.'),
        h('p', null, 'Por segurança, dias que já têm escala ou rascunho são mantidos, a menos que você escolha refazer o mês inteiro.'),
        h('div', { class: 'exemplo' }, h('strong', null, 'Dica'), 'Escolha uma pessoa em "Ver folgas de" para conferir se as folgas dela estão como esperado antes de gerar.')) : null,
      campo('Ver folgas de', filtro, 'Mostra, em cada dia, se a pessoa trabalha, folga ou está afastada.'),
      legenda,
      h('div', { class: 'cartao cartao-corpo', style: { padding: '8px' } }, grade)));

  function desenharLegenda() {
    const item = (cor, texto) => h('span', null, h('i', { style: { background: `var(${cor})` } }), texto);
    limpar(legenda, pessoaId
      ? [item('--folga', 'Folga'), item('--ferias', 'Férias, licença ou atestado'), item('--alerta', 'Escala salva diferente da regra')]
      : [item('--ok', 'Publicada'), item('--alerta', 'Rascunho'), item('--borda-forte', 'Sem escala'),
        h('span', null, h('b', { class: 'cal-curto-legenda' }, '3'), 'Pessoas de folga no dia')]);
  }

  function conteudoDoDia(linha) { return linha?.publicada || linha?.rascunho || null; }

  function celulaPessoa(data, linha) {
    const c = estado.colaboradores.find((x) => x.id === pessoaId);
    const s = situacao(c, data, ctx());
    const conteudo = conteudoDoDia(linha);
    const naEscalaDeFolga = conteudo?.folgas.some((f) => f.id === c.id);
    const naEscalaTrabalhando = conteudo && (conteudo.turnos.some((t) => t.pessoas.some((p) => p.id === c.id)) || conteudo.grupos.some((g) => g.linhas.some((l) => l.id === c.id)));
    const marcas = [];
    if (!s.disponivel) {
      const ausente = ['ferias', 'licenca', 'atestado'].includes(s.motivo.tipo);
      marcas.push(h('span', { class: ['cal-marca', ausente ? 'ausente' : 'folga'], title: s.motivo.texto }, ausente ? s.motivo.texto.split(' ')[0] : 'Folga'));
    } else marcas.push(h('span', { class: 'cal-marca trabalha' }, 'Trabalha'));
    if (conteudo && !s.disponivel && naEscalaTrabalhando) marcas.push(h('span', { class: 'cal-marca diferente', title: 'Na escala salva, a pessoa está trabalhando neste dia' }, 'Escalada'));
    if (conteudo && s.disponivel && naEscalaDeFolga) marcas.push(h('span', { class: 'cal-marca diferente', title: 'Na escala salva, a pessoa está de folga neste dia' }, 'De folga na escala'));
    return { marcas, rotulo: `${s.disponivel ? 'trabalha' : s.motivo.texto}` };
  }

  function celulaEquipe(data, linha) {
    const conteudo = conteudoDoDia(linha);
    const folgas = conteudo ? conteudo.folgas.length : gerarDia(data, ctx()).folgas.length;
    const texto = folgas ? `${folgas} de folga${conteudo ? '' : ' (previsto)'}` : '';
    return {
      marcas: [folgas ? h('span', { class: 'cal-info', title: texto },
        h('span', { class: 'cal-longo' }, texto), h('span', { class: 'cal-curto', 'aria-hidden': 'true' }, String(folgas))) : null], rotulo: linha?.rascunho ? 'rascunho' : linha?.publicada ? 'publicada' : 'sem escala' };
  }

  function desenharGrade() {
    desenharLegenda();
    const vazios = Array.from({ length: diaSemana(dias[0]) }, () => h('div', { class: 'cal-dia fora', 'aria-hidden': 'true' }));
    limpar(grade,
      DIAS_CURTOS.map((d) => h('div', { class: 'cal-cabeca', role: 'columnheader' }, d)),
      vazios,
      dias.map((data) => {
        const linha = escalas.get(data);
        const feriado = estado.feriados.find((f) => f.data === data);
        const { marcas, rotulo } = pessoaId ? celulaPessoa(data, linha) : celulaEquipe(data, linha);
        const estadoDia = linha?.rascunho && podeEditar() ? 'rascunho' : linha?.publicada ? 'publicada' : '';
        return h('a', {
          class: ['cal-dia', data === hoje && 'hoje', diaSemana(data) === 0 && 'domingo'],
          href: `#/dia/${data}`, role: 'gridcell',
          'aria-label': `${Number(data.slice(8))}${feriado ? `, feriado ${feriado.nome}` : ''}: ${rotulo}`,
        },
        h('span', { class: 'cal-num' }, String(Number(data.slice(8)))),
        pessoaId ? null : h('span', { class: ['cal-estado', estadoDia] }),
        feriado ? h('span', { class: 'cal-info', style: { color: 'var(--primaria-texto)', fontWeight: '700' } }, feriado.nome) : null,
        marcas);
      }));
  }

  async function gerarMes() {
    await carregarTudo().catch(() => {});
    const existentes = dias.filter((d) => escalas.has(d));
    let substituir = false;
    const resumo = h('div', { 'aria-live': 'polite' });
    const desenharResumo = () => {
      const novos = dias.length - existentes.length;
      const n = (q, um, varios) => `${q} ${q === 1 ? um : varios}`;
      limpar(resumo, substituir
        ? aviso('erro', `Os ${dias.length} dias serão refeitos. ${existentes.length ? `${n(existentes.length, 'dia já salvo perderá', 'dias já salvos perderão')} ajustes manuais e rascunhos.` : ''}`)
        : aviso('info', novos ? `${n(novos, 'dia será criado e publicado', 'dias serão criados e publicados')}. ${existentes.length ? `${n(existentes.length, 'dia que já tem escala fica', 'dias que já têm escala ficam')} como está.` : ''}` : 'Todos os dias deste mês já têm escala. Para refazê-los, escolha "Refazer o mês inteiro".'));
      const b = resumo.closest('dialog')?.querySelector('.dialogo-acoes .btn-primario, .dialogo-acoes .btn-perigo');
      if (b) b.querySelector('span').textContent = substituir ? `Refazer ${dias.length} dias` : `Publicar ${n(novos, 'dia', 'dias')}`;
    };
    const opcao = (valor, titulo, dica) => h('label', { class: 'cartao-opcao' },
      h('input', { type: 'radio', name: 'modo-gerar', checked: valor === substituir, onchange: () => { substituir = valor; desenharResumo(); } }),
      h('span', null, h('strong', null, titulo), h('small', null, dica)));
    const semPadrao = !Object.values(estado.padrao.turnos || {}).flat().length && !Object.values(estado.padrao.grupos || {}).flat().length;
    const corpo = h('div', { class: 'pilha' },
      semPadrao ? aviso('alerta', 'O padrão da escala está vazio: os dias seriam gerados sem ninguém nos turnos. ', h('a', { href: '#/configurar/padrao' }, 'Montar o padrão primeiro')) : null,
      h('div', { class: 'cartoes-opcao', style: { gridTemplateColumns: '1fr' }, role: 'radiogroup' },
        opcao(false, 'Só os dias sem escala (recomendado)', 'Preserva tudo que já foi salvo ou ajustado.'),
        opcao(true, 'Refazer o mês inteiro', 'Substitui todos os dias, inclusive ajustes e rascunhos.')),
      resumo);
    setTimeout(desenharResumo);
    await dialogo({
      titulo: `Gerar ${mesPorExtenso(mes)}`, corpo,
      acoes: [
        { texto: 'Cancelar', valor: null },
        {
          texto: 'Publicar', tipo: 'primario', icone: 'gerar', antes: async () => {
            const alvo = substituir ? dias : dias.filter((d) => !escalas.has(d));
            if (!alvo.length) { notificar('Todos os dias deste mês já têm escala.', { tipo: 'info' }); return true; }
            try {
              const c = ctx();
              const r = await estado.api.rpc('publicar_mes', { p_dias: alvo.map((data) => ({ data, conteudo: gerarDia(data, c) })), p_substituir: substituir });
              estado.temEscalaPublicada = true;
              const partes = [r.criados && `${r.criados} criados`, r.substituidos && `${r.substituidos} refeitos`, r.mantidos?.length && `${r.mantidos.length} mantidos`].filter(Boolean);
              notificar(`Mês publicado: ${partes.join(', ')}.`);
              await carregar();
              return true;
            } catch (e) {
              mostrarErro(e, 'Nada foi publicado');
              return false;
            }
          },
        },
      ],
    });
  }

  async function carregar() {
    try {
      escalas = await escalasEntre(dias[0], dias.at(-1));
    } catch (e) {
      mostrarErro(e, 'Não foi possível carregar as escalas do mês');
    }
    desenharGrade();
  }
  desenharGrade();
  await carregar();
}
