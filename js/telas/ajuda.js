// Ajuda: como o sistema funciona, glossário e perguntas frequentes.
import { dataBR, diaSemana, hojeISO, semanaDescontada, semanaDoDomingo, somarDias } from '../regras.js';
import { estado, modoDemo, podeEditar } from '../store.js';
import { botao, h, limpar, notificar } from '../ui.js';

const PASSOS = [
  ['Turnos', 'Cadastre os horários de trabalho, como 08:00 – 16:20.', '#/configurar/turnos'],
  ['Equipe', 'Cadastre cada pessoa e a regra de folga dela: turma 5×2, dias fixos ou ciclo.', '#/equipe'],
  ['Padrão', 'Monte a escala de um dia comum: quem trabalha em cada turno.', '#/configurar/padrao'],
  ['Gerar', 'No calendário, gere o mês. O sistema aplica folgas, férias e feriados.', '#/calendario'],
  ['Ajustar e imprimir', 'Abra o dia, ajuste o que precisar, publique e imprima.', '#/dia'],
];

const FAQ = [
  ['Qual a diferença entre rascunho e publicada?', 'O rascunho é salvo sozinho enquanto você edita, mas ainda não vale. A publicada é a versão oficial: é a que a equipe vê e a única que pode ser impressa. Editar uma escala publicada cria um rascunho; a versão publicada continua valendo até você publicar de novo.'],
  ['Por que alguém está de folga?', 'Na escala do dia, toque no nome dentro de "Folgas e ausências". O sistema mostra o motivo, por exemplo "Folga semanal da Turma A (terça e quinta)" ou "Férias (10/12 a 24/12)".'],
  ['Mudei a regra de alguém. As escalas antigas mudam?', 'Não. Escalas já publicadas ficam como estão. A nova regra vale a partir da data escolhida, para os dias gerados depois. Para refazer dias futuros, use "Gerar mês" e escolha refazer, ou ajuste os dias um a um.'],
  ['Como funciona o domingo no 5×2?', 'Cada pessoa folga um domingo a cada 21 dias: trabalha dois e folga o terceiro. Esse domingo substitui um dos dias da turma, e ela mantém só o "dia mantido". O administrador escolhe em Configurar → Regra do domingo se isso vale na semana anterior, na vigente ou na posterior.'],
  ['Alguém pode aparecer em dois lugares no mesmo dia?', 'Não. Ao adicionar uma pessoa que já está em outro turno, o sistema pergunta se deve movê-la. Se mesmo assim houver repetição, aparece um aviso em vermelho e a publicação fica bloqueada até resolver.'],
  ['E se duas pessoas editarem o mesmo dia?', 'O sistema percebe e pergunta qual versão deve continuar. Nada é sobrescrito sem você escolher, e suas alterações ficam guardadas no aparelho por segurança.'],
  ['Fiquei sem internet enquanto editava.', 'As alterações ficam guardadas neste aparelho. Quando a conexão voltar, toque em "Tentar de novo" ou abra o dia novamente para recuperar.'],
  ['Como dar folga compensatória de um feriado?', 'Cadastre o feriado em Configurar → Feriados. Depois, na ficha da pessoa, adicione uma "Folga extra" na data da folga e indique o feriado. A escala desse dia registra a compensação nas observações.'],
  ['Quem pode alterar as escalas?', 'Somente administradores. Usuários de leitura consultam e imprimem. Novas contas aguardam um administrador liberar em Configurar → Usuários.'],
];

const GLOSSARIO = [
  ['Turno', 'Horário de trabalho, com entrada e saída.'],
  ['Bloco extra', 'Lista à parte na escala, como Fiscais ou Jovem Aprendiz, com colunas livres.'],
  ['Padrão da escala', 'Quem trabalha em cada turno num dia comum. Ponto de partida para gerar os dias.'],
  ['Regra de folga', 'Como cada pessoa folga: turma 5×2, dias fixos e/ou ciclo.'],
  ['Turma 5×2', 'Grupo com dois dias de folga na semana e um domingo de folga a cada 21 dias.'],
  ['Afastamento', 'Férias, licença, atestado ou folga extra num período. Tem prioridade sobre a regra.'],
  ['Publicar', 'Tornar a escala do dia oficial. Só a publicada pode ser impressa.'],
];

export async function tela(raiz) {
  // O exemplo acompanha a regra do domingo em vigor.
  const hoje = hojeISO();
  const regra = semanaDoDomingo(estado.regrasDomingo, somarDias(hoje, (7 - diaSemana(hoje)) % 7));
  const { segunda } = semanaDescontada('2026-12-06', regra);
  const terca = dataBR(somarDias(segunda, 1));
  const quinta = dataBR(somarDias(segunda, 3));
  limpar(raiz,
    h('div', { class: 'pagina-topo' }, h('div', null,
      h('h1', null, 'Como funciona'),
      h('p', { class: 'subtitulo' }, 'Cinco passos para sair do zero até a escala impressa.'))),
    h('div', { class: 'pilha' },
      h('ol', { class: 'passos-ajuda' }, PASSOS.map(([titulo, texto, rota]) => h('li', { class: 'cartao' },
        h('h3', null, titulo), h('p', null, texto),
        podeEditar() || rota === '#/dia' ? h('a', { href: rota, class: 'texto-p' }, 'Abrir') : null))),
      h('section', { class: 'cartao' },
        h('header', { class: 'cartao-topo' }, h('h2', null, 'Exemplo completo')),
        h('div', { class: 'cartao-corpo pilha' },
          h('p', null, 'Ana está na Turma A (folga terça e quinta) e o domingo de referência dela é 6/12.'),
          h('ul', null,
            h('li', null, 'Domingo 6/12: folga (domingo do ciclo). Ela volta a folgar no domingo 27/12, 21 dias depois.'),
            h('li', null, `Terça ${terca}: trabalha, porque o domingo 6/12 conta nessa semana e ela mantém só a quinta.`),
            h('li', null, `Quinta ${quinta}: folga (dia mantido).`),
            h('li', null, 'Nas outras semanas: folga terça e quinta.')),
          h('p', { class: 'texto-2' }, 'Ao gerar o mês, cada dia já sai com a Ana no lugar certo: no turno do padrão quando trabalha, em "Folgas" quando folga.'))),
      h('section', { class: 'cartao faq' },
        h('header', { class: 'cartao-topo' }, h('h2', null, 'Perguntas frequentes')),
        FAQ.map(([p, r]) => h('details', null, h('summary', null, p), h('div', null, r)))),
      h('section', { class: 'cartao' },
        h('header', { class: 'cartao-topo' }, h('h2', null, 'Glossário')),
        h('dl', { class: 'glossario cartao-corpo' }, GLOSSARIO.flatMap(([t, d]) => [h('dt', null, t), h('dd', null, d)]))),
      h('section', { class: 'cartao' },
        h('header', { class: 'cartao-topo' }, h('h2', null, 'Rever orientações')),
        h('div', { class: 'cartao-corpo linha' },
          botao('Mostrar primeiros passos de novo', {
            icone: 'voltar', aoClicar: () => {
              localStorage.removeItem('escalas.passos.ocultar');
              notificar('Os primeiros passos voltarão a aparecer na Escala do dia enquanto houver etapas pendentes.');
            },
          }),
          botao('Abrir todas as dicas', {
            icone: 'ajuda', aoClicar: () => {
              ['dia', 'calendario', 'equipe', 'turnos', 'padrao', 'turmas', 'grupos', 'feriados', 'usuarios'].forEach((k) => localStorage.setItem(`escalas.ajuda.${k}`, 'aberta'));
              notificar('As caixas "Como funciona" de cada tela vão aparecer abertas.');
            },
          }),
          modoDemo() ? null : botao('Experimentar a demonstração', {
            icone: 'gerar', aoClicar: () => { sessionStorage.setItem('escalas.modo', 'demo'); location.href = `${location.pathname}?demo`; },
          })))));
}
