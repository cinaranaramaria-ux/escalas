import { estado, supabaseConfigurado } from '../store.js';
import { aviso, botao, campo, h, icone, limpar } from '../ui.js';

const marca = () => h('div', { class: 'marca' }, h('span', { class: 'marca-logo' }, icone('ok')), 'Escalas');

function entrarNaDemonstracao() {
  sessionStorage.setItem('escalas.modo', 'demo');
  location.href = `${location.pathname}?demo`;
}

export function telaLogin(raiz, aoEntrar, erroInicial) {
  let modo = 'entrar'; // entrar | criar | recuperar
  const cartao = h('form', { class: 'cartao cartao-login', novalidate: true });
  limpar(raiz, h('div', { class: 'tela-login' }, cartao));

  const desenhar = (mensagem) => {
    const email = h('input', { type: 'email', autocomplete: 'email', required: true, placeholder: 'voce@empresa.com.br' });
    const senha = h('input', { type: 'password', autocomplete: modo === 'criar' ? 'new-password' : 'current-password', required: true, minlength: 8 });
    const nome = h('input', { type: 'text', autocomplete: 'name', required: true, placeholder: 'Como você quer ser chamado' });
    const lembrar = h('input', { type: 'checkbox', checked: true });
    const enviar = botao({ entrar: 'Entrar', criar: 'Criar conta', recuperar: 'Enviar link' }[modo], { tipo: 'primario', type: 'submit', class: 'btn-bloco' });
    const area = h('div', { 'aria-live': 'polite' }, mensagem || null);

    cartao.onsubmit = async (ev) => {
      ev.preventDefault();
      if (!email.value.includes('@')) return limpar(area, aviso('erro', 'Informe um e-mail válido.'));
      if (modo !== 'recuperar' && senha.value.length < 8) return limpar(area, aviso('erro', 'A senha precisa ter pelo menos 8 caracteres.'));
      enviar.disabled = true;
      try {
        if (modo === 'entrar') {
          await estado.api.entrar(email.value.trim(), senha.value, lembrar.checked);
          return aoEntrar();
        }
        if (modo === 'criar') {
          const r = await estado.api.cadastrar(email.value.trim(), senha.value, nome.value.trim());
          if (!r.confirmarEmail) return aoEntrar();
          modo = 'entrar';
          return desenhar(aviso('ok', 'Conta criada. Abra o e-mail de confirmação e depois entre aqui.'));
        }
        await estado.api.recuperarSenha(email.value.trim());
        modo = 'entrar';
        desenhar(aviso('ok', 'Se o e-mail estiver cadastrado, você receberá um link para criar nova senha.'));
      } catch (e) {
        limpar(area, aviso('erro', e.message));
      } finally {
        enviar.disabled = false;
      }
    };

    const trocar = (m) => h('button', { type: 'button', class: 'btn btn-fantasma btn-pequeno', onclick: () => { modo = m; desenhar(); } },
      { entrar: 'Já tenho conta', criar: 'Criar conta', recuperar: 'Esqueci a senha' }[m]);

    const configurado = supabaseConfigurado();
    limpar(cartao,
      marca(),
      h('p', { class: 'subtitulo' }, {
        entrar: 'Entre para ver e montar as escalas da equipe.',
        criar: 'Depois de criar, um administrador libera seu acesso.',
        recuperar: 'Enviaremos um link para você criar uma nova senha.',
      }[modo]),
      configurado ? [
        modo === 'criar' ? campo('Seu nome', nome) : null,
        campo('E-mail', email),
        modo !== 'recuperar' ? campo('Senha', senha, modo === 'criar' ? 'Mínimo de 8 caracteres.' : null) : null,
        modo === 'entrar' ? h('label', { class: 'opcao' }, lembrar, h('span', null, 'Manter conectado neste aparelho',
          h('small', null, 'Desmarque em computadores compartilhados.'))) : null,
        area,
        enviar,
        h('div', { class: 'linha', style: { justifyContent: 'center' } },
          modo !== 'entrar' ? trocar('entrar') : [trocar('criar'), trocar('recuperar')]),
        h('div', { class: 'separador' }, 'ou'),
      ] : aviso('info', 'Este site ainda não está ligado a um banco de dados. Você pode conhecer tudo no modo demonstração.'),
      botao('Conhecer com dados de exemplo', { tipo: configurado ? 'secundario' : 'primario', icone: 'gerar', class: 'btn-bloco', aoClicar: entrarNaDemonstracao }),
      h('p', { class: 'dica', style: { textAlign: 'center' } }, 'A demonstração não grava nada no servidor.'));
    (configurado ? (modo === 'criar' ? nome : email) : cartao.querySelector('button'))?.focus();
  };
  desenhar(erroInicial ? aviso('erro', erroInicial) : null);
}

/** Aberta pelo link "Esqueci a senha" do e-mail. */
export function telaNovaSenha(raiz, aoConcluir) {
  const senha = h('input', { type: 'password', autocomplete: 'new-password', minlength: 8, required: true });
  const repetir = h('input', { type: 'password', autocomplete: 'new-password', minlength: 8, required: true });
  const area = h('div', { 'aria-live': 'polite' });
  const enviar = botao('Salvar nova senha', { tipo: 'primario', type: 'submit', class: 'btn-bloco' });
  const form = h('form', {
    class: 'cartao cartao-login', novalidate: true,
    onsubmit: async (ev) => {
      ev.preventDefault();
      if (senha.value.length < 8) return limpar(area, aviso('erro', 'A senha precisa ter pelo menos 8 caracteres.'));
      if (senha.value !== repetir.value) return limpar(area, aviso('erro', 'As duas senhas não são iguais.'));
      enviar.disabled = true;
      try {
        await estado.api.definirSenha(senha.value);
        aoConcluir();
      } catch (e) {
        limpar(area, aviso('erro', e.message));
        enviar.disabled = false;
      }
    },
  }, marca(), h('p', { class: 'subtitulo' }, 'Crie uma nova senha para entrar.'),
  campo('Nova senha', senha, 'Mínimo de 8 caracteres.'), campo('Repita a nova senha', repetir), area, enviar);
  limpar(raiz, h('div', { class: 'tela-login' }, form));
  senha.focus();
}

export function telaPendente(raiz, aoAtualizar) {
  const p = estado.sessao.perfil;
  limpar(raiz, h('div', { class: 'tela-login' }, h('div', { class: 'cartao cartao-login' },
    marca(),
    h('h2', { style: { textAlign: 'center' } }, 'Aguardando liberação'),
    aviso('info', `A conta ${p.email} foi criada. Peça a um administrador para abrir Configurar → Usuários e liberar seu acesso.`),
    botao('Já fui liberado — atualizar', { tipo: 'primario', class: 'btn-bloco', aoClicar: aoAtualizar }),
    botao('Sair', { tipo: 'fantasma', class: 'btn-bloco', aoClicar: async () => { await estado.api.sair(); location.reload(); } }))));
}
