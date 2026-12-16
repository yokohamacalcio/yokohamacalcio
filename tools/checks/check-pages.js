#!/usr/bin/env node
/* tools/checks/check-pages.js — le pagine si aprono senza errori, in tutte le lingue?
   Avvia un piccolo server locale sulla cartella del sito e apre ogni pagina (tranne admin) in ogni lingua
   di js/common.js con un browser vero (Playwright/Chromium). Segnala:
     ❌ errori JavaScript nella pagina
     ⚠️  testo giapponese rimasto nelle lingue diverse dal giapponese (esclusi i nomi presi dai dati:
        giocatori, avversari, campi, allenamenti)
   e controlla che contact.html?type=trial#training porti al calendario delle prove (reclutamento aperto)
   e che, con il reclutamento chiuso (club.json), spariscano i pulsanti di prova e compaia l'avviso.
   Le risorse esterne (CDN, font, hub) possono essere bloccate: non contano come errori.
   Uso:  npm install --no-save playwright && npx playwright install chromium   (una volta)
         node tools/checks/check-pages.js [pagina.html ...]                     (exit 1 se ci sono errori) */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const root = path.resolve(__dirname, '..', '..');
let chromium; try { ({ chromium } = require('playwright')); } catch (_) { console.error('Serve Playwright: npm install --no-save playwright && npx playwright install chromium'); process.exit(2); }

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.ics': 'text/calendar', '.xml': 'application/xml' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});

const read = f => { try { return JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); } catch (_) { return null; } };
const known = new Set(); const add = v => { if (typeof v === 'string' && v.trim()) known.add(v.trim()); };
(read('players.json') || []).forEach(p => ['name_kanji', 'name_kana', 'name_romaji'].forEach(k => add(p[k])));
Object.values(read('opponents.json') || {}).forEach(o => Object.values(o.name || {}).forEach(add));
Object.values(read('locations.json') || {}).forEach(l => ['ja', 'it', 'en', 'name'].forEach(k => add(l[k])));
(read('trainings.json') || []).forEach(t => { add(t.venue); Object.values(t.title || {}).forEach(add); });
JSON.stringify(read('matches.json') || []).match(/"[^"]*"/g).forEach(s => s.slice(1, -1).split(/[,、]/).forEach(x => add(x.replace(/\s*(x\d+|\(.*\))\s*$/i, ''))));
const JA = /[぀-ヿ一-龯]/;
const isData = t => [...known].some(n => JA.test(n) && t.includes(n) && !JA.test(t.split(n).join('')));

const langs = (fs.readFileSync(path.join(root, 'js', 'common.js'), 'utf8').match(/const LANGS = \[([^\]]*)\]/) || [, "'ja'"])[1].match(/'(\w+)'/g).map(s => s.slice(1, -1));
const pages = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(root).filter(f => f.endsWith('.html') && f !== 'admin.html');

server.listen(0, async () => {
  const base = `http://localhost:${server.address().port}/`; let errors = 0, warnings = 0;
  const browser = await chromium.launch();
  for (const lang of langs) for (const page of pages) {
    const p = await browser.newPage({ viewport: { width: 1280, height: 900 } }); const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.route(u => !u.href.startsWith(base), r => r.abort());   // niente rete esterna: risultato ripetibile
    await p.goto(`${base}${page}?lang=${lang}`, { waitUntil: 'networkidle' }).catch(e => errs.push('navigazione: ' + e.message));
    await p.waitForTimeout(500);
    let leftovers = [];
    if (lang !== 'ja') {
      const texts = await p.evaluate(() => {
        const out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
        while ((n = w.nextNode())) { const el = n.parentElement; if (el && /^(SCRIPT|STYLE|NOSCRIPT)$/.test(el.tagName)) continue; const t = n.textContent.trim(); if (t) out.push(t); }
        document.querySelectorAll('[placeholder],[title],[aria-label]').forEach(e => ['placeholder', 'title', 'aria-label'].forEach(a => e.getAttribute(a) && out.push(e.getAttribute(a))));
        out.push(document.title); return out;
      });
      leftovers = [...new Set(texts.filter(t => JA.test(t) && !isData(t)))];
    }
    errors += errs.length; warnings += leftovers.length;
    const mark = errs.length ? '❌' : leftovers.length ? '⚠️ ' : '✅';
    console.log(`${mark} ${lang} ${page}` + (errs.length ? ` errori JS: ${errs.join(' | ').slice(0, 200)}` : '') + (leftovers.length ? ` testo giapponese: ${leftovers.slice(0, 6).map(s => JSON.stringify(s.slice(0, 30))).join(', ')}${leftovers.length > 6 ? ` (+${leftovers.length - 6})` : ''}` : ''));
    await p.close();
  }
  if (!process.argv.slice(2).length || pages.includes('contact.html') || pages.includes('index.html')) {
    /* interruttore "reclutamento" (club.json): provo entrambi gli stati, sostituendo il file nella risposta */
    const open = async (url, on) => {
      const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      await p.route(u => !u.href.startsWith(base), r => r.abort());
      await p.route(u => /\/club\.json/.test(u.pathname), r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ recruiting_players: on }) }));
      await p.goto(base + url, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(500);
      return p;
    };
    const report = (ok, msg) => { if (!ok) warnings++; console.log(`${ok ? '✅' : '⚠️ '} ${msg}`); };
    for (const on of [true, false]) {
      const tag = on ? 'reclutamento ON ' : 'reclutamento OFF';
      let p = await open('contact.html?type=trial#training', on);
      const c = await p.evaluate(() => {
        const el = document.getElementById('trialDatesWrapper'), o = document.querySelector('#category option[value="trial"]');
        const vis = e => !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0;
        return { top: vis(el) ? Math.round(el.getBoundingClientRect().top) : null, trial: !!o && !o.disabled, note: vis(document.querySelector('.rec-note')) };
      });
      if (on) report(c.top !== null && c.top >= 0 && c.top < 300 && c.trial && !c.note, `${tag} contact.html?type=trial#training: calendario a ${c.top}px dall'alto (atteso < 300), opzione prova attiva, nessun avviso`);
      else report(c.top === null && !c.trial && c.note, `${tag} contact.html?type=trial#training: opzione prova nascosta, avviso visibile`);
      await p.close();
      p = await open('index.html', on);
      const i = await p.evaluate(() => {
        const vis = e => !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0;
        return { recOn: [...document.querySelectorAll('.rec-on')].filter(e => !e.closest('.mobile-nav, .mobile-submenu, .dropdown-menu, .floating-cta')).map(vis), note: vis(document.querySelector('.rec-note')) };
      });
      const allOn = i.recOn.length > 0 && i.recOn.every(Boolean), allOff = i.recOn.every(v => !v);
      report(on ? allOn && !i.note : allOff && i.note, `${tag} index.html: ${i.recOn.filter(Boolean).length}/${i.recOn.length} elementi "rec-on" visibili, avviso ${i.note ? 'visibile' : 'nascosto'}`);
      await p.close();
    }
  }
  await browser.close(); server.close();
  console.log(errors ? `\n❌ ${errors} errori JS, ${warnings} avvisi` : `\n✅ nessun errore JS (${warnings} avvisi)`);
  process.exit(errors ? 1 : 0);
});
