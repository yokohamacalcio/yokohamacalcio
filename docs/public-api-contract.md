# Contratto API pubbliche YC Hub → sito Yokohama Calcio

## Forma reale dell'app (verificata nel codice YC Hub, 2026-12-28)

Il sito (`js/data.js`) legge **questa** forma, non solo quella storica sotto:

- `/roster` → `{players:[{id, number, name, nameKana, nameRomaji, position,
  age, originPlace, hometown, hometown_i18n, photoUrl}]}`. Niente `role`: il gruppo
  GK/DF/MF/FW si deriva da `position`. `hometown`/`originPlace` sono `null`
  senza opt-in privacy: il sito non li riempie dal fallback.
  `hometown_i18n {ja,it,en,es}` è la provenienza strutturata da mostrare
  (traduzioni admin/dizionario app, fallback giapponese): la pagina
  giocatori mostra la lingua selezionata, poi `ja`, poi lo scalare
  `hometown` tradotto dal dizionario sito (slug o testo giapponese). `/ages`
  (`{players:[{id, age}]}`) viene letto **sempre insieme** a `/roster` e a
  `players.json`, e fuso prima del rendering: età da `/ages`/roster,
  posizione app prioritaria sul fallback storico, provenienza decisa dal
  roster valido (null = opt-out). Se il roster è assente/parziale (<11),
  rosa storica + età/provenienza dai record app presenti o da `/ages`.
- `/stats` → `{players:[{id, number, name, appearances, starts, minutes,
  goals, assists, yellowCards, redCards, mvps, gkMatches, gkConceded,
  cleanSheets}], scorers/assists/appearances/mvps: [...]}` (array, non mappa).
  Mapping sito: appearances→caps, starts→starters, yellowCards→yellows,
  redCards→reds, gkMatches→gk_matches, gkConceded→goals_conceded,
  cleanSheets→clean_sheets. `display_name`/`displayName`/`name` e `status`
  delle righe prova/ex sono conservati per il raggruppamento classifiche.
  Se l'import storico in app è parziale, per giocatore vale il massimo tra
  app e `stats.json` storico (contatori cumulativi, mai somma).
- `/matches` → `{matches:[{id, date, time, competitionId, competition,
  season, opponentKey, opponentName, opponentNameI18n, opponentLogoUrl,
  isHome, location, locationI18n, mapUrl, scoreUs, scoreThem, ownGoalsFor,
  ownGoalsAgainst, resultStatus: scheduled|finished|confirmed, photoUrls,
  scorers:[{id,number,name,goals}], assists:[{...assists}],
  mvp:{id,number,name}|null,
  players:[{id,number,name,appeared,started,minutes,goals,assists,
  yellowCards,redCards,mvp,positionPlayed}],
  formation:{scheme,lineup,bench}|null}]}`.
  Mapping sito: resultStatus finished/confirmed→past, opponentKey→opponent_id,
  competitionId→categoria originale (league/cup/friendly/tournament) +
  competition_id, scoreUs/scoreThem→score, formation.scheme→formation,
  formation.lineup→starters_positions/starters, bench→panchina,
  players[]→titolari/subentrati/cartellini/portiere, mvp oggetto→nome.
  Prova/ex/fuori rosa: il nome singolo può arrivare solo come
  `display_name`/`displayName`/`name` (anche in `/roster` e `/stats`, con
  `status: trial|former` quando noto) e nel dettaglio partita resta il nome
  singolo. Se `scorers`/`assists`/`mvp`/cartellini/portiere top-level mancano
  o sono vuoti, il sito li deriva da `players[]` (gol/assist/MVP/cartellini/
  `positionPlayed: GK`); se anche `players[]` non porta eventi, valgono i
  nomi storici di fallback, che non si perdono. Nelle classifiche
  individuali prova/ex/fuori rosa confluiscono invece in un'unica voce
  generica `trial_group` (練習生 / Giocatori in prova / Trial players, badge
  番外 / Fuori classifica / Unranked, numero —) sotto la classifica, con
  somme di gol/assist/MVP/cartellini e totali portiere; le loro presenze
  sono escluse dalla classifica presenze. Righe stats duplicate della stessa
  persona (stesso id, o id prova + id rosa con lo stesso nome) si fondono
  col massimo per contatore cumulativo, mai somma né sovrascrittura.
  Le partite storiche assenti dalla risposta app restano dal fallback
  `matches.json` finché l'import non è completo (cancellazioni `/events`
  rispettate): una risposta con sole partite nuove non cancella lo storico.


Stato: **contratto atteso dalla fase 2**. Il sito è pronto a leggerlo, ma la PR
del sito va mergiata **dopo** che YC Hub ha pubblicato e verificato gli endpoint.
Se il sito arrivasse prima, i JSON locali mantengono online home/rosa/partite,
però età ed editor rosa/eventi non sarebbero allineati alla nuova fonte.

## Principio

YC Hub è la fonte unica per rosa, statistiche, partite ed eventi. Il sito non
scrive nell'app e non richiede autenticazione per questi dati pubblici.

Base: `https://hub.yokohamacalcio.com/api/public`

| Endpoint | Uso sul sito | Fallback se assente/invalido |
|---|---|---|
| `GET /roster` | home, giocatori, partite, statistiche, club | `players.json` storico |
| `GET /stats` | giocatori e statistiche | `stats.json` storico |
| `GET /matches` | home, partite, statistiche, ticker | `matches.json` storico |
| `GET /events` | calendario partite/allenamenti, cancellazioni | nessuna aggiunta; restano partite/allenamenti fallback |
| `GET /recruitment` | stato reclutamento giocatori `{recruiting_players:boolean}` (`js/common.js`) | **aperto**: solo `false` esplicito chiude CTA/menu/footer join, avvisi e form prova; assente/errore/non booleano = aperto come oggi |

Requisiti comuni:

- risposta `200` JSON, `GET` senza login e CORS consentito almeno per
  `https://yokohamacalcio.com`;
- ID stabili nel tempo; per le partite usare `externalId` con l'ID storico del
  sito (`match-…`) quando esiste, così ancore e link non cambiano;
- date `YYYY-MM-DD` e orari `HH:MM` in fuso Asia/Tokyo;
- cache HTTP breve consigliata: `Cache-Control: public, max-age=60,
  stale-while-revalidate=300`;
- nessun dato privato: in particolare **mai** data di nascita, email, telefono,
  indirizzo, ID LINE, token o note interne. Il sito scarta difensivamente questi
  campi se arrivassero per errore, ma l'app non deve inviarli;
- `updated_at` ISO 8601 facoltativo ma consigliato in ogni envelope.

Il sito accetta anche array nudi e alcuni alias camelCase, ma il formato sotto è
quello da implementare e verificare: gli alias sono solo tolleranza, non contratto.

## `GET /roster`

Deve contenere la rosa **completa** da mostrare, inclusi staff/leadership se
devono comparire nella pagina club. Il sito considera non pronto un payload con
meno di 11 record validi e usa `players.json`.

```json
{
  "updated_at": "2027-01-01T00:00:00+09:00",
  "players": [
    {
      "id": "example-player",
      "number": 10,
      "role": "mf",
      "position": "CM",
      "leadership_role": null,
      "name_kanji": "例 選手",
      "name_kana": "レイ センシュ",
      "name_romaji": "Example Player",
      "hometown": "kanagawa",
      "age": 30,
      "caps": 12,
      "photo": null,
      "status": "active"
    }
  ]
}
```

Campi:

- obbligatori: `id`, `number`, `role` (`gk|df|mf|fw|staff`), `position`,
  almeno un nome tra `name_kanji`, `name_kana`, `name_romaji`;
- per parità con la pagina giocatori: `leadership_role`
  (`captain|vice_captain|manager|null`), `hometown`, `age` intera;
- facoltativi: `caps`, `photo`, `status` (`active|trial|former|staff`;
  `trial`/`former`/fuori rosa sono raggruppati nelle classifiche, vedi sopra).
- `age` sostituisce il vecchio endpoint `/api/public/ages`; la data di nascita
  resta solo nell'app.

Se un campo editoriale manca del tutto (`photo`, `hometown`, leadership, nome),
il sito può arricchirlo dal record storico con lo stesso `id`. Un giocatore
assente dalla risposta valida **non** viene reinserito dal fallback: le uscite
dalla rosa sono rispettate.

## `GET /stats`

Stessa forma storica di `stats.json`. `players` è una mappa indicizzata con lo
stesso `id` di `/roster`; tutti i valori statistici sono numeri.

```json
{
  "updated_at": "2027-01-01T00:00:00+09:00",
  "team_totals": {
    "total_matches": 11,
    "wins": 5,
    "draws": 2,
    "losses": 4,
    "goals_for": 20,
    "goals_against": 18,
    "clean_sheets": 3,
    "formations_used": { "4-4-2": 11 }
  },
  "players": {
    "example-player": {
      "id": "example-player",
      "number": 10,
      "role": "mf",
      "position": "CM",
      "caps": 12,
      "starters": 10,
      "subs": 2,
      "goals": 3,
      "assists": 4,
      "mvps": 1,
      "yellows": 1,
      "reds": 0,
      "goals_conceded": 0,
      "clean_sheets": 0,
      "positions_played": { "CM": 10 }
    }
  },
  "rankings": {
    "top_scorers": [],
    "top_assists": [],
    "most_caps": [],
    "mvps": []
  }
}
```

La pagina statistiche usa `/stats` per i totali personali e ricalcola soltanto
i filtri stagione/competizione dalle partite di `/matches`. Payload vuoto, senza
giocatori o senza valori numerici → fallback `stats.json`.

### Competizioni 2027, statistiche per competizione e classifiche

ID canonici obbligatori in `competition_id` di `/matches` e come chiavi di
`by_competition` / `standings` in `/stats`:

| ID | Competizione 2027 | Classifica |
|---|---|---|
| `kanagawa_league` | 神奈川県リーグ3部 | separata |
| `yokohama_league` | 横浜市リーグ3部 | separata |
| `yokohama_cup` | 横浜市民大会 | no |
| `friendly` | 練習試合 | no |

`/stats` deve aggiungere, quando i dati esistono:

```json
{
  "by_competition": {
    "kanagawa_league": {
      "season": "2027",
      "team_totals": {},
      "players": {
        "example-player": { "id": "example-player", "caps": 1, "starters": 1, "subs": 0, "goals": 1, "assists": 0, "mvps": 0, "yellows": 0, "reds": 0, "goals_conceded": 0, "clean_sheets": 0 }
      },
      "rankings": {}
    },
    "yokohama_league": { "season": "2027", "team_totals": {}, "players": {}, "rankings": {} },
    "yokohama_cup": { "season": "2027", "team_totals": {}, "players": {}, "rankings": {} }
  },
  "standings": {
    "2027": {
      "kanagawa_league": { "league_name": "神奈川県リーグ3部", "teams": [] },
      "yokohama_league": { "league_name": "横浜市リーグ3部", "teams": [] }
    }
  },
  "competitions": []
}
```

- `by_competition[].players` usa gli stessi campi numerici di `players`:
  almeno `caps`, `goals`, `assists` per presenze/marcatori/assist di lega,
  coppa e totale. Se manca, il sito aggrega dalle partite di `/matches`.
- `standings[].teams[]`: `team`, `played`, `wins`, `draws`, `losses`, `gf`,
  `ga`; `gd` e `pts` facoltativi perché il sito li calcola. Le due leghe sono
  sempre separate, mai sommate.
- Finché calendario/classifica ufficiali non esistono, restituire array vuoti
  o omettere `standings`: il sito mostra “non ancora disponibile”. **Non**
  inserire squadre, risultati o gironi campione. Il blocco/girone 2027 non è
  noto al sito e resta vuoto nei metadati finché non viene confermato.
- `competitions[]` facoltativo può aggiornare nomi/divisione/blocco con la
  stessa forma di `competitions.json`; in assenza valgono i metadati del sito.
- Pagine SEO dedicate: `kanagawa-league.html` e `yokohama-league.html`;
  calendario/risultati filtrati anche da
  `matches.html?competition=<id>&season=2027` e statistiche da
  `stats.html?competition=<id>&season=2027`.

## `GET /matches`

Deve contenere **tutte** le partite da mostrare, storiche e future. Se l'app
restituisse solo le prossime, il sito le considererebbe autorevoli e lo storico
sparirebbe dalle pagine dinamiche: importare/verificare lo storico prima del
merge del sito è quindi un prerequisito.

```json
{
  "updated_at": "2027-01-01T00:00:00+09:00",
  "matches": [
    {
      "id": "app-match-id",
      "externalId": "match-1",
      "date": "2027-01-10",
      "time": "11:00",
      "meet_time": "10:00",
      "status": "past",
      "category": "friendly",
      "competition_id": "kanagawa_league",
      "type": "練習試合",
      "opponent_id": "example-fc",
      "opponent_name": "Example FC",
      "opponent_i18n": { "ja": "Example FC", "it": "Example FC", "en": "Example FC" },
      "isHome": true,
      "score": "2 - 1",
      "location_id": "example-ground",
      "venue": "Example Ground",
      "mapUrl": "https://maps.example.invalid/",
      "formation": "4-4-2",
      "scorers": "Example Player x2 (23')",
      "assists": "Example Player",
      "mvp": "Example Player",
      "yellow_cards": "",
      "red_cards": "",
      "goalkeepers": "Example Keeper (1)",
      "starters_positions": { "GK": "Example Keeper" },
      "starters": ["Example Keeper"],
      "substitutes_in": [],
      "substitutes_unused": [],
      "bench_details": [],
      "lineup": ["Example Keeper"],
      "sub_matches": []
    }
  ]
}
```

Regole:

- `status`: `past|upcoming|cancelled`; `category`:
  `friendly|league|cup|tournament`;
- `score` è sempre **nostri gol - loro gol**, anche in trasferta; per le future
  usare `VS` o ometterlo;
- `opponent_id` dovrebbe corrispondere a `opponents.json` per logo/nomi; se è un
  avversario nuovo fornire anche `opponent_name` e, se possibile,
  `opponent_i18n`;
- `location_id` dovrebbe corrispondere a `locations.json`; in alternativa
  fornire `venue`/`location`, `locationI18n` e `mapUrl`;
- marcatori/assist/cartellini/portieri nel formato stringa storico sopra. Il
  sito tollera anche array di stringhe/oggetti, ma la stringa resta il formato
  verificato da statistiche e SEO;
- triangolari: `sub_matches[]` con `opponent_id`, `score`, `scorers`,
  `assists`, `goalkeeper`, `yellow_cards`, `red_cards` per ogni incontro;
- dettagli editoriali assenti possono essere arricchiti da `matches.json` per
  lo stesso `externalId`/`id` o stessa data+avversario. Una partita assente da
  una risposta valida non viene reinserita dal fallback.

## `GET /events`

Calendario operativo dell'app. Può essere vuoto (`"events": []`) senza attivare
fallback. Gli eventi partita arricchiscono `/matches` o aggiungono una futura
partita non ancora presente; gli eventi allenamento alimentano il calendario
esistente. Una cancellazione rimuove la card corrispondente.

```json
{
  "updated_at": "2027-01-01T00:00:00+09:00",
  "events": [
    {
      "id": "app-event-id",
      "externalId": "match-1",
      "type": "match",
      "date": "2027-01-10",
      "time": "11:00",
      "meetTime": "10:00",
      "title": "vs Example FC",
      "titleI18n": { "ja": "vs Example FC", "it": "vs Example FC", "en": "vs Example FC" },
      "location": "Example Ground",
      "locationI18n": { "ja": "Example Ground", "it": "Example Ground", "en": "Example Ground" },
      "mapUrl": "https://maps.example.invalid/",
      "hubUrl": "https://hub.yokohamacalcio.com/",
      "status": "upcoming",
      "notes": ""
    }
  ]
}
```

`type` è `match|training`; cancellazione con `status: "cancelled"` (tollerati
anche `cancelled: true` / `cancelledAt`). Non includere convocati, presenze,
pagamenti o note interne.

## Fallback e SEO statico

- Timeout sito: 6 secondi per endpoint. Errore rete/CORS, HTTP non 2xx, JSON
  invalido, roster parziale, stats vuote o matches vuote → JSON storico.
- `players.json`, `matches.json` e `stats.json` restano nel repo come **cache
  storica**: non sono più la fonte da aggiornare a mano per rosa/eventi/stats.
- `scripts/generate_seo.py` continua a generare HTML statico, JSON-LD, sitemap
  e calendario **solo dai JSON locali**. È il fallback per crawler, no-JS e API
  non raggiungibile; può quindi essere più vecchio dei dati live dell'app.
  La policy nomi/privacy esistente (`PUBLISH_PERSON_NAMES`) non cambia.
- L'admin del sito resta editoriale: avversari, campi, competizioni, news e
  dettagli partita/fallback. Rosa e allenamenti/eventi sono in sola lettura;
  salvataggio JSON grezzo e import di `players.json`, `trainings.json`,
  `stats.json` sono bloccati. Il ricalcolo aggiorna solo cache fallback/SEO.

## Ordine di rilascio e verifica

1. **App prima**: pubblicare i quattro endpoint, importare rosa completa e
   storico partite, verificare ID, conteggi, età, statistiche e cancellazioni.
2. Verificare da browser con origine `https://yokohamacalcio.com`: 200 JSON,
   CORS, nessun campo privato, `/roster` ≥ 11, `/matches` con storico+future e
   `competition_id` canonici 2027, `/stats` con gli stessi ID della rosa,
   `by_competition` e classifiche separate delle due leghe (vuote finché non
   ufficiali), `/events` anche vuoto.
3. **Sito dopo**: mergiare la PR fase 2 e controllare home, giocatori,
   statistiche e partite; in console `YC.data.sources()` deve dare `app` per
   players/stats/matches ed `app` o payload vuoto valido per events.
4. Solo dopo questa verifica considerare chiuso il passaggio: da quel momento
   rosa/eventi/stats si correggono in YC Hub, non nell'admin del sito.
5. Rollback sito: revert della PR; i JSON storici e l'HTML SEO statico sono
   ancora presenti, quindi il sito torna al comportamento precedente.
