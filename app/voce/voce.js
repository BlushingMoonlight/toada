/*
  Você › Privacidade e dados (V10) e Excluir conta (V11), as telas reais (PR 9; DEC-135, DEC-136), Responsável
  (V12, de 14 a 17; PR 11, DEC-138; o "Trocar e-mail", DEC-208 e DEC-213), Corpo (V2) e Saúde e segurança (V6), com a lesão e o
  histórico de peso (PR 18; DEC-175, DEC-176), e O que a Dani sabe (V7), com "Apagar a conversa" (DEC-217).
  Falam com os workflows 12 (consentimentos), 13 (meus dados), 14 (excluir), 15 (responsável), 11 (o perfil, a
  cintura, as lesões, o histórico de peso, o "Já tive atendimento" em V6 e o "Apagar a conversa" em V7) e 10 (sair),
  sempre com a sessão.
  O que é só de 18 anos em diante (a cintura e o histórico de peso) segue a faixa que o servidor devolve no perfil
  (restricoes.faixa_etaria); o app nunca calcula a faixa. Nada do perfil fica guardado no aparelho.
  Nada do que vem do servidor vai para o HTML como código: só textContent.
*/
(function () {
  var T = window.Toada;
  var tela = document.documentElement.dataset.tela;
  var pagina = location.pathname.split('/').pop() || 'index.html';
  var $ = function (id) { return document.getElementById(id); };
  // Os ícones, a partir da pasta deste script (app/voce/).
  var ICONES = new URL('../../assets/icones/phosphor.svg', document.currentScript.src).href;

  // Os textos (voz.md, 6.5 e 6.11). Um por tipo de consentimento; todos se retiram, inclusive o dos dados de saúde
  // (DEC-135), menos o dos relógios, que sai pelo "Desconectar" de Apps conectados (V9b).
  var TIPOS = {
    saude: { titulo: 'Dados de saúde (essencial)', sub: 'Corpo, comida e treino para as metas e para a Dani (Anthropic, fora do Brasil)',
      sem: 'Sem esta permissão, o Toada para de usar o seu corpo, a comida e o treino: sem metas e sem a Dani. O que está guardado continua até você apagar ou excluir a conta, e dá para dar a permissão de novo aqui.' },
    fotos: { titulo: 'Fotos das refeições à IA', sub: 'A foto é apagada depois da estimativa',
      sem: 'Sem esta permissão, as fotos das refeições deixam de ir à IA. Você continua registrando pela busca, pelo código de barras e escrevendo.' },
    avisos: { titulo: 'Avisos', sub: 'No aparelho',
      sem: 'Sem esta permissão, o Toada deixa de mandar avisos e esquece os aparelhos inscritos. O que estava no Hoje continua lá.' },
    exames: { titulo: 'Exames', sub: 'Só as linhas dos resultados vão à IA',
      sem: 'Sem esta permissão, os exames novos deixam de ir à IA. Você continua anotando os valores à mão.' },
    bioimpedancia_ia: { titulo: 'Relatório de bioimpedância à IA', sub: 'A foto do relatório é apagada depois de lida',
      sem: 'Sem esta permissão, a foto do relatório deixa de ir à IA. Você continua escrevendo os valores.' },
    integracao: { titulo: 'Integração com outros apps', sub: 'Só o que você conectou',
      sem: 'Sem esta permissão, o Toada para de receber dados de outros apps. O que já chegou continua no Toada.' },
    relogio_polar: { titulo: 'Polar', sub: 'Desconecte em Apps conectados' },
    relogio_zepp: { titulo: 'Zepp', sub: 'Desconecte em Apps conectados' },
    // A IA fora do Brasil (o passo 3b, DEC-167, DEC-179): a autorização da própria pessoa, que ela dá e retira aqui.
    ia_fora_do_brasil: { titulo: 'A IA fora do Brasil', sub: 'As mensagens à Dani e os dados que ela usa vão à Anthropic, nos Estados Unidos',
      sem: 'Sem esta permissão, nada vai à Anthropic: a conversa com a Dani, a foto do prato e a leitura de exames e de bioimpedância ficam fechadas. Metas, treino e registros continuam, e dá para autorizar de novo aqui.' },
  };
  var ERROS = {
    sem_internet: 'Sem internet agora. Confira a conexão e tente de novo.',
    email_falhou: 'Não deu para mandar o e-mail do pedido, e a conta continua como estava. Tente de novo em alguns minutos.',
    responsavel_retirou: 'Quem tirou esta permissão foi o seu responsável. Só o responsável pode dar de novo.',
    erro: 'Não deu para fazer isso agora. Tente de novo.',
  };
  var erroDe = function (r) { return Object.prototype.hasOwnProperty.call(ERROS, r.motivo) ? ERROS[r.motivo] : ERROS.erro; };
  function avisar(id, texto) { var a = $(id); a.querySelector('[data-texto]').textContent = texto; a.hidden = !texto; }
  // Datas sempre no horário de Brasília.
  var diaMes = function (iso) { return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(iso)); };
  var diaPorExtenso = function (iso) { return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' }).format(new Date(iso)); };
  // A faixa vem da sessão que o servidor devolveu (o app nunca calcula a faixa).
  var adolescente = function () { return (T.sessao() || {}).faixa_etaria === '14-17'; };
  var hojeIso = function () { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()); };
  document.documentElement.dataset.hoje = hojeIso();

  // Sem sessão, nada daqui abre (o pedido recebido é depois de sair).
  if (pagina !== 'excluir-pedido.html' && !T.sessao()) { T.sessaoAcabou(); return; }

  // ---------- Você (V) ----------
  if (tela === 'V') {
    $('hoje').setAttribute('data-data', hojeIso());
    // De 14 a 17, a linha do responsável (V12).
    if ((T.sessao() || {}).faixa_etaria === '14-17') $('linha-responsavel').hidden = false;
    $('sair').addEventListener('click', function () {
      var b = this; b.disabled = true; avisar('sair-erro', '');
      T.chamar('sair', {}).then(function (r) {
        if (!r.ok && r.motivo === 'sem_internet') { b.disabled = false; avisar('sair-erro', ERROS.sem_internet); return; }
        T.esquecerSessao(); location.replace('../index.html');
      });
    });
  }

  // ---------- Privacidade e dados (V10) ----------
  function linha(c) {
    var t = TIPOS[c.tipo]; if (!t) return null;
    var el = document.createElement('div'); el.className = 'linha';
    var texto = document.createElement('span'); texto.className = 'linha__texto';
    var ti = document.createElement('span'); ti.className = 'linha__titulo'; ti.textContent = t.titulo;
    var sub = document.createElement('span'); sub.className = 'linha__sub';
    sub.textContent = c.dado ? t.sub + ' · aceito em ' + diaMes(c.registrado_em)
      : !c.registrado_em ? 'Ainda não autorizada · sem ela, a Dani fica fechada'
      : c.por === 'responsavel' ? 'Retirada pelo responsável em ' + diaMes(c.registrado_em) : 'Retirada em ' + diaMes(c.registrado_em);
    texto.appendChild(ti); texto.appendChild(sub);
    // De 14 a 17, a IA fora do Brasil tem também a autorização do responsável, separada: a Dani só abre com as duas.
    if (c.tipo === 'ia_fora_do_brasil' && adolescente()) {
      var r = c.responsavel || {}, sub2 = document.createElement('span'); sub2.className = 'linha__sub';
      sub2.textContent = r.dado ? 'Do responsável: autorizada em ' + diaMes(r.registrado_em) + ' · a Dani só abre com as duas'
        : 'Do responsável: ainda não autorizada · a Dani só abre com as duas';
      texto.appendChild(sub2);
    }
    el.appendChild(texto);
    if (c.dado && t.sem) {
      var a = document.createElement('a'); a.className = 'botao botao--texto'; a.textContent = 'Retirar';
      a.href = 'retirar.html?tipo=' + encodeURIComponent(c.tipo); el.appendChild(a);
    }
    // O de saúde retirado se dá de novo pela tela com o texto do passo 3 (DEC-136); de 14 a 17, só se foi o próprio
    // adolescente que retirou.
    if (!c.dado && c.tipo === 'saude' && c.por !== 'responsavel') {
      var d = document.createElement('a'); d.className = 'botao botao--texto'; d.textContent = 'Dar de novo'; d.href = 'dar-saude.html';
      el.appendChild(d);
    }
    // A IA fora do Brasil não dada (nunca, ou retirada) se dá ali mesmo, depois de ler o texto do passo 3b (+1 toque).
    if (!c.dado && c.tipo === 'ia_fora_do_brasil') {
      var ia = document.createElement('a'); ia.className = 'botao botao--texto'; ia.textContent = 'Autorizar'; ia.href = 'dar-ia.html';
      el.appendChild(ia);
    }
    return el;
  }
  function carregar() {
    $('carregando').hidden = false; $('erro-carregar').hidden = true;
    T.chamar('consentimentos', {}).then(function (r) {
      $('carregando').hidden = true;
      if (!r.ok || !Array.isArray(r.consentimentos)) { $('erro-carregar').hidden = false; return; }
      var lista = $('lista'); lista.textContent = '';
      // A IA fora do Brasil aparece sempre, mesmo sem registro ("Agora não" no passo 3b): é por aqui que se autoriza.
      var cons = r.consentimentos.slice();
      if (!cons.some(function (c) { return c.tipo === 'ia_fora_do_brasil'; })) cons.push({ tipo: 'ia_fora_do_brasil', dado: false, por: 'pessoa', registrado_em: null, responsavel: null });
      // A ordem da tela: o essencial primeiro, depois os dados que valem, depois os retirados.
      var ordem = Object.keys(TIPOS);
      cons.sort(function (a, b) {
        return (b.tipo === 'saude') - (a.tipo === 'saude') || b.dado - a.dado || ordem.indexOf(a.tipo) - ordem.indexOf(b.tipo);
      }).forEach(function (c) { var el = linha(c); if (el) lista.appendChild(el); });
      $('permissoes').hidden = !lista.children.length;
    });
  }
  function baixar() {
    var b = $('baixar'); T.tela.ocupado(b, true, 'Juntando seus dados'); $('baixando').hidden = false; avisar('baixar-erro', '');
    T.chamar('meus-dados', {}).then(function (r) {
      T.tela.ocupado(b, false); $('baixando').hidden = true;
      if (!r.ok || !r.dados) { avisar('baixar-erro', erroDe(r)); return; }
      var arquivo = new Blob([JSON.stringify(r.dados, null, 2)], { type: 'application/json' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(arquivo);
      a.download = 'toada-meus-dados-' + hojeIso() + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
    });
  }
  if (tela === 'V10' && pagina === 'privacidade.html') {
    $('tentar').addEventListener('click', carregar);
    $('baixar').addEventListener('click', baixar);
    carregar();
  }

  // ---------- Retirar a permissão (V10, variante) ----------
  if (tela === 'V10' && pagina === 'retirar.html') {
    var tipo = new URLSearchParams(location.search).get('tipo');
    if (!Object.prototype.hasOwnProperty.call(TIPOS, tipo) || !TIPOS[tipo].sem) { location.replace('privacidade.html'); return; }
    $('explica').textContent = TIPOS[tipo].sem;
    $('retirar').addEventListener('click', function () {
      var b = this; T.tela.ocupado(b, true, 'Retirando'); avisar('retirar-erro', '');
      T.chamar('consentimentos/mudar', { tipo: tipo, dado: false }).then(function (r) {
        if (r.ok) { location.replace('privacidade.html'); return; }
        T.tela.ocupado(b, false); avisar('retirar-erro', erroDe(r));
      });
    });
  }

  // ---------- Dar de novo a permissão dos dados de saúde (V10, variante) ----------
  if (tela === 'V10' && pagina === 'dar-saude.html') {
    var concordo = $('concordo'), dar = $('dar');
    concordo.addEventListener('change', function () { if (!dar.hasAttribute('aria-busy')) dar.disabled = !concordo.checked; });
    $('form-dar').addEventListener('submit', function (e) {
      e.preventDefault();
      if (!concordo.checked || dar.hasAttribute('aria-busy')) return;
      T.tela.ocupado(dar, true, 'Salvando'); avisar('dar-erro', '');
      T.chamar('consentimentos/mudar', { tipo: 'saude', dado: true, versao: T.VERSAO_SAUDE }).then(function (r) {
        if (r.ok) { location.replace('privacidade.html'); return; }
        T.tela.ocupado(dar, false); dar.disabled = !concordo.checked; avisar('dar-erro', erroDe(r));
      });
    });
  }

  // ---------- Autorizar a IA fora do Brasil (V10, variante; DEC-167, DEC-179) ----------
  if (tela === 'V10' && pagina === 'dar-ia.html') {
    var caixaIa = $('concordo'), darIa = $('dar');
    // Vindo da conversa com a Dani (a porta fechada por falta da autorização ou por texto antigo): volta para ela.
    var daConversa = new URLSearchParams(location.search).get('de') === 'conversa';
    var depoisIa = daConversa ? '../hoje/conversa.html' : 'privacidade.html';
    if (daConversa) { var v = document.querySelector('.voltar'); v.setAttribute('href', depoisIa); v.lastChild.textContent = 'Dani'; }
    $('so-adolescente').hidden = !adolescente();
    caixaIa.addEventListener('change', function () { if (!darIa.hasAttribute('aria-busy')) darIa.disabled = !caixaIa.checked; });
    $('form-dar').addEventListener('submit', function (e) {
      e.preventDefault();
      if (!caixaIa.checked || darIa.hasAttribute('aria-busy')) return;
      T.tela.ocupado(darIa, true, 'Salvando'); avisar('dar-erro', '');
      T.chamar('consentimentos/mudar', { tipo: 'ia_fora_do_brasil', dado: true, versao: adolescente() ? T.VERSAO_IA_14 : T.VERSAO_IA }).then(function (r) {
        if (r.ok) { location.replace(depoisIa); return; }
        T.tela.ocupado(darIa, false); darIa.disabled = !caixaIa.checked; avisar('dar-erro', erroDe(r));
      });
    });
  }

  // ---------- Excluir conta (V11) ----------
  if (tela === 'V11' && pagina === 'excluir.html') {
    var campo = $('palavra'), botao = $('excluir');
    var certa = function () { return campo.value.trim().toUpperCase() === 'EXCLUIR'; };
    campo.addEventListener('input', function () { T.tela.limparErro(campo); avisar('excluir-erro', ''); if (!botao.hasAttribute('aria-busy')) botao.disabled = !certa(); });
    $('form-excluir').addEventListener('submit', function (e) {
      e.preventDefault();
      if (!certa() || botao.hasAttribute('aria-busy')) return;
      T.tela.ocupado(botao, true, 'Excluindo');
      T.chamar('conta/excluir', { confirmacao: 'EXCLUIR' }).then(function (r) {
        if (r.ok) {
          // A conta saiu deste aparelho: a fila do que esperava para subir também.
          var dono = (T.sessao() || {}).email; T.fila.esquecerDe(dono); T.tempo.esquecer(); T.esquecerSessao(); T.esquecerComeco();
          location.replace('excluir-pedido.html' + (r.apagar_em ? '?ate=' + encodeURIComponent(r.apagar_em) : ''));
          return;
        }
        // A palavra está certa: o erro é do envio (o e-mail, a rede), num aviso acima do botão, não no campo.
        T.tela.ocupado(botao, false); botao.disabled = !certa();
        avisar('excluir-erro', erroDe(r));
      });
    });
  }

  var minutos = function (n) { n = Number(n) || 0; var h = Math.floor(n / 60), m = n % 60; return h ? h + ' h' + (m ? ' ' + m + ' min' : '') : m + ' min'; };
  // ---------- Responsável (V12, de 14 a 17) ----------
  var ERROS_CONVITE = {
    sem_internet: ERROS.sem_internet,
    muitos_convites: 'Já saíram 5 convites hoje. Tente de novo amanhã.',
    muitos_pedidos_rede: 'Muitos convites saíram desta rede agora. Espere alguns minutos e tente de novo.',
    so_14_a_17: 'Com 18 anos, a conta não precisa mais de responsável.',
    email_falhou: 'Não deu para mandar o convite agora. Tente de novo em alguns minutos.',
    email_invalido: 'O e-mail do responsável não recebeu o convite. Mande para outro e-mail.',
    // Provisórios (Q-297): o "Trocar e-mail" (DEC-213).
    formato: 'Confira o e-mail: falta o @ ou o ponto.',
    pedido_invalido: 'Confira o e-mail: falta o @ ou o ponto.',
    email_do_proprio: 'Esse é o seu e-mail. Escreva o do seu responsável.',
    ja_e_o_responsavel: 'Esse já é o e-mail do seu responsável. Escreva o da outra pessoa.',
    exclusao_em_andamento: 'Com a exclusão da conta em andamento, o responsável não muda.',
    erro: 'Não deu para mandar o convite agora. Tente de novo.',
  };
  if (tela === 'V12' && pagina === 'responsavel.html') {
    var acao = $('acao'), estadoAtual = '';
    var mostrar = function (r) {
      estadoAtual = r.estado;
      $('vinculo').hidden = r.estado === 'nenhum';
      $('sem-convite').hidden = r.estado !== 'nenhum';
      if (r.estado === 'confirmado') {
        $('estado').textContent = 'Vínculo confirmado em ' + diaMes(r.confirmado_em);
        // A conta abriu: o que o Começo deixou neste aparelho sobe agora (entrada.md, "Até o responsável confirmar").
        T.contaAbriu(); T.subirComeco();
      } else if (r.estado === 'convidado') {
        $('estado').textContent = 'Esperando a confirmação · convite enviado em ' + diaMes(r.convidado_em);
      }
      // Os ajustes do responsável (R3 e R4), só para ver: quem muda é ele, na área dele (DEC-142, DEC-143).
      var aj = r.estado === 'confirmado' && r.ajustes ? r.ajustes : null;
      $('ajustes').hidden = !aj;
      if (aj) {
        $('aj-conversa').textContent = aj.conversa === false ? 'Desligada pelo responsável' : 'Ligada';
        $('aj-avisos').textContent = aj.avisos_dia ? 'Até 1 aviso por dia' : 'Nenhum aviso';
        $('aj-limite').textContent = aj.limite_minutos_dia
          ? 'Limite combinado: ' + minutos(aj.limite_minutos_dia) + ' · hoje, ' + minutos(T.tempo.minutosHoje())
          : 'Sem limite · hoje, ' + minutos(T.tempo.minutosHoje());
        T.tempo.guardarLimite(aj.limite_minutos_dia || null);
      }
      $('resp-email').textContent = r.email || '';
      // A troca que espera (DEC-208, DEC-213): o responsável de agora continua até a pessoa do e-mail novo confirmar.
      var troca = r.estado === 'confirmado' && r.troca ? r.troca : null;
      $('linha-troca').hidden = !troca; $('troca-nota').hidden = !troca;
      if (troca) $('troca').textContent = troca.email + ' · convite enviado em ' + diaMes(troca.convidado_em);
      // "Trocar e-mail" a qualquer hora, antes ou depois do vínculo confirmado (3 toques: "Trocar e-mail", o e-mail e "Mandar convite").
      $('trocar').hidden = r.estado === 'nenhum';
      $('trocar').href = 'trocar-responsavel.html' + (r.estado === 'confirmado' ? '#confirmado' : '');
      acao.hidden = r.estado === 'confirmado' && !troca;
      acao.querySelector('[data-rotulo]').textContent = r.estado === 'nenhum' ? 'Mandar convite' : 'Reenviar convite';
      delete acao.dataset.texto;
    };
    var carregarV12 = function () {
      $('carregando').hidden = false; $('erro-carregar').hidden = true;
      T.chamar('responsavel/estado', {}).then(function (r) {
        $('carregando').hidden = true;
        if (!r.ok || !r.estado) {
          $('erro-carregar').querySelector('[data-texto]').textContent = r.motivo === 'sem_internet' ? ERROS.sem_internet : 'Não deu para carregar agora.';
          $('erro-carregar').hidden = false; return;
        }
        mostrar(r);
      });
    };
    $('tentar').addEventListener('click', carregarV12);
    acao.addEventListener('click', function () {
      // Sem convite: o passo 17, com o campo do e-mail.
      if (estadoAtual === 'nenhum') { location.href = '../responsavel.html'; return; }
      var b = this; T.tela.ocupado(b, true, 'Mandando o convite'); avisar('acao-erro', ''); $('reenviado').hidden = true;
      // Sem e-mail: o mesmo do convite que está valendo (o workflow 15 o conhece; aqui ele aparece escondido).
      T.chamar('responsavel/convite', {}).then(function (r) {
        T.tela.ocupado(b, false);
        if (r.ok) { $('reenviado').hidden = false; carregarV12(); return; }
        if (r.motivo === 'ja_confirmado') { carregarV12(); return; }
        if (r.motivo === 'so_14_a_17') { T.fezDezoito(); location.replace('index.html'); return; }
        if (r.motivo === 'muitos_pedidos_rede' && (Number(r.espera_minutos) || 0) > 60) { avisar('acao-erro', 'Muitos convites saíram desta rede hoje. Tente de novo mais tarde ou de outra rede, como os dados do celular.'); return; }
        avisar('acao-erro', Object.prototype.hasOwnProperty.call(ERROS_CONVITE, r.motivo) ? ERROS_CONVITE[r.motivo] : ERROS_CONVITE.erro);
      });
    });
    carregarV12();
  }

  // ---------- Trocar e-mail (V12, DEC-208, DEC-213): o convite com o código vai ao e-mail novo ----------
  if (tela === 'V12' && pagina === 'trocar-responsavel.html') {
    var campoNovo = $('email-novo'), mandar = $('mandar'), sessaoV12 = T.sessao() || {};
    var confirmado = location.hash === '#confirmado';
    $('ajuda-confirmado').hidden = !confirmado; $('ajuda-convidado').hidden = confirmado;
    var conferirNovo = function () { if (!mandar.hasAttribute('aria-busy')) mandar.disabled = campoNovo.value.trim() === ''; };
    campoNovo.addEventListener('input', function () { T.tela.limparErro(campoNovo); conferirNovo(); });
    conferirNovo();
    $('form-trocar').addEventListener('submit', function (e) {
      e.preventDefault();
      if (mandar.hasAttribute('aria-busy')) return;
      var email = campoNovo.value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { T.tela.mostrarErro(campoNovo, ERROS_CONVITE.formato); campoNovo.focus(); return; }
      if (sessaoV12.email && email === sessaoV12.email) { T.tela.mostrarErro(campoNovo, ERROS_CONVITE.email_do_proprio); campoNovo.focus(); return; }
      T.tela.ocupado(mandar, true, 'Mandando o convite');
      T.chamar('responsavel/convite', { email: email }).then(function (r) {
        if (r.ok) { location.replace('responsavel.html'); return; }
        if (r.motivo === 'so_14_a_17') { T.fezDezoito(); location.replace('index.html'); return; }
        T.tela.ocupado(mandar, false); conferirNovo();
        var texto = r.motivo === 'muitos_pedidos_rede' && (Number(r.espera_minutos) || 0) > 60
          ? 'Muitos convites saíram desta rede hoje. Tente de novo mais tarde ou de outra rede, como os dados do celular.'
          : (Object.prototype.hasOwnProperty.call(ERROS_CONVITE, r.motivo) ? ERROS_CONVITE[r.motivo] : ERROS_CONVITE.erro);
        T.tela.mostrarErro(campoNovo, texto); campoNovo.focus();
      });
    });
  }

  // ---------- Corpo (V2) e Saúde e segurança (V6): o perfil do workflow 11 ----------
  var umaCasa = function (n) { return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Number(n)); };
  var inteiro = function (n) { return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(Math.round(Number(n))); };
  // A data "AAAA-MM-DD" (sem hora) não muda de dia com o fuso.
  var diaMesData = function (d) { var p = String(d || '').slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] : ''; };
  // "72,4" ou "72.4" vira 72.4; vazio vira null; o que não é número vira NaN.
  var numeroDe = function (t) { t = String(t || '').trim(); if (!t) return null; return /^\d{1,3}([.,]\d{1,2})?$/.test(t) ? Number(t.replace(',', '.')) : NaN; };
  var ERROS_PERFIL = {
    sem_internet: ERROS.sem_internet,
    sem_consentimento: 'Sem a permissão dos dados de saúde, o Toada não guarda isso. Dá para dar a permissão de novo em Privacidade e dados.',
    so_18_ou_mais: 'Isso é só de 18 anos em diante.',
    sem_conta: 'A conta ainda não está aberta. De 14 a 17, ela abre quando o seu responsável confirmar o vínculo.',
    sem_perfil: 'As respostas do começo ainda não chegaram ao servidor. Com internet, elas sobem sozinhas; depois, tente de novo.',
    muitas_lesoes: 'Já há 10 lesões ou dores marcadas. Marque "Melhorou" em alguma antes de registrar outra.',
    sem_lesao: 'Essa lesão já tinha saído da lista.',
    sem_alerta: 'Esse alerta já tinha saído.',
    erro: 'Não deu para salvar agora. Tente de novo.',
  };
  var erroPerfil = function (r) { return Object.prototype.hasOwnProperty.call(ERROS_PERFIL, r.motivo) ? ERROS_PERFIL[r.motivo] : ERROS_PERFIL.erro; };
  var adulto = function (p) { return !!(p && p.restricoes && p.restricoes.faixa_etaria === '18+'); };
  function icone(nome, classe) {
    var NS = 'http://www.w3.org/2000/svg';
    var s = document.createElementNS(NS, 'svg'); s.setAttribute('class', 'icone' + (classe ? ' ' + classe : '')); s.setAttribute('aria-hidden', 'true');
    var u = document.createElementNS(NS, 'use'); u.setAttribute('href', ICONES + '#' + nome); s.appendChild(u); return s;
  }
  function el(tag, classe, texto) { var e = document.createElement(tag); if (classe) e.className = classe; if (texto !== undefined) e.textContent = texto; return e; }
  // Os estados da carga: carregando, deu errado, vazio e o conteúdo.
  function estado(qual, texto) {
    ['carregando', 'falhou', 'vazio', 'conteudo'].forEach(function (id) { if ($(id)) $(id).hidden = id !== qual; });
    if ($('acao')) $('acao').hidden = qual !== 'conteudo';
    if (qual === 'falhou') $('falhou').querySelector('[data-texto]').textContent = texto || 'Tente de novo em alguns minutos.';
  }
  // O perfil inteiro (POST /perfil); devolve o perfil ou null, depois de mostrar o erro.
  function lerPerfil() {
    estado('carregando');
    return T.chamar('perfil', {}).then(function (r) {
      if (r.ok && r.perfil) return r.perfil;
      if (r.ok) { if ($('vazio')) estado('vazio'); else estado('falhou'); return null; }
      estado('falhou', r.motivo === 'sem_internet' ? ERROS.sem_internet : null);
      return null;
    });
  }

  // ---------- Corpo (V2): o que entra nos cálculos e a cintura (só 18 ou mais, DEC-066) ----------
  if (tela === 'V2') {
    var cintura = $('cintura'), salvarCorpo = $('salvar'), perfilCorpo = null;
    var ultimaCintura = function (p) {
      var c = (p.medidas || []).filter(function (m) { return m.tipo === 'cintura'; })
        .sort(function (a, b) { return String(b.medido_em).localeCompare(String(a.medido_em)); })[0];
      $('cintura-ultima').textContent = c ? 'A última: ' + umaCasa(c.valor_cm) + ' cm, em ' + diaMes(c.medido_em) + '.' : 'Nenhuma medida da cintura ainda.';
    };
    var medida = function (nome, valor, unidade) {
      var m = el('div', 'medida'); m.appendChild(el('span', 'medida__nome', nome));
      var v = el('span', 'medida__valor'); v.appendChild(el('span', 'num', valor)); v.appendChild(document.createTextNode(' ' + unidade));
      m.appendChild(v); return m;
    };
    var SEXO = { feminino: 'Feminino', masculino: 'Masculino', nao_dizer: 'Prefiro não dizer' };
    var mostrarCorpo = function (p) {
      perfilCorpo = p;
      var c = p.corpo;
      if (!c) { estado('vazio'); return; }
      var ad = adulto(p), ms = $('medidas'); ms.textContent = '';
      if (c.altura_cm) ms.appendChild(medida('Altura', inteiro(c.altura_cm), 'cm'));
      // De 14 a 17, só a altura (corpo-adolescente).
      var peso = (p.pesagens || [])[0];
      if (ad && peso) ms.appendChild(medida('Peso, de ' + diaMes(peso.medido_em), umaCasa(peso.peso_kg), 'kg'));
      $('sexo').textContent = ad && SEXO[c.sexo_calculo] ? 'Sexo para os cálculos: ' + SEXO[c.sexo_calculo] + '.' : '';
      $('sexo').hidden = !$('sexo').textContent;
      $('so-altura').hidden = ad;
      $('bloco-cintura').hidden = !ad;
      if (ad) ultimaCintura(p);
      estado('conteudo');
      $('acao').hidden = !ad;
    };
    var carregarCorpo = function () { lerPerfil().then(function (p) { if (p) mostrarCorpo(p); }); };
    cintura.addEventListener('input', function () { T.tela.limparErro(cintura); avisar('salvar-erro', ''); $('salvo').hidden = true; });
    $('form-corpo').addEventListener('submit', function (e) {
      e.preventDefault();
      if (!adulto(perfilCorpo) || salvarCorpo.hasAttribute('aria-busy')) return;
      var v = numeroDe(cintura.value);
      if (v === null || isNaN(v) || v < 15 || v > 250) { T.tela.mostrarErro(cintura, 'Escreva a cintura em centímetros, como 82 ou 82,5.'); cintura.focus(); return; }
      T.tela.ocupado(salvarCorpo, true, 'Salvando'); avisar('salvar-erro', ''); $('salvo').hidden = true;
      T.chamar('perfil/medidas', { medidas: [{ tipo: 'cintura', valor_cm: Math.round(v * 10) / 10 }] }).then(function (r) {
        T.tela.ocupado(salvarCorpo, false);
        if (!r.ok) {
          if (r.motivo === 'dado_invalido') { T.tela.mostrarErro(cintura, 'Escreva a cintura em centímetros, como 82 ou 82,5.'); return; }
          avisar('salvar-erro', erroPerfil(r)); return;
        }
        cintura.value = ''; $('salvo').hidden = false;
        perfilCorpo.medidas = [{ tipo: 'cintura', valor_cm: Math.round(v * 10) / 10, medido_em: new Date().toISOString() }].concat(perfilCorpo.medidas || []);
        ultimaCintura(perfilCorpo);
      });
    });
    $('tentar').addEventListener('click', carregarCorpo);
    carregarCorpo();
  }

  // ---------- Saúde e segurança (V6) ----------
  var REGIAO = { joelho: 'Joelho', quadril: 'Quadril', lombar: 'Lombar', punho: 'Punho', ombro: 'Ombro', cotovelo: 'Cotovelo', tornozelo: 'Tornozelo', outra: 'Outra região' };
  var LADO = { direito: ' direito', esquerdo: ' esquerdo', os_dois: ', os dois lados' };
  var PIORA = { sim: 'piora com movimento', nao: 'não piora com movimento', nao_sei: 'não sabe se piora com movimento' };
  var TRIAGEM = [['dor_peito', 'Dor no peito'], ['tontura_desmaio', 'Tontura ou desmaio'], ['problema_coracao', 'Problema no coração'],
    ['pressao_sem_controle', 'Pressão alta sem controle'], ['medico_evitar', 'Um médico já disse para evitar exercício'],
    ['osso_articulacao', 'Problema nos ossos ou nas articulações que piora com exercício'], ['outra_cronica', 'Outra doença crônica'],
    ['remedio_cronico', 'Remédio para doença crônica'], ['doenca_renal', 'Doença renal']];
  var GESTACAO = { nao: 'Não', gravida: 'Grávida', amamentando: 'Amamentando', pos_parto: 'No pós-parto' };
  var SIM_NAO = { sim: 'Sim', nao: 'Não', nao_dizer: 'Prefiro não dizer' };
  // O alerta de segurança (ia.md, seção 7; DEC-175): o que está pausado e por quê. Sem número de comida nem de peso.
  // O de IMC por idade nunca chega aqui (o servidor não manda).
  // Os textos fixos dos alertas (voz.md, seção 7, e ia.md, seção 9; rascunho até a revisão do Jean, Q-016). Cada texto diz
  // só o que o servidor de fato pausa (sql/022, toada.restricoes). De 14 a 17 (a faixa que o servidor manda), nada de
  // calorias nem de déficit. O botão de fechar usa o rótulo do voz.md ou do ia.md de cada motivo.
  var T192 = ['tel:192', 'Ligar para o 192'], T188 = ['tel:188', 'Ligar para o 188'];
  var ALERTAS = {
    dor_peito: { titulo: 'Pare o treino agora',
      texto: 'Os treinos ficam pausados até você passar por um médico. Comida e água continuam normais. Se tiver dor ou aperto no peito, falta de ar forte ou se desmaiou, ligue agora para o SAMU, 192.',
      tel: [T192], botao: 'Já passei por um médico' },
    rabdomiolise: { titulo: 'Pare o treino e procure atendimento hoje',
      texto: 'Dor muscular muito forte com urina escura, ou uma fraqueza grande depois do treino, pode ser sinal de que o músculo se machucou por dentro. Os treinos ficam pausados até você passar por um médico. Beba água e, se piorar, ligue para o SAMU, 192.',
      tel: [T192], botao: 'Já tive atendimento' },
    transtorno_alimentar: { titulo: 'A sua relação com a comida importa mais que qualquer número',
      texto: 'Por isso, as metas de calorias e o total do dia ficam fora por enquanto, sem déficit. Conversar com um psicólogo, um médico ou um nutricionista pode ajudar muito. Se estiver pesado demais agora, o CVV atende 24 horas, de graça, no 188.',
      texto14: 'Conversar com um psicólogo, um médico ou o seu responsável pode ajudar muito. Se estiver pesado demais agora, o CVV atende 24 horas, de graça, no 188.',
      tel: [T188], botao: 'Já tive atendimento' },
    sofrimento: { titulo: 'Você não precisa passar por isso só',
      texto: 'Sinto muito que esteja tão difícil. Falar com alguém agora pode ajudar: o CVV atende 24 horas, de graça, pelo 188 ou pelo chat em cvv.org.br. Se você está em perigo agora, ligue para o SAMU, 192, ou vá a um pronto-socorro. Enquanto isso, os treinos, as calorias e as propostas da Dani ficam pausados.',
      texto14: 'Sinto muito que esteja tão difícil. Falar com alguém agora pode ajudar: o CVV atende 24 horas, de graça, pelo 188 ou pelo chat em cvv.org.br. Se você está em perigo agora, ligue para o SAMU, 192, ou vá a um pronto-socorro. Enquanto isso, os treinos e as propostas da Dani ficam pausados.',
      tel: [T188, T192], botao: 'Já tive atendimento' },
    energia_baixa: { titulo: 'Energia baixa',
      texto: 'Pelos seus registros, o que você come tem ficado curto para o tanto que você treina. Isso pode cansar, atrapalhar o treino e a saúde. Tirei o déficit por enquanto. Vale conversar com um nutricionista ou um médico.',
      texto14: 'Pelos seus registros, o que você come tem ficado curto para o tanto que você treina. Isso pode cansar, atrapalhar o treino e a saúde. Vou avisar o seu responsável, e vale conversar com o seu pediatra.',
      botao: 'Já falei com um profissional' },
    exame_critico: { titulo: 'Procure um médico agora',
      texto: 'Um valor do seu exame está numa faixa que pede atendimento hoje. Procure um médico ou um pronto-socorro. Se tiver algum sintoma, ligue para o SAMU, 192. Enquanto isso, pausei as calorias, o déficit e a evolução do treino.',
      texto14: 'Um valor do seu exame está numa faixa que pede atendimento hoje. Procure um médico ou um pronto-socorro. Se tiver algum sintoma, ligue para o SAMU, 192. Enquanto isso, pausei as metas e a evolução do treino.',
      tel: [T192], botao: 'Já tive atendimento' }
  };
  var ALERTA_OUTRO = { titulo: 'Alerta de segurança', texto: 'Algumas sugestões estão pausadas até você passar por um profissional.', botao: 'Já tive atendimento' };
  var faixaSaude = null;
  var plural = function (n, um, varios) { return n + ' ' + (n === 1 ? um : varios); };
  function linhaLeitura(titulo, sub) {
    var l = el('div', 'linha'), t = el('span', 'linha__texto');
    t.appendChild(el('span', 'linha__titulo', titulo)); t.appendChild(el('span', 'linha__sub', sub)); l.appendChild(t); return l;
  }
  function mostrarAlertas(lista) {
    var box = $('alertas'); box.textContent = '';
    var adolescente = faixaSaude !== '18+';
    (lista || []).forEach(function (a) {
      var tx = ALERTAS[a.motivo] || ALERTA_OUTRO;
      var av = el('div', 'aviso aviso--risco'); av.setAttribute('role', 'alert');
      av.appendChild(icone('i-first-aid-kit'));
      var c = el('div', 'aviso__corpo'); c.appendChild(el('p', 'aviso__titulo', tx.titulo));
      c.appendChild(el('p', null, (adolescente && tx.texto14 ? tx.texto14 : tx.texto) + (a.sai_em ? ' Sai sozinho em ' + diaMes(a.sai_em) + ', ou antes, quando o dado voltar.' : '')));
      c.appendChild(el('p', 'texto-2', 'Desde ' + diaMes(a.aberto_em) + '.'));
      var acoes = el('div', 'acoes');
      (tx.tel || []).forEach(function (t) { var l = el('a', 'botao botao--texto', t[1]); l.href = t[0]; acoes.appendChild(l); });
      if (a.pode_encerrar !== false && a.id) {
        // Confirmação de nível 1, como em Mudar meta: o primeiro toque pergunta; "Confirmar" fecha o alerta.
        var abrir = el('button', 'botao botao--texto', tx.botao); abrir.type = 'button';
        var conf = el('div'); conf.hidden = true;
        conf.appendChild(el('p', 'aviso__titulo', tx.botao + '?'));
        conf.appendChild(el('p', null, 'O alerta sai, e o que estava pausado por ele volta.'));
        var ac2 = el('div', 'acoes');
        var voltar = el('button', 'botao botao--texto', 'Voltar'); voltar.type = 'button';
        var b = el('button', 'botao botao--texto'); b.type = 'button';
        var g = icone('i-circle-notch'); g.setAttribute('data-girando', ''); g.setAttribute('hidden', ''); b.appendChild(g);
        var rot = el('span', null, 'Confirmar'); rot.setAttribute('data-rotulo', ''); b.appendChild(rot);
        ac2.appendChild(voltar); ac2.appendChild(b); conf.appendChild(ac2);
        abrir.addEventListener('click', function () { conf.hidden = false; acoes.hidden = true; b.focus(); });
        voltar.addEventListener('click', function () { conf.hidden = true; acoes.hidden = false; abrir.focus(); });
        b.addEventListener('click', function () {
          if (b.hasAttribute('aria-busy')) return;
          T.tela.ocupado(b, true, 'Salvando'); avisar('alerta-erro', '');
          T.chamar('perfil/alerta', { id: a.id }).then(function (r) {
            if (r.ok) { mostrarAlertas(r.alertas); return; }
            T.tela.ocupado(b, false);
            if (r.motivo === 'sem_alerta') { carregarSaude(); return; }
            avisar('alerta-erro', erroPerfil(r));
          });
        });
        acoes.appendChild(abrir);
        c.appendChild(acoes); c.appendChild(conf);
      } else if (acoes.children.length) c.appendChild(acoes);
      av.appendChild(c); box.appendChild(av);
    });
  }
  function mostrarLesoes(lesoes) {
    var lista = $('lesoes'); lista.textContent = '';
    (lesoes || []).forEach(function (l) {
      var linha = el('div', 'linha'), t = el('span', 'linha__texto');
      t.appendChild(el('span', 'linha__titulo', (REGIAO[l.regiao] || 'Outra região') + (l.lado && LADO[l.lado] ? LADO[l.lado] : '')));
      var sub = [];
      if (l.desde) sub.push('desde ' + diaMesData(l.desde)); else if (l.registrada_em) sub.push('marcada em ' + diaMes(l.registrada_em));
      if (PIORA[l.piora_com_movimento]) sub.push(PIORA[l.piora_com_movimento]);
      var s = sub.join(' · '); t.appendChild(el('span', 'linha__sub', s.charAt(0).toUpperCase() + s.slice(1)));
      linha.appendChild(t);
      var b = el('button', 'botao botao--texto'); b.type = 'button';
      var g = icone('i-circle-notch'); g.setAttribute('data-girando', ''); g.setAttribute('hidden', ''); b.appendChild(g);
      var rot = el('span', null, 'Melhorou'); rot.setAttribute('data-rotulo', ''); b.appendChild(rot);
      b.addEventListener('click', function () {
        if (b.hasAttribute('aria-busy')) return;
        T.tela.ocupado(b, true, 'Salvando'); avisar('lesao-erro', '');
        T.chamar('perfil/lesao', { acao: 'melhorou', id: l.id }).then(function (r) {
          if (r.ok) { mostrarLesoes(r.lesoes); return; }
          T.tela.ocupado(b, false);
          if (r.motivo === 'sem_lesao') { carregarSaude(); return; }
          avisar('lesao-erro', erroPerfil(r));
        });
      });
      linha.appendChild(b); lista.appendChild(linha);
    });
    lista.hidden = !lista.children.length;
    $('sem-lesoes').hidden = !!lista.children.length;
  }
  function mostrarSaude(p) {
    var sa = p.saude, ad = adulto(p), resp = $('respostas'); resp.textContent = '';
    faixaSaude = p.restricoes && p.restricoes.faixa_etaria;
    mostrarAlertas(p.alertas);
    // A triagem (passo 12), só para ler.
    var marcadas = sa ? TRIAGEM.filter(function (x) { return sa[x[0]] === true; }) : [];
    var lib = sa && sa.liberacao_medica === 'tem' ? ' · com liberação médica' : sa && sa.liberacao_medica === 'ainda_nao' ? ' · liberação médica: ainda não' : '';
    resp.appendChild(linhaLeitura('Triagem', !sa ? 'Não respondida' : marcadas.length ? plural(marcadas.length, 'situação marcada', 'situações marcadas') + lib : 'Nenhuma destas'));
    var ul = $('triagem-marcadas'); ul.textContent = '';
    marcadas.forEach(function (x) { ul.appendChild(el('li', null, x[1])); });
    $('triagem-detalhe').hidden = !marcadas.length;
    // A gravidez só foi perguntada a quem não marcou "masculino" (passo 12).
    if (sa && p.corpo && p.corpo.sexo_calculo !== 'masculino') {
      resp.appendChild(linhaLeitura('Gravidez ou amamentação', (GESTACAO[sa.gestacao] || 'Não') + (sa.gestacao !== 'nao' && sa.gestacao_data ? ' · ' + diaMesData(sa.gestacao_data) : '')));
    }
    // "Antes do déficit" (18 ou mais, com perder gordura): só o que foi respondido.
    if (sa && ad) {
      [['diabetes_insulina', 'Diabetes com insulina'], ['remedio_emagrecer', 'Remédio para emagrecer'], ['historico_ta', 'Transtorno alimentar, já teve ou trata']].forEach(function (x) {
        if (SIM_NAO[sa[x[0]]]) resp.appendChild(linhaLeitura(x[1], SIM_NAO[sa[x[0]]]));
      });
    }
    mostrarLesoes(p.lesoes);
    // O histórico de peso, só de 18 anos em diante (DEC-062).
    $('grupo-historico').hidden = !ad;
    if (ad) $('historico-resumo').textContent = p.historico_peso ? 'Respondido' : 'Não respondido';
    estado('conteudo');
  }
  function carregarSaude() { lerPerfil().then(function (p) { if (p) mostrarSaude(p); }); }
  if (tela === 'V6' && pagina === 'saude.html') {
    $('tentar').addEventListener('click', carregarSaude);
    carregarSaude();
  }

  // ---------- Registrar lesão ou dor (V6, variante) ----------
  if (tela === 'V6' && pagina === 'saude-lesao.html') {
    var form = $('form-lesao'), salvarLesao = $('salvar'), desde = $('desde');
    desde.max = hojeIso();
    var marcado = function (nome) { var i = form.querySelector('input[name="' + nome + '"]:checked'); return i ? i.value : null; };
    form.addEventListener('change', function (e) {
      if (e.target.name === 'regiao') {
        // Lombar e "outra" não têm lado.
        var semLado = e.target.value === 'lombar' || e.target.value === 'outra';
        $('lado-campo').hidden = semLado;
        if (semLado) form.querySelectorAll('input[name="lado"]').forEach(function (i) { i.checked = false; });
      }
      if (!salvarLesao.hasAttribute('aria-busy')) salvarLesao.disabled = !marcado('regiao');
      avisar('lesao-erro', '');
    });
    desde.addEventListener('input', function () { T.tela.limparErro(desde); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var regiao = marcado('regiao');
      if (!regiao || salvarLesao.hasAttribute('aria-busy')) return;
      if (desde.value && desde.value > hojeIso()) { T.tela.mostrarErro(desde, 'A data não pode ser depois de hoje.'); desde.focus(); return; }
      var corpo = { acao: 'registrar', regiao: regiao, piora_com_movimento: marcado('piora') || 'nao_sei' };
      if (marcado('lado') && regiao !== 'lombar' && regiao !== 'outra') corpo.lado = marcado('lado');
      if (desde.value) corpo.desde = desde.value;
      T.tela.ocupado(salvarLesao, true, 'Salvando'); avisar('lesao-erro', '');
      T.chamar('perfil/lesao', corpo).then(function (r) {
        if (r.ok) { location.replace('saude.html'); return; }
        T.tela.ocupado(salvarLesao, false);
        if (r.motivo === 'dado_invalido' && desde.value) { T.tela.mostrarErro(desde, 'Confira a data: ela não pode ser depois de hoje.'); return; }
        avisar('lesao-erro', erroPerfil(r));
      });
    });
  }

  // ---------- Histórico de peso (V6, variante; só 18 ou mais, DEC-062) ----------
  if (tela === 'V6' && pagina === 'saude-historico.html') {
    var formH = $('form-historico'), salvarH = $('salvar'), maior = $('maior'), menor = $('menor'), temHistorico = false;
    var tentativa = function () { var i = formH.querySelector('input[name="tentativas"]:checked'); return i ? i.value : null; };
    var mostrarHistorico = function (p) {
      // De 14 a 17 não existe: volta para V6.
      if (!adulto(p)) { location.replace('saude.html'); return; }
      var h = p.historico_peso;
      temHistorico = !!h;
      if (h) {
        if (h.peso_maior_kg !== null && h.peso_maior_kg !== undefined) maior.value = umaCasa(h.peso_maior_kg);
        if (h.peso_menor_kg !== null && h.peso_menor_kg !== undefined) menor.value = umaCasa(h.peso_menor_kg);
        var i = formH.querySelector('input[name="tentativas"][value="' + h.tentativas + '"]'); if (i) i.checked = true;
      }
      $('perigo').hidden = !temHistorico;
      estado('conteudo');
    };
    var carregarHistorico = function () { lerPerfil().then(function (p) { if (p) mostrarHistorico(p); }); };
    // Manda sempre os três campos, com null no que ficou vazio: a gravação troca tudo (workflow 11). Tudo vazio apaga.
    var mandar = function (dados, botao) {
      T.tela.ocupado(botao, true, dados.peso_maior_kg === null && dados.peso_menor_kg === null && dados.tentativas === null ? 'Apagando' : 'Salvando');
      avisar('historico-erro', '');
      T.chamar('perfil/historico-peso', dados).then(function (r) {
        if (r.ok) { location.replace('saude.html'); return; }
        T.tela.ocupado(botao, false);
        if (r.motivo === 'so_18_ou_mais') { location.replace('saude.html'); return; }
        avisar('historico-erro', r.motivo === 'dado_invalido' ? 'Confira os pesos: entre 25 e 350 kg, e o menor não passa do maior.' : erroPerfil(r));
      });
    };
    [maior, menor].forEach(function (c) { c.addEventListener('input', function () { T.tela.limparErro(c); avisar('historico-erro', ''); }); });
    formH.addEventListener('submit', function (e) {
      e.preventDefault();
      if (salvarH.hasAttribute('aria-busy')) return;
      var a = numeroDe(maior.value), b = numeroDe(menor.value), certo = true;
      [[maior, a], [menor, b]].forEach(function (x) {
        if (x[1] !== null && (isNaN(x[1]) || x[1] < 25 || x[1] > 350)) { T.tela.mostrarErro(x[0], 'Escreva o peso em quilos, entre 25 e 350.'); certo = false; }
      });
      if (certo && a !== null && b !== null && b > a) { T.tela.mostrarErro(menor, 'O menor peso não pode passar do maior.'); certo = false; }
      if (!certo) return;
      // Tudo vazio com histórico guardado é apagar: pede a mesma confirmação do "Apagar".
      if (temHistorico && a === null && b === null && tentativa() === null) { $('confirma-apagar').hidden = false; $('perigo').hidden = true; $('apagar-agora').focus(); return; }
      mandar({ peso_maior_kg: a, peso_menor_kg: b, tentativas: tentativa() }, salvarH);
    });
    $('apagar').addEventListener('click', function () { $('confirma-apagar').hidden = false; $('perigo').hidden = true; });
    $('nao-apagar').addEventListener('click', function () { $('confirma-apagar').hidden = true; $('perigo').hidden = !temHistorico; });
    $('apagar-agora').addEventListener('click', function () { if (!this.hasAttribute('aria-busy')) mandar({ peso_maior_kg: null, peso_menor_kg: null, tentativas: null }, this); });
    $('tentar').addEventListener('click', carregarHistorico);
    carregarHistorico();
  }

  // ---------- Pedido recebido (V11, variante) ----------
  // ---------- O que a Dani sabe (V7; DEC-217) ----------
  // A memória ainda não existe no servidor (DEC-198): a tela mostra o vazio e, no fim e separado, "Apagar a conversa"
  // (as mensagens, o resumo e as propostas, sem as metas), com a confirmação de nível 2: o primeiro toque só diz o que
  // acontece; "Apagar a conversa", de novo, apaga pelo 11 (POST /perfil/apagar { o_que: conversa }).
  if (tela === 'V7') {
    var abrirConfirma = function (sim) { $('confirma-apagar').hidden = !sim; $('perigo').hidden = sim; if (sim) $('apagar-agora').focus(); else $('apagar').focus(); };
    $('apagar').addEventListener('click', function () { $('apagada').hidden = true; avisar('apagar-erro', ''); abrirConfirma(true); });
    $('nao-apagar').addEventListener('click', function () { abrirConfirma(false); });
    $('apagar-agora').addEventListener('click', function () {
      var b = this; if (b.hasAttribute('aria-busy')) return;
      T.tela.ocupado(b, true, 'Apagando'); avisar('apagar-erro', '');
      T.chamar('perfil/apagar', { o_que: 'conversa' }).then(function (r) {
        T.tela.ocupado(b, false);
        if (r.ok) {
          // A conversa que não saiu nesta aba também sai (ela é da conversa apagada).
          try { sessionStorage.removeItem('toada-conversa-pendente'); } catch (e) { /* só nesta aba */ }
          abrirConfirma(false); $('apagada').hidden = false; return;
        }
        if (r.status === 401) return;   // a sessão acabou: o app já foi para a entrada
        avisar('apagar-erro', r.motivo === 'sem_internet' ? ERROS.sem_internet : 'Não deu para apagar agora, e a conversa continua como estava. Tente de novo em alguns minutos.');
      });
    });
  }

  if (pagina === 'excluir-pedido.html') {
    var ate = new URLSearchParams(location.search).get('ate');
    if (ate && !isNaN(new Date(ate))) $('ate').textContent = 'Mandamos um e-mail com o pedido. Até ' + diaPorExtenso(ate) + ', dá para desfazer por ele. Depois, tudo é apagado.';
  }
})();
