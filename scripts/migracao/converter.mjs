// Converte o export JSON da versão antiga (scripts/migracao/exportar-antigo.sql)
// em um arquivo SQL de INSERTs para o projeto novo (supabase/migrations/001_inicial.sql).
// Sem dependências. Não acessa rede nem banco.
//
// Uso:
//   node scripts/migracao/converter.mjs export-antigo.json migracao.sql [--padrao=normal|5x2] [--inicio=AAAA-MM-DD]
//        [--previa=previa.html] [--previa-inicio=AAAA-MM-DD] [--semanas=6]
//
// Mapeamento e decisões: scripts/migracao/README.md.

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dataValida, diaSemana, hojeISO } from '../../js/regras.js';
import { gerarPrevia, domingoDaSemana } from './previa.mjs';

export const INICIO_PADRAO = '2000-01-01';
const INTERVALO_5X2 = 21; // fixo na versão antiga
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

// ───────────── Utilidades ─────────────
const normalizar = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const limpar = (s) => String(s ?? '').replace(/\u0000/g, '').replace(/\s+/g, ' ').trim();
const cortar = (s, max) => {
  const t = limpar(s);
  return t.length > max ? t.slice(0, max).trim() : t;
};
const vazio = (v) => v === undefined || v === null || v === '' || v === 'undefined' || v === 'null';
const soData = (v) => (vazio(v) ? '' : String(v).slice(0, 10));

/** Igual ao parseJSONField da versão antiga: aceita objeto já pronto ou texto JSON. */
function lerJSON(valor, padrao) {
  if (vazio(valor)) return padrao;
  if (typeof valor !== 'string') return valor;
  try { return JSON.parse(valor); } catch { return padrao; }
}

/** UUID determinístico (formato v5) para o mesmo export gerar sempre o mesmo SQL. */
export function uuidDe(...partes) {
  const h = createHash('sha1').update(`escalas-v2-migracao|${partes.join('|')}`).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString('hex');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

function hora(v) {
  const m = /^(\d{1,2}):(\d{2})/.exec(limpar(v));
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return `${m[1].padStart(2, '0')}:${m[2]}`;
}
const nomesUnicos = (valor) => {
  const vistos = new Set();
  return String(valor || '').split(',').map((n) => n.trim()).filter((n) => {
    const k = normalizar(n);
    if (!k || vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
};

// ───────────── Leitura da versão antiga ─────────────
/** Regras de folga do cadastro antigo (mesma leitura de carregarFuncionariosNuvem). */
function regrasAntigas(f) {
  if (typeof f.folga_fixa === 'string' && f.folga_fixa.startsWith('[')) {
    const lista = lerJSON(f.folga_fixa, []);
    return Array.isArray(lista) ? lista.filter(Boolean) : [];
  }
  if (Array.isArray(f.folga_fixa)) return f.folga_fixa.filter(Boolean);
  const regras = [];
  if (!vazio(f.folga_fixa)) regras.push({ tipo: 'fixa', dia: String(f.folga_fixa) });
  if (!vazio(f.ciclo_dias) && !vazio(f.ciclo_data_base)) {
    const base = soData(f.ciclo_data_base);
    regras.push({ tipo: 'ciclo', dia: dataValida(base) ? String(diaSemana(base)) : '', intervalo: parseInt(f.ciclo_dias, 10), dataBase: base });
  }
  return regras;
}
const diasFixosAntigos = (regras) => [...new Set(regras.filter((r) => r?.tipo === 'fixa')
  .map((r) => Number(r.dia)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);

function config(obj) {
  if (!obj) return null;
  const lista = (v) => { const x = lerJSON(v, []); return Array.isArray(x) ? x : []; };
  const alertas = lerJSON(obj.cfg_alertas, {}) || {};
  return {
    turnos: lista(obj.cfg_turnos),
    tabelas: lista(obj.cfg_tabelas_extras),
    fiscais: lista(obj.cfg_fiscais_padrao),
    excecoes: lista(obj.cfg_excecoes_padrao),
    feriados: Array.isArray(alertas.feriados) ? alertas.feriados : [],
    turmas5x2: Array.isArray(alertas.turmas5x2) ? alertas.turmas5x2 : [],
  };
}

// Igual a diaFolgaCasada da versão antiga.
const diaMantidoAntigo = (t) => Number(t.diaMantido ?? (t.id === 'a' ? 4 : t.id === 'b' ? 5 : t.dias?.[1]));
// Igual a regraTabelaExtra: tabela cujos membros seguem regras próprias (ex.: Jovem Aprendiz).
const tabelaRegraPropria = (t) => (['5x2', 'propria'].includes(t?.regraEscala) ? t.regraEscala === 'propria'
  : /\b(jovem aprendiz|jovens aprendizes)\b/.test(normalizar(t?.titulo)));
const fonteFolgas = (turma, id) => (turma?.usarFixasCadastro?.map(String).includes(id) ? 'cadastro'
  : turma?.folgasFixasDomSeg?.map(String).includes(id) ? 'anterior' : 'turma');

// ───────────── Conversão ─────────────
/**
 * @param {object} exp export JSON da versão antiga
 * @param {{padrao?: 'normal'|'5x2', inicio?: string, hoje?: string}} opcoes
 * @returns {{modelo: object, avisos: string[], sql: string}}
 */
export function converter(exp, opcoes = {}) {
  if (!exp || !Array.isArray(exp.funcionarios)) throw new Error('Export inválido: falta a lista "funcionarios". Gere o arquivo com scripts/migracao/exportar-antigo.sql.');
  const origemPadrao = opcoes.padrao || 'normal';
  if (!['normal', '5x2'].includes(origemPadrao)) throw new Error('--padrao deve ser "normal" ou "5x2".');
  const inicioOpcao = opcoes.inicio || INICIO_PADRAO;
  if (!dataValida(inicioOpcao)) throw new Error('--inicio deve ser uma data AAAA-MM-DD.');

  const avisos = [];
  const avisar = (texto) => avisos.push(texto);
  const cfgNormal = config(exp.config_normal);
  const cfg5x2 = config(exp.config_5x2);
  const cfgPadrao = origemPadrao === '5x2' ? cfg5x2 : cfgNormal;
  if (!cfgPadrao) avisar(`Configuração do modo ${origemPadrao} ausente no export: turnos, blocos e padrão ficam vazios.`);

  const m = { colaboradores: [], turmas: [], regras_folga: [], afastamentos: [], feriados: [], turnos: [], grupos: [], padrao: { turnos: {}, grupos: {} } };

  // Colaboradores
  const porIdAntigo = new Map();
  const porNome = new Map();
  for (const f of exp.funcionarios) {
    const idAntigo = String(f.id ?? '');
    const nome = cortar(f.nome, 80);
    if (!idAntigo || !nome) { avisar(`Cadastro antigo sem id ou nome ignorado (id "${idAntigo}").`); continue; }
    if (porIdAntigo.has(idAntigo)) { avisar(`Id antigo repetido "${idAntigo}": mantido só o primeiro (${porIdAntigo.get(idAntigo).nome}).`); continue; }
    if (limpar(f.nome).length > 80) avisar(`${nome}: nome cortado em 80 caracteres.`);
    const contrato = soData(f.data_limite);
    const c = { id: uuidDe('colaborador', idAntigo), nome, funcao: '', ativo: true, contrato_ate: dataValida(contrato) ? contrato : null, cor: corValida(f.cor) };
    if (contrato && !c.contrato_ate) avisar(`${nome}: data limite "${f.data_limite}" inválida, ignorada.`);
    m.colaboradores.push(c);
    const todas = regrasAntigas(f);
    const reg = { c, f, idAntigo, regras: todas.filter((r) => r.tipo !== 'agenda'), agendas: todas.filter((r) => r.tipo === 'agenda') };
    porIdAntigo.set(idAntigo, reg);
    const chave = normalizar(nome);
    if (porNome.has(chave)) avisar(`Nome repetido "${nome}": o padrão da escala antiga liga pessoas pelo nome; foi usado o primeiro cadastro.`);
    else porNome.set(chave, c);
  }

  // Afastamentos: férias, ausências e folgas extras
  for (const { c, f } of porIdAntigo.values()) {
    const fi = soData(f.ferias_ini), ff = soData(f.ferias_fim);
    if (dataValida(fi) && dataValida(ff) && ff >= fi) m.afastamentos.push({ colaborador_id: c.id, tipo: 'ferias', inicio: fi, fim: ff, feriado_ref: null, observacao: '' });
    else if (fi || ff) avisar(`${c.nome}: férias incompletas ou inválidas (${fi || '?'} a ${ff || '?'}), não migradas.`);

    const ausencias = lerJSON(f.json_excecoes, []);
    for (const a of Array.isArray(ausencias) ? ausencias : []) {
      const ini = soData(a?.ini), fim = soData(a?.fim) || ini;
      if (!dataValida(ini) || !dataValida(fim) || fim < ini) { avisar(`${c.nome}: ausência com datas inválidas (${ini} a ${fim}), não migrada.`); continue; }
      const motivo = limpar(a.motivo);
      const tipo = tipoAusencia(motivo);
      if (!tipo.certo) avisar(`${c.nome}: ausência "${motivo || 'sem motivo'}" (${ini} a ${fim}) migrada como licença. Confirme o tipo.`);
      const obs = /^atestado \/ aus[eê]ncia$/i.test(motivo) ? '' : cortar(motivo, 200);
      m.afastamentos.push({ colaborador_id: c.id, tipo: tipo.tipo, inicio: ini, fim, feriado_ref: null, observacao: obs });
    }

    const extras = lerJSON(f.folgas_extras, []);
    for (const item of Array.isArray(extras) ? extras : []) {
      const e = typeof item === 'string' ? { data: item } : item || {};
      const data = soData(e.data);
      if (!dataValida(data)) { avisar(`${c.nome}: folga extra com data inválida "${e.data}", não migrada.`); continue; }
      const ref = soData(e.feriadoRef);
      const desc = limpar(e.desc);
      m.afastamentos.push({
        colaborador_id: c.id, tipo: 'folga_extra', inicio: data, fim: data,
        feriado_ref: dataValida(ref) ? ref : null,
        observacao: !desc || normalizar(desc) === 'folga extra' ? '' : cortar(desc, 200),
      });
    }
  }

  // Feriados: união dos dois modos
  const feriados = new Map();
  for (const [modo, cfg] of [['normal', cfgNormal], ['5x2', cfg5x2]]) {
    for (const fer of cfg?.feriados || []) {
      const data = soData(fer?.data), nome = cortar(fer?.nome, 60);
      if (!dataValida(data) || !nome) continue;
      const atual = feriados.get(data);
      if (atual && normalizar(atual.nome) !== normalizar(nome)) avisar(`Feriado ${data} tem nomes diferentes nos modos ("${atual.nome}" e "${nome}" no ${modo}); mantido "${atual.nome}".`);
      if (!atual) feriados.set(data, { data, nome });
    }
  }
  m.feriados = [...feriados.values()].sort((a, b) => a.data.localeCompare(b.data));
  for (const a of m.afastamentos) {
    if (a.feriado_ref && !feriados.has(a.feriado_ref)) {
      const c = m.colaboradores.find((x) => x.id === a.colaborador_id);
      avisar(`${c.nome}: folga extra de ${a.inicio} compensa o feriado ${a.feriado_ref}, que não está cadastrado. A referência foi mantida.`);
    }
  }

  // Turmas 5×2 e regras de folga.
  // A versão publicada da escala antiga usa só a ÚLTIMA configuração de turmas salva,
  // para todas as datas; as anteriores ficam apenas como histórico.
  const vigencias = (cfg5x2?.turmas5x2 || []).filter((v) => dataValida(v?.inicio) && Array.isArray(v.turmas))
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
  const atual = vigencias.at(-1);
  if (vigencias.length > 1) avisar(`Turmas 5×2: usada a configuração salva por último (${atual.inicio}), que a escala antiga aplica a todas as datas; ${vigencias.length - 1} configuração(ões) anterior(es) ficaram de fora.`);
  const turmaPorIdAntigo = new Map();
  const nomesTurma = new Set();
  for (const t of atual?.turmas || []) {
    const chave = String(t.id ?? normalizar(t.nome));
    let nome = cortar(t.nome, 40) || 'Turma', n = 2;
    while (nomesTurma.has(normalizar(nome))) nome = `${cortar(t.nome, 36) || 'Turma'} (${n++})`;
    nomesTurma.add(normalizar(nome));
    const dias = [...new Set((t.dias || []).map(Number))].sort((a, b) => a - b);
    const versao = { inicio: inicioOpcao, dias, dia_mantido: diaMantidoAntigo(t), intervalo_domingo: INTERVALO_5X2 };
    if (dias.length !== 2 || dias.includes(0) || !dias.includes(versao.dia_mantido)) {
      avisar(`Turma "${nome}": folgas ${dias.map((d) => DIAS[d]).join(' e ') || 'vazias'} e dia mantido ${DIAS[versao.dia_mantido] ?? '?'} fogem da regra da v2 (dois dias de segunda a sábado). Confira a turma.`);
    }
    if (t.diaMantido == null) avisar(`Turma "${nome}": sem "dia mantido" salvo; usado o padrão da versão antiga (${DIAS[versao.dia_mantido]}). Confira.`);
    const turma = { id: uuidDe('turma', chave), nome, versoes: [versao] };
    m.turmas.push(turma);
    for (const id of t.membros || []) {
      if (!porIdAntigo.has(String(id))) avisar(`${nome} cita o colaborador de id antigo "${id}", que não existe no cadastro.`);
      turmaPorIdAntigo.set(String(id), { antiga: t, nova: turma });
    }
  }
  const aprendizes = new Set((cfg5x2?.tabelas || []).filter(tabelaRegraPropria)
    .flatMap((t) => (t.defaultRows || []).map((row) => normalizar(row?.[t.colunas?.[0]]))).filter(Boolean));
  const hoje = soData(opcoes.hoje) || soData(exp.exportado_em) || hojeISO();
  const fora5x2 = [];

  for (const { c, idAntigo, regras, agendas } of porIdAntigo.values()) {
    const vinculo = turmaPorIdAntigo.get(idAntigo);
    const aprendiz = aprendizes.has(normalizar(c.nome));
    const agenda = agendaVigente5x2(agendas);
    if (agendas.some((a) => a.modo === 'normal')) avisar(`${c.nome}: regra própria do modo Normal ignorada (vale a do 5×2).`);
    let linhas;
    if (agenda?.regime === 'fixa') {
      const dias = [...new Set((agenda.dias || []).map(Number))].filter((d) => d >= 0 && d <= 6).sort((a, b) => a - b);
      linhas = dias.length ? [{ inicio: inicioOpcao, regra: { dias_fixos: dias } }] : [];
    } else if (agenda?.regime === 'ciclo' && vinculo && !aprendiz) {
      linhas = regraDaTurma(c, vinculo, soData(agenda.dataBase), Number(agenda.intervalo), inicioOpcao, hoje, avisar);
    } else if (agenda?.regime === 'ciclo') {
      const base = soData(agenda.dataBase), intervalo = Number(agenda.intervalo);
      if (!dataValida(base) || !(intervalo >= 1 && intervalo <= 365)) {
        avisar(`${c.nome}: ciclo 5×2 inválido (${agenda.dataBase}, ${agenda.intervalo}); usada a regra do modo Normal.`);
        linhas = linhaNormal(c, regras, inicioOpcao, avisar);
      } else {
        // Sem turma: domingo pelo ciclo e, nos outros dias, as folgas fixas do cadastro.
        linhas = [{ inicio: inicioOpcao, regra: { dias_fixos: diasFixosAntigos(regras).filter((d) => d !== 0), ciclo_base: base, ciclo_intervalo: intervalo } }];
      }
    } else if (vinculo && (!aprendiz || fonteFolgas(vinculo.antiga, idAntigo) !== 'turma')) {
      const t = vinculo.antiga;
      const fonte = fonteFolgas(t, idAntigo);
      const cadastro = diasFixosAntigos(regras);
      if (fonte === 'anterior') linhas = [{ inicio: inicioOpcao, regra: { dias_fixos: [0, 1] } }];
      else if (fonte === 'cadastro' && cadastro.length) linhas = [{ inicio: inicioOpcao, regra: { dias_fixos: cadastro } }];
      else {
        let ref = soData(t.referencias?.[idAntigo]);
        if (!dataValida(ref) || diaSemana(ref) !== 0) {
          ref = regras.map((r) => r?.tipo === 'ciclo' && String(r.dia) === '0' ? soData(r.dataBase) : '')
            .find((d) => dataValida(d) && diaSemana(d) === 0) || '';
        }
        linhas = regraDaTurma(c, vinculo, ref, 7 * Number(t.ciclosSemanas?.[idAntigo] ?? 3), inicioOpcao, hoje, avisar);
      }
    } else {
      linhas = linhaNormal(c, regras, inicioOpcao, avisar);
      if (vigencias.length && !aprendiz) fora5x2.push(c.nome);
    }
    for (const { inicio, regra: r } of linhas) {
      m.regras_folga.push({
        colaborador_id: c.id, inicio, turma_id: r.turma_id || null, dias_fixos: r.dias_fixos || [],
        ciclo_base: r.ciclo_base || null, ciclo_intervalo: r.turma_id ? null : (r.ciclo_intervalo || null),
      });
    }
  }
  if (fora5x2.length) avisar(`Fora da escala 5×2 (sem turma, sem regra 5×2 e fora da tabela de regras próprias): ${fora5x2.join(', ')}. Migrados com a regra do modo Normal; se não trabalham mais, desative na v2 depois de importar.`);

  // Turnos, blocos e padrão (de um único modo)
  if (cfgPadrao) montarLayout(m, cfgPadrao, porNome, avisar);
  const outro = origemPadrao === '5x2' ? cfgNormal : cfg5x2;
  if (outro && (outro.turnos.some((t) => nomesUnicos(t.defaultPessoas).length) || outro.fiscais.length || outro.tabelas.some((t) => t.defaultRows?.length))) {
    avisar(`O modo ${origemPadrao === '5x2' ? 'Normal' : '5×2'} também tinha turnos/padrão próprios; não foram migrados (use --padrao=${origemPadrao === '5x2' ? 'normal' : '5x2'} para trocar).`);
  }

  return { modelo: m, avisos, sql: gerarSQL(m, avisos, { origemPadrao, exportadoEm: exp.exportado_em }) };
}

function tipoAusencia(motivo) {
  const t = normalizar(motivo);
  if (!t || /atestad|medic|doenc|saude|consulta/.test(t)) return { tipo: 'atestado', certo: true };
  if (/ferias/.test(t)) return { tipo: 'ferias', certo: true };
  if (/licen|matern|patern|afastament|inss/.test(t)) return { tipo: 'licenca', certo: true };
  return { tipo: 'licenca', certo: false };
}

/** Regra própria 5×2 (tipo "agenda") que a escala publicada usa: a de maior início, em qualquer data. */
function agendaVigente5x2(agendas) {
  let ativa = null;
  for (const a of agendas) if ((a.modo === '5x2' || a.modo === 'ambos') && (!ativa || String(a.inicio) >= String(ativa.inicio))) ativa = a;
  return ativa && ativa.regime !== 'anterior' ? ativa : null;
}

const linhaNormal = (c, regras, inicio, avisar) => {
  const r = regraNormal(c, regras, avisar);
  return r ? [{ inicio, regra: r }] : [];
};

/** Regra do modo Normal: dias fixos + no máximo um ciclo. null = sem folgas automáticas. */
function regraNormal(c, regras, avisar) {
  const dias_fixos = diasFixosAntigos(regras);
  const ciclos = [];
  for (const r of regras.filter((x) => x?.tipo === 'ciclo')) {
    const base = soData(r.dataBase), intervalo = parseInt(r.intervalo, 10), dia = Number(r.dia);
    if (!dataValida(base) || !(intervalo >= 1 && intervalo <= 365)) { avisar(`${c.nome}: ciclo com data-base ou intervalo inválido (${r.dataBase}, ${r.intervalo}), ignorado.`); continue; }
    // Na versão antiga o ciclo só dá folga quando o dia da semana também bate.
    if (intervalo % 7 === 0 && diaSemana(base) !== dia) { avisar(`${c.nome}: ciclo de ${intervalo} dias com data-base ${base} (${DIAS[diaSemana(base)]}) e dia ${DIAS[dia] ?? r.dia} nunca dava folga na versão antiga; ignorado.`); continue; }
    if (intervalo % 7 !== 0) avisar(`${c.nome}: ciclo de ${intervalo} dias não é múltiplo de 7; a versão antiga só folgava quando também caía em ${DIAS[dia] ?? '?'}, a v2 folga em todo dia do ciclo. Confira.`);
    ciclos.push({ ciclo_base: base, ciclo_intervalo: intervalo });
  }
  if (ciclos.length > 1) avisar(`${c.nome}: ${ciclos.length} ciclos cadastrados; a v2 aceita um. Migrado o primeiro (${ciclos[0].ciclo_intervalo} dias desde ${ciclos[0].ciclo_base}).`);
  if (!dias_fixos.length && !ciclos.length) return null;
  return { dias_fixos, ...(ciclos[0] || {}) };
}

/**
 * Pessoa numa turma com domingo de referência (mesma lógica de regraTurma da versão antiga).
 * Antes do domingo de referência a versão antiga não dava folga de domingo, só os dias da turma;
 * se a referência ainda não chegou, isso vira uma regra de dias fixos até ela.
 */
function regraDaTurma(c, vinculo, ref, intervalo, inicio, hoje, avisar) {
  const turma = vinculo.nova;
  const dias = turma.versoes[0].dias;
  if (!dataValida(ref) || diaSemana(ref) !== 0) {
    avisar(`${c.nome}: na ${turma.nome} sem domingo de referência. A v2 exige um; migrado como folga fixa ${dias.map((d) => DIAS[d]).join(' e ')} sem domingos. Defina o domingo na ficha da pessoa.`);
    return [{ inicio, regra: { dias_fixos: dias } }];
  }
  if (intervalo !== INTERVALO_5X2) avisar(`${c.nome}: ciclo de domingos de ${intervalo} dias, mas na v2 o intervalo é da turma (${INTERVALO_5X2} dias). Confira.`);
  const regraTurma = { turma_id: turma.id, dias_fixos: [], ciclo_base: ref };
  if (ref <= hoje || ref <= inicio) return [{ inicio, regra: regraTurma }];
  return [{ inicio, regra: { dias_fixos: dias } }, { inicio: ref, regra: regraTurma }];
}

function montarLayout(m, cfg, porNome, avisar) {
  const idPessoa = (nome, onde) => {
    const c = porNome.get(normalizar(nome));
    if (!c) avisar(`Padrão (${onde}): "${limpar(nome)}" não corresponde a nenhum cadastro; ignorado.`);
    return c?.id;
  };
  const usados = new Map();
  const marcar = (id, onde) => {
    if (usados.has(id)) avisar(`Padrão: ${m.colaboradores.find((c) => c.id === id).nome} aparece em ${usados.get(id)} e em ${onde}; a v2 coloca só no primeiro.`);
    else usados.set(id, onde);
  };

  // Exceções de horário viram os campos entrada/intervalo/saída da pessoa no turno.
  const notas = new Map();
  for (const e of cfg.excecoes) {
    const horario = Object.fromEntries([['entrada', hora(e.ent)], ['saida', hora(e.sai)], ['intervalo', cortar(limpar(e.int), 30)]].filter(([, v]) => v));
    if (!Object.keys(horario).length) continue;
    for (const nome of nomesUnicos(e.nomes || e.nome)) notas.set(normalizar(nome), { horario, nome });
  }

  cfg.turnos.forEach((t, i) => {
    const entrada = hora(t.ent), saida = hora(t.sai);
    const nome = cortar(t.nome, 40);
    if (!entrada || !saida) { avisar(`Turno "${nome || t.id}" sem horário de entrada/saída válido; não migrado.`); return; }
    const periodo = t.periodo === 'tarde_noite' ? 'tarde' : t.periodo === 'manha' ? 'manha' : (Number.parseInt(entrada, 10) < 11 ? 'manha' : 'tarde');
    const id = uuidDe('turno', t.id ?? i);
    m.turnos.push({ id, nome, entrada, saida, periodo, ordem: i + 1, ativo: true, intervalo: cortar(t.int, 30) });
    m.padrao.turnos[id] = [];
    for (const nomePessoa of nomesUnicos(t.defaultPessoas)) {
      const pid = idPessoa(nomePessoa, nome || entrada);
      if (!pid) continue;
      marcar(pid, `turno ${nome || entrada}`);
      const proprio = Object.entries(notas.get(normalizar(nomePessoa))?.horario || {})
        .filter(([k, v]) => v !== ({ entrada, saida, intervalo: cortar(t.int, 30) })[k]);
      m.padrao.turnos[id].push({ id: pid, nota: '', ...Object.fromEntries(proprio) });
    }
  });
  for (const [chave, { nome }] of notas) {
    const pid = porNome.get(chave)?.id;
    if (!pid || !Object.values(m.padrao.turnos).flat().some((p) => p.id === pid)) avisar(`Exceção de horário de "${nome}" não corresponde a ninguém do padrão dos turnos; descartada.`);
  }

  // Fiscais: bloco da primeira folha.
  const fiscais = { id: uuidDe('grupo', 'fiscais'), nome: 'Fiscais', colunas: ['Horário', 'Intervalo'], pagina: 1, ordem: 1 };
  m.grupos.push(fiscais);
  m.padrao.grupos[fiscais.id] = [];
  for (const f of cfg.fiscais) {
    const pid = idPessoa(f.nome, 'Fiscais');
    if (!pid) continue;
    marcar(pid, 'Fiscais');
    const ent = hora(f.ent), sai = hora(f.sai);
    m.padrao.grupos[fiscais.id].push({ id: pid, valores: limparValores({ Horário: ent && sai ? `${ent} – ${sai}` : (ent || sai || ''), Intervalo: limpar(f.int) }) });
  }

  // Tabelas extras: blocos da segunda folha. A primeira coluna era o nome.
  cfg.tabelas.forEach((t, i) => {
    const nome = cortar(t.titulo, 40) || `Tabela ${i + 1}`;
    const todas = (t.colunas || []).map((x) => limpar(x));
    const colNome = t.colunas?.[0];
    let colunas = [...new Set(todas.slice(1).filter(Boolean).map((x) => cortar(x, 40)))];
    if (colunas.length > 6) { avisar(`Tabela "${nome}": ${colunas.length} colunas; a v2 aceita 6. Mantidas: ${colunas.slice(0, 6).join(', ')}.`); colunas = colunas.slice(0, 6); }
    const g = { id: uuidDe('grupo', t.id ?? i), nome, colunas, pagina: 2, ordem: i + 2 };
    m.grupos.push(g);
    m.padrao.grupos[g.id] = [];
    for (const row of t.defaultRows || []) {
      const pid = idPessoa(row?.[colNome], nome);
      if (!pid) continue;
      marcar(pid, nome);
      const valores = {};
      (t.colunas || []).slice(1).forEach((col) => {
        const k = cortar(col, 40);
        if (colunas.includes(k) && !vazio(row[col])) valores[k] = cortar(row[col], 40);
      });
      m.padrao.grupos[g.id].push({ id: pid, valores });
    }
  });
}
const limparValores = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v).map(([k, v]) => [k, cortar(v, 40)]));

// ───────────── SQL ─────────────
const lit = (v) => {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  return `'${String(v).replace(/\u0000/g, '').replace(/'/g, "''")}'`;
};
const smallintArr = (a) => `'{${a.join(',')}}'::smallint[]`;
const textArr = (a) => (a.length ? `array[${a.map(lit).join(', ')}]::text[]` : `'{}'::text[]`);
const jsonb = (o) => `${lit(JSON.stringify(o))}::jsonb`;

function inserir(tabela, colunas, linhas, valores) {
  if (!linhas.length) return `-- ${tabela}: nada a inserir.`;
  return `insert into public.${tabela} (${colunas.join(', ')}) values\n${linhas.map((l) => `  (${valores(l).join(', ')})`).join(',\n')};`;
}

/** Cor do nome na impressão: '#rrggbb' em minúsculas; preto, vazio ou inválido = '' (cor padrão). */
function corValida(cor) {
  const v = limpar(cor).toLowerCase();
  return /^#[0-9a-f]{6}$/.test(v) && v !== '#000000' ? v : '';
}

export function gerarSQL(m, avisos, info = {}) {
  const comentario = (t) => `-- ${String(t).replace(/[\r\n]+/g, ' ')}`;
  return [
    '-- Migração de cadastros: versão antiga → Escalas v2.',
    `-- Gerado por scripts/migracao/converter.mjs${info.exportadoEm ? ` a partir do export de ${info.exportadoEm}` : ''}. Turnos e padrão: modo ${info.origemPadrao || 'normal'}.`,
    '-- Executar UMA vez no SQL Editor do projeto novo, depois de supabase/migrations/001 a 004.',
    '-- Tudo ou nada: qualquer erro desfaz a transação inteira.',
    `-- Totais: ${m.colaboradores.length} colaboradores, ${m.regras_folga.length} regras de folga, ${m.turmas.length} turmas, ${m.afastamentos.length} afastamentos, ${m.feriados.length} feriados, ${m.turnos.length} turnos, ${m.grupos.length} blocos.`,
    avisos.length ? `--\n-- Avisos para conferir (${avisos.length}):\n${avisos.map(comentario).join('\n')}` : '-- Nenhum aviso.',
    '',
    'begin;',
    '',
    'do $migracao$',
    'begin',
    '  if exists (select 1 from public.colaboradores) or exists (select 1 from public.turmas)',
    '     or exists (select 1 from public.turnos) or exists (select 1 from public.grupos)',
    '     or exists (select 1 from public.feriados) or exists (select 1 from public.afastamentos) then',
    "    raise exception 'O projeto novo já tem cadastros. A migração só roda num projeto vazio.';",
    '  end if;',
    "  if (select count(*) from information_schema.columns where table_schema = 'public'",
    "      and ((table_name = 'turnos' and column_name = 'intervalo') or (table_name = 'colaboradores' and column_name = 'cor'))) < 2 then",
    "    raise exception 'Rode antes supabase/migrations/004_impressao_classica.sql.';",
    '  end if;',
    'end $migracao$;',
    '',
    inserir('colaboradores', ['id', 'nome', 'funcao', 'ativo', 'contrato_ate', 'cor'], m.colaboradores,
      (c) => [lit(c.id), lit(c.nome), lit(c.funcao), lit(c.ativo), c.contrato_ate ? `${lit(c.contrato_ate)}::date` : 'null', lit(c.cor)]),
    '',
    inserir('turmas', ['id', 'nome', 'versoes'], m.turmas, (t) => [lit(t.id), lit(t.nome), jsonb(t.versoes)]),
    '',
    inserir('regras_folga', ['colaborador_id', 'inicio', 'turma_id', 'dias_fixos', 'ciclo_base', 'ciclo_intervalo'], m.regras_folga,
      (r) => [lit(r.colaborador_id), `${lit(r.inicio)}::date`, lit(r.turma_id), smallintArr(r.dias_fixos),
        r.ciclo_base ? `${lit(r.ciclo_base)}::date` : 'null', lit(r.ciclo_intervalo)]),
    '',
    inserir('afastamentos', ['colaborador_id', 'tipo', 'inicio', 'fim', 'feriado_ref', 'observacao'], m.afastamentos,
      (a) => [lit(a.colaborador_id), lit(a.tipo), `${lit(a.inicio)}::date`, `${lit(a.fim)}::date`,
        a.feriado_ref ? `${lit(a.feriado_ref)}::date` : 'null', lit(a.observacao)]),
    '',
    inserir('feriados', ['data', 'nome'], m.feriados, (f) => [`${lit(f.data)}::date`, lit(f.nome)]),
    '',
    inserir('turnos', ['id', 'nome', 'entrada', 'saida', 'periodo', 'ordem', 'ativo', 'intervalo'], m.turnos,
      (t) => [lit(t.id), lit(t.nome), `${lit(t.entrada)}::time`, `${lit(t.saida)}::time`, lit(t.periodo), lit(t.ordem), lit(t.ativo), lit(t.intervalo)]),
    '',
    inserir('grupos', ['id', 'nome', 'colunas', 'pagina', 'ordem'], m.grupos,
      (g) => [lit(g.id), lit(g.nome), textArr(g.colunas), lit(g.pagina), lit(g.ordem)]),
    '',
    `insert into public.padrao (id, conteudo) values (1, ${jsonb(m.padrao)})`,
    '  on conflict (id) do update set conteudo = excluded.conteudo;',
    '',
    'commit;',
    '',
  ].join('\n');
}

// ───────────── Linha de comando ─────────────
function principal(args) {
  const opcoes = {};
  const arquivos = [];
  for (const a of args) {
    const m = /^--(padrao|inicio|previa|previa-inicio|semanas)=(.+)$/.exec(a);
    if (m) opcoes[m[1]] = m[2];
    else if (a.startsWith('--')) throw new Error(`Opção desconhecida: ${a}`);
    else arquivos.push(a);
  }
  if (arquivos.length !== 2) {
    console.error('Uso: node scripts/migracao/converter.mjs export-antigo.json migracao.sql [--padrao=normal|5x2] [--inicio=AAAA-MM-DD] [--previa=previa.html] [--previa-inicio=AAAA-MM-DD] [--semanas=6]');
    process.exit(2);
  }
  const texto = readFileSync(arquivos[0], 'utf8').replace(/^﻿/, '').trim();
  let exp = JSON.parse(texto);
  if (typeof exp === 'string') exp = JSON.parse(exp); // célula copiada com aspas
  if (Array.isArray(exp) && exp[0]?.export) exp = typeof exp[0].export === 'string' ? JSON.parse(exp[0].export) : exp[0].export;
  const previaInicio = opcoes['previa-inicio'] || hojeISO();
  const semanas = Number(opcoes.semanas || 6);
  if (opcoes.previa && (!dataValida(previaInicio) || !(Number.isInteger(semanas) && semanas >= 1 && semanas <= 26))) {
    throw new Error('--previa-inicio deve ser AAAA-MM-DD e --semanas um número de 1 a 26.');
  }
  const { modelo, avisos, sql } = converter(exp, { padrao: opcoes.padrao, inicio: opcoes.inicio });
  writeFileSync(arquivos[1], sql, 'utf8');
  console.log(`SQL gravado em ${arquivos[1]}: ${modelo.colaboradores.length} colaboradores, ${modelo.regras_folga.length} regras, ${modelo.turmas.length} turmas, ${modelo.afastamentos.length} afastamentos, ${modelo.feriados.length} feriados, ${modelo.turnos.length} turnos, ${modelo.grupos.length} blocos.`);
  if (opcoes.previa) {
    const inicio = domingoDaSemana(previaInicio);
    writeFileSync(opcoes.previa, gerarPrevia(modelo, avisos, { inicio, semanas }), 'utf8');
    console.log(`Prévia de ${semanas} semana(s) a partir de ${inicio} gravada em ${opcoes.previa}. Abra no navegador e compare com a escala real.`);
  }
  if (avisos.length) {
    console.log(`\n${avisos.length} aviso(s) para conferir (também estão no topo do SQL):`);
    for (const a of avisos) console.log(`- ${a}`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try { principal(process.argv.slice(2)); } catch (e) { console.error(`Erro: ${e.message}`); process.exit(1); }
}
