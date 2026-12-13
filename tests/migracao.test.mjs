// Testes do conversor de migração (scripts/migracao/converter.mjs) com dados fictícios.
// Não acessa rede nem banco: valida o SQL contra o esquema de supabase/migrations/ (create table + add column)
// e confere as folgas resultantes com as regras da v2 (js/regras.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { converter } from '../scripts/migracao/converter.mjs';
import { calcularPrevia, gerarPrevia } from '../scripts/migracao/previa.mjs';
import { situacao } from '../js/regras.js';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const exportFicticio = () => JSON.parse(readFileSync(join(raiz, 'tests/migracao/export-ficticio.json'), 'utf8'));
const r = converter(exportFicticio());
const m = r.modelo;
const pessoa = (nome) => m.colaboradores.find((c) => c.nome === nome);
const ctx = { ...m, regras: m.regras_folga };
const sit = (nome, data) => situacao(pessoa(nome), data, ctx);

// ───────────── Leitura do esquema novo ─────────────
function esquema() {
  const pasta = join(raiz, 'supabase/migrations');
  const sql = readdirSync(pasta).filter((a) => a.endsWith('.sql')).sort().map((a) => readFileSync(join(pasta, a), 'utf8')).join('\n');
  const tabelas = {};
  for (const [, nome, corpo] of sql.matchAll(/create table public\.(\w+) \(([\s\S]*?)\n\);/g)) {
    const colunas = {};
    for (const linha of corpo.split('\n')) {
      const mm = /^\s+(\w+)\s+([a-z]+(?:\[\])?)/.exec(linha);
      if (!mm || ['unique', 'check', 'primary'].includes(mm[1])) continue;
      colunas[mm[1]] = { tipo: mm[2], obrigatoria: /not null/.test(linha) && !/default/.test(linha) };
    }
    tabelas[nome] = colunas;
  }
  for (const [, nome, coluna] of sql.matchAll(/alter table public\.(\w+)\s+add column (?:if not exists )?(\w+)/g)) {
    tabelas[nome][coluna] = { obrigatoria: false };
  }
  return tabelas;
}

/** Divide o SQL em comandos, respeitando aspas, $tag$ e comentários. */
function comandos(sql) {
  const lista = [];
  let atual = '', i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    if (ch === '-' && sql[i + 1] === '-') { const fim = sql.indexOf('\n', i); i = fim < 0 ? sql.length : fim + 1; continue; }
    if (ch === "'") {
      let j = i + 1;
      for (;;) {
        if (j >= sql.length) throw new Error('aspas não fechadas');
        if (sql[j] === "'" && sql[j + 1] === "'") { j += 2; continue; }
        if (sql[j] === "'") break;
        j++;
      }
      atual += sql.slice(i, j + 1); i = j + 1; continue;
    }
    const tag = /^\$\w*\$/.exec(sql.slice(i));
    if (tag) {
      const fim = sql.indexOf(tag[0], i + tag[0].length);
      if (fim < 0) throw new Error('dollar-quote não fechado');
      atual += sql.slice(i, fim + tag[0].length); i = fim + tag[0].length; continue;
    }
    if (ch === ';') { if (atual.trim()) lista.push(atual.trim()); atual = ''; i++; continue; }
    atual += ch; i++;
  }
  assert.equal(atual.trim(), '', 'SQL termina sem ponto e vírgula');
  return lista;
}

/** Separa os itens de nível superior de "(a, b, (c, d))". */
function itens(texto) {
  const lista = [];
  let nivel = 0, atual = '', aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (ch === "'") aspas = !aspas;
    if (!aspas && (ch === '(' || ch === '[')) nivel++;
    if (!aspas && (ch === ')' || ch === ']')) nivel--;
    if (!aspas && nivel === 0 && ch === ',') { lista.push(atual.trim()); atual = ''; continue; }
    atual += ch;
  }
  if (atual.trim()) lista.push(atual.trim());
  return lista;
}

test('SQL: comandos válidos para o esquema das migrações', () => {
  const tabelas = esquema();
  const cmds = comandos(r.sql);
  assert.equal(cmds[0], 'begin');
  assert.equal(cmds.at(-1), 'commit');
  assert.match(cmds[1], /^do \$migracao\$[\s\S]*004_impressao_classica/, 'exige a migração 004');
  const inseridas = new Set();
  for (const cmd of cmds.filter((c) => c.startsWith('insert'))) {
    const mm = /^insert into public\.(\w+) \(([^)]*)\) values\s*([\s\S]*?)(\s+on conflict \(id\) do update set conteudo = excluded\.conteudo)?$/.exec(cmd);
    assert.ok(mm, `formato inesperado: ${cmd.slice(0, 80)}`);
    const [, tabela, cols, valores] = mm;
    const colunas = cols.split(',').map((c) => c.trim());
    assert.ok(tabelas[tabela], `tabela ${tabela} existe`);
    for (const c of colunas) assert.ok(tabelas[tabela][c], `${tabela}.${c} existe`);
    for (const [c, def] of Object.entries(tabelas[tabela])) {
      if (def.obrigatoria) assert.ok(colunas.includes(c), `${tabela}.${c} obrigatória está presente`);
    }
    for (const tupla of itens(valores)) {
      assert.match(tupla, /^\(.*\)$/s);
      assert.equal(itens(tupla.slice(1, -1)).length, colunas.length, `${tabela}: valores batem com colunas`);
    }
    inseridas.add(tabela);
  }
  for (const t of ['colaboradores', 'turmas', 'regras_folga', 'afastamentos', 'feriados', 'turnos', 'grupos', 'padrao']) {
    assert.ok(inseridas.has(t), `insere em ${t}`);
  }
  assert.ok(!/escalas \(/.test(r.sql), 'não migra escalas');
  assert.match(r.sql, /'Carla D''Ávila'/, 'escapa apóstrofo');
});

test('impressão clássica: cor das pessoas e intervalo dos turnos', () => {
  assert.equal(pessoa('Ana Teste').cor, '#ff0000');
  assert.equal(pessoa('Bruno Exemplo').cor, '#00b0f0', 'aparada e em minúsculas');
  assert.equal(pessoa("Carla D'Ávila").cor, '', 'inválida');
  assert.equal(pessoa('Davi Modelo').cor, '', 'vazia');
  assert.equal(pessoa('Eva Fictícia').cor, '', 'preto = cor padrão');
  const [t06, t12] = m.turnos;
  assert.ok(t06.intervalo.length <= 30 && t06.intervalo.length >= 25, 'cortado em até 30 caracteres');
  assert.ok(t06.intervalo.startsWith('11:00/13:00'));
  assert.equal(t12.intervalo, '15:00/17:00');
});

test('modelo respeita as restrições do esquema novo', () => {
  const ids = new Set(m.colaboradores.map((c) => c.id));
  const turmas = new Set(m.turmas.map((t) => t.id));
  for (const c of m.colaboradores) assert.ok(c.nome.length >= 1 && c.nome.length <= 80);
  assert.equal(new Set(m.turmas.map((t) => t.nome.toLowerCase())).size, m.turmas.length, 'nomes de turma únicos');
  const pares = new Set();
  for (const g of m.regras_folga) {
    assert.ok(ids.has(g.colaborador_id));
    const par = `${g.colaborador_id}|${g.inicio}`;
    assert.ok(!pares.has(par), 'unique (colaborador_id, inicio)');
    pares.add(par);
    assert.ok(g.dias_fixos.every((d) => d >= 0 && d <= 6));
    if (g.turma_id) { assert.ok(turmas.has(g.turma_id)); assert.ok(g.ciclo_base); }
    else assert.equal(g.ciclo_base === null, g.ciclo_intervalo === null);
  }
  for (const a of m.afastamentos) {
    assert.ok(ids.has(a.colaborador_id));
    assert.ok(['ferias', 'licenca', 'atestado', 'folga_extra'].includes(a.tipo));
    assert.ok(a.fim >= a.inicio);
    assert.ok(a.feriado_ref === null || a.tipo === 'folga_extra');
    assert.ok(a.observacao.length <= 200);
  }
  for (const t of m.turnos) assert.ok(['manha', 'tarde'].includes(t.periodo) && /^\d\d:\d\d$/.test(t.entrada));
  for (const g of m.grupos) assert.ok([1, 2].includes(g.pagina) && g.colunas.length <= 6);
  const turnos = new Set(m.turnos.map((t) => t.id));
  const grupos = new Set(m.grupos.map((g) => g.id));
  for (const [id, lista] of Object.entries(m.padrao.turnos)) { assert.ok(turnos.has(id)); lista.forEach((p) => assert.ok(ids.has(p.id))); }
  for (const [id, lista] of Object.entries(m.padrao.grupos)) { assert.ok(grupos.has(id)); lista.forEach((p) => assert.ok(ids.has(p.id))); }
});

test('turma 5×2: só a última configuração vale, referência explícita e agenda do 5×2', () => {
  const a = m.turmas.find((t) => t.nome === 'Turma A');
  assert.deepEqual(a.versoes, [{ inicio: '2000-01-01', dias: [2, 4], dia_mantido: 4, intervalo_domingo: 21 }]);
  assert.deepEqual(m.turmas.find((t) => t.nome === 'Turma B').versoes[0].dias, [3, 5], 'dias em ordem');
  assert.ok(r.avisos.some((a) => /configuração salva por último \(2026-12-06\).*1 configuração/.test(a)));
  assert.ok(r.avisos.some((a) => /"Turma A": sem "dia mantido"/.test(a)));
  // Ana: domingo 01/11 de folga; quinta 05/11 mantida; terça 03/11 trabalha; agenda do modo Normal ignorada.
  assert.equal(sit('Ana Teste', '2026-11-01').motivo.tipo, 'folga');
  assert.match(sit('Ana Teste', '2026-11-05').motivo.texto, /mantém só a quinta/);
  assert.ok(sit('Ana Teste', '2026-11-03').disponivel);
  assert.match(sit('Ana Teste', '2026-12-08').motivo.texto, /Folga semanal da Turma A/);
  assert.ok(r.avisos.some((a) => /Ana Teste: regra própria do modo Normal ignorada/.test(a)));
  // Eva: agenda 5×2 com domingo de referência futuro (20/12): antes, dias da turma sem domingo.
  assert.match(sit('Eva Fictícia', '2026-12-08').motivo.texto, /Folga fixa de terça/);
  assert.ok(sit('Eva Fictícia', '2026-11-29').disponivel);
  assert.equal(sit('Eva Fictícia', '2026-12-20').motivo.tipo, 'folga');
  assert.match(sit('Eva Fictícia', '2026-12-24').motivo.texto, /mantém só a quinta/);
});

test('turma 5×2: ciclo do cadastro, dias do cadastro, Dom/Seg, agenda fixa e fora da turma', () => {
  // Bruno: sem referência na turma; usa o ciclo de domingo (14/06) do cadastro, a cada 3 semanas.
  assert.equal(sit('Bruno Exemplo', '2026-12-20').motivo.tipo, 'folga');
  assert.match(sit('Bruno Exemplo', '2026-12-23').motivo.texto, /mantém só a quarta/);
  assert.match(sit('Bruno Exemplo', '2026-12-11').motivo.texto, /Folga semanal da Turma B/);
  // Fábio: "usar dias fixos do cadastro".
  assert.equal(m.regras_folga.filter((g) => g.colaborador_id === pessoa('Fábio Demo').id).length, 1);
  assert.match(sit('Fábio Demo', '2026-12-08').motivo.texto, /terça/);
  // Gil: exceção Dom/Seg; Júlia: agenda 5×2 de dias fixos (Dom/Seg), ignora a quarta do cadastro.
  assert.match(sit('Gil Amostra', '2026-12-07').motivo.texto, /segunda/);
  assert.match(sit('Júlia Teste', '2026-12-06').motivo.texto, /domingo/);
  assert.ok(sit('Júlia Teste', '2026-12-09').disponivel);
  // Lia: agenda 5×2 em ciclo sem turma: quarta fixa + domingo a cada 21 dias desde 08/11.
  assert.match(sit('Lia Exemplo', '2026-12-20').motivo.texto, /ciclo/);
  assert.match(sit('Lia Exemplo', '2026-12-09').motivo.texto, /quarta/);
  // Ivo (jovem aprendiz, regras próprias) não entra na lista de fora da escala 5×2.
  const fora = r.avisos.find((a) => /^Fora da escala 5×2/.test(a));
  assert.match(fora, /Carla D'Ávila, Davi Modelo, Helena Simulada, ana teste/);
  assert.doesNotMatch(fora, /Ivo Teste|Lia Exemplo/);
});

test('modo Normal: fixa, ciclo legado em colunas e vários ciclos', () => {
  const carla = m.regras_folga.find((g) => g.colaborador_id === pessoa("Carla D'Ávila").id);
  assert.deepEqual([carla.dias_fixos, carla.ciclo_base, carla.ciclo_intervalo], [[3], '2026-01-04', 14]);
  assert.match(sit("Carla D'Ávila", '2026-01-18').motivo.texto, /ciclo/);
  const davi = m.regras_folga.filter((g) => g.colaborador_id === pessoa('Davi Modelo').id);
  assert.equal(davi.length, 1);
  assert.deepEqual([davi[0].ciclo_base, davi[0].ciclo_intervalo], ['2026-11-01', 21]);
  assert.ok(r.avisos.some((a) => /Davi Modelo: 2 ciclos/.test(a)));
  assert.ok(r.avisos.some((a) => /nunca dava folga/.test(a)));
});

test('afastamentos: férias, ausências por tipo, folgas extras e contrato', () => {
  assert.equal(sit('Helena Simulada', '2026-07-10').motivo.tipo, 'ferias');
  assert.equal(sit('Helena Simulada', '2026-08-04').motivo.tipo, 'atestado');
  assert.equal(sit('Helena Simulada', '2026-09-15').motivo.tipo, 'licenca');
  assert.equal(sit('Helena Simulada', '2026-08-10').motivo.tipo, 'folga_extra');
  assert.match(sit('Helena Simulada', '2026-12-26').motivo.texto, /Folga compensatória do feriado Natal de 25\/12/);
  assert.equal(sit('Helena Simulada', '2027-04-01').motivo.tipo, 'contrato');
  assert.ok(r.avisos.some((a) => /"Curso externo".*licença\. Confirme/.test(a)));
  assert.ok(r.avisos.some((a) => /Ivo Teste: férias incompletas/.test(a)));
  assert.ok(r.avisos.some((a) => /2026-10-12, que não está cadastrado/.test(a)));
});

test('feriados, turnos, blocos e padrão', () => {
  assert.deepEqual(m.feriados.map((f) => f.data), ['2026-11-15', '2026-11-20', '2026-12-25']);
  assert.equal(m.feriados[0].nome, 'Proclamação da República');
  assert.deepEqual(m.turnos.map((t) => [t.nome, t.periodo]), [['Turno 06:00H', 'manha'], ['Turno 12:40H', 'tarde']]);
  const [t06] = m.turnos;
  assert.deepEqual(m.padrao.turnos[t06.id], [
    { id: pessoa('Ana Teste').id, nota: '' },
    { id: pessoa("Carla D'Ávila").id, nota: '', entrada: '07:00', saida: '16:20' }]);
  const fiscais = m.grupos.find((g) => g.nome === 'Fiscais');
  assert.equal(fiscais.pagina, 1);
  assert.deepEqual(m.padrao.grupos[fiscais.id][0].valores, { Horário: '07:00 – 15:20', Intervalo: '12:00/13:00' });
  const jovem = m.grupos.find((g) => g.nome === 'JOVEM APRENDIZ');
  assert.deepEqual([jovem.colunas, jovem.pagina], [['ENTRADA', 'DIAS TRABALHADOS', 'SAÍDA'], 2]);
  assert.deepEqual(m.padrao.grupos[jovem.id], [{ id: pessoa('Ivo Teste').id, valores: { ENTRADA: '09:00', 'DIAS TRABALHADOS': 'SEG A SEX', 'SAÍDA': '15:00' } }]);
  for (const t of [/Pessoa Inexistente/, /Sem horário/, /Davi Modelo aparece em/, /Nome repetido "ana teste"/, /modo 5×2 também tinha/, /f99/]) {
    assert.ok(r.avisos.some((a) => t.test(a)), `aviso ${t}`);
  }
});

test('opção --padrao=5x2 usa turnos e padrão do modo 5×2', () => {
  const r2 = converter(exportFicticio(), { padrao: '5x2' });
  assert.deepEqual(r2.modelo.turnos.map((t) => t.nome), ['Turno 07:00H']);
  assert.equal(Object.values(r2.modelo.padrao.turnos)[0][0].id, pessoa('Bruno Exemplo').id);
  assert.ok(r2.avisos.some((a) => /modo Normal também tinha/.test(a)));
});

test('export sem modo 5×2 e entradas inválidas', () => {
  const exp = exportFicticio();
  exp.config_5x2 = null;
  const r3 = converter(exp);
  assert.equal(r3.modelo.turmas.length, 0);
  assert.ok(r3.modelo.regras_folga.every((g) => !g.turma_id && g.inicio === '2000-01-01'));
  assert.throws(() => converter({}), /funcionarios/);
  assert.throws(() => converter(exp, { inicio: '2026-02-30' }), /--inicio/);
});

test('determinístico e CLI grava o arquivo', () => {
  assert.equal(converter(exportFicticio()).sql, r.sql, 'mesmo export, mesmo SQL');
  const dir = mkdtempSync(join(tmpdir(), 'migracao-'));
  try {
    const saida = join(dir, 'migracao.sql');
    const previa = join(dir, 'previa.html');
    const log = execFileSync(process.execPath, [join(raiz, 'scripts/migracao/converter.mjs'), join(raiz, 'tests/migracao/export-ficticio.json'), saida,
      `--previa=${previa}`, '--previa-inicio=2026-11-04', '--semanas=2'], { encoding: 'utf8' });
    assert.match(log, /12 colaboradores/);
    assert.match(log, /a partir de 2026-11-01/, 'prévia começa no domingo da semana');
    assert.equal(readFileSync(saida, 'utf8'), r.sql);
    assert.match(readFileSync(previa, 'utf8'), /<title>Prévia da migração<\/title>/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('prévia: grade por turma com domingo de folga, folga mantida e totais', () => {
  const p = calcularPrevia(m, { inicio: '2026-11-01', semanas: 8 });
  assert.equal(p.dias.length, 56);
  assert.deepEqual(p.grupos.map((g) => g.nome), ['Turma A', 'Turma B', 'Sem turma']);
  const linha = (nome) => p.grupos.flatMap((g) => g.linhas).find((l) => l.nome === nome);
  const cod = (nome, data) => linha(nome).celulas.find((c) => c.data === data).codigo;
  assert.equal(cod('Ana Teste', '2026-11-01'), 'D');
  assert.equal(cod('Ana Teste', '2026-11-05'), 'M');
  assert.equal(cod('Ana Teste', '2026-11-03'), '');
  assert.equal(cod('Ana Teste', '2026-11-10'), 'F');
  assert.equal(cod('Eva Fictícia', '2026-12-20'), 'D', 'regra da turma a partir de 20/12');
  assert.match(linha('Eva Fictícia').regra, /A partir de 20\/12/);
  assert.equal(cod('Helena Simulada', '2026-11-27'), 'E');
  const i = p.dias.indexOf('2026-11-01');
  assert.equal(p.totais[i], 4, 'domingo 01/11: Ana (turma), Davi (ciclo), Gil e Júlia (domingo fixo)');
  const html = gerarPrevia(m, r.avisos, { inicio: '2026-11-01', semanas: 1 });
  assert.match(html, /Carla D&#39;Ávila/, 'escapa HTML');
  assert.match(html, /aviso\(s\) da conversão/);
  assert.ok(!/<script/.test(html), 'sem scripts');
});
