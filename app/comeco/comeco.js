/*
  Toada — as telas do Começo (passos 2 a 14, com o 3b; entrega 1, PR 7; DEC-133 e DEC-179 no toada-sistema).
  O fluxo é o de entrada.md (toada-sistema), sem tirar nem pôr: a ordem, quem vê cada passo e os toques.
  - Tudo fica neste aparelho (localStorage "toada-comeco", pelo app.js) até a conta existir: nada sai daqui antes do
    código (entrada.md, "Nada sai do aparelho antes da conta"). Menos de 14 anos: nada é guardado.
  - Cada tela lê o que já foi respondido e só abre se o que vem antes dela estiver respondido; senão, volta ao primeiro
    passo que falta. O "Voltar" vai ao passo anterior que vale para a pessoa.
  - Mudar uma resposta tira o que deixou de valer (o "Antes do déficit" de quem não perde mais gordura, a gestação de
    quem marcou masculino, a experiência da modalidade desmarcada), como o banco faz (sql/007).
  - O passo 14 é calculado aqui pelo motor.js, sem servidor e sem IA.
*/
(function () {
  'use strict';
  var T = window.Toada, M = window.ToadaMotor;
  var raiz = document.documentElement;
  var tela = raiz.dataset.comeco;
  var VERSAO_CONSENTIMENTO = T.VERSAO_SAUDE;   // a versão do texto do passo 3 (app.js; o completo vem com a revisão jurídica)
  var TRIAGEM = ['dor_peito', 'tontura_desmaio', 'problema_coracao', 'pressao_sem_controle', 'medico_evitar',
    'osso_articulacao', 'outra_cronica', 'remedio_cronico', 'doenca_renal'];

  var c = T.comeco() || {};
  function guardar() { T.guardarComeco(c); }
  function adolescente() { return c.faixa_etaria === '14-17'; }
  function tem(mod) { return (c.modalidades || []).indexOf(mod) !== -1; }

  // ---------- Os passos, na ordem de entrada.md, com quem vê cada um e quando está respondido ----------
  function antesDoDeficitVale() {
    return c.faixa_etaria === '18+' && c.objetivo === 'perder_gordura' && !M.modoCuidado(c) &&
      !((c.saude || {}).gestacao && c.saude.gestacao !== 'nao');
  }
  var PASSOS = [
    { id: 'nascimento', vale: function () { return true; }, feito: function () { return !!c.data_nascimento && (c.faixa_etaria === '18+' || c.faixa_etaria === '14-17'); } },
    { id: 'consentimento', vale: function () { return true; }, feito: function () { return !!c.consentimento_saude; } },
    // O passo 3b (DEC-167): respondido com a caixa marcada (a versão do texto lido) ou com "Agora não".
    { id: 'ia-fora', vale: function () { return true; }, feito: function () { return c.ia_fora === 'agora_nao' || !!(c.ia_fora && c.ia_fora.versao); } },
    { id: 'nome', vale: function () { return true; }, feito: function () { return !!c.nome; } },
    { id: 'objetivo', vale: function () { return true; }, feito: function () { return !!c.objetivo && !(adolescente() && c.objetivo === 'perder_gordura'); } },
    { id: 'modalidades', vale: function () { return true; }, feito: function () { return (c.modalidades || []).length > 0; } },
    { id: 'experiencia', vale: function () { return true; }, feito: function () {
      var e = c.experiencias || {};
      return (c.modalidades || []).every(function (m) {
        return e[m] && e[m].experiencia && (m === 'musculacao' || m === 'caminhada' || e[m].maior_treino_recente);
      });
    } },
    { id: 'onde-treina', vale: function () { return tem('musculacao'); }, feito: function () { return !!c.local_treino; } },
    { id: 'dias', vale: function () { return true; }, feito: function () { return !!c.dias_treino; } },
    { id: 'corpo', vale: function () { return true; }, feito: function () {
      var k = c.corpo || {};
      return !!k.sexo_calculo && !!k.altura_cm && (!!k.peso_kg || k.sem_peso === true);
    } },
    { id: 'rotina', vale: function () { return true; }, feito: function () { return !!c.rotina_trabalho; } },
    { id: 'triagem', vale: function () { return true; }, feito: function () { return !!(c.saude && c.saude.respondida); } },
    { id: 'cuidado', vale: function () { return M.pedeLiberacao(c.saude); }, feito: function () { return !!(c.saude || {}).liberacao_medica; } },
    { id: 'antes-do-deficit', vale: antesDoDeficitVale, feito: function () { return !!c.antes; } },
    { id: 'aviso', vale: function () {
      var a = c.antes || {};
      return antesDoDeficitVale() && [a.diabetes_insulina, a.remedio_emagrecer, a.historico_ta].indexOf('sim') !== -1;
    }, feito: function () { return true; } },
    { id: 'proposta', vale: function () { return !M.modoCuidado(c); }, feito: function () { return false; } },
  ];
  function indice(id) { for (var i = 0; i < PASSOS.length; i++) if (PASSOS[i].id === id) return i; return -1; }

  // O próximo passo que vale para a pessoa; depois do último, o e-mail (passo 15).
  function proximo(id) {
    for (var i = indice(id) + 1; i < PASSOS.length; i++) if (PASSOS[i].vale()) return PASSOS[i].id + '.html';
    // O último passo que valeu fica guardado: é para onde o "Voltar" do e-mail leva.
    c.ultimo_passo = PASSOS[indice(id)] && PASSOS[indice(id)].vale() ? id + '.html' : anterior(id);
    guardar();
    T.marcarFimDoComeco();
    return '../entrar.html';
  }
  function anterior(id) {
    for (var i = indice(id) - 1; i >= 0; i--) if (PASSOS[i].vale()) return PASSOS[i].id + '.html';
    return '../index.html';
  }
  function seguir(id) { location.href = proximo(id); }

  // Só abre o passo se tudo o que vem antes estiver respondido.
  if (tela !== 'menos-de-14') {
    var aqui = indice(tela);
    for (var i = 0; i < aqui; i++) {
      if (PASSOS[i].vale() && !PASSOS[i].feito()) { location.replace(PASSOS[i].id + '.html'); return; }
    }
    if (aqui !== -1 && !PASSOS[aqui].vale()) { location.replace(proximo(tela)); return; }
  }

  // ---------- O que é comum a todas as telas ----------
  document.querySelectorAll('[data-voltar]').forEach(function (a) { a.setAttribute('href', anterior(tela)); });
  // De 14 a 17, o Começo tem 17 passos (o do responsável no fim).
  var barra = document.querySelector('.passo');
  if (barra && adolescente()) {
    var n = Number(barra.dataset.passo);
    barra.querySelector('.passo__numero').textContent = 'Passo ' + n + ' de 17';
    barra.querySelector('.progresso__feito').style.width = Math.round(n / 17 * 100) + '%';
  }
  document.querySelectorAll('[data-so-adolescente]').forEach(function (el) { el.hidden = !adolescente(); });
  document.querySelectorAll('[data-so-adulto]').forEach(function (el) { el.hidden = adolescente(); });

  var form = document.getElementById('form');
  var principal = document.querySelector('.acao-fixa .botao--principal');
  function marcado(name) { var el = document.querySelector('input[name="' + name + '"]:checked'); return el ? el.value : null; }
  function marcar(name, valor) {
    if (valor === null || valor === undefined) return;
    var el = document.querySelector('input[name="' + name + '"][value="' + valor + '"]');
    if (el) el.checked = true;
  }

  // Escolher já avança (entrada.md), mas só com um toque ou com Espaço ou Enter: andar pelas opções com as setas
  // marca sem sair da tela (WCAG 3.2.2). Tocar na opção que já estava marcada também avança (quem voltou para corrigir
  // outra resposta não fica preso aqui).
  function aoEscolher(grupo, feito) {
    var porSeta = false;
    grupo.addEventListener('keydown', function (ev) {
      porSeta = /^Arrow/.test(ev.key);
      if (ev.target.type === 'radio' && ev.key === 'Enter') { ev.preventDefault(); ev.target.checked = true; feito(ev.target); }
    });
    grupo.addEventListener('pointerdown', function () { porSeta = false; });
    // O toque (no rótulo ou na bolinha) e o Espaço chegam como click; a seta, não avança.
    grupo.addEventListener('click', function (ev) {
      if (ev.target.tagName === 'INPUT' && ev.target.type === 'radio' && !porSeta) feito(ev.target);
      porSeta = false;
    });
  }
  var CAMPO = { objetivo: 'objetivo', local_treino: 'local', dias_treino: 'dias', rotina_trabalho: 'rotina' };
  document.querySelectorAll('[data-escolha]').forEach(function (grupo) {
    var chave = grupo.dataset.escolha, name = CAMPO[chave];
    marcar(name, c[chave]);
    aoEscolher(grupo, function (el) {
      var v = el.value;
      c[chave] = chave === 'dias_treino' ? Number(v) : v;
      if (chave === 'objetivo' && v !== 'perder_gordura') { delete c.antes; delete c.ritmo_objetivo; }
      guardar();
      seguir(tela);
    });
  });

  // ---------- Cada tela ----------
  var TELAS = {
    nascimento: function () {
      var campo = document.getElementById('nascimento');
      if (c.data_nascimento) { var p = c.data_nascimento.split('-'); campo.value = p[2] + '/' + p[1] + '/' + p[0]; }
      var conferir = function () { principal.disabled = campo.value.length < 10; };
      campo.addEventListener('input', function () {
        // Só números; as barras entram sozinhas (12/03/1994).
        var d = campo.value.replace(/\D/g, '').slice(0, 8);
        campo.value = d.length > 4 ? d.slice(0, 2) + '/' + d.slice(2, 4) + '/' + d.slice(4) : d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d;
        T.tela.limparErro(campo); conferir();
      });
      conferir();
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(campo.value);
        var data = m && new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])));
        if (!data || data.getUTCDate() !== Number(m[1]) || data.getUTCMonth() !== Number(m[2]) - 1) {
          T.tela.mostrarErro(campo, 'Essa data não existe. Confira o dia e o mês.'); campo.focus(); return;
        }
        var iso = m[3] + '-' + m[2] + '-' + m[1];
        var idade = M.idade(iso);
        if (Number(m[3]) < 1900 || idade < 0) { T.tela.mostrarErro(campo, 'Confira o ano.'); campo.focus(); return; }
        var faixa = M.faixa(iso);
        if (faixa === 'menos_de_14') {
          // Menos de 14: nada fica guardado (entrada.md, passo 2).
          T.esquecerComeco(); location.href = 'menos-de-14.html'; return;
        }
        if (c.faixa_etaria && c.faixa_etaria !== faixa) {
          // Trocou de faixa: o que não vale na faixa nova sai (o objetivo de perder gordura e o "Antes do déficit").
          if (faixa === '14-17' && c.objetivo === 'perder_gordura') delete c.objetivo;
          delete c.antes; delete c.ritmo_objetivo;
          // O texto do passo 3b é outro em cada faixa: a pessoa lê o da faixa nova e responde de novo.
          delete c.ia_fora;
        }
        c.data_nascimento = iso; c.faixa_etaria = faixa;
        guardar(); seguir(tela);
      });
    },

    consentimento: function () {
      var caixa = document.getElementById('concordo');
      caixa.checked = !!c.consentimento_saude;
      var conferir = function () { principal.disabled = !caixa.checked; };
      caixa.addEventListener('change', conferir); conferir();
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!caixa.checked) return;
        c.consentimento_saude = { versao: VERSAO_CONSENTIMENTO };
        guardar(); seguir(tela);
      });
    },

    // O passo 3b (DEC-167): a caixa desmarcada; "Continuar" só com ela marcada; "Agora não" segue sem a Dani e não
    // grava autorização nenhuma. A caixa vai com as outras respostas e sobe com a conta (de 14 a 17, depois de o
    // responsável confirmar), pelo workflow 11.
    'ia-fora': function () {
      var caixa = document.getElementById('autorizo');
      caixa.checked = !!(c.ia_fora && c.ia_fora.versao);
      var conferir = function () { principal.disabled = !caixa.checked; };
      caixa.addEventListener('change', conferir); conferir();
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!caixa.checked) return;
        c.ia_fora = { versao: adolescente() ? T.VERSAO_IA_14 : T.VERSAO_IA };
        guardar(); seguir(tela);
      });
      document.getElementById('agora-nao').addEventListener('click', function () {
        c.ia_fora = 'agora_nao'; guardar(); seguir(tela);
      });
    },

    nome: function () {
      var campo = document.getElementById('nome');
      campo.value = c.nome || '';
      var conferir = function () { principal.disabled = campo.value.trim() === ''; };
      campo.addEventListener('input', function () { T.tela.limparErro(campo); conferir(); }); conferir();
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var nome = campo.value.trim().replace(/\s+/g, ' ');
        if (!nome) return;
        c.nome = nome.slice(0, 60);
        guardar(); seguir(tela);
      });
    },

    objetivo: function () {},

    modalidades: function () {
      var caixas = document.querySelectorAll('input[name="modalidade"]');
      caixas.forEach(function (k) { k.checked = tem(k.value); });
      var conferir = function () { principal.disabled = !document.querySelector('input[name="modalidade"]:checked'); };
      caixas.forEach(function (k) { k.addEventListener('change', conferir); }); conferir();
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var mods = [];
        caixas.forEach(function (k) { if (k.checked) mods.push(k.value); });
        if (!mods.length) return;
        c.modalidades = mods;
        // A experiência e o lugar de treino de quem desmarcou a modalidade saem.
        var e2 = {};
        mods.forEach(function (m) { if ((c.experiencias || {})[m]) e2[m] = c.experiencias[m]; });
        c.experiencias = e2;
        if (mods.indexOf('musculacao') === -1) delete c.local_treino;
        guardar(); seguir(tela);
      });
    },

    experiencia: function () {
      var exp = c.experiencias = c.experiencias || {};
      var grupos = [];
      document.querySelectorAll('[data-modalidade]').forEach(function (g) {
        if (!tem(g.dataset.modalidade)) { g.remove(); return; }
        g.hidden = false; grupos.push(g);
      });
      (c.modalidades || []).forEach(function (m) {
        var e = exp[m] || {};
        marcar('exp-' + m, e.experiencia);
        marcar('maior-' + m, e.maior_treino_recente);
      });
      // Avança quando todas as perguntas que aparecem estão respondidas (entrada.md: "escolher tudo avança").
      var bloco = document.querySelector('[data-escolha-tudo]');
      bloco.addEventListener('change', function (ev) {
        var nome = ev.target.name, v = ev.target.value;
        var mod = nome.replace(/^(exp|maior)-/, '');
        exp[mod] = exp[mod] || {};
        if (nome.indexOf('exp-') === 0) exp[mod].experiencia = v; else exp[mod].maior_treino_recente = v;
        guardar();
      });
      aoEscolher(bloco, function () {
        if (grupos.every(function (g) { return g.querySelector('input:checked'); })) seguir(tela);
      });
    },

    'onde-treina': function () {},
    dias: function () {},

    corpo: function () {
      var k = c.corpo || {};
      var altura = document.getElementById('altura'), peso = document.getElementById('peso');
      var semPeso = document.getElementById('sem-peso');
      marcar('sexo', k.sexo_calculo);
      if (k.altura_cm) altura.value = String(k.altura_cm).replace('.', ',');
      if (k.peso_kg) peso.value = String(k.peso_kg).replace('.', ',');
      var conferir = function () {
        var base = !!marcado('sexo') && altura.value.trim() !== '';
        principal.disabled = !(base && peso.value.trim() !== '');
        semPeso.disabled = !base;
      };
      [altura, peso].forEach(function (x) { x.addEventListener('input', function () { T.tela.limparErro(x); conferir(); }); });
      document.querySelectorAll('input[name="sexo"]').forEach(function (r) { r.addEventListener('change', conferir); });
      conferir();
      var numero = function (x) { var v = Number(x.value.trim().replace(',', '.')); return isFinite(v) ? v : NaN; };
      function salvar(comPeso) {
        var a = numero(altura);
        if (!(a >= 100 && a <= 250)) { T.tela.mostrarErro(altura, 'Confira a altura: escreva em centímetros, como 168.'); altura.focus(); return; }
        var p = comPeso ? numero(peso) : null;
        if (comPeso && !(p >= 25 && p <= 350)) { T.tela.mostrarErro(peso, 'Confira o peso: escreva em quilos, como 70,5.'); peso.focus(); return; }
        var sexo = marcado('sexo');
        c.corpo = { sexo_calculo: sexo, altura_cm: Math.round(a * 10) / 10, peso_kg: p === null ? null : Math.round(p * 10) / 10, sem_peso: p === null };
        // A gestação só existe com feminino ou "prefiro não dizer" (o banco faz o mesmo).
        if (sexo === 'masculino' && c.saude && c.saude.gestacao && c.saude.gestacao !== 'nao') {
          c.saude.gestacao = 'nao';
          if (!M.pedeLiberacao(c.saude)) delete c.saude.liberacao_medica;
        }
        guardar(); seguir(tela);
      }
      form.addEventListener('submit', function (e) { e.preventDefault(); salvar(true); });
      semPeso.addEventListener('click', function () { salvar(false); });
    },

    rotina: function () {},

    triagem: function () {
      var s = c.saude || {};
      var itemGestacao = document.querySelector('[data-gestacao]');
      var caixaGestacao = itemGestacao.querySelector('input');
      var fase = document.getElementById('qual-fase');
      itemGestacao.hidden = (c.corpo || {}).sexo_calculo === 'masculino';
      TRIAGEM.forEach(function (k) { var x = document.querySelector('input[value="' + k + '"]'); x.checked = s[k] === true; });
      caixaGestacao.checked = !itemGestacao.hidden && !!s.gestacao && s.gestacao !== 'nao';
      if (caixaGestacao.checked) marcar('fase', s.gestacao);
      var rotulo = principal;
      var conferir = function () {
        var algum = !!form.querySelector('input[name="triagem"]:checked');
        rotulo.textContent = algum ? 'Continuar' : 'Nenhuma destas';
        fase.hidden = !caixaGestacao.checked;
        principal.disabled = caixaGestacao.checked && !marcado('fase');
      };
      form.addEventListener('change', conferir); conferir();
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (principal.disabled) return;
        var novo = { respondida: true };
        TRIAGEM.forEach(function (k) { novo[k] = document.querySelector('input[value="' + k + '"]').checked; });
        novo.gestacao = caixaGestacao.checked ? marcado('fase') : 'nao';
        // A liberação continua só se ainda pede liberação e a resposta é a mesma de antes.
        if (M.pedeLiberacao(novo) && M.pedeLiberacao(s) && s.liberacao_medica) novo.liberacao_medica = s.liberacao_medica;
        c.saude = novo;
        if (!antesDoDeficitVale()) delete c.antes;
        guardar(); seguir(tela);
      });
    },

    cuidado: function () {
      var s = c.saude || {};
      var triagem = TRIAGEM.slice(0, 8).some(function (k) { return s[k] === true; });
      var gest = s.gestacao && s.gestacao !== 'nao';
      document.getElementById('aviso-triagem').hidden = !triagem;
      document.getElementById('aviso-gestacao').hidden = !gest;
      var ainda = document.getElementById('ainda-nao');
      if (gest && !triagem) {
        document.getElementById('pergunta').textContent = 'Você já tem a liberação de quem acompanha a sua gestação para treinar?';
        ainda.textContent = 'Entendi';   // voz.md, 7.6
      }
      document.getElementById('tenho').addEventListener('click', function () {
        c.saude.liberacao_medica = 'tem'; guardar(); seguir(tela);
      });
      ainda.addEventListener('click', function () {
        // "Ainda não": o modo cuidado. Sem proposta: segue para o e-mail, e o Início abre só com os registros.
        c.saude.liberacao_medica = 'ainda_nao'; delete c.antes; guardar(); seguir(tela);
      });
    },

    'antes-do-deficit': function () {
      var NOMES = ['diabetes_insulina', 'remedio_emagrecer', 'historico_ta'];
      var a = c.antes || {};
      NOMES.forEach(function (k) { marcar(k, a[k]); });
      var conferir = function () {
        principal.textContent = NOMES.some(function (k) { return marcado(k); }) ? 'Continuar' : 'Nenhuma destas';
      };
      form.addEventListener('change', conferir); conferir();
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        // "Nenhuma destas": a pergunta sem resposta vale como "não" (entrada.md, passo 13).
        c.antes = {};
        NOMES.forEach(function (k) { c.antes[k] = marcado(k) || 'nao'; });
        guardar(); seguir(tela);
      });
    },

    aviso: function () {
      var a = c.antes || {};
      document.getElementById('aviso-insulina').hidden = a.diabetes_insulina !== 'sim';
      document.getElementById('aviso-remedio').hidden = a.remedio_emagrecer !== 'sim';
      document.getElementById('aviso-ta').hidden = a.historico_ta !== 'sim';
      document.getElementById('seguir').setAttribute('href', proximo(tela));
    },

    proposta: function () {
      var m = M.metas(c), r = m.restricoes;
      var fmt = function (n, casas) { return n.toLocaleString('pt-BR', { minimumFractionDigits: casas || 0, maximumFractionDigits: casas || 0 }); };
      document.getElementById('fala').textContent = 'Montei esta semana pelo que você contou, ' + c.nome + '. ' +
        (r.adolescente ? 'Nessa idade, o foco é força, movimento e energia para o dia.' : 'Dá para mudar qualquer número.');
      if (m.gasto) {
        document.getElementById('bloco-gasto').hidden = false;
        document.getElementById('gasto').textContent = '~' + fmt(m.gasto);
      }
      var esperando = !(c.corpo || {}).peso_kg;
      function meta(id, valor, casas, mostrarSemPeso) {
        var el = document.getElementById('meta-' + id);
        if (valor !== null && valor !== undefined) {
          el.hidden = false; el.querySelector('[data-valor]').textContent = fmt(valor, casas);
        } else if (esperando && mostrarSemPeso) {
          el.hidden = false; el.querySelector('.meta__valor').textContent = 'Esperando o seu peso';
        }
      }
      meta('calorias', m.calorias, 0, !r.sem_calorias_a_vista);
      meta('proteina', m.proteina, 0, !r.sem_meta_proteina_agua);
      meta('agua', m.agua, 1, false);
      meta('refeicoes', m.refeicoes, 0, false);
      var caixa = document.getElementById('textos-metas');
      m.textos.forEach(function (t) { var p = document.createElement('p'); p.className = 'texto-2'; p.textContent = t; caixa.appendChild(p); });

      var ICONE = { musculacao: 'barbell', corrida: 'person-simple-run', caminhada: 'person-simple-run', bike: 'bicycle' };
      var lista = document.getElementById('treinos');
      M.semana(c).forEach(function (s) {
        var linha = document.createElement('div'); linha.className = 'linha';
        var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'icone'); svg.setAttribute('aria-hidden', 'true');
        var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
        use.setAttribute('href', '../../assets/icones/phosphor.svg#i-' + ICONE[s.tipo]);
        svg.appendChild(use); linha.appendChild(svg);
        var texto = document.createElement('span'); texto.className = 'linha__texto';
        var t1 = document.createElement('span'); t1.className = 'linha__titulo'; t1.textContent = s.titulo;
        var t2 = document.createElement('span'); t2.className = 'linha__sub'; t2.textContent = s.sub;
        texto.appendChild(t1); texto.appendChild(t2); linha.appendChild(texto); lista.appendChild(linha);
      });

      // O ritmo da perda vai com as respostas (o padrão "devagar"), só quando há déficit de verdade.
      if (c.objetivo === 'perder_gordura' && !r.sem_deficit) c.ritmo_objetivo = 'devagar'; else delete c.ritmo_objetivo;
      guardar();

      var mudar = document.getElementById('mudar'), bloco = document.getElementById('bloco-mudar');
      mudar.addEventListener('click', function () {
        bloco.hidden = !bloco.hidden;
        mudar.setAttribute('aria-expanded', String(!bloco.hidden));
        if (!bloco.hidden) bloco.scrollIntoView({ block: 'start' });
      });
      document.getElementById('seguir').addEventListener('click', function () { T.marcarFimDoComeco(); });
    },
  };
  if (TELAS[tela]) TELAS[tela]();
})();
