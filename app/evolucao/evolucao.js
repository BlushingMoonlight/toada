/*
  Evolução (E), Peso e cintura (E2), Registrar peso e o "Por que este número" da tendência e da cintura pela altura
  (PQ), as telas reais da entrega 4 (DEC-270 no toada-sistema), da prancheta aprovada (DEC-120), sem desenho novo.
  Falam com o workflow 60 (POST /peso) e o 62 (POST /evolucao e /evolucao/peso), sempre com a sessão.
  - Quem decide o que aparece é o servidor: de 14 a 17, o peso aparece (decisão do Jean, DEC-270), sem cintura nem gordura (DEC-066); com o alerta de
    transtorno alimentar, a cintura pela altura e a gordura não chegam. A tela só mostra o que vier.
  - A tendência aparece com 3 dias de pesagem ou mais; antes, o texto de "poucas pesagens".
  - Registrar peso: sem internet, a pesagem entra na fila do aparelho com o id_local (o servidor não grava duas vezes) e
    a tela volta a Peso e cintura dizendo que ela sobe quando a conexão voltar. De 14 a 17, com a conta à espera do
    responsável, nada se grava, nem no aparelho.
  - Medidas do corpo (E6, DEC-271, workflow 64): as que a pessoa acompanha, com "mudou" ou "ficou igual" pelo servidor;
    "Acompanhar outra medida" abre o Registrar com as 11. De 14 a 17, só a Altura. Sem fila sem internet: as medidas
    pedem a tela aberta, e a falha de rede diz para salvar de novo.
  - Os dados dos dois PQ vêm do próprio /evolucao/peso: nada de saúde vai no endereço da página.
  - O resumo e a sugestão da semana (E, E5; DEC-274, workflows 61 e 62): o nome da Dani só quando ela escreveu; a
    sugestão aplica pelo POST /proposta (workflow 22).
  - Constância, Força (E3), Corrida e bike (E4) e o PQ da carga (DEC-273, workflow 62): o servidor lê o que as entregas
    2 e 3 gravam (as sessões, as séries e as atividades). A máxima estimada e a carga da semana só de 18 em diante; de
    14 a 17, a carga que subiu e o longão. A carga nunca vira risco de lesão (DEC-063).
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
    bio_fechada: ['A leitura do relatório não está disponível agora', 'Volte a Medidas do corpo. Quando ela abrir, o "Importar relatório" aparece lá.'],
    sem_altura: ['A altura ainda não está no Toada', 'Escreva a sua altura em Você › Corpo. Depois, o Toada lembra de medir de novo a cada 3 meses.'],
    so_18_ou_mais: ['As medidas do corpo são a partir dos 18 anos', 'Até lá, o Toada acompanha a sua altura, a cada 3 meses.'],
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

  // "A próxima medida em 2 meses" (a altura de 14 a 17, a cada 3 meses).
  function textoProxima(iso) {
    if (!iso) return 'A cada 3 meses';
    var d = String(iso).slice(0, 10).split('-'), h = HOJE.split('-');
    var meses = (Number(d[0]) - Number(h[0])) * 12 + Number(d[1]) - Number(h[1]);
    if (iso.slice(0, 10) <= HOJE) return 'Já pode medir de novo, em Você › Corpo';
    return meses <= 0 ? 'A próxima medida este mês' : meses === 1 ? 'A próxima medida em 1 mês' : 'A próxima medida em ' + meses + ' meses';
  }

  // ---------- E: constância, força e corrida (DEC-273; o servidor lê o que as entregas 2 e 3 gravam) ----------
  var pl = function (n, um, varios) { return Number(n) === 1 ? um : varios; };
  // "3 de 3 treinos"; sem plano, só os dias com treino. Dias seguidos contam como qualquer outro (DEC-027).
  function meta(id, c) {
    var v = $(id), barra = $(id + '-barra'), feitos = Number(c.feitos) || 0, plan = c.planejados;
    v.textContent = ''; v.appendChild(num(inteiro(feitos)));
    if (tem(plan) && Number(plan) > 0) {
      v.appendChild(document.createTextNode(' de ' + inteiro(plan) + pl(plan, ' treino', ' treinos')));
      var pct = Math.max(0, Math.min(100, Math.round(feitos / Number(plan) * 100)));
      barra.hidden = false; barra.setAttribute('aria-label', pct + '% da meta'); barra.firstChild.style.width = pct + '%';
    } else {
      v.appendChild(document.createTextNode(pl(feitos, ' dia com treino', ' dias com treino')));
      barra.hidden = true;
    }
  }
  function mostrarConstancia(c) {
    var sem = (c || {}).semana || {}, mes = (c || {}).mes || {};
    var algo = Number(sem.feitos) > 0 || Number(mes.feitos) > 0 || Number(sem.planejados) > 0;
    $('e-const').hidden = !algo;
    if (!algo) return;
    meta('e-const-semana', sem); meta('e-const-mes', mes);
  }
  var COMPARA = { parecida: 'parecida com as 4 anteriores', mais_pesada: 'mais pesada que as 4 anteriores', mais_leve: 'mais leve que as 4 anteriores' };
  function mostrarTreino(f, c, adulto) {
    f = f || {}; c = c || {};
    var fs = $('e-forca-sub'); fs.textContent = '';
    if (adulto && f.recorde) {
      fs.appendChild(document.createTextNode('Recorde: ' + f.recorde.nome + ', ')); fs.appendChild(num(umaCasa(f.recorde.carga_kg)));
      fs.appendChild(document.createTextNode(' kg' + (tem(f.recorde.repeticoes) ? ' × ' + inteiro(f.recorde.repeticoes) : '')));
    } else if (f.subiu) {
      fs.appendChild(document.createTextNode(f.subiu.nome + ': de ')); fs.appendChild(num(umaCasa(f.subiu.de_kg)));
      fs.appendChild(document.createTextNode(' para ')); fs.appendChild(num(umaCasa(f.subiu.para_kg))); fs.appendChild(document.createTextNode(' kg'));
    }
    $('e-forca').hidden = !fs.firstChild;
    var cs = $('e-corrida-sub'); cs.textContent = '';
    var km = Number(c.corrida_km) || 0, bike = Number(c.bike_km) || 0, cam = Number(c.caminhada_km) || 0;
    if (!adulto && tem(c.longao_km)) { cs.appendChild(document.createTextNode('Longão de ')); cs.appendChild(num(kg(c.longao_km))); cs.appendChild(document.createTextNode(' km nesta semana')); }
    else if (km || bike || cam) {
      var partes = [];
      if (km) partes.push([kg(km), ' km de corrida']);
      if (bike) partes.push([kg(bike), ' km de bike']);
      if (cam && !km && !bike) partes.push([kg(cam), ' km de caminhada']);
      partes.forEach(function (x, i) { if (i) cs.appendChild(document.createTextNode(' e ')); cs.appendChild(num(x[0])); cs.appendChild(document.createTextNode(x[1])); });
      cs.appendChild(document.createTextNode(' nesta semana'));
    }
    var cg = adulto && c.carga && COMPARA[c.carga.comparacao];
    if (cg) cs.appendChild(document.createTextNode((cs.firstChild ? ' · carga da semana ' : 'Carga da semana ') + cg));
    $('e-corrida').hidden = !cs.firstChild;
    $('e-treino').hidden = $('e-forca').hidden && $('e-corrida').hidden;
  }

  // ---------- E: o resumo e a sugestão da semana (DEC-274; workflow 61, domingo às 19h) ----------
  // O nome da Dani só aparece quando ela escreveu (fonte "dani"); o texto fixo do Toada vai sem nome. A sugestão é uma
  // regra fixa (o gasto real, até 150 kcal), por isso "Sugestão da semana"; "Aplicar" é o POST /proposta (workflow 22).
  function falaDo(r, idDani, idFala) {
    var dani = r.fonte === 'dani';
    $(idDani).hidden = !dani; $(idFala).hidden = dani;
    $(dani ? idDani + '-fala' : idFala).textContent = r.fala || '';
  }
  function mostrarResumo(r) {
    $('e-resumo').hidden = !r || !r.fala;
    if (r && r.fala) falaDo(r, 'e-resumo-dani', 'e-resumo-fala');
  }
  var META = { calorias: ['a meta de calorias', ' kcal'], proteina: ['a meta de proteína', ' g'], agua: ['a meta de água', ' L'] };
  var PROPOSTA_ERROS = {
    ja_respondida: 'Esta sugestão já foi respondida.', expirou: 'Esta sugestão venceu. A próxima chega no domingo.',
    meta_mudou: 'A meta mudou desde a sugestão, então ela não vale mais.', sem_proposta: 'Esta sugestão não existe mais.',
  };
  // Os motivos da conferência que cancelam a sugestão (sql/033 e 052): ela não vale mais, e tentar de novo não adianta.
  ['sem_deficit', 'abaixo_do_limite', 'pausa_propostas', 'sem_calorias_a_vista', 'conta_fora_do_ar'].forEach(function (m) { PROPOSTA_ERROS[m] = 'Esta sugestão não vale mais. O plano continua como está.'; });
  function mostrarProposta(p) {
    var box = $('e-proposta');
    box.hidden = !p || !META[p.meta];
    if (box.hidden) return;
    var m = META[p.meta], valor = p.meta === 'agua' ? umaCasa(p.depois) : inteiro(p.depois);
    var t = $('e-proposta-texto'); t.textContent = (p.direcao === 'subir' ? 'Subir ' : 'Descer ') + m[0] + ' para ';
    t.appendChild(num(valor)); t.appendChild(document.createTextNode(m[1] + '?'));
    $('e-proposta-porque').textContent = p.porque || '';
    var responder = function (aplicar, b) {
      if (b.hasAttribute('aria-busy')) return;
      T.tela.ocupado(b, true, aplicar ? 'Aplicando' : 'Guardando');
      T.chamar('proposta', { id: p.id, aplicar: aplicar }).then(function (r) {
        T.tela.ocupado(b, false);
        var aviso = $('e-proposta-aviso');
        if (r.ok || PROPOSTA_ERROS[r.motivo]) {
          box.hidden = true;
          var f = $('e-proposta-feita'); f.hidden = false;
          f.textContent = r.ok ? (aplicar ? 'Pronto: ' + m[0] + ' agora é ' + valor + m[1] + '.' : 'Tudo bem. O plano continua como está.') : PROPOSTA_ERROS[r.motivo];
          return;
        }
        aviso.hidden = false;
        aviso.querySelector('[data-texto]').textContent = falhaDeRede(r) ? ERROS.sem_internet : 'Não deu para responder agora. Tente de novo em alguns minutos.';
      });
    };
    $('e-proposta-sim').onclick = function () { responder(true, this); };
    $('e-proposta-nao').onclick = function () { responder(false, this); };
  }

  // ---------- E5: Resumos da semana (workflow 62, POST /evolucao/resumos) ----------
  // A lista, da semana mais nova para a mais antiga; cada uma abre o resumo (resumo.html?semana=AAAA-MM-DD, a segunda).
  var ateDomingo = function (seg) { var d = new Date(seg + 'T12:00:00'); d.setDate(d.getDate() + 6); return 'Semana até ' + diaMes(d.toISOString()); };
  if (tela === 'E5' && pagina === 'resumos.html') {
    carregar('evolucao/resumos', function (r) {
      var xs = r.resumos || [], lista = $('r-lista'); lista.textContent = '';
      $('r-vazio').hidden = !!xs.length; lista.hidden = !xs.length;
      xs.forEach(function (x) {
        var a = el('a', 'linha'); a.href = 'resumo.html?semana=' + encodeURIComponent(x.semana);
        var tx = el('span', 'linha__texto'); tx.appendChild(el('span', 'linha__titulo', ateDomingo(x.semana))); tx.appendChild(el('span', 'linha__sub', x.fala || ''));
        a.appendChild(tx);
        var ic = document.createElementNS(SVG, 'svg'); ic.setAttribute('class', 'icone linha__fim'); ic.setAttribute('aria-hidden', 'true');
        var u = document.createElementNS(SVG, 'use'); u.setAttribute('href', '../../assets/icones/phosphor.svg#i-caret-right'); ic.appendChild(u); a.appendChild(ic);
        lista.appendChild(a);
      });
      estado('conteudo');
    });
  }
  if (tela === 'E5' && pagina === 'resumo.html') {
    var semana = new URLSearchParams(location.search).get('semana') || '';
    carregar('evolucao/resumos', function (r) {
      var x = (r.resumos || []).filter(function (y) { return y.semana === semana; })[0];
      // Uma semana que não está na lista (apagada, ou o endereço mudou): volta à lista.
      if (!x) { location.replace('resumos.html'); return; }
      $('r-semana').textContent = ateDomingo(x.semana);
      falaDo(x, 'r-dani', 'r-fala');
      [['r-andou', x.andou], ['r-travou', x.travou], ['r-muda', x.muda]].forEach(function (par) {
        var sec = $(par[0]), ul = sec.querySelector('ul'), itens = par[1] || []; ul.textContent = '';
        itens.forEach(function (t) { ul.appendChild(el('li', null, t)); });
        sec.hidden = !itens.length;
      });
      estado('conteudo');
    });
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
      // Sem tendência ainda: o texto de quem está começando (de 14 a 17 também, DEC-270).
      $('e-vazio').hidden = !!t;
      if (tem(p.pesagens_no_total) && Number(p.pesagens_no_total) > 0) $('e-vazio-texto').textContent = 'Com 3 pesagens ou mais, em dias diferentes, a tendência aparece. O primeiro resumo chega no domingo.';
      // O atalho de Medidas do corpo (E6); de 14 a 17, a Altura com a próxima medida.
      var m = r.medidas || {}, alt = r.altura;
      $('e-medidas').hidden = !adulto;
      if (adulto) {
        var ms = $('e-medidas-sub');
        if (m.cintura && tem(m.cintura.cm)) { ms.textContent = 'Cintura '; ms.appendChild(num(umaCasa(m.cintura.cm))); ms.appendChild(document.createTextNode(' cm')); }
        else ms.textContent = 'A cintura e as outras, quando você quiser';
      }
      $('e-altura').hidden = adulto || !alt;
      if (!adulto && alt) $('e-altura-sub').textContent = textoProxima(alt.proxima);
      mostrarResumo(r.resumo);
      mostrarProposta(r.proposta);
      mostrarConstancia(r.constancia);
      mostrarTreino(r.forca, r.corrida, adulto);
      estado('conteudo');
      acao('registrar');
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

  // ---------- E6: Medidas do corpo, Registrar medidas e Como medir (DEC-271) ----------
  // Os nomes do dicionário (conhecimento/medidas/pontos-e-guia.md), na ordem dele.
  var MEDIDAS = [['cintura', 'Cintura'], ['abdomen', 'Abdômen'], ['quadril', 'Quadril'], ['pescoco', 'Pescoço'], ['torax', 'Tórax'],
    ['braco_relaxado', 'Braço relaxado'], ['braco_contraido', 'Braço contraído'], ['antebraco', 'Antebraço'],
    ['coxa_proximal', 'Coxa proximal'], ['coxa_medial', 'Coxa medial'], ['panturrilha', 'Panturrilha']];
  // As medidas a meio centímetro (pontos-e-guia.md; mudou.md): 79,5, 80.
  var meioCm = function (n) { return umaCasa(Math.round(Number(n) * 2) / 2); };
  var nomeDe = function (t) { for (var i = 0; i < MEDIDAS.length; i++) if (MEDIDAS[i][0] === t) return MEDIDAS[i][1]; return t; };
  function linhaMedida(m) {
    var a = el('a', 'linha'); a.href = 'medidas-guia.html';
    var ic = document.createElementNS(SVG, 'svg'); ic.setAttribute('class', 'icone linha__icone'); ic.setAttribute('aria-hidden', 'true');
    var u = document.createElementNS(SVG, 'use'); u.setAttribute('href', '../../assets/icones/phosphor.svg#i-ruler'); ic.appendChild(u); a.appendChild(ic);
    var tx = el('span', 'linha__texto'), ti = el('span', 'linha__titulo'), sub = el('span', 'linha__sub');
    var lado = m.lado ? ', lado ' + m.lado : '';
    var ult = m.ultima, ultimas = m.ultimas || [];
    if (ult && tem(ult.cm)) { ti.textContent = nomeDe(m.tipo) + lado + ': '; ti.appendChild(num(meioCm(ult.cm))); ti.appendChild(document.createTextNode(' cm')); }
    else ti.textContent = nomeDe(m.tipo) + lado;
    var partes = [];
    if (m.mudou) partes.push(m.mudou.mudou ? (m.mudou.sentido === 'caiu' ? 'caiu ' : 'subiu ') + meioCm(Math.abs(m.mudou.cm)) + ' cm' : 'ficou igual');
    if (ultimas.length >= 3) partes.push('as 3 últimas: ' + ultimas.map(function (x) { return meioCm(x.cm); }).join(', ') + ' cm');
    else if (ult) partes.push('medida em ' + diaMes(diaLocal(ult.medido_em)));
    else if (m.fechado) partes.push('Número fechado por agora');
    else partes.push('Ainda sem medida');
    sub.textContent = partes.join(' · ');
    tx.appendChild(ti); tx.appendChild(sub); a.appendChild(tx);
    var fim = document.createElementNS(SVG, 'svg'); fim.setAttribute('class', 'icone linha__fim'); fim.setAttribute('aria-hidden', 'true');
    var u2 = document.createElementNS(SVG, 'use'); u2.setAttribute('href', '../../assets/icones/phosphor.svg#i-caret-right'); fim.appendChild(u2); a.appendChild(fim);
    return a;
  }
  function mostrarMedidas(r) {
    if (r.faixa_etaria !== '18+') {
      // De 14 a 17: só a altura (DEC-066), sem ação.
      $('titulo').textContent = 'Altura'; document.title = 'Altura · Toada';
      ['m-vazio', 'm-bloco', 'm-atalhos', 'm-bio'].forEach(function (id) { $(id).hidden = true; });
      $('altura').hidden = !r.altura;
      if (r.altura) {
        $('altura-cm').textContent = inteiro(r.altura.cm);
        $('altura-quando').textContent = r.altura.medida_em ? ' · medida em ' + textoDoDia(diaLocal(r.altura.medida_em)) : '';
        var p = textoProxima(r.altura.proxima);
        $('altura-texto').textContent = 'Na sua idade, o Toada acompanha só a altura, a cada 3 meses. ' + p.replace('A próxima medida', 'A próxima') + '.';
      } else { vazio('sem_altura'); return; }
      estado('conteudo'); $('acao').hidden = true; return;
    }
    var nenhuma = !Number(r.registradas);
    $('m-vazio').hidden = !nenhuma; $('m-bloco').hidden = nenhuma;
    var lista = $('m-lista'); lista.textContent = '';
    // Com o transtorno alimentar, os números ficam fechados (pontos-e-guia.md; mudou.md): só os nomes, o motivo e o
    // profissional. O servidor já não manda os números.
    var fechado = !!r.fechado_por_alerta;
    (r.medidas || []).forEach(function (m) { m.fechado = fechado; lista.appendChild(linhaMedida(m)); });
    $('m-regra').hidden = fechado; $('m-fechado').hidden = !fechado;
    mostrarBio(r.bioimpedancia ? Object.assign({ fechado: fechado }, r.bioimpedancia) : null);
    $('m-guia-sub').textContent = 'Onde passar a fita, o lado ' + (r.lado || 'direito');
    // A primeira vez passa antes pelo "Como medir" (arvore.md, E6).
    $('registrar').href = nenhuma ? 'medidas-guia.html?depois=registrar' : 'medidas-registrar.html';
    estado('conteudo'); acao('registrar');
  }
  if (tela === 'E6' && pagina === 'medidas.html') carregar('medidas/ver', mostrarMedidas);

  if (tela === 'E6' && pagina === 'medidas-registrar.html') {
    var todas = new URLSearchParams(location.search).get('todas') === '1';
    var campos = [];
    var montar = function (tipos, lado) {
      var box = $('campos'); box.textContent = ''; campos = [];
      tipos.forEach(function (t) {
        var d = el('div', 'campo'), id = 'm-' + t;
        var lb = el('label', 'campo__rotulo', nomeDe(t) + ' (cm)'); lb.htmlFor = id;
        var inp = el('input', 'campo__entrada'); inp.id = id; inp.type = 'text'; inp.inputMode = 'decimal'; inp.maxLength = 5; inp.autocomplete = 'off';
        inp.addEventListener('input', function () { T.tela.limparErro(inp); limparForm(); });
        // O erro de cada campo, como o do peso (app.js, T.tela.mostrarErro).
        var er = el('span', 'campo__erro'); er.id = id + '-erro'; er.setAttribute('role', 'alert');
        var ie = document.createElementNS(SVG, 'svg'); ie.setAttribute('class', 'icone icone--pequeno'); ie.setAttribute('aria-hidden', 'true');
        var iu = document.createElementNS(SVG, 'use'); iu.setAttribute('href', '../../assets/icones/phosphor.svg#i-warning-circle'); ie.appendChild(iu);
        er.appendChild(ie); var et = el('span'); et.setAttribute('data-texto', ''); er.appendChild(et);
        d.appendChild(lb); d.appendChild(inp); d.appendChild(er); box.appendChild(d); campos.push([t, inp]);
      });
    };
    var limparForm = function () { $('form-erro-campo').classList.remove('campo--erro'); };
    var erroForm = function (txt) { $('form-erro').querySelector('[data-texto]').textContent = txt; $('form-erro-campo').classList.add('campo--erro'); };
    carregar('medidas/ver', function (r) {
      if (r.faixa_etaria !== '18+') { vazio('so_18'); return; }
      var tipos = todas ? MEDIDAS.map(function (m) { return m[0]; }) : (r.medidas || []).map(function (m) { return m.tipo; });
      if (!tipos.length) tipos = ['cintura'];
      montar(tipos, r.lado);
      estado('conteudo'); acao('salvar');
    });
    $('form-medidas').addEventListener('submit', function (e) {
      e.preventDefault();
      var botao = $('salvar');
      if (botao.hasAttribute('aria-busy')) return;
      limparForm();
      var medidas = [], ruim = null;
      campos.forEach(function (c) {
        var txt = c[1].value.trim().replace(/\s/g, '').replace(',', '.');
        if (!txt) return;
        var v = /^\d{2,3}(\.\d)?$/.test(txt) ? Number(txt) : NaN;
        if (!(v >= 15 && v <= 250)) { if (!ruim) ruim = c[1]; T.tela.mostrarErro(c[1], 'Em centímetros, de 15 a 250, como 79,5.'); return; }
        medidas.push({ tipo: c[0], valor_cm: v });
      });
      if (ruim) { ruim.focus(); return; }
      if (!medidas.length) { erroForm('Escreva pelo menos uma medida.'); return; }
      T.tela.ocupado(botao, true, 'Salvando');
      T.chamar('medidas', { medidas: medidas }).then(function (r) {
        if (r.ok) { location.href = 'medidas.html'; return; }
        T.tela.ocupado(botao, false);
        if (recusa(r)) return;
        erroForm(falhaDeRede(r) ? ERROS.sem_internet.replace('tente de novo', 'salve de novo')
          : r.motivo === 'dado_invalido' ? 'Confira as medidas: em centímetros, de 15 a 250.'
          : 'Não deu para salvar agora. Tente de novo em alguns minutos.');
      });
    });
  }

  if (tela === 'E6' && pagina === 'medidas-guia.html') {
    // Vindo de "Registrar medidas" (a primeira vez) ou de "Acompanhar outra medida", o "Entendi" segue para o Registrar.
    var depois = new URLSearchParams(location.search).get('depois');
    if (depois === 'registrar') $('entendi').href = 'medidas-registrar.html';
    if (depois === 'todas') $('entendi').href = 'medidas-registrar.html?todas=1';
    $('carregando').hidden = true; estado('conteudo'); $('acao').hidden = false;
  }

  // ---------- E6a: a bioimpedância pela foto (DEC-272; workflow 64, POST /bio/foto e /bio/salvar) ----------
  // A foto é reduzida no aparelho e vai só no pedido; a leitura fica só na memória desta página (nada no aparelho) e
  // a pessoa confere cada número antes de salvar. Só 18 ou mais; o consentimento das fotos do relatório à IA
  // (bioimpedancia_ia) vai junto com o primeiro toque em "Tirar foto".
  var BIO = [['gordura_pct', 'Gordura', '%', 2, 70], ['massa_gordura_kg', 'Massa de gordura', 'kg', 1, 200],
    ['massa_muscular_kg', 'Massa muscular', 'kg', 5, 150], ['agua_l', 'Água', 'L', 10, 100]];
  function linhaTexto(titulo, sub, n, un) {
    var d = el('div', 'linha'), tx = el('span', 'linha__texto'), ti = el('span', 'linha__titulo', titulo);
    if (n !== undefined) { ti.appendChild(num(n)); ti.appendChild(document.createTextNode(un === '%' ? ' %' : ' ' + un)); }
    tx.appendChild(ti); tx.appendChild(el('span', 'linha__sub', sub)); d.appendChild(tx); return d;
  }
  // O bloco de E6: a última, o "mudou" do mesmo aparelho e "Importar relatório".
  function mostrarBio(b) {
    var box = $('m-bio'); if (!box) return;
    var pode = (b || {}).pode_importar || {}, importa = !!(pode.pode || pode.motivo === 'sem_consentimento_bio');
    // Sem registro e sem como importar (a leitura ainda em preparo ou a chave desligada), o bloco não aparece vazio.
    box.hidden = !b || !(b.fechado || b.ultima || importa);
    if (box.hidden) return;
    $('m-bio-regra').hidden = !!b.fechado;
    var lista = $('m-bio-lista'); lista.textContent = '';
    var u = b.ultima;
    if (b.fechado) lista.appendChild(linhaTexto('Bioimpedância', 'Número fechado por agora'));
    else if (u) {
      var sub = (u.marca || '') + ', ' + (u.modelo || '') + ' · ' + diaMes(u.medido_em);
      if (b.mudou) sub += ' · ' + (b.mudou.mudou ? (b.mudou.sentido === 'caiu' ? 'caiu ' : 'subiu ') + umaCasa(Math.abs(b.mudou.pontos)) + (Math.abs(b.mudou.pontos) === 1 ? ' ponto' : ' pontos') : 'ficou igual');
      lista.appendChild(linhaTexto('Gordura: ', sub, umaCasa(u.gordura_pct), '%'));
    }
    lista.hidden = !lista.firstChild;
    $('m-bio-importar').hidden = !importa;
  }

  if (tela === 'E6a') {
    var leitura = null, sugerido = null, k = 0, conferidos = {}, pedirBio = false, autorizandoBio = null, idBio = T.novoId();
    var FOTO_ERROS_BIO = {
      sem_internet: 'Sem internet agora: a foto não foi enviada nem guardada.',
      foto_invalida: 'Não deu para abrir essa foto. Tente outra.',
      nao_e_relatorio: 'Não achei um relatório de bioimpedância nessa foto. Tente de novo, com a tabela de números inteira e bem iluminada, sem o seu nome.',
      fechada: 'A leitura do relatório não está disponível agora.',
      limite: 'Hoje já foram as fotos do dia. Tente de novo amanhã.',
      erro: 'Não deu para ler a foto agora. Tente de novo em alguns minutos.',
    };
    var aviso = function (id, txt) { $(id).hidden = !txt; $(id).querySelector('[data-texto]').textContent = txt || ''; };
    var mostrarAparelho = function () {
      $('aparelho').textContent = (leitura.marca && leitura.modelo) ? leitura.marca + ', ' + leitura.modelo + (leitura.sugerido ? ' · o último que você usou' : '') : 'Escreva a marca e o modelo';
      $('data').textContent = leitura.medido_em ? textoDoDia(leitura.medido_em) : 'Escreva a data do relatório';
      var falta = !(leitura.marca && leitura.modelo && leitura.medido_em);
      if (falta) abrirAparelho();
    };
    function abrirAparelho() {
      $('form-aparelho').hidden = false;
      $('marca').value = leitura.marca || ''; $('modelo').value = leitura.modelo || ''; $('dia').value = leitura.medido_em || '';
      $('dia').max = HOJE;
    }
    $('mudar-aparelho').onclick = abrirAparelho; $('mudar-data').onclick = abrirAparelho;
    function lerAparelho() {
      if ($('form-aparelho').hidden) return true;
      var ok = true;
      [['marca', 'Escreva a marca, como aparece no papel.'], ['modelo', 'Escreva o modelo, como aparece no papel.']].forEach(function (c) {
        var v = $(c[0]).value.trim(); T.tela.limparErro($(c[0]));
        if (!v) { T.tela.mostrarErro($(c[0]), c[1]); ok = false; } else leitura[c[0]] = v;
      });
      var d = $('dia').value; T.tela.limparErro($('dia'));
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > HOJE) { T.tela.mostrarErro($('dia'), 'Escreva a data do relatório, até hoje.'); ok = false; } else leitura.medido_em = d;
      if (ok) { leitura.sugerido = false; $('form-aparelho').hidden = true; mostrarAparelho(); }
      return ok;
    }
    function passo() {
      var b = BIO[k], v = leitura[b[0]];
      $('titulo').textContent = 'Conferir a bioimpedância';
      $('passo').hidden = false; $('numero-bloco').hidden = false;
      $('progresso').style.width = ((k + 1) * 25) + '%';
      $('passo-numero').textContent = 'Número ' + (k + 1) + ' de 4';
      $('numero-rotulo').textContent = b[1];
      var val = $('numero-valor'); val.textContent = '';
      var lido = tem(v);
      if (lido) { val.appendChild(num(umaCasa(v))); val.appendChild(document.createTextNode(' ' + b[2])); }
      val.hidden = !lido; $('mudar').hidden = !lido;
      $('numero-texto').textContent = lido ? 'Lido na foto. Confira no papel.' : (k === 0 ? 'Não li este número. Escreva como está no papel.' : 'Não li este número. Escreva como está no papel, ou deixe em branco.');
      $('numero-campo').hidden = lido; $('numero-campo-rotulo').textContent = b[1] + ' (' + b[2] + ')';
      $('numero').value = ''; T.tela.limparErro($('numero'));
      var lista = $('conferidos'); lista.textContent = '';
      for (var i = 0; i < k; i++) if (tem(conferidos[BIO[i][0]])) lista.appendChild(linhaTexto(BIO[i][1] + ': ', 'Conferido', umaCasa(conferidos[BIO[i][0]]), BIO[i][2]));
      acao('confere');
    }
    $('mudar').onclick = function () { $('numero-campo').hidden = false; $('mudar').hidden = true; $('numero').value = umaCasa(leitura[BIO[k][0]]); $('numero').focus(); };
    $('confere').onclick = function () {
      if (!lerAparelho()) return;
      var b = BIO[k], v = leitura[b[0]];
      if (!$('numero-campo').hidden) {
        var txt = $('numero').value.trim().replace(',', '.');
        if (!txt && k > 0) v = null;
        else {
          v = /^\d{1,3}(\.\d)?$/.test(txt) ? Number(txt) : NaN;
          if (!(v >= b[3] && v <= b[4])) { T.tela.mostrarErro($('numero'), 'Escreva como está no papel, de ' + b[3] + ' a ' + b[4] + ' ' + b[2] + '.'); $('numero').focus(); return; }
        }
      }
      conferidos[b[0]] = v;
      k++;
      if (k < BIO.length) { passo(); return; }
      // O resumo antes de salvar: os quatro conferidos.
      $('passo').hidden = true; $('numero-bloco').hidden = true;
      var lista = $('conferidos'); lista.textContent = '';
      BIO.forEach(function (x) { if (tem(conferidos[x[0]])) lista.appendChild(linhaTexto(x[1] + ': ', 'Conferido', umaCasa(conferidos[x[0]]), x[2])); });
      acao('salvar');
    };
    $('salvar').onclick = function () {
      var botao = this; if (botao.hasAttribute('aria-busy')) return;
      if (!lerAparelho()) return;
      aviso('salvar-aviso', '');
      var corpo = { id_local: idBio, medido_em: leitura.medido_em, marca: leitura.marca, modelo: leitura.modelo };
      BIO.forEach(function (x) { corpo[x[0]] = tem(conferidos[x[0]]) ? conferidos[x[0]] : null; });
      T.tela.ocupado(botao, true, 'Salvando');
      T.chamar('bio/salvar', corpo).then(function (r) {
        if (r.ok) { leitura = null; conferidos = {}; location.href = 'medidas.html'; return; }
        T.tela.ocupado(botao, false);
        if (recusa(r)) return;
        var SALVAR_ERROS = {
          aparelho_invalido: 'Escreva a marca e o modelo do aparelho, como aparecem no papel.',
          data_invalida: 'A data do relatório vai de um ano atrás até hoje.',
          sem_gordura: 'A % de gordura é o número que não pode faltar. Volte e escreva como está no papel.',
          fora_da_faixa: 'Um dos números está fora do que o aparelho mede. Confira no papel.',
          limite_dia: 'Hoje já foram 10 relatórios. Salve de novo amanhã.',
        };
        aviso('salvar-aviso', falhaDeRede(r) ? 'Sem internet agora. Confira a conexão e salve de novo.' : SALVAR_ERROS[r.motivo] || 'Não deu para salvar agora. Tente de novo em alguns minutos.');
      });
    };
    function lendoBio(sim) { $('lendo').hidden = !sim; T.tela.ocupado($('fotografar'), sim, 'Lendo o relatório'); }
    function usarBio(motivo) {
      pedirBio = motivo === 'sem_consentimento_bio';
      $('foto-pedido').hidden = !pedirBio;
      var b = $('fotografar'); b.querySelector('[data-rotulo]').textContent = pedirBio ? 'Autorizo e tirar a foto' : 'Tirar foto';
    }
    $('fotografar').onclick = function () {
      if (this.hasAttribute('aria-busy')) return;
      aviso('foto-aviso', '');
      if (navigator.onLine === false) { aviso('foto-aviso', FOTO_ERROS_BIO.sem_internet); return; }
      if (pedirBio && !autorizandoBio) {
        autorizandoBio = T.chamar('consentimentos/mudar', { tipo: 'bioimpedancia_ia', dado: true, versao: T.VERSAO_BIO }).then(function (r) {
          if (r.ok) { usarBio(null); return true; }
          autorizandoBio = null; return false;
        });
      }
      $('foto-arquivo').value = ''; $('foto-arquivo').click();
    };
    function reduzirBio(arquivo) {
      // O relatório tem letra miúda: até 1600 px no lado maior, JPEG 0,85. A imagem vive só nesta função.
      return new Promise(function (ok, falha) {
        var url = URL.createObjectURL(arquivo), img = new Image();
        img.onload = function () {
          var lado = Math.max(img.naturalWidth, img.naturalHeight) || 1, f = Math.min(1, 1600 / lado);
          var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * f)); c.height = Math.max(1, Math.round(img.naturalHeight * f));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
          var dados = c.toDataURL('image/jpeg', 0.85); c.width = c.height = 0; ok(dados.slice(dados.indexOf(',') + 1));
        };
        img.onerror = function () { URL.revokeObjectURL(url); falha(new Error('foto_invalida')); };
        img.src = url;
      });
    }
    $('foto-arquivo').addEventListener('change', function () {
      var arquivo = this.files && this.files[0]; this.value = '';
      if (!arquivo) return;
      lendoBio(true);
      Promise.resolve(autorizandoBio).then(function (autorizou) {
        if (autorizou === false) throw new Error('fechada');
        return reduzirBio(arquivo);
      }).then(function (imagem) {
        arquivo = null;
        return T.chamar('bio/foto', { imagem: imagem, tipo: 'image/jpeg' }, { espera: 60000 });
      }).then(function (r) {
        lendoBio(false);
        var txt = r.texto && r.texto.texto;
        if (r.ok && r.resultado === 'leitura' && r.leitura) {
          leitura = r.leitura; sugerido = r.sugerido || null;
          if (!(leitura.marca && leitura.modelo) && sugerido && sugerido.marca) { leitura.marca = sugerido.marca; leitura.modelo = sugerido.modelo; leitura.sugerido = true; }
          $('foto').hidden = true; $('conferir').hidden = false;
          mostrarAparelho(); k = 0; conferidos = {}; passo(); window.scrollTo(0, 0);
          if (txt) $('numero-texto').textContent = txt;
          return;
        }
        if (r.ok && r.resultado === 'nao_e_relatorio') { aviso('foto-aviso', txt || FOTO_ERROS_BIO.nao_e_relatorio); return; }
        if (recusa(r)) return;
        if (r.motivo === 'limite_foto') { aviso('foto-aviso', txt || FOTO_ERROS_BIO.limite); return; }
        if (falhaDeRede(r)) { aviso('foto-aviso', FOTO_ERROS_BIO.sem_internet); return; }
        if (r.motivo === 'foto_invalida' || r.motivo === 'foto_grande') { aviso('foto-aviso', FOTO_ERROS_BIO.foto_invalida); return; }
        if (r.ok && r.resultado === 'falha') { aviso('foto-aviso', txt || FOTO_ERROS_BIO.erro); return; }
        aviso('foto-aviso', r.motivo === 'erro' ? FOTO_ERROS_BIO.erro : FOTO_ERROS_BIO.fechada);
      }).catch(function (e) {
        lendoBio(false);
        aviso('foto-aviso', e && e.message === 'fechada' ? FOTO_ERROS_BIO.fechada : FOTO_ERROS_BIO.foto_invalida);
      });
    });
    // A porta vem de Medidas do corpo: fechada, a tela diz por quê.
    carregar('medidas/ver', function (r) {
      if (r.faixa_etaria !== '18+') { vazio('so_18_ou_mais'); return; }
      var b = r.bioimpedancia || {}, pode = b.pode_importar || {};
      if (b.fechado || !(pode.pode || pode.motivo === 'sem_consentimento_bio')) { vazio('bio_fechada'); return; }
      usarBio(pode.pode ? null : pode.motivo);
      estado('conteudo'); acao('fotografar');
    });
  }

  // ---------- E3: Força (DEC-273; workflow 62, POST /evolucao/forca) ----------
  // A carga de cada exercício nas últimas 4 semanas; a máxima estimada (Epley) só de 18 em diante.
  if (tela === 'E3') {
    carregar('evolucao/forca', function (r) {
      var adulto = r.faixa_etaria === '18+', xs = r.exercicios || [], lista = $('f-lista');
      if (!adulto) $('f-explica').textContent = 'A carga de cada exercício nas últimas 4 semanas.';
      lista.textContent = ''; lista.hidden = !xs.length; $('f-vazio').hidden = !!xs.length;
      xs.forEach(function (x) {
        // O toque em T8 (a tela do exercício) entra quando a tela da entrega 2 estiver publicada (DEC-273).
        var a = el('div', 'linha');
        var tx = el('span', 'linha__texto'), sub = el('span', 'linha__sub');
        var sem = Math.max(1, Number(x.semanas) || 1), emSem = ' em ' + sem + pl(sem, ' semana', ' semanas');
        if (Number(x.de_kg) !== Number(x.para_kg)) {
          sub.appendChild(num(umaCasa(x.de_kg))); sub.appendChild(document.createTextNode(' → ')); sub.appendChild(num(umaCasa(x.para_kg)));
          sub.appendChild(document.createTextNode(' kg' + emSem));
        } else { sub.appendChild(num(umaCasa(x.para_kg))); sub.appendChild(document.createTextNode(' kg, a mesma carga')); }
        if (adulto && tem(x.maxima_estimada)) { sub.appendChild(document.createTextNode(' · máxima estimada ~')); sub.appendChild(num(inteiro(x.maxima_estimada))); sub.appendChild(document.createTextNode(' kg')); }
        tx.appendChild(el('span', 'linha__titulo', x.nome)); tx.appendChild(sub); a.appendChild(tx);
        lista.appendChild(a);
      });
      estado('conteudo');
    });
  }

  // ---------- E4: Corrida e bike (DEC-273; workflow 62, POST /evolucao/corrida) ----------
  // Por semana (esta e as 3 anteriores), a carga da semana contra as 4 anteriores (só 18 ou mais; nunca risco, DEC-063)
  // e o maior treino dos últimos 30 dias. De 14 a 17, o longão de cada semana e a regra dos 5%.
  var rotuloSemana = function (i) { return i === 0 ? 'Esta semana' : i === 1 ? 'Semana passada' : 'Há ' + i + ' semanas'; };
  var ritmo = function (seg) { seg = Math.round(Number(seg)); return Math.floor(seg / 60) + ':' + String(seg % 60).padStart(2, '0') + '/km'; };
  var MODO = { corrida: 'de corrida', bike: 'de bike', caminhada: 'de caminhada', outra: '' };
  if (tela === 'E4') {
    carregar('evolucao/corrida', function (r) {
      var adulto = r.faixa_etaria === '18+', ss = r.semanas || [];
      // As barras não somam km de bike com km a pé: a pé (corrida e caminhada) quando há; senão, a bike.
      var aPe = ss.some(function (w) { return Number(w.corrida_km) || Number(w.caminhada_km); });
      // De 14 a 17, o longão; quem só pedala, a bike.
      var longao = ss.some(function (w) { return Number(w.longao_km); });
      var valor = function (w) { return !adulto ? (longao ? Number(w.longao_km) || 0 : Number(w.bike_km) || 0) : aPe ? (Number(w.corrida_km) || 0) + (Number(w.caminhada_km) || 0) : Number(w.bike_km) || 0; };
      var algum = ss.some(function (w) { return valor(w) > 0 || Number(w.bike_km) > 0 || Number(w.carga) > 0; });
      $('c-semanas').hidden = !algum; $('c-vazio').hidden = algum;
      var g = $('c-grafico'), lista = $('c-lista'); g.textContent = ''; lista.textContent = '';
      var maior = Math.max.apply(null, ss.map(valor).concat([0]));
      ss.slice().reverse().forEach(function (w) {
        var i = ss.indexOf(w), col = el('span', 'grafico__coluna'), area = el('span', 'grafico__area'), b = el('span', 'grafico__barra');
        b.style.height = (maior ? Math.round(valor(w) / maior * 100) : 0) + '%'; area.appendChild(b); col.appendChild(area);
        col.appendChild(el('span', 'grafico__rotulo', rotuloSemana(i))); g.appendChild(col);
      });
      ss.forEach(function (w, i) {
        var d = el('div', 'linha'), tx = el('span', 'linha__texto'), ti = el('span', 'linha__titulo'), partes = [];
        if (adulto) {
          if (Number(w.corrida_km)) partes.push([kg(w.corrida_km), ' km' + (tem(w.ritmo_seg_km) ? ' · ' + ritmo(w.ritmo_seg_km) : '')]);
          if (Number(w.bike_km)) partes.push([kg(w.bike_km), ' km de bike']);
          if (Number(w.caminhada_km)) partes.push([kg(w.caminhada_km), ' km de caminhada']);
        } else if (Number(w.longao_km)) partes.push([kg(w.longao_km), ' km']);
        else if (Number(w.bike_km)) partes.push([kg(w.bike_km), ' km de bike']);
        if (!partes.length) ti.textContent = 'Sem corrida nem bike';
        partes.forEach(function (x, k) { if (k) ti.appendChild(document.createTextNode(' · ')); ti.appendChild(num(x[0])); ti.appendChild(document.createTextNode(x[1])); });
        var sub = rotuloSemana(i) + (adulto ? (tem(w.carga) ? ' · carga ' + inteiro(w.carga) : '') : (Number(w.longao_km) ? ' · o longão' : ''));
        tx.appendChild(ti); tx.appendChild(el('span', 'linha__sub', sub)); d.appendChild(tx); lista.appendChild(d);
      });
      var c = adulto ? r.carga : null;
      $('c-carga').hidden = !c;
      if (c) {
        var ct = $('c-carga-titulo'); ct.textContent = 'Carga da semana: '; ct.appendChild(num(inteiro(c.semana)));
        $('c-carga-sub').textContent = 'Musculação, corrida e bike (esforço × minutos), ' + (COMPARA[c.comparacao] || 'comparada com as 4 semanas anteriores quando houver 4 semanas de treino');
      }
      // De 14 a 17, a regra é a do longão (5% por vez), não a dos 30 dias: a linha fica só de 18 em diante.
      var m = adulto ? r.maior_30d : null;
      $('c-maior').hidden = !m;
      if (m) { var ms = $('c-maior-sub'); ms.textContent = ''; ms.appendChild(num(kg(m.distancia_km))); ms.appendChild(document.createTextNode(' km' + (MODO[m.modalidade] ? ' ' + MODO[m.modalidade] : '') + ' · a base da regra dos 30 dias')); }
      $('c-mais').hidden = $('c-carga').hidden && $('c-maior').hidden;
      $('c-nota').textContent = !adulto ? (longao ? 'O longão sobe no máximo 5% por vez na sua idade.' : '')
        : r.polar ? 'A carga que vale é a do Toada (esforço × minutos), também com a Polar conectada.'
        : 'Sem relógio, a evolução é pelo ritmo e pelo esforço. Com a Polar conectada, aparece também a FC no mesmo ritmo.';
      $('c-nota').hidden = !$('c-nota').textContent;
      estado('conteudo');
    });
  }

  // ---------- PQ: a carga da semana (DEC-273) ----------
  // Os dados vêm do próprio /evolucao/corrida: nada de saúde vai no endereço da página.
  var TIPO = { musculacao: 'Musculação', corrida: 'Corrida', bike: 'Bike', caminhada: 'Caminhada', outra: 'Outra atividade' };
  if (tela === 'PQ' && pagina === 'pq-carga.html') {
    carregar('evolucao/corrida', function (r) {
      var c = r.carga;
      if (!c) { location.replace('corrida.html'); return; }
      var n = $('pq-numero'); n.textContent = ''; n.appendChild(num(inteiro(c.semana))); n.appendChild(document.createTextNode(' nesta semana'));
      var ss = c.sessoes || [], mus = ss.filter(function (x) { return x.tipo === 'musculacao'; }).length, out = ss.length - mus;
      var quais = [];
      if (mus) quais.push(mus + ' de musculação');
      if (out) quais.push(out + ' de corrida, bike ou caminhada');
      $('pq-conta').textContent = 'A soma de esforço × minutos de cada treino da semana' + (quais.length ? ': ' + quais.join(' e ') + '.' : '.');
      var ul = $('pq-dados'); ul.textContent = '';
      ss.forEach(function (x) {
        var li = el('li'); li.appendChild(document.createTextNode((x.titulo || TIPO[x.tipo] || 'Treino') + ': esforço '));
        li.appendChild(num(inteiro(x.esforco))); li.appendChild(document.createTextNode(' × ')); li.appendChild(num(inteiro(x.minutos)));
        li.appendChild(document.createTextNode(' min')); ul.appendChild(li);
      });
      if (tem(c.media_4)) { var li = el('li', null, 'A média das 4 semanas anteriores: '); li.appendChild(num(inteiro(c.media_4))); ul.appendChild(li); }
      if (!ul.firstChild) ul.appendChild(el('li', null, 'Nenhum treino com esforço nesta semana ainda'));
      estado('conteudo'); acao('entendi');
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
  if (tela === 'PQ' && pagina !== 'pq-carga.html') {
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
