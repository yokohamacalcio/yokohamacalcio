#!/usr/bin/env node
/* tools/checks/check-pages.js — le pagine si aprono senza errori, in tutte le lingue?
   Avvia un piccolo server locale sulla cartella del sito e apre ogni pagina (tranne admin) in ogni lingua
   di js/common.js con un browser vero (Playwright/Chromium). Segnala:
     ❌ errori JavaScript nella pagina
     ⚠️  testo giapponese rimasto nelle lingue diverse dal giapponese (esclusi i nomi presi dai dati:
        giocatori, avversari, campi, allenamenti)
   e controlla che contact.html?type=trial#training porti al calendario delle prove.
   In più verifica i tre stati del reclutamento giocatori (API YC Hub /recruitment
   simulata): aperto, chiuso (CTA/menu/footer join nascosti, avviso su join,
   opzione prova disabilitata nel form, title senza メンバー募集) e API assente
   (fallback aperto).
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
  if (!process.argv.slice(2).length || pages.includes('contact.html')) {   // il link "#training" porta al calendario?
    const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await p.route(u => !u.href.startsWith(base), r => r.abort());
    await p.goto(`${base}contact.html?type=trial#training`, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(500);
    const top = await p.evaluate(() => { const el = document.getElementById('trialDatesWrapper'); return el ? Math.round(el.getBoundingClientRect().top) : null; });
    const ok = top !== null && top >= 0 && top < 300;
    if (!ok) warnings++;
    console.log(`${ok ? '✅' : '⚠️ '} contact.html?type=trial#training: calendario a ${top}px dall'alto (atteso < 300)`);
    await p.close();
  }
  // Reclutamento giocatori: aperto / chiuso / API assente (fallback aperto)
  const recruitingPage = async (value) => {
    const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await p.route(u => !u.href.startsWith(base), r => r.abort());
    if (value !== 'absent') await p.route('**/api/public/recruitment*', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ recruiting_players: value }) }));
    else await p.route('**/api/public/recruitment*', r => r.fulfill({ status: 404, contentType: 'application/json', body: '{}' }));
    return p;
  };
  const vis = (p, sel) => p.evaluate(q => { const el = document.querySelector(q); return !!el && getComputedStyle(el).display !== 'none'; }, sel);
  { // chiuso: niente CTA/menu/footer join, avviso, form prova disabilitato, title pulito
    const p = await recruitingPage(false);
    await p.goto(`${base}index.html?lang=ja`, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(500);
    const checks = {
      stato: await p.evaluate(() => document.documentElement.dataset.recruiting),
      heroJoin: await vis(p, '.hero-btn-primary'),
      sezioneJoin: await vis(p, '#join'),
      footerJoin: await vis(p, '.footer a[href="join.html"]'),
      menuTrial: await vis(p, '.main-nav a[href*="type=trial"]'),
      title: await p.title()
    };
    await p.goto(`${base}join.html?lang=ja`, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(500);
    checks.avvisoJoin = await vis(p, '[data-recruiting-notice]');
    checks.prossimeProve = await vis(p, '#next');
    await p.goto(`${base}contact.html?type=trial&lang=ja`, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(500);
    checks.form = await p.evaluate(() => { const o = document.querySelector('#category option[value="trial"]'); const st = document.querySelector('#category option[value="staff"]'); return { categoria: document.getElementById('category').value, provaDisabilitata: !!(o && o.disabled && o.hidden), staffAttiva: !!(st && !st.disabled) }; });
    const ok = checks.stato === 'closed' && !checks.heroJoin && !checks.sezioneJoin && !checks.footerJoin && !checks.menuTrial
      && !checks.title.includes('メンバー募集') && checks.avvisoJoin && !checks.prossimeProve
      && checks.form.categoria !== 'trial' && checks.form.provaDisabilitata && checks.form.staffAttiva;
    if (!ok) errors++;
    console.log(`${ok ? '✅' : '❌'} reclutamento CHIUSO: ${JSON.stringify(checks)}`);
    await p.close();
  }
  for (const [label, value] of [['APERTO', true], ['API ASSENTE (fallback aperto)', 'absent']]) {
    const p = await recruitingPage(value);
    await p.goto(`${base}index.html?lang=ja`, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(500);
    const stato = await p.evaluate(() => document.documentElement.dataset.recruiting);
    const heroJoin = await vis(p, '.hero-btn-primary');
    const footerJoin = await vis(p, '.footer a[href="join.html"]');
    await p.goto(`${base}join.html?lang=ja`, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(500);
    const avvisoJoin = await vis(p, '[data-recruiting-notice]');
    const ok = stato === 'open' && heroJoin && footerJoin && !avvisoJoin;
    if (!ok) errors++;
    console.log(`${ok ? '✅' : '❌'} reclutamento ${label}: stato=${stato} heroJoin=${heroJoin} footerJoin=${footerJoin} avviso=${avvisoJoin}`);
    await p.close();
  }
  await browser.close(); server.close();
  console.log(errors ? `\n❌ ${errors} errori JS, ${warnings} avvisi` : `\n✅ nessun errore JS (${warnings} avvisi)`);
  process.exit(errors ? 1 : 0);
});
