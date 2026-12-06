/*
  A entrada do administrador (AE) e a sessão dele (DEC-146, DEC-147), sobre o workflow 75.
  - A sessão do administrador é outra, guardada à parte neste aparelho (toada-sessao-admin); o token vai só no
    cabeçalho. A lembrança do aparelho (toada-admin-lembrado) guarda o token dela e o e-mail, para pedir só a senha.
  - Nenhuma resposta diz se um e-mail é o do administrador: o erro da entrada é um só, e o "Mandar o código" da senha
    nova responde igual para qualquer e-mail.
  - O código só vale com o desafio que o servidor devolve a quem acertou a senha (ou pediu a senha nova); o desafio
    fica só na memória desta página, nunca guardado.
  - A senha e o código nunca ficam guardados no aparelho. Nada do que vem do servidor vai para o HTML como código.
*/
(function () {
  var T = window.Toada;
  var tela = document.documentElement.dataset.tela;
  var $ = function (id) { return document.getElementById(id); };
  var SESSAO = 'toada-sessao-admin', LEMBRADO = 'toada-admin-lembrado';
  var TOKEN = /^[A-Za-z0-9_-]{43}$/, EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var sessao = function () { var s = T.ler(SESSAO); return s && TOKEN.test(s.token || '') && Date.parse(s.vale_ate) > Date.now() ? s : null; };
  var lembrado = function () { var l = T.ler(LEMBRADO); return l && TOKEN.test(l.token || '') && EMAIL.test(l.email || '') ? l : null; };
  // O nome do aparelho, só para a lista de aparelhos (nada que identifique a pessoa).
  var aparelho = function () {
    var u = navigator.userAgent || '', nav = /Edg\//.test(u) ? 'Edge' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'Navegador';
    var onde = /iPad|Macintosh.*Mobile/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad' : /iPhone/.test(u) ? 'iPhone' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : '';
    return onde ? nav + ' no ' + onde : nav;
  };
  var hora = function (min) { return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(Date.now() + min * 60000)).replace(':', 'h'); };
  var ERROS = {
    sem_internet: 'Sem internet agora. Confira a conexão e tente de novo.',
    email_invalido: 'Confira o e-mail: falta o @ ou o ponto.',
    muitos_pedidos: 'Já mandamos muitos códigos nesta hora. Espere um pouco e tente de novo.',
    email_falhou: 'Não deu para mandar o e-mail agora. Tente de novo em alguns minutos.',
    senha_curta: 'A senha precisa de no mínimo 12 caracteres.',
    senha_longa: 'A senha pode ter no máximo 200 caracteres.',
    desafio_vencido: 'Passou o tempo deste código. Entre de novo com a senha para receber outro.',
    senha_fechada_hoje: 'Muitos códigos errados hoje. A senha nova volta a funcionar amanhã; a entrada com a senha continua.',
    erro: 'Não deu para fazer isso agora. Tente de novo.',
  };
  var faltam = function (r) {
    var n = Number(r.restam) || 0;
    return n > 0 ? ' Falta' + (n === 1 ? ' 1 tentativa' : 'm ' + n + ' tentativas') + ' antes do bloqueio de 15 minutos.' : '';
  };
  var erroDe = function (r) {
    if (r.motivo === 'nao_confere') return 'E-mail ou senha não conferem.' + faltam(r);
    if (r.motivo === 'codigo_nao_confere') return 'Esse código não vale: confira o último e-mail do Toada ou peça outro (vale 10 minutos).' + faltam(r);
    return Object.prototype.hasOwnProperty.call(ERROS, r.motivo) ? ERROS[r.motivo] : ERROS.erro;
  };
  // "Mostrar a senha": troca o tipo do campo, sem guardar nada.
  Array.prototype.forEach.call(document.querySelectorAll('[data-mostrar]'), function (c) {
    c.addEventListener('change', function () { $(c.dataset.mostrar).type = c.checked ? 'text' : 'password'; });
  });
  function entrou(r) {
    T.gravar(SESSAO, { token: r.token, vale_ate: r.vale_ate || new Date(Date.now() + 8 * 3600000).toISOString() });
    if (r.lembranca) T.gravar(LEMBRADO, { token: r.lembranca, email: email });
    location.replace('index.html');
  }

  // ---------- AH: o Hoje do administrador (por enquanto, só sair) ----------
  if (tela === 'AH') {
    var s = sessao();
    if (!s) { location.replace('entrar.html'); return; }
    var sair = function (botao, todos) {
      T.tela.ocupado(botao, true, 'Saindo');
      var l = lembrado();
      T.chamar('admin/sair', { todos: todos, lembranca: '' }, { token: s.token }).then(function (r) {
        T.tela.ocupado(botao, false);
        if (todos && !r.ok && r.motivo !== 'sem_sessao') { $('erro-sair').textContent = erroDe(r); $('erro-sair').hidden = false; return; }
        // "Sair de todos" esquece também este aparelho no servidor; aqui, a lembrança sai junto.
        T.gravar(SESSAO, null);
        if (todos && l) T.gravar(LEMBRADO, null);
        location.replace('entrar.html');
      });
    };
    $('sair').addEventListener('click', function () { sair($('sair'), false); });
    $('sair-todos').addEventListener('click', function () { sair($('sair-todos'), true); });
    return;
  }
  if (tela !== 'AE') return;

  // ---------- AE: a entrada ----------
  if (sessao()) { location.replace('index.html'); return; }
  var email = '', l0 = lembrado(), desafio = '', desafioSenha = '';
  var campoEmail = $('email'), campoSenha = $('senha'), continuar = $('continuar');
  var passos = { entrar: ['passo-entrar', 'acoes-entrar'], codigo: ['passo-codigo', 'acoes-codigo'], senha: ['passo-senha', 'acoes-senha'] };
  function ver(qual) {
    Object.keys(passos).forEach(function (k) { passos[k].forEach(function (id) { $(id).hidden = k !== qual; }); });
    var foco = { entrar: l0 ? campoSenha : campoEmail, codigo: $('codigo'), senha: $('email-senha') }[qual];
    if (foco) foco.focus();
  }
  function prepararEntrar() {
    l0 = lembrado();
    $('caixa-email').hidden = !!l0; $('lembrado-ajuda').hidden = !l0; $('esquecer').hidden = !l0; $('codigo-depois').hidden = !!l0;
    $('continuar').querySelector('[data-rotulo]').textContent = l0 ? 'Entrar' : 'Continuar';
    if (l0) campoEmail.value = l0.email;
    conferir();
  }
  var conferir = function () { if (!continuar.hasAttribute('aria-busy')) continuar.disabled = campoSenha.value === '' || (!l0 && campoEmail.value.trim() === ''); };
  function bloqueou(r) {
    $('bloqueado').querySelector('[data-texto]').textContent = 'Foram 5 tentativas erradas deste lugar. Dá para tentar de novo às ' + hora(Number(r.espera_minutos) || 15) + '. Cada tentativa fica no registro.';
    $('bloqueado').hidden = false;
  }
  campoEmail.addEventListener('input', conferir);
  campoSenha.addEventListener('input', function () { T.tela.limparErro(campoSenha); conferir(); });
  $('passo-entrar').addEventListener('submit', function (e) {
    e.preventDefault();
    if (continuar.hasAttribute('aria-busy') || continuar.disabled) return;
    email = (l0 ? l0.email : campoEmail.value).trim().toLowerCase();
    if (!EMAIL.test(email)) { T.tela.mostrarErro(campoSenha, ERROS.email_invalido); return; }
    $('bloqueado').hidden = true;
    T.tela.ocupado(continuar, true, 'Conferindo');
    T.chamar('admin/entrar', { email: email, senha: campoSenha.value, lembranca: l0 ? l0.token : '', aparelho: aparelho() }, { comSessao: false }).then(function (r) {
      T.tela.ocupado(continuar, false);
      if (r.ok && r.token) { campoSenha.value = ''; entrou(r); return; }
      if (r.ok) { desafio = TOKEN.test(r.desafio || '') ? r.desafio : ''; campoSenha.value = ''; conferir(); $('codigo').value = ''; $('reenviado').hidden = true; ver('codigo'); return; }
      conferir();
      if (r.motivo === 'bloqueado') { bloqueou(r); return; }
      T.tela.mostrarErro(campoSenha, erroDe(r));
      campoSenha.focus();
    });
  });
  $('esquecer').addEventListener('click', function () {
    var l = lembrado();
    T.gravar(LEMBRADO, null);
    // Esquece também no servidor; a resposta não muda nada aqui.
    if (l) T.chamar('admin/sair', { todos: false, lembranca: l.token }, { comSessao: false });
    campoEmail.value = ''; prepararEntrar(); ver('entrar');
  });

  // O código: entra sozinho com os 6 números.
  var campo = $('codigo'), mandando = false;
  campo.addEventListener('input', function () {
    campo.value = campo.value.replace(/\D/g, '').slice(0, 6);
    T.tela.limparErro(campo); $('reenviado').hidden = true;
    if (campo.value.length !== 6 || mandando) return;
    mandando = true; campo.setAttribute('aria-busy', 'true');
    T.chamar('admin/codigo', { desafio: desafio, codigo: campo.value, lembrar: $('lembrar').checked, aparelho: aparelho() }, { comSessao: false }).then(function (r) {
      mandando = false; campo.removeAttribute('aria-busy');
      if (r.ok && r.token) { entrou(r); return; }
      campo.value = '';
      if (r.motivo === 'bloqueado') { ver('entrar'); bloqueou(r); return; }
      if (r.motivo === 'desafio_vencido') { vencido(); return; }
      T.tela.mostrarErro(campo, erroDe(r));
      campo.focus();
    });
  });
  $('reenviar').addEventListener('click', function () {
    var b = $('reenviar');
    if (b.hasAttribute('aria-busy')) return;
    T.tela.ocupado(b, true, 'Mandando');
    T.chamar('admin/reenviar', { desafio: desafio, aparelho: aparelho() }, { comSessao: false }).then(function (r) {
      T.tela.ocupado(b, false);
      if (r.ok) { $('reenviado').hidden = false; return; }
      if (r.motivo === 'bloqueado') { ver('entrar'); bloqueou(r); return; }
      if (r.motivo === 'desafio_vencido') { vencido(); return; }
      T.tela.mostrarErro(campo, erroDe(r));
    });
  });
  // O desafio venceu (30 minutos depois da senha certa): volta para "Entrar", com o recado.
  function vencido() {
    desafio = ''; prepararEntrar(); ver('entrar');
    T.tela.mostrarErro(campoSenha, ERROS.desafio_vencido);
  }

  // Criar a senha: o e-mail e "Mandar o código"; depois o código, a senha nova e "Criar a senha".
  var emailSenha = $('email-senha'), mandarSenha = $('mandar-senha'), codigoSenha = $('codigo-senha'), senhaNova = $('senha-nova');
  var fase = 'email';
  var rotulo = function (t) { mandarSenha.querySelector('[data-rotulo]').textContent = t; mandarSenha.dataset.texto = t; };
  var conferirSenha = function () {
    if (mandarSenha.hasAttribute('aria-busy')) return;
    mandarSenha.disabled = fase === 'email' ? emailSenha.value.trim() === '' : (codigoSenha.value.length !== 6 || senhaNova.value === '');
  };
  function abrirSenha() {
    fase = 'email'; rotulo('Mandar o código');
    emailSenha.value = l0 ? l0.email : campoEmail.value.trim(); emailSenha.disabled = false;
    $('senha-nova-campos').hidden = true; codigoSenha.value = ''; senhaNova.value = '';
    conferirSenha(); ver('senha');
  }
  $('ir-senha').addEventListener('click', abrirSenha);
  [emailSenha, codigoSenha, senhaNova].forEach(function (c) {
    c.addEventListener('input', function () {
      if (c === codigoSenha) c.value = c.value.replace(/\D/g, '').slice(0, 6);
      T.tela.limparErro(c); conferirSenha();
    });
  });
  $('passo-senha').addEventListener('submit', function (e) {
    e.preventDefault();
    if (mandarSenha.hasAttribute('aria-busy') || mandarSenha.disabled) return;
    if (fase === 'email') {
      var em = emailSenha.value.trim().toLowerCase();
      if (!EMAIL.test(em)) { T.tela.mostrarErro(emailSenha, ERROS.email_invalido); return; }
      T.tela.ocupado(mandarSenha, true, 'Mandando o código');
      T.chamar('admin/senha-pedir', { email: em, aparelho: aparelho() }, { comSessao: false }).then(function (r) {
        T.tela.ocupado(mandarSenha, false);
        if (!r.ok) { T.tela.mostrarErro(emailSenha, r.motivo === 'bloqueado' ? 'Entrada bloqueada por 15 minutos. Dá para tentar de novo às ' + hora(Number(r.espera_minutos) || 15) + '.' : erroDe(r)); conferirSenha(); return; }
        desafioSenha = TOKEN.test(r.desafio || '') ? r.desafio : '';
        fase = 'senha'; rotulo('Criar a senha'); emailSenha.disabled = true;
        $('senha-nova-campos').hidden = false; conferirSenha(); codigoSenha.focus();
      });
      return;
    }
    if (senhaNova.value.length < 12) { T.tela.mostrarErro(senhaNova, ERROS.senha_curta); return; }
    T.tela.ocupado(mandarSenha, true, 'Criando a senha');
    T.chamar('admin/senha', { desafio: desafioSenha, codigo: codigoSenha.value, senha: senhaNova.value, aparelho: aparelho() }, { comSessao: false }).then(function (r) {
      T.tela.ocupado(mandarSenha, false);
      if (r.ok) {
        // A senha nova esqueceu os aparelhos no servidor: aqui também.
        T.gravar(LEMBRADO, null); desafioSenha = ''; senhaNova.value = ''; codigoSenha.value = '';
        campoEmail.value = emailSenha.value; prepararEntrar(); ver('entrar');
        $('codigo-depois').textContent = 'Senha criada. Entre com ela: um código chega ao seu e-mail.';
        return;
      }
      conferirSenha();
      if (r.motivo === 'senha_curta' || r.motivo === 'senha_longa') { T.tela.mostrarErro(senhaNova, erroDe(r)); return; }
      if (r.motivo === 'senha_fechada_hoje') { codigoSenha.value = ''; T.tela.mostrarErro(codigoSenha, erroDe(r)); return; }
      if (r.motivo === 'bloqueado') { T.tela.mostrarErro(codigoSenha, 'Entrada bloqueada por 15 minutos. Dá para tentar de novo às ' + hora(Number(r.espera_minutos) || 15) + '.'); return; }
      codigoSenha.value = ''; T.tela.mostrarErro(codigoSenha, erroDe(r)); codigoSenha.focus();
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-voltar]'), function (b) {
    b.addEventListener('click', function () { prepararEntrar(); ver('entrar'); });
  });
  prepararEntrar(); ver('entrar');
})();
