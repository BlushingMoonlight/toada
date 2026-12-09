/*
  Você › Apps conectados (V9), Conectar a Polar (V9a) e Polar (V9b), com o "Desconectar" (DEC-086, DEC-300 do
  toada-sistema). Falam com o workflow 43, sempre com a sessão:
    relogios                  o estado da Polar da pessoa (nunca o token)
    relogio/polar/conectar    grava o consentimento relogio_polar e devolve o endereço de autorização da Polar
    relogio/polar/concluir    a volta da Polar: o code e o state que a Polar põe no endereço desta página (apps.html)
    relogio/polar/desconectar apaga a autorização; com apagar: true, apaga também o que veio da Polar
  O code e o state saem do endereço na hora (history.replaceState), antes de qualquer outra coisa, e a página não
  manda Referer. Nada do que vem do servidor vai para o HTML como código: só textContent.
*/
(function () {
  var T = window.Toada;
  var tela = document.documentElement.dataset.tela;
  var $ = function (id) { return document.getElementById(id); };

  // Os textos de erro (voz.md, 6.5): um por motivo do workflow 43.
  var ERROS = {
    sem_internet: 'Sem internet agora. Confira a conexão e tente de novo.',
    polar_indisponivel: 'A conexão com a Polar ainda não está aberta. Tente de novo mais tarde.',
    sem_consentimento: 'Para conectar a Polar, o Toada precisa da sua permissão para os dados de saúde. Dê de novo em Você › Privacidade e dados.',
    sem_consentimento_14: 'Para conectar a Polar, o Toada precisa da permissão para os dados de saúde. Se foi o seu responsável quem tirou, só ele pode dar de novo.',
    sem_conta: 'A conta ainda não está aberta. De 14 a 17, ela abre quando o seu responsável confirmar.',
    responsavel_retirou: 'Quem tirou a permissão dos dados de saúde foi o seu responsável. Só o responsável pode dar de novo.',
    state_invalido: 'A autorização da Polar não foi concluída a tempo. Conecte de novo.',
    codigo_vencido: 'A autorização da Polar venceu antes de chegar. Conecte de novo.',
    polar_consentimentos: 'Falta aceitar os termos de compartilhamento no app da Polar (Polar Flow). Aceite lá e conecte de novo.',
    polar_fora: 'A Polar não respondeu agora. Tente de novo em alguns minutos.',
    recusou: 'A Polar não foi conectada. Quando quiser, é só conectar de novo.',
    erro: 'Não deu para fazer isso agora. Tente de novo.',
    aguardando_responsavel: 'A Polar pode ser conectada quando o seu responsável confirmar a sua conta.',
    conta_pausada: 'O acesso da sua conta está pausado. Enquanto isso, não dá para conectar a Polar.',
  };
  var erroDe = function (motivo) {
    if (motivo === 'sem_consentimento' && (T.sessao() || {}).faixa_etaria === '14-17') motivo = 'sem_consentimento_14';
    return Object.prototype.hasOwnProperty.call(ERROS, motivo) ? ERROS[motivo] : ERROS.erro;
  };
  function avisar(texto, titulo) {
    var a = $('aviso'); if (!a) return;
    a.querySelector('[data-texto]').textContent = texto || '';
    var t = a.querySelector('[data-titulo]'); if (t) { t.textContent = titulo || ''; t.hidden = !titulo; }
    a.hidden = !texto;
  }
  function recado(texto) {
    var r = $('recado'); if (!r) return;
    r.querySelector('[data-texto]').textContent = texto; r.hidden = false;
    setTimeout(function () { r.hidden = true; }, 10000);
  }
  // Datas sempre no horário de Brasília.
  var data = function (iso) { return iso ? new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' }).format(new Date(iso)) : '—'; };
  var dataHora = function (iso) { return iso ? new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(iso)) : 'Ainda nada'; };

  // A volta da Polar: o code e o state saem do endereço antes de tudo (nem a sessão vencida os deixa no histórico).
  var volta = null;
  if (tela === 'V9') {
    var q = new URLSearchParams(location.search);
    if (q.has('code') || q.has('state') || q.has('error')) {
      volta = { code: q.get('code') || '', state: q.get('state') || '', recusou: q.has('error') };
      history.replaceState(null, '', location.pathname);
    }
  }

  if (!T.sessao()) { T.sessaoAcabou(); return; }

  function polarDe(r) { return (r && Array.isArray(r.relogios) ? r.relogios : []).filter(function (x) { return x && x.fabricante === 'polar'; })[0] || null; }

  // ---------- Apps conectados (V9) ----------
  if (tela === 'V9') {
    var sub = $('polar-sub'), linha = $('linha-polar'), acao = $('acao'), botao = $('acao-botao');
    var mostrar = function (r) {
      $('lista').removeAttribute('aria-busy');
      // 404: o workflow 43 ainda não está ligado (a credencial da Polar não existe): "Em breve", sem erro.
      if (!r.ok && r.status !== 404) { sub.textContent = 'Não deu para carregar'; avisar(erroDe(r.motivo)); return; }
      var p = r.ok ? polarDe(r) : null;
      if (!p || !p.disponivel) {
        sub.textContent = 'Em breve';
        linha.removeAttribute('href');
        acao.hidden = true; return;
      }
      // O que impede conectar agora (DEC-304 do toada-sistema): o motivo aparece ao abrir, não só depois do "Autorizo".
      if (p.estado !== 'conectada' && p.impedimento) {
        sub.textContent = 'Não conectada';
        linha.removeAttribute('href'); acao.hidden = true;
        avisar(erroDe(p.impedimento), 'Ainda não dá para conectar');
        return;
      }
      if (p.estado === 'conectada') {
        sub.textContent = 'Conectada · última vez ' + dataHora(p.ultima_sincronizacao_em);
        linha.href = 'apps-polar.html'; acao.hidden = true;
      } else if (p.estado === 'venceu') {
        sub.textContent = 'A autorização venceu';
        linha.href = 'apps-conectar.html';
        botao.textContent = 'Conectar de novo'; acao.hidden = false;
        avisar('Nada novo chega da Polar até você conectar de novo. O que já chegou continua no Toada.', 'A conexão com a Polar venceu');
      } else {
        sub.textContent = 'Não conectada';
        linha.href = 'apps-conectar.html';
        botao.textContent = 'Conectar a Polar'; acao.hidden = false;
      }
    };
    var carregar = function () { return T.chamar('relogios').then(mostrar); };

    // Recusou na Polar: o consentimento dado no "Autorizo" sai (o desconectar, mantendo o que houver). Só quando a
    // Polar ainda não está conectada: um link com ?error não desconecta quem já está.
    if (volta && volta.recusou) {
      avisar(ERROS.recusou);
      T.chamar('relogios').then(function (r) {
        var p = r.ok ? polarDe(r) : null;
        if (p && p.estado === 'desconectada') T.chamar('relogio/polar/desconectar', { apagar: false }).then(carregar);
        else mostrar(r);
      });
    }
    else if (volta) {
      sub.textContent = 'Conectando…';
      T.chamar('relogio/polar/concluir', { code: volta.code, state: volta.state }, { espera: 30000 }).then(function (r) {
        if (r.ok) { mostrar(r.relogios ? r : { ok: true, relogios: [] }); if (!r.relogios) carregar(); recado('Polar conectada. Os próximos treinos chegam sozinhos.'); }
        else { avisar(erroDe(r.motivo)); carregar(); }
      });
    } else carregar();
  }

  // ---------- Conectar a Polar (V9a) ----------
  if (tela === 'V9a') {
    var autorizo = $('autorizo');
    if ((T.sessao() || {}).faixa_etaria === '14-17') $('so-14').hidden = false;
    // Voltou da Polar pelo "voltar" do navegador (a página vem da memória): o botão solta.
    window.addEventListener('pageshow', function (e) { if (e.persisted) T.tela.ocupado(autorizo, false); });
    autorizo.addEventListener('click', function () {
      if (autorizo.hasAttribute('aria-busy')) return;
      avisar('');
      T.tela.ocupado(autorizo, true, 'Abrindo a Polar…');
      T.chamar('relogio/polar/conectar', { versao: autorizo.dataset.versao }).then(function (r) {
        // Só segue para a Polar (e só para o endereço dela).
        if (r.ok && typeof r.url === 'string' && r.url.indexOf('https://flow.polar.com/') === 0) { location.href = r.url; return; }
        T.tela.ocupado(autorizo, false); avisar(erroDe(r.ok ? 'erro' : r.motivo));
      });
    });
  }

  // ---------- Polar (V9b) ----------
  if (tela === 'V9b') {
    T.chamar('relogios').then(function (r) {
      var p = polarDe(r);
      if (!r.ok || !p) { avisar(erroDe(r.ok ? 'erro' : r.motivo)); return; }
      if (p.estado === 'desconectada') { location.replace('apps.html'); return; }
      $('desde').textContent = data(p.conectada_em);
      $('ultima').textContent = p.estado === 'venceu' ? 'A autorização venceu' : dataHora(p.ultima_sincronizacao_em);
      $('consentimento').textContent = 'Dado em ' + data(p.conectada_em) + (p.versao_consentimento ? ' · texto ' + p.versao_consentimento : '');
    });
  }

  // ---------- Desconectar (manter ou apagar) ----------
  function desconectar(botao, apagar) {
    botao.addEventListener('click', function () {
      if (botao.hasAttribute('aria-busy')) return;
      avisar('');
      T.tela.ocupado(botao, true, 'Desconectando…');
      T.chamar('relogio/polar/desconectar', { apagar: apagar }).then(function (r) {
        if (r.ok) { location.replace('apps.html?desconectou=' + (apagar ? 'apagou' : 'manteve')); return; }
        T.tela.ocupado(botao, false); avisar(erroDe(r.motivo));
      });
    });
  }
  if ($('manter')) desconectar($('manter'), false);
  if ($('apagar')) desconectar($('apagar'), true);

  if (tela === 'V9') {
    var d = new URLSearchParams(location.search).get('desconectou');
    if (d) {
      history.replaceState(null, '', location.pathname);
      recado(d === 'apagou' ? 'Polar desconectada. Os dados que vieram dela foram apagados.' : 'Polar desconectada. Os dados que já chegaram continuam no Toada.');
    }
  }
})();
