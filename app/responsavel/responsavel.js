/*
  A Área do responsável (R, R1, R2; PR 11, DEC-138), sobre a primeira metade do workflow 15 (DEC-137).
  - A sessão do responsável é outra, guardada à parte neste aparelho (toada-sessao-resp): o adolescente e o responsável
    podem usar o mesmo aparelho sem um sair da conta do outro. O token vai só no cabeçalho, nunca no endereço.
  - O link do convite traz o e-mail depois do # (o navegador não manda essa parte ao servidor das páginas); ele sai do
    endereço na hora.
  - Do adolescente, a área mostra só o que a árvore diz (R, Q-065): o nome, a idade, o estado da conta e as permissões.
  Nada do que vem do servidor vai para o HTML como código: só textContent.
*/
(function () {
  var T = window.Toada;
  var tela = document.documentElement.dataset.tela;
  var pagina = location.pathname.split('/').pop() || 'index.html';
  var $ = function (id) { return document.getElementById(id); };
  var SESSAO = 'toada-sessao-resp', EMAIL = 'toada-resp-email';
  // A versão do texto que o responsável aceita ao confirmar (as duas autorizações; o texto completo vem com a revisão
  // jurídica, e aí a versão muda aqui).
  var VERSAO = 'responsavel-v1-rascunho';
  function ler(chave, onde) { try { var v = onde.getItem(chave); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function gravar(chave, valor, onde) { try { if (valor === null) onde.removeItem(chave); else onde.setItem(chave, JSON.stringify(valor)); } catch (e) { /* sem armazenamento: vale só agora */ } }
  var sessao = function () { var s = ler(SESSAO, localStorage); return s && typeof s.token === 'string' ? s : null; };
  var acabou = function () { gravar(SESSAO, null, localStorage); location.replace('entrar.html'); };
  // Chama o workflow 15 com a sessão do responsável; sessão recusada: volta à entrada.
  var chamar = function (caminho, corpo) {
    var s = sessao();
    if (!s) { acabou(); return new Promise(function () {}); }
    return T.chamar(caminho, corpo, { token: s.token }).then(function (r) { if (r.status === 401) { acabou(); return new Promise(function () {}); } return r; });
  };
  var ERROS = {
    sem_internet: 'Sem internet agora. Confira a conexão e tente de novo.',
    email_invalido: 'Confira o e-mail: falta o @ ou o ponto.',
    pedido_invalido: 'Confira o e-mail: falta o @ ou o ponto.',
    // A entrada tem uma recusa só (DEC-137): ninguém descobre por ela se um e-mail é de um responsável.
    codigo_invalido: 'Esse código não vale. Confira o último e-mail do Toada ou peça outro (vale 10 minutos).',
    // Só com o código certo (DEC-137): o convite foi trocado ou encerrado depois do e-mail.
    sem_vinculo: 'Nenhum convite vale para este e-mail agora. Peça ao adolescente para mandar o convite de novo.',
    sem_autorizacao: 'Para confirmar, marque a autorização dos dados de saúde.',
    fez_18: 'Com 18 anos, a conta não precisa mais de responsável.',
    erro: 'Não deu para fazer isso agora. Tente de novo.',
  };
  var erroDe = function (r) {
    if (r.motivo === 'muitos_pedidos_rede') {
      return (Number(r.espera_minutos) || 0) > 60
        ? 'Muitos pedidos de código saíram desta rede hoje. Tente de novo mais tarde ou de outra rede, como os dados do celular.'
        : 'Muitos pedidos de código saíram desta rede agora. Espere alguns minutos e tente de novo.';
    }
    return Object.prototype.hasOwnProperty.call(ERROS, r.motivo) ? ERROS[r.motivo] : ERROS.erro;
  };
  var diaMes = function (iso) { return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(iso)); };
  var hojeIso = function () { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()); };
  var nomes = function (nome) { Array.prototype.forEach.call(document.querySelectorAll('[data-nome]'), function (el) { el.textContent = nome; }); };
  function falhou(r) {
    var f = $('erro-carregar'), sem = r.motivo === 'sem_internet';
    f.querySelector('[data-titulo]').textContent = sem ? 'Sem internet agora' : 'Não deu para carregar agora';
    f.querySelector('[data-texto]').textContent = sem ? 'A área abre quando a conexão voltar.' : 'Tente de novo em alguns minutos.';
    f.hidden = false;
  }
  // A área (os adolescentes deste responsável), para as três telas que dependem dela.
  function carregar(pronto) {
    $('carregando').hidden = false; $('erro-carregar').hidden = true;
    chamar('responsavel/area', {}).then(function (r) {
      $('carregando').hidden = true;
      if (!r.ok || !Array.isArray(r.adolescentes)) { falhou(r); return; }
      pronto(r.adolescentes);
    });
  }
  var doLink = function (lista) {
    var id = new URLSearchParams(location.search).get('v');
    return lista.filter(function (a) { return a.vinculo_id === id; })[0] || null;
  };

  // ---------- Entrar (R1: o e-mail e o código) ----------
  if (tela === 'R1' && pagina === 'entrar.html') {
    var m = /(?:^#|&)e=([^&]+)/.exec(location.hash);
    if (location.hash && history.replaceState) history.replaceState(null, '', location.pathname + location.search);
    if (m) { try { gravar(EMAIL, decodeURIComponent(m[1]).trim().toLowerCase(), sessionStorage); } catch (e) { /* link quebrado: pede o e-mail */ } }
    // Já está dentro e não veio de um convite: segue para a área. Com o link de um convite, sempre o código, mesmo com a
    // sessão aberta: é a entrada que liga o convite novo (de um irmão, por exemplo) ao responsável (DEC-137, DEC-138).
    var s0 = sessao(), doConvite = ler(EMAIL, sessionStorage);
    if (s0 && !doConvite) { location.replace('index.html'); return; }
    var campoEmail = $('email'), mandar = $('mandar'), campo = $('codigo'), reenviar = $('reenviar');
    var email = '';
    var conferirEmail = function () { if (!mandar.hasAttribute('aria-busy')) mandar.disabled = campoEmail.value.trim() === ''; };
    function verCodigo(e) {
      email = e; gravar(EMAIL, e, sessionStorage);
      $('para-quem').textContent = e;
      $('form-email').hidden = true; $('acoes-email').hidden = true;
      $('passo-codigo').hidden = false; $('acoes-codigo').hidden = false;
      campo.value = ''; T.tela.limparErro(campo); campo.focus();
    }
    function verEmail() {
      $('form-email').hidden = false; $('acoes-email').hidden = false;
      $('passo-codigo').hidden = true; $('acoes-codigo').hidden = true;
      campoEmail.value = email; conferirEmail(); campoEmail.focus();
    }
    // O convite já levou um código: com o e-mail do link, a tela começa no código.
    if (doConvite && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(doConvite)) verCodigo(doConvite); else verEmail();
    campoEmail.addEventListener('input', function () { T.tela.limparErro(campoEmail); conferirEmail(); });
    $('form-email').addEventListener('submit', function (e) {
      e.preventDefault();
      if (mandar.hasAttribute('aria-busy')) return;
      var em = campoEmail.value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { T.tela.mostrarErro(campoEmail, ERROS.email_invalido); return; }
      T.tela.ocupado(mandar, true, 'Mandando o código');
      T.chamar('responsavel/codigo', { email: em }, { comSessao: false }).then(function (r) {
        T.tela.ocupado(mandar, false); conferirEmail();
        if (r.ok) { verCodigo(em); return; }
        T.tela.mostrarErro(campoEmail, erroDe(r));
      });
    });
    var mandando = false;
    campo.addEventListener('input', function () {
      campo.value = campo.value.replace(/\D/g, '').slice(0, 6);
      T.tela.limparErro(campo); $('reenviado').hidden = true;
      if (campo.value.length !== 6 || mandando) return;
      mandando = true; campo.setAttribute('aria-busy', 'true');
      T.chamar('responsavel/entrar', { email: email, codigo: campo.value, aparelho: 'Navegador' }, { comSessao: false }).then(function (r) {
        mandando = false; campo.removeAttribute('aria-busy');
        if (r.ok && r.token) {
          // A sessão de antes neste aparelho (outro e-mail ou a mesma pessoa) sai também no servidor.
          // Espera o "sair" antes de trocar de página, para a troca não cortar o pedido.
          var antiga = sessao();
          var saiu = (antiga && antiga.token !== r.token) ? T.chamar('sair', {}, { token: antiga.token }) : Promise.resolve();
          gravar(SESSAO, { token: r.token, email: email, desde: new Date().toISOString() }, localStorage);
          gravar(EMAIL, null, sessionStorage);
          // Um convite só esperando: direto à confirmação, para confirmar do e-mail em 4 toques (DEC-091, DEC-138).
          saiu.then(function () { return T.chamar('responsavel/area', {}, { token: r.token }); }).then(function (a) {
            var esperam = (a.ok && Array.isArray(a.adolescentes)) ? a.adolescentes.filter(function (x) { return x.estado === 'convidado'; }) : [];
            location.replace(esperam.length === 1 ? 'confirmar.html?v=' + encodeURIComponent(esperam[0].vinculo_id) : 'index.html');
          });
          return;
        }
        campo.value = '';
        T.tela.mostrarErro(campo, r.motivo === 'pedido_invalido' ? ERROS.codigo_invalido : erroDe(r));
        campo.focus();
      });
    });
    reenviar.addEventListener('click', function () {
      T.tela.ocupado(reenviar, true, 'Mandando o código');
      T.chamar('responsavel/codigo', { email: email }, { comSessao: false }).then(function (r) {
        T.tela.ocupado(reenviar, false);
        if (r.ok) { T.tela.limparErro(campo); campo.value = ''; $('reenviado').hidden = false; campo.focus(); return; }
        T.tela.mostrarErro(campo, erroDe(r));
      });
    });
    $('trocar').addEventListener('click', verEmail);
    return;
  }

  // As outras telas da área pedem a sessão do responsável.
  if (!sessao()) { location.replace('entrar.html'); return; }
  $('tentar').addEventListener('click', function () { location.reload(); });

  // ---------- Início da área (R) ----------
  if (tela === 'R') {
    $('hoje').setAttribute('data-data', hojeIso());
    carregar(function (lista) {
      var el = $('lista'), acao = $('acao'); el.textContent = '';
      lista.forEach(function (a) {
        var link = document.createElement('a'); link.className = 'linha';
        link.href = (a.estado === 'convidado' ? 'confirmar.html?v=' : 'adolescente.html?v=') + encodeURIComponent(a.vinculo_id);
        var tx = document.createElement('span'); tx.className = 'linha__texto';
        var ti = document.createElement('span'); ti.className = 'linha__titulo'; ti.textContent = (a.nome || 'Sem nome') + (a.idade ? ', ' + a.idade + ' anos' : '');
        var sub = document.createElement('span'); sub.className = 'linha__sub';
        sub.textContent = a.estado === 'convidado' ? 'Esperando a sua confirmação' : 'Vínculo confirmado em ' + diaMes(a.confirmado_em);
        tx.appendChild(ti); tx.appendChild(sub); link.appendChild(tx); el.appendChild(link);
      });
      el.hidden = !lista.length; $('vazio').hidden = !!lista.length; $('explica').hidden = !lista.length;
      // A ação principal: o primeiro convite que espera; senão, com um adolescente só, ver a conta dele.
      var espera = lista.filter(function (a) { return a.estado === 'convidado'; })[0];
      if (espera) { acao.textContent = 'Confirmar o vínculo'; acao.href = 'confirmar.html?v=' + encodeURIComponent(espera.vinculo_id); acao.hidden = false; }
      else if (lista.length === 1) { acao.textContent = 'Ver ' + (lista[0].nome || 'a conta'); acao.href = 'adolescente.html?v=' + encodeURIComponent(lista[0].vinculo_id); acao.hidden = false; }
    });
    $('sair').addEventListener('click', function () {
      var b = this, s = sessao(); b.disabled = true;
      T.chamar('sair', {}, { token: s.token }).then(function () { gravar(SESSAO, null, localStorage); location.replace('entrar.html'); });
    });
  }

  // ---------- Confirmar o vínculo (R1) ----------
  if (tela === 'R1' && pagina === 'confirmar.html') {
    var autorizo = $('autorizo'), confirmar = $('confirmar'), vinculo = null;
    var ligar = function () { if (!confirmar.hasAttribute('aria-busy')) confirmar.disabled = !(vinculo && autorizo.checked); };
    autorizo.addEventListener('change', ligar);
    carregar(function (lista) {
      vinculo = doLink(lista);
      if (!vinculo || vinculo.estado !== 'convidado') { location.replace('index.html'); return; }
      nomes(vinculo.nome || 'o adolescente'); $('conteudo').hidden = false; ligar();
    });
    $('form-confirmar').addEventListener('submit', function (e) {
      e.preventDefault();
      if (!vinculo || !autorizo.checked || confirmar.hasAttribute('aria-busy')) return;
      T.tela.ocupado(confirmar, true, 'Confirmando');
      var a = $('confirmar-erro'); a.hidden = true;
      chamar('responsavel/confirmar', { vinculo_id: vinculo.vinculo_id, saude: true, fotos: $('fotos').checked, versao: VERSAO }).then(function (r) {
        if (r.ok) { location.replace('adolescente.html?v=' + encodeURIComponent(vinculo.vinculo_id)); return; }
        T.tela.ocupado(confirmar, false); ligar();
        a.querySelector('[data-texto]').textContent = (r.motivo === 'pedido_invalido' || r.motivo === 'versao_invalida') ? ERROS.erro : erroDe(r); a.hidden = false;
      });
    });
  }

  // ---------- O adolescente (R2) ----------
  if (tela === 'R2') {
    carregar(function (lista) {
      var a = doLink(lista);
      if (!a) { location.replace('index.html'); return; }
      if (a.estado === 'convidado') { location.replace('confirmar.html?v=' + encodeURIComponent(a.vinculo_id)); return; }
      nomes(a.nome || 'o adolescente');
      $('conta').textContent = a.conta === 'excluindo' ? 'Pedido de exclusão feito' : 'Ativa · vínculo confirmado em ' + diaMes(a.confirmado_em);
      var dado = function (tipo) { return (a.consentimentos || []).some(function (c) { return c.tipo === tipo && c.dado; }); };
      $('permissoes').textContent = 'No mais protegido · dados de saúde ' + (dado('saude') ? 'autorizados' : 'não autorizados') +
        ' · fotos das refeições à IA ' + (dado('fotos') ? 'autorizadas' : 'não autorizadas');
      $('conteudo').hidden = false;
    });
  }
})();
