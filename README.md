# yokohamacalcio

## Analytics

Predisposta ma **disattivata** in `js/common.js` (config `ANALYTICS`). Per attivarla:

- Plausible: `provider: 'plausible'`, `domain: 'yokohamacalcio.com'`; oppure
- GA4: `provider: 'ga4'`, `measurementId: 'G-...'` con l'ID reale della proprietà.

Eventi CTA inviati senza dati personali: `join_click`, `sponsor_click`, `shop_click`. Google Search Console va verificata separatamente, consigliata via DNS.

## Dati giocatori e calendario

Le date di nascita non stanno nel repo pubblico: l'età in `players.html` arriva solo da YC Hub (`/api/public/ages`). Il calendario unisce JSON locali ed eventi pubblici Hub, normalizza gli eventi passati ed esclude quelli annullati.

## SEO / Google Search Console

1. Search Consoleでドメインプロパティ `yokohamacalcio.com` を追加し、DNS TXTで所有権を確認する。
2. サイトマップ `https://yokohamacalcio.com/sitemap.xml` を送信する。
3. 主要ページ（ホーム、`join.html`、`matches.html`、`contact.html`）のインデックス登録と canonical / hreflang を確認する。
4. 検索パフォーマンスで `横浜 社会人サッカー`、`横浜 サッカー メンバー募集`、`横浜 サッカー 体験参加` などのクエリと、体験・スポンサー問い合わせへの遷移を月1回確認する。
5. `sitemap.xml` の `lastmod` は `scripts/generate_seo.py` が各ページと依存データのGit更新日から生成する。内容を変えていないページの日付だけを手で進めない。
