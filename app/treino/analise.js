/*
  Treino › Análise do treino (T11; DEC-088 e DEC-305 do toada-sistema). Abre com ?atividade=<id> e fala com o
  workflow 48 (treino/analise), sempre com a sessão. A primeira vez, a Dani escreve (até 60 s); depois, vem pronta.
  Nada do que vem do servidor vai para o HTML como código: só textContent.
*/
(function () {
  var T = window.Toada;
  var $ = function (id) { return document.getElementById(id); };
  if (!T.sessao()) { T.sessaoAcabou(); return; }
  var id = new URLSearchParams(location.search).get('atividade') || '';
  if (history.length > 1) $('voltar').addEventListener('click', function (e) { e.preventDefault(); history.back(); });

  var TEXTOS = {
    sem_internet: 'Sem internet agora. Confira a conexão e tente de novo.',
    em_preparo: 'A análise do treino ainda está sendo preparada. Os números do treino continuam no Treino.',
    nao_encontrado: 'Não achei este treino. Ele pode ter sido apagado.',
    pedido_invalido: 'Não achei este treino. Ele pode ter sido apagado.',
    sem_conta: 'A sua conta ainda não está aberta para a análise do treino.',
    erro: 'Não deu para abrir a análise agora. Tente de novo.',
  };
  // O sinal de risco (a observação contou dor no peito, por exemplo) é o aviso de risco, anunciado na hora.
  function avisar(texto, risco) {
    // O papel e a classe antes do texto: o leitor de tela anuncia o alerta quando o texto entra.
    var a = $('aviso'); a.className = 'aviso ' + (risco ? 'aviso--risco' : 'aviso--atencao'); a.setAttribute('role', risco ? 'alert' : 'status');
    a.querySelector('[data-texto]').textContent = texto || ''; a.hidden = !texto;
  }
  function num(n, casas) { return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: casas || 0 }).format(n); }
  function linha(titulo, sub) {
    var d = document.createElement('div'); d.className = 'linha';
    var t = document.createElement('span'); t.className = 'linha__texto';
    var a = document.createElement('span'); a.className = 'linha__titulo'; a.textContent = titulo;
    var b = document.createElement('span'); b.className = 'linha__sub'; b.textContent = sub;
    t.appendChild(a); t.appendChild(b); d.appendChild(t); return d;
  }

  function mostrar(r) {
    $('analise').removeAttribute('aria-busy');
    var p = r && r.ok ? r.pronta : null;
    if (!p || !p.texto) {
      $('o-que-foi').textContent = '';
      avisar((r && r.texto) || TEXTOS[r && r.motivo] || TEXTOS.erro, r && r.motivo === 'sinal_de_risco');
      // Só vale tentar de novo quando a falha é passageira.
      $('acao').hidden = !(r && ['sem_internet', 'erro', 'nao_consegui'].indexOf(r.motivo) >= 0);
      return;
    }
    avisar(''); $('acao').hidden = true;
    var t = p.texto, g = p.regras || {};
    $('o-que-foi').textContent = t.o_que_foi || '';
    var mud = Array.isArray(t.mudou) ? t.mudou : [];
    var ul = $('mudou'); ul.textContent = '';
    mud.forEach(function (m) { var li = document.createElement('li'); li.textContent = String(m); ul.appendChild(li); });
    var n = g.parecidas && Number(g.parecidas.quantas);
    $('comparada').textContent = n > 0 ? 'Comparada com ' + num(n) + (n === 1 ? ' sessão parecida' : ' sessões parecidas') + ' dos últimos ' + num(g.parecidas.dias) + ' dias.' : 'Ainda não tenho treinos parecidos para comparar. A partir do próximo, eu comparo.';
    $('mudou-bloco').hidden = false;
    $('explica').textContent = t.explica || ''; $('explica-bloco').hidden = !t.explica;
    $('fazer').textContent = t.fazer || ''; $('fazer-bloco').hidden = !t.fazer;
    // As calorias só vêm para quem tem 18 anos ou mais (o servidor nem manda de 14 a 17): os dois números, com a fonte.
    var c = g.sessao && g.sessao.calorias, lista = $('gasto'); lista.textContent = '';
    if (c && typeof c.toada === 'number') lista.appendChild(linha(num(c.toada) + ' kcal', 'Calorias do treino · Toada'));
    if (c && typeof c.relogio === 'number') lista.appendChild(linha(num(c.relogio) + ' kcal', 'Calorias do treino · Polar'));
    $('gasto-bloco').hidden = !lista.firstChild;
    $('rodape').hidden = false;
  }

  function carregar() {
    $('analise').setAttribute('aria-busy', 'true'); $('acao').hidden = true; avisar('');
    $('o-que-foi').textContent = 'Escrevendo a análise…';
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) { mostrar({ ok: false, motivo: 'nao_encontrado' }); return; }
    T.chamar('treino/analise', { atividade_id: id }, { espera: 60000 }).then(mostrar);
  }
  $('tentar').addEventListener('click', carregar);
  carregar();
})();
