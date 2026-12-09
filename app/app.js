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
     subiu ou quando o servidor recusou o dado (400, 409, ou a resposta 200 com ok falso, como a da comida e da água do
     PR 22); o resto (sem rede, servidor fora, 403, 404) tenta depois. A tela que pôs um registro na fila pode tirá-lo
     de lá antes de subir (o "Desfazer").
  4. O service worker (sw.js): instalar na Tela de Início e abrir sem internet. Caminhos sempre relativos (DEC-103).
     Os avisos (Web Push, PR 26 da entrega 1; DEC-212 no toada-sistema): T.avisos liga e desliga a inscrição deste aparelho, com a
     chave pública VAPID que o workflow 52 devolve. Sair da conta desliga a inscrição deste aparelho.
  5. As telas da entrada: a abertura (passo 1, com ou sem o aceite, DEC-150), o e-mail (passo 15) e o código (passo 16),
     pelos webhooks do workflow 10 (DEC-126); o e-mail sem o pedido de acesso aceito ouve "Pedir para entrar".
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
    // opcoes.espera: quem espera mais (a foto da refeição, que a IA olha: até 60 s).
    var relogio = ctl ? setTimeout(function () { ctl.abort(); }, opcoes.espera || ESPERA_MS) : null;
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
  // v2: o texto diz Anthropic no lugar da OpenAI (DEC-186 do toada-sistema).
  T.VERSAO_SAUDE = 'saude-v2-rascunho';
  // A versão do texto da IA fora do Brasil (o passo 3b e o "Autorizar" de V10; DEC-167, DEC-179), uma por faixa, porque
  // o texto de 14 a 17 diz também que o responsável autoriza.
  // v2: o texto diz Anthropic (DEC-186 do toada-sistema).
  T.VERSAO_IA = 'ia-fora-v2-rascunho';
  T.VERSAO_IA_14 = 'ia-fora-14-v2-rascunho';
  // A versão do texto das fotos das refeições à IA (o pedido antes da primeira foto, em C2; DEC-072, DEC-190).
  T.VERSAO_FOTOS = 'fotos-v1-rascunho';
  T.sessao = function () { var s = ler(SESSAO); return s && typeof s.token === 'string' ? s : null; };
  T.guardarSessao = function (r, email) {
    gravar(SESSAO, { token: r.token, email: email, faixa_etaria: r.faixa_etaria || null, estado: r.estado || null, desde: new Date().toISOString() });
  };
  // A sessão sai do aparelho (Sair, ou o porteiro recusou): o tempo de uso dela sai junto.
  T.esquecerSessao = function () { gravar(SESSAO, null); gravar('toada-tempo', null); desinscreverAqui(); };
  // De 14 a 17: o responsável confirmou (V12 ficou sabendo pelo workflow 15). A conta abre neste aparelho também.
  // Fez 18 anos com a sessão aberta (o servidor recusou o convite com so_14_a_17): a sessão passa a ser de 18+ e abre.
  T.fezDezoito = function () { var s = T.sessao(); if (s) { s.faixa_etaria = '18+'; s.estado = 'ativa'; gravar(SESSAO, s); } };
  // O workflow 15 disse que não há vínculo confirmado (o responsável encerrou): a conta volta a esperar um responsável.
  T.contaEspera = function () { var s = T.sessao(); if (s && s.estado !== 'aguardando_responsavel') { s.estado = 'aguardando_responsavel'; gravar(SESSAO, s); } };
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
    // caminho: o webhook (sem o começo do endereço); corpo: o registro; id: o id_local que a tela já mandou (o mesmo
    // pedido que não chegou). Devolve o tamanho da fila.
    adicionar: function (caminho, corpo, id) {
      var s = T.sessao();
      if (!s || !s.email) return -1;   // sem sessão, não há dono: a tela guarda do jeito dela
      var f = ler(FILA) || [];
      f.push({ id: id || novoId(), dono: s.email, caminho: caminho, corpo: corpo, quando: new Date().toISOString() });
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
    // O "Desfazer" de um registro que ainda não subiu: sai da fila. Devolve se ainda estava lá.
    tirar: function (id) {
      var f = ler(FILA) || [], resto = f.filter(function (i) { return i.id !== id; });
      if (resto.length !== f.length) gravar(FILA, resto.length ? resto : null);
      return resto.length !== f.length;
    },
    // Se o registro ainda espera na fila (não subiu nem foi tirado).
    tem: function (id) { return (ler(FILA) || []).some(function (i) { return i.id === id; }); },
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
        // Subiu, ou o servidor recusou o dado (400 ou 409, já gravado; ou 200 com ok falso, a recusa do banco): sai da
        // fila. Sem internet, sessão recusada, servidor fora ou workflow desligado (404), aguardando o responsável
        // (403): fica, e tenta de novo depois.
        var deVez = r.ok || r.status === 400 || r.status === 409 || (r.status === 200 && r.ok === false);
        if (!deVez) return;
        gravar(FILA, (ler(FILA) || []).filter(function (i) { return i.id !== item.id; }));
        return T.fila.subir();
      });
    },
  };
  // A área do responsável (app/responsavel/) é outra conta: lá, nada do adolescente sobe (DEC-138).
  // Na área do responsável e na do administrador, nada da conta do app neste aparelho (a fila, o tempo de uso) roda.
  var NA_AREA = /\/(responsavel|admin)\//.test(location.pathname);
  window.addEventListener('online', function () { if (!NA_AREA) T.fila.subir(); });

  T.novoId = function () { return novoId(); };
  function novoId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = new Uint8Array(16); crypto.getRandomValues(b);
    return Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  }

  // ---------- 4. O service worker ----------
  if ('serviceWorker' in navigator && location.protocol === 'https:' && RAIZ) {
    window.addEventListener('load', function () { navigator.serviceWorker.register(RAIZ + 'sw.js', { scope: RAIZ }).catch(function () {}); });
  }

  // ---------- 4b. Os avisos (Web Push; DEC-212 no toada-sistema) ----------
  // A versão do texto do consentimento dos avisos (o "Ligar os avisos" de V8 e, depois, o "Sim" do Hoje).
  T.VERSAO_AVISOS = 'avisos-v1';
  function b64(s) {
    var t = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (t.length % 4) t += '=';
    var bin = atob(t), out = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out;
  }
  function registro() { return navigator.serviceWorker.getRegistration(RAIZ).then(function (r) { return r || navigator.serviceWorker.register(RAIZ + 'sw.js', { scope: RAIZ }); }); }
  function desinscreverAqui() {
    try {
      if (!('serviceWorker' in navigator) || !RAIZ) return;
      navigator.serviceWorker.getRegistration(RAIZ).then(function (r) { return r && r.pushManager && r.pushManager.getSubscription(); })
        .then(function (s) { if (s) s.unsubscribe(); }).catch(function () {});
    } catch (e) { /* sem service worker: nada a desligar */ }
  }
  T.avisos = {
    // O aparelho recebe avisos? No iPhone e no iPad, só com o Toada na Tela de Início (iOS e iPadOS 16.4 ou mais novo).
    suporta: function () { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext === true; },
    instalado: function () { return navigator.standalone === true || !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches); },
    apple: function () { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); },
    permissao: function () { return 'Notification' in window ? Notification.permission : 'default'; },
    // A inscrição deste aparelho (ou null).
    atual: function () {
      if (!T.avisos.suporta()) return Promise.resolve(null);
      return navigator.serviceWorker.getRegistration(RAIZ).then(function (r) { return r && r.pushManager ? r.pushManager.getSubscription() : null; }).catch(function () { return null; });
    },
    // Ligar: a permissão do aparelho (chamada direto do toque, como o iPhone pede), a inscrição com a chave do servidor e
    // o workflow 52 (que dá o consentimento avisos e manda o "Avisos ligados"). Devolve { ok, motivo, estado }.
    ligar: function (publica) {
      if (!T.avisos.suporta()) return Promise.resolve({ ok: false, motivo: 'sem_suporte' });
      if (!/^[A-Za-z0-9_-]{87}$/.test(String(publica || ''))) return Promise.resolve({ ok: false, motivo: 'sem_chave' });
      var pedido;
      try { pedido = Notification.requestPermission(); } catch (e) { pedido = null; }
      return Promise.resolve(pedido).then(function (p) {
        p = p || Notification.permission;
        if (p !== 'granted') return { ok: false, motivo: p === 'denied' ? 'negado' : 'sem_resposta' };
        var chave = b64(publica);
        return registro().then(function (reg) {
          return reg.pushManager.getSubscription().then(function (s) {
            // Inscrito com outra chave (a do servidor mudou): desliga e liga de novo.
            var mesma = s && s.options && s.options.applicationServerKey && new Uint8Array(s.options.applicationServerKey).join() === chave.join();
            if (s && !mesma) return s.unsubscribe().then(function () { return null; });
            return s;
          }).then(function (s) { return s || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chave }); });
        }).then(function (s) {
          var j = s.toJSON(), k = j.keys || {};
          return T.chamar('avisos/inscricao', { endpoint: j.endpoint, p256dh: k.p256dh, auth: k.auth, versao: T.VERSAO_AVISOS }).then(function (r) {
            // Recusado no servidor: a inscrição não fica no aparelho.
            if (!r.ok && r.motivo !== 'sem_internet' && r.motivo !== 'erro') s.unsubscribe().catch(function () {});
            return r;
          });
        }).catch(function () { return { ok: false, motivo: 'erro' }; });
      });
    },
    // Desligar neste aparelho: o servidor apaga a inscrição, e o aparelho a desfaz.
    desligar: function () {
      return T.avisos.atual().then(function (s) {
        if (!s) return T.chamar('avisos', {});
        return T.chamar('avisos/inscricao/apagar', { endpoint: s.endpoint }).then(function (r) {
          if (r.ok) return s.unsubscribe().catch(function () {}).then(function () { return r; });
          return r;
        });
      });
    },
  };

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
      if (botao.querySelector('[data-girando]')) botao.querySelector('[data-girando]').removeAttribute('hidden');  // no SVG, .hidden não existe: o atributo
      botao.querySelector('[data-rotulo]').textContent = texto;
    } else {
      botao.removeAttribute('aria-busy'); botao.disabled = false;
      if (botao.querySelector('[data-girando]')) botao.querySelector('[data-girando]').setAttribute('hidden', '');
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
    // O código de conta nova só vai a um e-mail com o pedido de acesso aceito (DEC-150, acesso.md).
    sem_acesso: 'Este e-mail ainda não tem acesso ao Toada. Peça para entrar pelo site.',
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
    // O passo 3b: só quando a caixa foi marcada; o "Agora não" não manda nada (DEC-167, DEC-179).
    if (c.ia_fora && c.ia_fora.versao) d.consentimento_ia_fora_do_brasil = { versao: c.ia_fora.versao };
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

  // O Início. Enquanto o Hoje não existe (PR 20), é a tela "Sua conta foi criada" (DEC-164 do toada-sistema):
  // nenhum caminho do app leva a uma página que não está publicada.
  T.INICIO = RAIZ + 'pronta.html';
  // Para onde vai quem acabou de entrar. Conta nova de 14 a 17: o convite ao responsável (passo 17). O resto: o Início.
  T.depoisDeEntrar = function (r) {
    if (r.nova && r.faixa_etaria === '14-17') return 'responsavel.html';
    return T.INICIO;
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
    var pedirEntrar = document.getElementById('pedir-entrar');
    campo.addEventListener('input', function () { limparErro(campo); pedirEntrar.hidden = true; conferir(); });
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
        pedirEntrar.hidden = r.motivo !== 'sem_acesso';
      });
    });
  }

  // ---------- 5c. Passo 1: a abertura (DEC-150, DEC-151) ----------
  // Pelo e-mail de aceite (o link termina em #aceito), a ação principal é "Começar"; quem abre o app direto vê "Pedir
  // para entrar" (o pedido no site), com "Já fui aceito" e "Já tenho conta". A marca vale só nesta aba (sessionStorage):
  // voltar ao passo 1 depois de começar continua mostrando "Começar". Quem decide é o servidor, no passo 15.
  function telaAbertura() {
    var ACEITO = 'toada-aceito';
    if (location.hash === '#aceito') { gravar(ACEITO, true, sessionStorage); history.replaceState(null, '', location.pathname + location.search); }
    var aceito = ler(ACEITO, sessionStorage) === true;
    document.getElementById('acoes-pedir').hidden = aceito;
    document.getElementById('acoes-aceito').hidden = !aceito;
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
        if (r.motivo === 'conta_excluindo' && r.reenvio) { contaExcluindo(r); return; }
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
    // A conta está sendo excluída (DEC-141, DEC-142): o código certo dá um vale para mandar o e-mail do Desfazer de
    // novo, a quem pediu (a pessoa ou o responsável), e, quando foi o responsável, uma sessão só para baixar os dados
    // nos 7 dias (DEC-140). Nada fica guardado no aparelho: o vale e a sessão valem só nesta tela.
    function contaExcluindo(r) {
      var doResp = r.para === 'responsavel';
      document.getElementById('excluindo-texto').textContent = doResp
        ? 'Esta conta está sendo excluída a pedido do seu responsável. O Desfazer está no e-mail dele; se ele não achar, mande de novo. Até lá, você pode baixar os seus dados.'
        : 'Esta conta está sendo excluída. O Desfazer está no e-mail que confirmou o pedido; se não achar, mande de novo.';
      document.getElementById('excluindo-mandado').hidden = true; document.getElementById('excluindo-erro').hidden = true;
      document.getElementById('baixar-excluindo').hidden = !r.token;
      document.getElementById('excluindo').hidden = false;
      campo.disabled = true; reenviar.hidden = true; aviso.hidden = true; limparErro(campo);
      document.getElementById('conta-nova').hidden = true; document.getElementById('teste-adolescente').hidden = true;
      var vale = r.reenvio, token = r.token || null, mandar = document.getElementById('mandar-de-novo');
      mandar.hidden = false; mandar.focus();
      mandar.onclick = function () {
        if (mandar.hasAttribute('aria-busy') || !vale) return;
        ocupado(mandar, true, 'Mandando o e-mail…');
        T.chamar('conta/reenviar', { reenvio: vale }, { comSessao: false }).then(function (x) {
          ocupado(mandar, false);
          if (x.ok) {
            vale = null; mandar.hidden = true; document.getElementById('excluindo-erro').hidden = true;
            var m = document.getElementById('excluindo-mandado');
            m.textContent = (x.para === 'responsavel' ? 'Mandamos de novo ao seu responsável, em ' : 'Mandamos de novo para ') + (x.email || 'o e-mail de quem pediu')
              + '. Só o link desse e-mail vale agora.';
            m.hidden = false; return;
          }
          var e = document.getElementById('excluindo-erro');
          // O vale é de uso único: fora o "sem internet" (o pedido nem saiu), ele já não serve, e o botão sai.
          if (x.motivo !== 'sem_internet') { vale = null; mandar.hidden = true; }
          e.textContent = x.motivo === 'vale_invalido' ? 'Esse pedido venceu (vale 10 minutos). Peça outro código para entrar e tente de novo.'
            : x.motivo === 'sem_internet' ? TEXTOS.sem_internet : 'Não deu para mandar agora. O e-mail anterior continua valendo. Para tentar de novo, peça outro código.';
          e.hidden = false;
        });
      };
      var baixar = document.getElementById('baixar-excluindo');
      baixar.onclick = function () {
        if (baixar.hasAttribute('aria-busy') || !token) return;
        ocupado(baixar, true, 'Juntando seus dados');
        T.chamar('meus-dados', {}, { token: token }).then(function (x) {
          ocupado(baixar, false);
          if (!x.ok || !x.dados) { var e = document.getElementById('excluindo-erro'); e.textContent = x.motivo === 'sem_internet' ? TEXTOS.sem_internet : 'Não deu para juntar os dados agora. Tente de novo.'; e.hidden = false; return; }
          var arquivo = new Blob([JSON.stringify(x.dados, null, 2)], { type: 'application/json' });
          var a = document.createElement('a'); a.href = URL.createObjectURL(arquivo);
          a.download = 'toada-meus-dados-' + new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()) + '.json';
          document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
        });
      };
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

  // ---------- 6. O tempo de uso, de 14 a 17 (DEC-140, DEC-142) ----------
  // Só o total de minutos de cada dia em que o app ficou na frente, nada do que foi feito. Fica neste aparelho por 7
  // dias e sobe para o responsável ver em R4. Quando passa do limite diário que ele pôs, o app avisa uma vez por dia
  // que o tempo combinado acabou, e não fecha nada (Q-196).
  var TEMPO = 'toada-tempo';
  var hojeSP = function () { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()); };
  T.tempo = {
    ativo: function () { var s = T.sessao(); return !NA_AREA && !!s && s.faixa_etaria === '14-17' && s.estado === 'ativa'; },
    ler: function () {
      var s = T.sessao(), t = ler(TEMPO);
      if (!s || !t || t.dono !== s.email || typeof t.dias !== 'object' || !t.dias) t = { dono: s ? s.email : null, dias: {}, limite: null, avisado: null };
      // Um código aleatório deste aparelho, só para o servidor somar os aparelhos do mesmo dia (DEC-145).
      if (t.dono && !/^[a-z0-9]{8,32}$/.test(t.aparelho || '')) {
        var b = new Uint8Array(8); crypto.getRandomValues(b);
        t.aparelho = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
        gravar(TEMPO, t);
      }
      return t;
    },
    somar: function (segundos) {
      // Os 7 dias contam de hoje em Brasília (hoje e os 6 de antes), como no servidor.
      var t = T.tempo.ler(), hoje = hojeSP(), d0 = new Date(hoje + 'T12:00:00Z');
      d0.setUTCDate(d0.getUTCDate() - 6); var limite7 = d0.toISOString().slice(0, 10);
      t.dias[hoje] = (Number(t.dias[hoje]) || 0) + segundos;
      Object.keys(t.dias).forEach(function (d) { if (d < limite7) delete t.dias[d]; });
      gravar(TEMPO, t);
      return t;
    },
    // A conta saiu do aparelho (pediu a exclusão): o tempo dela sai junto.
    esquecer: function () { gravar(TEMPO, null); },
    guardarLimite: function (n) { var t = T.tempo.ler(); if (!t.dono) return; t.limite = n; gravar(TEMPO, t); },
    // Os minutos de hoje: os deste aparelho mais os dos outros, que o servidor contou na última subida (DEC-145).
    minutosHoje: function () {
      var t = T.tempo.ler(), hoje = hojeSP();
      return Math.floor((Number(t.dias[hoje]) || 0) / 60) + (t.outrosDia === hoje ? Number(t.outros) || 0 : 0);
    },
    subir: function () {
      if (!T.tempo.ativo()) return Promise.resolve();
      var t = T.tempo.ler(), dias = Object.keys(t.dias).sort().slice(-7).map(function (d) { return { dia: d, minutos: Math.min(1440, Math.floor(t.dias[d] / 60)) }; });
      if (!dias.length) return Promise.resolve();
      return T.chamar('responsavel/tempo', { aparelho: t.aparelho, dias: dias }).then(function (r) {
        // Sem vínculo confirmado, o servidor não grava: a conta volta a esperar um responsável e o app para de contar.
        if (r.ok && r.vinculo === false) { T.tempo.esquecer(); T.contaEspera(); return; }
        if (!r.ok || !Object.prototype.hasOwnProperty.call(r, 'limite_minutos_dia')) return;
        var t2 = T.tempo.ler(); t2.limite = Number(r.limite_minutos_dia) || null;
        t2.outros = Number(r.outros_hoje) || 0; t2.outrosDia = hojeSP(); gravar(TEMPO, t2); T.tempo.conferir();
      });
    },
    // Passou do limite: o recado, uma vez por dia, em qualquer tela. "Entendi" só fecha o recado.
    conferir: function () {
      var t = T.tempo.ler(), hoje = hojeSP();
      if (!t.limite || t.avisado === hoje || T.tempo.minutosHoje() < t.limite) return;
      var tela = document.querySelector('main.tela');
      if (!tela || document.getElementById('recado-tempo')) return;
      t.avisado = hoje; gravar(TEMPO, t);
      var r = document.createElement('div'); r.className = 'recado recado--fixo'; r.id = 'recado-tempo'; r.setAttribute('role', 'status');
      var tx = document.createElement('span'); tx.textContent = 'O tempo combinado com o seu responsável acabou por hoje. O app continua aberto.';
      var b = document.createElement('button'); b.type = 'button'; b.className = 'botao botao--texto'; b.textContent = 'Entendi';
      b.addEventListener('click', function () { r.remove(); });
      r.appendChild(tx); r.appendChild(b); tela.appendChild(r);
    },
  };
  if (T.tempo.ativo()) {
    // A última subida fica guardada com o tempo: trocar de tela não manda de novo antes dos 5 minutos.
    var marca = Date.now();
    var subiuAgora = function () { var t = T.tempo.ler(); if (!t.dono) return; t.subiu = Date.now(); gravar(TEMPO, t); };
    var contar = function () {
      var agora = Date.now(), passou = Math.min(30, Math.max(0, (agora - marca) / 1000));
      marca = agora;
      if (!T.tempo.ativo()) return;
      if (document.visibilityState === 'visible') { T.tempo.somar(passou); T.tempo.conferir(); }
      if (agora - (Number(T.tempo.ler().subiu) || 0) > 5 * 60000) { subiuAgora(); T.tempo.subir(); }
    };
    setInterval(contar, 15000);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') { contar(); if (T.tempo.ativo()) { subiuAgora(); T.tempo.subir(); } } else { marca = Date.now(); }
    });
    T.tempo.conferir();
  }

  var tela = document.documentElement.dataset.tela;
  if (tela === 'passo-1') telaAbertura();
  if (tela === 'passo-15') telaEmail();
  if (tela === 'passo-16') telaCodigo();
  if (tela === 'pronta') {
    var sp = T.sessao();
    if (!sp) { T.sessaoAcabou(); return; }
    // De 14 a 17, enquanto o responsável não confirma, a tela diz o que falta (e some quando ele confirma).
    var espera = function () { var s1 = T.sessao(); document.getElementById('bloco-espera').hidden = !s1 || s1.estado !== 'aguardando_responsavel'; };
    espera(); T.conferirResponsavel().then(espera);
  }
  if (!NA_AREA) {
    T.fila.subir();
    // O passo 17 manda o convite agora, e V12 já pergunta o estado: as duas não perguntam de novo.
    if (tela !== 'passo-16' && tela !== 'passo-17' && tela !== 'V12') T.conferirResponsavel().then(function () { T.subirComeco(); });
    else if (tela !== 'passo-16') T.subirComeco();
  }
})();
