// Editor da escala, usado na Escala do dia, no Padrão da escala e na Escala manual.
import { excecaoDaPessoa, feriasDoDia, folgasDoDia, horarioTurno, locais, mover, remover, reordenar, resumoExcecao, situacao } from '../regras.js';
import { ctx, estado } from '../store.js';
import { botao, botaoIcone, campo, confirmar, dialogo, escolherAcao, h, icone, limpar } from '../ui.js';

const PERIODOS = { manha: 'Manhã', tarde: 'Tarde / noite' };

/**
 * @param {object} op
 * @param {object} op.conteudo     estrutura da escala (ver regras.js)
 * @param {boolean} op.editavel
 * @param {'dia'|'padrao'|'manual'} op.modo   manual: sem regras de folga, com horários na tabela
 * @param {(c: object) => void} op.aoMudar
 */
export function criarEditor({ conteudo, editavel, modo = 'dia', aoMudar = () => {} }) {
  let atual = structuredClone(conteudo);
  const raiz = h('div', { class: 'pilha' });
  const manual = modo === 'manual';
  const ehDia = modo !== 'padrao'; // tem folgas e observações
  const comRegras = modo === 'dia';

  const mudar = (novo, redesenhar = true) => {
    atual = novo;
    aoMudar(structuredClone(atual));
    if (redesenhar) desenhar();
  };

  // ───── Ações sobre pessoas ─────
  const destinos = () => [
    ...atual.turnos.map((t) => ({ tipo: 'turno', id: t.id, nome: t.nome, dica: horarioTurno(t) !== t.nome ? horarioTurno(t) : PERIODOS[t.periodo] })),
    ...atual.grupos.map((g) => ({ tipo: 'grupo', id: g.id, nome: g.nome, dica: 'Bloco da escala' })),
    ...(ehDia ? [{ tipo: 'folga', id: 'folga', nome: 'Folgas', dica: 'Não trabalha neste dia' }] : []),
  ];

  const motivoFolga = (id) => {
    const c = estado.colaboradores.find((x) => x.id === id);
    return c && comRegras ? situacao(c, atual.data, ctx()).motivo : null;
  };

  async function moverPara(pessoa, origemId) {
    const opcoes = destinos().filter((d) => d.id !== origemId).map((d) => ({ valor: d, texto: d.nome, dica: d.dica, icone: d.tipo === 'folga' ? 'folga' : 'mover' }));
    const destino = await escolherAcao(`Mover ${pessoa.nome} para…`, opcoes, 'A pessoa sai do lugar atual e entra no escolhido.');
    if (destino) mudar(mover(atual, pessoa, destino, destino.tipo === 'folga' ? motivoFolga(pessoa.id) : undefined));
  }

  async function editarNota(turnoId, pessoa) {
    const turno = atual.turnos.find((t) => t.id === turnoId);
    const e = excecaoDaPessoa(pessoa);
    const [intIni = '', intFim = ''] = (e.intervalo.match(/\d{2}:\d{2}/g) || []);
    const [tIntIni = '', tIntFim = ''] = (String(turno.intervalo || '').match(/\d{1,2}:\d{2}/g) || []);
    const hora = (valor, rotulo) => h('input', { type: 'time', value: valor, 'aria-label': rotulo });
    const entrada = hora(e.entrada, 'Entrada');
    const saida = hora(e.saida, 'Saída');
    const ini = hora(intIni, 'Início do intervalo');
    const fim = hora(intFim, 'Fim do intervalo');
    const nota = h('input', { type: 'text', value: e.resto, maxlength: 60, placeholder: 'Ex.: cobre o caixa 3' });
    const doTurno = (v) => (v ? `No turno: ${v}` : 'O turno não define');
    const limparHorarios = h('button', { type: 'button', class: 'btn btn-pequeno', onclick: () => { [entrada, saida, ini, fim].forEach((x) => { x.value = ''; }); } }, 'Usar o horário do turno');
    const ok = await dialogo({
      titulo: `Horário de ${pessoa.nome}`,
      corpo: h('div', { class: 'pilha' },
        h('p', { class: 'dica' }, 'Preencha só o que for diferente do turno. Campo vazio = horário do turno. Sai assim nas colunas da impressão.'),
        h('div', { class: 'form-grade duas' },
          campo('Entrada', entrada, doTurno(turno.entrada)),
          campo('Saída', saida, doTurno(turno.saida)),
          campo('Início do intervalo', ini, doTurno(tIntIni)),
          campo('Fim do intervalo', fim, doTurno(tIntFim))),
        limparHorarios,
        campo('Observação (opcional)', nota, 'Aparece ao lado do nome, também na impressão.')),
      acoes: [{ texto: 'Cancelar', valor: false }, { texto: 'Salvar', tipo: 'primario', valor: true }],
    });
    if (!ok) return;
    const novo = structuredClone(atual);
    const p = novo.turnos.find((t) => t.id === turnoId).pessoas.find((x) => x.id === pessoa.id);
    const igual = (v, base) => !v || v === String(base || '').slice(0, 5);
    p.nota = nota.value.trim();
    p.entrada = igual(entrada.value, turno.entrada) ? '' : entrada.value;
    p.saida = igual(saida.value, turno.saida) ? '' : saida.value;
    const intervalo = ini.value && fim.value ? `${ini.value}/${fim.value}` : ini.value || fim.value;
    p.intervalo = !intervalo || (ini.value === tIntIni.padStart(5, '0') && fim.value === tIntFim.padStart(5, '0')) ? '' : intervalo;
    for (const k of ['entrada', 'saida', 'intervalo']) if (!p[k]) delete p[k];
    mudar(novo);
  }

  async function acoesPessoa(pessoa, local) {
    if (!editavel) return;
    const opcoes = [
      { valor: 'mover', texto: 'Mover para…', dica: 'Outro turno, bloco ou folga', icone: 'mover' },
      local.tipo === 'turno' && !manual ? { valor: 'nota', texto: 'Horário e observação', dica: 'Entrada, intervalo e saída diferentes do turno', icone: 'nota' } : null,
      ehDia && local.tipo !== 'folga' ? { valor: 'folga', texto: 'Marcar folga neste dia', dica: 'Vai para a lista de folgas', icone: 'folga' } : null,
      { valor: 'remover', texto: 'Tirar da escala', dica: 'A pessoa fica sem lugar neste dia', icone: 'lixo', perigo: true },
    ].filter(Boolean);
    const acao = await escolherAcao(pessoa.nome, opcoes, `Está em: ${local.nome}`);
    if (acao === 'mover') moverPara(pessoa, local.id);
    if (acao === 'nota') editarNota(local.id, pessoa);
    if (acao === 'folga') mudar(mover(atual, pessoa, { tipo: 'folga' }, motivoFolga(pessoa.id)));
    if (acao === 'remover') mudar(remover(atual, pessoa.id));
  }

  async function explicarFolga(f) {
    const opcoes = editavel ? [
      { valor: 'trabalhar', texto: 'Colocar para trabalhar', dica: 'Escolher turno ou bloco', icone: 'mover' },
      { valor: 'remover', texto: 'Tirar da lista de folgas', dica: 'Fica sem lugar neste dia', icone: 'lixo', perigo: true },
    ] : [];
    const corpo = h('div', { class: 'pilha' },
      h('div', { class: 'aviso aviso-info' }, icone('porque'), h('div', null, h('strong', null, 'Por que está de folga?'), f.motivo?.texto || 'Folga marcada nesta escala.')),
      f.motivo?.tipo === 'manual' ? null : h('p', { class: 'dica' }, 'Isto vem do cadastro da pessoa (Equipe). Para mudar a regra, edite a ficha dela.'));
    let escolha = null;
    await dialogo({
      titulo: f.nome, corpo,
      acoes: [
        { texto: 'Ver ficha', valor: 'ficha', antes: () => { escolha = 'ficha'; } },
        ...opcoes.map((o) => ({ texto: o.texto, tipo: o.valor === 'trabalhar' ? 'primario' : 'secundario', antes: () => { escolha = o.valor; } })),
      ],
    });
    if (escolha === 'ficha') location.hash = `#/equipe/${f.id}`;
    if (escolha === 'trabalhar') moverPara(f, 'folga');
    if (escolha === 'remover') mudar(remover(atual, f.id));
  }

  // ───── Escala manual: várias pessoas de uma vez e turnos editáveis ─────
  async function adicionarVarias(destino) {
    const onde = locais(atual);
    const normal = (s) => s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
    const lista = estado.colaboradores.filter((c) => c.ativo).map((c) => ({ c, lugar: (onde.get(c.id) || [])[0] || null }))
      .filter((x) => x.lugar?.id !== destino.id)
      .sort((a, b) => (a.lugar ? 1 : 0) - (b.lugar ? 1 : 0) || a.c.nome.localeCompare(b.c.nome, 'pt-BR'));
    const marcados = new Set();
    const busca = h('input', { type: 'search', placeholder: 'Buscar pelo nome', 'aria-label': 'Buscar pessoa' });
    const avulso = h('input', { type: 'text', maxlength: 80, placeholder: 'Ex.: Maria (outra loja)' });
    const ul = h('ul', { class: 'lista' });
    const desenharLista = () => {
      const achados = lista.filter((x) => normal(x.c.nome).includes(normal(busca.value.trim())));
      limpar(ul, achados.length ? achados.map(({ c, lugar }) => h('li', null, h('label', { class: 'item-lista item-marcavel' },
        h('input', { type: 'checkbox', checked: marcados.has(c.id), onchange: (e) => { if (e.target.checked) marcados.add(c.id); else marcados.delete(c.id); } }),
        h('span', { class: 'principal-item' }, h('span', { class: 'titulo-item' }, c.nome),
          h('span', { class: 'detalhe-item' }, lugar ? `Está em ${lugar.nome} (será movida)` : c.funcao || 'Fora da folha')))))
        : h('li', { class: 'vazio-bloco' }, 'Ninguém encontrado.'));
    };
    busca.addEventListener('input', desenharLista);
    desenharLista();
    const ok = await dialogo({
      titulo: `Adicionar em ${destino.nome}`, descricao: 'Marque uma ou mais pessoas.',
      corpo: h('div', { class: 'pilha' }, busca, campo('Ou digite um nome que não está no cadastro', avulso), ul),
      acoes: [{ texto: 'Cancelar', valor: false }, { texto: 'Adicionar', tipo: 'primario', valor: true }],
    });
    if (!ok) return;
    const novos = lista.filter((x) => marcados.has(x.c.id)).map(({ c }) => ({ id: c.id, nome: c.nome }));
    if (avulso.value.trim()) novos.push({ id: `avulso-${crypto.randomUUID()}`, nome: avulso.value.trim() });
    if (novos.length) mudar(novos.reduce((e, p) => mover(e, p, destino), atual));
  }

  async function editarTurno(t) {
    const i = t ? atual.turnos.findIndex((x) => x.id === t.id) : -1;
    const entrada = h('input', { type: 'time', value: t?.entrada || '08:00' });
    const saida = h('input', { type: 'time', value: t?.saida || '16:20' });
    const intervalo = h('input', { type: 'text', value: t?.intervalo || '', maxlength: 30, placeholder: 'Ex.: 12:00/13:00' });
    const nome = h('input', { type: 'text', value: t && t.nome !== horarioTurno(t) ? t.nome : '', maxlength: 40 });
    const periodo = h('select', null, Object.entries(PERIODOS).map(([k, v]) => h('option', { value: k, selected: k === (t?.periodo || 'manha') }, v)));
    const acao = await dialogo({
      titulo: t ? `Editar ${t.nome}` : 'Novo turno', descricao: 'Vale só nesta escala manual.',
      corpo: h('div', { class: 'form-grade duas' },
        campo('Entrada', entrada), campo('Saída', saida), campo('Intervalo', intervalo),
        campo('Período', periodo, 'Conta os caixas da manhã e da tarde na folha.'),
        campo('Nome (opcional)', nome, 'Vazio: mostra o horário.')),
      acoes: [
        t ? { texto: 'Excluir turno', tipo: 'perigo-suave', valor: 'excluir' } : null,
        i > 0 ? { texto: 'Subir', valor: 'subir' } : null,
        t && i < atual.turnos.length - 1 ? { texto: 'Descer', valor: 'descer' } : null,
        { texto: t ? 'Salvar turno' : 'Criar turno', tipo: 'primario', valor: 'salvar', antes: () => { if (entrada.value && saida.value) return true; entrada.focus(); return false; } },
      ].filter(Boolean),
    });
    if (!acao) return;
    const novo = structuredClone(atual);
    if (acao === 'excluir') {
      const n = novo.turnos[i].pessoas.length;
      if (n && !(await confirmar({ titulo: `Excluir ${t.nome}?`, texto: `${n} pessoa(s) ficam fora da folha.`, confirmar: 'Excluir', perigo: true }))) return;
      novo.turnos.splice(i, 1);
    } else if (acao === 'salvar') {
      const dados = { entrada: entrada.value, saida: saida.value, intervalo: intervalo.value.trim(), periodo: periodo.value };
      dados.nome = nome.value.trim() || horarioTurno(dados);
      if (t) Object.assign(novo.turnos[i], dados); else novo.turnos.push({ id: `manual-${crypto.randomUUID()}`, ...dados, pessoas: [] });
    } else {
      const [x] = novo.turnos.splice(i, 1);
      novo.turnos.splice(i + (acao === 'subir' ? -1 : 1), 0, x);
    }
    mudar(novo);
  }

  // Turno como planilha: cada célula é um campo; vazio = horário do turno.
  function blocoTurnoManual(t) {
    const local = { tipo: 'turno', id: t.id, nome: t.nome };
    const colunas = [['entrada', 'Entrada', t.entrada, 5], ['intervalo', 'Intervalo', t.intervalo, 30], ['saida', 'Saída', t.saida, 5], ['nota', 'Observação', '', 60]];
    const valorDe = (p, chave) => { const e = excecaoDaPessoa(p); return chave === 'nota' ? e.resto : e[chave]; };
    const gravar = (pessoaId, chave, valor) => {
      const novo = structuredClone(atual);
      const p = novo.turnos.find((x) => x.id === t.id).pessoas.find((x) => x.id === pessoaId);
      if (chave !== 'nota') {
        const e = excecaoDaPessoa(p); // horários que estavam escritos na observação viram campos
        Object.assign(p, { entrada: e.entrada, intervalo: e.intervalo, saida: e.saida, nota: e.resto });
      }
      p[chave] = valor.trim();
      for (const k of ['entrada', 'intervalo', 'saida']) if (!p[k]) delete p[k];
      mudar(novo, false);
    };
    const celula = (p, [chave, rotulo, doTurno, max]) => h('td', null, editavel
      ? h('input', { type: 'text', value: valorDe(p, chave), placeholder: doTurno || rotulo, maxlength: max, 'aria-label': `${rotulo} de ${p.nome}`, oninput: (ev) => gravar(p.id, chave, ev.target.value) })
      : valorDe(p, chave) || doTurno);
    return destinoSoltar(h('section', { class: 'cartao bloco-escala bloco-largo', 'aria-label': t.nome },
      h('header', { class: 'cartao-topo' },
        h('div', { style: { flex: '1' } }, h('h3', { class: 'horario' }, t.nome),
          h('span', { class: 'periodo' }, [t.nome !== horarioTurno(t) ? horarioTurno(t) : null, PERIODOS[t.periodo]].filter(Boolean).join(' · '))),
        h('span', { class: 'contagem', title: 'Pessoas neste turno' }, String(t.pessoas.length)),
        editavel ? botaoIcone('editar', `Editar turno ${t.nome}`, () => editarTurno(t), { class: 'pequeno' }) : null),
      h('div', { class: 'cartao-corpo compacto', style: { overflowX: 'auto' } }, h('table', { class: 'tabela-grupo tabela-manual' },
        h('thead', null, h('tr', null, h('th', null, 'Nome'), colunas.map(([, r]) => h('th', null, r)), editavel ? h('th', { class: 'sr' }, 'Ações') : null)),
        h('tbody', null, t.pessoas.length ? t.pessoas.map((p, i) => posicaoSoltar(h('tr', null,
          h('td', null, editavel ? chipPessoa(p, local, { semNota: true }) : p.nome),
          colunas.map((c) => celula(p, c)),
          editavel ? h('td', { class: 'acoes-linha' }, setas(local, p, i, t.pessoas.length), botaoIcone('lixo', `Tirar ${p.nome} de ${t.nome}`, () => mudar(remover(atual, p.id)), { class: 'pequeno' })) : null), local, i))
          : h('tr', null, h('td', { colspan: 6, class: 'vazio-bloco' }, 'Ninguém ainda.'))))),
      editavel ? botao('Adicionar pessoas', { icone: 'mais', class: 'adicionar btn-pequeno', aoClicar: () => adicionarVarias(local) }) : null), local);
  }

  // ───── Escolher pessoa para um lugar ─────
  async function adicionar(destino) {
    if (manual) { await adicionarVarias(destino); return; }
    const onde = locais(atual);
    const lista = estado.colaboradores.filter((c) => c.ativo).map((c) => {
      const s = comRegras ? situacao(c, atual.data, ctx()) : { disponivel: true, motivo: null };
      const lugar = (onde.get(c.id) || [])[0] || null;
      let status = 'Disponível';
      let ordem = 0;
      if (lugar) { status = `Já está em ${lugar.nome}`; ordem = 2; }
      if (!s.disponivel) { status = s.motivo.texto; ordem = lugar?.tipo === 'folga' ? 3 : 1; }
      return { c, s, lugar, status, ordem };
    }).filter((x) => !(x.lugar && x.lugar.id === destino.id))
      .sort((a, b) => a.ordem - b.ordem || a.c.nome.localeCompare(b.c.nome, 'pt-BR'));

    let escolhido = null;
    const busca = h('input', { type: 'search', placeholder: 'Buscar pelo nome', 'aria-label': 'Buscar pessoa' });
    const ul = h('ul', { class: 'lista' });
    const desenharLista = () => {
      const termo = busca.value.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
      const filtrados = lista.filter((x) => x.c.nome.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').includes(termo));
      limpar(ul, filtrados.length ? filtrados.map((x) => h('li', null, h('button', {
        type: 'button', class: 'item-lista',
        onclick: (ev) => { escolhido = x; ev.currentTarget.closest('dialog').querySelector('.dialogo-topo .btn-icone').click(); },
      },
      h('span', { class: 'avatar' }, iniciais(x.c.nome)),
      h('span', { class: 'principal-item' },
        h('span', { class: 'titulo-item' }, x.c.nome),
        h('span', { class: 'detalhe-item' }, x.status)),
      x.ordem === 0 ? h('span', { class: 'selo selo-ok' }, 'Livre') : !x.s.disponivel ? h('span', { class: 'selo selo-folga' }, 'Folga') : null)))
        : h('li', { class: 'vazio-bloco' }, estado.colaboradores.length ? 'Ninguém encontrado.' : 'Cadastre pessoas em Equipe.'));
    };
    busca.addEventListener('input', desenharLista);
    desenharLista();
    await dialogo({ titulo: `Adicionar em ${destino.nome}`, descricao: 'Pessoas livres aparecem primeiro. Quem já está em outro lugar será movido.', corpo: h('div', { class: 'pilha' }, busca, ul), acoes: [] });
    if (!escolhido) return;
    const { c, s, lugar } = escolhido;
    if (lugar && lugar.tipo !== 'folga' && !(await confirmar({ titulo: 'Mover pessoa?', texto: `${c.nome} está em ${lugar.nome}. Mover para ${destino.nome}?`, confirmar: 'Mover' }))) return;
    if (!s.disponivel && destino.tipo !== 'folga' && !(await confirmar({ titulo: 'Escalar no dia de folga?', texto: `${c.nome}: ${s.motivo.texto}. Escalar mesmo assim só neste dia?`, confirmar: 'Escalar' }))) return;
    mudar(mover(atual, { id: c.id, nome: c.nome }, destino, destino.tipo === 'folga' ? s.motivo || undefined : undefined));
  }

  // ───── Arrastar e soltar (atalho no computador; o menu faz o mesmo) ─────
  const arrastavel = (el, pessoa, origemId) => {
    if (!editavel) return el;
    el.draggable = true;
    el.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', JSON.stringify({ id: pessoa.id, nome: pessoa.nome, origemId }));
      e.dataTransfer.effectAllowed = 'move';
      el.classList.add('arrastando');
    });
    el.addEventListener('dragend', () => el.classList.remove('arrastando'));
    return el;
  };
  const destinoSoltar = (el, destino) => {
    if (!editavel) return el;
    el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('destino-ativo'); });
    el.addEventListener('dragleave', () => el.classList.remove('destino-ativo'));
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      el.classList.remove('destino-ativo');
      try {
        const p = JSON.parse(e.dataTransfer.getData('text/plain'));
        if (p.origemId === destino.id) return;
        mudar(mover(atual, p, destino, destino.tipo === 'folga' ? motivoFolga(p.id) : undefined));
      } catch { /* arrasto de outra origem */ }
    });
    return el;
  };

  // Soltar em cima de um nome: entra naquela posição (reordena se vier da mesma lista).
  const posicaoSoltar = (el, destino, indice) => {
    if (!editavel || destino.tipo === 'folga') return el;
    el.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); el.classList.add('soltar-aqui'); });
    el.addEventListener('dragleave', () => el.classList.remove('soltar-aqui'));
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.classList.remove('soltar-aqui');
      try {
        const p = JSON.parse(e.dataTransfer.getData('text/plain'));
        const base = p.origemId === destino.id ? atual : mover(atual, p, destino, undefined);
        mudar(reordenar(base, destino.id, p.id, indice));
      } catch { /* arrasto de outra origem */ }
    });
    return el;
  };

  const setas = (local, pessoa, i, total) => (editavel && total > 1 ? [
    botaoIcone('esquerda', `Subir ${pessoa.nome}`, () => mudar(reordenar(atual, local.id, pessoa.id, i - 1)), { class: 'pequeno seta-ordem', disabled: i === 0, style: { transform: 'rotate(90deg)' } }),
    botaoIcone('direita', `Descer ${pessoa.nome}`, () => mudar(reordenar(atual, local.id, pessoa.id, i + 1)), { class: 'pequeno seta-ordem', disabled: i === total - 1, style: { transform: 'rotate(90deg)' } }),
  ] : null);

  // ───── Desenho ─────
  const chipPessoa = (pessoa, local, extra = {}) => arrastavel(h(editavel || extra.clicavel ? 'button' : 'div', {
    type: editavel || extra.clicavel ? 'button' : undefined,
    class: ['pessoa', ...(extra.classe || [])],
    'aria-label': editavel ? `${pessoa.nome}, ${local.nome}. Abrir ações` : undefined,
    onclick: extra.aoClicar || (() => acoesPessoa(pessoa, local)),
  },
  h('span', { class: 'pessoa-nome' }, pessoa.nome, (() => { const n = extra.semNota ? '' : extra.nota || (local.tipo === 'turno' ? resumoExcecao(pessoa) : pessoa.nota); return n ? h('span', { class: 'pessoa-nota' }, n) : null; })()),
  editavel ? icone('mover') : extra.clicavel ? icone('porque') : null), pessoa, local.id);

  function blocoTurno(t) {
    const local = { tipo: 'turno', id: t.id, nome: t.nome };
    const lista = destinoSoltar(h('ul', { class: 'pessoas', 'aria-label': `Pessoas em ${t.nome}` },
      t.pessoas.length ? t.pessoas.map((p, i) => posicaoSoltar(h('li', { class: 'linha-pessoa' }, chipPessoa(p, local), setas(local, p, i, t.pessoas.length)), local, i)) : h('li',{ class: 'vazio-bloco' }, editavel ? 'Ninguém ainda.' : 'Ninguém escalado.')), local);
    return h('section', { class: 'cartao bloco-escala', 'aria-label': t.nome },
      h('header', { class: 'cartao-topo' },
        h('div', { style: { flex: '1' } },
          h('h3', { class: 'horario' }, t.nome),
          h('span', { class: 'periodo' }, [t.nome !== horarioTurno(t) ? horarioTurno(t) : null, PERIODOS[t.periodo]].filter(Boolean).join(' · '))),
        h('span', { class: 'contagem', title: 'Pessoas neste turno' }, String(t.pessoas.length))),
      lista,
      editavel ? botao('Adicionar pessoa', { icone: 'mais', class: 'adicionar btn-pequeno', aoClicar: () => adicionar(local) }) : null);
  }

  function blocoGrupo(g) {
    const local = { tipo: 'grupo', id: g.id, nome: g.nome };
    const tabela = h('table', { class: 'tabela-grupo' },
      h('thead', null, h('tr', null, h('th', null, 'Nome'), g.colunas.map((c) => h('th', null, c)), editavel ? h('th', { class: 'sr' }, 'Ações') : null)),
      h('tbody', null, g.linhas.length ? g.linhas.map((l, i) => posicaoSoltar(h('tr', null,
        h('td', null, editavel ? chipPessoa(l, local) : l.nome),
        g.colunas.map((col) => h('td', null, editavel
          ? h('input', {
            type: 'text', value: l.valores?.[col] || '', 'aria-label': `${col} de ${l.nome}`, placeholder: col, maxlength: 40,
            oninput: (e) => {
              const novo = structuredClone(atual);
              const linha = novo.grupos.find((x) => x.id === g.id).linhas.find((x) => x.id === l.id);
              linha.valores = { ...linha.valores, [col]: e.target.value };
              mudar(novo, false);
            },
          })
          : (l.valores?.[col] || '—'))),
        editavel ? h('td', { class: 'acoes-linha' }, setas(local, l, i, g.linhas.length), botaoIcone('lixo', `Tirar ${l.nome} de ${g.nome}`, () => mudar(remover(atual, l.id)), { class: 'pequeno' })) : null), local, i))
        : h('tr', null, h('td', { colspan: g.colunas.length + 2, class: 'vazio-bloco' }, 'Ninguém neste bloco.'))));
    return destinoSoltar(h('section', { class: 'cartao bloco-escala bloco-largo', 'aria-label': g.nome },
      h('header', { class: 'cartao-topo' }, h('h3', null, g.nome), h('span', { class: 'contagem' }, String(g.linhas.length))),
      h('div', { class: 'cartao-corpo compacto', style: { overflowX: 'auto' } }, tabela),
      editavel ? botao('Adicionar pessoa', { icone: 'mais', class: 'adicionar btn-pequeno', aoClicar: () => adicionar(local) }) : null), local);
  }

  function blocoFolgas() {
    const local = { tipo: 'folga', id: 'folga', nome: 'Folgas' };
    const folgas = folgasDoDia(atual);
    const ferias = feriasDoDia(atual);
    const lista = destinoSoltar(h('ul', { class: 'pessoas', 'aria-label': 'Pessoas de folga' },
      folgas.length ? folgas.map((f) => h('li', null, chipPessoa(f, local, {
        classe: ['pessoa-folga', `tipo-${f.motivo?.tipo || 'folga'}`], nota: manual ? '' : f.motivo?.texto, semNota: manual, clicavel: !manual, aoClicar: () => (manual ? acoesPessoa(f, local) : explicarFolga(f)),
      }))) : h('li', { class: 'vazio-bloco' }, 'Ninguém de folga.')), local);
    return h('section', { class: 'cartao bloco-escala bloco-largo', 'aria-label': 'Folgas e ausências' },
      h('header', { class: 'cartao-topo' },
        icone('folga'),
        h('h3', null, 'Folgas e ausências'),
        h('span', { class: 'contagem' }, String(folgas.length))),
      manual ? null : h('p', { class: 'dica', style: { padding: '8px 16px 0' } }, 'Toque em um nome para ver por que a pessoa está de folga.'),
      lista,
      ferias.length ? h('div', { class: 'linha-ferias' },
        h('strong', null, 'De férias '), h('small', null, '(não contam como folga nem saem na impressão)'),
        h('ul', { class: 'pessoas', 'aria-label': 'Pessoas de férias' }, ferias.map((f) => h('li', null, chipPessoa(f, local, {
          classe: ['pessoa-folga', 'tipo-ferias'], nota: f.motivo?.texto, clicavel: !manual, aoClicar: () => (manual ? acoesPessoa(f, local) : explicarFolga(f)),
        }))))) : null,
      editavel ? botao('Marcar folga', { icone: 'mais', class: 'adicionar btn-pequeno', aoClicar: () => adicionar(local) }) : null);
  }

  function blocoObservacoes() {
    if (!editavel) {
      return atual.observacoes ? h('section', { class: 'cartao bloco-largo' },
        h('header', { class: 'cartao-topo' }, icone('nota'), h('h3', null, 'Observações')),
        h('div', { class: 'cartao-corpo', style: { whiteSpace: 'pre-line' } }, atual.observacoes)) : null;
    }
    const area = h('textarea', {
      maxlength: 1000, placeholder: 'Ex.: inventário às 7h; reunião de equipe às 14h.',
      oninput: (e) => mudar({ ...atual, observacoes: e.target.value }, false),
    });
    area.value = atual.observacoes || '';
    return h('section', { class: 'cartao bloco-largo' },
      h('header', { class: 'cartao-topo' }, icone('nota'), h('h3', null, 'Observações')),
      h('div', { class: 'cartao-corpo' }, campo('Aparecem na impressão, abaixo dos turnos', area)));
  }

  function desenhar() {
    const semEstrutura = !atual.turnos.length && !atual.grupos.length;
    limpar(raiz,
      semEstrutura && !manual ? h('div', { class: 'aviso aviso-alerta' }, icone('alerta'), h('div', null,
        'Ainda não há turnos cadastrados. ', h('a', { href: '#/configurar/turnos' }, 'Cadastrar turnos'))) : null,
      h('div', { class: 'escala-grade' },
        atual.turnos.map(manual ? blocoTurnoManual : blocoTurno),
        manual && editavel ? h('div', { class: 'bloco-largo' }, botao('Novo turno', { icone: 'mais', aoClicar: () => editarTurno(null) })) : null,
        atual.grupos.filter((g) => g.pagina === 1).map(blocoGrupo),
        ehDia ? blocoFolgas() : null,
        atual.grupos.filter((g) => g.pagina !== 1).map(blocoGrupo),
        ehDia ? blocoObservacoes() : null));
  }

  desenhar();
  return {
    elemento: raiz,
    conteudo: () => structuredClone(atual),
    definir(novo, edit = editavel) { atual = structuredClone(novo); editavel = edit; desenhar(); },
  };
}

export const iniciais = (nome) => nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
