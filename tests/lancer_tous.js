// lancer_tous.js — Lance chaque tests/test_*.js (npm test) et résume.
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const fichiers = fs.readdirSync(__dirname).filter((n) => /^test_.*\.js$/.test(n)).sort();
let echecs = 0;
for (const nom of fichiers) {
  const r = spawnSync(process.execPath, [path.join(__dirname, nom)], { encoding: 'utf8' });
  const ok = r.status === 0;
  if (!ok) echecs++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}`);
  if (!ok) console.log((r.stdout || '') + (r.stderr || ''));
}
console.log(`\n${fichiers.length - echecs}/${fichiers.length} fichiers de tests reussis`);
process.exit(echecs ? 1 : 0);
