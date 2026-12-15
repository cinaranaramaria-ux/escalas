// Diálogo de impressão da escala (modelo e tamanho), usado na Escala do dia e na Escala manual.
import { MODELOS, TAMANHOS, imprimir, modeloSalvo, salvarModelo, salvarTamanho, tamanhoSalvo } from '../impressao.js';
import { estado } from '../store.js';
import { dialogo, h } from '../ui.js';

export async function imprimirEscala(conteudo, { titulo = 'Imprimir escala' } = {}) {
  let tamanho = tamanhoSalvo();
  let modelo = modeloSalvo();
  const modelos = h('div', { class: 'cartoes-opcao duas', role: 'radiogroup', 'aria-label': 'Modelo da folha' },
    Object.entries(MODELOS).map(([k, m]) => h('label', { class: 'cartao-opcao' },
      h('input', { type: 'radio', name: 'modelo', value: k, checked: k === modelo, onchange: () => { modelo = k; } }),
      h('span', null, h('span', { class: `miniatura miniatura-${k}`, 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
        h('strong', null, m.nome), h('small', null, m.dica)))));
  const opcoes = h('div', { class: 'cartoes-opcao', role: 'radiogroup', 'aria-label': 'Tamanho da impressão' },
    Object.entries(TAMANHOS).map(([k, t]) => h('label', { class: 'cartao-opcao' },
      h('input', { type: 'radio', name: 'tamanho', value: k, checked: k === tamanho, onchange: () => { tamanho = k; } }),
      h('span', null, h('strong', null, t.nome), h('small', null, t.dica)))));
  const ok = await dialogo({
    titulo, descricao: 'Folha A4. No celular, escolha "Salvar como PDF" para compartilhar. A escolha fica lembrada neste aparelho.',
    corpo: h('div', { class: 'pilha' }, h('h3', null, 'Modelo'), modelos, h('h3', null, 'Tamanho'), opcoes),
    acoes: [{ texto: 'Cancelar', valor: false }, { texto: 'Imprimir', tipo: 'primario', icone: 'imprimir', valor: true }],
  });
  if (!ok) return;
  salvarTamanho(tamanho);
  salvarModelo(modelo);
  const cores = new Map(estado.colaboradores.filter((c) => c.cor).map((c) => [c.id, c.cor]));
  imprimir(conteudo, tamanho, { modelo, cores });
}
