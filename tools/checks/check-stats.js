#!/usr/bin/env node
/* tools/checks/check-stats.js — stats.json è coerente con i dati?
   Ricalcola le statistiche con lo stesso codice del pannello admin (js/admin-stats.js) e le confronta con
   stats.json; controlla anche che i "caps" in players.json siano allineati.
   Uso:  node tools/checks/check-stats.js          (exit 1 se c'è una differenza)        */
'use strict';
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..', '..');
const read = f => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const S = require(path.join(root, 'js', 'admin-stats.js'));

const players = read('players.json'), matches = read('matches.json'), file = read('stats.json');
const built = S.build(players, matches);
const problems = [];

const ids = o => Object.keys(o || {}).sort();
const onlyFile = ids(file.players).filter(id => !(id in built.players));
const onlyBuilt = ids(built.players).filter(id => !((file.players || {})[id]));
if (onlyFile.length) problems.push(`in stats.json ma non in rosa: ${onlyFile.join(', ')}`);
if (onlyBuilt.length) problems.push(`in rosa ma non in stats.json: ${onlyBuilt.join(', ')}`);
for (const id of ids(built.players)) {
  if (!file.players || !file.players[id]) continue;
  if (JSON.stringify(file.players[id]) !== JSON.stringify(built.players[id])) problems.push(`statistiche diverse per ${id}`);
}
if (JSON.stringify(file.team_totals) !== JSON.stringify(built.team_totals)) problems.push('team_totals diversi');
if (JSON.stringify(file.rankings) !== JSON.stringify(built.rankings)) problems.push('rankings diversi');
players.forEach(p => { const st = built.players[p.id]; if (st && (p.caps || 0) !== st.caps) problems.push(`caps di ${p.id}: players.json ${p.caps || 0}, calcolato ${st.caps}`); });

const audit = S.audit(matches, players);
const count = l => audit.filter(a => a.level === l).length;
console.log(`giocatori ${ids(built.players).length} · partite ${matches.length} · controllo coerenza: ${count('error')} errori, ${count('warn')} avvisi, ${count('info')} info`);
audit.filter(a => a.level === 'error').forEach(a => console.log(`  ⛔ ${a.id} ${a.date}: ${a.text}`));
if (problems.length) {
  console.log(`❌ stats.json non coincide con il calcolo dell'admin (${problems.length}):`);
  problems.forEach(p => console.log('  - ' + p));
  console.log('   Correzione: pannello admin → "Ricalcola stats.json e caps" (oppure salvare una partita).');
  process.exit(1);
}
console.log('✅ stats.json e caps coincidono con il calcolo dell\'admin.');
