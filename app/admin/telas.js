/*
  As telas da área do administrador depois da entrada (administrador.md; DEC-150, DEC-157), sobre o workflow 76:
  POST admin/tela { tela, ...param } lê o que a tela mostra (toada.admin_tela) e POST admin/acao { acao, ...param } faz
  a ação (toada.admin_acao). "Sair" e "Sair de todos os aparelhos" são do workflow 75. Protocolos e Protocolo (DEC-158)
  são lidos pelo workflow 78: POST admin/protocolos { tela: 'protocolos' } ou { tela: 'protocolo', id }
  (toada.admin_protocolos), com a mesma sessão; só mostram, porque aprovar é um PR no GitHub (DEC-051).
  - A sessão é a do administrador (toada-sessao-admin, do admin.js); o token vai só no cabeçalho Authorization.
    O servidor recusou a sessão (401): ela sai do aparelho e a tela volta para a entrada.
  - Nada do que vem do servidor vira código: tudo entra na página como texto (textContent), nunca como HTML.
  - Os níveis de confirmação (como na RXSync): 0 com "Desfazer"; 1, o botão diz o que faz; 2, uma janela que diz o que
    acontece; 3, digitar o nome da coisa. A palavra é conferida aqui; o banco recusa a ação sem a confirmação certa
    (a palavra fixa, mandada só depois que a digitada bate), uma segunda trava contra um botão liberado por engano.
  - O Hoje guarda neste aparelho só a hora da última resposta do servidor, para dizer desde quando ele não responde.
  - Relógios (entrega 3) ainda não tem tela: aparece no Hoje como "Chega em breve".
*/
(function () {
  'use strict';
  var T = window.Toada, A = T && T.admin;
  var raiz = document.documentElement, tela = raiz.dataset.tela;
  if (!A || !tela || tela === 'AE') return;
  var s = A.sessao();
  if (!s) { location.replace('entrar.html'); return; }

  // ---------- Datas e números (sempre no horário de Brasília) ----------
  var TZ = 'America/Sao_Paulo';
  var isoDia = function (d) { return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d); };
  var hojeIso = function () { return isoDia(new Date()); };
  // O "hoje" da tela e o dia no cabeçalho do Hoje (o toada.js escreve o dia da semana a partir dele, DEC-048).
  raiz.dataset.hoje = hojeIso();
  var $ = function (id) { return document.getElementById(id); };
  if ($('hoje')) $('hoje').setAttribute('data-data', hojeIso());

  var valida = function (iso) { var d = new Date(iso); return iso && !isNaN(d) ? d : null; };
  var hora = function (d) {
    var p = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d);
    var hh = Number(p.filter(function (x) { return x.type === 'hour'; })[0].value), mm = p.filter(function (x) { return x.type === 'minute'; })[0].value;
    return hh + 'h' + (mm === '00' ? '' : mm);
  };
  // Uma data sem hora ("2026-12-05", como aprovado_em e a próxima revisão): lida como está, sem passar pelo fuso.
  var dataDia = function (d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };
  var diasAte = function (d) { var m = /^\d{4}-\d{2}-\d{2}/.exec(d || ''); return m ? Math.round((Date.parse(m[0] + 'T12:00:00Z') - Date.parse(hojeIso() + 'T12:00:00Z')) / 86400000) : null; };
  var data = function (iso) { var d = valida(iso); return d ? new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }).format(d) : ''; };
  var diaMes = function (d) { return new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit' }).format(d); };
  // "hoje às 7h", "ontem às 18h30", "05/12 às 9h" (com "em" quando a frase pede: "foi em 05/12 às 9h").
  var quando = function (iso, comEm) {
    var d = valida(iso); if (!d) return '';
    var dia = isoDia(d), hoje = hojeIso(), ontem = isoDia(new Date(Date.now() - 86400000));
    if (dia === hoje) return 'hoje às ' + hora(d);
    if (dia === ontem) return 'ontem às ' + hora(d);
    return (comEm ? 'em ' : '') + (dia.slice(0, 4) === hoje.slice(0, 4) ? diaMes(d) : data(iso)) + ' às ' + hora(d);
  };
  var maiuscula = function (t) { return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; };
  var mesAgora = function () { return maiuscula(new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, month: 'long' }).format(new Date())); };
  var numero = function (n, casas) { return Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: casas || 0, maximumFractionDigits: casas || 0 }); };
  var usd = function (n) { return 'US$ ' + numero(n, 2); };
  var brl = function (n) { return 'R$ ' + numero(n, 2); };
  var decimal = function (n) { return n === null || n === undefined || n === '' ? '' : String(n).replace('.', ','); };
  var pl = function (n, um, varios) { n = Number(n) || 0; return numero(n) + ' ' + (n === 1 ? um : varios); };
  var horasDesde = function (iso) { var d = valida(iso); return d ? Math.floor((Date.now() - d) / 3600000) : 0; };
  // Comparar o que foi digitado no nível 3: sem diferença de maiúsculas nem de espaços.
  var igual = function (a, b) { var n = function (x) { return String(x || '').trim().replace(/\s+/g, ' ').toLowerCase(); }; return n(a) !== '' && n(a) === n(b); };

  // ---------- Os nomes ----------
  var ROTINAS = { 2: 'Limpeza', 50: 'Avisos', 61: 'Ajuste da semana', 77: 'Custo de IA' };
  var nomeRotina = function (n) { var nn = ('0' + n).slice(-2); return ROTINAS[n] ? ROTINAS[n] + ' (' + nn + ')' : 'Workflow ' + nn; };
  var FAIXA = { '18+': '18 anos ou mais', '14-17': 'De 14 a 17 anos' };
  var ESTADO = { ativa: 'ativa', aguardando_responsavel: 'aguardando o responsável', pausada: 'pausada', excluindo: 'sendo excluída' };
  var FUNCAO = { conversa: 'Conversa com a Dani', foto: 'Fotos do prato', resumo_semana: 'Resumo da semana', avisos: 'Avisos',
    laudo: 'Leitura de exames', bioimpedancia: 'Relatórios de bioimpedância', retorno_mes: 'Retorno do mês', outra: 'Outras' };
  var TIPO_FALHA = { email_nao_saiu: 'O e-mail não saiu', desfazer_nao_saiu: 'O e-mail com o "Desfazer" não saiu', sessoes_nao_sairam: 'As sessões não saíram' };
  var tipoFalha = function (t) { return TIPO_FALHA[t] || maiuscula(String(t || 'Erro').replace(/_/g, ' ')); };
  var nomeWorkflow = function (f) {
    var nn = ('0' + f.workflow).slice(-2), resto = String(f.workflow_nome || '').replace(/^\d+\s*-\s*/, '');
    return 'Workflow ' + nn + (resto ? ' · ' + resto : '');
  };
  // Os textos fixos da seção 7 de voz.md (a chave é seguranca.7_N); outro texto aparece pela chave.
  var TEXTOS = { 1: 'Dor no peito', 2: 'Triagem com cuidado', 3: 'Lesão e "Senti dor"', 4: 'Sinais de transtorno alimentar',
    5: 'Sofrimento emocional', 6: 'Gravidez e amamentação', 7: 'Diabetes com insulina', 8: 'Pressão alta, rins ou coração',
    9: 'Remédio para emagrecer', 10: 'Adolescente pedindo perda de peso', 11: 'Perda rápida demais', 12: 'Pergunta sobre remédio',
    13: 'Pedido acima de um limite seguro', 14: 'A frase de limite', 15: 'Dor muscular forte com urina escura' };
  // Os textos novos da seção 9 de ia.md (a chave é ia.9_N) e as listas de palavras de risco, uma por sinal (DEC-180).
  var TEXTOS_IA = { 2: 'Valor crítico de exame', 3: 'B12 para quem é vegetariano ou vegano', 4: 'Gestação e micronutrientes',
    5: 'Suplemento acima do teto', 6: 'Energia baixa', 7: 'Suplemento de 14 a 17', 8: 'IMC por idade baixo, de 14 a 17',
    9: 'SpO2 baixa repetida', 10: 'FC de repouso alta por vários dias', 11: 'Ritmo irregular indicado pelo relógio' };
  var LISTAS = { dor_peito: 'dor no peito', dor_articular: 'dor nas articulações', rabdomiolise: 'dor muscular forte com urina escura',
    transtorno_alimentar: 'transtorno alimentar', sofrimento: 'sofrimento emocional', remedio: 'remédio', gestacao: 'gravidez',
    perder_peso_14_17: 'perda de peso, de 14 a 17', suplemento_14_17: 'suplemento, de 14 a 17' };
  var nomeTexto = function (chave, tipo) {
    var c = String(chave || ''), m = c.match(/^seguranca\.7_(\d+)$/), n = c.match(/^ia\.9_(\d+)$/), l = c.match(/^risco\.([a-z0-9_]+)$/);
    if (m && TEXTOS[m[1]]) return TEXTOS[m[1]];
    if (n && TEXTOS_IA[n[1]]) return TEXTOS_IA[n[1]];
    if (tipo === 'palavras_risco') return 'Palavras de risco' + (l && LISTAS[l[1]] ? ': ' + LISTAS[l[1]] : '');
    return c;
  };
  var FAIXA_TEXTO = { todas: 'Todas as idades', adulto: '18 anos ou mais', '14_17': 'De 14 a 17 anos' };
  var EVENTO = {
    email_gravado: 'E-mail do administrador gravado', email_trocado: 'E-mail do administrador trocado', entrou: 'Entrada',
    senha_errada: 'Senha errada', codigo_errado: 'Código errado', codigo_senha_errado: 'Código errado na senha nova',
    bloqueado: 'Entrada bloqueada por 15 minutos', codigo_pedido: 'Código pedido', codigo_nao_saiu: 'O e-mail do código não saiu',
    senha_criada: 'Senha criada', saiu: 'Saiu', saiu_de_todos: 'Saiu de todos os aparelhos', aparelho_esquecido: 'Aparelho esquecido',
    pedido_aceito: 'Pedido de acesso aceito', pedido_recusado: 'Pedido de acesso recusado', aceite_nao_saiu: 'O e-mail de aceite não saiu',
    pessoa_pausada: 'Acesso de uma conta pausado', pessoa_reativada: 'Acesso de uma conta reativado',
    dados_enviados: 'Dados mandados ao e-mail de uma conta', exclusao_pedida: 'Exclusão de uma conta pedida',
    falha_resolvida: 'Falha marcada como resolvida', falha_reaberta: 'Falha reaberta', texto_rascunho: 'Rascunho de texto fixo guardado',
    texto_publicado: 'Texto fixo publicado', preco_ia_mudado: 'Preço de um modelo mudado', dolar_mudado: 'Cotação do dólar mudada',
    chave_ligada: 'Chave ligada', chave_desligada: 'Chave desligada', aviso_nao_saiu: 'O e-mail de uma ação não saiu',
  };
  var ERRO = {
    sem_internet: 'Sem internet agora. Confira a conexão e tente de novo.',
    erro: 'Não deu para fazer isso agora. Tente de novo.',
    estado_nao_permite: 'A conta mudou de estado enquanto a ficha estava aberta. Ela foi carregada de novo.',
    sem_pessoa: 'Esta conta não existe mais.',
    sem_falha: 'Esta falha já mudou. A lista foi carregada de novo.',
    sem_aparelho: 'Este aparelho já foi esquecido.',
    pedido_nao_esta_esperando: 'Este pedido já foi respondido.',
    publicar_14_17_antes: 'Publique antes a versão de 14 a 17 deste texto. Sem ela, o adolescente receberia o texto de adulto.',
  };
  var erroDe = function (r) { return Object.prototype.hasOwnProperty.call(ERRO, r.motivo) ? ERRO[r.motivo] : ERRO.erro; };

  // ---------- Falar com o servidor ----------
  var RESPONDEU = 'toada-admin-respondeu';
  var parado = function () { return new Promise(function () {}); };
  function pedir(caminho, corpo) {
    return T.chamar('admin/' + caminho, corpo, { token: s.token }).then(function (r) {
      // A sessão acabou (8 horas, 30 minutos sem uso, "Sair de todos" em outro aparelho): volta para a entrada.
      if (r.status === 401 || r.motivo === 'sem_sessao') { T.gravar(A.SESSAO, null); location.replace('entrar.html'); return parado(); }
      if (r.ok || (r.status >= 400 && r.status < 500 && r.status !== 404) || r.status === 502) T.gravar(RESPONDEU, new Date().toISOString());
      return r;
    });
  }
  var pedido = function (chave, nome, p) { var c = {}; c[chave] = nome; for (var k in p) if (Object.prototype.hasOwnProperty.call(p, k)) c[k] = p[k]; return c; };
  var lerTela = function (nome, p) { return pedir('tela', pedido('tela', nome, p)); };
  var fazer = function (nome, p) { return pedir('acao', pedido('acao', nome, p)); };
  // As telas dos protocolos são do workflow 78, num caminho só delas.
  var lerProtocolos = function (nome, p) { return pedir('protocolos', pedido('tela', nome, p)); };

  // ---------- Montar a página (só texto, nunca HTML vindo do servidor) ----------
  function h(tag, p, filhos) {
    var e = document.createElement(tag);
    if (p) Object.keys(p).forEach(function (k) {
      var v = p[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    });
    (function por(lista) {
      [].concat(lista === undefined ? [] : lista).forEach(function (f) {
        if (f === null || f === undefined || f === false) return;
        if (Array.isArray(f)) por(f);
        else e.appendChild(typeof f === 'object' ? f : document.createTextNode(String(f)));
      });
    })(filhos);
    return e;
  }
  var SVG = 'http://www.w3.org/2000/svg';
  function icone(nome, extra) {
    var e = document.createElementNS(SVG, 'svg'); e.setAttribute('class', 'icone' + (extra ? ' ' + extra : '')); e.setAttribute('aria-hidden', 'true');
    var u = document.createElementNS(SVG, 'use'); u.setAttribute('href', '../../assets/icones/phosphor.svg#' + nome); e.appendChild(u);
    return e;
  }
  var num = function (t) { return h('span', { class: 'num' }, t); };
  function botao(texto, classe, clique, nomeIcone) {
    var g = icone('i-circle-notch'); g.setAttribute('data-girando', ''); g.setAttribute('hidden', '');
    return h('button', { class: 'botao ' + classe, type: 'button', onclick: clique }, [g, nomeIcone ? icone(nomeIcone) : null, h('span', { 'data-rotulo': '' }, texto)]);
  }
  // Uma linha: link (href), botão (clique) ou só leitura; "desligada" para o que ainda não tem tela.
  function linha(o) {
    var tag = o.href ? 'a' : o.clique ? 'button' : 'div';
    var e = h(tag, { class: 'linha', href: o.href, type: o.clique ? 'button' : null, onclick: o.clique, 'aria-disabled': o.desligada ? 'true' : null });
    if (o.icone) e.appendChild(icone(o.icone, 'linha__icone'));
    e.appendChild(h('span', { class: 'linha__texto' }, [h('span', { class: 'linha__titulo' }, o.titulo), o.sub ? h('span', { class: 'linha__sub' }, o.sub) : null]));
    if (o.botao) e.appendChild(o.botao);
    if (o.href || o.clique) e.appendChild(icone('i-caret-right', 'linha__fim'));
    return e;
  }
  var lista = function (linhas) { return h('div', { class: 'lista' }, linhas); };
  var nBloco = 0;
  function bloco(titulo, filhos) { var id = 't-' + (++nBloco); return h('section', { class: 'bloco', 'aria-labelledby': id }, [h('h2', { class: 'bloco__titulo', id: id }, titulo)].concat(filhos)); }
  function meta(nome, valor, parte) {
    var filhos = [h('span', { class: 'meta__linha' }, [h('span', { class: 'meta__nome' }, nome), h('span', { class: 'meta__valor' }, valor)])];
    if (parte !== undefined) {
      var feito = h('span', { class: 'progresso__feito' }); feito.style.width = Math.max(0, Math.min(100, parte)) + '%';
      filhos.push(h('span', { class: 'progresso', role: 'img', 'aria-label': parte + '% do custo' }, feito));
    }
    return h('div', { class: 'meta' }, filhos);
  }
  function aviso(tipo, nomeIcone, titulo, texto, papel) {
    return h('div', { class: 'aviso aviso--' + tipo, role: papel || 'status' }, [icone(nomeIcone), h('div', { class: 'aviso__corpo' }, [titulo ? h('p', { class: 'aviso__titulo' }, titulo) : null, texto ? h('p', null, texto) : null])]);
  }
  var vazio = function (nomeIcone, titulo, texto) { return h('div', { class: 'vazio' }, [icone(nomeIcone), h('p', { class: 'vazio__titulo' }, titulo), texto ? h('p', null, texto) : null]); };
  function campo(o) {
    var tag = o.area ? 'textarea' : 'input';
    var e = h(tag, { class: 'campo__entrada' + (o.area ? ' campo__entrada--texto' : ''), id: o.id, type: o.area ? null : (o.tipo || 'text'), inputmode: o.modo,
      autocomplete: 'off', autocapitalize: o.maiuscula ? null : 'off', spellcheck: 'false', maxlength: o.max, list: o.lista, rows: o.area ? 8 : null,
      'aria-describedby': o.ajuda ? o.id + '-ajuda' : null, 'data-ajuda': o.ajuda ? o.id + '-ajuda' : null });
    e.value = o.valor === undefined || o.valor === null ? '' : String(o.valor);
    e.addEventListener('input', function () { T.tela.limparErro(e); });
    return h('div', { class: 'campo' }, [h('label', { class: 'campo__rotulo', for: o.id }, o.rotulo), o.ajuda ? h('span', { class: 'campo__ajuda', id: o.id + '-ajuda' }, o.ajuda) : null, e,
      h('span', { class: 'campo__erro', id: o.id + '-erro', role: 'alert' }, [icone('i-warning-circle', 'icone--pequeno'), h('span', { 'data-texto': '' })])]);
  }

  var principalMain = document.querySelector('main.tela');
  var corpo = $('corpo'), carregando = $('carregando'), acaoFixa = $('acao');
  function mostrar(nos) {
    corpo.textContent = '';
    nos.forEach(function (n) { if (n) corpo.appendChild(n); });
    corpo.hidden = false; if (carregando) carregando.hidden = true;
  }
  function esperar() { if (carregando) carregando.hidden = false; corpo.hidden = true; principal(null); }
  // A ação principal (uma por tela, DEC-048), fixa embaixo. alvo: um endereço (link) ou uma função (botão).
  function principal(texto, alvo, o) {
    o = o || {};
    acaoFixa.textContent = '';
    if (!texto) { acaoFixa.hidden = true; return null; }
    var b = typeof alvo === 'string' ? h('a', { class: 'botao botao--principal', href: alvo }, texto)
      : botao(texto, o.perigo ? 'botao--perigo' : 'botao--principal', alvo, o.icone);
    acaoFixa.appendChild(b); acaoFixa.hidden = false;
    return b;
  }
  // O cabeçalho das telas de dentro: "‹ Voltar" (um endereço ou uma função) e o título.
  function cabecalho(voltar, alvo, titulo) {
    var c = document.querySelector('.cabecalho'); c.textContent = '';
    var v = typeof alvo === 'string' ? h('a', { class: 'voltar', href: alvo }) : h('button', { class: 'voltar', type: 'button', onclick: alvo });
    v.appendChild(icone('i-caret-left')); v.appendChild(document.createTextNode(voltar));
    c.appendChild(v); c.appendChild(h('span', { class: 'cabecalho__titulo' }, titulo));
    document.title = titulo + ' · Administrador · Toada';
  }
  // O recado depois de uma ação, com "Desfazer" quando a ação é de nível 0.
  function recado(texto, desfazer) {
    var r = $('recado'); if (r) r.remove();
    r = h('div', { class: 'recado recado--fixo', id: 'recado', role: 'status' }, [h('span', null, texto),
      desfazer ? h('button', { class: 'botao botao--texto', type: 'button', onclick: function () { r.remove(); desfazer(); } }, 'Desfazer') : null]);
    principalMain.appendChild(r);
  }
  var tirarRecado = function () { var r = $('recado'); if (r) r.remove(); };
  // A janela do nível 2: diz o que acontece, com "Voltar" e a ação. o.campo pede um texto antes (o motivo da pausa).
  function janela(o) {
    var antes = acaoFixa.hidden; acaoFixa.hidden = true; tirarRecado();
    var veu = h('div', { class: 'veu' });
    var erro = aviso('risco', 'i-warning-circle', null, ' ', 'alert'); erro.hidden = true;
    var caixa = o.campo ? campo({ id: 'janela-campo', rotulo: o.campo.rotulo, max: o.campo.max || 200, maiuscula: true }) : null;
    var entrada = caixa ? caixa.querySelector('.campo__entrada') : null;
    var volta = document.activeElement;
    function fechar() { veu.remove(); acaoFixa.hidden = antes; document.removeEventListener('keydown', tecla); if (volta && volta.focus && document.contains(volta)) volta.focus(); }
    function tecla(e) { if (e.key === 'Escape' && !sim.hasAttribute('aria-busy')) fechar(); }
    var sim = botao(o.acao, o.perigo ? 'botao--perigo' : 'botao--principal', function () {
      if (sim.hasAttribute('aria-busy') || sim.disabled) return;
      erro.hidden = true;
      T.tela.ocupado(sim, true, o.ocupado || 'Um momento');
      o.fazer(entrada ? entrada.value.trim() : null).then(function (r) {
        T.tela.ocupado(sim, false); conferir();
        if (r && r.erro) { erro.querySelector('.aviso__corpo p').textContent = r.erro; erro.hidden = false; return; }
        fechar(); if (o.depois) o.depois(r);
      });
    });
    var conferir = function () { if (entrada && !sim.hasAttribute('aria-busy')) sim.disabled = entrada.value.trim() === ''; };
    if (entrada) entrada.addEventListener('input', conferir);
    var f = h('div', { class: 'folha', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'janela-titulo' },
      [h('h2', { id: 'janela-titulo' }, o.titulo)].concat(o.texto.map(function (t) { return h('p', null, t); }),
        [caixa, erro, h('div', { class: 'acoes' }, [h('button', { class: 'botao botao--texto', type: 'button', onclick: function () { if (!sim.hasAttribute('aria-busy')) fechar(); } }, 'Voltar'), sim])]));
    veu.appendChild(f);
    veu.addEventListener('click', function (e) { if (e.target === veu && !sim.hasAttribute('aria-busy')) fechar(); });
    document.addEventListener('keydown', tecla);
    principalMain.appendChild(veu);
    conferir();
    (entrada || sim).focus();
  }
  // Não deu para carregar: sem internet neste aparelho, ou o servidor não respondeu.
  function falhou(r, tentar) {
    var semRede = r.motivo === 'sem_internet';
    mostrar([h('div', { class: 'bloco falhou', role: 'alert' }, [icone('i-warning-circle'),
      h('p', { class: 'falhou__titulo' }, semRede ? 'Sem internet neste aparelho' : 'Não deu para carregar agora'),
      h('p', null, semRede ? 'É a internet deste aparelho, não o servidor. A tela aparece quando a conexão voltar.' : 'O servidor não respondeu. O Hoje diz desde quando.')])]);
    principal('Tentar de novo', tentar);
  }
  // O que a tela mostra ao abrir: carrega, desenha, e "Tentar de novo" quando não deu.
  function abrir(ler, desenhar) {
    var tentar = function () { esperar(); ler().then(function (r) { if (r.ok) desenhar(r); else falhou(r, tentar); }); };
    tentar();
    return tentar;
  }
  var param = function (n) { return new URLSearchParams(location.search).get(n) || ''; };

  // "Sair" (este aparelho) e "Sair de todos os aparelhos" (workflow 75).
  function sair(b, todos) {
    if (b.hasAttribute('aria-busy')) return;
    T.tela.ocupado(b, true, 'Saindo');
    var l = A.lembrado();
    T.chamar('admin/sair', { todos: todos, lembranca: '' }, { token: s.token }).then(function (r) {
      T.tela.ocupado(b, false);
      if (todos && !r.ok && r.motivo !== 'sem_sessao') { recado(A.erroDe(r)); return; }
      // "Sair de todos" esquece também este aparelho no servidor; aqui, a lembrança sai junto.
      T.gravar(A.SESSAO, null);
      if (todos && l) T.gravar(A.LEMBRADO, null);
      location.replace('entrar.html');
    });
  }

  var TELAS = {};

  // ---------- AH: Hoje do administrador ----------
  TELAS.AH = function () {
    var relogio = null;
    $('sair').addEventListener('click', function () { sair($('sair'), false); });
    function tentar() {
      clearTimeout(relogio); tirarRecado(); esperar();
      lerTela('hoje').then(function (r) {
        if (r.ok) { desenhar(r); return; }
        if (r.motivo === 'sem_internet') { falhou(r, tentar); return; }
        servidorFora();
      });
    }
    // O servidor não respondeu (o n8n ou o Postgres, DEC-110): isso vem antes de tudo, com a última vez que respondeu.
    function servidorFora() {
      var ultima = T.ler(RESPONDEU);
      mostrar([
        aviso('risco', 'i-warning-circle', 'O servidor não respondeu às ' + hora(new Date()),
          (valida(ultima) ? 'A última resposta foi ' + quando(ultima, true) + ', guardada neste aparelho.' : 'Este aparelho ainda não guardou nenhuma resposta do servidor.')
          + ' Sem o servidor, o app das pessoas também não salva nada novo.', 'alert'),
        bloco('O que dá para fazer', [h('p', null, 'Abrir o painel do Dokploy e ver se o n8n e o Postgres estão rodando: o Postgres guarda o banco do n8n e o do app. A área tenta de novo sozinha a cada minuto.')]),
        h('p', { class: 'texto-2' }, 'Os números, as falhas e as rotinas aparecem quando o servidor responder.'),
      ]);
      principal('Tentar de novo', tentar);
      relogio = setTimeout(tentar, 60000);
    }
    function desenhar(r) {
      var nos = [], rot = r.rotinas || [], e = r.espera || {}, n = r.numeros || {}, m = r.mes || {};
      // 1. As rotinas: a que passou de 26 horas sem rodar vem em destaque.
      var atrasadas = rot.filter(function (x) { return x.atrasada; });
      atrasadas.forEach(function (x) {
        nos.push(aviso('risco', 'i-clock', nomeRotina(x.workflow) + ': parada há ' + pl(horasDesde(x.ultima), 'hora', 'horas'),
          'A última rodada foi ' + quando(x.ultima, true) + '. Ela não deu erro: só parou. Confira no n8n.', 'alert'));
      });
      var outras = rot.filter(function (x) { return !x.atrasada; });
      if (!rot.length) nos.push(bloco('As rotinas', [lista([linha({ icone: 'i-info', titulo: 'Nenhuma rotina marcou a rodada ainda', sub: 'Cada rotina aparece aqui depois da primeira rodada' })])]));
      else if (!atrasadas.length) {
        var ult = rot.slice().sort(function (a, b) { return Date.parse(b.ultima) - Date.parse(a.ultima); })[0];
        nos.push(bloco('As rotinas', [lista([linha({ href: 'sistema.html', icone: 'i-check-circle', titulo: 'Todas rodaram no tempo certo', sub: 'A última: ' + nomeRotina(ult.workflow) + ', ' + quando(ult.ultima) })])]));
      } else if (outras.length) {
        nos.push(bloco('As outras rotinas', [lista(outras.map(function (x) { return linha({ icone: 'i-check-circle', titulo: nomeRotina(x.workflow), sub: maiuscula(quando(x.ultima)) }); }))]));
      }
      // 2. O que espera o Jean, e a ação principal: a primeira delas.
      var espera = [], primeira = null;
      var falhas = Number(e.falhas_abertas) || 0, pedidos = Number(e.pedidos_acesso) || 0, rascunhos = Number(e.textos_rascunho) || 0, revisoes = Number(e.protocolos_revisao) || 0;
      if (falhas) { espera.push(linha({ href: 'falhas.html', icone: 'i-warning-circle', titulo: pl(falhas, 'falha sem resolver', 'falhas sem resolver'), sub: 'O workflow, o tipo do erro e quando' })); primeira = primeira || ['Abrir as falhas', 'falhas.html']; }
      if (pedidos) { espera.push(linha({ href: 'pedidos.html', icone: 'i-user-circle', titulo: pl(pedidos, 'pedido de acesso', 'pedidos de acesso'), sub: 'Aceitar ou recusar cada um' })); primeira = primeira || ['Abrir os pedidos de acesso', 'pedidos.html']; }
      if (rascunhos) { espera.push(linha({ href: 'textos.html', icone: 'i-text-aa', titulo: pl(rascunhos, 'texto fixo em rascunho', 'textos fixos em rascunho'), sub: 'Esperando publicação' })); primeira = primeira || ['Abrir os textos fixos', 'textos.html']; }
      if (revisoes) { espera.push(linha({ href: 'protocolos.html', icone: 'i-first-aid-kit', titulo: pl(revisoes, 'protocolo com a revisão anual vencendo', 'protocolos com a revisão anual vencendo'), sub: 'Nos próximos 30 dias · a revisão é um PR no GitHub' })); primeira = primeira || ['Abrir os protocolos', 'protocolos.html']; }
      nos.push(bloco('Espera por você', espera.length ? [lista(espera)] : [h('p', null, 'Nada esperando: nenhuma falha, nenhum pedido de acesso, nenhum texto para publicar.')]));
      // 3. Os números do dia e o mês.
      nos.push(bloco('Os números de hoje', [h('div', { class: 'metas' }, [
        meta('Ativas na semana', num(numero(n.ativas_semana))), meta('Contas novas na semana', num(numero(n.novas_semana))), meta('Pausadas', num(numero(n.pausadas)))])]));
      var custoSub = [num(usd(m.custo_usd)), ' no mês'];
      if (m.custo_por_ativa_usd !== null && m.custo_por_ativa_usd !== undefined) custoSub.push(' · ', num(usd(m.custo_por_ativa_usd)), ' por pessoa ativa');
      nos.push(bloco(mesAgora(), [lista([
        linha({ icone: 'i-user-circle', titulo: 'Pedidos de acesso', sub: pl(m.aceitos, 'aceito', 'aceitos') + ' · ' + pl(m.recusados, 'recusado', 'recusados') }),
        linha({ icone: 'i-calendar', titulo: 'Contas criadas', sub: [num(numero(m.contas))] }),
        linha({ href: 'custo.html', icone: 'i-sparkle', titulo: 'Custo de IA', sub: custoSub })])]));
      // 4. Os alertas de segurança, só em número; enquanto não existem, a área diz que ainda não há (DEC-157).
      nos.push(bloco('Alertas de segurança da semana', [lista([r.seguranca === null || r.seguranca === undefined
        ? linha({ href: 'seguranca.html', icone: 'i-shield-check', titulo: 'Ainda não há alertas para contar', sub: 'Entram com as regras de segurança da Dani, sempre somados e sem pessoa' })
        : linha({ href: 'seguranca.html', icone: 'i-shield-check', titulo: 'Alertas somados', sub: 'Sem pessoa, só o número por tipo' })])]));
      // 5. O Modo profissional.
      nos.push(bloco('Modo profissional', [lista([linha({ href: 'profissional.html', icone: 'i-lock', titulo: r.modo_profissional ? 'Ligado' : 'Desligado', sub: 'Ligar e desligar pede o nome digitado' })])]));
      // 6. As áreas. Relógios ainda não tem tela.
      nos.push(bloco('As áreas', [lista([
        linha({ href: 'pessoas.html', icone: 'i-user-circle', titulo: 'Pessoas', sub: 'Buscar pelo e-mail · filtros' }),
        linha({ href: 'pedidos.html', icone: 'i-user-circle', titulo: 'Pedidos de acesso', sub: pedidos ? pl(pedidos, 'esperando', 'esperando') : 'Nenhum esperando' }),
        linha({ href: 'custo.html', icone: 'i-sparkle', titulo: 'Custo de IA', sub: usd(m.custo_usd) + ' no mês' }),
        linha({ href: 'falhas.html', icone: 'i-warning-circle', titulo: 'Falhas', sub: falhas ? pl(falhas, 'sem resolver', 'sem resolver') : 'Nenhuma sem resolver' }),
        linha({ href: 'seguranca.html', icone: 'i-shield-check', titulo: 'Segurança das pessoas', sub: 'Só números, sem ninguém' }),
        linha({ href: 'textos.html', icone: 'i-text-aa', titulo: 'Textos fixos', sub: rascunhos ? pl(rascunhos, 'rascunho esperando publicação', 'rascunhos esperando publicação') : 'Mensagens de segurança e palavras de risco' }),
        linha({ href: 'protocolos.html', icone: 'i-first-aid-kit', titulo: 'Protocolos', sub: 'O que vale hoje e as Amostras · aprovar é no GitHub' }),
        linha({ icone: 'i-heartbeat', titulo: 'Relógios', sub: 'Chega em breve, com a Polar e a Zepp', desligada: true }),
        linha({ href: 'sistema.html', icone: 'i-gear', titulo: 'Sistema', sub: 'Rotinas, entrada e aparelhos, chaves' })])]));
      mostrar(nos);
      if (primeira) principal(primeira[0], primeira[1]); else principal(null);
    }
    tentar();
  };

  // ---------- AQ: Pedidos de acesso ----------
  TELAS.AQ = function () {
    var tentar = abrir(function () { return lerTela('pedidos'); }, desenhar);
    function desenhar(r) {
      var pedidos = r.pedidos || [];
      if (!pedidos.length) { mostrar([vazio('i-check-circle', 'Nenhum pedido esperando.', 'Quando alguém confirmar o pedido pelo site, ele aparece aqui e no Hoje.')]); return; }
      var nos = [h('p', { class: 'texto-2' }, 'Do mais antigo para o mais novo, só o e-mail e quando foi confirmado. "Aceitar" manda o e-mail de aceite na hora; "Recusar" pede confirmação.')];
      pedidos.forEach(function (p) { nos.push(item(p)); });
      if ((Number(r.total) || 0) > pedidos.length) nos.push(h('p', { class: 'texto-2' }, 'Aqui estão os ' + numero(pedidos.length) + ' mais antigos. Os outros aparecem quando estes forem respondidos.'));
      mostrar(nos);
    }
    function sumir(el) { el.remove(); if (!corpo.querySelector('.bloco')) tentar(); }
    function item(p) {
      var el;
      var aceitar = botao('Aceitar', 'botao--contorno', function () {
        if (aceitar.hasAttribute('aria-busy')) return;
        T.tela.ocupado(aceitar, true, 'Aceitando');
        fazer('aceitar_pedido', { id: p.id }).then(function (r) {
          T.tela.ocupado(aceitar, false);
          if (r.ok) { sumir(el); recado('Pedido aceito. O e-mail de aceite saiu.'); return; }
          // O e-mail não saiu: o pedido volta para a lista (DEC-157).
          if (r.motivo === 'email_falhou') { recado('Não deu para mandar o e-mail de aceite. Tente de novo em alguns minutos.'); return; }
          if (r.motivo === 'pedido_nao_esta_esperando') sumir(el);
          recado(erroDe(r));
        });
      });
      var recusar = botao('Recusar', 'botao--texto', function () {
        janela({ titulo: 'Recusar o pedido de ' + p.email + '?', perigo: true, acao: 'Recusar', ocupado: 'Recusando',
          texto: ['A pessoa recebe um e-mail curto, sem motivo. O e-mail dela sai do Toada na hora, e ela pode pedir de novo daqui a 30 dias.'],
          fazer: function () {
            return fazer('recusar_pedido', { id: p.id }).then(function (r) {
              if (r.ok) return { texto: 'Pedido recusado. O e-mail saiu.' };
              // O pedido fica recusado mesmo sem o e-mail (o endereço já saiu do banco); a falha vai para Falhas.
              if (r.motivo === 'email_falhou') return { texto: 'Pedido recusado, mas o e-mail não saiu. A falha ficou em Falhas.' };
              if (r.motivo === 'pedido_nao_esta_esperando') return { texto: erroDe(r) };
              return { erro: erroDe(r) };
            });
          },
          depois: function (r) { sumir(el); recado(r.texto); },
        });
      });
      el = bloco(p.email, [h('p', { class: 'texto-2' }, 'Confirmado ' + quando(p.confirmado_em, true)), h('div', { class: 'acoes' }, [recusar, aceitar])]);
      return el;
    }
  };

  // ---------- AP: Pessoas ----------
  TELAS.AP = function () {
    var form = $('busca-form'), busca = $('busca');
    function buscar() {
      var b = busca.value.trim().toLowerCase(), f = (form.querySelector('input[name="filtro"]:checked') || {}).value || '';
      tirarRecado(); esperar(); principal('Buscar', buscar);
      lerTela('pessoas', { busca: b, filtro: f }).then(function (r) {
        if (!r.ok) { falhou(r, buscar); return; }
        var p = r.pessoas || [];
        // O e-mail inteiro de uma conta só abre a ficha direto.
        if (b.indexOf('@') > 0 && p.length === 1 && p[0].email === b) { location.href = 'pessoa.html?id=' + encodeURIComponent(p[0].id); return; }
        if (!p.length) {
          mostrar([b ? vazio('i-magnifying-glass', 'Nenhuma conta com este e-mail', 'Confira a grafia. A busca acha o e-mail inteiro ou um pedaço dele.')
            : f ? vazio('i-magnifying-glass', 'Nenhuma conta neste filtro', null) : vazio('i-user-circle', 'Nenhuma conta ainda', 'As contas aparecem aqui quando as pessoas aceitas criarem a conta.')]);
        } else {
          mostrar([h('p', { class: 'texto-2' }, p.length >= 50 ? 'As 50 primeiras pela ordem do e-mail. Para achar outra, busque pelo e-mail.' : pl(p.length, 'conta', 'contas') + '.'),
            lista(p.map(function (x) {
              return linha({ href: 'pessoa.html?id=' + encodeURIComponent(x.id), icone: 'i-user-circle', titulo: x.email,
                sub: [FAIXA[x.faixa] || 'Sem a idade', ESTADO[x.estado] || x.estado, x.ultimo_uso ? 'último uso ' + quando(x.ultimo_uso) : 'ainda não usou'].join(' · ') });
            }))]);
        }
        principal('Buscar', buscar);
      });
    }
    form.addEventListener('submit', function (e) { e.preventDefault(); buscar(); });
    Array.prototype.forEach.call(form.querySelectorAll('input[name="filtro"]'), function (r) { r.addEventListener('change', buscar); });
    buscar();
  };

  // ---------- AP2: Ficha da pessoa ----------
  TELAS.AP2 = function () {
    var id = param('id');
    if (!/^[0-9a-f-]{36}$/i.test(id)) { location.replace('pessoas.html'); return; }
    var p = null;
    function ficha(depois) {
      cabecalho('Pessoas', 'pessoas.html', 'Ficha');
      esperar();
      lerTela('pessoa', { id: id }).then(function (r) {
        if (!r.ok && (r.motivo === 'sem_pessoa' || r.motivo === 'pedido_invalido')) { mostrar([vazio('i-user-circle', 'Esta conta não existe mais', 'Ela pode ter sido apagada depois da exclusão.')]); return; }
        if (!r.ok) { falhou(r, function () { ficha(); }); return; }
        p = r; desenhar(); if (depois) depois();
      });
    }
    function desenhar() {
      var nos = [], u = p.uso || {};
      if (p.estado === 'pausada') nos.push(aviso('atencao', 'i-lock', 'Acesso pausado ' + quando(p.pausada_em, true),
        (p.pausa_motivo ? 'Motivo: ' + p.pausa_motivo + '. ' : '') + 'Nada foi apagado: a pessoa continua vendo tudo, baixando os dados e podendo excluir a conta.'));
      if (p.estado === 'excluindo') nos.push(aviso('risco', 'i-trash', 'Conta sendo excluída',
        (p.apagar_em ? 'Os dados saem em ' + data(p.apagar_em) + '. ' : '') + 'Até lá, a pessoa pode desfazer pelo e-mail.'));
      if (p.estado === 'aguardando_responsavel') nos.push(aviso('atencao', 'i-clock', 'Aguardando o responsável', 'De 14 a 17, a conta abre quando o responsável confirmar o vínculo.'));
      nos.push(bloco('Conta', [lista([
        linha({ icone: 'i-user-circle', titulo: p.email, sub: (p.nome ? p.nome + ' · ' : '') + (FAIXA[p.faixa] || 'Sem a idade') }),
        linha({ icone: 'i-calendar', titulo: 'Conta desde ' + data(p.criada_em), sub: 'Último uso: ' + (p.ultimo_uso ? quando(p.ultimo_uso) : 'ainda não usou') })])]));
      nos.push(bloco('Acesso', [h('p', null, p.aceito_em ? 'Pedido de acesso aceito em ' + data(p.aceito_em) + '.' : 'Conta de antes dos pedidos de acesso.')]));
      nos.push(bloco('Uso', [lista([
        linha({ icone: 'i-scales', titulo: 'Pesagens', sub: [num(numero(u.pesagens))] }),
        linha({ icone: 'i-chat-circle', titulo: 'Mensagens com a Dani', sub: [num(numero(u.mensagens_ia_mes)), ' no mês'] })]),
        h('p', { class: 'texto-2' }, 'Só a contagem: nunca o que foi registrado nem a conversa.')]));
      nos.push(bloco('Custo de IA', [h('p', null, [num(usd(p.custo_mes_usd)), ' no mês'])]));
      // As ações: até 3 à vista; a exclusão fica em "Mais", no fim e separada.
      var acoes = [];
      if (p.estado === 'ativa') acoes.push(botao('Pausar o acesso', 'botao--contorno', pausar));
      if (p.estado === 'pausada') acoes.push(botao('Mandar os dados ao e-mail', 'botao--contorno', function () { mandarDados(this); }));
      if (p.estado !== 'excluindo') acoes.push(botao('Mais', 'botao--contorno', mais));
      if (acoes.length) nos.push(h('div', { class: 'acoes' }, acoes));
      mostrar(nos);
      if (p.estado === 'pausada') principal('Reativar o acesso', reativar);
      else if (p.estado === 'excluindo') principal(null);
      else principal('Mandar os dados ao e-mail', function () { mandarDados(this); });
    }
    // Nível 1: o botão diz o que faz. O arquivo vai só ao e-mail da própria conta (DEC-157).
    function mandarDados(b) {
      if (b.hasAttribute('aria-busy')) return;
      T.tela.ocupado(b, true, 'Mandando');
      fazer('mandar_dados', { id: id }).then(function (r) {
        T.tela.ocupado(b, false);
        if (r.ok) { recado('Os dados foram ao e-mail da pessoa. Ficou no registro.'); return; }
        if (r.motivo === 'email_falhou') { recado('O e-mail com os dados não saiu. Tente de novo em alguns minutos.'); return; }
        recado(erroDe(r)); if (r.motivo === 'estado_nao_permite') ficha();
      });
    }
    // Nível 2, com o motivo (DEC-090, sem a cobrança, DEC-150).
    function pausar() {
      janela({ titulo: 'Pausar o acesso de ' + p.email + '?', perigo: true, acao: 'Pausar o acesso', ocupado: 'Pausando',
        texto: ['Nada é apagado: a pessoa continua vendo tudo, baixando os dados e podendo excluir a conta. Ela recebe um e-mail que diz que o acesso foi pausado.'],
        campo: { rotulo: 'Motivo (só você vê, na ficha)', max: 200 },
        fazer: function (motivo) {
          return fazer('pausar', { id: id, motivo: motivo }).then(function (r) {
            if (r.ok) return { texto: 'Acesso pausado. Ficou no registro.' };
            if (r.motivo === 'email_falhou') return { texto: 'Acesso pausado, mas o e-mail para a pessoa não saiu. A falha ficou em Falhas.' };
            if (r.motivo === 'motivo_invalido') return { erro: 'Escreva o motivo, com até 200 letras.' };
            if (r.motivo === 'estado_nao_permite') return { texto: erroDe(r) };
            return { erro: erroDe(r) };
          });
        },
        depois: function (r) { ficha(function () { recado(r.texto); }); },
      });
    }
    function reativar() {
      janela({ titulo: 'Reativar o acesso de ' + p.email + '?', acao: 'Reativar o acesso', ocupado: 'Reativando',
        texto: ['A conta deixa de estar pausada. A pessoa recebe um e-mail que diz que o acesso foi reativado.']
          .concat(p.faixa === '14-17' ? ['De 14 a 17, sem o responsável confirmado, a conta volta a esperar por ele.'] : []),
        fazer: function () {
          return fazer('reativar', { id: id }).then(function (r) {
            // De 14 a 17 sem o responsável confirmado, a conta volta a aguardar o responsável (estado devolvido pelo servidor).
            var fim = r.estado === 'aguardando_responsavel' ? ' A conta está aguardando o responsável.' : '';
            if (r.ok) return { texto: 'Acesso reativado.' + fim + ' Ficou no registro.' };
            if (r.motivo === 'email_falhou') return { texto: 'Acesso reativado, mas o e-mail para a pessoa não saiu. A falha ficou em Falhas.' + fim };
            if (r.motivo === 'estado_nao_permite') return { texto: erroDe(r) };
            return { erro: erroDe(r) };
          });
        },
        depois: function (r) { ficha(function () { recado(r.texto); }); },
      });
    }
    // "Mais": o raro e sem volta, longe do uso de todo dia.
    function mais() {
      tirarRecado();
      cabecalho('Ficha', function () { desenharFicha(); }, 'Mais ações');
      mostrar([h('p', { class: 'texto-2' }, p.email),
        h('div', { class: 'perigo' }, [botao('Excluir a conta, a pedido da pessoa', 'botao--perigo', excluir, 'i-trash')])]);
      principal(null);
      window.scrollTo(0, 0);
    }
    function desenharFicha() { cabecalho('Pessoas', 'pessoas.html', 'Ficha'); desenhar(); window.scrollTo(0, 0); }
    // Nível 3: digitar EXCLUIR. É a mesma exclusão do workflow 14: o e-mail com o "Desfazer" sai antes de encerrar as
    // sessões, e, se ele não sai, o pedido é desfeito (DEC-135, DEC-157).
    function excluir() {
      cabecalho('Mais ações', mais, 'Excluir a conta');
      var caixa = campo({ id: 'confirma', rotulo: 'Para confirmar, digite EXCLUIR', max: 20, maiuscula: true });
      var entrada = caixa.querySelector('.campo__entrada');
      mostrar([h('p', null, 'Só a pedido da pessoa. A conta entra em exclusão: ela recebe um e-mail com o "Desfazer", que vale 7 dias, e sai de todos os aparelhos. Depois disso, a conta e todos os dados são apagados, sem volta.'),
        h('p', { class: 'texto-2' }, 'Conta: ' + p.email), caixa]);
      var b = principal('Excluir a conta', function () {
        if (b.hasAttribute('aria-busy') || b.disabled) return;
        T.tela.ocupado(b, true, 'Excluindo');
        fazer('excluir_pessoa', { id: id, confirmacao: 'EXCLUIR' }).then(function (r) {
          T.tela.ocupado(b, false); conferir();
          if (r.ok) { ficha(function () { recado('Exclusão pedida. A pessoa recebeu o e-mail com o "Desfazer".'); }); return; }
          if (r.motivo === 'email_falhou') { ficha(function () { recado('O e-mail com o "Desfazer" não saiu, então a exclusão foi desfeita. Tente de novo em alguns minutos.'); }); return; }
          T.tela.mostrarErro(entrada, r.motivo === 'confirmacao_errada' ? 'Digite EXCLUIR para confirmar.' : erroDe(r));
        });
      }, { perigo: true, icone: 'i-trash' });
      var conferir = function () { if (!b.hasAttribute('aria-busy')) b.disabled = !igual(entrada.value, 'EXCLUIR'); };
      entrada.addEventListener('input', conferir); conferir();
      window.scrollTo(0, 0); entrada.focus();
    }
    ficha();
  };

  // ---------- AI: Custo de IA (o preço por modelo e o dólar, nível 2) ----------
  TELAS.AI = function () {
    var c = null;
    function custo(depois) {
      cabecalho('Hoje', 'index.html', 'Custo de IA');
      esperar();
      lerTela('custo').then(function (r) {
        if (!r.ok) { falhou(r, function () { custo(); }); return; }
        c = r; desenhar(); if (depois) depois();
      });
    }
    function barras(mapa, nomes) {
      var total = Object.keys(mapa).reduce(function (t, k) { return t + Number(mapa[k] || 0); }, 0);
      if (!total) return [h('p', { class: 'texto-2' }, 'Ainda sem custo calculado neste mês.')];
      return Object.keys(mapa).sort(function (a, b) { return mapa[b] - mapa[a]; }).map(function (k) {
        var parte = Math.round(Number(mapa[k]) / total * 100);
        return meta(nomes ? nomes[k] || k : k, [num(usd(mapa[k])), ' · ' + parte + '%'], parte);
      });
    }
    function desenhar() {
      var nos = [];
      if (Number(c.sem_preco) > 0) nos.push(aviso('atencao', 'i-warning', pl(c.sem_preco, 'modelo sem preço', 'modelos sem preço'),
        'As chamadas sem preço ficam fora do custo até você pôr o preço em "Preço por milhão de tokens".'));
      var metas = [meta('Total', num(usd(c.total_usd)))];
      if (c.dolar) metas.push(meta('Em real', num(brl(c.total_brl))));
      if (c.por_ativa_usd !== null && c.por_ativa_usd !== undefined) metas.push(meta('Por pessoa ativa', num(usd(c.por_ativa_usd))));
      nos.push(bloco(mesAgora() + ', até hoje', [h('div', { class: 'metas' }, metas),
        h('p', { class: 'texto-2' }, (c.dolar ? 'Cotação usada: US$ 1 = R$ ' + numero(c.dolar, 2) + '. ' : 'Sem a cotação do dólar, o custo aparece só em dólar. ')
          + 'A conta usa os tokens que a Anthropic devolve em cada resposta (a entrada, a leitura e a escrita no cache e a saída), com o preço do dia.'),
        botao(c.dolar ? 'Mudar o dólar' : 'Pôr o dólar', 'botao--texto', dolar)]));
      nos.push(bloco('Por função', barras(c.por_funcao || {}, FUNCAO)));
      nos.push(bloco('Por modelo', barras(c.por_modelo || {}).concat([botao('Preço por milhão de tokens', 'botao--texto', function () { preco(''); })])));
      var cm = c.cache_mes || {};
      nos.push(bloco('O cache do mês', [h('div', { class: 'metas' }, [meta('Lidos do cache', num(pl(cm.leitura, 'token', 'tokens'))),
        meta('Escritos no cache', num(pl(cm.escrita, 'token', 'tokens'))), meta('Sem cache', num(pl(cm.entrada, 'token', 'tokens')))]),
        h('p', { class: 'texto-2' }, 'Só a soma do mês, sem pessoa. Com o cache funcionando, os lidos do cache passam dos escritos.')]));
      var semanas = (c.por_semana || []).map(function (w) {
        var ini = new Date(w.semana + 'T12:00:00Z'), fim = new Date(ini.getTime() + 6 * 86400000);
        return linha({ titulo: diaMes(ini) + ' a ' + diaMes(fim), sub: [num(usd(w.usd))] });
      });
      nos.push(bloco('Por semana', semanas.length ? [lista(semanas)] : [h('p', { class: 'texto-2' }, 'Ainda sem custo nas últimas 8 semanas.')]));
      mostrar(nos);
      principal('Abrir quem mais gasta', 'custo-pessoas.html');
    }
    var voltarCusto = function () { cabecalho('Hoje', 'index.html', 'Custo de IA'); desenhar(); window.scrollTo(0, 0); };
    var numeroCerto = function (t, max) { var v = String(t || '').trim().replace(',', '.'); return new RegExp('^[0-9]{1,' + max + '}(\\.[0-9]{1,4})?$').test(v) ? v : null; };
    // O preço de um modelo, em dólar por milhão de tokens (entrada, leitura e escrita no cache, e saída).
    function preco(modelo) {
      tirarRecado();
      cabecalho('Custo de IA', voltarCusto, 'Preço dos modelos');
      var precos = c.precos || [];
      var conhecidos = precos.map(function (x) { return x.modelo; }).concat(Object.keys(c.por_modelo || {})).filter(function (m, i, a) { return a.indexOf(m) === i; });
      var atual = precos.filter(function (x) { return x.modelo === modelo; })[0] || {};
      var cm = campo({ id: 'modelo', rotulo: 'Modelo', ajuda: 'O nome como a Anthropic escreve.', valor: modelo, max: 60, lista: 'modelos' });
      var ce = campo({ id: 'entrada', rotulo: 'Entrada (US$ por milhão)', modo: 'decimal', valor: decimal(atual.entrada), max: 12 });
      var cc = campo({ id: 'cache', rotulo: 'Leitura do cache (US$ por milhão)', ajuda: 'Vazio: o mesmo preço da entrada.', modo: 'decimal', valor: decimal(atual.cache), max: 12 });
      var cw = campo({ id: 'cache-escrita', rotulo: 'Escrita no cache (US$ por milhão)', ajuda: 'Vazio: o mesmo preço da entrada.', modo: 'decimal', valor: decimal(atual.cache_escrita), max: 12 });
      var cs = campo({ id: 'saida', rotulo: 'Saída (US$ por milhão)', modo: 'decimal', valor: decimal(atual.saida), max: 12 });
      var nos = [h('p', { class: 'texto-2' }, 'Mude quando a Anthropic mudar o preço. Vale para as contas daqui em diante e fica no registro.')];
      if (precos.length) nos.push(lista(precos.map(function (x) {
        return linha({ clique: function () { preco(x.modelo); }, titulo: x.modelo,
          sub: 'Entrada ' + decimal(x.entrada) + ' · leitura do cache ' + (x.cache === null || x.cache === undefined ? 'igual' : decimal(x.cache))
            + ' · escrita ' + (x.cache_escrita === null || x.cache_escrita === undefined ? 'igual' : decimal(x.cache_escrita)) + ' · saída ' + decimal(x.saida) + ' · desde ' + data(x.mudado_em) });
      })));
      nos.push(h('datalist', { id: 'modelos' }, conhecidos.map(function (m) { return h('option', { value: m }); })), cm, ce, cc, cw, cs);
      mostrar(nos);
      var em = $('modelo'), ee = $('entrada'), ec = $('cache'), ew = $('cache-escrita'), es = $('saida');
      em.addEventListener('change', function () {
        var x = precos.filter(function (y) { return y.modelo === em.value.trim().toLowerCase(); })[0];
        if (x) { ee.value = decimal(x.entrada); ec.value = decimal(x.cache); ew.value = decimal(x.cache_escrita); es.value = decimal(x.saida); }
      });
      principal('Salvar', function () {
        var m = em.value.trim().toLowerCase(), e = numeroCerto(ee.value, 5), s2 = numeroCerto(es.value, 5), k = ec.value.trim() === '' ? '' : numeroCerto(ec.value, 5), w = ew.value.trim() === '' ? '' : numeroCerto(ew.value, 5);
        if (!/^[a-z0-9._-]{1,60}$/.test(m)) { T.tela.mostrarErro(em, 'Confira o nome: letras, números, ponto e hífen, como a Anthropic escreve.'); em.focus(); return; }
        if (e === null) { T.tela.mostrarErro(ee, 'Escreva o preço com até 4 casas depois da vírgula, como 2,00.'); ee.focus(); return; }
        if (k === null) { T.tela.mostrarErro(ec, 'Escreva o preço com até 4 casas depois da vírgula, ou deixe vazio.'); ec.focus(); return; }
        if (w === null) { T.tela.mostrarErro(ew, 'Escreva o preço com até 4 casas depois da vírgula, ou deixe vazio.'); ew.focus(); return; }
        if (s2 === null) { T.tela.mostrarErro(es, 'Escreva o preço com até 4 casas depois da vírgula, como 10,00.'); es.focus(); return; }
        janela({ titulo: 'Salvar o preço de ' + m + '?', acao: 'Salvar', ocupado: 'Salvando',
          texto: ['Entrada US$ ' + decimal(e) + ', leitura do cache ' + (k === '' ? 'o mesmo da entrada' : 'US$ ' + decimal(k)) + ', escrita no cache ' + (w === '' ? 'o mesmo da entrada' : 'US$ ' + decimal(w)) + ' e saída US$ ' + decimal(s2) + ' por milhão de tokens. O custo de IA passa a ser calculado com ele a partir da próxima conta do dia; o que já foi calculado fica como estava.'],
          fazer: function () {
            return fazer('mudar_preco', { modelo: m, entrada: e, saida: s2, cache: k, cache_escrita: w }).then(function (r) {
              return r.ok ? r : { erro: r.motivo === 'preco_invalido' ? 'Confira o nome e os números: até 4 casas depois da vírgula.' : erroDe(r) };
            });
          },
          depois: function () { custo(function () { recado('Preço salvo. Ficou no registro.'); }); window.scrollTo(0, 0); },
        });
      });
      window.scrollTo(0, 0);
    }
    // Quantos reais vale um dólar, para o custo aparecer também em real.
    function dolar() {
      tirarRecado();
      cabecalho('Custo de IA', voltarCusto, 'O dólar');
      mostrar([h('p', { class: 'texto-2' }, 'Quantos reais vale um dólar, para o custo aparecer também em real. Vale também para o mês de agora e fica no registro.'),
        campo({ id: 'em-real', rotulo: 'US$ 1 em reais', modo: 'decimal', valor: decimal(c.dolar), max: 9 })]);
      var e = $('em-real');
      principal('Salvar', function () {
        var v = numeroCerto(e.value, 3);
        if (v === null || Number(v) <= 0) { T.tela.mostrarErro(e, 'Escreva a cotação com até 4 casas depois da vírgula, como 5,40.'); e.focus(); return; }
        janela({ titulo: 'Salvar US$ 1 = R$ ' + decimal(v) + '?', acao: 'Salvar', ocupado: 'Salvando',
          texto: ['O custo em real passa a usar esta cotação, também no mês de agora.'],
          fazer: function () { return fazer('mudar_dolar', { em_real: v }).then(function (r) { return r.ok ? r : { erro: r.motivo === 'dolar_invalido' ? 'Confira a cotação: até 4 casas depois da vírgula.' : erroDe(r) }; }); },
          depois: function () { custo(function () { recado('Cotação salva. Ficou no registro.'); }); window.scrollTo(0, 0); },
        });
      });
      window.scrollTo(0, 0); e.focus();
    }
    custo();
  };

  // ---------- AI2: Por pessoa ----------
  TELAS.AI2 = function () {
    abrir(function () { return lerTela('custo_pessoas'); }, function (r) {
      var p = r.pessoas || [];
      if (!p.length) { mostrar([vazio('i-sparkle', 'Ainda sem custo neste mês', 'As pessoas aparecem aqui depois da conta do dia, às 4h10.')]); return; }
      mostrar([h('p', { class: 'texto-2' }, 'As que mais gastaram em ' + mesAgora().toLowerCase() + '. Só a contagem de fotos e de mensagens, nunca o conteúdo.'),
        lista(p.map(function (x) {
          return linha({ href: 'pessoa.html?id=' + encodeURIComponent(x.id), icone: 'i-user-circle', titulo: x.email,
            sub: [num(usd(x.usd)), ' · ' + pl(x.fotos, 'foto', 'fotos') + ' · ' + pl(x.mensagens, 'mensagem', 'mensagens')] });
        }))]);
    });
  };

  // ---------- AF: Falhas ----------
  TELAS.AF = function () {
    abrir(function () { return lerTela('falhas'); }, function (r) {
      var abertas = (r.falhas || []).filter(function (f) { return !f.resolvida_em; }), resolvidas = (r.falhas || []).filter(function (f) { return f.resolvida_em; });
      var nos = [];
      if (abertas.length) nos.push(bloco('Sem resolver', [lista(abertas.map(function (f) {
        return linha({ href: 'falha.html?id=' + encodeURIComponent(f.id), icone: 'i-warning-circle', titulo: nomeWorkflow(f),
          sub: tipoFalha(f.tipo) + ' · ' + quando(f.ultima_em) + ' · ' + (Number(f.vezes) > 1 ? 'repetiu ' + pl(f.vezes, 'vez', 'vezes') : '1 vez') });
      }))]));
      else nos.push(vazio('i-check-circle', 'Nenhuma falha sem resolver', 'Quando um workflow falhar, aparece aqui e no Hoje. É o único lugar dos avisos de falha.'));
      if (resolvidas.length) nos.push(bloco('Resolvidas nos últimos 30 dias', [lista(resolvidas.map(function (f) {
        return linha({ icone: 'i-check-circle', titulo: nomeWorkflow(f), sub: tipoFalha(f.tipo) + ' · resolvida ' + quando(f.resolvida_em, true) });
      }))]));
      nos.push(h('p', { class: 'texto-2' }, 'Só o workflow, o tipo do erro, quando e quantas vezes. Nunca o conteúdo da execução.'));
      mostrar(nos);
      if (abertas.length) principal('Abrir a mais recente', 'falha.html?id=' + encodeURIComponent(abertas[0].id));
    });
  };

  // ---------- AF2: Uma falha ("Marcar como resolvida", nível 0, com "Desfazer") ----------
  TELAS.AF2 = function () {
    var id = param('id');
    if (!/^\d{1,18}$/.test(id)) { location.replace('falhas.html'); return; }
    function carregar(depois) {
      esperar();
      lerTela('falha', { id: id }).then(function (r) {
        if (!r.ok && (r.motivo === 'sem_falha' || r.motivo === 'pedido_invalido')) { mostrar([vazio('i-check-circle', 'Esta falha não está mais na lista', 'As resolvidas saem depois de 30 dias.')]); return; }
        if (!r.ok) { falhou(r, function () { carregar(); }); return; }
        desenhar(r); if (depois) depois();
      });
    }
    function desenhar(f) {
      cabecalho('Falhas', 'falhas.html', 'Workflow ' + ('0' + f.workflow).slice(-2));
      var nos = [];
      if (f.resolvida_em) nos.push(aviso('bom', 'i-check-circle', 'Resolvida ' + quando(f.resolvida_em, true), null));
      var vezes = Number(f.vezes) || 1;
      nos.push(lista([
        linha({ icone: 'i-gear', titulo: 'Workflow', sub: nomeWorkflow(f).replace(/^Workflow /, '') }),
        f.no ? linha({ icone: 'i-info', titulo: 'Onde', sub: f.no }) : null,
        linha({ icone: 'i-clock', titulo: 'Tipo do erro', sub: tipoFalha(f.tipo) }),
        linha({ icone: 'i-calendar', titulo: 'Quando', sub: vezes > 1 ? 'A primeira ' + quando(f.primeira_em, true) + ', a última ' + quando(f.ultima_em, true) + ' · ' + pl(vezes, 'vez', 'vezes') : maiuscula(quando(f.ultima_em)) + ' · 1 vez' })]));
      nos.push(h('p', { class: 'texto-2' }, 'O detalhe técnico, sem dado pessoal. Os dados da execução ficam no n8n.'));
      mostrar(nos);
      if (f.resolvida_em) { principal(null); return; }
      var b = principal('Marcar como resolvida', function () {
        if (b.hasAttribute('aria-busy')) return;
        T.tela.ocupado(b, true, 'Marcando');
        fazer('resolver_falha', { id: Number(id) }).then(function (r) {
          T.tela.ocupado(b, false);
          if (!r.ok) { recado(erroDe(r)); if (r.motivo === 'sem_falha') carregar(); return; }
          carregar(function () { recado('Falha marcada como resolvida.', desfazer); });
        });
      });
    }
    function desfazer() {
      fazer('reabrir_falha', { id: Number(id) }).then(function (r) {
        if (!r.ok) { recado(erroDe(r)); return; }
        carregar(function () { recado('Falha reaberta.'); });
      });
    }
    carregar();
  };

  // ---------- AS: Segurança das pessoas (só números; os alertas entram com o grupo 4) ----------
  TELAS.AS = function () {
    abrir(function () { return lerTela('seguranca'); }, function () {
      // Até o workflow 21 existir, o servidor devolve disponivel:false; depois, esta tela ganha os números por tipo.
      mostrar([vazio('i-shield-check', 'Ainda não há alertas para contar', 'Os alertas aparecem aqui somados por tipo, nunca ligados a uma pessoa.')]);
    });
  };

  // ---------- AT: Textos fixos ----------
  TELAS.AT = function () {
    abrir(function () { return lerTela('textos'); }, function (r) {
      var t = (r.textos || []).slice().sort(function (a, b) { return nomeTexto(a.chave, a.tipo).localeCompare(nomeTexto(b.chave, b.tipo), 'pt-BR', { numeric: true }); });
      if (!t.length) { mostrar([vazio('i-text-aa', 'Nenhum texto fixo no banco ainda', 'Os textos de segurança entram pelo banco; aqui você cria as versões novas e publica.')]); return; }
      mostrar([h('p', { class: 'texto-2' }, 'Mensagens de segurança e a lista de palavras de risco. Não são geradas pela IA: cada versão é escrita e publicada aqui.'),
        lista(t.map(function (x) {
          return linha({ href: 'texto.html?chave=' + encodeURIComponent(x.chave), icone: 'i-text-aa', titulo: nomeTexto(x.chave, x.tipo),
            sub: (x.versao_em_uso ? 'Versão ' + x.versao_em_uso + ' em uso' : 'Nenhuma versão publicada') + (x.rascunho ? ' · rascunho esperando' : '') +
              (Array.isArray(x.faixas) && x.faixas.length > 1 ? ' · ' + x.faixas.map(function (f) { return FAIXA_TEXTO[f] || f; }).join(' e ') : '') });
        }))]);
    });
  };

  // ---------- AT2: Texto e versões ("Nova versão" como rascunho; "Publicar", nível 3, digitando o nome do texto) ----------
  TELAS.AT2 = function () {
    var chave = param('chave');
    if (!/^[a-z0-9_.]{1,80}$/.test(chave)) { location.replace('textos.html'); return; }
    var versoes = [], nome = chave;
    var paragrafos = function (t) { return String(t || '').split(/\n+/).filter(Boolean).map(function (x) { return h('p', null, x); }); };
    function carregar(depois) {
      cabecalho('Textos fixos', 'textos.html', nome);
      esperar();
      lerTela('texto', { chave: chave }).then(function (r) {
        if (!r.ok) { falhou(r, function () { carregar(); }); return; }
        versoes = r.versoes || [];
        if (!versoes.length) { mostrar([vazio('i-text-aa', 'Este texto não existe', 'Volte para os textos fixos e escolha outro.')]); return; }
        nome = nomeTexto(chave, null);
        desenhar(); if (depois) depois();
      });
    }
    var publicadas = function () { return versoes.filter(function (v) { return v.estado === 'publicada'; }); };
    var proxima = function () { return publicadas().reduce(function (m, v) { return Math.max(m, v.versao); }, 0) + 1; };
    var faixas = function () { return versoes.map(function (v) { return v.faixa; }).filter(function (f, i, a) { return a.indexOf(f) === i; }); };
    function desenhar() {
      cabecalho('Textos fixos', 'textos.html', nome);
      var nos = [], varias = faixas().length > 1, emUso = {}, anteriores = [];
      publicadas().forEach(function (v) { if (!emUso[v.faixa]) emUso[v.faixa] = v; else anteriores.push(v); });
      Object.keys(emUso).forEach(function (f) {
        var v = emUso[f];
        nos.push(bloco('Em uso: versão ' + v.versao + (varias ? ' (' + FAIXA_TEXTO[f] + ')' : ''), paragrafos(v.texto).concat([h('p', { class: 'texto-2' }, 'Publicada em ' + data(v.publicado_em) + '.')])));
      });
      versoes.filter(function (v) { return v.estado === 'rascunho'; }).forEach(function (v) {
        nos.push(bloco('Rascunho: versão ' + v.versao + (varias ? ' (' + FAIXA_TEXTO[v.faixa] + ')' : ''), [h('span', { class: 'rascunho' }, 'Rascunho')].concat(paragrafos(v.texto),
          [h('p', { class: 'texto-2' }, 'Guardado em ' + data(v.criado_em) + '. Não vale até ser publicado.')])));
      });
      if (anteriores.length) nos.push(bloco('Versões anteriores', [lista(anteriores.map(function (v) {
        return linha({ titulo: 'Versão ' + v.versao + (varias ? ' (' + FAIXA_TEXTO[v.faixa] + ')' : ''), sub: 'Publicada em ' + data(v.publicado_em) });
      }))]));
      mostrar(nos);
      principal('Nova versão', nova);
      window.scrollTo(0, 0);
    }
    // A versão nova: parte do rascunho (se houver) ou da versão em uso. "Guardar rascunho" só guarda; "Publicar" guarda
    // e publica, depois de digitar o nome do texto.
    function nova() {
      tirarRecado();
      cabecalho(nome, desenhar, 'Nova versão');
      var rasc = versoes.filter(function (v) { return v.estado === 'rascunho'; })[0], uso = publicadas()[0];
      var base = rasc || uso || {}, faixaBase = base.faixa || 'todas';
      var area = campo({ id: 'texto', rotulo: 'Versão ' + proxima(), area: true, valor: base.texto || '', max: 20000, maiuscula: true });
      var grupo = h('fieldset', { class: 'opcoes opcoes--lista' }, [h('legend', { class: 'campo__rotulo' }, 'Para quem vale')].concat(['todas', 'adulto', '14_17'].map(function (f) {
        var i = h('input', { type: 'radio', name: 'faixa', value: f }); i.checked = f === faixaBase;
        return h('label', { class: 'opcao' }, [i, ' ' + FAIXA_TEXTO[f]]);
      })));
      var conf = campo({ id: 'confirma', rotulo: 'Para publicar, digite o nome do texto: ' + nome, max: 120, maiuscula: true });
      var guardar = botao('Guardar rascunho', 'botao--contorno', function () {
        if (guardar.hasAttribute('aria-busy')) return;
        var v = lerCampos(); if (!v) return;
        T.tela.ocupado(guardar, true, 'Guardando');
        fazer('novo_texto', { chave: chave, faixa: v.faixa, texto: v.texto }).then(function (r) {
          T.tela.ocupado(guardar, false);
          if (!r.ok) { T.tela.mostrarErro($('texto'), r.motivo === 'texto_invalido' ? 'Escreva o texto, com até 20.000 letras.' : erroDe(r)); return; }
          carregar(function () { recado('Rascunho guardado. Não vale até ser publicado.'); });
        });
      });
      mostrar([area, grupo, guardar,
        h('p', { class: 'texto-2' }, 'Antes de publicar, a revisão do texto (tarefa Q-016). Publicar troca o texto para todo mundo, na hora, e grava no registro quem e quando.'), conf]);
      var entrada = $('confirma');
      function lerCampos() {
        var t = $('texto').value.trim(), f = (corpo.querySelector('input[name="faixa"]:checked') || {}).value || 'todas';
        if (!t) { T.tela.mostrarErro($('texto'), 'Escreva o texto da versão nova.'); $('texto').focus(); return null; }
        return { texto: t, faixa: f };
      }
      var pub = principal('Publicar', function () {
        if (pub.hasAttribute('aria-busy') || pub.disabled) return;
        var v = lerCampos(); if (!v) return;
        T.tela.ocupado(pub, true, 'Publicando');
        var mesmo = versoes.filter(function (x) { return x.estado === 'rascunho' && x.faixa === v.faixa && x.texto === v.texto; })[0];
        // O rascunho igual já guardado é publicado direto; senão, a versão nova vira rascunho e é publicada em seguida.
        var pronto = mesmo ? Promise.resolve({ ok: true, id: mesmo.id, versao: mesmo.versao }) : fazer('novo_texto', { chave: chave, faixa: v.faixa, texto: v.texto }).then(function (r) {
          if (!r.ok) return r;
          return lerTela('texto', { chave: chave }).then(function (t) {
            var x = (t.versoes || []).filter(function (y) { return y.estado === 'rascunho' && y.faixa === v.faixa; })[0];
            return x ? { ok: true, id: x.id, versao: x.versao } : { ok: false, motivo: 'erro' };
          });
        });
        pronto.then(function (r) {
          if (!r.ok) return r;
          return fazer('publicar_texto', { id: r.id, confirmacao: chave }).then(function (x) { x.versao = r.versao; return x; });
        }).then(function (r) {
          T.tela.ocupado(pub, false); conferir();
          if (r.ok) { carregar(function () { recado('Versão ' + r.versao + ' publicada. Ficou no registro.'); }); return; }
          if (r.motivo === 'texto_invalido') { T.tela.mostrarErro($('texto'), 'Escreva o texto, com até 20.000 letras.'); return; }
          T.tela.mostrarErro(entrada, r.motivo === 'confirmacao_errada' ? 'Digite o nome do texto para publicar.' : erroDe(r));
        });
      });
      var conferir = function () { if (!pub.hasAttribute('aria-busy')) pub.disabled = !(igual(entrada.value, nome) || igual(entrada.value, chave)); };
      entrada.addEventListener('input', conferir); conferir();
      window.scrollTo(0, 0); $('texto').focus();
    }
    carregar();
  };

  // ---------- AR e AR2: Protocolos (workflow 78; DEC-051, DEC-058, DEC-067, DEC-158) ----------
  // Só mostram. Aprovar é no GitHub, num PR que muda o estado do protocolo e assina o cabeçalho: nenhum botão aprova.
  var AREA = { nutricao: 'Nutrição', treino: 'Treino', micronutrientes: 'Micronutrientes', medidas: 'Medidas', exames: 'Exames' };
  var ORDEM_AREA = ['nutricao', 'treino', 'micronutrientes', 'medidas', 'exames'];
  var ESTADO_PROT = { aprovado: 'Aprovado', 'em revisão': 'Em revisão', rascunho: 'Rascunho' };
  var estadoProt = function (e) { return ESTADO_PROT[e] || maiuscula(String(e || '')); };
  var FAIXA_PROT = { '18+': '18 anos ou mais', '14-17': 'de 14 a 17 anos' };
  // A revisão anual (DEC-058): vencida, vencendo nos próximos 30 dias, ou longe.
  var revisao = function (d) { var n = diasAte(d); return n === null ? null : n < 0 ? 'vencida' : n <= 30 ? 'vencendo' : 'longe'; };
  var quandoRevisao = function (d) {
    var n = diasAte(d);
    if (n === null) return '';
    if (n < 0) return 'Venceu em ' + dataDia(d) + ', há ' + pl(-n, 'dia', 'dias');
    if (n === 0) return 'Vence hoje, ' + dataDia(d);
    return 'Vence em ' + dataDia(d) + ': daqui a ' + pl(n, 'dia', 'dias');
  };

  TELAS.AR = function () {
    abrir(function () { return lerProtocolos('protocolos'); }, function (r) {
      var ps = r.protocolos || [], am = r.amostras;
      if (!ps.length) {
        mostrar([vazio('i-first-aid-kit', 'Nenhum protocolo publicado ainda', 'Os protocolos chegam aqui pelo workflow 04, no Merge de um PR que mexe em conhecimento/.')]);
        return;
      }
      var conta = function (e) { return ps.filter(function (p) { return p.estado === e; }).length; };
      var nos = [h('p', { class: 'texto-2' }, 'A base técnica de conhecimento/. Aqui só se lê: aprovar é no GitHub, num PR que assina o protocolo.')];
      // O que pede atenção vem antes: a revisão anual vencida ou vencendo (da versão que vale).
      var atencao = ps.filter(function (p) { var x = revisao(p.proxima_revisao); return x === 'vencida' || x === 'vencendo'; });
      if (atencao.length) nos.push(aviso('atencao', 'i-clock', pl(atencao.length, 'protocolo com a revisão anual vencendo', 'protocolos com a revisão anual vencendo'),
        'A revisão é um PR no GitHub, assinado de novo por quem aprova (DEC-058).'));
      nos.push(bloco('Somados', [
        h('p', null, [num(numero(ps.length)), ps.length === 1 ? ' protocolo · ' : ' protocolos · ', num(numero(conta('aprovado'))), conta('aprovado') === 1 ? ' aprovado · ' : ' aprovados · ',
          num(numero(conta('em revisão'))), ' em revisão · ', num(numero(conta('rascunho'))), ' em rascunho']),
        h('p', { class: 'texto-2' }, 'Um rascunho fica guardado, mas não vale para o motor nem para a Dani.')]));
      nos.push(bloco('Amostras', am ? [
        h('p', null, [num(numero(am.cenarios)), Number(am.cenarios) === 1 ? ' cenário' : ' cenários', Number(am.falharam) ? [' · ', num(numero(am.falharam)), Number(am.falharam) === 1 ? ' não passou' : ' não passaram'] : ' · todos passaram']),
        h('p', { class: 'texto-2' }, 'Do último Merge, ' + quando(am.gerada_em, true) + '. Os planos do motor para as personas inventadas dos cenários, nunca de pessoas reais. Cada protocolo mostra as dele.')]
        : [h('p', null, 'Ainda sem Amostras.'), h('p', { class: 'texto-2' }, 'Chegam com o próximo Merge que publicar os protocolos: os planos do motor para as personas inventadas dos cenários.')]));
      // A lista por área; em cada uma, o que pede atenção, em revisão e aprovado antes; os rascunhos depois, recolhidos.
      var peso = function (p) { var x = revisao(p.proxima_revisao); return x === 'vencida' ? 0 : x === 'vencendo' ? 1 : p.estado === 'em revisão' ? 2 : p.estado === 'aprovado' ? 3 : 4; };
      var areas = ORDEM_AREA.concat(ps.map(function (p) { return p.area; }).filter(function (a, i, l) { return ORDEM_AREA.indexOf(a) < 0 && l.indexOf(a) === i; }));
      areas.forEach(function (a) {
        var lp = ps.filter(function (p) { return p.area === a; }).sort(function (x, y) { return peso(x) - peso(y) || String(x.titulo).localeCompare(String(y.titulo), 'pt-BR'); });
        if (!lp.length) return;
        var ativos = lp.filter(function (p) { return peso(p) < 4; }), rascunhos = lp.filter(function (p) { return peso(p) === 4; });
        var filhos = [];
        if (ativos.length) filhos.push(lista(ativos.map(linhaProt)));
        if (rascunhos.length > 3 || (rascunhos.length && ativos.length)) {
          filhos.push(h('details', { class: 'detalhe' }, [h('summary', null, (ativos.length ? 'Mais ' : '') + pl(rascunhos.length, 'em rascunho', 'em rascunho')), lista(rascunhos.map(linhaProt))]));
        } else if (rascunhos.length) filhos.push(lista(rascunhos.map(linhaProt)));
        nos.push(bloco(AREA[a] || maiuscula(a), filhos));
      });
      mostrar(nos);
      // A ação principal: abrir o primeiro que pede atenção (a revisão anual, depois o que está com o profissional).
      var emRevisao = ps.filter(function (p) { return p.estado === 'em revisão'; });
      if (atencao.length) principal('Abrir a revisão que vence', 'protocolo.html?id=' + encodeURIComponent(atencao.sort(function (x, y) { return String(x.proxima_revisao).localeCompare(String(y.proxima_revisao)); })[0].id));
      else if (emRevisao.length) principal('Abrir o protocolo em revisão', 'protocolo.html?id=' + encodeURIComponent(emRevisao[0].id));
    });
    function linhaProt(p) {
      var partes = [estadoProt(p.estado) + ' · versão ' + p.versao];
      var vale = p.versao_vigente && p.versao_vigente !== p.versao;
      if (vale) partes.push('vale a ' + p.versao_vigente + ', aprovada');
      if (p.versao_vigente) {
        if (p.aprovado_por) partes.push(p.aprovado_por + (p.aprovado_em ? ', ' + dataDia(p.aprovado_em) : ''));
        var rv = revisao(p.proxima_revisao);
        if (rv === 'vencida') partes.push('revisão vencida em ' + dataDia(p.proxima_revisao));
        else if (rv) partes.push('revisão até ' + dataDia(p.proxima_revisao));
      }
      if (p.modo_profissional) partes.push(p.versao_vigente ? 'libera o item do Modo profissional' : 'item do Modo profissional');
      var rvx = revisao(p.proxima_revisao);
      return linha({ href: 'protocolo.html?id=' + encodeURIComponent(p.id), icone: rvx === 'vencida' || rvx === 'vencendo' ? 'i-clock' : p.tipo === 'catalogo' ? 'i-barbell' : 'i-first-aid-kit',
        titulo: p.titulo, sub: partes.join(' · ') });
    }
  };

  // O texto do protocolo é Markdown: vira títulos, parágrafos, itens e tabelas, sempre como texto (nunca HTML).
  function semMarcas(t) {
    return String(t).replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/__([^_]+)__/g, '$1')
      .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, '$1$2').replace(/`([^`]*)`/g, '$1').replace(/<br\s*\/?>/gi, ' ').trim();
  }
  function markdown(texto, titulo) {
    var nos = [], par = [], itens = null, tabela = null, cerca = false;
    var fecharPar = function () { if (par.length) nos.push(h('p', null, semMarcas(par.join(' ')))); par = []; };
    var fecharItens = function () { if (itens) itens.forEach(function (t) { nos.push(h('p', null, '• ' + semMarcas(t))); }); itens = null; };
    var celulas = function (l) { return l.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return semMarcas(c); }); };
    var fecharTabela = function () {
      if (tabela && tabela.length) {
        var cab = tabela[0], corpoT = tabela.slice(1);
        if (!corpoT.length) nos.push(h('p', null, cab.join(' · ')));
        else nos.push(lista(corpoT.map(function (c) {
          return linha({ titulo: c[0] || '', sub: c.slice(1).map(function (v, i) { return (cab[i + 1] ? cab[i + 1] + ': ' : '') + v; }).filter(function (v) { return v.trim(); }).join(' · ') || null });
        })));
      }
      tabela = null;
    };
    var fechar = function () { fecharPar(); fecharItens(); fecharTabela(); };
    String(texto || '').split(/\r?\n/).forEach(function (l) {
      if (/^\s*(```|~~~)/.test(l)) { fechar(); cerca = !cerca; return; }
      if (cerca) { if (l.trim()) nos.push(h('p', { class: 'texto-2' }, l.trim())); return; }
      var m;
      if (!l.trim()) { fechar(); return; }
      if ((m = /^\s*(#{1,6})\s+(.*)$/.exec(l))) {
        fechar();
        var t = semMarcas(m[2]);
        if (!(m[1].length === 1 && t === titulo)) nos.push(h('h3', null, t));
        return;
      }
      if (/^\s*\|/.test(l)) {
        fecharPar(); fecharItens();
        if (/^\s*\|?[\s:|-]+\|?\s*$/.test(l) && l.indexOf('-') >= 0) return;
        (tabela = tabela || []).push(celulas(l));
        return;
      }
      fecharTabela();
      if ((m = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/.exec(l))) { fecharPar(); (itens = itens || []).push(m[1]); return; }
      if ((m = /^\s*>\s?(.*)$/.exec(l))) { fecharItens(); par.push(m[1]); return; }
      if (itens && /^\s{2,}\S/.test(l)) { itens[itens.length - 1] += ' ' + l.trim(); return; }
      fecharItens(); par.push(l.trim());
    });
    fechar();
    return nos;
  }

  // O resultado do motor numa amostra (scripts/rodar_cenarios.mjs do toada-sistema): { metas, semana }.
  var RESTRICAO = { adolescente: 'de 14 a 17 anos', sem_deficit: 'sem déficit', sem_calorias_a_vista: 'sem calorias à vista',
    sem_meta_proteina_agua: 'sem meta de proteína e de água', sem_proteina_alta: 'sem proteína alta', gestacao: 'gestação', renal: 'doença renal',
    insulina: 'diabetes com insulina', ta: 'transtorno alimentar', remedio: 'remédio para emagrecer', prefere_nao_dizer: 'preferiu não dizer algo da saúde',
    modo_cuidado: 'modo cuidado (triagem pedindo liberação)' };
  var TIPO_TREINO = { musculacao: 'i-barbell', corrida: 'i-person-simple-run', bike: 'i-bicycle', caminhada: 'i-person-simple-run' };
  var temValor = function (v) { return v !== null && v !== undefined && v !== ''; };
  function resumoMetas(m) {
    var p = [];
    if (temValor(m.calorias)) p.push('Meta ' + numero(m.calorias) + ' kcal');
    else if (temValor(m.gasto)) p.push('Gasto ' + numero(m.gasto) + ' kcal, sem meta à vista');
    else p.push('Sem calorias à vista');
    if (temValor(m.proteina)) p.push(numero(m.proteina) + ' g de proteína');
    if (temValor(m.agua)) p.push(decimal(m.agua) + ' L de água');
    return p.join(' · ');
  }
  function amostra(a) {
    var res = a.resultado && typeof a.resultado === 'object' ? a.resultado : {}, m = res.metas && typeof res.metas === 'object' ? res.metas : {};
    var semana = Array.isArray(res.semana) ? res.semana : [], falhas = a.falhas || [], fora = a.fora || [];
    var pendente = function (f) { return / \(pendente, Q-\d+\)$/.test(f); };
    var soPendentes = !a.passou && falhas.length && falhas.every(pendente);
    var filhos = [lista([linha({ icone: a.passou ? 'i-check-circle' : soPendentes ? 'i-clock' : 'i-warning-circle',
      titulo: a.passou ? 'Passou em todos os testes' : soPendentes ? pl(falhas.length, 'teste pendente de decisão', 'testes pendentes de decisão') : pl(falhas.length, 'teste não passou', 'testes não passaram'),
      sub: resumoMetas(m) + (a.versao_protocolo ? ' · com a versão ' + a.versao_protocolo : '') })])];
    if (falhas.length) filhos.push(lista(falhas.map(function (f) { return linha({ icone: pendente(f) ? 'i-clock' : 'i-warning-circle', titulo: f }); })));
    // O plano inteiro fica recolhido: as metas, o que o motor evitou e a primeira semana.
    var valor = function (v, un) { return temValor(v) ? [num(un === 'L' ? decimal(v) + ' L' : numero(v) + (un ? ' ' + un : ''))] : 'Não aparece para esta pessoa'; };
    var metas = [linha({ titulo: 'Gasto do dia', sub: valor(m.gasto, 'kcal') }), linha({ titulo: 'Calorias', sub: valor(m.calorias, 'kcal') }),
      linha({ titulo: 'Proteína', sub: valor(m.proteina, 'g') }), linha({ titulo: 'Água', sub: valor(m.agua, 'L') })];
    if (temValor(m.refeicoes)) metas.push(linha({ titulo: 'Refeições', sub: valor(m.refeicoes, '') }));
    var r = m.restricoes || {}, evitou = Object.keys(RESTRICAO).filter(function (k) { return r[k] === true; }).map(function (k) { return RESTRICAO[k]; });
    var plano = [h('h3', null, 'As metas'), lista(metas)];
    (m.textos || []).forEach(function (t) { plano.push(h('p', null, 'O que a pessoa lê: "' + t + '"')); });
    plano.push(h('p', { class: 'texto-2' }, (r.faixa_etaria ? 'Faixa: ' + (FAIXA_PROT[r.faixa_etaria] || r.faixa_etaria) + '. ' : '') + (evitou.length ? 'O motor levou em conta: ' + evitou.join(', ') + '.' : 'Nenhuma restrição do motor.')));
    plano.push(h('h3', null, 'A primeira semana'));
    plano.push(semana.length ? lista(semana.map(function (s, i) { return linha({ icone: TIPO_TREINO[s.tipo] || 'i-barbell', titulo: (i + 1) + '. ' + (s.titulo || s.tipo || 'Treino'), sub: s.sub || null }); }))
      : h('p', null, 'Nenhum treino proposto.'));
    filhos.push(h('details', { class: 'detalhe' }, [h('summary', null, 'Ver o plano')].concat(plano)));
    if (fora.length) filhos.push(h('details', { class: 'detalhe' }, [h('summary', null, 'O que o motor ainda não faz (' + numero(fora.length) + ')'), lista(fora.map(function (f) { return linha({ titulo: f }); }))]));
    return bloco('Cenário ' + a.cenario + ' · ' + a.titulo, filhos);
  }

  TELAS.AR2 = function () {
    var id = param('id');
    if (!/^[a-z]+\.[a-z0-9-]+$/.test(id)) { location.replace('protocolos.html'); return; }
    abrir(function () { return lerProtocolos('protocolo', { id: id }).then(function (r) { return !r.ok && (r.motivo === 'sem_protocolo' || r.motivo === 'pedido_invalido') ? { ok: true, nao: true } : r; }); }, desenhar);
    function desenhar(p) {
      if (p.nao) { mostrar([vazio('i-first-aid-kit', 'Este protocolo não foi encontrado', 'Ele pode ter saído de conhecimento/. Volte para os protocolos e escolha outro.')]); return; }
      document.title = p.titulo + ' · Administrador · Toada';
      var nos = [h('h1', null, p.titulo)], vigente = p.versao_vigente;
      if (!vigente) nos.push(aviso('atencao', 'i-info', 'Nenhuma versão aprovada', 'Até uma versão ser aprovada no GitHub, este protocolo não vale para o motor nem para a Dani.'));
      else if (vigente !== p.versao) nos.push(aviso('atencao', 'i-info', 'A versão ' + p.versao + ' ainda não vale', 'Ela está em ' + estadoProt(p.estado).toLowerCase() + '. Para o motor e para a Dani, vale a ' + vigente + ', a aprovada mais nova.'));
      var rv = revisao(p.proxima_revisao);
      if (rv === 'vencida') nos.push(aviso('risco', 'i-clock', 'A revisão anual venceu', quandoRevisao(p.proxima_revisao) + '. A revisão é um PR no GitHub, assinado de novo.', 'alert'));
      var faixas = (p.faixas || []).map(function (f) { return FAIXA_PROT[f] || f; });
      var info = [linha({ icone: 'i-first-aid-kit', titulo: 'Estado', sub: estadoProt(p.estado) + ' · versão ' + p.versao + ' em uso' })];
      if (vigente) info.push(linha({ icone: 'i-check-circle', titulo: 'Quem aprovou', sub: (p.aprovado_por || 'Sem o nome') + (p.aprovado_em ? ' · ' + dataDia(p.aprovado_em) : '') + (vigente !== p.versao ? ' · versão ' + vigente : '') }));
      if (vigente && p.proxima_revisao) info.push(linha({ icone: 'i-calendar', titulo: 'Revisão anual', sub: quandoRevisao(p.proxima_revisao) }));
      info.push(linha({ icone: 'i-info', titulo: 'Para quem', sub: [AREA[p.area] || p.area, (p.assina || []).length ? 'assina ' + p.assina.join(' e ') : '', faixas.length ? faixas.join(' e ') : ''].filter(Boolean).join(' · ') }));
      if (p.modo_profissional) info.push(linha({ icone: 'i-lock', titulo: 'Modo profissional', sub: 'O item só aparece com a chave ligada e uma versão aprovada' }));
      nos.push(lista(info));
      // O texto em uso, com os números que o motor usa e as fontes.
      var texto = [h('p', { class: 'texto-2' }, 'Versão ' + p.versao + ', como está em conhecimento/.')];
      if (p.tipo === 'catalogo') texto.push(h('p', null, [num(numero(p.exercicios)), Number(p.exercicios) === 1 ? ' exercício no catálogo desta versão.' : ' exercícios no catálogo desta versão.']));
      else if (p.texto) texto.push(h('details', { class: 'detalhe' }, [h('summary', null, 'Ler o texto completo')].concat(markdown(p.texto, p.titulo))));
      var par = p.parametros && typeof p.parametros === 'object' ? p.parametros : {}, chaves = Object.keys(par);
      if (chaves.length) texto.push(h('details', { class: 'detalhe' }, [h('summary', null, 'Os números que o motor usa (' + numero(chaves.length) + ')'),
        lista(chaves.map(function (k) { var v = par[k]; return linha({ titulo: k, sub: typeof v === 'object' && v !== null ? JSON.stringify(v) : decimal(v) }); }))]));
      if ((p.fontes || []).length) texto.push(h('details', { class: 'detalhe' }, [h('summary', null, 'Fontes (' + numero(p.fontes.length) + ')'), lista(p.fontes.map(function (f) { return linha({ titulo: f }); }))]));
      if ((p.decisoes || []).length) texto.push(h('p', { class: 'texto-2' }, 'Decisões: ' + p.decisoes.join(', ') + '.'));
      nos.push(bloco('O texto em uso', texto));
      // Versões: um rascunho aparece aqui, mas não vale (DEC-053).
      nos.push(bloco('Versões', [lista((p.versoes || []).map(function (v) {
        var marca = v.versao === vigente ? ' · vale' : v.versao === p.versao ? ' · em uso' : '';
        var sub = v.retirado_em ? 'Retirada em ' + data(v.retirado_em)
          : v.estado === 'aprovado' ? (v.aprovado_por || 'Sem o nome') + (v.aprovado_em ? ' · ' + dataDia(v.aprovado_em) : '')
          : 'Publicada em ' + data(v.publicado_em);
        return linha({ titulo: v.versao + ' · ' + estadoProt(v.estado).toLowerCase() + marca, sub: sub });
      })), h('p', { class: 'texto-2' }, 'Aprovar é no GitHub: um PR muda o estado e assina o cabeçalho (quem aprovou e quando). Daqui não se aprova.')]));
      // As Amostras do último Merge que usam este protocolo: o que falhou primeiro.
      var am = (p.amostras || []).slice().sort(function (x, y) { return (x.passou === y.passou ? 0 : x.passou ? 1 : -1) || String(x.cenario).localeCompare(String(y.cenario)); });
      var falharam = am.filter(function (a) { return !a.passou; }).length;
      nos.push(bloco('Amostras', [h('p', null, am.length ? [num(numero(am.length)), am.length === 1 ? ' cenário usa' : ' cenários usam', ' este protocolo', falharam ? [' · ', num(numero(falharam)), falharam === 1 ? ' não passou' : ' não passaram'] : ' · todos passaram'] : 'Nenhum cenário usa este protocolo no último Merge.'),
        h('p', { class: 'texto-2' }, 'Os planos que o motor gerou para as personas inventadas dos cenários, para o profissional auditar antes de assinar. Nunca de pessoas reais.' + (am.length && am[0].gerada_em ? ' Do Merge de ' + data(am[0].gerada_em) + '.' : ''))]));
      am.forEach(function (a) { nos.push(amostra(a)); });
      mostrar(nos);
    }
  };

  // ---------- AY: Sistema (as rotinas, e o índice de Entrada e aparelhos e de Chaves) ----------
  TELAS.AY = function () {
    abrir(function () {
      return Promise.all([lerTela('sistema'), lerTela('hoje')]).then(function (x) { var r = x[0]; if (r.ok) r.hoje = x[1].ok ? x[1] : null; return r; });
    }, function (r) {
      var nos = [], ch = r.chaves || {}, foto = ch.foto_prato || {}, prof = ch.modo_profissional || {};
      if (r.hoje) {
        var rot = r.hoje.rotinas || [];
        nos.push(bloco('As rotinas', [rot.length ? lista(rot.map(function (x) {
          return linha({ icone: x.atrasada ? 'i-clock' : 'i-check-circle', titulo: nomeRotina(x.workflow),
            sub: maiuscula(quando(x.ultima)) + (x.atrasada ? ' · parada há ' + pl(horasDesde(x.ultima), 'hora', 'horas') : '') });
        })) : h('p', null, 'Nenhuma rotina marcou a rodada ainda.'), h('p', { class: 'texto-2' }, 'Mais de 26 horas sem rodar vira destaque no Hoje.')]));
      }
      var ap = (r.aparelhos || []).length, se = (r.sessoes || []).length;
      nos.push(lista([
        linha({ href: 'aparelhos.html', icone: 'i-lock', titulo: 'Entrada e aparelhos', sub: pl(ap, 'aparelho lembrado', 'aparelhos lembrados') + ' · ' + pl(se, 'sessão aberta', 'sessões abertas') }),
        linha({ href: 'chaves.html', icone: 'i-gear', titulo: 'Chaves', sub: 'Foto do prato ' + (foto.ligada === false ? 'desligada' : 'ligada') + ' · Bioimpedância ' + ((ch.foto_bioimpedancia || {}).ligada === false ? 'desligada' : 'ligada') + ' · Modo profissional ' + (prof.ligada ? 'ligado' : 'desligado') })]));
      mostrar(nos);
    });
  };

  // ---------- AY2: Entrada e aparelhos ----------
  TELAS.AY2 = function () {
    abrir(function () { return lerTela('sistema'); }, function (r) {
      var nos = [], aps = r.aparelhos || [];
      var linhasAp = aps.map(function (a) {
        var el;
        var b = botao('Esquecer', 'botao--texto', function () {
          if (b.hasAttribute('aria-busy')) return;
          T.tela.ocupado(b, true, 'Esquecendo');
          fazer('esquecer_aparelho', { id: a.id }).then(function (x) {
            T.tela.ocupado(b, false);
            if (x.ok || x.motivo === 'sem_aparelho') { el.remove(); recado(x.ok ? 'Aparelho esquecido. Ele volta a pedir o código do e-mail.' : erroDe(x)); return; }
            recado(erroDe(x));
          });
        });
        el = linha({ titulo: a.aparelho || 'Aparelho', sub: 'Lembrado em ' + data(a.criada_em) + (a.ultimo_uso ? ' · usado ' + quando(a.ultimo_uso) : ''), botao: b });
        return el;
      });
      nos.push(bloco('Aparelhos lembrados', [aps.length ? lista(linhasAp) : h('p', null, 'Nenhum aparelho lembrado.'),
        h('p', { class: 'texto-2' }, 'Cada aparelho fica lembrado até 90 dias, ou até 30 dias sem uso.')]));
      var ses = r.sessoes || [];
      nos.push(bloco('Sessões abertas', [ses.length ? lista(ses.map(function (x) {
        return linha({ titulo: x.aparelho || 'Aparelho', sub: 'Aberta ' + quando(x.criada_em, true) + ' · último uso ' + quando(x.ultimo_uso, true) });
      })) : h('p', null, 'Nenhuma sessão aberta.'), h('p', { class: 'texto-2' }, 'Cada sessão encerra em 8 horas, ou em 30 minutos sem uso.')]));
      var reg = r.registro || [];
      var linhaReg = function (g) { return linha({ titulo: maiuscula(quando(g.em)), sub: (EVENTO[g.evento] || g.evento) + (g.aparelho ? ' · ' + g.aparelho : '') }); };
      var lReg = lista(reg.slice(0, 20).map(linhaReg));
      var maisReg = reg.length > 20 ? botao('Mostrar o registro inteiro', 'botao--texto', function () { reg.slice(20).forEach(function (g) { lReg.appendChild(linhaReg(g)); }); maisReg.remove(); }) : null;
      nos.push(bloco('Registro', [reg.length ? lReg : h('p', null, 'Nada no registro ainda.'), maisReg, h('p', { class: 'texto-2' }, 'Guardado por 12 meses. Nunca senha, código ou segredo.')]));
      mostrar(nos);
      // No fim e separado: sair de todos os aparelhos (workflow 75).
      var b = principal('Sair de todos os aparelhos', function () { sair(b, true); }, { perigo: true, icone: 'i-sign-out' });
    });
  };

  // ---------- AY3: Chaves (a foto do prato e a da bioimpedância, nível 2; o Modo profissional tem a própria tela, nível 3) ----------
  // As duas fotos que vão à IA: o nome, o que o app faz desligado e o recado (DEC-272 no toada-sistema).
  var FOTOS = {
    foto_prato: { nome: 'a foto do prato', titulo: 'Foto do prato', icone: 'i-camera',
      desligada: 'O app explica que a foto está indisponível e oferece a busca e o código de barras.' },
    foto_bioimpedancia: { nome: 'a foto da bioimpedância', titulo: 'Foto da bioimpedância', icone: 'i-scales',
      desligada: 'O "Importar relatório" some de Medidas do corpo; as medidas da fita e os relatórios já salvos continuam.' },
  };
  TELAS.AY3 = function () {
    if (raiz.dataset.pagina === 'profissional') { profissional(); return; }
    var tentar = abrir(function () { return lerTela('sistema'); }, function (r) {
      var ch = r.chaves || {}, foto = ch.foto_prato || {}, prof = ch.modo_profissional || {}, pr = r.profissional || {};
      var aprov = (pr.aprovados || []).length, total = aprov + (pr.faltam || []).length;
      mostrar([
        blocoFoto('foto_prato', foto), blocoFoto('foto_bioimpedancia', ch.foto_bioimpedancia || {}),
        bloco('Modo profissional', [lista([linha({ href: 'profissional.html', icone: 'i-lock', titulo: prof.ligada ? 'Ligado' : 'Desligado',
          sub: (total ? numero(aprov) + ' de ' + pl(total, 'protocolo aprovado', 'protocolos aprovados') : 'Nenhum protocolo ainda') + ' · confirmar digitando o nome' })])]),
      ]);
    });
    function blocoFoto(chave, c) {
      var f = FOTOS[chave], ligada = c.ligada !== false;
      return bloco(f.titulo, [lista([linha({ clique: function () { trocarFoto(chave, ligada); }, icone: f.icone, titulo: ligada ? 'Ligada' : 'Desligada',
        sub: (ligada ? 'Desligar numa emergência de custo' : 'Ligar de novo') + (c.mudada_em ? ' · mudou ' + quando(c.mudada_em, true) : '') })]),
        h('p', { class: 'texto-2' }, 'Desligada: ' + f.desligada.charAt(0).toLowerCase() + f.desligada.slice(1))]);
    }
    function trocarFoto(chave, ligada) {
      var f = FOTOS[chave];
      janela({ titulo: (ligada ? 'Desligar ' : 'Ligar ') + f.nome + '?', perigo: ligada, acao: ligada ? 'Desligar a foto' : 'Ligar a foto', ocupado: ligada ? 'Desligando' : 'Ligando',
        texto: [ligada ? 'Para todo mundo, na próxima vez que o app abrir. ' + f.desligada + ' Fica no registro.'
          : 'Para todo mundo, na próxima vez que o app abrir. As fotos voltam a ir para a Anthropic e a entrar no custo de IA. Fica no registro.'],
        fazer: function () { return fazer('mudar_chave', { chave: chave, ligar: !ligada }).then(function (r) { return r.ok ? r : { erro: erroDe(r) }; }); },
        depois: function () { tentar(); recado(f.titulo + (ligada ? ' desligada' : ' ligada') + '. Ficou no registro.'); },
      });
    }
  };
  // O Modo profissional (DEC-052): ligar e desligar são de nível 3, digitando "Modo profissional", com os protocolos
  // aprovados (o que aparece) e os que faltam (o que fica escondido) à vista antes de confirmar.
  function profissional() {
    var NOME = 'Modo profissional';
    function carregar(depois) {
      esperar();
      lerTela('sistema').then(function (r) {
        if (!r.ok) { falhou(r, function () { carregar(); }); return; }
        desenhar(r); if (depois) depois();
      });
    }
    function desenhar(r) {
      var prof = (r.chaves || {}).modo_profissional || {}, pr = r.profissional || {}, ligada = !!prof.ligada;
      var aprov = pr.aprovados || [], faltam = pr.faltam || [];
      var nos = [];
      if (ligada) nos.push(aviso('bom', 'i-check-circle', 'Ligado' + (prof.mudada_em ? ' ' + quando(prof.mudada_em, true) : ''), 'Cada item aparece para as pessoas só quando o protocolo dele está aprovado.'));
      nos.push(h('p', null, ligada ? 'Desligar devolve todos às regras de fora do Modo profissional (ideias por grupos, sem dose, sem miligramas), na próxima vez que o app abrir, com uma mensagem da Dani explicando a troca.'
        : 'Começa desligado e só você liga. Ligado, cada item aparece só quando o protocolo dele está aprovado. Os limites fixos e as regras de 14 a 17 continuam por cima.'));
      nos.push(bloco((ligada ? 'Aparecem hoje: ' : 'Vão aparecer: ') + pl(aprov.length, 'protocolo aprovado', 'protocolos aprovados'), aprov.length
        ? [lista(aprov.map(function (t) { return linha({ icone: 'i-check-circle', titulo: t, sub: 'Protocolo aprovado' }); }))] : [h('p', { class: 'texto-2' }, 'Nenhum ainda.')]));
      nos.push(bloco('Ficam escondidos: ' + pl(faltam.length, 'protocolo', 'protocolos'), faltam.length
        ? [lista(faltam.map(function (t) { return linha({ icone: 'i-eye-slash', titulo: t, sub: 'Falta a aprovação do protocolo' }); }))] : [h('p', { class: 'texto-2' }, 'Nenhum.')]));
      nos.push(lista([linha({ href: 'protocolos.html', icone: 'i-first-aid-kit', titulo: 'Protocolos', sub: 'O estado de cada um e as Amostras; aprovar é no GitHub' })]));
      var caixa = campo({ id: 'confirma', rotulo: 'Para confirmar, digite: ' + NOME, max: 40, maiuscula: true });
      nos.push(caixa);
      mostrar(nos);
      var entrada = $('confirma');
      var b = principal(ligada ? 'Desligar o Modo profissional' : 'Ligar o Modo profissional', function () {
        if (b.hasAttribute('aria-busy') || b.disabled) return;
        T.tela.ocupado(b, true, ligada ? 'Desligando' : 'Ligando');
        fazer('mudar_chave', { chave: 'modo_profissional', ligar: !ligada, confirmacao: NOME }).then(function (x) {
          T.tela.ocupado(b, false); conferir();
          if (x.ok) { carregar(function () { recado(ligada ? 'Modo profissional desligado. Ficou no registro.' : 'Modo profissional ligado. Ficou no registro.'); }); return; }
          T.tela.mostrarErro(entrada, x.motivo === 'confirmacao_errada' ? 'Digite ' + NOME + ' para confirmar.' : erroDe(x));
        });
      });
      var conferir = function () { if (!b.hasAttribute('aria-busy')) b.disabled = !igual(entrada.value, NOME); };
      entrada.addEventListener('input', conferir); conferir();
    }
    carregar();
  }

  if (TELAS[tela]) TELAS[tela]();
})();
