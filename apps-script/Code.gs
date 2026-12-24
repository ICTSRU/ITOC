/**
 * =====================================================================
 *  ITOC — Systems & Services Index (فهرس الأنظمة والخدمات)
 *  Version 3.5 — Google Apps Script Web App, @sr.edu.sa + access list (AllowedUsers)
 *  ICTD — Sulaiman Al Rajhi University
 * ---------------------------------------------------------------------
 *  Files in this project:  Code.gs · Features.gs · Names.gs · Index.html · Stats.html · Logos.html · Denied.html
 *  Data source:            this spreadsheet → sheets "Sections" and "Links"
 *  First run:              menu  ITOC ▸ إعداد الجداول وتعبئة الروابط
 * =====================================================================
 */

const APP_VERSION    = '4.2';
const ALLOWED_DOMAIN = 'sr.edu.sa';
const HOME_LANDING   = 'https://ictsru.github.io/ITOC/'; // branded sign-in page; #sso-off = sign out
// SECURITY (2026-12, Finding #1): the Access Monitor's exec URL is no longer a literal
// constant in this public repo. Set it once per deployment via:
//   Project Settings ▸ Script properties ▸ MONITOR_URL = <the monitor's /exec URL>
// monitorUrl_() reads it at runtime; admins simply see no monitor link if it's unset.
function monitorUrl_() {
  try { return PropertiesService.getScriptProperties().getProperty('MONITOR_URL') || ''; }
  catch (e) { return ''; }
}
const SHEET_SECTIONS = 'Sections';
const SHEET_LINKS    = 'Links';
const CACHE_KEY      = 'itoc_data_v34';
const CACHE_SECONDS  = 600;   // page data cached 10 minutes; any sheet edit clears it
const FAVICON_URL    = 'https://ictsru.github.io/ITOC/assets/icons/icon-192.png'; // set '' to disable
const APP_NAME       = 'فهرس الأنظمة والخدمات';
const APP_NAME_EN    = 'ITOC Index';

/* Access list (who may open the page) */
const ACCESS_MODE           = 'LIST';     // 'LIST' = only active emails in AllowedUsers · 'DOMAIN' = any @sr.edu.sa account
const ACCESS_SPREADSHEET_ID = '';         // '' = this spreadsheet
const SHEET_ACCESS          = 'AllowedUsers';
const OWNER_EMAILS          = ['m.elmahdy@sr.edu.sa']; // always allowed — owner can never be locked out

/* Default access list — added to AllowedUsers by setupAccessList() (existing rows are kept) */
const DEFAULT_ALLOWED = [
  // [email, name, role, notes]
  ['nabounar@sr.edu.sa',    'Nasser Abounar', 'admin', 'CIO'],
  ['m.elmahdy@sr.edu.sa',   'Mohamed ElMahdy', 'admin', 'Owner — IT Operations Manager'],
  ['n.nawaz@sr.edu.sa',     '', 'user', ''],
  ['m.omar@sr.edu.sa',      '', 'user', ''],
  ['m.saleh@sr.edu.sa',     '', 'user', ''],
  ['a.alrowedan@sr.edu.sa', '', 'user', ''],
  ['n.alrashidi@sr.edu.sa', '', 'user', ''],
  ['a.alawaji@sr.edu.sa',   '', 'user', ''],
  ['a.alaqeel@sr.edu.sa',   '', 'user', ''],
  ['a.alolayan@sr.edu.sa',  '', 'user', ''],
  ['s.albusayli@sr.edu.sa', '', 'user', ''],
  ['i.almutairi@sr.edu.sa', '', 'user', ''],
  ['a.elnadi@sr.edu.sa',    '', 'user', '']
];
const ACCESS_CACHE_SECONDS  = 120;        // edits in the sheet apply at once; other changes within 2 minutes

/* Access log */
const SHEET_LOG          = 'AccessLog';
const LOG_TIMEZONE       = 'Asia/Riyadh';
const LOG_DEDUP_MINUTES  = 30;   // same user within 30 min = one entry (0 = log every page open)
const LOG_RETENTION_DAYS = 180;  // used by the menu item that deletes old entries
const LOG_HEADERS        = ['timestamp', 'date', 'time', 'day', 'email', 'result', 'version'];

const SECTION_HEADERS = ['id', 'title', 'subtitle', 'icon', 'hidden', 'title_en', 'subtitle_en'];
const LINK_HEADERS    = ['section_id', 'name', 'name_en', 'url', 'icon', 'note', 'new', 'hidden', 'featured', 'added_on', 'note_en', 'order'];

/* Most used (الأكثر استخدامًا) */
const SHEET_CLICKS   = 'ClickLog';
const TOP_COUNT      = 8;     // cards shown in "الأكثر استخدامًا"
const TOP_DAYS       = 30;    // ranking window
const TOP_CACHE_KEY  = 'itoc_top_v1';
const CLICK_HEADERS  = ['timestamp', 'date', 'time', 'email', 'name', 'url'];
// Shown until enough clicks are recorded (matched by part of the URL, in this order)
const TOP_DEFAULTS   = ['ictd-weekly-report', 'ictsru.github.io/daily', 'NetPulse', 'sd.sr.edu.sa',
                        'gmail.com', 'mysru.sr.edu.sa', 'iadfkf.fa.ocs.oraclecloud.com', 'office.com'];

/* ----------------------------- Web app ------------------------------ */

function doGet(e) {
  const page  = String((e && e.parameter && e.parameter.page) || '').toLowerCase();
  const email = String(Session.getActiveUser().getEmail() || '').toLowerCase();

  // Defence in depth: the deployment is limited to the sr.edu.sa domain, the page is only
  // rendered for an @sr.edu.sa account, and (ACCESS_MODE 'LIST') only for active AllowedUsers.
  const status = accessStatus_(email);
  if (status !== 'ok') {
    logAccess_(email || '(unknown)', status === 'list' ? 'not-listed' : 'denied');
    const d = HtmlService.createTemplateFromFile('Denied');
    d.appName = APP_NAME; d.appNameEn = APP_NAME_EN; d.userEmail = email || ''; d.reason = status;
    return d.evaluate()
      .setTitle('ITOC | غير مصرح')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }

  const admin   = isAdmin_(email);
  const baseUrl = ScriptApp.getService().getUrl() || '';

  // v3.1 — admin statistics page:  /exec?page=stats
  if (page === 'stats' && admin) {
    logAccess_(email, 'granted');
    const st = HtmlService.createTemplateFromFile('Stats');
    st.statsJson = safeJson_(computeStats_(30));
    st.userEmail = email; st.version = APP_VERSION; st.homeUrl = baseUrl;
    const so = st.evaluate().setTitle('ITOC | الإحصاءات').addMetaTag('viewport', 'width=device-width, initial-scale=1');
    if (FAVICON_URL) so.setFaviconUrl(FAVICON_URL);
    return so;
  }

  // v3.6 — admin user-management page:  /exec?page=users
  if (page === 'users' && admin) {
    logAccess_(email, 'granted');
    const u = HtmlService.createTemplateFromFile('Users');
    u.userEmail = email; u.version = APP_VERSION; u.homeUrl = baseUrl;
    u.signoutUrl = HOME_LANDING + '#sso-off';
    u.ownerJson = safeJson_(OWNER_EMAILS.map(e => String(e).toLowerCase()));
    const uo = u.evaluate().setTitle('ITOC | إدارة المستخدمين').addMetaTag('viewport', 'width=device-width, initial-scale=1');
    if (FAVICON_URL) uo.setFaviconUrl(FAVICON_URL);
    return uo;
  }

  logAccess_(email, 'granted');

  const t = HtmlService.createTemplateFromFile('Index');
  const data  = getData_();
  t.dataJson  = safeJson_(data);
  t.topJson   = safeJson_(getTopLinks_(data));
  t.favJson   = safeJson_(getFavorites_(email));
  t.annJson   = safeJson_(getAnnouncements_());
  t.statusJson = safeJson_(getStatus_());
  t.userEmail = email;
  t.version   = APP_VERSION;
  t.isAdmin   = admin;
  t.statsUrl  = baseUrl ? baseUrl + '?page=stats' : '';
  t.usersUrl  = (admin && baseUrl) ? baseUrl + '?page=users' : '';
  t.monitorUrl = admin ? monitorUrl_() : '';
  t.signoutUrl = HOME_LANDING + '#sso-off';

  const out = t.evaluate()
    .setTitle('ITOC | فهرس الأنظمة والخدمات')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  if (FAVICON_URL) out.setFaviconUrl(FAVICON_URL);
  return out;
}

/** Used by templates: <?!= include('Logos') ?> */
function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

function isAllowed_(email) { return !!email && email.endsWith('@' + ALLOWED_DOMAIN); }

/* ---------------------------- Access list --------------------------- */

const ACCESS_HEADERS = ['email', 'name', 'role', 'active', 'notes'];

/** 'ok' | 'domain' (not @sr.edu.sa) | 'list' (not on the active list) */
function accessStatus_(email) {
  if (!isAllowed_(email)) return 'domain';
  if (ACCESS_MODE !== 'LIST') return 'ok';
  if (OWNER_EMAILS.map(e => e.toLowerCase()).indexOf(email) !== -1) return 'ok';
  return allowedEmails_().indexOf(email) !== -1 ? 'ok' : 'list';
}

/** Active emails from the AllowedUsers tab (cached briefly). */
function allowedEmails_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('acl_v1');
  if (hit) return JSON.parse(hit);
  let list = [];
  try {
    const sh = accessSheet_(false);
    if (sh && sh.getLastRow() > 1) {
      list = sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues()
        .filter(r => r[0] && r[3] !== false && String(r[3]).toUpperCase() !== 'FALSE')
        .map(r => String(r[0]).trim().toLowerCase());
    }
  } catch (e) { console.error('allowedEmails_ failed: ' + e); }
  cache.put('acl_v1', JSON.stringify(list), ACCESS_CACHE_SECONDS);
  return list;
}

function accessSheet_(create) {
  const ss = ACCESS_SPREADSHEET_ID ? SpreadsheetApp.openById(ACCESS_SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_ACCESS);
  if (!sh && create) {
    sh = ss.insertSheet(SHEET_ACCESS);
    sh.getRange(1, 1, 1, ACCESS_HEADERS.length).setValues([ACCESS_HEADERS])
      .setFontWeight('bold').setFontColor('#ffffff').setBackground('#501e8c');
    sh.setFrozenRows(1);
    sh.setRightToLeft(true);
    [260, 200, 100, 70, 260].forEach((w, i) => sh.setColumnWidth(i + 1, w));
    sh.getRange(2, 4, 300, 1).insertCheckboxes();
    sh.getRange('A1').setNote('البريد الجامعي كاملًا — name@sr.edu.sa');
    sh.getRange('C1').setNote('admin / user (للتوثيق — يمكن استخدامه لاحقًا لصلاحيات أدق)');
    sh.getRange('D1').setNote('ألغِ العلامة لإيقاف الوصول دون حذف الصف');
  }
  return sh;
}

/** Run once from the editor: creates the AllowedUsers tab and adds the owner(s). */
function setupAccessList() {
  const sh = accessSheet_(true);
  const n = Math.max(sh.getLastRow() - 1, 0);            // includes empty rows that only hold checkboxes
  const data = n ? sh.getRange(2, 1, n, 5).getValues() : [];

  // Keep every existing entry (and its active state), compacted to the top — fixes rows that
  // earlier versions appended below the pre-made checkbox rows.
  const kept = data.filter(r => String(r[0]).trim())
    .map(r => [String(r[0]).trim(), r[1], r[2], r[3] === true || String(r[3]).toUpperCase() === 'TRUE', r[4]]);
  const have = kept.map(r => r[0].toLowerCase());

  const seed = OWNER_EMAILS.map(e => [e, 'Owner', 'admin', 'owner'])
    .concat(typeof DEFAULT_ALLOWED !== 'undefined' ? DEFAULT_ALLOWED : []);
  let added = 0;
  seed.forEach(r => {
    const e = String(r[0]).trim().toLowerCase();
    if (e && have.indexOf(e) === -1) {
      kept.push([e, r[1] || '', r[2] || 'user', true, r[3] || 'added by setupAccessList']);
      have.push(e); added++;
    }
  });

  if (n) sh.getRange(2, 1, n, 5).clearContent();
  const rows = Math.max(n, kept.length, 50);
  sh.getRange(2, 4, rows, 1).insertCheckboxes();          // checkboxes first (this sets them to unchecked)
  if (kept.length) sh.getRange(2, 1, kept.length, 5).setValues(kept);  // then the real values

  CacheService.getScriptCache().remove('acl_v1');
  console.log('AllowedUsers ready: ' + kept.length + ' entries (' + added + ' added).');
  try { SpreadsheetApp.getActive().toast('قائمة المصرّح لهم جاهزة: ' + kept.length + ' بريدًا (أُضيف ' + added + ').', SHEET_ACCESS, 8); } catch (e) {}
}

/* ---------------- User management (إدارة المستخدمين) — v3.6 ------------ */
/* Called from the Users page via google.script.run. Every function re-checks admin. */

function requireAdmin_() {
  const email = String(Session.getActiveUser().getEmail() || '').toLowerCase();
  if (!isAdmin_(email)) throw new Error('غير مصرّح: هذه الصفحة للمشرفين فقط.');
  return email;
}

function isOwner_(email) {
  return OWNER_EMAILS.map(e => e.toLowerCase()).indexOf(String(email).trim().toLowerCase()) !== -1;
}

function clearAclCaches_() {
  const c = CacheService.getScriptCache();
  c.remove('acl_v1'); c.remove('acl_admins_v1');
}

/** List all users in AllowedUsers (admins only). */
function listUsers() {
  requireAdmin_();
  const sh = accessSheet_(true);
  const last = sh.getLastRow();
  const rows = last > 1 ? sh.getRange(2, 1, last - 1, 5).getValues() : [];
  return rows.filter(r => String(r[0]).trim()).map(r => ({
    email: String(r[0]).trim().toLowerCase(),
    name:  String(r[1] || ''),
    role:  String(r[2] || 'user').trim().toLowerCase() === 'admin' ? 'admin' : 'user',
    active: r[3] === true || String(r[3]).toUpperCase() === 'TRUE',
    notes: String(r[4] || ''),
    owner: isOwner_(r[0])
  }));
}

/** Add a new user or update an existing one (matched by email). */
function saveUser(u) {
  requireAdmin_();
  u = u || {};
  const email = String(u.email || '').trim().toLowerCase();
  if (!email || email.indexOf('@') < 1) throw new Error('البريد الإلكتروني غير صحيح.');
  if (email.slice(-(ALLOWED_DOMAIN.length + 1)) !== '@' + ALLOWED_DOMAIN) throw new Error('يجب أن يكون البريد على نطاق @' + ALLOWED_DOMAIN + '.');

  let role   = String(u.role || 'user').toLowerCase() === 'admin' ? 'admin' : 'user';
  let active = u.active !== false;
  if (isOwner_(email)) { role = 'admin'; active = true; }   // owner can never be demoted or disabled

  const sh = accessSheet_(true);
  const last = sh.getLastRow();
  const col1 = last > 1 ? sh.getRange(2, 1, last - 1, 1).getValues() : [];
  let rowIdx = -1, firstEmpty = -1;
  for (let i = 0; i < col1.length; i++) {
    const v = String(col1[i][0]).trim().toLowerCase();
    if (v === email) { rowIdx = i + 2; break; }
    if (!v && firstEmpty < 0) firstEmpty = i + 2;
  }
  const values = [[email, sanitizeForSheet_(String(u.name || '')), role, active, sanitizeForSheet_(String(u.notes || ''))]];
  if (rowIdx < 0) {
    rowIdx = firstEmpty > 0 ? firstEmpty : Math.max(last, 1) + 1;
    sh.getRange(rowIdx, 4).insertCheckboxes();
  }
  sh.getRange(rowIdx, 1, 1, 5).setValues(values);
  clearAclCaches_();
  return { ok: true, created: (rowIdx === (firstEmpty > 0 ? firstEmpty : Math.max(last, 1) + 1)) };
}

/** Enable/disable a user without deleting the row. */
function setUserActive(email, active) {
  requireAdmin_();
  email = String(email || '').trim().toLowerCase();
  if (isOwner_(email) && active === false) throw new Error('لا يمكن تعطيل المالك.');
  const sh = accessSheet_(false); if (!sh) return { ok: false };
  const last = sh.getLastRow(); if (last < 2) return { ok: false };
  const col1 = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < col1.length; i++) {
    if (String(col1[i][0]).trim().toLowerCase() === email) {
      sh.getRange(i + 2, 4).setValue(active !== false);
      clearAclCaches_(); return { ok: true };
    }
  }
  return { ok: false };
}

/** Remove a user row entirely (owner protected). */
function removeUser(email) {
  requireAdmin_();
  email = String(email || '').trim().toLowerCase();
  if (isOwner_(email)) throw new Error('لا يمكن حذف المالك.');
  const sh = accessSheet_(false); if (!sh) return { ok: false };
  const last = sh.getLastRow(); if (last < 2) return { ok: false };
  const col1 = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < col1.length; i++) {
    if (String(col1[i][0]).trim().toLowerCase() === email) {
      sh.deleteRow(i + 2); clearAclCaches_(); return { ok: true };
    }
  }
  return { ok: false };
}

/* ------------------- Drag-to-reorder (v4.1) — admins only ------------------ */
/* Called from the Index page (google.script.run) after an admin drags a card to a
 * new position within its own section. Writes a 1..N "order" number per link in that
 * section's rows (Links!order — added on first use if the column doesn't exist yet),
 * then clears the page cache so the new order is visible to every user right away.
 * Regular users can still drag a card locally — that reorder is personal (saved in
 * their own browser) and never reaches this function or the sheet. */
function saveLinkOrder_(sectionId, orderedUrls) {
  const email = requireAdmin_();
  sectionId = String(sectionId || '').trim();
  if (!sectionId || !Array.isArray(orderedUrls) || !orderedUrls.length) {
    throw new Error('بيانات ترتيب غير صالحة.');
  }
  if (rateLimited_('order_' + email, 30, 60)) {
    throw new Error('محاولات كثيرة لإعادة الترتيب — حاول بعد دقيقة.');
  }

  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_LINKS);
  if (!sh) throw new Error('ورقة الروابط غير موجودة.');

  const values = sh.getDataRange().getValues();
  if (values.length < 2) return { ok: true, updated: 0 };
  const headers = values[0].map(h => String(h).trim().toLowerCase());
  const colSection = headers.indexOf('section_id');
  const colUrl     = headers.indexOf('url');
  let   colOrder   = headers.indexOf('order');
  if (colOrder === -1) {
    colOrder = headers.length;
    sh.getRange(1, colOrder + 1).setValue('order').setFontWeight('bold').setFontColor('#ffffff').setBackground('#501e8c')
      .setNote('ترتيب العرض داخل القسم — يُكتب تلقائيًا عند السحب والإفلات؛ اتركه فارغًا للترتيب الافتراضي');
    sh.setColumnWidth(colOrder + 1, 70);
  }
  if (colSection === -1 || colUrl === -1) throw new Error('أعمدة section_id أو url غير موجودة.');

  const rank = {};
  orderedUrls.forEach((u, i) => { rank[String(u).trim()] = i + 1; });

  let updated = 0;
  const rowsToWrite = [];
  for (let r = 1; r < values.length; r++) {
    if (String(values[r][colSection]).trim() !== sectionId) continue;
    const u = String(values[r][colUrl]).trim();
    if (!rank.hasOwnProperty(u)) continue;
    rowsToWrite.push([r + 1, rank[u]]);
  }
  rowsToWrite.forEach(([row, val]) => { sh.getRange(row, colOrder + 1).setValue(val); updated++; });

  CacheService.getScriptCache().remove(CACHE_KEY);
  return { ok: true, updated: updated };
}

/* ---------------- Access request (طلب صلاحية الدخول) — v3.9 ------------ */
/* Called from the Denied page when a university account not on the list asks
   for access. Emails the owner(s) and logs the request. */

function requestAccess(note) {
  const email = String(Session.getActiveUser().getEmail() || '').toLowerCase();
  if (!email) throw new Error('تعذّر تحديد حسابك. سجّل الدخول بحساب Google الجامعي.');
  if (email.slice(-(ALLOWED_DOMAIN.length + 1)) !== '@' + ALLOWED_DOMAIN)
    throw new Error('الدخول متاح لحسابات @' + ALLOWED_DOMAIN + ' فقط.');
  if (accessStatus_(email) === 'ok') return { ok: true, already: true };

  // Throttle: one email per requester per 10 minutes.
  const cache = CacheService.getScriptCache();
  const key = 'req_' + email;
  if (cache.get(key)) return { ok: true, throttled: true };
  if (rateLimited_('reqacc_' + email, 5, 3600)) return { ok: true, throttled: true }; // Finding #9: hard cap/hour

  const when = Utilities.formatDate(new Date(), LOG_TIMEZONE, 'yyyy-MM-dd HH:mm');
  logAccessRequest_(email, note, when);

  let usersUrl = '';
  try { usersUrl = ScriptApp.getService().getUrl() + '?page=users'; } catch (e) {}
  const safeNote = note ? String(note).slice(0, 500).replace(/</g, '&lt;') : '';
  const html =
    '<div style="font-family:Tahoma,Arial,sans-serif;direction:rtl;color:#241436">' +
    '<h3 style="color:#3a1464;margin:0 0 10px">طلب صلاحية دخول — ' + APP_NAME + '</h3>' +
    '<p>طلب المستخدم التالي صلاحية الدخول إلى المنصة:</p>' +
    '<p><b>البريد:</b> <span dir="ltr">' + email + '</span><br><b>الوقت:</b> ' + when + '</p>' +
    (safeNote ? ('<p><b>ملاحظة:</b> ' + safeNote + '</p>') : '') +
    (usersUrl ? ('<p><a href="' + usersUrl + '" style="background:#501e8c;color:#fff;text-decoration:none;padding:9px 16px;border-radius:8px;display:inline-block">فتح إدارة المستخدمين لإضافته</a></p>') : '') +
    '<hr style="border:0;border-top:1px solid #eee"><p style="color:#8a7ca0;font-size:12px">ITOC — ' + APP_NAME_EN + '</p></div>';
  MailApp.sendEmail({
    to: OWNER_EMAILS.join(','),
    subject: 'ITOC — طلب صلاحية دخول: ' + email,
    htmlBody: html,
    replyTo: email,
    name: 'ITOC Access'
  });
  cache.put(key, '1', 600);
  return { ok: true };
}

function logAccessRequest_(email, note, when) {
  try {
    const ss = SpreadsheetApp.getActive(); if (!ss) return;
    let sh = ss.getSheetByName('AccessRequests');
    if (!sh) { sh = ss.insertSheet('AccessRequests'); sh.appendRow(['timestamp', 'email', 'note', 'status']); }
    sh.appendRow([when || Utilities.formatDate(new Date(), LOG_TIMEZONE, 'yyyy-MM-dd HH:mm'), email, sanitizeForSheet_(note || ''), 'pending']);
  } catch (e) {}
}

/* --------------------- Most used (الأكثر استخدامًا) ------------------- */

/** Adds the "featured" checkbox column to an existing Links sheet (v2.7). Safe to run many times. */
function ensureFeaturedColumn_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_LINKS);
  if (!sh) return;
  const lastCol = sh.getLastColumn();
  const headers = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim().toLowerCase());
  if (headers.indexOf('featured') !== -1) return;
  const col = lastCol + 1;
  sh.getRange(1, col).setValue('featured').setFontWeight('bold').setFontColor('#ffffff').setBackground('#501e8c')
    .setNote('علّم لتثبيت الرابط في قسم «الأكثر استخدامًا» أعلى الصفحة');
  sh.getRange(2, col, Math.max(sh.getLastRow() - 1, 1) + 50, 1).insertCheckboxes();
  sh.setColumnWidth(col, 80);
}

/** Called from the page (google.script.run) when a card is clicked. Never throws to the page. */
function trackClick(url, name) {
  try {
    const email = String(Session.getActiveUser().getEmail() || '').toLowerCase();
    if (accessStatus_(email) !== 'ok' || !url) return false;
    if (rateLimited_('click_' + email, 120, 60)) return false; // Finding #9: max 120 clicks/min/user
    const now = new Date();
    const f = p => Utilities.formatDate(now, LOG_TIMEZONE, p);
    getClickSheet_().appendRow([now, f('yyyy-MM-dd'), f('HH:mm:ss'), email,
      sanitizeForSheet_(String(name || '').slice(0, 120)), sanitizeForSheet_(String(url).slice(0, 500))]);
    return true;
  } catch (e) { console.error('trackClick failed: ' + e); return false; }
}

function getClickSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_CLICKS);
  if (!sh) {
    sh = ss.insertSheet(SHEET_CLICKS);
    sh.getRange(1, 1, 1, CLICK_HEADERS.length).setValues([CLICK_HEADERS])
      .setFontWeight('bold').setFontColor('#ffffff').setBackground('#3a1464');
    sh.setFrozenRows(1);
    sh.setRightToLeft(true);
    sh.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm:ss');
    [170, 100, 80, 240, 220, 380].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  }
  return sh;
}

/** Pinned links (featured ✓) first, then the most-clicked links of the last TOP_DAYS days. */
function getTopLinks_(data) {
  const cache = CacheService.getScriptCache();
  const hit = cache.get(TOP_CACHE_KEY);
  if (hit) return JSON.parse(hit);

  const byUrl = {};
  data.forEach(s => s.links.forEach(l => { if (!byUrl[l.url]) byUrl[l.url] = Object.assign({ section: s.id }, l); }));

  const counts = {};
  try {
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_CLICKS);
    if (sh && sh.getLastRow() > 1) {
      const since = new Date(Date.now() - TOP_DAYS * 864e5);
      sh.getRange(2, 1, sh.getLastRow() - 1, CLICK_HEADERS.length).getValues().forEach(r => {
        if (r[0] instanceof Date && r[0] >= since && byUrl[r[5]]) counts[r[5]] = (counts[r[5]] || 0) + 1;
      });
    }
  } catch (e) { console.error('getTopLinks_ failed: ' + e); }

  const pinned = Object.keys(byUrl).filter(u => byUrl[u].featured);
  const ranked = Object.keys(counts).filter(u => pinned.indexOf(u) === -1).sort((a, b) => counts[b] - counts[a]);
  let order = pinned.concat(ranked);
  // Fill the remaining places with the default key links, so the section is never empty
  const urls = Object.keys(byUrl);
  TOP_DEFAULTS.forEach(frag => {
    if (order.length >= TOP_COUNT) return;
    const u = urls.find(x => x.toLowerCase().indexOf(String(frag).toLowerCase()) !== -1);
    if (u && order.indexOf(u) === -1) order.push(u);
  });
  const top = order.slice(0, TOP_COUNT).map(u => Object.assign({}, byUrl[u], {
    clicks: counts[u] || 0,
    suggested: !byUrl[u].featured && !counts[u]
  }));

  try { cache.put(TOP_CACHE_KEY, JSON.stringify(top), CACHE_SECONDS); } catch (e) {}
  return top;
}

/* ---------------------------- Access log ---------------------------- */

/** Appends one row to AccessLog. Never blocks the page if logging fails. */
function logAccess_(email, result) {
  try {
    if (LOG_DEDUP_MINUTES > 0 && result === 'granted') {
      const cache = CacheService.getScriptCache();
      const key = 'log_' + email;
      if (cache.get(key)) return;
      cache.put(key, '1', LOG_DEDUP_MINUTES * 60);
    }
    const sh = getLogSheet_();
    const now = new Date();
    const f = p => Utilities.formatDate(now, LOG_TIMEZONE, p);
    sh.appendRow([now, f('yyyy-MM-dd'), f('HH:mm:ss'), DAYS_AR_[Number(f('u')) % 7], email, result === 'granted' ? 'دخول' : (result === 'not-listed' ? 'غير مدرج' : 'مرفوض'), APP_VERSION]);
  } catch (e) {
    console.error('logAccess_ failed: ' + e);
  }
}

const DAYS_AR_ = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']; // index = ISO day % 7

function getLogSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_LOG);
  if (!sh) {
    sh = ss.insertSheet(SHEET_LOG);
    sh.getRange(1, 1, 1, LOG_HEADERS.length).setValues([LOG_HEADERS])
      .setFontWeight('bold').setFontColor('#ffffff').setBackground('#3a1464');
    sh.setFrozenRows(1);
    sh.setRightToLeft(true);
    sh.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm:ss');
    [170, 100, 80, 80, 260, 80, 70].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  }
  return sh;
}

/** Menu: delete entries older than LOG_RETENTION_DAYS. */
function purgeOldLogs() {
  const sh = getLogSheet_();
  const last = sh.getLastRow();
  let removed = 0;
  if (last > 1) {
    const cutoff = new Date(Date.now() - LOG_RETENTION_DAYS * 864e5);
    const stamps = sh.getRange(2, 1, last - 1, 1).getValues();
    for (let i = stamps.length - 1; i >= 0; i--) {
      if (stamps[i][0] instanceof Date && stamps[i][0] < cutoff) { sh.deleteRow(i + 2); removed++; }
    }
  }
  SpreadsheetApp.getActive().toast('حُذف ' + removed + ' سجل أقدم من ' + LOG_RETENTION_DAYS + ' يومًا.', 'ITOC', 6);
}

/** Menu: quick summary of the last 30 days. */
function showLogSummary() {
  const sh = getLogSheet_();
  const last = sh.getLastRow();
  const ui = SpreadsheetApp.getUi();
  if (last < 2) { ui.alert('سجل الدخول', 'لا توجد سجلات بعد.', ui.ButtonSet.OK); return; }
  const since = new Date(Date.now() - 30 * 864e5);
  const rows = sh.getRange(2, 1, last - 1, LOG_HEADERS.length).getValues()
    .filter(r => r[0] instanceof Date && r[0] >= since && r[5] === 'دخول');
  const users = {};
  rows.forEach(r => { users[r[4]] = (users[r[4]] || 0) + 1; });
  const top = Object.keys(users).sort((a, b) => users[b] - users[a]).slice(0, 10)
    .map((u, i) => (i + 1) + '. ' + u + ' — ' + users[u]).join('\n');
  ui.alert('سجل الدخول — آخر 30 يومًا',
    'عدد الزيارات: ' + rows.length + '\nعدد المستخدمين: ' + Object.keys(users).length + '\n\nالأكثر دخولًا:\n' + (top || '—'),
    ui.ButtonSet.OK);
}

/* ------------------------------- Data ------------------------------- */

function getData_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get(CACHE_KEY);
  if (hit) return JSON.parse(hit);

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sections = readTable_(ss.getSheetByName(SHEET_SECTIONS));
  const links    = readTable_(ss.getSheetByName(SHEET_LINKS));

  const data = sections
    .filter(s => s.id && !isOn_(s.hidden))
    .map(s => {
      const id = String(s.id).trim();
      const en = (typeof SECTION_EN_DEFAULTS !== 'undefined' && SECTION_EN_DEFAULTS[id]) || [];
      return {
        id: id,
        title: String(s.title || id),
        subtitle: String(s.subtitle || ''),
        title_en: String(s.title_en || en[0] || ''),
        subtitle_en: String(s.subtitle_en || en[1] || ''),
        icon: String(s.icon || 'folder'),
        // v4.1 — drag-to-reorder: links carry an optional numeric "order" (Links!order,
        // written by saveLinkOrder_). Missing/non-numeric order sorts last, and the sort
        // is stable, so a section with no manual ordering keeps its original sheet order.
        links: links
          .filter(l => String(l.section_id).trim() === id && (l.name || l.name_en) && l.url && !isOn_(l.hidden))
          .map((l, idx) => {
            const ord = Number(l.order);
            return {
              name:  String(l.name || l.name_en).trim(),
              name_en: String(l.name_en || '').trim(),
              url:   String(l.url).trim(),
              icon:  String(l.icon || 'link').trim(),
              note:  String(l.note || '').trim(),
              note_en: String(l.note_en || '').trim(),
              group: String(l.group || '').trim(),
              isNew: isNewLink_(l),
              featured: isOn_(l.featured),
              _ord: (l.order !== '' && l.order != null && isFinite(ord)) ? ord : Infinity,
              _idx: idx
            };
          })
          .sort((a, b) => (a._ord - b._ord) || (a._idx - b._idx))
          .map(l => { delete l._ord; delete l._idx; return l; })
      };
    });

  try { cache.put(CACHE_KEY, JSON.stringify(data), CACHE_SECONDS); } catch (e) { /* too large → skip cache */ }
  return data;
}

/** Reads a sheet into objects keyed by the (lower-cased) header row. */
function readTable_(sheet) {
  if (!sheet) return [];
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  const headers = values[0].map(h => String(h).trim().toLowerCase());
  return values.slice(1)
    .filter(r => r.some(c => c !== '' && c !== null))
    .map(r => headers.reduce((o, h, i) => { if (h) o[h] = r[i]; return o; }, {}));
}

function isOn_(v)     { return v === true || /^(true|yes|y|1|نعم)$/i.test(String(v).trim()); }

function safeJson_(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

/* ------------------- SECURITY (2026-12): hardening helpers ------------------ */

/** Finding #7 \u2014 spreadsheet formula-injection guard.
 *  Any string coming from google.script.run (user input) that will be written with
 *  appendRow()/setValue() must pass through this first. A leading =, +, -, @, tab or
 *  CR is how a cell value turns into a formula when a sheet is opened/exported; we
 *  neutralise it with a leading apostrophe (forces Sheets to treat it as plain text)
 *  without changing what the reader sees. */
function sanitizeForSheet_(v) {
  let s = String(v == null ? '' : v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return s;
}

/** Finding #9 \u2014 simple per-key rate limit backed by CacheService.
 *  Returns true if the call is allowed (and records it), false if the caller is
 *  over `max` calls within `windowSeconds`. Fails OPEN on cache errors so a
 *  CacheService outage never blocks the app \u2014 logging/limits are best-effort. */
function rateLimited_(key, max, windowSeconds) {
  try {
    const cache = CacheService.getScriptCache();
    const k = 'rl_' + key;
    const n = Number(cache.get(k) || '0') + 1;
    cache.put(k, String(n), windowSeconds);
    return n > max;
  } catch (e) { return false; }
}

/* ---------------------------- Sheet tools --------------------------- */

function onOpen() {
  try { ensureColumns_(); } catch (e) { /* not critical */ }
  SpreadsheetApp.getUi().createMenu('ITOC')
    .addItem('إعداد الجداول وتعبئة الروابط (أول مرة)', 'setupSheets')
    .addItem('تحديث الصفحة الآن (مسح الذاكرة المؤقتة)', 'clearCache')
    .addSeparator()
    .addItem('إعداد قائمة المصرّح لهم (AllowedUsers)', 'setupAccessList')
    .addSeparator()
    .addItem('ملخص سجل الدخول (30 يومًا)', 'showLogSummary')
    .addItem('حذف سجلات الدخول القديمة', 'purgeOldLogs')
    .addSeparator()
    .addItem('ترقية الجداول إلى v3.1 (مرة واحدة)', 'upgradeTo31')
    .addItem('ترقية الجداول إلى v3.2 (الاسم العربي / الإنجليزي)', 'upgradeTo32')
    .addItem('إضافة الروابط الحكومية إلى «روابط مفيدة» (DGA·NCA·NELC·SDAIA)', 'addUsefulGovLinks')
    .addItem('تفعيل المهام الآلية (الحالة + التقرير الأسبوعي)', 'setupAutomation')
    .addItem('فحص حالة الروابط الآن', 'checkServicesMenu_')
    .addItem('إرسال التقرير الأسبوعي الآن (تجربة)', 'sendWeeklyReport')
    .addItem('إيقاف المهام الآلية', 'removeAutomation')
    .addSeparator()
    .addItem('عرض رابط الصفحة', 'showWebAppUrl')
    .addToUi();
}

/** Simple trigger: any edit in the sheet refreshes the page data. */
function onEdit(e) {
  try { stampAddedOn_(e); } catch (err) { /* not critical */ }
  CacheService.getScriptCache().removeAll([CACHE_KEY, 'acl_v1', 'acl_admins_v1', TOP_CACHE_KEY, ANN_CACHE_KEY]);
}

function checkServicesMenu_() {
  const r = checkServices();
  const bad = r.filter(x => x.status !== 'up');
  SpreadsheetApp.getUi().alert('حالة الروابط', 'فُحص ' + r.length + ' رابطًا خارجيًا.\n' +
    (bad.length ? 'تحتاج مراجعة:\n' + bad.map(b => '• ' + b.name + ' — ' + statusLabel_(b.status) + (b.code ? ' (' + b.code + ')' : '')).join('\n') : 'جميعها تعمل ✓') +
    '\n\nالتفاصيل في ورقة ' + SHEET_STATUS, SpreadsheetApp.getUi().ButtonSet.OK);
}

function clearCache() {
  CacheService.getScriptCache().removeAll([CACHE_KEY, TOP_CACHE_KEY, ANN_CACHE_KEY, STATUS_CACHE_KEY, 'acl_v1', 'acl_admins_v1']);
  SpreadsheetApp.getActive().toast('تم — ستظهر آخر التعديلات عند تحديث الصفحة.', 'ITOC', 5);
}

function showWebAppUrl() {
  const url = ScriptApp.getService().getUrl();
  const ui = SpreadsheetApp.getUi();
  ui.alert('رابط صفحة ITOC', url ? url : 'لم يُنشر التطبيق بعد: Deploy ▸ New deployment ▸ Web app', ui.ButtonSet.OK);
}

/** Creates "Sections" and "Links", fills them with the current 66 links, and formats them. */
function setupSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ui = SpreadsheetApp.getUi();
  const existing = ss.getSheetByName(SHEET_LINKS);
  if (existing && existing.getLastRow() > 1) {
    const r = ui.alert('تنبيه', 'ورقة Links تحتوي بيانات. هل تريد استبدالها بالروابط الافتراضية؟', ui.ButtonSet.YES_NO);
    if (r !== ui.Button.YES) return;
  }

  const sec = buildSheet_(ss, SHEET_SECTIONS, SECTION_HEADERS,
    SEED_SECTIONS.map(r => r.concat((SECTION_EN_DEFAULTS[r[0]] || ['', '']).slice(0, 2))), [140, 220, 420, 140, 70, 200, 320]);
  const lnk = buildSheet_(ss, SHEET_LINKS, LINK_HEADERS,
    SEED_LINKS.map(r => [r[0]].concat(seedNames_(r[1]), r.slice(2), [false, '', '', ''])), [120, 200, 200, 420, 140, 260, 60, 70, 80, 110, 240, 70]);
  lnk.getRange(2, 10, SEED_LINKS.length + 200, 1).setNumberFormat('yyyy-mm-dd');
  lnk.getRange('B1').setNote('الاسم بالعربية — يظهر في السطر الأول من الزر');
  lnk.getRange('C1').setNote('الاسم بالإنجليزية — يظهر في السطر الثاني من الزر');
  lnk.getRange('J1').setNote('تاريخ الإضافة — يُكتب تلقائيًا عند إضافة رابط جديد، وتظهر شارة «جديد» ' + NEW_DAYS + ' يومًا ثم تختفي');

  // Checkboxes
  sec.getRange(2, 5, Math.max(SEED_SECTIONS.length, 1) + 50, 1).insertCheckboxes();
  lnk.getRange(2, 7, SEED_LINKS.length + 200, 3).insertCheckboxes();
  // section_id dropdown linked to Sections!A
  const rule = SpreadsheetApp.newDataValidation()
    .requireValueInRange(sec.getRange('A2:A'), true).setAllowInvalid(false).build();
  lnk.getRange(2, 1, SEED_LINKS.length + 200, 1).setDataValidation(rule);

  // Notes on header cells (help for editors)
  lnk.getRange('E1').setNote('اسم أيقونة من lucide.dev/icons — مثل: mail, database, globe');
  lnk.getRange('G1').setNote('علّم لإظهار شارة «جديد» (للروابط بدون تاريخ added_on)');
  lnk.getRange('H1').setNote('علّم لإخفاء الرابط مؤقتًا دون حذفه');
  lnk.getRange('A1').setNote('اختر القسم من القائمة (من ورقة Sections)');

  ss.setActiveSheet(lnk);
  clearCache();
  ui.alert('تم الإعداد', 'تمت تعبئة ' + SEED_SECTIONS.length + ' أقسام و ' + SEED_LINKS.length + ' رابطًا.\nالخطوة التالية: Deploy ▸ New deployment ▸ Web app.', ui.ButtonSet.OK);
}

function buildSheet_(ss, name, headers, rows, widths) {
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  sh.clear();
  sh.getRange(1, 1, 1, headers.length).setValues([headers])
    .setFontWeight('bold').setFontColor('#ffffff').setBackground('#501e8c');
  if (rows.length) sh.getRange(2, 1, rows.length, headers.length).setValues(rows);
  sh.setFrozenRows(1);
  sh.setRightToLeft(true);
  widths.forEach((w, i) => sh.setColumnWidth(i + 1, w));
  return sh;
}

/* ------------------------- Seed data (v1.8) ------------------------- */
/* Used only by setupSheets(). After setup, edit the sheets — not this. */

const SEED_SECTIONS = [
  ["ictd", "أدوات وتطبيقات ITOC", "النماذج والتطبيقات التي طورتها الإدارة التنفيذية للاتصالات وتقنية المعلومات - التشغيل", "wrench", false],
  ["general", "الخدمات العامة والإنتاجية", "الأنظمة الجامعية ومنصات الإنتاجية الأكثر استخدامًا", "layout-grid", false],
  ["staff", "خدمات الموظفين", "الأنظمة المؤسسية وخدمات منسوبي الجامعة", "users", false],
  ["students", "خدمات الطلاب", "الأنظمة والخدمات الرقمية المخصصة للطلاب", "graduation-cap", false],
  ["ai", "أدوات الذكاء الاصطناعي", "منصات الذكاء الاصطناعي التوليدي المعتمدة أو شائعة الاستخدام", "sparkles", false],
  ["moe", "وزارة التعليم", "موارد وأنظمة وزارة التعليم", "building-2", false],
  ["test", "أنظمة تحت التجربة", "بيئات الاختبار والمشروعات التجريبية والتطويرية", "test-tube-diagonal", false],
  ["forms", "النماذج", "نماذج الطلبات والخدمات الجامعية", "clipboard-list", false],
  ["useful", "روابط مفيدة", "روابط وأدوات ومنصات خارجية مفيدة لمنسوبي الإدارة", "bookmark", false]
];

const SEED_LINKS = [
  ["useful", "هيئة الحكومة الرقمية", "https://dga.gov.sa", "landmark", "هيئة الحكومة الرقمية (DGA)", false, false],
  ["useful", "الهيئة الوطنية للأمن السيبراني", "https://nca.gov.sa", "shield-check", "الهيئة الوطنية للأمن السيبراني (NCA)", false, false],
  ["useful", "المركز الوطني للتعليم الإلكتروني", "https://nelc.gov.sa", "graduation-cap", "المركز الوطني للتعليم الإلكتروني (NELC)", false, false],
  ["useful", "الهيئة السعودية للبيانات والذكاء الاصطناعي", "https://sdaia.gov.sa", "cpu", "الهيئة السعودية للبيانات والذكاء الاصطناعي (SDAIA)", false, false],
  ["useful", "هيئة الاتصالات والفضاء والتقنية", "https://cst.gov.sa", "wifi", "هيئة الاتصالات والفضاء والتقنية (CST)", false, false],
  ["useful", "وزارة الاتصالات وتقنية المعلومات", "https://mcit.gov.sa", "globe", "وزارة الاتصالات وتقنية المعلومات (MCIT)", false, false],
  ["useful", "هيئة تقويم التعليم والتدريب", "https://etec.gov.sa", "award", "هيئة تقويم التعليم والتدريب (ETEC)", false, false],
  ["useful", "منصة اعتماد", "https://portal.etimad.sa", "briefcase", "منصة اعتماد للمنافسات والمشتريات", false, false],
  ["ictd", "Inventory", "https://ictsru.github.io/ICTD/sru_infrastructure_inventory.html", "boxes", "جرد أصول البنية التحتية", false, false],
  ["ictd", "Weekly Report", "https://ictsru.github.io/ictd-weekly-report/", "clipboard-list", "التقرير الأسبوعي للإدارة", false, false],
  ["ictd", "Daily Check", "https://ictsru.github.io/daily/", "activity", "تقرير الفحص اليومي", true, false],
  ["ictd", "تسجيل حادث عرضي", "https://ictsru.github.io/IR/incident-report-ar.html", "siren", "نموذج تقرير حادثة", false, false],
  ["ictd", "محضر الاجتماع", "https://ictsru.github.io/mom/", "file-text", "", false, false],
  ["ictd", "منشئ الشهادات", "https://ictsru.github.io/template/", "award", "", false, false],
  ["ictd", "التقارير", "https://ictsru.github.io/Report/SRU-ICTD-Report-Template.html", "file-chart-column", "", false, false],
  ["ictd", "نموذج مقابلة", "https://ictsru.github.io/INTV/intv.html", "user-check", "", false, false],
  ["ictd", "الخطة التشغيلية", "https://ictsru.github.io/operation/operational-plan-form.html", "calendar-range", "", false, false],
  ["ictd", "SOP", "https://ictsru.github.io/SOP", "file-cog", "نموذج الإجراء التشغيلي القياسي", true, false],
  ["ictd", "ICTD Policies", "https://ictsru.github.io/Policy/", "scroll-text", "سياسات الإدارة المعتمدة", true, false],
  ["ictd", "منصة الفعاليات", "https://ictsru.github.io/Event/index.html", "calendar-check", "تسجيل حضور وإدارة الفعاليات", true, false],
  ["ictd", "Risk Register", "https://melmahdy-2030.github.io/AI2030/risk_register_dynamic_response_plan.html", "shield-alert", "سجل المخاطر", false, false],
  ["ictd", "Task Manager", "https://ictsru.github.io/ittask/", "kanban-square", "إدارة المهام", false, false],
  ["general", "SRU Website", "https://sr.edu.sa", "globe", "", false, false],
  ["general", "Gmail", "https://gmail.com", "mail", "", false, false],
  ["general", "Google Contacts", "https://contacts.google.com", "contact", "", false, false],
  ["general", "Google Drive", "https://drive.google.com", "hard-drive", "", false, false],
  ["general", "Microsoft 365", "https://www.office.com", "app-window", "", false, false],
  ["general", "OneDrive", "https://sredusa-my.sharepoint.com/my", "cloud", "", false, false],
  ["general", "Google Tasks", "https://tasks.google.com/tasks/", "list-checks", "", false, false],
  ["staff", "SRU Portal", "https://mysru.sr.edu.sa/login.aspx", "landmark", "", false, false],
  ["staff", "ServiceDesk", "https://sd.sr.edu.sa", "headphones", "", false, false],
  ["staff", "IBM Maximo", "https://eam-sru.com/maximo/webclient/login/login.jsp?welcome=true", "factory", "", false, false],
  ["staff", "المراسلات الإلكترونية", "https://cs.sr.edu.sa/start", "send", "", false, false],
  ["staff", "Oracle Fusion Test", "https://login-iadfkf-test.fa.ocs.oraclecloud.com/", "flask-conical", "", false, false],
  ["staff", "Oracle Fusion Production", "https://iadfkf.fa.ocs.oraclecloud.com/fscmUI/faces/FuseOverview", "database", "", false, false],
  ["staff", "Strategy", "https://sm.sr.edu.sa/auth", "target", "", false, false],
  ["staff", "SAP", "https://fiori2.wisys.com.sa/", "boxes", "", false, false],
  ["staff", "Staff Reset Password", "https://rpsf.sr.edu.sa/", "key-round", "", false, false],
  ["students", "Moodle", "https://elu.sr.edu.sa/", "book-open", "", false, false],
  ["students", "SIS", "https://sis.sr.edu.sa/", "school", "", false, false],
  ["students", "E-Library", "https://lib.sr.edu.sa/opac890/", "library", "", false, false],
  ["students", "Skills in Medicine", "https://sim.sr.edu.sa/sim-src/", "stethoscope", "", false, false],
  ["students", "Exam Seat Locator", "https://esl.sr.edu.sa/", "map-pin", "", false, false],
  ["students", "Student Reset Password", "https://rpst.sr.edu.sa/", "key-round", "", false, false],
  ["ai", "ChatGPT", "https://chatgpt.com/", "message-square-code", "", false, false],
  ["ai", "Gemini", "https://gemini.google.com/", "gem", "", false, false],
  ["ai", "Claude", "https://claude.ai/", "bot", "", false, false],
  ["ai", "Grok", "https://grok.com/", "orbit", "", false, false],
  ["ai", "Copilot", "https://copilot.microsoft.com/", "panels-top-left", "", false, false],
  ["ai", "NotebookLM", "https://notebooklm.google.com/", "notebook-tabs", "", false, false],
  // SECURITY (2026-12): 5 "MOE" rows pointing at internal IP 10.1.107.152 (admin/login
  // portals) were removed from this public-repo seed array — see SECURITY.md Finding #1.
  // Internal-only systems must be added through the Links sheet (section "moe"/"test")
  // after setupSheets() runs, never hardcoded here, so the public repo never carries them.
  ["test", "DMO", "https://drive.google.com/drive/folders/1cdDQ_KihIw5CVE4lTw0QGX5OxeGSnATw?usp=drive_link", "database-zap", "", false, false],
  // SECURITY (2026-12): "Moodle Test" (10.2.2.111) removed — internal-only address, see SECURITY.md Finding #1.
  ["test", "خدمة المجتمع", "https://community.sr.edu.sa/", "heart-handshake", "", false, false],
  ["test", "السكاكر", "https://mush-sakaker-front.vercel.app/", "building-2", "", false, false],
  // SECURITY (2026-12): "Digital Signature" (10.1.103.50) removed — internal-only address, see SECURITY.md Finding #1.
  ["test", "دليل الطالب", "https://galaxy-click-56468078.figma.site", "book-marked", "", false, false],
  ["test", "ZIWA", "https://app.ziwo.io/home", "phone-call", "", false, false],
  ["test", "Wati", "https://auth.wati.io/login?authContextID=8f96055103b44931a062cda2b1ed833d&tenantID=476158", "message-circle-more", "", false, false],
  ["test", "Convene", "https://sr-edu-sa.azeusconvene.com/", "presentation", "", false, false],
  // SECURITY (2026-12): "Power BI Server" (bare internal hostname) removed — see SECURITY.md Finding #1.
  ["test", "ESM", "https://sd.sr.edu.sa/ESM.do?type=portal", "waypoints", "", false, false],
  ["test", "n8n", "https://elmahdy2020.app.n8n.cloud/", "workflow", "", false, false],
  ["test", "ICTD Task Netlify", "https://ictdtask.netlify.app", "list-todo", "", false, false],
  ["test", "Master", "https://sru-master-programs.netlify.app/", "graduation-cap", "", false, false],
  ["test", "DT", "https://sru-digital-enablement.netlify.app/", "refresh-cw", "", false, false],
  ["forms", "CS Form", "https://elmahdy2020.app.n8n.cloud/form/452792e2-b8a6-49ed-9c2e-1b81ced8d6fd", "file-input", "", false, false],
  ["forms", "طلب نقل أجهزة", "https://elmahdy2020.app.n8n.cloud/form/0863c96c-78fc-489c-908d-ba8fc04725db", "monitor-up", "", false, false],
  ["forms", "Telegram Bot", "https://t.me/sru_dsc_bot", "send-horizontal", "", false, false]
];
