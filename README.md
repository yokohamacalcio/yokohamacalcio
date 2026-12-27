# yokohamacalcio

## Analytics

Predisposta ma **disattivata** in `js/common.js` (config `ANALYTICS`). Per attivarla:

- Plausible: `provider: 'plausible'`, `domain: 'yokohamacalcio.com'`; oppure
- GA4: `provider: 'ga4'`, `measurementId: 'G-...'` con l'ID reale della proprietà.

Eventi CTA inviati senza dati personali: `join_click`, `sponsor_click`, `shop_click`. Google Search Console va verificata separatamente, consigliata via DNS.

## Dati giocatori e calendario

YC Hub è la fonte unica per rosa, statistiche, partite ed eventi tramite
`/api/public/roster`, `/api/public/stats`, `/api/public/matches` e
`/api/public/events`. Contratto, fallback e ordine di rilascio:
[`docs/public-api-contract.md`](docs/public-api-contract.md).

`players.json`, `matches.json` e `stats.json` restano solo cache storica di
fallback e base dell'HTML SEO statico. Le date di nascita non stanno nel repo
né nelle API pubbliche: `/roster` espone solo l'età già calcolata. L'admin del
sito è editoriale; rosa ed eventi/allenamenti sono in sola lettura e si
modificano in YC Hub.

## SEO / Google Search Console

1. Search Consoleでドメインプロパティ `yokohamacalcio.com` を追加し、DNS TXTで所有権を確認する。
2. サイトマップ `https://yokohamacalcio.com/sitemap.xml` を送信する。
3. 主要ページ（ホーム、`join.html`、`matches.html`、`contact.html`）のインデックス登録と canonical / hreflang を確認する。
4. 検索パフォーマンスで `横浜 社会人サッカー`、`横浜 サッカー メンバー募集`、`横浜 サッカー 体験参加` などのクエリと、体験・スポンサー問い合わせへの遷移を月1回確認する。
5. `sitemap.xml` の `lastmod` は `scripts/generate_seo.py` が各ページと依存データのGit更新日から生成する。内容を変えていないページの日付だけを手で進めない。

## Competizioni 2027

Yokohama Calcio gioca in 神奈川県リーグ3部 (`kanagawa_league`) e
横浜市リーグ3部 (`yokohama_league`), oltre al torneo 横浜市民大会
(`yokohama_cup`). Le classifiche delle due leghe sono separate; marcatori,
assist e presenze sono filtrabili per competizione e in totale da
`stats.html`, calendario e risultati da `matches.html`. Pagine SEO dedicate:
`kanagawa-league.html` e `yokohama-league.html`. Finché YC Hub non pubblica
calendario/classifiche ufficiali, il fallback resta vuoto e dichiarato come
non ancora disponibile: nessun dato campione.
