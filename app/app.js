/*
  Toada — a base do app real (entrega 1, PR 5; DEC-132 no toada-sistema).
  Vale para todas as telas de app/. O protótipo (prototipo/) continua com o prototipo.js; nada daqui vai para lá.

  1. A API: o endereço vem do assets/config.js (vazio no repositório; a Action "Publicar o site" grava o do segredo
     N8N_URL, DEC-128). Sem endereço, o app não chama nada e diz que não deu.
  2. A sessão: o token que o workflow 10 devolve fica só neste aparelho e vai no cabeçalho Authorization. Sessão
     recusada pelo porteiro (workflow 03): o token sai daqui e o app volta ao e-mail ("Sessão acabou").
  3. A fila sem internet: o que a pessoa registrar sem conexão fica guardado aqui e sobe quando a conexão voltar, na
     ordem, um por vez (voz.md, 6.5, "Sem internet"). Cada registro tem dono (o e-mail de quem entrou) e só sobe na
     sessão desse dono; leva um id próprio (id_local), para o servidor não gravar duas vezes. Só sai da fila quando
     subiu ou quando o servidor recusou o dado (400 ou 409); o resto (sem rede, servidor fora, 403, 404) tenta depois.
  4. O service worker (sw.js): instalar na Tela de Início e abrir sem internet. Caminhos sempre relativos (DEC-103).
  5. As telas da entrada: o e-mail (passo 15) e o código (passo 16), pelos webhooks do workflow 10 (DEC-126).
  6. O Começo (PR 7, DEC-133): as respostas dos passos 2 a 14 ficam aqui até entrar; logo depois, de 18 anos em
     diante, vão uma vez ao workflow 11 (POST /comeco) e saem do aparelho. De 14 a 17, ficam até o responsável confirmar.
  Nenhum dado de saúde vai para log, console ou endereço da página.
*/
(function () {
  'use strict';
  var T = window.Toada = window.Toada || {};
  // A pasta app/, de onde as telas do Começo (app/comeco/) também chegam ao service worker e à entrada.
  var RAIZ = (document.currentScript && document.currentScript.src || '').replace(/app\.js(\?.*)?$/, '');

  // ---------- Armazenamento deste aparelho (sem ele, vale só agora) ----------
  function ler(chave, guardado) {
    try { var v = (guardado || localStorage).getItem(chave); return v ? JSON.parse(v) : null; } catch (e) { return null; }
  }
  function gravar(chave, valor, guardado) {
    try {
      if (valor === null || valor === undefined) (guardado || localStorage).removeItem(chave);
      else (guardado || localStorage).setItem(chave, JSON.stringify(valor));
    } catch (e) { /* sem armazenamento: segue só nesta tela */ }
  }
  T.ler = ler; T.gravar = gravar;

  // ---------- 1. A API ----------
  var API = String((window.TOADA_CONFIG && window.TOADA_CONFIG.api) || '').replace(/\/+$/, '');
  var CAMINHO = '/webhook/';   // o endereço do servidor só existe no que vai para o Pages
  var ESPERA_MS = 20000;

  // Devolve sempre { ok, motivo, status, ... }: nunca lança. motivo "sem_internet" quando o aparelho está sem rede,
  // "erro" quando o servidor não respondeu ou respondeu algo que não se lê.
  T.chamar = function (caminho, corpo, opcoes) {
    opcoes = opcoes || {};
    if (!API) return Promise.resolve({ ok: false, motivo: 'erro', status: 0 });
    if (navigator.onLine === false) return Promise.resolve({ ok: false, motivo: 'sem_internet', status: 0 });
    var cab = { 'Content-Type': 'application/json' };
    var s = T.sessao();
    // opcoes.token: outra sessão deste aparelho (a da Área do responsável), que cuida sozinha do próprio fim.
    var token = opcoes.token || (opcoes.comSessao !== false && s && s.token);
    if (token) cab.Authorization = 'Bearer ' + token;
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var relogio = ctl ? setTimeout(function () { ctl.abort(); }, ESPERA_MS) : null;
    return fetch(API + CAMINHO + caminho, {
      method: 'POST', headers: cab, body: JSON.stringify(corpo || {}), credentials: 'omit', cache: 'no-store',
      signal: ctl ? ctl.signal : undefined,
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        var res = j && typeof j === 'object' ? j : {};
        res.status = r.status;
        if (typeof res.ok !== 'boolean') res.ok = r.ok;
        if (!res.ok && !res.motivo) res.motivo = 'erro';
        if (r.status === 401 && opcoes.comSessao !== false && !opcoes.token) T.sessaoAcabou();
        return res;
      });
    }).catch(function () {
      return { ok: false, motivo: navigator.onLine === false ? 'sem_internet' : 'erro', status: 0 };
    }).then(function (res) { if (relogio) clearTimeout(relogio); return res; });
  };

  // ---------- 2. A sessão ----------
  var SESSAO = 'toada-sessao';
  // A versão do texto do consentimento dos dados de saúde (o passo 3 do começo e o "Dar de novo" de V10). O texto
  // completo vem com a revisão jurídica; aí a versão muda aqui, num lugar só.
  T.VERSAO_SAUDE = 'saude-v1-rascunho';
  T.sessao = function () { var s = ler(SESSAO); return s && typeof s.token === 'string' ? s : null; };
  T.guardarSessao = function (r, email) {
    gravar(SESSAO, { token: r.token, email: email, faixa_etaria: r.faixa_etaria || null, estado: r.estado || null, desde: new Date().toISOString() });
  };
  T.esquecerSessao = function () { gravar(SESSAO, null); };
  // De 14 a 17: o responsável confirmou (V12 ficou sabendo pelo workflow 15). A conta abre neste aparelho também.
  // Fez 18 anos com a sessão aberta (o servidor recusou o convite com so_14_a_17): a sessão passa a ser de 18+ e abre.
  T.fezDezoito = function () { var s = T.sessao(); if (s) { s.faixa_etaria = '18+'; s.estado = 'ativa'; gravar(SESSAO, s); } };
  T.contaAbriu = function () { var s = T.sessao(); if (s && s.estado !== 'ativa') { s.estado = 'ativa'; gravar(SESSAO, s); } };
  // O porteiro recusou: o token não vale mais. Os dados da pessoa continuam no servidor; a fila continua aqui.
  T.sessaoAcabou = function () {
    T.esquecerSessao();
    if (document.documentElement.dataset.tela !== 'passo-15') location.replace(RAIZ + 'entrar.html?sessao=acabou');
  };

  // ---------- 3. A fila sem internet ----------
  var FILA = 'toada-fila';
  var subindo = false;
  T.fila = {
    // caminho: o webhook (sem o começo do endereço); corpo: o registro. Devolve o tamanho da fila.
    adicionar: function (caminho, corpo) {
      var s = T.sessao();
      if (!s || !s.email) return -1;   // sem sessão, não há dono: a tela guarda do jeito dela
      var f = ler(FILA) || [];
      f.push({ id: novoId(), dono: s.email, caminho: caminho, corpo: corpo, quando: new Date().toISOString() });
      gravar(FILA, f);
      T.fila.subir();
      return f.length;
    },
    // A conta saiu do aparelho (pediu a exclusão): os registros dela saem da fila, os de outra conta ficam.
    esquecerDe: function (dono) {
      if (!dono) return;
      var f = ler(FILA) || [], resto = f.filter(function (i) { return i.dono !== dono; });
      if (resto.length !== f.length) gravar(FILA, resto.length ? resto : null);
    },
    // Só os registros de quem está na sessão agora.
    tamanho: function () { var s = T.sessao(); return (ler(FILA) || []).filter(function (i) { return s && i.dono === s.email; }).length; },
    subir: function () {
      var s = T.sessao();
      if (subindo || !s || !s.email || navigator.onLine === false) return Promise.resolve();
      var item = (ler(FILA) || []).filter(function (i) { return i.dono === s.email; })[0];
      if (!item) return Promise.resolve();
      subindo = true;
      var corpo = {};
      for (var k in item.corpo) if (Object.prototype.hasOwnProperty.call(item.corpo, k)) corpo[k] = item.corpo[k];
      corpo.id_local = item.id;
      return T.chamar(item.caminho, corpo).then(function (r) {
        subindo = false;
        // Subiu, ou o servidor recusou o dado (400 ou 409, já gravado): sai da fila. Sem internet, sessão recusada,
        // servidor fora ou workflow desligado (404), aguardando o responsável (403): fica, e tenta de novo depois.
        var deVez = r.ok || r.status === 400 || r.status === 409;
        if (!deVez) return;
        gravar(FILA, (ler(FILA) || []).filter(function (i) { return i.id !== item.id; }));
        return T.fila.subir();
      });
    },
  };
  // A área do responsável (app/responsavel/) é outra conta: lá, nada do adolescente sobe (DEC-138).
  var NA_AREA = /\/responsavel\//.test(location.pathname);
  window.addEventListener('online', function () { if (!NA_AREA) T.fila.subir(); });

  function novoId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = new Uint8Array(16); crypto.getRandomValues(b);
    return Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  }

  // ---------- 4. O service worker ----------
  if ('serviceWorker' in navigator && location.protocol === 'https:' && RAIZ) {
    window.addEventListener('load', function () { navigator.serviceWorker.register(RAIZ + 'sw.js', { scope: RAIZ }).catch(function () {}); });
  }

  // ---------- Ajudas das telas ----------
  function mostrarErro(campo, texto) {
    var caixa = campo.closest('.campo');
    var erro = caixa.querySelector('.campo__erro');
    erro.querySelector('[data-texto]').textContent = texto;
    caixa.classList.add('campo--erro');
    campo.setAttribute('aria-invalid', 'true');
    campo.setAttribute('aria-describedby', (campo.dataset.ajuda ? campo.dataset.ajuda + ' ' : '') + erro.id);
  }
  function limparErro(campo) {
    var caixa = campo.closest('.campo');
    caixa.classList.remove('campo--erro');
    campo.removeAttribute('aria-invalid');
    if (campo.dataset.ajuda) campo.setAttribute('aria-describedby', campo.dataset.ajuda); else campo.removeAttribute('aria-describedby');
  }
  function ocupado(botao, sim, texto) {
    if (sim) {
      botao.dataset.texto = botao.dataset.texto || botao.querySelector('[data-rotulo]').textContent;
      botao.setAttribute('aria-busy', 'true'); botao.disabled = true;
      if (botao.querySelector('[data-girando]')) botao.querySelector('[data-girando]').hidden = false;
      botao.querySelector('[data-rotulo]').textContent = texto;
    } else {
      botao.removeAttribute('aria-busy'); botao.disabled = false;
      if (botao.querySelector('[data-girando]')) botao.querySelector('[data-girando]').hidden = true;
      if (botao.dataset.texto) botao.querySelector('[data-rotulo]').textContent = botao.dataset.texto;
    }
  }
  T.tela = { mostrarErro: mostrarErro, limparErro: limparErro, ocupado: ocupado };

  // Os textos de erro da entrada (voz.md, 6.5). Um por motivo do workflow 10.
  var TEXTOS = {
    sem_internet: 'Sem internet agora. Confira a conexão e tente de novo.',
    menos_de_14: 'O Toada é para quem tem 14 anos ou mais. Nada do que você escreveu foi guardado.',
    email_invalido: 'Confira o e-mail: falta o @ ou o ponto.',
    pedido_invalido: 'Confira o e-mail: falta o @ ou o ponto.',
    muitos_pedidos: 'Já mandamos muitos códigos para esse e-mail. Espere uma hora e peça outro.',
    bloqueado: 'Muitas tentativas. Espere 15 minutos para tentar de novo.',
    codigo_errado: 'Esse código não bate. Confira o último e-mail do Toada.',
    codigo_vencido: 'Esse código venceu (vale 10 minutos).',
    sem_conta: 'Não achamos uma conta com esse e-mail.',
    conta_excluindo: "Esta conta está sendo excluída. Para desfazer, use o 'Desfazer' do e-mail que confirmou o pedido (vale 7 dias).",
    nao_saiu: 'Não deu para mandar o código agora.',
    nao_entrou: 'Não deu para carregar agora.',
  };
  function textoDoMotivo(r, padrao) {
    if (r.motivo === 'muitos_pedidos_rede') {
      return (Number(r.espera_minutos) || 0) > 60
        ? 'Muitos pedidos de código saíram desta rede hoje. Tente de novo mais tarde ou de outra rede, como os dados do celular.'
        : 'Muitos pedidos de código saíram desta rede agora. Espere alguns minutos e tente de novo.';
    }
    return Object.prototype.hasOwnProperty.call(TEXTOS, r.motivo) ? TEXTOS[r.motivo] : TEXTOS[padrao];
  }

  // As respostas do começo ficam neste aparelho até a conta existir (entrada.md: "Até aqui, nada saiu do seu
  // aparelho"). As telas do Começo (PR 7) gravam aqui; a confirmação do código manda só o que o workflow 10 usa.
  var COMECO = 'toada-comeco';
  // Quem para no meio do Começo não deixa dado de saúde no aparelho para sempre: sem mexer por 7 dias, sai (o que já
  // espera para subir, depois de entrar, não sai por isso).
  var PRAZO_COMECO = 7 * 24 * 3600 * 1000;
  T.comeco = function () {
    var c = ler(COMECO);
    if (c && !c.pendente && c.atualizado && Date.now() - Date.parse(c.atualizado) > PRAZO_COMECO) { gravar(COMECO, null); return null; }
    return c || null;
  };
  T.guardarComeco = function (c) { c.atualizado = new Date().toISOString(); gravar(COMECO, c); };
  T.esquecerComeco = function () { gravar(COMECO, null); gravar(DO_COMECO, null, sessionStorage); };
  // A marca de quem chegou ao e-mail pelo passo 14 (o fim do Começo). Sem ela ("Já tenho conta"), as respostas que
  // estiverem no aparelho são de outra vez, ou de outra pessoa: não vão com o código e saem daqui depois de entrar.
  var DO_COMECO = 'toada-do-comeco';
  T.marcarFimDoComeco = function () { gravar(DO_COMECO, true, sessionStorage); };
  T.veioDoComeco = function () { return ler(DO_COMECO, sessionStorage) === true && !!T.comeco(); };
  var EMAIL = 'toada-email';

  // As respostas do Começo no formato do workflow 11 (POST /comeco, toada.salvar_perfil).
  T.dadosDoComeco = function (c) {
    var k = c.corpo || {}, sa = c.saude || {}, d = {};
    d.consentimento_saude = c.consentimento_saude;
    d.nome = c.nome;
    d.rotina_trabalho = c.rotina_trabalho;
    d.corpo = { sexo_calculo: k.sexo_calculo, altura_cm: k.altura_cm };
    if (k.peso_kg) d.corpo.peso_kg = k.peso_kg;
    d.objetivos = { objetivo: c.objetivo, modalidades: c.modalidades || [], local_treino: c.local_treino || null, dias_treino: c.dias_treino };
    if (c.ritmo_objetivo) d.objetivos.ritmo_objetivo = c.ritmo_objetivo;
    d.experiencias = (c.modalidades || []).map(function (m) {
      var e = (c.experiencias || {})[m] || {};
      var x = { modalidade: m, experiencia: e.experiencia };
      if (m === 'corrida' || m === 'bike') x.maior_treino_recente = e.maior_treino_recente;
      return x;
    });
    d.saude = {};
    ['dor_peito', 'tontura_desmaio', 'problema_coracao', 'pressao_sem_controle', 'medico_evitar', 'osso_articulacao',
      'outra_cronica', 'remedio_cronico', 'doenca_renal'].forEach(function (x) { d.saude[x] = sa[x] === true; });
    d.saude.gestacao = sa.gestacao || 'nao';
    if (sa.liberacao_medica) d.saude.liberacao_medica = sa.liberacao_medica;
    if (c.antes) ['diabetes_insulina', 'remedio_emagrecer', 'historico_ta'].forEach(function (x) { d.saude[x] = c.antes[x]; });
    return d;
  };
  // Manda o Começo ao workflow 11 uma vez, logo depois de entrar (de 18 anos em diante; de 14 a 17, quando o
  // responsável confirmar e a conta abrir, DEC-138). Sem rede ou com o servidor fora, as respostas ficam e vão na
  // próxima abertura. Recusadas de vez, saem do aparelho (o dado de saúde não fica esquecido aqui). Devolve sempre uma
  // promessa que não falha.
  T.subirComeco = function () {
    var c = T.comeco(), s = T.sessao();
    if (!c || !c.pendente || !s || s.estado === 'aguardando_responsavel' || (c.faixa_etaria !== '18+' && c.faixa_etaria !== '14-17')) return Promise.resolve();
    return T.chamar('comeco', { origem: 'comeco', dados: T.dadosDoComeco(c) }).then(function (r) {
      var tentarDepois = !r.ok && (r.motivo === 'sem_internet' || r.motivo === 'aguardando_responsavel' || r.status === 0 ||
        r.status >= 500 || r.status === 404 || r.status === 401);
      if (!tentarDepois) T.esquecerComeco();
    });
  };

  // De 14 a 17, enquanto a conta espera o responsável: a cada abertura, pergunta ao workflow 15 se ele já confirmou
  // (em outro aparelho, a qualquer hora). Confirmado: a conta abre e o começo guardado sobe (DEC-138).
  T.conferirResponsavel = function () {
    var s = T.sessao();
    if (!s || s.estado !== 'aguardando_responsavel') return Promise.resolve();
    return T.chamar('responsavel/estado', {}).then(function (r) {
      if (r.ok && r.estado === 'confirmado') { T.contaAbriu(); return T.subirComeco(); }
    });
  };

  // Para onde vai quem acabou de entrar. Conta nova de 14 a 17: o convite ao responsável (passo 17). O resto: o Hoje.
  T.depoisDeEntrar = function (r) {
    if (r.nova && r.faixa_etaria === '14-17') return 'responsavel.html';
    return 'hoje.html';
  };

  function aparelho() {
    var ua = navigator.userAgent || '';
    var ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);   // o iPad novo diz "Mac"
    var nome = ipad ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Navegador';
    return nome + (navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches) ? ' (app)' : '');
  }

  // ---------- 5a. Passo 15: o e-mail ----------
  function telaEmail() {
    var campo = document.getElementById('email');
    var botao = document.getElementById('mandar');
    var pedido = new URLSearchParams(location.search);
    if (pedido.get('sessao') === 'acabou') document.getElementById('sessao-acabou').hidden = false;
    // O Voltar: quem veio do Começo volta à proposta (passo 14); quem veio de "Já tenho conta", à abertura.
    if (T.veioDoComeco()) document.getElementById('voltar').setAttribute('href', 'comeco/' + (T.comeco().ultimo_passo || 'proposta.html'));
    var antes = ler(EMAIL, sessionStorage);
    if (antes) campo.value = antes;
    var conferir = function () { if (!botao.hasAttribute('aria-busy')) botao.disabled = campo.value.trim() === ''; };
    campo.addEventListener('input', function () { limparErro(campo); conferir(); });
    conferir();
    document.getElementById('form-email').addEventListener('submit', function (e) {
      e.preventDefault();
      if (botao.hasAttribute('aria-busy')) return;
      var email = campo.value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { mostrarErro(campo, TEXTOS.email_invalido); campo.focus(); return; }
      ocupado(botao, true, 'Mandando o código…');
      T.chamar('entrar/codigo', { email: email }, { comSessao: false }).then(function (r) {
        if (r.ok) { gravar(EMAIL, email, sessionStorage); location.href = 'codigo.html'; return; }
        ocupado(botao, false);
        mostrarErro(campo, textoDoMotivo(r, 'nao_saiu'));
      });
    });
  }

  // ---------- 5b. Passo 16: o código ----------
  function telaCodigo() {
    var email = ler(EMAIL, sessionStorage);
    if (!email) { location.replace('entrar.html'); return; }
    document.getElementById('para-quem').textContent = email;
    var campo = document.getElementById('codigo');
    var reenviar = document.getElementById('reenviar');
    var semConta = document.getElementById('sem-conta');
    var c = T.comeco();
    var doComeco = T.veioDoComeco();
    if (doComeco && c.faixa_etaria === '14-17') document.getElementById('teste-adolescente').hidden = false;
    // "Reenviar código" só depois de 30 s (voz.md, passo 16): o limite é de 5 códigos por hora.
    function esperar() {
      reenviar.disabled = true;
      setTimeout(function () { if (!reenviar.hasAttribute('aria-busy')) reenviar.disabled = false; }, 30000);
    }
    esperar();
    var aviso = document.getElementById('reenviado');
    var mandando = false;
    function confirmar(codigo) {
      if (mandando) return;
      mandando = true;
      campo.setAttribute('aria-busy', 'true');
      var dados = { email: email, codigo: codigo, aparelho: aparelho() };
      // As respostas do Começo vão só com quem acabou de passar por ele. O nome, só de 18 anos em diante: de 14 a 17,
      // ele sobe quando o responsável confirmar (entrada.md, DEC-126).
      var comeco = doComeco ? T.comeco() : null;
      if (comeco) {
        dados.data_nascimento = comeco.data_nascimento || '';
        if (comeco.faixa_etaria === '18+' && comeco.nome) dados.nome = comeco.nome;
      }
      T.chamar('entrar/confirmar', dados, { comSessao: false }).then(function (r) {
        mandando = false; campo.removeAttribute('aria-busy');
        if (r.ok && r.token) {
          T.guardarSessao(r, email);
          gravar(EMAIL, null, sessionStorage);
          // Respostas de outra vez não ficam no aparelho; as do Começo de agora ficam até o workflow 11 recebê-las.
          if (!doComeco) T.esquecerComeco();
          else { var cc = T.comeco(); cc.pendente = true; T.guardarComeco(cc); }
          T.subirComeco().then(function () { location.replace(T.depoisDeEntrar(r)); });
          return;
        }
        campo.value = '';
        if (r.motivo === 'menos_de_14') { T.esquecerComeco(); gravar(EMAIL, null, sessionStorage); }
        mostrarErro(campo, r.motivo === 'pedido_invalido' ? TEXTOS.codigo_errado : textoDoMotivo(r, 'nao_entrou'));
        semConta.hidden = r.motivo !== 'sem_conta';
        reenviar.hidden = r.motivo === 'sem_conta' || r.motivo === 'menos_de_14';
        campo.disabled = r.motivo === 'menos_de_14';
        reenviar.querySelector('[data-rotulo]').textContent = r.motivo === 'codigo_vencido' ? 'Mandar outro código' : 'Reenviar código';
        delete reenviar.dataset.texto;
        aviso.hidden = true;
        campo.focus();
      });
    }
    campo.addEventListener('input', function () {
      campo.value = campo.value.replace(/\D/g, '').slice(0, 6);   // colar "123 456" também vale
      limparErro(campo); semConta.hidden = true; reenviar.hidden = false; aviso.hidden = true;
      if (campo.value.length === 6) confirmar(campo.value);
    });
    reenviar.addEventListener('click', function () {
      ocupado(reenviar, true, 'Mandando o código…');
      T.chamar('entrar/codigo', { email: email }, { comSessao: false }).then(function (r) {
        ocupado(reenviar, false);
        if (r.ok) {
          limparErro(campo); semConta.hidden = true; campo.value = ''; aviso.hidden = false; esperar(); campo.focus();
          return;
        }
        mostrarErro(campo, textoDoMotivo(r, 'nao_saiu'));
      });
    });
  }

  var tela = document.documentElement.dataset.tela;
  if (tela === 'passo-15') telaEmail();
  if (tela === 'passo-16') telaCodigo();
  if (!NA_AREA) {
    T.fila.subir();
    // O passo 17 manda o convite agora, e V12 já pergunta o estado: as duas não perguntam de novo.
    if (tela !== 'passo-16' && tela !== 'passo-17' && tela !== 'V12') T.conferirResponsavel().then(function () { T.subirComeco(); });
    else if (tela !== 'passo-16') T.subirComeco();
  }
})();
