// Único ponto de acesso a dados.
// - criarApiSupabase: conversa com o Supabase por HTTP (Auth + PostgREST). Sem bibliotecas.
// - criarApiMemoria: mesmo contrato, em memória (modo demonstração e testes). Nada sai do navegador.

export class ApiErro extends Error {
  constructor(codigo, mensagem, detalhe) {
    super(mensagem);
    this.codigo = codigo;
    this.detalhe = detalhe;
  }
}

const MENSAGENS = {
  conflito: 'Outra pessoa salvou este dia enquanto você editava.',
  sem_permissao: 'Sua conta não tem permissão para alterar dados.',
  ultimo_admin: 'O sistema precisa de pelo menos um administrador.',
  rede: 'Sem conexão com o servidor. Verifique a internet e tente de novo.',
  sessao: 'Sua sessão expirou. Entre novamente.',
  login: 'E-mail ou senha incorretos.',
  email_nao_confirmado: 'Confirme seu e-mail antes de entrar: abra a mensagem que enviamos e clique no link.',
  conta_existe: 'Já existe uma conta com este e-mail. Use "Entrar" ou "Esqueci a senha".',
  limite_email: 'Muitos e-mails enviados em pouco tempo. Aguarde alguns minutos e tente de novo.',
  senha_fraca: 'Senha fraca. Use pelo menos 8 caracteres, misturando letras e números.',
  mesma_senha: 'A nova senha precisa ser diferente da anterior.',
  duplicado: 'Já existe um registro com esses dados.',
  em_uso: 'Este item está em uso e não pode ser excluído.',
  validacao: 'Algum dado está fora do formato esperado.',
};
export const erro = (codigo, detalhe) => new ApiErro(codigo, MENSAGENS[codigo] || 'Algo deu errado. Tente de novo.', detalhe);

const CHAVE_SESSAO = 'escalas.sessao';
const CHAVES_PRIMARIAS = { feriados: 'data', escalas: 'data', perfis: 'user_id', padrao: 'id', regras_domingo: 'inicio' };
export const chavePrimaria = (tabela) => CHAVES_PRIMARIAS[tabela] || 'id';

function traduzirErroPg(corpo, status) {
  const msg = String(corpo?.message || '');
  for (const codigo of ['conflito', 'sem_permissao', 'ultimo_admin']) if (msg.includes(codigo)) return erro(codigo, msg);
  if (corpo?.code === '23505') return erro('duplicado', msg);
  if (corpo?.code === '23503') return erro('em_uso', msg);
  if (corpo?.code === '42501' || status === 403) return erro('sem_permissao', msg);
  if (status === 401 || corpo?.code === 'PGRST301') return erro('sessao', msg);
  if (String(corpo?.code || '').startsWith('22') || String(corpo?.code || '').startsWith('23')) return erro('validacao', msg);
  return erro('desconhecido', msg || `HTTP ${status}`);
}

// ───────────────────────── Supabase ─────────────────────────
export function criarApiSupabase({ url, chave, fetch: f = globalThis.fetch.bind(globalThis), armazenamento = globalThis }) {
  const base = url.replace(/\/+$/, '');
  let sessao = null;

  const lerSessao = () => {
    for (const store of [armazenamento.sessionStorage, armazenamento.localStorage]) {
      try {
        const s = JSON.parse(store?.getItem(CHAVE_SESSAO) || 'null');
        if (s?.access_token) return { ...s, lembrar: store === armazenamento.localStorage };
      } catch { /* ignora sessão corrompida */ }
    }
    return null;
  };
  const gravarSessao = (s) => {
    sessao = s;
    try {
      armazenamento.localStorage?.removeItem(CHAVE_SESSAO);
      armazenamento.sessionStorage?.removeItem(CHAVE_SESSAO);
      if (s) (s.lembrar ? armazenamento.localStorage : armazenamento.sessionStorage)?.setItem(CHAVE_SESSAO, JSON.stringify(s));
    } catch { /* armazenamento indisponível: sessão só nesta aba */ }
  };

  async function http(caminho, { metodo = 'GET', corpo, cabecalhos = {}, autenticado = true } = {}) {
    const headers = { apikey: chave, 'Content-Type': 'application/json', ...cabecalhos };
    if (autenticado) {
      await renovarSeNecessario();
      if (!sessao) throw erro('sessao');
      headers.Authorization = `Bearer ${sessao.access_token}`;
    }
    let resp;
    try {
      resp = await f(base + caminho, { method: metodo, headers, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    } catch (e) {
      throw erro('rede', e?.message);
    }
    const texto = await resp.text();
    let dados = null;
    try { dados = texto ? JSON.parse(texto) : null; } catch { dados = texto; }
    if (!resp.ok) {
      if (caminho.startsWith('/auth/')) {
        if (dados?.error_code === 'email_not_confirmed') throw erro('email_nao_confirmado');
        if (dados?.error_code === 'user_already_exists') throw erro('conta_existe');
        if (dados?.error_code === 'over_email_send_rate_limit') throw erro('limite_email');
        if (dados?.error_code === 'weak_password') throw erro('senha_fraca');
        if (dados?.error_code === 'same_password') throw erro('mesma_senha');
        if (resp.status === 400 || resp.status === 401) throw erro('login', dados?.msg || dados?.error_description);
        throw erro('desconhecido', dados?.msg || `HTTP ${resp.status}`);
      }
      throw traduzirErroPg(dados, resp.status);
    }
    return dados;
  }

  const comExpiracao = (d, lembrar) => ({
    access_token: d.access_token,
    refresh_token: d.refresh_token,
    expira_em: Date.now() + (d.expires_in || 3600) * 1000,
    usuario: { id: d.user.id, email: d.user.email },
    lembrar,
  });

  async function renovarSeNecessario() {
    sessao ??= lerSessao();
    if (!sessao || sessao.expira_em - Date.now() > 60_000) return;
    try {
      const d = await http('/auth/v1/token?grant_type=refresh_token', {
        metodo: 'POST', corpo: { refresh_token: sessao.refresh_token }, autenticado: false,
      });
      gravarSessao(comExpiracao(d, sessao.lembrar));
    } catch (e) {
      if (e.codigo !== 'rede') gravarSessao(null);
      throw e.codigo === 'rede' ? e : erro('sessao');
    }
  }

  const filtroQuery = (filtro = {}) => Object.entries(filtro).flatMap(([col, cond]) => {
    if (cond && typeof cond === 'object') {
      return Object.entries(cond).map(([op, v]) => `${encodeURIComponent(col)}=${op}.${encodeURIComponent(v)}`);
    }
    return [`${encodeURIComponent(col)}=eq.${encodeURIComponent(cond)}`];
  });

  return {
    modo: 'supabase',

    async sessaoAtual() {
      sessao ??= lerSessao();
      if (!sessao) return null;
      const [perfil] = await http(`/rest/v1/perfis?select=*&user_id=eq.${encodeURIComponent(sessao.usuario.id)}`);
      return { usuario: sessao.usuario, perfil: perfil || { papel: 'pendente', nome: '', email: sessao.usuario.email } };
    },
    async entrar(email, senha, lembrar = true) {
      const d = await http('/auth/v1/token?grant_type=password', { metodo: 'POST', corpo: { email, password: senha }, autenticado: false });
      gravarSessao(comExpiracao(d, lembrar));
      return this.sessaoAtual();
    },
    async cadastrar(email, senha, nome) {
      const volta = encodeURIComponent(location.origin + location.pathname);
      const d = await http(`/auth/v1/signup?redirect_to=${volta}`, { metodo: 'POST', corpo: { email, password: senha, data: { nome } }, autenticado: false });
      if (d?.access_token) {
        gravarSessao(comExpiracao(d, true));
        return { confirmarEmail: false };
      }
      return { confirmarEmail: true };
    },
    async recuperarSenha(email) {
      const volta = encodeURIComponent(location.origin + location.pathname);
      await http(`/auth/v1/recover?redirect_to=${volta}`, { metodo: 'POST', corpo: { email }, autenticado: false });
    },
    /**
     * Links de e-mail (confirmar conta, recuperar senha) voltam com os dados no endereço:
     * #access_token=...&refresh_token=...&type=recovery  ou  #error=...&error_description=...
     * Guarda a sessão, limpa o endereço e diz o que aconteceu.
     */
    async consumirRetornoDoEmail() {
      const p = new URLSearchParams(location.hash.replace(/^#/, ''));
      if (!p.has('access_token') && !p.has('error')) return null;
      history.replaceState(null, '', location.pathname + location.search);
      if (p.has('error')) return { erro: p.get('error_code') === 'otp_expired' ? 'O link do e-mail expirou ou já foi usado. Peça um novo.' : (p.get('error_description') || 'Link inválido.') };
      const token = p.get('access_token');
      let usuario;
      try {
        const r = await f(`${base}/auth/v1/user`, { headers: { apikey: chave, Authorization: `Bearer ${token}` } });
        if (!r.ok) return { erro: 'O link do e-mail expirou ou já foi usado. Peça um novo.' };
        usuario = await r.json();
      } catch { return { erro: MENSAGENS.rede }; }
      gravarSessao(comExpiracao({
        access_token: token, refresh_token: p.get('refresh_token'), expires_in: Number(p.get('expires_in')) || 3600, user: usuario,
      }, false));
      return { tipo: p.get('type') || 'signup' };
    },
    async definirSenha(senha) {
      await http('/auth/v1/user', { metodo: 'PUT', corpo: { password: senha } });
    },
    async sair() {
      try { if (sessao ?? lerSessao()) await http('/auth/v1/logout', { metodo: 'POST' }); } catch { /* sai mesmo offline */ }
      gravarSessao(null);
    },

    listar(tabela, { filtro, ordem, colunas = '*', limite } = {}) {
      const partes = [`select=${encodeURIComponent(colunas)}`, ...filtroQuery(filtro)];
      if (ordem) partes.push(`order=${encodeURIComponent(ordem)}`);
      if (limite) partes.push(`limit=${Number(limite)}`);
      return http(`/rest/v1/${tabela}?${partes.join('&')}`);
    },
    async inserir(tabela, registro) {
      const [r] = await http(`/rest/v1/${tabela}`, { metodo: 'POST', corpo: registro, cabecalhos: { Prefer: 'return=representation' } });
      return r;
    },
    async atualizar(tabela, chaveValor, alteracoes) {
      const col = chavePrimaria(tabela);
      const [r] = await http(`/rest/v1/${tabela}?${col}=eq.${encodeURIComponent(chaveValor)}`, {
        metodo: 'PATCH', corpo: alteracoes, cabecalhos: { Prefer: 'return=representation' },
      });
      if (!r) throw erro('sem_permissao');
      return r;
    },
    async excluir(tabela, chaveValor) {
      const col = chavePrimaria(tabela);
      await http(`/rest/v1/${tabela}?${col}=eq.${encodeURIComponent(chaveValor)}`, { metodo: 'DELETE' });
    },
    rpc(nome, args) {
      return http(`/rest/v1/rpc/${nome}`, { metodo: 'POST', corpo: args });
    },
  };
}

// ───────────────────────── Memória (demonstração) ─────────────────────────
const TABELAS = ['perfis', 'colaboradores', 'turmas', 'regras_folga', 'afastamentos', 'feriados', 'turnos', 'grupos', 'padrao', 'escalas', 'quadros', 'regras_domingo'];

export function criarApiMemoria({ dados, armazenamento = globalThis.sessionStorage, chave = 'escalas.demo' } = {}) {
  let db;
  try { db = JSON.parse(armazenamento?.getItem(chave) || 'null'); } catch { db = null; }
  if (!db) db = structuredClone(dados || {});
  for (const t of TABELAS) db[t] ??= [];
  if (!db.padrao.length) db.padrao.push({ id: 1, conteudo: { turnos: {}, grupos: {} } });
  if (!db.perfis.length) db.perfis.push({ user_id: 'demo', email: 'demo@exemplo.local', nome: 'Visitante', papel: 'admin' });

  let falhaPendente = null;
  const persistir = () => { try { armazenamento?.setItem(chave, JSON.stringify(db)); } catch { /* sem espaço: segue em memória */ } };
  const copia = (x) => structuredClone(x);
  const agora = () => new Date().toISOString();
  const passo = async () => {
    await new Promise((r) => setTimeout(r, 15));
    if (falhaPendente) { const c = falhaPendente; falhaPendente = null; throw erro(c); }
  };
  const casa = (r, filtro = {}) => Object.entries(filtro).every(([col, cond]) => {
    if (cond && typeof cond === 'object') {
      return Object.entries(cond).every(([op, v]) => (
        op === 'gte' ? r[col] >= v : op === 'lte' ? r[col] <= v : op === 'eq' ? r[col] === v
          : op === 'not' && v === 'is.null' ? r[col] != null : false));
    }
    return r[col] === cond;
  });
  const linhaEscala = (data) => db.escalas.find((e) => e.data === data);
  const verificarRestricoes = (tabela, r, ignorar) => {
    const col = chavePrimaria(tabela);
    if (db[tabela].some((x) => x !== ignorar && x[col] === r[col])) throw erro('duplicado');
    if (tabela === 'regras_folga' && db.regras_folga.some((x) => x !== ignorar && x.colaborador_id === r.colaborador_id && x.inicio === r.inicio)) {
      throw erro('duplicado');
    }
    if (tabela === 'turmas' && db.turmas.some((x) => x !== ignorar && x.nome.trim().toLowerCase() === r.nome.trim().toLowerCase())) {
      throw erro('duplicado');
    }
  };

  return {
    modo: 'demo',
    simularFalha(codigo) { falhaPendente = codigo; },
    reiniciar() { try { armazenamento?.removeItem(chave); } catch { /* nada */ } },

    async sessaoAtual() { return { usuario: { id: 'demo', email: 'demo@exemplo.local' }, perfil: copia(db.perfis.find((p) => p.user_id === 'demo')) }; },
    async entrar() { return this.sessaoAtual(); },
    async cadastrar() { return { confirmarEmail: false }; },
    async recuperarSenha() {},
    async consumirRetornoDoEmail() { return null; },
    async definirSenha() {},
    async sair() {},

    async listar(tabela, { filtro, ordem, limite } = {}) {
      await passo();
      let lista = db[tabela].filter((r) => casa(r, filtro));
      if (limite) lista = lista.slice(0, limite);
      if (ordem) {
        const [col, dir] = ordem.split('.');
        lista = [...lista].sort((a, b) => String(a[col]).localeCompare(String(b[col])) * (dir === 'desc' ? -1 : 1));
      }
      return copia(lista);
    },
    async inserir(tabela, registro) {
      await passo();
      const r = { ...copia(registro), atualizado_em: agora() };
      if (chavePrimaria(tabela) === 'id' && !r.id) r.id = crypto.randomUUID();
      verificarRestricoes(tabela, r);
      db[tabela].push(r);
      persistir();
      return copia(r);
    },
    async atualizar(tabela, chaveValor, alteracoes) {
      await passo();
      const col = chavePrimaria(tabela);
      const r = db[tabela].find((x) => x[col] === chaveValor);
      if (!r) throw erro('sem_permissao');
      const novo = { ...r, ...copia(alteracoes), atualizado_em: agora() };
      verificarRestricoes(tabela, novo, r);
      if (tabela === 'perfis' && r.papel === 'admin' && novo.papel !== 'admin' && db.perfis.filter((p) => p.papel === 'admin').length === 1) {
        throw erro('ultimo_admin');
      }
      Object.assign(r, novo);
      persistir();
      return copia(r);
    },
    async excluir(tabela, chaveValor) {
      await passo();
      const col = chavePrimaria(tabela);
      if (tabela === 'turmas' && db.regras_folga.some((r) => r.turma_id === chaveValor)) throw erro('em_uso');
      db[tabela] = db[tabela].filter((x) => x[col] !== chaveValor);
      if (tabela === 'colaboradores') {
        db.regras_folga = db.regras_folga.filter((x) => x.colaborador_id !== chaveValor);
        db.afastamentos = db.afastamentos.filter((x) => x.colaborador_id !== chaveValor);
      }
      persistir();
    },

    async rpc(nome, a) {
      await passo();
      const atual = a.p_data ? linhaEscala(a.p_data) : null;
      const conferir = () => {
        if ((a.p_versao || 0) === 0 ? atual : (!atual || atual.versao !== a.p_versao)) throw erro('conflito');
      };
      if (nome === 'salvar_rascunho') {
        conferir();
        if (atual) Object.assign(atual, { rascunho: copia(a.p_conteudo), versao: atual.versao + 1, atualizado_em: agora() });
        else db.escalas.push({ data: a.p_data, rascunho: copia(a.p_conteudo), publicada: null, versao: 1, atualizado_em: agora() });
        persistir();
        return copia(linhaEscala(a.p_data));
      }
      if (nome === 'publicar_escala') {
        conferir();
        const pub = { publicada: copia(a.p_conteudo), rascunho: null, publicada_em: agora(), atualizado_em: agora() };
        if (atual) Object.assign(atual, pub, { versao: atual.versao + 1 });
        else db.escalas.push({ data: a.p_data, versao: 1, ...pub });
        persistir();
        return copia(linhaEscala(a.p_data));
      }
      if (nome === 'descartar_rascunho') {
        conferir();
        Object.assign(atual, { rascunho: null, versao: atual.versao + 1 });
        const r = copia(atual);
        if (!atual.publicada) db.escalas = db.escalas.filter((e) => e !== atual);
        persistir();
        return r;
      }
      if (nome === 'publicar_mes') {
        const res = { criados: 0, substituidos: 0, mantidos: [] };
        for (const { data, conteudo } of a.p_dias) {
          const e = linhaEscala(data);
          const pub = { publicada: copia(conteudo), rascunho: null, publicada_em: agora(), atualizado_em: agora() };
          if (!e) { db.escalas.push({ data, versao: 1, ...pub }); res.criados++; }
          else if (!a.p_substituir) res.mantidos.push(data);
          else { Object.assign(e, pub, { versao: e.versao + 1 }); res.substituidos++; }
        }
        persistir();
        return res;
      }
      throw erro('desconhecido', `rpc ${nome}`);
    },
  };
}
