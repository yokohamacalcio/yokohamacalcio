#!/usr/bin/env node
/* tools/checks/check-public-api.js — contratto API pubbliche YC Hub.
   Verifica normalizzazione, fallback storico, privacy e competizioni 2027
   senza rete e senza dati reali di giocatori. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..', '..');
const code = fs.readFileSync(path.join(root, 'js/data.js'), 'utf8');

function makePlayer(i, extra = {}) {
  return {
    id: `player-${i}`, number: i, role: i === 1 ? 'gk' : 'mf', position: i === 1 ? 'GK' : 'CM',
    leadership_role: null, name_kanji: `例${i}`, name_kana: `レイ${i}`,
    name_romaji: `Example ${i}`, hometown: 'kanagawa', caps: i, ...extra
  };
}
const fallbackPlayers = Array.from({ length: 12 }, (_, i) => makePlayer(i + 1));
const fallbackMatches = [{
  id: 'match-1', date: '2026-01-10', time: '11:00', status: 'past', category: 'friendly',
  competition_id: 'friendly', opponent_id: 'example-fc', isHome: true, score: '2 - 1',
  scorers: '例2 x2, 練習生A', assists: '例3, 練習生A', goalkeepers: '例1 (1)',
  starters: ['例1', '例2', '練習生A'], starters_positions: { GK: '例1', CM: '例2', ST: '練習生A' },
  substitutes_in: ['例3'], bench_details: [{ player: '例3', subbed_in: true, position_played: 'RM' }],
  lineup: ['例1', '例2', '例3', '練習生A']
}];
const fallbackStats = {
  updated_at: '2026-01-10T00:00:00+09:00',
  team_totals: { total_matches: 1 },
  players: { 'player-2': { id: 'player-2', caps: 2, goals: 2, assists: 0, positions_played: {} },
    'player-3': { id: 'player-3', caps: 1, goals: 0, assists: 1, positions_played: {} } },
  rankings: {}
};
const competitions = JSON.parse(fs.readFileSync(path.join(root, 'competitions.json'), 'utf8'));
const standings = JSON.parse(fs.readFileSync(path.join(root, 'standings.json'), 'utf8'));

function loadData(api) {
  const files = {
    'players.json': fallbackPlayers,
    'matches.json': fallbackMatches,
    'stats.json': fallbackStats,
    'opponents.json': { 'example-fc': { name: { ja: 'Example FC', it: 'Example FC', en: 'Example FC' }, logo: '' } },
    'locations.json': {},
    'trainings.json': [],
    'news.json': [],
    'competitions.json': competitions,
    'standings.json': standings
  };
  const context = {
    console, AbortController, setTimeout, clearTimeout, Date, Map, Set, Promise,
    window: {},
    YC: {
      fetchJson: async (file, fallback) => (file in files ? JSON.parse(JSON.stringify(files[file])) : fallback),
      todayJST: () => '2027-01-01',
      cleanStr: s => String(s || '').toLowerCase().replace(/[\s\u3000]+/g, '').trim()
    },
    fetch: async url => {
      const name = Object.keys(api).find(k => String(url).includes('/api/public/' + k));
      const payload = name ? api[name] : null;
      if (payload instanceof Error) throw payload;
      if (payload == null) return { ok: false, status: 404, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(payload)) };
    }
  };
  context.window.YC = context.YC;
  vm.createContext(context);
  vm.runInContext(code, context);
  return context.window.YC.data;
}

(async () => {
  // 1) API valide: fonte app, età senza data di nascita, ID storici stabili.
  const roster = Array.from({ length: 11 }, (_, i) => makePlayer(i + 1, {
    age: 20 + i,
    ...(i === 0 ? { birth_date: '2000-01-01', email: 'private@example.invalid' } : {})
  }));
  let data = loadData({
    roster: { players: roster },
    stats: {
      updated_at: '2027-01-01T00:00:00+09:00',
      players: { 'player-2': { id: 'player-2', caps: 1, goals: 1, assists: 1 } },
      by_competition: {
        kanagawa_league: { season: '2027', players: { 'player-2': { id: 'player-2', caps: 1, goals: 1, assists: 0 } } },
        yokohama_league: { season: '2027', players: {} },
        yokohama_cup: { season: '2027', players: {} }
      },
      standings: {
        '2027': {
          kanagawa_league: { league_name: '神奈川県リーグ3部', teams: [] },
          yokohama_league: { league_name: '横浜市リーグ3部', teams: [] }
        }
      }
    },
    matches: { matches: [{
      id: 'app-1', externalId: 'match-1', date: '2027-02-01', time: '11:00', status: 'upcoming',
      category: 'league', competition_id: 'kanagawa_league', opponent_id: 'example-fc', isHome: true
    }] },
    events: { events: [] }
  });
  let out = await data.load(['players', 'stats', 'matches', 'competitions', 'standings']);
  assert.strictEqual(data.sources().players, 'app');
  assert.strictEqual(data.sources().stats, 'app');
  assert.strictEqual(data.sources().matches, 'app');
  assert.strictEqual(out.players.length, 11, 'un giocatore assente dall’app non deve tornare dal fallback');
  assert.strictEqual(out.players[0].age, 20);
  assert.ok(!('birth_date' in out.players[0]) && !('email' in out.players[0]), 'campi privati rimossi');
  assert.strictEqual(out.matches[0].id, 'match-1', 'externalId preserva ancora storica');
  assert.strictEqual(out.matches[0].competition_id, 'kanagawa_league');
  assert.strictEqual(out.stats.by_competition.kanagawa_league.players['player-2'].goals, 1);
  const entries = data.normalizeStandings(out.stats.standings);
  assert.strictEqual(JSON.stringify(entries.map(e => e.competition_id)), JSON.stringify(['kanagawa_league', 'yokohama_league']));
  assert.ok(entries.every(e => e.teams.length === 0), 'classifiche vuote oneste, nessuna squadra inventata');
  const comps = data.competitionList(out.competitions, out.matches);
  assert.strictEqual(JSON.stringify(comps.slice(0, 4).map(c => c.id)),
    JSON.stringify(['kanagawa_league', 'yokohama_league', 'yokohama_cup', 'friendly']));
  assert.strictEqual(data.competitionLabel(comps[0], 'ja'), '神奈川県リーグ3部');
  assert.strictEqual(data.competitionLabel(comps[1], 'ja'), '横浜市リーグ3部');
  assert.strictEqual(data.competitionLabel(comps[2], 'ja'), '横浜市民大会');

  // 2) API assenti/parziali: fallback storico completo.
  data = loadData({
    roster: { players: [makePlayer(1)] },
    stats: { players: {} },
    matches: { matches: [] },
    events: new Error('offline')
  });
  out = await data.load(['players', 'stats', 'matches']);
  assert.strictEqual(data.sources().players, 'fallback');
  assert.strictEqual(data.sources().stats, 'fallback');
  assert.strictEqual(data.sources().matches, 'fallback');
  assert.strictEqual(out.players.length, 12);
  assert.strictEqual(out.matches[0].id, 'match-1');
  assert.strictEqual(out.stats.players['player-2'].goals, 2);

  // 3) Evento annullato rimuove la partita; evento nuovo aggiunge calendario.
  data = loadData({
    roster: { players: roster },
    stats: { players: { 'player-2': { id: 'player-2', caps: 1, goals: 1 } } },
    matches: { matches: [{
      id: 'match-9', date: '2027-03-01', time: '11:00', status: 'upcoming', category: 'league',
      competition_id: 'yokohama_league', opponent_id: 'example-fc', isHome: true
    }] },
    events: { events: [
      { id: 'ev-cancel', externalId: 'match-9', type: 'match', date: '2027-03-01', title: 'vs Example FC', status: 'cancelled' },
      { id: 'ev-new', type: 'match', date: '2027-03-08', time: '11:00', title: 'vs Example FC', status: 'upcoming' }
    ] }
  });
  out = await data.load(['matches']);
  assert.ok(!out.matches.some(m => m.id === 'match-9'), 'cancellazione app rispettata');
  assert.ok(out.matches.some(m => m.id === 'hub-ev-new'), 'nuovo evento calendario aggiunto');

  // 4) Fallback classifiche: solo due leghe 2027 vuote.
  const fallbackEntries = data.normalizeStandings(standings);
  assert.strictEqual(JSON.stringify(fallbackEntries.map(e => [e.season, e.competition_id, e.teams.length])), JSON.stringify([
    ['2027', 'kanagawa_league', 0],
    ['2027', 'yokohama_league', 0]
  ]));


  // 5) Forma reale YC Hub: roster senza role, stats array, matches
  //    resultStatus/opponentKey/formation oggetto/players[]/mvp oggetto.
  const appRoster = Array.from({ length: 11 }, (_, i) => ({
    id: `player-${i + 1}`, number: i + 1,
    name: `例${i + 1}`, nameKana: `レイ${i + 1}`, nameRomaji: `Example ${i + 1}`,
    position: i === 0 ? 'GK' : i < 5 ? 'CB' : i < 9 ? 'CM' : 'ST',
    age: 25 + i, originPlace: null, hometown: null, hometown_i18n: null, photoUrl: null,
    ...(i === 1 ? {
      originPlace: '神奈川県', hometown: '神奈川県',
      hometown_i18n: { ja: '神奈川県', it: 'Pref. di Kanagawa', en: 'Kanagawa Pref.', fr: 'x' },
    } : {})
  }));
  data = loadData({
    roster: { club: 'Yokohama Calcio', updatedAt: '2027-01-01T00:00:00Z', players: appRoster },
    stats: { club: 'Yokohama Calcio', competition: 'all', season: null, players: [
      { id: 'player-1', number: 1, name: '例1', appearances: 1, starts: 1, minutes: 90,
        goals: 0, assists: 0, yellowCards: 0, redCards: 0, mvps: 0,
        gkMatches: 1, gkConceded: 2, cleanSheets: 0 },
      { id: 'player-2', number: 2, name: '例2', appearances: 1, starts: 0, minutes: 30,
        goals: 1, assists: 1, yellowCards: 1, redCards: 0, mvps: 1,
        gkMatches: 0, gkConceded: 0, cleanSheets: 0 }
    ], scorers: [], assists: [], appearances: [], mvps: [] },
    matches: { matches: [{
      id: 'app-match-1', date: '2026-12-20', time: '11:00', competitionId: 'kanagawa_league',
      competition: { id: 'kanagawa_league', kind: 'league' }, season: '2026',
      opponentKey: 'example-fc', opponentName: 'Example FC',
      opponentNameI18n: { ja: 'Example FC', it: 'Example FC', en: 'Example FC' },
      opponentLogoUrl: 'https://hub.example.invalid/logo.png',
      isHome: true, location: 'Example Ground', locationI18n: {}, mapUrl: '',
      scoreUs: 2, scoreThem: 2, ownGoalsFor: 0, ownGoalsAgainst: 0,
      resultStatus: 'confirmed', photoUrls: [],
      scorers: [{ id: 'player-2', number: 2, name: '例2', goals: 2 }],
      assists: [{ id: 'player-3', number: 3, name: '例3', assists: 1 }],
      mvp: { id: 'player-2', number: 2, name: '例2' },
      players: [
        { id: 'player-1', number: 1, name: '例1', appeared: true, started: true, minutes: 90,
          goals: 0, assists: 0, yellowCards: 0, redCards: 0, mvp: 0, positionPlayed: 'GK' },
        { id: 'player-2', number: 2, name: '例2', appeared: true, started: false, minutes: 30,
          goals: 2, assists: 0, yellowCards: 1, redCards: 0, mvp: 1, positionPlayed: 'ST' }
      ],
      formation: { scheme: '4-4-2', lineup: { GK: '例1', 'FW-R': '例2' }, bench: ['例3'] }
    }] },
    events: { events: [] }
  });
  out = await data.load(['players', 'stats', 'matches']);
  assert.strictEqual(data.sources().players, 'app');
  assert.strictEqual(out.players[0].role, 'gk', 'ruolo derivato da position GK');
  assert.strictEqual(out.players[1].role, 'df', 'ruolo derivato da position CB');
  assert.strictEqual(out.players[10].role, 'fw', 'ruolo derivato da position ST');
  assert.strictEqual(out.players[0].hometown, '', 'originPlace null = privacy, niente fallback');
  assert.strictEqual(out.players[0].hometown_i18n, null, 'hometown_i18n null = privacy');
  assert.strictEqual(JSON.stringify(out.players[1].hometown_i18n),
    JSON.stringify({ ja: '神奈川県', it: 'Pref. di Kanagawa', en: 'Kanagawa Pref.' }),
    'provenienza strutturata trasportata, lingue ignote scartate');
  assert.strictEqual(out.players[0].age, 25);
  const st2 = out.stats.players['player-2'];
  assert.strictEqual(st2.caps, 2, 'fallback storico: max caps app(1)/storico, niente perdita');
  assert.strictEqual(st2.goals, 2, 'fallback storico: max gol app(1)/storico(2)');
  assert.strictEqual(st2.assists, 1); assert.strictEqual(st2.yellows, 1); assert.strictEqual(st2.mvps, 1);
  assert.strictEqual(out.stats.players['player-1'].goals_conceded, 2, 'gkConceded mappato');
  const appMatch = out.matches.find(m => m.id === 'app-match-1');
  assert.ok(appMatch, 'partita app presente');
  assert.strictEqual(appMatch.status, 'past', 'resultStatus confirmed -> past');
  assert.strictEqual(appMatch.category, 'league', 'competitionId -> categoria originale');
  assert.strictEqual(appMatch.competition_id, 'kanagawa_league');
  assert.strictEqual(appMatch.opponent_id, 'example-fc', 'opponentKey -> opponent_id');
  assert.strictEqual(appMatch.score, '2 - 2', 'scoreUs/scoreThem -> score');
  assert.strictEqual(appMatch.formation, '4-4-2', 'formation oggetto -> scheme stringa');
  assert.strictEqual(appMatch.starters_positions.GK, '例1', 'lineup -> starters_positions');
  assert.ok(appMatch.starters.includes('例1'), 'players started -> titolari');
  assert.ok(appMatch.substitutes_in.includes('例2'), 'players appeared non started -> subentrati');
  assert.strictEqual(appMatch.mvp, '例2', 'mvp oggetto -> nome');
  assert.strictEqual(appMatch.scorers, '例2 x2');
  assert.strictEqual(appMatch.yellow_cards, '例2', 'cartellini da players[]');
  assert.ok(appMatch.goalkeepers.includes('例1'), 'portiere da positionPlayed GK');
  assert.ok(out.matches.some(m => m.id === 'match-1'),
    'storico fallback resta se app ha solo partite nuove');
  /* Dati partite passate per matches.html: ci sono anche se l'app invia
     solo partite nuove. La sottosezione ultime partite NON va sul sito
     (decisione Luca: è in app, scheda giocatore); guardia anti-regressione
     su players.html/matches.html. */
  const pastForCalendar = out.matches
    .filter(m => m.status === 'past' || m.status === 'completed' || m.status === 'live')
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  assert.ok(pastForCalendar.length >= 2, 'partite passate presenti per matches.html');
  assert.strictEqual(pastForCalendar[0].id, 'app-match-1', 'ultimo risultato in testa');
  assert.ok(pastForCalendar.some(m => m.id === 'match-1'), 'storico passato nel calendario');
  const playersHtml = fs.readFileSync(path.join(root, 'players.html'), 'utf8');
  const matchesHtml = fs.readFileSync(path.join(root, 'matches.html'), 'utf8');
  assert.ok(!playersHtml.includes('pastMatches') && !playersHtml.includes('renderPast'),
    'niente sottosezione ultime partite in players.html (è in app)');
  assert.ok(!matchesHtml.includes('jump_past') && !matchesHtml.includes('lastPastYm'),
    'niente salto ultimi risultati non concordato in matches.html');
  assert.ok(playersHtml.includes('hometownLabel') && playersHtml.includes('hometown_i18n'),
    'provenienze tradotte restano in players.html');

  // 6) Roster parziale: rosa storica + eta' dai record app presenti.
  data = loadData({
    roster: { players: [{ id: 'player-1', number: 1, name: '例1', position: 'GK', age: 31 }] },
    ages: { players: [{ id: 'player-2', age: 29 }] },
    stats: { players: [] }, matches: { matches: [] }, events: { events: [] }
  });
  out = await data.load(['players']);
  assert.strictEqual(data.sources().players, 'fallback');
  assert.strictEqual(out.players.length, 12, 'roster parziale non tronca la rosa storica');
  assert.strictEqual(out.players.find(x => x.id === 'player-1').age, 31, 'eta da roster parziale');
  assert.strictEqual(out.players.find(x => x.id === 'player-2').age, 29, 'eta da /ages anche con roster parziale con eta');

  // 7) Prova/ex: nome singolo nel dettaglio partita, derivazione da
  //    players[] senza top-level, fallback storico nomi, stats duplicate.
  const rosterWithFormer = [
    ...Array.from({ length: 11 }, (_, i) => makePlayer(i + 1)),
    makePlayer(12, { status: 'former' })
  ];
  data = loadData({
    roster: { players: rosterWithFormer },
    stats: { players: [
      { id: 'player-3', name: '例3', appearances: 3, goals: 1, assists: 2 },
      { id: 'trial-a', display_name: '練習生A', status: 'trial', appearances: 2,
        goals: 2, assists: 1, yellowCards: 1, mvps: 1,
        gkMatches: 1, gkConceded: 1, cleanSheets: 0 },
      // Stessa persona prova con altro id: non deve sovrascrivere né sommare.
      { id: 'trial-a-bis', displayName: '練習生A', status: 'trial', appearances: 2,
        goals: 1, assists: 1, yellowCards: 0, mvps: 0 },
      { id: 'player-12', display_name: '例12', status: 'former', appearances: 5,
        goals: 3, assists: 0, redCards: 1 },
      // Duplicato stesso id: contatori cumulativi fusi col massimo.
      { id: 'player-3', name: '例3', appearances: 2, goals: 4, assists: 0 }
    ] },
    matches: { matches: [
      {
        id: 'app-trial-1', date: '2027-04-01', time: '11:00', status: 'past',
        category: 'friendly', competition_id: 'friendly', opponent_id: 'example-fc',
        isHome: true, scoreUs: 3, scoreThem: 1, resultStatus: 'confirmed',
        scorers: [], assists: [], mvp: null,
        players: [
          { id: 'trial-a', display_name: '練習生A', status: 'trial', appeared: true,
            started: true, goals: 2, assists: 1, yellowCards: 1, redCards: 0,
            mvp: 1, positionPlayed: 'ST' },
          { id: 'player-12', displayName: '例12', status: 'former', appeared: true,
            started: false, goals: 1, assists: 0, yellowCards: 0, redCards: 1,
            mvp: 0, positionPlayed: 'CM' },
          { id: 'trial-gk', name: '練習生GK', status: 'trial', appeared: true,
            started: true, goals: 0, assists: 0, yellowCards: 0, redCards: 0,
            mvp: 0, positionPlayed: 'GK' }
        ]
      },
      {
        // players[] senza eventi + top-level vuoti: nomi storici non persi.
        id: 'app-fallback-1', externalId: 'match-1', date: '2026-01-10',
        time: '11:00', status: 'past', category: 'friendly',
        competition_id: 'friendly', opponent_id: 'example-fc', isHome: true,
        scoreUs: 2, scoreThem: 1, resultStatus: 'confirmed',
        scorers: [], assists: [], mvp: null,
        players: [{ id: 'player-2', name: '例2', appeared: true, started: true,
          goals: 0, assists: 0, yellowCards: 0, redCards: 0, mvp: 0,
          positionPlayed: 'CM' }]
      }
    ] },
    events: { events: [] }
  });
  out = await data.load(['players', 'stats', 'matches']);
  const trialMatch = out.matches.find(m => m.id === 'app-trial-1');
  assert.ok(trialMatch, 'partita con prova/ex presente');
  assert.strictEqual(trialMatch.scorers, '練習生A x2, 例12',
    'gol derivati da players[], nomi singoli prova/ex nel dettaglio');
  assert.strictEqual(trialMatch.assists, '練習生A', 'assist derivati da players[]');
  assert.strictEqual(trialMatch.mvp, '練習生A', 'MVP derivato da players[]');
  assert.strictEqual(trialMatch.yellow_cards, '練習生A', 'gialli derivati da players[]');
  assert.strictEqual(trialMatch.red_cards, '例12', 'rossi derivati da players[]');
  assert.strictEqual(trialMatch.goalkeepers, '練習生GK (1)',
    'portiere prova derivato da players[] con gol subiti');
  assert.ok(trialMatch.starters.includes('練習生A') &&
    trialMatch.substitutes_in.includes('例12'),
    'titolari/subentrati prova/ex con display_name/displayName');
  const fallbackMatch = out.matches.find(m => m.id === 'match-1');
  assert.strictEqual(fallbackMatch.scorers, '例2 x2, 練習生A',
    'fallback storico: marcatori prova/ex non persi con top-level vuoti');
  assert.strictEqual(fallbackMatch.assists, '例3, 練習生A',
    'fallback storico: assist prova/ex non persi');
  assert.ok(fallbackMatch.starters.includes('練習生A'),
    'fallback storico: titolare prova/ex conservato');
  assert.strictEqual(out.stats.players['player-2'].positions_played.CM, 1,
    'posizioni da formazioni matches.json anche con positions_played app vuoto');
  assert.strictEqual(out.stats.players['player-3'].positions_played.RM, 1,
    'posizione subentrato da bench_details matches.json');
  assert.strictEqual(fallbackMatch.goalkeepers, '例1 (1)',
    'fallback storico: portiere non perso');
  assert.strictEqual(out.stats.players['player-3'].goals, 4,
    'stats duplicate stesso id: massimo, niente sovrascrittura/somma');
  assert.strictEqual(out.stats.players['player-3'].caps, 3,
    'stats duplicate stesso id: presenze fuse col massimo');
  assert.strictEqual(out.stats.players['trial-a'].display_name, '練習生A',
    'display_name prova conservato nelle stats');
  assert.strictEqual(out.stats.players['trial-a'].gk_matches, 1,
    'gkMatches mappato in gk_matches');
  assert.strictEqual(out.stats.players['player-12'].status, 'former',
    'status ex conservato nelle stats');
  /* Classifiche: la logica inline di stats.html non è importabile qui;
     guardie testuali anti-regressione sul raggruppamento trial_group. */
  const statsHtml = fs.readFileSync(path.join(root, 'stats.html'), 'utf8');
  assert.ok(statsHtml.includes("key: 'trial_group'") &&
    statsHtml.includes('isGroupedObj') &&
    statsHtml.includes('bucket.trial_group'),
    'stats.html: prova/ex/fuori rosa in un\u2019unica voce trial_group');
  assert.ok(!statsHtml.includes('bucket[id] ='),
    'aggregateFromStats: niente sovrascrittura per id');
  assert.ok(statsHtml.includes("'s.trial_group': '練習生'") &&
    statsHtml.includes("'s.trial_group': 'Giocatori in prova'") &&
    statsHtml.includes("'s.trial_group': 'Trial players'") &&
    statsHtml.includes("'s.unranked': '番外'") &&
    statsHtml.includes("'s.unranked': 'Fuori classifica'") &&
    statsHtml.includes("'s.unranked': 'Unranked'"),
    'etichette trial_group/unranked ja/it/en presenti');

  const joinHtml = fs.readFileSync(path.join(root, 'join.html'), 'utf8');
  const faqHtml = fs.readFileSync(path.join(root, 'faq.html'), 'utf8');
  assert.ok(!joinHtml.includes('#joinHero {') && !joinHtml.includes('text-align: center;\n}\n#joinHero'),
    'join: intestazione senza deroghe, stessa .page-hero altre pagine');
  assert.ok(joinHtml.includes('登録料 4,000円') && joinHtml.includes('合わせて 8,000円') &&
    joinHtml.includes('quota di iscrizione 4.000 yen') &&
    joinHtml.includes('registration fee 4,000 yen'),
    'join: 登録料 4.000 e totale primo mese 8.000 in ja/it/en');
  assert.ok(faqHtml.includes('登録料4,000円') && faqHtml.includes('合計8,000円') &&
    faqHtml.includes('4.000 yen di quota di iscrizione') &&
    faqHtml.includes('4,000 yen registration fee'),
    'faq: 登録料 4.000 e totale primo mese 8.000 in ja/it/en');
  assert.ok(!joinHtml.includes('運営費 2,000円') && !faqHtml.includes('運営費2,000円'),
    'nessun vecchio importo registrazione 2.000');

  // 8) Roster valido SENZA eta' + /ages: merge sempre, in un colpo solo.
  //    Regressione: prima /ages si leggeva solo col fallback, quindi
  //    l'eta' compariva/spariva a seconda che il roster rispondesse.
  const rosterNoAge = Array.from({ length: 11 }, (_, i) => ({
    id: `player-${i + 1}`, number: i + 1, name: `例${i + 1}`,
    nameKana: `レイ${i + 1}`, nameRomaji: `Example ${i + 1}`,
    position: i === 0 ? 'GK' : 'CM', originPlace: null, hometown: null, hometown_i18n: null,
    ...(i === 1 ? { position: '', hometown: '神奈川県', hometown_i18n: { ja: '神奈川県', it: 'Pref. di Kanagawa', en: 'Kanagawa Pref.' } } : {})
  }));
  data = loadData({
    roster: { players: rosterNoAge },
    ages: { players: [
      { id: 'player-1', age: 41, hometown: '東京都', hometown_i18n: { ja: '東京都' } },
      { id: 'player-2', age: 33, position: 'CB', hometown: '東京都' },
      { id: 'player-3', age: '28' }
    ] },
    stats: { players: [] }, matches: { matches: [] }, events: { events: [] }
  });
  out = await data.load(['players']);
  assert.strictEqual(data.sources().players, 'app');
  assert.strictEqual(out.players.find(x => x.id === 'player-1').age, 41, 'eta da /ages con roster valido senza eta');
  assert.strictEqual(out.players.find(x => x.id === 'player-2').age, 33);
  assert.strictEqual(out.players.find(x => x.id === 'player-3').age, 28, 'eta stringa normalizzata');
  assert.strictEqual(out.players.find(x => x.id === 'player-2').position, 'CB', 'posizione app /ages prioritaria sul fallback storico');
  assert.strictEqual(out.players.find(x => x.id === 'player-2').hometown, '神奈川県', 'provenienza roster non sovrascritta da /ages');
  assert.strictEqual(out.players.find(x => x.id === 'player-1').hometown, '', 'opt-out provenienza rispettato anche col merge /ages');
  assert.strictEqual(out.players.find(x => x.id === 'player-4').age, null, 'eta assente ovunque resta assente, non inventata');

  // 9) /ages irraggiungibile: eta' del roster conservata (niente sparizione).
  data = loadData({
    roster: { players: roster }, ages: new Error('offline'),
    stats: { players: [] }, matches: { matches: [] }, events: { events: [] }
  });
  out = await data.load(['players']);
  assert.strictEqual(out.players[0].age, 20, 'eta roster conservata se /ages cade');

  // 10) Card contatti index centrata (700px) e versione data.js coerente.
  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('#contact .contact-card-enhanced {\n  width: 100%;\n  max-width: 700px;\n  margin-inline: auto;'),
    'index: card お問い合わせ centrata max-width 700px anche desktop');
  const versions = new Set();
  fs.readdirSync(root).filter(f => f.endsWith('.html')).forEach(f => {
    const m = fs.readFileSync(path.join(root, f), 'utf8').match(/js\/data\.js\?v=([0-9a-z]+)/);
    if (m) versions.add(m[1]);
  });
  assert.strictEqual(versions.size, 1, 'stessa versione cache data.js su tutte le pagine: ' + [...versions].join(','));

  console.log('✅ Contratto API pubbliche: normalizzazione, fallback, privacy e competizioni 2027 OK.');
})().catch(err => {
  console.error('❌', err && err.stack || err);
  process.exit(1);
});
