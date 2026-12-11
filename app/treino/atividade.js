/*
  Corrida de hoje (T5) e Registrar atividade (T6), as telas reais da entrega 3 (PR E3-2; DEC-250 e DEC-251 no
  toada-sistema). Falam com o workflow 42 (POST /cardio/hoje, /atividade e /atividade/apagar), sempre com a sessão.
  - Quem decide o plano é o servidor (toada.cardio_semana): a sessão, a zona pela fala, o limite 9 e o preparo do dia.
    De 14 a 17, nada de caloria nem de sal: não chegam, e a tela não tem o lugar deles.
  - T5 não grava o percurso: a pessoa usa o relógio ou o celular e registra aqui depois.
  - T6 manda o que a pessoa escreveu com um id_local; sem internet, entra na fila do aparelho com o mesmo id_local, para
    o servidor nunca gravar duas vezes. O "Desfazer" (T5, 10 s) apaga o que subiu, ou tira da fila o que não subiu.
  - Com a conta à espera do responsável, nada se grava, nem no aparelho.
  - De uma tela para a outra, só passam o id do registro e a modalidade, no sessionStorage (para o recado).
  - Nada do que vem do servidor vai para o HTML como código: só textContent.
*/
(function () {
  var T = window.Toada;
  var tela = document.documentElement.dataset.tela;
  var $ = function (id) { return document.getElementById(id); };
  var HOJE = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  document.documentElement.dataset.hoje = HOJE;

  if (!T.sessao()) { T.sessaoAcabou(); return; }

  // O "voltar" de T5 vai para Você até Treino (T) existir: a entrega 2 troca para index.html quando criar T.
  if (tela === 'T6') {
    var veio = new URLSearchParams(location.search).get('modalidade');
    $('voltar').href = 'corrida.html' + (['corrida', 'caminhada', 'bike'].indexOf(veio) >= 0 ? '?modalidade=' + veio : '');
    $('voltar-nome').textContent = 'Corrida de hoje';
  }

  var fmt = function (n, casas) { return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: casas || 0 }).format(Number(n)); };
  function el(tag, classe, texto) { var e = document.createElement(tag); if (classe) e.className = classe; if (texto !== undefined) e.textContent = texto; return e; }
  function num(texto) { var s = el('span', 'num', texto); return s; }

  var ERROS = {
    erro: 'Não deu para carregar agora. Tente de novo em alguns minutos.',
    sem_internet: 'Sem internet agora. Confira a conexão e tente de novo.',
  };
  var VAZIOS = {
    sem_consentimento: ['Sem a permissão dos dados de saúde', 'Sem ela, o Toada não guarda os seus treinos. Dá para dar a permissão de novo em Privacidade e dados.', true],
    aguardando: ['Falta o seu responsável', 'A corrida, a caminhada e a bike abrem quando o seu responsável confirmar o vínculo. Até lá, nada fica guardado, nem neste aparelho.'],
    sem_cardio: ['Sem corrida, caminhada nem bike no plano', 'O seu plano é só de musculação. Dá para registrar uma corrida, uma caminhada ou um pedal mesmo assim.'],
    bloqueado: ['O treino está parado', 'Por causa do que você contou, o treino fica parado até um médico liberar. A Dani explica em Hoje.'],
  };
  function estado(qual, texto) {
    ['carregando', 'falhou', 'vazio', 'conteudo'].forEach(function (id) { $(id).hidden = id !== qual; });
    if (qual === 'falhou') $('falhou').querySelector('[data-texto]').textContent = texto || ERROS.erro;
    $('acao').hidden = qual === 'carregando' || qual === 'vazio';
  }
  function vazio(motivo) {
    var v = VAZIOS[motivo];
    $('vazio-titulo').textContent = v[0]; $('vazio-texto').textContent = v[1];
    $('vazio-privacidade').hidden = !v[2];
    estado('vazio');
    // Sem cardio no plano, registrar continua aberto.
    if (motivo === 'sem_cardio') { $('acao').hidden = false; $('registrar').hidden = false; $('tentar').hidden = true; }
  }
  var aguardando = function () { return (T.sessao() || {}).estado === 'aguardando_responsavel'; };
  function recusa(r) {
    if (r.motivo === 'sem_conta' && aguardando()) { vazio('aguardando'); return true; }
    if (r.motivo === 'sem_consentimento') { vazio(r.motivo); return true; }
    return false;
  }
  var falhaDeRede = function (r) { return r.motivo === 'sem_internet' || r.status === 0; };

  var NOMES = { corrida: 'Corrida', caminhada: 'Caminhada', bike: 'Bike', outra: 'Atividade' };
  var FEITO = 'toada-atividade-feita';

  // ---------- T5: Corrida de hoje ----------
  function telaHoje() {
    if (aguardando()) { vazio('aguardando'); return; }
    var ZONAS = {
      leve: ['Dá para conversar em frases inteiras', 'Esforço 3 a 4 de 10'],
      moderada: ['Dá para falar só frases curtas', 'Esforço 5 a 6 de 10'],
    };
    var modalidade = new URLSearchParams(location.search).get('modalidade');
    if (['corrida', 'caminhada', 'bike'].indexOf(modalidade) < 0) modalidade = null;

    function mostrar(r) {
      if (r.bloqueado) { vazio('bloqueado'); return; }
      // A modalidade pedida não está no plano (a caminhada registrada num plano de corrida): mostra a do plano.
      if (r.sem_cardio && modalidade) { modalidade = null; carregar(); return; }
      if (r.sem_cardio) { vazio('sem_cardio'); return; }
      $('titulo').textContent = NOMES[r.modalidade] === 'Corrida' ? 'Corrida de hoje' : NOMES[r.modalidade] + ' de hoje';
      document.title = $('titulo').textContent + ' · Toada';
      var s = r.sessao, sem = r.semana || {};
      var oque = $('oque'); oque.textContent = '';
      if (!s) {
        oque.textContent = 'As sessões desta semana estão feitas.';
        $('oque-detalhe').textContent = 'A próxima semana começa na segunda.';
        $('zona-fala').closest('.lista').hidden = true;
        $('bloco-preparo').hidden = true;
      } else {
        oque.appendChild(document.createTextNode(s.titulo));
        if (r.minutos_estimados && !s.alvo_min) {
          oque.appendChild(document.createTextNode(', cerca de '));
          oque.appendChild(num(fmt(r.minutos_estimados)));
          oque.appendChild(document.createTextNode(' min'));
        }
        oque.appendChild(document.createTextNode('.'));
        $('oque-detalhe').textContent = s.detalhe || '';
        var z = ZONAS[s.zona] || ZONAS.leve;
        $('zona-fala').textContent = z[0]; $('zona-esforco').textContent = z[1];
        $('zona-fala').closest('.lista').hidden = false;
        var ul = $('preparo'); ul.textContent = '';
        (r.preparo || []).forEach(function (p) { ul.appendChild(el('li', null, p.texto)); });
        // O clima, ou o convite para dizer a cidade, abre o passo da cidade (DEC-252): lá ela diz, muda ou apaga.
        var cid = (r.preparo || []).filter(function (p) { return p.chave === 'cidade' || p.chave === 'clima'; })[0];
        $('cidade-link').hidden = !cid;
        if (cid) $('cidade-link').textContent = cid.chave === 'cidade' ? 'Dizer a cidade' : 'Mudar a cidade';
        $('bloco-preparo').hidden = !(r.preparo || []).length;
      }
      if (sem.total) {
        $('semana').textContent = 'Semana ' + fmt(sem.semana) + ' do plano' + (sem.semana_leve ? ', a mais leve' : '') + ': ' +
          fmt(Math.min(sem.feitas, sem.total)) + ' de ' + fmt(sem.total) + ' feitas.';
      }
      $('cuidado').hidden = !r.modo_cuidado;
      $('registrar').href = 'registrar.html' + (r.modalidade ? '?modalidade=' + r.modalidade : '');
      $('registrar').hidden = false; $('tentar').hidden = true;
      estado('conteudo');
    }
    function carregar() {
      estado('carregando');
      T.chamar('cardio/hoje', modalidade ? { modalidade: modalidade } : {}).then(function (r) {
        if (r.ok) { mostrar(r); return; }
        if (recusa(r)) return;
        estado('falhou', falhaDeRede(r) ? ERROS.sem_internet : ERROS.erro);
        $('registrar').hidden = true; $('tentar').hidden = false;
      });
    }
    $('tentar').addEventListener('click', carregar);

    // O recado do que acabou de ser registrado em T6: "Corrida registrada. Desfazer" (10 s).
    var feito = null;
    try { feito = JSON.parse(sessionStorage.getItem(FEITO) || 'null'); } catch (e) { feito = null; }
    sessionStorage.removeItem(FEITO);
    if (feito && feito.id) {
      var rec = $('recado'), b = $('desfazer');
      var nome = NOMES[feito.modalidade] || NOMES.outra;
      rec.querySelector('[data-texto]').textContent = feito.fila
        ? nome + ' guardada aqui. Sobe quando a internet voltar.'
        : nome + ' registrada.';
      rec.hidden = false;
      var relogio = setTimeout(function () { rec.hidden = true; }, 10000);
      function fim(ok) {
        clearTimeout(relogio);
        rec.querySelector('[data-texto]').textContent = ok ? 'Registro desfeito.' : 'Não deu para desfazer agora. Tente de novo.';
        b.hidden = ok; b.disabled = false;
        if (ok) carregar();
        relogio = setTimeout(function () { rec.hidden = true; }, ok ? 4000 : 10000);
      }
      function apagar(id) { T.chamar('atividade/apagar', { id: id }).then(function (r) { fim(!!r.ok); }); }
      b.onclick = function () {
        b.disabled = true; clearTimeout(relogio);
        if (!feito.fila) { apagar(feito.id); return; }
        // Ainda na fila: sai dela. Se já subiu, o mesmo id_local devolve o registro do servidor, e ele é apagado.
        if (T.fila.tirar(feito.id)) { fim(true); return; }
        T.chamar('atividade', { id_local: feito.id }).then(function (r) {
          if (r.ok && r.atividade && r.atividade.id) apagar(r.atividade.id); else fim(false);
        });
      };
    }
    carregar();
  }

  // ---------- T6: Registrar atividade ----------
  function telaRegistrar() {
    if (aguardando()) { vazio('aguardando'); return; }
    var form = $('conteudo');
    // A escala do esforço: 1 a 10.
    var esc = $('esforco');
    for (var i = 1; i <= 10; i++) {
      var l = el('label', 'opcao'), inp = el('input');
      inp.type = 'radio'; inp.name = 'esforco'; inp.value = String(i);
      l.appendChild(inp); l.appendChild(document.createTextNode(' ' + i));
      esc.appendChild(l);
    }
    var pedida = new URLSearchParams(location.search).get('modalidade');
    if (['corrida', 'caminhada', 'bike', 'outra'].indexOf(pedida) >= 0) form.querySelector('input[name=modalidade][value=' + pedida + ']').checked = true;

    var MOTIVOS = {
      falta_distancia: ['dist', 'Escreva a distância.'],
      distancia_invalida: ['dist', 'Confira a distância: de 0,01 a 400 km.'],
      duracao_invalida: ['tempo', 'Confira o tempo: de 1 a 1.440 min.'],
      ritmo_impossivel: ['dist', 'A distância e o tempo não batem. Confira os dois.'],
      numero_invalido: null,
      limite_dia: null,
    };
    var TEXTOS = {
      numero_invalido: 'Confira a subida e a frequência cardíaca.',
      limite_dia: 'Já são 30 registros hoje. Amanhã dá para registrar de novo.',
      esforco_invalido: 'Escolha o esforço de 1 a 10.',
      erro: 'Não deu para salvar agora. Tente de novo.',
      sem_internet: 'Sem internet agora. Confira a conexão e tente de novo.',
    };
    // O ponto e a vírgula valem como a casa decimal ("5.5" e "5,5" são 5,5 km); número com mais de um separador é inválido.
    var numero = function (v) { v = String(v || '').trim().replace(',', '.'); return v === '' ? null : /^\d+(\.\d+)?$/.test(v) ? Number(v) : NaN; };
    function aviso(texto) { var a = $('salvar-erro'); a.querySelector('[data-texto]').textContent = texto || ''; a.hidden = !texto; }
    ['dist', 'tempo', 'subida', 'fc'].forEach(function (id) { $(id).addEventListener('input', function () { T.tela.limparErro($(id)); aviso(''); }); });

    var id = null;   // um id_local só para todas as tentativas do mesmo registro
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      aviso('');
      var mod = form.querySelector('input[name=modalidade]:checked').value;
      var dist = numero($('dist').value), tempo = numero($('tempo').value), sub = numero($('subida').value), fc = numero($('fc').value);
      var esf = form.querySelector('input[name=esforco]:checked');
      var erro = false;
      if (tempo === null || isNaN(tempo) || tempo < 1 || tempo > 1440) { T.tela.mostrarErro($('tempo'), 'Escreva o tempo em minutos.'); erro = true; }
      if (dist !== null && (isNaN(dist) || dist <= 0 || dist > 400)) { T.tela.mostrarErro($('dist'), MOTIVOS.distancia_invalida[1]); erro = true; }
      if (dist === null && (mod === 'corrida' || mod === 'caminhada')) { T.tela.mostrarErro($('dist'), MOTIVOS.falta_distancia[1]); erro = true; }
      if (sub !== null && (isNaN(sub) || sub < 0 || sub > 10000)) { $('subida').closest('details').open = true; T.tela.mostrarErro($('subida'), 'De 0 a 10.000 m.'); erro = true; }
      if (fc !== null && (isNaN(fc) || fc < 30 || fc > 240)) { $('subida').closest('details').open = true; T.tela.mostrarErro($('fc'), 'De 30 a 240 bpm.'); erro = true; }
      if (erro) { (form.querySelector('[aria-invalid=true]') || $('tempo')).focus(); return; }

      id = id || T.novoId();
      var corpo = { id_local: id, modalidade: mod, duracao_min: tempo };
      if (dist !== null) corpo.distancia_km = dist;
      // Bike sem distância: a ergométrica (o servidor pede a distância na rua, na estrada e na trilha).
      if (mod === 'bike' && dist === null) corpo.tipo = 'ergometrica';
      if (esf) corpo.esforco = Number(esf.value);
      if (sub !== null) corpo.subida_m = Math.round(sub);
      if (fc !== null) corpo.fc_media = Math.round(fc);
      var botao = $('salvar');
      T.tela.ocupado(botao, true, 'Salvando');
      T.chamar('atividade', corpo).then(function (r) {
        T.tela.ocupado(botao, false);
        if (r.ok && r.atividade) {
          sessionStorage.setItem(FEITO, JSON.stringify({ id: r.atividade.id, modalidade: mod }));
          location.replace('corrida.html' + (mod !== 'outra' ? '?modalidade=' + mod : ''));
          return;
        }
        if (recusa(r)) return;
        if (falhaDeRede(r) && r.status !== 401) {
          // Sem internet: a hora de agora vai junto, para o registro subir depois com o dia certo.
          corpo.iniciada_em = new Date(Date.now() - tempo * 60000).toISOString();
          if (T.fila.adicionar('atividade', corpo, id) >= 0) {
            sessionStorage.setItem(FEITO, JSON.stringify({ id: id, modalidade: mod, fila: true }));
            location.replace('corrida.html' + (mod !== 'outra' ? '?modalidade=' + mod : ''));
            return;
          }
        }
        var m = MOTIVOS[r.motivo];
        if (m) { T.tela.mostrarErro($(m[0]), m[1]); $(m[0]).focus(); return; }
        aviso(TEXTOS[r.motivo] || TEXTOS.erro);
      });
    });
    estado('conteudo');
  }

  if (tela === 'T5') telaHoje();
  else if (tela === 'T6') telaRegistrar();
})();
