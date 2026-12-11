/*
  A sua cidade (o passo de T5, "Clima: diga a sua cidade"; DEC-252 no toada-sistema). Fala com o workflow 63 (POST
  /cidade e /cidade/salvar), sempre com a sessão.
  - Só o nome que a pessoa escreve vai ao servidor; ele busca no Open-Meteo e grava a primeira cidade do Brasil que achar,
    e devolve o nome e o estado, que a tela mostra para a pessoa conferir. As coordenadas nunca chegam aqui.
  - "Apagar a cidade" apaga na hora: sem cidade, T5 só deixa de mostrar o clima.
  - Sem internet, nada entra na fila: a cidade não é registro do dia.
  - Nada do que vem do servidor vai para o HTML como código: só textContent.
*/
(function () {
  var T = window.Toada;
  var $ = function (id) { return document.getElementById(id); };
  if (!T.sessao()) { T.sessaoAcabou(); return; }
  var volta = 'corrida.html';
  $('voltar').href = volta; $('voltar-nome').textContent = 'Corrida de hoje';

  var VAZIOS = {
    sem_consentimento: ['Sem a permissão dos dados de saúde', 'Sem ela, o Toada não guarda os seus treinos nem a cidade do clima. Dá para dar a permissão de novo em Privacidade e dados.', true],
    aguardando: ['Falta o seu responsável', 'A cidade do clima abre quando o seu responsável confirmar o vínculo. Até lá, nada fica guardado.'],
  };
  var TEXTOS = {
    cidade_nao_achada: 'Não achamos essa cidade no Brasil. Confira o nome.',
    pedido_invalido: 'Escreva o nome da cidade.',
    sem_internet: 'Sem internet agora. Confira a conexão e tente de novo.',
    erro: 'Não deu para salvar agora. Tente de novo em alguns minutos.',
  };
  function estado(qual, texto) {
    ['carregando', 'falhou', 'vazio', 'conteudo'].forEach(function (id) { $(id).hidden = id !== qual; });
    if (qual === 'falhou') $('falhou').querySelector('[data-texto]').textContent = texto;
    $('acao').hidden = qual !== 'conteudo';
  }
  var aguardando = function () { return (T.sessao() || {}).estado === 'aguardando_responsavel'; };
  function vazio(motivo) {
    var v = VAZIOS[motivo];
    $('vazio-titulo').textContent = v[0]; $('vazio-texto').textContent = v[1];
    $('vazio-privacidade').hidden = !v[2];
    estado('vazio');
  }
  function recusa(r) {
    if (r.motivo === 'sem_conta' && aguardando()) { vazio('aguardando'); return true; }
    if (r.motivo === 'sem_consentimento') { vazio(r.motivo); return true; }
    return false;
  }
  var nomeDe = function (c) { return c.nome + (c.estado ? ', ' + c.estado : ''); };
  function mostrar(c) {
    $('cidade-atual').hidden = !c;
    $('cidade-atual').textContent = c ? 'Agora: ' + nomeDe(c) + '.' : '';
    $('perigo').hidden = !c;
  }
  function aviso(texto) { var a = $('salvar-erro'); a.querySelector('[data-texto]').textContent = texto || ''; a.hidden = !texto; }
  var texto = function (r) { return TEXTOS[r.motivo === 'sem_internet' || r.status === 0 ? 'sem_internet' : r.motivo] || TEXTOS.erro; };

  if (aguardando()) { vazio('aguardando'); return; }
  T.chamar('cidade', {}).then(function (r) {
    if (r.ok) { mostrar(r.cidade || null); estado('conteudo'); return; }
    if (recusa(r)) return;
    estado('falhou', r.motivo === 'sem_internet' ? TEXTOS.sem_internet : 'Tente de novo em alguns minutos.');
  });

  $('cidade').addEventListener('input', function () { T.tela.limparErro($('cidade')); aviso(''); });
  $('conteudo').addEventListener('submit', function (e) {
    e.preventDefault();
    aviso('');
    var nome = $('cidade').value.trim().replace(/\s+/g, ' ');
    if (nome.length < 2) { T.tela.mostrarErro($('cidade'), TEXTOS.pedido_invalido); $('cidade').focus(); return; }
    var b = $('salvar');
    T.tela.ocupado(b, true, 'Procurando');
    T.chamar('cidade/salvar', { nome: nome }).then(function (r) {
      T.tela.ocupado(b, false);
      if (r.ok && r.cidade) { mostrar(r.cidade); $('cidade').value = ''; aviso(''); location.replace(volta); return; }
      if (recusa(r)) return;
      if (r.motivo === 'cidade_nao_achada') { T.tela.mostrarErro($('cidade'), TEXTOS.cidade_nao_achada); $('cidade').focus(); return; }
      aviso(texto(r));
    });
  });
  $('apagar').addEventListener('click', function () {
    var b = $('apagar');
    T.tela.ocupado(b, true, 'Apagando');
    T.chamar('cidade/salvar', { apagar: true }).then(function (r) {
      T.tela.ocupado(b, false);
      if (r.ok) { mostrar(null); $('cidade-atual').hidden = false; $('cidade-atual').textContent = 'Cidade apagada. Sem ela, a Corrida de hoje não mostra o clima.'; return; }
      if (recusa(r)) return;
      aviso(texto(r));
    });
  });
})();
