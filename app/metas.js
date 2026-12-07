/*
  Comida (C, por enquanto só a linha das metas), Metas do dia (C8), Mudar meta (C8, variante) e "Por que este número"
  (PQ), as telas reais (PR 18; DEC-174 e DEC-175 no toada-sistema).
  Falam com o workflow 34 (POST /metas, /metas/mudar e /metas/por-que), sempre com a sessão.
  - Quem decide o que aparece é o servidor: de 14 a 17, na gestação, com transtorno alimentar ou com um alerta que
    esconde as calorias, o 34 não manda o gasto nem as calorias (sem_meta.calorias_a_vista); a tela também não os mostra
    quando a faixa que o servidor devolve é 14 a 17. O app nunca calcula a faixa.
  - Nada das metas fica guardado no aparelho: a tela pergunta ao servidor cada vez que abre.
  - Nada do que vem do servidor vai para o HTML como código: só textContent.
*/
(function () {
  var T = window.Toada;
  var tela = document.documentElement.dataset.tela;
  var pagina = location.pathname.split('/').pop() || 'index.html';
  var $ = function (id) { return document.getElementById(id); };
  // Os ícones, a partir da pasta deste script (app/), para as telas de app/ e de app/comida/.
  var ICONES = new URL('../assets/icones/phosphor.svg', document.currentScript.src).href;
  var hojeIso = function () { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()); };
  document.documentElement.dataset.hoje = hojeIso();

  if (!T.sessao()) { T.sessaoAcabou(); return; }

  // ---------- Números, datas e textos (voz.md, "Números, datas e unidades") ----------
  var inteiro = function (n) { return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(Math.round(Number(n))); };
  var umaCasa = function (n) { return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Number(n)); };
  var diaMes = function (iso) { return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(iso)); };
  // A data "AAAA-MM-DD" (sem hora) não muda de dia com o fuso.
  var tem = function (v) { return v !== null && v !== undefined && v !== '' && !isNaN(Number(v)); };

  // Cada número: o nome, a unidade e como escrever.
  var NUMEROS = {
    gasto: { nome: 'Gasto estimado', titulo: 'Por que este gasto estimado', un: 'kcal', fmt: inteiro, depois: ' kcal por dia, sem treino', aprox: true },
    calorias: { nome: 'Calorias', titulo: 'Por que esta meta de calorias', un: 'kcal', fmt: inteiro, depois: ' kcal por dia' },
    proteina: { nome: 'Proteína', titulo: 'Por que esta meta de proteína', un: 'g', fmt: inteiro, depois: ' g por dia' },
    agua: { nome: 'Água', titulo: 'Por que esta meta de água', un: 'L', fmt: umaCasa, depois: ' L por dia' },
    refeicoes: { nome: 'Refeições', titulo: 'Por que esta meta de refeições', un: 'refeições', fmt: inteiro, depois: ' refeições por dia' },
  };
  var comUnidade = function (k, v) { return NUMEROS[k].fmt(v) + ' ' + NUMEROS[k].un; };

  // Os limites fixos (ciencia.md; a regra de cada ponta vem do sql/021).
  var REGRA = {
    piso: 'o piso de calorias', deficit_maximo: 'o déficit máximo seguro', sem_deficit: 'o seu gasto do dia (agora, sem déficit para você)',
    ganho_maximo: 'o ganho máximo seguro por semana', proteina_minima: 'o mínimo de proteína', proteina_teto: 'o teto de proteína',
    sem_proteina_alta: 'o teto de proteína para você', teto_14_17: 'o teto da sua idade', faixa_agua: 'a faixa segura de água',
  };
  var regraDe = function (r) { return Object.prototype.hasOwnProperty.call(REGRA, r) ? REGRA[r] : 'um limite seguro'; };

  // A última mudança (historico_metas), numa frase.
  var MOTIVOS = {
    mudada_pela_pessoa: 'você mudou', voltou_ao_calculo: 'voltou ao cálculo', recalculada: 'o cálculo mudou com os seus dados',
    limitada: 'um limite seguro cortou a meta escolhida', proposta_aplicada: 'você aplicou uma proposta da Dani',
  };
  function mudanca(k, u) {
    if (!u || !u.em) return 'Sem mudança desde o começo';
    var t = diaMes(u.em) + ': ' + (MOTIVOS[u.motivo] || 'mudou');
    if (tem(u.antes) && tem(u.depois)) t += ', de ' + NUMEROS[k].fmt(u.antes) + ' para ' + comUnidade(k, u.depois);
    else if (tem(u.depois)) t += ', para ' + comUnidade(k, u.depois);
    return t;
  }

  var ERROS = {
    sem_internet: 'Sem internet agora. Confira a conexão e tente de novo.',
    erro: 'Não deu para carregar agora. Tente de novo em alguns minutos.',
  };
  var semCaloriasPelaFaixa = function (faixa) { return faixa === '14-17'; };

  function icone(nome, classe) {
    var NS = 'http://www.w3.org/2000/svg';
    var s = document.createElementNS(NS, 'svg'); s.setAttribute('class', 'icone' + (classe ? ' ' + classe : '')); s.setAttribute('aria-hidden', 'true');
    var u = document.createElementNS(NS, 'use'); u.setAttribute('href', ICONES + '#' + nome);
    s.appendChild(u); return s;
  }
  // "Proteína: 140 g", com o número marcado.
  function tituloComNumero(rotulo, antes, numero, depois) {
    var t = document.createElement('span'); t.className = 'linha__titulo';
    t.appendChild(document.createTextNode(rotulo + antes));
    var n = document.createElement('span'); n.className = 'num'; n.textContent = numero; t.appendChild(n);
    t.appendChild(document.createTextNode(depois)); return t;
  }
  // Uma linha que abre o PQ do número.
  function linhaPq(k, titulo, sub) {
    var a = document.createElement('a'); a.className = 'linha'; a.href = '../pq.html?numero=' + k + '&de=metas';
    var tx = document.createElement('span'); tx.className = 'linha__texto';
    var s = document.createElement('span'); s.className = 'linha__sub'; s.textContent = sub;
    tx.appendChild(titulo); tx.appendChild(s); a.appendChild(tx); a.appendChild(icone('i-info', 'linha__fim'));
    return a;
  }

  // Os estados da carga: carregando, deu errado, vazio (com o motivo) e o conteúdo.
  function estado(qual, texto) {
    ['carregando', 'falhou', 'vazio', 'conteudo'].forEach(function (id) { if ($(id)) $(id).hidden = id !== qual; });
    if ($('acao')) $('acao').hidden = qual !== 'conteudo';
    if (qual === 'falhou') $('falhou').querySelector('[data-texto]').textContent = texto || ERROS.erro;
  }
  var VAZIOS = {
    sem_consentimento: ['Sem a permissão dos dados de saúde', 'Sem ela, o Toada não calcula metas. Dá para dar a permissão de novo em Privacidade e dados.', true],
    sem_perfil: ['As metas ainda não estão prontas', 'As respostas do começo ainda não chegaram ao servidor. Com internet, elas sobem sozinhas, e as metas aparecem aqui.'],
    sem_metas: ['As metas de hoje ainda não foram calculadas', 'Abra Metas do dia e volte aqui.'],
    aguardando: ['Falta o seu responsável', 'A conta abre quando o seu responsável confirmar o vínculo. Depois, as metas aparecem aqui.'],
    sem_meta: ['Sem esta meta hoje', 'Este número não está nas suas metas de hoje.'],
    numero_invalido: ['Este número não existe', 'Volte e toque num número das metas.'],
  };
  function vazio(motivo) {
    var v = VAZIOS[motivo];
    $('vazio-titulo').textContent = v[0]; $('vazio-texto').textContent = v[1];
    if ($('vazio-privacidade')) $('vazio-privacidade').hidden = !v[2];
    estado('vazio');
  }
  // Um motivo de recusa do 34 vira o estado da tela.
  function recusa(r) {
    if (r.motivo === 'sem_conta' && (T.sessao() || {}).estado === 'aguardando_responsavel') { vazio('aguardando'); return; }
    if (Object.prototype.hasOwnProperty.call(VAZIOS, r.motivo)) { vazio(r.motivo); return; }
    estado('falhou', r.motivo === 'sem_internet' ? ERROS.sem_internet : ERROS.erro);
  }

  // ---------- Comida (C), enquanto o registro da comida não chega (PR 21 e 22) ----------
  if (tela === 'C') { $('hoje').setAttribute('data-data', hojeIso()); return; }

  // ---------- Metas do dia (C8) ----------
  var ORIGEM = {
    calorias: 'Pela sua altura, peso, idade, rotina e objetivo',
    proteina: 'Pelo seu peso e objetivo',
    agua: 'Pelo seu peso',
    refeicoes: 'Regra do Toada',
  };
  function deOndeVeio(r, k) {
    var esc = (r.escolhidas || {})[k], lim = (r.limitadas || {})[k];
    if (esc && lim) return 'Você escolheu; hoje, um limite seguro ajustou';
    if (esc) return 'Você escolheu';
    if (k === 'proteina' && semCaloriasPelaFaixa(r.faixa_etaria)) return 'Pelo seu peso e pela sua idade';
    return ORIGEM[k];
  }
  function mostrarMetas(r) {
    var m = r.metas || {}, sm = r.sem_meta || {}, ult = r.ultimas || {};
    var adolescente = semCaloriasPelaFaixa(r.faixa_etaria);
    var semCal = sm.calorias_a_vista === true || adolescente;
    // O gasto estimado, só quando as calorias aparecem.
    var gasto = !semCal && tem(m.gasto);
    $('bloco-gasto').hidden = !gasto;
    if (gasto) {
      var lg = $('lista-gasto'); lg.textContent = '';
      lg.appendChild(linhaPq('gasto', tituloComNumero('', '~', inteiro(m.gasto), ' kcal por dia'),
        'Sem treino, pela sua altura, peso, idade e rotina · ' + mudanca('gasto', ult.gasto)));
    }
    var lista = $('lista-metas'); lista.textContent = '';
    ['calorias', 'proteina', 'agua', 'refeicoes'].forEach(function (k) {
      if (!tem(m[k]) || (k === 'calorias' && semCal)) return;
      var n = NUMEROS[k];
      var titulo = k === 'refeicoes' ? tituloComNumero('Refeições: ', '', inteiro(m[k]), ' por dia') : tituloComNumero(n.nome + ': ', '', n.fmt(m[k]), ' ' + n.un);
      lista.appendChild(linhaPq(k, titulo, deOndeVeio(r, k) + ' · ' + mudanca(k, ult[k])));
    });
    $('bloco-metas').hidden = !lista.children.length;
    // No lugar do número, o motivo e quem procurar (DEC-054, DEC-056).
    $('sem-calorias-gestacao').hidden = !sm.gestacao;
    $('sem-proteina-agua').hidden = !sm.proteina_agua;
    $('sem-calorias-idade').hidden = !adolescente || !!sm.gestacao;
    $('sem-calorias').hidden = adolescente || !semCal || !!sm.gestacao;
    var nada = !gasto && !lista.children.length && !sm.gestacao && !sm.proteina_agua;
    $('nenhuma').hidden = !nada;
    // "Mudar meta" só quando há uma meta que dá para mudar hoje.
    var lim = r.limites || {};
    var muda = ['calorias', 'proteina', 'agua'].some(function (k) { return lim[k] && lim[k].pode && !(k === 'calorias' && semCal); });
    estado('conteudo');
    $('acao').hidden = !muda;
  }
  function carregarMetas() {
    estado('carregando');
    T.chamar('metas', {}).then(function (r) {
      if (r.ok && r.metas) { mostrarMetas(r); return; }
      recusa(r);
    });
  }
  if (tela === 'C8' && pagina === 'metas.html') {
    $('tentar').addEventListener('click', carregarMetas);
    carregarMetas();
  }

  // ---------- Mudar meta (C8, variante) ----------
  if (tela === 'C8' && pagina === 'metas-mudar.html') {
    var dados = null, meta = null, pendente = null;
    var campo = $('valor'), salvar = $('salvar'), confirma = $('confirma');
    var ROTULO = { calorias: 'Calorias por dia (kcal)', proteina: 'Proteína por dia (g)', agua: 'Água por dia (L)' };
    var limitesDe = function (k) { return ((dados && dados.limites) || {})[k] || {}; };
    var avisarErro = function (texto) { $('mudar-erro').querySelector('[data-texto]').textContent = texto; $('mudar-erro').hidden = !texto; };
    var desconfirmar = function () {
      pendente = null; confirma.hidden = true;
      if (!salvar.hasAttribute('aria-busy')) salvar.querySelector('[data-rotulo]').textContent = 'Salvar meta';
      delete salvar.dataset.texto;
    };
    function escolher(k) {
      meta = k; desconfirmar(); campo.value = ''; T.tela.limparErro(campo); $('limite-aviso').hidden = true; avisarErro('');
      var l = limitesDe(k), v = (dados.metas || {})[k], esc = (dados.escolhidas || {})[k];
      $('rotulo-valor').textContent = ROTULO[k];
      $('limites').textContent = 'Hoje, de ' + NUMEROS[k].fmt(l.min) + ' a ' + comUnidade(k, l.max) + '.';
      $('agora').textContent = tem(v) ? 'Agora: ' + comUnidade(k, v) + (esc ? ', a que você escolheu.' : ', a do cálculo.') : '';
      $('voltar-calculo').hidden = !esc;
    }
    function mostrarMudar(r) {
      dados = r;
      var semCal = (r.sem_meta || {}).calorias_a_vista === true || semCaloriasPelaFaixa(r.faixa_etaria);
      var lim = r.limites || {}, lista = $('qual'), primeira = null;
      lista.querySelectorAll('label').forEach(function (l) { l.remove(); });
      ['calorias', 'proteina', 'agua'].forEach(function (k) {
        if (!lim[k] || !lim[k].pode || (k === 'calorias' && semCal) || !tem((r.metas || {})[k])) return;
        var l = document.createElement('label'); l.className = 'opcao';
        var i = document.createElement('input'); i.type = 'radio'; i.name = 'meta'; i.value = k;
        i.addEventListener('change', function () { escolher(k); });
        l.appendChild(i); l.appendChild(document.createTextNode(' ' + NUMEROS[k].nome)); lista.appendChild(l);
        if (!primeira) primeira = i;
      });
      if (!primeira) { vazio('sem_meta'); $('vazio-titulo').textContent = 'Nenhuma meta para mudar hoje'; $('vazio-texto').textContent = 'As metas de hoje seguem a regra do Toada para você.'; return; }
      var pedida = new URLSearchParams(location.search).get('meta');
      var marcar = lista.querySelector('input[value="' + (['calorias', 'proteina', 'agua'].indexOf(pedida) >= 0 ? pedida : '') + '"]') || primeira;
      marcar.checked = true; estado('conteudo'); escolher(marcar.value);
    }
    function carregarMudar() {
      estado('carregando');
      T.chamar('metas', {}).then(function (r) { if (r.ok && r.metas) { mostrarMudar(r); return; } recusa(r); });
    }
    function foraDoLimite(abaixo, limite, regra) {
      T.tela.mostrarErro(campo, (abaixo ? 'Abaixo de ' : 'Acima de ') + comUnidade(meta, limite) + ', o Toada não ajusta: é ' + regraDe(regra) + '.');
      $('limite-aviso').hidden = false; campo.focus();
    }
    function enviar(valor, botao, texto) {
      T.tela.ocupado(botao, true, texto); avisarErro('');
      T.chamar('metas/mudar', { meta: meta, valor: valor }).then(function (r) {
        if (r.ok) { location.replace('metas.html'); return; }
        T.tela.ocupado(botao, false); desconfirmar();
        if (r.motivo === 'abaixo_do_limite' || r.motivo === 'acima_do_limite') { foraDoLimite(r.motivo === 'abaixo_do_limite', r.limite, r.regra); return; }
        // Sem a permissão (ou sem conta, perfil ou metas): o mesmo texto e o link de Privacidade e dados das outras telas.
        if (r.motivo === 'sem_conta' || Object.prototype.hasOwnProperty.call(VAZIOS, r.motivo)) { recusa(r); return; }
        avisarErro(r.motivo === 'sem_internet' ? ERROS.sem_internet : 'Não deu para salvar a meta agora. Tente de novo.');
      });
    }
    campo.addEventListener('input', function () { T.tela.limparErro(campo); $('limite-aviso').hidden = true; avisarErro(''); desconfirmar(); });
    $('nao-mudar').addEventListener('click', function () { desconfirmar(); campo.focus(); });
    // "Voltar ao cálculo": no mesmo lugar, sem toque a mais (arvore.md, C8).
    $('voltar-calculo').addEventListener('click', function () { if (!this.hasAttribute('aria-busy')) enviar(null, this, 'Voltando ao cálculo'); });
    $('form-mudar').addEventListener('submit', function (e) {
      e.preventDefault();
      if (!meta || salvar.hasAttribute('aria-busy')) return;
      if (pendente) { enviar(pendente.valor, salvar, 'Salvando'); return; }
      var bruto = campo.value.trim().replace(/\./g, meta === 'agua' ? '.' : '').replace(',', '.');
      var v = Number(bruto);
      if (!bruto || !isFinite(v) || v <= 0) { T.tela.mostrarErro(campo, 'Escreva um número.'); campo.focus(); return; }
      v = meta === 'agua' ? Math.round(v * 10) / 10 : Math.round(v);
      var l = limitesDe(meta);
      if (tem(l.min) && v < Number(l.min)) { foraDoLimite(true, l.min, l.regra_min); return; }
      if (tem(l.max) && v > Number(l.max)) { foraDoLimite(false, l.max, l.regra_max); return; }
      // A confirmação (nível 1): o antes e o depois, e o botão principal passa a confirmar.
      var antes = (dados.metas || {})[meta];
      pendente = { valor: v };
      $('confirma-titulo').textContent = 'Mudar a meta de ' + NUMEROS[meta].nome.toLowerCase() + '?';
      $('confirma-texto').textContent = (tem(antes) ? 'De ' + comUnidade(meta, antes) + ' para ' : 'Para ') + comUnidade(meta, v)
        + ' por dia. Vale a partir de hoje, até você voltar ao cálculo.';
      confirma.hidden = false;
      salvar.querySelector('[data-rotulo]').textContent = 'Confirmar a meta';
    });
    $('tentar').addEventListener('click', carregarMudar);
    carregarMudar();
  }

  // ---------- Por que este número (PQ) ----------
  if (tela === 'PQ') {
    var pedido = new URLSearchParams(location.search);
    var numero = pedido.get('numero');
    // De onde veio: só as telas conhecidas (nada de endereço vindo do link).
    var ORIGENS = { metas: ['comida/metas.html', 'Metas'] };
    var de = ORIGENS[pedido.get('de')] || ORIGENS.metas;
    $('voltar').setAttribute('href', de[0]); $('voltar-nome').textContent = de[1]; $('entendi').setAttribute('href', de[0]);

    // Um pedaço de texto com os números marcados: ['Sem treino, você gasta ', { n: '~1.715' }, ' kcal por dia.'].
    var frase = function (el, partes) {
      el.textContent = '';
      partes.forEach(function (p) {
        if (p && typeof p === 'object') { var s = document.createElement('span'); s.className = 'num'; s.textContent = p.n; el.appendChild(s); }
        else el.appendChild(document.createTextNode(p));
      });
    };
    var ROTINA = { sentado: 'mais sentado', em_pe: 'mais em pé', bracal: 'trabalho braçal' };
    var OBJETIVO = { saude: 'ser mais saudável', perder_gordura: 'perder gordura', ganhar_massa: 'ganhar massa', corrida_bike: 'correr ou pedalar melhor', manter: 'manter como está' };
    var SEXO = { feminino: 'feminino', masculino: 'masculino', nao_dizer: 'prefiro não dizer (a média das fórmulas)' };
    var gkg = function (x) { return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(Number(x)); };

    function conta(r) {
      var c = r.conta || {}, v = r.valor, adol = semCaloriasPelaFaixa(r.faixa_etaria);
      if (r.escolhida && (r.numero === 'calorias' || r.numero === 'proteina' || r.numero === 'agua')) {
        return r.limitada ? ['Você escolheu outra meta, e hoje ', regraDe(r.limitada), ' deixou em ', { n: NUMEROS[r.numero].fmt(v) }, ' ' + NUMEROS[r.numero].un + '.']
          : ['Esta é a meta que você escolheu. Todo dia, o Toada confere se ela fica dentro dos limites seguros.'];
      }
      var g = tem(r.gasto) ? r.gasto : null;
      switch (r.numero) {
        case 'gasto':
          return ['O gasto em repouso, ', { n: '~' + inteiro(r.repouso) }, ' kcal, vem da sua altura, peso, idade e sexo para os cálculos. Vezes ',
            { n: gkg(c.fator_rotina) }, ' pela rotina "' + (ROTINA[c.rotina_trabalho] || 'mais sentado') + '", dá ', { n: '~' + inteiro(v) },
            ' kcal por dia, sem treino. O treino soma ao gasto do dia.'];
        case 'calorias':
          if (c.cortada_pelo_piso && tem(c.deficit_ritmo) && tem(c.piso)) {
            return ['Sem treino, você gasta ', { n: '~' + inteiro(g) }, ' kcal por dia. O ritmo "devagar" tiraria ', { n: inteiro(c.deficit_ritmo) },
              ' e ficaria abaixo do piso. Então a meta fica no piso, ', { n: inteiro(c.piso) }, ' kcal.'];
          }
          if (tem(c.deficit)) return ['Sem treino, você gasta ', { n: '~' + inteiro(g) }, ' kcal por dia. O ritmo "devagar" tira ', { n: inteiro(c.deficit) }, ', e a meta fica em ', { n: inteiro(v) }, ' kcal.'];
          if (c.sem_deficit) return ['Sem treino, você gasta ', { n: '~' + inteiro(g) }, ' kcal por dia. Agora o Toada não faz déficit para você, então a meta é o gasto do dia.'];
          if (c.superavit) return ['Sem treino, você gasta ', { n: '~' + inteiro(g) }, ' kcal por dia. Para ganhar massa, a meta soma 10%: ', { n: inteiro(v) }, ' kcal.'];
          return ['A meta é o seu gasto do dia, sem treino: ', { n: '~' + inteiro(v) }, ' kcal.'];
        case 'proteina':
          if (adol) return [{ n: gkg(c.g_kg || 1.2) }, ' g por quilo de peso, a regra para a sua idade, dentro do teto dela.'];
          if (!tem(c.peso_kg)) return [{ n: gkg(c.g_kg) }, ' g por quilo de peso.'];
          return [{ n: gkg(c.g_kg) }, ' g por quilo de peso, vezes ', { n: umaCasa(c.peso_kg) }, ' kg: ', { n: inteiro(v) }, ' g por dia.'];
        case 'agua':
          var min = c.sexo_calculo === 'masculino' ? 2.5 : 2.0, max = c.sexo_calculo === 'masculino' ? 3.7 : 2.7;
          if (!tem(c.peso_kg)) return ['Sem o seu peso, a meta fica no começo da faixa, ', { n: umaCasa(min) }, ' L.'];
          return [{ n: '35' }, ' ml por quilo de peso, dentro da faixa de ', { n: umaCasa(min) }, ' a ', { n: umaCasa(max) }, ' L por dia.'];
        default:
          return ['Quatro refeições ao longo do dia, sem conta de calorias: o foco é comer bem e ter energia.'];
      }
    }
    function dadosUsados(r) {
      var c = r.conta || {}, adol = semCaloriasPelaFaixa(r.faixa_etaria), out = [];
      // De 14 a 17, o peso não aparece (a faixa vem da resposta do servidor).
      var peso = !tem(c.peso_kg) ? null : adol ? ['O seu peso (nessa idade, o número não aparece aqui)'] : ['Peso: ', { n: umaCasa(c.peso_kg) }, ' kg' + (c.peso_em ? ', de ' + diaMes(c.peso_em) : '')];
      var altura = tem(c.altura_cm) ? ['Altura: ', { n: inteiro(c.altura_cm) }, ' cm'] : null;
      var idade = tem(c.idade) ? ['Idade: ', { n: inteiro(c.idade) }, ' anos'] : null;
      var sexo = SEXO[c.sexo_calculo] ? ['Sexo para os cálculos: ' + SEXO[c.sexo_calculo]] : null;
      var rotina = ROTINA[c.rotina_trabalho] ? ['Rotina: "' + ROTINA[c.rotina_trabalho] + '"'] : null;
      var objetivo = !adol && OBJETIVO[c.objetivo] ? ['Objetivo: ' + OBJETIVO[c.objetivo]] : null;
      var ritmo = !adol && tem(c.deficit_ritmo) ? ['Ritmo "devagar": ', { n: '0,5%' }, ' do peso por semana'] : null;
      if (r.escolhida) out.push(['A meta que você escolheu']);
      if (r.numero === 'gasto') out.push(peso, altura, idade, sexo, rotina);
      if (r.numero === 'calorias' && !r.escolhida) out.push(peso, altura, idade, sexo, rotina, objetivo, ritmo);
      if (r.numero === 'proteina' && !r.escolhida) out.push(peso, objetivo);
      if (r.numero === 'agua' && !r.escolhida) out.push(peso, sexo);
      if (r.numero === 'refeicoes') out.push(idade);
      return out.filter(Boolean);
    }
    function regra(r) {
      var g = r.regra || {}, adol = semCaloriasPelaFaixa(r.faixa_etaria), c = r.conta || {};
      var t = g.id ? 'Protocolo ' + g.id + ', versão ' + (g.versao || '') + ', aprovado.' : 'Regra fixa do Toada' + (adol ? ' para 14 a 17 anos.' : '.');
      if (r.limitada) t += ' Um limite seguro cortou a meta que você escolheu: ' + regraDe(r.limitada) + '.';
      else if (r.numero === 'calorias' && c.cortada_pelo_piso) t += ' O piso de calorias cortou a meta.';
      if (adol && (r.numero === 'proteina' || r.numero === 'refeicoes')) t += ' Sem conta de calorias nessa idade.';
      return t;
    }
    function mostrarPq(r) {
      var n = NUMEROS[r.numero];
      $('titulo').textContent = n.titulo;
      frase($('numero'), [{ n: (n.aprox ? '~' : '') + n.fmt(r.valor) }, n.depois]);
      frase($('conta'), conta(r));
      var ul = $('dados'); ul.textContent = '';
      var ds = dadosUsados(r);
      if (!ds.length) ds = [['Nenhum dado do corpo entra nesta conta']];
      ds.forEach(function (d) { var li = document.createElement('li'); frase(li, d); ul.appendChild(li); });
      $('regra').textContent = regra(r);
      var u = r.ultima_mudanca;
      $('mudou').textContent = u && u.em ? mudanca(r.numero, u).replace(/^(\d\d\/\d\d): (.)/, function (x, d, l) { return 'Em ' + d + ', ' + l; }) + '.' : 'Nenhuma desde o começo.';
      estado('conteudo');
    }
    var carregarPq = function () {
      if (!Object.prototype.hasOwnProperty.call(NUMEROS, numero)) { vazio('numero_invalido'); return; }
      estado('carregando');
      T.chamar('metas/por-que', { numero: numero }).then(function (r) {
        // De 14 a 17 (e com o que esconde as calorias), o gasto e as calorias nunca aparecem, nem se o servidor mandasse.
        if (r.ok && (numero === 'gasto' || numero === 'calorias') && semCaloriasPelaFaixa(r.faixa_etaria)) r = { ok: false, motivo: 'sem_calorias_a_vista' };
        if (r.ok && r.numero === numero && tem(r.valor)) { mostrarPq(r); return; }
        if (r.motivo === 'sem_calorias_a_vista') {
          // A faixa só vem da resposta do servidor; sem ela, o texto neutro.
          $('vazio-titulo').textContent = semCaloriasPelaFaixa(r.faixa_etaria) ? 'Sem conta de calorias nessa idade' : 'Sem conta de calorias por enquanto';
          if ($('vazio-privacidade')) $('vazio-privacidade').hidden = true;
          $('vazio-texto').textContent = 'O foco é comer bem e ter energia.';
          estado('vazio'); return;
        }
        recusa(r);
      });
    };
    // A faixa é a do servidor: ele recusa o gasto e as calorias de 14 a 17 (sem_calorias_a_vista), e a tela confere de novo.
    $('tentar').addEventListener('click', carregarPq);
    carregarPq();
  }
})();
