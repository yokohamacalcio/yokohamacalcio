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
  scorers: '例2 x2', assists: '例3', goalkeepers: '例1 (1)', starters: ['例1', '例2'],
  substitutes_in: [], lineup: ['例1', '例2']
}];
const fallbackStats = {
  updated_at: '2026-01-10T00:00:00+09:00',
  team_totals: { total_matches: 1 },
  players: { 'player-2': { id: 'player-2', caps: 2, goals: 2, assists: 0 } },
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

  console.log('✅ Contratto API pubbliche: normalizzazione, fallback, privacy e competizioni 2027 OK.');
})().catch(err => {
  console.error('❌', err && err.stack || err);
  process.exit(1);
});
