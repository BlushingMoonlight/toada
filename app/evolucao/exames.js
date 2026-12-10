/*
  Exames (E7), Conferir o exame (E7a) e Um marcador (E7b), as telas reais da entrega 4 (DEC-275 no toada-sistema), da
  prancheta aprovada (DEC-065, DEC-069), sem desenho novo. Falam com o workflow 65 (POST /exames, /exames/ler,
  /exames/salvar, /exames/marcador, /exames/corrigir e /exames/apagar) e o "Já tive atendimento" com o 11
  (POST /perfil/alerta).
  - As mesmas páginas servem à Área do responsável (R7, DEC-206): com data-area="responsavel", a sessão é a do
    responsável (toada-sessao-resp) e todo pedido leva o vinculo_id do endereço; o servidor confere que o vínculo é
    dele e vale, e só então usa o adolescente do vínculo.
  - É só por iniciativa da pessoa: nenhuma tela pede exame. De 14 a 17, só o responsável envia (DEC-069); o adolescente
    vê, com os mesmos textos fixos por marcador.
  - O arquivo (PDF ou foto) vive só na memória desta página até o servidor ler: nunca fica no aparelho nem no Toada. O
    que a IA leu e a pessoa não conferiu não entra (nada fica guardado). Valor na regra de crítico pede uma conferência
    a mais ("Está igual no papel"); o crítico é conferido de novo pelo servidor ao salvar.
  - "Dentro" ou "fora" só pela faixa do próprio laudo. Nunca "você tem", nunca sugestão de comida nem de suplemento.
  - Nada do que vem do servidor vai para o HTML como código: só textContent.
*/
(function () {
  var T = window.Toada;
  var tela = document.documentElement.dataset.tela;
  var RESP = document.documentElement.dataset.area === 'responsavel';
  var $ = function (id) { return document.getElementById(id); };
  var HOJE = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  document.documentElement.dataset.hoje = HOJE;

  // ---------- A sessão: a da pessoa ou a do responsável (R7) ----------
  var SESSAO_RESP = 'toada-sessao-resp';
  var vinculo = new URLSearchParams(location.search).get('v') || '';
  var sessaoResp = function () { try { var s = JSON.parse(localStorage.getItem(SESSAO_RESP) || 'null'); return s && typeof s.token === 'string' ? s : null; } catch (e) { return null; } };
  var q = RESP ? '?v=' + encodeURIComponent(vinculo) : '';
  if (RESP) {
    if (!sessaoResp()) { location.replace('entrar.html'); return; }
    if (!vinculo) { location.replace('index.html'); return; }
  } else if (!T.sessao()) { T.sessaoAcabou(); return; }
  function chamar(caminho, corpo, opcoes) {
    corpo = corpo || {};
    if (!RESP) return T.chamar(caminho, corpo, opcoes);
    var s = sessaoResp();
    if (!s) { location.replace('entrar.html'); return new Promise(function () {}); }
    corpo.vinculo_id = vinculo;
    var o = { token: s.token }; if (opcoes && opcoes.espera) o.espera = opcoes.espera;
    return T.chamar(caminho, corpo, o).then(function (r) {
      if (r.status === 401) { localStorage.removeItem(SESSAO_RESP); location.replace('entrar.html'); return new Promise(function () {}); }
      return r;
    });
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-com-vinculo]'), function (a) { a.href = a.getAttribute('href') + q; });

  // ---------- Números e datas ----------
  var diaMes = function (iso) { var d = String(iso).slice(0, 10).split('-'); return Number(d[2]) + '/' + Number(d[1]) + '/' + d[0]; };
  function el(tag, classe, texto) { var e = document.createElement(tag); if (classe) e.className = classe; if (texto !== undefined) e.textContent = texto; return e; }
  function icone(nome, classe) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'icone ' + (classe || 'linha__icone')); s.setAttribute('aria-hidden', 'true');
    var u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '../../assets/icones/phosphor.svg#i-' + nome); s.appendChild(u); return s;
  }
  // O valor como está no laudo (o texto, com "<" ou ">"), e a unidade.
  function valorEm(pai, v, unidade) { pai.appendChild(el('span', 'num', String(v))); if (unidade) pai.appendChild(document.createTextNode(' ' + unidade)); }
  var SITUACAO = { dentro: 'dentro', fora: 'fora', sem_faixa: 'sem faixa no laudo' };
  // A faixa vem como { texto, min, max } (a do próprio laudo); sem ela, nem "dentro" nem "fora".
  var faixaDe = function (x) { var f = x.faixa; return f && typeof f === 'object' ? f.texto || '' : f || ''; };
  var faixaTexto = function (x) { return faixaDe(x) ? 'Faixa do laudo: ' + faixaDe(x) : 'Sem faixa no laudo'; };

  // ---------- Os estados da carga ----------
  var ERROS = { sem_internet: 'Sem internet agora. Confira a conexão e tente de novo.', erro: 'Não deu para carregar agora. Tente de novo em alguns minutos.' };
  var VAZIOS = {
    sem_consentimento: ['Sem a permissão dos dados de saúde', 'Sem ela, o Toada não guarda exames. Dá para dar a permissão de novo em Privacidade e dados.', true],
    aguardando: ['Falta o seu responsável', 'Os exames abrem quando o seu responsável confirmar o vínculo.'],
    sem_vinculo: ['O vínculo não vale mais', 'Volte ao início da área.'],
    fechada: ['A leitura de exames não está disponível agora', 'Volte a Exames. Quando ela abrir, o "Enviar exame" aparece lá.'],
    so_responsavel: ['Quem envia os exames é o seu responsável', 'De 14 a 17 anos, o exame entra pela área do responsável. Depois de conferido, ele aparece aqui.'],
  };
  function estado(qual, texto) {
    ['carregando', 'falhou', 'vazio', 'conteudo'].forEach(function (id) { if ($(id)) $(id).hidden = id !== qual; });
    if (qual === 'falhou') $('falhou').querySelector('[data-texto]').textContent = texto || ERROS.erro;
  }
  function acao(principal) {
    $('acao').hidden = !principal;
    Array.prototype.forEach.call($('acao').children, function (b) { b.hidden = b.id !== principal; });
  }
  function vazio(motivo) {
    var v = VAZIOS[motivo] || VAZIOS.fechada;
    $('vazio-titulo').textContent = v[0]; $('vazio-texto').textContent = v[1];
    if ($('vazio-privacidade')) $('vazio-privacidade').hidden = !v[2] || RESP;
    estado('vazio'); acao(null);
  }
  var aguardando = function () { return !RESP && (T.sessao() || {}).estado === 'aguardando_responsavel'; };
  function recusa(r) {
    if (r.motivo === 'sem_conta' && aguardando()) { vazio('aguardando'); return true; }
    if (VAZIOS[r.motivo]) { vazio(r.motivo); return true; }
    return false;
  }
  var falhaDeRede = function (r) { return r.motivo === 'sem_internet' || r.status === 0; };
  function carregar(caminho, corpo, mostrar) {
    estado('carregando'); acao(null);
    chamar(caminho, corpo).then(function (r) {
      if (r.ok) { mostrar(r); return; }
      if (recusa(r)) return;
      estado('falhou', falhaDeRede(r) ? ERROS.sem_internet : ERROS.erro); acao('tentar');
    });
    $('tentar').onclick = function () { carregar(caminho, corpo, mostrar); };
  }
  var aviso = function (id, txt) { $(id).hidden = !txt; $(id).querySelector('[data-texto]').textContent = txt || ''; };
  // A pergunta de confirmação na própria tela (nunca o confirm() do navegador).
  function confirmar(id, sim) {
    var b = $(id); b.hidden = false; b.scrollIntoView({ block: 'center' });
    b.querySelector('[data-nao]').onclick = function () { b.hidden = true; if ($('x-apagar-opcoes')) $('x-apagar-opcoes').hidden = true; };
    b.querySelector('[data-sim]').onclick = function () { sim(this, function () { b.hidden = true; }); };
  }

  // ---------- O valor crítico: a mensagem fixa (DEC-011), com "Já tive atendimento" ----------
  function mostrarAlerta(a) {
    var caixa = $('x-alerta'); caixa.hidden = !a;
    if (!a) return;
    $('x-alerta-titulo').textContent = a.titulo || 'Procure um médico agora';
    $('x-alerta-texto').textContent = a.texto || '';
    var b = $('x-atendido');
    // A mesma mensagem e o mesmo alerta para o adolescente e o responsável (DEC-069): os dois podem dizer que houve
    // atendimento (a pessoa pelo workflow 11; o responsável pelo 65).
    b.hidden = !a.id;
    if (RESP) b.querySelector('[data-rotulo]').textContent = 'Já houve atendimento';
    b.onclick = function () {
      if (b.hasAttribute('aria-busy')) return;
      T.tela.ocupado(b, true, 'Guardando');
      (RESP ? chamar('exames/atendido', { id: a.id }) : T.chamar('perfil/alerta', { id: a.id })).then(function (r) {
        T.tela.ocupado(b, false);
        if (r.ok) { location.reload(); return; }
        aviso('x-aviso', falhaDeRede(r) ? ERROS.sem_internet : 'Não deu para guardar agora. Tente de novo em alguns minutos.');
      });
    };
  }

  // ---------- E7: Exames ----------
  if (tela === 'E7' || tela === 'R7') {
    carregar('exames', {}, function (r) {
      var adulto = r.faixa_etaria === '18+', pode = r.pode || {};
      if (RESP && r.nome) Array.prototype.forEach.call(document.querySelectorAll('[data-nome]'), function (e) { e.textContent = r.nome; });
      mostrarAlerta(r.alerta);
      var fm = r.falar_com_medico; $('x-medico').hidden = !fm;
      if (fm) {
        $('x-medico-texto').textContent = fm.texto || '';
        var bm = $('x-medico-feito');
        bm.onclick = function () {
          if (bm.hasAttribute('aria-busy')) return;
          T.tela.ocupado(bm, true, 'Guardando');
          (RESP ? chamar('exames/atendido', { id: fm.id }) : T.chamar('perfil/alerta', { id: fm.id })).then(function (r2) {
            T.tela.ocupado(bm, false);
            if (r2.ok) { location.reload(); return; }
            aviso('x-aviso', falhaDeRede(r2) ? ERROS.sem_internet : 'Não deu para guardar agora. Tente de novo em alguns minutos.');
          });
        };
      }
      var ex = r.exames || [], ms = r.marcadores || [];
      $('x-vazio').hidden = !!ex.length; $('x-exames').hidden = !ex.length; $('x-marcadores').hidden = !ms.length;
      $('x-perigo').hidden = !ex.length;
      if (!ex.length) $('x-vazio-texto').textContent = !adulto && !RESP ? VAZIOS.so_responsavel[1]
        : RESP ? 'Envie um exame de sangue quando quiser. A IA lê os números e você confere cada um antes de entrar.'
        : 'Envie um exame de sangue quando quiser. A IA lê os números e você confere cada um antes de entrar.';
      $('x-profissional').textContent = adulto ? 'Quem interpreta o exame é o médico. Para a comida, um nutricionista.'
        : 'Quem interpreta o exame é o pediatra ou o hebiatra. Para a comida, um nutricionista.';
      var lista = $('x-lista'); lista.textContent = '';
      ex.forEach(function (e) {
        var d = el('div', 'linha'), tx = el('span', 'linha__texto');
        d.appendChild(icone('first-aid-kit'));
        tx.appendChild(el('span', 'linha__titulo', 'Coleta: ' + diaMes(e.coletado_em)));
        var n = Number(e.marcadores) || 0;
        tx.appendChild(el('span', 'linha__sub', (e.laboratorio || 'Laboratório não informado') + ' · ' + n + (n === 1 ? ' marcador' : ' marcadores')));
        d.appendChild(tx); lista.appendChild(d);
      });
      var lm = $('x-lista-marcadores'); lm.textContent = '';
      ms.forEach(function (m) {
        var a = el('a', 'linha'); a.href = 'marcador.html?m=' + encodeURIComponent(m.marcador) + (RESP ? '&v=' + encodeURIComponent(vinculo) : '');
        a.appendChild(icone(m.situacao === 'fora' ? 'warning-circle' : m.situacao === 'dentro' ? 'check-circle' : 'info'));
        var tx = el('span', 'linha__texto'), ti = el('span', 'linha__titulo', m.nome + ': ');
        valorEm(ti, m.valor, m.unidade); tx.appendChild(ti);
        tx.appendChild(el('span', 'linha__sub', faixaTexto(m) + (faixaDe(m) ? ' · ' + (SITUACAO[m.situacao] || '') : '')));
        a.appendChild(tx); a.appendChild(icone('caret-right', 'linha__fim')); lm.appendChild(a);
      });
      // Apagar exame: no fim e separado; com mais de um, a pessoa escolhe qual.
      var op = $('x-apagar-opcoes'); op.textContent = '';
      ex.forEach(function (e, i) {
        var l = el('label', 'opcao'), inp = el('input'); inp.type = 'radio'; inp.name = 'apagar'; inp.value = e.id; inp.checked = i === 0;
        l.appendChild(inp); l.appendChild(el('span', null, 'Coleta de ' + diaMes(e.coletado_em) + (e.laboratorio ? ' · ' + e.laboratorio : ''))); op.appendChild(l);
      });
      op.hidden = true;
      $('x-apagar').onclick = function () {
        op.hidden = ex.length < 2;
        confirmar('x-apagar-pergunta', function (b, fechar) {
          var marcado = op.querySelector('input:checked'); if (!marcado || b.hasAttribute('aria-busy')) return;
          T.tela.ocupado(b, true, 'Apagando');
          chamar('exames/apagar', { exame_id: marcado.value }).then(function (r2) {
            T.tela.ocupado(b, false);
            if (r2.ok) { location.reload(); return; }
            fechar(); aviso('x-aviso', falhaDeRede(r2) ? ERROS.sem_internet : 'Não deu para apagar agora. Tente de novo em alguns minutos.');
          });
        });
      };
      estado('conteudo');
      // A ação principal: com o alerta, "Ligar para o 192"; senão, "Enviar exame" para quem pode enviar.
      if (r.alerta) acao('ligar');
      else if (pode.pode || pode.motivo === 'sem_consentimento_exames') acao('enviar');
      else acao(null);
      $('x-pode').hidden = !(pode.motivo === 'limite' || (pode.motivo === 'fechada' && (adulto || RESP) && ex.length));
      $('x-pode').textContent = pode.texto || (pode.motivo === 'limite' ? 'Hoje já foram os exames do dia. Envie de novo amanhã.' : 'A leitura de exames não está disponível agora.');
      $('x-so-responsavel').hidden = !( !adulto && !RESP && ex.length);
    });
  }

  // ---------- E7a: Enviar e conferir o exame ----------
  if (tela === 'E7a') {
    var leitura = null, k = 0, deNovo = false, pedirConsent = false, tipo = 'pdf';
    var LER_ERROS = {
      sem_internet: 'Sem internet agora: o exame não foi enviado nem guardado.',
      arquivo_invalido: 'Não deu para abrir esse arquivo. Tente outro.',
      arquivo_grande: 'O arquivo passou de 8 MB. Tente o PDF do site do laboratório ou uma foto só da tabela.',
      fora_do_ar: 'A leitura de exames está fora do ar agora. Tente de novo mais tarde.',
      adolescente_retirou: 'O adolescente retirou a autorização dos exames. Ela só volta se ele der de novo, no app dele.',
      recusa: 'Não deu para ler este arquivo. Tente o PDF do laboratório ou uma foto só da tabela.',
      nao_consegui: 'Não deu para ler o exame agora. Tente de novo em alguns minutos.',
      pdf_sem_texto: 'Esse PDF é uma imagem, sem texto para ler. Envie uma foto só da tabela de resultados.',
      nao_e_laudo: 'Não achei resultados de exame de sangue nesse arquivo. Confira se é o laudo e tente de novo.',
      limite: 'Hoje já foram as leituras do dia. Tente de novo amanhã.',
      fechada: 'A leitura de exames não está disponível agora.',
      erro: 'Não deu para ler o exame agora. Tente de novo em alguns minutos.',
    };
    function lendo(sim) { $('lendo').hidden = !sim; $('escolher').hidden = sim; }
    function usar(motivo) {
      pedirConsent = motivo === 'sem_consentimento_exames';
      $('consentimento').hidden = !pedirConsent;
    }
    function escolher(t) {
      tipo = t; aviso('ler-aviso', '');
      if (navigator.onLine === false) { aviso('ler-aviso', LER_ERROS.sem_internet); return; }
      var inp = $(t === 'pdf' ? 'arquivo-pdf' : 'arquivo-foto'); inp.value = ''; inp.click();
    }
    $('ir-pdf').onclick = function () { escolher('pdf'); };
    $('ir-foto').onclick = function () { escolher('foto'); };
    function base64(arquivo) {
      return new Promise(function (ok, falha) {
        var f = new FileReader();
        f.onload = function () { var d = String(f.result); ok(d.slice(d.indexOf(',') + 1)); };
        f.onerror = function () { falha(new Error('arquivo_invalido')); };
        f.readAsDataURL(arquivo);
      });
    }
    function reduzir(arquivo) {
      // A tabela tem letra miúda: até 2000 px no lado maior, JPEG 0,85. A imagem vive só nesta função.
      return new Promise(function (ok, falha) {
        var url = URL.createObjectURL(arquivo), img = new Image();
        img.onload = function () {
          var lado = Math.max(img.naturalWidth, img.naturalHeight) || 1, f = Math.min(1, 2000 / lado);
          var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * f)); c.height = Math.max(1, Math.round(img.naturalHeight * f));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
          var dados = c.toDataURL('image/jpeg', 0.85); c.width = c.height = 0; ok(dados.slice(dados.indexOf(',') + 1));
        };
        img.onerror = function () { URL.revokeObjectURL(url); falha(new Error('arquivo_invalido')); };
        img.src = url;
      });
    }
    function aoEscolher() {
      var arquivo = this.files && this.files[0]; this.value = '';
      if (!arquivo) return;
      if (arquivo.size > 8 * 1024 * 1024) { aviso('ler-aviso', LER_ERROS.arquivo_grande); return; }
      lendo(true);
      (tipo === 'pdf' ? base64(arquivo) : reduzir(arquivo)).then(function (dados) {
        arquivo = null;
        var corpo = { tipo: tipo, arquivo: dados, media_type: tipo === 'pdf' ? 'application/pdf' : 'image/jpeg' };
        // O consentimento próprio dos exames vai junto da primeira leitura: o servidor grava (da pessoa ou do
        // responsável, R7) antes de qualquer coisa ir à IA.
        if (pedirConsent) corpo.autorizo_versao = T.VERSAO_EXAMES;
        return chamar('exames/ler', corpo, { espera: 90000 });
      }).then(function (r) {
        lendo(false);
        if (r.ok && Array.isArray(r.valores) && r.valores.length) { usar(null); comecar(r); return; }
        if (r.ok) { aviso('ler-aviso', r.texto || LER_ERROS.nao_e_laudo); return; }
        if (recusa(r)) return;
        if (falhaDeRede(r)) { aviso('ler-aviso', LER_ERROS.sem_internet); return; }
        if (r.motivo === 'sem_consentimento_exames') { usar(r.motivo); aviso('ler-aviso', 'Leia o que vai à IA e escolha o arquivo de novo.'); return; }
        aviso('ler-aviso', r.texto || LER_ERROS[r.motivo] || LER_ERROS.erro);
      }).catch(function (e) {
        lendo(false);
        aviso('ler-aviso', e && e.message === 'fechada' ? LER_ERROS.fechada : LER_ERROS.arquivo_invalido);
      });
    }
    $('arquivo-pdf').addEventListener('change', aoEscolher);
    $('arquivo-foto').addEventListener('change', aoEscolher);

    // A conferência: a coleta e o laboratório primeiro; depois cada valor, um por vez.
    function comecar(r) {
      leitura = { coletado_em: r.coletado_em || '', varias: (r.coletas || []).length > 1, laboratorio: r.laboratorio || '', valores: r.valores.map(function (v) { v.conferido = false; v.de_novo = false; return v; }) };
      $('enviar').hidden = true; $('conferir').hidden = false; $('titulo').textContent = 'Conferir o exame';
      mostrarColeta(); k = 0; passo(); window.scrollTo(0, 0);
    }
    function mostrarColeta() {
      $('coleta').textContent = (leitura.coletado_em ? diaMes(leitura.coletado_em) : 'Escreva a data da coleta') + ' · ' + (leitura.laboratorio || 'Escreva o laboratório');
      if (!leitura.coletado_em || !leitura.laboratorio) abrirColeta();
    }
    function abrirColeta() { $('form-coleta').hidden = false; $('dia').value = leitura.coletado_em || ''; $('dia').max = HOJE; $('lab').value = leitura.laboratorio || ''; }
    $('mudar-coleta').onclick = abrirColeta;
    function lerColeta() {
      if ($('form-coleta').hidden) return true;
      var ok = true, d = $('dia').value, l = $('lab').value.trim();
      T.tela.limparErro($('dia')); T.tela.limparErro($('lab'));
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > HOJE) { T.tela.mostrarErro($('dia'), 'Escreva a data da coleta, até hoje.'); ok = false; } else leitura.coletado_em = d;
      if (!l) { T.tela.mostrarErro($('lab'), 'Escreva o laboratório, como aparece no laudo.'); ok = false; } else leitura.laboratorio = l;
      if (ok) { $('form-coleta').hidden = true; mostrarColeta(); }
      return ok;
    }
    function passo() {
      var v = leitura.valores[k], n = leitura.valores.length;
      deNovo = false;
      $('passo').hidden = false; $('valor-bloco').hidden = false;
      $('progresso').style.width = Math.round((k + 1) / n * 100) + '%';
      $('passo-numero').textContent = 'Valor ' + (k + 1) + ' de ' + n;
      $('valor-nome').textContent = v.nome;
      var val = $('valor'); val.textContent = ''; valorEm(val, v.valor, v.unidade);
      $('valor-faixa').textContent = (leitura.varias && v.coletado_em ? 'Coleta de ' + diaMes(v.coletado_em) + ' · ' : '') + faixaTexto(v);
      $('valor-trecho').textContent = v.trecho ? 'No laudo: "' + v.trecho + '"' : '';
      $('valor-incerto').hidden = v.certeza !== 'conferir';
      v.critico = !!(v.critico || v.conferir_de_novo);
      $('valor-critico').hidden = !v.critico;
      $('valor-de-novo').hidden = true;
      $('valor-campo').hidden = true; $('mudar').hidden = false; T.tela.limparErro($('novo-valor'));
      $('confere').querySelector('[data-rotulo]').textContent = 'Confere';
      if (k > 0) $('valor-nome').focus();
      var lista = $('conferidos'); lista.textContent = '';
      leitura.valores.slice(0, k).forEach(linhaConferida);
      acao('confere');
    }
    function linhaConferida(v) {
      var d = el('div', 'linha'), tx = el('span', 'linha__texto'), ti = el('span', 'linha__titulo', v.nome + ': ');
      d.appendChild(icone('check-circle')); valorEm(ti, v.valor, v.unidade); tx.appendChild(ti);
      tx.appendChild(el('span', 'linha__sub', v.conferido ? 'Conferido' : 'Não entra'));
      d.appendChild(tx); $('conferidos').appendChild(d);
    }
    $('mudar').onclick = function () { $('valor-campo').hidden = false; $('mudar').hidden = true; $('novo-valor').value = leitura.valores[k].valor; $('novo-valor').focus(); };
    $('fora').onclick = function () {
      // "Não entra": o valor lido não é guardado (o que não for conferido não entra).
      leitura.valores[k].conferido = false; avancar();
    };
    $('confere').onclick = function () {
      if (!lerColeta()) return;
      var v = leitura.valores[k];
      if (!$('valor-campo').hidden) {
        var t = $('novo-valor').value.trim();
        if (!/^[<>]?\s?\d[\d.,]*$/.test(t)) { T.tela.mostrarErro($('novo-valor'), 'Escreva o número como está no laudo, como 6,3 ou < 0,5.'); $('novo-valor').focus(); return; }
        if (t !== String(v.valor)) { v.valor = t; v.mudou = true; }
      }
      // O valor na regra de crítico: uma conferência a mais, "confira este número no papel" (+1 toque).
      if (v.critico && !deNovo) {
        deNovo = true; $('valor-critico').hidden = true; $('valor-de-novo').hidden = false;
        $('confere').querySelector('[data-rotulo]').textContent = 'Está igual no papel';
        $('valor-de-novo').scrollIntoView({ block: 'center' }); return;
      }
      v.conferido = true; v.de_novo = !!v.critico;
      avancar();
    };
    function avancar() {
      k++;
      if (k < leitura.valores.length) { passo(); return; }
      $('passo').hidden = true; $('valor-bloco').hidden = true;
      var lista = $('conferidos'); lista.textContent = '';
      leitura.valores.forEach(linhaConferida);
      var algum = leitura.valores.some(function (x) { return x.conferido; });
      aviso('salvar-aviso', algum ? '' : 'Nenhum valor conferido: nada entra. Volte a Exames ou envie de novo.');
      acao(algum ? 'salvar' : null);
    }
    $('salvar').onclick = function () {
      var b = this; if (b.hasAttribute('aria-busy')) return;
      if (!lerColeta()) return;
      aviso('salvar-aviso', '');
      var corpo = { coletado_em: leitura.coletado_em, laboratorio: leitura.laboratorio, valores: leitura.valores.filter(function (x) { return x.conferido; }).map(function (x) {
        return { id: x.id, marcador: x.marcador, nome: x.nome, valor: String(x.valor), unidade: x.unidade, faixa: x.faixa || null, coletado_em: leitura.varias ? x.coletado_em || leitura.coletado_em : undefined, faixa_da_idade: x.faixa_da_idade, sinal_laudo: x.sinal_laudo, confirmado: true, confirmado_de_novo: !!x.de_novo };
      }) };
      T.tela.ocupado(b, true, 'Salvando');
      chamar('exames/salvar', corpo).then(function (r) {
        T.tela.ocupado(b, false);
        if (r.ok) {
          leitura = null;
          if (r.critico) { $('conferir').hidden = true; mostrarAlerta(r.texto || {}); $('x-atendido').hidden = true; acao('ligar'); $('salvo-critico').hidden = false; window.scrollTo(0, 0); return; }
          location.href = 'exames.html' + q;
          return;
        }
        if (recusa(r)) return;
        if (r.motivo === 'conferir_de_novo' && Array.isArray(r.ids)) {
          // O servidor achou um crítico que a tela não marcou (um valor mudado): volta a ele, com a conferência a mais.
          leitura.valores.forEach(function (x) { if (r.ids.indexOf(x.id) >= 0) { x.critico = true; x.de_novo = false; } });
          k = Math.max(0, leitura.valores.findIndex(function (x) { return r.ids.indexOf(x.id) >= 0; })); passo(); return;
        }
        var SALVAR_ERROS = {
          data_invalida: 'A data da coleta vai até hoje.',
          laboratorio_invalido: 'Escreva o laboratório, como aparece no laudo.',
          sem_valores: 'Nenhum valor conferido: nada entra.',
          sem_confirmacao: 'Confira cada valor antes de salvar.',
          marcador_invalido: 'Um dos marcadores não é aceito. Volte e tire esse valor.',
          limite_dia: 'Hoje já foram 10 exames. Salve de novo amanhã.',
          valor_invalido: 'Um dos valores não é um número possível. Confira no laudo.',
          hormonio_14_17: 'De 14 a 17 anos, testosterona e estradiol não entram.',
          limite: 'Hoje já foram os exames do dia. Salve de novo amanhã.',
        };
        aviso('salvar-aviso', falhaDeRede(r) ? 'Sem internet agora. Confira a conexão e salve de novo.' : SALVAR_ERROS[r.motivo] || 'Não deu para salvar agora. Tente de novo em alguns minutos.');
      });
    };
    // A porta vem de Exames: fechada, a tela diz por quê.
    carregar('exames', {}, function (r) {
      var pode = r.pode || {};
      if (!(pode.pode || pode.motivo === 'sem_consentimento_exames')) { vazio(VAZIOS[pode.motivo] ? pode.motivo : 'fechada'); return; }
      usar(pode.pode ? null : pode.motivo);
      if (RESP && r.nome) Array.prototype.forEach.call(document.querySelectorAll('[data-nome]'), function (e) { e.textContent = r.nome; });
      estado('conteudo'); acao(null);
    });
  }

  // ---------- E7b: Um marcador ----------
  if (tela === 'E7b') {
    var marcador = new URLSearchParams(location.search).get('m') || '';
    carregar('exames/marcador', { marcador: marcador }, function (r) {
      $('titulo').textContent = r.nome || 'Marcador';
      var t = r.texto || {};
      $('m-mede').textContent = t.o_que_mede || ''; $('m-mexe').textContent = t.o_que_mexe || '';
      $('m-faixa').textContent = t.faixa || ''; $('m-faixa').hidden = !t.faixa;
      var serie0 = (r.serie || [])[(r.serie || []).length - 1];
      $('m-fora').textContent = t.fora || ''; $('m-fora').hidden = !(t.fora && serie0 && serie0.situacao === 'fora');
      $('m-extra').textContent = t.extra || ''; $('m-extra').hidden = !t.extra;
      $('m-profissional').textContent = t.profissional || '';
      $('m-texto').hidden = !(t.o_que_mede || t.o_que_mexe || t.profissional);
      $('m-unidade').hidden = !r.aviso_unidade; $('m-unidade').querySelector('[data-texto]').textContent = r.aviso_unidade || '';
      // A série vem da coleta mais antiga para a mais nova: a tela mostra do mais novo, e o último valor é o fim da lista.
      var serie = (r.serie || []).slice().reverse(), lista = $('m-serie'); lista.textContent = '';
      $('m-tempo').hidden = !serie.length;
      serie.forEach(function (s) {
        var d = el('div', 'linha'), tx = el('span', 'linha__texto'), ti = el('span', 'linha__titulo');
        valorEm(ti, s.valor, s.unidade); tx.appendChild(ti);
        tx.appendChild(el('span', 'linha__sub', diaMes(s.coletado_em) + ' · ' + faixaTexto(s) + (faixaDe(s) ? ' · ' + (SITUACAO[s.situacao] || '') : '')));
        d.appendChild(tx); lista.appendChild(d);
      });
      $('m-diario').hidden = !(r.diario && r.diario.texto); $('m-diario-texto').textContent = (r.diario && r.diario.texto) || '';
      // Corrigir e Apagar: o último valor, no fim e separados.
      var ultimo = serie[0], deNovoM = false;
      $('m-corrigir').hidden = r.pode_corrigir === false;
      $('m-perigo').hidden = !ultimo;
      if (!ultimo) { estado('conteudo'); acao(null); return; }
      $('corrigido').addEventListener('input', function () { deNovoM = false; });
      $('m-corrigir').onclick = function () { $('form-corrigir').hidden = false; $('corrigido').value = ultimo.valor; $('corrigido').focus(); acao('salvar'); };
      $('salvar').onclick = function () {
        var b = this; if (b.hasAttribute('aria-busy')) return;
        var v = $('corrigido').value.trim(); T.tela.limparErro($('corrigido'));
        if (!/^[<>]?\s?\d[\d.,]*$/.test(v)) { T.tela.mostrarErro($('corrigido'), 'Escreva o número como está no laudo, como 6,3 ou < 0,5.'); return; }
        T.tela.ocupado(b, true, 'Salvando');
        chamar('exames/corrigir', { resultado_id: ultimo.resultado_id, valor: v, confirmado_de_novo: deNovoM }).then(function (r2) {
          T.tela.ocupado(b, false);
          if (r2.ok) { location.href = 'exames.html' + q; return; }
          if (r2.motivo === 'conferir_de_novo') { deNovoM = true; aviso('m-aviso', 'Este valor está numa faixa que pede atenção. Confira de novo no laudo e toque em "Salvar" outra vez.'); return; }
          aviso('m-aviso', falhaDeRede(r2) ? ERROS.sem_internet : r2.motivo === 'valor_invalido' ? 'Esse número não é possível para este marcador. Confira no laudo.' : 'Não deu para corrigir agora. Tente de novo em alguns minutos.');
        });
      };
      $('m-apagar').onclick = function () {
        confirmar('m-apagar-pergunta', function (b, fechar) {
          if (b.hasAttribute('aria-busy')) return;
          T.tela.ocupado(b, true, 'Apagando');
          chamar('exames/apagar', { resultado_id: ultimo.resultado_id }).then(function (r2) {
            T.tela.ocupado(b, false);
            if (r2.ok) { location.href = 'exames.html' + q; return; }
            fechar(); aviso('m-aviso', falhaDeRede(r2) ? ERROS.sem_internet : 'Não deu para apagar agora. Tente de novo em alguns minutos.');
          });
        });
      };
      estado('conteudo'); acao(null);
    });
  }
})();
