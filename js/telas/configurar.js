// Configurar: turnos, blocos, turmas 5×2, feriados, padrão da escala e usuários.
import { definirGuarda } from '../app.js';
import {
  NOMES_DIAS, conteudoParaPadrao, dataBRCompleta, hojeISO, horarioTurno, listaDias, padraoParaConteudo, regraVigente,
  horarioDomingo, rotuloTurno, versaoTurma,
} from '../regras.js';
import { carregarTudo, ctx, estado, modoDemo } from '../store.js';
import {
  aviso, botao, botaoIcone, campo, comoFunciona, confirmar, dialogo, h, icone, limpar, mostrarErro, notificar, selo,
  seletorDias, vazio,
} from '../ui.js';
import { criarEditor } from './editor.js';

const SECOES = [
  { id: 'turnos', nome: 'Turnos' },
  { id: 'padrao', nome: 'Padrão da escala' },
  { id: 'turmas', nome: 'Turmas 5×2' },
  { id: 'grupos', nome: 'Blocos extras' },
  { id: 'feriados', nome: 'Feriados' },
  { id: 'usuarios', nome: 'Usuários' },
];

export async function tela(raiz, [secao = 'turnos']) {
  const atual = SECOES.find((s) => s.id === secao) ? secao : 'turnos';
  const conteudo = h('div', { class: 'pilha' });
  limpar(raiz,
    h('div', { class: 'pagina-topo' }, h('div', null,
      h('h1', null, 'Configurar'),
      h('p', { class: 'subtitulo' }, 'Ajustes que valem para todas as escalas. Escalas já publicadas não mudam.'))),
    h('nav', { class: 'abas', 'aria-label': 'Seções' }, SECOES.map((s) => h('a', {
      class: 'aba', href: `#/configurar/${s.id}`, 'aria-current': s.id === atual ? 'page' : null,
    }, s.nome))),
    conteudo);
  await ({ turnos, padrao, turmas, grupos, feriados, usuarios })[atual](conteudo);
}

const recarregar = async (fn) => { await carregarTudo(); fn(); };
const tentar = async (acao, msgErro, msgOk) => {
  try { await acao(); if (msgOk) notificar(msgOk); return true; } catch (e) { mostrarErro(e, msgErro); return false; }
};

// ───────────── Turnos ─────────────
function turnos(raiz) {
  const desenhar = () => limpar(raiz,
    comoFunciona('turnos', 'O que são turnos',
      h('p', null, 'Turnos são os horários de trabalho que aparecem na escala, na ordem desta lista. Exemplo: 06:00 – 14:20, 08:00 – 16:20, 14:00 – 22:20.'),
      h('p', null, 'Se o turno tem outro horário no domingo (ex.: 12:36 na semana e 11:36 no domingo), marque "Horário diferente no domingo" ao editar.'),
      h('p', null, 'Horário diferente de uma pessoa (ex.: sai às 15:00, intervalo 16:00/17:00): toque no nome, na escala ou no padrão, e use "Horário e observação". Cada campo vai para a sua coluna na impressão.')),
    h('section', { class: 'cartao' },
      h('header', { class: 'cartao-topo' }, h('h2', null, 'Turnos'), botao('Novo turno', { tipo: 'primario', icone: 'mais', class: 'btn-pequeno', aoClicar: () => editar(null) })),
      estado.turnos.length ? h('ul', { class: 'lista' }, estado.turnos.map((t, i) => h('li', { class: 'item-lista' },
        h('span', { class: 'principal-item' },
          h('span', { class: 'titulo-item' }, rotuloTurno(t)),
          h('span', { class: 'detalhe-item' }, [t.nome ? horarioTurno(t) : null, horarioDomingo(t) || null, t.periodo === 'manha' ? 'Manhã' : 'Tarde / noite'].filter(Boolean).join(' · '))),
        t.ativo ? null : selo('Inativo'),
        botaoIcone('esquerda', 'Subir na ordem', () => trocar(i, i - 1), { class: 'pequeno', disabled: i === 0, style: { transform: 'rotate(90deg)' } }),
        botaoIcone('direita', 'Descer na ordem', () => trocar(i, i + 1), { class: 'pequeno', disabled: i === estado.turnos.length - 1, style: { transform: 'rotate(90deg)' } }),
        botaoIcone('editar', `Editar ${rotuloTurno(t)}`, () => editar(t), { class: 'pequeno' }))))
        : vazio({ icone: 'relogio', titulo: 'Nenhum turno ainda', texto: 'Cadastre o primeiro horário de trabalho, por exemplo 08:00 – 16:20.', acao: botao('Cadastrar turno', { tipo: 'primario', icone: 'mais', aoClicar: () => editar(null) }) })));

  async function trocar(a, b) {
    const lista = [...estado.turnos];
    [lista[a], lista[b]] = [lista[b], lista[a]];
    await tentar(() => Promise.all(lista.map((t, i) => (t.ordem === i + 1 ? null : estado.api.atualizar('turnos', t.id, { ordem: i + 1 })))), 'Não foi possível reordenar');
    await recarregar(desenhar);
  }

  async function editar(t) {
    const entrada = h('input', { type: 'time', value: t?.entrada?.slice(0, 5) || '08:00', required: true });
    const saida = h('input', { type: 'time', value: t?.saida?.slice(0, 5) || '16:20', required: true });
    const nome = h('input', { type: 'text', value: t?.nome || '', maxlength: 40, placeholder: 'Ex.: Abertura' });
    const intervalo = h('input', { type: 'text', value: t?.intervalo || '', maxlength: 30, placeholder: 'Ex.: 12:00 – 13:00' });
    const periodo = h('select', null, h('option', { value: 'manha' }, 'Manhã'), h('option', { value: 'tarde' }, 'Tarde / noite'));
    periodo.value = t?.periodo || 'manha';
    entrada.addEventListener('change', () => { if (!t) periodo.value = entrada.value < '12:00' ? 'manha' : 'tarde'; });
    const ativo = h('input', { type: 'checkbox', checked: t ? t.ativo : true });
    const temDomingo = Boolean(t?.domingo_entrada);
    const domingo = h('input', { type: 'checkbox', checked: temDomingo });
    const domEntrada = h('input', { type: 'time', value: t?.domingo_entrada?.slice(0, 5) || '', 'aria-label': 'Entrada no domingo' });
    const domSaida = h('input', { type: 'time', value: t?.domingo_saida?.slice(0, 5) || '', 'aria-label': 'Saída no domingo' });
    const domIntervalo = h('input', { type: 'text', value: t?.domingo_intervalo || '', maxlength: 30, placeholder: 'Vazio: o mesmo dos outros dias' });
    const camposDomingo = h('div', { class: 'form-grade duas campo-largo', hidden: !temDomingo },
      campo('Entrada no domingo', domEntrada), campo('Saída no domingo', domSaida),
      campo('Intervalo no domingo (opcional)', domIntervalo));
    domingo.addEventListener('change', () => {
      camposDomingo.hidden = !domingo.checked;
      if (domingo.checked && !domEntrada.value) { domEntrada.value = entrada.value; domSaida.value = saida.value; }
    });
    await dialogo({
      titulo: t ? 'Editar turno' : 'Novo turno',
      corpo: h('div', { class: 'form-grade duas' },
        campo('Entrada', entrada), campo('Saída', saida),
        campo('Nome (opcional)', nome, 'Vazio: a escala mostra o horário.'),
        campo('Período', periodo, 'Usado para separar manhã e tarde.'),
        campo('Intervalo (opcional)', intervalo, 'Aparece na coluna Intervalo da impressão clássica.'),
        h('label', { class: 'opcao campo-largo' }, domingo, h('span', null, 'Horário diferente no domingo', h('small', null, 'Ex.: 12:36 na semana e 11:36 no domingo. Vale para as escalas de domingo geradas daqui em diante.'))),
        camposDomingo,
        h('label', { class: 'opcao' }, ativo, h('span', null, 'Ativo', h('small', null, 'Turnos inativos não aparecem nas novas escalas.')))),
      acoes: [
        t ? { texto: 'Excluir', tipo: 'perigo-suave', antes: async () => {
          if (!(await confirmar({ titulo: 'Excluir turno?', texto: 'Ele sai do padrão e das novas escalas. Escalas publicadas não mudam.', confirmar: 'Excluir', perigo: true }))) return false;
          const ok = await tentar(() => estado.api.excluir('turnos', t.id), 'Não foi possível excluir', 'Turno excluído.');
          if (ok) await recarregar(desenhar);
          return ok;
        } } : null,
        { texto: 'Cancelar', valor: null },
        { texto: 'Salvar', tipo: 'primario', antes: async () => {
          if (!entrada.value || !saida.value) { notificar('Informe entrada e saída.', { tipo: 'erro' }); return false; }
          const dados = { entrada: entrada.value, saida: saida.value, nome: nome.value.trim(), periodo: periodo.value, ativo: ativo.checked };
          // Só envia o intervalo quando usado: funciona mesmo antes da migração 004.
          if (intervalo.value.trim() || t?.intervalo) dados.intervalo = intervalo.value.trim();
          // Horário de domingo: idem, só é enviado quando usado (migração 005).
          if (domingo.checked) {
            if (!domEntrada.value || !domSaida.value) { notificar('Informe entrada e saída do domingo.', { tipo: 'erro' }); return false; }
            Object.assign(dados, { domingo_entrada: domEntrada.value, domingo_saida: domSaida.value, domingo_intervalo: domIntervalo.value.trim() });
          } else if (temDomingo) Object.assign(dados, { domingo_entrada: null, domingo_saida: null, domingo_intervalo: '' });
          const ok = await tentar(() => (t ? estado.api.atualizar('turnos', t.id, dados)
            : estado.api.inserir('turnos', { ...dados, ordem: estado.turnos.length + 1 })), 'Não foi possível salvar', t ? 'Turno atualizado.' : 'Turno criado.');
          if (ok) await recarregar(desenhar);
          return ok;
        } },
      ].filter(Boolean),
    });
  }
  desenhar();
}

// ───────────── Padrão da escala ─────────────
function padrao(raiz) {
  let pendente = false;
  const estadoTexto = h('span', { class: 'estado-salvo' }, icone('ok'), h('span', null, 'Sem alterações.'));
  const salvar = botao('Salvar padrão', { tipo: 'primario', icone: 'ok', disabled: true });
  const editor = criarEditor({
    conteudo: padraoParaConteudo(estado.padrao, ctx()), editavel: true, modo: 'padrao',
    aoMudar: () => { pendente = true; salvar.disabled = false; limpar(estadoTexto, icone('relogio'), h('span', null, 'Alterações não salvas.')); },
  });
  salvar.addEventListener('click', async () => {
    salvar.disabled = true;
    const ok = await tentar(() => estado.api.atualizar('padrao', 1, { conteudo: conteudoParaPadrao(editor.conteudo()) }), 'Não foi possível salvar o padrão', 'Padrão salvo. Ele será usado nas próximas escalas geradas.');
    if (ok) { pendente = false; await carregarTudo(); limpar(estadoTexto, icone('ok'), h('span', null, 'Padrão salvo.')); } else salvar.disabled = false;
  });
  definirGuarda(Object.assign(async () => !pendente || confirmar({ titulo: 'Sair sem salvar o padrão?', texto: 'As alterações do padrão serão perdidas.', confirmar: 'Sair sem salvar', perigo: true }), { pendente: () => pendente }));
  limpar(raiz,
    comoFunciona('padrao', 'O que é o padrão da escala',
      h('p', null, 'É a escala de um dia comum: quem trabalha em cada turno e bloco. Ao gerar um dia ou o mês, o sistema copia o padrão e tira quem está de folga, férias ou afastado naquela data.'),
      h('p', null, 'A ordem dos nomes é a da impressão. Use as setas ao lado de cada nome para subir ou descer; no computador, também dá para arrastar um nome para cima de outro.'),
      h('div', { class: 'exemplo' }, h('strong', null, 'Exemplo'), 'Coloque todos que costumam trabalhar às 08:00, mesmo os que folgam às terças. Numa terça, quem folga sai sozinho e aparece em "Folgas".')),
    !estado.turnos.length ? aviso('alerta', 'Cadastre os turnos primeiro. ', h('a', { href: '#/configurar/turnos' }, 'Ir para Turnos')) : null,
    editor.elemento,
    h('div', { class: 'barra-acoes' }, estadoTexto, salvar));
}

// ───────────── Turmas 5×2 ─────────────
function turmas(raiz) {
  const hoje = hojeISO();
  const membros = (t) => estado.colaboradores.filter((c) => c.ativo && regraVigente(estado.regras, c.id, hoje)?.turma_id === t.id);
  const desenhar = () => limpar(raiz,
    comoFunciona('turmas', 'Como funcionam as turmas 5×2',
      h('ul', null,
        h('li', null, 'Cada turma tem dois dias de folga na semana. Ex.: Turma A folga terça e quinta; Turma B, quarta e sexta.'),
        h('li', null, 'Cada pessoa folga um domingo a cada 21 dias (trabalha dois, folga o terceiro). O domingo de referência fica na ficha da pessoa.'),
        h('li', null, 'Na semana do domingo de folga, a pessoa mantém só um dos dias da turma (o "dia mantido"). Assim, continua com dois dias de folga.'),
        h('li', null, 'Para colocar alguém numa turma, abra a ficha da pessoa em Equipe.'))),
    h('div', { class: 'linha', style: { justifyContent: 'flex-end' } }, botao('Nova turma', { tipo: 'primario', icone: 'mais', aoClicar: () => editar(null) })),
    estado.turmas.length ? h('div', { class: 'grade-2' }, estado.turmas.map((t) => {
      const v = versaoTurma(t, hoje);
      const m = membros(t);
      const futuras = t.versoes.filter((x) => x.inicio > hoje);
      return h('section', { class: 'cartao' },
        h('header', { class: 'cartao-topo' }, h('h2', null, t.nome), botaoIcone('editar', `Editar ${t.nome}`, () => editar(t), { class: 'pequeno' })),
        h('div', { class: 'cartao-corpo pilha' },
          v ? h('p', null, `Folga ${listaDias(v.dias)}. Na semana do domingo de folga, mantém só ${NOMES_DIAS[v.dia_mantido]}. Domingo a cada ${v.intervalo_domingo} dias.`) : null,
          futuras.map((f) => aviso('info', `A partir de ${dataBRCompleta(f.inicio)}: folga ${listaDias(f.dias)}.`)),
          h('p', { class: 'texto-2 texto-p' }, m.length ? `${m.length} ${m.length === 1 ? 'pessoa' : 'pessoas'}: ${m.map((c) => c.nome).join(', ')}` : 'Ninguém nesta turma ainda. Escolha a turma na ficha de cada pessoa.')));
    })) : vazio({ icone: 'equipe', titulo: 'Nenhuma turma', texto: 'Turmas são usadas para quem trabalha no regime 5×2. Se ninguém trabalha assim, pode ignorar esta seção.', acao: botao('Criar Turma A e Turma B', { tipo: 'primario', aoClicar: criarPadrao }) }));

  async function criarPadrao() {
    const inicio = `${hoje.slice(0, 4)}-01-01`;
    await tentar(async () => {
      await estado.api.inserir('turmas', { nome: 'Turma A', versoes: [{ inicio, dias: [2, 4], dia_mantido: 4, intervalo_domingo: 21 }] });
      await estado.api.inserir('turmas', { nome: 'Turma B', versoes: [{ inicio, dias: [3, 5], dia_mantido: 5, intervalo_domingo: 21 }] });
    }, 'Não foi possível criar as turmas', 'Turmas A e B criadas. Ajuste os dias se precisar.');
    await recarregar(desenhar);
  }

  async function editar(t) {
    const v = t ? versaoTurma(t, hoje) : { dias: [2, 4], dia_mantido: 4, intervalo_domingo: 21 };
    let dias = [...v.dias];
    const nome = h('input', { type: 'text', value: t?.nome || `Turma ${String.fromCharCode(65 + estado.turmas.length)}`, maxlength: 40 });
    const mantido = h('select');
    const desenharMantido = () => {
      const anterior = Number(mantido.value || v.dia_mantido);
      limpar(mantido, dias.map((d) => h('option', { value: d, selected: d === anterior }, NOMES_DIAS[d])));
    };
    desenharMantido();
    const intervalo = h('input', { type: 'number', min: 7, max: 63, step: 7, value: v.intervalo_domingo || 21 });
    const inicio = h('input', { type: 'date', value: hoje });
    await dialogo({
      titulo: t ? `Editar ${t.nome}` : 'Nova turma',
      corpo: h('div', { class: 'pilha' },
        campo('Nome', nome),
        h('div', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Dois dias de folga na semana'), seletorDias(dias, (d) => { dias = d; desenharMantido(); }, { max: 2 })),
        h('div', { class: 'form-grade duas' },
          campo('Dia mantido na semana do domingo de folga', mantido, 'O outro dia da turma vira dia de trabalho nessa semana.'),
          campo('Domingo de folga a cada (dias)', intervalo, '21 = trabalha dois domingos e folga o terceiro.')),
        t ? campo('As mudanças valem a partir de', inicio, 'Antes desta data, continuam valendo os dias anteriores.') : null),
      acoes: [
        t ? { texto: 'Excluir', tipo: 'perigo-suave', antes: async () => {
          if (!(await confirmar({ titulo: `Excluir ${t.nome}?`, texto: 'Só é possível excluir turmas sem pessoas (inclusive no histórico das regras).', confirmar: 'Excluir', perigo: true }))) return false;
          const ok = await tentar(() => estado.api.excluir('turmas', t.id), 'Não foi possível excluir', 'Turma excluída.');
          if (ok) await recarregar(desenhar);
          return ok;
        } } : null,
        { texto: 'Cancelar', valor: null },
        { texto: 'Salvar', tipo: 'primario', antes: async () => {
          if (dias.length !== 2) { notificar('Escolha exatamente dois dias de folga.', { tipo: 'erro' }); return false; }
          if (dias.includes(0)) { notificar('O domingo já é controlado pelo ciclo. Escolha dois dias de segunda a sábado.', { tipo: 'erro' }); return false; }
          const versao = { inicio: t ? (inicio.value || hoje) : `${hoje.slice(0, 4)}-01-01`, dias, dia_mantido: Number(mantido.value), intervalo_domingo: Number(intervalo.value) || 21 };
          const versoes = t ? [...t.versoes.filter((x) => x.inicio !== versao.inicio), versao].sort((a, b) => a.inicio.localeCompare(b.inicio)) : [versao];
          const ok = await tentar(() => (t ? estado.api.atualizar('turmas', t.id, { nome: nome.value.trim(), versoes })
            : estado.api.inserir('turmas', { nome: nome.value.trim(), versoes })), 'Não foi possível salvar', 'Turma salva.');
          if (ok) await recarregar(desenhar);
          return ok;
        } },
      ].filter(Boolean),
    });
  }
  desenhar();
}

// ───────────── Blocos extras ─────────────
function grupos(raiz) {
  const desenhar = () => limpar(raiz,
    comoFunciona('grupos', 'O que são blocos extras',
      h('p', null, 'Listas que aparecem na escala além dos turnos, com colunas livres. Exemplos: "Fiscais" com a coluna Horário; "Jovem Aprendiz" com Horário e Setor.'),
      h('p', null, 'Cada pessoa continua seguindo a própria regra de folga. Uma pessoa não pode estar em um turno e em um bloco no mesmo dia.')),
    h('section', { class: 'cartao' },
      h('header', { class: 'cartao-topo' }, h('h2', null, 'Blocos extras'), botao('Novo bloco', { tipo: 'primario', icone: 'mais', class: 'btn-pequeno', aoClicar: () => editar(null) })),
      estado.grupos.length ? h('ul', { class: 'lista' }, estado.grupos.map((g) => h('li', { class: 'item-lista' },
        h('span', { class: 'principal-item' },
          h('span', { class: 'titulo-item' }, g.nome),
          h('span', { class: 'detalhe-item' }, `${g.colunas.length ? `Colunas: ${g.colunas.join(', ')}` : 'Só nomes'} · ${g.pagina === 1 ? 'Primeira folha' : 'Segunda folha'}`)),
        botaoIcone('editar', `Editar ${g.nome}`, () => editar(g), { class: 'pequeno' }))))
        : vazio({ icone: 'configurar', titulo: 'Nenhum bloco extra', texto: 'Opcional. Use para fiscais, aprendizes ou qualquer lista à parte dos turnos.' })));

  async function editar(g) {
    const nome = h('input', { type: 'text', value: g?.nome || '', maxlength: 40, placeholder: 'Ex.: Fiscais' });
    const colunas = h('input', { type: 'text', value: g?.colunas.join(', ') || '', placeholder: 'Ex.: Horário, Setor' });
    const pagina = h('select', null, h('option', { value: '1' }, 'Primeira folha, junto dos turnos'), h('option', { value: '2' }, 'Segunda folha'));
    pagina.value = String(g?.pagina || 2);
    await dialogo({
      titulo: g ? 'Editar bloco' : 'Novo bloco',
      corpo: h('div', { class: 'pilha' },
        campo('Nome', nome),
        campo('Colunas (separadas por vírgula)', colunas, 'Informações extras de cada pessoa. Pode deixar vazio.'),
        campo('Onde aparece na impressão', pagina)),
      acoes: [
        g ? { texto: 'Excluir', tipo: 'perigo-suave', antes: async () => {
          if (!(await confirmar({ titulo: `Excluir ${g.nome}?`, texto: 'O bloco sai do padrão e das novas escalas.', confirmar: 'Excluir', perigo: true }))) return false;
          const ok = await tentar(() => estado.api.excluir('grupos', g.id), 'Não foi possível excluir', 'Bloco excluído.');
          if (ok) await recarregar(desenhar);
          return ok;
        } } : null,
        { texto: 'Cancelar', valor: null },
        { texto: 'Salvar', tipo: 'primario', antes: async () => {
          if (!nome.value.trim()) { notificar('Informe o nome do bloco.', { tipo: 'erro' }); return false; }
          const dados = { nome: nome.value.trim(), colunas: colunas.value.split(',').map((c) => c.trim()).filter(Boolean).slice(0, 6), pagina: Number(pagina.value) };
          const ok = await tentar(() => (g ? estado.api.atualizar('grupos', g.id, dados) : estado.api.inserir('grupos', { ...dados, ordem: estado.grupos.length + 1 })), 'Não foi possível salvar', 'Bloco salvo.');
          if (ok) await recarregar(desenhar);
          return ok;
        } },
      ].filter(Boolean),
    });
  }
  desenhar();
}

// ───────────── Feriados ─────────────
function feriados(raiz) {
  let ano = hojeISO().slice(0, 4);
  const desenhar = () => {
    const doAno = estado.feriados.filter((f) => f.data.startsWith(ano));
    const data = h('input', { type: 'date', min: `${ano}-01-01`, max: `${ano}-12-31`, 'aria-label': 'Data do feriado' });
    const nome = h('input', { type: 'text', maxlength: 60, placeholder: 'Ex.: Aniversário da cidade', 'aria-label': 'Nome do feriado' });
    limpar(raiz,
      comoFunciona('feriados', 'Como os feriados funcionam',
        h('p', null, 'Feriados aparecem destacados na escala e no calendário. Eles não dão folga para todos: a escala do dia é gerada normalmente.'),
        h('p', null, 'Para dar a alguém uma folga compensatória, cadastre uma "folga extra" na ficha da pessoa e indique o feriado.')),
      h('section', { class: 'cartao' },
        h('header', { class: 'cartao-topo' },
          botaoIcone('esquerda', 'Ano anterior', () => { ano = String(Number(ano) - 1); desenhar(); }, { class: 'pequeno' }),
          h('h2', { style: { textAlign: 'center' } }, `Feriados de ${ano}`),
          botaoIcone('direita', 'Próximo ano', () => { ano = String(Number(ano) + 1); desenhar(); }, { class: 'pequeno' })),
        h('form', {
          class: 'editor-linha', style: { gridTemplateColumns: 'minmax(140px, 1fr) 2fr auto' },
          onsubmit: async (e) => {
            e.preventDefault();
            if (!data.value || !nome.value.trim()) { notificar('Informe a data e o nome.', { tipo: 'erro' }); return; }
            const ok = await tentar(() => estado.api.inserir('feriados', { data: data.value, nome: nome.value.trim() }), 'Não foi possível adicionar', 'Feriado adicionado.');
            if (ok) await recarregar(desenhar);
          },
        }, data, nome, botao('Adicionar', { tipo: 'primario', type: 'submit', icone: 'mais' })),
        doAno.length ? h('ul', { class: 'lista' }, doAno.map((f) => h('li', { class: 'item-lista' },
          h('span', { class: 'principal-item' }, h('span', { class: 'titulo-item' }, f.nome), h('span', { class: 'detalhe-item' }, dataBRCompleta(f.data))),
          botaoIcone('lixo', `Excluir ${f.nome}`, async () => {
            if (!(await confirmar({ titulo: `Excluir ${f.nome}?`, texto: 'Escalas publicadas não mudam.', confirmar: 'Excluir', perigo: true }))) return;
            if (await tentar(() => estado.api.excluir('feriados', f.data), 'Não foi possível excluir', 'Feriado excluído.')) await recarregar(desenhar);
          }, { class: 'pequeno' }))))
          : h('p', { class: 'vazio-bloco' }, 'Nenhum feriado cadastrado neste ano.')));
  };
  desenhar();
}

// ───────────── Usuários ─────────────
async function usuarios(raiz) {
  const explicacao = comoFunciona('usuarios', 'Quem pode fazer o quê',
    h('ul', null,
      h('li', null, h('strong', null, 'Administrador: '), 'cadastra, gera, edita e publica escalas.'),
      h('li', null, h('strong', null, 'Leitura: '), 'consulta e imprime escalas publicadas.'),
      h('li', null, h('strong', null, 'Aguardando: '), 'criou conta, mas ainda não vê nada até ser liberado.')),
    h('p', null, 'Novas pessoas criam a conta na tela de entrada e aparecem aqui para liberação.'));
  if (modoDemo()) {
    limpar(raiz, explicacao, aviso('info', 'Na demonstração há só um usuário. Com o banco conectado, os usuários cadastrados aparecem aqui.'));
    return;
  }
  limpar(raiz, explicacao, h('p', { class: 'texto-2', role: 'status' }, 'Carregando usuários…'));
  let perfis = [];
  try { perfis = await estado.api.listar('perfis', { ordem: 'criado_em.asc' }); } catch (e) { mostrarErro(e, 'Não foi possível carregar os usuários'); return; }
  const ordem = { pendente: 0, admin: 1, leitura: 2 };
  perfis.sort((a, b) => ordem[a.papel] - ordem[b.papel]);
  const eu = estado.sessao.usuario.id;
  limpar(raiz, explicacao,
    perfis.some((p) => p.papel === 'pendente') ? aviso('alerta', 'Há pessoas aguardando liberação.') : null,
    h('section', { class: 'cartao' },
      h('header', { class: 'cartao-topo' }, h('h2', null, 'Usuários'), h('span', { class: 'contagem' }, String(perfis.length))),
      h('ul', { class: 'lista' }, perfis.map((p) => {
        const papel = h('select', { 'aria-label': `Papel de ${p.nome || p.email}`, style: { width: 'auto' } },
          h('option', { value: 'pendente' }, 'Aguardando'), h('option', { value: 'leitura' }, 'Leitura'), h('option', { value: 'admin' }, 'Administrador'));
        papel.value = p.papel;
        papel.addEventListener('change', async () => {
          if (p.user_id === eu && papel.value !== 'admin' && !(await confirmar({ titulo: 'Remover seu próprio acesso de administrador?', texto: 'Você deixará de poder alterar as escalas.', confirmar: 'Remover', perigo: true }))) { papel.value = p.papel; return; }
          const ok = await tentar(() => estado.api.atualizar('perfis', p.user_id, { papel: papel.value }), 'Não foi possível alterar', 'Acesso atualizado.');
          if (ok) p.papel = papel.value; else papel.value = p.papel;
        });
        return h('li', { class: 'item-lista' },
          h('span', { class: 'principal-item' },
            h('span', { class: 'titulo-item' }, p.nome || p.email, p.user_id === eu ? ' (você)' : ''),
            h('span', { class: 'detalhe-item' }, p.email)),
          p.papel === 'pendente' ? selo('Novo', 'alerta') : null,
          papel);
      }))));
}
