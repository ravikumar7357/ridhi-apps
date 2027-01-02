/* R-ONE ON ERP DATA (Supabase) — the layer that makes the ERP and Sellora read and save ERP data instead of Firebase.
 *
 * Put at the very top of each page by shared/erp-data/build.js (only when shared/erp-data/mode.json says "supabase").
 * Before it runs, the build sets  window.__R1_DATA = { url, key, mode: 'live' | 'preview', app, sha }.
 *
 * What it does — the same code the test link proved (13/13 screens identical, saves 8/8, 20 Nov):
 *   READS   a read of the factory registers (Firebase Realtime Database REST, <path>.json?auth=…) is answered by ERP data
 *           (core.rt_get, the list files in storage + core.rt_changes) — same data, same shape, with the person's own sign-in.
 *   SAVES   a PUT / PATCH / POST / DELETE to the registers goes to ERP data (core.rt_save; compare-and-set: core.rt_cas).
 *           Nothing is written to Firebase by the page; the way back (Supabase → Firebase) is done by the server.
 *   LIVE    every 5 s one tiny question (core.rt_live_upto); when something changed, the lists this page holds catch up.
 *   Sign-in stays Firebase Auth (ERP data checks the same sign-in). Firestore is handled in the page's import (build.js).
 *
 * mode 'preview' (a preview/… test link): the same, PLUS everything that changes the outside world is stopped —
 *   backend POSTs (MCF parcels, Shopify fulfilment, PO mails), login changes, and live Shopify reads (they share the live
 *   ERP's Shopify limit). A tester can never send a parcel or a mail from a test link.
 * mode 'live' (main, after the switch): nothing is stopped. */
(function () {
  var C = window.__R1_DATA || {};
  var PREVIEW = C.mode !== 'live';
  var SB = { url: C.url, key: C.key };
  var R1 = window.__R1 = { mode: C.mode, app: C.app, sha: C.sha, sb: SB, reads: 0, saves: 0, blocked: 0, log: [] };
  /* the test link's checks read window.__TEST_ERP — the same object, so the existing check tools work on this build too */
  window.__TEST_ERP = R1; R1.sbOn = true; R1.sbReads = 0;

  /* A READ THAT NEVER ANSWERS IS A FAILED READ (2 Jan 2027: without a limit a stalled connection stopped the updates with nothing
   * said). The limit covers the answer's body too. Saves are left alone: one cut off here might still have been applied. */
  var SB_READ = /^rt_(changes|list_upto|live_upto|live_lists|list_count|copy_note|get)$/, SB_LIMIT = C.timeoutMs || 60000;
  function sbTimed(of, url, init) {
    if (typeof AbortController !== 'function') return of(url, init);
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, SB_LIMIT);
    init.signal = ctl.signal;
    var over = function (e) { clearTimeout(t); throw e; };
    return of(url, init).then(function (r) {
      return r.text().then(function (x) { clearTimeout(t); return { ok: r.ok, status: r.status, text: function () { return Promise.resolve(x); } }; }, over);
    }, over);
  }
  function sbRpc(fn, body, tok, of) {
    var init = { method: 'POST', body: JSON.stringify(body),
      headers: { apikey: SB.key, Authorization: 'Bearer ' + (tok || SB.key), 'Content-Type': 'application/json', 'Content-Profile': 'core', 'Accept-Profile': 'core' } };
    var url = SB.url + '/rest/v1/rpc/' + fn;
    return (SB_READ.test(fn) ? sbTimed(of, url, init) : of(url, init))
      .then(function (r) { return r.text().then(function (t) {
        if (r.ok) return t ? JSON.parse(t) : null;
        var why = t; try { var j = JSON.parse(t); why = [j.message, j.hint].filter(Boolean).join(' · ') || t; } catch (e) {}
        throw new Error('ERP data ' + r.status + ': ' + why);
      }); });
  }
  R1.rpc = sbRpc;

  /* THIS BROWSER'S COPY of each whole list (IndexedDB), with the inbox number it is complete up to */
  var SBDB = null;
  function sbIdb() {
    if (!SBDB) SBDB = new Promise(function (res) {
      try { var r = indexedDB.open('r1-erpdata-live-1', 1); r.onupgradeneeded = function () { r.result.createObjectStore('lists'); };
        r.onsuccess = function () { res(r.result); }; r.onerror = function () { res(null); }; } catch (e) { res(null); }
    });
    return SBDB;
  }
  function sbCopy(k, v) {
    return sbIdb().then(function (db) {
      if (!db) return null;
      return new Promise(function (res) {
        try { var st = db.transaction('lists', v === undefined ? 'readonly' : 'readwrite').objectStore('lists');
          var q = v === undefined ? st.get(k) : st.put(v, k); q.onsuccess = function () { res(v === undefined ? (q.result || null) : true); }; q.onerror = function () { res(null); };
        } catch (e) { res(null); }
      });
    });
  }
  function sbSet(o, segs, val) {
    var path = [o], cur = o;
    for (var i = 0; i < segs.length - 1; i++) { if (!cur[segs[i]] || typeof cur[segs[i]] !== 'object') cur[segs[i]] = {}; cur = cur[segs[i]]; path.push(cur); }
    if (val == null) delete cur[segs[segs.length - 1]]; else cur[segs[segs.length - 1]] = val;
    for (var j = segs.length - 2; j >= 0; j--) { if (Object.keys(path[j + 1]).length === 0) delete path[j][segs[j]]; else break; }
  }
  var SBMEM = {}, SBBUSY = {}, SBSTALE = {};
  /* WHICH HELD COPIES ARE REALLY UP TO DATE (2 Jan 2027: one PC showed Job Work without the whole of 31 Dec — its saved copy of
   * pt_baseDone could not be caught up, and was served as it was, silently). True only after ERP data answered the catch-up.
   * One day of completed job work is read from the copy only when this says so; otherwise it is asked of ERP data itself. */
  var SBOK = {};
  /* pt_baseDone has a new name in this browser's store, so a copy that is already wrong is downloaded afresh once */
  function sbKey(p) { return SB.url + '|' + p + (p === 'pt_baseDone' ? '|2' : ''); }
  /* A LIST THIS SIGN-IN MAY NOT READ (23 Nov: ~4,500 refusals an hour on a Monday morning — the list stayed in LIVE.used after its first
   * refusal, so every 5 s it was asked for again, by 6–8 accounts at once). After a refusal the list leaves the live updates and is
   * answered "not allowed" here for 10 minutes, without asking ERP data; then it is tried once more (rights may have been given). */
  var SBDENY = {}, SBDENY_MS = 600000;
  var sbDenied = function (e) { return /not an ERP sign-in|permission denied/.test(String(e && e.message)); };
  function sbStore(key, m) { SBMEM[key] = m; sbCopy(key, { text: m.text, upto: m.upto, at: m.at, chk: m.chk }); }

  /* AN OLD COPY IS NEVER SHOWN SILENTLY (2 Jan 2027). A catch-up that fails is tried again, then the list is downloaded afresh; if
   * that fails too the copy is still shown, under a red bar saying since when it has not been updated, and it keeps being tried. */
  /* SBBAD: a copy found different from ERP data — nothing but a whole download may call it good again */
  var SBLATE = {}, SBGOOD = {}, SBAGAIN = {}, SBNOTED = {}, SBBAD = {}, SBLOAD = {};
  var SB_WAITS = C.retryWaits || [1000, 3000], SB_AGAIN_MS = 600000, SB_QUIET_MS = 120000;
  R1.late = SBLATE;
  function sbWait(ms) { return ms ? new Promise(function (r) { setTimeout(r, ms); }) : Promise.resolve(); }
  function sbPc() {
    var id = '';
    try { id = localStorage.getItem('r1.pc') || ''; if (!id) { id = pushId().slice(-8); localStorage.setItem('r1.pc', id); } } catch (e) {}
    var ua = ''; try { ua = String(navigator.userAgent).slice(0, 150); } catch (e) {}
    return id + ' ' + ua;
  }
  /* a note of what went wrong, so the reason can be read later (core.copy_notes); never in the way of the page */
  function sbNote(p, kind, why) {
    note(p, 'copy: ' + kind, 0, why);
    if (SBNOTED[p + '|' + kind] && Date.now() - SBNOTED[p + '|' + kind] < SB_AGAIN_MS) return;
    SBNOTED[p + '|' + kind] = Date.now();
    freshTok().then(function (t) { if (t) return sbRpc('rt_copy_note', { p_reg: p, p_kind: kind, p_detail: String(why || '').slice(0, 400), p_pc: sbPc() }, t, R1.origFetch); }).catch(function () {});
  }
  function sbBar() {
    try {
      var el = document.getElementById('r1Late'), keys = Object.keys(SBLATE);
      if (!keys.length) { if (el) el.style.display = 'none'; return; }
      if (!el) {
        if (!document.body) return;
        el = document.createElement('div'); el.id = 'r1Late'; el.setAttribute('role', 'alert');
        el.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483646;background:#b91c1c;color:#fff;font:600 14px/1.4 system-ui,sans-serif;padding:10px 16px;text-align:center';
        var s = document.createElement('span'), b = document.createElement('button');
        b.style.cssText = 'margin-left:12px;font:inherit;padding:2px 12px;border:0;border-radius:6px;background:#fff;color:#b91c1c;cursor:pointer';
        /* the 5 s question failing is most often a sign-in that ran out: only loading the page again renews it from here */
        b.onclick = function () {
          if (SBLATE.live) { location.reload(); return; }
          Object.keys(SBLATE).forEach(function (k) { SBLATE[k].next = 0; delete SBAGAIN[k]; }); sbRetryLate();
        };
        el.appendChild(s); el.appendChild(b); document.body.appendChild(el);
      }
      var since = new Date(Math.min.apply(null, keys.map(function (k) { return SBLATE[k].since; })));
      var two = function (n) { return (n < 10 ? '0' : '') + n; };
      var when = two(since.getHours()) + ':' + two(since.getMinutes());
      if (since.toDateString() !== new Date().toDateString()) when = since.getDate() + '/' + (since.getMonth() + 1) + ' ' + when;
      el.firstChild.textContent = 'Data not updated since ' + when + '. Figures on this screen may be old — trying again.';
      el.children[1].textContent = SBLATE.live ? 'Reload page' : 'Try now';
      el.style.display = 'block';
    } catch (e) {}
  }
  /* fresh data arrived: the bar goes. Only a catch-up ERP data answered (sbGood) also lets one day be read from the copy (SBOK) */
  function sbArrived(key) {
    SBGOOD[key] = Date.now();
    var l = SBLATE[key]; if (l) { delete SBLATE[key]; sbNote(l.p, 'recovered', l.why); sbBar(); }
  }
  function sbGood(key) { SBOK[key] = true; sbArrived(key); }
  function sbForget(key) { if (SBLATE[key]) { delete SBLATE[key]; sbBar(); } }
  function sbMarkLate(key, p, why) {
    var l = SBLATE[key], m = SBMEM[key] || {};
    if (!l) { l = SBLATE[key] = { p: p, since: SBGOOD[key] || m.chk || m.at || Date.now(), tries: 0, next: 0, why: why }; sbNote(p, 'not updated', why); }
    l.tries++; l.next = Date.now() + Math.min(60000, 15000 * l.tries); sbBar();
  }
  function sbAgain(key, p, tok, of) {
    if (Date.now() - (SBAGAIN[key] || 0) < SB_AGAIN_MS) return Promise.reject(new Error('downloaded again a moment ago'));
    SBAGAIN[key] = Date.now();
    return sbFullDb(key, p, tok, of);
  }
  function sbRecover(key, p, tok, of, err) {
    if (sbDenied(err)) { sbForget(key); return Promise.reject(err); }
    SBOK[key] = false;
    try { console.warn('[R1] could not ask ERP data for changes of ' + p + ': ' + err.message); } catch (x) {}
    var t = tok, last = err;
    var failed = function (e) { if (sbDenied(e)) throw e; last = e; };
    var run;
    /* already known late: this read does not wait through the retries again — only the fresh download, when its turn has come */
    if (SBLATE[key]) run = sbAgain(key, p, t, of);
    else run = SB_WAITS.reduce(function (chain, ms) {
      return chain.catch(function (e) {
        failed(e);
        return sbWait(ms).then(freshTok).then(function (f) { t = f || tok; return sbCatchUp(key, p, t, of); });
      });
    }, Promise.reject(err)).catch(function (e) { failed(e); return sbAgain(key, p, t, of).then(function () { return sbCatchUp(key, p, t, of, true); }); })
      .then(function (x) { sbNote(p, 'recovered', err.message); return x; });
    /* a fresh download alone does not clear the bar: it can be behind, and only an answered catch-up shows it can be kept current */
    if (SBLATE[key]) run = run.then(function () { return sbCatchUp(key, p, t, of, true); });
    return run.catch(function (e) {
      if (sbDenied(e)) { sbForget(key); throw e; }
      sbMarkLate(key, p, last.message); return SBMEM[key];
    });
  }
  /* the late lists are tried again on their own, also when no screen is reading them */
  function sbRetryLate() {
    if (document.visibilityState === 'hidden') return;
    Object.keys(SBLATE).forEach(function (key) {
      var l = SBLATE[key];
      if (key === 'live' || Date.now() < l.next) return;
      l.next = Date.now() + 60000;
      freshTok().then(function (t) { if (t) return sbRefresh(key, l.p, t, R1.origFetch); }).catch(function () {});
    });
  }
  setInterval(sbRetryLate, 5000);

  /* COMPARE with ERP data: one list every 2 minutes, by its number of records (core.rt_list_count, change 016). A copy that differs
   * is downloaded again. Until 016 is on the server the question is not asked again. */
  var CHECK = { on: true, i: 0 };
  function sbCount(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    var n = 0;
    Object.keys(v).forEach(function (k) {
      var c = v[k]; if (k.charAt(0) === '_' || c === null) return;
      n += typeof c === 'object' && !Array.isArray(c) ? Object.keys(c).filter(function (x) { return c[x] !== null; }).length : 1;
    });
    return n;
  }
  function sbCheck() {
    if (!CHECK.on || document.visibilityState === 'hidden') return Promise.resolve();
    var keys = Object.keys(LIVE.used).filter(function (k) { return SBMEM[k] && SBOK[k] && !SBLATE[k] && !SBBUSY[k]; });
    if (!keys.length) return Promise.resolve();
    var key = keys[CHECK.i++ % keys.length], p = LIVE.used[key], m = SBMEM[key];
    return freshTok().then(function (tok) {
      if (!tok) return;
      return sbRpc('rt_list_count', { p_reg: p, p_upto: m.upto }, tok, R1.origFetch).then(function (n) {
        if (n === null || n === undefined || SBMEM[key] !== m) return;
        var mine = sbCount(JSON.parse(m.text));
        if (mine === null || mine === Number(n) || Date.now() - (SBAGAIN[key] || 0) < SB_AGAIN_MS) return;
        sbNote(p, 'different', 'this PC ' + mine + ', ERP data ' + n);
        SBOK[key] = false; R1.memo = {}; SBBAD[key] = 1;
        /* through the one-at-a-time catch-up, after any already running, so an older answer cannot be written over the fresh one */
        var again = function () { return sbRefresh(key, p, tok, R1.origFetch); };
        return (SBBUSY[key] || Promise.resolve()).then(again, again);
      });
    }).catch(function (e) { if (/404|not find the function/.test(String(e && e.message))) CHECK.on = false; });
  }
  R1.sbCheck = sbCheck;
  setInterval(sbCheck, 120000);
  var SBMAN = null;
  function sbStorageGet(path, tok, of) {
    return sbTimed(of, SB.url + '/storage/v1/object/authenticated/erp-lists/' + path, { headers: { apikey: SB.key, Authorization: 'Bearer ' + (tok || SB.key) }, cache: 'no-store' })
      .then(function (r) { return r.ok ? r.text() : null; }).catch(function () { return null; });
  }
  function sbManifest(tok, of) {
    if (!SBMAN) SBMAN = sbStorageGet('manifest.json?t=' + Date.now(), tok, of).then(function (t) { try { return t ? JSON.parse(t) : null; } catch (e) { return null; } });
    return SBMAN;
  }
  function sbFull(key, p, tok, of) {
    return sbManifest(tok, of).then(function (man) {
      var e = man && man[p];
      /* 20 Nov (FGI stuck on "Loading…"): the catch-up after a whole download goes straight to sbRefreshNow. Going through
       * sbRefresh waited for the very refresh that had asked for this download — each waited for the other, for ever. */
      if (!e || e.upto == null) return sbFullDb(key, p, tok, of).then(function (m) {
        return sbCatchUp(key, p, tok, of, true).then(function (x) { return x || SBMEM[key] || m; });
      });
      return sbStorageGet(p + '.json?v=' + e.upto, tok, of).then(function (t) {
        if (!t) return sbFullDb(key, p, tok, of);
        var m = { text: t, upto: e.upto, at: Date.now() }; SBOK[key] = false; sbStore(key, m);
        return sbCatchUp(key, p, tok, of, true).then(function (x) { return x || SBMEM[key] || m; });
      });
    });
  }
  function sbErr(r, t) { var why = t; try { var j = JSON.parse(t); why = [j.message, j.hint].filter(Boolean).join(' · ') || t; } catch (e) {} return new Error('ERP data ' + r.status + ': ' + why); }
  function sbFullDb(key, p, tok, of) {
    return sbRpc('rt_list_upto', { p_reg: p }, tok, of).then(function (upto) {
      return sbTimed(of, SB.url + '/rest/v1/rpc/rt_get_text', { method: 'POST', body: JSON.stringify({ p_path: p }),
        headers: { apikey: SB.key, Authorization: 'Bearer ' + (tok || SB.key), 'Content-Type': 'application/json', Accept: 'text/plain', 'Content-Profile': 'core', 'Accept-Profile': 'core' } })
        .then(function (r) { return r.text().then(function (t) {
          if (r.status === 406) return sbFullJson(key, p, upto, tok, of);
          if (!r.ok) throw sbErr(r, t);
          var m = { text: t || 'null', upto: upto, at: Date.now(), chk: Date.now() }; SBOK[key] = false; delete SBBAD[key]; sbStore(key, m); return m;
        }); });
    });
  }
  function sbFullJson(key, p, upto, tok, of) {
    return sbTimed(of, SB.url + '/rest/v1/rpc/rt_get_json', { method: 'POST', body: JSON.stringify({ p_path: p }),
      headers: { apikey: SB.key, Authorization: 'Bearer ' + (tok || SB.key), 'Content-Type': 'application/json', 'Content-Profile': 'core', 'Accept-Profile': 'core' } })
      .then(function (r) { return r.text().then(function (t) {
        if (!r.ok) throw sbErr(r, t);
        var m = { text: t || 'null', upto: upto, at: Date.now(), chk: Date.now() }; SBOK[key] = false; delete SBBAD[key]; sbStore(key, m); return m;
      }); });
  }
  /* one catch-up at a time per list (others wait for it) */
  function sbRefresh(key, p, tok, of) {
    if (SBBUSY[key]) return SBBUSY[key];
    var job = sbRefreshNow(key, p, tok, of);
    var done = function () { delete SBBUSY[key]; };
    SBBUSY[key] = job;
    job.then(done, done);
    return job;
  }
  function sbRefreshNow(key, p, tok, of) {
    return sbCatchUp(key, p, tok, of).catch(function (e) { if (!SBMEM[key]) throw e; return sbRecover(key, p, tok, of, e); });
  }
  /* the catch-up itself: the saves since this copy; too many, or an odd shape → the whole list again (never back into sbRefresh) */
  function sbCatchUp(key, p, tok, of, afterFile) {
    var m = SBMEM[key];
    if (!m) return sbFullDb(key, p, tok, of);
    if (SBBAD[key]) {
      if (Date.now() - (SBAGAIN[key] || 0) < 60000) return Promise.reject(new Error('waiting to download again'));
      SBAGAIN[key] = Date.now();
      return sbFullDb(key, p, tok, of).then(function (x) { sbArrived(key); return x; });
    }
    var whole = function () { return (afterFile ? sbFullDb(key, p, tok, of) : sbFull(key, p, tok, of)).then(function (x) { sbArrived(key); return x; }); };
    return sbRpc('rt_changes', { p_reg: p, p_upto: m.upto }, tok, of).then(function (r) {
      if (!r || r.full) return whole();
      var ks = Object.keys(r.ch || {});
      if (!ks.length) { if (r.upto !== m.upto) sbStore(key, { text: m.text, upto: r.upto, at: m.at, chk: Date.now() }); sbGood(key); return SBMEM[key]; }
      var v = JSON.parse(m.text);
      if (Array.isArray(v) || v == null || typeof v !== 'object') return whole();
      ks.forEach(function (k) { sbSet(v, k.split('/'), r.ch[k]); });
      var n = { text: JSON.stringify(v), upto: r.upto, at: m.at, chk: Date.now() }; sbStore(key, n); sbGood(key); return n;
    });
  }
  /* LIVE: every 5 s (page in front) the newest save ERP data has applied; when it moved, the lists held here catch up */
  var LIVE = { upto: null, busy: false, used: {}, tok: '', ok: true, lists: true };
  R1.sbLive = LIVE;
  /* A SIGN-IN THAT IS STILL VALID (23 Nov): a sign-in token lasts an hour. The live check used the one it was last handed,
   * so on a page left open without reading anything it kept asking with an expired one (401 every 5 s, no live updates).
   * Now: the one held while it has more than a minute left, else the newest one Firebase keeps in this browser, else
   * the check waits (no request) until the page signs in again. */
  function tokExp(t) { try { return JSON.parse(atob(String(t).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp * 1000; } catch (e) { return 0; } }
  function freshTok() {
    if (LIVE.tok && tokExp(LIVE.tok) - Date.now() > 60000) return Promise.resolve(LIVE.tok);
    return new Promise(function (res) {
      try {
        var q = indexedDB.open('firebaseLocalStorageDb');
        q.onsuccess = function () {
          try {
            var g = q.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll();
            g.onsuccess = function () {
              var u = (g.result || []).find(function (x) { return x && x.value && x.value.stsTokenManager; });
              var t = u && u.value.stsTokenManager.accessToken;
              if (t && tokExp(t) - Date.now() > 60000) { LIVE.tok = t; res(t); } else res('');
            };
            g.onerror = function () { res(''); };
          } catch (e) { res(''); }
        };
        q.onerror = function () { res(''); };
      } catch (e) { res(''); }
    });
  }
  /* the 5 s question itself failing is also "not updated": after 2 minutes of it the red bar says so */
  function liveAnswered() { LIVE.bad = 0; LIVE.good = Date.now(); if (SBLATE.live) { delete SBLATE.live; sbBar(); } }
  function liveFailed(why) {
    if (!LIVE.bad) LIVE.bad = Date.now();
    if (SBLATE.live || Date.now() - LIVE.bad < SB_QUIET_MS) return;
    SBLATE.live = { p: 'live', since: LIVE.good || LIVE.bad, tries: 0, next: 0, why: why }; sbNote('live', 'not updated', why); sbBar();
  }
  setInterval(function () {
    if (document.visibilityState === 'hidden') { LIVE.bad = 0; return; }
    if (LIVE.busy && Date.now() - LIVE.since >= SB_QUIET_MS) { LIVE.bad = LIVE.bad || LIVE.since; liveFailed('the check has not finished'); }
    if (LIVE.busy || !LIVE.ok || !LIVE.tok || !Object.keys(LIVE.used).length) return;
    LIVE.busy = true; LIVE.since = Date.now();
    var of = R1.origFetch;
    freshTok().then(function (tok) {
      if (!tok) return liveFailed('no valid sign-in');           // no valid sign-in right now: ask nothing
      /* 27 Nov: ask WHICH lists changed (core.rt_live_lists, change 003) and refresh only those. Before, every list this page
       * held was refreshed after any save by anyone. Until 003 is on the server (404), the old question is asked as before. */
      var ask = LIVE.lists === false || LIVE.upto === null
        ? sbRpc('rt_live_upto', {}, tok, of).then(function (u) { return { upto: u, lists: null }; })
        : sbRpc('rt_live_lists', { p_from: LIVE.upto }, tok, of).catch(function (e) {
            /* any refusal of the new question (missing, not allowed, …): never stop live updates — ask the old one from now on */
            try { console.warn('[R1] rt_live_lists not usable, back to rt_live_upto: ' + (e && e.message)); } catch (x) {}
            LIVE.lists = false; return sbRpc('rt_live_upto', {}, tok, of).then(function (u) { return { upto: u, lists: null }; });
          });
      return ask.then(function (a) {
      var u = a.upto, changed = a.lists;
      liveAnswered();
      if (LIVE.upto !== null && u === LIVE.upto) return;
      var first = LIVE.upto === null, prev = LIVE.upto; LIVE.upto = u;
      if (first) return;
      R1.memo = {};
      var want = function (key) {
        if (!changed) return true;                                   // old question or a long gap: every list, as before
        var mm = SBMEM[key]; if (!mm || mm.upto == null || mm.upto < prev) return true;   // this copy is behind the last check: catch up fully
        var reg = String(LIVE.used[key] || '').split('/')[0];
        return changed.indexOf(reg.indexOf('fs') === 0 ? 'fs' : reg) >= 0;
      };
      return Object.keys(LIVE.used).reduce(function (chain, key) {
        return chain.then(function () { var m = SBMEM[key]; if (!m || m.upto == null || m.upto >= u) return; if (!want(key)) { sbStore(key, { text: m.text, upto: u, at: m.at, chk: Date.now() }); return; } return sbRefresh(key, LIVE.used[key], tok, of); })
          .catch(function (e) { if (sbDenied(e)) { SBDENY[key] = Date.now(); delete LIVE.used[key]; } });   // one list failing does not stop the others
      }, Promise.resolve());
      });
    }).catch(function (e) { if (/404|not find the function/.test(String(e && e.message))) LIVE.ok = false; else liveFailed(String(e && e.message)); })
      .then(function () { LIVE.busy = false; });
  }, 5000);
  function sbWhole(p, tok, of) {
    var key = sbKey(p);
    if (SBDENY[key] && Date.now() - SBDENY[key] < SBDENY_MS) return Promise.reject(new Error('rt_list_upto: not an ERP sign-in (asked a moment ago)'));
    return sbWholeAsk(key, p, tok, of).catch(function (e) { if (sbDenied(e)) { SBDENY[key] = Date.now(); delete LIVE.used[key]; } throw e; });
  }
  function sbWholeAsk(key, p, tok, of) {
    delete SBDENY[key];
    LIVE.used[key] = p; if (tok) LIVE.tok = tok;
    var fromMem = SBMEM[key] ? Promise.resolve(SBMEM[key]) : sbCopy(key).then(function (c) { if (c && typeof c.text === 'string' && c.upto != null) SBMEM[key] = c; return SBMEM[key] || null; });
    return fromMem.then(function (m) {
      /* 27 Nov: this browser's copy is kept for 7 days (was 6 hours, so every morning everyone downloaded every list again).
       * It is still caught up with the saves since its number, and ERP data answers "full" when the gap is too big (rt_changes). */
      /* a whole download whose catch-up fails is recovered too; a download that brought nothing still fails as before */
      /* screens asking together for a list not held yet share one download */
      if (!m || Date.now() - (m.at || 0) > 7 * 24 * 3600000) {
        if (!SBLOAD[key]) {
          SBLOAD[key] = sbFull(key, p, tok, of)
            .catch(function (e) { if (!SBMEM[key] || SBMEM[key] === m) throw e; return sbRecover(key, p, tok, of, e); })
            .then(function (x) { return x.text; });
          var loaded = function () { delete SBLOAD[key]; };
          SBLOAD[key].then(loaded, loaded);
        }
        return SBLOAD[key];
      }
      if (SBSTALE[key]) {
        delete SBSTALE[key];
        var late = function () { return sbRefresh(key, p, tok, of); };
        return (SBBUSY[key] || Promise.resolve()).then(late, late).then(function (x) { return (x || SBMEM[key]).text; });
      }
      /* refused: said as "not allowed", never answered with the old copy */
      return sbRefresh(key, p, tok, of).then(function (x) { return (x || SBMEM[key] || m).text; }, function (e) { if (sbDenied(e)) throw e; return m.text; });
    });
  }
  function sbPart(key, text, segs) {
    var m = SBMEM[key]; if (!m) return null;
    if (m.objText !== text) { m.obj = JSON.parse(text); m.objText = text; }
    var v = m.obj; for (var i = 0; i < segs.length; i++) { if (v == null || typeof v !== 'object') return null; v = v[segs[i]]; }
    return v === undefined ? null : v;
  }
  function note(p, how, ms, err) { var L = R1.log; L.push({ at: new Date().toTimeString().slice(0, 8), what: p.slice(0, 60), how: how, ms: ms, error: err || '' }); if (L.length > 300) L.shift(); }
  function json(v, status, statusText, extra) {
    var h = { 'Content-Type': 'application/json' }; if (extra) for (var k in extra) h[k] = extra[k];
    return new Response(typeof v === 'string' ? v : JSON.stringify(v), { status: status || 200, statusText: statusText || '', headers: h });
  }
  function sbRead(url, of) {
    var u = new URL(url), q = u.searchParams, tok = q.get('auth') || '';
    var p = decodeURIComponent(u.pathname.replace(/\.json$/, '').replace(/^\/+/, ''));
    var body = { p_path: p, p_order_by: null, p_equal_to: null, p_limit_last: null };
    try { if (q.get('orderBy')) body.p_order_by = JSON.parse(q.get('orderBy')); if (q.get('equalTo')) body.p_equal_to = JSON.parse(q.get('equalTo')); } catch (e) {}
    if (q.get('limitToLast')) body.p_limit_last = Number(q.get('limitToLast'));
    var memoKey = JSON.stringify(body) + (q.get('shallow') || '');
    var M = R1.memo || (R1.memo = {});
    var whole = p && p.indexOf('/') < 0 && !body.p_order_by && !q.get('shallow');
    var hit = M[memoKey];
    if (!whole && hit && Date.now() - hit.t < 20000) return hit.p.then(function (x) { return json(x.text, x.status, x.statusText, { ETag: 'sb' }); });
    R1.reads++; R1.sbReads++;
    var part = !whole && !body.p_order_by && !q.get('shallow') && /^pt_baseDone\/[^/]+$/.test(p);
    var t0 = Date.now();
    var vp = whole ? sbWhole(p, tok, of)
      : part ? sbWhole('pt_baseDone', tok, of).then(function (t) {
          return SBOK[sbKey('pt_baseDone')] ? sbPart(sbKey('pt_baseDone'), t, p.split('/').slice(1)) : sbRpc('rt_get', body, tok, of);
        }, function (e) { if (sbDenied(e)) throw e; return sbRpc('rt_get', body, tok, of); })
      : sbRpc('rt_get', body, tok, of);
    vp.then(function () { note(p, whole ? 'whole' : part ? 'part' : 'read', Date.now() - t0); }, function (e) { note(p, 'read', Date.now() - t0, e.message); });
    var p0 = vp.then(function (v) {
      if (typeof v === 'string') return json(v, 200, '', { ETag: 'sb' });
      if (q.get('shallow') === 'true' && v && typeof v === 'object') { var o = {}; Object.keys(v).forEach(function (k) { o[k] = true; }); v = o; }
      return json(v === undefined ? null : v, 200, '', { ETag: 'sb' });
    }, function (e) {
      try { console.warn('[R1] ERP data refused the read of ' + p + ': ' + e.message); } catch (x) {}
      return json({ error: e.message }, /not an ERP sign-in|permission denied/.test(String(e.message)) ? 401 : 503, String(e.message).replace(/[^\x20-\x7e]/g, ' ').slice(0, 180));
    });
    if (!whole) {
      var keep = p0.then(function (r) { return r.clone().text().then(function (t) { if (!r.ok) delete M[memoKey]; return { text: t, status: r.status, statusText: r.statusText }; }); });
      keep.catch(function () { delete M[memoKey]; });
      M[memoKey] = { t: Date.now(), p: keep };
    }
    return p0;
  }

  /* ---- SAVES ---- */
  var ETAG = {}, ETN = 0;
  function hdrGet(init, name) {
    var h = init && init.headers; if (!h) return null;
    if (typeof h.get === 'function') return h.get(name);
    var ln = name.toLowerCase(); for (var k in h) if (String(k).toLowerCase() === ln) return h[k];
    return null;
  }
  function pushId() {
    var c = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz', t = Date.now(), s = '';
    for (var i = 0; i < 8; i++) { s = c.charAt(t % 64) + s; t = Math.floor(t / 64); }
    for (var j = 0; j < 12; j++) s += c.charAt(Math.floor(Math.random() * 64));
    return s;
  }
  function touched(paths) {
    R1.memo = {};
    paths.forEach(function (p) { var reg = String(p).split('/')[0]; if (reg) SBSTALE[sbKey(reg.indexOf('fs') === 0 ? 'fs' : reg)] = 1; });
  }
  /* THE SERVER DOOR SWITCH (28 Nov) — OFF unless set. When set, saves go to the R-one server (/erp/save), which checks
   * the sign-in and then saves; when not set, saves go straight to ERP data as before. Set by the build (window.__R1_DATA.door)
   * or, to try it on one browser, localStorage 'r1.door' = the server's address. Reads still go straight to ERP data for now. */
  var DOOR = String(C.door || (function () { try { return localStorage.getItem('r1.door') || ''; } catch (e) { return ''; } })()).replace(/\/+$/, '');
  R1.door = DOOR || null;
  function doorSave(changes, screen, tok, of) {
    return of(DOOR + '/erp/save', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ idToken: tok, changes: changes, screen: screen }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j || !j.ok) throw new Error('ERP server: ' + ((j && j.error) || 'no answer')); return j.saved; });
  }
  R1.sbSave = function (changes, screen, tok, of) {
    screen = screen || (C.app + ' ' + String(location.hash || '').slice(1, 30));
    return (DOOR ? doorSave(changes, screen, tok, of || R1.origFetch) : sbRpc('rt_save', { p_changes: changes, p_screen: screen }, tok, of || R1.origFetch))
      .then(function (n) { touched(changes.map(function (c) { return c.p; })); R1.saves += changes.length; return n; });
  };
  function sbWrite(url, method, init, of) {
    var u = new URL(url), tok = u.searchParams.get('auth') || '';
    var trimS = function (s) { return String(s).replace(/^\/+|\/+$/g, ''); };
    var base = trimS(decodeURIComponent(u.pathname.replace(/\.json$/, '')));
    var join = function (a, b) { return [a, b].filter(function (x) { return x !== ''; }).join('/'); };
    var body = null;
    try { body = init && init.body != null && init.body !== '' ? JSON.parse(String(init.body)) : null; }
    catch (e) { return Promise.resolve(json({ error: 'Invalid data; could not parse JSON' }, 400)); }
    var t = new Date().toISOString(), ch = [], answer = null;
    if (method === 'PUT') { if (base) ch.push({ k: body === null ? 'delete' : 'put', p: base, v: body, t: t }); answer = body; }
    else if (method === 'PATCH') { Object.keys(body || {}).forEach(function (k) { var p = join(base, trimS(k)), v = body[k]; if (p) ch.push({ k: 'patch', p: p, v: v === undefined ? null : v, t: t }); }); answer = body; }
    else if (method === 'DELETE') { if (base) ch.push({ k: 'delete', p: base, v: null, t: t }); answer = null; }
    else if (method === 'POST') { var id = pushId(); ch.push({ k: 'put', p: join(base, id), v: body, t: t }); answer = { name: id }; }
    ch = ch.filter(function (c) { return !/^pt_(sync|syncAudit|dataMeter)(\/|$)/.test(c.p); });   /* bookkeeping, not data */
    var ok = function () { return json(answer === undefined ? null : answer); };
    var fail = function (e) {
      /* 403 = not allowed (as Firebase's rules), 400 = refused as data (as Firebase answers a save that fails its checks);
       * either way the screen shows the error and nothing was saved. 503 = ERP data not reachable: try again. */
      var m = String((e && e.message) || e), st = /not an ERP sign-in|only an admin|API keys|permission denied/.test(m) ? 403 : /not saved/.test(m) ? 400 : 503;
      try { console.warn('[R1] ERP data did not take the save of ' + base + ': ' + m); } catch (x) {}
      return json({ error: m }, st, m.replace(/[^\x20-\x7e]/g, ' ').slice(0, 180));
    };
    var tag = hdrGet(init, 'if-match');
    if (tag && method === 'PUT') {
      if (!(tag in ETAG)) return Promise.resolve(json('{"error":"stale tag"}', 412));
      return sbRpc('rt_cas', { p_path: base, p_expect: ETAG[tag], p_next: body }, tok, of).then(function (r) {
        if (r === 'changed') return json('{"error":"ETag mismatch"}', 412);
        delete ETAG[tag]; touched([base]); R1.saves++; return ok();
      }, fail);
    }
    if (!ch.length) return Promise.resolve(ok());
    return R1.sbSave(ch, null, tok, of).then(ok, fail);
  }

  /* ---- preview only: nothing that changes the outside world ---- */
  var MSG = 'Test link (ERP data preview): this action is off here — nothing was sent.';
  function block(what) {
    R1.blocked++;
    try { console.warn('[R1 preview] stopped: ' + what); } catch (e) {}
    try {
      var t = document.getElementById('r1Toast');
      if (!t) { t = document.createElement('div'); t.id = 'r1Toast'; t.style.cssText = 'display:none;position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:2147483647;background:#7f1d1d;color:#fff;font:600 14px/1.4 system-ui,sans-serif;padding:10px 16px;border-radius:10px'; document.body.appendChild(t); }
      t.textContent = MSG; t.style.display = 'block'; clearTimeout(t._h); t._h = setTimeout(function () { t.style.display = 'none'; }, 4000);
    } catch (e) {}
    return Promise.reject(new Error(MSG));
  }
  R1.block = block;
  var BACKEND_GET_WRITES = /[?&](notify|shopSkuBuild|adState)=|[?&]repl=(primeSetup|primeStop|primeLiveSetup|primeTest|histbuild)(&|$)/;
  function previewStops(url, method, init) {
    if (/identitytoolkit\.googleapis\.com\/v1\/accounts:(signUp|update|delete|sendOobCode|setAccountInfo)/.test(url)) return 'login change';
    if (/script\.google(usercontent)?\.com/.test(url)) {
      if (method === 'GET' && /[?&]shopify=/.test(url)) return 'shopify-quiet';
      if (method !== 'GET' || BACKEND_GET_WRITES.test(url)) {
        try { var b = JSON.parse(String((init && init.body) || '')), only = function (re) { return Object.keys(b).every(function (k) { return re.test(k); }); };
          if (b && (b.mcf === 'preview' || b.mcf === 'status' || b.mcf === 'recent') && only(/^(mcf|order|mcfId|brand|key|idToken)$/)) return ''; } catch (e) {}
        return 'backend ' + method;
      }
    }
    return '';
  }

  var of = window.fetch;
  R1.origFetch = of;
  window.fetch = function (input, init) {
    var url = String((input && input.url) || input || '');
    var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    var rtdb = /firebasedatabase\.app|firebaseio\.com/.test(url);
    if (PREVIEW) {
      var stop = previewStops(url, method, init);
      if (stop === 'shopify-quiet') return Promise.resolve(json({ ok: false, error: 'Live Shopify is off on the test link' }));
      if (stop) return block(stop + ' ' + url.replace(/[?#].*$/, '').slice(0, 120));
    }
    if (rtdb && method !== 'GET' && method !== 'HEAD') return sbWrite(url, method, init, of);
    if (rtdb && method === 'GET') {
      if (!hdrGet(init, 'X-Firebase-ETag')) return sbRead(url, of);
      return sbRead(url, of).then(function (r) { return r.text().then(function (t) {
        var tg = 'sb' + (++ETN); try { ETAG[tg] = JSON.parse(t); } catch (e) {}
        return json(t, r.status, r.statusText, { ETag: tg });
      }); });
    }
    return of.apply(this, arguments);
  };

  if (PREVIEW) document.addEventListener('DOMContentLoaded', function () {
    var l = document.createElement('div');
    l.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:2147483647;background:#b45309;color:#fff;font:600 12px/1.3 system-ui,sans-serif;padding:6px 10px;border-radius:8px;pointer-events:none';
    l.textContent = 'TEST LINK · ERP data (Supabase) · saves go to ERP data only · ' + (C.sha || '');
    document.body.appendChild(l);
  });
})();
