/*
  Evolução (E), Peso e cintura (E2), Registrar peso e o "Por que este número" da tendência e da cintura pela altura
  (PQ), as telas reais da entrega 4 (DEC-270 no toada-sistema), da prancheta aprovada (DEC-120), sem desenho novo.
  Falam com o workflow 60 (POST /peso) e o 62 (POST /evolucao e /evolucao/peso), sempre com a sessão.
  - Quem decide o que aparece é o servidor: de 14 a 17, nada de peso, cintura nem gordura (DEC-066); com o alerta de
    transtorno alimentar, a cintura pela altura e a gordura não chegam. A tela só mostra o que vier.
  - A tendência aparece com 3 dias de pesagem ou mais; antes, o texto de "poucas pesagens".
  - Registrar peso: sem internet, a pesagem entra na fila do aparelho com o id_local (o servidor não grava duas vezes) e
    a tela volta a Peso e cintura dizendo que ela sobe quando a conexão voltar. De 14 a 17, com a conta à espera do
    responsável, nada se grava, nem no aparelho.
  - Os dados dos dois PQ vêm do próprio /evolucao/peso: nada de saúde vai no endereço da página.
  - Nada do que vem do servidor vai para o HTML como código: só textContent.
*/
(function () {
  var T = window.Toada;
  var tela = document.documentElement.dataset.tela;
  var pagina = location.pathname.split('/').pop() || 'index.html';
  var $ = function (id) { return document.getElementById(id); };
  var SVG = 'http://www.w3.org/2000/svg';
  var HOJE = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  document.documentElement.dataset.hoje = HOJE;
  if ($('hoje')) $('hoje').setAttribute('data-data', HOJE);

  if (!T.sessao()) { T.sessaoAcabou(); return; }

  // ---------- Números e datas (voz.md, "Números, datas e unidades") ----------
  var fmt = function (min, max) { return function (n) { return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max }).format(Number(n)); }; };
  var kg = fmt(1, 1), duas = fmt(2, 2), umaCasa = fmt(0, 1), inteiro = fmt(0, 0);
  var tem = function (v) { return v !== null && v !== undefined && v !== '' && !isNaN(Number(v)); };
  // O sinal de menos tipográfico (−0,8), e o + só quando sobe.
  var comSinal = function (n) { n = Number(n); return (n > 0 ? '+' : n < 0 ? '−' : '') + kg(Math.abs(n)); };
  // "em 4 semanas" quando a variação cobre 28 dias ou mais; antes disso, os dias que ela cobre.
  var emQuanto = function (t) { var d = Number(t.variacao_dias); return !(d < 28) ? ' kg em 4 semanas' : ' kg em ' + d + (d === 1 ? ' dia' : ' dias'); };
  var diaMes = function (iso) { var d = String(iso).slice(0, 10).split('-'); return Number(d[2]) + '/' + Number(d[1]); };
  var diaLocal = function (iso) { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso)); };
  var periodo = function (iso) {
    var h = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' }).format(new Date(iso))) % 24;
    return h < 12 ? 'de manhã' : h < 18 ? 'à tarde' : 'à noite';
  };
  // O dia por extenso, como o toada.js (DEC-048): "Quinta, 19 de novembro"; de outro ano, com o ano.
  function textoDoDia(iso) {
    var d = new Date(iso + 'T12:00:00');
    var dia = new Intl.DateTimeFormat('pt-BR', { weekday: 'long' }).format(d).replace('-feira', '');
    var resto = new Intl.DateTimeFormat('pt-BR', iso.slice(0, 4) !== HOJE.slice(0, 4) ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long' }).format(d);
    return dia.charAt(0).toUpperCase() + dia.slice(1) + ', ' + resto;
  }
  function el(tag, classe, texto) { var e = document.createElement(tag); if (classe) e.className = classe; if (texto !== undefined) e.textContent = texto; return e; }
  function num(texto) { return el('span', 'num', texto); }

  // ---------- Os estados da carga ----------
  var ERROS = {
    sem_internet: 'Sem internet agora. Confira a conexão e tente de novo.',
    erro: 'Não deu para carregar agora. Tente de novo em alguns minutos.',
  };
  var VAZIOS = {
    sem_consentimento: ['Sem a permissão dos dados de saúde', 'Sem ela, o Toada não guarda o seu peso nem as suas medidas. Dá para dar a permissão de novo em Privacidade e dados.', true],
    aguardando: ['Falta o seu responsável', 'A evolução abre quando o seu responsável confirmar o vínculo. Até lá, nada fica guardado, nem neste aparelho.'],
    so_18: ['A evolução do corpo é a partir dos 18 anos', 'Até lá, o Toada acompanha a sua altura e os seus treinos, sem peso nem medidas.'],
  };
  function estado(qual, texto) {
    ['carregando', 'falhou', 'vazio', 'conteudo'].forEach(function (id) { if ($(id)) $(id).hidden = id !== qual; });
    if (qual === 'falhou') $('falhou').querySelector('[data-texto]').textContent = texto || ERROS.erro;
  }
  function acao(principal) {
    $('acao').hidden = false;
    Array.prototype.forEach.call($('acao').children, function (b) { b.hidden = b.id !== principal; });
  }
  function vazio(motivo) {
    var v = VAZIOS[motivo];
    $('vazio-titulo').textContent = v[0]; $('vazio-texto').textContent = v[1];
    $('vazio-privacidade').hidden = !v[2];
    estado('vazio'); $('acao').hidden = true;
  }
  var aguardando = function () { return (T.sessao() || {}).estado === 'aguardando_responsavel'; };
  function recusa(r) {
    if (r.motivo === 'sem_conta' && aguardando()) { vazio('aguardando'); return true; }
    if (VAZIOS[r.motivo]) { vazio(r.motivo); return true; }
    return false;
  }
  var falhaDeRede = function (r) { return r.motivo === 'sem_internet' || r.status === 0; };
  function carregar(caminho, mostrar) {
    estado('carregando'); $('acao').hidden = true;
    T.chamar(caminho, {}).then(function (r) {
      if (r.ok) { mostrar(r); return; }
      if (recusa(r)) return;
      estado('falhou', falhaDeRede(r) ? ERROS.sem_internet : ERROS.erro);
      acao('tentar');
    });
    if ($('tentar')) $('tentar').onclick = function () { carregar(caminho, mostrar); };
  }

  // A pesagem que ficou na fila do aparelho (sem internet): a tela diz que ela espera a conexão.
  var NA_FILA = 'toada-peso-na-fila';
  function pesoNaFila() {
    var f = T.ler(NA_FILA, sessionStorage);
    if (!f || !T.fila.tem(f.id)) { T.gravar(NA_FILA, null, sessionStorage); return null; }
    return f;
  }

  // ---------- E: Evolução ----------
  if (tela === 'E') {
    carregar('evolucao', function (r) {
      var p = r.peso || {}, t = p.tendencia;
      var adulto = r.faixa_etaria === '18+';
      $('e-peso').hidden = !t;
      if (t) {
        var ti = $('e-peso-titulo'); ti.textContent = 'Peso pela tendência: '; ti.appendChild(num(kg(t.kg))); ti.appendChild(document.createTextNode(' kg'));
        var sub = $('e-peso-sub'); sub.textContent = ''; sub.appendChild(num(comSinal(t.variacao_4_semanas)));
        sub.appendChild(document.createTextNode(emQuanto(t) + ' · o peso do dia fica em segundo plano'));
      }
      // Sem tendência ainda: o texto de quem está começando. De 14 a 17, sem peso: só o resumo, que vem no domingo.
      $('e-vazio').hidden = !!t;
      if (!adulto) $('e-vazio-texto').textContent = 'O primeiro resumo chega no domingo.';
      else if (tem(p.pesagens_no_total) && Number(p.pesagens_no_total) > 0) $('e-vazio-texto').textContent = 'Com 3 pesagens ou mais, em dias diferentes, a tendência aparece. O primeiro resumo chega no domingo.';
      estado('conteudo');
      if (adulto) acao('registrar'); else $('acao').hidden = true;
    });
  }

  // ---------- E2: Peso e cintura ----------
  function desenharGrafico(serie) {
    var svg = $('grafico-desenho'); while (svg.firstChild) svg.removeChild(svg.firstChild);
    var tab = $('grafico-tabela'); tab.textContent = '';
    var valores = []; serie.forEach(function (s) { valores.push(Number(s.peso), Number(s.tendencia)); });
    var min = Math.min.apply(null, valores), max = Math.max.apply(null, valores);
    if (max - min < 1) { var meio = (max + min) / 2; min = meio - 0.5; max = meio + 0.5; }
    var t0 = Date.parse(serie[0].dia), t1 = Date.parse(serie[serie.length - 1].dia), larg = Math.max(t1 - t0, 1);
    var x = function (d) { return (12 + 296 * (Date.parse(d) - t0) / larg).toFixed(1); };
    var y = function (v) { return (12 + 96 * (max - Number(v)) / (max - min)).toFixed(1); };
    var pontos = [];
    serie.forEach(function (s) {
      var c = document.createElementNS(SVG, 'circle');
      c.setAttribute('class', 'grafico__dia'); c.setAttribute('cx', x(s.dia)); c.setAttribute('cy', y(s.peso)); c.setAttribute('r', '4');
      svg.appendChild(c);
      pontos.push(x(s.dia) + ',' + y(s.tendencia));
      var tr = el('tr'); tr.appendChild(el('td', '', diaMes(s.dia))); tr.appendChild(el('td', '', kg(s.peso) + ' kg')); tr.appendChild(el('td', '', kg(s.tendencia) + ' kg'));
      tab.appendChild(tr);
    });
    var l = document.createElementNS(SVG, 'polyline'); l.setAttribute('class', 'grafico__tendencia'); l.setAttribute('points', pontos.join(' '));
    svg.appendChild(l);
    $('eixo-inicio').textContent = diaMes(serie[0].dia);
    // A ponta direita é a última pesagem: "Hoje" só quando ela é de hoje.
    var ult = serie[serie.length - 1].dia, hoje = new Date(), hojeIso = hoje.getFullYear() + '-' + ('0' + (hoje.getMonth() + 1)).slice(-2) + '-' + ('0' + hoje.getDate()).slice(-2);
    $('eixo-fim').textContent = String(ult).slice(0, 10) === hojeIso ? 'Hoje' : diaMes(ult);
  }
  // A faixa do NICE, com o aviso fixo do protocolo (conhecimento/medidas/cintura-altura.md, em rascunho até o CRN).
  var MENOS_CERTA = ' É menos certa para pessoas baixas.';
  function textoFaixa(ca) {
    if (ca.imc_35_ou_mais) return 'Com o IMC de 35 ou mais, a faixa não vale: vale conversar com o seu médico na próxima consulta.';
    if (ca.faixa === 'saudavel') return 'Abaixo de 0,5, a faixa saudável.' + MENOS_CERTA;
    if (ca.faixa === 'aumentada' || ca.faixa === 'alta') return 'De 0,5 para cima: um sinal simples, não um diagnóstico. Vale conversar com o seu médico na próxima consulta.' + MENOS_CERTA;
    return 'Abaixo de 0,4, a faixa do NICE não dá nome.' + MENOS_CERTA;
  }
  var NOMES_MEDIDAS = { abdomen: 'o abdômen', cintura: 'a cintura', quadril: 'o quadril', pescoco: 'o pescoço' };
  function juntar(l) { return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1]; }

  if (tela === 'E2' && pagina === 'peso.html') {
    carregar('evolucao/peso', function (r) {
      var t = r.tendencia, f = pesoNaFila();
      $('tendencia').hidden = !t; $('grafico').hidden = !t || !(r.serie || []).length; $('variacao').hidden = !t;
      if (t) {
        $('tendencia-kg').textContent = kg(t.kg);
        $('tendencia-link').setAttribute('aria-label', 'Peso pela tendência: ' + kg(t.kg) + ' kg. Por que este número');
        if ((r.serie || []).length) desenharGrafico(r.serie);
        var v = $('variacao'); v.textContent = ''; v.appendChild(num(comSinal(t.variacao_4_semanas)));
        v.appendChild(document.createTextNode(emQuanto(t) + '. O peso do dia sobe e desce com água e comida; a tendência mostra para onde ele vai.'));
      }
      var n = Number(r.dias_com_pesagem) || 0;
      $('poucas').hidden = !!t;
      if (!t) $('poucas').textContent = n === 0 ? 'Nenhuma pesagem ainda. Registre o peso uma vez por semana, de manhã, para ver a tendência.'
        : n === 1 ? 'Com uma pesagem só, ainda não dá para dizer para onde o peso vai. Com 3 ou mais, a tendência aparece.'
        : 'Com 2 pesagens, ainda não dá para dizer para onde o peso vai. Com 3 ou mais, a tendência aparece.';
      // A cintura, a cintura pela altura e a gordura estimada (as duas fechadas com o alerta de transtorno alimentar).
      $('bloco-cintura').hidden = !r.cintura;
      if (r.cintura) $('cintura-cm').textContent = umaCasa(r.cintura.cm);
      var ca = r.cintura_altura;
      $('cintura-altura').hidden = !ca;
      if (ca) { $('ca-valor').textContent = duas(ca.valor); $('ca-faixa').textContent = textoFaixa(ca); }
      var g = r.gordura_estimada;
      $('bloco-gordura').hidden = !g;
      if (g) {
        $('gordura-pct').textContent = inteiro(g.pct); $('gordura-de').textContent = inteiro(g.de); $('gordura-ate').textContent = inteiro(g.ate);
        $('gordura-medidas').textContent = juntar((g.medidas || []).map(function (m) { return NOMES_MEDIDAS[m] || m; }));
      }
      var lista = $('pesagens'); lista.textContent = '';
      var pes = (r.pesagens || []).slice();
      if (f) pes.unshift({ kg: f.kg, medido_em: f.em, naFila: true });
      pes.forEach(function (p) {
        var d = el('div', 'linha'), tx = el('span', 'linha__texto'), ti = el('span', 'linha__titulo');
        ti.appendChild(num(kg(p.kg))); ti.appendChild(document.createTextNode(' kg'));
        var sub = el('span', 'linha__sub'), dia = el('span', '', textoDoDia(diaLocal(p.medido_em))); dia.setAttribute('data-data', diaLocal(p.medido_em));
        sub.appendChild(dia); sub.appendChild(document.createTextNode(' · ' + (p.naFila ? 'espera a conexão' : periodo(p.medido_em))));
        tx.appendChild(ti); tx.appendChild(sub); d.appendChild(tx); lista.appendChild(d);
      });
      $('bloco-pesagens').hidden = !pes.length;
      estado('conteudo'); acao('registrar');
    });
  }

  // ---------- E2: Registrar peso ----------
  if (tela === 'E2' && pagina === 'peso-registrar.html') {
    var de = new URLSearchParams(location.search).get('de') === 'evolucao' ? 'index.html' : 'peso.html';
    $('voltar').href = de; $('voltar-nome').textContent = de === 'index.html' ? 'Evolução' : 'Peso';
    if (aguardando()) { vazio('aguardando'); }
    else if ((T.sessao() || {}).faixa_etaria === '14-17') { vazio('so_18'); }
    else { estado('conteudo'); acao('salvar'); $('peso').focus(); }
    var campo = $('peso');
    campo.addEventListener('input', function () { T.tela.limparErro(campo); });
    $('form-peso').addEventListener('submit', function (e) {
      e.preventDefault();
      var botao = $('salvar');
      if (botao.hasAttribute('aria-busy')) return;
      var txt = campo.value.trim().replace(/\s/g, '').replace(',', '.');
      var v = /^\d{2,3}(\.\d{1,2})?$/.test(txt) ? Number(txt) : NaN;
      if (!(v >= 25 && v <= 350)) { T.tela.mostrarErro(campo, 'Escreva o peso em quilos, de 25 a 350, como 69,3.'); campo.focus(); return; }
      var corpo = { peso_kg: Math.round(v * 10) / 10, medido_em: new Date().toISOString() }, id = T.novoId();
      corpo.id_local = id;
      T.tela.ocupado(botao, true, 'Salvando');
      T.chamar('peso', corpo).then(function (r) {
        if (r.ok) { location.href = 'peso.html'; return; }
        T.tela.ocupado(botao, false);
        // Sem internet: entra na fila com o mesmo id_local, e Peso e cintura mostra que ela espera a conexão.
        if (falhaDeRede(r)) {
          if (T.fila.adicionar('peso', { peso_kg: corpo.peso_kg, medido_em: corpo.medido_em }, id) > 0) {
            T.gravar(NA_FILA, { id: id, kg: corpo.peso_kg, em: corpo.medido_em }, sessionStorage);
            location.href = 'peso.html'; return;
          }
        }
        if (r.motivo === 'sem_conta' && aguardando()) { vazio('aguardando'); return; }
        if (r.motivo === 'sem_consentimento') { vazio('sem_consentimento'); return; }
        T.tela.mostrarErro(campo, r.motivo === 'peso_invalido' ? 'Escreva o peso em quilos, de 25 a 350, como 69,3.'
          : r.motivo === 'limite_dia' ? 'Hoje já foram 10 pesagens. Registre de novo amanhã.'
          : 'Não deu para salvar agora. Tente de novo em alguns minutos.');
      });
    });
  }

  // ---------- PQ: a tendência e a cintura pela altura ----------
  function pontos(lista) {
    var ul = $('dados'); ul.textContent = '';
    lista.forEach(function (partes) {
      var li = el('li');
      partes.forEach(function (p) { li.appendChild(typeof p === 'string' ? document.createTextNode(p) : num(p.n)); });
      ul.appendChild(li);
    });
  }
  if (tela === 'PQ') {
    var cintura = pagina === 'pq-cintura.html';
    carregar('evolucao/peso', function (r) {
      var t = r.tendencia, ca = r.cintura_altura;
      if (cintura ? !ca : !t) { location.replace('peso.html'); return; }
      var titulo = $('titulo'), numero = $('numero');
      if (!cintura) {
        titulo.textContent = 'Por que este peso pela tendência';
        numero.textContent = ''; numero.appendChild(num(kg(t.kg))); numero.appendChild(document.createTextNode(' kg pela tendência'));
        $('conta').textContent = 'Uma média que dá mais peso às pesagens novas e suaviza o sobe e desce do dia a dia (água, sal, intestino).';
        var n4 = Number(t.pesagens_4_semanas) || 0;
        pontos([[{ n: inteiro(n4) }, n4 === 1 ? ' pesagem em 4 semanas' : ' pesagens em 4 semanas'], ['A última: ', { n: kg(t.ultima_kg) }, ' kg']]);
        $('regra').textContent = 'Regra fixa do Toada (média móvel).';
      } else {
        titulo.textContent = 'Por que esta cintura pela altura';
        numero.textContent = ''; numero.appendChild(num(duas(ca.valor))); numero.appendChild(document.createTextNode(' de cintura pela altura'));
        var c = $('conta'); c.textContent = 'A cintura ('; c.appendChild(num(umaCasa(ca.cintura_cm)));
        c.appendChild(document.createTextNode(' cm, a última medida) dividida pela altura (')); c.appendChild(num(inteiro(ca.altura_cm)));
        c.appendChild(document.createTextNode(' cm).' + (ca.faixa ? ' Abaixo de 0,5 é a faixa saudável.' : '')));
        pontos([['Cintura no ponto médio'], ['Altura: ', { n: inteiro(ca.altura_cm) }, ' cm']]);
        $('regra').textContent = 'A faixa do NICE (DEC-063). É menos certa para pessoas baixas.';
      }
      estado('conteudo'); acao('entendi');
    });
  }
})();
