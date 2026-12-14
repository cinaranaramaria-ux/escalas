// Escala do dia: ver, gerar, ajustar, publicar e imprimir.
import { definirGuarda } from '../app.js';
import { MODELOS, TAMANHOS, imprimir, modeloSalvo, salvarModelo, salvarTamanho, tamanhoSalvo } from '../impressao.js';
import { avisos, conteudoVazio, copiarDia, copiarDiaExato, dataBR, dataPorExtenso, dataValida, diaSemana, gerarDia, hojeISO, primeirosPassos, somarDias } from '../regras.js';
import { ctx, estado, podeEditar } from '../store.js';
import { adiar, aviso, botao, botaoIcone, comoFunciona, confirmar, dialogo, h, icone, limpar, mostrarErro, notificar, selo, vazio } from '../ui.js';
import { criarEditor } from './editor.js';

const CHAVE_BACKUP = (data) => `escalas.backup.${data}`;
const CHAVE_COPIA = 'escalas.copia';
const CHAVE_MODO_COLAR = 'escalas.copia.modo';
const DIAS_CURTOS = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'];
const diaCurto = (iso) => `${DIAS_CURTOS[diaSemana(iso)]} ${dataBR(iso)}`;
function lerCopia() {
  try {
    const c = JSON.parse(localStorage.getItem(CHAVE_COPIA) || 'null');
    return c && dataValida(c.data) && Array.isArray(c.conteudo?.turnos) ? c : null;
  } catch { return null; }
}
const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const dataHora = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export async function tela(raiz, [param]) {
  const data = dataValida(param) ? param : hojeISO();
  const admin = podeEditar();
  let linha = null;
  let editor = null;
  let pendente = false;
  let salvando = null;
  let estadoSalvo = '';

  const topo = h('div', { class: 'pagina-topo' });
  const corpo = h('div', { class: 'pilha' });
  const barra = h('div', { class: 'barra-acoes', hidden: true });
  const areaAvisos = h('div', { class: 'pilha' });
  limpar(raiz, topo, corpo);

  // ───── Cabeçalho com navegação de datas ─────
  const irPara = (d) => { location.hash = `#/dia/${d}`; };
  const seletorData = h('input', { type: 'date', value: data, 'aria-label': 'Escolher data', onchange: (e) => dataValida(e.target.value) && irPara(e.target.value) });
  const situacao = h('div', { class: 'situacao-dia' });
  const acoesCopia = h('div', { class: 'linha acoes-copia' });
  limpar(topo,
    h('div', { class: 'seletor-data' },
      botaoIcone('esquerda', 'Dia anterior', () => irPara(somarDias(data, -1))),
      h('div', { class: 'data-texto' }, h('h1', null, dataPorExtenso(data)), situacao),
      botaoIcone('direita', 'Próximo dia', () => irPara(somarDias(data, 1)))),
    h('div', { class: 'pagina-acoes' },
      acoesCopia,
      data !== hojeISO() ? botao('Hoje', { tipo: 'secundario', class: 'btn-pequeno', aoClicar: () => irPara(hojeISO()) }) : null,
      seletorData));

  function desenharSituacao() {
    const feriado = estado.feriados.find((f) => f.data === data);
    const itens = [];
    if (linha?.rascunho && admin) itens.push(selo('Rascunho — ainda não publicado', 'alerta'));
    else if (linha?.publicada) itens.push(selo('Publicada', 'ok'));
    else itens.push(selo('Sem escala', 'neutro'));
    if (linha?.publicada && linha.publicada_em) itens.push(h('span', { class: 'texto-2 texto-p' }, `publicada em ${dataHora(linha.publicada_em)}`));
    if (feriado) itens.push(selo(`Feriado: ${feriado.nome}`, 'info'));
    limpar(situacao, itens);
  }

  // ───── Salvamento automático do rascunho ─────
  const atualizarEstadoSalvo = (texto, tipo = 'info') => {
    estadoSalvo = texto;
    const el = barra.querySelector('.estado-salvo');
    if (el) limpar(el, icone(tipo === 'erro' ? 'alerta' : tipo === 'ok' ? 'ok' : 'relogio'), h('span', null, texto));
  };

  async function salvarAgora() {
    if (salvando) await salvando;
    if (!pendente || !editor) return true;
    const conteudo = editor.conteudo();
    pendente = false;
    atualizarEstadoSalvo('Salvando…');
    salvando = (async () => {
      try {
        linha = await estado.api.rpc('salvar_rascunho', { p_data: data, p_conteudo: conteudo, p_versao: linha?.versao || 0 });
        localStorage.removeItem(CHAVE_BACKUP(data));
        atualizarEstadoSalvo(`Rascunho salvo às ${hora(linha.atualizado_em || new Date())} · ainda não publicado`, 'ok');
        desenharSituacao();
        return true;
      } catch (e) {
        localStorage.setItem(CHAVE_BACKUP(data), JSON.stringify({ salvo_em: new Date().toISOString(), conteudo }));
        // Resolve depois que este salvamento terminar (evita esperar por si mesmo).
        if (e.codigo === 'conflito') { setTimeout(() => resolverConflito(conteudo)); return false; }
        pendente = true;
        atualizarEstadoSalvo(e.codigo === 'rede' ? 'Sem conexão. Suas alterações estão guardadas neste aparelho.' : `Não foi possível salvar: ${e.message}`, 'erro');
        barra.querySelector('.tentar')?.removeAttribute('hidden');
        return false;
      } finally {
        salvando = null;
      }
    })();
    return salvando;
  }
  const salvarDepois = adiar(salvarAgora, 1200);

  async function resolverConflito(meu) {
    const atualServidor = (await estado.api.listar('escalas', { filtro: { data } }))[0] || null;
    const escolha = await dialogo({
      titulo: 'Este dia foi alterado por outra pessoa',
      descricao: `Enquanto você editava, alguém salvou ${atualServidor ? `às ${hora(atualServidor.atualizado_em)}` : 'e depois apagou o rascunho'}. Escolha qual versão continua.`,
      corpo: aviso('info', 'Suas alterações também ficaram guardadas neste aparelho, por segurança.'),
      acoes: [
        { texto: 'Ver a versão da outra pessoa', valor: 'deles' },
        { texto: 'Manter a minha', tipo: 'primario', valor: 'minha' },
      ],
    });
    linha = atualServidor;
    if (escolha === 'minha') {
      editor?.definir(meu);
      pendente = true;
      return salvarAgora();
    }
    pendente = false;
    desenhar();
  }

  definirGuarda(Object.assign(async () => {
    salvarDepois.cancelar();
    if (await salvarAgora()) return true;
    return confirmar({ titulo: 'Sair sem salvar no servidor?', texto: 'As alterações ficaram guardadas só neste aparelho. Você poderá recuperá-las ao voltar a este dia.', confirmar: 'Sair mesmo assim' });
  }, { pendente: () => pendente || !!salvando }));

  // ───── Ações ─────
  async function criarRascunho(conteudo, mensagem) {
    abrirEditor(conteudo);
    pendente = true;
    if (await salvarAgora()) notificar(mensagem);
  }

  async function publicar() {
    salvarDepois.cancelar();
    if (salvando) await salvando;
    const conteudo = editor.conteudo();
    const bloqueios = avisos(conteudo, ctx()).filter((a) => a.bloqueia);
    if (bloqueios.length) return notificar('Resolva os avisos em vermelho antes de publicar.', { tipo: 'erro' });
    const botaoPub = barra.querySelector('.publicar');
    botaoPub.disabled = true;
    try {
      linha = await estado.api.rpc('publicar_escala', { p_data: data, p_conteudo: conteudo, p_versao: linha?.versao || 0 });
      pendente = false;
      localStorage.removeItem(CHAVE_BACKUP(data));
      estado.temEscalaPublicada = true;
      notificar('Escala publicada. Ela já pode ser impressa e é a que a equipe vê.', { acao: { texto: 'Imprimir', fn: abrirImpressao } });
      desenhar();
    } catch (e) {
      if (e.codigo === 'conflito') return resolverConflito(conteudo);
      mostrarErro(e, 'Não foi possível publicar');
    } finally {
      botaoPub.disabled = false;
    }
  }

  async function descartar() {
    const temPublicada = !!linha?.publicada;
    const ok = await confirmar({
      titulo: temPublicada ? 'Descartar alterações?' : 'Excluir rascunho?',
      texto: temPublicada ? 'A escala volta a ser a versão publicada. As alterações do rascunho serão perdidas.' : 'O dia ficará sem escala. Você poderá gerar de novo.',
      confirmar: temPublicada ? 'Descartar' : 'Excluir', perigo: true,
    });
    if (!ok) return;
    salvarDepois.cancelar();
    pendente = false;
    if (salvando) await salvando;
    try {
      if (linha) await estado.api.rpc('descartar_rascunho', { p_data: data, p_versao: linha.versao });
      localStorage.removeItem(CHAVE_BACKUP(data));
      await carregar();
    } catch (e) {
      if (e.codigo === 'conflito') return resolverConflito(editor.conteudo());
      mostrarErro(e, 'Não foi possível descartar');
    }
  }

  async function abrirImpressao() {
    if (!linha?.publicada) return;
    if (linha.rascunho) {
      notificar('Há alterações não publicadas. Será impressa a versão publicada.', { tipo: 'info' });
    }
    let tamanho = tamanhoSalvo();
    let modelo = modeloSalvo();
    const modelos = h('div', { class: 'cartoes-opcao duas', role: 'radiogroup', 'aria-label': 'Modelo da folha' },
      Object.entries(MODELOS).map(([k, m]) => h('label', { class: 'cartao-opcao' },
        h('input', { type: 'radio', name: 'modelo', value: k, checked: k === modelo, onchange: () => { modelo = k; } }),
        h('span', null, h('span', { class: `miniatura miniatura-${k}`, 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
          h('strong', null, m.nome), h('small', null, m.dica)))));
    const opcoes = h('div', { class: 'cartoes-opcao', role: 'radiogroup', 'aria-label': 'Tamanho da impressão' },
      Object.entries(TAMANHOS).map(([k, t]) => h('label', { class: 'cartao-opcao' },
        h('input', { type: 'radio', name: 'tamanho', value: k, checked: k === tamanho, onchange: () => { tamanho = k; } }),
        h('span', null, h('strong', null, t.nome), h('small', null, t.dica)))));
    const ok = await dialogo({
      titulo: 'Imprimir escala', descricao: 'Folha A4. No celular, escolha "Salvar como PDF" para compartilhar. A escolha fica lembrada neste aparelho.',
      corpo: h('div', { class: 'pilha' }, h('h3', null, 'Modelo'), modelos, h('h3', null, 'Tamanho'), opcoes),
      acoes: [{ texto: 'Cancelar', valor: false }, { texto: 'Imprimir', tipo: 'primario', icone: 'imprimir', valor: true }],
    });
    if (!ok) return;
    salvarTamanho(tamanho);
    salvarModelo(modelo);
    const cores = new Map(estado.colaboradores.filter((c) => c.cor).map((c) => [c.id, c.cor]));
    imprimir(linha.publicada, tamanho, { modelo, cores });
  }

  // ───── Copiar e colar entre dias ─────
  const conteudoMostrado = () => (editor ? editor.conteudo() : null);

  function copiar() {
    const conteudo = conteudoMostrado();
    if (!conteudo) return;
    localStorage.setItem(CHAVE_COPIA, JSON.stringify({ data, conteudo, copiado_em: new Date().toISOString() }));
    notificar(`Escala de ${diaCurto(data)} copiada. Abra outro dia e toque em "Colar".`);
    desenharCopia();
  }

  async function colar() {
    const copia = lerCopia();
    if (!copia) return;
    const ajustada = copiarDia(copia.conteudo, data, ctx());
    const fora = ajustada.fora;
    const existe = !!(linha?.rascunho || linha?.publicada);
    let modo = localStorage.getItem(CHAVE_MODO_COLAR) === 'ajustar' ? 'ajustar' : 'exata';
    if (fora.length || existe) {
      const opcao = (valor, titulo, dica) => h('label', { class: 'cartao-opcao' },
        h('input', { type: 'radio', name: 'modo-colar', checked: valor === modo, onchange: () => { modo = valor; } }),
        h('span', null, h('strong', null, titulo), h('small', null, dica)));
      const ok = await dialogo({
        titulo: `Colar a escala de ${diaCurto(copia.data)}`,
        descricao: existe
          ? (linha.publicada ? 'A escala deste dia vira um rascunho com a cópia. A versão publicada continua valendo até você publicar de novo.' : 'O rascunho deste dia será trocado pela cópia.')
          : null,
        corpo: h('div', { class: 'pilha' },
          fora.length ? aviso('info', h('div', null,
            h('strong', null, `${fora.length === 1 ? '1 pessoa da cópia folga' : `${fora.length} pessoas da cópia folgam`} neste dia pela regra: `),
            fora.map((f) => f.nome).join(', '), '.')) : null,
          h('div', { class: 'cartoes-opcao', style: { gridTemplateColumns: '1fr' }, role: 'radiogroup', 'aria-label': 'Como colar' },
            opcao('exata', 'Cópia exata', fora.length ? 'Tudo igual, inclusive quem folgaria neste dia: essas pessoas trabalham como exceção.' : 'Tudo igual ao dia copiado.'),
            opcao('ajustar', 'Ajustar às folgas deste dia', 'Quem folga neste dia pela regra sai do turno e vai para "Folgas".'))),
        acoes: [{ texto: 'Cancelar', valor: false }, { texto: 'Colar', tipo: 'primario', icone: 'colar', valor: true }],
      });
      if (!ok) return;
      localStorage.setItem(CHAVE_MODO_COLAR, modo);
    }
    salvarDepois.cancelar();
    if (salvando) await salvando;
    const exata = modo === 'exata';
    const conteudo = exata ? copiarDiaExato(copia.conteudo, data, ctx()) : ajustada.conteudo;
    await criarRascunho(conteudo, `Escala de ${diaCurto(copia.data)} colada${exata ? ' (cópia exata)' : ''} como rascunho. Confira e publique.`);
    if (!exata && fora.length) {
      corpo.prepend(aviso('alerta', h('div', null,
        h('strong', null, 'Não entraram porque não trabalham neste dia (estão em "Folgas"):'),
        h('ul', { class: 'lista-simples' }, fora.map((f) => h('li', null, h('strong', null, f.nome), ` — ${f.motivo?.texto || 'folga'}`))))));
    }
  }

  function desenharCopia() {
    const copia = lerCopia();
    const pode = admin && !!editor;
    limpar(acoesCopia,
      pode ? botao('Copiar', { tipo: 'secundario', icone: 'copiar', class: 'btn-pequeno', title: 'Copiar a escala deste dia para colar em outro', aoClicar: copiar }) : null,
      admin && copia && copia.data !== data ? botao(`Colar ${diaCurto(copia.data)}`, { tipo: 'secundario', icone: 'colar', class: 'btn-pequeno', title: 'Colar aqui a escala copiada', aoClicar: colar }) : null);
  }

  // ───── Desenho ─────
  function abrirEditor(conteudo) {
    editor = criarEditor({
      conteudo, editavel: true, modo: 'dia',
      aoMudar: (novo) => {
        pendente = true;
        atualizarEstadoSalvo('Alterações ainda não salvas…');
        desenharAvisos(novo);
        salvarDepois();
      },
    });
    limpar(corpo, cartaoPassos(), areaAvisos, editor.elemento, barra);
    desenharAvisos(conteudo);
    desenharBarraEdicao();
    desenharSituacao();
    desenharCopia();
  }

  function desenharAvisos(conteudo) {
    const lista = avisos(conteudo, ctx());
    limpar(areaAvisos, lista.map((a) => aviso(a.bloqueia ? 'erro' : a.tipo === 'sem_lugar' ? 'info' : 'alerta', a.texto)));
    const pub = barra.querySelector('.publicar');
    if (pub) {
      const bloqueia = lista.some((a) => a.bloqueia);
      pub.disabled = bloqueia;
      pub.title = bloqueia ? 'Resolva os avisos em vermelho para publicar' : '';
    }
  }

  function desenharBarraEdicao() {
    barra.hidden = false;
    limpar(barra,
      h('div', { class: 'estado-salvo', 'aria-live': 'polite' }),
      botao('Tentar de novo', { class: 'tentar btn-pequeno', hidden: true, aoClicar: (e) => { e.currentTarget.hidden = true; pendente = true; salvarAgora(); } }),
      botao(linha?.publicada ? 'Descartar alterações' : 'Excluir rascunho', { tipo: 'fantasma', aoClicar: descartar }),
      botao('Publicar', { tipo: 'primario', icone: 'ok', class: 'publicar', aoClicar: publicar }));
    atualizarEstadoSalvo(estadoSalvo || (linha?.rascunho ? `Rascunho salvo às ${hora(linha.atualizado_em)} · ainda não publicado` : 'Editando. As mudanças são salvas automaticamente.'));
  }

  function desenharPublicada() {
    editor = criarEditor({ conteudo: linha.publicada, editavel: false, modo: 'dia' });
    barra.hidden = false;
    limpar(barra,
      h('div', { class: 'estado-salvo' }, icone('ok'), h('span', null, 'Esta é a versão oficial do dia.')),
      admin ? botao('Editar', { icone: 'editar', aoClicar: () => criarRascunho(linha.publicada, 'Rascunho criado. A versão publicada continua valendo até você publicar de novo.') }) : null,
      botao('Imprimir', { tipo: 'primario', icone: 'imprimir', aoClicar: abrirImpressao }));
    limpar(corpo, editor.elemento, barra);
    desenharCopia();
  }

  function cartaoPassos() {
    if (!admin || localStorage.getItem('escalas.passos.ocultar') === '1') return null;
    const passos = primeirosPassos(estado);
    const feitos = passos.filter((p) => p.feito).length;
    if (feitos === passos.length) return null;
    const ocultar = () => {
      localStorage.setItem('escalas.passos.ocultar', '1');
      cartao.remove();
      notificar('Primeiros passos ocultos. Para ver de novo, abra Ajuda → Rever orientações.', { tipo: 'info' });
    };
    const cartao = h('section', { class: 'cartao' },
      h('header', { class: 'cartao-topo' },
        h('h2', null, 'Primeiros passos'),
        h('span', { class: 'contagem' }, `${feitos} de ${passos.length}`),
        botaoIcone('fechar', 'Não mostrar mais os primeiros passos', ocultar, { class: 'pequeno' })),
      h('div', { class: 'cartao-corpo pilha' },
        h('div', { class: 'barra-progresso', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': passos.length, 'aria-valuenow': feitos },
          h('div', { style: { width: `${(feitos / passos.length) * 100}%` } })),
        h('ol', { class: 'passos' }, passos.map((p, i) => h('li', null, h('a', { class: ['passo', p.feito && 'feito'], href: p.rota },
          h('span', { class: 'marcador', 'aria-hidden': 'true' }, p.feito ? '✓' : String(i + 1)),
          h('span', null, h('span', { class: 'titulo-passo' }, p.titulo), h('small', null, p.texto)),
          h('span', { class: 'sr' }, p.feito ? '(concluído)' : '(pendente)'),
          icone('direita'))))),
        h('div', { class: 'linha', style: { justifyContent: 'flex-end' } },
          botao('Não mostrar mais', { tipo: 'fantasma', class: 'btn-pequeno', aoClicar: ocultar }))));
    return cartao;
  }

  function desenharVazio() {
    barra.hidden = true;
    editor = null;
    desenharCopia();
    const copia = lerCopia();
    if (!admin) {
      limpar(corpo, vazio({ icone: 'relogio', titulo: 'Escala ainda não publicada', texto: 'Quando o responsável publicar a escala deste dia, ela aparece aqui.' }));
      return;
    }
    const temPadrao = primeirosPassos(estado).find((p) => p.id === 'padrao').feito;
    limpar(corpo,
      cartaoPassos(),
      comoFunciona('dia', 'Como funciona a escala do dia',
        h('ol', null,
          h('li', null, h('strong', null, 'Gerar: '), 'o sistema copia o padrão da escala e tira quem está de folga, férias ou afastado.'),
          h('li', null, h('strong', null, 'Ajustar: '), 'toque em um nome para mover, marcar folga ou anotar algo. No computador, também dá para arrastar.'),
          h('li', null, h('strong', null, 'Copiar e colar: '), 'em um dia pronto, toque em "Copiar"; depois abra outro dia e toque em "Colar". Escolha cópia exata ou ajustar às folgas do novo dia.'),
          h('li', null, h('strong', null, 'Publicar: '), 'só a versão publicada vale e pode ser impressa. Antes disso é um rascunho, salvo sozinho.')),
        h('div', { class: 'exemplo' }, h('strong', null, 'Exemplo'), 'Ana tem folga às terças. Ao gerar uma terça, ela não entra no turno das 08:00: aparece em "Folgas", com o motivo.')),
      h('section', { class: 'cartao' }, vazio({
        icone: 'gerar',
        titulo: 'Ainda não há escala para este dia',
        texto: temPadrao ? 'Gere a partir do padrão: o sistema já aplica as folgas de cada pessoa. Depois você ajusta o que precisar.'
          : 'Dica: monte primeiro o padrão da escala (Configurar → Padrão) para gerar os dias automaticamente.',
        acao: h('div', { class: 'linha', style: { justifyContent: 'center' } },
          botao('Gerar a partir do padrão', { tipo: 'primario', icone: 'gerar', aoClicar: () => criarRascunho(gerarDia(data, ctx()), 'Escala gerada como rascunho. Confira e publique.') }),
          copia ? botao(`Colar ${diaCurto(copia.data)}`, { icone: 'colar', aoClicar: colar }) : null,
          botao('Começar em branco', { aoClicar: () => criarRascunho(conteudoVazio(data, ctx()), 'Rascunho em branco criado.') })),
      })));
  }

  function oferecerBackup() {
    let backup = null;
    try { backup = JSON.parse(localStorage.getItem(CHAVE_BACKUP(data)) || 'null'); } catch { backup = null; }
    if (!backup || !admin) return;
    const servidorMaisNovo = linha && new Date(linha.atualizado_em) > new Date(backup.salvo_em);
    if (servidorMaisNovo && !linha.rascunho) { localStorage.removeItem(CHAVE_BACKUP(data)); return; }
    const caixa = aviso('alerta',
      `Há alterações deste dia guardadas neste aparelho (${dataHora(backup.salvo_em)}) que não chegaram ao servidor.`,
      h('div', { class: 'linha' },
        botao('Recuperar alterações', { tipo: 'primario', class: 'btn-pequeno', aoClicar: () => { caixa.remove(); if (!editor || !linha?.rascunho) abrirEditor(backup.conteudo); else editor.definir(backup.conteudo); pendente = true; salvarAgora(); } }),
        botao('Descartar', { class: 'btn-pequeno', aoClicar: () => { localStorage.removeItem(CHAVE_BACKUP(data)); caixa.remove(); } })));
    corpo.prepend(caixa);
  }

  function desenhar() {
    estadoSalvo = '';
    desenharSituacao();
    if (admin && linha?.rascunho) abrirEditor(linha.rascunho);
    else if (linha?.publicada) desenharPublicada();
    else desenharVazio();
    oferecerBackup();
  }

  async function carregar() {
    limpar(corpo, h('p', { class: 'texto-2', role: 'status' }, 'Carregando escala…'));
    try {
      linha = (await estado.api.listar('escalas', { filtro: { data } }))[0] || null;
      desenhar();
    } catch (e) {
      limpar(corpo, aviso('erro', 'Não foi possível carregar a escala deste dia. ', e.message,
        h('div', null, botao('Tentar de novo', { class: 'btn-pequeno', aoClicar: carregar }))));
    }
  }
  await carregar();
}
