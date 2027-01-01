/**
 * PERPETUAL SUCCESS ACADEMY: app backend (Google Apps Script)
 * ------------------------------------------------------------
 * 1. Open your PSA Google Sheet > Extensions > Apps Script.
 * 2. Delete what is there, paste this whole file, save.
 * 3. Choose the function "setup" at the top and press Run (allow the permissions).
 * 4. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone. Copy the link.
 * The SETUP GUIDE explains every step with pictures in words.
 */

const TZ = 'Africa/Lagos';
const VERSION = '3.0';

const TABS = {
  Members: ['ID', 'Type', 'Name', 'Phone', 'PIN', 'Subjects', 'ClassExpiry', 'AppExpiry', 'Avatar', 'Badge', 'Active', 'Joined', 'Email', 'PassHash', 'Salt'],
  Payments: ['Time', 'Name', 'Phone', 'Item', 'Months', 'Amount', 'Subjects', 'Approved', 'Status', 'Claim', 'Ref', 'Method', 'Email'],
  Staff: ['StaffID', 'Name', 'Role', 'Subject', 'PIN'],
  Roles: ['Role', 'Name', 'Perms'],
  Sessions: ['SessionID', 'Date', 'Subject', 'Slot', 'Code', 'StaffID', 'StartedAt', 'ClosesAt'],
  Attendance: ['Time', 'MemberID', 'Name', 'Subject', 'SessionID', 'Date', 'Slot'],
  Questions: ['QID', 'Subject', 'Topic', 'Level', 'Question', 'A', 'B', 'C', 'D', 'Answer', 'Explanation', 'Image', 'Status', 'Passage'],
  Mocks: ['MockID', 'Title', 'Opens', 'Closes', 'ResultsAt', 'PerSubject', 'Minutes', 'Audience', 'Deadline'],
  MockQuestions: ['MockID', 'QID', 'Subject', 'Question', 'A', 'B', 'C', 'D', 'Answer', 'Explanation', 'Image', 'StaffID', 'Updated', 'Topic'],
  Attempts: ['MockID', 'MemberID', 'Name', 'Subjects', 'StartedAt', 'EndsAt', 'SubmittedAt', 'Paper', 'Answers', 'Scores', 'Total'],
  Results: ['Time', 'MemberID', 'Name', 'Mode', 'Title', 'Subjects', 'Scores', 'Total'],
  Books: ['BookID', 'Title', 'Price', 'Description', 'Cover', 'FileURL', 'Status', 'Sample', 'FileID', 'SampleID', 'Series', 'Subject', 'BookNo', 'Pages', 'Updated', 'Contents'],
  Purchases: ['Time', 'MemberID', 'Phone', 'BookID'],
  Videos: ['Time', 'Title', 'URL', 'Audience', 'FileID', 'Size'],
  Comments: ['Time', 'CID', 'VideoID', 'MemberID', 'Name', 'Text', 'Hidden', 'Staff'],
  Challenge: ['Week', 'MemberID', 'Name', 'StartedAt', 'SubmittedAt', 'Answers', 'Score', 'Secs'],
  WarRooms: ['RoomID', 'Created', 'Host', 'Subjects', 'Count', 'Closes', 'QIDs', 'Device'],
  WarPlayers: ['RoomID', 'PlayerID', 'Name', 'Joined', 'StartedAt', 'SubmittedAt', 'Answers', 'Correct', 'Secs'],
  News: ['Time', 'Title', 'Body'],
  AutoNews: ['Key', 'Time', 'Title', 'Source', 'Link', 'Hidden'],
  Banners: ['ID', 'Time', 'Title', 'Text', 'Link', 'Until', 'Color'],
  Notes: ['NID', 'Subject', 'Topic', 'Title', 'Body', 'Updated', 'Free'],
  Timetable: ['ID', 'Day', 'Slot', 'Subject', 'Tutor', 'Topic'],
  PracticeLog: ['Time', 'MemberID', 'Name', 'Week', 'Answered', 'Correct'],
  PracticeTotals: ['MemberID', 'Name', 'Answered', 'Correct', 'Updated'],
  Messages: ['Date', 'Type', 'Text'],
  Reports: ['Time', 'QID', 'MemberID', 'Note', 'Status', 'Reason', 'Where', 'Subject'],
  PinRequests: ['Time', 'MemberID', 'Name', 'Phone', 'Typed', 'Status'],
  AccessLog: ['Time', 'MemberID', 'Name', 'Change', 'By'],
  Settings: ['Key', 'Value']
};

const DEFAULT_SETTINGS = [
  ['reg_year', '2027'],
  ['utme_start', '2027-03-15'],
  ['utme_end', '2027-03-25'],
  ['jamb_mock', '2027-02-20'],
  ['price_app', '2000'],
  ['price_note', '2000'],
  ['price_app_premium', '2000'],
  ['price_class', '6000'],
  ['price_class_2', '11000'],
  ['price_class_3', '16000'],
  ['paystack_pk', ''],
  ['reg_start', ''],
  ['reg_end', '']
];

const DEFAULT_STAFF = [
  ['FELIX', 'Mr. Felix', 'TUTOR', 'Chemistry'],
  ['SAMUEL', 'Mr. Samuel', 'TUTOR', 'Mathematics'],
  ['AYODELE', 'Mr. Ayodele', 'TUTOR', 'Physics'],
  ['PRINCE', 'Mr. Prince', 'TUTOR', 'Biology'],
  ['AISHAT', 'Miss Aishat', 'TUTOR', 'English'],
  ['CEO', 'Perpetual Success', 'OWNER', ''],
  ['FAVOUR', 'Mr. Favour', 'ADMIN', '']
];

const SUBJECTS = ['English', 'Mathematics', 'Physics', 'Chemistry', 'Biology'];
const SLOTS = ['7pm – 9pm', '9pm – 11pm'];
const CHECKIN_MINUTES = 15;

/* ============================== SETUP ============================== */

function setup() {
  const ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone(TZ);
  Object.keys(TABS).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.appendRow(TABS[name]);
      sh.getRange(1, 1, 1, TABS[name].length).setFontWeight('bold').setBackground('#f7580e').setFontColor('#ffffff');
      sh.setFrozenRows(1);
    }
  });
  // text columns, so Sheets never turns PINs, phones or reg numbers into numbers
  textCols_('Members', ['ID', 'Phone', 'PIN', 'Subjects']);
  textCols_('Payments', ['Phone', 'Subjects', 'Claim']);
  textCols_('Staff', ['PIN']);
  textCols_('Sessions', ['Code']);
  // the tick box Miss Dumsie uses to approve payments
  const pay = ss.getSheetByName('Payments');
  const col = TABS.Payments.indexOf('Approved') + 1;
  pay.getRange(2, col, 2000, 1).insertCheckboxes();
  // settings
  const st = ss.getSheetByName('Settings');
  const have = st.getDataRange().getValues().map(r => String(r[0]));
  DEFAULT_SETTINGS.forEach(r => { if (have.indexOf(r[0]) < 0) st.appendRow(r); });
  // staff with fresh PINs
  const sf = ss.getSheetByName('Staff');
  const ids = sf.getDataRange().getValues().map(r => String(r[0]));
  DEFAULT_STAFF.forEach(r => { if (ids.indexOf(r[0]) < 0) sf.appendRow([r[0], r[1], r[2], r[3], randDigits_(6)]); });
  // the secret that signs logins
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SECRET')) props.setProperty('SECRET', Utilities.getUuid() + Utilities.getUuid());
  // a first biweekly mock, the coming Sunday (or the one after if today is Sunday)
  const mk = ss.getSheetByName('Mocks');
  if (mk.getLastRow() < 2) {
    const d = lagosNow_();
    let add = (7 - d.getUTCDay()) % 7; if (add === 0) add = 7;
    const day = new Date(d.getTime() + add * 86400000);
    const ymd = Utilities.formatDate(day, 'UTC', 'yyyy-MM-dd');
    newMockRow_(mk, ymd, 'PSA Mock 1');
  }
  return 'Setup done';
}

function textCols_(tab, names) {
  const sh = SpreadsheetApp.getActive().getSheetByName(tab);
  room_(sh, Math.max(3000, sh.getLastRow() + 1000));
  const n = sh.getMaxRows();
  names.forEach(h => {
    const c = TABS[tab].indexOf(h) + 1;
    if (c > 0) sh.getRange(1, c, n, 1).setNumberFormat('@');
  });
}
/** Makes sure the tab has at least `last` rows, so writes below row 1000 never fail. */
function room_(sh, last) {
  const have = sh.getMaxRows();
  if (have < last) sh.insertRowsAfter(have, last - have);
}

function newMockRow_(sh, ymd, title) {
  const opens = lagosDate_(ymd, '15:00');
  const deadline = new Date(lagosDate_(ymd, '23:00').getTime() - 2 * 86400000); // Friday 11pm
  sh.appendRow([newId_('M'), title, opens, lagosDate_(ymd, '21:00'), lagosDate_(ymd, '23:00'), 15, 30, 'PREMIUM', deadline]);
}

/* ============================== HELPERS ============================== */

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function randDigits_(n) { let s = ''; for (let i = 0; i < n; i++) s += Math.floor(Math.random() * 10); return s; }
function newId_(p) { return p + Utilities.formatDate(new Date(), TZ, 'yyMMdd') + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase(); }
function phoneKey_(p) { const d = String(p || '').replace(/\D/g, ''); return d.slice(-10); }
function lagosNow_() { return new Date(Date.now() + 3600000); } // wall clock in Lagos, read with getUTC*
function lagosDate_(ymd, hm) { return new Date(ymd + 'T' + (hm || '00:00') + ':00+01:00'); }
function ymd_(d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); }
function today_() { return ymd_(new Date()); }
function asDate_(v) {
  if (v instanceof Date) return v;
  if (v === '' || v == null) return null;
  const s = String(v).trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}:\d{2}))?/);
  if (m) return lagosDate_(m[1], m[2] ? (m[2].length === 4 ? '0' + m[2] : m[2]) : '00:00');
  const d = new Date(s); return isNaN(d) ? null : d;
}
function asYmd_(v) { const d = asDate_(v); return d ? ymd_(d) : ''; }
function endOfDay_(v) { const y = asYmd_(v); return y ? lagosDate_(y, '23:59') : null; }
function addMonths_(fromYmd, n) {
  const p = fromYmd.split('-').map(Number);
  const d = new Date(Date.UTC(p[0], p[1] - 1 + n, p[2]));
  if (d.getUTCDate() !== p[2]) d.setUTCDate(0); // 31 Jan + 1 month = 28/29 Feb
  return Utilities.formatDate(d, 'UTC', 'yyyy-MM-dd');
}
function active_(expiry) { const e = endOfDay_(expiry); return !!e && e.getTime() >= Date.now(); }
function hash_(s) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s))); }
function shuffle_(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function clean_(s, n) { return String(s == null ? '' : s).slice(0, n || 500); }
/** A question picture: a link, or a small built-in diagram (data:image/...;base64,...). */
function img_(s) { s = String(s == null ? '' : s).trim(); return /^data:image\/(svg\+xml|png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(s) ? s.slice(0, 45000) : s.slice(0, 400); }

/** A tab as rows of objects. rows[i]._r is the sheet row number. */
function tab_(name) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  const vals = sh.getDataRange().getValues();
  const head = vals[0].map(String);
  const rows = [];
  for (let i = 1; i < vals.length; i++) {
    if (vals[i].every(v => v === '' || v === false)) continue;
    const o = { _r: i + 1 };
    head.forEach((h, j) => o[h] = vals[i][j]);
    rows.push(o);
  }
  return { sh, head, rows };
}
/** Makes a tab (with its header row) if it doesn't exist yet, so new features need no setup. */
function ensureTab_(name) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(TABS[name]);
    sh.getRange(1, 1, 1, TABS[name].length).setFontWeight('bold').setBackground('#f7580e').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  }
  return sh;
}
function setCell_(t, row, col, val) { t.sh.getRange(row._r, t.head.indexOf(col) + 1).setValue(val); row[col] = val; }
/** Writes after the last row that has something in column A (tick boxes further down don't count). */
function nextRow_(sh) {
  const n = sh.getLastRow();
  if (n < 2) return 2;
  const col = sh.getRange(1, 1, n, 1).getValues();
  let last = 1;
  for (let i = col.length - 1; i >= 0; i--) { if (col[i][0] !== '' && col[i][0] !== null) { last = i + 1; break; } }
  return last + 1;
}
function append_(name, obj) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  const row = TABS[name].map(h => obj[h] === undefined ? '' : obj[h]);
  const r = nextRow_(sh); room_(sh, r + 50);
  sh.getRange(r, 1, 1, row.length).setValues([row]);
}

function settings_() {
  const out = {};
  tab_('Settings').rows.forEach(r => { out[String(r.Key)] = r.Value instanceof Date ? ymd_(r.Value) : String(r.Value); });
  DEFAULT_SETTINGS.forEach(d => { if (out[d[0]] == null || out[d[0]] === '') out[d[0]] = d[1]; });
  return out;
}

/* ============================== LOGIN TOKENS ============================== */

function secret_() { return PropertiesService.getScriptProperties().getProperty('SECRET') || 'psa'; }
function sign_(payload) {
  const body = Utilities.base64EncodeWebSafe(JSON.stringify(payload));
  const sig = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(body, secret_()));
  return body + '.' + sig;
}
/** A short fingerprint of a staff PIN, kept in the login token: when the PIN changes, old logins stop working. */
function pinMark_(pin) { return hash_('pin:' + String(pin)).slice(0, 12); }
function verify_(token) {
  if (!token) return null;
  const parts = String(token).split('.');
  if (parts.length !== 2) return null;
  const sig = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(parts[0], secret_()));
  if (sig !== parts[1]) return null;
  try {
    const p = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString());
    if (!p.x || p.x < Date.now()) return null;
    return p;
  } catch (e) { return null; }
}
function tooManyTries_(id) {
  const c = CacheService.getScriptCache(), k = 'fail_' + id, n = Number(c.get(k) || 0);
  return n >= 8;
}
function failTry_(id) {
  const c = CacheService.getScriptCache(), k = 'fail_' + id;
  c.put(k, String(Number(c.get(k) || 0) + 1), 900);
}

/* ============================== MEMBERS ============================== */

function findMember_(t, idOrPhone) {
  const q = String(idOrPhone || '').trim().toUpperCase();
  const pk = phoneKey_(q);
  return t.rows.find(r => String(r.ID).toUpperCase() === q) ||
    (pk.length === 10 ? t.rows.find(r => phoneKey_(r.Phone) === pk) : null) || null;
}
function nextRegNo_(t) {
  let year = String(settings_().reg_year || '2027');
  if (year.length === 2) year = '20' + year;
  let max = 0; // numbering starts again at 0001 for each new set (year)
  t.rows.forEach(r => { const m = String(r.ID).match(/^PSA\/(?:UTME\/)?(\d+)\/(\d+)$/); if (m && (m[1] === year || '20' + m[1] === year)) max = Math.max(max, Number(m[2])); });
  return 'PSA/UTME/' + year + '/' + String(max + 1).padStart(4, '0');
}
/** A reg number as PSA writes it, e.g. PSA/UTME/2027/0045 (or PSA/2027/0045). Returns '' if it doesn't look like one. */
function regNo_(v) { const s = String(v || '').trim().toUpperCase().replace(/\s+/g, ''); return /^PSA\/(UTME\/)?\d{2,4}\/\d{1,6}$/.test(s) ? s : ''; }
const SUB_SHORT_ = { eng: 'English', english: 'English', maths: 'Mathematics', math: 'Mathematics', mth: 'Mathematics', mathematics: 'Mathematics', phy: 'Physics', physics: 'Physics', chem: 'Chemistry', che: 'Chemistry', chm: 'Chemistry', chemistry: 'Chemistry', bio: 'Biology', biology: 'Biology' };
function subjectsOf_(v) { return String(v || '').split(/[,;\/|]+/).map(x => SUB_SHORT_[x.trim().toLowerCase()] || x.trim()).filter(x => SUBJECTS.indexOf(x) >= 0).filter((x, i, a) => a.indexOf(x) === i); }
function memberView_(m) {
  const isPrem = String(m.Type).toUpperCase() === 'PREMIUM';
  return {
    id: String(m.ID), type: String(m.Type).toUpperCase(), name: String(m.Name), phone: String(m.Phone),
    subjects: String(m.Subjects || '').split(',').map(s => s.trim()).filter(String),
    classExpiry: asYmd_(m.ClassExpiry), appExpiry: asYmd_(m.AppExpiry),
    classActive: isPrem && active_(m.ClassExpiry), appActive: active_(m.AppExpiry),
    avatar: String(m.Avatar || ''), badge: String(m.Badge || ''), joined: asYmd_(m.Joined),
    email: String(m.Email || ''), hasPassword: !!String(m.PassHash || '')
  };
}
function blocked_(m) { return String(m.Active).toUpperCase() === 'NO'; }

/** When someone types a new student's name in Members, give them a reg number and PIN. */
function onEdit(e) {
  try {
    const sh = e.range.getSheet(), name = sh.getName();
    if (name === 'Payments') { processPayments_(); return; }
    if (name === 'Questions') { bankChanged_(); return; }
    if (name === 'Staff' && e.range.getRow() >= 2) {
      const st = tab_('Staff'), r = st.rows.find(x => x._r === e.range.getRow());
      if (r && String(r.Name || '').trim()) {
        if (!String(r.StaffID || '').trim()) setCell_(st, r, 'StaffID', String(r.Name).replace(/^(mr|mrs|miss|ms|dr)\.?\s+/i, '').split(/\s+/)[0].toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20));
        if (!String(r.Role || '').trim()) setCell_(st, r, 'Role', 'TUTOR');
        if (!String(r.PIN || '').trim()) setCell_(st, r, 'PIN', randDigits_(6));
      }
      return;
    }
    if (name !== 'Members' || e.range.getRow() < 2) return;
    const t = tab_('Members');
    const row = t.rows.find(r => r._r === e.range.getRow());
    if (!row || !row.Name || row.ID) return;
    const type = String(row.Type || 'PREMIUM').toUpperCase();
    setCell_(t, row, 'Type', type);
    setCell_(t, row, 'ID', type === 'PREMIUM' ? nextRegNo_(t) : phoneKey_(row.Phone));
    if (!row.PIN) setCell_(t, row, 'PIN', randDigits_(4));
    if (!row.Active) setCell_(t, row, 'Active', 'YES');
    if (!row.Joined) setCell_(t, row, 'Joined', today_());
  } catch (err) { }
}

/* ============================== PAYMENTS ============================== */

const ITEMS = {
  APP: { label: 'App Access', key: 'price_app', app: true },
  APP_PREMIUM: { label: 'App Access (premium student rate)', key: 'price_app_premium', app: true },
  CLASS: { label: 'Premium Class', key: 'price_class', cls: true },
  CLASS_APP: { label: 'Premium Class + App', key: null, cls: true, app: true }
};
/** App Access costs the same for everyone (no Premium discount since Jan 2027). */
function oneOff_(it) { return /^(BOOK|NOTE):/.test(String(it)) || String(it) === 'WINGS'; }
/** The Purchases row key for a one-off item: NOTE:<id>, WINGS, or the book id. */
function buyKey_(it) { it = String(it); return /^NOTE:/.test(it) || it === 'WINGS' ? it : it.slice(5); }
function priceOf_(item, s) {
  if (item === 'WINGS') return wingsOn_() ? Number(s.price_wings) || 0 : 0;
  if (item === 'APP_PREMIUM') return Number(s.price_app);
  if (item === 'CLASS_APP') return Number(s.price_class) + Number(s.price_app);
  const nm = String(item).match(/^NOTE:(.+)$/);
  if (nm) return noteRow_(nm[1]) ? Number(s.price_note || 2000) : 0;
  if (ITEMS[item]) return Number(s[ITEMS[item].key]);
  const m = String(item).match(/^BOOK:(.+)$/);
  if (m) { const b = tab_('Books').rows.find(r => String(r.BookID) === m[1]); return b && String(b.Status || '').toUpperCase() === 'LIVE' ? Number(b.Price) || 0 : 0; }
  return 0;
}

/** Premium Class: 1 month, 2 months and 3 months have their own prices; longer plans are charged month by month. */
function classTotal_(months, s) {
  const m = Math.max(1, Number(months) || 1);
  const fixed = { 1: s.price_class, 2: s.price_class_2, 3: s.price_class_3 }[m];
  return Number(fixed) > 0 ? Number(fixed) : Number(s.price_class) * m;
}
/** App Access is paid once and lasts till UTME ends. Premium Class is 1, 2 or 3 months. */
function itemTotal_(item, months, s) {
  if (oneOff_(item)) return priceOf_(item, s);
  if (item === 'CLASS') return classTotal_(months, s);
  if (item === 'CLASS_APP') return classTotal_(months, s) + Number(s.price_app);
  if (item === 'APP' || item === 'APP_PREMIUM') return Number(s.price_app);
  return priceOf_(item, s) * months;
}
/** App Access ends on the UTME end date in Settings. If that date has already passed (not yet updated for the new year), it lasts 12 months. */
function appUntil_() {
  const end = asYmd_(settings_().utme_end), today = today_();
  return end && end >= today ? end : addMonths_(today, 12);
}
/** One-time switch to the January 2027 prices (₦2,000 App Access for everyone; class plans 6k / 11k / 16k). */
function migratePricing_() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('pricing_2027')) return;
  const t = tab_('Settings'), put = (k, v) => { const row = t.rows.find(r => String(r.Key) === k); if (row) setCell_(t, row, 'Value', v); else append_('Settings', { Key: k, Value: v }); };
  put('price_app', '2000'); put('price_app_premium', '2000');
  if (!t.rows.some(r => String(r.Key) === 'price_class_2')) put('price_class_2', '11000');
  if (!t.rows.some(r => String(r.Key) === 'price_class_3')) put('price_class_3', '16000');
  props.setProperty('pricing_2027', '1');
}

/* ============================== PAYSTACK ============================== */
// The secret key lives ONLY in Apps Script > Project Settings > Script properties, under the name PAYSTACK_SECRET.
function paystackSecret_() { return String(PropertiesService.getScriptProperties().getProperty('PAYSTACK_SECRET') || '').trim(); }
function paystackVerify_(ref) {
  const sk = paystackSecret_();
  if (!sk) return { ok: false, msg: 'Paystack is not set up yet.' };
  const r = UrlFetchApp.fetch('https://api.paystack.co/transaction/verify/' + encodeURIComponent(ref), { headers: { Authorization: 'Bearer ' + sk }, muteHttpExceptions: true });
  let j = {}; try { j = JSON.parse(r.getContentText()); } catch (e) { return { ok: false, msg: 'Paystack did not answer. Try again.' }; }
  if (!j.status || !j.data) return { ok: true, state: 'pending' };
  return { ok: true, state: String(j.data.status), amount: Number(j.data.amount) || 0, currency: String(j.data.currency || ''), ref: String(j.data.reference || '') };
}
/** Confirms one Paystack payment and applies it once. Returns 'done', 'pending' or 'failed'. */
function settlePaystack_(ref) {
  const pt0 = tab_('Payments'), p0 = pt0.rows.find(r => String(r.Ref) === ref);
  if (!p0) return { ok: false, msg: 'Payment not found.' };
  if (/^DONE/.test(String(p0.Status))) return { ok: true, state: 'done', row: p0 };
  const v = paystackVerify_(ref);
  if (!v.ok) return v;
  if (v.state !== 'success') return { ok: true, state: /^(failed|abandoned|reversed)$/.test(v.state) ? 'failed' : 'pending' };
  if (v.ref !== ref || v.currency !== 'NGN' || v.amount < Math.round(Number(p0.Amount) * 100)) return { ok: false, msg: 'The amount paid does not match. Please message PSA with your receipt.' };
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: true, state: 'pending' };
  try {
    const pt = tab_('Payments'), p = pt.rows.find(r => String(r.Ref) === ref);
    if (!/^DONE/.test(String(p.Status))) {
      setCell_(pt, p, 'Approved', true);
      try { setCell_(pt, p, 'Status', applyPayment_(p, tab_('Members'))); } catch (err) { setCell_(pt, p, 'Status', 'ERROR: ' + err.message); }
    }
    return { ok: true, state: /^DONE/.test(String(p.Status)) ? 'done' : 'failed', row: p };
  } finally { lock.releaseLock(); }
}

/* ============================== EMAIL ACCOUNTS ============================== */
function emailKey_(e) { return String(e || '').trim().toLowerCase(); }
function okEmail_(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 120; }
function passHash_(pw, salt) { let h = String(salt) + ':' + String(pw); for (let i = 0; i < 300; i++) h = hash_(h); return h; }
function nameWords_(s) { return String(s || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(w => w.length > 1); }
function tempPassword_() { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; let t = ''; for (let i = 0; i < 8; i++) t += a[Math.floor(Math.random() * a.length)]; return t; }
/** Sends the password-reset code. Needs the loader's mail permission (PSA loader v3). */
function sendResetMail_(to, name, code) {
  const first = (String(name || '').split(' ')[0] || 'there').replace(/[<>&"]/g, '');
  MailApp.sendEmail({
    to, name: 'Perpetual Success Academy', subject: 'Reset your PSA app password',
    body: 'Hello ' + first + ',\n\nYour PSA app code is ' + code + '\nIt works for 15 minutes.\n\nIf you did not ask to reset your password, ignore this email. Your password stays the same.\n\nPerpetual Success Academy\nPerpetual growth in academics and in life',
    htmlBody: '<div style="font-family:Arial,sans-serif;max-width:460px;margin:auto;padding:24px;border:1px solid #e3e6ef;border-radius:14px">'
      + '<p style="margin:0 0 4px;font-weight:bold;color:#0c1c46;font-size:18px">Perpetual Success Academy</p>'
      + '<p style="margin:0 0 18px;color:#f7580e;font-size:13px">Perpetual growth in academics and in life</p>'
      + '<p>Hello ' + first + ',</p><p>Here is your code to reset your PSA app password:</p>'
      + '<p style="font-size:34px;letter-spacing:8px;font-weight:bold;color:#0c1c46;margin:10px 0 14px">' + code + '</p>'
      + '<p style="color:#555">It works for 15 minutes. If you did not ask for this, ignore this email; your password stays the same.</p></div>'
  });
}

function setPassword_(mt, m, email, pw) {
  const salt = Utilities.getUuid().replace(/-/g, '');
  setCell_(mt, m, 'Email', email); setCell_(mt, m, 'Salt', salt); setCell_(mt, m, 'PassHash', passHash_(pw, salt));
}

/** Applies every ticked payment that has not been applied yet. Safe to run any time. */
function processPayments_() {
  if (!tab_('Payments').rows.some(r => r.Approved === true && !String(r.Status))) return; // nothing to apply: no lock needed
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    const pt = tab_('Payments');
    const todo = pt.rows.filter(r => r.Approved === true && !String(r.Status));
    if (!todo.length) return;
    const mt = tab_('Members');
    todo.forEach(p => {
      try { setCell_(pt, p, 'Status', applyPayment_(p, mt)); }
      catch (err) { setCell_(pt, p, 'Status', 'ERROR: ' + err.message); }
    });
  } finally { lock.releaseLock(); }
}

function applyPayment_(p, mt) {
  const item = String(p.Item), months = Math.max(1, Number(p.Months) || 1);
  const phone = phoneKey_(p.Phone);
  let m = findMember_(mt, phone);
  const today = today_();
  const ext = cur => addMonths_(active_(cur) ? asYmd_(cur) : today, months);
  const info = ITEMS[item];

  if (oneOff_(item)) {
    if (!m) m = createMember_(mt, 'FREE', p);
    append_('Purchases', { Time: new Date(), MemberID: String(m.ID), Phone: phone, BookID: buyKey_(item) });
    return 'DONE · ' + m.ID;
  }
  if (!info) throw new Error('unknown item');

  if (info.cls) {
    if (!m) m = createMember_(mt, 'PREMIUM', p);
    else if (String(m.Type).toUpperCase() !== 'PREMIUM') {
      setCell_(mt, m, 'Type', 'PREMIUM');
      setCell_(mt, m, 'ID', nextRegNo_(mt));
    }
    if (p.Subjects) setCell_(mt, m, 'Subjects', String(p.Subjects));
    setCell_(mt, m, 'ClassExpiry', ext(m.ClassExpiry));
  }
  if (info.app) {
    if (!m) m = createMember_(mt, 'APP', p);
    else if (String(m.Type).toUpperCase() === 'FREE') setCell_(mt, m, 'Type', 'APP');
    setCell_(mt, m, 'AppExpiry', appUntil_());
  }
  setCell_(mt, m, 'Active', 'YES');
  return 'DONE · ' + m.ID;
}

function createMember_(mt, type, p) {
  const id = type === 'PREMIUM' ? nextRegNo_(mt) : phoneKey_(p.Phone);
  const o = { ID: id, Type: type, Name: clean_(p.Name, 80), Phone: phoneKey_(p.Phone), PIN: randDigits_(4), Subjects: String(p.Subjects || ''), Active: 'YES', Joined: today_() };
  append_('Members', o);
  const fresh = tab_('Members');
  mt.rows = fresh.rows;
  return fresh.rows.find(r => String(r.ID) === id);
}

/* ============================== ROUTER ============================== */

function doGet(e) { return handle_((e && e.parameter) || {}); }
function doPost(e) {
  let b = {};
  try { b = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, msg: 'Bad request' }); }
  return handle_(b);
}

const PUBLIC = { pub: 1, login: 1, signup: 1, resetStart: 1, resetFinish: 1, warCreate: 1, warJoin: 1, warStart: 1, warSubmit: 1, warBoard: 1, staffLogin: 1, pay: 1, checkPay: 1, leaderboard: 1, pinRequest: 1 };

function handle_(b) {
  try {
    const a = String(b.action || '');
    if (a === 'ping') return json_({ ok: true, version: VERSION });
    upkeep_();
    if (PUBLIC[a]) return json_(API[a](b));
    const tok = verify_(b.token);
    if (!tok) return json_({ ok: false, auth: false, msg: 'Please log in again.' });
    if (tok.r === 'staff') {
      ownerFix_();
      const st = tab_('Staff').rows.find(r => String(r.StaffID).toUpperCase() === tok.k);
      if (!st) return json_({ ok: false, auth: false, msg: 'Staff login not found.' });
      if (tok.pv !== pinMark_(st.PIN)) return json_({ ok: false, auth: false, msg: 'Your PIN was changed. Please log in again.' }); // a new PIN logs out every old session
      const staff = staffView_(st);
      if (b.asStudent && MEMBER_API[a]) return json_(previewApi_(a, b, staff));
      if (!STAFF_API[a]) return json_({ ok: false, msg: 'This button needs the newest Code.gs. Upload the latest Code.gs to GitHub, wait 2 minutes, then reopen the app.' });
      if (!canDo_(staff, a)) return json_({ ok: false, msg: "Your staff role can't do this. Ask the owner." });
      return json_(STAFF_API[a](b, staff));
    }
    const mt = tab_('Members');
    const m = mt.rows.find(r => String(r.ID) === tok.k);
    if (!m || blocked_(m)) return json_({ ok: false, auth: false, msg: 'Your account is not active. Please contact PSA.' });
    if (!MEMBER_API[a]) return json_({ ok: false, msg: 'This button needs the newest Code.gs. Upload the latest Code.gs to GitHub, wait 2 minutes, then reopen the app.' });
    return json_(MEMBER_API[a](b, m, mt));
  } catch (err) {
    return json_({ ok: false, msg: 'Server error: ' + err.message });
  }
}

/* ============================== PUBLIC API ============================== */

const API = {
  pub(b) {
    try { migratePricing_(); } catch (err) { }
    const s = settings_();
    const vids = tab_('Videos').rows.filter(r => String(r.Audience).toUpperCase() !== 'PREMIUM').map(videoView_).reverse().slice(0, 30);
    try { refreshNews_(false); } catch (err) { }
    const news = allNews_();
    const today = today_();
    const msgs = tab_('Messages').rows.filter(r => asYmd_(r.Date) === today).map(r => ({ type: String(r.Type).toUpperCase(), text: String(r.Text) }));
    const books = tab_('Books').rows.filter(r => String(r.Status || '').toUpperCase() !== 'HIDDEN').map(bookView_), bookCats = bookCats_(), bookCatImgs = bookCatImgs_();
    const topics = topicCounts_();
    return {
      ok: true, settings: { utmeStart: s.utme_start, utmeEnd: s.utme_end, jambMock: s.jamb_mock, regStart: s.reg_start, regEnd: s.reg_end, prices: { APP: priceOf_('APP', s), APP_PREMIUM: priceOf_('APP_PREMIUM', s), CLASS: classTotal_(1, s), CLASS2: classTotal_(2, s), CLASS3: classTotal_(3, s), CLASS_APP: priceOf_('CLASS_APP', s), NOTE: Number(s.price_note || 2000), WINGS: priceOf_('WINGS', s) }, paystackKey: /^pk_(test|live)_\w+$/.test(String(s.paystack_pk || '')) ? String(s.paystack_pk) : '' },
      videos: vids, news, messages: msgs, books, bookCats, bookCatImgs, topics, nextMock: mockPublic_(nextMock_()), qod: safeQod_(), banners: banners_(), timetable: timetable_(), wings: wingsPub_(), today, now: Date.now()
    };
  },

  login(b) {
    if (b.email !== undefined) {
      const email = emailKey_(b.email), pw = String(b.password || '');
      if (!email || !pw) return { ok: false, msg: 'Enter your email and password.' };
      if (tooManyTries_('E_' + email)) return { ok: false, msg: 'Too many wrong tries. Wait 15 minutes and try again, or tap "Forgot password?" to get a code by email.' };
      processPayments_();
      const mt0 = tab_('Members');
      const em = mt0.rows.find(r => emailKey_(r.Email) === email && String(r.PassHash || ''));
      if (!em || passHash_(pw, em.Salt) !== String(em.PassHash)) { failTry_('E_' + email); return { ok: false, msg: 'Email or password is wrong. Check and try again.' }; }
      if (blocked_(em)) return { ok: false, msg: 'This account is paused. Please contact PSA.' };
      return { ok: true, token: sign_({ k: String(em.ID), r: 'member', x: Date.now() + 60 * 86400000 }), me: memberView_(em) };
    }
    // Students no longer log in with a PIN (Jan 2027): everyone uses email and password.
    return { ok: false, msg: 'PSA now uses email and password. Tap "Create account" and use the same phone number you registered with. What you paid for stays on your account.' };
    const id = String(b.id || '').trim().toUpperCase(), pin = String(b.pin || '').trim();
    if (!id || !pin) return { ok: false, msg: 'Enter your reg number (or phone) and PIN.' };
    if (tooManyTries_(id)) return { ok: false, msg: 'Too many wrong tries. Wait 15 minutes, or message Perpetual Success.' };
    processPayments_();
    const mt = tab_('Members');
    const m = findMember_(mt, id);
    if (!m || String(m.PIN) !== pin) { failTry_(id); return { ok: false, msg: 'Reg number/phone or PIN is wrong. Check and try again.' }; }
    if (blocked_(m)) return { ok: false, msg: 'This account is paused. Please contact PSA.' };
    return { ok: true, token: sign_({ k: String(m.ID), r: 'member', x: Date.now() + 60 * 86400000 }), me: memberView_(m) };
  },

  /* ---------- WAR ROOM: friends battle on the same questions. No account needed. ---------- */
  /** Opens a room: name, subjects (1, or English + 3), 10/20/40 questions, and the time it closes (max 3 days). */
  warCreate(b) {
    const name = warName_(b.name); if (!name) return { ok: false, msg: 'Type your name (2 to 24 letters).' };
    const subs = String(b.subjects || '').split(',').map(x => x.trim()).filter((x, i, a) => SUBJECTS.indexOf(x) >= 0 && a.indexOf(x) === i);
    if (!(subs.length === 1 || (subs.length === 4 && subs.indexOf('English') >= 0))) return { ok: false, msg: 'Pick one subject, or four (English and three others).' };
    const count = [10, 20, 40].indexOf(Number(b.count)) >= 0 ? Number(b.count) : 0; if (!count) return { ok: false, msg: 'Pick 10, 20 or 40 questions.' };
    const closes = Number(b.closes) || 0;
    if (closes < Date.now() + 10 * 60000) return { ok: false, msg: 'The closing time must be at least 10 minutes from now.' };
    if (closes > Date.now() + 3 * 86400000) return { ok: false, msg: 'A War Room can stay open for 3 days at most.' };
    const dev = clean_(String(b.device || ''), 40).replace(/[^\w-]/g, '');
    const cache = CacheService.getScriptCache(), dk = 'wrd_' + (dev || 'none'), dn = Number(cache.get(dk) || 0), all = Number(cache.get('wr_all') || 0);
    if (dn >= 8) return { ok: false, msg: 'You have opened many War Rooms today. Try again tomorrow.' };
    if (all >= 400) return { ok: false, msg: 'Many War Rooms are open right now. Try again in an hour.' };
    const pool = bankAll_().filter(r => String(r.Status).toUpperCase() !== 'OFF' && !String(r.Passage || '') && NEW_QID_.test(String(r.QID)));
    const per = subs.map((sj, i) => Math.floor(count / subs.length) + (i < count % subs.length ? 1 : 0));
    let qids = [];
    subs.forEach((sj, i) => { qids = qids.concat(shuffle_(pool.filter(r => String(r.Subject) === sj)).slice(0, per[i]).map(r => String(r.QID))); });
    if (qids.length < count) return { ok: false, msg: 'Not enough questions in that subject yet. Pick fewer questions or another subject.' };
    ensureCols_('WarRooms'); ensureCols_('WarPlayers');
    const ids = {}; tab_('WarRooms').rows.forEach(r => ids[String(r.RoomID)] = 1);
    let id = ''; do { id = warCode_(); } while (ids[id]);
    append_('WarRooms', { RoomID: id, Created: new Date(), Host: name, Subjects: subs.join(','), Count: count, Closes: new Date(closes), QIDs: qids.join(','), Device: dev });
    cache.put(dk, String(dn + 1), 86400); cache.put('wr_all', String(all + 1), 3600);
    const pid = warPid_();
    append_('WarPlayers', { RoomID: id, PlayerID: pid, Name: name, Joined: new Date(), StartedAt: '', SubmittedAt: '', Answers: '', Correct: '', Secs: '' });
    return Object.assign(API.warBoard({ room: id, pid }), { pid });
  },
  /** Joins a room by its link. Up to 10 people. Closed rooms only show the scoreboard. */
  warJoin(b) {
    const room = warRoom_(b.room); if (!room) return { ok: false, msg: 'This War Room link is not right, or the room was removed.' };
    if (Date.now() >= asDate_(room.Closes).getTime()) return Object.assign(API.warBoard(b), { closedNow: true });
    let name = warName_(b.name); if (!name) return { ok: false, msg: 'Type your name (2 to 24 letters).' };
    const lock = LockService.getScriptLock(); if (!lock.tryLock(15000)) return { ok: false, msg: 'Busy. Tap Join again.' };
    try {
      const ps = tab_('WarPlayers').rows.filter(r => String(r.RoomID) === String(room.RoomID));
      if (ps.length >= WAR_MAX) return { ok: false, msg: 'This War Room is full (10 people).' };
      const taken = ps.map(r => String(r.Name).toLowerCase()); let n = 2, base = name;
      while (taken.indexOf(name.toLowerCase()) >= 0) name = base + ' ' + n++;
      const pid = warPid_();
      append_('WarPlayers', { RoomID: String(room.RoomID), PlayerID: pid, Name: name, Joined: new Date(), StartedAt: '', SubmittedAt: '', Answers: '', Correct: '', Secs: '' });
      return Object.assign(API.warBoard({ room: room.RoomID, pid }), { pid });
    } finally { lock.releaseLock(); }
  },
  /** Starts your turn: the questions (no answers) and your end time (30 seconds a question, never after the room closes). */
  warStart(b) {
    const room = warRoom_(b.room); if (!room) return { ok: false, msg: 'War Room not found.' };
    const t = tab_('WarPlayers'), p = t.rows.find(r => String(r.RoomID) === String(room.RoomID) && String(r.PlayerID) === String(b.pid));
    if (!p) return { ok: false, msg: 'Join the War Room first.' };
    if (String(p.SubmittedAt || '')) return { ok: false, msg: 'You have already played in this War Room.' };
    const closes = asDate_(room.Closes).getTime();
    let st = asDate_(p.StartedAt) ? asDate_(p.StartedAt).getTime() : 0;
    if (!st) { if (Date.now() >= closes) return { ok: false, msg: 'This War Room has closed.' }; st = Date.now(); setCell_(t, p, 'StartedAt', new Date(st)); }
    const byId = {}; bankAll_().forEach(r => byId[String(r.QID)] = r);
    const qs = String(room.QIDs).split(',').map(id => byId[id]).filter(Boolean).map(r => { const q = qView_(r); delete q.a; delete q.e; return q; });
    return { ok: true, questions: qs, endsAt: Math.min(closes + 60000, st + qs.length * 30000), subjects: String(room.Subjects).split(',') };
  },
  warSubmit(b) {
    const room = warRoom_(b.room); if (!room) return { ok: false, msg: 'War Room not found.' };
    const byId = {}; bankAll_().forEach(r => byId[String(r.QID)] = r);
    const qs = String(room.QIDs).split(',').map(id => byId[id]).filter(Boolean).map(qView_);
    const ans = b.answers && typeof b.answers === 'object' ? b.answers : {};
    let right = 0; const key = qs.map(q => { if (Number(ans[q.id]) === q.a) right++; return { id: q.id, a: q.a, e: q.e }; });
    const lock = LockService.getScriptLock(); if (!lock.tryLock(15000)) return { ok: false, msg: 'Busy. Tap submit again.' };
    try {
      const t = tab_('WarPlayers'), p = t.rows.find(r => String(r.RoomID) === String(room.RoomID) && String(r.PlayerID) === String(b.pid));
      if (!p || !String(p.StartedAt || '')) return { ok: false, msg: 'Start your turn first.' };
      if (!String(p.SubmittedAt || '')) {
        const st = asDate_(p.StartedAt).getTime(), secs = Math.max(1, Math.min(qs.length * 30, Math.round((Date.now() - st) / 1000)));
        setCell_(t, p, 'SubmittedAt', new Date()); setCell_(t, p, 'Correct', right); setCell_(t, p, 'Secs', secs); setCell_(t, p, 'Answers', clean_(JSON.stringify(ans), 2000));
      } else right = Number(p.Correct) || 0;
    } finally { lock.releaseLock(); }
    return Object.assign(API.warBoard(b), { right, n: qs.length, key });
  },
  /** The room's scoreboard, for everyone in it (and anyone with the link after it closes). */
  warBoard(b) {
    const room = warRoom_(b.room); if (!room) return { ok: false, msg: 'This War Room link is not right, or the room was removed.' };
    const closes = asDate_(room.Closes).getTime(), n = Number(room.Count) || 0;
    const ps = tab_('WarPlayers').rows.filter(r => String(r.RoomID) === String(room.RoomID));
    const done = ps.filter(r => String(r.SubmittedAt || '')).map(r => ({ name: String(r.Name), right: Number(r.Correct) || 0, secs: Number(r.Secs) || 0, me: String(r.PlayerID) === String(b.pid || '') }))
      .sort((x, y) => y.right - x.right || x.secs - y.secs);
    const rest = ps.filter(r => !String(r.SubmittedAt || '')).map(r => ({ name: String(r.Name), status: String(r.StartedAt || '') ? 'playing' : 'waiting', me: String(r.PlayerID) === String(b.pid || '') }));
    const mine = ps.find(r => String(r.PlayerID) === String(b.pid || ''));
    return { ok: true, room: { id: String(room.RoomID), host: String(room.Host), subjects: String(room.Subjects).split(','), count: n, minutes: Math.ceil(n / 2), closes, closed: Date.now() >= closes, full: ps.length >= WAR_MAX, max: WAR_MAX },
      done, rest, me: mine ? { name: String(mine.Name), status: String(mine.SubmittedAt || '') ? 'done' : String(mine.StartedAt || '') ? 'playing' : 'waiting' } : null };
  },

  /** New students create their own account with email and password; they start FREE and see the offers. */
  signup(b) {
    const first = clean_(b.first, 40).trim(), last = clean_(b.last, 40).trim();
    const name = (first && last ? first + ' ' + last : clean_(b.name, 80)).replace(/\s+/g, ' ').trim(), email = emailKey_(b.email), phone = phoneKey_(b.phone), pw = String(b.password || '');
    if (b.first !== undefined && (first.length < 2 || last.length < 2)) return { ok: false, msg: 'Type your first name and last name.' };
    if (name.length < 3) return { ok: false, msg: 'Type your full name.' };
    if (!okEmail_(email)) return { ok: false, msg: 'Type a correct email address.' };
    if (phone.length !== 10) return { ok: false, msg: 'Type a correct phone number, e.g. 0803 123 4567.' };
    if (pw.length < 6) return { ok: false, msg: 'Choose a password of at least 6 characters.' };
    const cache = CacheService.getScriptCache(), n = Number(cache.get('signups') || 0);
    if (n > 300) return { ok: false, msg: 'Many people are signing up now. Please try again in a few minutes.' };
    cache.put('signups', String(n + 1), 3600);
    ensureCols_('Members');
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(20000)) return { ok: false, msg: 'The server is busy. Please try again.' };
    try {
      const mt = tab_('Members');
      if (mt.rows.some(r => emailKey_(r.Email) === email)) return { ok: false, msg: 'This email already has a PSA account. Log in instead.' };
      let m = findMember_(mt, phone);
      if (m) {
        // An existing student (paid before, or added by PSA): the account is theirs if the name matches the one PSA has.
        if (String(m.PassHash || '')) return { ok: false, msg: 'This phone number already has a PSA account. Log in, or tap "Forgot password".' };
        const have = nameWords_(m.Name), typed = nameWords_(name);
        if (have.length && !typed.some(w => have.indexOf(w) >= 0)) return { ok: false, msg: 'This phone number is already on a PSA account under another name. Please message Perpetual Success on WhatsApp (0901 389 4715).' };
      } else {
        append_('Members', { ID: phone, Type: 'FREE', Name: name, Phone: phone, PIN: randDigits_(4), Active: 'YES', Joined: today_() });
        const fresh = tab_('Members'); mt.rows = fresh.rows; m = fresh.rows.find(r => String(r.ID) === phone);
      }
      if (blocked_(m)) return { ok: false, msg: 'This account is paused. Please contact PSA.' };
      setPassword_(mt, m, email, pw);
      return { ok: true, token: sign_({ k: String(m.ID), r: 'member', x: Date.now() + 60 * 86400000 }), me: memberView_(m), linked: !!(m.AppExpiry || m.ClassExpiry) };
    } finally { lock.releaseLock(); }
  },

  /** Forgot password, step 1: emails a 6-digit code (valid 15 minutes). Says the same thing whether or not the email exists. */
  resetStart(b) {
    const email = emailKey_(b.email);
    if (!okEmail_(email)) return { ok: false, msg: 'Type the email you signed up with.' };
    const sent = { ok: true, msg: 'If this email has a PSA account, a 6-digit code is on its way. Check your inbox and spam folder.' };
    const cache = CacheService.getScriptCache(), key = hash_(email).slice(0, 24), k = 'rs_' + key, nk = 'rsn_' + key;
    const n = Number(cache.get(nk) || 0);
    if (n >= 3) return { ok: false, msg: 'We have sent 3 codes already. Check your spam folder, or try again in an hour.' };
    const m = tab_('Members').rows.find(r => emailKey_(r.Email) === email && String(r.PassHash || ''));
    if (!m) { cache.put(nk, String(n + 1), 3600); return sent; }
    if (blocked_(m)) return sent;
    let left = 100; try { left = MailApp.getRemainingDailyQuota(); } catch (err) { return { ok: false, msg: 'Password reset by email is not switched on yet. Please message Perpetual Success on WhatsApp (0901 389 4715).' }; }
    if (left < 3) return { ok: false, msg: 'Too many reset emails today. Please message Perpetual Success on WhatsApp (0901 389 4715), or try again tomorrow.' };
    const code = randDigits_(6);
    try { sendResetMail_(email, String(m.Name), code); } catch (err) { return { ok: false, msg: 'We could not send the email. Please try again, or message Perpetual Success on WhatsApp (0901 389 4715).' }; }
    cache.put(k, JSON.stringify({ h: hash_(code + ':' + email), t: 0 }), 900);
    cache.put(nk, String(n + 1), 3600);
    return sent;
  },
  /** Forgot password, step 2: the code and a new password. Five wrong codes and the code stops working. */
  resetFinish(b) {
    const email = emailKey_(b.email), code = String(b.code || '').replace(/\D/g, ''), pw = String(b.password || '');
    if (code.length !== 6) return { ok: false, msg: 'Type the 6-digit code from the email.' };
    if (pw.length < 6) return { ok: false, msg: 'Choose a new password of at least 6 characters.' };
    const cache = CacheService.getScriptCache(), k = 'rs_' + hash_(email).slice(0, 24);
    let st = null; try { st = JSON.parse(cache.get(k) || 'null'); } catch (err) { }
    if (!st) return { ok: false, msg: 'This code has expired or was not sent. Tap "Send code" again.' };
    if (st.h !== hash_(code + ':' + email)) {
      st.t++; if (st.t >= 5) cache.remove(k); else cache.put(k, JSON.stringify(st), 900);
      return { ok: false, msg: st.t >= 5 ? 'Too many wrong codes. Tap "Send code" again.' : 'That code is wrong. Check the email and try again.' };
    }
    cache.remove(k);
    const mt = tab_('Members'), m = mt.rows.find(r => emailKey_(r.Email) === email && String(r.PassHash || ''));
    if (!m || blocked_(m)) return { ok: false, msg: 'Account not found. Please message Perpetual Success on WhatsApp (0901 389 4715).' };
    setPassword_(mt, m, email, pw);
    return { ok: true, token: sign_({ k: String(m.ID), r: 'member', x: Date.now() + 60 * 86400000 }), me: memberView_(m) };
  },

  staffLogin(b) {
    const id = String(b.id || '').trim().toUpperCase(), pin = String(b.pin || '').trim();
    if (tooManyTries_('S_' + id)) return { ok: false, msg: 'Too many wrong tries. Wait 15 minutes.' };
    ownerFix_();
    const st = tab_('Staff').rows.find(r => String(r.StaffID).toUpperCase() === id);
    if (!st || String(st.PIN) !== pin) { failTry_('S_' + id); return { ok: false, msg: 'Staff ID or PIN is wrong.' }; }
    return { ok: true, token: sign_({ k: id, r: 'staff', x: Date.now() + 30 * 86400000, pv: pinMark_(st.PIN) }), staff: staffView_(st) };
  },

  pay(b) {
    const s = settings_();
    const item = String(b.item || '');
    if (!ITEMS[item] && !oneOff_(item)) return { ok: false, msg: 'Pick a plan.' };
    const name = clean_(b.name, 80).trim(), phone = phoneKey_(b.phone);
    if (name.length < 3) return { ok: false, msg: 'Type your full name.' };
    if (phone.length !== 10) return { ok: false, msg: 'Type a correct phone number, e.g. 0803 123 4567.' };
    const months = oneOff_(item) ? 1 : Math.min(6, Math.max(1, Number(b.months) || 1));
    let subjects = '';
    if (ITEMS[item] && ITEMS[item].cls) {
      const subs = String(b.subjects || '').split(',').map(x => x.trim()).filter(x => SUBJECTS.indexOf(x) >= 0);
      if (subs.length !== 4 || subs.indexOf('English') < 0) return { ok: false, msg: 'Pick English and 3 other subjects.' };
      subjects = subs.join(', ');
    }
    if (!b.claim || String(b.claim).length < 8) return { ok: false, msg: 'Please refresh the page and try again.' };
    const amount = itemTotal_(item, months, s);
    if (!amount) return { ok: false, msg: 'That item is not on sale yet.' };
    append_('Payments', { Time: new Date(), Name: name, Phone: phone, Item: item, Months: months, Amount: amount, Subjects: subjects, Approved: false, Status: '', Claim: hash_(b.claim), Method: 'BANK' });
    return { ok: true, amount, label: ITEMS[item] ? ITEMS[item].label : item === 'WINGS' ? 'Wounds to Wings' : /^NOTE:/.test(item) ? 'Topic note' : 'Book' };
  },

  checkPay(b) {
    processPayments_();
    const phone = phoneKey_(b.phone), claim = hash_(b.claim || '');
    const mine = tab_('Payments').rows.filter(r => phoneKey_(r.Phone) === phone && String(r.Claim) === claim);
    if (!mine.length) return { ok: false, msg: 'No payment from this phone on this device. If you paid on another phone, message Perpetual Success on WhatsApp (0901 389 4715).' };
    const last = mine[mine.length - 1];
    if (!String(last.Status)) return { ok: true, status: 'pending' };
    if (/^REJECTED/.test(String(last.Status))) return { ok: false, msg: 'PSA could not confirm this payment. Please message Perpetual Success on WhatsApp (0901 389 4715) with your receipt.' };
    const m = findMember_(tab_('Members'), phone);
    if (!m) return { ok: true, status: 'pending' };
    return { ok: true, status: 'done', id: String(m.ID), name: String(m.Name), type: String(m.Type), hasAccount: !!(String(m.Email || '') && String(m.PassHash || '')) };
  },

  pinRequest(b) {
    return { ok: false, msg: 'PINs are no longer used. On the login page, tap "Forgot password" to get a code by email.' };
    const id = String(b.id || '').trim().toUpperCase(), typed = clean_(b.name, 80).trim();
    if (!id) return { ok: false, msg: 'Type your reg number or phone number.' };
    if (typed.length < 3) return { ok: false, msg: 'Type your full name.' };
    const cache = CacheService.getScriptCache(), ck = 'pinreq_' + (phoneKey_(id).length === 10 ? phoneKey_(id) : id), n = Number(cache.get(ck) || 0), all = Number(cache.get('pinreq_all') || 0);
    if (n >= 3 || all >= 60) return { ok: false, msg: 'Too many requests. Please message Perpetual Success on WhatsApp (0901 389 4715) instead.' };
    cache.put(ck, String(n + 1), 21600); cache.put('pinreq_all', String(all + 1), 3600);
    const m = findMember_(tab_('Members'), id);
    if (!m) return { ok: false, msg: 'We could not find a student with that reg number or phone. Check it, or message Perpetual Success on WhatsApp (0901 389 4715).' };
    if (blocked_(m)) return { ok: false, msg: 'This account is paused. Please contact PSA.' };
    ensureTab_('PinRequests');
    if (tab_('PinRequests').rows.some(r => String(r.MemberID) === String(m.ID) && !String(r.Status))) return { ok: true, already: true };
    append_('PinRequests', { Time: new Date(), MemberID: String(m.ID), Name: String(m.Name), Phone: phoneKey_(m.Phone), Typed: typed, Status: '' });
    return { ok: true };
  },

  leaderboard(b) {
    const mocks = tab_('Mocks').rows.filter(r => asDate_(r.ResultsAt) && asDate_(r.ResultsAt).getTime() <= Date.now());
    if (!mocks.length) return { ok: true, mock: null, rows: [] };
    mocks.sort((x, y) => asDate_(y.ResultsAt) - asDate_(x.ResultsAt));
    const mk = mocks[0];
    return { ok: true, mock: { id: String(mk.MockID), title: String(mk.Title) }, rows: ranking_(String(mk.MockID)).slice(0, 10).map(r => ({ name: r.name, total: r.total })) };
  }
};

/** A video's id: the time it was posted (rows have no ID column). */
function vid_(r) { const d = asDate_(r.Time); return 'V' + (d ? d.getTime() : String(hash_(String(r.Title) + String(r.URL))).slice(0, 12)); }
function videoView_(r) { const f = String(r.FileID || ''); return { id: vid_(r), time: r.Time instanceof Date ? r.Time.getTime() : 0, title: String(r.Title), url: f ? '' : String(r.URL), drive: f, audience: String(r.Audience || 'GENERAL').toUpperCase() }; }
/** "Ada Okafor" -> "Ada O." (the leaderboard and comments never show full names). */
function shortName_(n) { const w = String(n || '').trim().split(/\s+/).filter(Boolean); if (!w.length) return 'Student'; return w.length > 1 ? w[0] + ' ' + w[w.length - 1][0].toUpperCase() + '.' : w[0]; }

/* ============================== WEEKLY CHALLENGE ============================== */
const CH_N = 40, CH_MIN = 20, CH_MAX = 400; // 40 questions, 20 minutes, marked out of 400 (10 marks each), one try per week
/** The same 40 questions for everyone this week: 8 per subject, picked from the week's date (no passage questions). */
function challengeQs_(wk) {
  const cache = CacheService.getScriptCache(), hit = cache.get('chq_' + wk);
  const all = bankAll_().filter(r => String(r.Status).toUpperCase() !== 'OFF' && !String(r.Passage || '') && NEW_QID_.test(String(r.QID)));
  const byId = {}; all.forEach(r => byId[String(r.QID)] = r);
  if (hit) { const ids = JSON.parse(hit); if (ids.every(id => byId[id])) return ids.map(id => byId[id]); }
  let seed = 0; for (const ch of wk) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const out = [], left = [];
  SUBJECTS.forEach(sj => {
    const pool = all.filter(r => String(r.Subject) === sj).sort((a, b) => String(a.QID) < String(b.QID) ? -1 : 1);
    for (let k = 0; k < CH_N / 5 && pool.length; k++) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    left.push(...pool);
  });
  while (out.length < CH_N && left.length) out.push(left.splice(Math.floor(rnd() * left.length), 1)[0]); // a subject short of questions: fill from the others
  cache.put('chq_' + wk, JSON.stringify(out.map(r => String(r.QID))), 21600);
  return out;
}
function challengeBoard_(wk) {
  const cache = CacheService.getScriptCache(), hit = cache.get('chb_' + wk);
  if (hit) return JSON.parse(hit);
  const rows = tab_('Challenge').rows.filter(r => String(r.Week) === wk && String(r.SubmittedAt || ''))
    .map(r => ({ id: String(r.MemberID), name: shortName_(r.Name), score: Number(r.Score) || 0, secs: Number(r.Secs) || 0 }))
    .sort((a, b) => b.score - a.score || a.secs - b.secs);
  cache.put('chb_' + wk, JSON.stringify(rows), 60);
  return rows;
}
const WAR_MAX = 10; // people in one War Room
function warName_(v) { const n = clean_(String(v || '').replace(/[<>"]/g, '').replace(/\s+/g, ' ').trim(), 24); return n.length >= 2 && /[A-Za-z]/.test(n) ? n : ''; }
function warCode_() { const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let t = ''; for (let i = 0; i < 6; i++) t += a[Math.floor(Math.random() * a.length)]; return t; }
function warPid_() { return Utilities.getUuid().replace(/-/g, ''); }
function warRoom_(id) { const k = String(id || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return k.length === 6 ? tab_('WarRooms').rows.find(r => String(r.RoomID) === k) : null; }
/** Book contents are stored as JSON: [{t: 'Chapter 1: Motion', p: 5}, ...]. */
function contentsOf_(v) { try { const a = JSON.parse(String(v || '[]')); return Array.isArray(a) ? a.slice(0, 80).map(x => ({ t: String(x.t || '').slice(0, 120), p: Number(x.p) || 0 })).filter(x => x.t) : []; } catch (e) { return []; } }
function cleanContents_(v) {
  let a = v; if (typeof a === 'string') { try { a = JSON.parse(a); } catch (e) { a = []; } }
  if (!Array.isArray(a)) return '';
  const out = a.slice(0, 80).map(x => ({ t: clean_(String(x.t || '').replace(/\s+/g, ' ').trim(), 120), p: Math.max(0, Math.min(5000, Math.round(Number(x.p) || 0))) })).filter(x => x.t.length > 1);
  return out.length ? JSON.stringify(out) : '';
}

/* ============================== MEMBER API ============================== */

const MEMBER_API = {
  /** Starts a Paystack payment for the logged-in student. The browser opens Paystack with the reference returned here. */
  payInit(b, m) {
    const s = settings_();
    const pk = String(s.paystack_pk || '');
    if (!/^pk_(test|live)_\w+$/.test(pk) || !paystackSecret_()) return { ok: false, msg: 'Card payment is not switched on yet. Please pay by bank transfer.' };
    const item = String(b.item || '');
    if (['APP', 'CLASS'].indexOf(item) < 0 && !oneOff_(item)) return { ok: false, msg: 'Pick what you are paying for.' };
    const months = item === 'CLASS' ? Math.min(3, Math.max(1, Number(b.months) || 1)) : 1;
    let subjects = '';
    if (item === 'CLASS') {
      const subs = String(b.subjects || '').split(',').map(x => x.trim()).filter(x => SUBJECTS.indexOf(x) >= 0);
      if (subs.length !== 4 || subs.indexOf('English') < 0) return { ok: false, msg: 'Pick English and 3 other subjects.' };
      subjects = subs.join(', ');
    }
    const email = emailKey_(m.Email || b.email);
    if (!okEmail_(email)) return { ok: false, msg: 'Type your email address. Paystack sends your receipt there.' };
    const amount = itemTotal_(item, months, s);
    if (!amount) return { ok: false, msg: 'That item is not on sale yet.' };
    ensureCols_('Payments');
    const ref = 'PSA' + Date.now().toString(36).toUpperCase() + Utilities.getUuid().replace(/-/g, '').slice(0, 6).toUpperCase();
    append_('Payments', { Time: new Date(), Name: String(m.Name), Phone: phoneKey_(m.Phone), Item: item, Months: months, Amount: amount, Subjects: subjects, Approved: false, Status: '', Claim: '', Ref: ref, Method: 'PAYSTACK', Email: email });
    return { ok: true, ref, amount, key: pk, email };
  },
  /** Checks a Paystack payment with Paystack and unlocks what was bought at once. */
  payVerify(b, m) {
    const ref = String(b.ref || '').trim();
    if (!/^PSA[A-Z0-9]{8,30}$/.test(ref)) return { ok: false, msg: 'Payment reference not found.' };
    const row = tab_('Payments').rows.find(r => String(r.Ref) === ref);
    if (!row || phoneKey_(row.Phone) !== phoneKey_(m.Phone)) return { ok: false, msg: 'Payment reference not found.' };
    const r = settlePaystack_(ref);
    if (!r.ok) return r;
    const fresh = findMember_(tab_('Members'), phoneKey_(m.Phone)) || m;
    const out = { ok: true, state: r.state, item: String(row.Item), months: Number(row.Months) || 1, amount: Number(row.Amount) || 0, me: memberView_(fresh) };
    if (String(fresh.ID) !== String(m.ID)) out.token = sign_({ k: String(fresh.ID), r: 'member', x: Date.now() + 60 * 86400000 }); // Premium Class gives a new reg number
    return out;
  },
  /** Students who log in with a PIN can add an email and password. */
  setPassword(b, m, mt) {
    const email = emailKey_(b.email), pw = String(b.password || '');
    if (!okEmail_(email)) return { ok: false, msg: 'Type a correct email address.' };
    if (pw.length < 6) return { ok: false, msg: 'Choose a password of at least 6 characters.' };
    ensureCols_('Members');
    const t = tab_('Members'), me = t.rows.find(r => String(r.ID) === String(m.ID));
    if (t.rows.some(r => emailKey_(r.Email) === email && String(r.ID) !== String(m.ID))) return { ok: false, msg: 'Another account already uses this email.' };
    setPassword_(t, me, email, pw);
    return { ok: true, me: memberView_(me) };
  },

  me(b, m) {
    const me = memberView_(m);
    const out = { ok: true, me };
    try { // all-time practice totals (kept on the server, so badges survive a change of phone)
      const ids = [String(m.ID), phoneKey_(m.Phone)]; // a student who moved up to Premium gets a reg number; their earlier practice is under their phone
      let a = 0, c = 0;
      tab_('PracticeTotals').rows.forEach(r => { if (ids.indexOf(String(r.MemberID)) >= 0) { a += Number(r.Answered) || 0; c += Number(r.Correct) || 0; } });
      tab_('PracticeLog').rows.forEach(r => { if (ids.indexOf(String(r.MemberID)) >= 0) { a += Number(r.Answered) || 0; c += Number(r.Correct) || 0; } });
      out.totals = { answered: a, correct: c };
    } catch (err) { }
    if (me.classActive || me.type === 'PREMIUM') out.attendance = attendanceSummary_(m);
    out.books = m._admin ? tab_('Books').rows.map(r => String(r.BookID)) : tab_('Purchases').rows.filter(r => String(r.MemberID) === String(m.ID) || phoneKey_(r.Phone) === phoneKey_(m.Phone)).map(r => String(r.BookID));
    out.premiumVideos = me.classActive ? tab_('Videos').rows.filter(r => String(r.Audience).toUpperCase() === 'PREMIUM').map(videoView_).reverse() : [];
    const mk = nextMock_();
    out.mock = mk ? mockForMember_(mk, m) : null;
    out.lastMock = lastResultMock_(m);
    try { const app = pushAppId_(); out.push = app && !m._admin ? { app, id: pushId_(m.ID) } : null; } catch (e) { out.push = null; }
    return out;
  },

  notesList(b, m) {
    const sh = SpreadsheetApp.getActive().getSheetByName('Notes');
    if (!sh) return { ok: true, notes: [], full: false, owned: [] };
    const list = tab_('Notes').rows.map(r => ({ id: String(r.NID), s: String(r.Subject), t: String(r.Topic), title: String(r.Title), words: String(r.Body).split(/\s+/).length, f: isFree_(r) }));
    return { ok: true, notes: list, full: !!m._admin || memberView_(m).appActive, free: freeNoteIds_(list), owned: m._admin ? list.map(n => n.id) : ownedNotes_(m), price: Number(settings_().price_note || 2000) };
  },

  note(b, m) {
    const sh = SpreadsheetApp.getActive().getSheetByName('Notes');
    if (!sh) return { ok: false, msg: 'No notes yet.' };
    const rows = tab_('Notes').rows, r = rows.find(x => String(x.NID) === String(b.id));
    if (!r) return { ok: false, msg: 'Note not found.' };
    const list = rows.map(x => ({ id: String(x.NID), s: String(x.Subject), f: isFree_(x) }));
    if (!m._admin && !memberView_(m).appActive && freeNoteIds_(list).indexOf(String(r.NID)) < 0 && ownedNotes_(m).indexOf(String(r.NID)) < 0) return { ok: false, locked: true, msg: 'Detailed summary notes come with App Access. Subscribe to read every note, practise every topic and take full CBT mocks.' };
    return { ok: true, note: { id: String(r.NID), s: String(r.Subject), t: String(r.Topic), title: String(r.Title), body: String(r.Body) } };
  },

  rapid(b, m) {
    if (!canStudy_(m)) return { ok: false, locked: true, msg: 'The rapid-fire quiz is part of App Access.' };
    const subj = String(b.subject || 'Mixed'), subs = SUBJECTS.indexOf(subj) >= 0 ? [subj] : String(m.Subjects || '').split(',').map(x => x.trim()).filter(x => SUBJECTS.indexOf(x) >= 0);
    const pool = bankAll_().filter(r => String(r.Status).toUpperCase() !== 'OFF' && !String(r.Image) && !String(r.Passage || '') && String(r.Question).length <= 220 && [r.A, r.B, r.C, r.D].every(o => String(o).length <= 60) && (subs.length ? subs.indexOf(String(r.Subject)) >= 0 : true) && String(r.Topic) !== 'Comprehension' && String(r.Topic) !== 'Cloze test');
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    return { ok: true, questions: pool.slice(0, 60).map(qView_) };
  },

  book(b, m) {
    const id = String(b.bookId);
    const owned = !!m._admin || tab_('Purchases').rows.some(r => String(r.BookID) === id && (String(r.MemberID) === String(m.ID) || phoneKey_(r.Phone) === phoneKey_(m.Phone)));
    const bk = tab_('Books').rows.find(r => String(r.BookID) === id);
    const useSample = !owned && b.sample && bk;
    if (useSample && String(bk.SampleID || '')) return bookPdf_(bk, String(bk.SampleID), true, b.part);
    if (owned && bk && String(bk.FileID || '')) return bookPdf_(bk, String(bk.FileID), false, b.part);
    if (useSample && String(bk.Sample || '')) return { ok: true, url: String(bk.Sample), title: String(bk.Title), sample: true };
    if (!owned) return { ok: false, msg: 'Buy this book to open it.' };
    if (!bk || !String(bk.FileURL)) return { ok: false, msg: 'This book is not uploaded yet.' };
    return { ok: true, url: String(bk.FileURL), title: String(bk.Title) };
  },

  avatar(b, m, mt) { setCell_(mt, m, 'Avatar', clean_(b.avatar, 20)); return { ok: true }; },

  checkin(b, m) {
    const me = memberView_(m);
    if (!me.classActive) return { ok: false, msg: 'Attendance is for active Premium Class students. Renew your class to check in.' };
    const code = String(b.code || '').trim();
    if (!/^\d{4}$/.test(code)) return { ok: false, msg: 'The class code has 4 digits.' };
    const now = Date.now(), today = today_();
    const s = tab_('Sessions').rows.find(r => asYmd_(r.Date) === today && String(r.Code) === code && asDate_(r.StartedAt).getTime() <= now && now <= asDate_(r.ClosesAt).getTime() + 30000);
    if (!s) return { ok: false, msg: 'That code is wrong or has expired. Codes only work for 15 minutes after class starts.' };
    if (me.subjects.indexOf(String(s.Subject)) < 0) return { ok: false, msg: 'That code is for ' + s.Subject + ', which is not one of your subjects.' };
    const at = tab_('Attendance');
    if (at.rows.some(r => String(r.SessionID) === String(s.SessionID) && String(r.MemberID) === String(m.ID))) return { ok: true, already: true, subject: String(s.Subject) };
    append_('Attendance', { Time: new Date(), MemberID: String(m.ID), Name: String(m.Name), Subject: String(s.Subject), SessionID: String(s.SessionID), Date: today, Slot: String(s.Slot) });
    return { ok: true, subject: String(s.Subject), slot: String(s.Slot), attendance: attendanceSummary_(m) };
  },

  topics(b, m) { return { ok: true, topics: topicCounts_() }; },

  questions(b, m) {
    if (!memberView_(m).appActive) return { ok: false, locked: true, msg: 'Topic practice is part of App Access. Subscribe to unlock every topic.' };
    const subj = String(b.subject), topic = String(b.topic);
    if (SUBJECTS.indexOf(subj) < 0) return { ok: false, msg: 'Pick a subject.' };
    const qs = bankPool_(subj).filter(r => r.Topic === topic);
    qs.sort((x, y) => (Number(x.Level) || 2) - (Number(y.Level) || 2));
    return { ok: true, questions: qs.map(qView_) };
  },

  fullMock(b, m) {
    if (!memberView_(m).appActive) return { ok: false, locked: true, msg: 'The full CBT mock is part of App Access.' };
    const subs = String(b.subjects || '').split(',').filter(x => SUBJECTS.indexOf(x) >= 0);
    if (subs.length !== 4 || subs.indexOf('English') < 0) return { ok: false, msg: 'Pick English and 3 other subjects.' };
    const seen = {}; (b.seen || []).forEach(id => seen[id] = 1);
    let out = [];
    subs.forEach(sj => {
      const half = String(b.size) === 'half';
      const need = sj === 'English' ? (half ? 30 : 60) : (half ? 20 : 40);
      const pool = bankPool_(sj);
      // a passage and its questions count as one unit, so they are never split up or scattered
      const units = qUnits_(pool), isNew = u => u.some(r => !seen[String(r.QID)]);
      const order = shuffle_(units.filter(isNew)).concat(shuffle_(units.filter(u => !isNew(u))));
      const pick = []; let got = 0;
      if (sj === 'English') {
        // like the real paper: passages first (full: 2 comprehension/summary + 1 cloze; half: 1 comprehension/summary)
        const multi = order.filter(u => u.length > 1), want = half ? [['Comprehension', 'Summary'], 1, ['Cloze test'], 0] : [['Comprehension', 'Summary'], 2, ['Cloze test'], 1];
        for (let w = 0; w < want.length; w += 2) multi.filter(u => want[w].indexOf(String(u[0].Topic)) >= 0).slice(0, want[w + 1]).forEach(u => { if (got + u.length <= need) { pick.push(u); got += u.length; } });
        order.filter(u => u.length === 1).forEach(u => { if (got < need) { pick.push(u); got += u.length; } });
      } else {
        // like the real UTME: a couple of diagram questions per subject (2 in a full paper, 1 in a half), never more
        const pics = order.filter(u => u.length === 1 && String(u[0].Image || '')).slice(0, half ? 1 : 2);
        pics.forEach(u => { pick.push(u); got += 1; });
        order.forEach(u => { if (got >= need) return; if (u.length === 1 && String(u[0].Image || '')) return; if (u.length > 1 && got + u.length > need + 2) return; pick.push(u); got += u.length; });
      }
      if (got < need) order.forEach(u => { if (got < need && pick.indexOf(u) < 0 && !(sj !== 'English' && u.length === 1 && String(u[0].Image || '')) && got + u.length <= need + 2) { pick.push(u); got += u.length; } });
      // passages first, as in the real exam, then the single questions
      const multi = pick.filter(u => u.length > 1), single = sj === 'English' ? pick.filter(u => u.length === 1) : shuffle_(pick.filter(u => u.length === 1));
      out = out.concat([].concat.apply([], multi.concat(single)).map(qView_));
    });
    return { ok: true, questions: out };
  },

  report(b, m) {
    const qid = clean_(b.qid, 60).trim();
    if (!qid) return { ok: false, msg: 'No question to report.' };
    const reason = REPORT_REASONS_.indexOf(String(b.reason)) >= 0 ? String(b.reason) : 'Something else';
    const where = ['practice', 'full', 'mock', 'free', 'challenge', 'war', 'saved'].indexOf(String(b.where)) >= 0 ? String(b.where) : 'practice';
    const note = clean_(b.note, 400).trim();
    const cache = CacheService.getScriptCache(), ck = 'rep_' + m.ID, n = Number(cache.get(ck) || 0);
    if (n >= 20) return { ok: false, msg: 'You have sent many reports this hour. Thank you! Please try again later.' };
    cache.put(ck, String(n + 1), 3600);
    ensureCols_('Reports');
    const t = tab_('Reports');
    // one open report per student per question: a second one updates the first
    const ex = t.rows.find(r => String(r.QID) === qid && String(r.MemberID) === String(m.ID) && String(r.Status).toUpperCase() !== 'DONE');
    if (ex) { setCell_(t, ex, 'Reason', reason); if (note) setCell_(t, ex, 'Note', note); setCell_(t, ex, 'Time', new Date()); return { ok: true, already: true }; }
    append_('Reports', { Time: new Date(), QID: qid, MemberID: String(m.ID), Note: note, Status: 'NEW', Reason: reason, Where: where, Subject: clean_(b.subject, 30) });
    return { ok: true };
  },

  practiceLog(b, m) {
    const wk = String(b.week || ''), now = weekKey_(today_()), prev = weekKey_(ymd_(new Date(Date.now() - 7 * 86400000)));
    if (wk !== now && wk !== prev) return { ok: true, skipped: true };
    const n = Math.max(0, Math.min(300, Math.floor(Number(b.n) || 0))), c = Math.max(0, Math.min(n, Math.floor(Number(b.c) || 0)));
    if (!n) return { ok: true };
    const cache = CacheService.getScriptCache(), ck = 'plog_' + m.ID, used = Number(cache.get(ck) || 0);
    if (used + n > 800) return { ok: true, skipped: true }; // more than 800 answers an hour is not real practice
    cache.put(ck, String(used + n), 3600);
    ensureTab_('PracticeLog');
    append_('PracticeLog', { Time: new Date(), MemberID: String(m.ID), Name: shortName_(m.Name), Week: wk, Answered: n, Correct: c });
    cache.remove('wb_' + wk);
    return { ok: true };
  },

  weekBoard(b, m) {
    const wk = weekKey_(today_()), rows = weeklyBoard_(wk);
    const pos = rows.findIndex(r => r.id === String(m.ID));
    const ends = new Date(wk.slice(1) + 'T00:00:00+01:00').getTime() + 7 * 86400000;
    const ch = challengeBoard_(wk), cpos = ch.findIndex(r => r.id === String(m.ID));
    const started = !m._admin && tab_('Challenge').rows.some(r => String(r.Week) === wk && String(r.MemberID) === String(m.ID));
    return { ok: true, week: wk, endsAt: ends, top: rows.slice(0, 10).map(r => ({ name: shortName_(r.name), c: r.c, n: r.n, me: r.id === String(m.ID) })), me: pos < 0 ? null : { rank: pos + 1, c: rows[pos].c, n: rows[pos].n }, of: rows.length,
      challenge: { n: CH_N, max: CH_MAX, minutes: CH_MIN, players: ch.length, done: cpos >= 0, started, score: cpos >= 0 ? ch[cpos].score : null, rank: cpos >= 0 ? cpos + 1 : null, top: ch.slice(0, 3).map(r => ({ name: r.name, score: r.score, me: r.id === String(m.ID) })) } };
  },
  /** Both leaderboards for this week: everyone who practised, and the weekly challenge. */
  boards(b, m) {
    const wk = weekKey_(today_()), pr = weeklyBoard_(wk), ch = challengeBoard_(wk);
    const ends = new Date(wk.slice(1) + 'T00:00:00+01:00').getTime() + 7 * 86400000;
    const mine = (rows, pos) => pos < 0 ? null : Object.assign({ rank: pos + 1 }, rows[pos]);
    return { ok: true, week: wk, endsAt: ends,
      practice: pr.slice(0, 200).map(r => ({ name: shortName_(r.name), c: r.c, n: r.n, me: r.id === String(m.ID) })), pracMe: mine(pr, pr.findIndex(r => r.id === String(m.ID))), pracOf: pr.length,
      challenge: ch.slice(0, 200).map(r => ({ name: r.name, score: r.score, secs: r.secs, me: r.id === String(m.ID) })), chMe: mine(ch, ch.findIndex(r => r.id === String(m.ID))), chOf: ch.length, n: CH_N, max: CH_MAX };
  },
  /** The weekly challenge: 20 questions, 10 minutes, one try. Open to every logged-in student. Answers are marked on the server. */
  challenge(b, m) {
    const wk = weekKey_(today_()), qs = challengeQs_(wk);
    if (qs.length < CH_N) return { ok: false, msg: 'This week\'s challenge is not ready yet. Check back soon.' };
    const t = tab_('Challenge'), row = m._admin ? null : t.rows.find(r => String(r.Week) === wk && String(r.MemberID) === String(m.ID));
    if (row && String(row.SubmittedAt || '')) { const ch = challengeBoard_(wk), pos = ch.findIndex(r => r.id === String(m.ID)); return { ok: true, done: true, score: Number(row.Score) || 0, n: CH_N, max: CH_MAX, rank: pos + 1, of: ch.length }; }
    if (!b.start) return { ok: true, ready: true, n: CH_N, max: CH_MAX, minutes: CH_MIN, started: !!row };
    let startedAt = Date.now();
    if (row) startedAt = asDate_(row.StartedAt) ? asDate_(row.StartedAt).getTime() : startedAt;
    else if (!m._admin) append_('Challenge', { Week: wk, MemberID: String(m.ID), Name: String(m.Name), StartedAt: new Date(startedAt), SubmittedAt: '', Answers: '', Score: '', Secs: '' });
    const view = qs.map(r => { const q = qView_(r); delete q.a; delete q.e; return q; });
    return { ok: true, week: wk, endsAt: startedAt + CH_MIN * 60000, questions: view, n: CH_N };
  },
  challengeSubmit(b, m) {
    const wk = weekKey_(today_()), qs = challengeQs_(wk);
    const ans = b.answers && typeof b.answers === 'object' ? b.answers : {};
    let right = 0; const key = qs.map(r => { const q = qView_(r); if (Number(ans[q.id]) === q.a) right++; return { id: q.id, a: q.a, e: q.e }; });
    const score = Math.round(right * CH_MAX / qs.length);
    if (m._admin) return { ok: true, score, right, n: CH_N, max: CH_MAX, key, rank: null, of: challengeBoard_(wk).length, preview: true };
    const lock = LockService.getScriptLock(); if (!lock.tryLock(15000)) return { ok: false, msg: 'Busy. Tap submit again.' };
    try {
      const t = tab_('Challenge'), row = t.rows.find(r => String(r.Week) === wk && String(r.MemberID) === String(m.ID));
      if (!row) return { ok: false, msg: 'Start the challenge first.' };
      if (String(row.SubmittedAt || '')) return { ok: true, score: Number(row.Score) || 0, n: CH_N, max: CH_MAX, key, already: true };
      const st = asDate_(row.StartedAt), secs = Math.min(CH_MIN * 60, Math.max(1, Math.round((Date.now() - (st ? st.getTime() : Date.now())) / 1000)));
      setCell_(t, row, 'SubmittedAt', new Date()); setCell_(t, row, 'Score', score); setCell_(t, row, 'Secs', secs);
      setCell_(t, row, 'Answers', clean_(JSON.stringify(ans), 2000));
    } finally { lock.releaseLock(); }
    CacheService.getScriptCache().remove('chb_' + wk);
    const ch = challengeBoard_(wk), pos = ch.findIndex(r => r.id === String(m.ID));
    return { ok: true, score, right, n: CH_N, max: CH_MAX, key, rank: pos + 1, of: ch.length };
  },
  /** Comments under Premium Class videos (Premium students and staff only). */
  videoComments(b, m) {
    const id = String(b.id || '');
    const v = tab_('Videos').rows.find(r => vid_(r) === id);
    if (!v) return { ok: false, msg: 'Video not found.' };
    if (String(v.Audience).toUpperCase() === 'PREMIUM' && !memberView_(m).classActive) return { ok: false, msg: 'Comments on class videos are for Premium Class students.' };
    const rows = tab_('Comments').rows.filter(r => String(r.VideoID) === id && String(r.Hidden).toUpperCase() !== 'YES');
    return { ok: true, comments: rows.slice(-200).map(r => ({ id: String(r.CID), name: String(r.Staff) ? String(r.Name) : shortName_(r.Name), staff: !!String(r.Staff), text: String(r.Text), time: asDate_(r.Time) ? asDate_(r.Time).getTime() : 0, mine: String(r.MemberID) === String(m.ID) })) };
  },
  videoComment(b, m) {
    const id = String(b.id || ''), text = clean_(String(b.text || '').replace(/\s+/g, ' ').trim(), 500);
    const v = tab_('Videos').rows.find(r => vid_(r) === id);
    if (!v) return { ok: false, msg: 'Video not found.' };
    if (String(v.Audience).toUpperCase() === 'PREMIUM' && !memberView_(m).classActive) return { ok: false, msg: 'Comments on class videos are for Premium Class students.' };
    if (text.length < 2) return { ok: false, msg: 'Type your comment.' };
    const cache = CacheService.getScriptCache(), k = 'cm_' + String(m.ID), n = Number(cache.get(k) || 0);
    if (n >= 20) return { ok: false, msg: 'You have posted many comments. Try again in an hour.' };
    cache.put(k, String(n + 1), 3600);
    ensureCols_('Comments');
    append_('Comments', { Time: new Date(), CID: 'C' + Date.now().toString(36) + randDigits_(3), VideoID: id, MemberID: String(m.ID), Name: String(m.Name), Text: text, Hidden: '', Staff: '' });
    return MEMBER_API.videoComments(b, m);
  },

  result(b, m) {
    append_('Results', { Time: new Date(), MemberID: String(m.ID), Name: String(m.Name), Mode: clean_(b.mode, 40), Title: clean_(b.title, 120), Subjects: clean_(b.subjects, 200), Scores: clean_(b.scores, 300), Total: clean_(b.total, 20) });
    return { ok: true };
  },

  mockStart(b, m) {
    const mk = tab_('Mocks').rows.find(r => String(r.MockID) === String(b.mockId));
    if (!mk) return { ok: false, msg: 'Mock not found.' };
    const st = mockForMember_(mk, m);
    if (!st.canSit) return { ok: false, msg: st.why || 'You cannot sit this mock.' };
    let att = findAttempt_(String(mk.MockID), String(m.ID));
    const me = memberView_(m);
    if (att && att.SubmittedAt) return { ok: false, msg: 'You have already submitted this mock. Results drop at ' + fmtTime_(asDate_(mk.ResultsAt)) + '.' };
    const now = Date.now(), closes = asDate_(mk.Closes).getTime();
    const qs = mockQs_(String(mk.MockID));
    if (!att) {
      if (now >= closes) return { ok: false, msg: 'This mock has closed.' };
      let subs = me.subjects;
      if (!me.classActive) subs = String(b.subjects || '').split(',').filter(x => SUBJECTS.indexOf(x) >= 0);
      if (subs.length !== 4 || subs.indexOf('English') < 0) return { ok: false, msg: 'Pick English and 3 other subjects.' };
      const per = Number(mk.PerSubject) || 15;
      const paper = [];
      subs.forEach(sj => { qs.filter(r => r.Subject === sj).slice(0, per).forEach(r => paper.push([r.QID, shuffle_([0, 1, 2, 3])])); });
      if (!paper.length) return { ok: false, msg: 'The questions for this mock are not ready yet.' };
      shuffle_(paper);
      const ends = Math.min(now + (Number(mk.Minutes) || 30) * 60000, closes);
      // appendRow is safe when many students start at the same moment, so no lock is needed
      const sh = SpreadsheetApp.getActive().getSheetByName('Attempts');
      const o = { MockID: String(mk.MockID), MemberID: String(m.ID), Name: String(m.Name), Subjects: subs.join(', '), StartedAt: new Date(now), EndsAt: new Date(ends), SubmittedAt: '', Paper: JSON.stringify(paper), Answers: '', Scores: '', Total: '' };
      sh.appendRow(TABS.Attempts.map(h => o[h]));
      att = findAttempt_(String(mk.MockID), String(m.ID)); // the first row wins if a student tapped twice
      if (!att) return { ok: false, retry: true, msg: 'Busy. Please tap Start again.' };
    }
    const paper = JSON.parse(att.Paper);
    const byId = {}; qs.forEach(r => { byId[r.QID] = r; });
    const questions = paper.map(p => {
      const r = byId[p[0]] || {};
      const opts = [r.A, r.B, r.C, r.D].map(x => String(x == null ? '' : x));
      return { id: p[0], s: String(r.Subject || ''), q: String(r.Question || ''), img: String(r.Image || ''), o: p[1].map(i => opts[i]) };
    });
    return { ok: true, endsAt: asDate_(att.EndsAt).getTime(), now, title: String(mk.Title), subjects: String(att.Subjects).split(',').map(x => x.trim()), questions, answers: att.Answers ? JSON.parse(att.Answers) : {} };
  },

  mockSave(b, m) { // autosave answers while sitting
    const att = findAttempt_(String(b.mockId), String(m.ID));
    if (!att || att.SubmittedAt) return { ok: false };
    if (Date.now() > asDate_(att.EndsAt).getTime() + MOCK_GRACE_) return { ok: false };
    att._sh.getRange(att._r, att._head.indexOf('Answers') + 1).setValue(JSON.stringify(b.answers || {}));
    return { ok: true };
  },

  mockSubmit(b, m) {
    const att = findAttempt_(String(b.mockId), String(m.ID));
    if (!att) return { ok: false, msg: 'No attempt found.' };
    if (att.SubmittedAt) return { ok: true, already: true, resultsAt: mockResultsAt_(b.mockId) };
    // answers sent well after time is up are not accepted: the last autosave is used instead
    let answers = b.answers || {};
    if (Date.now() > asDate_(att.EndsAt).getTime() + MOCK_GRACE_) answers = att.Answers ? JSON.parse(att.Answers) : {};
    const graded = gradeAttempt_(att, answers);
    writeAttempt_(att, { Answers: JSON.stringify(answers), Scores: JSON.stringify(graded.scores), Total: graded.total, SubmittedAt: new Date() });
    return { ok: true, resultsAt: mockResultsAt_(b.mockId) };
  },

  mockResult(b, m) {
    const mk = tab_('Mocks').rows.find(r => String(r.MockID) === String(b.mockId));
    if (!mk) return { ok: false, msg: 'Mock not found.' };
    if (asDate_(mk.ResultsAt).getTime() > Date.now()) return { ok: false, wait: true, msg: 'Results drop at ' + fmtTime_(asDate_(mk.ResultsAt)) + '.' };
    const rank = ranking_(String(mk.MockID));
    const att = findAttempt_(String(mk.MockID), String(m.ID));
    if (!att) return { ok: false, msg: 'You did not sit this mock.' };
    const pos = rank.findIndex(r => r.id === String(m.ID));
    const byId = {}; mockQs_(String(mk.MockID)).forEach(r => { byId[r.QID] = r; });
    const answers = att.Answers ? JSON.parse(att.Answers) : {};
    const review = JSON.parse(att.Paper).map(p => {
      const r = byId[p[0]] || {};
      const opts = [r.A, r.B, r.C, r.D].map(x => String(x == null ? '' : x));
      const correct = 'ABCD'.indexOf(String(r.Answer || '').trim().toUpperCase());
      return { id: String(p[0]), s: String(r.Subject), t: String(r.Topic || ''), q: String(r.Question || ''), img: String(r.Image || ''), o: p[1].map(i => opts[i]), a: p[1].indexOf(correct), mine: answers[p[0]] === undefined ? null : Number(answers[p[0]]), e: String(r.Explanation || '') };
    });
    // topic breakdown: how this student did in each topic of each subject
    const topics = {};
    review.forEach(q => {
      if (!q.s) return;
      const t = q.t || 'Other questions', bySub = topics[q.s] || (topics[q.s] = {}), x = bySub[t] || (bySub[t] = { t, c: 0, n: 0, skip: 0 });
      x.n++; if (q.mine === null) x.skip++; else if (q.mine === q.a) x.c++;
    });
    Object.keys(topics).forEach(s => { topics[s] = Object.values(topics[s]).sort((a, b) => b.c / b.n - a.c / a.n || b.n - a.n); });
    const answered = review.filter(q => q.mine !== null).length;
    return { ok: true, title: String(mk.Title), date: asYmd_(mk.Opens), scores: JSON.parse(att.Scores || '{}'), total: Number(att.Total) || 0, position: pos + 1, of: rank.length, top: rank.slice(0, 10).map(r => ({ name: r.name, total: r.total })), review, topics, answered, minutes: Math.max(1, Math.round((asDate_(att.SubmittedAt) - asDate_(att.StartedAt)) / 60000)), stats: mockStats_(String(mk.MockID), rank) };
  }
};

function qView_(r) {
  const v = { id: String(r.QID), s: String(r.Subject), t: String(r.Topic), l: Number(r.Level) || 2, q: String(r.Question), o: [r.A, r.B, r.C, r.D].map(String), a: Math.max(0, 'ABCD'.indexOf(String(r.Answer).trim().toUpperCase())), e: String(r.Explanation || ''), img: String(r.Image || '') };
  const ps = String(r.Passage || '');
  if (ps) { v.p = ps; v.pg = psgKey_(ps); }
  return v;
}
/** Questions that share a passage (Comprehension, Cloze, Summary) get the same short key, so the app keeps them together. */
function psgKey_(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return 'P' + (h >>> 0).toString(36); }
/** Groups rows into units: a passage and all its questions stay together, in QID order. */
function qUnits_(rows) {
  const by = {}, units = [];
  rows.forEach(r => { const ps = String(r.Passage || ''); if (!ps) { units.push([r]); return; } const k = psgKey_(ps); if (!by[k]) { by[k] = []; units.push(by[k]); } by[k].push(r); });
  units.forEach(u => u.sort((a, b) => String(a.QID) < String(b.QID) ? -1 : 1));
  return units;
}

/* ============================== QUESTION BANK CACHE ==============================
   Reading the whole Questions sheet takes seconds once the bank is big, so each subject's live questions are kept
   in the script cache (6 hours). Any change to the bank (upload, edit, hide, a hand edit in the sheet) bumps a
   version number, so students never see an old copy. If the cache is empty or too small, the sheet is read as before. */
const BANK_SECS_ = 21600;
let BANK_MEMO_ = null;
function bankVersion_() {
  const p = PropertiesService.getScriptProperties();
  let v = p.getProperty('bankv'); if (!v) { v = String(Date.now()); p.setProperty('bankv', v); }
  return v;
}
function bankChanged_() {
  BANK_MEMO_ = null;
  try { PropertiesService.getScriptProperties().setProperty('bankv', Date.now().toString(36) + Math.random().toString(36).slice(2, 7)); } catch (e) { }
  try { CacheService.getScriptCache().remove('topics'); } catch (e) { }
}
/** Live questions of one subject as row objects (the same fields as the sheet), from the cache when possible. */
function bankPool_(subj) {
  const v = bankVersion_();
  if (BANK_MEMO_ && BANK_MEMO_.v === v && BANK_MEMO_.pools[subj]) return BANK_MEMO_.pools[subj];
  if (!BANK_MEMO_ || BANK_MEMO_.v !== v) BANK_MEMO_ = { v, pools: {} };
  const hit = cacheGetBig_('bk' + v + '_' + subj);
  if (hit) { try { BANK_MEMO_.pools[subj] = bankUnpack_(subj, JSON.parse(hit)); return BANK_MEMO_.pools[subj]; } catch (e) { } }
  // not cached: read the sheet once and keep every subject
  const by = {}; SUBJECTS.forEach(sj => by[sj] = []);
  tab_('Questions').rows.forEach(r => { if (String(r.Status).toUpperCase() !== 'OFF' && by[String(r.Subject)]) by[String(r.Subject)].push(r); });
  SUBJECTS.forEach(sj => {
    const rows = by[sj].map(r => ({ QID: String(r.QID), Subject: sj, Topic: String(r.Topic), Level: Number(r.Level) || 2, Question: String(r.Question), A: String(r.A), B: String(r.B), C: String(r.C), D: String(r.D), Answer: String(r.Answer), Explanation: String(r.Explanation || ''), Image: String(r.Image || ''), Passage: String(r.Passage || '') }));
    BANK_MEMO_.pools[sj] = rows;
    const txt = JSON.stringify(bankPack_(rows));
    if (txt.length < 1900000) cachePutBig_('bk' + v + '_' + sj, txt, BANK_SECS_);
  });
  return BANK_MEMO_.pools[subj] || [];
}
function bankPack_(rows) { // passages are stored once, not once per question
  const ps = [], at = {};
  const q = rows.map(r => { let pi = -1; if (r.Passage) { if (at[r.Passage] === undefined) { at[r.Passage] = ps.length; ps.push(r.Passage); } pi = at[r.Passage]; }
    return [r.QID, r.Topic, r.Level, r.Question, r.A, r.B, r.C, r.D, r.Answer, r.Explanation, r.Image, pi]; });
  return { ps, q };
}
function bankUnpack_(subj, d) {
  return d.q.map(x => ({ QID: x[0], Subject: subj, Topic: x[1], Level: x[2], Question: x[3], A: x[4], B: x[5], C: x[6], D: x[7], Answer: x[8], Explanation: x[9], Image: x[10], Passage: x[11] >= 0 ? d.ps[x[11]] : '' }));
}
function bankAll_(subs) { return [].concat.apply([], (subs || SUBJECTS).map(bankPool_)); }

function topicCounts_() {
  const c = CacheService.getScriptCache();
  const hit = c.get('topics');
  if (hit) return JSON.parse(hit);
  const out = {};
  bankAll_().forEach(r => {
    const k = String(r.Subject) + '|' + String(r.Topic);
    out[k] = (out[k] || 0) + 1;
  });
  c.put('topics', JSON.stringify(out), 600);
  return out;
}

/* ============================== ATTENDANCE ============================== */

function attendanceSummary_(m) {
  const me = memberView_(m);
  const joined = me.joined || '2000-01-01';
  const mine = {};
  tab_('Attendance').rows.forEach(r => { if (String(r.MemberID) === String(m.ID)) mine[String(r.SessionID)] = 1; });
  // a class counts once its check-in has closed, or as soon as the student has checked in
  const sessions = tab_('Sessions').rows
    .filter(r => me.subjects.indexOf(String(r.Subject)) >= 0 && asYmd_(r.Date) >= joined && (asDate_(r.ClosesAt).getTime() < Date.now() || mine[String(r.SessionID)]))
    .sort((x, y) => asDate_(x.StartedAt) - asDate_(y.StartedAt));
  const list = sessions.map(s => ({ date: asYmd_(s.Date), subject: String(s.Subject), slot: String(s.Slot), present: !!mine[String(s.SessionID)] }));
  const attended = list.filter(x => x.present).length;
  let missedRow = 0;
  for (let i = list.length - 1; i >= 0 && !list[i].present; i--) missedRow++;
  let streak = 0;
  for (let i = list.length - 1; i >= 0 && list[i].present; i--) streak++;
  const today = today_();
  const openNow = tab_('Sessions').rows.filter(r => asYmd_(r.Date) === today && me.subjects.indexOf(String(r.Subject)) >= 0 && asDate_(r.ClosesAt).getTime() >= Date.now()).map(r => ({ subject: String(r.Subject), slot: String(r.Slot), checked: !!mine[String(r.SessionID)] }));
  return { total: list.length, attended, pct: list.length ? Math.round(attended / list.length * 100) : null, missedRow, streak, last: list.length ? list[list.length - 1] : null, recent: list.slice(-12).reverse(), openNow };
}

/* ============================== MOCKS ============================== */

function fmtTime_(d) { return d ? Utilities.formatDate(d, TZ, "EEE d MMM, h:mm a") : ''; }
function nextMock_() {
  const now = Date.now();
  const rows = tab_('Mocks').rows.filter(r => asDate_(r.ResultsAt) && asDate_(r.ResultsAt).getTime() + 3 * 86400000 > now);
  rows.sort((x, y) => asDate_(x.Opens) - asDate_(y.Opens));
  return rows[0] || null;
}
function mockPublic_(mk) {
  if (!mk) return null;
  return { id: String(mk.MockID), title: String(mk.Title), opens: asDate_(mk.Opens).getTime(), closes: asDate_(mk.Closes).getTime(), resultsAt: asDate_(mk.ResultsAt).getTime(), perSubject: Number(mk.PerSubject) || 15, minutes: Number(mk.Minutes) || 30, audience: String(mk.Audience || 'PREMIUM').toUpperCase() };
}
function mockForMember_(mk, m) {
  const me = memberView_(m), v = mockPublic_(mk), now = Date.now();
  const att = attLite_().find(r => String(r.MockID) === v.id && String(r.MemberID) === String(m.ID));
  v.allowed = me.classActive || (v.audience === 'ALL' && me.appActive);
  v.status = now < v.opens ? 'soon' : now < v.closes ? 'open' : now < v.resultsAt ? 'closed' : 'results';
  v.attempt = att ? (att.SubmittedAt ? 'submitted' : (asDate_(att.EndsAt).getTime() < now ? 'timeup' : 'running')) : 'none';
  v.canSit = v.allowed && v.status === 'open' && v.attempt !== 'submitted' && v.attempt !== 'timeup';
  if (!v.allowed) v.why = v.audience === 'PREMIUM' ? 'The biweekly mock is for Premium Class students.' : 'This mock needs App Access or the Premium Class.';
  else if (v.status === 'soon') v.why = 'Opens ' + fmtTime_(asDate_(mk.Opens)) + '.';
  else if (v.status !== 'open') v.why = 'This mock has closed.';
  v.needSubjects = !me.classActive;
  return v;
}
function lastResultMock_(m) {
  const now = Date.now();
  const ids = {}; attLite_().forEach(r => { if (String(r.MemberID) === String(m.ID)) ids[String(r.MockID)] = 1; });
  const mocks = tab_('Mocks').rows.filter(r => ids[String(r.MockID)] && asDate_(r.ResultsAt).getTime() <= now);
  mocks.sort((x, y) => asDate_(y.ResultsAt) - asDate_(x.ResultsAt));
  return mocks[0] ? { id: String(mocks[0].MockID), title: String(mocks[0].Title) } : null;
}
function gradeAttempt_(att, answers) {
  const paper = JSON.parse(att.Paper);
  const byId = {}; mockQs_(String(att.MockID)).forEach(r => { byId[r.QID] = r; });
  const per = {};
  paper.forEach(p => {
    const r = byId[p[0]]; if (!r) return;
    const s = String(r.Subject); per[s] = per[s] || { c: 0, n: 0 }; per[s].n++;
    const chosen = answers[p[0]];
    if (chosen !== undefined && chosen !== null && p[1][Number(chosen)] === 'ABCD'.indexOf(String(r.Answer).trim().toUpperCase())) per[s].c++;
  });
  const scores = {}; let sum = 0;
  Object.keys(per).forEach(s => { const sc = Math.round(per[s].c / per[s].n * 100); scores[s] = { c: per[s].c, n: per[s].n, score: sc }; sum += sc; });
  const k = Object.keys(per).length, total = k ? Math.round(sum / k * 4) : 0; // JAMB style: always out of 400
  return { scores, total };
}

/* ----- mock day: light reads, no global lock ----- */
const MOCK_GRACE_ = 5 * 60000; // answers are accepted up to 5 minutes after time is up (slow networks, busy server)
/** Every attempt without the heavy Paper and Answers columns. */
function attLite_() {
  const sh = SpreadsheetApp.getActive().getSheetByName('Attempts'), n = sh.getLastRow();
  if (n < 2) return [];
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  const iP = head.indexOf('Paper'), iA = head.indexOf('Answers');
  if (iP < 0 || iA !== iP + 1) return tab_('Attempts').rows; // unusual column order: read everything
  const left = sh.getRange(2, 1, n - 1, iP).getValues(), w = head.length - iA - 1;
  const right = w > 0 ? sh.getRange(2, iA + 2, n - 1, w).getValues() : [];
  const out = [];
  for (let i = 0; i < n - 1; i++) {
    if (left[i][0] === '' && left[i][1] === '') continue;
    const o = { _r: i + 2 };
    for (let j = 0; j < iP; j++) o[head[j]] = left[i][j];
    for (let j = 0; j < w; j++) o[head[iA + 1 + j]] = right[i][j];
    out.push(o);
  }
  return out;
}
/** One student's attempt at one mock, with every column (the first row wins if there are two). */
function findAttempt_(mockId, memberId) {
  const sh = SpreadsheetApp.getActive().getSheetByName('Attempts'), n = sh.getLastRow();
  if (n < 2) return null;
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  const iM = head.indexOf('MockID'), iU = head.indexOf('MemberID');
  const c0 = Math.min(iM, iU), c1 = Math.max(iM, iU);
  const ids = sh.getRange(2, c0 + 1, n - 1, c1 - c0 + 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][iM - c0]) === mockId && String(ids[i][iU - c0]) === memberId) {
      const v = sh.getRange(i + 2, 1, 1, head.length).getValues()[0], o = { _r: i + 2, _sh: sh, _head: head };
      head.forEach((h, j) => o[h] = v[j]);
      return o;
    }
  }
  return null;
}
/** Writes several columns of one attempt in a single call. */
function writeAttempt_(att, vals) {
  const sh = att._sh || SpreadsheetApp.getActive().getSheetByName('Attempts');
  const head = att._head || sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  const cols = Object.keys(vals).map(k => head.indexOf(k)).filter(i => i >= 0);
  const a = Math.min.apply(null, cols), z = Math.max.apply(null, cols);
  const row = sh.getRange(att._r, a + 1, 1, z - a + 1).getValues()[0];
  Object.keys(vals).forEach(k => { const i = head.indexOf(k); if (i >= 0) row[i - a] = vals[k]; att[k] = vals[k]; });
  sh.getRange(att._r, a + 1, 1, z - a + 1).setValues([row]);
}
/** A mock's questions, kept in the cache for 10 minutes so hundreds of students don't all read the sheet. */
function mockQs_(mockId) {
  const key = 'mq_' + mockId, hit = cacheGetBig_(key);
  if (hit) return JSON.parse(hit);
  const rows = tab_('MockQuestions').rows.filter(r => String(r.MockID) === mockId)
    .map(r => ({ QID: String(r.QID), Subject: String(r.Subject), Question: String(r.Question || ''), A: String(r.A), B: String(r.B), C: String(r.C), D: String(r.D), Answer: String(r.Answer || ''), Explanation: String(r.Explanation || ''), Image: String(r.Image || ''), Topic: String(r.Topic || '') }));
  cachePutBig_(key, JSON.stringify(rows), 600);
  return rows;
}
function mockQsChanged_(mockId) { cacheDelBig_('mq_' + mockId); }
function mockResultsAt_(mockId) { const mk = tab_('Mocks').rows.find(r => String(r.MockID) === String(mockId)); return mk && asDate_(mk.ResultsAt) ? asDate_(mk.ResultsAt).getTime() : 0; }
/** Cache values bigger than Google's 100 KB limit by splitting them into pieces. */
function cachePutBig_(key, text, secs) {
  try {
    if (text.length > 2000000) return;
    const c = CacheService.getScriptCache(), obj = {}; let k = 0;
    for (let p = 0; p < text.length; p += 90000) { obj[key + '_' + k] = text.substr(p, 90000); k++; }
    obj[key + '_n'] = String(k);
    c.putAll(obj, secs);
  } catch (e) { }
}
function cacheGetBig_(key) {
  try {
    const c = CacheService.getScriptCache(), n = Number(c.get(key + '_n') || 0);
    if (!n) return null;
    const keys = []; for (let i = 0; i < n; i++) keys.push(key + '_' + i);
    const got = c.getAll(keys), parts = [];
    for (let i = 0; i < n; i++) { if (got[key + '_' + i] == null) return null; parts.push(got[key + '_' + i]); }
    return parts.join('');
  } catch (e) { return null; }
}
function cacheDelBig_(key) { try { CacheService.getScriptCache().remove(key + '_n'); } catch (e) { } }

function closeOpenAttempts_(mockId) { // grade attempts that were never submitted, from their autosave
  const mk = tab_('Mocks').rows.find(r => String(r.MockID) === mockId);
  const props = PropertiesService.getScriptProperties(), done = props.getProperty('closed_' + mockId);
  const settled = mk && asDate_(mk.Closes) && Date.now() > asDate_(mk.Closes).getTime() + MOCK_GRACE_;
  if (done && settled) return; // already graded everyone after the mock closed
  const now = Date.now();
  attLite_().filter(r => String(r.MockID) === mockId && !r.SubmittedAt && asDate_(r.EndsAt) && asDate_(r.EndsAt).getTime() + MOCK_GRACE_ < now).forEach(lite => {
    const att = findAttempt_(mockId, String(lite.MemberID));
    if (!att || att.SubmittedAt || att._r !== lite._r) return;
    const g = gradeAttempt_(att, att.Answers ? JSON.parse(att.Answers) : {});
    writeAttempt_(att, { Scores: JSON.stringify(g.scores), Total: g.total, SubmittedAt: asDate_(att.EndsAt) });
  });
  if (settled) props.setProperty('closed_' + mockId, '1');
}
/** Class average, highest score and average per subject, for the result breakdown. */
function mockStats_(mockId, rank) {
  const cache = CacheService.getScriptCache(), hit = cache.get('mstat_' + mockId);
  if (hit) return JSON.parse(hit);
  const seen = {}, sub = {};
  attLite_().filter(r => String(r.MockID) === mockId && r.SubmittedAt).forEach(r => {
    const id = String(r.MemberID); if (seen[id]) return; seen[id] = 1;
    let sc = {}; try { sc = JSON.parse(r.Scores || '{}'); } catch (e) { }
    Object.keys(sc).forEach(s => { const x = sub[s] || (sub[s] = { sum: 0, n: 0, best: 0 }); x.sum += Number(sc[s].score) || 0; x.n++; x.best = Math.max(x.best, Number(sc[s].score) || 0); });
  });
  const totals = (rank || []).map(r => r.total);
  const out = { avg: totals.length ? Math.round(totals.reduce((a, b) => a + b, 0) / totals.length) : 0, best: totals.length ? Math.max.apply(null, totals) : 0, n: totals.length, subjects: {} };
  Object.keys(sub).forEach(s => { out.subjects[s] = { avg: Math.round(sub[s].sum / sub[s].n), best: sub[s].best }; });
  try { cache.put('mstat_' + mockId, JSON.stringify(out), 300); } catch (e) { }
  return out;
}
function ranking_(mockId) {
  const cache = CacheService.getScriptCache(), hit = cache.get('rank_' + mockId);
  if (hit) return JSON.parse(hit);
  closeOpenAttempts_(mockId);
  const seen = {}, rows = [];
  attLite_().filter(r => String(r.MockID) === mockId && r.SubmittedAt).forEach(r => {
    const id = String(r.MemberID); if (seen[id]) return; seen[id] = 1; // one row per student
    rows.push({ id, name: String(r.Name), total: Number(r.Total) || 0, t: asDate_(r.SubmittedAt).getTime() - asDate_(r.StartedAt).getTime() });
  });
  rows.sort((x, y) => y.total - x.total || x.t - y.t);
  const mk = tab_('Mocks').rows.find(r => String(r.MockID) === mockId);
  if (mk && asDate_(mk.Closes) && Date.now() > asDate_(mk.Closes).getTime() + MOCK_GRACE_) { try { cache.put('rank_' + mockId, JSON.stringify(rows), 300); } catch (e) { } }
  return rows;
}

/* ============================== STAFF API ============================== */

const STAFF_API = {
  staffHome(b, staff) {
    const today = today_();
    const sessions = tab_('Sessions').rows.filter(r => asYmd_(r.Date) === today && (staff.admin || String(r.Subject) === staff.subject))
      .map(r => sessionView_(r));
    const mocks = tab_('Mocks').rows.map(r => {
      const v = mockPublic_(r); v.deadline = asDate_(r.Deadline) ? asDate_(r.Deadline).getTime() : 0; v.counts = {};
      return v;
    });
    const mq = tab_('MockQuestions').rows;
    mocks.forEach(v => mq.forEach(q => { if (String(q.MockID) === v.id) v.counts[String(q.Subject)] = (v.counts[String(q.Subject)] || 0) + 1; }));
    mocks.sort((x, y) => y.opens - x.opens);
    return { ok: true, staff, sessions, mocks: mocks.slice(0, 12), slots: SLOTS, now: Date.now() };
  },

  startClass(b, staff) {
    const subject = staff.admin ? String(b.subject) : staff.subject;
    if (SUBJECTS.indexOf(subject) < 0) return { ok: false, msg: 'Pick a subject.' };
    const slot = SLOTS.indexOf(String(b.slot)) >= 0 ? String(b.slot) : SLOTS[0];
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      const today = today_();
      const st = tab_('Sessions');
      const ex = st.rows.find(r => asYmd_(r.Date) === today && String(r.Subject) === subject && String(r.Slot) === slot);
      if (ex) return { ok: true, session: sessionView_(ex), existing: true };
      const used = st.rows.filter(r => asYmd_(r.Date) === today).map(r => String(r.Code));
      let code; do { code = randDigits_(4); } while (used.indexOf(code) >= 0 || code[0] === '0');
      const now = new Date();
      append_('Sessions', { SessionID: newId_('S'), Date: today, Subject: subject, Slot: slot, Code: code, StaffID: staff.id, StartedAt: now, ClosesAt: new Date(now.getTime() + CHECKIN_MINUTES * 60000) });
      const fresh = tab_('Sessions').rows.find(r => asYmd_(r.Date) === today && String(r.Subject) === subject && String(r.Slot) === slot);
      return { ok: true, session: sessionView_(fresh) };
    } finally { lock.releaseLock(); }
  },

  sessionList(b, staff) {
    const s = tab_('Sessions').rows.find(r => String(r.SessionID) === String(b.sessionId));
    if (!s || (!staff.admin && String(s.Subject) !== staff.subject)) return { ok: false, msg: 'Not found.' };
    const present = tab_('Attendance').rows.filter(r => String(r.SessionID) === String(s.SessionID)).map(r => ({ id: String(r.MemberID), name: String(r.Name), time: asDate_(r.Time).getTime() }));
    const expected = tab_('Members').rows.filter(r => { const v = memberView_(r); return v.classActive && v.subjects.indexOf(String(s.Subject)) >= 0; }).map(r => ({ id: String(r.ID), name: String(r.Name) }));
    return { ok: true, session: sessionView_(s), present, absent: expected.filter(e => !present.some(p => p.id === e.id)) };
  },

  mockQs(b, staff) {
    const subject = staff.admin ? String(b.subject) : staff.subject;
    const mk = tab_('Mocks').rows.find(r => String(r.MockID) === String(b.mockId));
    if (!mk) return { ok: false, msg: 'Mock not found.' };
    const qs = tab_('MockQuestions').rows.filter(r => String(r.MockID) === String(mk.MockID) && String(r.Subject) === subject)
      .map(r => ({ qid: String(r.QID), q: String(r.Question), o: [r.A, r.B, r.C, r.D].map(String), a: String(r.Answer), e: String(r.Explanation || ''), img: String(r.Image || ''), t: String(r.Topic || '') }));
    return { ok: true, mock: mockPublic_(mk), deadline: asDate_(mk.Deadline) ? asDate_(mk.Deadline).getTime() : 0, subject, questions: qs, locked: !staff.admin && asDate_(mk.Deadline) && asDate_(mk.Deadline).getTime() < Date.now() };
  },

  saveMockQ(b, staff) {
    const subject = staff.admin ? String(b.subject) : staff.subject;
    if (SUBJECTS.indexOf(subject) < 0) return { ok: false, msg: 'Pick a subject.' };
    const mk = tab_('Mocks').rows.find(r => String(r.MockID) === String(b.mockId));
    if (!mk) return { ok: false, msg: 'Mock not found.' };
    if (!staff.admin && asDate_(mk.Deadline) && asDate_(mk.Deadline).getTime() < Date.now()) return { ok: false, msg: 'The deadline for this mock has passed. Ask an admin to make changes.' };
    const q = b.q || {};
    const opts = (q.o || []).map(x => clean_(x, 600).trim());
    if (!clean_(q.q, 3000).trim() && !q.imgData && !q.img) return { ok: false, msg: 'Type the question.' };
    if (opts.length !== 4 || opts.some(x => !x)) return { ok: false, msg: 'Fill all four options A to D.' };
    if ('ABCD'.indexOf(String(q.a)) < 0 || !q.a) return { ok: false, msg: 'Tick the correct answer.' };
    let img = clean_(q.img, 400);
    if (q.imgData) img = saveImage_(q.imgData, 'mock');
    ensureCols_('MockQuestions');
    const mq = tab_('MockQuestions');
    textCols_('MockQuestions', ['Question', 'A', 'B', 'C', 'D', 'Answer', 'Explanation', 'Image', 'Topic']);
    const row = q.qid ? mq.rows.find(r => String(r.QID) === String(q.qid) && String(r.MockID) === String(mk.MockID)) : null;
    const data = { MockID: String(mk.MockID), QID: row ? String(row.QID) : newId_('Q'), Subject: subject, Question: clean_(q.q, 3000), A: opts[0], B: opts[1], C: opts[2], D: opts[3], Answer: String(q.a), Explanation: clean_(q.e, 2000), Image: img, StaffID: staff.id, Updated: new Date(), Topic: clean_(q.t, 120) };
    if (row) TABS.MockQuestions.forEach(h => { if (mq.head.indexOf(h) >= 0) setCell_(mq, row, h, data[h]); });
    else append_('MockQuestions', data);
    mockQsChanged_(String(mk.MockID));
    return { ok: true, qid: data.QID };
  },

  /** Many mock questions at once, from a CSV (e.g. made by any Claude chat from a tutor's PDF). */
  uploadMockQs(b, staff) {
    const mk = tab_('Mocks').rows.find(r => String(r.MockID) === String(b.mockId));
    if (!mk) return { ok: false, msg: 'Mock not found.' };
    if (!staff.admin && asDate_(mk.Deadline) && asDate_(mk.Deadline).getTime() < Date.now()) return { ok: false, msg: 'The deadline for this mock has passed. Ask an admin to upload.' };
    const pick = staff.admin ? String(b.subject || '') : staff.subject;
    const rows = Array.isArray(b.rows) ? b.rows.slice(0, 200) : [];
    if (!rows.length) return { ok: false, msg: 'No questions in the file.' };
    const good = [], bad = [];
    rows.forEach((r, i) => {
      const subj = staff.admin ? (SUBJECTS.indexOf(String(r.Subject || '').trim()) >= 0 ? String(r.Subject).trim() : pick) : staff.subject;
      const q = clean_(r.Question, 3000).trim(), o = ['A', 'B', 'C', 'D'].map(k => clean_(r[k], 600).trim()), ans = String(r.Answer || '').trim().toUpperCase().replace(/[^ABCD]/g, '').slice(0, 1);
      const img = img_(r.Image);
      const why = SUBJECTS.indexOf(subj) < 0 ? 'no subject' : (!q && !img) ? 'no question' : o.some(x => !x) ? 'an option is empty' : !ans ? 'no answer (A, B, C or D)' : '';
      if (why) { bad.push({ n: Number(r._n) || i + 1, why }); return; }
      good.push({ subj, q, o, ans, e: clean_(r.Explanation, 2000), img, t: clean_(r.Topic, 120).trim() });
    });
    if (!good.length) return { ok: false, msg: 'No question could be saved.', bad };
    ensureCols_('MockQuestions');
    const sh = SpreadsheetApp.getActive().getSheetByName('MockQuestions');
    textCols_('MockQuestions', ['Question', 'A', 'B', 'C', 'D', 'Answer', 'Explanation', 'Image', 'Topic']);
    const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
    let removed = 0;
    if (b.replace) { // take out this mock's old questions for the subjects in the file, bottom row first
      const subs = {}; good.forEach(g => { subs[g.subj] = 1; });
      const old = tab_('MockQuestions').rows.filter(r => String(r.MockID) === String(mk.MockID) && subs[String(r.Subject)]).map(r => r._r).sort((x, y) => y - x);
      old.forEach(r => sh.deleteRow(r)); removed = old.length;
    }
    const now = new Date(), stamp = Utilities.formatDate(now, TZ, 'yyMMdd');
    const vals = good.map(g => { const o = { MockID: String(mk.MockID), QID: 'Q' + stamp + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase(), Subject: g.subj, Question: g.q, A: g.o[0], B: g.o[1], C: g.o[2], D: g.o[3], Answer: g.ans, Explanation: g.e, Image: g.img, StaffID: staff.id, Updated: now, Topic: g.t }; return head.map(h => o[h] === undefined ? '' : o[h]); });
    const start = nextRow_(sh); room_(sh, start + vals.length + 50);
    sh.getRange(start, 1, vals.length, head.length).setValues(vals);
    mockQsChanged_(String(mk.MockID));
    const per = {}; good.forEach(g => { per[g.subj] = (per[g.subj] || 0) + 1; });
    return { ok: true, added: good.length, removed, per, bad };
  },

  deleteMockQ(b, staff) {
    const mq = tab_('MockQuestions');
    const row = mq.rows.find(r => String(r.QID) === String(b.qid));
    if (!row) return { ok: false, msg: 'Not found.' };
    if (!staff.admin) {
      const mk = tab_('Mocks').rows.find(r => String(r.MockID) === String(row.MockID));
      if (String(row.Subject) !== staff.subject) return { ok: false, msg: 'Not your subject.' };
      if (mk && asDate_(mk.Deadline) && asDate_(mk.Deadline).getTime() < Date.now()) return { ok: false, msg: 'The deadline has passed.' };
    }
    mq.sh.deleteRow(row._r);
    mockQsChanged_(String(row.MockID));
    return { ok: true };
  },

  /* ----- admin only ----- */
  adminOverview(b, staff) {
    const members = tab_('Members').rows.map(r => memberView_(r));
    const pending = tab_('Payments').rows.filter(r => r.Approved !== true && !String(r.Status) && String(r.Method) !== 'PAYSTACK').map(r => ({ name: String(r.Name), phone: String(r.Phone), item: String(r.Item), amount: Number(r.Amount), time: asDate_(r.Time) ? asDate_(r.Time).getTime() : 0 }));
    const mt = tab_('Members');
    const atRisk = [];
    mt.rows.forEach(r => {
      const v = memberView_(r);
      if (!v.classActive) return;
      const a = attendanceSummary_(r);
      if (a.missedRow >= 3) atRisk.push({ id: v.id, name: v.name, phone: v.phone, missedRow: a.missedRow, pct: a.pct });
    });
    const reports = tab_('Reports').rows.filter(r => String(r.QID) && String(r.Status).toUpperCase() !== 'DONE').map(r => ({ qid: String(r.QID), note: String(r.Note), reason: String(r.Reason || ''), by: String(r.MemberID), time: asDate_(r.Time) ? asDate_(r.Time).getTime() : 0 })).reverse().slice(0, 50);
    const expiring = members.filter(v => (v.classActive || v.appActive)).filter(v => {
      const soon = Date.now() + 3 * 86400000;
      return (v.classActive && endOfDay_(v.classExpiry).getTime() < soon) || (v.appActive && endOfDay_(v.appExpiry).getTime() < soon);
    }).map(v => ({ id: v.id, name: v.name, phone: v.phone, classExpiry: v.classExpiry, appExpiry: v.appExpiry }));
    return {
      ok: true, counts: { premium: members.filter(v => v.classActive).length, app: members.filter(v => v.appActive).length, all: members.length, questions: Math.max(0, SpreadsheetApp.getActive().getSheetByName('Questions').getLastRow() - 1) },
      pending, atRisk, reports, expiring, settings: settings_(), dateNews: dateNews_()
    };
  },

  adminMembers(b) {
    return { ok: true, members: tab_('Members').rows.map(r => Object.assign(memberView_(r), { active: String(r.Active || 'YES') })) };
  },

  adminAddMember(b) {
    const m = b.member || {};
    const name = clean_(m.name, 80).trim(), phone = phoneKey_(m.phone);
    if (name.length < 3) return { ok: false, msg: 'Type the full name.' };
    if (phone.length !== 10) return { ok: false, msg: 'Type a correct phone number.' };
    const type = m.type === 'APP' ? 'APP' : 'PREMIUM';
    let subjects = '';
    if (type === 'PREMIUM') {
      const subs = String(m.subjects || '').split(',').map(x => x.trim()).filter(x => SUBJECTS.indexOf(x) >= 0);
      if (subs.length !== 4 || subs.indexOf('English') < 0) return { ok: false, msg: 'Pick English and 3 other subjects.' };
      subjects = subs.join(', ');
    }
    const ymd = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '';
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      const mt = tab_('Members');
      if (findMember_(mt, phone)) return { ok: false, msg: 'Someone with this phone number is already in the app.' };
      let id = '';
      if (type === 'PREMIUM' && String(m.id || '').trim()) {
        id = regNo_(m.id);
        if (!id) return { ok: false, msg: 'That reg number does not look right. Use the PSA format, e.g. PSA/UTME/2027/0045, or leave it empty.' };
        if (mt.rows.some(r => String(r.ID).toUpperCase() === id)) return { ok: false, msg: id + ' already belongs to another student.' };
      }
      const o = { ID: type === 'PREMIUM' ? (id || nextRegNo_(mt)) : phone, Type: type, Name: name, Phone: phone, PIN: randDigits_(4), Subjects: subjects, ClassExpiry: type === 'PREMIUM' ? ymd(m.classExpiry) : '', AppExpiry: ymd(m.appExpiry), Avatar: '', Badge: m.founding ? 'FOUNDING' : '', Active: 'YES', Joined: today_() };
      append_('Members', o);
      return { ok: true, id: o.ID, pin: o.PIN, name };
    } finally { lock.releaseLock(); }
  },

  adminSaveMock(b) {
    const m = b.mock || {};
    const ymd = String(m.date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return { ok: false, msg: 'Pick the mock date.' };
    const hm = x => /^\d{2}:\d{2}$/.test(String(x || '')) ? String(x) : null;
    const opens = hm(m.opens) || '15:00', closes = hm(m.closes) || '21:00', results = hm(m.results) || '23:00';
    const rymd = /^\d{4}-\d{2}-\d{2}$/.test(String(m.resultsDate || '')) ? String(m.resultsDate) : ymd;
    const data = {
      Title: clean_(m.title || 'PSA Mock', 80), Opens: lagosDate_(ymd, opens), Closes: lagosDate_(ymd, closes), ResultsAt: lagosDate_(rymd, results),
      PerSubject: Math.min(100, Math.max(1, Number(m.perSubject) || 15)), Minutes: Math.min(300, Math.max(5, Number(m.minutes) || 30)),
      Audience: String(m.audience).toUpperCase() === 'ALL' ? 'ALL' : 'PREMIUM',
      Deadline: m.deadline && /^\d{4}-\d{2}-\d{2}$/.test(m.deadline) ? lagosDate_(m.deadline, '23:00') : new Date(lagosDate_(ymd, '23:00').getTime() - 2 * 86400000)
    };
    if (data.Closes <= data.Opens) return { ok: false, msg: 'Closing time must be after opening time.' };
    if (data.ResultsAt < data.Closes) return { ok: false, msg: 'Results must come out after the mock closes. Change the results time or date.' };
    const t = tab_('Mocks');
    const row = m.id ? t.rows.find(r => String(r.MockID) === String(m.id)) : null;
    if (row) Object.keys(data).forEach(k => setCell_(t, row, k, data[k]));
    else { data.MockID = newId_('M'); append_('Mocks', data); }
    return { ok: true };
  },

  adminUpload(b) {
    // Adds new questions; a QID already in the bank is UPDATED in place (its Status, e.g. OFF, is kept).
    const rows = b.rows || [];
    ensureCols_('Questions');
    const t = tab_('Questions');
    textCols_('Questions', ['QID', 'Topic', 'Question', 'A', 'B', 'C', 'D', 'Answer', 'Explanation', 'Image', 'Passage']);
    const at = {}; t.rows.forEach(r => at[String(r.QID)] = r);
    const out = [], upd = []; let skipped = 0, same = 0;
    rows.forEach(r => {
      const subj = SUBJECTS.find(s => s.toLowerCase() === String(r.Subject || '').trim().toLowerCase());
      const ans = String(r.Answer || '').trim().toUpperCase();
      if (!subj || !r.Topic || !r.Question || !r.A || !r.B || !r.C || !r.D || 'ABCD'.indexOf(ans) < 0 || ans.length !== 1) { skipped++; return; }
      const qid = String(r.QID || '').trim() || newId_('P');
      const vals = [qid, subj, clean_(r.Topic, 120), Math.min(3, Math.max(1, Number(r.Level) || 2)), clean_(r.Question, 3000), clean_(r.A, 600), clean_(r.B, 600), clean_(r.C, 600), clean_(r.D, 600), ans, clean_(r.Explanation, 2000), img_(r.Image)];
      const psg = clean_(r.Passage, 8000);
      const ex = at[qid];
      if (ex) {
        if (ex._new) { skipped++; return; } // same QID twice in one file
        const cur = TABS.Questions.slice(0, 12).map(h => String(ex[h])).concat([String(ex.Passage || '')]);
        if (cur.join('\u0001') === vals.map(String).concat([psg]).join('\u0001')) { same++; return; }
        upd.push({ r: ex._r, vals: vals.concat([ex.Status || 'LIVE', psg]) });
        TABS.Questions.slice(0, 12).forEach((h, j) => ex[h] = vals[j]); ex.Passage = psg;
        return;
      }
      at[qid] = { _new: true };
      out.push(vals.concat(['LIVE', psg]));
    });
    upd.forEach(u => t.sh.getRange(u.r, 1, 1, u.vals.length).setValues([u.vals]));
    if (out.length) { const r0 = nextRow_(t.sh); room_(t.sh, r0 + out.length + 50); t.sh.getRange(r0, 1, out.length, out[0].length).setValues(out); }
    if (out.length || upd.length) bankChanged_();
    return { ok: true, added: out.length, updated: upd.length, same, skipped };
  },

  adminRetireBank(b) {
    // Owner only. Hides (Status OFF) EVERY old question in the bank, all subjects, so only the new PSA bank shows.
    // New-bank questions have IDs like PHY1-0001, CHM2-0450 and are never touched. Nothing is deleted.
    const t = tab_('Questions'), col = TABS.Questions.indexOf('Status') + 1;
    const old = t.rows.filter(r => String(r.QID) && !NEW_QID_.test(String(r.QID)) && String(r.Status).toUpperCase() !== 'OFF');
    const keep = t.rows.filter(r => NEW_QID_.test(String(r.QID))).length;
    if (b.check) return { ok: true, old: old.length, keep };
    old.forEach(r => t.sh.getRange(r._r, col).setValue('OFF'));
    bankChanged_();
    return { ok: true, retired: old.length, keep };
  },

  adminPost(b) { // videos, news, messages
    const kind = String(b.kind);
    if (kind === 'video') {
      const url = clean_(b.url, 300).trim();
      if (!/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//.test(url)) return { ok: false, msg: 'Paste a YouTube link.' };
      append_('Videos', { Time: new Date(), Title: clean_(b.title, 150), URL: url, Audience: String(b.audience).toUpperCase() === 'PREMIUM' ? 'PREMIUM' : 'GENERAL' });
    } else if (kind === 'news') {
      if (!String(b.title || '').trim()) return { ok: false, msg: 'Type a headline.' };
      append_('News', { Time: new Date(), Title: clean_(b.title, 150), Body: clean_(b.body, 3000) });
    } else if (kind === 'message') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.date))) return { ok: false, msg: 'Pick a date.' };
      append_('Messages', { Date: String(b.date), Type: String(b.type).toUpperCase() === 'GREETING' ? 'GREETING' : 'MORNING', Text: clean_(b.text, 600) });
    } else if (kind === 'banner') {
      if (!String(b.title || '').trim()) return { ok: false, msg: 'Type a banner title.' };
      const link = clean_(b.link, 400).trim();
      if (link && !/^(#[a-z]+|https:\/\/)/.test(link)) return { ok: false, msg: 'The link must start with https:// or be an app page like #mock.' };
      if (b.until && !/^\d{4}-\d{2}-\d{2}$/.test(String(b.until))) return { ok: false, msg: 'Pick an end date.' };
      ensureTab_('Banners');
      append_('Banners', { ID: newId_('BN'), Time: new Date(), Title: clean_(b.title, 80), Text: clean_(b.text, 200), Link: link, Until: String(b.until || ''), Color: ['or', 'nv', 'gr', 'pu', 'rd'].indexOf(String(b.color)) >= 0 ? String(b.color) : 'or' });
    } else if (kind === 'book') {
      if (!String(b.title || '').trim()) return { ok: false, msg: 'Type the book title.' };
      ensureCols_('Books');
      append_('Books', { BookID: newId_('B'), Title: clean_(b.title, 150), Price: Number(b.price) || 0, Description: clean_(b.desc, 600), Cover: clean_(b.cover, 400), FileURL: clean_(b.file, 400), Status: String(b.status).toUpperCase() === 'LIVE' ? 'LIVE' : 'SOON', Sample: clean_(b.sample, 400) });
    } else return { ok: false, msg: 'Unknown item.' };
    return { ok: true };
  },

  adminNewsList(b) {
    ensureTab_('AutoNews');
    const rows = tab_('AutoNews').rows.map(r => ({ key: String(r.Key), time: asDate_(r.Time) ? asDate_(r.Time).getTime() : 0, title: String(r.Title), source: String(r.Source), link: String(r.Link), hidden: !!String(r.Hidden) }));
    rows.sort((x, y) => y.time - x.time);
    return { ok: true, news: rows.slice(0, 40), checked: Number(PropertiesService.getScriptProperties().getProperty('news_checked') || 0), error: PropertiesService.getScriptProperties().getProperty('news_error') || '' };
  },

  adminNewsHide(b) {
    const t = tab_('AutoNews'), row = t.rows.find(r => String(r.Key) === String(b.key));
    if (!row) return { ok: false, msg: 'Story not found.' };
    setCell_(t, row, 'Hidden', b.hide ? 'YES' : '');
    return { ok: true };
  },

  adminNewsRefresh(b) { return refreshNews_(true); },

  adminBanners(b) { return { ok: true, banners: banners_(true) }; },

  adminNotesUpload(b) {
    const rows = Array.isArray(b.rows) ? b.rows : [];
    ensureCols_('Notes');
    const t = tab_('Notes'), byId = {}; t.rows.forEach(r => { byId[String(r.NID)] = r; });
    let added = 0, updated = 0, skipped = 0; const tooLong = [];
    rows.forEach(r => {
      const id = clean_(r.NID, 40).trim(), subj = String(r.Subject || '').trim(), body = String(r.Body || '');
      if (!id || SUBJECTS.indexOf(subj) < 0 || !String(r.Topic || '').trim() || !body.trim()) { skipped++; return; }
      if (body.length > 49000) { tooLong.push(id); skipped++; return; } // a Google Sheets cell holds at most 50,000 characters
      const vals = { NID: id, Subject: subj, Topic: clean_(r.Topic, 120), Title: clean_(r.Title || r.Topic, 150), Body: body, Updated: new Date() };
      if (r.Free !== undefined) vals.Free = /^(yes|true|1|free)$/i.test(String(r.Free).trim()) ? 'YES' : '';
      const ex = byId[id];
      if (ex) { TABS.Notes.forEach(h => { if (vals[h] !== undefined) setCell_(t, ex, h, vals[h]); }); updated++; }
      else { append_('Notes', vals); byId[id] = vals; added++; }
    });
    return { ok: true, added, updated, skipped, tooLong, msg: tooLong.length ? 'Too long for one Sheet cell (split them in two): ' + tooLong.join(', ') : '' };
  },

  adminTimetable(b) { return { ok: true, rows: timetable_() }; },

  adminTimetableAdd(b) {
    const day = DAYS_.indexOf(String(b.day)) >= 0 ? String(b.day) : '', slot = SLOTS.indexOf(String(b.slot)) >= 0 ? String(b.slot) : '', subj = SUBJECTS.indexOf(String(b.subject)) >= 0 ? String(b.subject) : '';
    if (!day || !slot || !subj) return { ok: false, msg: 'Pick the day, time and subject.' };
    ensureTab_('Timetable');
    const t = tab_('Timetable'), ex = t.rows.find(r => String(r.Day) === day && String(r.Slot) === slot);
    const vals = { Subject: subj, Tutor: clean_(b.tutor, 60), Topic: clean_(b.topic, 120) };
    if (ex) Object.keys(vals).forEach(k => setCell_(t, ex, k, vals[k]));
    else append_('Timetable', Object.assign({ ID: newId_('T'), Day: day, Slot: slot }, vals));
    return { ok: true };
  },

  adminTimetableSave(b) {
    const list = Array.isArray(b.rows) ? b.rows : [];
    const clean = [], seen = {};
    list.forEach(r => {
      const day = DAYS_.indexOf(String(r.day)) >= 0 ? String(r.day) : '', slot = SLOTS.indexOf(String(r.slot)) >= 0 ? String(r.slot) : '', subj = SUBJECTS.indexOf(String(r.subject)) >= 0 ? String(r.subject) : '';
      if (!day || !slot || !subj || seen[day + slot]) return;
      seen[day + slot] = 1;
      clean.push({ ID: newId_('T'), Day: day, Slot: slot, Subject: subj, Tutor: clean_(r.tutor, 60), Topic: clean_(r.topic, 120) });
    });
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      const sh = ensureTab_('Timetable');
      for (let i = sh.getLastRow(); i >= 2; i--) sh.deleteRow(i);
      clean.forEach(v => append_('Timetable', v));
    } finally { lock.releaseLock(); }
    return { ok: true, saved: clean.length };
  },

  adminTimetableRemove(b) {
    const t = tab_('Timetable'), row = t.rows.find(r => String(r.ID) === String(b.id));
    if (!row) return { ok: false, msg: 'Not found.' };
    t.sh.deleteRow(row._r);
    return { ok: true };
  },

  adminBookLinks(b) {
    ensureCols_('Books');
    const t = tab_('Books'), row = t.rows.find(r => String(r.BookID) === String(b.id));
    if (!row) return { ok: false, msg: 'Book not found.' };
    if (b.sample != null) setCell_(t, row, 'Sample', clean_(b.sample, 400).trim());
    if (b.file != null && String(b.file).trim()) setCell_(t, row, 'FileURL', clean_(b.file, 400).trim());
    if (b.status) setCell_(t, row, 'Status', String(b.status).toUpperCase() === 'LIVE' ? 'LIVE' : 'SOON');
    return { ok: true };
  },

  /** Book PDFs come up in pieces (base64, about 2.4 MB each). The pieces are kept as they are in the private Drive
      folder and the book's row lists them ("pc:" + ids), so even very big books never have to be joined in memory. */
  adminBookChunk(b) {
    const id = String(b.id || ''), kind = b.kind === 'sample' ? 'sample' : 'full', up = String(b.up || '').replace(/[^\w-]/g, '').slice(0, 40);
    const i = Number(b.i), n = Number(b.n), data = String(b.data || '');
    if (!up || !(n >= 1 && n <= 60) || !(i >= 0 && i < n) || !/^[A-Za-z0-9+/=]*$/.test(data) || data.length > 3000000 || (i < n - 1 && data.length % 4)) return { ok: false, msg: 'That upload piece was not valid. Try again.' };
    ensureCols_('Books');
    const t = tab_('Books'), row = t.rows.find(r => String(r.BookID) === id);
    if (!row) return { ok: false, msg: 'Book not found.' };
    const folder = bookFolder_();
    if (i === 0) {
      let head = '';
      try { head = Utilities.newBlob(Utilities.base64Decode(data.slice(0, 1368))).getDataAsString('ISO-8859-1'); } catch (e) { }
      if (head.indexOf('%PDF') < 0) return { ok: false, msg: 'That file is not a PDF.' };
    }
    folder.createFile(Utilities.newBlob(data, 'text/plain', 'psa_up_' + up + '_' + i));
    if (i < n - 1) return { ok: true, done: false };
    const ids = []; let size = 0;
    for (let k = 0; k < n; k++) {
      const it = folder.getFilesByName('psa_up_' + up + '_' + k);
      if (!it.hasNext()) return { ok: false, msg: 'A piece of the upload is missing. Please upload the file again.' };
      const f = it.next(); ids.push(f.getId()); size += f.getSize();
    }
    const col = kind === 'sample' ? 'SampleID' : 'FileID';
    const old = String(row[col] || '');
    setCell_(t, row, col, 'pc:' + ids.join(','));
    const pages = Math.round(Number(b.pages) || 0);
    if (kind === 'full' && pages > 0 && pages <= 5000) setCell_(t, row, 'Pages', pages);
    bookFileIds_(old).forEach(fid => { try { DriveApp.getFileById(fid).setTrashed(true); } catch (e) { } });
    return { ok: true, done: true, size: Math.round(size * 3 / 4), pages: kind === 'full' && pages > 0 ? pages : 0 };
  },

  /* ---------- videos uploaded into the app ----------
     The video goes straight into a Google Drive upload session in pieces (about 2.25 MB each), so videos of any
     size up to 1.5 GB never have to be held in memory. Students watch it inside the app with Google's player. */
  adminVideoStart(b) {
    const title = clean_(b.title, 150).trim(), size = Math.floor(Number(b.size) || 0), mime = /^video\/[\w.+-]+$/.test(String(b.mime || '')) ? String(b.mime) : 'video/mp4';
    if (title.length < 3) return { ok: false, msg: 'Type a title for the video.' };
    if (!(size > 0) || size > VIDEO_MAX_) return { ok: false, msg: 'That video is too big. The limit is 1.5 GB. Make it smaller first (e.g. export it at 720p).' };
    const name = clean_(title, 80).replace(/[\\/:*?"<>|]/g, ' ') + ' (' + today_() + ')';
    const res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true', {
      method: 'post', contentType: 'application/json; charset=UTF-8', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Upload-Content-Type': mime, 'X-Upload-Content-Length': String(size) },
      payload: JSON.stringify({ name, mimeType: mime, parents: [videoFolder_().getId()] })
    });
    const hd = res.getAllHeaders(), loc = hd.Location || hd.location;
    if (res.getResponseCode() !== 200 || !loc) return { ok: false, msg: 'Google Drive did not accept the upload (' + res.getResponseCode() + '). Try again in a minute.' };
    const up = 'U' + Date.now().toString(36) + randDigits_(4);
    CacheService.getScriptCache().put('vup_' + up, JSON.stringify({ loc, size, mime, title, aud: String(b.audience).toUpperCase() === 'PREMIUM' ? 'PREMIUM' : 'GENERAL', at: 0 }), 21600);
    return { ok: true, up, chunk: VIDEO_CHUNK_ };
  },
  adminVideoChunk(b) {
    const cache = CacheService.getScriptCache(), key = 'vup_' + String(b.up || '').replace(/[^\w]/g, '');
    const raw = cache.get(key); if (!raw) return { ok: false, msg: 'This upload has expired. Please start it again.' };
    const st = JSON.parse(raw), i = Math.floor(Number(b.i)), data = String(b.data || '');
    if (!(i >= 0) || !/^[A-Za-z0-9+/=]*$/.test(data) || data.length > 3200000) return { ok: false, msg: 'That upload piece was not valid.' };
    const start = i * VIDEO_CHUNK_;
    if (start < st.at) return { ok: true, done: false, at: st.at };            // already sent (the app retried)
    if (start > st.at) return { ok: false, msg: 'A piece of the upload is missing. Please start again.' };
    const bytes = Utilities.base64Decode(data), end = start + bytes.length - 1;
    if (!bytes.length || end >= st.size || (end < st.size - 1 && bytes.length !== VIDEO_CHUNK_)) return { ok: false, msg: 'That upload piece was the wrong size.' };
    const res = UrlFetchApp.fetch(st.loc, { method: 'put', contentType: st.mime, payload: bytes, muteHttpExceptions: true, headers: { 'Content-Range': 'bytes ' + start + '-' + end + '/' + st.size } });
    const code = res.getResponseCode();
    if (code === 308) { st.at = end + 1; cache.put(key, JSON.stringify(st), 21600); return { ok: true, done: false, at: st.at }; }
    if (code !== 200 && code !== 201) return { ok: false, msg: 'Google Drive stopped the upload (' + code + '). Tap upload again to retry.' };
    const fileId = JSON.parse(res.getContentText()).id;
    try { DriveApp.getFileById(fileId).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { }
    ensureCols_('Videos');
    append_('Videos', { Time: new Date(), Title: st.title, URL: 'https://drive.google.com/file/d/' + fileId + '/view', Audience: st.aud, FileID: fileId, Size: st.size });
    cache.remove(key);
    return { ok: true, done: true };
  },
  adminVideoList() {
    ensureCols_('Videos');
    let space = null; try { space = { used: DriveApp.getStorageUsed(), limit: DriveApp.getStorageLimit() }; } catch (e) { }
    return { ok: true, space, videos: tab_('Videos').rows.map(r => Object.assign(videoView_(r), { size: Number(r.Size) || 0 })).reverse() };
  },
  adminVideoRemove(b) {
    const t = tab_('Videos'), r = t.rows.find(x => vid_(x) === String(b.id));
    if (!r) return { ok: false, msg: 'Video not found.' };
    const f = String(r.FileID || '');
    if (f) { try { DriveApp.getFileById(f).setTrashed(true); } catch (e) { } }
    t.sh.deleteRow(r._r);
    return { ok: true };
  },

  adminStaffList(b, staff) {
    const all = rolesAll_();
    return { ok: true, me: staff.id, staff: tab_('Staff').rows.filter(r => String(r.StaffID)).map(r => ({ id: String(r.StaffID).toUpperCase(), name: String(r.Name), role: String(r.Role).toUpperCase(), roleName: roleInfo_(String(r.Role).toUpperCase(), all).name, subject: String(r.Subject || '') })), roles: Object.values(all).map(x => ({ key: x.key, name: x.name })) };
  },

  adminStaffAdd(b) {
    const name = clean_(b.name, 60).trim(), id = String(b.id || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
    const want = String(b.role || '').toUpperCase(), role = want !== 'OWNER' && rolesAll_()[want] ? want : 'TUTOR', subject = SUBJECTS.indexOf(String(b.subject)) >= 0 ? String(b.subject) : '';
    if (name.length < 2) return { ok: false, msg: 'Type the staff name.' };
    if (id.length < 3) return { ok: false, msg: 'Give a login ID of at least 3 letters, e.g. DUMSIE.' };
    if (role === 'TUTOR' && !subject) return { ok: false, msg: 'Pick the subject this tutor teaches.' };
    const t = tab_('Staff');
    if (t.rows.some(r => String(r.StaffID).toUpperCase() === id)) return { ok: false, msg: 'That login ID is already used. Pick another.' };
    const pin = randDigits_(6);
    append_('Staff', { StaffID: id, Name: name, Role: role, Subject: role === 'TUTOR' ? subject : '', PIN: pin });
    return { ok: true, id, pin };
  },

  adminStaffPin(b, staff) {
    const t = tab_('Staff'), r = t.rows.find(x => String(x.StaffID).toUpperCase() === String(b.id).toUpperCase());
    if (!r) return { ok: false, msg: 'Staff not found.' };
    if (String(r.Role).toUpperCase() === 'OWNER' && String(r.StaffID).toUpperCase() !== String(staff.id)) return { ok: false, msg: "Only the owner can change the owner's PIN." };
    const pin = randDigits_(6); setCell_(t, r, 'PIN', pin);
    return { ok: true, id: String(r.StaffID).toUpperCase(), pin };
  },

  adminStaffRemove(b, staff) {
    const id = String(b.id).toUpperCase(), t = tab_('Staff'), r = t.rows.find(x => String(x.StaffID).toUpperCase() === id);
    if (!r) return { ok: false, msg: 'Staff not found.' };
    if (id === staff.id) return { ok: false, msg: "You can't remove your own login." };
    if (String(r.Role).toUpperCase() === 'OWNER') return { ok: false, msg: "The owner's login can't be removed." };
    t.sh.deleteRow(r._r);
    return { ok: true };
  },

  adminRoles(b) {
    const all = rolesAll_(), used = {};
    tab_('Staff').rows.forEach(r => { const k = String(r.Role).toUpperCase(); used[k] = (used[k] || 0) + 1; });
    return { ok: true, perms: PERMS_, roles: Object.values(all).map(r => Object.assign({ used: used[r.key] || 0 }, r)) };
  },

  adminRoleSave(b) {
    const name = clean_(b.name, 40).trim();
    if (name.length < 2) return { ok: false, msg: 'Type a role name, e.g. Secretary.' };
    const perms = (Array.isArray(b.perms) ? b.perms : []).map(String).filter(x => PERMS_.some(p => p[0] === x));
    let key = String(b.key || '').toUpperCase();
    const all = rolesAll_();
    if (!key) {
      key = name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
      if (!key || key === 'OWNER' || key === 'TUTOR' || all[key]) key = key + '_' + randDigits_(3);
    } else if (key === 'OWNER' || key === 'TUTOR') return { ok: false, msg: 'Owner and Tutor roles cannot be changed.' };
    ensureCols_('Roles');
    const t = tab_('Roles'), row = t.rows.find(r => String(r.Role).toUpperCase() === key);
    if (row) { setCell_(t, row, 'Name', name); setCell_(t, row, 'Perms', perms.join(',')); }
    else append_('Roles', { Role: key, Name: name, Perms: perms.join(',') });
    return { ok: true, key };
  },

  adminRoleDelete(b) {
    const key = String(b.key || '').toUpperCase();
    if (ROLE_DEFAULTS_[key] || key === 'OWNER' || key === 'TUTOR') return { ok: false, msg: 'Built-in roles cannot be deleted. You can change what they do instead.' };
    if (tab_('Staff').rows.some(r => String(r.Role).toUpperCase() === key)) return { ok: false, msg: 'Some staff still have this role. Give them another role first.' };
    const sh = SpreadsheetApp.getActive().getSheetByName('Roles'); if (!sh) return { ok: false, msg: 'Role not found.' };
    const t = tab_('Roles'), row = t.rows.find(r => String(r.Role).toUpperCase() === key);
    if (!row) return { ok: false, msg: 'Role not found.' };
    t.sh.deleteRow(row._r);
    return { ok: true };
  },

  adminStaffRole(b) {
    const t = tab_('Staff'), r = t.rows.find(x => String(x.StaffID).toUpperCase() === String(b.id).toUpperCase());
    if (!r) return { ok: false, msg: 'Staff not found.' };
    if (String(r.Role).toUpperCase() === 'OWNER') return { ok: false, msg: "The owner's role can't be changed." };
    const want = String(b.role || '').toUpperCase();
    if (want !== 'TUTOR' && !rolesAll_()[want]) return { ok: false, msg: 'Pick a role.' };
    if (want === 'TUTOR' && SUBJECTS.indexOf(String(b.subject)) < 0) return { ok: false, msg: 'Pick the subject for this tutor.' };
    setCell_(t, r, 'Role', want); setCell_(t, r, 'Subject', want === 'TUTOR' ? String(b.subject) : '');
    return { ok: true };
  },

  adminPayments(b) {
    processPayments_();
    // Paystack payments confirm themselves; re-check a few recent unconfirmed ones in case the student closed the page early.
    try { tab_('Payments').rows.filter(r => String(r.Method) === 'PAYSTACK' && !String(r.Status) && asDate_(r.Time) && Date.now() - asDate_(r.Time).getTime() < 3 * 86400000).slice(-5).forEach(r => settlePaystack_(String(r.Ref))); } catch (err) { }
    const rows = tab_('Payments').rows.filter(r => !(String(r.Method) === 'PAYSTACK' && !String(r.Status)));
    const v = r => ({ r: r._r, t: asDate_(r.Time) ? asDate_(r.Time).getTime() : 0, name: String(r.Name), phone: String(r.Phone), item: String(r.Item), months: Number(r.Months) || 1, amount: Number(r.Amount), status: String(r.Status || '') });
    return { ok: true, pending: rows.filter(r => r.Approved !== true && !String(r.Status)).map(v), done: rows.filter(r => String(r.Status)).slice(-25).reverse().map(v) };
  },

  adminCashPay(b, staff) {
    const s = settings_(), item = String(b.item || '');
    if (item !== 'APP' && item !== 'CLASS') return { ok: false, msg: 'Pick App Access or Premium Class.' };
    const name = clean_(b.name, 80).trim(), phone = phoneKey_(b.phone);
    if (name.length < 3) return { ok: false, msg: "Type the student's full name." };
    if (phone.length !== 10) return { ok: false, msg: 'Type a correct phone number, e.g. 0803 123 4567.' };
    const months = item === 'APP' ? 1 : Math.min(3, Math.max(1, Math.floor(Number(b.months) || 1)));
    let subjects = '';
    if (ITEMS[item].cls) {
      const subs = String(b.subjects || '').split(',').map(x => x.trim()).filter(x => SUBJECTS.indexOf(x) >= 0);
      const ex = findMember_(tab_('Members'), phone);
      if (subs.length !== 4 || subs.indexOf('English') < 0) { if (!(ex && String(ex.Subjects) && !subs.length)) return { ok: false, msg: 'Pick English and 3 other subjects.' }; }
      else subjects = subs.join(', ');
    }
    if (item === 'APP_PREMIUM') {
      const pm = findMember_(tab_('Members'), phone);
      if (!pm || String(pm.Type).toUpperCase() !== 'PREMIUM') return { ok: false, msg: 'The Premium-student App rate is only for Premium Class students. Use App Access instead.' };
    }
    const amount = Math.round(Number(b.amount));
    if (!(amount > 0) || amount > 1000000) return { ok: false, msg: 'Type the amount they paid.' };
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      append_('Payments', { Time: new Date(), Name: name, Phone: phone, Item: item, Months: months, Amount: amount, Subjects: subjects, Approved: false, Status: '', Claim: 'CASH by ' + clean_(staff.name, 40) + (b.note ? ' · ' + clean_(b.note, 80) : '') });
      const pt = tab_('Payments'), row = pt.rows.filter(r => phoneKey_(r.Phone) === phone && /^CASH/.test(String(r.Claim)) && !String(r.Status)).pop();
      if (!row) return { ok: false, msg: 'Could not save. Try again.' };
      setCell_(pt, row, 'Approved', true);
      let st;
      try { st = applyPayment_(row, tab_('Members')); } catch (err) { st = 'ERROR: ' + err.message; }
      setCell_(pt, row, 'Status', st);
      if (/^ERROR/.test(st)) return { ok: false, msg: st };
      const m = findMember_(tab_('Members'), phone);
      return { ok: true, status: st, id: String(m.ID), name: String(m.Name), phone, type: String(m.Type), hasAccount: !!(String(m.Email || '') && String(m.PassHash || '')), email: String(m.Email || '') };
    } finally { lock.releaseLock(); }
  },

  /** Undo an approval that turned out to be fake: access is taken back and the money leaves the totals. */
  adminPayUndo(b, staff) {
    const pt = tab_('Payments'), r = pt.rows.find(x => x._r === Number(b.r));
    const t = r && asDate_(r.Time) ? asDate_(r.Time).getTime() : -1;
    if (!r || t !== Number(b.t)) return { ok: false, msg: 'That payment has changed. Refresh and try again.' };
    if (!/^DONE/.test(String(r.Status))) return { ok: false, msg: 'Only approved payments can be cancelled.' };
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      const item = String(r.Item), months = Math.max(1, Number(r.Months) || 1), mt = tab_('Members'), m = findMember_(mt, phoneKey_(r.Phone));
      if (m) {
        const today = today_(), yest = ymd_(new Date(Date.now() - 86400000));
        const info = ITEMS[item], back = v => { const y = asYmd_(v); if (!y) return ''; const z = addMonths_(y, -months); return z >= today ? (z === today ? yest : z) : z; };
        if (info && info.cls) setCell_(mt, m, 'ClassExpiry', back(m.ClassExpiry));
        if (info && info.app) setCell_(mt, m, 'AppExpiry', back(m.AppExpiry));
        if (oneOff_(item)) {
          const key = buyKey_(item), pu = tab_('Purchases');
          const row = pu.rows.filter(x => String(x.BookID) === key && (String(x.MemberID) === String(m.ID) || phoneKey_(x.Phone) === phoneKey_(r.Phone))).pop();
          if (row) pu.sh.deleteRow(row._r);
        }
      }
      setCell_(pt, r, 'Status', 'CANCELLED by ' + clean_(staff.name, 40) + ' · ' + ymd_(new Date()) + (b.why ? ' · ' + clean_(b.why, 80) : ''));
      return { ok: true, name: String(r.Name) };
    } finally { lock.releaseLock(); }
  },

  adminPayDecide(b, staff) {
    const pt = tab_('Payments'), r = pt.rows.find(x => x._r === Number(b.r));
    const t = r && asDate_(r.Time) ? asDate_(r.Time).getTime() : -1;
    if (!r || t !== Number(b.t)) return { ok: false, msg: 'That payment has changed. Refresh and try again.' };
    if (r.Approved === true || String(r.Status)) return { ok: false, msg: 'This payment was already handled.' };
    if (b.approve) {
      setCell_(pt, r, 'Approved', true);
      processPayments_();
      const after = tab_('Payments').rows.find(x => x._r === r._r);
      return { ok: true, status: String(after && after.Status || '') };
    }
    setCell_(pt, r, 'Status', 'REJECTED by ' + staff.name + ' · ' + clean_(b.why, 100));
    return { ok: true, status: 'REJECTED' };
  },

  adminPinRequests() {
    const sh = SpreadsheetApp.getActive().getSheetByName('PinRequests');
    const rows = sh ? tab_('PinRequests').rows.filter(r => !String(r.Status)) : [];
    return { ok: true, requests: rows.map(r => ({ r: r._r, t: asDate_(r.Time) ? asDate_(r.Time).getTime() : 0, id: String(r.MemberID), name: String(r.Name), typed: String(r.Typed), phone: String(r.Phone) })) };
  },
  adminPinDecide(b, staff) {
    ensureTab_('PinRequests');
    const t = tab_('PinRequests'), r = t.rows.find(x => x._r === Number(b.r));
    if (!r || (asDate_(r.Time) ? asDate_(r.Time).getTime() : -1) !== Number(b.t)) return { ok: false, msg: 'That request has changed. Refresh and try again.' };
    if (String(r.Status)) return { ok: false, msg: 'This request was already handled.' };
    if (!b.approve) { setCell_(t, r, 'Status', 'REJECTED by ' + staff.name); return { ok: true }; }
    const mt = tab_('Members'), m = mt.rows.find(x => String(x.ID) === String(r.MemberID));
    if (!m) { setCell_(t, r, 'Status', 'NO STUDENT'); return { ok: false, msg: 'That student is no longer in Members.' }; }
    const pin = randDigits_(4); setCell_(mt, m, 'PIN', pin);
    setCell_(t, r, 'Status', 'DONE by ' + staff.name + ' · ' + ymd_(new Date()));
    return { ok: true, id: String(m.ID), pin, name: String(m.Name), phone: phoneKey_(m.Phone) };
  },

  adminRevenue() { return { ok: true, rev: revenue_() }; },

  /** Pause, restore, end or change a student's access (Owner, or a role given the 'access' permission). */
  adminMemberAccess(b, staff) {
    const mt = tab_('Members'), m = mt.rows.find(r => String(r.ID) === String(b.id));
    if (!m) return { ok: false, msg: 'Student not found.' };
    const op = String(b.op || ''), which = String(b.which || '') === 'class' ? 'ClassExpiry' : 'AppExpiry', label = which === 'ClassExpiry' ? 'Premium Class' : 'App Access';
    let change = '';
    if (op === 'pause') { setCell_(mt, m, 'Active', 'NO'); change = 'Paused'; }
    else if (op === 'restore') { setCell_(mt, m, 'Active', 'YES'); change = 'Restored'; }
    else if (op === 'end') {
      if (!asYmd_(m[which])) return { ok: false, msg: 'They have no ' + label + ' to end.' };
      const was = asYmd_(m[which]); setCell_(mt, m, which, ymd_(new Date(Date.now() - 86400000))); change = label + ' ended (was till ' + was + ')';
    } else if (op === 'set') {
      const d = String(b.date || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return { ok: false, msg: 'Pick a date.' };
      if (which === 'ClassExpiry' && String(m.Type).toUpperCase() !== 'PREMIUM') return { ok: false, msg: 'This student is not in the Premium Class. Add them as Premium first (or use a cash payment for Premium Class).' };
      const was = asYmd_(m[which]) || 'none';
      setCell_(mt, m, which, d); change = label + ' set to ' + d + ' (was ' + was + ')';
    } else return { ok: false, msg: 'Unknown change.' };
    ensureTab_('AccessLog');
    append_('AccessLog', { Time: new Date(), MemberID: String(m.ID), Name: String(m.Name), Change: change, By: staff.name });
    const fresh = tab_('Members').rows.find(r => String(r.ID) === String(b.id));
    return { ok: true, change, member: Object.assign(memberView_(fresh), { pin: String(fresh.PIN), active: String(fresh.Active || 'YES') }) };
  },

  /** Many students at once from a CSV (Premium). Reg number optional: empty = the next number. A new PIN for each. */
  adminImportStudents(b) {
    const rows = Array.isArray(b.rows) ? b.rows.slice(0, 100) : [];
    if (!rows.length) return { ok: false, msg: 'No students in the file.' };
    const ymd = v => { const s = String(v || '').trim(); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : ''; };
    const lock = LockService.getScriptLock(); lock.waitLock(25000);
    try {
      textCols_('Members', ['ID', 'Phone', 'PIN', 'Subjects']);
      const mt = tab_('Members'), ids = {}, phones = {};
      mt.rows.forEach(r => { ids[String(r.ID).toUpperCase()] = 1; phones[phoneKey_(r.Phone)] = 1; });
      const good = [], bad = [];
      rows.forEach((r, i) => {
        const n = Number(r._n) || i + 1, name = clean_(r.Name, 80).trim(), phone = phoneKey_(r.Phone), subs = subjectsOf_(r.Subjects);
        const given = String(r.RegNumber || '').trim(), id = given ? regNo_(given) : '';
        const why = name.length < 3 ? 'no full name' : phone.length !== 10 ? 'phone number is not right' : phones[phone] ? 'phone already in the app' : given && !id ? 'reg number not in PSA format' : id && ids[id] ? id + ' already used' : subs.length !== 4 || subs.indexOf('English') < 0 ? 'needs English + 3 subjects' : (String(r.ClassEnds || '').trim() && !ymd(r.ClassEnds)) ? 'class end date must look like 2027-01-31' : (String(r.AppEnds || '').trim() && !ymd(r.AppEnds)) ? 'app end date must look like 2027-01-31' : '';
        if (why) { bad.push({ n, name, why }); return; }
        phones[phone] = 1; if (id) ids[id] = 1;
        good.push({ id, name, phone, subjects: subs.join(', '), ce: ymd(r.ClassEnds), ae: ymd(r.AppEnds) });
      });
      // numbers for rows left empty: after the highest number, including the ones in this file
      const year = (() => { let y = String(settings_().reg_year || '2027'); return y.length === 2 ? '20' + y : y; })();
      let max = 0; Object.keys(ids).forEach(k => { const m = k.match(/^PSA\/(?:UTME\/)?(\d+)\/(\d+)$/); if (m && (m[1] === year || '20' + m[1] === year)) max = Math.max(max, Number(m[2])); });
      const today = today_(), out = [];
      const vals = good.map(g => { const id = g.id || ('PSA/UTME/' + year + '/' + String(++max).padStart(4, '0')), pin = randDigits_(4); out.push({ id, name: g.name, phone: g.phone, pin }); const o = { ID: id, Type: 'PREMIUM', Name: g.name, Phone: g.phone, PIN: pin, Subjects: g.subjects, ClassExpiry: g.ce, AppExpiry: g.ae, Avatar: '', Badge: '', Active: 'YES', Joined: today }; return mt.head.map(h => o[h] === undefined ? '' : o[h]); });
      if (vals.length) { const start = nextRow_(mt.sh); room_(mt.sh, start + vals.length + 50); mt.sh.getRange(start, 1, vals.length, mt.head.length).setValues(vals); }
      return { ok: true, added: out, bad };
    } finally { lock.releaseLock(); }
  },

  /** Change a student's name, phone or subjects from the app. */
  adminMemberEdit(b, staff) {
    const mt = tab_('Members'), m = mt.rows.find(r => String(r.ID) === String(b.id));
    if (!m) return { ok: false, msg: 'Student not found.' };
    const name = clean_(b.name, 80).trim(), phone = phoneKey_(b.phone), subs = subjectsOf_(b.subjects);
    if (name.length < 3) return { ok: false, msg: 'Type the full name.' };
    if (phone.length !== 10) return { ok: false, msg: 'Type a correct phone number.' };
    if (phone !== phoneKey_(m.Phone) && mt.rows.some(r => r !== m && phoneKey_(r.Phone) === phone)) return { ok: false, msg: 'Another student already has this phone number.' };
    if (String(m.Type).toUpperCase() === 'APP' && phone !== phoneKey_(m.Phone)) return { ok: false, msg: 'App Access students log in with their phone number, so it cannot be changed here.' };
    if (String(m.Type).toUpperCase() === 'PREMIUM' && (subs.length !== 4 || subs.indexOf('English') < 0)) return { ok: false, msg: 'Pick English and 3 other subjects.' };
    const changes = [];
    if (name !== String(m.Name)) { changes.push('name'); setCell_(mt, m, 'Name', name); }
    if (phone !== phoneKey_(m.Phone)) { changes.push('phone'); setCell_(mt, m, 'Phone', phone); }
    if (String(m.Type).toUpperCase() === 'PREMIUM' && subs.join(', ') !== String(m.Subjects)) { changes.push('subjects'); setCell_(mt, m, 'Subjects', subs.join(', ')); }
    if (changes.length) { ensureTab_('AccessLog'); append_('AccessLog', { Time: new Date(), MemberID: String(m.ID), Name: name, Change: 'Details changed: ' + changes.join(', '), By: staff.name }); }
    const fresh = tab_('Members').rows.find(r => String(r.ID) === String(b.id));
    return { ok: true, changed: changes, member: Object.assign(memberView_(fresh), { pin: String(fresh.PIN), active: String(fresh.Active || 'YES') }) };
  },

  /** Owner only: removes every student and their records (and all mocks) after a backup. Content and settings stay. */
  adminStartFresh(b, staff) {
    if (String(b.confirm || '') !== 'DELETE') return { ok: false, msg: 'Type DELETE to confirm.' };
    let copy;
    try { copy = backupNow_(); } catch (err) { return { ok: false, msg: 'Stopped: the backup copy could not be made (' + err.message + '). Nothing was deleted.' }; }
    const ss = SpreadsheetApp.getActive(), wiped = {};
    ['Members', 'Payments', 'Attempts', 'Results', 'Attendance', 'Sessions', 'PracticeLog', 'PracticeTotals', 'Purchases', 'PinRequests', 'AccessLog', 'Reports', 'Mocks', 'MockQuestions'].forEach(n => {
      const sh = ss.getSheetByName(n); if (!sh) return;
      const last = sh.getLastRow(); if (last < 2) { wiped[n] = 0; return; }
      wiped[n] = sh.getRange(2, 1, last - 1, 1).getValues().filter(r => r[0] !== '' && r[0] !== null && r[0] !== false).length; // rows that had something, not empty tick boxes
      sh.getRange(2, 1, last - 1, Math.max(1, sh.getLastColumn())).clearContent();
    });
    try { const c = CacheService.getScriptCache(); c.removeAll(['topics', 'upkeep_ok']); } catch (e) { }
    return { ok: true, wiped, backupUrl: copy ? copy.getUrl() : '' };
  },

  /** Notes: list for admins, and the Free switch. */
  adminNotesAdmin() {
    const sh = SpreadsheetApp.getActive().getSheetByName('Notes');
    return { ok: true, notes: sh ? tab_('Notes').rows.filter(r => String(r.NID)).map(r => ({ id: String(r.NID), s: String(r.Subject), t: String(r.Topic), title: String(r.Title || r.Topic), free: isFree_(r) })) : [] };
  },
  adminNoteFree(b) {
    ensureCols_('Notes');
    const t = tab_('Notes'), r = t.rows.find(x => String(x.NID) === String(b.id));
    if (!r) return { ok: false, msg: 'Note not found.' };
    setCell_(t, r, 'Free', b.free ? 'YES' : '');
    return { ok: true, free: !!b.free };
  },

  /** Question bank: find, edit, hide. */
  adminQFind(b) {
    const q = String(b.q || '').trim().toLowerCase(), subj = String(b.subject || '');
    if (q.length < 2) return { ok: false, msg: 'Type at least 2 letters, or a question ID.' };
    const out = [];
    tab_('Questions').rows.some(r => {
      if (subj && String(r.Subject) !== subj) return false;
      if (String(r.QID).toLowerCase() === q || String(r.Question).toLowerCase().indexOf(q) >= 0) out.push(r);
      return out.length >= 30;
    });
    return { ok: true, questions: out.map(r => ({ id: String(r.QID), s: String(r.Subject), t: String(r.Topic), l: Number(r.Level) || 2, q: String(r.Question), o: [r.A, r.B, r.C, r.D].map(String), a: String(r.Answer).trim().toUpperCase(), e: String(r.Explanation || ''), off: String(r.Status).toUpperCase() === 'OFF', img: !!String(r.Image || '') })) };
  },
  adminQSave(b) {
    const t = tab_('Questions'), r = t.rows.find(x => String(x.QID) === String(b.id));
    if (!r) return { ok: false, msg: 'Question not found.' };
    if (b.off !== undefined && b.q === undefined) { setCell_(t, r, 'Status', b.off ? 'OFF' : ''); bankChanged_(); return { ok: true }; }
    const o = (b.o || []).map(x => clean_(x, 600).trim()), a = String(b.a || '').toUpperCase();
    if (!clean_(b.q, 3000).trim()) return { ok: false, msg: 'Type the question.' };
    if (o.length !== 4 || o.some(x => !x)) return { ok: false, msg: 'Fill all four options.' };
    if ('ABCD'.indexOf(a) < 0 || !a) return { ok: false, msg: 'Pick the answer (A to D).' };
    textCols_('Questions', ['Question', 'A', 'B', 'C', 'D', 'Answer', 'Explanation']);
    setCell_(t, r, 'Question', clean_(b.q, 3000)); ['A', 'B', 'C', 'D'].forEach((k, i) => setCell_(t, r, k, o[i])); setCell_(t, r, 'Answer', a); setCell_(t, r, 'Explanation', clean_(b.e, 2000));
    bankChanged_();
    return { ok: true };
  },

  /** Gives a student a temporary password (they can change it in Me). Only for students who have signed up. */
  adminMemberPin(b) {
    const mt = tab_('Members'), m = mt.rows.find(r => String(r.ID) === String(b.id));
    if (!m) return { ok: false, msg: 'Student not found.' };
    if (!String(m.PassHash || '') || !String(m.Email || '')) return { ok: false, msg: 'This student has not created an account yet. Ask them to tap "Create account" with the phone number they registered with.' };
    const temp = tempPassword_(); setPassword_(mt, m, emailKey_(m.Email), temp);
    return { ok: true, id: String(m.ID), temp, email: String(m.Email), name: String(m.Name), phone: String(m.Phone) };
  },

  adminBookList(b) {
    ensureCols_('Books');
    const t = tab_('Books'), sold = {};
    tab_('Purchases').rows.forEach(r => { sold[String(r.BookID)] = (sold[String(r.BookID)] || 0) + 1; });
    return { ok: true, cats: bookCats_(), catImgs: bookCatImgs_(), books: t.rows.map(r => Object.assign(bookView_(r), { hasFile: !!(String(r.FileURL || '') || String(r.FileID || '')), uploaded: !!String(r.FileID || ''), sampleUploaded: !!String(r.SampleID || ''), sampleLink: String(r.Sample || ''), sold: sold[String(r.BookID)] || 0 })) };
  },

  /** Add or edit a book's details. Prices are set separately, by the owner only (adminBookPrice). */
  /** Staff read every comment on a video (hidden ones too), hide/show them, and reply as PSA. */
  adminVideoComments(b) {
    ensureCols_('Comments');
    const id = String(b.id || '');
    const vids = tab_('Videos').rows.map(videoView_).reverse(), title = {}; vids.forEach(v => title[v.id] = v.title);
    return { ok: true, videos: vids.map(v => ({ id: v.id, title: v.title })), comments: tab_('Comments').rows.filter(r => !id || String(r.VideoID) === id).slice(-300).reverse().map(r => ({ id: String(r.CID), video: String(r.VideoID), title: title[String(r.VideoID)] || '', name: String(r.Name), staff: !!String(r.Staff), text: String(r.Text), hidden: String(r.Hidden).toUpperCase() === 'YES', time: asDate_(r.Time) ? asDate_(r.Time).getTime() : 0 })) };
  },
  adminCommentHide(b) {
    const t = tab_('Comments'), r = t.rows.find(x => String(x.CID) === String(b.cid));
    if (!r) return { ok: false, msg: 'Comment not found.' };
    setCell_(t, r, 'Hidden', b.hide ? 'YES' : ''); return { ok: true };
  },
  adminVideoComment(b, staff) {
    const id = String(b.id || ''), text = clean_(String(b.text || '').replace(/\s+/g, ' ').trim(), 500);
    if (text.length < 2) return { ok: false, msg: 'Type your reply.' };
    if (!tab_('Videos').rows.some(r => vid_(r) === id)) return { ok: false, msg: 'Video not found.' };
    ensureCols_('Comments');
    append_('Comments', { Time: new Date(), CID: 'C' + Date.now().toString(36) + randDigits_(3), VideoID: id, MemberID: 'STAFF-' + staff.id, Name: (staff.name || staff.id) + ' (PSA)', Text: text, Hidden: '', Staff: staff.id });
    return STAFF_API.adminVideoComments({ id });
  },
  /** Saves a book's table of contents (made from its PDF in the browser, or typed by staff). */
  adminBookContents(b) {
    ensureCols_('Books');
    const t = tab_('Books'), row = t.rows.find(r => String(r.BookID) === String(b.id));
    if (!row) return { ok: false, msg: 'Book not found.' };
    setCell_(t, row, 'Contents', cleanContents_(b.contents));
    return { ok: true, contents: contentsOf_(cleanContents_(b.contents)) };
  },

  adminBookSave(b) {
    ensureCols_('Books');
    const title = clean_(b.title, 150).trim();
    if (!title) return { ok: false, msg: 'Give the book a title.' };
    const st = String(b.status || 'SOON').toUpperCase(), status = ['LIVE', 'SOON', 'HIDDEN'].indexOf(st) >= 0 ? st : 'SOON';
    const no = String(b.no || '').replace(/[^\w.-]/g, '').slice(0, 6);
    const vals = { Title: title, Description: clean_(b.desc, 600), Cover: clean_(b.cover, 400), Series: clean_(b.series, 60).trim() || 'Perpetual Materials', Subject: clean_(b.subject, 40).trim(), BookNo: no, Status: status, Updated: new Date() };
    const t = tab_('Books');
    if (!b.id) {
      const id = newId_('B');
      append_('Books', Object.assign({ BookID: id, Price: 0 }, vals));
      return { ok: true, id, created: true };
    }
    const row = t.rows.find(r => String(r.BookID) === String(b.id));
    if (!row) return { ok: false, msg: 'Book not found.' };
    if (status === 'LIVE' && !String(row.FileID || '') && !String(row.FileURL || '')) return { ok: false, msg: 'Upload the full book PDF before putting it on sale.' };
    if (status === 'LIVE' && !(Number(row.Price) > 0)) return { ok: false, msg: 'Set a price before putting it on sale.' };
    Object.keys(vals).forEach(k => setCell_(t, row, k, vals[k]));
    return { ok: true, id: String(row.BookID) };
  },

  /** The shelves students see in Books (Physics, Chemistry … or any the owner adds, e.g. Metals and Compounds). */
  adminBookCats(b) {
    const list = (Array.isArray(b.cats) ? b.cats : String(b.cats || '').split(/\n|\|/)).map(x => clean_(x, 40).replace(/\|/g, ' ').trim()).filter(Boolean);
    const uniq = list.filter((x, i) => list.findIndex(y => y.toLowerCase() === x.toLowerCase()) === i).slice(0, 30);
    if (!uniq.length) return { ok: false, msg: 'Keep at least one category.' };
    const v = uniq.join('|'), t = tab_('Settings'), row = t.rows.find(r => String(r.Key) === 'book_cats');
    if (row) setCell_(t, row, 'Value', v); else append_('Settings', { Key: 'book_cats', Value: v });
    return { ok: true, cats: uniq };
  },

  /** Sets (or clears) the display picture of one Books category. */
  adminBookCatImg(b) {
    const cat = clean_(b.cat, 40).trim();
    if (!cat || bookCats_().map(x => x.toLowerCase()).indexOf(cat.toLowerCase()) < 0) return { ok: false, msg: 'Category not found.' };
    const imgs = bookCatImgs_();
    if (b.clear) delete imgs[cat];
    else {
      let url = '';
      if (b.img) url = saveImage_(b.img, 'shelf');
      else if (/^https:\/\/\S+$/.test(String(b.url || '').trim())) url = String(b.url).trim().slice(0, 400);
      if (!url) return { ok: false, msg: 'Pick a picture (JPG or PNG).' };
      imgs[cat] = url;
    }
    Object.keys(imgs).forEach(k => { if (bookCats_().indexOf(k) < 0) delete imgs[k]; });
    const v = JSON.stringify(imgs), t = tab_('Settings'), row = t.rows.find(r => String(r.Key) === 'book_cat_imgs');
    if (row) setCell_(t, row, 'Value', v); else append_('Settings', { Key: 'book_cat_imgs', Value: v });
    return { ok: true, imgs };
  },

  adminBookPrice(b) {
    ensureCols_('Books');
    const t = tab_('Books'), row = t.rows.find(r => String(r.BookID) === String(b.id));
    if (!row) return { ok: false, msg: 'Book not found.' };
    const p = Math.round(Number(String(b.price).replace(/[^\d.]/g, '')));
    if (!(p >= 0 && p <= 1000000)) return { ok: false, msg: 'Type a price between ₦0 and ₦1,000,000.' };
    setCell_(t, row, 'Price', p); setCell_(t, row, 'Updated', new Date());
    if (p === 0 && String(row.Status).toUpperCase() === 'LIVE') setCell_(t, row, 'Status', 'SOON');
    return { ok: true, price: p };
  },

  adminBannerEnd(b) {
    const t = tab_('Banners'), row = t.rows.find(r => String(r.ID) === String(b.id));
    if (!row) return { ok: false, msg: 'Banner not found.' };
    setCell_(t, row, 'Until', ymd_(new Date(Date.now() - 86400000)));
    return { ok: true };
  },

  adminUpkeep() { return { ok: true, upkeep: upkeepInfo_() }; },
  /** Runs the clean-up now (owner), instead of waiting for the daily one. */
  adminTidyNow() {
    const props = PropertiesService.getScriptProperties(), n = cleanPracticeLog_(), x = tidyOld_();
    props.setProperty('clean_at', String(Date.now())); props.setProperty('clean_moved', String(n)); props.setProperty('clean_tidy', JSON.stringify(x)); props.setProperty('clean_error', '');
    return { ok: true, upkeep: upkeepInfo_() };
  },
  /** Owner: times reading the question bank the old way (whole sheet) and the new way (saved copy), on the real account. */
  adminSpeedCheck() {
    const t0 = Date.now(); const rows = tab_('Questions').rows.length; const sheetMs = Date.now() - t0;
    bankAll_(); // makes sure the saved copy exists
    BANK_MEMO_ = null; const t1 = Date.now(); const one = bankPool_('Physics').length; const topicMs = Date.now() - t1;
    BANK_MEMO_ = null; const t2 = Date.now(); bankAll_(['English', 'Physics', 'Chemistry', 'Biology']); const cbtMs = Date.now() - t2;
    const v = bankVersion_(), cached = SUBJECTS.filter(sj => !!CacheService.getScriptCache().get('bk' + v + '_' + sj + '_n')).length;
    return { ok: true, rows, sheetMs, topicMs, cbtMs, cached, physics: one };
  },
  adminBackupNow() {
    try { backupNow_(); } catch (err) { return { ok: false, msg: 'Backup failed: ' + err.message }; }
    return { ok: true, upkeep: upkeepInfo_() };
  },

  adminSetting(b) {
    const allowed = ['utme_start', 'utme_end', 'jamb_mock', 'price_app', 'price_class', 'price_class_2', 'price_class_3', 'price_note', 'price_wings', 'reg_year', 'reg_start', 'reg_end', 'paystack_pk'];
    const k = String(b.key);
    if (allowed.indexOf(k) < 0) return { ok: false, msg: 'Unknown setting.' };
    if (k === 'reg_year' && !/^20[2-9]\d$/.test(String(b.value).trim())) return { ok: false, msg: 'Type a 4-digit year, e.g. 2028.' };
    if (/^price_/.test(k) && !(Number(b.value) > 0)) return { ok: false, msg: 'Type a price in naira, e.g. 3000.' };
    if (k === 'paystack_pk' && String(b.value).trim() && !/^pk_(test|live)_\w+$/.test(String(b.value).trim())) return { ok: false, msg: 'Paste your Paystack PUBLIC key. It starts with pk_live_ (or pk_test_ for testing). Never paste the secret key here.' };
    const t = tab_('Settings');
    const row = t.rows.find(r => String(r.Key) === k);
    const val = clean_(String(b.value).trim(), k === 'paystack_pk' ? 120 : 40);
    if (row) setCell_(t, row, 'Value', val); else append_('Settings', { Key: k, Value: val });
    return { ok: true };
  },

  adminReportDone(b) {
    const t = tab_('Reports');
    t.rows.filter(r => String(r.QID) === String(b.qid) && String(r.Status).toUpperCase() !== 'DONE').forEach(r => setCell_(t, r, 'Status', 'DONE'));
    return { ok: true };
  },

  /** Open reports grouped by question, most-reported first, with the question itself so staff can judge quickly. */
  adminReports() {
    ensureCols_('Reports');
    const open = tab_('Reports').rows.filter(r => String(r.QID) && String(r.Status).toUpperCase() !== 'DONE');
    const groups = {};
    open.forEach(r => {
      const id = String(r.QID), g = groups[id] || (groups[id] = { id, n: 0, reasons: {}, notes: [], last: 0, where: {} });
      const when = asDate_(r.Time) ? asDate_(r.Time).getTime() : 0, rs = String(r.Reason || '') || 'Not given';
      g.n++; g.reasons[rs] = (g.reasons[rs] || 0) + 1; g.last = Math.max(g.last, when); g.where[String(r.Where || 'practice')] = 1;
      g.notes.push({ note: String(r.Note || ''), by: String(r.MemberID), reason: rs, time: when });
    });
    const list = Object.values(groups).sort((a, b) => b.n - a.n || b.last - a.last).slice(0, 80);
    if (!list.length) return { ok: true, reports: [], total: 0 };
    const want = {}; list.forEach(g => want[g.id] = g);
    const names = {}; tab_('Members').rows.forEach(r => names[String(r.ID)] = shortName_(r.Name));
    const view = (r, src) => ({ src, s: String(r.Subject || ''), t: String(r.Topic || ''), q: String(r.Question || ''), o: [r.A, r.B, r.C, r.D].map(x => String(x == null ? '' : x)), a: String(r.Answer || '').trim().toUpperCase(), e: String(r.Explanation || ''), img: String(r.Image || ''), off: String(r.Status || '').toUpperCase() === 'OFF', p: String(r.Passage || '').slice(0, 600) });
    tab_('Questions').rows.forEach(r => { const g = want[String(r.QID)]; if (g && !g.qn) g.qn = view(r, 'bank'); });
    const mq = SpreadsheetApp.getActive().getSheetByName('MockQuestions') ? tab_('MockQuestions').rows : [];
    const mocks = {}; (SpreadsheetApp.getActive().getSheetByName('Mocks') ? tab_('Mocks').rows : []).forEach(r => mocks[String(r.MockID)] = String(r.Title || ''));
    mq.forEach(r => { const g = want[String(r.QID)]; if (g && !g.qn) { g.qn = view(r, 'mock'); g.qn.mock = mocks[String(r.MockID)] || 'a mock'; } });
    list.forEach(g => { g.notes = g.notes.sort((a, b) => b.time - a.time).slice(0, 6).map(x => Object.assign(x, { by: names[x.by] || 'A student' })); g.where = Object.keys(g.where); });
    return { ok: true, reports: list, total: open.length };
  },

  /** Hides a reported bank question from students and closes its reports. */
  adminReportHide(b) {
    const t = tab_('Questions'), r = t.rows.find(x => String(x.QID) === String(b.qid));
    if (!r) return { ok: false, msg: 'This question is not in the question bank (it may be in a mock). Fix it in the Mocks tab.' };
    setCell_(t, r, 'Status', 'OFF'); bankChanged_();
    const rt = tab_('Reports'); rt.rows.filter(x => String(x.QID) === String(b.qid) && String(x.Status).toUpperCase() !== 'DONE').forEach(x => setCell_(rt, x, 'Status', 'DONE'));
    return { ok: true };
  },

  adminMockResults(b) {
    const mk = tab_('Mocks').rows.find(r => String(r.MockID) === String(b.mockId));
    if (!mk) return { ok: false, msg: 'Mock not found.' };
    return { ok: true, title: String(mk.Title), rows: ranking_(String(mk.MockID)).map(r => ({ id: r.id, name: r.name, total: r.total })) };
  }
};

function sessionView_(r) { return { id: String(r.SessionID), date: asYmd_(r.Date), subject: String(r.Subject), slot: String(r.Slot), code: String(r.Code), startedAt: asDate_(r.StartedAt).getTime(), closesAt: asDate_(r.ClosesAt).getTime() }; }

function saveImage_(dataUrl, prefix) {
  const m = String(dataUrl).match(/^data:(image\/(png|jpeg|webp));base64,(.+)$/);
  if (!m) return '';
  const blob = Utilities.newBlob(Utilities.base64Decode(m[3]), m[1], prefix + '-' + Date.now() + '.' + (m[2] === 'jpeg' ? 'jpg' : m[2]));
  const folders = DriveApp.getFoldersByName('PSA app images');
  const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder('PSA app images');
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1200';
}


/* ============================== AUTOMATIC NEWS ============================== */
// Every 3 hours (when the app is opened) the sheet reads Google News for JAMB stories,
// keeps only big, trusted Nigerian news sources, and saves new headlines in the AutoNews tab.
// An admin can hide any story from Admin > Posts.

const NEWS_QUERIES = ['JAMB UTME', 'JAMB admission'];
const NEWS_SOURCES = ['punch', 'vanguard', 'premium times', 'guardian nigeria', 'channels', 'thecable', 'the cable', 'daily trust', 'tribune', 'thisday', 'leadership', 'businessday', 'the nation', 'arise', 'tvc', 'news agency of nigeria', 'sun nigeria', 'the sun'];
const NEWS_RELEVANT = /\b(JAMB|UTME|post-UTME|direct entry|CAPS|admission)\b/i;

function trustedSource_(src) { const s = String(src || '').toLowerCase(); return NEWS_SOURCES.some(k => s.indexOf(k) >= 0); }

function xmlText_(block, tag) {
  const m = block.match(new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>', 'i'));
  if (!m) return '';
  let t = m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1');
  t = t.replace(/&#x([0-9a-f]+);/gi, (x, h) => String.fromCharCode(parseInt(h, 16))).replace(/&#(\d+);/g, (x, d) => String.fromCharCode(Number(d)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  return t.trim();
}

function parseNewsRss_(xml) {
  const out = [], re = /<item>([\s\S]*?)<\/item>/gi; let m;
  while ((m = re.exec(xml))) {
    const it = m[1], source = xmlText_(it, 'source');
    let title = xmlText_(it, 'title');
    if (source && title.slice(-(source.length + 3)) === ' - ' + source) title = title.slice(0, -(source.length + 3));
    const d = new Date(xmlText_(it, 'pubDate'));
    out.push({ title: title.trim(), source, link: xmlText_(it, 'link'), time: isNaN(d.getTime()) ? new Date() : d });
  }
  return out;
}

function refreshNews_(force) {
  const cache = CacheService.getScriptCache();
  if (!force && cache.get('news_fresh')) return { ok: true, skipped: true };
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(force ? 15000 : 50)) return { ok: true, skipped: true };
  const props = PropertiesService.getScriptProperties();
  try {
    cache.put('news_fresh', '1', 3 * 3600);
    ensureTab_('AutoNews');
    const have = {}; tab_('AutoNews').rows.forEach(r => { have[String(r.Key)] = 1; });
    let added = 0, seen = 0; const errs = [];
    NEWS_QUERIES.forEach(q => {
      const url = 'https://news.google.com/rss/search?q=' + encodeURIComponent(q + ' when:14d') + '&hl=en-NG&gl=NG&ceid=NG:en';
      let res;
      try { res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true }); } catch (err) { errs.push(err.message); return; }
      if (res.getResponseCode() !== 200) { errs.push('news site answered ' + res.getResponseCode()); return; }
      parseNewsRss_(res.getContentText()).forEach(it => {
        seen++;
        if (!it.title || !trustedSource_(it.source) || !NEWS_RELEVANT.test(it.title)) return;
        if (Date.now() - it.time.getTime() > 21 * 86400000) return;
        const key = hash_(it.title.toLowerCase().replace(/\s+/g, ' ')).slice(0, 16);
        if (have[key]) return;
        have[key] = 1; added++;
        append_('AutoNews', { Key: key, Time: it.time, Title: clean_(it.title, 220), Source: clean_(it.source, 60), Link: clean_(it.link, 800), Hidden: '' });
      });
    });
    if (errs.length && !seen) cache.put('news_fresh', '1', 1800); // try again in 30 minutes
    props.setProperty('news_checked', String(Date.now()));
    props.setProperty('news_error', errs.length && !seen ? errs.join('; ').slice(0, 300) : '');
    return { ok: true, added, seen, error: errs.length && !seen ? errs.join('; ') : '' };
  } finally { lock.releaseLock(); }
}

function allNews_() {
  const psa = tab_('News').rows.map(r => ({ time: r.Time instanceof Date ? r.Time.getTime() : 0, title: String(r.Title), body: String(r.Body), source: 'PSA', link: '' }));
  const sh = SpreadsheetApp.getActive().getSheetByName('AutoNews');
  const auto = sh ? tab_('AutoNews').rows.filter(r => !String(r.Hidden)).map(r => ({ time: asDate_(r.Time) ? asDate_(r.Time).getTime() : 0, title: String(r.Title), body: '', source: String(r.Source), link: String(r.Link) }))
    .filter(n => Date.now() - n.time < 30 * 86400000) : [];
  return psa.concat(auto).sort((x, y) => y.time - x.time).slice(0, 30);
}

/** Recent automatic stories that may mean JAMB changed a date (shown to admins to check). */
function dateNews_() {
  const sh = SpreadsheetApp.getActive().getSheetByName('AutoNews');
  if (!sh) return [];
  const re = /\b(date|dates|timetable|schedule|registration|reschedul\w*|postpon\w*|extend\w*|extension|mock|deadline|commence\w*|begins?|starts?)\b/i;
  return tab_('AutoNews').rows.filter(r => !String(r.Hidden) && re.test(String(r.Title)) && asDate_(r.Time) && Date.now() - asDate_(r.Time).getTime() < 10 * 86400000)
    .map(r => ({ time: asDate_(r.Time).getTime(), title: String(r.Title), source: String(r.Source), link: String(r.Link) }))
    .sort((x, y) => y.time - x.time).slice(0, 8);
}

/* ============================== QUESTION OF THE DAY ============================== */
// One question a day from the bank, for everyone. Subjects take turns; short questions without pictures only.

function qod_() {
  const today = today_(), cache = CacheService.getScriptCache(), hit = cache.get('qod_' + today);
  if (hit) return JSON.parse(hit);
  const rows = bankAll_().filter(r => String(r.Status).toUpperCase() !== 'OFF' && !String(r.Image) && !String(r.Passage || '') && (Number(r.Level) || 2) <= 2 && String(r.Question).length <= 300);
  if (!rows.length) return null;
  const day = Math.floor(new Date(today + 'T12:00:00Z').getTime() / 86400000);
  let pool = rows.filter(r => String(r.Subject) === SUBJECTS[day % SUBJECTS.length]);
  if (!pool.length) pool = rows;
  const v = qView_(pool[(day * 7919 + 104729) % pool.length]);
  cache.put('qod_' + today, JSON.stringify(v), 6 * 3600);
  return v;
}
function safeQod_() { try { return qod_(); } catch (err) { return null; } }

/* ============================== WEEKLY PRACTICE LEADERBOARD ============================== */
// Weeks run Monday to Sunday (Lagos time). Students are ranked by correct answers in practice and CBT mocks.

function weekKey_(ymd) {
  const d = new Date(ymd + 'T12:00:00Z'), dow = (d.getUTCDay() + 6) % 7;
  return 'W' + ymd_(new Date(d.getTime() - dow * 86400000 - 3600000));
}
function shortName_(name) {
  const p = String(name || '').trim().split(/\s+/);
  return p.length > 1 ? p[0] + ' ' + p[p.length - 1].charAt(0).toUpperCase() + '.' : (p[0] || 'Student');
}
function weeklyBoard_(wk) {
  const cache = CacheService.getScriptCache(), hit = cache.get('wb_' + wk);
  if (hit) return JSON.parse(hit);
  const sh = SpreadsheetApp.getActive().getSheetByName('PracticeLog');
  const by = {};
  if (sh) tab_('PracticeLog').rows.forEach(r => {
    if (String(r.Week) !== wk) return;
    const id = String(r.MemberID), x = by[id] || (by[id] = { id, name: String(r.Name), c: 0, n: 0 });
    x.c += Number(r.Correct) || 0; x.n += Number(r.Answered) || 0;
  });
  const rows = Object.values(by).filter(x => x.n > 0).sort((a, b) => b.c - a.c || (b.c / b.n) - (a.c / a.n) || a.n - b.n);
  cache.put('wb_' + wk, JSON.stringify(rows), 300);
  return rows;
}


/* ============================== DASHBOARD BANNERS ============================== */
// Admin > Posts > Add a banner. A banner shows on every student's dashboard until its end date.
function banners_(all) {
  const sh = SpreadsheetApp.getActive().getSheetByName('Banners');
  if (!sh) return [];
  const today = today_();
  return tab_('Banners').rows.filter(r => { const u = asYmd_(r.Until) || String(r.Until || ''); return !u || u >= today; })
    .map(r => ({ id: String(r.ID), title: String(r.Title), text: String(r.Text), link: String(r.Link), until: asYmd_(r.Until) || String(r.Until || ''), color: String(r.Color || 'or') }))
    .reverse().slice(0, all ? 20 : 5);
}


/* ============================== LEARN: NOTES, TIMETABLE ============================== */
const DAYS_ = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** Adds any missing header cells (for tabs that gained a column in an update). */
function ensureCols_(name) {
  const sh = ensureTab_(name), have = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(String);
  TABS[name].forEach(h => { if (have.indexOf(h) < 0) { have.push(h); sh.getRange(1, have.length).setValue(h).setFontWeight('bold').setBackground('#f7580e').setFontColor('#ffffff'); } });
}
function canStudy_(m) { const v = memberView_(m); return !!(v.appActive || v.classActive); }
/** A note is free only when its Free column says YES (set it in the Notes tab or the CSV). */
function isFree_(r) { return /^(yes|true|1|free)$/i.test(String(r.Free || '').trim()); }
function freeNoteIds_(list) { return list.filter(n => n.f).map(n => n.id); }
function timetable_() {
  const sh = SpreadsheetApp.getActive().getSheetByName('Timetable');
  if (!sh) return [];
  return tab_('Timetable').rows.map(r => ({ id: String(r.ID), day: String(r.Day), slot: String(r.Slot), subject: String(r.Subject), tutor: String(r.Tutor), topic: String(r.Topic) }))
    .sort((a, b) => DAYS_.indexOf(a.day) - DAYS_.indexOf(b.day) || SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
}

/** Topic notes are bought one by one (Purchases rows with BookID 'NOTE:<NID>'). */
function ownedNotes_(m) {
  if (!m) return [];
  return tab_('Purchases').rows.filter(r => /^NOTE:/.test(String(r.BookID)) && (String(r.MemberID) === String(m.ID) || phoneKey_(r.Phone) === phoneKey_(m.Phone))).map(r => String(r.BookID).slice(5));
}
function noteRow_(id) {
  const sh = SpreadsheetApp.getActive().getSheetByName('Notes');
  return sh ? tab_('Notes').rows.find(r => String(r.NID) === String(id)) : null;
}

/** Private Drive folder for book PDFs: never shared, read only by this script. */
const BOOK_CATS_DEFAULT_ = ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'English'];
function bookCats_() {
  const v = String(settings_().book_cats || '').split('|').map(x => x.trim()).filter(Boolean);
  return v.length ? v : BOOK_CATS_DEFAULT_.slice();
}
function bookCatImgs_() {
  try { const v = JSON.parse(String(settings_().book_cat_imgs || '{}')); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; }
}
function bookView_(r) {
  return { id: String(r.BookID), title: String(r.Title), price: Number(r.Price) || 0, desc: String(r.Description || ''), cover: String(r.Cover || ''), status: String(r.Status || 'SOON').toUpperCase(),
    sample: !!(String(r.Sample || '') || String(r.SampleID || '')), series: String(r.Series || '') || 'PSA Books', subject: String(r.Subject || ''), no: String(r.BookNo || ''), pages: Number(r.Pages) || 0, contents: contentsOf_(r.Contents) };
}
function videoFolder_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('VIDEO_FOLDER');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { } }
  const f = DriveApp.createFolder('PSA videos (do not move)');
  props.setProperty('VIDEO_FOLDER', f.getId());
  return f;
}
function bookFolder_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('BOOK_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { } }
  const f = DriveApp.createFolder('PSA books (private, do not share)');
  props.setProperty('BOOK_FOLDER', f.getId());
  return f;
}
/** A book's stored file: either one PDF file id (older uploads) or "pc:" + the ids of its base64 pieces. */
function bookFileIds_(v) { v = String(v || ''); return !v ? [] : v.indexOf('pc:') === 0 ? v.slice(3).split(',').filter(String) : [v]; }
/** Sends a book PDF in base64 parts, so big books still load. Pieced books send one stored piece per request. */
function bookPdf_(bk, fileId, sample, part) {
  const ids = bookFileIds_(fileId);
  if (String(fileId).indexOf('pc:') === 0) {
    const p = Math.min(ids.length - 1, Math.max(0, Number(part) || 0));
    try { return { ok: true, pdf: true, title: String(bk.Title), sample: !!sample, parts: ids.length, part: p, data: DriveApp.getFileById(ids[p]).getBlob().getDataAsString() }; }
    catch (e) { return { ok: false, msg: 'This book file could not be opened. Please tell PSA.' }; }
  }
  const PART = 2700000;
  let b64;
  try { b64 = Utilities.base64Encode(DriveApp.getFileById(fileId).getBlob().getBytes()); }
  catch (e) { return { ok: false, msg: 'This book file could not be opened. Please tell PSA.' }; }
  const parts = Math.max(1, Math.ceil(b64.length / PART)), p = Math.min(parts - 1, Math.max(0, Number(part) || 0));
  return { ok: true, pdf: true, title: String(bk.Title), sample: !!sample, parts, part: p, data: b64.slice(p * PART, (p + 1) * PART) };
}

/** Admin "student view": everything unlocked, and nothing the admin does is saved as a student record. */
const PREVIEW_READ_ = ['wings', 'me', 'notesList', 'note', 'rapid', 'book', 'topics', 'questions', 'fullMock', 'weekBoard', 'result', 'mockResult', 'boards', 'challenge', 'challengeSubmit', 'videoComments'];
function previewApi_(a, b, staff) {
  if (staff.role !== 'OWNER' && staff.perms.indexOf('preview') < 0) return { ok: false, msg: 'Your staff role does not include student view.' };
  if (a === 'practiceLog' || a === 'report' || a === 'avatar') return { ok: true, preview: true };
  if (PREVIEW_READ_.indexOf(a) < 0) return { ok: false, msg: 'This is student view: check-ins and PSA mock attempts are not saved for admins.' };
  const m = { ID: 'PREVIEW-' + staff.id, Type: 'PREMIUM', Name: staff.name || 'Admin', Phone: '', Subjects: SUBJECTS.slice(0, 4).join(', '),
    ClassExpiry: '2099-12-31', AppExpiry: '2099-12-31', Active: 'YES', Avatar: '', Badge: '', Joined: today_(), _admin: true };
  return MEMBER_API[a](b, m, null);
}

/** Staff roles. OWNER: everything, always. TUTOR: classes and mock questions for one subject (fixed).
 *  Every other role (Manager, Students' Affairs and any the owner creates) is a list of permissions the owner can edit in Admin → Staff. */
const PERMS_ = [
  ['over', 'Overview'], ['pay', 'Approve payments'], ['students', 'See students and reset their PINs'], ['addstudent', 'Add students by hand (gives access without payment)'],
  ['class', 'Classes and attendance'], ['mocks', 'PSA mocks and results'], ['mockq', 'Mock questions (all subjects)'], ['bank', 'Question bank'],
  ['learn', 'Learn: notes, books, timetable'], ['posts', 'Posts, banners and news'], ['preview', 'Student view'],
  ['access', "Pause, end or change a student's access"]
];
const ROLE_DEFAULTS_ = {
  ADMIN: { name: 'Manager', perms: ['over', 'students', 'class', 'mocks', 'mockq', 'bank', 'learn', 'posts', 'preview'] },
  AFFAIRS: { name: "Students' Affairs", perms: ['over', 'pay', 'students', 'addstudent'] }
};
const ACTION_PERM_ = {
  adminOverview: 'over', adminPayments: 'pay', adminPayDecide: 'pay', adminCashPay: 'pay', adminPayUndo: 'pay', adminMembers: 'students', adminMemberPin: 'students', adminMemberAccess: 'access', adminImportStudents: 'addstudent', adminMemberEdit: 'students', adminNotesAdmin: 'learn', adminNoteFree: 'learn', adminQFind: 'bank', adminQSave: 'bank', adminPinRequests: 'students', adminPinDecide: 'students', adminAddMember: 'addstudent',
  startClass: 'class', sessionList: 'class', adminSaveMock: 'mocks', adminMockResults: 'mocks', mockQs: 'mockq', saveMockQ: 'mockq', deleteMockQ: 'mockq', uploadMockQs: 'mockq',
  adminUpload: 'bank', adminRetireBank: 'bank', adminReportDone: 'bank', adminReports: 'bank', adminReportHide: 'bank', adminNotesUpload: 'learn', adminBookChunk: 'learn', adminBookLinks: 'learn', adminBookList: 'learn', adminBookSave: 'learn', adminBookCats: 'learn', adminBookCatImg: 'learn',
  adminTimetable: 'learn', adminTimetableAdd: 'learn', adminTimetableSave: 'learn', adminTimetableRemove: 'learn', adminBookContents: 'learn',
  adminVideoComments: 'posts', adminCommentHide: 'posts', adminVideoComment: 'posts', adminVideoStart: 'posts', adminVideoChunk: 'posts', adminVideoList: 'posts', adminVideoRemove: 'posts',
  adminPost: 'posts', adminBanners: 'posts', adminBannerEnd: 'posts', adminNewsList: 'posts', adminNewsHide: 'posts', adminNewsRefresh: 'posts'
};
const VIDEO_MAX_ = 1.5 * 1024 * 1024 * 1024, VIDEO_CHUNK_ = 9 * 262144;
const REPORT_REASONS_ = ['Wrong answer', 'Typo or spelling', 'Picture or diagram unclear', 'Question unclear', 'Something else'];
const NEW_QID_ = /^(PHY|CHM|MTH|BIO|ENG)\d+-\d{4}$/; // IDs of the new PSA question bank
const OWNER_ONLY_ = ['adminRetireBank', 'adminBookPrice', 'adminSetting', 'adminStaffList', 'adminStaffAdd', 'adminStaffPin', 'adminStaffRemove', 'adminStaffRole', 'adminRoles', 'adminRoleSave', 'adminRoleDelete', 'adminUpkeep', 'adminBackupNow', 'adminTidyNow', 'adminSpeedCheck', 'adminRevenue', 'adminStartFresh'];
function rolesAll_() {
  const out = {};
  Object.keys(ROLE_DEFAULTS_).forEach(k => { out[k] = { key: k, name: ROLE_DEFAULTS_[k].name, perms: ROLE_DEFAULTS_[k].perms.slice(), builtIn: true }; });
  const sh = SpreadsheetApp.getActive().getSheetByName('Roles');
  if (sh) tab_('Roles').rows.forEach(r => {
    const k = String(r.Role || '').toUpperCase(); if (!k || k === 'OWNER' || k === 'TUTOR') return;
    out[k] = { key: k, name: String(r.Name || k), perms: String(r.Perms || '').split(',').map(x => x.trim()).filter(x => PERMS_.some(p => p[0] === x)), builtIn: !!ROLE_DEFAULTS_[k] };
  });
  return out;
}
function roleInfo_(role, all) {
  if (role === 'OWNER') return { name: 'Owner', perms: PERMS_.map(p => p[0]) };
  if (role === 'TUTOR') return { name: 'Tutor', perms: ['class', 'mockq'] };
  const r = (all || rolesAll_())[role];
  return r ? { name: r.name, perms: r.perms } : { name: role, perms: [] };
}
function canDo_(staff, a) {
  if (staff.role === 'OWNER') return true;
  if (a === 'staffHome') return true;
  if (OWNER_ONLY_.indexOf(a) >= 0) return false;
  if (staff.role === 'TUTOR') return !/^admin/.test(a);
  const need = ACTION_PERM_[a];
  return !!need && staff.perms.indexOf(need) >= 0;
}
function staffView_(st, all) {
  const role = String(st.Role).toUpperCase(), info = roleInfo_(role, all);
  return { id: String(st.StaffID).toUpperCase(), name: String(st.Name), role, roleName: info.name, perms: info.perms, subject: String(st.Subject || ''), admin: role !== 'TUTOR' };
}
/** The first time this version runs, the CEO login becomes the Owner. */
function ownerFix_() {
  const t = tab_('Staff');
  if (t.rows.some(r => String(r.Role).toUpperCase() === 'OWNER')) return;
  const ceo = t.rows.find(r => String(r.StaffID).toUpperCase() === 'CEO');
  if (ceo) setCell_(t, ceo, 'Role', 'OWNER');
}

/* ============================== UPKEEP: PRACTICE CLEAN-UP AND WEEKLY BACKUP ============================== */
// Runs by itself, at most one job per request: the practice clean-up once a day, a backup copy once a week.
const KEEP_WEEKS_ = 8, KEEP_BACKUPS_ = 14, WAR_KEEP_DAYS_ = 7; // backups: one a day, newest 14 kept
function upkeep_() {
  try {
    const cache = CacheService.getScriptCache();
    if (cache.get('upkeep_ok') || cache.get('upkeep_run')) return;
    const props = PropertiesService.getScriptProperties(), day = today_(), now = Date.now();
    const needClean = props.getProperty('clean_day') !== day;
    const needBackup = now - Number(props.getProperty('backup_at') || 0) > 22 * 3600000 && now - Number(props.getProperty('backup_try') || 0) > 3 * 3600000;
    if (!needClean && !needBackup) { cache.put('upkeep_ok', '1', 3600); return; }
    cache.put('upkeep_run', '1', 300);
    try {
      if (needClean) {
        props.setProperty('clean_day', day);
        try { const n = cleanPracticeLog_(), x = tidyOld_(); props.setProperty('clean_at', String(now)); props.setProperty('clean_moved', String(n)); props.setProperty('clean_tidy', JSON.stringify(x)); props.setProperty('clean_error', ''); }
        catch (err) { props.setProperty('clean_error', String(err.message).slice(0, 200)); }
      } else {
        props.setProperty('backup_try', String(now));
        try { backupNow_(); } catch (err) { props.setProperty('backup_error', String(err.message).slice(0, 200)); }
      }
    } finally { cache.remove('upkeep_run'); }
  } catch (err) { }
}
/** Moves practice rows older than KEEP_WEEKS_ weeks into PracticeTotals (one line per student). Returns how many rows moved. */
function cleanPracticeLog_() {
  const ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName('PracticeLog');
  if (!sh || sh.getLastRow() < 2) return 0;
  const n = sh.getLastRow(), w = sh.getLastColumn(), vals = sh.getRange(1, 1, n, w).getValues(), head = vals[0].map(String);
  const iW = head.indexOf('Week'), iM = head.indexOf('MemberID'), iN = head.indexOf('Name'), iA = head.indexOf('Answered'), iC = head.indexOf('Correct');
  if (iW < 0 || iM < 0) return 0;
  const cut = weekKey_(ymd_(new Date(Date.now() - KEEP_WEEKS_ * 7 * 86400000)));
  const keep = [], old = {};
  let moved = 0;
  for (let i = 1; i < n; i++) {
    const r = vals[i];
    if (r.every(v => v === '' || v === null)) continue;
    const wk = String(r[iW]);
    if (/^W\d{4}-\d\d-\d\d$/.test(wk) && wk < cut) {
      const id = String(r[iM]), o = old[id] || (old[id] = { name: '', a: 0, c: 0 });
      o.name = String(r[iN] || o.name); o.a += Number(r[iA]) || 0; o.c += Number(r[iC]) || 0; moved++;
    } else keep.push(r);
  }
  if (!moved) return 0;
  ensureTab_('PracticeTotals');
  const t = tab_('PracticeTotals'), stamp = new Date();
  Object.keys(old).forEach(id => {
    const o = old[id], row = t.rows.find(r => String(r.MemberID) === id);
    if (row) {
      setCell_(t, row, 'Answered', (Number(row.Answered) || 0) + o.a);
      setCell_(t, row, 'Correct', (Number(row.Correct) || 0) + o.c);
      setCell_(t, row, 'Name', o.name || String(row.Name));
      setCell_(t, row, 'Updated', stamp);
    } else append_('PracticeTotals', { MemberID: id, Name: o.name, Answered: o.a, Correct: o.c, Updated: stamp });
  });
  sh.getRange(2, 1, n - 1, w).clearContent();
  if (keep.length) sh.getRange(2, 1, keep.length, w).setValues(keep);
  const spare = sh.getMaxRows() - (keep.length + 1) - 500;
  if (spare > 0) sh.deleteRows(keep.length + 502, spare);
  return moved;
}
/** Rewrites a tab keeping only the rows keep(row) says yes to, then trims spare empty rows. Returns how many rows were removed. */
function pruneTab_(name, keep) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return 0;
  const n = sh.getLastRow(), w = sh.getLastColumn(), vals = sh.getRange(1, 1, n, w).getValues(), head = vals[0].map(String);
  const rows = vals.slice(1).filter(r => !r.every(v => v === '' || v === null));
  const kept = rows.filter(r => { const o = {}; head.forEach((h, i) => o[h] = r[i]); return keep(o); });
  const gone = rows.length - kept.length;
  if (!gone) return 0;
  sh.getRange(2, 1, n - 1, w).clearContent();
  if (kept.length) sh.getRange(2, 1, kept.length, w).setValues(kept);
  const spare = sh.getMaxRows() - (kept.length + 1) - 300;
  if (spare > 0) sh.deleteRows(kept.length + 302, spare);
  return gone;
}
/** Keeps the sheet light: War Rooms closed over a week ago (and their players), and weekly-challenge rows older than KEEP_WEEKS_ weeks, are removed. The nightly backups keep the history. */
function tidyOld_() {
  const cut = Date.now() - WAR_KEEP_DAYS_ * 86400000, gone = {};
  const old = {}; tab_('WarRooms').rows.forEach(r => { const c = asDate_(r.Closes); if (c && c.getTime() < cut) old[String(r.RoomID)] = 1; });
  gone.warRooms = Object.keys(old).length ? pruneTab_('WarRooms', r => !old[String(r.RoomID)]) : 0;
  gone.warPlayers = Object.keys(old).length ? pruneTab_('WarPlayers', r => !old[String(r.RoomID)]) : 0;
  const wk = weekKey_(ymd_(new Date(Date.now() - KEEP_WEEKS_ * 7 * 86400000)));
  gone.challenge = pruneTab_('Challenge', r => !(/^W\d{4}-\d\d-\d\d$/.test(String(r.Week)) && String(r.Week) < wk));
  return gone;
}
/** How big each busy tab is (rows), shown in Admin so you can see the app stays light. */
function sheetSizes_() {
  const out = {}; try { SpreadsheetApp.getActive().getSheets().forEach(sh => { out[sh.getName()] = Math.max(0, sh.getLastRow() - 1); }); } catch (e) { } return out;
}
/** Copies the whole PSA sheet into the "PSA Backups" Drive folder and keeps the newest KEEP_BACKUPS_ copies. */
function backupNow_() {
  const props = PropertiesService.getScriptProperties(), ss = SpreadsheetApp.getActive();
  let folder = null;
  const fid = props.getProperty('BACKUP_FOLDER');
  if (fid) { try { folder = DriveApp.getFolderById(fid); if (folder.isTrashed()) folder = null; } catch (err) { folder = null; } }
  if (!folder) { folder = DriveApp.createFolder('PSA Backups'); props.setProperty('BACKUP_FOLDER', folder.getId()); }
  const name = 'PSA APP backup ' + Utilities.formatDate(new Date(), 'Africa/Lagos', 'yyyy-MM-dd HH:mm');
  const copy = DriveApp.getFileById(ss.getId()).makeCopy(name, folder);
  const files = [], it = folder.getFiles();
  while (it.hasNext()) { const f = it.next(); if (/^PSA APP backup /.test(f.getName())) files.push(f); }
  files.sort((a, b) => b.getDateCreated().getTime() - a.getDateCreated().getTime());
  files.slice(KEEP_BACKUPS_).forEach(f => { try { f.setTrashed(true); } catch (err) { } });
  props.setProperty('backup_at', String(Date.now()));
  props.setProperty('backup_url', copy.getUrl());
  props.setProperty('backup_folder_url', folder.getUrl());
  props.setProperty('backup_error', '');
  return copy;
}
function upkeepInfo_() {
  const p = PropertiesService.getScriptProperties();
  return { backupAt: Number(p.getProperty('backup_at') || 0), backupUrl: p.getProperty('backup_url') || '', folderUrl: p.getProperty('backup_folder_url') || '', backupError: p.getProperty('backup_error') || '',
    cleanAt: Number(p.getProperty('clean_at') || 0), cleanMoved: Number(p.getProperty('clean_moved') || 0), cleanTidy: (() => { try { return JSON.parse(p.getProperty('clean_tidy') || '{}'); } catch (e) { return {}; } })(), cleanError: p.getProperty('clean_error') || '', keepWeeks: KEEP_WEEKS_, keepBackups: KEEP_BACKUPS_, warKeepDays: WAR_KEEP_DAYS_, sizes: sheetSizes_() };
}

/* ============================== MONEY SUMMARY (owner only) ============================== */
function revenue_() {
  const today = today_(), mStart = today.slice(0, 8) + '01';
  const d = new Date(today + 'T12:00:00Z'), wStart = ymd_(new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400000 - 3600000));
  const lastM = addMonths_(mStart, -1), months = [];
  for (let i = 5; i >= 0; i--) months.push(addMonths_(mStart, -i).slice(0, 7));
  const out = { week: 0, month: 0, lastMonth: 0, all: 0, weekN: 0, monthN: 0, byItem: {}, months: months.map(m => ({ m, total: 0 })), pending: 0, pendingSum: 0 };
  const kind = it => it === 'WINGS' ? 'Wounds to Wings' : /^BOOK:/.test(it) ? 'Books' : /^NOTE:/.test(it) ? 'Notes' : ({ APP: 'App Access', APP_PREMIUM: 'App Access', CLASS: 'Premium Class', CLASS_APP: 'Premium + App' }[it] || 'Other');
  tab_('Payments').rows.forEach(r => {
    const amt = Number(r.Amount) || 0, st = String(r.Status || ''), dt = asDate_(r.Time);
    if (!st && r.Approved !== true) { if (String(r.Method) !== 'PAYSTACK') { out.pending++; out.pendingSum += amt; } return; }
    if (!/^DONE/.test(st) || !dt) return;
    const y = ymd_(dt);
    out.all += amt;
    if (y >= wStart) { out.week += amt; out.weekN++; }
    if (y >= mStart) { out.month += amt; out.monthN++; const k = kind(String(r.Item)); out.byItem[k] = (out.byItem[k] || 0) + amt; }
    else if (y >= lastM) out.lastMonth += amt;
    const b = out.months.find(x => x.m === y.slice(0, 7)); if (b) b.total += amt;
  });
  // daily figures for the last 14 days, money by payment method this month, and today
  const days = []; for (let i = 13; i >= 0; i--) days.push({ d: ymd_(new Date(Date.now() - i * 86400000)), signups: 0, revenue: 0, payments: 0 });
  const dayOf = y => days.find(x => x.d === y);
  out.today = 0; out.todayN = 0; out.byMethod = { Paystack: 0, 'Bank transfer': 0, Cash: 0 };
  tab_('Payments').rows.forEach(r => {
    const st = String(r.Status || ''), dt = asDate_(r.Time); if (!/^DONE/.test(st) || !dt) return;
    const y = ymd_(dt), amt = Number(r.Amount) || 0, dd = dayOf(y);
    if (dd) { dd.revenue += amt; dd.payments++; }
    if (y === today) { out.today += amt; out.todayN++; }
    if (y >= mStart) { const m = String(r.Method || '').toUpperCase(), k = m === 'PAYSTACK' ? 'Paystack' : /^CASH/.test(String(r.Claim || '')) ? 'Cash' : 'Bank transfer'; out.byMethod[k] += amt; }
  });
  const su = { today: 0, week: 0, month: 0, accounts: 0, free: 0, paying: 0, paidThisMonth: 0 };
  const payers = {}; tab_('Payments').rows.forEach(r => { if (/^DONE/.test(String(r.Status || ''))) { const dt = asDate_(r.Time); const k = phoneKey_(r.Phone); payers[k] = payers[k] || { first: dt ? ymd_(dt) : '' }; if (dt && ymd_(dt) < payers[k].first) payers[k].first = ymd_(dt); } });
  tab_('Members').rows.forEach(r => {
    const v = memberView_(r), j = asYmd_(r.Joined);
    if (String(r.PassHash || '')) su.accounts++;
    if (j) { if (j === today) su.today++; if (j >= wStart) su.week++; if (j >= mStart) su.month++; const dd = dayOf(j); if (dd) dd.signups++; }
    if (v.classActive || v.appActive) su.paying++; else su.free++;
    const p = payers[phoneKey_(r.Phone)]; if (p && p.first >= mStart && j && j >= mStart) su.paidThisMonth++;
  });
  su.convert = su.month ? Math.round(su.paidThisMonth / su.month * 100) : null;
  Object.assign(out, { days, signups: su });
  const soon = ymd_(new Date(Date.now() + 7 * 86400000)), ago = ymd_(new Date(Date.now() - 14 * 86400000));
  let newM = 0, cls = 0, app = 0; const due = [], lapsed = [];
  tab_('Members').rows.forEach(r => {
    const v = memberView_(r);
    if (v.joined && v.joined >= mStart) newM++;
    if (v.classActive) cls++; if (v.appActive) app++;
    [['Premium Class', v.type === 'PREMIUM' ? v.classExpiry : ''], ['App Access', v.appExpiry]].forEach(([what, ex]) => {
      if (!ex) return;
      if (ex >= today && ex <= soon) due.push({ name: v.name, phone: v.phone, what, date: ex });
      else if (ex < today && ex >= ago) lapsed.push({ name: v.name, phone: v.phone, what, date: ex });
    });
  });
  due.sort((a, b) => a.date < b.date ? -1 : 1); lapsed.sort((a, b) => a.date > b.date ? -1 : 1);
  Object.assign(out, { newMembers: newM, activeClass: cls, activeApp: app, due: due.slice(0, 40), dueN: due.length, lapsed: lapsed.slice(0, 40), lapsedN: lapsed.length, weekStart: wStart, monthStart: mStart });
  return out;
}

/* ============================== PHONE NOTIFICATIONS (Update 4.0) ============================== */
// Sent through OneSignal (free for web push). The App ID sits in Settings; the secret key sits in Script Properties as ONESIGNAL_KEY.
// Each student is known to OneSignal only by a code made from their ID (never their name or phone).
// A timer (psaTick, every 5 minutes, set up from the loader) sends the automatic ones.
TABS.PushLog = ['Time', 'Kind', 'Audience', 'Count', 'Title', 'Body', 'Status', 'By'];
TABS.PushSubs = ['MemberID', 'Time', 'On', 'Device'];
const SITE_URL_ = 'https://perpetualsuccessacademy.github.io/';
const PUSH_KINDS_ = [
  ['push_class', 'Class reminders', 'Premium Class only: 30 minutes before each class, when it starts, and a nudge to anyone who has not checked in a few minutes after the tutor opens check-in'],
  ['push_expiry', 'Plan ending', '3 days and 1 day before a Premium Class or App Access plan ends (9 am)'],
  ['push_mock', 'PSA Mock', '1 hour before a mock opens, when it opens, and when results are out'],
  ['push_challenge', 'Weekly Challenge', 'Mondays at 4 pm'],
  ['push_content', 'New lessons', 'New notes, videos and books, once a day at 5 pm'],
  ['push_qod', 'Question of the day', 'Every morning at 7:30'],
  ['push_countdown', 'UTME countdown', 'Sundays at 6 pm: days left to UTME']
];
PUSH_KINDS_.forEach(k => DEFAULT_SETTINGS.push([k[0], 'on']));
DEFAULT_SETTINGS.push(['push_app_id', '']);
let PUSH_SALT_ = null;
function pushId_(id) {
  if (!PUSH_SALT_) {
    const p = PropertiesService.getScriptProperties();
    PUSH_SALT_ = p.getProperty('PUSH_SALT');
    if (!PUSH_SALT_) { PUSH_SALT_ = Utilities.getUuid(); p.setProperty('PUSH_SALT', PUSH_SALT_); }
  }
  return 'p' + Utilities.computeHmacSha256Signature(String(id), PUSH_SALT_).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('').slice(0, 30);
}
function pushKey_() { return PropertiesService.getScriptProperties().getProperty('ONESIGNAL_KEY') || ''; }
function pushAppId_() { const a = String(settings_().push_app_id || '').trim(); return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(a) ? a : ''; }
function pushReady_() { return !!(pushKey_() && pushAppId_()); }
function pushOn_(kind) { return String(settings_()[kind] || 'on').toLowerCase() !== 'off'; }

/** Sends one notification to a list of member IDs (or ready-made push codes with raw:true). Returns how many it was sent to. */
function pushSend_(ids, title, body, opt) {
  opt = opt || {};
  const key = pushKey_(), app = pushAppId_();
  if (!key || !app) return { ok: false, msg: 'Phone notifications are not set up yet. See the steps in Admin → Posts → Phone notifications.' };
  const codes = ids.map(String).filter((x, i, a) => x && a.indexOf(x) === i).map(x => opt.raw ? x : pushId_(x));
  let status = 'Sent', okAll = true;
  if (codes.length) {
    for (let i = 0; i < codes.length; i += 20000) {
      const payload = { app_id: app, target_channel: 'push', include_aliases: { external_id: codes.slice(i, i + 20000) }, headings: { en: clean_(title, 80) }, contents: { en: clean_(body, 240) }, url: SITE_URL_ + (opt.hash || '#dash'), ttl: opt.ttl || 6 * 3600 };
      let res, code = 0, txt = '';
      try {
        res = UrlFetchApp.fetch('https://api.onesignal.com/notifications?c=push', { method: 'post', contentType: 'application/json', headers: { Authorization: 'Key ' + key }, payload: JSON.stringify(payload), muteHttpExceptions: true });
        code = res.getResponseCode(); txt = res.getContentText();
      } catch (err) { code = 0; txt = String(err.message); }
      let j = {}; try { j = JSON.parse(txt); } catch (e) { }
      if (code >= 200 && code < 300 && j.id) continue;
      const why = JSON.stringify(j.errors || txt || code).slice(0, 160);
      if (code >= 200 && code < 300 && /not subscribed|no.*subscri|invalid_aliases/i.test(why)) { status = 'No phones turned on yet'; continue; }
      okAll = false; status = 'Failed: ' + why;
    }
  } else status = 'Nobody to send to';
  try { ensureTab_('PushLog'); append_('PushLog', { Time: new Date(), Kind: opt.kind || 'manual', Audience: opt.aud || '', Count: codes.length, Title: clean_(title, 80), Body: clean_(body, 240), Status: status, By: opt.by || 'auto' }); } catch (e) { }
  return okAll ? { ok: true, sent: codes.length, status } : { ok: false, sent: 0, msg: 'OneSignal refused it: ' + status.replace(/^Failed: /, '') };
}

function pushMembers_(test) { return tab_('Members').rows.filter(r => !blocked_(r) && String(r.ID)).filter(r => test(memberView_(r), r)).map(r => String(r.ID)); }
function pushAudience_(aud) {
  aud = String(aud || 'ALL').toUpperCase();
  if (aud === 'CLASS') return pushMembers_(me => me.classActive);
  if (aud === 'APP') return pushMembers_(me => me.appActive || me.classActive);
  if (aud.indexOf('CLASS_') === 0) { const s = aud.slice(6).toLowerCase(); return pushMembers_(me => me.classActive && me.subjects.some(x => x.toLowerCase() === s)); }
  return pushMembers_(() => true);
}
function slotStart_(slot) {
  const m = String(slot).match(/(\d{1,2})(?::(\d\d))?\s*(am|pm)/i); if (!m) return -1;
  let h = Number(m[1]) % 12; if (m[3].toLowerCase() === 'pm') h += 12;
  return h * 60 + Number(m[2] || 0);
}
function hmLabel_(min) { const h = Math.floor(min / 60), m = min % 60; return ((h % 12) || 12) + (m ? ':' + ('0' + m).slice(-2) : '') + (h < 12 ? 'am' : 'pm'); }
function pushSent_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('push_sent') || '{}'); } catch (e) { return {}; } }

/** The automatic notifications. Runs every 5 minutes from the loader's timer; each message goes out once. */
function psaTick_() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(2000)) return;
  try {
    const props = PropertiesService.getScriptProperties();
    props.setProperty('tick_at', String(Date.now()));
    try { upkeep_(); } catch (e) { }
    if (!pushReady_()) return;
    const sent = pushSent_(), now = Date.now();
    Object.keys(sent).forEach(k => { if (now - sent[k] > 4 * 86400000) delete sent[k]; });
    const once = (key, fn) => { if (sent[key]) return; sent[key] = now; props.setProperty('push_sent', JSON.stringify(sent)); try { fn(); } catch (e) { try { append_('PushLog', { Time: new Date(), Kind: 'error', Count: 0, Title: key, Status: 'Failed: ' + String(e.message).slice(0, 150), By: 'auto' }); } catch (x) { } } };
    const L = lagosNow_(), hm = L.getUTCHours() * 60 + L.getUTCMinutes(), dow = (L.getUTCDay() + 6) % 7, ymd = today_();
    const win = (t, span) => hm >= t && hm < t + (span || 20);
    const s = settings_();

    if (pushOn_('push_class') && dow < 6) {
      const day = DAYS_[dow];
      timetable_().filter(r => r.day === day && r.subject).forEach(r => {
        const t = slotStart_(r.slot); if (t < 0) return;
        const who = () => pushAudience_('CLASS_' + r.subject), at = hmLabel_(t);
        if (win(t - 30, 25)) once('c1_' + ymd + '_' + t, () => pushSend_(who(), r.subject + ' class at ' + at, (r.topic ? 'Tonight: ' + r.topic + '. ' : '') + 'Be ready on time' + (r.tutor ? ' with ' + r.tutor : '') + '.', { kind: 'class', aud: r.subject + ' class', ttl: 45 * 60 }));
        if (win(t, 15)) once('c2_' + ymd + '_' + t, () => pushSend_(who(), r.subject + ' class has started', 'Join now and check in with today\'s code.', { kind: 'class', aud: r.subject + ' class', ttl: 30 * 60 }));
      });
      // a few minutes after a tutor opens check-in, nudge the class students who have not checked in
      const sess = tab_('Sessions').rows.filter(x => asYmd_(x.Date) === ymd);
      if (sess.length) {
        const att = tab_('Attendance').rows;
        sess.forEach(x => {
          const started = asDate_(x.StartedAt), closes = asDate_(x.ClosesAt);
          if (!started || !closes || now - started.getTime() < 6 * 60000 || closes.getTime() - now < 60000) return;
          once('c3_' + x.SessionID, () => {
            const inn = {}; att.forEach(a => { if (String(a.SessionID) === String(x.SessionID)) inn[String(a.MemberID)] = 1; });
            const mins = Math.max(1, Math.round((closes.getTime() - now) / 60000));
            pushSend_(pushAudience_('CLASS_' + x.Subject).filter(id => !inn[id]), 'You are not in ' + x.Subject + ' class yet', 'Class is going on. Check-in closes in about ' + mins + ' minute' + (mins > 1 ? 's' : '') + '. Join now.', { kind: 'class', aud: x.Subject + ' not checked in', ttl: 15 * 60 });
          });
        });
      }
    }
    if (pushOn_('push_expiry') && win(9 * 60, 30)) once('e_' + ymd, () => {
      const inDays = n => ymd_(new Date(new Date(ymd + 'T12:00:00+01:00').getTime() + n * 86400000));
      [3, 1].forEach(n => {
        const d = inDays(n), word = n === 1 ? 'tomorrow' : 'in ' + n + ' days';
        const cls = tab_('Members').rows.filter(r => !blocked_(r) && memberView_(r).classActive && asYmd_(r.ClassExpiry) === d).map(r => String(r.ID));
        const app = tab_('Members').rows.filter(r => !blocked_(r) && active_(r.AppExpiry) && asYmd_(r.AppExpiry) === d).map(r => String(r.ID));
        if (cls.length) pushSend_(cls, 'Your Premium Class ends ' + word, 'Renew now so you don\'t miss any class.', { kind: 'expiry', aud: 'Class ending ' + word, hash: '#join' });
        if (app.length) pushSend_(app, 'Your App Access ends ' + word, 'Renew now so your practice and mocks stay open.', { kind: 'expiry', aud: 'App ending ' + word, hash: '#join' });
      });
    });
    if (pushOn_('push_mock')) {
      const mk = nextMock_();
      if (mk) {
        const id = String(mk.MockID), op = asDate_(mk.Opens), cl = asDate_(mk.Closes), rs = asDate_(mk.ResultsAt), title = String(mk.Title);
        const all = String(mk.Audience).toUpperCase() === 'ALL', who = () => pushMembers_(me => me.classActive || (all && me.appActive));
        if (op && now >= op.getTime() - 3600000 && now < op.getTime() - 40 * 60000) once('m1_' + id, () => pushSend_(who(), 'PSA Mock opens in 1 hour', title + ' opens at ' + fmtTime_(op).replace(/^\w+ \d+ \w+, /, '') + '. Be ready.', { kind: 'mock', aud: 'Mock', hash: '#mock', ttl: 3600 }));
        if (op && now >= op.getTime() && now < op.getTime() + 20 * 60000) once('m2_' + id, () => pushSend_(who(), 'PSA Mock is open now', title + (cl ? ' closes at ' + fmtTime_(cl).replace(/^\w+ \d+ \w+, /, '') : '') + '. Start now.', { kind: 'mock', aud: 'Mock', hash: '#mock', ttl: 2 * 3600 }));
        if (rs && now >= rs.getTime() && now < rs.getTime() + 40 * 60000) once('m3_' + id, () => pushSend_(who(), 'Mock results are out', 'See your score and corrections for ' + title + '.', { kind: 'mock', aud: 'Mock', hash: '#mock' }));
      }
    }
    if (pushOn_('push_challenge') && dow === 0 && win(16 * 60, 30)) once('w_' + weekKey_(ymd), () => pushSend_(pushAudience_('ALL'), 'This week\'s challenge is live', '40 questions, scored out of 400. Top the board this week.', { kind: 'challenge', aud: 'Everyone', ttl: 12 * 3600 }));
    if (pushOn_('push_content') && win(17 * 60, 30)) once('n_' + ymd, () => {
      const since = now - 86400000, fresh = v => { const d = asDate_(v); return d && d.getTime() > since; };
      const notes = tab_('Notes').rows.filter(r => fresh(r.Updated)).length;
      const vids = tab_('Videos').rows.filter(r => fresh(r.Time) && String(r.Audience).toUpperCase() !== 'PREMIUM').length;
      const books = tab_('Books').rows.filter(r => fresh(r.Updated) && String(r.Status || '').toUpperCase() !== 'HIDDEN').length;
      const parts = [];
      if (notes) parts.push(notes + ' new note' + (notes > 1 ? 's' : ''));
      if (vids) parts.push(vids + ' new video' + (vids > 1 ? 's' : ''));
      if (books) parts.push(books + ' new book' + (books > 1 ? 's' : ''));
      if (parts.length) pushSend_(pushAudience_('ALL'), 'New in PSA today', parts.join(', ') + '. Open the app to see them.', { kind: 'content', aud: 'Everyone', hash: '#library', ttl: 12 * 3600 });
    });
    if (pushOn_('push_qod') && win(7 * 60 + 30, 30)) once('q_' + ymd, () => {
      const q = safeQod_(), sub = q && (q.s || q.subject);
      pushSend_(pushAudience_('ALL'), 'Question of the day', (sub ? 'Today it\'s ' + sub + '. ' : '') + 'One question, one minute. Keep your streak alive.', { kind: 'qod', aud: 'Everyone', ttl: 10 * 3600 });
    });
    if (pushOn_('push_countdown') && dow === 6 && win(18 * 60, 30)) once('u_' + ymd, () => {
      const days = Math.round((new Date(String(s.utme_start) + 'T12:00:00+01:00').getTime() - new Date(ymd + 'T12:00:00+01:00').getTime()) / 86400000);
      if (days > 0) pushSend_(pushAudience_('ALL'), days + ' day' + (days > 1 ? 's' : '') + ' to UTME', 'Plan your week: one CBT mock and 30 questions a day.', { kind: 'countdown', aud: 'Everyone', ttl: 12 * 3600 });
    });
  } finally { lock.releaseLock(); }
}

Object.assign(MEMBER_API, {
  pushState(b, m) {
    ensureTab_('PushSubs');
    const t = tab_('PushSubs'), row = t.rows.find(r => String(r.MemberID) === String(m.ID));
    const on = b.on ? 'YES' : 'NO', dev = clean_(b.device, 40);
    if (row) { setCell_(t, row, 'On', on); setCell_(t, row, 'Time', new Date()); setCell_(t, row, 'Device', dev); }
    else append_('PushSubs', { MemberID: String(m.ID), Time: new Date(), On: on, Device: dev });
    return { ok: true };
  }
});
Object.assign(STAFF_API, {
  adminPushStatus(b, staff) {
    ensureTab_('PushLog'); ensureTab_('PushSubs');
    const s = settings_(), tick = Number(PropertiesService.getScriptProperties().getProperty('tick_at') || 0);
    const subs = tab_('PushSubs').rows.filter(r => String(r.On).toUpperCase() === 'YES').length;
    const log = tab_('PushLog').rows.slice(-25).reverse().map(r => ({ time: asDate_(r.Time) ? asDate_(r.Time).getTime() : 0, kind: String(r.Kind), aud: String(r.Audience), count: Number(r.Count) || 0, title: String(r.Title), body: String(r.Body), status: String(r.Status), by: String(r.By) }));
    return { ok: true, hasKey: !!pushKey_(), appId: pushAppId_(), rawAppId: String(s.push_app_id || ''), ready: pushReady_(), tickAt: tick, now: Date.now(), subs, log, staffPush: pushId_('staff:' + staff.id), owner: staff.role === 'OWNER',
      kinds: PUSH_KINDS_.map(k => ({ key: k[0], label: k[1], desc: k[2], on: pushOn_(k[0]) })), subjects: SUBJECTS };
  },
  adminPushSettings(b) {
    const t = tab_('Settings');
    const put = (k, v) => { const row = t.rows.find(r => String(r.Key) === k); if (row) setCell_(t, row, 'Value', v); else append_('Settings', { Key: k, Value: v }); };
    if (b.appId !== undefined) {
      const a = String(b.appId).trim();
      if (a && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(a)) return { ok: false, msg: 'That doesn\'t look like a OneSignal App ID. It looks like 8-4-4-4-12 letters and numbers, e.g. 1a2b3c4d-....' };
      put('push_app_id', a);
    }
    if (b.kind) { const k = PUSH_KINDS_.find(x => x[0] === String(b.kind)); if (!k) return { ok: false, msg: 'Unknown notification type.' }; put(k[0], b.on ? 'on' : 'off'); }
    return { ok: true };
  },
  adminPushSend(b, staff) {
    const title = String(b.title || '').trim(), body = String(b.body || '').trim();
    if (!title || !body) return { ok: false, msg: 'Type a title and a message.' };
    if (title.length > 60 || body.length > 180) return { ok: false, msg: 'Keep the title under 60 letters and the message under 180.' };
    const aud = String(b.audience || 'ALL').toUpperCase();
    if (['ALL', 'APP', 'CLASS'].indexOf(aud) < 0 && !(aud.indexOf('CLASS_') === 0 && SUBJECTS.map(x => x.toUpperCase()).indexOf(aud.slice(6)) >= 0)) return { ok: false, msg: 'Choose who to send it to.' };
    const hashes = ['#dash', '#library', '#notes', '#videos', '#mock', '#full', '#practice', '#news', '#join', '#timetable'];
    const hash = hashes.indexOf(String(b.hash)) >= 0 ? String(b.hash) : '#dash';
    const c = CacheService.getScriptCache(), dup = 'pushdup_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, aud + title + body)).slice(0, 20);
    if (c.get(dup)) return { ok: false, msg: 'You sent this same message a moment ago.' };
    const names = { ALL: 'Everyone', APP: 'App Access + Premium', CLASS: 'Premium Class' };
    const r = pushSend_(pushAudience_(aud), title, body, { kind: 'manual', aud: names[aud] || (aud.slice(6).charAt(0) + aud.slice(7).toLowerCase() + ' class'), hash, by: staff.name });
    if (r.ok) c.put(dup, '1', 600);
    return r;
  },
  adminPushTest(b, staff) {
    const r = pushSend_([pushId_('staff:' + staff.id)], 'Test from PSA', 'Phone notifications are working on this phone.', { raw: true, kind: 'test', aud: staff.name, by: staff.name });
    return r.ok ? { ok: true, msg: 'Sent. It should pop up on this phone within a minute.' } : r;
  },
  adminDriveSpace() {
    try { return { ok: true, used: DriveApp.getStorageUsed(), limit: DriveApp.getStorageLimit() }; } catch (e) { return { ok: false, msg: 'Could not read Drive space.' }; }
  }
});
Object.assign(ACTION_PERM_, { adminPushStatus: 'posts', adminPushSend: 'posts', adminPushTest: 'posts', adminDriveSpace: 'posts' });
OWNER_ONLY_.push('adminPushSettings');

/* ============================== WOUNDS TO WINGS (Update 4.1) ============================== */
// The 2027 UTME novel study guide: a separate paid item ('WINGS'). The owner sets its price (Settings: price_wings).
// Content (chapter summaries + MCQs) lives in the Wings tab, uploaded once from Admin → Learn, so it is never public.
TABS.Wings = ['N', 'Title', 'Data'];
DEFAULT_SETTINGS.push(['price_wings', '']);
function wingsRows_() {
  const c = CacheService.getScriptCache(), hit = c.get('wings_rows');
  if (hit) { try { return JSON.parse(hit); } catch (e) { } }
  ensureTab_('Wings');
  const rows = tab_('Wings').rows.map(r => { let d = {}; try { d = JSON.parse(String(r.Data || '{}')); } catch (e) { } return { n: Number(r.N), title: String(r.Title), d }; }).filter(r => r.n >= 0).sort((a, b) => a.n - b.n);
  try { const j = JSON.stringify(rows); if (j.length < 95000) c.put('wings_rows', j, 21600); } catch (e) { }
  return rows;
}
function wingsOn_() { try { return wingsRows_().some(r => r.n > 0); } catch (e) { return false; } }
function wingsPub_() {
  try {
    const rows = wingsRows_(), ch = rows.filter(r => r.n > 0);
    if (!ch.length) return null;
    return { chapters: ch.map(r => ({ n: r.n, title: r.title, q: (r.d.questions || []).length })), price: Number(settings_().price_wings) || 0 };
  } catch (e) { return null; }
}
function wingsOwned_(m) {
  if (m._admin) return true;
  return tab_('Purchases').rows.some(r => String(r.BookID) === 'WINGS' && (String(r.MemberID) === String(m.ID) || phoneKey_(r.Phone) === phoneKey_(m.Phone)));
}
Object.assign(MEMBER_API, {
  wings(b, m) {
    const rows = wingsRows_(), info = (rows.find(r => r.n === 0) || { d: {} }).d, ch = rows.filter(r => r.n > 0);
    if (!ch.length) return { ok: false, msg: 'Wounds to Wings is coming soon.' };
    const owned = wingsOwned_(m), price = Number(settings_().price_wings) || 0;
    const chapters = ch.map((r, i) => owned
      ? { n: r.n, title: r.title, summary: r.d.summary || [], lessons: r.d.lessons || [], questions: r.d.questions || [] }
      : { n: r.n, title: r.title, q: (r.d.questions || []).length, preview: i === 0 ? (r.d.summary || []).slice(0, 1) : [] });
    return { ok: true, owned, price, book: { title: info.title || 'Wounds to Wings', subtitle: info.subtitle || '', author: info.author || '', about: info.about || [], characters: owned ? (info.characters || []) : [] }, chapters };
  }
});
Object.assign(STAFF_API, {
  adminWingsStatus() {
    const rows = wingsRows_(), ch = rows.filter(r => r.n > 0);
    const sold = tab_('Purchases').rows.filter(r => String(r.BookID) === 'WINGS').length;
    return { ok: true, chapters: ch.length, questions: ch.reduce((a, r) => a + (r.d.questions || []).length, 0), price: Number(settings_().price_wings) || 0, sold };
  },
  adminWingsUpload(b) {
    let book = b.book;
    if (typeof book === 'string') { try { book = JSON.parse(book); } catch (e) { return { ok: false, msg: 'That file is not a Wounds to Wings content file.' }; } }
    if (!book || !Array.isArray(book.chapters) || !book.chapters.length) return { ok: false, msg: 'That file is not a Wounds to Wings content file.' };
    const out = [[0, 'About', JSON.stringify({ title: clean_(book.title, 80), subtitle: clean_(book.subtitle, 120), author: clean_(book.author, 80), about: (book.about || []).slice(0, 6).map(x => clean_(x, 1500)), characters: (book.characters || []).slice(0, 40).map(x => [clean_(x[0], 60), clean_(x[1], 160)]) })]];
    for (const c of book.chapters) {
      const n = Math.floor(Number(c.n));
      if (!(n >= 1 && n <= 40) || !String(c.title || '').trim()) return { ok: false, msg: 'A chapter is missing its number or title.' };
      const qs = (c.questions || []).map(q => ({ q: clean_(q.q, 400), o: (q.o || []).slice(0, 5).map(x => clean_(x, 200)), a: Math.floor(Number(q.a)), e: clean_(q.e, 500) }));
      if (qs.some(q => !q.q || q.o.length < 2 || !(q.a >= 0 && q.a < q.o.length))) return { ok: false, msg: 'Chapter ' + n + ' has a question with a wrong answer key.' };
      const data = JSON.stringify({ summary: (c.summary || []).slice(0, 12).map(x => clean_(x, 3000)), lessons: (c.lessons || []).slice(0, 12).map(x => clean_(x, 300)), questions: qs });
      if (data.length > 45000) return { ok: false, msg: 'Chapter ' + n + ' is too long for one cell.' };
      out.push([n, clean_(c.title, 120), data]);
    }
    ensureTab_('Wings');
    const t = tab_('Wings');
    if (t.sh.getLastRow() > 1) t.sh.getRange(2, 1, t.sh.getLastRow() - 1, 3).clearContent();
    t.sh.getRange(2, 1, out.length, 3).setValues(out);
    try { CacheService.getScriptCache().remove('wings_rows'); } catch (e) { }
    return { ok: true, chapters: out.length - 1 };
  }
});
Object.assign(ACTION_PERM_, { adminWingsStatus: 'learn', adminWingsUpload: 'learn' });
