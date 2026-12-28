# Gallery e sponsor — anteprima per approvazione

Stato: **mockup/PR draft, non pubblicare senza approvazione aspetto di Luca**.
Header, hero, card, bottoni e footer usano stile e componenti esistenti; footer originale invariato.

## Gallery senza app

- Pagina pubblica `gallery.html`: album per partita/allenamento/squadra, filtri, copertina, conteggio foto e tag.
- Pannello admin anteprima nella stessa pagina solo per mockup: in produzione va spostato in `admin.html` dietro autenticazione esistente.
- Upload da cellulare/desktop, massimo 12 foto per album, drag-and-drop.
- Conversione browser a WebP max 1600 px, qualità 0.82, miniature responsive da generare lato storage/CDN.
- Metadati: titolo, data, competizione, avversario, tag giocatori, copertina, alt text, consenso pubblicazione, stato bozza/revisione/pubblicato.
- Storage consigliato: bucket dedicato S3-compatibile o Cloudinary/Uploadcare; non GitHub repo per foto originali. Sito statico legge JSON pubblico degli album pubblicati da endpoint/CDN.
- Sicurezza: upload firmato lato server/admin, limiti tipo/dimensione, EXIF GPS rimosso, moderazione prima pubblicazione, consenso persone fotografate.
- Fallback: foto esistenti in `immagini/gallery/` restano finché storage non è attivo.

## Sponsor

- Pagina `sponsors.html`: partner attuale CarCar Japan, tono caldo, club autogestito, benefici generali, nessuna cifra nel primo contatto, CTA verso form sponsor esistente.
- Nessuna promessa guest, maglia, logo o beneficio specifico senza conferma Luca.
- Dopo approvazione: aggiornare menu/footer solo se Luca approva esplicitamente nuove voci; in questa anteprima footer originale non toccato.

## Da decidere dopo approvazione aspetto

1. Storage foto e costi.
2. Chi può caricare/approvare.
3. Album collegati a partite app solo per metadati, upload resta admin sito.
4. Testi sponsor definitivi e partner da mostrare.
