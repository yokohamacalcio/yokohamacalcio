/* js/data.js — caricamento dati e helper comuni a index, matches, players, stats, about.
   Fonte unica: API pubbliche YC Hub. I JSON locali players/matches/stats sono solo
   cache storica di fallback (e arricchimento editoriale dei campi assenti nell'app).
   Contratto: docs/public-api-contract.md. Richiede common.js.
   Uso: const D = await YC.data.load(['matches','players','stats',...]); */
(function () {
  'use strict';

  const HUB_API_BASE = 'https://hub.yokohamacalcio.com/api/public';
  const API = {
    roster: HUB_API_BASE + '/roster',
    ages: HUB_API_BASE + '/ages',
    stats: HUB_API_BASE + '/stats',
    matches: HUB_API_BASE + '/matches',
    events: HUB_API_BASE + '/events'
  };
  const FILES = {
    matches: ['matches.json', []],
    opponents: ['opponents.json', {}],
    locations: ['locations.json', {}],
    players: ['players.json', []],
    stats: ['stats.json', {}],
    trainings: ['trainings.json', []],
    news: ['news.json', []],
    competitions: ['competitions.json', { competitions: [] }],
    standings: ['standings.json', {}]
  };
  const cache = {};
  const apiCache = {};
  const sources = { players: 'pending', stats: 'pending', matches: 'pending', events: 'pending' };

  const LOCALE = { ja: 'ja-JP', it: 'it-IT', en: 'en-US' };
  const CAT = {
    friendly: { cls: 'badge-friendly', ja: '練習試合', it: 'Amichevole', en: 'Friendly' },
    league: { cls: 'badge-official', ja: '公式戦', it: 'Campionato', en: 'League' },
    cup: { cls: 'badge-cup', ja: 'カップ戦', it: 'Coppa', en: 'Cup' },
    tournament: { cls: 'badge-tournament', ja: '大会', it: 'Torneo', en: 'Tournament' }
  };
  const JA_CHARS = /[\u3000-\u303f\u3040-\u309f\u30a0-\u30ff\uff00-\uffef\u4e00-\u9faf]/;
  /* Difesa in profondità: anche se l'app inviasse per errore campi privati,
     il sito non li conserva né li espone agli helper di rendering. */
  const PRIVATE_KEYS = new Set(['birth_date', 'birthDate', 'date_of_birth', 'dateOfBirth', 'dob',
    'email', 'phone', 'phone_number', 'address', 'line_id', 'lineId', 'password', 'token']);

  function fetchRaw(key) {
    if (!cache[key]) cache[key] = YC.fetchJson(FILES[key][0], FILES[key][1]);
    return cache[key];
  }

  function fetchApi(name) {
    if (!apiCache[name]) {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 6000) : null;
      const sep = API[name].includes('?') ? '&' : '?';
      apiCache[name] = fetch(`${API[name]}${sep}t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
        ...(ctrl ? { signal: ctrl.signal } : {})
      })
        .then(r => (r.ok ? r.json() : null))
        .catch(() => null)
        .finally(() => { if (timer) clearTimeout(timer); });
    }
    return apiCache[name];
  }

  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const has = (o, k) => isObj(o) && Object.prototype.hasOwnProperty.call(o, k);
  const first = (o, keys) => {
    for (const k of keys) if (has(o, k) && o[k] !== undefined) return o[k];
    return undefined;
  };
  const cleanPublic = o => {
    if (!isObj(o)) return {};
    const out = {};
    Object.entries(o).forEach(([k, v]) => { if (!PRIVATE_KEYS.has(k)) out[k] = v; });
    return out;
  };
  const asNumber = v => {
    if (v === '' || v == null) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  const asText = v => (v == null ? '' : String(v).trim());
  /* Provenienza strutturata {ja,it,en,es} da YC Hub: solo lingue note,
     testo breve. null se assente: il sito ricade su hometown/dizionario. */
  const cleanI18n = v => {
    if (!isObj(v)) return null;
    const out = {};
    ['ja', 'it', 'en', 'es'].forEach(k => {
      const t = asText(v[k]).slice(0, 60);
      if (t) out[k] = t;
    });
    return Object.keys(out).length ? out : null;
  };
  const dateOnly = v => {
    const m = asText(v).match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : '';
  };
  const timeOnly = v => {
    const m = asText(v).match(/(\d{1,2}):(\d{2})/);
    return m ? `${m[1].padStart(2, '0')}:${m[2]}` : '';
  };

  function extractArray(payload, keys) {
    if (Array.isArray(payload)) return payload;
    if (!isObj(payload)) return null;
    for (const k of keys) if (Array.isArray(payload[k])) return payload[k];
    if (Array.isArray(payload.data)) return payload.data;
    if (isObj(payload.data)) {
      for (const k of keys) if (Array.isArray(payload.data[k])) return payload.data[k];
    }
    if (Array.isArray(payload.items)) return payload.items;
    return null;
  }

  function normalizeRole(raw, fallback) {
    const r = asText(first(raw, ['role', 'position_group', 'positionGroup', 'group'])).toLowerCase();
    const byRole = { goalkeeper: 'gk', defender: 'df', midfielder: 'mf', forward: 'fw', striker: 'fw',
      gk: 'gk', df: 'df', mf: 'mf', fw: 'fw', staff: 'staff' }[r];
    if (byRole) return byRole;
    /* Il roster YC Hub invia solo `position` (GK/DF/MF/FW o ruolo specifico
       tipo CB/CM/ST): il gruppo si deriva da li', altrimenti tutti MF. */
    const pos = asText(first(raw, ['position', 'positions'])).toUpperCase().split(/[^A-Z]+/).filter(Boolean)[0] || '';
    const byPos = { GK: 'gk', DF: 'df', CB: 'df', LB: 'df', RB: 'df', WB: 'df', LWB: 'df', RWB: 'df', SW: 'df',
      MF: 'mf', DM: 'mf', CM: 'mf', AM: 'mf', LM: 'mf', RM: 'mf', CDM: 'mf', CAM: 'mf', VOLANTE: 'mf',
      FW: 'fw', ST: 'fw', CF: 'fw', LW: 'fw', RW: 'fw', SS: 'fw', STAFF: 'staff', MANAGER: 'staff', COACH: 'staff' }[pos];
    if (byPos) return byPos;
    const fbRole = asText(fallback && fallback.role).toLowerCase();
    return ({ goalkeeper: 'gk', defender: 'df', midfielder: 'mf', forward: 'fw', striker: 'fw' })[fbRole] || fbRole || 'mf';
  }

  function normalizePlayer(rawInput, fallback) {
    if (!isObj(rawInput)) return null;
    const raw = cleanPublic(rawInput);
    const fb = cleanPublic(fallback || {});
    const id = asText(first(raw, ['id', 'player_id', 'playerId', 'external_id', 'externalId']) || fb.id);
    if (!id) return null;
    const nameObj = isObj(raw.name) ? raw.name : {};
    /* Prova/ex possono arrivare con il solo display_name/displayName. */
    const genericName = asText(first(raw, ['display_name', 'displayName'])) ||
      (typeof raw.name === 'string' ? raw.name.trim() : '');
    const out = { ...fb, ...raw, id };
    out.number = asNumber(first(raw, ['number', 'shirt_number', 'shirtNumber', 'jersey_number', 'jerseyNumber']));
    if (out.number == null && !has(raw, 'number')) out.number = asNumber(fb.number);
    out.role = normalizeRole(raw, fb);
    out.position = asText(first(raw, ['position', 'positions']) || fb.position).toUpperCase();
    /* Segna (non enumerabile) la posizione presa dal fallback storico:
       una posizione app successiva (/ages) deve poterla sostituire. */
    if (!asText(first(raw, ['position', 'positions'])) && out.position) {
      Object.defineProperty(out, '_positionFromFallback', { value: true, configurable: true, writable: true });
    }
    out.leadership_role = has(raw, 'leadership_role') || has(raw, 'leadershipRole') || has(raw, 'leadership')
      ? (first(raw, ['leadership_role', 'leadershipRole', 'leadership']) || null)
      : (fb.leadership_role || null);
    out.name_kanji = asText(first(raw, ['name_kanji', 'nameKanji', 'kanji']) || nameObj.ja || (JA_CHARS.test(genericName) ? genericName : '') || fb.name_kanji);
    out.name_kana = asText(first(raw, ['name_kana', 'nameKana', 'kana']) || fb.name_kana);
    out.name_romaji = asText(first(raw, ['name_romaji', 'nameRomaji', 'romaji', 'roman_name', 'romanName']) || nameObj.en || nameObj.it || (!JA_CHARS.test(genericName) ? genericName : '') || fb.name_romaji);
    const hometownKeys = ['hometown', 'originPlace', 'origin_place', 'origin', 'prefecture'];
    out.hometown = hometownKeys.some(k => has(raw, k))
      ? asText(first(raw, hometownKeys)) : asText(fb.hometown);
    /* hometown_i18n: se l'app lo invia (anche null = opt-in spento) è
       autoritativo e non si ricade sul fallback storico; il rendering
       mostra la lingua selezionata con fallback giapponese. */
    const hometownI18nKeys = ['hometown_i18n', 'originPlaceI18n', 'origin_place_i18n'];
    out.hometown_i18n = hometownI18nKeys.some(k => has(raw, k))
      ? cleanI18n(first(raw, hometownI18nKeys))
      : cleanI18n(first(fb, hometownI18nKeys));
    out.photo = asText(first(raw, ['photo', 'photo_url', 'photoUrl', 'avatar_url', 'avatarUrl']) || (!has(raw, 'photo') ? fb.photo : '')) || null;
    out.caps = asNumber(first(raw, ['caps', 'appearances', 'apps']));
    if (out.caps == null && !has(raw, 'caps')) out.caps = asNumber(fb.caps) || 0;
    const age = asNumber(raw.age);
    out.age = age != null && age >= 0 && age < 120 ? Math.floor(age) : null;
    PRIVATE_KEYS.forEach(k => delete out[k]);
    if (!out.name_kanji && !out.name_kana && !out.name_romaji) return null;
    return out;
  }

  const nameKey = v => asText(v).toLowerCase().replace(/[\s\u3000・\-_]+/g, '');
  function fallbackPlayerFor(row, fbList, fbById) {
    if (!isObj(row)) return undefined;
    const rawId = asText(first(row, ['id', 'player_id', 'playerId', 'external_id', 'externalId']));
    if (rawId && fbById.has(rawId)) return fbById.get(rawId);
    const names = [row.display_name, row.displayName, row.name, row.name_kanji, row.nameKanji, row.name_romaji, row.nameRomaji, row.name_kana, row.nameKana]
      .map(nameKey).filter(Boolean);
    const byName = fbList.find(p => [p.display_name, p.displayName, p.name, p.name_kanji, p.name_romaji, p.name_kana].map(nameKey).some(n => n && names.includes(n)));
    if (byName) return byName;
    const num = asNumber(first(row, ['number', 'jersey_number', 'jerseyNumber']));
    if (num != null) {
      const sameNum = fbList.filter(p => asNumber(p.number) === num);
      if (sameNum.length === 1) return sameNum[0];
    }
    return undefined;
  }

  function normalizeRoster(payload, fallback) {
    const rows = extractArray(payload, ['players', 'roster', 'members']);
    if (!rows || !rows.length) return null;
    const fbList = (Array.isArray(fallback) ? fallback : []).filter(p => p && p.id != null);
    const fbById = new Map(fbList.map(p => [String(p.id), p]));
    const seen = new Set(), out = [];
    rows.forEach(row => {
      const p = normalizePlayer(row, fallbackPlayerFor(row, fbList, fbById));
      if (p && !seen.has(p.id)) { seen.add(p.id); out.push(p); }
    });
    /* Una rosa parziale è più pericolosa del fallback storico: sotto 11
       record validi l'endpoint è considerato non pronto/non valido. */
    return out.length >= 11 ? out : null;
  }

  function normalizePlayerStatsMap(players) {
    /* Array o mappa. Le righe duplicate della stessa persona (stesso id)
       non si sovrascrivono: sotto, i contatori cumulativi si fondono col
       massimo, come nel merge col fallback storico. */
    const entries = Array.isArray(players)
      ? players.filter(p => isObj(p) && p.id != null).map(p => [String(p.id), p])
      : isObj(players) ? Object.entries(players) : null;
    if (!entries) return {};
    const clean = {};
    entries.forEach(([id, p]) => {
      if (!isObj(p)) return;
      const row = { ...cleanPublic(p), id: asText(p.id || id) };
      /* Forma YC Hub: players[] con appearances/starts/yellowCards/redCards/
         gkConceded/cleanSheets. Forma storica: mappa caps/starters/yellows/… */
      const alias = {
        caps: ['caps', 'appearances', 'apps'], starters: ['starters', 'starts'],
        subs: ['subs', 'substitutes', 'subs_in'], goals: ['goals'], assists: ['assists'],
        mvps: ['mvps', 'mvp'], yellows: ['yellows', 'yellowCards', 'yellow_cards'],
        reds: ['reds', 'redCards', 'red_cards'],
        goals_conceded: ['goals_conceded', 'goalsConceded', 'gkConceded', 'conceded'],
        clean_sheets: ['clean_sheets', 'cleanSheets'],
        gk_matches: ['gk_matches', 'gkMatches']
      };
      Object.entries(alias).forEach(([k, keys]) => {
        const n = asNumber(first(row, keys));
        row[k] = n == null ? 0 : n;
      });
      if (!first(p, alias.subs) && row.caps >= row.starters) row.subs = row.caps - row.starters;
      /* Prova/ex: il nome può stare solo in display_name/displayName/name.
         Va conservato: serve a riconoscere la persona fuori rosa e a non
         perdere il nome storico nelle classifiche raggruppate. */
      const displayName = asText(first(row, ['display_name', 'displayName'])) ||
        (typeof row.name === 'string' ? row.name.trim() : '');
      if (displayName) row.display_name = displayName;
      if (!row.name_kanji && displayName) row.name_kanji = displayName;
      const prev = clean[row.id];
      if (!prev) { clean[row.id] = row; return; }
      const merged = { ...row, ...prev };
      Object.keys(alias).forEach(k => { merged[k] = Math.max(Number(row[k]) || 0, Number(prev[k]) || 0); });
      if (merged.caps >= merged.starters) merged.subs = Math.max(merged.subs, merged.caps - merged.starters);
      ['display_name', 'name_kanji', 'name_romaji', 'name', 'status', 'role', 'position'].forEach(k => {
        if (!merged[k] && row[k]) merged[k] = row[k];
      });
      clean[row.id] = merged;
    });
    return clean;
  }

  function normalizeByCompetition(raw) {
    if (!isObj(raw)) return {};
    const out = {};
    Object.entries(raw).forEach(([competitionId, value]) => {
      if (!isObj(value)) return;
      const players = normalizePlayerStatsMap(value.players);
      out[competitionId] = {
        ...cleanPublic(value),
        competition_id: asText(value.competition_id || value.competitionId || competitionId),
        season: asText(value.season),
        team_totals: value.team_totals || value.teamTotals || value.team || {},
        players,
        rankings: value.rankings || {}
      };
    });
    return out;
  }

  function normalizeStats(payload, fallbackDoc) {
    if (!isObj(payload)) return null;
    const candidate = isObj(payload.stats) ? payload.stats
      : isObj(payload.data) && isObj(payload.data.stats) ? payload.data.stats
      : isObj(payload.data) ? payload.data : payload;
    if (!isObj(candidate)) return null;
    const cleanPlayers = normalizePlayerStatsMap(candidate.players);
    if (!Object.keys(cleanPlayers).length) return null;
    const numeric = Object.values(cleanPlayers).some(row =>
      ['caps', 'starters', 'subs', 'goals', 'assists', 'mvps', 'yellows', 'reds', 'goals_conceded', 'clean_sheets', 'gk_matches']
        .some(k => Number(row[k]) !== 0));
    /* Tutti zeri può essere una stagione non iniziata: è valido solo se l'app
       dichiara updated_at o by_competition/standings, altrimenti è payload vuoto. */
    if (!numeric && !candidate.updated_at && !candidate.updatedAt && !candidate.by_competition && !candidate.byCompetition && !candidate.standings) return null;
    /* Fallback storico: se l'app ha importato solo parte dello storico, le
       schede non devono perdere presenze/gol. I contatori sono cumulativi:
       per giocatore si tiene il massimo tra app e storico (mai la somma,
       che conterebbe due volte le partite presenti in entrambe). */
    const fbPlayers = normalizePlayerStatsMap(isObj(fallbackDoc) ? fallbackDoc.players : null);
    const mergedPlayers = { ...fbPlayers };
    Object.entries(cleanPlayers).forEach(([id, row]) => {
      const fb = fbPlayers[id];
      if (!fb) { mergedPlayers[id] = row; return; }
      const merged = { ...fb, ...row };
      ['caps', 'starters', 'subs', 'goals', 'assists', 'mvps', 'yellows', 'reds', 'goals_conceded', 'clean_sheets', 'gk_matches']
        .forEach(k => { merged[k] = Math.max(Number(row[k]) || 0, Number(fb[k]) || 0); });
      if (merged.caps >= merged.starters) merged.subs = Math.max(merged.subs, merged.caps - merged.starters);
      /* Posizioni: app può inviare {} o solo parte dello storico; unione
         per ruolo col massimo, mai perdere le formazioni di matches.json. */
      const posApp = isObj(row.positions_played) ? row.positions_played
        : isObj(row.positionsPlayed) ? row.positionsPlayed : {};
      const posFb = isObj(fb.positions_played) ? fb.positions_played
        : isObj(fb.positionsPlayed) ? fb.positionsPlayed : {};
      const posMerged = { ...posFb };
      Object.entries(posApp).forEach(([k, v]) => {
        posMerged[k] = Math.max(Number(v) || 0, Number(posMerged[k]) || 0);
      });
      if (Object.keys(posMerged).length) merged.positions_played = posMerged;
      mergedPlayers[id] = merged;
    });
    const fbTotals = isObj(fallbackDoc) ? (fallbackDoc.team_totals || {}) : {};
    const appTotals = candidate.team_totals || candidate.teamTotals || candidate.team || {};
    return {
      ...cleanPublic(candidate),
      updated_at: candidate.updated_at || candidate.updatedAt || null,
      team_totals: Object.keys(appTotals).length ? appTotals : fbTotals,
      players: mergedPlayers,
      rankings: candidate.rankings || (isObj(fallbackDoc) ? fallbackDoc.rankings : null) || {},
      by_competition: normalizeByCompetition(candidate.by_competition || candidate.byCompetition || candidate.competitions),
      standings: candidate.standings || {},
      competitions: Array.isArray(candidate.competitions) ? candidate.competitions : []
    };
  }

  const COMPETITION_ORDER = ['kanagawa_league', 'yokohama_league', 'yokohama_cup', 'friendly'];
  function competitionList(raw, matches) {
    const rows = Array.isArray(raw) ? raw : (isObj(raw) && Array.isArray(raw.competitions) ? raw.competitions : []);
    const byId = new Map();
    rows.forEach(c => { if (isObj(c) && c.id) byId.set(String(c.id), cleanPublic(c)); });
    (Array.isArray(matches) ? matches : []).forEach(m => {
      const id = m && m.competition_id;
      if (id && !byId.has(String(id))) byId.set(String(id), { id: String(id), category: m.category || '', season: String(m.date || '').slice(0, 4), name: { ja: String(id), it: String(id), en: String(id) }, short_name: { ja: String(id), it: String(id), en: String(id) } });
    });
    return [...byId.values()].sort((a, b) => {
      const ai = COMPETITION_ORDER.indexOf(a.id), bi = COMPETITION_ORDER.indexOf(b.id);
      return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi) || String(a.id).localeCompare(String(b.id));
    });
  }

  function competitionLabel(competition, lang, short) {
    if (!competition) return '';
    const names = (short && competition.short_name) || competition.name || {};
    const base = names[lang] || names.ja || names.it || names.en || competition.id || '';
    const division = asText(competition.division);
    if (!division || String(base).includes(division)) return base;
    return lang === 'ja' ? `${base}${division}部` : `${base} Div. ${division}`;
  }

  function normalizeStandings(raw) {
    const entries = [];
    const add = (season, competitionId, value) => {
      if (!isObj(value) && !Array.isArray(value)) return;
      const teamsRaw = Array.isArray(value) ? value : value.teams;
      const teams = (Array.isArray(teamsRaw) ? teamsRaw : []).filter(isObj).map(row => {
        const wins = asNumber(row.wins) || 0, draws = asNumber(row.draws) || 0;
        const gf = asNumber(row.gf) || 0, ga = asNumber(row.ga) || 0;
        return {
          team: asText(row.team || row.name),
          played: asNumber(row.played) || 0,
          wins, draws,
          losses: asNumber(row.losses) || 0,
          gf, ga,
          gd: asNumber(row.gd) == null ? gf - ga : asNumber(row.gd),
          pts: asNumber(row.pts) == null ? (asNumber(row.points) == null ? wins * 3 + draws : asNumber(row.points)) : asNumber(row.pts)
        };
      }).filter(row => row.team)
        .sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.team.localeCompare(b.team));
      entries.push({
        season: asText(season || (isObj(value) && value.season)),
        competition_id: asText(competitionId || (isObj(value) && (value.competition_id || value.competitionId))),
        league_name: isObj(value) ? asText(value.league_name || value.leagueName || value.name) : '',
        teams
      });
    };
    if (Array.isArray(raw)) {
      raw.forEach(value => add(value && value.season, value && (value.competition_id || value.competitionId), value));
    } else if (isObj(raw)) {
      Object.entries(raw).forEach(([season, value]) => {
        if (Array.isArray(value) || (isObj(value) && Array.isArray(value.teams))) add(season, '', value);
        else if (isObj(value)) Object.entries(value).forEach(([competitionId, entry]) => add(season, competitionId, entry));
      });
    }
    return entries.sort((a, b) => String(b.season).localeCompare(String(a.season)) ||
      (COMPETITION_ORDER.indexOf(a.competition_id) < 0 ? 99 : COMPETITION_ORDER.indexOf(a.competition_id)) -
      (COMPETITION_ORDER.indexOf(b.competition_id) < 0 ? 99 : COMPETITION_ORDER.indexOf(b.competition_id)));
  }

  /* Nome singolo di una persona, anche prova/ex fuori rosa: l'app può
     inviarlo solo come display_name/displayName/name (stringa o {ja,it,en}).
     Nel dettaglio partita il nome resta quello singolo, mai raggruppato:
     il raggruppamento prova/ex vale solo per le classifiche (stats.html). */
  const personName = v => {
    if (typeof v === 'string') return v.trim();
    if (!isObj(v)) return '';
    let nested = null;
    for (const k of ['display_name', 'displayName', 'name_kanji', 'nameKanji',
      'name_romaji', 'nameRomaji', 'name', 'player_name', 'playerName']) {
      const val = v[k];
      if (typeof val === 'string' && val.trim()) return val.trim();
      if (!nested && isObj(val)) nested = val;
    }
    return nested ? asText(nested.ja || nested.it || nested.en || nested.es) : '';
  };
  const nameList = v => {
    if (typeof v === 'string') return v;
    if (isObj(v)) return personName(v);
    if (!Array.isArray(v)) return '';
    return v.map(item => {
      const name = personName(item);
      if (!name) return '';
      if (!isObj(item)) return name;
      const count = asNumber(first(item, ['count', 'goals', 'assists', 'cards', 'conceded', 'goals_conceded']));
      const minute = asText(first(item, ['minute', 'minutes']));
      if (minute) return `${name} (${minute}${count && count > 1 ? `, x${count}` : ''})`;
      return count && count > 1 ? `${name} x${count}` : name;
    }).filter(Boolean).join(', ');
  };
  const personArray = v => Array.isArray(v) ? v.map(personName).filter(Boolean) : [];
  const positionsObject = v => {
    if (!isObj(v)) return {};
    const out = {};
    Object.entries(v).forEach(([k, val]) => { const n = personName(val); if (n) out[k] = n; });
    return out;
  };
  /* Derivazione dal dettaglio players[] quando mancano i campi top-level
     (scorers/assists/mvp/cartellini/portiere vuoti o assenti): nomi singoli
     prova/ex inclusi, formato stringa storico "Nome x2". Se anche players[]
     non porta nomi, chi chiama ricade sul fallback storico: i nomi già
     presenti in matches.json non si perdono. */
  const countOf = (item, keys) => {
    const v = first(item, keys);
    if (v === true) return 1;
    const n = asNumber(v);
    return n != null && n > 0 ? n : 0;
  };
  const derivedCountList = (players, keys) => (Array.isArray(players) ? players : [])
    .map(pl => {
      const name = personName(pl), count = isObj(pl) ? countOf(pl, keys) : 0;
      return name && count > 0 ? (count > 1 ? `${name} x${count}` : name) : '';
    }).filter(Boolean).join(', ');
  const isGoalkeeperRow = pl => isObj(pl) && (
    /^GK/i.test(asText(pl.positionPlayed || pl.position_played || pl.position)) ||
    /^(gk|goalkeeper)$/i.test(asText(pl.role)) ||
    pl.isGoalkeeper === true || pl.goalkeeper === true);
  const derivedGoalkeepers = (players, ga) => {
    const gks = (Array.isArray(players) ? players : []).filter(isGoalkeeperRow)
      .map(pl => ({ name: personName(pl),
        conceded: asNumber(first(pl, ['gkConceded', 'gk_conceded', 'goalsConceded', 'goals_conceded', 'conceded'])) }))
      .filter(g => g.name);
    return gks.map(g => {
      const conceded = g.conceded != null ? g.conceded : (gks.length === 1 ? ga : null);
      return conceded != null ? `${g.name} (${conceded})` : g.name;
    }).join(', ');
  };


  /* Unione dettaglio app + storico matches.json: l'app può avere solo i
     giocatori in rosa (prova/ex assenti) pur con lista non vuota. Per nome
     si tiene il conteggio massimo (stessa partita, niente doppioni) e si
     aggiungono i nomi storici mancanti, prova/ex inclusi. */
  const parseCountList = text => {
    const out = [];
    String(text || '').split(/[,、]/).forEach(item => {
      let name = item.trim(); if (!name) return;
      let count = 1, suffix = '';
      const mult = name.match(/^(.*?)\s*[xX*]\s*(\d+)$/);
      if (mult) { name = mult[1].trim(); count = parseInt(mult[2], 10) || 1; }
      const paren = name.match(/^(.*?)\s*[(（]([^)）]+)[)）]$/);
      if (paren) { name = paren[1].trim(); suffix = paren[2].trim(); }
      if (name) out.push({ name, count, suffix });
    });
    return out;
  };
  const mergeCountLists = (appText, fbText) => {
    const byName = new Map(), order = [];
    [...parseCountList(appText), ...parseCountList(fbText)].forEach(e => {
      const key = e.name.replace(/[\s\u3000]+/g, '').toLowerCase();
      const prev = byName.get(key);
      if (!prev) { byName.set(key, { ...e }); order.push(key); return; }
      prev.count = Math.max(prev.count, e.count);
      if (!prev.suffix && e.suffix) prev.suffix = e.suffix;
    });
    return order.map(k => {
      const e = byName.get(k);
      return e.name + (e.suffix ? ` (${e.suffix})` : '') + (e.count > 1 ? ` x${e.count}` : '');
    }).join(', ');
  };
  const unionNames = (...lists) => {
    const seen = new Set(), out = [];
    lists.flat().forEach(n => {
      const name = personName(n); if (!name) return;
      const key = name.replace(/[\s\u3000]+/g, '').toLowerCase();
      if (!seen.has(key)) { seen.add(key); out.push(name); }
    });
    return out;
  };

  function normalizeSubMatch(rawInput, fallback) {
    if (!isObj(rawInput)) return null;
    const raw = cleanPublic(rawInput), fb = isObj(fallback) ? fallback : {};
    const opp = isObj(raw.opponent) ? raw.opponent : {};
    const out = { ...fb, ...raw };
    out.opponent_id = asText(first(raw, ['opponent_id', 'opponentId']) || opp.id || (typeof raw.opponent === 'string' ? raw.opponent : '') || fb.opponent_id);
    out.score = asText(raw.score || fb.score);
    const subPlayers = Array.isArray(raw.players) ? raw.players.filter(isObj) : [];
    const scoreMt = out.score.match(/^\s*(\d+)\s*-\s*(\d+)\s*$/);
    /* Stessa lettura score sub-partita di scoreParts/stats: senza flag
       casa, lo score è casa-trasferta e noi siamo la trasferta. */
    const subGa = scoreMt
      ? ((raw.home === 'us' || raw.isHome === true || raw.home_team === 'us') ? +scoreMt[2] : +scoreMt[1])
      : null;
    out.scorers = nameList(first(raw, ['scorers', 'goals'])) ||
      derivedCountList(subPlayers, ['goals', 'goals_scored', 'goalsScored']) || '';
    out.scorers = mergeCountLists(out.scorers, fb.scorers);
    out.assists = mergeCountLists(nameList(raw.assists) || derivedCountList(subPlayers, ['assists', 'assist']), fb.assists);
    out.mvp = nameList(first(raw, ['mvp', 'mvps'])) ||
      derivedCountList(subPlayers, ['mvp', 'mvps', 'isMvp', 'is_mvp']) || '';
    out.mvp = mergeCountLists(out.mvp, fb.mvp);
    out.goalkeeper = mergeCountLists(nameList(first(raw, ['goalkeeper', 'goalkeepers', 'gk'])) || derivedGoalkeepers(subPlayers, subGa), fb.goalkeeper || fb.goalkeepers);
    out.yellow_cards = mergeCountLists(nameList(first(raw, ['yellow_cards', 'yellowCards', 'yellows'])) || derivedCountList(subPlayers, ['yellowCards', 'yellow_cards', 'yellows']), fb.yellow_cards);
    out.red_cards = mergeCountLists(nameList(first(raw, ['red_cards', 'redCards', 'reds'])) || derivedCountList(subPlayers, ['redCards', 'red_cards', 'reds']), fb.red_cards);
    return out;
  }

  function normalizeMatch(rawInput, fallback) {
    if (!isObj(rawInput)) return null;
    const raw = cleanPublic(rawInput), fb = isObj(fallback) ? cleanPublic(fallback) : {};
    const externalId = asText(first(raw, ['external_id', 'externalId', 'site_id', 'siteId']));
    const id = externalId || asText(first(raw, ['id', 'match_id', 'matchId', 'event_id', 'eventId']) || fb.id);
    const date = dateOnly(first(raw, ['date', 'start_date', 'startDate', 'starts_at', 'startsAt']) || fb.date);
    if (!id || !date) return null;
    const opp = isObj(raw.opponent) ? raw.opponent : {};
    /* Forma YC Hub: opponentKey/opponentName/opponentNameI18n/opponentLogoUrl,
       competitionId, resultStatus, scoreUs/scoreThem, formation oggetto. */
    const opponentId = asText(first(raw, ['opponent_id', 'opponentId', 'opponent_key', 'opponentKey']) || opp.id || (typeof raw.opponent === 'string' ? raw.opponent : '') || fb.opponent_id || fb.opponent);
    const opponentName = asText(first(raw, ['opponent_name', 'opponentName']) || opp.name || fb.opponent_name);
    if (!opponentId && !opponentName && !(Array.isArray(raw.opponents) && raw.opponents.length) && !(Array.isArray(raw.sub_matches) && raw.sub_matches.length)) return null;

    const out = { ...fb, ...raw, id, date };
    const rawStatus = asText(first(raw, ['status', 'resultStatus', 'result_status']) || fb.status).toLowerCase();
    out.status = ['past', 'completed', 'complete', 'finished', 'confirmed', 'played', 'live'].includes(rawStatus) ? 'past'
      : ['cancelled', 'canceled'].includes(rawStatus) ? 'cancelled' : 'upcoming';
    out.time = timeOnly(first(raw, ['time', 'kickoff_time', 'kickoffTime', 'start_time', 'startTime', 'starts_at', 'startsAt']) || fb.time);
    out.meet_time = timeOnly(first(raw, ['meet_time', 'meetTime', 'meeting_time', 'meetingTime']) || fb.meet_time || fb.meetTime);
    out.competition_id = asText(first(raw, ['competition_id', 'competitionId']) ||
      (isObj(raw.competition) ? raw.competition.id : '') || fb.competition_id);
    const catByCompetition = { kanagawa_league: 'league', yokohama_league: 'league', league: 'league',
      yokohama_cup: 'cup', samukawa_pres_cup: 'cup', cup: 'cup', friendly: 'friendly',
      other: 'tournament', tournament: 'tournament' };
    out.category = asText(first(raw, ['category', 'competition_category', 'competitionCategory']) ||
      catByCompetition[out.competition_id] || fb.category || 'friendly').toLowerCase();
    out.type = asText(raw.type || fb.type);
    out.opponent_id = opponentId || opponentName;
    out.opponent = out.opponent_id;
    if (opponentName) out.opponent_name = opponentName;
    if (isObj(raw.opponent_i18n) || isObj(raw.opponentI18n) || isObj(raw.opponentNameI18n)) out.opponent_i18n = raw.opponent_i18n || raw.opponentI18n || raw.opponentNameI18n;
    else if (isObj(opp.name_i18n) || isObj(opp.nameI18n)) out.opponent_i18n = opp.name_i18n || opp.nameI18n;
    out.opponent_logo_url = asText(first(raw, ['opponent_logo_url', 'opponentLogoUrl', 'opponent_logo']) || fb.opponent_logo_url) || null;
    const homeRaw = first(raw, ['isHome', 'is_home', 'home']);
    out.isHome = typeof homeRaw === 'boolean' ? homeRaw
      : asText(first(raw, ['home_away', 'homeAway'])).toLowerCase() === 'away' ? false
      : fb.isHome !== false;
    const gf = asNumber(first(raw, ['goals_for', 'goalsFor', 'score_us', 'scoreUs', 'our_score', 'ourScore']));
    const ga = asNumber(first(raw, ['goals_against', 'goalsAgainst', 'score_them', 'scoreThem', 'their_score', 'theirScore']));
    out.score = asText(raw.score) || (gf != null && ga != null ? `${gf} - ${ga}` : (out.status === 'past' ? asText(fb.score) : ''));
    if (!out.score && out.status === 'upcoming') out.score = 'VS';
    out.location_id = asText(first(raw, ['location_id', 'locationId', 'venue_id', 'venueId']) || fb.location_id);
    out.venue = first(raw, ['venue', 'location']) || fb.venue || fb.location || '';
    out.location = asText(raw.location || fb.location);
    out.locationI18n = raw.locationI18n || raw.location_i18n || fb.locationI18n || {};
    out.mapUrl = asText(first(raw, ['mapUrl', 'map_url', 'maps_url', 'mapsUrl']) || fb.mapUrl || fb.map_url);
    /* Formazione YC Hub: { scheme, lineup: {slot: nome} | [nomi], bench: [] }.
       Il sito storico vuole formation stringa + starters_positions. */
    const formationObj = isObj(raw.formation) ? raw.formation : null;
    out.formation = formationObj ? asText(formationObj.scheme || formationObj.name || fb.formation)
      : asText(raw.formation || fb.formation);
    /* Dettaglio giocatori YC Hub: players[] con appeared/started/minuti/
       gol/assist/cartellini/positionPlayed, nomi anche solo display_name
       (prova/ex). Ordine per ogni dettaglio: campo top-level se porta nomi,
       altrimenti derivazione da players[], altrimenti fallback storico:
       così i nomi già in matches.json non si perdono quando l'app invia
       liste vuote o players[] senza eventi. Nel dettaglio i nomi prova/ex
       restano singoli; il raggruppamento è solo delle classifiche. */
    const appPlayers = Array.isArray(raw.players) ? raw.players.filter(isObj) : [];
    const namesWhere = fn => appPlayers.filter(fn).map(personName).filter(Boolean);
    out.scorers = mergeCountLists(nameList(first(raw, ['scorers', 'goals'])) || derivedCountList(appPlayers, ['goals', 'goals_scored', 'goalsScored']), fb.scorers);
    out.assists = mergeCountLists(nameList(raw.assists) || derivedCountList(appPlayers, ['assists', 'assist']), fb.assists);
    out.mvp = mergeCountLists(nameList(first(raw, ['mvp', 'mvps'])) || derivedCountList(appPlayers, ['mvp', 'mvps', 'isMvp', 'is_mvp']), fb.mvp);
    out.yellow_cards = mergeCountLists(nameList(first(raw, ['yellow_cards', 'yellowCards', 'yellows'])) || derivedCountList(appPlayers, ['yellowCards', 'yellow_cards', 'yellows']), fb.yellow_cards);
    out.red_cards = mergeCountLists(nameList(first(raw, ['red_cards', 'redCards', 'reds'])) || derivedCountList(appPlayers, ['redCards', 'red_cards', 'reds']), fb.red_cards);
    out.goalkeepers = mergeCountLists(nameList(first(raw, ['goalkeepers', 'goalkeeper', 'gk'])) || derivedGoalkeepers(appPlayers, ga), fb.goalkeepers || fb.goalkeeper);
    const lineupRaw = formationObj ? formationObj.lineup : first(raw, ['lineup_positions', 'lineupPositions']);
    out.starters_positions = {
      ...positionsObject(fb.starters_positions),
      ...positionsObject(first(raw, ['starters_positions', 'startersPositions']) || (isObj(lineupRaw) ? lineupRaw : null))
    };
    out.starters = personArray(raw.starters);
    if (!out.starters.length) out.starters = namesWhere(pl => pl.started);
    if (!out.starters.length && Array.isArray(lineupRaw)) out.starters = personArray(lineupRaw);
    out.starters = unionNames(out.starters, personArray(fb.starters));
    if (!out.starters.length && Object.keys(out.starters_positions).length) out.starters = Object.values(out.starters_positions);
    out.substitutes_in = personArray(first(raw, ['substitutes_in', 'substitutesIn', 'subs_in', 'subsIn']));
    if (!out.substitutes_in.length) out.substitutes_in = namesWhere(pl => pl.appeared && !pl.started);
    out.substitutes_in = unionNames(out.substitutes_in, personArray(fb.substitutes_in));
    const benchNames = formationObj ? personArray(formationObj.bench) : [];
    out.substitutes_unused = personArray(first(raw, ['substitutes_unused', 'substitutesUnused', 'unused_substitutes', 'unusedSubstitutes']));
    if (!out.substitutes_unused.length) {
      out.substitutes_unused = benchNames.filter(n => !out.starters.includes(n) && !out.substitutes_in.includes(n));
    }
    if (!out.substitutes_unused.length) out.substitutes_unused = personArray(fb.substitutes_unused);
    out.bench_details = Array.isArray(first(raw, ['bench_details', 'benchDetails'])) ? first(raw, ['bench_details', 'benchDetails'])
      : appPlayers.length ? appPlayers.filter(pl => !pl.started).map(pl => ({
          player: personName(pl), subbed_in: !!pl.appeared,
          position_played: asText(pl.positionPlayed || pl.position_played) || null
        })).filter(x => x.player)
      : [];
    if (Array.isArray(fb.bench_details) && fb.bench_details.length) {
      const benchByName = new Map(out.bench_details.map(b => [String(b.player || '').replace(/[\s\u3000]+/g, '').toLowerCase(), b]));
      fb.bench_details.forEach(b => {
        const name = personName(b && (b.player || b)); if (!name) return;
        const key = name.replace(/[\s\u3000]+/g, '').toLowerCase();
        const prev = benchByName.get(key);
        if (!prev) { const row = { player: name, subbed_in: !!b.subbed_in, position_played: b.position_played || null }; out.bench_details.push(row); benchByName.set(key, row); }
        else if (!prev.position_played && b.position_played) prev.position_played = b.position_played;
      });
    }
    out.lineup = personArray(raw.lineup);
    if (!out.lineup.length) out.lineup = namesWhere(pl => pl.appeared);
    out.lineup = unionNames(out.lineup, personArray(fb.lineup));
    if (!out.lineup.length) out.lineup = [...out.starters, ...out.substitutes_in];
    const rawSubs = first(raw, ['sub_matches', 'subMatches']);
    out.sub_matches = Array.isArray(rawSubs)
      ? rawSubs.map((sub, i) => normalizeSubMatch(sub, Array.isArray(fb.sub_matches) ? fb.sub_matches[i] : null)).filter(Boolean)
      : (Array.isArray(fb.sub_matches) ? fb.sub_matches : []);
    out.isTriangular = raw.isTriangular === true || raw.is_triangular === true || out.sub_matches.length > 0 || fb.isTriangular === true;
    out.source = 'app';
    PRIVATE_KEYS.forEach(k => delete out[k]);
    return out;
  }

  function normalizeMatches(payload, fallback) {
    const rows = extractArray(payload, ['matches', 'fixtures', 'results']);
    if (!rows || !rows.length) return null;
    const fb = Array.isArray(fallback) ? fallback : [];
    const byId = new Map(fb.filter(m => m && m.id != null).map(m => [String(m.id), m]));
    const byDateOpp = new Map();
    fb.forEach(m => {
      if (!m || !m.date) return;
      [m.opponent_id, m.opponent, m.opponent_name, m.opponent_key, m.opponentKey].filter(Boolean)
        .forEach(opp => byDateOpp.set(`${m.date}|${String(opp).toLowerCase()}`, m));
    });
    const seen = new Set(), out = [];
    rows.forEach(row => {
      if (!isObj(row)) return;
      const ids = [row.external_id, row.externalId, row.site_id, row.siteId, row.id, row.match_id, row.matchId, row.event_id, row.eventId].filter(v => v != null).map(String);
      let matchFallback = ids.map(id => byId.get(id)).find(Boolean);
      if (!matchFallback) {
        const d = dateOnly(first(row, ['date', 'start_date', 'startDate', 'starts_at', 'startsAt']));
        const opp = isObj(row.opponent) ? (row.opponent.id || row.opponent.name) : first(row, ['opponent_id', 'opponentId', 'opponent_key', 'opponentKey', 'opponent_name', 'opponentName', 'opponent']);
        if (d && opp) matchFallback = byDateOpp.get(`${d}|${String(opp).toLowerCase()}`);
      }
      const m = normalizeMatch(row, matchFallback);
      if (m && !seen.has(m.id)) { seen.add(m.id); out.push(m); }
    });
    if (!out.length) return null;
    /* Fallback storico: finche' l'import in app non e' completo, le partite
       storiche assenti dalla risposta app restano visibili (l'app vince su
       quelle presenti; una cancellazione via /events le rimuove comunque
       in buildMergedMatches). Senza questo, una risposta app con sole
       partite nuove faceva sparire tutto lo storico dal sito. */
    const appKeys = new Set();
    out.forEach(m => {
      appKeys.add(String(m.id));
      [m.opponent_id, m.opponent_name].filter(Boolean)
        .forEach(opp => appKeys.add(`${m.date}|${String(opp).toLowerCase()}`));
    });
    fb.forEach(m => {
      if (!m || !m.date || seen.has(String(m.id))) return;
      const keys = [String(m.id), ...[m.opponent_id, m.opponent, m.opponent_name].filter(Boolean)
        .map(opp => `${m.date}|${String(opp).toLowerCase()}`)];
      if (keys.some(k => appKeys.has(k))) return;
      const hist = normalizeMatch(m, m);
      if (hist) { hist.source = 'fallback'; seen.add(hist.id); out.push(hist); }
    });
    return out;
  }

  function fetchHubAppEvents() {
    return fetchApi('events').then(d => {
      const rows = isObj(d) && (Array.isArray(d.appEvents) || Array.isArray(d.events))
        ? [...(d.appEvents || []), ...(d.events || [])]
        : extractArray(d, ['appEvents', 'events']);
      if (!rows) { sources.events = 'unavailable'; return []; }
      sources.events = 'app';
      const map = new Map();
      rows.forEach(ev => {
        if (ev && ev.id != null && !map.has(String(ev.id))) map.set(String(ev.id), cleanPublic(ev));
      });
      return [...map.values()];
    });
  }

  const normKey = s => String(s || '')
    .trim()
    .toLowerCase()
    .replace(/[\s\u3000・\-_/()（）【】[\]]+/g, '');

  function extractOpponentCandidates(raw) {
    const s = String(raw || '').trim();
    if (!s) return [];
    const out = new Set();
    const full = normKey(s.replace(/^vs\.?\s+/i, ''));
    if (full.length >= 2) out.add(full);
    const vsMatch = s.match(/(?:^|\s)vs\.?\s+(.+)$/i);
    if (vsMatch && vsMatch[1]) {
      const afterVs = normKey(vsMatch[1]);
      if (afterVs.length >= 2) out.add(afterVs);
      vsMatch[1].split(/[/／・,&]/).forEach(part => {
        const p = normKey(part);
        if (p.length >= 2) out.add(p);
      });
    }
    return [...out];
  }

  function resolveOpponentId(rawName, opponents) {
    const candidates = extractOpponentCandidates(rawName);
    if (!candidates.length || !opponents || typeof opponents !== 'object') return '';
    for (const [id, o] of Object.entries(opponents)) {
      const idNorm = normKey(id);
      if (candidates.some(c => c === idNorm || (idNorm.length >= 3 && c.includes(idNorm)))) return id;
      const n = (o && o.name) || {};
      const names = [n.ja, n.it, n.en, n.es].map(normKey).filter(x => x.length >= 2);
      if (candidates.some(c => names.some(nm => c === nm || c.includes(nm) || nm.includes(c)))) return id;
    }
    return '';
  }

  function resolveLocationId(ev, locations) {
    if (!ev || !locations || typeof locations !== 'object') return '';
    const i18n = ev.locationI18n || {};
    const candidates = [ev.location, i18n.ja, i18n.it, i18n.en].map(normKey).filter(x => x.length >= 2);
    if (!candidates.length) return '';
    for (const [id, l] of Object.entries(locations)) {
      const idNorm = normKey(id);
      if (candidates.some(c => c === idNorm)) return id;
      const names = [l && l.ja, l && l.it, l && l.en, l && l.name].map(normKey).filter(x => x.length >= 2);
      if (candidates.some(c => names.some(nm => c === nm || c.includes(nm) || nm.includes(c)))) return id;
    }
    return '';
  }

  const isCancelledHubEvent = ev => !!ev && (ev.status === 'cancelled' || ev.cancelled === true || ev.isCancelled === true || !!ev.cancelledAt || !!ev.cancelled_at);

  function buildMergedMatches(baseMatches, appEvents, opponents, locations) {
    const today = YC.todayJST();
    const list = Array.isArray(baseMatches) ? baseMatches.map(m => {
      const out = Object.assign({}, m);
      if (out.date && out.date < today && (!out.status || out.status === 'upcoming')) out.status = 'past';
      return out;
    }) : [];
    const byId = new Map();
    const byDateTokens = new Map();

    list.forEach(m => {
      if (!m || !m.date) return;
      if (m.id) byId.set(String(m.id), m);

      const tokens = new Set();
      const oppIds = new Set([m.opponent_id, m.opponent]);
      if (Array.isArray(m.opponents)) {
        m.opponents.forEach(o => oppIds.add(typeof o === 'object' ? (o.opponent_id || o.id) : o));
      }
      if (Array.isArray(m.sub_matches)) {
        m.sub_matches.forEach(s => oppIds.add(s.opponent_id || s.opponent));
      }
      oppIds.forEach(oppId => {
        if (!oppId) return;
        const o = (opponents || {})[oppId] || {};
        const n = o.name || {};
        [oppId, m.opponent_name, n.ja, n.it, n.en].forEach(val => {
          extractOpponentCandidates(val).forEach(k => tokens.add(k));
        });
      });

      const arr = byDateTokens.get(m.date) || [];
      arr.push({ match: m, tokens: [...tokens] });
      byDateTokens.set(m.date, arr);
    });

    (appEvents || [])
      .filter(ev => ev && ev.type === 'match' && ev.date)
      .forEach(ev => {
        const cancelled = isCancelledHubEvent(ev);
        const stripVs = s => String(s || '').replace(/^vs\.?\s+/i, '').trim();
        const t18 = ev.titleI18n || {};
        const oppRaw = stripVs(ev.title);
        const oppI18n = {
          ja: stripVs(t18.ja) || oppRaw,
          it: stripVs(t18.it) || oppRaw,
          en: stripVs(t18.en) || oppRaw
        };

        const candidates = [
          ...extractOpponentCandidates(ev.title),
          ...extractOpponentCandidates(t18.ja),
          ...extractOpponentCandidates(t18.it),
          ...extractOpponentCandidates(t18.en)
        ];

        // Cerca se esiste già in matches.json (per externalId/id oppure stessa data + avversario simile)
        let existing = (ev.externalId && byId.get(String(ev.externalId))) || byId.get(String(ev.id)) || null;
        if (!existing) {
          const sameDay = byDateTokens.get(ev.date) || [];
          const hit = sameDay.find(entry =>
            candidates.some(c => entry.tokens.some(tk => c === tk || c.includes(tk) || tk.includes(c)))
          );
          if (hit) existing = hit.match;
        }

        if (cancelled) {
          if (existing) existing._cancelled = true;
          return;
        }
        if (existing) {
          // Arricchisce il match del sito con i dettagli dell'app senza duplicare la card
          if (!existing.meet_time && ev.meetTime) {
            existing.meet_time = ev.meetTime;
            existing.meetTime = ev.meetTime;
          }
          if (!existing.time && ev.time) existing.time = ev.time;
          if (!existing.mapUrl && ev.mapUrl) existing.mapUrl = ev.mapUrl;
          if (!existing.location_id) {
            const locId = resolveLocationId(ev, locations);
            if (locId) existing.location_id = locId;
          }
          if (!existing.venue && !existing.location && ev.location) {
            existing.location = ev.location;
            existing.locationI18n = ev.locationI18n || {};
          }
          if (ev.hubUrl) existing.hubUrl = ev.hubUrl;
          return;
        }

        const oppId = resolveOpponentId(ev.title, opponents)
          || resolveOpponentId(t18.ja, opponents)
          || resolveOpponentId(t18.en, opponents);
        const locId = resolveLocationId(ev, locations);
        const locI18n = ev.locationI18n || {};
        const venueObj = (ev.location || locI18n.ja || locI18n.it || locI18n.en)
          ? {
              ja: locI18n.ja || ev.location || '',
              it: locI18n.it || ev.location || '',
              en: locI18n.en || ev.location || ''
            }
          : '';

        list.push({
          id: `hub-${ev.id}`,
          date: ev.date,
          time: ev.time || '',
          meet_time: ev.meetTime || '',
          meetTime: ev.meetTime || '',
          category: 'friendly',
          opponent_id: oppId || oppRaw,
          opponent: oppId || oppRaw,
          opponent_name: oppRaw,
          opponent_i18n: oppI18n,
          location_id: locId || '',
          venue: venueObj,
          location: ev.location || '',
          locationI18n: locI18n,
          mapUrl: ev.mapUrl || '',
          note: ev.notes || '',
          notes: ev.notes || '',
          isHome: true,
          score: null,
          status: ev.date < today ? 'past' : 'upcoming',
          source: 'hub',
          hubUrl: ev.hubUrl || ''
        });
      });

    return list.filter(m => !m._cancelled && m.status !== 'cancelled')
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  }

  function buildMergedTrainings(baseTrainings, appEvents, locations) {
    const today = YC.todayJST();
    const list = Array.isArray(baseTrainings) ? baseTrainings.map(tr => {
      const out = Object.assign({}, tr);
      if (out.date && out.date < today && (!out.status || out.status === 'upcoming')) out.status = 'completed';
      return out;
    }) : [];
    const byId = new Map();
    const byDateTokens = new Map();

    list.forEach(tr => {
      if (!tr || !tr.date) return;
      if (tr.id) byId.set(String(tr.id), tr);
      const locId = tr.location_id || '';
      const l = (locations || {})[locId] || {};
      const tokens = [locId, tr.location, tr.venue, tr.title, l.ja, l.it, l.en]
        .map(val => normKey(typeof val === 'object' ? (val.ja || val.it || val.en) : val))
        .filter(k => k.length >= 2);
      const arr = byDateTokens.get(tr.date) || [];
      arr.push({ training: tr, tokens });
      byDateTokens.set(tr.date, arr);
    });

    (appEvents || [])
      .filter(ev => ev && ev.type === 'training' && ev.date)
      .forEach(ev => {
        const cancelled = isCancelledHubEvent(ev);
        const l18 = ev.locationI18n || {};
        const candidates = [ev.location, ev.title, l18.ja, l18.it, l18.en]
          .map(normKey)
          .filter(k => k.length >= 2);

        let existing = (ev.externalId && byId.get(String(ev.externalId))) || byId.get(String(ev.id)) || null;
        if (!existing) {
          const sameDay = byDateTokens.get(ev.date) || [];
          const hit = sameDay.find(entry =>
            candidates.some(c => entry.tokens.some(tk => c === tk || c.includes(tk) || tk.includes(c)))
          );
          if (hit) existing = hit.training;
        }

        if (cancelled) {
          if (existing) existing._cancelled = true;
          return;
        }
        if (existing) {
          if (!existing.meet_time && ev.meetTime) {
            existing.meet_time = ev.meetTime;
            existing.meetTime = ev.meetTime;
          }
          if (!existing.time && ev.time) existing.time = ev.time;
          if (!existing.url && !existing.mapUrl && ev.mapUrl) {
            existing.url = ev.mapUrl;
            existing.mapUrl = ev.mapUrl;
          }
          if (ev.hubUrl) existing.hubUrl = ev.hubUrl;
          return;
        }

        const locId = resolveLocationId(ev, locations);
        const venueObj = (ev.location || l18.ja || l18.it || l18.en)
          ? {
              ja: l18.ja || ev.location || '',
              it: l18.it || ev.location || '',
              en: l18.en || ev.location || ''
            }
          : '';

        list.push({
          id: `hub-${ev.id}`,
          date: ev.date,
          time: ev.time || '',
          meet_time: ev.meetTime || '',
          meetTime: ev.meetTime || '',
          title: ev.title || '',
          titleI18n: ev.titleI18n || {},
          location_id: locId || '',
          venue: venueObj,
          location: ev.location || '',
          locationI18n: l18,
          url: ev.mapUrl || '',
          mapUrl: ev.mapUrl || '',
          note: ev.notes || '',
          notes: ev.notes || '',
          trial_open: true,
          status: ev.date < today ? 'completed' : 'upcoming',
          source: 'hub',
          hubUrl: ev.hubUrl || ''
        });
      });

    return list.filter(tr => !tr._cancelled && tr.status !== 'cancelled')
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  }

  let playersPromise = null;
  let statsPromise = null;
  let mergedMatchesPromise = null;
  let mergedTrainingsPromise = null;

  /* Merge deterministico dei campi app su una rosa gia' scelta (app o
     fallback storico): eta' da /ages (o dal roster parziale), e solo
     riempimento dei vuoti per posizione/provenienza/foto. Le righe si
     agganciano per id app, per id storico del fallback, o per
     nome/numero univoco. Non cancella mai un valore gia' presente:
     l'eta' non sparisce se una delle due risposte app e' incompleta. */
  function mergeAppPlayerExtras(list, rows, fallback, authoritative, fillProvenance) {
    const fbList = (Array.isArray(fallback) ? fallback : []).filter(x => x && x.id != null);
    const fbById = new Map(fbList.map(x => [String(x.id), x]));
    const byAnyId = new Map();
    list.forEach(player => {
      byAnyId.set(String(player.id), player);
      const fb = fallbackPlayerFor(player, fbList, fbById);
      if (fb && !byAnyId.has(String(fb.id))) byAnyId.set(String(fb.id), player);
    });
    (Array.isArray(rows) ? rows : []).forEach(row => {
      if (!isObj(row)) return;
      const rawId = asText(first(row, ['id', 'player_id', 'playerId', 'slug', 'external_id', 'externalId']));
      let target = rawId ? byAnyId.get(rawId) : null;
      if (!target) {
        const fb = fallbackPlayerFor(row, fbList, fbById);
        if (fb) target = byAnyId.get(String(fb.id));
      }
      if (!target) return;
      const age = asNumber(row.age);
      if (age != null && age >= 0 && age < 120) target.age = Math.floor(age);
      const position = asText(first(row, ['position', 'positions'])).toUpperCase();
      if (position && (!target.position || target._positionFromFallback)) {
        target.position = position;
        target.role = normalizeRole(row, target);
        delete target._positionFromFallback;
      }
      const photo = asText(first(row, ['photo', 'photo_url', 'photoUrl', 'avatar_url', 'avatarUrl']));
      if (photo && !target.photo) target.photo = photo;
      /* Provenienza: con authoritative (roster parziale su rosa storica)
         un null app e' opt-out e cancella lo storico; altrimenti si
         riempie solo il vuoto, mai si sovrascrive/cancella. */
      if (has(row, 'hometown') || has(row, 'originPlace') || has(row, 'origin_place')) {
        const hometown = asText(first(row, ['hometown', 'originPlace', 'origin_place']));
        if (authoritative || (fillProvenance && hometown && !target.hometown)) target.hometown = hometown;
      }
      if (has(row, 'hometown_i18n') || has(row, 'originPlaceI18n') || has(row, 'origin_place_i18n')) {
        const i18n = cleanI18n(first(row, ['hometown_i18n', 'originPlaceI18n', 'origin_place_i18n']));
        if (authoritative || (fillProvenance && i18n && !target.hometown_i18n)) target.hometown_i18n = i18n;
      }
    });
    return list;
  }

  function loadPlayers() {
    if (!playersPromise) {
      /* Roster, /ages e players.json partono insieme e il risultato si
         consegna una volta sola, gia' fuso: prima /ages si leggeva solo
         se il roster falliva, quindi con roster valido ma senza eta'
         le schede perdevano l'eta' a seconda di timeout/cache. */
      playersPromise = Promise.all([fetchApi('roster'), fetchApi('ages'), fetchRaw('players')])
        .then(([payload, agesPayload, fallback]) => {
          const roster = normalizeRoster(payload, fallback);
          sources.players = roster ? 'app' : 'fallback';
          const list = roster ||
            (Array.isArray(fallback) ? fallback.map(x => normalizePlayer(x, x)).filter(Boolean) : []);
          if (!roster) {
            /* Rosa storica: eta'/foto/provenienza dai record roster
               presenti (opt-out rispettato), poi /ages riempie i vuoti. */
            mergeAppPlayerExtras(list, extractArray(payload, ['players', 'roster', 'members']) || [], fallback, true, true);
          }
          /* Col roster valido la provenienza e' gia' decisa dall'app
             (null = opt-out): /ages porta eta'/posizione, non la riapre.
             Col fallback storico invece riempie anche la provenienza. */
          mergeAppPlayerExtras(list, extractArray(agesPayload, ['players', 'ages']) || [], fallback, false, !roster);
          return list;
        });
    }
    return playersPromise;
  }

  /* Posizioni giocate dalle formazioni reali (app + matches.json già
     uniti in loadMatches): titolari per slot e subentrati con
     position_played. Arricchisce solo righe statistiche esistenti:
     prova/ex restano voce unica trial_group nelle classifiche. */
  function enrichPositionsPlayed(stats, matches, fallbackPlayers) {
    if (!isObj(stats) || !isObj(stats.players) || !Array.isArray(matches)) return stats;
    const normName = v => String(v || '').replace(/[\s\u3000]+/g, '').toLowerCase();
    const idByName = new Map();
    const remember = (id, row) => {
      if (!id || !isObj(row)) return;
      [row.display_name, row.displayName, typeof row.name === 'string' ? row.name : '',
        row.name_kanji, row.name_kana, row.name_romaji].forEach(n => {
        const k = normName(n); if (k && !idByName.has(k)) idByName.set(k, String(id));
      });
    };
    (Array.isArray(fallbackPlayers) ? fallbackPlayers : []).forEach(row => remember(row && row.id, row));
    Object.entries(stats.players).forEach(([id, row]) => remember(id, row));
    const aggregate = {};
    const bump = (name, position) => {
      const id = idByName.get(normName(name));
      const pos = asText(position).toUpperCase();
      if (!id || !pos || !stats.players[id]) return;
      aggregate[id] = aggregate[id] || {};
      aggregate[id][pos] = (aggregate[id][pos] || 0) + 1;
    };
    matches.forEach(m => {
      if (!isObj(m) || m.status === 'cancelled') return;
      const seenInMatch = new Set();
      const bumpOnce = (name, position) => {
        const key = normName(name) + '|' + asText(position).toUpperCase();
        if (!name || !position || seenInMatch.has(key)) return;
        seenInMatch.add(key); bump(name, position);
      };
      Object.entries(isObj(m.starters_positions) ? m.starters_positions : {})
        .forEach(([position, name]) => bumpOnce(personName(name), position));
      (Array.isArray(m.bench_details) ? m.bench_details : [])
        .filter(b => b && b.subbed_in && b.position_played)
        .forEach(b => bumpOnce(personName(b.player || b), b.position_played));
      (Array.isArray(m.players) ? m.players : [])
        .filter(pl => pl && pl.appeared && (pl.positionPlayed || pl.position_played))
        .forEach(pl => bumpOnce(personName(pl), pl.positionPlayed || pl.position_played));
    });
    Object.entries(aggregate).forEach(([id, positions]) => {
      const row = stats.players[id];
      const current = isObj(row.positions_played) ? row.positions_played
        : isObj(row.positionsPlayed) ? row.positionsPlayed : {};
      const merged = { ...current };
      Object.entries(positions).forEach(([pos, count]) => {
        merged[pos] = Math.max(Number(count) || 0, Number(merged[pos]) || 0);
      });
      row.positions_played = merged;
    });
    return stats;
  }

  function loadStats() {
    if (!statsPromise) {
      statsPromise = Promise.all([
        fetchApi('stats'), fetchRaw('stats'), fetchRaw('players'),
        loadMatches().catch(() => [])
      ]).then(([payload, fallback, fallbackPlayers, matches]) => {
        const stats = normalizeStats(payload, fallback);
        sources.stats = stats ? 'app' : 'fallback';
        return enrichPositionsPlayed(
          stats || (isObj(fallback) ? fallback : {}), matches, fallbackPlayers);
      });
    }
    return statsPromise;
  }

  function loadMatches() {
    if (!mergedMatchesPromise) {
      mergedMatchesPromise = Promise.all([
        fetchApi('matches'),
        fetchRaw('matches'),
        fetchHubAppEvents(),
        fetchRaw('opponents'),
        fetchRaw('locations')
      ]).then(([payload, fallback, appEvs, opp, loc]) => {
        const appMatches = normalizeMatches(payload, fallback);
        sources.matches = appMatches ? 'app' : 'fallback';
        return buildMergedMatches(appMatches || fallback, appEvs, opp, loc);
      });
    }
    return mergedMatchesPromise;
  }

  function loadTrainings() {
    if (!mergedTrainingsPromise) {
      mergedTrainingsPromise = Promise.all([
        fetchRaw('trainings'),
        fetchHubAppEvents(),
        fetchRaw('locations')
      ]).then(([tr, appEvs, loc]) => buildMergedTrainings(tr, appEvs, loc));
    }
    return mergedTrainingsPromise;
  }

  function load(names) {
    const out = {};
    return Promise.all(names.map(n => {
      const promise = n === 'players' ? loadPlayers()
        : n === 'stats' ? loadStats()
        : n === 'matches' ? loadMatches()
        : n === 'trainings' ? loadTrainings()
        : fetchRaw(n);
      return promise.then(v => { out[n] = v; });
    })).then(() => out);
  }

  const normCat = c => (c === 'official' ? 'league' : (CAT[c] ? c : 'friendly'));
  const catBadge = (c, lang) => { const k = CAT[normCat(c)]; return { cls: k.cls, label: k[lang] || k.ja }; };

  function fmtDate(date, lang, opt) {
    if (!date) return '';
    const d = new Date(String(date).trim().replace(/\./g, '-').slice(0, 10) + 'T12:00:00+09:00');
    if (isNaN(d)) return date;
    return new Intl.DateTimeFormat(LOCALE[lang] || 'ja-JP', Object.assign({ timeZone: 'Asia/Tokyo', year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }, opt || {})).format(d);
  }
  const ts = (date, time) => new Date(date + 'T' + (time || '00:00') + ':00+09:00').getTime();

  function hue(str) { let h = 0; for (let i = 0; i < str.length; i++) h = str.charCodeAt(i) + ((h << 5) - h); return Math.abs(h) % 360; }
  function hsl2hex(h, s, l) {
    s /= 100; l /= 100; const a = s * Math.min(l, 1 - l);
    const f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1))).toString(16).padStart(2, '0'); };
    return f(0) + f(8) + f(4);
  }
  function avatarUrl(id, name) {
    return 'https://ui-avatars.com/api/?name=' + encodeURIComponent(name || id || '?') + '&background=' + hsl2hex(hue(String(id || name || 'x').toLowerCase()), 70, 40) + '&color=ffffff&bold=true&size=128&rounded=true';
  }
  function oppInfo(m, lang, opponents) {
    const oppId = (m && (m.opponent_id || m.opponent)) || '';
    const o = (opponents || {})[oppId];
    const names = (o && o.name) || (m && m.opponent_i18n) || {};
    const name = names[lang] || names.ja || (m && m.opponent_name) || oppId || 'Opponent';
    const latin = names.en || names.it || (String(name).replace(/[^\x00-\x7F]/g, '').trim()) || name;
    const avatar = avatarUrl(oppId, latin);
    const appLogo = m && (m.opponent_logo_url || m.opponentLogoUrl);
    return { name, logo: appLogo || (o && o.logo) || avatar, avatar };
  }
  const logoImg = (src, alt, fallback) => `<img src="${YC.escapeHtml(src)}" alt="${YC.escapeHtml(alt)}" loading="lazy" onerror="this.onerror=null;this.src='${fallback || ''}'">`;

  function locInfo(id, fallback, lang, locations, fallbackUrl) {
    const fbName = fallback && typeof fallback === 'object'
      ? (fallback[lang] || fallback.ja || fallback.it || fallback.en || '')
      : (fallback || '');
    const l = (locations || {})[id];
    if (!l) {
      const n = fbName || id || '-';
      const u = (fallbackUrl && /^https?:\/\//i.test(fallbackUrl))
        ? fallbackUrl
        : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(n);
      return { name: n, url: u, surface: '' };
    }
    const name = l[lang] || l.ja || fbName || id;
    const s = l.surface || {};
    return {
      name,
      url: l.maps || l.url || fallbackUrl || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(name),
      surface: typeof s === 'object' ? (s[lang] || s.ja || '') : s
    };
  }

  function scoreParts(m) {
    if (!m) return { ours: null, theirs: null, text: '-', left: '-' };
    if (m.sub_matches && m.sub_matches.length > 0) {
      let ours = 0, theirs = 0, hasScore = false;
      m.sub_matches.forEach(sub => {
        const mt = String(sub.score || '').match(/^\s*(\d+)\s*-\s*(\d+)\s*$/);
        if (mt) {
          hasScore = true;
          const s1 = +mt[1], s2 = +mt[2];
          const isHomeUs = sub.home === 'us' || sub.isHome === true || sub.home_team === 'us';
          if (isHomeUs) { ours += s1; theirs += s2; }
          else { ours += s2; theirs += s1; }
        }
      });
      if (!hasScore && m.score) {
        const mt = String(m.score || '').match(/^\s*(\d+)\s*-\s*(\d+)\s*$/);
        if (mt) {
          const o = +mt[1], th = +mt[2], home = m.isHome !== false;
          return { ours: o, theirs: th, text: o + ' - ' + th, left: home ? o + ' - ' + th : th + ' - ' + o };
        }
      }
      if (!hasScore) return { ours: null, theirs: null, text: m.score || '-', left: m.score || '-' };
      const home = m.isHome !== false;
      return { ours, theirs, text: ours + ' - ' + theirs, left: home ? ours + ' - ' + theirs : theirs + ' - ' + ours };
    }
    const mt = String(m.score || '').match(/^\s*(\d+)\s*-\s*(\d+)\s*$/);
    if (!mt) return { ours: null, theirs: null, text: m.score || '-', left: m.score || '-' };
    const o = +mt[1], th = +mt[2], home = m.isHome !== false;
    return { ours: o, theirs: th, text: o + ' - ' + th, left: home ? o + ' - ' + th : th + ' - ' + o };
  }
  const result = m => { const s = scoreParts(m); return s.ours == null ? null : (s.ours > s.theirs ? 'W' : s.ours === s.theirs ? 'D' : 'L'); };

  function findPlayer(players, q) {
    if (!q || q === 'なし' || q === 'Nessuno' || !players || !players.length) return null;
    const t = YC.cleanStr(q); if (!t) return null;
    const keys = p => [p.display_name, p.displayName, typeof p.name === 'string' ? p.name : '',
      p.name_kanji, p.name_kana, p.name_romaji, p.id].map(YC.cleanStr);
    let f = players.find(p => keys(p).some(k => k && k === t));
    if (f || t.length < 2) return f || null;
    return players.find(p => keys(p).some(k => k && (k.includes(t) || t.includes(k)))) || null;
  }
  function playerName(p, lang) {
    if (!p) return '';
    const display = p.display_name || p.displayName || (typeof p.name === 'string' ? p.name : '');
    if (lang === 'ja') return (p.name_kanji && JA_CHARS.test(p.name_kanji)) ? p.name_kanji : (p.name_kana || p.name_kanji || p.name_romaji || display);
    return p.name_romaji || p.name_kanji || p.name_kana || display;
  }

  function translatePlayerText(text, lang, players) {
    if (!text || typeof text !== 'string' || text === 'なし' || text === 'Nessuno') return '';
    return text.split(/[,、]/).map(item => {
      let s = item.trim(); if (!s) return '';
      let suffix = '';
      const mult = s.match(/^(.*?)\s*([xX*]\s*\d+)$/); if (mult) { s = mult[1].trim(); suffix = ' ' + mult[2].replace(/\s/g, ''); }
      const min = s.match(/^(.*?)\s*[(（]([^)）]+)[)）]$/);
      if (min) { const p = findPlayer(players, min[1]); const nm = p ? playerName(p, lang) : min[1]; return nm + ' (' + min[2] + ')' + suffix; }
      const p = findPlayer(players, s);
      return (p ? playerName(p, lang) : s) + suffix;
    }).filter(Boolean).join(', ');
  }

  function parsePlayerTextCounts(text) {
    const result = [];
    if (!text || typeof text !== 'string' || text === 'なし' || text === 'Nessuno') return result;
    text.split(/[,、]/).forEach(item => {
      let s = item.trim();
      if (!s) return;
      let count = 1;
      const mult = s.match(/^(.*?)\s*([xX*]\s*(\d+))$/);
      if (mult) {
        s = mult[1].trim();
        count = parseInt(mult[3], 10) || 1;
      }
      const min = s.match(/^(.*?)\s*[(（]([^)）]+)[)）]$/);
      if (min) s = min[1].trim();
      if (s) result.push({ name: s, count });
    });
    return result;
  }

  function parseGoalkeepers(text, defaultConceded) {
    const result = [];
    if (!text || typeof text !== 'string' || text === 'なし' || text === 'Nessuno') return result;
    const defGa = typeof defaultConceded === 'number' ? defaultConceded : 0;
    text.split(/[,、]/).forEach(item => {
      const s = item.trim();
      if (!s) return;
      const parsed = s.match(/^([^(（]+)(?:[(（](\d+)[)）])?/);
      if (parsed) {
        const name = parsed[1].trim();
        const conceded = parsed[2] !== undefined ? parseInt(parsed[2], 10) : defGa;
        result.push({ name, conceded, cleanSheet: conceded === 0 });
      }
    });
    return result;
  }

  function getMatchEvents(m) {
    const scorers = [];
    const assists = [];
    const yellows = [];
    const reds = [];
    const goalkeepers = [];
    const mvps = [];

    if (m.sub_matches && m.sub_matches.length > 0) {
      m.sub_matches.forEach(sub => {
        if (sub.scorers) scorers.push(...parsePlayerTextCounts(sub.scorers));
        if (sub.assists) assists.push(...parsePlayerTextCounts(sub.assists));
        if (sub.yellow_cards) yellows.push(...parsePlayerTextCounts(sub.yellow_cards));
        if (sub.red_cards) reds.push(...parsePlayerTextCounts(sub.red_cards));

        const isHomeUs = sub.home === 'us' || sub.isHome === true || sub.home_team === 'us';
        const mt = String(sub.score || '').match(/^\s*(\d+)\s*-\s*(\d+)\s*$/);
        const subTheirs = mt ? (isHomeUs ? +mt[2] : +mt[1]) : 0;

        const gkStr = sub.goalkeeper || sub.goalkeepers;
        if (gkStr) {
          goalkeepers.push(...parseGoalkeepers(gkStr, subTheirs));
        }
      });
      if (m.mvp) mvps.push(...parsePlayerTextCounts(m.mvp));
      if (m.yellow_cards && yellows.length === 0) yellows.push(...parsePlayerTextCounts(m.yellow_cards));
      if (m.red_cards && reds.length === 0) reds.push(...parsePlayerTextCounts(m.red_cards));
    } else {
      const sc = scoreParts(m);
      const mainTheirs = sc.theirs || 0;

      if (m.scorers) scorers.push(...parsePlayerTextCounts(m.scorers));
      if (m.assists) assists.push(...parsePlayerTextCounts(m.assists));
      if (m.yellow_cards) yellows.push(...parsePlayerTextCounts(m.yellow_cards));
      if (m.red_cards) reds.push(...parsePlayerTextCounts(m.red_cards));
      if (m.mvp) mvps.push(...parsePlayerTextCounts(m.mvp));
      if (m.goalkeepers) goalkeepers.push(...parseGoalkeepers(m.goalkeepers, mainTheirs));
    }

    return { scorers, assists, yellows, reds, goalkeepers, mvps };
  }

  function computeStats(matches, players) {
    const team = { total: 0, wins: 0, draws: 0, losses: 0, gf: 0, ga: 0 };
    const playerStats = {};

    const initPlayer = (name) => {
      if (!playerStats[name]) {
        playerStats[name] = {
          name,
          appearances: 0,
          starts: 0,
          subsIn: 0,
          goals: 0,
          assists: 0,
          gkMatches: 0,
          gkGoalsConceded: 0,
          cleanSheets: 0,
          mvp: 0,
          yellows: 0,
          reds: 0
        };
      }
      return playerStats[name];
    };

    (matches || []).forEach(m => {
      if (!m || m.status === 'upcoming') return;

      const sc = scoreParts(m);
      if (sc.ours !== null) {
        team.total += 1;
        team.gf += sc.ours;
        team.ga += sc.theirs;
        const res = result(m);
        if (res === 'W') team.wins += 1;
        else if (res === 'D') team.draws += 1;
        else if (res === 'L') team.losses += 1;
      }

      const lineup = m.lineup || [];
      const starters = m.starters || (m.starters_positions ? Object.values(m.starters_positions) : []);
      const subsIn = m.substitutes_in || [];

      const participants = new Set([...lineup, ...starters, ...subsIn]);
      participants.forEach(pName => {
        if (!pName) return;
        const st = initPlayer(pName);
        st.appearances += 1;
        if (starters.includes(pName)) st.starts += 1;
        else if (subsIn.includes(pName)) st.subsIn += 1;
      });

      const events = getMatchEvents(m);

      events.scorers.forEach(scItem => {
        const st = initPlayer(scItem.name);
        st.goals += scItem.count;
      });

      events.assists.forEach(asItem => {
        const st = initPlayer(asItem.name);
        st.assists += asItem.count;
      });

      events.yellows.forEach(yItem => {
        const st = initPlayer(yItem.name);
        st.yellows += (yItem.count || 1);
      });

      events.reds.forEach(rItem => {
        const st = initPlayer(rItem.name);
        st.reds += (rItem.count || 1);
      });

      const gksInMatch = new Set();
      events.goalkeepers.forEach(gk => {
        const st = initPlayer(gk.name);
        st.gkGoalsConceded += gk.conceded;
        if (gk.cleanSheet) st.cleanSheets += 1;
        gksInMatch.add(gk.name);
      });
      gksInMatch.forEach(gkName => {
        const st = initPlayer(gkName);
        st.gkMatches += 1;
      });

      events.mvps.forEach(item => {
        const st = initPlayer(item.name);
        st.mvp += item.count;
      });
    });

    return { team, players: playerStats };
  }

  function age(birth) {
    if (!birth) return null; const b = new Date(birth); if (isNaN(b)) return null;
    const n = new Date(Date.now() + 9 * 3600e3); let a = n.getUTCFullYear() - b.getUTCFullYear();
    if (n.getUTCMonth() < b.getUTCMonth() || (n.getUTCMonth() === b.getUTCMonth() && n.getUTCDate() < b.getUTCDate())) a--; return a;
  }

  function parseRange(t) { const m = String(t || '').match(/(\d{1,2}:\d{2})\s*[-–~]\s*(\d{1,2}:\d{2})/); return m ? { start: m[1].padStart(5, '0'), end: m[2].padStart(5, '0') } : { start: (String(t || '').match(/\d{1,2}:\d{2}/) || [''])[0], end: '' }; }
  function upcomingTrainings(list) {
    const today = YC.todayJST();
    return (list || []).filter(x => x && x.date && x.date >= today && (x.status || 'upcoming') === 'upcoming')
      .map(x => Object.assign({}, x, parseRange(x.time))).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  }

  window.YC.data = {
    load,
    sources: () => ({ ...sources }),
    endpoints: { ...API },
    competitionList,
    competitionLabel,
    normalizeStandings,
    normalizeRoster,
    normalizeStats,
    normalizeMatches,
    normalizeMatch,
    normCat,
    catBadge,
    fmtDate,
    ts,
    avatarUrl,
    oppInfo,
    logoImg,
    locInfo,
    scoreParts,
    result,
    findPlayer,
    playerName,
    translatePlayerText,
    parsePlayerTextCounts,
    parseGoalkeepers,
    getMatchEvents,
    computeStats,
    age,
    parseRange,
    upcomingTrainings
  };
})();