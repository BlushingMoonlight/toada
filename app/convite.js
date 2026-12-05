/*
  Passo 17 (de 14 a 17; entrada.md, DEC-035, DEC-138): o e-mail do responsável, logo depois de entrar.
  Fala com o workflow 15 (POST /responsavel/convite), com a sessão do adolescente. O primeiro nome escrito no passo 4
  vai junto, para o convite dizer de quem é o pedido (DEC-137); nada mais do Começo sai do aparelho aqui.
*/
(function () {
  var T = window.Toada;
  var s = T.sessao();
  if (!s) { T.sessaoAcabou(); return; }
  // Só de 14 a 17: os outros seguem para o Hoje.
  if (s.faixa_etaria && s.faixa_etaria !== '14-17') { location.replace('hoje.html'); return; }
  var campo = document.getElementById('email-resp'), botao = document.getElementById('mandar');
  var TEXTOS = {
    sem_internet: 'Sem internet agora. Confira a conexão e tente de novo.',
    // O formato o app confere antes; do servidor, é o endereço que recusou o convite.
    email_invalido: 'O e-mail do responsável não recebeu o convite. Mande para outro e-mail.',
    formato: 'Confira o e-mail: falta o @ ou o ponto.',
    so_14_a_17: 'Com 18 anos, a conta não precisa mais de responsável.',
    pedido_invalido: 'Confira o e-mail: falta o @ ou o ponto.',
    email_do_proprio: 'Esse é o seu e-mail. Escreva o do seu responsável.',
    muitos_convites: 'Já saíram 5 convites hoje. Tente de novo amanhã.',
    muitos_pedidos_rede: 'Muitos convites saíram desta rede agora. Espere alguns minutos e tente de novo.',
    email_falhou: 'Não deu para mandar o convite agora. Tente de novo em alguns minutos.',
    erro: 'Não deu para mandar o convite agora. Tente de novo.',
  };
  var limiteDaRede = function (r) {
    return (Number(r.espera_minutos) || 0) > 60
      ? 'Muitos convites saíram desta rede hoje. Tente de novo mais tarde ou de outra rede, como os dados do celular.'
      : 'Muitos convites saíram desta rede agora. Espere alguns minutos e tente de novo.';
  };
  var texto = function (r) {
    if (r.motivo === 'muitos_pedidos_rede') return limiteDaRede(r);
    return Object.prototype.hasOwnProperty.call(TEXTOS, r.motivo) ? TEXTOS[r.motivo] : TEXTOS.erro; };
  var conferir = function () { if (!botao.hasAttribute('aria-busy')) botao.disabled = campo.value.trim() === ''; };
  campo.addEventListener('input', function () { T.tela.limparErro(campo); conferir(); });
  conferir();
  document.getElementById('form-convite').addEventListener('submit', function (e) {
    e.preventDefault();
    if (botao.hasAttribute('aria-busy')) return;
    var email = campo.value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { T.tela.mostrarErro(campo, TEXTOS.formato); campo.focus(); return; }
    if (s.email && email === s.email) { T.tela.mostrarErro(campo, TEXTOS.email_do_proprio); campo.focus(); return; }
    T.tela.ocupado(botao, true, 'Mandando o convite');
    var c = T.comeco();
    T.chamar('responsavel/convite', { email: email, nome: (c && typeof c.nome === 'string') ? c.nome : '' }).then(function (r) {
      // Mandado, ou o responsável já confirmou (outro aparelho): segue para o Hoje.
      if (r.ok) { location.replace('hoje.html'); return; }
      // O responsável já confirmou (de outro aparelho): a conta abre, o começo sobe, e segue para o Hoje.
      if (r.motivo === 'ja_confirmado') { T.contaAbriu(); T.subirComeco().then(function () { location.replace('hoje.html'); }); return; }
      // Fez 18 com a sessão de antes: a conta não espera mais responsável; a sessão passa a ser de 18+ e segue para o Hoje.
      if (r.motivo === 'so_14_a_17') { T.fezDezoito(); location.replace('hoje.html'); return; }
      T.tela.ocupado(botao, false); conferir();
      T.tela.mostrarErro(campo, texto(r)); campo.focus();
    });
  });
})();
