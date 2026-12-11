/*
  Toada — o Pulso: a página inicial como uma batida (DEC-290 a DEC-292 do toada-sistema).

  "Toada" é ritmo e cadência. A página começa em repouso (60 por minuto), acelera com a rolagem até o esforço, pausa
  onde o Toada diz os seus limites e volta ao repouso na chamada final. Cada parte da página (uma <section> com
  data-fase e data-forma) diz a fase e a forma; o ritmo de cada fase vem dos tokens (--pulso-<fase>).

  Dois modos, escolhidos aqui (o <html data-pulso>):
  - "leve" (o padrão, também sem JavaScript): o anel em SVG da página e o número do ritmo, parado;
  - "3d": o Three.js copiado no repositório (assets/vendor/three), num <canvas> fixo atrás do texto, com as partículas
    que formam o anel, a onda, o túnel e a esfera; o toque marca o ritmo, a inclinação do celular move a cena e o som
    (desligado até a pessoa ligar) bate junto.
  Fica no leve: "Reduzir movimento", "Economia de dados", aparelho com pouca memória ou poucos núcleos, sem WebGL, ou
  quando o 3D não passa de 25 quadros por segundo. ?leve e ?3d no endereço forçam um modo (as capturas usam).

  Cores: só dos tokens (getComputedStyle), nenhuma escrita aqui. Tempos: os ritmos e o --tempo-lento dos tokens.
  Nada vai para fora: sem medição, sem cookie, sem nada guardado no aparelho.
*/

const raiz = document.documentElement;
const pedido = new URLSearchParams(location.search);
const reduzir = matchMedia('(prefers-reduced-motion: reduce)');
const estilo = () => getComputedStyle(raiz);
const token = (nome) => estilo().getPropertyValue(nome).trim();
const emMs = (nome) => { const v = token(nome); const n = parseFloat(v); return /ms$/.test(v) ? n : n * 1000; };

const cenas = [...document.querySelectorAll('[data-fase]')];
const painel = document.querySelector('.pulso-ritmo');
const numero = document.querySelector('[data-ritmo-numero]');
const nomeFase = document.querySelector('[data-ritmo-fase]');
const botaoSom = document.querySelector('[data-som]');
const botaoInclinar = document.querySelector('[data-inclinar]');

const NOMES = { repouso: 'Repouso', aquecimento: 'Aquecimento', ritmo: 'Ritmo', esforco: 'Esforço', pausa: 'Pausa', recuperacao: 'Recuperação' };
const FORMAS = ['anel', 'onda', 'tunel', 'esfera'];
const BPM_MIN = 60;
const BPM_MAX = 160;

const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const suave = (a, b, x) => { const t = limitar((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const aproximar = (atual, alvo, dt, rapidez) => atual + (alvo - atual) * (1 - Math.exp(-dt * rapidez));

// ---------- O que cada cena pede ----------
function lerCenas() {
  return cenas.map((el) => {
    const fase = el.dataset.fase;
    const bpm = 60000 / emMs(`--pulso-${fase}`);
    const peso = FORMAS.map((f) => (f === el.dataset.forma ? 1 : 0));
    return { el, fase, bpm, peso, grupo: el.hasAttribute('data-grupo') ? 1 : 0, fontes: el.hasAttribute('data-fontes-cena') ? 1 : 0, topo: 0, altura: 1 };
  });
}
let partes = lerCenas();
function medir() {
  for (const p of partes) { const r = p.el.getBoundingClientRect(); p.topo = r.top + scrollY; p.altura = Math.max(1, r.height); }
}

// O alvo do momento: a cena no meio da tela, misturada com a próxima no último terço dela.
function alvoDaRolagem() {
  const meio = scrollY + innerHeight * 0.5;
  let i = 0;
  while (i < partes.length - 1 && meio >= partes[i + 1].topo) i++;
  const a = partes[i];
  const b = partes[Math.min(i + 1, partes.length - 1)];
  const t = meio < a.topo ? 0 : suave(0.55, 1, (meio - a.topo) / a.altura);
  return {
    cena: t < 0.5 ? a : b,
    bpm: a.bpm + (b.bpm - a.bpm) * t,
    peso: a.peso.map((v, k) => v + (b.peso[k] - v) * t),
    grupo: a.grupo + (b.grupo - a.grupo) * t,
    fontes: a.fontes + (b.fontes - a.fontes) * t,
  };
}

// ---------- O painel do ritmo (nos dois modos) ----------
let numeroMostrado = -1;
let faseMostrada = '';
function mostrarRitmo(bpm, fase) {
  const n = Math.round(bpm);
  if (n !== numeroMostrado) { numero.textContent = String(n); numeroMostrado = n; }
  if (fase !== faseMostrada) { nomeFase.textContent = fase; faseMostrada = fase; }
}
function bater() {
  if (reduzir.matches) return;
  numero.classList.add('batida');
  setTimeout(() => numero.classList.remove('batida'), emMs('--tempo-rapido'));
}

// ---------- O modo leve: só o número, que muda com a cena ----------
let leveLigado = false;
function ligarLeve() {
  raiz.dataset.pulso = 'leve';
  if (painel) painel.hidden = false;
  document.querySelectorAll('[data-so-3d]').forEach((el) => { el.hidden = true; });
  if (leveLigado) return;
  leveLigado = true;
  let pedidoQuadro = 0;
  const atualizar = () => {
    pedidoQuadro = 0;
    if (raiz.dataset.pulso !== 'leve') return;
    const alvo = alvoDaRolagem();
    mostrarRitmo(alvo.cena.bpm, NOMES[alvo.cena.fase]);
  };
  addEventListener('scroll', () => { if (!pedidoQuadro) pedidoQuadro = requestAnimationFrame(atualizar); }, { passive: true });
  addEventListener('resize', () => { medir(); atualizar(); });
  // As fontes que chegam depois e a pergunta aberta mudam as alturas: mede de novo.
  addEventListener('load', () => { medir(); atualizar(); });
  if (window.ResizeObserver) new ResizeObserver(() => { medir(); atualizar(); }).observe(document.body);
  medir();
  atualizar();
}

function podeTer3D() {
  if (pedido.has('leve')) return false;
  if (pedido.has('3d')) return true;
  if (reduzir.matches) return false;
  if (navigator.connection && navigator.connection.saveData) return false;
  if ((navigator.hardwareConcurrency || 4) < 4) return false;
  if (navigator.deviceMemory && navigator.deviceMemory < 4) return false;
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch (e) { return false; }
}

// ---------- Os shaders: a forma de cada partícula sai da semente, do tempo e dos pesos das formas ----------
const VERTICE = /* glsl */ `
attribute vec4 aSemente;
attribute float aOrdem;
uniform float uTempo;
uniform float uFase;
uniform float uBatida;
uniform float uEsforco;
uniform float uGrupo;
uniform float uFontes;
uniform float uFontesN;
uniform float uTamanho;
uniform vec4 uPeso;
uniform vec3 uPonteiro;
uniform float uPonteiroForca;
uniform vec4 uToque;
varying float vBrilho;
varying float vTom;
const float TAU = 6.28318530718;

vec3 anel(vec4 s) {
  float th = s.x * TAU + uTempo * 0.05;
  float ph = s.y * TAU;
  float r = 0.24 * sqrt(s.z);
  float R = 1.55;
  return vec3((R + r * cos(ph)) * cos(th), (R + r * cos(ph)) * sin(th), r * sin(ph));
}
vec3 onda(vec4 s) {
  float linha = floor(s.y * 7.0);
  float x = (s.x * 2.0 - 1.0) * 3.4;
  float amp = 0.55 * (0.35 + uEsforco) * exp(-x * x * 0.07);
  float y = sin(x * (1.6 + linha * 0.12) - uFase * TAU * 0.5 + linha * 0.6) * amp;
  return vec3(x, y + (linha / 6.0 - 0.5) * 0.35 + (s.z - 0.5) * 0.04, (linha / 6.0 - 0.5) * 1.6);
}
vec3 tunel(vec4 s) {
  // As faixas do túnel: 28 linhas de velocidade que vêm na direção de quem olha
  float z = fract(s.y + uTempo * (0.05 + uEsforco * 0.35)) * 15.0 - 12.0;
  float faixa = floor(s.x * 28.0) / 28.0 + (s.w - 0.5) * 0.006;
  float th = faixa * TAU + z * 0.12;
  float r = 1.45 + (s.z - 0.5) * 0.12;
  return vec3(cos(th) * r, sin(th) * r, z);
}
vec3 esfera(vec4 s) {
  float u = s.x * 2.0 - 1.0;
  float th = s.y * TAU + uTempo * 0.1;
  float rr = sqrt(1.0 - u * u);
  return vec3(rr * cos(th), u, rr * sin(th)) * (1.3 + (s.z - 0.5) * 0.05);
}

void main() {
  vec4 s = aSemente;
  vec3 p = anel(s) * uPeso.x + onda(s) * uPeso.y + tunel(s) * uPeso.z + esfera(s) * uPeso.w;
  // A batida: a forma inteira se abre e volta, mais forte no esforço
  p.xy *= 1.0 + uBatida * (0.04 + 0.12 * uEsforco);
  // O tremor do esforço
  float tremor = 0.03 + 0.09 * uEsforco;
  p += vec3(sin(p.y * 3.1 + uTempo * 1.3 + s.w * TAU), sin(p.z * 2.7 + uTempo * 1.1 + s.x * TAU), sin(p.x * 2.9 + uTempo * 0.9)) * tremor;
  // O dedo ou o mouse afasta as partículas
  vec2 d = p.xy - uPonteiro.xy;
  float dist = length(d);
  p.xy += (d / max(dist, 0.001)) * uPonteiroForca * 0.55 * exp(-dist * dist * 2.5);
  // O toque: uma onda que sai do ponto tocado
  float idade = uTempo - uToque.w;
  float frente = length(p.xy - uToque.xy) - idade * 3.2;
  float anelToque = exp(-frente * frente * 6.0) * exp(-idade * 1.4) * step(0.0, idade);
  p.z += anelToque * 0.7;
  // O grupo pequeno: poucas partículas acesas
  float escolhida = step(s.w, 0.07);
  float grupo = mix(1.0, 0.12 + escolhida * 2.2, uGrupo);
  // A pesquisa: uma partícula acesa por fonte (a ordem é sorteada, então as acesas se espalham pela forma)
  float fonte = step(aOrdem, uFontesN - 0.5);
  grupo *= mix(1.0, 0.08 + fonte * 2.4, uFontes);

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float tamanho = (1.6 + s.z * 2.4) * (1.0 + uBatida * 0.5) * mix(1.0, 0.7 + escolhida * 1.6, uGrupo) * mix(1.0, 0.6 + fonte * 1.4, uFontes);
  gl_PointSize = min(64.0, tamanho * uTamanho * (6.0 / max(-mv.z, 0.3)));
  vBrilho = (0.3 + 0.7 * s.z) * (0.75 + uBatida * 0.6) * grupo + anelToque * 1.5;
  vTom = s.w;
}`;

const FRAGMENTO = /* glsl */ `
precision mediump float;
uniform vec3 uCorA;
uniform vec3 uCorB;
uniform float uOpacidade;
varying float vBrilho;
varying float vTom;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.0, length(c));
  a *= a;
  vec3 cor = mix(uCorA, uCorB, step(0.86, vTom) * 0.75);
  gl_FragColor = vec4(cor, a * vBrilho * uOpacidade);
}`;

// ---------- O som: a batida (dois toques graves) e um fundo que abre com o esforço; nasce desligado ----------
function criarSom() {
  const Contexto = window.AudioContext || window.webkitAudioContext;
  if (!Contexto) return null;
  const ctx = new Contexto();
  const mestre = ctx.createGain();
  mestre.gain.value = 0.55;
  mestre.connect(ctx.destination);
  const filtro = ctx.createBiquadFilter();
  filtro.type = 'lowpass';
  filtro.frequency.value = 300;
  const fundo = ctx.createGain();
  fundo.gain.value = 0.035;
  filtro.connect(fundo).connect(mestre);
  for (const [tipo, freq] of [['triangle', 110], ['triangle', 164.81], ['sine', 220.5]]) {
    const o = ctx.createOscillator();
    o.type = tipo; o.frequency.value = freq; o.connect(filtro); o.start();
  }
  function toque(quando, de, para, volume) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(de, quando);
    o.frequency.exponentialRampToValueAtTime(para, quando + 0.12);
    g.gain.setValueAtTime(0.0001, quando);
    g.gain.exponentialRampToValueAtTime(volume, quando + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, quando + 0.2);
    o.connect(g).connect(mestre);
    o.start(quando); o.stop(quando + 0.22);
  }
  return {
    ctx,
    batida(periodo) {
      const t = ctx.currentTime + 0.01;
      toque(t, 75, 42, 0.6);
      toque(t + Math.max(0.12, periodo * 0.2), 62, 38, 0.35);
    },
    esforco(e) { filtro.frequency.setTargetAtTime(300 + e * 1600, ctx.currentTime, 0.3); },
  };
}

// ---------- O 3D ----------
async function ligar3D() {
  const VENDOR = new URL('../vendor/three/', import.meta.url).href;
  const THREE = await import(VENDOR + 'three-toada.min.js');

  const canvas = document.createElement('canvas');
  canvas.className = 'pulso-tela';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  } catch (e) { canvas.remove(); throw e; }

  const celular = matchMedia('(pointer: coarse)').matches;
  // Tudo o que o 3D escuta sai junto quando ele desliga (fim.abort()).
  const fim = new AbortController();
  const sinal = { signal: fim.signal };
  const passivo = { passive: true, signal: fim.signal };
  const quieto = (promessa) => { if (promessa && promessa.catch) promessa.catch(() => {}); };
  const DPR_NIVEIS = [Math.min(devicePixelRatio || 1, 1.75), 1.35, 1];
  let nivel = 0;
  const TOTAL = celular ? 7000 : 12000;

  const cena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 60);
  camera.position.set(0, 0, 6);

  const sementes = new Float32Array(TOTAL * 4);
  for (let i = 0; i < TOTAL; i++) {
    sementes[i * 4] = (i + Math.random() * 0.8) / TOTAL;
    sementes[i * 4 + 1] = Math.random();
    sementes[i * 4 + 2] = Math.random();
    sementes[i * 4 + 3] = Math.random();
  }
  // A ordem sorteada de cada partícula: as N primeiras acendem na cena da pesquisa (N = o número de fontes do texto)
  const ordem = new Float32Array(TOTAL);
  for (let i = 0; i < TOTAL; i++) ordem[i] = i;
  for (let i = TOTAL - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = ordem[i]; ordem[i] = ordem[j]; ordem[j] = t; }
  const numeroFontes = Number(((document.querySelector('[data-fontes="total"]') || {}).textContent || '').replace(/\D/g, '')) || 0;
  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute('aSemente', new THREE.BufferAttribute(sementes, 4));
  geometria.setAttribute('aOrdem', new THREE.BufferAttribute(ordem, 1));
  geometria.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TOTAL * 3), 3));
  geometria.boundingSphere = null;

  const u = {
    uTempo: { value: 0 }, uFase: { value: 0 }, uBatida: { value: 0 }, uEsforco: { value: 0 }, uGrupo: { value: 0 },
    uFontes: { value: 0 }, uFontesN: { value: Math.min(numeroFontes, TOTAL) },
    uTamanho: { value: DPR_NIVEIS[0] }, uPeso: { value: { x: 1, y: 0, z: 0, w: 0 } },
    uPonteiro: { value: new THREE.Vector3(99, 99, 0) }, uPonteiroForca: { value: 0 },
    uToque: { value: { x: 0, y: 0, z: 0, w: -99 } },
    uCorA: { value: new THREE.Color() }, uCorB: { value: new THREE.Color() }, uOpacidade: { value: 1 },
  };
  // Os vec4 vão como objetos simples ({ x, y, z, w }): o Three.js aceita assim num uniform vec4.

  const material = new THREE.ShaderMaterial({
    uniforms: u, vertexShader: VERTICE, fragmentShader: FRAGMENTO,
    transparent: true, depthWrite: false, depthTest: false,
  });
  const pontos = new THREE.Points(geometria, material);
  pontos.frustumCulled = false;
  const grupo = new THREE.Scene();
  grupo.add(pontos);
  cena.add(grupo);

  let opacidadeBase = 0.55;
  // As cores dos tokens: no escuro, as partículas somam luz; no claro, pintam por cima.
  function lerCores() {
    const fundo = new THREE.Color(token('--cor-fundo'));
    renderer.setClearColor(fundo, 1);
    u.uCorA.value.set(token('--cor-destaque'));
    u.uCorB.value.set(token('--cor-texto'));
    const claro = fundo.r * 0.2126 + fundo.g * 0.7152 + fundo.b * 0.0722 > 0.5;
    material.blending = claro ? THREE.NormalBlending : THREE.AdditiveBlending;
    opacidadeBase = claro ? 0.8 : 0.55;
    material.needsUpdate = true;
  }
  lerCores();

  let largura = 0;
  let altura = 0;
  function redimensionar() {
    largura = innerWidth; altura = innerHeight;
    renderer.setPixelRatio(DPR_NIVEIS[nivel]);
    renderer.setSize(largura, altura, false);
    camera.aspect = largura / altura;
    camera.updateProjectionMatrix();
    u.uTamanho.value = DPR_NIVEIS[nivel] * (celular ? 1.15 : 1);
    // No celular em pé, a forma fica na metade de cima e cabe na largura; no iPad e no computador, à direita.
    const meiaAltura = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    const meiaLargura = meiaAltura * camera.aspect;
    if (largura >= 1024 && largura > altura) {
      grupo.position.set(meiaLargura * 0.42, 0, 0);
      grupo.scale.setScalar(Math.min(1, (meiaLargura * 0.5) / 1.8));
    } else {
      grupo.position.set(0, meiaAltura * 0.32, 0);
      grupo.scale.setScalar(Math.min(1, (meiaLargura * 0.92) / 1.8));
    }
    medir();
  }
  redimensionar();
  let pedidoTamanho = 0;
  addEventListener('resize', () => { if (!pedidoTamanho) pedidoTamanho = requestAnimationFrame(() => { pedidoTamanho = 0; redimensionar(); }); }, sinal);
  const observador = window.ResizeObserver ? new ResizeObserver(() => medir()) : null;
  if (observador) observador.observe(document.body);

  // ---------- O estado que anda a cada quadro ----------
  const atual = { bpm: BPM_MIN, peso: [1, 0, 0, 0], grupo: 0, fontes: 0, esforco: 0 };
  let fase = 0;
  let tempo = 0;
  let ultimo = performance.now();
  let ritmoProprio = null; // { bpm, ate } quando a pessoa marca o ritmo com o dedo
  const inclinacao = { x: 0, y: 0, alvoX: 0, alvoY: 0 };
  const ponteiro = { x: 99, y: 99, forca: 0, alvo: 0 };
  let som = null;
  let somLigado = false;

  // A posição na tela vira um ponto no plano da forma (z = 0 do grupo)
  const v3 = new THREE.Vector3();
  function noPlano(cx, cy) {
    v3.set((cx / largura) * 2 - 1, -(cy / altura) * 2 + 1, 0.5).unproject(camera);
    v3.sub(camera.position).normalize();
    const dist = -camera.position.z / v3.z;
    const p = camera.position.clone().add(v3.multiplyScalar(dist));
    p.sub(grupo.position).divideScalar(grupo.scale.x);
    return p;
  }

  // ---------- O toque: a onda e o ritmo marcado pelo dedo ----------
  const toques = [];
  let inicioToque = null;
  // Fora dos botões, dos links, das perguntas, do topo e do painel do ritmo; só o primeiro dedo e o botão esquerdo.
  const INTERATIVO = 'a, button, summary, input, label, select, textarea, details, .pulso-topo, .pulso-ritmo';
  addEventListener('pointerdown', (e) => {
    inicioToque = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, t: performance.now(), alvo: e.target } : null;
  }, passivo);
  addEventListener('pointercancel', () => { inicioToque = null; }, passivo);
  addEventListener('pointerup', (e) => {
    const i = inicioToque; inicioToque = null;
    if (!i || (i.alvo && i.alvo.closest && i.alvo.closest(INTERATIVO))) return;
    if (Math.hypot(e.clientX - i.x, e.clientY - i.y) > 12 || performance.now() - i.t > 400) return; // foi rolagem
    const p = noPlano(e.clientX, e.clientY);
    u.uToque.value = { x: p.x, y: p.y, z: 0, w: tempo };
    const agora = performance.now();
    if (toques.length && agora - toques[toques.length - 1] > 2000) toques.length = 0;
    toques.push(agora);
    if (toques.length > 6) toques.shift();
    if (toques.length >= 3) {
      const intervalos = toques.slice(1).map((t, k) => t - toques[k]).sort((a, b) => a - b);
      const meio = intervalos[Math.floor(intervalos.length / 2)];
      ritmoProprio = { bpm: limitar(60000 / meio, 40, BPM_MAX), ate: agora + 8000 }; // nunca acima de 160 por minuto
      fase = Math.floor(fase); // a batida cai no toque
    }
  }, passivo);
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const p = noPlano(e.clientX, e.clientY);
    ponteiro.x = p.x; ponteiro.y = p.y; ponteiro.alvo = 1;
  }, passivo);
  document.addEventListener('mouseleave', () => { ponteiro.alvo = 0; }, sinal);

  // ---------- A inclinação do celular (o iPhone pede licença, depois de um toque no botão) ----------
  function aoInclinar(e) {
    if (e.gamma == null) return;
    inclinacao.alvoY = limitar(e.gamma / 45, -1, 1) * 0.45;
    inclinacao.alvoX = limitar(((e.beta || 45) - 45) / 45, -1, 1) * 0.35;
  }
  if (botaoInclinar && celular && 'DeviceOrientationEvent' in window) {
    botaoInclinar.hidden = false;
    // O estado vai na palavra do botão ("Inclinar" / "Inclinação ligada"); data-ligado só pinta.
    botaoInclinar.addEventListener('click', async () => {
      if (botaoInclinar.hasAttribute('data-ligado')) {
        removeEventListener('deviceorientation', aoInclinar);
        inclinacao.alvoX = 0; inclinacao.alvoY = 0;
        botaoInclinar.removeAttribute('data-ligado');
        botaoInclinar.textContent = 'Inclinar';
        return;
      }
      let licenca = 'granted';
      try {
        if (typeof DeviceOrientationEvent.requestPermission === 'function') licenca = await DeviceOrientationEvent.requestPermission();
      } catch (e) { licenca = 'denied'; }
      // Sem licença, o botão sai: a cena fica parada no lugar, e o iPhone só pergunta de novo depois de recarregar.
      if (licenca !== 'granted') { botaoInclinar.hidden = true; return; }
      addEventListener('deviceorientation', aoInclinar, sinal);
      botaoInclinar.setAttribute('data-ligado', '');
      botaoInclinar.textContent = 'Inclinação ligada';
    }, sinal);
  }

  // ---------- O som ----------
  if (botaoSom) {
    let trocando = false;
    botaoSom.addEventListener('click', async () => {
      if (trocando) return; // o segundo toque rápido espera o primeiro acabar
      if (!som) som = criarSom();
      if (!som) return;
      trocando = true;
      somLigado = !somLigado;
      try { if (somLigado) await som.ctx.resume(); else await som.ctx.suspend(); } catch (e) { somLigado = false; }
      trocando = false;
      botaoSom.toggleAttribute('data-ligado', somLigado);
      botaoSom.textContent = somLigado ? 'Som ligado' : 'Som desligado';
    }, sinal);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (som) quieto(som.ctx.suspend()); }
    else { ultimo = performance.now(); if (som && somLigado) quieto(som.ctx.resume()); }
  }, sinal);

  // ---------- A cada quadro ----------
  const quadros = [];
  let rodando = true;
  let pedidoQuadro = 0;
  function quadro(agora) {
    if (!rodando) return;
    pedidoQuadro = requestAnimationFrame(quadro);
    if (document.hidden) return;
    const dt = Math.min(0.1, (agora - ultimo) / 1000);
    ultimo = agora;
    tempo += dt;

    const alvo = alvoDaRolagem();
    let bpmAlvo = alvo.bpm;
    let proprio = false;
    if (ritmoProprio && agora < ritmoProprio.ate) { bpmAlvo = ritmoProprio.bpm; proprio = true; } else ritmoProprio = null;
    atual.bpm = aproximar(atual.bpm, bpmAlvo, dt, proprio ? 6 : 1.6);
    for (let k = 0; k < 4; k++) atual.peso[k] = aproximar(atual.peso[k], alvo.peso[k], dt, 2.4);
    atual.grupo = aproximar(atual.grupo, alvo.grupo, dt, 2);
    atual.fontes = aproximar(atual.fontes, alvo.fontes, dt, 2);
    atual.esforco = limitar((atual.bpm - BPM_MIN) / (BPM_MAX - BPM_MIN), 0, 1);

    // A batida: dois toques (o "tum-tum"), o segundo mais fraco
    const antes = Math.floor(fase);
    fase += dt * (atual.bpm / 60);
    const f = fase - Math.floor(fase);
    const segundo = f > 0.2 ? 0.55 * Math.exp(-(f - 0.2) * 14) : 0;
    const batida = Math.exp(-f * 10) + segundo;
    if (Math.floor(fase) !== antes) {
      bater();
      if (som && somLigado) som.batida(60 / atual.bpm);
    }
    if (som && somLigado) som.esforco(atual.esforco);

    u.uTempo.value = tempo;
    u.uFase.value = fase;
    u.uBatida.value = batida;
    u.uEsforco.value = atual.esforco;
    u.uOpacidade.value = opacidadeBase * (1 + atual.esforco * 0.6 + atual.peso[2] * 0.5);
    u.uGrupo.value = atual.grupo;
    u.uFontes.value = numeroFontes ? atual.fontes : 0;
    Object.assign(u.uPeso.value, { x: atual.peso[0], y: atual.peso[1], z: atual.peso[2], w: atual.peso[3] });
    ponteiro.forca = aproximar(ponteiro.forca, ponteiro.alvo, dt, 4);
    u.uPonteiro.value.set(ponteiro.x, ponteiro.y, 0);
    u.uPonteiroForca.value = ponteiro.forca;

    inclinacao.x = aproximar(inclinacao.x, inclinacao.alvoX, dt, 3);
    inclinacao.y = aproximar(inclinacao.y, inclinacao.alvoY, dt, 3);
    const naoTunel = 1 - atual.peso[2];
    grupo.rotation.x = inclinacao.x + Math.sin(tempo * 0.21) * 0.12 * naoTunel;
    grupo.rotation.y = inclinacao.y + Math.sin(tempo * 0.17) * 0.25 * naoTunel;
    grupo.rotation.z = tempo * 0.02;

    renderer.render(cena, camera);
    mostrarRitmo(atual.bpm, proprio ? 'no seu ritmo' : NOMES[alvo.cena.fase]);

    // O governo dos quadros: mede de 60 em 60; abaixo de ~45 por segundo, desenha menos; abaixo de 25, vai ao leve.
    quadros.push(dt);
    if (quadros.length === 90) {
      const medio = quadros.slice(30).reduce((a, b) => a + b, 0) / 60;
      quadros.length = 0;
      if (medio > 1 / 25 && nivel === DPR_NIVEIS.length - 1) { desligar(); return; }
      if (medio > 1 / 45 && nivel < DPR_NIVEIS.length - 1) {
        nivel++;
        geometria.setDrawRange(0, Math.round(TOTAL * (1 - nivel * 0.25)));
        redimensionar();
      }
    }
  }

  function desligar() {
    if (!rodando) return; // uma vez só
    rodando = false;
    cancelAnimationFrame(pedidoQuadro);
    fim.abort();
    if (observador) observador.disconnect();
    if (som) quieto(som.ctx.close());
    geometria.dispose(); material.dispose(); renderer.dispose();
    canvas.remove();
    if (botaoSom) botaoSom.hidden = true;
    if (botaoInclinar) botaoInclinar.hidden = true;
    ligarLeve();
  }
  if (reduzir.addEventListener) reduzir.addEventListener('change', () => { if (reduzir.matches) desligar(); }, sinal);
  // O tema da página inicial fica no escuro (DEC-292); o ramo do claro em lerCores() fica pronto para se isso mudar.

  // A primeira imagem, e só então o canvas aparece no lugar do anel em SVG
  renderer.render(cena, camera);
  raiz.dataset.pulso = '3d';
  if (painel) painel.hidden = false;
  document.querySelectorAll('[data-so-3d]').forEach((el) => { el.hidden = false; });
  medir(); // as cenas acabaram de ganhar a altura de uma tela
  pedidoQuadro = requestAnimationFrame(quadro);
}

// ---------- Começo ----------
partes = lerCenas();
if (podeTer3D()) {
  ligar3D().catch(() => ligarLeve());
} else {
  ligarLeve();
}
