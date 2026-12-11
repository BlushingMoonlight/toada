/*
  Toada — o service worker do app (entrega 1, PR 5; DEC-132 no toada-sistema).
  Registrado por caminho relativo (app.js), com o escopo em app/ (DEC-103): nada começa na raiz do domínio.
  - As telas, o estilo, as fontes e os ícones ficam guardados para o app abrir sem internet. Cada versão nova do site
    troca o nome do guardado (VERSAO), e o antigo sai.
  - Tudo (telas, scripts, estilo, o config.js) vem primeiro da rede, para a tela nova nunca abrir com um script velho
    nem com o endereço antigo da API; sem rede, a cópia guardada. Só as fontes e os ícones, que não mudam, vêm primeiro
    do guardado.
  - A API (o n8n, outro endereço) nunca passa por aqui: só o que é deste site e só GET.
  - Os avisos (Web Push, PR 26 da entrega 1; DEC-212 no toada-sistema): o workflow 51 manda o aviso cifrado com o título, o texto e
    a tela que abre (sempre dentro de app/). Aqui ele vira a notificação; o toque abre o app nessa tela (ou traz a janela
    que já está aberta). Sem conteúdo legível, a notificação diz só "Toada": o iPhone desliga quem recebe push e não
    mostra nada.
*/
'use strict';
var VERSAO = 'toada-app-21';
var BASE = [
  './', 'index.html', 'entrar.html', 'codigo.html', 'app.js', 'motor.js', 'manifest.webmanifest',
  'comeco/comeco.js', 'comeco/nascimento.html', 'comeco/menos-de-14.html', 'comeco/consentimento.html', 'comeco/ia-fora.html', 'comeco/nome.html',
  'comeco/objetivo.html', 'comeco/modalidades.html', 'comeco/experiencia.html', 'comeco/onde-treina.html',
  'comeco/dias.html', 'comeco/corpo.html', 'comeco/rotina.html', 'comeco/triagem.html', 'comeco/cuidado.html',
  'comeco/antes-do-deficit.html', 'comeco/aviso.html', 'comeco/proposta.html',
  'desfazer.html', 'desfazer.js', 'voce/voce.js', 'voce/index.html', 'voce/privacidade.html', 'voce/retirar.html', 'voce/dar-saude.html', 'voce/dar-ia.html',
  'voce/dani-sabe.html', 'voce/excluir.html', 'voce/excluir-pedido.html', 'voce/responsavel.html', 'voce/trocar-responsavel.html', 'responsavel.html', 'convite.js',
  'voce/corpo.html', 'voce/saude.html', 'voce/saude-lesao.html', 'voce/saude-historico.html',
  'metas.js', 'pq.html', 'comida/index.html', 'comida/metas.html', 'comida/metas-mudar.html',
  'hoje/index.html', 'hoje/conversa.html', 'hoje/hoje.js',
  'comida/comida.js', 'comida/registrar.html', 'comida/refeicao.html', 'comida/agua.html', 'comida/codigo.html', 'comida/nutrientes.html', 'voce/comida.html', 'voce/avisos.html', 'voce/avisos.js',
  'treino/treino.js', 'treino/index.html', 'treino/plano.html', 'treino/hoje.html', 'treino/serie.html', 'treino/fim.html',
  'treino/historico.html', 'treino/sessao.html', 'treino/exercicio.html', 'treino/ciclo.html', 'treino/teste-campo.html', 'treino/teste-campo-resultado.html',
  'responsavel/responsavel.js', 'responsavel/entrar.html', 'responsavel/index.html', 'responsavel/confirmar.html', 'responsavel/adolescente.html',
  '../assets/config.js', '../assets/design/toada.js', '../assets/design/tokens.css', '../assets/design/componentes.css',
  '../assets/icones/phosphor.svg', '../assets/marca/favicon.svg', '../assets/marca/icone-192.png',
  '../assets/fontes/inter-latin-wght-normal.woff2', '../assets/fontes/plus-jakarta-sans-latin-wght-normal.woff2',
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSAO).then(function (c) { return c.addAll(BASE); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (nomes) {
    return Promise.all(nomes.filter(function (n) { return n.indexOf('toada-app-') === 0 && n !== VERSAO; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});

var FIXOS = /\.(woff2|svg|png)$/;   // fontes, ícones e marca: não mudam entre publicações

self.addEventListener('fetch', function (e) {
  var req = e.request;
  var url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (!FIXOS.test(url.pathname)) {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(function (r) {
      // Guardada sem o ?…: a volta da Polar (apps.html?code&state) não deixa o code nem o state no aparelho.
      if (r.ok) { var copia = r.clone(); caches.open(VERSAO).then(function (c) { c.put(url.origin + url.pathname, copia); }); }
      return r;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (r) {
        return r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error());
      });
    }));
    return;
  }
  e.respondWith(caches.match(req).then(function (guardado) {
    var rede = fetch(req).then(function (r) {
      if (r.ok) { var copia = r.clone(); caches.open(VERSAO).then(function (c) { c.put(req, copia); }); }
      return r;
    }).catch(function () { return guardado; });
    return guardado || rede;
  }));
});

// ---------- Os avisos (Web Push) ----------
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = {}; }
  var titulo = typeof d.titulo === 'string' && d.titulo ? d.titulo.slice(0, 60) : 'Toada';
  // Só uma tela de dentro do app (o 51 já confere; aqui de novo).
  var url = typeof d.url === 'string' && /^[a-z0-9/_.-]+\.html$/.test(d.url) ? d.url : 'index.html';
  e.waitUntil(self.registration.showNotification(titulo, {
    body: typeof d.texto === 'string' ? d.texto.slice(0, 200) : '',
    icon: '../assets/marca/icone-192.png',
    badge: '../assets/marca/icone-192.png',
    tag: typeof d.tipo === 'string' && d.tipo ? d.tipo : 'toada',
    data: { url: new URL(url, self.registration.scope).href },
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var alvo = (e.notification.data && e.notification.data.url) || self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (janelas) {
    for (var i = 0; i < janelas.length; i++) {
      if (janelas[i].url.indexOf(self.registration.scope) === 0 && 'focus' in janelas[i]) {
        return janelas[i].focus().then(function (j) { return j && 'navigate' in j ? j.navigate(alvo) : j; });
      }
    }
    return self.clients.openWindow(alvo);
  }));
});
