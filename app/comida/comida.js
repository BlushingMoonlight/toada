/*
  Comida (C), Registrar refeição (C2) com Confira a refeição (C3), Refeição (C6), Água e sal (C7) e Preferências de
  comida (V4), as telas reais (PR 22; DEC-182 no toada-sistema). Trocam a Comida provisória da DEC-177.
  Falam com o workflow 30 (POST /comida, /comida/buscar, /comida/recentes, /refeicao, /refeicao/ver, /refeicao/mudar,
  /refeicao/apagar, /comida/preferencias e /comida/preferencias/salvar) e o 33 (POST /agua, /agua/dia, /agua/mudar e
  /agua/apagar), sempre com a sessão.
  - Quem decide o que aparece é o servidor: de 14 a 17, na gestação e com transtorno alimentar, as calorias, o
    carboidrato e a gordura não chegam, e a tela não mostra o lugar deles. Em C6, enquanto a pessoa não muda nada, o
    total, a faixa e a confiança são os do servidor (refeicao.total, pela confiança de cada item); quando ela muda uma
    porção, troca, tira ou acrescenta um item (e em C3), a tela faz a conta aproximada no aparelho, com a mesma
    regra, e ao salvar o servidor calcula de novo, pela base.
  - O "Desfazer" do apagar (C6) diz, pelo nome, o item que não volta porque o alimento saiu da base (desfazer.descartados).
  - A foto da refeição (C2 "Tirar foto" → C3; DEC-190 no toada-sistema) fala com o workflow 31 (POST /refeicao/foto). C2
    abre na foto só quando o servidor diz pode_foto (ou falta só o consentimento das fotos: o pedido fica logo acima do
    botão, e o botão é a autorização, DEC-072); senão, em "Buscar alimento". A foto é reduzida no aparelho (até 1024 px,
    JPEG) e vai só nesse pedido: nunca fica guardada no aparelho nem na fila, e sem internet ela não sai. O que voltar
    abre C3 com a confiança baixa (pela foto), para a pessoa conferir e corrigir; "não é comida", "não reconheci" e a
    falha voltam para a busca. O "Escrever" e o "Fotografar a tabela" seguem escondidos. As ideias (C9) não estão aqui.
  - Nutrientes da semana (C10, DEC-185 no toada-sistema) fala com o workflow 36 (POST /comida/nutrientes): os grupos
    dos últimos 7 dias, sem miligramas; de 14 a 17, só em palavras, sem número.
  - O código de barras (C4, PR 21b; DEC-184 no toada-sistema) fala com o workflow 32 (POST /produto). A câmera lê
    pelo leitor do próprio site (assets/leitor/), e a imagem nunca sai do aparelho: só o número do código vai ao
    servidor. Sem câmera, digitar o código; sem o produto, buscar pelo nome. O produto do Open Food Facts mostra o
    crédito (ODbL).
  - Sem internet, só entra na fila do aparelho o que já estava na tela (a busca e as recentes já carregadas), com o
    id_local, para o servidor nunca gravar duas vezes (Q-234). Mudar e apagar não entram na fila.
  - De 14 a 17, com a conta à espera do responsável, nada se grava, nem no aparelho (Q-235): a tela explica.
  - Nada da comida fica guardado no aparelho além da fila: C2 e C3 são a mesma página, e de uma tela para a outra só
    passa o número da refeição (que não diz o que foi comido).
  - Nada do que vem do servidor vai para o HTML como código: só textContent.
*/
(function () {
  var T = window.Toada;
  var tela = document.documentElement.dataset.tela;
  var $ = function (id) { return document.getElementById(id); };
  // Os ícones, a partir da pasta deste script (app/comida/), para as telas de app/comida/ e de app/voce/.
  var ICONES = new URL('../../assets/icones/phosphor.svg', document.currentScript.src).href;
  var hojeIso = function () { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()); };
  var HOJE = hojeIso();
  document.documentElement.dataset.hoje = HOJE;
  if ($('hoje')) $('hoje').setAttribute('data-data', HOJE);

  if (!T.sessao()) { T.sessaoAcabou(); return; }

  // ---------- Números, datas e textos (voz.md, "Números, datas e unidades") ----------
  var fmt = function (min, max) { return function (n) { return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max }).format(Number(n)); }; };
  var inteiro = function (n) { return fmt(0, 0)(Math.round(Number(n))); };
  var tem = function (v) { return v !== null && v !== undefined && v !== '' && !isNaN(Number(v)); };
  // Água: até 999 em ml; depois, litros com uma casa.
  var agua = function (ml) { return Number(ml) < 1000 ? inteiro(ml) + ' ml' : fmt(1, 1)(Number(ml) / 1000) + ' L'; };
  var hora = function (iso) {
    var p = new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', minute: '2-digit', hour12: false, timeZone: 'America/Sao_Paulo' }).formatToParts(new Date(iso));
    var h = Number((p.find(function (x) { return x.type === 'hour'; }) || {}).value), m = (p.find(function (x) { return x.type === 'minute'; }) || {}).value;
    return (h === 24 ? 0 : h) + 'h' + (m === '00' ? '' : m);
  };
  // O dia por extenso, como o toada.js (DEC-048): "Quinta, 19 de novembro"; de outro ano, com o ano.
  function textoDoDia(iso) {
    var d = new Date(iso + 'T12:00:00');
    var dia = new Intl.DateTimeFormat('pt-BR', { weekday: 'long' }).format(d).replace('-feira', '');
    var resto = new Intl.DateTimeFormat('pt-BR', iso.slice(0, 4) !== HOJE.slice(0, 4) ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long' }).format(d);
    return dia.charAt(0).toUpperCase() + dia.slice(1) + ', ' + resto;
  }
  function spanDia(iso) { var s = document.createElement('span'); s.setAttribute('data-data', iso); s.textContent = textoDoDia(iso); return s; }
  var somaDias = function (iso, n) { var d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  // O dia pedido no endereço (só a data, que não é dado de saúde): nunca o futuro, nem mais de 400 dias para trás.
  function diaPedido() {
    var d = new URLSearchParams(location.search).get('dia') || '';
    return /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= HOJE && d >= somaDias(HOJE, -400) ? d : HOJE;
  }
  var DIA = diaPedido();
  var comDia = function (pagina) { return pagina + (DIA === HOJE ? '' : '?dia=' + DIA); };
  // Registrar vale até 30 dias para trás (o servidor corta em 30 dias com a hora exata; o dia 30 já cairia fora).
  var podeRegistrarNoDia = DIA > somaDias(HOJE, -30);
  // O "Desfazer" do apagar grava de novo com a hora original: só vale dentro do prazo do servidor (com 1 hora de folga).
  var dentroDoPrazo = function (iso) { var t = Date.parse(iso); return isFinite(t) && t > Date.now() - (30 * 24 - 1) * 3600 * 1000; };

  var TIPOS = {
    cafe: ['Café da manhã', 'i-sun', '08:00'], almoco: ['Almoço', 'i-fork-knife', '12:30'], lanche: ['Lanche', 'i-fork-knife', '16:00'],
    jantar: ['Jantar', 'i-moon', '20:00'], outra: ['Outra refeição', 'i-fork-knife', '12:00'],
  };
  var nomeTipo = function (t) { return (TIPOS[t] || TIPOS.outra)[0]; };
  // "Almoço registrado.", "Outra refeição registrada."
  var feito = function (t, verbo) { return nomeTipo(t) + ' ' + verbo + (TIPOS[t] ? (t === 'outra' ? 'a' : 'o') : 'a') + '.'; };
  // A refeição pela hora de Brasília, com os mesmos cortes do servidor (toada.tipo_pela_hora): só a sugestão.
  function tipoPelaHora() {
    var h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' }).format(new Date())) % 24;
    return h >= 4 && h < 10 ? 'cafe' : h < 15 && h >= 10 ? 'almoco' : h >= 15 && h < 18 ? 'lanche' : h >= 18 && h < 23 ? 'jantar' : 'outra';
  }
  // Quando: hoje é agora; outro dia, a hora típica da refeição (no fuso de Brasília).
  var quando = function (tipo) { return DIA === HOJE ? new Date().toISOString() : DIA + 'T' + (TIPOS[tipo] || TIPOS.outra)[2] + ':00-03:00'; };

  // A medida no plural ("2 colheres de sopa"), da lista de medidas caseiras do IBGE.
  function plural(medida) {
    var corte = medida.search(/ de | \(/), cabeca = corte < 0 ? medida : medida.slice(0, corte), resto = corte < 0 ? '' : medida.slice(corte);
    return cabeca.split(' ').map(function (p) { return /r$/.test(p) ? p + 'es' : /[aeiouéíóú]$/.test(p) ? p + 's' : p; }).join(' ') + resto;
  }
  var quantia = function (q) { return fmt(0, 2)(q); };
  function porcaoTexto(q, medida) {
    if (medida === 'g' || medida === 'ml') return quantia(q) + ' ' + medida;
    return quantia(q) + ' ' + (Number(q) >= 2 ? plural(medida) : medida);
  }
  // O nome curto do alimento ("Arroz, integral, cozido" → "arroz"), para o resumo da refeição.
  var nomeCurto = function (n) { var c = String(n || '').split(',')[0].trim(); return c.charAt(0).toLowerCase() + c.slice(1); };
  function juntar(lista) { return lista.length < 2 ? lista.join('') : lista.slice(0, -1).join(', ') + ' e ' + lista[lista.length - 1]; }

  function icone(nome, classe) {
    var NS = 'http://www.w3.org/2000/svg';
    var s = document.createElementNS(NS, 'svg'); s.setAttribute('class', 'icone' + (classe ? ' ' + classe : '')); s.setAttribute('aria-hidden', 'true');
    var u = document.createElementNS(NS, 'use'); u.setAttribute('href', ICONES + '#' + nome);
    s.appendChild(u); return s;
  }
  function el(tag, classe, texto) { var e = document.createElement(tag); if (classe) e.className = classe; if (texto !== undefined) e.textContent = texto; return e; }
  // "1.260 de 1.517 kcal", com o número feito marcado.
  function valorComMeta(feito, meta, un) {
    var v = el('span', 'meta__valor'); v.appendChild(el('span', 'num', feito));
    v.appendChild(document.createTextNode((meta !== null ? ' de ' + meta : '') + (un ? ' ' + un : ''))); return v;
  }
  // Uma meta com a barra: o nome, o número feito, a meta e, quando abre o PQ, o "i".
  function linhaMeta(nome, feito, meta, un, pct, href) {
    var m = el(href ? 'a' : 'div', 'meta');
    if (href) { m.href = href; m.setAttribute('aria-label', nome + '. Por que este número'); }
    var l = el('span', 'meta__linha'); l.appendChild(el('span', 'meta__nome', nome));
    var v = valorComMeta(feito, meta, un); if (href) v.appendChild(icone('i-info', 'icone--pequeno'));
    l.appendChild(v); m.appendChild(l);
    if (pct !== null) {
      var p = el('span', 'progresso'); p.setAttribute('role', 'img'); p.setAttribute('aria-label', Math.round(pct) + '% da meta');
      var f = el('span', 'progresso__feito'); f.style.width = Math.max(0, Math.min(100, pct)) + '%'; p.appendChild(f); m.appendChild(p);
    }
    return m;
  }
  function avisar(id, texto) { var a = $(id); if (!a) return; a.querySelector('[data-texto]').textContent = texto || ''; a.hidden = !texto; }

  // ---------- Os estados da carga: carregando, deu errado, vazio (com o motivo) e o conteúdo ----------
  var ERROS = {
    sem_internet: 'Sem internet agora. O que você registrou fica guardado aqui e sobe quando a conexão voltar.',
    sem_internet_acao: 'Sem internet agora. Confira a conexão e tente de novo.',
    erro: 'Não deu para carregar agora. Tente de novo em alguns minutos.',
    fazer: 'Não deu para fazer isso agora. Tente de novo.',
    desfazer: 'Não deu para desfazer agora. Tente de novo.',
  };
  var VAZIOS = {
    sem_consentimento: ['Sem a permissão dos dados de saúde', 'Sem ela, o Toada não guarda o que você come e bebe. Dá para dar a permissão de novo em Privacidade e dados.', true],
    aguardando: ['Falta o seu responsável', 'O registro da comida e da água abre quando o seu responsável confirmar o vínculo. Até lá, nada fica guardado, nem neste aparelho.'],
    refeicao_invalida: ['Esta refeição não está mais aqui', 'Ela pode ter sido apagada. Volte para Comida para ver o seu dia.'],
  };
  function estado(qual, texto) {
    ['carregando', 'falhou', 'vazio', 'conteudo'].forEach(function (id) { if ($(id)) $(id).hidden = id !== qual; });
    if (qual === 'falhou') $('falhou').querySelector('[data-texto]').textContent = texto || ERROS.erro;
  }
  function vazio(motivo) {
    var v = VAZIOS[motivo];
    $('vazio-titulo').textContent = v[0]; $('vazio-texto').textContent = v[1];
    $('vazio-privacidade').hidden = !v[2];
    estado('vazio');
    if ($('acao')) $('acao').hidden = true;
  }
  var aguardando = function () { return (T.sessao() || {}).estado === 'aguardando_responsavel'; };
  // Um motivo de recusa do servidor vira o estado da tela; devolve falso quando não é um deles.
  function recusa(r) {
    if (r.motivo === 'sem_conta' && aguardando()) { vazio('aguardando'); return true; }
    if (r.motivo === 'sem_consentimento' || r.motivo === 'refeicao_invalida') { vazio(r.motivo); return true; }
    return false;
  }
  var falhaDeRede = function (r) { return r.motivo === 'sem_internet' || r.status === 0; };

  // ---------- O recado depois de um registro: "Almoço registrado. Desfazer" (por 10 s, voz.md 6.4) ----------
  var relogioRecado = null;
  function recado(texto, desfazer) {
    var r = $('recado'), b = $('desfazer');
    r.querySelector('[data-texto]').textContent = texto;
    b.hidden = !desfazer; b.disabled = false;
    b.onclick = desfazer ? function () { b.disabled = true; clearTimeout(relogioRecado); desfazer(); } : null;
    r.hidden = false;
    clearTimeout(relogioRecado);
    relogioRecado = setTimeout(function () { r.hidden = true; }, 10000);
  }
  var tirarRecado = function () { clearTimeout(relogioRecado); if ($('recado')) $('recado').hidden = true; };

  // ---------- A folha (nível 2): abre por cima, fecha com "Fechar" ou com o Esc ----------
  var folhaAberta = null, antesDaFolha = null;
  function abrirFolha(id, foco) {
    antesDaFolha = document.activeElement; folhaAberta = $(id); folhaAberta.hidden = false;
    (foco || folhaAberta.querySelector('button, select, input')).focus();
  }
  function fecharFolha() { if (!folhaAberta) return; folhaAberta.hidden = true; folhaAberta = null; if (antesDaFolha && antesDaFolha.focus) antesDaFolha.focus(); }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') fecharFolha(); });

  // ---------- A busca na base (C2, e dentro de C6 para acrescentar e trocar) ----------
  // Só a base do servidor (a TACO e o que já entrou), nunca o Open Food Facts ao vivo (Q-236). escolher(alimento) recebe
  // o alimento do jeito que a tela mostrou: é o que pode entrar na fila sem internet (Q-234).
  function Busca(escolher) {
    var campo = $('busca'), relogio = null, ultima = '', pedido = 0;
    function limpar() {
      $('resultados').hidden = true; $('busca-vazia').hidden = true; $('buscando').hidden = true; $('off').hidden = true; avisar('busca-falhou', '');
    }
    function linhaAlimento(a) {
      var b = el('button', 'linha'); b.type = 'button';
      var tx = el('span', 'linha__texto'); tx.appendChild(el('span', 'linha__titulo', a.nome + (a.marca ? ' · ' + a.marca : '')));
      var m = a.medida || {}, partes = [porcaoTexto(m.quantidade, m.nome)];
      if (tem(a.kcal)) partes.push(inteiro(a.kcal) + ' kcal');
      if (a.fonte) partes.push(a.fonte);
      tx.appendChild(el('span', 'linha__sub', partes.join(' · ')));
      b.appendChild(tx); b.appendChild(icone('i-plus', 'linha__fim'));
      b.setAttribute('aria-label', 'Escolher ' + a.nome);
      b.addEventListener('click', function () { escolher(a); });
      return b;
    }
    function mostrar(lista, texto) {
      var l = $('resultados'); l.textContent = '';
      lista.forEach(function (a) { l.appendChild(linhaAlimento(a)); });
      l.hidden = !lista.length;
      $('off').hidden = !lista.some(function (a) { return a.fonte === 'Open Food Facts'; });
      $('busca-vazia-titulo').textContent = 'Nada com “' + texto + '”';
      $('busca-vazia').hidden = !!lista.length;
    }
    function buscar(texto) {
      var n = ++pedido; ultima = texto;
      limpar(); $('buscando').hidden = false;
      T.chamar('comida/buscar', { texto: texto }).then(function (r) {
        if (n !== pedido) return;   // chegou depois de outra busca
        $('buscando').hidden = true;
        if (r.ok && Array.isArray(r.alimentos)) { mostrar(r.alimentos, texto); return; }
        if (recusa(r)) return;
        avisar('busca-falhou', falhaDeRede(r) ? 'Sem internet agora. Sem conexão, dá para registrar só o que já estava na tela.' : 'Não deu para buscar agora. Tente de novo.');
      });
    }
    campo.addEventListener('input', function () {
      T.tela.limparErro(campo); clearTimeout(relogio);
      var t = campo.value.trim();
      if (Busca.aoMudar) Busca.aoMudar(t);
      if (t.length < 2) { pedido++; limpar(); return; }
      relogio = setTimeout(function () { if (t !== ultima) buscar(t); }, 400);
    });
    $('form-busca').addEventListener('submit', function (e) {
      e.preventDefault(); clearTimeout(relogio);
      var t = campo.value.trim();
      if (t.length < 2) { T.tela.mostrarErro(campo, 'Escreva pelo menos 2 letras do alimento.'); campo.focus(); return; }
      buscar(t);
    });
    return { limpar: function () { campo.value = ''; ultima = ''; pedido++; limpar(); T.tela.limparErro(campo); }, campo: campo };
  }

  // ---------- Os itens de uma refeição: a porção com o "−" e o "+", trocar e tirar (C3 e C6) ----------
  // Cada item guarda os números por grama do jeito que o servidor mandou; o total da tela é a conta aproximada, e o
  // servidor calcula de novo, pela base, ao salvar.
  function itemDaBusca(a) {
    var m = a.medida || {}, g = Number(m.gramas) || 100;
    return { alimento_id: a.alimento_id, nome: a.nome, fonte: a.fonte, liquido: !!a.liquido, medidas: a.medidas || [],
      medida: m.nome || (a.liquido ? 'ml' : 'g'), quantidade: Number(m.quantidade) || 1, gramasMedida: m.nome === 'g' || m.nome === 'ml' ? 1 : g,
      kcalG: tem(a.kcal) ? Number(a.kcal) / g : null, protG: tem(a.proteina) ? Number(a.proteina) / g : null, mudou: true };
  }
  function itemDoServidor(i) {
    var g = Number(i.gramas) || 0, unidade = i.medida === 'g' || i.medida === 'ml';
    return { item_id: i.item_id, alimento_id: i.alimento_id, nome: i.nome, fonte: i.fonte, liquido: !!i.liquido, medidas: i.medidas || [],
      medida: i.medida, quantidade: Number(i.quantidade), gramasMedida: unidade ? 1 : (g / (Number(i.quantidade) || 1)),
      kcalG: tem(i.kcal) && g ? Number(i.kcal) / g : null, protG: tem(i.proteina) && g ? Number(i.proteina) / g : null,
      kcalFixa: tem(i.kcal) ? Number(i.kcal) : null, protFixa: tem(i.proteina) ? Number(i.proteina) : null,
      confianca: i.confianca, mudou: false };
  }
  var gramasDe = function (it) { return it.quantidade * it.gramasMedida; };
  var kcalDe = function (it) { return it.mudou || it.kcalFixa === null ? (it.kcalG === null ? null : it.kcalG * gramasDe(it)) : it.kcalFixa; };
  var protDe = function (it) { return it.mudou || it.protFixa === null ? (it.protG === null ? null : it.protG * gramasDe(it)) : it.protFixa; };
  // O passo do "−" e do "+": meia medida caseira (de 0,5 a 20); em gramas ou ml, de 10 em 10 até 100 e de 50 em 50 depois.
  function passo(it, mais) {
    var q = it.quantidade;
    if (it.medida === 'g' || it.medida === 'ml') {
      q = mais ? (q < 100 ? q + 10 : q + 50) : (q <= 100 ? q - 10 : q - 50);
      return Math.max(10, Math.min(3000, Math.round(q)));
    }
    return Math.max(0.5, Math.min(20, Math.round((q + (mais ? 0.5 : -0.5)) * 2) / 2));
  }
  // A faixa da estimativa (DEC-019), a mesma regra da toada.faixa_pct do servidor: pela confiança do item (o rótulo e o
  // código ±10%, a base com medida caseira ±20%, a foto ±40%, Q-232); o item da busca, pela fonte.
  var confiancaDe = function (it) { return it.confianca === 'alta' || it.confianca === 'media' || it.confianca === 'baixa' ? it.confianca : (it.fonte === 'TACO' ? 'media' : 'alta'); };
  var pctDe = function (it) { return { alta: 0.1, media: 0.2, baixa: 0.4 }[confiancaDe(it)]; };
  var CONFIANCA = { alta: 'alta (pelo rótulo).', media: 'média (pela base de alimentos).', baixa: 'baixa (pela foto).' };
  // Um item que a foto trouxe (workflow 31): os números da base, sempre com a confiança baixa. Sem calorias à vista, o
  // servidor não manda as calorias, e o item fica sem elas.
  function itemDaFoto(i) {
    var it = itemDoServidor(i); it.item_id = undefined; it.foto = true; it.confianca = 'baixa'; it.mudou = true;
    return it;
  }

  function Itens(opcoes) {
    // doServidor: o total que o servidor mandou com a refeição (C6), enquanto a pessoa não mudou nada; depois, null.
    var lista = [], aberto = -1, doServidor = null;
    function mostrarTotal() {
      var b = $('bloco-total'), s = doServidor;
      var kc = lista.map(kcalDe), pr = lista.map(protDe);
      var comKcal = lista.length && kc.every(function (x) { return x !== null; });
      var comProt = lista.length && pr.every(function (x) { return x !== null; });
      var faixaS = s && s.faixa && tem(s.faixa.min) && tem(s.faixa.max) && tem(s.kcal) ? s.faixa : null;
      b.hidden = !comKcal && !comProt;
      $('total-kcal').hidden = !comKcal;
      if (comKcal) {
        var soma = kc.reduce(function (a, x) { return a + x; }, 0);
        var min = lista.reduce(function (a, it, k) { return a + kc[k] * (1 - pctDe(it)); }, 0), max = lista.reduce(function (a, it, k) { return a + kc[k] * (1 + pctDe(it)); }, 0);
        if (faixaS) { soma = Number(s.kcal); min = Number(faixaS.min); max = Number(faixaS.max); }
        $('total-kcal-num').textContent = '~' + inteiro(soma);
        $('faixa').textContent = 'Entre ' + inteiro(Math.round(min / 10) * 10) + ' e ' + inteiro(Math.round(max / 10) * 10) + ' kcal: ' + (lista.some(function (it) { return it.foto; }) ? 'a foto erra bastante.' : 'as porções são as médias da tabela.');
      } else { $('faixa').hidden = true; $('total-kcal').setAttribute('aria-expanded', 'false'); }
      var p = comProt ? inteiro(s && tem(s.proteina) ? s.proteina : pr.reduce(function (a, x) { return a + x; }, 0)) : null;
      $('total-prot').textContent = p === null ? '' : (comKcal ? ' · ' : '') + p + ' g de proteína';
      // A confiança do total é a menor dos itens, como no servidor.
      var conf = faixaS && CONFIANCA[s.confianca] ? s.confianca
        : (lista.some(function (it) { return confiancaDe(it) === 'baixa'; }) ? 'baixa' : lista.some(function (it) { return confiancaDe(it) === 'media'; }) ? 'media' : 'alta');
      var foto = lista.some(function (it) { return it.foto; });
      $('total-confianca').textContent = foto ? (comKcal ? 'Confiança da estimativa: baixa (pela foto). Confira as porções; toque no número para ver a faixa.' : 'Pela foto: a estimativa é baixa. Confira as porções.')
        : comKcal ? 'Confiança da estimativa: ' + CONFIANCA[conf] + ' Toque no número para ver a faixa.'
        : 'Pela base de alimentos, com as porções médias da tabela.';
    }
    function botaoPorcao(it, k, mais) {
      var b = el('button', 'botao botao--contorno porcao__botao'); b.type = 'button';
      b.setAttribute('aria-label', (mais ? 'Mais ' : 'Menos ') + it.nome);
      b.appendChild(icone(mais ? 'i-plus' : 'i-minus'));
      var limite = mais ? (it.medida === 'g' || it.medida === 'ml' ? 3000 : 20) : (it.medida === 'g' || it.medida === 'ml' ? 10 : 0.5);
      b.disabled = it.quantidade === limite || !it.alimento_id;
      b.addEventListener('click', function () {
        it.quantidade = passo(it, mais); it.mudou = true; doServidor = null; desenhar();
        var foco = $('itens').children[k]; if (foco) foco.querySelectorAll('.porcao__botao')[mais ? 1 : 0].focus();
        if (opcoes.aoMudar) opcoes.aoMudar();
      });
      return b;
    }
    function desenhar() {
      var c = $('itens'); c.textContent = '';
      lista.forEach(function (it, k) {
        var d = el('div', 'item');
        var linha = el('span', 'item__linha'); linha.appendChild(el('span', 'item__nome', it.nome));
        var kc = kcalDe(it);
        if (kc !== null) linha.appendChild(el('span', 'item__kcal num', inteiro(kc) + ' kcal'));
        var t = el('button', 'botao botao--texto item__trocar'); t.type = 'button'; t.setAttribute('aria-label', 'Trocar ou tirar: ' + it.nome);
        t.appendChild(icone('i-pencil-simple'));
        t.addEventListener('click', function () { abrirItem(k); });
        linha.appendChild(t); d.appendChild(linha);
        var p = el('span', 'porcao'); p.appendChild(botaoPorcao(it, k, false));
        var v = el('span', 'porcao__valor'); var txt = porcaoTexto(it.quantidade, it.medida), sp = txt.indexOf(' ');
        v.appendChild(el('span', 'num', txt.slice(0, sp))); v.appendChild(document.createTextNode(txt.slice(sp)));
        p.appendChild(v); p.appendChild(botaoPorcao(it, k, true)); d.appendChild(p);
        c.appendChild(d);
      });
      mostrarTotal();
    }
    // A folha do item: a medida (as caseiras do IBGE e o g ou ml), trocar e tirar.
    function abrirItem(k) {
      aberto = k; var it = lista[k];
      $('folha-titulo').textContent = it.nome;
      var s = $('folha-medida'); s.textContent = '';
      var un = it.liquido ? 'ml' : 'g';
      it.medidas.concat([{ nome: un, gramas: 1 }]).forEach(function (m) {
        var o = el('option', '', m.nome === un ? (un === 'g' ? 'Gramas (g)' : 'Mililitros (ml)') : m.nome + ' (' + inteiro(m.gramas) + ' ' + un + ')');
        o.value = m.nome; o.dataset.gramas = m.gramas; if (m.nome === it.medida) o.selected = true; s.appendChild(o);
      });
      $('folha-medida-campo').hidden = !it.alimento_id || !it.medidas.length;
      var ultimo = opcoes.manterUm && lista.length === 1;
      $('folha-tirar').hidden = ultimo; $('folha-ultimo').hidden = !ultimo;
      $('folha-trocar').hidden = false;
      abrirFolha('folha-item');
    }
    $('folha-medida').addEventListener('change', function () {
      var it = lista[aberto]; if (!it) return;
      var o = this.options[this.selectedIndex], g = Number(o.dataset.gramas), antes = gramasDe(it);
      it.medida = o.value; it.gramasMedida = it.medida === 'g' || it.medida === 'ml' ? 1 : g;
      // Mantém mais ou menos a mesma quantidade comida ao trocar a medida.
      it.quantidade = it.gramasMedida === 1 ? Math.max(10, Math.min(3000, Math.round(antes / 10) * 10 || 100)) : Math.max(0.5, Math.min(20, Math.round((antes / it.gramasMedida) * 2) / 2 || 1));
      it.mudou = true; doServidor = null; desenhar(); if (opcoes.aoMudar) opcoes.aoMudar();
    });
    $('folha-tirar').addEventListener('click', function () {
      lista.splice(aberto, 1); doServidor = null; fecharFolha(); desenhar(); if (opcoes.aoMudar) opcoes.aoMudar();
      if (!lista.length && opcoes.aoEsvaziar) opcoes.aoEsvaziar();
    });
    $('folha-trocar').addEventListener('click', function () { var k = aberto; fecharFolha(); opcoes.trocar(k); });
    $('folha-fechar').addEventListener('click', fecharFolha);
    $('folha-item').addEventListener('click', function (e) { if (e.target === this) fecharFolha(); });
    // A faixa ao tocar no número: quem liga o "#total-kcal" (.aprox, já na página) é o toada.js.
    return {
      lista: function () { return lista; },
      // total: o refeicao.total do servidor (C6), que vale até a primeira mudança da pessoa.
      por: function (novos, total) { lista = novos; doServidor = total && typeof total === 'object' ? total : null; desenhar(); },
      acrescentar: function (it) { lista.push(it); doServidor = null; desenhar(); },
      trocarPor: function (k, it) { lista[k] = it; doServidor = null; desenhar(); },
      // O pedido ao servidor: o item que não mudou vai só com o item_id (C6); o resto, com o alimento, a medida e a quantidade.
      pedido: function () {
        return lista.map(function (it) { return it.item_id && !it.mudou ? { item_id: it.item_id } : { alimento_id: it.alimento_id, medida: it.medida, quantidade: it.quantidade }; });
      },
    };
  }

  // =====================================================================================================
  // Comida (C)
  // =====================================================================================================
  if (tela === 'C') {
    var pedidoC = new URLSearchParams(location.search);
    var salva = pedidoC.get('salva'), naFila = pedidoC.get('fila');
    // O recado vem uma vez: recarregar a tela não mostra de novo.
    if ((salva || naFila) && history.replaceState) history.replaceState(null, '', comDia('index.html'));

    function mostrarFila() {
      var n = T.fila.tamanho();
      avisar('fila', n ? (n === 1 ? '1 registro espera a conexão. Ele sobe sozinho quando a internet voltar.' : n + ' registros esperam a conexão. Eles sobem sozinhos quando a internet voltar.') : '');
    }
    function acao(falhou) {
      $('acao').hidden = !falhou && !podeRegistrarNoDia;
      $('registrar').hidden = !!falhou; $('tentar').hidden = !falhou;
    }
    function linhaRefeicao(rf) {
      var a = el('a', 'linha'); a.href = 'refeicao.html?id=' + encodeURIComponent(rf.id);
      a.appendChild(icone((TIPOS[rf.tipo] || TIPOS.outra)[1], 'linha__icone'));
      var tx = el('span', 'linha__texto'); tx.appendChild(el('span', 'linha__titulo', nomeTipo(rf.tipo)));
      tx.appendChild(el('span', 'linha__sub', hora(rf.comida_em) + ' · ' + juntar((rf.itens || []).map(function (i) { return nomeCurto(i.nome); }))));
      a.appendChild(tx);
      var t = rf.total || {};
      if (tem(t.kcal)) a.appendChild(el('span', 'linha__fim num', (t.confianca === 'alta' ? '' : '~') + inteiro(t.kcal) + ' kcal'));
      else a.appendChild(icone('i-caret-right', 'linha__fim'));
      return a;
    }
    function mostrarC(r) {
      var hoje = DIA === HOJE, sem = r.sem_calorias_a_vista === true || r.faixa_etaria === '14-17';
      // Ontem, o dia e Amanhã (voz.md, C).
      var antes = somaDias(DIA, -1), depois = somaDias(DIA, 1);
      $('dia-antes').href = 'index.html?dia=' + antes; $('dia-antes').hidden = antes < somaDias(HOJE, -400);
      $('dia-antes').lastChild.textContent = hoje ? 'Ontem' : 'Dia anterior';
      var nome = $('dia-nome'); nome.textContent = '';
      if (hoje) nome.textContent = 'Hoje'; else nome.appendChild(spanDia(DIA));
      $('dia-depois').hidden = hoje; $('dia-depois-vazio').hidden = !hoje;
      $('dia-depois').href = depois === HOJE ? 'index.html' : 'index.html?dia=' + depois;
      $('dia-depois').firstChild.textContent = depois === HOJE ? 'Hoje' : 'Dia seguinte';
      // As refeições.
      $('t-ref').textContent = hoje ? 'Refeições de hoje' : 'Refeições';
      var l = $('refeicoes'); l.textContent = '';
      (r.refeicoes || []).forEach(function (rf) { l.appendChild(linhaRefeicao(rf)); });
      l.hidden = !l.children.length;
      $('sem-refeicao').hidden = !!l.children.length;
      $('sem-refeicao-titulo').textContent = hoje ? 'Nenhuma refeição hoje ainda' : 'Nada registrado nesse dia';
      $('sem-refeicao-texto').hidden = !hoje;
      // O total contra as metas. Sem calorias à vista, nem o lugar delas (DEC-012, DEC-054, DEC-063).
      var m = r.metas || {}, t = r.total || {}, ms = $('metas'); ms.textContent = '';
      var pct = function (f, meta) { return tem(meta) && Number(meta) > 0 ? (Number(f) || 0) / Number(meta) * 100 : null; };
      var de = function (v) { return tem(v) ? inteiro(v) : null; };
      if (!sem && (tem(m.calorias) || tem(t.kcal))) ms.appendChild(linhaMeta('Calorias', inteiro(t.kcal || 0), de(m.calorias), 'kcal', pct(t.kcal, m.calorias), hoje && tem(m.calorias) ? '../pq.html?numero=calorias&de=comida' : null));
      if (tem(m.proteina) || tem(t.proteina)) ms.appendChild(linhaMeta('Proteína', inteiro(t.proteina || 0), de(m.proteina), 'g', pct(t.proteina, m.proteina), hoje && tem(m.proteina) ? '../pq.html?numero=proteina&de=comida' : null));
      if (!sem && tem(m.carboidrato)) ms.appendChild(linhaMeta('Carboidrato', inteiro(t.carboidrato || 0), de(m.carboidrato), 'g', pct(t.carboidrato, m.carboidrato), null));
      if (!sem && tem(m.gordura)) ms.appendChild(linhaMeta('Gordura', inteiro(t.gordura || 0), de(m.gordura), 'g', pct(t.gordura, m.gordura), null));
      if (tem(m.refeicoes)) { var rm = linhaMeta('Refeições feitas', inteiro(t.refeicoes || 0), inteiro(m.refeicoes), '', pct(t.refeicoes, m.refeicoes), null); ms.appendChild(rm); }
      $('bloco-total').hidden = !ms.children.length;
      var inc = t.incompleto || {};
      $('incompleto').hidden = !(inc.proteina || (!sem && (inc.kcal || inc.carboidrato || inc.gordura)));
      // Água e sal; Metas do dia.
      var ml = (r.agua || {}).ml || 0;
      $('agua-sub').textContent = tem(m.agua) ? fmt(1, 2)(ml / 1000) + ' de ' + fmt(1, 1)(m.agua) + ' L' : (ml ? agua(ml) + (hoje ? ' hoje' : ' nesse dia') : 'Nenhum registro ' + (hoje ? 'hoje' : 'nesse dia'));
      $('linha-agua').href = comDia('agua.html');
      $('metas-sub').textContent = sem ? 'Proteína e água' : 'Calorias, proteína e água';
      $('registrar').href = comDia('registrar.html');
      estado('conteudo'); acao(false); mostrarFila();
    }
    function carregarC() {
      estado('carregando'); $('acao').hidden = true; mostrarFila();
      T.chamar('comida', { dia: DIA === HOJE ? '' : DIA }).then(function (r) {
        if (r.ok && Array.isArray(r.refeicoes)) {
          mostrarC(r);
          if (salva) {
            var rf = r.refeicoes.filter(function (x) { return x.id === salva; })[0];
            if (rf) recado(feito(rf.tipo, 'registrad'), function () { desfazerSalva(salva); });
            salva = null;
          }
          return;
        }
        if (recusa(r)) return;
        estado('falhou', falhaDeRede(r) ? ERROS.sem_internet : ERROS.erro); acao(true);
      });
      if (naFila) {
        var id = naFila; naFila = null;
        recado('Sem internet agora. A refeição fica guardada aqui e sobe quando a conexão voltar.', function () {
          if (T.fila.tirar(id)) { tirarRecado(); mostrarFila(); return; }
          // Já subiu: o "Desfazer" vira abrir a refeição, onde ela se apaga.
          recado('A refeição já subiu. Para tirar, abra a refeição e toque em "Apagar refeição".', null); carregarC();
        });
      }
    }
    function desfazerSalva(id) {
      T.chamar('refeicao/apagar', { id: id }).then(function (r) {
        if (r.ok) { tirarRecado(); carregarC(); return; }
        recado(falhaDeRede(r) ? ERROS.sem_internet_acao : ERROS.desfazer, function () { desfazerSalva(id); });
      });
    }
    if (aguardando()) { vazio('aguardando'); return; }
    $('tentar').addEventListener('click', carregarC);
    window.addEventListener('online', function () { setTimeout(mostrarFila, 3000); });
    carregarC();
  }

  // =====================================================================================================
  // Registrar refeição (C2) e Confira a refeição (C3)
  // =====================================================================================================
  if (tela === 'C2') {
    var itensC3 = null, trocando = -1, acrescentando = false, pelaFoto = false, comFoto = false;
    $('voltar').href = comDia('index.html');
    if (DIA !== HOJE) { $('para-dia').hidden = false; $('para-dia-data').appendChild(spanDia(DIA)); }
    if (aguardando() || !podeRegistrarNoDia) {
      if (aguardando()) vazio('aguardando');
      else { $('vazio-titulo').textContent = 'Esse dia já passou do prazo'; $('vazio-texto').textContent = 'Dá para registrar até 30 dias para trás.'; $('vazio-privacidade').hidden = true; estado('vazio'); $('acao').hidden = true; }
      return;
    }
    // Qual refeição: sugerida pela hora (hoje) e dá para trocar.
    var sugerido = DIA === HOJE ? tipoPelaHora() : 'almoco';
    var radio = document.querySelector('input[name="tipo"][value="' + sugerido + '"]'); if (radio) radio.checked = true;
    var tipoEscolhido = function () { var x = document.querySelector('input[name="tipo"]:checked'); return x ? x.value : 'outra'; };
    // "Ler código de barras" leva a refeição escolhida e o dia para C4 (só o tipo e a data, que não dizem o que foi comido).
    $('ir-codigo').addEventListener('click', function () {
      this.href = 'codigo.html?tipo=' + encodeURIComponent(tipoEscolhido()) + (DIA === HOJE ? '' : '&dia=' + DIA);
    });

    // As duas vistas da mesma página: C2 (buscar e repetir) e C3 (conferir), com o "‹ Voltar" do aparelho.
    function ver(qual, empilhar) {
      var c3 = qual === 'C3';
      $('ver-registrar').hidden = c3; $('ver-confira').hidden = !c3;
      $('buscar').hidden = c3 || comFoto; $('fotografar').hidden = c3 || !comFoto; $('salvar').hidden = !c3;
      document.documentElement.dataset.tela = qual;
      // Com itens já escolhidos (a busca do "Acrescentar" e do "Trocar"), sair para o código perderia a refeição.
      $('outros-jeitos').hidden = !c3 && !!(itensC3 && itensC3.lista().length);
      document.title = (c3 ? 'Confira a refeição' : 'Registrar refeição') + ' · Toada';
      if (empilhar && history.pushState) history.pushState({ vista: qual }, '');
      window.scrollTo(0, 0);
      if (c3) { $('t-itens').textContent = nomeTipo(tipoEscolhido()); avisar('salvar-erro', ''); }
      else if (!(itensC3 && itensC3.lista().length)) pelaFoto = false;
    }
    // A pilha: nada (C2), C3 (conferir) e, por cima de C3, C2b (a busca do "Acrescentar item" e do "Trocar").
    window.addEventListener('popstate', function (e) {
      fecharFolha();
      var v = e.state && e.state.vista, temItens = !!(itensC3 && itensC3.lista().length);
      if (v === 'C3' && temItens) { trocando = -1; acrescentando = false; ver('C3'); return; }
      ver('C2'); trocando = -1; acrescentando = temItens;
    });
    $('voltar-confira').addEventListener('click', function (e) { e.preventDefault(); history.back(); });

    var busca = Busca(function (a) {
      var it = itemDaBusca(a);
      if (!itensC3) itensC3 = Itens({ trocar: trocarItem, aoEsvaziar: function () { history.back(); } });
      if (trocando >= 0) itensC3.trocarPor(trocando, it);
      else if (acrescentando) itensC3.acrescentar(it);
      else { itensC3.por([it]); pelaFoto = false; avisar('foto-confira', ''); }
      trocando = -1; acrescentando = false;
      busca.limpar(); mostrarAtalhos(true);
      if ($('ver-confira').hidden) {
        // Voltando da busca do "Acrescentar item": a vista C3 já está na pilha.
        if (history.state && history.state.vista === 'C2b') history.back(); else ver('C3', true);
      }
    });
    function trocarItem(k) { trocando = k; acrescentando = false; history.pushState({ vista: 'C2b' }, ''); ver('C2'); busca.campo.focus(); }
    $('acrescentar').addEventListener('click', function () { acrescentando = true; trocando = -1; history.pushState({ vista: 'C2b' }, ''); ver('C2'); busca.campo.focus(); });
    // Os atalhos do dia (repetir e os mais registrados) somem enquanto a busca mostra resultados.
    function mostrarAtalhos(sim) { $('atalhos-dia').hidden = !sim; }
    Busca.aoMudar = function (t) { mostrarAtalhos(t.length < 2); };

    // Salvar (C3): online, grava e volta para Comida com o "Desfazer"; sem internet, entra na fila com o id_local.
    function gravar(corpo, botao, rotulo) {
      var id = T.novoId();
      corpo.id_local = id;
      T.tela.ocupado(botao, true, rotulo);
      avisar('salvar-erro', ''); avisar('registrar-erro', '');
      T.chamar('refeicao', corpo).then(function (r) {
        if (r.ok && r.refeicao && r.refeicao.id) { location.replace(comDia('index.html') + (DIA === HOJE ? '?' : '&') + 'salva=' + encodeURIComponent(r.refeicao.id)); return; }
        if (falhaDeRede(r) && r.status !== 401) {
          if (T.fila.adicionar('refeicao', corpo, id) >= 0) { location.replace(comDia('index.html') + (DIA === HOJE ? '?' : '&') + 'fila=' + encodeURIComponent(id)); return; }
        }
        T.tela.ocupado(botao, false);
        if (recusa(r)) { $('ver-registrar').hidden = false; $('ver-confira').hidden = true; return; }
        avisar(botao.id === 'salvar' ? 'salvar-erro' : 'registrar-erro', r.motivo === 'hora_invalida' ? 'Esse dia já passou do prazo: dá para registrar até 30 dias para trás.' : 'Não deu para salvar agora. A refeição continua aqui; tente de novo.');
      });
    }
    $('salvar').addEventListener('click', function () {
      if (this.hasAttribute('aria-busy') || !itensC3 || !itensC3.lista().length) return;
      var tipo = tipoEscolhido();
      // A refeição que começou pela foto vai como foto (o servidor marca todos os itens com a confiança baixa).
      gravar({ tipo: tipo, comida_em: quando(tipo), origem: pelaFoto ? 'foto' : 'busca', itens: itensC3.pedido() }, this, 'Salvando');
    });

    // Repetir uma recente: grava direto, com o "Desfazer" em Comida (arvore.md, C2).
    function linhaRecente(rf) {
      var b = el('button', 'linha'); b.type = 'button';
      b.appendChild(icone('i-arrows-clockwise', 'linha__icone'));
      var tx = el('span', 'linha__texto'); tx.appendChild(el('span', 'linha__titulo', rf.resumo ? juntar(String(rf.resumo).split(' · ').map(nomeCurto)).replace(/^./, function (c) { return c.toUpperCase(); }) : nomeTipo(rf.tipo)));
      var sub = [nomeTipo(rf.tipo) + ' de ' + new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(rf.comida_em))];
      if (tem(rf.kcal)) sub.push(inteiro(rf.kcal) + ' kcal');
      tx.appendChild(el('span', 'linha__sub', sub.join(' · ')));
      b.appendChild(tx); b.appendChild(icone('i-plus', 'linha__fim'));
      b.setAttribute('aria-label', 'Repetir: ' + tx.firstChild.textContent);
      b.addEventListener('click', function () {
        if (b.getAttribute('aria-busy') === 'true') return;
        b.setAttribute('aria-busy', 'true');
        var tipo = tipoEscolhido(), corpo = { tipo: tipo, comida_em: quando(tipo), repetir_de: rf.id }, id = T.novoId();
        corpo.id_local = id; avisar('registrar-erro', '');
        T.chamar('refeicao', corpo).then(function (r) {
          if (r.ok && r.refeicao && r.refeicao.id) { location.replace(comDia('index.html') + (DIA === HOJE ? '?' : '&') + 'salva=' + encodeURIComponent(r.refeicao.id)); return; }
          if (falhaDeRede(r) && r.status !== 401 && T.fila.adicionar('refeicao', corpo, id) >= 0) { location.replace(comDia('index.html') + (DIA === HOJE ? '?' : '&') + 'fila=' + encodeURIComponent(id)); return; }
          b.removeAttribute('aria-busy');
          if (recusa(r)) return;
          avisar('registrar-erro', 'Não deu para salvar agora. Tente de novo.');
        });
      });
      return b;
    }
    function carregarAtalhos() {
      $('carregando-recentes').hidden = false;
      Promise.all([T.chamar('comida/recentes', {}), T.chamar('comida/buscar', { texto: '' })]).then(function (rs) {
        $('carregando-recentes').hidden = true;
        var rec = rs[0], freq = rs[1];
        if (recusa(rec) || recusa(freq)) { $('acao').hidden = true; return; }
        if (rec.ok && Array.isArray(rec.refeicoes)) {
          var l = $('recentes'); l.textContent = '';
          rec.refeicoes.forEach(function (rf) { l.appendChild(linhaRecente(rf)); });
          l.hidden = !l.children.length; $('sem-recentes').hidden = !!l.children.length; $('bloco-recentes').hidden = false;
        }
        if (freq.ok && Array.isArray(freq.alimentos) && freq.alimentos.length) {
          var f = $('frequentes'); f.textContent = '';
          freq.alimentos.slice(0, 5).forEach(function (a) {
            var b = el('button', 'linha'); b.type = 'button';
            var tx = el('span', 'linha__texto'); tx.appendChild(el('span', 'linha__titulo', a.nome));
            var m = a.medida || {}; tx.appendChild(el('span', 'linha__sub', porcaoTexto(m.quantidade, m.nome) + (tem(a.kcal) ? ' · ' + inteiro(a.kcal) + ' kcal' : '')));
            b.appendChild(tx); b.appendChild(icone('i-plus', 'linha__fim')); b.setAttribute('aria-label', 'Escolher ' + a.nome);
            b.addEventListener('click', function () { busca.escolherDireto(a); });
            f.appendChild(b);
          });
          $('bloco-frequentes').hidden = false;
        }
        if (!rec.ok && !freq.ok) avisar('registrar-erro', falhaDeRede(rec) ? 'Sem internet agora. A busca e as recentes voltam quando a conexão voltar.' : 'Não deu para carregar as recentes agora.');
      });
    }
    // O mais registrado vai para C3 como um resultado da busca.
    busca.escolherDireto = function (a) {
      var it = itemDaBusca(a);
      if (!itensC3) itensC3 = Itens({ trocar: trocarItem, aoEsvaziar: function () { history.back(); } });
      itensC3.por([it]); pelaFoto = false; avisar('foto-confira', ''); ver('C3', true);
    };

    // ---------- A foto da refeição (workflow 31, DEC-190) ----------
    // O servidor diz se a foto abre (pode_foto) e por quê (foto_motivo). Com sem_fotos, o pedido do consentimento fica
    // logo acima do botão, e o botão é a autorização (voz.md, "A primeira foto"; DEC-072): 1 toque.
    var pedirFotos = false, autorizando = null;
    var FOTO_ERROS = {
      sem_internet: 'Sem internet agora: a foto não foi enviada nem guardada. Busque o alimento pelo nome.',
      foto_grande: 'Essa foto é grande demais. Tente outra.',
      foto_invalida: 'Não deu para abrir essa foto. Tente outra, ou busque o alimento pelo nome.',
      fechada: 'A foto não está disponível agora. Busque o alimento pelo nome.',
      erro: 'Não deu para ler a foto agora. Tente de novo, ou busque o alimento pelo nome.',
    };
    function rotuloFoto(texto) { var b = $('fotografar'); b.dataset.texto = texto; if (!b.hasAttribute('aria-busy')) b.querySelector('[data-rotulo]').textContent = texto; }
    function usarFoto(sim, motivo) {
      comFoto = !!sim; pedirFotos = sim && motivo === 'sem_fotos';
      $('foto-pedido').hidden = !pedirFotos;
      rotuloFoto(pedirFotos ? 'Autorizo e tirar a foto' : 'Tirar foto');
      if ($('ver-confira').hidden) { $('buscar').hidden = comFoto; $('fotografar').hidden = !comFoto; }
    }
    function avisoFoto(texto) { avisar('foto-aviso', texto); if (texto) $('foto-aviso').scrollIntoView({ block: 'nearest' }); }
    $('foto-buscar').addEventListener('click', function () { avisoFoto(''); busca.campo.focus(); });
    $('foto-agora-nao').addEventListener('click', function () { usarFoto(false); busca.campo.focus(); });
    $('fotografar').addEventListener('click', function () {
      if (this.hasAttribute('aria-busy')) return;
      avisoFoto(''); avisar('registrar-erro', '');
      if (navigator.onLine === false) { avisoFoto(FOTO_ERROS.sem_internet); return; }
      // O consentimento das fotos vai junto com o toque; a câmera abre no mesmo toque (o navegador só abre no toque).
      if (pedirFotos && !autorizando) {
        autorizando = T.chamar('consentimentos/mudar', { tipo: 'fotos', dado: true, versao: T.VERSAO_FOTOS }).then(function (r) {
          if (r.ok) { usarFoto(true, null); return true; }
          autorizando = null; return false;
        });
      }
      $('foto-arquivo').value = '';
      $('foto-arquivo').click();
    });
    // Reduz a foto no aparelho: até 1024 px no lado maior, JPEG 0,8. Nada fica guardado: a imagem vive só nesta função.
    function reduzir(arquivo) {
      return new Promise(function (ok, falha) {
        var url = URL.createObjectURL(arquivo), img = new Image();
        img.onload = function () {
          var lado = Math.max(img.naturalWidth, img.naturalHeight) || 1, k = Math.min(1, 1024 / lado);
          var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(url);
          var dados = c.toDataURL('image/jpeg', 0.8); c.width = c.height = 0;
          ok(dados.slice(dados.indexOf(',') + 1));
        };
        img.onerror = function () { URL.revokeObjectURL(url); falha(new Error('foto_invalida')); };
        img.src = url;
      });
    }
    function lendo(sim) {
      $('lendo-foto').hidden = !sim; $('conteudo').querySelector('#form-busca').hidden = sim;
      clearTimeout(lendo.relogio); $('lendo-foto-texto').hidden = true;
      if (sim) lendo.relogio = setTimeout(function () { $('lendo-foto-texto').hidden = false; }, 2000);
      T.tela.ocupado($('fotografar'), sim, 'Olhando a foto');
    }
    $('foto-arquivo').addEventListener('change', function () {
      var arquivo = this.files && this.files[0]; this.value = '';
      if (!arquivo) return;
      if (navigator.onLine === false) { avisoFoto(FOTO_ERROS.sem_internet); return; }
      lendo(true);
      Promise.resolve(autorizando).then(function (autorizou) {
        if (autorizou === false) throw new Error('fechada');
        return reduzir(arquivo);
      }).then(function (imagem) {
        arquivo = null;
        return T.chamar('refeicao/foto', { imagem: imagem, tipo: 'image/jpeg' }, { espera: 60000 });
      }).then(function (r) {
        lendo(false);
        var texto = r.texto && r.texto.texto;
        if (r.ok && r.resultado === 'itens' && Array.isArray(r.itens)) {
          var vistos = r.itens.filter(function (i) { return i && !i.nao_reconheci && i.alimento_id; });
          var fora = r.itens.length - vistos.length;
          if (!vistos.length) { avisoFoto(FOTO_ERROS.erro); return; }
          if (!itensC3) itensC3 = Itens({ trocar: trocarItem, aoEsvaziar: function () { history.back(); } });
          itensC3.por(vistos.map(itemDaFoto)); pelaFoto = true;
          avisar('foto-confira', fora ? (fora === 1 ? 'Um alimento da foto não foi reconhecido. Se ele faltou, acrescente pelo “Acrescentar item”.'
            : fora + ' alimentos da foto não foram reconhecidos. Se faltou algum, acrescente pelo “Acrescentar item”.') : '');
          ver('C3', true);
          return;
        }
        if (r.ok && (r.resultado === 'nao_e_comida' || r.resultado === 'nao_reconheci' || r.resultado === 'falha')) { avisoFoto(texto || FOTO_ERROS.erro); return; }
        if (recusa(r)) return;
        if (r.motivo === 'limite_foto') { usarFoto(false); avisoFoto(texto || FOTO_ERROS.fechada); return; }
        if (FOTO_ERROS[r.motivo]) { avisoFoto(FOTO_ERROS[r.motivo]); return; }
        if (r.status === 0 && navigator.onLine === false) { avisoFoto(FOTO_ERROS.sem_internet); return; }
        if (r.status === 401 || r.status === 500 || r.motivo === 'erro') { avisoFoto(FOTO_ERROS.erro); return; }
        // A porta fechou no caminho (a chave, o consentimento): a foto sai da tela e a busca fica.
        usarFoto(false); avisoFoto(FOTO_ERROS.fechada);
      }).catch(function (e) {
        lendo(false);
        if (e && e.message === 'fechada') { avisoFoto(FOTO_ERROS.fechada); return; }
        avisoFoto(FOTO_ERROS.foto_invalida);
      });
    });
    // A porta da foto vem com a Comida do dia (o workflow 30): sem resposta, C2 fica na busca.
    function carregarFoto() {
      T.chamar('comida', { dia: DIA === HOJE ? '' : DIA }).then(function (r) {
        if (r.ok && (r.pode_foto === true || r.foto_motivo === 'sem_fotos')) usarFoto(true, r.pode_foto === true ? null : r.foto_motivo);
      });
    }
    estado('conteudo');
    carregarAtalhos();
    carregarFoto();
  }

  // =====================================================================================================
  // Nutrientes da semana (C10): os grupos de alimentos dos últimos 7 dias, sem miligramas (DEC-064, DEC-185)
  // =====================================================================================================
  if (tela === 'C10') {
    $('voltar').href = comDia('index.html');
    if (aguardando()) { vazio('aguardando'); return; }
    var NOMES = { ferro: 'Dias com fonte de ferro', calcio: 'Dias com fonte de cálcio', feijao: 'Dias com feijão', frutas_verduras: 'Frutas e verduras' };
    var EXEMPLOS = { ferro: 'feijão, carne, ovo ou folha verde-escura', calcio: 'leite, iogurte ou queijo', feijao: 'feijão, lentilha, grão-de-bico ou ervilha' };
    // De 14 a 17, sem número: só a frase (grupos-semana.md, "De 14 a 17 anos").
    function emPalavras(f) { return f >= 1 ? 'todo dia' : f >= 0.6 ? 'quase todo dia' : f >= 0.25 ? 'em alguns dias' : f > 0 ? 'quase nunca' : 'ainda não apareceu'; }
    function linhaGrupo(g, comNumero) {
      var de = Number(g.de) || 1, nome = NOMES[g.grupo] || g.grupo, d;
      if (!comNumero) {   // de 14 a 17: a frase, sem número nem barra
        d = el('div', 'meta'); var l = el('span', 'meta__linha'); l.appendChild(el('span', 'meta__nome', nome));
        l.appendChild(el('span', 'meta__valor', emPalavras(Number(g.dias) / de))); d.appendChild(l);
      } else if (g.grupo === 'frutas_verduras') {
        d = linhaMeta(nome, fmt(0, 1)(g.por_dia), tem(g.referencia_por_dia) ? g.referencia_por_dia : null, 'por dia',
          tem(g.referencia_por_dia) ? Number(g.por_dia) / Number(g.referencia_por_dia) * 100 : null);
      } else {
        var ref = tem(g.referencia) ? Number(g.referencia) : de;
        d = linhaMeta(nome, String(g.dias), ref, ref === 1 ? 'dia' : 'dias', Number(g.dias) / ref * 100);
      }
      if (g.grupo === 'frutas_verduras') d.appendChild(el('span', 'texto-2', comNumero ? 'Porções de frutas, legumes e verduras, na média dos dias com registro.' : 'Frutas, legumes e verduras.'));
      if (EXEMPLOS[g.grupo]) d.appendChild(el('span', 'texto-2', 'Conta: ' + EXEMPLOS[g.grupo] + '.'));
      return d;
    }
    function aviso(a) {
      var c = el('div', 'aviso aviso--atencao'); c.setAttribute('role', 'status');
      c.appendChild(icone('i-info'));
      var corpo = el('div', 'aviso__corpo'); corpo.appendChild(el('p', '', a.texto));
      var b = el('button', 'botao botao--texto', 'Entendi'); b.type = 'button'; b.addEventListener('click', function () { c.remove(); });
      corpo.appendChild(b); c.appendChild(corpo);
      return c;
    }
    function mostrar(r) {
      // O servidor manda a referência só para 18+: sem ela, a tela fala só em palavras (DEC-185).
      var adolescente = (r.grupos || []).length ? !r.grupos.some(function (g) { return tem(g.referencia) || tem(g.referencia_por_dia); })
        : (T.sessao() || {}).faixa_etaria === '14-17';
      $('explica').textContent = adolescente
        ? 'Os grupos de alimentos da sua semana, sem números. Só você vê, a não ser que queira mostrar.'
        : 'Os grupos de alimentos da semana, pelo Guia Alimentar. A foto não mede miligramas, então aqui contam os grupos.';
      var av = $('avisos'); av.textContent = '';
      (r.avisos || []).forEach(function (a) { av.appendChild(aviso(a)); });
      if (r.sem_contagens) {
        $('bloco-semana').hidden = true; $('bloco-sal').hidden = true; $('sem-registro').hidden = false;
        $('sem-registro').querySelector('.vazio__titulo').textContent = 'Por enquanto, sem contagens aqui';
        $('sem-registro').querySelector('p:last-child').textContent = 'O que você registra continua guardado. Se quiser conversar sobre a comida, a Dani está em Hoje.';
        estado('conteudo'); return;
      }
      var lista = r.grupos || [];
      $('bloco-semana').hidden = !lista.length; $('sem-registro').hidden = !!lista.length;
      var gs = $('grupos'); gs.textContent = '';
      // A ordem da prancheta aprovada (frutas e verduras, ferro, feijão, cálcio); os nomes são os do protocolo grupos-semana.md.
      ['frutas_verduras', 'ferro', 'feijao', 'calcio'].forEach(function (k) {
        var g = lista.filter(function (x) { return x.grupo === k; })[0]; if (g) gs.appendChild(linhaGrupo(g, !adolescente));
      });
      // O sal pela lupa da semana, como o do dia em C7: o nome e quantas vezes, nunca miligramas (DEC-064).
      var sal = $('sal'); sal.textContent = '';
      (r.lupa || []).forEach(function (s) {
        var d = el('div', 'linha'); d.appendChild(icone('i-warning', 'linha__icone'));
        var tx = el('span', 'linha__texto'); tx.appendChild(el('span', 'linha__titulo', s.nome));
        // De 14 a 17, só a lupa explicada, sem as vezes (sodio-lupa.md).
        tx.appendChild(el('span', 'linha__sub', 'Alto em sódio na lupa' + (adolescente ? '' : ' · ' + (Number(s.vezes) === 1 ? '1 vez' : inteiro(s.vezes) + ' vezes'))));
        d.appendChild(tx); sal.appendChild(d);
      });
      sal.hidden = !sal.children.length; $('sal-nenhum').hidden = !!sal.children.length; $('bloco-sal').hidden = !lista.length;
      $('dias-registro').textContent = !lista.length ? '' : adolescente ? 'Contam só os dias com registro. O tempero não conta.' : 'Contam ' + r.dias_com_registro + (Number(r.dias_com_registro) === 1 ? ' dia' : ' dias') + ' com registro dos últimos 7. Dia sem registro fica fora da conta. O tempero não conta.';
      estado('conteudo');
    }
    function carregar() {
      estado('carregando'); $('acao').hidden = true;
      T.chamar('comida/nutrientes', { fim: DIA === HOJE ? '' : DIA }).then(function (r) {
        if (r.ok) { mostrar(r); return; }
        if (recusa(r)) return;
        estado('falhou', falhaDeRede(r) ? ERROS.sem_internet_acao : ERROS.erro); $('acao').hidden = false;
      });
    }
    $('tentar').addEventListener('click', carregar);
    carregar();
  }

  // =====================================================================================================
  // Produto do código (C4): ler o código pela câmera ou digitar, o produto com a tabela por porção, e "Salvar"
  // =====================================================================================================
  if (tela === 'C4') {
    var parametros = new URLSearchParams(location.search);
    var tipoC4 = TIPOS[parametros.get('tipo')] ? parametros.get('tipo') : (DIA === HOJE ? tipoPelaHora() : 'almoco');
    var voltarC2 = comDia('registrar.html');
    ['voltar', 'voltar-nao-achou', 'voltar-produto', 'buscar-nome', 'ir-busca'].forEach(function (id) { $(id).href = voltarC2; });
    if (aguardando() || !podeRegistrarNoDia) {
      if (aguardando()) vazio('aguardando');
      else { $('vazio-titulo').textContent = 'Esse dia já passou do prazo'; $('vazio-texto').textContent = 'Dá para registrar até 30 dias para trás.'; $('vazio-privacidade').hidden = true; estado('vazio'); $('acao').hidden = true; }
      return;
    }
    // A tentativa: cada abertura da câmera tem um número; o que chega de uma tentativa velha (a pessoa digitou e procurou
    // enquanto a câmera abria) é desligado e descartado.
    var campoCodigo = $('codigo'), produto = null, lendo = false, fluxo = null, relogioLeitura = null, tentativa = 0;

    // O código pelo dígito verificador (GS1), como o servidor (toada.codigo_valido): uma leitura torta não vira pedido.
    function codigoCerto(c) {
      c = String(c || '').replace(/[\s-]/g, '');
      if (!/^(\d{8}|\d{12,14})$/.test(c) || /^0+$/.test(c)) return '';
      var soma = 0;
      for (var i = 1; i < c.length; i++) soma += Number(c.charAt(c.length - 1 - i)) * (i % 2 ? 3 : 1);
      return (10 - soma % 10) % 10 === Number(c.charAt(c.length - 1)) ? c : '';
    }

    function ver(qual) {
      $('ver-ler').hidden = qual !== 'ler'; $('ver-nao-achou').hidden = qual !== 'nao-achou'; $('ver-produto').hidden = qual !== 'produto';
      $('procurar').hidden = qual !== 'ler'; $('ir-busca').hidden = qual !== 'nao-achou'; $('salvar').hidden = qual !== 'produto';
      document.title = (qual === 'produto' && produto ? produto.nome : 'Código de barras') + ' · Toada';
      window.scrollTo(0, 0);
    }

    // ---------- A câmera: a leitura é sozinha (jornadas.md, 3); a imagem nunca sai do aparelho ----------
    function pararCamera() {
      lendo = false; clearTimeout(relogioLeitura); tentativa++;
      if (fluxo) { fluxo.getTracks().forEach(function (t) { t.stop(); }); fluxo = null; }
      $('video').srcObject = null; $('leitor').hidden = true; $('leitor-dica').hidden = true;
    }
    function semCamera(texto) { pararCamera(); avisar('sem-camera', texto); }
    // O leitor em WebAssembly do próprio site (assets/leitor/), só quando a câmera abre.
    var leitor = null;
    function carregarLeitor() {
      if (leitor) return leitor;
      leitor = new Promise(function (ok, falha) {
        if (typeof window.BarcodeDetector === 'function') { ok(window.BarcodeDetector); return; }
        var s = document.createElement('script');
        s.src = new URL('../../assets/leitor/barcode-detector.js', location.href).href;   // C4 fica em app/comida/
        s.onload = function () {
          var api = window.BarcodeDetectionAPI;
          if (!api || !api.BarcodeDetector) { falha(); return; }
          var wasm = new URL('../../assets/leitor/zxing_reader.wasm', s.src).href;
          api.prepareZXingModule({ overrides: { locateFile: function (p, prefixo) { return /\.wasm$/.test(p) ? wasm : prefixo + p; } } });
          ok(api.BarcodeDetector);
        };
        s.onerror = falha;
        document.head.appendChild(s);
      });
      return leitor;
    }
    function abrirCamera() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { semCamera('Este navegador não abre a câmera aqui. Digite o código ou busque pelo nome.'); return; }
      var vez = ++tentativa; $('ler-de-novo').hidden = true;
      function velha(f) { if (vez === tentativa) return false; if (f) f.getTracks().forEach(function (t) { t.stop(); }); return true; }
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then(function (f) {
        if (velha(f)) return;
        fluxo = f; var v = $('video'); v.srcObject = f;
        $('leitor').hidden = false; $('leitor-dica').hidden = false; avisar('sem-camera', '');
        return v.play().then(function () { return carregarLeitor(); }).then(function (Detector) {
          if (velha(null)) return;
          var detector = new Detector({ formats: ['ean_13', 'ean_8', 'upc_a'] }), anterior = '';
          lendo = true;
          (function olhar() {
            if (!lendo) return;
            detector.detect(v).then(function (achados) {
              // O mesmo código em duas leituras seguidas, com o dígito verificador certo.
              var c = achados && achados.length ? codigoCerto(achados[0].rawValue) : '';
              if (c && c === anterior) { pararCamera(); procurar(c); return; }
              anterior = c;
              relogioLeitura = setTimeout(olhar, 200);
            }).catch(function () { relogioLeitura = setTimeout(olhar, 400); });
          })();
        });
      }).catch(function (e) {
        if (vez !== tentativa) return;
        semCamera(e && e.name === 'NotAllowedError'
          ? 'A câmera está bloqueada para o Toada. Para liberar: Ajustes › Safari › Câmera. Enquanto isso, digite o código ou busque pelo nome.'
          : 'Não deu para abrir a câmera. Digite o código ou busque pelo nome.');
      });
    }
    // Ao voltar do segundo plano, a câmera abre de novo se a pessoa ainda está lendo.
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { pararCamera(); return; }
      if (!produto && !$('ver-ler').hidden && $('procurando').hidden && $('sem-camera').hidden) abrirCamera();
    });
    $('ler-de-novo').addEventListener('click', function () { avisar('procurar-erro', ''); abrirCamera(); });
    window.addEventListener('pagehide', pararCamera);

    // ---------- Procurar o código (workflow 32) ----------
    var MOTIVOS = {
      codigo_invalido: 'Esse código não está certo. Confira os números e tente de novo.',
      ocupado: 'Muita gente lendo códigos agora. Tente de novo em um minuto, ou busque pelo nome.',
      fora_do_ar: 'O Open Food Facts não respondeu agora. Tente de novo em alguns minutos, ou busque pelo nome.',
    };
    function procurar(c) {
      avisar('procurar-erro', ''); T.tela.limparErro(campoCodigo);
      campoCodigo.value = c;
      $('procurando').hidden = false; T.tela.ocupado($('procurar'), true, 'Procurando');
      T.chamar('produto', { codigo: c }).then(function (r) {
        $('procurando').hidden = true; T.tela.ocupado($('procurar'), false);
        if (r.ok && r.achado && r.produto) { mostrarProduto(r.produto); return; }
        if (r.ok && r.achado === false) { ver('nao-achou'); return; }
        if (recusa(r)) return;
        if (r.motivo === 'codigo_invalido') { T.tela.mostrarErro(campoCodigo, MOTIVOS.codigo_invalido); campoCodigo.focus(); return; }
        $('ler-de-novo').hidden = !!fluxo || !$('sem-camera').hidden;   // a câmera fechou na leitura: dá para abrir de novo
        avisar('procurar-erro', MOTIVOS[r.motivo] || (falhaDeRede(r) ? 'Sem internet agora. O código precisa da conexão; confira e tente de novo.' : 'Não deu para procurar agora. Tente de novo.'));
      });
    }
    $('form-codigo').addEventListener('submit', function (e) {
      e.preventDefault();
      if ($('procurar').hasAttribute('aria-busy')) return;
      var c = codigoCerto(campoCodigo.value);
      if (!c) { T.tela.mostrarErro(campoCodigo, campoCodigo.value.trim() ? MOTIVOS.codigo_invalido : 'Digite os números do código.'); campoCodigo.focus(); return; }
      pararCamera(); procurar(c);
    });
    campoCodigo.addEventListener('input', function () { T.tela.limparErro(campoCodigo); });
    $('outro-codigo').addEventListener('click', function () { produto = null; campoCodigo.value = ''; ver('ler'); abrirCamera(); });

    // ---------- O produto (C4): a tabela por porção e "Quanto você comeu" ----------
    var escolha = null;   // { medida, quantidade }
    function gramasDaEscolha() {
      if (!escolha) return null;
      if (escolha.medida === 'g' || escolha.medida === 'ml') return escolha.quantidade;
      var m = (produto.medidas || []).filter(function (x) { return x.nome === escolha.medida; })[0];
      return m ? Number(m.gramas) * escolha.quantidade : null;
    }
    // "1 unidade (45 g)" (o rótulo), "meia porção (22,5 g)", "2 porções (90 g)", "150 g".
    function textoPorcao(q, medida, g) {
      var un = produto.liquido ? 'ml' : 'g';
      if (medida === 'g' || medida === 'ml') return quantia(q) + ' ' + medida;
      if (medida === 'porção' && q === 1 && produto.porcao && produto.porcao.rotulo) return produto.porcao.rotulo;
      return (q === 0.5 ? 'meia ' + medida : porcaoTexto(q, medida)) + ' (' + quantia(g) + ' ' + un + ')';
    }
    // A tabela da porção escolhida: a conta da tela, pelos números por 100 g do servidor (o servidor calcula de novo ao salvar).
    function desenharTabela() {
      var g = gramasDaEscolha(), p100 = produto.por_100 || {}, l = $('tabela'); l.textContent = '';
      $('t-porcao').textContent = g ? 'Na porção: ' + textoPorcao(escolha.quantidade, escolha.medida, g) : 'Na porção';
      [['kcal', 'Calorias', 'kcal', 0], ['proteina', 'Proteína', 'g', 1], ['carboidrato', 'Carboidrato', 'g', 1], ['gordura', 'Gordura', 'g', 1]].forEach(function (x) {
        if (!(x[0] in p100)) return;   // de 14 a 17, na gestação e com transtorno alimentar, o servidor não manda: sem lugar vazio
        var v = tem(p100[x[0]]) && g ? Number(p100[x[0]]) * g / 100 : null;
        var d = el('div', 'meta'), li = el('span', 'meta__linha');
        li.appendChild(el('span', 'meta__nome', x[1]));
        var val = el('span', 'meta__valor'); val.appendChild(el('span', 'num', v === null ? '—' : (x[3] ? fmt(0, 1)(v) : inteiro(v)))); val.appendChild(document.createTextNode(' ' + x[2]));
        li.appendChild(val); d.appendChild(li); l.appendChild(d);
      });
    }
    function opcao(rotulo, medida, quantidade, marcada) {
      var lb = el('label', 'opcao'), i = document.createElement('input');
      i.type = 'radio'; i.name = 'porcao'; i.checked = !!marcada;
      i.addEventListener('change', function () {
        $('outra-campo').hidden = medida !== null;
        if (medida === null) { escolha = null; $('outra').focus(); lerOutra(); return; }
        escolha = { medida: medida, quantidade: quantidade }; desenharTabela();
      });
      lb.appendChild(i); lb.appendChild(document.createTextNode(' ' + rotulo));
      return lb;
    }
    function lerOutra() {
      var n = Number(String($('outra').value).replace(/\D/g, ''));
      escolha = n >= 1 && n <= 3000 ? { medida: produto.liquido ? 'ml' : 'g', quantidade: n } : null;
      desenharTabela();
    }
    $('outra').addEventListener('input', function () { T.tela.limparErro($('outra')); lerOutra(); });
    function mostrarProduto(p) {
      produto = p;
      $('produto-nome').textContent = p.nome;
      $('produto-sub').textContent = (p.marca ? p.marca + '. ' : '') + 'Lido pelo código de barras' + (p.fonte === 'Open Food Facts' ? ', com a tabela do Open Food Facts.' : '.');
      $('produto-lupa').hidden = p.lupa_sodio !== true;
      var faltam = [], inc = (p.numeros || {}).incompleto || {};
      [['kcal', 'as calorias'], ['proteina', 'a proteína'], ['carboidrato', 'o carboidrato'], ['gordura', 'a gordura']].forEach(function (x) { if (inc[x[0]]) faltam.push(x[1]); });
      $('produto-incompleto').textContent = faltam.length ? 'O rótulo não traz ' + juntar(faltam) + ': fica sem esse número.' : '';
      $('produto-incompleto').hidden = !faltam.length;
      $('produto-credito').textContent = p.credito || ''; $('produto-credito').hidden = !p.credito;
      // As porções, três no máximo (uma linha de duas e "Outra" embaixo): meia e uma porção do rótulo, ou 100 g (ml);
      // a sugerida (a última que a pessoa usou) entra no lugar da primeira quando não é nenhuma delas.
      var s = p.sugestao || {}, f = $('porcoes'), un = p.liquido ? 'ml' : 'g';
      Array.prototype.slice.call(f.querySelectorAll('.opcao')).forEach(function (x) { x.remove(); });
      var lista = p.porcao ? [['Meia porção', 'porção', 0.5], ['1 porção', 'porção', 1]] : [['100 ' + un, un, 100]];
      if (s.medida && !lista.some(function (x) { return x[1] === s.medida && x[2] === Number(s.quantidade); })) {
        var sug = [porcaoTexto(Number(s.quantidade), s.medida), s.medida, Number(s.quantidade)];
        if (lista.length > 1) lista[0] = sug; else lista.unshift(sug);
      }
      escolha = { medida: s.medida || lista[0][1], quantidade: Number(s.quantidade) || lista[0][2] };
      lista.forEach(function (x) { f.appendChild(opcao(x[0], x[1], x[2], x[1] === escolha.medida && x[2] === escolha.quantidade)); });
      f.appendChild(opcao('Outra quantidade', null, null, false));
      $('outra-rotulo').textContent = produto.liquido ? 'Quantos ml' : 'Quantos gramas';
      $('outra-campo').hidden = true; $('outra').value = '';
      desenharTabela(); avisar('salvar-erro', '');
      ver('produto');
    }

    // ---------- Salvar: online grava e volta para Comida com o "Desfazer"; sem internet, entra na fila ----------
    $('salvar').addEventListener('click', function () {
      var b = this;
      if (b.hasAttribute('aria-busy') || !produto) return;
      if (!escolha) { T.tela.mostrarErro($('outra'), 'Diga quantos ' + (produto.liquido ? 'ml' : 'gramas') + ', de 1 a 3.000.'); $('outra').focus(); return; }
      var corpo = { tipo: tipoC4, comida_em: quando(tipoC4), origem: 'codigo', itens: [{ alimento_id: produto.alimento_id, medida: escolha.medida, quantidade: escolha.quantidade }] };
      var id = T.novoId(); corpo.id_local = id;
      T.tela.ocupado(b, true, 'Salvando'); avisar('salvar-erro', '');
      T.chamar('refeicao', corpo).then(function (r) {
        if (r.ok && r.refeicao && r.refeicao.id) { location.replace(comDia('index.html') + (DIA === HOJE ? '?' : '&') + 'salva=' + encodeURIComponent(r.refeicao.id)); return; }
        if (falhaDeRede(r) && r.status !== 401 && T.fila.adicionar('refeicao', corpo, id) >= 0) { location.replace(comDia('index.html') + (DIA === HOJE ? '?' : '&') + 'fila=' + encodeURIComponent(id)); return; }
        T.tela.ocupado(b, false);
        if (recusa(r)) { ver('ler'); return; }
        avisar('salvar-erro', r.motivo === 'hora_invalida' ? 'Esse dia já passou do prazo: dá para registrar até 30 dias para trás.' : 'Não deu para salvar agora. O produto continua aqui; tente de novo.');
      });
    });

    estado('conteudo');
    ver('ler');
    var lido = codigoCerto(parametros.get('codigo'));
    if (lido) procurar(lido); else abrirCamera();
  }
  // =====================================================================================================
  // Refeição (C6): ver, mudar e apagar, com o "Desfazer"
  // =====================================================================================================
  if (tela === 'C6') {
    var idRef = new URLSearchParams(location.search).get('id') || '';
    var itensC6 = null, refeicao = null, trocandoC6 = -1, apagando = null;
    var COMO = { busca: 'pela busca', repetir: 'repetindo uma refeição', codigo: 'pelo código de barras', foto: 'pela foto', texto: 'pelo que você escreveu', voz: 'pela voz', conversa: 'pela conversa com a Dani' };
    function verC6(qual) {
      var busca = qual === 'busca';
      $('ver-refeicao').hidden = busca; $('ver-busca').hidden = !busca;
      $('salvar').hidden = busca || !!apagando; $('voltar-comida').hidden = busca || !apagando; $('buscar').hidden = !busca;
      window.scrollTo(0, 0);
    }
    var buscaC6 = Busca(function (a) {
      var it = itemDaBusca(a);
      if (trocandoC6 >= 0) itensC6.trocarPor(trocandoC6, it); else itensC6.acrescentar(it);
      trocandoC6 = -1; buscaC6.limpar(); history.back();
    });
    window.addEventListener('popstate', function () { fecharFolha(); if (!$('ver-busca').hidden) verC6('refeicao'); });
    function abrirBusca(k) { trocandoC6 = k; history.pushState({ vista: 'busca' }, ''); verC6('busca'); buscaC6.campo.focus(); }
    $('voltar-busca').addEventListener('click', function (e) { e.preventDefault(); history.back(); });
    $('acrescentar').addEventListener('click', function () { abrirBusca(-1); });

    function mostrarC6(rf) {
      refeicao = rf;
      var nome = nomeTipo(rf.tipo);
      $('titulo').textContent = nome; document.title = nome + ' · Toada'; $('voltar-busca-nome').textContent = nome;
      $('voltar').href = 'index.html' + (rf.dia && rf.dia !== HOJE ? '?dia=' + rf.dia : '');
      $('voltar-comida').href = $('voltar').getAttribute('href');
      $('como').textContent = 'Registrado às ' + hora(rf.comida_em) + ' ' + (COMO[rf.origem] || 'no Toada') + '. Mude a porção de cada item com o “−” e o “+”.';
      if (!itensC6) itensC6 = Itens({ trocar: abrirBusca, manterUm: true });
      itensC6.por((rf.itens || []).map(itemDoServidor), rf.total);
      estado('conteudo'); $('acao').hidden = false; verC6('refeicao');
    }
    function carregarC6() {
      if (!/^[0-9a-f-]{36}$/i.test(idRef)) { vazio('refeicao_invalida'); return; }
      estado('carregando'); $('acao').hidden = true;
      T.chamar('refeicao/ver', { id: idRef }).then(function (r) {
        if (r.ok && r.refeicao) { mostrarC6(r.refeicao); return; }
        if (recusa(r)) return;
        estado('falhou', falhaDeRede(r) ? ERROS.sem_internet_acao : ERROS.erro);
      });
    }
    $('salvar').addEventListener('click', function () {
      var b = this; if (b.hasAttribute('aria-busy') || !refeicao) return;
      T.tela.ocupado(b, true, 'Salvando'); avisar('salvar-erro', '');
      T.chamar('refeicao/mudar', { id: refeicao.id, itens: itensC6.pedido() }).then(function (r) {
        if (r.ok) { location.href = $('voltar').getAttribute('href'); return; }
        T.tela.ocupado(b, false);
        if (recusa(r)) return;
        // Mudar não entra na fila: sem internet, a tela diz e o botão tenta de novo (voz.md, 6.5).
        avisar('salvar-erro', falhaDeRede(r) ? ERROS.sem_internet_acao : 'Não deu para salvar agora. As mudanças continuam aqui; tente de novo.');
      });
    });
    // Apagar: no fim e separado, sem confirmação, com o "Desfazer" (arvore.md, C6). A cópia fica só na memória da tela.
    $('apagar').addEventListener('click', function () {
      var b = this; if (b.hasAttribute('aria-busy') || !refeicao) return;
      T.tela.ocupado(b, true, 'Apagando'); avisar('salvar-erro', '');
      T.chamar('refeicao/apagar', { id: refeicao.id }).then(function (r) {
        T.tela.ocupado(b, false);
        if (r.ok) {
          apagando = r.desfazer || {};
          $('conteudo').hidden = true; $('apagada').hidden = false; verC6('refeicao');
          var podeDesfazer = Array.isArray(apagando.itens) && apagando.itens.length > 0 && dentroDoPrazo(apagando.comida_em);
          $('apagada-texto').textContent = textoApagada(podeDesfazer, apagando);
          idDesfazer = T.novoId();
          recado(feito(refeicao.tipo, 'apagad'), podeDesfazer ? desfazerApagar : null);
          return;
        }
        if (recusa(r)) return;
        avisar('salvar-erro', falhaDeRede(r) ? ERROS.sem_internet_acao : ERROS.fazer);
      });
    });
    // O que a tela diz depois de apagar: o item cujo alimento saiu da base não volta pelo "Desfazer" (sql/026,
    // "descartados"), e a tela diz qual, pelo nome; sem nenhum item que volte, não há "Desfazer".
    function textoApagada(podeDesfazer, copia) {
      var fora = (Array.isArray(copia.descartados) ? copia.descartados : []).map(function (d) { return d && d.nome ? '“' + d.nome + '”' : ''; }).filter(Boolean);
      var nomes = fora.length > 1 ? fora.slice(0, -1).join(', ') + ' e ' + fora[fora.length - 1] : fora[0];
      if (!podeDesfazer) {
        var semItens = !(Array.isArray(copia.itens) && copia.itens.length);
        return 'Ela saiu do seu dia.' + (semItens && fora.length ? (fora.length > 1 ? ' Não dá para desfazer: os itens saíram da base de alimentos.' : ' Não dá para desfazer: o item saiu da base de alimentos.') : '');
      }
      return 'Ela saiu do seu dia. Para voltar com ela, toque em “Desfazer”.' + (fora.length
        ? ' ' + nomes + (fora.length > 1 ? ' não voltam: saíram da base de alimentos.' : ' não volta: saiu da base de alimentos.') : '');
    }
    var idDesfazer = null;   // um id_local só para todas as tentativas do mesmo "Desfazer"
    function desfazerApagar() {
      var corpo = { id_local: idDesfazer, tipo: apagando.tipo, comida_em: apagando.comida_em, origem: apagando.origem || 'busca', itens: apagando.itens };
      T.chamar('refeicao', corpo).then(function (r) {
        if (r.ok && r.refeicao && r.refeicao.id) { location.replace('refeicao.html?id=' + encodeURIComponent(r.refeicao.id)); return; }
        recado(falhaDeRede(r) ? ERROS.sem_internet_acao : ERROS.desfazer, desfazerApagar);
      });
    }
    if (aguardando()) { vazio('aguardando'); return; }
    $('falhou').appendChild((function () { var b = el('button', 'botao botao--texto', 'Tentar de novo'); b.type = 'button'; b.addEventListener('click', carregarC6); return b; })());
    carregarC6();
  }

  // =====================================================================================================
  // Água e sal (C7)
  // =====================================================================================================
  if (tela === 'C7') {
    var dadosAgua = null, corrigindo = null;
    $('voltar').href = comDia('index.html');
    function linhaRegistro(x) {
      var b = el('button', 'linha'); b.type = 'button';
      b.appendChild(icone('i-drop', 'linha__icone'));
      var tx = el('span', 'linha__texto'), ti = el('span', 'linha__titulo');
      ti.appendChild(el('span', 'num', inteiro(x.ml))); ti.appendChild(document.createTextNode(' ml'));
      tx.appendChild(ti); tx.appendChild(el('span', 'linha__sub', hora(x.bebido_em) + (x.naFila ? ' · espera a conexão' : '')));
      b.appendChild(tx);
      if (x.naFila) b.setAttribute('aria-disabled', 'true');
      else {
        b.appendChild(icone('i-pencil-simple', 'linha__fim'));
        b.setAttribute('aria-label', 'Corrigir: ' + inteiro(x.ml) + ' ml às ' + hora(x.bebido_em));
        b.addEventListener('click', function () { abrirCorrigir(x); });
      }
      return b;
    }
    var filaLocal = [];   // o que entrou na fila nesta tela, para a soma da tela (some quando sobe)
    function mostrarC7(r) {
      dadosAgua = r;
      var hoje = DIA === HOJE, ml = Number(r.ml) || 0;
      filaLocal = filaLocal.filter(function (f) { return T.fila.tem(f.idFila); });   // o que subiu já vem do servidor
      filaLocal.forEach(function (f) { ml += f.ml; });
      $('t-agua').textContent = hoje ? 'Água de hoje' : 'Água';
      $('t-reg').textContent = hoje ? 'Registros de hoje' : 'Registros';
      $('t-sal').textContent = hoje ? 'Sal de hoje' : 'Sal';
      var mt = $('meta-agua'); mt.textContent = '';
      if (tem(r.meta_l)) mt.appendChild(linhaMeta('Água', fmt(1, 2)(ml / 1000), fmt(1, 1)(r.meta_l), 'L', ml / 10 / Number(r.meta_l), hoje ? '../pq.html?numero=agua&de=agua' : null));
      else mt.appendChild(linhaMeta('Água', ml < 1000 ? inteiro(ml) : fmt(1, 1)(ml / 1000), null, ml < 1000 ? 'ml' : 'L', null, null));
      $('sem-meta').hidden = r.sem_meta !== 'doenca_renal';
      $('lista-porque').hidden = !hoje || !tem(r.meta_l);
      var reg = $('registros'); reg.textContent = '';
      (r.registros || []).concat(filaLocal).forEach(function (x) { reg.appendChild(linhaRegistro(x)); });
      reg.hidden = !reg.children.length; $('sem-registros').hidden = !!reg.children.length;
      // O sal pela lupa, pelo nome e quantas vezes; nunca o número de mg fora do Modo profissional (DEC-064).
      var sal = $('sal'); sal.textContent = '';
      ((r.sal || {}).lupa || []).forEach(function (s) {
        var d = el('div', 'linha'); d.appendChild(icone('i-warning', 'linha__icone'));
        var tx = el('span', 'linha__texto'); tx.appendChild(el('span', 'linha__titulo', s.nome));
        tx.appendChild(el('span', 'linha__sub', 'Alto em sódio na lupa · ' + (Number(s.vezes) === 1 ? '1 vez' : inteiro(s.vezes) + ' vezes')));
        d.appendChild(tx); sal.appendChild(d);
      });
      sal.hidden = !sal.children.length; $('sal-nenhum').hidden = !!sal.children.length;
      var rec = Number(r.recipiente_ml) || 250;
      $('mais-agua').querySelector('[data-rotulo]').textContent = '+ água (' + agua(rec) + ')'; delete $('mais-agua').dataset.texto;
      estado('conteudo'); $('acao').hidden = !podeRegistrarNoDia; $('mais-agua').hidden = false; $('tentar').hidden = true;
      $('outra').hidden = !podeRegistrarNoDia;
    }
    function carregarC7() {
      estado('carregando'); $('acao').hidden = true;
      T.chamar('agua/dia', { dia: DIA === HOJE ? '' : DIA }).then(function (r) {
        if (r.ok && Array.isArray(r.registros)) { mostrarC7(r); return; }
        if (recusa(r)) return;
        estado('falhou', falhaDeRede(r) ? ERROS.sem_internet : ERROS.erro);
        $('acao').hidden = false; $('mais-agua').hidden = true; $('tentar').hidden = false;
      });
    }
    var bebidoEm = function () { return DIA === HOJE ? new Date().toISOString() : DIA + 'T12:00:00-03:00'; };
    // "+ água" e "Outra quantidade": grava e mostra o "Desfazer"; sem internet, entra na fila com o id_local.
    function registrarAgua(ml, botao, depois) {
      if (botao.hasAttribute('aria-busy') || !dadosAgua) return;
      var corpo = { ml: ml, bebido_em: bebidoEm() }, id = T.novoId();
      corpo.id_local = id;
      T.tela.ocupado(botao, true, 'Registrando'); avisar('agua-erro', '');
      var antes = (dadosAgua.registros || []).map(function (x) { return x.id; });
      T.chamar('agua', corpo).then(function (r) {
        T.tela.ocupado(botao, false);
        if (r.ok && Array.isArray(r.registros)) {
          var novo = r.registros.filter(function (x) { return antes.indexOf(x.id) < 0; })[0];
          mostrarC7(r); if (depois) depois();
          recado(agua(novo ? novo.ml : ml) + ' de água.', novo ? function () { apagarAgua(novo.id, true); } : null);
          return;
        }
        if (falhaDeRede(r) && r.status !== 401 && T.fila.adicionar('agua', corpo, id) >= 0) {
          var f = { ml: ml, bebido_em: corpo.bebido_em, naFila: true, idFila: id };
          filaLocal.push(f); mostrarC7(dadosAgua); if (depois) depois();
          recado('Sem internet agora. A água fica guardada aqui e sobe quando a conexão voltar.', function () {
            if (T.fila.tirar(id)) { filaLocal.splice(filaLocal.indexOf(f), 1); mostrarC7(dadosAgua); tirarRecado(); return; }
            recado('A água já subiu. Para tirar, toque no registro e em "Apagar registro".', null); carregarC7();
          });
          return;
        }
        if (recusa(r)) return;
        avisar('agua-erro', r.motivo === 'quantidade_invalida' ? 'Escreva de 10 a 2.000 ml.' : 'Não deu para registrar agora. Tente de novo.');
      });
    }
    $('mais-agua').addEventListener('click', function () { registrarAgua(Number(dadosAgua && dadosAgua.recipiente_ml) || 250, this); });
    var mlValido = function (campo) {
      var v = Number(String(campo.value).replace(/\./g, '').trim());
      if (!campo.value.trim() || !isFinite(v) || v < 10 || v > 2000) { T.tela.mostrarErro(campo, 'Escreva de 10 a 2.000 ml.'); campo.focus(); return null; }
      return Math.round(v);
    };
    $('outra').addEventListener('click', function () {
      var ab = this.getAttribute('aria-expanded') === 'true';
      this.setAttribute('aria-expanded', String(!ab)); $('form-outra').hidden = ab; if (!ab) $('outra-ml').focus();
    });
    $('outra-ml').addEventListener('input', function () { T.tela.limparErro(this); });
    $('form-outra').addEventListener('submit', function (e) {
      e.preventDefault(); var v = mlValido($('outra-ml')); if (v === null) return;
      registrarAgua(v, $('outra-registrar'), function () { $('outra-ml').value = ''; $('form-outra').hidden = true; $('outra').setAttribute('aria-expanded', 'false'); });
    });
    // Corrigir e apagar um registro (a folha). Não entram na fila: sem internet, a folha diz.
    function abrirCorrigir(x) {
      corrigindo = x; $('corrigir-ml').value = String(x.ml); T.tela.limparErro($('corrigir-ml'));
      $('folha-agua-titulo').textContent = 'Corrigir o registro das ' + hora(x.bebido_em);
      abrirFolha('folha-agua', $('corrigir-ml'));
    }
    $('corrigir-ml').addEventListener('input', function () { T.tela.limparErro(this); });
    $('corrigir-fechar').addEventListener('click', fecharFolha);
    $('folha-agua').addEventListener('click', function (e) { if (e.target === this) fecharFolha(); });
    $('form-corrigir').addEventListener('submit', function (e) {
      e.preventDefault(); var b = $('corrigir-salvar'); if (b.hasAttribute('aria-busy') || !corrigindo) return;
      var v = mlValido($('corrigir-ml')); if (v === null) return;
      T.tela.ocupado(b, true, 'Salvando');
      T.chamar('agua/mudar', { id: corrigindo.id, ml: v }).then(function (r) {
        T.tela.ocupado(b, false);
        if (r.ok && Array.isArray(r.registros)) { fecharFolha(); mostrarC7(r); recado('Registro corrigido: ' + agua(v) + '.', null); return; }
        if (recusa(r)) { fecharFolha(); return; }
        T.tela.mostrarErro($('corrigir-ml'), falhaDeRede(r) ? ERROS.sem_internet_acao : 'Não deu para salvar agora. Tente de novo.');
      });
    });
    function apagarAgua(id, doRecado) {
      var b = $('corrigir-apagar');
      if (!doRecado) T.tela.ocupado(b, true, 'Apagando');
      T.chamar('agua/apagar', { id: id }).then(function (r) {
        if (!doRecado) T.tela.ocupado(b, false);
        if (r.ok && Array.isArray(r.registros)) {
          fecharFolha(); mostrarC7(r);
          if (doRecado) { tirarRecado(); return; }
          var copia = r.desfazer && dentroDoPrazo(r.desfazer.bebido_em) ? r.desfazer : null, idCopia = T.novoId();
          recado('Registro apagado.', copia ? function () {
            var corpo = { id_local: idCopia, ml: copia.ml, bebido_em: copia.bebido_em };
            T.chamar('agua', corpo).then(function (x) {
              if (x.ok && Array.isArray(x.registros)) { mostrarC7(x); tirarRecado(); return; }
              recado(falhaDeRede(x) ? ERROS.sem_internet_acao : ERROS.desfazer, null);
            });
          } : null);
          return;
        }
        if (recusa(r)) { fecharFolha(); return; }
        if (doRecado) { recado(falhaDeRede(r) ? ERROS.sem_internet_acao : ERROS.desfazer, function () { apagarAgua(id, true); }); return; }
        T.tela.mostrarErro($('corrigir-ml'), falhaDeRede(r) ? ERROS.sem_internet_acao : ERROS.fazer);
      });
    }
    $('corrigir-apagar').addEventListener('click', function () { if (corrigindo && !this.hasAttribute('aria-busy')) apagarAgua(corrigindo.id, false); });
    if (aguardando()) { vazio('aguardando'); return; }
    $('tentar').addEventListener('click', carregarC7);
    carregarC7();
  }

  // =====================================================================================================
  // Preferências de comida (V4)
  // =====================================================================================================
  if (tela === 'V4') {
    var escolhasGuardadas = [];
    var ESCOLHAS = ['vegetariano', 'vegano', 'sem_carne_vermelha'];
    function marcaExtra(valor) {
      // Uma restrição que veio de outro lugar (a conversa, depois) fica na tela, marcada, para não sumir ao salvar.
      var l = el('label', 'opcao'), i = el('input'); i.type = 'checkbox'; i.name = 'rest'; i.value = valor;
      l.appendChild(i); l.appendChild(document.createTextNode(' ' + valor.charAt(0).toUpperCase() + valor.slice(1))); $('restricoes').appendChild(l); return i;
    }
    function mostrarV4(r) {
      var rest = (r.restricoes || []).map(function (x) { return String(x); });
      rest.forEach(function (x) {
        var i = document.querySelector('input[name="rest"][value="' + CSS.escape(x.toLowerCase()) + '"]') || marcaExtra(x);
        i.checked = true;
      });
      var esc = r.escolhas_alimentares || [];
      escolhasGuardadas = esc.filter(function (x) { return ESCOLHAS.indexOf(x) < 0; });
      var e1 = esc.filter(function (x) { return ESCOLHAS.indexOf(x) >= 0; })[0] || '';
      document.querySelector('input[name="esc"][value="' + e1 + '"]').checked = true;
      $('naogosta').value = (r.nao_gosta || []).join(', ');
      $('copo').value = tem(r.recipiente_ml) ? String(r.recipiente_ml) : '';
      estado('conteudo'); $('acao').hidden = false;
    }
    function carregarV4() {
      estado('carregando'); $('acao').hidden = true;
      T.chamar('comida/preferencias', {}).then(function (r) {
        if (r.ok) { mostrarV4(r); return; }
        if (recusa(r)) return;
        estado('falhou', falhaDeRede(r) ? ERROS.sem_internet_acao : ERROS.erro);
      });
    }
    ['naogosta', 'copo'].forEach(function (id) { $(id).addEventListener('input', function () { T.tela.limparErro(this); $('salvo').hidden = true; }); });
    $('form-preferencias').addEventListener('change', function () { $('salvo').hidden = true; });
    $('form-preferencias').addEventListener('submit', function (e) {
      e.preventDefault();
      var b = $('salvar'); if (b.hasAttribute('aria-busy')) return;
      avisar('salvar-erro', ''); $('salvo').hidden = true;
      var nao = $('naogosta').value.split(',').map(function (x) { return x.trim().replace(/\s+/g, ' '); }).filter(Boolean);
      if (nao.length > 30) { T.tela.mostrarErro($('naogosta'), 'Até 30 itens, separados por vírgula.'); $('naogosta').focus(); return; }
      if (nao.some(function (x) { return x.length > 60; })) { T.tela.mostrarErro($('naogosta'), 'Cada item com até 60 letras.'); $('naogosta').focus(); return; }
      var copo = $('copo').value.replace(/\./g, '').trim(), ml = null;
      if (copo) {
        ml = Number(copo);
        if (!isFinite(ml) || ml < 50 || ml > 2000) { T.tela.mostrarErro($('copo'), 'Escreva de 50 a 2.000 ml, ou deixe vazio para 250 ml.'); $('copo').focus(); return; }
        ml = Math.round(ml);
      }
      var esc = (document.querySelector('input[name="esc"]:checked') || {}).value || '';
      var dados = {
        restricoes: [].map.call(document.querySelectorAll('input[name="rest"]:checked'), function (i) { return i.value; }),
        escolhas_alimentares: (esc ? [esc] : []).concat(escolhasGuardadas),
        nao_gosta: nao, recipiente_ml: ml,
      };
      T.tela.ocupado(b, true, 'Salvando');
      T.chamar('comida/preferencias/salvar', dados).then(function (r) {
        T.tela.ocupado(b, false);
        if (r.ok) { $('salvo').hidden = false; return; }
        if (recusa(r)) return;
        avisar('salvar-erro', falhaDeRede(r) ? ERROS.sem_internet_acao : r.motivo === 'recipiente_invalido' ? 'Escreva de 50 a 2.000 ml, ou deixe vazio para 250 ml.'
          : r.motivo === 'nao_gosta_invalido' ? 'Até 30 itens em "Não gosta de", com até 60 letras cada.' : 'Não deu para salvar agora. Tente de novo.');
      });
    });
    if (aguardando()) { vazio('aguardando'); return; }
    $('falhou').appendChild((function () { var b = el('button', 'botao botao--texto', 'Tentar de novo'); b.type = 'button'; b.addEventListener('click', carregarV4); return b; })());
    carregarV4();
  }
})();
