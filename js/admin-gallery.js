/* js/admin-gallery.js — album foto da admin sito (non app).
   Le foto convertite in WebP vanno nel branch orphan dedicato gallery-media;
   gallery.json su main contiene solo metadati e URL. */
'use strict';
(function () {
  const AD = window.AD; if (!AD) return;
  const { State, $, $$, esc, slug, t, toast, confirmBox, save, hooks, actions } = AD;
  const MEDIA_BRANCH = 'gallery-media';
  const MEDIA_BASE = 'https://raw.githubusercontent.com/yokohamacalcio/yokohamacalcio/' + MEDIA_BRANCH + '/';
  let pending = [], removedPaths = [], coverKey = '';

  AD.addDict({
    it: { tGallery: '8. Galleria foto', galTitle: 'Galleria foto (admin sito)', galIntro: 'Carica massimo 12 foto per album. Vengono convertite in WebP nel browser (EXIF/GPS rimossi) e salvate nello storage dedicato gallery-media, senza passare dall’app.', galAlbum: 'Album esistente', galNew: 'Nuovo album', galTitleJa: 'Titolo JA', galTitleIt: 'Titolo IT', galTitleEn: 'Titolo EN', galDate: 'Data', galCategory: 'Categoria', galMatch: 'Partita', galTraining: 'Allenamento', galTeam: 'Squadra', galCompetition: 'Competizione', galOpponent: 'Avversario', galTags: 'Tag', galPlayers: 'Tag giocatori', galStatus: 'Moderazione', galDraft: 'Bozza', galReview: 'In revisione', galPublished: 'Pubblicato', galConsent: 'Ho verificato il consenso alla pubblicazione delle persone fotografate', galDrop: 'Trascina le foto qui o selezionale', galCover: 'Copertina', galRemove: 'Rimuovi', galSave: 'Salva album e carica WebP', galDelete: 'Elimina album', galSaved: 'Album salvato', galNeedTitle: 'Inserisci titolo JA e data.', galNeedConsent: 'Consenso obbligatorio prima di caricare o pubblicare foto.', galNeedPhoto: 'Per pubblicare serve almeno una foto.', galMax: 'Massimo 12 foto per album.', galProcessing: 'Conversione WebP…', galUploading: 'Caricamento storage dedicato…', galList: 'Album e moderazione', galPhotos: 'foto' },
    ja: { tGallery: '8. フォトギャラリー', galTitle: 'フォトギャラリー（サイト管理）', galIntro: '1アルバム最大12枚。ブラウザでWebPへ変換（EXIF/GPS削除）し、アプリを使わず専用ストレージ gallery-media に保存します。', galAlbum: '既存アルバム', galNew: '新規アルバム', galTitleJa: 'タイトル JA', galTitleIt: 'タイトル IT', galTitleEn: 'タイトル EN', galDate: '日付', galCategory: 'カテゴリー', galMatch: '試合', galTraining: 'トレーニング', galTeam: 'チーム', galCompetition: '大会', galOpponent: '対戦相手', galTags: 'タグ', galPlayers: '選手タグ', galStatus: '公開状態', galDraft: '下書き', galReview: '確認待ち', galPublished: '公開', galConsent: '写っている人の公開同意を確認しました', galDrop: '写真をここへドロップ、または選択', galCover: 'カバー', galRemove: '削除', galSave: 'アルバム保存・WebPアップロード', galDelete: 'アルバム削除', galSaved: 'アルバムを保存しました', galNeedTitle: 'JAタイトルと日付を入力してください。', galNeedConsent: '写真のアップロード・公開前に同意確認が必要です。', galNeedPhoto: '公開には写真が1枚以上必要です。', galMax: '1アルバム最大12枚です。', galProcessing: 'WebP変換中…', galUploading: '専用ストレージへアップロード中…', galList: 'アルバムと公開管理', galPhotos: '枚' },
    en: { tGallery: '8. Photo gallery', galTitle: 'Photo gallery (site admin)', galIntro: 'Upload up to 12 photos per album. They are converted to WebP in the browser (EXIF/GPS removed) and stored in dedicated gallery-media storage, without using the app.', galAlbum: 'Existing album', galNew: 'New album', galTitleJa: 'Title JA', galTitleIt: 'Title IT', galTitleEn: 'Title EN', galDate: 'Date', galCategory: 'Category', galMatch: 'Match', galTraining: 'Training', galTeam: 'Team', galCompetition: 'Competition', galOpponent: 'Opponent', galTags: 'Tags', galPlayers: 'Player tags', galStatus: 'Moderation', galDraft: 'Draft', galReview: 'In review', galPublished: 'Published', galConsent: 'I verified publication consent for people in the photos', galDrop: 'Drop photos here or select them', galCover: 'Cover', galRemove: 'Remove', galSave: 'Save album and upload WebP', galDelete: 'Delete album', galSaved: 'Album saved', galNeedTitle: 'Enter JA title and date.', galNeedConsent: 'Consent is required before uploading or publishing photos.', galNeedPhoto: 'At least one photo is required to publish.', galMax: 'Maximum 12 photos per album.', galProcessing: 'Converting to WebP…', galUploading: 'Uploading to dedicated storage…', galList: 'Albums and moderation', galPhotos: 'photos' }
  });

  const albums = () => (State.data.gallery && State.data.gallery.albums) || [];
  const titleOf = a => (a.title && (a.title[State.lang] || a.title.ja || a.title.it)) || a.id;
  const field = (id, label, type = 'text', extra = '') => `<div class="form-group"><label for="${id}">${esc(t(label))}</label><input id="${id}" class="form-control" type="${type}" ${extra}></div>`;

  function render() {
    const root = $('tab-gallery'); if (!root) return;
    const current = $('galExisting') ? $('galExisting').value : '';
    root.innerHTML = `<div class="section-box"><h3><i class="fas fa-images"></i> ${esc(t('galTitle'))}</h3>
      <p class="muted">${esc(t('galIntro'))}</p>
      <div class="row"><div class="form-group"><label for="galExisting">${esc(t('galAlbum'))}</label><select id="galExisting" class="form-control"><option value="">${esc(t('galNew'))}</option>${albums().map(a => `<option value="${esc(a.id)}">${esc(titleOf(a))} · ${esc(a.date || '')} · ${esc(a.status || 'draft')}</option>`).join('')}</select></div></div>
      <div class="row">${field('galTitleJa', 'galTitleJa')}${field('galTitleIt', 'galTitleIt')}${field('galTitleEn', 'galTitleEn')}</div>
      <div class="row">${field('galDate', 'galDate', 'date')}
        <div class="form-group"><label for="galCategory">${esc(t('galCategory'))}</label><select id="galCategory" class="form-control"><option value="match">${esc(t('galMatch'))}</option><option value="training">${esc(t('galTraining'))}</option><option value="team">${esc(t('galTeam'))}</option></select></div>
        <div class="form-group"><label for="galCompetition">${esc(t('galCompetition'))}</label><select id="galCompetition" class="form-control"><option value=""></option><option>神奈川県リーグ3部</option><option>横浜市リーグ3部</option><option>横浜市民大会</option><option>練習試合</option><option>トレーニング</option></select></div></div>
      <div class="row">${field('galOpponent', 'galOpponent')}${field('galTags', 'galTags', 'text', 'placeholder="2027, Match"')}${field('galPlayers', 'galPlayers', 'text', 'placeholder="#5, #7"')}</div>
      <div class="row"><div class="form-group"><label for="galStatus">${esc(t('galStatus'))}</label><select id="galStatus" class="form-control"><option value="draft">${esc(t('galDraft'))}</option><option value="review">${esc(t('galReview'))}</option><option value="published">${esc(t('galPublished'))}</option></select></div></div>
      <label style="display:flex;gap:9px;align-items:flex-start;margin:12px 0"><input id="galConsent" type="checkbox" style="margin-top:3px"><span>${esc(t('galConsent'))}</span></label>
      <div id="galDrop" style="border:2px dashed #7dd3fc;background:#f0f9ff;border-radius:14px;padding:22px;text-align:center;font-weight:800;color:#075985"><i class="fas fa-cloud-arrow-up" style="font-size:1.8rem"></i><br>${esc(t('galDrop'))}<br><input id="galFiles" type="file" accept="image/*" multiple></div>
      <div id="galPreview" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:12px;margin-top:14px"></div>
      <p id="galMsg" class="muted" role="status"></p>
      <div class="btn-row"><button type="button" class="btn-submit green" data-action="gallery-save"><i class="fas fa-save"></i> ${esc(t('galSave'))}</button>
      <button type="button" class="btn-submit" style="background:var(--red,#dc2626)" data-action="gallery-delete"><i class="fas fa-trash"></i> ${esc(t('galDelete'))}</button></div></div>
      <div class="section-box"><h3><i class="fas fa-list-check"></i> ${esc(t('galList'))}</h3>${albums().length ? albums().map(a => `<div style="display:flex;gap:10px;align-items:center;justify-content:space-between;border-bottom:1px solid var(--border);padding:10px 0;flex-wrap:wrap"><span><b>${esc(titleOf(a))}</b> · ${esc(a.date || '')} · ${(a.photos || []).length} ${esc(t('galPhotos'))} · ${esc(a.status || 'draft')}</span><span><button type="button" class="btn-reset" data-action="gallery-status" data-id="${esc(a.id)}" data-status="draft">${esc(t('galDraft'))}</button> <button type="button" class="btn-reset" data-action="gallery-status" data-id="${esc(a.id)}" data-status="review">${esc(t('galReview'))}</button> <button type="button" class="btn-reset" data-action="gallery-status" data-id="${esc(a.id)}" data-status="published">${esc(t('galPublished'))}</button></span></div>`).join('') : '<p class="muted">—</p>'}</div>`;
    $('galExisting').value = current;
    $('galExisting').addEventListener('change', () => loadAlbum($('galExisting').value));
    $('galFiles').addEventListener('change', e => handleFiles(e.target.files));
    const drop = $('galDrop');
    ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.style.background = '#e0f2fe'; }));
    ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.style.background = '#f0f9ff'; }));
    drop.addEventListener('drop', e => handleFiles(e.dataTransfer.files));
    if (current) loadAlbum(current); else renderPreview();
  }

  function selectedAlbum() { return albums().find(a => a.id === ($('galExisting') && $('galExisting').value)); }
  function loadAlbum(id) {
    pending = []; removedPaths = [];
    const a = albums().find(x => x.id === id);
    const set = (id2, v) => { if ($(id2)) $(id2).value = v || ''; };
    set('galTitleJa', a && a.title && a.title.ja); set('galTitleIt', a && a.title && a.title.it); set('galTitleEn', a && a.title && a.title.en);
    set('galDate', a && a.date); set('galCategory', a ? a.category : 'match'); set('galCompetition', a && a.competition);
    set('galOpponent', a && a.opponent); set('galTags', a && (a.tags || []).join(', ')); set('galPlayers', a && (a.player_tags || []).join(', '));
    set('galStatus', a ? a.status : 'draft'); if ($('galConsent')) $('galConsent').checked = !!(a && a.consent_verified);
    coverKey = a ? ('existing:' + (a.cover_photo_id || ((a.photos || [])[0] || {}).id || '')) : '';
    renderPreview();
  }

  function existingPhotos() {
    const a = selectedAlbum(); if (!a) return [];
    return (a.photos || []).filter(p => !removedPaths.includes(p.src));
  }
  function renderPreview() {
    const box = $('galPreview'); if (!box) return;
    const items = [
      ...existingPhotos().map(p => ({ key: 'existing:' + p.id, src: p.thumb || p.src, label: p.id, existing: p })),
      ...pending.map((p, i) => ({ key: 'new:' + i, src: p.preview, label: 'WebP ' + Math.round(p.full.size / 1024) + ' KB', pendingIndex: i }))
    ];
    if (!items.some(x => x.key === coverKey) && items[0]) coverKey = items[0].key;
    box.innerHTML = items.map(x => `<figure style="margin:0"><img src="${esc(x.src)}" alt="" style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:10px"><figcaption style="font-size:.78rem;margin-top:5px"><label><input type="radio" name="galCover" value="${esc(x.key)}" ${coverKey === x.key ? 'checked' : ''}> ${esc(t('galCover'))}</label> · ${esc(x.label)} <button type="button" class="btn-reset" data-action="gallery-remove-photo" data-key="${esc(x.key)}">${esc(t('galRemove'))}</button></figcaption></figure>`).join('');
    $$('input[name="galCover"]', box).forEach(r => r.addEventListener('change', () => { coverKey = r.value; }));
  }

  async function toWebP(file, max, quality) {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (_) { bmp = await createImageBitmap(file); }
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bmp.width * scale)); canvas.height = Math.max(1, Math.round(bmp.height * scale));
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    if (bmp.close) bmp.close();
    const blob = await new Promise(r => canvas.toBlob(r, 'image/webp', quality));
    if (!blob) throw new Error('WebP non supportato da questo browser');
    return { blob, width: canvas.width, height: canvas.height };
  }
  async function handleFiles(files) {
    const room = 12 - existingPhotos().length - pending.length;
    const chosen = [...files].filter(f => f.type.startsWith('image/')).slice(0, Math.max(0, room));
    if ([...files].length > chosen.length) toast('warn', t('galMax'));
    if (!chosen.length) return;
    $('galMsg').textContent = t('galProcessing');
    try {
      for (const file of chosen) {
        const full = await toWebP(file, 1600, 0.82), thumb = await toWebP(file, 640, 0.78);
        pending.push({ full: full.blob, thumb: thumb.blob, width: full.width, height: full.height, preview: URL.createObjectURL(thumb.blob) });
      }
      $('galMsg').textContent = (existingPhotos().length + pending.length) + ' / 12 WebP';
      renderPreview();
    } catch (e) { toast('error', '❌ ' + e.message, 8000); }
  }
  const blobBase64 = blob => new Promise((resolve, reject) => {
    const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1]); r.onerror = reject; r.readAsDataURL(blob);
  });
  const splitTags = v => String(v || '').split(',').map(x => x.trim()).filter(Boolean);
  const mediaPathFromUrl = url => String(url || '').startsWith(MEDIA_BASE) ? String(url).slice(MEDIA_BASE.length) : null;

  async function saveAlbum() {
    const old = selectedAlbum();
    const titleJa = $('galTitleJa').value.trim(), date = $('galDate').value;
    if (!titleJa || !date) return toast('warn', t('galNeedTitle'));
    const status = $('galStatus').value, consent = $('galConsent').checked;
    if ((pending.length || status === 'published') && !consent) return toast('warn', t('galNeedConsent'));
    const kept = existingPhotos();
    if (status === 'published' && kept.length + pending.length === 0) return toast('warn', t('galNeedPhoto'));
    if (kept.length + pending.length > 12) return toast('warn', t('galMax'));
    let id = old ? old.id : (slug($('galTitleEn').value || $('galTitleIt').value) || 'album') + '-' + date.replace(/-/g, '');
    if (!old) { let base = id, i = 2; while (albums().some(a => a.id === id)) id = base + '-' + i++; }
    const btn = document.querySelector('[data-action="gallery-save"]'); if (btn) btn.disabled = true;
    try {
      const uploaded = [];
      if (pending.length) {
        $('galMsg').textContent = t('galUploading');
        const entries = [];
        for (const p of pending) {
          const photoId = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
          const fullPath = `albums/${id}/${photoId}.webp`, thumbPath = `albums/${id}/${photoId}-thumb.webp`;
          entries.push({ path: fullPath, content: await blobBase64(p.full), encoding: 'base64' });
          entries.push({ path: thumbPath, content: await blobBase64(p.thumb), encoding: 'base64' });
          uploaded.push({ id: photoId, src: MEDIA_BASE + fullPath, thumb: MEDIA_BASE + thumbPath, width: p.width, height: p.height, alt: { ja: titleJa, it: $('galTitleIt').value.trim() || titleJa, en: $('galTitleEn').value.trim() || titleJa } });
        }
        await AD.commitFiles(MEDIA_BRANCH, entries, 'Gallery: upload ' + id, { createOrphan: true });
      }
      const photos = [...kept, ...uploaded];
      let coverId = photos[0] ? photos[0].id : '';
      if (coverKey.startsWith('existing:')) coverId = coverKey.slice(9);
      if (coverKey.startsWith('new:')) { const u = uploaded[Number(coverKey.slice(4))]; if (u) coverId = u.id; }
      const album = { id, title: { ja: titleJa, it: $('galTitleIt').value.trim() || titleJa, en: $('galTitleEn').value.trim() || titleJa }, date, category: $('galCategory').value, competition: $('galCompetition').value, opponent: $('galOpponent').value.trim(), tags: splitTags($('galTags').value), player_tags: splitTags($('galPlayers').value), status, consent_verified: consent, cover_photo_id: coverId, photos };
      const next = old ? albums().map(a => a.id === id ? album : a) : [...albums(), album];
      if (!await save({ gallery: { albums: next } }, 'Admin: gallery album ' + id)) return;
      const deletions = removedPaths.map(mediaPathFromUrl).filter(Boolean);
      if (deletions.length) {
        try { await AD.commitFiles(MEDIA_BRANCH, deletions.map(path => ({ path, delete: true })), 'Gallery: remove photos ' + id); }
        catch (e) { toast('warn', 'Metadati salvati; rimozione storage non riuscita: ' + e.message, 9000); }
      }
      pending.forEach(p => URL.revokeObjectURL(p.preview)); pending = []; removedPaths = [];
      toast('success', '✅ ' + t('galSaved')); render(); $('galExisting').value = id; loadAlbum(id);
    } catch (e) { toast('error', '❌ ' + e.message, 9000); }
    finally { if (btn) btn.disabled = false; }
  }

  async function setStatus(id, status) {
    const a = albums().find(x => x.id === id); if (!a) return;
    if (status === 'published' && (!a.consent_verified || !(a.photos || []).length)) return toast('warn', t('galNeedConsent'));
    if (await save({ gallery: { albums: albums().map(x => x.id === id ? { ...x, status } : x) } }, 'Admin: gallery ' + status + ' ' + id)) { toast('success', '✅ ' + status); render(); }
  }
  async function deleteAlbum() {
    const a = selectedAlbum(); if (!a) return;
    if (!await confirmBox(t('galDelete') + ': ' + titleOf(a), true)) return;
    if (!await save({ gallery: { albums: albums().filter(x => x.id !== a.id) } }, 'Admin: delete gallery album ' + a.id)) return;
    const paths = (a.photos || []).flatMap(p => [mediaPathFromUrl(p.src), mediaPathFromUrl(p.thumb)]).filter(Boolean);
    if (paths.length) {
      try { await AD.commitFiles(MEDIA_BRANCH, paths.map(path => ({ path, delete: true })), 'Gallery: delete album ' + a.id); }
      catch (e) { toast('warn', 'Album rimosso dal sito; storage non ripulito: ' + e.message, 9000); }
    }
    pending = []; removedPaths = []; toast('success', '✅'); render();
  }

  Object.assign(actions, {
    'gallery-save': saveAlbum,
    'gallery-delete': deleteAlbum,
    'gallery-status': el => setStatus(el.dataset.id, el.dataset.status),
    'gallery-remove-photo': el => {
      const key = el.dataset.key;
      if (key.startsWith('new:')) { const i = Number(key.slice(4)); if (pending[i]) URL.revokeObjectURL(pending[i].preview); pending.splice(i, 1); }
      else { const p = existingPhotos().find(x => 'existing:' + x.id === key); if (p) { removedPaths.push(p.src); if (p.thumb && p.thumb !== p.src) removedPaths.push(p.thumb); } }
      renderPreview();
    }
  });
  hooks.loaded.push(render);
  hooks.lang.push(render);
  document.addEventListener('DOMContentLoaded', render);
})();
