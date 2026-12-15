// Escala manual: monta a folha à mão (como uma planilha), salva e imprime para a data escolhida.
// Não usa regras de folga e não mexe na Escala do dia.
import { definirGuarda } from '../app.js';
import { dataPorExtenso, dataValida, gerarDia, hojeISO, somarDias } from '../regras.js';
import { ehEscalaManual, embrulhar, foraDaEscala, manualDoPadrao, manualEmBranco, naData, todosDeFolga } from '../manual.js';
import { ctx, estado, podeEditar } from '../store.js';
import {
  aviso, botao, botaoIcone, campo, comoFunciona, confirmar, dialogo, escolherAcao, h, icone, limpar, mostrarErro, notificar, vazio,
} from '../ui.js';
import { imprimirEscala } from './dialogo-impressao.js';
import { criarEditor } from './editor.js';

export async function tela(raiz, [idParam]) {
  const admin = podeEditar();
  let folhas = [];
  let atual = null;
  let editor = null;
  let pendente = false;
  let data = hojeISO();

  const topo = h('div', { class: 'pagina-topo' });
  const corpo = h('div', { class: 'pilha' });
  const areaFora = h('div');
  const estadoTexto = h('span', { class: 'estado-salvo' });
  const salvarBtn = botao('Salvar', { icone: 'ok', disabled: true, aoClicar: () => salvar() });
  const campoData = h('input', { type: 'date', value: data, 'aria-label': 'Data da impressão', onchange: (e) => mudarData(e.target.value) });
  const diaTexto = h('span', { class: 'texto-2 texto-p' });
  const barra = h('div', { class: 'barra-acoes barra-manual' },
    admin ? estadoTexto : null, admin ? salvarBtn : null,
    h('div', { class: 'manual-data' },
      botaoIcone('esquerda', 'Dia anterior', () => mudarData(somarDias(data, -1)), { class: 'pequeno' }),
      h('div', null, campoData, diaTexto),
      botaoIcone('direita', 'Próximo dia', () => mudarData(somarDias(data, 1)), { class: 'pequeno' })),
    botao('Imprimir', { tipo: 'primario', icone: 'imprimir', aoClicar: () => imprimirEscala(naData(editor.conteudo(), data, ctx()), { titulo: `Imprimir para ${dataPorExtenso(data)}` }) }));
  limpar(raiz, topo, corpo);

  function mudarData(nova) {
    if (dataValida(nova)) data = nova;
    campoData.value = data;
    diaTexto.textContent = dataPorExtenso(data).split(',')[0];
  }
  const marcarEstado = () => {
    salvarBtn.disabled = !pendente;
    limpar(estadoTexto, icone(pendente ? 'relogio' : 'ok'), h('span', null, pendente ? 'Alterações não salvas.' : 'Tudo salvo.'));
  };
  const aoMudar = () => { pendente = true; marcarEstado(); desenharFora(); };

  definirGuarda(Object.assign(async () => !pendente || confirmar({ titulo: 'Sair sem salvar a escala?', texto: 'As alterações desta escala manual serão perdidas.', confirmar: 'Sair sem salvar', perigo: true }),
    { pendente: () => pendente }));

  // ───── Banco ─────
  async function carregar() {
    limpar(corpo, h('p', { class: 'texto-2', role: 'status' }, 'Carregando…'));
    try {
      folhas = (await estado.api.listar('quadros')).filter(ehEscalaManual).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
    } catch (e) {
      limpar(topo, h('h1', null, 'Escala manual'));
      limpar(corpo, aviso('erro', 'Não foi possível carregar as escalas manuais. ',
        /could not find the table|does not exist/i.test(String(e.detalhe || '')) ? 'Rode o arquivo 006_quadros.sql no SQL Editor do Supabase: as escalas manuais ficam na mesma tabela dos Quadros.' : e.message));
      return;
    }
    abrir(folhas.find((f) => f.id === idParam) || folhas[0] || null);
  }

  function abrir(linha) {
    atual = linha;
    pendente = false;
    editor = linha ? criarEditor({ conteudo: linha.conteudo.escala, editavel: admin, modo: 'manual', aoMudar }) : null;
    history.replaceState(null, '', linha ? `#/manual/${linha.id}` : '#/manual');
    desenhar();
  }

  async function salvar() {
    if (!atual || !pendente) return true;
    salvarBtn.disabled = true;
    const enviado = editor.conteudo();
    try {
      const [servidor] = await estado.api.listar('quadros', { filtro: { id: atual.id } });
      if (servidor && servidor.atualizado_em !== atual.atualizado_em && !(await confirmar({
        titulo: 'Esta escala foi alterada por outra pessoa', texto: 'Se salvar, a versão da outra pessoa será substituída pela sua.', confirmar: 'Salvar a minha', perigo: true,
      }))) { marcarEstado(); return false; }
      atual = await estado.api.atualizar('quadros', atual.id, { conteudo: embrulhar(enviado) });
      folhas = folhas.map((f) => (f.id === atual.id ? atual : f));
      // Se algo foi digitado enquanto salvava, continua pendente.
      pendente = JSON.stringify(editor.conteudo()) !== JSON.stringify(enviado);
      marcarEstado();
      notificar('Escala manual salva.');
      return !pendente;
    } catch (e) {
      mostrarErro(e, 'Não foi possível salvar');
      marcarEstado();
      return false;
    }
  }

  async function seguirSemPerder() {
    if (!pendente) return true;
    const r = await dialogo({
      titulo: 'Há alterações não salvas', descricao: 'O que fazer com as alterações desta escala?',
      acoes: [{ texto: 'Voltar', valor: null }, { texto: 'Descartar', valor: 'descartar' }, { texto: 'Salvar', tipo: 'primario', valor: 'salvar' }],
    });
    return r === 'salvar' ? salvar() : r === 'descartar';
  }

  // Escala de um dia como ponto de partida: a salva ou, se não houver, a que seria gerada.
  async function escalaDoDia(dia) {
    const [linha] = await estado.api.listar('escalas', { filtro: { data: dia } });
    const base = linha?.rascunho || linha?.publicada || gerarDia(dia, ctx());
    return { ...structuredClone(base), data: '', feriado: null };
  }

  async function nova() {
    if (!(await seguirSemPerder())) return;
    let comecar = 'padrao';
    const nome = h('input', { type: 'text', maxlength: 80, placeholder: 'Ex.: RH — segunda', value: folhas.length ? '' : 'Escala manual' });
    const dia = h('input', { type: 'date', value: data });
    const campoDia = h('div', { hidden: true }, campo('Dia que será copiado', dia));
    const opcao = (valor, titulo, dica) => h('label', { class: 'cartao-opcao' },
      h('input', { type: 'radio', name: 'comecar-manual', checked: valor === comecar, onchange: () => { comecar = valor; campoDia.hidden = valor !== 'dia'; } }),
      h('span', null, h('strong', null, titulo), h('small', null, dica)));
    const ok = await dialogo({
      titulo: 'Nova escala manual',
      corpo: h('div', { class: 'pilha' },
        campo('Nome', nome, 'Só para achar depois. Não sai na impressão.'),
        h('div', { class: 'cartoes-opcao', style: { gridTemplateColumns: '1fr' }, role: 'radiogroup', 'aria-label': 'Como começar' },
          opcao('padrao', 'Começar pelo padrão', 'Todos nos seus turnos e horários, sem tirar ninguém por folga.'),
          opcao('dia', 'Copiar a escala de um dia', 'Traz turnos, pessoas e folgas daquele dia.'),
          opcao('branco', 'Em branco', 'Só os turnos. Você coloca as pessoas.')),
        campoDia),
      acoes: [{ texto: 'Cancelar', valor: false }, {
        texto: 'Criar', tipo: 'primario', valor: true,
        antes: () => {
          if (!nome.value.trim()) { notificar('Dê um nome à escala.', { tipo: 'erro' }); nome.focus(); return false; }
          if (comecar === 'dia' && !dataValida(dia.value)) { notificar('Escolha o dia que será copiado.', { tipo: 'erro' }); return false; }
          return true;
        },
      }],
    });
    if (!ok) return;
    try {
      const escala = comecar === 'dia' ? await escalaDoDia(dia.value) : comecar === 'padrao' ? manualDoPadrao(ctx()) : manualEmBranco(ctx());
      await inserir(nome.value.trim(), escala, 'Escala manual criada.');
    } catch (e) { mostrarErro(e, 'Não foi possível criar a escala manual'); }
  }

  async function inserir(nome, escala, msg) {
    const linha = await estado.api.inserir('quadros', { nome: nome.slice(0, 80), conteudo: embrulhar(escala) });
    folhas.push(linha);
    notificar(msg);
    abrir(linha);
  }

  async function menu() {
    const acao = await escolherAcao(atual.nome, [
      { valor: 'duplicar', texto: 'Duplicar', dica: 'Cria uma cópia para montar outro dia parecido', icone: 'copiar' },
      { valor: 'renomear', texto: 'Renomear', icone: 'editar' },
      { valor: 'excluir', texto: 'Excluir', dica: 'Não mexe na Escala do dia', icone: 'lixo', perigo: true },
    ]);
    try {
      if (acao === 'duplicar' && await seguirSemPerder()) await inserir(`${atual.nome.slice(0, 72)} (cópia)`, atual.conteudo.escala, 'Cópia criada.');
      if (acao === 'renomear') {
        const nome = h('input', { type: 'text', maxlength: 80, value: atual.nome });
        const ok = await dialogo({ titulo: 'Renomear', corpo: campo('Nome', nome), acoes: [{ texto: 'Cancelar', valor: false }, { texto: 'Renomear', tipo: 'primario', valor: true }] });
        if (!ok || !nome.value.trim()) return;
        const linha = await estado.api.atualizar('quadros', atual.id, { nome: nome.value.trim() });
        atual = { ...atual, nome: linha.nome, atualizado_em: linha.atualizado_em };
        folhas = folhas.map((f) => (f.id === atual.id ? atual : f));
        desenharTopo();
      }
      if (acao === 'excluir' && await confirmar({ titulo: `Excluir "${atual.nome}"?`, texto: 'Esta escala manual será apagada. As escalas dos dias não mudam.', confirmar: 'Excluir', perigo: true })) {
        await estado.api.excluir('quadros', atual.id);
        folhas = folhas.filter((f) => f.id !== atual.id);
        notificar('Escala manual excluída.');
        abrir(folhas[0] || null);
      }
    } catch (e) { mostrarErro(e, 'Não foi possível concluir'); }
  }

  // ───── Desenho ─────
  function desenharTopo() {
    const seletor = folhas.length > 1 ? h('select', {
      'aria-label': 'Escolher escala manual',
      onchange: async (e) => {
        const f = folhas.find((x) => x.id === e.target.value);
        if (await seguirSemPerder()) abrir(folhas.find((x) => x.id === f.id)); else e.target.value = atual.id;
      },
    }, folhas.map((f) => h('option', { value: f.id, selected: f.id === atual.id }, f.nome))) : null;
    limpar(topo,
      h('div', null, h('h1', null, 'Escala manual'), h('p', { class: 'subtitulo' }, atual ? atual.nome : 'Monte à mão e imprima para o dia que quiser.')),
      h('div', { class: 'pagina-acoes' }, seletor,
        admin && atual ? botaoIcone('menu', 'Opções desta escala', menu) : null,
        admin && atual ? botao('Nova', { icone: 'mais', aoClicar: nova }) : null));
  }

  function desenharFora() {
    const fora = admin ? foraDaEscala(editor.conteudo(), estado.colaboradores) : [];
    limpar(areaFora, fora.length ? aviso('info',
      h('div', null, h('strong', null, `Fora da folha (${fora.length}): `), fora.map((c) => c.nome).join(', '), '.'),
      h('div', null, botao('Colocar todos em Folgas', { icone: 'folga', class: 'btn-pequeno', aoClicar: () => { editor.definir(todosDeFolga(editor.conteudo(), fora)); aoMudar(); } }))) : null);
  }

  function desenhar() {
    desenharTopo();
    if (!atual) {
      limpar(corpo, h('section', { class: 'cartao' }, vazio({
        icone: 'editar', titulo: 'Nenhuma escala manual ainda',
        texto: admin ? 'Para quando a escala vem pronta (ex.: do RH) e não segue as regras. Você monta como numa planilha, com os nomes e horários já cadastrados, e imprime na folha de sempre.' : 'Quando o responsável montar uma, ela aparece aqui.',
        acao: admin ? botao('Criar a primeira', { tipo: 'primario', icone: 'mais', aoClicar: nova }) : null,
      })));
      return;
    }
    mudarData(data);
    marcarEstado();
    limpar(corpo,
      admin ? comoFunciona('manual', 'Como usar a escala manual',
        h('ol', null,
          h('li', null, 'Coloque as pessoas nos turnos e digite os horários direto na tabela. Campo vazio usa o horário do turno (em cinza).'),
          h('li', null, 'Quem sobrar aparece em "Fora da folha". Um botão coloca todos em Folgas.'),
          h('li', null, 'Salve. Depois é só trocar a data embaixo e imprimir, quantas vezes quiser.')),
        h('p', null, 'Nada aqui segue as regras de folga, e nada muda na Escala do dia. De uma impressão para outra só mudam a data e o feriado: no domingo, confira os horários.')) : null,
      areaFora, editor.elemento, barra);
    desenharFora();
  }

  await carregar();
}
