// Testes de interface no navegador (Chrome headless) usando o modo demonstração.
// Toda requisição que não seja do servidor local é bloqueada e faz o teste falhar.
// Uso: node tests/ui.test.mjs   (requer Playwright acessível via NODE_PATH e Google Chrome)
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { iniciarServidor } from '../scripts/servidor.mjs';
import { diaSemana, hojeISO, somarDias } from '../js/regras.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
mkdirSync('tests/artifacts', { recursive: true });

const servidor = await iniciarServidor(0); // porta livre escolhida pelo sistema
const BASE = `http://127.0.0.1:${servidor.address().port}`;
const navegador = await chromium.launch({ channel: 'chrome', headless: true });
const externos = [];
const errosConsole = [];
let falhas = 0;

async function novaPagina(viewport = { width: 1280, height: 860 }) {
  const contexto = await navegador.newContext({ viewport, locale: 'pt-BR' });
  await contexto.route('**/*', (rota) => {
    const url = rota.request().url();
    if (url.startsWith(BASE) || url.startsWith('data:')) return rota.continue();
    externos.push(url);
    return rota.abort();
  });
  const pagina = await contexto.newPage();
  pagina.on('pageerror', (e) => errosConsole.push(e.message));
  pagina.on('console', (m) => { if (m.type() === 'error') errosConsole.push(m.text()); });
  pagina.on('dialog', (d) => d.dismiss());
  return pagina;
}

async function caso(nome, fn) {
  try { await fn(); console.log(`OK: ${nome}`); } catch (e) { falhas++; console.error(`FALHOU: ${nome}\n  ${e.message.split('\n').slice(0, 6).join('\n  ')}`); }
}

const hoje = hojeISO();
const terca = somarDias(hoje, ((2 - diaSemana(hoje)) + 7) % 7 || 7); // próxima terça

await caso('primeiro acesso: primeiros passos (com opção de ocultar), dicas recolhidas e estados que ensinam', async () => {
  const p = await novaPagina();
  await p.goto(`${BASE}/?demo=vazio`);
  await p.getByRole('heading', { name: 'Primeiros passos' }).waitFor();
  await p.getByText('0 de 5').waitFor();
  assert.equal(await p.locator('details.como-funciona').evaluate((d) => d.open), false, 'dicas começam recolhidas');
  await p.getByRole('button', { name: 'Não mostrar mais', exact: true }).click();
  assert.equal(await p.getByRole('heading', { name: 'Primeiros passos' }).count(), 0, 'primeiros passos ocultos');
  await p.reload();
  await p.getByText('Ainda não há escala para este dia').waitFor();
  assert.equal(await p.getByRole('heading', { name: 'Primeiros passos' }).count(), 0, 'continua oculto após recarregar');
  await p.goto(`${BASE}/?demo=vazio#/equipe`);
  await p.getByText('Nenhuma pessoa cadastrada').waitFor();
  await p.goto(`${BASE}/?demo=vazio#/configurar/turnos`);
  await p.getByText('Nenhum turno ainda').waitFor();
  await p.context().close();
});

await caso('gerar, explicar folga, publicar e montar impressão A4', async () => {
  const p = await novaPagina();
  await p.goto(`${BASE}/?demo#/dia/${terca}`);
  await p.getByRole('button', { name: 'Gerar a partir do padrão' }).click();
  await p.getByText('Rascunho — ainda não publicado').waitFor();
  await p.getByText(/Rascunho salvo às/).waitFor();
  // Terça: alguém da Turma A está de folga e o motivo é explicado.
  const folgas = p.getByRole('list', { name: 'Pessoas de folga' });
  await folgas.getByRole('button').first().click();
  await p.getByText('Por que está de folga?').waitFor();
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: 'Publicar' }).click();
  await p.getByText('Publicada', { exact: true }).waitFor();
  await p.locator('#conteudo').getByRole('button', { name: 'Imprimir' }).waitFor();
  assert.equal(await p.getByRole('button', { name: 'Adicionar pessoa' }).count(), 0, 'publicada fica somente leitura');
  const montar = (modelo) => p.evaluate(async ({ data, modelo }) => {
    const m = await import('/js/impressao.js');
    const linhas = await window.__escalasDemo.listar('escalas', { filtro: { data } });
    const cores = new Map((await window.__escalasDemo.listar('colaboradores')).filter((c) => c.cor).map((c) => [c.id, c.cor]));
    return m.montarImpressao(linhas[0].publicada, 'normal', { modelo, cores }).innerText;
  }, { data: terca, modelo });
  const paginasPdf = (pdf) => (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  // Modelo clássico (padrão): mesma estrutura da folha antiga.
  const texto = await montar('classico');
  assert.match(texto, /ESCALA DE TRABALHO — \d{2}\/\d{2}\/\d{4} \(TERÇA-FEIRA\)/);
  assert.match(texto, /COLABORADORESENTRADAINTERVALOSAÍDA/);
  assert.match(texto, /12:00 – 13:00/, 'intervalo do turno na coluna própria');
  assert.match(texto, /BRUNO LIMA \(COBRE O CAIXA 3\)\s*08:00\s*12:00 – 13:00\s*15:00/, 'saída própria na coluna; só a observação fica ao lado do nome');
  assert.match(texto, /QUANTIDADE DE FISCAIS1 PELA MANHÃ1 PELA TARDE\/NOITE/);
  // Férias não entram em FOLGAS (a demonstração tem alguém de férias de amanhã até 15 dias).
  const ferias = await p.evaluate(async (data) => {
    const linhas = await window.__escalasDemo.listar('escalas', { filtro: { data } });
    return linhas[0].publicada.folgas.filter((f) => f.motivo.tipo === 'ferias').map((f) => f.nome.toLocaleUpperCase('pt-BR'));
  }, terca);
  const quadroFolgas = await p.locator('#impressao .sheet-aside-block').last().textContent();
  assert.ok(ferias.length, 'a escala de teste tem alguém de férias');
  for (const nome of ferias) assert.ok(!quadroFolgas.includes(nome), `${nome} está de férias e não deve sair em FOLGAS`);
  const gabi = await p.locator('#impressao tr', { hasText: 'GABRIELA REIS' }).evaluate((tr) => getComputedStyle(tr).color);
  assert.equal(gabi, 'rgb(0, 112, 192)', 'cor da pessoa no nome');
  const verde = await p.locator('#impressao .exhdr').first().evaluate((th) => getComputedStyle(th).backgroundColor);
  assert.equal(verde, 'rgb(0, 176, 80)');
  await p.emulateMedia({ media: 'print' });
  let pdf = await p.pdf({ format: 'A4', path: 'tests/artifacts/escala-classica.pdf' });
  assert.equal(paginasPdf(pdf), 2, 'clássico: turnos na primeira folha e Jovem Aprendiz na segunda');
  await p.emulateMedia({ media: 'screen' });
  await montar('novo');
  await p.emulateMedia({ media: 'print' });
  pdf = await p.pdf({ format: 'A4', path: 'tests/artifacts/escala.pdf' });
  assert.equal(paginasPdf(pdf), 2, 'novo: turnos na primeira folha e bloco Jovem Aprendiz na segunda');
  await p.context().close();
});

await caso('adicionar pessoa que já está em outro turno pede confirmação e move sem duplicar', async () => {
  const p = await novaPagina();
  await p.goto(`${BASE}/?demo#/dia/${somarDias(terca, 1)}`);
  await p.getByRole('button', { name: 'Gerar a partir do padrão' }).click();
  await p.getByText(/Rascunho salvo às/).waitFor();
  const bloco = p.getByRole('region', { name: '14:00 – 22:20' });
  await bloco.getByRole('button', { name: 'Adicionar pessoa' }).click();
  const dlg = p.getByRole('dialog');
  await dlg.getByRole('button', { name: /Ana Souza/ }).click(); // Turma A trabalha na quarta, no turno das 08:00
  await p.getByRole('dialog', { name: 'Mover pessoa?' }).getByRole('button', { name: 'Mover' }).click();
  await bloco.getByText('Ana Souza').waitFor();
  assert.equal(await p.getByRole('region', { name: '08:00 – 16:20' }).getByText('Ana Souza').count(), 0);
  assert.equal(await p.locator('.aviso-erro').count(), 0, 'sem aviso de duplicação');
  await p.context().close();
});

await caso('conflito de edição pergunta qual versão manter; queda de rede guarda no aparelho', async () => {
  const p = await novaPagina();
  const data = somarDias(terca, 2);
  await p.goto(`${BASE}/?demo#/dia/${data}`);
  await p.getByRole('button', { name: 'Gerar a partir do padrão' }).click();
  await p.getByText(/Rascunho salvo às/).waitFor();
  // Outra pessoa salva o mesmo dia.
  await p.evaluate(async (d) => {
    const api = window.__escalasDemo;
    const [linha] = await api.listar('escalas', { filtro: { data: d } });
    await api.rpc('salvar_rascunho', { p_data: d, p_conteudo: linha.rascunho, p_versao: linha.versao });
  }, data);
  await p.getByRole('textbox', { name: /Aparecem na impressão/ }).fill('Inventário às 7h');
  await p.getByRole('heading', { name: 'Este dia foi alterado por outra pessoa' }).waitFor({ timeout: 5000 });
  await p.getByRole('button', { name: 'Manter a minha' }).click();
  await p.getByText(/Rascunho salvo às/).waitFor();
  // Sem conexão.
  await p.evaluate(() => window.__escalasDemo.simularFalha('rede'));
  await p.getByRole('textbox', { name: /Aparecem na impressão/ }).fill('Inventário às 8h');
  await p.getByText(/Sem conexão\. Suas alterações estão guardadas neste aparelho/).waitFor({ timeout: 5000 });
  assert.ok(await p.evaluate((d) => localStorage.getItem(`escalas.backup.${d}`), data));
  await p.getByRole('button', { name: 'Tentar de novo' }).click();
  await p.getByText(/Rascunho salvo às/).waitFor();
  await p.context().close();
});

await caso('cadastrar pessoa com dias fixos mostra a regra em linguagem simples', async () => {
  const p = await novaPagina();
  await p.goto(`${BASE}/?demo#/equipe`);
  await p.getByRole('button', { name: 'Nova pessoa' }).click();
  const dlg = p.getByRole('dialog', { name: 'Nova pessoa' });
  await dlg.getByLabel('Nome').fill('Zeca Teste');
  await dlg.getByText('Dias fixos', { exact: true }).click();
  await dlg.getByRole('button', { name: 'segunda' }).click();
  await dlg.getByText('Folga fixa segunda.').waitFor();
  await dlg.getByRole('button', { name: 'Cadastrar' }).click();
  await p.getByRole('dialog', { name: 'Zeca Teste' }).waitFor();
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: /Zeca Teste.*Folga fixa segunda/ }).waitFor();
  await p.context().close();
});

await caso('mudança de regra programada aparece na ficha e é cancelada ao trocar a turma', async () => {
  const p = await novaPagina();
  await p.goto(`${BASE}/?demo#/equipe`);
  const futuro = somarDias(hoje, ((7 - diaSemana(hoje)) % 7 || 7) + 7); // um domingo daqui a 1–2 semanas
  await p.evaluate((f) => window.__escalasDemo.inserir('regras_folga', { colaborador_id: 'demo-joao', inicio: f, turma_id: 'demo-tb', dias_fixos: [], ciclo_base: f, ciclo_intervalo: null }), futuro);
  await p.reload();
  await p.getByRole('button', { name: /João Pires/ }).click();
  const dlg = p.getByRole('dialog', { name: 'João Pires' });
  await dlg.getByText('Há uma mudança de regra programada').waitFor();
  const celula = dlg.locator(`.lt-dia[title^="${futuro.slice(8, 10)}/${futuro.slice(5, 7)}"]`);
  assert.match(await celula.getAttribute('title'), /Turma B/, 'prévia mostra a regra programada');
  const turma = dlg.getByLabel('Turma', { exact: true });
  await turma.selectOption(await turma.locator('option', { hasText: 'Turma B' }).getAttribute('value'));
  await dlg.getByRole('button', { name: 'Salvar alterações' }).click();
  await p.getByRole('button', { name: 'Cancelar as programadas' }).click();
  await p.getByText('Alterações salvas.').waitFor();
  const regras = await p.evaluate(async () => (await window.__escalasDemo.listar('regras_folga')).filter((r) => r.colaborador_id === 'demo-joao').map((r) => r.inicio));
  assert.equal(regras.includes(futuro), false, `programada cancelada: ${regras}`);
  assert.equal(regras.length, 2, 'regra antiga + nova a partir de hoje');
  await p.context().close();
});

await caso('quadro livre: criar pelas turmas, mover pessoa tocando, novo bloco e salvar', async () => {
  const p = await novaPagina({ width: 390, height: 860 });
  await p.goto(`${BASE}/?demo#/quadros`);
  await p.getByText('Nenhum quadro ainda').waitFor();
  await p.getByRole('button', { name: 'Criar o primeiro quadro' }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Criar' }).click();
  await p.getByRole('heading', { name: 'Folgas da semana e domingos' }).waitFor();
  const blocos = p.locator('section.quadro-bloco:not(.quadro-sem)');
  assert.ok(await blocos.count() >= 2, 'um bloco por turma e domingo');
  await p.locator('section.quadro-bloco', { hasText: 'Turma A' }).first().getByText(/domingo \d{2}\/\d{2}/).waitFor();

  // Novo bloco e mover uma pessoa para ele tocando no nome (celular).
  await p.getByRole('button', { name: 'Novo bloco' }).click();
  await p.getByRole('dialog').getByLabel('Título').fill('Treinamento');
  await p.getByRole('dialog').getByRole('button', { name: 'Criar bloco' }).click();
  await p.getByRole('button', { name: 'Ana Souza. Mover' }).click();
  await p.getByRole('dialog').getByRole('button', { name: /Treinamento/ }).click();
  const treino = p.locator('section.quadro-bloco', { hasText: 'Treinamento' });
  await treino.getByText('Ana Souza').waitFor();
  await p.getByText('Alterações não salvas.').waitFor();
  await p.getByRole('button', { name: 'Salvar quadro' }).click();
  await p.getByText('Tudo salvo.').waitFor();
  await p.reload();
  await p.locator('section.quadro-bloco', { hasText: 'Treinamento' }).getByText('Ana Souza').waitFor();
  const [q] = await p.evaluate(() => window.__escalasDemo.listar('quadros'));
  assert.equal(q.conteudo.blocos.filter((b) => b.pessoas.includes('demo-ana')).length, 1, 'Ana em um só bloco');
  const largura = await p.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(largura <= 390, `sem rolagem horizontal: ${largura}`);

  // Imprimir: monta a folha com título, blocos e nomes e cabe numa A4.
  await p.evaluate(() => { window.print = () => { window.__imprimiu = true; }; });
  await p.getByRole('button', { name: 'Imprimir', exact: true }).click();
  await p.getByRole('dialog').getByText('Três por linha').click();
  await p.getByRole('dialog').getByRole('button', { name: 'Imprimir' }).click();
  assert.equal(await p.evaluate(() => window.__imprimiu), true);
  const folha = await p.locator('#impressao').innerText();
  assert.match(folha, /folgas da semana e domingos/i);
  assert.match(folha, /treinamento\s*ana souza/i);
  assert.equal(await p.locator('#impressao .q-bloco').count(), q.conteudo.blocos.length);
  assert.equal(await p.locator('#impressao .q-folha.q-colunas-3').count(), 1, 'três blocos por linha');
  await p.emulateMedia({ media: 'print' });
  const pdf = await p.pdf({ format: 'A4', path: 'tests/artifacts/quadro.pdf' });
  assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length, 1, 'quadro numa folha');
  await p.context().close();
});

await caso('folgas: calendário por pessoa com motivo, grade do mês, filtros e impressão A4 deitada', async () => {
  const p = await novaPagina({ width: 390, height: 860 });
  await p.goto(`${BASE}/?demo#/folgas`);
  const cartao = p.locator('section.cartao-folgas', { hasText: 'Ana Souza' });
  await cartao.waitFor();
  assert.ok(await p.locator('section.cartao-folgas').count() >= 3, 'um calendário por pessoa');
  // Tocar num dia de folga mostra o motivo.
  await cartao.locator('button.lt-dia.folga').first().click();
  const dlg = p.getByRole('dialog');
  await dlg.getByText(/Folga/).first().waitFor();
  assert.match(await dlg.innerText(), /previsão pela regra|escala salva/);
  await dlg.getByRole('button', { name: 'Fechar' }).first().click();
  // Busca filtra a lista.
  await p.getByLabel('Buscar pessoa').fill('ana sou');
  await p.waitForTimeout(100);
  assert.equal(await p.locator('section.cartao-folgas').count(), 1);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, 'sem rolagem horizontal');

  // Dar folga num dia em que trabalha: publica a escala do dia com a folga.
  const diaTrabalho = cartao.locator('button.lt-dia:not(.folga):not(.ausente):not(.inativo)').last();
  const rotulo = await diaTrabalho.getAttribute('aria-label');
  await diaTrabalho.click();
  assert.ok(await p.getByRole('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth + 1), 'botões cabem no diálogo');
  await p.getByRole('dialog').getByRole('button', { name: 'Dar folga neste dia' }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Publicar' }).click();
  await p.getByText(/publicada\./).first().waitFor();
  const marcado = cartao.locator(`button.lt-dia[aria-label^="${rotulo.split(':')[0]}"]`);
  assert.match(await marcado.getAttribute('class'), /folga/);
  assert.doesNotMatch(await marcado.getAttribute('class'), /previsto/);
  // E escalar de novo no mesmo dia.
  await marcado.click();
  await p.getByRole('dialog').getByRole('button', { name: 'Escalar neste dia' }).click();
  await p.getByRole('dialog').locator('.acao-item').first().click();
  await p.getByRole('dialog').getByRole('button', { name: 'Publicar' }).click();
  await p.waitForFunction((r) => !document.querySelector(`button.lt-dia[aria-label^="${r}"]`)?.classList.contains('folga'), rotulo.split(':')[0]);

  // Imprimir a lista filtrada de calendários.
  await p.evaluate(() => { window.print = () => { window.__imprimiu = true; }; });
  await p.getByRole('button', { name: 'Imprimir', exact: true }).click();
  await p.getByRole('dialog').getByText('1 pessoa (com os filtros da tela)').waitFor();
  await p.getByRole('dialog').getByRole('button', { name: 'Imprimir' }).click();
  assert.equal(await p.evaluate(() => window.__imprimiu), true);
  assert.equal(await p.locator('#impressao .ci-pessoa').count(), 1);
  assert.match(await p.locator('#impressao').innerText(), /ana souza/i);
  // Ver ficha leva à ficha da pessoa.
  await cartao.locator('button.lt-dia').first().click();
  await p.getByRole('dialog').getByRole('button', { name: 'Ver ficha' }).click();
  await p.getByRole('dialog').getByText('Regra de folga').waitFor();
  await p.getByRole('dialog').getByRole('button', { name: 'Fechar' }).first().click();
  await p.goto(`${BASE}/?demo#/folgas`);
  await cartao.waitFor();
  // Sem filtro, imprime todos em A4.
  await p.getByLabel('Buscar pessoa').fill('');
  const todos = await p.locator('section.cartao-folgas').count();
  await p.evaluate(() => { window.print = () => {}; });
  await p.getByRole('button', { name: 'Imprimir', exact: true }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Imprimir' }).click();
  assert.equal(await p.locator('#impressao .ci-pessoa').count(), todos);
  await p.emulateMedia({ media: 'print' });
  await p.pdf({ format: 'A4', path: 'tests/artifacts/calendarios-folgas.pdf' });
  await p.emulateMedia({ media: 'screen' });

  // Grade do mês: uma linha por pessoa, X nas folgas, clique abre o motivo.
  await p.getByLabel('Buscar pessoa').fill('');
  await p.getByRole('link', { name: 'Grade do mês' }).click();
  const grade = p.locator('table.grade-folgas');
  await grade.waitFor();
  const linhas = await grade.locator('tbody tr').count();
  assert.ok(linhas >= 3, `linhas: ${linhas}`);
  const mes = hoje.slice(0, 7);
  const diasNoMes = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate();
  assert.equal(await grade.locator('thead tr').nth(1).locator('th').count(), diasNoMes, 'uma coluna por dia');
  await grade.locator('tbody tr', { hasText: 'Ana Souza' }).locator('button.g-folga').first().click();
  await p.getByRole('dialog').getByRole('button', { name: 'Fechar' }).first().click();
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, 'a grade rola dentro do quadro, não a página');

  // Período parcial e impressão em uma folha A4 deitada.
  await p.setViewportSize({ width: 1280, height: 860 });
  await p.getByLabel('Do dia').selectOption('14');
  assert.equal(await grade.locator('thead tr').nth(1).locator('th').count(), diasNoMes - 13);
  await p.evaluate(() => { window.print = () => { window.__imprimiu = true; }; });
  await p.getByRole('button', { name: 'Imprimir', exact: true }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Imprimir' }).click();
  assert.equal(await p.evaluate(() => window.__imprimiu), true);
  const folha = await p.locator('#impressao').innerText();
  assert.match(folha, /folgas de 14\//i);
  assert.match(folha, /ana souza/i);
  assert.equal(await p.locator('#impressao tbody tr').count(), linhas);
  await p.emulateMedia({ media: 'print' });
  const pdf = await p.pdf({ preferCSSPageSize: true, path: 'tests/artifacts/grade-folgas.pdf' });
  assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length, 1, 'grade numa folha');
  await p.context().close();
});

await caso('escala manual: montar como planilha, salvar e imprimir trocando só a data', async () => {
  const p = await novaPagina();
  const dlg = p.getByRole('dialog');
  await p.goto(`${BASE}/?demo#/manual`);
  await p.getByRole('button', { name: 'Criar a primeira' }).click();
  await dlg.getByLabel('Nome', { exact: true }).fill('Escala do RH');
  await dlg.getByRole('button', { name: 'Criar' }).click();
  // Começa pelo padrão sem tirar ninguém: Ana e Bruno no turno das 08:00.
  await p.getByLabel('Entrada de Ana Souza').fill('12:36');
  await p.getByLabel('Intervalo de Ana Souza').fill('16:00/17:00');
  assert.equal(await p.getByLabel('Saída de Bruno Lima').inputValue(), '15:00', 'horário do padrão vira campo');
  // Tirar do turno e mandar para as folgas com um botão.
  await p.getByRole('button', { name: /^Tirar Bruno Lima/ }).click();
  await p.getByText('Fora da folha (1):').waitFor();
  await p.getByRole('button', { name: 'Colocar todos em Folgas' }).click();
  await p.getByRole('region', { name: 'Folgas e ausências' }).getByText('Bruno Lima').waitFor();
  assert.equal(await p.getByLabel('Entrada de Ana Souza').inputValue(), '12:36', 'não perde o que foi digitado');
  // Turno novo com duas pessoas de uma vez, uma delas fora do cadastro.
  await p.getByRole('button', { name: 'Novo turno' }).click();
  await dlg.getByLabel('Entrada').fill('10:00');
  await dlg.getByLabel('Saída').fill('18:20');
  await dlg.getByRole('button', { name: 'Criar turno' }).click();
  const novo = p.getByRole('region', { name: '10:00 – 18:20' });
  await novo.getByRole('button', { name: 'Adicionar pessoas' }).click();
  await dlg.getByLabel(/Carla Dias/).check();
  await dlg.getByLabel('Ou digite um nome que não está no cadastro').fill('Maria Avulsa');
  await dlg.getByRole('button', { name: 'Adicionar' }).click();
  await p.screenshot({ path: 'tests/artifacts/manual-1280.png', fullPage: true });
  assert.equal(await novo.locator('tbody tr').count(), 2);
  // Salvar e recarregar.
  await p.getByRole('button', { name: 'Salvar', exact: true }).click();
  await p.getByText('Tudo salvo.').waitFor();
  await p.reload();
  await p.getByLabel('Entrada de Maria Avulsa').waitFor();
  assert.equal(await p.getByLabel('Entrada de Ana Souza').inputValue(), '12:36');
  // Imprimir dois dias seguidos: só muda a data.
  await p.evaluate(() => { window.print = () => { window.__vezes = (window.__vezes || 0) + 1; }; });
  const imprimirEm = async (data) => {
    await p.getByLabel('Data da impressão').fill(data);
    await p.getByRole('button', { name: 'Imprimir', exact: true }).click();
    await dlg.getByRole('button', { name: 'Imprimir' }).click();
    return (await p.locator('#impressao').innerText()).toUpperCase();
  };
  const a = await imprimirEm('2026-12-21');
  const b = await imprimirEm('2026-12-22');
  assert.match(a, /21\/12\/2026 \(SEGUNDA-FEIRA\)/);
  assert.match(b, /22\/12\/2026 \(TERÇA-FEIRA\)/);
  assert.equal(a.replace('21/12/2026 (SEGUNDA-FEIRA)', ''), b.replace('22/12/2026 (TERÇA-FEIRA)', ''), 'o resto da folha é igual');
  assert.match(a, /ANA SOUZA\s*12:36\s*16:00\/17:00\s*16:20/);
  assert.match(a, /MARIA AVULSA\s*10:00/);
  assert.match(a, /FOLGAS\s*BRUNO LIMA/);
  assert.match(await imprimirEm('2026-12-25'), /FERIADO: NATAL/);
  assert.equal(await p.evaluate(() => window.__vezes), 3);
  await p.getByText('Tudo salvo.').waitFor();
  // Não aparece em Quadros nem mexe nas escalas dos dias.
  assert.equal(await p.evaluate(async () => (await window.__escalasDemo.listar('escalas')).length), 0);
  // Celular: a tabela cabe na tela.
  await p.setViewportSize({ width: 390, height: 860 });
  await p.screenshot({ path: 'tests/artifacts/manual-390.png' });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, 'sem rolagem horizontal no celular');
  // Duplicar e copiar a escala de um dia (com as folgas dele).
  await p.getByRole('button', { name: 'Opções desta escala' }).click();
  await dlg.getByRole('button', { name: /Duplicar/ }).click();
  await p.getByText('Escala do RH (cópia)').first().waitFor();
  await p.getByRole('button', { name: 'Nova', exact: true }).click();
  await dlg.getByLabel('Nome', { exact: true }).fill('Do dia');
  await dlg.getByText('Copiar a escala de um dia').click();
  await dlg.getByLabel('Dia que será copiado').fill(terca);
  await dlg.getByRole('button', { name: 'Criar' }).click();
  await p.locator('.subtitulo', { hasText: 'Do dia' }).waitFor();
  assert.ok(await p.locator('.pessoa-folga').count() >= 1, 'traz as folgas do dia copiado');
  await p.evaluate(() => { location.hash = '#/quadros'; });
  await p.getByText('Nenhum quadro ainda').waitFor();
  await p.context().close();
});

await caso('usuário de leitura só consulta: sem Configurar e sem edição', async () => {
  const p = await novaPagina();
  await p.goto(`${BASE}/?demo#/calendario`);
  await p.getByRole('button', { name: 'Gerar mês' }).click();
  await p.getByRole('dialog').getByRole('button', { name: /Publicar \d+ dias?/ }).click();
  await p.getByText(/Mês publicado/).waitFor();
  await p.evaluate(async () => {
    const api = window.__escalasDemo;
    await api.inserir('perfis', { user_id: 'outro', email: 'outro@exemplo.local', nome: 'Outro', papel: 'admin' });
    await api.atualizar('perfis', 'demo', { papel: 'leitura' });
  });
  await p.goto(`${BASE}/?demo&r=2#/dia/${hoje}`);
  await p.getByText('Publicada', { exact: true }).waitFor();
  assert.equal(await p.getByRole('link', { name: /Configurar/ }).count(), 0);
  assert.equal(await p.getByRole('button', { name: 'Editar' }).count(), 0);
  await p.locator('#conteudo').getByRole('button', { name: 'Imprimir' }).waitFor();
  await p.context().close();
});

await caso('horário próprio da pessoa: campos de entrada, intervalo e saída', async () => {
  const p = await novaPagina();
  await p.goto(`${BASE}/?demo#/dia/${terca}`);
  await p.getByRole('button', { name: 'Gerar a partir do padrão' }).click();
  await p.getByText(/Rascunho salvo às/).waitFor();
  await p.getByRole('button', { name: /^Bruno Lima, .*Abrir ações/ }).click();
  await p.getByRole('button', { name: /Horário e observação/ }).click();
  const dlg = p.getByRole('dialog');
  assert.equal(await dlg.getByLabel('Saída').inputValue(), '15:00', 'observação antiga vira campo');
  assert.equal(await dlg.getByLabel('Observação (opcional)').inputValue(), 'cobre o caixa 3');
  await dlg.getByLabel('Entrada').fill('09:00');
  await dlg.getByLabel('Início do intervalo').fill('13:00');
  await dlg.getByLabel('Fim do intervalo').fill('14:00');
  await dlg.getByRole('button', { name: 'Salvar' }).click();
  await p.getByText('09:00 – 15:00 · int. 13:00/14:00 · cobre o caixa 3').waitFor();
  await p.getByText(/Rascunho salvo às/).waitFor();
  const bruno = await p.evaluate(async (data) => (await window.__escalasDemo.listar('escalas', { filtro: { data } }))[0].rascunho.turnos
    .flatMap((t) => t.pessoas).find((x) => x.nome === 'Bruno Lima'), terca);
  assert.deepEqual([bruno.entrada, bruno.intervalo, bruno.saida, bruno.nota], ['09:00', '13:00/14:00', '15:00', 'cobre o caixa 3']);
  await p.context().close();
});

await caso('padrão: setas mudam a ordem dos nomes e a ordem é salva', async () => {
  const p = await novaPagina();
  await p.goto(`${BASE}/?demo#/configurar/padrao`);
  const bloco = p.locator('section.bloco-escala').filter({ has: p.locator('li.linha-pessoa:nth-child(2)') }).first();
  const nomes = () => bloco.locator('.pessoa-nome').evaluateAll((els) => els.map((e) => e.firstChild.textContent));
  await bloco.locator('.pessoa-nome').first().waitFor();
  const antes = await nomes();
  assert.equal(await bloco.getByRole('button', { name: `Subir ${antes[0]}` }).isDisabled(), true, 'primeiro não sobe');
  await bloco.getByRole('button', { name: `Descer ${antes[0]}` }).click();
  assert.deepEqual((await nomes()).slice(0, 2), [antes[1], antes[0]]);
  await p.getByRole('button', { name: 'Salvar padrão' }).click();
  await p.getByText('Padrão salvo.', { exact: true }).waitFor();
  await p.reload();
  await bloco.locator('.pessoa-nome').first().waitFor();
  assert.deepEqual((await nomes()).slice(0, 2), [antes[1], antes[0]], 'ordem mantida após recarregar');
  await p.context().close();
});

await caso('copiar a escala de um dia e colar em outro', async () => {
  const p = await novaPagina();
  await p.goto(`${BASE}/?demo#/dia/${terca}`);
  await p.getByRole('button', { name: 'Gerar a partir do padrão' }).click();
  await p.getByText(/Rascunho salvo às/).waitFor();
  await p.getByRole('button', { name: /^Bruno Lima, .*Abrir ações/ }).click();
  await p.getByRole('button', { name: /Horário e observação/ }).click();
  await p.getByRole('dialog').getByLabel('Entrada').fill('09:30');
  await p.getByRole('dialog').getByRole('button', { name: 'Salvar' }).click();
  await p.getByText(/Rascunho salvo às/).waitFor();
  await p.getByRole('button', { name: 'Copiar', exact: true }).click();
  await p.getByText(/copiada\. Abra outro dia/).waitFor();

  const destino = somarDias(terca, 7); // outra terça
  await p.goto(`${BASE}/?demo#/dia/${destino}`);
  await p.getByText('Ainda não há escala para este dia').waitFor();
  await p.getByRole('button', { name: /^Colar ter\./ }).last().click();
  const escolha = p.getByRole('dialog').getByText('Ajustar às folgas deste dia');
  if (await escolha.isVisible().catch(() => false)) { await escolha.click(); await p.getByRole('dialog').getByRole('button', { name: 'Colar' }).click(); }
  await p.getByText(/Rascunho salvo às/).waitFor();
  const [origem, copia] = await p.evaluate(async (datas) => Promise.all(datas.map(async (d) => (await window.__escalasDemo.listar('escalas', { filtro: { data: d } }))[0].rascunho)), [terca, destino]);
  assert.equal(copia.data, destino);
  const bruno = copia.turnos.flatMap((t) => t.pessoas).find((x) => x.nome === 'Bruno Lima');
  if (!copia.folgas.some((f) => f.nome === 'Bruno Lima')) assert.equal(bruno?.entrada, '09:30', 'horário próprio copiado');
  const folgaQuarta = new Set(copia.folgas.map((f) => f.id));
  const esperado = origem.turnos.map((t) => t.pessoas.map((x) => x.id).filter((id) => !folgaQuarta.has(id)));
  assert.deepEqual(copia.turnos.map((t) => t.pessoas.map((x) => x.id)), esperado, 'mesmas pessoas e ordem, sem quem folga');

  // Cópia exata num dia em que alguém da cópia folga: mantém todos nos turnos.
  const quarta = somarDias(terca, 1);
  await p.goto(`${BASE}/?demo#/dia/${quarta}`);
  await p.getByText('Ainda não há escala para este dia').waitFor();
  await p.getByRole('button', { name: /^Colar ter\./ }).last().click();
  const dlg = p.getByRole('dialog');
  await dlg.getByText(/da cópia folga/).waitFor();
  await dlg.getByText('Cópia exata', { exact: true }).click();
  await dlg.getByRole('button', { name: 'Colar' }).click();
  await p.getByText(/Rascunho salvo às/).waitFor();
  const exata = await p.evaluate(async (d) => (await window.__escalasDemo.listar('escalas', { filtro: { data: d } }))[0].rascunho, quarta);
  assert.deepEqual(exata.turnos.map((t) => t.pessoas.map((x) => x.id)), origem.turnos.map((t) => t.pessoas.map((x) => x.id)), 'cópia exata: todos nos mesmos lugares');
  assert.deepEqual(exata.folgas.map((f) => f.id), origem.folgas.map((f) => f.id), 'cópia exata: mesmas folgas');
  await p.getByText(/Escalados num dia em que estariam de folga/).waitFor();

  // Dia que já tem escala pede confirmação antes de trocar.
  await p.goto(`${BASE}/?demo#/dia/${terca}`);
  await p.getByText(/Rascunho/).first().waitFor();
  assert.equal(await p.getByRole('button', { name: /^Colar ter\./ }).count(), 0, 'não oferece colar no próprio dia');
  await p.context().close();
});

await caso('regra do domingo: escolher a semana anterior muda as folgas previstas e pode ser desfeita', async () => {
  const p = await novaPagina({ width: 390, height: 860 });
  // Bruno (Turma B: quarta e sexta, mantém a sexta) folga no próximo domingo depois de hoje.
  const domingo = somarDias(hoje, 7 - diaSemana(hoje));
  const tipos = () => p.evaluate(async (dom) => {
    const R = await import('./js/regras.js');
    const { ctx } = await import('./js/store.js');
    const c = ctx();
    const bruno = c.colaboradores.find((x) => x.nome === 'Bruno Lima');
    return [-4, -2, 0, 3, 5].map((n) => !R.situacao(bruno, R.somarDias(dom, n), c).disponivel);
  }, domingo);
  await p.goto(`${BASE}/?demo#/configurar/domingo`);
  await p.getByText('Regra do próximo domingo:').waitFor();
  assert.deepEqual(await tipos(), [true, true, true, false, true], 'vigente: desconta depois do domingo');
  await p.getByLabel('Vale para os domingos a partir de').fill(domingo);
  await p.getByLabel(/Semana anterior/).check();
  await p.screenshot({ path: 'tests/artifacts/regra-domingo-390.png', fullPage: true });
  await p.getByRole('button', { name: 'Salvar regra' }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Salvar regra' }).click();
  await p.getByRole('heading', { name: 'Mudanças cadastradas' }).waitFor();
  assert.deepEqual(await tipos(), [false, true, true, true, true], 'anterior: desconta antes do domingo');
  await p.reload();
  await p.getByRole('heading', { name: 'Mudanças cadastradas' }).waitFor();
  assert.deepEqual(await tipos(), [false, true, true, true, true], 'continua depois de recarregar');
  // Salvar de novo na mesma data troca a regra, sem duplicar.
  await p.getByLabel('Vale para os domingos a partir de').fill(domingo);
  await p.getByLabel(/Semana posterior/).check();
  await p.getByRole('button', { name: 'Salvar regra' }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Salvar regra' }).click();
  await p.locator('.titulo-item', { hasText: 'Semana posterior' }).waitFor();
  assert.equal(await p.getByRole('button', { name: /Excluir mudança/ }).count(), 1);
  await p.getByRole('button', { name: /Excluir mudança/ }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Excluir' }).click();
  await p.getByRole('heading', { name: 'Mudanças cadastradas' }).waitFor({ state: 'detached' });
  assert.deepEqual(await tipos(), [true, true, true, false, true], 'sem mudanças, volta à vigente');
  await p.context().close();
});

await caso('turno com horário diferente no domingo: cadastro e escala de domingo', async () => {
  const p = await novaPagina();
  await p.goto(`${BASE}/?demo#/configurar/turnos`);
  await p.getByText('Domingo 13:00 – 21:20').waitFor();
  await p.getByRole('button', { name: 'Editar 08:00 – 16:20' }).click();
  const dlg = p.getByRole('dialog');
  assert.equal(await dlg.getByLabel('Entrada no domingo').isVisible(), false, 'campos de domingo começam ocultos');
  await dlg.getByText('Horário diferente no domingo').click();
  await dlg.getByLabel('Entrada no domingo').fill('07:00');
  await dlg.getByLabel('Saída no domingo').fill('15:20');
  await dlg.getByRole('button', { name: 'Salvar' }).click();
  await p.getByText('Domingo 07:00 – 15:20').waitFor();
  const domingo = somarDias(hoje, (7 - diaSemana(hoje)) % 7 || 7);
  await p.goto(`${BASE}/?demo#/dia/${domingo}`);
  await p.getByRole('button', { name: 'Gerar a partir do padrão' }).click();
  await p.getByText(/Rascunho salvo às/).waitFor();
  const turnos = await p.evaluate(async (data) => (await window.__escalasDemo.listar('escalas', { filtro: { data } }))[0].rascunho.turnos.map((t) => `${t.entrada}-${t.saida}`), domingo);
  assert.ok(turnos.includes('13:00-21:20'), `turno da tarde no horário de domingo: ${turnos}`);
  assert.ok(turnos.includes('07:00-15:20'), `turno editado no horário de domingo: ${turnos}`);
  await p.context().close();
});

for (const largura of [360, 390, 768, 1280]) {
  await caso(`sem rolagem horizontal em ${largura}px em todas as telas`, async () => {
    const p = await novaPagina({ width: largura, height: 800 });
    await p.goto(`${BASE}/?demo`);
    await p.getByRole('button', { name: 'Gerar a partir do padrão' }).click();
    await p.getByText(/Rascunho salvo às/).waitFor();
    for (const rota of ['#/dia', '#/calendario', '#/equipe', '#/folgas', '#/folgas/grade', '#/quadros', '#/manual', '#/configurar/turnos', '#/configurar/padrao', '#/configurar/turmas', '#/configurar/domingo', '#/configurar/feriados', '#/ajuda']) {
      await p.evaluate((r) => { location.hash = r; }, rota);
      await p.waitForTimeout(250);
      const excesso = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(excesso <= 0, `${rota} transborda ${excesso}px`);
    }
    await p.screenshot({ path: `tests/artifacts/dia-${largura}.png`, fullPage: false });
    await p.context().close();
  });
}

await navegador.close();
servidor.close();
if (externos.length) { falhas++; console.error('FALHOU: requisições externas bloqueadas:', externos); }
if (errosConsole.length) { falhas++; console.error('FALHOU: erros no console:', errosConsole); }
console.log(falhas ? `\n${falhas} falha(s).` : '\nPASSOU: interface no modo demonstração. Nenhuma chamada externa.');
process.exit(falhas ? 1 : 0);
