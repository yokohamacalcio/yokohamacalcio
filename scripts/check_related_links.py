#!/usr/bin/env python3
"""Anti-regressione: niente sezione/blocco di link correlati sul sito.

Luca ha chiesto di eliminare la sezione dedicata da tutte le pagine.
I link interni SEO restano contestuali nei contenuti (.context-links)
e nel footer (js/common.js). Questo controllo FALLISCE se:
- ricompare un blocco/nav dedicato (etichetta, classi o separatori grezzi);
- il CSS dedicato ricompare in site-extras.css o negli <style> inline;
- site-extras.css / js/common.js sono linkati senza ?v= (cache vecchia)
  o con versioni incoerenti tra pagine;
- spariscono i link contestuali attesi da una pagina;
- il footer perde o aggiunge voci rispetto a quelle originali
  (prima delle modifiche SEO/link correlati: niente Contatti ne'
  pagine lega nel footer);
- generate_seo.py perde la guardia che impedisce di reintrodurre il blocco.
"""
import glob
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
errors = []

FORBIDDEN = [
    '関連ページ',
    'related-links',
    'related-sep',
    'league-links',
    'style="padding:24px 16px;text-align:center;line-height:2"',
]

# Link interni contestuali che devono restare nell'HTML statico di ogni
# pagina, cosi' i crawler li vedono senza JavaScript.
EXPECTED_LINKS = {
    'index.html': ['join.html', 'matches.html', 'contact.html?type=sponsor'],
    'about.html': ['join.html', 'matches.html', 'contact.html?type=sponsor'],
    'contact.html': ['join.html', 'faq.html', 'matches.html'],
    'faq.html': ['join.html', 'contact.html'],
    'join.html': ['faq.html', 'matches.html', 'contact.html'],
    'matches.html': ['kanagawa-league.html', 'yokohama-league.html',
                     'matches.html?competition=yokohama_cup', 'stats.html',
                     'join.html', 'contact.html?type=match'],
    'players.html': ['join.html', 'stats.html', 'matches.html'],
    'stats.html': ['kanagawa-league.html', 'yokohama-league.html',
                   'matches.html?competition=yokohama_cup', 'matches.html',
                   'players.html', 'join.html'],
    'kanagawa-league.html': ['matches.html?competition=kanagawa_league',
                             'stats.html?competition=kanagawa_league',
                             'yokohama-league.html',
                             'matches.html?competition=yokohama_cup'],
    'yokohama-league.html': ['matches.html?competition=yokohama_league',
                             'stats.html?competition=yokohama_league',
                             'kanagawa-league.html',
                             'matches.html?competition=yokohama_cup'],
}

css_versions, js_versions, base_versions = set(), set(), set()

for path in sorted(glob.glob('*.html')):
    html = open(path, encoding='utf-8').read()
    for needle in FORBIDDEN:
        if needle in html:
            errors.append(f'{path}: forbidden related-links block marker: {needle!r}')
    if re.search(r'</a>\s*｜\s*<a\s', html):
        errors.append(f'{path}: visible raw separator between anchors')
    for asset, versions in (('style.css', base_versions),
                            ('site-extras.css', css_versions),
                            ('js/common.js', js_versions)):
        if 'mountFooter' not in html:
            continue  # admin.html: niente footer/asset comuni
        for ref in re.findall(re.escape(asset) + r'(\?v=[^"\']*)?', html):
            if not ref:
                errors.append(f'{path}: {asset} linked without ?v= cache-busting')
            else:
                versions.add(ref)
    for href in EXPECTED_LINKS.get(path, []):
        pattern = re.escape(href).replace('&', r'(&amp;|&)')
        if not re.search(r'href="' + pattern, html):
            errors.append(f'{path}: missing contextual internal link: {href}')

if len(base_versions) > 1:
    errors.append(f'inconsistent style.css versions: {sorted(base_versions)}')
if base_versions and css_versions and base_versions != css_versions:
    errors.append(f'asset version mismatch style.css={sorted(base_versions)} '
                  f'site-extras.css={sorted(css_versions)} js/common.js={sorted(js_versions)}')
if len(css_versions) > 1:
    errors.append(f'inconsistent site-extras.css versions: {sorted(css_versions)}')
if len(js_versions) > 1:
    errors.append(f'inconsistent js/common.js versions: {sorted(js_versions)}')

css = open('site-extras.css', encoding='utf-8').read()
for needle in FORBIDDEN:
    if needle in css:
        errors.append(f'site-extras.css: forbidden related-links marker: {needle!r}')
for needle in ['a:visited', '.context-links a']:
    if needle not in css:
        errors.append(f'site-extras.css missing {needle}')
# Footer autocontenuto nel CSS versionato: se sparisce una di queste regole
# il footer torna a dipendere da style.css in cache o a link invisibili.
for needle in ['.footer { background:', '.footer .container',
               '.footer a, .footer a:visited',
               '.footer-col a, .footer-col a:visited',
               '.footer-social a, .footer-social a:visited',
               '.footer-grid', '@media (max-width: 800px)',
               '@media (max-width: 520px)']:
    if needle not in css:
        errors.append(f'site-extras.css footer rule missing: {needle}')

common = open('js/common.js', encoding='utf-8').read()
for needle in FORBIDDEN:
    if needle in common:
        errors.append(f'js/common.js: forbidden related-links marker: {needle!r}')
# Voci footer ESATTE, come prima delle modifiche SEO/link correlati
# (commit precedente alla PR #17): ordine e destinazioni bloccati.
# Aggiunte non concordate (Contatti, pagine lega) fanno fallire il check.
_footer = common[common.index('const footerHtml'):common.index('function insert')]
_footer_hrefs = re.findall(r'href="([^"]+)"', _footer)
_expected_footer_hrefs = [
    'https://x.com/yokohamacalcio',
    'https://instagram.com/yokohamacalcio',
    'https://www.threads.net/@yokohamacalcio',
    'https://youtube.com/@yokohamacalcio?si=NBPkZ0qFxFVrOIof',
    'about.html', 'index.html#gallery', 'index.html#sponsors',
    'index.html#shop', 'players.html', 'stats.html', 'matches.html',
    'join.html', 'faq.html', '${TRIAL}#training', 'privacy.html',
]
if _footer_hrefs != _expected_footer_hrefs:
    errors.append(f'js/common.js footer links differ from original: '
                  f'{_footer_hrefs} != {_expected_footer_hrefs}')

generator = open('scripts/generate_seo.py', encoding='utf-8').read()
if 'def ensure_no_related_section' not in generator:
    errors.append('scripts/generate_seo.py: missing ensure_no_related_section guard')

if errors:
    print('\n'.join(errors))
    sys.exit(1)
print('OK: no related-links section; contextual/footer internal links present; assets versioned')
