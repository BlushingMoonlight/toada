/*
  Desfazer a exclusão (V11a, DEC-136): a tela que o link do e-mail do pedido abre (workflow 14, DEC-135).
  O código vem depois do # (o navegador não manda essa parte ao servidor das páginas) e sai do endereço na hora.
  Só desfaz com o toque no botão: um programa que abre links do e-mail sozinho não desfaz nada.
*/
(function () {
  var T = window.Toada;
  var $ = function (id) { return document.getElementById(id); };
  var m = /(?:^#|&)c=([0-9a-f]{64})(?:&|$)/.exec(location.hash);
  var codigo = m ? m[1] : '';
  if (location.hash && history.replaceState) history.replaceState(null, '', location.pathname + location.search);
  var VENCIDO = 'Este link não vale mais: já foi usado ou passou dos 7 dias.';
  // Sem o código no endereço (a página foi recarregada ou aberta sem o link): não dá para saber se venceu.
  var SEM_CODIGO = 'Abra de novo o link do e-mail para desfazer.';
  function avisar(texto) { var a = $('desfazer-erro'); a.querySelector('[data-texto]').textContent = texto; a.hidden = !texto; }
  function fim() { $('desfazer').hidden = true; $('entrar').hidden = false; }
  if (!codigo) { $('explica').hidden = true; avisar(SEM_CODIGO); fim(); return; }
  $('desfazer').addEventListener('click', function () {
    var b = this; T.tela.ocupado(b, true, 'Desfazendo'); avisar('');
    T.chamar('conta/desfazer', { codigo: codigo }, { comSessao: false }).then(function (r) {
      T.tela.ocupado(b, false);
      if (r.ok) { $('explica').hidden = true; $('feito').hidden = false; fim(); return; }
      if (r.motivo === 'codigo_invalido') { $('explica').hidden = true; avisar(VENCIDO); fim(); return; }
      avisar(r.motivo === 'sem_internet' ? 'Sem internet agora. Confira a conexão e tente de novo.' : 'Não deu para desfazer agora. Tente de novo.');
    });
  });
})();
