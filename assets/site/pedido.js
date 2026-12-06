/*
  Toada — o pedido de acesso do site (DEC-150, DEC-151; docs/fluxo/site.md e acesso.md, no toada-sistema).
  SI2 e SI3 (pedir/) e SI4 e SI5 (pedir/confirmar/), ligados ao workflow 16:
    POST acesso/pedir     { email, tem_14 }        → { ok } ou { ok: false, motivo, espera_minutos }
    POST acesso/confirmar { codigo, confirmar }    → { ok, email } (ver), { ok } (confirmar) ou { ok: false, motivo }
  O endereço do servidor não fica escrito no repositório (DEC-128): vem do assets/config.js, que a Action "Publicar o
  site" grava a partir do segredo N8N_URL. Sem endereço (teste local), a página mostra que não deu para mandar.
  Nada fica guardado no navegador e nada é medido (DEC-155). O código do link fica depois do # e só vai ao workflow 16.
*/
(function () {
  'use strict';

  var API = String((window.TOADA_CONFIG && window.TOADA_CONFIG.api) || '').replace(/\/+$/, '');
  var CAMINHO = '/webhook/';
  var ESPERA_MS = 20000;

  var TEXTOS = {
    fora: 'Não deu para mandar agora. Tente de novo em alguns minutos.',
    sem_internet: 'Sem internet agora. Confira a conexão e tente de novo.',
    rede: 'Muitos pedidos desta rede agora. Espere alguns minutos e tente de novo.',
    email_vazio: 'Escreva o seu e-mail.',
    email_arroba: 'Confira o e-mail: falta o @.',
    email_fim: 'Confira o e-mail: falta o fim (como ".com").',
    email: 'Confira o e-mail.',
  };
  function minutos(n) { return n === 1 ? '1 minuto' : n + ' minutos'; }

  // Devolve sempre { ok, motivo, ... }: nunca lança.
  function chamar(caminho, corpo) {
    if (!API) return Promise.resolve({ ok: false, motivo: 'erro' });
    if (navigator.onLine === false) return Promise.resolve({ ok: false, motivo: 'sem_internet' });
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var relogio = ctl ? setTimeout(function () { ctl.abort(); }, ESPERA_MS) : null;
    return fetch(API + CAMINHO + caminho, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo),
      credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: ctl ? ctl.signal : undefined,
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        var res = j && typeof j === 'object' ? j : {};
        if (typeof res.ok !== 'boolean') res.ok = r.ok;
        if (!res.ok && !res.motivo) res.motivo = 'erro';
        return res;
      });
    }).catch(function () {
      return { ok: false, motivo: navigator.onLine === false ? 'sem_internet' : 'erro' };
    }).then(function (res) { if (relogio) clearTimeout(relogio); return res; });
  }

  function ocupado(botao, sim) {
    var gira = botao.querySelector('[data-girando]');
    if (sim) { botao.setAttribute('aria-busy', 'true'); if (gira) gira.hidden = false; }
    else { botao.removeAttribute('aria-busy'); if (gira) gira.hidden = true; }
  }
  function aviso(el, texto) {
    if (!texto) { el.hidden = true; return; }
    el.querySelector('[data-texto]').textContent = texto;
    el.hidden = false;
  }
  // Os motivos que não são do e-mail nem da idade: o limite da rede, sem internet e o servidor fora do ar.
  function textoGeral(r) {
    if (r.motivo === 'muitos_pedidos_rede') return TEXTOS.rede;
    if (r.motivo === 'sem_internet') return TEXTOS.sem_internet;
    return TEXTOS.fora;
  }
  function mostrar(id) {
    document.querySelectorAll('main section[id]').forEach(function (s) { s.hidden = s.id !== id; });
    var titulo = document.querySelector('#' + id + ' h1');
    if (titulo && titulo.hasAttribute('tabindex')) titulo.focus();
  }

  var tela = document.documentElement.dataset.tela;

  // ---------- SI2 e SI3: Pedir para entrar e Pedido enviado ----------
  if (tela === 'SI2') {
    var form = document.getElementById('form-pedido');
    var campo = document.getElementById('email');
    var caixa = document.getElementById('idade');
    var botao = document.getElementById('pedir');
    var avisoPedido = document.getElementById('pedido-aviso');
    var erroIdade = document.getElementById('idade-erro');
    var deNovo = document.getElementById('mandar-de-novo');
    var avisoEnviado = document.getElementById('enviado-aviso');
    var mandouDeNovo = document.getElementById('enviado-de-novo');
    var enviadoPara = '';

    var erroEmail = function (texto) {
      var c = campo.closest('.campo');
      if (texto) {
        c.querySelector('#email-erro [data-texto]').textContent = texto;
        c.classList.add('campo--erro');
        campo.setAttribute('aria-invalid', 'true');
        campo.setAttribute('aria-describedby', 'email-ajuda email-erro');
      } else {
        c.classList.remove('campo--erro');
        campo.removeAttribute('aria-invalid');
        campo.setAttribute('aria-describedby', 'email-ajuda');
      }
    };
    var conferirEmail = function (v) {
      if (!v) return TEXTOS.email_vazio;
      if (v.indexOf('@') < 0) return TEXTOS.email_arroba;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) || v.length > 254) return /@[^@\s]*\.[^@\s]+$/.test(v) ? TEXTOS.email : TEXTOS.email_fim;
      return '';
    };
    // "Pedir para entrar" fica desligado até o e-mail e a caixa (o estado vazio); tocar nele assim diz o que falta.
    var atualizar = function () {
      botao.setAttribute('aria-disabled', String(!(campo.value.trim() && caixa.checked)));
    };
    campo.addEventListener('input', function () { erroEmail(''); atualizar(); });
    caixa.addEventListener('change', function () { if (caixa.checked) erroIdade.hidden = true; atualizar(); });
    atualizar();

    var pedir = function (email, botaoUsado) {
      ocupado(botaoUsado, true);
      return chamar('acesso/pedir', { email: email, tem_14: true }).then(function (r) {
        ocupado(botaoUsado, false);
        return r;
      });
    };

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (botao.hasAttribute('aria-busy')) return;
      var email = campo.value.trim();
      var problema = conferirEmail(email);
      erroEmail(problema);
      erroIdade.hidden = caixa.checked;
      aviso(avisoPedido, '');
      // Sem a caixa, nada é mandado (DEC-153).
      if (problema || !caixa.checked) { (problema ? campo : caixa).focus(); return; }
      pedir(email, botao).then(function (r) {
        if (r.ok) {
          enviadoPara = email;
          document.getElementById('enviado-email').textContent = email;
          aviso(avisoEnviado, ''); mandouDeNovo.hidden = true;
          mostrar('enviado');
          return;
        }
        if (r.motivo === 'email_invalido' || r.motivo === 'pedido_invalido') { erroEmail(TEXTOS.email); campo.focus(); return; }
        if (r.motivo === 'menos_de_14') { caixa.checked = false; erroIdade.hidden = false; atualizar(); return; }
        if (r.motivo === 'muitos_pedidos') {
          aviso(avisoPedido, 'Já mandamos muitos e-mails para esse endereço. Espere ' + minutos(r.espera_minutos || 60) + ' e tente de novo.');
          return;
        }
        aviso(avisoPedido, textoGeral(r));
      });
    });

    deNovo.addEventListener('click', function () {
      if (deNovo.hasAttribute('aria-busy') || !enviadoPara) return;
      aviso(avisoEnviado, ''); mandouDeNovo.hidden = true;
      pedir(enviadoPara, deNovo).then(function (r) {
        if (r.ok) { mandouDeNovo.hidden = false; return; }
        if (r.motivo === 'muitos_pedidos') {
          aviso(avisoEnviado, 'Já mandamos 5 e-mails para esse endereço na última hora. Espere ' + minutos(r.espera_minutos || 60) + ' para mandar de novo.');
          return;
        }
        aviso(avisoEnviado, textoGeral(r));
      });
    });

    document.getElementById('trocar-email').addEventListener('click', function () {
      enviadoPara = '';
      mostrar('pedido');
      campo.focus(); campo.select();
    });
  }

  // ---------- SI4 e SI5: Confirmar o pedido e Pedido confirmado ----------
  if (tela === 'SI4') {
    // O código é base64url: não precisa decodificar (um % malformado travaria a página).
    var codigo = location.hash.replace(/^#/, '');
    var avisoConfirmar = document.getElementById('confirmar-aviso');
    var botaoConfirmar = document.getElementById('confirmar-botao');
    var linhaEmail = document.getElementById('confirmar-email');

    var resposta = function (r) {
      if (r.motivo === 'incompleto') { mostrar('incompleto'); return true; }
      if (r.motivo === 'vencido') { mostrar('vencido'); return true; }
      return false;
    };

    // Sem código, ou um código que não tem o formato do link, nem chama o servidor.
    if (!/^[A-Za-z0-9_-]{43}$/.test(codigo)) {
      mostrar('incompleto');
    } else {
      // Abrir a página só mostra o e-mail escondido; só o toque no botão confirma (o antivírus abre links sozinho).
      chamar('acesso/confirmar', { codigo: codigo, confirmar: false }).then(function (r) {
        if (resposta(r)) return;
        if (r.ok && typeof r.email === 'string') {
          linhaEmail.querySelector('[data-email]').textContent = r.email;
          linhaEmail.hidden = false;
        } else if (!r.ok) {
          // O servidor fora do ar ou o limite da rede: a página continua com "Confirmar o pedido", para tentar de novo.
          aviso(avisoConfirmar, textoGeral(r));
        }
        mostrar('confirmar');
      });
    }

    botaoConfirmar.addEventListener('click', function () {
      if (botaoConfirmar.hasAttribute('aria-busy')) return;
      aviso(avisoConfirmar, '');
      ocupado(botaoConfirmar, true);
      chamar('acesso/confirmar', { codigo: codigo, confirmar: true }).then(function (r) {
        ocupado(botaoConfirmar, false);
        if (resposta(r)) return;
        if (r.ok) {
          // Confirmado: o código sai do endereço (não fica no histórico nem num link copiado).
          try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* segue */ }
          mostrar('confirmado');
          return;
        }
        aviso(avisoConfirmar, textoGeral(r));
      });
    });
  }
})();
