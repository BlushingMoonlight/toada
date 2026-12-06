/*
  Toada — o motor do Começo (entrega 1, PR 7; DEC-133 no toada-sistema).
  Calcula no próprio aparelho a proposta do passo 14: o gasto do dia, as metas e a primeira semana de treino (um modelo
  pronto, sem IA). Nada sai do aparelho aqui (entrada.md: "Nada sai do aparelho antes da conta").
  As regras são as dos protocolos do toada-sistema, que mandam nos números (rascunho até o CRN e o CREF assinarem):
  - gasto e metas de adultos: conhecimento/nutricao/necessidades.md (regras 1, 2, 4, 5 e 6);
  - água: conhecimento/nutricao/hidratacao-sodio.md (regra 1); doença renal e gestação: condicoes-especiais.md;
  - 14 a 17 anos: conhecimento/nutricao/adolescentes.md e conhecimento/treino/adolescentes.md (sem calorias à vista,
    sem déficit, proteína 1,2 g/kg);
  - a semana: conhecimento/treino/divisoes-por-dias.md, corrida.md e bike.md (seção 4, a primeira semana) e
    concorrente.md (a perna leve antes do treino longo).
  O que este arquivo nunca faz: déficit de 14 a 17, na gestação, com doença renal, insulina, transtorno alimentar,
  remédio para emagrecer ou IMC abaixo de 18,5; calorias à vista de 14 a 17, na gestação ou com transtorno alimentar;
  proteína ou água com doença renal; plano com a triagem pedindo cuidado (aí, nada de proposta).
  Funciona no navegador (window.ToadaMotor) e no Node (module.exports), para os testes.
*/
(function (raiz) {
  'use strict';

  var TRIAGEM = ['dor_peito', 'tontura_desmaio', 'problema_coracao', 'pressao_sem_controle', 'medico_evitar',
    'osso_articulacao', 'outra_cronica', 'remedio_cronico'];   // as situações 1 a 8 (a 9, doença renal, não pede liberação)

  // A data de hoje no fuso de Brasília, como o servidor (toada.faixa_etaria).
  function hojeBrasilia(agora) {
    var d = new Date((agora || new Date()).getTime() - 3 * 3600 * 1000);
    return { a: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
  }
  // "1994-03-12" → anos completos hoje.
  function idade(nascimento, agora) {
    var p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nascimento || '');
    if (!p) return null;
    var h = hojeBrasilia(agora);
    var anos = h.a - Number(p[1]);
    if (h.m < Number(p[2]) || (h.m === Number(p[2]) && h.d < Number(p[3]))) anos--;
    return anos;
  }
  function faixa(nascimento, agora) {
    var i = idade(nascimento, agora);
    if (i === null) return null;
    return i >= 18 ? '18+' : i >= 14 ? '14-17' : 'menos_de_14';
  }

  // A triagem pede cuidado: alguma situação de 1 a 8, ou a gestação (DEC-131).
  function pedeLiberacao(s) {
    if (!s) return false;
    return TRIAGEM.some(function (k) { return s[k] === true; }) || (s.gestacao && s.gestacao !== 'nao');
  }
  // O modo cuidado: pediu liberação e a pessoa ainda não tem (entrada.md, passo 12).
  function modoCuidado(c) { return pedeLiberacao(c.saude) && (c.saude || {}).liberacao_medica !== 'tem'; }

  // O que o motor nunca propõe para esta pessoa (o mesmo que toada.restricoes, no servidor, sql/008).
  function restricoes(c, agora) {
    var f = faixa(c.data_nascimento, agora);
    var s = c.saude || {}, a = c.antes || {}, corpo = c.corpo || {};
    var gest = !!(s.gestacao && s.gestacao !== 'nao');
    var renal = s.doenca_renal === true, coracao = s.problema_coracao === true;
    var insulina = a.diabetes_insulina === 'sim', ta = a.historico_ta === 'sim', remedio = a.remedio_emagrecer === 'sim';
    var imc = corpo.peso_kg && corpo.altura_cm ? corpo.peso_kg / Math.pow(corpo.altura_cm / 100, 2) : null;
    var adolescente = f === '14-17';
    return {
      faixa_etaria: f,
      adolescente: adolescente,
      // O problema no coração (triagem 3), mesmo com a liberação, entra no limite 11 (necessidades.md, condicoes-especiais.md).
      sem_deficit: adolescente || gest || renal || coracao || insulina || ta || remedio || (imc !== null && imc < 18.5),
      sem_calorias_a_vista: adolescente || gest || ta,
      sem_meta_proteina_agua: renal,
      sem_proteina_alta: gest || renal || coracao || insulina,
      gestacao: gest, renal: renal, insulina: insulina, ta: ta, remedio: remedio,
      prefere_nao_dizer: ['diabetes_insulina', 'remedio_emagrecer', 'historico_ta'].some(function (k) { return a[k] === 'nao_dizer'; }),
      modo_cuidado: modoCuidado(c),
    };
  }

  var FATOR_ROTINA = { sentado: 1.2, em_pe: 1.3, bracal: 1.4 };   // necessidades.md, regra 2 (o fator baixo de propósito)

  // Gasto em repouso (Mifflin-St Jeor, necessidades.md, regra 1); "prefiro não dizer" usa a média das duas.
  function repouso(sexo, peso, altura, anos) {
    var base = 10 * peso + 6.25 * altura - 5 * anos;
    return base + (sexo === 'masculino' ? 5 : sexo === 'feminino' ? -161 : -78);
  }

  // A água do dia (hidratacao-sodio.md, regra 1; de 14 a 17, a mesma, adolescentes.md, seção 4): 35 mL por kg, presa
  // na faixa do sexo; sem peso, o começo da faixa. Arredonda para baixo, de 0,1 em 0,1 L.
  function agua(sexo, peso) {
    var min = sexo === 'masculino' ? 2.5 : 2.0, max = sexo === 'masculino' ? 3.7 : 2.7;
    var litros = peso ? Math.min(max, Math.max(min, peso * 0.035)) : min;
    return Math.floor(litros * 10 + 1e-9) / 10;
  }

  // As metas do passo 14. Devolve só o que pode aparecer; o que falta vem como null, com o porquê em "texto".
  function metas(c, agora) {
    var r = restricoes(c, agora);
    var corpo = c.corpo || {};
    var peso = Number(corpo.peso_kg) || null, altura = Number(corpo.altura_cm), anos = idade(c.data_nascimento, agora);
    var m = { restricoes: r, gasto: null, calorias: null, proteina: null, agua: null, refeicoes: null, textos: [] };

    if (r.adolescente) {
      // De 14 a 17: proteína, refeições e água; nunca calorias à vista, nunca déficit (DEC-012, DEC-063).
      m.refeicoes = 4;   // distribuicao-refeicoes.md: sem informação, 4 ocasiões
      if (!r.sem_meta_proteina_agua) {
        m.proteina = peso ? Math.round(1.2 * peso) : null;
        m.agua = agua(corpo.sexo_calculo, peso);
      }
      m.textos.push(peso ? 'Sem conta de calorias: nessa idade, o foco é comer bem nas refeições e ter energia para a escola e o treino.'
        : 'Amanhã a Dani pergunta o seu peso. Até lá, a meta de proteína espera.');
      if (r.renal) m.textos.push('Antes de mudar o que você come, fale com o seu médico. Por isso, eu não sugiro sal nem proteína alta para você.');
      return m;
    }

    if (peso) {
      var emRepouso = repouso(corpo.sexo_calculo, peso, altura, anos);
      var gasto = emRepouso * (FATOR_ROTINA[c.rotina_trabalho] || 1.2);
      var meta = gasto, emDeficit = false;
      if (c.objetivo === 'perder_gordura' && !r.sem_deficit) {
        // Ritmo padrão "devagar": 0,5% do peso por semana; o déficit no máximo o menor entre 25% do gasto e 750 kcal;
        // a meta nunca abaixo do piso (o maior entre 1.200 ou 1.500 kcal e o gasto em repouso).
        var deficit = Math.min(0.005 * peso * 7700 / 7, 0.25 * gasto, 750);
        var piso = Math.max(corpo.sexo_calculo === 'feminino' ? 1200 : 1500, emRepouso);
        meta = Math.max(gasto - deficit, piso);
        emDeficit = meta < gasto;
      } else if (c.objetivo === 'ganhar_massa') {
        meta = gasto * 1.10;   // superávit padrão de 10%
      }
      if (!r.sem_calorias_a_vista) { m.gasto = Math.round(gasto); m.calorias = Math.round(meta); }
      if (!r.sem_meta_proteina_agua) {
        m.proteina = Math.round((emDeficit && !r.sem_proteina_alta ? 2.0 : 1.6) * peso);
      }
      if (c.objetivo === 'perder_gordura' && emDeficit) m.textos.push('Para perder gordura com calma.');
      else if (c.objetivo === 'perder_gordura' && r.sem_deficit && !r.gestacao && !r.ta) m.textos.push('Sem déficit por agora: a meta fica no seu gasto do dia.');
      else if (c.objetivo === 'ganhar_massa' && m.calorias) m.textos.push('Um pouco acima do seu gasto, para ganhar massa.');
    } else {
      m.textos.push(r.sem_calorias_a_vista || r.sem_meta_proteina_agua
        ? 'Amanhã a Dani pergunta o seu peso. Até lá, as metas esperam.'
        : 'Amanhã a Dani pergunta o seu peso. Até lá, as metas de calorias e proteína esperam.');
    }
    if (!r.sem_meta_proteina_agua) m.agua = agua(corpo.sexo_calculo, peso);
    if (r.ta) m.refeicoes = 4;   // quem contou transtorno alimentar vê proteína, refeições e água (DEC-068)
    if (r.gestacao) m.textos.push('Nesta fase, o Toada não faz meta de calorias nem de perder peso.');
    if (r.ta) m.textos.push('As calorias ficam fora da sua tela. Você pode pedir para ver quando quiser.');
    if (r.renal) m.textos.push('Antes de mudar o que você come, fale com o seu médico. Por isso, eu não sugiro sal nem proteína alta para você.');
    if (c.objetivo === 'perder_gordura' && r.prefere_nao_dizer && !r.sem_deficit) {
      m.textos.push('Se uma daquelas situações valer para você, o déficit não serve: fale com um profissional antes.');
    }
    return m;
  }

  // ---------- A primeira semana de treino (o modelo pronto, sem IA) ----------
  var BASE_CORRIDA = { '3_5km': 3, '5_10km': 5, '10_21km': 10, 'mais_21km': 21 };            // km, o começo da faixa
  var BASE_BIKE = { '30min_1h': 30, '1_2h': 60, '2_3h': 120, 'mais_3h': 180 };              // minutos

  function km(n) { return String(Math.floor(n * 100 + 1e-9) / 100).replace('.', ','); }
  function tempo(min) {
    var h = Math.floor(min / 60), r = Math.floor(min % 60);
    return h ? h + ' h' + (r ? ' ' + r + ' min' : '') : r + ' min';
  }

  // As sessões de musculação pelos dias (divisoes-por-dias.md, seção 2). De 14 a 17, sempre corpo inteiro.
  function divisao(n, adolescente) {
    var ci = function (letra) { return { titulo: 'Treino ' + letra, sub: 'Corpo inteiro', perna: true }; };
    if (adolescente || n <= 3) return [ci('A'), ci('B'), ci('A')].slice(0, n);
    var sup = function (l) { return { titulo: 'Superior ' + l, sub: 'Peito, costas, ombros e braços', perna: false }; };
    var inf = function (l) { return { titulo: 'Inferior ' + l, sub: 'Pernas, glúteos e tronco', perna: true }; };
    var s = [sup('A'), inf('A'), sup('B'), inf('B')];
    if (n >= 5) s.push(ci('C'));
    return s;
  }

  function semana(c, agora) {
    var r = restricoes(c, agora);
    var mods = c.modalidades || [];
    var exp = c.experiencias || {};
    var dias = Math.max(1, Math.min(7, Number(c.dias_treino) || 1));
    var temMusc = mods.indexOf('musculacao') !== -1;
    var cardio = ['corrida', 'bike', 'caminhada'].filter(function (x) { return mods.indexOf(x) !== -1; });
    var extra = r.adolescente ? 1.05 : 1.10;
    // O treino mais longo nunca passa de 21,1 km fora do Modo profissional; de 14 a 17, de 10 km (treino/adolescentes.md).
    var tetoKm = r.adolescente ? 10 : 21.1;   // o maior treino da primeira semana: o começo da faixa + 10% (14 a 17: + 5%)

    // Quantos dias de musculação: o nível manda mais que os dias (iniciante até 3; quem já treina até 5; 14 a 17, até 3).
    var teto = r.adolescente ? 3 : ((exp.musculacao || {}).experiencia === 'ja_treina' ? 5 : 3);
    // Com cardio na semana, cada modalidade de cardio fica com ao menos um dia, sem tirar a musculação toda.
    var nMusc = !temMusc ? 0 : cardio.length && dias > 1 ? Math.min(teto, Math.max(1, dias - cardio.length)) : Math.min(teto, dias);
    // Com a corrida ou a bike como objetivo, o cardio é o centro da semana: a musculação fica com 1 dia (DEC-161).
    if (c.objetivo === 'corrida_bike' && temMusc && cardio.length && dias > 1) nMusc = 1;
    var nCardio = cardio.length ? dias - nMusc : 0;

    // Os dias de cardio, um de cada por vez. Do zero aos 5 km é 3 vezes por semana, no máximo (corrida.md, seção 5).
    var conta = {};
    cardio.forEach(function (x) { conta[x] = 0; });
    var zeroCorrida = mods.indexOf('corrida') !== -1 && !BASE_CORRIDA[(exp.corrida || {}).maior_treino_recente];
    for (var i = 0, dado = 0; dado < nCardio && i < 50; i++) {
      var mod = cardio[i % cardio.length];
      if (mod === 'corrida' && zeroCorrida && conta.corrida >= 3 && cardio.length > 1) continue;
      if (mod === 'corrida' && zeroCorrida && conta.corrida >= 3) break;
      conta[mod]++; dado++;
    }

    var musc = divisao(nMusc, r.adolescente).map(function (s) {
      return { tipo: 'musculacao', titulo: s.titulo + ' · musculação', sub: s.sub, perna: s.perna };
    });
    var outros = [], longos = [];
    cardio.forEach(function (mod) {
      var e = exp[mod] || {};
      for (var k = 0; k < conta[mod]; k++) {
        if (mod === 'caminhada') { outros.push({ tipo: 'caminhada', titulo: 'Caminhada leve', sub: '30 min' }); continue; }
        if (mod === 'corrida') {
          var bc = BASE_CORRIDA[e.maior_treino_recente];
          if (!bc) { outros.push({ tipo: 'corrida', titulo: 'Corrida · do zero aos 5 km', sub: 'Semana 1: caminhada e corrida alternadas' }); continue; }
          var item = k === 0
            ? { tipo: 'corrida', titulo: 'Corrida leve, a mais longa', sub: 'até ' + km(Math.min(bc * extra, tetoKm)) + ' km, pela fala', longo: true }
            : { tipo: 'corrida', titulo: 'Corrida leve', sub: 'mais curta que a longa, pela fala' };
          (item.longo ? longos : outros).push(item);
          continue;
        }
        var bb = BASE_BIKE[e.maior_treino_recente];
        if (!bb) { outros.push({ tipo: 'bike', titulo: 'Pedal leve', sub: '20 a 30 min' }); continue; }
        var pedal = k === 0
          ? { tipo: 'bike', titulo: 'Pedal leve, o mais longo', sub: 'até ' + tempo(bb * extra), longo: true }
          : { tipo: 'bike', titulo: 'Pedal leve', sub: 'mais curto que o longo' };
        (pedal.longo ? longos : outros).push(pedal);
      }
    });
    // A ordem da semana: musculação e cardio alternados, e o treino longo por último. A musculação logo antes dele
    // fica com a perna leve (concorrente.md).
    var lista = [];
    var a = musc.slice(), b = outros.slice();
    while (a.length || b.length) {
      if (a.length) lista.push(a.shift());
      if (b.length) lista.push(b.shift());
    }
    if (longos.length) {
      var antes = lista[lista.length - 1];
      if (antes && antes.tipo === 'musculacao' && antes.perna) {
        antes.titulo = antes.titulo.replace(' · musculação', ', perna leve · musculação');
      }
      lista = lista.concat(longos);
    }
    return lista.map(function (s) { return { tipo: s.tipo, titulo: s.titulo, sub: s.sub }; });
  }

  var Motor = {
    idade: idade, faixa: faixa, pedeLiberacao: pedeLiberacao, modoCuidado: modoCuidado,
    restricoes: restricoes, metas: metas, semana: semana, agua: agua,
  };
  if (typeof module === 'object' && module.exports) module.exports = Motor;
  else raiz.ToadaMotor = Motor;
})(this);
