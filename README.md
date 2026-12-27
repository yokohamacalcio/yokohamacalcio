# yokohamacalcio

## Analytics

Predisposta ma **disattivata** in `js/common.js` (config `ANALYTICS`). Per attivarla:

- Plausible: `provider: 'plausible'`, `domain: 'yokohamacalcio.com'`; oppure
- GA4: `provider: 'ga4'`, `measurementId: 'G-...'` con l'ID reale della proprietà.

Eventi CTA inviati senza dati personali: `join_click`, `sponsor_click`, `shop_click`. Google Search Console va verificata separatamente, consigliata via DNS.

## Dati giocatori e calendario

Le date di nascita non stanno nel repo pubblico: l'età in `players.html` arriva solo da YC Hub (`/api/public/ages`). Il calendario unisce JSON locali ed eventi pubblici Hub, normalizza gli eventi passati ed esclude quelli annullati.
