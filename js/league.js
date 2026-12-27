/* js/league.js — pagine lega 2027 (神奈川県リーグ3部 / 横浜市リーグ3部).
   Dati live da YC Hub tramite js/data.js; se l'app non è pronta o non ha ancora
   pubblicato calendario/classifica, mostra uno stato vuoto onesto. Nessun dato
   campione viene inventato nel fallback. */
(function () {
  'use strict';
  const root = document.querySelector('[data-league-competition]');
  if (!root || !window.YC || !YC.data) return;
  const competitionId = root.dataset.leagueCompetition;
  const season = root.dataset.leagueSeason || '2027';
  const esc = YC.escapeHtml;
  let D = null, ready = false;

  YC.register({
    ja: {
      'league.intro': '2027シーズン、Yokohama Calcioは神奈川県リーグ3部と横浜市リーグ3部の2つのリーグに参戦し、横浜市民大会にも出場します。',
      'league.summary': 'チーム成績', 'league.standings': '順位表', 'league.fixtures': '試合日程', 'league.results': '試合結果',
      'league.scorers': '得点ランキング', 'league.assists': 'アシストランキング', 'league.apps': '出場数ランキング',
      'league.pending_standings': '順位表はまだ公開されていません。公式データが届き次第、ここに表示します。',
      'league.pending_fixtures': 'このリーグの試合日程はまだ公開されていません。',
      'league.pending_results': 'このリーグの試合結果はまだありません。',
      'league.pending_stats': 'このリーグの個人スタッツはまだありません。',
      'league.played': '試合', 'league.wdl': '勝-分-負', 'league.goals': '得点-失点', 'league.points': '勝点',
      'league.pos': '順位', 'league.team': 'チーム', 'league.w': '勝', 'league.d': '分', 'league.l': '負', 'league.gd': '得失差',
      'league.all_matches': 'このリーグの全試合', 'league.all_stats': '大会別スタッツ', 'league.other': 'もう一方のリーグ',
      'league.cup': '横浜市民大会の試合'
    },
    it: {
      'league.intro': 'Nella stagione 2027 Yokohama Calcio gioca in due leghe, 神奈川県リーグ3部 e 横浜市リーグ3部, oltre al torneo 横浜市民大会.',
      'league.summary': 'Rendimento squadra', 'league.standings': 'Classifica', 'league.fixtures': 'Calendario', 'league.results': 'Risultati',
      'league.scorers': 'Marcatori', 'league.assists': 'Assist', 'league.apps': 'Presenze',
      'league.pending_standings': 'Classifica non ancora disponibile: apparirà qui quando arriveranno i dati ufficiali.',
      'league.pending_fixtures': 'Il calendario di questa lega non è ancora stato pubblicato.',
      'league.pending_results': 'Non ci sono ancora risultati in questa lega.',
      'league.pending_stats': 'Non ci sono ancora statistiche personali in questa lega.',
      'league.played': 'Partite', 'league.wdl': 'V-N-P', 'league.goals': 'Gol fatti-subiti', 'league.points': 'Punti',
      'league.pos': 'Pos', 'league.team': 'Squadra', 'league.w': 'V', 'league.d': 'N', 'league.l': 'P', 'league.gd': 'DR',
      'league.all_matches': 'Tutte le partite di questa lega', 'league.all_stats': 'Statistiche per competizione', 'league.other': 'L’altra lega',
      'league.cup': 'Partite 横浜市民大会'
    },
    en: {
      'league.intro': 'In the 2027 season Yokohama Calcio plays in two leagues, 神奈川県リーグ3部 and 横浜市リーグ3部, plus the 横浜市民大会 tournament.',
      'league.summary': 'Team record', 'league.standings': 'Standings', 'league.fixtures': 'Fixtures', 'league.results': 'Results',
      'league.scorers': 'Top scorers', 'league.assists': 'Top assists', 'league.apps': 'Appearances',
      'league.pending_standings': 'Standings are not available yet; they will appear here when official data arrives.',
      'league.pending_fixtures': 'Fixtures for this league have not been published yet.',
      'league.pending_results': 'There are no results in this league yet.',
      'league.pending_stats': 'There are no player statistics in this league yet.',
      'league.played': 'Played', 'league.wdl': 'W-D-L', 'league.goals': 'Goals for-against', 'league.points': 'Points',
      'league.pos': 'Pos', 'league.team': 'Team', 'league.w': 'W', 'league.d': 'D', 'league.l': 'L', 'league.gd': 'GD',
      'league.all_matches': 'All matches in this league', 'league.all_stats': 'Stats by competition', 'league.other': 'The other league',
      'league.cup': '横浜市民大会 matches'
    }
  });

  const t = k => YC.t(k);
  const leagueMatches = () => (D.matches || [])
    .filter(m => m.competition_id === competitionId && String(m.date || '').slice(0, 4) === season)
    .sort((a, b) => String(a.date + (a.time || '')).localeCompare(String(b.date + (b.time || ''))));

  function summaryHtml(matches) {
    const past = matches.filter(m => m.status === 'past');
    let w = 0, d = 0, l = 0, gf = 0, ga = 0, played = 0;
    past.forEach(m => {
      const s = YC.data.scoreParts(m);
      if (s.ours == null) return;
      played++; gf += s.ours; ga += s.theirs;
      if (s.ours > s.theirs) w++; else if (s.ours === s.theirs) d++; else l++;
    });
    const kpi = (v, key) => `<div class="kpi"><b>${esc(v)}</b><span>${esc(t(key))}</span></div>`;
    return kpi(played, 'league.played') + kpi(`${w}-${d}-${l}`, 'league.wdl') +
      kpi(`${gf}-${ga}`, 'league.goals') + kpi(w * 3 + d, 'league.points');
  }

  function standingsHtml() {
    const api = YC.data.normalizeStandings(D.stats && D.stats.standings);
    const fallback = YC.data.normalizeStandings(D.standings);
    const entry = api.find(e => e.season === season && e.competition_id === competitionId) ||
      fallback.find(e => e.season === season && e.competition_id === competitionId);
    if (!entry || !entry.teams.length) return `<p class="empty">${esc(t('league.pending_standings'))}</p>`;
    return `<div class="stats-table-wrapper"><table class="stats-table"><thead><tr>
      <th>${esc(t('league.pos'))}</th><th class="left">${esc(t('league.team'))}</th><th>${esc(t('league.played'))}</th>
      <th>${esc(t('league.w'))}</th><th>${esc(t('league.d'))}</th><th>${esc(t('league.l'))}</th>
      <th>GF</th><th>GA</th><th>${esc(t('league.gd'))}</th><th>${esc(t('league.points'))}</th></tr></thead><tbody>` +
      entry.teams.map((x, i) => `<tr class="${/yokohama\s*calcio|ヨコハマ・?カルチョ/i.test(x.team) ? 'hl' : ''}">
        <td><b>${i + 1}</b></td><td class="left">${esc(x.team)}</td><td>${x.played}</td><td>${x.wins}</td>
        <td>${x.draws}</td><td>${x.losses}</td><td>${x.gf}</td><td>${x.ga}</td>
        <td>${x.gd > 0 ? '+' + x.gd : x.gd}</td><td><b>${x.pts}</b></td></tr>`).join('') +
      '</tbody></table></div>';
  }

  function matchListHtml(matches, emptyKey) {
    if (!matches.length) return `<p class="empty">${esc(t(emptyKey))}</p>`;
    return '<ul class="league-match-list">' + matches.map(m => {
      const opp = YC.data.oppInfo(m, YC.lang(), D.opponents).name;
      const score = YC.data.scoreParts(m).text;
      const home = m.isHome !== false;
      const title = home ? `Yokohama Calcio ${score} ${opp}` : `${opp} ${score} Yokohama Calcio`;
      return `<li><time datetime="${esc(m.date)}">${esc(YC.data.fmtDate(m.date, YC.lang()))}${m.time ? ' ' + esc(m.time) : ''}</time>
        <a href="matches.html#${esc(m.id || '')}">${esc(title)}</a></li>`;
    }).join('') + '</ul>';
  }

  function rankingsFromMatches(matches) {
    const maps = { goals: new Map(), assists: new Map(), apps: new Map() };
    const add = (map, name, n) => {
      const p = YC.data.findPlayer(D.players, name);
      const key = p ? p.id : name;
      const row = map.get(key) || { p, raw: name, n: 0 };
      row.n += n || 1;
      map.set(key, row);
    };
    matches.filter(m => m.status === 'past').forEach(m => {
      const events = YC.data.getMatchEvents(m);
      events.scorers.forEach(e => add(maps.goals, e.name, e.count));
      events.assists.forEach(e => add(maps.assists, e.name, e.count));
      const participants = new Set([...(m.starters || []), ...(m.substitutes_in || []), ...(m.lineup || [])]);
      participants.forEach(name => add(maps.apps, name, 1));
    });
    return maps;
  }

  function rankingsFromApi() {
    const byComp = D.stats && D.stats.by_competition && D.stats.by_competition[competitionId];
    if (!byComp || !Object.keys(byComp.players || {}).length) return null;
    if (byComp.season && String(byComp.season) !== season) return null;
    const maps = { goals: new Map(), assists: new Map(), apps: new Map() };
    Object.entries(byComp.players).forEach(([id, st]) => {
      const p = (D.players || []).find(x => x.id === id) || null;
      const raw = p ? YC.data.playerName(p, YC.lang()) : (st.name_kanji || st.name_romaji || id);
      [['goals', st.goals], ['assists', st.assists], ['apps', st.caps]].forEach(([key, n]) => {
        if (Number(n) > 0) maps[key].set(id, { p, raw, n: Number(n) });
      });
    });
    return maps;
  }

  function rankingHtml(map) {
    const rows = [...map.values()].filter(r => r.n > 0).sort((a, b) => b.n - a.n).slice(0, 10);
    if (!rows.length) return `<p class="empty">${esc(t('league.pending_stats'))}</p>`;
    return '<ol class="league-ranking">' + rows.map(r =>
      `<li><span>${esc(r.p ? YC.data.playerName(r.p, YC.lang()) : r.raw)}</span><b>${r.n}</b></li>`).join('') + '</ol>';
  }

  function render() {
    if (!D) return;
    const matches = leagueMatches();
    const upcoming = matches.filter(m => m.status === 'upcoming');
    const past = matches.filter(m => m.status === 'past').slice().reverse();
    const rankings = rankingsFromApi() || rankingsFromMatches(matches);
    document.getElementById('leagueSummary').innerHTML = summaryHtml(matches);
    document.getElementById('leagueStandings').innerHTML = standingsHtml();
    document.getElementById('leagueFixtures').innerHTML = matchListHtml(upcoming, 'league.pending_fixtures');
    document.getElementById('leagueResults').innerHTML = matchListHtml(past, 'league.pending_results');
    document.getElementById('leagueScorers').innerHTML = rankingHtml(rankings.goals);
    document.getElementById('leagueAssists').innerHTML = rankingHtml(rankings.assists);
    document.getElementById('leagueApps').innerHTML = rankingHtml(rankings.apps);
  }

  YC.data.load(['matches', 'players', 'stats', 'opponents', 'competitions', 'standings'])
    .then(d => { D = d; ready = true; render(); })
    .catch(() => { D = { matches: [], players: [], stats: {}, opponents: {}, standings: {} }; ready = true; render(); });
  document.addEventListener('yc:langchange', () => ready && render());
})();
