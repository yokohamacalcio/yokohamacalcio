#!/usr/bin/env node
/* tools/checks/check-i18n.js — traduzioni complete e coerenti?
   Legge i dizionari (YC.register nelle pagine e nei js, SHARED/ARIA in js/common.js) e per ogni lingua
   rispetto al giapponese controlla: chiavi mancanti, numeri diversi (prezzi, età...), tag HTML diversi.
   Controlla anche che il testo scritto nell'HTML (quello che vedono motori di ricerca e AI senza
   JavaScript) non abbia numeri diversi dal dizionario giapponese.
   Uso:  node tools/checks/check-i18n.js          (exit 1 se mancano chiavi o i numeri non tornano)   */
'use strict';
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..', '..');
const rel = f => path.join(root, f);

/* estrae l'argomento di una chiamata/oggetto a partire dall'indice della parentesi di apertura */
function balanced(src, open) {
  const pair = { '(': ')', '{': '}' }[src[open]]; let depth = 0, str = null;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (str) { if (c === '\\') i++; else if (c === str) str = null; continue; }
    if (c === '"' || c === "'" || c === '`') { str = c; continue; }
    if (c === src[open]) depth++; else if (c === pair && !--depth) return src.slice(open, i + 1);
  }
  return null;
}
function dictsOf(file) {
  const src = fs.readFileSync(rel(file), 'utf8'), found = [];
  let i = -1;
  while ((i = src.indexOf('YC.register(', i + 1)) >= 0) {
    const arg = balanced(src, i + 'YC.register'.length);
    try { found.push(new Function('return ' + arg.slice(1, -1))()); } catch (e) { console.error(`⚠️  ${file}: dizionario non leggibile (${e.message})`); }
  }
  for (const name of ['SHARED', 'ARIA']) {
    const j = src.indexOf(`const ${name} = {`); if (j < 0) continue;
    const obj = balanced(src, src.indexOf('{', j));
    try { found.push(new Function('return ' + obj)()); } catch (e) { console.error(`⚠️  ${file}: ${name} non leggibile`); }
  }
  return found.reduce((acc, d) => { for (const l in d) acc[l] = Object.assign(acc[l] || {}, d[l]); return acc; }, {});
}
/* insieme dei numeri (2.000 = 2,000 = 2000; ripetizioni ignorate): se una lingua ha un importo che l'altra non ha, è un errore */
const numbers = s => [...new Set((String(s).replace(/(\d)[.,\s](?=\d{3}\b)/g, '$1').match(/\d+/g) || []).filter(n => n.length > 1 || +n > 2))].sort().join(',');
const tags = s => (String(s).match(/<\/?[a-z]+/gi) || []).map(t => t.toLowerCase()).sort().join('');
const plain = s => String(s).replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, '');

const files = [...fs.readdirSync(root).filter(f => f.endsWith('.html') && f !== 'admin.html'),
  ...fs.readdirSync(rel('js')).filter(f => f.endsWith('.js') && !f.startsWith('admin')).map(f => 'js/' + f)];
let errors = 0, warnings = 0;
for (const file of files) {
  const d = dictsOf(file); if (!d.ja) continue;
  const ja = d.ja, langs = Object.keys(d).filter(l => l !== 'ja');
  const lines = [];
  for (const l of langs) {
    const L = d[l], missing = Object.keys(ja).filter(k => !(k in L));
    const nums = Object.keys(ja).filter(k => k in L && numbers(ja[k]) !== numbers(L[k]));
    const tg = Object.keys(ja).filter(k => k in L && tags(ja[k]) !== tags(L[k]));
    errors += missing.length + nums.length; warnings += tg.length;
    if (missing.length) lines.push(`  ❌ ${l}: mancano ${missing.length} chiavi: ${missing.slice(0, 8).join(', ')}${missing.length > 8 ? '…' : ''}`);
    nums.forEach(k => lines.push(`  ❌ ${l}: numeri diversi in ${k}\n       ja: ${ja[k]}\n       ${l}: ${L[k]}`));
    tg.forEach(k => lines.push(`  ⚠️  ${l}: tag HTML diversi in ${k}`));
  }
  if (file.endsWith('.html')) {   // testo di partenza nell'HTML vs dizionario giapponese
    const html = fs.readFileSync(rel(file), 'utf8'), re = /<(\w+)[^>]*\sdata-i18n="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/g; let m;
    while ((m = re.exec(html))) {
      const [, , key, inner] = m; if (!(key in ja) || !inner.trim() || inner.includes('${')) continue;
      if (numbers(inner) && numbers(inner) !== numbers(ja[key])) { errors++; lines.push(`  ❌ HTML ≠ dizionario in ${key} (motori di ricerca e AI leggono l'HTML)\n       HTML: ${plain(inner).slice(0, 120)}\n       ja:   ${plain(ja[key]).slice(0, 120)}`); }
    }
  }
  console.log(`${lines.length ? '' : '✅ '}${file}: ${Object.keys(ja).length} chiavi, lingue ${['ja', ...langs].join('/')}`);
  lines.forEach(x => console.log(x));
}
console.log(errors ? `\n❌ ${errors} problemi, ${warnings} avvisi` : `\n✅ nessun problema (${warnings} avvisi)`);
process.exit(errors ? 1 : 0);
