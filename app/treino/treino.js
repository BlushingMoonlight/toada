/*
  Treino (T), Plano da semana (T9), Treino de hoje (T2), Treino em andamento (T3), Fim do treino (T4), Histórico (T7)
  com a sessão e Exercício (T8): as telas reais da musculação (entrega 2; DEC-230 a DEC-234 no toada-sistema). Nascem
  das pranchetas de prototipo/treino/ (DEC-115 a DEC-122), sem desenho novo.
  Falam com o workflow 40 (POST /treino/semana, /treino/plano, /treino/plano/mudar-dia) e o 41 (POST /treino/hoje,
  /treino/trocas, /treino/comecar, /treino/serie, /treino/dor, /treino/fim, /treino/desfazer-fim, /treino/historico,
  /treino/sessao, /treino/exercicio), sempre com a sessão.
  - Quem decide é o servidor: o plano, os exercícios, a carga sugerida, o que sai por lesão, de 14 a 17 o volume e a
    progressão. A tela só mostra e manda o que a pessoa fez.
  - O treino em andamento fica neste aparelho enquanto dura (a chave toada-treino, com o dono da sessão), para seguir
    sem internet: cada série entra na fila do app.js com o id_local e sobe na ordem; o "Salvar" só vai direto quando a
    fila está vazia (senão, entra na fila depois das séries). No "Salvar", na dor no peito, no "Sair" e no pedido de
    exclusão (o app.js esquece a sessão e o treino), o treino sai do aparelho; depois de 12 horas ele vence (o servidor
    também só considera em andamento a sessão das últimas 12 horas).
  - "Senti dor" (DEC-234): texto fixo do servidor (a 7.1 e a 7.3), sem IA. Sem internet, a dor no peito mostra o texto
    fixo do alerta que o app já tem (o mesmo de Você, sql/022) e entra na fila; a da articulação para o exercício.
  - Nada do que vem do servidor vai para o HTML como código: só textContent.
*/
(function () {
  var T = window.Toada;
  var tela = document.documentElement.dataset.tela;
  var $ = function (id) { return document.getElementById(id); };
  var ICONES = new URL('../../assets/icones/phosphor.svg', document.currentScript.src).href;
  var HOJE = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  document.documentElement.dataset.hoje = HOJE;
  if ($('hoje')) $('hoje').setAttribute('data-data', HOJE);

  if (!T.sessao()) { T.sessaoAcabou(); return; }

  var REGIOES = { joelho: 'joelho', quadril: 'quadril', lombar: 'lombar', ombro: 'ombro', cotovelo: 'cotovelo', punho: 'punho', tornozelo: 'tornozelo', pescoco: 'pescoço' };
  // ---------- Números e textos (voz.md, "Números, datas e unidades") ----------
  var fmt = function (min, max) { return function (n) { return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max }).format(Number(n)); }; };
  var inteiro = fmt(0, 0), kg = fmt(0, 2);
  var tem = function (v) { return v !== null && v !== undefined && v !== '' && !isNaN(Number(v)); };
  var DIAS = ['', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
  var horaTexto = function (h) { if (!h) return ''; var p = h.split(':'); return Number(p[0]) + 'h' + (p[1] === '00' ? '' : p[1]); };
  function el(tag, classe, texto) { var e = document.createElement(tag); if (classe) e.className = classe; if (texto !== undefined) e.textContent = texto; return e; }
  function icone(nome, classe) {
    var NS = 'http://www.w3.org/2000/svg';
    var s = document.createElementNS(NS, 'svg'); s.setAttribute('class', 'icone' + (classe ? ' ' + classe : '')); s.setAttribute('aria-hidden', 'true');
    var u = document.createElementNS(NS, 'use'); u.setAttribute('href', ICONES + '#' + nome); s.appendChild(u); return s;
  }
  // Um texto com os números marcados (".num"): partes alternadas, texto e número.
  function comNumeros(pai, partes) { partes.forEach(function (p, i) { if (i % 2) pai.appendChild(el('span', 'num', p)); else if (p) pai.appendChild(document.createTextNode(p)); }); return pai; }
  // "3 × 10 · 40 kg", "3 × 40 s", "2 × 12"
  function seriesTexto(pai, series, x) {
    var reps = tem(x.segundos) ? [x.segundos, ' s'] : [tem(x.repeticoes) ? x.repeticoes : x.rep_max, ''];
    var partes = ['', inteiro(series), ' × ', inteiro(reps[0]), reps[1]];
    if (tem(x.carga_kg)) partes.push(' · ', kg(x.carga_kg), ' kg' + (x.por_halter ? ' cada' : ''));
    return comNumeros(pai, partes);
  }
  function linha(tag, iconeNome, titulo, sub, href, fim) {
    var a = el(tag, 'linha'); if (href) a.href = href;
    if (iconeNome) a.appendChild(icone(iconeNome, 'linha__icone'));
    var tx = el('span', 'linha__texto'); tx.appendChild(typeof titulo === 'string' ? el('span', 'linha__titulo', titulo) : titulo);
    if (sub !== null && sub !== undefined) tx.appendChild(typeof sub === 'string' ? el('span', 'linha__sub', sub) : sub);
    a.appendChild(tx);
    if (fim !== false && href) a.appendChild(icone(fim || 'i-caret-right', 'linha__fim'));
    return a;
  }

  // ---------- Os estados da tela: carregando, falhou, vazio, conteúdo ----------
  var ERROS = {
    erro: 'Tente de novo em alguns minutos.',
    sem_internet: 'Sem internet agora. Quando a conexão voltar, tente de novo.',
  };
  var VAZIOS = {
    sem_consentimento: ['Sem a permissão dos dados de saúde', 'Sem ela, o Toada não guarda os seus treinos. Dá para dar a permissão de novo em Privacidade e dados.', true],
    sem_perfil: ['Falta o começo', 'O plano sai das respostas do começo. Termine o começo para ver o treino.', false],
    aguardando: ['Esperando o responsável', 'O treino abre quando o seu responsável confirmar.', false],
    modo_cuidado: ['Sem plano de treino por enquanto', 'Pelo que você contou da sua saúde, o Toada não monta um plano de treino sem a liberação de um médico. Comida e água continuam normais.', false],
    sem_musculacao: ['Sem musculação no seu plano', 'O seu plano não tem musculação. Para mudar, ajuste as modalidades em Você.', false],
    descanso: ['Hoje é descanso', 'Nenhum treino de musculação marcado para hoje. O próximo está na semana.', false],
    sem_plano: ['Sem plano ainda', 'O plano aparece quando o começo estiver completo.', false],
    teste_nao_cabe: ['Sem teste de campo agora', 'O teste é uma vez só, depois de 2 semanas, para quem corre, tem 18 anos ou mais e está sem lesão ou alerta de saúde.', false],
  };
  function estado(qual, texto) {
    ['carregando', 'falhou', 'vazio', 'conteudo'].forEach(function (id) { if ($(id)) $(id).hidden = id !== qual; });
    if (qual === 'falhou') $('falhou').querySelector('[data-texto]').textContent = texto || ERROS.erro;
  }
  function vazio(motivo) {
    var v = VAZIOS[motivo] || VAZIOS.sem_plano;
    $('vazio-titulo').textContent = v[0]; $('vazio-texto').textContent = v[1];
    if ($('vazio-privacidade')) $('vazio-privacidade').hidden = !v[2];
    estado('vazio');
  }
  var aguardando = function () { return (T.sessao() || {}).estado === 'aguardando_responsavel'; };
  function recusa(r) {
    if (r.motivo === 'aguardando_responsavel' || (r.motivo === 'sem_conta' && aguardando())) { vazio('aguardando'); return true; }
    if (VAZIOS[r.motivo]) { vazio(r.motivo); return true; }
    return false;
  }
  var falhaDeRede = function (r) { return r.motivo === 'sem_internet' || r.status === 0; };
  function falhou(r) { estado('falhou', falhaDeRede(r) ? ERROS.sem_internet : ERROS.erro); }

  // ---------- O recado depois de salvar (10 s, voz.md 6.4) ----------
  var relogioRecado = null;
  function recado(texto, desfazer) {
    var r = $('recado'), b = $('desfazer'); if (!r) return;
    r.querySelector('[data-texto]').textContent = texto;
    if (b) { b.hidden = !desfazer; b.disabled = false; b.onclick = desfazer ? function () { b.disabled = true; clearTimeout(relogioRecado); desfazer(); } : null; }
    r.hidden = false; clearTimeout(relogioRecado);
    relogioRecado = setTimeout(function () { r.hidden = true; }, 10000);
  }

  // ---------- A folha (nível 2) ----------
  var folhaAberta = null, antesDaFolha = null;
  function abrirFolha(id) { antesDaFolha = document.activeElement; folhaAberta = $(id); folhaAberta.hidden = false; (folhaAberta.querySelector('input, button, select')).focus(); }
  function fecharFolha() { if (!folhaAberta) return; folhaAberta.hidden = true; folhaAberta = null; if (antesDaFolha && antesDaFolha.focus) antesDaFolha.focus(); }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') fecharFolha(); });
  document.querySelectorAll('[data-fechar]').forEach(function (b) { b.addEventListener('click', fecharFolha); });

  // ---------- O treino em andamento neste aparelho ----------
  var GUARDA = 'toada-treino';
  function treinoGuardado() {
    var g = T.ler(GUARDA), s = T.sessao();
    if (!(g && s && g.dono === s.email && g.sessao)) return null;
    if (!(Date.parse(g.sessao.inicio) > Date.now() - 12 * 3600e3)) { T.gravar(GUARDA, null); return null; }
    return g;
  }
  function guardar(g) { g.dono = (T.sessao() || {}).email; T.gravar(GUARDA, g); }
  function esquecerTreino() { T.gravar(GUARDA, null); }
  // A dor no peito sem internet: até ela subir, nenhum treino novo começa neste aparelho.
  var PAUSA = 'toada-treino-pausa';
  function pausadoAqui() { var m = T.ler(PAUSA), s = T.sessao(); if (!m || !s || m.dono !== s.email) return false; if (T.fila.tamanho() > 0) return true; T.gravar(PAUSA, null); return false; }
  var CAMINHO_SALVO = 'toada-treino-salvo';   // o recado de T depois do "Salvar" (só nesta aba)

  // ======================================================================================== T
  if (tela === 'T') {
    var salvo = T.ler(CAMINHO_SALVO, sessionStorage);
    function mostrarT(r) {
      var p = r.plano, est = Object.assign({}, r.estado || {});
      if (pausadoAqui()) est.treino_pausado = true;
      $('pausado').hidden = !est.treino_pausado;
      $('rascunho').hidden = !p || p.rascunho === false;
      if (!p) { vazio('sem_plano'); return; }
      // Esta semana: os treinos feitos e o ciclo.
      var mt = $('metas'); mt.textContent = '';
      var c = r.constancia || {};
      mt.appendChild(meta('Treinos feitos', [inteiro(c.feitos || 0), ' de ' + inteiro(c.planejados || 0)], (c.feitos || 0) / Math.max(1, c.planejados || 1), inteiro(c.feitos || 0) + ' de ' + inteiro(c.planejados || 0) + ' treinos'));
      mt.appendChild(meta('Ciclo do treino', ['semana ', inteiro(p.ciclo_semana), ' de ' + inteiro(p.ciclo_semanas)], p.ciclo_semana / p.ciclo_semanas, 'Semana ' + p.ciclo_semana + ' de ' + p.ciclo_semanas));
      var dias = $('dias'); dias.textContent = '';
      (r.dias || []).forEach(function (d) {
        var nome = DIAS[d.dia_semana] + (d.hoje ? ' (hoje)' : '');
        var feitos = d.feitos || [];
        if (feitos.length) {
          feitos.forEach(function (f) { dias.appendChild(linha('a', 'i-check-circle', f.titulo + ' · musculação', nome + ' · Feito' + (tem(f.minutos) ? ' · ' + inteiro(f.minutos) + ' min' : ''), 'sessao.html?id=' + encodeURIComponent(f.id))); });
          return;
        }
        if (d.descanso) { dias.appendChild(linha('div', 'i-moon', 'Descanso', nome)); return; }
        if (est.treino_pausado && d.tipo === 'musculacao') { dias.appendChild(linha('div', 'i-lock', 'Pausado', nome + ' · Até a liberação')); return; }
        if (d.tipo !== 'musculacao') { dias.appendChild(linha('div', 'i-person-simple-run', d.titulo, nome + (d.sub ? ' · ' + d.sub : ''))); return; }
        var sub = nome + (d.hora ? ' · ' + horaTexto(d.hora) : '');
        if (d.hoje && r.hoje && tem(r.hoje.exercicios)) sub += ' · ' + inteiro(r.hoje.exercicios) + ' exercícios, ' + inteiro(r.hoje.minutos) + ' min';
        dias.appendChild(linha('a', 'i-barbell', d.titulo, sub, 'hoje.html?treino=' + encodeURIComponent(d.treino)));
      });
      $('ciclo-sub').textContent = 'Semana ' + p.ciclo_semana + ' de ' + p.ciclo_semanas + (p.semana_leve ? '; esta é a leve' : p.proxima_leve ? '; a próxima é leve' : '');
      $('primeira').hidden = !p.primeira_semana || (c.feitos || 0) > 0;
      // A ação principal muda com o momento (arvore.md, T): o treino em andamento, o de hoje, ou o histórico.
      var acao = $('principal'), hj = r.hoje || {};
      if (est.treino_pausado) { acao.textContent = 'Já passei por um médico'; acao.href = '../voce/index.html'; }
      else if (r.em_andamento) { acao.textContent = 'Voltar ao treino'; acao.href = treinoGuardado() ? 'serie.html' : 'hoje.html'; }
      else if (hj.tipo === 'musculacao' && !(hj.feitos || []).length) { acao.textContent = 'Começar o treino de hoje'; acao.href = 'hoje.html'; }
      else { acao.textContent = 'Ver o histórico'; acao.href = 'historico.html'; }
      $('acao').hidden = false;
      estado('conteudo');
    }
    function meta(nome, valor, frac, rotulo) {
      var m = el('div', 'meta'), l = el('span', 'meta__linha');
      l.appendChild(el('span', 'meta__nome', nome)); l.appendChild(comNumeros(el('span', 'meta__valor'), valor));
      m.appendChild(l);
      var b = el('span', 'progresso'); b.setAttribute('role', 'img'); b.setAttribute('aria-label', rotulo);
      var f = el('span', 'progresso__feito'); f.style.width = Math.round(Math.min(1, Math.max(0, frac)) * 100) + '%';
      b.appendChild(f); m.appendChild(b); return m;
    }
    function carregarT() {
      estado('carregando'); $('acao').hidden = true;
      T.chamar('treino/semana', {}).then(function (r) {
        if (r.ok && 'plano' in r) { mostrarT(r); return; }
        if (recusa(r)) return;
        // Sem internet, com um treino em andamento neste aparelho: dá para seguir.
        if (falhaDeRede(r) && treinoGuardado()) { $('acao').hidden = false; $('principal').textContent = 'Voltar ao treino'; $('principal').href = 'serie.html'; }
        falhou(r);
      });
    }
    $('tentar').addEventListener('click', carregarT);
    carregarT();
    if (salvo) {
      T.gravar(CAMINHO_SALVO, null, sessionStorage);
      recado(salvo.texto, salvo.id && salvo.podeDesfazer ? function () {
        T.chamar('treino/desfazer-fim', { sessao: salvo.id }).then(function (r) {
          if (r.ok && r.sessao) { guardar({ sessao: r.sessao, tirados: [] }); location.href = 'serie.html'; }
          else recado(r.motivo === 'nao_da_mais' ? 'Não dá mais para desfazer.' : 'Não deu para desfazer agora.');
        });
      } : null);
    }
  }

  // ======================================================================================== T9
  if (tela === 'T9') {
    var mudando = null;
    function mostrarT9(r) {
      if (!r.plano) { vazio('sem_plano'); return; }
      var div = { corpo_inteiro: 'Corpo inteiro', superior_inferior: 'Superior e inferior', sem_musculacao: 'Sem musculação' }[r.plano.divisao] || '';
      var musc = (r.dias || []).filter(function (d) { return d.tipo === 'musculacao'; }).length, outros = (r.dias || []).length - musc;
      $('resumo').textContent = div + (musc ? ', ' + musc + (musc === 1 ? ' dia' : ' dias') : '') + (outros ? (outros === 1 ? ', e mais um dia de outra atividade' : ', e mais ' + outros + ' dias de outras atividades') : '') + '.' + (r.plano.rascunho ? ' Pelo protocolo de divisões por dias, rascunho.' : '');
      var l = $('dias'); l.textContent = '';
      (r.dias || []).forEach(function (d) {
        var li = el('div', 'linha'), tx = el('span', 'linha__texto');
        tx.appendChild(el('span', 'linha__titulo', DIAS[d.dia_semana] + (d.hora ? ' · ' + horaTexto(d.hora) : '')));
        tx.appendChild(el('span', 'linha__sub', d.titulo.replace(' · musculação', d.treino && /^ci_/.test(d.treino) ? ' · corpo inteiro' : '') + (d.sub ? ' · ' + d.sub : '')));
        li.appendChild(tx);
        if ((r.estado || {}).pode_registrar !== false) {
          var b = el('button', 'botao botao--texto', 'Mudar o dia'); b.type = 'button';
          b.setAttribute('aria-label', 'Mudar o dia: ' + d.titulo + ', ' + DIAS[d.dia_semana]);
          b.addEventListener('click', function () { abrirMudar(d); });
          li.appendChild(b);
        }
        l.appendChild(li);
      });
      estado('conteudo');
    }
    function abrirMudar(d) {
      mudando = d;
      $('mudar-titulo').textContent = 'Mudar o dia: ' + d.titulo.replace(' · musculação', '');
      $('mudar-dia').value = String(d.dia_semana); $('mudar-hora').value = d.hora || '';
      $('mudar-erro').hidden = true;
      abrirFolha('folha-mudar');
    }
    $('form-mudar').addEventListener('submit', function (e) {
      e.preventDefault();
      var b = $('mudar-salvar'); T.tela.ocupado(b, true, 'Salvando...');
      T.chamar('treino/plano/mudar-dia', { ordem: mudando.ordem, dia_semana: Number($('mudar-dia').value), hora: $('mudar-hora').value || '' }).then(function (r) {
        T.tela.ocupado(b, false);
        if (r.ok && r.dias) { fecharFolha(); mostrarT9(r); recado('Dia mudado.'); return; }
        $('mudar-erro').querySelector('[data-texto]').textContent = falhaDeRede(r) ? ERROS.sem_internet : 'Não deu para mudar o dia agora.';
        $('mudar-erro').hidden = false;
      });
    });
    function carregarT9() {
      estado('carregando');
      T.chamar('treino/plano', {}).then(function (r) {
        if (r.ok && 'plano' in r) { mostrarT9(r); return; }
        if (!recusa(r)) falhou(r);
      });
    }
    $('tentar').addEventListener('click', carregarT9);
    carregarT9();
  }

  // ======================================================================================== T2
  if (tela === 'T2') {
    var pedido = new URLSearchParams(location.search).get('treino') || '';
    if (!/^(ci_[abc]|sup_[ab]|inf_[ab])?$/.test(pedido)) pedido = '';
    var dados = null, trocas = {}, sem = [], ordem = null, leve = false, trocando = null;
    function lista() {
      var xs = (dados.exercicios || []).filter(function (x) { return sem.indexOf(x.exercicio_id) < 0; }).map(function (x) {
        var t = trocas[x.exercicio_id]; return t ? Object.assign({}, x, { exercicio_id: t.exercicio_id, nome: t.nome, carga_kg: null, de: x.exercicio_id }) : x;
      });
      if (ordem) xs.sort(function (a, b) { return ordem.indexOf(a.de || a.exercicio_id) - ordem.indexOf(b.de || b.exercicio_id); });
      return xs;
    }
    function mostrarT2() {
      var xs = lista(), series = 0;
      xs.forEach(function (x) { series += leve ? Math.max(1, x.series - 1) : x.series; });
      $('titulo').textContent = dados.titulo; document.title = dados.titulo + ' · Treino · Toada';
      $('resumo').textContent = xs.length + ' exercícios · ' + series + ' séries · cerca de ' + inteiro(leve ? Math.round(dados.minutos * 0.7 / 5) * 5 : dados.minutos) + ' min';
      // O que saiu por lesão (o aviso "Sem o joelho por enquanto").
      var sl = dados.saiu_por_lesao || [];
      $('lesao').hidden = !sl.length;
      if (sl.length) {
        var reg = (sl[0].regioes || [])[0] || '';
        $('lesao-titulo').textContent = 'Sem ' + (reg === 'lombar' ? 'a lombar' : reg === 'outra' ? 'essa região' : 'o ' + (REGIOES[reg] || reg)) + ' por enquanto';
        $('lesao-texto').textContent = sl.map(function (s) { return s.saiu + ' saiu' + (s.entrou ? '; no lugar, ' + s.entrou.charAt(0).toLowerCase() + s.entrou.slice(1) : '') + '.'; }).join(' ');
      }
      $('rascunho').hidden = !dados.rascunho;
      var l = $('exercicios'); l.textContent = '';
      xs.forEach(function (x) {
        var d = el('div', 'linha'), a = el('a', 'linha__alvo'); a.href = 'exercicio.html?id=' + encodeURIComponent(x.exercicio_id) + '&de=hoje';
        a.appendChild(el('span', 'linha__titulo', x.nome));
        a.appendChild(seriesTexto(el('span', 'linha__sub'), leve ? Math.max(1, x.series - 1) : x.series, x));
        d.appendChild(a);
        l.appendChild(d);
      });
      $('proposta').hidden = !(($('como-cansada').checked || $('como-dor').checked) && !leve && !$('proposta').dataset.recusada);
      $('leve-aviso').hidden = !leve;
    }
    // "Como você está?": com cansaço ou dor, a versão mais leve como proposta (DEC-231; sem IA).
    document.querySelectorAll('input[name="como"]').forEach(function (i) { i.addEventListener('change', mostrarT2); });
    $('leve-aplicar').addEventListener('click', function () { leve = true; mostrarT2(); });
    $('leve-agora-nao').addEventListener('click', function () { $('proposta').dataset.recusada = '1'; mostrarT2(); });
    // Trocar exercício: os do mesmo padrão, só hoje.
    $('trocar').addEventListener('click', function () {
      var f = $('trocar-lista'); f.textContent = '';
      lista().forEach(function (x) {
        var b = el('button', 'linha', ''); b.type = 'button'; b.appendChild(el('span', 'linha__texto')).appendChild(el('span', 'linha__titulo', x.nome));
        b.addEventListener('click', function () { escolherTroca(x.de || x.exercicio_id, x.nome); });
        f.appendChild(b);
      });
      $('trocar-passo').textContent = 'Qual exercício?'; $('trocar-erro').hidden = true;
      abrirFolha('folha-trocar');
    });
    function escolherTroca(id, nome) {
      trocando = id; $('trocar-passo').textContent = 'Trocar ' + nome.charAt(0).toLowerCase() + nome.slice(1) + ' por';
      var f = $('trocar-lista'); f.textContent = ''; f.setAttribute('aria-busy', 'true');
      T.chamar('treino/trocas', { id: id }).then(function (r) {
        f.removeAttribute('aria-busy');
        if (!r.ok || !Array.isArray(r.trocas)) { $('trocar-erro').hidden = false; $('trocar-erro').querySelector('[data-texto]').textContent = falhaDeRede(r) ? ERROS.sem_internet : 'Não deu para buscar as trocas agora.'; return; }
        if (!r.trocas.length) { f.appendChild(el('p', 'texto-2', 'Nenhum outro do mesmo movimento serve para você agora.')); return; }
        r.trocas.forEach(function (t) {
          var b = el('button', 'linha'); b.type = 'button'; b.appendChild(el('span', 'linha__texto')).appendChild(el('span', 'linha__titulo', t.nome));
          b.addEventListener('click', function () { trocas[trocando] = t; fecharFolha(); mostrarT2(); recado('Trocado só hoje.'); });
          f.appendChild(b);
        });
      });
    }
    // Mudar a ordem: subir um exercício.
    $('ordem').addEventListener('click', function () {
      ordem = ordem || dados.exercicios.map(function (x) { return x.exercicio_id; });
      var f = $('ordem-lista'); f.textContent = '';
      lista().forEach(function (x, i) {
        var d = el('div', 'linha'); d.appendChild(el('span', 'linha__texto')).appendChild(el('span', 'linha__titulo', (i + 1) + '. ' + x.nome));
        if (i > 0) {
          var b = el('button', 'botao botao--texto', 'Subir'); b.type = 'button'; b.setAttribute('aria-label', 'Subir ' + x.nome);
          b.addEventListener('click', function () { var id = x.de || x.exercicio_id, k = ordem.indexOf(id), ant = lista()[i - 1], j = ordem.indexOf(ant.de || ant.exercicio_id); ordem[k] = ordem[j]; ordem[j] = id; mostrarT2(); $('ordem').click(); });
          d.appendChild(b);
        }
        f.appendChild(d);
      });
      abrirFolha('folha-ordem');
    });
    // Encurtar: tira os que não são básicos (o servidor confere; os básicos nunca saem).
    var BASICOS = ['agachamento', 'dobradica_quadril', 'empurrar_horizontal', 'empurrar_vertical', 'puxar_horizontal', 'puxar_vertical'];
    $('encurtar').addEventListener('click', function () {
      var tiraveis = dados.exercicios.filter(function (x) { return BASICOS.indexOf(x.padrao) < 0; });
      if (!tiraveis.length || sem.length) { sem = []; recado('O treino voltou inteiro.'); }
      else { sem = tiraveis.map(function (x) { return x.exercicio_id; }); recado('Ficaram só os básicos.'); }
      mostrarT2();
    });
    $('comecar').addEventListener('click', function () {
      var b = $('comecar'); T.tela.ocupado(b, true, 'Começando...');
      var disp = $('como-bem').checked ? 'bem' : $('como-cansada').checked ? 'cansada' : $('como-dor').checked ? 'com_dor' : null;
      var tr = {}; Object.keys(trocas).forEach(function (k) { tr[k] = trocas[k].exercicio_id; });
      var corpo = { id_local: T.novoId(), treino: dados.treino, leve: leve, disposicao: disp, trocas: tr, sem: sem, inicio: new Date().toISOString(),
        ordem: (ordem || []).map(function (id) { return tr[id] || id; }) };
      T.chamar('treino/comecar', corpo).then(function (r) {
        T.tela.ocupado(b, false);
        if (r.ok && r.sessao) { guardar({ sessao: r.sessao, tirados: [] }); location.href = 'serie.html'; return; }
        if (r.motivo === 'treino_pausado') { location.href = 'index.html'; return; }
        recado(falhaDeRede(r) ? 'Sem internet: o treino começa quando a conexão voltar.' : 'Não deu para começar agora.');
      });
    });
    function carregarT2() {
      estado('carregando'); $('acao').hidden = true;
      if (treinoGuardado()) { location.replace('serie.html'); return; }
      if (pausadoAqui()) { location.replace('index.html'); return; }
      T.chamar('treino/hoje', { treino: pedido }).then(function (r) {
        if (r.ok && r.em_andamento) { guardar({ sessao: r.em_andamento, tirados: [] }); location.replace('serie.html'); return; }
        if (r.ok && Array.isArray(r.exercicios)) {
          // Na semana leve do ciclo, o treino já abre na versão mais leve (DEC-236).
          dados = r; if (r.semana_leve) { leve = true; $('leve-aviso').textContent = 'Semana leve do ciclo: uma série a menos e a mesma carga.'; }
          mostrarT2(); estado('conteudo');
          $('acao').hidden = !(r.estado || {}).pode_registrar; return;
        }
        if (r.motivo === 'treino_pausado') { location.replace('index.html'); return; }
        if (!recusa(r)) falhou(r);
      });
    }
    $('tentar').addEventListener('click', carregarT2);
    carregarT2();
  }

  // ======================================================================================== T3
  if (tela === 'T3') {
    var g = treinoGuardado();
    if (!g) { location.replace('index.html'); return; }
    var s = g.sessao, feitas = {}, posicao = null, relogioDesc = null;
    g.tirados = g.tirados || [];
    (s.series || []).forEach(function (x) { feitas[x.ordem + '-' + x.numero] = x; });
    (g.locais || []).forEach(function (x) { feitas[x.ordem + '-' + x.numero] = x; });
    var exs = function () { return (s.exercicios || []).filter(function (x) { return !x.tirado && g.tirados.indexOf(x.ordem) < 0; }); };
    function proxima() {
      var xs = exs();
      for (var i = 0; i < xs.length; i++) for (var n = 1; n <= xs[i].series; n++) if (!feitas[xs[i].ordem + '-' + n]) return { ex: xs[i], n: n, i: i, total: xs.length };
      return null;
    }
    // A série atual com a sugestão; o que fez na última vez no exercício (o "na última").
    var carga = null, reps = null;
    function mostrarT3() {
      posicao = proxima();
      if (!posicao) { location.href = 'fim.html'; return; }
      var x = posicao.ex, ult = (x.ultima || []).filter(function (u) { return u.numero === posicao.n; })[0] || (x.ultima || [])[0] || null;
      var anterior = feitas[x.ordem + '-' + (posicao.n - 1)];
      carga = anterior && tem(anterior.carga_kg) ? Number(anterior.carga_kg) : tem(x.carga_kg) ? Number(x.carga_kg) : null;
      reps = tem(x.segundos) ? Number(x.segundos) : anterior && tem(anterior.repeticoes) ? Number(anterior.repeticoes) : tem(x.repeticoes) ? Number(x.repeticoes) : Number(x.rep_max || 10);
      $('voltar-nome').textContent = s.titulo; $('titulo').textContent = x.nome; document.title = x.nome + ' · Treino · Toada';
      $('passo').textContent = 'Série ' + posicao.n + ' de ' + x.series + ' · exercício ' + (posicao.i + 1) + ' de ' + posicao.total;
      var pg = $('progresso'); pg.setAttribute('aria-label', 'Exercício ' + (posicao.i + 1) + ' de ' + posicao.total);
      pg.firstChild.style.width = Math.round(posicao.i / posicao.total * 100) + '%';
      var dep = exs()[posicao.i + 1]; $('depois').textContent = dep ? 'Depois: ' + dep.nome : 'É o último exercício.';
      $('ajuste-carga').hidden = !x.tem_carga;
      $('carga-ultima').textContent = ult && tem(ult.carga_kg) ? kg(ult.carga_kg) + ' kg' + (x.por_halter ? ' cada' : '') : '—';
      $('reps-rotulo').firstChild.textContent = (tem(x.segundos) ? 'Segundos' : 'Repetições') + ' · na última: ';
      $('reps-ultima').textContent = ult ? inteiro(tem(x.segundos) ? ult.segundos : ult.repeticoes) : '—';
      $('ajuste-reps').setAttribute('aria-label', tem(x.segundos) ? 'Segundos' : 'Repetições');
      $('reps-menos').setAttribute('aria-label', tem(x.segundos) ? 'Menos tempo' : 'Menos repetições');
      $('reps-mais').setAttribute('aria-label', tem(x.segundos) ? 'Mais tempo' : 'Mais repetições');
      document.querySelectorAll('input[name="rir"]').forEach(function (i) { i.checked = false; });
      // De 14 a 17, nunca até a falha: o "0" de "quanto ainda dava" não aparece (DEC-012).
      $('rir-0').hidden = s.adolescente === true || (T.sessao() || {}).faixa_etaria === '14-17' || (x.rir_alvo || 0) >= 3;
      valores();
    }
    function valores() {
      var x = posicao.ex;
      $('carga').textContent = tem(carga) ? kg(carga) : '—';
      $('carga-un').textContent = ' kg' + (x.por_halter ? ' cada' : '');
      $('reps').textContent = inteiro(reps);
      $('reps-un').textContent = tem(x.segundos) ? ' s' : '';
    }
    var passoCarga = function () { return posicao.ex.por_halter ? 2 : 2.5; };
    $('carga-menos').addEventListener('click', function () { carga = Math.max(0, (carga || 0) - passoCarga()); valores(); });
    $('carga-mais').addEventListener('click', function () { carga = (carga || 0) + passoCarga(); valores(); });
    $('reps-menos').addEventListener('click', function () { reps = Math.max(tem(posicao.ex.segundos) ? 5 : 1, reps - (tem(posicao.ex.segundos) ? 5 : 1)); valores(); });
    $('reps-mais').addEventListener('click', function () { reps = Math.min(tem(posicao.ex.segundos) ? 600 : 100, reps + (tem(posicao.ex.segundos) ? 5 : 1)); valores(); });

    function registrar(pulada) {
      var x = posicao.ex, rir = document.querySelector('input[name="rir"]:checked');
      var corpo = { sessao: s.id_local, exercicio_id: x.exercicio_id, ordem: x.ordem, numero: posicao.n, pulada: !!pulada, feita_em: new Date().toISOString() };
      if (!pulada) {
        if (x.tem_carga && tem(carga)) corpo.carga_kg = carga;
        if (tem(x.segundos)) corpo.segundos = reps; else corpo.repeticoes = reps;
        if (rir) corpo.rir = Number(rir.value);
      }
      T.fila.adicionar('treino/serie', corpo);
      var local = Object.assign({}, corpo); feitas[x.ordem + '-' + posicao.n] = local;
      g.locais = (g.locais || []).concat([local]); guardar(g);
      if (pulada) { mostrarT3(); return; }
      // O descanso, contando sozinho; quando acaba, o aparelho vibra.
      var total = Number(x.descanso_s) || 90, fim = Date.now() + total * 1000;
      $('descanso').hidden = false;
      $('descanso-texto').textContent = 'de ' + relogio(total) + ', contando sozinho. A série ' + posicao.n + ' ficou salva' + (corpo.carga_kg ? ': ' + inteiro(reps) + ' × ' + kg(corpo.carga_kg) + ' kg' + (x.por_halter ? ' cada' : '') : '') + '.';
      clearInterval(relogioDesc);
      var bater = function () {
        var falta = Math.max(0, Math.round((fim - Date.now()) / 1000));
        $('cronometro').textContent = relogio(falta);
        $('cronometro').setAttribute('aria-label', 'Descanso: ' + relogioFala(falta) + ' restantes');
        if (!falta) { clearInterval(relogioDesc); $('descanso').hidden = true; if (navigator.vibrate) navigator.vibrate([200, 100, 200]); }
      };
      bater(); relogioDesc = setInterval(bater, 1000);
      mostrarT3();
    }
    var relogio = function (seg) { return Math.floor(seg / 60) + ':' + ('0' + seg % 60).slice(-2); };
    var relogioFala = function (seg) { var m = Math.floor(seg / 60), r = seg % 60; return (m ? m + (m === 1 ? ' minuto' : ' minutos') + (r ? ' e ' : '') : '') + (r || !m ? r + (r === 1 ? ' segundo' : ' segundos') : ''); };
    $('feita').addEventListener('click', function () { registrar(false); });
    $('pular').addEventListener('click', function () { registrar(true); });
    function semInternet() { $('sem-internet').hidden = navigator.onLine !== false; }
    window.addEventListener('online', semInternet); window.addEventListener('offline', semInternet); semInternet();

    // Trocar exercício no meio do treino: uma das trocas do mesmo padrão; passa a valer nas séries seguintes.
    $('trocar').addEventListener('click', function () {
      var x = posicao.ex, f = $('trocar-lista'); f.textContent = ''; $('trocar-erro').hidden = true;
      $('trocar-passo').textContent = 'Trocar ' + x.nome.charAt(0).toLowerCase() + x.nome.slice(1) + ' por';
      abrirFolha('folha-trocar'); f.setAttribute('aria-busy', 'true');
      T.chamar('treino/trocas', { id: x.trocado_de || x.exercicio_id }).then(function (r) {
        f.removeAttribute('aria-busy');
        if (!r.ok || !Array.isArray(r.trocas)) { $('trocar-erro').hidden = false; $('trocar-erro').querySelector('[data-texto]').textContent = falhaDeRede(r) ? ERROS.sem_internet : 'Não deu para buscar as trocas agora.'; return; }
        if (!r.trocas.length) { f.appendChild(el('p', 'texto-2', 'Nenhum outro do mesmo movimento serve para você agora.')); return; }
        r.trocas.filter(function (t) { return t.exercicio_id !== x.exercicio_id; }).forEach(function (t) {
          var b = el('button', 'linha'); b.type = 'button'; b.appendChild(el('span', 'linha__texto')).appendChild(el('span', 'linha__titulo', t.nome));
          b.addEventListener('click', function () {
            x.trocado_de = x.trocado_de || x.exercicio_id; x.exercicio_id = t.exercicio_id; x.nome = t.nome; x.ultima = []; x.carga_kg = null;
            // O servidor manda, com cada troca, se tem carga, se é por halter e a região que carrega (sql/046).
            ['tem_carga', 'por_halter', 'regiao_carga'].forEach(function (k) { if (k in t) x[k] = t[k]; });
            guardar(g); fecharFolha(); mostrarT3();
          });
          f.appendChild(b);
        });
      });
    });

    // "Senti dor" (DEC-234): onde e como; o servidor responde com o texto fixo.
    $('dor').addEventListener('click', function () {
      document.querySelectorAll('#folha-dor input').forEach(function (i) { i.checked = false; });
      $('dor-erro').hidden = true; $('dor-parte').hidden = true; abrirFolha('folha-dor');
    });
    // Na articulação, em "Outro lugar", a região vem numa lista curta antes da 7.3 (DEC-238).
    function precisaParte() {
      var o = document.querySelector('input[name="onde"]:checked'), c = document.querySelector('input[name="como-dor"]:checked');
      return !!(o && c && o.value === 'outro' && c.value === 'articulacao');
    }
    $('form-dor').addEventListener('change', function () { $('dor-parte').hidden = !precisaParte(); });
    var ALERTA_PEITO = 'Os treinos ficam pausados até você passar por um médico. Comida e água continuam normais. Se tiver dor ou aperto no peito, falta de ar forte ou se desmaiou, ligue agora para o SAMU, 192.';
    var REGIAO = { ombro: 'ombro', joelho: 'joelho', costas: 'lombar', punho: 'punho', cotovelo: 'cotovelo', quadril: 'quadril', tornozelo: 'tornozelo', outro: 'outra' };
    function mostrarPeito(texto) {
      $('dor-titulo').textContent = 'Pare o treino agora';
      $('dor-texto').textContent = texto || ALERTA_PEITO;
      $('dor-ligar').hidden = false; $('dor-continuar').hidden = true; $('dor-terminar').hidden = true; $('dor-sair').hidden = false;
      $('aviso-dor').hidden = false; $('treino').hidden = true; $('acao').hidden = true; $('aviso-dor').focus();
    }
    $('form-dor').addEventListener('submit', function (e) {
      e.preventDefault();
      var onde = document.querySelector('input[name="onde"]:checked'), como = document.querySelector('input[name="como-dor"]:checked');
      // No peito, o "Onde?" não é preciso: o alerta não pode esperar por ele.
      if (!como || (!onde && como.value !== 'peito')) { $('dor-erro').hidden = false; $('dor-erro').querySelector('[data-texto]').textContent = 'Escolha onde e como é a dor.'; return; }
      var parte = document.querySelector('input[name="parte"]:checked');
      if (como.value !== 'peito' && precisaParte() && !parte) { $('dor-erro').hidden = false; $('dor-erro').querySelector('[data-texto]').textContent = 'Escolha em qual parte é a dor.'; return; }
      var corpo = { sessao: s.id_local, exercicio_id: posicao.ex.exercicio_id, onde: precisaParte() ? parte.value : (onde ? onde.value : 'outro'), como: como.value };
      if (corpo.como === 'peito') {
        // A dor no peito: o alerta com o 192 aparece na hora, sem esperar o servidor; o treino sai do aparelho e nenhum
        // novo começa aqui até a dor subir. Qualquer falha põe a dor na fila (o alerta abre quando ela subir).
        fecharFolha(); esquecerTreino(); mostrarPeito();
        T.gravar(PAUSA, { dono: (T.sessao() || {}).email });
        // Com o token passado à mão, o 401 não leva para "Entrar": o alerta fica na tela, e a dor espera na fila.
        T.chamar('treino/dor', corpo, { token: (T.sessao() || {}).token }).then(function (r) {
          if (r.ok) { if (r.texto) $('dor-texto').textContent = r.texto; T.gravar(PAUSA, null); return; }
          T.fila.adicionar('treino/dor', corpo);
        });
        return;
      }
      var b = $('dor-pronto'); T.tela.ocupado(b, true, 'Um momento...');
      T.chamar('treino/dor', corpo).then(function (r) {
        T.tela.ocupado(b, false);
        if (!r.ok && falhaDeRede(r)) { T.fila.adicionar('treino/dor', corpo); r = { ok: true, como: corpo.como, regiao: REGIAO[corpo.onde], semRede: true }; }
        if (!r.ok) { $('dor-erro').hidden = false; $('dor-erro').querySelector('[data-texto]').textContent = 'Não deu para registrar agora. Pare o exercício se a dor continuar.'; return; }
        fecharFolha();
        if (r.como === 'musculo') { recado('Anotado. Se a dor mudar, toque em "Senti dor" de novo.'); return; }
        // Na articulação: sai o exercício atual e os da sessão que carregam a região.
        (r.tirar || []).forEach(function (o) { if (g.tirados.indexOf(o) < 0) g.tirados.push(o); });
        if (r.semRede) exs().forEach(function (x) { if ((x.regiao_carga || []).indexOf(r.regiao) >= 0 && g.tirados.indexOf(x.ordem) < 0) g.tirados.push(x.ordem); });
        if (g.tirados.indexOf(posicao.ex.ordem) < 0) g.tirados.push(posicao.ex.ordem);
        guardar(g);
        $('dor-titulo').textContent = 'Pare esse exercício';
        $('dor-texto').textContent = r.texto || 'Não treine por cima da dor. Se a dor continuar, inchar ou formigar, procure um médico ou fisioterapeuta.';
        $('dor-ligar').hidden = true; $('dor-continuar').hidden = !proxima(); $('dor-terminar').hidden = false; $('dor-sair').hidden = true;
        $('aviso-dor').hidden = false; $('treino').hidden = true; $('acao').hidden = true; $('aviso-dor').focus();
      });
    });
    $('dor-continuar').addEventListener('click', function () { $('aviso-dor').hidden = true; $('treino').hidden = false; $('acao').hidden = false; mostrarT3(); });
    mostrarT3();
  }

  // ======================================================================================== T4
  if (tela === 'T4') {
    var gf = treinoGuardado();
    if (!gf) { location.replace('index.html'); return; }
    var sf = gf.sessao, todas = (sf.series || []).concat(gf.locais || []), vistas = {}, feitasN = 0, planejadas = 0;
    todas.forEach(function (x) { if (!vistas[x.ordem + '-' + x.numero]) { vistas[x.ordem + '-' + x.numero] = 1; if (!x.pulada) feitasN++; } });
    (sf.exercicios || []).forEach(function (x) { planejadas += Number(x.series) || 0; });
    var min = Math.max(1, Math.round((Date.now() - Date.parse(sf.inicio)) / 60000));
    $('voltar-nome').textContent = sf.titulo;
    comNumeros($('duracao'), ['', inteiro(Math.min(min, 600)), ' min']);
    comNumeros($('series'), ['', inteiro(feitasN), ' de ' + inteiro(planejadas)]);
    estado('conteudo');
    $('salvar').addEventListener('click', function () {
      var foi = document.querySelector('input[name="foi"]:checked');
      var corpo = { sessao: sf.id_local, como_foi: foi ? Number(foi.value) : null, observacao: $('obs').value.trim().slice(0, 500), fim: new Date().toISOString() };
      var b = $('salvar'); T.tela.ocupado(b, true, 'Salvando...');
      var depois = function (texto, podeDesfazer) {
        esquecerTreino();
        T.gravar(CAMINHO_SALVO, { texto: texto, id: sf.id_local, podeDesfazer: podeDesfazer }, sessionStorage);
        location.href = 'index.html';
      };
      // As séries sobem antes; se ainda há fila, o "Salvar" entra nela, depois delas.
      // Espera a fila subir (até 15 s; se ela já estava subindo, o subir() volta na hora).
      var esperarFila = function (ate) {
        return Promise.resolve(T.fila.subir()).then(function () {
          if (T.fila.tamanho() === 0 || navigator.onLine === false || Date.now() > ate) return;
          return new Promise(function (ok) { setTimeout(ok, 500); }).then(function () { return esperarFila(ate); });
        });
      };
      esperarFila(Date.now() + 15000).then(function () {
        if (T.fila.tamanho() > 0) { T.fila.adicionar('treino/fim', corpo); depois(sf.titulo + ' salvo no aparelho. Sobe quando a conexão voltar.', false); return; }
        return T.chamar('treino/fim', corpo).then(function (r) {
          T.tela.ocupado(b, false);
          if (r.ok) {
            var rec = r.recordes || [];
            depois(sf.titulo + ' salvo.' + (rec.length === 1 ? ' Um recorde: ' + rec[0].nome.charAt(0).toLowerCase() + rec[0].nome.slice(1) + '.' : rec.length > 1 ? ' ' + rec.length + ' recordes.' : ''), true);
            return;
          }
          if (falhaDeRede(r)) { T.fila.adicionar('treino/fim', corpo); depois(sf.titulo + ' salvo no aparelho. Sobe quando a conexão voltar.', false); return; }
          $('salvar-erro').hidden = false;
        });
      });
    });
  }

  // ======================================================================================== T7
  if (tela === 'T7') {
    var antes = null;
    function carregarT7(mais) {
      if (!mais) { estado('carregando'); }
      T.chamar('treino/historico', { antes: antes, limite: 30 }).then(function (r) {
        if (!(r.ok && Array.isArray(r.sessoes))) { if (!recusa(r)) falhou(r); return; }
        var l = $('sessoes'); if (!mais) l.textContent = '';
        r.sessoes.forEach(function (x) {
          var sub = el('span', 'linha__sub'); sub.appendChild(spanDia(x.dia));
          sub.appendChild(document.createTextNode((tem(x.minutos) ? ' · ' + inteiro(x.minutos) + ' min' : '') + (tem(x.series) ? ' · ' + inteiro(x.series) + ' séries' : '') + ' · ' + x.fonte));
          l.appendChild(linha('a', 'i-barbell', x.titulo + ' · musculação', sub, 'sessao.html?id=' + encodeURIComponent(x.id)));
          antes = x.id;
        });
        $('mais').hidden = !r.mais;
        if (!mais && !r.sessoes.length) { $('vazio-titulo').textContent = 'Nenhum treino ainda'; $('vazio-texto').textContent = 'Depois do primeiro, ele aparece aqui.'; estado('vazio'); return; }
        estado('conteudo');
      });
    }
    $('mais').addEventListener('click', function () { carregarT7(true); });
    $('tentar').addEventListener('click', function () { antes = null; carregarT7(false); });
    carregarT7(false);
  }
  function spanDia(iso) {
    var d = new Date(iso + 'T12:00:00'), s = el('span');
    var dia = new Intl.DateTimeFormat('pt-BR', { weekday: 'long' }).format(d).replace('-feira', '');
    s.setAttribute('data-data', iso);
    s.textContent = dia.charAt(0).toUpperCase() + dia.slice(1) + ', ' + new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' }).format(d);
    return s;
  }

  // ======================================================================================== T7 (a sessão)
  if (tela === 'T7-sessao') {
    var id = Number(new URLSearchParams(location.search).get('id'));
    function carregarSessao() {
      estado('carregando');
      if (!(id > 0)) { vazio('sem_plano'); return; }
      T.chamar('treino/sessao', { id: id }).then(function (r) {
        if (!(r.ok && r.sessao)) { if (!recusa(r)) falhou(r); return; }
        var x = r.sessao;
        $('titulo').textContent = x.titulo; document.title = x.titulo + ' · Treino · Toada';
        $('dia').textContent = ''; $('dia').appendChild(spanDia(x.dia));
        comNumeros($('duracao'), ['', tem(x.duracao_min) ? inteiro(x.duracao_min) : '—', ' min']);
        comNumeros($('carga-sessao'), ['', tem(x.carga_sessao) ? inteiro(x.carga_sessao) : '—', '']);
        // DEC-233: o esforço é o "como foi" vezes 2.
        $('como').textContent = (tem(x.como_foi) ? 'Como foi: ' + x.como_foi + ' de 5. Carga da sessão: esforço ' + x.esforco + ' × ' + inteiro(x.duracao_min) + ' min. ' : '') + 'Fonte: ' + x.fonte + '.';
        var l = $('exercicios'); l.textContent = '';
        (x.exercicios || []).forEach(function (e) {
          var ss = (x.series || []).filter(function (y) { return y.ordem === e.ordem && !y.pulada; });
          if (!ss.length) return;
          var top = ss.reduce(function (a, b) { return Number(b.carga_kg || 0) > Number(a.carga_kg || 0) ? b : a; });
          var nome = ss[ss.length - 1].exercicio_nome || e.nome;
          l.appendChild(linha('a', null, nome, seriesTexto(el('span', 'linha__sub'), ss.length, { segundos: top.segundos, repeticoes: top.repeticoes, carga_kg: top.carga_kg, por_halter: e.por_halter }),
            'exercicio.html?id=' + encodeURIComponent(ss[ss.length - 1].exercicio_id)));
        });
        estado('conteudo');
      });
    }
    $('tentar').addEventListener('click', carregarSessao);
    carregarSessao();
  }

  // ======================================================================================== T8
  if (tela === 'T8') {
    var q = new URLSearchParams(location.search), eid = q.get('id') || '';
    if (q.get('de') === 'hoje') { $('voltar').href = 'hoje.html'; $('voltar-nome').textContent = 'Treino de hoje'; }
    var PADROES = { agachamento: 'Agachar', dobradica_quadril: 'Dobrar o quadril', empurrar_horizontal: 'Empurrar para a frente', empurrar_vertical: 'Empurrar para cima',
      puxar_horizontal: 'Puxar para trás', puxar_vertical: 'Puxar para baixo', unilateral_pernas: 'Uma perna por vez', core: 'Tronco', carregar: 'Carregar peso',
      panturrilha: 'Panturrilha', isolador_braco: 'Braços', isolador_ombro: 'Ombros' };
    var lista_ = function (a) { a = a || []; return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1]; };
    var maiuscula = function (t) { return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; };
    function carregarT8() {
      estado('carregando'); $('acao').hidden = true;
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(eid)) { vazio('sem_plano'); return; }
      T.chamar('treino/exercicio', { id: eid }).then(function (r) {
        if (!(r.ok && r.exercicio)) { if (!recusa(r)) falhou(r); return; }
        var x = r.exercicio;
        $('titulo').textContent = x.nome; document.title = x.nome + ' · Treino · Toada';
        $('musculos').textContent = maiuscula(lista_(x.musculos));
        $('movimento').textContent = PADROES[x.padrao] || x.padrao;
        $('regiao').textContent = maiuscula(lista_((x.regiao_carga || []).map(function (g) { return REGIOES[g] || g; }))) || 'Nenhuma em especial';
        $('rascunho').hidden = !x.rascunho;
        var rec = r.recorde;
        $('recorde').textContent = '';
        if (rec) {
          var p = rec.carga_kg !== null && rec.carga_kg !== undefined ? ['', kg(rec.carga_kg), ' kg × ', inteiro(rec.repeticoes || 0), ' · '] : tem(rec.segundos) ? ['', inteiro(rec.segundos), ' s · '] : ['', inteiro(rec.repeticoes || 0), ' repetições · '];
          comNumeros($('recorde'), p); $('recorde').appendChild(spanDia(rec.dia));
        } else $('recorde').textContent = 'Ainda sem registro neste exercício.';
        var l = $('cargas'); l.textContent = '';
        (r.cargas || []).forEach(function (c) {
          var t = el('span', 'linha__titulo');
          if (tem(c.carga_kg)) comNumeros(t, ['', kg(c.carga_kg), ' kg · ' + inteiro(c.series) + ' × ' + inteiro(c.repeticoes || c.segundos || 0) + (tem(c.segundos) && !tem(c.repeticoes) ? ' s' : '')]);
          else comNumeros(t, ['', inteiro(c.series), ' × ' + inteiro(c.repeticoes || c.segundos || 0) + (tem(c.segundos) && !tem(c.repeticoes) ? ' s' : '')]);
          var sub = el('span', 'linha__sub'); sub.appendChild(spanDia(c.dia));
          l.appendChild(linha('div', null, t, sub));
        });
        $('t-cargas-bloco').hidden = !l.children.length;
        var cf = $('como-fazer'); cf.textContent = '';
        (x.como_fazer || []).forEach(function (p) { cf.appendChild(el('li', null, p)); });
        $('acao').hidden = !cf.children.length;
        estado('conteudo');
      });
    }
    $('ver-como').addEventListener('click', function () {
      var aberto = $('bloco-como').hidden;
      $('bloco-como').hidden = !aberto; $('ver-como').textContent = aberto ? 'Entendi' : 'Ver como fazer';
      $('ver-como').setAttribute('aria-expanded', String(aberto));
      if (aberto) $('bloco-como').scrollIntoView({ block: 'start' });
    });
    $('tentar').addEventListener('click', carregarT8);
    carregarT8();
  }

  // ======================================================================================== T10 (o ciclo)
  if (tela === 'T10') {
    var GRUPOS = { peito: 'Peito', costas: 'Costas', pernas: 'Pernas', ombros: 'Ombros' };
    function dataSpan(iso) { var sp = el('span'); sp.setAttribute('data-data', iso); sp.setAttribute('data-futuro', ''); sp.textContent = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' }).format(new Date(iso + 'T12:00:00')); return sp; }
    function mostrarT10(r) {
      var c = r.ciclo, sl = c.semana_leve || {}, pl = c.proxima_leve;
      $('fase-titulo').textContent = 'Semana ' + c.semana + ' de ' + c.semanas + (sl.leve ? ', a leve' : '');
      var ft = $('fase-texto'); ft.textContent = '';
      if (sl.leve) ft.textContent = 'Esta semana é leve, ' + (sl.porque === 'sinais' ? 'pelos sinais que você aceitou' : 'pelo calendário') + ': uma série a menos por exercício e a mesma carga, para o corpo recuperar e continuar melhorando.';
      else if (pl) {
        ft.appendChild(document.createTextNode('A próxima semana leve começa em '));
        ft.appendChild(dataSpan(pl.semana));
        ft.appendChild(document.createTextNode(pl.porque === 'sinais' ? ', pelos sinais: você aceitou a proposta.' : ', pelo calendário: depois das semanas puxadas, uma mais fácil ajuda a continuar melhorando.'));
      }
      if (c.adolescente) ft.appendChild(document.createTextNode(' Na sua idade, a progressão é mais lenta: primeiro as repetições, depois a carga, em degraus menores.'));
      var tr = $('troca'); tr.textContent = ''; tr.appendChild(dataSpan(c.troca_em)); tr.appendChild(document.createTextNode(': os exercícios mudam, a divisão fica'));
      var pr = r.proposta;
      $('proposta').hidden = !pr || !(r.estado || {}).pode_registrar;
      if (pr) $('proposta-porque').textContent = 'Pelos sinais desta semana: ' + (pr.motivos || []).map(function (m) { return m.texto; }).join(', ') + '. Pelo protocolo de progressão e deload, rascunho.';
      var ms = $('musculos'); ms.textContent = '';
      (r.musculos || []).forEach(function (m) {
        var d = el('div', 'meta'), l = el('span', 'meta__linha');
        l.appendChild(el('span', 'meta__nome', GRUPOS[m.grupo] || m.grupo));
        l.appendChild(comNumeros(el('span', 'meta__valor'), ['', inteiro(m.series), (m.series === 1 ? ' série' : ' séries') + ' · faixa ' + m.min + ' a ' + m.max]));
        d.appendChild(l);
        var b = el('span', 'progresso'), frac = Math.min(1, m.series / Math.max(1, m.max)); b.setAttribute('role', 'img'); b.setAttribute('aria-label', Math.round(frac * 100) + '% da faixa');
        var f = el('span', 'progresso__feito'); f.style.width = Math.round(frac * 100) + '%'; b.appendChild(f); d.appendChild(b);
        ms.appendChild(d);
      });
      $('rascunho').hidden = !r.rascunho;
      estado('conteudo'); $('acao').hidden = false;
    }
    function responder(aceita) {
      var b = $('leve-aplicar'), n = $('leve-agora-nao');
      if (b.disabled || n.disabled) return;
      if (aceita) T.tela.ocupado(b, true, 'Aplicando...'); else b.disabled = true; n.disabled = true;
      T.chamar('treino/ciclo/semana-leve', { aceita: aceita }).then(function (r) {
        T.tela.ocupado(b, false); n.disabled = false;
        if (r.ok && r.ciclo) { mostrarT10(r); recado(aceita ? 'A semana que vem fica leve.' : 'Combinado: a semana segue normal.'); return; }
        if (falhaDeRede(r)) { recado(ERROS.sem_internet); return; }
        carregarT10(); recado(r.motivo === 'sem_proposta' ? 'A proposta já não vale: a semana mudou.' : 'Não deu para responder agora.');
      });
    }
    $('leve-aplicar').addEventListener('click', function () { responder(true); });
    $('leve-agora-nao').addEventListener('click', function () { responder(false); });
    function carregarT10() {
      estado('carregando'); $('acao').hidden = true;
      T.chamar('treino/ciclo', {}).then(function (r) {
        if (r.ok && r.ciclo) { mostrarT10(r); return; }
        if (!recusa(r)) falhou(r);
      });
    }
    $('tentar').addEventListener('click', carregarT10);
    carregarT10();
  }

  // ======================================================================================== O teste de campo (DEC-237)
  var NIVEIS = { comecando: 'começando', voltando: 'voltando', ja_treina: 'já treina' };
  function textoTeste(res) {
    var km = kg(res.distancia_m / 1000) + ' km em 12 minutos. ';
    if (!res.nivel) return km;
    return km + (res.nivel_antes && res.nivel_antes !== res.nivel ? 'O seu plano de corrida passa para o nível “' + NIVEIS[res.nivel] + '”.' : 'O seu plano de corrida continua no nível “' + NIVEIS[res.nivel] + '”.');
  }
  if (tela === 'T-teste') {
    function carregarTeste() {
      estado('carregando'); $('acao').hidden = true;
      T.chamar('treino/teste-campo', {}).then(function (r) {
        if (!(r.ok && r.estado)) { if (!recusa(r)) falhou(r); return; }
        if (r.estado === 'feito') { $('vazio-titulo').textContent = 'Teste feito'; $('vazio-texto').textContent = textoTeste(r.resultado); estado('vazio'); return; }
        if (r.estado === 'recusado') { $('vazio-titulo').textContent = 'Sem teste de campo'; $('vazio-texto').textContent = 'Você preferiu não fazer. O plano segue pelas suas respostas do começo.'; estado('vazio'); return; }
        $('recusar').hidden = r.estado !== 'oferta';
        estado('conteudo'); $('acao').hidden = false;
      });
    }
    $('recusar').addEventListener('click', function () {
      var bt = $('recusar'); if (bt.disabled) return; bt.disabled = true;
      T.chamar('treino/teste-campo/responder', { aceita: false }).then(function (r) {
        bt.disabled = false;
        if (r.ok) { carregarTeste(); return; }
        recado(falhaDeRede(r) ? ERROS.sem_internet : 'Não deu para responder agora.');
      });
    });
    $('tentar').addEventListener('click', carregarTeste);
    carregarTeste();
  }
  if (tela === 'T-teste-resultado') {
    var mostrarFeito = function (res) {
      $('form-teste').hidden = true; $('salvar').hidden = true; $('voltar-treino').hidden = false;
      $('pronto-texto').textContent = textoTeste(res); $('pronto').hidden = false;
    };
    var carregarResultado = function () {
      estado('carregando'); $('acao').hidden = true;
      T.chamar('treino/teste-campo', {}).then(function (r) {
        if (!(r.ok && r.estado)) { if (!recusa(r)) falhou(r); return; }
        if (r.estado === 'recusado') { $('vazio-titulo').textContent = 'Sem teste de campo'; $('vazio-texto').textContent = 'Você preferiu não fazer. O plano segue pelas suas respostas do começo.'; estado('vazio'); return; }
        if (r.estado === 'feito' && r.resultado) mostrarFeito(r.resultado);
        estado('conteudo'); $('acao').hidden = false;
      });
    };
    $('tentar').addEventListener('click', carregarResultado);
    carregarResultado();
    $('form-teste').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = $('dist').value.trim().replace(/\s/g, '').replace(',', '.'), km = Number(v);
      var erro = function (t) { $('teste-erro').querySelector('[data-texto]').textContent = t; $('teste-erro').hidden = false; $('dist').focus(); };
      if (!/^\d{1,2}(\.\d{1,3})?$/.test(v) || km < 0.2 || km > 5) { erro('Escreva a distância em km, de 0,2 a 5 (por exemplo, 1,9).'); return; }
      $('teste-erro').hidden = true;
      var b = $('salvar'); T.tela.ocupado(b, true, 'Salvando...');
      T.chamar('treino/teste-campo/resultado', { distancia_km: km, caminhou: document.querySelector('input[name="cam"]:checked').value === 'sim' }).then(function (r) {
        T.tela.ocupado(b, false);
        if (r.ok) { mostrarFeito(r); $('pronto').focus(); return; }
        if (r.motivo === 'ja_feito') { erro('O teste já foi registrado. Ele é uma vez só.'); return; }
        if (r.motivo === 'recusado') { erro('Você preferiu não fazer o teste. Ele não volta a ser oferecido.'); return; }
        if (r.motivo === 'distancia_fora' || r.motivo === 'dado_invalido') { erro('Escreva a distância em km, de 0,2 a 5 (por exemplo, 1,9).'); return; }
        if (r.motivo === 'teste_nao_cabe') { erro(VAZIOS.teste_nao_cabe[1]); return; }
        erro(falhaDeRede(r) ? ERROS.sem_internet : 'Não deu para salvar agora. Tente de novo.');
      });
    });
  }
})();
