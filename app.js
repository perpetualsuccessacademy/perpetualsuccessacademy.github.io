(function () {
  'use strict';
  const C = window.PSA, $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const OPT = ['A', 'B', 'C', 'D'];
  const SUBJECTS = Object.keys(window.SYLLABUS);
  // In the admin's "student view" every student record (practice, mistakes, saved, history…) lives in memory only
  // and is thrown away on exit, so nothing the admin does there is saved or mixed with the device's real data.
  const PV = { on: false, mem: {} }, PV_PASS = /^(tok|me|stok|staff|pub|theme|claim|installed|noteTs)$/;
  const store = {
    get(k, d) { if (PV.on && !PV_PASS.test(k)) return Object.prototype.hasOwnProperty.call(PV.mem, k) ? JSON.parse(PV.mem[k]) : d; try { const v = localStorage.getItem('psa_' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { if (PV.on && !PV_PASS.test(k)) { if (v === null || v === undefined) delete PV.mem[k]; else PV.mem[k] = JSON.stringify(v); return; } try { if (v === null || v === undefined) localStorage.removeItem('psa_' + k); else localStorage.setItem('psa_' + k, JSON.stringify(v)); } catch (e) { } }
  };
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  /** Shuffles questions but keeps each passage's questions together and in order (Comprehension, Cloze, Summary). */
  const shuffleQs = list => {
    const by = {}, units = [];
    list.forEach(q => { if (!q.pg) { units.push([q]); return; } if (!by[q.pg]) { by[q.pg] = []; units.push(by[q.pg]); } by[q.pg].push(q); });
    units.forEach(u => u.sort((x, y) => x.id < y.id ? -1 : 1));
    return [].concat(...shuffle(units));
  };
  /** Passage text: paragraphs kept, Cloze gap numbers like (3) made bold. */
  const psgHtml = t => esc(t).replace(/\((\d{1,2})\)/g, '<b class="gap">($1)</b>').split(/\n\s*\n|\n/).map(x => `<p>${x}</p>`).join('');
  const naira = n => '₦' + Number(n || 0).toLocaleString('en-NG');
  const intl = p => { const d = String(p).replace(/\D/g, ''); return d.startsWith('234') ? d : '234' + d.replace(/^0/, ''); };
  const wa = (phone, msg) => 'https://wa.me/' + intl(phone) + (msg ? '?text=' + encodeURIComponent(msg) : '');
  const showPhone = p => { const d = String(p).replace(/\D/g, '').slice(-10); return d.length === 10 ? '0' + d.slice(0, 3) + ' ' + d.slice(3, 6) + ' ' + d.slice(6) : String(p); };
  const FREE = window.FREE_QUESTIONS.map((q, i) => ({ id: 'F' + i, s: q[0], t: q[1], q: q[2], o: q[3], a: q[4], e: q[5] }));
  const LAGOS = 'Africa/Lagos';
  const fmtT = ms => new Date(ms).toLocaleString('en-NG', { timeZone: LAGOS, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
  const fmtHM = ms => new Date(ms).toLocaleTimeString('en-NG', { timeZone: LAGOS, hour: 'numeric', minute: '2-digit', hour12: true });
  const fmtD = v => new Date(typeof v === 'number' ? v : v + 'T12:00:00+01:00').toLocaleDateString('en-NG', { timeZone: LAGOS, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const lagosYmd = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: LAGOS, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms || Date.now()));
  const lagosHour = () => Number(new Intl.DateTimeFormat('en-GB', { timeZone: LAGOS, hour: '2-digit', hour12: false }).format(new Date()));
  const lagosMin = () => Number(new Intl.DateTimeFormat('en-GB', { timeZone: LAGOS, minute: '2-digit' }).format(new Date()));
  const daysTo = ymd => Math.ceil((new Date(ymd + 'T08:00:00+01:00') - Date.now()) / 86400000);
  const left = ms => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}h ${m}m` : m ? `${m} min` : `${s % 60}s`; };

  // ---------- state ----------
  const S = { pub: store.get('pub', null), tok: store.get('tok', null), me: store.get('me', null), stok: store.get('stok', null), staff: store.get('staff', null), home: null, joinItem: null };
  function settings() { return Object.assign({}, C.defaults, (S.pub && S.pub.settings) || {}); }

  function toast(msg, ms) { const t = $('toast'); t.textContent = msg; t.classList.remove('hide'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hide'), ms || 3200); }

  // ---------- API ----------
  async function api(action, data, who) {
    if (!C.apiUrl) throw new Error('offline');
    const body = Object.assign({ action }, data || {});
    if (who === 'member') { body.token = S.preview ? S.stok : S.tok; if (S.preview) body.asStudent = 1; }
    if (who === 'staff') body.token = S.stok;
    let d;
    if (C.apiUrl === 'demo') d = await window.PSA_DEMO.call(body);
    else { const r = await fetch(C.apiUrl, { method: 'POST', body: JSON.stringify(body) }); if (!r.ok) throw new Error('busy'); d = await r.json(); }
    if (d && d.auth === false) {
      if (who === 'staff') staffLogout(); else if (who === 'member') logout();
      toast(d.msg || 'Please log in again.');
    }
    return d;
  }
  /** For mock day: tries again quietly when the server is busy or the network blips. */
  async function apiRetry(action, data, who, tries, onWait) {
    let last = null;
    for (let i = 0; i < tries; i++) {
      try {
        const d = await api(action, data, who);
        if (d && (d.ok || d.auth === false || !(d.retry || /^Server error|busy|too many|timed out|lock/i.test(String(d.msg || ''))))) return d;
        last = d;
      } catch (e) { last = null; }
      if (i < tries - 1) { if (onWait) onWait(i + 1); await new Promise(r => setTimeout(r, Math.min(12000, 2000 * (i + 1)) + Math.random() * 1500)); }
    }
    if (last) return last;
    throw new Error('net');
  }
  const NET = 'Could not reach PSA. Check your internet and try again.';
  const OFF = 'The app is not connected to the PSA sheet yet.';
  const errMsg = e => e && e.message === 'offline' ? OFF : NET;

  async function loadPub() {
    if (!C.apiUrl) return;
    try { const d = await api('pub'); if (d.ok) { d.at = Date.now(); S.pub = d; store.set('pub', d); } } catch (e) { }
  }
  async function loadMe() {
    if (!S.tok) return null;
    try { const d = await api('me', {}, 'member'); if (d.ok) { S.me = d; if (!S.preview) store.set('me', d); setTimeout(pushKeep, 1500); } return d; } catch (e) { return null; }
  }
  function logout() { if (S.preview) { exitPreview(); return; } try { if (PUSH.os) { PUSH.os.logout(); PUSH.who = null; } } catch (e) { } try { WG.d = null; WG.view = 'list'; } catch (e) { } S.tok = null; S.me = null; store.set('tok', null); store.set('me', null); drawNav(); markTabs(); if (/^#(dash|practice|full|mock|me|library|tracker)/.test(location.hash)) location.hash = '#home'; }
  // Admin "student view": see the app exactly as a student with everything unlocked; nothing is saved as a student record.
  async function startPreview() {
    PV.on = true; PV.mem = {};
    S.preview = true; S.tok = 'preview'; S.me = null; NT.list = null;
    $('pvBar').classList.remove('hide'); document.body.classList.add('previewing');
    await loadMe(); drawNav(); location.hash = '#dash';
  }
  function exitPreview() {
    PV.on = false; PV.mem = {};
    S.preview = false; S.tok = store.get('tok', null); S.me = store.get('me', null); NT.list = null;
    $('pvBar').classList.add('hide'); document.body.classList.remove('previewing');
    drawNav(); markTabs(); location.hash = '#panel';
  }
  $('pvExit').onclick = exitPreview;
  function staffLogout() { if (S.preview) exitPreview(); S.stok = null; S.staff = null; store.set('stok', null); store.set('staff', null); drawNav(); if (location.hash === '#panel') location.hash = '#staff'; }
  const meV = () => (S.me && S.me.me) || null;

  // ---------- nav ----------
  function drawNav() {
    let items;
    if (S.stok && !S.preview) items = [['panel', S.staff && S.staff.role !== 'TUTOR' ? 'Admin' : 'Tutor panel'], ['home', 'Home'], ['news', 'News']];
    else if (S.tok) items = [['dash', 'Home'], ['practice', 'Practice'], ['full', 'Full CBT'], ['mock', 'PSA Mock'], ['library', 'Learn'], ['tracker', 'Progress'], ['news', 'News'], ['me', 'Me']];
    else items = [['home', 'Home'], ['free', 'Free test'], ['war', 'War Room'], ['champions', 'Champions'], ['news', 'News'], ['join', 'Join'], ['login', 'Log in']];
    $('nav').innerHTML = items.map(([h, l]) => `<a href="#${h}">${esc(l)}</a>`).join('');
    markNav();
  }
  function markNav() { const h = (location.hash || '#home').split('?')[0]; document.querySelectorAll('.nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === h)); }
  $('menuBtn').onclick = () => { if (S.tok) { openDrawer(); return; } const o = $('nav').classList.toggle('open'); $('menuBtn').setAttribute('aria-expanded', String(o)); };
  function openDrawer() {
    const me = meV(); if (!me) return;
    const L = [['dash', 'Home', 'home', 'c-or'], ['practice', 'Practice', 'book', 'c-or'], ['full', 'Full CBT mock', 'doc', 'c-bl'], ['mock', 'PSA Mock', 'trophy', 'c-pu'], ['notes', 'Detailed notes', 'note', 'c-gr'], ['library', 'Learn', 'cap', 'c-tl'],
      ['tracker', 'My progress', 'chart', 'c-tl'], ['war', 'War Room', 'bolt', 'c-rd'], ['board', 'Leaderboard', 'trophy', 'c-or'], ['timetable', 'Timetable', 'cal', 'c-gr'], ['books', 'PSA Books', 'books', 'c-sk'], ['videos', 'Video lessons', 'play', 'c-rd'], ['news', 'JAMB news', 'news', 'c-bl'], ['champions', 'Our champions', 'medal', 'c-yl'], ['join', 'Plans & renew', 'card', 'c-or'], ['me', 'My account', 'user', 'c-nv']];
    $('drawer').innerHTML = `<div class="dr-in" role="dialog" aria-modal="true" aria-label="Menu"><a class="dr-me" href="#me"><span class="dav">${avatarSvg(me.avatar, me.name, 44)}</span><span><b>${esc(me.name)}</b><small>${esc(planLabel(me))}</small></span><i>›</i></a>
      <nav class="dr-nav">${L.map(([k, t, ic, c]) => `<a href="#${k}" class="${location.hash.slice(1) === k ? 'on' : ''}"><span class="mic ${c}">${icon(ic)}</span>${esc(t)}</a>`).join('')}</nav>
      <div class="dr-foot"><label class="dr-row"><span class="mic c-nv">${icon(isDark() ? 'moon' : 'sun')}</span>Dark mode<span class="sw"><input type="checkbox" id="themeSw" ${isDark() ? 'checked' : ''} aria-label="Dark mode"><i></i></span></label>
      <button type="button" class="dr-row dr-out" data-drout><span class="mic c-rd">${icon('out')}</span>Log out</button><small>Perpetual Success Academy</small></div></div>`;
    $('drawer').classList.add('open'); document.body.classList.add('dr-lock');
  }
  function closeDrawer() { $('drawer').classList.remove('open'); document.body.classList.remove('dr-lock'); }
  $('drawer').addEventListener('click', e => {
    if (e.target.closest('[data-drout]')) { closeDrawer(); logout(); return; }
    if (e.target === $('drawer') || e.target.closest('a')) closeDrawer();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('drawer').classList.contains('open')) closeDrawer(); });
  document.addEventListener('click', e => { if (e.target.closest('[data-drawer]')) openDrawer(); });

  // ---------- router ----------
  const PAGES = ['home', 'login', 'join', 'dash', 'practice', 'full', 'free', 'exam', 'result', 'mock', 'tracker', 'books', 'videos', 'news', 'champions', 'staff', 'panel', 'me', 'library', 'notes', 'note', 'rapid', 'timetable', 'terms', 'board', 'war', 'wings'];
  const APP5 = ['practice', 'full', 'mock', 'me', 'tracker', 'result', 'library', 'books', 'board', 'wings'];
  const NEED_MEMBER = ['dash', 'practice', 'full', 'mock', 'me', 'library', 'notes', 'note', 'rapid', 'board', 'wings'];
  function route() {
    let p = (location.hash || '#home').slice(1).split('?')[0];
    if (!PAGES.includes(p)) p = 'home';
    if (EX && p !== 'exam') { location.hash = '#exam'; askSubmit(); return; }
    if (RP && RP.live && p !== 'rapid') { RP.live = false; clearInterval(RP.t); }
    if ((p === 'exam' && !EX) || (p === 'result' && !RES)) p = S.tok ? 'dash' : 'home';
    if (NEED_MEMBER.includes(p) && !S.tok) { p = 'login'; history.replaceState(null, '', '#login'); }
    if (p === 'panel' && !S.stok) { p = 'staff'; history.replaceState(null, '', '#staff'); }
    if (p === 'login' && S.tok) { p = 'dash'; history.replaceState(null, '', '#dash'); }
    if (p === 'staff' && S.stok) { p = 'panel'; history.replaceState(null, '', '#panel'); }
    { const sh = document.getElementById('bkSheet'); if (sh) sh.remove(); } // a book's details sheet never stays open on another page
    PAGES.forEach(x => $('p-' + x).classList.toggle('hide', x !== p));
    markNav(); markTabs(p);
    document.body.classList.toggle('on-dash', p === 'dash'); document.body.classList.toggle('on-app', APP5.includes(p)); document.body.classList.toggle('on-exam', p === 'exam'); document.body.classList.toggle('on-note', p === 'note'); document.body.classList.toggle('on-home', p === 'home');
    $('topLogin').classList.toggle('hide', !!S.tok || !!S.stok || p === 'login' || p === 'staff' || p === 'panel' || p === 'home');
    $('nav').classList.remove('open'); $('menuBtn').setAttribute('aria-expanded', 'false');
    $('timer').classList.toggle('hide', !(p === 'exam' && EX && EX.end));
    drawBanners(p);
    const draw = { home: drawHome, login: drawLogin, join: drawJoin, dash: drawDash, practice: drawPractice, full: drawFull, free: drawFree, mock: drawMock, tracker: drawTracker, books: drawBooks, videos: drawVideos, news: drawNews, champions: drawChampions, panel: drawPanel, me: drawMe, library: drawLibrary, notes: drawNotes, note: drawNote, rapid: drawRapid, timetable: drawTimetable, terms: drawTerms, board: drawBoard, war: drawWar, wings: drawWings }[p];
    if (draw) draw();
    window.scrollTo(0, 0);
  }
  addEventListener('hashchange', route);

  // ---------- messages, countdown, banners ----------
  function todayMessage() {
    const ymd = lagosYmd(), md = ymd.slice(5);
    const pm = (S.pub && S.pub.today === ymd && S.pub.messages) || [];
    const g = pm.find(m => m.type === 'GREETING'), mm = pm.find(m => m.type === 'MORNING');
    if (g) return { kind: 'greet', text: g.text };
    const st = settings();
    if (ymd >= st.utmeStart && ymd <= st.utmeEnd) return { kind: 'greet', text: 'UTME is on! Stay calm, arrive early, read every question carefully. PSA is proud of you. You will make it.' };
    if (window.PSA_DATED[ymd]) return { kind: 'greet', text: window.PSA_DATED[ymd] };
    if (window.PSA_HOLIDAYS[md]) return { kind: 'greet', text: window.PSA_HOLIDAYS[md] };
    if (mm) return { kind: 'morning', text: mm.text };
    const L = window.PSA_MORNING, day = Math.floor((new Date(ymd + 'T12:00:00Z') - new Date('2026-01-01T12:00:00Z')) / 86400000);
    return { kind: 'morning', text: L[((day % L.length) + L.length) % L.length] };
  }
  function msgHtml() {
    const m = todayMessage();
    return `<p class="kalam" style="margin:0;font-size:20px">${m.kind === 'greet' ? 'From all of us at PSA' : 'Today\'s word from PSA'}</p><p class="mt">${esc(m.text)}</p>`;
  }
  function countdownHtml() {
    const st = settings(), d = daysTo(st.utmeStart), jm = daysTo(st.jambMock);
    let main;
    if (d > 0) main = `<b>${d}</b><span>days to UTME 2027<br><small>Starts ${esc(fmtD(st.utmeStart))}</small></span>`;
    else if (lagosYmd() <= st.utmeEnd) main = `<span style="font-size:20px;font-weight:700">UTME 2027 is on. Best of luck!</span>`;
    else main = `<span style="font-weight:700">UTME 2027 is over. Well done, everyone.</span>`;
    let reg = '';
    if (st.regStart && st.regEnd) {
      const rs = daysTo(st.regStart), re = daysTo(st.regEnd);
      if (rs > 0) reg = `<em>UTME registration opens ${esc(fmtD(st.regStart))} (${rs} day${rs > 1 ? 's' : ''})</em>`;
      else if (re >= 0) reg = `<em>UTME registration is OPEN: closes ${esc(fmtD(st.regEnd))}${re > 0 ? ' (' + re + ' day' + (re > 1 ? 's' : '') + ' left)' : ' (today)'}</em>`;
    }
    return main + reg + (jm > 0 ? `<em>JAMB's optional mock: ${esc(fmtD(st.jambMock))} (${jm} days)</em>` : '') + `<em class="fine">If JAMB changes any date, PSA updates it here.</em>`;
  }
  function ytId(url) { const m = String(url).match(/(?:youtu\.be\/|v=|shorts\/|embed\/|live\/)([\w-]{6,})/); return m ? m[1] : ''; }
  /** Link attributes for a video: videos uploaded into the app play inside it, YouTube ones open YouTube. */
  function vidAttrs(v) { return v.drive ? `href="#videos" data-play="${esc(v.id)}"` : `href="${esc(v.url)}" target="_blank" rel="noopener"`; }
  function vidThumb(v) { const id = ytId(v.url); return v.drive ? `<img src="https://drive.google.com/thumbnail?id=${esc(v.drive)}&sz=w640" alt="" loading="lazy" onerror="this.remove()">` : id ? `<img src="https://i.ytimg.com/vi/${esc(id)}/hqdefault.jpg" alt="" loading="lazy">` : ''; }
  function drawBanners(p) {
    const z = $('bannerZone'), out = [];
    if (C.apiUrl === 'demo' && p !== 'exam') out.push(`<div class="banner demo"><span><b>DEMO</b> · Pretend data. Premium: <b>PSA/UTME/2027/0001</b> PIN <b>1234</b> · App: <b>0809 111 2222</b> PIN <b>5678</b> · Staff: <b>CEO</b> 999999, <b>AYODELE</b> 333333</span><button class="btn-cr sm" type="button" id="demoReset">Reset demo</button></div>`);
    if (p !== 'exam') {
      const v = S.pub && S.pub.videos && S.pub.videos[0];
      const seen = store.get('vidSeen', '');
      if (v && p !== 'dash' && !APP5.includes(p) && Date.now() - v.time < 3 * 86400000 && seen !== (v.drive || v.url)) out.push(`<div class="banner red"><span><b>New video:</b> ${esc(v.title)}</span><span><a class="btn btn-cr sm" ${vidAttrs(v)} data-vid="${esc(v.drive || v.url)}">Watch</a><button class="x" type="button" data-vid="${esc(v.drive || v.url)}" aria-label="Dismiss">×</button></span></div>`);
      const me = meV();
      const h = lagosHour(), mi = lagosMin();
      if (me && me.classActive && ((h === 22 && mi >= 45) || h === 23)) out.push(`<div class="banner nv"><span><b>Don't forget your night study tonight.</b> Quiet hours are golden hours.</span></div>`);
    }
    z.innerHTML = out.join('');
  }
  $('bannerZone').addEventListener('click', e => { if (e.target.id === 'demoReset') { store.set('tok', null); store.set('me', null); store.set('stok', null); store.set('staff', null); store.set('lastPay', null); store.set('pub', null); window.PSA_DEMO.reset(); } });
  $('bannerZone').addEventListener('click', e => { const t = e.target.closest('[data-vid]'); if (t) { store.set('vidSeen', t.dataset.vid); setTimeout(() => drawBanners('x'), 50); } });

  // ---------- home ----------
  function planCards(items, pickable) {
    const pr = settings().prices;
    const info = {
      APP: { name: 'App Access', price: pr.APP, tag: 'CBT + summary notes', pts: ['Pay once, use it till UTME ends', 'All summary notes, unlocked the moment you pay', 'Unlimited practice questions with explanations', 'Full 180-question CBT mocks', '60-second rapid fire, weak-topic finder', 'Weekly leaderboard and progress tracker'], star: true },
      CLASS: { name: 'Premium Class', price: pr.CLASS, tag: 'Live classes', pts: ['Classes Monday to Saturday, 7pm & 9pm', '2 months ' + naira(pr.CLASS2 || 11000) + ' · 3 months ' + naira(pr.CLASS3 || 16000), 'Reg number and PSA student ID', 'Biweekly PSA mock with ranking', 'Premium class videos', 'App Access is separate: ' + naira(pr.APP) + ' till UTME'] },
      CLASS_APP: { name: 'Premium + App', price: pr.CLASS_APP, tag: 'Class + app', pts: ['Everything in Premium Class', 'Plus full App Access: notes, practice and CBT', 'App at ' + naira(pr.APP_PREMIUM) + ' instead of ' + naira(pr.APP)], star: true },
      APP_PREMIUM: { name: 'Add App Access', price: pr.APP_PREMIUM, tag: 'Premium student rate', pts: ['All detailed summary notes', 'Practice in every topic and full CBT mocks', 'Runs on its own monthly date'] }
    };
    return items.map(k => {
      const i = info[k];
      return `<div class="plan ${i.star ? 'star' : ''} ${pickable && S.plan === k ? 'on' : ''}" ${pickable ? `role="button" tabindex="0" data-plan="${k}"` : ''}>
        <div class="ph"><span>${esc(i.tag)}</span>${i.star ? '<i>MOST POPULAR</i>' : ''}</div>
        <h3>${esc(i.name)}</h3><div class="pp">${naira(i.price)}<small>${k === 'APP' ? ' once · till UTME' : '/month'}</small></div>
        <ul>${i.pts.map(p => `<li>${esc(p)}</li>`).join('')}</ul>
        ${pickable ? `<span class="pick-ind">${S.plan === k ? '✓ Selected' : 'Tap to choose'}</span>` : `<a class="btn btn-or" href="#join" data-go="${k}">Choose</a>`}
      </div>`;
    }).join('');
  }
  let w6T = null;
  function drawHome() {
    $('heroActs').innerHTML = S.tok ? `<a class="btn btn-or" href="#dash">Go to My PSA</a><a class="btn w6-ghost" href="#practice">Practise now</a>` : `<a class="btn btn-or" href="#login" data-signup>Create free account</a><a class="btn w6-ghost" href="#login">I have an account</a>`;
    $('hmSticky').classList.add('hide');
    const st = settings(), dd = daysTo(st.utmeStart);
    $('hmDays').textContent = dd > 0 ? `UTME 2027 · ${dd} day${dd > 1 ? 's' : ''} to go` : lagosYmd() <= st.utmeEnd ? 'UTME 2027 is on' : 'UTME 2027 · results season';
    const tc = (S.pub && S.pub.topics) ? Object.values(S.pub.topics).reduce((a, n) => a + Number(n || 0), 0) : 0, qn = tc >= 1000 ? (Math.floor(tc / 100) * 100).toLocaleString('en-NG') + '+' : '3,400+';
    const top = window.CHAMPIONS.length ? Math.max(...window.CHAMPIONS.map(c => c[1])) : 0, n300 = window.CHAMPIONS.filter(c => c[1] >= 300).length;
    $('hmProof').innerHTML = `<b>${n300 || 13}</b> PSA students scored 300+ in 2025 · top score <b>${top || 349}</b>`;
    const sl = [
      ['doc', 'c-or', 'Practise every UTME topic', `${qn} questions with instant answers and explanations.`],
      ['chart', 'c-bl', 'JAMB-style CBT, out of 400', 'Timed like the real exam, then full corrections.'],
      ['cal', 'c-gr', 'Live classes at 7pm & 9pm', 'Learn with PSA tutors, Monday to Saturday.']
    ];
    $('w6Slides').innerHTML = sl.map(([ic, c, t, d], i) => `<div class="w6-slide" role="group" aria-label="${i + 1} of ${sl.length}"><span class="w6-art ${c}">${icon(ic)}<i></i><i></i></span><h1>${esc(t)}</h1><p>${esc(d)}</p></div>`).join('');
    $('w6Dots').innerHTML = sl.map((_, i) => `<button type="button" class="${i ? '' : 'on'}" data-w6="${i}" aria-label="Slide ${i + 1}"></button>`).join('');
    const tr = $('w6Slides');
    tr.onscroll = () => { const i = Math.round(tr.scrollLeft / tr.clientWidth); $('w6Dots').querySelectorAll('button').forEach((d, j) => d.classList.toggle('on', i === j)); };
    clearInterval(w6T);
    let reduce = false; try { reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { }
    if (!reduce) w6T = setInterval(() => { if (!document.body.contains(tr) || !(location.hash === '' || location.hash === '#home')) return; const i = Math.round(tr.scrollLeft / tr.clientWidth); tr.scrollTo({ left: ((i + 1) % sl.length) * tr.clientWidth, behavior: 'smooth' }); }, 4500);
    $('countdown').innerHTML = countdownHtml();
    $('plans').innerHTML = planCards(['APP', 'CLASS']);
    $('champHome').innerHTML = window.CHAMPIONS.slice(0, 5).map((c, i) => `<div class="h5-row"><span class="h5-pos p${i + 1}">${i + 1}</span><span class="h5-nm">${esc(c[0])}</span><b class="h5-sc">${c[1]}</b></div>`).join('');
    const news = (S.pub && S.pub.news) || [];
    $('homeNews').innerHTML = news.length ? `<div class="h5-head"><h2>Latest JAMB news</h2><a href="#news">All ›</a></div><div class="h5-list">${news.slice(0, 3).map(n => `<a class="h5-row h5-news" href="#news"><span class="mic c-sk">${icon('news')}</span><span class="h5-nm"><b>${esc(n.title)}</b><small>${n.time ? esc(fmtD(n.time)) : ''} · ${esc(n.source || 'PSA')}</small></span><i>›</i></a>`).join('')}</div>` : '';
    drawLeaderboard();
  }
  $('plans').addEventListener('click', e => { const a = e.target.closest('[data-go]'); if (a) { S.plan = a.dataset.go; S.joinItem = null; } });
  $('w6Dots').addEventListener('click', e => { const d = e.target.closest('[data-w6]'); if (!d) return; const tr = $('w6Slides'); tr.scrollTo({ left: Number(d.dataset.w6) * tr.clientWidth, behavior: 'smooth' }); });
  async function drawLeaderboard() {
    const el = $('lbHome');
    if (!C.apiUrl) { el.innerHTML = '<p class="note" style="padding:14px 16px;margin:0">The leaderboard shows here after our first biweekly mock.</p>'; return; }
    el.innerHTML = '<p class="note" style="padding:14px 16px;margin:0">Loading…</p>';
    try {
      const d = await api('leaderboard');
      if (d.mock) $('lbTitle').textContent = 'Top scores from ' + d.mock.title + '.';
      el.innerHTML = d.rows && d.rows.length ? d.rows.map((r, i) => `<div class="h5-row"><span class="h5-pos p${i + 1}">${i + 1}</span><span class="h5-nm">${esc(r.name)}</span><b class="h5-sc">${esc(r.total)}</b></div>`).join('') : '<p class="note" style="padding:14px 16px;margin:0">The leaderboard shows here after our first biweekly mock.</p>';
    } catch (e) { el.innerHTML = '<p class="note" style="padding:14px 16px;margin:0">Could not load the leaderboard.</p>'; }
  }

  // ---------- login ----------
  function drawLogin() {
    $('fpwDumsie').href = wa(C.contacts.ceo.phone, 'Hello Perpetual Success, I cannot log in to the PSA app. My name is ');
    acTab(S.wantSignup ? 'up' : 'in'); S.wantSignup = false;
  }
  function acTab(k) {
    $('acTabs').querySelectorAll('[data-ac]').forEach(b => b.classList.toggle('on', b.dataset.ac === k));
    $('emailForm').classList.toggle('hide', k !== 'in'); $('signForm').classList.toggle('hide', k !== 'up'); $('fpwForm').classList.add('hide');
  }
  $('acTabs').addEventListener('click', e => { const b = e.target.closest('[data-ac]'); if (b) acTab(b.dataset.ac); });
  document.addEventListener('click', e => { if (e.target.closest('[data-badges]')) setTimeout(() => { const el = $('meBadges'); if (el) el.scrollIntoView({ behavior: 'smooth' }); }, 300); });
  document.addEventListener('click', e => { if (e.target.closest('[data-signup]')) { S.wantSignup = true; if (location.hash === '#login') acTab('up'); } }, true);
  function loggedIn(d, go) {
    S.tok = d.token; store.set('tok', d.token); S.me = { me: d.me }; store.set('me', S.me);
    drawNav(); location.hash = go || '#dash';
  }
  $('emailForm').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('lgEmail').value.trim(), password = $('lgPass').value;
    if (!email || !password) { $('lgEErr').textContent = 'Enter your email and password.'; return; }
    $('lgEErr').textContent = 'Checking…';
    try {
      const d = await api('login', { email, password });
      if (!d.ok) { $('lgEErr').textContent = d.msg; return; }
      $('lgEErr').textContent = ''; $('lgPass').value = '';
      loggedIn(d);
    } catch (err) { $('lgEErr').textContent = errMsg(err); }
  });
  $('signForm').addEventListener('submit', async e => {
    e.preventDefault();
    const first = $('suFirst').value.trim(), last = $('suLast').value.trim(), email = $('suEmail').value.trim(), phone = $('suPhone').value.trim(), password = $('suPass').value;
    if (first.length < 2 || last.length < 2) { $('suErr').textContent = 'Type your first name and last name.'; return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { $('suErr').textContent = 'Type a correct email address.'; return; }
    if (phone.replace(/\D/g, '').length < 10) { $('suErr').textContent = 'Type your phone number, e.g. 0803 123 4567.'; return; }
    if (password.length < 6) { $('suErr').textContent = 'Choose a password of at least 6 characters.'; return; }
    $('suErr').textContent = 'Creating your account…';
    try {
      const d = await api('signup', { first, last, email, phone, password });
      if (!d.ok) { $('suErr').textContent = d.msg; return; }
      $('suErr').textContent = ''; $('suPass').value = '';
      toast('Welcome to PSA, ' + first + '!');
      loggedIn(d, d.me.appActive || d.me.classActive ? '#dash' : '#join');
    } catch (err) { $('suErr').textContent = errMsg(err); }
  });
  // ---------- forgot password: a code by email ----------
  function fpwShow(on) { $('fpwForm').classList.toggle('hide', !on); $('emailForm').classList.toggle('hide', on); if (on) { $('fpwStep1').classList.remove('hide'); $('fpwStep2').classList.add('hide'); $('fpwErr').textContent = ''; if ($('lgEmail').value.trim()) $('fpwEmail').value = $('lgEmail').value.trim(); } }
  $('fpwOpen').addEventListener('click', e => { e.preventDefault(); fpwShow(true); });
  $('fpwBack').addEventListener('click', e => { e.preventDefault(); fpwShow(false); });
  async function fpwSend() {
    const email = $('fpwEmail').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { $('fpwErr').textContent = 'Type the email you signed up with.'; return; }
    $('fpwErr').textContent = 'Sending…'; $('fpwSend').disabled = true;
    try {
      const d = await api('resetStart', { email });
      if (!d.ok) { $('fpwErr').textContent = d.msg; return; }
      $('fpwErr').textContent = ''; $('fpwSent').textContent = d.msg;
      $('fpwStep1').classList.add('hide'); $('fpwStep2').classList.remove('hide'); $('fpwCode').focus();
    } catch (err) { $('fpwErr').textContent = errMsg(err); } finally { $('fpwSend').disabled = false; }
  }
  $('fpwSend').addEventListener('click', fpwSend);
  $('fpwAgain').addEventListener('click', e => { e.preventDefault(); $('fpwStep1').classList.remove('hide'); $('fpwStep2').classList.add('hide'); });
  $('fpwForm').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('fpwEmail').value.trim(), code = $('fpwCode').value.replace(/\D/g, ''), password = $('fpwNew').value;
    if (code.length !== 6) { $('fpwErr').textContent = 'Type the 6-digit code from the email.'; return; }
    if (password.length < 6) { $('fpwErr').textContent = 'Choose a new password of at least 6 characters.'; return; }
    $('fpwErr').textContent = 'Saving…';
    try {
      const d = await api('resetFinish', { email, code, password });
      if (!d.ok) { $('fpwErr').textContent = d.msg; return; }
      $('fpwCode').value = ''; $('fpwNew').value = ''; $('fpwErr').textContent = '';
      toast('Password changed. Welcome back!'); loggedIn(d);
    } catch (err) { $('fpwErr').textContent = errMsg(err); }
  });
  function drawTerms() { $('trContacts').innerHTML = Object.values(C.contacts).map(c => `${esc(c.name)} (${esc(c.role)}): <a href="${wa(c.phone)}" target="_blank" rel="noopener">${esc(showPhone(c.phone))}</a>`).join('<br>'); }
  // ---------- join / pay ----------
  let payMonths = 1, paySubs = ['English'];
  function claim() { let c = store.get('claim', ''); if (!c) { c = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join(''); store.set('claim', c); } return c; }
  function joinItems() {
    const me = meV();
    if (S.joinItem && oneOff(S.joinItem)) return [S.joinItem];
    return ['APP', 'CLASS'];
  }
  function oneOff(it) { return /^(BOOK|NOTE):/.test(String(it || '')) || it === 'WINGS'; }
  function noteOf(it) { const id = String(it).slice(5); return (NT.list || []).find(n => n.id === id); }
  function appItem() { return 'APP'; }
  function itemLabel(it) {
    if (it === 'WINGS') return 'Wounds to Wings study guide';
    if (it.startsWith('NOTE:')) { const n = noteOf(it); return 'Topic note: ' + (n ? n.t : 'note'); }
    if (it.startsWith('BOOK:')) { const b = ((S.pub && S.pub.books) || []).find(x => 'BOOK:' + x.id === it); return b ? 'Book: ' + b.title : 'Book'; }
    return { APP: 'App Access', APP_PREMIUM: 'App Access (premium rate)', CLASS: 'Premium Class', CLASS_APP: 'Premium Class + App' }[it];
  }
  function itemPrice(it) {
    if (it === 'WINGS') return settings().prices.WINGS || 0;
    if (it.startsWith('NOTE:')) return settings().prices.NOTE || 2000;
    if (it.startsWith('BOOK:')) { const b = ((S.pub && S.pub.books) || []).find(x => 'BOOK:' + x.id === it); return b ? b.price : 0; }
    return settings().prices[it];
  }
  /** Premium Class has fixed 1, 2 and 3 month prices; everything else is price × months. */
  function itemTotal(it, months) {
    if (oneOff(it)) return itemPrice(it);
    const pr = settings().prices;
    if (it === 'CLASS') return months === 3 ? (pr.CLASS3 || 16000) : months === 2 ? (pr.CLASS2 || 11000) : pr.CLASS;
    return itemPrice(it); // App Access: once, till UTME ends
  }
  const paystackKey = () => settings().paystackKey || '';
  function drawJoin() {
    const last = store.get('lastPay', null);
    if (last && Date.now() - last.at < 10 * 86400000 && !last.done) { showPayStep2(last); return; }
    $('joinStep1').classList.remove('hide'); $('joinStep2').classList.add('hide');
    $('payDone').innerHTML = '';
    const pend = store.get('pendRef', null);
    if (S.tok && !S.preview && pend && Date.now() - pend.at < 2 * 86400000) verifyCard(pend.ref, 1, true);
    const items = joinItems();
    if (!items.includes(S.plan)) S.plan = items.length === 1 ? items[0] : (S.plan && items.includes(S.plan) ? S.plan : null);
    if (items[0] === 'WINGS') {
      $('joinPlans').innerHTML = `<div class="plan on"><div class="ph"><span>2027 UTME novel</span></div><h3>Wounds to Wings study guide</h3><div class="pp">${naira(itemPrice('WINGS'))}</div><ul><li>A clear summary of all 11 chapters</li><li>Questions on every chapter, with answers and explanations</li><li>Character list and a mixed test</li></ul></div>`;
    } else if (items[0].startsWith('NOTE:')) {
      const n = noteOf(items[0]);
      $('joinPlans').innerHTML = `<div class="plan on"><div class="ph"><span>Topic note</span></div><h3>${esc(n ? n.title : 'Topic note')}</h3><div class="pp">${naira(itemPrice(items[0]))}</div><ul><li>Full lesson with diagrams and solved UTME examples</li><li>Quick revision box and JAMB traps</li><li>Yours to read until your UTME</li></ul></div>`;
    } else if (items[0].startsWith('BOOK:')) {
      const b = ((S.pub && S.pub.books) || []).find(x => 'BOOK:' + x.id === items[0]);
      $('joinPlans').innerHTML = `<div class="plan on"><div class="ph"><span>${esc(b && b.series === 'Perpetual Materials' ? 'Perpetual Materials' + (b.subject ? ' · ' + b.subject : '') : 'PSA Book')}</span></div><h3>${esc(b ? b.title : 'Book')}</h3><div class="pp">${naira(b ? b.price : 0)}</div><p>${esc(b ? b.desc : '')}</p></div>`;
    } else $('joinPlans').innerHTML = planCards(items, true);
    const me = meV();
    if (me) { if (!$('payName').value) $('payName').value = me.name; if (!$('payPhone').value) $('payPhone').value = showPhone(me.phone); if (me.subjects && me.subjects.length === 4) paySubs = me.subjects.slice(); }
    // You need a PSA account to pay, so what you buy goes straight to your account.
    $('joinGate').innerHTML = S.tok ? '' : `<div class="card gate"><b>Create your free PSA account first.</b><p class="note">It takes one minute. Then pay and your App Access, summary notes or class starts at once.</p><div class="accrow"><a class="btn btn-or" href="#login" data-signup>Create free account</a><a class="btn btn-line" href="#login">I have an account</a></div></div>`;
    $('payForm').classList.toggle('hide', !S.tok);
    drawPayForm();
  }
  function drawPayForm() {
    const isBook = S.plan && oneOff(S.plan);
    $('payMonthsBox').classList.toggle('hide', isBook);
    $('payMonths').innerHTML = [1, 2, 3].map(n => `<button type="button" class="${n === payMonths ? 'on' : ''}" data-m="${n}">${n} month${n > 1 ? 's' : ''}</button>`).join('');
    const needSubs = S.plan === 'CLASS' || S.plan === 'CLASS_APP';
    $('paySubsBox').classList.toggle('hide', !needSubs);
    if (needSubs) drawSubs($('paySubs'), paySubs);
    const once = isBook || S.plan === 'APP';
    $('payTotal').innerHTML = S.plan ? `<span>${esc(itemLabel(S.plan))}${isBook ? '' : once ? ' · till UTME ends' : ' × ' + payMonths + ' month' + (payMonths > 1 ? 's' : '')}</span><b>${naira(itemTotal(S.plan, once ? 1 : payMonths))}</b>` : '<span>Choose a plan above</span>';
    $('payMonthsBox').classList.toggle('hide', once);
    const me = meV(), pk = paystackKey() && !S.preview;
    $('payStack').classList.toggle('hide', !pk);
    $('payBankBtn').textContent = pk ? 'Pay by bank transfer instead' : 'Continue to bank transfer';
    $('payBankBtn').className = pk ? 'btn-line' : 'btn-or';
    $('payEmailBox').classList.toggle('hide', !pk || !!(me && me.email));
  }
  $('joinPlans').addEventListener('click', e => { const p = e.target.closest('[data-plan]'); if (p) { S.plan = p.dataset.plan; $('joinPlans').innerHTML = planCards(joinItems(), true); drawPayForm(); } });
  $('joinPlans').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.plan) { e.preventDefault(); e.target.click(); } });
  $('payMonths').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) { payMonths = +b.dataset.m; drawPayForm(); } });
  subClick($('paySubs'), $('payErr'), () => paySubs, v => { paySubs = v; drawPayForm(); });
  $('payForm').addEventListener('submit', async e => {
    e.preventDefault();
    const name = $('payName').value.trim(), phone = $('payPhone').value.trim();
    if (!S.plan) { $('payErr').textContent = 'Choose a plan above.'; return; }
    if (name.length < 3) { $('payErr').textContent = 'Type your full name.'; return; }
    if (String(phone).replace(/\D/g, '').length < 10) { $('payErr').textContent = 'Type your phone number, e.g. 0803 123 4567.'; return; }
    const needSubs = S.plan === 'CLASS' || S.plan === 'CLASS_APP';
    if (needSubs && paySubs.length !== 4) { $('payErr').textContent = 'Pick English and 3 other subjects.'; return; }
    $('payErr').textContent = 'Saving…';
    try {
      const months = oneOff(S.plan) || S.plan === 'APP' ? 1 : payMonths;
      const d = await api('pay', { name, phone, item: S.plan, months, subjects: needSubs ? paySubs.join(',') : '', claim: claim() });
      if (!d.ok) { $('payErr').textContent = d.msg; return; }
      $('payErr').textContent = '';
      const last = { at: Date.now(), name, phone, item: S.plan, label: itemLabel(S.plan), months, amount: d.amount };
      store.set('lastPay', last); showPayStep2(last);
    } catch (err) { $('payErr').textContent = errMsg(err); }
  });
  // ---------- Paystack ----------
  async function paystackLib() {
    if (!window.PaystackPop) await new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://js.paystack.co/v2/inline.js'; sc.onload = res; sc.onerror = () => rej(new Error('Could not open Paystack. Check your internet and try again.')); document.head.appendChild(sc); });
    return window.PaystackPop;
  }
  $('payStack').addEventListener('click', async () => {
    if (!S.plan) { $('payErr').textContent = 'Choose a plan above.'; return; }
    const needSubs = S.plan === 'CLASS' || S.plan === 'CLASS_APP';
    if (needSubs && paySubs.length !== 4) { $('payErr').textContent = 'Pick English and 3 other subjects.'; return; }
    const me = meV(), email = (me && me.email) || $('payEmail').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { $('payErr').textContent = 'Type your email. Paystack sends your receipt there.'; return; }
    const btn = $('payStack'); btn.disabled = true; $('payErr').textContent = 'Opening Paystack…';
    try {
      const months = oneOff(S.plan) || S.plan === 'APP' ? 1 : payMonths;
      const d = await api('payInit', { item: S.plan, months, subjects: needSubs ? paySubs.join(',') : '', email }, 'member');
      if (!d.ok) { $('payErr').textContent = d.msg; return; }
      const Pop = await paystackLib();
      store.set('pendRef', { ref: d.ref, at: Date.now() });
      $('payErr').textContent = '';
      new Pop().newTransaction({
        key: d.key, email: d.email, amount: Math.round(d.amount * 100), currency: 'NGN', reference: d.ref,
        onSuccess: () => verifyCard(d.ref, 1),
        onCancel: () => { $('payErr').textContent = 'Payment not finished. You can try again.'; }
      });
    } catch (err) { $('payErr').textContent = errMsg(err); } finally { btn.disabled = false; }
  });
  async function verifyCard(ref, n, quiet) {
    if (!quiet) $('payDone').innerHTML = '<p class="note">Confirming your payment…</p>';
    try {
      const d = await api('payVerify', { ref }, 'member');
      if (!d.ok) { if (!quiet) $('payDone').innerHTML = `<p class="err">${esc(d.msg)}</p>`; return; }
      if (d.state === 'pending') {
        if (n < 6) { setTimeout(() => verifyCard(ref, n + 1, quiet), 3000); return; }
        if (!quiet) $('payDone').innerHTML = `<div class="pend"><b>Paystack is still confirming.</b> Open this page again in a few minutes; it checks by itself.</div>`;
        return;
      }
      if (d.state === 'failed') { store.set('pendRef', null); if (!quiet) $('payDone').innerHTML = `<p class="err">That payment did not go through. You can try again.</p>`; return; }
      store.set('pendRef', null);
      if (d.token) { S.tok = d.token; store.set('tok', d.token); }
      S.me = Object.assign({}, S.me, { me: d.me }); store.set('me', S.me); drawNav();
      const what = itemLabel(d.item) + (oneOff(d.item) ? '' : d.item === 'APP' ? ' (till UTME ends)' : ' (' + d.months + ' month' + (d.months > 1 ? 's' : '') + ')');
      const isClass = d.item === 'CLASS' || d.item === 'CLASS_APP';
      const ceo = C.contacts.ceo;
      const msg = `Hello Perpetual Success, I've made payment for PSA ${what} through Paystack.\nName: ${d.me.name}\nPhone: ${showPhone(d.me.phone)}\nAmount: ${naira(d.amount)}\nReference: ${ref}`;
      $('payDone').innerHTML = `<div class="okbox"><b>Payment confirmed: ${esc(what)}</b>
        ${isClass ? `<p>Welcome to the Premium Class! Your reg number is <b>${esc(d.me.id)}</b>. Now message Perpetual Success on WhatsApp so you're added to the class.</p><a class="btn btn-or" style="width:100%" href="${wa(ceo.phone, msg)}" target="_blank" rel="noopener">I've made payment · Message Perpetual Success</a>` : `<p>${/^BOOK:/.test(d.item) ? 'Your book is ready in Books.' : 'Everything is unlocked now, summary notes included.'}</p><a class="btn btn-or" style="width:100%" href="${/^BOOK:/.test(d.item) ? '#books' : '#dash'}">Start now</a>`}</div>`;
      $('payDone').scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (err) { if (!quiet) $('payDone').innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; }
  }
  function showPayStep2(last) {
    $('joinStep1').classList.add('hide'); $('joinStep2').classList.remove('hide');
    $('payAmt').textContent = naira(last.amount);
    $('payWhat').textContent = last.label + (oneOff(last.item) ? '' : last.item === 'APP' ? ' · till UTME ends' : ' · ' + last.months + ' month' + (last.months > 1 ? 's' : ''));
    $('payBank').innerHTML = bankRows();
    $('payWa').href = wa(C.contacts.ceo.phone, `Hello Perpetual Success, I just paid ${naira(last.amount)} for PSA ${last.label}${oneOff(last.item) ? '' : last.item === 'APP' ? ' (till UTME ends)' : ' (' + last.months + ' month' + (last.months > 1 ? 's' : '') + ')'}.\nName: ${last.name}\nPhone: ${last.phone}\nMy receipt is attached.`);
    const clsMsg = `Hello Perpetual Success, I've made payment of ${naira(last.amount)} by bank transfer for the PSA ${last.label}${oneOff(last.item) ? '' : last.item === 'APP' ? ' (till UTME ends)' : ' (' + last.months + ' month' + (last.months > 1 ? 's' : '') + ')'}.\nName: ${last.name}\nPhone: ${last.phone}`;
    $('payCeo').innerHTML = last.item === 'CLASS' || last.item === 'CLASS_APP' ? `<a class="btn btn-line" style="width:100%;margin-top:8px" href="${wa(C.contacts.ceo.phone, clsMsg)}" target="_blank" rel="noopener">Also tell Perpetual Success you've paid</a>` : '';
    $('payStatus').innerHTML = C.apiUrl === 'demo' ? `<button class="btn-line sm" type="button" id="demoTick">Demo only: tick the box as Miss Dumsie</button>` : '';
    if ($('demoTick')) $('demoTick').onclick = () => { window.PSA_DEMO.tick(last.name); toast('Ticked. Now tap "Check my payment".'); };
  }
  function bankRows() {
    return [['Account name', C.bank.name], ['Account number', C.bank.number], ['Bank', C.bank.bank]].map(([k, v]) => `<div><span>${k}</span><b>${esc(v)}</b>${k === 'Account number' ? `<button class="copy" type="button" data-copy="${esc(v)}">Copy</button>` : ''}</div>`).join('');
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-copy]'); if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.copy); toast('Copied: ' + b.dataset.copy); } catch (err) { toast(b.dataset.copy); }
  });
  $('payBack').onclick = () => { store.set('lastPay', null); drawJoin(); };
  $('payCheck').onclick = async () => {
    const last = store.get('lastPay', null); if (!last) return;
    $('payStatus').innerHTML = '<p class="note">Checking…</p>';
    try {
      const d = await api('checkPay', { phone: last.phone, claim: claim() });
      if (!d.ok) { $('payStatus').innerHTML = `<p class="err">${esc(d.msg)}</p>`; return; }
      if (d.status === 'pending') { $('payStatus').innerHTML = `<div class="pend"><b>Not confirmed yet.</b> PSA will confirm once the payment is seen. Check again in a little while.</div>`; return; }
      last.done = true; store.set('lastPay', last);
      if (S.tok && !S.preview) {
        $('payStatus').innerHTML = `<div class="okbox"><b>Payment confirmed</b><p style="margin:6px 0 10px">Your access is open on your account.</p><button class="btn-or" type="button" id="payLogin" style="width:100%">Go to my dashboard</button></div>`;
        $('payLogin').onclick = async () => { await loadMe(); store.set('lastPay', null); drawNav(); location.hash = '#dash'; };
      } else if (d.hasAccount) {
        $('payStatus').innerHTML = `<div class="okbox"><b>Payment confirmed</b><p style="margin:6px 0 10px">Your access is open. Log in with your email and password.</p><a class="btn btn-or" href="#login" id="payLogin" style="width:100%">Log in</a></div>`;
        $('payLogin').onclick = () => store.set('lastPay', null);
      } else {
        $('payStatus').innerHTML = `<div class="okbox"><b>Payment confirmed</b><p style="margin:6px 0 10px">Now create your PSA account with the same phone number (<b>${esc(showPhone(last.phone))}</b>). What you paid for will be there as soon as you sign up.</p><a class="btn btn-or" href="#login" id="payLogin" style="width:100%">Create my account</a></div>`;
        $('payLogin').onclick = () => { store.set('lastPay', null); store.set('signupPhone', last.phone); setTimeout(() => { const t = document.querySelector('#acTabs [data-ac="up"]'); if (t) t.click(); if ($('suPhone') && !$('suPhone').value) $('suPhone').value = last.phone; }, 400); };
      }
    } catch (err) { $('payStatus').innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; }
  };

  // ---------- subject picker ----------
  function drawSubs(el, picked) {
    el.innerHTML = SUBJECTS.map(s => `<button type="button" class="sub ${picked.includes(s) ? 'on' : ''}" data-s="${esc(s)}"><span class="tk">${picked.includes(s) ? '✓' : ''}</span>${esc(s)}${s === 'English' ? ' (compulsory)' : ''}</button>`).join('');
  }
  function subClick(box, err, get, set) {
    box.addEventListener('click', e => {
      const b = e.target.closest('.sub'); if (!b || b.dataset.s === 'English') return;
      let picked = get().slice(); const s = b.dataset.s;
      if (picked.includes(s)) picked = picked.filter(x => x !== s);
      else if (picked.length < 4) picked.push(s);
      else { err.textContent = 'Only 3 subjects besides English. Untick one first.'; return; }
      err.textContent = ''; set(picked); drawSubs(box, picked);
    });
  }

  // ---------- avatars ----------
  const AV = {
    a1: ['#f7580e', '<circle cx="32" cy="32" r="5" fill="#fff"/><ellipse cx="32" cy="32" rx="20" ry="8" fill="none" stroke="#fff" stroke-width="3"/><ellipse cx="32" cy="32" rx="20" ry="8" fill="none" stroke="#fff" stroke-width="3" transform="rotate(60 32 32)"/><ellipse cx="32" cy="32" rx="20" ry="8" fill="none" stroke="#fff" stroke-width="3" transform="rotate(-60 32 32)"/>'],
    a2: ['#0c1c46', '<path d="M26 14h12M28 14v14L17 46a4 4 0 0 0 3.5 6h23a4 4 0 0 0 3.5-6L36 28V14" fill="none" stroke="#ffce26" stroke-width="3.5" stroke-linejoin="round"/><path d="M22 42h20l3 6H19z" fill="#ffce26"/>'],
    a3: ['#1c8c40', '<path d="M18 46C18 26 30 16 48 16c0 20-10 32-30 30z" fill="#fff"/><path d="M18 46L38 26" stroke="#1c8c40" stroke-width="3"/>'],
    a4: ['#7a2fbf', '<path d="M14 18h15a5 5 0 0 1 5 5v25a4 4 0 0 0-4-4H14zM50 18H35a5 5 0 0 0-1 0v30a4 4 0 0 1 4-4h12z" fill="#fff"/>'],
    a5: ['#cf2026', '<path d="M32 12l6 13 14 2-10 10 2 14-12-7-12 7 2-14-10-10 14-2z" fill="#ffce26"/>'],
    a6: ['#0b7a8f', '<path d="M32 12a14 14 0 0 1 8 25v5H24v-5a14 14 0 0 1 8-25z" fill="#ffce26"/><rect x="25" y="45" width="14" height="4" rx="2" fill="#fff"/><rect x="27" y="51" width="10" height="3" rx="1.5" fill="#fff"/>'],
    a7: ['#16141a', '<path d="M14 44l4-22 10 10 4-14 4 14 10-10 4 22z" fill="#ffce26"/><rect x="14" y="46" width="36" height="5" rx="2" fill="#f7580e"/>'],
    a8: ['#d9467a', '<path d="M40 12l6 6-26 26-8 2 2-8z" fill="#fff"/><path d="M36 16l6 6" stroke="#d9467a" stroke-width="3"/><path d="M14 52h36" stroke="#fff" stroke-width="3" stroke-linecap="round"/>']
  };
  function avatarSvg(id, name, size) {
    size = size || 64;
    const a = AV[id];
    if (a) return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true"><rect width="64" height="64" rx="32" fill="${a[0]}"/>${a[1]}</svg>`;
    const ini = String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
    return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true"><rect width="64" height="64" rx="32" fill="#22366f"/><text x="32" y="40" text-anchor="middle" font-family="-apple-system,Segoe UI,Roboto,Arial,sans-serif" font-weight="700" font-size="22" fill="#ffb38a">${esc(ini)}</text></svg>`;
  }
  function pickAvatar() {
    const me = meV(); if (!me) return;
    $('modalH').textContent = 'Choose your avatar';
    $('modalTxt').innerHTML = `<div class="avgrid">${['', ...Object.keys(AV)].map(k => `<button type="button" data-av="${k}" class="${me.avatar === k ? 'on' : ''}" aria-label="${k ? 'Avatar ' + k.slice(1) : 'Your initials'}">${avatarSvg(k, me.name, 56)}</button>`).join('')}</div>`;
    $('modalRow').innerHTML = '<button class="btn-line" type="button" data-close>Close</button>';
    $('modal').classList.remove('hide');
  }
  $('modal').addEventListener('click', async e => {
    if (e.target.closest('[data-close]') || e.target.id === 'modal') { closeModal(); return; }
    const b = e.target.closest('[data-av]'); if (!b) return;
    const k = b.dataset.av; const me = meV(); me.avatar = k; store.set('me', S.me); closeModal(); if (location.hash.startsWith('#me')) drawMe(); else drawDash();
    try { await api('avatar', { avatar: k }, 'member'); } catch (err) { }
  });
  function closeModal() { $('modal').classList.add('hide'); resetModal(); }
  function resetModal() {
    $('modalH').textContent = 'Submit your exam?';
    $('modalRow').innerHTML = '<button class="btn-line" id="modalNo" type="button">Go back</button><button class="btn-or" id="modalYes" type="button" style="background:var(--bad)">Yes, submit</button>';
    $('modalNo').onclick = () => closeModal(); $('modalYes').onclick = () => finish(true);
  }
  const REP_REASONS = ['Wrong answer', 'Typo or spelling', 'Picture or diagram unclear', 'Question unclear', 'Something else'];
  /** "Report this question": a reason, an optional note, sent to the tutors' list in Admin → Question bank. */
  function reportBox(qid, subj, where) {
    if (!qid) return;
    if (!S.tok) { toast('Sign in to report a question.'); return; }
    confirmBox('Report this question', `<p class="note">What is wrong? A tutor will check it and fix it.</p><div class="repr">${REP_REASONS.map((r, i) => `<label class="repc"><input type="radio" name="repR" value="${esc(r)}" ${i === 0 ? 'checked' : ''}><span>${esc(r)}</span></label>`).join('')}</div><label class="f" for="repNote">Details (optional)</label><textarea id="repNote" rows="3" maxlength="400" placeholder="e.g. The answer should be B because…"></textarea>`, 'Send report', async () => {
      const reason = (document.querySelector('input[name="repR"]:checked') || {}).value || 'Something else', note = ($('repNote') || {}).value || '';
      try { const r = await api('report', { qid, reason, note, where: where || 'practice', subject: subj || '' }, 'member'); toast(r.ok ? (r.preview ? 'Student view: report not sent.' : r.already ? 'Report updated. Thank you!' : 'Thank you! A tutor will check it.') : (r.msg || 'Could not send the report.'), 4000); } catch (err) { toast(NET); }
    });
  }
  document.addEventListener('click', e => { const b = e.target.closest('[data-rq]'); if (!b) return; e.preventDefault(); reportBox(b.dataset.rq, b.dataset.rs, b.dataset.rw); });
  function confirmBox(title, html, yes, onYes) {
    $('modalH').textContent = title; $('modalTxt').innerHTML = html;
    $('modalRow').innerHTML = `<button class="btn-line" type="button" data-close>Cancel</button><button class="btn-or" type="button" id="cfYes">${esc(yes)}</button>`;
    $('modal').classList.remove('hide');
    $('cfYes').onclick = () => { closeModal(); onYes(); };
  }

  // ---------- app shell: theme, tab bar, icons ----------
  const ICONS = {
    book: '<path d="M2 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H2zM22 5h-7a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h8z"/>',
    doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h4"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6v4H9z"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    redo: '<path d="M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5"/><path d="M9.5 9.5l5 5M14.5 9.5l-5 5"/>',
    home: '<path d="M4 11l8-7 8 7v9h-5v-6h-6v6H4z"/>',
    cap: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5"/>',
    medal: '<circle cx="12" cy="15" r="5"/><path d="M8.5 11L6 3h4l2 4 2-4h4l-2.5 8"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    books: '<path d="M4 4h4v16H4zM10 4h4v16h-4zM16.5 5l3-.8 3.2 15-3 .8z"/>',
    play: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M10 9l5 3-5 3z"/>',
    news: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-4 0M7 9h7M7 13h7M7 16h4"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19M6 15h4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
    phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18h3"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    out: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    note: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 11h7M9 14.5h7M9 18h4"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    check: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8 12l3 3 5-6"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0"/>',
    grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>'
  };
  const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k] || ''}</svg>`;
  const isDark = () => document.documentElement.dataset.theme === 'dark';
  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', t === 'dark' ? '#070d1f' : '#f7580e');
    document.querySelectorAll('[data-theme-toggle]').forEach(b => { b.innerHTML = icon(t === 'dark' ? 'sun' : 'moon'); b.setAttribute('aria-pressed', String(t === 'dark')); });
    const sw = document.getElementById('themeSw'); if (sw) sw.checked = t === 'dark';
  }
  function toggleTheme() { const t = isDark() ? 'light' : 'dark'; store.set('theme', t); applyTheme(t); }
  (function initTheme() {
    let t = store.get('theme', null);
    if (t !== 'dark' && t !== 'light') t = 'dark';
    applyTheme(t);
  })();
  document.addEventListener('click', e => { if (e.target.closest('[data-theme-toggle]')) toggleTheme(); });
  document.addEventListener('change', e => { if (e.target.id === 'themeSw') { store.set('theme', e.target.checked ? 'dark' : 'light'); applyTheme(e.target.checked ? 'dark' : 'light'); } });
  function markTabs(p) {
    p = p || (location.hash || '#home').slice(1).split('?')[0];
    const show = !!S.tok && p !== 'exam' && !(p === 'rapid' && RP && RP.live) && NEED_MEMBER.concat(['tracker', 'books', 'videos', 'news', 'result', 'join', 'champions', 'timetable', 'terms', 'board', 'war']).includes(p);
    $('tabbar').classList.toggle('hide', !show);
    document.body.classList.toggle('has-tabs', show);
    const tab = { dash: 'dash', board: 'dash', war: 'dash', practice: 'practice', tracker: 'practice', full: 'full', mock: 'full', result: 'full', library: 'library', books: 'library', videos: 'library', news: 'library', notes: 'library', note: 'library', rapid: 'library', timetable: 'library', me: 'me' }[p];
    document.querySelectorAll('#tabbar a').forEach(a => { const on = a.dataset.tb === tab; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  }
  function planLabel(me) {
    if (me.type === 'PREMIUM') return me.classActive ? (me.appActive ? 'PREMIUM + APP' : 'PREMIUM CLASS') : 'PREMIUM · EXPIRED';
    if (me.type === 'APP') return me.appActive ? 'APP ACCESS' : 'APP · EXPIRED';
    return 'FREE ACCOUNT';
  }
  const GOAL = 30;
  function todayCount() { const t = store.get('todayQ', { d: '', n: 0 }); return t.d === lagosYmd() ? t.n : 0; }
  const HERO_LINES = ['one topic today beats ten tomorrow.', 'your 300+ is built one question at a time.', 'small daily wins add up by exam day.', 'practise today like it is the real exam.', 'steady work beats last-minute cramming.', 'fix one weak topic today.', 'every question you get wrong now is one you won\'t miss in the hall.'];
  function heroHtml() {
    const st = settings(), d = daysTo(st.utmeStart), me = meV() || { name: '' };
    let when = ''; try { when = new Date(st.utmeStart + 'T00:00:00').toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short' }); } catch (e) { }
    const live = d <= 0 && lagosYmd() <= st.utmeEnd;
    const num = d > 0 ? String(d) : live ? 'ON' : '✓', unit = d > 0 ? (d > 1 ? 'DAYS' : 'DAY') : live ? 'NOW' : 'DONE';
    const label = d > 0 ? d + ' day' + (d > 1 ? 's' : '') + ' to UTME' + (when ? ' · ' + when : '') : live ? 'UTME is on' : 'UTME is done';
    const first = String(me.name || '').split(' ')[0];
    const day = Math.floor(new Date(lagosYmd() + 'T12:00:00Z').getTime() / 86400000);
    const line = d > 0 ? (first ? first + ', ' : '') + HERO_LINES[day % HERO_LINES.length] : live ? 'Stay calm. You are ready.' : 'Well done. Check your result.';
    const n = todayCount(), pc = Math.min(100, Math.round(n / GOAL * 100));
    return `<div class="h8-hero"><div class="h8-ht">
        <div class="h8-tx"><small>${esc(label)}</small><b>${esc(line)}</b></div>
        </div>
      <a class="h8-goal" href="#practice"><span>${n >= GOAL ? 'Today\'s goal done ✓' : 'Today\'s goal'}</span><em>${n}/${GOAL}</em><i class="h8-bar"><i style="width:${pc}%"></i></i><span class="h8-go">Practise ›</span></a></div>`;
  }
  function duoHtml(me) {
    const mocks = store.get('history', []).filter(h => h.mode === 'full').length, sk = practiceStreak().n, lock = !me.appActive;
    return `<a class="h8-t t-yl" href="#practice"><span class="mic">${icon('bolt')}</span><span><b>${sk}</b><small>Day streak ›</small></span></a>
      <a class="h8-t t-gr" href="${lock ? '#join' : '#full'}" ${lock ? `data-renew="${appItem()}"` : ''}><span class="mic">${icon('doc')}</span><span><b>${mocks}</b><small>CBT mocks ›</small></span></a>`;
  }
  function statChips() {
    const ts = store.get('tstat', {}), answered = Object.values(ts).reduce((a, v) => a + (v.n || 0), 0), right = Object.values(ts).reduce((a, v) => a + (v.c || 0), 0);
    const mocks = store.get('history', []).filter(h => h.mode === 'full').length;
    const sk = practiceStreak().n;
    return [[answered.toLocaleString('en-NG'), 'Questions', 'c-or', 'book'], [answered ? Math.round(right / answered * 100) + '%' : '–', 'Accuracy', 'c-gr', 'target'], [sk, 'Day streak', 'c-rd', 'bolt'], [mocks, 'CBT mocks', 'c-bl', 'doc']]
      .map(([v, l, c, ic]) => `<a class="d5-stat" href="#tracker"><span class="mic ${c}">${icon(ic)}</span><b>${esc(String(v))}</b><small>${esc(l)}</small></a>`).join('');
  }
  // ---------- dashboard slides (banners from Admin, plus automatic ones) ----------
  let slideT = null;
  function drawSlides() {
    const box = $('dSlides'); if (!box) return;
    const sl = [], me = meV(), m = todayMessage();
    const word = String(m.text || '').replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, '');
    const wb = $('dWord'); if (wb) wb.innerHTML = word ? `<div class="h8-word"><small>${m.kind === 'greet' ? 'From all of us at PSA' : "Today's word"}</small><p>${esc(word)}</p></div>` : '';
    if (me && !me.classActive && store.get('promoDay', '') !== lagosYmd()) { const pr = settings().prices; sl.push({ c: 'promo', k: 'Ongoing', t: 'Premium Class is on. Join today!', x: 'Live classes Monday to Saturday, 7pm & 9pm. From ' + naira(pr.CLASS) + ' a month.', link: '#join', btn: 'Enrol now', renew: 'CLASS' }); }
    ((S.pub && S.pub.banners) || []).forEach(b => sl.push({ c: b.color || 'or', t: b.title, x: b.text, link: b.link, btn: b.link ? 'Open' : '' }));
    clearInterval(slideT);
    if (!sl.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="slides" id="slideTrack">${sl.map(s => `<div class="slide s-${esc(s.c)}">${s.k ? `<small class="sk">${s.c === 'promo' ? '<i></i>' : ''}${esc(s.k)}</small>` : ''}${s.t ? `<b>${esc(s.t)}</b>` : ''}${s.x ? `<p>${esc(s.x)}</p>` : ''}${s.btn ? `<div class="srow"><a class="btn ${s.c === 'promo' ? 'btn-or' : 'btn-cr'} sm" href="${esc(s.link)}" ${s.renew ? `data-renew="${esc(s.renew)}"` : ''} ${/^https?:/.test(s.link) ? 'target="_blank" rel="noopener"' : ''}>${esc(s.btn)}</a>${s.c === 'promo' ? '<button type="button" class="lnk" data-promox>Later</button>' : ''}</div>` : ''}</div>`).join('')}</div>${sl.length > 1 ? `<div class="sdots">${sl.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}`;
    const tr = $('slideTrack');
    tr.addEventListener('scroll', () => { const i = Math.round(tr.scrollLeft / tr.clientWidth); box.querySelectorAll('.sdots i').forEach((d, j) => d.classList.toggle('on', i === j)); }, { passive: true });
    let reduce = false; try { reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { }
    if (sl.length > 1 && !reduce) slideT = setInterval(() => { if (!document.body.contains(tr) || !location.hash.startsWith('#dash')) return; const i = Math.round(tr.scrollLeft / tr.clientWidth); tr.scrollTo({ left: ((i + 1) % sl.length) * tr.clientWidth, behavior: 'smooth' }); }, 6000);
  }
  // ---------- Me & Library ----------
  const mrow = (ic, c, t, sub, attrs, right) => `<${/href=/.test(attrs) ? 'a' : 'button type="button"'} class="mrow" ${attrs}><span class="mic ${c}">${icon(ic)}</span><span class="mtx"><b>${esc(t)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>${right || '<span class="chev">›</span>'}</${/href=/.test(attrs) ? 'a' : 'button'}>`;
  function drawMe() {
    const me = meV(); if (!me) return;
    $('dCard').innerHTML = idCard(me);
    $('meStats').innerHTML = statChips().replace(/class="d5-stat"/g, 'class="r5-stat"');
    const plan = me.type === 'PREMIUM' ? (me.classActive ? 'Premium Class till ' + fmtD(me.classExpiry) : 'Premium Class expired') + (me.appExpiry ? ' · App till ' + fmtD(me.appExpiry) : '') : me.type === 'APP' ? (me.appActive ? 'App Access till ' + fmtD(me.appExpiry) : 'App Access expired') : 'Free account';
    const renew = me.type === 'PREMIUM' ? 'CLASS' : 'APP';
    const sv = store.get('saved', []).length, nw = store.get('wrongs', []).length;
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    $('meList').innerHTML = `
      <h4 class="mhd" id="meBadges">My badges</h4><div class="mgroup bdg-box">${badgeGrid()}</div>
      <h4 class="mhd">My plan & learning</h4><div class="mgroup">
        ${mrow('card', 'c-or', 'My plan', plan, `href="#join" data-renew="${renew}"`)}
        ${mrow('chart', 'c-gr', 'My progress', 'Readiness, weak topics and scores', 'href="#tracker"')}
        ${mrow('trophy', 'c-pu', 'PSA Mock & results', 'Every 2 weeks, with result slips', 'href="#mock"')}
      </div>
      <h4 class="mhd">Activity</h4><div class="mgroup">
        ${mrow('star', 'c-yl', 'Saved questions', sv + ' saved', 'data-act="saved"')}
        ${mrow('redo', 'c-rd', 'Redo my mistakes', nw + ' to fix', 'data-act="mistakes"')}
        ${mrow('target', 'c-bl', 'Practise my weak topics', 'A mixed set from your weakest topics', 'data-act="weak"')}
        ${mrow('news', 'c-sk', 'JAMB news', 'Updates from trusted sources', 'href="#news"')}
      </div>
      <h4 class="mhd">Login</h4><div class="mgroup">
        ${mrow('lock', 'c-bl', 'Change password', esc(me.email || ''), 'data-act="setpw"')}
        <form class="pwform hide" id="pwForm"><label class="f" for="pwEmail">Email</label><input id="pwEmail" type="email" autocomplete="email" value="${esc(me.email || '')}"><label class="f" for="pwNew">New password</label><input id="pwNew" type="password" autocomplete="new-password" placeholder="At least 6 characters"><div class="err" id="pwErr"></div><button class="btn-or" type="submit" style="width:100%">Save</button></form>
      </div>
      <h4 class="mhd">App</h4><div class="mgroup">
        <div id="mePush">${pushRow()}</div>
        ${mrow(isDark() ? 'sun' : 'moon', 'c-nv', 'Dark mode', 'Easier on the eyes at night', 'data-theme-row', `<label class="sw" onclick="event.stopPropagation()"><input type="checkbox" id="themeSw" ${isDark() ? 'checked' : ''} aria-label="Dark mode"><i></i></label>`)}
        ${standalone ? '' : mrow('phone', 'c-or', 'Install the PSA app', 'Put PSA on your home screen', 'data-install')}
        ${mrow('chat', 'c-gr', 'Contact PSA', 'WhatsApp Perpetual Success', `href="${wa(C.contacts.ceo.phone, 'Hello Perpetual Success, this is ' + me.name + '. ')}" target="_blank" rel="noopener"`)}
        ${mrow('out', 'c-rd', 'Log out', '', 'data-act="logout"', '')}
      </div>`;
  }
  $('meList').addEventListener('click', e => {
    const a = e.target.closest('[data-act]'), r = e.target.closest('[data-renew]'), t = e.target.closest('[data-theme-row]');
    if (r) { S.plan = r.dataset.renew; S.joinItem = null; return; }
    if (t && !e.target.closest('.sw')) { toggleTheme(); return; }
    if (!a) return;
    const k = a.dataset.act;
    if (k === 'setpw') { if (S.preview) { toast('Not in student view.'); return; } $('pwForm').classList.toggle('hide'); return; }
    if (k === 'saved') practiceSaved(); else if (k === 'mistakes') practiceMistakes(); else if (k === 'weak') practiceWeak();
    else if (k === 'logout') confirmBox('Log out?', 'You can log back in any time with your email and password.', 'Log out', () => { logout(); toast('Logged out'); });
  });
  $('meList').addEventListener('submit', async e => {
    if (e.target.id !== 'pwForm') return;
    e.preventDefault();
    const email = $('pwEmail').value.trim(), password = $('pwNew').value;
    if (password.length < 6) { $('pwErr').textContent = 'Choose a password of at least 6 characters.'; return; }
    $('pwErr').textContent = 'Saving…';
    try {
      const d = await api('setPassword', { email, password }, 'member');
      if (!d.ok) { $('pwErr').textContent = d.msg; return; }
      S.me = Object.assign({}, S.me, { me: d.me }); store.set('me', S.me); toast('Saved. You can log in with your email now.'); drawMe();
    } catch (err) { $('pwErr').textContent = errMsg(err); }
  });
  $('dCard').addEventListener('click', e => { const r = e.target.closest('[data-renew]'); if (r) { S.plan = r.dataset.renew; S.joinItem = null; } });
  function drawLibrary() {
    const sv = store.get('saved', []).length, nb = ((S.pub && S.pub.books) || []).length, nv = ((S.pub && S.pub.videos) || []).length, nn = ((S.pub && S.pub.news) || []).length;
    const best = store.get('rapidBest', 0), me = meV(), prem = me && me.type === 'PREMIUM';
    const nTT = ((S.pub && S.pub.timetable) || []).length, nNotes = (NT.list || []).length;
    const card = (ic, c, t, d, attrs) => `<a class="l5-card" ${attrs}><span class="mic ${c}">${icon(ic)}</span><span class="l5-t"><b>${esc(t)}</b><small>${esc(d)}</small></span><i>›</i></a>`;
    $('libList').innerHTML = `<div class="p5-hero"><small>PSA · Learn</small><h2>Study smarter, one topic at a time.</h2><p>Notes, videos, books and quick quizzes in one place.</p>
      <div class="p5-stats"><div><b>${nNotes || '–'}</b><small>notes</small></div><div><b>${nv || '–'}</b><small>videos</small></div><div><b>${nb || '–'}</b><small>books</small></div></div></div>
      <h4 class="mhd">Study</h4><div class="l5-grid">
      ${card('note', 'c-or', 'Detailed notes', 'Full UTME notes by topic', 'href="#notes"')}
      ${card('bolt', 'c-pu', 'Rapid fire', best ? 'Best: ' + best + ' correct' : '60 seconds, how many?', 'href="#rapid"')}
      ${card('cal', 'c-gr', 'Timetable', nTT ? (prem ? 'Your classes this week' : 'Premium schedule') : 'Mon to Sat classes', 'href="#timetable"')}
      ${card('check', 'c-bl', 'Syllabus checklist', 'Tick off topics', 'href="#tracker"')}
      </div>
      <h4 class="mhd">Read & watch</h4><div class="l5-grid">
      ${card('books', 'c-sk', 'PSA Books', nb ? nb + ' book' + (nb > 1 ? 's' : '') : 'Buy and read', 'href="#books"')}
      ${card('play', 'c-rd', 'Video lessons', nv ? nv + (nv === 1 ? ' lesson' : ' lessons') : 'On YouTube', 'href="#videos"')}
      ${card('news', 'c-tl', 'JAMB news', nn ? nn + ' recent stories' : 'Latest updates', 'href="#news"')}
      ${card('star', 'c-yl', 'Saved questions', sv + ' saved', 'data-lib="saved" href="#library"')}
      ${card('pen', 'c-pu', 'Wounds to Wings', 'The 2027 UTME novel: summaries and tests', 'href="#wings"')}
      </div>`;
    if (!NT.list && meV()) loadNotes().then(ok => { if (ok && location.hash === '#library') drawLibrary(); }).catch(() => {});
  }
  $('libList').addEventListener('click', e => {
    const a = e.target.closest('[data-lib]'); if (!a) return;
    if (a.dataset.lib === 'saved') practiceSaved();
    else { prSub = 'English'; prOpen = 'Wounds to Wings (novel)'; location.hash = '#practice'; }
  });

  // ---------- Learn: summary notes ----------
  let NT = { list: null, full: false, free: [], sub: null, cur: null };
  async function loadNotes(force) {
    if (NT.list && !force) return true;
    try { const d = await api('notesList', {}, 'member'); if (!d.ok) { toast(d.msg); return false; } NT.list = d.notes; NT.full = d.full; NT.free = d.free || []; NT.owned = d.owned || []; NT.price = d.price || 2000; return true; } catch (err) { toast(errMsg(err)); return false; }
  }
  const nRead = () => store.get('nprog', {});
  function noteMins(n) { return Math.max(1, Math.round(n.words / 200)); }
  async function drawNotes() {
    const me = meV(); if (!me) return;
    if (!NT.sub) NT.sub = (me.subjects && me.subjects[0]) || 'English';
    $('ntList').innerHTML = '<p class="note">Loading notes…</p>';
    if (!(await loadNotes())) { $('ntList').innerHTML = ''; return; }
    const pr = nRead();
    $('ntSubs').innerHTML = SUBJECTS.map(s => { const c = NT.list.filter(n => n.s === s).length; return `<button type="button" class="${s === NT.sub ? 'on' : ''}" data-ns="${esc(s)}">${esc(s)}${c ? `<em>${c}</em>` : ''}</button>`; }).join('');
    // continue reading
    const last = store.get('nlast', null), ln = last && NT.list.find(n => n.id === last);
    $('ntCont').innerHTML = ln && (pr[ln.id] || 0) < 95 ? `<button type="button" class="n5-cont" data-nid="${esc(ln.id)}"><span class="mic c-or">${icon('note')}</span><span class="n5-ct"><small>Continue reading</small><b>${esc(ln.t)}</b><em><i style="width:${pr[ln.id] || 0}%"></i></em><small>${esc(ln.s)} · ${pr[ln.id] || 0}% read</small></span><i>›</i></button>` : '';
    const topics = window.SYLLABUS[NT.sub] || [];
    const have = {}; NT.list.filter(n => n.s === NT.sub).forEach(n => { (have[n.t] = have[n.t] || []).push(n); });
    const extra = Object.keys(have).filter(t => topics.indexOf(t) < 0), all = topics.concat(extra);
    const avail = all.filter(t => have[t]), done = avail.filter(t => have[t].every(n => (pr[n.id] || 0) >= 90)).length;
    $('ntSum').innerHTML = `<div class="n5-sum"><div><b>${avail.length}</b><small>of ${all.length} topics ready</small></div><div><b>${done}</b><small>finished by you</small></div><div class="n5-sumbar"><em><i style="width:${avail.length ? Math.round(done / avail.length * 100) : 0}%"></i></em></div></div>`;
    NT.rows = all.map((t, i) => ({ t, i: i + 1, ns: have[t] }));
    paintNotes();
  }
  function paintNotes() {
    const q = ($('ntQ').value || '').trim().toLowerCase(), pr = nRead();
    const rows = (NT.rows || []).filter(r => !q || r.t.toLowerCase().includes(q));
    const ready = rows.filter(r => r.ns), soon = rows.filter(r => !r.ns);
    const item = r => r.ns.map(n => {
      const free = NT.free.indexOf(n.id) >= 0, mine = (NT.owned || []).indexOf(n.id) >= 0, open = NT.full || free || mine, p = pr[n.id] || 0;
      const st = !open ? `<em class="n5-st lock">${icon('lock')}</em>` : p >= 90 ? '<em class="n5-st ok">✓</em>' : p > 0 ? `<em class="n5-st pc"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15"/><circle class="v" cx="18" cy="18" r="15" stroke-dasharray="${(94.2 * p / 100).toFixed(1)} 94.2" transform="rotate(-90 18 18)"/></svg></em>` : '<em class="n5-st new">New</em>';
      const tag = NT.full ? '' : mine ? ' · Yours' : free ? ' · Free' : open ? '' : ' · App Access';
      return `<button type="button" class="n5-row" data-nid="${esc(n.id)}"><span class="n5-no">${r.i}</span><span class="n5-rt"><b>${esc(r.t)}</b><small>${noteMins(n)} min read${tag}</small></span>${st}</button>`;
    }).join('');
    $('ntList').innerHTML = (ready.length ? `<div class="n5-list">${ready.map(item).join('')}</div>` : (q ? '<p class="note">No topic matches your search.</p>' : '<p class="note">No notes for this subject yet. They are coming soon.</p>'))
      + (soon.length ? `<details class="n5-soon"><summary>${soon.length} topic${soon.length > 1 ? 's' : ''} coming soon</summary>${soon.map(r => `<div class="n5-row off"><span class="n5-no">${r.i}</span><span class="n5-rt"><b>${esc(r.t)}</b><small>Notes coming soon</small></span></div>`).join('')}</details>` : '');
  }
  $('ntQ').addEventListener('input', paintNotes);
  $('ntCont').addEventListener('click', e => { const b = e.target.closest('[data-nid]'); if (b) { NT.cur = b.dataset.nid; location.hash = '#note'; } });
  $('ntSubs').addEventListener('click', e => { const b = e.target.closest('[data-ns]'); if (b) { NT.sub = b.dataset.ns; drawNotes(); } });
  $('ntList').addEventListener('click', e => { const b = e.target.closest('[data-nid]'); if (b) { NT.cur = b.dataset.nid; location.hash = '#note'; } });
  function mdLite(t) {
    const lines = String(t).replace(/\r/g, '').split('\n'), out = []; let list = null, block = null;
    const inline = x => esc(x).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<i>$2</i>');
    const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
    lines.forEach(l => {
      const s = l.trim();
      let m;
      if ((m = s.match(/^:::\s*(revision|answers|box)\s*(.*)$/i))) { close(); block = m[1].toLowerCase(); out.push(block === 'answers' ? `<details class="nans"><summary>${inline(m[2] || 'Show the answers')}</summary>` : `<div class="nbox ${block}">${m[2] ? `<h4>${inline(m[2])}</h4>` : ''}`); return; }
      if (s === ':::') { close(); if (block) out.push(block === 'answers' ? '</details>' : '</div>'); block = null; return; }
      if (!s) { close(); return; }
      if ((m = s.match(/^!\[([^\]]*)\]\(((?:data:image\/(?:svg\+xml|png|jpeg);base64,[A-Za-z0-9+/=]+)|https:\/\/[^\s)]+)\)$/))) { close(); out.push(`<figure><img src="${esc(m[2])}" alt="${esc(m[1])}">${m[1] ? `<figcaption>${inline(m[1])}</figcaption>` : ''}</figure>`); return; }
      if ((m = s.match(/^##+\s*(.+)/))) { close(); out.push(`<h3>${inline(m[1])}</h3>`); }
      else if ((m = s.match(/^[-•]\s+(.+)/))) { if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul'; } out.push(`<li>${inline(m[1])}</li>`); }
      else if ((m = s.match(/^\d+[.)]\s+(.+)/))) { if (list !== 'ol') { close(); out.push('<ol>'); list = 'ol'; } out.push(`<li>${inline(m[1])}</li>`); }
      else if ((m = s.match(/^>\s*(.+)/))) { close(); out.push(`<p class="tip">${inline(m[1])}</p>`); }
      else if ((m = s.match(/^=\s*(.+)/))) { close(); out.push(`<p class="fml">${inline(m[1])}</p>`); }
      else { close(); out.push(`<p>${inline(s)}</p>`); }
    });
    close(); if (block) out.push(block === 'answers' ? '</details>' : '</div>');
    return out.join('');
  }
  // ---------- textbook-style note renderer ----------
  const unEmoji = t => String(t).replace(/^[^\p{L}\p{N}(]+/u, '').trim();
  function bookLite(body, ch) {
    const lines = String(body).replace(/\r/g, '').split('\n'), out = [], toc = [];
    let list = null, block = null, ex = null, fig = 0, exn = 0;
    const inline = x => esc(x).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<i>$2</i>');
    const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
    const closeEx = () => { closeList(); if (ex) { out.push('</div>'); ex = null; } };
    lines.forEach(l => {
      const s = l.trim(); let m;
      if (/^>\s*Next step/i.test(s)) return;
      if ((m = s.match(/^:::\s*(revision|answers|box)\s*(.*)$/i))) {
        closeEx(); block = m[1].toLowerCase(); const t = unEmoji(m[2]);
        if (block === 'answers') out.push('<details class="bk-ans"><summary>Show the answers</summary>');
        else if (block === 'revision') out.push('<aside class="bx kp"><div class="bxh">Quick Revision</div>');
        else if (/expects/i.test(t)) out.push('<aside class="bx lo"><div class="bxh">Learning Objectives</div><p class="bxs">By the end of this chapter you should be able to:</p>');
        else if (/trap/i.test(t)) out.push('<aside class="bx tr"><div class="bxh">JAMB loves this ★ Common mistakes</div>');
        else out.push(`<aside class="bx gen"><div class="bxh">${inline(t)}</div>`);
        return;
      }
      if (s === ':::') { closeEx(); if (block) out.push(block === 'answers' ? '</details>' : '</aside>'); block = null; return; }
      if (!s) { closeEx(); return; }
      if ((m = s.match(/^!\[([^\]]*)\]\(((?:data:image\/(?:svg\+xml|png|jpeg);base64,[A-Za-z0-9+/=]+)|https:\/\/[^\s)]+)\)$/))) {
        closeEx(); fig++;
        out.push(`<figure class="bk-fig"><img src="${esc(m[2])}" alt="${esc(m[1])}"><figcaption><b>Figure ${ch}.${fig}</b> ${inline(m[1])}</figcaption></figure>`); return;
      }
      if ((m = s.match(/^###\s*(.+)/))) { closeEx(); out.push(`<h4 class="bk-h4">${inline(unEmoji(m[1]))}</h4>`); return; }
      if ((m = s.match(/^##\s*(.+)/))) {
        closeEx(); const t = unEmoji(m[1]); let mm;
        if ((mm = t.match(/^(\d+)\.\s*(.+)/))) { const id = 'sec' + mm[1]; toc.push([`${ch}.${mm[1]}`, mm[2], id]); out.push(`<h3 class="bk-h3" id="${id}"><span class="bk-n">${ch}.${mm[1]}</span> ${inline(mm[2])}</h3>`); }
        else if (/quick-check|test yourself/i.test(t)) { toc.push(['', 'Check your understanding', 'secq']); out.push('<h3 class="bk-h3 bk-q" id="secq">Check Your Understanding</h3>'); }
        else out.push(`<h3 class="bk-h3">${inline(t)}</h3>`);
        return;
      }
      if ((m = s.match(/^\*\*Example\s*(\d+)\.\*\*\s*(.*)/))) {
        closeEx(); exn++; ex = { sol: false };
        out.push(`<div class="wex"><div class="wexh">Worked Example ${ch}.${exn}</div><p class="wq">${inline(m[2])}</p>`); return;
      }
      if ((m = s.match(/^[-•]\s+(.+)/))) { if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; } out.push(`<li>${inline(m[1])}</li>`); return; }
      if ((m = s.match(/^\d+[.)]\s+(.+)/))) { if (list !== 'ol') { closeList(); out.push('<ol>'); list = 'ol'; } out.push(`<li>${inline(m[1])}</li>`); return; }
      closeList();
      if ((m = s.match(/^=\s*(.+)/))) { out.push(`<div class="eq">${inline(m[1])}</div>`); return; }
      if ((m = s.match(/^>\s*(.+)/))) { out.push(`<p class="nb"><span>Note</span>${inline(m[1])}</p>`); return; }
      if (ex && !ex.sol) { ex.sol = true; out.push(`<p class="ws"><span class="wsl">Solution</span> ${inline(s)}</p>`); return; }
      out.push(`<p>${inline(s)}</p>`);
    });
    closeEx(); if (block) out.push(block === 'answers' ? '</details>' : '</aside>');
    return { html: out.join(''), toc };
  }
  let WMTILE = null;
  function noteWatermark(el) {
    const apply = url => el.style.setProperty('--wm', `url(${url})`);
    if (WMTILE) { apply(WMTILE); return; }
    const img = new Image();
    img.onload = img.onerror = () => {
      const c = document.createElement('canvas'), W = 420, H = 300; c.width = W; c.height = H;
      const x = c.getContext('2d'); x.translate(W / 2, H / 2); x.rotate(-Math.PI / 7); x.globalAlpha = 0.07;
      if (img.naturalWidth) { const w = 120, h = w * img.naturalHeight / img.naturalWidth; x.drawImage(img, -w / 2, -h - 6, w, h); }
      x.fillStyle = '#0b1b4d'; x.font = '700 20px Poppins, sans-serif'; x.textAlign = 'center'; x.fillText('Perpetual Success Academy', 0, 22);
      try { WMTILE = c.toDataURL('image/png'); apply(WMTILE); } catch (e) { }
    };
    img.src = 'logo-dark.png';
  }
  const titleCase = t => String(t).replace(/(^|[\s(])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(And|Of|The|To|In|On|For|A|An)\b(?!$)/g, w => w.toLowerCase()).replace(/^./, c => c.toUpperCase());
  async function drawNote() {
    if (!NT.cur) { location.hash = '#notes'; return; }
    $('ntBody').classList.remove('bookmode'); $('ntBody').innerHTML = '<p class="note">Loading…</p>'; $('ntNext').innerHTML = ''; $('ntBarT').textContent = ''; $('ntBarSub').textContent = '';
    try {
      const d = await api('note', { id: NT.cur }, 'member');
      if (!d.ok) { $('ntBody').innerHTML = `<div class="card"><h3 class="h3">Part of App Access</h3><p>${esc(d.msg)}</p>${d.locked ? `<a class="btn btn-or" href="#join" data-renew="${appItem()}">Get App Access · ${naira(settings().prices[appItem()])} till UTME</a>` : ''}</div>`; return; }
      const n = d.note, me = meV(), canP = me && me.appActive;
      const ch = Math.max(1, ((window.SYLLABUS[n.s] || []).indexOf(n.t)) + 1), bk = bookLite(n.body, ch);
      $('ntBarSub').textContent = n.s + ' · Chapter ' + ch; $('ntBarT').textContent = titleCase(n.t); store.set('nlast', NT.cur);
      const nx = (NT.list || []).filter(x => x.s === n.s && x.id !== NT.cur).map(x => ({ x, k: (window.SYLLABUS[n.s] || []).indexOf(x.t) })).filter(o => o.k > ch - 1).sort((a, b) => a.k - b.k)[0];
      $('ntNext').innerHTML = nx ? `<button type="button" class="n5-cont n5-nx" data-nid="${esc(nx.x.id)}"><span class="mic c-bl">${icon('note')}</span><span class="n5-ct"><small>Next topic</small><b>${esc(nx.x.t)}</b><small>${noteMins(nx.x)} min read</small></span><i>›</i></button>` : '';
      $('ntBody').classList.add('bookmode');
      $('ntBody').innerHTML = `<div class="bookpg nbk" id="bookPg">
        <div class="bk-run"><span>PSA · UTME Detailed Notes</span><span>${esc(n.s)}</span></div>
        <header class="bk-chap"><div class="bk-num">${esc(n.s)} · Chapter ${ch}</div><h1>${esc(titleCase(n.t))}</h1><div class="bk-sub">${Math.max(1, Math.round(String(n.body || "").split(/\s+/).length / 200))} min read · Perpetual Success Academy</div></header>
        ${bk.toc.length ? `<nav class="bk-toc"><b>In this chapter</b><ol>${bk.toc.map(([no, t, id]) => `<li><a href="#" data-sec="${id}"><span>${no}</span> ${esc(t.replace(/\*\*/g, ''))}</a></li>`).join('')}</ol></nav>` : ''}
        ${bk.html}
        <div class="bk-end">— Perpetual Success Academy —</div></div>
        <div class="card band-nv" style="margin-top:22px"><h3 class="h3" style="color:#fff">Now test yourself</h3><p>Practise ${esc(n.t)} questions while it's fresh.</p><button type="button" class="btn-or" data-ntp="${esc(n.s + '|' + n.t)}">${canP ? 'Practise this topic' : 'Get App Access to practise'}</button></div>`;
      noteWatermark($('bookPg')); applyTs();
    } catch (err) { $('ntBody').innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; }
  }
  // text size for notes: 5 steps, remembered on this phone
  const TS = [0.86, 0.93, 1, 1.08, 1.17];
  function applyTs() { const pg = $('bookPg'); if (!pg) return; const i = Math.min(4, Math.max(0, Number(store.get('noteTs', 2)))); pg.style.setProperty('--ts', TS[i]); document.querySelectorAll('[data-ts]').forEach(b => { b.disabled = (b.dataset.ts === '-1' && i === 0) || (b.dataset.ts === '1' && i === 4); }); }
  document.addEventListener('click', e => { const b = e.target.closest('[data-ts]'); if (!b) return; store.set('noteTs', Math.min(4, Math.max(0, Number(store.get('noteTs', 2)) + Number(b.dataset.ts)))); applyTs(); });
  ['copy', 'cut', 'contextmenu'].forEach(ev => $('ntBody').addEventListener(ev, e => { if (e.target.closest('.bookpg')) e.preventDefault(); }));
  window.addEventListener('scroll', () => {
    const pg = $('bookPg'), bar = $('bkProg'); if (!pg || !bar || !location.hash.startsWith('#note')) return;
    const r = pg.getBoundingClientRect(), total = r.height - innerHeight, pc = Math.min(100, Math.max(0, -r.top / Math.max(1, total) * 100)); bar.style.width = pc + '%';
    if (NT.cur) { const p = nRead(), v = Math.round(pc); if (v > (p[NT.cur] || 0) + 4 || (v >= 98 && (p[NT.cur] || 0) < 100)) { p[NT.cur] = v >= 98 ? 100 : v; store.set('nprog', p); } }
  }, { passive: true });
  $('ntNext').addEventListener('click', e => { const b = e.target.closest('[data-nid]'); if (b) { NT.cur = b.dataset.nid; drawNote(); window.scrollTo(0, 0); } });
  $('ntToc').addEventListener('click', () => { const t = document.querySelector('.bk-toc'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  $('ntBody').addEventListener('click', e => {
    const sec = e.target.closest('[data-sec]'); if (sec) { e.preventDefault(); const t = document.getElementById(sec.dataset.sec); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const r = e.target.closest('[data-renew]'); if (r) { S.plan = r.dataset.renew; S.joinItem = null; return; }
    const bn = e.target.closest('[data-buynote]'); if (bn) { S.joinItem = 'NOTE:' + bn.dataset.buynote; S.plan = S.joinItem; store.set('lastPay', null); location.hash = '#join'; return; }
    const b = e.target.closest('[data-ntp]'); if (!b) return;
    const me = meV(); if (!me || !me.appActive) { S.plan = appItem(); S.joinItem = null; location.hash = '#join'; return; }
    const [s, t] = b.dataset.ntp.split('|'); prSub = s; prOpen = t; location.hash = '#practice';
  });

  // ---------- Learn: 60-second rapid fire ----------
  let RP = null;
  function drawRapid() {
    if (RP && RP.live) return;
    const me = meV(); if (!me) return;
    const best = store.get('rapidBest', 0), subs = ['Mixed'].concat(me.subjects && me.subjects.length ? me.subjects : SUBJECTS);
    RP = RP && RP.done ? RP : { sub: 'Mixed' };
    $('rpBox').innerHTML = `<a class="back" href="#library">‹ Learn</a>
      <div class="rphero"><span class="eb">60 seconds</span><h1>Rapid fire</h1><p>Answer as many questions as you can in one minute. A right answer moves you on. A wrong one costs 2 seconds.</p>${best ? `<p class="rpbest">Your best: <b>${best}</b> correct</p>` : ''}</div>
      ${RP.done ? rapidResult() : ''}
      <h4 class="mhd">Pick a subject</h4><div class="seg" id="rpSubs">${subs.map(s => `<button type="button" class="${s === RP.sub ? 'on' : ''}" data-rs="${esc(s)}">${esc(s === 'Mixed' ? 'My subjects (mixed)' : s)}</button>`).join('')}</div>
      <button class="btn-or big" type="button" id="rpGo" style="width:100%;margin-top:18px">${me.appActive || me.classActive ? (RP.done ? 'Play again' : 'Start') : 'Get App Access to play'}</button>`;
  }
  function rapidResult() {
    const r = RP.done, wrong = r.log.filter(x => !x.ok);
    return `<div class="card rpres"><div class="rpscore"><b>${r.c}</b><span>correct in 60 seconds${r.best ? '<br><em>New best!</em>' : ''}</span></div><p class="note">${r.n} answered · ${r.n ? Math.round(r.c / r.n * 100) : 0}% right</p>
      ${wrong.length ? `<h4 class="mhd" style="margin-top:12px">Check the ones you missed</h4>${wrong.slice(0, 10).map(x => `<div class="ri x"><div class="q">${esc(x.q.q)}</div><div class="a"><span class="ok">✓ ${esc(x.q.o[x.q.a])}</span>${x.q.e ? `<div class="e">${esc(x.q.e).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>')}</div>` : ''}</div></div>`).join('')}<p class="note">These are now in "Redo my mistakes".</p>` : '<p>No mistakes. 🔥</p>'}</div>`;
  }
  $('rpBox').addEventListener('click', async e => {
    const s = e.target.closest('[data-rs]'); if (s) { RP.sub = s.dataset.rs; document.querySelectorAll('#rpSubs button').forEach(b => b.classList.toggle('on', b === s)); return; }
    if (e.target.closest('#rpGo')) {
      const me = meV(); if (!me.appActive && !me.classActive) { S.plan = appItem(); S.joinItem = null; location.hash = '#join'; return; }
      const btn = e.target.closest('#rpGo'); btn.textContent = 'Getting questions…'; btn.disabled = true;
      try { const d = await api('rapid', { subject: RP.sub }, 'member'); if (!d.ok) { toast(d.msg); drawRapid(); return; } if (d.questions.length < 5) { toast('Not enough questions in this subject yet.'); drawRapid(); return; } startRapid(d.questions); }
      catch (err) { toast(errMsg(err)); drawRapid(); }
      return;
    }
    const o = e.target.closest('[data-rj]'); if (o && RP && RP.live && !RP.lock) rapidPick(+o.dataset.rj, o);
  });
  function startRapid(qs) {
    RP = { sub: RP.sub, qs, i: 0, c: 0, n: 0, log: [], live: true, end: Date.now() + 60000 };
    markTabs('rapid'); rapidShow();
    RP.t = setInterval(() => { const left = RP.end - Date.now(); const el = $('rpTime'); if (el) { el.textContent = Math.max(0, Math.ceil(left / 1000)); el.parentElement.style.setProperty('--p', Math.max(0, left / 600) + '%'); } if (left <= 0) rapidEnd(); }, 200);
  }
  function rapidShow() {
    const q = RP.qs[RP.i % RP.qs.length];
    $('rpBox').innerHTML = `<div class="rptop"><div class="rpclock"><span id="rpTime">${Math.ceil((RP.end - Date.now()) / 1000)}</span><small>sec</small></div><div class="rpcount"><b>${RP.c}</b><small>correct</small></div></div>
      <div class="card rpq"><p class="note">${esc(q.s)} · ${esc(q.t)}</p><p class="qtext">${esc(q.q).replace(/\n/g, '<br>')}</p>
      <div class="opts">${q.o.map((o, j) => `<button type="button" class="opt" data-rj="${j}"><span class="k">${OPT[j]}</span><span>${esc(o)}</span></button>`).join('')}</div></div>
      <button type="button" class="btn-line sm" id="rpQuit" style="margin-top:12px">Stop</button>`;
    $('rpQuit').onclick = () => rapidEnd();
  }
  function rapidPick(j, el) {
    const q = RP.qs[RP.i % RP.qs.length], ok = j === q.a;
    RP.n++; if (ok) RP.c++; else RP.end -= 2000;
    RP.log.push({ q, ok }); noteAnswer(q, j);
    RP.lock = true;
    el.classList.add(ok ? 'right' : 'wrong');
    if (!ok) { const r = document.querySelector(`#rpBox [data-rj="${q.a}"]`); if (r) r.classList.add('right'); }
    setTimeout(() => { RP.lock = false; if (!RP.live) return; RP.i++; rapidShow(); }, ok ? 250 : 700);
  }
  function rapidEnd() {
    if (!RP || !RP.live) return;
    RP.live = false; clearInterval(RP.t);
    const best = store.get('rapidBest', 0), isBest = RP.c > best && RP.c > 0;
    if (isBest) store.set('rapidBest', RP.c);
    RP.done = { c: RP.c, n: RP.n, log: RP.log, best: isBest };
    flushPractice(); markTabs('rapid'); drawRapid(); window.scrollTo(0, 0);
  }

  // ---------- Learn: class timetable ----------
  function drawTimetable() {
    const rows = (S.pub && S.pub.timetable) || [], me = meV();
    $('ttPromo').innerHTML = me && me.classActive ? '' : promoCard('Check out the Premium Class timetable. Join us.');
    const todayName = new Date(lagosYmd() + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
    if (!rows.length) { $('ttBox').innerHTML = `<div class="card"><p>PSA will post this week's class timetable here.</p><p class="note">Premium classes hold Monday to Saturday, 7pm and 9pm.</p></div>`; return; }
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].filter(d => rows.some(r => r.day === d));
    $('ttBox').innerHTML = days.map(d => `<h4 class="mhd">${esc(d)}${d === todayName ? ' · TODAY' : ''}</h4><div class="mgroup ${d === todayName ? 'today' : ''}">${rows.filter(r => r.day === d).map(r => `<div class="mrow"><span class="mic c-gr">${icon('cal')}</span><span class="mtx"><b>${esc(r.subject)}${r.topic ? ' · ' + esc(r.topic) : ''}</b><small>${esc(r.slot)}${r.tutor ? ' · ' + esc(r.tutor) : ''}</small></span></div>`).join('')}</div>`).join('') +
      '';
  }
  /** The Premium Class advert: on the dashboard once a day, and on the timetable. */
  function promoCard(head, dismiss) {
    const pr = settings().prices;
    return `<div class="promo"><div class="promo-tag">● Ongoing</div><b>${esc(head)}</b><p>Live classes Monday to Saturday, 7pm &amp; 9pm, with our tutors.</p>
      <div class="promo-pr"><span><em>1 month</em>${naira(pr.CLASS)}</span><span><em>2 months</em>${naira(pr.CLASS2 || 11000)}</span><span><em>3 months</em>${naira(pr.CLASS3 || 16000)}</span></div>
      <div class="accrow"><a class="btn btn-or" href="#join" data-renew="CLASS">Enrol now</a>${dismiss ? '<button type="button" class="btn-line sm" data-promox>Later</button>' : ''}</div></div>`;
  }
  document.addEventListener('click', e => {
    const r = e.target.closest('#ttPromo [data-renew], #dPromo [data-renew], #ttBox [data-renew]'); if (r) { S.plan = r.dataset.renew; S.joinItem = null; }
    if (e.target.closest('[data-promox]')) { store.set('promoDay', lagosYmd()); $('dPromo').innerHTML = ''; drawSlides(); }
    const sr = e.target.closest('#dSlides [data-renew], #dDuo [data-renew]'); if (sr) { S.plan = sr.dataset.renew; S.joinItem = null; }
  });

  // ---------- book reader (sample free, full book after buying) ----------
  function drivePreview(u) {
    const m = String(u).match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{20,})/) || String(u).match(/[?&]id=([\w-]{20,})/);
    return m ? 'https://drive.google.com/file/d/' + m[1] + '/preview' : u;
  }
  function openReader(title, url, sample) {
    $('brTitle').textContent = (sample ? 'Free sample · ' : '') + title; $('brPage').textContent = '';
    $('brPages').classList.add('hide'); $('brFrame').classList.remove('hide'); $('brOpen').classList.remove('hide');
    $('brFrame').src = drivePreview(url); $('brOpen').href = url;
    $('bookReader').classList.remove('hide'); document.body.style.overflow = 'hidden';
  }
  // Protected reader: the PDF comes from PSA in pieces, is drawn page by page on canvases with the PSA watermark,
  // and is never saved, linked or offered for download.
  let BR = null;
  function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load the book reader. Check your internet.')); document.head.appendChild(s); }); }
  async function pdfLib() {
    if (!window.pdfjsLib) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    return window.pdfjsLib;
  }
  let WM = null;
  function wmLogo() { if (WM) return WM; WM = new Image(); WM.src = 'logo-dark.png'; return WM; }
  function watermark(ctx, w, h) {
    const logo = wmLogo(), step = Math.max(260, w / 1.7);
    ctx.save(); ctx.globalAlpha = 0.11; ctx.translate(w / 2, h / 2); ctx.rotate(-Math.PI / 6);
    ctx.fillStyle = '#0b1b4d'; ctx.font = `700 ${Math.round(step / 14)}px Poppins, sans-serif`; ctx.textAlign = 'center';
    for (let y = -h; y < h; y += step * 0.95) for (let x = -w; x < w; x += step) {
      if (logo.complete && logo.naturalWidth) ctx.drawImage(logo, x - step * 0.18, y - step * 0.3, step * 0.36, step * 0.36 * logo.naturalHeight / logo.naturalWidth);
      ctx.fillText('Perpetual Success Academy', x, y + step * 0.18);
    }
    ctx.restore();
  }
  async function openPdfBook(id, first) {
    const box = $('brPages');
    $('brTitle').textContent = (first.sample ? 'Free sample · ' : '') + first.title; $('brPage').textContent = '';
    $('brFrame').classList.add('hide'); $('brFrame').src = 'about:blank'; $('brOpen').classList.add('hide');
    box.classList.remove('hide'); box.innerHTML = '<p class="note brload">Opening your book…</p>';
    $('bookReader').classList.remove('hide'); document.body.style.overflow = 'hidden';
    const token = BR = { id };
    try {
      // each part is decoded on its own (less memory on phones) and 3 parts load at a time (big books open faster)
      const dec = t => { const bin = atob(t), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
      const got = new Array(first.parts); got[0] = dec(first.data); let done = 1, next = 1;
      const show = () => { box.innerHTML = `<p class="note brload">Loading your book… ${Math.round(done / first.parts * 100)}%</p>`; };
      const worker = async () => {
        while (next < first.parts && BR === token) {
          const p = next++;
          let d;
          for (let tries = 0; ; tries++) { try { d = await api('book', { bookId: id, sample: first.sample, part: p }, 'member'); break; } catch (e) { if (tries >= 2) throw e; await new Promise(z => setTimeout(z, 2000)); } }
          if (!d.ok) throw new Error(d.msg || 'Could not load the book.');
          got[p] = dec(d.data); done++; show();
        }
      };
      if (first.parts > 1) { show(); await Promise.all([worker(), worker(), worker()]); }
      if (BR !== token) return;
      const total = got.reduce((a, u) => a + u.length, 0), bytes = new Uint8Array(total);
      let at = 0; got.forEach(u => { bytes.set(u, at); at += u.length; });
      const lib = await pdfLib(); wmLogo();
      const doc = await lib.getDocument({ data: bytes }).promise;
      if (BR !== token) return;
      token.doc = doc;
      box.innerHTML = Array.from({ length: doc.numPages }, (_, i) => `<div class="brpg" data-p="${i + 1}"><canvas></canvas></div>`).join('');
      const W = Math.min(box.clientWidth - 16, 900), dpr = Math.min(2, window.devicePixelRatio || 1);
      const first1 = await doc.getPage(1), v1 = first1.getViewport({ scale: 1 }), ratio = v1.height / v1.width;
      box.querySelectorAll('.brpg').forEach(el => { el.style.width = W + 'px'; el.style.height = Math.round(W * ratio) + 'px'; });
      const draw = async el => {
        if (el.dataset.done || BR !== token) return; el.dataset.done = 1;
        const page = await doc.getPage(+el.dataset.p), vp0 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: W / vp0.width * dpr });
        const c = el.querySelector('canvas'); c.width = vp.width; c.height = vp.height; c.style.width = W + 'px'; c.style.height = Math.round(vp.height / dpr) + 'px'; el.style.height = 'auto';
        const ctx = c.getContext('2d'); await page.render({ canvasContext: ctx, viewport: vp }).promise; watermark(ctx, c.width, c.height);
      };
      token.obs = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) draw(en.target); }), { root: box, rootMargin: '600px 0px' });
      token.lab = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) $('brPage').textContent = 'Page ' + en.target.dataset.p + ' of ' + doc.numPages; }), { root: box, threshold: 0.5 });
      box.querySelectorAll('.brpg').forEach(el => { token.obs.observe(el); token.lab.observe(el); });
    } catch (err) { if (BR === token) box.innerHTML = `<p class="err brload">${esc(err.message || errMsg(err))}</p>`; }
  }
  function closeReader() {
    $('bookReader').classList.add('hide'); $('brFrame').src = 'about:blank'; document.body.style.overflow = '';
    if (BR) { if (BR.obs) BR.obs.disconnect(); if (BR.lab) BR.lab.disconnect(); if (BR.doc) BR.doc.destroy(); BR = null; }
    $('brPages').innerHTML = '';
  }
  $('brClose').onclick = closeReader;
  ['contextmenu', 'copy', 'cut', 'dragstart', 'selectstart'].forEach(ev => $('bookReader').addEventListener(ev, e => e.preventDefault()));
  document.addEventListener('visibilitychange', () => $('bookReader').classList.toggle('brhide', document.hidden));
  window.addEventListener('blur', () => { if (!$('bookReader').classList.contains('hide')) $('bookReader').classList.add('brhide'); });
  window.addEventListener('focus', () => $('bookReader').classList.remove('brhide'));
  document.addEventListener('keyup', e => { if (e.key === 'PrintScreen' && !$('bookReader').classList.contains('hide')) { $('bookReader').classList.add('brhide'); try { navigator.clipboard.writeText(''); } catch (x) { } setTimeout(() => $('bookReader').classList.remove('brhide'), 1500); } });
  document.addEventListener('keydown', e => { if (!$('bookReader').classList.contains('hide') && (e.ctrlKey || e.metaKey) && /^[spc]$/i.test(e.key)) e.preventDefault(); });

  // ---------- dashboard ----------
  async function drawDash() {
    renderDash();
    if (!drawDash.busy) { drawDash.busy = true; await Promise.all([loadMe(), S.pub && Date.now() - (S.pub.at || 0) < 300000 ? null : loadPub()]); drawDash.busy = false; if (location.hash.startsWith('#dash')) renderDash(); }
  }
  $('dRefresh').onclick = async () => { $('dRefresh').classList.add('spin'); await Promise.all([loadMe(), loadPub()]); $('dRefresh').classList.remove('spin'); renderDash(); toast('Up to date'); };
  function renderDash() {
    const me = meV(); if (!me) return;
    const h = lagosHour();
    $('dGreet').textContent = h < 12 ? 'Good morning,' : h < 16 ? 'Good afternoon,' : 'Good evening,';
    $('dName').textContent = me.name.split(' ')[0];
    $('dAv').innerHTML = avatarSvg(me.avatar, me.name, 48);
    const chip = me.classActive ? ['Premium', 'c-pr'] : me.appActive ? ['App Access', 'c-ap'] : (me.type === 'PREMIUM' || me.type === 'APP') ? ['Expired', 'c-ex'] : ['Free', 'c-fr'];
    $('dPlan').textContent = chip[0]; $('dPlan').className = 'h8-chip ' + chip[1];
    $('dSub').textContent = 'UTME · ' + (me.subjects && me.subjects.length ? me.subjects.map(x => x === 'Mathematics' ? 'Maths' : x === 'English' ? 'Eng' : x.slice(0, 4)).join(', ') : 'JAMB');
    $('dHero').innerHTML = heroHtml();
    $('dDuo').innerHTML = duoHtml(me);
    $('dPush').innerHTML = pushCard();
    $('dPromo').innerHTML = '';
    $('dStats').innerHTML = statChips();
    $('dPred').innerHTML = predCard(false) + badgeStrip();
    checkNewBadges();
    drawSlides();
    const nw = (S.pub && S.pub.news) || [], seenN = store.get('newsSeen', 0);
    $('bellDot').classList.toggle('hide', !(nw[0] && nw[0].time > seenN));
    // alerts
    const al = [];
    const exp = (label, ymd, item) => {
      if (!ymd) return;
      const d = daysTo(ymd);
      const end = new Date(ymd + 'T23:59:00+01:00').getTime();
      if (end < Date.now()) al.push(`<div class="d5-alert bad"><span><b>Your ${label} expired on ${esc(fmtD(ymd))}.</b> Renew to continue.</span><a class="btn btn-or sm" href="#join" data-renew="${item}">Renew</a></div>`);
      else if (end - Date.now() < 3 * 86400000) al.push(`<div class="d5-alert warn"><span><b>Your ${label} ends ${d <= 0 ? 'today' : 'in ' + d + ' day' + (d > 1 ? 's' : '')}.</b> Renew so nothing locks.</span><a class="btn btn-nv sm" href="#join" data-renew="${item}">Renew</a></div>`);
    };
    if (me.type === 'PREMIUM') exp('Premium Class', me.classExpiry, 'CLASS');
    if (me.appExpiry) exp('App Access', me.appExpiry, appItem());
    if (!C.apiUrl) al.push(`<div class="d5-alert warn"><span>${OFF}</span></div>`);
    $('dAlerts').innerHTML = al.join('');
    const lock = !me.appActive;
    // continue card
    const lt = store.get('lastTopic', null), seen = store.get('seen', {});
    if (lock) $('dCont').innerHTML = `<a class="d5-cont" href="#join" data-renew="${appItem()}"><span class="mic c-or">${icon('lock')}</span><span class="d5-ct"><small>Unlock every topic</small><b>Get App Access · ${naira(settings().prices[appItem()])} till UTME</b></span><i>›</i></a>`;
    else if (lt && lt.s && lt.t) {
      const done = (lt.ids || []).filter(id => seen[id]).length, tot = lt.ids && lt.ids.length || 1, pc = Math.min(100, Math.round(done / tot * 100));
      $('dCont').innerHTML = `<button type="button" class="d5-cont" data-cont><span class="mic c-or">${icon('play')}</span><span class="d5-ct"><small>Continue where you stopped</small><b>${esc(lt.s)} · ${esc(lt.t)}</b><em><i style="width:${pc}%"></i></em><small>${done} of ${tot} questions tried</small></span><i>›</i></button>`;
    } else $('dCont').innerHTML = `<a class="d5-cont" href="#practice"><span class="mic c-or">${icon('play')}</span><span class="d5-ct"><small>Start practising</small><b>Pick a subject and a topic</b></span><i>›</i></a>`;
    // explore grid
    const nm = store.get('wrongs', []).length, nsv = store.get('saved', []).length;
    const newsDot = nw[0] && nw[0].time > seenN ? '•' : '';
    const ex = [['practice', 'Practice', 'book', 'c-or', lock], ['full', 'CBT mock', 'doc', 'c-bl', lock], ['notes', 'Notes', 'note', 'c-gr'], ['videos', 'Videos', 'play', 'c-rd'],
      ['mock', 'PSA Mock', 'trophy', 'c-pu'], ['wings', 'UTME novel', 'pen', 'c-yl'], ['books', 'Books', 'books', 'c-sk'], ['mistakes', 'Mistakes', 'redo', 'c-rd', lock, nm],
      ['saved', 'Saved', 'star', 'c-yl', lock, nsv], ['rapid', 'Rapid fire', 'bolt', 'c-or', lock], ['challenge', 'Challenge', 'bolt', 'c-or'], ['war', 'War Room', 'target', 'c-rd'], ['board', 'Leaderboard', 'trophy', 'c-or'],
      ['timetable', 'Timetable', 'cal', 'c-gr'], ['news', 'JAMB news', 'news', 'c-bl', false, newsDot], ['tracker', 'My progress', 'chart', 'c-tl']];
    const all = store.get('exploreAll', false);
    $('dTiles').innerHTML = ex.map(([k, t, ic, c, l, badge], i) => `<a class="x5 ${c}${l ? ' lock' : ''}${i >= 8 && !all ? ' x5-more' : ''}" href="#${k === 'mistakes' || k === 'saved' ? 'practice' : k === 'challenge' ? 'dash' : k}" data-tile="${k}"><span class="x5-ic">${icon(ic)}${l ? `<em class="x5-b lk">${icon('lock')}</em>` : badge ? `<em class="x5-b${badge === '•' ? ' dot' : ''}">${badge === '•' ? '' : badge}</em>` : ''}</span><small>${esc(t)}</small></a>`).join('');
    $('dAll').setAttribute('aria-expanded', all ? 'true' : 'false'); $('dAll').firstChild.textContent = all ? 'Show less ' : 'See all ';
    $('dMore').innerHTML = '';
    // today list
    const rows = [];
    const row = (ic, c, t, sub, attrs, tag) => `<${/href=/.test(attrs) ? 'a' : 'button type="button"'} class="d5-row" ${attrs}><span class="mic ${c}">${icon(ic)}</span><span class="d5-rt"><b>${t}</b><small>${sub}</small></span>${tag ? `<em class="d5-tag ${c}">${tag}</em>` : '<i>›</i>'}</${/href=/.test(attrs) ? 'a' : 'button'}>`;
    const todayName = new Date(lagosYmd() + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
    const todays = ((S.pub && S.pub.timetable) || []).filter(r => r.day === todayName);
    if (me.type === 'PREMIUM') {
      const a = S.me.attendance || {}, open = a.openNow && a.openNow.length;
      if (todays.length) rows.push(row('cal', 'c-gr', todays.map(r => esc(r.subject) + ' · ' + esc(r.slot.split(' ')[0])).join(', '), me.classActive ? (open ? 'Class is on. Check in now' : 'Tap to check in with your tutor\'s code') : 'Renew to join classes', 'data-drop="dAttend"', me.classActive ? 'Check in' : ''));
      else rows.push(row('cal', 'c-gr', 'Class check-in', me.classActive ? 'No class on the timetable today' : 'Renew to join classes', 'data-drop="dAttend"'));
    }
    const mk = S.me.mock;
    if (mk && mk.allowed) {
      let sub = '', tag = '';
      if (mk.status === 'soon') sub = 'Opens ' + esc(fmtT(mk.opens)) + ' · out of 400';
      else if (mk.status === 'open') { const done = mk.attempt === 'submitted' || mk.attempt === 'timeup'; sub = done ? 'Submitted. Results at ' + esc(fmtHM(mk.resultsAt)) : 'Open now · closes ' + esc(fmtHM(mk.closes)); if (!done) tag = mk.attempt === 'running' ? 'Continue' : 'Start'; }
      else if (mk.status === 'closed') sub = 'Closed · results at ' + esc(fmtHM(mk.resultsAt));
      else { sub = mk.attempt !== 'none' ? 'Results are out!' : 'Results are out'; if (mk.attempt !== 'none') tag = 'See result'; }
      rows.push(row('trophy', 'c-pu', esc(mk.title), sub, `href="#mock" data-view="${tag === 'See result' ? esc(mk.id) : ''}"`, tag));
    } else if (S.me.lastMock) rows.push(row('trophy', 'c-pu', 'Last PSA mock', esc(S.me.lastMock.title), `href="#mock" data-view="${esc(S.me.lastMock.id)}"`));
    const q = dailyQ(), dst = store.get('daily', { ans: {} }), answered = dst.ans && dst.ans[lagosYmd()] != null;
    rows.push(row('star', 'c-or', 'Question of the day', esc(q.s) + (answered ? ' · done for today ✓' : ' · keep your streak alive'), 'data-drop="dDaily"', answered ? '' : 'Answer'));
    const v = S.pub && S.pub.videos && S.pub.videos[0];
    if (v && Date.now() - v.time < 4 * 86400000) rows.push(row('play', 'c-rd', 'New video', esc(v.title), vidAttrs(v), 'Watch'));
    if (nw[0]) rows.push(row('news', 'c-sk', 'JAMB news', esc(nw[0].title), 'href="#news"'));
    $('dToday').innerHTML = rows.join('');
    $('dAttend').innerHTML = attendBox(me, S.me.attendance);
    $('dMock').innerHTML = mockCard(S.me.mock, S.me.lastMock, me);
    $('dDaily').innerHTML = dailyBox();
    $('dStreak').innerHTML = streakHtml();
    drawWeek();
  }
  $('dAlerts').addEventListener('click', e => { const a = e.target.closest('[data-renew]'); if (a) { S.plan = a.dataset.renew; S.joinItem = null; } });
  $('dCont').addEventListener('click', e => {
    const r = e.target.closest('[data-renew]'); if (r) { S.plan = r.dataset.renew; S.joinItem = null; return; }
    if (!e.target.closest('[data-cont]')) return;
    const lt = store.get('lastTopic', null); if (!lt) return;
    prSub = lt.s; prOpen = lt.t; location.hash = '#practice';
  });
  $('dToday').addEventListener('click', e => {
    const dr = e.target.closest('[data-drop]');
    if (dr) { const box = $(dr.dataset.drop), opening = box.classList.contains('hide'); ['dAttend', 'dDaily'].forEach(id => $(id).classList.add('hide')); box.classList.toggle('hide', !opening); if (opening) box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); return; }
    const a = e.target.closest('[data-view]'); if (a) S.viewMock = a.dataset.view || null;
  });
  const tileClick = e => {
    const a = e.target.closest('[data-tile]'); if (!a) return;
    if (a.classList.contains('lock')) { e.preventDefault(); S.plan = appItem(); S.joinItem = null; location.hash = '#join'; return; }
    if (a.dataset.tile === 'saved') { e.preventDefault(); practiceSaved(); }
    if (a.dataset.tile === 'challenge') { e.preventDefault(); challengeGo(); }
    if (a.dataset.tile === 'mistakes') { e.preventDefault(); practiceMistakes(); }
  };
  $('dTiles').addEventListener('click', tileClick); $('dMore').addEventListener('click', tileClick);
  $('dAll').onclick = () => { store.set('exploreAll', !store.get('exploreAll', false)); renderDash(); };
  $('dCard').addEventListener('click', e => { if (e.target.closest('[data-avatar]')) pickAvatar(); });
  $('dAv').onclick = () => pickAvatar();
  $('bellBtn').addEventListener('click', () => { const n = (S.pub && S.pub.news) || []; if (n[0]) store.set('newsSeen', n[0].time); });
  function idCard(me) {
    if (me.type === 'PREMIUM') {
      const plan = me.appActive ? 'Premium + App' : 'Premium Class';
      const act = me.classActive;
      return `<div class="idcard ${act ? '' : 'expired'}">
        <div class="idtop"><img src="logo-white.png" alt=""><span>STUDENT ID</span></div>
        <div class="idbody">
          <button type="button" class="idav" data-avatar aria-label="Change avatar">${avatarSvg(me.avatar, me.name, 76)}<em>Change</em></button>
          <div class="idinfo"><h3>${esc(me.name)}</h3>
            <dl><dt>Reg No</dt><dd class="reg">${esc(me.id)}</dd><dt>Plan</dt><dd>${esc(plan)}</dd><dt>Subjects</dt><dd>${esc(me.subjects.join(', '))}</dd><dt>Class expires</dt><dd>${esc(me.classExpiry ? fmtD(me.classExpiry) : '–')}</dd>${me.appExpiry ? `<dt>App expires</dt><dd>${esc(fmtD(me.appExpiry))}</dd>` : ''}</dl>
          </div>
        </div>
        <div class="idfoot"><span class="st">${act ? '● ACTIVE' : '● EXPIRED'}</span>${/FOUND/i.test(me.badge) ? '<span class="badge">★ Founding Student</span>' : ''}</div>
      </div>`;
    }
    if (me.type === 'APP') return `<div class="idcard app ${me.appActive ? '' : 'expired'}"><div class="idtop"><img src="logo-white.png" alt=""><span>APP ACCESS</span></div><div class="idbody"><button type="button" class="idav" data-avatar aria-label="Change avatar">${avatarSvg(me.avatar, me.name, 76)}<em>Change</em></button><div class="idinfo"><h3>${esc(me.name)}</h3><dl><dt>Login</dt><dd>${esc(showPhone(me.phone))}</dd><dt>Expires</dt><dd>${esc(me.appExpiry ? fmtD(me.appExpiry) : '–')}</dd></dl></div></div><div class="idfoot"><span class="st">${me.appActive ? '● ACTIVE' : '● EXPIRED'}</span></div></div>`;
    return `<div class="card"><h3 style="font-size:26px;color:var(--head)">${esc(me.name)}</h3><p>Your PSA account holds your books. Add App Access for every topic and full CBT mocks.</p><a class="btn btn-or" href="#join" data-renew="${appItem()}">Get App Access</a></div>`;
  }
  function attendBox(me, a) {
    if (me.type !== 'PREMIUM') return '';
    if (!me.classActive) return `<div class="card"><h3 class="h3">Attendance</h3><p>Renew your Premium Class to check in to classes.</p></div>`;
    a = a || { total: 0, attended: 0, pct: null, missedRow: 0, streak: 0, recent: [], openNow: [] };
    const open = (a.openNow || []).map(o => `<div class="live ${o.checked ? 'done' : ''}"><span>${o.checked ? '✓' : '•'} <b>${esc(o.subject)}</b> · ${esc(o.slot)}</span><span>${o.checked ? 'Checked in' : 'Class on now'}</span></div>`).join('');
    let warn = '';
    const dsa = wa(C.contacts.ceo.phone, `Hello Perpetual Success, this is ${me.name} (${me.id}). I missed class because `);
    if (a.missedRow >= 5) warn = `<div class="alert bad"><span><b>You've missed ${a.missedRow} classes in a row.</b> Your UTME is almost here. Don't continue this way.</span><a class="btn btn-cr sm" href="${dsa}" target="_blank" rel="noopener">Talk to Perpetual Success</a></div>`;
    else if (a.missedRow >= 3) warn = `<div class="alert bad"><span><b>You've missed ${a.missedRow} classes in a row.</b> Please don't fall behind. If something is wrong, tell us.</span><a class="btn btn-cr sm" href="${dsa}" target="_blank" rel="noopener">Message Perpetual Success</a></div>`;
    else if (a.missedRow >= 1 && a.last) warn = `<div class="alert soft"><span>You missed <b>${esc(a.last.subject)}</b> (${esc(fmtD(a.last.date))}). If anything is wrong, message Perpetual Success.</span><a class="btn btn-nv sm" href="${dsa}" target="_blank" rel="noopener">Message her</a></div>`;
    return `<div class="card attend"><h3 class="h3">Class check-in</h3>
      ${open}
      <form id="ciForm" class="ci"><input id="ciCode" inputmode="numeric" maxlength="4" placeholder="4-digit code" aria-label="Class code" autocomplete="off"><button class="btn-or" type="submit">Check in</button></form>
      <p class="note" id="ciMsg">Your tutor reads the code at the start of class. It works for 15 minutes.</p>
      ${warn}
      <div class="astats"><div><b>${a.pct == null ? '–' : a.pct + '%'}</b><span>attendance</span></div><div><b>${a.streak || '0'}</b><span>in a row</span></div><div><b>${a.attended}/${a.total}</b><span>classes</span></div></div>
      ${a.recent && a.recent.length ? `<div class="arec">${a.recent.map(r => `<span class="${r.present ? 'p' : 'x'}" title="${esc(r.subject + ' · ' + r.date)}">${r.present ? '✓' : '✗'} ${esc(r.subject.slice(0, 3))} ${esc(r.date.slice(8))}/${esc(r.date.slice(5, 7))}</span>`).join('')}</div>` : ''}
    </div>`;
  }
  $('dAttend').addEventListener('submit', async e => {
    if (e.target.id !== 'ciForm') return;
    e.preventDefault();
    const code = $('ciCode').value.trim();
    if (!/^\d{4}$/.test(code)) { $('ciMsg').textContent = 'The code has 4 digits.'; return; }
    $('ciMsg').textContent = 'Checking in…';
    try {
      const d = await api('checkin', { code }, 'member');
      if (!d.ok) { $('ciMsg').innerHTML = `<span class="err">${esc(d.msg)}</span>`; return; }
      toast(d.already ? 'You were already checked in for ' + d.subject + '.' : 'Checked in for ' + d.subject + '. Enjoy the class!');
      if (d.attendance) { S.me.attendance = d.attendance; store.set('me', S.me); }
      renderDash();
    } catch (err) { $('ciMsg').textContent = errMsg(err); }
  });
  function mockCard(mk, last, me) {
    const lastBtn = last ? `<a class="btn btn-line sm" href="#mock" data-view="${esc(last.id)}">Last result: ${esc(last.title)}</a>` : '';
    if (!mk) return `<div class="card mockc"><h3 class="h3">PSA Mock</h3><p>The next biweekly mock will show here.</p>${lastBtn}</div>`;
    let body = '', btn = '';
    if (!mk.allowed) body = `<p>${esc(mk.why)}</p>`;
    else if (mk.status === 'soon') { body = `<p>Opens <b>${esc(fmtT(mk.opens))}</b>. You can start any time until ${esc(fmtHM(mk.closes))} sharp.</p>`; }
    else if (mk.status === 'open') {
      if (mk.attempt === 'submitted' || mk.attempt === 'timeup') body = `<p>Submitted. Results drop at <b>${esc(fmtHM(mk.resultsAt))}</b>.</p>`;
      else { body = `<p><b>It's open now!</b> Closes at ${esc(fmtHM(mk.closes))} sharp. ${left(mk.closes - Date.now())} left.</p>`; btn = `<a class="btn btn-or" href="#mock">${mk.attempt === 'running' ? 'Continue my mock' : 'Start the mock'}</a>`; }
    } else if (mk.status === 'closed') body = mk.attempt !== 'none' ? `<p>Submitted. Results drop at <b>${esc(fmtHM(mk.resultsAt))}</b>.</p>` : `<p>This mock has closed. Results drop at ${esc(fmtHM(mk.resultsAt))}.</p>`;
    else { body = mk.attempt !== 'none' ? '<p><b>Results are out!</b></p>' : '<p>Results are out. You did not sit this one.</p>'; if (mk.attempt !== 'none') btn = `<a class="btn btn-or" href="#mock" data-view="${esc(mk.id)}">See my result</a>`; }
    return `<div class="card mockc"><div class="mh"><h3 class="h3">${esc(mk.title)}</h3><span class="pill">${esc(mk.perSubject)} per subject · ${esc(mk.minutes)} min</span></div>${body}<div class="row">${btn}${lastBtn}</div></div>`;
  }
  $('dMock').addEventListener('click', e => { const a = e.target.closest('[data-view]'); S.viewMock = a ? a.dataset.view : null; });
  function dailyBox() {
    const ymd = lagosYmd(), day = Math.floor(new Date(ymd + 'T12:00:00Z') / 86400000);
    const q = dailyQ(), st = store.get('daily', { last: '', streak: 0, ans: {} });
    const mine = st.ans && st.ans[ymd];
    const streak = practiceStreak().n;
    return `<div class="card daily"><div class="mh"><h3 class="h3">Question of the day</h3><span class="pill">${streak ? streak + '-day streak' : 'Start a streak'}</span></div>
      <p class="note">${esc(q.s)} · ${esc(q.t)}</p><p class="dq">${esc(q.q).replace(/\n/g, '<br>')}</p>
      <div class="opts sm">${q.o.map((o, j) => `<button type="button" class="opt ${mine != null ? (j === q.a ? 'right' : j === mine ? 'wrong' : '') : ''}" data-dj="${j}" ${mine != null ? 'disabled' : ''}><span class="k">${OPT[j]}</span><span>${esc(o)}</span></button>`).join('')}</div>
      ${mine != null ? `<div class="feed ${mine === q.a ? 'ok' : 'no'}"><b>${mine === q.a ? 'Correct!' : 'The answer is ' + OPT[q.a]}</b><p>${esc(q.e)}</p><p class="note">Come back tomorrow for a new one.</p></div>` : ''}
    </div>`;
  }
  $('dDaily').addEventListener('click', e => {
    const b = e.target.closest('[data-dj]'); if (!b) return;
    const ymd = lagosYmd(), st = store.get('daily', { last: '', streak: 0, ans: {} });
    if (st.ans && st.ans[ymd] != null) return;
    const y = new Date(new Date(ymd + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);
    st.streak = st.last === y ? (st.streak || 0) + 1 : 1; st.last = ymd;
    st.ans = { [ymd]: +b.dataset.dj };
    store.set('daily', st); markPracticeDay(); bumpToday(); $('dDaily').innerHTML = dailyBox(); $('dStreak').innerHTML = streakHtml(); $('dStats').innerHTML = statChips(); $('dHero').innerHTML = heroHtml();
  });

  // ---------- question of the day, practice streak, weekly leaderboard ----------
  function dailyQ() {
    const ymd = lagosYmd(), day = Math.floor(new Date(ymd + 'T12:00:00Z') / 86400000);
    const p = S.pub && S.pub.qod;
    if (p && S.pub.today === ymd && p.q && p.o && p.o.length === 4) return p;   // today's question from the PSA bank
    return FREE[day % FREE.length];
  }
  const weekOf = ymd => { const d = new Date(ymd + 'T12:00:00Z'), dow = (d.getUTCDay() + 6) % 7; return 'W' + new Date(d - dow * 86400000).toISOString().slice(0, 10); };
  function markPracticeDay() {
    const ymd = lagosYmd(), days = store.get('pdays', []);
    if (days[0] !== ymd) { days.unshift(ymd); store.set('pdays', days.slice(0, 120)); }
  }
  function practiceStreak() {
    const days = store.get('pdays', []), today = lagosYmd();
    const prev = ymd => new Date(new Date(ymd + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);
    if (!days.length) return { n: 0, last: null, today: false };
    let n = 0, want = days[0] === today ? today : prev(today);
    if (days[0] !== today && days[0] !== want) return { n: 0, last: days[0], today: false };
    for (const d of days) { if (d === want) { n++; want = prev(want); } else if (d < want) break; }
    return { n, last: days[0], today: days[0] === today };
  }
  function streakHtml() {
    const s = practiceStreak(), me = meV();
    const go = me && me.appActive ? `<a class="btn btn-or sm" href="#practice">Practise now</a>` : `<a class="btn btn-or sm" href="#free">Take the free test</a>`;
    const mile = { 3: '3 days strong! 💪', 7: 'A full week! 🏆', 14: 'Two weeks non-stop! 🚀', 30: '30 days! You are unstoppable. 👑' };
    let t, btn = '';
    if (s.today) t = `<b>${s.n}-day practice streak!</b> ${mile[s.n] || 'Come back tomorrow to keep it going.'}`;
    else if (s.n > 0) { t = `<b>${s.n}-day streak.</b> Practise today to keep it alive. Even the question of the day counts.`; btn = go; }
    else if (s.last) {
      const ago = Math.round((new Date(lagosYmd() + 'T12:00:00Z') - new Date(s.last + 'T12:00:00Z')) / 86400000);
      const wd = new Date(s.last + 'T12:00:00Z').toLocaleDateString('en-NG', { weekday: 'long', timeZone: 'UTC' });
      t = `<b>You haven't practised since ${ago < 7 ? wd : esc(fmtD(s.last))}.</b> 10 questions today gets you back on track.`; btn = go;
    } else { t = `<b>Start your practice streak today</b> Answer the question of the day or practise any topic.`; btn = go; }
    return `<div class="card streak"><p>${t}</p>${btn}</div>`;
  }
  function bumpToday() { const t = store.get('todayQ', { d: '', n: 0 }), y = lagosYmd(); store.set('todayQ', { d: y, n: (t.d === y ? t.n : 0) + 1 }); }
  function logPractice(right) {
    markPracticeDay(); bumpToday();
    const w = weekOf(lagosYmd()), p = store.get('plog', { w, n: 0, c: 0 });
    if (p.w !== w && p.n) { flushPractice(); }
    const q = store.get('plog', { w, n: 0, c: 0 });
    if (q.w !== w) { q.w = w; q.n = 0; q.c = 0; }
    q.n++; if (right) q.c++;
    store.set('plog', q);
    if (q.n >= 15) flushPractice();
  }
  async function flushPractice() {
    const p = store.get('plog', null);
    if (!p || !p.n || !S.tok || flushPractice.busy) return;
    flushPractice.busy = true;
    const sent = { w: p.w, n: p.n, c: p.c };
    try {
      const r = await api('practiceLog', { week: sent.w, n: sent.n, c: sent.c }, 'member');
      if (r.ok) {
        const now = store.get('plog', { w: sent.w, n: 0, c: 0 });
        if (now.w === sent.w) { now.n = Math.max(0, now.n - sent.n); now.c = Math.max(0, now.c - sent.c); store.set('plog', now); }
      }
    } catch (err) { }
    flushPractice.busy = false;
  }
  async function drawWeek() {
    const box = $('dWeek'); if (!box || !S.tok) return;
    if (!$('dChal').innerHTML) $('dChal').innerHTML = chalCard(null);
    await flushPractice();
    let d; try { d = await api('weekBoard', {}, 'member'); } catch (err) { return; }
    if (!d || !d.ok) return;
    S.week = d;
    $('dChal').innerHTML = chalCard(d);
    const left = Math.max(0, Math.ceil((d.endsAt - Date.now()) / 86400000));
    const rows = d.top.slice(0, 5).map((r, i) => `<div class="lb-row ${r.me ? 'me' : ''}"><span class="lb-pos p${i + 1}">${i + 1}</span><b>${esc(r.name)}${r.me ? ' <em>you</em>' : ''}</b><span>${r.c} correct</span></div>`).join('');
    const mine = d.me && d.me.rank > 5 ? `<div class="lb-row me"><span class="lb-pos">${d.me.rank}</span><b>You</b><span>${d.me.c} correct</span></div>` : '';
    box.innerHTML = `<div class="d7-board"><div class="d7-bh"><h2 class="d5-h">This week's leaderboard</h2><a href="#board" class="lnk">See all ›</a></div>
      <div class="card lb-card">${rows ? rows + mine : '<p class="note">No one has practised yet this week. Answer some questions and take the top spot!</p>'}
      <p class="fine">Top practisers by correct answers · resets in ${left} day${left === 1 ? '' : 's'}</p></div></div>`;
  }
  // ---------- weekly challenge ----------
  function chalCard(d) {
    const c = d && d.challenge;
    const left = d ? Math.max(0, Math.ceil((d.endsAt - Date.now()) / 86400000)) : 7;
    if (c && c.done) return `<a class="d7-chal done" href="#board"><span class="d7-ct"><small>WEEKLY CHALLENGE · DONE</small><b>You scored ${c.score}/${c.max || 400}</b><span>Rank ${c.rank} of ${c.players} · new challenge in ${left} day${left === 1 ? '' : 's'}</span></span><span class="d7-big">#${c.rank}</span></a>`;
    const top = c && c.top && c.top.length ? `<span class="d7-lead">Leading: ${esc(c.top[0].name)} · ${c.top[0].score}/${c.max || 400}</span>` : '<span class="d7-lead">Be the first on the board this week</span>';
    return `<button type="button" class="d7-chal" data-chal><span class="d7-ct"><small>WEEKLY CHALLENGE</small><b>${c && c.started ? 'Finish your challenge' : '40 questions · out of 400'}</b>${top}</span><span class="d7-go">${c && c.started ? 'Continue' : 'Start'}</span></button>`;
  }
  $('dChal').addEventListener('click', e => { if (e.target.closest('[data-chal]')) challengeGo(); });
  async function challengeGo() {
    let d; try { d = await api('challenge', {}, 'member'); } catch (err) { toast(errMsg(err)); return; }
    if (!d.ok) { toast(d.msg); return; }
    if (d.done) { location.hash = '#board'; return; }
    const go = async () => {
      let x; try { x = await api('challenge', { start: 1 }, 'member'); } catch (err) { toast(errMsg(err)); return; }
      if (!x.ok) { toast(x.msg); return; }
      if (x.done) { location.hash = '#board'; return; }
      startExam({ title: 'Weekly Challenge', mode: 'challenge', scale400: true, instant: false, subjects: [...new Set(x.questions.map(q => q.s))], questions: x.questions, end: x.endsAt, back: '#board' });
    };
    if (d.started) { go(); return; }
    confirmBox('Weekly Challenge', `<b>${d.n} questions · ${d.minutes} minutes · marked out of ${d.max || 400} · one try.</b><br>Everyone gets the same questions this week. The best score wins; if scores tie, the faster student wins.<br><small>The timer starts as soon as you tap Start.</small>`, 'Start', go);
  }
  // ---------- PREDICTED UTME SCORE ----------
  // For each of the student's 4 subjects: 60% their recent CBT mock scores + 40% their practice accuracy.
  // With little practice, the estimate is pulled towards the middle, so it never promises too much from a few lucky answers.
  function predictScore() {
    const ts = store.get('tstat', {}), hist = store.get('history', []).filter(h => (h.mode === 'full' || h.mode === 'challenge') && h.per);
    const me = meV();
    const bySub = {}; Object.entries(ts).forEach(([k, v]) => { const s2 = k.split('|')[0]; const o = bySub[s2] || (bySub[s2] = { c: 0, n: 0 }); o.c += v.c || 0; o.n += v.n || 0; });
    let subs = me && me.subjects && me.subjects.length === 4 ? me.subjects.slice() : null;
    if (!subs) subs = ['English'].concat(Object.keys(bySub).filter(x => x !== 'English').sort((a, b) => bySub[b].n - bySub[a].n).slice(0, 3));
    const answered = Object.values(bySub).reduce((a, v) => a + v.n, 0);
    const rows = subs.map(s2 => {
      const pr = bySub[s2] && bySub[s2].n ? bySub[s2].c / bySub[s2].n * 100 : null, n = bySub[s2] ? bySub[s2].n : 0;
      const mk = hist.map(h => h.per[s2]).filter(x => x != null).slice(0, 3), mkAvg = mk.length ? mk.reduce((a, b) => a + b, 0) / mk.length : null;
      let est = null;
      if (pr != null && mkAvg != null) est = 0.6 * mkAvg + 0.4 * pr;
      else if (mkAvg != null) est = mkAvg;
      else if (pr != null) est = 45 + (pr - 45) * Math.min(1, n / 40);
      return { s: s2, est: est == null ? null : Math.max(0, Math.min(100, est)), n, mocks: mk.length };
    });
    const known = rows.filter(r => r.est != null);
    if (answered < 30 || known.length < 2) return { ready: false, answered, need: Math.max(0, 30 - answered) };
    const avgKnown = known.reduce((a, r) => a + r.est, 0) / known.length;
    const total = Math.round(rows.reduce((a, r) => a + (r.est == null ? avgKnown : r.est), 0));
    const sure = known.length === 4 && answered >= 200 && known.some(r => r.mocks);
    const range = sure ? 15 : answered >= 100 ? 25 : 35;
    const weak = weakTopics(3);
    return { ready: true, total, low: Math.max(0, total - range), high: Math.min(400, total + range), rows, answered, sure, weak };
  }
  function predCard(full) {
    const p = predictScore();
    if (!p.ready) return full ? `<div class="card pr7"><small class="pr7-k">PREDICTED UTME SCORE</small><b class="pr7-lock">Answer ${p.need} more question${p.need === 1 ? '' : 's'} to see it</b><p class="note">We work it out from your practice and CBT mocks in your 4 subjects.</p></div>`
      : `<a class="d7-pred lock" href="#tracker"><span><small>PREDICTED UTME SCORE</small><b>Answer ${p.need} more questions to unlock</b></span><i>›</i></a>`;
    const lv = p.total >= 300 ? 'g' : p.total >= 220 ? 'o' : 'r';
    const gap = Math.max(0, 300 - p.total);
    if (!full) return `<a class="d7-pred" href="#tracker"><span><small>PREDICTED UTME SCORE</small><b><em class="${lv}">${p.total}</em>/400</b><span>${gap ? gap + ' marks to 300 · see how' : '300+ zone · keep it there'}</span></span><i>›</i></a>`;
    return `<div class="card pr7"><small class="pr7-k">PREDICTED UTME SCORE</small>
      <div class="pr7-top"><b class="pr7-big ${lv}">${p.total}<small>/400</small></b><span class="pr7-rg">Likely between <b>${p.low}</b> and <b>${p.high}</b>${p.sure ? '' : '<br><i>More practice and a CBT mock make this more accurate.</i>'}</span></div>
      <div class="pr7-subs">${p.rows.map(r => `<div class="pr7-s"><span>${esc(r.s)}</span><em>${r.est == null ? '–' : Math.round(r.est)}<small>/100</small></em></div>`).join('')}</div>
      ${gap && p.weak.length ? `<p class="pr7-tip"><b>To reach 300, fix these first:</b></p><div class="pr7-weak">${p.weak.map(w => `<button type="button" class="tab" data-wk="${esc(w.k)}">${esc(w.t)} · ${w.p}%</button>`).join('')}</div>` : gap ? '<p class="pr7-tip">Practise more topics and take a full CBT mock to see what to fix.</p>' : '<p class="pr7-tip">You are in the 300+ zone. Keep practising so it stays there.</p>'}
      <p class="fine">An estimate from your practice (40%) and recent CBT mocks (60%) on this phone. It is not a promise of your JAMB score.</p></div>`;
  }
  // ---------- BADGES & STREAK REWARDS ----------
  function bestStreak() {
    const days = [...new Set(store.get('pdays', []))].sort(); let best = 0, run = 0, prev = null;
    days.forEach(d => { const p2 = prev ? new Date(new Date(prev + 'T12:00:00Z').getTime() + 86400000).toISOString().slice(0, 10) : null; run = p2 === d ? run + 1 : 1; best = Math.max(best, run); prev = d; });
    return Math.max(best, practiceStreak().n);
  }
  function badgeStats() {
    const ts = store.get('tstat', {}), tot = (S.me && S.me.totals) || {};
    const la = Object.values(ts).reduce((a, v) => a + (v.n || 0), 0), lc = Object.values(ts).reduce((a, v) => a + (v.c || 0), 0);
    const answered = Math.max(la, tot.answered || 0), correct = la >= (tot.answered || 0) ? lc : tot.correct || 0;
    const hist = store.get('history', []), mocks = hist.filter(h => h.mode === 'full');
    const war = store.get('warLog', { played: 0, won: 0 });
    return { answered, acc: answered ? Math.round(correct / answered * 100) : 0, streak: bestStreak(), mocks: mocks.length, best400: Math.max(0, ...mocks.map(h => h.total || 0)), ch: (store.get('chWeeks', []) || []).length, warPlayed: war.played || 0, warWon: war.won || 0 };
  }
  const BADGES = [
    ['q1', '🌱', 'First step', 'Answer your first question', x => x.answered, 1],
    ['q100', '💯', 'Century', 'Answer 100 questions', x => x.answered, 100],
    ['q500', '📘', 'Bookworm', 'Answer 500 questions', x => x.answered, 500],
    ['q1000', '🧠', 'Brainbox', 'Answer 1,000 questions', x => x.answered, 1000],
    ['q2500', '🚀', 'Rocket', 'Answer 2,500 questions', x => x.answered, 2500],
    ['q5000', '👑', 'Legend', 'Answer 5,000 questions', x => x.answered, 5000],
    ['s3', '🔥', 'On fire', 'Practise 3 days in a row', x => x.streak, 3],
    ['s7', '🏅', 'One week strong', 'Practise 7 days in a row', x => x.streak, 7],
    ['s14', '⚡', 'Two weeks non-stop', 'Practise 14 days in a row', x => x.streak, 14],
    ['s30', '🏆', 'Unstoppable', 'Practise 30 days in a row', x => x.streak, 30],
    ['acc', '🎯', 'Sharpshooter', '80% accuracy after 200+ questions', x => x.answered >= 200 ? x.acc : 0, 80],
    ['m1', '📝', 'First CBT', 'Finish a full CBT mock', x => x.mocks, 1],
    ['m5', '🗂️', 'Mock master', 'Finish 5 full CBT mocks', x => x.mocks, 5],
    ['c300', '🌟', '300 club', 'Score 300+ in a full CBT mock', x => x.best400, 300],
    ['ch1', '⚡', 'Challenger', 'Take a Weekly Challenge', x => x.ch, 1],
    ['ch4', '📅', 'Every week', 'Take 4 Weekly Challenges', x => x.ch, 4],
    ['w1', '⚔️', 'Warrior', 'Play in a War Room', x => x.warPlayed, 1],
    ['wwin', '🥇', 'War champion', 'Finish 1st in a War Room', x => x.warWon, 1]
  ];
  function badgeList() { const x = badgeStats(); return BADGES.map(([id, ic, name, how, f, need]) => { const v = f(x); return { id, ic, name, how, need, v: Math.min(v, need), got: v >= need }; }); }
  /** Shows a toast the first time a badge is earned on this phone. */
  function checkNewBadges() {
    const seen = store.get('badgesSeen', null), got = badgeList().filter(b => b.got).map(b => b.id);
    if (seen === null) { store.set('badgesSeen', got); return; }
    const fresh = got.filter(id => !seen.includes(id));
    if (fresh.length) { const b = BADGES.find(x => x[0] === fresh[fresh.length - 1]); toast(`${b[1]} New badge: ${b[2]}!`, 4500); store.set('badgesSeen', got); }
  }
  function badgeStrip() {
    const L = badgeList(), got = L.filter(b => b.got), next = L.filter(b => !b.got).sort((a, b) => b.v / b.need - a.v / a.need)[0];
    return `<a class="d7-bdg" href="#me" data-badges><span class="d7-bi">${got.slice(-4).map(b => `<i>${b.ic}</i>`).join('') || '<i>🏅</i>'}</span><span class="d7-bt"><b>${got.length} of ${L.length} badges</b><small>${next ? 'Next: ' + esc(next.name) + ' · ' + next.v.toLocaleString('en-NG') + '/' + next.need.toLocaleString('en-NG') : 'You have them all! 👑'}</small></span><i>›</i></a>`;
  }
  function badgeGrid() {
    const L = badgeList(), s7 = practiceStreak().n;
    const share = `I've practised ${s7} day${s7 === 1 ? '' : 's'} in a row on the PSA app 🔥 and earned ${L.filter(b => b.got).length} badges. Join me: ${location.origin + location.pathname}`;
    return `<div class="bdg-grid">${L.map(b => `<div class="bdg ${b.got ? 'got' : ''}"><span class="bdg-ic">${b.ic}</span><b>${esc(b.name)}</b><small>${b.got ? 'Earned ✓' : esc(b.how)}</small>${b.got ? '' : `<span class="bdg-bar"><i style="width:${Math.round(b.v / b.need * 100)}%"></i></span>`}</div>`).join('')}</div>
      ${s7 >= 3 ? `<a class="btn btn-line sm" style="margin-top:10px" href="https://wa.me/?text=${encodeURIComponent(share)}" target="_blank" rel="noopener">Share my ${s7}-day streak 🔥</a>` : ''}`;
  }

  // ---------- WAR ROOM (no account needed) ----------
  const WR = { last: null, poll: null, mode: 'one', one: 'Chemistry', four: ['Mathematics', 'Physics', 'Chemistry'], count: 20, close: 'h1', custom: '' };
  const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const warId = () => { const m = (location.hash || '').match(/[?&]r=([A-Za-z0-9]{6})/); return m ? m[1].toUpperCase() : ''; };
  const warLink = id => location.origin + location.pathname + '#war?r=' + id;
  function warDevice() { let d = store.get('dev', ''); if (!d) { d = Array.from(crypto.getRandomValues(new Uint8Array(10)), b => b.toString(16).padStart(2, '0')).join(''); store.set('dev', d); } return d; }
  const warPid = id => (store.get('warPids', {}) || {})[id] || '';
  function warSavePid(id, pid) { const m = store.get('warPids', {}) || {}; m[id] = pid; const ks = Object.keys(m); if (ks.length > 30) delete m[ks[0]]; store.set('warPids', m); }
  function lagosTime(ymd, hm) { return new Date(ymd + 'T' + hm + ':00+01:00').getTime(); }
  function warCloseAt() {
    const now = Date.now(), today = lagosYmd(), tomorrow = new Date(new Date(today + 'T12:00:00+01:00').getTime() + 86400000).toISOString().slice(0, 10);
    if (WR.close === 'h1') return now + 3600000;
    if (WR.close === 'h3') return now + 3 * 3600000;
    if (WR.close === 'six') { const t = lagosTime(today, '18:00'); return t - now > 10 * 60000 ? t : lagosTime(tomorrow, '18:00'); }
    if (WR.close === 'mid') return lagosTime(tomorrow, '00:00');
    const v = WR.custom ? new Date(WR.custom).getTime() : 0; return v || 0;
  }
  const fmtClose = t => { try { return new Date(t).toLocaleString('en-NG', { weekday: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Africa/Lagos' }); } catch (e) { return new Date(t).toLocaleString(); } };
  async function drawWar() {
    clearInterval(WR.poll);
    const id = warId();
    if (!id) { warCreateForm(); return; }
    if (WR.last && WR.last.room && WR.last.room.id === id) warPaint(WR.last);
    else $('warBox').innerHTML = '<div class="r5-empty">Opening the War Room…</div>';
    await warRefresh(id);
    WR.poll = setInterval(() => { if (location.hash.startsWith('#war') && warId() === id && !document.hidden) warRefresh(id); else clearInterval(WR.poll); }, 15000);
  }
  async function warRefresh(id) {
    try { const d = await api('warBoard', { room: id, pid: warPid(id) }); if (!d.ok) { $('warBox').innerHTML = `<div class="card"><p class="err">${esc(d.msg)}</p><a class="btn btn-or" href="#war">Open your own War Room</a></div>`; return; } WR.last = d; if (warId() === id) warPaint(d); }
    catch (err) { if (!WR.last) $('warBox').innerHTML = `<div class="r5-empty">${esc(errMsg(err))}</div>`; }
  }
  function warCreateForm() {
    const me = meV(), nm = store.get('warName', '') || (me ? me.name.split(' ')[0] : '');
    const subs = ['English', 'Mathematics', 'Physics', 'Chemistry', 'Biology'], others = subs.filter(x => x !== 'English');
    const chip = (attr, val, on, label) => `<button type="button" class="tab ${on ? 'on' : ''}" ${attr}="${esc(val)}">${esc(label || val)}</button>`;
    const six = lagosTime(lagosYmd(), '18:00') - Date.now() > 10 * 60000 ? '6 pm today' : '6 pm tomorrow';
    $('warBox').innerHTML = `<div class="card war-make">
      <h3 class="h3">Open a War Room</h3><p class="note">Pick the questions, set when it closes, then send the link to up to 9 friends. Nobody needs an account.</p>
      <label class="f" for="warName">Your name</label><input id="warName" maxlength="24" value="${esc(nm)}" placeholder="e.g. Tunde">
      <label class="f">Subjects</label><div class="seg war-seg">${chip('data-wm', 'one', WR.mode === 'one', 'One subject')}${chip('data-wm', 'four', WR.mode === 'four', 'Four subjects')}</div>
      <div class="r5-chips war-chips">${WR.mode === 'one' ? subs.map(x => chip('data-w1', x, WR.one === x)).join('') : `<button type="button" class="tab on" disabled>English</button>` + others.map(x => chip('data-w4', x, WR.four.includes(x))).join('')}</div>
      ${WR.mode === 'four' ? '<p class="note">English is fixed. Pick your 3 other subjects, e.g. Biology students pick Biology.</p>' : ''}
      <label class="f">Number of questions</label><div class="r5-chips war-chips">${[10, 20, 40].map(n => chip('data-wc', n, WR.count === n, n + ' questions')).join('')}</div>
      <p class="note">${WR.count} questions · ${WR.count / 2} minutes for each person.</p>
      <label class="f">Room closes</label><div class="r5-chips war-chips">${chip('data-wt', 'h1', WR.close === 'h1', 'In 1 hour')}${chip('data-wt', 'h3', WR.close === 'h3', 'In 3 hours')}${chip('data-wt', 'six', WR.close === 'six', six)}${chip('data-wt', 'mid', WR.close === 'mid', '12 midnight')}${chip('data-wt', 'pick', WR.close === 'pick', 'Pick a time')}</div>
      ${WR.close === 'pick' ? `<input type="datetime-local" id="warWhen" value="${esc(WR.custom)}">` : ''}
      <p class="note" id="warWhenTxt">${warCloseAt() ? 'Closes ' + esc(fmtClose(warCloseAt())) + '. After that, nobody can play.' : 'Pick the date and time it closes.'}</p>
      <div class="err" id="warErr"></div>
      <button type="button" class="btn-or war-go" id="warGo">Open War Room</button></div>
      <p class="fine" style="text-align:center">Up to 10 people in a room · same questions for everyone · one try each</p>`;
  }
  $('warBox').addEventListener('click', async e => {
    const t = e.target.closest('button'); if (!t) return;
    const nmEl = $('warName'); if (nmEl) store.set('warName', nmEl.value.trim());
    if (t.dataset.wm) { WR.mode = t.dataset.wm; warCreateForm(); return; }
    if (t.dataset.w1) { WR.one = t.dataset.w1; warCreateForm(); return; }
    if (t.dataset.w4) { const x = t.dataset.w4, i = WR.four.indexOf(x); if (i >= 0) WR.four.splice(i, 1); else { if (WR.four.length >= 3) WR.four.shift(); WR.four.push(x); } warCreateForm(); return; }
    if (t.dataset.wc) { WR.count = Number(t.dataset.wc); warCreateForm(); return; }
    if (t.dataset.wt) { WR.close = t.dataset.wt; warCreateForm(); return; }
    if (t.id === 'warGo') {
      const name = $('warName').value.trim(), subjects = WR.mode === 'one' ? [WR.one] : ['English'].concat(WR.four), closes = warCloseAt();
      if (name.length < 2) { $('warErr').textContent = 'Type your name.'; return; }
      if (WR.mode === 'four' && WR.four.length !== 3) { $('warErr').textContent = 'Pick 3 subjects besides English.'; return; }
      if (!closes || closes < Date.now() + 10 * 60000) { $('warErr').textContent = 'Pick a closing time at least 10 minutes from now.'; return; }
      t.disabled = true; $('warErr').textContent = 'Opening…';
      try {
        const d = await api('warCreate', { name, subjects: subjects.join(','), count: WR.count, closes, device: warDevice() });
        if (!d.ok) { $('warErr').textContent = d.msg; t.disabled = false; return; }
        warSavePid(d.room.id, d.pid); WR.last = d; location.hash = '#war?r=' + d.room.id;
      } catch (err) { $('warErr').textContent = errMsg(err); t.disabled = false; }
      return;
    }
    if (t.id === 'warJoin') {
      const id = warId(), name = $('warJoinName').value.trim(); if (name.length < 2) { $('warJErr').textContent = 'Type your name.'; return; }
      store.set('warName', name); t.disabled = true;
      try { const d = await api('warJoin', { room: id, name }); if (!d.ok) { $('warJErr').textContent = d.msg; t.disabled = false; return; } if (d.pid) warSavePid(id, d.pid); WR.last = d; warPaint(d); } catch (err) { $('warJErr').textContent = errMsg(err); t.disabled = false; }
      return;
    }
    if (t.id === 'warStart') {
      const id = warId(); t.disabled = true;
      try {
        const d = await api('warStart', { room: id, pid: warPid(id) });
        if (!d.ok) { toast(d.msg); t.disabled = false; warRefresh(id); return; }
        clearInterval(WR.poll);
        startExam({ title: 'War Room ' + id, mode: 'war', warRoom: id, warPid: warPid(id), instant: false, subjects: d.subjects.filter(s2 => d.questions.some(q => q.s === s2)), questions: d.questions, end: d.endsAt, back: '#war?r=' + id });
      } catch (err) { toast(errMsg(err)); t.disabled = false; }
      return;
    }
    if (t.id === 'warCopy') { try { await navigator.clipboard.writeText(warLink(warId())); toast('Link copied. Paste it to your friends.'); } catch (err) { toast(warLink(warId())); } return; }
  });
  $('warBox').addEventListener('change', e => { if (e.target.id === 'warWhen') { WR.custom = e.target.value; $('warWhenTxt').textContent = warCloseAt() ? 'Closes ' + fmtClose(warCloseAt()) + '. After that, nobody can play.' : 'Pick the date and time it closes.'; } });
  function warPaint(d) {
    const r = d.room, me = d.me, link = warLink(r.id), mm = s2 => Math.floor(s2 / 60) + ':' + String(s2 % 60).padStart(2, '0');
    const subj = r.subjects.length === 1 ? r.subjects[0] : r.subjects.join(', ');
    const invite = `⚔️ ${me ? me.name : r.host} is challenging you in the PSA War Room!\n📍 ${subj} · ${r.count} questions · ${r.minutes} minutes\n📍 Closes ${fmtClose(r.closes)}\nJoin here, no account needed 👇\n${link}`;
    const players = d.done.length + d.rest.length;
    const board = d.done.map((p, i) => `<div class="lb-row ${p.me ? 'me' : ''}"><span class="lb-pos p${i + 1}">${i + 1}</span><b>${esc(p.name)}${p.me ? ' <em>you</em>' : ''}</b><span>${p.right}/${r.count} · ${mm(p.secs)}</span></div>`).join('')
      + d.rest.map(p => `<div class="lb-row wait ${p.me ? 'me' : ''}"><span class="lb-pos">–</span><b>${esc(p.name)}${p.me ? ' <em>you</em>' : ''}</b><span>${r.closed ? 'did not play' : p.status === 'playing' ? 'playing…' : 'not started'}</span></div>`).join('');
    const myPos = me && me.status === 'done' ? d.done.findIndex(p => p.me) + 1 : 0;
    const resultTxt = '⚔️ PSA War Room result (' + subj + ')\n' + d.done.slice(0, 10).map((p, i) => (['🥇', '🥈', '🥉'][i] || (i + 1) + '.') + ' ' + p.name + ' ' + p.right + '/' + r.count).join('\n') + '\nStart your own: ' + warLink('').replace(/\?r=$/, '');
    let action = '';
    if (r.closed) action = d.done.length ? `<div class="war-win"><b>${esc(d.done[0].name)}</b> wins with ${d.done[0].right}/${r.count}!</div>` : '<div class="lb-me">This War Room closed before anyone played.</div>';
    else if (!me) action = r.full ? '<div class="lb-me">This War Room is full (10 people).</div>' : `<div class="card war-join"><b>${esc(r.host)} invited you</b><label class="f" for="warJoinName">Your name</label><input id="warJoinName" maxlength="24" value="${esc(store.get('warName', '') || (meV() ? meV().name.split(' ')[0] : ''))}" placeholder="e.g. Kemi"><div class="err" id="warJErr"></div><button type="button" class="btn-or war-go" id="warJoin">Join the War Room</button></div>`;
    else if (me.status === 'done') action = `<div class="lb-me">You: <b>${ordinal(myPos)}</b> of ${d.done.length} so far · <b>${d.done[myPos - 1].right}/${r.count}</b></div>`;
    else action = `<button type="button" class="btn-or war-go" id="warStart">${me.status === 'playing' ? 'Continue my turn' : 'Start my turn'}</button><p class="note" style="text-align:center">${r.count} questions · ${r.minutes} minutes · one try. The timer starts when you tap.</p>`;
    $('warBox').innerHTML = `<div class="card war-room"><div class="war-top"><span class="war-code">Room ${esc(r.id)}</span><span class="war-st ${r.closed ? 'x' : ''}">${r.closed ? 'CLOSED' : 'OPEN'}</span></div>
        <b class="war-t">${esc(r.host)}'s War Room</b><p class="note">${esc(subj)} · ${r.count} questions · ${r.minutes} min · ${players}/${r.max} people</p>
        <p class="war-close">${r.closed ? 'Closed ' : 'Closes '}<b>${esc(fmtClose(r.closes))}</b></p></div>
      ${action}
      ${!r.closed && me ? `<div class="card war-share"><b>Invite friends</b><p class="note">Send this link. Anyone who opens it before the closing time can play.</p><div class="war-link">${esc(link)}</div><div class="accrow"><button type="button" class="btn-line sm" id="warCopy">Copy link</button><a class="btn btn-or sm" href="https://wa.me/?text=${encodeURIComponent(invite)}" target="_blank" rel="noopener">Share on WhatsApp</a></div></div>` : ''}
      <h2 class="d5-h">Scoreboard</h2><div class="card lb-card">${board || '<p class="note">No one yet.</p>'}</div>
      <p class="fine">Most correct first. If scores tie, the faster time wins.${r.closed ? '' : ' Updates by itself.'}</p>
      ${r.closed && d.done.length ? `<a class="btn btn-line" style="width:100%" href="https://wa.me/?text=${encodeURIComponent(resultTxt)}" target="_blank" rel="noopener">Share the result</a>` : ''}
      ${S.tok ? `<a class="btn btn-line" style="width:100%;margin-top:10px" href="#war">Open a new War Room</a>` : `<div class="card war-cta"><b>Want more practice like this?</b><p class="note">PSA has 10,000 UTME questions, summary notes, CBT mocks and live classes.</p><a class="btn btn-or sm" href="#login" data-signup>Create a free account</a> <a class="btn btn-line sm" href="#war">Open your own War Room</a></div>`}`;
  }

  // ---------- leaderboard page ----------
  let lbTab = 'ch';
  async function drawBoard() {
    const paint = d => {
      if (!d) { $('lbBox').innerHTML = '<div class="r5-empty">Loading…</div>'; return; }
      const left = Math.max(0, Math.ceil((d.endsAt - Date.now()) / 86400000));
      $('lbSub').textContent = 'This week · resets in ' + left + ' day' + (left === 1 ? '' : 's');
      $('lbTabs').querySelectorAll('[data-lb]').forEach(b => b.classList.toggle('on', b.dataset.lb === lbTab));
      const medal = i => `<span class="lb-pos p${i + 1}">${i + 1}</span>`;
      const mm = s2 => Math.floor(s2 / 60) + ':' + String(s2 % 60).padStart(2, '0');
      let html = '';
      if (lbTab === 'ch') {
        const mine = d.chMe ? `<div class="lb-me">Your score: <b>${d.chMe.score}/${d.max || 400}</b> · rank <b>${d.chMe.rank}</b> of ${d.chOf}</div>` : `<button type="button" class="btn-or lb-start" data-chal>Take this week's challenge</button>`;
        html = mine + (d.challenge.length ? `<div class="card lb-card">${d.challenge.map((r, i) => `<div class="lb-row ${r.me ? 'me' : ''}">${medal(i)}<b>${esc(r.name)}${r.me ? ' <em>you</em>' : ''}</b><span>${r.score}/${d.max || 400} · ${mm(r.secs)}</span></div>`).join('')}</div>` : '<div class="r5-empty">No one has taken this week\'s challenge yet. Be the first!</div>') + '<p class="fine">Best score first. If scores tie, the faster time wins. One try each week.</p>';
      } else {
        const mine = d.pracMe ? `<div class="lb-me">You: <b>${d.pracMe.c} correct</b> · rank <b>${d.pracMe.rank}</b> of ${d.pracOf}</div>` : '<div class="lb-me">Practise any topic or take a CBT mock to join the board.</div>';
        html = mine + (d.practice.length ? `<div class="card lb-card">${d.practice.map((r, i) => `<div class="lb-row ${r.me ? 'me' : ''}">${medal(i)}<b>${esc(r.name)}${r.me ? ' <em>you</em>' : ''}</b><span>${r.c} correct</span></div>`).join('')}</div>` : '<div class="r5-empty">No one has practised yet this week.</div>') + '<p class="fine">Everyone who answered questions this week, ranked by correct answers in practice and CBT mocks.</p>';
      }
      $('lbBox').innerHTML = html;
    };
    paint(drawBoard.last || null);
    await flushPractice();
    try { const d = await api('boards', {}, 'member'); if (d.ok) { drawBoard.last = d; if (location.hash === '#board') paint(d); } } catch (err) { if (!drawBoard.last) $('lbBox').innerHTML = `<div class="r5-empty">${esc(errMsg(err))}</div>`; }
  }
  $('lbTabs').addEventListener('click', e => { const b = e.target.closest('[data-lb]'); if (!b) return; lbTab = b.dataset.lb; drawBoard(); });
  $('lbBox').addEventListener('click', e => { if (e.target.closest('[data-chal]')) challengeGo(); });

  // ---------- mistakes & weak topics ----------
  // Every wrong answer is kept (newest first, up to 200) until the student gets that question right.
  function noteAnswer(q, j) {
    if (!q || !q.id) return;
    logPractice(j === q.a);
    let w = store.get('wrongs', []);
    const had = w.findIndex(x => x.id === q.id);
    if (j === q.a) { if (had >= 0) { w.splice(had, 1); store.set('wrongs', w); } return; }
    if (had >= 0) w.splice(had, 1);
    w.unshift({ id: q.id, s: q.s, t: q.t, l: q.l, q: q.q, o: q.o, a: q.a, e: q.e, img: q.img });
    store.set('wrongs', w.slice(0, 200));
  }
  function practiceMistakes() {
    const w = store.get('wrongs', []);
    if (!w.length) { toast('No mistakes to redo. Well done!'); return; }
    if (!meV() || !meV().appActive) { location.hash = '#practice'; return; }
    const qs = shuffleQs(w.slice()).slice(0, 40);
    startExam({ title: 'Redo my mistakes', mode: 'practice', instant: true, subjects: [...new Set(qs.map(q => q.s))], questions: qs, back: '#practice' });
    toast('Get a question right and it leaves your mistakes list.', 4000);
  }
  function weakTopics(k) {
    const ts = store.get('tstat', {});
    return Object.entries(ts).filter(([, v]) => v.n >= 5).map(([key, v]) => ({ k: key, s: key.split('|')[0], t: key.split('|')[1], p: Math.round(v.c / v.n * 100), n: v.n }))
      .filter(w => w.p < 70).sort((a, b) => a.p - b.p).slice(0, k || 5);
  }
  async function practiceWeak() {
    const me = meV(); if (!me) return;
    if (!me.appActive) { location.hash = '#practice'; return; }
    const weak = weakTopics(3);
    if (!weak.length) { toast('No weak topics yet. Answer at least 5 questions in a topic first.', 4000); return; }
    toast('Getting questions from your weakest topics…');
    try {
      const seen = store.get('seen', {}), wr = new Set(store.get('wrongs', []).map(x => x.id));
      let qs = [];
      for (const w of weak) {
        const d = await topicQsGet(w.s, w.t);
        if (!d.ok) continue;
        const rank = q => (wr.has(q.id) ? 0 : !seen[q.id] ? 1 : 2) + Math.random() * 0.5;
        qs = qs.concat(d.questions.slice().sort((a, b) => rank(a) - rank(b)).slice(0, 10));
      }
      if (!qs.length) { toast('Could not get questions. Check your internet.'); return; }
      startExam({ title: 'My weak topics', mode: 'practice', instant: true, subjects: [...new Set(qs.map(q => q.s))], questions: qs, back: '#tracker' });
    } catch (err) { toast(errMsg(err)); }
  }

  // ---------- practice ----------
  let prSub = 'English', prOpen = null;
  function topicCounts() { return (S.pub && S.pub.topics) || {}; }
  function drawPractice() {
    const me = meV(); if (!me) return;
    $('prLock').innerHTML = me.appActive ? '' : `<div class="r5-lock"><span class="mic c-or">${icon('lock')}</span><span><b>Topic practice is part of App Access</b><small>You can see every topic. Get App Access to practise them.</small></span><a class="btn btn-or sm" href="#join" data-renew="${appItem()}">Get access</a></div>`;
    const counts = topicCounts(), stats = store.get('tstat', {});
    $('prSubs').innerHTML = SUBJECTS.map(s => {
      const n = Object.keys(counts).filter(k => k.startsWith(s + '|')).reduce((a, k) => a + counts[k], 0);
      return `<button type="button" role="tab" aria-selected="${s === prSub}" class="tab ${s === prSub ? 'on' : ''}" data-s="${esc(s)}">${esc(s)}${n ? `<em>${n}</em>` : ''}</button>`;
    }).join('');
    const extra = Object.keys(counts).filter(k => k.startsWith(prSub + '|')).map(k => k.split('|')[1]).filter(t => !window.SYLLABUS[prSub].includes(t));
    const all = window.SYLLABUS[prSub].concat(extra);
    const live = all.filter(t => counts[prSub + '|' + t]), soon = all.filter(t => !counts[prSub + '|' + t]);
    const qTot = live.reduce((a, t) => a + counts[prSub + '|' + t], 0);
    const st = live.map(t => stats[prSub + '|' + t]).filter(Boolean), ans = st.reduce((a, x) => a + x.n, 0), cor = st.reduce((a, x) => a + x.c, 0);
    $('prSum').innerHTML = `<div class="r5-sum"><div><b>${live.length}</b><small>topics ready</small></div><div><b>${qTot.toLocaleString('en-NG')}</b><small>questions</small></div><div><b>${ans ? Math.round(cor / ans * 100) + '%' : '–'}</b><small>your accuracy</small></div></div>`;
    const saved = store.get('saved', []), wrongs = store.get('wrongs', []), weakN = weakTopics(3).length;
    const qt = (k, ic, c, t, d) => `<button type="button" class="r5-qt" data-q="${k}"><span class="mic ${c}">${icon(ic)}</span><b>${t}</b><small>${d}</small></button>`;
    $('prQuick').innerHTML = qt('redo', 'redo', 'c-rd', 'Mistakes', wrongs.length ? wrongs.length + ' to fix' : 'None yet') + qt('weak', 'target', 'c-bl', 'Weak topics', weakN ? weakN + ' topic' + (weakN > 1 ? 's' : '') : 'None yet') + qt('saved', 'star', 'c-yl', 'Saved', saved.length + ' saved') + qt('rapid', 'bolt', 'c-pu', 'Rapid fire', '60 seconds');
    const qv = ($('prQ').value || '').trim().toLowerCase(), match = t => !qv || t.toLowerCase().includes(qv);
    const row = (t, k) => {
      const n = counts[prSub + '|' + t] || 0, x = stats[prSub + '|' + t], p = x && x.n ? Math.round(x.c / x.n * 100) : null;
      const ring = p == null ? `<span class="r5-no">${k + 1}</span>` : `<span class="r5-pr ${p >= 70 ? 'g' : p >= 50 ? 'o' : 'r'}" style="--p:${p}"><i>${p}%</i></span>`;
      return `<div class="tp${prOpen === t ? ' open' : ''}"><button type="button" class="topic r5-row" data-t="${esc(t)}" aria-expanded="${prOpen === t}">${ring}<span class="r5-rt"><b>${esc(t)}</b><small>${n} question${n > 1 ? 's' : ''}${x && x.n ? ` · ${x.n} answered` : ''}</small></span><i class="r5-ch">›</i></button>${prOpen === t ? '<div class="lv" id="lvBox"><p class="note">Loading…</p></div>' : ''}</div>`;
    };
    const liveF = live.filter(match), soonF = soon.filter(match);
    $('prCount').textContent = live.length + ' of ' + all.length + ' ready';
    $('prTopics').innerHTML = (liveF.length ? `<div class="r5-list">${liveF.map((t) => row(t, all.indexOf(t))).join('')}</div>` : (qv ? '' : '<div class="r5-empty">Questions for this subject are being written. Check back soon.</div>')) +
      (soonF.length ? `<details class="r5-soon" ${qv ? 'open' : ''}><summary>Coming soon <span>${soonF.length} topic${soonF.length > 1 ? 's' : ''}</span></summary><div class="r5-soonl">${soonF.map(t => `<span>${esc(t)}</span>`).join('')}</div></details>` : '') +
      (qv && !liveF.length && !soonF.length ? '<div class="r5-empty">No topic matches your search.</div>' : '');
    if (prOpen && live.includes(prOpen)) loadTopic(prOpen);
  }
  $('prQ').addEventListener('input', () => { prOpen = null; drawPractice(); });
  $('prQuick').addEventListener('click', e => {
    const b = e.target.closest('[data-q]'); if (!b) return;
    const k = b.dataset.q;
    if (k === 'rapid') { location.hash = '#rapid'; return; }
    if (!meV().appActive) { S.plan = appItem(); S.joinItem = null; location.hash = '#join'; return; }
    if (k === 'saved') practiceSaved(); else if (k === 'redo') practiceMistakes(); else if (k === 'weak') practiceWeak();
  });
  $('prLock').addEventListener('click', e => { const a = e.target.closest('[data-renew]'); if (a) { S.plan = a.dataset.renew; S.joinItem = null; } });
  $('prSubs').addEventListener('click', e => { const b = e.target.closest('.tab'); if (b) { prSub = b.dataset.s; prOpen = null; $('prQ').value = ''; drawPractice(); } });
  $('prTopics').addEventListener('click', e => {
    if (e.target.closest('[data-saved]')) { practiceSaved(); return; }
    if (e.target.closest('[data-redo]')) { practiceMistakes(); return; }
    if (e.target.closest('[data-weak]')) { practiceWeak(); return; }
    const lv = e.target.closest('[data-lv]');
    if (lv) { startTopic(lv.dataset.lv); return; }
    const b = e.target.closest('.topic'); if (!b || b.disabled) return;
    if (!meV().appActive) { S.plan = appItem(); S.joinItem = null; location.hash = '#join'; return; }
    prOpen = prOpen === b.dataset.t ? null : b.dataset.t; drawPractice();
  });
  let topicQs = [];
  // a topic's questions are kept for 20 minutes, so reopening it does not download it again
  const TQ = {};
  async function topicQsGet(s, t) {
    const k = s + '|' + t, hit = TQ[k];
    if (hit && Date.now() - hit.at < 20 * 60000) return hit.d;
    const d = await api('questions', { subject: s, topic: t }, 'member');
    if (d.ok) TQ[k] = { at: Date.now(), d };
    return d;
  }
  async function loadTopic(t) {
    try {
      const d = await topicQsGet(prSub, t);
      const box = $('lvBox'); if (!box) return;
      if (!d.ok) { box.innerHTML = `<p class="err">${esc(d.msg)}</p>`; return; }
      topicQs = d.questions;
      const seen = store.get('seen', {});
      const fresh = topicQs.filter(q => !seen[q.id]).length;
      box.innerHTML = `<p class="note">${topicQs.length} questions · ${fresh} you haven't tried yet. Shuffled into a new order every time, with the answer and explanation after each one.</p><div class="lvb">
        <button type="button" class="btn-or" data-lv="all">Start · all ${topicQs.length}</button>
        ${fresh && fresh < topicQs.length ? `<button type="button" class="btn-line" data-lv="new">New only (${fresh})</button>` : ''}
      </div>`;
    } catch (err) { const box = $('lvBox'); if (box) box.innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; }
  }
  function startTopic(lv) {
    const seen = store.get('seen', {});
    let qs = topicQs.slice();
    if (lv === 'new') qs = qs.filter(q => !seen[q.id]);
    if (!qs.length) return;
    store.set('lastTopic', { s: prSub, t: prOpen, ids: topicQs.map(q => q.id) });
    startExam({ title: prSub + ': ' + prOpen + (lv === 'new' ? ' · New' : ''), mode: 'practice', instant: true, subjects: [prSub], questions: shuffleQs(qs), back: '#practice' });
  }
  function practiceSaved() {
    const saved = store.get('saved', []);
    if (!saved.length) { toast('No saved questions yet. Tap ☆ Save on any practice question.'); return; }
    if (!meV() || !meV().appActive) { location.hash = '#practice'; return; }
    startExam({ title: 'My saved questions', mode: 'practice', instant: true, subjects: [...new Set(saved.map(q => q.s))], questions: saved, back: '#practice' });
  }

  // ---------- full CBT ----------
  let fullPicked = ['English'], fullMode = 'full';
  function drawFull() {
    const me = meV(); if (!me) return;
    if (me.subjects && me.subjects.length === 4 && fullPicked.length === 1) fullPicked = me.subjects.slice();
    $('fullLock').innerHTML = me.appActive ? '' : `<div class="r5-lock"><span class="mic c-or">${icon('lock')}</span><span><b>CBT mocks are part of App Access</b><small>Practise under real exam conditions as often as you like.</small></span><a class="btn btn-or sm" href="#join" data-renew="${appItem()}">Get access</a></div>`;
    const md = (k, t, q, tm) => `<button type="button" class="r5-mode ${fullMode === k ? 'on' : ''}" data-mode="${k}" aria-pressed="${fullMode === k}"><span class="r5-rad"></span><b>${t}</b><span class="r5-mq"><em>${q}</em> questions</span><span class="r5-mt">${tm}</span></button>`;
    $('fullModes').innerHTML = md('full', 'Full mock', 180, '2 hours') + md('half', 'Half mock', 90, '1 hour');
    drawSubs($('fullSubs'), fullPicked);
    $('fullGo').textContent = fullMode === 'half' ? 'Start half mock · 1 hour' : 'Start full mock · 2 hours';
    const hist = store.get('history', []).filter(h => h.mode === 'full' && h.total != null).slice(0, 5);
    $('fullHist').innerHTML = hist.length ? `<div class="r5-sech"><h4 class="mhd">Your recent mocks</h4><span>Best ${Math.max(...hist.map(h => h.total))}</span></div><div class="r5-list">${hist.map(h => `<div class="r5-row r5-hrow"><span class="r5-sc ${h.total >= 300 ? 'g' : h.total >= 200 ? 'o' : 'r'}">${h.total}</span><span class="r5-rt"><b>${esc(h.title)}</b><small>${esc(fmtD(h.at))} · ${Object.entries(h.per || {}).map(([k, v]) => esc(k.slice(0, 3)) + ' ' + v).join(' · ')}</small></span></div>`).join('')}</div>` : '';
  }
  $('fullModes').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) { fullMode = b.dataset.mode; drawFull(); } });
  $('fullLock').addEventListener('click', e => { const a = e.target.closest('[data-renew]'); if (a) { S.plan = a.dataset.renew; S.joinItem = null; } });
  subClick($('fullSubs'), $('fullErr'), () => fullPicked, v => fullPicked = v);
  $('fullGo').onclick = () => startFull(fullMode === 'half');
  $('halfGo').onclick = () => startFull(true);
  async function startFull(half) {
    const me = meV();
    if (!me.appActive) { S.plan = appItem(); location.hash = '#join'; return; }
    if (fullPicked.length !== 4) { $('fullErr').textContent = 'Pick English and 3 other subjects.'; return; }
    $('fullErr').textContent = 'Getting your questions…';
    try {
      const seen = Object.keys(store.get('seen', {}));
      const d = await api('fullMock', { subjects: fullPicked.join(','), seen, size: half ? 'half' : 'full' }, 'member');
      if (!d.ok) { $('fullErr').textContent = d.msg; return; }
      if (!d.questions.length) { $('fullErr').textContent = 'The question bank for these subjects is still being filled. Check back soon.'; return; }
      $('fullErr').textContent = '';
      const n = d.questions.length, want = half ? 90 : 180;
      startExam({ title: half ? 'Half CBT mock' : 'Full CBT mock', mode: 'full', subjects: fullPicked.slice(), questions: d.questions, minutes: Math.max(10, Math.round(120 * n / 180)), scale400: true, back: '#full' });
      if (n < want) toast(`The bank has ${n} questions for these subjects so far, so your time is ${Math.max(10, Math.round(120 * n / 180))} minutes.`, 5000);
    } catch (err) { $('fullErr').textContent = errMsg(err); }
  }

  // ---------- free sample ----------
  let freePicked = ['English'];
  function drawFree() { $('freeName').value = store.get('name', ''); drawSubs($('freeSubs'), freePicked); }
  subClick($('freeSubs'), $('freeErr'), () => freePicked, v => freePicked = v);
  $('freeForm').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('freeName').value.trim();
    if (!name) { $('freeErr').textContent = 'Please type your name.'; return; }
    if (freePicked.length !== 4) { $('freeErr').textContent = 'Pick 3 subjects besides English.'; return; }
    store.set('name', name);
    const qs = []; freePicked.forEach(s => qs.push(...shuffle(FREE.filter(q => q.s === s)).slice(0, 10)));
    startExam({ title: 'Free sample test', mode: 'free', name, subjects: freePicked.slice(), questions: qs, minutes: 20, scale400: true, back: '#free' });
  });

  // ---------- exam engine ----------
  let EX = null, RES = null, tick = null, autosave = null;
  function startExam(cfg) {
    if (!cfg.questions.length) { toast('No questions available for this yet.'); return; }
    const subs = cfg.subjects.filter(s => cfg.questions.some(q => q.s === s));
    const end = cfg.end || (cfg.minutes ? Date.now() + cfg.minutes * 60000 : null);
    EX = Object.assign({ name: (meV() && meV().name) || store.get('name', 'Student') }, cfg, { subjects: subs, ans: cfg.ans || {}, cur: { s: subs[0], i: 0 }, end });
    EX.bySub = {}; subs.forEach(s => EX.bySub[s] = cfg.questions.filter(q => q.s === s));
    $('exSubmit').textContent = cfg.mode === 'practice' ? 'Finish' : 'Submit';
    $('exMapNote').textContent = cfg.instant ? 'Green: right · red: wrong.' : 'Green: answered.';
    $('exSheet').classList.add('hide'); $('calc').classList.add('hide');
    location.hash = '#exam'; drawExam(); runTimer();
    clearInterval(autosave);
    clearInterval(startExam.keep);
    if (cfg.mode === 'mock') {
      saveMock.last = JSON.stringify(mockAnswers());
      autosave = setInterval(saveMock, 45000 + Math.floor(Math.random() * 15000)); // spread out so 150 phones don't all save at once
      startExam.keep = setInterval(() => { if (EX && EX.mode === 'mock') { try { store.set('mockAns_' + EX.mockId, mockAnswers()); } catch (e) { } } else clearInterval(startExam.keep); }, 5000);
    }
  }
  const key = (s, i) => s + ':' + i;
  function drawExam() {
    if (!EX) return;
    const { s, i } = EX.cur, list = EX.bySub[s], q = list[i], mine = EX.ans[key(s, i)];
    const reveal = EX.instant && mine !== undefined;
    const doneN = Object.keys(EX.ans).length, totN = EX.questions.length;
    $('exTitle').textContent = EX.title;
    $('exNo').textContent = EX.subjects.length > 1 ? `${s} · ${i + 1} of ${list.length}` : `Question ${i + 1} of ${list.length}`;
    $('exTabs').innerHTML = EX.subjects.length > 1 ? EX.subjects.map(x => { const n = EX.bySub[x].length, d = EX.bySub[x].filter((_, j) => EX.ans[key(x, j)] !== undefined).length; return `<button type="button" class="tab ${x === s ? 'on' : ''}" data-s="${esc(x)}">${esc(x)}<em>${d}/${n}</em></button>`; }).join('') : '';
    $('exTabs').classList.toggle('hide', EX.subjects.length < 2);
    $('exQn').innerHTML = `<span>Question ${i + 1}</span>${EX.instant ? '' : `<span class="ex5-flag">${mine !== undefined ? 'Answered' : 'Not answered'}</span>`}`;
    $('exProg').style.width = (totN ? Math.round(doneN / totN * 100) : 0) + '%';
    $('exDone').textContent = doneN + '/' + totN;
    $('exPrev').disabled = EX.subjects.indexOf(s) === 0 && i === 0;
    const lastQ = EX.subjects.indexOf(s) === EX.subjects.length - 1 && i === list.length - 1;
    $('exNext').textContent = lastQ ? (EX.mode === 'practice' ? 'Finish' : 'Review ›') : 'Next ›';
    $('exNext').dataset.last = lastQ ? '1' : '';
    const prevQ = i > 0 ? list[i - 1] : null, newPsg = q.p && (!prevQ || prevQ.pg !== q.pg);
    if (newPsg) EX.psgOpen = true; // a new passage always opens, so it is read first
    const grp = q.p ? list.filter(x => x.pg === q.pg) : [];
    $('exQ').innerHTML = (q.p ? `<details class="psg" ${EX.psgOpen !== false ? 'open' : ''}><summary><b>${/cloze/i.test(q.t) ? 'Cloze passage' : 'Read the passage'}</b><span>${grp.length > 1 ? `Questions ${list.indexOf(grp[0]) + 1}–${list.indexOf(grp[grp.length - 1]) + 1}` : ''}</span><em class="psg-t">${EX.psgOpen !== false ? 'Hide' : 'Show'}</em></summary><div class="psg-b">${psgHtml(q.p)}</div></details>` : '') +
      `<div class="qtx">${esc(q.q).replace(/\n/g, '<br>')}</div>` + (q.img ? `<img class="qimg" src="${esc(q.img)}" alt="Diagram for this question" loading="lazy">` : '');
    const pd = $('exQ').querySelector('.psg');
    if (pd) pd.addEventListener('toggle', () => { EX.psgOpen = pd.open; pd.querySelector('.psg-t').textContent = pd.open ? 'Hide' : 'Show'; });
    $('exOpts').innerHTML = q.o.map((o, j) => {
      let cls = mine === j ? 'on' : '';
      if (reveal) cls = j === q.a ? 'right' : j === mine ? 'wrong' : 'dim';
      return `<button type="button" class="opt ${cls}" data-j="${j}" ${reveal ? 'disabled' : ''}><span class="k">${OPT[j]}</span><span>${esc(o)}</span></button>`;
    }).join('');
    if (reveal) {
      const saved = store.get('saved', []).some(x => x.id === q.id);
      $('exFeed').innerHTML = `<div class="feed ${mine === q.a ? 'ok' : 'no'}"><b>${mine === q.a ? 'Correct!' : 'Not quite. The answer is ' + OPT[q.a] + '.'}</b>${q.e ? `<div class="ex">${fmtExpl(q.e)}</div>` : ''}<div class="fb"><button type="button" class="btn-line sm" id="exSave">${saved ? '★ Saved' : '☆ Save'}</button><button type="button" class="btn-line sm" id="exReport">⚑ Report this question</button></div></div>`;
    } else $('exFeed').innerHTML = '';
    $('exMap').innerHTML = list.map((qq, j) => {
      const a = EX.ans[key(s, j)];
      let c = a !== undefined ? 'done' : '';
      if (EX.instant && a !== undefined) c = a === qq.a ? 'done' : 'bad';
      return `<button type="button" class="n ${c} ${j === i ? 'cur' : ''}" data-i="${j}">${j + 1}</button>`;
    }).join('');
  }
  function fmtExpl(e) { return esc(e).replace(/\n/g, '<br>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }
  function move(d) {
    let { s, i } = EX.cur, si = EX.subjects.indexOf(s); i += d;
    if (i >= EX.bySub[s].length) { if (si < EX.subjects.length - 1) { s = EX.subjects[si + 1]; i = 0; } else i = EX.bySub[s].length - 1; }
    if (i < 0) { if (si > 0) { s = EX.subjects[si - 1]; i = EX.bySub[s].length - 1; } else i = 0; }
    EX.cur = { s, i }; drawExam();
  }
  function pick(j) {
    const k = key(EX.cur.s, EX.cur.i);
    if (EX.instant && EX.ans[k] !== undefined) return;
    EX.ans[k] = j;
    if (EX.instant) {
      const q = EX.bySub[EX.cur.s][EX.cur.i];
      const seen = store.get('seen', {}); seen[q.id] = 1; store.set('seen', seen);
      const ts = store.get('tstat', {}), tk = q.s + '|' + q.t; ts[tk] = ts[tk] || { c: 0, n: 0 }; ts[tk].n++; if (j === q.a) ts[tk].c++; store.set('tstat', ts);
      noteAnswer(q, j);
    }
    if (EX.mode === 'mock') { clearTimeout(pick._t); pick._t = setTimeout(saveMock, 4000); }
    drawExam();
  }
  function runTimer() {
    clearInterval(tick);
    if (!EX.end) { $('timer').classList.add('hide'); return; }
    $('timer').classList.remove('hide');
    const f = () => {
      if (!EX) return clearInterval(tick);
      const l = Math.max(0, EX.end - Date.now()), h = Math.floor(l / 3600000), m = Math.floor(l / 60000) % 60, sec = Math.floor(l / 1000) % 60;
      $('timer').textContent = (h ? h + ':' : '') + `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
      $('timer').classList.toggle('low', l < 120000);
      if (l <= 0) finish(true);
    };
    f(); tick = setInterval(f, 500);
  }
  function askSubmit() {
    if (!EX) return;
    resetModal();
    const total = EX.questions.length, done = Object.keys(EX.ans).length;
    $('modalH').textContent = EX.mode === 'practice' ? 'Finish practice?' : 'Submit your exam?';
    $('modalTxt').textContent = `You have answered ${done} of ${total} questions.${done < total && EX.mode !== 'practice' ? ' Unanswered questions score zero.' : ''}`;
    $('modalYes').textContent = EX.mode === 'practice' ? 'Yes, finish' : 'Yes, submit';
    $('modal').classList.remove('hide'); $('modalYes').focus();
  }
  function mockAnswers() { const out = {}; EX.subjects.forEach(s => EX.bySub[s].forEach((q, i) => { const a = EX.ans[key(s, i)]; if (a !== undefined) out[q.id] = a; })); return out; }
  async function saveMock() {
    if (!EX || EX.mode !== 'mock') return;
    const a = mockAnswers(), j = JSON.stringify(a);
    try { store.set('mockAns_' + EX.mockId, a); } catch (e) { }
    if (j === saveMock.last) return; // nothing new to save
    try { const d = await api('mockSave', { mockId: EX.mockId, answers: a }, 'member'); if (d && d.ok) saveMock.last = j; } catch (e) { }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && EX && EX.mode === 'mock') saveMock(); });
  async function submitMock(mockId, answers, box) {
    store.set('pendingSubmit', { mockId, answers, at: Date.now() });
    const say = n => { if (box) box.innerHTML = `<div class="card"><p>Submitting your answers…</p><p class="note">The server is busy${n > 1 ? ' (try ' + (n + 1) + ')' : ''}. Keep this page open — we keep trying.</p></div>`; };
    try {
      const d = await apiRetry('mockSubmit', { mockId, answers }, 'member', 8, say);
      if (d.ok) { store.set('pendingSubmit', null); store.set('mockAns_' + mockId, null); toast('Mock submitted. Results drop at ' + (d.resultsAt ? fmtHM(d.resultsAt) : '11:00 pm') + '.', 5000); return { ok: true }; }
      if (!/^Server error/.test(String(d.msg || ''))) store.set('pendingSubmit', null);
      return { ok: false, msg: d.msg || 'Could not submit.' };
    } catch (e) { return { ok: false, net: true }; }
  }
  async function finish() {
    if (!EX) return;
    clearInterval(tick); clearInterval(autosave); closeModal();
    if (EX.mode === 'mock') {
      const ex = EX, answers = mockAnswers();
      EX = null; $('timer').classList.add('hide');
      S.submitting = true;
      $('mockBox').innerHTML = '<div class="card"><p>Submitting your answers…</p></div>';
      location.hash = '#mock';
      const r = await submitMock(ex.mockId, answers, $('mockBox'));
      S.submitting = false;
      if (r.ok) { await loadMe(); drawMock(); return; }
      if (!r.net) { $('mockBox').innerHTML = `<div class="card"><p class="err">${esc(r.msg)}</p></div>`; return; }
      $('mockBox').innerHTML = `<div class="card"><p class="err">We could not reach PSA to submit. Your answers are kept on this phone, and your last autosave is also on the server. Check your internet, then tap Try again (within 5 minutes is best).</p><button class="btn-or" type="button" id="retrySub">Try again</button></div>`;
      $('retrySub').onclick = async () => { $('retrySub').disabled = true; const x = await submitMock(ex.mockId, answers, null); if (x.ok) { await loadMe(); drawMock(); } else { $('retrySub').disabled = false; toast(x.msg || NET); } };
      return;
    }
    if (EX.mode === 'challenge' || EX.mode === 'war') {
      const ex = EX, answers = {}, war = ex.mode === 'war';
      ex.subjects.forEach(s => ex.bySub[s].forEach((q, i) => { const a = ex.ans[key(s, i)]; if (a !== undefined) answers[q.id] = a; }));
      $('timer').classList.add('hide');
      let r = null;
      for (let t = 0; t < 3 && !r; t++) { try { r = war ? await api('warSubmit', { room: ex.warRoom, pid: ex.warPid, answers }) : await api('challengeSubmit', { answers }, 'member'); } catch (e) { await new Promise(z => setTimeout(z, 1500)); } }
      if (!r || !r.ok) { toast((r && r.msg) || 'Could not submit. Check your internet and tap Submit again.', 5000); runTimer(); return; }
      const k = {}; r.key.forEach(x => k[x.id] = x);
      ex.questions.forEach(q => { if (k[q.id]) { q.a = k[q.id].a; q.e = k[q.id].e; } });
      if (war) {
        const pos = r.done.findIndex(x => x.me); toast(`${r.right}/${r.n} · you are ${ordinal(pos + 1)} of ${r.done.length} so far`, 5000); WR.last = r;
        const wl = store.get('warLog', { played: 0, won: 0, rooms: [] }); wl.rooms = wl.rooms || [];
        if (!wl.rooms.includes(ex.warRoom)) { wl.rooms.push(ex.warRoom); wl.rooms = wl.rooms.slice(-50); wl.played++; if (pos === 0 && r.done.length >= 2) wl.won++; }
        store.set('warLog', wl);
      }
      else {
        if (!r.preview) { const cw = store.get('chWeeks', []) || [], wk = weekOf(lagosYmd()); if (!cw.includes(wk)) { cw.push(wk); store.set('chWeeks', cw.slice(-60)); } } toast(r.preview ? 'Student view: score not saved.' : `${r.score}/${r.max}${r.rank ? ' · rank ' + r.rank + ' of ' + r.of : ''}`, 5000); drawBoard.last = null; S.week = null; }
    }
    const per = {};
    EX.subjects.forEach(s => {
      const list = EX.bySub[s]; let c = 0, n = 0;
      list.forEach((q, i) => { const a = EX.ans[key(s, i)]; if (EX.mode === 'practice' && a === undefined) return; n++; if (a === q.a) c++; });
      if (EX.mode !== 'practice') n = list.length;
      per[s] = { c, n, pct: n ? Math.round(c / n * 100) : 0 };
    });
    // JAMB style: every subject is out of 100 and the total is always out of 400, however many questions there were
    const pv = Object.values(per), total = EX.scale400 && pv.length ? Math.round(pv.reduce((a, x) => a + x.pct, 0) / pv.length * 4) : null;
    if (EX.mode === 'full' || EX.mode === 'free') {
      const seen = store.get('seen', {}), ts = store.get('tstat', {});
      EX.subjects.forEach(s => EX.bySub[s].forEach((q, i) => {
        if (EX.mode === 'full') seen[q.id] = 1;
        const a = EX.ans[key(s, i)]; if (a === undefined || !q.t) return;
        if (EX.mode === 'full') noteAnswer(q, a);
        const tk = q.s + '|' + q.t; ts[tk] = ts[tk] || { c: 0, n: 0 }; ts[tk].n++; if (a === q.a) ts[tk].c++;
      }));
      store.set('seen', seen); store.set('tstat', ts);
    }
    RES = { ex: EX, per, total, at: Date.now() };
    const hist = store.get('history', []);
    hist.unshift({ at: RES.at, mode: EX.mode, title: EX.title, per: Object.fromEntries(Object.entries(per).map(([k, v]) => [k, v.pct])), total });
    store.set('history', hist.slice(0, 60));
    flushPractice();
    if (S.tok && EX.mode !== 'free' && EX.mode !== 'challenge' && EX.mode !== 'war') api('result', { mode: EX.mode, title: EX.title, subjects: EX.subjects.join(', '), scores: EX.subjects.map(s => s + ' ' + per[s].pct).join(', '), total: total == null ? per[EX.subjects[0]].pct + '%' : total }, 'member').catch(() => { });
    EX = null; location.hash = '#result'; drawResult();
  }
  function ringSvg(pct, cls) {
    const C2 = 2 * Math.PI * 52;
    return `<svg viewBox="0 0 120 120" class="${cls || ''}" aria-hidden="true"><circle cx="60" cy="60" r="52" class="bg"/>${pct > 0 ? '' : '<!--'}<circle cx="60" cy="60" r="52" class="fg" stroke-dasharray="${(C2 * Math.max(0, Math.min(100, pct)) / 100).toFixed(1)} ${C2.toFixed(1)}" transform="rotate(-90 60 60)"/>${pct > 0 ? '' : '-->'}</svg>`;
  }
  function drawResult() {
    const { ex, per, total } = RES;
    const name = (ex.name || 'Student').split(' ')[0];
    let pct, big, lab;
    if (total != null) {
      pct = total / 4; big = `${total}<small>/400</small>`; lab = Math.round(pct) + '%';
      $('resMsg').textContent = total >= 300 ? `Excellent, ${name}! That is a 300+ score.` : total >= 250 ? `Good work, ${name}. A little more and you hit 300.` : total >= 200 ? `Fair attempt, ${name}. Study the corrections and try again.` : `Don't give up, ${name}. Go through the corrections below.`;
    } else {
      const c = Object.values(per).reduce((a, x) => a + x.c, 0), n = Object.values(per).reduce((a, x) => a + x.n, 0);
      pct = n ? Math.round(c / n * 100) : 0; big = `${pct}<small>%</small>`; lab = c + '/' + n;
      $('resMsg').textContent = `${c} right out of ${n} answered. ` + (pct >= 80 ? `Strong, ${name}! You know this.` : pct >= 50 ? `Getting there, ${name}. Read the explanations below.` : `This needs more work, ${name}. Study the corrections.`);
    }
    const lv = pct >= 70 ? 'g' : pct >= 50 ? 'o' : 'r';
    $('resSub').textContent = ex.title;
    $('resRing').className = 'rs5-ring ' + lv;
    $('resRing').innerHTML = ringSvg(pct) + `<span>${lab}</span>`;
    $('resTot').innerHTML = big;
    $('resBars').innerHTML = ex.subjects.map(s => { const p = per[s].pct, c = p >= 70 ? 'g' : p >= 50 ? 'o' : 'r'; return `<div class="rs5-bar"><div class="l"><b>${esc(s)}</b><span><em class="${c}">${p}${total != null ? '/100' : '%'}</em> · ${per[s].c} of ${per[s].n}</span></div><div class="t"><i class="${c}" style="width:${Math.max(2, p)}%"></i></div></div>`; }).join('');
    $('resActs').innerHTML = `<a class="btn btn-or" href="${esc(ex.back || '#dash')}">${ex.mode === 'practice' ? 'More practice' : ex.mode === 'challenge' ? 'See the leaderboard' : ex.mode === 'war' ? 'See the scoreboard' : 'Take another test'}</a><button class="btn-line" id="resCopy" type="button">Copy result</button>${ex.mode === 'free' ? '<a class="btn btn-line" href="#join">Get every topic</a>' : ''}`;
    $('resCopy').onclick = async () => {
      const txt = `PSA result (${ex.title})\nName: ${ex.name}\n` + ex.subjects.map(s => `${s}: ${per[s].pct}${total != null ? '/100' : '%'}`).join('\n') + (total != null ? `\nTotal: ${total}/400` : '');
      try { await navigator.clipboard.writeText(txt); toast('Copied. Paste it in your class group.'); } catch (e) { toast(txt); }
    };
    const list = ex.subjects.flatMap(s => ex.bySub[s].map((q, i) => Object.assign({}, q, { mine: ex.ans[key(s, i)] }))).filter(q => !(ex.mode === 'practice' && q.mine === undefined));
    const wrongN = list.filter(q => q.mine !== q.a).length;
    $('resRevN').textContent = `${list.length - wrongN} right · ${wrongN} wrong`;
    $('resFilt').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.f === 'all'));
    $('resReview').className = '';
    $('resReview').innerHTML = reviewHtml(list, false, ex.mode);
  }
  $('resFilt').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; $('resFilt').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); $('resReview').className = b.dataset.f === 'all' ? '' : 'f-' + b.dataset.f; });
  function reviewHtml(list, skipUnanswered, where) {
    const canRep = !!S.tok;
    return list.filter(q => !(skipUnanswered && q.mine === undefined)).map((q, i) => {
      const a = q.mine, ok = a === q.a;
      return `<div class="ri ${ok ? 'ok' : 'x'}"><div class="rh"><span class="rn">${i + 1}</span><span class="rs">${esc(q.s)}</span><span class="rv ${ok ? 'ok' : 'no'}">${ok ? 'Correct' : a === undefined || a === null ? 'Skipped' : 'Wrong'}</span>${canRep && q.id ? `<button type="button" class="rrep" data-rq="${esc(q.id)}" data-rs="${esc(q.s)}" data-rw="${esc(where || '')}" aria-label="Report this question">⚑ Report</button>` : ''}</div>${q.p ? `<details class="psg sm"><summary><b>Passage</b><em class="psg-t">Show</em></summary><div class="psg-b">${psgHtml(q.p)}</div></details>` : ''}<div class="q">${esc(q.q)}</div>${q.img ? `<img class="qimg" src="${esc(q.img)}" alt="" loading="lazy">` : ''}<div class="a"><div><span>Your answer</span><b class="${ok ? 'ok' : 'no'}">${a === undefined || a === null ? 'Not answered' : OPT[a] + '. ' + esc(q.o[a])}</b></div>${ok ? '' : `<div><span>Correct answer</span><b class="ok">${OPT[q.a]}. ${esc(q.o[q.a])}</b></div>`}</div>${q.e ? `<div class="e">${fmtExpl(q.e)}</div>` : ''}</div>`;
    }).join('');
  }
  $('exTabs').addEventListener('click', e => { const b = e.target.closest('.tab'); if (b) { EX.cur = { s: b.dataset.s, i: 0 }; drawExam(); } });
  $('exOpts').addEventListener('click', e => { const b = e.target.closest('.opt'); if (b && !b.disabled) pick(+b.dataset.j); });
  $('exMap').addEventListener('click', e => { const b = e.target.closest('.n'); if (b) { EX.cur.i = +b.dataset.i; drawExam(); $('exSheet').classList.add('hide'); scrollTo(0, 0); } });
  $('exMapBtn').onclick = () => $('exSheet').classList.remove('hide');
  $('exSheetX').onclick = () => $('exSheet').classList.add('hide');
  $('exSheet').addEventListener('click', e => { if (e.target.id === 'exSheet') $('exSheet').classList.add('hide'); });
  $('exQuit').onclick = () => askSubmit();
  $('exFeed').addEventListener('click', e => {
    if (!EX) return;
    const q = EX.bySub[EX.cur.s][EX.cur.i];
    if (e.target.id === 'exSave') {
      let saved = store.get('saved', []);
      if (saved.some(x => x.id === q.id)) saved = saved.filter(x => x.id !== q.id); else saved.unshift({ id: q.id, s: q.s, t: q.t, l: q.l, q: q.q, o: q.o, a: q.a, e: q.e, img: q.img });
      store.set('saved', saved.slice(0, 300)); drawExam();
    }
    if (e.target.id === 'exReport') reportBox(q.id, q.s, EX.mode || 'practice');
  });
  $('exPrev').onclick = () => { move(-1); scrollTo(0, 0); }; $('exNext').onclick = () => { if ($('exNext').dataset.last) { if (EX.mode === 'practice') askSubmit(); else $('exSheet').classList.remove('hide'); return; } move(1); scrollTo(0, 0); };
  $('exSubmit').onclick = askSubmit;
  resetModal();
  addEventListener('keydown', e => {
    if (!EX || location.hash !== '#exam' || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toUpperCase();
    if (!$('modal').classList.contains('hide')) { if (k === 'ESCAPE') closeModal(); return; }
    const j = OPT.indexOf(k);
    if (j >= 0) pick(j); else if (k === 'N') move(1); else if (k === 'P') move(-1); else if (k === 'S') askSubmit();
  });

  // calculator
  let cexp = '';
  const CK = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', 'C', '+', '(', ')', '⌫', '='];
  $('calcKeys').innerHTML = CK.map(k => `<button type="button" class="${k === '=' ? 'eq' : ''}" data-k="${k}">${k}</button>`).join('');
  $('calcKeys').addEventListener('click', e => {
    const k = e.target.closest('button')?.dataset.k; if (!k) return;
    if (k === 'C') cexp = ''; else if (k === '⌫') cexp = cexp.slice(0, -1);
    else if (k === '=') {
      const ex = cexp.replace(/÷/g, '/').replace(/×/g, '*').replace(/−/g, '-');
      if (/^[0-9+\-*/().\s]+$/.test(ex)) { try { const v = Function('"use strict";return (' + ex + ')')(); cexp = Number.isFinite(v) ? String(+v.toFixed(8)) : ''; } catch (err) { cexp = 'Error'; } } else cexp = 'Error';
    } else { if (cexp === 'Error') cexp = ''; cexp += k; }
    $('calcOut').textContent = cexp || '0';
  });
  $('calcBtn').onclick = () => $('calc').classList.toggle('hide');

  // ---------- biweekly mock ----------
  let mockPicked = ['English'];
  async function drawMock() {
    const box = $('mockBox');
    if (S.viewMock) { const id = S.viewMock; S.viewMock = null; showMockResult(id); return; }
    box.innerHTML = '<p class="note">Loading…</p>';
    await loadMe();
    const mk = S.me && S.me.mock, me = meV();
    const pend = store.get('pendingSubmit', null);
    if (pend && !S.submitting && mk && mk.id === pend.mockId && mk.attempt !== 'submitted' && Date.now() - pend.at < 3 * 3600000) {
      box.innerHTML = '<div class="card"><p>Sending the answers saved on this phone…</p></div>';
      const r = await submitMock(pend.mockId, pend.answers, box);
      if (r.ok) await loadMe();
      else if (r.net) { box.innerHTML = `<div class="card"><p class="err">Your answers are saved on this phone but could not be sent yet. Check your internet.</p><button class="btn-or" type="button" onclick="location.reload()">Try again</button></div>`; return; }
      return drawMock();
    }
    if (pend && (!mk || mk.id !== pend.mockId || mk.attempt === 'submitted')) store.set('pendingSubmit', null);
    if (!mk) { box.innerHTML = `<div class="mk5-hero"><span class="mk5-pill">No mock scheduled</span><h2>The next mock will show here</h2><p>PSA Mocks hold every 2 weeks. You'll get a notification when the next one is set.</p></div>${S.me && S.me.lastMock ? `<button class="btn-or r5-go" type="button" data-res="${esc(S.me.lastMock.id)}">See my last result</button>` : ''}`; return; }
    const ir = (ic, c, t, d) => `<div class="r5-ir"><span class="mic ${c}">${icon(ic)}</span><span class="mtx"><b>${t}</b><small>${d}</small></span></div>`;
    const info = `<div class="mgroup mk5-info">${ir('cal', 'c-or', esc(fmtHM(mk.opens)) + ' – ' + esc(fmtHM(mk.closes)), 'Start any time in this window')}${ir('doc', 'c-bl', esc(mk.perSubject * 4) + ' questions', esc(mk.perSubject) + ' per subject, English + 3')}${ir('clock', 'c-gr', esc(mk.minutes) + ' minutes', 'Your timer starts when you begin')}${ir('trophy', 'c-pu', 'Results at ' + esc(resWhen(mk)), 'Ranked with every PSA student')}</div>`;
    const stTxt = !mk.allowed ? 'Not open to you' : mk.status === 'soon' ? 'Coming up' : mk.status === 'open' && mk.attempt !== 'submitted' && mk.attempt !== 'timeup' ? 'Open now' : mk.status === 'results' ? 'Results out' : mk.attempt === 'none' ? 'Closed' : 'Submitted';
    const stCls = stTxt === 'Open now' ? 'live' : stTxt === 'Results out' ? 'res' : '';
    let act = '';
    if (!mk.allowed) act = `<div class="r5-lock"><span class="mic c-or">${icon('lock')}</span><span><b>${esc(mk.why)}</b><small>PSA Mocks are for Premium Class students.</small></span>${me.type !== 'PREMIUM' ? '<a class="btn btn-or sm" href="#join" data-renew="CLASS">Join</a>' : '<a class="btn btn-or sm" href="#join" data-renew="CLASS">Renew</a>'}</div>`;
    else if (mk.status === 'soon') act = `<div class="mk5-count"><small>Opens in</small><div class="bigcount" data-to="${mk.opens}"></div><p>${esc(fmtT(mk.opens))}. The window closes at ${esc(fmtHM(mk.closes))} sharp, so start early to get your full ${esc(mk.minutes)} minutes.</p></div>`;
    else if (mk.status === 'open' && mk.attempt !== 'submitted' && mk.attempt !== 'timeup') {
      act = `<div class="mk5-count live"><small>Closes in</small><div class="bigcount" data-to="${mk.closes}"></div><p>The window shuts at ${esc(fmtHM(mk.closes))} sharp.</p></div>`;
      if (mk.attempt === 'none' && mk.needSubjects) act += `<label class="f">Pick your subjects</label><div class="subs" id="mkSubs"></div><div class="err" id="mkErr"></div>`;
      act += `<button class="btn-or r5-go" type="button" id="mkStart">${mk.attempt === 'running' ? 'Continue my mock' : 'Start the mock'}</button>`;
    } else if (mk.status !== 'results') act = `<div class="mk5-count"><small>${mk.attempt === 'none' ? 'This mock has closed.' : 'Submitted. Well done.'} Results in</small><div class="bigcount" data-to="${mk.resultsAt}"></div><p>Results drop for everyone ${lagosYmd(mk.resultsAt) === lagosYmd(mk.opens) ? 'at ' : ''}${esc(resWhen(mk))}.</p></div>`;
    else act = mk.attempt !== 'none' ? `<button class="btn-or r5-go" type="button" data-res="${esc(mk.id)}">See my result</button>` : '<div class="r5-empty">Results are out. You did not sit this mock.</div>';
    box.innerHTML = `<div class="mk5-hero"><span class="mk5-pill ${stCls}">${stTxt}</span><h2>${esc(mk.title)}</h2><p>${esc(new Date(mk.opens).toLocaleDateString('en-NG', { timeZone: LAGOS, weekday: 'long', day: 'numeric', month: 'long' }))}</p></div>${act}<div class="r5-sech"><h4 class="mhd">How it works</h4></div>${info}${S.me.lastMock && S.me.lastMock.id !== mk.id ? `<button class="btn-line r5-go" type="button" data-res="${esc(S.me.lastMock.id)}">My last result: ${esc(S.me.lastMock.title)}</button>` : ''}`;
    if ($('mkSubs')) { if (me.subjects && me.subjects.length === 4) mockPicked = me.subjects.slice(); drawSubs($('mkSubs'), mockPicked); subClick($('mkSubs'), $('mkErr'), () => mockPicked, v => mockPicked = v); }
    if ($('mkStart')) $('mkStart').onclick = () => {
      if (mk.attempt === 'none') {
        if (mk.needSubjects && mockPicked.length !== 4) { $('mkErr').textContent = 'Pick English and 3 other subjects.'; return; }
        const rem = mk.closes - Date.now();
        if (rem < mk.minutes * 60000) { confirmBox('Late start', `<p>The mock closes at <b>${esc(fmtHM(mk.closes))}</b>. You'll only have <b>${Math.max(1, Math.ceil(rem / 60000))} minute${Math.ceil(rem / 60000) > 1 ? 's' : ''}</b>, not ${esc(mk.minutes)} minutes. Start anyway?</p>`, 'Start anyway', () => startMock(mk)); return; }
      }
      startMock(mk);
    };
    tickCounts();
  }
  $('mockBox').addEventListener('click', e => {
    const r = e.target.closest('[data-res]'); if (r) { showMockResult(r.dataset.res); return; }
    const a = e.target.closest('[data-renew]'); if (a) { S.plan = a.dataset.renew; S.joinItem = null; }
  });
  function tickCounts() {
    clearInterval(tickCounts._t);
    const f = () => {
      const els = document.querySelectorAll('.bigcount[data-to]');
      if (!els.length || !location.hash.startsWith('#mock')) { clearInterval(tickCounts._t); return; }
      els.forEach(el => {
        const ms = Number(el.dataset.to) - Date.now();
        if (ms <= 0) { clearInterval(tickCounts._t); drawMock(); return; }
        const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
        el.textContent = el.classList.contains('inline') ? left(ms) : (d ? d + 'd ' : '') + `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
      });
    };
    f(); tickCounts._t = setInterval(f, 1000);
  }
  async function startMock(mk) {
    try {
      if (startMock.busy) return; startMock.busy = true;
      $('mkStart') && ($('mkStart').textContent = 'Opening your paper…');
      const d = await apiRetry('mockStart', { mockId: mk.id, subjects: mockPicked.join(',') }, 'member', 6, n => { $('mkStart') && ($('mkStart').textContent = 'Busy, trying again… (' + (n + 1) + ')'); });
      startMock.busy = false;
      if (!d.ok) { toast(d.msg, 5000); drawMock(); return; }
      const qs = d.questions.map(q => ({ id: q.id, s: q.s, q: q.q, o: q.o, img: q.img }));
      const ans = {};
      d.subjects.forEach(s => qs.filter(q => q.s === s).forEach((q, i) => { if (d.answers[q.id] !== undefined) ans[s + ':' + i] = Number(d.answers[q.id]); }));
      const local = store.get('mockAns_' + mk.id, null); // answers kept on this phone beat an older server autosave
      if (local) d.subjects.forEach(s => qs.filter(q => q.s === s).forEach((q, i) => { if (local[q.id] !== undefined) ans[s + ':' + i] = Number(local[q.id]); }));
      startExam({ title: d.title, mode: 'mock', mockId: mk.id, subjects: d.subjects, questions: qs, end: Date.now() + (d.endsAt - d.now), ans, scale400: true });
    } catch (err) { startMock.busy = false; toast(errMsg(err)); drawMock(); }
  }
  const resWhen = mk => lagosYmd(mk.resultsAt) === lagosYmd(mk.opens) ? fmtHM(mk.resultsAt) : fmtD(mk.resultsAt) + ', ' + fmtHM(mk.resultsAt);
  async function showMockResult(id) {
    const box = $('mockBox');
    box.innerHTML = '<div class="r5-empty">Loading your result…</div>';
    try {
      const d = await api('mockResult', { mockId: id }, 'member');
      if (!d.ok) { box.innerHTML = `<div class="card"><p>${esc(d.msg)}</p><a class="btn btn-line" href="#dash">Back</a></div>`; return; }
      const me = meV();
      const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
      const st = d.stats || {}, beat = d.of > 1 ? Math.round((d.of - d.position) / (d.of - 1) * 100) : 100;
      box.innerHTML = `<div class="mk5-hero"><span class="mk5-pill res">Result</span><h2>${esc(d.title)}</h2><p>${esc(fmtD(d.date))}</p></div>
        <div class="rs5-hero"><div class="rs5-ring ${d.total >= 280 ? 'g' : d.total >= 200 ? 'o' : 'r'}">${ringSvg(d.total / 4)}<span>${ord(d.position)}</span></div><div class="rs5-txt"><div class="rs5-v">${d.total}<small>/400</small></div><p>${ord(d.position)} of ${d.of} students</p></div></div>
        <div class="r5-stats">
          <div><b>${st.avg != null ? st.avg : '–'}</b><small>class average</small></div>
          <div><b>${st.best != null ? st.best : '–'}</b><small>highest score</small></div>
          <div><b>${beat}%</b><small>you beat</small></div>
          <div><b>${d.answered != null ? d.answered + '/' + d.review.length : '–'}</b><small>answered</small></div>
        </div>
        ${breakdownHtml(d)}
        <div class="rs5-acts"><button class="btn-or" type="button" id="slipBtn">Get my result slip</button><a class="btn btn-line" href="#mock">Back</a></div>
        <div id="slipOut"></div>
        <div class="r5-sech"><h4 class="mhd">Top 10</h4></div><div class="lb">${d.top.map((r, i) => `<div class="r ${r.name === me.name ? 'me' : ''}"><b>${i + 1}</b><span>${esc(r.name)}</span><span class="s">${r.total}</span></div>`).join('')}</div>
        <div class="r5-sech"><h4 class="mhd">Corrections</h4></div>${reviewHtml(d.review.map(q => Object.assign({}, q, { mine: q.mine === null ? undefined : q.mine })), false, 'mock')}`;
      $('slipBtn').onclick = () => makeSlip(d, me, ord(d.position));
    } catch (err) { box.innerHTML = `<div class="card"><p class="err">${esc(errMsg(err))}</p></div>`; }
  }
  /** The full breakdown: each subject against the class, then every topic inside it, strongest first. */
  function breakdownHtml(d) {
    const subs = Object.keys(d.scores), st = (d.stats && d.stats.subjects) || {}, tp = d.topics || {};
    if (!subs.length) return '';
    const lvl = p => p >= 70 ? ['lv-g', 'Strong'] : p >= 50 ? ['lv-o', 'Fair'] : ['lv-r', 'Work on this'];
    const sorted = subs.slice().sort((a, b) => d.scores[b].score - d.scores[a].score);
    const best = sorted[0], worst = sorted[sorted.length - 1];
    const weakTopics = [];
    subs.forEach(s => (tp[s] || []).forEach(t => { const p = Math.round(t.c / t.n * 100); if (p < 50 && t.t !== 'Other questions') weakTopics.push({ s, t: t.t, p }); }));
    weakTopics.sort((a, b) => a.p - b.p);
    const summary = `<div class="card bksum"><h3 class="h3">Your breakdown</h3>
      <p><b>Strongest subject:</b> ${esc(best)} (${d.scores[best].score}/100)</p>
      ${worst !== best ? `<p><b>Focus next:</b> ${esc(worst)} (${d.scores[worst].score}/100)${weakTopics.some(w => w.s === worst) ? `, especially ${weakTopics.filter(w => w.s === worst).slice(0, 3).map(w => esc(w.t)).join(', ')}` : ''}</p>` : ''}
      ${weakTopics.some(w => w.s !== worst) ? `<p><b>Also revise:</b> ${weakTopics.filter(w => w.s !== worst).slice(0, 3).map(w => esc(w.t) + ' (' + esc(w.s) + ')').join(', ')}</p>` : ''}
      <p class="note">Tap a subject to see how you did in each topic.</p></div>`;
    const cards = sorted.map((s, i) => {
      const sc = d.scores[s], avg = st[s] ? st[s].avg : null, diff = avg == null ? null : sc.score - avg, [cl] = lvl(sc.score);
      const rows = (tp[s] || []).map(t => {
        const p = Math.round(t.c / t.n * 100), [c, word] = lvl(p);
        return `<div class="tpr"><div class="tpl"><span>${esc(t.t)}</span><span class="tpn">${t.c}/${t.n}${t.skip ? ` · ${t.skip} skipped` : ''}</span></div><div class="tpb"><i class="${c}" style="width:${Math.max(3, p)}%"></i></div><div class="tpf"><em class="${c}">${word}</em>${p < 50 && t.t !== 'Other questions' ? `<button type="button" class="lnk" data-mkp="${esc(s + '|' + t.t)}">Practise this topic ›</button>` : ''}</div></div>`;
      }).join('');
      return `<details class="card subbk" ${i === 0 ? 'open' : ''}><summary><div class="sbh"><b>${esc(s)}</b><span class="sbs ${cl}">${sc.score}<small>/100</small></span></div>
        <div class="tpb tpbig"><i class="${cl}" style="width:${Math.max(3, sc.score)}%"></i>${avg != null ? `<u style="left:${avg}%" title="Class average"></u>` : ''}</div>
        <div class="sbm"><span>${sc.c} of ${sc.n} correct</span>${diff != null && (d.stats.n || 0) > 1 ? `<span class="${diff >= 0 ? 'up' : 'down'}">${diff === 0 ? '= class average' : (diff > 0 ? '▲ ' : '▼ ') + Math.abs(diff) + (diff > 0 ? ' above' : ' below') + ' class average'} (${avg})</span>` : ''}</div></summary>
        <div class="tps">${rows || '<p class="note">No topic details for this subject.</p>'}</div></details>`;
    }).join('');
    return summary + `<div class="subbks">${cards}</div>`;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-mkp]'); if (!b) return;
    const me = meV(); if (!me || !me.appActive) { S.plan = appItem(); S.joinItem = null; location.hash = '#join'; return; }
    const [s, t] = b.dataset.mkp.split('|'); prSub = s; prOpen = t; location.hash = '#practice';
  });
  async function makeSlip(d, me, pos) {
    const out = $('slipOut'); out.innerHTML = '<p class="note">Making your slip…</p>';
    try { await Promise.all([document.fonts.load('80px Anton'), document.fonts.load('700 30px Poppins'), document.fonts.load('30px Kalam')]); } catch (e) { }
    const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.fillStyle = '#f7580e'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(0,0,0,.09)'; for (let y = 11; y < H; y += 26) for (let x = 11; x < W; x += 26) { g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); }
    const logo = new Image(); logo.src = 'logo-white.png';
    await new Promise(r => { logo.onload = r; logo.onerror = r; });
    if (logo.naturalWidth) { const lh = 92, lw = lh * logo.naturalWidth / logo.naturalHeight; g.drawImage(logo, 70, 60, lw, lh); }
    g.save(); g.translate(70, 210); g.rotate(-0.025);
    g.fillStyle = '#0c1c46'; g.fillRect(0, 0, 640, 104);
    g.fillStyle = '#fff'; g.font = '84px Anton, Impact, sans-serif'; g.fillText('MOCK RESULT', 24, 88); g.restore();
    g.fillStyle = '#fff'; g.font = '34px Kalam, cursive'; g.fillText(d.title + ' · ' + fmtD(d.date), 74, 370);
    // card
    const cx = 70, cy = 420, cw = W - 140, ch = 700;
    g.fillStyle = '#c94204'; g.fillRect(cx + 18, cy + 18, cw, ch);
    g.fillStyle = '#fff4e6'; g.fillRect(cx, cy, cw, ch);
    g.fillStyle = '#0c1c46'; g.font = '700 46px Poppins, sans-serif'; g.fillText(me.name.length > 26 ? me.name.slice(0, 25) + '…' : me.name, cx + 46, cy + 86);
    g.fillStyle = '#5b6170'; g.font = '600 28px Poppins, sans-serif'; g.fillText(me.type === 'PREMIUM' ? me.id : 'PSA App student', cx + 46, cy + 130);
    g.fillStyle = '#f7580e'; g.font = '230px Anton, Impact, sans-serif'; g.fillText(String(d.total), cx + 40, cy + 380);
    const tw = g.measureText(String(d.total)).width;
    g.fillStyle = '#0c1c46'; g.font = '80px Anton, Impact, sans-serif'; g.fillText('/400', cx + 56 + tw, cy + 380);
    g.save(); g.translate(cx + cw - 250, cy + 210); g.rotate(0.08);
    g.strokeStyle = '#cf2026'; g.lineWidth = 7; g.strokeRect(0, 0, 220, 120);
    g.fillStyle = '#cf2026'; g.font = '64px Anton, Impact, sans-serif'; g.textAlign = 'center'; g.fillText(pos.toUpperCase(), 110, 74);
    g.font = '26px Anton, Impact, sans-serif'; g.fillText('OF ' + d.of, 110, 106); g.restore(); g.textAlign = 'left';
    let y = cy + 450;
    Object.keys(d.scores).forEach(s => {
      g.fillStyle = '#0c1c46'; g.font = '600 32px Poppins, sans-serif'; g.fillText(s, cx + 46, y);
      g.textAlign = 'right'; g.font = '44px Anton, Impact, sans-serif'; g.fillText(String(d.scores[s].score), cx + cw - 46, y + 4); g.textAlign = 'left';
      g.fillStyle = '#f0dccd'; g.fillRect(cx + 330, y - 22, cw - 470, 16);
      g.fillStyle = '#f7580e'; g.fillRect(cx + 330, y - 22, (cw - 470) * d.scores[s].score / 100, 16);
      y += 62;
    });
    g.fillStyle = '#0c1c46'; g.font = '44px Anton, Impact, sans-serif'; g.fillText('THE 300+ JOURNEY', 74, 1210);
    g.fillStyle = '#fff'; g.font = '600 26px Poppins, sans-serif'; g.fillText('Perpetual Success Academy · perpetualsuccessacademy.github.io', 74, 1262);
    cv.toBlob(blob => {
      const url = URL.createObjectURL(blob);
      out.innerHTML = `<img class="slipimg" src="${url}" alt="Your PSA mock result slip"><div class="row" style="margin:12px 0 26px"><a class="btn btn-or" href="${url}" download="PSA-mock-result.png">Download</a>${navigator.canShare ? '<button class="btn-nv" type="button" id="slipShare">Share to WhatsApp Status</button>' : ''}</div>`;
      if ($('slipShare')) $('slipShare').onclick = async () => {
        const file = new File([blob], 'PSA-mock-result.png', { type: 'image/png' });
        try { if (navigator.canShare({ files: [file] })) await navigator.share({ files: [file], text: 'My PSA mock result 🔥 #PSA300Plus' }); else toast('Download it, then post it from your gallery.'); } catch (e) { }
      };
    }, 'image/png');
  }

  // ---------- progress ----------
  function drawTracker() {
    flushPractice();
    $('trkPred').innerHTML = predCard(true);
    const done = store.get('topics', {}), hist = store.get('history', []);
    const weak = weakTopics(5), nw = store.get('wrongs', []).length;
    const rows = SUBJECTS.map(s => {
      const topics = window.SYLLABUS[s], got = topics.filter(t => done[s + '|' + t]).length;
      const cov = Math.round(got / topics.length * 100);
      const recent = hist.filter(h => h.per && h.per[s] != null).slice(0, 3).map(h => h.per[s]);
      const avg = recent.length ? Math.round(recent.reduce((a, b) => a + b, 0) / recent.length) : null;
      return { s, topics, got, cov, avg, ready: avg == null ? cov : Math.round(cov * 0.5 + avg * 0.5) };
    });
    const me = meV(), mine = rows.filter(r => !me || !me.subjects || !me.subjects.length || me.subjects.includes(r.s));
    const overall = Math.round(mine.reduce((a, r) => a + r.ready, 0) / Math.max(1, mine.length));
    const lvC = p => p >= 70 ? 'g' : p >= 40 ? 'o' : 'r';
    $('trkHero').innerHTML = `<div class="tk5-hero"><div class="rs5-ring ${lvC(overall)}">${ringSvg(overall)}<span>${overall}%</span></div><div><small>Overall readiness</small><b>${overall >= 70 ? 'You are getting ready' : overall >= 40 ? 'Good progress, keep going' : 'Just getting started'}</b><p>Half from the topics you tick, half from your last 3 test scores in each subject.</p></div></div>`;
    $('weak').innerHTML = `<div class="r5-sech"><h4 class="mhd">My weak topics</h4>${weak.length ? `<span>${weak.length} to work on</span>` : ''}</div>` + (weak.length ? `<div class="r5-list">${weak.map(w => `<button type="button" class="r5-row" data-wk="${esc(w.k)}"><span class="r5-pr r" style="--p:${w.p}"><i>${w.p}%</i></span><span class="r5-rt"><b>${esc(w.t)}</b><small>${esc(w.s)} · ${w.n} answered</small></span><i class="r5-ch">›</i></button>`).join('')}</div><button class="btn-or r5-go" type="button" id="weakGo">Practise my weak topics</button>` : `<div class="r5-empty">Answer at least 5 questions in a topic. Any topic where you score under 70% will show here.</div>`) +
      (nw ? `<button class="btn-line r5-go" type="button" id="redoGo">Redo my mistakes · ${nw}</button>` : '');
    $('trk').innerHTML = rows.map(r => `<details class="tk5"><summary><span class="r5-pr ${lvC(r.ready)}" style="--p:${r.ready}"><i>${r.ready}%</i></span><span class="r5-rt"><b>${esc(r.s)}</b><small>${r.got} of ${r.topics.length} topics ticked${r.avg != null ? ` · recent scores ${r.avg}%` : ''}</small><span class="tk5-bar"><i style="width:${r.cov}%"></i></span></span><i class="r5-ch">›</i></summary>
        <div class="tk5-list">${r.topics.map(t => `<label class="chk5"><input type="checkbox" data-k="${esc(r.s + '|' + t)}" ${done[r.s + '|' + t] ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div></details>`).join('');
  }
  $('trkPred').addEventListener('click', e => { const b = e.target.closest('[data-wk]'); if (!b) return; const [s2, t] = b.dataset.wk.split('|'); prSub = s2; prOpen = t; location.hash = '#practice'; });
  $('weak').addEventListener('click', e => { if (e.target.closest('#weakGo')) { practiceWeak(); return; } if (e.target.closest('#redoGo')) { practiceMistakes(); return; } const b = e.target.closest('[data-wk]'); if (!b) return; const [s, t] = b.dataset.wk.split('|'); prSub = s; prOpen = t; location.hash = '#practice'; });
  $('trk').addEventListener('change', e => {
    if (e.target.type !== 'checkbox') return;
    const done = store.get('topics', {}); done[e.target.dataset.k] = e.target.checked; store.set('topics', done);
    const open = [...document.querySelectorAll('#trk details')].map(d => d.open);
    drawTracker(); document.querySelectorAll('#trk details').forEach((d, i) => d.open = open[i]);
  });

  // ---------- books, videos, news ----------
  let bkSub = 'All', bkQ = '';
  async function drawBooks() {
    if (!S.pub) $('booksList').innerHTML = '<div class="r5-empty">Loading books…</div>';
    await Promise.all([S.pub ? null : loadPub(), S.tok ? loadMe() : null]);
    paintBooks();
  }
  const bookCats = () => ((S.pub && S.pub.bookCats && S.pub.bookCats.length) ? S.pub.bookCats : ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'English']);
  function bkTile(b, owned) {
    const own = owned.includes(b.id), live = b.status === 'LIVE';
    const sub = own ? 'In your library · tap to read' : !live ? 'Coming soon' : b.sample ? 'Free sample · tap to preview' : (b.no ? 'Book ' + esc(b.no) : esc(b.series));
    return `<button type="button" class="bk6" data-bkd="${esc(b.id)}"><span class="bk6-cvw">${bookCover(b, 'fl')}<i class="bk6-lk ${own ? 'own' : ''}">${own ? '✓' : icon('lock')}</i>${live && !own ? `<em class="bk6-pr">${naira(b.price)}</em>` : !live ? '<em class="bk6-pr soon">Soon</em>' : ''}</span><b>${esc(b.title)}</b><small>${sub}</small></button>`;
  }
  function paintBooks() {
    const books = (S.pub && S.pub.books) || [], owned = (S.me && S.me.books) || [], cats = bookCats();
    const ord = (a, b) => (parseFloat(a.no) || 99) - (parseFloat(b.no) || 99) || String(a.title).localeCompare(String(b.title));
    const catOf = b => cats.find(c => c.toLowerCase() === String(b.subject || '').toLowerCase()) || 'Other';
    const groups = cats.concat(books.some(b => catOf(b) === 'Other') ? ['Other'] : []);
    const nOwn = books.filter(b => owned.includes(b.id)).length;
    const q = bkQ.trim().toLowerCase();
    const chips = [['All', books.length], ...(nOwn ? [['Owned', nOwn]] : []), ...groups.map(g => [g, books.filter(b => catOf(b) === g).length])];
    if (!chips.some(c => c[0] === bkSub)) bkSub = 'All';
    const head = `<div class="n5-search r5-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input id="bkQ" type="search" placeholder="Search books by title or topic" aria-label="Search books" value="${esc(bkQ)}"></div>
      <div class="r5-chips" id="bkSubs">${chips.map(([c, n]) => `<button type="button" class="tab ${c === bkSub ? 'on' : ''}" data-bks="${esc(c)}">${esc(c)}<em>${n}</em></button>`).join('')}</div>`;
    let body = '';
    const imgs = (S.pub && S.pub.bookCatImgs) || {};
    const pal = { Physics: ['#1d4ed8', '#0b1f5e'], Chemistry: ['#0f766e', '#063b37'], Mathematics: ['#b45309', '#4a2306'], Biology: ['#15803d', '#0a3d1e'], English: ['#7e22ce', '#3b0d63'] };
    const catArt = (g, p) => imgs[g] ? `<img src="${esc(imgs[g])}" alt="" loading="lazy">` : `<span class="bk7-art" style="--a:${p[0]};--b:${p[1]};--fs:${Math.max(...g.split(' ').map(w => w.length)) <= 7 ? 17 : Math.max(...g.split(' ').map(w => w.length)) <= 9 ? 14 : 12}cqw"><img src="logo-white.png" alt=""><small>PERPETUAL MATERIALS</small><b>${esc(g)}</b><em>SERIES</em></span>`;
    const catCard = g => { const list = books.filter(b => catOf(b) === g), p = pal[g] || ['#c2410c', '#431407'];
      return `<button type="button" class="bk7" data-bks="${esc(g)}"><span class="bk7-cv">${catArt(g, p)}${list.length ? `<i class="bk7-n">${list.length}</i>` : ''}</span><b>${esc(g)}</b><small>${list.length ? list.length + ' book' + (list.length > 1 ? 's' : '') + ' · tap to open' : 'Coming soon'}</small></button>`; };
    const banner = g => { const p = pal[g] || ['#c2410c', '#431407'], n = books.filter(b => catOf(b) === g).length;
      return `<div class="bk7-ban"><span class="bk7-cv">${catArt(g, p)}</span><span class="bk7-bt"><small>Perpetual Materials</small><b>${esc(g)}</b><span>${n ? n + ' book' + (n > 1 ? 's' : '') + ' in this series' : 'Books coming soon'}</span></span></div>`; };
    if (bkSub === 'All' && !q) {
      const newest = books.filter(b => b.status === 'LIVE').sort(ord).slice(0, 6);
      body = `<div class="r5-sech"><h4 class="mhd">Subjects</h4><span>${groups.length}</span></div><div class="bk7-grid">${groups.map(catCard).join('')}</div>` +
        (newest.length ? `<div class="r5-sech"><h4 class="mhd">On sale now</h4><span>${newest.length}</span></div><div class="bk6-grid">${newest.map(b => bkTile(b, owned)).join('')}</div>` : '');
    } else if (false) {
      body = groups.map(g => {
        const list = books.filter(b => catOf(b) === g).sort(ord);
        return `<div class="r5-sech"><h4 class="mhd">${esc(g)}</h4>${list.length > 4 ? `<button type="button" class="lnk" data-bks="${esc(g)}">See all ${list.length} ›</button>` : `<span>${list.length || ''}</span>`}</div>` +
          (list.length ? `<div class="bk6-grid">${list.slice(0, 4).map(b => bkTile(b, owned)).join('')}</div>` : `<div class="bk6-empty"><span class="mic c-sk">${icon('books')}</span><span><b>${esc(g)} materials are coming</b><small>They will show here as soon as they are ready.</small></span></div>`);
      }).join('');
    } else {
      const list = books.filter(b => (bkSub === 'All' || (bkSub === 'Owned' ? owned.includes(b.id) : catOf(b) === bkSub)) && (!q || (b.title + ' ' + b.desc + ' ' + b.subject).toLowerCase().includes(q))).sort(ord);
      body = (groups.includes(bkSub) && !q ? banner(bkSub) : '') + (list.length ? `<div class="bk6-grid" style="margin-top:4px">${list.map(b => bkTile(b, owned)).join('')}</div>` : `<div class="r5-empty">${q ? 'No book matches your search.' : 'No books here yet. They will show here as soon as they are ready.'}</div>`);
    }
    $('booksList').innerHTML = head + body + `<p class="bk5-note">Books open inside the PSA app only. Buy once and read any time on your account.</p>`;
    const inp = $('bkQ'); if (inp && paintBooks.focus) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); paintBooks.focus = false; }
  }
  function bookSheet(id) {
    const b = ((S.pub && S.pub.books) || []).find(x => x.id === id); if (!b) return;
    const own = ((S.me && S.me.books) || []).includes(b.id), live = b.status === 'LIVE';
    const act = own ? `<button class="btn-or" type="button" data-open="${esc(b.id)}">Read now</button>`
      : !live ? '<div class="r5-empty">Coming soon. It will be on sale here as soon as it is ready.</div>'
      : `<button class="btn-or" type="button" data-buy="${esc(b.id)}">Buy · ${naira(b.price)}</button>${b.sample && S.tok ? `<button class="btn-line" type="button" data-sample="${esc(b.id)}">Read free sample</button>` : ''}`;
    let el = $('bkSheet');
    if (!el) { el = document.createElement('div'); el.id = 'bkSheet'; el.className = 'ex5-sheet bk6-sheet'; document.body.appendChild(el); el.addEventListener('click', e => { if (e.target === el || e.target.closest('[data-bkx]')) el.remove(); }); }
    el.innerHTML = `<div class="ex5-sheet-in"><div class="ex5-sh"><span></span><button class="ibtn" type="button" data-bkx aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
      <div class="bk6-sd">${bookCover(b, 'lg')}<div><small class="bk5-meta">${esc(b.subject || b.series)}${b.no ? ' · Book ' + esc(b.no) : ''}</small><h3>${esc(b.title)}</h3><p class="bk6-sm">${esc(b.series)}${b.pages ? ' · ' + b.pages + ' pages' : ''}</p>${live && !own ? `<b class="bk6-price">${naira(b.price)}</b>` : ''}</div></div>
      ${b.desc ? `<p class="bk6-desc">${esc(b.desc)}</p>` : ''}
      ${b.contents && b.contents.length ? `<div class="bk6-toc"><h4>What's inside</h4><ol>${b.contents.map(c => `<li><span>${esc(c.t)}</span>${c.p ? `<em>p. ${c.p}</em>` : ''}</li>`).join('')}</ol></div>` : ''}
      <h4 class="bk6-h">What you get</h4>
      <ul class="bk6-feat"><li>Read inside the PSA app, on your account</li><li>Buy once, open any time</li>${b.sample ? '<li>Free sample to try before you buy</li>' : ''}</ul>
      <div class="bk6-act">${act}</div></div>`;
    if (el.parentNode !== document.body) document.body.appendChild(el);
  }
  $('booksList').addEventListener('click', e => {
    const c = e.target.closest('[data-bks]'); if (c) { bkSub = c.dataset.bks; paintBooks(); scrollTo(0, 0); return; }
    const d = e.target.closest('[data-bkd]'); if (d) bookSheet(d.dataset.bkd);
  });
  $('booksList').addEventListener('input', e => { if (e.target.id === 'bkQ') { bkQ = e.target.value; paintBooks.focus = true; paintBooks(); } });
  document.addEventListener('click', async e => {
    if (!e.target.closest('#booksList,#bkSheet')) return;
    const buy = e.target.closest('[data-buy]'), open = e.target.closest('[data-open]');
    if (buy || open || e.target.closest('[data-sample]')) { const sh = $('bkSheet'); if (sh) sh.remove(); }
    if (buy) { S.joinItem = 'BOOK:' + buy.dataset.buy; S.plan = S.joinItem; store.set('lastPay', null); location.hash = '#join'; }
    const smp = e.target.closest('[data-sample]');
    if (open || smp) {
      const id = (open || smp).dataset[open ? 'open' : 'sample'];
      try { const d = await api('book', { bookId: id, sample: !!smp }, 'member'); if (!d.ok) toast(d.msg); else if (d.pdf) openPdfBook(id, d); else openReader(d.title, d.url, d.sample); } catch (err) { toast(errMsg(err)); }
    }
  });
  function vidCard(v) {
    return `<a class="vid" ${vidAttrs(v)}><div class="th">${vidThumb(v)}<span>▶</span>${v.drive ? '<em class="vid-in">In the app</em>' : ''}</div><b>${esc(v.title)}</b><small>${v.time ? esc(fmtD(v.time)) : ''}${Date.now() - v.time < 3 * 86400000 ? ' · <i>NEW</i>' : ''}</small></a>`;
  }
  function vidWithComments(v) {
    return `<div class="vidc">${vidCard(v)}<button type="button" class="btn-line sm vcm-btn" data-vcm="${esc(v.id)}">Comments</button><div class="vcm hide" id="vcm_${esc(v.id)}"></div></div>`;
  }
  async function drawVideos() {
    if (S.tok) loadMe().then(() => { if (location.hash === '#videos') paintVideos(); });
    paintVideos();
  }
  function paintVideos() {
    const gen = (S.pub && S.pub.videos) || [], prem = (S.me && S.me.premiumVideos) || [];
    const me = meV(), canCm = !!(S.tok && me);
    $('vidPrem').innerHTML = me && me.classActive ? `<h2 class="h2" style="font-size:34px">Premium class videos</h2><p class="note">Watch, then ask questions or say thanks in the comments. Tutors reply here.</p><div class="vids">${prem.length ? prem.map(vidWithComments).join('') : '<p class="note">Premium class videos will show here.</p>'}</div>` : (me ? `<div class="card vid-lock"><b>Premium class videos</b><p class="note">Premium Class students watch class recordings here and comment under them.</p><a class="btn btn-or sm" href="#join" data-renew="CLASS">Join Premium Class</a></div>` : '');
    $('vidList').innerHTML = (gen.length ? gen.map(canCm ? vidWithComments : vidCard).join('') : '<p class="note">Our latest lessons will show here.</p>');
  }
  function cmList(list) {
    return list.length ? list.map(c => `<div class="cm ${c.staff ? 'staff' : ''} ${c.mine ? 'mine' : ''}"><b>${esc(c.name)}${c.staff ? ' <i>Tutor</i>' : ''}</b><p>${esc(c.text)}</p><small>${c.time ? esc(fmtT(c.time)) : ''}</small></div>`).join('') : '<p class="note">No comments yet. Be the first.</p>';
  }
  async function openComments(id, boxEl) {
    const box = boxEl || $('vcm_' + id); if (!box) return;
    if (!boxEl && !box.classList.contains('hide')) { box.classList.add('hide'); return; }
    box.classList.remove('hide'); box.innerHTML = '<p class="note">Loading comments…</p>';
    try {
      const d = await api('videoComments', { id }, 'member');
      if (!d.ok) { box.innerHTML = `<p class="err">${esc(d.msg)}</p>`; return; }
      box.innerHTML = `<div class="cm-list">${cmList(d.comments)}</div><form class="cm-form" data-vcf="${esc(id)}"><textarea maxlength="500" rows="2" placeholder="Write a comment or question…" aria-label="Your comment"></textarea><button class="btn-or sm" type="submit">Post</button></form>`;
    } catch (err) { box.innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; }
  }
  $('vidPrem').addEventListener('click', e => { const b = e.target.closest('[data-vcm]'); if (b) openComments(b.dataset.vcm); const r = e.target.closest('[data-renew]'); if (r) { S.plan = 'CLASS'; S.joinItem = null; } });
  $('vidList').addEventListener('click', e => { const b = e.target.closest('[data-vcm]'); if (b) openComments(b.dataset.vcm); });
  // ---------- in-app video player (videos uploaded into the app) ----------
  function findVid(id) { return [].concat((S.pub && S.pub.videos) || [], (S.me && S.me.premiumVideos) || []).find(v => v.id === id); }
  function closePlayer() { const p = $('vPlayer'); if (p) { p.remove(); document.body.style.overflow = ''; } }
  function openPlayer(v) {
    closePlayer();
    const me = meV(), canCm = !!(S.tok && me) && (v.audience !== 'PREMIUM' || me.classActive);
    const el = document.createElement('div'); el.id = 'vPlayer'; el.className = 'vplayer'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', v.title);
    el.innerHTML = `<div class="vp-top"><button type="button" class="vp-x" aria-label="Close video">✕</button><b>${esc(v.title)}</b></div>
      <div class="vp-frame"><iframe src="https://drive.google.com/file/d/${esc(v.drive)}/preview" allow="autoplay; fullscreen" allowfullscreen title="${esc(v.title)}"></iframe><div class="vp-cover" aria-hidden="true"></div></div>
      <div class="vp-body"><p class="note vp-tip">If the video says it is still being processed, it was just uploaded: try again in a few minutes.</p>${canCm ? '<h3 class="vp-h">Comments</h3><div class="vcm vp-cm"></div>' : (S.tok ? '' : '<p class="note">Log in to see and write comments.</p>')}</div>`;
    document.body.appendChild(el); document.body.style.overflow = 'hidden';
    el.querySelector('.vp-x').onclick = closePlayer;
    const cm = el.querySelector('.vp-cm'); if (cm) { cm.id = 'vpc_' + v.id; openComments(v.id, cm); }
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-play]'); if (!a) return;
    e.preventDefault();
    const v = findVid(a.dataset.play); if (!v) { toast('Open Videos to watch it.'); location.hash = '#videos'; return; }
    if (a.dataset.vid) store.set('vidSeen', a.dataset.vid);
    openPlayer(v);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('vPlayer')) closePlayer(); });
  window.addEventListener('hashchange', closePlayer);
  document.addEventListener('submit', async e => {
    const f = e.target.closest('#vidList [data-vcf], #vPlayer [data-vcf]'); if (!f) return;
    e.preventDefault(); postComment(f);
  });
  async function postComment(f) {
    if (S.preview) { toast('Student view: comments are not saved. Reply from Admin → Posts.'); return; }
    const ta = f.querySelector('textarea'), text = ta.value.trim(); if (text.length < 2) return;
    const btn = f.querySelector('button'); btn.disabled = true;
    try { const d = await api('videoComment', { id: f.dataset.vcf, text }, 'member'); if (!d.ok) { toast(d.msg); } else { f.previousElementSibling.innerHTML = cmList(d.comments); ta.value = ''; } } catch (err) { toast(errMsg(err)); }
    btn.disabled = false;
  }
  $('vidPrem').addEventListener('submit', e => { const f = e.target.closest('[data-vcf]'); if (!f) return; e.preventDefault(); postComment(f); });
  function newsItem(n) {
    const src = n.source && n.source !== 'PSA' ? n.source : 'PSA';
    const link = /^https:\/\//.test(n.link || '') ? `<a class="nlink" href="${esc(n.link)}" target="_blank" rel="noopener">Read the full story on ${esc(src)} →</a>` : '';
    return `<article class="news"><small>${n.time ? esc(fmtD(n.time)) : ''} · <b class="nsrc ${src === 'PSA' ? 'psa' : ''}">${esc(src)}</b></small><h3>${esc(n.title)}</h3>${n.body ? `<p>${esc(n.body).replace(/\n/g, '<br>')}</p>` : ''}${link}</article>`;
  }
  async function drawNews() {
    const paint = () => { const n = (S.pub && S.pub.news) || []; $('newsList').innerHTML = n.length ? n.map(newsItem).join('') : '<div class="card"><p>No news yet. PSA posts JAMB updates here.</p></div>'; };
    paint(); await loadPub(); paint();
  }

  // ---------- champions ----------
  function slip(c, i) {
    const [name, agg, subs, shot] = c;
    return `<article class="slip"><div class="tape"></div>${i < 3 ? `<div class="medal">${['1st', '2nd', '3rd'][i]}</div>` : ''}
      <div class="row"><div><div class="rk">2025 UTME · Rank ${i + 1}</div><h3>${esc(name)}</h3></div><div class="agg">${agg}</div></div>
      ${subs.length ? `<div class="chips">${subs.map(p => `<span>${esc(p[0])} ${p[1]}</span>`).join('')}</div>` : '<p class="note" style="margin:10px 0 0">Subject breakdown not available. Aggregate from PSA\'s official 2025 results list.</p>'}
      ${shot ? `<button type="button" class="shot" data-src="${esc(shot)}" aria-label="See ${esc(name)}'s JAMB SMS"><img src="${esc(shot)}" alt="JAMB result SMS for ${esc(name)}, aggregate ${agg}" loading="lazy"></button>` : ''}
      <span class="stamp">PSA CHAMPION</span></article>`;
  }
  function drawChampions() {
    const L = window.CHAMPIONS;
    $('podium').innerHTML = L.slice(0, 3).map(slip).join('');
    $('champGrid').innerHTML = L.slice(3).map((c, i) => slip(c, i + 3)).join('');
  }
  $('p-champions').addEventListener('click', e => {
    const b = e.target.closest('.shot'); if (!b) return;
    $('lbImg').src = b.dataset.src; $('lbImg').alt = b.querySelector('img').alt; $('lightbox').classList.remove('hide'); $('lbClose').focus();
  });
  $('lbClose').onclick = () => $('lightbox').classList.add('hide');
  $('lightbox').addEventListener('click', e => { if (e.target.id === 'lightbox') $('lightbox').classList.add('hide'); });

  // ---------- staff ----------
  $('staffForm').addEventListener('submit', async e => {
    e.preventDefault();
    const id = $('stId').value.trim(), pin = $('stPin').value.trim();
    if (!id || !pin) { $('stErr').textContent = 'Enter your Staff ID and PIN.'; return; }
    $('stErr').textContent = 'Checking…';
    try {
      const d = await api('staffLogin', { id, pin });
      if (!d.ok) { $('stErr').textContent = d.msg; return; }
      S.stok = d.token; S.staff = d.staff; store.set('stok', d.token); store.set('staff', d.staff);
      $('stErr').textContent = ''; $('stPin').value = ''; PN.tab = null;
      drawNav(); location.hash = '#panel';
    } catch (err) { $('stErr').textContent = errMsg(err); }
  });
  $('pnOut').onclick = () => staffLogout();

  const PN = { tab: null, home: null, mock: null, subj: null, edit: null };
  function drawPanel() {
    const st = S.staff; if (!st) return;
    if (!drawPanel.checked) { drawPanel.checked = 1; staffHome().catch(() => {}); }
    const role = st.role === 'ADMIN' && st.id === 'CEO' && !st.roleName ? 'OWNER' : st.role;
    const perms = role === 'OWNER' ? ['over', 'pay', 'students', 'addstudent', 'class', 'mocks', 'mockq', 'bank', 'learn', 'posts', 'preview', 'access'] : (st.perms || ({ ADMIN: ['over', 'students', 'class', 'mocks', 'mockq', 'bank', 'learn', 'posts', 'preview'], AFFAIRS: ['over', 'pay', 'students', 'addstudent'] }[role]) || []);
    $('pnRole').textContent = role === 'TUTOR' ? st.subject + ' tutor' : (st.roleName || 'Staff');
    $('pnName').textContent = st.name;
    const T = { over: 'Overview', pay: 'Payments', students: 'Students', class: 'Classes', mocks: 'Mocks', mockq: 'Mock questions', bank: 'Question bank', learn: 'Learn', books: 'Books', posts: 'Posts', money: 'Money', set: 'Settings', team: 'Staff' };
    const order = ['over', 'pay', 'students', 'class', 'mocks', 'mockq', 'bank', 'learn', 'posts'];
    let keys = order.filter(k => perms.includes(k) || (k === 'students' && perms.includes('addstudent')));
    if (perms.includes('learn')) keys.splice(keys.indexOf('learn') + 1, 0, 'books');
    if (role === 'OWNER') keys = ['money'].concat(keys, ['set', 'team']);
    const tabs = role === 'TUTOR' ? [['class', 'Start class'], ['mockq', 'Mock questions']] : keys.length ? keys.map(k => [k, T[k]]) : [];
    const admin = role !== 'TUTOR' && perms.includes('preview');
    PN.role = role; PN.perms = perms;
    if (!tabs.length) { $('pnTabs').innerHTML = ''; body().innerHTML = '<div class="card"><p>Your staff role has no screens yet. Ask the owner to give your role some permissions in Admin → Staff.</p></div>'; return; }
    if (!PN.tab || !tabs.some(t => t[0] === PN.tab)) PN.tab = tabs[0][0];
    $('pnTabs').innerHTML = tabs.map(([k, l]) => `<button type="button" class="tab ${PN.tab === k ? 'on' : ''}" data-pt="${k}">${esc(l)}</button>`).join('') + (admin ? '<button type="button" class="tab svbtn" data-sv>👀 Student view</button>' : '');
    ({ over: pOver, students: pStudents, class: pClass, mocks: pMocks, mockq: pMockQ, bank: pBank, learn: pLearn, books: pBooks, posts: pPosts, set: pSet, team: pTeam, pay: pPay, money: pMoney })[PN.tab]();
  }
  $('pnTabs').addEventListener('click', e => { if (e.target.closest('[data-sv]')) { startPreview(); return; } const b = e.target.closest('[data-pt]'); if (b) { PN.tab = b.dataset.pt; PN.edit = null; drawPanel(); } });
  const body = () => $('pnBody');
  async function staffHome() { const d = await api('staffHome', {}, 'staff'); if (d.ok) { PN.home = d; if (d.staff && d.staff.roleName && (!S.staff || S.staff.role !== d.staff.role || String(S.staff.perms) !== String(d.staff.perms) || S.staff.roleName !== d.staff.roleName)) { S.staff = d.staff; store.set('staff', d.staff); drawPanel(); } } return d; }
  function waitBody() { body().innerHTML = '<p class="note">Loading…</p>'; }

  async function pClass() {
    waitBody();
    try { await staffHome(); } catch (err) { body().innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; return; }
    const st = S.staff, h = PN.home, admin = st.role === 'ADMIN' || st.role === 'OWNER';
    const sess = h.sessions.sort((a, b) => b.startedAt - a.startedAt);
    body().innerHTML = `<div class="grid2" style="align-items:start">
      <div class="card"><h3 class="h3">Start a class</h3>
        <p class="note">Tap at the start of class. Read the code out. Students have 15 minutes to enter it.</p>
        ${admin ? `<label class="f" for="scSub">Subject</label><select id="scSub">${SUBJECTS.map(s => `<option>${esc(s)}</option>`).join('')}</select>` : `<p><b>${esc(st.subject)}</b></p>`}
        <label class="f" for="scSlot">Class</label><select id="scSlot">${h.slots.map(s => `<option>${esc(s)}</option>`).join('')}</select>
        <button class="btn-or big" type="button" id="scGo" style="margin-top:14px;width:100%">Start class & get code</button>
        <div id="scOut"></div>
      </div>
      <div class="card"><h3 class="h3">Today's classes</h3>${sess.length ? sess.map(s => `<div class="sess"><div><b>${esc(s.subject)}</b> · ${esc(s.slot)}<small>Code ${esc(s.code)} · ${Date.now() < s.closesAt ? 'open for ' + left(s.closesAt - Date.now()) : 'closed'}</small></div><button class="btn-line sm" type="button" data-sess="${esc(s.id)}">Who checked in</button></div>`).join('') : '<p class="note">No classes started today yet.</p>'}<div id="sessOut"></div></div>
    </div>`;
    const hr = lagosHour(); if (hr >= 21) $('scSlot').value = h.slots[1];
    $('scGo').onclick = async () => {
      $('scGo').textContent = 'Starting…';
      try {
        const d = await api('startClass', { subject: admin ? $('scSub').value : st.subject, slot: $('scSlot').value }, 'staff');
        $('scGo').textContent = 'Start class & get code';
        if (!d.ok) { toast(d.msg); return; }
        const s = d.session;
        const keepSub = admin ? $('scSub').value : null, keepSlot = $('scSlot').value;
        await pClass();
        if (keepSub) $('scSub').value = keepSub; $('scSlot').value = keepSlot;
        $('scOut').innerHTML = `<div class="codebox"><span>${esc(s.subject)} · ${esc(s.slot)}</span><b>${esc(s.code)}</b><em class="bigcount inline" data-to2="${s.closesAt}"></em>${d.existing ? '<small>This class was already started. Same code.</small>' : ''}</div>`;
        const t = setInterval(() => { const el = document.querySelector('[data-to2]'); if (!el) return clearInterval(t); const ms = s.closesAt - Date.now(); el.textContent = ms > 0 ? 'Closes in ' + left(ms) : 'Check-in closed'; if (ms <= 0) clearInterval(t); }, 1000);
      } catch (err) { $('scGo').textContent = 'Start class & get code'; toast(errMsg(err)); }
    };
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-sess]'); if (!b) return;
    const out = $('sessOut'); out.innerHTML = '<p class="note">Loading…</p>';
    try {
      const d = await api('sessionList', { sessionId: b.dataset.sess }, 'staff');
      if (!d.ok) { out.innerHTML = `<p class="err">${esc(d.msg)}</p>`; return; }
      out.innerHTML = `<h4>${esc(d.session.subject)} · ${esc(d.session.slot)}</h4><p><b>Present (${d.present.length}):</b> ${d.present.map(p => esc(p.name)).join(', ') || 'none yet'}</p><p><b>Absent (${d.absent.length}):</b> ${d.absent.map(p => esc(p.name)).join(', ') || 'nobody'}</p>`;
    } catch (err) { out.innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; }
  });

  async function pMockQ() {
    waitBody();
    try { await staffHome(); } catch (err) { body().innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; return; }
    const st = S.staff, admin = st.role !== 'TUTOR', mocks = PN.home.mocks;
    if (!mocks.length) { body().innerHTML = '<div class="card"><p>No mocks yet. An admin creates them in the Mocks tab.</p></div>'; return; }
    if (!PN.mock || !mocks.some(m => m.id === PN.mock)) { const up = mocks.filter(m => m.closes > Date.now()).sort((a, b) => a.opens - b.opens)[0]; PN.mock = (up || mocks[0]).id; }
    if (!PN.subj) PN.subj = admin ? 'English' : st.subject;
    body().innerHTML = `<div class="card"><div class="grid2" style="gap:0 18px"><div><label class="f" for="mqMock">Mock</label><select id="mqMock">${mocks.map(m => `<option value="${esc(m.id)}" ${m.id === PN.mock ? 'selected' : ''}>${esc(m.title)} · ${esc(fmtD(m.opens))}</option>`).join('')}</select></div>
      ${admin ? `<div><label class="f" for="mqSub">Subject</label><select id="mqSub">${SUBJECTS.map(s => `<option ${s === PN.subj ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>` : ''}</div></div><div id="mqBody"><p class="note">Loading…</p></div>`;
    $('mqMock').onchange = () => { PN.mock = $('mqMock').value; PN.edit = null; loadMockQ(); };
    if ($('mqSub')) $('mqSub').onchange = () => { PN.subj = $('mqSub').value; PN.edit = null; loadMockQ(); };
    loadMockQ();
  }
  let MQ = null;
  async function loadMockQ() {
    const out = $('mqBody'); if (!out) return;
    try {
      MQ = await api('mockQs', { mockId: PN.mock, subject: PN.subj }, 'staff');
      if (!MQ.ok) { out.innerHTML = `<p class="err">${esc(MQ.msg)}</p>`; return; }
      paintMockQ();
    } catch (err) { out.innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; }
  }
  function paintMockQ() {
    const out = $('mqBody'), d = MQ, need = d.mock.perSubject, n = d.questions.length;
    const e = PN.edit != null ? d.questions.find(q => q.qid === PN.edit) : null;
    out.innerHTML = `<div class="mqhead"><div class="counter ${n >= need ? 'full' : ''}"><b>${n}/${need}</b><span>${esc(d.subject)}</span></div><div><p style="margin:0"><b>Deadline:</b> ${d.deadline ? esc(fmtT(d.deadline)) : '–'}${d.locked ? ' · <span class="err">closed</span>' : ''}</p><p class="note" style="margin:4px 0 0">Only the answer is required. Explanations are optional; leave blank ones and PSA fills them in on Saturday.</p></div></div>
      ${d.locked ? '<div class="alert warn"><span>The deadline has passed. Only admins can change these questions now.</span></div>' : `
      <form class="card qform" id="qForm"><h3 class="h3">${e ? 'Edit question' : 'Add question ' + (n + 1)}</h3>
        <label class="f" for="qT">Topic (for the student's breakdown)</label><select id="qT"><option value="">Choose the topic…</option>${(window.SYLLABUS[d.subject] || []).map(t => `<option ${e && e.t === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}${e && e.t && !(window.SYLLABUS[d.subject] || []).includes(e.t) ? `<option selected>${esc(e.t)}</option>` : ''}</select>
        <label class="f" for="qQ">Question</label><textarea id="qQ" rows="3" placeholder="Type the question">${esc(e ? e.q : '')}</textarea>
        <label class="f" for="qImg">Diagram or picture (optional)</label><input id="qImg" type="file" accept="image/*">${e && e.img ? `<img class="qimg" src="${esc(e.img)}" alt=""><label class="chk"><input type="checkbox" id="qImgDel"> Remove picture</label>` : ''}
        ${OPT.map((o, j) => `<div class="optin"><label class="rad"><input type="radio" name="qA" value="${o}" ${e && e.a === o ? 'checked' : ''}><span>${o}</span></label><input id="qO${j}" type="text" placeholder="Option ${o}" value="${esc(e ? e.o[j] : '')}"></div>`).join('')}
        <p class="note">Tick the circle beside the correct answer.</p>
        <label class="f" for="qE">Explanation (optional)</label><textarea id="qE" rows="2" placeholder="Short working or reason. Leave blank if you like.">${esc(e ? e.e : '')}</textarea>
        <div class="err" id="qErr"></div>
        <div class="row"><button class="btn-or" type="submit">${e ? 'Save changes' : 'Save question'}</button>${e ? '<button class="btn-line" type="button" id="qCancel">Cancel</button>' : ''}</div>
      </form>`}
      ${n > need ? `<div class="alert warn"><span>This subject has <b>${n}</b> questions but the mock uses <b>${need}</b>. Only the first ${need} in the list go into the paper; delete the extra ones, or raise "questions per subject" in the Mocks tab.</span></div>` : ''}
      ${d.locked ? '' : mqUploadCard(d)}
      <div class="qlist">${d.questions.map((q, i) => `<div class="qi"><div><b>${i + 1}.</b> ${esc(q.q).slice(0, 220)}${q.img ? ' 🖼️' : ''}<small>Answer ${esc(q.a)} · ${q.t ? esc(q.t) : '<span class="err">no topic</span>'}${q.e ? ' · has explanation' : ' · no explanation'}</small></div>${d.locked ? '' : `<span><button class="btn-line sm" type="button" data-qe="${esc(q.qid)}">Edit</button><button class="btn-line sm danger" type="button" data-qd="${esc(q.qid)}">Delete</button></span>`}</div>`).join('') || '<p class="note">No questions yet.</p>'}</div>`;
    const f = $('qForm'); if (!f) return;
    if ($('qCancel')) $('qCancel').onclick = () => { PN.edit = null; paintMockQ(); };
    f.onsubmit = async ev => {
      ev.preventDefault();
      const a = (f.querySelector('input[name=qA]:checked') || {}).value;
      const q = { qid: e ? e.qid : '', q: $('qQ').value.trim(), o: [0, 1, 2, 3].map(j => $('qO' + j).value.trim()), a, t: $('qT').value, e: $('qE').value.trim(), img: e && e.img && !($('qImgDel') && $('qImgDel').checked) ? e.img : '' };
      if (!q.q && !$('qImg').files[0]) { $('qErr').textContent = 'Type the question.'; return; }
      if (q.o.some(x => !x)) { $('qErr').textContent = 'Fill all four options.'; return; }
      if (!a) { $('qErr').textContent = 'Tick the correct answer.'; return; }
      $('qErr').textContent = 'Saving…';
      try {
        if ($('qImg').files[0]) q.imgData = await shrink($('qImg').files[0]);
        const r = await api('saveMockQ', { mockId: PN.mock, subject: PN.subj, q }, 'staff');
        if (!r.ok) { $('qErr').textContent = r.msg; return; }
        toast('✅ Saved'); PN.edit = null; loadMockQ();
      } catch (err) { $('qErr').textContent = errMsg(err); }
    };
  }
  document.addEventListener('click', async e => {
    const ed = e.target.closest('[data-qe]'), del = e.target.closest('[data-qd]');
    if (ed) { PN.edit = ed.dataset.qe; paintMockQ(); $('qForm') && $('qForm').scrollIntoView({ behavior: 'smooth' }); }
    if (del) confirmBox('Delete question?', '<p>This removes it from the mock.</p>', 'Delete', async () => { try { const r = await api('deleteMockQ', { qid: del.dataset.qd }, 'staff'); if (!r.ok) toast(r.msg); loadMockQ(); } catch (err) { toast(errMsg(err)); } });
  });
  function shrink(file) {
    return new Promise((res, rej) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => { const k = Math.min(1, 1100 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.85)); };
      img.onerror = rej; img.src = url;
    });
  }

  let stuSubs = ['English'];
  async function pStudents() {
    waitBody();
    let d; try { d = await api('adminMembers', {}, 'staff'); } catch (err) { body().innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; return; }
    if (!d.ok) { body().innerHTML = `<p class="err">${esc(d.msg)}</p>`; return; }
    const inMonth = (() => { const t = new Date(Date.now() + 30 * 86400000); return lagosYmd(t.getTime()); })();
    const canAdd = PN.role === 'OWNER' || (PN.perms || []).includes('addstudent');
    body().innerHTML = `<div class="grid2" style="align-items:start">${canAdd ? '' : '<div class="card"><p class="note">Adding students by hand gives them access without a payment, so only the owner and Students\' Affairs can do it.</p></div>'}
      <form class="card ${canAdd ? '' : 'hide'}" id="stuForm"><h3 class="h3">Add a student</h3><p class="note">For students who paid before the app, or paid in person. New payments through the app create accounts by themselves.</p>
        <label class="f">Type</label><div class="seg" id="stuType"><button type="button" class="on" data-ty="PREMIUM">Premium Class</button><button type="button" data-ty="APP">App Access only</button></div>
        <div id="stuRegBox"><label class="f" for="stuReg">Reg number (optional)</label><input id="stuReg" placeholder="e.g. PSA/UTME/2027/0045. Leave empty for the next number" autocapitalize="characters"></div>
        <label class="f" for="stuName">Full name</label><input id="stuName">
        <label class="f" for="stuPhone">Phone</label><input id="stuPhone" type="tel">
        <div id="stuSubBox"><label class="f">Subjects</label><div class="subs" id="stuSubs"></div></div>
        <div class="grid2" style="gap:0 12px"><div id="stuCeBox"><label class="f" for="stuCe">Class expires</label><input id="stuCe" type="date" value="${inMonth}"></div><div><label class="f" for="stuAe">App expires (blank = no app)</label><input id="stuAe" type="date"></div></div>
        <label class="chk"><input type="checkbox" id="stuFound"> ⭐ Founding Student badge</label>
        <div class="err" id="stuErr"></div><button class="btn-or" type="submit" style="width:100%">Add student</button><div id="stuOut"></div>
      </form>
      <div class="card ${canAdd ? '' : 'hide'}"><h3 class="h3">Upload many students (CSV)</h3><p class="note">For Premium Class students. One row per student with these columns: <b>RegNumber, Name, Phone, Subjects, ClassEnds, AppEnds</b>. Leave RegNumber empty to get the next number. Dates look like 2027-01-31; leave AppEnds empty if they have no App Access. Each student then creates their own account in the app (Create account) with the same phone number, and their access is there. You can upload again any time.</p>
        <p><a href="#" id="stuTpl">Download a blank template</a></p>
        <input type="file" id="stuCsv" accept=".csv,text/csv"><div id="stuPrev"></div></div>
      <div class="card"><h3 class="h3">All students (${d.members.length})</h3><input id="stuFind" placeholder="Search name, reg number or phone"><div id="stuList" style="margin-top:10px"></div></div></div>`;
    let ty = 'PREMIUM';
    const canAcc = PN.role === 'OWNER' || (PN.perms || []).includes('access');
    const paintList = () => {
      const q = $('stuFind').value.trim().toLowerCase();
      $('stuList').innerHTML = d.members.filter(m => !q || (m.name + ' ' + m.id + ' 0' + m.phone).toLowerCase().includes(q)).map(m => `<div class="sess"><div><b>${esc(m.name)}</b> · ${esc(m.type === 'PREMIUM' ? m.id : showPhone(m.phone))}<small>${[m.hasPassword ? '✉️ ' + esc(m.email) : '⚠️ No account yet', m.type === 'PREMIUM' ? 'Class ' + (m.classActive ? 'till ' + esc(fmtD(m.classExpiry)) : 'expired') : '', m.appExpiry ? 'App ' + (m.appActive ? 'till ' + esc(fmtD(m.appExpiry)) : 'expired') : '', m.badge ? '⭐' : '', String(m.active).toUpperCase() === 'NO' ? '<b class="err">⏸ Paused</b>' : ''].filter(Boolean).join(' · ')}</small></div><button class="btn-line sm" type="button" data-macc="${esc(m.id)}">Manage</button><a class="btn btn-line sm" target="_blank" rel="noopener" href="${wa(m.phone, loginMsg(m.name, m.phone, m.hasPassword ? m.email : ''))}">Send login</a>${m.hasPassword ? `<button class="btn-line sm" type="button" data-mpin="${esc(m.id)}" data-mname="${esc(m.name)}">Reset password</button>` : ''}</div>`).join('') || '<p class="note">No students yet.</p>';
    };
    paintList(); $('stuFind').oninput = paintList;
    $('stuList').onclick = e => {
      const ac = e.target.closest('[data-macc]'); if (ac) { const m = d.members.find(x => x.id === ac.dataset.macc); if (m) openAccess(m, upd => { Object.assign(m, upd); paintList(); }, canAcc); return; }
      const b = e.target.closest('[data-mpin]'); if (!b) return;
      confirmBox('Give a temporary password?', `${esc(b.dataset.mname)}'s old password will stop working. Send the new one to them privately; they can change it in Me.`, 'Make password', async () => {
        try {
          const r = await api('adminMemberPin', { id: b.dataset.mpin }, 'staff'); if (!r.ok) { toast(r.msg); return; }
          const msg = `Hello ${r.name.split(' ')[0]}, here is a new password for the PSA app 🔥\n- Link: ${location.origin + location.pathname}#login\n- Email: ${r.email}\n- Password: ${r.temp}\nPlease change it in Me → Change password.`;
          confirmBox('Temporary password', `<b style="font-size:20px;letter-spacing:2px">${esc(r.temp)}</b><br><small>For ${esc(r.email)}. Send it privately.</small>`, 'Send on WhatsApp', () => { window.open(wa(r.phone, msg), '_blank', 'noopener'); });
        } catch (err) { toast(errMsg(err)); }
      });
    };
    drawSubs($('stuSubs'), stuSubs); subClick($('stuSubs'), $('stuErr'), () => stuSubs, v => stuSubs = v);
    $('stuType').onclick = e => { const b = e.target.closest('[data-ty]'); if (!b) return; ty = b.dataset.ty; $('stuType').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); $('stuSubBox').classList.toggle('hide', ty === 'APP'); $('stuCeBox').classList.toggle('hide', ty === 'APP'); $('stuRegBox').classList.toggle('hide', ty === 'APP'); if (ty === 'APP' && !$('stuAe').value) $('stuAe').value = inMonth; };
    $('stuTpl').onclick = e => { e.preventDefault(); const rows = [['RegNumber', 'Name', 'Phone', 'Subjects', 'ClassEnds', 'AppEnds'], ['PSA/UTME/2027/0001', 'Ada Okafor', '08031234567', 'English, Physics, Chemistry, Biology', '2027-01-31', ''], ['', 'Bayo Ade', '08032223333', 'English, Mathematics, Physics, Chemistry', '2027-01-31', '2027-01-31']]; dlCsv('PSA-students-template.csv', rows); };
    $('stuCsv').onchange = async () => {
      const f = $('stuCsv').files[0]; if (!f) return;
      const box = $('stuPrev'), t = parseCsv(await f.text()).filter(r => r.some(c => String(c).trim()));
      if (t.length < 2) { box.innerHTML = '<p class="err">The file has no students.</p>'; return; }
      const norm = h => String(h).toLowerCase().replace(/[^a-z]/g, ''), head = t[0].map(norm);
      const col = (...names) => { for (const n of names) { const i = head.indexOf(n); if (i >= 0) return i; } return -1; };
      const ix = { RegNumber: col('regnumber', 'regno', 'reg', 'registrationnumber'), Name: col('name', 'fullname'), Phone: col('phone', 'phonenumber', 'whatsapp'), Subjects: col('subjects', 'subject'), ClassEnds: col('classends', 'classexpiry', 'classend'), AppEnds: col('appends', 'appexpiry', 'append') };
      if (ix.Name < 0 || ix.Phone < 0 || ix.Subjects < 0) { box.innerHTML = '<p class="err">The first row must have the column names: RegNumber, Name, Phone, Subjects, ClassEnds, AppEnds.</p>'; return; }
      const rows = t.slice(1).map((r, i) => { const o = { _n: i + 2 }; Object.keys(ix).forEach(k => { o[k] = ix[k] >= 0 ? String(r[ix[k]] || '').trim() : ''; }); return o; });
      const known = new Set(d.members.map(m => String(m.id).toUpperCase())), kp = new Set(d.members.map(m => String(m.phone).replace(/\D/g, '').slice(-10))), seenR = new Set(), seenP = new Set(), probs = [];
      const SH = { eng: 'English', maths: 'Mathematics', math: 'Mathematics', mth: 'Mathematics', phy: 'Physics', chem: 'Chemistry', che: 'Chemistry', chm: 'Chemistry', bio: 'Biology' };
      rows.forEach(r => {
        const ph = r.Phone.replace(/\D/g, '').slice(-10), reg = r.RegNumber.toUpperCase().replace(/\s+/g, ''), subs = r.Subjects.split(/[,;\/|]+/).map(x => SH[x.trim().toLowerCase()] || x.trim()).filter(x => SUBJECTS.some(S => S.toLowerCase() === x.toLowerCase()));
        const why = r.Name.length < 3 ? 'no full name' : ph.length !== 10 ? 'phone number is not right' : kp.has(ph) ? 'phone already in the app' : seenP.has(ph) ? 'phone used twice in the file' : reg && !/^PSA\/(UTME\/)?\d{2,4}\/\d{1,6}$/.test(reg) ? 'reg number not in PSA format' : reg && (known.has(reg) || seenR.has(reg)) ? reg + ' already used' : (new Set(subs.map(x => x.toLowerCase()))).size !== 4 || !subs.some(x => x.toLowerCase() === 'english') ? 'needs English + 3 subjects' : r.ClassEnds && !/^\d{4}-\d{2}-\d{2}$/.test(r.ClassEnds) ? 'class end date must look like 2027-01-31' : r.AppEnds && !/^\d{4}-\d{2}-\d{2}$/.test(r.AppEnds) ? 'app end date must look like 2027-01-31' : '';
        if (why) probs.push({ n: r._n, name: r.Name, why }); else { seenP.add(ph); if (reg) seenR.add(reg); }
      });
      const ok = rows.filter(r => !probs.some(p => p.n === r._n)), noReg = ok.filter(r => !r.RegNumber).length;
      box.innerHTML = `<div class="mqsum"><p><b>${ok.length} student${ok.length === 1 ? '' : 's'} ready</b>${noReg ? ` · ${noReg} will get the next reg numbers` : ''}${probs.length ? ` · <span class="err">${probs.length} with problems (skipped)</span>` : ''}</p>
        ${probs.length ? `<ul class="err">${probs.slice(0, 15).map(p => `<li>Row ${p.n}${p.name ? ' (' + esc(p.name) + ')' : ''}: ${esc(p.why)}</li>`).join('')}${probs.length > 15 ? `<li>…and ${probs.length - 15} more</li>` : ''}</ul>` : ''}
        <div class="mqlook">${ok.slice(0, 3).map(r => `<div class="qi"><div><b>${esc(r.RegNumber || 'next number')}</b> · ${esc(r.Name)}<small>${esc(r.Phone)} · ${esc(r.Subjects)}${r.ClassEnds ? ' · class till ' + esc(r.ClassEnds) : ''}${r.AppEnds ? ' · app till ' + esc(r.AppEnds) : ''}</small></div></div>`).join('')}${ok.length > 3 ? `<p class="note">…and ${ok.length - 3} more.</p>` : ''}</div>
        ${ok.length ? `<button class="btn-or" type="button" id="stuGo" style="width:100%;margin-top:8px">Add ${ok.length} students</button>` : ''}<div id="stuRes"></div></div>`;
      if (!$('stuGo')) return;
      $('stuGo').onclick = async () => {
        const go = $('stuGo'); go.disabled = true; const added = [], bad = [];
        try {
          for (let i = 0; i < ok.length; i += 40) {
            go.textContent = `Adding… ${Math.min(ok.length, i + 40)}/${ok.length}`;
            const x = await api('adminImportStudents', { rows: ok.slice(i, i + 40) }, 'staff');
            if (!x.ok) { $('stuRes').innerHTML = `<p class="err">${esc(x.msg)}</p>`; go.disabled = false; go.textContent = 'Try again'; return; }
            added.push(...x.added); bad.push(...x.bad);
          }
        } catch (err) { $('stuRes').innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; go.disabled = false; go.textContent = 'Try again'; return; }
        box.innerHTML = `<div class="okbox" style="margin-top:12px"><b>✅ ${added.length} students added.</b> Send each the sign-up message below (WhatsApp opens with it ready): they create their account with the same phone number.</div>${bad.length ? `<ul class="err">${bad.map(p => `<li>Row ${p.n}${p.name ? ' (' + esc(p.name) + ')' : ''}: ${esc(p.why)}</li>`).join('')}</ul>` : ''}
          <div class="implist">${added.map(a => `<div class="sess"><div><b>${esc(a.name)}</b><small>${esc(a.id)}</small></div><a class="btn btn-or sm" target="_blank" rel="noopener" href="${wa(a.phone, loginMsg(a.name, a.phone, ''))}" data-sent>Send sign-up message</a></div>`).join('')}</div>`;
        $('stuCsv').value = '';
        const m = await api('adminMembers', {}, 'staff'); if (m.ok) { d.members = m.members; paintList(); }
      };
    };

    $('stuForm').onsubmit = async ev => {
      ev.preventDefault();
      $('stuErr').textContent = 'Adding…';
      try {
        const r = await api('adminAddMember', { member: { type: ty, id: ty === 'PREMIUM' ? $('stuReg').value.trim() : '', name: $('stuName').value, phone: $('stuPhone').value, subjects: stuSubs.join(','), classExpiry: $('stuCe').value, appExpiry: $('stuAe').value, founding: $('stuFound').checked } }, 'staff');
        if (!r.ok) { $('stuErr').textContent = r.msg; return; }
        $('stuErr').textContent = '';
        $('stuOut').innerHTML = `<div class="okbox" style="margin-top:12px"><b>✅ ${esc(r.name)} added.</b><p class="note">They create their account with this phone number and name. Their access is already on it.</p><a class="btn btn-or sm" target="_blank" rel="noopener" href="${wa($('stuPhone').value, loginMsg(r.name, $('stuPhone').value, ''))}" style="margin-top:8px">Send sign-up message on WhatsApp</a></div>`;
        $('stuName').value = ''; $('stuPhone').value = ''; $('stuReg').value = '';
        const m = await api('adminMembers', {}, 'staff'); if (m.ok) { d.members = m.members; paintList(); }
      } catch (err) { $('stuErr').textContent = errMsg(err); }
    };
  }

  async function pOver() {
    waitBody();
    let d;
    try { d = await api('adminOverview', {}, 'staff'); } catch (err) { body().innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; return; }
    if (!d.ok) { body().innerHTML = `<p class="err">${esc(d.msg)}</p>`; return; }
    const waL = (p, msg) => `<a class="btn btn-line sm" href="${wa(p, msg)}" target="_blank" rel="noopener">WhatsApp</a>`;
    body().innerHTML = `<div class="kpis"><div><b>${d.counts.premium}</b><span>active Premium</span></div><div><b>${d.counts.app}</b><span>active App Access</span></div><div><b>${d.pending.length}</b><span>payments waiting</span></div><div><b>${d.counts.questions}</b><span>bank questions</span></div></div>
      <div class="grid2" style="align-items:start;margin-top:18px">
        <div class="card"><h3 class="h3">Payments waiting for approval</h3><p class="note">She approves them in the Payments tab here (or ticks the box in the sheet) after checking the account.</p>${PN.role === 'OWNER' || (PN.perms || []).includes('pay') ? '<button type="button" class="btn-nv sm" data-goto="pay" style="margin-bottom:8px">Open Payments</button>' : ''}${d.pending.map(p => `<div class="sess"><div><b>${esc(p.name)}</b> · ${naira(p.amount)}<small>${esc(p.item)} · ${esc(showPhone(p.phone))} · ${esc(fmtT(p.time))}</small></div></div>`).join('') || '<p class="note">Nothing waiting.</p>'}</div>
        <div class="card"><h3 class="h3">Missed 3+ classes in a row</h3>${d.atRisk.map(a => `<div class="sess"><div><b>${esc(a.name)}</b> · ${esc(a.id)}<small>Missed ${a.missedRow} in a row · attendance ${a.pct == null ? '–' : a.pct + '%'}</small></div>${waL(a.phone, `Hello ${a.name.split(' ')[0]}, this is PSA. We noticed you've missed ${a.missedRow} classes in a row. Is everything okay?`)}</div>`).join('') || '<p class="note">Everyone is attending. 🔥</p>'}</div>
        <div class="card"><h3 class="h3">Expiring in 3 days</h3>${d.expiring.map(a => `<div class="sess"><div><b>${esc(a.name)}</b><small>${a.classExpiry ? 'Class ' + esc(fmtD(a.classExpiry)) : ''} ${a.appExpiry ? '· App ' + esc(fmtD(a.appExpiry)) : ''}</small></div>${waL(a.phone, `Hello ${a.name.split(' ')[0]}, your PSA plan ends soon. Renew in the app so nothing locks. 🔥`)}</div>`).join('') || '<p class="note">None.</p>'}</div>
        <div class="card"><h3 class="h3">JAMB date news to check</h3><p class="note">Automatic news that may mean a JAMB date changed. If it's true, update the date in Settings and every countdown changes.</p>${(d.dateNews || []).map(n => `<div class="sess"><div><b>${esc(n.title)}</b><small>${esc(n.source)} · ${esc(fmtD(n.time))}</small></div>${/^https:/.test(n.link) ? `<a class="btn btn-line sm" href="${esc(n.link)}" target="_blank" rel="noopener">Read</a>` : ''}</div>`).join('') || '<p class="note">Nothing new about dates.</p>'}</div>
        <div class="card"><h3 class="h3">Question reports</h3>${d.reports.length ? `<p><b>${d.reports.length}</b> report${d.reports.length === 1 ? '' : 's'} waiting.</p>${d.reports.slice(0, 4).map(r => `<div class="sess"><div><b>${esc(r.reason || 'Report')}</b><small>${esc(r.qid)}${r.note ? ' · ' + esc(r.note.slice(0, 80)) : ''}</small></div></div>`).join('')}${PN.role === 'OWNER' || (PN.perms || []).includes('bank') ? '<button type="button" class="btn-nv sm" data-goto="bank" style="margin-top:8px">Open reported questions</button>' : ''}` : '<p class="note">No reports.</p>'}</div>
      </div>`;
  }
  document.addEventListener('click', e => { const b = e.target.closest('[data-qfix]'); if (!b) return; PN.tab = 'bank'; drawPanel(); setTimeout(() => pBank(b.dataset.qfix), 0); });
  document.addEventListener('click', async e => { const b = e.target.closest('[data-rep]'); if (!b) return; try { await api('adminReportDone', { qid: b.dataset.rep }, 'staff'); b.closest('.sess').remove(); } catch (err) { toast(errMsg(err)); } });

  async function pMocks() {
    waitBody();
    try { await staffHome(); } catch (err) { body().innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; return; }
    const mocks = PN.home.mocks, e = PN.edit ? mocks.find(m => m.id === PN.edit) : null;
    const hm = ms => new Intl.DateTimeFormat('en-GB', { timeZone: LAGOS, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ms));
    body().innerHTML = `<div class="grid2" style="align-items:start">
      <form class="card" id="mkForm"><h3 class="h3">${e ? 'Edit mock' : 'New mock'}</h3>
        <label class="f" for="mkT">Title</label><input id="mkT" value="${esc(e ? e.title : 'PSA Mock ' + (mocks.length + 1))}">
        <label class="f" for="mkD">Date</label><input id="mkD" type="date" value="${e ? lagosYmd(e.opens) : ''}">
        <div class="grid3" style="gap:0 12px"><div><label class="f" for="mkO">Opens</label><input id="mkO" type="time" value="${e ? hm(e.opens) : '15:00'}"></div><div><label class="f" for="mkC">Closes</label><input id="mkC" type="time" value="${e ? hm(e.closes) : '21:00'}"></div><div><label class="f" for="mkR">Results</label><input id="mkR" type="time" value="${e ? hm(e.resultsAt) : '23:00'}"></div></div>
        <div class="grid3" style="gap:0 12px"><div><label class="f" for="mkP">Questions per subject</label><input id="mkP" type="number" min="1" max="100" value="${e ? e.perSubject : 15}"></div><div><label class="f" for="mkM">Minutes</label><input id="mkM" type="number" min="5" max="300" value="${e ? e.minutes : 30}"></div><div><label class="f" for="mkA">Who can sit</label><select id="mkA"><option value="PREMIUM">Premium only</option><option value="ALL" ${e && e.audience === 'ALL' ? 'selected' : ''}>Premium + App</option></select></div></div>
        <label class="f" for="mkRD">Results date</label><input id="mkRD" type="date" value="${e && lagosYmd(e.resultsAt) !== lagosYmd(e.opens) ? lagosYmd(e.resultsAt) : ''}"><p class="note">Leave empty for results on the same day as the mock. Pick a later day to release results the next day or after.</p>
        <label class="f" for="mkDl">Tutor deadline (11pm on this day)</label><input id="mkDl" type="date" value="${e && e.deadline ? lagosYmd(e.deadline) : ''}"><p class="note">Leave empty for the Friday before the mock.</p>
        <div class="err" id="mkErr2"></div><div class="row"><button class="btn-or" type="submit">${e ? 'Save changes' : 'Create mock'}</button>${e ? '<button class="btn-line" type="button" id="mkCancel">Cancel</button>' : ''}</div>
      </form>
      <div class="card"><h3 class="h3">Mocks</h3>${mocks.map(m => `<div class="sess"><div><b>${esc(m.title)}</b> · ${esc(fmtD(m.opens))}<small>${esc(fmtHM(m.opens))}–${esc(fmtHM(m.closes))} · ${m.perSubject}/subject · ${m.minutes} min · ${m.audience === 'ALL' ? 'Premium + App' : 'Premium'}<br>${SUBJECTS.map(s => s.slice(0, 3) + ' ' + (m.counts[s] || 0)).join(' · ')}</small></div><span><button class="btn-line sm" type="button" data-mke="${esc(m.id)}">Edit</button><button class="btn-line sm" type="button" data-mkr="${esc(m.id)}">Results</button></span></div>`).join('') || '<p class="note">No mocks yet.</p>'}<div id="mkRes"></div></div></div>`;
    if ($('mkCancel')) $('mkCancel').onclick = () => { PN.edit = null; pMocks(); };
    $('mkForm').onsubmit = async ev => {
      ev.preventDefault();
      const m = { id: e ? e.id : '', title: $('mkT').value, date: $('mkD').value, opens: $('mkO').value, closes: $('mkC').value, results: $('mkR').value, resultsDate: $('mkRD').value, perSubject: $('mkP').value, minutes: $('mkM').value, audience: $('mkA').value, deadline: $('mkDl').value };
      $('mkErr2').textContent = 'Saving…';
      try { const r = await api('adminSaveMock', { mock: m }, 'staff'); if (!r.ok) { $('mkErr2').textContent = r.msg; return; } toast('✅ Mock saved'); PN.edit = null; pMocks(); } catch (err) { $('mkErr2').textContent = errMsg(err); }
    };
  }
  document.addEventListener('click', async e => {
    const ed = e.target.closest('[data-mke]'), rs = e.target.closest('[data-mkr]');
    if (ed) { PN.edit = ed.dataset.mke; pMocks(); }
    if (rs) {
      const out = $('mkRes'); out.innerHTML = '<p class="note">Loading…</p>';
      try { const d = await api('adminMockResults', { mockId: rs.dataset.mkr }, 'staff'); out.innerHTML = d.ok ? `<h4>${esc(d.title)}: ${d.rows.length} sat</h4><div class="lb">${d.rows.map((r, i) => `<div class="r"><b>${i + 1}</b><span>${esc(r.name)}<small> ${esc(r.id)}</small></span><span class="s">${r.total}</span></div>`).join('') || '<p class="note">Nobody yet.</p>'}</div>` : `<p class="err">${esc(d.msg)}</p>`; } catch (err) { out.innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; }
    }
  });

  async function pLearn() {
    waitBody();
    let tt, bk; try { [tt, bk] = await Promise.all([api('adminTimetable', {}, 'staff'), api('adminBookList', {}, 'staff')]); } catch (err) { body().innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; return; }
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    const slots = (PN.home && PN.home.slots) || ['7pm – 9pm', '9pm – 11pm'];
    setTimeout(drawWingsAdmin, 0);
    body().innerHTML = `<div class="grid2" style="align-items:start">
      <div class="card" id="wingsAdmin"><h3 class="h3">Wounds to Wings</h3><p class="note">Loading…</p></div>
      <form class="card" id="ttForm"><h3 class="h3">Weekly class timetable</h3><p class="note">Fill in the whole week once and tap Save. It repeats every week by itself, and students see today's classes on their dashboard each day. To change it, edit any box and save again.</p>
        ${days.slice(0, 6).concat(['Sunday']).map(d => `<div class="ttday"><b>${d}</b>${slots.map(sl => { const r = tt.rows.find(x => x.day === d && x.slot === sl) || {}; return `<div class="ttcell" data-d="${d}" data-s="${esc(sl)}"><span class="ttslot">${esc(sl)}</span><select data-k="subject"><option value="">— no class —</option>${SUBJECTS.map(x => `<option ${r.subject === x ? 'selected' : ''}>${x}</option>`).join('')}</select><input data-k="tutor" placeholder="Tutor (optional)" value="${esc(r.tutor || '')}"><input data-k="topic" placeholder="Topic (optional)" value="${esc(r.topic || '')}"></div>`; }).join('')}</div>`).join('')}
        <button class="btn-or" type="submit" style="margin-top:12px">Save whole timetable</button>
      </form>
      <div class="card"><h3 class="h3">Detailed summary notes</h3><p>Pick the notes file (.csv) Claude sends. Notes go live in Learn → Detailed summary notes straight away. Uploading a corrected file replaces those notes.</p><input type="file" id="notesIn" accept=".csv,text/csv"><div id="notesOut" style="margin-top:12px"></div><div id="noteFreeBox" style="margin-top:14px"></div><p class="note">Columns: NID, Subject, Topic, Title, Body (Free is optional). To give a note away free, type YES in its Free column in the Notes tab of the Sheet.</p></div>
      <div class="card"><h3 class="h3">Books and Perpetual Materials</h3><p>Books now have their own tab: add books, upload the PDFs, set prices and put them on sale.</p><button type="button" class="btn-nv sm" data-goto="books">Open Books</button></div>
      </div></div>`;
    $('ttForm').onsubmit = async ev => {
      ev.preventDefault();
      const rows = [...$('ttForm').querySelectorAll('.ttcell')].map(c => ({ day: c.dataset.d, slot: c.dataset.s, subject: c.querySelector('[data-k=subject]').value, tutor: c.querySelector('[data-k=tutor]').value, topic: c.querySelector('[data-k=topic]').value })).filter(r => r.subject);
      try { const r = await api('adminTimetableSave', { rows }, 'staff'); if (!r.ok) { toast(r.msg); return; } toast('✅ Timetable saved: ' + r.saved + ' class' + (r.saved === 1 ? '' : 'es')); loadPub(); pLearn(); } catch (err) { toast(errMsg(err)); }
    };
    $('notesIn').onchange = async () => {
      const f = $('notesIn').files[0]; if (!f) return;
      const out = $('notesOut'), rows = parseCsv(await f.text());
      if (rows.length < 2) { out.innerHTML = '<p class="err">That file looks empty.</p>'; return; }
      const head = rows[0].map(h => h.trim()), list = rows.slice(1).filter(r => r.some(c => c.trim())).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] || ''])));
      if (head.indexOf('NID') < 0) { out.innerHTML = '<p class="err">This is not a notes file (no NID column). Question files go in the Question bank tab.</p>'; $('notesIn').value = ''; return; }
      out.innerHTML = `<p><b>${list.length}</b> notes found. Uploading…</p>`;
      let a = 0, u = 0, sk = 0;
      for (let i = 0; i < list.length; i += 15) {
        try { const r = await api('adminNotesUpload', { rows: list.slice(i, i + 15) }, 'staff'); if (!r.ok) { out.innerHTML = `<p class="err">${esc(r.msg)}</p>`; return; } a += r.added; u += r.updated; sk += r.skipped; }
        catch (err) { out.innerHTML = `<p class="err">${esc(errMsg(err))} Upload the same file again; it's safe.</p>`; $('notesIn').value = ''; return; }
      }
      out.innerHTML = `<p><b>✅ Done.</b> ${a} added${u ? `, ${u} updated` : ''}${sk ? `, ${sk} skipped (incomplete rows)` : ''}.</p>`; $('notesIn').value = ''; NT.list = null; drawNoteFree();
    };
    drawNoteFree();
  }
  async function drawNoteFree() {
    const box = $('noteFreeBox'); if (!box) return;
    let d; try { d = await api('adminNotesAdmin', {}, 'staff'); } catch (err) { return; }
    if (!d.ok || !$('noteFreeBox')) return;
    if (!d.notes.length) { box.innerHTML = '<p class="note">No notes uploaded yet.</p>'; return; }
    const by = {}; d.notes.forEach(n => (by[n.s] = by[n.s] || []).push(n));
    box.innerHTML = `<details class="nfree"><summary><b>Free notes</b> <span class="note">${d.notes.filter(n => n.free).length} of ${d.notes.length} free · tap to choose</span></summary><p class="note">Ticked notes are free for everyone, even without App Access. Saved as soon as you tick.</p>${Object.keys(by).map(sj => `<p class="nfs">${esc(sj)}</p>${by[sj].map(n => `<label class="chk"><input type="checkbox" data-nfree="${esc(n.id)}" ${n.free ? 'checked' : ''}> ${esc(n.title)}</label>`).join('')}`).join('')}</details>`;
  }
  document.addEventListener('change', async e => {
    const c = e.target.closest('[data-nfree]'); if (!c) return;
    c.disabled = true;
    try { const r = await api('adminNoteFree', { id: c.dataset.nfree, free: c.checked }, 'staff'); if (!r.ok) { toast(r.msg); c.checked = !c.checked; } else { toast(c.checked ? 'Now free for everyone' : 'Now App Access only'); NT.list = null; } } catch (err) { toast(errMsg(err)); c.checked = !c.checked; }
    c.disabled = false;
  });
  document.addEventListener('click', async e => { const b = e.target.closest('[data-ttx]'); if (!b) return; try { const r = await api('adminTimetableRemove', { id: b.dataset.ttx }, 'staff'); if (r.ok) { toast('Removed'); loadPub(); pLearn(); } else toast(r.msg); } catch (err) { toast(errMsg(err)); } });
  const BOOK_MAX_MB = 80;
  document.addEventListener('change', async e => {
    const inp = e.target.closest('[data-up]'); if (!inp) return;
    const form = inp.closest('[data-bkl]'), kind = inp.dataset.up, st = form.querySelector(`[data-st="${kind}"]`), f = inp.files[0];
    if (!f) return;
    // Phones often hide a file's type and name (files from Google Drive or WhatsApp), so look inside the file instead: every PDF starts with %PDF
    let head = '';
    try { head = String.fromCharCode.apply(null, new Uint8Array(await f.slice(0, 1024).arrayBuffer())); } catch (e) { head = ''; }
    if (head.indexOf('%PDF') < 0) { st.innerHTML = `<span class="err">This file is not a PDF${f.name ? ` ("${esc(f.name)}")` : ''}. If it is a Word document, save it as PDF first (File → Save as → PDF), then pick it here.</span>`; inp.value = ''; return; }
    if (f.size > BOOK_MAX_MB * 1024 * 1024) { st.innerHTML = `<span class="err">That PDF is ${(f.size / 1048576).toFixed(0)} MB. The limit is ${BOOK_MAX_MB} MB. Compress it first (e.g. ilovepdf.com → Compress PDF, "recommended" level keeps it sharp).</span>`; inp.value = ''; return; }
    form.querySelectorAll('input,select,button,textarea').forEach(x => x.disabled = true);
    try {
      st.textContent = 'Reading the file…';
      let pages = 0;
      let toc = [];
      if (kind === 'full') { try { const lib = await pdfLib(); const doc = await lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise; pages = doc.numPages; st.textContent = 'Reading the chapters…'; try { toc = await extractToc(doc); } catch (e) { toc = []; } doc.destroy(); } catch (e) { pages = 0; } }
      const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(new Error('Could not read the file.')); r.readAsDataURL(f); });
      const CH = 2400000, n = Math.ceil(b64.length / CH), up = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      let r;
      for (let i = 0; i < n; i++) {
        st.textContent = `Uploading… ${Math.round(i / n * 100)}% of ${(f.size / 1048576).toFixed(1)} MB (don't close the app or lock the phone)`;
        for (let tries = 0; ; tries++) {
          try { r = await api('adminBookChunk', { id: form.dataset.bkl, kind, up, i, n, pages: i === n - 1 ? pages : 0, data: b64.slice(i * CH, (i + 1) * CH) }, 'staff'); break; }
          catch (err) { if (tries >= 4) throw err; st.textContent = `Connection slow, trying again… (${Math.round(i / n * 100)}%)`; await new Promise(z => setTimeout(z, 3000 * (tries + 1))); }
        }
        if (!r.ok) throw new Error(r.msg);
      }
      if (toc.length) { try { await api('adminBookContents', { id: form.dataset.bkl, contents: toc }, 'staff'); } catch (e) { } }
      st.innerHTML = `✅ Uploaded (${(r.size / 1048576).toFixed(1)} MB${r.pages ? ` · ${r.pages} pages, counted automatically` : ''}${toc.length ? ` · ${toc.length} chapters found for "What's inside"` : ''}).`;
      loadPub(); if (PN.tab === 'books') setTimeout(pBooks, 900);
    } catch (err) { st.innerHTML = `<span class="err">${esc(err.message || errMsg(err))} Pick the file again to retry.</span>`; }
    form.querySelectorAll('input,select,button,textarea').forEach(x => x.disabled = false); inp.value = '';
  });
  /** Finds a PDF's chapters: its bookmarks if it has them, otherwise the lines in bigger type (headings). */
  async function extractToc(doc) {
    try {
      const ol = await doc.getOutline();
      if (ol && ol.length >= 2) {
        const out = [];
        for (const it of ol.slice(0, 60)) {
          let p = 0;
          try { const dest = typeof it.dest === 'string' ? await doc.getDestination(it.dest) : it.dest; if (dest && dest[0]) p = (await doc.getPageIndex(dest[0])) + 1; } catch (e) { }
          if (String(it.title || '').trim()) out.push({ t: String(it.title).replace(/\s+/g, ' ').trim(), p });
        }
        if (out.length >= 2) return out;
      }
    } catch (e) { }
    const N = Math.min(doc.numPages, 400), lines = [], hs = [];
    for (let i = 1; i <= N; i++) {
      const pg = await doc.getPage(i), tc = await pg.getTextContent(), byY = {};
      tc.items.forEach(it => { if (!it.str || !it.str.trim()) return; const h = Math.abs(it.transform[3]) || it.height || 0, y = Math.round(it.transform[5] / 2); (byY[y] = byY[y] || { h: 0, s: [] }); byY[y].h = Math.max(byY[y].h, h); byY[y].s.push(it.str); hs.push(h); });
      Object.values(byY).forEach(l => lines.push({ p: i, h: l.h, t: l.s.join(' ').replace(/\s+/g, ' ').trim() }));
      pg.cleanup();
    }
    if (!hs.length) return [];
    hs.sort((a, b) => a - b); const med = hs[Math.floor(hs.length / 2)] || 10;
    let cand = lines.filter(l => l.h >= med * 1.35 && l.t.length >= 4 && l.t.length <= 80 && /[A-Za-z]{3}/.test(l.t) && !(l.p === 1 && N > 3));
    const cnt = {}; cand.forEach(l => { const k = l.t.toLowerCase(); cnt[k] = (cnt[k] || 0) + 1; });
    cand = cand.filter(l => cnt[l.t.toLowerCase()] <= Math.max(2, N * 0.15));
    const chap = cand.filter(l => /^(chapter|unit|topic|section|part|module|lesson)\b|^\d{1,2}(\.\d{1,2})?[.:)]?\s+[A-Z]/i.test(l.t));
    let pick = chap.length >= 3 ? chap : cand;
    if (pick.length > 50) { const lv = [...new Set(pick.map(l => Math.round(l.h)))].sort((a, b) => b - a); let keep = lv[0]; for (const v of lv) { if (pick.filter(l => Math.round(l.h) >= v).length > 50) break; keep = v; } pick = pick.filter(l => Math.round(l.h) >= keep); }
    const seen = new Set(), out = [];
    pick.forEach(l => { const k = l.t.toLowerCase(); if (seen.has(k)) return; seen.add(k); out.push({ t: l.t, p: l.p }); });
    return out.slice(0, 50);
  }
  document.addEventListener('change', async e => {
    const inp = e.target.closest('[data-tocpdf]'); if (!inp) return;
    const form = inp.closest('[data-bkl]'), st = form.querySelector('[data-tocst]'), f = inp.files[0]; if (!f) return;
    st.textContent = 'Reading the chapters…';
    try { const lib = await pdfLib(); const doc = await lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise; const toc = await extractToc(doc); doc.destroy();
      if (!toc.length) { st.innerHTML = '<span class="err">No chapters found in this PDF. Type them in the box instead.</span>'; return; }
      form.querySelector('[data-toctext]').value = toc.map(c => c.t + (c.p ? ' | ' + c.p : '')).join('\n');
      st.textContent = `Found ${toc.length} chapters. Check the list, fix anything, then tap Save contents.`;
    } catch (err) { st.innerHTML = '<span class="err">Could not read that PDF.</span>'; }
    inp.value = '';
  });
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-tocsave]'); if (!b) return;
    const form = b.closest('[data-bkl]'), st = form.querySelector('[data-tocst]');
    const contents = form.querySelector('[data-toctext]').value.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.match(/^(.*?)\s*\|\s*(\d+)\s*$/); return m ? { t: m[1], p: Number(m[2]) } : { t: l, p: 0 }; });
    b.disabled = true; st.textContent = 'Saving…';
    try { const r = await api('adminBookContents', { id: form.dataset.bkl, contents }, 'staff'); st.textContent = r.ok ? `✅ Saved ${r.contents.length} chapters.` : r.msg; if (r.ok) loadPub(); } catch (err) { st.textContent = errMsg(err); }
    b.disabled = false;
  });
  // ---------- Books & Perpetual Materials (staff) ----------
  const BK_SERIES = ['Perpetual Materials', 'PSA Books'];
  let BK_CATS = ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'English'], BK_IMGS = {};
  function bookCover(b, size) {
    if (b.cover) return `<div class="bk5-cv ${size || ''} img"><img src="${esc(b.cover)}" alt="" loading="lazy"></div>`;
    const pm = (b.series || '') === 'Perpetual Materials';
    return `<div class="bk5-cv ${size || ''} ${pm ? 'pm' : 'ps'}" aria-hidden="true"><div class="cv-top"><img src="logo-white.png" alt=""><span class="cv-k">${pm ? 'PERPETUAL MATERIALS' : 'PSA BOOKS'}</span></div><div class="cv-mid">${b.subject ? `<span class="cv-s">${esc(b.subject.toUpperCase())}</span>` : ''}<span class="cv-t">${esc(b.title)}</span></div>${b.no ? `<span class="cv-n">BOOK ${esc(b.no)}</span>` : '<span></span>'}</div>`;
  }
  function bkForm(b) {
    b = b || {};
    const opt = (v, cur) => `<option ${v === cur ? 'selected' : ''}>${esc(v)}</option>`;
    return `<label class="f">Title</label><input name="title" required maxlength="150" value="${esc(b.title || '')}" placeholder="e.g. Motion and Projectiles">
      <div class="bk5-two"><div><label class="f">Series</label><select name="series">${BK_SERIES.map(x => opt(x, b.series || 'Perpetual Materials')).join('')}</select></div>
      <div><label class="f">Category</label><select name="subject">${BK_CATS.concat(b.subject && !BK_CATS.includes(b.subject) ? [b.subject] : []).map(x => opt(x, b.subject || BK_CATS[0])).join('')}</select></div></div>
      <label class="f">Book number</label><input name="no" maxlength="6" value="${esc(b.no || '')}" placeholder="e.g. 1" style="max-width:160px">
      <label class="f">Short description</label><textarea name="desc" rows="3" maxlength="600" placeholder="What the book covers, in one or two sentences">${esc(b.desc || '')}</textarea>
      <label class="f">Cover picture link (optional)</label><input name="cover" maxlength="400" value="${esc(b.cover || '')}" placeholder="Leave empty to use the PSA cover design">
      <label class="f">Status</label><select name="status"><option value="SOON" ${b.status !== 'LIVE' && b.status !== 'HIDDEN' ? 'selected' : ''}>Coming soon (students see it, can't buy)</option><option value="LIVE" ${b.status === 'LIVE' ? 'selected' : ''}>On sale</option><option value="HIDDEN" ${b.status === 'HIDDEN' ? 'selected' : ''}>Hidden (students don't see it)</option></select>`;
  }
  async function pBooks() {
    body().innerHTML = '<div class="card"><p class="note">Loading books…</p></div>';
    let d; try { d = await api('adminBookList', {}, 'staff'); } catch (err) { body().innerHTML = `<div class="card"><p class="err">${esc(errMsg(err))}</p></div>`; return; }
    if (!d.ok) { body().innerHTML = `<div class="card"><p class="err">${esc(d.msg)}</p></div>`; return; }
    if (d.cats && d.cats.length) BK_CATS = d.cats;
    BK_IMGS = d.catImgs || {};
    const owner = PN.role === 'OWNER', books = d.books.slice().sort((a, b) => (a.series === 'Perpetual Materials' ? 0 : 1) - (b.series === 'Perpetual Materials' ? 0 : 1) || String(a.subject).localeCompare(String(b.subject)) || (parseFloat(a.no) || 99) - (parseFloat(b.no) || 99));
    const live = books.filter(b => b.status === 'LIVE').length, sold = books.reduce((a, b) => a + b.sold, 0);
    const stLab = { LIVE: ['On sale', 'ok'], SOON: ['Coming soon', 'soon'], HIDDEN: ['Hidden', 'off'] };
    const steps = b => [[!!b.uploaded || !!b.hasFile, 'PDF uploaded'], [b.price > 0, 'Price set'], [b.status === 'LIVE', 'On sale']];
    body().innerHTML = `<div class="bk5-top card"><div><h3 class="h3">Books and Perpetual Materials</h3><p class="note">Add a book, upload its PDF, ${owner ? 'set your price' : 'ask the owner to set the price'}, then put it on sale. Students buy it in the app (Learn → PSA Books) and read it in the protected reader: no download, PSA watermark on every page.</p></div>
        <div class="bk5-kpi"><div><b>${books.length}</b><small>books</small></div><div><b>${live}</b><small>on sale</small></div><div><b>${sold}</b><small>copies sold</small></div></div>
        <button type="button" class="btn-or" id="bkAddBtn">+ Add a book</button>
        <details class="bk5-cats"><summary>Categories (${BK_CATS.length}): ${BK_CATS.map(esc).join(', ')}</summary><p class="note">These are the shelves students see in Books, in this order. One per line. Add any new one, e.g. <i>Metals and Compounds</i>, then pick it when you add a book.</p><textarea id="bkCats" rows="6">${BK_CATS.map(esc).join('\n')}</textarea><button type="button" class="btn-nv sm" id="bkCatsSave" style="margin-top:8px">Save categories</button>
          <h4 class="bk5-ph">Display pictures</h4><p class="note">The picture students see for each subject. Portrait book covers look best (3 × 4, e.g. 1200 × 1600). No picture? The app uses a plain colour card.</p>
          <div class="bk5-imgs">${BK_CATS.map(c => `<div class="bk5-img" data-cat="${esc(c)}"><span class="bk5-th">${BK_IMGS[c] ? `<img src="${esc(BK_IMGS[c])}" alt="">` : '<i>No picture</i>'}</span><span class="bk5-in"><b>${esc(c)}</b><span class="row"><label class="btn-line sm bk5-pick">${BK_IMGS[c] ? 'Change picture' : 'Add picture'}<input type="file" accept="image/*" data-catimg hidden></label>${BK_IMGS[c] ? '<button type="button" class="btn-line sm" data-catclear>Remove</button>' : ''}<button type="button" class="lnk" data-catlink>or paste a link</button></span><small class="note" data-catst></small></span></div>`).join('')}</div></details>
        <form class="bk5-add hide" id="bkAdd"><h3 class="h3">New book</h3>${bkForm()}<p class="note">After adding it, upload the PDF${owner ? ' and set the price' : ''} below. A new book starts with no price.</p><div class="row"><button type="submit" class="btn-or">Add book</button><button type="button" class="btn-line" id="bkAddX">Cancel</button></div></form></div>
      ${books.map(b => `<form class="card bk5" data-bkl="${esc(b.id)}" data-bke="${esc(b.id)}">
        <div class="bk5-row">${bookCover(b, 'sm')}<div class="bk5-info"><div class="bk5-badges"><span class="bk5-st ${stLab[b.status][1]}">${stLab[b.status][0]}</span>${b.sold ? `<span class="bk5-sold">${b.sold} sold</span>` : ''}</div>
          <b class="bk5-t">${esc(b.title)}</b><small>${esc(b.series)}${b.subject ? ' · ' + esc(b.subject) : ''}${b.no ? ' · Book ' + esc(b.no) : ''}${b.pages ? ' · ' + b.pages + ' pages' : ''}</small>
          <div class="bk5-steps">${steps(b).map(([ok, t]) => `<span class="${ok ? 'ok' : ''}">${ok ? '✓' : '○'} ${t}</span>`).join('')}</div></div></div>
        <div class="bk5-price">${owner ? `<label class="f" for="bp_${esc(b.id)}">Price (₦)</label><div class="bk5-pr"><input id="bp_${esc(b.id)}" data-price inputmode="numeric" value="${b.price || ''}" placeholder="e.g. 2500"><button type="button" class="btn-nv sm" data-setprice="${esc(b.id)}">Save price</button></div>` : `<span class="note">Price: <b>${b.price ? naira(b.price) : 'not set yet'}</b> · only the owner can change prices.</span>`}</div>
        <div class="bk5-files">
          <label class="bkup">Full book (PDF)<input type="file" accept="application/pdf,.pdf" data-up="full"></label><div class="bkst note" data-st="full">${b.uploaded ? '✅ Full book uploaded. Pick a new file to replace it.' : b.hasFile ? 'Linked from Google Drive (old way). Upload the PDF here to protect it.' : 'No PDF yet.'}</div>
          <label class="bkup">Free sample (PDF, optional)<input type="file" accept="application/pdf,.pdf" data-up="sample"></label><div class="bkst note" data-st="sample">${b.sampleUploaded ? '✅ Sample uploaded.' : 'No sample. A short chapter helps students decide.'}</div>
        </div>
        <div class="bk5-quick">${b.status !== 'LIVE' ? `<button type="button" class="btn-or sm" data-bkst="LIVE">Put on sale</button>` : `<button type="button" class="btn-line sm" data-bkst="SOON">Take off sale</button>`}${b.status !== 'HIDDEN' ? '<button type="button" class="btn-line sm" data-bkst="HIDDEN">Hide</button>' : '<button type="button" class="btn-line sm" data-bkst="SOON">Show as coming soon</button>'}</div>
        <details class="bk5-edit bk5-toc"><summary>What's inside (${b.contents && b.contents.length ? b.contents.length + ' chapters' : 'not made yet'})</summary><p class="note">Students see this list before they buy. It is made automatically when you upload the full PDF. You can also pick the PDF here to make it again, or type it: one chapter per line, then | and the page number.</p>
          <label class="btn-line sm bk5-pick">Make it from the PDF<input type="file" accept="application/pdf,.pdf" data-tocpdf hidden></label>
          <textarea rows="7" data-toctext placeholder="Chapter 1: Measurement | 3&#10;Chapter 2: Motion | 17">${esc((b.contents || []).map(c => c.t + (c.p ? ' | ' + c.p : '')).join('\n'))}</textarea>
          <button type="button" class="btn-nv sm" data-tocsave style="margin-top:8px">Save contents</button><div class="note" data-tocst></div></details>
        <details class="bk5-edit"><summary>Edit details</summary>${bkForm(b)}<button type="submit" class="btn-nv" style="margin-top:10px">Save details</button></details>
      </form>`).join('') || '<div class="card"><p class="note">No books yet. Tap “Add a book” to create the first one.</p></div>'}`;
    $('bkCatsSave').onclick = async () => {
      const cats = $('bkCats').value.split('\n').map(x => x.trim()).filter(Boolean);
      try { const r = await api('adminBookCats', { cats }, 'staff'); if (!r.ok) { toast(r.msg); return; } BK_CATS = r.cats; toast('✅ Categories saved'); loadPub(); pBooks(); } catch (err) { toast(errMsg(err)); }
    };
    $('bkAddBtn').onclick = () => { $('bkAdd').classList.remove('hide'); $('bkAddBtn').classList.add('hide'); $('bkAdd').querySelector('input').focus(); };
    $('bkAddX').onclick = () => { $('bkAdd').classList.add('hide'); $('bkAddBtn').classList.remove('hide'); };
    $('bkAdd').onsubmit = async ev => {
      ev.preventDefault(); const f = ev.target, v = Object.fromEntries(new FormData(f).entries());
      if (v.status === 'LIVE') v.status = 'SOON';
      f.querySelector('[type=submit]').disabled = true;
      try { const r = await api('adminBookSave', v, 'staff'); if (!r.ok) { toast(r.msg); f.querySelector('[type=submit]').disabled = false; return; } toast('✅ Book added. Now upload its PDF.'); loadPub(); pBooks(); } catch (err) { toast(errMsg(err)); f.querySelector('[type=submit]').disabled = false; }
    };
  }
  async function bkSave(form, over) {
    const v = Object.fromEntries([...form.querySelectorAll('.bk5-edit [name]')].map(x => [x.name, x.value]));
    Object.assign(v, over || {}, { id: form.dataset.bke });
    try { const r = await api('adminBookSave', v, 'staff'); if (!r.ok) { toast(r.msg); return false; } toast('✅ Saved'); loadPub(); pBooks(); return true; } catch (err) { toast(errMsg(err)); return false; }
  }
  async function catImgSave(row, data) {
    const st = row.querySelector('[data-catst]'); st.textContent = 'Saving…';
    try { const r = await api('adminBookCatImg', Object.assign({ cat: row.dataset.cat }, data), 'staff'); if (!r.ok) { st.textContent = r.msg; return; } BK_IMGS = r.imgs; toast('✅ Picture saved'); loadPub(); pBooks(); } catch (err) { st.textContent = errMsg(err); }
  }
  document.addEventListener('change', async e => {
    const inp = e.target.closest('[data-catimg]'); if (!inp || !inp.files[0]) return;
    const row = inp.closest('[data-cat]');
    try { const img = await shrink(inp.files[0]); catImgSave(row, { img }); } catch (err) { row.querySelector('[data-catst]').textContent = 'That picture could not be read. Try a JPG or PNG.'; }
  });
  document.addEventListener('click', e => {
    const cl = e.target.closest('[data-catclear]'); if (cl) { catImgSave(cl.closest('[data-cat]'), { clear: 1 }); return; }
    const ln = e.target.closest('[data-catlink]'); if (ln) { const u = prompt('Paste the picture link (starting with https://)'); if (u) catImgSave(ln.closest('[data-cat]'), { url: u.trim() }); }
  });
  document.addEventListener('submit', e => { const f = e.target.closest('[data-bke]'); if (!f) return; e.preventDefault(); bkSave(f); });
  document.addEventListener('click', async e => {
    const st = e.target.closest('[data-bkst]');
    if (st) { const f = st.closest('[data-bke]'); st.disabled = true; if (!(await bkSave(f, { status: st.dataset.bkst }))) st.disabled = false; return; }
    const sp = e.target.closest('[data-setprice]');
    if (sp) {
      const inp = sp.parentNode.querySelector('[data-price]'), val = String(inp.value).replace(/[^\d]/g, '');
      if (val === '') { toast('Type a price first.'); inp.focus(); return; }
      sp.disabled = true;
      try { const r = await api('adminBookPrice', { id: sp.dataset.setprice, price: val }, 'staff'); if (!r.ok) toast(r.msg); else { toast(r.price ? '✅ Price saved: ' + naira(r.price) : 'Price cleared. The book is off sale.'); loadPub(); pBooks(); } } catch (err) { toast(errMsg(err)); }
      sp.disabled = false;
    }
  });
  async function loadReports() {
    const box = $('repList'); if (!box) return;
    try {
      const r = await api('adminReports', {}, 'staff');
      if (!$('repList')) return;
      if (!r.ok) { box.innerHTML = `<p class="err">${esc(r.msg)}</p>`; return; }
      if (!r.reports.length) { box.innerHTML = '<p class="note">No reports waiting. When a student taps "⚑ Report this question", it appears here with the most-reported first. 🎉</p>'; return; }
      const when = t => t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
      box.innerHTML = `<p class="note">${r.total} open report${r.total === 1 ? '' : 's'} on ${r.reports.length} question${r.reports.length === 1 ? '' : 's'}. Fix the question, or hide it, then tap <b>Done</b>.</p>` + r.reports.map(g => {
        const q = g.qn;
        const reasons = Object.entries(g.reasons).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<span class="rpill">${esc(k)}${n > 1 ? ' ×' + n : ''}</span>`).join('');
        const qhtml = !q ? `<p class="err">This question is no longer in the bank or any mock (ID ${esc(g.id)}).</p>` : `${q.off ? '<p class="note">🙈 Already hidden from students.</p>' : ''}${q.src === 'mock' ? `<p class="note">From the mock "${esc(q.mock)}". Fix it in the Mocks tab.</p>` : ''}
          ${q.p ? `<details class="psg sm"><summary><b>Passage</b><em class="psg-t">Show</em></summary><div class="psg-b">${esc(q.p)}${q.p.length >= 600 ? '…' : ''}</div></details>` : ''}
          <div class="repq">${esc(q.q)}</div>${q.img ? `<img class="qimg" src="${esc(q.img)}" alt="">` : ''}
          <div class="repo">${['A', 'B', 'C', 'D'].map((k, i) => `<div class="${q.a === k ? 'ans' : ''}"><b>${k}.</b> ${esc(q.o[i])}${q.a === k ? ' ✓' : ''}</div>`).join('')}</div>
          ${q.e ? `<div class="e">${fmtExpl(q.e)}</div>` : ''}`;
        return `<div class="repg" data-rg="${esc(g.id)}"><div class="reph"><span class="rcount">${g.n}</span><div><b>${esc(q ? q.s + (q.t ? ' · ' + q.t : '') : 'Question')}</b><small>ID ${esc(g.id)} · last ${esc(when(g.last))}</small></div></div>
          <div class="rpills">${reasons}</div>${qhtml}
          ${g.notes.filter(x => x.note).length ? `<ul class="rnotes">${g.notes.filter(x => x.note).map(x => `<li>“${esc(x.note)}” <small>— ${esc(x.by)}, ${esc(when(x.time))}</small></li>`).join('')}</ul>` : ''}
          <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px">${q && q.src === 'bank' ? `<button class="btn-or sm" type="button" data-rfix="${esc(g.id)}">✏️ Fix it</button>${q.off ? '' : `<button class="btn-line sm" type="button" data-rhide="${esc(g.id)}">🙈 Hide from students</button>`}` : ''}<button class="btn-line sm" type="button" data-rdone="${esc(g.id)}">✓ Done</button></div></div>`;
      }).join('');
    } catch (err) { if ($('repList')) box.innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; }
  }
  document.addEventListener('click', async e => {
    const fx = e.target.closest('[data-rfix]'), hd = e.target.closest('[data-rhide]'), dn = e.target.closest('[data-rdone]');
    if (!fx && !hd && !dn) return;
    if (fx) { $('qfQ').value = fx.dataset.rfix; $('qfSub').value = ''; $('qfGo').click(); $('qfCard').scrollIntoView({ behavior: 'smooth' }); setTimeout(() => { const d = document.querySelector('#qfOut details'); if (d) d.open = true; }, 1200); return; }
    const b = hd || dn, id = b.dataset.rhide || b.dataset.rdone; b.disabled = true;
    try {
      const r = await api(hd ? 'adminReportHide' : 'adminReportDone', { qid: id }, 'staff');
      if (!r.ok) { toast(r.msg); b.disabled = false; return; }
      toast(hd ? 'Hidden from students and marked done' : 'Marked done');
      const g = b.closest('.repg'); if (g) g.remove();
      if (!document.querySelector('.repg')) loadReports();
    } catch (err) { toast(errMsg(err)); b.disabled = false; }
  });
  function pBank(findQ) {
    body().innerHTML = `<div class="card" id="repCard"><h3 class="h3">Reported questions</h3><div id="repList"><p class="note">Loading reports…</p></div></div>
      <div class="card" id="qfCard"><h3 class="h3">Find and fix a question</h3><p class="note">Search by words in the question, or paste its ID from a student's report. Fix a typo or the answer, or hide a question students shouldn't see.</p>
      <div class="accrow"><select id="qfSub" style="max-width:150px"><option value="">All subjects</option>${SUBJECTS.map(x => `<option>${esc(x)}</option>`).join('')}</select><input id="qfQ" placeholder="Words or question ID" value="${esc(findQ || '')}"><button type="button" class="btn-nv sm" id="qfGo">Find</button></div><div id="qfOut" style="margin-top:12px"></div></div>
      <div class="grid2" style="align-items:start"><div class="card"><h3 class="h3">Upload questions</h3>
      <p>Pick the question file (.csv) Claude sends each week. The questions go live for students immediately.</p>
      <input type="file" id="csvIn" accept=".csv,text/csv"><div id="csvOut" style="margin-top:12px"></div></div>
      ${PN.role === 'OWNER' ? `<div class="card"><h3 class="h3">Hide all old questions</h3><p>This hides <b>every</b> old question in the app, in all subjects. Students will only see the new PSA questions (IDs like PHY1-0001).</p>
      <p class="note">Nothing is deleted. The new question files you upload stay visible, before or after you do this. Any subject with no new questions yet will show "being written" until you upload its file.</p>
      <button type="button" class="btn-line sm" id="rtChk">Step 1: Check how many</button><div id="rtOut" style="margin-top:10px"></div></div>` : ''}
      <div class="card"><h3 class="h3">File format</h3><p class="note">Columns: QID, Subject, Topic, Level, Question, A, B, C, D, Answer, Explanation, Image. Level is 1, 2 or 3. Answer is A, B, C or D. If a QID is already in the bank, that question is updated with the new version, so uploading a corrected file replaces the old questions. Uploading the same file twice is safe.</p><a class="btn btn-line" href="questions-template.csv" download>Download the template</a></div></div>`;
    const qfFind = async () => {
      const out = $('qfOut'); out.innerHTML = '<p class="note">Searching…</p>';
      try {
        const r = await api('adminQFind', { q: $('qfQ').value, subject: $('qfSub').value }, 'staff');
        if (!r.ok) { out.innerHTML = `<p class="err">${esc(r.msg)}</p>`; return; }
        if (!r.questions.length) { out.innerHTML = '<p class="note">No question matches.</p>'; return; }
        out.innerHTML = (r.questions.length >= 30 ? '<p class="note">Showing the first 30. Type more words to narrow it down.</p>' : '') + r.questions.map(q => `<details class="qfi ${q.off ? 'off' : ''}"><summary><b>${esc(q.s)}</b> · ${esc(q.t)}${q.off ? ' · <span class="err">hidden</span>' : ''}<small>${esc(q.q).slice(0, 140)}</small></summary>
          <form class="qfe" data-qid="${esc(q.id)}"><p class="note">ID ${esc(q.id)}${q.img ? ' · has a picture (change pictures by uploading the file again)' : ''}</p>
          <label class="f">Question</label><textarea name="q" rows="3">${esc(q.q)}</textarea>
          ${['A', 'B', 'C', 'D'].map((k, i) => `<div class="optin"><label class="rad"><input type="radio" name="a" value="${k}" ${q.a === k ? 'checked' : ''}><span>${k}</span></label><input name="o${i}" value="${esc(q.o[i])}"></div>`).join('')}
          <label class="f">Explanation</label><textarea name="e" rows="2">${esc(q.e)}</textarea>
          <div class="row" style="gap:8px;margin-top:10px"><button class="btn-or sm" type="submit">Save</button><button class="btn-line sm" type="button" data-qoff="${q.off ? 0 : 1}">${q.off ? 'Show to students again' : 'Hide from students'}</button></div></form></details>`).join('');
      } catch (err) { out.innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; }
    };
    $('qfGo').onclick = qfFind; $('qfQ').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); qfFind(); } };
    if (findQ) qfFind();
    $('qfOut').onsubmit = async e => {
      const f = e.target.closest('.qfe'); if (!f) return; e.preventDefault();
      const v = n => f.querySelector(`[name="${n}"]`).value, a = (f.querySelector('input[name="a"]:checked') || {}).value;
      try { const r = await api('adminQSave', { id: f.dataset.qid, q: v('q'), o: [v('o0'), v('o1'), v('o2'), v('o3')], a, e: v('e') }, 'staff'); toast(r.ok ? '✅ Question saved' : r.msg); } catch (err) { toast(errMsg(err)); }
    };
    $('qfOut').onclick = async e => {
      const b = e.target.closest('[data-qoff]'); if (!b) return; const f = b.closest('.qfe'), off = b.dataset.qoff === '1';
      try { const r = await api('adminQSave', { id: f.dataset.qid, off }, 'staff'); if (!r.ok) { toast(r.msg); return; } toast(off ? 'Hidden from students' : 'Visible to students again'); qfFind(); } catch (err) { toast(errMsg(err)); }
    };
    loadReports();
    if ($('rtChk')) {
      const rtOut = $('rtOut');
      $('rtChk').onclick = async () => {
        rtOut.innerHTML = '<p class="note">Checking…</p>';
        try {
          const r = await api('adminRetireBank', { check: 1 }, 'staff');
          if (!r.ok) { rtOut.innerHTML = `<p class="err">${esc(r.msg)}</p>`; return; }
          if (!r.old) { rtOut.innerHTML = `<p>✅ All clean. No old questions are showing. ${r.keep} new PSA question${r.keep === 1 ? ' is' : 's are'} live.</p>`; return; }
          rtOut.innerHTML = `<p><b>${r.old}</b> old questions are still showing to students. <b>${r.keep}</b> new PSA question${r.keep === 1 ? '' : 's'} will stay.</p><button type="button" class="btn-or sm" id="rtGo">Step 2: Hide all ${r.old} old questions</button>`;
          $('rtGo').onclick = async () => {
            const b = $('rtGo');
            if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Step 3: Tap again to confirm'; return; }
            b.disabled = true; b.textContent = 'Hiding…';
            try {
              const x = await api('adminRetireBank', {}, 'staff');
              rtOut.innerHTML = x.ok ? `<p>✅ Done. ${x.retired} old questions are now hidden. Students see only the ${x.keep} new PSA question${x.keep === 1 ? '' : 's'}.</p>` : `<p class="err">${esc(x.msg)}</p>`;
              if (x.ok) loadPub();
            } catch (err) { rtOut.innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; }
          };
        } catch (err) { rtOut.innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; }
      };
    }
    $('csvIn').onchange = async () => {
      const f = $('csvIn').files[0]; if (!f) return;
      const out = $('csvOut');
      const rows = parseCsv(await f.text());
      if (rows.length < 2) { out.innerHTML = '<p class="err">That file looks empty.</p>'; return; }
      const head = rows[0].map(h => h.trim()), list = rows.slice(1).filter(r => r.some(c => c.trim())).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] || ''])));
      out.innerHTML = `<p><b>${list.length}</b> questions found. Uploading…</p><div class="bar"><div class="t"><i id="csvBar" style="width:0%"></i></div></div><p id="csvMsg" class="note"></p>`;
      let added = 0, skipped = 0, updated = 0, same = 0;
      for (let i = 0; i < list.length; i += 150) {
        try { const r = await api('adminUpload', { rows: list.slice(i, i + 150) }, 'staff'); if (!r.ok) { $('csvMsg').textContent = r.msg; return; } added += r.added; skipped += r.skipped; updated += r.updated || 0; same += r.same || 0; }
        catch (err) { $('csvMsg').textContent = errMsg(err) + ' Upload the same file again; questions already done are not repeated.'; $('csvIn').value = ''; return; }
        $('csvBar').style.width = Math.round(Math.min(list.length, i + 150) / list.length * 100) + '%';
      }
      $('csvMsg').innerHTML = `<b>✅ Done.</b> ${added} added${updated ? `, ${updated} updated` : ''}${same ? `, ${same} already up to date` : ''}${skipped ? `, ${skipped} skipped (incomplete rows)` : ''}.`;
      $('csvIn').value = '';
      loadPub();
    };
  }
  // ---------- mock questions from a CSV ----------
  const MQ_COLS = ['Subject', 'Topic', 'Question', 'A', 'B', 'C', 'D', 'Answer', 'Explanation', 'Image'];
  /** Matches a topic name to the UTME syllabus spelling (ignoring case, '&'/'and' and punctuation). */
  function sylTopic(subj, t) {
    const n = x => String(x).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
    const list = window.SYLLABUS[subj] || [], k = n(t);
    return k ? (list.find(x => n(x) === k) || list.find(x => n(x).startsWith(k) || k.startsWith(n(x))) || '') : '';
  }
  function mqUploadCard(d) {
    const admin = S.staff.role !== 'TUTOR';
    return `<details class="card mqup"><summary><b>📄 Upload many questions from a CSV file</b><small>For a tutor's paper turned into a CSV (by any Claude chat or in Excel).</small></summary>
      <p class="note">Columns: <b>${MQ_COLS.join(', ')}</b>. Answer is one letter, A to D. Topic should be a UTME syllabus topic (it powers each student's topic breakdown). Explanation and Image can be empty.${admin ? ' Subject can be left empty: everything then goes into the subject chosen above (' + esc(d.subject) + ').' : ' Every question goes into ' + esc(d.subject) + '.'}</p>
      <p><a href="#" id="mqTpl">Download a blank template</a></p>
      <input type="file" id="mqCsv" accept=".csv,text/csv">
      <div id="mqPrev"></div></details>`;
  }
  function mqRowsFromCsv(text) {
    const t = parseCsv(text).filter(r => r.some(c => String(c).trim()));
    if (t.length < 2) return { rows: [], err: 'The file has no questions.' };
    const norm = h => String(h).trim().toLowerCase().replace(/^option\s*/, '').replace(/[^a-z]/g, '');
    const head = t[0].map(norm), idx = {};
    MQ_COLS.forEach(c => { idx[c] = head.indexOf(norm(c)); });
    if (idx.Question < 0 || idx.Answer < 0 || ['A', 'B', 'C', 'D'].some(k => idx[k] < 0)) return { rows: [], err: 'The first row must have the column names: ' + MQ_COLS.join(', ') + '.' };
    const rows = t.slice(1).map((r, i) => { const o = { _n: i + 1 }; MQ_COLS.forEach(c => { o[c] = idx[c] >= 0 ? String(r[idx[c]] || '').trim() : ''; }); return o; });
    return { rows };
  }
  function mqProblems(rows, subject) {
    const admin = S.staff.role !== 'TUTOR', out = [];
    rows.forEach(r => {
      const subj = admin && SUBJECTS.includes(r.Subject) ? r.Subject : subject;
      const why = !r.Question && !r.Image ? 'no question' : ['A', 'B', 'C', 'D'].some(k => !r[k]) ? 'an option is empty' : !/^[ABCD]$/i.test(r.Answer.replace(/[^A-Da-d]/g, '').slice(0, 1)) ? 'no answer (A–D)' : '';
      r._subj = subj; if (why) out.push({ n: r._n, why });
      if (!why) { const m = sylTopic(subj, r.Topic); r._topic = m || r.Topic; r._topicOk = !!m; }
    });
    return out;
  }
  document.addEventListener('click', e => {
    if (!e.target.closest('#mqTpl')) return;
    e.preventDefault();
    const t0 = (window.SYLLABUS[MQ.subject] || [''])[0];
    const sample = [MQ_COLS, [MQ.subject, t0, 'First question here', 'Option A', 'Option B', 'Option C', 'Option D', 'B', 'Short reason the answer is B.', ''], [MQ.subject, t0, 'Second question here', 'Option A', 'Option B', 'Option C', 'Option D', 'D', '', '']];
    const csv = sample.map(r => r.map(c => /[",\n]/.test(c) ? '"' + String(c).replace(/"/g, '""') + '"' : c).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv' })); a.download = 'PSA-mock-questions-template.csv'; document.body.appendChild(a); a.click(); a.remove();
  });
  document.addEventListener('change', async e => {
    if (e.target.id !== 'mqCsv' || !e.target.files[0]) return;
    const box = $('mqPrev'), f = e.target.files[0];
    const { rows, err } = mqRowsFromCsv(await f.text());
    if (err) { box.innerHTML = `<p class="err">${esc(err)}</p>`; return; }
    const probs = mqProblems(rows, MQ.subject), okRows = rows.filter(r => !probs.some(p => p.n === r._n)), noTopic = okRows.filter(r => !r._topicOk);
    const per = {}; okRows.forEach(r => { per[r._subj] = (per[r._subj] || 0) + 1; });
    const need = MQ.mock.perSubject;
    box.innerHTML = `<div class="mqsum"><p><b>${okRows.length} question${okRows.length === 1 ? '' : 's'} ready</b>${probs.length ? ` · <span class="err">${probs.length} with problems (they will be skipped)</span>` : ''}</p>
      <p>${Object.entries(per).map(([k, v]) => `${esc(k)}: <b>${v}</b>${v < need ? ` <span class="err">(this mock needs ${need})</span>` : ''}`).join('<br>')}</p>
      ${noTopic.length ? `<p class="note">⚠️ ${noTopic.length} question${noTopic.length === 1 ? ' has' : 's have'} no matching syllabus topic (row${noTopic.length === 1 ? '' : 's'} ${noTopic.slice(0, 10).map(r => r._n).join(', ')}${noTopic.length > 10 ? '…' : ''}). They will still upload; in the breakdown they show under their own topic name or "Other questions". You can fix the topic later with Edit.</p>` : ''}
      ${probs.length ? `<ul class="err">${probs.slice(0, 12).map(p => `<li>Row ${p.n}: ${esc(p.why)}</li>`).join('')}${probs.length > 12 ? `<li>…and ${probs.length - 12} more</li>` : ''}</ul>` : ''}
      <div class="mqlook">${okRows.slice(0, 3).map((r, i) => `<div class="qi"><div><b>${i + 1}.</b> ${esc(r.Question).slice(0, 200)}${r.Image ? ' 🖼️' : ''}<small>A. ${esc(r.A)} · B. ${esc(r.B)} · C. ${esc(r.C)} · D. ${esc(r.D)} · <b>Answer ${esc(r.Answer.toUpperCase().slice(0, 1))}</b></small></div></div>`).join('')}${okRows.length > 3 ? `<p class="note">…and ${okRows.length - 3} more.</p>` : ''}</div>
      <label class="chk"><input type="checkbox" id="mqRep"> Replace the questions already in this mock for ${Object.keys(per).map(esc).join(', ') || 'these subjects'}</label>
      ${okRows.length ? '<button class="btn-or" type="button" id="mqGo" style="width:100%;margin-top:8px">Upload ' + okRows.length + ' questions</button>' : ''}<div id="mqOut"></div></div>`;
    if (!$('mqGo')) return;
    $('mqGo').onclick = async () => {
      const rep = $('mqRep').checked, go = $('mqGo'); go.disabled = true;
      const send = okRows.map(r => Object.assign({}, r, { Subject: r._subj, Topic: r._topic || '' }));
      let added = 0, removed = 0;
      try {
        for (let i = 0; i < send.length; i += 25) {
          go.textContent = `Uploading… ${Math.min(send.length, i + 25)}/${send.length}`;
          const x = await api('uploadMockQs', { mockId: PN.mock, subject: MQ.subject, rows: send.slice(i, i + 25), replace: rep && i === 0 }, 'staff');
          if (!x.ok) { $('mqOut').innerHTML = `<p class="err">${esc(x.msg)}</p>`; go.disabled = false; go.textContent = 'Try again'; return; }
          added += x.added; removed += x.removed;
        }
        toast(`✅ ${added} questions added${removed ? ', ' + removed + ' old ones replaced' : ''}`, 4500);
        PN.edit = null; loadMockQ();
      } catch (err) { $('mqOut').innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; go.disabled = false; go.textContent = 'Try again'; }
    };
  });
  function parseCsv(t) {
    const rows = []; let row = [], cell = '', q = false;
    t = t.replace(/^\uFEFF/, '');
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  async function drawAutoNews(msg) {
    const box = $('autoNews'); if (!box) return;
    let d; try { d = await api('adminNewsList', {}, 'staff'); } catch (err) { box.innerHTML = `<h3 class="h3">Automatic JAMB news</h3><p class="err">${esc(errMsg(err))}</p>`; return; }
    if (!d.ok) { box.innerHTML = `<h3 class="h3">Automatic JAMB news</h3><p class="err">${esc(d.msg)}</p>`; return; }
    box.innerHTML = `<h3 class="h3">Automatic JAMB news</h3><p class="note">Every 3 hours the app collects JAMB stories from trusted Nigerian news sites. Tap Hide on any story you don't want students to see.${d.checked ? ' Last checked ' + esc(fmtT(d.checked)) + '.' : ''}</p>${d.error ? `<p class="err">Last check failed: ${esc(d.error)}</p>` : ''}${msg ? `<p class="okmsg">${esc(msg)}</p>` : ''}
      <button class="btn-nv sm" type="button" id="newsNow">Check for news now</button>
      <div style="margin-top:10px">${d.news.map(n => `<div class="sess ${n.hidden ? 'hid' : ''}"><div><b>${esc(n.title)}</b><small>${esc(n.source)} · ${esc(fmtD(n.time))}${n.hidden ? ' · HIDDEN' : ''}</small></div><span>${/^https:/.test(n.link) ? `<a class="btn btn-line sm" href="${esc(n.link)}" target="_blank" rel="noopener">Read</a>` : ''}<button class="btn-line sm" type="button" data-nh="${esc(n.key)}" data-hide="${n.hidden ? '' : '1'}">${n.hidden ? 'Show' : 'Hide'}</button></span></div>`).join('') || '<p class="note">No automatic stories yet.</p>'}</div>`;
  }
  document.addEventListener('click', async e => {
    if (e.target.closest('#newsNow')) {
      const b = e.target.closest('#newsNow'); b.textContent = 'Checking…'; b.disabled = true;
      try { const r = await api('adminNewsRefresh', {}, 'staff'); loadPub(); drawAutoNews(r.error ? '' : `✅ Checked. ${r.added || 0} new stor${r.added === 1 ? 'y' : 'ies'} added.`); } catch (err) { toast(errMsg(err)); b.textContent = 'Check for news now'; b.disabled = false; }
      return;
    }
    const h = e.target.closest('[data-nh]'); if (!h) return;
    try { const r = await api('adminNewsHide', { key: h.dataset.nh, hide: !!h.dataset.hide }, 'staff'); if (!r.ok) { toast(r.msg); return; } toast(h.dataset.hide ? 'Hidden from students' : 'Showing to students'); loadPub(); drawAutoNews(); } catch (err) { toast(errMsg(err)); }
  });
  async function drawBannerList() {
    const box = $('bannerList'); if (!box) return;
    try { const d = await api('adminBanners', {}, 'staff'); if (!d.ok) return; box.innerHTML = d.banners.length ? '<p class="note"><b>Showing now</b></p>' + d.banners.map(b => `<div class="sess"><div><b>${esc(b.title)}</b><small>${b.until ? 'Until ' + esc(fmtD(b.until)) : 'No end date'}${b.link ? ' · ' + esc(b.link) : ''}</small></div><button class="btn-line sm" type="button" data-bend="${esc(b.id)}">Remove</button></div>`).join('') : ''; } catch (err) { }
  }
  document.addEventListener('click', async e => { const b = e.target.closest('[data-bend]'); if (!b) return; try { const r = await api('adminBannerEnd', { id: b.dataset.bend }, 'staff'); if (r.ok) { toast('Banner removed'); loadPub(); drawBannerList(); } else toast(r.msg); } catch (err) { toast(errMsg(err)); } });
  function pPosts() {
    setTimeout(drawAutoNews, 0); setTimeout(drawBannerList, 0); setTimeout(drawVidMine, 0); setTimeout(drawPushAdmin, 0);
    const today = lagosYmd();
    body().innerHTML = `<div class="grid2" style="align-items:start">
      <div class="card" id="pushAdmin" style="grid-column:1/-1"><h3 class="h3">Phone notifications</h3><p class="note">Loading…</p></div>
      <div class="card" id="vidAdd"><h3 class="h3">Add a video</h3>
        <div class="seg" id="vaMode" role="tablist"><button type="button" class="on" data-va="up">📤 Upload a video</button><button type="button" data-va="yt">▶ YouTube link</button></div>
        <form id="vaUp" style="margin-top:10px"><p class="note">The video goes into the app itself. Students watch it inside PSA and comment under it. Up to 1.5 GB.</p><div class="vtip"><b>Save your Drive space:</b> use this for short videos. For full classes, put them on YouTube as <b>Unlisted</b> and use the YouTube link tab. YouTube space is free and unlimited, and students still watch inside PSA. Shrinking a video to 720p or 480p before uploading (CapCut, or any video compressor app) also cuts it to about a third.</div>
          <label class="f" for="vaTitle">Title</label><input id="vaTitle" maxlength="150" required placeholder="e.g. Projectile motion: class 3">
          <label class="f" for="vaAud">Who sees it</label><select id="vaAud"><option value="GENERAL">Everyone (new-video banner shows)</option><option value="PREMIUM">Premium Class students only</option></select>
          <label class="f" for="vaFile">Video file</label><input id="vaFile" type="file" accept="video/*" required>
          <div class="bkst note" id="vaSt"></div><div class="vabar hide" id="vaBar"><i></i></div>
          <button class="btn-or" type="submit" id="vaGo" style="margin-top:8px">Upload video</button></form>
        <form class="hide" data-post="video" id="vaYt" style="margin-top:10px"><p class="note"><b>How:</b> in the YouTube app, upload the video and set <b>Visibility</b> to <b>Unlisted</b> (it won't show in YouTube search). Tap Share, copy the link, and paste it here. It plays inside PSA, and comments work the same.</p><label class="f">Title</label><input name="title" required><label class="f">YouTube link</label><input name="url" placeholder="https://youtu.be/…" required><label class="f">Who sees it</label><select name="audience"><option value="GENERAL">Everyone (new-video banner shows)</option><option value="PREMIUM">Premium Class students only</option></select><button class="btn-or" type="submit">Post video</button></form>
      </div>
      <div class="card" id="vidMine"><h3 class="h3">Your videos</h3><p class="note">Loading…</p></div>
      <form class="card" data-post="banner"><h3 class="h3">Add a dashboard banner</h3><p class="note">Shows on every student's dashboard (the sliding cards) until the end date. Good for offers, mock reminders and greetings.</p><label class="f">Title</label><input name="title" maxlength="80" required placeholder="e.g. PSA Mock 2 is this Sunday"><label class="f">Text (optional)</label><input name="text" maxlength="200" placeholder="e.g. Opens 3pm. Results at 11pm."><label class="f">Button link (optional)</label><input name="link" placeholder="#mock or https://…"><label class="f">Show until</label><input name="until" type="date"><label class="f">Colour</label><select name="color"><option value="or">Orange</option><option value="nv">Navy</option><option value="gr">Green</option><option value="pu">Purple</option><option value="rd">Red</option></select><button class="btn-or" type="submit">Add banner</button><div id="bannerList" style="margin-top:12px"></div></form>
      <div class="card" id="autoNews"><h3 class="h3">Automatic JAMB news</h3><p class="note">Loading…</p></div>
      <form class="card" data-post="news"><h3 class="h3">Post JAMB news</h3><label class="f">Headline</label><input name="title" required><label class="f">Details</label><textarea name="body" rows="4"></textarea><button class="btn-or" type="submit">Post news</button></form>
      <form class="card" data-post="message"><h3 class="h3">Morning message or greeting</h3><p class="note">Replaces the automatic message for that day.</p><label class="f">Date</label><input name="date" type="date" value="${today}"><label class="f">Type</label><select name="type"><option value="MORNING">Morning message</option><option value="GREETING">Special greeting (holiday, Sallah, a student's win)</option></select><label class="f">Message</label><textarea name="text" rows="3" required></textarea><button class="btn-or" type="submit">Save message</button></form>
      <div class="card"><h3 class="h3">PSA books</h3><p>Books and Perpetual Materials are managed in the Books tab: add, upload, price and put on sale.</p><button type="button" class="btn-nv sm" data-goto="books">Open Books</button></div>
      <div class="card" id="cmAdmin" style="grid-column:1/-1"><h3 class="h3">💬 Video comments</h3><p class="note">Loading…</p></div>
    </div>`;
    setTimeout(drawCmAdmin, 0);
  }
  async function drawVidMine() {
    const box = $('vidMine'); if (!box) return;
    try {
      const d = await api('adminVideoList', {}, 'staff'); if (!$('vidMine')) return;
      if (!d.ok) { box.innerHTML = `<h3 class="h3">Your videos</h3><p class="err">${esc(d.msg)}</p>`; return; }
      const mb = n => n ? (n / 1048576 >= 1024 ? (n / 1073741824).toFixed(1) + ' GB' : Math.round(n / 1048576) + ' MB') : '';
      const sp = d.space && d.space.limit > 0 ? d.space : null, pc = sp ? Math.min(100, Math.round(sp.used / sp.limit * 100)) : 0, gb = n => (n / 1073741824).toFixed(1) + ' GB';
      const inApp = d.videos.reduce((a, v) => a + (v.size || 0), 0);
      const spHtml = sp ? `<div class="dspace ${pc >= 90 ? 'bad' : pc >= 75 ? 'warn' : ''}"><div class="dsp-t"><b>Google Drive space</b><span>${gb(sp.used)} of ${gb(sp.limit)} used</span></div><div class="dsp-bar"><i style="width:${pc}%"></i></div><small>${inApp ? 'Uploaded videos use ' + mb(inApp) + '. ' : ''}${pc >= 90 ? 'Almost full: remove old uploaded videos, or use YouTube Unlisted for new ones. When it is full, uploads and backups stop.' : pc >= 75 ? 'Getting full. Use YouTube Unlisted for long classes.' : 'This space is shared with the PSA Gmail, backups and books.'}</small></div>` : '';
      box.innerHTML = `<h3 class="h3">Your videos (${d.videos.length})</h3>${spHtml}${d.videos.length ? d.videos.map(v => `<div class="sess"><div><b>${esc(v.title)}</b><small>${v.drive ? '📤 In the app' : '▶ YouTube'} · ${v.audience === 'PREMIUM' ? 'Premium only' : 'Everyone'}${v.time ? ' · ' + esc(fmtD(v.time)) : ''}${v.size ? ' · ' + mb(v.size) : ''}</small></div><button type="button" class="btn-line sm" data-vdel="${esc(v.id)}" data-vt="${esc(v.title)}">Remove</button></div>`).join('') : '<p class="note">No videos yet.</p>'}`;
    } catch (err) { if ($('vidMine')) box.innerHTML = `<h3 class="h3">Your videos</h3><p class="err">${esc(errMsg(err))}</p>`; }
  }
  document.addEventListener('click', e => {
    const m = e.target.closest('[data-va]'); if (m) { const up = m.dataset.va === 'up'; $('vaMode').querySelectorAll('button').forEach(b => b.classList.toggle('on', b === m)); $('vaUp').classList.toggle('hide', !up); $('vaYt').classList.toggle('hide', up); return; }
    const d = e.target.closest('[data-vdel]'); if (!d) return;
    confirmBox('Remove this video?', `"${esc(d.dataset.vt)}" will disappear from the app, with its comments. An uploaded video also goes to the Drive bin (you can restore it from there for 30 days).`, 'Remove', async () => {
      try { const r = await api('adminVideoRemove', { id: d.dataset.vdel }, 'staff'); if (!r.ok) { toast(r.msg); return; } toast('Removed'); loadPub(); drawVidMine(); } catch (err) { toast(errMsg(err)); }
    });
  });
  document.addEventListener('submit', async e => {
    const f = e.target.closest('#vaUp'); if (!f) return;
    e.preventDefault();
    const file = $('vaFile').files[0], title = $('vaTitle').value.trim(), st = $('vaSt'), bar = $('vaBar');
    if (title.length < 3) { st.innerHTML = '<span class="err">Type a title.</span>'; return; }
    if (!file) { st.innerHTML = '<span class="err">Pick the video file.</span>'; return; }
    if (file.type && !/^video\//.test(file.type)) { st.innerHTML = '<span class="err">That is not a video file.</span>'; return; }
    if (file.size > 1.5 * 1073741824) { st.innerHTML = `<span class="err">That video is ${(file.size / 1073741824).toFixed(1)} GB. The limit is 1.5 GB: export it at 720p, or cut it into parts.</span>`; return; }
    const bigKey = file.name + '|' + file.size;
    if (file.size > 500 * 1048576 && f.dataset.big !== bigKey) { f.dataset.big = bigKey; st.innerHTML = `<span class="warn">This video is ${(file.size / 1048576).toFixed(0)} MB, a big part of your 15 GB Drive space. For long classes, YouTube Unlisted is better (free, unlimited). Tap <b>Upload video</b> again to upload it here anyway.</span>`; return; }
    const lock = on => f.querySelectorAll('input,select,button').forEach(x => x.disabled = on);
    lock(true); bar.classList.remove('hide'); const setBar = p => { bar.firstElementChild.style.width = Math.round(p * 100) + '%'; };
    try {
      st.textContent = 'Starting the upload…'; setBar(0);
      const s0 = await api('adminVideoStart', { title, audience: $('vaAud').value, size: file.size, mime: file.type || 'video/mp4' }, 'staff');
      if (!s0.ok) throw new Error(s0.msg);
      const CH = s0.chunk, n = Math.ceil(file.size / CH), t0 = Date.now();
      const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(new Error('Could not read the video file.')); r.readAsDataURL(blob); });
      for (let i = 0; i < n; i++) {
        const data = await b64(file.slice(i * CH, Math.min(file.size, (i + 1) * CH)));
        let r;
        for (let tries = 0; ; tries++) {
          try { r = await api('adminVideoChunk', { up: s0.up, i, data }, 'staff'); break; }
          catch (err) { if (tries >= 5) throw err; st.textContent = `Connection slow, trying again… (${Math.round(i / n * 100)}%)`; await new Promise(z => setTimeout(z, 3000 * (tries + 1))); }
        }
        if (!r.ok) throw new Error(r.msg);
        setBar((i + 1) / n);
        const el = (Date.now() - t0) / 1000, left = Math.max(0, el / (i + 1) * (n - i - 1));
        st.textContent = r.done ? 'Finishing…' : `Uploading… ${Math.round((i + 1) / n * 100)}% of ${(file.size / 1048576).toFixed(0)} MB · about ${left > 90 ? Math.round(left / 60) + ' min' : Math.round(left) + ' s'} left. Keep the app open and the phone unlocked.`;
      }
      st.innerHTML = '✅ Uploaded. Google takes a few minutes to prepare a new video; until then students may see "still processing".';
      f.reset(); loadPub(); drawVidMine();
    } catch (err) { st.innerHTML = `<span class="err">${esc(err.message || errMsg(err))} Pick the file and tap Upload to start again.</span>`; }
    lock(false); setTimeout(() => bar.classList.add('hide'), 1500);
  });
  async function drawCmAdmin() {
    const box = $('cmAdmin'); if (!box) return;
    let d; try { d = await api('adminVideoComments', {}, 'staff'); } catch (err) { box.innerHTML = `<h3 class="h3">💬 Video comments</h3><p class="err">${esc(errMsg(err))}</p>`; return; }
    if (!d.ok || !$('cmAdmin')) return;
    box.innerHTML = `<h3 class="h3">💬 Video comments</h3><p class="note">Newest first. Reply as PSA, or hide a comment that shouldn't be there.</p>
      ${d.videos.length ? `<form class="cm-reply" id="cmReply"><select name="id">${d.videos.map(v => `<option value="${esc(v.id)}">${esc(v.title)}</option>`).join('')}</select><textarea name="text" rows="2" maxlength="500" placeholder="Reply to the students on this video…"></textarea><button class="btn-or sm" type="submit">Post reply</button></form>` : '<p class="note">No Premium videos yet. Add one above with "Premium Class students only".</p>'}
      <div class="cm-list">${d.comments.length ? d.comments.map(c => `<div class="cm ${c.staff ? 'staff' : ''} ${c.hidden ? 'hid' : ''}"><b>${esc(c.name)}</b> <small>on ${esc(c.title || 'a video')} · ${c.time ? esc(fmtT(c.time)) : ''}</small><p>${esc(c.text)}</p>${c.staff ? '' : `<button type="button" class="lnk" data-cmhide="${esc(c.id)}" data-h="${c.hidden ? 0 : 1}">${c.hidden ? 'Show again' : 'Hide'}</button>`}</div>`).join('') : '<p class="note">No comments yet.</p>'}</div>`;
    const f = $('cmReply'); if (f) f.onsubmit = async ev => { ev.preventDefault(); const v = Object.fromEntries(new FormData(f).entries()); if (String(v.text).trim().length < 2) return; try { const r = await api('adminVideoComment', v, 'staff'); if (!r.ok) { toast(r.msg); return; } toast('✅ Reply posted'); drawCmAdmin(); } catch (err) { toast(errMsg(err)); } };
  }
  document.addEventListener('click', async e => { const b = e.target.closest('[data-cmhide]'); if (!b) return; try { const r = await api('adminCommentHide', { cid: b.dataset.cmhide, hide: b.dataset.h === '1' }, 'staff'); if (r.ok) { toast(b.dataset.h === '1' ? 'Hidden' : 'Shown'); drawCmAdmin(); } else toast(r.msg); } catch (err) { toast(errMsg(err)); } });
  document.addEventListener('submit', async e => {
    const f = e.target.closest('[data-post]'); if (!f) return;
    e.preventDefault();
    const data = Object.fromEntries(new FormData(f).entries()); data.kind = f.dataset.post;
    const btn = f.querySelector('button[type=submit]'), lab = btn.textContent; btn.textContent = 'Posting…';
    try { const r = await api('adminPost', data, 'staff'); btn.textContent = lab; if (!r.ok) { toast(r.msg); return; } toast('✅ Posted'); f.reset(); loadPub(); if (data.kind === 'banner') drawBannerList(); } catch (err) { btn.textContent = lab; toast(errMsg(err)); }
  });

  // Students create their own account; this message tells them how (or reminds them of their email).
  const loginMsg = (name, phone, email) => `Hello ${String(name).split(' ')[0]}, welcome to the PSA app 🔥\n- Link: ${location.origin + location.pathname}#login\n` + (email ? `- Log in with your email: ${email}\n- Forgot your password? Tap "Forgot password" on the login page.` : `- Tap "Create account"\n- Use this phone number: ${showPhone(phone)}\n- Use the same name PSA has for you: ${name}\nYour payment is already on it.`);
  function dlCsv(name, rows) { const csv = rows.map(r => r.map(c => /[",\n]/.test(String(c)) ? '"' + String(c).replace(/"/g, '""') + '"' : c).join(',')).join('\r\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
  document.addEventListener('click', e => { const s = e.target.closest('[data-sent]'); if (s) setTimeout(() => { s.classList.remove('btn-or'); s.classList.add('btn-line'); s.textContent = '✓ Sent'; }, 300); });
  // ---------- a student's access (Owner, or roles given the 'access' permission) ----------
  function openAccess(m, done, canAcc) {
    const paused = String(m.active).toUpperCase() === 'NO', prem = m.type === 'PREMIUM';
    let subs = (m.subjects || []).slice(); if (!subs.includes('English')) subs.unshift('English');
    const st = (lab, ex, on) => ex ? `${lab}: <b>${on ? 'till ' + esc(fmtD(ex)) : 'ended ' + esc(fmtD(ex))}</b>` : `${lab}: <b>none</b>`;
    $('modalH').textContent = m.name;
    const details = `<div class="accbox"><p class="note" style="margin:0 0 4px">${esc(prem ? m.id : showPhone(m.phone))}${prem ? '' : ' · App Access (logs in with phone)'}</p>
      <h4 class="acch">Details</h4>
      <label class="f" for="edName">Full name</label><input id="edName" value="${esc(m.name)}">
      <label class="f" for="edPhone">Phone</label><input id="edPhone" type="tel" value="${esc(showPhone(m.phone))}" ${prem ? '' : 'disabled'}>
      ${prem ? `<label class="f">Subjects (English + 3)</label><div class="subs" id="edSubs"></div>` : ''}
      <button type="button" class="btn-nv sm" data-acc="edit" style="margin-top:10px">Save details</button></div>`;
    const access = !canAcc ? '' : `<div class="accbox"><hr class="acchr"><h4 class="acch">Access</h4><p>${paused ? '<b class="err">⏸ Paused: they cannot log in.</b>' : '✅ Active: they can log in.'}<br>${prem ? st('Premium Class', m.classExpiry, m.classActive) + '<br>' : ''}${st('App Access', m.appExpiry, m.appActive)}</p>
      <button type="button" class="${paused ? 'btn-or' : 'btn-line'} sm" data-acc="${paused ? 'restore' : 'pause'}">${paused ? '▶ Restore access' : '⏸ Pause access'}</button><p class="note" style="margin:4px 0 12px">Pausing logs them out at once and keeps their dates and history.</p>
      ${prem ? `<label class="f">Premium Class ends on</label><div class="accrow"><input type="date" id="accClass" value="${esc(m.classExpiry || '')}"><button type="button" class="btn-nv sm" data-acc="set" data-w="class">Save</button></div><button type="button" class="btn-line sm danger" data-acc="end" data-w="class" ${m.classActive ? '' : 'disabled'}>End Premium Class today</button>` : ''}
      <label class="f">App Access ends on</label><div class="accrow"><input type="date" id="accApp" value="${esc(m.appExpiry || '')}"><button type="button" class="btn-nv sm" data-acc="set" data-w="app">Save</button></div><button type="button" class="btn-line sm danger" data-acc="end" data-w="app" ${m.appActive ? '' : 'disabled'}>End App Access today</button>
      <p class="note" style="margin-top:12px">Changing dates here is not a payment and does not count in Money.</p></div>`;
    $('modalTxt').innerHTML = details + access + '<p class="note" style="margin-top:10px">Every change is saved with your name in the AccessLog tab.</p>';
    if (prem) drawSubs($('edSubs'), subs);
    if (prem) subClick($('edSubs'), { set textContent(v) { if (v) toast(v); } }, () => subs, v => { subs = v; });
    $('modalRow').innerHTML = '<button class="btn-line" type="button" data-close>Close</button>';
    $('modal').classList.remove('hide');
    $('modalTxt').onclick = async e => {
      const b = e.target.closest('[data-acc]'); if (!b || b.disabled) return;
      const op = b.dataset.acc;
      if (op === 'edit') {
        b.disabled = true;
        try {
          const x = await api('adminMemberEdit', { id: m.id, name: $('edName').value, phone: $('edPhone').value, subjects: subs.join(',') }, 'staff');
          if (!x.ok) { toast(x.msg); b.disabled = false; return; }
          $('modalTxt').onclick = null; closeModal(); toast(x.changed.length ? '✅ Saved: ' + x.changed.join(', ') : 'Nothing changed'); done(x.member);
        } catch (err) { toast(errMsg(err)); b.disabled = false; }
        return;
      }
      const which = b.dataset.w || '', date = op === 'set' ? (which === 'class' ? $('accClass').value : $('accApp').value) : '';
      if (op === 'set' && !date) { toast('Pick a date first.'); return; }
      if (op === 'end' && !confirm(`End ${which === 'class' ? 'Premium Class' : 'App Access'} for ${m.name} today?`)) return;
      b.disabled = true;
      try {
        const x = await api('adminMemberAccess', { id: m.id, op, which, date }, 'staff');
        if (!x.ok) { toast(x.msg); b.disabled = false; return; }
        $('modalTxt').onclick = null; closeModal(); toast('✅ ' + x.change); done(x.member);
      } catch (err) { toast(errMsg(err)); b.disabled = false; }
    };
  }
  async function pPay() {
    waitBody();
    let d; try { d = await api('adminPayments', {}, 'staff'); } catch (err) { body().innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; return; }
    if (!d.ok) { body().innerHTML = `<p class="err">${esc(d.msg)}</p>`; return; }
    const what = p => p.item.startsWith('BOOK:') ? 'Book' : p.item.startsWith('NOTE:') ? 'Topic note' : ({ APP: 'App Access', APP_PREMIUM: 'App Access', CLASS: 'Premium Class', CLASS_APP: 'Premium + App' }[p.item] || p.item) + (p.months > 1 ? ' × ' + p.months + ' months' : '');
    body().innerHTML = `<div class="card"><h3 class="h3">Claims waiting for approval (${d.pending.length})</h3><p class="note">These students <b>say</b> they paid. They are not counted as money. Approve only after you've seen <b>their receipt on WhatsApp</b> and <b>the money in the account</b>. Approving opens their access straight away.</p>
      ${d.pending.map(p => `<div class="sess"><div><b>${esc(p.name)}</b> · ${naira(p.amount)}<small>${esc(what(p))} · ${esc(showPhone(p.phone))} · ${esc(fmtT(p.t))}</small></div><div class="row" style="gap:6px"><button class="btn-or sm" type="button" data-pok="${p.r}" data-pt2="${p.t}" data-pn="${esc(p.name)}" data-pa="${p.amount}">Approve</button><button class="btn-line sm" type="button" data-pno="${p.r}" data-pt2="${p.t}" data-pn="${esc(p.name)}">Reject</button></div></div>`).join('') || '<p class="note">Nothing waiting. 🎉</p>'}</div>
      ${cashCard()}
      <div class="card"><h3 class="h3">Recently handled</h3><p class="note">Approved by mistake? Tap <b>Cancel approval</b>: the student loses that access and the money comes out of your totals.</p>${d.done.map(p => `<div class="sess"><div><b>${esc(p.name)}</b> · ${/^CANCELLED/.test(p.status) ? `<s>${naira(p.amount)}</s>` : naira(p.amount)}<small>${esc(what(p))} · ${esc(p.status)}</small></div>${/^DONE/.test(p.status) ? `<button class="btn-line sm danger" type="button" data-pundo="${p.r}" data-pt2="${p.t}" data-pn="${esc(p.name)}" data-pa="${p.amount}">Cancel approval</button>` : ''}</div>`).join('') || '<p class="note">None yet.</p>'}</div>`;
    paintCash();
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-pundo]'); if (!b) return;
    const r = +b.dataset.pundo, t = +b.dataset.pt2, nm = b.dataset.pn; let why = '';
    confirmBox('Cancel this approval?', `${esc(nm)} · ${naira(+b.dataset.pa)}. Use this only if the money never came. They lose the access this payment gave, and it comes out of your money totals.<label class="f" for="undoWhy" style="margin-top:10px">Reason (optional)</label><input id="undoWhy" maxlength="80" placeholder="e.g. no money in the account" oninput="window.__undoWhy=this.value">`, 'Cancel approval', async () => {
      why = String(window.__undoWhy || '').trim().slice(0, 80); window.__undoWhy = '';
      try { const x = await api('adminPayUndo', { r, t, why }, 'staff'); if (!x.ok) { toast(x.msg); return; } toast('Approval cancelled. Access removed.'); pPay(); } catch (err) { toast(errMsg(err)); }
    });
  });
  // ---------- record a cash payment ----------
  const CASH = { item: 'APP', months: 1, subs: ['English'] };
  function cashPrice() { const p = settings().prices || {}; if (CASH.item === 'APP') return Number(p.APP) || 0; return CASH.months === 3 ? (p.CLASS3 || 16000) : CASH.months === 2 ? (p.CLASS2 || 11000) : (Number(p.CLASS) || 0); }
  function cashCard() {
    return `<form class="card" id="cashForm"><h3 class="h3">💵 Record a cash payment</h3><p class="note">For money paid in cash or straight to you. It gives access straight away and counts in the Money summary. If the student has no account yet, the access waits for them: they create their account with the same phone number.</p>
      <label class="f" for="cashName">Student's full name</label><input id="cashName" maxlength="80" placeholder="e.g. Ada Okafor">
      <label class="f" for="cashPhone">Phone number (WhatsApp)</label><input id="cashPhone" type="tel" placeholder="0803 123 4567"><p class="note" style="margin:4px 0 0">For an existing student, use the phone number they registered with.</p>
      <label class="f">Paid for</label><div class="seg" id="cashItem">${[['APP', 'App Access (till UTME)'], ['CLASS', 'Premium Class']].map(([k, l]) => `<button type="button" data-ci="${k}" class="${CASH.item === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div id="cashMonBox"><label class="f">Months of Premium Class</label><div class="seg" id="cashMonths">${[1, 2, 3].map(n => `<button type="button" data-cm="${n}" class="${CASH.months === n ? 'on' : ''}">${n} month${n > 1 ? 's' : ''}</button>`).join('')}</div></div>
      <p class="note" id="cashAppNote">App Access is paid once and lasts till UTME ends. Premium Class and App Access are separate: if they paid for both, record them one after the other.</p>
      <div id="cashSubBox"><label class="f">Subjects (English + 3)</label><div class="subs" id="cashSubs"></div><p class="note" style="margin:4px 0 0">Leave as only English if an existing Premium student is just renewing; their subjects stay the same.</p></div>
      <label class="f" for="cashAmt">Amount received (₦)</label><input id="cashAmt" type="number" inputmode="numeric" min="1">
      <label class="f" for="cashNote">Note (optional)</label><input id="cashNote" maxlength="80" placeholder="e.g. paid at the centre">
      <div class="err" id="cashErr"></div>
      <button class="btn-or" type="submit" style="width:100%;margin-top:8px">Record payment and give access</button></form>`;
  }
  function paintCash() {
    const f = $('cashForm'); if (!f) return;
    f.querySelectorAll('[data-ci]').forEach(b => b.classList.toggle('on', b.dataset.ci === CASH.item));
    f.querySelectorAll('[data-cm]').forEach(b => b.classList.toggle('on', +b.dataset.cm === CASH.months));
    const cls = CASH.item === 'CLASS';
    $('cashSubBox').classList.toggle('hide', !cls); $('cashMonBox').classList.toggle('hide', cls !== true);
    $('cashSubs').innerHTML = SUBJECTS.map(x => `<button type="button" class="sub ${CASH.subs.includes(x) ? 'on' : ''}" data-cs="${esc(x)}"><span class="tk">${CASH.subs.includes(x) ? '✓' : ''}</span>${esc(x)}${x === 'English' ? ' (compulsory)' : ''}</button>`).join('');
    $('cashAmt').value = cashPrice() || '';
  }
  document.addEventListener('click', e => {
    const f = e.target.closest('#cashForm'); if (!f) return;
    const ci = e.target.closest('[data-ci]'), cm = e.target.closest('[data-cm]'), cs = e.target.closest('[data-cs]');
    if (ci) { CASH.item = ci.dataset.ci; paintCash(); }
    else if (cm) { CASH.months = +cm.dataset.cm; paintCash(); }
    else if (cs && cs.dataset.cs !== 'English') { const x = cs.dataset.cs; if (CASH.subs.includes(x)) CASH.subs = CASH.subs.filter(y => y !== x); else if (CASH.subs.length < 4) CASH.subs.push(x); else toast('Pick only 3 subjects besides English.'); const a = $('cashAmt').value; paintCash(); $('cashAmt').value = a; }
  });
  document.addEventListener('submit', e => {
    const f = e.target.closest('#cashForm'); if (!f) return;
    e.preventDefault();
    const name = $('cashName').value.trim(), phone = $('cashPhone').value.trim(), amount = Number($('cashAmt').value), cls = CASH.item === 'CLASS';
    if (name.length < 3 || phone.replace(/\D/g, '').length < 10) { $('cashErr').textContent = 'Type the name and phone number.'; return; }
    if (!(amount > 0)) { $('cashErr').textContent = 'Type the amount received.'; return; }
    const label = CASH.item === 'APP' ? 'App Access (till UTME)' : `Premium Class × ${CASH.months} month${CASH.months > 1 ? 's' : ''}`;
    confirmBox('Record this cash payment?', `${esc(name)} · ${esc(label)} · ${naira(amount)}. Only record money you have actually received.`, 'Record payment', async () => {
      $('cashErr').textContent = 'Saving…';
      try {
        const x = await api('adminCashPay', { name, phone, item: CASH.item, months: CASH.item === 'APP' ? 1 : CASH.months, amount, subjects: cls && CASH.subs.length === 4 ? CASH.subs.join(',') : '', note: $('cashNote').value.trim() }, 'staff');
        if (!x.ok) { $('cashErr').textContent = x.msg; return; }
        const link = location.origin + location.pathname + '#login', what = CASH.item === 'APP' ? 'App Access (till UTME ends)' : 'Premium Class';
        const msg = x.hasAccount
          ? `Hello ${x.name}, your PSA payment for ${what} is confirmed. 🎉\nIt is already active on your account. Open the app and log in with your email (${x.email}) and your password:\n${link}\nForgot your password? Tap "Forgot password?" on the login page.`
          : `Hello ${x.name}, your PSA payment for ${what} is confirmed. 🎉\nTo start, create your PSA account:\n1. Open ${link}\n2. Tap "Create account"\n3. Use this phone number: ${showPhone(x.phone)}, with your real name, your email and a password you choose.\nYour access will be there as soon as you sign up.`;
        CASH.subs = ['English'];
        await pPay();
        const out = document.createElement('div'); out.className = 'card'; out.style.border = '2px solid var(--or)';
        out.innerHTML = `<h3 class="h3">✅ Payment recorded for ${esc(x.name)}</h3><p>${x.hasAccount ? `They already have an account (<b>${esc(x.email)}</b>). The access is active now.` : `They don't have an account yet. Send them this message: when they tap <b>Create account</b> with <b>${esc(showPhone(x.phone))}</b>, the access is there.`}</p><a class="btn btn-or sm" href="${wa(x.phone, msg)}" target="_blank" rel="noopener">Send on WhatsApp</a> <button class="btn-line sm" type="button" data-fpcopy="${esc(msg)}">Copy message</button>`;
        body().prepend(out); window.scrollTo(0, 0);
      } catch (err) { $('cashErr').textContent = errMsg(err); }
    });
  });
  // ---------- forgot-PIN requests (Payments and Students tabs) ----------
  async function addPinReqs() {
    if (!(PN.role === 'OWNER' || (PN.perms || []).includes('students'))) return;
    const tab = PN.tab;
    let d; try { d = await api('adminPinRequests', {}, 'staff'); } catch (err) { return; }
    if (PN.tab !== tab) return;
    const old = $('pinReqs'); if (old) old.remove();
    if (!d.ok || !d.requests.length) return;
    const box = document.createElement('div'); box.className = 'card'; box.id = 'pinReqs'; box.style.border = '2px solid var(--or)';
    box.innerHTML = `<h3 class="h3">🔑 Forgot-PIN requests (${d.requests.length})</h3><p class="note">Check that the name they typed matches the student. Approving makes a new PIN; then send it to the student's <b>registered</b> WhatsApp number with the button that appears.</p>
      ${d.requests.map(q => `<div class="sess"><div><b>${esc(q.name)}</b> · ${esc(q.id)}<small>They typed: "${esc(q.typed)}" · ${esc(showPhone(q.phone))} · ${esc(fmtT(q.t))}</small></div><div class="row" style="gap:6px"><button class="btn-or sm" type="button" data-fpok="${q.r}" data-fpt="${q.t}" data-fpn="${esc(q.name)}">New PIN</button><button class="btn-line sm" type="button" data-fpno="${q.r}" data-fpt="${q.t}" data-fpn="${esc(q.name)}">Ignore</button></div></div>`).join('')}<div id="pinReqOut"></div>`;
    body().prepend(box);
  }
  document.addEventListener('click', e => {
    const ok = e.target.closest('[data-fpok]'), no = e.target.closest('[data-fpno]'), cp = e.target.closest('[data-fpcopy]');
    if (cp) { navigator.clipboard && navigator.clipboard.writeText(cp.dataset.fpcopy).then(() => toast('Copied'), () => toast('Could not copy')); return; }
    if (!ok && !no) return;
    const b = ok || no, r = +(ok ? ok.dataset.fpok : no.dataset.fpno), t = +b.dataset.fpt, nm = b.dataset.fpn;
    if (no) { confirmBox('Ignore this request?', `${esc(nm)}'s PIN stays the same.`, 'Ignore', async () => { try { const x = await api('adminPinDecide', { r, t, approve: 0 }, 'staff'); toast(x.ok ? 'Ignored' : x.msg); addPinReqs(); } catch (err) { toast(errMsg(err)); } }); return; }
    confirmBox('Make a new PIN?', `${esc(nm)}'s old PIN will stop working. Only do this if the name they typed matches.`, 'Make new PIN', async () => {
      try {
        const x = await api('adminPinDecide', { r, t, approve: 1 }, 'staff');
        if (!x.ok) { toast(x.msg); return; }
        const msg = `Hello ${x.name}, here is your new PSA app login.\nID: ${x.id}\nPIN: ${x.pin}\nPlease don't share your PIN with anyone.`;
        await addPinReqs();
        const out = document.createElement('div'); out.className = 'card'; out.style.border = '2px solid var(--or)';
        out.innerHTML = `<h3 class="h3">🔑 New PIN for ${esc(x.name)}</h3><p>ID: <b>${esc(x.id)}</b><br>PIN: <b style="font-size:22px;letter-spacing:3px">${esc(x.pin)}</b></p><p class="note">Send it only to their registered number: ${esc(showPhone(x.phone))}.</p><a class="btn btn-or sm" href="${wa(x.phone, msg)}" target="_blank" rel="noopener">Send on WhatsApp</a> <button class="btn-line sm" type="button" data-fpcopy="${esc(msg)}">Copy message</button>`;
        body().prepend(out);
        window.scrollTo(0, 0);
      } catch (err) { toast(errMsg(err)); }
    });
  });
  // ---------- money (owner only) ----------
  async function pMoney() {
    waitBody();
    let d; try { d = await api('adminRevenue', {}, 'staff'); } catch (err) { body().innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; return; }
    if (!d.ok) { body().innerHTML = `<p class="err">${esc(d.msg)}</p>`; return; }
    const v = d.rev, mx = Math.max(1, ...v.months.map(m => m.total));
    const mName = m => new Date(m + '-15T12:00:00Z').toLocaleString('en-GB', { month: 'short' });
    const tile = (l, n, s) => `<div class="mtile"><small>${esc(l)}</small><b>${n}</b>${s ? `<span>${s}</span>` : ''}</div>`;
    const ch = v.lastMonth ? Math.round((v.month - v.lastMonth) / v.lastMonth * 100) : null;
    const person = (x, ex) => `<div class="sess"><div><b>${esc(x.name)}</b> · ${esc(x.what)}<small>${ex ? 'Ended' : 'Ends'} ${esc(fmtD(x.date))} · ${esc(showPhone(x.phone))}</small></div><a class="btn btn-line sm" href="${wa(x.phone, ex ? `Hello ${x.name}, your PSA ${x.what} ended on ${fmtD(x.date)}. We miss you! Renew in the app to continue: ${location.origin + location.pathname}#join` : `Hello ${x.name}, your PSA ${x.what} ends on ${fmtD(x.date)}. Renew in the app so you don't lose access: ${location.origin + location.pathname}#join`)}" target="_blank" rel="noopener">Remind</a></div>`;
    const items = Object.entries(v.byItem).sort((a, b) => b[1] - a[1]);
    const su = v.signups || {}, dmx = Math.max(1, ...(v.days || []).map(x => x.revenue)), smx = Math.max(1, ...(v.days || []).map(x => x.signups));
    const dName = d2 => new Date(d2 + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const meth = Object.entries(v.byMethod || {}).filter(([, n]) => n > 0);
    body().innerHTML = `<div class="card"><h3 class="h3">Today at a glance</h3>
      <div class="mtiles">${tile('Sign-ups today', su.today || 0, (su.week || 0) + ' this week')}${tile('Money today', naira(v.today || 0), (v.todayN || 0) + ' payment' + (v.todayN === 1 ? '' : 's'))}${tile('Sign-ups this month', su.month || 0, su.convert == null ? '' : su.convert + '% of them have paid')}${tile('Paying now', su.paying || 0, (su.free || 0) + ' on free accounts')}</div>
      <h3 class="h3" style="margin-top:18px">Last 14 days</h3>
      <div class="d14">${(v.days || []).map(x => `<div class="d14-c" title="${esc(dName(x.d))}"><span class="d14-bars"><i class="rv" style="height:${Math.round(x.revenue / dmx * 100)}%"></i><i class="su" style="height:${Math.round(x.signups / smx * 100)}%"></i></span><small>${esc(dName(x.d).split(' ')[0])}</small></div>`).join('')}</div>
      <p class="note d14-key"><i class="rv"></i> Money <i class="su"></i> Sign-ups · tap Money below for the amounts</p>
      <details class="d14-tab"><summary>See the numbers</summary>${(v.days || []).slice().reverse().map(x => `<div class="mitem"><span>${esc(dName(x.d))}</span><b>${x.signups} sign-up${x.signups === 1 ? '' : 's'} · ${naira(x.revenue)}</b></div>`).join('')}</details>
      ${meth.length ? `<h3 class="h3" style="margin-top:18px">This month by payment method</h3>${meth.map(([k, n]) => `<div class="mitem"><span>${esc(k)}</span><b>${naira(n)}</b></div>`).join('')}` : ''}</div>
      <div class="card"><h3 class="h3">Money</h3><p class="note">Only you can see this. Counts approved payments.</p>
      <div class="mtiles">${tile('This week', naira(v.week), v.weekN + ' payment' + (v.weekN === 1 ? '' : 's'))}${tile('This month', naira(v.month), ch === null ? v.monthN + ' payments' : (ch >= 0 ? '▲ ' : '▼ ') + Math.abs(ch) + '% vs last month')}${tile('Last month', naira(v.lastMonth), '')}${tile('Payments this month', v.monthN, 'approved')}</div>
      ${v.pending ? `<div class="claimbox"><b>🕓 ${v.pending} claim${v.pending === 1 ? '' : 's'} not confirmed yet</b><span>${v.pending === 1 ? 'Someone says they paid' : 'People say they paid'} ${naira(v.pendingSum)} in total. This is <b>not counted</b> in your money until it's approved, after the receipt and the money in the account are checked.</span><button type="button" class="btn-line sm" data-goto="pay">See claims</button></div>` : ''}
      <h3 class="h3" style="margin-top:18px">Last 6 months</h3>
      <div class="mbars">${v.months.map(m => `<div class="mbar"><span class="mv">${m.total ? naira(m.total).replace('₦', '₦') : ''}</span><i style="height:${Math.round(m.total / mx * 100)}%"></i><small>${esc(mName(m.m))}</small></div>`).join('')}</div>
      <h3 class="h3" style="margin-top:18px">This month by item</h3>${items.length ? items.map(([k, n]) => `<div class="mitem"><span>${esc(k)}</span><b>${naira(n)}</b></div>`).join('') : '<p class="note">No approved payments yet this month.</p>'}
      <div class="mtiles" style="margin-top:14px">${tile('New students this month', v.newMembers, '')}${tile('Active Premium Class', v.activeClass, '')}${tile('Active App Access', v.activeApp, '')}${tile('All-time income', naira(v.all), '')}</div></div>
      <div class="card"><h3 class="h3">Renewals due in the next 7 days (${v.dueN})</h3><p class="note">Tap Remind to send them a WhatsApp message.</p>${v.due.map(x => person(x, false)).join('') || '<p class="note">None this week.</p>'}</div>
      <div class="card"><h3 class="h3">Ended in the last 14 days (${v.lapsedN})</h3><p class="note">Students who didn't renew. A friendly message often brings them back.</p>${v.lapsed.map(x => person(x, true)).join('') || '<p class="note">None. 🎉</p>'}</div>`;
  }
  document.addEventListener('click', e => {
    const g = e.target.closest('[data-goto]'); if (g) { PN.tab = g.dataset.goto; drawPanel(); return; }
    const ok = e.target.closest('[data-pok]'), no = e.target.closest('[data-pno]');
    if (!ok && !no) return;
    const b = ok || no, r = +(ok ? ok.dataset.pok : no.dataset.pno), t = +b.dataset.pt2, nm = b.dataset.pn;
    if (ok) confirmBox('Approve this payment?', `${esc(nm)} · ${naira(+ok.dataset.pa)}. Only approve if the money is in the account.`, 'Approve', async () => {
      try { const x = await api('adminPayDecide', { r, t, approve: 1 }, 'staff'); if (!x.ok) { toast(x.msg); return; } toast('✅ Approved. ' + (x.status || '')); pPay(); } catch (err) { toast(errMsg(err)); }
    });
    else confirmBox('Reject this payment?', `${esc(nm)} will be told the payment could not be confirmed.`, 'Reject', async () => {
      try { const x = await api('adminPayDecide', { r, t, approve: 0, why: 'not received' }, 'staff'); if (!x.ok) { toast(x.msg); return; } toast('Rejected'); pPay(); } catch (err) { toast(errMsg(err)); }
    });
  });
  async function pTeam(newPin) {
    waitBody();
    let d, rl; try { [d, rl] = await Promise.all([api('adminStaffList', {}, 'staff'), api('adminRoles', {}, 'staff')]); } catch (err) { body().innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; return; }
    if (!d.ok || !rl.ok) { body().innerHTML = `<p class="err">${esc((d.ok ? rl : d).msg)}</p>`; return; }
    const link = location.origin + location.pathname, roles = rl.roles;
    const roleOpts = sel => `<option value="TUTOR" ${sel === 'TUTOR' ? 'selected' : ''}>Tutor (one subject)</option>` + roles.map(r => `<option value="${esc(r.key)}" ${sel === r.key ? 'selected' : ''}>${esc(r.name)}</option>`).join('');
    const permBoxes = (have, name) => rl.perms.map(([k, l]) => `<label class="chk pchk"><input type="checkbox" name="${name}" value="${k}" ${have.includes(k) ? 'checked' : ''}> ${esc(l)}</label>`).join('');
    const pinBox = newPin ? `<div class="card" style="border:2px solid var(--or)"><h3 class="h3">🔑 Login for ${esc(newPin.name || newPin.id)}</h3><p>Staff ID: <b>${esc(newPin.id)}</b><br>PIN: <b style="font-size:22px;letter-spacing:3px">${esc(newPin.pin)}</b></p><p class="note">Send this <b>privately</b> to that person only (not in a group). The PIN is shown only now; if it's lost, tap "New PIN" later.</p><button type="button" class="btn-or sm" id="pinCopy">Copy message</button> <a class="btn btn-line sm" id="pinWa" target="_blank" rel="noopener">Send on WhatsApp</a></div>` : '';
    body().innerHTML = `${pinBox}<div class="grid2" style="align-items:start">
      <form class="card" id="stfForm"><h3 class="h3">Add a staff member</h3>
        <label class="f">Full name</label><input id="stfName" placeholder="e.g. Miss Dumsie" maxlength="60">
        <label class="f">Login ID (one word)</label><input id="stfId" placeholder="e.g. DUMSIE" maxlength="20" style="text-transform:uppercase">
        <label class="f">Role</label><select id="stfRole">${roleOpts('TUTOR')}</select>
        <div id="stfSubBox"><label class="f">Subject</label><select id="stfSub">${SUBJECTS.map(x => `<option>${x}</option>`).join('')}</select></div>
        <button class="btn-or" type="submit" style="margin-top:12px">Add staff and make PIN</button>
        <p class="note">The app makes a 6-digit PIN automatically for staff. Students don't use PINs: they log in with their own email and password.</p>
      </form>
      <div class="card"><h3 class="h3">Staff (${d.staff.length})</h3>${d.staff.map(x => `<div class="sess"><div><b>${esc(x.name)}</b><small>ID: ${esc(x.id)} · ${x.role === 'TUTOR' ? esc(x.subject) + ' tutor' : esc(x.roleName || x.role)}${x.id === d.me ? ' · you' : ''}</small></div><div class="row" style="gap:6px"><button class="btn-line sm" type="button" data-spin="${esc(x.id)}" data-sname="${esc(x.name)}">New PIN</button>${x.role === 'OWNER' ? '' : `<button class="btn-line sm" type="button" data-srole="${esc(x.id)}" data-sname="${esc(x.name)}" data-cur="${esc(x.role)}" data-csub="${esc(x.subject)}">Change role</button><button class="btn-line sm" type="button" data-srm="${esc(x.id)}" data-sname="${esc(x.name)}">Remove</button>`}</div></div>`).join('')}</div>
      <div class="card"><h3 class="h3">Roles and what they can do</h3><p class="note">Tick or untick, then tap Save. Changes apply to everyone with that role straight away. You (Owner) can always do everything, and only you can change prices, settings, staff and roles. Tutors can start classes and add mock questions for their own subject.</p>
        ${roles.map(r => `<form class="rolef" data-role="${esc(r.key)}"><div class="rolehd"><input name="rname" value="${esc(r.name)}" maxlength="40" aria-label="Role name"><small class="note">${r.used} staff</small></div>${permBoxes(r.perms, 'p')}<div class="row" style="gap:8px;margin-top:8px"><button class="btn-nv sm" type="submit">Save</button>${r.builtIn ? '' : `<button class="btn-line sm" type="button" data-rdel="${esc(r.key)}" data-rname="${esc(r.name)}">Delete role</button>`}</div></form>`).join('')}
      </div>
      <form class="card rolef" data-role=""><h3 class="h3">Create a new role</h3><label class="f">Role name</label><input name="rname" placeholder="e.g. Secretary" maxlength="40"><p class="note" style="margin:10px 0 4px">What can this role do?</p>${permBoxes([], 'p')}<button class="btn-or" type="submit" style="margin-top:10px">Create role</button></form></div>`;
    const syncRole = () => $('stfSubBox').classList.toggle('hide', $('stfRole').value !== 'TUTOR');
    $('stfRole').onchange = syncRole; syncRole();
    $('stfName').oninput = () => { if (!$('stfId').dataset.touched) $('stfId').value = $('stfName').value.replace(/^(mr|mrs|miss|ms|dr)\.?\s+/i, '').split(/\s+/)[0].toUpperCase().replace(/[^A-Z0-9]/g, ''); };
    $('stfId').oninput = () => { $('stfId').dataset.touched = 1; };
    if (newPin) {
      const msg = `Hello ${newPin.name || ''}, here is your PSA staff login.\nApp: ${link}\nTap Menu → Staff, then enter:\nStaff ID: ${newPin.id}\nPIN: ${newPin.pin}\nPlease keep the PIN private.`;
      $('pinCopy').onclick = async () => { try { await navigator.clipboard.writeText(msg); toast('Copied. Paste it in a private chat.'); } catch (e) { toast('Copy failed. Write it down instead.'); } };
      $('pinWa').href = 'https://wa.me/?text=' + encodeURIComponent(msg);
    }
    $('stfForm').onsubmit = async ev => {
      ev.preventDefault();
      try {
        const r = await api('adminStaffAdd', { name: $('stfName').value, id: $('stfId').value, role: $('stfRole').value, subject: $('stfSub').value }, 'staff');
        if (!r.ok) { toast(r.msg); return; }
        pTeam({ id: r.id, pin: r.pin, name: $('stfName').value.trim() });
      } catch (err) { toast(errMsg(err)); }
    };
    body().querySelectorAll('form.rolef').forEach(f => f.onsubmit = async ev => {
      ev.preventDefault();
      const perms = [...f.querySelectorAll('input[name=p]:checked')].map(x => x.value), name = f.querySelector('[name=rname]').value;
      try { const r = await api('adminRoleSave', { key: f.dataset.role, name, perms }, 'staff'); if (!r.ok) { toast(r.msg); return; } toast(f.dataset.role ? '✅ Role saved' : '✅ Role created. You can now pick it when adding staff.'); pTeam(); } catch (err) { toast(errMsg(err)); }
    });
    body().querySelectorAll('[data-srole]').forEach(btn => btn.onclick = () => {
      const id = btn.dataset.srole, nm = btn.dataset.sname;
      confirmBox(`Change ${btn.dataset.sname}'s role`, `<label class="f">Role</label><select id="crRole">${roleOpts(btn.dataset.cur)}</select><div id="crSubBox"><label class="f">Subject</label><select id="crSub">${SUBJECTS.map(x => `<option ${x === btn.dataset.csub ? 'selected' : ''}>${x}</option>`).join('')}</select></div>`, 'Save', async () => {
        try { const r = await api('adminStaffRole', { id, role: $('crRole').value, subject: $('crSub').value }, 'staff'); if (!r.ok) { toast(r.msg); return; } toast('✅ ' + nm + "'s role changed"); pTeam(); } catch (err) { toast(errMsg(err)); }
      });
      const sync = () => $('crSubBox').classList.toggle('hide', $('crRole').value !== 'TUTOR'); $('crRole').onchange = sync; sync();
    });
    body().querySelectorAll('[data-rdel]').forEach(btn => btn.onclick = () => confirmBox('Delete this role?', `The role "${esc(btn.dataset.rname)}" will be removed. Staff must be moved to another role first.`, 'Delete', async () => {
      try { const r = await api('adminRoleDelete', { key: btn.dataset.rdel }, 'staff'); if (!r.ok) { toast(r.msg); return; } toast('Role deleted'); pTeam(); } catch (err) { toast(errMsg(err)); }
    }));
  }
  document.addEventListener('click', async e => {
    const pb = e.target.closest('[data-spin]'), rb = e.target.closest('[data-srm]');
    if (!pb && !rb) return;
    if (pb) {
      const id = pb.dataset.spin, nm = pb.dataset.sname;
      confirmBox('Make a new PIN?', `${esc(nm)}'s old PIN will stop working.`, 'Make new PIN', async () => {
        try { const r = await api('adminStaffPin', { id }, 'staff'); if (!r.ok) { toast(r.msg); return; } pTeam({ id: r.id, pin: r.pin, name: nm }); } catch (err) { toast(errMsg(err)); }
      });
    } else {
      const id = rb.dataset.srm, nm = rb.dataset.sname;
      confirmBox('Remove this staff member?', `${esc(nm)} will no longer be able to log in.`, 'Remove', async () => {
        try { const r = await api('adminStaffRemove', { id }, 'staff'); if (!r.ok) { toast(r.msg); return; } toast('Removed'); pTeam(); } catch (err) { toast(errMsg(err)); }
      });
    }
  });
  async function pSet() {
    waitBody();
    let d; try { d = await api('adminOverview', {}, 'staff'); } catch (err) { body().innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; return; }
    const s = d.settings || {};
    const rows = [['utme_start', 'UTME starts', 'date'], ['utme_end', 'UTME ends', 'date'], ['jamb_mock', "JAMB's optional mock", 'date'], ['price_app', 'App Access, everyone (₦, once, till UTME ends)', 'number'], ['price_class', 'Premium Class, 1 month (₦)', 'number'], ['price_class_2', 'Premium Class, 2 months (₦)', 'number'], ['price_class_3', 'Premium Class, 3 months (₦)', 'number'], ['price_note', 'Single topic note (₦)', 'number'], ['price_wings', 'Wounds to Wings study guide (₦)', 'number'], ['paystack_pk', 'Paystack PUBLIC key (pk_live_…)', 'text'], ['reg_start', 'UTME registration opens', 'date'], ['reg_end', 'UTME registration closes', 'date'], ['reg_year', 'Current set (year in new reg numbers)', 'number']];
    body().innerHTML = `<div class="card"><h3 class="h3">Dates & prices</h3><p class="note">If JAMB changes a date, change it here and every student's countdown updates. <b>Current set:</b> new Premium students get reg numbers like PSA/UTME/<b>${esc(s.reg_year || '2027')}</b>/0001. When you start a new set, change it to the new year; numbering starts again at 0001 and old students keep their numbers.</p>${rows.map(([k, l, t]) => `<form class="setrow" data-set="${k}"><label for="set_${k}">${esc(l)}</label><input id="set_${k}" type="${t}" value="${esc(s[k] || '')}"><button class="btn-nv sm" type="submit">Save</button></form>`).join('')}</div><div class="card" id="upk"><p class="note">Loading backups…</p></div>
      <div class="card fresh"><h3 class="h3">Start fresh</h3><p class="note">Removes <b>every student and their records</b> (payments, mock attempts and results, attendance, class sessions, practice, purchases, PIN requests, access log, question reports) <b>and all mocks</b>. Keeps the question bank, notes, books, timetable, posts, staff, roles, prices and settings. A full backup copy is made first; if it can't be made, nothing is deleted.</p>
        <label class="f" for="freshIn">Type DELETE to confirm</label><div class="accrow"><input id="freshIn" autocomplete="off" placeholder="DELETE"><button type="button" class="btn-line sm danger" id="freshGo">Start fresh</button></div><div id="freshOut"></div></div>`;
    drawUpkeep();
    $('freshGo').onclick = async () => {
      if ($('freshIn').value.trim() !== 'DELETE') { toast('Type DELETE in capital letters first.'); return; }
      const go = $('freshGo'); go.disabled = true; go.textContent = 'Backing up, then clearing…';
      try {
        const x = await api('adminStartFresh', { confirm: 'DELETE' }, 'staff');
        if (!x.ok) { $('freshOut').innerHTML = `<p class="err">${esc(x.msg)}</p>`; go.disabled = false; go.textContent = 'Start fresh'; return; }
        const n = Object.values(x.wiped || {}).reduce((a, b) => a + b, 0);
        $('freshOut').innerHTML = `<div class="okbox" style="margin-top:10px"><b>✅ Done.</b> ${n} test rows removed, including ${x.wiped.Members || 0} students and ${x.wiped.Mocks || 0} mocks. ${x.backupUrl ? `<a href="${esc(x.backupUrl)}" target="_blank" rel="noopener">Open the backup made just before</a>.` : ''} Now add your students in the Students tab.</div>`;
        $('freshIn').value = ''; go.textContent = 'Start fresh'; go.disabled = false; drawUpkeep();
      } catch (err) { $('freshOut').innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; go.disabled = false; go.textContent = 'Start fresh'; }
    };
  }
  function upkeepCard(u) {
    const when = t => t ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'not yet';
    const big = Object.entries(u.sizes || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const tidy = u.cleanTidy || {};
    return `<h3 class="h3">Backups & keeping the app fast</h3><p class="note">Every day the app copies the whole PSA sheet into a <b>PSA Backups</b> folder in your Google Drive and keeps the newest ${u.keepBackups} (two weeks). It also removes War Rooms closed over ${u.warKeepDays || 7} days ago and Weekly Challenge rows older than ${u.keepWeeks} weeks. The backups keep the history.</p><p class="note">Each day it also moves practice records older than ${u.keepWeeks} weeks into the <b>PracticeTotals</b> tab, so the sheet stays fast. Students keep their totals.</p>
      <p><b>Last backup:</b> ${esc(when(u.backupAt))}${u.backupUrl ? ` · <a href="${esc(u.backupUrl)}" target="_blank" rel="noopener">Open it</a>` : ''}${u.folderUrl ? ` · <a href="${esc(u.folderUrl)}" target="_blank" rel="noopener">All backups</a>` : ''}</p>
      ${u.backupError ? `<p class="err">Last backup try failed: ${esc(u.backupError)}</p>` : ''}
      <p><b>Last clean-up:</b> ${esc(when(u.cleanAt))}${u.cleanAt ? ` (${u.cleanMoved} old records moved)` : ''}</p>
      ${u.cleanError ? `<p class="err">Last clean-up failed: ${esc(u.cleanError)}</p>` : ''}
      ${tidy && (tidy.warRooms || tidy.challenge) ? `<p class="note">Last tidy-up removed ${tidy.warRooms || 0} old War Rooms and ${tidy.challenge || 0} old challenge rows.</p>` : ''}
      ${big.length ? `<p class="note"><b>Biggest tabs:</b> ${big.map(([k, n]) => esc(k) + ' ' + n.toLocaleString('en-NG')).join(' · ')} rows</p>` : ''}
      <div class="accrow" style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn-or sm" type="button" data-backup>💾 Back up now</button><button class="btn-line sm" type="button" data-tidy>🧹 Tidy up now</button><button class="btn-line sm" type="button" data-speed>⚡ Speed check</button></div><div id="speedOut"></div>`;
  }
  async function drawUpkeep() {
    const box = $('upk'); if (!box) return;
    try { const r = await api('adminUpkeep', {}, 'staff'); if ($('upk')) $('upk').innerHTML = r.ok ? upkeepCard(r.upkeep) : `<p class="err">${esc(r.msg)}</p>`; } catch (err) { if ($('upk')) $('upk').innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; }
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-tidy]'); if (!b) return;
    b.disabled = true; b.textContent = 'Tidying…';
    try { const r = await api('adminTidyNow', {}, 'staff'); if (!r.ok) { toast(r.msg); } else { toast('✅ Tidied up'); if ($('upk')) $('upk').innerHTML = upkeepCard(r.upkeep); } } catch (err) { toast(errMsg(err)); }
    b.disabled = false; b.textContent = '🧹 Tidy up now';
  });
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-speed]'); if (!b) return;
    const out = $('speedOut'); b.disabled = true; b.textContent = 'Checking…';
    try {
      const r = await api('adminSpeedCheck', {}, 'staff');
      if (!r.ok) { toast(r.msg); return; }
      const sec = ms => (ms / 1000).toFixed(ms < 1000 ? 2 : 1) + ' s';
      out.innerHTML = `<div class="speedbox"><p><b>Question bank:</b> ${r.rows.toLocaleString('en-NG')} questions</p>
        <p>Reading the whole bank from the Sheet (the old way): <b>${sec(r.sheetMs)}</b></p>
        <p>Opening one subject for topic practice (new saved copy): <b>${sec(r.topicMs)}</b></p>
        <p>Preparing a 4-subject CBT (new saved copy): <b>${sec(r.cbtMs)}</b></p>
        <p class="note">${r.cached === 5 ? 'All 5 subjects are saved for quick use.' : r.cached + ' of 5 subjects are saved; the rest are read from the Sheet (this is normal if a subject is very large).'} The saved copy refreshes by itself whenever the bank changes.</p></div>`;
    } catch (err) { toast(errMsg(err)); } finally { b.disabled = false; b.textContent = '⚡ Speed check'; }
  });
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-backup]'); if (!b) return;
    b.disabled = true; b.textContent = 'Backing up… (up to a minute)';
    try { const r = await api('adminBackupNow', {}, 'staff'); if (!r.ok) { toast(r.msg); b.disabled = false; b.textContent = '💾 Back up now'; return; } toast('✅ Backup saved in your Drive'); if ($('upk')) $('upk').innerHTML = upkeepCard(r.upkeep); } catch (err) { toast(errMsg(err)); b.disabled = false; b.textContent = '💾 Back up now'; }
  });
  document.addEventListener('submit', async e => {
    const f = e.target.closest('[data-set]'); if (!f) return;
    e.preventDefault();
    try { const r = await api('adminSetting', { key: f.dataset.set, value: f.querySelector('input').value }, 'staff'); toast(r.ok ? '✅ Saved' : r.msg); if (r.ok) loadPub(); } catch (err) { toast(errMsg(err)); }
  });

  // ---------- phone notifications (OneSignal web push) ----------
  // The SDK only loads when a student taps "Turn on" (or already turned it on), so it costs no data for everyone else.
  const PUSH = { loading: null, os: null, who: null };
  const pushIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const pushHome = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const pushCan = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  function pushDevice() { const u = navigator.userAgent; return pushIOS() ? 'iPhone' : /android/i.test(u) ? 'Android' : /windows/i.test(u) ? 'Windows' : /mac/i.test(u) ? 'Mac' : 'Other'; }
  function pushLoad(appId) {
    if (PUSH.loading) return PUSH.loading;
    if (!appId || location.protocol !== 'https:' || !pushCan()) return Promise.resolve(null);
    PUSH.loading = new Promise(res => {
      let done = false; const fin = v => { if (!done) { done = true; res(v); } };
      window.OneSignalDeferred = window.OneSignalDeferred || [];
      window.OneSignalDeferred.push(async OS => {
        try { await OS.init({ appId, serviceWorkerPath: 'sw.js', serviceWorkerParam: { scope: '/' }, notifyButton: { enable: false } }); PUSH.os = OS; fin(OS); } catch (e) { fin(null); }
      });
      const sc = document.createElement('script'); sc.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js'; sc.defer = true; sc.onerror = () => fin(null);
      document.head.appendChild(sc); setTimeout(() => fin(null), 20000);
    });
    PUSH.loading.then(os => { if (!os) PUSH.loading = null; });
    return PUSH.loading;
  }
  async function pushLogin(os, id) { if (!os || !id || PUSH.who === id) return; try { await os.login(id); PUSH.who = id; } catch (e) { } }
  /** 'on' | 'off' | 'blocked' | 'ios' (iPhone needs the home-screen app first) | 'no' (not possible here) */
  function pushMode() {
    if (!S.me || !S.me.push || S.preview) return 'no';
    if (pushIOS() && !pushHome()) return 'ios';
    if (!pushCan()) return 'no';
    if (Notification.permission === 'denied') return 'blocked';
    return Notification.permission === 'granted' && store.get('pushOn', false) ? 'on' : 'off';
  }
  async function pushTurnOn(btn) {
    const p = S.me && S.me.push; if (!p) return;
    if (btn) { btn.disabled = true; btn.textContent = 'Turning on…'; }
    const os = await pushLoad(p.app);
    if (!os) { toast('Could not reach the notification service. Check your internet and try again.'); paintPush(); return; }
    await pushLogin(os, p.id);
    try { await os.Notifications.requestPermission(); } catch (e) { }
    if (Notification.permission === 'granted') {
      try { await os.User.PushSubscription.optIn(); } catch (e) { }
      store.set('pushOn', true); api('pushState', { on: true, device: pushDevice() }, 'member').catch(() => { });
      toast('Notifications are on. You will get them even when the app is closed.', 4500);
    } else if (Notification.permission === 'denied') toast('Notifications are blocked for PSA. See the steps to allow them.', 4500);
    paintPush();
  }
  async function pushTurnOff() {
    const p = S.me && S.me.push; const os = p ? await pushLoad(p.app) : null;
    try { if (os) await os.User.PushSubscription.optOut(); } catch (e) { }
    store.set('pushOn', false); api('pushState', { on: false, device: pushDevice() }, 'member').catch(() => { });
    toast('Notifications are off.'); paintPush();
  }
  /** On every app open: keep this phone linked to the student who is logged in. */
  async function pushKeep() {
    if (pushMode() !== 'on') return;
    const os = await pushLoad(S.me.push.app); await pushLogin(os, S.me.push.id);
  }
  function pushBlockedSteps() {
    $('modalH').textContent = 'Allow notifications for PSA';
    $('modalTxt').innerHTML = pushHome()
      ? '<ol class="steps"><li>Press and hold the <b>PSA</b> icon on your home screen, then tap <b>App info</b> (or the ⓘ).</li><li>Tap <b>Notifications</b> and switch them <b>on</b>.</li><li>Come back to PSA and tap <b>Turn on</b> again.</li></ol>'
      : '<ol class="steps"><li>Tap the <b>lock</b> or <b>ⓘ</b> icon beside the web address at the top.</li><li>Tap <b>Permissions</b> or <b>Site settings</b>, then <b>Notifications</b>, and choose <b>Allow</b>.</li><li>Reload PSA and tap <b>Turn on</b> again.</li></ol>';
    $('modalRow').innerHTML = '<button class="btn-or" type="button" data-close>OK, got it</button>';
    $('modal').classList.remove('hide');
  }
  function pushIosSteps() {
    $('modalH').textContent = 'Notifications on iPhone';
    $('modalTxt').innerHTML = '<p>iPhones only allow notifications from apps on the home screen. It takes 20 seconds:</p><ol class="steps"><li>Open PSA in <b>Safari</b>.</li><li>Tap the <b>Share</b> button (the square with an arrow pointing up).</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open PSA from the new icon, log in, and tap <b>Turn on</b>.</li></ol><p class="note">Needs iOS 16.4 or newer.</p>';
    $('modalRow').innerHTML = '<button class="btn-or" type="button" data-close>OK, got it</button>';
    $('modal').classList.remove('hide');
  }
  function pushCard() {
    const mode = pushMode(), me = meV();
    if (!me || mode === 'on' || mode === 'no') return '';
    if (Number(store.get('pushLater', 0)) > Date.now()) return '';
    const what = me.classActive ? 'Get class reminders before 7pm, mock alerts, results and new lessons the moment they are out.' : 'Get mock alerts, results, new lessons and your daily question the moment they are out.';
    const btn = mode === 'ios' ? '<button class="btn-or sm" type="button" data-push-ios>Show me how</button>' : mode === 'blocked' ? '<button class="btn-or sm" type="button" data-push-help>How to allow</button>' : '<button class="btn-or sm" type="button" data-push-on>Turn on</button>';
    return `<div class="pn-card"><span class="pn-ic">${icon('bell')}</span><div class="pn-tx"><b>${mode === 'blocked' ? 'Notifications are blocked' : 'Turn on notifications'}</b><p>${mode === 'blocked' ? 'You blocked PSA notifications on this phone, so class and mock reminders can\'t reach you.' : mode === 'ios' ? 'On iPhone, add PSA to your home screen first. ' + what : what}</p><div class="pn-row">${btn}<button class="lnk" type="button" data-push-later>Later</button></div></div></div>`;
  }
  function pushRow() {
    const mode = pushMode(); if (mode === 'no') return '';
    const sub = mode === 'on' ? 'On: class reminders, mocks and new lessons' : mode === 'blocked' ? 'Blocked on this phone. Tap to see how to allow' : mode === 'ios' ? 'Add PSA to your home screen first' : 'Off. Turn on to get reminders';
    const right = mode === 'on' || mode === 'off' ? `<label class="sw" onclick="event.stopPropagation()"><input type="checkbox" data-push-sw ${mode === 'on' ? 'checked' : ''} aria-label="Phone notifications"><i></i></label>` : '';
    return mrow('bell', 'c-or', 'Phone notifications', sub, mode === 'blocked' ? 'data-push-help' : mode === 'ios' ? 'data-push-ios' : 'data-push-row', right);
  }
  function paintPush() {
    const a = $('dPush'); if (a) a.innerHTML = pushCard();
    const r = $('mePush'); if (r) r.innerHTML = pushRow();
  }
  document.addEventListener('click', e => {
    const on = e.target.closest('[data-push-on]'); if (on) { pushTurnOn(on); return; }
    if (e.target.closest('[data-push-later]')) { store.set('pushLater', Date.now() + 5 * 86400000); paintPush(); return; }
    if (e.target.closest('[data-push-help]')) { pushBlockedSteps(); return; }
    if (e.target.closest('[data-push-ios]')) { pushIosSteps(); return; }
    if (e.target.closest('[data-push-row]')) { const m = pushMode(); if (m === 'on') pushTurnOff(); else if (m === 'off') pushTurnOn(); }
  });
  document.addEventListener('change', e => { const sw = e.target.closest('[data-push-sw]'); if (!sw) return; if (sw.checked) pushTurnOn(); else pushTurnOff(); });

  // ---------- Admin: phone notifications ----------
  const PUSH_LINKS = [['#dash', 'Home'], ['#timetable', 'Timetable'], ['#mock', 'PSA Mock'], ['#full', 'CBT mock'], ['#practice', 'Practice'], ['#library', 'Learn'], ['#notes', 'Notes'], ['#videos', 'Videos'], ['#news', 'JAMB news'], ['#join', 'Plans & payment']];
  async function drawPushAdmin() {
    const box = $('pushAdmin'); if (!box) return;
    let d; try { d = await api('adminPushStatus', {}, 'staff'); } catch (err) { box.innerHTML = `<h3 class="h3">Phone notifications</h3><p class="err">${esc(errMsg(err))}</p>`; return; }
    if (!$('pushAdmin')) return;
    if (!d.ok) { box.innerHTML = `<h3 class="h3">Phone notifications</h3><p class="err">${esc(d.msg)}</p>`; return; }
    S.pushAdmin = d;
    const mins = d.tickAt ? Math.round((d.now - d.tickAt) / 60000) : null, timerOk = mins != null && mins <= 20;
    const step = (ok, t, sub) => `<li class="${ok ? 'ok' : ''}"><span>${ok ? '✓' : '!'}</span><div><b>${t}</b><small>${sub}</small></div></li>`;
    const subjOpts = d.subjects.map(s => `<option value="CLASS_${esc(s.toUpperCase())}">${esc(s)} class students</option>`).join('');
    box.innerHTML = `<h3 class="h3">Phone notifications</h3>
      <p class="note">Messages that pop up on students' phones, even when PSA is closed. <b>${d.subs}</b> phone${d.subs === 1 ? ' has' : 's have'} turned them on so far.</p>
      <ol class="pn-steps">
        ${step(!!d.appId, 'OneSignal App ID', d.appId ? 'Saved' : 'Create a free OneSignal account and paste the App ID below (see READ-ME step 2).')}
        ${step(d.hasKey, 'Secret key in Apps Script', d.hasKey ? 'Saved in Script Properties' : 'Add ONESIGNAL_KEY in Apps Script → Project Settings → Script Properties. Never paste it in chat.')}
        ${step(timerOk, 'Automatic timer', timerOk ? 'Running · last ran ' + (mins < 1 ? 'just now' : mins + ' min ago') : mins == null ? 'Not started. In Apps Script, choose startTimers and press Run once.' : 'Stopped ' + mins + ' min ago. In Apps Script, run startTimers again.')}
      </ol>
      ${d.owner ? `<form class="setrow" id="pnApp"><label for="pnAppIn">OneSignal App ID</label><input id="pnAppIn" value="${esc(d.rawAppId)}" placeholder="e.g. 1a2b3c4d-0000-1111-2222-333344445555" autocomplete="off" spellcheck="false"><button class="btn-nv sm" type="submit">Save</button></form>` : ''}
      <div class="pn-test"><button type="button" class="btn-line sm" id="pnTest" ${d.ready ? '' : 'disabled'}>Turn on for this phone & send a test</button><span class="note" id="pnTestSt"></span></div>
      <div class="grid2 pn-grid" style="align-items:start">
        <div><h4 class="mhd">Automatic (they send themselves)</h4><div class="mgroup">${d.kinds.map(k => `<div class="mrow pn-k"><span class="mtx"><b>${esc(k.label)}</b><small>${esc(k.desc)}</small></span>${d.owner ? `<label class="sw"><input type="checkbox" data-pnk="${esc(k.key)}" ${k.on ? 'checked' : ''} aria-label="${esc(k.label)}"><i></i></label>` : `<em class="pn-on">${k.on ? 'On' : 'Off'}</em>`}</div>`).join('')}</div></div>
        <form id="pnSend"><h4 class="mhd">Send a message now</h4>
          <label class="f" for="pnTitle">Title</label><input id="pnTitle" maxlength="60" required placeholder="e.g. No Physics class tonight">
          <label class="f" for="pnBody">Message</label><textarea id="pnBody" rows="3" maxlength="180" required placeholder="e.g. It moves to tomorrow, 7pm. Same topic."></textarea>
          <label class="f" for="pnAud">Send to</label><select id="pnAud"><option value="ALL">Everyone with an account</option><option value="APP">App Access + Premium Class</option><option value="CLASS">Premium Class students</option>${subjOpts}</select>
          <label class="f" for="pnLink">When they tap it, open</label><select id="pnLink">${PUSH_LINKS.map(([h, t]) => `<option value="${h}">${esc(t)}</option>`).join('')}</select>
          <button class="btn-or" type="submit" style="margin-top:10px" ${d.ready ? '' : 'disabled'}>Send notification</button>
          ${d.ready ? '' : '<p class="note">Finish the setup steps above first.</p>'}
        </form>
      </div>
      <h4 class="mhd">Recently sent</h4>
      <div class="pn-log">${d.log.length ? d.log.map(l => `<div class="pn-l ${/^Failed/.test(l.status) ? 'bad' : ''}"><div><b>${esc(l.title)}</b><small>${esc(l.body)}</small></div><small class="pn-m">${l.time ? esc(fmtT(l.time)) : ''} · ${esc(l.aud || l.kind)} · ${l.count} ${l.count === 1 ? 'student' : 'students'} · ${esc(l.status)}${l.by && l.by !== 'auto' ? ' · by ' + esc(l.by) : ' · automatic'}</small></div>`).join('') : '<p class="note">Nothing sent yet.</p>'}</div>`;
  }
  document.addEventListener('submit', async e => {
    if (e.target.id === 'pnApp') {
      e.preventDefault();
      try { const r = await api('adminPushSettings', { appId: $('pnAppIn').value.trim() }, 'staff'); toast(r.ok ? 'Saved' : r.msg, 4000); if (r.ok) drawPushAdmin(); } catch (err) { toast(errMsg(err)); }
    }
    if (e.target.id === 'pnSend') {
      e.preventDefault();
      const title = $('pnTitle').value.trim(), body = $('pnBody').value.trim(), aud = $('pnAud'), link = $('pnLink').value;
      if (!title || !body) return;
      confirmBox('Send this notification?', `<b>${esc(title)}</b><br>${esc(body)}<br><br>To: ${esc(aud.options[aud.selectedIndex].text)}. It cannot be taken back once sent.`, 'Send now', async () => {
        try { const r = await api('adminPushSend', { title, body, audience: aud.value, hash: link }, 'staff'); if (!r.ok) { toast(r.msg, 5000); return; } toast(r.sent ? 'Sent to ' + r.sent + ' student' + (r.sent > 1 ? 's' : '') : (r.status || 'Nobody to send to'), 4500); drawPushAdmin(); } catch (err) { toast(errMsg(err)); }
      });
    }
  });
  document.addEventListener('change', async e => {
    const k = e.target.closest('[data-pnk]'); if (!k) return;
    try { const r = await api('adminPushSettings', { kind: k.dataset.pnk, on: k.checked }, 'staff'); if (!r.ok) { toast(r.msg); k.checked = !k.checked; } else toast(k.checked ? 'Turned on' : 'Turned off'); } catch (err) { toast(errMsg(err)); k.checked = !k.checked; }
  });
  document.addEventListener('click', async e => {
    const b = e.target.closest('#pnTest'); if (!b) return;
    const d = S.pushAdmin; if (!d || !d.appId) return;
    const st = $('pnTestSt'); b.disabled = true; st.textContent = 'Connecting this phone…';
    if (pushIOS() && !pushHome()) { st.textContent = 'On iPhone, add PSA to the home screen first.'; b.disabled = false; return; }
    const os = await pushLoad(d.appId);
    if (!os) { st.textContent = 'Could not reach OneSignal from here. Try on your phone, in Chrome.'; b.disabled = false; return; }
    PUSH.who = null; await pushLogin(os, d.staffPush);
    try { await os.Notifications.requestPermission(); } catch (x) { }
    if (Notification.permission !== 'granted') { st.textContent = 'Notifications were not allowed on this phone.'; b.disabled = false; return; }
    try { await os.User.PushSubscription.optIn(); } catch (x) { }
    st.textContent = 'Sending…'; await new Promise(z => setTimeout(z, 2500));
    try { const r = await api('adminPushTest', {}, 'staff'); st.textContent = r.ok ? r.msg : r.msg; } catch (err) { st.textContent = errMsg(err); }
    b.disabled = false; drawPushAdmin();
  });
  // ---------- Wounds to Wings (2027 UTME novel study guide, a separate paid item) ----------
  const WG = { d: null, view: 'list', n: 0, qs: [], ans: {}, done: false, loading: false };
  const wgBest = () => store.get('wingsBest', {});
  async function drawWings(force) {
    const box = $('wgBox'); if (!box) return;
    if (!WG.d || force || !WG.d.owned) {
      if (!WG.d) box.innerHTML = '<p class="note" style="padding:24px 0">Opening Wounds to Wings…</p>';
      try { const d = await api('wings', {}, 'member'); if (!d.ok) { box.innerHTML = `<div class="card"><p>${esc(d.msg || 'Wounds to Wings is coming soon.')}</p></div>`; return; } WG.d = d; }
      catch (err) { box.innerHTML = `<p class="err">${esc(errMsg(err))}</p>`; return; }
    }
    paintWings();
  }
  function wgHero(d) {
    const best = wgBest(), tried = Object.keys(best).length, nq = d.chapters.reduce((a, c) => a + (c.questions ? c.questions.length : c.q || 0), 0);
    return `<div class="wg-hero"><div class="wg-cover" aria-hidden="true"><b>WOUNDS<br>TO<br>WINGS</b><small>${esc(d.book.author || '')}</small></div>
      <div class="wg-ht"><small>2027 UTME novel · Use of English</small><h2>${esc(d.book.title)}</h2>${d.book.subtitle ? `<p class="wg-sub">${esc(d.book.subtitle)}</p>` : ''}
      <p class="wg-meta">${d.chapters.length} chapter summaries · ${nq} MCQs with answers${d.owned ? ` · ${tried} of ${d.chapters.length} tested` : ''}</p>
      ${d.owned ? '' : `<button class="btn-or" type="button" data-wg-buy>Get the study guide · ${naira(d.price)}</button>`}</div></div>`;
  }
  function paintWings() {
    const d = WG.d, box = $('wgBox'); if (!d || !box) return;
    const best = wgBest();
    if (!d.owned) {
      const c1 = d.chapters[0];
      box.innerHTML = wgHero(d) + `<h4 class="mhd">About the book</h4><div class="card wg-txt">${d.book.about.map(p => `<p>${esc(p)}</p>`).join('')}</div>
        ${c1 && c1.preview && c1.preview.length ? `<h4 class="mhd">Free preview · Chapter 1</h4><div class="card wg-txt"><p>${esc(c1.preview[0])}</p><p class="note">The full summaries and all the tests open when you get the guide.</p></div>` : ''}
        <h4 class="mhd">What's inside</h4><div class="mgroup">${d.chapters.map(c => `<div class="mrow wg-row lockd"><span class="wg-n">${c.n}</span><span class="mtx"><b>${esc(c.title)}</b><small>Summary + ${c.q} MCQs</small></span><span class="mic c-nv">${icon('lock')}</span></div>`).join('')}</div>
        <button class="btn-or wg-wide" type="button" data-wg-buy>Get the study guide · ${naira(d.price)}</button>`;
      return;
    }
    if (WG.view === 'ch') {
      const c = d.chapters.find(x => x.n === WG.n); if (!c) { WG.view = 'list'; return paintWings(); }
      box.innerHTML = `<button class="wg-back" type="button" data-wg-list>‹ All chapters</button>
        <div class="wg-chh"><small>Chapter ${c.n}</small><h2>${esc(c.title)}</h2></div>
        <div class="wg-seg" role="tablist"><button type="button" class="on" role="tab" aria-selected="true">Summary</button><button type="button" role="tab" aria-selected="false" data-wg-test="${c.n}">MCQ test · ${c.questions.length}</button></div>
        <div class="card wg-txt">${c.summary.map(p => `<p>${esc(p)}</p>`).join('')}</div>
        ${c.lessons.length ? `<h4 class="mhd">Key lessons</h4><div class="card wg-les"><ul>${c.lessons.map(l => `<li>${esc(l)}</li>`).join('')}</ul></div>` : ''}
        <button class="btn-or wg-wide" type="button" data-wg-test="${c.n}">Done reading? Take the ${c.questions.length} MCQs</button>
        ${best[c.n] != null ? `<p class="note wg-c">Your best: ${best[c.n]} / ${c.questions.length}</p>` : ''}
        <div class="wg-nav">${c.n > 1 ? `<button class="btn-line sm" type="button" data-wg-ch="${c.n - 1}">‹ Chapter ${c.n - 1}</button>` : '<span></span>'}${d.chapters.some(x => x.n === c.n + 1) ? `<button class="btn-line sm" type="button" data-wg-ch="${c.n + 1}">Chapter ${c.n + 1} ›</button>` : ''}</div>`;
      return;
    }
    if (WG.view === 'test') {
      const total = WG.qs.length, answered = Object.keys(WG.ans).length, right = WG.qs.filter((q, i) => WG.ans[i] === q.a).length;
      const title = WG.n ? 'Chapter ' + WG.n + ' test' : 'Mixed test · all chapters';
      box.innerHTML = `<button class="wg-back" type="button" data-wg-${WG.n ? 'ch="' + WG.n + '"' : 'list'}>‹ ${WG.n ? 'Back to the summary' : 'All chapters'}</button>
        <div class="wg-chh"><small>${esc(title)}</small><h2>${WG.done ? 'Your score: ' + right + ' / ' + total : 'Answer all ' + total + ' questions'}</h2></div>
        ${WG.n ? `<div class="wg-seg" role="tablist"><button type="button" role="tab" aria-selected="false" data-wg-ch="${WG.n}">Summary</button><button type="button" class="on" role="tab" aria-selected="true">MCQ test · ${total}</button></div>` : ''}
        ${WG.done ? `<div class="wg-score ${right / total >= 0.7 ? 'good' : right / total >= 0.5 ? 'mid' : 'low'}"><b>${Math.round(right / total * 100)}%</b><span>${right / total >= 0.7 ? 'Well done. You know this chapter.' : right / total >= 0.5 ? 'Good try. Read the summary again and retake it.' : 'Read the summary again, then try once more.'}</span></div>` : ''}
        <div class="wg-qs">${WG.qs.map((q, i) => {
          const mine = WG.ans[i];
          return `<div class="wg-q ${WG.done ? (mine === q.a ? 'ok' : 'bad') : ''}"><p class="wg-qt"><span>${i + 1}.</span> ${esc(q.q)}</p><div class="wg-os">${q.o.map((o, j) => {
            const cls = WG.done ? (j === q.a ? 'right' : j === mine ? 'wrong' : '') : (j === mine ? 'sel' : '');
            return `<button type="button" class="wg-o ${cls}" data-wg-a="${i}:${j}" ${WG.done ? 'disabled' : ''} aria-pressed="${j === mine}"><em>${'ABCDE'[j]}</em>${esc(o)}</button>`;
          }).join('')}</div>${WG.done ? `<p class="wg-ex"><b>${mine === q.a ? 'Correct.' : mine == null ? 'Not answered. ' + 'The answer is ' + 'ABCDE'[q.a] + '.' : 'The answer is ' + 'ABCDE'[q.a] + '.'}</b> ${esc(q.e || '')}</p>` : ''}</div>`;
        }).join('')}</div>
        ${WG.done ? `<div class="wg-nav"><button class="btn-line" type="button" data-wg-retry>Try again</button>${WG.n && d.chapters.some(x => x.n === WG.n + 1) ? `<button class="btn-or" type="button" data-wg-ch="${WG.n + 1}">Next chapter ›</button>` : `<button class="btn-or" type="button" data-wg-list>All chapters</button>`}</div>`
          : `<div class="wg-submit"><span>${answered} of ${total} answered</span><button class="btn-or" type="button" data-wg-submit>Submit and see my score</button></div>`}`;
      return;
    }
    if (WG.view === 'chars') {
      box.innerHTML = `<button class="wg-back" type="button" data-wg-list>‹ All chapters</button><div class="wg-chh"><small>Who is who</small><h2>Characters</h2></div>
        <div class="mgroup">${d.book.characters.map(c => `<div class="mrow"><span class="mtx"><b>${esc(c[0])}</b><small>${esc(c[1])}</small></span></div>`).join('')}</div>`;
      return;
    }
    box.innerHTML = wgHero(d) + `<div class="wg-tools"><button class="wg-tool" type="button" data-wg-mixed><span class="mic c-or">${icon('target')}</span><b>Mixed MCQ test</b><small>30 questions from all chapters</small></button><button class="wg-tool" type="button" data-wg-chars><span class="mic c-bl">${icon('user')}</span><b>Characters</b><small>Who is who in the novel</small></button></div>
      <h4 class="mhd">Chapters</h4><div class="mgroup">${d.chapters.map(c => `<button class="mrow wg-row" type="button" data-wg-ch="${c.n}"><span class="wg-n">${c.n}</span><span class="mtx"><b>${esc(c.title)}</b><small>${best[c.n] != null ? 'MCQ best: ' + best[c.n] + ' / ' + c.questions.length : 'Summary + ' + c.questions.length + ' MCQs'}</small></span>${best[c.n] != null ? `<em class="wg-b ${best[c.n] / c.questions.length >= 0.7 ? 'good' : ''}">${Math.round(best[c.n] / c.questions.length * 100)}%</em>` : '<span class="chev">›</span>'}</button>`).join('')}</div>
      <h4 class="mhd">About the book</h4><div class="card wg-txt">${d.book.about.map(p => `<p>${esc(p)}</p>`).join('')}</div>`;
  }
  function wgStart(n) {
    const d = WG.d, mix = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
    WG.n = n; WG.ans = {}; WG.done = false; WG.view = 'test';
    WG.qs = n ? mix(d.chapters.find(c => c.n === n).questions) : mix(d.chapters.flatMap(c => c.questions)).slice(0, 30);
    paintWings(); window.scrollTo(0, 0);
  }
  $('wgBox') && $('wgBox').addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.hasAttribute('data-wg-buy')) { S.joinItem = 'WINGS'; S.plan = 'WINGS'; store.set('lastPay', null); location.hash = '#join'; return; }
    if (t.hasAttribute('data-wg-list')) { WG.view = 'list'; paintWings(); window.scrollTo(0, 0); return; }
    if (t.hasAttribute('data-wg-chars')) { WG.view = 'chars'; paintWings(); window.scrollTo(0, 0); return; }
    if (t.hasAttribute('data-wg-mixed')) { wgStart(0); return; }
    if (t.dataset.wgCh) { WG.view = 'ch'; WG.n = Number(t.dataset.wgCh); paintWings(); window.scrollTo(0, 0); return; }
    if (t.dataset.wgTest) { wgStart(Number(t.dataset.wgTest)); return; }
    if (t.hasAttribute('data-wg-retry')) { wgStart(WG.n); return; }
    if (t.dataset.wgA && !WG.done) { const [i, j] = t.dataset.wgA.split(':').map(Number); WG.ans[i] = j; const y = window.scrollY; paintWings(); window.scrollTo(0, y); return; }
    if (t.hasAttribute('data-wg-submit')) {
      const left = WG.qs.length - Object.keys(WG.ans).length;
      const finish = () => {
        WG.done = true; const right = WG.qs.filter((q, i) => WG.ans[i] === q.a).length;
        if (WG.n) { const b = wgBest(); if (b[WG.n] == null || right > b[WG.n]) { b[WG.n] = right; store.set('wingsBest', b); } }
        paintWings(); window.scrollTo(0, 0);
      };
      if (left > 0) confirmBox('Submit now?', `You have ${left} question${left > 1 ? 's' : ''} not answered. They will count as wrong.`, 'Submit', finish); else finish();
    }
  });
  // Admin → Learn: upload the content file and see sales
  async function drawWingsAdmin() {
    const box = $('wingsAdmin'); if (!box) return;
    let d; try { d = await api('adminWingsStatus', {}, 'staff'); } catch (err) { box.innerHTML = `<h3 class="h3">Wounds to Wings</h3><p class="err">${esc(errMsg(err))}</p>`; return; }
    if (!$('wingsAdmin') || !d.ok) return;
    box.innerHTML = `<h3 class="h3">Wounds to Wings</h3><p class="note">The 2027 UTME novel study guide, sold on its own (not part of App Access). ${d.chapters ? `<b>${d.chapters} chapters, ${d.questions} questions</b> are in the app.` : '<b>No content yet.</b> Upload the content file below.'}</p>
      <p>${d.price ? `Price: <b>${naira(d.price)}</b>` : '<b>No price set yet</b>, so students can see it but cannot buy it.'} Change the price in Settings → "Wounds to Wings study guide". · Sold: <b>${d.sold}</b></p>
      <label class="f" for="wgFile">Content file (wounds-to-wings.json)</label><input id="wgFile" type="file" accept=".json,application/json">
      <button class="btn-nv sm" type="button" id="wgUp" style="margin-top:8px">Upload content</button><span class="note" id="wgUpSt"></span>`;
    $('wgUp').onclick = async () => {
      const f = $('wgFile').files[0], st = $('wgUpSt'); if (!f) { st.textContent = ' Pick the file first.'; return; }
      st.textContent = ' Uploading…';
      try { const txt = await f.text(); const r = await api('adminWingsUpload', { book: txt }, 'staff'); st.textContent = r.ok ? ' Done: ' + r.chapters + ' chapters are in the app.' : ' ' + r.msg; if (r.ok) { WG.d = null; loadPub(); setTimeout(drawWingsAdmin, 800); } } catch (err) { st.textContent = ' ' + errMsg(err); }
    };
  }
  // ---------- footer & start ----------
  $('foot').innerHTML = `<b>Perpetual Success Academy</b><br>${Object.values(C.contacts).map(c => `${esc(c.name)} (${esc(c.role)}): <a href="${wa(c.phone)}" target="_blank" rel="noopener">${esc(showPhone(c.phone))}</a>`).join('<br>')}<br><a href="${esc(C.youtube)}" target="_blank" rel="noopener">YouTube</a> · <a href="#terms">Terms &amp; Privacy</a> · <a href="#staff">Staff</a>`;
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });

  // ---------- install the app (home-screen icon) ----------
  let installEvt = null;
  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function installBar() {
    if (isStandalone() || store.get('installed') || store.get('installHide')) return '';
    return `<div class="install"><img src="icon-192.png" alt="" width="44" height="44"><span><b>Get the PSA app</b>Opens full screen from your home screen.</span><button class="btn-or sm" type="button" data-install>📲 Install</button><button class="ix" type="button" data-install-x aria-label="Hide this">✕</button></div>`;
  }
  function refreshInstall() { document.querySelectorAll('[data-install-slot]').forEach(el => { el.innerHTML = installBar(); }); }
  function installSteps() {
    const ios = isIOS();
    $('modalH').textContent = 'Add PSA to your home screen';
    $('modalTxt').innerHTML = ios
      ? '<ol class="steps"><li>Open this page in <b>Safari</b>.</li><li>Tap the <b>Share</b> button (the square with an arrow pointing up).</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol>'
      : '<ol class="steps"><li>Open this page in <b>Chrome</b>.</li><li>Tap the <b>⋮</b> menu at the top right.</li><li>Tap <b>Install app</b> or <b>Add to Home screen</b>, then <b>Install</b>.</li></ol>';
    $('modalRow').innerHTML = '<button class="btn-or" type="button" data-close>OK, got it</button>';
    $('modal').classList.remove('hide');
  }
  async function doInstall() {
    if (!installEvt) { installSteps(); return; }
    installEvt.prompt();
    try { const r = await installEvt.userChoice; if (r && r.outcome === 'accepted') store.set('installed', 1); } catch (e) { }
    installEvt = null; refreshInstall();
  }
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; refreshInstall(); });
  window.addEventListener('appinstalled', () => { installEvt = null; store.set('installed', 1); refreshInstall(); toast('✅ PSA is now on your home screen.'); });
  document.addEventListener('click', e => {
    if (e.target.closest('[data-install]')) { doInstall(); return; }
    if (e.target.closest('[data-install-x]')) { store.set('installHide', 1); refreshInstall(); toast('Hidden. You can still install PSA from your browser menu.'); }
  });
  refreshInstall();
  drawNav(); route();
  loadPub().then(() => { const p = (location.hash || '#home').slice(1); if (p === 'home' || p === '') drawHome(); drawBanners(p); });
  setInterval(() => drawBanners((location.hash || '#home').slice(1)), 60000);
})();
