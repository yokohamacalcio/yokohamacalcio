/* js/booking.js — calendario mensile degli allenamenti con selezione esplicita di 1–3 date (prove).
   Richiede common.js + data.js. Markup: <div id="bookingRoot"></div>
   Emette l'evento  yc:booking  con detail = { items:[training…], noDate:boolean } */
(function () {
  'use strict';
  const root = document.getElementById('bookingRoot');
  if (!root || !window.YC || !YC.data) return;
  const MAX = 3, esc = YC.escapeHtml, t = k => YC.t(k);
  const LOC = { ja: 'ja-JP', it: 'it-IT', en: 'en-US' };

  YC.register({
    ja: {
      'b.title': '練習日程カレンダー',
      'b.lead': 'カレンダーの日付をタップして詳細（時間・会場など）を確認し、詳細カード内のボタンから希望日を追加してください（最大3日まで）。',
      'b.prev': '前の月',
      'b.next': '次の月',
      'b.legend_av': '体験参加OK',
      'b.legend_sel': '選択済み',
      'b.legend_closed': 'チーム練習のみ',
      'b.select': 'この日程を希望日に追加',
      'b.selected': '希望日に選択済み（クリックで解除）',
      'b.limit_reached': '最大3日まで選択済みです',
      'b.limit_hint': '他の日程を選ぶ場合は、下の選択済みリストから1つ解除してください。',
      'b.nodate_hint': '「日程は後で相談したい」が選択されています。',
      'b.max': '選べるのは最大3日までです。',
      'b.counter': '選択中 {n} / 3',
      'b.none_sel': 'まだ日程が選ばれていません（日付をタップして詳細から追加できます）。',
      'b.no_sessions': '現在、公開中の練習日程はありません。お問い合わせフォームのメッセージ欄にご希望をご記入ください。',
      'b.meet': '集合',
      'b.trial_open': '体験参加OK',
      'b.team_only': 'チーム練習（体験不可）',
      'b.type_training': '練習',
      'b.no_date_ok': '都合の合う日がない／日程は後で相談したい',
      'b.remove': '削除',
      'b.pick_day': 'カレンダーの日付をタップすると、時間・会場などの詳細が表示されます。'
    },
    it: {
      'b.title': 'Calendario allenamenti',
      'b.lead': 'Clicca su una data nel calendario per visualizzare i dettagli (orario, campo, ritrovo), poi premi il pulsante nella scheda per aggiungerla alle tue scelte (max 3 date).',
      'b.prev': 'Mese precedente',
      'b.next': 'Mese successivo',
      'b.legend_av': 'Prova disponibile',
      'b.legend_sel': 'Selezionata',
      'b.legend_closed': 'Solo squadra',
      'b.select': 'Seleziona questa data',
      'b.selected': 'Data selezionata (clicca per rimuovere)',
      'b.limit_reached': 'Limite massimo di 3 date raggiunto',
      'b.limit_hint': 'Per scegliere questa data, rimuovine prima una da quelle selezionate qui sotto.',
      'b.nodate_hint': 'Hai selezionato "ne parliamo dopo": deselezionalo per scegliere una data.',
      'b.max': 'Puoi selezionare al massimo 3 date.',
      'b.counter': 'Selezionate {n} / 3',
      'b.none_sel': 'Nessuna data selezionata (clicca su un giorno e premi "Seleziona questa data").',
      'b.no_sessions': 'Al momento non ci sono allenamenti pubblicati. Indica le tue disponibilità nel messaggio del modulo.',
      'b.meet': 'Ritrovo',
      'b.trial_open': 'Prove aperte',
      'b.team_only': 'Solo squadra (no prove)',
      'b.type_training': 'Allenamento',
      'b.no_date_ok': 'Nessuna data va bene / ne parliamo dopo',
      'b.remove': 'Rimuovi',
      'b.pick_day': 'Clicca su una data nel calendario per visualizzare orario, campo e dettagli dell’allenamento.'
    },
    en: {
      'b.title': 'Training calendar',
      'b.lead': 'Click a date on the calendar to view session details (time, venue, meet-up), then use the button in the card to add it to your choices (up to 3 dates).',
      'b.prev': 'Previous month',
      'b.next': 'Next month',
      'b.legend_av': 'Trial open',
      'b.legend_sel': 'Selected',
      'b.legend_closed': 'Team only',
      'b.select': 'Select this date',
      'b.selected': 'Date selected (click to remove)',
      'b.limit_reached': 'Maximum of 3 dates selected',
      'b.limit_hint': 'Remove one of your selected dates below if you want to pick this date instead.',
      'b.nodate_hint': '"Let\'s talk later" is checked. Uncheck it to pick specific dates.',
      'b.max': 'You can select up to 3 dates.',
      'b.counter': 'Selected {n} / 3',
      'b.none_sel': 'No dates selected yet (tap a day and click "Select this date").',
      'b.no_sessions': 'No training sessions are published right now. Please tell us your availability in the form message.',
      'b.meet': 'Meet-up',
      'b.trial_open': 'Trials open',
      'b.team_only': 'Team session (no trials)',
      'b.type_training': 'Training',
      'b.no_date_ok': 'None of these dates work / let\'s talk later',
      'b.remove': 'Remove',
      'b.pick_day': 'Click a date on the calendar to view time, venue, and training details.'
    }
  });

  let sessions = [], locs = {}, sel = new Set(), month = '', focus = '', noDate = false, msg = '';
  const byId = id => sessions.find(s => s.id === id);
  const selectable = s => Boolean(s) && s.trial_open !== false;
  const pad = n => String(n).padStart(2, '0');
  const thisMonth = () => YC.todayJST().slice(0, 7);
  const shift = (ym, d) => {
    const [y, m] = ym.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1 + d, 1));
    return dt.getUTCFullYear() + '-' + pad(dt.getUTCMonth() + 1);
  };

  function pickI18n(val, lang) {
    if (!val) return '';
    if (typeof val === 'string') return val;
    if (typeof val === 'object') return val[lang] || val.ja || val.it || val.en || '';
    return '';
  }

  function describe(s, lang) {
    const l = locs[s.location_id] || {};
    const rawVenue = pickI18n(s.venue, lang);
    const i18nLoc = pickI18n(s.locationI18n, lang);
    const locObjName = l[lang] || l.ja || l.it || l.en || '';
    const venue = rawVenue || i18nLoc || s.location || locObjName || s.location_id || '';
    const surf = s.surface || pickI18n(l.surface, lang);
    const rawUrl = s.url || s.mapUrl || l.maps || l.url || '';
    const url = /^https?:\/\//i.test(rawUrl)
      ? rawUrl
      : (venue ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(venue) : '');
    const title = pickI18n(s.titleI18n, lang) || (typeof s.title === 'string' ? s.title : '');

    return {
      date: s.date,
      time: s.start ? (s.end ? s.start + ' - ' + s.end : s.start) : (s.time || ''),
      venue,
      meet: s.meet_time || s.meetTime || '',
      surface: surf,
      url,
      title
    };
  }

  const items = () => [...sel].map(byId).filter(Boolean).sort((a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || '')));
  function emit() { document.dispatchEvent(new CustomEvent('yc:booking', { detail: { items: items(), noDate } })); }

  function toggle(id) {
    const s = byId(id);
    if (!s || !selectable(s) || noDate) return;
    if (sel.has(id)) {
      sel.delete(id);
      msg = '';
    } else if (sel.size >= MAX) {
      msg = t('b.max');
    } else {
      sel.add(id);
      msg = '';
    }
    render();
    emit();
  }

  function sessionCard(s) {
    const lang = YC.lang();
    const d = describe(s, lang);
    const on = sel.has(s.id);
    const ok = selectable(s);
    const limitReached = !on && sel.size >= MAX;
    const btnDisabled = noDate || limitReached;

    const note = pickI18n(s.note, lang) || (typeof s.notes === 'string' ? s.notes : '');
    const venueHtml = d.venue
      ? (d.url ? `<a href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">${esc(d.venue)} <i class="fas fa-external-link-alt"></i></a>` : esc(d.venue))
      : '';

    const typeBadge = `<span class="bk-tag tr"><i class="fas fa-running"></i> ${esc(t('b.type_training'))}</span>`;
    const statusBadge = ok
      ? `<span class="bk-tag ok"><i class="fas fa-check"></i> ${esc(t('b.trial_open'))}</span>`
      : `<span class="bk-tag no">${esc(t('b.team_only'))}</span>`;

    let actionHtml = '';
    if (ok) {
      const btnLabel = on
        ? t('b.selected')
        : (limitReached ? t('b.limit_reached') : t('b.select'));
      const btnIcon = on
        ? 'fa-check-circle'
        : (limitReached ? 'fa-ban' : 'fa-plus-circle');
      const hintText = noDate
        ? t('b.nodate_hint')
        : (limitReached ? t('b.limit_hint') : '');

      actionHtml = `
        <button type="button" class="bk-pick ${on ? 'on' : ''}" data-act="toggle" data-id="${esc(s.id)}" ${btnDisabled ? 'disabled' : ''}>
          <i class="fas ${btnIcon}"></i> ${esc(btnLabel)}
        </button>
        ${hintText ? `<span class="bk-pick-hint">${esc(hintText)}</span>` : ''}
      `;
    }

    const cardCls = `bk-session ${on ? 'on' : ''} ${!ok ? 'is-closed' : ''}`;
    return `<div class="${cardCls}">
      <div class="bk-s-badges">
        ${typeBadge}
        ${statusBadge}
      </div>
      <div class="bk-s-date">${esc(YC.data.fmtDate(s.date, lang))}</div>
      ${d.title ? `<div class="bk-s-title">${esc(d.title)}</div>` : ''}
      <div class="bk-s-meta">
        ${d.time ? `<span><i class="far fa-clock"></i> ${esc(d.time)}</span>` : ''}
        ${d.meet ? `<span><i class="fas fa-flag"></i> ${esc(t('b.meet'))} ${esc(d.meet)}</span>` : ''}
        ${venueHtml ? `<span><i class="fas fa-map-marker-alt"></i> ${venueHtml}</span>` : ''}
        ${d.surface ? `<span><i class="fas fa-layer-group"></i> ${esc(d.surface)}</span>` : ''}
      </div>
      ${note ? `<p class="bk-note">${esc(note)}</p>` : ''}
      ${actionHtml}
    </div>`;
  }

  function render() {
    if (!sessions.length) {
      root.innerHTML = `<p class="bk-empty">${t('b.no_sessions')}</p>`;
      return;
    }
    const lang = YC.lang(), [y, m] = month.split('-').map(Number), weekStart = lang === 'it' ? 1 : 0;
    const byDate = {};
    sessions.forEach(s => (byDate[s.date] = byDate[s.date] || []).push(s));

    const today = YC.todayJST();
    const min = thisMonth();
    const last = sessions[sessions.length - 1].date.slice(0, 7);
    const max = last < min ? min : last;

    const fmt = (o, d) => new Intl.DateTimeFormat(LOC[lang], Object.assign({ timeZone: 'UTC' }, o)).format(d);
    const head = Array.from({ length: 7 }, (_, i) => `<div class="bk-wd">${esc(fmt({ weekday: 'short' }, new Date(Date.UTC(2023, 0, 1 + (i + weekStart) % 7))))}</div>`).join('');
    const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() - weekStart + 7) % 7;
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();

    let cells = '<div></div>'.repeat(offset);
    for (let d = 1; d <= days; d++) {
      const key = `${y}-${pad(m)}-${pad(d)}`;
      const list = byDate[key] || [];
      const has = list.length > 0;
      const isSel = list.some(s => sel.has(s.id));
      const open = list.some(selectable);
      const isFocus = key === focus;

      const stateCls = has ? (open ? 'has' : 'closed') : '';
      const marker = isSel
        ? '<span class="bk-check" aria-hidden="true"><i class="fas fa-check"></i></span>'
        : (has ? '<i class="bk-dot" aria-hidden="true"></i>' : '');

      cells += `<button type="button"
        class="bk-day ${stateCls} ${isSel ? 'sel' : ''} ${key === today ? 'today' : ''} ${isFocus ? 'focus' : ''}"
        ${has ? `data-act="day" data-date="${key}"` : 'disabled'}
        aria-label="${key}"
        ${has ? `aria-pressed="${isSel}"` : ''}
        ${isFocus ? 'aria-current="date"' : ''}>${d}${marker}</button>`;
    }

    const panel = focus && byDate[focus]
      ? byDate[focus].map(sessionCard).join('')
      : `<div class="bk-empty-day"><i class="far fa-hand-pointer" style="display:block;font-size:1.3rem;margin-bottom:6px;color:#12A0D7"></i>${esc(t('b.pick_day'))}</div>`;

    const chosen = items();
    const slotsHtml = `<span class="bk-slots" aria-hidden="true">${[0, 1, 2].map(i => `<i class="bk-slot ${i < chosen.length ? 'filled' : ''}"></i>`).join('')}</span>`;

    root.innerHTML = `<div class="bk ${noDate ? 'bk-off' : ''}">
      <div class="bk-nav">
        <button type="button" class="bk-arrow" data-act="prev" aria-label="${t('b.prev')}" ${month <= min ? 'disabled' : ''}><i class="fas fa-chevron-left"></i></button>
        <b class="bk-month">${esc(fmt({ year: 'numeric', month: 'long' }, new Date(Date.UTC(y, m - 1, 1))))}</b>
        <button type="button" class="bk-arrow" data-act="next" aria-label="${t('b.next')}" ${month >= max ? 'disabled' : ''}><i class="fas fa-chevron-right"></i></button>
      </div>
      <div class="bk-grid">${head}${cells}</div>
      <div class="bk-legend">
        <span><i class="bk-dot has"></i> ${t('b.legend_av')}</span>
        <span><i class="bk-dot sel"></i> ${t('b.legend_sel')}</span>
        <span><i class="bk-dot closed"></i> ${t('b.legend_closed')}</span>
      </div>
      <div class="bk-panel">${panel}</div>
      ${msg ? `<p class="bk-msg" role="alert"><i class="fas fa-exclamation-triangle"></i> ${esc(msg)}</p>` : ''}
      <div class="bk-chosen">
        <b>${t('b.counter').replace('{n}', chosen.length)} ${slotsHtml}</b>
        ${chosen.length
          ? `<div class="bk-chips">${chosen.map(s => {
              const d = describe(s, lang);
              return `<span class="bk-chip">
                <button type="button" class="bk-chip-jump" data-act="jump" data-date="${esc(s.date)}">${esc(YC.data.fmtDate(s.date, lang, { year: undefined, weekday: 'short' }))} ${esc(d.time.split(' - ')[0])}</button>
                <button type="button" class="bk-chip-del" data-act="remove" data-id="${esc(s.id)}" aria-label="${t('b.remove')}"><i class="fas fa-times"></i></button>
              </span>`;
            }).join('')}</div>`
          : `<span class="bk-hint">${t('b.none_sel')}</span>`}
      </div>
    </div>
    <label class="bk-nodate"><input type="checkbox" id="bkNoDate" ${noDate ? 'checked' : ''}> <span>${t('b.no_date_ok')}</span></label>`;
  }

  function firstEventInMonth(ym) {
    const ev = sessions.find(s => s.date.startsWith(ym) && selectable(s)) || sessions.find(s => s.date.startsWith(ym));
    return ev ? ev.date : '';
  }

  root.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act;

    if (a === 'prev') {
      month = shift(month, -1);
      focus = firstEventInMonth(month);
      msg = '';
      render();
    } else if (a === 'next') {
      month = shift(month, 1);
      focus = firstEventInMonth(month);
      msg = '';
      render();
    } else if (a === 'day') {
      // Cliccare una data aggiorna SOLO l'anteprima dei dettagli, senza selezionarla
      focus = b.dataset.date;
      msg = '';
      render();
    } else if (a === 'jump') {
      const dt = b.dataset.date;
      if (dt) {
        month = dt.slice(0, 7);
        focus = dt;
        msg = '';
        render();
      }
    } else if (a === 'toggle') {
      toggle(b.dataset.id);
    } else if (a === 'remove') {
      sel.delete(b.dataset.id);
      msg = '';
      render();
      emit();
    }
  });

  root.addEventListener('change', e => {
    if (e.target.id !== 'bkNoDate') return;
    noDate = e.target.checked;
    if (noDate) {
      sel.clear();
      msg = '';
    }
    render();
    emit();
  });

  document.addEventListener('yc:langchange', () => sessions.length && render());

  window.YCBooking = {
    clear() { sel.clear(); noDate = false; msg = ''; render(); emit(); },
    hasSelectable: () => sessions.some(selectable),
    describe,
    focusCalendar() { const el = document.getElementById('training'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  };

  YC.data.load(['trainings', 'locations']).then(d => {
    locs = d.locations || {};
    sessions = YC.data.upcomingTrainings(d.trainings);

    const preDates = (new URLSearchParams(location.search).get('dates') || '')
      .split(',')
      .map(x => x.trim())
      .filter(Boolean);
    if (preDates.length) {
      preDates.forEach(dt => {
        if (sel.size >= MAX) return;
        const hit = sessions.find(s => s.date === dt && selectable(s));
        if (hit) sel.add(hit.id);
      });
    }

    const firstPicked = items()[0];
    month = firstPicked
      ? firstPicked.date.slice(0, 7)
      : (sessions.length ? (sessions[0].date.slice(0, 7) < thisMonth() ? thisMonth() : sessions[0].date.slice(0, 7)) : thisMonth());
    const first = firstPicked || sessions.find(selectable) || sessions[0];
    if (first && first.date.slice(0, 7) === month) focus = first.date;
    render();
    emit();
  });
})();