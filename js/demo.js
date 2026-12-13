// Dados fictícios do modo demonstração. Datas relativas a hoje.
import { diaSemana, hojeISO, somarDias } from './regras.js';

export function dadosDemonstracao(hoje = hojeISO()) {
  const domingo = somarDias(hoje, -diaSemana(hoje)); // domingo desta semana
  const ano = hoje.slice(0, 4);
  const id = (s) => `demo-${s}`;

  const turnos = [
    { id: id('t06'), nome: '', entrada: '06:00', saida: '14:20', intervalo: '10:00 – 11:00', periodo: 'manha', ordem: 1, ativo: true },
    { id: id('t08'), nome: '', entrada: '08:00', saida: '16:20', intervalo: '12:00 – 13:00', periodo: 'manha', ordem: 2, ativo: true },
    { id: id('t14'), nome: '', entrada: '14:00', saida: '22:20', intervalo: '18:00 – 19:00', domingo_entrada: '13:00', domingo_saida: '21:20', domingo_intervalo: '17:00 – 18:00', periodo: 'tarde', ordem: 3, ativo: true },
  ];
  const grupos = [
    { id: id('gf'), nome: 'Fiscais', colunas: ['Horário', 'Intervalo'], pagina: 1, ordem: 1 },
    { id: id('gj'), nome: 'Jovem Aprendiz', colunas: ['Horário', 'Setor'], pagina: 2, ordem: 2 },
  ];
  const turmas = [
    { id: id('ta'), nome: 'Turma A', versoes: [{ inicio: `${ano}-01-01`, dias: [2, 4], dia_mantido: 4, intervalo_domingo: 21 }] },
    { id: id('tb'), nome: 'Turma B', versoes: [{ inicio: `${ano}-01-01`, dias: [3, 5], dia_mantido: 5, intervalo_domingo: 21 }] },
  ];
  const pessoas = [
    ['ana', 'Ana Souza', 'Operadora de caixa', '#c00000'],
    ['bruno', 'Bruno Lima', 'Operador de caixa'],
    ['carla', 'Carla Dias', 'Operadora de caixa'],
    ['diego', 'Diego Rocha', 'Repositor'],
    ['elisa', 'Elisa Prado', 'Repositora'],
    ['fabio', 'Fábio Nunes', 'Repositor'],
    ['gabi', 'Gabriela Reis', 'Fiscal', '#0070c0'],
    ['hugo', 'Hugo Alves', 'Fiscal'],
    ['iris', 'Íris Melo', 'Jovem aprendiz'],
    ['joao', 'João Pires', 'Operador de caixa'],
  ];
  const colaboradores = pessoas.map(([k, nome, funcao, cor = '']) => ({ id: id(k), nome, funcao, cor, ativo: true, contrato_ate: null }));
  const inicio = `${ano}-01-01`;
  const regraTurma = (k, turma, semanas) => ({
    id: id(`r-${k}`), colaborador_id: id(k), inicio, turma_id: id(turma), dias_fixos: [],
    ciclo_base: somarDias(domingo, 7 * semanas), ciclo_intervalo: null,
  });
  const regras_folga = [
    regraTurma('ana', 'ta', 0), regraTurma('bruno', 'tb', 1), regraTurma('carla', 'ta', 2),
    regraTurma('diego', 'tb', 0), regraTurma('elisa', 'ta', 1), regraTurma('fabio', 'tb', 2),
    regraTurma('joao', 'ta', 1),
    { id: id('r-gabi'), colaborador_id: id('gabi'), inicio, turma_id: null, dias_fixos: [1], ciclo_base: domingo, ciclo_intervalo: 14 },
    { id: id('r-hugo'), colaborador_id: id('hugo'), inicio, turma_id: null, dias_fixos: [3], ciclo_base: somarDias(domingo, 7), ciclo_intervalo: 14 },
    { id: id('r-iris'), colaborador_id: id('iris'), inicio, turma_id: null, dias_fixos: [0, 6], ciclo_base: null, ciclo_intervalo: null },
  ];
  const afastamentos = [
    { id: id('a1'), colaborador_id: id('fabio'), tipo: 'ferias', inicio: somarDias(hoje, 1), fim: somarDias(hoje, 15), feriado_ref: null, observacao: '' },
  ];
  const feriados = [
    { data: `${ano}-12-25`, nome: 'Natal' },
    { data: `${ano}-11-15`, nome: 'Proclamação da República' },
  ];
  const padrao = [{
    id: 1,
    conteudo: {
      turnos: {
        [id('t06')]: [{ id: id('diego') }, { id: id('elisa') }],
        [id('t08')]: [{ id: id('ana') }, { id: id('bruno'), nota: 'saída 15h · cobre o caixa 3' }, { id: id('fabio') }],
        [id('t14')]: [{ id: id('carla') }, { id: id('joao') }],
      },
      grupos: {
        [id('gf')]: [{ id: id('gabi'), valores: { Horário: '07:00 – 15:20', Intervalo: '11:00 – 12:00' } }, { id: id('hugo'), valores: { Horário: '13:40 – 22:00', Intervalo: '18:00 – 19:00' } }],
        [id('gj')]: [{ id: id('iris'), valores: { Horário: '09:00 – 15:00', Setor: 'Hortifrúti' } }],
      },
    },
  }];
  return { turnos, grupos, turmas, colaboradores, regras_folga, afastamentos, feriados, padrao, escalas: [] };
}
