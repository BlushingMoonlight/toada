#!/usr/bin/env node
// Toada — verificar_design.mjs (DEC-039, DEC-048).
// Confere o sistema de design, as telas do protótipo e as do app real (app/). Sai com código 1 se achar um erro.
//
// Como rodar (na raiz do repositório toada):
//   node scripts/verificar_design.mjs            → tudo (a parte das páginas precisa do Playwright)
//   node scripts/verificar_design.mjs --estatico → só a parte estática (sem navegador)
//
// O que bloqueia:
//   1. cor, tamanho de fonte, espaço, raio, sombra ou tempo escritos fora de assets/design/tokens.css; e cor escrita nos
//      scripts do site (assets/site/, o 3D do Pulso e os shaders dele): as cores vêm dos tokens (DEC-291);
//   2. contraste abaixo de 4,5:1 nos pares de texto (3:1 nas bordas), em claro e escuro (os pares ficam no tokens.css);
//   3. alvo de toque menor que 44 × 44 px (nas páginas, em 390, 820 e 1024 px);
//   4. texto abaixo de 12 px (nas páginas);
//   5. página que rola para o lado (390, 820 e 1024 px);
//   6. mais de um botão principal visível na mesma tela (DEC-048), fora da página de componentes;
//   7. dia da semana escrito à mão no HTML, ou diferente da data em data-data (DEC-048);
//   8. palavra proibida (regulacao.md, seção 8, e voz.md, no toada-sistema): também culpa e gênero para a pessoa;
//   9. emoji no texto das telas (DEC-050);
//  10. tela sem o seu "hoje" (<html data-hoje="AAAA-MM-DD">), ou data de registro depois dele. Plano futuro (o ciclo,
//      a troca do treino) leva data-futuro no elemento e fica liberado (revisão do #78).
//  11. endereço de servidor escrito no repositório (público): nenhum endereço do sslip ou do nip, IPv4 nem caminho de webhook, em
//      nenhum arquivo de texto, e o assets/config.js com a API
//      vazia; a Action "Publicar o site" grava o endereço do segredo N8N_URL só no que vai para o Pages (DEC-128).
//  12. o site (DEC-151, DEC-154): toda página de app/ e prototipo/ com noindex; toda página do site com a meta robots;
//      o sitemap.xml com todas as páginas do site que pedem índice, e só elas, cada uma com um lastmod que não é do
//      futuro nem anterior à última mudança da página; o FAQPage da página inicial igual às perguntas visíveis; o
//      robots.txt com o sitemap; sem llms.txt.
//  13. link ou redirecionamento para arquivo que não está publicado: os href e src das páginas (app/, prototipo/ e o
//      site), o manifesto e os caminhos escritos nos scripts (location.replace, return 'x.html', o service worker),
//      a partir da pasta de cada página que carrega o script; e nenhum caminho a partir da raiz do domínio (DEC-164).
//  14. o respiro entre as seções da página inicial (DEC-297), medido no navegador: o espaço do fim do texto de uma seção
//      numerada ao começo do texto da próxima é igual em todas e igual ao --cena-respiro, no leve e no 3D, em 390, 820,
//      1024 e 1440 px (o computador, largo e baixo).
//   Telas do Modo profissional (<html data-modo="profissional">) podem usar "plano alimentar", "cardápio" e "dieta" (DEC-052).
//
// A fonte da regra fica aqui, no toada. O toada-sistema guarda uma cópia em scripts/ (DEC-039).
// Fica de fora: prototipo/direcoes/ (o registro da etapa 1, com as três direções, inclusive as que não foram escolhidas).

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';

const RAIZ = process.cwd();
const SO_ESTATICO = process.argv.includes('--estatico');
const IGNORAR = [/^prototipo\/direcoes\//, /^node_modules\//, /^\.git\//];
const erros = [];
const avisos = [];
const erro = (onde, msg) => erros.push(`${onde}: ${msg}`);

function listar(dir, ext) {
  const out = [];
  const andar = (d) => {
    for (const e of fs.readdirSync(path.join(RAIZ, d), { withFileTypes: true })) {
      const rel = path.posix.join(d, e.name);
      if (IGNORAR.some((r) => r.test(rel + (e.isDirectory() ? '/' : '')))) continue;
      if (e.isDirectory()) andar(rel);
      else if (ext.some((x) => e.name.endsWith(x))) out.push(rel);
    }
  };
  if (fs.existsSync(path.join(RAIZ, dir))) andar(dir);
  return out;
}

// ---------- 1. Valores fora dos tokens ----------
const TOKENS = 'assets/design/tokens.css';
const COR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklch|oklab)\(/;
const PROPS_ESPACO = /^(margin|padding|gap|row-gap|column-gap|inset|top|right|bottom|left)(-|$)/;
const VALOR_LIVRE = /^(0|auto|none|inherit|initial|unset|100%|50%|-?var\(--[a-z0-9-]+\)|calc\(.*var\(--.*\)|max\(.*var\(--.*\)|min\(.*var\(--.*\)|env\(.*\))$/;

function semComentarios(css) { return css.replace(/\/\*[\s\S]*?\*\//g, ''); }

// Separa um valor em partes, respeitando parênteses: "0 calc(var(--a) * -1) var(--b)" → 3 partes.
function partes(valor) {
  const out = []; let atual = ''; let nivel = 0;
  for (const ch of valor) {
    if (ch === '(') nivel++;
    if (ch === ')') nivel--;
    if (/\s/.test(ch) && nivel === 0) { if (atual) out.push(atual); atual = ''; } else atual += ch;
  }
  if (atual) out.push(atual);
  return out;
}
const SO_TOKEN = (p) => p === '0' || /^var\(--[a-z0-9-]+\)$/.test(p) || (/^(calc|max|min)\(/.test(p) && /var\(--/.test(p) && !/\d+(px|rem|em)\b/.test(p.replace(/var\([^)]*\)/g, '')));
// Sombra interna como borda: "inset" + 4 medidas só de tokens + uma cor de token.
const SOMBRA_OK = (v) => {
  if (/^(none|var\(--[a-z0-9-]+\))$/.test(v)) return true;
  const p = partes(v);
  return p.length === 6 && p[0] === 'inset' && p.slice(1, 5).every(SO_TOKEN) && /^var\(--cor-[a-z0-9-]+\)$/.test(p[5]);
};

function conferirCss(arq) {
  const css = semComentarios(fs.readFileSync(path.join(RAIZ, arq), 'utf8'));
  const decls = css.matchAll(/([a-z-]+)\s*:\s*([^;{}]+)(?=[;}])/g);
  for (const [, prop, bruto] of decls) {
    const valor = bruto.trim().replace(/\s*!important$/, '');
    if (prop.startsWith('--')) continue;
    if (COR.test(valor)) erro(arq, `cor escrita fora dos tokens: "${prop}: ${valor}"`);
    if (prop === 'font-size' && !/^(var\(--|inherit$|100%$|calc\(.*var\(--)/.test(valor)) erro(arq, `tamanho de fonte fora dos tokens: "${valor}"`);
    if (prop === 'font-family' && !/^(var\(--|inherit$)/.test(valor)) erro(arq, `fonte fora dos tokens: "${valor}"`);
    if (prop === 'border-radius' && !partes(valor).every((v) => VALOR_LIVRE.test(v) || SO_TOKEN(v))) erro(arq, `raio fora dos tokens: "${valor}"`);
    if (prop === 'box-shadow' && !SOMBRA_OK(valor)) erro(arq, `sombra fora dos tokens: "${valor}"`);
    if (/^(transition|animation)(-duration)?$/.test(prop) && /\b\d+(\.\d+)?m?s\b/.test(valor.replace(/var\([^)]*\)/g, ''))) erro(arq, `tempo escrito fora dos tokens: "${valor}"`);
    if (PROPS_ESPACO.test(prop)) {
      for (const p of partes(valor)) if (!(VALOR_LIVRE.test(p) || SO_TOKEN(p))) erro(arq, `espaço fora dos tokens: "${prop}: ${valor}"`);
    }
  }
}

for (const arq of listar('.', ['.css'])) if (arq !== TOKENS) conferirCss(arq);

// O 3D do site (o Pulso, DEC-291 do toada-sistema): os scripts de assets/site/ e os shaders dentro deles leem as cores
// dos tokens pelo getComputedStyle; nenhuma cor escrita no código. Os números dos shaders (tamanho, brilho, distância)
// são conta, não cor, e ficam livres. A cópia do Three.js (assets/vendor/) fica de fora: não é código nosso.
for (const arq of listar('assets/site', ['.js', '.glsl', '.frag', '.vert'])) {
  const js = fs.readFileSync(path.join(RAIZ, arq), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const m = js.match(/#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|hwb|oklch|oklab)\(|\b0x[0-9a-fA-F]{6}\b/);
  if (m) erro(arq, `cor escrita no código ("${m[0]}"): leia a cor dos tokens (getComputedStyle, --cor-...)`);
}

// Estilo escrito no próprio HTML também não pode ter cor nem tamanho.
for (const arq of listar('.', ['.html'])) {
  const html = fs.readFileSync(path.join(RAIZ, arq), 'utf8');
  for (const [, est] of html.matchAll(/style="([^"]*)"/g)) {
    if (COR.test(est)) erro(arq, `cor no atributo style: "${est}"`);
    if (/font-size\s*:\s*\d/.test(est)) erro(arq, `tamanho de fonte no atributo style: "${est}"`);
  }
  if (/<style[\s>]/.test(html)) erro(arq, 'bloco <style> no HTML: os estilos ficam nos arquivos .css');
}

// ---------- 2. Contraste dos pares dos tokens ----------
function lerTokens() {
  const css = fs.readFileSync(path.join(RAIZ, TOKENS), 'utf8');
  const bloco = (re) => { const m = css.match(re); return m ? Object.fromEntries([...m[1].matchAll(/--([a-z0-9-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((x) => [x[1], x[2]])) : {}; };
  const claro = bloco(/^:root \{([\s\S]*?)\n\}/m);
  const escuro = { ...claro, ...bloco(/:root\[data-tema="escuro"\] \{([\s\S]*?)\n\}/) };
  const pares = [...css.matchAll(/@contraste(3?)\s+([a-z0-9-]+)\s*\/\s*([a-z0-9-]+)/g)].map((m) => ({ min: m[1] ? 3 : 4.5, a: m[2], b: m[3] }));
  return { claro, escuro, pares };
}
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const razao = (x, y) => { const [a, b] = [lum(x), lum(y)].sort((p, q) => q - p); return (a + 0.05) / (b + 0.05); };
{
  const { claro, escuro, pares } = lerTokens();
  if (!pares.length) erro(TOKENS, 'nenhum par @contraste declarado');
  for (const [nome, t] of [['claro', claro], ['escuro', escuro]]) {
    for (const { a, b, min } of pares) {
      if (!t[a] || !t[b]) { erro(TOKENS, `par @contraste com token que não existe: ${a} / ${b}`); continue; }
      const r = razao(t[a], t[b]);
      if (r < min) erro(TOKENS, `contraste ${r.toFixed(2)}:1 (${nome}) em ${a} sobre ${b}; mínimo ${min}:1`);
    }
  }
}

// ---------- 7 e 8. Texto do HTML: dia da semana à mão e palavras proibidas ----------
const PROIBIDAS = [
  [/personal\s+trainer/i, '"personal trainer" (use "Dani" ou "a IA")'],
  [/\btreinador(a)?\b/i, '"treinador"'],
  [/\bdieta\b/i, '"dieta" (use "registro de refeições", "metas")'],
  [/\bprescri(ção|cao|ções|coes|ver|to|ta)\b/i, '"prescrição"'],
  [/plano\s+alimentar/i, '"plano alimentar"'],
  [/\bcard[aá]pio\b/i, '"cardápio"'],
  [/nutricionista\s+virtual/i, '"nutricionista virtual"'],
  [/\bperca\s+\d+\s*(kg|quilos)/i, 'promessa de resultado ("perca X kg")'],
  [/\b(emagre[cç]a|seque)\s+\d+/i, 'promessa de resultado'],
  [/\bgarantid[oa]s?\b|\bgarante\b/i, '"garantido" (promessa)'],
  [/antes\s+e\s+depois/i, '"antes e depois"'],
  [/\bcorpo dos sonhos\b|\bbarriga\b|\bgordurinha|\bpneuzinho|projeto ver[aã]o/i, 'fala do corpo como defeito'],
  // Da voz (toada-sistema, docs/design/voz.md, DEC-049):
  [/\bpersonal\b/i, '"personal" (a IA é a Dani)'],
  [/voc[eê] (falhou|furou)|perdeu a sequ[eê]ncia|quebrou a sequ[eê]ncia|treino perdido/i, 'culpa ("você falhou", "perdeu a sequência")'],
  [/\bbem-vind[oa]s?\b|\b\p{L}+\((a|as|o|os)\)/iu, 'gênero para a pessoa ("bem-vindo", "cansado(a)"): escreva sem gênero'],
];
// Emoji (DEC-050). Fora: ©, ® e ™, que são texto, e as setas simples.
const EMOJI = /(?![\u00A9\u00AE\u2122\u2194-\u2199])\p{Extended_Pictographic}/u;
// Os termos que o Modo profissional libera (DEC-052).
const TERMOS_PROFISSIONAIS = ['"dieta" (use "registro de refeições", "metas")', '"plano alimentar"', '"cardápio"'];
const DIAS = /\b(segunda|terça|terca|quarta|quinta|sexta|sábado|sabado|domingo)(-feira)?,\s*\d/i;
function textoVisivel(html) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<template[\s\S]*?<\/template>/gi, (t) => t.replace(/<[^>]+>/g, ' '))
    .replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
}
// As páginas do site de apresentação (DEC-151): a raiz, o pedido, os guias e a Política.
const SITE = () => ['index.html', ...['pedir', 'guias', 'privacidade'].flatMap((d) => listar(d, ['.html']))].filter((f) => fs.existsSync(path.join(RAIZ, f)));
// As telas: o protótipo, o app real (app/, entrega 1, DEC-132 no toada-sistema) e o site.
const TELAS = () => [...listar('prototipo', ['.html']), ...listar('app', ['.html']), ...SITE()];
for (const arq of TELAS()) {
  const html = fs.readFileSync(path.join(RAIZ, arq), 'utf8');
  const txt = textoVisivel(html);
  // DEC-052: "plano alimentar", "cardápio" e "dieta" só aparecem nas telas do Modo profissional, marcadas com
  // <html data-modo="profissional">. Nas outras, continuam bloqueados.
  const modoProfissional = /<html[^>]*data-modo="profissional"/.test(html);
  for (const [re, nome] of PROIBIDAS) {
    if (modoProfissional && TERMOS_PROFISSIONAIS.includes(nome)) continue;
    if (re.test(txt)) erro(arq, `palavra proibida: ${nome}`);
  }
  const emoji = txt.match(EMOJI);
  if (emoji) erro(arq, `emoji "${emoji[0]}" (DEC-050: sem emoji, nunca)`);
  if (DIAS.test(txt)) erro(arq, 'dia da semana escrito à mão: use <span data-data="AAAA-MM-DD"></span> (DEC-048)');
  // 10. Um "hoje" por tela, e nenhum registro depois dele
  if (/^prototipo\/[^/]+\/[^/]+\.html$/.test(arq.split(path.sep).join('/')) && !arq.includes('componentes')) {
    const h = html.match(/<html[^>]*\sdata-hoje="(\d{4}-\d{2}-\d{2})"/);
    if (!h) erro(arq, 'falta o "hoje" da tela: <html data-hoje="AAAA-MM-DD">');
    else for (const t of html.matchAll(/<[^>]*\sdata-data="(\d{4}-\d{2}-\d{2})"[^>]*>/g)) {
      if (t[1] > h[1] && !/\sdata-futuro/.test(t[0])) erro(arq, `data ${t[1]} depois do "hoje" da tela (${h[1]}): registro não pode ser do futuro; um plano futuro leva data-futuro`);
    }
  }
}

// ---------- 3 a 7. As páginas, no navegador ----------
async function conferirPaginas() {
  let chromium;
  try { chromium = createRequire(import.meta.url)('playwright').chromium; }
  catch { try { chromium = createRequire(path.join(RAIZ, 'package.json'))('playwright').chromium; } catch { chromium = null; } }
  if (!chromium) { avisos.push('Playwright não encontrado: a parte das páginas (alvo, texto, rolagem, botão principal) não rodou.'); return; }
  const paginas = TELAS();
  if (!paginas.length) return;
  const servidor = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(RAIZ, p);
    if (!f.startsWith(RAIZ) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    const tipo = { '.webmanifest': 'application/manifest+json', '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' }[path.extname(f)] || 'application/octet-stream';
    res.writeHead(200, { 'content-type': tipo }); fs.createReadStream(f).pipe(res);
  });
  await new Promise((r) => servidor.listen(0, r));
  const porta = servidor.address().port;
  const nav = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
  for (const arq of paginas) {
    for (const largura of [390, 820, 1024]) {
      for (const tema of ['light', 'dark']) {
        const ctx = await nav.newContext({ viewport: { width: largura, height: 900 }, colorScheme: tema });
        const pg = await ctx.newPage();
        await pg.goto(`http://localhost:${porta}/${arq}`, { waitUntil: 'load' });
        await pg.evaluate(() => document.fonts.ready);
        const r = await pg.evaluate(() => {
          const visivel = (el) => { const s = getComputedStyle(el); const b = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && b.width > 0 && b.height > 0 && !el.closest('[hidden],[aria-hidden="true"],template'); };
          const sel = 'a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [role="switch"], [role="link"], summary';
          const pequenos = [];
          for (const el of document.querySelectorAll(sel)) {
            if (!visivel(el) || el.closest('[data-verificar-ignorar]')) continue;
            const alvo = el.closest('label') || el; const r0 = alvo.getBoundingClientRect(); // tamanho do layout, sem a escala do toque
            const b = { width: alvo.offsetWidth || r0.width, height: alvo.offsetHeight || r0.height };
            if (b.width < 44 - 0.5 || b.height < 44 - 0.5) pequenos.push(`${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute('aria-label') || el.name || '').trim().slice(0, 30)}" ${Math.round(b.width)}×${Math.round(b.height)}`);
          }
          const miudos = [];
          const andar = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          while (andar.nextNode()) {
            const n = andar.currentNode; if (!n.textContent.trim()) continue; const el = n.parentElement;
            if (!el || !visivel(el)) continue; const fs = parseFloat(getComputedStyle(el).fontSize);
            if (fs < 12) miudos.push(`"${n.textContent.trim().slice(0, 30)}" ${fs}px`);
          }
          const componentes = document.documentElement.dataset.pagina === 'componentes';
          const principais = [...document.querySelectorAll('.botao--principal')].filter(visivel).length;
          const datas = [];
          for (const el of document.querySelectorAll('[data-data]')) {
            const d = new Date(el.dataset.data + 'T12:00:00');
            const dia = new Intl.DateTimeFormat('pt-BR', { weekday: 'long' }).format(d).replace('-feira', '');
            if (!el.textContent.toLowerCase().startsWith(dia.toLowerCase())) datas.push(`${el.dataset.data}: "${el.textContent.trim()}" (devia começar por ${dia})`);
          }
          return { rola: document.documentElement.scrollWidth > innerWidth, pequenos, miudos, principais, componentes, datas };
        });
        const onde = `${arq} (${largura} px, ${tema === 'dark' ? 'escuro' : 'claro'})`;
        if (r.rola) erro(onde, 'rola para o lado');
        for (const p of r.pequenos) erro(onde, `alvo menor que 44 px: ${p}`);
        for (const m of r.miudos.slice(0, 5)) erro(onde, `texto abaixo de 12 px: ${m}`);
        if (!r.componentes && r.principais > 1) erro(onde, `${r.principais} botões principais visíveis; a regra é um por tela (DEC-048)`);
        for (const d of r.datas) erro(onde, `dia da semana errado: ${d}`);
        await ctx.close();
      }
    }
  }
  // 14. O respiro entre as seções da página inicial (DEC-297): o espaço entre o fim do texto de uma seção numerada e o
  // começo do texto da próxima é o mesmo em todas, igual ao token --cena-respiro, nos dois modos (leve e 3D: o 3D é
  // só o CSS de [data-pulso="3d"], então a medida não depende do WebGL) no celular, no iPad, no iPad deitado e no computador.
  if (paginas.includes('index.html')) {
    for (const [largura, altura] of [[390, 844], [820, 1180], [1024, 768], [1440, 900]]) {
      for (const modo of ['leve', '3d']) {
        const ctx = await nav.newContext({ viewport: { width: largura, height: altura }, colorScheme: 'dark' });
        const pg = await ctx.newPage();
        await pg.goto(`http://localhost:${porta}/index.html?leve`, { waitUntil: 'load' });
        const r = await pg.evaluate(async (m) => {
          document.documentElement.dataset.pulso = m;
          await document.fonts.ready;
          const sonda = document.createElement('div');
          sonda.style.height = 'var(--cena-respiro)';
          document.body.append(sonda);
          const esperado = sonda.getBoundingClientRect().height;
          sonda.remove();
          const caixas = [...document.querySelectorAll('.cena > .cena__texto')].map((e) => e.getBoundingClientRect());
          const nomes = [...document.querySelectorAll('.cena > .cena__texto .cena__numero')].map((e) => e.textContent.trim());
          return { esperado, espacos: caixas.slice(1).map((b, i) => ({ entre: `${nomes[i]} e ${nomes[i + 1]}`, px: b.top - caixas[i].bottom })) };
        }, modo);
        const onde = `index.html (${largura}×${altura}, ${modo})`;
        if (r.espacos.length < 2) erro(onde, 'menos de três seções numeradas: a medida do respiro não conferiu nada');
        if (!(r.esperado > 0)) { erro(onde, 'falta o token --cena-respiro em assets/design/tokens.css (DEC-297)'); await ctx.close(); continue; }
        for (const e of r.espacos) {
          if (Math.abs(e.px - r.esperado) > 1) erro(onde, `o respiro entre as seções ${e.entre} é de ${Math.round(e.px)} px; todas têm de ter ${Math.round(r.esperado)} px (--cena-respiro, DEC-297)`);
        }
        await ctx.close();
      }
    }
  }
  await nav.close(); servidor.close();
}

// ---------- 11. Nenhum endereço de servidor no repositório ----------
{
  // Todo arquivo de texto do repositório (também prototipo/direcoes/, que é publicado). O IPv4 só conta sem dígito nem
  // ponto colado (assim a versão 1.2.3 e o caminho de SVG "0.5.5.5.5" não contam).
  const SERVIDOR = /\b(?:sslip|nip)\.io\b|(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])|\/webhook\/[a-z]/i;
  const { execFileSync } = await import('node:child_process');
  let todos;
  try { todos = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: RAIZ, encoding: 'utf8' }).split('\n').filter(Boolean); }
  catch (e) { todos = listar('.', ['']); }
  for (const arq of todos) {
    let txt;
    try { txt = fs.readFileSync(path.join(RAIZ, arq)); } catch (e) { continue; }
    if (txt.includes(0)) continue;   // binário (fonte, imagem)
    txt.toString('utf8').split('\n').forEach((l, i) => {
      if (l.includes('const SERVIDOR =')) return;   // a própria regra
      if (SERVIDOR.test(l)) erro(`${arq}:${i + 1}`, 'endereço de servidor escrito no repositório público (vai pelo segredo N8N_URL, DEC-128)');
    });
  }
  const cfg = path.join(RAIZ, 'assets/config.js');
  if (!fs.existsSync(cfg)) erro('assets/config.js', 'falta o arquivo da configuração do app');
  else if (!/api:\s*''/.test(fs.readFileSync(cfg, 'utf8'))) erro('assets/config.js', "a API fica vazia no repositório (api: ''); o endereço entra só na publicação");
}

// ---------- 12. O site: noindex, sitemap, FAQPage e robots.txt ----------
{
  const BASE = 'https://blushingmoonlight.github.io/toada/';
  const robotsDa = (html) => ((html.match(/<meta name="robots" content="([^"]*)"/) || [])[1] || '');
  for (const arq of [...listar('prototipo', ['.html']), ...listar('app', ['.html'])]) {
    if (!/noindex/.test(robotsDa(fs.readFileSync(path.join(RAIZ, arq), 'utf8')))) erro(arq, 'o app e o protótipo ficam fora dos buscadores: falta <meta name="robots" content="noindex, nofollow">');
  }
  const { execFileSync } = await import('node:child_process');
  const git = (...a) => { try { return execFileSync('git', a, { cwd: RAIZ, encoding: 'utf8', env: { ...process.env, TZ: 'America/Sao_Paulo' } }).trim(); } catch (e) { return ''; } };
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const mapa = fs.existsSync(path.join(RAIZ, 'sitemap.xml')) ? fs.readFileSync(path.join(RAIZ, 'sitemap.xml'), 'utf8') : '';
  if (!mapa) erro('sitemap.xml', 'falta o sitemap do site');
  const noMapa = new Map([...mapa.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)].map((m) => [m[1], m[2]]));
  if ([...mapa.matchAll(/<loc>/g)].length !== noMapa.size) erro('sitemap.xml', 'toda <url> leva <loc> e <lastmod>, nessa ordem');
  const enderecoDe = (arq) => BASE + arq.replace(/(^|\/)index\.html$/, '$1');
  const vistos = new Set();
  for (const arq of SITE()) {
    const html = fs.readFileSync(path.join(RAIZ, arq), 'utf8');
    const robots = robotsDa(html);
    const end = enderecoDe(arq);
    if (!robots) { erro(arq, 'página do site sem <meta name="robots">'); continue; }
    if (/noindex/.test(robots)) { if (noMapa.has(end)) erro('sitemap.xml', `${end} tem noindex e não entra no sitemap`); continue; }
    vistos.add(end);
    if (!html.includes(`<link rel="canonical" href="${end}">`)) erro(arq, `falta o canônico ${end}`);
    const lastmod = noMapa.get(end);
    if (!lastmod) { erro('sitemap.xml', `falta ${end} (a página pede índice)`); continue; }
    if (lastmod > hoje) erro('sitemap.xml', `${end}: lastmod ${lastmod} no futuro`);
    // A última mudança: a mudança não gravada é de hoje; senão, a data do último commit da página (horário de Brasília).
    const mudou = git('status', '--porcelain', '--', arq) ? hoje : git('log', '-1', '--format=%cd', '--date=format-local:%Y-%m-%d', '--', arq);
    if (mudou && mudou > lastmod) erro('sitemap.xml', `${end} mudou em ${mudou}, depois do lastmod ${lastmod}`);
  }
  for (const end of noMapa.keys()) if (!vistos.has(end)) erro('sitemap.xml', `${end} não é uma página do site que pede índice`);

  // O FAQPage é o que está visível (a mesma ordem e o mesmo texto).
  const inicio = fs.existsSync(path.join(RAIZ, 'index.html')) ? fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8') : '';
  if (inicio) {
    const limpo = (t) => t.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
    const visiveis = [...inicio.matchAll(/<details class="pergunta"><summary class="pergunta__titulo">([\s\S]*?)<\/summary><p[^>]*>([\s\S]*?)<\/p><\/details>/g)].map((m) => [limpo(m[1]), limpo(m[2])]);
    let faq = [];
    try {
      const ld = JSON.parse((inicio.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) || [])[1] || '{}');
      const no = (ld['@graph'] || [ld]).find((n) => n['@type'] === 'FAQPage');
      faq = no ? no.mainEntity.map((q) => [q.name, q.acceptedAnswer && q.acceptedAnswer.text]) : [];
      if (!no) erro('index.html', 'falta o FAQPage no JSON-LD');
      for (const tipo of ['Organization', 'WebSite', 'SoftwareApplication']) if (!(ld['@graph'] || []).some((n) => n['@type'] === tipo)) erro('index.html', `falta o ${tipo} no JSON-LD`);
      const app = (ld['@graph'] || []).find((n) => n['@type'] === 'SoftwareApplication') || {};
      if (app.offers || app.aggregateRating || app.review) erro('index.html', 'o SoftwareApplication vai sem preço e sem nota (DEC-150: nada de oferta nem avaliação inventada)');
    } catch (e) { erro('index.html', `o JSON-LD não se lê: ${e.message}`); }
    if (JSON.stringify(faq) !== JSON.stringify(visiveis)) erro('index.html', `o FAQPage (${faq.length}) difere das perguntas visíveis (${visiveis.length}): o mesmo texto, na mesma ordem`);
  }
  const robotsTxt = fs.existsSync(path.join(RAIZ, 'robots.txt')) ? fs.readFileSync(path.join(RAIZ, 'robots.txt'), 'utf8') : '';
  if (!/^Sitemap: https:\/\/\S+\/sitemap\.xml$/m.test(robotsTxt)) erro('robots.txt', 'falta o robots.txt com a linha "Sitemap:" no fim (DEC-155)');
  if (fs.existsSync(path.join(RAIZ, 'llms.txt'))) erro('llms.txt', 'sem llms.txt (como no RXSync): nenhum assistente o usa');
}

// ---------- 13. Nenhum link nem redirecionamento para arquivo que não está publicado ----------
// Toda página do app/, do protótipo e do site; todo href e src do HTML, o manifesto e todo caminho escrito nos scripts
// (location.replace, return 'x.html', a lista do service worker) tem de levar a um arquivo do repositório que o Pages
// publica (o Jekyll deixa de fora o que começa com "_" ou "."). O caminho de um script vale a partir da pasta de cada
// página que o carrega: basta uma. Foi o "hoje.html" depois de criar a conta, um 404 (DEC-164 do toada-sistema).
{
  const publicado = (rel) => {
    const limpo = path.posix.normalize(rel);
    if (limpo.startsWith('..') || limpo.split('/').some((p) => /^[._]/.test(p) && p !== '.')) return false;
    const f = path.join(RAIZ, limpo);
    if (!fs.existsSync(f)) return false;
    return fs.statSync(f).isDirectory() ? fs.existsSync(path.join(f, 'index.html')) : true;
  };
  const EXTERNO = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\{)/i;
  const alvo = (v) => v.replace(/[?#].*$/, '');
  const paginas = [...listar('app', ['.html']), ...listar('prototipo', ['.html']), ...SITE(), ...['404.html'].filter((f) => fs.existsSync(path.join(RAIZ, f)))];
  const quemCarrega = new Map(); // script → pastas das páginas que o carregam
  for (const arq of paginas) {
    const dir = path.posix.dirname(arq);
    const html = fs.readFileSync(path.join(RAIZ, arq), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    for (const m of html.matchAll(/\s(?:href|src|action|poster)\s*=\s*"([^"]*)"/g)) {
      const v = m[1].trim();
      if (!v || EXTERNO.test(v)) continue;
      if (v.startsWith('/')) { erro(arq, `caminho a partir da raiz do domínio ("${v}"): no Pages o site fica em /toada/, use caminho relativo (DEC-103)`); continue; }
      const rel = path.posix.join(dir, alvo(v));
      if (!publicado(rel)) erro(arq, `leva a "${v}", que não está publicado`);
    }
    for (const m of html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)) {
      if (EXTERNO.test(m[1])) continue;
      const js = path.posix.join(dir, alvo(m[1]));
      if (!quemCarrega.has(js)) quemCarrega.set(js, new Set());
      quemCarrega.get(js).add(dir);
    }
  }
  // O service worker é registrado pelo app.js, a partir da pasta dele.
  for (const sw of listar('app', ['sw.js'])) quemCarrega.set(sw, new Set([path.posix.dirname(sw)]));
  const CAMINHO = /(['"])((?:\.\.?\/)*[A-Za-z0-9_\-/.]*\.(?:html|js|css|svg|png|webmanifest|woff2))(?:[?#][^'"]*)?\1/g;
  for (const [js, dirs] of quemCarrega) {
    if (!fs.existsSync(path.join(RAIZ, js))) continue;
    const fonte = fs.readFileSync(path.join(RAIZ, js), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const m of fonte.matchAll(CAMINHO)) {
      const v = m[2];
      // Caminho montado: RAIZ + 'x.html' vale a partir da pasta do próprio script (o RAIZ do app.js é a pasta dele);
      // 'comeco/' + (x || 'y.html') vale como 'comeco/y.html'. Outro literal depois de um "+" é um pedaço (passo +
      // '.html') e fica de fora; o que vem antes de um "+" só conta quando já traz o "?" ('confirmar.html?v=' + id).
      // Limite: um caminho de script passa se existir a partir de uma das pastas que carregam o script.
      const linha = fonte.slice(Math.max(0, m.index - 80), m.index).split('\n').pop();
      const depois = fonte.slice(m.index + m[0].length).match(/^\s*\+/);
      let pastas = [...dirs], caminho = v;
      if (/\bRAIZ\s*\+\s*$/.test(linha)) pastas = [path.posix.dirname(js)];
      else {
        const prefixo = linha.match(/(['"])([A-Za-z0-9_\-/.]+\/)\1\s*\+\s*\([^;'"]*\|\|\s*$/);
        if (prefixo) caminho = prefixo[2] + v;
        else if (/\+\s*\(?[\w.$()\s|&]*$/.test(linha)) continue;
      }
      if (depois && !/[?#]/.test(m[0])) continue;
      if (v.startsWith('/')) { erro(js, `caminho a partir da raiz do domínio ("${v}"): use caminho relativo (DEC-103)`); continue; }
      if (!pastas.some((d) => publicado(path.posix.join(d, caminho)))) erro(js, `leva a "${caminho}", que não está publicado (a partir de ${pastas.join(', ')})`);
    }
  }
  // O manifesto do app: start_url, scope e os ícones.
  for (const man of listar('app', ['.webmanifest'])) {
    const dir = path.posix.dirname(man);
    try {
      const j = JSON.parse(fs.readFileSync(path.join(RAIZ, man), 'utf8'));
      for (const v of [j.start_url, j.scope, ...(j.icons || []).map((i) => i.src)].filter(Boolean)) {
        if (!EXTERNO.test(v) && !publicado(path.posix.join(dir, alvo(v)))) erro(man, `leva a "${v}", que não está publicado`);
      }
    } catch (e) { erro(man, `o manifesto não se lê: ${e.message}`); }
  }
}

if (!SO_ESTATICO) await conferirPaginas();

const unicos = [...new Set(erros)];
for (const a of avisos) console.log(`⚠️  ${a}`);
if (unicos.length) {
  console.log(`❌ ${unicos.length} problema(s) de design:`);
  for (const e of unicos) console.log(`   - ${e}`);
  process.exit(1);
}
console.log('✅ Design conferido: tokens, contraste, alvos, texto, rolagem, botão principal, datas, palavras, o site (índice, sitemap e FAQPage) e os links (nada leva a arquivo que não está publicado).');
