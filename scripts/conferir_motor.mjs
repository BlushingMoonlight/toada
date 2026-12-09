#!/usr/bin/env node
// Toada — conferir_motor.mjs (DEC-174 do toada-sistema, a revisão do toada-sistema#150): acusa quando a conta das metas do app (app/motor.js) muda e a
// do servidor (toada.calcular_metas, no toada-sistema) não acompanha.
//
// O que faz: roda o Motor.metas() nos 17 cenários inventados de scripts/motor_cenarios.json (a mesma entrada do
//   cenarios/cenarios.json do toada-sistema, com a data fixa do arquivo) e nos casos de borda ("bordas": os 18 anos
//   feitos hoje e amanhã e o modo cuidado, cópia do cenarios/bordas.json de lá, com a data de nascimento tirada da data
//   fixa, menos os anos e os dias de cada caso) e compara o gasto, as calorias, a proteína, a
//   água, as refeições e as restrições (a faixa, o modo cuidado, o que fica pausado) com o que ficou gravado. O gravado
//   é a conta do dia do Merge, que o testar_metas.mjs do toada-sistema prova igual à do servidor (lá com a data do dia
//   e, no modo cuidado, sem déficit no servidor). Se mudou, o servidor precisa de um SQL novo no toada-sistema, no
//   mesmo par de PRs.
// As entradas são uma cópia das do cenarios/cenarios.json e do cenarios/bordas.json do toada-sistema: mudou lá, copie
// para cá no mesmo par.
// Como rodar (na raiz do repositório toada; só Node, sem navegador nem banco):
//   node scripts/conferir_motor.mjs           → confere (sai com código 1 se a conta mudou)
//   node scripts/conferir_motor.mjs --gravar  → grava a conta nova, depois do PR do toada-sistema com o SQL que acompanha
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARQ = path.join(RAIZ, 'scripts', 'motor_cenarios.json');
const GRAVAR = process.argv.includes('--gravar');
const CAMPOS = ['gasto', 'calorias', 'proteina', 'agua', 'refeicoes'];

const modulo = { exports: {} };
vm.runInNewContext(fs.readFileSync(path.join(RAIZ, 'app', 'motor.js'), 'utf8'),
  { module: modulo, exports: modulo.exports, console, Date, Math, JSON });
const Motor = modulo.exports;

const base = JSON.parse(fs.readFileSync(ARQ, 'utf8'));
const agora = new Date(base.agora);
const conta = (entrada) => { const m = Motor.metas(entrada, agora); return { ...Object.fromEntries(CAMPOS.map((k) => [k, m[k] ?? null])), restricoes: m.restricoes }; };
// A borda: a data de nascimento sai da data fixa em Brasília (a mesma do motor), menos os anos e os dias do caso
// (dias negativos: depois), como o testar_metas.mjs faz com a data do dia.
const hoje = new Date(agora.getTime() - 3 * 3600 * 1000);
// No 29 de fevereiro, o ano do nascimento pode não ter o dia: vale o 28 (o dia não pode passar para março).
const nascimento = ({ anos, dias }) => {
  const a = hoje.getUTCFullYear() - anos, m = hoje.getUTCMonth();
  const d = Math.min(hoje.getUTCDate(), new Date(Date.UTC(a, m + 1, 0)).getUTCDate());
  return new Date(Date.UTC(a, m, d - dias)).toISOString().slice(0, 10);
};
const bordas = (base.bordas || []).map((b) => ({ ref: b, cenario: b.borda, titulo: b.titulo, entrada: { ...b.entrada, data_nascimento: nascimento(b.idade) } }));
const todos = [...base.cenarios.map((c) => ({ ref: c, cenario: c.cenario, titulo: c.titulo, entrada: c.entrada })), ...bordas];

if (GRAVAR) {
  for (const c of todos) c.ref.metas = conta(c.entrada);
  fs.writeFileSync(ARQ, JSON.stringify(base, null, 2) + '\n');
  console.log(`Gravada a conta de ${base.cenarios.length} cenários e ${bordas.length} casos de borda. Confira no toada-sistema: node scripts/testar_metas.mjs.`);
  process.exit(0);
}

let mudou = 0;
for (const { ref: { metas: gravado = {} }, cenario, titulo, entrada } of todos) {
  const c = { cenario, titulo, metas: { restricoes: {}, ...gravado } };
  const agoraConta = conta(entrada);
  const dif = CAMPOS.filter((k) => agoraConta[k] !== c.metas[k]);
  for (const [k, v] of Object.entries({ ...c.metas.restricoes, ...agoraConta.restricoes })) {
    if (JSON.stringify(agoraConta.restricoes[k]) !== JSON.stringify(c.metas.restricoes[k])) dif.push(`restricoes.${k}`);
  }
  if (dif.length) {
    mudou++;
    console.log(`✗ ${c.cenario} ${c.titulo}: ` + dif.map((k) => k.startsWith('restricoes.') ? `${k} mudou` : `${k} gravado ${c.metas[k]} × app ${agoraConta[k]}`).join('; '));
  }
}
if (mudou) {
  console.log(`::error title=A conta das metas mudou::O app/motor.js mudou a conta em ${mudou} cenário(s). O servidor não acompanha sozinho: ` +
    'abra o par no toada-sistema (um SQL novo com a toada.calcular_metas e o testar_metas.mjs passando), diga a ordem do Merge ' +
    'e grave a conta nova aqui com node scripts/conferir_motor.mjs --gravar.');
  process.exit(1);
}
console.log(`A conta das metas do app é a gravada nos ${base.cenarios.length} cenários e nos ${bordas.length} casos de borda (a que o servidor confere).`);
