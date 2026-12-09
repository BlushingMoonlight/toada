/*
  Apps conectados (V9), Conectar a Polar (V9a), Polar (V9b) e Desconectar a Polar (V9b), as telas reais da entrega 3
  (PR E3-4; DEC-084, DEC-086 e DEC-253 no toada-sistema). Falam com o workflow 43 (POST /relogios,
  /relogio/polar/conectar e /relogio/polar/desconectar), sempre com a sessão.
  - V9a "Autorizo e conectar a Polar" grava o consentimento no servidor e recebe um state de uso único; o aparelho vai à
    página de autorização da Polar, com o Client ID que a Action "Publicar o site" grava em assets/config.js (o segredo
    POLAR_CLIENT_ID; no repositório, vazio). A Polar volta ao servidor, que guarda o token cifrado e manda de volta a V9
    com ?polar=conectada ou ?polar=falhou. O token nunca passa pelo aparelho.
  - De 14 a 17, o adolescente conecta sozinho (DEC-083), e V9a não fala de calorias nem de peso.
  - Desconectar apaga a autorização na hora; apagar os dados pede a confirmação de nível 2 (a mesma página).
  - Nada do que vem do servidor vai para o HTML como código: só textContent.
*/
(function () {
  var T = window.Toada;
  var tela = document.documentElement.dataset.tela;
  var $ = function (id) { return document.getElementById(id); };
  if (!T.sessao()) { T.sessaoAcabou(); return; }
  var CLIENTE = String((window.TOADA_CONFIG && window.TOADA_CONFIG.polar) || '');
  var VERSAO = 'polar-v1-rascunho';   // a versão do texto de V9a (o final vem com a Q-170)
  var adolescente = (T.sessao() || {}).faixa_etaria === '14-17';

  var VAZIOS = {
    sem_consentimento: ['Sem a permissão dos dados de saúde', 'Sem ela, o Toada não recebe dados do relógio. Dá para dar a permissão de novo em Privacidade e dados.', true],
    aguardando: ['Falta o seu responsável', 'Os apps conectados abrem quando o seu responsável confirmar o vínculo.'],
    fechado: ['Ainda não abriu', 'A conexão com a Polar abre em breve. Até lá, registre os treinos à mão na Corrida de hoje.'],
  };
  function estado(qual, texto) {
    ['carregando', 'falhou', 'vazio', 'conteudo'].forEach(function (id) { $(id).hidden = id !== qual; });
    if (qual === 'falhou') $('falhou').querySelector('[data-texto]').textContent = texto;
    if ($('acao')) $('acao').hidden = qual !== 'conteudo';
  }
  function vazio(motivo) {
    var v = VAZIOS[motivo];
    $('vazio-titulo').textContent = v[0]; $('vazio-texto').textContent = v[1];
    $('vazio-privacidade').hidden = !v[2];
    estado('vazio');
  }
  var aguardando = function () { return (T.sessao() || {}).estado === 'aguardando_responsavel'; };
  function recusa(r) {
    if (r.motivo === 'sem_conta' && aguardando()) { vazio('aguardando'); return true; }
    if (r.motivo === 'sem_consentimento') { vazio(r.motivo); return true; }
    // O 43 fica desligado até a credencial da Polar existir (DEC-188): o servidor responde 404.
    if (r.status === 404) { vazio('fechado'); return true; }
    return false;
  }
  var falhaDeRede = function (r) { return r.motivo === 'sem_internet' || r.status === 0; };
  function aviso(texto) { var a = $('acao-erro'); a.querySelector('[data-texto]').textContent = texto || ''; a.hidden = !texto; }
  // "hoje, 7h12", "ontem, 22h", "3 de dezembro".
  function quando(iso) {
    var d = new Date(iso); if (isNaN(d)) return '';
    var dia = function (x) { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(x); };
    var p = new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', minute: '2-digit', hour12: false, timeZone: 'America/Sao_Paulo' }).formatToParts(d);
    var h = Number((p.find(function (x) { return x.type === 'hour'; }) || {}).value) % 24, m = (p.find(function (x) { return x.type === 'minute'; }) || {}).value;
    var hora = h + 'h' + (m === '00' ? '' : m);
    var hoje = dia(new Date()), ontem = dia(new Date(Date.now() - 864e5));
    if (dia(d) === hoje) return 'hoje, ' + hora;
    if (dia(d) === ontem) return 'ontem, ' + hora;
    return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' }).format(d);
  }
  var dataCurta = function (iso) { return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(iso)); };

  function carregar(depois) {
    if (aguardando()) { vazio('aguardando'); return; }
    T.chamar('relogios', {}).then(function (r) {
      if (r.ok) { depois(r.polar || { estado: 'desconectada' }); return; }
      if (recusa(r)) return;
      estado('falhou', falhaDeRede(r) ? 'Sem internet agora. Confira a conexão e tente de novo.' : 'Tente de novo em alguns minutos.');
    });
  }

  // ---------- V9: Apps conectados ----------
  if (tela === 'V9') {
    var volta = new URLSearchParams(location.search).get('polar');
    if (volta === 'conectada' || volta === 'falhou') {
      history.replaceState(null, '', location.pathname);
      var rec = $('recado');
      rec.querySelector('[data-texto]').textContent = volta === 'conectada'
        ? 'Polar conectada. Os próximos treinos chegam sozinhos.'
        : 'A Polar não conectou. Tente de novo; se continuar, a equipe do Toada já foi avisada.';
      rec.hidden = false;
      setTimeout(function () { rec.hidden = true; }, 10000);
    }
    carregar(function (p) {
      var conectada = p.estado === 'conectada' || p.estado === 'vencida';
      $('polar-estado').textContent = p.estado === 'conectada'
        ? 'Conectada' + (p.ultima_sincronizacao ? ' · última vez: ' + quando(p.ultima_sincronizacao) : ' · nada chegou ainda')
        : p.estado === 'vencida' ? 'A conexão venceu' : 'Desconectada';
      $('linha-polar').href = conectada ? 'apps-polar.html' : 'apps-conectar.html';
      $('conectar').hidden = conectada;
      estado('conteudo');
      if (conectada) $('acao').hidden = true;
    });
  }

  // ---------- V9a: Conectar a Polar ----------
  if (tela === 'V9a') {
    if (adolescente) {
      $('li-treinos').textContent = 'os treinos (com o percurso, a frequência cardíaca, o ritmo, a cadência, a potência e as voltas)';
      Array.prototype.forEach.call(document.querySelectorAll('[data-so-adulto]'), function (x) { x.hidden = true; });
      $('so-adolescente').hidden = false;
    }
    if (aguardando()) vazio('aguardando');
    else if (!CLIENTE) vazio('fechado');
    else estado('conteudo');
    $('autorizo').addEventListener('click', function () {
      var b = $('autorizo');
      aviso('');
      T.tela.ocupado(b, true, 'Abrindo a Polar');
      T.chamar('relogio/polar/conectar', { versao: VERSAO }).then(function (r) {
        if (r.ok && /^[0-9a-f]{64}$/.test(r.state || '')) {
          location.href = 'https://flow.polar.com/oauth2/authorization?response_type=code&client_id=' + encodeURIComponent(CLIENTE) + '&state=' + r.state;
          return;
        }
        T.tela.ocupado(b, false);
        if (recusa(r)) return;
        aviso(falhaDeRede(r) ? 'Sem internet agora. Confira a conexão e tente de novo.' : 'Não deu para abrir a Polar agora. Tente de novo.');
      });
    });
  }

  // ---------- V9b: Polar ----------
  if (tela === 'V9b') {
    if (adolescente) $('li-temperatura').textContent = 'Temperatura';
    carregar(function (p) {
      if (p.estado === 'desconectada') { location.replace('apps.html'); return; }
      $('vencida').hidden = p.estado !== 'vencida';
      var v = String(p.versao_consentimento || '').match(/v(\d+)/);
      $('consentimento').textContent = 'Versão ' + (v ? v[1] : '1') + (p.conectada_em ? ', aceito em ' + dataCurta(p.conectada_em) : '');
      $('ultima').textContent = p.ultima_sincronizacao ? quando(p.ultima_sincronizacao) : 'Nada chegou ainda';
      estado('conteudo');
    });
  }

  // ---------- Desconectar a Polar ----------
  if (tela === 'V9b-desconectar') {
    if (aguardando()) vazio('aguardando'); else estado('conteudo');
    function desconectar(apagar, b) {
      aviso('');
      T.tela.ocupado(b, true, 'Desconectando');
      T.chamar('relogio/polar/desconectar', { apagar_dados: apagar }).then(function (r) {
        T.tela.ocupado(b, false);
        if (r.ok) { location.replace('apps.html'); return; }
        if (recusa(r)) return;
        aviso(falhaDeRede(r) ? 'Sem internet agora. Confira a conexão e tente de novo.' : 'Não deu para desconectar agora. Tente de novo.');
      });
    }
    $('manter').addEventListener('click', function () { desconectar(false, $('manter')); });
    $('quero-apagar').addEventListener('click', function () { $('escolha').hidden = true; $('confirmar').hidden = false; $('voltar-escolha').focus(); });
    $('voltar-escolha').addEventListener('click', function () { $('confirmar').hidden = true; $('escolha').hidden = false; $('quero-apagar').focus(); });
    $('apagar').addEventListener('click', function () { desconectar(true, $('apagar')); });
  }
})();
