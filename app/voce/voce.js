/*
  Você › Privacidade e dados (V10) e Excluir conta (V11), as telas reais (PR 9; DEC-135, DEC-136), e Responsável
  (V12, de 14 a 17; PR 11, DEC-138).
  Falam com os workflows 12 (consentimentos), 13 (meus dados), 14 (excluir), 15 (responsável) e 10 (sair), sempre
  com a sessão.
  Nada do que vem do servidor vai para o HTML como código: só textContent.
*/
(function () {
  var T = window.Toada;
  var tela = document.documentElement.dataset.tela;
  var pagina = location.pathname.split('/').pop() || 'index.html';
  var $ = function (id) { return document.getElementById(id); };

  // Os textos (voz.md, 6.5 e 6.11). Um por tipo de consentimento; todos se retiram, inclusive o dos dados de saúde
  // (DEC-135), menos o dos relógios, que sai pelo "Desconectar" de Apps conectados (V9b).
  var TIPOS = {
    saude: { titulo: 'Dados de saúde (essencial)', sub: 'Corpo, comida e treino para as metas e para a Dani (OpenAI, fora do Brasil)',
      sem: 'Sem esta permissão, o Toada para de usar o seu corpo, a comida e o treino: sem metas e sem a Dani. O que está guardado continua até você apagar ou excluir a conta, e dá para dar a permissão de novo aqui.' },
    fotos: { titulo: 'Fotos das refeições à IA', sub: 'A foto é apagada depois da estimativa',
      sem: 'Sem esta permissão, as fotos das refeições deixam de ir à IA. Você continua registrando pela busca, pelo código de barras e escrevendo.' },
    avisos: { titulo: 'Avisos', sub: 'No aparelho',
      sem: 'Sem esta permissão, o Toada deixa de mandar avisos ao aparelho. O que estava no Hoje continua lá.' },
    exames: { titulo: 'Exames', sub: 'Só as linhas dos resultados vão à IA',
      sem: 'Sem esta permissão, os exames novos deixam de ir à IA. Você continua anotando os valores à mão.' },
    bioimpedancia_ia: { titulo: 'Relatório de bioimpedância à IA', sub: 'A foto do relatório é apagada depois de lida',
      sem: 'Sem esta permissão, a foto do relatório deixa de ir à IA. Você continua escrevendo os valores.' },
    integracao: { titulo: 'Integração com outros apps', sub: 'Só o que você conectou',
      sem: 'Sem esta permissão, o Toada para de receber dados de outros apps. O que já chegou continua no Toada.' },
    relogio_polar: { titulo: 'Polar', sub: 'Desconecte em Apps conectados' },
    relogio_zepp: { titulo: 'Zepp', sub: 'Desconecte em Apps conectados' },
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
  var hojeIso = function () { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()); };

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
      : (c.por === 'responsavel' ? 'Retirada pelo responsável em ' : 'Retirada em ') + diaMes(c.registrado_em);
    texto.appendChild(ti); texto.appendChild(sub); el.appendChild(texto);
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
    return el;
  }
  function carregar() {
    $('carregando').hidden = false; $('erro-carregar').hidden = true;
    T.chamar('consentimentos', {}).then(function (r) {
      $('carregando').hidden = true;
      if (!r.ok || !Array.isArray(r.consentimentos)) { $('erro-carregar').hidden = false; return; }
      var lista = $('lista'); lista.textContent = '';
      // A ordem da tela: o essencial primeiro, depois os dados que valem, depois os retirados.
      var ordem = Object.keys(TIPOS);
      r.consentimentos.slice().sort(function (a, b) {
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
          // A conta saiu deste aparelho: a sessão e o que esperava para subir.
          // A conta saiu deste aparelho: a fila do que esperava para subir também.
          var dono = (T.sessao() || {}).email; T.fila.esquecerDe(dono); T.esquecerSessao(); T.esquecerComeco();
          location.replace('excluir-pedido.html' + (r.apagar_em ? '?ate=' + encodeURIComponent(r.apagar_em) : ''));
          return;
        }
        // A palavra está certa: o erro é do envio (o e-mail, a rede), num aviso acima do botão, não no campo.
        T.tela.ocupado(botao, false); botao.disabled = !certa();
        avisar('excluir-erro', erroDe(r));
      });
    });
  }

  // ---------- Responsável (V12, de 14 a 17) ----------
  if (tela === 'V12') {
    var acao = $('acao'), estadoAtual = '';
    var ERROS_CONVITE = {
      sem_internet: ERROS.sem_internet,
      muitos_convites: 'Já saíram 5 convites hoje. Tente de novo amanhã.',
      muitos_pedidos_rede: 'Muitos convites saíram desta rede agora. Espere alguns minutos e tente de novo.',
      so_14_a_17: 'Com 18 anos, a conta não precisa mais de responsável.',
      email_falhou: 'Não deu para mandar o convite agora. Tente de novo em alguns minutos.',
      email_invalido: 'O e-mail do responsável não recebeu o convite. Mande para outro e-mail.',
      erro: 'Não deu para mandar o convite agora. Tente de novo.',
    };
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
      $('resp-email').textContent = r.email || '';
      acao.hidden = r.estado === 'confirmado';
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

  // ---------- Pedido recebido (V11, variante) ----------
  if (pagina === 'excluir-pedido.html') {
    var ate = new URLSearchParams(location.search).get('ate');
    if (ate && !isNaN(new Date(ate))) $('ate').textContent = 'Mandamos um e-mail com o pedido. Até ' + diaPorExtenso(ate) + ', dá para desfazer por ele. Depois, tudo é apagado.';
  }
})();
