// Equipe: cadastro de pessoas, regra de folga (com prévia) e afastamentos.
import {
  TIPOS_AFASTAMENTO, afastamentoNaData, dataBR, dataBRCompleta, diaSemana, hojeISO, previsao, regraVigente,
  resumoRegra, situacao, somarDias, versaoTurma, listaDias,
} from '../regras.js';
import { carregarTudo, ctx, estado, podeEditar } from '../store.js';
import {
  aviso, botao, botaoIcone, campo, comoFunciona, confirmar, dialogo, h, icone, limpar, mostrarErro, notificar,
  selo, seletorDias, vazio,
} from '../ui.js';
import { iniciais } from './editor.js';

const SEMPRE = '2000-01-01';
const normalizar = (s) => s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');

export async function tela(raiz, [id]) {
  const hoje = hojeISO();
  const admin = podeEditar();
  let termo = '';
  let mostrarInativos = false;
  const lista = h('ul', { class: 'lista' });
  const contagem = h('span', { class: 'contagem' });

  limpar(raiz,
    h('div', { class: 'pagina-topo' },
      h('div', null, h('h1', null, 'Equipe'), h('p', { class: 'subtitulo' }, 'Cada pessoa tem uma regra de folga. O sistema usa isso para montar as escalas.')),
      admin ? h('div', { class: 'pagina-acoes' }, botao('Nova pessoa', { tipo: 'primario', icone: 'mais', aoClicar: () => abrirFicha(null) })) : null),
    h('div', { class: 'pilha' },
      admin ? comoFunciona('equipe', 'Como funcionam as regras de folga',
        h('ul', null,
          h('li', null, h('strong', null, 'Turma 5×2: '), 'a pessoa segue os dois dias de folga da turma e folga um domingo a cada 21 dias (trabalha dois, folga o terceiro).'),
          h('li', null, h('strong', null, 'Dias fixos: '), 'folga sempre nos mesmos dias da semana. Pode ter também um ciclo, ex.: um domingo a cada 14 dias.'),
          h('li', null, h('strong', null, 'Afastamentos: '), 'férias, licença, atestado e folga extra têm prioridade sobre a regra.')),
        h('div', { class: 'exemplo' }, h('strong', null, 'Exemplo'), 'Turma A folga terça e quinta. Na semana em que o domingo de folga conta, a pessoa mantém só a quinta. Assim continua com dois dias de folga na semana.')) : null,
      h('div', { class: 'linha' },
        h('div', { class: 'busca', style: { flex: '1', minWidth: '220px' } }, icone('busca'),
          h('input', { type: 'search', placeholder: 'Buscar por nome ou função', 'aria-label': 'Buscar na equipe', oninput: (e) => { termo = normalizar(e.target.value); desenhar(); } })),
        h('label', { class: 'opcao' }, h('input', { type: 'checkbox', onchange: (e) => { mostrarInativos = e.target.checked; desenhar(); } }), h('span', null, 'Mostrar desativados'))),
      h('section', { class: 'cartao' }, h('header', { class: 'cartao-topo' }, h('h2', null, 'Pessoas'), contagem), lista)));

  function statusHoje(c) {
    if (!c.ativo) return selo('Desativado');
    const s = situacao(c, hoje, ctx());
    if (s.motivo?.tipo === 'contrato') return selo('Contrato encerrado', 'perigo');
    const af = afastamentoNaData(estado.afastamentos, c.id, hoje);
    if (af && af.tipo !== 'folga_extra') return selo(`${TIPOS_AFASTAMENTO[af.tipo]} até ${dataBR(af.fim)}`, 'ferias');
    if (!regraVigente(estado.regras, c.id, hoje)) return selo('Sem regra de folga', 'alerta');
    if (!s.disponivel) return selo('Folga hoje', 'folga');
    return null;
  }

  function desenhar() {
    const pessoas = estado.colaboradores.filter((c) => (mostrarInativos || c.ativo) && normalizar(`${c.nome} ${c.funcao}`).includes(termo));
    contagem.textContent = `${pessoas.length} ${pessoas.length === 1 ? 'pessoa' : 'pessoas'}`;
    if (!estado.colaboradores.length) {
      limpar(lista, h('li', null, vazio({
        icone: 'equipe', titulo: 'Nenhuma pessoa cadastrada',
        texto: 'Comece cadastrando a equipe. Para cada pessoa você define o nome, a função e a regra de folga.',
        acao: admin ? botao('Cadastrar a primeira pessoa', { tipo: 'primario', icone: 'mais', aoClicar: () => abrirFicha(null) }) : null,
      })));
      return;
    }
    limpar(lista, pessoas.length ? pessoas.map((c) => h('li', null, h('button', { type: 'button', class: 'item-lista', onclick: () => abrirFicha(c.id) },
      h('span', { class: 'avatar' }, iniciais(c.nome)),
      h('span', { class: 'principal-item' },
        h('span', { class: 'titulo-item' }, c.nome),
        h('span', { class: 'detalhe-item' }, [c.funcao, resumoRegra(regraVigente(estado.regras, c.id, hoje), estado.turmas, hoje)].filter(Boolean).join(' · '))),
      statusHoje(c),
      icone('direita'))))
      : h('li', { class: 'vazio-bloco' }, 'Ninguém encontrado com essa busca.'));
  }

  // ───────────── Ficha ─────────────
  async function abrirFicha(colabId) {
    const c = colabId ? estado.colaboradores.find((x) => x.id === colabId) : null;
    if (colabId && !c) { notificar('Pessoa não encontrada.', { tipo: 'erro' }); return; }
    const editavel = admin;
    const regraAtual = c ? regraVigente(estado.regras, c.id, hoje) : null;
    const regrasDaPessoa = c ? estado.regras.filter((r) => r.colaborador_id === c.id).sort((a, b) => b.inicio.localeCompare(a.inicio)) : [];

    // Dados
    const nome = h('input', { type: 'text', value: c?.nome || '', maxlength: 80, required: true, disabled: !editavel, autocomplete: 'off' });
    const funcoes = [...new Set(estado.colaboradores.map((x) => x.funcao).filter(Boolean))];
    const funcao = h('input', { type: 'text', value: c?.funcao || '', maxlength: 60, list: 'lista-funcoes', disabled: !editavel, placeholder: 'Ex.: Operador de caixa' });
    const datalist = h('datalist', { id: 'lista-funcoes' }, funcoes.map((f) => h('option', { value: f })));
    const contrato = h('input', { type: 'date', value: c?.contrato_ate || '', disabled: !editavel });
    const ativo = h('input', { type: 'checkbox', checked: c ? c.ativo : true, disabled: !editavel });
    const cor = h('input', { type: 'color', value: c?.cor || '#000000', disabled: !editavel, class: 'campo-cor' });

    // Regra
    const r = {
      tipo: regraAtual?.turma_id ? 'turma' : regraAtual ? 'fixa' : (c ? 'nenhuma' : (estado.turmas.length ? 'turma' : 'fixa')),
      turma_id: regraAtual?.turma_id || estado.turmas[0]?.id || '',
      ciclo_base_turma: regraAtual?.turma_id ? regraAtual.ciclo_base : somarDias(hoje, (7 - diaSemana(hoje)) % 7),
      dias_fixos: regraAtual?.dias_fixos || [],
      ciclo_ativo: !!(regraAtual && !regraAtual.turma_id && regraAtual.ciclo_base),
      ciclo_base: (!regraAtual?.turma_id && regraAtual?.ciclo_base) || somarDias(hoje, (7 - diaSemana(hoje)) % 7),
      ciclo_intervalo: (!regraAtual?.turma_id && regraAtual?.ciclo_intervalo) || 14,
      inicio: regraAtual ? hoje : SEMPRE,
    };
    const areaRegra = h('div', { class: 'pilha' });
    const previa = h('div', { class: 'pilha' });

    const regraMontada = () => {
      if (r.tipo === 'nenhuma') return null;
      if (r.tipo === 'turma') return { turma_id: r.turma_id, ciclo_base: r.ciclo_base_turma, dias_fixos: [], ciclo_intervalo: null };
      return { turma_id: null, dias_fixos: r.dias_fixos, ciclo_base: r.ciclo_ativo ? r.ciclo_base : null, ciclo_intervalo: r.ciclo_ativo ? Number(r.ciclo_intervalo) : null };
    };
    const regraIgual = (a, b) => JSON.stringify(a && { t: a.turma_id || null, d: [...(a.dias_fixos || [])].sort(), b: a.ciclo_base || null, i: a.turma_id ? null : (a.ciclo_intervalo || null) })
      === JSON.stringify(b && { t: b.turma_id || null, d: [...(b.dias_fixos || [])].sort(), b: b.ciclo_base || null, i: b.turma_id ? null : (b.ciclo_intervalo || null) });

    // Regras da pessoa como ficarão ao salvar (mantém o histórico e as mudanças programadas).
    const inicioDaAlteracao = () => (regraAtual ? r.inicio : SEMPRE);
    const futuras = () => regrasDaPessoa.filter((x) => x.inicio > (regraIgual(regraMontada(), regraAtual) ? hoje : inicioDaAlteracao()));
    function regrasComAlteracao(regra, id) {
      const minhas = c ? regrasDaPessoa : [];
      if (c && regraIgual(regra, regraAtual)) return minhas;
      const inicio = inicioDaAlteracao();
      const nova = { ...(regra || { turma_id: null, dias_fixos: [], ciclo_base: null, ciclo_intervalo: null }), colaborador_id: id, inicio };
      return [...minhas.filter((x) => x.inicio !== inicio), nova];
    }
    const avisoFuturas = h('div');
    function desenharFuturas() {
      const lista = c ? futuras() : [];
      limpar(avisoFuturas, lista.length ? aviso('alerta', h('div', { class: 'pilha' },
        h('strong', null, lista.length === 1 ? 'Há uma mudança de regra programada' : `Há ${lista.length} mudanças de regra programadas`),
        h('span', null, lista.length === 1 ? 'A partir dessa data, a regra acima deixa de valer:' : 'A partir dessas datas, a regra acima deixa de valer:'),
        h('ul', { class: 'lista-simples' }, lista.map((x) => h('li', null,
          h('strong', null, `A partir de ${dataBRCompleta(x.inicio)}: `), resumoRegra(x, estado.turmas, x.inicio),
          editavel ? h('div', null, botao('Cancelar esta mudança', { class: 'btn-pequeno', aoClicar: () => cancelarFutura(x) })) : null))))) : null);
    }
    async function cancelarFutura(x) {
      if (!(await confirmar({ titulo: 'Cancelar mudança programada?', texto: `A regra de ${dataBRCompleta(x.inicio)} será apagada. A regra atual continua valendo depois dessa data.`, confirmar: 'Cancelar mudança', perigo: true }))) return;
      try { await estado.api.excluir('regras_folga', x.id); await carregarTudo(); notificar('Mudança programada cancelada.'); fecharEReabrir(); } catch (e) { mostrarErro(e, 'Não foi possível cancelar'); }
    }

    function desenharPrevia() {
      desenharFuturas();
      const regra = regraMontada();
      const pessoa = { id: c?.id || '__nova', nome: nome.value, ativo: ativo.checked, contrato_ate: contrato.value || null };
      const regras = [...estado.regras.filter((x) => x.colaborador_id !== pessoa.id), ...regrasComAlteracao(regra, pessoa.id)];
      const inicioSemana = somarDias(hoje, -diaSemana(hoje));
      const dias = previsao(pessoa, inicioSemana, 28, { ...ctx(), regras, afastamentos: c ? estado.afastamentos : [] });
      limpar(previa,
        h('p', { class: 'rotulo' }, 'Prévia das próximas 4 semanas'),
        h('p', { class: 'texto-2 texto-p' }, resumoRegra(regra, estado.turmas, hoje)),
        h('div', { class: 'linha-tempo', 'aria-label': 'Folgas previstas' },
          ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d) => h('div', { class: 'cal-cabeca', 'aria-hidden': 'true' }, d)),
          dias.map((d) => {
            const ausente = d.motivo && ['ferias', 'licenca', 'atestado'].includes(d.motivo.tipo);
            const classe = !d.motivo ? '' : ausente ? 'ausente' : ['inativo', 'contrato'].includes(d.motivo.tipo) ? 'inativo' : 'folga';
            return h('div', { class: ['lt-dia', classe, d.data === hoje && 'hoje'], title: d.motivo ? `${dataBR(d.data)}: ${d.motivo.texto}` : `${dataBR(d.data)}: trabalha` },
              h('b', null, String(Number(d.data.slice(8)))), d.motivo ? (ausente ? 'Aus.' : classe === 'inativo' ? '—' : 'Folga') : '');
          })),
        h('p', { class: 'dica' }, 'Roxo: folga. Verde-azulado: férias ou afastamento. Passe o dedo ou o mouse para ver o motivo.'));
    }

    function desenharRegra() {
      const opcao = (valor, titulo, dica) => h('label', { class: 'cartao-opcao' },
        h('input', { type: 'radio', name: 'tipo-regra', value: valor, checked: r.tipo === valor, disabled: !editavel, onchange: () => { r.tipo = valor; desenharRegra(); } }),
        h('span', null, h('strong', null, titulo), h('small', null, dica)));
      let detalhes = null;
      if (r.tipo === 'turma') {
        if (!estado.turmas.length) {
          detalhes = aviso('alerta', 'Nenhuma turma cadastrada ainda. ', admin ? h('a', { href: '#/configurar/turmas' }, 'Criar turmas em Configurar') : null);
        } else {
          const turma = h('select', { disabled: !editavel, onchange: (e) => { r.turma_id = e.target.value; desenharPrevia(); } },
            estado.turmas.map((t) => {
              const v = versaoTurma(t, hoje);
              return h('option', { value: t.id, selected: t.id === r.turma_id }, `${t.nome} — folga ${v ? listaDias(v.dias) : '?'}`);
            }));
          const domingo = h('input', {
            type: 'date', value: r.ciclo_base_turma, disabled: !editavel, required: true,
            onchange: (e) => { r.ciclo_base_turma = e.target.value; validarDomingo(); desenharPrevia(); },
          });
          const erroDomingo = h('p', { class: 'dica', style: { color: 'var(--perigo)' }, role: 'alert' });
          const validarDomingo = () => {
            erroDomingo.textContent = r.ciclo_base_turma && diaSemana(r.ciclo_base_turma) !== 0 ? 'Escolha um domingo.' : '';
          };
          validarDomingo();
          detalhes = h('div', { class: 'form-grade duas' },
            campo('Turma', turma),
            h('div', null, campo('Um domingo de folga desta pessoa', domingo, 'A partir dele, ela folga um domingo a cada 21 dias.'), erroDomingo));
        }
      } else if (r.tipo === 'fixa') {
        const base = h('input', { type: 'date', value: r.ciclo_base, disabled: !editavel, onchange: (e) => { r.ciclo_base = e.target.value; desenharPrevia(); } });
        const intervalo = h('input', { type: 'number', min: 1, max: 365, value: r.ciclo_intervalo, disabled: !editavel, oninput: (e) => { r.ciclo_intervalo = e.target.value; desenharPrevia(); } });
        detalhes = h('div', { class: 'pilha' },
          h('div', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Dias de folga toda semana'),
            editavel ? seletorDias(r.dias_fixos, (d) => { r.dias_fixos = d; desenharPrevia(); }) : h('p', null, listaDias(r.dias_fixos) || 'nenhum'),
            h('p', { class: 'dica' }, 'Pode deixar sem nenhum dia se a pessoa só tiver ciclo.')),
          h('label', { class: 'opcao' },
            h('input', { type: 'checkbox', checked: r.ciclo_ativo, disabled: !editavel, onchange: (e) => { r.ciclo_ativo = e.target.checked; desenharRegra(); } }),
            h('span', null, 'Também folga em ciclo', h('small', null, 'Ex.: um domingo a cada 14 dias.'))),
          r.ciclo_ativo ? h('div', { class: 'form-grade duas' },
            campo('Primeira folga do ciclo', base),
            campo('Repete a cada (dias)', intervalo, '7 = toda semana; 14 = a cada duas semanas.')) : null);
      } else {
        detalhes = aviso('info', 'O sistema não vai colocar esta pessoa de folga automaticamente. Ela continua recebendo férias e afastamentos.');
      }
      const inicioCampo = regraAtual && editavel
        ? campo('A mudança vale a partir de', h('input', { type: 'date', value: r.inicio === SEMPRE ? hoje : r.inicio, onchange: (e) => { r.inicio = e.target.value || hoje; desenharPrevia(); } }),
          'Escalas já publicadas não mudam. A regra anterior continua valendo antes desta data.')
        : null;
      limpar(areaRegra,
        h('div', { class: 'cartoes-opcao', role: 'radiogroup', 'aria-label': 'Tipo de regra de folga' },
          opcao('turma', 'Turma 5×2', 'Segue os dias da turma e um domingo a cada 21 dias.'),
          opcao('fixa', 'Dias fixos', 'Mesmos dias toda semana, com ciclo opcional.'),
          opcao('nenhuma', 'Sem folga automática', 'Folgas só pelos afastamentos.')),
        detalhes, inicioCampo);
      desenharPrevia();
    }
    desenharRegra();
    for (const el of [nome, ativo, contrato]) el.addEventListener('change', desenharPrevia);

    // Histórico e afastamentos (só para quem já existe)
    const historico = regrasDaPessoa.length > 1 ? h('details', { class: 'como-funciona' },
      h('summary', null, icone('relogio'), h('span', null, `Histórico de regras (${regrasDaPessoa.length})`)),
      h('ul', { class: 'lista' }, regrasDaPessoa.map((x) => h('li', { class: 'item-lista' },
        h('span', { class: 'principal-item' },
          h('span', { class: 'titulo-item' }, x.inicio === SEMPRE ? 'Desde o início' : `A partir de ${dataBRCompleta(x.inicio)}`),
          h('span', { class: 'detalhe-item' }, resumoRegra(x, estado.turmas, x.inicio > hoje ? x.inicio : hoje))),
        editavel && x.inicio > hoje ? botaoIcone('lixo', 'Cancelar esta mudança futura', async () => {
          if (!(await confirmar({ titulo: 'Cancelar mudança futura?', texto: 'A regra atual continua valendo depois dessa data.', confirmar: 'Cancelar mudança', perigo: true }))) return;
          try { await estado.api.excluir('regras_folga', x.id); await carregarTudo(); notificar('Mudança cancelada.'); fecharEReabrir(); } catch (e) { mostrarErro(e, 'Não foi possível cancelar'); }
        }) : null)))) : null;

    const areaAfast = h('div', { class: 'pilha' });
    const desenharAfastamentos = () => {
      const meus = estado.afastamentos.filter((a) => a.colaborador_id === c.id && a.fim >= somarDias(hoje, -60)).sort((a, b) => a.inicio.localeCompare(b.inicio));
      limpar(areaAfast,
        meus.length ? h('ul', { class: 'lista cartao' }, meus.map((a) => h('li', { class: 'item-lista' },
          selo(TIPOS_AFASTAMENTO[a.tipo], a.tipo === 'folga_extra' ? 'folga' : a.tipo === 'atestado' ? 'perigo' : 'ferias'),
          h('span', { class: 'principal-item' },
            h('span', { class: 'titulo-item' }, a.inicio === a.fim ? dataBRCompleta(a.inicio) : `${dataBRCompleta(a.inicio)} a ${dataBRCompleta(a.fim)}`),
            h('span', { class: 'detalhe-item' }, [a.feriado_ref ? `Compensa o feriado de ${dataBR(a.feriado_ref)}` : '', a.observacao].filter(Boolean).join(' · ') || (a.fim < hoje ? 'Encerrado' : ''))),
          editavel ? botaoIcone('lixo', `Excluir ${TIPOS_AFASTAMENTO[a.tipo]}`, async () => {
            if (!(await confirmar({ titulo: 'Excluir afastamento?', texto: 'Escalas já publicadas não mudam.', confirmar: 'Excluir', perigo: true }))) return;
            try { await estado.api.excluir('afastamentos', a.id); await carregarTudo(); desenharAfastamentos(); desenharPrevia(); notificar('Afastamento excluído.'); } catch (e) { mostrarErro(e, 'Não foi possível excluir'); }
          }, { class: 'pequeno' }) : null))) : h('p', { class: 'texto-2 texto-p' }, 'Nenhum afastamento recente ou futuro.'),
        editavel ? botao('Adicionar férias, licença ou folga extra', { icone: 'mais', class: 'btn-pequeno', aoClicar: () => novoAfastamento(c, () => { desenharAfastamentos(); desenharPrevia(); }) }) : null);
    };
    if (c) desenharAfastamentos();

    const corpo = h('div', { class: 'pilha' },
      datalist,
      h('section', { class: 'pilha' },
        h('h3', null, 'Dados'),
        h('div', { class: 'form-grade duas' },
          campo('Nome', nome),
          campo('Função', funcao, 'Opcional. Ajuda a encontrar a pessoa.'),
          campo('Cor na impressão clássica', cor, 'Preto: sem destaque. Use para diferenciar líderes, aprendizes etc.'),
          campo('Contrato até', contrato, 'Opcional. Depois dessa data, a pessoa sai das escalas.'),
          h('label', { class: 'opcao', style: { alignSelf: 'end' } }, ativo, h('span', null, 'Ativo', h('small', null, 'Desmarque quando a pessoa sair da equipe. O histórico é mantido.'))))),
      h('section', { class: 'pilha' }, h('h3', null, 'Regra de folga'), areaRegra, avisoFuturas, previa, historico),
      h('section', { class: 'pilha' }, h('h3', null, 'Férias, licenças e folgas extras'),
        c ? areaAfast : aviso('info', 'Salve a pessoa primeiro para adicionar férias ou folgas extras.')));

    const fecharEReabrir = () => {
      document.querySelector('dialog[open] .dialogo-topo .btn-icone')?.click();
      setTimeout(() => abrirFicha(c.id), 0);
    };

    async function salvar() {
      const nomeLimpo = nome.value.trim();
      if (!nomeLimpo) { nome.focus(); notificar('Informe o nome.', { tipo: 'erro' }); return false; }
      const regra = regraMontada();
      if (regra?.turma_id && (!regra.ciclo_base || diaSemana(regra.ciclo_base) !== 0)) { notificar('Escolha um domingo de folga para a turma.', { tipo: 'erro' }); return false; }
      if (regra && !regra.turma_id && !regra.dias_fixos.length && !regra.ciclo_base) { notificar('Escolha pelo menos um dia de folga ou ative o ciclo.', { tipo: 'erro' }); return false; }
      if (r.tipo === 'turma' && !r.turma_id) { notificar('Escolha uma turma.', { tipo: 'erro' }); return false; }
      try {
        const dados = { nome: nomeLimpo, funcao: funcao.value.trim(), contrato_ate: contrato.value || null, ativo: ativo.checked };
        // Preto = sem cor. Só envia quando usado: funciona mesmo antes da migração 004.
        const corEscolhida = cor.value.toLowerCase() === '#000000' ? '' : cor.value.toLowerCase();
        if (corEscolhida || c?.cor) dados.cor = corEscolhida;
        const salvo = c ? await estado.api.atualizar('colaboradores', c.id, dados) : await estado.api.inserir('colaboradores', dados);
        if (!regraIgual(regra, regraAtual)) {
          const inicio = regraAtual ? r.inicio : SEMPRE;
          const depois = regrasDaPessoa.filter((x) => x.inicio > inicio);
          if (depois.length && await confirmar({
            titulo: 'Cancelar as mudanças programadas depois desta?',
            texto: `Já existe regra programada a partir de ${depois.map((x) => dataBRCompleta(x.inicio)).join(', ')}. Se mantiver, a regra nova só vale até lá. Normalmente, ao trocar a turma, as programadas antigas devem ser canceladas.`,
            confirmar: 'Cancelar as programadas', cancelar: 'Manter',
          })) {
            for (const x of depois) await estado.api.excluir('regras_folga', x.id);
          }
          const linha = regra || { turma_id: null, dias_fixos: [], ciclo_base: null, ciclo_intervalo: null };
          const mesma = estado.regras.find((x) => x.colaborador_id === salvo.id && x.inicio === inicio);
          if (mesma) await estado.api.atualizar('regras_folga', mesma.id, linha);
          else await estado.api.inserir('regras_folga', { ...linha, colaborador_id: salvo.id, inicio });
        }
        await carregarTudo();
        desenhar();
        notificar(c ? 'Alterações salvas.' : `${nomeLimpo} foi cadastrado(a).`);
        if (!c) setTimeout(() => abrirFicha(salvo.id), 0);
        return true;
      } catch (e) {
        mostrarErro(e, 'Não foi possível salvar');
        return false;
      }
    }

    async function excluir() {
      const ok = await confirmar({
        titulo: `Excluir ${c.nome}?`,
        texto: 'Apaga a pessoa, as regras e os afastamentos. Escalas já publicadas mantêm o nome. Se a pessoa só saiu da equipe, prefira desmarcar "Ativo".',
        confirmar: 'Excluir definitivamente', perigo: true,
      });
      if (!ok) return false;
      try {
        await estado.api.excluir('colaboradores', c.id);
        await carregarTudo();
        desenhar();
        notificar('Pessoa excluída.');
        return true;
      } catch (e) { mostrarErro(e, 'Não foi possível excluir'); return false; }
    }

    await dialogo({
      titulo: c ? c.nome : 'Nova pessoa', classe: 'largo', corpo,
      acoes: editavel ? [
        c ? { texto: 'Excluir', tipo: 'perigo-suave', antes: excluir } : null,
        { texto: 'Cancelar', valor: null },
        { texto: c ? 'Salvar alterações' : 'Cadastrar', tipo: 'primario', antes: salvar },
      ].filter(Boolean) : [{ texto: 'Fechar', valor: null }],
    });
    if (location.hash.startsWith(`#/equipe/${colabId}`)) history.replaceState(null, '', '#/equipe');
  }

  desenhar();
  if (id) abrirFicha(id);
}

async function novoAfastamento(c, depois) {
  const hoje = hojeISO();
  const tipo = h('select', null, Object.entries(TIPOS_AFASTAMENTO).map(([k, v]) => h('option', { value: k }, v)));
  const inicio = h('input', { type: 'date', value: hoje, required: true });
  const fim = h('input', { type: 'date', value: hoje, required: true });
  const feriado = h('select', null, h('option', { value: '' }, 'Não é compensação'),
    estado.feriados.map((f) => h('option', { value: f.data }, `${dataBRCompleta(f.data)} — ${f.nome}`)));
  const obs = h('input', { type: 'text', maxlength: 200, placeholder: 'Opcional' });
  const campoFeriado = campo('Compensa qual feriado?', feriado, 'Aparece nas observações da escala do dia da folga.');
  const atualizar = () => { campoFeriado.hidden = tipo.value !== 'folga_extra'; };
  tipo.addEventListener('change', atualizar);
  inicio.addEventListener('change', () => { if (fim.value < inicio.value) fim.value = inicio.value; });
  atualizar();
  await dialogo({
    titulo: `Afastamento de ${c.nome}`,
    descricao: 'Durante o período, a pessoa não entra nas escalas geradas.',
    corpo: h('div', { class: 'form-grade duas' }, campo('Tipo', tipo), campo('Observação', obs), campo('De', inicio), campo('Até (inclusive)', fim), campoFeriado),
    acoes: [{ texto: 'Cancelar', valor: null }, {
      texto: 'Adicionar', tipo: 'primario', antes: async () => {
        if (!inicio.value || !fim.value || fim.value < inicio.value) { notificar('Confira as datas: o fim não pode ser antes do início.', { tipo: 'erro' }); return false; }
        try {
          await estado.api.inserir('afastamentos', {
            colaborador_id: c.id, tipo: tipo.value, inicio: inicio.value, fim: fim.value,
            feriado_ref: tipo.value === 'folga_extra' ? (feriado.value || null) : null, observacao: obs.value.trim(),
          });
          await carregarTudo();
          notificar(`${TIPOS_AFASTAMENTO[tipo.value]} adicionada. Escalas já publicadas não mudam; gere ou ajuste os dias afetados.`);
          depois();
          return true;
        } catch (e) { mostrarErro(e, 'Não foi possível adicionar'); return false; }
      },
    }],
  });
}
