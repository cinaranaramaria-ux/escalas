// Inicialização, sessão, navegação e rotas.
import { carregarTudo, estado, iniciarApi, modoDemo, podeEditar, sairDemo } from './store.js';
import { botao, h, icone, limpar, mostrarErro, escolherAcao } from './ui.js';
import { telaLogin, telaNovaSenha, telaPendente } from './telas/login.js';

const TELAS = {
  dia: () => import('./telas/dia.js'),
  calendario: () => import('./telas/calendario.js'),
  equipe: () => import('./telas/equipe.js'),
  folgas: () => import('./telas/folgas.js'),
  quadros: () => import('./telas/quadros.js'),
  manual: () => import('./telas/manual.js'),
  configurar: () => import('./telas/configurar.js'),
  ajuda: () => import('./telas/ajuda.js'),
};

const NAV = [
  { rota: 'dia', texto: 'Escala do dia', dica: 'Ver, ajustar e imprimir', icone: 'dia' },
  { rota: 'calendario', texto: 'Calendário', dica: 'O mês inteiro e gerar escalas', icone: 'calendario' },
  { rota: 'equipe', texto: 'Equipe', dica: 'Pessoas, folgas e férias', icone: 'equipe' },
  { rota: 'folgas', texto: 'Folgas', dica: 'Calendário de folgas de todos', icone: 'folga' },
  { rota: 'quadros', texto: 'Quadros', dica: 'Tabelas livres de folgas', icone: 'quadro' },
  { rota: 'manual', texto: 'Escala manual', dica: 'Montar à mão e imprimir', icone: 'editar', secundario: true },
  { rota: 'configurar', texto: 'Configurar', dica: 'Turnos, turmas e padrão', icone: 'configurar', admin: true },
  { rota: 'ajuda', texto: 'Ajuda', dica: 'Como o sistema funciona', icone: 'ajuda', secundario: true },
];

const app = document.getElementById('app');
let principal = null;
let hashAnterior = '';
let guarda = null;
let ignorarProximo = false;

/** Tela com alterações não salvas registra uma função que decide se pode sair. */
export function definirGuarda(fn) { guarda = fn; }

window.addEventListener('beforeunload', (e) => {
  if (guarda && guarda.pendente?.()) { e.preventDefault(); e.returnValue = ''; }
});

async function iniciar() {
  iniciarApi();
  const retorno = await estado.api.consumirRetornoDoEmail();
  if (retorno?.tipo === 'recovery') { app.removeAttribute('aria-busy'); return telaNovaSenha(app, iniciar); }
  try {
    estado.sessao = await estado.api.sessaoAtual();
  } catch (e) {
    estado.sessao = null;
    if (e.codigo === 'rede') {
      limpar(app, h('div', { class: 'tela-login' }, h('div', { class: 'cartao cartao-login' },
        h('h2', null, 'Sem conexão'),
        h('p', { class: 'texto-2' }, 'Não foi possível falar com o servidor. Verifique a internet.'),
        botao('Tentar de novo', { tipo: 'primario', aoClicar: () => location.reload() }))));
      return;
    }
  }
  app.removeAttribute('aria-busy');
  if (!estado.sessao) return telaLogin(app, iniciar, retorno?.erro);
  if (estado.sessao.perfil.papel === 'pendente') return telaPendente(app, iniciar);
  try {
    await carregarTudo();
  } catch (e) {
    mostrarErro(e, 'Não foi possível carregar os dados');
    if (e.codigo === 'sessao') { await estado.api.sair(); return telaLogin(app, iniciar); }
  }
  montarEstrutura();
  window.addEventListener('hashchange', rotear);
  rotear();
}

function montarEstrutura() {
  const perfil = estado.sessao.perfil;
  const nav = h('nav', { class: 'navegacao', 'aria-label': 'Principal' },
    NAV.filter((n) => !n.admin || podeEditar()).map((n) => h('a', { class: ['nav-item', n.secundario && 'nav-secundario'], href: `#/${n.rota}`, dataset: { rota: n.rota } },
      icone(n.icone),
      h('span', { class: 'nav-texto' }, n.texto, h('span', { class: 'nav-dica' }, n.dica)))));
  principal = h('main', { class: 'principal', id: 'conteudo', tabIndex: -1 });
  limpar(app, h('div', { class: 'app' },
    modoDemo() ? h('div', { class: 'faixa-demo', role: 'note' },
      h('span', null, 'Modo demonstração: dados de exemplo, guardados só nesta aba. Fique à vontade para testar.'),
      h('button', { type: 'button', onclick: sairDemo }, 'Sair da demonstração')) : null,
    h('header', { class: 'topo' },
      h('a', { class: 'marca', href: '#/dia' }, h('span', { class: 'marca-logo' }, icone('ok')), 'Escalas'),
      h('div', { class: 'topo-espaco' }),
      h('div', { class: 'menu-usuario' },
        h('span', { class: 'nome' }, perfil.nome || perfil.email),
        h('button', {
          type: 'button', class: 'btn-icone', 'aria-label': 'Conta e saída', title: 'Conta',
          onclick: menuConta,
        }, icone('usuario')))),
    nav,
    principal));
}

async function menuConta() {
  const p = estado.sessao.perfil;
  const papel = p.papel === 'admin' ? 'Administrador — pode alterar tudo' : 'Leitura — pode consultar e imprimir';
  const acao = await escolherAcao(p.nome || p.email, [
    { valor: 'manual', texto: 'Escala manual', dica: 'Montar à mão e imprimir', icone: 'editar' },
    { valor: 'ajuda', texto: 'Ajuda', dica: 'Como o sistema funciona', icone: 'ajuda' },
    { valor: 'sair', texto: modoDemo() ? 'Sair da demonstração' : 'Sair', dica: modoDemo() ? 'Apaga os dados de exemplo desta aba' : 'Encerrar a sessão neste aparelho', icone: 'sair', perigo: true },
  ], papel);
  if (acao === 'manual') location.hash = '#/manual';
  if (acao === 'ajuda') location.hash = '#/ajuda';
  if (acao === 'sair') {
    if (modoDemo()) return sairDemo();
    await estado.api.sair();
    location.hash = '';
    location.reload();
  }
}

async function rotear() {
  if (ignorarProximo) { ignorarProximo = false; return; }
  if (guarda && !(await guarda())) {
    ignorarProximo = true;
    location.hash = hashAnterior;
    return;
  }
  guarda = null;
  hashAnterior = location.hash;
  // Diálogos pertencem à tela anterior: fecha todos ao trocar de tela.
  document.querySelectorAll('dialog[open]').forEach((d) => d.querySelector('.dialogo-topo .btn-icone')?.click());
  const [nome = 'dia', ...params] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const rota = TELAS[nome] && (nome !== 'configurar' || podeEditar()) ? nome : 'dia';
  for (const a of document.querySelectorAll('.nav-item')) {
    if (a.dataset.rota === rota) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  try {
    const modulo = await TELAS[rota]();
    limpar(principal);
    await modulo.tela(principal, params.map(decodeURIComponent));
    principal.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  } catch (e) {
    mostrarErro(e, 'Não foi possível abrir esta tela');
  }
}

iniciar();
