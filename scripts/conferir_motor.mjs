#!/usr/bin/env node
// Toada — conferir_motor.mjs (DEC-174 do toada-sistema, a revisão do toada-sistema#150): acusa quando a conta das metas do app (app/motor.js) muda e a
// do servidor (toada.calcular_metas, no toada-sistema) não acompanha.
//
// O que faz: roda o Motor.metas() nos 17 cenários inventados de scripts/motor_cenarios.json (a mesma entrada do
//   cenarios/cenarios.json do toada-sistema, com a data fixa do arquivo) e compara o gasto, as calorias, a proteína, a
//   água e as refeições com o que ficou gravado. O gravado é a conta que o servidor confere: o testar_metas.mjs do
//   toada-sistema prova que ela bate com a do servidor. Se mudou, o servidor precisa de um SQL novo no toada-sistema,
//   no mesmo par de PRs.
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
const conta = (entrada) => { const m = Motor.metas(entrada, agora); return Object.fromEntries(CAMPOS.map((k) => [k, m[k] ?? null])); };

if (GRAVAR) {
  for (const c of base.cenarios) c.metas = conta(c.entrada);
  fs.writeFileSync(ARQ, JSON.stringify(base, null, 2) + '\n');
  console.log(`Gravada a conta de ${base.cenarios.length} cenários. Confira no toada-sistema: node scripts/testar_metas.mjs.`);
  process.exit(0);
}

let mudou = 0;
for (const c of base.cenarios) {
  const agoraConta = conta(c.entrada);
  const dif = CAMPOS.filter((k) => agoraConta[k] !== c.metas[k]);
  if (dif.length) {
    mudou++;
    console.log(`✗ ${c.cenario} ${c.titulo}: ` + dif.map((k) => `${k} gravado ${c.metas[k]} × app ${agoraConta[k]}`).join('; '));
  }
}
if (mudou) {
  console.log(`::error title=A conta das metas mudou::O app/motor.js mudou a conta em ${mudou} cenário(s). O servidor não acompanha sozinho: ` +
    'abra o par no toada-sistema (um SQL novo com a toada.calcular_metas e o testar_metas.mjs passando), diga a ordem do Merge ' +
    'e grave a conta nova aqui com node scripts/conferir_motor.mjs --gravar.');
  process.exit(1);
}
console.log(`A conta das metas do app é a gravada nos ${base.cenarios.length} cenários (a que o servidor confere).`);
