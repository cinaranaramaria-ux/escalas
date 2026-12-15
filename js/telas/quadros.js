// Quadros: tabelas livres (ex.: folgas da semana e domingos por turma), montadas à mão.
// Não mexem nas escalas nem nas regras de folga.
import { definirGuarda } from '../app.js';
import { COLUNAS_QUADRO, TAMANHOS, imprimirQuadro, opcoesQuadroSalvas, salvarOpcoesQuadro } from '../impressao.js';
import { hojeISO } from '../regras.js';
import { ehEscalaManual } from '../manual.js';
import { limparQuadro, moverNoQuadro, novoId, quadroDasTurmas, quadroVazio, semBloco } from '../quadro.js';
import { ctx, estado, podeEditar } from '../store.js';
import { aviso, botao, botaoIcone, campo, comoFunciona, confirmar, dialogo, escolherAcao, h, icone, limpar, mostrarErro, notificar, vazio } from '../ui.js';
import { iniciais } from './editor.js';

const SEM_BLOCO = '__sem';
const semAcento = (s) => s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');

export async function tela(raiz, [idParam]) {
  const admin = podeEditar();
  let quadros = [];
  let atual = null;        // linha do banco
  let conteudo = null;     // em edição
  let pendente = false;
  let busca = '';

  const nomeDe = new Map(estado.colaboradores.map((c) => [c.id, c.nome]));
  const topo = h('div', { class: 'pagina-topo' });
  const corpo = h('div', { class: 'pilha' });
  const estadoTexto = h('span', { class: 'estado-salvo' });
  const salvarBtn = botao('Salvar quadro', { tipo: 'primario', icone: 'ok', disabled: true, aoClicar: () => salvar() });
  const barra = h('div', { class: 'barra-acoes' }, estadoTexto, salvarBtn);
  limpar(raiz, topo, corpo);

  const marcarEstado = () => {
    salvarBtn.disabled = !pendente;
    limpar(estadoTexto, icone(pendente ? 'relogio' : 'ok'), h('span', null, pendente ? 'Alterações não salvas.' : 'Tudo salvo.'));
  };
  const mudar = (novo) => { conteudo = novo; pendente = true; marcarEstado(); desenharQuadro(); };

  definirGuarda(Object.assign(async () => !pendente || confirmar({ titulo: 'Sair sem salvar o quadro?', texto: 'As alterações deste quadro serão perdidas.', confirmar: 'Sair sem salvar', perigo: true }),
    { pendente: () => pendente }));

  // ───── Banco ─────
  async function carregar() {
    limpar(corpo, h('p', { class: 'texto-2', role: 'status' }, 'Carregando quadros…'));
    try {
      quadros = (await estado.api.listar('quadros')).filter((q) => !ehEscalaManual(q)).sort((a, b) => (a.ordem - b.ordem) || a.nome.localeCompare(b.nome, 'pt-BR'));
    } catch (e) {
      limpar(topo, h('h1', null, 'Quadros'));
      limpar(corpo, aviso('erro', 'Não foi possível carregar os quadros. ',
        /quadros|404|relation|schema/i.test(e.message || '') ? 'Peça ao responsável para rodar a migração 006_quadros.sql no Supabase.' : e.message));
      return;
    }
    abrir(quadros.find((q) => q.id === idParam) || quadros[0] || null);
  }

  function abrir(linha) {
    atual = linha;
    conteudo = linha ? limparQuadro(linha.conteudo, estado.colaboradores) : null;
    pendente = false;
    if (linha && location.hash !== `#/quadros/${linha.id}`) history.replaceState(null, '', `#/quadros/${linha.id}`);
    desenharTopo();
    desenharQuadro();
  }

  async function salvar() {
    if (!atual || !pendente) return true;
    salvarBtn.disabled = true;
    try {
      const [servidor] = await estado.api.listar('quadros', { filtro: { id: atual.id } });
      if (servidor && servidor.atualizado_em !== atual.atualizado_em && !(await confirmar({
        titulo: 'Este quadro foi alterado por outra pessoa',
        texto: 'Se salvar, a versão da outra pessoa será substituída pela sua.', confirmar: 'Salvar a minha', perigo: true,
      }))) { salvarBtn.disabled = false; return false; }
      atual = await estado.api.atualizar('quadros', atual.id, { conteudo });
      quadros = quadros.map((q) => (q.id === atual.id ? atual : q));
      pendente = false;
      marcarEstado();
      notificar('Quadro salvo.');
      return true;
    } catch (e) {
      mostrarErro(e, 'Não foi possível salvar o quadro');
      salvarBtn.disabled = false;
      return false;
    }
  }

  async function seguirSemPerder() {
    if (!pendente) return true;
    return confirmar({ titulo: 'Há alterações não salvas', texto: 'Salvar antes de trocar de quadro?', confirmar: 'Salvar', cancelar: 'Descartar' })
      .then((ok) => (ok ? salvar() : true));
  }

  async function novoQuadro() {
    if (!(await seguirSemPerder())) return;
    const nome = h('input', { type: 'text', maxlength: 80, required: true, value: quadros.length ? '' : 'Folgas da semana e domingos', placeholder: 'Ex.: Folgas da semana e domingos' });
    let comoComecar = 'turmas';
    const opcao = (valor, titulo, dica) => h('label', { class: 'cartao-opcao' },
      h('input', { type: 'radio', name: 'comecar', checked: valor === comoComecar, onchange: () => { comoComecar = valor; } }),
      h('span', null, h('strong', null, titulo), h('small', null, dica)));
    const ok = await dialogo({
      titulo: 'Novo quadro',
      corpo: h('div', { class: 'pilha' },
        campo('Nome do quadro', nome),
        h('div', { class: 'cartoes-opcao', style: { gridTemplateColumns: '1fr' }, role: 'radiogroup', 'aria-label': 'Como começar' },
          opcao('turmas', 'Começar pelas turmas', 'Um bloco por turma e domingo de folga, já com as pessoas. Depois é só ajustar.'),
          opcao('branco', 'Em branco', 'Você cria os blocos e coloca as pessoas.'))),
      acoes: [{ texto: 'Cancelar', valor: false }, {
        texto: 'Criar', tipo: 'primario', valor: true,
        antes: () => { if (!nome.value.trim()) { nome.focus(); notificar('Dê um nome ao quadro.', { tipo: 'erro' }); return false; } return true; },
      }],
    });
    if (!ok) return;
    try {
      const inicial = comoComecar === 'turmas' ? quadroDasTurmas(ctx(), hojeISO()) : quadroVazio();
      const linha = await estado.api.inserir('quadros', { nome: nome.value.trim(), conteudo: inicial, ordem: quadros.length + 1 });
      quadros.push(linha);
      notificar(comoComecar === 'turmas' && !inicial.blocos.length ? 'Quadro criado. Nenhuma pessoa está em turma: crie os blocos.' : 'Quadro criado.');
      abrir(linha);
    } catch (e) { mostrarErro(e, 'Não foi possível criar o quadro'); }
  }

  async function menuQuadro() {
    const acao = await escolherAcao(atual.nome, [
      { valor: 'renomear', texto: 'Renomear', icone: 'editar' },
      { valor: 'duplicar', texto: 'Duplicar', dica: 'Cria uma cópia para testar outra arrumação', icone: 'copiar' },
      { valor: 'excluir', texto: 'Excluir quadro', dica: 'Não mexe nas escalas nem nas regras', icone: 'lixo', perigo: true },
    ]);
    if (acao === 'renomear') {
      const nome = h('input', { type: 'text', maxlength: 80, value: atual.nome });
      if (!(await dialogo({ titulo: 'Renomear quadro', corpo: campo('Nome do quadro', nome), acoes: [{ texto: 'Cancelar', valor: false }, { texto: 'Salvar', tipo: 'primario', valor: true }] })) || !nome.value.trim()) return;
      try {
        const linha = await estado.api.atualizar('quadros', atual.id, { nome: nome.value.trim() });
        atual = { ...atual, nome: linha.nome, atualizado_em: linha.atualizado_em };
        quadros = quadros.map((q) => (q.id === atual.id ? { ...q, nome: linha.nome } : q));
        desenharTopo();
      } catch (e) { mostrarErro(e, 'Não foi possível renomear'); }
    }
    if (acao === 'duplicar') {
      if (!(await seguirSemPerder())) return;
      try {
        const linha = await estado.api.inserir('quadros', { nome: `${atual.nome} (cópia)`.slice(0, 80), conteudo, ordem: quadros.length + 1 });
        quadros.push(linha);
        notificar('Cópia criada.');
        abrir(linha);
      } catch (e) { mostrarErro(e, 'Não foi possível duplicar'); }
    }
    if (acao === 'excluir') {
      if (!(await confirmar({ titulo: `Excluir "${atual.nome}"?`, texto: 'O quadro será apagado. As escalas e as regras de folga não mudam.', confirmar: 'Excluir', perigo: true }))) return;
      try {
        await estado.api.excluir('quadros', atual.id);
        quadros = quadros.filter((q) => q.id !== atual.id);
        pendente = false;
        notificar('Quadro excluído.');
        abrir(quadros[0] || null);
      } catch (e) { mostrarErro(e, 'Não foi possível excluir'); }
    }
  }

  // ───── Impressão ─────
  async function abrirImpressao() {
    const op = opcoesQuadroSalvas();
    const grupo = (nome, rotulo, itens, chave) => h('div', { class: 'cartoes-opcao', role: 'radiogroup', 'aria-label': rotulo },
      Object.entries(itens).map(([k, t]) => h('label', { class: 'cartao-opcao' },
        h('input', { type: 'radio', name: nome, value: k, checked: String(op[chave]) === k, onchange: () => { op[chave] = chave === 'colunas' ? Number(k) : k; } }),
        h('span', null, h('strong', null, t.nome || t), t.dica ? h('small', null, t.dica) : null))));
    const ok = await dialogo({
      titulo: 'Imprimir quadro',
      descricao: `Folha A4${pendente ? ', como está na tela (inclusive o que ainda não foi salvo)' : ''}. No celular, escolha "Salvar como PDF" para compartilhar.`,
      corpo: h('div', { class: 'pilha' },
        h('h3', null, 'Blocos por linha'), grupo('q-colunas', 'Blocos por linha', COLUNAS_QUADRO, 'colunas'),
        h('h3', null, 'Tamanho'), grupo('q-tamanho', 'Tamanho da impressão', TAMANHOS, 'tamanho')),
      acoes: [{ texto: 'Cancelar', valor: false }, { texto: 'Imprimir', tipo: 'primario', icone: 'imprimir', valor: true }],
    });
    if (!ok) return;
    salvarOpcoesQuadro(op);
    imprimirQuadro(atual.nome, conteudo, nomeDe, op);
  }

  // ───── Blocos ─────
  async function editarBloco(bloco) {
    const titulo = h('input', { type: 'text', maxlength: 60, value: bloco?.titulo || '', placeholder: 'Ex.: M2' });
    const detalhe = h('input', { type: 'text', maxlength: 80, value: bloco?.detalhe || '', placeholder: 'Ex.: Quarta e sexta · domingo 27/12' });
    const acoes = [{ texto: 'Cancelar', valor: null }];
    if (bloco) acoes.push({ texto: 'Excluir bloco', tipo: 'perigo', valor: 'excluir' });
    acoes.push({ texto: bloco ? 'Salvar' : 'Criar bloco', tipo: 'primario', valor: 'ok' });
    const r = await dialogo({ titulo: bloco ? 'Editar bloco' : 'Novo bloco', corpo: h('div', { class: 'pilha' }, campo('Título', titulo), campo('Detalhe (opcional)', detalhe, 'Ex.: dias de folga e domingo.')), acoes });
    if (r === 'excluir') {
      if (bloco.pessoas.length && !(await confirmar({ titulo: `Excluir o bloco "${bloco.titulo || 'sem título'}"?`, texto: `${bloco.pessoas.length} pessoa(s) voltam para "Sem bloco".`, confirmar: 'Excluir', perigo: true }))) return;
      mudar({ blocos: conteudo.blocos.filter((b) => b.id !== bloco.id) });
      return;
    }
    if (r !== 'ok') return;
    const dados = { titulo: titulo.value.trim(), detalhe: detalhe.value.trim() };
    if (bloco) mudar({ blocos: conteudo.blocos.map((b) => (b.id === bloco.id ? { ...b, ...dados } : b)) });
    else mudar({ blocos: [...conteudo.blocos, { id: novoId(), ...dados, pessoas: [] }] });
  }

  async function menuBloco(b, i) {
    const n = conteudo.blocos.length;
    const acao = await escolherAcao(b.titulo || 'Bloco', [
      { valor: 'editar', texto: 'Editar título e detalhe', icone: 'editar' },
      i > 0 ? { valor: 'antes', texto: 'Mover o bloco para antes', icone: 'esquerda' } : null,
      i < n - 1 ? { valor: 'depois', texto: 'Mover o bloco para depois', icone: 'direita' } : null,
      { valor: 'excluir', texto: 'Excluir bloco', dica: b.pessoas.length ? 'As pessoas voltam para "Sem bloco"' : '', icone: 'lixo', perigo: true },
    ].filter(Boolean));
    if (acao === 'editar') editarBloco(b);
    if (acao === 'antes') moverBloco(i, -1);
    if (acao === 'depois') moverBloco(i, 1);
    if (acao === 'excluir') {
      if (b.pessoas.length && !(await confirmar({ titulo: `Excluir o bloco "${b.titulo || 'sem título'}"?`, texto: `${b.pessoas.length} pessoa(s) voltam para "Sem bloco".`, confirmar: 'Excluir', perigo: true }))) return;
      mudar({ blocos: conteudo.blocos.filter((x) => x.id !== b.id) });
    }
  }

  const moverBloco = (i, delta) => {
    const blocos = [...conteudo.blocos];
    const [b] = blocos.splice(i, 1);
    blocos.splice(i + delta, 0, b);
    mudar({ blocos });
  };

  async function acoesPessoa(id, blocoId) {
    if (!admin) return;
    const bloco = conteudo.blocos.find((b) => b.id === blocoId);
    const i = bloco ? bloco.pessoas.indexOf(id) : -1;
    const destinos = conteudo.blocos.filter((b) => b.id !== blocoId)
      .map((b) => ({ valor: b.id, texto: b.titulo || 'Bloco sem título', dica: b.detalhe, icone: 'mover' }));
    const opcoes = [
      ...destinos,
      bloco && i > 0 ? { valor: 'subir', texto: 'Subir uma posição', icone: 'esquerda' } : null,
      bloco && i < bloco.pessoas.length - 1 ? { valor: 'descer', texto: 'Descer uma posição', icone: 'direita' } : null,
      bloco ? { valor: SEM_BLOCO, texto: 'Tirar do bloco', dica: 'Volta para "Sem bloco"', icone: 'lixo', perigo: true } : null,
    ].filter(Boolean);
    if (!opcoes.length) { notificar('Crie um bloco primeiro.', { tipo: 'info' }); return; }
    const escolha = await escolherAcao(nomeDe.get(id) || 'Pessoa', opcoes, bloco ? `Está em: ${bloco.titulo || 'bloco sem título'}. Toque em outro bloco para mover.` : 'Escolha o bloco.');
    if (!escolha) return;
    if (escolha === 'subir') mudar(moverNoQuadro(conteudo, id, blocoId, i - 1));
    else if (escolha === 'descer') mudar(moverNoQuadro(conteudo, id, blocoId, i + 1));
    else mudar(moverNoQuadro(conteudo, id, escolha === SEM_BLOCO ? null : escolha));
  }

  async function adicionarPessoas(bloco) {
    const livres = semBloco(conteudo, estado.colaboradores);
    const outros = estado.colaboradores.filter((c) => c.ativo && !livres.includes(c) && !bloco.pessoas.includes(c.id));
    const marcados = new Set();
    const filtro = h('input', { type: 'search', placeholder: 'Buscar pelo nome', 'aria-label': 'Buscar pessoa' });
    const ul = h('ul', { class: 'lista' });
    const ondeEsta = (id) => conteudo.blocos.find((b) => b.pessoas.includes(id));
    const desenharLista = () => {
      const t = semAcento(filtro.value.trim());
      const itens = [...livres, ...outros].filter((c) => semAcento(c.nome).includes(t));
      limpar(ul, itens.length ? itens.map((c) => {
        const cb = h('input', { type: 'checkbox', checked: marcados.has(c.id), onchange: (e) => { if (e.target.checked) marcados.add(c.id); else marcados.delete(c.id); } });
        const onde = ondeEsta(c.id);
        return h('li', null, h('label', { class: 'item-lista item-marcavel' }, cb,
          h('span', { class: 'avatar' }, iniciais(c.nome)),
          h('span', { class: 'principal-item' }, h('span', { class: 'titulo-item' }, c.nome),
            h('span', { class: 'detalhe-item' }, onde ? `Está em ${onde.titulo || 'outro bloco'} (será movida)` : 'Sem bloco'))));
      }) : h('li', { class: 'vazio-bloco' }, 'Ninguém encontrado.'));
    };
    filtro.addEventListener('input', desenharLista);
    desenharLista();
    const ok = await dialogo({
      titulo: `Adicionar em ${bloco.titulo || 'bloco'}`, descricao: 'Marque uma ou mais pessoas. Quem está sem bloco aparece primeiro.',
      corpo: h('div', { class: 'pilha' }, filtro, ul),
      acoes: [{ texto: 'Cancelar', valor: false }, { texto: 'Adicionar', tipo: 'primario', valor: true }],
    });
    if (!ok || !marcados.size) return;
    let novo = conteudo;
    for (const id of [...estado.colaboradores].filter((c) => marcados.has(c.id)).map((c) => c.id)) novo = moverNoQuadro(novo, id, bloco.id);
    mudar(novo);
  }

  // ───── Arrastar (computador) ─────
  const arrastavel = (el, id) => {
    if (!admin) return el;
    el.draggable = true;
    el.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; el.classList.add('arrastando'); });
    el.addEventListener('dragend', () => el.classList.remove('arrastando'));
    return el;
  };
  const soltar = (el, blocoId, indice, classe = 'destino-ativo') => {
    if (!admin) return el;
    el.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); el.classList.add(classe); });
    el.addEventListener('dragleave', () => el.classList.remove(classe));
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.classList.remove(classe);
      const id = e.dataTransfer.getData('text/plain');
      if (nomeDe.has(id)) mudar(moverNoQuadro(conteudo, id, blocoId, indice));
    });
    return el;
  };

  const chip = (id, blocoId) => arrastavel(h(admin ? 'button' : 'div', {
    type: admin ? 'button' : undefined, class: 'pessoa',
    'aria-label': admin ? `${nomeDe.get(id)}. Mover` : undefined,
    onclick: admin ? () => acoesPessoa(id, blocoId) : undefined,
  }, h('span', { class: 'pessoa-nome' }, nomeDe.get(id)), admin ? icone('mover') : null), id);

  function cartaoBloco(b, i) {
    const lista = h('ul', { class: 'pessoas quadro-pessoas', 'aria-label': `Pessoas em ${b.titulo || 'bloco'}` },
      b.pessoas.length ? b.pessoas.map((id, j) => soltar(h('li', null, chip(id, b.id)), b.id, j, 'soltar-aqui'))
        : h('li', { class: 'vazio-bloco' }, admin ? 'Arraste ou toque em "Adicionar".' : 'Ninguém.'));
    return soltar(h('section', { class: 'cartao bloco-escala quadro-bloco', 'aria-label': b.titulo || 'Bloco' },
      h('header', { class: 'cartao-topo' },
        h('div', { style: { flex: '1', minWidth: '0' } },
          h('h3', null, b.titulo || 'Sem título'),
          b.detalhe ? h('span', { class: 'periodo' }, b.detalhe) : null),
        h('span', { class: 'contagem' }, String(b.pessoas.length)),
        admin ? botaoIcone('menu', `Opções do bloco ${b.titulo}`, () => menuBloco(b, i), { class: 'pequeno' }) : null),
      lista,
      admin ? botao('Adicionar', { icone: 'mais', class: 'adicionar btn-pequeno', aoClicar: () => adicionarPessoas(b) }) : null), b.id);
  }

  function cartaoSemBloco() {
    const todos = semBloco(conteudo, estado.colaboradores);
    const filtro = h('input', { type: 'search', value: busca, placeholder: 'Buscar', 'aria-label': 'Buscar pessoa sem bloco' });
    const ul = h('ul', { class: 'pessoas quadro-pessoas' });
    const desenharSem = () => {
      const t = semAcento(busca);
      const itens = todos.filter((c) => semAcento(c.nome).includes(t));
      limpar(ul, itens.length ? itens.map((c) => h('li', null, chip(c.id, null)))
        : h('li', { class: 'vazio-bloco' }, todos.length ? 'Ninguém encontrado.' : 'Todos estão em algum bloco.'));
    };
    filtro.addEventListener('input', () => { busca = filtro.value; desenharSem(); });
    desenharSem();
    return soltar(h('section', { class: 'cartao bloco-escala quadro-bloco quadro-sem', 'aria-label': 'Sem bloco' },
      h('header', { class: 'cartao-topo' }, h('h3', { style: { flex: '1' } }, 'Sem bloco'), h('span', { class: 'contagem' }, String(todos.length))),
      todos.length > 8 ? h('div', { style: { padding: '8px 8px 0' } }, filtro) : null,
      ul), null);
  }

  // ───── Desenho ─────
  function desenharTopo() {
    const seletor = quadros.length > 1 ? h('select', {
      'aria-label': 'Escolher quadro',
      onchange: async (e) => {
        const alvo = quadros.find((q) => q.id === e.target.value);
        if (await seguirSemPerder()) abrir(alvo); else e.target.value = atual.id;
      },
    }, quadros.map((q) => h('option', { value: q.id, selected: q.id === atual?.id }, q.nome))) : null;
    limpar(topo,
      h('div', null, h('h1', null, atual?.nome || 'Quadros'), h('p', { class: 'texto-2 texto-p' }, 'Tabela livre: monte blocos e arraste as pessoas. Não muda as escalas.')),
      h('div', { class: 'pagina-acoes' },
        seletor,
        admin && atual ? botaoIcone('menu', 'Opções do quadro', menuQuadro) : null,
        atual ? botao('Imprimir', { icone: 'imprimir', class: 'btn-pequeno', aoClicar: abrirImpressao }) : null,
        admin ? botao('Novo quadro', { icone: 'mais', class: 'btn-pequeno', aoClicar: novoQuadro }) : null));
  }

  function desenharQuadro() {
    if (!atual) {
      limpar(corpo, h('section', { class: 'cartao' }, vazio({
        icone: 'equipe', titulo: 'Nenhum quadro ainda',
        texto: admin ? 'Um quadro é uma tabela livre, como a folha de folgas da semana e domingos por turma. Você cria blocos e arrasta as pessoas entre eles.'
          : 'Quando o responsável criar um quadro, ele aparece aqui.',
        acao: admin ? botao('Criar o primeiro quadro', { tipo: 'primario', icone: 'mais', aoClicar: novoQuadro }) : null,
      })));
      return;
    }
    limpar(corpo,
      admin ? comoFunciona('quadros', 'Como usar o quadro',
        h('ul', null,
          h('li', null, 'No celular: toque em um nome e escolha o bloco. No computador: arraste o nome para outro bloco ou para cima de outro nome.'),
          h('li', null, 'O menu (☰) de cada bloco muda o título e o detalhe, a posição do bloco ou exclui o bloco.'),
          h('li', null, 'Toque em "Salvar quadro" no fim. O quadro é só para organizar: não muda escalas nem regras de folga.'))) : null,
      h('div', { class: 'escala-grade quadro-grade' },
        conteudo.blocos.map(cartaoBloco),
        admin ? h('button', { type: 'button', class: 'cartao quadro-novo-bloco', onclick: () => editarBloco(null) }, icone('mais'), h('span', null, 'Novo bloco')) : null),
      admin ? cartaoSemBloco() : null,
      admin ? barra : null);
    marcarEstado();
  }

  await carregar();
}
