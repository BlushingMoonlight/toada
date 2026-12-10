/*
  A Área do responsável (R, R1, R2; PR 11, DEC-138; R3 a R5, PR 11b, DEC-144), sobre o workflow 15 (DEC-137, DEC-143).
  Os exames do adolescente (R7, DEC-206) ficam no ../evolucao/exames.js, com o workflow 65.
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
  // v3: a autorização de saúde sem a Dani, que passa a ter a caixa própria (DEC-168 e DEC-179 do toada-sistema).
  var VERSAO = 'responsavel-v3-rascunho';
  // A versão do texto da IA fora do Brasil do responsável (a caixa própria de R1 e de R3; DEC-167, DEC-179).
  // v2: o texto diz Anthropic (DEC-186 do toada-sistema).
  var VERSAO_IA = 'ia-fora-resp-v2-rascunho';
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
    // R3 a R5 (DEC-140): o vínculo deixou de valer (outro aparelho encerrou, a conta está sendo excluída ou fez 18).
    vinculo_acabou: 'O vínculo não vale mais para esta conta. Volte ao início da área.',
    adolescente_retirou: 'Essa permissão foi desligada pelo adolescente e não liga por aqui.',
    email_falhou: 'Não deu para mandar o e-mail com o Desfazer agora, e nada foi excluído. Tente de novo em alguns minutos.',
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
      chamar('responsavel/confirmar', { vinculo_id: vinculo.vinculo_id, saude: true, fotos: $('fotos').checked, versao: VERSAO,
        ia: $('ia').checked, versao_ia: VERSAO_IA }).then(function (r) {
        if (r.ok) { location.replace('adolescente.html?v=' + encodeURIComponent(vinculo.vinculo_id)); return; }
        T.tela.ocupado(confirmar, false); ligar();
        a.querySelector('[data-texto]').textContent = (r.motivo === 'pedido_invalido' || r.motivo === 'versao_invalida') ? ERROS.erro : erroDe(r); a.hidden = false;
      });
    });
  }

  // ---------- O adolescente (R2) e as telas dele (R3 a R5) ----------
  var minutos = function (n) { n = Number(n) || 0; var h = Math.floor(n / 60), m = n % 60; return h ? h + ' h' + (m ? ' ' + m + ' min' : '') : m + ' min'; };
  var consent = function (a, tipo) { return (a.consentimentos || []).filter(function (c) { return c.tipo === tipo; })[0] || null; };
  // A IA fora do Brasil do responsável é a trilha dele (DEC-179): o que vale é o "responsavel" da linha, nunca o "dado",
  // que é a do adolescente. Devolve como as outras: nada (ainda não deu) ou { dado }.
  var doResponsavel = function (a, tipo) {
    var c = consent(a, tipo);
    if (tipo !== 'ia_fora_do_brasil') return c;
    return c && c.responsavel && c.responsavel.registrado_em ? c.responsavel : null;
  };
  var ajustes = function (a) { return a.ajustes || { conversa: true, avisos_dia: 1, limite_minutos_dia: null }; };
  // A tela de um adolescente confirmado: sem ele (outro vínculo, encerrado, conta sendo excluída), volta ao início.
  function doAdolescente(pronto) {
    carregar(function (lista) {
      var a = doLink(lista);
      if (!a) { location.replace('index.html'); return; }
      if (a.estado === 'convidado') { location.replace('confirmar.html?v=' + encodeURIComponent(a.vinculo_id)); return; }
      nomes(a.nome || 'o adolescente');
      var v = $('voltar'); if (v && tela !== 'R2') v.href = 'adolescente.html?v=' + encodeURIComponent(a.vinculo_id);
      if (tela !== 'R2' && a.conta === 'excluindo') { location.replace('adolescente.html?v=' + encodeURIComponent(a.vinculo_id)); return; }
      pronto(a);
      $('conteudo').hidden = false;
      var f = $('acao-fixa'); if (f) f.hidden = false;
    });
  }
  var mostrarErro = function (r) {
    var e = $('salvar-erro'); $('salvo') && ($('salvo').hidden = true);
    e.querySelector('[data-texto]').textContent = r.motivo === 'sem_vinculo' ? ERROS.vinculo_acabou : erroDe(r); e.hidden = false;
  };

  if (tela === 'R2') {
    doAdolescente(function (a) {
      var q = '?v=' + encodeURIComponent(a.vinculo_id);
      $('ir-permissoes').href = 'permissoes.html' + q; $('ir-avisos').href = 'avisos.html' + q; $('ir-exames').href = 'exames.html' + q; $('ir-encerrar').href = 'encerrar.html' + q;
      var excluindo = a.conta === 'excluindo';
      $('conta').textContent = excluindo ? 'Será excluída em ' + diaMes(a.apagar_em) + ' · o Desfazer está no seu e-mail'
        : 'Ativa · vínculo confirmado em ' + diaMes(a.confirmado_em);
      $('ajustes').hidden = excluindo; $('perigo').hidden = excluindo;
      // Sem registro, ninguém autorizou ainda ("não autorizadas"); com registro desligado, alguém retirou.
      var aj = ajustes(a), estado = function (t, sim, nao, retirado) { var c = consent(a, t); return !c ? nao : c.dado ? sim : retirado; };
      var ia = doResponsavel(a, 'ia_fora_do_brasil');
      $('permissoes').textContent = 'Conversa ' + (aj.conversa ? 'ligada' : 'desligada') + ' · fotos à IA ' + estado('fotos', 'autorizadas', 'não autorizadas', 'desligadas') +
        ' · dados de saúde ' + estado('saude', 'autorizados', 'não autorizados', 'retirados') +
        ' · IA fora do Brasil ' + (!ia ? 'não autorizada' : ia.dado ? 'autorizada' : 'retirada');
      $('avisos').textContent = (aj.avisos_dia ? 'Até 1 aviso por dia' : 'Nenhum aviso') + ' · ' +
        (aj.limite_minutos_dia ? 'limite de ' + minutos(aj.limite_minutos_dia) + ' por dia' : 'sem limite de tempo');
    });
  }

  // ---------- Permissões e limites (R3) ----------
  if (tela === 'R3') {
    var r3 = null, confirmouSaude = false, salvar3 = $('salvar');
    var TIPOS = ['fotos', 'avisos', 'saude', 'ia_fora_do_brasil'];
    var CAIXA = { fotos: 'fotos', avisos: 'avisos', saude: 'saude', ia_fora_do_brasil: 'ia' };
    var montar3 = function (a) {
      r3 = a; confirmouSaude = false; $('confirma-saude').hidden = true;
      salvar3.querySelector('[data-rotulo]').textContent = 'Salvar';
      var nome = a.nome || 'o adolescente';
      TIPOS.forEach(function (t) {
        var c = doResponsavel(a, t), cx = $(CAIXA[t]), sub = $(CAIXA[t] + '-sub');
        cx.checked = !!(c && c.dado);
        // Dá de novo o que um responsável retirou (ele ou um de antes) e as fotos em aberto; nunca o que o adolescente
        // retirou (DEC-140, DEC-145); a IA fora do Brasil dele, sempre que ela não vale (DEC-179): o servidor diz.
        var podeDar = Array.isArray(a.pode_dar) ? a.pode_dar.indexOf(t) >= 0 : (!c && (t === 'fotos' || t === 'ia_fora_do_brasil'));
        cx.disabled = !cx.checked && !podeDar;
        sub.hidden = !cx.disabled;
        if (t !== 'ia_fora_do_brasil') sub.textContent = c && !c.dado ? 'Desligada por ' + nome + '.' : 'Só ' + nome + ' liga, no aparelho.';
      });
      // A do adolescente, só para ler: sem ela, a Dani segue fechada mesmo com a do responsável.
      var ia = consent(a, 'ia_fora_do_brasil'), iaSub = $('ia-sub');
      if (iaSub.hidden && !(ia && ia.dado)) { iaSub.hidden = false; iaSub.textContent = nome + ' ainda não autorizou no aparelho.'; }
      $('conversa').checked = ajustes(a).conversa !== false;
    };
    $('saude').addEventListener('change', function () {
      if (this.checked) { confirmouSaude = false; $('confirma-saude').hidden = true; salvar3.querySelector('[data-rotulo]').textContent = 'Salvar'; }
    });
    doAdolescente(montar3);
    salvar3.addEventListener('click', function () {
      if (!r3 || salvar3.hasAttribute('aria-busy')) return;
      $('salvar-erro').hidden = true; $('salvo').hidden = true;
      var mudar = TIPOS.filter(function (t) { var c = doResponsavel(r3, t); return $(CAIXA[t]).checked !== !!(c && c.dado); });
      var conversa = $('conversa').checked;
      var mudouConversa = conversa !== (ajustes(r3).conversa !== false);
      // Retirar a saúde pede a confirmação de nível 2: o que para, antes de parar (DEC-140).
      if (mudar.indexOf('saude') >= 0 && !$('saude').checked && !confirmouSaude) {
        confirmouSaude = true; $('confirma-saude').hidden = false;
        salvar3.querySelector('[data-rotulo]').textContent = 'Retirar os dados de saúde e salvar';
        $('confirma-saude').scrollIntoView({ block: 'center' }); return;
      }
      if (!mudar.length && !mudouConversa) { $('salvo').hidden = false; return; }
      T.tela.ocupado(salvar3, true, 'Salvando');
      var vinc = r3.vinculo_id, ultimo = null;
      var passos = mudar.map(function (t) { return function () { return chamar('responsavel/permissao', { vinculo_id: vinc, tipo: t, dado: $(CAIXA[t]).checked, versao: t === 'ia_fora_do_brasil' ? VERSAO_IA : VERSAO }); }; });
      if (mudouConversa) passos.push(function () { return chamar('responsavel/ajustes', { vinculo_id: vinc, ajustes: { conversa: conversa } }); });
      var seguir = function (i) {
        if (i >= passos.length) return Promise.resolve({ ok: true });
        return passos[i]().then(function (r) { if (!r.ok) return r; ultimo = r; return seguir(i + 1); });
      };
      seguir(0).then(function (r) {
        T.tela.ocupado(salvar3, false);
        var novo = ultimo && Array.isArray(ultimo.adolescentes) ? ultimo.adolescentes.filter(function (x) { return x.vinculo_id === vinc; })[0] : null;
        if (novo) montar3(novo);
        if (!r.ok) { mostrarErro(r); return; }
        $('salvo').hidden = false;
      });
    });
  }

  // ---------- Avisos e tempo de uso (R4) ----------
  if (tela === 'R4') {
    var r4 = null, salvar4 = $('salvar'), limite = $('limite');
    var diaCurto = function (iso) { var t = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z')).replace('.', ''); return t.charAt(0).toUpperCase() + t.slice(1); };
    var montar4 = function (a) {
      r4 = a; var aj = ajustes(a);
      $('avisos-' + (aj.avisos_dia ? '1' : '0')).checked = true;
      limite.value = aj.limite_minutos_dia ? String(aj.limite_minutos_dia) : '';
      var dias = Array.isArray(a.tempo_semana) ? a.tempo_semana : [];
      var total = dias.reduce(function (s, d) { return s + (Number(d.minutos) || 0); }, 0);
      var maior = dias.reduce(function (s, d) { return Math.max(s, Number(d.minutos) || 0); }, 0);
      $('tempo-total').textContent = ''; var n = document.createElement('span'); n.className = 'num'; n.textContent = minutos(total); $('tempo-total').appendChild(n);
      var barras = $('tempo-barras'), lista = $('tempo-dias'); barras.textContent = ''; lista.textContent = '';
      dias.forEach(function (d, i) {
        var col = document.createElement('span'); col.className = 'grafico__coluna';
        var area = document.createElement('span'); area.className = 'grafico__area';
        var b = document.createElement('span'); b.className = 'grafico__barra'; b.style.height = (maior ? Math.round(100 * (Number(d.minutos) || 0) / maior) : 0) + '%';
        var ro = document.createElement('span'); ro.className = 'grafico__rotulo'; ro.textContent = i === dias.length - 1 ? 'Hoje' : diaCurto(d.dia);
        area.appendChild(b); col.appendChild(area); col.appendChild(ro); barras.appendChild(col);
        var l = document.createElement('div'); l.className = 'linha';
        var tx = document.createElement('span'); tx.className = 'linha__texto';
        var ti = document.createElement('span'); ti.className = 'linha__titulo'; var nn = document.createElement('span'); nn.className = 'num'; nn.textContent = minutos(d.minutos); ti.appendChild(nn);
        var su = document.createElement('span'); su.className = 'linha__sub'; su.textContent = i === dias.length - 1 ? 'Hoje' : diaCurto(d.dia) + ', ' + diaMes(d.dia + 'T12:00:00Z');
        tx.appendChild(ti); tx.appendChild(su); l.appendChild(tx); lista.insertBefore(l, lista.firstChild);
      });
    };
    limite.addEventListener('input', function () { limite.value = limite.value.replace(/\D/g, '').slice(0, 4); T.tela.limparErro(limite); $('salvo').hidden = true; });
    doAdolescente(montar4);
    salvar4.addEventListener('click', function () {
      if (!r4 || salvar4.hasAttribute('aria-busy')) return;
      $('salvar-erro').hidden = true; $('salvo').hidden = true;
      var lim = limite.value.trim() === '' ? null : Number(limite.value);
      if (lim !== null && !(lim >= 1 && lim <= 1440)) { T.tela.mostrarErro(limite, 'Escreva os minutos, de 1 a 1440, ou deixe vazio para não ter limite.'); limite.focus(); return; }
      var marcado = document.querySelector('input[name="avisos"]:checked');
      T.tela.ocupado(salvar4, true, 'Salvando');
      chamar('responsavel/ajustes', { vinculo_id: r4.vinculo_id, ajustes: { avisos_dia: marcado && marcado.value === '0' ? 0 : 1, limite_minutos_dia: lim } }).then(function (r) {
        T.tela.ocupado(salvar4, false);
        if (!r.ok) { mostrarErro(r); return; }
        var novo = (r.adolescentes || []).filter(function (x) { return x.vinculo_id === r4.vinculo_id; })[0];
        if (novo) montar4(novo);
        $('salvo').hidden = false;
      });
    });
  }

  // ---------- Encerrar o vínculo (R5, nível 2) ----------
  if (tela === 'R5' && pagina === 'encerrar.html') {
    var r5 = null, confirmou = false, enc = $('encerrar');
    doAdolescente(function (a) { r5 = a; $('ir-excluir').href = 'excluir.html?v=' + encodeURIComponent(a.vinculo_id); });
    var voltarPasso = function () { confirmou = false; $('confirma-encerrar').hidden = true; enc.querySelector('[data-rotulo]').textContent = 'Encerrar o vínculo'; };
    $('nao-encerrar').addEventListener('click', voltarPasso);
    enc.addEventListener('click', function () {
      if (!r5 || enc.hasAttribute('aria-busy')) return;
      $('salvar-erro').hidden = true;
      if (!confirmou) { confirmou = true; $('confirma-encerrar').hidden = false; enc.querySelector('[data-rotulo]').textContent = 'Encerrar agora'; return; }
      T.tela.ocupado(enc, true, 'Encerrando');
      chamar('responsavel/encerrar', { vinculo_id: r5.vinculo_id }).then(function (r) {
        T.tela.ocupado(enc, false);
        if (!r.ok) { voltarPasso(); mostrarErro(r); return; }
        $('passo-explica').hidden = true; $('perigo-excluir').hidden = true; $('confirma-encerrar').hidden = true; $('acao-fixa').hidden = true; $('feito').hidden = false;
      });
    });
  }

  // ---------- Excluir a conta do adolescente (R5, nível 3) ----------
  if (tela === 'R5' && pagina === 'excluir.html') {
    var r5e = null, palavra = $('palavra'), exc = $('excluir');
    var ligar5 = function () { if (!exc.hasAttribute('aria-busy')) exc.disabled = !(r5e && palavra.value.trim().toUpperCase() === 'EXCLUIR'); };
    doAdolescente(function (a) { r5e = a; $('voltar').href = 'encerrar.html?v=' + encodeURIComponent(a.vinculo_id); ligar5(); });
    palavra.addEventListener('input', function () { T.tela.limparErro(palavra); ligar5(); });
    $('form-excluir').addEventListener('submit', function (e) {
      e.preventDefault();
      if (!r5e || exc.disabled || exc.hasAttribute('aria-busy')) return;
      $('salvar-erro').hidden = true;
      T.tela.ocupado(exc, true, 'Pedindo a exclusão');
      chamar('responsavel/excluir', { vinculo_id: r5e.vinculo_id, confirmacao: 'EXCLUIR' }).then(function (r) {
        T.tela.ocupado(exc, false); ligar5();
        if (!r.ok) { mostrarErro(r); return; }
        $('apagar-em').textContent = diaMes(r.apagar_em);
        $('form-excluir').hidden = true; document.querySelector('.pontos').hidden = true; $('acao-fixa').hidden = true; $('feito').hidden = false;
      });
    });
  }
})();
