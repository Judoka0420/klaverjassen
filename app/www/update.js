/* Self-update for the sideloaded Android app.
 *
 * Checks the published version.json from the latest GitHub Release on launch and when the app
 * comes back to the foreground, but ONLY on the welcome screen: installing replaces the app and
 * would end a running table (and a host's lobby, where friends may already be seated).
 *
 * A newer build is offered in a banner ("Install" / "Later"), never installed unasked.
 * Install shows download progress; a failed download offers Retry. The first time, Android
 * needs the "Install unknown apps" switch for Klaverjassen, so the banner explains that first.
 *
 * Everything is a no-op in a normal browser (Pages / `npm run serve`): there is no native
 * Updater plugin, so `Capacitor.isNativePlatform()` short-circuits it.
 */
(function () {
  var REPO = 'https://github.com/Judoka0420/klaverjassen';
  var VERSION_URL = REPO + '/releases/latest/download/version.json';
  var APK_URL = REPO + '/releases/latest/download/klaverjassen.apk';
  var THROTTLE_MS = 5 * 60 * 1000;   // don't re-fetch version.json more than once per 5 min

  var inFlight = false;
  var lastCheck = 0;
  var found = null;          // { name } of a newer build, once known
  var later = false;         // "Later" pressed: don't offer again until the app restarts
  var state = 'hidden';      // hidden | ready | permission | downloading | failed
  var waitingForSwitch = false;

  function nativeUpdater() {
    var C = window.Capacitor;
    if (!C || typeof C.isNativePlatform !== 'function' || !C.isNativePlatform()) return null;
    return (C.Plugins && C.Plugins.Updater) || null;
  }
  // index.html sets kjAtTable(): true from the moment a table (solo, host or join) exists.
  function atTable() { return typeof window.kjAtTable === 'function' && window.kjAtTable(); }

  /* ---------- banner ---------- */
  var bar = null;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function render(msg, actions, pct) {
    if (!bar) {
      bar = el('div', 'updbar');
      bar.setAttribute('role', 'status');
      document.body.appendChild(bar);
    }
    bar.innerHTML = '';
    var body = el('div', 'updmsg');
    body.appendChild(el('div', null, msg));
    if (pct !== undefined) {
      var track = el('div', 'updtrack');
      var fill = el('div', 'updfill' + (pct < 0 ? ' indet' : ''));
      if (pct >= 0) fill.style.width = pct + '%';
      track.appendChild(fill);
      body.appendChild(track);
    }
    bar.appendChild(body);
    if (actions && actions.length) {
      var row = el('div', 'updacts');
      actions.forEach(function (a) {
        var b = el('button', 'updbtn' + (a.primary ? ' primary' : ''), a.label);
        b.onclick = a.run;
        row.appendChild(b);
      });
      bar.appendChild(row);
    }
    bar.classList.add('show');
  }
  function hide() { if (bar) bar.classList.remove('show'); state = 'hidden'; }

  function dismiss() { later = true; hide(); }

  function showReady() {
    state = 'ready';
    render('Update ' + found.name + ' is ready.', [
      { label: 'Later', run: dismiss },
      { label: 'Install', primary: true, run: startInstall }
    ]);
  }
  function showPermission() {
    state = 'permission';
    render('Android will ask whether Klaverjassen may install updates. Turn on “Allow from this source”, then come back here.', [
      { label: 'Later', run: dismiss },
      { label: 'Open settings', primary: true, run: openSettings }
    ]);
  }
  function showFailed(reason) {
    state = 'failed';
    render(reason || 'The download didn’t finish. Check your internet connection and try again.', [
      { label: 'Later', run: dismiss },
      { label: 'Retry', primary: true, run: startInstall }
    ]);
  }

  /* ---------- actions ---------- */
  var listening = false;
  function listenProgress(U) {
    if (listening || typeof U.addListener !== 'function') return;
    listening = true;
    U.addListener('downloadProgress', function (d) {
      if (state !== 'downloading') return;
      var pct = d && typeof d.pct === 'number' ? d.pct : -1;
      render('Downloading update ' + found.name + (pct >= 0 ? ' · ' + pct + '%' : '…'), null, pct);
    });
  }

  async function startInstall() {
    var U = nativeUpdater();
    if (!U || !found) return;
    if (atTable()) { hide(); return; }
    try {
      var perm = typeof U.canInstall === 'function' ? await U.canInstall() : { allowed: true };
      if (!perm.allowed) { showPermission(); return; }
    } catch (e) { /* older native side: fall through, the plugin asks itself */ }
    state = 'downloading';
    listenProgress(U);
    render('Downloading update ' + found.name + '…', null, -1);
    try {
      await U.downloadAndInstall({ url: APK_URL });   // resolves when the system installer opens
      hide();
    } catch (e) {
      var m = (e && e.message) || '';
      if (m.indexOf('install-permission-required') >= 0) { showPermission(); return; }
      showFailed();
    }
  }

  async function openSettings() {
    var U = nativeUpdater();
    if (!U) return;
    waitingForSwitch = true;
    try { await U.openInstallSettings(); } catch (e) { waitingForSwitch = false; showFailed('Couldn’t open the settings. Open Settings › Apps › Klaverjassen › Install unknown apps.'); }
  }

  /* ---------- checking ---------- */
  async function check() {
    var U = nativeUpdater();
    if (!U || later) return;
    if (atTable()) { hide(); return; }
    if (found) {                                      // already known: just offer it again
      if (waitingForSwitch) { waitingForSwitch = false; startInstall(); return; }
      if (state === 'hidden') showReady();
      return;
    }
    if (navigator.onLine === false || inFlight) return;
    if (Date.now() - lastCheck < THROTTLE_MS) return;
    inFlight = true;
    try {
      var cur = await U.getCurrentVersion();          // { code, name }
      var resp = await U.httpGet({ url: VERSION_URL });
      var info = JSON.parse((resp && resp.body) || '{}');
      var remote = Number(info.versionCode || 0);
      var local = Number(cur && cur.code || 0);
      lastCheck = Date.now();
      if (remote > local) {
        found = { name: info.versionName || ('v' + remote) };
        if (!atTable() && !later) showReady();
      }
    } catch (e) {
      // Quiet by design (offline, GitHub hiccup). lastCheck isn't advanced, so the next
      // foreground retries.
      if (window.console) console.log('[update] ' + ((e && e.message) || e));
    } finally {
      inFlight = false;
    }
  }

  if (document.readyState !== 'loading') check();
  else document.addEventListener('DOMContentLoaded', check);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') check();
  });
  // index.html fires these when a table starts and when you're back on the welcome screen.
  document.addEventListener('kj:table', function () { if (state !== 'downloading') hide(); });
  document.addEventListener('kj:welcome', check);
})();
