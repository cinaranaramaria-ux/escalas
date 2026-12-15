// Regras de negócio da escala. Funções puras: sem DOM, sem rede.
// Toda decisão vem com um "motivo" em texto simples, para a tela poder explicar.

// ───────────── Datas (sempre 'AAAA-MM-DD', sem fuso horário) ─────────────
const DIA_MS = 86400000;
export const NOMES_DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export const DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const NOMES_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho',
  'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const paraDias = (iso) => {
  const [a, m, d] = iso.split('-').map(Number);
  return Math.round(Date.UTC(a, m - 1, d) / DIA_MS);
};
const deDias = (n) => new Date(n * DIA_MS).toISOString().slice(0, 10);

export const dataValida = (iso) => typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso)
  && deDias(paraDias(iso)) === iso;
export const hojeISO = (agora = new Date()) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${agora.getFullYear()}-${p(agora.getMonth() + 1)}-${p(agora.getDate())}`;
};
export const somarDias = (iso, n) => deDias(paraDias(iso) + n);
export const diffDias = (de, ate) => paraDias(ate) - paraDias(de);
export const diaSemana = (iso) => (((paraDias(iso) + 4) % 7) + 7) % 7; // 1970-01-01 foi quinta
export const dataBR = (iso) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '';
export const dataBRCompleta = (iso) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '';
export const dataPorExtenso = (iso) =>
  `${NOMES_DIAS[diaSemana(iso)]}, ${Number(iso.slice(8, 10))} de ${NOMES_MESES[Number(iso.slice(5, 7)) - 1]}`;
export const mesPorExtenso = (mes) => `${NOMES_MESES[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;
export const somarMeses = (mes, n) => {
  const [a, m] = mes.split('-').map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
};
export function diasDoMes(mes) {
  const lista = [];
  for (let d = `${mes}-01`; d.startsWith(mes); d = somarDias(d, 1)) lista.push(d);
  return lista;
}
const modulo = (a, n) => ((a % n) + n) % n;
export const listaDias = (dias) => {
  const nomes = [...dias].sort((a, b) => a - b).map((d) => NOMES_DIAS[d]);
  return nomes.length <= 1 ? (nomes[0] || '') : `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`;
};

// ───────────── Vigências ─────────────
export function regraVigente(regras, colaboradorId, data) {
  let escolhida = null;
  for (const r of regras) {
    if (r.colaborador_id !== colaboradorId || r.inicio > data) continue;
    if (!escolhida || r.inicio > escolhida.inicio) escolhida = r;
  }
  return escolhida;
}

export function versaoTurma(turma, data) {
  let escolhida = null;
  for (const v of turma?.versoes || []) {
    if (v.inicio > data) continue;
    if (!escolhida || v.inicio > escolhida.inicio) escolhida = v;
  }
  // Antes da primeira versão, vale a mais antiga (evita turma "vazia" em datas passadas).
  return escolhida || [...(turma?.versoes || [])].sort((a, b) => a.inicio.localeCompare(b.inicio))[0] || null;
}

// ───────────── Folgas ─────────────
const domingoDeFolga = (base, domingo, intervalo) => modulo(diffDias(base, domingo), intervalo) === 0;

// Em qual semana (segunda a sábado) o domingo de folga substitui um dos dias da turma.
// "desloca" = dias entre o domingo que começa a semana descontada e o domingo de folga.
export const SEMANAS_DOMINGO = {
  anterior: { nome: 'Semana anterior', dica: 'Desconta nos dias antes do domingo.', desloca: -7 },
  vigente: { nome: 'Semana vigente', dica: 'Desconta nos dias logo depois do domingo.', desloca: 0 },
  posterior: { nome: 'Semana posterior', dica: 'Desconta só na outra semana depois do domingo.', desloca: 7 },
};

/** Regra que vale para um domingo: a de início mais recente até ele; sem nenhuma, "vigente". */
export function semanaDoDomingo(regrasDomingo, domingo) {
  let escolhida = null;
  for (const r of regrasDomingo || []) {
    if (r.inicio <= domingo && (!escolhida || r.inicio > escolhida.inicio)) escolhida = r;
  }
  return SEMANAS_DOMINGO[escolhida?.semana] ? escolhida.semana : 'vigente';
}

/** Segunda e sábado da semana que o domingo de folga desconta. */
export function semanaDescontada(domingo, semana) {
  const inicio = somarDias(domingo, SEMANAS_DOMINGO[semana].desloca);
  return { segunda: somarDias(inicio, 1), sabado: somarDias(inicio, 6) };
}

/**
 * Domingo de folga que desconta na semana da data, ou null.
 * Quem decide é a regra que vale no domingo (não no dia): assim cada domingo de folga
 * desconta de uma semana só, mesmo quando a regra muda.
 */
function domingoQueDesconta(base, data, intervalo, regrasDomingo) {
  const inicioSemana = somarDias(data, -diaSemana(data));
  for (const [semana, { desloca }] of Object.entries(SEMANAS_DOMINGO)) {
    const domingo = somarDias(inicioSemana, -desloca);
    if (domingoDeFolga(base, domingo, intervalo) && semanaDoDomingo(regrasDomingo, domingo) === semana) return domingo;
  }
  return null;
}

/** Folga prevista pela regra da pessoa na data, ou null se trabalha. */
export function folgaPorRegra(regra, turmas, data, regrasDomingo = []) {
  if (!regra) return null;
  const dia = diaSemana(data);
  if (regra.turma_id) {
    const turma = turmas.find((t) => t.id === regra.turma_id);
    const v = versaoTurma(turma, data);
    if (!turma || !v || !regra.ciclo_base) return null;
    const intervalo = v.intervalo_domingo || 21;
    if (dia === 0) {
      return domingoDeFolga(regra.ciclo_base, data, intervalo)
        ? { tipo: 'folga', texto: `Domingo de folga — ciclo de ${intervalo} dias (${turma.nome})` }
        : null;
    }
    const domingo = domingoQueDesconta(regra.ciclo_base, data, intervalo, regrasDomingo);
    if (domingo) {
      return dia === v.dia_mantido
        ? { tipo: 'folga', texto: `Folga da ${turma.nome}. O domingo de folga ${dataBR(domingo)} conta nesta semana, então a pessoa mantém só a ${NOMES_DIAS[dia]}` }
        : null;
    }
    return v.dias.includes(dia)
      ? { tipo: 'folga', texto: `Folga semanal da ${turma.nome} (${listaDias(v.dias)})` }
      : null;
  }
  if ((regra.dias_fixos || []).includes(dia)) {
    return { tipo: 'folga', texto: `Folga fixa de ${NOMES_DIAS[dia]}` };
  }
  if (regra.ciclo_base && regra.ciclo_intervalo) {
    const d = diffDias(regra.ciclo_base, data);
    if (d >= 0 && d % regra.ciclo_intervalo === 0) {
      return { tipo: 'folga', texto: `Folga do ciclo — a cada ${regra.ciclo_intervalo} dias desde ${dataBRCompleta(regra.ciclo_base)}` };
    }
  }
  return null;
}

export const TIPOS_AFASTAMENTO = {
  ferias: 'Férias',
  licenca: 'Licença',
  atestado: 'Atestado',
  folga_extra: 'Folga extra',
};
const PRIORIDADE_AFASTAMENTO = ['ferias', 'licenca', 'atestado', 'folga_extra'];

export function afastamentoNaData(afastamentos, colaboradorId, data) {
  const ativos = afastamentos.filter((a) => a.colaborador_id === colaboradorId && a.inicio <= data && a.fim >= data);
  ativos.sort((a, b) => PRIORIDADE_AFASTAMENTO.indexOf(a.tipo) - PRIORIDADE_AFASTAMENTO.indexOf(b.tipo));
  return ativos[0] || null;
}

function textoAfastamento(a, feriados) {
  const nome = TIPOS_AFASTAMENTO[a.tipo];
  const periodo = a.inicio === a.fim ? '' : ` (${dataBR(a.inicio)} a ${dataBR(a.fim)})`;
  if (a.tipo === 'folga_extra' && a.feriado_ref) {
    const f = feriados.find((x) => x.data === a.feriado_ref);
    return `Folga compensatória do feriado ${f ? `${f.nome} ` : ''}de ${dataBR(a.feriado_ref)}`;
  }
  return `${nome}${periodo}${a.observacao ? ` — ${a.observacao}` : ''}`;
}

/**
 * Situação de uma pessoa numa data.
 * @returns {{disponivel: boolean, motivo: null | {tipo: string, texto: string}}}
 */
export function situacao(colaborador, data, ctx) {
  if (!colaborador.ativo) return { disponivel: false, motivo: { tipo: 'inativo', texto: 'Cadastro desativado' } };
  if (colaborador.contrato_ate && colaborador.contrato_ate < data) {
    return { disponivel: false, motivo: { tipo: 'contrato', texto: `Contrato encerrado em ${dataBRCompleta(colaborador.contrato_ate)}` } };
  }
  const af = afastamentoNaData(ctx.afastamentos || [], colaborador.id, data);
  if (af) return { disponivel: false, motivo: { tipo: af.tipo, texto: textoAfastamento(af, ctx.feriados || []) } };
  const folga = folgaPorRegra(regraVigente(ctx.regras || [], colaborador.id, data), ctx.turmas || [], data, ctx.regrasDomingo || []);
  if (folga) return { disponivel: false, motivo: folga };
  return { disponivel: true, motivo: null };
}

/** Pessoa conta na equipe da data (ativa e com contrato vigente)? */
const naEquipe = (c, data) => c.ativo && !(c.contrato_ate && c.contrato_ate < data);

// ───────────── Resumos em linguagem natural ─────────────
export function resumoRegra(regra, turmas, hoje) {
  if (!regra) return 'Sem regra de folga — a pessoa não recebe folgas automáticas.';
  if (regra.turma_id) {
    const turma = turmas.find((t) => t.id === regra.turma_id);
    const v = versaoTurma(turma, hoje);
    if (!turma || !v) return 'Turma não encontrada.';
    const prox = proximoDomingoDeFolga(regra.ciclo_base, v.intervalo_domingo || 21, hoje);
    return `${turma.nome}: folga ${listaDias(v.dias)}; domingo a cada ${v.intervalo_domingo || 21} dias (próximo: ${dataBR(prox)}).`;
  }
  const partes = [];
  if (regra.dias_fixos?.length) partes.push(`folga fixa ${listaDias(regra.dias_fixos)}`);
  if (regra.ciclo_base && regra.ciclo_intervalo) {
    const d = diffDias(regra.ciclo_base, hoje);
    const prox = d <= 0 ? regra.ciclo_base : somarDias(hoje, modulo(-d, regra.ciclo_intervalo));
    partes.push(`a cada ${regra.ciclo_intervalo} dias (próxima: ${dataBR(prox)})`);
  }
  if (!partes.length) return 'Sem folgas automáticas.';
  const texto = partes.join('; ');
  return texto[0].toUpperCase() + texto.slice(1) + '.';
}

function proximoDomingoDeFolga(base, intervalo, a_partir) {
  let domingo = somarDias(a_partir, modulo(-diaSemana(a_partir), 7));
  for (let i = 0; i < 60; i++, domingo = somarDias(domingo, 7)) {
    if (domingoDeFolga(base, domingo, intervalo)) return domingo;
  }
  return null;
}

/** Previsão dia a dia (para a linha do tempo da ficha e o calendário). */
export function previsao(colaborador, inicio, dias, ctx) {
  const lista = [];
  for (let i = 0; i < dias; i++) {
    const data = somarDias(inicio, i);
    lista.push({ data, ...situacao(colaborador, data, ctx) });
  }
  return lista;
}

// ───────────── Conteúdo da escala ─────────────
// conteudo = {
//   data, feriado: {nome}|null, observacoes,
//   turnos: [{id, nome, entrada, saida, periodo, intervalo, pessoas: [{id, nome, nota, entrada?, intervalo?, saida?}]}],
//   grupos: [{id, nome, colunas, pagina, linhas: [{id, nome, valores: {}}]}],
//   folgas: [{id, nome, motivo: {tipo, texto}}],
// }

export const rotuloTurno = (t) => t.nome?.trim() || `${t.entrada.slice(0, 5)} – ${t.saida.slice(0, 5)}`;
export const horarioTurno = (t) => `${t.entrada.slice(0, 5)} – ${t.saida.slice(0, 5)}`;

const turnosAtivos = (turnos) => turnos.filter((t) => t.ativo !== false)
  .sort((a, b) => a.ordem - b.ordem || a.entrada.localeCompare(b.entrada));
const gruposOrdenados = (grupos) => [...grupos].sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome));

// ───────────── Horário próprio da pessoa no turno ─────────────
// pessoa no turno: {id, nome, nota, entrada?, intervalo?, saida?}. Vazio = horário do turno.
const CAMPOS_HORARIO = ['entrada', 'intervalo', 'saida'];
const H = String.raw`(\d{1,2})(?::(\d{2})|h(\d{2})?)`;
const hhmm = (m, i) => `${m[i].padStart(2, '0')}:${m[i + 1] || m[i + 2] || '00'}`;

/**
 * Lê horários escritos na observação (formato antigo): "12:36 - 22:00 INT. 16:00/17:00",
 * "10:00 – 16:00 · int. 13:00", "entra 09:00", "sai 15h". O que não é horário fica em resto.
 */
export function horarioDaNota(nota) {
  let s = ` ${String(nota || '')} `;
  const r = {};
  const tirar = (re, fn) => { const m = s.match(re); if (m) { fn(m); s = s.replace(m[0], ' '); } };
  tirar(new RegExp(String.raw`\bint(?:ervalo|\.)?\s*:?\s*${H}(?:\s*(?:\/|–|-|às|a)\s*${H})?`, 'i'),
    (m) => { r.intervalo = m[4] ? `${hhmm(m, 1)}/${hhmm(m, 4)}` : hhmm(m, 1); });
  tirar(new RegExp(String.raw`${H}\s*(?:–|-|às|a)\s*${H}`, 'i'), (m) => { r.entrada = hhmm(m, 1); r.saida = hhmm(m, 4); });
  tirar(new RegExp(String.raw`\bentra(?:da)?\s*(?:às|:)?\s*${H}`, 'i'), (m) => { r.entrada = hhmm(m, 1); });
  tirar(new RegExp(String.raw`\bsa(?:i|ída|ida)\s*(?:às|:)?\s*${H}`, 'i'), (m) => { r.saida = hhmm(m, 1); });
  const resto = s.replace(/[()]/g, ' ').split(/\s*[·;,]\s*|\s+-\s+/).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' · ');
  return { ...r, resto };
}

/** Horário próprio da pessoa: usa os campos; se não houver, lê da observação antiga. */
export function excecaoDaPessoa(p) {
  if (CAMPOS_HORARIO.some((k) => p[k])) return { entrada: p.entrada || '', intervalo: p.intervalo || '', saida: p.saida || '', resto: p.nota || '' };
  const n = horarioDaNota(p.nota);
  return { entrada: n.entrada || '', intervalo: n.intervalo || '', saida: n.saida || '', resto: n.resto };
}

/** Pessoa com os horários em campos; descarta o que é igual ao horário do turno. */
export function pessoaNoTurno(item, nome, turno) {
  const e = excecaoDaPessoa(item);
  const p = { id: item.id, nome, nota: e.resto };
  for (const k of CAMPOS_HORARIO) if (e[k] && e[k] !== (turno?.[k] || '').slice(0, k === 'intervalo' ? 30 : 5)) p[k] = e[k];
  return p;
}

/** Texto curto do horário próprio, para mostrar na tela. Ex.: "entra 10:00 · int. 16:00/17:00". */
export function resumoExcecao(p) {
  const e = excecaoDaPessoa(p);
  return [e.entrada && e.saida ? `${e.entrada} – ${e.saida}` : e.entrada ? `entra ${e.entrada}` : e.saida ? `sai ${e.saida}` : '',
    e.intervalo ? `int. ${e.intervalo}` : '', e.resto].filter(Boolean).join(' · ');
}

/** O turno com o horário que vale na data: no domingo, usa o horário de domingo se houver. */
export function turnoNaData(t, data) {
  if (!t.domingo_entrada || !t.domingo_saida || !dataValida(data) || diaSemana(data) !== 0) return t;
  return { ...t, entrada: t.domingo_entrada, saida: t.domingo_saida, intervalo: t.domingo_intervalo || t.intervalo || '' };
}

/** Texto do horário de domingo do turno, ou '' se for igual aos outros dias. */
export const horarioDomingo = (t) => (t.domingo_entrada && t.domingo_saida
  ? `Domingo ${t.domingo_entrada.slice(0, 5)} – ${t.domingo_saida.slice(0, 5)}` : '');

/** Estrutura vazia com os turnos e grupos atuais. */
export function conteudoVazio(data, ctx) {
  const feriado = (ctx.feriados || []).find((f) => f.data === data);
  return {
    data,
    feriado: feriado ? { nome: feriado.nome } : null,
    observacoes: '',
    turnos: turnosAtivos(ctx.turnos || []).map((t) => turnoNaData(t, data)).map((t) => ({
      id: t.id, nome: rotuloTurno(t), entrada: t.entrada.slice(0, 5), saida: t.saida.slice(0, 5), periodo: t.periodo, intervalo: t.intervalo || '', pessoas: [],
    })),
    grupos: gruposOrdenados(ctx.grupos || []).map((g) => ({
      id: g.id, nome: g.nome, colunas: [...(g.colunas || [])], pagina: g.pagina, linhas: [],
    })),
    folgas: [],
  };
}

/**
 * Gera a escala de um dia a partir do padrão.
 * Quem está de folga, férias ou afastado não entra; aparece em "Folgas" com o motivo.
 */
export function gerarDia(data, ctx) {
  const conteudo = conteudoVazio(data, ctx);
  const porId = new Map((ctx.colaboradores || []).map((c) => [c.id, c]));
  const usados = new Set();
  const padrao = ctx.padrao || { turnos: {}, grupos: {} };
  const situacoes = new Map();
  const sit = (c) => {
    if (!situacoes.has(c.id)) situacoes.set(c.id, situacao(c, data, ctx));
    return situacoes.get(c.id);
  };
  const aceitar = (item) => {
    const c = porId.get(item.id);
    if (!c || usados.has(c.id) || !sit(c).disponivel) return null;
    usados.add(c.id);
    return c;
  };

  for (const turno of conteudo.turnos) {
    for (const item of padrao.turnos?.[turno.id] || []) {
      const c = aceitar(item);
      if (c) turno.pessoas.push(pessoaNoTurno(item, c.nome, (ctx.turnos || []).find((t) => t.id === turno.id)));
    }
  }
  for (const grupo of conteudo.grupos) {
    for (const item of padrao.grupos?.[grupo.id] || []) {
      const c = aceitar(item);
      if (c) grupo.linhas.push({ id: c.id, nome: c.nome, valores: { ...(item.valores || {}) } });
    }
  }

  const notas = [];
  for (const c of ctx.colaboradores || []) {
    if (!naEquipe(c, data)) continue;
    const s = sit(c);
    if (s.disponivel) continue;
    conteudo.folgas.push({ id: c.id, nome: c.nome, motivo: s.motivo });
    if (s.motivo.texto.startsWith('Folga compensatória')) notas.push(`${c.nome}: ${s.motivo.texto.toLowerCase()}`);
  }
  conteudo.folgas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  conteudo.observacoes = notas.join('\n');
  return conteudo;
}

/** Férias não contam como folga do dia: ficam fora da lista de folgas e da impressão. */
export const deFerias = (f) => f.motivo?.tipo === 'ferias';
export const folgasDoDia = (conteudo) => conteudo.folgas.filter((f) => !deFerias(f));
export const feriasDoDia = (conteudo) => conteudo.folgas.filter(deFerias);

/** Onde cada pessoa está na escala: Map id -> [{tipo, id, nome}] */
export function locais(conteudo) {
  const mapa = new Map();
  const add = (pessoaId, local) => {
    if (!mapa.has(pessoaId)) mapa.set(pessoaId, []);
    mapa.get(pessoaId).push(local);
  };
  for (const t of conteudo.turnos) for (const p of t.pessoas) add(p.id, { tipo: 'turno', id: t.id, nome: t.nome });
  for (const g of conteudo.grupos) for (const l of g.linhas) add(l.id, { tipo: 'grupo', id: g.id, nome: g.nome });
  for (const f of conteudo.folgas) add(f.id, { tipo: 'folga', id: 'folga', nome: 'Folgas' });
  return mapa;
}

const nomeNaEscala = (conteudo, id) => {
  for (const t of conteudo.turnos) for (const p of t.pessoas) if (p.id === id) return p.nome;
  for (const g of conteudo.grupos) for (const l of g.linhas) if (l.id === id) return l.nome;
  for (const f of conteudo.folgas) if (f.id === id) return f.nome;
  return '';
};

/**
 * Avisos para o usuário resolver. Duplicações bloqueiam a publicação;
 * os demais apenas informam.
 */
export function avisos(conteudo, ctx) {
  const lista = [];
  for (const [id, onde] of locais(conteudo)) {
    if (onde.length > 1) {
      lista.push({
        tipo: 'duplicado', bloqueia: true, id,
        texto: `${nomeNaEscala(conteudo, id)} aparece em mais de um lugar: ${onde.map((l) => l.nome).join(' e ')}. Deixe em um só.`,
      });
    }
  }
  const presentes = locais(conteudo);
  const faltando = [];
  const trabalhandoDeFolga = [];
  for (const c of ctx.colaboradores || []) {
    if (!naEquipe(c, conteudo.data)) continue;
    const s = situacao(c, conteudo.data, ctx);
    const onde = presentes.get(c.id) || [];
    if (!onde.length && s.disponivel) faltando.push(c.nome);
    if (!s.disponivel && onde.some((l) => l.tipo !== 'folga')) {
      trabalhandoDeFolga.push(`${c.nome} (${s.motivo.texto.toLowerCase()})`);
    }
  }
  if (trabalhandoDeFolga.length) {
    lista.push({ tipo: 'escalado_de_folga', bloqueia: false, texto: `Escalados num dia em que estariam de folga: ${trabalhandoDeFolga.join(', ')}. Tudo certo se foi combinado.` });
  }
  if (faltando.length) {
    lista.push({
      tipo: 'sem_lugar', bloqueia: false,
      texto: `Disponíveis e fora da escala: ${faltando.sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', ')}.`,
    });
  }
  return lista;
}

/**
 * Coloca a pessoa num destino, tirando-a de qualquer outro lugar.
 * destino: {tipo: 'turno'|'grupo'|'folga', id}
 */
export function mover(conteudo, pessoa, destino, motivoFolga) {
  const novo = structuredClone(conteudo);
  novo.turnos.forEach((t) => { t.pessoas = t.pessoas.filter((p) => p.id !== pessoa.id); });
  novo.grupos.forEach((g) => { g.linhas = g.linhas.filter((l) => l.id !== pessoa.id); });
  novo.folgas = novo.folgas.filter((f) => f.id !== pessoa.id);
  if (destino.tipo === 'turno') {
    novo.turnos.find((t) => t.id === destino.id)?.pessoas.push({ id: pessoa.id, nome: pessoa.nome, nota: '' });
  } else if (destino.tipo === 'grupo') {
    novo.grupos.find((g) => g.id === destino.id)?.linhas.push({ id: pessoa.id, nome: pessoa.nome, valores: {} });
  } else if (destino.tipo === 'folga') {
    novo.folgas.push({ id: pessoa.id, nome: pessoa.nome, motivo: motivoFolga || { tipo: 'manual', texto: 'Folga marcada manualmente nesta escala' } });
    novo.folgas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }
  return novo;
}

/**
 * Muda a posição de uma pessoa dentro do mesmo turno ou bloco.
 * `para` é o índice final na lista (limitado às pontas). A ordem vale para a impressão
 * e, no padrão, para as escalas geradas a partir dele.
 */
export function reordenar(conteudo, localId, pessoaId, para) {
  const novo = structuredClone(conteudo);
  const lista = novo.turnos.find((t) => t.id === localId)?.pessoas || novo.grupos.find((g) => g.id === localId)?.linhas;
  const de = lista ? lista.findIndex((p) => p.id === pessoaId) : -1;
  if (de < 0) return novo;
  const [p] = lista.splice(de, 1);
  lista.splice(Math.max(0, Math.min(para, lista.length)), 0, p);
  return novo;
}

export function remover(conteudo, pessoaId) {
  const novo = structuredClone(conteudo);
  novo.turnos.forEach((t) => { t.pessoas = t.pessoas.filter((p) => p.id !== pessoaId); });
  novo.grupos.forEach((g) => { g.linhas = g.linhas.filter((l) => l.id !== pessoaId); });
  novo.folgas = novo.folgas.filter((f) => f.id !== pessoaId);
  return novo;
}

// ───────────── Padrão da escala ─────────────
// padrao = { turnos: {turnoId: [{id, nota, entrada?, intervalo?, saida?}]}, grupos: {grupoId: [{id, valores}]} }

export function padraoParaConteudo(padrao, ctx) {
  const c = conteudoVazio('padrao', { ...ctx, feriados: [] });
  const porId = new Map((ctx.colaboradores || []).map((x) => [x.id, x]));
  for (const t of c.turnos) {
    t.pessoas = (padrao?.turnos?.[t.id] || []).filter((i) => porId.has(i.id))
      .map((i) => pessoaNoTurno(i, porId.get(i.id).nome, t));
  }
  for (const g of c.grupos) {
    g.linhas = (padrao?.grupos?.[g.id] || []).filter((i) => porId.has(i.id))
      .map((i) => ({ id: i.id, nome: porId.get(i.id).nome, valores: { ...(i.valores || {}) } }));
  }
  return c;
}

export function conteudoParaPadrao(conteudo) {
  return {
    turnos: Object.fromEntries(conteudo.turnos.map((t) => [t.id, t.pessoas.map((p) => {
      const item = { id: p.id, nota: p.nota || '' };
      for (const k of CAMPOS_HORARIO) if (p[k]) item[k] = p[k];
      return item;
    })])),
    grupos: Object.fromEntries(conteudo.grupos.map((g) => [g.id, g.linhas.map((l) => ({ id: l.id, valores: l.valores || {} }))])),
  };
}

/**
 * Cópia exata para outra data: tudo igual (pessoas, folgas, observações), mesmo quem
 * estaria de folga no novo dia. Só a data, o feriado e o horário dos turnos seguem a nova data.
 */
export function copiarDiaExato(origem, data, ctx) {
  const novo = structuredClone(origem);
  const base = conteudoVazio(data, ctx);
  novo.data = data;
  novo.feriado = base.feriado;
  for (const t of novo.turnos) {
    const b = base.turnos.find((x) => x.id === t.id);
    if (b) Object.assign(t, { nome: b.nome, entrada: b.entrada, saida: b.saida, intervalo: b.intervalo });
  }
  return novo;
}

/**
 * Copia a escala de um dia para outra data: mesmas pessoas nos mesmos lugares e na mesma ordem,
 * com os horários próprios, valores dos blocos, folgas marcadas à mão e observações.
 * Os turnos usam o horário da nova data (ex.: domingo) e quem não pode trabalhar nela
 * (folga, férias, afastamento) vai para "Folgas" e é devolvido em `fora`.
 */
export function copiarDia(origem, data, ctx) {
  const conteudo = gerarDia(data, { ...ctx, padrao: conteudoParaPadrao(origem) });
  const ficou = locais(conteudo);
  const fora = [];
  for (const id of new Set([...origem.turnos.flatMap((t) => t.pessoas), ...origem.grupos.flatMap((g) => g.linhas)].map((p) => p.id))) {
    const f = conteudo.folgas.find((x) => x.id === id);
    if (f) fora.push({ id, nome: f.nome, motivo: f.motivo });
  }
  // Folgas marcadas à mão no dia copiado continuam, se a pessoa estiver livre na nova data.
  for (const f of origem.folgas || []) {
    if (f.motivo?.tipo !== 'manual' || ficou.has(f.id)) continue;
    const c = (ctx.colaboradores || []).find((x) => x.id === f.id);
    if (c && naEquipe(c, data)) conteudo.folgas.push({ id: f.id, nome: c.nome, motivo: f.motivo });
  }
  conteudo.folgas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  conteudo.observacoes = [...new Set([origem.observacoes, conteudo.observacoes].flatMap((o) => String(o || '').split('\n')).filter(Boolean))].join('\n');
  return { conteudo, fora };
}

// ───────────── Primeiros passos ─────────────
export function primeirosPassos(estado) {
  const padrao = estado.padrao || {};
  const pessoasNoPadrao = Object.values(padrao.turnos || {}).flat().length + Object.values(padrao.grupos || {}).flat().length;
  const ativos = (estado.colaboradores || []).filter((c) => c.ativo);
  const comRegra = new Set((estado.regras || []).map((r) => r.colaborador_id));
  return [
    { id: 'turnos', feito: (estado.turnos || []).length > 0, titulo: 'Cadastrar os turnos', texto: 'Os horários de trabalho, ex.: 08:00 – 16:20.', rota: '#/configurar/turnos' },
    { id: 'equipe', feito: ativos.length > 0, titulo: 'Cadastrar a equipe', texto: 'Nome e função de cada colaborador.', rota: '#/equipe' },
    { id: 'regras', feito: ativos.length > 0 && ativos.every((c) => comRegra.has(c.id)), titulo: 'Definir as regras de folga', texto: 'Dias fixos, ciclo ou turma 5×2 de cada pessoa.', rota: '#/equipe' },
    { id: 'padrao', feito: pessoasNoPadrao > 0, titulo: 'Montar o padrão da escala', texto: 'Quem trabalha em cada turno num dia comum.', rota: '#/configurar/padrao' },
    { id: 'gerar', feito: !!estado.temEscalaPublicada, titulo: 'Gerar e publicar o mês', texto: 'O sistema aplica as folgas e monta cada dia.', rota: '#/calendario' },
  ];
}

// ───────────── Folgas de cada pessoa (calendário e grade do mês) ─────────────
const AUSENCIAS = ['ferias', 'licenca', 'atestado'];

/**
 * Como a pessoa está no dia: usa a escala salva quando existe; senão, a regra (previsto).
 * @returns {{tipo: 'trabalha'|'folga'|'ausente'|'fora', motivo: null|{tipo, texto}, previsto: boolean, onde: string}}
 */
export function diaDaPessoa(colaborador, data, conteudo, ctx) {
  const classificar = (motivo) => (['inativo', 'contrato'].includes(motivo.tipo) ? 'fora' : AUSENCIAS.includes(motivo.tipo) ? 'ausente' : 'folga');
  if (conteudo) {
    const f = conteudo.folgas.find((x) => x.id === colaborador.id);
    if (f) {
      const motivo = f.motivo || { tipo: 'manual', texto: 'Folga marcada nesta escala' };
      return { tipo: classificar(motivo), motivo, previsto: false, onde: 'Folgas' };
    }
    const t = conteudo.turnos.find((x) => x.pessoas.some((p) => p.id === colaborador.id));
    const g = t ? null : conteudo.grupos.find((x) => x.linhas.some((l) => l.id === colaborador.id));
    if (t || g) return { tipo: 'trabalha', motivo: null, previsto: false, onde: t ? t.nome : g.nome };
  }
  const s = situacao(colaborador, data, ctx);
  if (s.disponivel) return { tipo: 'trabalha', motivo: null, previsto: true, onde: '' };
  return { tipo: classificar(s.motivo), motivo: s.motivo, previsto: true, onde: '' };
}

/** Horário da pessoa no padrão da escala: {entrada, intervalo, saida, local, ordem} ou null. */
export function horarioNoPadrao(colaboradorId, ctx) {
  const padrao = ctx.padrao || {};
  const turnos = turnosAtivos(ctx.turnos || []);
  let ordem = 0;
  for (const t of turnos) {
    for (const item of padrao.turnos?.[t.id] || []) {
      ordem++;
      if (item.id !== colaboradorId) continue;
      const e = excecaoDaPessoa(item);
      return { entrada: e.entrada || t.entrada.slice(0, 5), intervalo: e.intervalo || t.intervalo || '', saida: e.saida || t.saida.slice(0, 5), local: rotuloTurno(t), ordem };
    }
  }
  for (const g of gruposOrdenados(ctx.grupos || [])) {
    for (const item of padrao.grupos?.[g.id] || []) {
      ordem++;
      if (item.id === colaboradorId) return { entrada: '', intervalo: '', saida: '', local: g.nome, grupo: true, ordem };
    }
  }
  return null;
}
