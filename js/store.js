// Estado compartilhado: cadastros carregados uma vez e recarregados após alterações.
import { criarApiMemoria, criarApiSupabase } from './api.js';
import { CONFIG } from './config.js';
import { dadosDemonstracao } from './demo.js';

export const estado = {
  api: null,
  sessao: null,          // { usuario, perfil }
  colaboradores: [],
  regras: [],
  turmas: [],
  afastamentos: [],
  feriados: [],
  turnos: [],
  grupos: [],
  padrao: { turnos: {}, grupos: {} },
  regrasDomingo: [],
  faltaMigracaoDomingo: false, // a tabela da migração 007 ainda não existe no banco
  temEscalaPublicada: false,
};

const configurado = () => /^https:\/\//.test(CONFIG.supabaseUrl || '') && !!CONFIG.supabaseChavePublica;
export const modoDemo = () => estado.api?.modo === 'demo';
export const supabaseConfigurado = configurado;

export function iniciarApi() {
  const params = new URLSearchParams(location.search);
  const querDemo = params.has('demo') || sessionStorage.getItem('escalas.modo') === 'demo' || !configurado();
  if (querDemo) {
    sessionStorage.setItem('escalas.modo', 'demo');
    estado.api = criarApiMemoria({ dados: params.get('demo') === 'vazio' ? {} : dadosDemonstracao() });
    window.__escalasDemo = estado.api; // só existe no modo demonstração (usado pelos testes)
  } else {
    estado.api = criarApiSupabase({ url: CONFIG.supabaseUrl, chave: CONFIG.supabaseChavePublica });
  }
  return estado.api;
}

export function sairDemo() {
  estado.api?.reiniciar?.();
  sessionStorage.removeItem('escalas.modo');
  location.href = location.pathname;
}

export const podeEditar = () => estado.sessao?.perfil?.papel === 'admin';

/** Contexto usado pelas regras de negócio. */
export const ctx = () => ({
  colaboradores: estado.colaboradores,
  regras: estado.regras,
  turmas: estado.turmas,
  afastamentos: estado.afastamentos,
  feriados: estado.feriados,
  turnos: estado.turnos,
  grupos: estado.grupos,
  padrao: estado.padrao,
  regrasDomingo: estado.regrasDomingo,
});

const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR');

// Antes da migração 007 a tabela não existe: vale a semana vigente. Qualquer outro erro
// interrompe o carregamento, para não gerar escalas com a regra errada.
const listarRegrasDomingo = (api) => api.listar('regras_domingo', { ordem: 'inicio.asc' }).catch((e) => {
  if (/could not find the table|relation .* does not exist/i.test(String(e?.detalhe || ''))) return null;
  throw e;
});

export async function carregarTudo() {
  const api = estado.api;
  const [colaboradores, regras, turmas, afastamentos, feriados, turnos, grupos, padrao, publicada, regrasDomingo] = await Promise.all([
    api.listar('colaboradores'),
    api.listar('regras_folga'),
    api.listar('turmas'),
    api.listar('afastamentos'),
    api.listar('feriados', { ordem: 'data.asc' }),
    api.listar('turnos'),
    api.listar('grupos'),
    api.listar('padrao'),
    api.listar('escalas', { colunas: 'data', filtro: { publicada: { not: 'is.null' } }, limite: 1 }),
    listarRegrasDomingo(api),
  ]);
  Object.assign(estado, {
    colaboradores: colaboradores.sort(porNome),
    regras, turmas: turmas.sort(porNome), afastamentos, feriados,
    turnos: turnos.sort((a, b) => a.ordem - b.ordem || a.entrada.localeCompare(b.entrada)),
    grupos: grupos.sort((a, b) => a.ordem - b.ordem || porNome(a, b)),
    padrao: padrao[0]?.conteudo || { turnos: {}, grupos: {} },
    temEscalaPublicada: publicada.length > 0,
    regrasDomingo: regrasDomingo || [],
    faltaMigracaoDomingo: regrasDomingo === null,
  });
}

/** Escalas de um intervalo, como Map data -> linha. */
export async function escalasEntre(de, ate) {
  const linhas = await estado.api.listar('escalas', { filtro: { data: { gte: de, lte: ate } } });
  return new Map(linhas.map((l) => [l.data, l]));
}

export const colaborador = (id) => estado.colaboradores.find((c) => c.id === id);
