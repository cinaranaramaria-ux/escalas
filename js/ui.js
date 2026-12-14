// Utilitários de interface. Tudo cria elementos de verdade (sem innerHTML com dados).

const BOOLEANOS = new Set(['disabled', 'checked', 'hidden', 'selected', 'required', 'readOnly', 'open', 'multiple', 'autofocus']);
const PROPRIEDADES = new Set(['value', 'htmlFor', 'tabIndex', 'type', 'name', 'id', 'min', 'max', 'step', 'placeholder', 'title']);

export function h(tag, props, ...filhos) {
  const el = document.createElement(tag);
  if (props) aplicar(el, props);
  anexar(el, filhos);
  return el;
}

function aplicar(el, props) {
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false && !BOOLEANOS.has(k)) continue;
    if (k === 'class') el.className = Array.isArray(v) ? v.filter(Boolean).join(' ') : v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (BOOLEANOS.has(k) || PROPRIEDADES.has(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
}

function anexar(el, filhos) {
  for (const f of filhos.flat(Infinity)) {
    if (f === null || f === undefined || f === false) continue;
    el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
}

export const limpar = (el, ...filhos) => { el.replaceChildren(); anexar(el, filhos); return el; };

// ───────────── Ícones (traço 2px, 24×24) ─────────────
const ICONES = {
  dia: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 15l2 2 4-4',
  calendario: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01',
  equipe: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  configurar: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
  ajuda: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01',
  esquerda: 'M15 18l-6-6 6-6',
  direita: 'M9 18l6-6-6-6',
  mais: 'M12 5v14M5 12h14',
  imprimir: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z',
  ok: 'M20 6L9 17l-5-5',
  alerta: 'M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01',
  fechar: 'M18 6L6 18M6 6l12 12',
  lixo: 'M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6',
  editar: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  sair: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  busca: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35',
  folga: 'M17 18a5 5 0 0 0-10 0M12 2v7M4.2 10.2l1.4 1.4M1 18h2M21 18h2M18.4 11.6l1.4-1.4M23 22H1M8 6l4-4 4 4',
  gerar: 'M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9zM5 2l.6 1.4L7 4l-1.4.6L5 6l-.6-1.4L3 4l1.4-.6z',
  mover: 'M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20',
  nota: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8',
  usuario: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  relogio: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  porque: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01',
  voltar: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
  menu: 'M3 12h18M3 6h18M3 18h18',
  copiar: 'M9 9h11v11H9zM5 15H4V4h11v1',
  quadro: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  colar: 'M9 4h6v3H9zM16 5h2a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h2',
};

export function icone(nome, rotulo) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icone');
  if (rotulo) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', rotulo); } else svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', ICONES[nome] || ICONES.info);
  svg.append(path);
  return svg;
}

// ───────────── Botões e campos ─────────────
export function botao(texto, { tipo = 'secundario', icone: ic, aoClicar, class: classe, ...resto } = {}) {
  return h('button', { type: 'button', onclick: aoClicar, ...resto, class: ['btn', `btn-${tipo}`, classe] },
    ic ? icone(ic) : null, texto ? h('span', null, texto) : null);
}

export function botaoIcone(nomeIcone, rotulo, aoClicar, { class: classe, ...extra } = {}) {
  return h('button', { type: 'button', 'aria-label': rotulo, title: rotulo, onclick: aoClicar, ...extra, class: ['btn-icone', classe] },
    icone(nomeIcone));
}

let contadorCampo = 0;
/** Campo com rótulo e dica. `controle` é o input/select já criado. */
export function campo(rotulo, controle, dica) {
  const id = controle.id || `campo-${++contadorCampo}`;
  controle.id = id;
  const idDica = dica ? `${id}-dica` : null;
  if (idDica) controle.setAttribute('aria-describedby', idDica);
  return h('div', { class: 'campo' },
    h('label', { htmlFor: id }, rotulo),
    controle,
    dica ? h('p', { class: 'dica', id: idDica }, dica) : null);
}

export function seletorDias(selecionados, aoMudar, { max } = {}) {
  const nomes = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
  const completos = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const atual = new Set(selecionados);
  const grupo = h('div', { class: 'dias-semana', role: 'group' });
  const desenhar = () => limpar(grupo, nomes.map((n, i) => h('button', {
    type: 'button', class: 'dia-semana', 'aria-pressed': String(atual.has(i)), 'aria-label': completos[i], title: completos[i],
    onclick: () => {
      if (atual.has(i)) atual.delete(i);
      else {
        if (max && atual.size >= max) atual.delete([...atual][0]);
        atual.add(i);
      }
      desenhar();
      aoMudar([...atual].sort((a, b) => a - b));
    },
  }, n)));
  desenhar();
  return grupo;
}

// ───────────── Avisos, estados vazios, ajuda ─────────────
export function aviso(tipo, ...conteudo) {
  const icones = { erro: 'alerta', alerta: 'alerta', ok: 'ok', info: 'info' };
  return h('div', { class: `aviso aviso-${tipo}`, role: tipo === 'erro' ? 'alert' : null },
    icone(icones[tipo] || 'info'), h('div', null, ...conteudo));
}

export function vazio({ icone: ic = 'info', titulo, texto, acao }) {
  return h('div', { class: 'vazio' },
    h('div', { class: 'vazio-icone' }, icone(ic)),
    h('h3', null, titulo),
    texto ? h('p', null, texto) : null,
    acao || null);
}

/** Caixa "Como funciona" recolhível, aberta na primeira visita a cada tela. */
export function comoFunciona(chave, titulo, ...conteudo) {
  const det = h('details', { class: 'como-funciona', open: localStorage.getItem(`escalas.ajuda.${chave}`) === 'aberta' },
    h('summary', null, icone('ajuda'), h('span', null, titulo)),
    h('div', { class: 'como-funciona-corpo' }, ...conteudo));
  // Começa recolhida; lembra se o usuário preferir deixar aberta.
  det.addEventListener('toggle', () => localStorage.setItem(`escalas.ajuda.${chave}`, det.open ? 'aberta' : 'fechada'));
  return det;
}

export function selo(texto, tipo = 'neutro') {
  return h('span', { class: `selo selo-${tipo}` }, texto);
}

// ───────────── Notificações ─────────────
export function notificar(texto, { tipo = 'ok', acao, duracao = 4500 } = {}) {
  const area = document.getElementById('notificacoes');
  const item = h('div', { class: `toast toast-${tipo}`, role: tipo === 'erro' ? 'alert' : 'status' },
    icone(tipo === 'erro' ? 'alerta' : tipo === 'ok' ? 'ok' : 'info'),
    h('span', null, texto),
    acao ? h('button', { type: 'button', class: 'toast-acao', onclick: () => { acao.fn(); item.remove(); } }, acao.texto) : null,
    h('button', { type: 'button', class: 'toast-fechar', 'aria-label': 'Fechar aviso', onclick: () => item.remove() }, icone('fechar')));
  area.append(item);
  if (duracao) setTimeout(() => item.remove(), tipo === 'erro' ? duracao * 2 : duracao);
}

// ───────────── Diálogos ─────────────
/**
 * Abre um diálogo modal. Resolve com o `valor` da ação clicada, ou null se fechado.
 * acoes: [{texto, tipo, valor, icone, antes: async () => boolean (false mantém aberto)}]
 */
export function dialogo({ titulo, descricao, corpo, acoes = [{ texto: 'Fechar', valor: null }], classe }) {
  return new Promise((resolver) => {
    const idTitulo = `dlg-${++contadorCampo}`;
    const dlg = h('dialog', { class: ['dialogo', classe], 'aria-labelledby': idTitulo });
    const fechar = (valor) => { dlg.close(); dlg.remove(); resolver(valor); };
    const botoes = acoes.map((a) => botao(a.texto, {
      tipo: a.tipo || 'secundario', icone: a.icone,
      aoClicar: async (ev) => {
        if (a.antes) {
          const b = ev.currentTarget;
          b.disabled = true;
          try { if ((await a.antes()) === false) return; } finally { b.disabled = false; }
        }
        fechar(a.valor);
      },
    }));
    dlg.append(...[
      h('header', { class: 'dialogo-topo' },
        h('h2', { id: idTitulo }, titulo),
        botaoIcone('fechar', 'Fechar', () => fechar(null))),
      h('div', { class: 'dialogo-corpo' }, descricao ? h('p', { class: 'dialogo-descricao' }, descricao) : null, corpo || null),
      botoes.length ? h('footer', { class: 'dialogo-acoes' }, botoes) : null].filter(Boolean));
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); fechar(null); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) fechar(null); });
    document.body.append(dlg);
    dlg.showModal();
    const foco = dlg.querySelector('.dialogo-corpo input, .dialogo-corpo select, .dialogo-corpo textarea');
    (foco || botoes.at(-1))?.focus();
  });
}

export async function confirmar({ titulo, texto, confirmar = 'Confirmar', cancelar = 'Cancelar', perigo = false }) {
  return (await dialogo({
    titulo, descricao: texto,
    acoes: [{ texto: cancelar, valor: false }, { texto: confirmar, tipo: perigo ? 'perigo' : 'primario', valor: true }],
  })) === true;
}

/** Lista de opções (menu de ações). Resolve com o valor escolhido. */
export function escolherAcao(titulo, opcoes, descricao) {
  return new Promise((resolver) => {
    let escolhido = null;
    const lista = h('div', { class: 'lista-acoes' }, opcoes.map((o) => h('button', {
      type: 'button', class: ['acao-item', o.perigo && 'perigo'],
      onclick: (ev) => { escolhido = o.valor; ev.currentTarget.closest('dialog').querySelector('.dialogo-topo .btn-icone').click(); },
    }, o.icone ? icone(o.icone) : null, h('span', null, h('strong', null, o.texto), o.dica ? h('small', null, o.dica) : null))));
    dialogo({ titulo, descricao, corpo: lista, acoes: [], classe: 'dialogo-acoes-lista' }).then(() => resolver(escolhido));
  });
}

/** Mostra erro de forma amigável. */
export function mostrarErro(e, contexto) {
  console.error(contexto, e);
  notificar(`${contexto ? `${contexto}: ` : ''}${e?.message || 'algo deu errado.'}`, { tipo: 'erro' });
}

/** Debounce simples. */
export function adiar(fn, ms) {
  let t;
  const f = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  f.agora = (...a) => { clearTimeout(t); return fn(...a); };
  f.cancelar = () => clearTimeout(t);
  return f;
}
