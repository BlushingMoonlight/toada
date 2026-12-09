/*
  Você › Avisos (V8), a tela real (PR 26; DEC-212 no toada-sistema).
  Fala com o workflow 52 (POST /avisos, /avisos/salvar, /avisos/inscricao e /avisos/inscricao/apagar), sempre com a
  sessão. "Ligar os avisos" pede a permissão do aparelho no próprio toque (o iPhone só pergunta assim), inscreve este
  aparelho com a chave pública do servidor e dá o consentimento dos avisos; o servidor manda na hora o "Avisos ligados".
  No iPhone e no iPad, só com o Toada aberto pela Tela de Início (iOS e iPadOS 16.4 ou mais novo).
  A faixa (14 a 17) e o limite que vale vêm do servidor; o app nunca calcula. Nada do servidor vai para o HTML como
  código: só textContent.
*/
(function () {
  var T = window.Toada;
  var $ = function (id) { return document.getElementById(id); };
  if (!T.sessao()) { T.sessaoAcabou(); return; }

  var ERROS = {
    sem_internet: 'Sem internet agora. Confira a conexão e tente de novo.',
    sem_resposta: 'Para ligar, toque em Permitir quando o aparelho perguntar.',
    sem_suporte: 'Este aparelho não conseguiu ligar os avisos agora. Tente de novo em alguns minutos.',
    sem_chave: 'Os avisos ainda não estão prontos. Tente de novo em alguns minutos.',
    responsavel_retirou: 'Quem tirou esta permissão foi o seu responsável. Só o responsável pode dar de novo.',
    aguardando_responsavel: 'Os avisos abrem quando o seu responsável confirmar o vínculo.',
    responsavel_nenhum: 'O seu responsável escolheu nenhum aviso por dia. Só ele muda isso, na área dele.',
    versao_invalida: 'Não deu para ligar agora. Feche e abra o Toada, e tente de novo.',
    erro: 'Não deu para fazer isso agora. Tente de novo.',
  };
  var erroDe = function (r) { return Object.prototype.hasOwnProperty.call(ERROS, r.motivo) ? ERROS[r.motivo] : ERROS.erro; };
  function avisar(id, texto) { var a = $(id); a.querySelector('[data-texto]').textContent = texto || ''; a.hidden = !texto; }
  function estado(qual, texto) {
    ['carregando', 'falhou', 'vazio', 'conteudo'].forEach(function (id) { $(id).hidden = id !== qual; });
    $('acao').hidden = qual !== 'conteudo';
    if (qual === 'falhou') $('falhou').querySelector('[data-texto]').textContent = texto || 'Tente de novo em alguns minutos.';
  }
  function vazio(titulo, texto) { $('vazio-titulo').textContent = titulo; $('vazio-texto').textContent = texto; estado('vazio'); }
  var aguardando = function () { return (T.sessao() || {}).estado === 'aguardando_responsavel'; };
  function semResponsavel() { vazio('Falta o seu responsável', 'Os avisos abrem quando o seu responsável confirmar o vínculo.'); }

  var srv = null, modo = 'salvar';
  var botao = $('salvar'), rotulo = botao.querySelector('[data-rotulo]');

  // O que impede de ligar neste aparelho, na ordem em que a pessoa resolve (ou null, quando dá para ligar).
  function impedimento(r) {
    var apple = T.avisos.apple();
    if (r.retirado_pelo_responsavel) return ['Quem desligou os avisos foi o seu responsável', 'Só o responsável pode ligar de novo.'];
    if (apple && !T.avisos.instalado()) return ['Para o Toada poder te avisar', 'Toque em Compartilhar e depois em Adicionar à Tela de Início. Depois, abra o Toada pela Tela de Início e volte aqui. Precisa do iOS 16.4 ou mais novo.'];
    if (!T.avisos.suporta()) return ['Este navegador não recebe avisos', 'Abra o Toada no Chrome ou, no iPhone, pela Tela de Início.'];
    if (T.avisos.permissao() === 'denied') {
      return apple ? ['Os avisos estão desligados no iPhone', 'Para ligar: Ajustes › Notificações › Toada.']
        : ['Os avisos estão bloqueados neste navegador', 'Para ligar: nos ajustes do site, permita as notificações e volte aqui.'];
    }
    if (!r.publica) return ['Os avisos ainda não estão prontos', 'Tente de novo em alguns minutos.'];
    return null;
  }

  function mostrar(r, inscricao) {
    srv = r;
    if (r.fechados === 'aguardando_responsavel') { semResponsavel(); return; }
    var adolescente = r.faixa_etaria === '14-17';
    // Quantos por dia: de 14 a 17, só "Até 1" (DEC-012); o responsável pode ter escolhido nenhum (R4).
    $('opcao-2').hidden = adolescente;
    $('limite-14').hidden = !adolescente;
    // De 14 a 17 com o "Nenhum" do responsável (R4): não liga (o servidor também recusa) e diz por quê.
    var nenhum = adolescente && r.limite_que_vale === 0;
    $('limite-responsavel').hidden = !nenhum;
    Array.prototype.forEach.call(document.querySelectorAll('input[name="limite"]'), function (i) { i.checked = Number(i.value) === r.limite_avisos; });
    var tipos = Array.isArray(r.tipos) ? r.tipos : [];
    document.querySelector('input[name="tipos"][value="agua"]').checked = tipos.indexOf('agua') >= 0;
    // Ligado aqui: o aparelho tem a inscrição, o servidor tem algum aparelho e o consentimento vale.
    var ligadoAqui = !!inscricao && r.fechados !== 'sem_consentimento' && r.aparelhos > 0;
    $('ligados').hidden = !ligadoAqui;
    $('desligar').hidden = !inscricao;
    var imp = ligadoAqui ? null : impedimento(r);
    $('aparelho').hidden = !imp;
    if (imp) { $('aparelho-titulo').textContent = imp[0]; $('aparelho-texto').textContent = imp[1]; }
    // O texto do consentimento aparece só antes de "Ligar os avisos" e só liga com a versão que o app grava.
    var versaoCerta = $('consentimento').dataset.versao === T.VERSAO_AVISOS;
    modo = !ligadoAqui && !imp && !nenhum && versaoCerta ? 'ligar' : 'salvar';
    $('consentimento').hidden = modo !== 'ligar';
    rotulo.textContent = modo === 'ligar' ? 'Ligar os avisos' : 'Salvar';
    delete botao.dataset.texto;
    estado('conteudo');
  }

  function carregar() {
    if (aguardando()) { semResponsavel(); return; }
    estado('carregando');
    Promise.all([T.chamar('avisos', {}), T.avisos.atual()]).then(function (v) {
      var r = v[0];
      if (r.ok) { mostrar(r, v[1]); return; }
      if (r.motivo === 'aguardando_responsavel' || (r.motivo === 'sem_conta' && aguardando())) { semResponsavel(); return; }
      estado('falhou', r.motivo === 'sem_internet' ? ERROS.sem_internet : null);
    });
  }

  // O que a pessoa escolheu: o limite e os tipos (os que ainda não aparecem aqui ficam como estão).
  function escolhas() {
    var marcado = document.querySelector('input[name="limite"]:checked');
    var tipos = (srv.tipos || []).filter(function (t) { return t !== 'agua'; });
    if (document.querySelector('input[name="tipos"][value="agua"]').checked) tipos.push('agua');
    return { limite_avisos: marcado ? Number(marcado.value) : srv.limite_avisos, tipos: tipos };
  }
  function salvarEscolhas() { return T.chamar('avisos/salvar', escolhas()); }
  function depois(r, texto) {
    T.tela.ocupado(botao, false);
    if (!r.ok) { avisar('salvar-erro', erroDe(r)); return; }
    T.avisos.atual().then(function (s) { mostrar(r, s); avisar('salvo', texto); });
  }

  $('form-avisos').addEventListener('change', function () { avisar('salvo', ''); avisar('salvar-erro', ''); });
  $('form-avisos').addEventListener('submit', function (e) {
    e.preventDefault();
    if (!srv || botao.hasAttribute('aria-busy')) return;
    avisar('salvo', ''); avisar('salvar-erro', '');
    if (modo === 'ligar') {
      T.tela.ocupado(botao, true, 'Ligando');
      // A permissão é pedida já no toque, antes de qualquer espera.
      T.avisos.ligar(srv.publica).then(function (r) {
        if (!r.ok) {
          T.tela.ocupado(botao, false);
          if (r.motivo === 'negado') { carregar(); return; }
          avisar('salvar-erro', erroDe(r)); return;
        }
        return salvarEscolhas().then(function (s) { depois(s.ok ? s : r.estado ? Object.assign({ ok: true }, r.estado) : s, 'Avisos ligados. O primeiro está a caminho.'); });
      });
      return;
    }
    T.tela.ocupado(botao, true, 'Salvando');
    salvarEscolhas().then(function (r) { depois(r, 'Avisos salvos.'); });
  });

  $('desligar').addEventListener('click', function () {
    var b = this; if (b.hasAttribute('aria-busy')) return;
    avisar('salvo', ''); avisar('salvar-erro', '');
    T.tela.ocupado(b, true, 'Desligando');
    T.avisos.desligar().then(function (r) {
      T.tela.ocupado(b, false);
      if (!r.ok) { avisar('salvar-erro', erroDe(r)); return; }
      T.avisos.atual().then(function (s) { mostrar(r, s); avisar('salvo', 'Avisos desligados neste aparelho.'); });
    });
  });

  $('tentar').addEventListener('click', carregar);
  carregar();
})();
