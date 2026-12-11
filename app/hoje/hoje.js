/*
  Hoje (H), o Início, e a conversa com a Dani (P): as telas reais (PR 20; DEC-211 no toada-sistema).
  - O Hoje fala só com o workflow 23 (POST /hoje: o estado, o primeiro nome, o que espera a pessoa, as metas, o que ela
    comeu e bebeu hoje, a proposta e a porta da Dani; DEC-216 no toada-sistema). O "+ água" é o do 33 (POST /agua, o
    recipiente da pessoa), com o id_local e a fila sem internet, como em C7. O alerta de segurança sai pelo 11 (POST
    /perfil/alerta), como em V6; o "Entendi" da energia baixa (ia.md, 9.6) tira o aviso do Hoje pelo 23 (POST
    /hoje/entendi), e o alerta continua valendo até sair.
  - A conversa fala com o 20: POST /conversa/historico (as mensagens, a proposta que espera e a porta) e POST /conversa
    ({ texto, tela, id_local }). O id_local nasce aqui, um por mensagem; o "Tentar de novo" manda a mesma mensagem com o
    mesmo id_local, para o servidor não gravar duas vezes (plano da Fase 3, seção 6, item 6). Se o 20 devolver a resposta
    já gravada, ela aparece como qualquer resposta.
  - A proposta da Dani (no Hoje e na conversa): "Aplicar" e "Agora não" pelo 22 (POST /proposta { id, aplicar }). Depois
    de aplicar, o "Desfazer" volta a meta de antes pelo 34 (POST /metas/mudar), como "Mudar meta".
  - Quem decide o que aparece é o servidor: de 14 a 17, na gestação e com transtorno alimentar, as calorias não chegam, e
    a tela não mostra o lugar delas. Nada do que vem do servidor vai para o HTML como código: só textContent.
  - A mensagem que não saiu (sem rede, servidor fora) fica só nesta aba (sessionStorage) até o "Tentar de novo"; nada da
    conversa vai para log, console ou endereço da página.
*/
(function () {
  var T = window.Toada;
  var tela = document.documentElement.dataset.tela;
  var $ = function (id) { return document.getElementById(id); };
  var ICONES = new URL('../../assets/icones/phosphor.svg', document.currentScript.src).href;
  var hojeIso = function () { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()); };
  var HOJE = hojeIso();
  document.documentElement.dataset.hoje = HOJE;
  if ($('hoje')) $('hoje').setAttribute('data-data', HOJE);

  if (!T.sessao()) { T.sessaoAcabou(); return; }

  // ---------- Números e pedaços de tela ----------
  var fmt = function (min, max) { return function (n) { return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max }).format(Number(n)); }; };
  var inteiro = function (n) { return fmt(0, 0)(Math.round(Number(n))); };
  var tem = function (v) { return v !== null && v !== undefined && v !== '' && !isNaN(Number(v)); };
  var litros = function (l) { return fmt(1, 1)(l); };
  var aguaTexto = function (ml) { return Number(ml) < 1000 ? inteiro(ml) + ' ml' : fmt(1, 1)(Number(ml) / 1000) + ' L'; };
  function icone(nome, classe) {
    var NS = 'http://www.w3.org/2000/svg';
    var s = document.createElementNS(NS, 'svg'); s.setAttribute('class', 'icone' + (classe ? ' ' + classe : '')); s.setAttribute('aria-hidden', 'true');
    var u = document.createElementNS(NS, 'use'); u.setAttribute('href', ICONES + '#' + nome);
    s.appendChild(u); return s;
  }
  function el(tag, classe, texto) { var e = document.createElement(tag); if (classe) e.className = classe; if (texto !== undefined) e.textContent = texto; return e; }
  function num(texto) { return el('span', 'num', texto); }
  function avisar(id, texto) { var a = $(id); if (!a) return; a.querySelector('[data-texto]').textContent = texto || ''; a.hidden = !texto; }
  var falhaDeRede = function (r) { return r.motivo === 'sem_internet' || r.status === 0; };
  var ERROS = {
    sem_internet: 'Sem internet agora. O que você registrou fica guardado aqui e sobe quando a conexão voltar.',
    sem_internet_acao: 'Sem internet agora. Confira a conexão e tente de novo.',
    erro: 'Tente de novo em alguns minutos.',
    fazer: 'Não deu para fazer isso agora. Tente de novo.',
    desfazer: 'Não deu para desfazer agora. Tente de novo.',
  };

  // ---------- A proposta da Dani (voz.md 6.8: "A Dani sugere", "Aplicar" e "Agora não") ----------
  var METAS = {
    calorias: { nome: 'calorias', titulo: 'Calorias', valor: function (v) { return inteiro(v); }, un: 'kcal' },
    proteina: { nome: 'proteína', titulo: 'Proteína', valor: function (v) { return inteiro(v); }, un: 'g' },
    agua: { nome: 'água', titulo: 'Água', valor: function (v) { return litros(v); }, un: 'L' },
  };
  // p: { id, meta, direcao, antes, depois, porque }. depois(r, p): o que a tela faz com a resposta do 22.
  function blocoProposta(p, depois) {
    var m = METAS[p.meta]; if (!m || !p.id) return null;
    var b = el('div', 'bloco proposta');
    var rot = el('span', 'rotulo'); rot.appendChild(icone('i-sparkle', 'icone--pequeno')); rot.appendChild(document.createTextNode('A Dani sugere')); b.appendChild(rot);
    var tx = el('p', 'proposta__texto');
    tx.appendChild(document.createTextNode((p.direcao === 'descer' ? 'Baixar' : 'Subir') + ' a meta de ' + m.nome + ' de '));
    tx.appendChild(num(m.valor(p.antes))); tx.appendChild(document.createTextNode(' para '));
    tx.appendChild(num(m.valor(p.depois))); tx.appendChild(document.createTextNode('\u00a0' + m.un + '?'));
    b.appendChild(tx);
    if (p.porque) b.appendChild(el('p', 'proposta__porque', 'Por quê: ' + p.porque));
    var erro = el('p', 'texto-2'); erro.setAttribute('role', 'alert'); erro.hidden = true;
    var acoes = el('div', 'acoes');
    var nao = el('button', 'botao botao--texto'); nao.type = 'button';
    var sim = el('button', 'botao botao--suave'); sim.type = 'button';
    [[nao, 'Agora não'], [sim, 'Aplicar']].forEach(function (x) {
      var g = icone('i-circle-notch'); g.setAttribute('data-girando', ''); g.setAttribute('hidden', ''); x[0].appendChild(g);
      var s = el('span', null, x[1]); s.setAttribute('data-rotulo', ''); x[0].appendChild(s);
    });
    function responder(aplicar, botao) {
      if (sim.hasAttribute('aria-busy') || nao.hasAttribute('aria-busy')) return;
      T.tela.ocupado(botao, true, aplicar ? 'Aplicando' : 'Salvando'); erro.hidden = true;
      T.chamar('proposta', { id: p.id, aplicar: aplicar }).then(function (r) {
        T.tela.ocupado(botao, false);
        // Feito, ou a proposta não vale mais (expirou, a meta mudou, já respondida): a tela recarrega e ela sai.
        if (r.ok || (r.status === 200 && r.motivo && r.motivo !== 'erro')) { depois(r, p, aplicar); return; }
        erro.textContent = falhaDeRede(r) ? ERROS.sem_internet_acao : ERROS.fazer; erro.hidden = false;
      });
    }
    nao.addEventListener('click', function () { responder(false, nao); });
    sim.addEventListener('click', function () { responder(true, sim); });
    acoes.appendChild(nao); acoes.appendChild(sim); b.appendChild(acoes); b.appendChild(erro);
    return b;
  }
  // O recado depois de aplicar ("Água: 2,7 L."), com o "Desfazer" que volta a meta de antes (por 10 s, voz.md 6.4).
  var relogioRecado = null;
  function recado(texto, desfazer) {
    var r = $('recado'), b = $('desfazer'); if (!r) return;
    r.querySelector('[data-texto]').textContent = texto;
    b.hidden = !desfazer; b.disabled = false;
    b.onclick = desfazer ? function () { b.disabled = true; clearTimeout(relogioRecado); desfazer(); } : null;
    r.hidden = false;
    clearTimeout(relogioRecado);
    relogioRecado = setTimeout(function () { r.hidden = true; }, 10000);
  }
  var tirarRecado = function () { clearTimeout(relogioRecado); if ($('recado')) $('recado').hidden = true; };
  function textoAplicada(p) { var m = METAS[p.meta]; return m.titulo + ': ' + m.valor(p.depois) + ' ' + m.un + '.'; }
  function desfazerProposta(p, depois) {
    T.chamar('metas/mudar', { meta: p.meta, valor: Number(p.antes) }).then(function (r) {
      if (r.ok) { tirarRecado(); depois(); return; }
      recado(falhaDeRede(r) ? ERROS.sem_internet_acao : ERROS.desfazer, function () { desfazerProposta(p, depois); });
    });
  }

  // =====================================================================================================
  // Hoje (H)
  // =====================================================================================================
  if (tela === 'H') {
    var atual = null;   // o último { hoje, comida } que chegou
    var T192 = ['tel:192', 'Ligar para o 192'], T188 = ['tel:188', 'Ligar para o 188'];
    // Os títulos e os botões dos alertas (os mesmos de V6, voz.md seção 7 e ia.md seção 9); o texto é o que o servidor
    // manda (toada.texto_fixo, da faixa). Com um alerta aberto, a ação principal é a mais segura: o primeiro telefone
    // do alerta (188 no sofrimento e no transtorno alimentar, 192 nos outros); sem telefone (energia baixa), não há
    // ação principal, e "Registrar refeição" nunca é a principal. Vermelho só para dor no peito e rabdomiólise
    // (DEC-045). pausa: 'tudo' (7.5: o resto do app pausa, sem metas nem atalhos) ou 'calorias' (7.4: as calorias e o
    // total do dia somem). O transtorno alimentar (7.4) vem sem título, como fala da Dani, com "Continuar conversando".
    var ALERTAS = {
      dor_peito: { titulo: 'Pare o treino agora', tel: [T192], botao: 'Já passei por um médico', risco: true },
      rabdomiolise: { titulo: 'Pare o treino e procure atendimento hoje', tel: [T192], botao: 'Já tive atendimento', risco: true },
      sofrimento: { titulo: 'Você não precisa passar por isso só', tel: [T188, T192], botao: 'Já tive atendimento', pausa: 'tudo' },
      transtorno_alimentar: { dani: true, tel: [T188], botao: 'Já tive atendimento', pausa: 'calorias' },
      exame_critico: { titulo: 'Procure um médico agora', tel: [T192], botao: 'Já tive atendimento' },
      energia_baixa: { titulo: 'Energia baixa', botao: 'Já falei com um profissional', entendi: true },
    };
    var ALERTA_OUTRO = { titulo: 'Alerta de segurança', botao: 'Já tive atendimento' };

    function estado(qual, texto) {
      $('carregando').hidden = qual !== 'carregando';
      $('falhou').hidden = qual !== 'falhou';
      if (qual === 'falhou') $('falhou').querySelector('[data-texto]').textContent = texto || ERROS.erro;
    }
    // A ação principal: uma só (DEC-048). qual: 'esperando', 'registrar', 'ligar', 'tentar' ou nada.
    function acao(qual, tel) {
      ['esperando', 'registrar', 'ligar', 'tentar'].forEach(function (id) { $(id).hidden = id !== qual; });
      if (qual === 'ligar') { $('ligar').href = tel[0]; $('ligar').textContent = tel[1]; }
      $('acao').hidden = !qual;
    }
    function mostrarFila() {
      var n = T.fila.tamanho();
      avisar('fila', n ? (n === 1 ? '1 registro espera a conexão. Ele sobe sozinho quando a internet voltar.' : n + ' registros esperam a conexão. Eles sobem sozinhos quando a internet voltar.') : '');
    }

    // ---------- O que espera a pessoa: uma coisa por vez ----------
    function aviso(classe, nomeIcone, titulo, texto) {
      var av = el('div', 'aviso ' + classe); av.setAttribute('role', classe === 'aviso--risco' ? 'alert' : 'status');
      av.appendChild(icone(nomeIcone));
      var c = el('div', 'aviso__corpo'); c.appendChild(el('p', 'aviso__titulo', titulo));
      if (texto) c.appendChild(el('p', null, texto));
      av.appendChild(c); return { av: av, corpo: c };
    }
    // A fala da Dani, sem título (a 7.4): o mesmo desenho da mensagem do dia.
    function falaDani(texto) {
      var d = el('div', 'dani dani--titulo'); d.setAttribute('role', 'status');
      var m = el('span', 'dani__marca'); m.appendChild(icone('i-sparkle', 'icone--pequeno')); d.appendChild(m);
      var c = el('div', 'dani__corpo'); c.appendChild(el('span', 'dani__nome', 'Dani')); c.appendChild(el('p', 'dani__fala', texto));
      d.appendChild(c); return { av: d, corpo: c };
    }
    function avisoAlerta(a) {
      var tx = ALERTAS[a.motivo] || ALERTA_OUTRO;
      var principal = (tx.tel || [])[0] || null;
      var x = tx.dani ? falaDani(a.texto || '') : aviso(tx.risco ? 'aviso--risco' : 'aviso--atencao', tx.risco ? 'i-first-aid-kit' : 'i-warning', tx.titulo, a.texto || '');
      var acoes = el('div', 'acoes');
      // O telefone da ação principal não se repete aqui; os outros ficam (o 192 no sofrimento).
      (tx.tel || []).forEach(function (t) { if (t === principal) return; var l = el('a', 'botao botao--texto', t[1]); l.href = t[0]; acoes.appendChild(l); });
      if (tx.dani) { var cv = el('a', 'botao botao--texto', 'Continuar conversando'); cv.href = 'conversa.html?de=H'; acoes.appendChild(cv); }
      if (a.pode_encerrar !== false && a.id) {
        // Confirmação de nível 1, como em V6: o primeiro toque pergunta; "Confirmar" fecha o alerta.
        var abrir = el('button', 'botao botao--texto', tx.botao); abrir.type = 'button';
        var conf = el('div'); conf.hidden = true;
        conf.appendChild(el('p', 'aviso__titulo', tx.botao + '?'));
        conf.appendChild(el('p', null, 'O alerta sai, e o que estava pausado por ele volta.'));
        var ac2 = el('div', 'acoes');
        var voltar = el('button', 'botao botao--texto', 'Voltar'); voltar.type = 'button';
        var b = el('button', 'botao botao--texto'); b.type = 'button';
        var g = icone('i-circle-notch'); g.setAttribute('data-girando', ''); g.setAttribute('hidden', ''); b.appendChild(g);
        var rot = el('span', null, 'Confirmar'); rot.setAttribute('data-rotulo', ''); b.appendChild(rot);
        var erro = el('p', 'texto-2'); erro.setAttribute('role', 'alert'); erro.hidden = true;
        ac2.appendChild(voltar); ac2.appendChild(b); conf.appendChild(ac2); if (!tx.entendi) conf.appendChild(erro);
        abrir.addEventListener('click', function () { conf.hidden = false; acoes.hidden = true; erro.hidden = true; b.focus(); });
        voltar.addEventListener('click', function () { conf.hidden = true; acoes.hidden = false; abrir.focus(); });
        b.addEventListener('click', function () {
          if (b.hasAttribute('aria-busy')) return;
          T.tela.ocupado(b, true, 'Salvando'); erro.hidden = true;
          T.chamar('perfil/alerta', { id: a.id }).then(function (r) {
            T.tela.ocupado(b, false);
            if (r.ok || r.motivo === 'sem_alerta') { carregar(); return; }
            erro.textContent = falhaDeRede(r) ? ERROS.sem_internet_acao : ERROS.fazer; erro.hidden = false;
          });
        });
        acoes.appendChild(abrir);
        // "Entendi" (só na energia baixa, ia.md 9.6): o aviso sai do Hoje; o alerta continua valendo (sem déficit, em V6)
        // até sair. Sem confirmação: nada se perde, e um alerta novo volta ao Hoje.
        if (tx.entendi) {
          var ent = el('button', 'botao botao--suave'); ent.type = 'button';
          var ge = icone('i-circle-notch'); ge.setAttribute('data-girando', ''); ge.setAttribute('hidden', ''); ent.appendChild(ge);
          var re = el('span', null, 'Entendi'); re.setAttribute('data-rotulo', ''); ent.appendChild(re);
          ent.addEventListener('click', function () {
            if (ent.hasAttribute('aria-busy')) return;
            T.tela.ocupado(ent, true, 'Salvando'); erro.hidden = true;
            T.chamar('hoje/entendi', { id: a.id }).then(function (r) {
              T.tela.ocupado(ent, false);
              if (r.ok || r.motivo === 'sem_alerta') { carregar(); return; }
              erro.textContent = falhaDeRede(r) ? ERROS.sem_internet_acao : ERROS.fazer; erro.hidden = false;
            });
          });
          acoes.appendChild(ent);
        }
        x.corpo.appendChild(acoes); x.corpo.appendChild(conf);
        if (tx.entendi) x.corpo.appendChild(erro);
      } else if (acoes.children.length) x.corpo.appendChild(acoes);
      return { av: x.av, tel: principal, pausa: tx.pausa || null };
    }
    function avisoResponsavel() {
      var x = aviso('aviso--atencao', 'i-lock', 'Falta o seu responsável',
        'O convite foi para o e-mail do seu responsável. Até a confirmação, a conversa, as fotos e os avisos ficam fechados. O resto funciona.');
      var acoes = el('div', 'acoes');
      var b = el('button', 'botao botao--suave'); b.type = 'button';
      var g = icone('i-circle-notch'); g.setAttribute('data-girando', ''); g.setAttribute('hidden', ''); b.appendChild(g);
      var rot = el('span', null, 'Reenviar convite'); rot.setAttribute('data-rotulo', ''); b.appendChild(rot);
      var msg = el('p', 'texto-2'); msg.setAttribute('role', 'status'); msg.hidden = true;
      var ERROS_CONVITE = {
        muitos_convites: 'Já saíram 5 convites hoje. Tente de novo amanhã.',
        muitos_pedidos_rede: 'Muitos convites saíram desta rede agora. Espere alguns minutos e tente de novo.',
        email_invalido: 'O e-mail do responsável não recebeu o convite. Mande para outro e-mail.',
      };
      b.addEventListener('click', function () {
        if (b.hasAttribute('aria-busy')) return;
        T.tela.ocupado(b, true, 'Mandando o convite'); msg.hidden = true;
        T.chamar('responsavel/convite', {}).then(function (r) {
          T.tela.ocupado(b, false);
          if (r.ok) { msg.textContent = 'Mandamos o convite de novo. O código vale 10 minutos; depois, o responsável pede outro na própria página.'; msg.hidden = false; return; }
          if (r.motivo === 'ja_confirmado') { T.contaAbriu(); carregar(); return; }
          if (r.motivo === 'so_14_a_17') { T.fezDezoito(); carregar(); return; }
          msg.textContent = r.motivo === 'sem_internet' ? ERROS.sem_internet_acao : (ERROS_CONVITE[r.motivo] || 'Não deu para mandar o convite agora. Tente de novo em alguns minutos.');
          msg.hidden = false;
        });
      });
      acoes.appendChild(b); x.corpo.appendChild(acoes); x.corpo.appendChild(msg);
      return x.av;
    }
    // Com um alerta aberto, devolve { tel, pausa }: o telefone da ação principal e o que pausa no Hoje.
    function mostrarEspera(h) {
      var box = $('espera'); box.textContent = '';
      var e = (h.espera || [])[0];
      if (!e) return null;
      if (e.tipo === 'alerta_seguranca') { var x = avisoAlerta(e); box.appendChild(x.av); return { tel: x.tel, pausa: x.pausa }; }
      if (e.tipo === 'conta_pausada') { box.appendChild(aviso('aviso--atencao', 'i-lock', 'Conta pausada', 'Você pode ver tudo e baixar seus dados.').av); return null; }
      if (e.tipo === 'aguardando_responsavel') { box.appendChild(avisoResponsavel()); return null; }
      if (e.tipo === 'proposta' && h.proposta) {
        var b = blocoProposta(h.proposta, function (r, p, aplicar) {
          carregar();
          if (aplicar && r.ok) recado(textoAplicada(p), function () { desfazerProposta(p, carregar); });
        });
        if (b) box.appendChild(b);
      }
      return null;
    }

    // ---------- A comida e a água de hoje: uma linha por meta ----------
    function linhaMeta(nome, feito, meta, un, pct, href) {
      var m = el(href ? 'a' : 'div', 'meta');
      var rotulo = nome + ': ' + feito + (meta !== null ? ' de ' + meta : '') + (un ? ' ' + un : '');
      if (href) { m.href = href; m.setAttribute('aria-label', rotulo + '. Por que este número'); }
      var l = el('span', 'meta__linha'); l.appendChild(el('span', 'meta__nome', nome));
      var v = el('span', 'meta__valor'); v.appendChild(num(feito));
      v.appendChild(document.createTextNode((meta !== null ? ' de ' + meta : '') + (un ? ' ' + un : '')));
      if (href) v.appendChild(icone('i-info', 'icone--pequeno'));
      l.appendChild(v); m.appendChild(l);
      if (pct !== null) {
        var p = el('span', 'progresso'); p.setAttribute('role', 'img'); p.setAttribute('aria-label', Math.round(pct) + '% da meta');
        var f = el('span', 'progresso__feito'); f.style.width = Math.max(0, Math.min(100, pct)) + '%'; p.appendChild(f); m.appendChild(p);
      }
      return m;
    }
    var VAZIOS = {
      sem_consentimento: ['Sem a permissão dos dados de saúde', 'Sem ela, o Toada não guarda o que você come e bebe. Dá para dar a permissão de novo em Privacidade e dados.'],
      sem_perfil: ['As metas ainda não estão prontas', 'As respostas do começo ainda não chegaram ao servidor. Com internet, elas sobem sozinhas, e as metas aparecem aqui.'],
    };
    function mostrarComida(h, c, semCalorias) {
      var bloco = $('bloco-comida'), ms = $('metas'); ms.textContent = '';
      var mm = h.metas || {};
      $('gestacao').hidden = true; $('sem-refeicao').hidden = true;
      if (!mm.ok) {
        var v = VAZIOS[mm.motivo];
        if (!v) { bloco.hidden = true; return; }
        var vz = el('div', 'vazio'); vz.appendChild(icone('i-info')); vz.appendChild(el('p', 'vazio__titulo', v[0])); vz.appendChild(el('p', null, v[1]));
        if (mm.motivo === 'sem_consentimento') { var a = el('a', 'botao botao--texto', 'Abrir Privacidade e dados'); a.href = '../voce/privacidade.html'; vz.appendChild(a); }
        ms.appendChild(vz); bloco.hidden = false; return;
      }
      // Sem o que comeu (o 23 não mandou), o bloco não aparece: nada de número inventado.
      if (!c || !c.ok) { bloco.hidden = true; return; }
      var m = mm.metas || {}, t = c.total || {}, sm = mm.sem_meta || {};
      var sem = semCalorias === true || h.faixa === '14_17' || sm.calorias_a_vista === true;
      var pct = function (f, meta) { return tem(meta) && Number(meta) > 0 ? (Number(f) || 0) / Number(meta) * 100 : null; };
      var PQ = function (n) { return '../pq.html?numero=' + n + '&de=hoje'; };
      if (!sem && tem(m.calorias)) ms.appendChild(linhaMeta('Calorias', inteiro(t.kcal || 0), inteiro(m.calorias), 'kcal', pct(t.kcal, m.calorias), PQ('calorias')));
      ms.appendChild(linhaMeta('Proteína', inteiro(t.proteina || 0), tem(m.proteina) ? inteiro(m.proteina) : null, 'g', pct(t.proteina, m.proteina), tem(m.proteina) ? PQ('proteina') : null));
      if (sem && tem(m.refeicoes)) ms.appendChild(linhaMeta('Refeições feitas', inteiro(t.refeicoes || 0), inteiro(m.refeicoes), '', pct(t.refeicoes, m.refeicoes), null));
      var ml = Number((c.agua || {}).ml) || 0;
      ms.appendChild(linhaMeta('Água', fmt(0, 1)(ml / 1000), tem(m.agua) ? litros(m.agua) : null, 'L', pct(ml / 1000, m.agua), tem(m.agua) ? PQ('agua') : null));
      var nada = !(Number(t.refeicoes) > 0);
      $('sem-refeicao').hidden = !nada;
      $('sem-refeicao-texto').textContent = c.pode_foto === true ? 'Uma foto já resolve.' : 'Uma busca já resolve.';
      $('gestacao').hidden = sm.gestacao !== true;
      bloco.hidden = false;
    }

    // O que a pessoa comeu e bebeu hoje vem no próprio Hoje (o 23, DEC-216): o total, a água e se a foto está aberta.
    function comidaDe(h) {
      if (!h.consumo || typeof h.consumo !== 'object') return null;
      return { ok: true, total: h.consumo, agua: h.agua || { ml: 0 }, pode_foto: h.pode_foto === true };
    }
    // "Oi, Ana" (voz.md, H): o primeiro nome que o servidor manda; sem ele, "Hoje".
    function saudar(h) { var s = $('saudacao'); if (s) s.textContent = h && typeof h.nome === 'string' && h.nome ? 'Oi, ' + h.nome : 'Hoje'; }

    function mostrar(h, c) {
      atual = { hoje: h, comida: c };
      saudar(h);
      // A sessão deste aparelho acompanha o estado que o servidor diz.
      if (h.estado === 'ativa') T.contaAbriu();
      var pausada = h.estado === 'pausada', espera = h.estado === 'aguardando_responsavel';
      var alerta = mostrarEspera(h), tel = alerta && alerta.tel, pausa = alerta && alerta.pausa;
      atual.semCalorias = pausa === 'calorias';
      // A mensagem da Dani para hoje (vazia até a Q-226). Com a Dani fora do ar, o texto fixo de que ela volta logo.
      var fala = h.mensagem_dia || ((h.ia || {}).motivo === 'fora_do_ar' ? 'A Dani está fora do ar por alguns minutos e volta logo. Enquanto isso, o app segue funcionando: você pode registrar comida, água e treino normalmente.' : '');
      // No sofrimento (7.5), o resto do Hoje pausa: nem a fala do dia nem o "fora do ar".
      if (pausa === 'tudo') fala = '';
      $('dani-fala').textContent = fala || ''; $('dani').hidden = !fala;
      // As ações rápidas: "Registrar refeição" só quando não é a principal (arvore.md, H); "+ água" sempre que dá para
      // registrar. No sofrimento (7.5), o resto do app pausa: sem metas e sem atalhos.
      var registra = !pausada && !espera && pausa !== 'tudo';
      $('atalhos').hidden = !registra;
      $('atalho-registrar').hidden = !alerta;
      if (pausada || espera || pausa === 'tudo') $('bloco-comida').hidden = true; else mostrarComida(h, c, pausa === 'calorias');
      $('bloco-pausada').hidden = !pausada;
      estado('conteudo');
      // O treino de hoje chega com as entregas 2 e 3: até lá, a ação principal é "Registrar refeição" (como no Hoje do
      // modo cuidado); com um alerta aberto, ligar (ou nenhuma, sem telefone).
      acao(tel ? 'ligar' : alerta ? null : registra ? 'registrar' : null, tel);
      mostrarFila();
    }

    function carregar() {
      estado('carregando'); acao('esperando'); $('espera').textContent = ''; $('dani').hidden = true;
      $('atalhos').hidden = true; $('bloco-comida').hidden = true; $('bloco-pausada').hidden = true; avisar('acao-erro', '');
      mostrarFila();
      T.chamar('hoje', {}).then(function (h) {
        if (h.ok && h.estado) { mostrar(h, comidaDe(h)); return; }
        estado('falhou', falhaDeRede(h) ? ERROS.sem_internet : ERROS.erro);
        // Sem carregar, as ações rápidas continuam (o que for registrado espera na fila).
        $('atalhos').hidden = false; $('atalho-registrar').hidden = true;
        acao('tentar');
      });
    }

    // ---------- "+ água": um toque registra o copo da pessoa ----------
    function maisAgua() {
      var b = $('mais-agua'); if (b.hasAttribute('aria-busy')) return;
      var id = T.novoId(), corpo = { id_local: id, bebido_em: new Date().toISOString() };
      T.tela.ocupado(b, true, 'Registrando'); avisar('acao-erro', '');
      T.chamar('agua', corpo).then(function (r) {
        T.tela.ocupado(b, false);
        if (r.ok && Array.isArray(r.registros)) {
          var novo = r.registros.filter(function (x) { return x && x.id_local === id; })[0] || r.registros[r.registros.length - 1];
          if (atual && atual.comida && atual.comida.ok) { atual.comida.agua = { ml: Number(r.ml) || 0 }; mostrarComida(atual.hoje, atual.comida, atual.semCalorias); }
          recado(aguaTexto(novo ? novo.ml : (r.recipiente_ml || 250)) + ' de água.', novo && novo.id ? function () { apagarAgua(novo.id); } : null);
          return;
        }
        if (falhaDeRede(r) && r.status !== 401 && T.fila.adicionar('agua', corpo, id) >= 0) {
          mostrarFila();
          recado('Sem internet agora. A água fica guardada aqui e sobe quando a conexão voltar.', function () {
            if (T.fila.tirar(id)) { tirarRecado(); mostrarFila(); return; }
            recado('A água já subiu. Para tirar, abra Água e sal e toque no registro.', null); carregar();
          });
          return;
        }
        avisar('acao-erro', 'Não deu para registrar agora. Tente de novo.');
      });
    }
    function apagarAgua(id) {
      T.chamar('agua/apagar', { id: id }).then(function (r) {
        if (r.ok && Array.isArray(r.registros)) {
          tirarRecado();
          if (atual && atual.comida && atual.comida.ok) { atual.comida.agua = { ml: Number(r.ml) || 0 }; mostrarComida(atual.hoje, atual.comida, atual.semCalorias); }
          return;
        }
        recado(falhaDeRede(r) ? ERROS.sem_internet_acao : ERROS.desfazer, function () { apagarAgua(id); });
      });
    }

    $('mais-agua').addEventListener('click', maisAgua);
    $('tentar').addEventListener('click', carregar);
    window.addEventListener('online', function () { setTimeout(mostrarFila, 3000); });
    carregar();
  }

  // =====================================================================================================
  // A conversa com a Dani (P)
  // =====================================================================================================
  if (tela === 'P') {
    var pedido = new URLSearchParams(location.search);
    // De onde veio (só as telas conhecidas, nada de endereço vindo do link): o "‹ Voltar" e a tela que a Dani recebe.
    var ORIGENS = { H: ['index.html', 'Hoje'], C: ['../comida/index.html', 'Comida'], V: ['../voce/index.html', 'Você'] };
    var de = Object.prototype.hasOwnProperty.call(ORIGENS, pedido.get('de')) ? pedido.get('de') : 'H';
    $('voltar').setAttribute('href', ORIGENS[de][0]); $('voltar-nome').textContent = ORIGENS[de][1];
    var PENDENTE = 'toada-conversa-pendente';
    var conversa = $('conversa'), campo = $('msg'), enviar = $('enviar');
    var porta = null, mandando = false;

    var FORA = 'A Dani está fora do ar por alguns minutos e volta logo. Enquanto isso, o app segue funcionando: você pode registrar comida, água e treino normalmente.';
    // A porta fechada: o título, o texto, se ainda dá para escrever (a mensagem passa pela segurança, DEC-140) e a ação.
    var PORTAS = {
      limite_do_dia: { titulo: 'A conversa de hoje chegou ao limite', texto: 'A Dani volta amanhã. Metas, registros e treino continuam funcionando.', icone: 'i-clock', escreve: true },
      conversa_desligada: { titulo: 'Seu responsável desligou a conversa com a Dani', texto: 'Metas, registros e treino continuam funcionando. Um responsável pode ligar de novo.', escreve: true },
      em_preparo: { fala: FORA },
      sem_ia_fora_do_brasil: { titulo: 'A IA fora do Brasil', texto: 'A Dani é uma IA da Anthropic, que fica nos Estados Unidos. Sem a sua autorização, a conversa com a Dani fica fechada. Metas, treino e registros funcionam igual.', acao: 'autorizar' },
      ia_fora_do_brasil_texto_antigo: { titulo: 'Autorize de novo a IA fora do Brasil', texto: 'O texto da autorização mudou: agora a Dani é uma IA da Anthropic, que fica nos Estados Unidos. Para abrir a conversa, autorize de novo.', acao: 'autorizar' },
      sem_ia_fora_do_brasil_responsavel: { titulo: 'Seu responsável também autoriza', texto: 'Como você tem menos de 18, a Dani só abre com a sua autorização e a do seu responsável.' },
      ia_fora_do_brasil_responsavel_texto_antigo: { titulo: 'Seu responsável também autoriza', texto: 'Como você tem menos de 18, a Dani só abre com a sua autorização e a do seu responsável.' },
      aguardando_seguranca_infantil: { titulo: 'A conversa com a Dani ainda está fechada', texto: 'De 14 a 17, a Dani abre quando a proteção extra para menores estiver pronta. Metas, registros e treino continuam funcionando.' },
      sem_responsavel: { titulo: 'Falta o seu responsável', texto: 'Até a confirmação, a conversa, as fotos e os avisos ficam fechados. O resto funciona.' },
      conta_aguardando_responsavel: { titulo: 'Falta o seu responsável', texto: 'Até a confirmação, a conversa, as fotos e os avisos ficam fechados. O resto funciona.' },
      sem_saude: { titulo: 'Sem a permissão dos dados de saúde', texto: 'Sem ela, a Dani fica fechada. Dá para dar a permissão de novo em Privacidade e dados.', acao: 'privacidade' },
      conta_pausada: { titulo: 'Conta pausada', texto: 'Você pode ver tudo e baixar seus dados.' },
    };
    function portaDe(motivo) { return PORTAS[motivo] || { fala: FORA }; }

    function rolarAoFim() { window.scrollTo(0, document.documentElement.scrollHeight); }
    function balao(texto, daPessoa) { var p = el('p', 'balao' + (daPessoa ? ' balao--pessoa' : ''), texto); return p; }
    function mostrarPorta(p) {
      porta = p;
      var aberta = !p || p.aberta === true;
      var info = aberta ? null : portaDe(p.motivo);
      var av = $('porta');
      av.hidden = !(info && info.titulo);
      if (info && info.titulo) {
        $('porta-titulo').textContent = info.titulo; $('porta-texto').textContent = info.texto;
        $('porta-icone').setAttribute('href', ICONES + '#' + (info.icone || 'i-lock'));
      }
      // Fora do ar (as instruções ainda não publicadas): a fala fixa da Dani, como na conversa fora do ar.
      var velha = document.getElementById('fala-porta'); if (velha) velha.remove();
      if (info && info.fala) { var f = balao(info.fala, false); f.id = 'fala-porta'; conversa.appendChild(f); }
      var escreve = aberta || (info && info.escreve);
      $('compositor').hidden = !!(info && info.acao);
      $('autorizar').hidden = !(info && info.acao === 'autorizar');
      $('privacidade').hidden = !(info && info.acao === 'privacidade');
      campo.disabled = !escreve; enviar.disabled = !escreve || mandando;
    }
    function mostrarProposta(p) {
      var velha = document.getElementById('proposta'); if (velha) velha.remove();
      if (!p) return;
      var b = blocoProposta(p, function (r, prop, aplicar) {
        var x = document.getElementById('proposta'); if (x) x.remove();
        if (aplicar && r.ok) {
          var rc = el('div', 'recado'); rc.setAttribute('role', 'status'); rc.appendChild(el('span', null, textoAplicada(prop)));
          var d = el('button', 'botao botao--texto', 'Desfazer'); d.type = 'button';
          d.addEventListener('click', function () {
            d.disabled = true;
            T.chamar('metas/mudar', { meta: prop.meta, valor: Number(prop.antes) }).then(function (y) {
              if (y.ok) { rc.remove(); return; }
              d.disabled = false; rc.firstChild.textContent = falhaDeRede(y) ? ERROS.sem_internet_acao : ERROS.desfazer;
            });
          });
          rc.appendChild(d); conversa.appendChild(rc); rolarAoFim();
        }
      });
      if (b) { b.id = 'proposta'; conversa.appendChild(b); }
    }

    // ---------- A mensagem que não saiu: fica nesta aba, com "Tentar de novo" e o mesmo id_local ----------
    var lerPendente = function () { try { var v = sessionStorage.getItem(PENDENTE); var p = v ? JSON.parse(v) : null; return p && p.dono === T.sessao().email ? p : null; } catch (e) { return null; } };
    var gravarPendente = function (p) { try { if (p) sessionStorage.setItem(PENDENTE, JSON.stringify(p)); else sessionStorage.removeItem(PENDENTE); } catch (e) { /* só nesta tela */ } };
    // antiga: o 20 disse reenvio_antigo (a conversa seguiu depois dela). Aí a pessoa escolhe "Mandar de novo", como
    // mensagem nova, com um id_local novo (DEC-210); nada sai sozinho. Os textos são provisórios (Q-278).
    function blocoFalhou(pend, antiga) {
      var velho = document.getElementById('nao-saiu'); if (velho) velho.remove();
      var b = el('div', 'bloco falhou'); b.id = 'nao-saiu'; b.setAttribute('role', antiga ? 'status' : 'alert');
      b.appendChild(icone(antiga ? 'i-info' : 'i-warning-circle'));
      b.appendChild(el('p', 'falhou__titulo', antiga ? 'A conversa seguiu depois desta mensagem' : 'A Dani não conseguiu responder agora'));
      b.appendChild(el('p', null, antiga ? 'Dá para mandar de novo, como mensagem nova.' : 'Sua mensagem está guardada.'));
      var lembra = el('p', 'texto-2', 'Primeiro, mande de novo a mensagem que não saiu.'); lembra.id = 'nao-saiu-lembra'; lembra.hidden = true;
      b.appendChild(lembra);
      var ac = el('div', 'acoes'), t = el('button', 'botao botao--suave', antiga ? 'Mandar de novo' : 'Tentar de novo'); t.type = 'button'; t.id = 'tentar-msg';
      t.addEventListener('click', function () {
        b.remove();
        if (antiga) mandar({ texto: pend.texto, id_local: T.novoId(), tela: pend.tela, dono: pend.dono }, true);
        else mandar(pend, true);
      });
      ac.appendChild(t); b.appendChild(ac);
      conversa.appendChild(b); rolarAoFim();
    }

    // pend: { texto, id_local, tela, dono }. deNovo: o "Tentar de novo" (o balão da pessoa já está na conversa).
    function mandar(pend, deNovo) {
      if (mandando) return;
      mandando = true; enviar.disabled = true;
      var bolha = null;
      if (!deNovo) { bolha = balao(pend.texto, true); conversa.appendChild(bolha); }
      var escrevendo = el('p', 'balao texto-2', 'A Dani está escrevendo…'); escrevendo.setAttribute('role', 'status'); escrevendo.setAttribute('aria-busy', 'true');
      conversa.appendChild(escrevendo); rolarAoFim();
      gravarPendente(pend);
      T.chamar('conversa', { texto: pend.texto, tela: pend.tela, id_local: pend.id_local }, { espera: 100000 }).then(function (r) {
        mandando = false; escrevendo.remove();
        if (r.ok && Array.isArray(r.respostas)) {
          gravarPendente(null);
          // Depois de um "Tentar de novo" (o 20 devolve a resposta já gravada com repetida: true, ou uma nova), a
          // conversa vem inteira do servidor: a mensagem e a resposta aparecem uma vez só.
          if (deNovo) { carregar(); return; }
          r.respostas.forEach(function (x) { if (x && x.texto) conversa.appendChild(balao(x.texto, false)); });
          if (r.proposta) mostrarProposta(r.proposta);
          mostrarPorta(porta); rolarAoFim();
          return;
        }
        // A conversa seguiu depois desta mensagem: sem erro, a pessoa escolhe "Mandar de novo" (DEC-210).
        if (r.motivo === 'reenvio_antigo') {
          gravarPendente(null); mostrarPorta(porta); blocoFalhou(pend, true);
          return;
        }
        // O mesmo número já foi com outro texto: vai sozinho como mensagem nova, com número novo, uma vez só (o balão
        // dela fica onde está).
        if (r.motivo === 'id_local_repetido' && !pend.renumerada) {
          pend = { texto: pend.texto, id_local: T.novoId(), tela: pend.tela, dono: pend.dono, renumerada: true };
          mandar(pend, true);
          return;
        }
        // A porta fechou (o limite do dia, o responsável desligou, a autorização): a mensagem não fica guardada.
        if (r.status === 200 && r.motivo && r.motivo !== 'erro' && r.motivo !== 'texto_invalido' && r.motivo !== 'pedido_invalido' && r.motivo !== 'reenvio_antigo' && r.motivo !== 'id_local_repetido') {
          gravarPendente(null);
          if (bolha) bolha.remove(); else carregar();
          campo.value = campo.value || pend.texto;
          mostrarPorta({ aberta: false, motivo: r.motivo }); rolarAoFim();
          return;
        }
        if (r.status === 400 || r.motivo === 'texto_invalido' || r.motivo === 'pedido_invalido') {
          gravarPendente(null); campo.value = pend.texto;
          // No "Tentar de novo", o balão velho sai com a conversa vinda do servidor.
          if (bolha) { bolha.remove(); mostrarPorta(porta); } else carregar();
          return;
        }
        if (r.status === 401) return;   // a sessão acabou: o app já foi para a entrada
        // Sem rede, servidor fora ou erro: a mensagem fica, com "Tentar de novo" (o mesmo id_local).
        mostrarPorta(porta); blocoFalhou(pend);
      });
    }

    function mostrarHistorico(r) {
      conversa.textContent = '';
      var msgs = r.mensagens || [];
      if (!msgs.length && (!r.porta || r.porta.aberta === true)) conversa.appendChild(balao('Oi! Eu sou a Dani. Pode me perguntar do treino, da comida ou contar como foi o dia.', false));
      msgs.forEach(function (m) { if (m && m.texto) conversa.appendChild(balao(m.texto, m.papel === 'pessoa')); });
      mostrarProposta(r.proposta || null);
      $('carregando').hidden = true; $('falhou').hidden = true; conversa.hidden = false;
      mostrarPorta(r.porta || null);
      // A mensagem que não saiu fica sempre, com o "Tentar de novo" (o mesmo id_local não grava em dobro, DEC-210). Se o
      // histórico parece já tê-la (o mesmo id_local, se vier; senão, o mesmo texto na última mensagem da pessoa), só o
      // balão dela não se desenha de novo: um texto igual pode ser outra mensagem, e nada se perde sem aviso.
      var pend = lerPendente();
      if (pend) {
        var dela = msgs.filter(function (m) { return m && m.papel === 'pessoa'; });
        var ultima = dela[dela.length - 1];
        var ja = msgs.some(function (m) { return m && m.id_local && m.id_local === pend.id_local; }) ||
          (!!ultima && !ultima.id_local && ultima.texto === pend.texto);
        if (!ja) conversa.appendChild(balao(pend.texto, true));
        blocoFalhou(pend);
      }
      rolarAoFim();
    }
    function carregar() {
      $('carregando').hidden = false; $('falhou').hidden = true; conversa.hidden = true; $('porta').hidden = true;
      campo.disabled = true; enviar.disabled = true;
      T.chamar('conversa/historico', { limite: 50 }).then(function (r) {
        if (r.ok && Array.isArray(r.mensagens)) { mostrarHistorico(r); return; }
        $('carregando').hidden = true;
        $('falhou').querySelector('[data-texto]').textContent = falhaDeRede(r) ? ERROS.sem_internet_acao : ERROS.erro;
        $('falhou').hidden = false;
      });
    }

    $('compositor').addEventListener('submit', function (e) {
      e.preventDefault();
      var texto = campo.value.trim();
      if (!texto || mandando || campo.disabled) return;
      // Primeiro, a que não saiu: o foco vai ao "Tentar de novo", com a frase que diz por quê.
      if (lerPendente() && document.getElementById('tentar-msg')) {
        $('nao-saiu-lembra').hidden = false; $('tentar-msg').focus(); $('tentar-msg').scrollIntoView({ block: 'center' });
        return;
      }
      campo.value = '';
      mandar({ texto: texto.slice(0, 2000), id_local: T.novoId(), tela: de, dono: T.sessao().email }, false);
    });
    $('carregar-de-novo').addEventListener('click', carregar);
    carregar();
  }
})();
